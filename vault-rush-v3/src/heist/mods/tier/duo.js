// 双岗巡逻（商业银行二档起）：后面多一个，离前面那个一米半，背靠着背倒着走，一个看前、一个看后。谁看见你，两个一起追。
// 躲得开：两片光中间是空的，从侧面、从柜台和柱子后头过去。放倒一个，另一个会停下来扶他，弯着腰的那会儿什么都看不见。
// 走到头不用转身：原来倒着走的那个改成打头，原来打头的改成倒着跟（一条直路上转身的话，两个人会撞在一起）。
// 铃一响，两个人正好一个守门、一个追（chase/squad.js 会挑近的去守）。两个都贴在人身边的话都去追，守门的另外补一个。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { HAZARD, RULE, TIER } from '../../../data/tune.js';
import { dampAngle } from '../../../core/util.js';
import { moveAgent } from '../../guards.js';
import { First, hit, look } from './first.js';

const GAP = TIER.duo.gap, R = RULE.duo, STEP = 0.25, KEEP = 12, LOST = 2.2; // 脚印几米记一个、记几个；差这么远就不倒着走了，转过身快步赶上
const _v = new THREE.Vector3(), POSE = { action: 'none', lean: 0 };

/** 沿着脚印（旧的在前）从 (x, z) 往回数 gap 米是哪一点。脚印不够长就停在最旧的那一点 */
export function tailAt(trail, x, z, gap, out = {}) {
  for (let i = trail.length - 1; i >= 0; i--) { const p = trail[i], l = Math.hypot(p.x - x, p.z - z); if (l >= gap && l > 1e-6) { out.x = x + ((p.x - x) * gap) / l; out.z = z + ((p.z - z) * gap) / l; return out; } gap -= l; x = p.x; z = p.z; }
  out.x = x; out.z = z; return out;
}
/** 走完 from → at 这一段、下一段去 to，是不是掉头 */
export const turnsBack = (from, at, to) => (at.x - from.x) * (to.x - at.x) + (at.z - from.z) * (to.z - at.z) < 0;

export default class Duo {
  static order = 300;
  constructor(S) { this.S = S; this.lead = this.mate = null; this.trail = []; this.wi = 1; this.at = { x: 0, z: 0 }; this.back = { x: 0, z: 0, who: this.at, f: null, ft: 0, ver: -1 }; this.help = null; this.was = 0; this.n = { seen: 0, turn: 0, help: 0 }; this.first = new First(S, 'duo', { ic: 'rm_guard', near: 6.5, sec: 1.4, at: () => this.lead && { x: (this.lead.x + this.mate.x) / 2, z: (this.lead.z + this.mate.z) / 2, y: 2.75 } }); }
  build() {
    const D = this.S.guards, a = D.list.find((g) => g.state === 'patrol' && g.way.length > 1); if (!a) return; const [p, q] = a.way, l = Math.hypot(q.x - p.x, q.z - p.z) || 1, x = a.x - ((q.x - p.x) / l) * GAP, z = a.z - ((q.z - p.z) / l) * GAP;
    if (this.S.run.ch === 4 && this.S.run.night.kind === 'bank') D.plan.patrol = TIER.duo.patrol;
    a.yaw = Math.atan2(q.x - p.x, q.z - p.z); this.lead = a; this.mate = D.spawn('guard', x, z, { state: 'patrol', way: a.way, range: a.range, half: a.fan.half, yaw: a.yaw + Math.PI }); this.trail = [{ x, z }, { x: a.x, z: a.z }];
    for (const g of [a, this.mate]) { const st = {}, raw = g.ch.animate.bind(g.ch); g.ch.animate = (dt, s) => { Object.assign(st, s); if (g.state === 'patrol' && g.vx * Math.sin(g.yaw) + g.vz * Math.cos(g.yaw) < -0.2) st.speed = -s.speed; return raw(dt, st); }; } // 脸朝后走的，步子也倒着迈
  }
  start() { this.first.start(); }
  /** 同一对里的另一个 */
  _other(g) { return g === this.lead ? this.mate : g === this.mate ? this.lead : null; }

