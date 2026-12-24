/** 图鉴公共件：已知状态、统计、跳转、详情外框 */
import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { batch, signal } from '@preact/signals';
import type { App } from '../../../app';
import type { BeastInst, Element, SpeciesDef } from '../../../../shared/types';
import { getResonance, getSpecies, REACTIONS, RESONANCES, SPECIES } from '../../../../shared/data';
import { BeastPic, beastName, cx } from '../../kit';
import { Ico } from '../../icons';

export type CodexTab = 'species' | 'react' | 'bond' | 'rune';
export const TAB_NAME: Record<CodexTab, string> = { species: '灵兽', react: '反应', bond: '共鸣', rune: '灵纹' };
export const tab = signal<CodexTab>('species');
/** 各卷选中的条目；窄屏下 pageOpen 表示正在看详情页 */
export const chosen: Record<CodexTab, ReturnType<typeof signal<string>>> = { species: signal(''), react: signal(''), bond: signal(''), rune: signal('') };
export const pageOpen = signal(false);
/** 共鸣卷当前的分页 */
export const bondSub = signal<'bond' | 'element' | 'family'>('bond');
export const focus = (t: CodexTab, id?: string) => batch(() => { tab.value = t; if (t === 'bond' && id) bondSub.value = getResonance(id)?.kind ?? 'bond'; if (id) { chosen[t].value = id; pageOpen.value = true; } });

export const ALL = SPECIES.filter(s => s.no);
export interface Codex {
  app: App; narrow: boolean; beasts: BeastInst[]; own: Map<string, BeastInst[]>;
  seen: (sp: string) => boolean; caught: (sp: string) => boolean; forms: (sp: string) => string[];
  react: Set<string>; res: Set<string>; rune: Set<string>;
  sum: Record<CodexTab, [number, number]>; parts: [string, number, number][]; all: number;
}
export function useCodex(app: App, narrow: boolean): Codex {
  const s = app.store, x = s.codex.value, beasts = s.beasts.value, bag = s.bag.value;
  return useMemo(() => {
    const own = new Map<string, BeastInst[]>(); for (const b of beasts) { const l = own.get(b.sp); if (l) l.push(b); else own.set(b.sp, [b]); }
    const E = x.species, caught = (id: string) => (E[id]?.caught ?? 0) > 0 || own.has(id), seen = (id: string) => !!E[id]?.seen || caught(id), forms = (id: string): string[] => E[id]?.forms ?? [];
    const rune = new Set(ALL.filter(d => caught(d.id)).map(d => d.id)); for (const b of beasts) if (b.rune2) rune.add(b.rune2); for (const i of bag) if (i?.id.startsWith('seal:')) rune.add(i.id.slice(5));
    const react = new Set(x.reactions), res = new Set(x.resonances), nC = ALL.filter(d => caught(d.id)).length, nF = ALL.reduce((n, d) => n + forms(d.id).length, 0);
    const parts: Codex['parts'] = [['见过的灵兽', ALL.filter(d => seen(d.id)).length, ALL.length], ['结契的灵兽', nC, ALL.length], ['亲历的幻化', nF, ALL.length * 4], ['元素反应', react.size, REACTIONS.length], ['共鸣与羁绊', res.size, RESONANCES.length], ['识得的灵纹', rune.size, ALL.length]];
    return { app, narrow, beasts, own, seen, caught, forms, react, res, rune, parts, all: parts.slice(1).reduce((n, [, a, b]) => n + a / b, 0) / (parts.length - 1), sum: { species: [nC, ALL.length], react: [react.size, REACTIONS.length], bond: [res.size, RESONANCES.length], rune: [rune.size, ALL.length] } };
  }, [x, beasts, bag, narrow]);
}
/** 左主右详；窄屏时详情为单独一页，keep=详情直接接在主体下方 */
export function Spread({ c, main, side, keep, k }: { c: Codex; main: ComponentChildren; side: ComponentChildren; keep?: boolean; k: string }) {
  if (!c.narrow) return <div class="c-wide"><div class="c-main">{main}</div><div class="c-side scroll" key={k}>{side}</div></div>;
  if (keep) return <div class="c-narrow scroll">{main}<div class="c-side">{side}</div></div>;
  return pageOpen.value ? <div class="b-page scroll" key={k}><button class="b-back" onClick={() => { pageOpen.value = false; }}><Ico id="back" size={18} />图鉴</button><div class="c-side">{side}</div></div> : <div class="c-main">{main}</div>;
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
