// 生意沙盘上的六门生意（约 0.75m 见方，正面朝 +Z）：配色与面板里的店面插画一一对应，每家一个认得出来的大轮廓。
import * as THREE from 'three';
import { box, taper, cyl, lathe, extrude, sphere, torus, tube, cachedGeo } from '../art/kit.js';
import { toyMat } from '../art/materials.js';
import { bx } from './surfaces.js';

const INK = '#2a1d1a', CREAM = '#fff3d2', TEAL = '#1f6f6b', RED = '#ef4a2a', DEEP = '#b92f17', GOLD = '#ffc23d', LEAF = '#4f9a58', WOOD = '#7a4a2c', HALF = Math.PI / 2;

/** 人行道底座 + 门口的两团绿植 */
function lot(k, pave = '#d9c49a', bush = LEAF) {
  k.add(box(0.84, 0.05, 0.66, 0.015), pave, 'matte', { y: 0.025 });
  if (bush) k.both((q, s) => { q.add(cyl(0.045, 0.036, 0.07, 8), INK, 'satin', { x: 0.37 * s, y: 0.085, z: 0.28 }); q.add(sphere(0.055, 8, 6), bush, 'matte', { x: 0.37 * s, y: 0.15, z: 0.28 }); });
}
/** 弧形条纹雨棚：n 条，两色相间，前沿垂下一排圆边 */
function awning(k, w, y, z, a, b, n = 8, d = 0.17) {
  const s = w / n;
  for (let i = 0; i < n; i++) { const x = -w / 2 + s * (i + 0.5), c = i % 2 ? b : a; k.add(bx(s, 0.016, d), c, 'cloth', { x, y, z: z + d * 0.45, rx: 0.5 }); k.add(cyl(s / 2, s / 2, 0.014, 8, 0), c, 'cloth', { x, y: y - d * 0.27, z: z + d * 0.92, rx: HALF }); }
}
/** 招牌：深色边框 + 发亮的面板 + 几笔"字" */
function sign(k, w, h, y, z, face, ink, bars) {
  k.add(box(w + 0.05, h + 0.05, 0.05, 0.012), INK, 'satin', { y, z }); k.add(bx(w, h, 0.02), face, 'lit', { y, z: z + 0.022 });
  let x = -bars.reduce((t, b) => t + b + 0.025, -0.025) / 2; for (const b of bars) { k.add(bx(b, h * 0.26, 0.01), ink, 'warm', { x: x + b / 2, y, z: z + 0.036 }); x += b + 0.025; }
}
/** 亮着灯的窗 / 门：框、玻璃、窗棂 */
function pane(k, x, y, z, w, h, c = '#ffd98a', mull = 1) {
  k.add(bx(w + 0.04, h + 0.04, 0.025), INK, 'satin', { x, y, z }); k.add(bx(w, h, 0.02), c, 'warm', { x, y, z: z + 0.006 });
  for (let i = 1; i <= mull; i++) k.add(bx(0.012, h, 0.012), INK, 'satin', { x: x - w / 2 + (w * i) / (mull + 1), y, z: z + 0.018 });
}

