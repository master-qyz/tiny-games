// 手艺「滑铲」：跑着按动作键，面前两步半以内的钞票架、钱箱、小车，滑过去一把搂走十捆（不够就搂光，背包剩几格搂几捆）。
// 代价：起身的半秒动不了，这时候被扑中是真抓。手里有东西、穿着不能跑的鞋、跑累了都不行；按着不松手，起身以后接着扫。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { keyText } from '../../../core/keys.js';
import { SKILL } from '../../../data/tune.js';
import { clamp, wrapAngle } from '../../../core/util.js';
import { lesson, today } from './learn.js';

const K = SKILL.slide, _q = new THREE.Vector3(), CONE = 0.75, STOP = 0.95, LEAN = -0.95, GRAB = 0.12; // 面前多大一片算“面前”；停在架子跟前多远；往后仰多少；一把搂完花几秒
const smooth = (k) => k * k * (3 - 2 * k);

export default class Slide {
  constructor(S) { this.S = S; this.on = null; this.n = { slides: 0, got: 0 }; this.hintT = 0; this.told = 0; this.can = null; }
  start() { lesson(this.S, 'slide'); }

  // ---------------------------------------------------------------- 滑哪个
  /** 眼下滑得过去的那个架子 | null。t = 正要按的目标：正经能用的别的东西归它自己 */
  find(t = this.S.interact.cur) {
    const S = this.S, P = S.player; if (t && !t.dim && !t.sh?.src) return null; if (t?.sh && t.sh.type !== 'cash') return null;
    if (this.on || S.phase !== 'play' || !P.running || P.speed < K.v || P.held || P.busy || P.grab || !P.room('cash')) return null;
    let best = null, bs = 1e9;
    for (const sh of S.level.shelves) {
      if (sh.type !== 'cash' || sh.n < 1) continue; const c = Math.cos(sh.yaw), s = Math.sin(sh.yaw), dx = P.pos.x - sh.x, dz = P.pos.z - sh.z; if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
      const u = clamp(dx * c - dz * s, -(sh.half ?? 0.8), sh.half ?? 0.8), x = sh.x + u * c, z = sh.z - u * s, d = Math.hypot(x - P.pos.x, z - P.pos.z), a = Math.abs(wrapAngle(Math.atan2(x - P.pos.x, z - P.pos.z) - P.yaw));
      if (d > K.r || (d > 0.6 && a > CONE) || d + a > bs) continue; const go = Math.max(0, d - STOP), k = go / (d || 1), ex = P.pos.x + (x - P.pos.x) * k, ez = P.pos.z + (z - P.pos.z) * k;
      if (go > 0.05 && !S.grid.los(P.pos.x, P.pos.z, ex, ez, 0.3)) continue; bs = d + a; best = { sh, x, z, ex, ez };
    }
    return best;
  }
  press(t) { const q = this.find(t); if (!q) return false; this._go(q); return true; }
  label(k) { return k === 'action' && this.can ? { text: L('滑铲', 'Power Slide'), ic: 'bag' } : null; }

  // ---------------------------------------------------------------- 滑
  _go(q) {
    const S = this.S, P = S.player; this.on = { ...q, t: 0, sx: P.pos.x, sz: P.pos.z, left: K.n, got: 0 }; this.can = null; this.n.slides++;
    P.busy = { lock: true, stay: true, yaw: Math.atan2(q.x - P.pos.x, q.z - P.pos.z), action: 'grab', cancel: () => this._off() }; P.vx = P.vz = 0; P.ch.root.rotation.order = 'YXZ';
    S.audio.play('slidescoop'); S.puff(P.pos, 4); S.carry.combo = Math.max(S.carry.combo, 1);
  }
  _off() { const r = this.S.player.ch.root; this.on = null; r.rotation.x = 0; r.position.y = 0; }
  _slide(dt) {
    const S = this.S, P = S.player, o = this.on, C = S.carry; o.t += dt; const k = Math.min(1, o.t / K.t), e = 1 - (1 - k) * (1 - k), up = clamp((o.t - K.t) / K.up, 0, 1);
    _q.set(o.sx + (o.ex - o.sx) * e, 0, o.sz + (o.ez - o.sz) * e); if (k < 1) { S.grid.resolve(_q, P.r); P.pos.x = _q.x; P.pos.z = _q.z; if (e < 0.85) S.puff(P.pos, 1); }
    const r = P.ch.root, tilt = Math.min(1, o.t / 0.12) * (1 - smooth(up)); r.rotation.x = LEAN * tilt; r.position.y = 0.16 * tilt; // 往后一躺，脚在前头；起身那半秒慢慢直起来
    if (k > 0.55 && o.left > 0) { // 一把搂：十捆在一眨眼里连着飞进背包
      const n = Math.min(o.left, Math.ceil((K.n * dt) / GRAB)), had = o.sh.n; C.acc = n; C._scoop(o.sh, 0); C.acc = 0; const g = had - o.sh.n; o.got += g; o.left -= n; if (g < n) o.left = 0;
      if (!o.left) { this.n.got += o.got; C._flushGain(); S.floatP(L(`一把 ${o.got} 捆`, `${o.got} in one scoop`), 'gold', 0.95 + o.got * 0.03); S.engine.shake(0.12); }
    }
    if (up >= 1) { P.busy = null; this._off(); }
  }
  update(dt) {
    const S = this.S; if (this.on) { if (S.player.busy?.lock) this._slide(dt); else this._off(); return; }
    this.can = this.find(); this.hintT = Math.max(0, this.hintT - dt); // 刚学会那晚，头几次跑到跟前提一句该按哪个键
    if (this.can && today(S, 'slide') && this.told < 3 && !this.n.slides && !this.hintT) { this.told++; this.hintT = 5; S.floatP(L(`${keyText('action')} 滑铲`, `${keyText('action')}: slide`), 'info', 0.95); }
  }
  dispose() { if (this.on) this._off(); }
}
