// 路边飘字：左边一列掉钱和坏消息，右边一列好消息。每列从下往上排，新的在最下面、旧的往上顶，谁也不压谁。
//   同一件事又来：不另起一行，数字往上加（半秒里掉 $160 再掉 $550 → -$710；又糊住 1 辆 五回 → 又糊住 5 辆）。
// 数字和次序在这里，样子在 escape.css 的 .eh-pop。
import { clamp, h } from '../core/util.js';
import { boxOf } from '../core/screen.js';
import { TOOL_KEYS } from '../data/kit.js';
import { FLOAT as K } from '../data/tune.js';

const ONE = /^([^\d$]*)(\d{1,2})([^\d$]*)$/; // 一句话里只有一个小数目、不带钱的，可以直接加起来
const POP = 1.22, EDGE = 8, GAP = 3; // 刚蹦出来那下放大几倍；离屏幕边、离上一行至少几个像素

/** 拟声大字：蹦到最大（play.css 的 rise 放到 1.3 倍）也得整句留在 w 宽的屏幕里，装不下就写小点。返回 [字多大, 最大那一下半边多宽] */
export const shout = (say, size, w) => { const n = [...say].reduce((m, c) => m + (c > '\u2e7f' || c === '—' ? 1 : 0.46), 0) * 27 * 1.3, fit = Math.min(size, (w - 14) / n); return [fit, Math.min(w / 2, (n * fit) / 2 + 7)]; };

