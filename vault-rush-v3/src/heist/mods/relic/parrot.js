// 鹦鹉（说书先生的茶馆）：看见保安就喊“有贼！”，巡逻的会扭头来看。点一下动作键嘘它，能安静五秒。
// 铃响以后它改口喊“往那边跑了！”，最近的那个追兵信了，往反方向跑两秒；守门的不上当。
import { L } from '../../../i18n.js';
import { dampAngle } from '../../../core/util.js';
import { Relic } from './base.js';

const LOOK = 1.5, AWAY = 6; // 巡逻扭头看几秒；指的那个地方离追兵多远
const DEAF = new Set(['sleep', 'nap', 'gone', 'stun', 'pin', 'enter']);

export default class Parrot extends Relic {
  constructor(S) { super(S); this.sound = ['rl_squawk', 3.4]; this.cd = 0; this.hush = 0; this.hushCd = 0; this.lieT = 2.5; this.look = []; this.near = false; }
  /** 看得见、醒着的保安里最近的一个 */
  _spy(r, test) { const S = this.S; let b = null, bd = r; for (const g of S.guards.list) { if (g.kind === 'dog' || DEAF.has(g.state) || g.stun > 0 || g.pin > 0 || (test && !test(g))) continue; const d = Math.hypot(g.x - this.x, g.z - this.z); if (d < bd && S.grid.los(this.x, this.z, g.x, g.z, 0.05, { h: 1.4 })) { bd = d; b = g; } } return b; }
  tick(dt, held) {
    const S = this.S; this.cd -= dt; this.hush -= dt; this.hushCd -= dt; this._stare(dt); this.near = false; if (!held) { this.chip?.set(''); return; }
    this.chip?.set(this.hush > 0 ? L(`嘘 ${Math.ceil(this.hush)}`, `Shh ${Math.ceil(this.hush)}`) : ''); if (this.hat) this.body.rotation.y = Math.sin(S.t * 2.1) * 0.35;
    if (S.alarm) return this._lie(dt); const g = this._spy(this.D.see + 2); this.near = !!g; if (!g || this.hush > 0 || this.cd > 0 || Math.hypot(g.x - this.x, g.z - this.z) > this.D.see) return;
    this.cd = this.D.cd; this.squash = 1; S.audio.play('rl_thief'); this.sayT = 0; this.say(this.D.sec, L('有贼！', 'Thief!')); for (const q of S.guards.list) if (q.state === 'patrol' && Math.hypot(q.x - this.x, q.z - this.z) < this.D.see) this.look.push({ g: q, t: LOOK });
  }
  /** 听见喊声的巡逻站住、扭头往这边看。看得见你的话照样会认出来 */
  _stare(dt) { const p = this.S.player.pos; for (let i = this.look.length - 1; i >= 0; i--) { const q = this.look[i], g = q.g; if ((q.t -= dt) <= 0 || g.state !== 'patrol') { this.look.splice(i, 1); continue; } g.wait = Math.max(g.wait || 0, q.t); g.yaw = dampAngle(g.yaw, Math.atan2(p.x - g.x, p.z - g.z), 7, dt); } }
  /** 铃响以后：把离得最近的那个追兵支到反方向去 */
  _lie(dt) {
    if ((this.lieT -= dt) > 0) return; const S = this.S, D = this.D; if (this.hush > 0) return; const g = this._spy(D.lieR, (q) => !q.post && !q.knock && !q.lure && q.state === 'chase'); if (!g) { this.lieT = 0.4; return; } // 身边没人追，先憋着
    this.lieT = D.lie; const dx = g.x - this.x, dz = g.z - this.z, l = Math.hypot(dx, dz) || 1; S.guards.attract(g, g.x + (dx / l) * AWAY, g.z + (dz / l) * AWAY, D.lieSec); this.squash = 1; S.audio.play('rl_thatway'); S.ui.floatAt(this._over(), S.camera, L('往那边跑了！', 'That way!'), 'gold', 1.4); S.ui.floatAt({ x: g.x, y: 2.5, z: g.z }, S.camera, L('？', '?'), 'info', 1.7); S.bus.emit('relic:temper', { id: this.rid, saved: true });
  }
  tapText(t) { if (this.hushCd > 0 || this.S.alarm) return false; t.verb = L('嘘——别出声', 'Shh! Keep it down'); t.touch = L('嘘', 'Shh'); t.sub = L(`安静 ${this.D.hush} 秒`, `Quiet for ${this.D.hush}s`); t.quiet = !(this.near && this.hush < 1); return true; }
  tap() { if (this.hushCd > 0) return false; const S = this.S; this.hush = this.D.hush; this.hushCd = this.D.hushCd; S.player.act('grab', 0.25); S.audio.play('rl_shh'); S.floatP(L('嘘——', 'Shh.'), 'info', 1.1); return true; }
}
