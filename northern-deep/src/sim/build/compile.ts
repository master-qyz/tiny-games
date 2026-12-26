// 方案 → Loadout。纯函数，界面与战斗共用同一份结果。
import type { SchoolId, Tier } from '../../core/types';
import { SCHOOLS } from '../../core/types';
import { BASE_STATS, foldStats } from '../fight/api';
import type { Loadout, Passive, PassiveKind, StatMods } from '../fight/api';
import type { BuildInput, GearDef } from './api';
import { registry } from './registry';
import { SCHOOL_PACKS } from '../../data/schools';
import { songsFor } from '../../data/songs';
import { STARTER_GEAR } from '../../data/gear';
import { bondRank, schoolPoints, slotsAt } from './preset';

export const SLOTS = ['rod', 'reel', 'line', 'hook'] as const;
export const GEAR_W = { rod: 0.5, reel: 0.2, line: 0.2, hook: 0.1 } as const;
export const TEMPER = 0.05;
export const effTier = (d: GearDef, forge?: Record<string, Tier>) => Math.max(d.tier, forge?.[d.id] ?? 0);
/** 器性等级：会成长的（外婆的老弦）随有效阶涨，其余恒为 1 */
export const traitLv = (d: GearDef, tier: number) => (d.trait ? (d.grow ? Math.max(1, Math.min(d.trait.max ?? 1, Math.ceil((tier / 10) * (d.trait.max ?? 1)))) : 1) : 0);
/** 装备阶 g */
export function gearScore(gear: BuildInput['preset']['gear'], plus: Record<string, number>, forge?: Record<string, Tier>): number {
  let g = 0, p = 0; for (const s of SLOTS) { const d = registry.gear.get(gear[s]) ?? registry.gear.get(STARTER_GEAR[s])!; g += GEAR_W[s] * effTier(d, forge); p += plus[d.id] ?? 0; } return g + TEMPER * (p / 4);
}
const modsOf = (d: Passive, lv: number): StatMods | undefined => (typeof d.mods === 'function' ? d.mods(lv) : d.mods);
const kindOf = (d: Passive): PassiveKind => (d.tags?.includes('heart') ? 'heart' : d.tags?.includes('alt') ? 'alt' : 'school');

export function compileLoadout(b: BuildInput): Loadout {
  const { preset: p } = b, level = b.norm?.level ?? b.level, cap = slotsAt(level), pts = schoolPoints(p.nodes), lv = (id: string | null | undefined) => (id ? (p.nodes[id] ?? 0) : 0);
  const mods: StatMods[] = [], srcs: NonNullable<Loadout['srcs']> = [], passives: Loadout['passives'] = [];
  const mod = (m: StatMods | undefined, id: string, name: string, kind: NonNullable<Loadout['srcs']>[number]['kind']) => { if (!m) return; for (const _ in m) { mods.push(m); srcs.push({ id, name, kind }); return; } };
  const put = (def: Passive, n: number, kind: PassiveKind) => { passives.push({ def, lv: n }); mod(modsOf(def, n), def.id, def.name, kind); };
  const gear = SLOTS.map((s) => registry.gear.get(p.gear[s]) ?? registry.gear.get(STARTER_GEAR[s])!);
  for (const d of gear) mod(d.mods, d.id, d.name, 'gear');

  // 流派：入门 → 被动 → 心法 → 共鸣
  for (const s of SCHOOLS) { const n = pts[s] ?? 0, k = SCHOOL_PACKS[s]; if (!n) continue; put(k.core, n >= 16 ? 3 : n >= 8 ? 2 : 1, 'school'); for (const q of k.passives) if (lv(q.id)) put(q, Math.min(q.max ?? 2, lv(q.id)), kindOf(q)); }
  const hearts = new Set<string>(); for (const h of p.hearts.slice(0, cap.hearts)) if (h && lv(h) && !hearts.has(h)) { hearts.add(h); const d = registry.passives.get(h); if (d) put(d, 1, 'heart'); }
  const br = cap.bond ? bondRank(p.bond, pts) : 0; if (br) put(registry.bonds.get(p.bond!)!, br, 'bond');
  // 器性、鱼魄、外部加成。远航归一时不带器性
  if (!b.norm || b.norm.trait) for (const d of gear) if (d.trait) put(d.trait, traitLv(d, effTier(d, b.forge)), 'trait');
  const own = new Set<string>(); for (const id of p.souls.slice(0, cap.souls)) if (id && !own.has(id)) { const r = b.soulRank(id), d = registry.souls.get(id); if (r && d) { own.add(id); put(d, r, 'soul'); } }
  for (const e of b.extra ?? []) put(e.def, e.lv, 'boon');

  const seen = new Set<string>(), actives: Loadout['actives'] = [];
  for (const id of p.actives.slice(0, cap.actives)) { const d = id ? registry.actives.get(id) : undefined; if (d && !d.ult && lv(id) && !seen.has(d.id)) { seen.add(d.id); actives.push({ def: d, lv: lv(id) }); } }
  const ud = cap.ult && lv(p.ult) ? registry.actives.get(p.ult!) : undefined, bait = p.bait ? registry.baits.get(p.bait) : undefined;
  if (bait) mod(bait.mods, bait.id, bait.name, 'bait');
  const book = (id: string) => (b.extra ?? []).reduce((n, e) => (e.def.id === id ? Math.max(n, e.lv) : n), lv(id));
  const look = (d: GearDef | undefined, x: string) => d?.look ?? x;
  return {
    gear: b.norm?.gear ?? gearScore(p.gear, b.plus, b.forge), stats: foldStats(BASE_STATS, mods.map((m) => ({ m })), b.uncapped), mods, srcs, ...(b.uncapped ? { uncapped: true } : {}),
    songs: songsFor(pts.zhiyin ?? 0, book('zy.miyin'), book('zy.yiyin')), actives, ...(ud?.ult ? { ult: { def: ud, lv: Math.min(2, lv(p.ult)) } } : {}), passives,
    schools: pts as Partial<Record<SchoolId, number>>, companions: b.companions.slice(0, cap.companions),
    // 饵的加成已并入 mods，这里只留标签，免得被重复计算
    ...(bait ? { bait: { id: bait.id, tags: bait.tags } } : {}),
    look: { rod: look(gear[0], 'bamboo'), reel: look(gear[1], 'wood'), line: look(gear[2], 'silk') },
  };
}
