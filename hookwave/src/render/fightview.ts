// 一场搏鱼的画面总装：FightState + 事件 → 鱼、役鱼、掠食影、真假影、船与钓手、弦、特效、海面、导演镜头。只读模拟，不反写。
// 用法（主循环的 pre 阶段，次序固定）：ocean.update → view.update(f, s, ev, real) → 其余视图；之后读 view.pts 交给界面。
// 镜头规矩：招式进行时镜头朝向与 s.viewYaw 相差不超过 0.4 弧度，因为界面上的「左右」以它为准；只有起鱼之后才绕到人前面去。
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, seaY, smooth, wrapPi } from '../core/math';
import type { FightEvent, FightState, FishInstance } from '../sim/fight/api';
import type { Species, SpeciesId } from '../core/types';
import type { AnglerPose, BoatPose, CymOpt, FishPose, FishView, LineState, OceanApi, SkyApi, SurfaceFeature } from './api';
import { REGIONS } from '../data/regions';
import type { RideState } from '../world/api';
import { newRide, rideWaves } from '../world/ride';
import type { Engine, FrameInfo } from './engine';
import type { BoatExt } from './boat';
import { createFish } from './fish';
import type { FxSystem } from './fx';
import { createHullFx, type HullFx } from './fx/hull';
import { backOff, hullOf, keepIn, newHull, sidestep } from './fit';

export interface FightDeps { engine: Engine; ocean: OceanApi; boat: BoatExt; fx: FxSystem; sky?: SkyApi | null; species(id: SpeciesId): Species; /** 船宽，缺省按船长估 */ beam?: number; /** 与航行共用同一份起伏状态，换场不跳 */ ride?: RideState;
  /** 船人弦由外层统一驱动时传入：这里只读 pose、只写 angler 与 line，不再算船随浪、不调 boat.update（外层在 update 之后调） */ external?: { pose: BoatPose; angler: AnglerPose; line: LineState };
  /** 天物战：主鱼由天物视图来画，这里只管其余 */ giant?: boolean; /** 镜头离海面的下限（米），缺省 0.55。云海是一床蓬松的云，贴近了会扎进去，那里给 3 */ skim?: number }
/** auto 船尾越肩并随事件运镜；split 分水镜；under 跟到水下 */
export type Shot = 'auto' | 'split' | 'under';
export interface FightFrame {
  /** 真实 dt：镜头与震动用它，慢动作里镜头不变慢 */ real: number;
  /** 下钩点（FightSetup.hook），等口时画浮漂 */ hook?: { x: number; z: number; depth: number };
  skillFx?: (id: string) => string | undefined; /** 弦色 */ color?: THREE.ColorRepresentation;
}
type Pt = [number, number, number];
export interface FightView {
  update(f: FrameInfo, s: FightState, ev: readonly FightEvent[], o: FightFrame): void;
  /** 屏幕坐标（CSS 像素）与可见度，直接交给 ui.fight */
  readonly pts: { fish: Pt; boat: Pt; tip: Pt; decoys: Pt[]; predators: Pt[] };
  shot: Shot;
  /** 0 时不碰相机，只把目标机位写进 want（外层自有导演时用），两者之间按权重混 */ drive: number;
  /** 本帧的目标机位（未平滑）；cutaway 0..1 为起鱼绕到人前的程度，此时不要再按玩家视角修正 */ readonly want: { pos: THREE.Vector3; look: THREE.Vector3; fov: number; cutaway: number };
  /** 后期情绪，传了 sky 会自动写进 sky.focus */ readonly focus: SkyApi['focus'];
  /** 船头随浪的状态，航行阶段接着用 */ readonly ride: RideState;
  /** 主鱼视图与世界位置 */ readonly fish: FishView | null; readonly at: THREE.Vector3;
  /** 界面卡片可以上了：起鱼的镜头已经站稳 */ readonly settled: boolean;
  setReduced(on: boolean): void; /** 每秒震屏上限倍率 0..1 */ shakeK: number;
  /** 下一帧直接切到目标机位，不做过渡 */ cut(): void;
  dispose(): void;
}
interface Extra { v: FishView; sp: string; x: number; y: number; z: number; yaw: number; pit: number; used: boolean; k: number }
const V = () => new THREE.Vector3();
/** 越肩机位按船型微调：[后退, 抬高, 右移]，楼船身后就是楼，不能退太远 */
const RIG: Record<string, [number, number, number]> = { skiff: [3.9, 0.95, 1.2], sunrunner: [3.5, 1.1, 1.25], roadie: [4.1, 1.2, 1.35], skimmer: [4, 1.1, 1.25], mainstage: [4.2, 1.4, 1.45], weightless: [3.9, 0.95, 1.2] };

