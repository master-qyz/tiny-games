// 判定反馈：短命的 DOM，只动 transform 与 opacity。判定字盖在提示盘原位，全亮不超过 0.35 秒；下一招的前兆已经开始，就缩到六成、让开盘位。
import { t } from '../i18n';
import { h, svg } from './dom';
type Pos = { x: number; y: number }; type Kind = 'sun' | 'foam' | 'bad' | 'aqua' | 'volt';
export type GradeWord = 'perfect' | 'good' | 'soon' | 'late' | 'called';
const WORD: Record<GradeWord, [string, Kind]> = { perfect: [t('PERFECT|~judge'), 'sun'], good: [t('GOOD|~judge'), 'foam'], soon: [t('TOO SOON|~judge'), 'bad'], late: [t('TOO LATE|~judge'), 'bad'], called: [t('CALLED IT!|~judge'), 'volt'] };
/** BREAK 的放射波形：一圈对称的刻齿，和 Sweet 的弦是同一种东西，只是炸开了 */
const BURST = (() => { let d = ''; for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, l = 60 + 150 * (0.5 + 0.5 * Math.sin(i * 1.7)) * (0.6 + 0.4 * Math.sin(i * 0.43 + 1)), c = Math.cos(a), s = Math.sin(a); d += `M${(210 * c).toFixed(1)} ${(210 * s).toFixed(1)}L${((210 + l) * c).toFixed(1)} ${((210 + l) * s).toFixed(1)}`; } return `<svg viewBox="-450 -450 900 900" class="bu" aria-hidden="true"><path d="${d}" class="b0"/><path d="${d}" class="b1"/></svg>`; })();
export class Judge {
  readonly el = h('div.judge'); calm = false; /** 正盖在盘位上的那一枚 */ private cur: HTMLElement | null = null; private curT = 0;
  private put(e: HTMLElement, p: Pos, life: number) { e.style.left = `${p.x}px`; e.style.top = `${p.y}px`; this.el.append(e); setTimeout(() => { e.remove(); if (this.cur === e) this.cur = null; }, life * 1000); while (this.el.childElementCount > 14) this.el.firstElementChild!.remove(); return e; }
  /** 判定。tech 是命中的手法名，当奖励字写在上面，失手不写 */
  grade(g: GradeWord, p: Pos, tech = '') { const [w, k] = WORD[g]; this.cur?.remove(); this.cur = this.put(h(`div.j-g.k-${k}`, null, tech && h('span.tt.over', null, tech + '!'), h('b.hero.over', { style: { '--n': [...w].length } }, w)), p, 0.9); this.curT = performance.now(); }
  /** 下一招已经来了：给提示盘腾地方 */
  makeRoom() { if (this.cur && performance.now() - this.curT < 900) { this.cur.classList.add('away'); this.cur = null; } }
  small(text: string, p: Pos, kind: Kind = 'foam', dy = -64) { this.put(h(`div.j-s.tt.over.k-${kind}`, null, text), { x: p.x, y: p.y + dy }, 1); }
  /** 破防：从鱼身上炸开，四分之一秒收尾；字随后缩到胶囊上方 */
  break(p: Pos, to: Pos) { if (!this.calm) this.put(h('div.j-b', null, svg(BURST)), p, 0.3); this.put(h('b.j-bw.hero.over', { style: { '--dx': `${(to.x - p.x).toFixed(0)}px`, '--dy': `${(to.y - p.y).toFixed(0)}px`, '--n': [...t('BREAK|~judge')].length } }, t('BREAK|~judge')), p, 1.05); if (!this.calm) { const f = h('div.j-flash'); this.el.append(f); setTimeout(() => f.remove(), 240); } }
  vignette(v: number) { const e = h('div.j-hurt', { style: { '--v': Math.min(1, 0.35 + v / 34).toFixed(2) } }); this.el.append(e); setTimeout(() => e.remove(), 420); }
  end(title: string, sub: string, kind: 'good' | 'bad' | 'calm') { const e = h(`div.j-end.${kind}`, null, h('b.hero.over', { style: { '--n': [...title].length } }, title), sub && h('em.over', null, sub)); this.el.append(e); setTimeout(() => e.remove(), 2300); }
  clear() { this.el.textContent = ''; this.cur = null; }
}
