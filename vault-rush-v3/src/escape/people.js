// 抢钱的木偶人：几种一看就好笑的抢法，和路人（setpieces.js 的 pegPerson）同一套身材、同一份材质，衣服留白由实例色来染。
// 都面朝 +Z、约 1.75 米。reach 双手高举嘴张得老大（往前一放平就是飞扑）　hat 摘了帽子倒过来接　apron 撑开围裙兜　balcony 阳台上探出身子，拿倒撑的雨伞接
import { surfaces } from '../art/characterSurface.js';
import { stillHead } from '../art/neighbours.js';
import * as THREE from 'three';
import { box, cyl, taper, sphere, tube, lathe } from '../art/kit.js';
import { build, pegMat, streetFigure } from './setpieces.js';

const S = 'satin', W = '#ffffff', SHOE = '#4a2c22', BILL = ['#8fd08a', '#d9efc4', '#5fae6e'];
const limb = (k, p, r, c, n = 3) => k.add(tube(p, r, n, 5), c, S);
/** 一小把露出来的钞票 */
const wad = (k, n, w, y, z, o = 0) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + o; k.add(box(0.26, 0.02, 0.13, 0), BILL[i % 3], 'cloth', { x: Math.cos(a) * w * (0.35 + (i % 3) * 0.3), y: y + (i % 4) * 0.05, z: z + Math.sin(a) * w * 0.7, ry: a, rx: 0.5 * Math.sin(i * 3), rz: 0.7 * Math.cos(i * 5) }); } };
/** 腿：迈开跑的姿势 */
const legs = (k, c, bare) => { for (const s of [-1, 1]) { const z = s * 0.2; limb(k, bare ? [[s * 0.08, 0.62, 0], [s * 0.11, 0.34, z * 0.9], [s * 0.1, 0.08, z]] : [[s * 0.1, 0.8, 0], [s * 0.13, 0.44, z + 0.06], [s * 0.11, 0.08, z]], bare ? 0.052 : 0.085, c); k.add(box(0.15, 0.1, 0.28, 0.03), SHOE, S, { x: s * 0.11, y: 0.05, z: z + 0.05 }); } };
const arms = (k, P, skin, r = 0.062) => { for (const p of P) { limb(k, p, r, W); const e = p.at(-1); k.add(sphere(0.085, 6, 4), skin, S, { x: e[0], y: e[1], z: e[2] }); } };
/** 头：眼睛瞪圆、嘴张得能塞下拳头。hair 顶上的东西由 top 加 */
const head = (k, skin, hair, top, back, name, hat) => k.at({ y: 1.55, rx: back }, () => {
  if (stillHead(k, name, 'road', hat, skin, hair, true)) return;
  k.add(sphere(0.2, 10, 7), skin, S, { sy: 1.05 }); if (hair) k.add(sphere(0.213, 10, 6), hair, S, { y: 0.035, z: -0.05 });
  for (const s of [-1, 1]) { k.add(sphere(0.052, 6, 4), '#fffaf0', S, { x: s * 0.078, y: 0.045, z: 0.172 }); k.add(sphere(0.026, 5, 3), '#2a1d1a', S, { x: s * 0.075, y: 0.05, z: 0.215 }); }
  k.add(sphere(0.075, 8, 5), '#7a2420', S, { y: -0.085, z: 0.155, sy: 1.15, sz: 0.55 }); k.add(box(0.07, 0.025, 0.02, 0), '#fffaf0', S, { y: -0.045, z: 0.195 }); top?.();
});
const shirt = (k, low = 0.92) => { k.add(taper(0.36, 0.62, 0.25, 0.46, 0.28, 0.08), W, 'cloth', { y: 1.07 }); k.add(box(0.34, 0.26, 0.28, 0.03), W, 'cloth', { y: low }); };
const skirt = (k) => { k.add(cyl(0.36, 0.17, 0.56, 9, 0), W, 'cloth', { y: 0.78 }); k.add(taper(0.34, 0.42, 0.24, 0.4, 0.24, 0.07), W, 'cloth', { y: 1.17 }); };
/** 倒过来的伞 / 帽子：碗口朝上 */
const bowl = (k, r, h, c, o, n = 12) => k.add(lathe([[0, 0], [r * 0.55, h * 0.12], [r * 0.88, h * 0.5], [r, h], [r * 0.93, h], [r * 0.8, h * 0.52], [r * 0.5, h * 0.2], [0, h * 0.1]], n, 0), c, surfaces.linen, o);

