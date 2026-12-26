// 主动技与绝技：扣劲、冷却、充能；机关按场次数。
import { SCHOOL_ELEM } from '../../data/ids';
import type { ActiveSkill } from './api';
import type { Sim } from './sim';
import { stacksOf, drop, markAmp } from './status';

/** 未装备的技能也能被 ctx.cast 引出来：由构筑模块登记 */
export const SKILL_BOOK = new Map<string, ActiveSkill>();
const at = (S: Sim, i: number) => (i < 4 ? S.loadout.actives[i] : S.loadout.ult);
/** cds 与 loadout.actives 对齐，末位永远留给绝技（没装时 dur 为 0） */
const cdOf = (S: Sim, i: number) => S.state.cds[i < 4 ? i : S.state.cds.length - 1];
const maxOf = (d: ActiveSkill) => d.charges ?? (d.perFight ? 2 : 1);
export function skillsInit(S: Sim) {
  const mk = (d?: ActiveSkill) => { const m = d ? maxOf(d) : 1; return d && (d.perFight || m > 1) ? { t: 0, dur: d.perFight ? 0 : d.cd, charges: m, maxCharges: m } : { t: 0, dur: d?.cd ?? 0 }; };
  S.state.cds = [...S.loadout.actives.slice(0, 4).map((a) => mk(a.def)), mk(S.loadout.ult?.def)];
}
export const ready = (S: Sim, i: number): boolean => { const a = at(S, i), c = cdOf(S, i); return !!a && !!c && (c.charges !== undefined ? c.charges >= 1 : c.t <= 0) && (!!a.def.perFight || S.state.jin >= a.def.cost * S.st.cost); };
export function useSkill(S: Sim, i: number): boolean {
  const s = S.state, a = at(S, i), c = cdOf(S, i); if (!a || !c || (s.phase !== 'fight' && s.phase !== 'broken') || s.broken?.spent) return false; const d = a.def;
  if (c.charges !== undefined ? c.charges < 1 : c.t > 0) return false; const cost = d.perFight ? 0 : d.cost * S.st.cost; if (s.jin < cost) { S.emit({ k: 'nojin', slot: i < 4 ? i : 4 }); return false; }
  if (!fire(S, d, a.lv, i < 4 ? i : 4)) return false; S.gainJin(-cost); const cd = d.perFight ? 0 : d.cd / S.st.cdr; if (c.charges !== undefined) { c.charges--; if (!d.perFight && c.t <= 0) { c.t = cd; c.dur = cd; } } else { c.t = cd; c.dur = cd; } return true;
}
function fire(S: Sim, d: ActiveSkill, lv: number, slot: number): boolean {
  const n = S.ev.length, v = S.ctxs.skill(d.id), amp = markAmp(S); S.markK = amp; S.markUsed = false; let r: boolean | void; try { r = S.ctxs.run(() => d.cast(v, lv)); } finally { S.markK = 1; } if (r === false) return false;
  if (S.markUsed && stacksOf(S, 'mark')) drop(S, 'mark'); S.ev.splice(Math.min(n, S.ev.length), 0, { k: 'skill', id: d.id, slot }); S.rs.casts[d.id] = (S.rs.casts[d.id] ?? 0) + 1;
  S.fx(d.fx ?? SCHOOL_ELEM[d.school] + '.burst', d.ult ? 1.6 : 1); S.ctxs.fire1('skill', { id: d.id, school: d.school, tags: d.tags }); return true;
}
export function castFree(S: Sim, id: string) { const a = S.loadout.actives.find((x) => x.def.id === id) ?? (S.loadout.ult?.def.id === id ? S.loadout.ult : undefined), d = a?.def ?? SKILL_BOOK.get(id); if (d && (S.state.phase === 'fight' || S.state.phase === 'broken')) fire(S, d, a?.lv ?? 1, a ? Math.max(0, S.loadout.actives.indexOf(a)) : -1); }
/** 补充能；n 可为负。返回实际变化量 */
export function charge(S: Sim, slot: number | 'gadget', n: number): number { let k = 0; for (let i = 0; i < 5; i++) { const a = at(S, i), c = cdOf(S, i); if (!a || !c || c.charges === undefined || (slot === 'gadget' ? !a.def.perFight : slot !== i)) continue; const was = c.charges; c.charges = Math.max(0, Math.min(c.maxCharges! + (n > 0 && a.def.perFight ? 2 : 0), was + n)); k += c.charges - was; } return k; }
export function skillsStep(S: Sim, dt: number) { const a = S.state.cds; for (let i = 0; i < a.length; i++) { const c = a[i]!; if (c.t > 0) { c.t = Math.max(0, c.t - dt); if (c.t <= 0 && c.charges !== undefined && c.charges < c.maxCharges!) { c.charges++; if (c.charges < c.maxCharges!) c.t = c.dur; } } } }
/** 每拆中三次、每接一环、每进新斗志阶段，机关各回一次 */
export function refill(S: Sim) { for (let i = 0; i < 5; i++) { const a = at(S, i), c = cdOf(S, i); if (a?.def.perFight && c?.charges !== undefined && c.charges < c.maxCharges!) c.charges++; } }
