/** 经营类面板的公共件：实体订阅、材料统计、拖拽、右键菜单、抽屉、灵兽挑选。样式见 live.css，均限定在 .ec 之下。 */
import './live.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { App } from '../../../app';
import type { CEnt } from '../../../state';
import type { EntView } from '../../../../shared/protocol';
import type { BeastInst, IconShape, ItemCat, ItemDef, ItemStack, WorkKind } from '../../../../shared/types';
import { BUILDINGS, getBuilding, getItem, getSpecies, getTech, getTrait, RECIPES, TECHS } from '../../../../shared/data';
import { ELEMENT_INFO, RARITY_INFO, WORK_INFO } from '../../../../shared/data/elements';
import { shapeIcon } from '../../../render/icons';
import { BeastPic, beastName, Btn, cx, ItemIcon, ItemTip, rColor, Stats, tipProps } from '../../kit';
import { Ico } from '../../icons';
import { beat, touch, vw } from '../../local';

export interface P { app: App; data?: any; id?: number; close: () => void }
type Kids = { children?: ComponentChildren };
export type Stack = ItemStack | null;

// ───── 订阅 ─────
/** 设施实体的实时视图；被拆除或离开视野后为 undefined */
export function useEnt(app: App, id?: number): EntView | undefined {
  const [, up] = useState(0);
  useEffect(() => { if (id === undefined) return; const f = (e: CEnt) => { if (e.id === id) up(n => n + 1); }, off = [app.store.on('upd', f), app.store.on('add', f), app.store.on('del', f)]; return () => off.forEach(o => o()); }, [id]);
  return id === undefined ? undefined : app.store.ents.get(id)?.v;
}
/** 以服务器最近一次同步为基准的本地流逝秒数：v 变化即归零 */
export function useSince(v: unknown): number { const at = useRef({ v, t: performance.now() }); if (at.current.v !== v) at.current = { v, t: performance.now() }; void beat.value; return (performance.now() - at.current.t) / 1000; }
/** 灵兽唯一编号 → 个体 */
export const useBeast = (app: App, uid?: string) => { const l = app.store.beasts.value; return uid ? l.find(b => b.uid === uid) : undefined; };
export const inRealm = (app: App) => !!app.store.realm.value;
export const myBag = (app: App): Stack[] => app.store.realm.value?.bag ?? app.store.bag.value;
export const narrow = () => vw.value <= 720;
/** 时长的说法：3 秒、11 分、29 分 25 秒、1 小时 7 分 */
export const dur = (s: number) => { const t = Math.max(1, Math.round(s)), m = Math.floor(t / 60); return t < 60 ? `${t} 秒` : t < 3600 ? `${m} 分${t % 60 ? ` ${t % 60} 秒` : ''}` : `${Math.floor(m / 60)} 小时${m % 60 ? ` ${m % 60} 分` : ''}`; };

