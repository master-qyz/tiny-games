// 面板框架：只管标题牌、返回、页签（挂在弦上的钩）、底栏、钱袋、焦点与手柄；中间那一大块完全交给面板自己。
//
//   import { registerPanel } from '../dom-panel';
//   registerPanel('soul', (c) => {
//     c.title(t('Samples'), t('Passive powers from fish'));      // 标题牌：大字 + 牌里一行白话
//     let sel = '';
//     const draw = () => {                                        // 状态变了就整块重画，焦点由框架按 data-f 找回
//       c.body.replaceChildren(…);
//       c.foot.replaceChildren(btn(t('Equip'), () => c.run({ c: 'equip', … }) && draw(), { kind: 'main', off: c.progress.can({ … }) }));
//       c.focus();
//     };
//     c.tabs([{ id: 'rod', name: t('Rods') }, …], (id) => { slot = id; draw(); });   // 首次会自动调用一次 pick
//     return { size: 'free', refresh: draw };
//   });
//
// size  full 通屏，内容在页头与底栏之间（缺省）· free 通屏且内容铺满整屏（页头浮在上面；自己让开 --pt / --pb）· wide 通屏但内容限宽居中 · side 右侧抽屉，左边留着场景 · small 小窗
// veil  .84 缺省。整屏自己画了实物背景的给 0；想多露点场景给 .6
// - registerPanel 在模块顶层调用即可；index.ts 用 import.meta.glob('./panels/*.ts') 自动加载，新文件不必登记。
// - 开关：ui.open('gear', arg) 压栈，ui.close() 出栈；Esc / 返回键 / 点遮罩 = 关一层。面板里再 ui.open() 就叠一层。
// - 键盘：方向键或 WASD 在 [data-f] 元素间走，回车 / 空格 / F 确认，Q E 换页签，滑杆左右微调；手柄同一套（dom-pad.ts）。自定义键在 PanelView.key 里先行处理。
//   自己写的可点元素要加 data-f（值取稳定 id，重画后靠它找回焦点）；最先聚焦的加 data-first。
// - 不可用的操作：off 传 progress.can(cmd) 的结果（原因或 null），点了会弹原因，不要直接隐藏。
// - 颜色与字只用 theme.css 的变量。每个面板自己的 CSS 类名用自己的两三个字母前缀。
import type { AudioApi } from '../audio/api';
import type { Progress } from '../sim/progress/api';
import type { PanelCtx, PanelFactory, PanelId, PanelView, UiApi } from './api';
import { t } from '../i18n';
import { cls, h } from './dom';
import { btn, cap, fishPic, iconBtn, rich, wallet } from './dom-kit';
import { BACK_KEYS, Nav } from './dom-nav';
import { live } from './string';
import './dom-panel.css';

const REG = new Map<string, PanelFactory>();
export function registerPanel(id: PanelId | (string & {}), f: PanelFactory) { REG.set(id, f); }
export const hasPanel = (id: string) => REG.has(id);

/** 挂钩页签，框架自带；对话、卡片里也能单独用。钩子沿弦滑到选中的那一格 */
export function hooks(list: { id: string; name: string; badge?: boolean }[], pick: (id: string) => void, at?: string) {
  const s = live({ hook: true, pin: false, amp: 0.3 }), el = h('nav.hooks', { role: 'tablist' }), bs = new Map<string, HTMLButtonElement>(); let cur = '';
  const mid = (id: string) => { const b = bs.get(id); if (!b || !s.el.clientWidth) return null; const r = b.getBoundingClientRect(), q = s.el.getBoundingClientRect(); return (r.left + r.width / 2 - q.left) / q.width; };
  const place = (now: boolean) => { const u = mid(cur); s.hook(u, now); return u; };
  const go = (id: string, first = false) => { if (id === cur && !first) return; const was = mid(cur); cur = id; bs.forEach((b, k) => { cls(b, 'on', k === id); b.setAttribute('aria-selected', String(k === id)); }); const u = place(first); if (!first && u !== null) { s.pluck(was ?? u, 0.8); s.pluck(u, 1); bs.get(id)!.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } pick(id); };
  for (const x of list) { const b = h('button.hook', { 'data-f': 'tab-' + x.id, role: 'tab', onclick: () => go(x.id) }, h('span', null, x.name, x.badge && h('i.dot'))); bs.set(x.id, b); el.append(b); }
  el.addEventListener('scroll', () => place(true), { passive: true });
  return { el, string: s, get cur() { return cur; }, go, place, shift(d: number) { if (list.length < 2) return false; const i = list.findIndex((x) => x.id === cur); go(list[(i + d + list.length) % list.length]!.id); return true; }, start() { const id = at ?? list[0]?.id; if (id) go(id, true); } };
}

