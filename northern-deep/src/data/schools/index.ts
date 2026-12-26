// 八流派汇总。新增流派只需在这里登记。
import type { SchoolId } from '../../core/types';
import type { SchoolPack } from './_kit';
import { BENGSHAN } from './bengshan'; import { LIUSHUI } from './liushui'; import { JINGLEI } from './jinglei'; import { SHUANGTIAN } from './shuangtian'; import { BAILIN } from './bailin'; import { CHENGFENG } from './chengfeng'; import { TIANGONG } from './tiangong'; import { ZHIYIN } from './zhiyin';
export const SCHOOL_PACKS: Record<SchoolId, SchoolPack> = { bengshan: BENGSHAN, liushui: LIUSHUI, jinglei: JINGLEI, shuangtian: SHUANGTIAN, bailin: BAILIN, chengfeng: CHENGFENG, tiangong: TIANGONG, zhiyin: ZHIYIN };
