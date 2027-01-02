// 手上此刻是什么感觉：顶着、往回收着、还是空着；船在帮忙还是在泄劲；它潜了多深。只从真实拉力、真实余线、真实位置里看，给人的动作、鱼的姿势、声音和船长的话用；规则不知道有它，也不拿它教人按键。
import { clamp, smooth } from '../src/core/math';
import type { SeaState } from './api';
import { G } from './spec';
import { swellAt } from './swell';

export interface Feel { /** give 它正使劲、线上吃着力；take 它在喘或翻了肚皮，正好收；none 线空着、它朝你来、在天上 */ mode: 'none' | 'give' | 'take'; /** 0..1 有多强 */ k: number; /** 0..1 磨到「一定提得上来」的几成：累到 tame 就是 1。只涨不跌 */ won: number;
  /** 踩着油门往哪使劲：1 船头背着它，船加人一起拽（拽不动、船没挪窝也算）；-1 朝着它开过去，线上吃不住劲；0 停着、横着开，或者被它拖着走 */ way: number; /** 钩着的那条在水面下多深（米） */ deep: number }
const O: Feel = { mode: 'none', k: 0, won: 0, way: 0, deep: 0 };
export function feel(s: SeaState): Feel {
  const f = s.hooked, g = s.tug; O.mode = 'none'; O.k = O.won = O.way = O.deep = 0; if (!f || s.rope.tail !== 'fish') return O; O.won = g.gold ? 1 : clamp(f.tired / G.haul.tame);
  { const b = s.boat, w = s.rope.wraps[0], x = (w ? w.ax : f.x) - b.x, z = (w ? w.az : f.z) - b.z, l = Math.hypot(x, z) || 1, back = (Math.sin(b.yaw) * x + Math.cos(b.yaw) * z) / l; O.way = smooth(0.1, 0.4, b.gas) * (back > 0.2 ? clamp((back - 0.2) / 0.5) : -clamp(-back / 0.55)); O.deep = Math.max(0, swellAt(s.swells, f.x, f.z) - f.y); }
  if (f.mood === 'belly') { O.mode = 'take'; O.k = 1; return O; } if (f.mood !== 'hooked' || g.slack > 0.3) return O;
  if (f.deed === 'lurk') { O.mode = 'take'; O.k = 0.6 + 0.4 * g.lift; } else if (!f.surge && (f.deed === 'flee' || f.deed === 'dart')) { O.mode = 'take'; O.k = 0.8; } else if (g.heat > 0.12 && f.deed !== 'charge') { O.mode = 'give'; O.k = clamp(g.heat); } return O;
}
