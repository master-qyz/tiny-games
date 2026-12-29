// 晾衣绳和鸽子屋：绳子拉在两家店之间，屋子在 from 那家屋顶，六只鸽子绕着飞。挂在半空，不占地。整块用世界坐标。
import { SHOP_AT, SPOTS, shopPoint } from '../../data/town.js';
import { into } from '../../art/gpt/index.js';
import { CREAM, H, INK, LY, PI, RED, WOOD, WOOD2, box, cyl, hang, hexa, sphere, taper } from '../kit.js';

const NO = { ao: 0, cast: false };
/** 绳子两头 [x, y, z]：两根，前后错开 */
export const ends = (at) => { const S = SPOTS.line[at], A = SHOP_AT[S.from], B = SHOP_AT[S.to]; return at ? [0, .45].map((o) => [[o ? B.at[0] - 2 : A.at[0] - .7, S.y + (o ? -o : .6), -7.62 + o], [B.at[0] + .9, S.y - o - .1, -7.62 + o]]) : [0, 1].map((o) => [[A.at[0] + .16, S.y - o * .2, A.at[1] + 1.1 - o * 1.1], [B.at[0] + 1.3 - o * 1.3, S.y - o * .2 + .1, B.at[1] + .16]]); };
/** 鸽子屋在哪个屋顶哪一点 [x, y, z, 朝向] */
export const coop = (at) => { const id = SPOTS.line[at].from, s = SHOP_AT[id], [x, z] = shopPoint(id, at ? .95 : -1.0, at ? -1.35 : -2.1); return [x, s.h + .12, z, s.at[2] + (at ? 0 : -.5)]; };
/** 鸽子屋（初稿）：宽 1.3 深 .9 高 1.7，原点在屋脚正中，洞朝 +Z */
export function coopGeo(c) {
  if (into(c, 'decor_coop', { node: 'coop', cast: true })) return;
  for (const a of [1, -1]) for (const b of [1, -1]) c.add(box(.08, .6, .08, 0), WOOD, 'satin', { x: a * .5, y: .3, z: b * .32, cast: false }); c.add(box(1.24, .78, .84, .02), '#7fb0a4', 'satin', { y: .98, d: LY.wood, cast: true }); for (const s of [1, -1]) c.add(box(1.44, .06, .72, .01), RED, 'satin', { y: 1.56, z: s * .28, rx: s * .62, cast: s > 0 });
  for (const s of [1, -1]) c.add(taper(.05, .4, .84, .05, .06, 0), '#7fb0a4', 'satin', { x: s * .59, y: 1.56, cast: false }); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { c.add(cyl(.1, .1, .03, 10, 0), INK, 'satin', { x: -.38 + i * .38, y: .82 + j * .34, z: .425, rx: H, ...NO }); c.add(box(.2, .025, .1, 0), CREAM, 'satin', { x: -.38 + i * .38, y: .7 + j * .34, z: .46, ...NO }); }
  c.add(cyl(.03, .03, 2.4, 5, 0), WOOD2, 'satin', { x: .9, y: 1.2, cast: true }); c.add(hexa([[.9, 1.9, -.01], [1.5, 2.0, .06], [.9, 1.9, .01], [1.5, 2.0, .08], [.9, 2.36, -.01], [1.42, 2.3, .1], [.9, 2.36, .01], [1.42, 2.3, .12]], 0), RED, 'cloth', NO); // 赶鸽子的旗子
}
/** 鸽子比屋子高多少才盘：要从洗衣店屋顶的金鱼灯、理发店的大剪刀上面过，不能穿过去 */
const FLY = [4.5, 4];
/** 一只飞着的鸽子（初稿）：头朝 +Z，翼展 .66 */
export function doveGeo(k) { if (into(k, 'decor_coop', { node: 'dove' })) { for (const s of [1, -1]) into(k, 'decor_coop', { node: s > 0 ? 'doveWingL' : 'doveWingR', x: s * .05, y: .02, rz: s * .16 }); return; } k.add(sphere(.1, 9, 6), '#e6ded2', 'satin', { sz: 1.7, sy: .85 }); k.add(sphere(.055, 7, 5), '#8d97a3', 'satin', { y: .05, z: .17 }); k.add(cyl(.018, .003, .05, 4, 0), '#e8a040', 'satin', { y: .045, z: .235, rx: H }); k.add(box(.12, .015, .16, 0), '#cfc4b2', 'satin', { z: -.21 }); for (const s of [1, -1]) k.add(hexa([[0, 0, -.09], [s * .33, .05, -.13], [0, 0, .1], [s * .33, .05, -.02], [0, .015, -.09], [s * .33, .06, -.13], [0, .015, .1], [s * .33, .06, -.02]], 0), s > 0 ? '#d8cfc0' : '#dfd6c8', 'satin', { x: s * .05, y: .03 }); }
export default {
  id: 'line', world: true, air: true, h: 1.4,
  build(c, at) {
    ends(at).forEach(([a, b], i) => { if (at) for (const [x, y, z] of [a, b]) c.add(box(.06, .06, z + 7.84, 0), INK, 'satin', { x, y: y + .02, z: (z - 7.76) / 2, ...NO }); hang(c, a, b, i ? 5 - at : 7, 3 + i * 4 + at, { hood: i ? -1 : 3, d: .24 }); for (const [p, q] of [[a, b], [b, a]]) { const d = Math.hypot(q[0] - p[0], q[2] - p[2]); c.add(cyl(.03, .03, .34, 5, 0), INK, 'satin', { x: p[0] - ((q[0] - p[0]) / d) * .1, y: p[1], z: p[2] - ((q[2] - p[2]) / d) * .1, rx: H, ry: Math.atan2(q[0] - p[0], q[2] - p[2]), ...NO }); } });
    const [x, y, z, ry] = coop(at); c.at({ x, y, z, ry }, () => coopGeo(c));
  },
  picks: (at) => { const [x, y, z] = coop(at), [a, b] = ends(at)[0]; return [[x, z, .8, y, y + 1.8], [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2, 1.6, a[1] - 1.1, a[1] + .2]]; },
  movers: (at) => { const [x, y, z] = coop(at), cx = x + 2.2, cy = y + FLY[at], cz = z + 1.2, radius = (i) => 3.3 + (i % 3) * .55, rise = .4, step = .3, flap = 2.2; return [{ key: 'dove', at: [x, y, z], n: 6,
    // 整群飞到最远、翅膀张到最大，也得包在剔除球里。
    flight: [cx, cy, cz, Math.hypot(radius(2), rise + 2 * step), 1 + flap], make: doveGeo, tick: (o, t, i) => { const a = t * .5 + i * .34 + (i % 2) * .2, r = radius(i); o.position.set(cx + Math.sin(a) * r, cy + Math.sin(t * .8 + i) * rise + (i % 3) * step, cz + Math.cos(a) * r * .7); o.rotation.set(0, a + PI / 2, .28); o.scale.set(1, 1 + Math.sin(t * 13 + i * 2) * flap, 1); } }]; },
};
