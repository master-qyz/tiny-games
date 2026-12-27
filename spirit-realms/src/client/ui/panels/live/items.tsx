/** 行囊、工坊与营造共用的详情、挂签和材料图。 */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { ItemDef, ItemStack } from '../../../../shared/types';
import { getItem } from '../../../../shared/data';
import { Burst, cx, Dots, ItemIcon, ItemTip, Num, Panel, Rays, tipProps } from '../../kit';
import { Ico } from '../../icons';
import { num, portrait } from '../../local';
import { CAT, Facts, type Near, rarName, Source, usesOf } from './core';
import './items.css';

type Kids = { children?: ComponentChildren };
export function Coin({ n }: { n: number }) {
  return <span class="it-coin" aria-label={n + ' 灵玉'} title={n + ' 灵玉'}><Ico id="coin" /><Num>{n < 100000 ? n.toLocaleString('zh-CN') : num(n)}</Num></span>;
}
export function Flag({ active, onClick, n, children }: Kids & { active?: boolean; onClick?: () => void; n?: number }) {
  return <button class={cx('it-flag', active && 'act')} aria-pressed={active} onClick={onClick}><span>{children}</span>{n != null && <Num>{n}</Num>}</button>;
}
// 竖屏点标题收起抽屉，再点列表中的任一项展开。
export function useDrawer() {
  const [closed, set] = useState(false);
  return { cls: portrait.value && closed && 'it-folded', fold: portrait.value ? () => set(true) : undefined, show: () => set(false) };
}
export function Hero({ art, name, tag, n, children, fold }: Kids & { fold?: () => void; art: ComponentChildren; name: string; tag?: ComponentChildren; n?: number }) {
  return <div class="it-hero">
    <div class="it-art"><Rays /><Dots /><Burst color="white" />{art}</div>
    <div class="it-heading"><div class="it-name"><h3>{fold ? <button class="it-fold" aria-label="收起" onClick={fold}>{name}<Ico id="up" size={13} /></button> : name}</h3><div>{tag && <span class="it-tag">{tag}</span>}{n != null && <Num>×{n}</Num>}</div></div>{children}</div>
  </div>;
}
export function Pop({ title, close, children }: Kids & { title: string; close: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape' && !document.querySelector('.ec.ctx')) { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  }, [close]);
  return <div class="it-cover" onClick={e => { if (e.target === e.currentTarget) close(); }}><Panel class="it-pop" width={460} title={title} onClose={close}>{children}</Panel></div>;
}
export function ItemDetails({ d, q }: { d: ItemDef; q?: number }) {
  const uses = usesOf(d.id);
  return <div class="it-file">
    <div class="row"><ItemIcon id={d.id} size={72} /><b>{CAT[d.cat]} · {rarName(d.rarity)}品{q && q > 1 ? ' · 品质' + rarName(q) : ''}</b></div>
    <p>{d.desc}</p><Facts d={d} q={q} /><Source id={d.id} />
    {uses.length > 0 && <p>可用于 {uses.join('、')}</p>}
  </div>;
}
export function Costs({ list, near }: { list: ItemStack[]; near: Near }) {
  return <span class="it-cost">{list.map(c => <span key={c.id} class={near.have(c.id) < c.n ? 'bad' : ''} title={getItem(c.id)?.name}>
    <ItemIcon id={c.id} size={36} /><Num>{c.n}</Num>
  </span>)}</span>;
}
export function Needs({ list, near, k = 1 }: { list: ItemStack[]; near: Near; k?: number }) {
  return <div class="it-needs">{list.map(c => {
    const h = near.have(c.id), b = near.box(c.id), need = c.n * k;
    return <div key={c.id} class={h < need ? 'it-short' : ''} {...tipProps(() => <ItemTip id={c.id} extra={<Source id={c.id} />} />)}>
      <ItemIcon id={c.id} size={62} /><span>{getItem(c.id)?.name ?? c.id}{b > 0 && <small> 箱中 {b}</small>}<i class="it-progress"><i style={{ width: Math.min(100, h / need * 100) + '%' }} /></i></span>
      <Num>{h}<small>/{need}</small></Num>
    </div>;
  })}</div>;
}