export class Floats {
  /** put(列, el)：把一行放进哪一列；测试里换成空的 */
  constructor(g, root = null) { this.g = g; this.t = 0; this.rows = [[], []]; this.x = [0, 0]; this.y = [0, 0]; this.down = 0; /* x y 两列站在哪（离左边、离底边）；down 左边那列往下让了多少 */ this.col = [0, 1].map((i) => { const el = h('div.eh-pop.' + (i ? 'r' : 'l'), { 'aria-hidden': 'true' }); root?.append(el); return el; });
    if (g.engine.coarse && globalThis.ResizeObserver) this.sizes = new ResizeObserver(entries => {
      for (const { target, contentRect: b } of entries) {
        const r = target.row; if (!r || !b.width) continue;
        r.w = b.width / 2; r.h = b.height; this._nudge(r);
      }
      this._part();
    });
  }
  dispose() { this.sizes?.disconnect(); }
  /**
   * 冒一句。kind 同 ui.float：bad 在左，其余在右
   * @param o { key 同一件事的记号, n 这次多少, fmt(总数, 最近一次的字) 合起来怎么写, join 隔几秒以内才合（不给 = 上一行还亮着） }；不给 key 的自己认：同一句、或者只差一个小数目的算同一件
   */
  say(text, kind = 'good', size = 1, o = null) {
    const i = kind === 'bad' ? 0 : 1, R = this.rows[i], m = o ? null : ONE.exec(text), key = o?.key ?? (m ? m[1] + '#' + m[3] : text), n = o ? o.n : m ? +m[2] : 0;
    const old = R.find((r) => r.key === key && this.t - r.t < (o?.join ?? r.life));
    if (old) { old.n = text.includes('×') ? n : old.n + n; /* ×3 本来就是数到第几，直接换成新的 */ old.t = this.t; old.k = Math.max(old.k, size); old.text = o ? o.fmt(old.n, text) : m ? m[1] + old.n + m[3] : text; this._draw(old, true); return old; }
    while (R.length >= K.rows - (this.g.engine.h < 480 ? 1 : 0)) this._drop(R, 0); // 矮横屏少一行，别顶到路牌
    const r = { key, n, text, kind, life: o?.life ?? K.life, k: size, t: this.t, el: h('div.eh-fl.' + kind) }; if (!R.length) this._place(i); R.push(r); this.col[i].append(r.el); if (this.sizes) { r.el.row = r; r.w = r.h = 0; this.sizes.observe(r.el); } this._draw(r, false); return r;
  }
  _draw(r, again) {
    r.el.textContent = r.text; r.el.style.setProperty('--s', Math.min(1.3, r.k)); this._nudge(r); this._part(); const p = r.pop;
    r.el.animate?.(again ? [{ scale: p }, { scale: 1 }] : r.kind === 'bad' ? [{ scale: 1 + (p - 1) * 3.2, opacity: 0 }, { scale: 1, opacity: 1 }] : [{ scale: 0.4, opacity: 0 }, { scale: p, opacity: 1, offset: 0.55 }, { scale: 1 }], { duration: again ? 160 : 200, easing: 'ease-out' });
  }
  /** 长句子往屏幕里挪，别切掉半截：按蹦到最大那一下的宽度算；长得放不下的就少蹦一点 */
  _nudge(r) { const x = this.x[r.kind === 'bad' ? 0 : 1], W = r.kind === 'bad' ? this.g.engine.w : this.wide || this.g.engine.w, w = this.sizes ? r.w : (r.w = (r.el.offsetWidth || 0) / 2), room = W / 2 - EDGE; if (!this.sizes) r.h = r.el.offsetHeight || 0; r.pop = clamp(room / (w || 1), 1, POP); const e = Math.min(W / 2, w * r.pop + EDGE); r.dx = Math.round(clamp(x, e, W - e) - x); r.el.style.translate = r.dx + 'px 0'; }
  /** 窄屏上右边的长句子会伸到左边来：碰上了，左边整列挪到右边那列底下去。挪下去就待着，等这一列空了再回来，免得字上下跳 */
  _part() {
    if (!this.rows[0].length || (!this.down && !this.rows[1].length)) return;
    const box = (i) => { let y = this.y[i]; return [...this.rows[i]].reverse().map((r) => { const h = r.h, c = this.x[i] + r.dx, b = { x0: c - r.w, x1: c + r.w, y0: y, y1: y + h }; y += h + GAP; return b; }); }, L = box(0), R = box(1); if (!L.length) return;
    if (this.down || L.some((a) => R.some((b) => a.x0 < b.x1 + EDGE && b.x0 < a.x1 + EDGE && a.y0 < b.y1 && b.y0 < a.y1))) this._sink(clamp(L.at(-1).y1 + GAP * 3 - this.y[1], 0, this.y[0] - EDGE)); // 多空两份：刚蹦出来放大那一下，字高也跟着长
  }
  _sink(n) { if (this.down === n) return; this.down = n; this.col[0].style.translate = `0 ${n}px`; }
  _drop(R, i) { this.sizes?.unobserve(R[i].el); R[i].el.remove(); R.splice(i, 1); }
  /** 这一列空了再冒的时候才挪位置：字冒出来以后就停在那儿，好读 */
  _place(i) {
    if (!i) this._sink(0); const bottom = (y) => { this.col[i].style.bottom = (this.y[i] = Math.round(y)) + 'px'; };
    this.wide = 0; if (this.g.over) { const { w, h: H } = this.g.engine; this.col[i].style.left = (this.x[i] = Math.round(w / 2)) + 'px'; bottom(H * 0.25); this.w = w; for (const r of this.rows[i]) this._nudge(r); return; } // 结局的大横幅占着上半边：飘字挪到它底下正中，掉钱的排在下面
    const { w: W, h: H } = this.g.engine, pad = Math.round(W / 12), I = this.g.input;
    if (I?.touch) for (const k of TOOL_KEYS) { const b = I.tb?.[k]; if (b && !b.classList.contains('off')) { const x = boxOf(b).left; if (x>W/2) this.wide = Math.min(this.wide||W,x); } } // 触屏上道具键亮着的时候，右边那列让到键的左边
    this.col[i].style.left = (this.x[i] = i ? (this.wide || W) - pad : pad) + 'px'; bottom(H * K.bottom); this.w = W; for (const r of this.rows[i]) this._nudge(r);
  }
  /** 结局定了：还亮着的几句重新摆一次 */
  settle() { for (const i of [0, 1]) if (this.rows[i].length) this._place(i); this._part(); }
  update(dt) { this.t += dt; if (this.w && this.w !== this.g.engine.w) this.settle(); /* 手机转了个方向 */ for (const R of this.rows) for (let i = R.length - 1; i >= 0; i--) { const a = this.t - R[i].t; if (a >= R[i].life) this._drop(R, i); else if (a > R[i].life - 0.25 && !R[i].out) { R[i].out = true; R[i].el.classList.add('out'); } else if (a < 0.1 && R[i].out) { R[i].out = false; R[i].el.classList.remove('out'); } } }
}
