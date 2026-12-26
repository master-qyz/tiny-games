// 开场的账：这一口来谁、什么时候不再等玩家留饵、落幕时桶里该有什么。只有数，画面与台词在 game.ts。
import type { FightResult, FishInstance } from '../sim/fight/api';
import type { PEvent, Progress } from '../sim/progress/api';
export interface Bite { sp: 'shading' | 'guitoudao'; len: number; wait: number }
/** 一条沙丁 → 又一条沙丁（留饵）→ 鬼头刀。留不成也不为难人：第二尾起收上来的、任何一尾留了却被偷走的，满两回就让鬼头刀自己来咬 */
export function createPrologue() {
  let nth = 0, passed = 0; return {
    get nth() { return nth; },
    next(): Bite { nth++; return passed >= 2 ? { sp: 'guitoudao', len: 1.15, wait: 1.2 } : { sp: 'shading', len: nth === 1 ? 0.14 : 0.19, wait: nth === 1 ? 1.4 : 1 }; },
    /** 这一尾没引来鬼头刀：收上来了，或者饵被偷了 */ over(how: 'landed' | 'stolen') { if (how === 'stolen' || nth >= 2) passed++; },
  };
}
/** 头一尾就留了饵的人，一条也没收上来过；可接下来胖橘要的就是桶里那条沙丁。没有就补一条，账目照实记，手法与完美不白送 */
export function bucket(p: Progress, r: FightResult, sardine: FishInstance, at: Parameters<Progress['addCatch']>[1]): PEvent[] {
  if (p.s.hold.some((f) => f.sp === sardine.sp)) return []; const { lost: _, ...rest } = r;
  return p.addCatch({ ...rest, outcome: 'landed', links: [{ inst: sardine, quality: 60 }], quality: 60, perfects: 0, goods: 0, misses: 1, maxCombo: 0, techs: {}, songs: 0, breaks: 1, earlies: 0, strings: 0 }, at);
}
