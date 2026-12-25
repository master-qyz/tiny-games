// 主角面包车：奶油 + 朱红双色复古厢式车。车头 +Z，后门在 −Z。原点在地面中心。
import * as THREE from 'three';
import { Kit, box, taper, cyl, ring, sphere, lathe, extrude, rrect, arcPts, tube, capsule, hexa, quad, cachedGeo } from './kit.js';
import { toyMat, toyInst, texMat, textTex, fitText, cashMat, goldMat } from './materials.js';
import { cashGeo, goldGeo } from './loot.js';
import { clamp, damp, smooth, makeRng } from '../core/util.js';

const PI = Math.PI, RED = '#ef4a2a', DK = '#b5301a', CREAM = '#fbeed0', INK = '#2a1d1a', GLASS = '#24474b', CHR = '#e9eeee', GOLD = '#ffc23a', STEEL = '#93a4a9';
const SIDE = { ry: -PI / 2 }; // 把 (z,y) 平面的侧影挤出方向转到 X

const wheelGeo = (tier) => cachedGeo('van_wheel' + tier, (k) => {
  const w = [0.25, 0.32, 0.4][tier], R = 0.4, Z = { rz: PI / 2 };
  k.add(cyl(R, R, w, 20, 0.055), '#2b2426', 'rubber', Z); if (tier < 2) for (const s of [1, -1]) k.add(ring(0.33, 0.27, 0.01, 20, 0.003), CREAM, 'matte', { ...Z, x: s * (w / 2 + 0.002), ao: 0 });
  if (tier === 2) for (let i = 0; i < 14; i++) { const a = (i / 14) * PI * 2; for (const s of [1, -1]) k.add(box(w * 0.42, 0.06, 0.075, 0.012), '#2b2426', 'rubber', { x: s * w * 0.25, y: Math.cos(a + s * 0.11) * R, z: Math.sin(a + s * 0.11) * R, rx: a + s * 0.11 }); }
  for (const s of [1, -1]) k.at({ x: s * (w / 2 - 0.03), rz: -s * PI / 2 }, () => { k.add(lathe([[0, 0], [0.25, 0], [0.25, 0.035], [0.18, 0.045], [0.12, 0.075], [0, 0.085]], 18, 0.01), tier === 2 ? GOLD : CREAM, tier === 2 ? 'gold' : 'gloss', { ao: 0.3 }); k.add(cyl(0.07, 0.055, 0.04, 12, 0.012), CHR, 'chrome', { y: 0.09 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; k.add(box(0.045, 0.02, 0.07, 0.006), tier === 2 ? INK : RED, 'satin', { x: Math.cos(a) * 0.175, y: 0.05, z: Math.sin(a) * 0.175, ry: -a + PI / 2, ao: 0 }); } });
});

/** 车身主体（不含车顶、车门、保险杠） */
function buildBody(k, L, Z0) {
  const zr = -1.5 - (Z0 * -1 - 2.5) * 0.75, r = 0.5, front = 1.52; // 后轴 / 前轴
  const arch = (cz) => arcPts(cz, 0.42, r, PI, 0, 9);
  // 货厢侧板（下红上奶油）
  k.both((q, s) => {
    q.at({ x: 0.935 * s }, () => {
      q.add(extrude([[Z0, 0.45], ...arch(zr), [0.8, 0.45], [0.8, 1.2], [Z0, 1.2]], 0.13, 0.03), RED, 'paint', SIDE);
      q.add(extrude([[Z0, 1.19], [0.8, 1.19], [0.8, 2.12], [Z0, 2.12]], 0.1, 0.02), CREAM, 'paint', { ...SIDE, x: -0.012 * s });
    });
    q.add(box(0.035, 0.055, 2.4 - Z0, 0.012), CHR, 'chrome', { x: 1.0 * s, y: 1.2, z: (2.4 + Z0) / 2 }); // 腰线
    for (const c of [zr, front]) q.add(new THREE.TorusGeometry(r + 0.012, 0.028, 5, 14, PI), CREAM, 'satin', { x: 0.995 * s, y: 0.42, z: c, ry: PI / 2, ao: 0 }); // 轮眉
    q.add(box(0.07, 0.09, zr - Z0 - r - 0.03 > 0 ? zr - Z0 - r : 0.2, 0.02), INK, 'satin', { x: 0.95 * s, y: 0.42, z: (Z0 + zr - r) / 2 }); q.add(box(0.07, 0.09, front - zr - r * 2, 0.02), INK, 'satin', { x: 0.95 * s, y: 0.42, z: (zr + front) / 2 });
    // 尾灯座、铰链
    q.add(box(0.1, 0.36, 0.06, 0.02), CREAM, 'satin', { x: 0.93 * s, y: 1.0, z: Z0 - 0.01 }); for (const y of [0.85, 1.6]) q.add(cyl(0.03, 0.03, 0.12, 8, 0.008), CHR, 'chrome', { x: 0.985 * s, y, z: Z0 - 0.02 });
    // 圆窗
    q.at({ x: 0.985 * s, y: 1.68, z: Z0 + 0.55, ry: (s * PI) / 2 }, () => { q.add(ring(0.25, 0.19, 0.06, 20, 0.015), CHR, 'chrome', { rx: PI / 2 }); q.add(cyl(0.2, 0.2, 0.03, 20, 0.006), GLASS, 'glassy', { rx: PI / 2 }); q.add(box(0.04, 0.24, 0.006, 0), '#7fb8b4', 'lit', { x: -0.05, z: 0.018, rz: -0.5, ao: 0 }); });
  });
  // 地板、隔板、轮包
  k.add(box(1.8, 0.14, 0.86 - Z0, 0.02), '#8f5f35', 'matte', { y: 0.63, z: (0.8 + Z0) / 2 }); for (let i = 0; i < 6; i++) k.add(box(0.02, 0.012, 0.8 - Z0, 0), '#6e4624', 'matte', { x: -0.7 + i * 0.28, y: 0.703, z: (0.8 + Z0) / 2, ao: 0 });
  k.both((q, s) => q.add(taper(0.24, 0.32, 1.12, 0.2, 0.86, 0.05), '#7a4a2a', 'satin', { x: 0.78 * s, y: 0.82, z: zr }));
  k.add(box(1.78, 1.45, 0.05, 0.01), '#a9683c', 'matte', { y: 1.4, z: 0.79 }); k.add(box(1.86, 0.08, 0.05, 0.015), INK, 'satin', { y: 0.63, z: Z0 - 0.0 });
  // 驾驶舱
  k.add(extrude([[0.78, 0.45], ...arch(front), [2.28, 0.45], [2.42, 0.55], [2.5, 0.8], [2.5, 1.02], [2.45, 1.2], [0.78, 1.2]], 2.0, 0.09), RED, 'paint', SIDE);
  k.add(extrude([[0.78, 1.19], [2.44, 1.19], [2.4, 1.34], [2.04, 2.02], [1.9, 2.2], [1.66, 2.3], [0.78, 2.3]], 1.92, 0.1), CREAM, 'paint', SIDE);
  // 奶油色 V 字脸 + 徽章
  k.add(extrude([[-0.94, 1.19], [-0.1, 0.62], [0.1, 0.62], [0.94, 1.19]], 0.05, 0.015), CREAM, 'paint', { z: 2.49 }); k.add(ring(0.16, 0.125, 0.05, 20, 0.012), GOLD, 'gold', { y: 0.98, z: 2.525, rx: PI / 2 }); k.add(cyl(0.13, 0.13, 0.03, 18, 0.008), RED, 'gloss', { y: 0.98, z: 2.52, rx: PI / 2 });
  k.add(box(0.03, 0.17, 0.02, 0.005), CREAM, 'satin', { y: 0.98, z: 2.54, ao: 0 }); for (const [y, x] of [[1.035, 0], [0.98, 0], [0.925, 0]]) k.add(box(0.11, 0.028, 0.02, 0.006), CREAM, 'satin', { x, y, z: 2.541, ao: 0 });
  // 大灯、转向灯、格栅
  k.both((q, s) => { q.add(ring(0.185, 0.14, 0.09, 20, 0.02), CHR, 'chrome', { x: 0.66 * s, y: 0.84, z: 2.5, rx: PI / 2 }); q.add(sphere(0.145, 12, 8), '#fff0c0', 'glow', { x: 0.66 * s, y: 0.84, z: 2.49, sz: 0.4 }); q.add(cyl(0.05, 0.05, 0.04, 10, 0.01), '#ff9a1a', 'warm', { x: 0.86 * s, y: 1.05, z: 2.46, rx: PI / 2 }); });
  for (let i = 0; i < 3; i++) k.add(box(0.72 - i * 0.12, 0.025, 0.02, 0.006), INK, 'satin', { y: 0.76 - i * 0.055, z: 2.512, ao: 0 });
  // 挡风玻璃（两片）+ 雨刷
  k.at({ y: 1.675, z: 2.235, rx: -0.487 }, () => {
    k.both((q, s) => { q.add(extrude(rrect(0.81, 0.62, 0.09, 3), 0.05, 0.012), GLASS, 'glassy', { x: 0.42 * s }); q.add(hexa([[0.18, -0.25, 0.026], [0.27, -0.25, 0.026], [0.36, 0.25, 0.026], [0.45, 0.25, 0.026], [0.18, -0.25, 0.029], [0.27, -0.25, 0.029], [0.36, 0.25, 0.029], [0.45, 0.25, 0.029]], 0), '#7fb8b4', 'lit', { x: s > 0 ? 0 : -0.8, ao: 0 }); q.add(box(0.34, 0.02, 0.02, 0.004), INK, 'satin', { x: 0.34 * s, y: -0.24, z: 0.035, rz: 0.24 }); });
    k.add(box(1.72, 0.045, 0.05, 0.012), INK, 'satin', { y: -0.345 }); k.add(box(1.7, 0.05, 0.14, 0.02), RED, 'paint', { y: 0.36, z: 0.05 });
  });
  // 侧窗、车门缝、门把、后视镜
  k.both((q, s) => {
    q.add(extrude([[1.02, 1.36], [2.16, 1.36], [1.86, 1.96], [1.02, 1.96]], 0.05, 0.012), GLASS, 'glassy', { ...SIDE, x: 0.95 * s }); q.add(box(0.05, 0.64, 0.04, 0.008), CREAM, 'satin', { x: 0.965 * s, y: 1.66, z: 1.62 }); q.add(hexa([[1.1, 1.38, 0], [1.2, 1.38, 0], [1.34, 1.94, 0], [1.44, 1.94, 0], [1.1, 1.38, 0.003], [1.2, 1.38, 0.003], [1.34, 1.94, 0.003], [1.44, 1.94, 0.003]], 0), '#7fb8b4', 'lit', { ry: -PI / 2, x: 0.978 * s, ao: 0 });
    q.add(box(0.012, 1.42, 0.014, 0), DK, 'satin', { x: 0.997 * s, y: 1.24, z: 0.92, ao: 0 }); q.add(box(0.03, 0.035, 0.15, 0.01), CHR, 'chrome', { x: 1.01 * s, y: 1.1, z: 1.08 });
    q.add(tube([[0.96 * s, 1.42, 2.2], [1.12 * s, 1.46, 2.3], [1.16 * s, 1.58, 2.3]], 0.014, 6, 5), CHR, 'chrome'); q.add(taper(0.16, 0.24, 0.06, 0.16, 0.06, 0.03), RED, 'gloss', { x: 1.17 * s, y: 1.66, z: 2.3 });
  });
  // 底盘
  k.add(box(1.6, 0.14, 4.4, 0.03), INK, 'satin', { y: 0.42, z: 0.1 });
  return zr;
}
/** 车顶 + 行李架（可单独隐藏，露出车厢） */
function buildRoof(k, Z0, L) {
  const len = 0.84 - Z0, cz = (0.8 + Z0) / 2, prof = [[-0.985, 2.08], [0.985, 2.08], [0.98, 2.16], [0.9, 2.25], [0.7, 2.31], [0.35, 2.345], [0, 2.355], [-0.35, 2.345], [-0.7, 2.31], [-0.9, 2.25], [-0.98, 2.16]];
  k.add(extrude(prof, len, 0.03), CREAM, 'paint', { z: cz }); k.both((q, s) => q.add(box(0.13, 0.014, len - 0.06, 0.004), RED, 'paint', { x: 0.36 * s, y: 2.348, z: cz, rz: -0.045 * s, ao: 0 }));
  // 行李架：手提箱、卷毯、备胎
  const a = Z0 + 0.35, b = 0.55, m = (a + b) / 2; k.both((q, s) => { q.add(box(0.045, 0.045, b - a, 0.012), CHR, 'chrome', { x: 0.72 * s, y: 2.46, z: m }); for (const z of [a + 0.1, m, b - 0.1]) q.add(box(0.04, 0.16, 0.05, 0.01), CHR, 'chrome', { x: 0.72 * s, y: 2.38, z }); }); for (let i = 0; i < 5; i++) k.add(box(1.44, 0.035, 0.045, 0.01), CHR, 'chrome', { y: 2.45, z: a + 0.1 + (i * (b - a - 0.2)) / 4 });
  k.add(box(0.62, 0.2, 0.44, 0.04), '#a8643a', 'satin', { x: -0.28, y: 2.575, z: b - 0.42, ry: 0.06 }); k.both((q, s) => q.add(box(0.05, 0.21, 0.455, 0.012), '#6b3a22', 'satin', { x: -0.28 + 0.17 * s, y: 2.576, z: b - 0.42, ry: 0.06 })); k.add(box(0.42, 0.16, 0.36, 0.035), '#1f6f6b', 'satin', { x: 0.36, y: 2.555, z: b - 0.4, ry: -0.1 });
  k.add(cyl(0.12, 0.12, 1.24, 14, 0.02), '#c23c24', 'cloth', { y: 2.59, z: b - 0.86, rz: PI / 2 }); for (const x of [-0.4, 0.4]) k.add(cyl(0.127, 0.127, 0.07, 14, 0.01), GOLD, 'matte', { x, y: 2.59, z: b - 0.86, rz: PI / 2 }); k.both((q, s) => q.add(cyl(0.06, 0.06, 0.01, 12, 0), CREAM, 'matte', { x: 0.623 * s, y: 2.59, z: b - 0.86, rz: PI / 2, ao: 0 }));
  k.at({ y: 2.545, z: a + 0.5 }, () => { k.add(lathe([[0.2, -0.09], [0.32, -0.09], [0.35, -0.04], [0.35, 0.04], [0.32, 0.09], [0.2, 0.09]], 18, 0.02, { closed: true }), '#2b2426', 'rubber'); k.add(cyl(0.2, 0.2, 0.08, 16, 0.02), CREAM, 'gloss'); k.add(cyl(0.07, 0.06, 0.06, 10, 0.01), CHR, 'chrome', { y: 0.05 }); });
  // 引擎强化：车顶进气口
  if (L.engine >= 7) k.at({ y: 2.33, z: 1.35 }, () => { k.add(taper(0.7, 0.3, 0.62, 0.6, 0.44, 0.05, 0, -0.03), CHR, 'chrome', { y: 0.13 }); k.add(box(0.52, 0.17, 0.05, 0.02), INK, 'satin', { y: 0.14, z: 0.28 }); for (let i = 0; i < 3; i++) k.add(box(0.5, 0.025, 0.05, 0.006), RED, 'gloss', { y: 0.08 + i * 0.055, z: 0.3, rx: 0.4 }); });
}
/** 升级外挂件 */
function buildMods(k, L, Z0, zr) {
  const A = L.armor, E = L.engine, N = L.nitro;
  if (A >= 1) { k.both((q, s) => q.add(tube([[0.5 * s, 0.42, 2.6], [0.52 * s, 0.8, 2.78], [0.42 * s, 1.16, 2.72]], 0.045, 8, 7), STEEL, 'metal')); for (const y of [0.62, 0.86, 1.1]) k.add(cyl(0.035, 0.035, y > 1 ? 0.84 : 1.02, 8, 0.008), STEEL, 'metal', { y, z: y > 1 ? 2.735 : 2.72 + (y - 0.62) * 0.2, rz: PI / 2 }); }
  if (A >= 3) k.both((q, s) => { for (const [a, b] of [[zr + 0.62, 0.72], [0.8, 0.99]]) { const w = b - a, c = (a + b) / 2; q.add(box(0.05, 0.62, w, 0.015), STEEL, 'metal', { x: 1.02 * s, y: 0.84, z: c }); for (const y of [0.6, 1.08]) for (let i = 0; i < Math.max(2, Math.round(w / 0.4)); i++) q.add(sphere(0.026, 6, 4), CHR, 'metal', { x: 1.048 * s, y, z: a + 0.08 + (i * (w - 0.16)) / (Math.max(2, Math.round(w / 0.4)) - 1), ao: 0 }); } });
  if (A >= 5) { k.at({ y: 1.675, z: 2.29, rx: -0.487 }, () => { for (let i = -3; i < 4; i++) k.add(box(0.035, 0.68, 0.03, 0.008), STEEL, 'metal', { x: i * 0.23 }); for (const y of [-0.16, 0.16]) k.add(box(1.62, 0.035, 0.035, 0.008), STEEL, 'metal', { y }); }); k.both((q, s) => { for (const z of [Z0 + 0.1, 0.66]) q.add(box(0.05, 0.86, 0.16, 0.015), STEEL, 'metal', { x: 0.99 * s, y: 1.66, z }); }); }
  if (A >= 8) { k.add(hexa([[-1.05, 0.2, 2.62], [1.05, 0.2, 2.62], [-1.0, 0.78, 2.62], [1.0, 0.78, 2.62], [-0.9, 0.16, 3.0], [0.9, 0.16, 3.0], [-0.9, 0.5, 2.76], [0.9, 0.5, 2.76]], 0.03), GOLD, 'satin'); for (let i = -2; i < 3; i++) k.add(hexa([[-0.09, 0, 0], [0.09, 0, 0], [0.03, 0.42, -0.24], [0.21, 0.42, -0.24], [-0.09, 0, 0.012], [0.09, 0, 0.012], [0.03, 0.42, -0.228], [0.21, 0.42, -0.228]].map(([x, y, z]) => [x + i * 0.38 - 0.06, y * 0.8 + 0.17, z + 3.0]), 0), INK, 'satin', { ao: 0 }); }
  if (E >= 1) k.both((q, s) => { if (s < 0 && E < 3) return; q.add(cyl(0.065, 0.065, 0.34, 12, 0.012), CHR, 'chrome', { x: 0.62 * s, y: 0.36, z: Z0 - 0.08, rx: PI / 2 }); q.add(cyl(0.05, 0.05, 0.02, 10, 0), INK, 'matte', { x: 0.62 * s, y: 0.36, z: Z0 - 0.252, rx: PI / 2, ao: 0 }); });
  if (E >= 4) k.both((q, s) => { q.add(tube([[1.05 * s, 0.6, 0.6], [1.12 * s, 0.7, 0.78], [1.12 * s, 1.2, 0.82], [1.12 * s, 2.2, 0.82], [1.14 * s, 2.55, 0.74]], 0.062, 14, 8), CHR, 'chrome'); q.add(cyl(0.085, 0.085, 0.62, 10, 0.012), '#b8c4c6', 'metal', { x: 1.12 * s, y: 1.62, z: 0.82 }); });
  if (N >= 1) { const n = 1 + (N >= 3) + (N >= 6); for (let i = 0; i < n; i++) for (const s of n > 1 && i === 2 ? [1] : [1, -1]) k.at({ x: 1.09 * s, y: 1.42 + i * 0.2, z: Z0 + 1.35 }, () => { if (i === 2) k.M.copy(new THREE.Matrix4().makeTranslation(0, 0.62, Z0 - 0.1)); k.add(capsule(0.085, 0.5, 4, 10), '#2f9fb8', 'gloss', { rx: PI / 2, ry: i === 2 ? PI / 2 : 0, ...(i === 2 ? { rx: 0, rz: PI / 2 } : {}) }); if (i !== 2) { k.add(cyl(0.09, 0.09, 0.06, 10, 0.01), GOLD, 'satin', { z: 0.1, rx: PI / 2 }); k.add(cyl(0.03, 0.03, 0.08, 8, 0.008), CHR, 'chrome', { z: -0.38, rx: PI / 2 }); } }); k.both((q, s) => { q.add(cyl(0.12, 0.09, 0.2, 12, 0.02), STEEL, 'metal', { x: 0.3 * s, y: 0.4, z: Z0 - 0.08, rx: PI / 2 }); q.add(cyl(0.09, 0.09, 0.02, 12, 0), '#ff7a1a', [0.6, 0, 0.5], { x: 0.3 * s, y: 0.4, z: Z0 - 0.185, rx: PI / 2 }); }); }
}
const doorGeo = (s) => cachedGeo('van_door' + s, (k) => { // 铰链在 x=0，门板向 −s 方向伸展
  const W = 0.92, cx = (-s * W) / 2; k.add(box(W, 0.62, 0.07, 0.022), RED, 'paint', { x: cx, y: -0.31 }); k.add(box(W, 0.93, 0.07, 0.022), CREAM, 'paint', { x: cx, y: 0.465 }); k.add(box(W, 0.05, 0.085, 0.012), CHR, 'chrome', { x: cx, y: 0.0 });
  k.add(box(W - 0.1, 0.86, 0.02, 0.006), '#c9a26a', 'matte', { x: cx, y: 0.45, z: 0.032 }); k.add(extrude(rrect(0.54, 0.3, 0.07, 3), 0.1, 0.012), GLASS, 'glassy', { x: cx, y: 0.7 }); k.add(box(0.03, 0.2, 0.05, 0.01), CHR, 'chrome', { x: cx * 1.86, y: 0.1, z: -0.05 }); for (const y of [-0.42, 0.62]) k.add(cyl(0.035, 0.035, 0.14, 8, 0.01), CHR, 'chrome', { y, z: -0.02 });
});
let _flameM; const flameMat = () => { if (!_flameM) { _flameM = new THREE.MeshBasicMaterial({ vertexColors: true }); _flameM.userData.shared = true; } return _flameM; };
const flameGeo = () => cachedGeo('van_flame', (k) => { for (const x of [-0.3, 0.3]) { k.add(lathe([[0, 0], [0.1, 0.03], [0.15, 0.2], [0.1, 0.55], [0, 1.15]], 10, 0, { smooth: true }), '#ff7a14', 'matte', { x, rx: -PI / 2, ao: 0 }); k.add(lathe([[0, 0], [0.06, 0.03], [0.09, 0.14], [0.05, 0.36], [0, 0.7]], 8, 0, { smooth: true }), '#ffe9a0', 'matte', { ao: 0, x, rx: -PI / 2, z: -0.02, y: 0.045 }); } });
const puffGeo = () => cachedGeo('puff', (k) => { k.add(new THREE.IcosahedronGeometry(0.5, 2), '#ffffff', 'matte'); });

/** 车身贴字：两侧"金库快搬"招牌 + 后门大字 */
const sideDecal = () => texMat('van_side', () => textTex(768, 256, (g, w, h) => {
  g.lineJoin = 'round'; g.save(); g.translate(w / 2, 96); g.transform(1, 0, -0.12, 1, 0, 0);
  fitText(g, '金库快搬', 7, 8, w * 0.92, 168, { color: '#ffc23d', stroke: '#ffc23d', sw: 14, spacing: 6 }); fitText(g, '金库快搬', 0, 0, w * 0.92, 168, { color: '#e23d1f', stroke: '#e23d1f', sw: 9, spacing: 6 }); g.restore();
  g.fillStyle = '#14504f'; g.fillRect(70, 194, w - 140, 48); fitText(g, '专业搬运 · 随叫随到 · 不问来路', w / 2, 219, w - 180, 34, { color: '#fff3d8', font: '"Noto Sans SC","PingFang SC","WenQuanYi Zen Hei",sans-serif', weight: 700 });
}), { rough: 0.45, transparent: true, polygonOffset: true });
const doorDecal = (t) => texMat('van_door_' + t, () => textTex(128, 128, (g, w, h) => fitText(g, t, w / 2, h / 2 + 4, 120, 112, { color: '#fff3d8', stroke: '#fff3d8', sw: 6 })), { rough: 0.45, transparent: true, polygonOffset: true });
const plate = (txt) => texMat('plate_' + txt, () => textTex(256, 96, (g, w, h) => { g.fillStyle = '#ffc23d'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a1d1a'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); fitText(g, txt, w / 2, h / 2 + 4, w - 36, 64, { weight: 700, font: '"Barlow Condensed","Noto Sans SC","WenQuanYi Zen Hei",sans-serif', color: '#2a1d1a' }); }), { rough: 0.5 });

/** 损伤贴片：按 drawRange 逐渐显现 */
function damageGeo(Z0) {
  const k = new Kit({ ao: 0 }), r = makeRng(11);
  for (let i = 0; i < 26; i++) {
    const s = r.chance(0.5) ? 1 : -1, where = r(), scorch = r.chance(0.45), n = 5 + r.int(0, 2), R = r.range(0.08, 0.24), pts = Array.from({ length: n }, (_, j) => { const a = (j / n) * PI * 2; return [Math.cos(a) * R * r.range(0.6, 1.25) * 1.5, Math.sin(a) * R * r.range(0.6, 1.2)]; });
    const g = extrude(pts, 0.012, 0.003, { back: false }), c = scorch ? '#3b2a26' : r.chance(0.5) ? '#a9b4b4' : '#7a2a1a', o = { rz: r.range(-0.5, 0.5), ao: 0 };
    if (where < 0.7) k.add(g, c, scorch ? 'matte' : 'brushed', { x: s * 1.008, y: r.range(0.6, 1.14), z: r.range(Z0 + 1.6, 2.2), ry: (s * PI) / 2, ...o }); else if (where < 0.85) k.add(g, c, 'matte', { x: r.range(-0.8, 0.8), y: r.range(0.75, 1.1), z: 2.528, ...o }); else k.add(g, c, 'matte', { x: s * 0.985, y: r.range(1.35, 2.0), z: r.range(0.95, 1.6) - 1.4, ry: (s * PI) / 2, ...o });
  }
  return k.geometry();
}

const TAIL_ON = { m: null }; // 尾灯：亮 / 暗两套共享材质（懒创建）
const tailMats = () => (TAIL_ON.m ||= [1, 2.3].map((g) => { const m = toyMat.clone(); m.glow.value = g; m.userData.shared = true; return m; }));

/**
 * createVan({level}) → 面包车。
 * root 放进场景；body 为悬挂以上部分；wheels = [左前,右前,左后,右后]；cargo 原点 = 车厢地板中心，cargoSize 为可用空间。
 * setLoad(ratio)：车身下沉；若 cargo 里没有放入实物，会自动显示一堆示意用的钞票金条（opts.pile=false 可关）。
 * setLevel(lv, {armor,engine,nitro,tires,cargo})：改装外观，各项取升级等级。cargo 会加长车厢并更新 cargoSize。
 * setRoof(visible)：隐藏车顶与行李架，俯视时能看见车厢里的货。
 * animate(dt, {speed, steer(-1..1), boost, brake, damage(0..1)})
 */
export function createVan({ level = 0 } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), shell = new THREE.Group(); root.add(body); body.add(shell); root.name = 'van';
  const cargo = new THREE.Object3D(), cargoSize = { x: 1.7, y: 1.32, z: 3.0 }; body.add(cargo);
  const wheels = Array.from({ length: 4 }, () => { const w = new THREE.Mesh(wheelGeo(0), toyMat); w.castShadow = w.receiveShadow = true; w.rotation.order = 'YXZ'; root.add(w); return w; });
  const van = { root, body, wheels, cargo, cargoSize, length: 5 };
  const hinges = [1, -1].map((s) => { const h = new THREE.Group(), d = new THREE.Mesh(doorGeo(s), toyMat); d.castShadow = d.receiveShadow = true; h.add(d); const t = new THREE.Mesh(cachedGeo('van_dq', () => quad(0.46, 0.46)), doorDecal(s > 0 ? '快' : '搬')); t.position.set(-s * 0.46, -0.31, -0.037); t.rotation.y = PI; h.add(t); body.add(h); return h; });
  let doorT = 0; van.doors = { open(t) { doorT = clamp(t, 0, 1.05); hinges[0].rotation.y = -doorT * 1.95; hinges[1].rotation.y = doorT * 1.95; }, get value() { return doorT; } };
  const mesh = (g, m = toyMat) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
  let bodyMesh, roofMesh, bumper, tail, decal, dmg, dmgN = 0, Z0 = -2.5, roofOn = true, zr = -1.5;
  // 火焰与烟
  const flame = new THREE.Mesh(flameGeo(), flameMat()); flame.visible = false; body.add(flame);
  const smoke = new THREE.InstancedMesh(puffGeo(), toyInst, 9); smoke.count = 0; smoke.frustumCulled = false; root.add(smoke); smoke.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(27).fill(1), 3);
  const puffs = Array.from({ length: 9 }, (_, i) => ({ t: i / 9 }));
  // 示意货堆
  const pileC = new THREE.InstancedMesh(cashGeo, cashMat, 260), pileG = new THREE.InstancedMesh(goldGeo, goldMat, 40); const pile = new THREE.Group(); pile.add(pileC, pileG); pile.visible = false; body.add(pile);
  for (const p of [pileC, pileG]) { p.castShadow = false; p.receiveShadow = true; p.frustumCulled = false; }
  function layoutPile() {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), r = makeRng(5); let n = 0, g = 0;
    const rows = Math.floor(cargoSize.z / 0.21), spots = [];
    for (let l = 0; l < 8; l++) for (let z = 0; z < rows - l * 1.6; z++) for (let c = 0; c < 4; c++) spots.push([l, z, c]);
    for (const [l, z, c] of spots) { p.set(-0.62 + c * 0.41 + r.range(-0.02, 0.02), l * 0.124 + 0.002, cargoSize.z / 2 - 0.12 - z * 0.21); q.setFromEuler(e.set(0, r.range(-0.13, 0.13), 0)); if (n < 260) pileC.setMatrixAt(n++, m.compose(p, q, one)); }
    for (let i = 0; i < 40; i++) { const c = i % 3, l = Math.floor(i / 9), z = Math.floor(i / 3) % 3; p.set(-0.48 + c * 0.48 + (l % 2) * 0.05, l * 0.133, -cargoSize.z / 2 + 0.16 + z * 0.24 + l * 0.05); q.setFromEuler(e.set(0, r.range(-0.08, 0.08), 0)); pileG.setMatrixAt(g++, m.compose(p, q, one)); }
    pileC.instanceMatrix.needsUpdate = pileG.instanceMatrix.needsUpdate = true;
  }
  let load = 0;
  van.setLoad = (ratio, { pile: want } = {}) => { load = clamp(ratio, 0, 1.2); const show = load > 0.01 && (want ?? cargo.children.length === 0); pile.visible = show; if (show) { pileC.count = Math.round(260 * Math.min(1, load)); pileG.count = Math.round(27 * smooth(clamp(load * 1.3 - 0.2, 0, 1))); } return van; };
  let lastKey = '';
  van.setLevel = (lv = 0, o = {}) => {
    const L = { armor: 0, engine: 0, nitro: 0, tires: 0, cargo: 0 };
    if (Object.keys(o).length) Object.assign(L, o); else if (lv) Object.assign(L, { armor: lv, engine: lv, nitro: Math.max(0, lv - 1), tires: Math.floor(lv / 2), cargo: lv });
    const key = Object.values(L).join(); if (key === lastKey) return van; lastKey = key;
    const ext = Math.min(0.9, L.cargo * 0.07); Z0 = -2.5 - ext; van.length = 5 + ext; van.rear = Z0;
    for (const m of [bodyMesh, roofMesh, bumper, tail, decal, dmg]) if (m) { shell.remove(m); if (!m.geometry.userData.shared) m.geometry.dispose(); }
    let k = new Kit({ ao: 0.16 }); zr = buildBody(k, L, Z0); buildMods(k, L, Z0, zr); bodyMesh = mesh(k.geometry());
    k = new Kit({ ao: 0.12 }); buildRoof(k, Z0, L); roofMesh = mesh(k.geometry()); roofMesh.visible = roofOn;
    k = new Kit(); k.add(extrude(rrect(2.1, 0.17, 0.06, 3), 0.13, 0.03), CHR, 'chrome', { y: 0.5, z: 2.575 }); k.both((q, s) => { q.add(box(0.09, 0.3, 0.12, 0.03), CHR, 'chrome', { x: 0.5 * s, y: 0.52, z: 2.61 }); q.add(cyl(0.075, 0.075, 0.05, 14, 0.012), '#ffe08a', 'warm', { x: 0.27 * s, y: 0.5, z: 2.655, rx: PI / 2 }); }); bumper = mesh(k.geometry());
    k = new Kit(); k.both((q, s) => { q.add(box(0.075, 0.18, 0.05, 0.02), '#d61404', 'lit', { x: 0.93 * s, y: 1.06, z: Z0 - 0.035 }); q.add(box(0.075, 0.09, 0.05, 0.02), '#ff8a14', 'lit', { x: 0.93 * s, y: 0.9, z: Z0 - 0.035 }); }); tail = mesh(k.geometry(), tailMats()[0]);
    // 尾部踏板与牌照
    const zc = Z0 + (2.5 + ext - 0.35) / 2 + 0.28; decal = new THREE.Group();
    const w = Math.min(2.1, 0.7 - (Z0 + 0.95)), sq = cachedGeo('van_sq', () => quad(1, 1 / 3)); for (const s of [1, -1]) { const d = new THREE.Mesh(sq, sideDecal()); d.scale.setScalar(w); d.position.set(0.982 * s, 1.66, (0.68 + Z0 + 0.88) / 2); d.rotation.y = (s * PI) / 2; decal.add(d); }
    const p1 = new THREE.Mesh(cachedGeo('van_pq', () => quad(0.46, 0.17)), plate('快搬·888')); p1.position.set(0, 0.5, 2.645); decal.add(p1); decal.geometry = { userData: { shared: true } };
    dmg = new THREE.Mesh(damageGeo(Z0), toyMat); dmgN = dmg.geometry.index.count; dmg.visible = false; dmg.receiveShadow = true;
    shell.add(bodyMesh, roofMesh, bumper, tail, decal, dmg);
    const tier = L.tires >= 4 ? 2 : L.tires >= 1 ? 1 : 0, tx = [0.86, 0.88, 0.93][tier]; wheels.forEach((m, i) => { m.geometry = wheelGeo(tier); m.position.set(i & 1 ? -tx : tx, 0.4, i < 2 ? 1.52 : zr); });
    hinges.forEach((h, i) => h.position.set(i ? -0.95 : 0.95, 1.17, Z0 - 0.02));
    cargoSize.z = 3.1 + ext; cargo.position.set(0, 0.71, 0.75 - cargoSize.z / 2); pile.position.copy(cargo.position); flame.position.set(0, 0.4, Z0 - 0.2); layoutPile(); van.setLoad(load); van.levels = L;
    return van;
  };
  van.setRoof = (v) => { roofOn = v; roofMesh.visible = v; return van; };
  van.setLevel(level); if (!bodyMesh) { lastKey = ''; van.setLevel(0, { armor: 0 }); }
  // —— 动画
  const a = { t: 0, sp: 0, pitch: 0, pv: 0, roll: 0, rv: 0, y: 0, yv: 0, boost: 0, steer: 0 }, M = new THREE.Matrix4(), col = new THREE.Color();
  van.animate = (dt, { speed = 0, steer = 0, boost = false, brake = false, damage = 0 } = {}) => {
    dt = Math.min(dt, 0.1); a.t += dt;
    const acc = clamp((speed - a.sp) / Math.max(dt, 1e-3), -30, 30); a.sp = speed;
    a.steer = damp(a.steer, clamp(steer, -1, 1), 12, dt);
    for (let i = 0; i < 4; i++) { wheels[i].rotation.x += (speed * dt) / 0.4; if (i < 2) wheels[i].rotation.y = a.steer * 0.42; }
    // 弹簧悬挂
    const run = clamp(Math.abs(speed) / 20, 0, 1), tp = clamp(-acc * 0.0045, -0.07, 0.08) - (boost ? 0.03 : 0), tr = a.steer * clamp(speed / 22, -1, 1) * 0.075, ty = -0.1 * load;
    a.pv += ((tp - a.pitch) * 130 - a.pv * 11) * dt; a.pitch += a.pv * dt; a.rv += ((tr - a.roll) * 120 - a.rv * 10) * dt; a.roll += a.rv * dt; a.yv += ((ty - a.y) * 150 - a.yv * 10 + (Math.random() - 0.5) * 26 * run) * dt; a.y += a.yv * dt;
    body.position.y = a.y; body.rotation.x = a.pitch; body.rotation.z = a.roll + (damage > 0.5 ? (damage - 0.5) * 0.05 : 0);
    if (Math.abs(speed) < 0.1 && !boost) body.position.y += Math.sin(a.t * 38) * 0.0022; // 怠速抖动
    tail.material = tailMats()[brake || (speed < 0.2 && acc < -1) ? 1 : 0];
    a.boost = damp(a.boost, boost ? 1 : 0, boost ? 22 : 9, dt); flame.visible = a.boost > 0.03; if (flame.visible) { const f = a.boost * (0.85 + 0.3 * Math.sin(a.t * 61) * Math.sin(a.t * 37)); flame.scale.set(0.8 + a.boost * 0.35, 0.8 + a.boost * 0.35, f * 1.25); }
    // 损伤：掉漆 → 保险杠歪 → 冒烟
    dmg.visible = damage > 0.04; if (dmg.visible) dmg.geometry.setDrawRange(0, Math.floor((dmgN / 3) * Math.min(1, damage * 1.1)) * 3);
    const bd = clamp((damage - 0.35) / 0.5, 0, 1); bumper.rotation.z = -bd * 0.16 + (bd > 0.6 ? Math.sin(a.t * 22) * 0.012 * run : 0); bumper.position.set(0, -bd * 0.06, bd * 0.03);
    const sm = clamp((damage - 0.4) / 0.6, 0, 1); smoke.count = sm > 0 ? 9 : 0;
    if (sm > 0) { puffs.forEach((p, i) => { p.t = (p.t + dt * (0.6 + sm * 0.5)) % 1; const u = p.t, s = (0.34 + u * 0.95) * sm * (1 - smooth(clamp((u - 0.6) / 0.4, 0, 1))); M.makeScale(s, s, s).setPosition(Math.sin(i * 2.7 + u * 2) * 0.3 * (0.4 + u), 1.25 + u * 1.7, 2.35 - u * clamp(speed * 0.16, 0, 3.2)); smoke.setMatrixAt(i, M); col.set(damage > 0.75 ? '#4a3f3c' : '#b9aa9a').lerp(_white, u * 0.35); smoke.setColorAt(i, col); }); smoke.instanceMatrix.needsUpdate = smoke.instanceColor.needsUpdate = true; }
  };
  van.animate(0.001, {});
  return van;
}
const _white = new THREE.Color('#f0e6d8');