// ───── 材料：身上 + 附近箱子 ─────
/** 看过的箱子会记住内容；占用格数没变就继续采信 */
const seen = new Map<string, { used: number; items: Stack[] }>(); const NEAR = 12, seenRev = signal(0);
const boxKey = (app: App, id: number) => `${app.store.info?.key}:${app.store.info?.seed}:${id}`;
export function noteChest(app: App, id: number, items: Stack[]) { seen.set(boxKey(app, id), { used: items.filter(Boolean).length, items }); seenRev.value++; }
export interface Near { /** 身上与已知箱子合计 */ have(id: string): number; /** 其中在箱子里的数量 */ box(id: string): number; /** 附近箱子数 */ chests: number; /** 其中内容未知的 */ blind: number; ok(list: { id: string; n: number }[], k?: number): boolean }
export function useNear(app: App): Near {
  const bag = myBag(app), rev = seenRev.value, slow = Math.floor(beat.value / 12);
  return useMemo(() => {
    const mine = new Map<string, number>(), box = new Map<string, number>(), add = (m: Map<string, number>, l: Stack[]) => { for (const s of l) if (s) m.set(s.id, (m.get(s.id) ?? 0) + s.n); }; add(mine, bag); let chests = 0, blind = 0; const me = app.store.me;
    if (!inRealm(app)) for (const e of app.store.ents.values()) { const v = e.v; if (v.k !== 'bld' || getBuilding(v.def ?? '')?.func.t !== 'chest' || Math.hypot(v.x - me.x, v.z - me.z) > NEAR) continue; const used = Number((v.data as { n?: number } | undefined)?.n ?? 0); chests++; if (!used) continue; const k = seen.get(boxKey(app, v.id)); if (k && k.used === used) add(box, k.items); else blind++; }
    const have = (id: string) => (mine.get(id) ?? 0) + (box.get(id) ?? 0);
    return { have, box: id => box.get(id) ?? 0, chests, blind, ok: (l, k = 1) => l.every(c => have(c.id) >= c.n * k) };
  }, [bag, rev, slow]);
}
/** 最多可做几份 */
export const maxOf = (near: Near, list: { id: string; n: number }[]) => list.reduce((m, c) => Math.min(m, Math.floor(near.have(c.id) / c.n)), 99);
/** 材料清单：逐行列出 现有/所需，箱中另有的单独标注 */
export function Mats({ list, near, k = 1 }: { list: { id: string; n: number }[]; near: Near; k?: number }) {
  return <ul class="mats">{list.map(c => { const h = near.have(c.id), b = near.box(c.id), ok = h >= c.n * k; return <li key={c.id} class={ok ? '' : 'no'} {...tipProps(() => <ItemTip id={c.id} extra={<Source id={c.id} />} />)}><ItemIcon id={c.id} size={30} /><span>{getItem(c.id)?.name ?? c.id}{b > 0 && <em>箱中 {b}</em>}</span><b>{h}<i>/{c.n * k}</i></b></li>; })}</ul>;
}
export const BoxNote = ({ near }: { near: Near }) => near.chests ? <p class="note"><Ico id="chest" size={15} />{near.blind ? `十二步内有 ${near.blind} 只箱子尚未清点，其中的材料也会一并取用` : '附近箱子里的材料会一并取用'}</p> : null;

