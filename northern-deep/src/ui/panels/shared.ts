// 面板公用：动作通道、掌柜搭话、惰性立绘、试算、数字对照、筛选条、浮层选单。
//
// 面板 → 主循环的动作（ui.onAct 收）：
//   goto:<x>,<z>        本海内自动航行到该点（世界坐标，整米）
//   dock:<岛 id>        航行并靠上本海的港口     travel:<海域 id>[:<岛 id>]   启程去别的海域；去过的海才带岛 id，直接靠岸
//   rest                歇息，挑时辰由主循环问   omen               问天换天气（灯塔四级）
//   replay:<鱼种 id>    梦钓（听潮台四级）
// 发出后面板会自行全部关掉。主循环在启动时调用 setPanelWorld() 告诉面板此刻的海面，海图与任务簿靠它。
import type { EnvState, RegionId, SchoolId, Species, SpeciesId } from '../../core/types';
import type { Loadout, Passive, StatKey } from '../../sim/fight/api';
import type { ForecastItem, HeightField } from '../../world/api';
import type { Save } from '../../sim/progress/api';
import type { PanelCtx, UiAct } from '../api';
import { STAT_INFO, registry, statText } from '../../sim/build';
import { createProgress } from '../../sim/progress';
import { chapterOf, idleOf } from '../../data/quests';
import { NPCS } from '../../data/npcs';
import { REGIONS } from '../../data/regions';
import { SPECIES_MAP } from '../../data/species';
import { hash } from '../../core/rng';
import { cn, h, svg } from '../dom';
import { fishPic } from '../dom-kit';
import { icon } from '../icons';
import { faceSvg, type MoodId } from '../portrait';
import './shared.css';

export type Kid = Parameters<typeof h>[2];
/** 此刻的海面。canSail 为假（在港里、搏鱼中）时海图只看不走 */
export interface PanelWorld { field?: HeightField; env?: EnvState; forecast?: ForecastItem[]; boat?: { x: number; z: number; yaw: number }; canSail?: boolean }
let world: () => PanelWorld = () => ({});
export const setPanelWorld = (f: () => PanelWorld) => { world = f; };
export const panelWorld = () => world();
/** 发动作并收起全部面板 */
export function act(c: PanelCtx, a: UiAct, keep = false) { if (!keep) for (let i = 0; i < 8 && c.ui.root.querySelector('.panel:not(.bye)'); i++) c.ui.close(); if (c.ui.act) c.ui.act(a); else c.ui.touch.act = a; }

/** 重画之后找回焦点。面板没指定首选时，落在内容的第一个可点处，而不是「返回」 */
export function refocus(c: PanelCtx) { if (!c.body.querySelector('[data-first]')) c.body.querySelector('[data-f]')?.setAttribute('data-first', ''); c.focus(); }

// ───── 人 ─────
/** 掌柜搭话：头像加一句。line 不给就取这人当下的闲话，同一天里不变 */
export function keeper(c: PanelCtx, id: string, line?: string | null, mood: MoodId = 'calm') {
  const d = NPCS[id], s = c.progress.s; if (!d) return h('div'); const pool = idleOf(d, chapterOf(s.flags), s.flags);
  return h('div.keeper', null, h('div.kf', null, svg(faceSvg(d.face, mood, d.color))), h('p', null, h('span', null, d.name), line ?? pool[hash(id + s.day) % pool.length] ?? ''));
}
export const npcName = (id?: string) => (id ? (id === 'you' ? '你' : NPCS[id]?.name ?? id) : '');
/** 小头像 */
export const face = (id: string, mood: MoodId = 'calm') => { const d = NPCS[id]; return h('span.face-s', { title: d?.name }, d && svg(faceSvg(d.face, mood, d.color))); };

