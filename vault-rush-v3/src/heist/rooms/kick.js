// 踢门：铃响以后穿过一扇门，回身一脚踢上，顶三秒。门板这三秒是实心的，保安要么绕、要么在外面撞；三秒到，门倒下，以后再也挡不住谁。
// 一扇门只能踢一次。只有一扇门的屋子也不会把谁关死：外面的人三下撞开，里面的人三秒后自己出得来。
import * as THREE from 'three';
import { DOOR } from '../../data/tune/rooms.js';
import { clamp, wrapAngle } from '../../core/util.js';
import { L } from '../../i18n.js';
import { moveAgent } from '../guards.js';
import { spill } from '../spill.js';
import { SPILL } from '../../data/tune.js';
import { THICK } from './doors.js';

const K = DOOR.kick, _v = new THREE.Vector3(), _o = { x: 0, z: 0 }, OUT = new Set(['patrol', 'sleep', 'nap', 'gone', 'stretch', 'post', 'enter']), FALL = 0.32; // OUT 没在追人的；FALL 门板倒下要几秒

export class Kick {
  constructor(S, doors) { this.S = S; this.doors = doors; this.cand = null; this.held = []; this.seq = 0; this.pose = { action: 'none', lean: 0 }; }
  build() {
    this.t = {
      x: 0, z: 0, y: 1.9, r: 99, pri: 0, kind: 'kick', mode: 'tap', mode0: 'tap', ic: 'rm_kick', touch: L('踢门', 'Kick Shut'), verb: L('踢上门', 'Slam it'), sub: L('顶住三秒', 'Holds for 3 seconds'), val: 0, prog: 0, rd: 0, dim: false,
      near: () => 0, ready: () => (this.cand ? 1 : 0), down: () => { if (this.cand) this.slam(this.cand); }, up() {}, hold() {},
    };
  }
  /** 人在门的哪一边、离门线多远：[沿朝屋里那个方向的距离, 横着偏出门洞中心多少] */
  _uv(D, x, z) { const dx = x - D.x, dz = z - D.z; return D.h ? [dz * D.nz, Math.abs(dx)] : [dx * D.nx, Math.abs(dz)]; }

  // ---------------------------------------------------------------- 能不能踢
  /** 记下每扇门刚才有没有被人穿过 */
  _track() {
    const S = this.S, P = S.player.pos; for (const D of this.doors.list) { if (D.kind === 'arch' || D.kicked) continue; const [u, v] = this._uv(D, P.x, P.z); if (Math.abs(u) > 1.6 || v > D.w / 2 + 0.3) { D.side = 0; continue; } const s = u >= 0 ? 1 : -1; if (D.side && s !== D.side) D.pass = S.t; D.side = s; }
  }
  _pick() {
    const S = this.S, P = S.player; if (!S.alarm || S.phase !== 'play' || P.grab || (P.held?.drive && P.held.pose !== 'two') || P.busy?.lock) return null; /* 推着东西腾不出脚；抱着的大活（铃铛、左眼）和镇店货一样踢得了 */ let best = null, bd = 9;
    for (const D of this.doors.list) {
      if (D.kind === 'arch' || D.kicked || (D.d.state !== 'open' && D.d.state !== 'closed') || this.doors.locked(D)) continue; const d = this.doors.gap(D, P.pos.x, P.pos.z); if (d > 4 || d >= bd) continue; const [u] = this._uv(D, P.pos.x, P.pos.z), just = S.t - D.pass < K.just;
      if (Math.abs(u) < THICK + P.r + 0.04 || !(just || (u > 0 && d < K.inside)) || this._blocked(D) || !this._chased(D, Math.sign(u))) continue; bd = d; best = D;
    }
    return best;
  }
  /** 门洞里站着谁、搁着什么 */
  _blocked(D) {
    const S = this.S, on = (o, r) => { const [u, v] = this._uv(D, o.x, o.z); return Math.abs(u) < THICK + r && v < D.w / 2 + r; };
    return S.guards.list.some((g) => on(g, 0.4)) || S.crew.list.some((w) => !w.in && on(w, 0.36)) || S.people.list.some((p) => on(p, 0.32)) || S.items.loose.some((l) => !l.spill && l.y < 1.2 && on(l, l.r ?? 0.3)) || S.heavy.list.some((p) => !p.loaded && on(p, p.r ?? 0.8));
  }
  /** 门的另一边有没有醒着的保安，沿路不远了 */
  _chased(D, side) { const S = this.S, F = S.guards.field; return !!F && S.guards.list.some((g) => g.stun <= 0 && !OUT.has(g.state) && this._uv(D, g.x, g.z)[0] * side < 0 && S.grid.dist(F, g.x, g.z) < K.guard); }
  /** 压过“手里占着”那种灰提示，也压过随手能拿的货；让着镇店货和驾驶座（扑上车由追逐那边再盖过来） */
  prefer(best) { const D = this.cand, t = this.t; if (!D || (best && !best.dim && (best.kind === 'trophy' || best.kind === 'leave' || best.L?.item?.type === 'trophy'))) return best; const p = this.S.player.pos; t.x = D.h ? clamp(p.x, D.x0 + 0.5, D.x1 - 0.5) : D.x; t.z = D.h ? D.z : clamp(p.z, D.z0 + 0.5, D.z1 - 0.5); t.rd = 1; t.dim = false; return t; }

