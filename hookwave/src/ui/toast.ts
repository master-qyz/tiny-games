// 会自己来、自己走的东西：右上角队列、横幅（海域名、章名、登场名牌）、字幕、一句话教学、解锁独占屏、淡入淡出、倒数、片名、载入。
// 横幅与独占屏排队演出，一次只有一个；搏鱼中右上角只放坏消息，其余攒到打完再弹。
import type { DialogLine, UiApi, UnlockInfo } from './api';
import type { AudioApi } from '../audio/api';
import { T, t } from '../i18n';
import { h, wait } from './dom';
import { icon } from './icons';
import { btn, rich } from './dom-kit';
import { plain } from './rich';
import { live, loader } from './string';
import { Nav, OK_KEYS, BACK_KEYS } from './dom-nav';
import './toast.css';
type Kind = NonNullable<Parameters<UiApi['toast']>[1]>; type BKind = NonNullable<Parameters<UiApi['banner']>[2]>;
const ICON: Record<Kind, string> = { info: 'fish', good: 'check', bad: 'close', gold: 'star', quest: 'quest' }, HOLD: Record<BKind, number> = { region: 3.4, giant: 2.1, lord: 1.9, chapter: 3.4, chain: 1.5, soul: 2.6 };
const LABEL: Partial<Record<BKind, string>> = { giant: t('TITAN|~nameplate'), lord: t('HEADLINER|~nameplate'), soul: t('NEW SAMPLE'), chapter: t('CHAPTER|~label') };
/** 放映多久才读得完：按字数，中日韩一个字顶拉丁三个 */
const readTime = (s: string) => { const c = Array.from(s), wide = c.filter((x) => x > '\u2e80').length; return (c.length - wide) * 0.052 + wide * 0.15; };

export class Notices {
  readonly toasts = h('div.toasts', { role: 'status' }); readonly layer = h('div.layer.notes'); readonly fader = h('div.fader'); private q: { t: string; s?: string; k: BKind }[] = []; private busy = false; private teachEl: HTMLElement | null = null; private teachT = 0;
  /** 弦上方的一条带子：教学条、Titan 台词、字幕自上而下摞在这里，由 index 按模式摆位置 */
  readonly band = h('div.band'); /** 带子现在有多高，提示盘据此让位 */ bandH = 0; onBand: (() => void) | null = null;
  private capEl: HTMLElement | null = null; private capT = 0; private caps: { l: DialogLine; sec: number; end?: () => void }[] = []; private capEnd: (() => void) | undefined; private sayEl: HTMLElement | null = null; private sayT = '';
  private held: [string, Kind, string?][] = []; private quiet = false; private bigs: { i: UnlockInfo; r: () => void }[] = []; private big: { el: HTMLElement; nav: Nav; end(): void; tick?: (dt: number) => void } | null = null; onBig: (() => void) | null = null;
  constructor(private audio: AudioApi, private who: (id: string | undefined) => string | undefined) { this.layer.append(this.band); }
  private resize() { this.bandH = this.band.offsetHeight; this.onBand?.(); }
  get capOn() { return !!this.capEl || !!this.sayEl; } get teachOn() { return !!this.teachEl; } get bigOn() { return !!this.big; }

  // ───── 字幕 ─────
  subtitle(lines: DialogLine[], sec?: number): Promise<void> {
    if (!lines.length) { const e = [this.capEnd, ...this.caps.map((c) => c.end)]; this.caps = []; this.capEnd = undefined; this.capEl?.remove(); this.capEl = null; this.resize(); for (const f of e) f?.(); return Promise.resolve(); }
    return new Promise((r) => { lines.forEach((l, i) => this.caps.push({ l, sec: sec ?? Math.max(2.2, 1 + readTime(plain(l.text))), end: i === lines.length - 1 ? r : undefined })); if (!this.capEl) this.nextCap(); });
  }
  private nextCap() {
    this.capEnd?.(); this.capEnd = undefined; this.capEl?.remove(); this.capEl = null; const c = this.caps.shift(); if (!c) { this.resize(); return; }
    const w = this.who(c.l.who), air = c.l.who === 'barnacle'; this.capEl = h('p.subt.over', { class: air ? 'air' : '' }, air ? h('i.wv', null, live({ amp: 0.46, gain: 1.8, wave: 2.4 }).el) : null, w && !air && h('b', null, w), h('span', null, rich(c.l.text))); this.capT = c.sec; this.capEnd = c.end; this.band.append(this.capEl); this.resize();
  }
  /** Titan 的台词：给字就显示，给 null 就收走 */
  say(s: string | null) { if ((s ?? '') === this.sayT) return; this.sayT = s ?? ''; this.sayEl?.remove(); this.sayEl = null; if (s) { this.sayEl = h('p.subt.say.over', null, h('span', null, rich(s))); this.band.insertBefore(this.sayEl, this.capEl); } this.resize(); }

