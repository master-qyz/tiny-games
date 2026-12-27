// 追逐小试玩用的储蓄银行：在正式地图上改三处——办公室北墙开一扇侧窗，窗前的家具和蹲着的人让开；镇店货有两个摆法。
import { MAPS } from '../heist/maps.js';

const BASE = MAPS[1];
/** 侧窗所在的格子（办公室北墙） */
export const WINDOW = { cx: 5, cz: 4 };
/** 能断路的两处：[左格, 右格, 行] */
export const CUTS = { front: { cx0: 8, cx1: 10, cz: 4, name: '正门' }, vault: { cx0: 8, cx1: 9, cz: 11, name: '金库圆门' } };
/** 镇店货摆哪儿：right 比正式版往左挪一格，正对圆门——原来那儿断圆门时要多绕四五米，慢的人十八秒走不完；left 和左边那堆钱袋对调 */
export const SPOTS = { right: '圆门正下', left: '金库左后' };

/** 换掉列表里 match 命中的那几条；to 为 null 就删掉。没命中说明正式地图改过了，直接报错免得悄悄失效 */
function swap(list, pairs) {
  const out = list.slice();
  for (const [kind, cx, cz, to] of pairs) {
    const i = out.findIndex((l) => l[0] === kind && l[1] === cx && l[2] === cz); if (i < 0) throw new Error(`小试玩地图：找不到 ${kind} ${cx},${cz}`);
    if (to) out[i] = to; else out.splice(i, 1);
  }
  return out;
}

export function chaseMap(spot = 'right') {
  const rows = BASE.rows.slice(), r = rows[WINDOW.cz]; rows[WINDOW.cz] = r.slice(0, WINDOW.cx) + '.' + r.slice(WINDOW.cx + 1);
  let loot = swap(BASE.loot, [['box', 5.6, 5.5, null]]);
  if (spot === 'right') loot = swap(loot, [['trophy', 9, 14.1, ['trophy', 8, 14.1]]]);
  if (spot === 'left') loot = swap(loot, [['trophy', 9, 14.1, ['coins', 9, 14.1, 0]], ['coins', 5.5, 14.2, ['trophy', 5.6, 14.1]]]);
  const props = swap(BASE.props, [
    ['stand', 7.2, 6.2, null], ['screen', 3.4, 4.72, null], ['screen', 3.4, 7.3, null],
    ['bookcase', 2.6, 4.5, ['bookcase', 2.3, 4.5, 0]], ['workdesk', 4.35, 6.9, ['workdesk', 3.9, 7.7, 0]], ['workdesk', 2.2, 7.2, ['workdesk', 1.9, 7.4, 0]], ['cooler', 4.2, 4.5, ['cooler', 3.3, 4.5, 0]],
  ]);
  const people = BASE.people.map((p) => (p.role === 'clerk' ? { ...p, hide: [1.2, 8.1] } : p.at[0] === 9.4 && p.role === 'guest' ? { ...p, hide: [13.4, 5.5] } : p));
  return { ...BASE, rows, loot, props, people, claims: { ...BASE.claims, empty: 3.2 } }; // 窗前特意留空：那里要躲守窗的保安
}
