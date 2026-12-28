// 三维里的东西：鱼、鱼影、抢鱼的大鱼、挂成一串的沙丁，以及它们掀起来的水。船与人在 crew.ts，水花与光的零件在 splash.ts。只读模拟，不改模拟。
import * as THREE from 'three';
import { TAU, clamp, damp, dampAngle, lerp, smooth, wrapPi } from '../src/core/math';
import type { FishLook } from '../src/core/types';
import type { Stage } from '../src/game/stage';
import { SPECIES_MAP } from '../src/data/species';
import type { FishPose, FishView } from '../src/render/api';
import type { FrameInfo } from '../src/render/engine';
import { createFish } from '../src/render/fish/index';
import { TEX } from '../src/render/fx/atlas';
import { ORI } from '../src/render/fx/parts';
import { drape } from '../src/render/fx/water';
import { U } from '../src/render/shared';
import { Crew } from './crew';
import type { FishId, FishState, RideEvent, RideState, Shade } from './api';
import { FISH } from './spec';
import { AQUA, CREAM, GOLD, HOT, INK, P, PINK, Pops, TOP, Swells, Vee, Veil, WHITE, clock, dress, rnd, row, rr, type C3, type Skin } from './splash';

interface Doll { v: FishView; id: FishId; len: number; busy: boolean; skin: Skin; up: boolean; t: number }
/** 样片里的配色：海是蓝的，鱼就往暖里、亮里走 */
const LOOK: Record<FishId, Partial<FishLook>> = {
  sardine: { col: { back: [0.03, 0.03, 0.5], side: [1, 0.17, 0.12], belly: [1, 0.62, 0.3], fin: [1, 0.6, 0.02] }, pat: { kind: 'spots', scale: 14, amt: 0.5, col: [0.1, 0.02, 0.4] }, shine: 0.3 },
  mahi: { col: { back: [0.0, 0.52, 0.3], side: [0.95, 0.86, 0.02], belly: [1, 0.55, 0.02], fin: [0.1, 0.03, 0.85] }, pat: { kind: 'spots', scale: 18, amt: 0.6, col: [0.0, 0.1, 0.62] }, irid: 0.35, shine: 0.45 },
  whaleshark: { col: { back: [0.09, 0.02, 0.42], side: [0.2, 0.05, 0.72], belly: [1, 0.96, 0.94], fin: [0.16, 0.03, 0.6] }, pat: { kind: 'stars', scale: 22, amt: 1, col: [0.75, 1, 1] } },
};
const V = new THREE.Vector3(), W = new THREE.Vector3(), DIR = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M4 = new THREE.Matrix4(), AX = new THREE.Vector3(), AY = new THREE.Vector3(), AZ = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), R = row(), AT = new THREE.Vector3();
const EDGE = new THREE.Vector3(1, 1, 1), DANGER = new THREE.Vector3(1, 0.3, 0.22), FLASH = new THREE.Vector3(1.9, 1.5, 0.7), DEEP = new THREE.Vector3(0.55, 1.25, 1.15);
/** 一帧里鱼的摆法 */
interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; /** 拉长 */ st: number; q: THREE.Quaternion | null; f: FishPose; /** 贴水犁浪的劲头，左右偏向，尾后水柱 */ plow: number; bias: number; tail: number; /** 0..1 沉在水里的程度 */ deep: number }

