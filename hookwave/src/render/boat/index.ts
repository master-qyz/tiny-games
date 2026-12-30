// 船与钓手的对外入口：createBoat(engine, shipId)。装配船、人、竿、弦、电缆、浮漂，每帧按 BoatPose / AnglerPose / LineState 摆好。
// 换船换装备只记脏，下一次 update 才真正重建一次：集成那边会连着调 setShip → setMods → setGear。
import * as THREE from 'three';
import { clamp, damp, smooth } from '../../core/math';
import type { AnglerPose, BoatApi, BoatPose, LineState } from '../api';
import type { Engine, FrameInfo, LocalLight } from '../engine';
import { U } from '../shared';
import { SHIPS, type ShipId } from '../../data/ids';
import { subPass } from '../fx/sub';
import type { Livery } from './art';
import { ROD, RodView, lineLook } from './axe';
import { BaitView, type LureKind } from './bait';
import { Cable } from './cable';
import type { Look } from './dude';
import { DET } from './kit';
import { KiteView } from './kite';
import { Rider } from './rider';
import { skinMaterial, skinUniforms, type SkinUniforms } from './skin';
import { StringView } from './strings';
import { Vessel, lvKey } from './vessel';

export { LURES } from './bait';
export { LINES, REELS, RODS } from './axe';
export { HAIRS, SKINS, TINTS, type Look } from './dude';
export interface BoatPaint { hull?: number | string; trim?: number | string; /** 两种点缀色 */ a?: number | string; b?: number | string }
/** 契约之外的接口，供集成、特效、导演镜头使用 */
export interface BoatExt extends BoatApi {
  /** 当前船型 id */ readonly id: string;
  /** 船体画不画。人站在别处（灯塔廊上）时关掉，钓手、竿、弦照旧 */ hullOn: boolean;
  /** 海面高度，接 ocean.heightAt；不接按 0 */
  sea: ((x: number, z: number) => number) | null;
  /** 弦的入水点（世界坐标），entryOn 为假时弦没入水 */
  entry: THREE.Vector3; entryOn: boolean;
  /** 浮漂与假饵：none float minnow spoon fly shrimp squid jig glow。float 时弦自竿尖到浮漂、再垂到 LineState.end */
  setLure(kind: LureKind | string): void;
  /** 浮漂被拽下去的程度 0..1（试探 0.2、真咬 1） */
  dip: number;
  /** 世界坐标，每帧更新：船首破浪点、两舷前后、船尾、舱内灯位、吸盘炮口、两舷绑鱼点 */
  marks: Record<'bow' | 'stern' | 'portBow' | 'starBow' | 'portMid' | 'starMid' | 'portAft' | 'starAft' | 'gun' | 'tiePort' | 'tieStar' | 'lamp', THREE.Vector3>;
  /** 旧接口，留着不报错：船灯已改走 engine.lights，这盏借来的点光会被熄掉 */
  light: THREE.PointLight | null;
  /** 灯火 0..1；null 随天色 */
  lampLevel: number | null;
  /** 正区上下界（sim 的 sweetLo / sweetHi），弦的五区变色按它分界。默认 0.4 / 0.8 */
  sweet: THREE.Vector2;
  /** 钓手外观：肤色 0..5、发型 0..7、发色 0..7 */
  setLook(l: Look): void;
  /** 船漆；null 用出厂涂装 */
  setPaint(p: BoatPaint | null): void;
  head(out: THREE.Vector3): THREE.Vector3;
  /** 竿上离竿尾 s 米那一点（世界坐标，弯着就跟着弯）与竿有多长；线轮正中 */
  rodAt(s: number, out: THREE.Vector3): THREE.Vector3; readonly rodLen: number; reelAt(out: THREE.Vector3): THREE.Vector3;
  /** 左手掌心：mode='land' 末段举着弦，小鱼挂在这里 */
  palm(out: THREE.Vector3): THREE.Vector3;
  /** 弦总长与收放累计，供音画对齐 */
  readonly lineLength: number;
  /** 当前模型的三角数（船、人、竿轮），调试用 */
  readonly tris: number;
}
const css = (c: number | string) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c), NIGHT = [0.35, 0.55, 1], up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(0, 0, -1), one = new THREE.Vector3(1, 1, 1);

