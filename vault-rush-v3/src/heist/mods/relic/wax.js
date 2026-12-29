// 蜡像（地下画廊）：抱着走，比人还高，摄像头和巡逻老远就看见。可是有人扑你，他先一把抱住的是它：“抓到了！”
// 抱三秒才觉出不对。蜡像掉在他脚边，记得捡。立在地上也管用：追兵路过都要抱它一次，巡逻的会停下来瞪它。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { clamp, dampAngle, wrapAngle, damp } from '../../../core/util.js';
import { relicPart, PART_AT, SHAPE_B } from '../../../art/relicsB.js';
import { Relic } from './base.js';
import { packed } from './pack.js';

const _p = new THREE.Vector3(), HUG = { action: 'grab', lean: 0.42 }, CLOSE = 1.15, LURE = 5, SIGHT = 7, HOLD_Y = -0.62, TIP = 1.2; // 抱起来几秒以后教那一句； 多近就抱上；引过来最多走几秒；巡逻多远看得见它；抱着时脚离地一点点
const DEAF = new Set(['gone', 'sleep', 'nap', 'enter', 'stun', 'pin']);

export default class Wax extends Relic {
  constructor(S) { super(S); this.shape = SHAPE_B.wax; this.sound = ['rl_ahem', 3.6]; this.hugs = []; this.fooled = new WeakSet(); this.seenBy = new WeakSet(); this.look = []; this.n = 0; this.hatV = 0; this.hatY = 0; this.shakeT = 0; }
  dress() { this.mesh.geometry = relicPart('wax', 'body'); const at = PART_AT.wax; this.head = this.part(relicPart('wax', 'head')); this.head.position.set(...at.head); this.hat = this.part(relicPart('wax', 'hat')); this.hat.position.set(...at.hat); }
  hud() { super.hud(); this.pack = packed(this.S, this.body); }
  worn(on) {
    this.body.position.y = on ? HOLD_Y : 0; const S = this.S; if (!on) { this.seenBy = new WeakSet(); return; } for (const g of S.guards.list) if (g.lure?.who === this) g.lure = null; // 换了地方立着，巡逻的又会再瞪一次
    if (!S.state.d.seen['rl.wax']) this.tipT = TIP;
  }
  /** 举着这么高一个人，摄像头和巡逻都看得更远。珠宝行没有巡逻，那两台摄像头就是它的坏处 */
  vision(r, who) { return this.held && !this.calm && r > 0 && (who?.way || who === 'cam' || who?.kind === 'cam') ? r + this.D.tall : undefined; }
  /** 站在地上、而且是你搬来的：原来摆着的那会儿它就是个摆设 */
  get up() { const l = this.L; return this.state === 'down' && !!l?.rest && !l.gone; }
  tick(dt, held) {
    const S = this.S; if (held && this.tipT > 0 && (this.tipT -= dt) <= 0) { S.state.d.seen['rl.wax'] = S.run.no || 1; S.ui.toast(L('保安先抱住它，可摄像头看得更远', 'Guards grab it, not you. But cameras see it sooner'), 'info', 3200); /* 一整句话，飘字一秒就没了，读不完 */ }
    this.chip?.set(this.n ? L(`上当 ${this.n}`, `Fooled ${this.n}`) : ''); this._stare(dt); this._hold(dt); this._nod(dt, held); if (this.up) this._bait();
  }
  /** 追兵路过八米内都要来抱一次；巡逻的看见了站住瞪它 */
  _bait() {
    const S = this.S, D = this.D; for (const g of S.guards.list) {
      if (DEAF.has(g.state) || g.kind === 'dog' || g.stun > 0 || g.pin > 0) continue; const d = Math.hypot(g.x - this.x, g.z - this.z);
      if (g.state === 'patrol') { if (d < SIGHT && !this.seenBy.has(g) && !g.lure && (d < 1.4 || Math.abs(wrapAngle(Math.atan2(this.x - g.x, this.z - g.z) - g.yaw)) < 0.7) && S.grid.los(g.x, g.z, this.x, this.z, 0.05, { h: 1.4 })) { this.seenBy.add(g); this.look.push({ g, t: D.stare }); S.audio.play('rl_huh'); S.ui.floatAt(_p.set(g.x, 2.4, g.z), S.camera, L('这位是……？', 'Who are you?'), 'info', 1.3); } continue; }
      if (g.post || g.knock || this.fooled.has(g)) continue; if (g.lure?.who === this) { if (d < CLOSE) this._hug(g); continue; } if (g.lure || g.state !== 'chase') continue;
      if (d < D.lureR) S.guards.lure({ who: this, sec: LURE, r: D.lureR, x: this.x, z: this.z, filter: (q) => q === g });
    }
  }
  /** 巡逻站住，脸朝着它，三秒 */
  _stare(dt) { for (let i = this.look.length - 1; i >= 0; i--) { const q = this.look[i], g = q.g; if ((q.t -= dt) <= 0 || g.state !== 'patrol') { this.look.splice(i, 1); continue; } g.wait = Math.max(g.wait || 0, q.t); g.yaw = dampAngle(g.yaw, Math.atan2(this.x - g.x, this.z - g.z), 7, dt); } }
  /** 一把抱住 */
  _hug(g, saved = false) {
    const S = this.S, D = this.D; g.lure = null; if (!S.guards.pin(g, D.hug, { pose: HUG, relic: this.rid })) return false; this.fooled.add(g); g.yaw = Math.atan2(this.x - g.x, this.z - g.z); this.hugs.push({ g, t: D.hug }); this.n++; this.squash = 1; this.hatV = 3.2; this.shakeT = 0.5;
    S.audio.play('rl_gotcha'); S.engine.shake(saved ? 0.45 : 0.25); if (saved) S.hitStop(0.1); S.fx.emit('star', _p.set(this.x, 1.9, this.z), 12, { speed: 2.6, up: 2.6 }); S.ui.floatAt(_p.set(g.x, 2.55, g.z), S.camera, L('抓到了！', 'Got you!'), 'gold', saved ? 1.8 : 1.5); this.chip?.kick('pop');
    S.bus.emit('relic:temper', { id: this.rid, saved, hug: this.n }); return true;
  }
  /** 抱到点，觉出不对 */
  _hold(dt) { const S = this.S; for (let i = this.hugs.length - 1; i >= 0; i--) { const h = this.hugs[i]; if ((h.t -= dt) > 0.12 && h.g.state === 'pin') continue; this.hugs.splice(i, 1); if (h.g.state !== 'pin') continue; S.audio.play('rl_huh'); S.ui.floatAt(_p.set(h.g.x, 2.5, h.g.z), S.camera, L('……嗯？', '...Huh?'), 'info', 1.3); } }
  /** 头跟着你转，礼帽一颠一颠 */
  _nod(dt, held) {
    const S = this.S, P = S.player.pos, yaw = this.box.rotation.y, a = held ? Math.sin(S.t * 6) * 0.12 * Math.min(1, S.player.speed / 3) : clamp(wrapAngle(Math.atan2(P.x - this.x, P.z - this.z) - yaw), -1.2, 1.2);
    this.shakeT = Math.max(0, this.shakeT - dt); this.head.rotation.y = damp(this.head.rotation.y, a, held ? 12 : 4, dt); this.head.rotation.z = Math.sin(S.t * 38) * 0.12 * this.shakeT; this.hatV -= 14 * dt; this.hatY = Math.max(0, this.hatY + this.hatV * dt); if (!this.hatY) this.hatV = held && S.player.running && S.player.speed > 2 ? 0.9 : 0;
    const q = PART_AT.wax.hat; this.hat.position.y = q[1] + this.hatY; this.hat.rotation.set(0, this.head.rotation.y, this.hatY * 0.7);
  }
  /** 扑你的那个抱走了它：蜡像立在他脚边，你空着手，得回来捡 */
  hit(g) {
    const S = this.S, P = S.player, p = P.pos, dx = p.x - g.x, dz = Math.max(p.z - g.z, 0.15), w = Math.abs(dx) < 0.45 ? (dx < 0 ? -0.45 : 0.45) : dx, l = Math.hypot(w, dz); // 镜头在南边：立在他北边就被他自己挡住了，一律摆到侧面或者南面，抱着的样子才看得见
    let k = 0.55, s = 1; const free = (q) => S.grid.los(g.x, g.z, g.x + (w / l) * k * q, g.z + (dz / l) * k, 0.2); while (k > 0 && !free((s = 1)) && !free((s = -1))) k -= 0.275;
    const x = g.x + (w / l) * k * s, z = g.z + (dz / l) * k; P.held = null; this.x = x; this.z = z; S.carry._drop(this.item, 'grab', x, 0, z, 0, 0, 0, { h: { type: 'relic', mesh: this.box }, rest: true, hold: 0.4, spin: 0, yaw: Math.atan2(g.x - x, g.z - z) }); this._dropped(); P.inv = Math.max(P.inv, 1.1); return this._hug(g, true) || true;
  }
  /** 上了车顶：帽子戴正，别再东张西望 */
  settle() { this.head.rotation.set(0, 0, 0); this.hat.position.set(...PART_AT.wax.hat); this.hat.rotation.set(0, 0, 0); this.hugs.length = 0; for (const g of this.S.guards.list) if (g.lure?.who === this) g.lure = null; }
  dispose() { this.pack?.dispose(); super.dispose(); }
}
