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
  T('一弦到底', '弦韧跨场不自动回满，弦断即归航。', () => {}),
  T('皮糙肉厚', '鱼的精力多一成。', (h) => { h.stam *= 1.1; }),
  T('同行相授', '精英多学一招，也更强小半级。', (h) => { h.elite++; h.elitePow += 0.25; }),
  T('奇货可居', '海市涨价三成。', (h) => { h.price *= 1.3; }),
  T('细了一圈', '弦韧上限 -10。', (h) => { h.hp -= 10; }),
  T('都有脾气', '钓点的鱼个个带脾气，没有好说话的。', (h) => { h.mood = 1; }),
  T('大雾封港', '每层头一站起雾，手法字不显，只能听弦看身子。', (h) => { h.fog = 1; }),
  T('主人有备', '海主与天物之影多学一招，也更强小半级。', (h) => { h.lord++; h.lordPow += 0.25; }),
  T('茶凉了', '修整处补弦少三成。', (h) => { h.mend *= 0.7; }),
  T('不许歇脚', '过一层只补一成五的弦韧，原来是三成五。', (h) => { h.cross = 0.15; }),
  T('口口相传', '钓点的鱼也多学一招。', (h) => { h.fish++; }),
  T('水更冷', '所有的鱼都更强小半级。', (h) => { h.pow += 0.25; }),
  T('带伤出海', '出发时弦韧只有七成。', (h) => { h.startHp = 0.7; }),
  T('墨淡了', '珍品灵机少见一半。', (h) => { h.rar -= 0.5; }),
  T('主人发福', '海主全是巨物：更壮，连招更凶。', (h) => { h.lordBig = 1; }),
  T('茶摊关张', '每层少一处修整。', (h) => { h.lessRest = 1; }),
  T('手指头僵', '判定窗口 -8%。', (h) => { h.mods.push({ window: { mul: 0.92 } }); }),
  T('弦上起毛', '满区耗弦 +30%。', (h) => { h.mods.push({ redCost: { mul: 1.3 } }); }),
  T('晦气上船', '出发就带着一件晦气。', (h) => { h.curse = 1; }),
  T('影子有影子', '最后一层尽头，先来一位海主，再来天物之影。', (h) => { h.twin = 1; }),
];
export const TIER_MAX = TIERS.length;
export function heatOf(tier: number): Heat { const h: Heat = { ...BASE, mods: [] }; for (let i = 0; i < Math.min(TIER_MAX, tier); i++) TIERS[i]!.add(h); return h; }
/** 天阶越高，天涯令越厚 */
export const tierToken = (tier: number) => 1 + 0.12 * (Math.max(1, tier) - 1);
