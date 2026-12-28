// 安全屋的家具与陈设。每个函数往传入的 Kit 里添零件（世界坐标），最后按角落合并成几个网格一起烤光。
import { box, cyl, lathe, quad, soft, sphere, taper, torus, tube } from '../art/kit.js';
import { ROOM, C } from './garageRoom.js';
import { bx } from './surfaces.js';

const HALF = Math.PI / 2, CR = '#fff3d2', BRASS = '#d9a03c', STEEL = '#aab6b4';
const mug = (k, x, y, z, c, ry = 0) => k.at({ x, y, z, ry }, (q) => { q.add(lathe([[0, 0], [0.055, 0], [0.062, 0.13], [0.054, 0.13], [0.048, 0.02], [0, 0.02]], 14, 0.005), c, 'gloss'); q.add(cyl(0.05, 0.05, 0.01, 12, 0), '#3a1f14', 'gloss', { y: 0.105 }); q.add(torus(0.036, 0.011, 5, 10, 4.2), c, 'gloss', { x: 0.07, y: 0.068, rz: -2.1 }); });
const papers = (k, x, y, z, ry, n = 4) => { for (let i = 0; i < n; i++) k.add(bx(0.3, 0.004, 0.42), i % 2 ? '#f4ead0' : '#e6dabb', 'matte', { x: x + i * 0.012, y: y + i * 0.004, z: z - i * 0.01, ry: ry + i * 0.13, ao: 0 }); };
/** 轮胎：胎面有花纹块，中间露出轮毂 */
const tire = (k, o, rim = true) => k.at(o, (q) => { q.add(lathe([[0.24, -0.13], [0.4, -0.13], [0.45, -0.08], [0.45, 0.08], [0.4, 0.13], [0.24, 0.13]], 28, 0.03, { closed: true }), '#2c2624', 'rubber'); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.2832; q.add(bx(0.05, 0.19, 0.05), '#25201f', 'rubber', { x: Math.sin(a) * 0.445, z: Math.cos(a) * 0.445, ry: a, ao: 0 }); } if (rim) { q.add(cyl(0.25, 0.25, 0.16, 20, 0.02), '#d8cfb8', 'gloss'); q.add(cyl(0.1, 0.08, 0.2, 14, 0.03), STEEL, 'chrome'); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.2832; q.add(cyl(0.022, 0.022, 0.18, 6), C.ink, 'metal', { x: Math.sin(a) * 0.16, z: Math.cos(a) * 0.16, ao: 0 }); } } });
/** 工业鹅颈壁灯，灯口朝下 */
export function gooseneck(k, x, y, z, ry, { reach = 0.62, c = C.tealD, r = 0.2 } = {}) {
  k.at({ x, y, z, ry }, (q) => { q.add(cyl(0.08, 0.08, 0.05, 14), c, 'paint', { z: 0.03, rx: HALF }); q.add(tube([[0, 0, 0.03], [0, 0.16, 0.2], [0, 0.17, reach * 0.75], [0, 0, reach]], 0.02, 14, 7), c, 'paint'); q.add(lathe([[0.03, 0.08], [r * 0.45, 0.04], [r, -0.1], [r + 0.004, -0.125], [r - 0.018, -0.125], [r * 0.4, 0.0], [0.02, 0.05]], 22, 0.004), c, 'paint', { y: -0.05, z: reach, rx: 0.28 }); q.add(sphere(0.06, 10, 8), '#ffd890', 'hot', { y: -0.12, z: reach - 0.02 }); });
}