  /** 打头的走到头要往回走：两个人换个位子 */
  _turn() {
    const a = this.lead, b = this.mate; if (a.wi === this.wi) return; const w = a.way, n = w.length, at = w[this.wi], from = w[(this.wi + n - 1) % n]; this.wi = a.wi;
    if (!turnsBack(from, at, w[a.wi]) || b.state !== 'patrol' || b.lure || Math.hypot(a.x - b.x, a.z - b.z) > LOST) return;
    b.wi = a.wi; b.wait = a.wait; b.think = 0; a.wait = 0; this.lead = b; this.mate = a; this.trail = [{ x: a.x, z: a.z }, { x: b.x, z: b.z }]; this.n.turn++;
  }
  drive(g, dt, d) {
    if (!this.mate || (g !== this.lead && g !== this.mate) || g.state !== 'patrol' || this.S.alarm) return null; if (this.help?.by === g) return this._aid(g, dt);
    if (g === this.lead && !g.lure) this._turn(); const a = this.lead; if (g === a || g.lure || a.lure || a.state !== 'patrol') return null; // 前面那个不在（追人去了、躺着）：自己照老路走
    const S = this.S, v = S.guards.plan.patrol, p = tailAt(this.trail, a.x, a.z, GAP, this.at), off = Math.hypot(p.x - g.x, p.z - g.z); g.wi = a.wi; g.wait = 0; POSE.action = 'none'; POSE.lean = 0;
    if (off > LOST) S.guards._walk(g, this.back, v * 1.5, dt);
    else { const y = g.yaw; moveAgent(S, g, p.x, p.z, Math.min(v * 1.3, off * 5), dt); g.yaw = dampAngle(y, Math.atan2(g.x - a.x, g.z - a.z), 7, dt); POSE.lean = -0.05; } // 背对着前面那个
    look(S, g, dt, d); return POSE;
  }
  /** 弯腰扶他：过去两步，扶够两秒，他早一秒爬起来 */
  _aid(g, dt) {
    const S = this.S, h = this.help, o = h.g, dx = o.x - g.x, dz = o.z - g.z, l = Math.hypot(dx, dz); if (!(o.stun > 0)) { this.help = null; return null; }
    g.see = Math.max(0, g.see - dt); g.fan.mesh.visible = false; POSE.action = 'none'; POSE.lean = 0; if (l > 1.05) { moveAgent(S, g, o.x, o.z, S.guards.plan.patrol * 1.8, dt); return POSE; }
    g.vx = g.vz = 0; g.yaw = dampAngle(g.yaw, Math.atan2(dx, dz), 9, dt); POSE.action = 'grab'; POSE.lean = 0.5; if (!h.t) S.ui.floatAt(_v.set(g.x, 2.3, g.z), S.camera, L('你没事吧？', 'You all right?'), 'info', 1.15);
    if ((h.t += dt) >= R.help && !h.up) { h.up = true; o.stun = Math.max(0.05, o.stun - R.faster); this.n.help++; } return POSE;
  }
  guard(g, what) {
    const S = this.S, o = this._other(g); if (!o) return;
    if (what === 'seen') { this.n.seen++; hit(S, this.first, 'duo', { sec: HAZARD.spotted }); }
    if ((what === 'seen' || what === 'chase') && !S.alarm && o.state === 'patrol') { this.help = null; S.guards.wake(o); } // 谁看见都两个一起追
    if (what === 'down') { if (this.help?.by === g) this.help = null; else if (o.state === 'patrol' && !S.alarm) this.help = { by: o, g, t: 0, up: false }; }
    if (what === 'up' && this.help?.g === g) this.help = null;
  }
  update(dt) {
    this.first.update(dt); const a = this.lead; if (!a) return; const T = this.trail, p = T[T.length - 1]; if (a.state === 'patrol' && Math.hypot(a.x - p.x, a.z - p.z) >= STEP) { T.push({ x: a.x, z: a.z }); if (T.length > KEEP) T.shift(); }
    if (this.was && this.S.guards.wave > 0) { this.S.guards.plan.first = this.was; this.was = 0; }
  }
  /** 钟走完才响的铃：头一波少来一个，场上还是那么多人。抱货响的铃由 squad 派，两个正好，本来就不补 */
  alarm() { this.first.end(); this.help = null; const D = this.S.guards; if (this.mate && D.wave === 0) { this.was = D.plan.first; D.plan.first = Math.max(1, this.was - 1); } }
  leave() { this.first.end(); }
}
