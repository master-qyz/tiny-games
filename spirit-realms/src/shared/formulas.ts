/** 数值公式的唯一来源 */
import type { BeastInst, SpeciesDef, Element, StatMods, StatKey, StatusId } from './types';
import { clamp } from './math';

export const xpToNext = (lv: number) => Math.round(40 + 22 * lv + 6 * lv * lv);
/** 玩家裸装基础 */
export const playerBase = (lv: number) => ({ hp: 100 + 16 * (lv - 1), atk: 10 + 2.2 * (lv - 1), def: 6 + 1.6 * (lv - 1), spi: 10 + 2.0 * (lv - 1), sp: 100 + lv * 1.5 });
const grow = (lv: number) => 1 + (lv - 1) * 0.13;
const tal = (t: number) => 0.85 + t / 100 * 0.35;          // 资质 0~100 -> 0.85~1.20
/** 灵兽个体面板（基准 100 -> lv1: hp 60 atk 9 def 5 spi 9） */
export function beastStats(b: Pick<BeastInst, 'lv' | 'tal' | 'bond'>, d: Pick<SpeciesDef, 'base' | 'boss'>) {
  const g = grow(b.lv), bond = 1 + b.bond / 100 * 0.1;
  return { hp: 60 * d.base.hp / 100 * g * tal(b.tal.hp) * bond, atk: 9 * d.base.atk / 100 * g * tal(b.tal.atk) * bond, def: 5 * d.base.def / 100 * g * tal(b.tal.def) * bond, spi: 9 * d.base.spi / 100 * g * tal(b.tal.spi) * bond };
}
/** 野生单位面板；bossMul 由 AI 系统传入 */
export function wildStats(lv: number, d: Pick<SpeciesDef, 'base' | 'boss'>, players = 1, diff = 1) {
  const s = beastStats({ lv, tal: { hp: 50, atk: 50, def: 50, spi: 50 }, bond: 0 }, d);
  const hpMul = (d.boss ? 22 : 1.6) * (1 + 0.55 * (players - 1)) * (0.8 + 0.2 * diff), atkMul = (d.boss ? 1.5 : 1.0) * (1 + 0.05 * (players - 1)) * (0.8 + 0.2 * diff);
  return { hp: s.hp * hpMul, atk: s.atk * atkMul, def: s.def, spi: s.spi };
}
/** 最终伤害（未含暴击/反应） */
export const damage = (atk: number, power: number, def: number, elemMul: number) => Math.max(1, atk * power * (100 / (100 + Math.max(0, def))) * elemMul);
/** 熟练度阶位 1..3 */
export const masteryRank = (m: number) => (m >= 600 ? 3 : m >= 150 ? 2 : 1);
export const MASTERY_NEED = [0, 150, 600];
/** 捕捉率：hp 为剩余生命比例；status 为控制类加成 0..0.3；bonus=契符倍率 */
export function captureChance(base: number, hp: number, lvGap: number, talismanMul: number, extra: number) {
  const hpF = 1 - hp * 0.85;
  return clamp(base * hpF * 2.2 * talismanMul * (1 - clamp(lvGap, 0, 20) * 0.035) + extra, 0.01, 0.98);
}
/** 控制类状态对结契的加成，取最高一项 */
const BOND_CTRL: [StatusId, number][] = [['float', 0.2], ['sleep', 0.16], ['frozen', 0.13], ['charm', 0.14], ['stun', 0.08], ['timestop', 0.1], ['root', 0.05], ['fear', 0.03]];
/** 一次结契的全部条件。hp=剩余生命比例；gap=灵兽高出灵师的等级；mods=灵师的结契加成；more=灵兽身上的结契加成（迷醉、泡牢、南柯）；rare=精英或异变；submit=界主臣服 */
export interface BondOdds { base: number; mul: number; hp: number; gap: number; st: (id: StatusId) => boolean; mods?: number; rare?: boolean; asleep?: boolean; behind?: boolean; hidden?: boolean; tame?: number; more?: number; extra?: number; submit?: boolean; pity?: number }
/** 结契成功率：模拟层掷骰与界面显示共用此式，玩家看到多少就是多少。界主臣服时按 base，每次失败 +6% */
export function bondOdds(o: BondOdds): number {
  const m = o.mul * (1 + Math.max(-0.5, o.mods ?? 0)); if (o.submit) return clamp(o.base * m + (o.extra ?? 0) + (o.pity ?? 0) * 0.06, 0.02, 0.98);
  let k = 0; for (const [id, v] of BOND_CTRL) if (v > k && o.st(id)) k = v; if (o.asleep) k = Math.max(k, 0.1); if (o.behind) k += 0.1; if (o.hidden) k += 0.05;
  return captureChance(o.base * (o.rare ? 0.75 : 1), clamp(o.hp, 0, 1), o.gap, m, Math.min(0.3, k) + (o.more ?? 0) + (o.tame ?? 0) / 400 + (o.extra ?? 0));
}
export const addMods = (into: StatMods, m?: StatMods, k = 1): StatMods => { if (m) for (const key in m) { const s = key as StatKey; into[s] = (into[s] ?? 0) + (m[s] ?? 0) * k; } return into; };

/** 元素克制：相生相克，克制 1.35，被克 0.75 */
const BEATS: Record<Element, Element[]> = {
  fire: ['wood', 'ice'], water: ['fire', 'rock'], ice: ['wind', 'wood'], thunder: ['water', 'wind'], wind: ['rock', 'shadow'],
  wood: ['water', 'rock'], rock: ['thunder', 'fire'], shadow: ['light', 'thunder'], light: ['shadow', 'ice'],
};
export const elemMul = (atk: Element | undefined, def: Element | undefined, def2?: Element) => {
  if (!atk) return 1; let m = 1;
  for (const d of [def, def2]) { if (!d) continue; if (BEATS[atk].includes(d)) m *= 1.35; else if (BEATS[d].includes(atk)) m *= 0.75; else if (atk === d) m *= 0.85; }
  return m;
};
export const beats = BEATS;
