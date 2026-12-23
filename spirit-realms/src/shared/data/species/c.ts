/** C 组灵兽：天浮界 + 幽冥界 + 虚空螳。按世界拆成 c1~c4，此处汇总 */
import type { SpeciesDef } from '../../types';
import { SPECIES_C1 } from './c1';
import { SPECIES_C2 } from './c2';
import { SPECIES_C3 } from './c3';
import { SPECIES_C4 } from './c4';
import { bindSpecies } from './dsl';
export const SPECIES_C: SpeciesDef[] = [...SPECIES_C1, ...SPECIES_C2, ...SPECIES_C3, ...SPECIES_C4].map(bindSpecies);