// ───── 物品资料 ─────
export const CAT: Record<ItemCat, string> = { mat: '材料', food: '灵膳', seed: '种子', tool: '工具', talisman: '契符', potion: '丹药', fert: '灵肥', feed: '饲料', seal: '灵纹刻印', key: '信物', loot: '秘宝', special: '奇珍' };
export const TAG_FEED: Record<string, string> = { grass: '草食', meat: '肉食', fish: '鱼鲜', fruit: '果食', mineral: '矿食', spirit: '灵食' };
export const STATION: Record<string, { name: string; bld: string }> = Object.fromEntries((['workbench', 'furnace', 'cookpot', 'loom', 'alchemy', 'forge', 'assembler', 'research'] as const).map(k => { const b = BUILDINGS.find(x => x.func.t === 'station' && x.func.kind === k && x.id !== 'campfire')!; return [k, { name: b?.name ?? k, bld: b?.id ?? k }]; }));
/** 来路：能制作的说明在哪做，其余交给物品自己的描述 */
export function Source({ id }: { id: string }) { const r = RECIPES.find(x => x.out.id === id); return r ? <div class="mute">可在{r.station === 'hand' ? '手边' : `「${STATION[r.station]?.name ?? r.station}」`}制作{r.tech ? `，需科技「${getTech(r.tech)?.name}」` : ''}</div> : null; }
/** 用途：以它为材料的配方、建筑与科技 */
const usage = new Map<string, string[]>();
export function usesOf(id: string): string[] { let l = usage.get(id); if (!l) { const n = (a: { id: string }[]) => a.some(x => x.id === id); usage.set(id, l = [...new Set([...RECIPES.filter(r => n(r.in)).map(r => getItem(r.out.id)?.name ?? ''), ...BUILDINGS.filter(b => n(b.cost)).map(b => b.name), ...TECHS.filter(t => n(t.cost)).map(t => t.name)])].filter(Boolean)); } return l; }
export const precious = (id: string) => id.startsWith('core_') || id === 'netherpass';
export const usable = (d?: ItemDef) => !!d?.use && d.use !== 'tool';
/** 食物说「食用」，丹药说「服用」 */
export const useName = (d: ItemDef) => d.use === 'eat' && d.food?.hunger ? '食用' : USE[d.use!] ?? '使用';
export const USE: Record<string, string> = { eat: '服用', plant: '播种', throw: '投掷', seal: '刻印', fert: '施肥', learn: '研读', revive: '救起同伴', heal: '敷用', recall: '催动' };
/** 物品详情的事实行 */
export function Facts({ d, q }: { d: ItemDef; q?: number }) {
  const f = d.food, l: [string, ComponentChildren][] = []; if (f?.hunger) l.push(['饱食', `+${f.hunger}`]); if (f?.hp) l.push(['生命', `+${f.hp}`]); if (f?.sp) l.push(['灵力', `+${f.sp}`]);
  if (d.talisman) l.push(['结契倍率', `×${d.talisman.bonus}`]); if (d.feed) l.push(['饲喂', `${TAG_FEED[d.feed.tag] ?? ''} +${d.feed.value}`]); if (d.fert) l.push(['催长', `${Math.round(d.fert.grow * 100) / 100}`], ['品质', `+${Math.round(d.fert.quality * 100) / 100}`]); if (d.learn?.insight) l.push(['悟性', `+${d.learn.insight}`]); if (d.learn?.xp) l.push(['历练', `+${d.learn.xp}`]); if (d.tool) l.push(['器阶', `${d.tool.tier}`], ['挥动', `${d.tool.swing} 秒`]); if (d.value > 0) l.push(['售价', `${d.value} 灵玉`]);
  return <><dl class="facts">{l.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{f?.buff && <div class="buff"><b>{f.buff.name}</b><span class="mute">{Math.round(f.buff.dur / 6) / 10} 分钟{q && q > 1 ? '（品质越高越持久）' : ''}</span><Stats s={f.buff.stats} /></div>}</>;
}
export const rarName = (r?: number) => RARITY_INFO[(r ?? 1) as 1].name;
/** 详情抬头：大图标 + 名称 + 副题 */
export function Head({ id, q, sub, right }: { id: string; q?: number; sub?: ComponentChildren; right?: ComponentChildren }) { const d = getItem(id); return <div class="hd"><span class="big" style={{ borderColor: rColor(d?.rarity) }}><ItemIcon id={id} size={56} /></span><div class="grow"><h3 style={{ color: rColor(d?.rarity) }}>{d?.name ?? id}</h3><p class="mute">{sub ?? `${rarName(d?.rarity)} · ${CAT[d?.cat ?? 'mat']}${q && q > 1 ? ` · ${rarName(q)}品` : ''}`}</p></div>{right}</div>; }

// ───── 布局件 ─────
/** 右侧详情；窄屏时改为底部抽屉，仅在 open 时出现 */
export function Side({ open, onClose, children, class: c }: Kids & { open: boolean; onClose: () => void; class?: string }) {
  if (!narrow()) return <aside class={cx('side', c)}>{children}</aside>;
  return open ? <div class="sheet" onClick={e => { if (e.target === e.currentTarget) onClose(); }}><aside class={cx('side', c)}><button class="grab" onClick={onClose} aria-label="收起"><i /></button>{children}</aside></div> : null;
}
export function Empty({ icon, title, children }: Kids & { icon: string; title: string }) { return <div class="empty"><Ico id={icon} size={38} w={1.2} /><b>{title}</b>{children && <p>{children}</p>}</div>; }
/** 图形分类按钮 */
export function Cats<T extends string>({ items, value, onChange }: { items: [T, string, IconShape, string, string][]; value: T; onChange: (v: T) => void }) { return <div class="cats" role="tablist">{items.map(([k, n, s, a, b]) => <button key={k} role="tab" aria-selected={k === value} class={k === value ? 'act' : ''} onClick={() => onChange(k)}><img src={shapeIcon(s, a, b)} width={24} height={24} alt="" /><span>{n}</span></button>)}</div>; }
export function Chip({ on, onClick, children, title }: Kids & { on: boolean; onClick: () => void; title?: string }) { return <button class={cx('chip', on && 'on')} aria-pressed={on} title={title} onClick={onClick}>{children}</button>; }
/** 环形进度 */
export function Ring({ v, size = 54, w = 3, color = 'var(--jade)', children }: Kids & { v: number; size?: number; w?: number; color?: string }) { const r = (size - w) / 2, c = Math.PI * 2 * r; return <span class="ring" style={{ width: size, height: size }}><svg width={size} height={size} aria-hidden="true"><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#0007" stroke-width={w} /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} stroke-width={w} stroke-linecap="round" stroke-dasharray={`${c * Math.max(0, Math.min(1, v))} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /></svg>{children}</span>; }
/** 工种等级刻度 */
export const Pips = ({ n, max = 5 }: { n: number; max?: number }) => <span class="pips" aria-label={`${n} 级`}>{Array.from({ length: Math.max(max, n) }, (_, i) => <i key={i} class={i < n ? 'on' : ''} />)}</span>;
/** 数量选择：滑杆 + 增减 */
export function Amount({ v, set, max, min = 1 }: { v: number; set: (n: number) => void; max: number; min?: number }) { const c = (n: number) => set(Math.max(min, Math.min(max, Math.round(n) || min))); return <div class="amount"><button onClick={() => c(v - 1)} disabled={v <= min} aria-label="减少">−</button><input type="range" min={min} max={Math.max(min, max)} value={v} disabled={max <= min} style={{ '--v': `${max > min ? (v - min) / (max - min) * 100 : 0}%` } as any} onInput={e => c(+(e.target as HTMLInputElement).value)} aria-label="数量" /><button onClick={() => c(v + 1)} disabled={v >= max} aria-label="增加">+</button><b>{v}</b></div>; }

// ───── 右键菜单 ─────
export interface MenuItem { t: string; f: () => void; red?: boolean; off?: boolean; key?: string }
const menu = signal<{ x: number; y: number; items: MenuItem[] } | null>(null);
export const openMenu = (e: { clientX: number; clientY: number }, items: MenuItem[]) => { menu.value = items.length ? { x: e.clientX, y: e.clientY, items } : null; };
function MenuPop() {
  const m = menu.value, r = useRef<HTMLDivElement>(null);
  useEffect(() => { const e = r.current; if (!m || !e) return; const b = e.getBoundingClientRect(); e.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, m.x)) + 'px'; e.style.top = Math.max(6, Math.min(innerHeight - b.height - 6, m.y)) + 'px'; });
  useEffect(() => { if (!m) return; const f = (e: Event) => { if (!r.current?.contains(e.target as Node)) menu.value = null; }, k = (e: KeyboardEvent) => { if (e.code === 'Escape') { menu.value = null; e.stopImmediatePropagation(); e.preventDefault(); } }; addEventListener('pointerdown', f, true); addEventListener('keydown', k, true); return () => { removeEventListener('pointerdown', f, true); removeEventListener('keydown', k, true); }; }, [m]);
  useEffect(() => () => { menu.value = null; }, []);
  return m && <div class="ec ctx" ref={r} style={{ left: m.x, top: m.y }} role="menu">{m.items.map(i => <button key={i.t} role="menuitem" class={cx(i.red && 'red')} disabled={i.off} onClick={() => { menu.value = null; i.f(); }}><span>{i.t}</span>{i.key && !touch.value && <em>{i.key}</em>}</button>)}</div>;
}

