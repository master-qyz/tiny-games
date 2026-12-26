// 天物乙组：星罗、玄英、鲲、鹏。
import type { FightModule } from '../fight/api';
import { xingluo } from './xingluo';
import { kun } from './kun';
import { peng } from './peng';
import { xuanying } from './xuanying';
export const GIANTS_B: Record<string, () => FightModule> = { xingluo, xuanying, kun, peng };