// ───── 鱼 ─────
const queue: (() => void)[] = []; let busy = false;
/** 真立绘要走一趟渲染器，一帧只出一两张；界面先出来，鱼随后游到 */
function pump() { if (busy) return; busy = true; const run = () => { const t = performance.now(); while (queue.length && performance.now() - t < 7) queue.shift()!(); if (queue.length) requestAnimationFrame(run); else busy = false; }; requestAnimationFrame(run); }
let io: IntersectionObserver | null = null; const wants = new WeakMap<Element, () => void>();
const drawn = new Set<string>();
/** 惰性鱼像：滚进视野才画；画过的（渲染器有缓存）立刻给，重绘面板时不闪 */
export function pic(c: PanelCtx, sp: SpeciesId | Pick<Species, 'id' | 'look' | 'tier' | 'clan'>, w: number, ht: number, o: { known?: boolean; gold?: boolean } = {}) {
  const s = typeof sp === 'string' ? SPECIES_MAP.get(sp) : sp, e = h('div.fishpic', { style: { width: `${w / 10}rem`, height: `${ht / 10}rem` } }); if (!s) return e;
  const go = () => { const p = fishPic(c.ui, s, w, ht, o); e.className = p.className; e.classList.toggle('sil', o.known === false && !c.ui.portrait); e.replaceChildren(...Array.from(p.childNodes)); };
  const k = `${s.id}|${w}|${ht}|${o.known ?? 1}|${o.gold ?? 0}`; if (drawn.has(k)) { go(); return e; }
  io ??= new IntersectionObserver((l) => { for (const x of l) if (x.isIntersecting) { io!.unobserve(x.target); const f = wants.get(x.target); if (f) { if (x.boundingClientRect.width > 180) queue.unshift(f); else queue.push(f); pump(); } } }, { rootMargin: '120px' });
  wants.set(e, () => { drawn.add(k); go(); }); io.observe(e); return e;
}

// ───── 试算 ─────
const NOOP: Passive = { id: '_', name: '', desc: () => '' };
type Mut = { -readonly [K in keyof Save]: Save[K] };
let ghost: { rev: number; src: unknown; p: ReturnType<typeof createProgress> } | null = null;
/** 假如这样改，面板会变成什么样。mut 随便改存档，改完即还原，真档不受影响 */
export function trial(c: PanelCtx, mut: (s: Mut) => void): Loadout {
  const P = c.progress; if (!ghost || ghost.rev !== P.rev || ghost.src !== P) { const p = createProgress(JSON.parse(P.serialize()) as Save); ghost = { rev: P.rev, src: P, p }; }
  const s = ghost.p.s as Mut, keep = structuredClone({ presets: s.presets, preset: s.preset, gear: s.gear, ship: s.ship, shipMods: s.shipMods, home: s.home, tea: s.tea, soulGift: s.soulGift });
  try { mut(s); return ghost.p.loadout([{ def: NOOP, lv: 1 }]); } finally { Object.assign(s, keep); }
}
export const presetOf = (s: Pick<Save, 'presets' | 'preset'>) => s.presets[s.preset]!;
export interface Diff { key: string; name: string; from: string; to: string; dir: 1 | -1; w: number }
/** 两份面板哪里不一样，按影响大小排序。装备阶单列在最前 */
export function diff(a: Loadout, b: Loadout): Diff[] {
  const o: Diff[] = []; if (Math.abs(a.gear - b.gear) > 0.004) o.push({ key: 'gear', name: '装备阶', from: a.gear.toFixed(2), to: b.gear.toFixed(2), dir: b.gear > a.gear ? 1 : -1, w: 99 });
  for (const k of Object.keys(STAT_INFO) as StatKey[]) { const x = a.stats[k], y = b.stats[k], i = STAT_INFO[k], f = statText(k, x), t = statText(k, y); if (f === t) continue; o.push({ key: k, name: i.name, from: f, to: t, dir: y > x !== !!i.low ? 1 : -1, w: Math.abs(y - x) / Math.max(0.05, Math.abs(x)) }); }
  return o.sort((p, q) => q.w - p.w);
}
export const diffList = (d: Diff[], none = '面板数值不变，变的是打法') => d.length ? h('div.diff', null, d.map((x) => h('div', null, h('span', null, x.name), h('span', null, h('s', null, x.from), h('b', { class: x.dir > 0 ? 'delta-up' : 'delta-dn' }, x.to, icon(x.dir > 0 ? 'up' : 'down')))))) : h('p.dim', null, none);
/** 一行小结，用在候选列表里 */
export const diffLine = (d: Diff[], n = 3) => (d.length ? h('span.dline', null, d.slice(0, n).map((x) => h('span', { class: x.dir > 0 ? 'delta-up' : 'delta-dn' }, `${x.name} ${x.from}→${x.to}`)), d.length > n && `等 ${d.length} 项`) : h('span.dline', null, '数值相同'));
/** 前后两段说明，只把变了的地方挑出来。数字变了写成 甲→乙，句子变了整句标出 */
export function change(a: string, b: string): HTMLElement {
  const cut = (s: string) => s.split(/(\d+(?:\.\d+)?%?)/), x = cut(a), y = cut(b), e = h('span.chg');
  if (x.length === y.length && x.every((t, i) => i % 2 || t === y[i])) { y.forEach((t, i) => (i % 2 && t !== x[i] ? e.append(h('s', null, x[i]!), h('b', null, t)) : e.append(t))); return e; }
  const p = b.split(/(?<=[。；])/), old = new Set(a.split(/(?<=[。；])/)); // 句子有增减：按句对照，同骨架的再比数字
  const bone = (s: string) => s.replace(/\d+(?:\.\d+)?%?/g, '#'), m = new Map([...old].map((s) => [bone(s), s]));
  for (const s of p) { if (old.has(s)) e.append(s); else { const o = m.get(bone(s)); if (o) e.append(...Array.from(change(o, s).childNodes)); else e.append(h('b', null, s)); } } return e;
}

