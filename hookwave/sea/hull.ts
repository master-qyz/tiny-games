// 船、人、绳子。船与人借上一个样片的船员（ride/crew.ts）：每帧把这里的状态翻成它认的那几个字段。绳子在 hull-rope.ts，船掀起来的水在 hull-water.ts。只读规则。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import type { AirState, FishState as Prey, RideState } from '../ride/api';
import { Crew } from '../ride/crew';
import { AQUA, KEEP, P, WHITE, type Vee, type Veil } from '../ride/splash';
import type { SeaEvent, SeaState } from './api';
import type { FishesView } from './fishes';
import type { Fx } from './fx';
import { RopeView } from './hull-rope';
import { HullWater } from './hull-water';
import { K } from './map';
import { swellAt } from './swell';

const V = new THREE.Vector3(), /** 规则里被撞一下转 5.2 弧度，画面上转整一圈 */ WHOLE = (2 * Math.PI) / 5.2;
/** 船员认的那份状态。用不着的字段摆着不动 */
const blank = (): RideState => ({
  t: 0, phase: 'cruise', pt: 0, boat: { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, speed: 0, lean: 0, hop: 0, vy: 0, spin: 0, stun: 0, surge: 0, drift: 0 }, fish: null, line: { mode: 'none', tension: 0, heat: 0, tips: 0, k: 0 }, air: null,
  cast: { k: 0, x: 0, z: 0, lock: -1, aim: -1, fly: 0 }, shades: [{ id: 'sardine', x: 0, z: 0, yaw: 0, r: 1, k: 1 }], ref: K, charge: 0, chain: 1, wake: null, swing: false, want: { steer: null, hold: true, whip: false }, skill: { swim: 0, cut: 0, run: 0, leap: 0, charge: 0, dive: 0 },
  calm: 0, calm0: 0, rollers: [], slow: 1, caught: null, tally: { fish: 0, score: 0, high: 0, chain: 0, best: { sardine: 0, mahi: 0, mako: 0, whaleshark: 0 }, streak: 0, full: 0, snatch: 0 },
});

