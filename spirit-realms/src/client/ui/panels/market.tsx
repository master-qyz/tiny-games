/** 集市摊：每日货架与出售 */
import { useState } from 'preact/hooks';
import { getItem } from '../../../shared/data';
import { Btn, confirmAsk, cx, ItemIcon, Num, Page, SideTab } from '../kit';
import { quickOn } from '../hud/handy';
import { Ico } from '../icons';
import { compact, num, touch } from '../local';
import { Amount, CAT, Cell, Empty, Facts, myBag, Over, type P, precious } from './live/core';

import { Coin, Flag, Hero, useDrawer, ItemDetails, Pop } from './live/items';

export function MarketPanel({ app, data, id, close }: P) {
  const [tab, setTab] = useState<'buy' | 'sell'>('buy'), goods: { id: string; price: number }[] = data?.sell ?? [], jade = app.store.profile.value?.jade ?? 0, bag = myBag(app), hot = app.store.hot.value, [sel, setSel] = useState<string | null>(null), [n, setN] = useState(1), have = (x: string) => bag.reduce((a, b) => a + (b?.id === x ? b.n : 0), 0);
  const mine = [...new Set(bag.flatMap(b => b && (getItem(b.id)?.value ?? 0) > 0 && !precious(b.id) ? [b.id] : []))].map(x => ({ id: x, price: getItem(x)!.value })).sort((a, b) => +(getItem(b.id)!.cat === 'loot') - +(getItem(a.id)!.cat === 'loot') || b.price * have(b.id) - a.price * have(a.id)), stock = tab === 'buy' ? goods : mine;
  const [cat, setCat] = useState('全部'), group = (id: string) => CAT[getItem(id)!.cat], groups = ['全部', ...new Set(stock.map(x => group(x.id)))];
  const list = stock.filter(x => cat === '全部' || group(x.id) === cat), /* 选中的卖光了就空着，免得连点误卖下一样 */ cur = sel ? list.find(x => x.id === sel) : list[0], d = cur && getItem(cur.id), max = cur ? tab === 'buy' ? Math.max(1, Math.min(99, Math.floor(jade / cur.price))) : have(cur.id) : 1, k = Math.min(n, max), poor = !!cur && tab === 'buy' && jade < cur.price * k;
  const trade = (x: string, m: number, op: 'buy' | 'sell' = tab) => { app.send({ c: 'shop', id: id!, op, item: x, n: m }); app.audio.ui('ok'); setN(1); if (op === 'buy' || x === cur?.id) setSel(x); }, loot = mine.filter(x => getItem(x.id)!.cat === 'loot'), sum = loot.reduce((t, x) => t + x.price * have(x.id), 0);
  const tabs = <>{(['buy','sell'] as const).map(t => <Flag key={t} active={tab === t} onClick={() => { setTab(t); setCat('全部'); setSel(null); setN(1); }}>{t === 'buy' ? '进货' : '出货'}</Flag>)}</>;
  const left = <nav class="cats scroll">{groups.map(c => <SideTab key={c} active={cat === c} onClick={() => { setCat(c); setSel(null); setN(1); }}
    icon={<ItemIcon id={stock.find(x => group(x.id) === c)?.id ?? 'dragonvein'} size={52} />} count={stock.filter(x => c === '全部' || group(x.id) === c).length}>{c}</SideTab>)}</nav>;
  const [detail, setDetail] = useState(false);
  const drawer = useDrawer();
  const right = cur && d ? <>
    <Hero fold={drawer.fold} art={<ItemIcon id={d.id} size={300} />} name={d.name} tag={CAT[d.cat]} n={have(d.id)} />
    <button class="it-card it-file" onClick={() => setDetail(true)} aria-label="商品详情">
      <p>{d.desc.split('。')[0]}。</p>
      {!compact.value && <Facts d={d} />}
      <div class="it-price"><span>身上有 {have(d.id)} 件</span><span>详情 ›</span></div>
    </button>
  </> : <Empty icon="shop" title="看中什么了">点选货物查看详情。</Empty>;
  const foot = cur && <><div class="it-step"><Amount v={k} set={setN} max={max} /><Coin n={cur.price * k} /></div>
    <div class="it-actions"><Btn kind="pri" disabled={poor} onClick={() => trade(cur.id, k)}><Ico id="shop" />{poor ? '灵玉不足' : tab === 'buy' ? `买下 ${k} 件` : `卖出 ${k} 件`}</Btn>
    {tab === 'sell' && max > 1 && k < max && <Btn onClick={() => trade(cur.id, max)}>全卖</Btn>}</div></>;
  return <><Page class={cx('it-page p-market', drawer.cls)} title="集市" onClose={close} left={left} right={right} foot={foot} tabs={tabs} chips={<Coin n={jade} />}>
    <div class="it-market-note">{tab === 'buy' ? <span>第 {data?.day ?? app.store.day.value} 日的货色，天亮后更换。{!touch.value && '双击买一件。'}</span> :
      <><span>每件按市价收购。{!quickOn(app) && '数字角标表示快捷栏位置。'}</span>{sum > 0 && <Btn sm onClick={() => confirmAsk(`售出全部秘宝，得 ${sum} 灵玉？`, () => loot.forEach(x => trade(x.id, have(x.id), 'sell')), '售出')}>秘宝全售 {num(sum)}</Btn>}</>}</div>
    <div class="it-list goods">{list.map(x => {
      const i = getItem(x.id)!;
      return <button key={x.id} class={cx('it-tile good', cur?.id === x.id && 'act', tab === 'buy' && jade < x.price && 'poor')}
        onClick={() => { drawer.show(); setSel(x.id); setN(1); }} onDblClick={() => { if (tab === 'sell') trade(x.id, have(x.id)); else if (jade >= x.price) trade(x.id, 1); }}>
        <span class="it-grid"><Cell s={{ id: x.id, n: tab === 'sell' ? have(x.id) : 1 }} label={tab === 'sell' && !quickOn(app) && hot.includes(x.id) ? hot.indexOf(x.id) + 1 : undefined} /></span>
        <span class="it-text">{i.name}<small>{CAT[i.cat]}</small><Coin n={x.price} /></span>
      </button>;
    })}</div>
    {!list.length && <Empty icon="shop" title={tab === 'buy' ? '货架空着' : '没有可卖的东西'}>{tab === 'buy' ? '天亮后再来看看。' : '作物、矿锭与秘宝都有人收，界核之类的珍物则不卖。'}</Empty>}
  </Page>{detail && d && <Pop title={d.name} close={() => setDetail(false)}><ItemDetails d={d} /></Pop>}<Over /></>;
}
