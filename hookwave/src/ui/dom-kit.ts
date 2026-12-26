// 部件库。全部返回普通元素；可聚焦的都带 data-f（键盘导航用），点按音效由面板框架统一发。
// 约定：off 传「不可用的原因」（字符串）时变灰但仍可点，点了弹出原因 —— 玩家永远知道为什么不行。
import type { MatId, Species } from '../core/types';
import type { Progress } from '../sim/progress/api';
import type { UiApi } from './api';
import { REGIONS } from '../data/regions';
import { CLANS } from '../data/clans';
import { matName } from '../data/ids';
import { SPECIES_MAP } from '../data/species';
import { h, num, svg, cls } from './dom';
import { icon } from './icons';
import { clamp } from '../core/math';
import { fishSvg } from './portrait-fish';
import './dom-kit.css';

type Kid = Parameters<typeof h>[2];
let deny: (why: string) => void = () => {};
/** 由 index.ts 注入：点到灰按钮时怎么提示 */
export const setDeny = (f: typeof deny) => { deny = f; }; export const sayNo = (why: string) => deny(why);
const guard = (off: string | null | undefined, f?: () => void) => () => { if (off) deny(off); else f?.(); };

export interface BtnOpt { kind?: 'main' | 'seal' | 'line' | 'quiet' | 'danger'; icon?: string; off?: string | null; note?: string; block?: boolean; id?: string; first?: boolean }
/** main 每屏至多一个；seal（朱砂）只给不可逆或最重要的一步，如炼制、领魄 */
export function btn(label: string, on: () => void, o: BtnOpt = {}) {
  return h(`button.btn.${o.kind ?? 'line'}`, { class: (o.off ? 'no ' : '') + (o.block ? 'block' : ''), 'data-f': o.id ?? label, 'data-first': o.first, 'aria-disabled': !!o.off, onclick: guard(o.off, on) }, o.icon && icon(o.icon), h('span', null, label), o.note && h('small', null, o.note));
}
export const iconBtn = (id: string, label: string, on: () => void) => h('button.p-x', { 'data-f': label, 'aria-label': label, title: label, onclick: on }, icon(id));
export interface RowOpt { lead?: Kid; name: Kid; note?: Kid; right?: Kid; on?: boolean; off?: string | null; dim?: boolean; id?: string; pick?: () => void }
/** 列表行：左图、名与注、右侧数。给 pick 就是按钮，否则是静态行 */
export function row(o: RowOpt) {
  const c = (o.on ? 'on ' : '') + (o.off || o.dim ? 'no' : ''), kids = [h('div.lead', null, o.lead), h('div', null, h('div.nm', null, o.name), o.note && h('div.nt', null, o.note)), h('div.rt', null, o.right)];
  return o.pick ? h('button.row', { class: c, 'data-f': o.id ?? (typeof o.name === 'string' ? o.name : ''), onclick: guard(o.off, o.pick) }, kids) : h('div.row', { class: c }, kids);
}
export const rows = (...k: Kid[]) => h('div.rows', null, ...k);
export interface CardOpt { art?: Kid; name: Kid; note?: Kid; left?: Kid; right?: Kid; corner?: Kid; on?: boolean; off?: string | null; dim?: boolean; id?: string; pick?: () => void }
export function card(o: CardOpt) {
  const kids = [o.art && h('div.art', null, o.art), h('div.nm', null, o.name), o.note && h('div.nt', null, o.note), (o.left || o.right) && h('div.ft', null, h('span', null, o.left), h('span', null, o.right)), o.corner && h('div.corner', null, o.corner)], c = (o.on ? 'on ' : '') + (o.off || o.dim ? 'no' : '');
  return o.pick ? h('button.card', { class: c, 'data-f': o.id ?? (typeof o.name === 'string' ? o.name : ''), onclick: guard(o.off, o.pick) }, kids) : h('div.card', { class: c }, kids);
}
export const cards = (...k: Kid[]) => h('div.cards', null, ...k);
export const section = (title: string, note: string | null, ...k: Kid[]) => h('section.sec', null, h('h3', null, title, note && h('small', null, note)), ...k);
/** 左右分栏，左列表右详情；'l' 为左宽右窄。两侧各自滚动 */
export const split = (left: Kid, right: Kid, kind: '' | 'l' = '') => h('div.split', { class: kind }, h('div.scroll', null, left), h('div.scroll', null, right));
export const blank = (t: string) => h('div.blank', null, t);
export const chip = (t: string, o: { col?: string; fill?: boolean; icon?: string } = {}) => h('span.chip', { class: o.fill ? 'fill' : '', style: o.col ? { color: o.col } : undefined }, o.icon && icon(o.icon), t);
export const fresh = (t = '新') => h('span.new', null, t);
export const rarity = (r: number) => h('span.rar', { class: `r${r}`, title: ['', '常见', '少见', '稀有', '珍奇', '传说'][r] }, [1, 2, 3, 4, 5].map((i) => h('i', { class: i <= r ? '' : 'o' })));
export const stars = (n: number, max = 5) => { const e = h('span.stars', { 'aria-label': `${n} 星` }); for (let i = 0; i < max; i++) e.append(icon('star', i < n ? 'on' : 'off')); return e; };
/** 数值条。to 给出时在当前值之后画一段预览；seg 为分段数 */
export function meter(label: Kid, v: number, max: number, o: { col?: string; right?: Kid; to?: number; seg?: number } = {}) {
  const f = clamp(max > 0 ? v / max : 0), e = h('div.meter', { class: o.seg ? 'seg' : '', style: o.col ? { '--mc': o.col } : undefined }, h('div.lb', null, h('span', null, label), h('span.n', null, o.right ?? `${num(v)} / ${num(max)}`)));
  if (o.seg) e.append(h('div.bar', null, Array.from({ length: o.seg }, (_, i) => h('i', { class: i < Math.round(f * o.seg!) ? 'on' : '' }))));
  else { const t = o.to === undefined ? f : clamp(o.to / max); e.append(h('div.bar', null, h('i', { style: { transform: `scaleX(${Math.min(f, t)})` } }), o.to !== undefined && h('u', { style: { left: `${Math.min(f, t) * 100}%`, width: `${Math.abs(t - f) * 100}%`, background: t < f ? 'var(--cin)' : 'var(--sea)' } }))); }
  return e;
}
/** 属性对照：[名, 现值, 改后值?]。改后值高为海青、低为朱砂；第四项 true 表示越低越好 */
export function stats(list: [name: string, now: string | number, next?: string | number, less?: boolean][]) {
  return h('dl.kv', null, list.map(([n, a, b, less]) => { const d = b === undefined ? 0 : (parseFloat(String(b)) - parseFloat(String(a))) * (less ? -1 : 1); return [h('dt', null, n), h('dd', null, String(a), b !== undefined && d !== 0 ? h('span', { class: d > 0 ? 'delta-up' : 'delta-dn' }, `  →  ${b}`) : null)]; }));
}
export const matLabel = (m: MatId) => matName(m, (r) => REGIONS[r]?.name ?? r, (c) => CLANS[c]?.name ?? c, (s) => SPECIES_MAP.get(s)?.name ?? s);
/** 价格与材料，缺的标红 */
export function price(p: { coin?: number; pearl?: number; mats?: Partial<Record<MatId, number>> } | null, s: Progress['s']) {
  const e = h('span.price'); if (!p) return e;
  if (p.coin) e.append(h('span', { class: s.coin < p.coin ? 'lack' : '' }, icon('coin'), num(p.coin))); if (p.pearl) e.append(h('span', { class: s.pearl < p.pearl ? 'lack' : '' }, icon('pearl'), num(p.pearl)));
  for (const m in p.mats) { const n = p.mats[m as MatId]!, have = s.mats[m as MatId] ?? 0; e.append(h('span', { class: have < n ? 'lack' : '' }, `${matLabel(m as MatId)} ${have}/${n}`)); }
  return e;
}
export function toggle(v: boolean, on: (v: boolean) => void, label = '') { const e = h('button.tog', { class: v ? 'on' : '', role: 'switch', 'aria-checked': String(v), 'aria-label': label, 'data-f': label, onclick: () => { v = !v; cls(e, 'on', v); e.setAttribute('aria-checked', String(v)); on(v); } }); return e; }
export function segs<T extends string | number>(list: [T, string][], v: T, on: (v: T) => void) { const e = h('div.seg'), bs = list.map(([k, t]) => h('button', { class: k === v ? 'on' : '', 'data-f': `${t}`, onclick: () => { v = k; bs.forEach((b, i) => b.classList.toggle('on', list[i]![0] === v)); on(k); } }, t)); e.append(...bs); return e; }
/** 滑杆：拖动，或聚焦后按左右键（框架把左右键转成 nudge 事件） */
export function slider(v: number, on: (v: number) => void, o: { min?: number; max?: number; step?: number; text?: (v: number) => string; label?: string } = {}) {
  const lo = o.min ?? 0, hi = o.max ?? 1, st = o.step ?? 0.05, bar = h('i'), knob = h('b'), lab = h('em');
  const e = h('div.sld', { 'data-f': o.label ?? 'slider', tabindex: 0, role: 'slider', 'aria-label': o.label }, lab, bar, knob);
  const show = () => { const f = (v - lo) / (hi - lo); bar.style.width = knob.style.left = `${f * 100}%`; lab.textContent = o.text ? o.text(v) : `${Math.round(f * 100)}%`; e.setAttribute('aria-valuenow', String(v)); };
  const put = (x: number) => { const n = clamp(Math.round(x / st) * st, lo, hi); if (Math.abs(n - v) < 1e-6) return; v = +n.toFixed(4); show(); on(v); };
  const at = (ev: PointerEvent) => { const r = e.getBoundingClientRect(); put(lo + clamp((ev.clientX - r.left) / r.width) * (hi - lo)); };
  e.addEventListener('pointerdown', (ev) => { e.setPointerCapture(ev.pointerId); at(ev); }); e.addEventListener('pointermove', (ev) => { if (e.hasPointerCapture(ev.pointerId)) at(ev); });
  e.addEventListener('nudge', (ev) => put(v + (ev as CustomEvent<number>).detail * Math.max(st, (hi - lo) / 20))); show(); return e;
}
export function stepper(v: number, on: (v: number) => void, o: { min?: number; max?: number; id?: string } = {}) {
  const b = h('b', null, String(v)), set = (n: number) => { n = clamp(n, o.min ?? 1, o.max ?? 99); if (n !== v) { v = n; b.textContent = String(v); on(v); } };
  return h('div.step', null, h('button', { 'data-f': `${o.id ?? ''}减`, 'aria-label': '减', onclick: () => set(v - 1) }, icon('minus')), b, h('button', { 'data-f': `${o.id ?? ''}加`, 'aria-label': '加', onclick: () => set(v + 1) }, icon('plus')));
}
export const option = (name: string, note: string | null, ctl: HTMLElement) => h('div.opt', null, h('div', null, name, note && h('span.nt', null, note)), ctl);
/** 悬停、长按、键盘聚焦时的说明浮层；text 可用 [方括号] 标重点 */
export function tip(e: HTMLElement, text: string | (() => string)) {
  let box: HTMLElement | null = null, timer = 0; const root = () => e.closest('.nd') as HTMLElement | null;
  const hide = () => { clearTimeout(timer); box?.remove(); box = null; };
  const show = () => {
    hide(); const r = root(); if (!r) return; const s = typeof text === 'function' ? text() : text; box = h('div.tip'); for (const p of s.split(/(\[[^\]]+\])/)) box.append(p.startsWith('[') ? h('b', null, p.slice(1, -1)) : p); r.append(box);
    const a = e.getBoundingClientRect(), o = r.getBoundingClientRect(), b = box.getBoundingClientRect(), x = clamp(a.left - o.left + a.width / 2 - b.width / 2, 8, o.width - b.width - 8), up = a.top - o.top - b.height - 8; box.style.left = `${x}px`; box.style.top = `${up > 8 ? up : a.bottom - o.top + 8}px`;
  };
  e.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') timer = window.setTimeout(show, 280); }); e.addEventListener('pointerleave', hide);
  e.addEventListener('pointerdown', (ev) => { if (ev.pointerType !== 'mouse') timer = window.setTimeout(show, 380); }); e.addEventListener('pointerup', hide); e.addEventListener('pointercancel', hide); e.addEventListener('focus', () => { if (e.closest('.kbd')) show(); }); e.addEventListener('blur', hide);
  return e;
}
/** 鱼图：优先用渲染模块的立绘，没有则用界面自带的剪影插画 */
export function fishPic(ui: Pick<UiApi, 'portrait' | 'portraitInto'>, s: Pick<Species, 'id' | 'look' | 'tier' | 'clan'>, w: number, ht: number, o: { known?: boolean; gold?: boolean } = {}) {
  const known = o.known ?? true, e = h('div.fishpic', { style: { width: `${w / 10}rem`, height: `${ht / 10}rem` } });
  if (ui.portraitInto) { const img = h('img', { alt: '', draggable: false }); ui.portraitInto(img, s, w, ht, { shadow: !known, gold: o.gold }); e.append(img); return e; }
  if (ui.portrait) { const img = h('img', { alt: '', draggable: false }); try { img.src = ui.portrait(s, w, ht, { shadow: !known, gold: o.gold }); e.append(img); return e; } catch { /* 立绘失败时退回剪影 */ } }
  e.append(svg(fishSvg(s.look, { sil: !known, gold: o.gold }))); return e;
}
