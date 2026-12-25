// 鱼魄：每种鱼一个独有被动，max=3（三阶）。
import type { SpeciesId } from '../../core/types';
import type { Passive } from '../../sim/fight/api';
import { SOULS_QINGLUO } from './qingluo'; import { SOULS_QIANYU } from './qianyu'; import { SOULS_CHIJIAO } from './chijiao'; import { SOULS_CHENZHOU } from './chenzhou'; import { SOULS_LEIZE } from './leize'; import { SOULS_LIULI } from './liuli'; import { SOULS_SHUANGMEN } from './shuangmen'; import { SOULS_BEIMING } from './beiming'; import { SOULS_TIANHAI } from './tianhai';
export const SOULS: Record<SpeciesId, Passive> = { ...SOULS_QINGLUO, ...SOULS_QIANYU, ...SOULS_CHIJIAO, ...SOULS_CHENZHOU, ...SOULS_LEIZE, ...SOULS_LIULI, ...SOULS_SHUANGMEN, ...SOULS_BEIMING, ...SOULS_TIANHAI };
