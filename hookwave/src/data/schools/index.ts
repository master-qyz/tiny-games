// 八流派汇总。新增流派只需在这里登记。
import type { SchoolId } from '../../core/types';
import type { SchoolPack } from './_kit';
import { HEAVY } from './heavy'; import { FLOW } from './flow'; import { VOLT } from './volt'; import { FROST } from './frost'; import { CREW } from './crew'; import { DRIFT } from './drift'; import { RIG } from './rig'; import { REMIX } from './remix';
export const SCHOOL_PACKS: Record<SchoolId, SchoolPack> = { heavy: HEAVY, flow: FLOW, volt: VOLT, frost: FROST, crew: CREW, drift: DRIFT, rig: RIG, remix: REMIX };
