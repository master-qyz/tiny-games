import type { RegionId, Species, SpeciesId } from '../../core/types';
import { SUNNY } from './sunny'; import { STACKS } from './stacks'; import { EMBER } from './ember'; import { RUSTWATER } from './rustwater'; import { VOLTAGE } from './voltage'; import { NEON } from './neon'; import { AURORA } from './aurora'; import { HUSH } from './hush'; import { SKYSEA } from './skysea';
export const SPECIES: Species[] = [...SUNNY, ...STACKS, ...EMBER, ...RUSTWATER, ...VOLTAGE, ...NEON, ...AURORA, ...HUSH, ...SKYSEA];
export const SPECIES_MAP: Map<SpeciesId, Species> = new Map(SPECIES.map((s) => [s.id, s]));
export const speciesIn = (r: RegionId) => SPECIES.filter((s) => s.regions.includes(r));
export const sp = (id: SpeciesId): Species => { const s = SPECIES_MAP.get(id); if (!s) throw new Error('未知鱼种 ' + id); return s; };
