/** 集市摊：每日货架与出售 */
import { useState } from 'preact/hooks';
import { getItem } from '../../../shared/data';
import { Btn, confirmAsk, cx, Panel, rColor, Tabs } from '../kit';
import { Ico } from '../icons';
import { num, touch } from '../local';
import { Amount, CAT, Cell, Empty, Facts, Head, myBag, narrow, Over, type P, precious, Side, usesOf } from './live/core';

export function MarketPanel({ app, data, id, close }: P) {
  const [tab, setTab] = useState<'buy' | 'sell'>('buy'), goods: { id: string; price: number }[] = data?.sell ?? [], jade = app.store.profile.value?.jade ?? 0, bag = myBag(app), hot = app.store.hot.value, [sel, setSel] = useState<string | null>(narrow() ? null : goods[0]?.id ?? null), [n, setN] = useState(1), have = (x: string) => bag.reduce((a, b) => a + (b?.id === x ? b.n : 0), 0);
  const mine = [...new Set(bag.flatMap(b => b && (getItem(b.id)?.value ?? 0) > 0 && !precious(b.id) ? [b.id] : []))].map(x => ({ id: x, price: getItem(x)!.value })).sort((a, b) => +(getItem(b.id)!.cat === 'loot') - +(getItem(a.id)!.cat === 'loot') || b.price * have(b.id) - a.price * have(a.id)), list = tab === 'buy' ? goods : mine, cur = list.find(x => x.id === sel) ?? (narrow() ? undefined : list[0]), d = cur && getItem(cur.id), max = cur ? tab === 'buy' ? Math.max(1, Math.min(99, Math.floor(jade / cur.price))) : have(cur.id) : 1, k = Math.min(n, max), poor = !!cur && tab === 'buy' && jade < cur.price * k, uses = cur ? usesOf(cur.id) : [];
  const trade = (x: string, m: number, op: 'buy' | 'sell' = tab) => { app.send({ c: 'shop', id: id!, op, item: x, n: m }); app.audio.ui('ok'); setN(1); }, loot = mine.filter(x => getItem(x.id)!.cat === 'loot'), sum = loot.reduce((t, x) => t + x.price * have(x.id), 0);
  return <><Panel title="集市" class="ec p-market fullh" width={920} onClose={close} bodyClass="split" tabs={<Tabs items={[['buy', '进货'], ['sell', '出货']]} value={tab} onChange={t => { setTab(t); setSel(null); setN(1); }} />} right={<b class="jd"><Ico id="shop" size={17} />{num(jade)} 灵玉</b>}>
    <div class="main"><div class="tools">{tab === 'buy' ? <span class="mute">第 {data?.day ?? app.store.day.value} 日的货色，天亮后更换。{!touch.value && '双击买一件。'}</span> : <><span class="mute">每件按市价收购。快捷栏上的物品标有圆点。</span><span class="sp" />{sum > 0 && <Btn sm kind="pri" onClick={() => confirmAsk(`售出全部秘宝，得 ${sum} 灵玉？`, () => loot.forEach(x => trade(x.id, have(x.id), 'sell')), '售出')}>秘宝全售 {num(sum)}</Btn>}</>}</div>
      <div class="goods scroll">{list.map(x => { const i = getItem(x.id)!; return <button key={x.id} class={cx('good', cur?.id === x.id && 'act', tab === 'buy' && jade < x.price && 'poor')} onClick={() => { setSel(x.id); setN(1); }} onDblClick={() => { if (tab === 'sell') trade(x.id, have(x.id)); else if (jade >= x.price) trade(x.id, 1); }}><Cell s={{ id: x.id, n: tab === 'sell' ? have(x.id) : 1 }} size={48} mark={tab === 'sell' && hot.includes(x.id) ? <i class="dot" /> : undefined} /><span class="nm"><b style={{ color: rColor(i.rarity) }}>{i.name}</b><em>{CAT[i.cat]}</em></span><u>{x.price}</u></button>; })}
        {!list.length && <Empty icon="shop" title={tab === 'buy' ? '货架空着' : '没有可卖的东西'}>{tab === 'buy' ? '天亮后再来看看。' : '作物、矿锭与秘宝都有人收，界核之类的珍物则不卖。'}</Empty>}</div></div>
    <Side open={!!cur} onClose={() => setSel(null)}>{cur && d ? <><Head id={cur.id} sub={`${CAT[d.cat]} · 身上有 ${have(cur.id)}`} /><p class="desc">{d.desc}</p><Facts d={d} />{uses.length > 0 && <p class="uses"><b>可用于</b>{uses.slice(0, 6).join('、')}{uses.length > 6 ? ' 等' : ''}</p>}
      <Amount v={k} set={setN} max={max} /><p class="total">合计 <b class={cx(poor && 'bad')}>{num(cur.price * k)}</b> 灵玉</p><div class="acts"><Btn kind="pri" class="wide" disabled={poor} onClick={() => trade(cur.id, k)}>{poor ? '灵玉不足' : tab === 'buy' ? `买下 ${k} 件` : `卖出 ${k} 件`}</Btn>{tab === 'sell' && max > 1 && k < max && <Btn onClick={() => trade(cur.id, max)}>全卖</Btn>}</div></> : <Empty icon="shop" title="看中什么了">点选货物查看详情。</Empty>}</Side>
  </Panel><Over /></>;
}