  // ───── 右上角队列 ─────
  /** 有人在说话就先不出声，说完再一条一条来；贴出来还没读完就有人开口的，收回去排在最前。面板里的（买到了、买不起）是对手指的回话，照旧当场弹；面板刚打开那一瞬到的是上一段剧情的，等面板合上 */
  private line: [string, Kind, string?][] = []; private hold = false; private inPanel = false; private since = 0; private fresh = new Map<HTMLElement, { a: [string, Kind, string?]; at: number; ms: number }>();
  room(talk: boolean, panel: boolean) {
    const was = this.hold || this.inPanel; if (panel && !this.inPanel) this.since = performance.now(); this.inPanel = panel; if (talk && !this.hold) for (const [e, x] of [...this.fresh].reverse()) { if (performance.now() - x.at < x.ms * 0.6) this.line.unshift(x.a); this.fresh.delete(e); e.remove(); }
    this.hold = talk; if (was && !talk && !panel) setTimeout(() => this.flow(), 320);
  }
  private flow() { if (this.hold || this.inPanel || this.quiet || !this.line.length || this.toasts.querySelector('.toast:not(.bye)')) return; const n = this.line.shift()!; this.show(...n); }
  /** 搏鱼开始与结束时由 index 调 */
  hush(v: boolean) { if (this.quiet === v) return; this.quiet = v; if (!v) { const l = this.held; this.held = []; for (const x of l.slice(-6)) this.toast(...x); } }
  toast(text: string, kind: Kind = 'info', ic?: string) {
    if (this.quiet && kind !== 'bad') { if (!this.held.some((x) => x[0] === text)) this.held.push([text, kind, ic]); return; }
    if (Array.from(this.toasts.children).some((e) => (e as HTMLElement).dataset.t === text && !e.classList.contains('bye')) || this.line.some((x) => x[0] === text)) return; // 连点同一处只留一条
    const reply = kind === 'bad' || (this.inPanel && performance.now() - this.since > 350); if (!reply && (this.hold || this.inPanel || this.line.length || this.toasts.querySelector('.toast:not(.bye)'))) { this.line.push([text, kind, ic]); return; } this.show(text, kind, ic);
  }
  private show(text: string, kind: Kind, ic?: string) {
    const e = h(`div.toast.${kind}`, { 'data-t': text }, icon(ic ?? ICON[kind]), h('span', null, rich(text))); this.toasts.append(e); while (this.toasts.childElementCount > 5) this.toasts.firstElementChild!.remove();
    const ms = (this.line.length ? 1100 : 1700) + readTime(plain(text)) * 1000; /* 后面还排着队就少留半秒 */ if (kind !== 'bad' && !this.inPanel) this.fresh.set(e, { a: [text, kind, ic], at: performance.now(), ms }); this.audio.play('ui.toast.' + kind); setTimeout(() => { this.fresh.delete(e); e.classList.add('bye'); setTimeout(() => e.remove(), 230); this.flow(); }, ms);
  }

  // ───── 横幅 ─────
  banner(title: string, sub?: string, kind: BKind = 'region') { this.q.push({ t: title, s: sub, k: kind }); void this.pump(); }
  private async pump() {
    if (this.busy) return; this.busy = true;
    for (let b = this.q.shift(); b; b = this.q.shift()) {
      const k = b.k, plate = k === 'giant' || k === 'lord', n = k === 'chapter' ? /\d+/.exec(b.s ?? '')?.[0] : undefined, s = live({ pin: false, amp: plate ? 0.42 : 0.4, gain: plate ? 1.7 : 1.3, over: !plate }), name = h('div.bn-t.tt', null, h('span', null, b.t));
      const e = h(`div.banner.bn-${k}`, { class: plate ? '' : 'over' }, n && h('div.bn-n.hero', null, n), h('div.bn-in', null, LABEL[k] && h('div.bn-l.lb', null, LABEL[k]), name, h('div.bn-w', null, s.el), b.s && !n && h('div.bn-s', null, rich(b.s))));
      this.layer.append(e); fitWide(name, plate ? 0.9 : 0.62); this.audio.play('ui.banner.' + (k === 'lord' ? 'giant' : k)); setTimeout(() => s.pluck(0.02, 1.6), 260); await wait(HOLD[k]); e.classList.add('bye'); await wait(0.35); s.free(); e.remove();
    }
    this.busy = false;
  }