// ───── 拖拽：格子带 data-dz="区:序号"，鼠标即拖，触屏长按后拖 ─────
const drag = signal<{ from: string; id: string; n: number; x: number; y: number } | null>(null); const over = signal('');
/** 返回 onPointerDown 处理器工厂；drop 收到起止格与松手事件 */
export function useDrag(drop: (from: string, to: string | null, e: PointerEvent) => void) {
  const cb = useRef(drop); cb.current = drop; useEffect(() => () => { drag.value = null; over.value = ''; }, []);
  return (from: string, s: Stack | undefined) => (e: PointerEvent) => {
    if (!s || e.button !== 0) return; const x0 = e.clientX, y0 = e.clientY, tap = e.pointerType !== 'mouse'; let live = false, dead = false;
    const at = (v: PointerEvent) => (document.elementFromPoint(v.clientX, v.clientY)?.closest('[data-dz]') as HTMLElement | null)?.dataset.dz ?? '';
    const start = (x: number, y: number) => { live = true; drag.value = { from, id: s.id, n: s.n, x, y }; }, timer = tap ? setTimeout(() => { if (!dead) { start(x0, y0); navigator.vibrate?.(12); } }, 260) : 0;
    const mv = (v: PointerEvent) => { const d = Math.hypot(v.clientX - x0, v.clientY - y0); if (!live) { if (d < 6) return; if (tap) return end(); start(v.clientX, v.clientY); } drag.value = { ...drag.value!, x: v.clientX, y: v.clientY }; const z = at(v); if (z !== over.value) over.value = z; };
    const tm = (v: TouchEvent) => { if (live) v.preventDefault(); };
    const up = (v: PointerEvent) => { const was = live; end(); if (!was) return; const z = at(v), out = !(document.elementFromPoint(v.clientX, v.clientY)?.closest('.panel')); const eat = (c: Event) => c.stopPropagation(); addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 40); if (z !== from && (z || out)) cb.current(from, z || null, v); };
    const end = () => { dead = true; live = false; clearTimeout(timer); drag.value = null; over.value = ''; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', end); removeEventListener('touchmove', tm); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', end); addEventListener('touchmove', tm, { passive: false });
  };
}
function Ghost() { const d = drag.value; return d && <div class="ec ghost" style={{ transform: `translate(${d.x - 26}px,${d.y - 26}px)` }}><ItemIcon id={d.id} size={44} />{d.n > 1 && <b>{d.n}</b>}</div>; }
/** 面板之外的浮层；.panel 带 transform，浮层不能放进面板里 */
export const Over = () => <><MenuPop /><Ghost /></>;

