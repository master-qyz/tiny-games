// 猫猫玩具车：一辆做成大猫的小推车，架子上坐一排铁皮小猫；地上那只发条猫背着大钥匙，永远倒着走圈。
// 老板站在左边 (-.7, .55)，小孩蹲在前面 (.35, .95)，两个人都看着 (-.15, .68) 那只发条猫（data/cast.js），车停在他们身后。
import { geoOf, into } from '../../art/gpt/index.js';
import { CREAM, GOLD, H, INK, LY, RED, TEAL, WOOD, box, cyl, deform, extrude, sphere, torus, tube } from '../kit.js';

const NO = { ao: 0, cast: false }, Z = -.42, W = 1.5, D = .82, CAT = '#ffb42e', EAR = '#ff8f7a';
/** 发条猫绕着哪一点走、圈多大 */
export const RING = { x: -.16, z: .7, r: .2 };
/** 铁皮小猫的几种颜色 */
const TIN = ['#e8472a', '#2f8a80', '#f3e4c0', '#4f7fc0', '#ff9f3a', '#8f6fb0'];

/** 坐着的铁皮小猫：高 .27，原点在脚底，脸朝 +Z */
function tinCat(c, x, y, z, col, ry = 0, s = 1) {
  c.at({ x, y, z, ry, s }, () => { c.add(cyl(.085, .055, .14, 5, 0), col, 'gloss', { y: .07, ...NO }); c.add(sphere(.078, 5, 4), col, 'gloss', { y: .19, ...NO }); for (const q of [1, -1]) { c.add(cyl(.032, .002, .06, 3, 0), col, 'gloss', { x: q * .045, y: .262, ...NO }); c.add(box(.018, .026, .012, 0), INK, 'satin', { x: q * .03, y: .195, z: .074, ...NO }); } });
}
/** 猫脸：两只圆眼、粉鼻头、一条笑、六根胡子，贴在车头正面 */
function face(c, z) {
  for (const s of [1, -1]) { c.add(cyl(.085, .085, .02, 12, 0), INK, 'gloss', { x: s * .3, y: .82, z, rx: H, ...NO }); c.add(cyl(.028, .028, .026, 7, 0), '#fff8e8', 'gloss', { x: s * .3 + .028, y: .855, z, rx: H, ...NO }); c.add(cyl(.07, .07, .012, 10, 0), EAR, 'satin', { x: s * .47, y: .68, z, rx: H, ...NO }); for (const k of [-1, 0, 1]) c.add(box(.24, .016, .012, 0), INK, 'satin', { x: s * .6, y: .74 + k * .055, z, rz: s * k * .16, ...NO }); }
  c.add(extrude([[-.055, .03], [.055, .03], [0, -.04]], .03, 0), '#e8604a', 'gloss', { y: .73, z, ...NO }); c.add(tube([[-.15, .67, 0], [-.075, .62, 0], [0, .675, 0], [.075, .62, 0], [.15, .67, 0]], .013, 8, 4), INK, 'satin', { z, ...NO });
}
/** 小车（初稿）：宽 1.9 深 1.1 高 2.3，原点在占地圆的圆心 */
export function toycarGeo(c) {
  if (into(c, 'decor_toycar', { z: -.3 })) return;
  c.add(deform(box(W, .66, D, .16), (v) => { v.x *= 1 + .06 * Math.cos(v.y * 4); }), CAT, 'gloss', { y: .72, z: Z, cast: true }); face(c, Z + D / 2 + .012); c.add(box(W - .3, .16, .05, .02), '#fff0cc', 'gloss', { y: .47, z: Z + D / 2, ...NO }); for (const x of [-.36, 0, .36]) c.add(box(.15, .05, .06, .01), '#e08a18', 'gloss', { x, y: 1.0, z: Z + D / 2 - .01, ...NO }); // 额头三道纹
  for (const a of [1, -1]) for (const b of [1, -1]) c.add(cyl(.18, .18, .1, 11, .02), RED, 'gloss', { x: a * .52, y: .18, z: Z + b * .4, rx: H, cast: b > 0 }).add(cyl(.07, .07, .115, 7, 0), CREAM, 'satin', { x: a * .52, y: .18, z: Z + b * .4, rx: H, ...NO });
  c.add(box(W - .06, .05, D - .02, .01), WOOD, 'satin', { y: 1.07, z: Z, d: LY.wood, cast: false }); c.add(box(W - .16, .045, .34, .01), WOOD, 'satin', { y: 1.5, z: Z - .18, d: LY.wood, cast: false }); for (const a of [1, -1]) for (const b of [1, -1]) c.add(box(.055, 1.0, .055, 0), RED, 'satin', { x: a * .68, y: 1.55, z: Z + b * .34, ...NO });
  c.add(deform(box(W + .3, .17, D + .3, .06), (v) => { v.y += .09 * (1 - (v.x / .9) ** 2); }), CAT, 'gloss', { y: 2.02, z: Z, cast: true }); c.add(box(W + .32, .05, D + .32, 0), '#fff0cc', 'satin', { y: 1.94, z: Z, ...NO }); // 棚
  for (const s of [1, -1]) c.at({ x: s * .54, y: 2.1, z: Z + .14, rz: -s * .16 }, () => { c.add(extrude([[-.2, 0], [.2, 0], [s * .05, .4]], .12, .02), CAT, 'gloss', { cast: true }); c.add(extrude([[-.11, .02], [.11, .02], [s * .03, .27]], .02, 0), EAR, 'satin', { z: .07, ...NO }); }); // 两只耳朵
  c.add(tube([[.72, .84, Z], [.98, .8, Z], [1.12, 1.0, Z], [1.05, 1.24, Z], [.92, 1.2, Z]], .05, 9, 6), CAT, 'gloss', { cast: true }); // 尾巴当车把
  for (let i = 0; i < 3; i++) { tinCat(c, -.42 + i * .42, 1.095, Z + .2, TIN[i], (i - 1) * -.2); tinCat(c, -.42 + i * .42, 1.525, Z - .16, TIN[i + 3], (i - 1) * -.2); }
  c.at({ x: .62, y: 1.1, z: Z + .3, rz: -.2 }, () => { c.add(cyl(.012, .012, .3, 4, 0), WOOD, 'satin', { y: .1, ...NO }); c.add(cyl(.085, .085, .06, 9, 0), RED, 'gloss', { y: .27, rx: H, ...NO }); for (const s of [1, -1]) c.add(sphere(.022, 5, 3), GOLD, 'gloss', { x: s * .13, y: .24, ...NO }); }); // 拨浪鼓
  for (const s of [1, -1]) { c.add(cyl(.012, .012, .62, 4, 0), CREAM, 'satin', { x: s * .84, y: 1.86, z: Z + .42, rz: -s * .16, ...NO }); c.add(sphere(.06, 7, 5), '#ffe0a0', [.6, 0, 2.5], { x: s * .5, y: 1.86, z: Z + .34, ...NO }); }
}
/** 风车：四片折纸，原点在轴心，朝 +Z 转 */
export function vaneGeo(k) { for (let i = 0; i < 4; i++) k.at({ rz: i * H }, () => k.add(extrude([[0, 0], [.2, .02], [.13, .15]], .012, 0), i & 1 ? '#ffd45e' : TEAL, 'satin', { ao: 0 })); k.add(sphere(.028, 6, 4), RED, 'gloss', { z: .02, ao: 0 }); }
/** 发条猫（初稿）：高 .36，原点在脚底，脸朝 +Z */
export function windupGeo(k) {
  if (into(k, 'decor_toycar', { node: 'tincat' })) return;
  k.add(deform(sphere(.13, 8, 5), (v) => { v.y = v.y * .8 + .15; v.z *= 1.18; }), RED, 'gloss'); k.add(sphere(.1, 8, 5), RED, 'gloss', { y: .28, z: .07 }); k.add(sphere(.06, 7, 4), '#fff0cc', 'gloss', { y: .25, z: .135, sz: .6, ao: 0 }); for (const s of [1, -1]) { k.add(cyl(.04, .002, .08, 4, 0), RED, 'gloss', { x: s * .058, y: .375, z: .06 }); k.add(sphere(.018, 6, 4), INK, 'gloss', { x: s * .042, y: .3, z: .163, ao: 0 }); for (const f of [1, -1]) k.add(cyl(.03, .036, .07, 6, 0), GOLD, 'satin', { x: s * .075, y: .035, z: f * .08 }); }
  k.add(tube([[0, .14, -.14], [0, .24, -.21], [0, .33, -.17]], .02, 5, 5), GOLD, 'satin', { ao: 0 });
}
/** 背上那把发条钥匙：原点在插口，把手朝 +Y */
export function keyGeo(k) { if (into(k, 'decor_toycar', { node: 'key' })) return; k.add(cyl(.016, .016, .12, 5, 0), GOLD, 'brass', { y: .06, ao: 0 }); for (const s of [1, -1]) k.add(torus(.052, .017, 4, 10), GOLD, 'brass', { x: s * .06, y: .16, ao: 0 }); }

