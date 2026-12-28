// 属性表：BODY 打底 → 37 级底子盖上去 → 第五章起送绞盘 → 口袋（applyKit）改。
// 出发那一刻算一次放进 run.stats，这一单不再变；要临时改快慢用 S.mult，别改这里。读的人只许用 BODY 里有的名字。
import { BODY } from '../data/tune.js';
import { GEAR, GEAR_IDS } from '../data/gear.js';
import { applyKit } from './kit.js';

export const STAT_IDS = Object.keys(BODY);
/** kit = 归一化过的口袋（kit.fix 的结果）；给 null = 空着口袋是什么样（车库里给玩家看底子用） */
export function stats(d, kit = null) {
  const st = { ...BODY }; for (const id of GEAR_IDS) { const eff = GEAR[id].eff, lv = d.gear[id] || 0; for (const k in eff) st[k] = eff[k][Math.min(lv, eff[k].length - 1)]; }
  st.hasWinch = d.story.ch >= 5; // 金像从博物馆起才有，绞盘跟着送，不单卖
  return kit ? applyKit(st, kit, d) || st : st;
}
