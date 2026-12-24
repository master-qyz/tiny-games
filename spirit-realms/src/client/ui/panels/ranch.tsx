/** 牧场桩与食槽 */
import { useState } from 'preact/hooks';
import type { ItemStack } from '../../../shared/types';
import type { EntView } from '../../../shared/protocol';
import type { App } from '../../app';
import { getBuilding, getItem, getSpecies } from '../../../shared/data';
import { BeastPic, Btn, cx, ItemIcon, ItemTip, Panel, tipProps } from '../kit';
import { Ico } from '../icons';
import { mmss } from '../local';
import { BeastList, Cell, dur, Empty, Meter, myBag, Over, type P, Ring, TAG_FEED, useBeast, useEnt, useSince } from './live/core';

interface RB { uid: string; sp: string; lv: number; mood: number; hunger: number; prog: number; by?: string }
/** 与服务器同式的粗略产速：仅用于进度环的平滑推算 */
const rate = (b: RB) => (.5 + .8 * b.mood / 100) * (b.hunger <= 0 ? .25 : b.hunger < 30 ? .6 : 1);
const Likes = ({ sp }: { sp: string }) => { const r = getSpecies(sp)?.ranch; return r ? <div class="likes"><span class="mute">爱吃</span>{r.likes.map(id => <span key={id} {...tipProps(() => <ItemTip id={id} />)}><ItemIcon id={id} size={24} />{getItem(id)?.name}</span>)}<span class="mute">也吃{r.feed.map(f => TAG_FEED[f]).join('、')}</span></div> : null; };

export function RanchPanel({ app, data, id, close }: P) {
  const v = useEnt(app, id), d = (v?.data ?? {}) as { slots?: number; out?: ItemStack[]; beasts?: RB[] }, l = d.beasts ?? [], out = d.out ?? [], slots = data?.slots ?? d.slots ?? 4, el = useSince(v), [sel, setSel] = useState<string | null>(null), cur = l.find(b => b.uid === sel), inst = useBeast(app, sel ?? undefined), full = l.length >= slots, sp = cur && getSpecies(cur.sp), troughs = v ? feeders(app, v) : 0;
  if (!v) return <Panel title="牧场" class="ec" width={560} onClose={close}><Empty icon="beasts" title="牧场已不在此处" /></Panel>;
  return <><Panel title={getBuilding(v.def ?? '')?.name ?? '牧场'} class="ec p-ranch" width={940} onClose={close} bodyClass="split" sub={`放养 ${l.length} / ${slots}`}>
    <div class="main"><div class="pasture">{Array.from({ length: slots }, (_, i) => { const b = l[i], s = b && getSpecies(b.sp); if (!b || !s) return <button key={i} class={cx('pen', 'vac', !sel && 'aim')} onClick={() => setSel(null)}><Ico id="plus" size={22} /><span>空栏</span></button>; const k = Math.min(.995, b.prog + el * rate(b) / Math.max(5, s.ranch.every)); return <button key={b.uid} class={cx('pen', sel === b.uid && 'act')} onClick={() => setSel(sel === b.uid ? null : b.uid)}><Ring v={k} size={78} w={4}><BeastPic sp={b.sp} size={62} /></Ring><b>{s.name}</b><em>{getItem(s.ranch.product)?.name}</em>{b.hunger < 30 && <i class="warn" title="饿了">饿</i>}</button>; })}</div>
      <div class="outs"><span class="cap">产物</span>{out.map((s, i) => <Cell key={i + s.id} s={s} size={48} />)}{out.length ? <Btn sm kind="pri" onClick={() => { app.send({ c: 'interact', id: v.id, act: 'collect' }); app.audio.ui('ok'); }}>全部收取</Btn> : <span class="mute">羽、绒、蜜、鳞……会一点点攒在这里。</span>}</div>
      <p class="hint">{troughs ? `附近有 ${troughs} 座食槽，饿了会自己去吃。` : '附近没有食槽。造一座放些饲料，它们才不会饿着。'}驻一根牧养灵枢柱，心情更好，产物也会自动入箱。</p></div>
    <div class="ctrl scroll">{cur && sp ? <>
      <div class="hd"><BeastPic sp={cur.sp} shiny={inst?.shiny} size={72} /><div class="grow"><h3>{inst?.nick || sp.name}</h3><p class="mute">{cur.lv} 级{!inst && cur.by ? ` · ${cur.by}的灵兽` : ''}</p></div></div>
      <Meter name="心情" v={cur.mood} color="var(--gold)" /><Meter name="饱食" v={cur.hunger} color="var(--jade)" />
      <div class="yield"><ItemIcon id={sp.ranch.product} size={44} /><div><b>{getItem(sp.ranch.product)?.name}</b><em>约 {dur(sp.ranch.every / rate(cur))} 一份，下一份还需 {mmss(Math.max(0, (1 - cur.prog) * sp.ranch.every / rate(cur) - el))}</em></div></div><Likes sp={cur.sp} />
      {inst ? <div class="acts"><Btn onClick={() => { app.send({ c: 'interact', id: v.id, act: 'take', arg: cur.uid }); setSel(null); }}>接回身边</Btn></div> : <p class="hint">这是同伴的灵兽，只有主人能接走。</p>}
    </> : full ? <Empty icon="beasts" title="栏中已满">点选左侧的灵兽查看近况，或接回一只再放。</Empty> : <><p class="hint">点选即可放养。心情、亲密与饱食越高，产得越勤。</p>
      <BeastList app={app} pick={b => { app.send({ c: 'station', bld: v.id, uid: b.uid }); app.audio.ui('ok'); }} rank={b => (getItem(getSpecies(b.sp)?.ranch.product ?? '')?.value ?? 0) * 100 / (getSpecies(b.sp)?.ranch.every ?? 100) + b.lv * .01} note={b => { const p = getSpecies(b.sp)!.ranch; return <span class="prod"><ItemIcon id={p.product} size={26} /><em>{getItem(p.product)?.name}<br />{dur(p.every)}</em></span>; }} />
      {l.some(b => app.store.beasts.value.some(x => x.uid === b.uid)) && <div class="acts"><Btn sm kind="ghost" onClick={() => app.send({ c: 'station', bld: v.id, uid: null })}>全部接回</Btn></div>}</>}</div>
  </Panel><Over /></>;
}
const feeders = (app: App, v: EntView) => { const f = getBuilding(v.def ?? '')?.func, r = 10 + (f?.t === 'ranch' ? f.radius : 8); let n = 0; for (const e of app.store.ents.values()) if (e.v.k === 'bld' && getBuilding(e.v.def ?? '')?.func.t === 'trough' && Math.hypot(e.v.x - v.x, e.v.z - v.z) <= r) n++; return n; };

