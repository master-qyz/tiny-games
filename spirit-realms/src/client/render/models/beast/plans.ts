import type { BodyPlan } from '../../../../shared/types';
import type { K } from './parts';
import { AIR } from './air';
import { SEA } from './sea';
import { LAND } from './land';
export const PLANS: Record<Exclude<BodyPlan, 'quad'>, (k: K) => void> = { ...AIR, ...SEA, ...LAND };