export const reacher = (look = 0) => streetFigure((k) => {
  const SK = look ? '#f6cda6' : '#c08a5e';
  if (look) { legs(k, '#f0cfae', true); skirt(k); k.add(cyl(0.18, 0.18, 0.06, 9, 0), '#7a2e28', S, { y: 1.02 }); } else { legs(k, '#2f6c78'); shirt(k); for (const s of [-1, 1]) k.add(box(0.06, 0.36, 0.31, 0), '#2f6c78', 'cloth', { x: s * 0.12, y: 1.2 }); }
  arms(k, [-1, 1].map((s) => [[s * 0.21, 1.33, 0], [s * 0.36, 1.62, 0.1], [s * 0.3, 1.95, 0.24]]), SK); if (look) wad(k, 3, 0.1, 2.0, 0.26); 
  head(k, SK, look ? '#8a4326' : '#2c211e', () => { if (look) { k.add(sphere(0.11, 7, 5), '#8a4326', S, { y: 0.24, z: -0.08 }); for (const s of [-1, 1]) k.add(sphere(0.07, 6, 4), '#ffc23d', S, { x: s * 0.2, y: -0.02 }); } else { k.add(sphere(0.215, 10, 5), '#c8412a', 'cloth', { y: 0.085, sy: 0.75 }); k.add(box(0.26, 0.03, 0.18, 0.01), '#a83222', 'cloth', { y: 0.12, z: 0.2, rx: -0.5 }); } }, -0.3, look ? 'sales' : 'milk');
});

/** 秃头先生：帽子摘下来倒捧着，里头已经有几张 */
export const hatman = () => streetFigure((k) => {
  legs(k, '#54606c'); shirt(k, 0.88); k.add(box(0.1, 0.46, 0.02, 0), '#c8412a', 'cloth', { y: 1.13, z: 0.146 });
  arms(k, [-1, 1].map((s) => [[s * 0.21, 1.31, 0], [s * 0.4, 1.2, 0.26], [s * 0.27, 1.42, 0.52]]), '#eebb92');
  bowl(k, 0.26, 0.24, '#5c4636', { y: 1.32, z: 0.56 }); k.add(cyl(0.4, 0.4, 0.03, 12, 0), '#5c4636', 'cloth', { y: 1.55, z: 0.56 }); k.add(cyl(0.262, 0.25, 0.05, 10, 0), '#ffc23d', 'cloth', { y: 1.49, z: 0.56 }); k.add(cyl(0.24, 0.24, 0.012, 10, 0), '#2a1d18', 'cloth', { y: 1.572, z: 0.56 }); wad(k, 7, 0.2, 1.58, 0.56);
  head(k, '#eebb92', null, () => { k.add(box(0.2, 0.05, 0.03, 0.01), '#4a3026', S, { y: -0.015, z: 0.2 }); for (const s of [-1, 1]) k.add(sphere(0.07, 6, 4), '#4a3026', S, { x: s * 0.18, y: 0.02, z: -0.07 }); }, -0.25, 'uncle');
});

/** 面馆老板：围裙撑成一张吊床 */
export const cook = () => streetFigure((k) => {
  legs(k, '#4c5a66'); shirt(k); arms(k, [-1, 1].map((s) => [[s * 0.21, 1.3, 0], [s * 0.46, 1.08, 0.2], [s * 0.5, 1.04, 0.62]]), '#f0c49a');
  k.add(box(0.4, 0.42, 0.03, 0.01), '#fff6e2', 'cloth', { y: 1.12, z: 0.16 }); for (const [y, z, rx, l] of [[0.84, 0.27, 0.9, 0.3], [0.86, 0.52, 1.75, 0.3]]) k.add(box(0.98, l, 0.03, 0.01), '#fff6e2', 'cloth', { y, z, rx }); k.add(box(1.0, 0.07, 0.03, 0), '#ef4a2a', 'cloth', { y: 0.93, z: 0.66 }); wad(k, 10, 0.34, 0.9, 0.42);
  head(k, '#f0c49a', '#3a2a22', () => { k.add(cyl(0.17, 0.19, 0.16, 10, 0), '#fffaf0', 'cloth', { y: 0.2 }); k.add(sphere(0.23, 9, 6), '#fffaf0', 'cloth', { y: 0.34, sy: 0.6 }); for (const s of [-1, 1]) k.add(box(0.1, 0.035, 0.03, 0.01), '#3a2a22', S, { x: s * 0.06, y: -0.02, z: 0.2, rz: s * -0.35 }); }, -0.22, 'uncle', 'chef');
});

