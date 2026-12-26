// 提示、横幅、淡入淡出、倒数、一句话教学、片名。横幅排队演出，一次只有一个。
import type { DialogLine, UiApi } from './api';
import type { AudioApi } from '../audio/api';
import { h, wait } from './dom';
import { icon } from './icons';
type Kind = NonNullable<Parameters<UiApi['toast']>[1]>; type BKind = NonNullable<Parameters<UiApi['banner']>[2]>;
const ICON: Record<Kind, string> = { info: 'fish', good: 'check', bad: 'close', gold: 'star', quest: 'quest' }, HOLD: Record<BKind, number> = { region: 3.4, giant: 3, chapter: 3.4, chain: 1.5, soul: 2.4 };
export class Notices {
  readonly toasts = h('div.toasts'); readonly layer = h('div.layer'); readonly fader = h('div.fader'); private q: { t: string; s?: string; k: BKind }[] = []; private busy = false; private teachEl: HTMLElement | null = null; private teachT = 0;
  /** 弦上方的一条带子：教学条、天物台词、字幕自上而下摞在这里，由 index 按模式摆位置 */
  readonly band = h('div.band'); /** 带子现在有多高，招式纸片据此让位 */ bandH = 0; onBand: (() => void) | null = null;
  private capEl: HTMLElement | null = null; private capT = 0; private caps: { l: DialogLine; sec: number; end?: () => void }[] = []; private capEnd: (() => void) | undefined; private sayEl: HTMLElement | null = null; private sayT = '';
  constructor(private audio: AudioApi, private who: (id: string | undefined) => string | undefined) { this.layer.append(this.band); }
  private resize() { this.bandH = this.band.offsetHeight; this.onBand?.(); }
  get capOn() { return !!this.capEl || !!this.sayEl; } get teachOn() { return !!this.teachEl; }
  subtitle(lines: DialogLine[], sec?: number): Promise<void> {
    if (!lines.length) { const e = [this.capEnd, ...this.caps.map((c) => c.end)]; this.caps = []; this.capEnd = undefined; this.capEl?.remove(); this.capEl = null; this.resize(); for (const f of e) f?.(); return Promise.resolve(); }
    return new Promise((r) => { lines.forEach((l, i) => this.caps.push({ l, sec: sec ?? Math.max(2.2, 0.9 + l.text.length * 0.12), end: i === lines.length - 1 ? r : undefined })); if (!this.capEl) this.nextCap(); });
  }
  private nextCap() {
    const old = this.capEl, c = this.caps.shift(); old?.remove(); this.capEl = null; const end = this.capEnd; this.capEnd = c?.end;
    if (c) { const n = this.who(c.l.who); this.capEl = h('p.cap.over', { 'aria-live': 'polite', class: old ? 'next' : '' }, n && h('b', null, n), c.l.text); this.capT = c.sec; this.band.append(this.capEl); } this.resize(); end?.();
  }
  /** 天物的台词：给字就显示，给 null 就收走 */
  say(t: string | null) { if ((t ?? '') === this.sayT) return; this.sayT = t ?? ''; this.sayEl?.remove(); this.sayEl = null; if (t) { this.sayEl = h('p.cap.say.over', null, t); this.band.insertBefore(this.sayEl, this.capEl); } this.resize(); }
  toast(text: string, kind: Kind = 'info') {
    const last = this.toasts.lastElementChild as HTMLElement | null; if (last && last.dataset.t === text) return; // 连点同一处只留一条
    const e = h(`div.toast.${kind}`, { 'data-t': text }, icon(ICON[kind]), h('span', null, text)); this.toasts.append(e); while (this.toasts.childElementCount > 5) this.toasts.firstElementChild!.remove();
    this.audio.play('ui.toast.' + kind); setTimeout(() => { e.classList.add('bye'); setTimeout(() => e.remove(), 230); }, 1900 + text.length * 70);
  }
  banner(title: string, sub?: string, kind: BKind = 'region') { this.q.push({ t: title, s: sub, k: kind }); void this.pump(); }
  private async pump() {
    if (this.busy) return; this.busy = true;
    for (let b = this.q.shift(); b; b = this.q.shift()) {
      const t = h('div.t', null, b.k === 'region' ? Array.from(b.t).map((c, i) => h('span', { style: { animationDelay: `${i * 0.09}s` } }, c)) : b.t), e = h(`div.banner.over.${b.k}`, null, h('div.in', null, t, b.k === 'region' && h('div.rule'), b.s && h('div.s', null, b.s)));
      this.layer.append(e); this.audio.play('ui.banner.' + b.k); await wait(HOLD[b.k]); e.classList.add('bye'); await wait(0.45); e.remove();
    }
    this.busy = false;
  }
  async fade(v: number, sec: number, color = '#0b1215') { const f = this.fader; f.style.background = color; f.style.transition = `opacity ${sec}s linear`; void f.offsetWidth; f.style.opacity = String(v); f.classList.toggle('on', v > 0.5); await wait(sec); }
  private cnt = 0; async countdown(n = 3) { const id = ++this.cnt; this.layer.querySelector('.count')?.remove(); if (n <= 0) return; const e = h('div.count.over'); this.layer.append(e); for (let i = n; i > 0 && id === this.cnt; i--) { e.replaceChildren(h('b', null, /*brush*/ '零一二三四五'[i]!)); this.audio.play('ui.tick'); await wait(0.62); } e.remove(); }
  teach(o: { ch?: string; title: string; text: string; sec?: number } | null) {
    if (this.teachEl) { this.teachEl.remove(); this.teachEl = null; this.resize(); } if (!o) return; this.teachEl = h('div.teach', null, o.ch && h('div.c', null, o.ch), h('div', null, h('b', null, o.title), h('span', null, o.text))); this.band.prepend(this.teachEl); this.teachT = o.sec ?? 5; this.resize();
  }
  /** frozen：有面板或对话压着时，字幕与教学都停表 */
  tick(dt: number, frozen = false) { if (frozen) return; if (this.teachEl && (this.teachT -= dt) <= 0) this.teach(null); if (this.capEl && !(this.teachEl && this.layer.closest('.is-short'))) { /* 矮屏上教学条在时字幕让位（见 theme.css），表也停着，等它走了再念 */ this.capT -= dt; if (this.capT < 0.2 && !this.caps.length) this.capEl.classList.add('bye'); if (this.capT <= 0) this.nextCap(); } }
  async logo(sec = 5.2) {
    const e = h('div.logo', null, h('div.logo-t', null, Array.from(/*brush*/ '北冥有鱼').map((c, i) => h('span', { style: { animationDelay: `${0.5 + i * 0.34}s` } }, c))), h('div.logo-s', null)); this.layer.append(e); this.audio.play('ui.logo'); await wait(sec); e.classList.add('bye'); await wait(0.9); e.remove();
  }
}
