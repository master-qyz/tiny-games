/** 配方浏览、制作详情、工坊队列：制作面板与各工坊共用 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { App } from '../../../app';
import type { ItemStack, RecipeDef } from '../../../../shared/types';
import type { EntView } from '../../../../shared/protocol';
import { getBuilding, getItem, getRecipe, getTech, RECIPES } from '../../../../shared/data';
import { Btn, cx, ItemIcon, rColor } from '../../kit';
import { Ico } from '../../icons';
import { beat, mmss, touch } from '../../local';
import { Amount, BoxNote, Cell, Chip, dur, Empty, Facts, Head, Mats, maxOf, narrow, openMenu, Ring, Side, STATION, useNear, useSince } from './core';

export const RCAT: Record<RecipeDef['cat'], string> = { basic: '基础', material: '材料', tool: '器具', food: '灵膳', potion: '丹药', talisman: '契符', farm: '农牧', special: '奇术' };
/** 交互范围内的同类工坊，取最近一座 */
export function nearStation(app: App, kind: string): EntView | undefined { let best: EntView | undefined, d = 6.6; const me = app.store.me; for (const e of app.store.ents.values()) { const v = e.v; if (v.k !== 'bld') continue; const f = getBuilding(v.def ?? '')?.func; if (f?.t !== 'station' || f.kind !== kind) continue; const k = Math.hypot(v.x - me.x, v.z - me.z); if (k < d) { d = k; best = v; } } return best; }
interface Job { r: string; n: number; left: number; total: number; p: string; q?: number }
export interface StData { queue?: Job[]; out?: ItemStack[]; speed?: number; hot?: number; on?: boolean }

/** 工坊状态：速度来源与供电 */
export function StationState({ v }: { v: EntView }) {
  const d = (v.data ?? {}) as StData, def = getBuilding(v.def ?? ''), base = def?.func.t === 'station' ? def.func.speed : 1, sp = d.speed ?? base, off = (def?.power ?? 0) > 0 && !d.on;
  return <span class="ststate">{off ? <b class="bad"><Ico id="lock" size={15} />未通电（需 {def!.power}）</b> : <b class={sp > base * 1.01 ? 'good' : ''}>炉速 ×{(sp || base).toFixed(2).replace(/\.?0+$/, '')}</b>}{(d.hot ?? 0) > 0 && <b class="hot">焰烤余 {Math.round(d.hot!)} 秒</b>}</span>;
}
/** 队列与成品架 */
export function Queue({ app, v }: { app: App; v: EntView }) {
  const d = (v.data ?? {}) as StData, q = d.queue ?? [], out = d.out ?? [], el = useSince(v), sp = d.speed ?? 0, act = (a: string, arg?: number) => app.send({ c: 'interact', id: v.id, act: a, arg }), me = app.store.profile.value?.pid;
  const rest = q.reduce((t, j, i) => t + (i ? j.n * j.total : j.left + (j.n - 1) * j.total), 0) / (sp || 1) - el;
  return <div class="queue"><div class="jobs"><span class="cap">炉上{q.length > 0 && <em>{sp > 0 ? `余 ${mmss(rest)}` : '停工'}</em>}</span>{q.map((j, i) => { const r = getRecipe(j.r), k = i ? 0 : Math.min(1, 1 - (j.left - el * sp) / j.total); return <button key={i + j.r} class={cx('job', !i && 'on')} title={r ? getItem(r.out.id)?.name : ''} onClick={e => openMenu(e as any, [{ t: `取消「${getItem(r?.out.id ?? '')?.name}」×${j.n}`, red: true, off: j.p !== me, f: () => act('cancel', i) }])}><Ring v={k} size={50} color={sp > 0 ? 'var(--gold)' : 'var(--mute)'}><ItemIcon id={r?.out.id ?? ''} size={32} /></Ring><b>{j.n}</b></button>; })}{!q.length && <span class="mute">空闲中。选好配方便可开工。</span>}</div>
    <div class="outs"><span class="cap">成品</span>{out.map((s, i) => <Cell key={i + s.id} s={s} size={46} onClick={() => act('collect', i)} />)}{out.length ? <Btn sm kind="pri" onClick={() => { act('collect'); app.audio.ui('ok'); }}>全部收取</Btn> : <span class="mute">做好的东西会摆在这里。</span>}</div></div>;
}

