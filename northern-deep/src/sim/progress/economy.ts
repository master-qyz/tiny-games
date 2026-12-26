// 经济与经验的唯一出处：售价、经验曲线、淬炼与重斫花费、任务与委托的报酬标尺。
// 思路：先定「每小时该挣多少、每级该花多久」，再反推数字，而不是逐项拍脑袋。
import { REGION_ORDER } from '../../core/types';
import type { MatId, RegionId, Species, Tier } from '../../core/types';
import { clamp } from '../../core/math';
import type { FishInstance, Mood } from '../fight/api';
import type { GearDef } from '../build/api';
import type { Cost } from './api';

export const MAX_LV = 60;
/** 锚点插值：xs 递增 */
const curve = (xs: number[], ys: number[]) => (x: number) => {
  if (x <= xs[0]!) return ys[0]!; const n = xs.length; if (x >= xs[n - 1]!) return ys[n - 1]!;
  let i = 1; while (xs[i]! < x) i++; const t = (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!); return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * t;
};
const LVS = [1, 8, 15, 23, 31, 39, 47, 54, 60];
/** 该等级通常面对的强度阶 */
export const powOfLv = curve(LVS, [1.2, 2.9, 4.2, 5.2, 6.2, 7.2, 8.2, 9.2, 10]);
/** 该等级通常钓的体型级（越往后越少见小鱼，但 7 级以上仍是少数） */
export const tierOfLv = curve(LVS, [1, 2.8, 3.7, 4.4, 4.9, 5.3, 5.6, 5.8, 6]);
/**
 * 体型级折算的工作量。一到五级照溜鱼秒数走，六级往上越来越平：装备跟上之后，八级鱼实测一分多钟就上来，照秒数给钱等于每小时白送三倍。
 * 大鱼的好处留给连钓末环、遗物、精魄与图鉴
 */
const WEIGHT = [1, 1, 1.66, 2.57, 3.65, 4.9, 6.3, 7.9, 9.8, 13, 18];
export const tierWeight = (tier: number) => { const t = clamp(tier, 1, 10), f = Math.floor(t); return WEIGHT[f]! + ((WEIGHT[f + 1] ?? WEIGHT[f]!) - WEIGHT[f]!) * (t - f); };

// ───────────── 售价 ─────────────
export const COIN_POW = 1.6;
/** 七、八级的鱼几乎都只吃活饵：一路接上来已经乘过连钓倍率，卖价不再按体型足额翻，否则 45 级后接一串顶单抛三到六倍（tools/economy.ts rate），没人肯再单抛一竿。只收卖价，经验照旧 */
export const topCut = (tier: number) => clamp(1 - 0.25 * (tier - 6), 0.5, 1);
export const baseValue = (tier: number, pow: number) => 6 * tierWeight(tier) * topCut(tier) * Math.pow(COIN_POW, pow - 1);
export const MOOD_VALUE: Record<Mood, number> = { lie: 1.3, ao: 1.2, chen: 1.15, jing: 1.1, juan: 0.75 };
/** 品相 → 星级 0..5 */
export const stars = (q: number) => (q >= 95 ? 5 : q >= 80 ? 4 : q >= 60 ? 3 : q >= 40 ? 2 : q >= 20 ? 1 : 0);
/** 连钓倍率：hops 为换环次数（两条鱼的链 = 1），bonus 为 stats.chain */
export const chainMul = (hops: number, bonus = 0) => 1 + (0.35 + bonus) * hops + 0.02 * hops * hops;
/** 一条链实际算几环：换了新面孔算足，同一种鱼反复来只算三成，免得守着一窝鲈鱼刷七环 */
export const hopsOf = (sps: string[]) => sps.reduce((a, s, i) => a + (i ? (sps.indexOf(s) === i ? 1 : 0.3) : 0), 0);
/** 链上被吃过的那几条只算一成，倍率全归最后一口。实测（tools/economy.ts rate）整条链都乘满时，七环每小时挣单钓的六七倍，没人肯再单抛一竿；照一成算是一倍半上下，断一次就回到解放前 */
export const EATEN = 0.1;
/** 个体售价，未含行情、鱼市与 stats.coin */
export function fishValue(sp: Species, f: FishInstance & { q: number; cm?: number }): number {
  const size = clamp((f.len - sp.len[0]) / Math.max(1e-6, sp.len[1] - sp.len[0]), 0, 1.5);
  const v = baseValue(f.tier, f.pow) * sp.value * (0.8 + 0.4 * size) * (0.7 + 0.6 * clamp(f.q / 100)) * (f.q >= 95 ? 1.1 : 1)
    * (f.big ? 1.6 : 1) * (f.gold ? 5 : 1) * (f.mood ? MOOD_VALUE[f.mood] : 1) * (1 + 0.3 * Math.min(4, f.scar ?? 0)) * (f.cm ?? 1);
  return Math.max(1, v);
}