const SHOP = [
  // 自助洗衣店：门脸就是一台大滚筒
  (k) => {
    lot(k); k.add(box(0.72, 0.5, 0.48, 0.03), '#eaf3ee', 'satin', { y: 0.3, z: -0.04 }); k.add(box(0.78, 0.07, 0.54, 0.02), TEAL, 'gloss', { y: 0.575, z: -0.04 });
    k.add(box(0.36, 0.34, 0.04, 0.02), '#b9d3cd', 'gloss', { x: -0.15, y: 0.23, z: 0.21 }); k.add(torus(0.115, 0.024, 8, 24), '#dfe6e8', 'chrome', { x: -0.15, y: 0.21, z: 0.24 }); k.add(cyl(0.105, 0.105, 0.02, 24, 0), '#7fd0de', 'lit', { x: -0.15, y: 0.21, z: 0.235, rx: HALF });
    k.add(sphere(0.055, 10, 8), RED, 'cloth', { x: -0.175, y: 0.175, z: 0.24, sz: 0.4 }); k.add(sphere(0.045, 10, 8), GOLD, 'cloth', { x: -0.115, y: 0.17, z: 0.24, sz: 0.4 }); for (let i = 0; i < 3; i++) k.add(cyl(0.013, 0.013, 0.02, 8, 0), i ? INK : RED, 'gloss', { x: -0.27 + i * 0.04, y: 0.365, z: 0.236, rx: HALF });
    pane(k, 0.2, 0.22, 0.2, 0.17, 0.32, '#ffe2a0', 1); awning(k, 0.76, 0.47, 0.2, TEAL, CREAM); sign(k, 0.5, 0.13, 0.7, 0.12, TEAL, CREAM, [0.09, 0.19, 0.07]);
    k.add(box(0.14, 0.09, 0.14, 0.015), '#9db0ac', 'metal', { x: 0.24, y: 0.65, z: -0.16 }); k.add(cyl(0.028, 0.028, 0.16, 10), '#9db0ac', 'metal', { x: -0.26, y: 0.68, z: -0.18 });
    for (const [x, y, r] of [[-0.24, 0.8, 0.035], [-0.29, 0.87, 0.024], [-0.2, 0.9, 0.018]]) k.add(sphere(r, 10, 8), '#e8fbff', 'gloss', { x, y, z: -0.18 }); // 屋顶冒肥皂泡
  },
  // 深夜面馆：两层翘檐、红灯笼、门口一只冒热气的大碗
  (k) => {
    lot(k, '#a98f78', null); k.add(box(0.7, 0.38, 0.46, 0.02), '#c9512f', 'satin', { y: 0.24, z: -0.05 }); k.add(bx(0.72, 0.1, 0.48), '#6b2a1a', 'satin', { y: 0.1, z: -0.05 });
    pane(k, -0.12, 0.27, 0.185, 0.38, 0.16, '#ffd07a', 3); pane(k, 0.24, 0.22, 0.185, 0.13, 0.29, '#ffb45c', 1); k.add(bx(0.44, 0.03, 0.09), WOOD, 'wood', { x: -0.12, y: 0.165, z: 0.23 });
    for (let i = 0; i < 3; i++) { k.add(cyl(0.03, 0.03, 0.012, 10, 0), DEEP, 'cloth', { x: -0.25 + i * 0.13, y: 0.125, z: 0.27 }); k.add(cyl(0.007, 0.007, 0.075, 5, 0), INK, 'satin', { x: -0.25 + i * 0.13, y: 0.085, z: 0.27 }); }
    for (const [w, d, y, h] of [[0.88, 0.68, 0.44, 0.1], [0.56, 0.42, 0.6, 0.1]]) { // 坡顶
      k.add(taper(w, h, d, w * 0.55, d * 0.42, 0.008), '#3a2a2c', 'satin', { y: y + h / 2 + 0.01, z: -0.03 }); k.add(bx(w, 0.022, d), DEEP, 'gloss', { y, z: -0.03 });
    }
    k.add(bx(0.4, 0.1, 0.26), '#c9512f', 'satin', { y: 0.57, z: -0.03 });
    k.both((q, s) => { q.add(cyl(0.004, 0.004, 0.06, 4, 0), INK, 'satin', { x: 0.4 * s, y: 0.42, z: 0.27 }); q.add(sphere(0.055, 12, 9), '#ff5a34', 'glow', { x: 0.4 * s, y: 0.345, z: 0.27, sy: 0.85 }); for (const e of [-1, 1]) q.add(cyl(0.026, 0.026, 0.014, 8, 0), GOLD, 'brass', { x: 0.4 * s, y: 0.345 + e * 0.047, z: 0.27 }); });
    k.add(lathe([[0, 0], [0.05, 0], [0.055, 0.015], [0.125, 0.085], [0.118, 0.088], [0.05, 0.03], [0, 0.03]], 20, 0.004), CREAM, 'gloss', { y: 0.71, z: -0.03 }); k.add(cyl(0.108, 0.108, 0.012, 18, 0), '#f0a040', 'gloss', { y: 0.782, z: -0.03 });
    k.add(sphere(0.026, 8, 6), '#fff8e6', 'gloss', { x: 0.035, y: 0.79, z: 0.01, sy: 0.6 }); k.both((q, s) => q.add(cyl(0.006, 0.006, 0.26, 5, 0), DEEP, 'gloss', { x: 0.045 + s * 0.014, y: 0.86, z: -0.05, rz: -0.7 }));
  },
  // 洗车行：车道贯通，三色大滚刷夹着一辆小黄车
  (k) => {
    lot(k, '#8f9aa0', null); k.both((q, s) => { q.add(box(0.09, 0.42, 0.52, 0.02), '#f4e6c4', 'satin', { x: 0.36 * s, y: 0.26, z: -0.02 }); q.add(bx(0.1, 0.06, 0.53), RED, 'gloss', { x: 0.36 * s, y: 0.1, z: -0.02 }); });
    k.add(box(0.84, 0.08, 0.6, 0.02), '#f4e6c4', 'satin', { y: 0.5, z: -0.02 }); k.add(bx(0.62, 0.4, 0.02), '#2f5f78', 'satin', { y: 0.26, z: -0.26 }); k.add(bx(0.6, 0.012, 0.6), '#4a5a62', 'gloss', { y: 0.054, z: 0.01 });
    k.both((q, s) => { for (let i = 0; i < 6; i++) q.add(cyl(0.075, 0.075, 0.056, 12, 0.01), [RED, CREAM, '#3f9aa0'][i % 3], 'cloth', { x: 0.24 * s, y: 0.095 + i * 0.06, z: -0.14 }); });
    k.add(box(0.21, 0.075, 0.34, 0.025), GOLD, 'paint', { y: 0.125, z: 0.08 }); k.add(box(0.17, 0.075, 0.18, 0.025), GOLD, 'paint', { y: 0.19, z: 0.05 }); k.add(bx(0.145, 0.045, 0.186), '#bfe8f2', 'glassy', { y: 0.192, z: 0.05 });
    k.both((q, s) => { for (const z of [-0.03, 0.19]) q.add(cyl(0.036, 0.036, 0.03, 12), INK, 'rubber', { x: 0.1 * s, y: 0.092, z, rz: HALF }); q.add(sphere(0.016, 8, 6), '#fff2c0', 'glow', { x: 0.07 * s, y: 0.13, z: 0.25 }); });
    for (const [x, y, z, r] of [[-0.07, 0.235, 0.04, 0.036], [0.0, 0.245, 0.0, 0.045], [0.06, 0.235, 0.06, 0.03], [-0.03, 0.17, 0.2, 0.028], [0.12, 0.09, 0.27, 0.04], [0.17, 0.08, 0.22, 0.03], [-0.14, 0.085, 0.26, 0.034]]) k.add(sphere(r, 9, 7), '#ffffff', 'satin', { x, y, z }); // 泡沫
    awning(k, 0.84, 0.475, 0.26, RED, CREAM, 8, 0.12); sign(k, 0.54, 0.13, 0.63, 0.2, RED, CREAM, [0.13, 0.07, 0.11]);
    k.add(lathe([[0, 0], [0.045, 0.015], [0.052, 0.05], [0.03, 0.09], [0, 0.135]], 12, 0.004), '#6cc4dc', 'gloss', { x: 0.3, y: 0.57, z: -0.12, sx: 1.3, sy: 1.3, sz: 1.3 }); // 屋顶水滴
  },
  // 夜总会：霓虹星、镜面球、红毯
  (k) => {
    lot(k, '#5a3a44', null); k.add(box(0.72, 0.52, 0.48, 0.03), '#6d2743', 'satin', { y: 0.31, z: -0.05 }); k.add(box(0.5, 0.12, 0.36, 0.02), '#4a1c33', 'satin', { y: 0.63, z: -0.07 }); k.add(bx(0.76, 0.035, 0.52), GOLD, 'gold', { y: 0.57, z: -0.05 });
    pane(k, 0, 0.21, 0.2, 0.2, 0.3, '#ff9a64', 1); k.add(bx(0.2, 0.008, 0.2), DEEP, 'velvet', { y: 0.055, z: 0.26 });
    k.both((q, s) => { for (let i = 0; i < 3; i++) q.add(bx(0.018, 0.4, 0.014), i % 2 ? '#ff6a9a' : GOLD, 'glow', { x: s * (0.17 + i * 0.065), y: 0.31, z: 0.198 }); q.add(cyl(0.012, 0.012, 0.1, 8, 0), GOLD, 'gold', { x: 0.12 * s, y: 0.1, z: 0.31 }); q.add(sphere(0.017, 8, 6), GOLD, 'gold', { x: 0.12 * s, y: 0.158, z: 0.31 }); });
    k.add(box(0.4, 0.05, 0.16, 0.015), INK, 'satin', { y: 0.405, z: 0.25 }); for (let i = 0; i < 7; i++) k.add(sphere(0.013, 6, 5), '#ffe0a0', 'glow', { x: -0.165 + i * 0.055, y: 0.405, z: 0.335 });
    for (let i = 0; i < 5; i++) { const a = HALF + (i * Math.PI * 2) / 5, b = a + (Math.PI * 4) / 5, r = 0.085, x0 = Math.cos(a) * r, y0 = Math.sin(a) * r, x1 = Math.cos(b) * r, y1 = Math.sin(b) * r; k.add(cyl(0.009, 0.009, Math.hypot(x1 - x0, y1 - y0), 6, 0), '#ff8a5c', 'glow', { x: (x0 + x1) / 2, y: 0.5 + (y0 + y1) / 2, z: 0.212, rz: Math.atan2(y1 - y0, x1 - x0) - HALF }); }
    k.add(cyl(0.016, 0.03, 0.08, 8), '#9db0ac', 'metal', { y: 0.72, z: -0.07 }); k.add(new THREE.IcosahedronGeometry(0.135, 2), '#e8f3f0', 'chrome', { y: 0.87, z: -0.07 }); k.add(torus(0.136, 0.008, 6, 24), GOLD, 'gold', { y: 0.87, z: -0.07, rx: HALF });
  },
  // 地下画廊：小神殿，门口立着画架上的"名画"
  (k) => {
    k.add(box(0.84, 0.05, 0.66, 0.012), '#cdb98e', 'matte', { y: 0.025 }); k.add(box(0.76, 0.04, 0.58, 0.01), '#f6efe0', 'satin', { y: 0.068, z: -0.02 }); k.add(box(0.7, 0.035, 0.5, 0.01), '#f6efe0', 'satin', { y: 0.105, z: -0.04 });
    k.add(box(0.6, 0.36, 0.34, 0.015), '#ecdfc0', 'satin', { y: 0.3, z: -0.09 }); pane(k, 0, 0.25, 0.085, 0.13, 0.25, '#ffe2a0', 1);
    for (let i = 0; i < 4; i++) { const x = -0.27 + i * 0.18; k.add(cyl(0.028, 0.034, 0.32, 12), '#fffaf0', 'satin', { x, y: 0.29, z: 0.16 }); k.add(bx(0.085, 0.022, 0.085), '#fffaf0', 'satin', { x, y: 0.134, z: 0.16 }); k.add(bx(0.085, 0.022, 0.085), GOLD, 'gold', { x, y: 0.46, z: 0.16 }); }
    k.add(box(0.72, 0.07, 0.52, 0.012), '#f6efe0', 'satin', { y: 0.505, z: -0.03 }); k.add(bx(0.5, 0.035, 0.01), '#14504f', 'satin', { y: 0.505, z: 0.236 });
    k.add(extrude([[-0.37, 0], [0.37, 0], [0, 0.17]], 0.52, 0.012), '#e4d3ac', 'satin', { y: 0.54, z: -0.03 }); k.add(cyl(0.055, 0.055, 0.02, 18), GOLD, 'gold', { y: 0.6, z: 0.235, rx: HALF });
    k.add(bx(0.03, 0.26, 0.012), '#14504f', 'velvet', { x: -0.18, y: 0.31, z: 0.09 }); k.add(bx(0.03, 0.26, 0.012), '#14504f', 'velvet', { x: 0.18, y: 0.31, z: 0.09 });
    k.at({ x: 0.31, y: 0.05, z: 0.27, ry: -0.35 }, (q) => { q.both((p, s) => p.add(cyl(0.006, 0.006, 0.25, 5, 0), WOOD, 'wood', { x: 0.045 * s, y: 0.12, z: -0.015, rz: 0.13 * s })); q.add(bx(0.18, 0.14, 0.018), GOLD, 'gold', { y: 0.155 }); q.add(bx(0.15, 0.11, 0.006), '#f59a4a', 'lit', { y: 0.155, z: 0.009 }); q.add(cyl(0.022, 0.022, 0.006, 14, 0), '#fff0c8', 'warm', { x: 0.025, y: 0.175, z: 0.012, rx: HALF }); q.add(bx(0.15, 0.035, 0.006), TEAL, 'satin', { y: 0.117, z: 0.012 }); });
  },
  // 离岸小岛：一圈海水、棕榈、岛上自己的小银行
  (k) => {
    k.add(cyl(0.415, 0.4, 0.045, 32), '#1f8a86', 'gloss', { y: 0.022 }); k.add(torus(0.342, 0.01, 5, 30), '#e6fbf4', 'satin', { y: 0.046, rx: HALF, sy: 0.92 }); k.add(lathe([[0.34, 0.03], [0.3, 0.075], [0.2, 0.11], [0, 0.125]], 26, 0.01), '#f1d79a', 'matte', { sz: 0.92 });
    k.at({ x: 0.1, y: 0.11, z: 0.0 }, (q) => { q.add(box(0.28, 0.17, 0.2, 0.01), '#fff6e6', 'satin', { y: 0.085 }); pane(q, 0, 0.075, 0.1, 0.055, 0.11, '#ffd98a', 0); q.both((p, s) => p.add(cyl(0.015, 0.017, 0.15, 8), '#ffffff', 'satin', { x: 0.095 * s, y: 0.08, z: 0.125 })); q.add(bx(0.34, 0.03, 0.29), '#fff6e6', 'satin', { y: 0.18, z: 0.02 }); q.add(extrude([[-0.18, 0], [0.18, 0], [0, 0.085]], 0.3, 0.008), RED, 'gloss', { y: 0.194, z: 0.02 }); q.add(cyl(0.02, 0.02, 0.012, 12, 0), GOLD, 'gold', { y: 0.222, z: 0.172, rx: HALF }); });
    k.add(tube([[-0.14, 0.09, 0.05], [-0.19, 0.27, 0.05], [-0.16, 0.45, 0.05], [-0.08, 0.6, 0.05]], 0.022, 10, 7), WOOD, 'wood'); // 棕榈
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; k.at({ x: -0.08, y: 0.605, z: 0.05, ry: a }, (q) => { q.add(sphere(1, 8, 5), i % 2 ? '#3f8f55' : '#5aa85e', 'satin', { x: 0.085, y: 0.012, rz: 0.12, sx: 0.1, sy: 0.014, sz: 0.036 }); q.add(sphere(1, 8, 5), i % 2 ? '#357c4a' : '#4c9a55', 'satin', { x: 0.2, y: -0.035, rz: -0.72, sx: 0.085, sy: 0.012, sz: 0.028 }); }); }
    for (const [x, z] of [[-0.05, 0.075], [-0.1, 0.08]]) k.add(sphere(0.022, 8, 6), '#6b4128', 'satin', { x, y: 0.58, z });
    k.at({ x: -0.06, y: 0.1, z: 0.21, ry: 0.4 }, (q) => { q.add(box(0.09, 0.05, 0.06, 0.008), WOOD, 'wood', { y: 0.025 }); q.add(box(0.08, 0.02, 0.05, 0.008), GOLD, 'gold', { y: 0.055 }); q.add(box(0.09, 0.045, 0.02, 0.008), WOOD, 'wood', { y: 0.08, z: -0.035, rx: -0.4 }); }); // 藏宝箱
    k.at({ x: 0.33, y: 0.05, z: 0.22, ry: 0.7 }, (q) => { q.add(box(0.13, 0.03, 0.055, 0.012), '#fff6e6', 'gloss', { y: 0.012 }); q.add(box(0.05, 0.025, 0.04, 0.008), RED, 'gloss', { x: -0.015, y: 0.035 }); }); // 快艇
  },
];