/** 倒着走：脸朝着来的方向，走三步顿一下 */
const walk = (m, t, y) => { const k = t * .55, a = k - Math.sin(k * 6) * .1; m.position.set(RING.x + Math.sin(a) * RING.r, y + Math.abs(Math.sin(t * 9)) * .012, RING.z + Math.cos(a) * RING.r); m.rotation.set(0, a - H, Math.sin(t * 9) * .09); };
export default {
  id: 'toycar', h: 2.5, build: (c) => toycarGeo(c),
  movers: () => [
    { key: 'windup', at: [RING.x, 0, RING.z], make: windupGeo, cast: true, tick: (m, t) => walk(m, t, 0) },
    { key: 'windkey', at: [RING.x, 0, RING.z], make: keyGeo, tick: (m, t) => { const own = !!geoOf('decor_toycar'); walk(m, t, own ? .2 : .26); if (own) m.translateZ(-.19); m.rotateY(t * 5); } },
    ...(geoOf('decor_toycar') ? [] : [{ key: 'toyvane', at: [0, 0, 0], n: 2, make: vaneGeo, tick: (o, t, i) => { const s = i ? 1 : -1; o.position.set(s * .89, 2.16, Z + .45); o.rotation.set(0, 0, t * (i ? 2.6 : -1.9) + Math.sin(t * .7 + i) * .8); } }]),
  ],
  glow: () => [{ x: 0, y: 1.8, z: Z + .4, color: '#ffc070', r: 1.3, pool: 2.0 }],
};
