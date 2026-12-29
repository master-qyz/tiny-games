// 看门大白鹅（大树广场）：抱着走。谁离得近啄谁：身边没别人就啄你，“嘎！”；伙计凑过来，啄得他绕着走。
// 保安也一样：一米六以内每一秒半挨一口，蹲下捂着屁股；他刚要扑你就挨啄。一个人基本近不了身，两三个一起上就顾不过来。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { clamp, damp, dampAngle, wrapAngle } from '../../../core/util.js';
import { relicPartC, PART_AT_C, SHAPE_C } from '../../../art/relicsC.js';
import { Relic } from './base.js';
import { packed } from './pack.js';

const _p = new THREE.Vector3(), TIP = 1.2, PECK = 0.3, BEAK = 0.45, HOLD_Y = -0.26, HOLD_Z = -0.16, SHY = 2.4, HONK = 4; // 抱起来几秒以后教那一句；一口几秒；嘴只有一张，两口之间最少隔几秒；抱着时往下、往怀里挪多少；没抱起来时多近叫一声，隔几秒再叫
const LIMP = 0.45, SCOOT = 3.4; // 被啄那一下脚下剩几成速度；伙计被啄开时一秒退几米
const DEAF = new Set(['gone', 'sleep', 'nap', 'enter', 'stun', 'pin']), OUCH = { action: 'none', lean: 0.62 }; // OUCH：弯腰捂屁股

