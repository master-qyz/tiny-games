/** 右下灵阵环（四幻技/灵纹/真身/合体技）、下方快捷栏、触屏按键。环的布局与灵阵面板一致：上兵 右翼 下器 左甲，纹位居斜角，阵眼居中。 */
import { useMemo } from 'preact/hooks';
import type { App } from '../../app';
import type { PressKey } from '../../contract';
import type { ActiveSlot, CompiledSkill, Element, LoadoutSlot, SkillKey, WeaponType } from '../../../shared/types';
import { ACTIVE_SLOTS, RUNE_LINKS, RUNE_SLOTS } from '../../../shared/types';
import { ELEMENT_INFO, SLOT_INFO } from '../../../shared/data/elements';
import { getItem, getSpecies } from '../../../shared/data';
import { WEAPONS } from '../../../shared/data/weapons';
import { ULT_MAX } from '../../../shared/constants';
import { BeastPic, cx, ElTag, GearPic, ItemIcon, ItemTip, tipProps } from '../kit';
import { Ico, Key } from '../icons';
import { compact, touch } from '../local';

export const press = (app: App, k: PressKey, down: boolean) => app.ctl.press?.(k, down);
const hold = (app: App, k: PressKey) => ({
  onPointerDown: (e: any) => { e.preventDefault(); e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); press(app, k, true); (e.currentTarget as HTMLElement).classList.add('down'); },
  onPointerUp: (e: any) => { press(app, k, false); (e.currentTarget as HTMLElement).classList.remove('down'); }, onPointerCancel: (e: any) => { press(app, k, false); (e.currentTarget as HTMLElement).classList.remove('down'); }, onContextMenu: (e: any) => e.preventDefault(),
});
/** 当前阵谱：槽位 -> 灵兽 */
export function lineup(app: App): Partial<Record<LoadoutSlot, { sp: string; shiny: boolean }>> {
  const s = app.store, lo = s.presets.value[s.profile.value?.preset ?? 0] ?? {}, by = new Map(s.beasts.value.map(b => [b.uid, b])), out: ReturnType<typeof lineup> = {};
  for (const k in lo) { const b = by.get(lo[k as LoadoutSlot]!); if (b) out[k as LoadoutSlot] = { sp: b.sp, shiny: b.shiny }; } return out;
}
export function SkillTip({ s, k }: { s: CompiledSkill; k: SkillKey }) { return <div><h4>{s.name}</h4><div class="row" style={{ gap: 6 }}><ElTag el={s.element} sm /><span class="mute">冷却 {Math.round(s.cd * 10) / 10} 秒　灵力 {Math.round(s.cost)}</span></div>{s.lines.slice(0, 7).map((l, i) => <div key={i} style={{ marginTop: 3 }}><b class="gold">{l.from}</b>　{l.text}</div>)}{k === 'combo' && <div class="mute">合体技</div>}</div>; }
/** 冷却/灵力遮罩：只有它随每刻刷新，图标不重绘 */
function Shade({ app, k, cost }: { app: App; k: SkillKey; cost: number }) {
  const v = app.store.vit.value, cd = v?.cd[k], left = cd?.[0] ?? 0, poor = !!v && v.sp < cost;
  return <>{left > 0 && <span class="cd" style={{ '--k': Math.min(1, left / (cd![1] || left)) }}>{left >= 1 ? Math.ceil(left) : left.toFixed(1)}</span>}{left <= 0 && poor && <span class="poor" title="灵力不足" />}</>;
}
function Node({ app, slot, tk }: { app: App; slot: ActiveSlot; tk?: boolean }) {
  const s = app.store, c = s.loadout.value?.compiled.skills[slot], open = s.loadout.value?.slots.includes(slot), who = lineup(app)[slot], el = c?.element, key = slot === 'weapon' ? '右键' : SLOT_INFO[slot].key!;
  const pic = useMemo(() => who ? <GearPic sp={who.sp} slot={slot} shiny={who.shiny} size={tk ? 50 : 52} /> : null, [who?.sp, who?.shiny, slot, tk]);
  return <div class={cx('node on', 'n-' + slot, !c && 'empty', !open && 'locked')} style={{ '--c': el ? ELEMENT_INFO[el].color : 'var(--line)' }} {...(tk ? hold(app, slot) : { onClick: () => app.ui.open('array'), ...(c ? tipProps(() => <SkillTip s={c} k={slot} />) : {}) })}>
    {pic ?? <span class="ph">{open ? SLOT_INFO[slot].name : <Ico id="lock" size={18} />}</span>}{c && <Shade app={app} k={slot} cost={c.cost} />}{!tk && <span class="kc">{key}</span>}
  </div>;
}
function Core({ app, tk }: { app: App; tk?: boolean }) {
  const s = app.store, v = s.vit.value, who = lineup(app).core, ult = s.loadout.value?.compiled.ult, open = s.loadout.value?.slots.includes('core'), k = Math.min(1, (v?.ult ?? 0) / ULT_MAX), on = v?.ultLeft, C = 2 * Math.PI * 33;
  const pic = useMemo(() => who ? <BeastPic sp={who.sp} shiny={who.shiny} size={tk ? 46 : 54} /> : null, [who?.sp, who?.shiny, tk]);
  return <div class={cx('core on', ult && k >= 1 && !on && 'full', !!on && 'live', !ult && 'empty')} style={{ '--c': who ? ELEMENT_INFO[getSpecies(who.sp)?.element ?? 'light'].color : 'var(--line)' }} {...(tk ? hold(app, 'ult') : { onClick: () => app.ui.open('array'), ...(ult ? tipProps(() => <div><h4>{ult.def.name}</h4><div class="mute">真气 {Math.floor(v?.ult ?? 0)} / {ULT_MAX}　持续 {ult.def.dur} 秒</div>{ult.def.desc}</div>) : {}) })}>
    <svg viewBox="0 0 72 72"><circle cx="36" cy="36" r="33" class="t" /><circle cx="36" cy="36" r="33" class="x" opacity={on || k > 0.01 ? 1 : 0} stroke-dasharray={`${C * (on ? Math.min(1, on / (ult?.def.dur || 1)) : k)} ${C}`} /></svg>
    {pic ?? <span class="ph">{open ? '眼' : <Ico id="lock" size={16} />}</span>}{on ? <b class="left">{Math.ceil(on)}</b> : null}{!tk && ult && <span class="kc">V</span>}
  </div>;
}
function Combo({ app, tk }: { app: App; tk?: boolean }) {
  const c = app.store.loadout.value?.compiled.combo; if (!c) return null; const i = ELEMENT_INFO[c.element];
  return <div class="combo on" style={{ '--c': i.color }} {...(tk ? hold(app, 'combo') : tipProps(() => <SkillTip s={c} k="combo" />))}><span class="nm">{[...c.name].slice(0, 4).map((x, j) => <b key={j}>{x}</b>)}</span><Shade app={app} k="combo" cost={c.cost} />{!tk && <span class="kc">Z</span>}</div>;
}
const ORDER = { follow: '跟随', attack: '迎敌', gather: '采集', stay: '驻守' } as const;
const RPOS = { r1: [146, 34], r2: [146, 146], r3: [34, 146], r4: [34, 34] } as const;
const ARC = { r1: 'M90 11A79 79 0 0 1 169 90', r2: 'M169 90A79 79 0 0 1 90 169', r3: 'M90 169A79 79 0 0 1 11 90', r4: 'M11 90A79 79 0 0 1 90 11' } as const;
export function Formation({ app }: { app: App }) {
  const s = app.store, lo = s.loadout.value, who = lineup(app), p = s.profile.value; if (!lo || !p) return null; const elOf = (k: LoadoutSlot): Element | undefined => { const w = who[k]; return w && getSpecies(w.sp)?.element; };
  return <div class={cx('ring', !!s.vit.value?.ultLeft && 'ulting')}>
    <svg class="web" viewBox="0 0 180 180"><circle cx="90" cy="90" r="79" class="base" /><circle cx="90" cy="90" r="50" class="in" />{RUNE_SLOTS.map(r => { const e = elOf(r), [a, b] = RUNE_LINKS[r]; return e ? <path key={r} d={ARC[r]} style={{ stroke: ELEMENT_INFO[e].color, opacity: who[a] || who[b] ? 1 : 0.35 }} /> : null; })}</svg>
    {RUNE_SLOTS.map(r => { const w = who[r], open = lo.slots.includes(r); return <span key={r} class={cx('rune', !w && 'empty')} style={{ left: RPOS[r][0] / 1.8 + '%', top: RPOS[r][1] / 1.8 + '%', '--c': w ? ELEMENT_INFO[getSpecies(w.sp)!.element].color : 'var(--line)' }}>{w ? <BeastPic sp={w.sp} shiny={w.shiny} size={26} /> : open ? '纹' : ''}</span>; })}
    {ACTIVE_SLOTS.map(k => <Node key={k} app={app} slot={k} />)}<Core app={app} /><Combo app={app} />
    {(who.f1 || who.f2) && <div class="orders"><Key k="G" sm />随行：{ORDER[app.ctl.hud.cmd.value]}</div>}<div class="preset"><Key k="X" sm /><span>{s.presets.value.map((_, i) => <i key={i} class={i === p.preset ? 'act' : ''} />)}</span>阵谱{'一二三四五'[p.preset] ?? p.preset + 1}</div>
  </div>;
}
/** 触屏：以普攻为圆心的扇形按键 */
export function TouchPad({ app }: { app: App }) {
  const lo = app.store.loadout.value; if (!lo) return null; const b = lo.compiled.basic, hot = app.store.hotSel.value, it = hot >= 0 ? app.store.hot.value[hot] : null;
  return <div class="pad" data-touch-keys data-raw>
    <div class="tb atk on" style={{ '--c': ELEMENT_INFO[b.element].color }} {...hold(app, 'attack')} aria-label="攻击">{it ? <ItemIcon id={it} size={44} /> : <WeaponMark type={b.type} size={40} />}</div>
    {ACTIVE_SLOTS.map(k => <Node key={k} app={app} slot={k} tk />)}<Core app={app} tk /><Combo app={app} tk />
    <div class="tb jump on" {...hold(app, 'jump')} aria-label="跳跃"><Ico id="jump" size={24} /></div><div class="tb dodge on" {...hold(app, 'dodge')} aria-label="闪避"><Ico id="dash" size={24} /></div>
  </div>;
}
const W_PATH: Partial<Record<WeaponType, string>> = {
  sword: 'M20.500 3.500 9 15M20.500 3.500l-1 4L10.800 16.200M20.500 3.500l-4 1L7.800 13.200M5 12l7 7M8 16l-4.500 4.500', greatsword: 'M21 3 10.500 13.500M21 3l-1 6-7 7-5-5 7-7ZM6.500 11.500l6 6M8.500 15.500 3.500 20.500', dagger: 'M19 5l-6 6M19 5l-1 4-3 4-4-4 4-3ZM9.500 10.500l4 4M10.500 13.500 6 18M4 20l2-2', spear: 'M21 3l-1.500 5-3.500-3.500ZM17.500 6.500 3 21M12 9l3 3', hammer: 'M13 3.500l7.500 7.500-4 4L9 7.500ZM12.500 11.500 3.500 20.500', scythe: 'M6 21 15 5M15 5c-4-2.500-9-1.500-12 3 4-1 7.500-.5 10.500 1.500', bow: 'M6 3c9 1 14 6 15 15M6 3l15 15M4 20l9.500-9.500M4 20h4M4 20v-4', gun: 'M3 8h16v4H9l-1.500 5H4l1.500-5H3ZM12 12c0 2-1 3-3 3', staff: 'M15.500 8.500 4 20M17.500 3a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7Z', fist: 'M6 10V7.500a1.500 1.500 0 0 1 3 0V10M9 9V6a1.500 1.500 0 0 1 3 0v3M12 9V6.500a1.500 1.500 0 0 1 3 0V10M15 9.500V8a1.500 1.500 0 0 1 3 0v5.500c0 3.500-2.300 6-6 6s-6-2.500-6-6V10', whip: 'M4 20l4-4M8 16c-2-6 8-3 6-8-1.500-4 4-5 6.500-3', fan: 'M12 20 3.500 9c5-4.500 12-4.500 17 0ZM12 20V5.800M12 20 7.500 6.800M12 20l4.500-13.200', ring: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16ZM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z', umbrella: 'M12 3v16a2 2 0 0 0 4 0M3 12a9 9 0 0 1 18 0c-1.500-1.500-4.500-1.500-6 0-1.500-1.500-4.500-1.500-6 0-1.500-1.500-4.500-1.500-6 0Z', lute: 'M13.500 10.500 20 4M18 3l3 3M5 13c1.500-2 5-1.500 5.500-3.500 2-1 5 2 4 4-2 .5-1.500 4-3.500 5.500S3 21 3 18s1-3.500 2-5Z', cannon: 'M4 14 17 5l3.500 5L8 18.500ZM7 15.500a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
};
export function WeaponMark({ type, size = 24 }: { type: WeaponType; size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round" aria-label={WEAPONS[type]?.name}><path d={W_PATH[type] ?? W_PATH.sword} /></svg>; }

const USE: Record<string, string> = { eat: '左键食用', throw: '左键投掷', plant: '左键播种', tool: '左键挥动', fert: '左键施肥', revive: '左键使用', heal: '左键使用', recall: '左键使用', learn: '左键研读', seal: '左键刻印' };
export function Hotbar({ app }: { app: App }) {
  const s = app.store, sel = s.hotSel.value, bag = s.realm.value?.bag ?? s.bag.value, count = new Map<string, number>(); for (const i of bag) if (i) count.set(i.id, (count.get(i.id) ?? 0) + i.n);
  const cur = sel >= 0 ? s.hot.value[sel] : null, d = cur ? getItem(cur) : undefined, size = compact.value ? 38 : 48, w = s.loadout.value?.compiled.basic.type;
  return <div class="hotbar">
    {!compact.value && <div class={cx('held', !d && 'brief')} key={d?.id ?? w}>{d ? <><b>{d.name}</b>{d.use && <span>{USE[d.use]}</span>}</> : w ? <><b>{WEAPONS[w].name}</b><span>左键普攻</span></> : null}</div>}
    <div class="cells">{Array.from({ length: 8 }, (_, i) => { const id = s.hot.value[i], n = id ? count.get(id) ?? 0 : 0; return <div key={i} data-tap class={cx('hb on', i === sel && 'sel', id && !n && 'none')} style={{ width: size, height: size }} onClick={() => { s.hotSel.value = sel === i ? -1 : i; }} {...(id ? tipProps(() => <ItemTip id={id} />) : {})}>{id && <ItemIcon id={id} size={size * 0.76} />}{!touch.value && <em>{i + 1}</em>}{id && n !== 1 && <b>{n}</b>}</div>; })}</div>
  </div>;
}
