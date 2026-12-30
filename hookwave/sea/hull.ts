// 船、人、绳子。船与人借上一个样片的船员（ride/crew.ts）：每帧把这里的状态翻成它认的那几个字段。绳子在 hull-rope.ts，船掀起来的水在 hull-water.ts。只读规则。
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, smooth, wrapPi } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import type { AirState, FishState as Prey, RideState } from '../ride/api';
import { Crew } from '../ride/crew';
import { AQUA, KEEP, P, WHITE, rnd, rr, type Vee, type Veil } from '../ride/splash';
import type { SeaEvent, SeaState } from './api';
import type { FishesView } from './fishes';
import type { Fx } from './fx';
import { RopeView } from './hull-rope';
import { HullWater } from './hull-water';
import { K } from './map';
import { LEN } from './rod';
import { swellAt } from './swell';

const V = new THREE.Vector3(), /** 规则里被撞一下转 5.2 弧度，画面上转整一圈 */ WHOLE = (2 * Math.PI) / 5.2;
/** 船员认的那份状态。用不着的字段摆着不动 */
const blank = (): RideState => ({
  t: 0, phase: 'cruise', pt: 0, boat: { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, speed: 0, lean: 0, hop: 0, vy: 0, spin: 0, stun: 0, surge: 0, drift: 0 }, fish: null, line: { mode: 'none', tension: 0, heat: 0, tips: 0, k: 0 }, air: null,
  cast: { k: 0, x: 0, z: 0, lock: -1, aim: -1, fly: 0 }, shades: [{ id: 'sardine', x: 0, z: 0, yaw: 0, r: 1, k: 1 }], ref: K, charge: 0, chain: 1, wake: null, swing: false, want: { steer: null, hold: true, whip: false }, skill: { swim: 0, cut: 0, run: 0, leap: 0, charge: 0, dive: 0 },
  calm: 0, calm0: 0, rollers: [], slow: 1, caught: null, tally: { fish: 0, score: 0, high: 0, chain: 0, best: { sardine: 0, mahi: 0, mako: 0, whaleshark: 0 }, streak: 0, full: 0, snatch: 0 },
});

const fight = (s: SeaState) => !!s.hooked && s.rope.tail === 'fish';

export class HullView {
  /** 举着鱼的两手正中（世界坐标），holdK 为举起来的程度 0..1 */ readonly hold = new THREE.Vector3(); holdK = 0;
  readonly crew: Crew; readonly rope: RopeView; private water: HullWater; private r = blank(); private prey = { id: 'mahi', x: 0, y: 0, z: 0 } as Prey; private sky: AirState = { t: 0, dur: 1, h: 0, lx: 0, lz: 0, off: 0, r: 0, bounce: 0, power: 1, full: true, steal: null, over: false };
  /** 两手离船心多远 */ private grip = new THREE.Vector3(); /** 刚咬上、刚甩出饵、刚断线各过了多久 */ private bit = 9; private cast = 9; private lost = 9; private jerk = 0; private trail = 0; private s: SeaState | null = null; private tail: THREE.Vector3 | null = null; private mist = 0; /** 上回绷直崩水是什么时候 */ private shed = -9; private wasSpin = 0; private turned = 0; private carry = 0; private pull = 0; private aim = new THREE.Vector3(0, -1, 0); /** 鱼在船底下几成；人朝哪边探身；入水处隔多久一圈涟漪；轮子上的水雾 */ private deep = 0; private lean = 0; private drop = 0; private fizz = 0; /** 被从船底顶飞过了多久（负的为没有）、往哪边滚 */ private fling = -1; private roll = 1;
  /** 硬拽着几成、任它往外拖几成、一下一下往回泵几成；泵到哪一步、这会儿竿抬起几成；绳上崩的火星；竿子回弹（一根弹簧）；上一刻按没按着、绷到几成 */ private mad = 0; private out = 0; private gold = 0; private beat = 0; private up = 0; private ember = 0; private reb = { x: 0, v: 0 }; private held = false; private taut = 0; /** 竿弯到哪一步，一根弹簧 */ private rod = { x: 0, v: 0 }; /** 人盯着的方位 */ private yawP = 0; private chase = false; /** 躲着石柱，竿至少竖多高 */ private dodge = 0;
  constructor(private st: Stage, private fx: Fx) {
    this.crew = new Crew(st); const w = (this.crew as unknown as { water: { veil: Veil; vee: Vee; frame: HullWater['frame'] } }).water; this.water = new HullWater(st, fx, w.veil, w.vee); w.frame = (s, f, hang, spin) => this.water.frame(s, f, hang, spin);
    this.rope = new RopeView(st); st.engine.addPre(-900, (f) => { if (this.s && this.tail) { this.rope.aloft = this.fling >= 0; this.rope.frame(this.s, f, this.tail); } }); // 等船、人、竿都摆好了，竿尖才是这一帧的
  }
  reset() { this.rope.reset(); this.water.reset(); this.bit = this.cast = this.lost = 9; this.holdK = 0; this.shed = -9; this.wasSpin = this.turned = this.carry = this.pull = this.deep = this.mad = this.out = this.gold = this.reb.x = this.reb.v = this.taut = this.rod.x = this.rod.v = 0; this.held = false; this.fling = -1; Object.assign(this.crew.tumble, { roll: 0, pitch: 0, hold: 0 }); this.r.phase = 'cruise'; this.r.pt = 0; }

