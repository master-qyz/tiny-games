// 对话框：纸面压在画面下缘，左侧头像探出纸外；逐字显示，点一下补全、再点下一句；选项是右侧一列。
// 约定：resolve 为最后一次选择的序号；没有选项则为 -1；跳过时遇到选项会停下。
import type { AudioApi } from '../audio/api';
import type { NpcDef } from '../data/quests/types';
import type { DialogLine } from './api';
import { cls, empty, h, svg, txt } from './dom';
import { icon } from './icons';
import { faceSvg, type MoodId } from './portrait';
import { Nav, OK_KEYS } from './dom-nav';
import './dialog.css';
const PAUSE: Record<string, number> = { '，': 0.12, '、': 0.1, '。': 0.26, '！': 0.22, '？': 0.24, '…': 0.16, '—': 0.1, '：': 0.14, '；': 0.16 };
let npcs: Record<string, NpcDef> = {};
export const setNpcs = (n: Record<string, NpcDef>) => { npcs = n; };
export const npc = (id: string | undefined): NpcDef | undefined => (id ? npcs[id] : undefined);
export class Dialog {
  readonly el = h('div.dlg'); open = false; private face = h('div.d-face'); private nm = h('div.d-name'); private text = h('p.d-text'); private more = h('i.d-more', null, icon('down')); private ch = h('div.d-ch'); private box = h('div.d-box', null, this.face, h('div.d-in', null, this.nm, this.text, this.more)); private skip = h('button.d-skip.over', { onclick: (e: Event) => { e.stopPropagation(); this.skipping = true; this.fast(); } }, '跳过');
  private lines: DialogLine[] = []; private i = 0; private n = 0; private full: string[] = []; private spans: HTMLElement[] = []; private acc = 0; private typing = false; private skipping = false; private res: ((n: number) => void) | null = null; private pick = -1; private nav: Nav; private q: { l: DialogLine[]; r: (n: number) => void }[] = []; private guard = 0;
  constructor(private audio: AudioApi, private onChange: () => void) { this.el.append(h('div.d-shade'), this.ch, this.box, this.skip); this.nav = new Nav(this.ch, () => audio.play('ui.move')); this.el.addEventListener('pointerdown', (e) => { if ((e.target as Element).closest('button')) return; this.advance(); }); }
  play(lines: DialogLine[]): Promise<number> { return new Promise((r) => { if (this.open) { this.q.push({ l: lines, r }); return; } this.begin(lines, r); }); }
  private begin(l: DialogLine[], r: (n: number) => void) { if (!l.length) { r(-1); return; } this.lines = l; this.res = r; this.i = 0; this.pick = -1; this.skipping = false; this.open = true; cls(this.el, 'on', true); this.onChange(); this.show(); }
  private show() {
    const l = this.lines[this.i]!, d = npc(l.who), you = l.who === 'you' || (!l.who && !!l.choices), mood = (l.mood ?? 'calm') as MoodId; empty(this.face); empty(this.ch); cls(this.box, 'you', you); cls(this.box, 'plain', !d); cls(this.box, 'narr', !l.who); if (d) this.face.append(svg(faceSvg(d.face, mood, d.color))); txt(this.nm, d ? d.name : you && l.who ? '你' : l.who && !d ? l.who : ''); if (d?.title) this.nm.append(h('small', null, d.title));
    this.full = Array.from(l.text); empty(this.text); this.spans = this.full.map((c) => { const s = h('span', null, c); this.text.append(s); return s; }); this.n = 0; this.acc = 0; this.typing = true; this.guard = 0.12; cls(this.more, 'on', false); if (this.skipping) this.fast();
  }
  private fast() { if (this.typing) { for (const s of this.spans) s.className = 'v'; this.n = this.spans.length; this.typed(); } else if (this.skipping) this.next(); }
  private typed() {
    this.typing = false; const l = this.lines[this.i]!; if (l.choices?.length) { this.skipping = false; empty(this.ch); l.choices.forEach((c, i) => this.ch.append(h('button.d-opt', { 'data-f': 'c' + i, onclick: () => { this.audio.play('ui.tap'); this.pick = i; this.next(true); } }, h('em.key', null, String(i + 1)), h('span', null, c)))); this.nav.cur = null; this.nav.fix(); } else if (this.skipping) this.next(); else cls(this.more, 'on', true);
  }
  private advance() { if (!this.open || this.guard > 0) return; if (this.typing) this.fast(); else if (!this.lines[this.i]!.choices?.length) { this.audio.play('ui.page'); this.next(); } }
  private next(chosen = false) { if (!chosen && this.lines[this.i]?.choices?.length) return; if (++this.i < this.lines.length) { this.show(); return; } this.open = false; cls(this.el, 'on', false); empty(this.ch); const r = this.res; this.res = null; r?.(this.pick); const q = this.q.shift(); if (q) this.begin(q.l, q.r); else this.onChange(); }
  tick(dt: number) {
    if (!this.open) return; this.guard -= dt; if (!this.typing) return; this.acc += dt; while (this.n < this.spans.length && this.acc > 0) { const c = this.full[this.n]!; this.spans[this.n++]!.className = 'v'; this.acc -= 0.034 + (PAUSE[c] ?? 0); if (this.n % 3 === 1 && !PAUSE[c]) this.audio.play('ui.type', { v: 0.5 }); } if (this.n >= this.spans.length) this.typed();
  }
  key(code: string): boolean { if (!this.open) return false; const l = this.lines[this.i]!; if (!this.typing && l.choices?.length) { const d = /^(?:Digit|Numpad)([1-9])$/.exec(code); if (d) { (this.ch.children[+d[1]! - 1] as HTMLElement | undefined)?.click(); return true; } this.nav.key(code); return true; } if (code === 'Escape') { this.skipping = true; this.fast(); } else if (OK_KEYS.has(code) || code === 'KeyK' || code === 'ArrowRight' || code === 'ArrowDown') this.advance(); return true; }
}
