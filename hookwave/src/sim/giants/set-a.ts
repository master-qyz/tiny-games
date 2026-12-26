import type { FightModule } from '../fight/api';
import { lighthouse } from './lighthouse';
import { mossback } from './mossback';
import { caldera } from './caldera';
import { longwave } from './longwave';
export const GIANTS_A: Record<string, () => FightModule> = { mossback, caldera, lighthouse, longwave };
