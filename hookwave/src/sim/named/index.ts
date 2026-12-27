// Legends 的 id → 规矩。每片海一个文件，(Deluxe) 在 lords.ts。
import type { FightModule } from '../fight/api';
import { NAMED_MAP } from '../../data/named';
import { namedFight, type Rule } from './kit';
import { R_SUNNY } from './sunny'; import { R_STACKS } from './stacks'; import { R_EMBER } from './ember'; import { R_RUSTWATER } from './rustwater'; import { R_VOLTAGE } from './voltage'; import { R_NEON } from './neon'; import { R_AURORA } from './aurora'; import { R_HUSH } from './hush'; import { R_SKYSEA } from './skysea';
import { R_LORDS } from './lords';
export const RULES: Record<string, () => Rule> = { ...R_SUNNY, ...R_STACKS, ...R_EMBER, ...R_RUSTWATER, ...R_VOLTAGE, ...R_NEON, ...R_AURORA, ...R_HUSH, ...R_SKYSEA, ...R_LORDS };
/** 每次开打取一份新的 */
export const namedModule = (id: string): FightModule | null => { const r = RULES[id]; return r ? namedFight(id, r, { hurt: NAMED_MAP.get(id)?.hurt }) : null; };
export type { Coach, Echo, Gauge, Mark, NamedState, Rule } from './kit';
