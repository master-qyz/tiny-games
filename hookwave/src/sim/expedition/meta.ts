// 远航与成长之间：开局取什么、结束记什么、天涯令能换什么。
import type { RegionId, SchoolId, SpeciesId } from '../../core/types';
import { clamp } from '../../core/math';
import { hash } from '../../core/rng';
import type { Progress } from '../progress/api';
import { t } from '../../i18n';
import { EXP_RODS, RELICS, registryHas, spName } from '../../data/boons';
import type { RunState } from './api';
import { Run } from './run';
import { TIER_MAX } from './tiers';

const live = new WeakMap<object, Run>();
/** 存档里那一趟。没有在走的返回 null；刚打开页面时会从存档续上 */
export function expeditionOf(p: Progress): Run | null {
  const raw = p.s.expedition.run as RunState | undefined; if (!raw || raw.v !== 1) { live.delete(p); return null; } const r = live.get(p); if (r && r.s === (raw as RunState)) return r;
  try { const n = restoreExpedition(raw); live.set(p, n); p.s.expedition.run = n.s; return n; } catch { delete p.s.expedition.run; return null; }
}
export const restoreExpedition = (s: RunState): Run => { const r = new Run(s); void r.hpMax; return r; };
/** 能选到第几阶：走通一阶开下一阶 */
export const tierOpen = (p: Progress) => Math.min(TIER_MAX, p.s.expedition.best + 1);
export const mySouls = (p: Progress): SpeciesId[] => Object.keys(p.s.dex).filter((id) => p.soulRank(id) > 0);
export const schoolsAllowed = (p: Progress) => Math.max(1, p.fx('expSchools') || 1);
const has = (p: Progress, id: string) => p.s.expedition.unlocks.includes(id);
export const rodsOpen = (p: Progress) => EXP_RODS.filter((r) => !r.token || has(p, 'exp:rod:' + r.id)).map((r) => r.id);
/** 开一趟。已有在走的会被顶掉，界面要先问过 */
export function startExpedition(p: Progress, o: { school: SchoolId; second?: SchoolId; tier?: number; rod?: string; seed?: number }): Run {
  const s = p.s, seed = o.seed ?? hash(`${s.seed}/exp/${s.expedition.runs}/${Math.floor(s.playtime)}`), r = Run.start({
    school: o.school, tier: Math.min(tierOpen(p), Math.max(1, o.tier ?? 1)), seed, souls: [...mySouls(p), ...SOUL_GOODS.filter((q) => has(p, 'exp:soul:' + q.sp)).map((q) => q.sp)], extra: RELICS.filter((q) => q.token && has(p, 'exp:' + q.id)).map((q) => q.id), rerolls: p.fx('expReroll'), startBoons: p.fx('expBoon'), tokenMul: 1 + p.fx('expToken'), unlocked: s.unlocked as RegionId[],
    ...(o.second && schoolsAllowed(p) > 1 ? { second: o.second } : {}), rod: rodsOpen(p).includes(o.rod ?? '') ? o.rod : 'qingzhu',
  });
  s.expedition.runs++; s.expedition.run = r.s; live.set(p, r); return r;
}
/** 结算入账，只记一次。通关才推天阶 */
export function settle(p: Progress): void {
  const r = expeditionOf(p), v = r?.s.over; if (!r || !v || r.s.paid) return; const e = p.s.expedition; r.s.paid = true; if (v.win) { e.wins++; e.best = Math.max(e.best, r.s.tier); }
  p.run({ c: 'gain', token: v.token, ...(v.win ? { pearl: 1 + Math.floor(r.s.tier / 4) } : {}), xp: Math.round(60 * (v.layer + 1) * (v.win ? 2 : 1) * clamp((r.s.tally.fights - r.s.tally.lost - +(v.why === 'snapped')) / 4, 0, 1)) /* 赢满四场才给足：解了缆就掉头，什么也没有 */, flags: { exp_runs: e.runs, exp_best: e.best } });
}
/** 收起结算页，这一趟就此归档 */
export function closeExpedition(p: Progress): void { settle(p); delete p.s.expedition.run; live.delete(p); }

// ───── 天涯令 ─────
/** 只在远航里才遇得到的魄：海主与灵一级的，别处要熬很久 */
export const SOUL_GOODS: { sp: SpeciesId; token: number }[] = [{ sp: 'trumpetfish', token: 8 }, { sp: 'pixelfish', token: 12 }, { sp: 'fairweather', token: 12 }, { sp: 'graffitisole', token: 12 }, { sp: 'gulliver', token: 16 }, { sp: 'kickdrum', token: 20 }, { sp: 'mirrorball', token: 20 }, { sp: 'icebreaker', token: 22 }].filter((q) => registryHas(q.sp));
export interface TokenGood { id: string; name: string; text: string; cost?: string; token: number; group: 'rod' | 'record' | 'sample'; owned: boolean; sp?: SpeciesId; look?: string; ch?: string }
export function tokenGoods(p: Progress): TokenGood[] {
  return [
    ...EXP_RODS.filter((r) => r.token).map((r): TokenGood => ({ id: 'exp:rod:' + r.id, name: r.name, text: r.text, token: r.token, group: 'rod', owned: has(p, 'exp:rod:' + r.id), look: r.look })),
    ...RELICS.filter((r) => r.token).map((r): TokenGood => ({ id: 'exp:' + r.id, name: r.name, text: r.gain, cost: r.cost, token: r.token!, group: 'record', owned: has(p, 'exp:' + r.id), ch: r.ch })),
    ...SOUL_GOODS.map((q): TokenGood => ({ id: 'exp:soul:' + q.sp, name: spName(q.sp), text: t('Its Sample can show up in Freestyle.'), token: q.token, group: 'sample', owned: has(p, 'exp:soul:' + q.sp) || p.soulRank(q.sp) > 0, sp: q.sp })),
  ];
}
/** 换一样。返回不能的原因 */
export function buyToken(p: Progress, id: string): string | null {
  const g = tokenGoods(p).find((x) => x.id === id); if (!g) return t("That's not on the shelf."); if (g.owned) return t('You already have it.'); if (p.s.token < g.token) return t('Not enough Stamps.'); p.run({ c: 'gain', token: -g.token }); p.s.expedition.unlocks.push(id); return null;
}
