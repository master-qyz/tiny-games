// 手艺「站上去」：推着大件跑快了（每秒 3.2 米以上，稳住 0.4 秒）按抛键，跳到货顶上滑出去：一下提到每秒 4.6 米，不费体力，挡路的保安全撞飞、躺 4 秒。
// 代价：越滑越慢，方向只能慢慢带（每秒 25 度）；撞上墙当场停下、磕掉 5% 的钱，还是一声大响。再按一下跳下来，车自己接着滚；滑到车尾照样整件装车。
// 只认推着的大件；搁着镇店货的推车（手里那种 'cart'）不许站。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { SKILL } from '../../../data/tune.js';
import { clamp, damp, money, wrapAngle } from '../../../core/util.js';
import { lesson } from './learn.js';

const K = SKILL.ride, TURN = (K.steer * Math.PI) / 180, LOSE = K.lose ?? 0.05, LOUD = K.sec ?? 3;
const STOP = 1.1, HOP = 0.22, MAXH = 1.7, _v = new THREE.Vector3(), _b = new THREE.Box3(); // 慢到多少自己下来；跳上去几秒；最高站多高

export default class Ride {
  constructor(S) {
    this.S = S; this.on = null; this.fast = 0; this.can = false; this.fall = 0; this.lean = 0; this.hit = 0; this.n = { hops: 0, rams: 0, crash: 0, docks: 0, far: 0 };
    this.up = { key: 'throw', verb: L('跳上去', 'Hop on'), touch: L('跳上去', 'Hop on'), ic: 'push', ready: () => this.can, done: () => this._hop() };
    this.off = { key: 'throw', verb: L('跳下来', 'Hop off'), touch: L('跳下来', 'Hop off'), ic: 'push', ready: () => !!this.on, done: () => this._jump() };
  }
  start() { lesson(this.S, 'ride'); }

  // ---------------------------------------------------------------- 按键
  /** “松手”那个目标上再挂一个抛键：跑快了写“跳上去”，站着写“跳下来” */
  prompt(t) {
    if (t.kind !== 'letgo') return;
    if (this.on) { t.verb = t.touch = this.off.verb; t.alt = this.off; t.quiet = true; return; }
    if (this.can) { t.alt = this.up; t.quiet = false; } else if (t.alt === this.up || t.alt === this.off) { t.alt = null; t.quiet = true; }
  }
  /** 站着的时候，动作键也是跳下来 */
  press() { if (!this.on) return false; this._jump(); return true; }

  // ---------------------------------------------------------------- 上、下
  _hop() {
    const S = this.S, P = S.player, h = P.held; if (!this.can || h?.kind !== 'push') return;
    const p = h.p, old = { drive: h.drive, pose: h.pose, onRam: p.onRam, onBump: p.onBump };
    p.mesh.updateWorldMatrix(true, true); const top = clamp(_b.setFromObject(p.mesh).max.y, 0.5, MAXH);
    this.on = { h, p, old, top, t: 0, fx: P.pos.x, fz: P.pos.z, puff: 0 }; this.can = false; this.fast = 0; this.n.hops++;
    h.v = Math.max(h.v, K.push); p.vx = Math.sin(h.yaw) * h.v; p.vz = Math.cos(h.yaw) * h.v; h.pose = 'none'; h.drive = (dt, mx, mz) => this._slide(dt, mx, mz); S.heavy.jack.visible = false;
    p.onRam = (q, g) => { this.n.rams++; return Math.max(old.onRam?.(q, g) || 0, K.stun); }; p.onBump = (q, v) => { this.hit = v; return true; };
    S.audio.play('jump'); S.audio.play('whoosh', { vol: 0.8 }); S.engine.shake(0.12); S.puff(P.pos, 5); S.floatP(L('坐稳咯！', 'Wheee!'), 'gold', 1.15);
  }
  /** 把车还回原来的样子。人站在哪归叫的人管 */
  _restore() {
    const o = this.on; if (!o) return null; this.on = null; o.h.drive = o.old.drive; o.h.pose = o.old.pose; o.p.onRam = o.old.onRam; o.p.onBump = o.old.onBump;
    const P = this.S.player, r = P.ch.root.rotation; this.fall = P.pos.y; this.lean = 0; r.z = 0; r.x = 0; return o;
  }
  /** 跳下来：落在车后头，车接着滚。stop = 车也停住 */
  _jump(stop = false) {
    const S = this.S, P = S.player, o = this._restore(); if (!o || P.held !== o.h) return; const { h, p } = o, s = Math.sin(h.yaw), c = Math.cos(h.yaw), r = p.r + 0.5;
    if (stop) p.vx = p.vz = h.v = 0; P.pos.x = p.x - s * r; P.pos.z = p.z - c * r; S.grid.resolve(P.pos, P.r, { self: p.c }); S.heavy.letGo();
    if (!stop) { P.vx = p.vx * 0.5; P.vz = p.vz * 0.5; } S.audio.play('land', { vol: 0.7 }); S.puff(P.pos, 3);
  }

