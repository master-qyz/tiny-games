// 目标计数的唯一参考实现：一竿的结果对某个目标加几。纯函数，任务引擎、委托、机器人都可直接调用。
import type { EnvState, RegionId, Tech } from '../../core/types';
import type { FightResult, FishInstance } from '../../sim/fight/api';
import { SPECIES_MAP } from '../species';
import type { Goal, RodCond } from './types';
export interface RodAt { region: RegionId; zone?: string; env?: Pick<EnvState, 'time' | 'clock' | 'slot' | 'weather'> }
export const inHours = (t: number, h?: [number, number]) => !h || (h[0] <= h[1] ? t >= h[0] && t < h[1] : t >= h[0] || t < h[1]);
/** 目标总数（进度条分母） */
export function goalNeed(g: Goal): number {
  switch (g.g) {
    case 'chain': return g.times ?? 1; case 'find': return g.n ?? 1; case 'watch': return g.sec; case 'build': case 'temper': return g.lv; case 'expedition': return g.tier; case 'flag': return g.v ?? 1;
    case 'catch': case 'tech': case 'have': case 'coin': case 'level': case 'learn': case 'soul': case 'sell': case 'dex': case 'free': case 'rest': case 'pond': return g.n;
    default: return 1;
  }
}
/** 整竿的条件 */
export function rodOk(c: RodCond, r: FightResult, at: RodAt): boolean {
  if (c.zone && c.zone !== at.zone) return false;
  if (at.env) { if (c.slot && c.slot !== at.env.slot) return false; if (!inHours(at.env.clock ?? at.env.time, c.hours)) return false; if (c.weather && !c.weather.includes(at.env.weather)) return false; }
  if (c.rings !== undefined && r.links.length !== c.rings) return false;
  if (c.ringsMin !== undefined && r.links.length < c.ringsMin) return false;
  if (c.noMiss && r.misses > 0) return false;
  if (c.noSkill && Object.values(r.casts).some((v) => v > 0)) return false;
  if (c.hpMin !== undefined && r.minLineHp < c.hpMin * r.end.hpMax) return false;
  if (c.within !== undefined && r.time > c.within) return false;
  if (c.atLeast !== undefined && r.time < c.atLeast) return false;
  if (c.tech) { const t = r.techs[c.tech as Tech]; if (!t || t.perfect + t.good < (c.techN ?? 1)) return false; }
  if (c.early !== undefined && r.earlies < c.early) return false;
  if (c.songs !== undefined && r.songs < c.songs) return false;
  if (c.strings !== undefined && r.strings < c.strings) return false;
  return true;
}
type FishCond = { sp?: string; clan?: string; tierMin?: number; tierMax?: number; sizeMin?: number; mood?: string } & RodCond;
export function fishOk(c: FishCond, f: FishInstance): boolean {
  if (c.sp && c.sp !== f.sp) return false;
  if (c.clan && SPECIES_MAP.get(f.sp)?.clan !== c.clan) return false;
  if (c.tierMin !== undefined && f.tier < c.tierMin) return false; if (c.tierMax !== undefined && f.tier > c.tierMax) return false;
  if (c.sizeMin !== undefined && f.len < c.sizeMin) return false; if (c.sizeMax !== undefined && f.len > c.sizeMax) return false;
  if (c.mood && f.mood !== c.mood) return false;
  if (c.big && !f.big) return false; if (c.gold && !f.gold) return false; if (c.scar && !f.scar) return false;
  return true;
}
/** 一竿下来，目标 g 前进多少。kinds 目标请引擎另记已计过的鱼种，传入 seen 去重 */
export function countCatch(g: Goal, r: FightResult, at: RodAt, seen?: Set<string>): number {
  const landed = r.outcome === 'landed' || (r.outcome === 'released' && r.links.some((l) => l.inst.tier >= 9)); // 海主与天物不杀，放归也算起获
  if (g.g === 'catch') {
    if (!landed || (g.region && g.region !== at.region) || !rodOk(g, r, at)) return 0;
    let n = 0;
    for (const l of r.links) { if (!fishOk(g, l.inst) || (g.qualityMin !== undefined && l.quality < g.qualityMin)) continue; if (g.kinds && seen) { if (seen.has(l.inst.sp)) continue; seen.add(l.inst.sp); } n++; }
    return n;
  }
  if (g.g === 'free') {
    const how = r.outcome === 'released' ? 'released' : r.outcome === 'left' ? 'left' : null;
    if (!how || (g.how && g.how !== how) || (g.region && g.region !== at.region) || !rodOk(g, r, at)) return 0;
    const last = r.links[r.links.length - 1]; if (!last) return how === 'left' && !g.sp && !g.clan && !g.mood && !g.tierMin ? 1 : 0;
    return fishOk(g, last.inst) ? 1 : 0;
  }
  if (g.g === 'chain') {
    if (!landed || (g.zone && g.zone !== at.zone)) return 0;
    const n = r.links.length; if (g.exact ? n !== g.n : n < g.n) return 0;
    return g.end && r.links[n - 1]!.inst.sp !== g.end ? 0 : 1;
  }
  if (g.g === 'tech') { const t = r.techs[g.tech]; return !t || (g.region && g.region !== at.region) ? 0 : t.perfect + (g.perfect ? 0 : t.good); }
  if (g.g === 'giant') return landed && r.links.some((l) => l.inst.sp === g.sp) ? 1 : 0;
  return 0;
}
