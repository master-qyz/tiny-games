// 车顶飘字：左边一列掉钱和坏消息，右边一列好消息。每列从下往上排，新的在最下面、旧的往上顶，谁也不压谁。
//   同一件事又来：不另起一行，数字往上加（半秒里掉 $16 再掉 $55 → -$71；又糊住 1 辆 五回 → 又糊住 5 辆）。
// 数字和次序在这里，样子在 escape.css 的 .eh-pop。
import { clamp, h } from '../core/util.js';
import { FLOAT as K } from '../data/tune.js';

const ONE = /^([^\d$]*)(\d{1,2})([^\d$]*)$/; // 一句话里只有一个小数目、不带钱的，可以直接加起来

export class Floats {
  /** put(列, el)：把一行放进哪一列；测试里换成空的 */
  constructor(g, root = null) { this.g = g; this.t = 0; this.rows = [[], []]; this.x = [0, 0]; this.col = [0, 1].map((i) => { const el = h('div.eh-pop.' + (i ? 'r' : 'l'), { 'aria-hidden': 'true' }); root?.append(el); return el; }); }
  /**
   * 冒一句。kind 同 ui.float：bad 在左，其余在右
   * @param o { key 同一件事的记号, n 这次多少, fmt(总数, 最近一次的字) 合起来怎么写, join 隔几秒以内才合（不给 = 上一行还亮着） }；不给 key 的自己认：同一句、或者只差一个小数目的算同一件
   */
  say(text, kind = 'good', size = 1, o = null) {
    const i = kind === 'bad' ? 0 : 1, R = this.rows[i], m = o ? null : ONE.exec(text), key = o?.key ?? (m ? m[1] + '#' + m[3] : text), n = o ? o.n : m ? +m[2] : 0;
    const old = R.find((r) => r.key === key && this.t - r.t < (o?.join ?? K.life));
    if (old) { old.n = text.includes('×') ? n : old.n + n; /* ×3 本来就是数到第几，直接换成新的 */ old.t = this.t; old.k = Math.max(old.k, size); old.text = o ? o.fmt(old.n, text) : m ? m[1] + old.n + m[3] : text; this._draw(old, true); return old; }
    while (R.length >= K.rows - (this.g.engine.h < 480 ? 1 : 0)) this._drop(R, 0); // 矮横屏少一行，别顶到路牌
    const r = { key, n, text, kind, k: size, t: this.t, el: h('div.eh-fl.' + kind) }; if (!R.length) this._place(i); R.push(r); this.col[i].append(r.el); this._draw(r, false); return r;
  }
  _draw(r, again) {
    r.el.textContent = r.text; r.el.style.setProperty('--s', Math.min(1.3, r.k)); this._nudge(r);
    r.el.animate?.(again ? [{ scale: 1.3 }, { scale: 1 }] : r.kind === 'bad' ? [{ scale: 1.7, opacity: 0 }, { scale: 1, opacity: 1 }] : [{ scale: 0.4, opacity: 0 }, { scale: 1.22, opacity: 1, offset: 0.55 }, { scale: 1 }], { duration: again ? 160 : 200, easing: 'ease-out' });
  }
  /** 长句子往屏幕里挪，别切掉半截 */
  _nudge(r) { const x = this.x[r.kind === 'bad' ? 0 : 1], W = this.g.engine.w, w = (r.el.offsetWidth || 0) / 2 + 10; r.el.style.translate = Math.round(clamp(x, Math.min(w, W / 2), Math.max(W - w, W / 2)) - x) + 'px 0'; }
  _drop(R, i) { R[i].el.remove(); R.splice(i, 1); }
  /** 这一列空了再冒的时候才挪位置：字冒出来以后就停在那儿，好读 */
  _place(i) {
    if (this.g.over) { const { w, h: H } = this.g.engine; this.col[i].style.left = (this.x[i] = Math.round(w / 2)) + 'px'; this.col[i].style.bottom = Math.round(H * 0.25 - (i ? 0 : 38)) + 'px'; this.w = w; for (const r of this.rows[i]) this._nudge(r); return; } // 结局的大横幅占着上半边：飘字挪到它底下正中
    const g = this.g, p = g.vanAt(), W = g.engine.w, wide = W > 700, el = this.col[i], low = g.engine.h < 480;
    el.style.left = (this.x[i] = Math.round(clamp(p.x + (i ? 1 : -1) * (low ? 190 : wide ? 165 : 84), 62, W - 62))) + 'px'; el.style.bottom = Math.round(Math.max(60, g.engine.h - p.y - (low ? 6 : 30))) + 'px'; this.w = W; for (const r of this.rows[i]) this._nudge(r);
  }
  /** 结局定了：还亮着的几句重新摆一次 */
  settle() { for (const i of [0, 1]) if (this.rows[i].length) this._place(i); }
  update(dt) { this.t += dt; if (this.w && this.w !== this.g.engine.w) this.settle(); /* 手机转了个方向 */ for (const R of this.rows) for (let i = R.length - 1; i >= 0; i--) { const a = this.t - R[i].t; if (a > K.life) this._drop(R, i); else if (a > K.life - 0.25 && !R[i].out) { R[i].out = true; R[i].el.classList.add('out'); } else if (a < 0.1 && R[i].out) { R[i].out = false; R[i].el.classList.remove('out'); } } }
}
