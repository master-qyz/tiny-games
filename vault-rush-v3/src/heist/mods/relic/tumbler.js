// 不倒翁（大树广场）：推着走，一秒四一摆。猛地一停它就弹回来顶你一下；慢慢停没事。
// 它自己怎么都推不倒：放下以后左右摇四秒，凑上来的保安全弹开；迎面扑过来的也一样。堵在门口当门神正好。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { clamp, damp } from '../../../core/util.js';
import { SHAPE_C } from '../../../art/relicsC.js';
import { Relic } from './base.js';

const _p = new THREE.Vector3(), PI2 = Math.PI * 2, BALL = 0.44, TIP = 1.2; // 底下那个球多大，晃的时候绕着它的球心转；推起来几秒以后教那一句
const TILT = { push: 0.2, kick: 0.62, rock: 0.42 }, SURGE = 0.12, STOP = 1.5, GENTLE = 1.3, BACK = 0.24, CD = 1.2; // 各种时候歪多少弧度；一摆里快慢差几成；一秒掉 GENTLE 米每秒以内算慢慢停，超出来的攒够 STOP 就算猛停；被顶退那一下几秒；顶完隔多久再顶
const NEVER = new Set(['gone', 'sleep', 'nap', 'enter', 'stun']);

export default class Tumbler extends Relic {
  constructor(S) { super(S); this.shape = SHAPE_C.tumbler; this.sound = ['rl_bell', 3]; this.ph = 0; this.a = 0; this.b = 0; this.rock = 0; this.kick = 0; this.daze = 0; this.top = 0; this.cd = 0; this.n = 0; this.oops = 0; }
  /** 绕球心转：外面套一层，原点放在球心 */
  dress() { const g = (this.ball = new THREE.Group()); g.position.y = BALL; this.body.add(g); g.add(this.mesh); this.mesh.position.y = -BALL; }
  /** 推起来：把方向键包一层。被顶退、站不稳的那一下按键不算 */
  worn(on) {
    const h = this.S.player.held; if (!on) { if (this.moved && this.p && !this.calm) this._rock(); return; } this.rock = 0; this.top = 0; if (!this.S.state.d.seen['rl.tumbler']) this.tipT = TIP; if (!h?.drive || h.wobbles) return; h.wobbles = true; const go = h.drive;
    h.drive = (dt, mx, mz, run) => { if (!(this.kick > 0 || this.daze > 0)) return go(dt, mx, mz, run); const p = this.p, k = Math.min(dt, Math.max(0, this.kick)); p.x += this.kx * k; p.z += this.kz * k; h.v = 0; p.vx = p.vz = 0; return go(dt, 0, 0, false); };
  }
  tick(dt, held, sp) {
    const S = this.S, D = this.D; if (held && this.tipT > 0 && (this.tipT -= dt) <= 0) { S.state.d.seen['rl.tumbler'] = S.run.no || 1; S.floatP(L('慢慢停，猛停它会顶你', 'Stop gently or it bumps you'), 'info', 1.3); }
    this.cd -= dt; if (this.kick > 0) this.kick -= dt; else if (this.daze > 0) this.daze -= dt;
    if (held && !this.calm) { this.ph = (this.ph + dt / D.period) % 1; const w = Math.sin(this.ph * PI2); if (sp > 0.6) S.player.slow *= 1 + w * SURGE; this._brake(dt, sp); this._lean(this.kick > 0 || this.daze > 0 ? -TILT.kick * clamp((this.kick + this.daze) / 0.4, 0, 1) : w * TILT.push * clamp(sp / 2, 0.15, 1), 0, dt); }
    else if (this.rock > 0) { this.rock -= dt; const k = clamp(this.rock / 0.8, 0, 1); this._lean(0, Math.sin((this.D.rock - this.rock) * PI2 * 1.25) * TILT.rock * k, dt); this._bounce(); if (this.rock <= 0) this.rock = 0; }
    else { this._lean(0, 0, dt); if (this.state === 'down') this._guard(); }
    this.chip?.set(this.rock > 0 ? L(`摇 ${Math.ceil(this.rock)}`, `Rock ${Math.ceil(this.rock)}`) : this.n ? L(`弹开 ${this.n}`, `Bounced ${this.n}`) : '');
  }
  /** 往前往后、往左往右各歪多少 */
  _lean(x, z, dt) { this.a = damp(this.a, x, 14, dt); this.b = damp(this.b, z, 16, dt); this.ball.rotation.set(this.a, 0, this.b); this.ball.position.set(-this.b * BALL, BALL, this.a * BALL); }
  /** 猛停：往回拽、撞墙。松手让它自己滑停不算 */
  _brake(dt, sp) {
    this.top = Math.max(sp, this.top - GENTLE * dt); if (this.cd > 0 || this.kick > 0) { this.top = sp; return; } if (this.top - sp < STOP) return; const S = this.S, D = this.D, h = S.player.held, a = h.yaw, v = D.back / BACK; this.top = 0;
    this.cd = CD; this.kick = BACK; this.daze = D.daze; this.kx = -Math.sin(a) * v; this.kz = -Math.cos(a) * v; this.oops++; S.player.scared = 0.4; S.audio.play('rl_boing'); S.engine.shake(0.3); S.fx.emit('dust', _p.set(S.player.pos.x, 0.2, S.player.pos.z), 6, { speed: 2 }); S.floatP(L('哎哟！', 'Oof!'), 'bad', 1.1); S.bus.emit('relic:temper', { id: this.rid, kick: true });
  }
  /** 蹭到墙：圆的，闷闷一声，不算撞车。撞猛了照样弹回来顶你 */
  bump() { this.squash = 1; this.S.audio.play('rl_wobble', { vol: 0.7 }); return true; }
  /** 放下（或者被扑脱手）：摇起来 */
  _rock() { this.rock = this.D.rock; this.S.audio.play('rl_wobble'); }
  /** 摇着的时候，凑到跟前的都弹开 */
  _bounce() { for (const g of this.S.guards.list) if (!NEVER.has(g.state) && g.kind !== 'dog' && !(g.stun > 0) && g.y <= 0 && g.state !== 'patrol' && Math.hypot(g.x - this.x, g.z - this.z) < this.D.rockR) this._fling(g); }
  /** 摇完了立在那儿：谁扑着扑着撞上它，照样弹 */
  _guard() { for (const g of this.S.guards.list) if (g.state === 'lunge' && Math.hypot(g.x - this.x, g.z - this.z) < this.D.r + 0.45) { this._fling(g); this._rock(); } }
  _fling(g, big = false) {
    const S = this.S, dx = g.x - this.x, dz = g.z - this.z, l = Math.hypot(dx, dz) || 1; if (!S.guards.down(g, this.D.stun, 'tumbler', (dx / l) * 6.5, (dz / l) * 6.5, 4)) return false; this.n++; this.squash = 1; this.chip?.kick('pop');
    S.audio.play('rl_boing', { rate: 0.85 }); S.engine.shake(big ? 0.45 : 0.25); if (big) S.hitStop(0.08); S.fx.emit('star', _p.set(g.x, 1.5, g.z), 10, { speed: 3, up: 3 }); S.ui.floatAt(_p.set(g.x, 2.45, g.z), S.camera, L('弹开！', 'Boing!'), 'gold', big ? 1.6 : 1.4); S.bus.emit('relic:temper', { id: this.rid, saved: true, n: this.n }); return true;
  }
  /** 迎面扑过来：他先撞上不倒翁。从背后来的挡不住 */
  hit(g) { const P = this.S.player, dx = g.x - P.pos.x, dz = g.z - P.pos.z, l = Math.hypot(dx, dz) || 1; if ((dx * Math.sin(P.yaw) + dz * Math.cos(P.yaw)) / l < 0) return false; P.inv = Math.max(P.inv, 0.8); return this._fling(g, true); }
  /** 上了车顶：站直了别晃 */
  settle() { this.rock = this.kick = this.daze = 0; this.a = this.b = 0; this.ball.rotation.set(0, 0, 0); this.ball.position.set(0, BALL, 0); }
}
