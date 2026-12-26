// 天物视图入口，与 sim/giants 一一对应。
import type { GiantView, ViewDeps } from '../api';
import { VIEWS_A } from './set-a';
import { VIEWS_B } from './set-b';
export type GiantViewFactory = (d: ViewDeps) => GiantView;
export const GIANT_VIEWS: Record<string, GiantViewFactory> = { ...VIEWS_A, ...VIEWS_B };
export const createGiantView = (id: string, d: ViewDeps): GiantView | null => GIANT_VIEWS[id]?.(d) ?? null;