/** 工作台：洞洞板、挂具、抽屉柜、台虎钳、台钻、零件盒 */
export function bench(k, z0) {
  k.at({ x: -ROOM.x, z: z0, ry: HALF }, (q) => {
    // 台面与台腿
    q.add(box(4.5, 0.13, 0.98, 0.025), '#b07a45', 'polished', { y: 0.95, z: 0.56 }); q.add(bx(4.5, 0.05, 0.05), C.iron, 'metal', { y: 0.93, z: 1.06 }); for (const x of [-2.1, -0.62, 0.62]) q.add(box(0.13, 0.89, 0.13, 0.02), C.woodD, 'wood', { x, y: 0.45, z: 0.92 }); q.add(box(2.75, 0.08, 0.7, 0.015), C.woodD, 'wood', { x: -0.72, y: 0.24, z: 0.55 });
    for (const [x, w, h, c] of [[-1.7, 0.5, 0.36, C.teal], [-1.12, 0.44, 0.3, '#b8863c'], [-0.1, 0.62, 0.42, C.red]]) { q.add(box(w, h, 0.42, 0.03), c, 'paint', { x, y: 0.28 + h / 2, z: 0.55 }); q.add(bx(w * 0.4, 0.04, 0.04), STEEL, 'chrome', { x, y: 0.28 + h * 0.75, z: 0.78 }); }
    // 红色工具柜：四层抽屉
    q.add(box(1.5, 0.86, 0.86, 0.035), '#c93a22', 'paint', { x: 1.45, y: 0.46, z: 0.54 }); for (let i = 0; i < 4; i++) { q.add(box(1.38, 0.17, 0.05, 0.018), '#dc4527', 'paint', { x: 1.45, y: 0.16 + i * 0.2, z: 0.975 }); q.add(cyl(0.016, 0.016, 1.0, 8), STEEL, 'chrome', { x: 1.45, y: 0.2 + i * 0.2, z: 1.03, rz: HALF }); }
    // 洞洞板
    q.add(bx(4.4, 1.72, 0.05), '#8f6238', 'wood', { y: 2.24, z: 0.05 }); q.both((r, s) => r.add(box(0.1, 1.86, 0.1, 0.015), C.woodD, 'wood', { x: s * 2.23, y: 2.24, z: 0.07 })); for (const y of [1.34, 3.14]) q.add(box(4.56, 0.1, 0.12, 0.015), C.woodD, 'wood', { y, z: 0.08 });
    for (let i = 0; i < 21; i++) for (let j = 0; j < 7; j++) q.add(quad(0.026, 0.026), '#3b2415', 'matte', { x: -2.05 + i * 0.205, y: 1.5 + j * 0.24, z: 0.077, ao: 0 });
    const hook = (x, y) => q.add(cyl(0.012, 0.012, 0.1, 5), STEEL, 'chrome', { x, y, z: 0.12, rx: HALF });
    const wrench = (x, y, s) => { hook(x, y + 0.42 * s); q.add(box(0.085 * s, 0.66 * s, 0.035, 0.014), STEEL, 'chrome', { x, y, z: 0.13 }); q.add(torus(0.095 * s, 0.036 * s, 6, 16), STEEL, 'chrome', { x, y: y + 0.4 * s, z: 0.13 }); q.add(torus(0.1 * s, 0.042 * s, 6, 12, 4.2), STEEL, 'chrome', { x, y: y - 0.4 * s, z: 0.13, rz: 2.62 }); };
    for (let i = 0; i < 5; i++) wrench(-1.98 + i * 0.235, 2.3 - i * 0.035, 1.05 - i * 0.12);
    q.add(cyl(0.028, 0.034, 0.74, 10), C.wood, 'polished', { x: -0.68, y: 2.12, z: 0.13 }); q.add(box(0.36, 0.13, 0.12, 0.03), STEEL, 'brushed', { x: -0.68, y: 2.52, z: 0.14 }); hook(-0.6, 2.42); hook(-0.76, 2.42); q.add(cyl(0.03, 0.036, 0.6, 10), C.red, 'paint', { x: -0.38, y: 2.08, z: 0.13 }); q.add(cyl(0.085, 0.085, 0.2, 14), C.ink, 'rubber', { x: -0.38, y: 2.42, z: 0.14, rz: HALF });
    q.both((r, s) => { r.add(box(0.075, 0.56, 0.05, 0.02), C.red, 'paint', { x: 0.1 + 0.1 * s, y: 1.86, z: 0.13, rz: -0.16 * s }); r.add(box(0.08, 0.34, 0.04, 0.015), STEEL, 'brushed', { x: 0.1 + 0.05 * s, y: 2.42, z: 0.13, rz: 0.2 * s }); }); q.add(cyl(0.075, 0.075, 0.08, 14), STEEL, 'chrome', { x: 0.1, y: 2.2, z: 0.13, rx: HALF });
    for (let i = 0; i < 5; i++) q.add(torus(0.27 - i * 0.012, 0.042, 7, 26), i % 2 ? '#e0bf82' : '#c9a464', 'fabric', { x: 0.74, y: 2.36, z: 0.13 + i * 0.045 }); q.add(torus(0.05, 0.02, 6, 12), STEEL, 'chrome', { x: 0.74, y: 2.02, z: 0.2 });
    q.add(bx(0.78, 0.22, 0.016), STEEL, 'chrome', { x: 1.5, y: 2.78, z: 0.12, rz: -0.06 }); q.add(box(0.26, 0.26, 0.06, 0.03), C.orange, 'gloss', { x: 1.02, y: 2.83, z: 0.12, rz: -0.06 });
    for (let i = 0; i < 6; i++) { q.add(cyl(0.022, 0.026, 0.13, 8), [C.red, C.gold, C.teal][i % 3], 'gloss', { x: 1.14 + i * 0.15, y: 2.42, z: 0.13 }); q.add(cyl(0.008, 0.008, 0.2 + (i % 3) * 0.05, 6), STEEL, 'chrome', { x: 1.14 + i * 0.15, y: 2.25, z: 0.13 }); }
    q.add(bx(1.05, 0.05, 0.2), C.woodD, 'wood', { x: 1.5, y: 1.72, z: 0.17 }); for (let i = 0; i < 5; i++) { q.add(cyl(0.075, 0.075, 0.19, 14), ['#c4552c', '#e0a840', '#2f7a74', '#7a2a35', '#d9c79a'][i], 'gloss', { x: 1.1 + i * 0.2, y: 1.84, z: 0.18 }); q.add(cyl(0.066, 0.066, 0.03, 14), STEEL, 'brushed', { x: 1.1 + i * 0.2, y: 1.95, z: 0.18 }); }
    // 台面上：台虎钳、台钻、小五金抽屉盒、图纸、面具草图
    q.add(box(0.3, 0.14, 0.26, 0.03), '#2f7a74', 'paint', { x: -1.95, y: 1.09, z: 0.74 }); q.add(box(0.13, 0.17, 0.32, 0.03), '#2f7a74', 'paint', { x: -2.05, y: 1.23, z: 0.74 }); q.add(box(0.1, 0.17, 0.32, 0.03), '#2f7a74', 'paint', { x: -1.82, y: 1.23, z: 0.74 }); q.add(cyl(0.022, 0.022, 0.34, 8), STEEL, 'chrome', { x: -1.66, y: 1.2, z: 0.74, rz: HALF }); q.add(cyl(0.012, 0.012, 0.3, 6), STEEL, 'chrome', { x: -1.5, y: 1.2, z: 0.74 });
    q.add(box(0.36, 0.05, 0.42, 0.015), C.iron, 'satin', { x: 0.5, y: 1.04, z: 0.5 }); q.add(cyl(0.035, 0.035, 0.78, 12), STEEL, 'chrome', { x: 0.5, y: 1.42, z: 0.36 }); q.add(box(0.24, 0.26, 0.46, 0.05), '#2f7a74', 'paint', { x: 0.5, y: 1.78, z: 0.5 }); q.add(cyl(0.035, 0.012, 0.24, 10), STEEL, 'chrome', { x: 0.5, y: 1.55, z: 0.62 }); for (let i = 0; i < 3; i++) q.add(cyl(0.01, 0.01, 0.3, 5), STEEL, 'chrome', { x: 0.64, y: 1.72, z: 0.6, rx: (i / 3) * Math.PI }); q.add(cyl(0.12, 0.12, 0.02, 20), STEEL, 'brushed', { x: 0.5, y: 1.2, z: 0.6 });
    q.add(box(0.72, 0.42, 0.24, 0.015), C.tealD, 'satin', { x: 1.62, y: 1.23, z: 0.28 }); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { q.add(bx(0.125, 0.115, 0.02), j === i % 3 ? '#e8c070' : '#cfd8cc', 'satin', { x: 1.34 + i * 0.14, y: 1.1 + j * 0.13, z: 0.405, ao: 0 }); q.add(sphere(0.012, 5, 4), C.ink, 'metal', { x: 1.34 + i * 0.14, y: 1.1 + j * 0.13, z: 0.42, ao: 0 }); }
    papers(q, -0.95, 1.02, 0.66, 0.2); q.add(cyl(0.045, 0.045, 0.62, 10), '#f4efe0', 'matte', { x: -0.4, y: 1.06, z: 0.8, rz: HALF, ry: 0.5 }); q.add(cyl(0.008, 0.008, 0.18, 6), C.gold, 'gloss', { x: -0.86, y: 1.045, z: 0.72, rz: HALF, ry: 0.7 }); mug(q, 0.02, 1.015, 0.82, C.cream, 0.8);
    // 台灯
    q.add(cyl(0.13, 0.15, 0.05, 18), C.gold, 'paint', { x: -1.3, y: 1.04, z: 0.36 }); q.add(tube([[-1.3, 1.05, 0.36], [-1.42, 1.38, 0.34], [-1.1, 1.66, 0.46]], 0.016, 12, 6), C.gold, 'paint'); q.add(lathe([[0.03, 0.12], [0.07, 0.06], [0.16, -0.05], [0.164, -0.075], [0.146, -0.075], [0.03, 0.08]], 18, 0.004), C.gold, 'paint', { x: -1.05, y: 1.64, z: 0.5, rz: 0.5, rx: 0.3 }); q.add(sphere(0.055, 9, 7), '#ffdc98', 'hot', { x: -1.02, y: 1.59, z: 0.52 });
    // 凳子
    q.add(cyl(0.21, 0.21, 0.07, 22, 0.025), C.red, 'leather', { x: -0.35, y: 0.68, z: 1.75 }); q.add(cyl(0.215, 0.215, 0.03, 22), STEEL, 'chrome', { x: -0.35, y: 0.64, z: 1.75 }); for (let i = 0; i < 4; i++) { const a = i * HALF + 0.5; q.add(cyl(0.016, 0.02, 0.66, 7), STEEL, 'chrome', { x: -0.35 + Math.cos(a) * 0.17, y: 0.32, z: 1.75 + Math.sin(a) * 0.17, rz: -Math.cos(a) * 0.12, rx: Math.sin(a) * 0.12 }); } q.add(torus(0.19, 0.012, 5, 20), STEEL, 'chrome', { x: -0.35, y: 0.26, z: 1.75, rx: HALF });
  });
  // 转角：油桶、油壶、轮胎堆、木箱
  k.at({ x: -8.85, z: -5.0 }, (q) => { q.add(lathe([[0, 0], [0.36, 0], [0.38, 0.05], [0.36, 0.1], [0.36, 0.34], [0.385, 0.38], [0.36, 0.42], [0.36, 0.68], [0.385, 0.72], [0.36, 0.76], [0.36, 1.0], [0.38, 1.04], [0.34, 1.06], [0.33, 1.03], [0, 1.03]], 26, 0.01), '#d9702a', 'paint'); q.add(cyl(0.05, 0.05, 0.05, 10), STEEL, 'metal', { x: 0.16, y: 1.06 }); q.add(bx(0.34, 0.24, 0.01), CR, 'matte', { y: 0.55, z: 0.375 }); });
  for (let i = 0; i < 3; i++) tire(k, { x: 1.4 + 0.02 * i, y: 0.14 + i * 0.27, z: -6.2, ry: i * 1.1 }, i === 2); tire(k, { x: 2.32, y: 0.46, z: -6.42, rx: HALF - 0.24, ry: 0 });
}

