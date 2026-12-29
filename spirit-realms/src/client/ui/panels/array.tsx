/** 灵阵：核心界面。左名册 / 中阵图 / 右详情 / 下共鸣与面板；悬停即预演整套灵阵的变化 */
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import type { GearView } from '../../../shared/protocol';
import type { BeastInst, Loadout, LoadoutSlot } from '../../../shared/types';
import { ACTIVE_SLOTS, LOADOUT_SLOTS } from '../../../shared/types';
import { getSpecies } from '../../../shared/data';
import { BeastPic, confirmAsk, cx, promptAsk } from '../kit';
import { Ico } from '../icons';
import { compact, touch, vw, vh } from '../local';
import { HumanStage } from '../stage';
import { placeIn, sheetOf, slotOf, unfit } from './spirit/calc';
import { AdviceSheet } from './spirit/advice';
import { Detail } from './spirit/detail';
import { Foot, Summary, Stats } from './spirit/foot';
import { choose, drag, equip, filtering, focusBeasts, hover, overlay, page, pinned, pointer, presetName, renamePreset, sel, view, type Model } from './spirit/model';
import { SpiritNav } from './spirit/info';
import { Ring, type Layout } from './spirit/ring';
import { Roster } from './spirit/roster';
import { Guide } from './spirit/guide';
import { fresh, look, shown } from '../hud/unlock';
import { WearPop } from './live/wear';
import './array.css';