  // ---------------------------------------------------------------- 站在上面
  _slide(dt, mx, mz) {
    const S = this.S, P = S.player, H = S.heavy, o = this.on; if (!o) return; const { h, p } = o, grip = S.mult.get('grip'), st = P.st; o.t += dt; this.hit = 0;
    const turn = Math.hypot(mx, mz) > 0.25 ? clamp(wrapAngle(Math.atan2(mx, mz) - h.yaw), -TURN * dt, TURN * dt) : 0; h.yaw += turn + (p.steer?.(p, dt) || 0); this.lean = damp(this.lean, dt > 0 ? clamp(-turn / dt / TURN, -1, 1) : 0, 6, dt);
    P.stamina = Math.min(st.stamina, P.stamina + st.regen * 0.8 * dt); if (P.stamina > st.stamina * 0.3) P.winded = false; // 站着歇脚
    h.v = Math.max(0, h.v - K.drag * dt); const s = Math.sin(h.yaw), c = Math.cos(h.yaw);
    p.vx = damp(p.vx, s * h.v, 4.2 * grip, dt); p.vz = damp(p.vz, c * h.v, 4.2 * grip, dt); p.x += p.vx * dt; p.z += p.vz * dt; H._hitWall(p, h); p.yaw = h.yaw + h.off; H._place(p, dt);
    const k = clamp(o.t / HOP, 0, 1), v = Math.hypot(p.vx, p.vz), R = P.ch.root.rotation; this.n.far += v * dt;
    P.pos.x = o.fx + (p.x - o.fx) * k; P.pos.z = o.fz + (p.z - o.fz) * k; P.pos.y = o.top * k + Math.sin(k * Math.PI) * 0.55 + (k >= 1 ? Math.abs(Math.sin(S.t * 11)) * 0.03 : 0);
    P.yaw = h.yaw; P.vx = p.vx; P.vz = p.vz; P.ax = P.az = 0; P.speed = 0; P.act('cheer', 0.12); P._anim(dt); P.speed = v; R.z = this.lean * 0.28; R.x = -0.1;
    if ((o.puff -= dt) <= 0) { o.puff = 0.12; S.puff(_v.set(p.x - s * p.r, 0, p.z - c * p.r), 1); }
    if (this.hit) { this._crash(p); return; }
    H._hitGuards(p); H._tryLoad(p, h); if (P.held !== h) { this.n.docks++; this._landed(); return; } if (h.v < STOP) this._jump();
  }
  /** 撞墙：停、掉钱、响一声，人从上头栽下来 */
  _crash(p) {
    const S = this.S, it = p.it, was = it && !p.free ? S.take.worth(it) : 0; this.n.crash++; if (was) it.q = Math.max(0.4, it.q * (1 - LOSE)); const lost = was ? Math.round(was - S.take.worth(it)) : 0;
    S.audio.play('bump'); S.audio.play('crash', { vol: 0.5 }); S.engine.shake(0.5); S.hitStop(0.06); S.fx.emit('cash', _v.set(p.x, 1.2, p.z), 14, { speed: 4, up: 4 }); S.fx.emit('star', _v.set(p.x, 1.8, p.z), 8, { speed: 3, up: 2 });
    S.noise(LOUD, L('撞墙了', 'Hit the wall'), _v.set(p.x, 1.6, p.z), 'ride'); if (lost > 0) S.ui.floatAt(_v.set(p.x, 2.7, p.z), S.camera, L(`磕掉 ${money(lost,true)}`, `Knocked off ${money(lost,true)}`), 'bad', 1.05); this._jump(true); S.player.act('smash', 0.2);
  }
  /** 连人带货到了车尾：货自己飞进车厢，人落在地上 */
  _landed() { const S = this.S, P = S.player; this._restore(); P.vx = P.vz = 0; S.grid.resolve(P.pos, P.r); S.audio.play('land'); P.act('cheer', 0.6); S.floatP(L('漂亮！一路滑上车', 'Rode it right in!'), 'gold', 1.2); }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, P = S.player, h = P.held; if (this.on && h !== this.on.h) this._restore(); // 车被别的东西拿走了（被扑、撤离）
    if (this.on) return; if (this.fall > 0) { this.fall = Math.max(0, this.fall - 7 * dt); P.pos.y = this.fall; }
    const p = h?.kind === 'push' && !P.grab && S.phase === 'play' ? h.p : null, v = p ? Math.hypot(p.vx, p.vz) : 0;
    this.fast = p && v >= K.v && h.v > 0 ? Math.min(K.keep + 0.3, this.fast + dt) : Math.max(0, this.fast - dt * 2); this.can = !!p && this.fast >= K.keep; // 稍微慢下来一点还来得及按
  }
  grabbed() { if (this.on) this._jump(); }
  leave() { if (this.on) this._restore(); this.S.player.pos.y = 0; }
}