export function TroughPanel({ app, data, id, close }: P) {
  const v = useEnt(app, id), feed = ((v?.data as { feed?: ItemStack[] } | undefined)?.feed) ?? [], slots = data?.slots ?? 6, bag = myBag(app), mine = [...new Set(bag.flatMap(s => s && getItem(s.id)?.feed ? [s.id] : []))].map(x => ({ id: x, n: bag.reduce((a, b) => a + (b?.id === x ? b.n : 0), 0) }));
  if (!v) return <Panel title="食槽" class="ec" width={560} onClose={close}><Empty icon="food" title="食槽已不在此处" /></Panel>;
  // 附近在养的灵兽与它们的口味
  const eaters: string[] = []; for (const e of app.store.ents.values()) { const f = getBuilding(e.v.def ?? '')?.func; if (e.v.k !== 'bld' || !f || Math.hypot(e.v.x - v.x, e.v.z - v.z) > 23) continue; const q = e.v.data as { sp?: string; beasts?: RB[] } | undefined; if (f.t === 'ranch') eaters.push(...(q?.beasts ?? []).map(b => b.sp)); else if (f.t === 'pillar' && q?.sp) eaters.push(q.sp); }
  const kinds = [...new Set(eaters)], fits = (x: string) => kinds.filter(k => { const r = getSpecies(k)?.ranch, t = getItem(x)?.feed?.tag; return !!r && (r.likes.includes(x) || (!!t && r.feed.includes(t))); }), love = (x: string) => kinds.some(k => getSpecies(k)?.ranch.likes.includes(x)); mine.sort((a, b) => +love(b.id) - +love(a.id) || fits(b.id).length - fits(a.id).length);
  return <><Panel title="食槽" class="ec p-trough" width={760} onClose={close} sub={`${feed.length} / ${slots} 格`} right={<Btn sm kind="pri" disabled={!mine.some(m => getItem(m.id)?.cat === 'feed')} onClick={() => { app.send({ c: 'interact', id: v.id, act: 'putAll' }); app.audio.ui('ok'); }}>放入全部饲料</Btn>}>
    <div class="trough">{Array.from({ length: slots }, (_, i) => <Cell key={i} s={feed[i] ?? null} size={60} onClick={() => feed[i] && app.send({ c: 'interact', id: v.id, act: 'take', arg: i })} />)}</div>
    <p class="hint">{feed.length ? '点击槽中的饲料可以取回。' : '槽里空空如也。灵兽饿了会找最近的食槽，饿着肚子可不肯好好干活。'}</p>
    <h4 class="sub">行囊里可喂的</h4>{mine.length ? <div class="feeds">{mine.map(m => { const f = fits(m.id), d = getItem(m.id)!; return <button key={m.id} onClick={() => { app.send({ c: 'interact', id: v.id, act: 'put', arg: m.id }); app.audio.ui('click'); }}><Cell s={m} size={46} /><span><b>{d.name}</b><em>{TAG_FEED[d.feed!.tag]} · 饱食 +{d.feed!.value}</em></span>{f.length > 0 && <span class="who">{love(m.id) && <i>最爱</i>}{f.slice(0, 3).map(k => <BeastPic key={k} sp={k} size={28} />)}</span>}</button>; })}</div> : <Empty icon="food" title="没有可喂的东西">青草团可以徒手揉制，肉、鱼、果子也都有灵兽爱吃。</Empty>}
    <h4 class="sub">附近的食客</h4>{kinds.length ? <div class="eaters">{kinds.map(k => { const r = getSpecies(k)!.ranch; return <div key={k}><BeastPic sp={k} size={40} /><span class="grow"><b>{getSpecies(k)!.name}</b><em>吃{r.feed.map(f => TAG_FEED[f]).join('、')}</em></span><span class="row" style={{ gap: 3 }}>{r.likes.map(x => <span key={x} title="最爱" {...tipProps(() => <ItemTip id={x} />)}><ItemIcon id={x} size={28} /></span>)}</span></div>; })}</div> : <p class="hint">附近还没有牧场或灵枢柱里的灵兽。它们饿了，会自己到近处的食槽来吃。</p>}
  </Panel><Over /></>;
}