export class HullView {
  /** 举着鱼的两手正中（世界坐标），holdK 为举起来的程度 0..1 */ readonly hold = new THREE.Vector3(); holdK = 0;
  readonly crew: Crew; readonly rope: RopeView; private water: HullWater; private r = blank(); private prey = { id: 'mahi', x: 0, y: 0, z: 0 } as Prey; private sky: AirState = { t: 0, dur: 1, h: 0, lx: 0, lz: 0, off: 0, r: 0, bounce: 0, power: 1, full: true, steal: null, over: false };
  /** 两手离船心多远 */ private grip = new THREE.Vector3(); /** 刚咬上、刚甩出饵、刚断线各过了多久 */ private bit = 9; private cast = 9; private lost = 9; private jerk = 0; private bend = 0; private trail = 0; private s: SeaState | null = null; private tail: THREE.Vector3 | null = null; private mist = 0; /** 上回绷直崩水是什么时候 */ private shed = -9; private wasSpin = 0; private turned = 0; private carry = 0; private pull = 0; private aim = new THREE.Vector3(0, -1, 0); /** 鱼在船底下几成；人朝哪边探身；入水处隔多久一圈涟漪；轮子上的水雾 */ private deep = 0; private lean = 0; private drop = 0; private fizz = 0; /** 被从船底顶飞过了多久（负的为没有）、往哪边滚 */ private fling = -1; private roll = 1;
  constructor(private st: Stage, private fx: Fx) {
    this.crew = new Crew(st); const w = (this.crew as unknown as { water: { veil: Veil; vee: Vee; frame: HullWater['frame'] } }).water; this.water = new HullWater(st, fx, w.veil, w.vee); w.frame = (s, f, hang, spin) => this.water.frame(s, f, hang, spin);
    this.rope = new RopeView(st); st.engine.addPre(-900, (f) => { if (this.s && this.tail) this.rope.frame(this.s, f, this.tail); }); // 等船、人、竿都摆好了，竿尖才是这一帧的
  }
  reset() { this.rope.reset(); this.water.reset(); this.bit = this.cast = this.lost = 9; this.holdK = 0; this.shed = -9; this.wasSpin = this.turned = this.carry = this.pull = this.deep = 0; this.fling = -1; Object.assign(this.crew.tumble, { roll: 0, pitch: 0, hold: 0 }); this.r.phase = 'cruise'; this.r.pt = 0; }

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
    const L = r.line; L.mode = q || rope.tail === 'skiff' ? 'tight' : 'none'; this.pull = damp(this.pull, rope.tail === 'skiff' ? Math.min(1.15, rope.tension * 1.25) : q ? Math.min(1.2, Math.max(rope.tension, 0.95 * this.rope.zip)) : 0, 13, dt); L.tension = this.pull; L.heat = rope.fray; r.want.hold = rope.reeling; r.cast.lock = rope.tail === 'bait' ? 0 : -1; r.cast.x = s.bait.x; r.cast.z = s.bait.z; r.cast.fly = clamp(this.cast / 0.42);
    this.crew.boat(r, f); this.hold.copy(this.grip).add(this.st.pose as unknown as THREE.Vector3);
  }
  /** 人的动作与绳子。鱼嘴、饵的位置从 fish 拿 */
  man(s: SeaState, f: FrameInfo, fish: FishesView) {
    const st = this.st, l = st.line, a = st.angler, rope = s.rope, dt = f.dt, on = rope.tail !== 'none', bait = rope.tail === 'bait'; this.s = s; this.tail = fish.tail; if (!this.rope.on) this.rope.lead.copy(on ? fish.tail : st.tip);
    this.crew.man(this.r, f, s.held ? this.hold : fish.tail, this.rope.lead, s.held ? Math.max(0.001, s.held.t) : 0); this.holdK = this.crew.holdK; if (this.holdK > 0 && this.crew.hold.lengthSq() > 1) this.hold.copy(this.crew.hold); else { V.set(-Math.sin(st.pose.yaw) * 0.86 + st.pose.x, st.pose.y + 1.9, -Math.cos(st.pose.yaw) * 0.86 + st.pose.z); this.hold.copy(V); } this.grip.copy(this.hold).sub(st.pose as unknown as THREE.Vector3);
    // 拖着饵：竿放平一些指着它，绳子微微吃着劲；按下收线那一下整个人往后一挺，把饵抖出水面
    const p = a.rig!.p, J = this.jerk, w = (this.trail = damp(this.trail, bait && this.r.phase === 'cruise' ? 1 : 0, 10, dt)), sway = Math.sin(s.t * 2.1); p.rp = lerp(p.rp!, 0.62 + 0.05 * sway + 0.95 * J, w); p.ry = lerp(p.ry!, -0.12, w); p.gy! += w * (0.04 + 0.16 * J); p.sp! += w * 0.42 * J; p.hp! += w * 0.2 * J; if (bait && rope.reeling) { p.cr = Math.max(p.cr!, w); a.reel = 1; }
    this.bend = damp(this.bend, bait ? 0.2 + 0.3 * s.bait.swing + 0.45 * J : 0.04 + 0.86 * this.deep, 12, dt); if (bait || this.deep > 0.02) a.bend = Math.max(a.bend ?? 0, this.bend);
    const Q = this.deep, R = this.rope; if (Q > 0.01) { p.rp = lerp(p.rp!, 0.34, Q); p.ry = lerp(p.ry!, 0, Q); p.hp! -= 0.28 * Q; p.sp! -= 0.62 * Q; p.kp! -= 0.35 * Q; p.gy! -= 0.1 * Q; p.gz! -= 0.08 * Q; p.cr = lerp(p.cr!, 0, Q); a.reel = 0; if (R.dive > 0.6 && (this.drop += dt) > 0.32) { this.drop = 0; const e = R.entry; this.fx.pops.add({ x: e.x, y: e.y + 0.06, z: e.z, kind: P.ring, flat: true, r0: 0.12, r1: 1.15, life: 0.75, a: WHITE, b: AQUA, al: 0.8, w: 0.1, up: 0.5, free: true }); this.fx.spray.toss(e.x, e.z, 2, { R: 0.05, out: 0.5, up: 1.2, r: 0.04, free: true }); } }
    // 线哗哗往外跑：轮子上甩出一蓬水雾
    if (R.zip > 0.25 && (this.fizz += dt * 15 * R.zip) > 1) { this.fizz = 0; const e = R.reel, vx = s.boat.vx * 0.6 + this.aim.x * 3, vz = s.boat.vz * 0.6 + this.aim.z * 3; this.fx.spray.toss(e.x, e.z, 5, { R: 0.12, out: 1.8, up: 3.4, r: 0.1, y: e.y, vx, vz, free: true }); this.fx.pops.add({ x: e.x, y: e.y, z: e.z, kind: P.soft, r0: 0.18, r1: 0.95, life: 0.34, a: WHITE, b: [0.7, 0.95, 1], al: 0.6, vx, vz, vy: 0.8, up: 1.2, free: true }); }
    // 竿往哪边弯：鱼远时照竿尖到绳子算，鱼贴到船边时改从人这儿算，不然竿尖一晃过鱼头方向就反过来，来回抽
    const lead = this.rope.lead, far = Math.max(this.deep, smooth(4, 9, lead.distanceTo(this.crew.head))), D = V.copy(this.crew.head).lerp(st.tip, far).sub(lead).negate(); if (D.lengthSq() > 0.04) this.aim.lerp(D.normalize(), 1 - Math.exp(-22 * dt)); if (this.aim.lengthSq() < 0.01) this.aim.set(0, -1, 0);
    l.on = on || this.rope.on; l.end.copy(st.tip).addScaledVector(D.copy(this.aim).normalize(), 12); l.vib = 0; l.charge = l.heat = 0;
    const c = this.crew; KEEP[0]!.set(c.head.x, c.head.y + 0.1, c.head.z, 0.36); KEEP[1]!.set(c.feet.x, c.feet.y, c.feet.z, 0.4);
    // 绷紧了勒着石头：贴着的地方一直往外崩水珠
    if (R.touched && rope.tension > 0.3 && (this.mist += dt * (4 + 16 * rope.tension)) > 1) { this.mist = 0; for (let i = 0; i < R.touched; i++) { const m = R.touch[i]!; this.fx.spray.toss(m.x, m.z, 3, { R: 0.1, out: 2.2, up: 2.2, r: 0.07, y: m.y, dir: Math.atan2(m.oz, m.ox), arc: 2.4, free: true }); } }
  }
  event(e: SeaEvent, s: SeaState) {
    const { spray, pops } = this.fx, R = this.rope, b = s.boat; this.water.event(e, b);
    if (e.k === 'bite' || e.k === 'steal') { this.bit = 0; R.pluck(0.8); } else if (e.k === 'newbait') this.cast = 0; else if (e.k === 'hopbait') { this.jerk = 1; R.pluck(0.5); } else if (e.k === 'grab') { this.jerk = 0.6; R.pluck(0.7); } else if (e.k === 'jolt') R.pluck(0.4 + 0.5 * e.v); else if (e.k === 'burst') R.pluck(1); else if (e.k === 'ram' && b.vy > 7) { this.fling = 0; this.roll = Math.sign(b.spin) || 1; }
    else if (e.k === 'letgo') { this.lost = 0; R.loose(); const k = s.skiff; pops.add({ x: k.x, y: 1.5, z: k.z, kind: P.soft, r0: 0.2, r1: 1, life: 0.3, a: WHITE, b: AQUA, up: 1.5, free: true }); for (let i = 5; i < 10; i++) { R.point(i / 10, V); spray.drip(V.x, V.y, V.z, 1.2, 0, 1.5, 0, 2, true); } } // 那头松了手，绳子甩着水弹回来，人往后坐个空
    else if (e.k === 'taut') { R.pluck(0.45 + 0.55 * e.v); if (s.t - this.shed < 0.5) return; this.shed = s.t; for (let i = 1; i < 8; i++) { R.point(i / 8, V); spray.drip(V.x, V.y, V.z, 1.4, b.vx * 0.3, 1.5 + 1.5 * e.v, b.vz * 0.3, 2 + Math.round(2 * e.v), true); } } // 猛地绷直，绳上挂着的水整条崩出来
    else if (e.k === 'snap' || e.k === 'spit') { this.lost = 0; R.snap(); R.point(0.62, V); pops.add({ x: V.x, y: V.y + 0.2, z: V.z, kind: P.rays, r0: 0.5, r1: 3.2, life: 0.36, a: WHITE, b: [1, 0.2, 0.2], w: 13, up: 1.5, free: true }); spray.drip(V.x, V.y, V.z, 3, 0, 3, 0, 14, true); }
    else if (e.k === 'wrap') { // 绳子搭上石头了：一圈短光、一蓬水珠，叫人看见它真能绕上去
      R.flash(); R.pluck(0.35); const w = s.rope.wraps.find((q) => q.rock.x === e.x && q.rock.z === e.z), r = w ? w.rock.r + 0.3 : 2, a = w ? w.a0 + w.side * w.arc * 0.5 : Math.atan2(b.z - e.z, b.x - e.x), x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r, up = r * 2 + 1;
      pops.add({ x: e.x, y: 1.2, z: e.z, kind: P.ring, flat: true, r0: r * 0.95, r1: r * 1.9, life: 0.42, a: WHITE, b: AQUA, w: 0.13, up, free: true }); pops.add({ x, y: 1.25, z, kind: P.spark, r0: 0.7, r1: 1.9, life: 0.34, a: WHITE, b: AQUA, up, free: true }); spray.toss(x, z, 18, { R: 0.15, out: 4.2, up: 4.6, r: 0.11, y: 1.2, dir: a, arc: 2.6, free: true });
    }
  }
}
