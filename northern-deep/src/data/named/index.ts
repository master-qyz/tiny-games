// 名册总表。每片海一个文件（nm-<海域>.ts），海主异相在 lords.ts。
// 每条名鱼登记成一个独立的 Species（id 即 nm_… / yx_…），搏鱼、画面、头像都照常认得它；但它不在 SPECIES 里，所以图鉴、生态、成就、委托都不会碰到它。
import type { RegionId, Species, SpeciesId } from '../../core/types';
import { REGION_ORDER } from '../../core/types';
import type { Rng } from '../../core/rng';
import { TTK, type FishInstance } from '../../sim/fight/api';
import { SPECIES_MAP } from '../species';
import type { NamedFish } from './types';
import { NM_QINGLUO } from './nm-qingluo'; import { NM_QIANYU } from './nm-qianyu'; import { NM_CHIJIAO } from './nm-chijiao'; import { NM_CHENZHOU } from './nm-chenzhou'; import { NM_LEIZE } from './nm-leize'; import { NM_LIULI } from './nm-liuli'; import { NM_SHUANGMEN } from './nm-shuangmen'; import { NM_BEIMING } from './nm-beiming'; import { NM_TIANHAI } from './nm-tianhai';
import { YIXIANG } from './lords';

export const NAMED: NamedFish[] = [...NM_QINGLUO, ...NM_QIANYU, ...NM_CHIJIAO, ...NM_CHENZHOU, ...NM_LEIZE, ...NM_LIULI, ...NM_SHUANGMEN, ...NM_BEIMING, ...NM_TIANHAI];
/** 海主再来一次 */ export const AGAIN: NamedFish[] = YIXIANG;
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