  // ───── 解锁 ─────
  /** 小的进右上角；big 独占一屏，附演示，按一下才走 */
  unlock(i: UnlockInfo): Promise<void> { if (!i.big) { this.toast(i.title, 'gold', i.icon ?? 'unlock'); return Promise.resolve(); } return new Promise((r) => { this.bigs.push({ i, r }); }); }
  private showBig() {
    const { i, r } = this.bigs.shift()!, box = h('div.ul-box'), s = live({ pin: false, amp: 0.34 }), end = () => { this.big = null; el.classList.add('bye'); setTimeout(() => { s.free(); el.remove(); }, 200); this.audio.play('ui.close'); this.onBig?.(); r(); };
    const ok = btn(t('Got it'), end, { kind: 'main', key: ['Space', 'A'] }), el = h('section.unlock', null, box, h('div.ul-t', null, i.tag && h('div.lb.live', null, i.tag), h('h2.tt', null, i.title), i.text && h('p', null, rich(i.text)), h('div.ul-b', null, ok)), h('div.ul-l', null, s.el));
    const tick = i.demo?.(box) ?? undefined; if (!i.demo) box.append(icon(i.icon ?? 'unlock')); this.layer.append(el); const nav = new Nav(el); nav.set(ok, false); this.big = { el, nav, end, tick }; this.audio.play('ui.banner.soul'); setTimeout(() => s.pluck(0.3, 1.6), 200); this.onBig?.();
  }
  key(code: string): boolean { if (!this.big) return false; if (OK_KEYS.has(code) || BACK_KEYS.has(code)) this.big.end(); return true; }

  async fade(v: number, sec: number, color = '#071427') { const f = this.fader; f.style.background = color; f.style.transition = `opacity ${sec}s linear`; void f.offsetWidth; f.style.opacity = String(v); f.classList.toggle('on', v > 0.5); await wait(sec); }
  private cnt = 0; async countdown(n = 3) { const id = ++this.cnt; this.layer.querySelector('.count')?.remove(); if (n <= 0) return; const e = h('div.count.over'); this.layer.append(e); for (let i = n; i > 0 && id === this.cnt; i--) { e.replaceChildren(h('b.hero', null, String(i))); this.audio.play('ui.tick'); await wait(0.62); } e.remove(); }
  /** art 是手法图标之类的现成元素 */
  teach(o: { art?: Element | null; title: string; text: string; sec?: number } | null) {
    if (this.teachEl) { this.teachEl.remove(); this.teachEl = null; this.resize(); } if (!o) return; this.teachEl = h('div.teach', null, o.art && h('div.te-a', null, o.art), h('div', null, h('b.tt', null, o.title), h('span', null, rich(o.text)))); this.band.prepend(this.teachEl); this.teachT = o.sec ?? 5; this.resize();
  }
  /** frozen：有面板或对话压着时，字幕与教学都停表；calm 为真才许开独占屏 */
  tick(dt: number, frozen = false, calm = true) {
    this.big?.tick?.(dt); if (!this.big && this.bigs.length && !frozen && calm && !this.busy) this.showBig(); if (frozen) return;
    if (this.teachEl && (this.teachT -= dt) <= 0) this.teach(null); if (this.capEl && !(this.teachEl && this.layer.closest('.is-short'))) { /* 矮屏上教学条在时字幕让位（见 toast.css），表也停着，等它走了再念 */ this.capT -= dt; if (this.capT < 0.2 && !this.caps.length) this.capEl.classList.add('bye'); if (this.capT <= 0) this.nextCap(); }
  }
  /** 换海、重载时的整屏载入。p 为真实进度；给 null 收走 */
  private ld: ReturnType<typeof loader> | null = null; private ldEl: HTMLElement | null = null;
  loading(p: number | null, label?: string) { if (p === null) { const e = this.ldEl; this.ldEl = this.ld = null; if (e) { e.classList.add('bye'); setTimeout(() => e.remove(), 260); } return; } if (!this.ld) { this.ld = loader(label ?? ''); this.ldEl = h('div.loading', null, this.ld.el); this.layer.append(this.ldEl); } this.ld.set(p, label); }
  async logo(sec = 5.2) {
    const s = live({ pin: false, amp: 0.4, gain: 1.4 }), art = LOGO(), e = h('div.logo', null, h('div.lg-w', null, s.el), art); this.layer.append(e); this.audio.play('ui.logo'); setTimeout(() => s.pluck(0.5, 2), 700); await wait(sec); e.classList.add('bye'); await wait(0.9); s.free(); e.remove();
  }
}
/** 字标由图标同事画；还没有时用字体顶上 */
import * as Icons from './icons';
const LOGO = (): Element => (Icons as unknown as { logo?: (k: 'wide') => Element }).logo?.('wide') ?? h('div.hero.lg-t', null, 'HOOKWAVE');
/** 把一行大字撑到屏宽的 max 倍以内：先按样式里的字号排，超了再缩 */
function fitWide(e: HTMLElement, max: number) { const w = (e.closest('.hw')?.clientWidth ?? innerWidth) * max, i = e.firstElementChild as HTMLElement; const n = i.getBoundingClientRect().width; if (n > w) e.style.fontSize = `${(parseFloat(getComputedStyle(e).fontSize) * w) / n}px`; }
export const chapterSub = (n: number) => T`Chapter ${n}`;

