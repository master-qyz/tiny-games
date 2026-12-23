/** D 组：机巧界 + 太初界 + 宝匣怪。按世界拆分为 d1~d5。 */
import type { SpeciesDef } from '../../types';
import { D1 } from './d1';
import { D2 } from './d2';
import { D3 } from './d3';
import { D4 } from './d4';
import { D5 } from './d5';
import { bindSpecies } from './dsl';
export const SPECIES_D: SpeciesDef[] = [...D1, ...D2, ...D3, ...D4, ...D5].map(bindSpecies);
