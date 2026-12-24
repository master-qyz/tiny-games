/** 灵阵：核心界面。左名册 / 中阵图 / 右详情 / 下共鸣与面板；悬停即预演整套灵阵的变化 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { App } from '../../app';
import type { GearView } from '../../../shared/protocol';
import type { Loadout, LoadoutSlot } from '../../../shared/types';
import { ACTIVE_SLOTS, LOADOUT_SLOTS } from '../../../shared/types';
import { getSpecies } from '../../../shared/data';
import { SLOT_INFO } from '../../../shared/data/elements';
import { BeastPic, Btn, confirmAsk, cx, GearPic, promptAsk } from '../kit';
import { Ico, Key } from '../icons';
import { compact, portrait, touch } from '../local';
import { HumanStage } from '../stage';
import { placeIn, sheetOf, slotOf, unfit } from './spirit/calc';
import { AdviceSheet } from './spirit/advice';
import { Detail } from './spirit/detail';
import { Bonds, Sheets } from './spirit/foot';
import { drag, equip, focusSet, hover, page, presetName, renamePreset, sel, view, type Model } from './spirit/model';
import { KIND } from './spirit/names';
import { Followers, Ring } from './spirit/ring';
import { Roster } from './spirit/roster';
import { Guide } from './spirit/guide';
import { Folio, Seal } from './spirit/shell';
import './array.css';

type P = { app: App; data?: { slot?: LoadoutSlot; uid?: string; /** 由图鉴点名的一组灵兽 */ focus?: { name: string; uids: string[] } }; id?: number; close: () => void };
const NONE: Loadout = {};
export function ArrayPanel({ app, data, close }: P) {
  const s = app.store, prof = s.profile.value, beasts = s.beasts.value, i = prof?.preset ?? 0, lo = s.presets.value[i] ?? NONE, slots = s.loadout.value?.slots ?? ['weapon', 'f1'], lv = prof?.lv ?? 1, tech = s.progress.value.tech, realm = !!s.realm.value, [adv, setAdv] = useState(false);
  useEffect(() => { if (data?.focus) { focusSet.value = data.focus; page.value = 'list'; } else if (data?.slot) sel.value = data.slot; else if (data?.uid) { const at = slotOf(lo, data.uid); if (at) sel.value = at; else { const b = beasts.find(x => x.uid === data.uid), d = b && getSpecies(b.sp); if (d && slots.includes(d.signature)) sel.value = d.signature; focusSet.value = b ? { name: b.nick || d!.name, uids: [b.uid] } : null; page.value = 'list'; } } return () => { hover.value = null; drag.value = null; focusSet.value = null; }; }, []);
  const by = useMemo(() => new Map(beasts.map(b => [b.uid, b])), [beasts]), dg = drag.value, h = hover.value, t = dg ? (dg.over && slots.includes(dg.over) ? { slot: dg.over, uid: dg.uid } : null) : h && slots.includes(sel.value) ? { slot: sel.value, uid: h } : null;
  const b0 = t && by.get(t.uid), plan = t && b0 && lo[t.slot] !== t.uid && !unfit(b0) ? t : null, nlo = useMemo(() => plan ? placeIn(lo, plan.slot, plan.uid) : lo, [lo, plan?.slot, plan?.uid]);
  const now = useMemo(() => sheetOf(beasts, lo, lv, tech, prof?.stats), [beasts, lo, lv, tech, prof?.stats]), next = useMemo(() => nlo === lo ? now : sheetOf(beasts, nlo, lv, tech, prof?.stats), [now, nlo]);
  const m: Model = { app, beasts, by, lo, slots, lv, used: new Set(Object.values(lo)), now, plan, nlo, next, realm, equip: (slot, uid) => equip(app, m, slot, uid) };
  const clear = () => confirmAsk(`卸下阵谱「${presetName(i)}」中的全部灵兽？`, () => { for (const k of LOADOUT_SLOTS) if (lo[k]) app.send({ c: 'loadout', slot: k, uid: null }); app.audio.ui('click'); }, '全部卸下'), any = Object.keys(lo).length > 0;
  const narrow = portrait.value || (compact.value && innerWidth < 960), stage = <div class="a-stage">{view.value === 'ring' ? <><Ring m={m} /><Followers m={m} /></> : <Wear m={m} />}<button class="a-view" onClick={() => { view.value = view.value === 'ring' ? 'wear' : 'ring'; app.audio.ui('click'); }}><Ico id={view.value === 'ring' ? 'shield' : 'array'} size={17} />{narrow ? '' : '看'}{view.value === 'ring' ? '披挂' : '阵图'}</button></div>;
  return <Folio app={app} page="array" close={close} class={narrow ? 'narrow' : ''} head={<Presets app={app} i={i} />} tools={<><Btn onClick={() => { hover.value = null; setAdv(true); }} disabled={!beasts.length}>推荐搭配</Btn><Btn kind="ghost" onClick={clear} disabled={!any}>全部卸下</Btn></>}>
    {narrow ? <div class="a-narrow">{stage}<div class="a-nav"><Guide m={m} narrow /><div class="tabs a-tabs" role="tablist">{([['skill', '详情'], ['list', '灵兽'], ['bond', '共鸣'], ['sheet', '面板']] as const).map(([k, n]) => <button key={k} role="tab" aria-selected={page.value === k} class={page.value === k ? 'act' : ''} onClick={() => { page.value = k; }}>{n}</button>)}</div></div>
      <div class="a-page">{page.value === 'skill' ? <div class="a-detail scroll"><Detail m={m} /></div> : page.value === 'list' ? <Roster m={m} /> : page.value === 'bond' ? <div class="scroll pad"><Bonds m={m} full /></div> : <div class="scroll pad"><Sheets m={m} all /></div>}</div></div>
      : <div class="a-wide"><Roster m={m} /><div class="a-mid"><Guide m={m} />{stage}<div class="a-foot"><Sheets m={m} /><Bonds m={m} /></div></div><div class="a-detail scroll"><Detail m={m} /></div></div>}
    {dg && by.get(dg.uid) && <div class="a-ghost" style={{ left: dg.x, top: dg.y }}><BeastPic sp={by.get(dg.uid)!.sp} shiny={by.get(dg.uid)!.shiny} size={58} /></div>}
    {adv && <AdviceSheet m={m} close={() => setAdv(false)} />}
  </Folio>;
}
/** 三套阵谱：点选切换，点当前者可改名 */
function Presets({ app, i }: { app: App; i: number }) {
  const l = app.store.presets.value, n = Math.max(3, l.length), rename = (k: number) => promptAsk('为这套阵谱取个名字（至多四字）', presetName(k), v => renamePreset(k, v));
  return <div class="a-pre" role="tablist" aria-label="阵谱">{!touch.value && <Key k="X" sm />}{Array.from({ length: n }, (_, k) => <button key={k} role="tab" aria-selected={k === i} class={cx(k === i && 'act')} title={k === i ? '点击改名' : '切换到此阵谱'} onClick={() => { if (k === i) rename(k); else { app.send({ c: 'preset', i: k }); app.audio.ui('equip'); } }}><b>{presetName(k)}</b><small>{Object.keys(l[k] ?? {}).length}</small>{k === i && <Ico id="edit" size={13} />}</button>)}</div>;
}
/** 披挂：把整套幻化穿在身上看 */
function Wear({ m }: { m: Model }) {
  const p = m.app.store.profile.value, sp = (s: LoadoutSlot) => m.nlo[s] ? m.by.get(m.nlo[s]!) : undefined, gear = useMemo<GearView>(() => { const g: GearView = {}; for (const s of [...ACTIVE_SLOTS, 'core'] as const) { const b = sp(s); if (b) g[s] = b.sp; } const sh = (['weapon', 'armor', 'wing', 'relic'] as const).filter(s => sp(s)?.shiny).map(s => s === 'wing' ? 'y' : s[0]).join(''); if (sh) g.shiny = sh; return g; }, [m.nlo, m.by]);
  return <div class="a-wear">{p && <HumanStage look={p.look} gear={gear} class="man" />}
    {ACTIVE_SLOTS.map(s => { const b = sp(s), F = b && getSpecies(b.sp)?.forms[s]; return <button key={s} data-slot={s} class={cx('w-tag', s, sel.value === s && 'sel', m.plan && m.lo[s] !== m.nlo[s] && 'pv')} onClick={() => { sel.value = s; page.value = 'skill'; }}>{b ? <GearPic sp={b.sp} slot={s} shiny={b.shiny} size={54} /> : <Seal s={s} size={30} />}<span><b>{F ? F.name : SLOT_INFO[s].full}</b><small>{F ? KIND[F.kind] : m.slots.includes(s) ? '虚位以待' : '未解锁'}</small></span></button>; })}</div>;
}
