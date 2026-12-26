import type { GiantViewFactory } from './index';
import { fuyuView } from './mossback';
import { rongjiView } from './caldera';
import { dengtaView } from './lighthouse';
import { yinglongView } from './longwave';
export const VIEWS_A: Record<string, GiantViewFactory> = { mossback: fuyuView, caldera: rongjiView, lighthouse: dengtaView, longwave: yinglongView };