/** 休息角：长沙发、单椅、茶几、落地灯、边柜唱机、绿植、挂灯串 */
export function lounge(k, lx, lz) {
  const N = k.hi ? 3 : 2; // 软垫圆角的分段
  k.at({ x: -8.35, z: lz, ry: HALF }, (q) => { // 皮沙发，面朝 +X，拉扣靠背
    const L = '#b8552a', D = '#9a4220'; q.add(soft(3.3, 0.36, 1.05, 0.1), D, 'leather', { y: 0.32 });
    for (let i = 0; i < 6; i++) { q.add(soft(0.56, 0.86, 0.34, 0.15, N), L, 'leather', { x: -1.36 + i * 0.544, y: 0.86, z: -0.4, rx: -0.1 }); for (const y of [0.8, 1.05]) q.add(sphere(0.022, 6, 5), '#6e2d15', 'leather', { x: -1.09 + i * 0.544, y, z: -0.255, ao: 0 }); }
    q.both((r, s) => { r.add(soft(0.36, 0.62, 1.06, 0.16, N), L, 'leather', { x: 1.66 * s, y: 0.5 }); r.add(cyl(0.1, 0.1, 0.05, 14), D, 'leather', { x: 1.66 * s, y: 0.66, z: 0.52, rx: HALF }); r.add(cyl(0.045, 0.03, 0.16, 10), BRASS, 'brass', { x: 1.5 * s, y: 0.07, z: 0.42 }); });
    for (let i = -1; i <= 1; i++) q.add(soft(0.97, 0.22, 0.84, 0.09, N), '#cb6733', 'leather', { x: i * 0.985, y: 0.58, z: 0.07 });
    q.add(soft(0.5, 0.46, 0.18, 0.09, N), C.gold, 'velvet', { x: -1.18, y: 0.9, z: -0.1, rx: -0.3, rz: 0.22 }); q.add(soft(0.46, 0.42, 0.17, 0.09, N), C.teal, 'velvet', { x: 1.2, y: 0.88, z: -0.12, rx: -0.3, rz: -0.18 });
    q.add(soft(0.72, 0.06, 1.12, 0.03), '#e8d2a0', 'knit', { x: 0.52, y: 0.71, z: 0.04 }); q.add(soft(0.72, 0.5, 0.06, 0.03), '#e8d2a0', 'knit', { x: 0.52, y: 0.46, z: 0.58 }); for (const y of [0.32, 0.5]) q.add(bx(0.73, 0.05, 0.065), C.red, 'knit', { x: 0.52, y, z: 0.582 });
  });
  // 茶几：披萨盒、杯子、扑克筹码
  k.at({ x: lx + 0.25, z: lz }, (q) => {
    q.add(cyl(0.74, 0.74, 0.06, 40, 0.02), '#9c5f33', 'polished', { y: 0.45 }); q.add(torus(0.74, 0.022, 7, 44), BRASS, 'brass', { y: 0.45, rx: HALF }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; q.add(cyl(0.028, 0.02, 0.44, 8), C.ink, 'satin', { x: Math.cos(a) * 0.48, y: 0.21, z: Math.sin(a) * 0.48, rz: -Math.cos(a) * 0.25, rx: Math.sin(a) * 0.25 }); }
    q.add(bx(0.56, 0.045, 0.56), '#e6d2a4', 'matte', { x: 0.12, y: 0.505, z: 0.12, ry: 0.35 }); q.add(cyl(0.23, 0.23, 0.02, 24), '#d98a35', 'matte', { x: 0.12, y: 0.532, z: 0.12 }); q.add(cyl(0.2, 0.2, 0.022, 24), '#e9b84a', 'satin', { x: 0.12, y: 0.535, z: 0.12 }); for (let i = 0; i < 6; i++) q.add(cyl(0.032, 0.032, 0.02, 10), '#c23a22', 'satin', { x: 0.12 + Math.cos(i * 1.3) * (0.06 + (i % 3) * 0.045), y: 0.545, z: 0.12 + Math.sin(i * 1.3) * (0.06 + (i % 3) * 0.045), ao: 0 }); q.add(bx(0.56, 0.56, 0.03), '#e6d2a4', 'matte', { x: 0.02, y: 0.76, z: -0.17, ry: 0.35, rx: -0.35 });
    mug(q, -0.42, 0.48, 0.2, C.red, 2); mug(q, -0.28, 0.48, -0.36, C.cream, 1); mug(q, 0.5, 0.48, -0.32, C.teal, 0.2); for (let i = 0; i < 4; i++) q.add(cyl(0.04, 0.04, 0.03 + i * 0.012, 12, 0.004), [C.red, CR, C.teal, C.gold][i], 'gloss', { x: -0.5 + i * 0.075, y: 0.5 + i * 0.006, z: 0.02 - i * 0.05 }); for (let i = 0; i < 4; i++) q.add(bx(0.09, 0.004, 0.13), CR, 'satin', { x: -0.1 + i * 0.05, y: 0.484 + i * 0.003, z: -0.42 + i * 0.02, ry: -0.4 + i * 0.25, ao: 0 });
  });
  // 单人椅，靠点唱机那侧
  k.at({ x: -5.95, z: 1.15, ry: 0.28 }, (q) => { const c = '#2f7a74', d = '#235f5b'; q.add(soft(0.98, 0.34, 0.9, 0.1), d, 'velvet', { y: 0.36 }); q.add(soft(0.82, 0.2, 0.76, 0.09, N), c, 'velvet', { y: 0.58, z: 0.06 }); q.add(soft(0.98, 0.95, 0.26, 0.12, N), c, 'velvet', { y: 0.86, z: -0.4, rx: -0.14 }); q.both((r, s) => { r.add(soft(0.2, 0.42, 0.86, 0.09, N), c, 'velvet', { x: 0.5 * s, y: 0.62 }); for (const z of [-0.32, 0.34]) r.add(cyl(0.03, 0.018, 0.2, 8), BRASS, 'brass', { x: 0.38 * s, y: 0.1, z }); }); });
  // 落地灯
  k.at({ x: -8.95, z: 5.75 }, (q) => { q.add(cyl(0.24, 0.26, 0.05, 24), BRASS, 'brass', { y: 0.025 }); q.add(cyl(0.022, 0.022, 1.72, 10), BRASS, 'brass', { y: 0.88 }); q.add(lathe([[0.2, 0.44], [0.4, 0], [0.385, 0], [0.19, 0.43]], 26, 0.008), '#ffbe68', [0.8, 0, 0.75], { y: 1.62 }); for (const [y, r] of [[1.625, 0.402], [2.055, 0.203]]) q.add(torus(r, 0.012, 6, 28), C.red, 'fabric', { y, rx: HALF }); });
  // 唱机边柜
  k.at({ x: -9.0, z: 6.55, ry: HALF }, (q) => { q.add(box(0.95, 0.62, 0.55, 0.03), '#8c5630', 'polished', { y: 0.45 }); q.both((r, s) => r.add(bx(0.43, 0.5, 0.03), '#a66a3a', 'polished', { x: 0.23 * s, y: 0.45, z: 0.28 })); });
  // 龟背竹
  k.at({ x: -9.0, z: 0.98 }, (q) => { q.add(lathe([[0, 0], [0.2, 0], [0.26, 0.36], [0.29, 0.37], [0.29, 0.43], [0.23, 0.43], [0.22, 0.38], [0, 0.38]], 20, 0.012), '#e2c48c', 'gloss'); for (let i = 0; i < 9; i++) { const a = i * 2.4, h = 0.75 + (i % 4) * 0.22, r = 0.2 + (i % 3) * 0.12; q.add(tube([[0, 0.38, 0], [Math.cos(a) * r * 0.5, 0.38 + h * 0.6, Math.sin(a) * r * 0.5], [Math.cos(a) * r, 0.3 + h, Math.sin(a) * r]], 0.011, 8, 5), '#4b7a3c', 'satin'); q.add(sphere(1, k.hi ? 12 : 8, k.hi ? 6 : 4), i % 2 ? '#3d8a50' : '#2f7343', 'satin', { x: Math.cos(a) * (r + 0.14), y: 0.3 + h, z: Math.sin(a) * (r + 0.14), ry: -a, rz: -0.55, sx: 0.24, sy: 0.018, sz: 0.17 }); } });
  // 灯串：两道垂弧，暖黄小灯泡
  for (const [a, b, sag] of [[[-9.3, 4.55, 0.7], [-5.2, 5.2, 6.8], 0.9], [[-9.3, 4.7, -0.2], [-4.6, 5.25, 0.25], 0.7]]) { let px = null; for (let i = 0; i <= 15; i++) { const u = i / 15, p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * sag, a[2] + (b[2] - a[2]) * u]; if (px) k.add(tube([px, p], 0.009, 1, 4), C.ink, 'rubber'); px = p; if (i > 0 && i < 15) { k.add(cyl(0.02, 0.024, 0.06, 6), C.ink, 'rubber', { x: p[0], y: p[1] - 0.03, z: p[2] }); k.add(sphere(0.045, k.hi ? 8 : 6, k.hi ? 6 : 4), '#ffb650', [0.6, 0, 2.4], { x: p[0], y: p[1] - 0.09, z: p[2] }); } } }
}