  /** 此刻人在忙什么 */
  private act(s: SeaState): RideState['phase'] {
    const f = s.hooked, r = this.r; r.air = null; if (s.held) return 'caught'; if (s.rope.tail === 'skiff') return 'fight';
    if (f) { if (f.mood === 'flip') { r.air = this.sky; this.sky.t = f.t; this.sky.dur = f.t + Math.max(0, f.landT); return 'air'; } return this.bit < 0.7 ? 'hook' : 'fight'; }
    if (this.lost < 1.25 && s.rope.tail === 'none') return 'lost'; return s.rope.tail === 'bait' && this.cast < 0.42 ? 'cast' : 'cruise';
  }
  /** 船的姿态：随浪、侧倾、飞起来、被撞得打转 */
  boat(s: SeaState, f: FrameInfo) {
    const b = s.boat, r = this.r, o = r.boat, dt = f.dt, sp = Math.hypot(b.vx, b.vz), rope = s.rope; this.bit += dt; this.cast += dt; this.lost += dt; this.jerk *= Math.exp(-7 * dt); const ph = this.act(s); r.pt = ph === r.phase ? r.pt + dt : 0; r.phase = ph; r.t = s.t; r.slow = s.slow;
    // 规则说「还要转多少」，被撞那一刻它从零一下跳到 5.2：放大到整一圈，起头就和原来的朝向对得上；还差的那点零头慢慢消掉
    const whole = b.spin * WHOLE; if (Math.abs(b.spin - this.wasSpin) > 1) this.carry = wrapPi(this.turned - whole); this.wasSpin = b.spin; this.carry *= Math.exp(-6 * dt); const all = (this.turned = whole + this.carry), spin = Math.sign(all) * Math.max(0, Math.abs(all) - 0.3); o.x = b.x; o.z = b.z; o.vx = b.vx; o.vz = b.vz; o.speed = sp; o.yaw = b.yaw + all - spin; o.spin = spin; o.stun = b.stun; o.lean = b.lean; o.drift = sp > 1 ? wrapPi(b.yaw - Math.atan2(-b.vx, -b.vz)) : 0;
    const gap = b.y - swellAt(s.swells, b.x, b.z); o.hop = b.air ? Math.max(0.051, gap + smooth(0, 1.2, gap) * (this.st.seaAt(b.x, b.z) - this.st.ride.y)) : 0; o.vy = b.air ? b.vy : 0; // 长浪已经在海面里了，只加离开浪面的那一截。船随浪有点滞后，飞高了就把这点差补上，不然浪从底下一过它会多蹿一截
    // 被从船底顶起来：抛得更高，整条船在天上滚一圈，照还要飞多久来排，落水时正好转正
    if (this.fling >= 0) { this.fling += dt; const T = this.crew.tumble, h = Math.max(0, gap), left = b.air ? (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 24 * h))) / 12 : 0, u = b.air ? this.fling / Math.max(0.01, this.fling + left) : 1, k = smooth(0.02, 0.86, u); if (u >= 1) { this.fling = -1; T.roll = T.pitch = T.hold = 0; } else { T.roll = this.roll * 2 * Math.PI * k; T.pitch = 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.1)); T.hold = u < 0.88 ? 1 : 0; o.hop *= 1 + 0.42 * Math.sin(Math.PI * u); } }
    const tow = (this.water.tow = damp(this.water.tow, rope.tail === 'bait' ? 0 : b.tow, 7, dt)); o.surge = 1.7 * tow + 0.7 * b.gas * smooth(11, 3, sp); // 被拽着跑、刚起步，船头都翘起来
    const k = s.skiff, q = s.hooked; r.fish = null; if (q) { r.fish = this.prey; this.prey.x = q.x; this.prey.y = q.y; this.prey.z = q.z; } else if (rope.tail === 'skiff') { r.fish = this.prey; this.prey.x = k.x; this.prey.y = 0.4; this.prey.z = k.z; } else if (s.held || ph === 'lost') { r.fish = this.prey; if (s.held) { this.prey.x = b.x; this.prey.z = b.z; this.prey.y = 1; } }
    if (r.fish && this.rope.touched && !s.held) { this.prey.x = this.rope.lead.x; this.prey.z = this.rope.lead.z; this.prey.y = Math.min(this.prey.y, 0.5); } // 绳子绕着柱子时，劲是从柱子那边来的：身子朝那边坐，眼睛还盯着鱼
    // 鱼在船底下：身子探到船外往下看。它就在脚底下时方向乱转，记着刚才那一边
    const under = !!q && q.mood === 'hooked' && (q.deed === 'sink' || q.deed === 'lurk' || q.deed === 'rise'); this.deep = damp(this.deep, under ? smooth(0.8, 2.6, -q!.y) : 0, 8, dt); if (q && under) { const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz); if (d > 2.6) this.lean = Math.atan2(-dx, -dz); if (this.deep > 0.05) { const D = Math.max(d, 2.6); this.prey.x = b.x - Math.sin(this.lean) * D; this.prey.z = b.z - Math.cos(this.lean) * D; } } else if (q) this.lean = Math.atan2(b.x - q.x, b.z - q.z);
    if (q && !s.held) { const dx = this.prey.x - b.x, dz = this.prey.z - b.z, d = Math.hypot(dx, dz), a = Math.atan2(-dx, -dz); this.yawP = this.chase ? dampAngle(this.yawP, a, lerp(8, 20, smooth(4, 10, d)), dt) : a; this.chase = true; this.prey.x = b.x - Math.sin(this.yawP) * d; this.prey.z = b.z - Math.cos(this.yawP) * d; } else this.chase = false; // 鱼贴着船时方位一帧能转半圈：人和竿转得慢一些，竿尖不满屏乱抽
    const L = r.line; L.mode = q || rope.tail === 'skiff' ? 'tight' : 'none'; this.pull = damp(this.pull, rope.tail === 'skiff' ? Math.min(1.15, rope.tension * 1.25) : q ? this.load(s) : 0, 13, dt); L.tension = this.pull; L.heat = rope.fray; r.want.hold = rope.reeling; r.cast.lock = rope.tail === 'bait' ? 0 : -1; r.cast.x = s.bait.x; r.cast.z = s.bait.z; r.cast.fly = clamp(this.cast / 0.42);
    this.crew.boat(r, f); this.hold.copy(this.grip).add(this.st.pose as unknown as THREE.Vector3);
  }
  /** 身上吃着多大劲：只认真实拉力（松着的线拽不动人），往回泵时随着抬竿一重一轻 */
  private load(s: SeaState) { const g = s.tug, r = s.rope, on = r.reeling && s.boat.stun <= 0, T = this.rope.load, k = this.rope.tight * this.rope.straight; return Math.min(1.25, T * 1.5 + (on && g.mode === 'give' ? 0.2 * g.strain * k : 0) + (on && g.mode === 'take' ? (0.25 * this.up + 0.05) * k : 0)); }
  /** 竿该弯到哪一步，0 笔直 .. 1 弯到握把前。跟着真实拉力一格一格走，不许早早弯到头：0.2 只动竿梢，0.4 弯到上半根，0.65 弯过中段，快断了竿尖低过手 */
  private arch(s: SeaState) { const R = this.rope, k = R.tight * R.straight; return clamp(R.load + 0.3 * R.burn + (0.1 * this.up * smooth(0.02, 0.15, R.load) + (s.rope.tail === 'fish' ? 0.03 : 0)) * k, 0, 1); }
  /** 弯到 x 步要多大的力（竿梢软、越往下越硬，所以力要成倍地加，弯出来才是匀的），翻成人那边认的刻度（rider.ts：F = 0.12 + 16·b^1.45） */
  private static flexOf(x: number) { return Math.min(1.3, Math.pow(Math.max(0, 0.13 * Math.exp(5.05 * x) - 0.13) / 16, 1 / 1.45)); }
  /** 竿自己的分量：吃上劲约 0.15 秒弯到位，松了劲约 0.4 秒弹回来，过头一点再回来 */
  private sway(to: number, dt: number) { const f = this.rod, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { const up = to > f.x, w = up ? 18 : 6.8, z = up ? 0.85 : 0.46; f.v += ((to - f.x) * w * w - 2 * z * w * f.v) * h; f.x += f.v * h; } f.x = clamp(f.x, -0.25, 1.05); this.rope.flex = clamp(f.x); }
  /** 拉扯时的身子与手。硬拽：往后坐到底、脚蹬着船帮，绷得越久越被一下一下往前扯；放线：两臂送出去，竿子压弯，轮子倒着飞转；收：抬竿、低头卷线，一下一下，快慢跟着收回来多少走 */
  private tug(s: SeaState, dt: number) {
    const a = this.st.angler, G = a.rig!, p = G.p, g = s.tug, r = s.rope, R = this.rope, q = s.hooked, fight = !!q && this.r.phase === 'fight', slip = R.free > 0, on = fight && r.reeling && s.boat.stun <= 0, real = g.mode === 'none' && !!q, L = R.load, give = real ? q.mood === 'hooked' && L > (this.mad > 0.5 || this.out > 0.5 ? 0.12 : 0.17) && g.gain < 0.8 : g.mode === 'give' && q?.mood === 'hooked', take = real ? g.gain >= 0.8 : g.mode === 'take', t = s.t, strain = real ? smooth(0.25, 0.6, L) : g.strain; // 没有「该收该松」：硬拽、往外拖、往回摇，全看线上真有多大劲、线在进还是在出
    if (q && on !== this.held && fight) { // 按下去、松开的那一下
      if (on) { this.reb.v += real ? 1.2 : give ? -6.5 : 3.5; R.pluck(real ? 0.35 : give ? 1 : 0.55); this.shake(give ? 3 : 1.5, give ? 3 : 2, s); }
      else if (this.taut > 0.15 && this.mad > 0.2) this.spring(this.taut); }
    this.held = on; this.taut = r.fray; this.mad = damp(this.mad, on && give && !slip ? 1 : 0, 15, dt); this.out = damp(this.out, fight && give && (!on || slip) ? 1 : 0, 10, dt); this.gold = damp(this.gold, on && take ? 1 : 0, 10, dt);
    this.beat = this.gold > 0.02 ? (this.beat + dt * clamp(0.85 + 0.11 * g.gain, 0.8, 2)) % 1 : 0; const b = this.beat, up = (this.up = this.gold * (b < 0.56 ? smooth(0, 0.56, b) : 1 - smooth(0.56, 1, b))), down = b > 0.52 ? Math.sin(Math.PI * clamp((b - 0.52) / 0.48)) : 0;
    { const e = this.reb, n = Math.max(1, Math.ceil(dt * 60)), h = dt / n; for (let i = 0; i < n; i++) { e.v += (-e.x * 150 - e.v * 7.5) * h; e.x += e.v * h; } } const x = clamp(this.reb.x, -0.8, 1), m = this.mad, o = this.out, w = this.gold * (1 - 0.7 * this.deep); if (!fight) return;
    const jolt = m * smooth(0.25, 0.95, strain) * Math.pow(Math.max(0, Math.sin(t * 8.5)), 5), buzz = m * (0.35 + 0.65 * strain); p.hp! += 0.32 * m - 0.44 * jolt - 0.08 * o + w * (0.24 * up - 0.06) + 0.26 * x; p.sp! += 0.36 * m - 0.52 * jolt + 0.03 * buzz * Math.sin(t * 37) - 0.14 * o + w * (0.36 * up - 0.24) + 0.3 * x; p.kp! += w * -0.25 * (1 - up);
    const near = 1 - smooth(5, 13, (this.tail ?? R.lead).distanceTo(this.crew.head)); p.rp = lerp(p.rp!, 1.12 - 0.16 * strain, 0.75 * m) + 0.03 * buzz * Math.sin(t * 43) - 0.08 * o + w * (0.42 * up - 0.12) + 0.36 * near * (1 - 0.3 * clamp(this.rod.x)) * (1 - this.deep) + 0.6 * x; p.gz! -= 0.1 * m + 0.13 * o - 0.1 * w * up; p.gy! += 0.05 * o + w * (0.2 * up - 0.06); G.hip.y -= 0.1 * m + w * 0.07 * up; G.sole = lerp(G.sole, 0.85, m);
    const f = wrapPi(a.face! - this.st.pose.yaw); G.hip.x += Math.sin(f) * 0.1 * m; G.hip.z += Math.cos(f) * 0.1 * m; const F = -Math.sin(f) * (G.footL.x - G.footR.x) - Math.cos(f) * (G.footL.z - G.footR.z) > 0 ? G.footL : G.footR; F.x -= Math.sin(f) * 0.14 * m; F.z -= Math.cos(f) * 0.14 * m; F.y += 0.17 * m; // 靠鱼那边的脚蹬上船帮
    if (o > 0.3) p.cr = 0; a.give = o > 0.3 && (R.zip > 0.2 || r.tension > 0.3); if (on && !slip) a.reel = take ? 0.4 + 2.6 * down * clamp(g.gain / 5, 0.5, 1.5) : 0.12; 
    const T = R.load; if (T > 0.3 && (this.ember += dt * (14 + 46 * smooth(0.3, 0.62, T))) > 1) { this.ember = 0; const k = rr(0.03, 0.9); R.point(k, V); this.mote(V, 0.6 + 0.9 * smooth(0.3, 0.62, T), s); } // 真绷直了：线在细细地颤，上头的水一粒一粒甩出去
  }
  /** 一粒细水珠，往线的两侧甩 */
  private mote(p: THREE.Vector3, v: number, s: SeaState) { const l = this.rope.lead, t = this.st.tip, a = Math.atan2(l.x - t.x, t.z - l.z) + (rnd() < 0.5 ? 0 : Math.PI); this.fx.spray.toss(p.x, p.z, 2, { R: 0.03, out: 2.6 * v, up: 2 * v, r: 0.05, y: p.y, dir: a, arc: 0.9, vx: s.boat.vx * 0.4, vz: s.boat.vz * 0.4, long: 0.05, free: true }); }
  /** 绳上挂着的水整条崩出来 */
  private shake(up: number, n: number, s: SeaState) { for (let i = 1; i < 14; i++) { this.rope.point(i / 14, V); this.fx.spray.drip(V.x, V.y, V.z, 0.5, s.boat.vx * 0.3, up, s.boat.vz * 0.3, Math.max(1, n - 1), true); } }
  /** 松手救回来了：竿子猛地往上弹，绳子软下来，线哗地吐出去。k 刚才绷到几成 */
  private spring(k: number) { this.reb.v += 3 + 6 * k; this.rope.ease(0.7 + 1.5 * k, 0.12 + 0.3 * k); const e = this.rope.reel; this.fx.spray.toss(e.x, e.z, 4 + 8 * k, { R: 0.12, out: 2.4, up: 3 + 2 * k, r: 0.1, y: e.y, free: true }); }
  /** 人的动作与绳子。鱼嘴、饵的位置从 fish 拿 */
  man(s: SeaState, f: FrameInfo, fish: FishesView) {
    const st = this.st, l = st.line, a = st.angler, rope = s.rope, dt = f.dt, on = rope.tail !== 'none', bait = rope.tail === 'bait'; this.s = s; this.tail = fish.tail; if (!this.rope.on) this.rope.lead.copy(on ? fish.tail : st.tip);
    this.crew.man(this.r, f, s.held ? this.hold : fish.tail, this.rope.lead, s.held ? Math.max(0.001, s.held.t) : 0); this.holdK = this.crew.holdK; if (this.holdK > 0 && this.crew.hold.lengthSq() > 1) this.hold.copy(this.crew.hold); else { V.set(-Math.sin(st.pose.yaw) * 0.86 + st.pose.x, st.pose.y + 1.9, -Math.cos(st.pose.yaw) * 0.86 + st.pose.z); this.hold.copy(V); } this.grip.copy(this.hold).sub(st.pose as unknown as THREE.Vector3);
    // 拖着饵：竿放平一些指着它，绳子微微吃着劲；按下收线那一下整个人往后一挺，把饵抖出水面
    const p = a.rig!.p, J = this.jerk, w = (this.trail = damp(this.trail, bait && this.r.phase === 'cruise' ? 1 : 0, 10, dt)), sway = Math.sin(s.t * 2.1); p.rp = lerp(p.rp!, 0.62 + 0.05 * sway + 0.95 * J, w); p.ry = lerp(p.ry!, -0.12, w); p.gy! += w * (0.04 + 0.16 * J); p.sp! += w * 0.42 * J; p.hp! += w * 0.2 * J; if (bait && rope.reeling) { p.cr = Math.max(p.cr!, w); a.reel = 1; }
    this.tug(s, dt); const R = this.rope, Q = this.deep * (1 - 0.8 * this.gold); /* 往上硬拽时直起身来，不再探着看 */ if (Q > 0.01) { p.rp = lerp(p.rp!, 1.25, Q); p.ry = lerp(p.ry!, 0, Q); p.hp! -= 0.28 * Q; p.sp! -= 0.62 * Q; p.kp! -= 0.35 * Q; p.gy! -= 0.1 * Q; p.gz! -= 0.08 * Q; p.cr = lerp(p.cr!, 0, Q); if (!this.held) a.reel = 0; if (R.dive > 0.6 && (this.drop += dt) > 0.32) { this.drop = 0; const e = R.entry; this.fx.pops.add({ x: e.x, y: e.y + 0.06, z: e.z, kind: P.ring, flat: true, r0: 0.12, r1: 1.15, life: 0.75, a: WHITE, b: AQUA, al: 0.8, w: 0.1, up: 0.5, free: true }); this.fx.spray.toss(e.x, e.z, 2, { R: 0.05, out: 0.5, up: 1.2, r: 0.04, free: true }); } }
    if (this.r.phase === 'fight') p.rp = Math.max(p.rp!, lerp(0.7, 1.14, smooth(0.3, 0.6, this.rod.x)) - 0.1 * smooth(0.8, 1, this.rod.x)); // 越吃劲握把越要竖着顶住，弯才全落在竿身上；竿放平了，再大的劲也看不出弯
    // 竿长了会戳进石柱里：前头有柱子就把竿竖起来，竿尖留在柱子这一边
    { const h = this.crew.head, ux = -Math.sin(a.face!), uz = -Math.cos(a.face!); let need = 0; if (on && this.r.phase !== 'air') for (const c of s.rocks) { if (!c.tall) continue; const dx = c.x - h.x, dz = c.z - h.z, along = dx * ux + dz * uz, off = Math.abs(dx * uz - dz * ux), R = c.r + 0.6; if (along > 0 && off < R && along < LEN + R) need = Math.max(need, Math.acos(clamp((along - Math.sqrt(R * R - off * off)) / (LEN * 0.9), 0.05))); } this.dodge = damp(this.dodge, need, need > this.dodge ? 14 : 5, dt); if (this.dodge > 0.05) p.rp = Math.max(p.rp!, this.dodge); }
    // 线哗哗往外跑：轮子上甩出一蓬水雾
    if (R.zip > 0.25 && (this.fizz += dt * 15 * R.zip) > 1) { this.fizz = 0; const e = R.reel, vx = s.boat.vx * 0.6 + this.aim.x * 3, vz = s.boat.vz * 0.6 + this.aim.z * 3; this.fx.spray.toss(e.x, e.z, 5, { R: 0.12, out: 1.8, up: 3.4, r: 0.1, y: e.y, vx, vz, free: true }); this.fx.pops.add({ x: e.x, y: e.y, z: e.z, kind: P.soft, r0: 0.15, r1: 0.6, life: 0.3, a: WHITE, b: [0.7, 0.95, 1], al: 0.4, vx, vz, vy: 0.8, up: 1.2, free: true }); }
    // 鱼被拽上天：竿一直指着鱼那边，不许背着它；弯多少仍只看线上真有多大劲
    const q = s.hooked, sky = this.r.phase === 'air' && !!q && on; let to = bait ? 0.18 + 0.27 * s.bait.swing + 0.5 * J : on ? this.arch(s) : 0;
    if (sky) { const h = this.crew.head, e = Math.atan2(fish.tail.y - h.y, Math.max(1.5, Math.hypot(fish.tail.x - h.x, fish.tail.z - h.z))), w = smooth(0.2, 0.55, this.r.pt); p.rp = lerp(Math.min(p.rp!, 1.45), clamp(e + 0.6, 0.8, 1.35), w); p.ry = 0.05; } 
    this.sway(to, dt); if (this.r.phase !== 'lost') a.bend = HullView.flexOf(this.rod.x) * (1 - 0.3 * this.reb.x);
    // 竿往哪边弯：鱼远时照竿尖到绳子算，鱼贴到船边时改从人这儿算，不然竿尖一晃过鱼头方向就反过来，来回抽
    const lead = this.rope.lead, far = Math.max(this.deep, smooth(4, 9, lead.distanceTo(this.crew.head))), D = V.copy(this.crew.head).lerp(st.tip, far).sub(lead).negate(); if (D.lengthSq() > 0.04) this.aim.lerp(D.normalize(), 1 - Math.exp(-(sky ? 14 : 8) * dt)); if (this.aim.lengthSq() < 0.01) this.aim.set(0, -1, 0);
    l.on = on || this.rope.on; l.end.copy(st.tip).addScaledVector(D.copy(this.aim).normalize(), 12); l.vib = 0; l.charge = l.heat = 0;
    const c = this.crew; KEEP[0]!.set(c.head.x, c.head.y + 0.1, c.head.z, 0.36); KEEP[1]!.set(c.feet.x, c.feet.y, c.feet.z, 0.4);
    // 绷紧了勒着石头：贴着的地方一直往外崩水珠
    if (R.touched && rope.tension > 0.3 && (this.mist += dt * (4 + 16 * rope.tension)) > 1) { this.mist = 0; for (let i = 0; i < R.touched; i++) { const m = R.touch[i]!; this.fx.spray.toss(m.x, m.z, 3, { R: 0.1, out: 2.2, up: 2.2, r: 0.07, y: m.y, dir: Math.atan2(m.oz, m.ox), arc: 2.4, free: true }); } }
  }
  /** 差一点断了：轮子打滑，竿子弹起来，尖红的绳子一下松开，几米线哗地吐出去 */
  private saved(s: SeaState) {
    this.spring(1); this.reb.v += 2; this.rope.ease(2.8, 0.85); this.shake(4, 4, s); const e = this.rope.reel, b = s.boat; this.fx.spray.toss(e.x, e.z, 16, { R: 0.15, out: 3.4, up: 5.5, r: 0.13, y: e.y, vx: b.vx, vz: b.vz, free: true });
    this.fx.pops.add({ x: e.x, y: e.y, z: e.z, vx: b.vx, vz: b.vz, kind: P.rays, r0: 0.6, r1: 3, life: 0.45, a: WHITE, b: AQUA, w: 15, up: 1.5, free: true });
  }
  event(e: SeaEvent, s: SeaState) {
    const { spray, pops } = this.fx, R = this.rope, b = s.boat; this.water.event(e, b);
    if (e.k === 'bite' || e.k === 'steal') { this.bit = 0; R.pluck(0.8); } else if (e.k === 'newbait') this.cast = 0; else if (e.k === 'hopbait') { this.jerk = 1; R.pluck(0.5); } else if (e.k === 'grab') { this.jerk = 0.6; R.pluck(0.7); } else if (e.k === 'jolt') R.pluck(0.4 + 0.5 * e.v); else if (e.k === 'burst') R.pluck(1); else if (e.k === 'surge') R.pluck(s.rope.reeling ? 1 : 0.35); else if (e.k === 'spare') this.saved(s); else if (e.k === 'loosen') { if (s.rope.reeling) { R.pluck(1); this.reb.v -= 4; this.shake(2.5, 3, s); } } else if (e.k === 'ram' && b.vy > 7) { this.fling = 0; this.roll = Math.sign(b.spin) || 1; }
    else if (e.k === 'letgo') { this.lost = 0; R.loose(); const k = s.skiff; pops.add({ x: k.x, y: 1.5, z: k.z, kind: P.soft, r0: 0.2, r1: 1, life: 0.3, a: WHITE, b: AQUA, up: 1.5, free: true }); for (let i = 5; i < 10; i++) { R.point(i / 10, V); spray.drip(V.x, V.y, V.z, 1.2, 0, 1.5, 0, 2, true); } } // 那头松了手，绳子甩着水弹回来，人往后坐个空
    else if (e.k === 'taut') { R.pluck(0.45 + 0.55 * e.v); if (s.t - this.shed < 0.5) return; this.shed = s.t; for (let i = 1; i < 8; i++) { R.point(i / 8, V); spray.drip(V.x, V.y, V.z, 0.6, b.vx * 0.3, 1.5 + 1.5 * e.v, b.vz * 0.3, 2 + Math.round(2 * e.v), true); } } // 猛地绷直，绳上挂着的水整条崩出来
    else if (e.k === 'snap' || e.k === 'spit') { this.lost = 0; R.snap(); R.point(0.62, V); pops.add({ x: V.x, y: V.y + 0.2, z: V.z, kind: P.rays, r0: 0.5, r1: 3.2, life: 0.36, a: WHITE, b: [1, 0.2, 0.2], w: 13, up: 1.5, free: true }); spray.drip(V.x, V.y, V.z, 3, 0, 3, 0, 14, true); }
    else if (e.k === 'wrap') { // 绳子搭上石头了：一圈短光、一蓬水珠，叫人看见它真能绕上去
      R.pluck(0.35); const w = s.rope.wraps.find((q) => q.rock.x === e.x && q.rock.z === e.z), r = w ? w.rock.r + 0.3 : 2, a = w ? w.a0 + w.side * w.arc * 0.5 : Math.atan2(b.z - e.z, b.x - e.x), x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r, up = r * 2 + 1;
      pops.add({ x: e.x, y: 1.2, z: e.z, kind: P.ring, flat: true, r0: r * 0.95, r1: r * 1.9, life: 0.42, a: WHITE, b: AQUA, w: 0.13, up, free: true }); pops.add({ x, y: 1.25, z, kind: P.spark, r0: 0.7, r1: 1.9, life: 0.34, a: WHITE, b: AQUA, up, free: true }); spray.toss(x, z, 18, { R: 0.15, out: 4.2, up: 4.6, r: 0.11, y: 1.2, dir: a, arc: 2.6, free: true });
    }
  }
}
