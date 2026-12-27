// 怎么请它来：纯判断，主循环、Legends 界面、机器人共用。没有概率——条件对了下一竿就来，没对就说清缺哪样。
import { T as TT, list, t as tr } from '../../i18n';
import type { BaitTag, RegionId, TimeSlot, WeatherId } from '../../core/types';
import { BAIT_MAP } from '../../data/baits';
import { AGAIN, NAMED, NAMED_MAP, namedIn } from '../../data/named';
import type { NamedFish } from '../../data/named/types';
import { inHours } from '../../data/quests/goals';
import { REGIONS } from '../../data/regions';
import { SPECIES_MAP } from '../../data/species';

/** 开门的旗标：结局之后 Dr. Quill 托付（s10_open 办完） */
export const NAMED_OPEN = 'named_open';
/** 米还是英尺由设置决定；这里碰不到界面，由界面在设置变化时把写法递进来 */
let deep = (m: number) => TT`${Math.round(m)} m`; export const setDepthText = (f: (m: number) => string) => { deep = f; };
/** 见过：flags[id] ≥ 1，数值为见过几回 */
export const met = (flags: Record<string, number>, id: string) => (flags[id] ?? 0) > 0;
export const metCount = (flags: Record<string, number>, r?: RegionId) => (r ? namedIn(r) : NAMED).filter((n) => met(flags, n.id)).length;
/** 这片海的三条都见过了 → Headliner 会换个样子再来 */
export const againOpen = (flags: Record<string, number>, r: RegionId) => !!flags[NAMED_OPEN] && namedIn(r).length > 0 && namedIn(r).every((n) => met(flags, n.id));
/** 想再见一面：在 Legends 里点过的那条，存在 flags.named_again = ALL_NAMED 里的次序 + 1 */
export const ALL_NAMED: readonly NamedFish[] = [...NAMED, ...AGAIN];
export const wanted = (flags: Record<string, number>) => ALL_NAMED[(flags.named_again ?? 0) - 1]?.id ?? null;
/** 眼下来不来得了（不看条件）：开了门、没见过；见过的要点再见一面；(Deluxe) 要三条齐 */
export const awake = (flags: Record<string, number>, n: NamedFish) => !!flags[NAMED_OPEN] && (n.id.startsWith('yx_') ? againOpen(flags, n.region) : true) && (!met(flags, n.id) || wanted(flags) === n.id);

export interface CallCtx {
  region: RegionId; zone: string | null; hour: number; slot: TimeSlot; weather: WeatherId;
  bait: string | null; /** 放钩深度 */ depth: number; /** 停船守了几秒 */ still: number;
  /** 舱里有几条某种鱼 */ holds(sp: string): number; /** 今天放生过没有 */ freed(sp: string): boolean;
}
export interface CallPart { k: 'spot' | 'time' | 'weather' | 'bait' | 'depth' | 'still' | 'prey' | 'freed'; text: string; ok: boolean }
// 时段、天气、饵类的键跟 world/env.ts、world/ecology.ts 一字不差，译文才对得上（sim 不引 world，只好各写一份）
const SLOT: Record<TimeSlot, string> = { dawn: tr('Dawn|~time of day'), day: tr('Daytime|~time of day'), dusk: tr('Dusk|~time of day'), night: tr('Night|~time of day') };
const WX: Record<WeatherId, string> = { clear: tr('Clear|~weather'), cloudy: tr('Cloudy|~weather'), mist: tr('Fog|~weather'), rain: tr('Rain|~weather'), storm: tr('Storm|~weather'), snow: tr('Snow|~weather'), aurora: tr('Aurora|~weather'), ash: tr('Ashfall|~weather'), still: tr('Calm|~weather') };
const TAG: Record<BaitTag, string> = {
  worm: tr('Worms|~bait'), shrimp: tr('Shrimp|~bait'), fish: tr('Cut Fish'), squid: tr('Squid|~bait'), plant: tr('Greens|~bait'), shiny: tr('Shiny Things'), blood: tr('Stinky Mix'),
  glow: tr('Glowing Bait'), hot: tr('Hot Bait'), cold: tr('Cold Bait'), song: tr('Noisy Bait'), spirit: tr('Weird Bait'), live: tr('Live Bait'),
};
/** 24 小时制，跟航行时右上角的钟同一种写法 */ const clock = (h: number) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;
/** 逐条列出条件与眼下满不满足 */
export function parts(n: NamedFish, x: CallCtx): CallPart[] {
  const o: CallPart[] = [], z = REGIONS[n.region].zones.find((q) => q.id === n.spot), c = n.call, w = n.when;
  o.push({ k: 'spot', text: TT`${z?.name ?? n.spot}, ${REGIONS[n.region].name}`, ok: x.region === n.region && x.zone === n.spot });
  if (w?.hours) o.push({ k: 'time', text: TT`${clock(w.hours[0])} to ${clock(w.hours[1])}`, ok: inHours(x.hour, w.hours) }); else if (w?.slot) o.push({ k: 'time', text: list(w.slot.map((s) => SLOT[s]), 'or'), ok: w.slot.includes(x.slot) });
  if (w?.weather) o.push({ k: 'weather', text: list(w.weather.map((s) => WX[s]), 'or'), ok: w.weather.includes(x.weather) });
  if (c.bare) o.push({ k: 'bait', text: tr('A bare hook, no bait'), ok: !x.bait }); else if (c.bait) { const d = BAIT_MAP.get(c.bait); o.push({ k: 'bait', text: TT`Bait: ${d?.name ?? TAG[c.bait as BaitTag]}`, ok: !!x.bait && (x.bait === c.bait || !!BAIT_MAP.get(x.bait)?.tags.includes(c.bait as BaitTag)) }); }
  if (c.depth) o.push({ k: 'depth', text: c.depth[0] > 0 ? TT`${deep(c.depth[0])} to ${deep(c.depth[1])} deep` : TT`No deeper than ${deep(c.depth[1])}`, ok: x.depth >= c.depth[0] - 0.05 && x.depth <= c.depth[1] + 0.05 });
  if (c.still) o.push({ k: 'still', text: TT`Sit still for ${c.still}s, then cast`, ok: x.still >= c.still });
  if (c.prey) o.push({ k: 'prey', text: TT`One ${SPECIES_MAP.get(c.prey)!.name} in your livewell`, ok: x.holds(c.prey) > 0 });
  if (c.freed) o.push({ k: 'freed', text: TT`Let one ${SPECIES_MAP.get(c.freed)!.name} go today`, ok: x.freed(c.freed) });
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