/** 点唱机：拱顶木壳，发光彩管，里头转着黑胶。高约 1.75 */
export function jukebox(k, x, z, ry) {
  k.at({ x, z, ry }, (q) => {
    const W = 0.98, M = k.hi ? 46 : 30, R = k.hi ? 8 : 6, arch = (r, y0, n = 18) => { const p = [[-r, y0, 0]]; for (let i = 0; i <= n; i++) { const a = Math.PI - (i / n) * Math.PI; p.push([Math.cos(a) * r, 1.16 + Math.sin(a) * r, 0]); } p.push([r, y0, 0]); return p; };
    q.add(box(W, 1.16, 0.62, 0.05), '#7a3c22', 'polished', { y: 0.6 }); q.add(cyl(W / 2, W / 2, 0.62, 36, 0.04), '#7a3c22', 'polished', { y: 1.16, rx: HALF }); q.add(box(W + 0.08, 0.14, 0.68, 0.03), C.ink, 'gloss', { y: 0.07 });
    for (const [r, c, e, w] of [[0.425, '#ff7a1c', 1.5, 0.042], [0.335, '#ffc040', 1.35, 0.03], [0.375, '#ff3a18', 1.4, 0.026]]) q.add(tube(arch(r, 0.2), w, M, R), c, [0.5, 0, e], { z: 0.33 }); q.add(tube(arch(0.475, 0.16), 0.022, M, R), STEEL, 'chrome', { z: 0.335 });
    q.add(cyl(0.29, 0.29, 0.03, 32), '#2a1512', 'velvet', { y: 1.16, z: 0.315, rx: HALF }); q.add(bx(0.58, 0.32, 0.03), '#2a1512', 'velvet', { y: 1.0, z: 0.315 }); q.add(cyl(0.19, 0.19, 0.015, 30), '#1a1414', 'gloss', { y: 1.18, z: 0.345, rx: HALF }); q.add(cyl(0.062, 0.062, 0.02, 18), C.red, 'gloss', { y: 1.18, z: 0.35, rx: HALF }); q.add(tube([[0.24, 1.36, 0.35], [0.2, 1.22, 0.37], [0.1, 1.2, 0.37]], 0.01, 8, 5), STEEL, 'chrome');
    q.add(box(0.6, 0.17, 0.06, 0.015), '#ffe2a8', 'warm', { y: 0.76, z: 0.34, rx: -0.25 }); for (let i = 0; i < 10; i++) q.add(bx(0.045, 0.05, 0.04), i % 3 ? CR : C.red, 'gloss', { x: -0.25 + i * 0.055, y: 0.655, z: 0.36, ao: 0 });
    q.add(bx(0.56, 0.4, 0.03), '#3a1c14', 'fabric', { y: 0.38, z: 0.325 }); for (let i = 0; i < 7; i++) q.add(bx(0.02, 0.4, 0.03), BRASS, 'brass', { x: -0.24 + i * 0.08, y: 0.38, z: 0.345 }); q.add(cyl(0.09, 0.09, 0.03, 20), C.red, 'gloss', { y: 0.38, z: 0.36, rx: HALF });
  });
}