/** 配方列表 + 详情。station=实体（工坊内）；kind='hand' 或工坊种类 */
export function Recipes({ app, kind, station, focus }: { app: App; kind: string; station?: EntView; focus?: string }) {
  const near = useNear(app), done = app.store.progress.value.tech, all = useMemo(() => RECIPES.filter(r => r.station === kind), [kind]), cats = useMemo(() => [...new Set(all.map(r => r.cat))], [all]), [cat, setCat] = useState<string>('all'), [ready, setReady] = useState(false), [q, setQ] = useState(''), [sel, setSel] = useState<string | null>(focus ?? null), [n, setN] = useState(1);
  const ok = (r: RecipeDef) => !r.tech || done.includes(r.tech), can = (r: RecipeDef) => ok(r) && near.ok(r.in), list = all.filter(r => (cat === 'all' || r.cat === cat) && (!ready || can(r)) && (!q || (getItem(r.out.id)?.name ?? '').includes(q))).sort((a, b) => +ok(b) - +ok(a)), twin = (r: RecipeDef) => all.some(y => y !== r && y.out.id === r.out.id), pc = !narrow();
  useEffect(() => { setCat('all'); setN(1); setSel(focus && all.some(r => r.id === focus) ? focus : pc ? (all.find(can) ?? all.find(ok) ?? all[0])?.id ?? null : null); }, [kind]);
  const r = all.find(x => x.id === sel), it = r && getItem(r.out.id), learned = !!r && ok(r), max = r ? Math.max(1, near.blind && !near.ok(r.in) ? 99 : maxOf(near, r.in)) : 1, k = Math.min(n, max), enough = !!r && near.ok(r.in, k), at = kind === 'hand' || !!station, sp = (station?.data as StData | undefined)?.speed || 1, full = ((station?.data as StData | undefined)?.queue?.length ?? 0) >= 8;
  const make = () => { app.send({ c: 'craft', recipe: r!.id, n: k, station: station?.id }); app.audio.ui('ok'); };
  return <><div class="main">
    <div class="tools">{cats.length > 1 && <><Chip on={cat === 'all'} onClick={() => setCat('all')}>全部</Chip>{cats.map(c => <Chip key={c} on={cat === c} onClick={() => setCat(c)}>{RCAT[c]}</Chip>)}</>}<span class="sp" /><Chip on={ready} onClick={() => setReady(!ready)}>只看可制</Chip><input class="input find" placeholder="寻找配方" value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} onKeyDown={e => e.stopPropagation()} /></div>
    <div class="recs scroll">{list.map(x => { const o = getItem(x.out.id), lk = !ok(x), m = lk ? 0 : maxOf(near, x.in); return <button key={x.id} class={cx('rec', sel === x.id && 'act', lk && 'lock', !lk && m > 0 && 'can')} onClick={() => { setSel(x.id); setN(1); }} onDblClick={() => { if (!lk && m > 0 && at) { app.send({ c: 'craft', recipe: x.id, n: 1, station: station?.id }); app.audio.ui('ok'); } }}><ItemIcon id={x.out.id} size={40} /><span class="nm"><b style={{ color: rColor(o?.rarity) }}>{o?.name}{x.out.n > 1 && <i>×{x.out.n}</i>}</b><em>{lk ? <><Ico id="lock" size={13} />{getTech(x.tech!)?.name}</> : m > 0 ? `可制 ${m >= 99 ? '99+' : m}` : '材料不足'}{!lk && twin(x) && ` · 用${getItem(x.in[0].id)?.name}`}</em></span></button>; })}
      {!list.length && <Empty icon="craft" title={ready ? '眼下没有能做的' : '没有找到配方'}>{ready ? '去采些木石草药，或关掉「只看可制」瞧瞧还缺什么。' : '换个名字试试。'}</Empty>}</div>
  </div>
  <Side open={!!r} onClose={() => setSel(null)}>{r && it ? <>
    <Head id={r.out.id} sub={<>{RCAT[r.cat]} · 每份 {r.out.n} 件</>} /><p class="desc">{it.desc}</p><Facts d={it} />
    <h4 class="sub">材料</h4><Mats list={r.in} near={near} k={k} /><BoxNote near={near} />
    {learned ? <><Amount v={k} set={setN} max={max} /><div class="acts"><Btn kind="pri" class="wide" disabled={!at || full || (!enough && !near.blind)} onClick={make}>{!at ? `需靠近「${STATION[kind]?.name}」` : full ? '炉上已排满' : enough || near.blind ? `制作 ${r.out.n * k} 件` : '材料不足'}</Btn></div>
      <p class="hint">{kind === 'hand' ? '手工制作即刻完成。' : `约需 ${dur(r.time * k / sp)}，可离开去做别的事。`}{!touch.value && at && ' 双击配方可直接做一份。'}</p></>
      : <div class="need"><Ico id="lock" size={18} /><span>需先参悟「{getTech(r.tech!)?.name}」</span><Btn sm onClick={() => app.ui.open('tech', { focus: r.tech })}>前往参悟</Btn></div>}
  </> : <Empty icon="craft" title="选一张配方">查看用料与成品。</Empty>}</Side></>;
}
/** 让工坊面板随实体与时刻刷新 */
export const tickNow = () => Math.floor(beat.value / 4);
