import type { RegionId, Species, SpeciesId } from '../../core/types';
import { QINGLUO } from './qingluo'; import { QIANYU } from './qianyu'; import { CHIJIAO } from './chijiao'; import { CHENZHOU } from './chenzhou'; import { LEIZE } from './leize'; import { LIULI } from './liuli'; import { SHUANGMEN } from './shuangmen'; import { BEIMING } from './beiming'; import { TIANHAI } from './tianhai';
export const SPECIES: Species[] = [...QINGLUO, ...QIANYU, ...CHIJIAO, ...CHENZHOU, ...LEIZE, ...LIULI, ...SHUANGMEN, ...BEIMING, ...TIANHAI];
export const SPECIES_MAP: Map<SpeciesId, Species> = new Map(SPECIES.map((s) => [s.id, s]));
export const speciesIn = (r: RegionId) => SPECIES.filter((s) => s.regions.includes(r));
export const sp = (id: SpeciesId): Species => { const s = SPECIES_MAP.get(id); if (!s) throw new Error('未知鱼种 ' + id); return s; };
