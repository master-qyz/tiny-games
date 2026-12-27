import { wrapPi } from '../core/math';
import type { SailHudInfo } from './api';
/** 罗盘只放三类：主线、自己插的标记与去处、最近的鱼群。同一类只留最近的一个 */
const KIND: Record<string, string> = { zone: 'fish', birds: 'fish', shadow: 'fish', whale: 'fish', harbor: 'port', home: 'port', pin: 'pin', lord: 'big', giant: 'big', quest: 'quest', bottle: 'quest', crate: 'quest' };
export type Mark = SailHudInfo['markers'][number] & { d: number; a: number };
export function pickMarks(i: Pick<SailHudInfo, 'x' | 'z' | 'yaw' | 'markers'>): Mark[] {
  const best = new Map<string, Mark>(); let n = 0;
  for (const m of i.markers) { const dx = m.x - i.x, dz = m.z - i.z, d = Math.hypot(dx, dz), a = wrapPi(i.yaw - Math.atan2(-dx, -dz)), k = m.main ? `main${n++}` : KIND[m.kind] ?? 'quest', o = best.get(k); if (!o || d < o.d) best.set(k, { ...m, d, a }); }
  return [...best.values()].sort((a, b) => +!!a.main - +!!b.main || b.d - a.d);
}
