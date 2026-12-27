// 天阶一到二十：每上一阶多一条难题，前面的全都留着。
import type { StatMods } from '../fight/api';
/** 天阶累加出来的局规。加法的都从 0 起，乘法的从 1 起 */
export interface Heat {
  /** 鱼的精力倍率（折成你的伤害） */ stam: number; /** 强度阶加成 */ pow: number; elite: number; lord: number; fish: number; /** 各类鱼额外学几招 */
  price: number; hp: number; mood: number; fog: number; mend: number; /** 过层补弦的份额 */ cross: number; startHp: number; rar: number; lordBig: number; lessRest: number; curse: number; twin: number; /** 精英、海主与影子额外的强度阶 */ elitePow: number; lordPow: number; mods: StatMods[];
}
const BASE: Heat = { stam: 1, pow: 0, elite: 0, lord: 0, fish: 0, price: 1, hp: 0, mood: 0, fog: 0, mend: 1, cross: 0.35, startHp: 1, rar: 0, lordBig: 0, lessRest: 0, curse: 0, twin: 0, elitePow: 0, lordPow: 0, mods: [] };
export interface TierRule { name: string; text: string; add(h: Heat): void }
const T = (name: string, text: string, add: (h: Heat) => void): TierRule => ({ name, text, add });
export const TIERS: TierRule[] = [
  T('One Line', "Your {line} doesn't refill between fights. If it snaps, you go home.", () => {}),
  T('Thick Skins', 'Fish have 10% more {stam}.', (h) => { h.stam *= 1.1; }),
  T('Word Gets Around', 'Divas learn one more move and get a little stronger.', (h) => { h.elite++; h.elitePow += 0.25; }),
  T('Surge Pricing', 'Everything at the Afterparty costs 30% more.', (h) => { h.price *= 1.3; }),
  T('Skinny Line', '-10 max {line}.', (h) => { h.hp -= 10; }),
  T("Everybody's Moody", 'Every regular fish has a mood. None of them are easygoing.', (h) => { h.mood = 1; }),
  T('Fogged In', 'The first stop of every set is foggy. No move names. Listen to the line.', (h) => { h.fog = 1; }),
  T('They Rehearsed', 'Headliners and Titans learn one more move and get a little stronger.', (h) => { h.lord++; h.lordPow += 0.25; }),
  T('Cold Coffee', 'Rest stops fix 30% less {line}.', (h) => { h.mend *= 0.7; }),
  T('No Naps', 'A new set refills only 15% of your {line}. It used to be 35%.', (h) => { h.cross = 0.15; }),
  T('Fish Talk', 'Regular fish learn one more move too.', (h) => { h.fish++; }),
  T('Colder Water', 'Every fish is a little stronger.', (h) => { h.pow += 0.25; }),
  T('Rough Start', 'You set off with 70% {line}.', (h) => { h.startHp = 0.7; }),
  T('Slim Pickings', 'Rare Loops show up half as often.', (h) => { h.rar -= 0.5; }),
  T('Second Breakfast', 'Every Headliner is XXL. Bigger, tougher, meaner combos.', (h) => { h.lordBig = 1; }),
  T('Out of Order', 'One less rest stop in every set.', (h) => { h.lessRest = 1; }),
  T('Stiff Fingers', '8% less time to answer.', (h) => { h.mods.push({ window: { mul: 0.92 } }); }),
  T('Fuzzy Line', 'The Red costs 30% more {line}.', (h) => { h.mods.push({ redCost: { mul: 1.3 } }); }),
  T('Bad Morning', 'You set off with a Jinx.', (h) => { h.curse = 1; }),
  T('One More Song', 'At the very end, a Headliner plays first. Then the Titan.', (h) => { h.twin = 1; }),
];
export const TIER_MAX = TIERS.length;
export function heatOf(tier: number): Heat { const h: Heat = { ...BASE, mods: [] }; for (let i = 0; i < Math.min(TIER_MAX, tier); i++) TIERS[i]!.add(h); return h; }
/** 天阶越高，天涯令越厚 */
export const tierToken = (tier: number) => 1 + 0.12 * (Math.max(1, tier) - 1);
