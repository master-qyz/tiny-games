/** 配方浏览、制作详情、工坊队列：制作面板与各工坊共用 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { App } from '../../../app';
import type { ItemStack, RecipeDef, Wear, WearSlot } from '../../../../shared/types';
import type { EntView } from '../../../../shared/protocol';
import { WEAR_SLOTS } from '../../../../shared/types';
import { getBuilding, getItem, getRecipe, getTech, RECIPES } from '../../../../shared/data';
import { WEAPONS } from '../../../../shared/data/weapons';
import { armOf, wearables, WEAR_NAME, wearOf } from '../../../../shared/wear';
import { Btn, cx, ItemIcon, Num, Page, SideTab } from '../../kit';
import { Ico } from '../../icons';
import { beat, compact, mmss, touch } from '../../local';
import { Amount, BoxNote, Cell, dur, Empty, maxOf, myBag, openMenu, Over, type P, STATION, useNear, useSince } from './core';
import { Coin, Costs, Flag, Hero, useDrawer, ItemDetails, Needs, Pop } from './items';
import { Compare, putOn, wearTag } from './wear';
import { BldPic } from './thumb';
import { hasTool } from '../../../../shared/kit';
import { ToolBelt, ToolFacts } from '../../toolkit';

export const RCAT: Record<RecipeDef['cat'], string> = { basic: '基础', material: '材料', tool: '器具', food: '灵膳', potion: '丹药', talisman: '契符', farm: '农牧', special: '奇术', wear: '装备' };
/** 交互范围内的同类工坊，取最近一座 */
export function nearStation(app: App, kind: string): EntView | undefined { let best: EntView | undefined, d = 6.6; const me = app.store.me; for (const e of app.store.ents.values()) { const v = e.v; if (v.k !== 'bld') continue; const f = getBuilding(v.def ?? '')?.func; if (f?.t !== 'station' || f.kind !== kind) continue; const k = Math.hypot(v.x - me.x, v.z - me.z); if (k < d) { d = k; best = v; } } return best; }
interface Job { r: string; n: number; left: number; total: number; p: string; q?: number }
export interface StData { queue?: Job[]; out?: ItemStack[]; speed?: number; hot?: number; on?: boolean }

/** 工坊状态：速度来源与供电 */
export function StationState({ v }: { v: EntView }) {
  const d = (v.data ?? {}) as StData, def = getBuilding(v.def ?? ''), base = def?.func.t === 'station' ? def.func.speed : 1, sp = d.speed ?? base, off = (def?.power ?? 0) > 0 && !d.on;
  return <span class="it-state">{off ? <b class="bad"><Ico id="lock" size={15} />未通电（需 {def!.power}）</b> : <b class={sp > base * 1.01 ? 'good' : ''}>炉速 ×{(sp || base).toFixed(2).replace(/\.?0+$/, '')}</b>}{(d.hot ?? 0) > 0 && <b class="hot">焰烤余 {Math.round(d.hot!)} 秒</b>}</span>;
}
/** 队列与成品架 */
export function Queue({ app, v }: { app: App; v: EntView }) {
  const d = (v.data ?? {}) as StData, q = d.queue ?? [], out = d.out ?? [], el = useSince(v), sp = d.speed ?? 0, act = (a: string, arg?: number) => app.send({ c: 'interact', id: v.id, act: a, arg }), me = app.store.profile.value?.pid;
  const rest = q.reduce((t, j, i) => t + (i ? j.n * j.total : j.left + (j.n - 1) * j.total), 0) / (sp || 1) - el;
  return <div class="it-queue">
    <h4>正在做 <Num>{q.length}</Num>{!!q.length && <small>{sp > 0 ? '余 ' + mmss(rest) : '停工'}</small>}</h4>
    {q.map((j, i) => {
      const r = getRecipe(j.r), k = i ? 0 : Math.min(1, 1 - (j.left - el * sp) / j.total), name = getItem(r?.out.id ?? '')?.name;
      return <button class="it-job" key={i + j.r} title={name} onClick={e => openMenu(e, [{ t: `取消「${name}」×${j.n}`, red: true, off: j.p !== me, f: () => act('cancel', i) }])}>
        <ItemIcon id={r?.out.id ?? ''} size={58} /><span>{name} <Num>×{j.n}</Num><i class="it-progress"><i style={{ width: k * 100 + '%' }} /></i></span>
        <small>{i ? '排队' : sp ? dur(j.left / sp - el) : '停工'}</small>
      </button>;
    })}
    {!q.length && <p>空闲中。选好配方便可开工。</p>}
    <h4>成品 {out.length > 0 && <Btn sm onClick={() => { act('collect'); app.audio.ui('ok'); }}>全部收取</Btn>}</h4>
    <div class="row wrap">{out.map((s, i) => <Cell key={i + s.id} s={s} onClick={() => act('collect', i)} />)}</div>
    {!out.length && <p>做好的东西会摆在这里。</p>}
  </div>;
}