// ───── 小部件 ─────
/** 单选筛选条 */
export function filter<T extends string>(list: [T, string, (number | null)?][], v: T, on: (v: T) => void) { return h('div.flt', { role: 'tablist' }, list.map(([k, t, n]) => h('button', { class: k === v ? 'on' : '', 'data-f': 'flt-' + k, onclick: () => on(k) }, t, n !== undefined && n !== null && h('small', null, String(n))))); }
/** 空位、满位的一排格子 */
export const pips = (n: number, max: number, cls = '') => h('span.pips', { class: cls }, Array.from({ length: max }, (_, i) => h('i', { class: i < n ? 'on' : '' })));
/** 点线目录行：左名右值，中间一串点 */
export const leader = (a: Kid, b: Kid, cls = '') => h('div.lead-l', { class: cls }, h('span', null, a), h('i'), h('span.n', null, b));
/** 面板里的浮层选单。返回关闭函数；键盘焦点由调用者的 c.focus 接管 */
export function pop(c: PanelCtx, title: string, body: (close: () => void) => Kid, note?: string): () => void {
  const back = document.activeElement as HTMLElement | null, close = () => { lay.remove(); if (OPEN.get(c.root) === close) OPEN.delete(c.root); c.focus(back?.isConnected ? back : null); };
  const box = h('div.pop-b', { role: 'dialog' }, h('header', null, h('h4.brush', null, title), note && h('small', null, note), h('button.p-x', { 'data-f': '关上', 'aria-label': '关上', onclick: close }, icon('close')))), lay = h('div.pop', { onclick: (e: Event) => { if (e.target === lay) close(); } }, box);
  OPEN.get(c.root)?.(); box.append(h('div.scroll', null, body(close))); c.root.append(lay); OPEN.set(c.root, close); requestAnimationFrame(() => c.focus(box.querySelector<HTMLElement>('.scroll [data-f]') ?? box.querySelector<HTMLElement>('[data-f]'))); return close;
}
const OPEN = new WeakMap<HTMLElement, () => void>();
/** 放进 PanelView.key：有浮层时 Esc 先关浮层 */
export const popKey = (c: PanelCtx, code: string) => { const f = OPEN.get(c.root); if (f && (code === 'Escape' || code === 'Backspace' || code === 'KeyK')) { f(); return true; } return !!f && /^(Key[QE]|Bracket(Left|Right)|Page(Up|Down))$/.test(code); };

// ───── 字 ─────
export const tierText = (t: number) => `${cn(Math.max(1, Math.round(t)))}阶`;
export const roman = (n: number) => ['', '一', '二', '三', '四', '五', '六'][n] ?? String(n);
export const GEAR_NAME = { rod: '竿', reel: '轮', line: '弦', hook: '钩' } as const;
export const RANK = ['未见', '识名', '看清招式', '得魄', '魄二阶', '魄三阶'];
export const RARITY = ['', '常见', '少见', '稀有', '珍奇', '传说'];
export const regionName = (r: RegionId) => REGIONS[r]?.name ?? r;
/** 纸面上用的流派色（theme.ts 的 SCHOOL 是给深色画面用的，太浅） */
export const schoolInk = (s: SchoolId) => ({ bengshan: '#b23a24', liushui: '#1f7488', jinglei: '#6247a8', shuangtian: '#33779c', bailin: '#2f7a4c', chengfeng: '#5a7d2e', tiangong: '#8f6418', zhiyin: '#a63d6b' })[s];
export const schoolName = (s: SchoolId) => registry.schools.get(s)?.name ?? s;
export const schoolTag = (s: SchoolId | 'any' | undefined, text?: string) => (s && s !== 'any' ? h('span.sch', { style: { '--sc': schoolInk(s) } }, icon(s), text ?? schoolName(s)) : h('span.sch.any', null, text ?? '各派通用'));
export const hoursText = (a: number, b: number) => { const f = (x: number) => { const t = Math.round((((x % 24) + 24) % 24) * 60); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }; return `${f(a)} ~ ${b === 24 ? '24:00' : f(b)}`; };
