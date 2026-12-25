/** 营造：按类别挑选建筑，点击即进入放置；另有拆除 */
import { useEffect, useState } from 'preact/hooks';
import type { BuildingDef, IconShape } from '../../../shared/types';
import { BUILDINGS, getBuilding, getTech, RECIPES } from '../../../shared/data';
import { getLocal, setLocal } from '../../net/saves';
import { Btn, cx, Panel } from '../kit';
import { Ico } from '../icons';
import { toast, touch } from '../local';
import { BoxNote, Cats, Chip, Empty, inRealm, Mats, Over, type P, Side, useNear } from './live/core';
import { BldPic, prewarm } from './live/thumb';

type Cat = 'recent' | BuildingDef['cat'];
const CATS: [Cat, string, IconShape, string, string][] = [['recent', '常用', 'star', '#e6bd63', '#fff0c0'], ['struct', '屋舍', 'brick', '#b0643c', '#d8a070'], ['station', '工坊', 'hammer', '#8a8f98', '#c8a060'], ['farm', '农事', 'grain', '#c8a040', '#f0d878'], ['ranch', '牧养', 'egg', '#d8c8a8', '#fff4e0'], ['spirit', '灵枢', 'crystal', '#58c8a0', '#c8ffe8'], ['portal', '界域', 'orb', '#7858c8', '#c8a8ff'], ['decor', '器用', 'lantern', '#d9523a', '#f2cc6a']];
const MATS: [string, string][] = [['wood', '木作'], ['stone', '石作'], ['glass', '琉璃']];
/** 建筑功能的一行说明 */
export function facts(d: BuildingDef): [string, string][] {
  const f = d.func, l: [string, string][] = [['占地', `${d.size[0]} × ${d.size[2]} 步，高 ${d.size[1]}`], ['坚固', String(d.hp)]];
  if (f.t === 'chest') l.push(['容量', `${f.slots} 格`]); if (f.t === 'station') l.push(['配方', `${RECIPES.filter(r => r.station === f.kind).length} 种`], ['炉速', `×${f.speed}`]); if (f.t === 'plot') l.push(['苗位', `${f.slots} 格`]); if (f.t === 'ranch') l.push(['放养', `${f.slots} 只，方圆 ${f.radius} 步`]); if (f.t === 'trough') l.push(['料格', `${f.slots} 格`]); if (f.t === 'light') l.push(['照明', `${f.radius} 步`]); if (f.t === 'heater') l.push([f.temp > 0 ? '取暖' : '降温', `${f.radius} 步内 ${f.temp > 0 ? '+' : ''}${f.temp}℃`]); if (f.t === 'decor' && f.comfort) l.push(['温馨', `+${f.comfort}`]);
  if (d.glow) l.push(['照明', `${d.glow} 步`]); if (d.warm) l.push(['取暖', `${d.warm[0]} 步内 +${d.warm[1]}℃`]); if (d.power) l.push([d.power > 0 ? '耗电' : '发电', String(Math.abs(d.power))]); if (d.limit) l.push(['限建', `每界 ${d.limit} 座`]); return l;
}
export function BuildPanel({ app, data, close }: P) {
  const near = useNear(app), done = app.store.progress.value.tech, recent = getLocal<string[]>('builds', []).filter(x => getBuilding(x)), first = getBuilding(data?.focus ?? ''), [cat, setCat] = useState<Cat>(first?.cat ?? (recent.length ? 'recent' : 'struct')), [mat, setMat] = useState('wood'), [ready, setReady] = useState(false), [sel, setSel] = useState<string | null>(first?.id ?? null), ok = (d: BuildingDef) => !d.tech || done.includes(d.tech), realm = inRealm(app);
  useEffect(() => prewarm(BUILDINGS.map(b => b.id)), []);
  const list = (cat === 'recent' ? recent.map(x => getBuilding(x)!) : BUILDINGS.filter(b => b.cat === cat && (cat !== 'struct' || b.id.endsWith('_' + mat) || (mat === 'wood' && !/_(wood|stone|glass)$/.test(b.id))))).filter(b => !ready || (ok(b) && near.ok(b.cost))), shown = cat === 'recent' ? list : [...list].sort((a, b) => +ok(b) - +ok(a)), cur = getBuilding(sel ?? '') ?? (touch.value ? undefined : shown[0]);
  const go = (d: BuildingDef) => { if (realm) return toast('秘境之中无法营造', 'bad'); if (!ok(d)) { setSel(d.id); return toast(`需先参悟「${getTech(d.tech!)?.name}」`, 'bad'); } if (!near.ok(d.cost) && !near.blind) { setSel(d.id); return toast('材料不足：' + d.cost.filter(c => near.have(c.id) < c.n).map(c => c.n - near.have(c.id)).length + ' 种材料还差一些', 'bad'); } setLocal('builds', [d.id, ...recent.filter(x => x !== d.id)].slice(0, 12)); close(); app.ctl.build(d.id); };
  return <><Panel title="营造" class="ec p-build fullh" onClose={close} bodyClass="split" sub={realm ? <span class="bad">秘境之中无法营造</span> : undefined} right={<Btn sm kind="red" disabled={realm} title="拆除返还七成材料" onClick={() => { close(); app.ctl.build('demolish'); }}>拆除</Btn>}>
    <div class="main"><Cats<Cat> items={CATS} value={cat} onChange={c => { setCat(c); setSel(null); }} />
      <div class="tools">{cat === 'struct' && MATS.map(([k, n]) => <Chip key={k} on={mat === k} onClick={() => setMat(k)}>{n}</Chip>)}<span class="sp" /><Chip on={ready} onClick={() => setReady(!ready)}>只看可建</Chip></div>
      <div class="blds scroll">{shown.map(d => { const lk = !ok(d), can = !realm && !lk && near.ok(d.cost); return <button key={d.id} class={cx('bld', cur?.id === d.id && 'act', lk && 'lock', can && 'can')} onMouseMove={e => { if (!touch.value && cur?.id !== d.id && (e.movementX || e.movementY)) setSel(d.id); /* 只认真的移动：开面板时光标恰好停在某张卡上不算，免得冲掉指引选好的那张 */ }} onFocus={() => setSel(d.id)} onClick={() => touch.value ? setSel(d.id) : go(d)}><BldPic id={d.id} size={84} /><b>{d.name}</b>{lk ? <em><Ico id="lock" size={12} />未参悟</em> : <em>{can ? '可建' : realm ? '秘境中不可' : '缺材料'}</em>}</button>; })}
        {!shown.length && <Empty icon="build" title={cat === 'recent' ? '还没有常用的建筑' : '眼下没有能建的'}>{cat === 'recent' ? '建过的会记在这里，下次更快。' : '关掉「只看可建」，看看还缺什么材料。'}</Empty>}</div>
    </div>
    <Side open={!!cur} onClose={() => setSel(null)}>{cur ? <>
      <div class="hd"><BldPic id={cur.id} size={96} /><div class="grow"><h3>{cur.name}</h3><p class="mute">{CATS.find(c => c[0] === cur.cat)?.[1]}</p></div></div><p class="desc">{cur.desc}</p>
      <dl class="facts">{facts(cur).map(([k, v]) => <div key={k + v}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <h4 class="sub">材料</h4><Mats list={cur.cost} near={near} /><BoxNote near={near} />
      {ok(cur) ? <div class="acts"><Btn kind="pri" class="wide" disabled={realm || (!near.ok(cur.cost) && !near.blind)} onClick={() => go(cur)}>{realm ? '回到诸界再动工' : near.ok(cur.cost) || near.blind ? '动工' : '材料不足'}</Btn></div> : <div class="need"><Ico id="lock" size={18} /><span>需先参悟「{getTech(cur.tech!)?.name}」</span><Btn sm onClick={() => app.ui.open('tech', { focus: cur.tech })}>前往参悟</Btn></div>}
      <p class="hint">{touch.value ? '动工后拖动视角选位，点放置键落成。' : '点击卡片即可动工；放置时滚轮旋转，右键收手。'}</p>
    </> : <Empty icon="build" title="选一座建筑">看看它要用什么材料。</Empty>}</Side>
  </Panel><Over /></>;
}
