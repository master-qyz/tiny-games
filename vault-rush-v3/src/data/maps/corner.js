// 0 排队取号，长柜台分流，绕到背面才摸得到圆门。
// 1 靠边停车，左拐柜让出右车道，两库的门都开在尽头。
// 2 分家过账，两座库夹着中巷，走到底再向两边开门。
// 3 三面排队，半圈柜兜住小车，两门分设两头，砸中墙能抄近道。
// 4 隔壁有钱，左库伸到门边，大库入口藏在折柜右后方。
import { lobby, crack, rear, row, doors } from './plan.js';

function hall(m, x, z, n, arms, cart, bag, props, guests, line) {
  const tills = [[x, z], [x + n - 1, z]];
  return lobby(m, 'corner', { desks: [[x, z, n], ...arms], tills, extra: [[2.1, 4.5, 0], ...tills, cart, bag], alarm: [x + (n - 1) / 2, z + .12, 0],
    stuff: [['atm', .82, 4.5], ['vending', 9.3, 4.5], ['plant', 8.1, 4.55], ...props],
    guests: [[x, z - .55, 'S', .6, 5.4], [x + n - 1, z - .6, 'S', 9.4, 5.3], ...guests],
    loose: [['bin', 3, 4.4], ['frame', 7.35, 4.3], ['spill', 3, 5.55], ['spill', 6.4, 5.2], ['bag', 8.7, 5.6], ['mouse', .32, 5.8, 1],
      ...m.nooks.filter(([, , b]) => b > 9)],
    tiers: { clerk: { ways: [line] }, shutter: { solid: [[x - .4, z + .05, x + n + .4, z + .2]] } } });
}
// 瘦长库两端留给货架，中间横推。两扇门都在巷内时，墙上的钥匙挂在外侧。
function narrow(r, x, z, e, d) {
  const wall = x === 1 ? x - .5 : x + 2.5, q = x === 1 ? 1 : 3;
  return { ...r, r: [x, z, x + 2, e], at: [x + 1, z + .6], doors: [d],
    spots: [['w', wall, z + .15, q], ['w', wall, e - .25, q], ['w', x + (x === 1 ? 2.5 : -.5), e - .05, 4 - q],
      ['p', x + 1, z + 1.35, 0], [x === 1 && r.id === 'A' ? 'f' : 'w', x + (x === 1 ? 2.35 : -.35), z + .05, 4 - q], ['r', x + 1, e + .4, 0]],
    key: [x === 1 ? .32 : x + 2.68, z + 1.5, q], trap: { ...r.trap, a: [x - .6, z + .75], b: [x + 2.6, z + .75] } };
}
export function corner(m, k) {
  const [a, b] = m.rooms;
  if (k === 1) {
    const v = doors(rear(m, 9), { 'B.side': [1, 9, 1, 'door'], 'A.round': [8, 9, 2, 'grille'] }), p = hall(v, 2.6, 6.55, 3, [[2.19, 7.23, 1, 3]], [3.86, 8.22], [3.6, 7.8],
      [['sofa', 9.45, 6.95, 3], ['bench', .5, 6.75, 1], ['pillar', 7.7, 7.5], ['rope', 3.55, 5.85]], [[7.1, 6.4, 'E', 8.7, 6.8], [5.3, 7.4, 'N', 4.9, 7.6, 'clerk']], [[1.4, 5.36], [8.5, 5.36]]);
    p.rows = row(p, 6, '#........##'); p.cracks = [crack(5, 9, 'A')]; return p;
  }
  if (k === 2) {
    const p = hall(m, 1.9, 6.45, 2, [[7, 6.2, 2, 1], [6, 7.87, 2, 0]], [8.9, 5.98], [8.65, 7.27],
      [['pillar', 3.1, 8.3], ['stand', .75, 6.6], ['bench', 5, 13.48, 2], ['plant', 4.2, 6.65]], [[7.6, 6.4, 'W', 9.4, 6.8, 'clerk'], [5.6, 6.3, 'E', 8.1, 6]], [[1.2, 5.35], [8.5, 5.35]]);
    p.rows = [...m.rows.slice(0, 8), 'E.........#', '%%%%%.%%%%%', '%:::%.%:::%', '%:::%.%:::%', '%:::::::::%', '%:::%.%:::%', '%%%%%%%%%%%'];
    p.rooms = [narrow(a, 1, 10, 13, { id: 'left', at: [4, 12], side: 'E', n: 1, kind: 'door' }), narrow(b, 7, 10, 13, { id: 'side', at: [6, 12], side: 'W', n: 1, kind: 'grille' })];
    p.nooks = p.nooks.filter(([k, , z]) => z < 9 && k !== 'frame').concat([['bin', 7.35, 4.35], ['brief', 2, 10], ['bag', 8, 10], ['coin', 4.55, 8.1], ['bar', 5.55, 8.3], ['mouse', 9.65, 11, 3], ['bin', .45, 11]]);
    p.claims.routes = { 中巷: [5, 11.5, 1] }; p.cracks = [crack(2, 9, 'A'), { ...crack(8, 9, 'B'), id: 'b' }]; return p;
  }
  if (k === 3) {
    const v = doors(m, { 'A.round': [1, 9, 2, 'grille'], 'B.side': [9, 9, 1, 'door'] });
    const p = hall(v, 4, 6.34, 3, [[3.59, 7.02, 2, 3], [6.41, 7.02, 1, 1], [3.92, 8.44, 1, 0]], [5, 7.68], [2.6, 7.8],
      [['bench', .5, 6.55, 1], ['rope', 1.9, 6.5, 1], ['stand', 8.5, 6.3], ['plant', 9.5, 5.9]], [[2.4, 6.5, 'W', .7, 7.1], [5.65, 7.5, 'N', 5.8, 8.15, 'clerk']], [[2.4, 5.3], [7.6, 5.3]]);
    p.rows = row(p, 7, '#.......#.#'); p.cracks = [crack(7, 9, 'B')]; return p;
  }
  const v = rear(m, 9), p = hall(v, 6, 6.88, 3, [[8.41, 7.56, 1, 1]], [7.6, 8.2], [3.4, 6.25],
    [['stand', 1, 5.7], ['rope', 7, 6.14]], [[4, 5.35, 'W', 1.6, 5.5], [6.5, 7.8, 'W', 6.3, 8.3, 'clerk']], [[1.6, 5.2], [8.3, 5.2]]);
  p.rows = [...m.rows.slice(0, 7), '%%%%%.....#', '%:::......E',  '%:::%%%%%:%', '%:::%:::::%','%:::%:::::%','%:::%:::::%','%%%%%%%%%%%'];
  p.cat = { at: [10, 6], face: 'W' };
  p.rooms = [{ ...v.rooms[0], doors: [{ id: 'east', at: [9, 9], n: 1, kind: 'door', side: 'N' }] }, narrow(b, 1, 8, 12, { id: 'side', at: [4, 8], n: 1, side: 'E', kind: 'door' })];
  p.rooms[1].spots[4] = ['w', 3.5, 10.6, 3]; p.nooks = p.nooks.filter(([k, x, z]) => z < 7 || (x > 4 && k !== 'frame')).concat([['coin', 2.2, 8], ['bar', 2.6, 11], ['bin', 1.6, 10.8]]);
  p.claims.routes = { 近库: [...p.rooms[1].at, 1], 远库: [...p.rooms[0].at, 1] }; p.cracks = [crack(5, 9, 'A')]; return p;
}
