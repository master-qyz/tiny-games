// 等级和技能点：每单得经验，升一级给两点。存档只存一辈子的经验 xp 和技能级数 tal，等级、剩几点都现算。纯函数，数字在 tune/eco.js 的 XP
import { TALENT_IDS } from '../data/talents.js';
import { XP } from '../data/tune/eco.js';

/** 从 lv 级升到下一级要多少经验 */
export const need = (lv) => { const n = Math.max(0, lv - 1); return Math.round(XP.need[0] + XP.need[1] * n + XP.need[2] * n * n); };
/** 经验条：{ lv 第几级, have 这一级攒了多少, need 这一级一共要多少, k 0–1, max 满级了 } */
export function bar(xp) { let lv = 1, left = Math.max(0, xp || 0); while (lv < XP.max && left >= need(lv)) left -= need(lv++); const max = lv >= XP.max, n = need(lv); return { lv, have: max ? n : left, need: n, k: max ? 1 : left / n, max }; }
export const levelOf = (xp) => bar(xp).lv;
/** 花出去几点 */
export const spent = (d) => TALENT_IDS.reduce((a, id) => a + (d.tal[id] || 0), 0);
/** 手里还有几点没用 */
export const points = (d) => Math.max(0, (levelOf(d.xp) - 1) * XP.points - spent(d));
/** 这一单得多少经验。结算叫一次：run.ok 已经定了；理发店的加成在 run.stats.xpRate 里 */
export function gain(run) {
  if (run.quit || run.empty) return 0; const p = run.plan, n = XP.job + (run.rank || 0) * XP.rank + (run.clear || 0) * XP.clear + (run.stars || 0) * XP.star + (run.tier - 1) * XP.tier + (run.night?.take && run.jobOk ? XP.bounty : 0) + (p.big && run.bigHome ? XP.big : 0);
  return Math.round(n * (run.ok ? 1 : XP.fail) * (run.stats.xpRate || 1));
}
/** 加经验 → { n 得了多少, from, to 两头的经验, lv0, lv1 从几级到几级, ups 升了几级, pts 给了几点, bar0, bar1 两头的经验条 } */
export function addXp(d, n) { const from = d.xp, bar0 = bar(from); d.xp = from + n; const bar1 = bar(d.xp), ups = bar1.lv - bar0.lv; return { n, from, to: d.xp, lv0: bar0.lv, lv1: bar1.lv, ups, pts: ups * XP.points, bar0, bar1 }; }
