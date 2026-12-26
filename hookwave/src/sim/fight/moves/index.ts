// 十六种手法各自的判定器。
import type { Tech } from '../../../core/types';
import type { Handler } from '../kit';
import { bow } from './air'; import { breath, doubt, still } from './calm'; import { pluck, unwind } from './cling'; import { hoist, pump } from './deep'; import { steer } from './helm'; import { arc, oppose } from './lateral'; import { track } from './mind'; import { rhythm, tune } from './music'; import { chase, give } from './runs';
export const HANDLERS: Record<Tech, Handler> = { oppose, give, bow, hoist, pluck, pump, unwind, still, rhythm, tune, track, chase, breath, arc, steer, doubt };
