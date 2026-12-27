// 名册总表。每片海一个文件（nm-<海域>.ts），Headliner 的 (Deluxe) 版在 lords.ts。
// 每条Legends 登记成一个独立的 Species（id 即 nm_… / yx_…），搏鱼、画面、头像都照常认得它；但它不在 SPECIES 里，所以图鉴、生态、成就、委托都不会碰到它。
import type { RegionId, Species, SpeciesId } from '../../core/types';
import { REGION_ORDER } from '../../core/types';
import type { Rng } from '../../core/rng';
import { TTK, type FishInstance } from '../../sim/fight/api';
import { SPECIES_MAP } from '../species';
import type { NamedFish } from './types';
import { NM_SUNNY } from './nm-sunny'; import { NM_STACKS } from './nm-stacks'; import { NM_EMBER } from './nm-ember'; import { NM_RUSTWATER } from './nm-rustwater'; import { NM_VOLTAGE } from './nm-voltage'; import { NM_NEON } from './nm-neon'; import { NM_AURORA } from './nm-aurora'; import { NM_HUSH } from './nm-hush'; import { NM_SKYSEA } from './nm-skysea';
import { YIXIANG } from './lords';

export const NAMED: NamedFish[] = [...NM_SUNNY, ...NM_STACKS, ...NM_EMBER, ...NM_RUSTWATER, ...NM_VOLTAGE, ...NM_NEON, ...NM_AURORA, ...NM_HUSH, ...NM_SKYSEA];
/** Headliner 再来一次 */ export const AGAIN: NamedFish[] = YIXIANG;
export const NAMED_MAP: ReadonlyMap<string, NamedFish> = new Map([...NAMED, ...AGAIN].map((n) => [n.id, n]));
export const namedIn = (r: RegionId): NamedFish[] => NAMED.filter((n) => n.region === r);
export const againIn = (r: RegionId): NamedFish | undefined => AGAIN.find((n) => n.region === r);
export const isNamed = (id: SpeciesId): boolean => NAMED_MAP.has(id);
export const NAMED_REGIONS = REGION_ORDER;

/** 底子加覆写 → 自己的 Species */
export function namedSpecies(n: NamedFish): Species {
  const b = SPECIES_MAP.get(n.sp); if (!b) throw new Error(`${n.id} 的底子不存在：${n.sp}`); const o = n.over ?? {}, tier = n.tier ?? b.tier;
  const { spots: _s, pow: _p, ...rest } = b; // 出没与强度由名册自己管
  return { ...rest, id: n.id, name: n.name, epithet: n.epithet, regions: [n.region], tier, len: [n.len * 0.98, n.len * 1.02], chainOnly: true, value: 0,
    look: { ...b.look, ...o.look }, stat: { ...b.stat, ...o.stat, stam: (n.sec / TTK[tier]!) * (n.stam ?? 1) }, moves: o.moves ?? b.moves, ...(o.strings ? { strings: o.strings } : o.moves ? { strings: undefined } : {}), tactic: o.tactic ?? n.rule, ...(o.motif ? { motif: o.motif } : {}) } as Species;
}
for (const n of NAMED_MAP.values()) SPECIES_MAP.set(n.id, namedSpecies(n));

/** 造出那一条。gear 为玩家此刻的装备阶 */
export function namedFish(id: string, gear: number, rng: Rng): FishInstance {
  const n = NAMED_MAP.get(id); if (!n) throw new Error('名册上没有 ' + id); const s = SPECIES_MAP.get(id)!;
  return { uid: id, sp: id, len: n.len, mass: s.k * n.len ** 3 * 1000, tier: s.tier, pow: gear + n.d, seed: Math.floor(rng.next() * 2 ** 31), ...(n.mood ? { mood: n.mood } : {}) };
}