const ICON: Record<RecipeDef['cat'], string> = { basic:'plank', material:'cloth', tool:'pick1', food:'bread', potion:'salve', talisman:'talisman1', farm:'seed_radish', special:'starfruit', wear:'arm_sword_2' };
const wd = (r: RecipeDef) => wearOf(r.out.id)!;
/** 这一处接下来该打哪一代：比身上高的里头最低的一代；都不比身上高就是最高的那代 */
const nextTier = (all: readonly RecipeDef[], slot: WearSlot, w: Wear) => { const t = wearOf(w[slot])?.tier ?? -1, l = all.filter(r => r.cat === 'wear' && wd(r).slot === slot).map(r => wd(r).tier), up = l.filter(x => x > t); return up.length ? Math.min(...up) : Math.max(...l); };
/** 去打造某一处：下一代在哪座工坊、哪一张配方。兵器先挑手里那种 */
export function wearRecipe(slot: WearSlot, w: Wear): RecipeDef { const l = RECIPES.filter(r => r.cat === 'wear' && wd(r).slot === slot), t = nextTier(l, slot, w), same = l.filter(r => wd(r).tier === t); return same.find(r => wd(r).weapon === armOf(w)) ?? same[0]; }
type Props = P & { kind: string; station?: EntView; focus?: string; /** 停在装备这一类的哪一处 */ part?: WearSlot; switchKind?: (k: string) => void; title?: string; tabs?: ComponentChildren };
/** 同一张配方表供随身制作与实体工坊使用。 */
export function Recipes({ app, close, kind, station, focus, part: part0, switchKind, title, tabs }: Props) {
  const near = useNear(app), done = app.store.progress.value.tech, all = useMemo(() => RECIPES.filter(r => r.station === kind), [kind]);
  const cats = useMemo(() => [...new Set(all.map(r => r.cat))].sort((a, b) => +(b === 'wear') - +(a === 'wear')), [all]), [cat, setCat] = useState<string>(part0 ? 'wear' : 'all'), [part, setPart] = useState<WearSlot | null>(part0 ?? null), [ages, setAges] = useState(false), first = useRef(true), [ready, setReady] = useState(false), [q, setQ] = useState(''), [sel, setSel] = useState(focus), [n, setN] = useState(1);
  const [pop, setPop] = useState<'place' | 'queue' | 'find' | 'info' | null>(null);
  const kit = app.store.profile.value?.kit, /** 工具做一次就够：已有同阶或更好的不必再做 */ had = (r: RecipeDef) => hasTool(kit, r.out.id);
  const ok = (r: RecipeDef) => !r.tech || done.includes(r.tech), can = (r: RecipeDef) => ok(r) && !had(r) && near.ok(r.in);
  /* 装备有九代、五处、八种兵器：平时只列下一代，和材料已经齐了的（不比身上旧）；在“全部”里每一处只露一张 */ const p = app.store.profile.value, w = p?.wear ?? {}, bag = myBag(app);
  const aim = useMemo(() => Object.fromEntries(WEAR_SLOTS.map(s => [s, nextTier(all, s, w)])) as Record<WearSlot, number>, [all, w]);
  const due = (r: RecipeDef) => { const d = wd(r); const t = wearOf(w[d.slot])?.tier ?? -1; return ages || !!q || r.id === focus || (d.tier === aim[d.slot] && d.tier > t) || (d.tier >= t && r.out.id !== w[d.slot] && can(r)); };
  /** 下一代不在这座工坊做的几处：各留一张指路的，点了换过去看 */ const else_ = WEAR_SLOTS.map(s => wearRecipe(s, w)).filter(r => wd(r).tier > (wearOf(w[wd(r).slot])?.tier ?? -1) && r.station !== kind && aim[wd(r).slot] <= (wearOf(w[wd(r).slot])?.tier ?? -1));
  const face = (r: RecipeDef) => { const d = wd(r); return d.tier > (wearOf(w[d.slot])?.tier ?? -1) && d.tier === aim[d.slot] && (!d.weapon || d.weapon === (w.hand ? armOf(w) : 'sword')); };
  const found = all.filter(r => (!q || getItem(r.out.id)?.name.includes(q)) && (r.cat !== 'wear' || due(r))), filtered = found.filter(x => !ready || can(x));
  const list = filtered.filter(r => cat === 'all' ? r.cat !== 'wear' || !!q || face(r) : r.cat === cat && (cat !== 'wear' || !part || wd(r).slot === part)).sort((a, b) => cat === 'wear' ? WEAR_SLOTS.indexOf(wd(a).slot) - WEAR_SLOTS.indexOf(wd(b).slot) || wd(a).tier - wd(b).tier : +ok(b) - +ok(a) || +had(a) - +had(b));
  const parts = WEAR_SLOTS.filter(s => all.some(r => r.cat === 'wear' && wd(r).slot === s));
  useEffect(() => { if (first.current) { first.current = false; return; } if (cat !== 'wear' || !cats.includes('wear')) setCat('all'); if (part && !parts.includes(part)) setPart(null); setN(1); setSel(s => all.some(x => x.id === s) ? s : focus); }, [kind]);
  const r = all.find(x => x.id === sel) ?? list.find(can) ?? list[0], it = r && getItem(r.out.id), learned = !!r && ok(r);
  const gear = it?.wear, tool = !!it?.tool || !!gear, /** 行囊里现成的一件 */ own = gear ? wearables(bag, gear.slot).find(x => x.id === it!.id)?.i ?? -1 : -1, mine = !!r && had(r), max = r && !tool ? Math.max(1, near.blind && !near.ok(r.in) ? 99 : maxOf(near, r.in)) : 1, k = Math.min(n, max), enough = !!r && near.ok(r.in, k);
  const hand = kind === 'hand', at = hand || !!station, data = station?.data as StData | undefined, sp = data?.speed || 1, full = (data?.queue?.length ?? 0) >= 8;
  const place = hand ? '徒手' : STATION[kind]?.name, b = !hand && getBuilding(STATION[kind]?.bld ?? ''), known = !b || !b.tech || done.includes(b.tech);
  const make = (x: RecipeDef, count: number) => { setSel(x.id); /* 料用尽后仍停在这张，不跳去下一张 */ app.send({ c: 'craft', recipe: x.id, n: count, station: station?.id }); app.audio.ui('ok'); };
  const hint = r && learned && <p class="it-hint">{hand ? '手工制作即刻完成。' : `约需 ${dur(r.time * k / sp)}，可离开去做别的事。`}{!touch.value && at && ' 双击配方可直接做一份。'}</p>;
  const catList = <nav class="cats scroll">{(['all', ...cats] as const).map(c => <SideTab key={c} active={cat === c} icon={<ItemIcon id={c === 'all' ? 'potion_hp1' : ICON[c]} size={52} />}
    count={filtered.filter(x => c === 'all' ? x.cat !== 'wear' || face(x) : x.cat === c).length} onClick={() => { setCat(c); setSel(undefined); setN(1); }}>{c === 'all' ? '全部' : RCAT[c]}</SideTab>)}</nav>;
  const search = <input class="input" placeholder="寻找配方" aria-label="寻找配方" value={q} onInput={e => { setQ(e.currentTarget.value); setSel(undefined); }} onKeyDown={e => { e.stopPropagation(); if (e.code === 'Enter') setPop(null); }} />;
  const filters = <><Flag active={!ready} onClick={() => setReady(false)} n={found.length}>全部</Flag><Flag active={ready} onClick={() => setReady(true)} n={found.filter(can).length}>可做</Flag></>;
  const picker = switchKind && <button class="it-tool" onClick={() => setPop('place')}>{place} ▾</button>;
  const queue = station && <Queue app={app} v={station} />;
  const tools = <>{picker}{compact.value && station && <button class="it-tool" onClick={() => setPop('queue')}>炉上 {(data?.queue?.length ?? 0) + (data?.out?.length ?? 0)}</button>}
    <button class="it-tool" aria-label="寻找配方" onClick={() => setPop('find')}><Ico id="eye" />{q || (ready && compact.value ? '可做' : '')}</button></>;
  const left = <>{catList}{!compact.value && <div class="it-aside">{station && <StationState v={station} />}{queue}{hint}{hand && <><h4>随身工具</h4><ToolBelt app={app} /></>}<BoxNote near={near} /></div>}</>;
  const drawer = useDrawer();
  const right = r && it ? <><div class="it-product"><Hero fold={drawer.fold} name={it.name} art={<ItemIcon id={it.id} size={310} />} n={gear ? undefined : r.out.n * k} tag={gear ? wearTag(it.id) : place} />
      <button aria-label="成品详情" onClick={() => setPop('info')}><Ico id="book" /></button></div>
    <Needs list={r.in} near={near} k={k} />{gear && <Compare app={app} slot={gear.slot} id={it.id} vs />}{it.tool && <ToolFacts app={app} d={it} />}

  </> : <Empty icon="craft" title="选一张配方">查看用料与成品。</Empty>;
  const primary = r && (learned ? <>
    {!(tool && compact.value) && <div class="it-step">{!tool && <Amount v={k} set={setN} max={max} />}<span><Ico id="clock" />{hand ? '即刻' : dur(r.time * k / sp)}</span></div>}
    {own >= 0 && it!.id !== w[gear!.slot] && gear!.lv <= (p?.lv ?? 1) && <Btn onClick={() => putOn(app, gear!.slot, own)}><Ico id="shield" />穿上</Btn>}
    <Btn kind="pri" disabled={mine || !at || full || (!enough && !near.blind)} onClick={() => make(r, k)}><Ico id={mine ? 'check' : 'build'} />{mine ? '已拥有' : !at ? `需靠近「${place}」` : full ? '炉上已排满' : enough || near.blind ? gear ? '打造' : `制作 ${r.out.n * k} 件` : '材料不足'}</Btn>
  </> : <Btn kind="pri" onClick={() => app.ui.open('tech', { focus: r.tech })}><Ico id="lock" />参悟「{getTech(r.tech!)?.name}」</Btn>);
  return <><Page title={title ?? '制作'} onClose={close} class={cx('it-page p-craft', drawer.cls, !!tabs && 'it-lab', title && 'p-station')}
    tabs={compact.value ? tabs : tabs || filters} chips={<>{tools}{!compact.value && <Coin n={app.store.profile.value?.jade ?? 0} />}</>}
    left={left} right={right} foot={primary}>
    {app.store.realm.value && <p class="it-hint">秘境之中只能就地手作</p>}
    {!at && b && <div class="it-note"><span>{known ? `附近没有「${b.name}」。可先看看配方，走近工坊后再开工。` : `「${b.name}」需先参悟「${getTech(b.tech!)?.name}」。`}</span>
      <Btn onClick={() => app.ui.open(known ? 'build' : 'tech', { focus: known ? b.id : b.tech })}>{known ? '前去营造' : '前往参悟'}</Btn></div>}
    {cat === 'wear' && <div class="it-parts"><nav class="seg" role="tablist">{[null, ...parts].map(s => <button key={s ?? 'all'} role="tab" aria-selected={part === s} onClick={() => { setPart(s); setSel(undefined); app.audio.ui('click'); }}>{s ? WEAR_NAME[s] : '全身'}</button>)}</nav><button class={cx(ages && 'on')} aria-label={ages ? '只看眼下能做的' : '九代都看'} onClick={() => { setAges(!ages); setSel(undefined); app.audio.ui('click'); }}><Ico id={ages ? 'eye' : 'book'} size={16} />{compact.value ? ages ? '收起' : '九代' : ages ? '只看眼下能做的' : '九代都看'}</button></div>}
    <div class="it-list">{list.map(x => {
      const o = getItem(x.out.id), lk = !ok(x), m = lk ? 0 : maxOf(near, x.in);
      const g = o?.wear, on = !!g && w[g.slot] === o!.id, got = had(x), status = lk ? getTech(x.tech!)?.name : got ? '已拥有' : m > 0 ? `可制 ${m >= 99 ? '99+' : m}` : '材料不足', twin = !g && all.some(y => y !== x && y.out.id === x.out.id);
      return <button key={x.id} class={cx('rec it-tile', r === x && 'act', lk && 'lock', got ? 'got' : m > 0 && 'can')} title={status}
        onClick={() => { drawer.show(); setSel(x.id); setN(1); }} onDblClick={() => { if (!lk && !got && m > 0 && at) make(x, 1); }}>
        <span class="it-pic"><ItemIcon id={x.out.id} size={88} />{x.out.n > 1 && <Num>×{x.out.n}</Num>}</span>
        <span class="it-text">{o?.name}{got ? <small class="it-got"><Ico id="check" size={13} />已拥有</small> : <Costs list={x.in} near={near} />}
          {g && !lk && <small>{on ? '身上这件' : `${g.weapon ? WEAPONS[g.weapon].name : WEAR_NAME[g.slot]} · ${g.lv} 级${g.lv > (p?.lv ?? 1) ? '才能用' : ''}`}</small>}{(lk || twin) && <small>{lk ? <><Ico id="lock" size={13} />{status}</> : '用' + getItem(x.in[0].id)?.name}</small>}</span>
      </button>;
    })}{cat === 'wear' && !ages && !q && !ready && else_.filter(x => !part || wd(x).slot === part).map(x => <button key={x.id} class="it-tile it-more-wear" disabled={!switchKind} onClick={() => { switchKind!(x.station); setSel(x.id); }}><span class="it-pic"><ItemIcon id={x.out.id} size={88} /></span><span class="it-text">{getItem(x.out.id)?.name}<small>{STATION[x.station] ? `需${STATION[x.station].name}` : '徒手能做'}</small></span></button>)}{cat === 'all' && !q && cats.includes('wear') && <button class="it-tile it-more-wear" onClick={() => { setCat('wear'); setSel(undefined); }}><span class="it-pic"><ItemIcon id="arm_greatsword_2" size={88} /></span><span class="it-text">更多兵器与衣装<small>按部位挑</small></span></button>}</div>
    {!list.length && !(cat === 'wear' && else_.length) && <Empty icon="craft" title={ready ? '眼下没有能做的' : '没有找到配方'}>{ready ? '去采些木石草药，或切回「全部」瞧瞧还缺什么。' : '换个名字试试。'}</Empty>}
  </Page>
  {pop && <Pop title={{ place: '制作地点', find: '寻找配方', queue: title || place, info: it?.name ?? '配方' }[pop]} close={() => setPop(null)}>
    {pop === 'place' && ['hand', ...Object.keys(STATION)].map(key => {
      const v = nearStation(app, key), d = v?.data as StData | undefined, count = d?.out?.length ?? 0, tech = key === 'hand' ? undefined : getBuilding(STATION[key].bld)?.tech;
      return <button class="it-eater" key={key} aria-pressed={kind === key} onClick={() => { switchKind?.(key); setPop(null); }}>
        {key === 'hand' ? <><Ico id="hand" size={42} />徒手</> : <><BldPic id={v?.def ?? STATION[key].bld} size={46} />{STATION[key].name}</>}
        <span>{key === 'hand' ? '随处可作' : v ? d?.queue?.length ? '忙碌中' : '近在手边' : tech && !done.includes(tech) ? '未参悟' : '不在附近'}{count > 0 && ' · 成品 ' + count}</span>
      </button>;
    })}
    {pop === 'find' && <>{search}<div class="it-actions">{filters}</div><Btn kind="pri" onClick={() => setPop(null)}>查看配方</Btn></>}
    {pop === 'queue' && station && <><StationState v={station} />{queue}</>}
    {pop === 'info' && it && <><b>{RCAT[r.cat]} · 每份 {r.out.n} 件</b><ItemDetails d={it} />{it.tool && <ToolBelt app={app} />}{hint}<BoxNote near={near} /></>}
  </Pop>}<Over /></>;
}
export const tickNow = () => Math.floor(beat.value / 4);
