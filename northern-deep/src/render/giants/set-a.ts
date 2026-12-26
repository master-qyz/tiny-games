import type { GiantViewFactory } from './index';
import { fuyuView } from './fuyu';
import { rongjiView } from './rongji';
import { dengtaView } from './dengta';
import { yinglongView } from './yinglong';
export const VIEWS_A: Record<string, GiantViewFactory> = { fuyu: fuyuView, rongji: rongjiView, dengta: dengtaView, yinglong: yinglongView };
