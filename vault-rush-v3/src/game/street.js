// 老街的规则（空壳：由老街那个包写进来）：第几档、摆得出哪些能买的、演出队列怎么排、挪摆设。不碰 three 和 DOM
import { PLAZA } from '../data/street.js';
/** 街演到第几档 1–5 */
export const tier = (d) => d.street.tier;
/** 工地牌：[{ kind:'shop'|'plaza', id, to, cost, state:'can'|'poor'|'queue'|'here' }]，没到章的不返回 */
export const offers = (d) => { void d; return []; };
/** 把演出队列整理成一次回街要演的，只读：{ snap, first, unveils, relic, kit, box, part, fake, tierUp, news, reacts } */
export const homecoming = (d, snap) => ({ snap, first: d.stat.runs === 1, unveils: [], relic: null, kit: null, box: false, part: null, fake: false, tierUp: null, news: null, reacts: [] });
/** 演完一条：从队列里删掉。item 是 show 里的那个对象 */
export const shown = (state, item) => { const s = (state.d ?? state).street, i = s.show.indexOf(item); if (i >= 0) s.show.splice(i, 1); return i >= 0; };
/** 挪摆设，不要钱，立刻生效 */
export const move = (state, id, at) => { const p = (state.d ?? state).street.plaza[id]; if (!p) return false; p.at = at > 0 && at < PLAZA[id].spots ? at | 0 : 0; return true; };