export function createBoat(engine: Engine, shipId: string, opt: { look?: Look; paint?: BoatPaint } = {}): BoatExt {
  const object = new THREE.Group(); object.name = 'boat'; engine.scene.add(object); object.rotation.order = 'YXZ';
  let u!: SkinUniforms, mat!: THREE.Material, skin!: THREE.Material, ship: Vessel | null = null, rider!: Rider, rod!: RodView, line!: StringView, bait!: BaitView, cable!: Cable, kite: KiteView | null = null, id = shipId, mods: Record<string, number> = {}, gear = { rod: 'bamboo', reel: 'wood', line: 'silk' }, look: Look = opt.look ?? {}, paint: BoatPaint | null = opt.paint ?? null, kind = 'none', key = '', gearKey = '', dead = false, rise = 0, seen = false, wl!: ReturnType<Vessel['water']>;
  const v = () => new THREE.Vector3(), marks = Object.fromEntries((['bow', 'stern', 'portBow', 'starBow', 'portMid', 'starMid', 'portAft', 'starAft', 'gun', 'tiePort', 'tieStar', 'lamp'] as const).map((k) => [k, v()])) as BoatExt['marks'];
  const last = v(), vel = v(), path = Array.from({ length: 10 }, v), tip = v(), gl = v(), gr = v(), stand = v(), helm = v(), rp = v(), rd = v(), a = v(), b = v(), da = v(), db = v(), amp = v(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), inv = new THREE.Matrix4(), eu = new THREE.Euler();
  const sub = subPass(engine), rim: LocalLight = engine.lights.add({ x: 0, y: -1e3, z: 0, r: 7, col: [0.35, 0.55, 1], k: 0, prio: 2 });
  const dims = () => SHIPS[id as ShipId] ?? SHIPS.skiff, shipKey = () => [id, lvKey(id, mods), mods.sail ? 1 : 0, paint ? JSON.stringify(paint) : ''].join('|');
  const livery = (): Partial<Livery> | undefined => { if (!paint) return undefined; const o: Partial<Livery> = {}; for (const k of ['hull', 'trim', 'a', 'b'] as const) if (paint[k] !== undefined) o[k] = css(paint[k]!); return o; };
  const putShip = () => { const k = shipKey(); if (ship && k === key) return; const was = ship; key = k; ship = new Vessel(engine, id, engine.q, mods, livery()); if (was) was.dispose(); object.add(ship.group); wl = ship.water(); const h = ship.model; stand.set(...dims().stand); helm.set(...h.helm.p); rp.set(...h.rack.p); rd.set(...h.rack.d); kite?.dispose(); kite = mods.sail ? new KiteView(mat, object, dims().len) : null; };
  const putGear = () => { const k = [gear.rod, gear.reel, gear.line].join('|'); if (k === gearKey) return; gearKey = k; const l = lineLook(gear.line); rod.set(gear.rod, gear.reel, l.c); line.setLook(l); };
  const free = () => { ship?.dispose(); ship = null; key = gearKey = ''; rider?.dispose(); rod?.dispose(); if (line) { sub.remove(line.below); line.dispose(); } bait?.dispose(); cable?.dispose(); kite?.dispose(); kite = null; mat?.dispose(); skin?.dispose(); };
  const build = () => { const det = DET[engine.q.level], s0 = line?.sweet; u = skinUniforms(engine.q); mat = skinMaterial(u, { side: THREE.DoubleSide }); skin = skinMaterial(u, { side: THREE.DoubleSide, man: true }); rider = new Rider(mat, skin, object, det, look); rod = new RodView(mat, object, det); line = new StringView(object); if (s0) line.sweet.copy(s0); sub.add(line.below); bait = new BaitView(mat, object); bait.set(kind); cable = new Cable(object, det); };
  const local = (x: number, y: number, z: number, o: THREE.Vector3) => o.set(x, y, z).applyMatrix4(object.matrixWorld);
  const api: BoatExt = {
    object, get id() { return id; }, hullOn: true, get length() { return dims().len; }, sea: null, entry: v(), entryOn: false, dip: 0, marks, light: null, lampLevel: null, get lineLength() { return line.length; }, get sweet() { return line.sweet; }, get tris() { return (ship?.tris ?? 0) + rider.tris + rod.tris; },
    update(f: FrameInfo, p: BoatPose, an: AnglerPose, l: LineState) {
      putShip(); putGear(); const S = ship!, M = S.model, dt = Math.min(Math.max(f.dt, 0), 0.05), sp = Math.abs(p.speed);
      // 水翼艇跑起来整船抬离水面；悬浮艇一直离水一点，随呼吸起伏。站在别处（船体不画）时不抬人
      const want = !api.hullOn ? 0 : M.ride === 'foil' ? 0.92 * smooth(5, 11.5, sp) : M.ride === 'hover' ? 0.26 + 0.2 * smooth(3, 14, sp) + 0.035 * Math.sin(f.t * 1.4) : 0; rise = seen ? damp(rise, want, 2.6, dt) : want; S.rise = rise;
      object.position.set(p.x, p.y + rise, p.z); object.rotation.set(p.pitch * (1 - 0.6 * clamp(rise)) + (M.ride === 'foil' ? 0.035 * smooth(3, 8, sp) * (1 - smooth(9, 13, sp)) : 0), p.yaw, p.roll + (M.ride ? -p.steer * 0.16 * smooth(3, 12, sp) : 0));
      a.copy(object.position).sub(last); if (!seen || a.lengthSq() > 25) a.set(0, 0, 0); if (dt > 1e-4) vel.lerp(a.divideScalar(dt), 1 - Math.exp(-4 * dt)); last.copy(object.position); seen = true; object.updateMatrixWorld(true);
      S.group.visible = api.hullOn && object.visible; S.lampLevel = api.lampLevel; S.update(f, p, vel.x, vel.z); u.uGlow.value = S.glow; u.uSway.value.set(0, 0.6, 0, U.uWind.value.length() > 0.1 ? Math.atan2(U.uWind.value.x, U.uWind.value.y) - p.yaw : 0); const h = M.helm.kind, sea = api.sea ?? (() => 0), steer = an.mode === 'steer';
      rider.update({ t: f.t, dt, boat: p, a: an, l, helm: h, gripL: steer ? S.grip('L', gl) : null, gripR: steer ? S.grip('R', gr) : null, stand, helmAt: helm, rackP: rp, rackD: rd, ship: object }, rod, tip);
      // 弦沿竿穿环
      let n = 0; rod.at(ROD.reel + rod.reelR * 0.5, 0, -0.03 - rod.reelR * 0.62, path[n++]); for (const s of rod.guides) rod.at(s, 0, -rod.style.r(s) - 0.016, path[n++]); path[n++].copy(tip); const fl = bait.kind === 'float' && (an.mode === 'wait' || an.mode === 'cast');
      line.update(f.t, dt, l, { sea, path, np: n, float: fl && l.end.y < sea(l.end.x, l.end.z), loose: an.mode === 'cast' ? 0.5 + 0.5 * Math.sin(Math.min(1, an.k ?? 0) * Math.PI) : 0 }); api.entry.copy(line.entry); api.entryOn = line.inWater;
      const show = l.on && bait.kind !== 'none' && (an.mode === 'cast' || an.mode === 'wait'); bait.mesh.visible = show;
      if (show) { if (fl && line.inWater) { const e = line.entry, bob = Math.sin(f.t * 2.3) * 0.012 + Math.sin(f.t * 3.9) * 0.006; q.setFromEuler(eu.set(Math.sin(f.t * 1.7) * 0.07 + api.dip * 0.35, 0, Math.cos(f.t * 1.3) * 0.07)); m.compose(a.set(e.x, e.y - 0.01 + bob - api.dip * 0.42, e.z), q, one); } else { a.copy(tip).sub(l.end).normalize(); if (line.inWater) a.y *= 0.35; q.setFromUnitVectors(bait.kind === 'fly' || bait.kind === 'glow' || bait.kind === 'float' ? up : fwd, a.normalize()); m.compose(l.end, q, one); } bait.mesh.matrix.copy(m); bait.mesh.matrixWorld.copy(m); }
      // 电缆：竿尾 → 音箱；竿靠架上时插到另一只
      cable.mesh.visible = api.hullOn; if (api.hullOn) { const st = smooth(0.3, 0.7, rider.stow); inv.copy(object.matrixWorld).invert(); rod.jack(a, da).applyMatrix4(inv); da.transformDirection(inv); amp.set(...M.amp).lerp(b.set(...M.ampRack), st); db.copy(a).sub(amp); db.y = 0; db.normalize().multiplyScalar(0.7); db.y = 0.25; b.set(clamp((a.x - stand.x) * 5, -1, 1) * 0.5 * (1 - st), 0, 0); cable.update(dt, a, amp, da, db, st > 0.5 ? helm.y : stand.y, b); }
      // 夜里的跟随轮廓光：总在镜头对面、偏上三十五度，把人从黑水里勾出来
      rider.chest(a); b.copy(a).sub(f.camera.position); b.y = 0; const dl = b.length(); b.divideScalar(dl || 1); const dark = S.dark; rim.x = a.x + b.x * 2.3 + b.z * 0.7; rim.z = a.z + b.z * 2.3 - b.x * 0.7; rim.y = a.y + 1.75; { const sk = U.uSkyAmb.value, mx = Math.max(sk.x, sk.y, sk.z, 1e-4), sat = 1 - Math.min(sk.x, sk.y, sk.z) / mx, g = 1 - smooth(0.12, 0.4, sat); for (let i = 0; i < 3; i++) rim.col[i] = NIGHT[i] + ([0.6, 0.68, 0.78][i] - NIGHT[i]) * g; } rim.k = object.visible ? dark * 5.5 : 0;
      kite?.update(f.t, dt, local(...M.tow, b), p.yaw, api.hullOn && steer ? clamp(p.sail) : 0, f.camera.position);
      // 给特效与镜头的挂点，一律压回水面
      const y = -rise, zs = [wl.bow + (wl.stern - wl.bow) * 0.08, 0, wl.stern - (wl.stern - wl.bow) * 0.06]; local(0, y, wl.bow, marks.bow); local(0, y, wl.stern, marks.stern); for (const s of [-1, 1] as const) { const P = s < 0 ? 'port' : 'star'; local(s * wl.x(zs[0]), y, zs[0], marks[`${P}Bow` as 'portBow']); local(s * wl.x(0), y, 0, marks[`${P}Mid` as 'portMid']); local(s * wl.x(zs[2]), y, zs[2], marks[`${P}Aft` as 'portAft']); }
      const F = M.fix; local(F.gun[0], F.gun[1] + 0.8, F.gun[2] - 0.8, marks.gun); local(-F.tie[0], F.tie[1], F.tie[2], marks.tiePort); local(F.tie[0], F.tie[1], F.tie[2], marks.tieStar); local(...F.lamp, marks.lamp); if (api.light) { api.light.position.copy(marks.lamp); api.light.intensity = 0; }
    },
    rodTip: (o) => rod.tip(o), rodAt: (s, o) => rod.at(s, 0, 0, o), get rodLen() { return rod.style.L; }, reelAt: (o) => rod.at(ROD.reel, 0, -rod.reelR - 0.03, o), head: (o) => rider.head(o), palm: (o) => rider.palm(o), setLure(k) { kind = k; bait.set(k); }, setLook(l) { look = { ...look, ...l }; rider.setLook(look); }, setPaint(p) { paint = p; },
    setShip(s) { if (s === id) return; id = s; seen = false; }, setGear(g) { gear = { ...g }; }, setMods(x) { mods = { ...x }; },
    dispose() { if (dead) return; dead = true; off(); free(); engine.lights.remove(rim); object.removeFromParent(); },
  };
  build(); const off = engine.onQuality(() => { if (!dead) { free(); build(); } }); return api;
}
