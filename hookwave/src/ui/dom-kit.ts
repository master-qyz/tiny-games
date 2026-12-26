// 部件库。全部返回普通元素；可聚焦的都带 data-f（键盘与手柄导航用），点按音效由面板框架统一发。用法与禁忌见 docs/wip/ui-kit.md。
// 约定：off 传「不可用的原因」（字符串）时变淡但仍可点，点了弹出原因 —— 玩家永远知道为什么不行。
import type { MatId, Species } from '../core/types';
import type { Progress } from '../sim/progress/api';
import type { UiApi } from './api';
import { REGIONS } from '../data/regions';
import { CLANS } from '../data/clans';
import { matName } from '../data/ids';
import { SPECIES_MAP } from '../data/species';
import { P, T, t } from '../i18n';
import { h, num, svg, cls, replay } from './dom';
import { icon } from './icons';
import { live, type LiveString } from './string';
import { gl, rich } from './rich';
import { clamp } from '../core/math';
import { fishSvg } from './portrait-fish';
import './dom-kit.css';
export { rich, gl }; export { live, rule, loader } from './string';

type Kid = Parameters<typeof h>[2];
/** 字符串里的 {reel} 之类顺手换成图标，别处传进来的元素原样 */
const say = (k: Kid): Kid => (typeof k === 'string' ? rich(k) : k);
let deny: (why: string) => void = () => {};
/** 由 index.ts 注入：点到灰按钮时怎么提示 */
export const setDeny = (f: typeof deny) => { deny = f; }; export const sayNo = (why: string) => deny(why);
const guard = (off: string | null | undefined, f?: () => void) => (e: Event) => { if (off) { replay(e.currentTarget as HTMLElement, 'shake'); deny(off); } else f?.(); };

// ───── 按钮 ─────
/** 键帽：键盘与手柄两种装在一起，跟着最后一次输入设备切；触屏时不显示。pad 可用 A B X Y LB RB LT RT ☰ */
export const cap = (key: string, pad?: string) => h('span.cap', { class: pad ? '' : 'only-key' }, h('i.c-key', null, key), pad && h('i.c-pad', null, pad));
export interface BtnOpt { /** 旧名 seal 等同 main */ kind?: 'main' | 'line' | 'quiet' | 'danger' | 'seal'; icon?: string; off?: string | null; /** 主字下面一行小字 */ note?: string; block?: boolean; id?: string; first?: boolean; /** 右侧键帽 [键盘, 手柄] */ key?: [string, string?]; /** danger 要按住多久，缺省 0.8 秒 */ sec?: number; aria?: string }
/**
 * main   唯一的主行动：coral、8° 斜切、里头有根弦，按下拨响。每屏至多一个，放右下拇指区或正中
 * line   次按钮（缺省）；quiet 只有字
 * danger 删除、覆盖、割线：ink2 底 coral 边，要按住，弦绷满才生效；键盘与手柄改为按两次
 */
