// 棋桌：石桌一张，四只石凳，棋下到一半。两个老头对坐在 ±Z 那两只凳上（data/folk.js 的 chess 岗位）。
import { geoOf, into } from '../../art/gpt/index.js';
import { L, LY, STONE, WOOD2, box, castBox, cyl, lathe, text, tinted } from '../kit.js';

const NO = { ao: 0, cast: false };
/** 凳子离桌心多远、坐面多高：坐着的人按它摆 */
export const SEAT = { r: .72, y: .46 };
const BOARD = (g, w, h) => { g.fillStyle = '#eccb8c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6a3a22'; g.lineWidth = .008; const m = .05, a = (w - m * 2) / 8, b = (h - m * 2) / 9; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(m + i * a, m); g.lineTo(m + i * a, m + b * 4); g.moveTo(m + i * a, m + b * 5); g.lineTo(m + i * a, h - m); g.stroke(); } for (let i = 0; i < 10; i++) { g.beginPath(); g.moveTo(m, m + i * b); g.lineTo(w - m, m + i * b); g.stroke(); } text(g, L('楚河　汉界', 'RIVER'), w / 2, h / 2, w * .7, .05, '#6a3a22'); };
/** 图上的石头偏橘，换成街上这一路的石色 */
const ROCK = [(r, g, b) => r > .1 && g > r * .55 && g < r * .68 && b > r * .25, '#d3c7ae', .73, LY.stucco];
/** 定稿的棋桌：缩到初稿那么宽，桌面还是 .8 高；棋盘照旧现画，棋子压在上面 */
function gpt(c) {
  const o = { sx: .8, sy: 1.05, sz: .8, cast: false }; if (!tinted(c, 'decor_chess', { node: 'table', ...o }, ROCK)) return false; into(c, 'decor_chess', { node: 'pieces', y: .777, ...o }); c.face('chess', .66, .66, BOARD, { y: .804, rx: -Math.PI / 2 }, 0, 1.6);
  castBox(c, -.48, .48, .7, .79, -.48, .48); castBox(c, -.22, .22, 0, .7, -.22, .22); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, x = Math.sin(a) * SEAT.r, z = Math.cos(a) * SEAT.r; tinted(c, 'decor_chess', { node: 'stool', x, z, ry: i * 1.3, s: .9, sy: 1 / .9, cast: false }, ROCK); castBox(c, x - .16, x + .16, .02, .44, z - .16, z + .16); }
  return true;
}
/** 棋桌（初稿）：桌面高 .74、宽 .92，原点在桌脚正中 */
export function chessGeo(c) {
  if (geoOf('decor_chess', 'table') && gpt(c)) return;
  c.add(lathe([[.3, 0], [.24, .1], [.17, .36], [.26, .62], [.3, .66]], 14, 0), STONE, 'matte', { d: LY.stucco, cast: true }); c.add(box(.92, .09, .92, .03), '#d8ccb4', 'matte', { y: .7, d: LY.stucco, cast: true });
  c.add(box(.74, .05, .74, .01), WOOD2, 'satin', { y: .77, d: LY.wood, cast: false }); c.face('chess', .68, .68, BOARD, { y: .797, rx: -Math.PI / 2 }, 0, 1.6);
  for (let i = 0; i < 18; i++) { const x = ((i * 5) % 9) - 4, z = ((i * 7) % 10) - 4.5; c.add(cyl(.032, .032, .022, 8, 0), '#f8ecd0', 'satin', { x: x * .0725, z: z * .0645, y: .809, ...NO }); c.add(cyl(.02, .02, .003, 7, 0), i & 1 ? '#c8301c' : '#2f2430', 'satin', { x: x * .0725, z: z * .0645, y: .8215, ...NO }); }
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; c.add(lathe([[.17, 0], [.21, .12], [.2, .34], [.17, .42], [.19, .46], [0, .46]], 12, 0), i & 1 ? '#c4b69c' : STONE, 'matte', { x: Math.sin(a) * SEAT.r, z: Math.cos(a) * SEAT.r, d: LY.stucco, cast: true }); }
  c.add(cyl(.05, .045, .1, 8, 0), '#e8e0cc', 'gloss', { x: .39, y: .79, z: .39, ...NO });
}
export default { id: 'chess', h: 1.7, build: (c) => chessGeo(c) };
