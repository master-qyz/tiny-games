/** 搜索容器：逐格揭开，随手拿取；右侧为灵囊，可即时腾挪 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { SearchData } from '../../../shared/protocol';
import { getContainer, getItem } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { elementIcon } from '../../render/icons';
import { Btn, cx, Keycap, Num, Page, Panel } from '../kit';
import { Ico } from '../icons';
import { compact, num, toast, touch } from '../local';
import { Cell, Empty, myBag, openMenu, Over, type P, precious, Ring, type Stack, useDrag, useEnt, useSince } from './live/core';

import { Coin } from './live/items';

const worth = (l: (Stack | '?')[]) => l.reduce((t, s) => t + (s && s !== '?' ? (getItem(s.id)?.value ?? 0) * s.n : 0), 0);
export function SearchPanel({ app, data, id, close }: P) {
  const d = data as SearchData | undefined, v = useEnt(app, id), el = useSince(d), bag = myBag(app), r = app.store.realm.value, prev = useRef<SearchData['items']>([]), [fresh, setFresh] = useState<Record<number, number>>({}), items = d?.items ?? [], open = items.filter(s => s && s !== '?').length, hid = items.filter(s => s === '?').length, c = getContainer(d?.def ?? v?.def ?? ''), at = items.indexOf('?');
  // 新揭开的格子闪现，珍品伴随音色
  useEffect(() => { const was = prev.current, add: Record<number, number> = {}; items.forEach((s, i) => { if (s && s !== '?' && was[i] === '?') add[i] = getItem(s.id)?.rarity ?? 1; }); prev.current = items; const k = Object.values(add); if (k.length) { setFresh(f => ({ ...f, ...add })); app.audio.ui(Math.max(...k) >= 4 ? 'levelup' : 'click'); } }, [data]);
  useEffect(() => { if (id !== undefined && !v) close(); }, [!v]);   // 宝匣现形、遗囊消散
  const act = (a: string, arg?: number) => app.send({ c: 'interact', id: id!, act: a, arg }), take = (i: number) => { const s = items[i]; if (s && s !== '?') { act('take', i); app.audio.ui('click'); } }, all = () => { if (!open) return; act('takeAll'); app.audio.ui('ok'); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === 'KeyF' || e.code === 'Space') { if (e.repeat) { e.stopImmediatePropagation(); return; } if (open) { e.preventDefault(); e.stopImmediatePropagation(); all(); } } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); });
  const safeN = r?.safe.filter(Boolean).length ?? 0, cap = app.store.profile.value?.safe ?? 2, safe = (i: number) => { if (!r?.safe[i] && safeN >= cap) return toast(`保险格已用满（${cap} 格）`, 'bad'); app.send({ c: 'safe', slot: i }); }, drop = (i: number) => app.send({ c: 'inv', op: 'drop', a: i, n: bag[i]!.n });
  const drag = useDrag((from, to) => { if (from[0] === 'c' && to?.[0] === 'b') take(+from.slice(2)); else if (from[0] === 'b' && to?.[0] === 'b') app.send({ c: 'inv', op: 'move', a: +from.slice(2), b: +to.slice(2) }); else if (from[0] === 'b' && !to) drop(+from.slice(2)); });
  if (!d) return <Panel title="搜寻" class="it-pop" width={480} onClose={close}><Empty icon="chest" title="里面什么也没有" /></Panel>;
  const k = d.state === 'searching' && d.total ? 1 - Math.max(0, d.left - el) / d.total : 0, best = items.reduce<number>((m, s) => s && s !== '?' ? Math.max(m, getItem(s.id)?.rarity ?? 1) : m, 0), full = bag.every(Boolean);
  const chips = <span class="it-tag">{d.lock ? <span class="row" style={{ gap: 5, color: ELEMENT_INFO[d.lock].soft }}><img src={elementIcon(d.lock)} width={20} height={20} alt="" />{ELEMENT_INFO[d.lock].name}封</span> : hid ? `还有 ${hid} 处未翻` : '已搜遍'}</span>;
  const status = <p class="it-status">{d.lock && hid ? `${ELEMENT_INFO[d.lock].name}封未解，翻得很慢。用${ELEMENT_INFO[d.lock].name}系幻技击破，能省下大半时间。` : d.state === 'searching' ? '翻找中，随时可以先拿走已露面的。' : d.state === 'paused' ? '搜寻停下了，站定后可以接着翻。' : open ? best >= 4 ? '收获颇丰，见好就收。' : '都翻出来了。' : '空空如也。'}</p>;
  const foot = <div class="it-actions">{d.state === 'paused' && hid > 0 && <Btn onClick={() => act('search')}>继续搜</Btn>}{open || hid ? <Btn kind="pri" class="wide" disabled={!open} onClick={all}>{!touch.value && !!open && <Keycap k="F" />}{open ? `全部拿取，值 ${num(worth(items))}` : '还未翻到东西'}</Btn> : <Btn kind="pri" class="wide" onClick={close}>{!touch.value && <Keycap k="F" />}合上</Btn>}</div>;
  const right = <section class="it-find"><header><Ico id="bag" />{r ? '灵囊' : '行囊'}<Num class={full ? 'bad' : ''}>{bag.filter(Boolean).length} / {bag.length}{full && '，已满'}</Num>
    {r && <span class="row"><Ico id="shield" size={15} />{safeN}/{cap}</span>}<Coin n={worth(bag)} /></header>
      <div class="grid it-grid scroll">{bag.map((s, i) => <Cell key={i} s={s} dz={'b:' + i} size={46} class={cx(r?.safe[i] && 'safe')} onDown={drag('b:' + i, s)} mark={r?.safe[i] ? <Ico id="shield" size={13} /> : undefined} onClick={e => { if (!s) return; openMenu(e as any, [...(r && !precious(s.id) ? [{ t: r.safe[i] ? '取消保险' : '放入保险格', f: () => safe(i) }] : []), { t: '丢下腾位', red: true, f: () => drop(i) }]); }} onContextMenu={() => { if (s && r && !precious(s.id)) safe(i); }} />)}</div>
      <p class="it-hint">{r ? touch.value ? '轻点物品，可放入保险格或丢下腾位。' : '点按物品可入保险或丢弃；右键直接切换保险。' : '点按物品可丢下腾位。'}</p></section>;
  return <><Page title={c?.name ?? '搜寻'} class={cx('it-page p-search', r && 'inr')} onClose={close}
    chips={chips} left={!compact.value && <div class="it-aside"><Ico id="chest" />{status}</div>} right={right} foot={foot}>
    {compact.value && status}
    <div class="lootgrid it-grid">{items.map((s, i) => s === '?' ? <div key={i} class={cx('slot', 'unseen', i === at && d.state === 'searching' && 'now')}>{i === at && d.state === 'searching' ? <Ring v={k} size={44} w={4} color="var(--sun)"><Ico id="eye" size={22} /></Ring> : <span>?</span>}</div> : <Cell key={i + (s?.id ?? '')} s={s} dz={'c:' + i} size={68} class={cx(!!fresh[i] && !!s && `pop p${fresh[i]}`)} onDown={drag('c:' + i, s)} onClick={() => take(i)} mark={s ? <span class="val">{num((getItem(s.id)?.value ?? 0) * s.n)}</span> : undefined} />)}</div>
    {!open && !hid && <Empty icon="chest" title="已搜遍" />}
  </Page><Over /></>;
}