export function btn(label: string, on: () => void, o: BtnOpt = {}): HTMLButtonElement {
  const kind = o.kind === 'seal' ? 'main' : o.kind ?? 'line', lab = h('span.b-t', null, h('span', null, rich(label)), o.note && h('small', null, rich(o.note)));
  const e = h(`button.btn.${kind}`, { class: (o.off ? 'no ' : '') + (o.block ? 'block' : ''), 'data-f': o.id ?? label, 'data-first': o.first, 'aria-label': o.aria, 'aria-disabled': !!o.off, onclick: kind === 'danger' && !o.off ? undefined : guard(o.off, on) }, o.icon && icon(o.icon), lab, o.key && cap(...o.key));
  if (kind === 'main') { const s = live({ rest: true, amp: 0.5, class: 'b-s' }); e.append(s.el); e.addEventListener('pointerdown', (ev) => { const r = e.getBoundingClientRect(); s.pluck((ev.clientX - r.left) / r.width, 1.1); }); e.addEventListener('click', (ev) => { if (!ev.detail) s.pluck(0.5, 1.1); }); e.addEventListener('pointerenter', () => s.wake(true)); e.addEventListener('pointerleave', () => s.wake(false)); e.addEventListener('focus', () => s.wake(true)); e.addEventListener('blur', () => s.wake(false)); }
  if (kind === 'danger' && !o.off) holdable(e, lab, label, on, o.sec ?? 0.8);
  fitText(e, lab); return e;
}
/** 长按：弦从左往右绷满才生效；松手就松回去。没有「按住」概念的设备（Nav 直接 click）改成两次确认 */
function holdable(e: HTMLButtonElement, lab: HTMLElement, label: string, on: () => void, sec: number) {
  e.append(h('i.b-h', null, t('HOLD|~button hint'))); const s = live({ rest: true, fill: 0, amp: 0.4, class: 'b-s' }); e.append(s.el); let t0 = 0, raf = 0, arm = 0; const tx = lab.firstElementChild as HTMLElement;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; s.fill(0); cls(e, 'held', false); };
  const run = (ms: number) => { const p = (ms - t0) / 1000 / sec; s.fill(p, true); if (p >= 1) { s.pluck(1, 1.5); stop(); on(); } else raf = requestAnimationFrame(run); };
  e.addEventListener('pointerdown', (ev) => { if (ev.button) return; e.setPointerCapture(ev.pointerId); t0 = performance.now(); cls(e, 'held', true); cancelAnimationFrame(raf); raf = requestAnimationFrame(run); });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(k, stop);
  e.addEventListener('contextmenu', (ev) => ev.preventDefault());
  const calmDown = () => { clearTimeout(arm); arm = 0; tx.replaceChildren(...rich(label)); cls(e, 'armed', false); s.fill(0); };
  e.addEventListener('click', (ev) => { if (ev.detail) { if (performance.now() - t0 < sec * 700) deny(t('Hold it down to confirm')); return; } if (arm) { calmDown(); on(); return; } tx.textContent = t('Press again to confirm'); cls(e, 'armed', true); s.fill(0.5); arm = window.setTimeout(calmDown, 2600); });
}
/** 放不下先两行，再缩到 85%（不许省略号） */
const fits = typeof ResizeObserver === 'function' ? new ResizeObserver((l) => { for (const x of l) { const e = x.target as HTMLElement, b = e.closest<HTMLElement>('.btn')!; if (!b || e.dataset.w === String(Math.round(b.clientWidth))) continue; e.dataset.w = String(Math.round(b.clientWidth)); b.classList.remove('tight'); if (e.scrollHeight > b.clientHeight || e.scrollWidth > e.clientWidth + 1) b.classList.add('tight'); } }) : null;
const fitText = (_b: HTMLElement, lab: HTMLElement) => fits?.observe(lab);
export const iconBtn = (id: string, label: string, on: () => void) => h('button.rbtn', { 'data-f': label, 'aria-label': label, title: label, onclick: on }, icon(id));

