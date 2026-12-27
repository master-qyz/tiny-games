// 倒计时：一台机械翻牌钟。每个数字是一张牌，变化时上半页翻下来；最后 10 秒换成"秒 + 十分位"。
import { h } from '../core/util.js';

const STILL = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const DOWN = [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-90deg)' }], LAND = [{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(-14deg)', offset: 0.72 }, { transform: 'rotateX(0deg)' }];

/** 一张翻牌：静止的上半 u / 下半 l，加一对会动的翻页 fu / fl */
class Card {
  constructor(cls = '') { this.v = null; this.el = h('span.fc' + cls, (this.u = h('i.u')), (this.l = h('i.l')), (this.fu = h('i.u.fu')), (this.fl = h('i.l.fl'))); }
  set(v, flip = true) {
    if (this.v === v) return; const old = this.v ?? v; this.v = v;
    this.u.textContent = v; this.fl.textContent = v; this.l.textContent = old; this.fu.textContent = old;
    if (!flip || STILL || old === v) { this.l.textContent = v; return; }
    this.fu.animate(DOWN, { duration: 110, easing: 'cubic-bezier(.5, 0, 1, .6)' });
    this.fl.animate(LAND, { duration: 190, delay: 100, easing: 'ease-out', fill: 'backwards' });
  }
}

export class FlipClock {
  constructor() {
    this.m = new Card(); this.a = new Card(); this.b = new Card(); this.t = new Card('.tn');
    this.el = h('div.fcs.num', (this.sg = h('i.sg', '+')), this.m.el, h('i.co'), this.a.el, this.b.el, h('i.dp'), this.t.el);
  }
  /** t 秒；plus 警报后正着走，前面加一个 + 号 */
  set(t, plus = false) {
    const fine = !plus && t < 10; if (this.fine !== fine || this.plus !== plus) { this.fine = fine; this.plus = plus; this.el.className = 'fcs num' + (fine ? ' tenth' : '') + (plus ? ' plus' : ''); }
    if (fine) { const d = Math.min(99, Math.max(0, Math.round(t * 10))); this.b.set(String((d / 10) | 0)); this.t.set(String(d % 10), false); return; }
    const s = Math.max(0, plus ? Math.floor(t) : Math.ceil(t)); this.m.set(String(Math.min(99, (s / 60) | 0))); this.a.set(String(((s % 60) / 10) | 0)); this.b.set(String(s % 10));
  }
}
