/** 行囊：四十八格 + 快捷栏。装备点开就能穿，右边写着和身上那件差多少。秘境内改为灵囊（二十四格，可标记保险格）。 */
import { useState } from 'preact/hooks';
import type { ItemCat, WearSlot } from '../../../shared/types';
import { getBuilding, getItem, getSpecies, NODES } from '../../../shared/data';
import { BeastPic, beastName, Btn, confirmAsk, cx, InfoRow, ItemIcon, Num, Page, SideTab } from '../kit';
import { Ico } from '../icons';
import { compact, toast, touch } from '../local';
import { fav, keyOf, quickOn, setFav } from '../hud/handy';
import { takeUp } from '../hud/quick';
import { Amount, Cell, Empty, type MenuItem, myBag, openMenu, Over, type P, precious, rarName, type Stack, usable, useDrag, useName, usesOf } from './live/core';

import { Coin, Flag, Hero, useDrawer, ItemDetails, Pop } from './live/items';
import { Compare, Five, putOn, wearTag, WearPop } from './live/wear';
import { wearBlock } from '../../../shared/wear';

type Kind = 'all' | 'wear' | 'mat' | 'eat' | 'farm' | 'gear' | 'rare';
const KINDS: Record<Exclude<Kind, 'all'>, ItemCat[]> = { wear: ['wear'], mat: ['mat'], eat: ['food', 'potion'], farm: ['seed', 'fert', 'feed'], gear: ['talisman', 'seal'], rare: ['key', 'loot', 'special'] };
const TYPES: [Kind, string, string][] = [['all','全部','dragonvein'], ['wear','装备','arm_sword_2'], ['mat','材料','wood'], ['eat','食药','bread'], ['farm','农牧','radish'], ['gear','器符','talisman1'], ['rare','珍宝','pearl']];
const HOTKEYS = [1, 2, 3, 4, 5, 6, 7, 8];