// ───── 列表 ─────
export interface RowOpt { lead?: Kid; name: Kid; note?: Kid; right?: Kid; on?: boolean; off?: string | null; dim?: boolean; id?: string; pick?: () => void; /** 左缘的色条，如流派色 */ col?: string }
/** 列表行：左图、名与注、右侧数。给 pick 就是按钮，否则是静态行。选中 = 整行翻成 foam 底墨字 */
export function row(o: RowOpt) {
  const c = (o.on ? 'on ' : '') + (o.off || o.dim ? 'no' : ''), st = o.col ? { '--rc': o.col } : undefined, kids = [o.lead && h('div.lead', null, o.lead), h('div.mn', null, h('div.nm', null, say(o.name)), o.note && h('div.nt', null, say(o.note))), o.right && h('div.rt', null, o.right)];
  return o.pick ? h('button.row', { class: c, style: st, 'data-f': o.id ?? (typeof o.name === 'string' ? o.name : ''), 'aria-pressed': String(!!o.on), onclick: guard(o.off, o.pick) }, kids) : h('div.row', { class: c, style: st }, kids);
}
export const rows = (...k: Kid[]) => h('div.rows', null, ...k);
export interface CardOpt { art?: Kid; name: Kid; note?: Kid; left?: Kid; right?: Kid; corner?: Kid; on?: boolean; off?: string | null; dim?: boolean; id?: string; pick?: () => void }
/** 图块。只给「图是主角」的东西用（鱼、涂装）；文字为主的一律用 row，别铺卡片墙 */
export function card(o: CardOpt) {
  const kids = [o.art && h('div.art', null, o.art), h('div.nm', null, say(o.name)), o.note && h('div.nt', null, say(o.note)), (o.left || o.right) && h('div.ft', null, h('span', null, o.left), h('span', null, o.right)), o.corner && h('div.corner', null, o.corner)], c = (o.on ? 'on ' : '') + (o.off || o.dim ? 'no' : '');
  return o.pick ? h('button.card', { class: c, 'data-f': o.id ?? (typeof o.name === 'string' ? o.name : ''), 'aria-pressed': String(!!o.on), onclick: guard(o.off, o.pick) }, kids) : h('div.card', { class: c }, kids);
}
export const cards = (...k: Kid[]) => h('div.cards', null, ...k);
export const section = (title: string, note: string | null, ...k: Kid[]) => h('section.sec', null, h('h3', null, title, note && h('small', null, rich(note))), ...k);
/** 左列表右详情。只许用在 Settings、Saves、Help；别的面板各有各的摆法 */
export const split = (left: Kid, right: Kid, kind: '' | 'l' = '') => h('div.split', { class: kind }, h('div.scroll', null, left), h('div.scroll', null, right));
/** 空状态：一句话，最好再给一个去处 */
export const blank = (s: string, ...go: Kid[]) => h('div.blank', null, h('p', null, rich(s)), ...go);

// ───── 小件 ─────
export const chip = (s: string, o: { col?: string; fill?: boolean; icon?: string } = {}) => h('span.chip', { class: o.fill ? 'fill' : '', style: o.col ? { '--cc': o.col } : undefined }, o.icon && icon(o.icon), rich(s));
/** 列表里的「新」：一粒 volt 圆点加字，不是贴纸 */
export const fresh = (s = t('NEW|~badge')) => h('span.new', null, s);
export const RARITY = ['', t('Common|~rarity'), t('Uncommon|~rarity'), t('Rare|~rarity'), t('Epic|~rarity'), t('Legendary|~rarity')];
/** 稀有度：1~5 个角标点，颜色之外还能数 */
export const rarity = (r: number) => h('span.rar', { class: `r${r}`, title: RARITY[r], 'aria-label': RARITY[r] }, Array.from({ length: r }, () => h('i')));
export const stars = (n: number, max = 5) => { const e = h('span.stars', { 'aria-label': P(n, '{0} star', '{0} stars') }); for (let i = 0; i < max; i++) e.append(icon('star', i < n ? 'on' : 'off')); return e; };
/** 格数：胜算、等级、耐久这类小整数，一眼数得出。label 给了就写在后面 */
export const pips = (n: number, max = 5, o: { col?: string; label?: string } = {}) => h('span.pip', { style: o.col ? { '--pc': o.col } : undefined, 'aria-label': T`${n} of ${max}` }, h('span.pp', null, Array.from({ length: max }, (_, i) => h('i', { class: i < n ? 'on' : '' }))), o.label && h('b', null, o.label));
const ODDS: [string, string][] = [[t('EASY|~odds'), 'var(--aqua)'], [t('EVEN|~odds'), 'var(--foam)'], [t('TOUGH|~odds'), 'var(--sun)'], [t('BRUTAL|~odds'), 'var(--coral)'], [t('NO WAY|~odds'), 'var(--coral)']];
/** 胜算五档：o 为 0（稳）~4（没戏） */
export const odds = (o: number) => { const i = clamp(Math.round(o), 0, 4), [s, c] = ODDS[i]!; return pips(i + 1, 5, { col: c, label: s }); };
/** 贴纸：全游戏只有四种，一屏最多一张。微旋、foam 模切边 */
export type StickerKind = 'new' | 'record' | 'xxl' | 'golden';
const STICKER: Record<StickerKind, string> = { new: t('NEW|~sticker'), record: t('RECORD|~sticker'), xxl: t('XXL|~sticker'), golden: t('GOLDEN|~sticker') };
export function sticker(k: StickerKind) { const e = h(`span.sticker.s-${k}`, null, h('b', null, STICKER[k])); if (k === 'new') e.prepend(svg(`<svg viewBox="-52 -52 104 104" aria-hidden="true"><path d="${scallop(16, 50, 45)}"/></svg>`)); if (k === 'record') e.prepend(svg('<svg viewBox="-52 -52 104 104" aria-hidden="true"><circle r="50"/><g><circle r="40"/><circle r="33"/><circle r="26"/></g></svg>')); return e; }
function scallop(n: number, a: number, b: number) { let d = ''; for (let i = 0; i <= n * 2; i++) { const r = i % 2 ? b : a, w = (Math.PI * i) / n, x = (r * Math.sin(w)).toFixed(1), y = (-r * Math.cos(w)).toFixed(1); const q = (Math.PI * (i - 0.5)) / n, m = (a + b) / 2 + 1; d += i ? `Q${(m * Math.sin(q)).toFixed(1)} ${(-m * Math.cos(q)).toFixed(1)} ${x} ${y}` : `M${x} ${y}`; } return d + 'Z'; }
/** 标题牌：海域色、8° 斜切、墨字。一屏一块，面板框架已经自带 */
export const plate = (s: string) => h('div.plate.tt', null, h('span', null, s));

