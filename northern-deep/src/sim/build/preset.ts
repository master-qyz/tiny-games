// 方案的合法性：谱点、行规则、栏位等级、共鸣条件。
import type { GearSlot, SchoolId } from '../../core/types';
import { pointsAt } from '../../data/ids';
import { STARTER_GEAR } from '../../data/gear';
import { BOND_NEED } from '../../data/bonds';
import type { Preset } from './api';
import { SLOT_LV } from './api';
import { NODES, registry } from './registry';

/** 节点等级花多少点：主动技 3 甲 4 乙都算 3 点 */
export const nodeCost = (v: number) => Math.min(3, Math.max(0, Math.round(v)));
export const usedPoints = (nodes: Record<string, number>) => { let n = 0; for (const k in nodes) if (NODES.has(k)) n += nodeCost(nodes[k]!); return n; };
export function schoolPoints(nodes: Record<string, number>): Partial<Record<SchoolId, number>> { const o: Partial<Record<SchoolId, number>> = {}; for (const k in nodes) { const d = NODES.get(k), n = nodeCost(nodes[k]!); if (d && n) o[d.school] = (o[d.school] ?? 0) + n; } return o; }
/** 某行以上（不含本行）已投的点数，行规则按它算 */
export const below = (nodes: Record<string, number>, school: SchoolId, row: number) => { let n = 0; for (const k in nodes) { const d = NODES.get(k); if (d && d.school === school && d.row < row) n += nodeCost(nodes[k]!); } return n; };
export const slotsAt = (level: number) => ({ actives: SLOT_LV.actives.filter((x) => level >= x).length, hearts: SLOT_LV.hearts.filter((x) => level >= x).length, ult: level >= SLOT_LV.ult ? 1 : 0, bond: level >= SLOT_LV.bond ? 1 : 0, souls: SLOT_LV.souls.filter((x) => level >= x).length, companions: SLOT_LV.companions.filter((x) => level >= x).length });
export const bondRank = (id: string | null, pts: Partial<Record<SchoolId, number>>): 0 | 1 | 2 => { const b = id ? registry.bonds.get(id) : undefined; if (!b) return 0; const m = Math.min(...([] as SchoolId[]).concat(b.school ?? []).map((s) => pts[s] ?? 0)); return m >= BOND_NEED[1] ? 2 : m >= BOND_NEED[0] ? 1 : 0; };

/** 还能不能给这个节点加一级；返回中文原因，可以则为 null */
export function learnReason(nodes: Record<string, number>, id: string, total: number): string | null {
  const d = NODES.get(id); if (!d) return '谱上没有这一手';
  if (nodeCost(nodes[id] ?? 0) >= d.max) return '已经练到头了';
  const b = below(nodes, d.school, d.row); if (b < d.need) return `上面几行再投 ${d.need - b} 点才能学`;
  return usedPoints(nodes) >= total ? '谱点不够' : null;
}
export interface Validated { preset: Preset; /** 改动了什么，空数组表示原本就合法 */ fixed: string[] }
/** 校验并自动修正：越级的节点收回，超支从最深一行退起，栏位里不成立的东西摘下来。不改动传入的对象 */
export function validatePreset(p: Preset, level: number, o: { lords?: number; /** 有没有这枚鱼魄 */ soul?: (id: string) => boolean; /** 塘里有没有这条鱼 */ companion?: (uid: string) => boolean } = {}): Validated {
  const fixed: string[] = [], nodes: Record<string, number> = {}, note = (s: string) => { if (!fixed.includes(s)) fixed.push(s); };
  for (const [k, v] of Object.entries(p.nodes ?? {})) { const d = NODES.get(k), top = d ? (d.kind === 'active' ? 4 : d.max) : 0, n = Math.min(top, Math.max(0, Math.round(Number(v) || 0))); if (!d) { note('去掉了谱上没有的节点'); continue; } if (n !== v) note('节点等级超出上限，已收回'); if (n > 0) nodes[k] = n; }
  const rows = () => { for (let again = true; again; ) { again = false; for (const k of Object.keys(nodes)) { const d = NODES.get(k)!; if (below(nodes, d.school, d.row) < d.need) { delete nodes[k]; note('有节点跳过了前置，已退回'); again = true; } } } };
  rows();
  const total = pointsAt(level, o.lords ?? 8);
  while (usedPoints(nodes) > total) { const k = Object.keys(nodes).sort((a, b) => NODES.get(b)!.row - NODES.get(a)!.row)[0]!; const v = nodeCost(nodes[k]!); if (v <= 1) delete nodes[k]; else nodes[k] = v - 1; note('谱点超支，已从最深一行退起'); rows(); }
  const cap = slotsAt(level), pts = schoolPoints(nodes), lv = (id: string | null | undefined) => (id ? (nodes[id] ?? 0) : 0), seen = new Set<string>();
  const slot = (a: (string | null)[] | undefined, n: number, ok: (id: string) => boolean, what: string) => { const r: (string | null)[] = []; for (let i = 0; i < n; i++) { const x = a?.[i] ?? null; if (x && ok(x) && !seen.has(x)) { seen.add(x); r.push(x); } else { if (x) note(`${what}里有装不上的，已摘下`); r.push(null); } } if ((a ?? []).slice(n).some(Boolean)) note(`${what}还没开到那一格`); return r; };
  const gear = { ...STARTER_GEAR }; for (const s of Object.keys(gear) as GearSlot[]) { const g = registry.gear.get(p.gear?.[s] ?? ''); if (g?.slot === s) gear[s] = g.id; else note('装备不对路，换回了起手的那件'); }
  const actives = slot(p.actives, cap.actives, (id) => lv(id) > 0 && !!registry.actives.get(id) && !registry.actives.get(id)!.ult, '技能位'), hearts = slot(p.hearts, cap.hearts, (id) => lv(id) > 0 && NODES.get(id)?.kind === 'heart', '心法位');
  let ult = p.ult ?? null, bond = p.bond ?? null; if (ult && (!cap.ult || !lv(ult) || !registry.actives.get(ult)?.ult)) { ult = null; note('绝技还用不了，已摘下'); } if (bond && (!cap.bond || !bondRank(bond, pts))) { bond = null; note('共鸣条件不足，已摘下'); }
  const souls = slot(p.souls, cap.souls, (id) => registry.souls.has(id) && (o.soul?.(id) ?? true), '魄位'), companions = slot(p.companions, cap.companions, (id) => o.companion?.(id) ?? true, '同行位');
  const bait = p.bait && registry.baits.has(p.bait) ? p.bait : undefined; if (p.bait && !bait) note('没有这种饵');
  return { preset: { name: p.name || '无名', gear, ...(bait ? { bait } : {}), actives, ult, hearts, souls, companions, bond, nodes }, fixed };
}
/** 开局方案：一根竹竿，外婆的弦，别的都还没学 */
export const defaultPreset = (): Preset => ({ name: '初学', gear: { ...STARTER_GEAR }, actives: [null, null, null, null], ult: null, hearts: [null, null], souls: [null, null, null, null, null, null], companions: [null, null, null], bond: null, nodes: {} });
