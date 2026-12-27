// 对话：底部一条墨带，上沿就是一根弦，说话的人一开口弦就跟着抖；立绘站在弦上。电台（Barnacle）没有立绘，只有频率牌和一条大波形。
// 逐字显示，点一下补完、再点下一句，长按（或按住空格）快进，松手就停；Esc 直接跳到选项或结尾。
// 约定：resolve 为最后一次选择的序号；没有选项则为 -1（选项全灰时补一条退路，也是 -1）；跳过时遇到选项会停下。
// 一批里有句子带 title 就排成「奇遇卡」：标题在上，前文留着，选项列在卡里；offs 给了原因的选项灰着，点了只摇头。
import type { AudioApi } from '../audio/api';
import type { NpcDef } from '../data/quests/types';
import type { DialogLine } from './api';
import { t } from '../i18n';
import { cls, empty, h, replay, svg } from './dom';
import { cap, rich, sayNo } from './dom-kit';
import { icon } from './icons';
import * as Por from './portrait';
import { Nav, OK_KEYS } from './dom-nav';
import { live } from './string';
import './dialog.css';
type Mood = Parameters<typeof Por.faceSvg>[1];
/** 标点处停一口气 */
const PAUSE: Record<string, number> = { ',': 0.1, ';': 0.14, ':': 0.12, '.': 0.24, '!': 0.2, '?': 0.22, '…': 0.2, '\uff0c': 0.12, '\u3001': 0.1, '\u3002': 0.26, '\uff01': 0.22, '\uff1f': 0.24, '\uff1a': 0.14 };
const SPEED = 0.024, HOLD = 0.42, FAST = 0.09;
let npcs: Record<string, NpcDef> = {};
export const setNpcs = (n: Record<string, NpcDef>) => { npcs = n; };
export const npc = (id: string | undefined): NpcDef | undefined => (id ? npcs[id] : undefined);
/** 图标同事的半身像；还没有时退回头像 */
const person = (id: string, d: NpcDef | undefined, mood: Mood): SVGSVGElement | null => { const f = (Por as unknown as { personSvg?: (id: string, m: Mood, o: { bust: boolean }) => string }).personSvg; if (f) try { return svg(f(id, mood, { bust: true })); } catch { /* 认不出的人 */ } return d ? svg(Por.faceSvg(d.face, mood, d.color)) : null; };
export class Dialog {
  readonly el = h('div.dlg'); open = false;
  private face = h('div.d-bust'); private nm = h('div.d-name'); private text = h('p.d-text'); private more = h('i.d-more', null, icon('down')); private ch = h('div.d-ch'); private prev = h('div.d-prev'); private str = live({ pin: false, amp: 0.42 }); private wave = live({ amp: 0.44, gain: 1.8, wave: 2.2 });
  private air = h('div.d-air', null, h('b.hero', null, '111.1'), h('span.lb', null, t('ON AIR|~radio')), this.wave.el); private inn = h('div.d-in', null, this.nm, this.prev, this.text); private box = h('div.d-box', null, h('div.d-line', null, this.str.el), this.face, this.air, this.inn, this.more); private skip = h('button.d-skip', { onclick: (e: Event) => { e.stopPropagation(); this.skipping = true; this.fast(); } }, t('Skip'), cap('Esc', 'B'));
  private enc = ''; private lines: DialogLine[] = []; private i = 0; private n = 0; private toks: { e: Element; c: string }[] = []; private acc = 0; private typing = false; private skipping = false; private res: ((n: number) => void) | null = null; private pick = -1; private nav: Nav; private q: { l: DialogLine[]; r: (n: number) => void }[] = []; private guard = 0; private press = -1; private ff = 0; private rushed = false; private who = '';
  constructor(private audio: AudioApi, private onChange: () => void) {
    this.el.append(h('div.d-shade'), this.box, this.ch, this.skip); this.nav = new Nav(this.ch, () => audio.play('ui.move'));
    this.el.addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest('button')) this.press = 0; }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) this.el.addEventListener(k, () => { this.press = -1; });
    // 用 click 而不是 pointerdown：最后一句点掉时对话先收走，抬手那一下就落到底下的清单上
    this.el.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) return; if (this.rushed) { this.rushed = false; return; } this.advance(); });
  }
  play(lines: DialogLine[]): Promise<number> { return new Promise((r) => { if (this.open) { this.q.push({ l: lines, r }); return; } this.begin(lines, r); }); }
  private begin(l: DialogLine[], r: (n: number) => void) {
    if (!l.length) { r(-1); return; } Object.assign(this, { lines: l, res: r, i: 0, pick: -1, skipping: false, open: true, press: -1, who: '' }); this.enc = l.find((x) => x.title)?.title ?? ''; cls(this.el, 'enc', !!this.enc); empty(this.prev); const ask = l.find((x) => x.choices?.length); this.box.style.minHeight = ''; (this.enc ? this.inn : this.el).append(this.ch); cls(this.el, 'on', true);
    // 奇遇卡先按写满的样子量一次高，免得字一句句出来时卡一截截长
    if (this.enc) { this.nm.textContent = this.enc; this.prev.append(...l.slice(0, -1).map((x) => h('p', null, rich(x.text)))); this.text.replaceChildren(...rich(l[l.length - 1]!.text)); if (ask) this.options(ask); this.box.style.minHeight = `${this.box.offsetHeight}px`; empty(this.prev); }
    this.onChange(); this.show();
  }
  private show() {
    const l = this.lines[this.i]!, d = npc(l.who), air = l.who === 'barnacle', you = l.who === 'you' || (!l.who && !!l.choices && !this.enc), mood = (l.mood ?? 'calm') as Mood, id = l.who ?? (you ? 'you' : ''); empty(this.ch);
    for (const [k, v] of [['asking', false], ['you', you], ['air', air && !this.enc], ['narr', !id && !this.enc]] as const) cls(this.el, k, v);
    const b = !this.enc && id && !air ? person(id, d, mood) : null; this.face.replaceChildren(...(b ? [b] : [])); cls(this.el, 'faced', !!b); if (b && id !== this.who) { replay(this.face, 'in'); this.str.pluck(you ? 0.85 : 0.14, 1.2); } this.who = id;
    if (this.enc && this.i) this.prev.append(h('p', null, rich(this.lines[this.i - 1]!.text))); this.nm.replaceChildren(this.enc || (d ? d.name : l.who === 'you' ? t('You') : air ? 'DJ Barnacle' : l.who ?? '')); if (d?.title && !this.enc) this.nm.append(h('small', null, d.title)); this.nm.hidden = !this.nm.textContent;
    this.toks = []; const out: Node[] = []; for (const k of rich(l.text)) if (typeof k === 'string') for (const c of Array.from(k)) { const s = h('span', null, c); this.toks.push({ e: s, c }); out.push(s); } else { this.toks.push({ e: k, c: '' }); out.push(k); } this.text.replaceChildren(...out);
    this.n = 0; this.acc = 0; this.typing = true; this.guard = 0.12; cls(this.more, 'on', false); if (this.skipping) this.fast();
  }
  private fast() { if (this.typing) { for (const s of this.toks) s.e.classList.add('v'); this.n = this.toks.length; this.typed(); } else if (this.skipping) this.next(); }
  private typed() {
    this.typing = false; const l = this.lines[this.i]!; if (l.choices?.length) { this.skipping = false; this.press = -1; this.nav.cur = null; this.nav.set(this.ch.children[Math.max(0, this.options(l))] as HTMLElement, false); } else if (this.skipping) this.next(); else cls(this.more, 'on', true);
  }
  /** 列出选项，返回第一个能选的 */
  private options(l: DialogLine): number {
    empty(this.ch); cls(this.ch, 'many', l.choices!.length > 4 && !this.enc); cls(this.el, 'asking', true); let ok = -1;
    const add = (i: number, text: string, off: string | null | undefined, note: string | null | undefined, go: () => void) => { const b = h('button.d-opt', { 'data-f': 'c' + i, class: off ? 'no' : '', 'aria-disabled': !!off, onclick: () => { if (off) { this.audio.play('ui.deny'); replay(b, 'shake'); sayNo(off); return; } this.audio.play('ui.tap'); go(); } }, h('i.num', null, String(i + 1)), h('span', null, rich(text)), (off || note) && h('small', null, rich(off || note!))); this.ch.append(b); };
    l.choices!.forEach((c, i) => { const off = l.offs?.[i]; add(i, c, off, l.notes?.[i], () => { this.pick = i; this.next(true); }); if (!off && ok < 0) ok = i; });
    // 全都选不了时给一条退路，免得人困在这一页上
    if (ok < 0) { ok = l.choices!.length; add(ok, t('Never mind'), null, null, () => { this.pick = -1; this.next(true); }); } return ok;
  }
  private advance() { if (!this.open || this.guard > 0) return; if (this.typing) this.fast(); else if (!this.lines[this.i]!.choices?.length) { this.audio.play('ui.page'); this.next(); } }
  private next(chosen = false) { if (!chosen && this.lines[this.i]?.choices?.length) return; if (++this.i < this.lines.length) { this.show(); return; } this.open = false; cls(this.el, 'on', false); empty(this.ch); const r = this.res; this.res = null; r?.(this.pick); const q = this.q.shift(); if (q) this.begin(q.l, q.r); else this.onChange(); }
  tick(dt: number) {
    if (!this.open) return; this.guard -= dt; const ask = !!this.lines[this.i]!.choices?.length;
    // 长按：先补完这一句，之后一句接一句飞过去，到选项自己停
    if (this.press >= 0 && !(ask && !this.typing) && (this.press += dt) > HOLD) { this.rushed = true; if ((this.ff -= dt) <= 0) { this.ff = FAST; if (this.typing) this.fast(); else { this.next(); return; } } } cls(this.el, 'ff', this.press > HOLD);
    if (!this.typing) return; this.acc += dt; while (this.n < this.toks.length && this.acc > 0) { const { e, c } = this.toks[this.n++]!; e.classList.add('v'); this.acc -= (c > '\u2e80' ? SPEED * 2 : SPEED) + (PAUSE[c] ?? 0); if (this.n % 4 === 1 && !PAUSE[c]) { this.audio.play('ui.type', { v: 0.5 }); const id = this.who; if (id === 'barnacle') this.wave.pluck(0.5, 0.35); else this.str.pluck(id === 'you' ? 0.85 : 0.14, 0.3); } } if (this.n >= this.toks.length) this.typed();
  }
  /** 按住空格：repeat 为真的重复事件当成长按 */
  key(code: string, repeat = false): boolean {
    if (!this.open) return false; const l = this.lines[this.i]!, ask = !this.typing && !!l.choices?.length; if (repeat) { if (OK_KEYS.has(code) && !ask) { this.press = Math.max(this.press, HOLD + 0.01); clearTimeout(this.up); this.up = window.setTimeout(() => { this.press = -1; this.rushed = false; }, 140); } if (!code.startsWith('Arrow')) return true; }
    if (ask) { const d = /^(?:Digit|Numpad)([1-9])$/.exec(code); if (d) { (this.ch.children[+d[1]! - 1] as HTMLElement | undefined)?.click(); return true; } if (code === 'Escape' && l.esc !== undefined) { (this.ch.children[l.esc] as HTMLElement | undefined)?.click(); return true; } this.nav.key(code); return true; }
    if (code === 'Escape') { this.skipping = true; this.fast(); } else if (OK_KEYS.has(code) || code === 'KeyK' || code === 'ArrowRight' || code === 'ArrowDown') this.advance(); return true;
  }
  private up = 0;
}
