/** 科技图谱：六脉横陈，左起为浅、右行渐深；拖动漫游，点选参悟 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import type { IconShape, TechDef } from '../../../shared/types';
import { BUILDINGS, getItem, getTech, getWorld, RECIPES, TECHS } from '../../../shared/data';
import { SLOT_INFO } from '../../../shared/data/elements';
import { shapeIcon } from '../../render/icons';
import { Hero } from './spirit/info';
import './spirit/tech.css';
import { Page, SideTab, Sticker, Num, Btn, cx, ItemIcon, ItemTip, Stats, tipProps } from '../kit';
import { Ico } from '../icons';
import { vw, compact } from '../local';
import { BoxNote, Empty, Mats, narrow, Over, type P, Side, useNear } from './live/core';
import { BldPic } from './live/thumb';

type Br = TechDef['branch'];
const BR: Record<Br, { name: string; note: string; c: string; ico: [IconShape, string, string] }> = {
  survive: { name: '求生', note: '冶炼 炊事 丹道 淬体', c: '#e88a5a', ico: ['heart', '#d9523a', '#f2a070'] }, farm: { name: '农牧', note: '耕作 育种 牧养', c: '#c2cc62', ico: ['grain', '#c8a040', '#f0d878'] }, spirit: { name: '灵契', note: '灵纹 阵谱 契符', c: '#6fd8ae', ico: ['talisman', '#e6bd63', '#d9523a'] },
  build: { name: '营造', note: '建材 居所 储藏', c: '#d8b078', ico: ['hammer', '#8a8f98', '#c8a060'] }, realm: { name: '界域', note: '星门 秘境 保险', c: '#a898ec', ico: ['orb', '#7858c8', '#c8a8ff'] }, mech: { name: '机巧', note: '供电 灵路 天工', c: '#76bfe0', ico: ['gear', '#c89a50', '#f0d090'] },
};
const ORDER = Object.keys(BR) as Br[];
/** 静态布局：每脉只占用到的行 */
function layout(CW: number, RH: number, NW: number, NH: number, PADX: number, GAP: number) {
  const pos = new Map<string, { x: number; y: number }>(), lanes: { b: Br; y: number; h: number }[] = []; let y = PADX === 116 ? 26 : 46;
  for (const b of ORDER) { const l = TECHS.filter(t => t.branch === b), cols = [...new Set(l.map(t => t.col))].sort((a, c) => a - c); for (const t of l) pos.set(t.id, { x: PADX + t.tier * CW, y: y + cols.indexOf(t.col) * RH }); const h = cols.length * RH; lanes.push({ b, y, h }); y += h + GAP; }
  const links = TECHS.flatMap(t => t.req.map(r => ({ from: r, to: t.id, cross: getTech(r)?.branch !== t.branch })));
  return { pos, lanes, links, NW, NH, GAP, w: PADX + 7 * CW - (CW - NW) + 30, h: y - GAP + 30 };
}
const station = layout(196, 74, 158, 56, 116, 44), desktop = layout(275, 138, 222, 106, 26, 68), mobile = layout(177, 86, 145, 66, 10, 48);
/** 该科技开启的内容 */
const opens = (id: string) => ({ blds: BUILDINGS.filter(b => b.tech === id), recs: RECIPES.filter(r => r.tech === id) });
/** 节点图标：优先用它开启的第一件成品，其次本脉徽记 */
const face = (t: TechDef, size = 30) => { const o = opens(t.id), r = o.recs[0]?.out.id; return size > 30 && o.blds.length ? <BldPic id={o.blds[0].id} size={size} /> : r ? <ItemIcon id={r} size={size} /> : <Sticker src={shapeIcon(...BR[t.branch].ico)} size={size} />; };

