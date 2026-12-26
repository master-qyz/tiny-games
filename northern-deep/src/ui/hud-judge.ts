// 判定反馈：印章、飞字、破势、结局。全是短命的 DOM 元素，只动 transform / opacity；位置在招式纸片处，不压鱼。
import type { AudioApi } from '../audio/api';
import { h, svg } from './dom';
type Pos = { x: number; y: number };
/** 一笔横扫的墨痕，做大字的底 */
const STROKE = '<svg viewBox="0 0 600 120" preserveAspectRatio="none"><path d="M4 70C60 40 120 34 210 30C330 24 470 26 596 44C560 52 588 60 540 66C590 74 520 86 470 86C380 98 240 96 150 100C110 104 60 96 24 100C44 90 10 84 4 70Z"/></svg>';
export class Judge {
  readonly el = h('div.judge'); calm = false; constructor(_a?: AudioApi) {}
  private put(e: HTMLElement, p: Pos, life: number) { e.style.left = `${p.x}px`; e.style.top = `${p.y}px`; this.el.append(e); setTimeout(() => e.remove(), life * 1000); while (this.el.childElementCount > 14) this.el.firstElementChild!.remove(); return e; }
  /** 完美：朱印盖下；化解：墨字；失手：字被划去 */
  grade(g: 'perfect' | 'good' | 'miss', p: Pos, combo: number) {
    const e = g === 'perfect' ? h('div.j-seal.brush', null, h('i'), h('span', null, /*brush*/ '完'), h('span', null, /*brush*/ '美')) : g === 'good' ? h('div.j-word.brush.over', null, /*brush*/ '化解') : h('div.j-word.miss.brush.over', null, /*brush*/ '失手', svg('<svg viewBox="0 0 120 20" preserveAspectRatio="none"><path d="M2 12C30 4 80 6 118 10"/></svg>'));
    this.put(e, p, g === 'perfect' ? 0.78 : 0.62); if (combo >= 3 && g !== 'miss') this.put(h('div.j-combo.over', null, h('b.n', null, String(combo)), '连'), { x: p.x, y: p.y + 58 }, 0.72);
  }
  small(text: string, p: Pos, kind: 'gold' | 'paper' | 'hot' | 'wave' = 'gold', dy = -58) { this.put(h(`div.j-small.over.k-${kind}`, null, text), { x: p.x, y: p.y + dy }, 0.95); }
  /** 破势：大字在鱼的上方横扫而过，鱼本身不被遮 */
  break(p: Pos, w: number) { const x = Math.max(w * 0.24, Math.min(w * 0.76, p.x)); this.put(h('div.j-break', null, svg(STROKE), h('span.brush', null, /*brush*/ '破势')), { x, y: Math.max(150, p.y - 148) }, 1.150); if (!this.calm) { const f = h('div.j-flash'); this.el.append(f); setTimeout(() => f.remove(), 260); } }
  vignette(v: number) { const e = h('div.j-hurt', { style: { '--v': Math.min(1, 0.35 + v / 34).toFixed(2) } }); this.el.append(e); setTimeout(() => e.remove(), 420); }
  end(title: string, sub: string, kind: 'good' | 'bad' | 'calm') { const e = h(`div.j-end.${kind}`, null, svg(STROKE), h('span.brush', null, title), h('em', null, sub)); this.el.append(e); setTimeout(() => e.remove(), 2300); }
  clear() { this.el.textContent = ''; }
}