/** 作战桌：摊开的蓝图、台灯、面包车模型、咖啡 */
export function planTable(k, x, z, ry) {
  k.at({ x, z, ry }, (q) => {
    q.add(box(2.1, 0.09, 1.25, 0.02), '#8c5630', 'polished', { y: 0.86 }); q.add(box(1.96, 0.12, 1.1, 0.015), C.woodD, 'wood', { y: 0.76 }); q.both((r, s) => { for (const zz of [-0.5, 0.5]) r.add(taper(0.13, 0.72, 0.13, 0.08, 0.08), C.woodD, 'wood', { x: s * 0.9, y: 0.36, z: zz, rx: Math.PI }); });
    papers(q, -0.82, 0.91, 0.36, 0.5, 3); mug(q, 0.86, 0.905, 0.42, C.gold, 1.2); q.add(cyl(0.05, 0.05, 0.75, 10), '#f2e6c8', 'matte', { x: 0.3, y: 0.955, z: -0.5, rz: HALF, ry: 0.12 }); q.add(cyl(0.05, 0.05, 0.6, 10), '#2b6a72', 'matte', { x: 0.42, y: 0.955, z: -0.4, rz: HALF, ry: -0.1 });
    // 小面包车、路障棋子
    q.at({ x: -0.32, y: 0.93, z: 0.12, ry: 0.9 }, (r) => { r.add(box(0.17, 0.12, 0.34, 0.03), C.red, 'paint', { y: 0.09 }); r.add(box(0.165, 0.09, 0.32, 0.03), CR, 'paint', { y: 0.17 }); r.both((p, s) => { for (const zz of [-0.1, 0.1]) p.add(cyl(0.035, 0.035, 0.03, 12), C.ink, 'rubber', { x: 0.085 * s, y: 0.035, z: zz, rz: HALF }); }); r.add(bx(0.13, 0.05, 0.01), '#8fcac4', 'gloss', { y: 0.18, z: 0.165 }); });
    for (const [px, pz, c] of [[0.12, -0.16, C.gold], [0.36, 0.08, C.gold], [0.2, 0.3, '#3b5a8a'], [-0.05, 0.38, '#3b5a8a']]) { q.add(cyl(0.04, 0.016, 0.11, 12), c, 'gloss', { x: px, y: 0.965, z: pz }); q.add(sphere(0.03, 10, 8), c, 'gloss', { x: px, y: 1.035, z: pz }); }
    // 绿罩银行灯
    q.at({ x: -0.72, y: 0.905, z: -0.28, ry: 0.35 }, (r) => { r.add(box(0.26, 0.03, 0.17, 0.012), BRASS, 'brass', { y: 0.015 }); r.add(cyl(0.014, 0.014, 0.36, 8), BRASS, 'brass', { y: 0.2, z: -0.04 }); r.add(lathe([[0.1, 0], [0.09, 0.05], [0.05, 0.085], [0, 0.095], [0, 0.085], [0.05, 0.07], [0.08, 0.04], [0.085, 0]], 14, 0.004, { arc: Math.PI * 2 }), '#1f8a62', [0.18, 0, 0.35], { y: 0.36, sx: 2.1 }); r.add(cyl(0.02, 0.02, 0.26, 8), '#ffe0a0', 'hot', { y: 0.36, rz: HALF }); });
  });
}

