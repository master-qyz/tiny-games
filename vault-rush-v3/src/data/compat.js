// 过渡垫片：银行、撤离两套引擎还按公斤和旧属性名算，新数据按格算，这里垫一层。
// 两套引擎都换成按格算以后整个删掉；新写的代码不许引它。
import { LOOT as NEW } from './loot.js';
import { PRICE } from './tune.js';
export { METHODS, METHOD_ORDER, BOX_DROPS } from './loot.js';

const KG = 8; // 一格当 8 公斤：一捆钞票正好 1，旧代码里的整数都还看得懂
/** 旧样子的货表：weight 占车厢几公斤，slots 占背包几小格（没有 = 进不了背包） */
export const LOOT = Object.fromEntries(Object.entries(NEW).map(([id, t]) => [id, { ...t, weight: t.slots * KG, slots: t.bag && t.bag * KG }]));
/** 跑腿的一趟背几捆。伙计现在由口袋带，这一行只为旧的 heist/crew.js 能加载 */
export const runnerCap = (lv) => 3 + lv;

/** 进场时叫一次，给 run 补上旧引擎要读的名字。叫两次没关系：同一个 run 先进银行、再上路 */
export function dress(run) {
  let s = run.stats; if (!s.vanCap) s = run.stats = { ...s, vanCap: s.vanSlots * KG, bagCap: s.bagCap * KG, hoopBonus: PRICE.hoop, flash: 1, oil: 0, luck: 0, crew: {} }; // 闪光弹：没带别的道具键道具时，一单一颗、免费
  run.handled ||= {}; run.loadRatio ??= run.cargo.reduce((a, c) => a + LOOT[c.type].weight * (c.n || 1), 0) / s.vanCap; return run;
}
