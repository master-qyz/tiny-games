import type { FightModule } from '../fight/api';
import { dengta } from './dengta';
import { fuyu } from './fuyu';
import { rongji } from './rongji';
import { yinglong } from './yinglong';
export const GIANTS_A: Record<string, () => FightModule> = { fuyu, rongji, dengta, yinglong };
