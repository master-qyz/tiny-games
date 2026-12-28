/** 灵装的出手估算：一只站着不动、不减伤、不克制的靶子，全部命中，每秒能打多少。横向比较用，不是精确伤害 */
import type { ActiveSlot, CompiledLoadout, CompiledSkill, Element, StatMods } from '../../../../shared/types';
import { playerBase } from '../../../../shared/formulas';
import { factsOf } from '../spirit/calc';
import { FACT, type Now } from './info';

const M = (v?: number) => 1 + (v ?? 0);
/** 编译结果里的攻击、灵力只含「自己 + 那一位灵兽」，百分比由面板反推，与模拟层 player.ts 的 pct 同式 */
export const pctOf = (c: CompiledLoadout, n: Now, k: 'atk' | 'spi') => { const b = playerBase(n.lv)[k] + c.flat[k]; return b > 0 ? n.stats[k] / b : 1; };
/** 一击的期望倍率：增伤 × 暴击摊平 */
export function odds(m: StatMods, el: Element): number { const crit = Math.max(0, Math.min(1, 0.05 + (m.crit ?? 0))), more = Math.max(FACT.critDmgMin, 1.5 + (m.critDmg ?? 0)) - 1; return Math.max(0.1, M(m.dmgDealt) + (m[`dmg_${el}`] ?? 0)) * (1 + crit * more); }
export interface Power { /** 这一位出手用的攻击 */ atk: number; dps: number; /** 放一次的总伤害 */ once: number; heal: number; shield: number; /** 算上冷却缩减 */ cd: number }
export const cdOf = (cd: number, m: StatMods) => cd * (1 - Math.max(-1, Math.min(FACT.cdrCap, m.cdr ?? 0)));
export function skillPower(c: CompiledLoadout, k: CompiledSkill, n: Now): Power {
  const f = factsOf(k), m = n.stats.mods, atk = k.atk * pctOf(c, n, 'atk'), spi = k.spi * pctOf(c, n, 'spi'), cd = cdOf(k.cd, m), once = f.mul * atk * odds(m, k.element);
  return { atk, once, dps: once / Math.max(0.1, cd), heal: f.heal * spi * Math.max(0, M(m.healing)), shield: f.shield * spi, cd };
}
export function basicPower(c: CompiledLoadout, n: Now): Power {
  const b = c.basic, atk = (b.atk || playerBase(n.lv).atk) * pctOf(c, n, 'atk'), dur = b.combo.reduce((a, s) => a + s.dur, 0) || 1, once = b.combo.reduce((a, s) => a + factsOf({ ops: s.ops, element: b.element }).mul, 0) * atk * odds(n.stats.mods, b.element);
  return { atk, once, dps: once / dur, heal: 0, shield: 0, cd: 0 };
}
export const SLOTS4: ActiveSlot[] = ['weapon', 'armor', 'wing', 'relic'];
