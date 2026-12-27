/** 图鉴公共件：已知状态、统计、跳转、详情外框 */
import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { batch, signal } from '@preact/signals';
import type { App } from '../../../app';
import type { BeastInst, Element, SpeciesDef } from '../../../../shared/types';
import { getResonance, getSpecies, REACTIONS, RESONANCES, SPECIES } from '../../../../shared/data';
import { BeastPic, beastName, cx } from '../../kit';
import { Page, Num, tipProps } from '../../kit';
import { pct } from './shell';
import { SpiritNav } from './info';

export type CodexTab = 'species' | 'react' | 'bond' | 'rune';
export const TAB_NAME: Record<CodexTab, string> = { species: '灵兽', react: '反应', bond: '共鸣', rune: '灵纹' };
export const tab = signal<CodexTab>('species');
/** 各卷选中的条目 */
export const chosen: Record<CodexTab, ReturnType<typeof signal<string>>> = { species: signal(''), react: signal(''), bond: signal(''), rune: signal('') };
/** 共鸣卷当前的分页 */
export const bondSub = signal<'bond' | 'element' | 'family'>('bond');
export const focus = (t: CodexTab, id?: string) => batch(() => { tab.value = t; if (t === 'bond' && id) bondSub.value = getResonance(id)?.kind ?? 'bond'; if (id) { chosen[t].value = id; } });

export const ALL = SPECIES.filter(s => s.no);
export interface Codex {
  app: App; close: () => void; beasts: BeastInst[]; own: Map<string, BeastInst[]>;
  seen: (sp: string) => boolean; caught: (sp: string) => boolean; forms: (sp: string) => string[];
  react: Set<string>; res: Set<string>; rune: Set<string>;
  sum: Record<CodexTab, [number, number]>; parts: [string, number, number][]; all: number;
}
export function useCodex(app: App, close: () => void): Codex {
  const s = app.store, x = s.codex.value, beasts = s.beasts.value, bag = s.bag.value;
  return useMemo(() => {
    const own = new Map<string, BeastInst[]>(); for (const b of beasts) { const l = own.get(b.sp); if (l) l.push(b); else own.set(b.sp, [b]); }
    const E = x.species, caught = (id: string) => (E[id]?.caught ?? 0) > 0 || own.has(id), seen = (id: string) => !!E[id]?.seen || caught(id), forms = (id: string): string[] => E[id]?.forms ?? [];
    const rune = new Set(ALL.filter(d => caught(d.id)).map(d => d.id)); for (const b of beasts) if (b.rune2) rune.add(b.rune2); for (const i of bag) if (i?.id.startsWith('seal:')) rune.add(i.id.slice(5));
    const react = new Set(x.reactions), res = new Set(x.resonances), nC = ALL.filter(d => caught(d.id)).length, nF = ALL.reduce((n, d) => n + forms(d.id).length, 0);
    const parts: Codex['parts'] = [['见过的灵兽', ALL.filter(d => seen(d.id)).length, ALL.length], ['结契的灵兽', nC, ALL.length], ['亲历的幻化', nF, ALL.length * 4], ['元素反应', react.size, REACTIONS.length], ['共鸣与羁绊', res.size, RESONANCES.length], ['识得的灵纹', rune.size, ALL.length]];
    return { app, close, beasts, own, seen, caught, forms, react, res, rune, parts, all: parts.slice(1).reduce((n, [, a, b]) => n + a / b, 0) / (parts.length - 1), sum: { species: [nC, ALL.length], react: [react.size, REACTIONS.length], bond: [res.size, RESONANCES.length], rune: [rune.size, ALL.length] } };
  }, [x, beasts, bag, close]);
}
/** 四卷共享页签与收集进度。 */
export function Spread({ c, main, side, left, foot, k }: { c: Codex; main: ComponentChildren; side: ComponentChildren; left: ComponentChildren; foot?: ComponentChildren; k: string }) {
  const tabs = <div class="tabs c-tabs" role="tablist">{(Object.keys(TAB_NAME) as CodexTab[]).map(t =>
    <button key={t} role="tab" aria-selected={t === tab.value} class={t === tab.value ? 'act' : ''} onClick={() => { tab.value = t; c.app.audio.ui('click'); }}>
      {TAB_NAME[t]} <Num>{c.sum[t][0]}/{c.sum[t][1]}</Num></button>)}</div>;
  return <Page class="sr p-codex" title="图鉴" tabs={tabs} onClose={c.close} chips={<span class="c-all" {...tipProps(() => <div><h4>收集进度</h4>{c.parts.map(([n, a, b]) => <div key={n} class="c-tipr"><span>{n}</span><b>{a} / {b}</b></div>)}</div>)}><svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true"><circle cx="18" cy="18" r="15" class="t" /><circle cx="18" cy="18" r="15" class="v" pathLength="100" stroke-dasharray={`${c.all * 100} 100`} /></svg><span>收集<b>{pct(c.all).replace(/\.\d/, '')}</b></span></span>}
    left={<>{left}<SpiritNav app={c.app} page="codex" /></>} right={<div key={k}>{side}</div>} foot={foot}>{main}</Page>;
}
/** 囊中合用的灵兽头像，点开看它 */
export function Owned({ c, l, max = 7, none }: { c: Codex; l: BeastInst[]; max?: number; none: ComponentChildren }) {
  if (!l.length) return <p class="mute">{none}</p>; const top = [...l].sort((a, b) => b.lv - a.lv);
  return <div class="c-own">{top.slice(0, max).map(b => <button key={b.uid} title={`${beastName(b)} · ${b.lv} 级`} onClick={() => c.app.ui.open('beasts', { uid: b.uid })}><BeastPic sp={b.sp} shiny={b.shiny} size={44} /></button>)}{top.length > max && <span class="mute">等 {top.length} 只</span>}</div>;
}
export const hasEl = (d: SpeciesDef | undefined, e: Element) => !!d && (d.element === e || d.element2 === e);
export const withEl = (c: Codex, e: Element) => c.beasts.filter(b => hasEl(getSpecies(b.sp), e));
/** 物种小像：未见者为剪影，点击翻到它那一页 */
export function SpChip({ c, sp, size = 46, name }: { c: Codex; sp: string; size?: number; name?: boolean }) {
  const d = getSpecies(sp)!, ok = c.seen(sp); return <button class={cx('c-chip', !c.caught(sp) && 'no')} onClick={() => { c.app.audio.ui('click'); focus('species', sp); }} title={ok ? d.name : '尚未得见'}><BeastPic sp={sp} size={size} dim={!ok} />{name && <span><b>{ok ? d.name : '未曾得见'}</b><small>{c.own.get(sp)?.length ? `囊中 ${c.own.get(sp)!.length} 只` : c.caught(sp) ? '曾经结契' : ok ? '尚未结契' : '尚无踪影'}</small></span>}</button>;
}
/** 合体技是否偏向劳作 */
export const lifeSkill = (k: { tags: string[] }) => k.tags.includes('life');