/** 物品格：支持拖拽、悬浮说明、品质角标 */
export function Cell({ s, dz, size = 54, sel, dim, label, mark, tip, onDown, class: c, ...on }: { s: Stack | undefined; dz?: string; size?: number; sel?: boolean; dim?: boolean; label?: ComponentChildren; mark?: ComponentChildren; tip?: () => ComponentChildren; onDown?: (e: PointerEvent) => void; class?: string; key?: string | number; onClick?: (e: MouseEvent) => void; onDblClick?: (e: MouseEvent) => void; onContextMenu?: (e: MouseEvent) => void }) {
  const d = s ? getItem(s.id) : undefined, t = s ? tipProps(() => <ItemTip id={s.id} q={s.q} extra={tip?.()} />) : {} as Record<string, any>;
  return <div class={cx('slot', sel && 'sel', dz && over.value === dz && 'over', drag.value?.from === dz && dz && 'lift', c)} data-dz={dz} data-r={d?.rarity} style={{ width: size, height: size, opacity: dim ? .28 : undefined }} {...(on as any)} onContextMenu={e => { e.preventDefault(); on.onContextMenu?.(e as any); }} onPointerMove={t.onPointerMove} onPointerLeave={t.onPointerLeave} onPointerDown={(e: any) => { t.onPointerDown?.(e); onDown?.(e); }}>
    {s && <ItemIcon id={s.id} size={Math.round(size * .78)} />}{s && s.n > 1 && <span class="n">{s.n}</span>}{s?.q && s.q > 1 ? <span class="q" style={{ color: rColor(s.q) }}>{'◆'.repeat(s.q - 1)}</span> : null}{label !== undefined && <span class="k">{label}</span>}{mark}</div>;
}