/** 入案墙前的布置：转台、三脚架上的老式闪光相机、立式泛光灯 */
export function mugProps(k, x, z) {
  k.add(cyl(0.78, 0.84, 0.13, 40, 0.03), '#2f2320', 'gloss', { x, y: 0.065, z }); k.add(torus(0.77, 0.022, 7, 48), BRASS, 'brass', { x, y: 0.13, z, rx: HALF }); k.add(cyl(0.66, 0.66, 0.015, 40, 0.004), '#c9a066', 'rubber', { x, y: 0.137, z });
  k.at({ x: -5.2, z: -4.85, ry: Math.PI + 1.0 }, (q) => { for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; q.add(cyl(0.022, 0.015, 1.36, 8), C.wood, 'polished', { x: Math.cos(a) * 0.22, y: 0.64, z: Math.sin(a) * 0.22, rz: Math.cos(a) * 0.33, rx: -Math.sin(a) * 0.33 }); } q.add(box(0.34, 0.3, 0.2, 0.03), C.ink, 'leather', { y: 1.46 }); q.add(cyl(0.09, 0.1, 0.2, 20), BRASS, 'brass', { y: 1.46, z: 0.18, rx: HALF }); q.add(cyl(0.07, 0.07, 0.02, 18), '#24404a', 'glassy', { y: 1.46, z: 0.285, rx: HALF }); q.add(cyl(0.02, 0.02, 0.26, 7), STEEL, 'chrome', { x: 0.21, y: 1.56 }); q.add(lathe([[0.03, 0], [0.15, 0.09], [0.14, 0.095], [0.02, 0.02]], 22, 0.004), STEEL, 'chrome', { x: 0.21, y: 1.72, rx: HALF }); q.add(sphere(0.045, 8, 6), '#fff0cc', 'glow', { x: 0.21, y: 1.72, z: 0.06 }); });
}

