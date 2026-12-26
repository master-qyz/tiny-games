// 面板框架。给 ui/panels/* 的作者：
//
//   import { registerPanel } from '../dom-panel';
//   import { row, rows, btn, split, section, meter, price } from '../dom-kit';
//   registerPanel('gear', (c) => {
//     c.title('斫琴铺', '阿弦：好竿是听出来的');          // 毛笔大字 + 一行小字
//     let sel = '';
//     const draw = () => {                                  // 状态变了就整块重画，焦点由框架按 data-f 找回
//       c.body.replaceChildren(split(rows(list.map((g) => row({ id: g.id, name: g.name, note: g.desc, right: price(c.progress.price(g.id), c.progress.s), on: sel === g.id, pick: () => { sel = g.id; draw(); } }))), detail()));
//       c.foot.replaceChildren(btn('买下', () => c.run({ c: 'buy', id: sel }) && draw(), { kind: 'main', off: c.progress.can({ c: 'buy', id: sel }) }));
//       c.focus();
//     };
//     c.tabs([{ id: 'rod', name: '竿' }, { id: 'reel', name: '轮' }], (id) => { slot = id; draw(); });   // 首次会自动调用一次 pick
//     return { size: 'full', refresh: draw };                // size: full 整页 / wide 居中 / side 右侧抽屉 / small 小窗
//   });
//
// - registerPanel 在模块顶层调用即可；index.ts 用 import.meta.glob('./panels/*.ts') 自动加载，新文件不必登记。
// - 开关：ui.open('gear', arg) 压栈，ui.close() 出栈；Esc / 返回键 / 点遮罩 = 关一层。面板里再 ui.open() 就叠一层。
// - 键盘：方向键或 WASD 在 [data-f] 元素间走，回车 / 空格 / F 确认，Q E 换页签，滑杆左右微调。自定义键在 PanelView.key 里先行处理。
//   自己写的可点元素要加 data-f（值取稳定 id，重画后靠它找回焦点）；最先聚焦的加 data-first。
// - 触屏：可滚区域用 .p-body 或 class="scroll"；可点元素高 ≥ 44px（部件库已保证）。
// - 不可用的操作：off 传 progress.can(cmd) 的结果（原因或 null），点了会弹原因，不要直接隐藏。
// - 说明浮层 tip(el, '正文，[重点]')；确认框 await c.confirm({ title, text, danger })；提示 c.toast(文字, 'good')。
// - 色只用 theme.css 的变量：正文 --ink，次要 --ink3，选中 --sea，警示 --cin（朱砂一屏最多一两处），金 --gold-ink。毛笔字用 class="brush"，
//   字串写在 name / title / sub / brush 字段或 /*brush*/ '…' 后面，tools/fonts.py 才会收进子集。
import type { AudioApi } from '../audio/api';
import type { Progress } from '../sim/progress/api';
import type { PanelCtx, PanelFactory, PanelId, PanelView, UiApi } from './api';
import { cls, empty, h, num, svg } from './dom';
import { btn, fishPic, iconBtn } from './dom-kit';
import { BACK_KEYS, Nav } from './dom-nav';
import { icon } from './icons';

const REG = new Map<string, PanelFactory>();
export function registerPanel(id: PanelId | (string & {}), f: PanelFactory) { REG.set(id, f); }
export const hasPanel = (id: string) => REG.has(id);

