// 各海的招牌植株：伞形巨树、火焰树、三角梅、龟背竹、树蕨、糖果树、水母树、顺风树、金草。大轮廓先读懂，颜色一眼分得清是哪片海。
import type { Rng } from '../../../core/rng';
import { A } from './tex';
import { mix3, norm, type C3, type V3 } from './geo';
import type { Lobe, Plant } from './plants';
import * as K from './plants';

type Build = (g: Plant, R: Rng, d: 0 | 1) => void;
const TAU = Math.PI * 2, UP: V3 = [0, 1, 0];

/** 伞形巨树：一根粗干撑开七八条大枝，冠底齐平、冠顶微拱，冠幅是干高的一倍半 */
const umbra = (o: { h: number; R: number; hi: C3; lo: C3; bark: C3; rect?: K.Rect; fl?: C3 }): Build => (g, R, d) => {
  const H = o.h * 1.14, f: V3 = [R.range(-0.5, 0.5), o.h * 0.5, R.range(-0.5, 0.5)], L: Lobe[] = [{ c: [0, o.h, 0], r: [o.R * 0.42, o.h * 0.1, o.R * 0.42] }];
  K.trunk(g, K.curve([[0, -1, 0], [f[0] * 0.6, o.h * 0.24, -f[2] * 0.4], f], d ? 3 : 7), 0.075 * o.h, 0.042 * o.h, H, d ? 5 : 9, o.bark);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; if (!d) K.trunk(g, [[Math.cos(a) * 0.17 * o.h, -0.8, Math.sin(a) * 0.17 * o.h], [Math.cos(a) * 0.075 * o.h, 0.02 * o.h, Math.sin(a) * 0.075 * o.h], [0, 0.17 * o.h, 0]], 0.028 * o.h, 0.02 * o.h, H, 4, o.bark); } // 板根
  for (const [n, q, w, y] of [[5, 0.46, 0.36, 0.015], [8, 0.8, 0.27, -0.045]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + q * 3 + R.range(-0.2, 0.2), k = q * R.range(0.92, 1.08) * o.R; L.push({ c: [Math.cos(a) * k, o.h * (1 + y + R.range(-0.025, 0.02)), Math.sin(a) * k], r: [w * o.R, o.h * 0.085, w * o.R] }); }
  for (let i = 1; i < L.length; i += d ? 2 : 1) { const l = L[i]!, m: V3 = [l.c[0] * 0.42, o.h * 0.78, l.c[2] * 0.42]; K.trunk(g, K.curve([f, m, [l.c[0] * 0.92, l.c[1] - l.r[1] * 0.4, l.c[2] * 0.92]], d ? 2 : 4), 0.024 * o.h, 0.05, H, d ? 3 : 4, o.bark); }
  K.crown(g, R, L, { rect: o.rect ?? A.leafB, n: d ? 74 : 300, size: o.R * (d ? 0.42 : 0.24), hi: o.hi, lo: o.lo, H, core: 1, up: 0.85, aoLo: 0.34, flut: 0.5 });
  if (o.fl && !d) for (let i = 0; i < 46; i++) { const l = R.pick(L), a = R.range(0, TAU), q = Math.sqrt(R.next()); K.flowerAt(g, R, [l.c[0] + Math.cos(a) * q * l.r[0], l.c[1] + l.r[1] * 0.95, l.c[2] + Math.sin(a) * q * l.r[2]], UP, 0.42, o.fl, H, 0.3); }
};
/** 圆滚滚的糖果树：叶团饱满，剪影像一球冰淇淋 */
const candy = (hi: C3, lo: C3, h = 4.4, r = 3.5): Build => K.broad({ h, r, flat: 0.98, hi, lo, rect: A.small, n: 170, bark: [0.4, 0.27, 0.24], aoLo: 0.5, lobes: 7, size: 0.36 });
/** 水母树：半透明的伞盖发光，沿下缘垂着长长的触须 */
const jelly = (o: { h: number; r: number; bell: C3; rim: C3; tip: C3 }): Build => (g, R, d) => {
  const H = o.h * 1.3, f: V3 = [0.3, o.h, 0.1], sp = K.curve([[0, -0.7, 0], [-0.35, o.h * 0.4, 0.2], f], d ? 3 : 7); K.trunk(g, sp, 0.05 * o.h, 0.028 * o.h, H, d ? 4 : 7, [0.09, 0.08, 0.17]);
  const nu = d ? 8 : 16, nv = d ? 3 : 6, i0 = g.n; // 伞盖：上半球压扁，沿口内卷
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, a = (i / nu) * TAU, e = v * 1.75, sc = 1 + 0.06 * Math.cos(a * 8) * v, q = Math.sin(e) * o.r * sc, y = o.h + o.r * (0.62 * Math.cos(e) + 0.02), n = norm([Math.cos(a) * Math.sin(e), Math.cos(e) * 1.2 + 0.15, Math.sin(a) * Math.sin(e)]); g.tint(mix3(o.bell, o.rim, v * v * v), 0.03); g.w(0.6, 0.12 * v, 0.75 + 0.25 * v, 0.36 + 0.56 * v * v * v + (i % 2 && !d ? 0.14 : 0)); g.v(f[0] + Math.cos(a) * q, y, f[2] + Math.sin(a) * q, n[0], n[1], n[2], 0, 0); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = i0 + j * (nu + 1) + i, m = k + nu + 1; g.quadI(k, k + 1, m + 1, m); } g.plain(i0);
  const n = d ? 9 : 22; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + R.range(-0.1, 0.1), q = o.r * (i % 3 ? 0.93 : 0.5), L = o.h * R.range(0.42, 0.78), S = d ? 2 : 5, w = (d ? 0.5 : 0.3) * (i % 3 ? 1 : 1.7), az = a + 1.57 + R.range(-0.5, 0.5), sx = Math.cos(az), sz = Math.sin(az), k0 = g.n, wob = R.range(0.2, 0.5);
    for (let s = 0; s <= S; s++) { const v = s / S; g.tint(mix3(o.rim, o.tip, v), 0.05); for (const x of [-1, 1]) { g.w(Math.min(1, 0.5 + v * 0.5), 0.15 + v, 0.7 + 0.3 * v, 0.35 + 0.5 * v); g.v(f[0] + Math.cos(a) * (q + Math.sin(v * 4) * wob) + sx * w * x * (1 - v * 0.6), o.h - o.r * 0.05 - L * v, f[2] + Math.sin(a) * (q + Math.sin(v * 4) * wob) + sz * w * x * (1 - v * 0.6), Math.cos(a), 0.3, Math.sin(a), x < 0 ? A.willow[0] : A.willow[2], A.willow[3] + (A.willow[1] - A.willow[3]) * v); } }
    for (let s = 0; s < S; s++) { const k = k0 + s * 2; g.quadI(k, k + 2, k + 3, k + 1); } }
};
/** 顺风树：整株朝 +x 倒伏，冠像被梳过 */
const windTree: Build = (g, R, d) => { const h = 5, H = 7, sp = K.curve([[0, -0.8, 0], [0.2, h * 0.36, 0.1], [1.3, h * 0.7, -0.1], [2.9, h * 0.9, 0]], d ? 3 : 7), bk: C3 = [0.13, 0.11, 0.1]; K.trunk(g, sp, 0.27, 0.09, H, d ? 4 : 7, bk); const L: Lobe[] = []; for (let i = 0; i < 6; i++) { const t = i / 5; L.push({ c: [1.1 + t * 3.9, h * (0.86 + 0.14 * Math.sin(t * 3)) + R.range(-0.25, 0.25), R.range(-0.9, 0.9) * (1 - t * 0.6)], r: [1.5 - t * 0.5, 0.62 - t * 0.2, 1.25 - t * 0.6] }); } K.crown(g, R, L, { rect: A.leafB, n: d ? 34 : 130, size: d ? 1.7 : 1.05, hi: [0.09, 0.19, 0.075], lo: [0.025, 0.07, 0.04], H, core: 1, up: 0.4, aoLo: 0.3 }); };
/** 树蕨：细黑干顶上一把大羽叶 */
const treeFern: Build = (g, R, d) => { const h = 3.6, H = 5.5, sp = K.curve([[0, -0.6, 0], [0.2, h * 0.5, 0.1], [0.5, h, 0]], d ? 2 : 6), n = d ? 8 : 13; K.trunk(g, sp, 0.2, 0.13, H, d ? 4 : 6, [0.12, 0.075, 0.05], A.bark); for (let i = 0; i < n; i++) { const k = i / n; g.tint(mix3([0.16, 0.3, 0.035], [0.07, 0.17, 0.03], k), 0.14); K.frond(g, R, [0.5, h, 0], i * 2.4, 1.15 - k * 1.05, R.range(2.4, 3.1), 0.5, 1.5, d ? 2 : 5, A.fern, H, { half: false, fold: 0.2 }); } };
/** 龟背竹一类巨叶：一丛长柄托着桌面大的叶子 */
const bigleaf: Build = (g, R, d) => { const n = d ? 6 : 11, H = 4; for (let i = 0; i < n; i++) { const k = i / n, a = i * 2.4, L = R.range(0.9, 1.5) * (1 - k * 0.3), q: V3 = [Math.cos(a) * L * 0.75, 0.7 + (1 - k) * 1.5, Math.sin(a) * L * 0.75]; if (!d) K.trunk(g, K.curve([[0, -0.2, 0], [q[0] * 0.35, q[1] * 0.7, q[2] * 0.35], q], 3), 0.05, 0.03, H, 3, [0.1, 0.19, 0.04]); g.tint(mix3([0.15, 0.3, 0.04], [0.05, 0.16, 0.035], k + R.range(-0.2, 0.2)), 0.12); K.frond(g, R, q, a + R.range(-0.3, 0.3), 0.45 - k * 0.5, 1.7, 0.62, 1.3, d ? 2 : 4, A.banana, H, { half: true, fold: 0.18, pet: 1 }); } };

