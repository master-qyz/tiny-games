// 警车、临时路况和第一趟教学都看这一刻能不能出场。原来的排队时钟照走，另给屏幕留出读字时间。
// due = 第几秒碰面。已经来不及看的就撤掉，不把上一处路口的箭头带到下一处。
import { CUE as K } from '../data/tune.js';
import { L } from '../i18n.js';

const turn = (x) => x.dir === 'left' || x.dir === 'right';
const priority = (x) => x.focus ? 4 : (turn(x) ? 2 : 0) + (x.kind === 'ribbon' ? 1 : x.kind === 'note' ? -1 : 0);
const caption = (x) => !x.n ? x.text : x.text === L('路口横穿', 'Cross traffic') ? L(`连着${x.n}个路口`, `${x.n} crossings ahead`) : L(`${x.text} ×${x.n}`, `${x.text} ×${x.n}`);

class Queue {
  constructor(g, screen) { this.g = g; this.screen = screen; this.q = []; this.cur = null; this.at = -Infinity; this.big = false; this.log = []; this.left = K.burst; this.last = g.t; }
  get gap() { const k = this.screen ? K : K.flow; return this.big ? k.ribbon : k.gap; }
  get clear() { return !this.q.length && this.g.t - this.at >= this.gap; }
  get busy() { return !!this.cur || this.q.length > 0; }
  end() { this.q.length = 0; if (this.cur && this.screen) this.g.hud.hush(); this.cur = null; }

  put(n) {
    const c = this.cur, t = this.g.t, same = (x) => x.text === n.text && x.dir === n.dir, w = c && same(c) ? c : this.q.find(same);
    if (w) {
      if (this.screen && n.kind === 'sign' && Math.abs(n.due - w.due) < K.join) {
        w.n = (w.n || 1) + 1;
        if (w === c) { this.g.hud.repeat?.(caption(w)); this.log.at(-1)[2] = caption(w); }
      }
      if (w === c) { c.secs = Math.max(c.secs, Math.min(t - c.at + 1, n.secs + 1)); c.due = Math.max(c.due, n.due); }
      else w.due = Math.min(w.due, n.due);
      return;
    }
    this.q.push(n); if (!this.screen) this.update();
  }
  update() {
    const t = this.g.t, screen = this.screen, late = screen ? K.late : K.flow.late; let c = this.cur;
    if (c && t - c.at >= c.secs) { this.cur = c = null; if (screen) this.g.hud.hush(); }
    if (!this.q.length) return;
    this.q = this.q.filter((x) => x.due - t > (x.kind === 'sign' ? late : 0)); if (!this.q.length || t - this.at < this.gap) return;
    let b = null, best = -Infinity;
    for (const x of this.q) {
      const p = screen ? priority(x) : +(x.kind === 'ribbon');
      if (p > best || p === best && x.due < b.due) { best = p; b = x; }
    }
    if (c && c.due > t && !(screen && b.focus) && b.kind !== 'ribbon' && b.due - t > K.soon) return;
    if (screen) {
      // 平时攒几个名额给连环险情，最后一个留给终点。路况挤在一起时，方向比夸奖和风声要紧。
      this.left = Math.min(K.burst, this.left + (t - this.last) / K.refill); this.last = t;
      // 给已经预约的横街与本趟大场面留位。它们可以先用下一次补给，仍然要隔够两秒，也算进每分钟上限。
      const finish = this.g.fin?.on && b.kind === 'ribbon', g = this.g;
      let cap = K.minute - (finish ? 0 : 1);
      if (!finish && !b.focus) {
        if (g.big?.id && !g.big.told) cap--;
        // 合流已经报过警车了。后面还有横街时，留一个位置给临时横穿车。
        if (g.ways?.warned && g.R?.cross && g.traffic?.order?.length) cap--;
        if (g.traffic) for (const z of g.traffic.zones) if (!z.told) cap--;
      }
      if (this.log.length >= cap && t - this.log.at(-cap)[0] < 60 || !finish && !b.focus && this.left < (best < 1 ? 2 : 1)) return;
      this.left--;
    }
    this.q.splice(this.q.indexOf(b), 1); this.cur = b; b.at = this.at = t; this.big = b.kind === 'ribbon';
    if (b.kind === 'sign') b.secs = Math.max(K.flow.gap + .1, Math.min(b.secs, b.due - t + .4));
    if (!screen) return;
    const text = caption(b); this.log.push([+t.toFixed(2), b.kind, text, b.dir, +(b.due - t).toFixed(2)]);
    if (b.kind === 'sign') this.g.audio?.play('tick', { vol: .7, rate: 1.2 });
    this.g.hud.sign({ ...b, text });
  }
}

export class Say {
  constructor(g) { this.g = g; this.flow = new Queue(g, false); this.screen = new Queue(g, true); this.log = this.screen.log; }
  get clear() { return this.flow.clear; }
  get busy() { return this.flow.busy; }
  get cur() { return this.flow.cur; }
  sign(text, dir = 'up', secs = K.secs, eta = K.eta, focus = false) { this._put({ kind: 'sign', focus, text, sub: '', dir, secs, due: this.g.t + eta }); }
  ribbon(text, sub = '', { dir = null, secs = 2.2, eta = 3.3, focus = false } = {}) { this._put({ kind: 'ribbon', focus, text, sub, dir, secs, due: this.g.t + eta }); }
  note(text, secs = 2.4, pic = '') { this._put({ kind: 'note', text, sub: '', dir: null, pic, secs, due: this.g.t + 60 }); }
  end() { this.flow.end(); this.screen.end(); }
  _put(n) {
    this.flow.put({ ...n }); if (n.kind === 'note') n.due = this.g.t + K.note;
    this.screen.put(n);
    // 这帧还可能有更急的方向提示。普通预警留到帧尾一起挑，急到眼前的直接报。
    if (n.kind === 'ribbon' || n.due - this.g.t < K.soon) this.screen.update();
  }
  update() { this.flow.update(); this.screen.update(); }
}
