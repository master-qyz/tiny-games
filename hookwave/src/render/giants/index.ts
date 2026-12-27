// Titan 视图入口，与 sim/giants 一一对应。
import type { GiantView, ViewDeps } from '../api';
import { VIEWS_A } from './set-a';
import { VIEWS_B } from './set-b';
import { Targets } from './targets';
export type GiantViewFactory = (d: ViewDeps) => GiantView;
export const GIANT_VIEWS: Record<string, GiantViewFactory> = { ...VIEWS_A, ...VIEWS_B };
/** 每位 Titan 都套上同一套靶环；镜头提示原样透出去 */
export function createGiantView(id: string, d: ViewDeps): GiantView | null {
  const v = GIANT_VIEWS[id]?.(d); if (!v) return null; const t = new Targets(d, id === 'atlas');
  return { get cam() { return v.cam; }, update(f, s) { v.update(f, s); t.update(f, s); }, dispose() { t.dispose(); v.dispose(); } };
}