interface Open { id: string; el: HTMLElement; view: PanelView; nav: Nav; shift(d: number): void; wallet(): void; tick(dt: number): void; place(): void }
export class Panels {
  readonly el = h('div.panels'); private stack: Open[] = []; private asks: { nav: Nav; done(v: boolean): void }[] = [];
  constructor(private ui: UiApi, private progress: Progress, private audio: AudioApi, private root: HTMLElement, private onChange: () => void) {
    this.el.append(h('div.scrim', { onclick: () => { if (this.stack.length) this.close(); } }));
    root.addEventListener('pointerdown', () => root.classList.remove('kbd'), true);
    this.el.addEventListener('click', (e) => { const f = (e.target as Element).closest?.('[data-f]'); if (f) audio.play(f.classList.contains('no') ? 'ui.deny' : f.classList.contains('hook') ? 'ui.tab' : 'ui.tap'); }, true);
    addEventListener('resize', () => { for (const o of this.stack) o.place(); });
  }
  get open_() { return this.stack.length > 0 || this.asks.length > 0; }
  get top() { return this.stack[this.stack.length - 1]; }
  open(id: string, arg?: unknown) {
    const f = REG.get(id); if (!f) { this.ui.toast(t('This spot is still being set up.'), 'info'); return; }
    if (this.top?.id === id) this.close();
    const s = live({ pin: false, amp: 0.3 }), title = h('h2.plate.tt.p-title', null, h('span', null, '')), big = title.firstElementChild!, sub = h('small.p-sub'), wal = wallet(() => this.progress.s), slot = h('div.p-tabs', { hidden: true }), line = h('div.p-line', null, s.el), body = h('div.p-body'), foot = h('div.p-foot'), keys = h('div.p-keys', null, cap('Esc', 'B'), h('span', null, t('Back|~menu')));
    title.append(sub); sub.hidden = true;
    const head = h('header.p-head', null, iconBtn('back', t('Back|~menu'), () => this.goBack()), title, slot, wal), bot = h('footer.p-bot', null, keys, foot), el = h('section.panel', { role: 'dialog', 'data-panel': id }, body, h('div.p-top', null, head, line), bot);
    const nav = new Nav(el, () => this.audio.play('ui.move')); let view: PanelView = {}, tabs: ReturnType<typeof hooks> | null = null;
    /** 页签挤不下先收紧一档，还不行就另起一行；算完把页头、底栏的高度写成变量给铺满屏的面板用 */
    const place = () => { if (!el.isConnected) return; el.classList.remove('tabs2', 'tabs-t'); const over = () => tabs!.el.scrollWidth > tabs!.el.clientWidth + 1; if (tabs && over()) { el.classList.add('tabs-t'); if (over()) { el.classList.replace('tabs-t', 'tabs2'); const on = tabs.el.querySelector<HTMLElement>('.on'); if (on) tabs.el.scrollLeft = on.offsetLeft - 40; } } el.style.setProperty('--pt', `${line.offsetTop + line.offsetHeight / 2 + (line.parentElement?.offsetTop ?? 0)}px`); el.style.setProperty('--pb', `${bot.offsetHeight}px`); tabs?.place(true); };
    const c: PanelCtx = {
      ui: this.ui, progress: this.progress, audio: this.audio, arg, body, foot, root: el, string: s,
      title: (a, b) => { big.textContent = a; sub.hidden = !b; sub.replaceChildren(...rich(b ?? '')); },
      tabs: (l, p, a) => { slot.replaceChildren(); slot.hidden = !l.length; cls(el, 'has-tabs', l.length > 0); tabs = hooks(l, (x) => { body.scrollTop = 0; p(x); nav.fix(); }, a); line.replaceChildren(l.length ? tabs.string.el : s.el); if (l.length) c.string = tabs.string; slot.append(cap('Q', 'LB'), tabs.el, cap('E', 'RB')); tabs.start(); },
      run: (cmd) => { const why = this.progress.can(cmd); if (why) { this.audio.play('ui.deny'); this.ui.toast(why, 'bad'); return null; } const ev = this.progress.run(cmd); this.ui.progress(ev); for (const o of this.stack) o.wallet(); return ev; },
      confirm: (o) => this.confirm(o), toast: (a, k) => this.ui.toast(a, k), fish: (sp, w, ht, known = true) => fishPic(this.ui, sp, w, ht, { known }), focus: (e) => nav.fix(e), close: () => { if (this.stack.some((o) => o.el === el)) while (this.stack.length && this.top!.el !== el) this.close(); if (this.top?.el === el) this.close(); },
    };
    view = f(c) ?? {}; const size = view.size ?? 'full'; el.classList.add(size); if (view.veil !== undefined) el.style.setProperty('--veil-a', String(view.veil)); if (size === 'small') wal.remove(); if (size === 'full' || size === 'wide') body.classList.add('scroll');
    if (this.top) this.top.el.classList.add('under');
    this.stack.push({ id, el, view, nav, wallet: wal.refresh, place, shift: (d) => { if (tabs?.shift(d)) this.audio.play('ui.tab'); }, tick: (dt) => view.tick?.(dt) });
    this.el.append(el); place(); requestAnimationFrame(place); /* 换页签、换选中的东西，底栏会变高变矮甚至整条收掉，铺满屏的面板得跟着让 */ if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (el.isConnected) el.style.setProperty('--pb', `${bot.offsetHeight}px`); }).observe(bot); this.audio.play('ui.open'); c.string.pluck(0.12, 1.2); nav.fix(); this.sync();
  }
  close() {
    const o = this.stack.pop(); if (!o) return; o.view.close?.(); o.el.classList.add('bye'); setTimeout(() => o.el.remove(), 170); this.audio.play('ui.close');
    const n = this.top; if (n) { n.el.classList.remove('under'); n.wallet(); n.view.refresh?.(); n.place(); n.nav.fix(); } this.sync();
  }
  private goBack() { const o = this.top; if (!o?.view.back?.()) this.close(); else { this.audio.play('ui.back'); o.nav.fix(); } }
  closeAll() { while (this.stack.length) this.close(); }
  private sync() { cls(this.el, 'on', this.stack.length > 0); this.onChange(); }
  confirm(o: { title: string; text?: string; ok?: string; no?: string; danger?: boolean }): Promise<boolean> {
    return new Promise((res) => {
      const el = h('div.ask'), done = (v: boolean) => { if (!el.isConnected) return; this.asks = this.asks.filter((a) => a.nav !== nav); el.remove(); this.audio.play(v ? 'ui.ok' : 'ui.close'); this.onChange(); res(v); };
      const no = btn(o.no ?? t('Cancel'), () => done(false), { kind: 'quiet', id: 'no', key: ['Esc', 'B'] }), ok = btn(o.ok ?? t('OK'), () => done(true), { kind: o.danger ? 'danger' : 'main', id: 'ok' });
      el.append(h('div.box', { role: 'alertdialog' }, h('h4.tt', null, o.title), o.text && h('p', null, rich(o.text)), h('div.bt', null, no, ok))); this.root.append(el); const nav = new Nav(el); this.asks.push({ nav, done }); nav.set(o.danger ? no : ok, false); this.onChange();
    });
  }
  tick(dt: number) { for (const o of this.stack) o.tick(dt); }
  /** 右摇杆滚动：滚焦点所在的那一栏，没有就滚第一个能滚的 */
  scroll(dy: number) { const o = this.top; if (!o) return; let e: HTMLElement | null = o.nav.cur; while (e && e !== o.el && e.scrollHeight <= e.clientHeight + 2) e = e.parentElement; if (!e || e === o.el) e = [...o.el.querySelectorAll<HTMLElement>('.scroll')].find((x) => x.scrollHeight > x.clientHeight + 2) ?? null; e?.scrollBy(0, dy); }
  key(code: string): boolean {
    const a = this.asks[this.asks.length - 1]; if (a) { if (BACK_KEYS.has(code)) a.done(false); else a.nav.key(code); return true; }
    const o = this.top; if (!o) return false; if (o.view.key?.(code)) return true;
    if (BACK_KEYS.has(code)) { this.goBack(); return true; }
    if (code === 'KeyQ' || code === 'BracketLeft' || code === 'PageUp') { o.shift(-1); return true; } if (code === 'KeyE' || code === 'BracketRight' || code === 'PageDown') { o.shift(1); return true; }
    const f = o.nav.cur, side = code === 'ArrowLeft' || code === 'KeyA' ? -1 : code === 'ArrowRight' || code === 'KeyD' ? 1 : 0; if (side && f?.classList.contains('sld')) { f.dispatchEvent(new CustomEvent('nudge', { detail: side })); return true; }
    return o.nav.key(code) || true;
  }
}