// ───── 数 ─────
/** 进度弦：绷紧的一段就是完成的一段 */
export function bar(p: number, o: { col?: string; class?: string } = {}): HTMLElement & { string: LiveString } { const s = live({ rest: true, fill: p, amp: 0.36 }), e = h('div.bar', { class: o.class, style: o.col ? { '--str': o.col } : undefined, role: 'progressbar', 'aria-valuenow': Math.round(p * 100) }, s.el); return Object.assign(e, { string: s }); }
/** 带名字的数值条。to 给出时在当前值之后画一段预览；seg 为分段数（改用格子） */
export function meter(label: Kid, v: number, max: number, o: { col?: string; right?: Kid; to?: number; seg?: number } = {}) {
  const f = clamp(max > 0 ? v / max : 0), e = h('div.meter', { style: o.col ? { '--str': o.col, '--pc': o.col } : undefined }, h('div.m-h', null, h('span', null, say(label)), h('span.n', null, o.right ?? T`${num(v)} / ${num(max)}`)));
  if (o.seg) e.append(pips(Math.round(f * o.seg), o.seg)); else { const b = bar(o.to === undefined ? f : Math.min(f, clamp(o.to / max))); if (o.to !== undefined) { const x = clamp(o.to / max); b.append(h('u', { class: x < f ? 'd-dn' : '', style: { left: `${Math.min(f, x) * 100}%`, width: `${Math.abs(x - f) * 100}%` } })); } e.append(b); } return e;
}
export interface Delta { name: string; from: string | number; to: string | number; /** 越低越好 */ less?: boolean }
const val = (x: string | number) => (typeof x === 'number' ? x : parseFloat(x.replace(/[^\d.+-]/g, '')) || 0);
/** 换件对比：只列会变的，至多三行，按变化幅度排；多出来的收成一句。没有变化时说一声 */
export function deltas(list: Delta[], max = 3) {
  const l = list.filter((d) => d.from !== d.to).map((d) => ({ d, k: Math.abs(val(d.to) - val(d.from)) / Math.max(1e-6, Math.abs(val(d.from)), Math.abs(val(d.to))) })).sort((a, b) => b.k - a.k);
  if (!l.length) return h('div.deltas.same', null, t('Same stats'));
  return h('div.deltas', null, l.slice(0, max).map(({ d }) => { const up = val(d.to) > val(d.from) !== !!d.less; return h('div', { class: up ? 'd-up' : 'd-dn' }, h('span', null, rich(d.name)), h('s.n', null, String(d.from)), icon(up ? 'up' : 'down'), h('b.n', null, String(d.to))); }), l.length > max && h('small', null, P(l.length - max, '{0} smaller change', '{0} smaller changes')));
}
/** 属性表（只在详情里用）：[名, 现值, 改后值?, 越低越好?] */
export function stats(list: [name: string, now: string | number, next?: string | number, less?: boolean][]) {
  return h('dl.kv', null, list.map(([n, a, b, less]) => { const d = b === undefined ? 0 : (val(b) - val(a)) * (less ? -1 : 1); return [h('dt', null, rich(n)), h('dd.n', null, String(a), b !== undefined && d !== 0 ? h('span', { class: d > 0 ? 'delta-up' : 'delta-dn' }, icon(d > 0 ? 'up' : 'down'), String(b)) : null)]; }));
}
export const matLabel = (m: MatId) => matName(m, (r) => REGIONS[r]?.name ?? r, (c) => CLANS[c]?.name ?? c, (s) => SPECIES_MAP.get(s)?.name ?? s);
/** 价格与材料。够的只写要多少，不够的写「有 / 要」并变 sun */
export function price(p: { coin?: number; pearl?: number; token?: number; mats?: Partial<Record<MatId, number>> } | null, s: Progress['s']) {
  const e = h('span.price'); if (!p) return e;
  if (p.coin) e.append(h('span', { class: s.coin < p.coin ? 'lack' : '' }, gl('clam'), num(p.coin))); if (p.pearl) e.append(h('span', { class: s.pearl < p.pearl ? 'lack' : '' }, gl('pearl'), num(p.pearl)));
  for (const m in p.mats) { const n = p.mats[m as MatId]!, have = s.mats[m as MatId] ?? 0; e.append(h('span', { class: have < n ? 'lack' : '' }, T`${matLabel(m as MatId)} ${have}/${n}`)); }
  return e;
}
/** 钱袋：一个数字块，变了会跳一下。框架右上角已自带 */
export function wallet(s: () => { coin: number; pearl: number }) {
  const a = h('b.n'), b = h('b.n'), pb = h('span', null, gl('pearl'), b), e = h('div.wallet', { 'aria-label': t('Your money') }, h('span', null, gl('clam'), a), pb); let c0 = NaN, p0 = NaN;
  const set = () => { const v = s(); if (v.coin !== c0) { a.textContent = num(v.coin); if (!Number.isNaN(c0)) replay(a, 'bump'); c0 = v.coin; } if (v.pearl !== p0) { b.textContent = num(v.pearl); if (!Number.isNaN(p0)) replay(b, 'bump'); p0 = v.pearl; } pb.hidden = !v.pearl; }; set(); return Object.assign(e, { refresh: set });
}

