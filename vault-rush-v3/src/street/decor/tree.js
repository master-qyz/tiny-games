// 大树圆凳：粗树干一扭身，九团圆鼓鼓的绿撑开像把云做的伞，挂着小灯泡；树下一圈八角木凳，三个人脸朝外坐（data/cast.js 的 SEATS.tree）。
import { into } from '../../art/gpt/index.js';
import { DWOOD, H, LEAF, LEAF2, LY, PI, RED, THREE, WOOD2, box, castBox, deform, hexa, lathe, makeRng, sphere, tube } from '../kit.js';

const NO = { ao: 0, cast: false };
/** 凳面离地多高、里外半径：坐着的人按它摆 */
export const SEAT = { y: .46, in: .74, out: 1.3 };
/** 九团树冠 [x, y, z, 半径, 颜色 0 深 1 中 2 亮]，原点在树冠的铰点（树干 2 米高处） */
const CROWN = [[0, 1.0, 0, 1.0, 1], [.95, .62, .3, .72, 0], [-.92, .7, .32, .74, 1], [.35, .55, .95, .7, 1], [-.4, .5, -.92, .72, 0], [.62, .72, -.72, .7, 0], [.3, 1.72, .12, .74, 2], [-.52, 1.5, .1, .68, 2], [-.42, .62, .88, .62, 2]];
const GREEN = ['#3f7d46', LEAF, LEAF2];
/** 树干、凳子（初稿）：原点在树根正中；总高 4.6，外径 1.7 以内 */
export function trunkGeo(c) {
  if (into(c, 'decor_tree')) return;
  c.add(deform(lathe([[.42, 0], [.3, .16], [.25, .6], [.23, 1.3], [.27, 1.9], [.2, 2.5]], 9, 0, { smooth: true }), (v) => { const k = v.y / 2.4; v.x += Math.sin(k * 3.2) * .14; v.z += Math.sin(k * 2.2) * .06; const a = Math.atan2(v.x, v.z), q = 1 + .1 * Math.sin(a * 4 + v.y * 1.6); v.x *= q; v.z *= q; }), '#80523a', 'matte', { d: LY.wood, cast: true });
  c.add(tube([[.12, 1.5, .02], [.5, 2.0, .16], [.72, 2.5, .24]], .1, 4, 6), '#80523a', 'matte', { cast: false }); c.add(tube([[.06, 1.7, .04], [-.38, 2.1, .12], [-.66, 2.55, .2]], .09, 4, 6), '#80523a', 'matte', { cast: false });
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + .3; c.add(tube([[Math.sin(a) * .24, .16, Math.cos(a) * .24], [Math.sin(a) * .5, .05, Math.cos(a) * .5], [Math.sin(a) * .7, -.03, Math.cos(a) * .7]], .07, 3, 5), '#74482f', 'matte', { cast: false }); } // 拱出来的树根
  c.add(lathe([[.292, 1.0], [.305, 1.02], [.3, 1.2], [.285, 1.22]], 10, 0), RED, 'cloth', { x: .13, z: .05, ...NO }); for (const [x, h, r] of [[.02, .5, .1], [.16, .34, -.12]]) c.add(box(.09, h, .014, 0), RED, 'cloth', { x: .08 + x, y: 1.08 - h / 2, z: .37, rz: r, rx: .06, ...NO }); // 系着许愿的红布条
  const m = PI / 8, R0 = SEAT.in / Math.cos(m), R1 = SEAT.out / Math.cos(m), cut = [R0, (R0 * 2 + R1) / 3 - .015, (R0 * 2 + R1) / 3 + .015, (R0 + R1 * 2) / 3 - .015, (R0 + R1 * 2) / 3 + .015, R1];
  for (let i = 0; i < 8; i++) { // 八段凳面，每段三条板；有一段是新换的，颜色浅
    const a = i * H * .5, b = a + H * .5, p = (r, q) => [Math.sin(q) * r, Math.cos(q) * r], col = i === 1 ? '#d9a868' : i & 1 ? WOOD2 : '#a56d40';
    for (let j = 0; j < 3; j++) { const [r0, r1] = [cut[j * 2], cut[j * 2 + 1]], y0 = SEAT.y - .06, y1 = SEAT.y, [A, B, C, D] = [p(r1, a + .012), p(r1, b - .012), p(r0, a + .012), p(r0, b - .012)]; c.add(hexa([[A[0], y0, A[1]], [B[0], y0, B[1]], [C[0], y0, C[1]], [D[0], y0, D[1]], [A[0], y1, A[1]], [B[0], y1, B[1]], [C[0], y1, C[1]], [D[0], y1, D[1]]], 0), col, 'satin', { d: LY.wood, ...NO }); }
    c.add(box(.09, SEAT.y - .06, .09, 0), i === 1 ? '#c8935a' : DWOOD, 'satin', { x: p(1.16, a)[0], z: p(1.16, a)[1], y: (SEAT.y - .06) / 2, ry: a, cast: false });
  }
  castBox(c, -1.2, 1.2, .36, .44, -1.2, 1.2);
}
const BULB = Array.from({ length: 11 }, (_, i) => { const r = makeRng(i + 40), [x, y, z, R] = CROWN[[1, 3, 8, 2, 6, 7, 5, 3, 0, 4, 1][i]], a = [1.2, .5, -.3, -1.1, .9, -.4, 2.2, -.2, .5, 3.4, .2][i], e = -.25 + r() * .7; return [x + Math.sin(a) * Math.cos(e) * R, y + Math.sin(e) * R * .88, z + Math.cos(a) * Math.cos(e) * R]; });
/** 树冠（初稿）：整个绕铰点晃 */
export function crownGeo(k) {
  if (into(k, 'decor_tree', { node: 'crown' })) return;
  CROWN.forEach(([x, y, z, r, g], i) => k.add(deform(new THREE.IcosahedronGeometry(r, r > .9 ? 2 : 1), (v) => { const q = 1 + .07 * Math.sin(v.x * 4 / r + i) * Math.cos(v.z * 3.4 / r + i * 2) + .05 * Math.sin(v.y * 5 / r + i); v.x *= q; v.z *= q; v.y *= q * .88; if (v.y < -r * .55) v.y = -r * .55 + (v.y + r * .55) * .3; }), GREEN[g], 'matte', { x, y, z, ao: .3 }));
  BULB.forEach(([x, y, z], i) => k.add(sphere(.065, 5, 3), i & 1 ? '#ffe2a0' : '#ffc860', [.6, 0, 2.4], { x, y, z, ao: 0 }));
}
export default {
  id: 'tree', h: 4.7, build: (c) => trunkGeo(c),
  movers: () => [{ key: 'crown', at: [.1, 2, .03], make: crownGeo, cast: true, tick: (m, t) => { const g = .6 + .4 * Math.sin(t * .23); m.rotation.set(Math.sin(t * .9) * .016 * g, 0, Math.sin(t * 1.17 + 1) * .022 * g); } }],
  glow: () => BULB.filter((_, i) => i % 3 === 0).map(([x, y, z], i) => ({ x: x + .1, y: y + 2, z: z + .03, color: '#ffc870', r: .8, pool: i ? 0 : 2.6 })),
};
