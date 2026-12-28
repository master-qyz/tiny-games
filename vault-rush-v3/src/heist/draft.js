// 初稿模型：尺寸、朝向、碰撞都对，细节等正式模型来换。换的时候只换这里的几何，用的地方不用动。
//   emptyshelf  空房靠墙的空架子 1.8×0.6×1.9，正面 +Z，原点底部中心；顶层趴一只橡皮蜘蛛
//   crate       还没有模型的新家具先占个地方：同样大小的木条箱，带一圈黄漆边
//   crack       裂缝墙：贴在墙两面和墙头的一道裂纹，原点在墙中线的地脚，墙沿 X
import * as THREE from 'three';
import { Kit, box, sphere, tube } from '../art/kit.js';
import { piece, PI } from '../art/furnKit.js';
import { makeRng } from '../core/util.js';

const SHELF = '#6d8086', PLANK = '#b2bfc2', INK = '#2a1d1a', CREAM = '#fff3d8';
/** 空架子的几何 */
export function shelfGeo(k) {
  k.both((q, s) => { for (const z of [-0.26, 0.26]) q.add(box(0.06, 1.84, 0.06, 0.01), SHELF, 'paint', { x: 0.87 * s, y: 0.92, z }); });
  for (const y of [0.16, 0.72, 1.28, 1.8]) { k.add(box(1.74, 0.04, 0.56, 0.008), PLANK, 'brushed', { y }); k.add(box(1.8, 0.07, 0.03, 0.008), SHELF, 'paint', { y, z: 0.285 }); }
  k.add(box(1.72, 0.03, 0.02, 0), SHELF, 'paint', { y: 0.98, z: -0.27, rz: 0.62 }); k.add(box(1.72, 0.03, 0.02, 0), SHELF, 'paint', { y: 0.98, z: -0.272, rz: -0.62 });
  k.add(box(0.34, 0.012, 0.24, 0), '#e9dfc4', 'matte', { x: -0.42, y: 0.747, z: 0.06, ry: 0.4 }); k.add(box(0.5, 0.2, 0.012, 0), CREAM, 'matte', { x: 0.36, y: 1.28, z: 0.31, rz: -0.05 }); // 落下的一张单子、挂歪的空牌子
  k.at({ x: 0.3, y: 1.9, z: 0.02, ry: 0.5 }, (q) => { // 蜘蛛
    q.add(sphere(0.15, 12, 8), INK, 'rubber', { z: -0.1, sy: 0.8 }); q.add(sphere(0.095, 10, 7), INK, 'rubber', { z: 0.1, y: -0.01 }); for (const s of [-1, 1]) q.add(sphere(0.03, 7, 5), CREAM, 'gloss', { x: 0.045 * s, y: 0.035, z: 0.17 });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = 0.55 + i * 0.68, c = Math.cos(a), t = Math.sin(a); q.add(tube([[0.07 * t * s, 0, 0.07 * c], [0.2 * t * s, 0.13, 0.2 * c], [0.34 * t * s, -0.06, 0.34 * c]], 0.016, 4, 4), INK, 'rubber'); }
  });
}
export const emptyshelf = () => piece('emptyshelf', shelfGeo);

/** 占位的木条箱：w 宽 d 深 h 高 */
export function crateGeo(k, { w, d, h }) {
  k.add(box(w - 0.08, h - 0.06, d - 0.08, 0.03), '#b5834a', 'wood', { y: h / 2 }); for (const y of [0.06, h - 0.06]) k.add(box(w, 0.1, d, 0.02), '#8a5a34', 'wood', { y }); k.add(box(w - 0.02, 0.05, d - 0.02, 0.01), '#ffc23d', 'paint', { y: h - 0.14 });
}
/** 没有正式模型的家具：按占地给一只木条箱 */
export const crate = (id, f) => () => piece('draft_' + id, (k) => crateGeo(k, f));

/** 一道裂缝。len 沿墙多长、t 墙厚、h 墙高：两面各一道折线，在墙头接上，越往上越宽。面朝镜头的那面旁边掉了几块墙皮 */
export function crackGeo(k, { len = 2, t = 0.7, h = 1.25, seed = 1 }) {
  const r = makeRng(seed * 97 + 5), n = 7, pts = Array.from({ length: n + 1 }, (_, i) => [(r() - 0.5) * 0.34 + (i % 2 ? 0.13 : -0.13), (i / n) * h]), dark = '#241612', side = t / 2 + 0.056;
  const strip = (x0, y0, x1, y1, w0, w1, z, s) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0 - w0, y0, z, x0 + w0, y0, z, x1 + w1, y1, z, x1 - w1, y1, z], 3)); g.setIndex(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); g.computeVertexNormals(); k.add(g, dark, 'matte', { ao: 0 }); };
  const W = (i) => 0.02 + (i / n) * 0.055;
  for (const s of [1, -1]) {
    for (let i = 0; i < n; i++) strip(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], W(i), W(i + 1), side * s, s);
    for (const i of [2, 4, 5]) { const a = (i % 2 ? 1 : -1) * (0.28 + r() * 0.2), y = pts[i][1] + 0.06 + r() * 0.12; strip(pts[i][0], pts[i][1], pts[i][0] + a, y, 0.022, 0.006, side * s, s); strip(pts[i][0] + a * 0.6, pts[i][1] + (y - pts[i][1]) * 0.6, pts[i][0] + a, y - 0.16, 0.014, 0.004, side * s, s); }
  }
  // 墙头：一道横着穿过去的缺口，两边翘起几块碎边
  const X = pts[n][0]; for (let i = 0; i < 4; i++) { const z = -t / 2 + ((i + 0.5) * t) / 4; k.add(box(0.15 + r() * 0.07, 0.02, t / 4 + 0.03, 0), dark, 'matte', { x: X + (r() - 0.5) * 0.12, y: h + 0.03, z, ry: (r() - 0.5) * 0.5, ao: 0 }); }
  for (let i = 0; i < 5; i++) { const s = i % 2 ? 1 : -1; k.add(box(0.14 + r() * 0.12, 0.05, 0.1 + r() * 0.08, 0.012), '#d8c4a0', 'matte', { x: X + s * (0.17 + r() * 0.12), y: h + 0.035, z: (r() - 0.5) * t * 0.9, ry: r() * 3, rz: s * 0.25 }); }
  // 地上的碎墙皮
  for (let i = 0; i < 6; i++) { const f = i < 4 ? 1 : -1; k.add(box(0.08 + r() * 0.12, 0.04 + r() * 0.04, 0.07 + r() * 0.08, 0.012), i % 2 ? '#d8c4a0' : '#b99a78', 'matte', { x: (r() - 0.5) * Math.min(1.1, len), y: 0.03, z: f * (t / 2 + 0.14 + r() * 0.22), ry: r() * PI }); }
}
/** 一道裂缝的网格 */
export const crack = (o) => { const k = new Kit({ ao: 0.05 }); crackGeo(k, o); const m = k.mesh({ cast: false }); m.name = 'crack'; return m; };
