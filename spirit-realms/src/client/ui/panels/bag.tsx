/** 行囊：四十八格 + 快捷栏。秘境内改为灵囊（二十四格，可标记保险格）。 */
import { useState } from 'preact/hooks';
import type { ItemCat } from '../../../shared/types';
import { getItem } from '../../../shared/data';
import { Btn, confirmAsk, cx, Panel } from '../kit';
import { Ico } from '../icons';
import { num, toast, touch } from '../local';
import { Amount, Cats, Cell, Empty, Facts, Head, inRealm, type MenuItem, myBag, narrow, openMenu, Over, type P, precious, Side, Source, type Stack, usable, useDrag, useName, usesOf } from './live/core';

type Kind = 'all' | 'mat' | 'eat' | 'farm' | 'gear' | 'rare';
const KINDS: Record<Exclude<Kind, 'all'>, ItemCat[]> = { mat: ['mat'], eat: ['food', 'potion'], farm: ['seed', 'fert', 'feed'], gear: ['tool', 'talisman', 'seal'], rare: ['key', 'loot', 'special'] };
const HOTKEYS = [1, 2, 3, 4, 5, 6, 7, 8];

export function BagPanel({ app, data, close }: P) {
  const s = app.store, bag = myBag(app), hot = s.hot.value, r = s.realm.value, prof = s.profile.value, [sel, setSel] = useState<number | null>(() => { const i = data?.item ? bag.findIndex(b => b?.id === data.item) : -1; return i < 0 ? null : i; }), [kind, setKind] = useState<Kind>('all'), [n, setN] = useState(0), [moving, setMoving] = useState(false);
  const cur = sel !== null ? bag[sel] : null, d = cur ? getItem(cur.id) : undefined, used = bag.filter(Boolean).length, safeN = r?.safe.filter(Boolean).length ?? 0;
  const inv = (op: 'move' | 'split' | 'drop' | 'sort' | 'trash', a = 0, b?: number, k?: number) => app.send({ c: 'inv', op, a, b, n: k }), pick = (i: number | null) => { setSel(i); setN(0); setMoving(false); };
  const setHot = (i: number, id: string | null) => { app.send({ c: 'hot', i, item: id }); app.audio.ui('click'); };
  const use = (i: number) => { const it = getItem(bag[i]?.id ?? ''); if (!usable(it)) return; if (it!.use === 'seal') { app.ui.open('beasts', { mode: 'seal', item: it!.id }); return; } if (it!.use === 'throw' || it!.use === 'plant' || it!.use === 'fert') { let h = hot.indexOf(it!.id); if (h < 0) { h = Math.max(0, hot.indexOf(null)); setHot(h, it!.id); } s.hotSel.value = h; close(); toast(touch.value ? `已手持「${it!.name}」，点快捷栏施用` : `已手持「${it!.name}」，左键施用`); return; } app.send({ c: 'useItem', slot: i, aim: app.ctl.aim() }); };
  const quick = (i: number) => { const it = bag[i]; if (!it) return; const at = hot.indexOf(it.id); if (at >= 0) return setHot(at, null); const f = hot.indexOf(null); if (f < 0) return toast('快捷栏已满，拖到想替换的格子上', 'bad'); setHot(f, it.id); };
  const trash = (i: number) => { const it = bag[i]!; confirmAsk(`销毁「${getItem(it.id)?.name}」×${it.n}？\n销毁后无法找回。`, () => { inv('trash', i, undefined, it.n); pick(null); }, '销毁'); };
  const safe = (i: number) => { if (!r) return; if (!r.safe[i] && safeN >= (prof?.safe ?? 2)) return toast(`保险格已用满（${prof?.safe ?? 2} 格）`, 'bad'); app.send({ c: 'safe', slot: i }); };
  const drag = useDrag((from, to) => {
    const [fz, fi] = from.split(':'), a = +fi; if (to === null) { if (fz === 'b') { const it = bag[a]!; inv('drop', a, undefined, it.n); if (sel === a) pick(null); } else setHot(a, null); return; }
    const [tz, ti] = to.split(':'), b = +ti; if (fz === 'b' && tz === 'b') { inv('move', a, b); if (sel === a) pick(b); } else if (fz === 'b' && tz === 'h') setHot(b, bag[a]!.id); else if (fz === 'h' && tz === 'h') setHot(b, hot[a]);
  });
  const tap = (i: number, e: MouseEvent) => {
    if (e.shiftKey && bag[i]) return quick(i); if (sel !== null && sel !== i && (moving || (!bag[i] && cur))) { inv('move', sel, i); pick(i); return; } pick(bag[i] ? (sel === i && !narrow() ? null : i) : null);
  };
  const menu = (i: number, e: MouseEvent) => {
    const it = bag[i], x = it && getItem(it.id); if (!it || !x) return; pick(i); const l: MenuItem[] = []; if (usable(x)) l.push({ t: useName(x), f: () => use(i), key: '双击' }); l.push({ t: hot.includes(it.id) ? '移出快捷栏' : '放入快捷栏', f: () => quick(i), key: 'Shift' });
    if (r && !precious(it.id)) l.push({ t: r.safe[i] ? '取消保险' : '放入保险格', f: () => safe(i) }); if (it.n > 1) l.push({ t: '对半拆分', f: () => inv('split', i), off: used >= bag.length }); l.push({ t: '丢下一件', f: () => inv('drop', i, undefined, 1) }); if (it.n > 1) l.push({ t: '整叠丢下', f: () => inv('drop', i, undefined, it.n) }); if (!precious(it.id)) l.push({ t: '销毁', red: true, f: () => trash(i) }); openMenu(e, l);
  };
  const k = cur ? Math.min(n || Math.ceil(cur.n / 2), cur.n) : 1, uses = cur ? usesOf(cur.id) : [], hit = (x: Stack) => kind === 'all' || (!!x && KINDS[kind].includes(getItem(x.id)?.cat ?? 'mat')), full = used >= bag.length;
  return <><Panel title={r ? '灵囊' : '行囊'} class={cx('ec p-bag', r && 'inr')} width={r ? 760 : 880} onClose={close} bodyClass="split" sub={<span class={full ? 'bad' : ''}>{used} / {bag.length} 格{full && '，已满'}</span>} right={<>{r ? <b class="jd"><Ico id="shield" size={17} />保险 {safeN}/{prof?.safe ?? 2}</b> : <b class="jd"><Ico id="shop" size={17} />{num(prof?.jade ?? 0)} 灵玉</b>}<Btn sm onClick={() => { inv('sort'); pick(null); }}>整理</Btn></>}>
    <div class="main">
      <Cats<Kind> value={kind} onChange={setKind} items={[['all', '全部', 'sack', '#a88858', '#d8c090'], ['mat', '材料', 'log', '#8a5a34', '#c08a52'], ['eat', '食药', 'soup', '#d8763a', '#f2cc6a'], ['farm', '农牧', 'seed', '#7fb04a', '#c8e07a'], ['gear', '器符', 'talisman', '#e6bd63', '#d9523a'], ['rare', '珍宝', 'gem', '#8a6ad8', '#d0b8ff']]} />
      <div class="grid">{bag.map((x, i) => <Cell key={i} s={x} dz={'b:' + i} sel={sel === i} dim={!!x && !hit(x)} class={cx(r?.safe[i] && 'safe', moving && sel !== i && 'aim')} onDown={drag('b:' + i, x)} onClick={e => tap(i, e as any)} onDblClick={() => use(i)} onContextMenu={e => menu(i, e as any)} mark={r?.safe[i] ? <Ico id="shield" size={14} /> : x && hot.includes(x.id) ? <i class="dot" /> : undefined} />)}</div>
      {!r && <div class="hotrow"><span class="cap">快捷栏</span>{HOTKEYS.map((h, i) => { const id = hot[i], c = id ? bag.reduce((a, b) => a + (b?.id === id ? b.n : 0), 0) : 0, st = id ? { id, n: Math.max(1, c) } : null; return <Cell key={i} s={st} dz={'h:' + i} label={h} dim={!!id && !c} onDown={drag('h:' + i, st)} onClick={() => { if (cur) { setHot(i, cur.id); } else if (id) { const a = bag.findIndex(b => b?.id === id); if (a >= 0) pick(a); } }} onContextMenu={() => { if (id) setHot(i, null); }} />; })}</div>}
      <p class="hint">{r ? '倒下时只有保险格里的东西能留住；珍贵之物不受保险。' : touch.value ? '轻点查看，再点空格即可挪过去；长按可拖动。' : '拖动交换，双击使用，Shift 点击放入快捷栏，右键更多操作，拖出面板即丢下。'}</p>
    </div>
    <Side open={!!cur} onClose={() => pick(null)}>{cur && d ? <>
      <Head id={cur.id} q={cur.q} /><p class="desc">{d.desc}</p><Facts d={d} q={cur.q} /><Source id={cur.id} />
      {uses.length > 0 && <p class="uses"><b>可用于</b>{uses.slice(0, 7).join('、')}{uses.length > 7 ? ` 等 ${uses.length} 项` : ''}</p>}
      <div class="acts">{usable(d) && <Btn kind="pri" onClick={() => { use(sel!); }}>{useName(d)}</Btn>}{!r && <Btn onClick={() => quick(sel!)}>{hot.includes(cur.id) ? '移出快捷栏' : '放入快捷栏'}</Btn>}{r && !precious(cur.id) && <Btn kind={r.safe[sel!] ? undefined : 'pri'} onClick={() => safe(sel!)}>{r.safe[sel!] ? '取消保险' : '放入保险格'}</Btn>}{touch.value && <Btn onClick={() => { setMoving(true); toast('点选要放到的格子'); }} class={cx(moving && 'pri')}>移动</Btn>}</div>
      {cur.n > 1 && <Amount v={k} set={setN} max={cur.n} />}
      <div class="acts">{cur.n > 1 && <Btn sm disabled={full || k >= cur.n} onClick={() => inv('split', sel!, undefined, k)}>拆出 {k}</Btn>}<Btn sm onClick={() => { inv('drop', sel!, undefined, cur.n > 1 ? k : 1); if (k >= cur.n || cur.n === 1) pick(null); }}>丢下{cur.n > 1 ? ' ' + k : ''}</Btn>{!precious(cur.id) && <Btn sm kind="ghost" onClick={() => trash(sel!)}>销毁</Btn>}</div>
    </> : used ? <Empty icon="bag" title="选中一件物品">查看它的来历与用处。带圆点的物品已放进快捷栏。</Empty> : <Empty icon="bag" title="行囊空空">用左键敲打树木与岩石，走近便会自动拾取。</Empty>}</Side>
  </Panel><Over /></>;
}