export default class Goose extends Relic {
  constructor(S) { super(S); this.shape = SHAPE_C.goose; this.sound = ['rl_honk', 3.3]; this.me = 0; this.slow = 0; this.beak = 0; this.t = 0; this.aim = 0; this.look = 0; this.next = new WeakMap(); this.hop = new WeakMap(); this.shyT = 0; this.n = 0; this.flap = 0; }
  dress() { this.mesh.geometry = relicPartC('goose', 'body'); const at = PART_AT_C.goose; for (const k of ['neck', 'wingL', 'wingR', 'legL', 'legR']) { this[k] = this.part(relicPartC('goose', k)); this[k].position.set(...at[k]); } }
  hud() { super.hud(); this.pack = packed(this.S, this.body); }
  worn(on) { this.body.position.set(0, on ? HOLD_Y : 0, on ? HOLD_Z : 0); this.me = 0; this.flap = 1; if (on && !this.S.state.d.seen['rl.goose']) this.tipT = TIP; }
  tick(dt, held) {
    const S = this.S, D = this.D, P = S.player; if (held && this.tipT > 0 && (this.tipT -= dt) <= 0) { S.state.d.seen['rl.goose'] = S.run.no || 1; S.floatP(L('它谁都啄，保安也啄', 'It bites everyone. Guards too!'), 'info', 1.3); }
    this.beak -= dt; if (this.slow > 0) { this.slow -= dt; P.slow *= LIMP; } this.chip?.set(this.n ? L(`啄了 ${this.n}`, `Bites ${this.n}`) : ''); this._move(dt, held); if (!held) { this._shy(dt); return; } if (this.calm) return;
    let near = false; for (const g of S.guards.list) if (!DEAF.has(g.state) && g.kind !== 'dog' && !(g.stun > 0) && !(g.pin > 0) && Math.hypot(g.x - P.pos.x, g.z - P.pos.z) < D.themR && S.grid.los(P.pos.x, P.pos.z, g.x, g.z, 0.02)) { near = true; if ((this.next.get(g) || 0) <= S.t) this._bite(g); }
    for (const w of S.crew.list) if (!w.in && !w.gone && !(w.fall > 0) && Math.hypot(w.x - P.pos.x, w.z - P.pos.z) < D.themR) { near = true; this._shoo(w, dt); }
    this.me = near ? 0 : this.me + dt; if (this.me >= D.me) this._me();
  }
  /** 他刚起手要扑：抢先啄一口 */
  guard(g, what) { if (what === 'windup' && this.held && !this.calm && this.S.phase === 'play' && Math.hypot(g.x - this.S.player.pos.x, g.z - this.S.player.pos.z) < this.D.themR) this._bite(g, true); }
  /** 啄保安。嘴正忙着就啄不了 */
  _bite(g, saved = false) {
    const S = this.S, P = S.player.pos; if (this.beak > 0 || g.stun > 0 || g.pin > 0 || !S.guards.pin(g, this.D.stun, { pose: OUCH, relic: this.rid })) return false; const dx = g.x - P.x, dz = g.z - P.z, l = Math.hypot(dx, dz) || 1; this.next.set(g, S.t + Math.max(this.D.them, this.D.stun)); this._peck(dx, dz); this.n++;
    g.x += (dx / l) * 0.3; g.z += (dz / l) * 0.3; _p.set(g.x, 0, g.z); if (S.grid.resolve(_p, 0.36, { skip: 'door', circles: false })) { g.x = _p.x; g.z = _p.z; } g.yaw = Math.atan2(dx, dz); // 啄得他转过身去
    S.audio.play('rl_peck'); S.audio.play('rl_gaa', { rate: 1.06 }); S.engine.shake(saved ? 0.28 : 0.15); S.fx.emit('star', _p.set(g.x, 0.9, g.z), 7, { speed: 2.4, up: 2.2 }); S.ui.floatAt(_p.set(g.x, 2.35, g.z), S.camera, L('哎哟喂！', 'Ow!'), 'gold', saved ? 1.5 : 1.25); this.chip?.kick('pop'); S.bus.emit('relic:temper', { id: this.rid, saved: S.alarm || saved, bite: this.n }); return true;
  }
  /** 伙计凑过来：啄得他往外躲 */
  _shoo(w, dt) {
    const S = this.S, P = S.player.pos, dx = w.x - P.x, dz = w.z - P.z, l = Math.hypot(dx, dz) || 1; _p.set(w.x + (dx / l) * SCOOT * dt, 0, w.z + (dz / l) * SCOOT * dt); S.grid.resolve(_p, 0.36, { skip: 'door' }); w.x = _p.x; w.z = _p.z;
    if ((this.hop.get(w) || 0) > S.t || this.beak > 0) return; this.hop.set(w, S.t + 3); this._peck(dx, dz); S.api.crew?.hop(w); S.audio.play('rl_gaa', { vol: 0.7 }); S.ui.floatAt(_p.set(w.x, 2.15, w.z), S.camera, L('别啄我！', 'Get off me!'), 'info', 0.95);
  }
  /** 身边没别人：啄你 */
  _me() { const S = this.S, P = S.player; this.me = 0; this.slow = this.D.slow; this._peck(-Math.sin(P.yaw), -Math.cos(P.yaw)); P.scared = 0.3; S.audio.play('rl_gaa'); S.audio.play('rl_peck'); S.engine.shake(0.14); this.say(this.D.sec, L('嘎！', 'HONK!')); }
  /** 一口：脖子伸过去。dx dz 是世界里的方向 */
  _peck(dx, dz) { this.t = PECK; this.beak = BEAK; this.flap = 1; this.aim = clamp(wrapAngle(Math.atan2(dx, dz) - this.box.rotation.y), -2.4, 2.4); this.squash = Math.max(this.squash, 0.5); }
  /** 还没抱起来、或者搁在地上：谁走近叫一声。那声音隔着门也听得出是鹅 */
  _shy(dt) {
    if ((this.shyT -= dt) > 0 || this.calm) return; const S = this.S, P = S.player.pos, by = (o) => Math.hypot(o.x - this.x, o.z - this.z) < SHY; let who = by(P) ? P : null; if (!who) for (const g of S.guards.list) if (!DEAF.has(g.state) && by(g)) { who = g; break; } if (!who) for (const w of S.crew.list) if (!w.in && by(w)) { who = w; break; } if (!who || S.areas.under(this.x, this.z)) return;
    this.shyT = HONK; this._peck(who.x - this.x, who.z - this.z); S.audio.play('rl_gaa'); this.say(this.D.sec, L('嘎——！', 'HONK!'));
  }
  /** 脖子、翅膀、两只脚 */
  _move(dt, held) {
    if (!this.box.visible) return; const S = this.S, P = S.player, N = this.neck; this.t = Math.max(0, this.t - dt); this.flap = Math.max(0, this.flap - dt * 1.6); const k = this.t > 0 ? Math.sin((1 - this.t / PECK) * Math.PI) : 0;
    const yaw = this.t > 0 ? this.aim : held ? Math.sin(S.t * 1.7) * 0.5 : clamp(wrapAngle(Math.atan2(P.pos.x - this.x, P.pos.z - this.z) - this.box.rotation.y), -1.4, 1.4); this.look = dampAngle(this.look, yaw, this.t > 0 ? 30 : 5, dt); N.rotation.set(k * 1.15 + Math.sin(S.t * 2.3) * 0.04, this.look, 0, 'YXZ');
    const w = this.flap * (0.55 + 0.45 * Math.sin(S.t * 34)); this.wingL.rotation.z = damp(this.wingL.rotation.z, w * 1.5, 24, dt); this.wingR.rotation.z = -this.wingL.rotation.z; const g = held ? Math.sin(S.t * 13) * 0.5 * Math.min(1, P.speed / 2) : 0; this.legL.rotation.x = damp(this.legL.rotation.x, held ? 0.5 + g : 0, 14, dt); this.legR.rotation.x = damp(this.legR.rotation.x, held ? 0.5 - g : 0, 14, dt);
  }
  /** 上了车顶：昂着头往后瞪 */
  settle() { this.neck.rotation.set(0, 0, 0); this.wingL.rotation.z = this.wingR.rotation.z = 0; this.legL.rotation.x = this.legR.rotation.x = 0; }
  dispose() { this.pack?.dispose(); super.dispose(); }
}
