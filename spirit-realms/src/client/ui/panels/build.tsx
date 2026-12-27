/** 营造：按类别挑选建筑，点击即进入放置；另有拆除 */
import { useEffect, useState } from 'preact/hooks';
import type { BuildingDef } from '../../../shared/types';
import { BUILDINGS, getBuilding, getTech, RECIPES } from '../../../shared/data';
import { getLocal, setLocal } from '../../net/saves';
import { Btn, cx, ItemIcon, Page, SideTab, InfoRow } from '../kit';
import { Ico } from '../icons';
import { compact, toast, touch } from '../local';
import { BoxNote, Empty, inRealm, Over, type P, useNear } from './live/core';
import { Costs, Flag, Hero, useDrawer, Needs, Pop } from './live/items';
import { BldPic, prewarm } from './live/thumb';

type Cat = 'recent' | BuildingDef['cat'];
const CATS: [Cat, string, string][] = [['recent','常用','starfruit'], ['struct','屋舍','plank'], ['station','工坊','pick1'], ['farm','农事','seed_radish'], ['ranch','牧养','egg'], ['spirit','灵枢','crystal'], ['portal','界域','dewdrop'], ['decor','器用','milktea']];
const MATS: [string, string][] = [['wood', '木作'], ['stone', '石作'], ['glass', '琉璃']];
/** 建筑功能的一行说明 */
export function facts(d: BuildingDef): [string, string][] {
  const f = d.func, l: [string, string][] = [['占地', `${d.size[0]} × ${d.size[2]} 步，高 ${d.size[1]}`], ['坚固', String(d.hp)]];
  if (f.t === 'chest') l.push(['容量', `${f.slots} 格`]); if (f.t === 'station') l.push(['配方', `${RECIPES.filter(r => r.station === f.kind).length} 种`], ['炉速', `×${f.speed}`]); if (f.t === 'plot') l.push(['苗位', `${f.slots} 格`]); if (f.t === 'ranch') l.push(['放养', `${f.slots} 只，方圆 ${f.radius} 步`]); if (f.t === 'trough') l.push(['料格', `${f.slots} 格`]); if (f.t === 'light') l.push(['照明', `${f.radius} 步`]); if (f.t === 'heater') l.push([f.temp > 0 ? '取暖' : '降温', `${f.radius} 步内 ${f.temp > 0 ? '+' : ''}${f.temp}℃`]); if (f.t === 'decor' && f.comfort) l.push(['温馨', `+${f.comfort}`]);
  if (d.glow) l.push(['照明', `${d.glow} 步`]); if (d.warm) l.push(['取暖', `${d.warm[0]} 步内 +${d.warm[1]}℃`]); if (d.power) l.push([d.power > 0 ? '耗电' : '发电', String(Math.abs(d.power))]); if (d.limit) l.push(['限建', `每界 ${d.limit} 座`]); return l;
}
export function BuildPanel({ app, data, close }: P) {
  const near = useNear(app), done = app.store.progress.value.tech, recent = getLocal<string[]>('builds', []).filter(x => getBuilding(x)), first = getBuilding(data?.focus ?? ''), [cat, setCat] = useState<Cat>(first?.cat ?? (recent.length ? 'recent' : 'struct')), [mat, setMat] = useState(MATS.find(([k]) => first?.id.endsWith('_' + k))?.[0] ?? 'wood'), [ready, setReady] = useState(false), [sel, setSel] = useState<string | null>(first?.id ?? null), ok = (d: BuildingDef) => !d.tech || done.includes(d.tech), realm = inRealm(app);
  useEffect(() => prewarm(BUILDINGS.map(b => b.id)), []);
  const list = (cat === 'recent' ? recent.map(x => getBuilding(x)!) : BUILDINGS.filter(b => b.cat === cat && (cat !== 'struct' || b.id.endsWith('_' + mat) || (mat === 'wood' && !/_(wood|stone|glass)$/.test(b.id))))).filter(b => !ready || (ok(b) && near.ok(b.cost))), shown = cat === 'recent' ? list : [...list].sort((a, b) => +ok(b) - +ok(a)), cur = shown.find(b => b.id === sel) ?? shown[0];
  const go = (d: BuildingDef) => { if (realm) return toast('秘境之中无法营造', 'bad'); if (!ok(d)) { setSel(d.id); return toast(`需先参悟「${getTech(d.tech!)?.name}」`, 'bad'); } if (!near.ok(d.cost) && !near.blind) { setSel(d.id); return toast('材料不足：' + d.cost.filter(c => near.have(c.id) < c.n).map(c => c.n - near.have(c.id)).length + ' 种材料还差一些', 'bad'); } setLocal('builds', [d.id, ...recent.filter(x => x !== d.id)].slice(0, 12)); close(); app.ctl.build(d.id); };
  const tabs = cat === 'struct' && <>{MATS.map(([k, name]) => <Flag key={k} active={mat === k} onClick={() => { setMat(k); setSel(null); }}>{name}</Flag>)}</>;
  const tip = touch.value ? '动工后拖动视角选位，点放置键落成。' : '点击卡片即可动工；放置时滚轮旋转，右键收手。';
  const chips = <><button class="it-tool" aria-pressed={ready} onClick={() => setReady(!ready)}>{ready && <Ico id="check" />}只看可建</button>
    <button class="it-tool bad" disabled={realm} title="拆除返还七成材料" onClick={() => { close(); app.ctl.build('demolish'); }}><Ico id="trash" />拆除</button></>;
  const left = <><nav class="cats scroll">{CATS.map(([key, name, icon]) => <SideTab key={key} icon={<ItemIcon id={icon} size={52} />} active={cat === key}
    count={key === 'recent' ? recent.length : BUILDINGS.filter(d => d.cat === key).length} onClick={() => { setCat(key); setSel(null); }}>{name}</SideTab>)}</nav>
    {!compact.value && <div class="it-aside"><p class="it-hint">{tip}</p><BoxNote near={near} /></div>}</>;
  const [detail, setDetail] = useState(false);
  const drawer = useDrawer();
  const right = cur ? <>
    <div class="it-product"><Hero fold={drawer.fold} art={<BldPic id={cur.id} size={290} />} name={cur.name} tag={CATS.find(c => c[0] === cur.cat)?.[1]}><p>{cur.desc.split('。')[0]}。</p></Hero><button onClick={() => setDetail(true)} aria-label="建筑详情"><Ico id="book" /></button></div>
    <Needs list={cur.cost} near={near} />
    {!compact.value && <button class="it-info" onClick={() => setDetail(true)}>占地 {cur.size[0]} × {cur.size[2]} 步　坚固 {cur.hp}　详情 ›</button>}
  </> : <Empty icon="build" title="选一座建筑">看看它要用什么材料。</Empty>;
  const foot = cur && (ok(cur) ? <Btn kind="pri" disabled={realm || (!near.ok(cur.cost) && !near.blind)} onClick={() => go(cur)}><Ico id="build" />{realm ? '回到诸界再动工' : near.ok(cur.cost) || near.blind ? '动工放置' : '材料不足'}</Btn> :
    <Btn kind="pri" onClick={() => app.ui.open('tech', { focus: cur.tech })}><Ico id="lock" />参悟「{getTech(cur.tech!)?.name}」</Btn>);
  return <><Page class={cx('it-page p-build', drawer.cls)} title="营造" onClose={close} left={left} right={right} foot={foot} tabs={!compact.value && tabs} chips={chips}>
    {realm && <p class="bad">秘境之中无法营造</p>}
    {compact.value && tabs && <div class="it-mat">{tabs}</div>}
    <div class="it-list">{shown.map(d => {
      const lk = !ok(d), can = !realm && !lk && near.ok(d.cost);
      return <button key={d.id} class={cx('bld it-tile', cur?.id === d.id && 'act', lk && 'lock', can && 'can')}
        onMouseMove={e => { if (!touch.value && cur?.id !== d.id && (e.movementX || e.movementY)) setSel(d.id); }}
        onFocus={() => setSel(d.id)} onClick={() => { drawer.show(); if (touch.value) setSel(d.id); else go(d); }}>
        <span class="it-pic"><BldPic id={d.id} size={104} /></span><span class="it-text">{d.name}<Costs list={d.cost} near={near} />
          <small>{lk ? <><Ico id="lock" size={13} />未参悟</> : can ? '可建' : realm ? '秘境中不可' : '缺材料'}</small></span>
      </button>;
    })}</div>
    {!shown.length && <Empty icon="build" title={cat === 'recent' ? '还没有常用的建筑' : '眼下没有能建的'}>{cat === 'recent' ? '建过的会记在这里，下次更快。' : '关掉「只看可建」，看看还缺什么材料。'}</Empty>}
  </Page>{detail && cur && <Pop title={cur.name} close={() => setDetail(false)}>
    <p>{cur.desc}</p><div>{facts(cur).map(([key, v]) => <InfoRow key={key + v} label={key} value={v} />)}</div><BoxNote near={near} />
    <p>{tip}</p>
  </Pop>}<Over /></>;
}