type P = { app: App; data?: { slot?: LoadoutSlot; /** 停到 slot 之余直接亮出可放的灵兽 */ pick?: boolean; uid?: string; /** 由图鉴点名的一组灵兽 */ focus?: { name: string; uids: string[] } }; id?: number; close: () => void };
const NONE: Loadout = {};
export function ArrayPanel({ app, data, close }: P) {
  const s = app.store, prof = s.profile.value, beasts = s.beasts.value, i = prof?.preset ?? 0, lo = s.presets.value[i] ?? NONE, slots = s.loadout.value?.slots ?? ['weapon', 'f1'], lv = prof?.lv ?? 1, tech = s.progress.value.tech, realm = !!s.realm.value, [adv, setAdv] = useState(false), [arms, setArms] = useState(false);
  useLayoutEffect(() => {
    if (!slots.includes(sel.value)) sel.value = 'weapon';
    if (data?.focus) focusBeasts(data.focus);
    else if (data?.slot) choose(data.slot, !!data.pick && slots.includes(data.slot) && !lo[data.slot]);
    else if (data?.uid) {
      const at = slotOf(lo,data.uid), b = beasts.find(x => x.uid === data.uid), d = b && getSpecies(b.sp);
      if (at) sel.value = at;
      else if (b && d) {
        if (slots.includes(d.signature)) sel.value = d.signature;
        focusBeasts({ name:b.nick || d.name, uids:[b.uid] });
      }
    }
    shown.value = fresh.peek(); look();   // 看过了：主界面的红点就此撤下，面板里给这几处标「新」
    return () => { choose(sel.value); drag.value = null; shown.value = []; };
  }, []);
  const by = useMemo(() => new Map(beasts.map(b => [b.uid, b])), [beasts]), dg = drag.value, h = pinned.value ?? hover.value, t = dg ? (dg.over && slots.includes(dg.over) ? { slot: dg.over, uid: dg.uid } : null) : h && slots.includes(sel.value) ? { slot: sel.value, uid: h } : null;
  const b0 = t && by.get(t.uid), plan = t && b0 && lo[t.slot] !== t.uid && !unfit(b0) ? t : null, nlo = useMemo(() => plan ? placeIn(lo, plan.slot, plan.uid) : lo, [lo, plan?.slot, plan?.uid]);
  const now = useMemo(() => sheetOf(beasts, lo, lv, tech, prof?.stats, prof?.wear), [beasts, lo, lv, tech, prof?.stats, prof?.wear]), next = useMemo(() => nlo === lo ? now : sheetOf(beasts, nlo, lv, tech, prof?.stats, prof?.wear), [now, nlo]);
  const m: Model = { app, beasts, by, lo, slots, lv, used: new Set(Object.values(lo)), now, plan, nlo, next, realm, rearm: () => setArms(true), equip: (slot, uid) => { if (equip(app, m, slot, uid)) choose(slot); } };
  const clear = () => confirmAsk(`卸下阵谱「${presetName(i)}」中的全部灵兽？`, () => { for (const k of LOADOUT_SLOTS) if (lo[k]) app.send({ c: 'loadout', slot: k, uid: null }); choose(sel.value); app.audio.ui('click'); }, '全部卸下'), any = Object.keys(lo).length > 0;
  const layout: Layout = compact.value || vw.value < vh.value ? (vw.value < vh.value ? 'port' : 'land') : 'pc', pc = layout === 'pc';
  const pick = page.value === 'pick', drawer = overlay.value, list = page.value === 'list', roster = pc || (!drawer && (list || pick));
  // 手机排法按 1 倍；平板竖屏、小平板横屏沿用它时放大铺满
  const zoom = pc ? Math.min(vh.value/1080,vw.value/1800) : Math.max(1, layout === 'port' ? Math.min(vw.value/480,vh.value/805) : Math.min(vw.value/900,vh.value/440));
  const cancel = () => choose(sel.value), put = () => { if (plan) m.equip(plan.slot, plan.uid); };
  const preset = (k: number) => { cancel(); app.send({ c: 'preset', i: k }); app.audio.ui('equip'); };
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey || (e.target instanceof HTMLElement && e.target.matches('input,select,textarea'))) return;
      if (e.code === 'Escape') {
        if (adv) setAdv(false); else if (filtering.value) filtering.value = false;
        else if (drawer) overlay.value = null; else if (pick || (!pc && list)) cancel(); else return;
      } else if (!adv && !filtering.value && !drawer && e.key === 'Enter' && pick && plan) put();
      else if (!adv && e.code === 'KeyX' && !e.repeat) preset((i+1)%Math.max(3,s.presets.value.length));
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  }, [m, adv]);
  const head = <header class="a-title"><button class="a-x" aria-label="关闭" onClick={close}><Ico id="close" /></button><h1>灵阵</h1></header>;
  const tabs = <Presets app={app} i={i} change={preset} />;
  const toggle = <button class="a-view" onClick={() => { view.value = view.value === 'ring' ? 'wear' : 'ring'; cancel(); app.audio.ui('click'); }}><Ico id={view.value === 'ring' ? 'shield' : 'array'} />看{view.value === 'ring' ? '披挂' : '阵图'}</button>;
  const open = slots.includes(sel.value), occupied = !!lo[sel.value], nav = <SpiritNav app={app} page="array" />;
  const tools = <div class="a-tools"><button onClick={() => { cancel(); setAdv(true); }} disabled={!beasts.length}>推荐搭配</button><button onClick={clear} disabled={!any}>全部卸下</button>{!pc && toggle}</div>;
  const cta = <button class="go" onClick={put} disabled={!plan}>{pc && <Ico id="check" />}放入</button>;
  return <><section class={cx('p-array', layout, !pc && 'narrow', pick && 'picking')} role="dialog" aria-label="灵阵" style={{ zoom, '--tap': 41/zoom+'px', '--t12': 12/zoom+'px', '--t13': 13/zoom+'px' }}>
    {pc && <><div class="a-left" />{head}{tabs}{nav}{toggle}<Guide m={m} /></>}
    {layout === 'port' && <div class="a-top">{head}{tabs}</div>}
    <Ring m={m} layout={layout}>{view.value === 'wear' && <Wear m={m} />}</Ring>
    {(pc || !roster && !drawer) && <aside class="a-side">
      {layout === 'land' && <div class="a-top">{head}{tabs}</div>}
      <div class="a-detail scroll" key={`${sel.value}:${plan?.uid ?? ''}`}>
        {!pc && <Guide m={m} />}<Detail m={m} />
      </div>
      <div class="a-acts a-tabs">{pick ? <>{cta}<button onClick={cancel}>取消</button></> : <>
        {open && <button class="go" onClick={() => choose(sel.value,true)}><Ico id="swap" />{occupied ? '换灵兽' : '放灵兽'}</button>}
        {occupied && <button onClick={() => m.equip(sel.value,null)}>卸下</button>}
        {!pc && <><button onClick={() => { page.value = 'list'; }}>名册</button><button onClick={() => { overlay.value = 'bond'; }}>共鸣·面板</button></>}
      </>}</div></aside>}
    {roster && <Roster m={m} pc={pc}>{pick ? !pc && <div class="a-put"><button aria-label="预演面板" onClick={() => { overlay.value = 'sheet'; }}><Stats m={m} mobile /></button>{cta}</div> : tools}</Roster>}
    {pc && <Foot m={m} />}
    {drawer && <Summary m={m} pc={pc} />}{adv && <AdviceSheet m={m} close={() => setAdv(false)} />}
    {dg && by.has(dg.uid) && <Ghost b={by.get(dg.uid)!} zoom={zoom} />}
  </section>{arms && <WearPop app={app} slot="hand" close={() => setArms(false)} />}</>;
}
function Ghost({ b,zoom }: { b: BeastInst; zoom: number }) {
  const { x,y } = pointer.value;
  return <div class="a-ghost" style={{ left:x, top:y, zoom:1/zoom }}><BeastPic sp={b.sp} shiny={b.shiny} size={58} /></div>;
}
function Presets({ app, i, change }: { app: App; i: number; change: (k: number) => void }) {
  const l = app.store.presets.value, n = Math.max(3,l.length), current = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { current.current?.scrollIntoView({ block:'nearest', inline:'nearest' }); }, [i,n]);
  return <div class={cx('a-pre', (n > 3 || l.some((_,k) => presetName(k).length > 2)) && 'many')}>{!touch.value && <kbd>X</kbd>}<div role="tablist" aria-label="阵谱" onWheel={e => { if (e.deltaY) e.currentTarget.scrollLeft += e.deltaY; }}>{Array.from({ length:n }, (_,k) =>
    <button key={k} role="tab" aria-selected={k === i} class={cx(k === i && 'act')} title={k === i ? '点击改名' : '切换到此阵谱'}
      ref={k === i ? current : undefined}
      onClick={() => k === i ? promptAsk('为这套阵谱取个名字（至多四字）', presetName(k), v => renamePreset(k,v),4) : change(k)}>
      <span>{presetName(k)}</span><b>{Object.keys(l[k] ?? {}).length}</b></button>)}</div></div>;
}
/** 披挂：看变身时整套披上的样子，兵器衣装照身上的 */
function Wear({ m }: { m: Model }) {
  const p = m.app.store.profile.value, sp = (s: LoadoutSlot) => m.nlo[s] ? m.by.get(m.nlo[s]!) : undefined, gear = useMemo<GearView>(() => { const g: GearView = {}; if (p?.wear) g.wear = p.wear; for (const s of ACTIVE_SLOTS) { const b = sp(s); if (b) g[s] = b.sp; } const sh = (['weapon', 'armor', 'wing', 'relic'] as const).filter(s => sp(s)?.shiny).map(s => s === 'wing' ? 'y' : s[0]).join(''); if (sh) g.shiny = sh; return g; }, [m.nlo, m.by, p?.wear]);
  return p ? <HumanStage turn={0} look={p.look} gear={gear} morph={m.next.c.ult?.lead ?? Object.values(gear).find(x => typeof x === 'string')} class="man" /> : null;
}