export function TechMap({ app, focus, close }: { app: App; focus?: string; close?: () => void }) {
  const L = !close ? station : compact.value ? mobile : desktop, { NW, NH, GAP } = L;
  const p = app.store.progress.value, insight = app.store.profile.value?.insight ?? 0, near = useNear(app), done = useMemo(() => new Set(p.tech), [p.tech]), avail = (t: TechDef) => t.req.every(r => done.has(r)), able = (t: TechDef) => !done.has(t.id) && avail(t) && insight >= t.insight && near.ok(t.cost);
  const [sel, setSel] = useState<string | null>((focus && getTech(focus) ? focus : undefined) ?? (!close && narrow() ? null : (TECHS.find(able) ?? TECHS.find(t => !done.has(t.id) && avail(t)) ?? TECHS[0]).id)), box = useRef<HTMLDivElement>(null), [lane, setLane] = useState<Br>(getTech(sel ?? '')?.branch ?? 'survive'), cur = getTech(sel ?? ''), just = useRef(new Set(p.tech));
  const jump = (b: Br, smooth = true) => { const l = L.lanes.find(x => x.b === b)!; box.current?.scrollTo({ top: l.y - 46, left: 0, behavior: smooth ? 'smooth' : 'auto' }); setLane(b); };
  useEffect(() => { const e = box.current, q = L.pos.get(sel ?? TECHS[0].id); if (e && q) e.scrollTo({ left: Math.max(0, q.x - e.clientWidth / 2 + NW / 2), top: Math.max(0, q.y - e.clientHeight / 2 + NH / 2) }); }, [L]);
  // 鼠标拖动漫游（触屏用原生滚动）
  const pan = (e: PointerEvent) => { const el = box.current!; if (e.pointerType !== 'mouse' || e.button) return; let x = e.clientX, y = e.clientY, moved = 0, vx = 0, vy = 0; const mv = (v: PointerEvent) => { vx = v.clientX - x; vy = v.clientY - y; moved += Math.abs(vx) + Math.abs(vy); if (moved > 5) { el.classList.add('pan'); el.scrollLeft -= vx; el.scrollTop -= vy; } x = v.clientX; y = v.clientY; }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (moved > 5) { const eat = (c: Event) => c.stopPropagation(); addEventListener('click', eat, true); setTimeout(() => { removeEventListener('click', eat, true); el.classList.remove('pan'); }, 40); const glide = () => { vx *= .92; vy *= .92; el.scrollLeft -= vx; el.scrollTop -= vy; if (Math.abs(vx) + Math.abs(vy) > .6 && el.isConnected) requestAnimationFrame(glide); }; glide(); } }; addEventListener('pointermove', mv); addEventListener('pointerup', up); };
  const [edge, setEdge] = useState(0), measure = () => { const e = box.current; if (e) setEdge((e.scrollLeft > 12 ? 1 : 0) + (e.scrollLeft < e.scrollWidth - e.clientWidth - 12 ? 2 : 0)); }, slide = (k: number) => box.current?.scrollBy({ left: k * box.current.clientWidth * .7, behavior: 'smooth' }); useEffect(() => { measure(); }, [vw.value]);
  const scrolled = () => { const e = box.current; if (!e) return; measure(); const end = e.scrollTop > e.scrollHeight - e.clientHeight - 6, m = end ? e.scrollHeight : e.scrollTop + e.clientHeight * .35; let b = lane; for (const l of L.lanes) if (l.y - GAP <= m) b = l.b; if (b !== lane) setLane(b); };
  const learn = () => { app.send({ c: 'tech', id: cur!.id }); app.audio.ui('ok'); };
  const o = cur && opens(cur.id), st = cur && (done.has(cur.id) ? 'done' : avail(cur) ? 'open' : 'lock');
  const nav = <nav class="lanes">{ORDER.map(b => { const l = TECHS.filter(t => t.branch === b), n = l.filter(t => done.has(t.id)).length, hot = l.some(able); return close ? <SideTab key={b} active={lane === b} icon={<Sticker src={shapeIcon(...BR[b].ico)} size={50} />} onClick={() => jump(b)}>{BR[b].name}{hot && <i class="sr-hot" />}<Num>{n}/{l.length}</Num></SideTab> : <button key={b} class={cx(lane === b && 'act')} style={{ '--c': BR[b].c } as any} onClick={() => jump(b)}><b>{BR[b].name}</b><em>{n}/{l.length}</em>{hot && <i class="dot" />}</button>; })}</nav>;
  const tree = <div class="skybox"><div class="sky" ref={box} onPointerDown={pan} onScroll={scrolled}><div class="field" style={{ width: L.w, height: L.h }}>
      <svg width={L.w} height={L.h} aria-hidden="true">{L.lanes.map(l => <line key={l.b} x1={14} x2={L.w - 14} y1={l.y + l.h + GAP / 2 - 12} y2={l.y + l.h + GAP / 2 - 12} class="sepr" />)}
        {[...L.links].sort((a, b) => +done.has(a.from) - +done.has(b.from)).map(k => { const a = L.pos.get(k.from)!, b = L.pos.get(k.to)!, x1 = a.x + NW, y1 = a.y + NH / 2, x2 = b.x, y2 = b.y + NH / 2, on = done.has(k.from) && done.has(k.to), ready = !on && done.has(k.from), hi = sel === k.to || sel === k.from, dx = x2 > x1 ? Math.max(18, (x2 - x1) * .5) : 46; return <path key={k.from + k.to} class={cx('lk', on && 'on', ready && 'rd', k.cross && 'cr', hi && 'hi')} style={{ '--c': BR[getTech(k.to)!.branch].c } as any} d={`M${x1} ${y1}C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`} />; })}</svg>
      {L.lanes.map(l => <div key={l.b} class="lname" style={{ top: close ? l.y - 43 : l.y + l.h / 2 - 9 - 50, '--c': BR[l.b].c } as any}><b>{BR[l.b].name[0]}{!close && <br />}{BR[l.b].name[1]}</b><span>{BR[l.b].note.split(' ').map(x => <i key={x}>{x}</i>)}</span></div>)}
      {TECHS.map(t => { const q = L.pos.get(t.id)!, k = done.has(t.id) ? 'done' : avail(t) ? 'open' : 'lock'; return <button key={t.id} class={cx('node', k, sel === t.id && 'act', able(t) && 'able', k === 'done' && !just.current.has(t.id) && 'new')} style={{ left: q.x, top: q.y, width: NW, height: NH, '--c': BR[t.branch].c } as any} onClick={() => setSel(t.id)}><span class="ic">{face(t,close ? 72 : 30)}</span><span class="nm"><b>{t.name}</b><em>{k === 'done' ? '已参悟' : <>悟性 <u class={insight >= t.insight ? '' : 'bad'}>{t.insight}</u></>}</em></span></button>; })}
    </div></div>{edge & 1 ? <button class="edge l" aria-label="往浅处看" onClick={() => slide(-1)}><Ico id="back" size={20} /></button> : null}{edge & 2 ? <button class="edge r" aria-label="往深处看" title="右侧还有更深的科技，也可按住空白处拖动" onClick={() => slide(1)}><Ico id="back" size={20} /></button> : null}</div>;
  const act = cur && st !== 'done' && <Btn kind="pri" class="wide" disabled={st === 'lock' || insight < cur.insight || (!near.ok(cur.cost) && !near.blind)} onClick={learn}>{close && <Ico id="tech" />}{st === 'lock' ? '前置未通' : insight < cur.insight ? '悟性不足' : near.ok(cur.cost) || near.blind ? close ? '研究' : '参悟' : '材料不足'}</Btn>;
  const detail = cur && o ? <>
    {close ? <Hero art={face(cur, 300)} title={cur.name} badge={<span class="sr-tag">{BR[cur.branch].name} · 第 {cur.tier+1} 重</span>} /> : <div class="hd"><span class="big" style={{ borderColor: BR[cur.branch].c }}>{face(cur)}</span><div class="grow"><h3>{cur.name}</h3><p style={{ color: BR[cur.branch].c }}>{BR[cur.branch].name} · 第 {cur.tier + 1} 重</p></div></div>}<div class={close ? "sr-tech-info" : undefined}><p class="desc">{cur.desc}</p>
    {cur.unlock?.slot && <div class="gain"><Ico id="array" size={18} />解锁灵阵 {cur.unlock.slot.map(s => SLOT_INFO[s].full).join('、')}</div>}{cur.unlock?.world && <div class="gain"><Ico id="gate" size={18} />通往「{getWorld(cur.unlock.world)?.name}」</div>}{cur.unlock?.stats && <div class="gain"><Ico id="party" size={18} /><Stats s={cur.unlock.stats} /></div>}
    {cur.req.length > 0 && st !== 'done' && <><h4 class="sub">前置</h4><div class="row wrap">{cur.req.map(r => <button key={r} class={cx('chip', done.has(r) && 'ok')} onClick={() => { setSel(r); const e = box.current, q = L.pos.get(r); if (e && q) e.scrollTo({ left: q.x - e.clientWidth / 2 + NW / 2, top: q.y - e.clientHeight / 2 + NH / 2, behavior: 'smooth' }); }}>{getTech(r)?.name}</button>)}</div></>}
    {st === 'done' ? <div class="seal-ok">已参悟</div> : <><h4 class="sub">所需</h4><ul class="mats"><li class={insight >= cur.insight ? '' : 'no'}><i class="ip ins"><Ico id="tech" size={18} /></i><span>悟性</span><b>{insight}<i>/{cur.insight}</i></b></li></ul><Mats list={cur.cost} near={near} /><BoxNote near={near} />
      {!close && <div class="acts">{act}</div>}
      {insight < cur.insight && <p class="hint">完成任务、收录图鉴、触发新的元素反应、研读残简都能增长悟性。</p>}</>}
    {(o.blds.length > 0 || o.recs.length > 0) && <><h4 class="sub">可得</h4><div class="opens">{o.blds.map(b => <span key={b.id} {...tipProps(() => <><h4>{b.name}</h4>{b.desc}</>)}><BldPic id={b.id} size={48} /><em>{b.name}</em></span>)}{o.recs.map(r => <span key={r.id} {...tipProps(() => <ItemTip id={r.out.id} />)}><i class="ip"><ItemIcon id={r.out.id} size={36} /></i><em>{getItem(r.out.id)?.name}</em></span>)}</div></>}
    </div>
  </> : <Empty icon="tech" title="选一处脉节">看它能带来什么。</Empty>;
  if (!close) return <><div class="tmap">{nav}{tree}</div><Side open={!!cur} onClose={() => setSel(null)}>{detail}</Side></>;
  return <Page title="科技" class="sr p-tech" onClose={close} left={nav}
    tabs={<span class="sr-tech-count">已参悟 <Num>{done.size} / {TECHS.length}</Num></span>}
    chips={<span class="sr-pill jd"><Ico id="tech" />悟性 <Num>{insight}</Num></span>}
    right={cur || !narrow() ? <div key={sel}>{detail}</div> : null}
    foot={cur && narrow() ? <><button class="sr-grab" aria-label="收起" onClick={() => setSel(null)}><Ico id="down" /></button>{act}</> : act}>{tree}</Page>;
}
export function TechPanel({ app, data, close }: P) {
  return <><TechMap app={app} focus={data?.focus} key={data?.focus} close={close} /><Over /></>;
}
