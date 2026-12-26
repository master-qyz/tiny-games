// 名册 id → 规矩。每片海一个文件，海主异相在 lords.ts。
import type { FightModule } from '../fight/api';
import { NAMED_MAP } from '../../data/named';
import { namedFight, type Rule } from './kit';
import { R_QINGLUO } from './qingluo'; import { R_QIANYU } from './qianyu'; import { R_CHIJIAO } from './chijiao'; import { R_CHENZHOU } from './chenzhou'; import { R_LEIZE } from './leize'; import { R_LIULI } from './liuli'; import { R_SHUANGMEN } from './shuangmen'; import { R_BEIMING } from './beiming'; import { R_TIANHAI } from './tianhai';
import { R_LORDS } from './lords';
export const RULES: Record<string, () => Rule> = { ...R_QINGLUO, ...R_QIANYU, ...R_CHIJIAO, ...R_CHENZHOU, ...R_LEIZE, ...R_LIULI, ...R_SHUANGMEN, ...R_BEIMING, ...R_TIANHAI, ...R_LORDS };
/** 每次开打取一份新的 */
export const namedModule = (id: string): FightModule | null => { const r = RULES[id]; return r ? namedFight(id, r, { hurt: NAMED_MAP.get(id)?.hurt }) : null; };
export type { Coach, Echo, Gauge, Mark, NamedState, Rule } from './kit';