interface Open { id: string; el: HTMLElement; view: PanelView; nav: Nav; shift(d: number): void; wallet(): void; tick(dt: number): void }
export class Panels {
  readonly el = h('div.panels'); private stack: Open[] = []; private asks: { nav: Nav; done(v: boolean): void }[] = [];
  constructor(private ui: UiApi, private progress: Progress, private audio: AudioApi, private root: HTMLElement, private onChange: () => void) {
    this.el.append(h('div.scrim', { onclick: () => { if (this.stack.length) this.close(); } }));
    root.addEventListener('pointerdown', () => root.classList.remove('kbd'), true);
    this.el.addEventListener('click', (e) => { const t = (e.target as Element).closest?.('[data-f]'); if (t) audio.play(t.classList.contains('no') ? 'ui.deny' : t.classList.contains('p-tab') ? 'ui.tab' : 'ui.tap'); }, true);
  }
  get open_() { return this.stack.length > 0 || this.asks.length > 0; }
  get top() { return this.stack[this.stack.length - 1]; }
  open(id: string, arg?: unknown) {
    const f = REG.get(id); if (!f) { this.ui.toast('这里还没有收拾好', 'info'); return; }
    if (this.top?.id === id) this.close();
    const el = h('section.panel', { role: 'dialog' }), head = h('header.p-head'), title = h('div.p-title', null, ''), sub = h('div.p-sub'), wal = h('div.p-wallet'), tabs = h('nav.p-tabs.no'), body = h('div.p-body'), foot = h('footer.p-foot');
    const str = svg('<svg viewBox="0 0 1000 14" preserveAspectRatio="none"><path d="M0 7H1000"/></svg>'), path = str.querySelector('path')!; tabs.append(str);
    head.append(h('div.p-top', null, iconBtn('back', '返回', () => this.close()), title, sub, wal), tabs); el.append(head, body, foot);
    const nav = new Nav(el, () => this.audio.play('ui.move')); let list: { id: string; name: string }[] = [], pick: ((id: string) => void) | null = null, cur = '', view: PanelView = {}, amp = 0, at = 0.5, t = 0;
    const wallet = () => { const s = this.progress.s; empty(wal); wal.append(h('span', null, icon('coin'), num(s.coin))); if (s.pearl) wal.append(h('span', null, icon('pearl'), String(s.pearl))); };
    const go = (tid: string, first = false) => { if (tid === cur && !first) return; cur = tid; const bs = Array.from(tabs.querySelectorAll<HTMLElement>('.p-tab')); bs.forEach((b, i) => { const on = list[i]!.id === tid; cls(b, 'on', on); if (on && !first) { const r = b.getBoundingClientRect(), q = tabs.getBoundingClientRect(); at = (r.left + r.width / 2 - q.left) / q.width; amp = 7; t = 0; } }); body.scrollTop = 0; pick?.(tid); nav.fix(); };
    const c: PanelCtx = {
      ui: this.ui, progress: this.progress, audio: this.audio, arg, body, foot, root: el,
      title: (a, b) => { title.textContent = a; sub.textContent = b ?? ''; },
      tabs: (l, p, a) => { list = l; pick = p; tabs.querySelectorAll('.p-tab').forEach((x) => x.remove()); tabs.classList.toggle('no', !l.length); for (const x of l) tabs.append(h('button.p-tab', { 'data-f': 'tab-' + x.id, onclick: () => go(x.id) }, x.name, x.badge && h('i.dot'))); const s = a ?? l[0]?.id; if (s) go(s, true); },
      run: (cmd) => { const why = this.progress.can(cmd); if (why) { this.audio.play('ui.deny'); this.ui.toast(why, 'bad'); return null; } const ev = this.progress.run(cmd); this.ui.progress(ev); for (const o of this.stack) o.wallet(); return ev; },
      confirm: (o) => this.confirm(o), toast: (a, k) => this.ui.toast(a, k), fish: (s, w, ht, known = true) => fishPic(this.ui, s, w, ht, { known }), focus: (e) => nav.fix(e), close: () => { if (this.stack.some((o) => o.el === el)) while (this.stack.length && this.top!.el !== el) this.close(); if (this.top?.el === el) this.close(); },
    };
    wallet(); view = f(c) ?? {}; el.classList.add(view.size ?? 'full'); if (view.size === 'small') wal.remove();
    if (this.top) this.top.el.classList.add('under');
    this.stack.push({ id, el, view, nav, wallet, shift: (d) => { if (list.length < 2) return; const i = list.findIndex((x) => x.id === cur); this.audio.play('ui.tab'); go(list[(i + d + list.length) % list.length]!.id); }, tick: (dt) => { if (amp > 0.05) { t += dt; amp *= Math.exp(-7 * dt); const y = 7 + amp * Math.cos(t * 46), x = at * 1000; path.setAttribute('d', `M0 7Q${x * 0.6} ${7 + (y - 7) * 0.7} ${x} ${y}Q${x + (1000 - x) * 0.4} ${7 + (y - 7) * 0.7} 1000 7`); } else if (amp) { amp = 0; path.setAttribute('d', 'M0 7H1000'); } view.tick?.(dt); } });
    this.el.append(el); this.audio.play('ui.open'); nav.fix(); this.sync();
  }
  close() {
    const o = this.stack.pop(); if (!o) return; o.view.close?.(); o.el.classList.add('bye'); setTimeout(() => o.el.remove(), 170); this.audio.play('ui.close');
    const n = this.top; if (n) { n.el.classList.remove('under'); n.wallet(); n.view.refresh?.(); n.nav.fix(); } this.sync();
  }
  closeAll() { while (this.stack.length) this.close(); }
  private sync() { cls(this.el, 'on', this.stack.length > 0); this.onChange(); }
  confirm(o: { title: string; text?: string; ok?: string; no?: string; danger?: boolean }): Promise<boolean> {
    return new Promise((res) => {
      const el = h('div.ask'), done = (v: boolean) => { this.asks = this.asks.filter((a) => a.nav !== nav); el.remove(); this.audio.play(v ? 'ui.tap' : 'ui.close'); this.onChange(); res(v); };
      const no = btn(o.no ?? '算了', () => done(false), { kind: 'quiet' }), ok = btn(o.ok ?? '好', () => done(true), { kind: o.danger ? 'seal' : 'main' });
      el.append(h('div.box', null, h('h4', null, o.title), o.text && h('p', null, o.text), h('div.bt', null, no, ok))); this.root.append(el); const nav = new Nav(el); this.asks.push({ nav, done }); nav.set(o.danger ? no : ok, false); this.onChange();
    });
  }
  tick(dt: number) { for (const o of this.stack) o.tick(dt); }
  key(code: string): boolean {
    const a = this.asks[this.asks.length - 1]; if (a) { if (BACK_KEYS.has(code)) a.done(false); else a.nav.key(code); return true; }
    const o = this.top; if (!o) return false; if (o.view.key?.(code)) return true;
    if (BACK_KEYS.has(code)) { this.close(); return true; }
    if (code === 'KeyQ' || code === 'BracketLeft' || code === 'PageUp') { o.shift(-1); return true; } if (code === 'KeyE' || code === 'BracketRight' || code === 'PageDown') { o.shift(1); return true; }
    const f = o.nav.cur, side = code === 'ArrowLeft' || code === 'KeyA' ? -1 : code === 'ArrowRight' || code === 'KeyD' ? 1 : 0; if (side && f?.classList.contains('sld')) { f.dispatchEvent(new CustomEvent('nudge', { detail: side })); return true; }
    return o.nav.key(code) || true;
  }
}
