// 第二组 Titan：Nebula、Whiteout、Atlas、Crescendo。
import type { FightModule } from '../fight/api';
import { nebula } from './nebula';
import { atlas } from './atlas';
import { crescendo } from './crescendo';
import { whiteout } from './whiteout';
export const GIANTS_B: Record<string, () => FightModule> = { nebula, whiteout, atlas, crescendo };