// ───── 表单 ─────
/** 开关：关着弦是松的，开了就绷直 */
export function toggle(v: boolean, on: (v: boolean) => void, label = '') {
  const e = h('button.tog', { class: v ? 'on' : '', role: 'switch', 'aria-checked': String(v), 'aria-label': label, 'data-f': label, onclick: () => { v = !v; cls(e, 'on', v); e.setAttribute('aria-checked', String(v)); on(v); } }, svg('<svg viewBox="0 0 64 32" aria-hidden="true"><path class="a" d="M6 16h52"/><path class="b" d="M6 16q26 17 52 0"/></svg>'), h('i', null, icon('check'))); return e;
}
export function segs<K extends string | number>(list: [K, string][], v: K, on: (v: K) => void) { const e = h('div.seg', { role: 'radiogroup' }), bs = list.map(([k, s]) => h('button', { class: k === v ? 'on' : '', role: 'radio', 'aria-checked': String(k === v), 'data-f': `seg-${k}`, onclick: () => { v = k; bs.forEach((b, i) => { b.classList.toggle('on', list[i]![0] === v); b.setAttribute('aria-checked', String(list[i]![0] === v)); }); on(k); } }, s)); e.append(...bs); return e; }
/** 滑杆：弦绷到哪就是多少。拖动，或聚焦后按左右键（框架把左右键转成 nudge 事件） */
export function slider(v: number, on: (v: number) => void, o: { min?: number; max?: number; step?: number; text?: (v: number) => string; label?: string } = {}) {
  const lo = o.min ?? 0, hi = o.max ?? 1, st = o.step ?? 0.05, s = live({ rest: true, fill: (v - lo) / (hi - lo), amp: 0.32 }), knob = h('b'), lab = h('em.n');
  const e = h('div.sld', { 'data-f': o.label ?? 'slider', tabindex: 0, role: 'slider', 'aria-label': o.label, 'aria-valuemin': lo, 'aria-valuemax': hi }, h('div.trk', null, s.el, knob), lab), trk = e.firstElementChild!;
  const show = () => { const f = (v - lo) / (hi - lo); s.fill(f, true); knob.style.left = `${f * 100}%`; lab.textContent = o.text ? o.text(v) : T`${Math.round(f * 100)}%`; e.setAttribute('aria-valuenow', String(v)); };
  const put = (x: number) => { const n = clamp(Math.round(x / st) * st, lo, hi); if (Math.abs(n - v) < 1e-6) return; v = +n.toFixed(4); show(); on(v); };
  const at = (ev: PointerEvent) => { const r = trk.getBoundingClientRect(); put(lo + clamp((ev.clientX - r.left) / r.width) * (hi - lo)); };
  e.addEventListener('pointerdown', (ev) => { e.setPointerCapture(ev.pointerId); at(ev); }); e.addEventListener('pointermove', (ev) => { if (e.hasPointerCapture(ev.pointerId)) at(ev); }); e.addEventListener('pointerup', () => s.pluck((v - lo) / (hi - lo) * 0.5, 0.7));
  e.addEventListener('nudge', (ev) => put(v + (ev as CustomEvent<number>).detail * Math.max(st, (hi - lo) / 20))); show(); return e;
}
export function stepper(v: number, on: (v: number) => void, o: { min?: number; max?: number; id?: string } = {}) {
  const b = h('b.n', null, num(v)), set = (n: number) => { n = clamp(n, o.min ?? 1, o.max ?? 99); if (n !== v) { v = n; b.textContent = num(v); on(v); } };
  return h('div.step', null, h('button', { 'data-f': `${o.id ?? ''}-less`, 'aria-label': t('Less'), onclick: () => set(v - 1) }, icon('minus')), b, h('button', { 'data-f': `${o.id ?? ''}-more`, 'aria-label': t('More'), onclick: () => set(v + 1) }, icon('plus')));
}
export const option = (name: string, note: string | null, ctl: HTMLElement) => h('div.opt', null, h('div.o-t', null, h('b', null, name), note && h('span', null, rich(note))), h('div.o-c', null, ctl));

/** 悬停、长按、键盘聚焦时的说明浮层；text 可用 [方括号] 标重点，{reel} 换图标 */
export function tip(e: HTMLElement, text: string | (() => string)) {
  let box: HTMLElement | null = null, timer = 0; const root = () => e.closest('.hw') as HTMLElement | null;
  const hide = () => { clearTimeout(timer); box?.remove(); box = null; };
  const show = () => {
    hide(); const r = root(); if (!r) return; const s = typeof text === 'function' ? text() : text; box = h('div.tip'); for (const p of s.split(/(\[[^\]]+\])/)) box.append(...(p.startsWith('[') ? [h('b', null, rich(p.slice(1, -1)))] : rich(p))); r.append(box);
    const a = e.getBoundingClientRect(), o = r.getBoundingClientRect(), b = box.getBoundingClientRect(), x = clamp(a.left - o.left + a.width / 2 - b.width / 2, 8, o.width - b.width - 8), up = a.top - o.top - b.height - 10; box.style.left = `${x}px`; box.style.top = `${up > 8 ? up : a.bottom - o.top + 10}px`;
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
