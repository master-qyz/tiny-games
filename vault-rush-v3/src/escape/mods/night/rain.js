// 突发「下雨」：整段路换成雨天，地滑；警车每次侧冲有两成半自己打滑，滑了以后撞毁也算你的特技。
import { L } from '../../../i18n.js';
import { ROAD } from '../../../data/tune.js';
import { EVENTS } from '../../../data/deals.js';

const K = ROAD.rain, SEC = 1.6, CREDIT = 4;

export default class Rain {
  static order = 700;
  constructor(E) { this.E = E; E.route = { ...E.route, time: 'rain' }; /* 赶在调天色之前改；抄一份，别动到公用的路线表 */ E.mult.set('grip', 'rain', K.grip); this.mode = new Map(); this.slid = new Map(); this.n = { slips: 0, wrecks: 0 }; }
  start() { const E = this.E; E.warn(L(...EVENTS.rain.go), 'up', 2.4); }
  /** 警车刚切进“侧冲”那一刻掷一次 */
  police(p) {
    const was = this.mode.get(p); this.mode.set(p, p.mode); if (p.mode !== 'ram' || was === 'ram') return false; const E = this.E; if (!E.rng.chance(K.slipP)) return false;
    p.slip = SEC; p.cash = false; p.mode = 'tail'; p.t = 0; p.hold = 0; this.mode.set(p, 'tail'); this.slid.set(p, E.t); this.n.slips++; E.audio.play('policespin', { vol: 0.7 }); E.fx.emit('smoke', p.s, p.x, 0.3, 6, { drag: 0.6, size: 0.6 }); E.stunt(L('警车自己滑倒了', 'Cop lost it in the rain'), 1, p.x); return true;
  }
  /** 打着滑撞毁的，没人认领就算你的 */
  wreck(p, why) { const at = this.slid.get(p); this.mode.delete(p); this.slid.delete(p); if (at === undefined || this.E.t - at > CREDIT || why) return; this.n.wrecks++; this.E.stunt(L('滑倒撞毁', 'Slipped and wrecked'), 2, p.x); }
}