  // ---------------------------------------------------------------- 踢上、撞开
  slam(D) {
    const S = this.S, P = S.player.pos, G = S.grid; this.cand = null; D.out = this._uv(D, P.x, P.z)[0] > 0 ? -1 : 1; D.t = 0; D.hits = 0; D.kicked = true; D.tight = true; D.k0 = D.k; for (const d of D.ds) d.state = 'held'; D.seq = ++this.seq; this.held.push(D);
    D.open = G.distField(P.x, P.z, 0.42, D.open); D.solid.on = true; S.refreshPaths(); D.shut = G.distField(P.x, P.z, 0.42, D.shut); const n = (D.h ? D.nz : D.nx) * D.out; D.px = D.h ? D.x : D.x + n * 0.86; D.pz = D.h ? D.z + n * 0.86 : D.z; D.way = G.distField(D.px, D.pz, 0.42, D.way); D.n = n;
    S.player.act('kick', 0.3); S.run.rooms.kicked++; S.audio.play('kick'); S.audio.play('doorbang', { vol: 0.45, rate: 1.2 }); S.engine.shake(0.35); S.fx.emit('dust', _v.set(D.x, 0.4, D.z), 14, { speed: 3, up: 1.2 }); S.floatP(L('顶住！', 'Hold!'), 'good', 1.2); S.bus.emit('door:kick', { id: D.id });
  }
  _hold(D, dt) {
    D.t += dt; const k = clamp(D.t / K.shut, 0, 1); D.k = D.k0 * (1 - k * k); D.tip = Math.max(0, D.tip - dt * 6); D.set(D.k + (D.tip > 0 ? Math.sin(D.t * 70) * 0.025 * D.tip : 0)); if (D.t >= K.hold) this.burst(D);
  }
  /** 门倒了：碰撞撤掉，外面的人冲进来 */
  burst(D) {
    const S = this.S, p = S.player.pos, [u, v] = this._uv(D, p.x, p.z); D.solid.on = false;
    if (D.drop && u * D.out <= 0 && Math.abs(u) < SPILL.door && v < D.w / 2) spill(S.carry, -D.nx * D.out, -D.nz * D.out, 1);
    D.tight = false; D.t = 0; for (const d of D.ds) d.state = 'broken'; S.refreshPaths(); this._loose(D); S.audio.play('doorbang', { vol: 0.8 }); S.audio.play('clank'); S.engine.shake(0.4); S.fx.emit('dust', _v.set(D.x, 0.5, D.z), 22, { speed: 4, up: 2 }); S.bus.emit('door:open', { id: D.id, room: D.rooms[0].id, how: 'broken' });
  }
  _loose(D) { for (const g of this.S.guards.list) if (g.ram === D) { g.ram = null; if (g.state === 'ram') { g.state = 'chase'; g.think = 0; } } }
  _fall(D, dt) { D.t += dt; const u = clamp(D.t / FALL, 0, 1); if (D.drop) D.drop(u * u); else { D.k = u; D.set(u); } return u >= 1; } // 圆门扇太重倒不下来，被顶得整扇甩开