/** 保险柜：门开着，里头发金光 */
export function safe(k) {
  k.at({ x: 8.72, z: 0.3, ry: -HALF + 0.72 }, (q) => {
    const T = '#24615d', D = '#1a4a48'; q.add(box(1.4, 0.14, 1.1, 0.03), D, 'paint', { y: 0.16 }); q.add(box(1.4, 0.14, 1.1, 0.03), T, 'paint', { y: 1.72 }); q.both((r, s) => { r.add(box(0.14, 1.5, 1.1, 0.03), T, 'paint', { x: s * 0.63, y: 0.94 }); for (const z of [-0.4, 0.4]) r.add(cyl(0.07, 0.07, 0.1, 12), C.iron, 'metal', { x: s * 0.5, y: 0.05, z }); }); q.add(bx(1.3, 1.5, 0.1), D, 'satin', { y: 0.94, z: -0.5 }); q.add(quad(1.12, 1.42), (_x, y) => (y > 1 ? '#6b4a1c' : '#c98a2a'), [0.6, 0, 0.8], { y: 0.94, z: -0.44, ao: 0 }); for (const y of [0.62, 1.12]) q.add(bx(1.14, 0.04, 0.9), STEEL, 'brushed', { y, z: -0.02 });
    for (let i = 0; i < 9; i++) q.add(taper(0.3, 0.09, 0.15, 0.25, 0.1, 0.012), '#ffc02c', 'gold', { x: -0.36 + (i % 3) * 0.34, y: 0.69 + Math.floor(i / 3) * 0.095, z: 0.12 + (i % 2) * 0.03, ry: (i % 2) * 0.05 }); for (let i = 0; i < 8; i++) q.add(box(0.26, 0.09, 0.14, 0.012), i % 3 ? '#6fbd78' : '#5fae6b', 'matte', { x: -0.4 + (i % 4) * 0.27, y: 1.19 + Math.floor(i / 4) * 0.095, z: 0.15, ry: ((i * 7) % 3) * 0.06 });
    q.at({ x: -0.7, y: 0.94, z: 0.55, ry: -1.9 }, (r) => { r.add(box(1.24, 1.5, 0.13, 0.035), T, 'paint', { x: 0.62 }); r.add(box(1.0, 1.26, 0.06, 0.02), '#2f7a74', 'paint', { x: 0.62, z: -0.07 }); r.add(cyl(0.2, 0.2, 0.05, 28), BRASS, 'brass', { x: 0.62, z: 0.09, rx: HALF }); r.add(cyl(0.05, 0.05, 0.12, 12), BRASS, 'brass', { x: 0.62, z: 0.13, rx: HALF }); for (let i = 0; i < 3; i++) r.add(cyl(0.02, 0.02, 0.52, 8), BRASS, 'brass', { x: 0.62, z: 0.17, rz: (i * Math.PI) / 3 }); for (const y of [-0.45, 0, 0.45]) r.add(cyl(0.035, 0.035, 0.14, 12), STEEL, 'chrome', { x: 1.24, y, rz: HALF }); });
  });
}
/** 点钞角：点钞机、钢桌、垫钱的木托盘 */
export function vaultCorner(k, px, pz) {
  // 点钞桌
  k.at({ x: 8.8, z: 5.6, ry: -HALF }, (q) => { q.add(box(1.3, 0.06, 0.72, 0.012), STEEL, 'brushed', { y: 0.86 }); q.both((r, s) => { for (const z of [-0.28, 0.28]) r.add(bx(0.05, 0.84, 0.05), C.iron, 'satin', { x: s * 0.58, y: 0.42, z }); }); q.add(bx(1.2, 0.03, 0.6), STEEL, 'brushed', { y: 0.26 });
    q.add(box(0.46, 0.24, 0.36, 0.05), CR, 'gloss', { x: -0.28, y: 1.01 }); q.add(box(0.36, 0.2, 0.05, 0.02), CR, 'gloss', { x: -0.28, y: 1.2, z: -0.14, rx: -0.35 }); q.add(bx(0.2, 0.07, 0.01), '#ffb240', 'glow', { x: -0.3, y: 1.05, z: 0.185, ao: 0 }); q.add(bx(0.26, 0.09, 0.13), '#6fbd78', 'matte', { x: -0.28, y: 1.16, z: -0.05, rx: 0.5 }); for (let i = 0; i < 7; i++) q.add(box(0.28, 0.09, 0.14, 0.012), i % 3 ? '#6fbd78' : '#5fae6b', 'matte', { x: 0.28 + (i % 2) * 0.02, y: 0.94 + i * 0.09, z: 0.05 - (i % 3) * 0.015, ry: (i % 3) * 0.08 }); for (let i = 0; i < 3; i++) q.add(box(0.42, 0.26, 0.4, 0.02), i % 2 ? '#c39a62' : '#b5884f', 'matte', { x: -0.4 + i * 0.44, y: 0.41, ry: i * 0.1 }); });
  // 现金堆底下的木托盘
  for (let i = 0; i < 10; i++) k.add(bx(3.5, 0.045, 0.24), i % 2 ? '#b98048' : '#a87040', 'wood', { x: px, y: 0.13, z: pz - 1.25 + i * 0.278 }); for (const s of [-1, 0, 1]) { k.add(bx(0.14, 0.1, 2.75), C.woodD, 'wood', { x: px + s * 1.6, y: 0.055, z: pz }); }
}

