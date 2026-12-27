/** 兵装片、真身、合体技、快捷栏和触屏按键。 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import type { PressKey } from '../../contract';
import type { ActiveSlot, CompiledSkill, LoadoutSlot, SkillKey, WeaponType } from '../../../shared/types';
import { ACTIVE_SLOTS, RUNE_SLOTS } from '../../../shared/types';
import { SLOT_INFO } from '../../../shared/data/elements';
import { getItem, RESONANCES } from '../../../shared/data';
import { WEAPONS } from '../../../shared/data/weapons';
import { ULT_MAX } from '../../../shared/constants';
import { Burst, Dots, Keycap, BeastPic, cx, ElTag, GearPic, ItemIcon, ItemTip, tipProps } from '../kit';
import { Ico, Key } from '../icons';
import { portrait, touch } from '../local';
import { holdProps } from '../press';
import { SnareKey } from './snare';

export const press = (app: App, k: PressKey, down: boolean) => app.ctl.press?.(k, down);
const hold = (app: App, k: PressKey) => holdProps(d => press(app, k, d));
/** 当前阵谱：槽位 -> 灵兽 */
export function lineup(app: App): Partial<Record<LoadoutSlot, { sp: string; shiny: boolean }>> {
  const s = app.store, lo = s.presets.value[s.profile.value?.preset ?? 0] ?? {}, by = new Map(s.beasts.value.map(b => [b.uid, b])), out: ReturnType<typeof lineup> = {};
  for (const k in lo) { const b = by.get(lo[k as LoadoutSlot]!); if (b) out[k as LoadoutSlot] = { sp: b.sp, shiny: b.shiny }; } return out;
}
export function SkillTip({ s, k }: { s: CompiledSkill; k: SkillKey }) { return <div><h4>{s.name}</h4><div class="row" style={{ gap: 6 }}><ElTag el={s.element} sm /><span class="mute">冷却 {Math.round(s.cd * 10) / 10} 秒　灵力 {Math.round(s.cost)}</span></div>{s.lines.slice(0, 7).map((l, i) => <div key={i} style={{ marginTop: 3 }}><b class="gold">{l.from}</b>　{l.text}</div>)}{k === 'combo' && <div class="mute">合体技</div>}</div>; }
/** 只有遮罩跟随冷却刷新，贴纸不重画。 */
function Shade({ app, k, cost }: { app: App; k: SkillKey; cost: number }) {
  const v = app.store.vit.value, cd = v?.cd[k], left = cd?.[0] ?? 0;
  if (cd && left > 0) return <span class="cd num outline" style={{ '--p': 1 - Math.min(1, left / (cd[1] || left)) }}>{left >= 1 ? Math.ceil(left) : left.toFixed(1)}</span>;
  return v && v.sp < cost ? <span class="poor num" title="灵力不足"><Ico id="drop" size={14} />{Math.ceil(cost - v.sp)}</span> : null;
}
function Node({ app, slot, tk }: { app: App; slot: ActiveSlot; tk?: boolean }) {
  const s = app.store, c = s.loadout.value?.compiled.skills[slot], who = lineup(app)[slot], info = SLOT_INFO[slot];
  if (!s.loadout.value?.slots.includes(slot)) return null;
  return <div role="button" aria-label={info.name + (c?.name ?? '')} class={cx('node on', 'n-' + slot, !c && 'empty')} {...(tk ? hold(app, slot) : { onClick: () => app.ui.open('array'), ...(c ? tipProps(() => <SkillTip s={c} k={slot} />) : {}) })}>
    <div class="chip-art"><i><Dots /></i>{who ? <GearPic {...who} slot={slot} size={tk ? 34 : 67} /> : info.name}{c && <Shade app={app} k={slot} cost={c.cost} />}</div>
    {!tk && <Keycap k={info.key} />}
  </div>;
}
function Core({ app, tk }: { app: App; tk?: boolean }) {
  const s = app.store, v = s.vit.value, who = lineup(app).core, ult = s.loadout.value?.compiled.ult, k = Math.min(1, (v?.ult ?? 0) / ULT_MAX), on = v?.ultLeft;
  const pic = useMemo(() => who && <BeastPic {...who} size={tk ? 48 : 92} />, [who?.sp, who?.shiny, tk]);
  if (!ult || !pic) return null;
  const full = k >= 1 && !on;
  return <div role="button" aria-label={'大招 ' + ult.def.name} class={cx('core on', full && 'full', !!on && 'live')} {...(tk ? hold(app, 'ult') : { onClick: () => app.ui.open('array'), ...tipProps(() => <div><h4>{ult.def.name}</h4><div class="mute">真气 {Math.floor(v?.ult ?? 0)} / {ULT_MAX}　持续 {ult.def.dur} 秒</div>{ult.def.desc}</div>) })}>
    {full && <Burst color="var(--sun)" />}
    <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="var(--sun)" stroke-width="9" stroke-dasharray={276.46 * (on ? Math.min(1, on / ult.def.dur) : k) + ' 300'} transform="rotate(-90 50 50)" /></svg>
    <i>{pic}</i>{!full && <b class="num outline">{on ? Math.ceil(on) : Math.floor(k * 100)}</b>}{!tk && <Keycap k="V" />}
  </div>;
}
function Combo({ app, tk }: { app: App; tk?: boolean }) {
  const s = app.store, c = s.loadout.value?.compiled.combo, v = s.vit.value;
  if (!c || !v || v.sp < c.cost || (v.cd.combo?.[0] ?? 0) > 0) return null;
  const pair = RESONANCES.find(r => r.combo?.name === c.name)?.need.species ?? [];
  return <div role="button" aria-label={'合体技 ' + c.name} class="combo on" {...(tk ? hold(app, 'combo') : { ...tipProps(() => <SkillTip s={c} k="combo" />), ...hold(app, 'combo') })}>
    <i>{pair.slice(0, 2).map(sp => <BeastPic key={sp} sp={sp} size={tk ? 39 : 58} />)}<Ico id="bolt" size={tk ? 30 : 46} /></i>{!tk && <Keycap k="Z" />}
  </div>;
}
const ORDER = { follow: '跟随', attack: '迎敌', gather: '采集', stay: '驻守' } as const;
export function Formation({ app }: { app: App }) {
  const s = app.store, who = lineup(app), p = s.profile.value;
  if (!s.loadout.value || !p) return null;
  return <><div class="ring">
    {ACTIVE_SLOTS.map(k => <Node key={k} app={app} slot={k} />)}<Core app={app} /><Combo app={app} />
    <div class="preset outline">{RUNE_SLOTS.map(k => who[k] && <BeastPic key={k} {...who[k]!} size={28} />)}
      {(who.f1 || who.f2) && <span key={app.ctl.hud.cmd.value}><Key k="G" sm />随行：{ORDER[app.ctl.hud.cmd.value]}</span>}
      <span key={p.preset}><Key k="X" sm />阵谱{'一二三四五'[p.preset] ?? p.preset + 1}</span>
    </div>
  </div><SnareKey app={app} /></>;
}
export function TouchPad({ app }: { app: App }) {
  const s = app.store, it = s.hot.value[s.hotSel.value];
  return <><div class="pad" data-touch-keys data-raw>
    <div role="button" class="tb atk on" {...hold(app, 'attack')} aria-label="攻击" aria-description={it ? getItem(it)?.name : undefined}><Ico id="hand" size={37} /><Ico id="sword" size={37} /></div>
    {ACTIVE_SLOTS.map(k => <Node key={k} app={app} slot={k} tk />)}<Core app={app} tk />
    <div role="button" class="tb jump on" {...hold(app, 'jump')} aria-label="跳跃"><Ico id="jump" /></div>
    <div role="button" class="tb dodge on" {...hold(app, 'dodge')} aria-label="闪避"><Ico id="dash" /></div><SnareKey app={app} />
  </div><Combo app={app} tk /></>;
}
const W_PATH: Partial<Record<WeaponType, string>> = {
  sword: 'M20.500 3.500 9 15M20.500 3.500l-1 4L10.800 16.200M20.500 3.500l-4 1L7.800 13.200M5 12l7 7M8 16l-4.500 4.500', greatsword: 'M21 3 10.500 13.500M21 3l-1 6-7 7-5-5 7-7ZM6.500 11.500l6 6M8.500 15.500 3.500 20.500', dagger: 'M19 5l-6 6M19 5l-1 4-3 4-4-4 4-3ZM9.500 10.500l4 4M10.500 13.500 6 18M4 20l2-2', spear: 'M21 3l-1.500 5-3.500-3.500ZM17.500 6.500 3 21M12 9l3 3', hammer: 'M13 3.500l7.500 7.500-4 4L9 7.500ZM12.500 11.500 3.500 20.500', scythe: 'M6 21 15 5M15 5c-4-2.500-9-1.500-12 3 4-1 7.500-.5 10.500 1.500', bow: 'M6 3c9 1 14 6 15 15M6 3l15 15M4 20l9.500-9.500M4 20h4M4 20v-4', gun: 'M3 8h16v4H9l-1.500 5H4l1.500-5H3ZM12 12c0 2-1 3-3 3', staff: 'M15.500 8.500 4 20M17.500 3a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7Z', fist: 'M6 10V7.500a1.500 1.500 0 0 1 3 0V10M9 9V6a1.500 1.500 0 0 1 3 0v3M12 9V6.500a1.500 1.500 0 0 1 3 0V10M15 9.500V8a1.500 1.500 0 0 1 3 0v5.500c0 3.500-2.300 6-6 6s-6-2.500-6-6V10', whip: 'M4 20l4-4M8 16c-2-6 8-3 6-8-1.500-4 4-5 6.500-3', fan: 'M12 20 3.500 9c5-4.500 12-4.500 17 0ZM12 20V5.800M12 20 7.500 6.800M12 20l4.500-13.200', ring: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16ZM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z', umbrella: 'M12 3v16a2 2 0 0 0 4 0M3 12a9 9 0 0 1 18 0c-1.500-1.500-4.500-1.500-6 0-1.500-1.500-4.500-1.500-6 0-1.500-1.500-4.500-1.500-6 0Z', lute: 'M13.500 10.500 20 4M18 3l3 3M5 13c1.500-2 5-1.500 5.500-3.500 2-1 5 2 4 4-2 .5-1.500 4-3.500 5.500S3 21 3 18s1-3.500 2-5Z', cannon: 'M4 14 17 5l3.500 5L8 18.500ZM7 15.500a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
};
export function WeaponMark({ type, size = 24 }: { type: WeaponType; size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round" aria-label={WEAPONS[type]?.name}><path d={W_PATH[type] ?? W_PATH.sword} /></svg>; }

const USE: Record<string, string> = { eat: '左键食用', throw: '左键投掷', plant: '左键播种', tool: '左键挥动', fert: '左键施肥', revive: '左键使用', heal: '左键使用', recall: '左键使用', learn: '左键研读', seal: '左键刻印' };
export function Hotbar({ app }: { app: App }) {
  const s = app.store, sel = s.hotSel.value, bag = s.realm.value?.bag ?? s.bag.value, count = new Map<string, number>(); for (const i of bag) if (i) count.set(i.id, (count.get(i.id) ?? 0) + i.n);
  const tk = touch.value, tall = portrait.value, hot = Array.from({ length: 8 }, (_, i) => i).filter(i => !tk || s.hot.value[i]);
  const [page, setPage] = useState(0), start = useRef(0), pages = Math.ceil(hot.length / 3), at = Math.max(0, Math.min(page, pages - 1));
  useEffect(() => { if (tk && sel >= 0) setPage(Math.max(0, Math.floor(hot.indexOf(sel) / 3))); }, [sel, tk]);
  const swiped = useRef(false);
  const axis = (e: PointerEvent) => tall ? e.clientY : e.clientX;
  const w = s.loadout.value?.compiled.basic.type, cur = sel >= 0 ? s.hot.value[sel] : null, d = cur ? getItem(cur) : undefined;
  return <div class="hotbar">
    {!tk && <div class="held outline" key={d?.id ?? w}>{d ? <><b>{d.name}</b> {d.use && USE[d.use]}</> : w && WEAPONS[w].name + ' 左键普攻'}</div>}
    <div class="cells" onPointerDown={e => { swiped.current = false; start.current = axis(e); }} onPointerMove={e => { if (tk && pages > 1 && Math.abs(start.current - axis(e)) > 14) swiped.current = true; /* 双指时点击会先于抬手补发，移动时就得认定 */ }} onPointerUp={e => {
      if (!tk || pages < 2 || !swiped.current) return;
      const delta = start.current - axis(e);
      if (Math.abs(delta) > 14) setPage((at + Math.sign(delta) + pages) % pages);
    }}>
    {hot.map((i, j) => {
      const id = s.hot.value[i], n = id ? count.get(id) ?? 0 : 0, selected = i === sel;
      return <button key={i} data-slot={i} aria-label={`快捷格${i + 1} ${id ? getItem(id)?.name : '空'}`} class={cx('hb on', selected && 'sel', id && !n && 'none', !id && 'void')} hidden={tk && Math.floor(j / 3) !== at}
        onClick={() => { if (!swiped.current) s.hotSel.value = selected ? -1 : i; }} {...(id ? tipProps(() => <ItemTip id={id} />) : {})}>
        {id && <ItemIcon id={id} size={tk ? selected ? 35 : 30 : selected ? 49 : 42} />}{!tk && <em class="num">{i + 1}</em>}{id && n !== 1 && <b class="num outline">{n}</b>}
      </button>;
    })}</div>
    {tk && pages > 1 && <div class="pager" aria-label="滑动翻页">{Array.from({ length: pages }, (_, i) => <i key={i} class={at === i ? 'active' : ''} />)}</div>}
  </div>;
}