/** 空地：围起来的草皮，插着"待开张"的牌子 */
function vacant(k) {
  k.add(box(0.8, 0.045, 0.62, 0.014), '#d9c49a', 'matte', { y: 0.022 }); k.add(bx(0.7, 0.02, 0.52), '#8fae72', 'matte', { y: 0.05 });
  k.both((q, s) => { for (const z of [-0.25, 0, 0.25]) q.add(bx(0.022, 0.1, 0.022), CREAM, 'satin', { x: 0.36 * s, y: 0.095, z }); q.add(bx(0.012, 0.018, 0.52), CREAM, 'satin', { x: 0.36 * s, y: 0.115 }); q.add(cyl(0.011, 0.011, 0.28, 5, 0), WOOD, 'wood', { x: 0.1 * s, y: 0.19 }); });
  k.add(box(0.34, 0.17, 0.028, 0.01), CREAM, 'satin', { y: 0.29, z: 0.012 }); k.add(bx(0.24, 0.03, 0.008), RED, 'satin', { y: 0.315, z: 0.029 }); k.add(bx(0.16, 0.022, 0.008), INK, 'satin', { y: 0.265, z: 0.029 });
  for (const [x, z, r] of [[-0.24, -0.16, 0.05], [0.25, -0.18, 0.04], [-0.27, 0.15, 0.03]]) k.add(sphere(r, 8, 6), LEAF, 'matte', { x, y: 0.06 + r * 0.5, z });
}

export function shopModel(i, owned) {
  const g = new THREE.Mesh(owned ? cachedGeo('hub_shop' + i, SHOP[i]) : cachedGeo('hub_lot', vacant), toyMat);
  g.castShadow = g.receiveShadow = true; return g;
}
