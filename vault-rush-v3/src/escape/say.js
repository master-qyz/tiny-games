// 路上的提示只有一个位置：黄路牌、红飘带、开场那行小字轮着用，同一时间只亮一块，看得过来。
//   谁先撞上谁先说（due = 第几秒碰面）；一块至少亮满 CUE.gap 秒才换下一块；红飘带亮着的时候黄牌等着。
//   排到的时候已经来不及看的就不说了：路上那件东西本来也看得见，凑一句晚了的更乱。
// 只管次序，不碰画面：画在 hud.js 的 sign / hush。临时来的事（beats.js、squad.js）先问一声 clear，说不上话就晚一点来。
import { CUE as K } from '../data/tune.js';

export class Say {
  constructor(g) { this.g = g; this.q = []; this.cur = null; this.at = -9; this.big = false; this.log = []; }
  /** 现在来一句，能不能马上亮 */
  get clear() { return !this.q.length && this.g.t - this.at >= (this.big ? K.ribbon : K.gap); }
  /** 有东西亮着或者排着：教学提示先让位 */
  get busy() { return !!this.cur || this.q.length > 0; }

  /** 黄路牌。dir 往哪边打方向，eta 几秒后碰面 */
  sign(text, dir = 'up', secs = K.secs, eta = K.eta) { this._put({ kind: 'sign', text, sub: '', dir, secs, due: this.g.t + eta }); }
  /** 红飘带：大场面。要指方向就给 dir，别再另外立一块黄牌 */
  ribbon(text, sub = '', { dir = null, secs = 2.2, eta = 3.3 } = {}) { this._put({ kind: 'ribbon', text, sub, dir, secs, due: this.g.t + eta }); }
  /** 一行小字：不急的事（风声几级、头一回见到的好东西）。pic 前头的小图标，不给就是警灯 */
  note(text, secs = 2.4, pic = '') { this._put({ kind: 'note', text, sub: '', dir: null, pic, secs, due: this.g.t + 60 }); }
  /** 全收掉：终局开始、结局已定 */
  end() { this.q.length = 0; if (this.cur) { this.cur = null; this.g.hud.hush(); } }

  _put(n) {
    const c = this.cur, t = this.g.t, same = (x) => x.text === n.text && x.dir === n.dir;
    if (c && same(c)) { c.secs = Math.max(c.secs, Math.min(t - c.at + 1, n.secs + 1)); c.due = Math.max(c.due, n.due); return; } // 正亮着同一句：多亮一会儿，不重新蹦一次
    const w = this.q.find(same); if (w) { w.due = Math.min(w.due, n.due); return; }
    this.q.push(n); this.update();
  }
  /** 每步叫一次：该收的收，该换的换 */
  update() {
    const t = this.g.t, H = this.g.hud; let c = this.cur;
    if (c && t - c.at >= c.secs) { this.cur = c = null; H.hush(); }
    if (!this.q.length) return;
    this.q = this.q.filter((x) => x.due - t > (x.kind === 'sign' ? K.late : 0)); if (!this.q.length || t - this.at < (this.big ? K.ribbon : K.gap)) return;
    let b = null; for (const x of this.q) if (!b || (x.kind === 'ribbon') > (b.kind === 'ribbon') || (x.kind === 'ribbon') === (b.kind === 'ribbon') && x.due < b.due) b = x;
    if (c && c.due > t && b.kind !== 'ribbon' && b.due - t > K.soon) return; // 眼前这件还没过去，下一件也不急：等这块自己收
    this.q.splice(this.q.indexOf(b), 1); this.cur = b; b.at = this.at = t; this.big = b.kind === 'ribbon'; this.log.push([+t.toFixed(2), b.kind, b.text, b.dir, +(b.due - t).toFixed(2)]);
    if (b.kind === 'sign') { this.g.audio?.play('tick', { vol: 0.7, rate: 1.2 }); b.secs = Math.max(K.gap + 0.1, Math.min(b.secs, b.due - t + 0.4)); } // 过去了的牌子不留着
    H.sign(b);
  }
}
