// 天物乙组的画面：星罗、玄英、鲲、鹏。
import type { GiantViewFactory } from './index';
import { xingluoView } from './xingluo';
import { xuanyingView } from './xuanying';
import { kunView } from './kun';
import { pengView } from './peng';
export const VIEWS_B: Record<string, GiantViewFactory> = { xingluo: xingluoView, xuanying: xuanyingView, kun: kunView, peng: pengView };
