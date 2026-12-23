/** 灵兽数据组 A：青岚界（a1 / a2）、熔砂界（a3 / a4）与葬剑古墟专属剑冢灵（a4） */
import type { SpeciesDef } from '../../types';
import { A1 } from './a1';
import { A2 } from './a2';
import { A3 } from './a3';
import { A4 } from './a4';
import { bindSpecies } from './dsl';

export const SPECIES_A: SpeciesDef[] = [...A1, ...A2, ...A3, ...A4].map(bindSpecies);
