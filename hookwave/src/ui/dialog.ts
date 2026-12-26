// 对话框：纸面压在画面下缘，左侧头像探出纸外；逐字显示，点一下补全、再点下一句；选项是右侧一列。
// 约定：resolve 为最后一次选择的序号；没有选项则为 -1（选项全灰时补一条「算了」，也是 -1）；跳过时遇到选项会停下。
// 一批里有句子带 title 就排成「奇遇卡」：一张竖页，前文留在纸上，选项列在卡里；offs 给了原因的选项灰着，点了只摇头。
import type { AudioApi } from '../audio/api';
import type { NpcDef } from '../data/quests/types';
import type { DialogLine } from './api';
import { cls, empty, h, replay, svg, txt } from './dom';
import { sayNo } from './dom-kit';
import { icon } from './icons';
import { faceSvg, type MoodId } from './portrait';
import { Nav, OK_KEYS } from './dom-nav';
import './dialog.css';
const PAUSE: Record<string, number> = { '，': 0.12, '、': 0.1, '。': 0.26, '！': 0.22, '？': 0.24, '…': 0.16, '—': 0.1, '：': 0.14, '；': 0.16 };
let npcs: Record<string, NpcDef> = {};
export const setNpcs = (n: Record<string, NpcDef>) => { npcs = n; };
export const npc = (id: string | undefined): NpcDef | undefined => (id ? npcs[id] : undefined);
export class Dialog {
  readonly el = h('div.dlg'); open = false; private face = h('div.d-face'); private nm = h('div.d-name'); private text = h('p.d-text'); private more = h('i.d-more', null, icon('down')); private ch = h('div.d-ch'); private prev = h('div.d-prev'); private inn = h('div.d-in', null, h('div.d-page', null, this.nm, this.prev, this.text), this.more); private box = h('div.d-box', null, this.face, this.inn); private enc = ''; private skip = h('button.d-skip.over', { onclick: (e: Event) => { e.stopPropagation(); this.skipping = true; this.fast(); } }, '跳过');
  private lines: DialogLine[] = []; private i = 0; private n = 0; private full: string[] = []; private spans: HTMLElement[] = []; private acc = 0; private typing = false; private skipping = false; private res: ((n: number) => void) | null = null; private pick = -1; private nav: Nav; private q: { l: DialogLine[]; r: (n: number) => void }[] = []; private guard = 0;
  constructor(private audio: AudioApi, private onChange: () => void) { this.el.append(h('div.d-shade'), this.ch, this.box, this.skip); this.nav = new Nav(this.ch, () => audio.play('ui.move')); this.el.addEventListener('click', /* 不用 pointerdown：最后一句点掉时纸先收走，抬手那一下就落到底下的清单上 */ (e) => { if ((e.target as Element).closest('button')) return; this.advance(); }); }
  play(lines: DialogLine[]): Promise<number> { return new Promise((r) => { if (this.open) { this.q.push({ l: lines, r }); return; } this.begin(lines, r); }); }
  private begin(l: DialogLine[], r: (n: number) => void) { if (!l.length) { r(-1); return; } this.lines = l; this.res = r; this.i = 0; this.pick = -1; this.skipping = false; this.open = true; this.enc = l.find((x) => x.title)?.title ?? ''; cls(this.el, 'enc', !!this.enc); empty(this.prev); const ask = l.find((x) => x.choices?.length); cls(this.el, 'ask', !!this.enc && !!ask); this.box.style.minHeight = ''; if (this.enc) this.inn.append(this.ch); else this.el.insertBefore(this.ch, this.box); cls(this.el, 'on', true);
    // 奇遇卡先按写满的样子量一次高，免得字一句句出来时纸一截截长
    if (this.enc) { this.nm.textContent = this.enc; this.prev.append(...l.slice(0, -1).map((x) => h('p', null, x.text))); this.text.textContent = l[l.length - 1]!.text; if (ask) this.options(ask); this.box.style.minHeight = `${this.box.offsetHeight}px`; empty(this.prev); } this.onChange(); this.show(); }
  private show() {
    const l = this.lines[this.i]!, d = npc(l.who), you = l.who === 'you' || (!l.who && !!l.choices), mood = (l.mood ?? 'calm') as MoodId; empty(this.face); empty(this.ch); cls(this.el, 'asking', false); cls(this.box, 'you', you); cls(this.box, 'plain', !d); cls(this.box, 'narr', !l.who); if (d) this.face.append(svg(faceSvg(d.face, mood, d.color))); if (this.enc && this.i) this.prev.append(h('p', null, this.lines[this.i - 1]!.text)); this.nm.textContent = this.enc || (d ? d.name : l.who === 'you' ? '你' : l.who ?? ''); if (d?.title && !this.enc) this.nm.append(h('small', null, d.title));
    this.full = Array.from(l.text); empty(this.text); this.spans = this.full.map((c) => { const s = h('span', null, c); this.text.append(s); return s; }); this.n = 0; this.acc = 0; this.typing = true; this.guard = 0.12; cls(this.more, 'on', false); if (this.skipping) this.fast();
  }
  private fast() { if (this.typing) { for (const s of this.spans) s.className = 'v'; this.n = this.spans.length; this.typed(); } else if (this.skipping) this.next(); }
  private typed() {
    this.typing = false; const l = this.lines[this.i]!; if (l.choices?.length) { this.skipping = false; this.nav.cur = null; this.nav.set(this.ch.children[Math.max(0, this.options(l))] as HTMLElement, false); } else if (this.skipping) this.next(); else cls(this.more, 'on', true);
  }
  /** 列出选项，返回第一个能选的 */
  private options(l: DialogLine): number {
    empty(this.ch); cls(this.ch, 'many', l.choices!.length > 4 && !this.enc); cls(this.el, 'asking', true); let ok = -1; l.choices!.forEach((c, i) => { const off = l.offs?.[i], note = off || l.notes?.[i], b = h('button.d-opt', { 'data-f': 'c' + i, class: off ? 'no' : '', 'aria-disabled': !!off, onclick: () => { if (off) { this.audio.play('ui.deny'); replay(b, 'shake'); sayNo(off); return; } this.audio.play('ui.tap'); this.pick = i; this.next(true); } }, h('em.key', null, String(i + 1)), h('span', null, c), note && h('small', null, note)); if (!off && ok < 0) ok = i; this.ch.append(b); });
    // 全都选不了时给一条退路，免得人困在这一页上
    if (ok < 0) { ok = l.choices!.length; this.ch.append(h('button.d-opt', { 'data-f': 'c' + ok, onclick: () => { this.audio.play('ui.tap'); this.pick = -1; this.next(true); } }, h('em.key', null, String(ok + 1)), h('span', null, '算了'))); } return ok;
  }
  private advance() { if (!this.open || this.guard > 0) return; if (this.typing) this.fast(); else if (!this.lines[this.i]!.choices?.length) { this.audio.play('ui.page'); this.next(); } }
  private next(chosen = false) { if (!chosen && this.lines[this.i]?.choices?.length) return; if (++this.i < this.lines.length) { this.show(); return; } this.open = false; cls(this.el, 'on', false); empty(this.ch); const r = this.res; this.res = null; r?.(this.pick); const q = this.q.shift(); if (q) this.begin(q.l, q.r); else this.onChange(); }
  tick(dt: number) {
    if (!this.open) return; this.guard -= dt; if (!this.typing) return; this.acc += dt; while (this.n < this.spans.length && this.acc > 0) { const c = this.full[this.n]!; this.spans[this.n++]!.className = 'v'; this.acc -= 0.034 + (PAUSE[c] ?? 0); if (this.n % 3 === 1 && !PAUSE[c]) this.audio.play('ui.type', { v: 0.5 }); } if (this.n >= this.spans.length) this.typed();
  }
  key(code: string): boolean { if (!this.open) return false; const l = this.lines[this.i]!; if (!this.typing && l.choices?.length) { const d = /^(?:Digit|Numpad)([1-9])$/.exec(code); if (d) { (this.ch.children[+d[1]! - 1] as HTMLElement | undefined)?.click(); return true; } if (code === 'Escape' && l.esc !== undefined) { (this.ch.children[l.esc] as HTMLElement | undefined)?.click(); return true; } this.nav.key(code); return true; } if (code === 'Escape') { this.skipping = true; this.fast(); } else if (OK_KEYS.has(code) || code === 'KeyK' || code === 'ArrowRight' || code === 'ArrowDown') this.advance(); return true; }
}
