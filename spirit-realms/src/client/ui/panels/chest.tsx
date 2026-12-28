/** 储物箱：左囊右箱，点击整叠存取，右键选数量，Shift 存取同类，可互相拖动 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { getBuilding, getItem } from '../../../shared/data';
import { Btn, Num, Page } from '../kit';
import { touch } from '../local';
import { keepList, quickOn } from '../hud/handy';
import { Amount, Cell, myBag, noteChest, openMenu, Over, type P, type Stack, useDrag, useEnt } from './live/core';

import { Pop } from './live/items';
import { Ico } from '../icons';

export function ChestPanel({ app, data, id, close }: P) {
  const v = useEnt(app, id), box: Stack[] = data?.items ?? [], bag = myBag(app), hot = app.store.hot.value, [q, setQ] = useState(''), [amt, setAmt] = useState<{ op: 'put' | 'take'; i: number; n: number } | null>(null), used = box.filter(Boolean).length, name = getBuilding(v?.def ?? '')?.name ?? '储物箱';
  useEffect(() => { if (id !== undefined) noteChest(app, id, box); }, [data]);
  const kinds = useMemo(() => new Set(box.flatMap(s => s ? [s.id] : [])), [data]), same = bag.some(s => s && kinds.has(s.id));
  const go = (op: 'put' | 'take', i: number, n?: number) => { app.send({ c: 'chest', id: id!, op, slot: i, n }); app.audio.ui('click'); }, all = (op: 'putAll' | 'takeAll' | 'stack') => { app.send({ c: 'chest', id: id!, op, ...(op === 'putAll' && quickOn(app) ? { keep: keepList(app) } : {}) }); app.audio.ui('ok'); };
  const tap = (op: 'put' | 'take', i: number, e: MouseEvent) => { const l = op === 'put' ? bag : box, s = l[i]; if (!s) return; if (e.shiftKey) l.forEach((x, j) => { if (x?.id === s.id) go(op, j); }); else go(op, i); };
  const menu = (op: 'put' | 'take', i: number, e: MouseEvent) => { const l = op === 'put' ? bag : box, s = l[i], w = op === 'put' ? '存入' : '取出'; if (!s) return; openMenu(e, [{ t: w + '整叠', f: () => go(op, i), key: '点击' }, ...(s.n > 1 ? [{ t: w + '一半', f: () => go(op, i, Math.ceil(s.n / 2)) }, { t: w + '一件', f: () => go(op, i, 1) }, { t: '指定数量', f: () => setAmt({ op, i, n: Math.ceil(s.n / 2) }) }] : []), { t: w + '全部同类', f: () => l.forEach((x, j) => { if (x?.id === s.id) go(op, j); }), key: 'Shift' }]); };
  const drag = useDrag((from, to) => { if (!to || from[0] === to[0]) { if (to && from[0] === 'b') app.send({ c: 'inv', op: 'move', a: +from.slice(2), b: +to.slice(2) }); return; } go(from[0] === 'b' ? 'put' : 'take', +from.slice(2)); });
  const hit = (s: Stack) => !q || (!!s && (getItem(s.id)?.name ?? '').includes(q)), pane = (z: 'c' | 'b', l: Stack[]) => { const op = z === 'c' ? 'take' as const : 'put' as const; return <div class="grid it-grid">{l.map((s, i) => <Cell key={i} s={s} dz={`${z}:${i}`} dim={!!s && !hit(s)} onDown={drag(`${z}:${i}`, s)} onClick={e => tap(op, i, e as any)} onContextMenu={e => menu(op, i, e as any)} label={z === 'b' && !quickOn(app) && s && hot.includes(s.id) ? hot.indexOf(s.id) + 1 : undefined} />)}</div>; };
  const cur = amt && (amt.op === 'put' ? bag : box)[amt.i];
  return <><Page title={name} class="it-page p-chest" onClose={close}
    chips={<input class="input" placeholder="寻找物品" aria-label="寻找物品" value={q} onInput={e => setQ(e.currentTarget.value)} onKeyDown={e => e.stopPropagation()} />}>
    <section class="it-half"><header><Ico id="bag" />随身 <Num>{bag.filter(Boolean).length} / {bag.length}</Num>
      <Btn onClick={() => app.send({ c: 'inv', op: 'sort', a: 0 })}><Ico id="sort" />整理</Btn></header>
      <div class="scroll">{pane('b', bag)}</div></section>
    <div class="it-transfer">
      <Btn title={quickOn(app) ? '随手键上的吃食和药、契符会留在身上' : '快捷栏上的物品会留在身上'} onClick={() => all('putAll')}>全部存入 <Ico id="dash" /></Btn>
      <Btn kind="pri" disabled={!same} title="把箱中已有种类的物品归拢进去" onClick={() => all('stack')}>同类归箱</Btn>
      <Btn disabled={!used} onClick={() => all('takeAll')}><Ico id="dash" />全部取出</Btn>
    </div>
    <section class="it-half"><header><Ico id="chest" />箱中 <Num>{used} / {data?.slots ?? box.length}</Num></header>
      <div class="scroll">{!used && <p>箱子空着，点行囊里的物品即可存入。</p>}{pane('c', box)}</div></section>
    <p class="it-hint">{touch.value ? '轻点整叠存取，长按拖动。' : '点击整叠存取，Shift 点击存取全部同类，右键选择数量。'}附近箱子里的材料，制作、营造与研习时会自动取用。</p>
  </Page>
  {amt && cur && <Pop title={(amt.op === 'put' ? '存入' : '取出') + '「' + getItem(cur.id)?.name + '」'} close={() => setAmt(null)}>
    <Amount v={Math.min(amt.n, cur.n)} set={n => setAmt({ ...amt, n })} max={cur.n} /><div class="it-actions"><Btn kind="ghost" onClick={() => setAmt(null)}>取消</Btn>
    <Btn kind="pri" onClick={() => { go(amt.op, amt.i, Math.min(amt.n, cur.n)); setAmt(null); }}>确定</Btn></div>
  </Pop>}<Over /></>;
}