  /** 保安这一帧归不归这里管。守门的、撞卷闸的归追逐那边 */
  drive(g, dt, d) {
    if (!this.held.length) return null; const S = this.S, P = S.player.pos; if (g.post || g.knock || S.phase !== 'play') return null;
    if (!g.ram) { // 头一回碰上：绕过去多走不到八米就让他绕，不然来撞门
      if (g.state !== 'chase' || g.lure) return null; const D = this.held.find((q) => q.seq > (g.ramV || 0) && this._uv(q, g.x, g.z)[0] * q.out > 0 && this._uv(q, P.x, P.z)[0] * q.out < 0); if (!D) return null; g.ramV = D.seq;
      const a = S.grid.dist(D.open, g.x, g.z), b = S.grid.dist(D.shut, g.x, g.z); if (!(a < 1e6) || b - a < K.detour) return null; g.ram = D; g.state = 'ram'; g.think = 0; g.beat = -1;
    }
    const D = g.ram; if (g.state !== 'ram') { if (g.state === 'chase') g.state = 'ram'; else return null; } if (g.lure || D.d.state !== 'held' || (g.blind <= 0 && d < 9 && S.grid.los(g.x, g.z, P.x, P.z, 0.05))) { g.ram = null; g.state = 'chase'; g.think = 0; return null; }
    const pose = this.pose; pose.action = 'none'; pose.lean = 0; const side = clamp((D.h ? g.x - D.x : g.z - D.z), -D.w / 2 + 0.45, D.w / 2 - 0.45), x = D.h ? D.x + side : D.px, z = D.h ? D.pz : D.z + side;
    if (g.beat < 0) { if (Math.hypot(x - g.x, z - g.z) > 0.4) { this._walk(g, D, x, z, dt); return pose; } g.beat = K.every * 0.55; g.sd = side; }
    if ((g.beat += dt) >= K.every) { g.beat -= K.every; D.hits++; D.tip = 1; S.audio.play('doorbang', { vol: 0.5, rate: 1.25 }); S.engine.shake(0.16); S.fx.emit('dust', _v.set(D.x - (D.h ? 0 : D.n * 0.3), 0.8, D.z - (D.h ? D.n * 0.3 : 0)), 6, { speed: 2.2, up: 0.8 }); if (D.hits === 1) { S.audio.play('guardshout'); S.ui.floatAt(_v.set(g.x, 2.4, g.z), S.camera, L('开门！', 'Open up!'), 'bad', 1.2); } }
    const u = g.beat / K.every, k = u < 0.12 ? 0 : u < 0.45 ? (u - 0.12) / 0.33 : u < 0.7 ? 1 : 1 - ((u - 0.7) / 0.3) ** 2, back = k * 0.75, tx = D.h ? D.x + g.sd : D.px + D.n * back, tz = D.h ? D.pz + D.n * back : D.z + g.sd, q = Math.min(1, dt * 16); // 贴着门 → 退开 → 冲
    _v.set(g.x + (tx - g.x) * q, 0, g.z + (tz - g.z) * q); S.grid.resolve(_v, 0.36, { skip: 'door', circles: false }); g.vx = dt > 0 ? (_v.x - g.x) / dt : 0; g.vz = dt > 0 ? (_v.z - g.z) / dt : 0; g.x = _v.x; g.z = _v.z; g.moved = Math.hypot(g.vx, g.vz);
    g.yaw += wrapAngle(Math.atan2(D.h ? 0 : -D.n, D.h ? -D.n : 0) - g.yaw) * Math.min(1, dt * 12); pose.lean = u < 0.12 ? 0.5 : u < 0.7 ? -0.1 : 0.35; return pose;
  }
  _walk(g, D, x, z, dt) {
    const S = this.S, G = S.grid; if ((g.think -= dt) <= 0) { g.think = 0.2; const goal = { x, z }; if (!G.steer(D.way, g.x, g.z, 0.38, _o, goal)) { _o.x = x; _o.z = z; } g.tx = _o.x; g.tz = _o.z; }
    moveAgent(S, g, g.tx, g.tz, S.guards.base * g.speed * S.mult.get('guardSpeed'), dt); if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0;
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    this._track(); this.cand = this._pick(); for (let i = this.held.length - 1; i >= 0; i--) { const D = this.held[i]; if (D.d.state === 'held') this._hold(D, dt); else if (this._fall(D, dt)) this.held.splice(i, 1); }
  }
}
