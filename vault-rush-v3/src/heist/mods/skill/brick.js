// 手艺「飞砖」：抱着金塔按住抛键，抽塔顶一根平着飞出去，砸中晕三秒。面前八米内有保安就自动对准他。
// 代价：塔矮一根，抽的那一下塔还会晃；没砸中的落在地上，捡得回来。飞进车厢照装，不算投篮。戴着大手套时整捆扔归手套（它的次序在前）。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { SKILL } from '../../../data/tune.js';
import { wrapAngle, money } from '../../../core/util.js';
import { bounceOff } from '../kit/shot.js';
import { lesson } from './learn.js';

const K = SKILL.brick, R = 8, CONE = 0.55, OVER = 1.15, _v = new THREE.Vector3(); // 平飞几米；面前多大一片里自动对准；比这矮的柜台能从上面飞过去

export default class Brick {
  constructor(S) { this.S = S; this.air = new WeakSet(); this.mine = false; this.near = null; this.n = { thrown: 0, hit: 0, vanned: 0 }; }
  start() { lesson(this.S, 'brick'); }

  aim(h) {
    this.mine = false; if (h?.kind !== 'stack' || h.top || !h.bars.length) return null; this.mine = true;
    return { range: R, flat: true, take: () => { const q = this._top(h); if (!q) return null; this.air.add(q.it); this.n.thrown++; this.S.bus.emit('brick', { it: q.it }); return { it: q.it, h: q.h, r: 0.8, stun: K.stun, n: 1 }; } };
  }
  /** 抽塔顶那根；塔跟着一晃 */
  _top(h) {
    const S = this.S, P = S.player; if (P.held !== h || !h.bars.length) return null; const b = h.bars.pop(); S.items.tint(b.h, null); h.sq = 1; h.vx -= Math.sin(P.yaw) * 0.5; h.vz -= Math.cos(P.yaw) * 0.5;
    if (!h.bars.length && !h.pend) P.held = null; return b;
  }
  /** 面前站着能砸的人：对准他，按他跑的方向提前一点 */
  _mark(x, z, yaw) {
    const S = this.S; let best = null, bs = 1e9;
    for (const g of S.guards.list) {
      if (g.stun > 0 || g.pin > 0 || g.state === 'gone' || g.state === 'sleep' || g.state === 'nap') continue; const d = Math.hypot(g.x - x, g.z - z), a = Math.abs(wrapAngle(Math.atan2(g.x - x, g.z - z) - yaw)); if (d > R + 0.5 || d < 0.6 || a > CONE || d + a * 4 > bs) continue;
      if (S.grid.los(x, z, g.x, g.z, 0.15, { h: OVER })) { bs = d + a * 4; best = g; }
    }
    return best;
  }
  lock(x, z, yaw) { if (!this.mine || !this.S.carry.toss.on) return null; const g = this._mark(x, z, yaw); if (!g) return null; const T = Math.hypot(g.x - x, g.z - z) / K.v; return { x: g.x + (g.vx || 0) * T * 0.6, y: 1, z: g.z + (g.vz || 0) * T * 0.6 }; }
  flying(l) {
    if (!this.air.has(l.it)) return false; const S = this.S, q = S.van.enter(l);
    if (q) { // 进了车厢：照装，按平常的价
      const it = S.take.lock(l.it), r = S.van.load(it, { by: 'me', box: q.box, from: _v.set(l.x, l.y, l.z), h: l.h, dur: 0.16, arc: 0.1 }); if (!r) { bounceOff(S, l); return true; }
      S.items.remove(l, true); this.air.delete(l.it); this.n.vanned++; S.audio.play('unload'); S.audio.play('gold', { vol: 0.6 }); if (r.net > 0) S.ui.floatAt(_v.set(q.x, 2.4, q.rear), S.camera, `+${money(r.net)}`, 'good', 1); return true;
    }
    if (l.left > 0 && Math.hypot(l.vx, l.vz) > 2.2 && S.guards.hitBy(l, l.reach, l.stun)) { l.left = 0; l.vx *= -0.2; l.vz *= -0.2; l.vy = 2.4; this.n.hit++; S.audio.play('brickhit'); S.fx.emit('coin', _v.set(l.x, 1.2, l.z), 10, { speed: 3, up: 3 }); }
    return false;
  }
  landed(l) { this.air.delete(l.it); }
  update() { const S = this.S, h = S.player.held; if (this.mine && !S.carry.toss.on) this.mine = false; this.near = h?.kind === 'stack' && h.bars.length && !h.top ? this._mark(S.player.pos.x, S.player.pos.z, S.player.yaw) : null; }
  label(k) { return k === 'throw' && (this.near || this.mine) ? { text: L('飞砖', 'Brick Toss'), ic: 'stack' } : null; }
}
