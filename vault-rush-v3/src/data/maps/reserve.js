// 0 环库查岗，两翼过闸，三库各有退路，推车可以绕后。
// 1 金条收费站，长台挡住中线，西库前门封死，要冒着激光从外环进。
// 2 贵宾通道，两列竖柜引向内侧双口，中央闸靠东，东库要走边门。
// 3 雁行交班，错开的柜台和窄口把人分流，中央库从西边进、东边出。
import { lobby, doors, opening, crack, walls } from './plan.js';

export function reserve(m, k) {
  const a = k === 1, b = k === 2, l = b ? 7 : 6, r = a || b ? 14 : 15, n = a ? 3 : 2;
  let v = walls(m, [6, 9, '###########'], [l, 9, '.'.repeat(n)], [r, 9, '.'.repeat(n)]);
  v = doors(v, a ? { 'C.northC': [3, 15, 1, 'door', 'W'], 'B.hall': [17, 7, 2, 'grille'] } :
    b ? { 'E.northE': [19, 13, 1, 'door', 'E'], 'D.round': [12, 12, 2, 'grille'] } :
      { 'C.northC': [5, 12, 1, 'door'], 'D.round': [9, 12, 2, 'grille'], 'A.hall': [5, 7, 2, 'grille'] });
  if (a) { v = walls(v, [2, 9, '#']); v.rooms[0].doors = v.rooms[0].doors.filter((d) => d.id !== 'back'); }
  if (a || b) {
    const i = a ? 2 : 4, q = v.rooms[i];
    q.spots = q.spots.map((p, j) => j === 2 ? ['w', a ? 6.2 : 15.8, 12.6, 0] : p);
    q.key = [a ? 4.5 : 17.5, 12.32, 0];
  }
  if (b) { v.rooms[3].key = [10.8, 12.32, 0]; v.rooms[4].spots[0] = ['w', 18.5, 15.4, 3]; }
  const right = r, gates = [{ at: [l, 9], n }, { at: [right, 9], n }];
  v.cuts = opening(v, 'hallL', l, 9, n); v.cuts = opening(v, 'hallR', right, 9, n);
  const desks = a ? [[8.8, 7.2, 5]] : b ? [[9.5, 6.25, 2, 1], [12.5, 6.25, 2, 3]] : [[8.25, 6.3, 3], [11.8, 7.68, 3]];
  const tills = a ? [[9.1, 7.2], [12.65, 7.2]] : b ? [[9.5, 6.55, 3], [12.5, 6.55, 1]] : [[8.5, 6.3], [13.6, 7.68]];
  const p = lobby(v, 'reserve', { desks, tills, alarm: [tills[0][0] + (b ? -.1 : .44), tills[0][1] + .09, 0],
    extra: [...tills, [7.5, 5.5], [14.8, 5.4], a ? [11, 8.3] : b ? [11, 7.35] : [10.15, 8.1], [6.4, 4.5, 0], [20.4, 18.4], [9, 17.5, 0], [1.2, 14.4]],
    stuff: [['sofa', 16.4, 5.2, 3], ['plant', 5.9, 8.35], ['pillar', 15.4, 7.1], ['bench', 11, 11.38, 2],
      ...(a ? [['rope', 10.7, 6.5], ['pillar', 7.2, 7.2]] : b ? [['pillar', 6.5, 7.5], ['stand', 13.2, 8.1]] : [['pillar', 6.75, 7.45], ['rope', 12.65, 7]]),
      ...m.props.filter(([, x, z]) => z > 10 && x !== 11 || z > 18)],
    guests: [[9.15, 5.35, 'S', 6.8, 6.05], [12.6, 5.35, 'W', 13.65, 6.65], [15.4, 5.2, 'W', 16.4, 6.4], [10.75, a ? 7.8 : 6.95, 'N', 11.28, a ? 7.8 : 6.38, 'clerk']],
    loose: [['spill', 9, 5], ['spill', 13, 5], ['spill', 14.8, 8], ['bag', 7.1, 6.45], ['bin', 8.5, 4.35], ['bin', 13.5, 4.35], ...m.nooks.filter(([, x, z]) => z >= 10 || x < 5 || x >= 17)],
    tiers: { turns: { turn: [gates, gates.slice().reverse()] }, scale: { rects: gates.map(({ at: [x] }) => [x, 10, x + n, 10.8]), over: true, at: [[9.8, 10.4], [13.2, 10.4]], r: .4 } } });
  p.cracks = [a ? crack(5, 12, 'C') : b ? crack(17, 12, 'E') : crack(12, 12, 'D')];
  p.patrol = [m.patrol[0], [[8.1, 5.3], [13.9, 5.3]]];
  p.cams = [[a ? 11 : b ? 10 : 12, 10, 'S', 56, 7], [11, 18, 'S', 60, 7]]; return p;
}
