/** 灵兽筛选条：元素 / 家族 / 本命位 / 工种 / 未上阵 + 排序，灵阵与灵兽囊共用 */
import type { Signal } from '@preact/signals';
import type { ActiveSlot, BeastInst, Element, Family, LoadoutSlot, WorkKind } from '../../../../shared/types';
import { ACTIVE_SLOTS, ELEMENTS, FAMILIES } from '../../../../shared/types';
import { STYLES, ULT_STYLES, styleOf, type UltStyle } from '../../../../shared/data/ult-styles';
import { getSpecies } from '../../../../shared/data';
import { ELEMENT_INFO, FAMILY_INFO, SLOT_INFO, WORK_INFO } from '../../../../shared/data/elements';
import { masteryRank } from '../../../../shared/formulas';
import { Ico } from '../../icons';
import { elPaint } from './info';
import { cx } from '../../kit';
import { isActive, isRune } from './calc';

export type SortKey = 'lv' | 'rare' | 'no' | 'fit' | 'bond' | 'tal';
/** 个体状态：上阵/未上阵以传入的 used 为准 */
export type StateKey = 'free' | 'on' | 'post' | 'wound' | 'wake' | 'kin' | 'shiny' | 'mut';
export const STATES: Record<StateKey, string> = { free: '未上阵', on: '上阵中', post: '驻守中', wound: '有灵伤', wake: '已觉醒', kin: '有传承', shiny: '异色', mut: '异变' };
const inState = (b: BeastInst, k: StateKey, used: Set<string>) => k === 'free' ? !used.has(b.uid) : k === 'on' ? used.has(b.uid) : k === 'post' ? b.at.startsWith('bld:') : k === 'wound' ? (b.wound ?? 0) > 0 : k === 'wake' ? masteryRank(b.mastery) > 1 : k === 'kin' ? !!b.rune2 : k === 'shiny' ? b.shiny : !!b.mut;
export interface Filter { art: UltStyle | ''; star: string; el: Element | ''; fam: Family | ''; sig: ActiveSlot | ''; work: WorkKind | ''; st: StateKey | ''; sort: SortKey; q: string }
export const blank = (sort: SortKey = 'lv'): Filter => ({ art: '', star: '', el: '', fam: '', sig: '', work: '', st: '', sort, q: '' });
export const SORTS: Record<SortKey, string> = { lv: '等级', rare: '稀有', no: '图鉴', fit: '契合', bond: '亲密', tal: '资质' };
export const talSum = (b: BeastInst) => b.tal.hp + b.tal.atk + b.tal.def + b.tal.spi;
/** 与目标阵位的契合：本命、面板侧重与稀有度 */
export const fitness = (b: BeastInst, slot: LoadoutSlot) => { const d = getSpecies(b.sp); if (!d) return 0; const r = d.rarity * 8 + b.lv; return isActive(slot) ? r + (d.signature === slot ? 60 : 0) + (slot === 'armor' ? d.base.def + d.base.hp : slot === 'relic' ? d.base.spi * 2 : d.base.atk * 2) / 12 : isRune(slot) ? r + (b.rune2 ? 40 : 0) + (b.traits.includes('runesage') ? 30 : b.traits.includes('runevein') ? 15 : 0) : slot === 'core' ? r + d.rarity * 12 : r + (d.companion.role === 'assault' ? 8 : 0); };
export function sift(l: BeastInst[], f: Filter, used: Set<string>, slot?: LoadoutSlot): BeastInst[] {
  const q = f.q.trim(), out = l.filter(b => { const d = getSpecies(b.sp); return !!d && (!f.art || styleOf(b.sp) === f.art) && (!f.star || ULT_STYLES[styleOf(b.sp)].star === +f.star)
    && (!f.el || d.element === f.el || d.element2 === f.el) && (!f.fam || d.family === f.fam) && (!f.sig || d.signature === f.sig) && (!f.work || (d.work[f.work] ?? 0) > 0) && (!f.st || inState(b, f.st, used)) && (!q || (b.nick ?? '').includes(q) || d.name.includes(q) || d.rune.name.includes(q)); });
  const R = (b: BeastInst) => getSpecies(b.sp)!, by: Record<SortKey, (a: BeastInst, b: BeastInst) => number> = { lv: (a, b) => b.lv - a.lv || R(b).rarity - R(a).rarity, rare: (a, b) => R(b).rarity - R(a).rarity || b.lv - a.lv, no: (a, b) => R(a).no - R(b).no || b.lv - a.lv, bond: (a, b) => b.bond - a.bond, tal: (a, b) => talSum(b) - talSum(a), fit: (a, b) => fitness(b, slot ?? 'weapon') - fitness(a, slot ?? 'weapon') };
  const s = f.work ? (a: BeastInst, b: BeastInst) => R(b).work[f.work as WorkKind]! - R(a).work[f.work as WorkKind]! || b.lv - a.lv : by[f.sort]; return out.sort((a, b) => s(a, b) || R(a).no - R(b).no || (a.uid < b.uid ? -1 : 1));
}
export function Pick<T extends string>({ label, v, opts, on }: { label: string; v: T | ''; opts: [T, string][]; on: (v: T | '') => void }) {
  return <label class={cx('f-pick', v && 'act')}><select aria-label={label} value={v} onChange={e => on((e.target as HTMLSelectElement).value as T | '')} onKeyDown={e => e.stopPropagation()}><option value="">{label}</option>{opts.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><span>{opts.find(o => o[0] === v)?.[1] ?? label}</span></label>;
}
export function Elements({ v, set }: { v: Element | ''; set: (e: Element | '') => void }) {
  return <div class="sr-els" role="group" aria-label="元素">{(['', ...ELEMENTS] as const).map(e => {
    const name = e ? ELEMENT_INFO[e].name : '全';
    return <button key={e} class={cx('sr-el', v === e && 'act')} aria-pressed={v === e} title={name} aria-label={name}
      style={{ '--k': e ? elPaint[e] : 'white' }} onClick={() => set(e === v ? '' : e)}>{e ? <Ico id={e} /> : name}</button>;
  })}</div>;
}
export function Filters({ f, sorts, search, states, count, hideElements }: { f: Signal<Filter>; sorts: SortKey[]; search?: boolean; /** 列出全部状态，否则只给「未上阵」一钮 */ states?: boolean; count?: string; hideElements?: boolean }) {
  const v = f.value, set = (p: Partial<Filter>) => { f.value = { ...f.value, ...p }; }, dirty = v.art || v.star || v.el || v.fam || v.sig || v.work || v.st || v.q;
  return <div class="f-bar">
    {search && <input class="input" placeholder="寻名字或灵纹" value={v.q} onInput={e => set({ q: (e.target as HTMLInputElement).value })} onKeyDown={e => { if (e.key !== 'Escape') e.stopPropagation(); }} />}
    {!hideElements && <Elements v={v.el} set={el => set({ el })} />}
    {hideElements && <div class="f-picks">
      <Pick<UltStyle> label="打法" v={v.art} opts={STYLES.map(k => [k, ULT_STYLES[k].name])} on={art => set({ art })} />
      <Pick label="星级" v={v.star} opts={[1,2,3].map(n => [String(n), '★'.repeat(n)])} on={star => set({ star })} />
    </div>}
    <div class="f-picks"><Pick label="家族" v={v.fam} opts={FAMILIES.map(k => [k, FAMILY_INFO[k].name])} on={fam => set({ fam })} /><Pick label="本命" v={v.sig} opts={ACTIVE_SLOTS.map(k => [k, SLOT_INFO[k].name + '位'])} on={sig => set({ sig })} /><Pick label="工种" v={v.work} opts={(Object.keys(WORK_INFO) as WorkKind[]).map(k => [k, WORK_INFO[k].name])} on={work => set({ work })} />{states ? <Pick label="状态" v={v.st} opts={Object.entries(STATES) as [StateKey, string][]} on={st => set({ st })} /> : <button class={cx('f-pick', v.st === 'free' && 'act')} aria-pressed={v.st === 'free'} onClick={() => set({ st: v.st === 'free' ? '' : 'free' })}><span>未上阵</span></button>}</div>
    <div class="f-sort"><span class="mute">{count}</span>{dirty ? <button class="f-lnk" onClick={() => { f.value = blank(v.sort); }}>清除筛选</button> : null}{(!hideElements || !dirty) && <span class="sp" />}<span class="mute">排序</span>{sorts.map(k => <button key={k} class={cx('f-lnk', v.sort === k && 'act')} onClick={() => set({ sort: k })}>{SORTS[k]}</button>)}</div>
  </div>;
}
