// 怎么请它来：纯判断，主循环、名册界面、机器人共用。没有概率——条件对了下一竿就来，没对就说清缺哪样。
import type { BaitTag, RegionId, TimeSlot, WeatherId } from '../../core/types';
import { BAIT_MAP } from '../../data/baits';
import { AGAIN, NAMED, NAMED_MAP, namedIn } from '../../data/named';
import type { NamedFish } from '../../data/named/types';
import { inHours } from '../../data/quests/goals';
import { REGIONS } from '../../data/regions';
import { SPECIES_MAP } from '../../data/species';

/** 开门的旗标：结局之后庄先生托付（s10_open 办完） */
export const NAMED_OPEN = 'named_open';
/** 见过：flags[id] ≥ 1，数值为见过几回 */
export const met = (flags: Record<string, number>, id: string) => (flags[id] ?? 0) > 0;
export const metCount = (flags: Record<string, number>, r?: RegionId) => (r ? namedIn(r) : NAMED).filter((n) => met(flags, n.id)).length;
/** 这片海的三条都见过了 → 海主会再来 */
export const againOpen = (flags: Record<string, number>, r: RegionId) => !!flags[NAMED_OPEN] && namedIn(r).length > 0 && namedIn(r).every((n) => met(flags, n.id));
/** 想再见一面：名册上点了「再会」，存在 flags.named_again = 名册次序 + 1 */
export const ALL_NAMED: readonly NamedFish[] = [...NAMED, ...AGAIN];
export const wanted = (flags: Record<string, number>) => ALL_NAMED[(flags.named_again ?? 0) - 1]?.id ?? null;
/** 眼下来不来得了（不看条件）：开了门、没见过；见过的要点「再会」；异相要三条齐 */
export const awake = (flags: Record<string, number>, n: NamedFish) => !!flags[NAMED_OPEN] && (n.id.startsWith('yx_') ? againOpen(flags, n.region) : true) && (!met(flags, n.id) || wanted(flags) === n.id);

export interface CallCtx {
  region: RegionId; zone: string | null; hour: number; slot: TimeSlot; weather: WeatherId;
  bait: string | null; /** 放钩深度 */ depth: number; /** 停船守了几秒 */ still: number;
  /** 舱里有几条某种鱼 */ holds(sp: string): number; /** 今天放生过没有 */ freed(sp: string): boolean;
}
export interface CallPart { k: 'spot' | 'time' | 'weather' | 'bait' | 'depth' | 'still' | 'prey' | 'freed'; text: string; ok: boolean }
const SLOT: Record<TimeSlot, string> = { dawn: '清晨', day: '白天', dusk: '黄昏', night: '夜里' }, WX: Record<WeatherId, string> = { clear: '晴', cloudy: '多云', mist: '雾', rain: '雨', storm: '风暴', snow: '雪', aurora: '极光', ash: '落灰', still: '无风' };
const TAG: Record<BaitTag, string> = { worm: '虫饵', shrimp: '虾饵', fish: '鱼饵', squid: '鱿饵', plant: '素饵', shiny: '亮饵', blood: '腥饵', glow: '发光的饵', hot: '热饵', cold: '冷饵', song: '会响的饵', spirit: '灵饵', live: '活饵' };
const clock = (h: number) => `${Math.floor(h) % 24} 点${h % 1 ? '半' : ''}`;
/** 逐条列出条件与眼下满不满足 */
export function parts(n: NamedFish, x: CallCtx): CallPart[] {
  const o: CallPart[] = [], z = REGIONS[n.region].zones.find((q) => q.id === n.spot), c = n.call, w = n.when;
  o.push({ k: 'spot', text: `${REGIONS[n.region].name}·${z?.name ?? n.spot}`, ok: x.region === n.region && x.zone === n.spot });
  if (w?.hours) o.push({ k: 'time', text: `${clock(w.hours[0])}到${clock(w.hours[1])}`, ok: inHours(x.hour, w.hours) }); else if (w?.slot) o.push({ k: 'time', text: w.slot.map((s) => SLOT[s]).join('或'), ok: w.slot.includes(x.slot) });
  if (w?.weather) o.push({ k: 'weather', text: w.weather.map((s) => WX[s]).join('或'), ok: w.weather.includes(x.weather) });
  if (c.bare) o.push({ k: 'bait', text: '空钩，不挂饵', ok: !x.bait }); else if (c.bait) { const d = BAIT_MAP.get(c.bait); o.push({ k: 'bait', text: d ? `挂${d.name}` : `挂${TAG[c.bait as BaitTag] ?? c.bait}`, ok: !!x.bait && (x.bait === c.bait || !!BAIT_MAP.get(x.bait)?.tags.includes(c.bait as BaitTag)) }); }
  if (c.depth) o.push({ k: 'depth', text: c.depth[0] > 0 ? `下到 ${c.depth[0]}~${c.depth[1]} 米` : `不深过 ${c.depth[1]} 米`, ok: x.depth >= c.depth[0] - 0.05 && x.depth <= c.depth[1] + 0.05 });
  if (c.still) o.push({ k: 'still', text: `停船等 ${c.still} 秒再下钩`, ok: x.still >= c.still });
  if (c.prey) o.push({ k: 'prey', text: `舱里留一条${SPECIES_MAP.get(c.prey)?.name ?? ''}`, ok: x.holds(c.prey) > 0 });
  if (c.freed) o.push({ k: 'freed', text: `当天放走过一条${SPECIES_MAP.get(c.freed)?.name ?? ''}`, ok: x.freed(c.freed) });
  return o;
}
export const ready = (n: NamedFish, x: CallCtx) => parts(n, x).every((p) => p.ok);
/** 此刻此地这一竿，会来的是哪一位 */
export const comes = (flags: Record<string, number>, x: CallCtx): NamedFish | null => ALL_NAMED.find((n) => n.region === x.region && n.spot === x.zone && awake(flags, n) && ready(n, x)) ?? null;
/** 就差一两样：站对了地方、别的没对，提醒缺什么 */
export function nearly(flags: Record<string, number>, x: CallCtx): { n: NamedFish; miss: CallPart[] } | null {
  let best: { n: NamedFish; miss: CallPart[] } | null = null; for (const n of ALL_NAMED) { if (n.region !== x.region || n.spot !== x.zone || !awake(flags, n)) continue; const miss = parts(n, x).filter((p) => !p.ok); if (miss.length && (!best || miss.length < best.miss.length)) best = { n, miss }; } return best;
}
export { NAMED_MAP };
