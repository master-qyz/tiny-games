// 判定反馈：短命的 DOM，只动 transform 与 opacity。判定字盖在提示盘原位，全亮不超过 0.35 秒；下一招的前兆已经开始，就缩到六成、让开盘位。
import { t } from '../i18n';
import { h, svg } from './dom';
type Pos = { x: number; y: number }; type Kind = 'sun' | 'foam' | 'bad' | 'aqua' | 'volt';
export type GradeWord = 'perfect' | 'good' | 'soon' | 'late' | 'called';
const WORD: Record<GradeWord, [string, Kind]> = { perfect: [t('PERFECT|~judge'), 'sun'], good: [t('GOOD|~judge'), 'foam'], soon: [t('TOO SOON|~judge'), 'bad'], late: [t('TOO LATE|~judge'), 'bad'], called: [t('CALLED IT!|~judge'), 'volt'] };
/** BREAK 的放射波形：一圈对称的刻齿，和 Sweet 的弦是同一种东西，只是炸开了 */
const BURST = (() => { let d = ''; for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, l = 60 + 150 * (0.5 + 0.5 * Math.sin(i * 1.7)) * (0.6 + 0.4 * Math.sin(i * 0.43 + 1)), c = Math.cos(a), s = Math.sin(a); d += `M${(210 * c).toFixed(1)} ${(210 * s).toFixed(1)}L${((210 + l) * c).toFixed(1)} ${((210 + l) * s).toFixed(1)}`; } return `<svg viewBox="-450 -450 900 900" class="bu" aria-hidden="true"><path d="${d}" class="b0"/><path d="${d}" class="b1"/></svg>`; })();
/** PERFECT 的小爆：同一圈刻齿，只有二十四根，从盘子的位置弹开 */
const POP = (() => { let d = ''; for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * Math.PI * 2, r = i % 2 ? 92 : 78, c = Math.cos(a), s = Math.sin(a); d += `M${(62 * c).toFixed(1)} ${(62 * s).toFixed(1)}L${(r * c).toFixed(1)} ${(r * s).toFixed(1)}`; } return `<svg viewBox="-100 -100 200 200" class="bu" aria-hidden="true"><path d="${d}" class="b0"/><path d="${d}" class="b1"/></svg>`; })();
export class Judge {
  readonly el = h('div.judge'); /** 炸开的波形与闪白放在弦的后面：破防时弦照样看得清 */ readonly back = h('div.judge'); calm = false; /** 正盖在盘位上的那一枚 */ private cur: HTMLElement | null = null; private curT = 0; private brkT = -1e4;
  private put(e: HTMLElement, p: Pos, life: number) { e.style.left = `${p.x}px`; e.style.top = `${p.y}px`; this.el.append(e); setTimeout(() => { e.remove(); if (this.cur === e) this.cur = null; }, life * 1000); while (this.el.childElementCount > 14) this.el.firstElementChild!.remove(); return e; }
  /** 判定。tech 是命中的手法名，当奖励字写在上面，失手不写。side 是盘在鱼的哪一侧：长字往外让，不压在鱼身上 */
  grade(g: GradeWord, p: Pos, tech = '', side = 0, k0 = 1) { const [w, k] = WORD[g], n = [...w].length, half = Math.min(54, 330 / n) * k0 * n * 0.41, x = Math.min(innerWidth - half - 8, Math.max(half + 8, p.x + side * Math.max(0, half - 62 * k0))); this.cur?.remove(); if (g !== 'soon' && g !== 'late' && performance.now() - this.brkT < 1000) return; /* 同一下打出了 BREAK：那个字更大，别叠在一起 */ this.cur = this.put(h(`div.j-g.k-${k}`, null, tech && h('span.tt.over', null, tech + '!'), h('b.hero.over', { style: { '--n': n } }, w)), { x, y: p.y }, 0.9); this.curT = performance.now(); if (g === 'perfect' && !this.calm) { const b = h('div.j-p', { style: { left: `${p.x}px`, top: `${p.y}px` } }, svg(POP)); this.back.append(b); setTimeout(() => b.remove(), 300); } }
  /** 下一招已经来了：给提示盘腾地方 */
  makeRoom() { if (this.cur && performance.now() - this.curT < 900) { this.cur.classList.add('away'); this.cur = null; } }
  private sung: HTMLElement | null = null;
  /** 曲成的名字：回声会让同一首连着报两次，只留最新的一个 */
  song(text: string, p: Pos) { this.sung?.remove(); this.sung = this.put(h('div.j-s.tt.over.k-volt', null, text), p, 1); }
  small(text: string, p: Pos, kind: Kind = 'foam', dy = -64) { this.put(h(`div.j-s.tt.over.k-${kind}`, null, text), { x: p.x, y: p.y + dy }, 1); }
  /** 破防：从鱼身上炸开，四分之一秒收尾；字随后缩到胶囊上方 */
  break(p: Pos, to: Pos) { this.cur?.remove(); this.cur = null; this.brkT = performance.now(); if (!this.calm) { const b = h('div.j-b', { style: { left: `${p.x}px`, top: `${p.y}px` } }, svg(BURST)), f = h('div.j-flash'); this.back.append(f, b); setTimeout(() => { b.remove(); f.remove(); }, 260); } this.put(h('b.j-bw.hero.over', { style: { '--dx': `${(to.x - p.x).toFixed(0)}px`, '--dy': `${(to.y - p.y).toFixed(0)}px`, '--n': [...t('BREAK|~judge')].length } }, t('BREAK|~judge')), p, 1.05); }
  /** 换阶段：VERSE 2 */
  verse(text: string, p: Pos) { this.put(h('div.j-v.tt.over', null, text), p, 1.5); }
  vignette(v: number) { const e = h('div.j-hurt', { style: { '--v': Math.min(1, 0.35 + v / 34).toFixed(2) } }); this.el.append(e); setTimeout(() => e.remove(), 420); }
  end(title: string, sub: string, kind: 'good' | 'bad' | 'calm') { this.el.textContent = ''; this.cur = null; const e = h(`div.j-end.${kind}`, null, h('b.hero.over', { style: { '--n': [...title].length } }, title), sub && h('em.over', null, sub)); this.el.append(e); setTimeout(() => e.remove(), 2300); }
  clear() { this.el.textContent = this.back.textContent = ''; this.cur = null; }
}