/** 张力色（与弦、HUD 同一套）：松 灰蓝 → 白沫 → 正好 水青 → 红线 珊瑚 → 要断 白。线性 RGB */
const TC: [number, number, number, number][] = [[0, 0.27, 0.37, 0.51], [0.25, 0.8, 0.95, 1], [0.5, 0.0, 0.78, 0.86], [0.85, 0.05, 0.85, 0.85], [1, 1, 0.13, 0.08], [1.15, 1, 0.9, 0.85]];
const tensionCol = (t: number, out: [number, number, number]) => { let i = 0; while (i < TC.length - 2 && t > TC[i + 1]![0]) i++; const a = TC[i]!, b = TC[i + 1]!, u = clamp((t - a[0]) / (b[0] - a[0])); for (let j = 0; j < 3; j++) out[j] = lerp(a[j + 1]!, b[j + 1]!, u); };
/** 拎得起来的长度（米），再长就靠在船边 */
const HELD = 1.6;
/** 起鱼亮相时镜头绕到人前的角度（自玩家视角量起，弧度） */
const HERO = 2.55;
export function createFightView(d: FightDeps): FightView {
  const { engine, ocean, boat, fx } = d, skim = d.skim ?? 0.55, cam = engine.camera, ride = d.ride ?? newRide(), hull: HullFx = createHullFx(fx, ocean);
  const at = V(), mouth = V(), tip = V(), A = V(), F = V(), P = V(), L = V(), a = V(), b = V(), fwd = V(), right = V(), up = new THREE.Vector3(0, 1, 0), stand = V();
  let fish: FishView | null = null, inst: FishInstance | null = null, pit = 0, hurt = 0, shade = 1, turn = 0, yaw0 = 0, trauma = 0, reduced = false, cut = false, seen = false, dead = false, wake = 0, bleedY = 0;
  let landK = -1, over = 0, doneT = -1, gone = 0; const lineEnd = V(), hold = V(), fpos = V(); let spinA = 0, jawK = 0;
  const cs = { pos: V(), look: V(), fov: 50, on: false }, w = { jump: 0, brk: 0, land: 0, hero: 0, under: 0, split: 0, deep: 0 }, last = V(), foc = { vignette: 0, desat: 0, chroma: 0, flash: 0, letterbox: 0, radial: 0, cx: 0.5, cy: 0.5 };
  /** 这一帧要不要往海面推一圈（1）或绽放（2） */ let cymHit = 0; const cym: CymOpt = { col: [0, 0, 0] }, tc: [number, number, number] = [0, 0, 0];
  // 跃起的慢镜头打两盏灯：迎面一盏托出鱼身，背后一盏撞色勾边；只在空中亮，不与平时抢灯池
  const keyL = engine.lights.add({ x: 0, y: -99, z: 0, r: 10, col: [1, 0.93, 0.82], k: 0, prio: 3 }), rimL = engine.lights.add({ x: 0, y: -99, z: 0, r: 10, col: [0.15, 0.8, 1], k: 0, prio: 3 });
  const LS: LineState = { on: true, end: V(), tension: 0, vib: 0 }, AP: AnglerPose = { mode: 'fight' }, want = { pos: P, look: L, fov: 46, cutaway: 0 };
  const extra = new Map<string, Extra>(), bulge: SurfaceFeature = { kind: 'bulge', x: 0, z: 0, r: 1, h: 0 }, ring: SurfaceFeature = { kind: 'ring', x: 0, z: 0, r: 1, h: 0, a: 1, b: 1 }; let ringT = 9, ringH = 0, ringV = 6;
  const pts: FightView['pts'] = { fish: [0, 0, 0], boat: [0, 0, 0], tip: [0, 0, 0], decoys: [], predators: [] };
  const h = (x: number, z: number) => ocean.heightAt(x, z), k1 = (r: number, dt: number) => 1 - Math.exp(-r * dt);
  const push = (q: SurfaceFeature) => { if (!ocean.features.includes(q) && ocean.features.length < 8) ocean.features.push(q); }, pull = (q: SurfaceFeature) => { const i = ocean.features.indexOf(q); if (i >= 0) ocean.features.splice(i, 1); };
  const swap = (s: FightState) => { fish?.dispose(); inst = s.fish.inst; fish = createFish(s.fish.sp, inst.len, { gold: !!inst.gold, seed: inst.seed, detail: inst.len > 0.5 ? 2 : 1 }); engine.scene.add(fish.object); shade = s.fish.hooked ? 0 : 1; pit = 0; landK = -1; over = 0; hurt = 0; };
  /** 掠食影、役鱼、真假影共用的小池子：按键取，没人要了就淡出再收 */
  const show = (key: string, sp: Species, len: number, x: number, y: number, z: number, dt: number, o: { gold?: boolean; fx?: 'shadow' | 'ghost'; v?: number; jaw?: number; anim?: FishPose['anim'] }) => {
    let e = extra.get(key); if (!e || e.sp !== sp.id) { e?.v.dispose(); const v = createFish(sp, len, { detail: len > 6 ? 1 : key[0] === 'd' ? 0 : 1, gold: o.gold }); engine.scene.add(v.object); e = { v, sp: sp.id, x, y, z, yaw: boat.object.rotation.y, pit: 0, used: true, k: 0 }; extra.set(key, e); }
    e.used = true; e.k = Math.min(1, e.k + dt * 2.5); const vx = dt > 0 ? (x - e.x) / dt : 0, vy = dt > 0 ? (y - e.y) / dt : 0, vz = dt > 0 ? (z - e.z) / dt : 0, sp2 = Math.hypot(vx, vz), y0 = e.yaw; if (sp2 > 0.15 && sp2 < 60) { e.yaw += wrapPi(Math.atan2(-vx, -vz) - e.yaw) * k1(5, dt); e.pit += (clamp(Math.atan2(vy, sp2 + 0.4), -0.9, 0.9) - e.pit) * k1(5, dt); }
    e.x = x; e.y = y; e.z = z; e.v.object.position.set(x, seaY(y, h(x, z)), z); e.v.object.rotation.set(e.pit, e.yaw, 0, 'YXZ'); if (o.fx) e.v.setFx(o.fx, (o.v ?? 1) * (o.fx === 'ghost' ? e.k : 1)); e.v.update({ t: 0, dt, camera: cam, frame: 0 }, { speed: Math.min(sp2, 20), turn: dt > 0 ? clamp(wrapPi(e.yaw - y0) / dt / 2, -1, 1) : 0, jaw: o.jaw ?? 0, anim: o.anim });
  };
  const project = (p: THREE.Vector3, o: Pt) => { a.copy(p).project(cam); const c = engine.renderer.domElement, W = c.clientWidth || innerWidth, H = c.clientHeight || innerHeight; o[0] = (a.x * 0.5 + 0.5) * W; o[1] = (0.5 - a.y * 0.5) * H; o[2] = a.z < 1 && Math.abs(a.x) < 1.05 && Math.abs(a.y) < 1.05 ? 1 : 0; return o; };

  /** 模拟里的鱼是一个点，贴到船边时画面上几米长的身子会插进船舱。把它沿船舷推到外侧；从龙骨底下穿过去的不管 */
  const off = V(), c1 = V(), c2 = V(); let sideS = 0, sideJ = 0, beached = false, sideK = 1, along = 0, flip = 0, faceFlip = 0;
  /** 离船身多远：船心为 0，船舷为 1 */
  const clear = (p: THREE.Vector3, B: { x: number; z: number; yaw: number }, blen: number) => { const c = Math.cos(B.yaw), q = Math.sin(B.yaw), x = p.x - B.x, z = p.z - B.z; return Math.hypot((x * c - z * q) / ((d.beam ?? blen * 0.28) * 0.5), (x * q + z * c) / (blen * 0.5)); };
  /** 机位落进船身（连同一截桅帆）就沿横向推到舷外 */
  const offHull = (p: THREE.Vector3, B: { x: number; z: number; yaw: number }, blen: number) => { const c = Math.cos(B.yaw), q = Math.sin(B.yaw), x = p.x - B.x, z = p.z - B.z, lx = x * c - z * q, lz = x * q + z * c, hb = (d.beam ?? blen * 0.28) * 0.5 + 0.9, u = lz / (blen * 0.5 + 1); if (Math.abs(u) >= 1) return; const lim = hb * Math.sqrt(1 - u * u), k = Math.max(0, lim - Math.abs(lx)) * (lx < 0 ? -1 : 1); p.x += k * c; p.z -= k * q; };
  const clearHull = (x: number, z: number, yaw: number, y: number, len: number, girth: number, rel: number, blen: number, beam: number, dt: number, now: boolean) => {
    const c = Math.cos(yaw), q = Math.sin(yaw), lx = x * c - z * q, lz = x * q + z * c, sn = Math.abs(Math.sin(rel)), cs = Math.abs(Math.cos(rel)), hb = beam * 0.5 + 0.25 + girth * cs + len * 0.46 * sn, hl = blen * 0.5 + 0.4 + girth * sn + len * 0.36 * cs, /* 横着量身厚，顶着量半身长 */ u = lz / hl; if (lx * sideK < -0.3 * hb) sideK = -sideK;
    const lim = Math.abs(u) < 1 ? hb * Math.sqrt(1 - u * u) : 0, k = (1 - smooth(1 + beam * 0.2 + girth * 0.5, 2 + beam * 0.35 + girth * 1.5, -y)) * Math.max(0, lim - lx * sideK) * sideK, r = now ? 1 : k1(landK >= 0 ? 26 : 7 /* 起鱼那一跃快，慢半拍就从人身上穿过去 */, dt); off.x += (k * c - off.x) * r; off.z += (-k * q - off.z) * r;
  };

  function update(f: FrameInfo, s: FightState, ev: readonly FightEvent[], o: FightFrame) {
    if (dead) return; const dt = clamp(f.dt, 0, 0.1), real = clamp(o.real, 0, 0.1), Q = s.fish, B = s.boat; if (!fish || inst !== Q.inst) swap(s); const len = Q.inst.len, blen = boat.length, first = !seen; seen = true;
    // ── 船 ──
    const X = d.external; if (!X) rideWaves(h, B.x, B.z, B.yaw, blen, d.beam ?? blen * 0.28, dt, ride); const bp: BoatPose = X?.pose ?? { x: B.x, y: ride.y, z: B.z, yaw: B.yaw, pitch: ride.pitch, roll: ride.roll + B.roll, speed: B.speed, throttle: 0, steer: B.steer, sail: 0.12 };
    // ── 事件 → 镜头情绪 ──
    for (const e of ev) switch (e.k) {
      case 'break': trauma = Math.min(1, trauma + 0.55); foc.flash = Math.max(foc.flash, (reduced ? 0.06 : 0.22) * engine.final.askFlash()); foc.radial = reduced ? 0 : 0.42; cymHit = 2; hurt = 1; break;
      case 'counter': if (e.grade === 'perfect') cymHit = Math.max(cymHit, 1); hurt = Math.max(hurt, e.grade === 'perfect' ? 0.9 : e.grade === 'good' ? 0.5 : 0); if (e.grade === 'miss') trauma = Math.min(1, trauma + 0.28); break;
      case 'strike': if (e.hit) { hurt = Math.max(hurt, 0.6); trauma = Math.min(1, trauma + 0.1 + 0.1 * e.power); } break;
      case 'dmg': if (e.crit) hurt = Math.max(hurt, 0.7); break; case 'hurt': if (e.v > 6) trauma = Math.min(1, trauma + 0.2); break;
      case 'crash': trauma = Math.min(1, trauma + 0.5); break;
      case 'splash': { const m = d.giant ? e.size : Math.max(e.size, len * 0.7); trauma = Math.min(1, trauma + 0.05 * Math.min(6, m)); if (m > 2.5) { ring.x = e.x; ring.z = e.z; ringT = 0; ringH = Math.min(1.6, 0.09 * m); ringV = 5 + Math.sqrt(m) * 1.6; } break; }
      case 'jump': if (s.phase === 'landing' && s.landing && s.landing.hits >= s.landing.need && landK < 0) landK = 0; break;
      case 'bite': if (e.state === 'hooked' || e.state === 'perfect' || e.state === 'late') trauma = Math.min(1, trauma + 0.25); break;
      case 'end': doneT = 0; break; default: break;
    }
    if (s.phase === 'done' && doneT < 0) doneT = 0; if (doneT >= 0) doneT += real; if (landK >= 0) landK = Math.min(1, landK + dt * (landK < 0.75 ? 0.95 : 0.55));
    hurt = Math.max(0, hurt - dt * 2.6); if (!s.bite) shade = Math.max(0, shade - dt * 1.6); const landed = s.outcome === 'landed', lost = s.phase === 'done' && !landed;
    // ── 鱼 ── 挂在手里的小鱼、靠在船边的大鱼都从模拟的最后位置接过去
    const small = len < HELD, vh = Math.hypot(Q.vx, Q.vz), fw = -Q.vx * Math.sin(Q.yaw) - Q.vz * Math.cos(Q.yaw), air = Q.y > 0.05; if (first) yaw0 = Q.yaw;
    turn = damp(turn, dt > 0 ? clamp((wrapPi(Q.yaw - yaw0) / dt) * 0.42, -1, 1) : 0, 8, dt); yaw0 = Q.yaw; // 起鱼时大鱼顺着船舷靠过来，不拿头顶着船
    const near = !small && landed ? 1 : !small && s.phase === 'landing' ? 0.75 : 0; if (along < 0.02) flip = Math.abs(wrapPi(Q.yaw - B.yaw)) > Math.PI / 2 ? Math.PI : 0; along = first ? 0 : damp(along, near, 2.2, dt); const yawD = Q.yaw + wrapPi(B.yaw + flip - Q.yaw) * along, lk = Q.sp.look, girth = len * 0.5 * lerp(lk.w ?? 0.13, Math.max(lk.h ?? 0.22, lk.w ?? 0.13), landed ? over : Math.abs(Math.sin(Q.roll))) + len * 0.03;
    clearHull(Q.x - B.x, Q.z - B.z, B.yaw, Q.y, len, girth, yawD - B.yaw, blen, d.beam ?? blen * 0.28, dt, first); const fx0 = Q.x + off.x, fz0 = Q.z + off.z; const qy = !small && Q.y > 0 && (landed || s.phase === 'landing') ? Q.y * (0.15 + 0.85 * smooth(1.5, 3.5 + len * 0.4, Math.hypot(Q.x - B.x, Q.z - B.z))) : Q.y; /* 拎不动的大鱼不从人胸前飞过去，到船边就贴着水 */ fpos.set(fx0, seaY(qy, h(fx0, fz0)), fz0); if (lost) { gone += dt; fpos.x -= Math.sin(Q.yaw) * gone * (3 + len * 0.5); fpos.z -= Math.cos(Q.yaw) * gone * (3 + len * 0.5); fpos.y -= gone * (1.2 + len * 0.2); }
    pit = damp(pit, s.phase === 'broken' ? 0 : clamp(Math.atan2(Q.vy, air ? Math.max(0.6, vh) : Math.max(1.4 + len * 0.3, Math.abs(fw))), -1.25, 1.25) * (air ? 1 : 0.7), air ? 11 : 5, dt); over = damp(over, landed ? 1 : 0, 5, real);
    const O = fish!.object, limp = s.phase === 'broken' || (landK > 0.55 && !small) ? 1 : 0; O.visible = !d.giant;
    const held = small ? Math.max(over, landed || s.phase === 'landing' ? smooth(0.3, 0.72, landK) : 0) : 0; /* 还在半空就往手里去，不等落定 */
    const face = s.viewYaw + HERO - Math.PI / 2; if (held <= 0.02) faceFlip = Math.abs(wrapPi(face - Q.yaw)) > Math.PI / 2 ? Math.PI : 0; // 亮相机位在人前斜侧（见 direct 的 HERO），鱼转最近的那一半过去
    if (held > 0.02) { spinA += dt * 0.7; boat.palm(hold); hold.y -= 0.16 + len * 0.42 - Math.max(0, len - 0.9) * 0.35; /* 一米多的鱼往上托一截，尾巴才不藏在船帮后头 */ fpos.lerp(hold, held); O.position.copy(fpos); O.rotation.set(lerp(pit, 1.45, held), Q.yaw + Math.sin(spinA) * 0.32 * held + wrapPi(face + faceFlip - Q.yaw) * held, 0, 'YXZ'); } // 头上尾下，侧面朝着镜头轻轻地晃
    else { O.position.copy(fpos); O.rotation.set(pit, yawD, Q.roll, 'YXZ'); }
    jawK = damp(jawK, s.phase === 'broken' ? 0.35 : air ? 0.4 : 0, 8, dt); fish!.setFx('shadow', shade * 0.94); fish!.setFx('gold', Q.inst.gold ? 1 : 0); const S = (id: string, n: number) => clamp((Q.statuses.find((x) => x.id === id)?.stacks ?? 0) / n); fish!.setFx('freeze', Math.max(S('freeze', 1), S('chill', 10) * 0.45)); fish!.setFx('shock', S('charge', 10)); fish!.setFx('burn', S('burn', 10));
    fish!.update(f, { speed: landed ? 0.3 : lost ? 4 : Math.min(vh + Math.abs(Q.vy) * 0.3, 24), turn, jaw: jawK, anim: landed ? (small ? 'swim' : 'limp') : lost ? 'dash' : Q.anim, animT: landed || lost ? undefined : Q.animT, limp, hurt }); O.updateMatrixWorld(true); at.copy(fpos); if (d.giant) mouth.copy(at); else fish!.mouth(mouth);
    // 役鱼、掠食影、真假影
    for (const e of extra.values()) e.used = false;
    s.companions.forEach((c) => { const sp = d.species(c.sp), l = clamp((sp.len[0] + sp.len[1]) / 2, 0.25, 9); show('c' + c.uid, sp, l, c.x, c.y, c.z, dt, { fx: 'ghost', v: c.ghost ? 1 : 0.55, anim: c.act === 'bite' ? 'charge' : c.act === 'sing' ? 'sing' : undefined }); });
    s.chain.predators.forEach((p) => show('p' + p.inst.uid, p.sp, p.inst.len, p.x, p.y, p.z, dt, { gold: p.inst.gold, fx: 'shadow', v: 0.9 - 0.75 * p.gape, jaw: p.gape * 1.2, anim: p.gape > 0 ? 'charge' : undefined }));
    const D = d.giant ? undefined : s.move?.decoys; /* 天物的真假由它自己的视图画 */ if (D && s.move!.phase !== 'end') D.forEach((q, i) => { if (q.real) return; const x = B.x - Math.sin(q.bearing) * q.dist, z = B.z - Math.cos(q.bearing) * q.dist; show('d' + i, Q.sp, len, x, Q.y - 0.05 * i, z, dt, { fx: 'shadow', v: 0.35 }); });
    for (const [k, e] of extra) if (!e.used) { e.k -= dt * 2.5; if (e.k <= 0) { e.v.dispose(); extra.delete(k); } }
    // ── 弦与钓手 ──
    const biting = s.phase === 'bite', snapped = s.outcome === 'snapped' || s.outcome === 'released', T = s.line.tension; boat.dip = damp(boat.dip, biting ? (s.bite?.state === 'take' ? 1 : s.bite?.state === 'nibble' ? 0.28 : 0) : 0, 10, dt);
    if (biting && o.hook && s.bite?.state !== 'take') lineEnd.set(o.hook.x, h(o.hook.x, o.hook.z) - o.hook.depth, o.hook.z); else if (lost && !snapped) { boat.rodTip(tip); lineEnd.lerp(b.copy(tip).setY(tip.y - 1.6), k1(3.5, dt)); } else lineEnd.copy(mouth);
    const ls: LineState = X?.line ?? LS, ap: AnglerPose = X?.angler ?? AP, rs = s.line.reelSpeed; ls.end.copy(lineEnd); Object.assign(ls, { on: !snapped, tension: lost ? 0.02 : landed ? 0.12 : T, vib: s.phase === 'done' ? 0.05 : s.line.vib, color: o.color, charge: s.line.shock, ice: s.line.ice, heat: s.line.heat });
    Object.assign(ap, { mode: biting ? 'wait' : landed ? (small ? 'land' : 'cheer') : landK >= 0 ? 'land' : lost ? 'idle' : 'fight', k: landed ? 1 : Math.max(0, landK) * 0.55, lean: s.rod.lean, reel: rs > 0.15 ? clamp(rs / 2.6, 0.2, 1.3) : 0, give: rs < -0.4 || s.line.out > s.line.dist + 2, bend: s.phase === 'done' ? 0.05 : s.rod.bend, strain: smooth(0.62, 1.08, T), face: s.viewYaw + clamp(wrapPi(Math.atan2(A.x - mouth.x, A.z - mouth.z) - s.viewYaw), -1.3, 1.3) * (seen && !landed ? 1 - smooth(3 + blen * 0.35, 8 + blen * 0.4, Math.hypot(mouth.x - A.x, mouth.z - A.z)) : 0) }); // 鱼到船边时人朝着它，竿梢才伸得出舷外
    if (!X) boat.update(f, bp, ap, ls); boat.rodTip(tip); boat.head(A);
    // ── 特效与海面 ──
    if (s.giant?.d.stand || s.giant?.d.alt) hull.stop(); else hull.update(dt, boat.marks, { speed: B.speed, yaw: B.yaw, len: blen, beam: d.beam ?? blen * 0.28, slam: ride.slam, wet: ride.wet });
    fx.fight(s, ev, { tip, fish: mouth, body: at, boat: a.copy(boat.marks.bow).setY(ride.y + 0.7), skillFx: o.skillFx });
    const sub = -Q.y; if (!landed && !lost && sub > -0.1 && sub < 0.45 + len * 0.45 && vh > 0.6) { wake += vh * dt; const st = 0.35 + len * 0.16; for (let i = 0; wake > st && i < 3; i++) { wake -= st; const e = 1 - sub / (0.45 + len * 0.45); ocean.disturb(Q.x + Math.sin(Q.yaw) * len * 0.3, Q.z + Math.cos(Q.yaw) * len * 0.3, 0.3 + len * 0.16, (0.1 + 0.12 * Math.min(2, len * 0.4)) * e); if (sub < 0.25 + len * 0.2 && vh > 2) ocean.foam(Q.x, Q.z, 0.4 + len * 0.18, 0.28 * e); } }
    if (boat.entryOn && !landed && !lost) { // 弦入水处的声波花纹：音高定几重对称，张力定颜色与强弱
      tensionCol(s.line.tension, tc); cym.col = tc; cym.note = (REGIONS[s.region]?.mode.root ?? 57) + (s.line.note ?? 0); cym.k = clamp(0.25 + 0.75 * T + (LS.vib ?? 0) * 0.2); cym.ring = cymHit === 1 ? 1 : 0; cym.bloom = cymHit === 2 ? 1 : 0; ocean.cym?.(boat.entry.x, boat.entry.z, cym);
    } else if (cymHit) { cym.k = 0.9; cym.ring = cymHit === 1 ? 1 : 0; cym.bloom = cymHit === 2 ? 1 : 0; ocean.cym?.(Q.x, Q.z, cym); } cymHit = 0;
    if (T > 0.55 && boat.entryOn && (bleedY += dt * (2 + 5 * T)) > 1) { bleedY = 0; ocean.disturb(boat.entry.x, boat.entry.z, 0.35, 0.1 + 0.12 * T); if (T > 0.8) fx.play('drip', boat.entry, { v: 0.5 }); } // 弦切着水面走，拉得越紧越响
    if (len > 5 && !d.giant /* 天物的水面由它自己拱；这里再叠一层两米高、半径几百米的鼓包，会把 Nebula 贴水的背整个淹掉 */ && !landed && !lost) { const e = smooth(3 + len * 0.7, 0.3 * len, sub) * (1 - smooth(0.2, 1.5, Q.y)); bulge.x = Q.x; bulge.z = Q.z; bulge.r = len * 0.62; bulge.h = damp(bulge.h, e * Math.min(2.2, len * 0.045) * (0.5 + 0.5 * smooth(0, 6, vh)), 2, dt); if (bulge.h > 0.02) push(bulge); else pull(bulge); } else { bulge.h = damp(bulge.h, 0, 2, dt); if (bulge.h < 0.02) pull(bulge); }
    if (ringT < 3) { ringT += dt; ring.b = 1.5 + ringT * ringV; ring.r = ring.b; ring.a = 1.2 + ringT * 0.9; ring.h = ringH * Math.exp(-ringT * 1.1) * smooth(0, 0.15, ringT) * (1 - smooth(2.2, 3, ringT)); push(ring); } else pull(ring);
    const sf = Math.max(blen * 0.72, 5) + (Math.hypot(Q.x - B.x, Q.z - B.z) < 14 && air ? 5 : 0); engine.setShadowFocus(B.x - Math.sin(B.yaw) * blen * 0.12, 1, B.z - Math.cos(B.yaw) * blen * 0.12, sf);
    direct(s, real, len, blen, first); project(at, pts.fish); project(A, pts.boat); project(tip, pts.tip);
    pts.decoys.length = D?.length ?? 0; D?.forEach((q, i) => { const x = B.x - Math.sin(q.bearing) * q.dist, z = B.z - Math.cos(q.bearing) * q.dist; b.set(q.real ? at.x : x, q.real ? at.y : seaY(Q.y, h(x, z)), q.real ? at.z : z); project(b, (pts.decoys[i] ??= [0, 0, 0])); });
    pts.predators.length = s.chain.predators.length; s.chain.predators.forEach((p, i) => project(b.set(p.x, seaY(p.y, h(p.x, p.z)), p.z), (pts.predators[i] ??= [0, 0, 0])));
  }

  /** 导演。每个机位给出（位置、看点、视角），按权重叠上去；镜头状态相对船移动，拖舟时不会被甩开 */
  const body = newHull(), pair = [...newHull(), V(), V()], aim = V();
  function direct(s: FightState, dt: number, len: number, blen: number, first: boolean) {
    const yaw = s.viewYaw, Q = s.fish, B = s.boat, id = boat.id, rig = RIG[id] ?? RIG.skiff!, big = smooth(2, 26, len), dist = Math.hypot(at.x - B.x, at.z - B.z), landed = s.outcome === 'landed', lost = s.phase === 'done' && !landed;
    fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw)); right.set(Math.cos(yaw), 0, -Math.sin(yaw)); const E = boat.entryOn ? boat.entry : at, deep = at.y < h(at.x, at.z) - 0.8 - len * 0.3;
    const air = Q.y > 0.12 && s.phase !== 'done'; w.jump = damp(w.jump, air && landK < 0 ? 1 : 0, air ? 7 : 2.4, dt); w.brk = damp(w.brk, s.phase === 'broken' ? 1 : 0, s.phase === 'broken' ? 4.5 : 2.5, dt); w.land = damp(w.land, s.phase === 'landing' ? 1 : 0, 3, dt); w.hero = damp(w.hero, landK >= 0 || landed ? 1 : 0, 2.6, dt); w.split = damp(w.split, view.shot === 'split' && s.phase !== 'done' && landK < 0 ? 1 : 0, 5, dt); w.under = damp(w.under, view.shot === 'under' && s.phase !== 'done' && landK < 0 ? 1 : 0, 5, dt); w.deep = damp(w.deep, deep ? 1 : 0, 3, dt);
    // 越肩：钓手压在左下三分之一，弦的入水点与鱼在右上；鱼越大退得越远、抬得越高
    stand.copy(A); const back = rig[0] + big * 13 + smooth(9, 40, dist) * 1.6, lift = rig[1] + big * 5.5 + smooth(6, 30, dist) * 0.7, side = rig[2] + big * 3; P.copy(stand).addScaledVector(fwd, -back).addScaledVector(right, side); P.y += lift;
    F.lerpVectors(at, E, w.deep * 0.75); L.copy(stand).addScaledVector(fwd, Math.max(6, dist)); L.lerp(F, 0.62); L.y = lerp(stand.y - 0.35, F.y, clamp(0.42 + dist * 0.012, 0.42, 0.75)); L.addScaledVector(fwd, Math.max(0, blen * 0.4 - dist) * 0.8); L.y = Math.max(L.y, P.y - Math.hypot(L.x - P.x, L.z - P.z) * (0.25 + big * 0.1)); /* 俯角封顶：鱼钻到船底下时镜头不跟着栽进甲板，天际线始终在画面里 */ let fov = lerp(46, 38, smooth(10, 45, dist)) + big * 8;
    const mix = (k: number, px: THREE.Vector3, lk: THREE.Vector3, fv: number) => { if (k > 0.002) { const e = k * k * (3 - 2 * k); P.lerp(px, e); L.lerp(lk, e); fov = lerp(fov, fv, e); } };
    // 跃水：身子不动，镜头跟着抬、推近；鱼大或贴着船时反过来往后退，并横着让开钓手
    if (!d.giant) hullOf(fish!.object.matrixWorld, len, len * Math.max(0.1, (Q.sp.look.h ?? 0.22) * 0.5), body); if (w.jump < 0.02) sideJ = 0;
    if (w.jump > 0.002) { const need = (len * 1.15 + 0.55) * 1.88 /* 视角张到 56 度时装得下整条鱼的距离 */, c = a.copy(P).lerp(at, Math.min(lerp(0.56, 0.16, big), Math.max(0, 1 - need / Math.max(0.1, P.distanceTo(at))))), q = c.distanceTo(at); c.y = Math.max(c.y, h(c.x, c.z) + Math.max(0.9, skim)); const fv = clamp((2 * Math.atan((len * 1.15 + 0.55) / q) * 180) / Math.PI, 24, 56);
      if (!d.giant) { if (!sideJ) sideJ = (at.x - stand.x) * right.x + (at.z - stand.z) * right.z < -0.35 * dist ? -1 : 1; /* 起跳时鱼在人哪边就一直算哪边 */ const far = Math.max(need, 4 + len * 2.1); backOff(c, at, body, fv, cam.aspect, far); const m = sidestep(c, at, body, stand, sideJ, 1.6 + len * 0.5); if (m) { c.addScaledVector(right, m); backOff(c, at, body, fv, cam.aspect, far); } c.y = Math.max(c.y, h(c.x, c.z) + Math.max(0.9, skim)); }
      mix(w.jump * 0.92, c, b.copy(at).lerp(E, 0.12), fv); }
    // 破势：贴着水面冲到它跟前
    if (w.brk > 0.002) { const r = Math.max(2.1 + len * 1.45, skim * 1.7), th = lerp(1.35, 0.42, smooth(3, 3 + r, dist)); a.copy(at).addScaledVector(fwd, -r * Math.cos(th)).addScaledVector(right, r * Math.sin(th)); offHull(a, B, blen); a.y = h(a.x, a.z) + Math.max(0.7 + len * 0.26, skim); b.copy(at); b.y = Math.max(at.y, h(at.x, at.z) - 0.4) + len * 0.05 + (skim - 0.55) * 0.5; b.addScaledVector(fwd, r * 0.08); mix(w.brk, a, b, 42); } // 鱼贴着船时从舷外侧面拍，免得镜头钻进甲板
    // 大船船帮高：越过人头往下看只剩甲板，改从舷外的侧面拍，人和鱼都在画里
    const tall = smooth(2.3, 3.2, stand.y - h(stand.x, stand.z)), aside = (th: number, sm: boolean) => { if (w.land < 0.05 && w.hero < 0.05) sideS = 0; const hx = at.x - stand.x, hz = at.z - stand.z, l = Math.hypot(hx, hz) || 1, u = hx / l, v = hz / l, drop = stand.y - at.y, R = Math.max(3.4 + len * 0.95, (Math.hypot(l, drop) + 1.4) * 1.2), m = l * (sm ? 0.75 : 0.62), put = (k: number) => c1.set(stand.x + u * (m + Math.cos(th) * R) - v * Math.sin(th) * R * k, 0, stand.z + v * (m + Math.cos(th) * R) + u * Math.sin(th) * R * k); if (!sideS) sideS = clear(put(1), B, blen) >= clear(put(-1), B, blen) ? 1 : -1; /* 挑离船身远的那一侧，挑定了就不换 */ put(sideS); c1.y = Math.max(at.y + drop * 0.86 + big * 3, h(c1.x, c1.z) + 0.8); offHull(c1, B, blen); c2.lerpVectors(stand, at, sm ? 0.42 : 0.52); };
    const beach = tall > 0.5 && (s.phase === 'landing' || landed); if (beach !== beached) { beached = beach; if (!first && !lost) { cut = true; w.land = beach ? 1 : 0; w.hero = 0; w.brk = 0; } } // 从人背后滑到舷外要穿过船身，干脆切过去
    for (let i = 0; i < 6; i++) pair[i]!.copy(body[i]!); pair[6]!.copy(stand).y += 0.3; pair[7]!.copy(stand).y -= 0.9; /** 人和整条鱼都要装下，装不下就沿原方向退 */ const roomy = (c: THREE.Vector3, l: THREE.Vector3, fv: number) => { if (!d.giant) backOff(c, l, pair, fv, cam.aspect, 6 + len * 2.4); };
    if (w.land > 0.002) { a.copy(stand).addScaledVector(fwd, -2.1 - big * 9).addScaledVector(right, 2.3 + big * 5 + blen * 0.03); a.y += 0.75 + big * 4; b.lerpVectors(stand, at, 0.62); b.y = lerp(stand.y - 0.8, at.y, 0.5); if (tall > 0) { aside(1.05, false); a.lerp(c1, tall); b.lerp(c2, tall); } roomy(a, b, 44 + big * 6); mix(w.land * (1 - w.hero * (1 - tall)), a, b, 44 + big * 6); }
    // 起鱼：从舷外低处绕到人前
    if (w.hero > 0.002) { const sm = len < HELD, th = lerp(0.7, sm ? HERO : 1.35, smooth(0.25, 1, landK < 0 ? 1 : landK)), R = (sm ? 2.7 : 3.4 + len * 0.95) + blen * 0.02; a.copy(stand).addScaledVector(fwd, -Math.cos(th) * R).addScaledVector(right, Math.sin(th) * R); a.y = Math.max(stand.y - (sm ? 0.25 + 0.45 * Math.min(1, len) : 0.4) + big * 5, h(a.x, a.z) + 0.6); if (sm) { b.copy(stand); b.y -= 0.42; b.lerp(at, landK > 0.6 ? 0.42 : 0.5); } else { b.lerpVectors(stand, at, 0.6); b.y += 0.2; if (tall > 0) { aside(lerp(1.05, 0.75, landK < 0 ? 1 : clamp(landK)), false); a.lerp(c1, tall); b.lerp(c2, tall); } }
      if (!sm) { // 大鱼靠上船舷以后，镜头转到舷外正对着它的侧面：先前按「人到鱼」的方向摆，鱼顺着船躺时只看得见一个尾巴尖
        const hug = smooth(0.3, 0.95, landK < 0 ? 1 : landK), bc = Math.cos(B.yaw), bs = Math.sin(B.yaw), sd = (at.x - B.x) * bc - (at.z - B.z) * bs < 0 ? -1 : 1, fr = (stand.x - at.x) * -bs + (stand.z - at.z) * -bc > 0 ? -1 : 1, r2 = Math.max(3.2 + len * 0.95, Math.hypot(stand.x - at.x, stand.z - at.z) * 1.25), u = Math.cos(0.42) * r2 * sd, v = Math.sin(0.42) * r2 * fr;
        a.x = lerp(a.x, b.x + bc * u - bs * v, hug); a.z = lerp(a.z, b.z - bs * u - bc * v, hug); offHull(a, B, blen); }
      roomy(a, b, sm ? 40 : 46); mix(w.hero, a, b, sm ? 40 : 46); }
    // 水下与分水镜：在鱼的斜后方，朝向与越肩一致，玩家的左右不会反
    if (w.under > 0.002) { const r = 1.15 + len * 1.3; a.copy(at).addScaledVector(fwd, -r * 0.72).addScaledVector(right, r * 0.82); /* 斜侧后方：看得见整条侧面，左右仍与玩家一致 */ a.y = Math.min(at.y + 0.12 + len * 0.14, h(a.x, a.z) - 0.4); b.copy(at).addScaledVector(fwd, len * 0.1); b.y += len * 0.04; mix(w.under, a, b, 50); }
    if (w.split > 0.002) { const r = 2.6 + len * 1.9; a.copy(at).addScaledVector(fwd, -r).addScaledVector(right, r * 0.32); a.y = h(a.x, a.z) + 0.02; b.copy(at).addScaledVector(fwd, len * 0.3); b.y = lerp(a.y, at.y, 0.5); mix(w.split, a, b, 56); } ocean.split.on = w.split;
    if (lost && doneT > 0.2) { b.copy(stand).addScaledVector(fwd, 9); b.y = stand.y - 0.5; mix(smooth(0.2, 1.6, doneT), P.clone(), b, 46); }
    if (w.under < 0.3 && w.split < 0.3) P.y = Math.max(P.y, h(P.x, P.z) + skim);
    want.fov = fov; want.cutaway = w.hero;
    // 平滑：先跟着船平移，再趋近目标
    const mv = a.set(B.x, 0, B.z).sub(last); last.set(B.x, 0, B.z); if (!cs.on) { cs.on = true; cs.pos.copy(cam.position); cam.getWorldDirection(b); cs.look.copy(cam.position).addScaledVector(b, Math.max(8, cam.position.distanceTo(at))); cs.fov = cam.fov; } else if (mv.lengthSq() < 100) { cs.pos.add(mv); cs.look.add(mv); }
    if (cut) { cs.pos.copy(P); cs.look.copy(L); cs.fov = fov; cut = false; } else { const fast = Math.max(w.jump, w.brk * 0.7), kp = k1(first ? 2 : 3.2 + 3.4 * fast, dt), kl = k1(4.5 + 6 * fast, dt); cs.pos.lerp(P, kp); cs.look.lerp(L, kl); cs.fov = damp(cs.fov, fov, 4 + 5 * fast, dt); }
    if (view.shot === 'split' && w.split > 0.6) cs.pos.y = lerp(cs.pos.y, h(cs.pos.x, cs.pos.z) + 0.02, 0.6);
    trauma = Math.max(0, trauma - dt * 1.7); const tr = reduced ? 0 : trauma * trauma * view.shakeK, t = doneT + engine.time;
    if (view.drive > 0) { const k = view.drive; if (k >= 1) { cam.position.copy(cs.pos); cam.fov = cs.fov; } else { cam.position.lerp(cs.pos, k); cam.fov = lerp(cam.fov, cs.fov, k); } cam.up.copy(up);
      aim.copy(cs.look); const inK = Math.max(smooth(0.02, 0.4, w.jump), s.phase === 'landing' || landed ? smooth(0.1, 0.6, Math.max(w.land, w.hero)) : 0) * (1 - w.under) * (1 - w.split); if (!d.giant && inK > 0.01) cam.fov = keepIn(cam.position, aim, landK >= 0 || landed ? pair : body /* 亮相时人头也不能切掉 */, cam.fov, cam.aspect, inK, 66); /* 平滑跟不上快鱼，出了画的那点当帧补上 */ cam.lookAt(aim); cam.rotateZ((-B.roll * 0.12 - s.rod.lean[0] * 0.012) * (1 - w.hero) + tr * 0.03 * Math.sin(t * 47)); cam.rotateX(tr * 0.028 * Math.sin(t * 61 + 1)); cam.rotateY(tr * 0.028 * Math.sin(t * 53 + 2)); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
    // 后期情绪：破势与起鱼压上信箱边，弦快断时四角发暗
    const fo = d.sky?.focus, hot = smooth(0.9, 1.15, s.line.tension) * (s.phase === 'fight' ? 1 : 0), low = 1 - smooth(0.08, 0.3, s.line.hp / Math.max(1, s.line.hpMax)); foc.flash *= Math.exp(-dt * 9); foc.radial = foc.radial < 0.004 ? 0 : foc.radial * Math.exp(-dt * 5.5);
    { a.copy(at).project(cam); foc.cx = clamp(a.x * 0.5 + 0.5, 0.15, 0.85); foc.cy = clamp(a.y * 0.5 + 0.5, 0.15, 0.85); const k = w.jump * (Q.y > 0 ? 1 : 0.3) * (landed ? 0 : 1), R = 5 + len * 2.4; b.copy(cam.position).sub(at).normalize(); keyL.x = at.x + b.x * (1.4 + len) + b.z * len; keyL.y = at.y + 1.2 + len * 0.8; keyL.z = at.z + b.z * (1.4 + len) - b.x * len; rimL.x = at.x - b.x * (0.9 + len * 0.7) - b.z * len * 0.6; rimL.y = at.y + 0.5 + len * 0.5; rimL.z = at.z - b.z * (0.9 + len * 0.7) + b.x * len * 0.6; keyL.r = rimL.r = R; const e = (2 + len * len) * k; keyL.k = 1.6 * e; rimL.k = 3.2 * e; }
    foc.letterbox = damp(foc.letterbox, Math.max(w.brk * 0.05, landK >= 0 ? 0.075 : 0) * (landed && doneT > 1.6 ? 0 : 1), 5, dt); foc.vignette = damp(foc.vignette, clamp(0.35 * w.brk + 0.35 * hot + (s.phase === 'fight' ? 0.4 * low : 0) + 0.2 * w.land), 5, dt); foc.desat = damp(foc.desat, lost ? 0.45 * smooth(0, 0.5, doneT) : (s.phase === 'fight' ? 0.3 * low : 0), 4, dt); foc.chroma = damp(foc.chroma, reduced ? 0 : 0.5 * hot + 0.4 * trauma * trauma, 9, dt); if (fo) Object.assign(fo, foc);
  }
  const view: FightView = {
    update, pts, shot: 'auto', drive: 1, want, focus: foc, ride, get fish() { return fish; }, at, get settled() { return doneT > 1.1; }, shakeK: 1, setReduced(on) { reduced = on; }, cut() { cut = true; },
    dispose() { if (dead) return; dead = true; fx.fight(null, []); hull.stop(); engine.lights.remove(keyL); engine.lights.remove(rimL); fish?.dispose(); for (const e of extra.values()) e.v.dispose(); extra.clear(); pull(bulge); pull(ring); ocean.split.on = 0; if (d.sky) Object.assign(d.sky.focus, { vignette: 0, desat: 0, chroma: 0, flash: 0, letterbox: 0, radial: 0 }); },
  };
  void TAU; return view;
}
