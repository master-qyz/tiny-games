// 手上此刻是什么感觉：顶着、往回收着、还是空着。只从真实拉力和真实余线里看，给人的动作、鱼的姿势和声音用；规则不知道有它，也不拿它教人按键。
import { clamp } from '../src/core/math';
import type { SeaState } from './api';

export interface Feel { /** give 它正使劲、线上吃着力；take 它在喘或翻了肚皮，正好收；none 线空着、它朝你来、在天上 */ mode: 'none' | 'give' | 'take'; /** 0..1 有多强 */ k: number; /** 0..1 离「提得动」还差多少：它越没劲、离得越近就越大，到 1 正好变金。喘气时收线，它一格一格往上走，不会往回掉 */ won: number }
const O: Feel = { mode: 'none', k: 0, won: 0 };
export function feel(s: SeaState): Feel {
  const f = s.hooked, g = s.tug; O.mode = 'none'; O.k = O.won = 0; if (!f || s.rope.tail !== 'fish') return O; O.won = g.gold ? 1 : clamp(f.tired / Math.max(0.2, 1 - g.zone)); if (f.mood === 'belly') { O.mode = 'take'; O.k = 1; return O; } if (f.mood !== 'hooked' || g.slack > 0.3) return O;
  if (f.deed === 'lurk') { O.mode = 'take'; O.k = 0.6 + 0.4 * g.lift; } else if (!f.surge && (f.deed === 'flee' || f.deed === 'dart')) { O.mode = 'take'; O.k = 0.8; } else if (g.heat > 0.12 && f.deed !== 'charge') { O.mode = 'give'; O.k = clamp(g.heat); } return O;
}
