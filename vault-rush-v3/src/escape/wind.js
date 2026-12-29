// 风声：这一家被搬过几次、货车改得多猛、多惹了几颗星，路上的警察就来得多凶，到手的钱也多一点。
// 连着失手，警察以为你不干了，风声往下掉；连输两次以后掉得更快。
// 纯函数，不碰画面：行动页出发前显示的、撤离时画在星星底下的、结算时加的钱，都从这里拿同一份。
import { L } from '../i18n.js';
import { WIND } from '../data/tune.js';
import { GEAR, ON_VAN } from '../data/gear.js';
import { clamp } from '../core/util.js';

/** 每一级叫什么，下标就是级数 */
export const WIND_NAME = [L('还没人留意', 'Nobody Noticed'), L('有点动静', 'People Talking'), L('传开了', 'Word Is Out'), L('全城都在说', 'Talk of the Town'), L('警察盯上了', 'Cops on Edge'), L('全城布防', 'City on Lockdown')];
/** 货车改了几成（0 没改，1 全满） */
const vanK = (gear) => ON_VAN.reduce((a, id) => a + (gear?.[id] || 0) / GEAR[id].max, 0) / ON_VAN.length;
/** 眼下连着失手几单了：看最近几单的记录，最后一格手气是 0 就是失手（老存档没有这一格，当没失手） */
export function slump(d) { const a = d.stat?.pay || []; let n = 0; while (n < a.length && a[a.length - 1 - n][5] === 0) n++; return n; }

/**
 * 去这一家，风声有多大。
 * @param d 存档　@param place 地点 id
 * @param o { stars 眼下几颗星, stars0 这家平时几颗星, wins 不看存档、直接给搬过几次 }
 * @returns { lv 第几级（0~5）, max, name 这一级叫什么, pay 多给几成钱（.06 = 多 6%）, k 折成多少热度, why:[{ id:'cool'|'wins'|'van'|'stars', text 为什么 }], tip 一句话说清楚后果 }
 */
export function windOf(d, place, { stars = 0, stars0 = stars, wins = d.places?.[place]?.wins || 0 } = {}) {
  const w = WIND.win[0] * (1 - Math.exp(-wins / WIND.win[1])), v = WIND.van * vanK(d.gear), s = WIND.star * Math.max(0, stars - stars0), n = slump(d), c = WIND.cool[Math.min(n, WIND.cool.length - 1)], lv = clamp(Math.round(w + v + s - c), wins && n < 2 ? 1 : 0, WIND.max), pay = lv * WIND.pay, why = [];
  if (wins) why.push({ id: 'wins', text: L(`这家搬过 ${wins} 次`, wins > 1 ? `Hit ${wins} times before` : 'Hit once before') });
  if (n > 1) why.unshift({ id: 'cool', text: L(`连着失手 ${n} 次，警察松懈了`, `${n} busts in a row, so they eased off`) }); else if (v > .25) why.push({ id: 'van', text: L('车改得太显眼', 'Your van stands out') });
  if (s) why.push({ id: 'stars', text: L(`多惹了 ${stars - stars0} 颗星`, `${stars - stars0} extra star${stars - stars0 > 1 ? 's' : ''}`) });
  return { lv, max: WIND.max, name: WIND_NAME[lv], pay, k: Math.max(0, w + v - c) * WIND.heat, why, tip: lv ? L(`路上警察更多，到手多 ${Math.round(pay * 100)}%`, `More cops on the road, ${Math.round(pay * 100)}% more cash`) : L('路上警察不多', 'Few cops on the road') };
}
/** 没有风声的单子：零号金库、小活 */
export const CALM = { lv: 0, max: WIND.max, name: WIND_NAME[0], pay: 0, k: 0, why: [], tip: '' };