export class RideView {
  /** 鱼嘴、鱼心、头尾两点（世界坐标），给镜头与界面用 */ readonly mouth = new THREE.Vector3(); readonly body = new THREE.Vector3(); readonly nose = new THREE.Vector3(); readonly tail = new THREE.Vector3(); readonly head = new THREE.Vector3();
  readonly crew: Crew;
  private pool: Doll[] = []; private fishDoll: Doll | null = null; private stealDoll: Doll | null = null; private shadeDolls = new Map<Shade, Doll[]>(); private mates: Doll[] = [];
  private veil: Veil; private pops: Pops; private vee: Vee; private swells: Swells;
  private p: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, st: 1, q: null, f: { speed: 0, turn: 0 }, plow: 0, bias: 0, tail: 0, deep: 0 };
  /** 各招之间的过渡：抬多高、颠多高、多快，侧倾、偏头、俯仰、拉长 */ private o = { lift: 0.05, hop: 0, rate: 2, roll: 0, yaw: 0, pitch: 0, st: 1, plow: 0, bias: 0, tail: 0, limp: 0 };
  /** 离得远就画得更大些：像长焦镜头，鱼在画面里总占得住 */ private big = 1; private slant = 0; private aimY = 0; private hopP = 0; private vt = 0; private dt2 = 0; private bub = 0; private cheer = 0; private slapped = false; private whirling = false; private flown = 0; private rain = { t: -1, n: 0, hit: new Uint8Array(10), sea: false, x: 0, y: 0, z: 0, lx: 0, lz: 0, h: 3, dur: 1.5 }; private hold = new THREE.Vector3(0, 2, 0); private off = new THREE.Vector3(); private stealK = 0;
  constructor(private st: Stage) { this.crew = new Crew(st); const sc = st.engine.scene; this.veil = new Veil(sc); this.pops = new Pops(sc); this.vee = new Vee(sc, st.seaAt); this.swells = new Swells(st.ocean.features); }
  /** 先把鱼都做好，打的时候不卡 */
  warm() { for (const [id, n] of [['mahi', 3], ['whaleshark', 2], ['sardine', 6]] as const) for (let i = 0; i < n; i++) this.make(id); for (let i = 0; i < 10; i++) { const m = this.make('sardine', false); m.v.object.traverse((o) => { o.castShadow = false; }); this.mates.push(m); } }
  /** 重开一局：上一局的鱼、串着的、天上飞着的都收掉 */
  reset() { this.free(this.fishDoll); this.free(this.stealDoll); this.fishDoll = this.stealDoll = null; for (const ds of this.shadeDolls.values()) for (const d of ds) this.free(d); this.shadeDolls.clear(); for (const m of this.mates) m.v.object.visible = false; this.rain.t = -1; this.whirling = false; this.flown = 0; this.o.limp = 0; this.off.set(0, 0, 0); }
  private make(id: FishId, pooled = true): Doll {
    const p = FISH[id], sp = SPECIES_MAP.get(id)!, len = ((p.len[0] + p.len[1]) / 2) * p.big, v = createFish({ id: sp.id, tier: sp.tier, clan: sp.clan, look: { ...sp.look, ...LOOK[id] } }, len, { detail: id === 'sardine' ? 1 : 2, seed: 3 + this.pool.length + this.mates.length }), skin = dress(v.object); v.object.visible = false; this.st.engine.scene.add(v.object);
    const d: Doll = { v, id, len, busy: false, skin, up: false, t: 0 }; if (pooled) this.pool.push(d); return d;
  }
  private take(id: FishId): Doll { let d = this.pool.find((x) => x.id === id && !x.busy); d ??= this.make(id); d.busy = true; d.up = false; d.t = 0; d.v.object.visible = true; for (const k of ['shadow', 'glow', 'gold'] as const) d.v.setFx(k, 0); this.tint(d, EDGE, 0, 1, 1); return d; }
  private free(d: Doll | null) { if (d) { d.busy = false; d.v.object.visible = false; } }
  private put(d: Doll, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, size: number, st = 1, q: THREE.Quaternion | null = null) { const o = d.v.object, k = size / d.len, w = k / Math.sqrt(st); o.position.set(x, y, z); if (q) o.quaternion.copy(q); else o.rotation.set(pitch, yaw, roll, 'YXZ'); o.scale.set(w, w, k * st); o.updateMatrixWorld(true); }
  /** 描边的颜色与粗细：屏幕上总有两三个像素宽，鱼越大越粗。flash 闪光；fill 提亮；clear 水下看得多清 */
  private tint(d: Doll, edge: THREE.Vector3, flash: number, fill: number, clear: number) {
    const s = d.skin, c = this.st.engine.camera, H = Math.max(1, U.uRes.value.y), o = d.v.object, L = o.scale.z * d.len, px = (L * c.projectionMatrix.elements[5]! * H * 0.5) / Math.max(1, o.position.distanceTo(c.position)); s.edge.copy(edge).lerp(FLASH, clamp(flash)); s.k.set(fill, flash, clear, 0); s.sea.value = this.st.seaAt(o.position.x, o.position.z); s.w.value = (2 * clamp(px * 0.013, 0.9, 3) * (H / 450) * (1 + 0.7 * flash)) / H; s.back.value = L * 0.06; s.show(clear > 0.2);
  }
  private seaV(x: number, z: number, y = 0) { return AT.set(x, this.st.seaAt(x, z) + y, z); }

  /** 世界时间的一帧，在 st.crew 之前 */
  place(s: RideState, f: FrameInfo) {
    clock.add(f.dt); const b = this.st.pose; this.crew.boat(s, f); this.fish(s, f); this.string(s, f); this.crew.man(s, f, this.mouth, this.cheer); if (this.crew.holdK > 0 && this.crew.hold.lengthSq() > 1) this.hold.copy(this.crew.hold).sub(V.set(b.x, b.y, b.z)); else { this.st.boat.head(this.head); this.hold.copy(this.head).sub(V.set(b.x, b.y, b.z)); this.hold.y += 0.4; }
    this.steal(s, f); this.shades(s, f); this.swells.update(f.dt); this.veil.update(); this.pops.update();
  }
  private fish(s: RideState, f: FrameInfo) {
    const q = s.fish; if (q && this.fishDoll?.id !== q.id) { this.free(this.fishDoll); if (this.stealDoll?.id === q.id) { this.fishDoll = this.stealDoll; this.stealDoll = null; } else this.fishDoll = this.take(q.id); } if (!q) { this.free(this.fishDoll); this.fishDoll = null; }
    const d = this.fishDoll, held = s.phase === 'caught' && !s.air?.over; this.cheer = held ? this.cheer + f.dt : 0; if (!held) this.slapped = false; if (!d || !q) { this.vee.step(false, 0, 0, 0, 1, 0, 0); return; }
    const cam = this.st.engine.camera.position, far = Math.hypot(q.x - cam.x, q.z - cam.z); this.big = damp(this.big, held ? 1 : clamp((far * 0.3) / q.draw, 1, q.id === 'sardine' ? 2.1 : 1.6), held ? 9 : 5, f.dt); const L = q.draw * this.big, p = this.p, sea = this.st.seaAt(q.x, q.z); p.q = null; p.st = 1; p.plow = p.tail = p.deep = 0; p.f.animT = undefined; p.f.hurt = 0; p.f.limp = 0; p.f.turn = 0; p.f.jaw = 0.2; p.f.speed = Math.hypot(q.vx, q.vz); p.x = q.x; p.z = q.z; p.y = sea + q.y; p.yaw = q.yaw; p.pitch = q.pitch; p.roll = q.roll;
    if (held) this.lifted(s, q, f, p, L); else if (s.phase === 'air') this.fly(s, q, f, p, L); else if (s.phase === 'caught') { p.pitch = -1.15; p.f.anim = 'dash'; p.deep = 1; } else this.swim(s, q, f, p, L, sea);
    this.off.multiplyScalar(Math.exp(-5 * f.dt)); p.x += this.off.x; p.y += this.off.y; p.z += this.off.z;
    const size = held && q.id === 'mahi' ? L * 0.86 : L; this.put(d, p.x, p.y, p.z, p.yaw, p.pitch, p.roll, size, p.st, p.q); d.v.update(f, p.f); d.v.object.visible = !(s.phase === 'caught' && s.air?.over && q.y < -5);
    const lit = s.phase === 'dizzy' ? (s.charge >= 1 ? q.flash : q.flash * 0.5) : q.flash, mad = q.act === 'charge' && (q.phase === 'tell' || q.phase === 'go'); d.v.setFx('glow', clamp(p.deep * (q.id === 'whaleshark' ? 0.15 : 0.6) + (mad ? 0.35 : 0))); this.tint(d, p.deep > 0.5 ? DEEP : mad ? DANGER : EDGE, lit, 1 + p.deep * 0.9, 0.92 + 0.1 * p.deep);
    this.body.set(p.x, p.y, p.z); d.v.mouth(this.mouth); DIR.set(0, 0, -1).applyQuaternion(d.v.object.quaternion); this.nose.copy(this.body).addScaledVector(DIR, size * 0.5 * p.st); this.tail.copy(this.body).addScaledVector(DIR, -size * 0.5 * p.st);
    this.plow(q, p, L, sea, f, s.phase === 'fight' || s.phase === 'dizzy' || s.phase === 'hook' || s.phase === 'lost'); this.wear(s, q, L, lit, f);
  }

  // ───── 在水面上 ─────
  /** 每一招一个身姿：先定目标，再一起平滑过去，于是招与招之间有余势 */
  private swim(s: RideState, q: FishState, f: FrameInfo, p: Pose, L: number, sea: number) {
    const o = this.o, dt = f.dt, h = FISH[q.id].heavy, t = s.t, go = q.phase === 'go', tell = q.phase === 'tell', up = q.y > 0.3, win = q.phase === 'win', dz = s.phase === 'dizzy', daze = q.daze > 0 && !up;
    // 默认：贴水冲，一颠一颠，左右甩着身子，偏向哪边就把那一侧亮出来
    const tk = Math.tanh(2.4 * Math.sin((t * 1.9) / h) - q.side * (q.act === 'swim' ? 0.7 : 0)), jig = Math.sin(t * 9 / h) * 0.13; let lift = 0.085, hop = 0.1, rate = 2.5 / h, roll = -tk * 0.5 + jig, yaw = tk * 0.62 + jig * 0.6, pitch = 0.08, st = 1.02, plow = 0.7, bias = 0, tail = 0.25, limp = 0, anim: FishPose['anim'] = 'dash', jaw = 0.25, k = 9;
    if (dz) { const c = s.charge; limp = 1; lift = 0.1 + 0.04 * c; hop = 0.05 * (1 - c); rate = 1.6 + 2 * c; roll = 0.12 * Math.sin(t * 5); yaw = 0.12 * Math.sin(t * 4); pitch = 0.08 + 0.12 * c; plow = 0.45 + 0.75 * c; st = 1 + 0.06 * c; tail = 0.5 * c; anim = 'limp'; jaw = 0.5; }
    else if (daze) { limp = 1; hop = 0.03; plow = 0.35; pitch = 0; roll = 0.5 * Math.sin(t * 6); yaw = 0.35 * Math.sin(t * 4.2); anim = 'limp'; jaw = 0.5; tail = 0; }
    else if (q.act === 'cut') {
      if (tell) { yaw = q.side * 0.7; roll = -q.side * 0.6; anim = 'turn'; p.f.turn = -q.side * 1.4; hop = 0; plow = 0.6; bias = -q.side; k = 13; } // 先蜷成一张弓
      else if (go) { roll = q.side * 0.72; yaw = q.side * 0.1; lift = 0.1; hop = 0.045; rate = 4.4 / h; plow = 1.35; bias = -q.side; tail = 0.5; st = 1.05; pitch = 0.1; k = 14; } // 压着弯横切，外侧掀起一整面水墙
    } else if (q.act === 'run') {
      if (tell) { pitch = -0.42; hop = 0; lift = 0.09; plow = 0.35; tail = 1.5; yaw = Math.sin(t * 26) * 0.1; roll = 0; anim = 'shake'; k = 14; } // 埋头刨水，尾巴后面先喷起来
      else if (go) { pitch = 0.13; hop = 0.022; rate = 6.5 / h; lift = 0.085; roll = -tk * 0.42; yaw = tk * 0.4; st = 1.13; plow = 1.2; tail = 1.35; jaw = 0.1; k = 12; } // 拉直了，像一枚贴着水的鱼雷
    } else if (q.act === 'leap') { if (tell) { lift = hop = roll = 0; yaw = 0; pitch = 0.25; plow = 0; tail = 0; } else { lift = 0; hop = 0; } }
    else if (q.act === 'charge') {
      if (tell) { const u = clamp(q.t / q.dur); lift = 0.24 * smooth(0, 0.35, u); pitch = 0.95 * smooth(0, 0.4, u); hop = 0.03; rate = 7; yaw = Math.sin(t * 17) * 0.22; roll = Math.sin(t * 17 + 1) * 0.2; anim = 'open'; jaw = 0.5; plow = 0.8; tail = 0; k = 15; } // 直起身子冲着你张嘴
      else if (go) { pitch = 0.32; lift = 0.17; hop = 0.03; rate = 5 / h; roll = Math.sin(t * 9) * 0.1; yaw = 0; plow = 1.45; tail = 0.4; anim = 'charge'; jaw = 0.9; k = 13; }
    } else if (q.act === 'dive') {
      if (tell) { lift = 0.16; pitch = -0.35; roll = 0; yaw = 0; hop = 0; plow = 0.5; tail = 0.6; k = 14; }
      else if (go) { lift = hop = roll = 0; yaw = Math.sin(t * 5) * 0.12; pitch = 0; plow = tail = 0; anim = 'dive'; p.f.animT = 1; }
    }
    const e = 1 - Math.exp(-k * dt); o.hop += (hop - o.hop) * e; o.rate = rate; o.roll += (roll - o.roll) * e; o.yaw += (yaw - o.yaw) * e; o.pitch += (pitch - o.pitch) * e; o.st += (st - o.st) * e; o.plow += (plow - o.plow) * e; o.bias += (bias - o.bias) * e; o.tail += (tail - o.tail) * e; o.limp += (limp - o.limp) * (1 - Math.exp(-7 * dt));
    const low = up || win && q.act !== 'charge' || (q.act === 'leap') || (q.act === 'dive' && go); o.lift += ((low ? 0 : lift + clamp(-q.y, 0, 0.45) / L) - o.lift) * e;
    // 打水漂：半个正弦一颠，落下那一下拍出水花
    let hopH = 0, tilt = 0; if (!low) { const was = Math.floor(this.hopP); this.hopP += dt * o.rate; const w = this.hopP - Math.floor(this.hopP); hopH = Math.sin(Math.PI * w) * o.hop * L; tilt = Math.cos(Math.PI * w) * o.hop * 1.9; if (Math.floor(this.hopP) > was && o.hop > 0.035) this.slap(q.x, q.z, L, o.hop * 9); }
    p.y = sea + q.y + o.lift * L + hopH; p.yaw += up ? 0 : o.yaw; p.roll += up ? 0 : o.roll; p.pitch += up && q.act !== 'charge' ? 0 : o.pitch + tilt; p.st = o.st; p.f.limp = o.limp; p.f.jaw = jaw; p.f.anim = up ? (this.whirling ? 'spin' : 'leap') : anim; if (this.whirling) { p.st = 1.14; p.f.turn = 1; } if (up) { p.f.jaw = 0.8; p.f.animT = undefined; }
    // 从船上看过去，直着往外游的鱼只剩一条尾巴：平时让它斜着犟，横冲时整个身子横过来，晕了就横漂着让人看见肚皮
    this.slant = damp(this.slant, up ? 0 : dz || daze ? 0.85 : q.act === 'cut' && (go || tell) ? 0.85 : q.act === 'swim' ? 0.75 : q.act === 'run' && go ? 0.5 : 0, 7, dt); if (this.slant > 0.01) { const a = Math.atan2(s.boat.x - q.x, s.boat.z - q.z) + (dz || daze ? -(q.side || 1) * 1.15 : q.act === 'cut' ? -q.side * (go ? 1.3 : 0.7) : tk * (q.act === 'run' ? 0.7 : 0.95)); this.aimY = dampAngle(this.aimY, a, 9, dt); p.yaw += wrapPi(this.aimY - p.yaw) * this.slant; } else this.aimY = p.yaw;
    if (win) p.f.hurt = 0.5; const air = clamp((p.y - sea) / (0.32 * L)); p.plow = o.plow * (1 - air * air); p.bias = o.bias; p.tail = o.tail * (1 - air); p.deep = smooth(0.1, 0.32, (sea - p.y) / L + 0.02);
    if (q.act === 'dive' && go) this.sink(q, p, L, sea, f); else if (q.act === 'leap' && tell) { this.swells.hold('leap', 'bulge', q.x, q.z, 1.1 + L * 0.32, (0.25 + L * 0.07) * smooth(0, 0.8, q.t / q.dur), dt, 9); this.fizz(q.x, p.y, q.z, L, dt, 0.8); }
    if (q.id === 'whaleshark' && s.phase === 'hook') this.swells.hold('big', 'bulge', q.x, q.z, 6.5, 0.9, dt);
    if (win && q.act === 'charge') { p.f.limp = 1; p.f.anim = 'limp'; p.yaw += q.t * 3.4 * q.side; } // 扑空了，自己打着转
  }
  /** 扎下去：尾巴朝天立一下，再直着没下去；水面留个漩涡，一大串泡，水里一条发亮的身影 */
  private sink(q: FishState, p: Pose, L: number, sea: number, f: FrameInfo) {
    const t = q.t, stand = 1 - smooth(0.42, 0.85, t), y = sea + L * (0.24 - 0.62 * t); p.y = lerp(p.y, Math.max(y, sea - L), stand); p.pitch = lerp(p.pitch, -1.5, smooth(0, 0.14, t) * (1 - smooth(0.7, 1.3, t))); p.yaw += Math.sin(t * 13) * 0.35 * stand; p.deep = Math.max(p.deep, smooth(0.35, 0.8, t)); p.f.animT = 1; p.f.speed = 9;
    const u = smooth(0.15, 0.6, t) * (1 - 0.35 * q.k); this.swells.hold('dive', 'whirlpool', q.x, q.z, 1.7 + L * 0.42, (0.45 + L * 0.11) * u, f.dt, 6); this.fizz(q.x, Math.min(p.y, sea - 0.3), q.z, L, f.dt, 1.4);
  }
  /** 从深处冒上来的泡：水里一串，水面翻开一片 */
  private fizz(x: number, y: number, z: number, L: number, dt: number, k: number) {
    if ((this.bub += dt) < 0.07) return; this.bub = 0; const st = this.st, sq = Math.sqrt(L), h = st.seaAt(x, z), kit = st.fx.kit; st.fx.play('bubbles', V.set(x, Math.min(y, h - 0.2), z), { v: 0.6 + L * 0.22 }); st.ocean.foam(x + rr(-0.4, 0.4) * sq, z + rr(-0.4, 0.4) * sq, 0.4 + 0.3 * sq, 0.3 * k); st.ocean.disturb(x, z, 0.4 + 0.2 * sq, 0.3 * k);
    kit.emit(3, { tex: TEX.bubble, ori: ORI.bill, c0: [0.85, 1, 1], a: 0.95, glow: 0.3, occl: 0.4, fin: 0.1, fout: 0.92, g: 0.3 }, (o) => { const a = rnd() * TAU, r = rnd() * 0.5 * sq; o.x = x + Math.cos(a) * r; o.z = z + Math.sin(a) * r; o.y = h + 0.02; o.vy = rr(0.05, 0.4); o.s0 = 0.03 * sq; o.s1 = rr(0.07, 0.19) * sq; o.life = rr(0.35, 0.8); o.t0 = rnd() * 0.07; }, true); // 浮到水面鼓成一个个圆泡再破
  }
  /** 肚皮拍一下水 */
  private slap(x: number, z: number, L: number, k: number) { const st = this.st; st.fx.play('splash', this.seaV(x, z), { v: 0.12 + L * 0.13 * k }); st.ocean.foam(x, z, 0.4 + L * 0.24, 0.55); st.ocean.disturb(x, z, 0.4 + L * 0.16, 0.5 * k); this.pops.add({ ...this.seaAtPop(x, z), kind: P.shock, flat: true, r0: L * 0.16, r1: L * (0.4 + 0.2 * k), life: 0.55, w: 0.34, al: 0.8 }); }
  private sp = { x: 0, y: 0, z: 0 };
  private seaAtPop(x: number, z: number, y = 0.05) { this.sp.x = x; this.sp.z = z; this.sp.y = this.st.seaAt(x, z) + y; return this.sp; }
  /** 犁开的水：两侧水帘、尾后水柱、身后 V 形浪与一道白水 */
  private plow(q: FishState, p: Pose, L: number, sea: number, f: FrameInfo, on: boolean) {
    const sp = Math.hypot(q.vx, q.vz), dx = sp > 1 ? q.vx / sp : -Math.sin(p.yaw), dz = sp > 1 ? q.vz / sp : -Math.cos(p.yaw), rx = -dz, rz = dx, sq = Math.sqrt(L / 3), half = L * 0.075, wet = on && !this.whirling && p.plow > 0.05 && p.deep < 0.6, k = p.plow * smooth(3, 10, sp); this.vee.step(wet, q.x + dx * L * 0.3, q.z + dz * L * 0.3, dx, dz, clamp(k * 1.05 + 0.1, 0, 1.4), half);
    if (!wet) { this.vt = 0; return; } this.vt += f.dt; if (this.vt < 0.034) return; this.vt = Math.min(this.vt - 0.034, 0.034); const st = this.st;
    const cam = st.engine.camera.position, face = (rx * (cam.x - q.x) + rz * (cam.z - q.z)) / Math.max(1, Math.hypot(cam.x - q.x, cam.z - q.z)), fwd = q.act === 'charge' ? 0.02 : 0.24;
    for (const e of [-1, 1]) { // 两侧：从前胸掀起，往外翻。朝镜头那一侧压低，别挡着鱼
      const b = (1 + 0.75 * e * p.bias) * (1 - 0.6 * clamp(face * e * 1.4)), w = k * b, hi = (1.2 + 3.9 * w) * sq, out = (1.1 + 1.7 * w) * sq; R.ox = q.x + dx * L * fwd + rx * e * half; R.oz = q.z + dz * L * fwd + rz * e * half; R.oy = st.seaAt(R.ox, R.oz) - 0.03; R.sx = rx * e * 0.05 * L; R.sz = rz * e * 0.05 * L; R.sy = 0.02 * L; const j = rr(0.95, 1.06); R.vx = dx * sp * 0.34 + rx * e * out * 0.35; R.vz = dz * sp * 0.34 + rz * e * out * 0.35; R.vy = hi * 0.12; R.wx = rx * e * out; R.wz = rz * e * out; R.wy = hi * j; R.k = clamp(0.35 + w * 0.6); this.veil.add(e < 0 ? 'L' : 'R', R, 0.62 + 0.16 * sq + 0.12 * w, { white: 0.14 + 0.16 * w });
    }
    if (p.tail > 0.12) { const j = rr(-0.12, 0.12) * L, hi = (1.6 + 3.3 * p.tail) * sq; R.ox = this.tail.x + rx * j * 0.3; R.oz = this.tail.z + rz * j * 0.3; R.oy = sea - 0.04; R.sx = R.sz = 0; R.sy = 0.05; R.vx = dx * sp * 0.2; R.vz = dz * sp * 0.2; R.vy = 0.3; R.wx = rx * j * 1.6 - dx * 1.4 * sq; R.wz = rz * j * 1.6 - dz * 1.4 * sq; R.wy = hi * rr(0.8, 1.15); R.k = clamp(0.35 + p.tail * 0.5); this.veil.add('T', R, 0.7 + 0.15 * sq, { white: 0.45 }); }
    st.ocean.foam(q.x - dx * L * 0.12, q.z - dz * L * 0.12, 0.35 + L * 0.17, 0.2 + 0.26 * k); st.ocean.foam(this.tail.x, this.tail.z, 0.35 + L * 0.12, 0.16 + 0.2 * k); if ((++this.n4 & 3) === 0) { st.ocean.disturb(q.x, q.z, 0.5 + L * 0.1, 0.14 + 0.24 * k); drape(st.fx.kit, q.x + dx * L * 0.25, sea + 0.15, q.z + dz * L * 0.25, L * 0.8, [dx * sp * 0.6, 3.4 * k * sq, dz * sp * 0.6], 3); }
  }
  private n4 = 0;

  // ───── 身上的光与晕 ─────
  /** 闪光时垫在身后的一团光（环由界面画）、晕着吐的泡、离水时一路甩的水珠与亮片 */
  private wear(s: RideState, q: FishState, L: number, fl: number, f: FrameInfo) {
    const b = this.body, h = this.pops; if (fl > 0.12) { const k = clamp(fl); h.hold({ x: b.x, y: b.y, z: b.z, kind: P.soft, r0: L * 0.8, r1: L * 0.8, a: GOLD, al: 0.4 * k, up: -L * 0.2 }, 0.02); }
    const daze = s.phase === 'dizzy' || (q.daze > 0 && q.y < 0.5 && s.phase === 'fight'); if (daze) { const r = Math.max(0.42, L * 0.17);
      if ((this.dt2 += f.dt) > 0.13) { this.dt2 = 0; const m = this.mouth; this.st.fx.kit.emit(1, { x: m.x, y: m.y + 0.05, z: m.z, tex: TEX.bubble, ori: ORI.bill, c0: [0.9, 1, 1], a: 0.95, glow: 0.35, occl: 0.4, fin: 0.06, fout: 0.94, g: -1.6, drag: 1.4, turb: 0.25, vx: q.vx * 0.8 + rr(-0.6, 0.6), vz: q.vz * 0.8 + rr(-0.6, 0.6), vy: rr(1, 2), s0: 0.04 * r + 0.02, s1: rr(0.22, 0.5) * r, life: rr(0.7, 1.2) }, undefined, true); } }
    const fast = q.y > 0.35 && s.phase !== 'caught'; if (!fast) { this.flown = 0; this.veil.cut('A'); this.veil.cut('B'); return; }
    // 离水：先拖着一整片水帘，之后一路甩水珠、闪亮片
    this.flown += f.dt; this.at2 += f.dt; if (this.at2 < 0.028) return; this.at2 = 0; const sp = Math.hypot(q.vx, q.vy, q.vz), cam = this.st.engine.camera.position, whip = this.whirling, big = q.id === 'whaleshark', age = this.flown;
    AZ.set(q.vx, q.vy, q.vz).divideScalar(sp || 1); AX.set(cam.x - b.x, cam.y - b.y, cam.z - b.z).cross(AZ).normalize(); const w = L * 0.3, thick = whip ? 0.85 : clamp(1.4 - age * (s.phase === 'air' ? 2.3 : 2.6)); if (thick > 0.08 && !(big && s.phase === 'air' && age > 1)) { const g = L * 0.16; R.ox = this.tail.x * 0.7 + b.x * 0.3 - AX.x * w * 0.5 - AZ.x * g; R.oy = this.tail.y * 0.7 + b.y * 0.3 - AX.y * w * 0.5 - AZ.y * g; R.oz = this.tail.z * 0.7 + b.z * 0.3 - AX.z * w * 0.5 - AZ.z * g; R.sx = AX.x * w; R.sy = AX.y * w; R.sz = AX.z * w; const d = whip ? 0.1 : 0.3; R.vx = q.vx * d; R.vy = Math.max(0, q.vy) * d + 0.4; R.vz = q.vz * d; R.wx = AX.x * 0.7; R.wy = AX.y * 0.7; R.wz = AX.z * 0.7; R.k = thick; this.veil.add('A', R, whip ? 0.42 : 0.7, { white: 0.05, g: 8, along: true }); if (!whip) { AY.crossVectors(AX, AZ).normalize(); R.ox += AX.x * w * 0.5 - AY.x * w * 0.4; R.oy += AX.y * w * 0.5 - AY.y * w * 0.4; R.oz += AX.z * w * 0.5 - AY.z * w * 0.4; R.sx = AY.x * w * 0.8; R.sy = AY.y * w * 0.8; R.sz = AY.z * w * 0.8; this.veil.add('B', R, 0.7, { white: 0.1, g: 8, along: true }); } }
    drape(this.st.fx.kit, b.x, b.y, b.z, L * 0.85, [q.vx * 0.7, Math.max(q.vy, -2) * 0.7, q.vz * 0.7], big ? (age < 0.8 ? 4 : 0) : 3); if (rnd() < 0.42) { const a = rr(-0.45, 0.45) * L; h.add({ x: b.x + DIR.x * a + rr(-0.1, 0.1) * L, y: b.y + DIR.y * a + rr(-0.12, 0.12) * L, z: b.z + DIR.z * a + rr(-0.1, 0.1) * L, vx: q.vx, vy: q.vy, vz: q.vz, kind: P.spark, r0: L * rr(0.1, 0.24), r1: L * 0.07, life: rr(0.16, 0.34), a: WHITE, b: rnd() < 0.5 ? CREAM : AQUA, rot: rr(-0.3, 0.3), up: L * 0.25 }); }
  }
  private at2 = 0;

  // ───── 在天上 ─────
  /** 甩上天：到顶时翻过来，肚皮冲着镜头；巨物则平平地从头顶过，肚皮下淌水如雨 */
  private fly(s: RideState, q: FishState, f: FrameInfo, p: Pose, L: number) {
    const a = s.air!, u = clamp(a.t / a.dur), sp = Math.hypot(q.vx, q.vz); p.f.anim = 'leap'; p.f.jaw = 0.7; p.f.speed = 8; p.y = Math.max(p.y, this.st.seaAt(q.x, q.z) - 0.3 * L); p.st = 1 + 0.16 * (1 - smooth(0, 0.16, u)) * (a.bounce ? 0 : 1);
    if (a.over) { // 鲸鲨
      p.yaw = Math.atan2(-q.vx, -q.vz); p.pitch = clamp(Math.atan2(q.vy, sp + 3) * 0.95, -1.15, 1.15); p.roll = 0.22 * Math.sin(a.t * 1.3) + 1.1 * smooth(0.62, 1, u); p.f.anim = 'swim'; p.f.jaw = 0.55; p.f.speed = 14; p.st = 1; this.pour(q, L, f); const g = this.seaAtPop(q.x, q.z, 0.12), hi = clamp((p.y - g.y) / 20); this.pops.hold({ x: g.x, y: g.y, z: g.z, kind: P.shade, flat: true, r0: L * (0.5 + 0.12 * hi), r1: L * (0.5 + 0.12 * hi), a: INK, al: 0.62 - 0.2 * hi, rot: p.yaw, up: 0.3 }, 0.01); return;
    }
    const w = a.bounce ? 0 : smooth(0.3, 0.44, u) * (1 - smooth(0.56, 0.7, u));
    E.set(p.pitch, p.yaw, p.roll, 'YXZ'); Q1.setFromEuler(E); if (w > 0.001) { const c = this.st.engine.camera, e = c.matrixWorld.elements; AY.set(p.x - c.position.x, p.y - c.position.y, p.z - c.position.z).normalize(); AX.set(e[0]!, e[1]!, e[2]!); AZ.copy(AX).multiplyScalar(a.off > 0 ? -1 : 1).addScaledVector(V.set(0, 1, 0), -0.4); AZ.addScaledVector(AY, -AZ.dot(AY)).normalize(); AX.crossVectors(AY, AZ); M4.makeBasis(AX, AY, AZ); Q2.setFromRotationMatrix(M4); E.set(0, 0, Math.sin(s.t * 7) * 0.35, 'YXZ'); Q2.multiply(Q3.setFromEuler(E)); Q1.slerp(Q2, w); } p.q = Q1;
  }
  /** 巨物肚皮下淌着的水：几道水帘 */
  private pour(q: FishState, L: number, f: FrameInfo) {
    this.pt += f.dt; if (this.pt < 0.045) return; this.pt = 0; const v = this.veil, y0 = this.body.y - L * 0.07; W.copy(this.nose).sub(this.tail).divideScalar(L); const rx = -W.z, rz = W.x;
    for (let i = 0; i < 3; i++) { const u = 0.26 - i * 0.24, w = L * (0.13 - i * 0.025); R.ox = this.body.x + W.x * L * u - rx * w; R.oy = y0 + W.y * L * u; R.oz = this.body.z + W.z * L * u - rz * w; R.sx = rx * w * 2; R.sy = 0; R.sz = rz * w * 2; R.vx = q.vx * 0.72; R.vy = q.vy * 0.5; R.vz = q.vz * 0.72; R.wx = rr(-0.5, 0.5); R.wy = rr(-0.4, 0.4); R.wz = rr(-0.5, 0.5); R.k = rr(0.3, 0.7) * clamp(1.1 - this.flown * 0.3, 0.3, 1); v.add('P' + i, R, 1.3, { white: 0.1, g: 11, gap: 0.2 }); }
    drape(this.st.fx.kit, this.body.x - W.x * L * 0.15, y0 - 0.4, this.body.z - W.z * L * 0.15, L * 0.6, [q.vx * 0.8, Math.min(0, q.vy) - 2, q.vz * 0.8], 3);
  }
  private pt = 0;
  /** 接到手：砸进怀里，尾巴抽一下脸，再举过头顶扭 */
  private lifted(s: RideState, q: FishState, f: FrameInfo, p: Pose, L: number) {
    const t = this.cheer, b = this.st.pose, up = smooth(0.42, 0.68, t), slap = Math.sin(clamp((t - 0.2) / 0.22) * Math.PI), h = this.hold, on = this.crew.holdK > 0 && this.crew.hold.lengthSq() > 1; this.st.boat.head(this.head);
    p.x = b.x + h.x; p.y = b.y + h.y + (on ? L * 0.02 : lerp(-0.75, 0.25 + L * 0.06, up)); p.z = b.z + h.z; p.yaw = s.ref + 0.85 + slap * 0.95 * (1 - up) + Math.sin(t * 15) * 0.13 * up; p.pitch = lerp(0.35 - 0.5 * slap, -0.06 + Math.sin(t * 11) * 0.12, up); p.roll = lerp(0.9, 0.3 + Math.sin(t * 13) * 0.2, up); p.st = 1 - 0.16 * Math.exp(-t * 9) * Math.cos(t * 26); p.f.anim = 'shake'; p.f.jaw = 0.75; p.f.speed = 6; p.f.turn = slap * 1.4; p.y += Math.max(0, Math.sin(t * 7.4)) * 0.1 * up;
    if (!this.slapped && t > 0.3) { this.slapped = true; const c = this.head, k = q.id === 'sardine' ? 0.7 : 1.1; this.pops.add({ x: c.x, y: c.y, z: c.z, vx: s.boat.vx, vz: s.boat.vz, kind: P.bang, r0: 0.45 * k, r1: 0.8 * k, life: 0.17, a: WHITE, b: PINK, w: 9, up: 0.5 }); this.pops.add({ x: c.x, y: c.y, z: c.z, vx: s.boat.vx, vz: s.boat.vz, kind: P.rays, r0: 0.55 * k, r1: 1.5 * k, life: 0.34, a: CREAM, b: WHITE, w: 11, up: 0.45 }); drape(this.st.fx.kit, c.x, c.y + 0.1, c.z, 1.4, [s.boat.vx, 2.4, s.boat.vz], 16); }
    if ((this.dt2 += f.dt) > 0.05) { this.dt2 = 0; drape(this.st.fx.kit, p.x, p.y, p.z, L * 0.7, [s.boat.vx * 1.6, 1.4, s.boat.vz * 1.6], 2); if (rnd() < 0.4) this.pops.add({ x: p.x + DIR.x * rr(-0.4, 0.4) * L, y: p.y + rr(-0.1, 0.16) * L, z: p.z + DIR.z * rr(-0.4, 0.4) * L, vx: s.boat.vx, vz: s.boat.vz, kind: P.spark, r0: L * 0.14, r1: L * 0.05, life: 0.3, a: WHITE, b: CREAM, up: 0.5 }); }
  }

  // ───── 一串沙丁 ─────
  /** 上钩后挂成一串在后头颠；一甩全上天，散开，一条条砸回船里、人身上，蹦跶 */
  private string(s: RideState, f: FrameInfo) {
    const st = this.st, q = s.fish, G = this.rain, sar = q?.id === 'sardine', b = st.pose; let n = sar ? Math.min(10, q.mates + (q.mates > 6 ? 2 : 0)) : 0;
    if (G.t >= 0) { G.t += f.dt; n = G.n; if (G.t > 5 || (s.phase === 'cruise' && G.t > 2.6 && s.pt > 0.5)) { G.t = -1; n = 0; } }
    this.mates.forEach((p, i) => {
      p.v.object.visible = i < n; if (i >= n) return; const size = (sar ? q.draw * this.big : 1.4) * (0.86 + 0.13 * Math.sin(i * 5));
      if (G.t < 0) { const k = (i + 1) / (n + 2), w = Math.sin(s.t * 7.5 + i * 1.9), side = i & 1 ? 1 : -1; V.lerpVectors(this.body, st.tip, k * 0.66); V.x += Math.cos(q!.yaw) * side * (0.35 + 0.2 * w); V.z -= Math.sin(q!.yaw) * side * (0.35 + 0.2 * w); const h = st.seaAt(V.x, V.z), hop = Math.abs(Math.sin(s.t * 6.5 + i * 2.1)) * 0.42, y = h + 0.12 + hop + (q!.y > 0.3 ? q!.y * (1 - k * 0.7) : 0); this.put(p, V.x, y, V.z, q!.yaw + w * 0.5, 0.35 * Math.cos(s.t * 6.5 + i * 2.1), side * 0.7 + w * 0.5, size); if (hop < 0.05 && !p.up) { p.up = true; st.ocean.foam(V.x, V.z, 0.8, 0.5); drape(st.fx.kit, V.x, h + 0.1, V.z, 0.8, [q!.vx * 0.5, 2.4, q!.vz * 0.5], 4); } else if (hop > 0.2) p.up = false; p.v.update(f, { speed: 9, turn: 0, jaw: 0.5, anim: 'dash' }); this.tint(p, EDGE, clamp(q!.flash), 1, 0.9); return; }
      // 鱼雨：顺着领头那条的弧线一条接一条上天，散开，各落各的。船接着了就掉进船里、人身上；被抢了就全落回海里
      const D = G.dur * (0.96 + 0.05 * (i % 3)) + 0.07 * i, u = G.t / D, a = i * 2.4 + 0.6, r = G.sea ? 1.6 + (i % 4) * 0.7 : i === 0 ? 0 : 0.25 + (i % 5) * 0.24, cy = Math.cos(b.yaw), sy = Math.sin(b.yaw), lx = Math.cos(a) * r * (G.sea ? 1 : 0.62), lz = Math.sin(a) * r + (G.sea ? 0 : i === 0 ? -0.8 : 0.35), tx = G.sea ? G.lx + lx : b.x + lx * cy + lz * sy, tz = G.sea ? G.lz + lz : b.z - lx * sy + lz * cy, out = !G.sea && i % 4 === 3, deck = G.sea ? st.seaAt(tx, tz) - 0.2 : i === 0 ? b.y + 1.95 : b.y + 0.42;
      if (u < 1) { const k = clamp((G.t - 0.045 * (i + 1)) / (D - 0.045 * (i + 1))), H = G.h * (0.82 + 0.09 * (i % 5)), e = smooth(0.45, 1, k), wob = Math.sin(k * Math.PI) * (0.55 + (i % 4) * 0.42); this.put(p, lerp(lerp(G.x, G.lx, k), tx, e) + Math.cos(a) * wob, lerp(G.y, deck, k) + 4 * H * k * (1 - k), lerp(lerp(G.z, G.lz, k), tz, e) + Math.sin(a) * wob, i * 1.3 + G.t * 5, Math.sin(G.t * 6 + i) * 1.1, G.t * 11 + i, size); p.v.update(f, { speed: 9, turn: 0, jaw: 0.6, anim: 'leap' }); G.hit[i] = 0; const o = p.v.object.position; if (rnd() < 0.08) this.pops.add({ x: o.x, y: o.y, z: o.z, kind: P.spark, r0: 0.36, r1: 0.1, life: 0.26, a: WHITE, b: AQUA, up: 0.3 }); if (f.frame % 5 === i % 5) drape(st.fx.kit, o.x, o.y, o.z, 0.8, [s.boat.vx * 0.5, 0.6, s.boat.vz * 0.5], 1); }
      else {
        const T = G.t - D; if (!G.hit[i]) { G.hit[i] = 1; if (G.sea) st.fx.play('splash', this.seaV(tx, tz), { v: 0.5 }); else { drape(st.fx.kit, tx, deck + 0.1, tz, 0.9, [s.boat.vx * 1.8, 2.6, s.boat.vz * 1.8], 6); this.pops.add({ x: tx, y: deck, z: tz, vx: s.boat.vx, vz: s.boat.vz, kind: P.rays, r0: 0.3, r1: 0.85, life: 0.26, a: WHITE, b: AQUA, w: 8, up: 0.4 }); } }
        const flop = Math.abs(Math.sin(T * 9 + i)) * 0.42 * Math.exp(-T * 0.35), slide = out ? T * 1.7 : 0; if (G.sea || (out && T > 0.75)) { if (out && G.hit[i] === 1 && !G.sea) { G.hit[i] = 2; st.fx.play('splash', this.seaV(tx + cy * lx * 2, tz - sy * lx * 2), { v: 0.5 }); } p.v.object.visible = false; return; }
        const fall = i === 0 ? smooth(0.35, 0.75, T) : 0, X = lx + Math.sign(lx || 1) * slide, y = lerp(deck, b.y + 0.42, fall) + flop + (out ? Math.sin(clamp(T / 0.75) * Math.PI) * 0.7 : 0), z2 = lz + (i === 0 ? -0.5 * fall : 0); this.put(p, b.x + X * cy + z2 * sy, y, b.z - X * sy + z2 * cy, i * 1.7 + Math.sin(T * 9 + i) * 0.5, 0.15, 1.35 + Math.sin(T * 18 + i) * 0.5, size * 0.92 * (1 - smooth(3.6, 4.4, T))); p.v.update(f, { speed: 5, turn: Math.sin(T * 16 + i) * 1.4, jaw: 0.7, anim: 'shake' });
      }
      this.tint(p, EDGE, 0, 1, 0.9);
    });
  }

  // ───── 抢鱼 ─────
  /** 水下的黑影绕着落点转，一圈比一圈清楚；然后张着嘴蹿出来，在半空一口吞掉 */
  private steal(s: RideState, f: FrameInfo) {
    const q = s.air?.steal; if (!q || q.k <= 0.02) { this.free(this.stealDoll); this.stealDoll = null; this.stealK = 0; return; } if (!this.stealDoll) this.stealDoll = this.take(q.id); const d = this.stealDoll, st = this.st, h = st.seaAt(q.x, q.z), big = q.id === 'whaleshark', grow = big || s.phase === 'caught' ? 1 : 1.5, L = q.draw * grow; let x = q.x, y = h + q.y, z = q.z, yaw = q.yaw, pitch = q.pitch, roll = 0;
    if (!q.go) { // 先是水面底下一条鱼形的黑影，绕着落点转；越转越实，最后脊背与背鳍划开水
      const k = q.k, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rise = smooth(0.45, 1, k), g = this.seaAtPop(x, z, 0.14 + 0.03 * L); y = h + lerp(-0.42 * L - 0.6, 0.015 * L, rise); roll = -0.3; d.v.setFx('shadow', lerp(0.97, 0.45, rise)); d.v.setFx('glow', 0); this.put(d, x, y, z, yaw, pitch, roll, L); d.v.update(f, { speed: 10, turn: 0.8, jaw: 0.15 + 0.6 * k, anim: 'dash' }); this.tint(d, DANGER, 0, 1, 0.21 + 0.6 * k); d.skin.show(k > 0.4);
      this.pops.hold({ x: g.x, y: g.y, z: g.z, kind: P.shade, flat: true, r0: L * 0.62, r1: L * 0.62, a: INK, al: 0.75 * smooth(0, 0.6, k) * (1 - 0.55 * rise), rot: yaw + Math.sin(s.t * 9) * 0.1, up: 0.2 }, 0.01);
      this.swells.hold('steal', 'bulge', x, z, 1.4 + L * 0.42, (0.3 + L * 0.1) * k, f.dt, 6); if ((d.t += f.dt) > 0.045) { d.t = 0; const sq = Math.sqrt(L); st.ocean.foam(x - fx * L * 0.3, z - fz * L * 0.3, 0.4 + L * 0.12, 0.14 + 0.4 * k); st.ocean.disturb(x + fx * L * 0.3, z + fz * L * 0.3, 0.4 + L * 0.14, 0.4 * k); if (k > 0.4) for (const e of [-1, 1]) { const w = L * 0.07, v = (0.6 + 2.6 * rise) * sq, rx = -fz * e, rz = fx * e; R.ox = x + fx * L * 0.2 + rx * w; R.oz = z + fz * L * 0.2 + rz * w; R.oy = h - 0.03; R.sx = rx * 0.05; R.sz = rz * 0.05; R.sy = 0.05; R.vx = fx * 2 + rx * 0.5; R.vz = fz * 2 + rz * 0.5; R.vy = 0.3; R.wx = rx * v * 0.6; R.wz = rz * v * 0.6; R.wy = v; R.k = 0.3 + 0.5 * rise; this.veil.add(e < 0 ? 'SL' : 'SR', R, 0.6, { white: 0.4 }); } } this.stealK = 0; return;
    }
    // 蹿起：嘴对准那条鱼，身子在后面拖着水。dry 是鱼已经被人接走，它扑了个空
    const o = d.v.object; this.stealK = Math.min(1, this.stealK + f.dt / 0.14); d.v.setFx('shadow', 0); d.v.setFx('glow', 0.35); const u = clamp((y - h + 1) / 4), dry = s.phase === 'caught'; pitch = dry ? q.pitch : lerp(1.35, big ? 0.85 : 0.6, u); roll = Math.sin(s.t * 6) * 0.25; const fx = -Math.sin(yaw) * Math.cos(pitch), fz = -Math.cos(yaw) * Math.cos(pitch), fy = Math.sin(pitch), m = dry ? 0 : (big ? 0.4 : 0.36) * L * this.stealK; x -= fx * m; y -= fy * m; z -= fz * m;
    this.put(d, x, y, z, yaw, pitch, roll, L, 1.08); d.v.update(f, { speed: 14, turn: 0, jaw: 0.75, anim: 'open' }); this.tint(d, EDGE, 0, 1.15, 0.95); if (!dry) this.off.set(-fx * m, -fy * m, -fz * m);
    if ((d.t += f.dt) > 0.026) { d.t = 0; const w = L * 0.3, rx = Math.cos(yaw), rz = -Math.sin(yaw), vy = 7 + L * 0.5; for (const [id, e] of [['S0', 0], ['S1', 1]] as const) { const ax = e ? -Math.sin(yaw) : rx, az = e ? -Math.cos(yaw) : rz; R.ox = x - fx * L * 0.25 - ax * w; R.oy = y - fy * L * 0.25; R.oz = z - fz * L * 0.25 - az * w; R.sx = ax * w * 2; R.sy = 0; R.sz = az * w * 2; R.vx = fx * 2; R.vy = vy * 0.45; R.vz = fz * 2; R.wx = ax * 1.2; R.wy = rr(-0.6, 0.6); R.wz = az * 1.2; R.k = 1; this.veil.add(id, R, 1, { white: 0.42, g: 9 }); } drape(st.fx.kit, o.position.x, o.position.y, o.position.z, L, [0, 5, 0], 8); }
  }

  // ───── 找得到的鱼 ─────
  /** 都在水面上闹腾，老远就看得见：沙丁成群蹦，鲯鳅一跃老高，鲸鲨露着背喷水 */
  private shades(s: RideState, f: FrameInfo) {
    for (const [q, ds] of this.shadeDolls) if (!s.shades.includes(q)) { for (const d of ds) this.free(d); this.shadeDolls.delete(q); }
    const st = this.st, cam = st.engine.camera.position;
    for (const q of s.shades) {
      let ds = this.shadeDolls.get(q); if (!ds) this.shadeDolls.set(q, (ds = Array.from({ length: q.id === 'sardine' ? 5 : 1 }, () => this.take(q.id)))); const p = FISH[q.id], size = ((p.len[0] + p.len[1]) / 2) * p.big, sar = q.id === 'sardine', big = q.id === 'whaleshark', far = Math.hypot(q.x - cam.x, q.z - cam.z);
      for (let i = 0; i < ds.length; i++) {
        const d = ds[i]!, T = big ? 5.5 : sar ? 0.95 + i * 0.09 : 2.3, u = ((s.t + i * 1.31) / T) % 1, air = big ? 0 : sar ? 0.62 : 0.5, k = u < air ? u / air : -1, hi = sar ? 1.05 + 0.25 * (i % 3) : 2.1, a = i * 1.26 + q.yaw, r = sar ? 0.5 + 0.42 * (i % 3) : 0, go = sar ? (k >= 0 ? k - 0.5 : 0) * 1.6 : 0, yaw = q.yaw + (sar ? i * 0.5 - 1 : 0), x = q.x + Math.cos(a) * r - Math.sin(yaw) * go, z = q.z + Math.sin(a) * r - Math.cos(yaw) * go, h = st.seaAt(x, z), y = k >= 0 ? 4 * hi * k * (1 - k) - 0.1 : big ? -0.04 * size + 0.25 * Math.sin(s.t * 1.1) : -0.35, sz = size * (0.4 + 0.6 * q.k), kick = k >= 0 ? (0.5 - k) * 2.2 : big ? 0.06 * Math.sin(s.t * 1.1 + 1) : 0;
        this.put(d, x, h + y - (1 - q.k) * 2, z, yaw + (!sar && !big && k >= 0 ? k * 1.6 : 0), kick, k >= 0 ? (sar ? 0.8 : k * TAU) : 0, sz * (sar ? 1.12 : 1.1)); d.v.update(f, { speed: big ? 5 : 7, turn: 0, jaw: 0.15, anim: k >= 0 ? 'leap' : 'swim' }); this.tint(d, EDGE, 0, 1.1, big ? 0.6 : 0.9); const up = k >= 0;
        if (up !== d.up) { d.up = up; if (q.k > 0.6) { st.fx.play('splash', this.seaV(x, z), { v: sar ? 0.6 : 2.2 }); st.ocean.foam(x, z, sar ? 1 : 2, 0.7); if (up && far > 12) this.pops.add({ x, y: h + hi * 0.8, z, kind: P.spark, r0: far * 0.055, r1: far * 0.02, life: 0.5, t0: T * air * 0.35, a: WHITE, b: sar ? CREAM : GOLD, up: 1 }); } }
        if (big) { if (far < 45) this.swells.hold('shade', 'bulge', x, z, 6.5, 0.55 * q.k, f.dt, 2); d.t += f.dt; const W2 = Math.floor(d.t / 2.6); if (W2 !== Math.floor((d.t - f.dt) / 2.6) && q.k > 0.6) { V.set(x - Math.sin(yaw) * sz * 0.3, h, z - Math.cos(yaw) * sz * 0.3); st.fx.play('spout', V, { v: 1.7 }); } if (f.frame % 7 === 0) { st.ocean.foam(x + rr(-2, 2), z + rr(-2, 2), 2.2, 0.55); st.ocean.disturb(x, z, 2.6, 0.35); } }
        else if (sar && f.frame % 8 === i) st.ocean.foam(x, z, 0.9, 0.35);
      }
    }
  }

  // ───── 一次性的 ─────
  /** 干净的爆点：一记锯齿闪、一把放射光条、几粒星屑；大场面（n > 8）才多一圈环，平时界面已经有环了。垫在鱼身后，不挡鱼 */
  private burst(x: number, y: number, z: number, r: number, a: C3, b: C3, n = 8, up = TOP, vx = 0, vz = 0) {
    const h = this.pops; h.add({ x, y, z, vx, vz, kind: P.bang, r0: r * 0.55, r1: r * 1.25, life: 0.18, a: WHITE, b: a, w: 13, rot: rnd() * 6, up: up < 0 ? up : -r * 0.35 }); h.add({ x, y, z, vx, vz, kind: P.rays, r0: r * 0.8, r1: r * 2.6, life: 0.4, a: CREAM, b: a, w: 15, rot: rnd() * 6, up }); if (n > 8) h.add({ x, y, z, vx, vz, kind: P.ring, r0: r * 0.8, r1: r * 1.6, life: 0.34, a: WHITE, b: a, w: 0.1, up });
    for (let i = 0; i < n; i++) { const t = (i / n) * TAU + rnd(), v = r * rr(2.2, 4.6), e = this.st.engine.camera.matrixWorld.elements, c = Math.cos(t) * v, s = Math.sin(t) * v; h.add({ x, y, z, vx: vx + e[0]! * c + e[4]! * s, vy: e[1]! * c + e[5]! * s + r, vz: vz + e[2]! * c + e[6]! * s, g: 5, kind: P.spark, r0: r * rr(0.24, 0.4), r1: r * 0.05, life: rr(0.45, 0.8), a: WHITE, b: i & 1 ? a : b, rot: rnd(), up: TOP }); }
  }
  /** 砸水：水柱、环浪、一圈圈白沫 */
  private crash(x: number, z: number, size: number, k = 1) {
    const st = this.st, c = this.seaV(x, z), kit = st.fx.kit, sq = Math.sqrt(size), y = c.y; st.fx.play('splash', c, { v: size > 7 ? size * 1.7 * k : Math.min(2.4, size * 1.5 * k) }); // 近处的水点别糊住人
    kit.sheet({ x, y, z, r: size * 0.16, vr: 0.5 * sq, vy: (4.2 + 2.1 * sq) * k, T: 0.34, white: 0.75, jag: 0.5, drag: 0.1, rep: 3 }); kit.sheet({ x, y, z, t0: 0.05, r: size * 0.34, vr: 2.6 * sq, vy: (2.6 + 1.2 * sq) * k, T: 0.24, white: 0.6, jag: 0.6, drag: 0.12, rep: 5 });
    if (size < 5) { const g = this.seaAtPop(x, z, 0.06); this.pops.add({ x: g.x, y: g.y, z: g.z, kind: P.shock, flat: true, r0: size * 0.3, r1: size * 2.3 + 1, life: 1.05, w: 0.34, up: 0.5 }); } // 再大的浪把水面拱得太陡，平躺的一圈贴不住，交给海面自己起沫
    if (size < 7) this.swells.ring(x, z, 0.16 + size * 0.11 * k, 5 + sq * 1.6, 1.3 + size * 0.1, 0.7 + size * 0.16); st.ocean.disturb(x, z, size, 1.4); st.ocean.foam(x, z, size * 0.6 + 0.4, 0.8); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; st.ocean.foam(x + Math.cos(a) * size, z + Math.sin(a) * size, 0.5 + size * 0.25, 0.55); }
  }
  /** 船边一圈水 */
  private skirt(s: RideState, k: number) { const st = this.st, m = st.boat.marks, kit = st.fx.kit; for (const p of [m.portMid, m.starMid, m.portBow, m.starBow, m.portAft, m.starAft, m.stern]) { const dx = p.x - s.boat.x, dz = p.z - s.boat.z, l = Math.hypot(dx, dz) || 1; kit.sheet({ x: p.x + (dx / l) * 0.2, y: st.seaAt(p.x, p.z), z: p.z + (dz / l) * 0.2, r: 0.35, vr: 0.4, vy: 4.4 * k, T: 0.22, arc: 2.6, drift: [(dx / l) * 2.6 * k + s.boat.vx * 0.5, (dz / l) * 2.6 * k + s.boat.vz * 0.5], white: 0.55, jag: 0.6, rep: 2 }); st.ocean.foam(p.x, p.z, 1.1, 0.9); } }
  event(e: RideEvent, s: RideState) {
    const fx = this.st.fx, st = this.st, b = this.body, L = s.fish?.draw ?? 1.2;
    switch (e.k) {
      case 'plop': fx.play('splash', this.seaV(e.x, e.z), { v: 0.7 }); { const g = this.seaAtPop(e.x, e.z); this.pops.add({ x: g.x, y: g.y, z: g.z, kind: P.shock, flat: true, r0: 0.3, r1: 1.8, life: 0.7, w: 0.3 }); } break;
      case 'bite': this.whirling = false; if (s.chain === 1) this.big = 1.3; this.o.limp = 0; if (s.chain === 1) { const f = s.fish!; const c = this.seaV(f.x, f.z, 0.9); this.burst(c.x, c.y, c.z, 0.7 + L * 0.2, AQUA, WHITE, 6); if (e.id === 'whaleshark') this.crash(f.x, f.z, 5); } break;
      case 'leave': fx.play('breach', this.seaV(e.x, e.z), { v: e.size, dir: W.set(0, 1, 0) }); st.ocean.foam(e.x, e.z, 0.6 + e.size * 0.5, 0.9); st.ocean.disturb(e.x, e.z, e.size * 0.6, 0.8); this.flown = 0; { const g = this.seaAtPop(e.x, e.z, 0.06); this.pops.add({ x: g.x, y: g.y, z: g.z, kind: P.shock, flat: true, r0: e.size * 0.3, r1: e.size * 1.5 + 0.8, life: 0.9, w: 0.36 }); } break;
      case 'splash': this.crash(e.x, e.z, e.size * 0.62, 0.8); break;
      case 'slam': { this.whirling = false; const big = e.size > 7, w = big ? e.size : Math.max(1.7, e.size * 1.5), c = this.seaV(e.x, e.z); this.crash(e.x, e.z, w, big ? 1.15 : 1.35); if (!big) { fx.kit.sheet({ x: c.x, y: c.y, z: c.z, t0: 0.04, r: 0.3 + w * 0.12, vr: 0.5, vy: 8.5 + w, T: 0.42, white: 0.55, jag: 0.8, drag: 0.08, rep: 3 }); drape(fx.kit, c.x, c.y + 0.4, c.z, w * 1.4, [0, 7, 0], 12); this.burst(c.x, c.y + 0.5, c.z, 0.5 + w * 0.3, WHITE, AQUA, 6); } break; }
      case 'whip': this.whirling = true; this.flown = 0; this.veil.cut('A'); this.burst(b.x, b.y, b.z, L * (e.sweet ? 0.5 : 0.36), e.sweet ? GOLD : AQUA, e.sweet ? PINK : WHITE, e.sweet ? 12 : 6); break;
      case 'win': this.burst(b.x, b.y, b.z, 0.35 + L * 0.34, GOLD, AQUA); break;
      case 'pop': { const c = this.seaV(b.x, b.z); this.crash(c.x, c.z, 0.9 + L * 0.42, 1.35); break; }
      case 'go': if (e.id === 'dive') { const f = s.fish!; const g = this.seaAtPop(f.x, f.z); for (let i = 0; i < 2; i++) this.pops.add({ x: g.x, y: g.y, z: g.z, kind: P.shock, flat: true, r0: L * 0.2, r1: L * (0.75 + 0.3 * i), life: 0.9, t0: i * 0.16, w: 0.34 }); } else if (e.id === 'run' || e.id === 'charge') { fx.play('splash', this.seaV(this.tail.x, this.tail.z), { v: 0.5 + L * 0.35 }); } break;
      case 'boost': fx.play('splash', this.seaV(st.boat.marks.stern.x, st.boat.marks.stern.z), { v: 1.6 }); break;
      case 'ram': this.burst(s.boat.x, st.pose.y + 0.9, s.boat.z, 1.5, HOT, GOLD, 10, -1, s.boat.vx, s.boat.vz); fx.play('splash', this.seaV(s.boat.x, s.boat.z), { v: 2.4 }); break;
      case 'over': fx.play('splash', this.seaV(s.boat.x, s.boat.z), { v: 2.4 }); break; case 'bump': fx.play('splash', this.seaV(e.x, e.z), { v: 1.2 }); break;
      case 'land': if (e.v > 0.25) fx.play('splash', this.seaV(s.boat.x, s.boat.z), { v: 0.8 + e.v * 1.6 }); break; case 'snap': this.whirling = false; break;
      case 'full': this.burst(b.x, b.y, b.z, 0.3 + L * 0.28, GOLD, WHITE, 6); break;
      case 'toss': this.flown = 0; this.whirling = false; this.burst(b.x, b.y, b.z, 0.4 + L * (e.full ? 0.42 : 0.26), e.full ? GOLD : AQUA, e.full ? PINK : WHITE, e.full ? 14 : 6); if (e.id === 'sardine') { const G = this.rain; G.t = 0; G.n = Math.min(10, s.fish!.mates + (s.fish!.mates > 6 ? 2 : 0)); G.sea = false; G.hit.fill(0); const A = s.air!; G.x = b.x; G.y = b.y; G.z = b.z; G.lx = A.lx; G.lz = A.lz; G.h = A.h; G.dur = A.dur; } break;
      case 'apex': { const f = s.fish; if (f && !s.air?.over) { this.pops.add({ x: b.x, y: b.y, z: b.z, vx: f.vx, vz: f.vz, kind: P.rays, r0: L * 0.7, r1: L * 1.7, life: 0.6, a: WHITE, b: CREAM, w: 16, al: 0.8, up: -L * 0.4 }); for (let i = 0; i < 5; i++) this.pops.add({ x: b.x + rr(-0.5, 0.5) * L, y: b.y + rr(-0.25, 0.3) * L, z: b.z + rr(-0.5, 0.5) * L, vx: f.vx, vy: f.vy, vz: f.vz, kind: P.spark, r0: L * rr(0.2, 0.34), r1: L * 0.08, life: 0.45, t0: i * 0.05, a: WHITE, b: CREAM, up: L * 0.3 }); } break; }
      case 'bounce': this.crash(e.x, e.z, 0.7 + L * 0.3, 1); break;
      case 'lunge': { const w = e.id === 'whaleshark', c = this.seaV(e.x, e.z); this.crash(e.x, e.z, w ? 5 : 2.4, 1.3); fx.kit.sheet({ x: c.x, y: c.y, z: c.z, r: w ? 2.4 : 0.9, vr: w ? 2 : 1.1, vy: w ? 15 : 10.5, T: 0.5, white: 0.5, jag: 0.7, drag: 0.08, rep: w ? 6 : 4 }); this.flown = 0; break; }
      case 'steal': { const m = this.nose; this.big = e.id === 'whaleshark' ? 1 : 1.5; this.burst(m.x, m.y, m.z, 0.5 + L * 0.2, HOT, GOLD, 14, TOP, s.boat.vx * 0.6, s.boat.vz * 0.6); drape(st.fx.kit, m.x, m.y, m.z, L * 0.8, [0, 3, 0], 34); if (this.rain.t >= 0) this.rain.sea = true; break; }
      case 'snatch': case 'spit': this.burst(b.x, b.y, b.z, 0.4 + L * 0.2, AQUA, WHITE, 6); break;
      case 'catch': if (!s.air?.over) { const h = this.hold, p = st.pose; this.skirt(s, 1); fx.play('splash', this.seaV(s.boat.x, s.boat.z), { v: 2 }); this.swells.ring(s.boat.x, s.boat.z, 0.3, 7, 1.2, 0.9); const g = this.seaAtPop(s.boat.x, s.boat.z); this.pops.add({ x: g.x, y: g.y, z: g.z, vx: s.boat.vx * 0.6, vz: s.boat.vz * 0.6, kind: P.shock, flat: true, r0: 1.4, r1: 6.5, life: 1, w: 0.3, up: 0.5 }); const c = e.grade === 'perfect' ? GOLD : AQUA; this.burst(p.x + h.x, p.y + Math.min(h.y, 1.7), p.z + h.z, 0.7 + L * 0.12, c, e.grade === 'perfect' ? PINK : WHITE, e.grade === 'perfect' ? 14 : 8, -1.6, s.boat.vx, s.boat.vz); st.ocean.disturb(s.boat.x, s.boat.z, 2.6, 1); } break;
      case 'overhead': fx.lens.hit(0.8); break;
      case 'wave': { const f = s.fish, x = f?.x ?? s.boat.x, z = f?.z ?? s.boat.z; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2; this.st.fx.kit.later(0.05 + 0.03 * i, () => fx.play('splash', this.seaV(x + Math.cos(a) * 6.5, z + Math.sin(a) * 6.5), { v: 4.5 })); } this.swells.ring(x, z, 1.6, 11, 3, 2.8); this.swells.ring(x, z, 0.8, 7.5, 3.4, 1.8); break; }
      case 'done': break;
    }
  }
}
const Q3 = new THREE.Quaternion();