// ───────────── 经验 ─────────────
export const XP_POW = 1.3;
export const baseXp = (tier: number, pow: number) => 6 * tierWeight(tier) * Math.pow(XP_POW, pow - 1);
/** 装备远超此鱼时经验递减，不鼓励回头刷沙丁 */
export const staleMul = (lv: number, pow: number) => clamp(1 - 0.22 * (powOfLv(lv) - pow - 1.6), 0.2, 1);
export const FIRST_XP = 3;
/** 首见与升阶的份额按不超过五级的体型算：海主一次就跳到得魄，照原样给，赢一场顶三级 */
export const bonusXp = (tier: number, pow: number) => baseXp(Math.min(tier, 5), pow);
/** 精通升到第 r 阶时额外得几份该鱼经验 */
export const RANK_XP = [0, 0, 1.5, 3, 5, 9];
/** 同一种鱼越钓越没长进：精通满了之后经验递减，免得守着一处刷 */
export const knownMul = (n: number, tier: number) => (tier >= 7 ? clamp(1.2 - 0.05 * n, 0.4, 1) : n < 15 ? 1 : n < 30 ? 0.6 : 0.3);
export const fishXp = (f: FishInstance, q: number, lv: number) => baseXp(f.tier, f.pow) * (0.85 + 0.3 * clamp(q / 100)) * (f.big ? 1.5 : 1) * (f.gold ? 2 : 1) * staleMul(lv, f.pow);
/**
 * 标尺：该等级的玩家每小时钓鱼（含赶路、等口、展示，占六成有效时间）起获的条数、挣的钱、得的经验。
 * 不是公式推的，是 tools/economy.ts rods + rate 用中等机器人打出来的，单钓为主、偶尔接一两环；战斗或鱼种大改后重测再改这三行。
 */
const HL = [1, 2, 5, 8, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60];
const HN = curve(HL, [34, 34, 32, 30, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18]);
const HC = curve(HL, [600, 800, 1800, 2800, 3400, 5200, 6100, 7500, 10000, 13500, 18000, 24000, 33000, 45000, 60000].map(Math.log));
const HX = curve(HL, [300, 380, 800, 1000, 1180, 1600, 1850, 2080, 2500, 2850, 3350, 4000, 4800, 5800, 7000].map(Math.log));
export const perHour = (lv: number) => ({ n: HN(lv), coin: Math.exp(HC(lv)), xp: Math.exp(HX(lv)) });
/** 每升一级预期的小时数：8 分钟到 3 级，约 2 小时到 8 级，60 级约 32 小时 */
export const lvHours = (lv: number) => [0, 0.055, 0.08, 0.24, 0.33, 0.38, 0.42, 0.46][lv] ?? curve([8, 15, 23, 31, 39, 47, 54, 59], [0.48, 0.52, 0.54, 0.56, 0.6, 0.66, 0.72, 0.8])(lv);
/** 钓鱼之外的经验（任务、委托、首见、升阶、链名）要占近一半，开头事事新鲜，占得更多 */
const XP_SIDE = curve([1, 3, 7, 12, 20, 60], [1.9, 2.8, 2.8, 2.7, 2.6, 2.6]);
export const xpNeed = (lv: number) => (lv >= MAX_LV ? Infinity : Math.round((perHour(lv).xp * lvHours(lv) * XP_SIDE(lv)) / 5) * 5 || 5);
/** 满级后溢出的经验折成钱 */
export const XP_TO_COIN = 0.6;

// ───────────── 报酬标尺 ─────────────
/** 「相当于 minutes 分钟钓鱼」的报酬。任务作者请用它定 reward：主线小任务 6~10 分钟、章末 30 分钟、支线 8~15 分钟 */
export function questReward(lv: number, minutes: number): { coin: number; xp: number } {
  const h = perHour(lv), k = minutes / 60; const nice = (v: number) => { const m = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1)) * 5; return Math.max(5, Math.round(v / m) * m); };
  return { coin: nice(h.coin * k), xp: nice(h.xp * k) };
}
/** 海域章节的代表等级（带中点） */
export const chapterLv = (ch: number) => [1, 4, 11, 18, 26, 34, 42, 50, 57, 59][clamp(ch, 0, 9)]!;

// ───────────── 器 ─────────────
/** 阶对应的产地海域，重斫与高阶改装按它要精魄 */
export const regionOfTier = (t: number): RegionId => REGION_ORDER[clamp(Math.round(t) - 3, 0, 7)]!;
export const gearPriceRef = (tier: number) => 80 * Math.pow(2.25, tier - 1);
/** 淬炼到 +n（n 为目标值 1..10）。不会失败，只会心疼 */
export function temperCost(def: Pick<GearDef, 'tier' | 'rarity'>, eff: number, n: number, off = 0): Cost {
  const t = Math.max(def.tier, eff), c = gearPriceRef(t) * 0.16 * (0.6 + 0.4 * n) * (0.85 + 0.1 * def.rarity) * (1 - off);
  const mats: Partial<Record<MatId, number>> = { iron: 1 + Math.floor(n * 0.8) };
  if (n >= 4) mats[`core:${regionOfTier(t)}`] = n - 3;
  return { coin: Math.max(5, Math.round(c / 5) * 5), mats, pearl: n >= 9 ? n - 8 : undefined };
}
/** 重斫：把有效阶提到 to */
export function forgeCost(def: Pick<GearDef, 'rarity'>, to: number, off = 0): Cost {
  return { coin: Math.round((gearPriceRef(to) * 0.75 * (1 - off)) / 10) * 10, mats: { silk: 2 + Math.floor(to / 2), [`core:${regionOfTier(to)}`]: 2 + def.rarity - 3 + Math.floor(to / 3) }, pearl: Math.max(1, def.rarity - 2) };
}
/** 舱位占用：大鱼绑在船舷也算数；9 级以上放归，不占 */
export const holdCost = (tier: Tier | number) => (tier >= 9 ? 0 : tier >= 7 ? 3 : tier >= 5 ? 2 : 1);