/** 弹出来的小阳台：老太太举着倒撑的伞。原点在墙上、楼板底面，朝 +Z 伸出 1.1 米 */
export const balcony = () => streetFigure((k) => {
  k.add(box(1.9, 0.14, 1.15, 0.03), '#e9d3a8', 'matte', { y: 0.07, z: 0.56 }); for (const s of [-1, 1]) k.add(box(0.1, 0.4, 0.5, 0.02), '#c9ad7c', 'matte', { x: s * 0.7, y: -0.18, z: 0.28, rx: 0.5 });
  k.add(box(1.9, 0.08, 0.08, 0.02), '#2f7a70', S, { y: 0.92, z: 1.08 }); for (const s of [-1, 1]) k.add(box(0.08, 0.08, 1.1, 0.02), '#2f7a70', S, { x: s * 0.91, y: 0.92, z: 0.55 }); for (let i = 0; i < 8; i++) k.add(box(0.05, 0.8, 0.05, 0), '#2f7a70', S, { x: -0.84 + i * 0.24, y: 0.52, z: 1.08 });
  k.at({ y: 0.12, z: 0.5, rx: 0.32 }, () => {
    k.add(cyl(0.34, 0.2, 0.7, 9, 0), W, 'cloth', { y: 0.7 }); k.add(taper(0.36, 0.44, 0.25, 0.42, 0.25, 0.07), W, 'cloth', { y: 1.17 }); arms(k, [[[-0.21, 1.33, 0], [-0.4, 1.3, 0.3], [-0.12, 1.42, 0.6]], [[0.21, 1.33, 0], [0.4, 1.34, 0.26], [0.1, 1.24, 0.6]]], '#f6cda6');
    head(k, '#f6cda6', '#d8d2c8', () => { k.add(sphere(0.12, 7, 5), '#d8d2c8', S, { y: 0.24, z: -0.06 }); for (const s of [-1, 1]) k.add(cyl(0.075, 0.075, 0.02, 9, 0), '#c8412a', S, { x: s * 0.08, y: 0.045, z: 0.2, rx: Math.PI / 2 }); }, -0.1, 'granny');
  });
  k.at({ y: 1.42, z: 1.3, rx: 0.25 }, () => { k.add(tube([[0, -0.42, 0], [0, 0.05, 0], [0, 0.5, 0]], 0.025, 2, 5), '#4a2c22', 'wood'); bowl(k, 0.72, 0.42, '#ee5f3c', {}, 10); wad(k, 10, 0.42, 0.22, 0); });
}, false);

/** 从车窗伸出来的一条胳膊，举着倒过来的帽子。原点在窗沿，往 +X 伸，袖子和帽子留白 */
export const reachArm = () => build((k) => {
  limb(k, [[-0.1, 0, 0], [0.34, 0.1, 0.05], [0.62, 0.42, 0.02]], 0.075, W); k.add(cyl(0.085, 0.085, 0.06, 7, 0), '#fffaf0', S, { x: 0.58, y: 0.37, z: 0.02, rz: -0.7 }); k.add(sphere(0.095, 6, 4), '#eebb92', S, { x: 0.66, y: 0.48, z: 0.02 });
  bowl(k, 0.21, 0.17, W, { x: 0.72, y: 0.5, z: 0.02 }, 9); k.at({ x: 0.72 }, () => wad(k, 5, 0.16, 0.64, 0.02));
}, { material: pegMat, cast: false });
/** 雨刷：一根杆子加一条胶皮，原点在轴上，往 +Y 立着 */
export const wiper = () => build((k) => { k.add(box(0.035, 0.5, 0.03, 0), '#1b1a1f', S, { y: 0.27 }); k.add(box(0.05, 0.46, 0.05, 0), '#0f0e12', S, { y: 0.4, z: 0.012 }); k.add(cyl(0.045, 0.045, 0.06, 6, 0), '#8a8a82', S, { rx: Math.PI / 2 }); }, { cast: false });