export function BagPanel({ app, data, close }: P) {
  const s = app.store, bag = myBag(app), hot = s.hot.value, r = s.realm.value, prof = s.profile.value, [sel, setSel] = useState<number | null>(() => { const i = data?.item ? bag.findIndex(b => b?.id === data.item) : -1; return i < 0 ? bag.findIndex(Boolean) : i; }), [kind, setKind] = useState<Kind>(data?.kind ?? 'all'), [n, setN] = useState(0), [moving, setMoving] = useState(false);
  const drawer = useDrawer();
  const [picked, setPicked] = useState(false);
  const [pop, setPop] = useState<'more' | 'hot' | 'feed' | 'split' | 'drop' | null>(null);
  const [swap, setSwap] = useState<WearSlot | null>(null);
  const cur = sel !== null ? bag[sel] : null, d = cur ? getItem(cur.id) : undefined, used = bag.filter(Boolean).length, safeN = r?.safe.filter(Boolean).length ?? 0;
  const inv = (op: 'move' | 'split' | 'drop' | 'sort' | 'trash', a = 0, b?: number, k?: number) => app.send({ c: 'inv', op, a, b, n: k }), pick = (i: number | null) => { drawer.show(); setPicked(i != null); setPop(null); setSel(i); setN(0); setMoving(false); };
  /* 触屏随手键：不摆八格，只问哪样当常用的 */ const qk = quickOn(app), fk = keyOf(d), liked = !!fk && !!cur && fav.value[fk] === cur.id, like = () => { if (fk && cur) { setFav(fk, cur.id); app.audio.ui('equip'); toast(`${fk === 'food' ? '食物' : '药物'}键以后先用「${d!.name}」`, 'good'); } };
  const setHot = (i: number, id: string | null) => { app.send({ c: 'hot', i, item: id }); app.audio.ui('click'); };
  const wear = (i: number) => { const id = bag[i]!.id, why = wearBlock(id, prof?.lv ?? 1); if (why) { toast(why, 'bad'); app.audio.ui('error'); } else putOn(app, getItem(id)!.wear!.slot, i); };
  const use = (i: number) => { const it = getItem(bag[i]?.id ?? ''); if (it?.wear) return wear(i); if (!usable(it)) return; if (it!.use === 'seal') { app.ui.open('beasts', { mode: 'seal', item: it!.id }); return; } if (it!.use === 'throw' || it!.use === 'plant' || it!.use === 'fert') { let h = hot.indexOf(it!.id); if (qk) { takeUp(app, it!.id); close(); toast(`已拿着「${it!.name}」，按攻击键${it!.use === 'plant' ? '翻地、播种' : '施用'}`); return; } if (h < 0) { h = Math.max(0, hot.indexOf(null)); setHot(h, it!.id); } s.hotSel.value = h; close(); toast(touch.value ? `已手持「${it!.name}」，按攻击键施用` : `已手持「${it!.name}」，左键施用`); return; } app.send({ c: 'useItem', slot: i, aim: app.ctl.aim() }); };
  const quick = (i: number) => { const it = bag[i]; if (!it) return; const at = hot.indexOf(it.id); if (at >= 0) return setHot(at, null); const f = hot.indexOf(null); if (f < 0) return toast('快捷栏已满，拖到想替换的格子上', 'bad'); setHot(f, it.id); };
  const trash = (i: number) => { const it = bag[i]!; confirmAsk(`销毁「${getItem(it.id)?.name}」×${it.n}？\n销毁后无法找回。`, () => { inv('trash', i, undefined, it.n); pick(null); }, '销毁'); };
  const safe = (i: number) => { if (!r) return; if (!r.safe[i] && safeN >= (prof?.safe ?? 2)) return toast(`保险格已用满（${prof?.safe ?? 2} 格）`, 'bad'); app.send({ c: 'safe', slot: i }); };
  const drag = useDrag((from, to) => {
    const [fz, fi] = from.split(':'), a = +fi; if (to === null) { if (fz === 'b') { const it = bag[a]; if (!it) return; inv('drop', a, undefined, it.n); if (sel === a) pick(null); } else setHot(a, null); return; }
    const [tz, ti] = to.split(':'), b = +ti; if (fz === 'b' && tz === 'b') { inv('move', a, b); if (sel === a) pick(b); } else if (fz === 'b' && tz === 'h' && bag[a]) setHot(b, bag[a]!.id); else if (fz === 'h' && tz === 'h') setHot(b, hot[a]);
  });
  const tap = (i: number, e: MouseEvent) => {
    if (e.shiftKey && bag[i]) return quick(i); if (sel !== null && sel !== i && (moving || (!bag[i] && cur && picked))) { inv('move', sel, i); pick(i); return; } pick(bag[i] && (!picked || compact.value || i !== sel) ? i : null);
  };
  const menu = (i: number, e: MouseEvent) => {
    const it = bag[i], x = it && getItem(it.id); if (!it || !x) return; pick(i); const l: MenuItem[] = []; if (x.wear) l.push({ t: '穿上', f: () => wear(i), key: '双击' }); if (usable(x)) l.push({ t: useName(x), f: () => use(i), key: '双击' }); if (!qk && !x.wear) l.push({ t: hot.includes(it.id) ? '移出快捷栏' : '放入快捷栏', f: () => quick(i), key: 'Shift' });
    if (r && !precious(it.id)) l.push({ t: r.safe[i] ? '取消保险' : '放入保险格', f: () => safe(i) }); if (it.n > 1) l.push({ t: '对半拆分', f: () => inv('split', i), off: used >= bag.length }); l.push({ t: '丢下一件', f: () => inv('drop', i, undefined, 1) }); if (it.n > 1) l.push({ t: '整叠丢下', f: () => inv('drop', i, undefined, it.n) }); if (!precious(it.id)) l.push({ t: '销毁', red: true, f: () => trash(i) }); openMenu(e, l);
  };
  const k = cur ? Math.min(n || Math.ceil(cur.n / 2), cur.n) : 1, uses = cur ? usesOf(cur.id) : [], hit = (x: Stack) => kind === 'all' || (!!x && KINDS[kind].includes(getItem(x.id)?.cat ?? 'mat')), full = used >= bag.length;
  const me = s.me;
  const box = !r && [...s.ents.values()].map(e => e.v).filter(v => v.k === 'bld' && getBuilding(v.def ?? '')?.func.t === 'chest' && Math.abs(v.y - me.y) < 8)
    .map(v => ({ v, dist: Math.hypot(v.x - me.x, v.z - me.z) })).filter(b => b.dist <= 7).sort((a, b) => a.dist - b.dist)[0]?.v;
  const hotrow = <div class="it-hot">{HOTKEYS.map((h, i) => {
    const id = hot[i], c = id ? bag.reduce((a, b) => a + (b?.id === id ? b.n : 0), 0) : 0, st = id ? { id, n: Math.max(1, c) } : null;
    return <Cell key={i} s={st} dz={'h:' + i} label={h} dim={!!id && !c} onDown={drag('h:' + i, st)}
      onClick={() => { if (cur && (picked || compact.value || pop)) { setHot(i, cur.id); setPop(null); } else if (id) { const a = bag.findIndex(b => b?.id === id); if (a >= 0) pick(a); } }}
      onContextMenu={() => { if (id) setHot(i, null); }} />;
  })}</div>;
  const openBox = () => { if (box) app.send({ c: 'interact', id: box.id, act: 'open' }); };
  const bar = <div class="it-cap"><Num class={full ? 'bad' : ''}>{used}<small> /{bag.length}</small></Num>{full && '已满'}
    <span class="it-gauge">{Array.from({ length: 12 }, (_, i) => <i key={i} class={i < Math.round(used / bag.length * 12) ? 'it-lit' : ''} />)}</span>
    <button class="it-sort" onClick={() => { inv('sort'); pick(null); }}><Ico id="sort" />整理</button></div>;
  const hint = r ? '倒下时只有保险格里的东西能留住；珍贵之物不受保险。' : touch.value ? '轻点查看，再点空格即可挪过去；长按可拖动。' : '拖动交换，双击使用，Shift 点击放入快捷栏，右键更多操作，拖到丢下区即丢下。';
  const info = r ? <span class="it-tag"><Ico id="shield" />保险 {safeN}/{prof?.safe ?? 2}</span> : <Coin n={prof?.jade ?? 0} />;
  const source = d && NODES.find(x => x.kind !== 'lock' && x.drops.some(o => o.item === d.id && o.chance >= .9));
  const feed = d?.feed && <Btn kind={usable(d) ? undefined : 'pri'} onClick={() => setPop('feed')}><Ico id="paw" />投喂</Btn>;
  const hotBtn = qk ? fk && cur && !liked && <Btn onClick={like}><Ico id="swap" />设为常用</Btn> : !r && cur && !d?.wear && <Btn onClick={() => setPop('hot')}><Ico id="swap" />快捷栏</Btn>;
  const insure = r && cur && !precious(cur.id) && <Btn kind={!usable(d) && !feed ? 'pri' : undefined} onClick={() => safe(sel!)}>{r.safe[sel!] ? '取消保险' : '放入保险格'}</Btn>;
  const early = d?.wear && d.wear.lv > (prof?.lv ?? 1), worn = d?.wear && prof?.wear?.[d.wear.slot];
  const useAction = d?.wear ? <Btn kind="pri" disabled={early || !!r} onClick={() => wear(sel!)}><Ico id={early ? 'lock' : 'shield'} />{r ? '秘境里不能换' : early ? `${d.wear.lv} 级才能用` : worn ? '换上' : '穿上'}</Btn> : usable(d) ? <Btn kind="pri" onClick={() => use(sel!)}><Ico id={d?.food ? 'food' : 'hand'} />{useName(d!)}</Btn> : null;
  const main = useAction || feed || insure;
  const more = <button aria-label="更多" class="btn it-more" onClick={() => setPop('more')}><Ico id="more" /></button>;
  const actions = cur && <>{main || (!r && !qk && <Btn kind="pri" onClick={() => quick(sel!)}><Ico id="swap" />{hot.includes(cur.id) ? '移出快捷栏' : '放入快捷栏'}</Btn>)}{compact.value ? <>{main && hotBtn}{more}</> : <div class="it-actions">{main && hotBtn}{(feed || useAction) && insure}
    {cur.n > 1 && <Btn disabled={full} onClick={() => setPop('split')}><Ico id="split" />拆分</Btn>}
    <Btn kind="red" onClick={() => setPop('drop')}><Ico id="trash" />丢下</Btn>{more}</div>}</>;
  const left = <><nav class="cats scroll">{TYPES.map(([t, name, icon]) => <SideTab key={t} icon={<ItemIcon id={icon} size={52} />} active={t === kind}
    count={bag.filter(x => x && (t === 'all' || KINDS[t].includes(getItem(x.id)?.cat ?? 'mat'))).length} onClick={() => setKind(t)}>{name}</SideTab>)}{compact.value && box && <SideTab icon={<Ico id="chest" />} onClick={openBox}>{getBuilding(box.def!)?.name}</SideTab>}</nav>
    {!compact.value && <div class="it-aside">{!r && !qk && <><h4>快捷栏</h4>{hotrow}</>}<p class="it-hint">{hint}</p></div>}</>;
  const right = cur && d ? <>
    <Hero fold={drawer.fold} art={<ItemIcon id={d.id} size={300} />} name={d.name} tag={d.wear ? wearTag(d.id) : rarName(d.rarity) + '品' + (cur.q && cur.q > 1 ? ' · ' + rarName(cur.q) : '')} n={d.wear ? undefined : cur.n}>
      {!(d.wear && compact.value) && <p class="it-desc">{d.desc.split('。')[0]}。</p>}
    </Hero>
    {d.wear ? <Compare app={app} slot={d.wear.slot} id={d.id} vs /> : <button class="it-card it-summary" aria-label="物品详情" onClick={() => setPop('more')}>
      <p class="it-desc">{d.desc.split('。')[0]}。</p>
      <div class="it-stat">
        {d.feed ? <InfoRow icon={<Ico id="paw" />} label="可投喂" value={'饱食 +' + d.feed.value} /> : d.food?.hp ? <InfoRow icon={<Ico id="heart" />} label="生命" value={'+' + d.food.hp} /> : null}
        {uses.length > 0 && <InfoRow icon={<Ico id="build" />} label="可用于">{uses[0]}{uses.length > 1 && ' 等 ' + uses.length + ' 种'}</InfoRow>}
        {source ? <InfoRow icon={<Ico id="pin" />} label="来处" value={source.name} /> : <InfoRow icon={<Ico id="coin" />} label="售价" value={d.value > 0 ? d.value + ' 灵玉' : '不可售'} />}
      </div>
    </button>}
  </> : <Empty icon="bag" title={used ? '选中一件物品' : '行囊空空'}>{used ? '查看它的来历与用处。' + (qk ? '食物和药可以设为常用，画面右下的小键就先用它。' : '带数字角标的物品已放进快捷栏。') + '' : '对着树木与岩石按住攻击键，走近便会自动拾取。'}</Empty>;
  return <><Page title={r ? '灵囊' : '行囊'} class={cx('it-page p-bag', drawer.cls, r && 'inr')} onClose={close}
    tabs={!compact.value && <><Flag active n={used}>随身</Flag>{box && <Flag n={(box.data as { n?: number })?.n} onClick={openBox}>{getBuilding(box.def!)?.name}</Flag>}</>}
    chips={compact.value ? bar : info} left={left} right={right} foot={actions}>
    {!compact.value && bar}
    {kind === 'wear' && !r && <div class="it-worn"><Five app={app} open={setSwap} size={compact.value ? 40 : 52} /></div>}
    <div class="grid it-grid">{bag.map((x, i) => <Cell key={i} s={x} dz={'b:' + i} sel={sel === i} dim={!!x && !hit(x)} class={cx(r?.safe[i] && 'safe', moving && sel !== i && 'aim')}
      onDown={drag('b:' + i, x)} onClick={e => tap(i, e)} onDblClick={() => use(i)} onContextMenu={e => menu(i, e)}
      label={!qk && x && hot.includes(x.id) ? hot.indexOf(x.id) + 1 : undefined} mark={r?.safe[i] && <Ico id="shield" size={14} />} />)}</div>
    {compact.value && <div class="it-hint">{info} {hint}</div>}
  </Page>
  {pop && cur && d && <Pop title={{ hot: '快捷栏', feed: '投喂', more: d.name, split: '拆分', drop: '丢下' }[pop]} close={() => setPop(null)}>
    {pop === 'hot' ? <>{hotrow}<Btn onClick={() => { quick(sel!); setPop(null); }}>{hot.includes(d.id) ? '移出快捷栏' : '放入快捷栏'}</Btn></> :
      pop === 'feed' ? <Feed app={app} item={cur.id} close={() => setPop(null)} /> :
      pop === 'more' ? <><ItemDetails d={d} q={cur.q} /><div class="it-actions">
        {usable(d) && feed}{hotBtn}{insure}{touch.value && <Btn onClick={() => { setMoving(true); setPop(null); toast('点选要放到的格子'); }}>移动</Btn>}
        {cur.n > 1 && <Btn disabled={full} onClick={() => setPop('split')}>拆分</Btn>}<Btn onClick={() => setPop('drop')}>丢下</Btn>
        {!precious(d.id) && <Btn kind="red" onClick={() => { setPop(null); trash(sel!); }}>销毁</Btn>}</div><p>{hint}</p></> :
      <><div class="row"><ItemIcon id={d.id} size={60} />{d.name} ×{cur.n}</div>
        {cur.n > 1 && <Amount v={k} set={setN} max={cur.n} />}
        <Btn kind="pri" disabled={pop === 'split' && (full || k >= cur.n)} onClick={() => { inv(pop, sel!, undefined, k); if (pop === 'drop' && k >= cur.n) pick(null); setPop(null); }}>{pop === 'split' ? '拆出' : '丢下'} {k}</Btn></>}
  </Pop>}{swap && <WearPop key={swap} app={app} slot={swap} close={() => setSwap(null)} />}<Over /></>;
}

function Feed({ app, item, close }: P & { item: string }) {
  const food = getItem(item)?.feed;
  const list = app.store.beasts.value.flatMap(b => {
    const ranch = getSpecies(b.sp)?.ranch, like = item === 'feed_royal' || ranch?.likes.includes(item);
    return like || (food && ranch?.feed.includes(food.tag)) ? [{ b, like }] : [];
  }).sort((a, b) => a.b.hunger - b.b.hunger);
  return list.length ? <>{list.map(({ b, like }) => <button class="it-eater" key={b.uid} disabled={!like && b.hunger >= 98}
    onClick={() => { app.send({ c: 'beast', op: 'feed', uid: b.uid, arg: item }); app.audio.ui('ok'); close(); }}>
    <BeastPic sp={b.sp} shiny={b.shiny} />{beastName(b)}{like && ' · 最爱'}<span>饱食 {Math.round(b.hunger)}</span>
  </button>)}</> : <Empty icon="paw" title="还没有爱吃它的灵兽" />;
}