// ───── 灵兽挑选 ─────
export const busyOf = (app: App, b: BeastInst): string | null => {
  if ((b.wound ?? 0) > 0) return '灵伤'; if (b.at?.startsWith('bld:')) return '驻守中'; const pr = app.store.presets.value[app.store.profile.value?.preset ?? 0]; return pr && Object.values(pr).includes(b.uid) ? '在阵' : null;
};
export const sexMark = (b: BeastInst) => <span style={{ color: b.sex ? '#8cc4ff' : '#ff9db4' }} title={b.sex ? '雄' : '雌'}>{b.sex ? '♂' : '♀'}</span>;
export const TraitTags = ({ b }: { b: BeastInst }) => <span class="row wrap" style={{ gap: 4 }}>{[...b.traits, ...(b.mut ? [b.mut] : [])].map(t => { const d = getTrait(t); return d && <span key={t} class="tag tr" style={{ color: rColor(d.rarity) }} {...tipProps(() => <><h4 style={{ color: rColor(d.rarity) }}>{d.name}</h4>{d.desc}</>)}>{d.name}</span>; })}</span>;
export const WorkTag = ({ w, n }: { w: WorkKind; n: number }) => <span class="wk">{WORK_INFO[w].name}<b>{n}</b></span>;
/** 灵兽卡片列表：rank 决定次序，note 为右侧说明；不可用者置灰沉底 */
export function BeastList({ app, pick, sel, rank, note, block, empty, filter }: { app: App; pick: (b: BeastInst) => void; sel?: string; rank?: (b: BeastInst) => number; note?: (b: BeastInst) => ComponentChildren; block?: (b: BeastInst) => string | null; filter?: (b: BeastInst) => boolean; empty?: ComponentChildren }) {
  const all = app.store.beasts.value, why = block ?? (b => busyOf(app, b)), l = all.filter(b => !filter || filter(b)).map(b => ({ b, off: why(b), k: rank?.(b) ?? b.lv })).sort((x, y) => +!!x.off - +!!y.off || y.k - x.k || y.b.lv - x.b.lv);
  if (!l.length) return <>{empty ?? <Empty icon="beasts" title={all.length ? '没有合适的灵兽' : '尚未结识灵兽'}>{all.length ? '换个筛选条件，或去别的世界寻访。' : '带上契符，把野兽打到虚弱，出现「收服」时投出，便有机会结契。'}</Empty>}</>;
  return <div class="blist">{l.slice(0, 80).map(({ b, off }) => <button key={b.uid} class={cx(sel === b.uid && 'act', off && 'off')} disabled={!!off} onClick={() => pick(b)}><BeastPic sp={b.sp} shiny={b.shiny} size={46} /><span class="nm"><b>{beastName(b)}{sexMark(b)}</b><em>{b.lv} 级 · {ELEMENT_INFO[getSpecies(b.sp)?.element ?? 'wood'].name}{b.shiny ? ' · 异色' : ''}</em></span><span class="nt">{off ? <i>{off}</i> : note?.(b)}</span></button>)}</div>;
}
/** 属性条：名称、数值、条 */
export function Meter({ name, v, max = 100, color, text }: { name: string; v: number; max?: number; color: string; text?: string }) { return <div class="meter"><span>{name}</span><div class="bar"><i style={{ background: color, transform: `scaleX(${Math.max(0, Math.min(1, v / (max || 1)))})` }} /></div><b>{text ?? Math.round(v)}</b></div>; }
export { Btn };
