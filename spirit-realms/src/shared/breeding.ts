/** 繁育规则（纯函数，UI 预览与服务器共用）：配对条件、特殊配方、遗传 */
import type { BeastInst, Talents } from './types';
import { getSpecies, getTrait, TRAITS } from './data';
import { clamp, type Rng } from './math';

/** 特殊配方：无视家族/元素限制，按 chance 诞下特殊子代；hint 供图鉴给出线索 */
export const SPECIAL_BREEDS: { a: string; b: string; into: string; chance: number; hint: string }[] = [
  { a: 'cindercub', b: 'galehawk', into: 'phoenixling', chance: 0.05, hint: '余烬乘风而起，便有了凰。' },
  { a: 'dewmoth', b: 'sandviper', into: 'jadeserpent', chance: 0.05, hint: '甘露渡给沙中之蛇，鳞片便生出玉色。' },
  { a: 'magmole', b: 'soulcat', into: 'taotiecub', chance: 0.05, hint: '地底的胃口与冥府的贪念凑在了一处。' },
  { a: 'snowpaw', b: 'auroray', into: 'baize', chance: 0.05, hint: '雪上映着极光，额间便睁开一只眼。' },
  { a: 'mirrorwraith', b: 'bubblefin', into: 'chaosmochi', chance: 0.06, hint: '镜子照进泡泡里，谁也说不清那是什么。' },
  { a: 'frostowl', b: 'gearmouse', into: 'clockowl', chance: 0.08, hint: '一对会转的眼睛，加上一根上紧的发条。' },
  { a: 'pearlclam', b: 'soulcat', into: 'dreamtapir', chance: 0.05, hint: '蜃气与灯影交叠，便有了吃梦的客人。' },
  { a: 'inkoct', b: 'glassscarab', into: 'mimicchest', chance: 0.05, hint: '会伪装的，和会发亮的。' },
  { a: 'gravebat', b: 'windkoi', into: 'voidmantis', chance: 0.05, hint: '夜色被风裁开了一道口子。' },
  { a: 'pebblehog', b: 'icicrab', into: 'swordspirit', chance: 0.05, hint: '石与冰互相打磨，磨到最后只剩锋芒。' },
  { a: 'leafox', b: 'soulcat', into: 'ninefox', chance: 0.03, hint: '狐尾挑起冥灯，数一数，竟有九盏。' },
  { a: 'thunderlark', b: 'cloudsheep', into: 'skyqilin', chance: 0.03, hint: '云里的雷长出了蹄子。' },
  { a: 'snowpaw', b: 'sandviper', into: 'frostwyrm', chance: 0.03, hint: '蛇行于雪而不留痕，久之为龙。' },
  { a: 'mossbun', b: 'lanternfungus', into: 'verdantstag', chance: 0.03, hint: '苔与菇长满了头顶，便成了一片移动的林子。' },
];
export const specialOf = (a: string, b: string) => SPECIAL_BREEDS.find(r => (r.a === a && r.b === b) || (r.a === b && r.b === a));
export const BREED_LV = 5, BREED_MOOD = 50;
/** 能否配对；返回原因或 null */
export function breedBlock(a: BeastInst | undefined, b: BeastInst | undefined): string | null {
  if (!a || !b || a.uid === b.uid) return '请选择两只灵兽'; const x = getSpecies(a.sp), y = getSpecies(b.sp); if (!x || !y) return '未知灵兽';
  if (a.sex === b.sex) return '需要一雌一雄';
  if (!specialOf(a.sp, b.sp) && x.family !== y.family && ![x.element, x.element2].some(e => e && (e === y.element || e === y.element2))) return '需要同家族，或拥有相同元素';
  if (a.lv < BREED_LV || b.lv < BREED_LV) return `双方都需达到 ${BREED_LV} 级`; if ((a.wound ?? 0) > 0 || (b.wound ?? 0) > 0) return '灵伤未愈，不宜繁育';
  return a.mood <= BREED_MOOD || b.mood <= BREED_MOOD ? '心情不佳（需高于 50），先喂点爱吃的' : null;
}
export const hatchTime = (sp: string) => 180 + 120 * (getSpecies(sp)?.rarity ?? 1);
export const shinyOdds = (a: BeastInst, b: BeastInst) => a.shiny && b.shiny ? 0.2 : a.shiny || b.shiny ? 0.07 : 0.02;

const TAL: (keyof Talents)[] = ['hp', 'atk', 'def', 'spi'];
/** 掷出子代基因 */
export function rollChild(r: Rng, a: BeastInst, b: BeastInst): Pick<BeastInst, 'sp' | 'sex' | 'shiny' | 'tal' | 'traits' | 'rune2' | 'gen'> {
  const sx = specialOf(a.sp, b.sp), special = !!sx && !!getSpecies(sx.into) && r.chance(sx.chance), sp = special ? sx.into : r.chance(0.5) ? a.sp : b.sp, x = getSpecies(a.sp), y = getSpecies(b.sp);
  const tal = {} as Talents;
  for (const k of TAL) { const hi = Math.max(a.tal[k], b.tal[k]), lo = Math.min(a.tal[k], b.tal[k]), base = r.chance(0.6) ? hi : lo, mut = r.chance(0.18) ? r.range(5, 16) : r.range(-4, 6); tal[k] = Math.round(clamp(base + mut, 0, 100)); }
  const own = [...new Set([...a.traits, ...b.traits])].filter(t => getTrait(t)), traits: string[] = [];
  for (const t of r.shuffle(own.slice())) if (traits.length < 3 && r.chance(a.traits.includes(t) && b.traits.includes(t) ? 0.85 : 0.5)) traits.push(t);
  // 同家族异种：一成机会稳定继承父母最稀有的那条特性
  if (a.sp !== b.sp && x?.family === y?.family && r.chance(0.1)) { const best = own.slice().sort((p, q) => getTrait(q)!.rarity - getTrait(p)!.rarity)[0]; if (best && !traits.includes(best)) { if (traits.length >= 3) traits.pop(); traits.push(best); } }
  if (TRAITS.length && traits.length < 3 && r.chance(traits.length ? 0.12 : 0.7)) { const pool = TRAITS.filter(t => !t.id.startsWith('mut') && !traits.includes(t.id)); if (pool.length) traits.push(r.weighted(pool, t => 1 / t.rarity ** 2).id); }
  const runes = [...new Set([a.sp, b.sp, a.rune2, b.rune2])].filter((s): s is string => !!s && s !== sp && !!getSpecies(s));
  return { sp, sex: r.chance(0.5) ? 1 : 0, shiny: r.chance(shinyOdds(a, b)), tal, traits, rune2: runes.length && r.chance(0.6) ? r.pick(runes) : undefined, gen: Math.max(a.gen, b.gen) + 1 };
}
