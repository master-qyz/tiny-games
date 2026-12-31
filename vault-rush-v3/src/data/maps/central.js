// 0 总行中轴，两排立柱夹住服务台，后面一整排是推车道。
// 1 左库右取，圆门调到左翼，前台拆两截，中路对着摄像头。
// 2 盖章绕行，整条柜台横在正门后，绕右侧过闸再去一号库。
// 3 行长专线，折柜接西侧短廊，东侧从行长室穿过去更快。
import { lobby, rear, doors, opening, crack, walls } from './plan.js';

export function central(m, k) {
  const a = k === 1, b = k === 2, x = a ? 8 : b ? 10 : 6, n = a ? 3 : 2;
  let v = walls(a ? rear(m, 13) : m, [6, 10, '#######'], [x, 10, '.'.repeat(n)]);
  v = doors(v, a ? { 'B.hall': [13, 7, 2, 'grille'] } : b ? { 'C.grille': [3, 13, 1, 'door'], 'A.hall': [5, 7, 2, 'grille'] } :
    { 'D.round': [10, 13, 2, 'grille'], 'B.back': [15, 10, 2, 'grille'] });
  if (a) { v = walls(v, [2, 10, '#']); v.rooms[0].doors = v.rooms[0].doors.filter((d) => d.id !== 'back'); }
  v.cuts = opening(v, 'hall', x, 10, n);
  const desks = a ? [[6.8, 7, 2], [10.6, 7.5, 2]] : b ? [[7, 7.25, 5]] : [[8.6, 6.6, 3], [11, 7.28, 2, 1]];
  const tills = a ? [[7.65, 7], [10.8, 7.5]] : b ? [[7.5, 7.25], [10.5, 7.25]] : [[8.6, 6.6], [10.6, 6.6]];
  const p = lobby(v, 'central', { desks, tills, alarm: [tills[1][0] + (a ? .45 : -.5), tills[1][1] + .12, 0],
    extra: [...tills, [5.5, 6.4, 1], a ? [12.1, 6.35, 1] : [9, 8.65, 0], [5.95, 9.35], [a ? 8.5 : 6.6, 12.1], [k === 3 ? 11.9 : 14.2, 10.5, 0], [4.2, 10.5, 0]],
    stuff: [['atm', 5.85, 4.5], ['vending', 12.2, 4.5], ['plant', 12.5, 9.35], ['generator', a ? 16 : 2, 12.4, 2], ['bench', a ? 4.2 : 14, 12.4, 2],
      ...(a ? [['stand', 8.12, 6], ['pillar', 7.8, 8.65], ['pillar', 10.65, 9.1], ['rope', 11, 6.6]] :
        b ? [['rope', 8, 6.6], ['rope', 10, 6.6], ['security', 8, 9.3, 0]] : [['kiosk', 6.65, 7.4, 2], ['pillar', 8.8, 9.55], ['rope', 9.8, 5.93]])],
    guests: [[7.75, 5.6, 'S', 6.5, 5.55], [10.45, 5.53, 'S', 11.6, 5.7], [12, 5.3, 'N', 11.95, 5.7], [8.4, 8.1, 'W', 7.45, 8.1, 'clerk'], [12, 9.2, 'W', 12, 9.4, 'clerk']],
    loose: [['bin', 6.7, 4.35], ['bin', 11.4, 4.35], ['spill', 7.3, 5], ['spill', 10.8, 5], ['spill', 6.4, 8.2, 1], ['bag', 12, 8.5], ['spill', 8, 11.45],
      ...v.nooks.filter(([, u, z]) => z > 13 || (u < 5 || u > 13) && z < 10)] });
  p.cracks = [a ? crack(2, 10, 'A') : b ? crack(4, 13, 'C') : crack(10, 10)];
  p.cams = [[a ? 13 : 5, 11, 'S', 56, 7]]; return p;
}
