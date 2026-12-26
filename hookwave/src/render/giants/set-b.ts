// 天物乙组的画面：星罗、玄英、鲲、鹏。
import type { GiantViewFactory } from './index';
import { xingluoView } from './nebula';
import { xuanyingView } from './whiteout';
import { kunView } from './atlas';
import { pengView } from './crescendo';
export const VIEWS_B: Record<string, GiantViewFactory> = { nebula: xingluoView, whiteout: xuanyingView, atlas: kunView, crescendo: pengView };