/** 写成函数：与 plants.ts 互相引用，要等它的零件都就位了再取 */
export const more = (): [id: string, kind: 'tree' | 'mid' | 'ground', variants: number, build: Build][] => [
  ['umbra', 'tree', 2, umbra({ h: 11, R: 8.6, hi: [0.17, 0.29, 0.04], lo: [0.04, 0.115, 0.03], bark: [0.3, 0.2, 0.14] })],
  ['umbraS', 'tree', 1, umbra({ h: 6.4, R: 4.7, hi: [0.25, 0.32, 0.045], lo: [0.07, 0.13, 0.025], bark: [0.28, 0.19, 0.13] })],
  ['flame', 'tree', 1, K.broad({ h: 4.4, r: 4.7, flat: 0.52, hi: [0.95, 0.15, 0.025], lo: [0.24, 0.07, 0.02], rect: A.small, n: 170, lobes: 8, size: 0.3, bark: [0.24, 0.17, 0.12], aoLo: 0.42 })],
  ['poui', 'tree', 1, K.broad({ h: 5.2, r: 4.1, flat: 0.72, hi: [1, 0.62, 0.05], lo: [0.4, 0.2, 0.03], rect: A.small, n: 170, lobes: 8, size: 0.3, bark: [0.24, 0.17, 0.12], aoLo: 0.42 })],
  ['jaca', 'tree', 1, K.broad({ h: 5.4, r: 4.6, flat: 0.7, hi: [0.62, 0.32, 0.98], lo: [0.2, 0.1, 0.42], rect: A.small, n: 170, lobes: 8, size: 0.3, bark: [0.24, 0.17, 0.12], aoLo: 0.42 })],
  ['bougain', 'mid', 1, K.bush({ r: 1.5, f: 0.85, hi: [0.95, 0.045, 0.34], lo: [0.24, 0.05, 0.09], n: 44 })], ['bougOr', 'mid', 1, K.bush({ r: 1.4, f: 0.85, hi: [1, 0.3, 0.03], lo: [0.24, 0.12, 0.03], n: 40 })],
  ['croton', 'mid', 1, K.bush({ r: 1.2, f: 0.95, hi: [0.6, 0.42, 0.03], lo: [0.24, 0.05, 0.035], rect: A.leafB, n: 36 })],
  ['treeFern', 'tree', 1, treeFern], ['bigleaf', 'mid', 1, bigleaf], ['windTree', 'tree', 1, windTree],
  ['gorse', 'mid', 1, K.bush({ r: 1.25, f: 0.75, hi: [0.85, 0.72, 0.03], lo: [0.06, 0.1, 0.025], n: 40 })],
  ['rustTree', 'tree', 1, K.broad({ h: 3.4, r: 3.1, flat: 0.62, hi: [0.72, 0.24, 0.035], lo: [0.24, 0.06, 0.02], rect: A.small, n: 120, bark: [0.2, 0.15, 0.12], aoLo: 0.42 })],
  ['candyPink', 'tree', 1, candy([1, 0.4, 0.55], [0.52, 0.13, 0.33])], ['candyLav', 'tree', 1, candy([0.62, 0.45, 1], [0.27, 0.15, 0.55], 5.2, 3.7)], ['candyMint', 'tree', 1, candy([0.36, 0.85, 0.55], [0.09, 0.36, 0.3], 3.8, 3.2)],
  ['jelly', 'tree', 1, jelly({ h: 7.6, r: 3.6, bell: [0.5, 0.07, 0.62], rim: [1, 0.03, 0.6], tip: [0.02, 0.6, 1] })], ['jellyBlue', 'tree', 1, jelly({ h: 5.4, r: 2.7, bell: [0.02, 0.36, 0.62], rim: [0.01, 0.68, 1], tip: [0.35, 0.15, 1] })],
  ['goldgrass', 'ground', 1, K.tuft({ w: 1.0, h: 1.15, n: 9, r: 0.9, hi: [0.72, 0.47, 0.09], rect: A.reed, bend: 0.4 })], ['goldtuft', 'ground', 1, K.tuft({ w: 0.95, h: 0.6, n: 8, r: 0.95, hi: [0.6, 0.42, 0.075], rect: A.grass, bend: 0.4 })],
  ['fireweed', 'ground', 1, K.tuft({ w: 0.7, h: 0.8, n: 6, r: 0.8, hi: [0.12, 0.16, 0.04], rect: A.stalk, fl: [1, 0.05, 0.42], nf: 12, fs: 0.2 })],
  ['meadow', 'ground', 1, K.tuft({ w: 0.75, h: 0.5, n: 7, r: 0.95, hi: [0.17, 0.28, 0.05], rect: A.stalk, fl: [1, 0.78, 0.12], nf: 10, fs: 0.2 })], ['meadowLav', 'ground', 1, K.tuft({ w: 0.75, h: 0.55, n: 7, r: 0.95, hi: [0.17, 0.28, 0.07], rect: A.stalk, fl: [0.6, 0.35, 1], nf: 11, fs: 0.2 })],
  ['shoreGrass', 'ground', 1, K.tuft({ w: 0.8, h: 0.62, n: 7, r: 0.7, hi: [0.32, 0.36, 0.09], rect: A.grass, bend: 0.5 })],
];