/** 散在各处的生活痕迹：小推车千斤顶、木箱、折梯、拖把桶、延长线 */
export function clutter(k) {
  k.at({ x: 3.4, z: -6.1, ry: 0.2 }, (q) => { for (const [x, y, s, r] of [[0, 0.42, 0.84, 0], [0.95, 0.36, 0.72, 0.3], [0.35, 1.14, 0.6, 0.4]]) q.at({ x, y, ry: r }, (p) => { p.add(bx(s - 0.06, s - 0.06, s - 0.06), '#8f5f35', 'wood'); for (const a of [-1, 1]) for (const b of [-1, 1]) { p.add(bx(s, 0.09, 0.06), '#c08a52', 'wood', { y: a * (s / 2 - 0.045), z: b * (s / 2 - 0.02) }); p.add(bx(0.06, 0.09, s), '#c08a52', 'wood', { y: a * (s / 2 - 0.045), x: b * (s / 2 - 0.02) }); p.add(bx(0.08, s, 0.08), '#b07a45', 'wood', { x: a * (s / 2 - 0.03), z: b * (s / 2 - 0.03) }); } }); });
  // 工具推车（照片板底下）
  k.at({ x: -3.0, z: -6.4, ry: 0.12 }, (q) => { for (const y of [0.22, 0.72]) q.add(box(0.72, 0.05, 0.46, 0.015), C.red, 'paint', { y }); q.both((r, s) => { for (const z of [-0.2, 0.2]) { r.add(cyl(0.016, 0.016, 0.74, 7), STEEL, 'chrome', { x: 0.33 * s, y: 0.42, z }); r.add(cyl(0.05, 0.05, 0.03, 12), C.ink, 'rubber', { x: 0.33 * s, y: 0.05, z, rx: HALF }); } }); q.add(tube([[0.33, 0.78, -0.2], [0.5, 0.92, -0.2], [0.5, 0.92, 0.2], [0.33, 0.78, 0.2]], 0.014, 14, 6), STEEL, 'chrome'); q.add(cyl(0.07, 0.07, 0.2, 14), C.gold, 'gloss', { x: -0.2, y: 0.84, z: 0.08 }); q.add(cyl(0.06, 0.06, 0.16, 14), C.teal, 'gloss', { x: -0.05, y: 0.82, z: -0.1 }); q.add(box(0.26, 0.09, 0.18, 0.02), C.ink, 'satin', { x: 0.17, y: 0.79, z: 0.04 }); q.add(soft(0.3, 0.05, 0.22, 0.02), '#c9b48a', 'fabric', { x: -0.05, y: 0.27, z: 0.05, ry: 0.3 }); });
  for (const [x, z] of [[-0.55, 4.6], [-1.35, 3.3]]) { k.add(bx(0.36, 0.04, 0.36), '#c9371c', 'rubber', { x, y: 0.02, z }); k.add(cyl(0.13, 0.03, 0.52, 18, 0.01), '#ff5a26', 'satin', { x, y: 0.3, z }); k.add(cyl(0.098, 0.075, 0.1, 18, 0.004), CR, 'satin', { x, y: 0.32, z, sx: 1.03, sz: 1.03 }); }
  k.add(tube([[-9.1, 0.02, -4.2], [-7.4, 0.02, -3.9], [-6.6, 0.02, -2.4], [-5.2, 0.02, -2.0], [-4.6, 0.02, -0.4], [-2.8, 0.02, 0.2], [-1.2, 0.02, 0.5]], 0.014, 60, 5), '#d9702a', 'rubber'); k.add(torus(0.2, 0.014, 5, 24), '#d9702a', 'rubber', { x: -1.2, y: 0.02, z: 0.72, rx: HALF }); k.add(torus(0.17, 0.014, 5, 24), '#d9702a', 'rubber', { x: -1.17, y: 0.04, z: 0.72, rx: HALF });
}
/** 翻车时主角坐着发愣的那只木箱（只在结算时露面） */
export const seatBox = (k) => k.at({ x: 4.15, z: 4.5, ry: 0.35 }, (q) => { q.add(box(0.62, 0.4, 0.5, 0.012), '#a8733f', 'wood', { y: 0.2 }); for (const y of [0.06, 0.34]) q.add(bx(0.66, 0.08, 0.54), '#c08a52', 'wood', { y }); });
