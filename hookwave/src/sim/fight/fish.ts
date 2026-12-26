// 造一条具体的鱼：体长、分量、强度、脾气。
import type { RegionId, Species, SpeciesId } from '../../core/types';
import { clamp } from '../../core/math';
import type { Rng } from '../../core/rng';
import { sp as species } from '../../data/species';
import { REGION_G, type FishInstance, type Mood } from './api';

const MOODS: Mood[] = ['lie', 'jing', 'chen', 'ao', 'juan'];
export interface FishOpt { region: RegionId; len?: number; big?: boolean; gold?: boolean; mood?: Mood | null; scar?: number }
export function makeFish(sp: Species | SpeciesId, rng: Rng, o: FishOpt): FishInstance {
  const s = typeof sp === 'string' ? species(sp) : sp, [a, b] = s.len, G = REGION_G[o.region]; let t = clamp(0.42 + 0.2 * rng.gauss(), 0, 0.95); const lucky = rng.chance(0.05); // 体长前 5% 是巨物
  const big = o.big ?? (o.len !== undefined ? (o.len - a) / Math.max(1e-6, b - a) >= 0.95 : lucky); if (big) t = rng.range(0.95, 1.12); const len = o.len ?? a + (b - a) * t, gold = o.gold ?? rng.chance(1 / 60);
  const f: FishInstance = { uid: 'f' + Math.floor(rng.next() * 2 ** 40).toString(36), sp: s.id, len, mass: s.k * len ** 3 * 1000 * rng.range(0.92, 1.08), tier: s.tier, pow: s.pow ?? clamp(s.tier, G - 2, G + 1), seed: Math.floor(rng.next() * 2 ** 31) };
  if (big) f.big = true; if (gold) f.gold = true; if (o.scar) f.scar = o.scar;
  const has = rng.chance(0.5), m = rng.pick(MOODS); if (o.mood) f.mood = o.mood; else if (o.mood === undefined && has && s.tier < 9) f.mood = m; if (f.mood === 'chen') f.mass *= 1.12; return f;
}
/** 一竿起：比装备弱 2.5 阶以上，或熟到不能再熟的小鱼，咬钩完美就直接上船 */
export const oneRod = (f: FishInstance, gear: number, known: number) => !f.scar && f.tier < 9 && (gear - f.pow >= 2.5 || (known >= 15 && f.tier <= 3));
/** 胜算档：0 从容 1 相当 2 吃力 3 搏命 4 送死 */
export const oddsOf = (pow: number, gear: number): 0 | 1 | 2 | 3 | 4 => { const d = pow - gear; return d <= -0.75 ? 0 : d <= 0.5 ? 1 : d <= 1.5 ? 2 : d <= 2.5 ? 3 : 4; };
