/** 界面组件库：所有面板共用。 */
import './px';
import { Close } from './page';
import { Sticker } from './sticker';
export { Sticker } from './sticker';
export { Page, SideTab, InfoRow, Keycap, Burst, Rays, Dots, Num } from './page';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { BeastInst, Element, ItemStack, Rarity, StatKey, StatMods, ActiveSlot, Wear } from '../../shared/types';
import { ELEMENT_INFO, FAMILY_INFO, RARITY_INFO, STAT_NAME } from '../../shared/data/elements';
import { getItem, getSpecies } from '../../shared/data';
import { armOf, wearOf } from '../../shared/wear';
import { itemIcon } from '../render/icons';
import { beastPortrait, gearKey, gearPortrait } from '../render/portrait';

type Kids = { children?: ComponentChildren };
export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

// ── 悬浮提示（全局唯一，挂在 <TipLayer/>） ──
const tip = signal<{ x: number; y: number; body: ComponentChildren } | null>(null);
export const hideTip = () => { tip.value = null; };
export function TipLayer() { const t = tip.value, r = useRef<HTMLDivElement>(null); useEffect(() => { const e = r.current; if (!e || !t) return; const b = e.getBoundingClientRect(); e.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, t.x + 16)) + 'px'; e.style.top = Math.max(6, Math.min(innerHeight - b.height - 6, t.y + 12)) + 'px'; }); return t ? <div class="tip" ref={r} style={{ left: t.x, top: t.y }}>{t.body}</div> : null; }
/** 给任意元素加提示：<div {...tipProps(() => <...>)}>。触屏长按显示 */
export function tipProps(body: () => ComponentChildren): Record<string, any> {
  return { onPointerMove: (e: any) => { if (e.pointerType === 'mouse') tip.value = { x: e.clientX, y: e.clientY, body: body() }; }, onPointerLeave: hideTip, onPointerDown: (e: any) => { if (e.pointerType !== 'mouse') { const { clientX: x, clientY: y } = e; const t = setTimeout(() => { tip.value = { x, y, body: body() }; }, 350); const up = () => { clearTimeout(t); setTimeout(hideTip, 1600); removeEventListener('pointerup', up); }; addEventListener('pointerup', up); } else hideTip(); } };
}
// ── 面板与控件 ──
export function Panel({ title, sub, tabs, onClose, children, width, right, class: c, bodyClass }: Kids & { title: string; sub?: ComponentChildren; tabs?: ComponentChildren; right?: ComponentChildren; onClose: () => void; width?: number; class?: string; bodyClass?: string }) {
  return <section class={cx('panel', c)} style={width ? { width: `min(${width}px, var(--pw))` } : undefined} role="dialog" aria-label={title}><header><h2>{title}</h2>{sub && <span class="mute">{sub}</span>}{tabs}<span class="sp" />{right}<Close onClose={onClose} /></header><div class={cx('body', bodyClass)}>{children}</div></section>;
}
export function Btn({ children, kind, sm, onClick, disabled, title, class: c }: Kids & { kind?: 'pri' | 'red' | 'ghost'; sm?: boolean; onClick?: (e: MouseEvent) => void; disabled?: boolean; title?: string; class?: string }) { return <button class={cx('btn', kind, sm && 'sm', c)} disabled={disabled} title={title} onClick={onClick as any}>{children}</button>; }
export function Tabs<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (v: T) => void }) { return <div class="tabs" role="tablist">{items.map(([k, n]) => <button key={k} role="tab" aria-selected={k === value} class={k === value ? 'act' : ''} onClick={() => onChange(k)}>{n}</button>)}</div>; }
export function Bar({ v, max = 1, color = 'var(--jade)', h = 8, label }: { v: number; max?: number; color?: string; h?: number; label?: ComponentChildren }) { return <div class="bar" style={{ height: h }}><i style={{ background: color, transform: `scaleX(${Math.max(0, Math.min(1, v / (max || 1)))})` }} />{label && <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 11, lineHeight: 1 }}>{label}</span>}</div>; }
export function Stepper({ v, set, min = 1, max = 99 }: { v: number; set: (n: number) => void; min?: number; max?: number }) { const c = (n: number) => set(Math.max(min, Math.min(max, n))); return <span class="row" style={{ gap: 4 }}><Btn sm onClick={() => c(v - 1)} disabled={v <= min}>−</Btn><b style={{ minWidth: 30, textAlign: 'center' }}>{v}</b><Btn sm onClick={() => c(v + 1)} disabled={v >= max}>+</Btn><Btn sm onClick={() => c(max)}>最大</Btn></span>; }
const ask = signal<{ text: string; ok: () => void; yes: string; input?: string; max?: number } | null>(null); const askVal = signal('');
export const confirmAsk = (text: string, ok: () => void, yes = '确定') => { ask.value = { text, ok, yes }; };
export function cancelAsk() { if (!ask.peek()) return false; ask.value = null; return true; }
export const promptAsk = (text: string, init: string, ok: (v: string) => void, max = 32) => { askVal.value = init; ask.value = { text, yes: '确定', input: init, max, ok: () => ok(askVal.value.trim()) }; };
export function ConfirmLayer() { const a = ask.value; if (!a) return null; const done = (y: boolean) => { ask.value = null; if (y) a.ok(); }; return <div class="on" style={{ position: 'fixed', inset: 0, background: '#0008', zIndex: 70, display: 'grid', placeItems: 'center' }} onClick={() => done(false)}><div class="card" style={{ width: 'min(360px,90vw)', background: 'var(--milk)' }} onClick={e => e.stopPropagation()}><p style={{ margin: '4px 0 14px', whiteSpace: 'pre-wrap' }}>{a.text}</p>{a.input !== undefined && <input class="input" ref={e => { if (e && !e.dataset.on) { e.dataset.on = '1'; e.focus(); e.select(); } }} style={{ marginBottom: 14 }} value={askVal.value} maxLength={a.max} onInput={e => { askVal.value = (e.target as HTMLInputElement).value; }} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') done(true); }} />}<div class="row" style={{ justifyContent: 'flex-end' }}><Btn kind="ghost" onClick={() => done(false)}>取消</Btn><Btn kind="pri" onClick={() => done(true)}>{a.yes}</Btn></div></div></div>; }

// ── 元素/稀有度/属性 ──
// 在浅底上保留元素色相，并保证字色足够深。
export const inkTint = (color: string) => `color-mix(in srgb, ${color} 36%, var(--ink))`;
export const rColor = (r: Rarity | number | undefined) => ['#514b73', '#087250', '#1062a2', '#6637ae', '#914500'][(r ?? 1) - 1] ?? '#514b73';
export function ElTag({ el, sm }: { el: Element; sm?: boolean }) { const i = ELEMENT_INFO[el]; return <span class="tag" style={{ background: i.soft, color: 'var(--ink)', padding: sm ? '0 5px' : undefined }}>{i.name}</span>; }
export function FamTag({ f }: { f: keyof typeof FAMILY_INFO }) { return <span class="tag" style={{ border: `1px solid ${FAMILY_INFO[f].color}`, background: FAMILY_INFO[f].color, color: 'var(--ink)' }}>{FAMILY_INFO[f].name}</span>; }
export function RarTag({ r }: { r: Rarity }) { return <span class="tag" style={{ color: rColor(r), border: `1px solid ${rColor(r)}` }}>{RARITY_INFO[r].name}</span>; }
const FLAT = new Set<StatKey>(['heatRes', 'coldRes']);
export const statText = (k: StatKey, v: number) => `${STAT_NAME[k] ?? k} ${v > 0 ? '+' : ''}${k === 'ultDur' ? v + ' 秒' : FLAT.has(k) ? v + '℃' : Math.round(v * 1000) / 10 + '%'}`;
export function Stats({ s }: { s: StatMods }) { return <div class="row wrap" style={{ gap: '2px 12px' }}>{(Object.entries(s) as [StatKey, number][]).filter(([, v]) => v).map(([k, v]) => <span key={k} class={(v > 0) === (k !== 'dmgTaken') ? 'good' : 'bad'}>{statText(k, v)}</span>)}</div>; }

// ── 物品 ──
export function ItemIcon({ id, size = 42 }: { id: string; size?: number }) { const src = itemIcon(id); return src ? <Sticker src={src} size={size} /> : <span style={{ width: size, height: size, display: 'grid', placeItems: 'center', fontSize: size * 0.42, color: rColor(getItem(id)?.rarity) }}>{getItem(id)?.name[0] ?? '？'}</span>; }
export function ItemTip({ id, q, extra }: { id: string; q?: number; extra?: ComponentChildren }) { const d = getItem(id); if (!d) return <span>{id}</span>; const f = d.food; return <div><h4 style={{ color: rColor(d.rarity) }}>{d.name}{q && q > 1 ? ` · ${RARITY_INFO[q as Rarity].name}品` : ''}</h4><div class="mute">{d.desc}</div>{f && <div class="good">{[f.hunger && `饱食 +${f.hunger}`, f.hp && `生命 +${f.hp}`, f.sp && `灵力 +${f.sp}`].filter(Boolean).join(' · ')}</div>}{f?.buff && <div><b class="gold">{f.buff.name}</b> {Math.round(f.buff.dur / 60 * 10) / 10} 分钟{f.buff.stats && <Stats s={f.buff.stats} />}</div>}{d.value > 0 && <div class="mute">售价 {d.value} 灵玉</div>}{extra}</div>; }
export function Slot({ s, size = 54, sel, onClick, onContext, extra, label, dim }: { s: ItemStack | null | undefined; size?: number; sel?: boolean; onClick?: (e: MouseEvent) => void; onContext?: (e: MouseEvent) => void; extra?: ComponentChildren; label?: string; dim?: boolean }) {
  const d = s ? getItem(s.id) : undefined;
  return <div class={cx('slot', sel && 'sel')} data-r={d?.rarity} style={{ width: size, height: size, opacity: dim ? 0.4 : 1 }} onClick={onClick as any} onContextMenu={e => { e.preventDefault(); onContext?.(e as any); }} {...(s ? tipProps(() => <ItemTip id={s.id} q={s.q} extra={extra} />) : {})}>{s && <ItemIcon id={s.id} size={size * 0.78} />}{s && s.n > 1 && <span class="n">{s.n}</span>}{s?.q && s.q > 1 ? <span style={{ position: 'absolute', left: 4, top: 0, color: rColor(s.q), fontSize: 11 }}>{'◆'.repeat(s.q - 1)}</span> : null}{label && <span class="mute" style={{ position: 'absolute', left: 4, top: 1, fontSize: 11 }}>{label}</span>}</div>;
}
/** 材料需求行：have/need */
export function Cost({ list, have }: { list: { id: string; n: number }[]; have: (id: string) => number }) { return <div class="row wrap" style={{ gap: 10 }}>{list.map(c => { const h = have(c.id); return <span key={c.id} class="row" style={{ gap: 4 }} {...tipProps(() => <ItemTip id={c.id} />)}><ItemIcon id={c.id} size={26} /><span class={h >= c.n ? '' : 'bad'}>{getItem(c.id)?.name} {h}/{c.n}</span></span>; })}</div>; }

// ── 灵兽 ──
const cache = new Map<string, string>();
function useImg(key: string, load: () => Promise<string>, defer = false) {
  const [v, set] = useState(cache.get(key) ?? '');
  useEffect(() => {
    const c = cache.get(key); if (c) { set(c); return; }
    let on = true, timer = 0; set('');
    const start = () => load().then(u => { if (u) cache.set(key, u); if (on) set(u); }).catch(() => {});
    // 快速扫过候选时，避免把未见过的装备全排进 WebGL 出图队列。定住或命中缓存立即显示。
    if (defer) timer = window.setTimeout(start, 120); else start();
    return () => { on = false; clearTimeout(timer); };
  }, [key,defer]);
  return v;
}
/** dim=未曾得见：只显剪影，且不透露名字 */
export function BeastPic({ sp, shiny, size = 54, dim, face }: { face?: boolean; sp: string; shiny?: boolean; size?: number; dim?: boolean }) { const src = useImg(`${face ? 'face' : 'b'}:${sp}:${dim ? 'd' : shiny ? 1 : 0}`, () => beastPortrait(sp, shiny, dim, face)), d = getSpecies(sp); return <div class="portrait" style={{ width: size, height: size }}>{src ? <Sticker src={src} size={size} alt={dim ? '未见' : d?.name ?? ''} /> : <svg class="ph" viewBox="0 0 10 10" width="100%" height="100%" aria-hidden="true"><text x="5" y="6.6" text-anchor="middle" fill="currentColor" style={{ font: '4.4px var(--title)' }}>{dim ? '？' : d?.name[0]}</text></svg>}</div>; }
/** 幻化装备的图。兵位传 wear（身上穿的）就照手里那把画：完整实物外叠灵兽光刃；不传是它原来那种兵形，图鉴用 */
export function GearPic({ sp, slot, shiny, size = 54, defer, wear }: { sp: string; slot: ActiveSlot; shiny?: boolean; size?: number; defer?: boolean; wear?: Wear }) { const hand = slot === 'weapon' && wear ? { type: armOf(wear), tier: wearOf(wear.hand)?.tier ?? 0, bare: !wearOf(wear.hand) } : undefined, src = useImg(gearKey(sp, slot, shiny, hand), () => gearPortrait(sp, slot, shiny, hand), defer); return <div class="portrait" style={{ width: size, height: size }}>{src ? <Sticker src={src} size={size} alt="" /> : <span class="mute">{getSpecies(sp)?.forms[slot].name[0]}</span>}</div>; }
export const beastName = (b: BeastInst) => b.nick || getSpecies(b.sp)?.name || b.sp;
