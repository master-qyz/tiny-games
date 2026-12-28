// 主角的行头（下）：背包、画筒、地牛、干扰器、外骨骼、背架、开锁器、玻璃刀、绞盘、钻机、闪光弹。
// 每件占身上一块固定的地方，十四件全挂满也不打架：背后 = 包（左画筒、右地牛、顶上雷达），头 = 目镜，肩 = 骨架与钻机（左），腰 = 护腰、绞盘（右）、陀螺臂（左前）。
import { detail, box, taper, soft, cyl, sphere, capsule, torus, tube, lathe, starPts } from './kit.js';
import { Loft, Ball, skin, decal, ellipse, pad, hoop, stitch, path } from './sculpt.js';
import { B, HY, INK, CREAM, RED, GOLD, TEAL, PI, H, wTorso } from './characterKit.js';
import { bodySurf, headBall, STEEL, IRON, ORANGE, AMBER, CYAN } from './characterOutfit.js';

const T = { bone: wTorso }, T0 = { bone: wTorso, ao: 0 }, RIG = { bone: B.rig }, RIG0 = { bone: B.rig, ao: 0 }, BAG = { bone: B.bag }, BAG0 = { bone: B.bag, ao: 0 };
/** 五种背包的外廓：hw 半宽、top 顶、z 中心、back 背面。画筒、地牛、天线都按它定位 */
export const PACK = [
  { hw: 0.17, top: 1.0, z: -0.28, back: -0.42 }, { hw: 0.205, top: 1.06, z: -0.292, back: -0.45 }, { hw: 0.245, top: 1.14, z: -0.315, back: -0.49 }, { hw: 0.285, top: 1.2, z: -0.335, back: -0.54 }, { hw: 0.29, top: 1.16, z: -0.355, back: -0.545 },
];
/** 天线杆偏左立着，右肩要留给扛的麻袋 */
export const MAST = 0.12;
/** 背包鼓起来的幅度：[空时宽, 满时宽, 高, 高, 厚, 厚]。金库包是铁的，只微微一胀 */
export const FILL = [[0.72, 1.1, 0.78, 1.06, 0.66, 1.2], [0.8, 1.1, 0.86, 1.05, 0.72, 1.22], [0.88, 1.09, 0.92, 1.04, 0.8, 1.2], [0.9, 1.06, 0.93, 1.04, 0.82, 1.16], [0.98, 1.02, 0.98, 1.03, 0.98, 1.03]];
/** 钞票从哪儿冒出来（同时是缩放中心） */
export const CASH_AT = [[0, 0.98, -0.27], [0, 1.02, -0.27], [0, 1.06, -0.3], [0, 1.08, -0.31], [0, 1.1, -0.33]];

// ---------------------------------------------------------------- 背包
export function backpack(k, { lv, st }) {
  [sack, canvas, alpine, frame, vaultPack][st](k, lv);
  // 冒出来的钞票
  const [, y, z] = CASH_AT[st], m = { bone: B.bagTop }, w = [0.75, 0.95, 1.1, 1.2, 1.25][st], row = st > 2 ? [[-0.13, 0.03, 0.2, 0.03], [-0.045, 0.07, -0.08, -0.02], [0.05, 0.05, 0.1, 0.03], [0.135, 0.03, -0.24, 0], [0, 0.0, 0.05, 0.09]] : [[-0.1, 0.02, 0.3, 0.02], [0.0, 0.055, -0.1, -0.03], [0.1, 0.02, -0.38, 0.01], [-0.02, 0.0, 0.12, 0.05]];
  row.forEach(([x, dy, rz, dz], i) => k.at({ x: x * w, y: y + 0.08 + dy, z: z + dz, rz, rx: 0.12 * (i - 1) }, () => { k.add(box(0.15, 0.19, 0.036, 0.008), i & 1 ? '#6fbd78' : '#82cb88', 'matte', m); if (detail.lite < 2) k.add(box(0.1, 0.13, 0.04, 0), '#a9dba4', 'matte', { ...m, ao: 0 }); k.add(box(0.156, 0.045, 0.042, 0), CREAM, 'matte', m); }));
}
/** 没买背包：打着补丁的抽绳布袋 */
function sack(k) {
  const S = new Loft([[0.64, 0.05, 0.04], [0.65, 0.12, 0.09], [0.71, 0.168, 0.135], [0.8, 0.175, 0.142], [0.89, 0.145, 0.115], [0.95, 0.075, 0.062], [0.975, 0.066, 0.055], [1.01, 0.115, 0.095], [1.03, 0.13, 0.11], [1.015, 0.08, 0.07]], (a, v) => 1 + 0.035 * Math.sin(a * 7) * v);
  k.at({ z: -0.275, ry: PI }, (q) => { skin(q, S, '#e6d3a8', 'cloth', { na: 18, nv: 10, ...BAG }); q.add(torus(0.074, 0.018, 5, 14), '#a86f36', 'fabric', { y: 0.962, rx: H, sy: 0.85, ...BAG }); q.add(decal(S, 0.25, S.vy(0.77), pad(0.13, 0.12, 0.012), { t: 0.006, rot: 0.2 }), '#c1543a', 'fabric', BAG0); q.add(stitch(S, path([-0.3, S.vy(0.83)], [0.75, S.vy(0.85)]), 6, { h: 0.01 }), CREAM, 'matte', BAG0); });
}
/** 帆布双肩包：卡其帆布、皮扣、红星布标 */
function canvas(k, lv) {
  const Y = 0.605, z = 1 + (lv - 1) * 0.035, col = '#d6a24c', dark = '#9a6c2c', flap = '#e8bd6a', strap = '#7a4526';
  const S = new Loft([[Y, 0.12, 0.08, 0, 0, 2.6], [Y + 0.012, 0.19, 0.12, 0, 0, 2.8], [Y + 0.09, 0.212, 0.142, 0, 0, 3], [Y + 0.24, 0.205, 0.138, 0, 0.004, 3], [Y + 0.36, 0.186, 0.122, 0, 0.012, 2.8], [Y + 0.42, 0.17, 0.108, 0, 0.018, 2.6], [Y + 0.435, 0.15, 0.09, 0, 0.018, 2.4]]);
  k.at({ z: -0.292, ry: PI, sx: z, sz: z }, (q) => { // 正面朝后
    skin(q, S, col, 'cloth', { na: 20, nv: 7, ...BAG, zones: [{ v: [0, S.vy(Y + 0.075)], c: strap, s: 'leather' }] }); q.add(hoop(S, S.vy(Y + 0.078), 0.006, { h: 0.001, n: 18, rad: 3 }), dark, 'cloth', BAG0);
    q.add(decal(S, 0, S.vy(Y + 0.165), pad(0.25, 0.15, 0.035, 3), { t: 0.034, dome: 0.018, rings: [0.5, 0.84, 0.95] }), flap, 'cloth', BAG); q.add(decal(S, 0, S.vy(Y + 0.225), pad(0.262, 0.062, 0.022, 3), { t: 0.05, dome: 0.004, rings: [0.6, 0.94] }), strap, 'leather', BAG); q.add(cyl(0.017, 0.017, 0.012, 12, 0.004), GOLD, 'gold', { y: Y + 0.214, z: 0.198, rx: H, ...BAG0 });
    if (lv > 1) q.both((e, s) => { e.add(soft(0.085, 0.19, 0.17, 0.035, 2), flap, 'cloth', { x: s * 0.225, y: Y + 0.14, z: 0.01, ...BAG }); e.add(box(0.095, 0.05, 0.18, 0.016), strap, 'leather', { x: s * 0.226, y: Y + 0.22, z: 0.01, ...BAG }); }); // 侧袋
    if (lv > 2) q.at({ x: -0.245, y: Y + 0.31, z: 0.03 }, () => { q.add(cyl(0.056, 0.056, 0.19, 12, 0.02), RED, 'paint', BAG); q.add(cyl(0.028, 0.028, 0.05, 8, 0.006), STEEL, 'chrome', { y: 0.115, ...BAG0 }); q.add(torus(0.058, 0.008, 4, 12), CREAM, 'satin', { rx: H, ...BAG0 }); }); // 水壶
    const F = new Loft([[Y + 0.32, 0.206, 0.146, 0, 0.012, 2.8], [Y + 0.33, 0.214, 0.153, 0, 0.012, 2.8], [Y + 0.4, 0.207, 0.147, 0, 0.012, 2.7], [Y + 0.448, 0.172, 0.118, 0, 0.012, 2.5], [Y + 0.468, 0.1, 0.066, 0, 0.012, 2.2], [Y + 0.472, 0.0005, 0.0005, 0, 0.012]]);
    skin(q, F, flap, 'cloth', { na: 20, nv: 6, ...BAG, zones: [{ v: [0, 0.2], c: strap, s: 'leather' }] }); q.add(stitch(F, path([-PI, 0.27], [PI, 0.27]), 28, { w: 0.005 }), CREAM, 'matte', BAG0);
    q.both((e, s) => { const X = 0.098 * s; e.add(tube([[X, Y + 0.468, 0.02], [X, Y + 0.446, 0.115], [X, Y + 0.385, 0.166], [X, Y + 0.31, 0.176], [X, Y + 0.255, 0.182]], 0.019, 9, 5), strap, 'leather', BAG); e.add(torus(0.024, 0.0065, 5, 10), GOLD, 'gold', { x: X, y: Y + 0.318, z: 0.196, ...BAG0 }); });
    q.add(decal(F, 0, 0.45, ellipse(0.036, 0.036, 16), { t: 0.006, da: 0.2 }), CREAM, 'fabric', BAG0); q.add(decal(F, 0, 0.45, starPts(0.026, 0.012), { t: 0.004, h: 0.006, da: 0.2, rings: [0.9] }), RED, 'fabric', BAG0);
  });
}
/** 登山大包：青绿高筒、橙色顶盖，往上捆睡袋、挂侧包和绳子 */
function alpine(k, lv) {
  const Y = 0.57, c = '#16877d', g = '#0f5a55', o = '#ff8420', S = new Loft([[Y, 0.13, 0.08, 0, 0, 2.6], [Y + 0.015, 0.215, 0.13, 0, 0, 2.9], [Y + 0.12, 0.238, 0.165, 0, 0, 3], [Y + 0.32, 0.23, 0.16, 0, 0.004, 3], [Y + 0.46, 0.21, 0.142, 0, 0.012, 2.8], [Y + 0.5, 0.18, 0.115, 0, 0.018, 2.5]]);
  k.at({ z: -0.315, ry: PI }, (q) => {
    skin(q, S, c, 'cloth', { na: 20, nv: 7, ...BAG, zones: [{ v: [0, S.vy(Y + 0.1)], c: g }, { a: [-0.09, 0.09], v: [0, 2], c: CREAM }] });
    q.add(decal(S, 0, S.vy(Y + 0.19), pad(0.32, 0.23, 0.05, 3), { t: 0.045, dome: 0.025, rings: [0.5, 0.84, 0.95] }), o, 'cloth', BAG); q.add(box(0.27, 0.022, 0.02, 0.006), CREAM, 'fabric', { y: Y + 0.265, z: 0.222, ...BAG0 }); q.add(decal(S, 0, S.vy(Y + 0.16), starPts(0.05, 0.023), { t: 0.004, h: 0.072, rings: [0.9] }), CREAM, 'fabric', BAG0);
    skin(q, new Loft([[Y + 0.44, 0.226, 0.164, 0, 0.012, 2.8], [Y + 0.452, 0.238, 0.174, 0, 0.012, 2.8], [Y + 0.51, 0.228, 0.164, 0, 0.012, 2.7], [Y + 0.555, 0.17, 0.115, 0, 0.012, 2.4], [Y + 0.565, 0.0005, 0.0005, 0, 0.012]]), o, 'cloth', { na: 20, nv: 6, ...BAG, zones: [{ v: [0, 0.24], c: INK }] });
    q.both((e, s) => e.add(tube([[0.13 * s, Y + 0.55, 0.05], [0.13 * s, Y + 0.51, 0.168], [0.13 * s, Y + 0.4, 0.2], [0.13 * s, Y + 0.3, 0.2]], 0.017, 7, 4), INK, 'fabric', BAG));
    if (lv > 5) q.both((e, s) => { e.add(soft(0.11, 0.3, 0.2, 0.05, 2), o, 'cloth', { x: 0.272 * s, y: Y + 0.17, z: 0.0, ...BAG }); e.add(box(0.12, 0.034, 0.21, 0.01), INK, 'fabric', { x: 0.274 * s, y: Y + 0.24, z: 0, ...BAG0 }); }); // 侧挂包
    if (lv > 6) q.at({ x: -0.19, y: Y + 0.38, z: 0.21, rx: 0.12 }, () => { for (let i = 0; i < 3; i++) q.add(torus(0.095 - i * 0.004, 0.02, 5, 16), i & 1 ? RED : '#ffd23a', 'fabric', { z: i * 0.026, ...BAG }); }); // 一盘绳子
  });
  if (lv > 4) k.at({ y: 1.185, z: -0.42 }, (q) => { q.add(cyl(0.088, 0.088, 0.54, 14, 0.02), '#ffd23a', 'fabric', { rz: H, ...BAG }); q.both((e, s) => { e.add(cyl(0.06, 0.06, 0.02, 12, 0), '#e0932a', 'fabric', { x: s * 0.268, rz: H, ...BAG0 }); e.add(cyl(0.028, 0.028, 0.024, 8, 0), CREAM, 'fabric', { x: s * 0.27, rz: H, ...BAG0 }); e.add(torus(0.09, 0.014, 4, 14), INK, 'leather', { x: s * 0.14, ry: H, ...BAG0 }); }); }); // 睡袋卷
}
/** 钢架行囊：外露钢架，红色大包，往下加钱箱、往上架木箱、挂马灯 */
function frame(k, lv) {
  const red = '#d63a22', dk = '#8f2114', X = 0.272, zb = -0.5, f = (pts, r = 0.021, n = 12) => k.add(tube(pts, r, n, 7), STEEL, 'chrome', RIG), S = new Loft([[0.6, 0.15, 0.09, 0, 0, 2.7], [0.615, 0.232, 0.142, 0, 0, 3], [0.74, 0.25, 0.172, 0, 0, 3.1], [0.93, 0.245, 0.168, 0, 0, 3.1], [1.07, 0.22, 0.145, 0, 0, 2.9], [1.115, 0.15, 0.09, 0, 0, 2.5], [1.12, 0.0005, 0.0005]]);
  k.at({ z: -0.335, ry: PI }, (q) => { skin(q, S, red, 'cloth', { na: 20, nv: 8, ...BAG, zones: [{ v: [S.vy(1.0), 2], c: dk }] }); q.both((e, s) => e.add(decal(S, s * 0.62, S.vy(0.8), pad(0.13, 0.17, 0.03, 2), { t: 0.035, dome: 0.012 }), dk, 'cloth', BAG)); q.add(decal(S, 0, S.vy(0.83), ellipse(0.075, 0.075, 18), { t: 0.02, da: 0.3 }), CREAM, 'fabric', BAG0); q.add(decal(S, 0, S.vy(0.83), starPts(0.055, 0.026), { t: 0.006, h: 0.02, da: 0.3, rings: [0.9] }), red, 'fabric', BAG0); });
  f([[-X, 0.52, -0.2], [-X, 0.6, zb], [-X, 1.0, zb - 0.02], [-X, 1.22, zb], [-X * 0.8, 1.31, zb], [0, 1.33, zb], [X * 0.8, 1.31, zb], [X, 1.22, zb], [X, 1.0, zb - 0.02], [X, 0.6, zb], [X, 0.52, -0.2]], 0.024, 30);
  for (const y of [0.62, 1.05]) { f([[-X, y, zb], [X, y, zb]], 0.018, 2); for (const s of [-1, 1]) k.add(sphere(0.034, 8, 6), ORANGE, 'paint', { x: X * s, y, z: zb, ...RIG0 }); }
  k.both((q, s) => q.add(tube([[0.16 * s, 1.12, -0.3], [0.165 * s, 1.08, zb + 0.02], [0.165 * s, 0.9, zb - 0.03], [0.165 * s, 0.68, zb - 0.02], [0.16 * s, 0.61, -0.4]], 0.02, 10, 4), INK, 'leather', RIG));
  if (lv > 8) k.at({ y: 0.545, z: -0.4 }, (q) => { q.add(box(0.46, 0.13, 0.22, 0.018), '#3f6f6b', 'paint', RIG); q.add(box(0.47, 0.024, 0.23, 0.006), GOLD, 'gold', { y: 0.03, ...RIG0 }); q.add(cyl(0.032, 0.032, 0.02, 10, 0.004), GOLD, 'gold', { z: -0.115, y: -0.01, rx: H, ...RIG0 }); }); // 底下的钱箱
  if (lv > 9) k.at({ y: 1.24, z: -0.4 }, (q) => { q.add(box(0.44, 0.17, 0.2, 0.012), '#b97a3e', 'wood', RIG); for (const y of [-0.05, 0.05]) q.add(box(0.455, 0.036, 0.215, 0.006), '#8a5426', 'wood', { y, ...RIG }); for (let i = 0; i < 3; i++) q.add(taper(0.12, 0.06, 0.15, 0.1, 0.12, 0.008), '#ffc02c', 'gold', { x: -0.13 + i * 0.13, y: 0.105, ry: 0.06 * (i - 1), ...RIG0 }); }); // 架上一箱金条
  if (lv > 10) k.at({ x: -X - 0.045, y: 1.12, z: zb - 0.035 }, (q) => { q.add(cyl(0.05, 0.05, 0.024, 10, 0.005), IRON, 'metal', { y: 0.075, ...RIG }); q.add(cyl(0.04, 0.047, 0.11, 10, 0.01), '#ffca5a', 'glow', RIG0); q.add(cyl(0.056, 0.056, 0.026, 10, 0.005), IRON, 'metal', { y: -0.07, ...RIG }); q.add(torus(0.04, 0.008, 4, 10), IRON, 'metal', { y: 0.105, ...RIG0 }); }); // 马灯
}
/** 移动金库包：背着一只带轮子的保险柜，圆门、转盘、金包边 */
function vaultPack(k) {
  const c = '#1c6a66', d = '#114845', w = 0.54, h = 0.52, y = 0.86;
  k.at({ z: -0.355 }, (q) => {
    q.add(box(w, h, 0.33, 0.045), c, 'paint', { y, ...BAG }); for (const s of [-1, 1]) for (const t of [-1, 1]) q.add(soft(0.1, 0.1, 0.35, 0.03, 1), GOLD, 'gold', { x: s * (w / 2 - 0.035), y: y + t * (h / 2 - 0.035), ...BAG }); // 金包角
    q.add(box(w + 0.012, 0.03, 0.342, 0.008), '#ffb726', 'gold', { y: y + 0.165, ...BAG0 }); q.add(box(w + 0.012, 0.03, 0.342, 0.008), '#ffb726', 'gold', { y: y - 0.165, ...BAG0 });
    q.at({ y, z: -0.165, rx: -H }, () => { // 圆门朝后（局部 +Y 朝外）
      q.add(cyl(0.205, 0.2, 0.05, 26, 0.012), '#ffb726', 'gold', { y: 0.01, ...BAG }); q.add(cyl(0.17, 0.162, 0.05, 24, 0.01), '#dfe6e0', 'brushed', { y: 0.035, ...BAG }); q.add(cyl(0.1, 0.094, 0.03, 18, 0.006), d, 'paint', { y: 0.062, ...BAG0 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI + 0.39; q.add(cyl(0.015, 0.012, 0.02, 6, 0), IRON, 'metal', { x: Math.cos(a) * 0.136, z: Math.sin(a) * 0.136, y: 0.064, ...BAG0 }); }
      q.add(torus(0.078, 0.014, 6, 18), RED, 'paint', { y: 0.105, rx: H, ...BAG0 }); for (let i = 0; i < 3; i++) q.add(cyl(0.0105, 0.0105, 0.17, 6, 0), '#ffd870', 'gold', { y: 0.103, rz: H, ry: (i / 3) * PI, ...BAG0 }); q.add(cyl(0.026, 0.02, 0.05, 10, 0.006), '#ffd870', 'gold', { y: 0.095, ...BAG0 });
    });
    q.both((e, s) => { e.add(box(0.03, 0.05, 0.05, 0.008), '#ffd870', 'gold', { x: -0.2, y: y + s * 0.085, z: -0.185, ...BAG0 }); for (const zz of [-0.12, 0.12]) { e.add(cyl(0.062, 0.062, 0.05, 12, 0.01), INK, 'rubber', { x: s * 0.2, y: y - h / 2 - 0.03, z: zz, rz: H, ...BAG }); e.add(cyl(0.026, 0.026, 0.056, 8, 0), GOLD, 'gold', { x: s * 0.2, y: y - h / 2 - 0.03, z: zz, rz: H, ...BAG0 }); } for (let i = 0; i < 3; i++) e.add(box(0.012, 0.025, 0.15, 0), AMBER, 'glow', { x: s * (w / 2 + 0.003), y: y - 0.05 + i * 0.05, ...BAG0 }); });
    q.add(box(0.36, 0.02, 0.2, 0.004), '#0c1f1e', 'matte', { y: y + h / 2 + 0.002, z: 0.02, ...BAG0 }); q.add(box(0.4, 0.03, 0.24, 0.01), c, 'paint', { y: y + h / 2 + 0.1, z: -0.12, rx: -1.05, ...BAG }); // 掀开的顶盖
  });
}

// ---------------------------------------------------------------- 背带、背架、陀螺臂
export function straps(k, { v, st }) {
  const S = bodySurf(v), c = ['#a86f36', '#7a4526', INK, INK, '#5c0e12'][st], r = [0.013, 0.021, 0.026, 0.028, 0.03][st], y = (h) => S.vy(h);
  k.both((q, s) => { q.add(tube([[0.12 * s, 1.02, -0.18], [0.145 * s, 1.092, -0.04], ...[[0.62, 1.0], [0.58, 0.9], [0.74, 0.77], [1.15, 0.69], [1.7, 0.665]].map(([a, h]) => S.at(a * s, y(h), 0.008).toArray())], r, 16, 5), c, st ? 'leather' : 'fabric', T); if (st) q.add(decal(S, 0.6 * s, y(0.86), pad(0.07, 0.045, 0.008), { t: 0.012, h: 0.022 }), GOLD, 'gold', T0); });
}
export function harness(k, { lv, v, flash }) {
  const S = bodySurf(v), y = (h) => S.vy(h), c = v === 4 ? '#5c0e12' : v === 3 ? ORANGE : '#ffd02e', st = lv > 7 ? 3 : lv > 3 ? 2 : 1, up = lv > 5;
  k.both((q, s) => { q.add(tube([[0.12 * s, 1.0, -0.19], [0.15 * s, 1.1, -0.05], ...[[0.6, 1.01], [0.36, 0.95], [0, 0.865], [-0.42, 0.775], [-0.95, 0.7], [-1.7, 0.665]].map(([a, h]) => S.at(a * s, y(h), 0.009).toArray())], 0.027, 20, 5), c, 'leather', T); if (lv > 2) q.add(capsule(0.062, 0.15, 2, 8), v === 4 ? '#8e1b1a' : ORANGE, 'leather', { x: 0.17 * s, y: 1.095, z: 0.02, rx: H - 0.1, sx: 1.45, sz: 0.8, ...T }); });
  if (lv > 1 && flash < 3) k.at({ y: 0.865, z: S.at(0, y(0.865), 0.03).z }, (q) => { q.add(torus(0.055, 0.016, 6, 16), GOLD, 'gold', T0); q.add(cyl(0.04, 0.04, 0.018, 12, 0.004), v === 4 ? '#5c0e12' : INK, 'leather', { rx: H, ...T0 }); });
  if (st < 2) return;
  // 护腰：宽腰封 + 金属框 + 侧板
  const V0 = y(0.6), V1 = y(0.72); skin(k, S, v === 4 ? '#5c0e12' : INK, 'leather', { na: 22, nv: 2, v0: V0, v1: V1, h: 0.022, ...T }); for (const h of [V0, V1]) k.add(hoop(S, h, 0.02, { h: 0.012, n: 22 }), up ? GOLD : STEEL, up ? 'gold' : 'chrome', T0);
  k.add(decal(S, 0, y(0.66), pad(0.15, 0.1, 0.02), { t: 0.022, h: 0.032 }), up ? GOLD : ORANGE, up ? 'gold' : 'paint', T0); k.add(decal(S, 0, y(0.66), pad(0.08, 0.05, 0.012), { t: 0.008, h: 0.054 }), up ? '#8e1b1a' : CREAM, 'paint', T0);
  k.both((q, s) => { q.add(soft(0.05, 0.15, 0.16, 0.022, 1), up ? '#ffb726' : STEEL, up ? 'gold' : 'brushed', { x: s * 0.268, y: 0.655, z: 0.03, ...T });
    if (lv > 4) q.add(soft(0.1, 0.11, 0.075, 0.025, 1), '#c9632e', 'leather', { x: s * 0.17, y: 0.65, z: 0.22, ry: s * 0.6, ...T });
    if (lv > 6) { const P = (h, d) => S.at(0.98 * s, y(h), d).toArray(), m = S.at(0.98 * s, y(0.84), 0.062); q.add(tube([P(0.7, 0.03), P(0.76, 0.06), P(0.9, 0.062), P(1.0, 0.045)], 0.023, 10, 7), STEEL, 'chrome', T); q.at({ x: m.x, y: m.y, z: m.z, rx: -0.12 }, () => { for (let i = 0; i < 4; i++) q.add(torus(0.036, 0.012, 5, 12), ORANGE, 'paint', { y: -0.045 + i * 0.03, rx: H, ...T0 }); }); for (const h of [0.71, 0.995]) { const j = S.at(0.98 * s, y(h), 0.045); q.add(sphere(0.036, 10, 8), GOLD, 'gold', { x: j.x, y: j.y, z: j.z, ...T0 }); } } }); // 胸前两侧的减震支杆，中段套着橙色弹簧
}
/** 陀螺稳定臂：静止时撇在左前方，抱金条时转到怀里从底下托住。挂在 gyro 骨骼上，按朝前的姿势建模 */
export function gyro(k) {
  const o = { bone: B.gyro }, o0 = { ...o, ao: 0 }, g = '#ffb726';
  k.add(cyl(0.05, 0.05, 0.09, 12, 0.01), g, 'gold', { x: 0.22, y: 0.66, z: 0.12, ...o }); k.add(tube([[0.22, 0.655, 0.13], [0.3, 0.6, 0.24], [0.27, 0.54, 0.36], [0.12, 0.545, 0.44], [0.0, 0.57, 0.46]], 0.026, 14, 7), STEEL, 'chrome', o); k.add(sphere(0.044, 10, 8), ORANGE, 'paint', { x: 0.285, y: 0.565, z: 0.32, ...o0 });
  k.at({ y: 0.6, z: 0.46 }, (q) => { q.add(sphere(0.062, 12, 9), CYAN, 'glow', o0); q.add(torus(0.1, 0.014, 6, 20), g, 'gold', { rx: H, ...o0 }); q.add(torus(0.085, 0.012, 6, 18), g, 'gold', { ry: 0.6, ...o0 }); q.add(cyl(0.105, 0.09, 0.022, 16, 0.005), INK, 'rubber', { y: 0.098, ...o }); q.add(torus(0.105, 0.01, 5, 18), ORANGE, 'paint', { y: 0.104, rx: H, ...o0 }); });
}

// ---------------------------------------------------------------- 背包两侧与顶上：画筒、地牛、干扰器
export function foam(k, { lv, st, pk }) {
  const M = PACK[pk], L = lv > 3 ? 0.74 + (lv - 4) * 0.07 : 0.56 + lv * 0.07, gold = lv > 5, r = st > 1 ? 0.068 : 0.064, one = (z, dy, c) => k.at({ x: M.hw + 0.085, y: 0.62 + L / 2 + dy, z, rz: -0.13 }, (q) => {
    q.add(cyl(r, r, L, 14, 0.004), c, 'satin', RIG); q.both((e, s) => { e.add(cyl(r + 0.012, r + 0.012, 0.075, 14, 0.014), gold ? '#ffb726' : RED, gold ? 'gold' : 'paint', { y: s * (L / 2 - 0.02), ...RIG }); if (lv > 2) e.add(torus(r + 0.004, 0.02, 5, 14), lv > 3 ? ORANGE : RED, 'rubber', { y: s * L * 0.2, rx: H, ...RIG }); }); if (lv > 1) q.add(cyl(r + 0.004, r + 0.004, 0.05, 14, 0), TEAL, 'satin', { ...RIG0 });
  });
  if (st > 1) { one(M.z - 0.08, 0.05, CREAM); one(M.z + 0.075, 0, '#f3c98a'); } else one(M.z, 0, CREAM);
  for (const y of [0.74, 0.92]) k.add(box(0.075, 0.045, st > 1 ? 0.24 : 0.12, 0.01), INK, 'leather', { x: M.hw + 0.015, y, z: M.z, ...RIG });
}
export function jack(k, { lv, st, pk }) {
  const M = PACK[pk], x = -(M.hw + 0.065), c = '#ffbf1f', w = lv > 1 ? 0.088 : 0.066, R = lv > 2 ? 0.098 : 0.046, L = 0.62 + (st > 1 ? 0.06 : 0);
  k.at({ x, y: 0.56, z: M.z, rz: 0.07 }, (q) => {
    q.both((e, s) => { e.add(box(0.05, L, w, 0.012), c, 'paint', { y: 0.06 + L / 2, z: s * 0.098, ...RIG }); e.add(taper(0.05, 0.08, w, 0.018, w * 0.6, 0.006), c, 'paint', { y: 0.1 + L, z: s * 0.098, ...RIG }); for (let i = 0; i < 2; i++) e.add(box(0.054, 0.035, w + 0.004, 0), INK, 'satin', { y: L - 0.02 - i * 0.075, z: s * 0.098, ...RIG0 }); e.add(cyl(R, R, 0.056, 14, 0.01), INK, 'rubber', { x: -0.016, y: 0.0, z: s * 0.115, rz: H, ...RIG }); e.add(cyl(R * 0.56, R * 0.56, 0.07, 10, 0), lv > 2 ? ORANGE : CREAM, 'satin', { x: -0.016, y: 0, z: s * 0.115, rz: H, ...RIG0 }); });
    q.add(box(0.075, 0.12, 0.3, 0.02), RED, 'paint', { y: 0.09, ...RIG }); const top = st > 1 ? 0.86 : 0.78;
    if (st > 1) for (const z of lv > 4 ? [-0.04, 0.04] : [0]) { q.add(cyl(0.034, 0.034, 0.34, 10, 0.006), lv > 4 ? '#2f8fd0' : RED, 'paint', { x: -0.045, y: 0.3, z, ...RIG }); q.add(cyl(0.017, 0.017, 0.22, 8, 0), STEEL, 'chrome', { x: -0.035, y: 0.56, z, ...RIG0 }); }
    q.add(tube([[-0.02, 0.12, 0], [-0.02, top - 0.1, 0], [-0.02, top - 0.06, 0.07], [-0.02, top, 0.075], [-0.02, top + 0.02, 0], [-0.02, top, -0.075], [-0.02, top - 0.06, -0.07], [-0.02, top - 0.1, 0]], 0.015, 26, 6), st > 1 ? '#e8b01c' : c, 'paint', RIG);
  });
}
export function jammer(k, { lv, st, pk }) {
  if (st < 3) { // 右耳上的通讯耳机
    const o = { bone: B.head }, o0 = { bone: B.head, ao: 0 };
    k.at({ x: -0.33, y: HY - 0.02, z: -0.03 }, (q) => { q.add(cyl(0.088, 0.1, 0.07, 16, 0.014), INK, 'satin', { rz: H, ...o }); q.add(cyl(0.06, 0.06, 0.02, 14, 0.004), ORANGE, 'paint', { x: -0.042, rz: H, ...o0 }); if (st < 2) for (const [z, l] of lv > 2 ? [[-0.03, 0.56], [0.07, 0.38]] : [[0, 0.2 + lv * 0.17]]) { q.add(tube([[-0.03, 0.06, z], [-0.075, 0.06 + l, z - 0.02]], 0.015, 2, 6), STEEL, 'chrome', o0); if (lv > 1) q.add(cyl(0.026, 0.026, 0.06, 8, 0.006), ORANGE, 'paint', { x: -0.055, y: 0.06 + l * 0.5, z: z - 0.01, rz: 0.1, ...o0 }); q.add(sphere(0.052, 10, 8), RED, 'glow', { x: -0.077, y: 0.09 + l, z: z - 0.02, ...o0 }); } if (lv > 2) { q.add(tube([[-0.01, -0.07, 0.03], [0.04, -0.13, 0.18], [0.14, -0.15, 0.31]], 0.011, 8, 5), INK, 'satin', o0); q.add(sphere(0.026, 8, 6), ORANGE, 'paint', { x: 0.15, y: -0.15, z: 0.32, ...o0 }); } });
    if (st < 2) return;
  }
  // 包后立杆，上面是天线排或雷达
  const M = PACK[pk], zb = M.back - 0.005, y0 = M.top - 0.12, y1 = 1.36, mx = MAST; k.add(cyl(0.024, 0.024, y1 - y0, 8, 0), STEEL, 'chrome', { x: mx, y: (y0 + y1) / 2, z: zb, ...RIG }); k.add(box(0.1, 0.09, 0.06, 0.012), INK, 'satin', { x: mx, y: y0, z: zb, ...RIG });
  if (st === 2) k.at({ x: mx, y: y1, z: zb }, (q) => { const n = lv - 2, w = 0.12 + n * 0.055; q.add(box(w, 0.1, 0.075, 0.014), '#e4ebe2', 'satin', RIG); q.add(box(w - 0.05, 0.022, 0.08, 0), CYAN, 'glow', { y: -0.012, ...RIG0 }); for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.2, X = (i - (n - 1) / 2) * 0.062; q.at({ x: X, y: 0.04, rz: -a }, () => { q.add(cyl(0.024, 0.027, 0.42, 8, 0.008), INK, 'rubber', { y: 0.22, ...RIG }); q.add(cyl(0.03, 0.03, 0.045, 8, 0.008), ORANGE, 'paint', { y: 0.42, ...RIG0 }); }); } });
  else { const o = { bone: B.dish }, o0 = { bone: B.dish, ao: 0 }, R = lv > 9 ? 0.27 : lv > 8 ? 0.24 : 0.2, g = lv > 9; k.at({ x: mx, y: y1 + 0.04, z: zb }, (q) => { q.add(cyl(0.052, 0.06, 0.08, 12, 0.012), g ? '#ffb726' : INK, g ? 'gold' : 'satin', o); q.at({ y: 0.16, rx: -1.05 }, () => { q.add(lathe([[0, -0.05], [R * 0.5, -0.035], [R * 0.85, 0.02], [R, 0.075], [R * 0.95, 0.078], [R * 0.78, 0.034], [R * 0.45, -0.012], [0, -0.022]], 20, 0, { smooth: true }), g ? '#ffc545' : '#eef2ea', g ? 'gold' : 'satin', o); q.add(torus(R, 0.016, 5, 20), g ? RED : ORANGE, 'paint', { y: 0.076, rx: H, ...o0 }); for (let i = 0; i < 3; i++) { const a = i * 2.094; q.add(tube([[Math.cos(a) * R * 0.75, 0.03, Math.sin(a) * R * 0.75], [0, 0.19, 0]], 0.009, 2, 5), STEEL, 'chrome', o0); } q.add(sphere(0.038, 10, 8), g ? '#ff7a2a' : CYAN, 'glow', { y: 0.19, ...o0 }); }); }); }
}

// ---------------------------------------------------------------- 外骨骼
export function exo(k, { lv, st }) {
  const gold = st === 4, full = st > 2, m1 = gold ? '#ffb726' : full ? '#e4ebe2' : STEEL, s1 = gold ? 'gold' : full ? 'paint' : 'brushed', rod = gold ? '#ffd870' : STEEL, rs = gold ? 'gold' : 'chrome', j = full ? CYAN : ORANGE, js = full ? 'glow' : 'paint', dk = gold ? '#5c0e12' : '#2f3a40', padC = gold ? '#b3221f' : full ? '#e4ebe2' : ORANGE;
  k.both((q, s) => {
    const up = { bone: s > 0 ? B.armL : B.armR }, fo = { bone: s > 0 ? B.foreL : B.foreR }, x = 0.235 * s, disc = (o, X, y, z, r) => { q.add(cyl(r, r * 0.9, 0.045, 14, 0.008), full ? dk : m1, full ? 'satin' : s1, { x: X, y, z, rz: s * H, ...o }); q.add(cyl(r * 0.58, r * 0.58, 0.056, 12, 0), j, js, { x: X, y, z, rz: H, ...o, ao: 0 }); };
    // 前臂护架
    q.at({ x }, () => { skin(q, new Loft([[0.635, 0.094], [0.638, 0.112], [0.65, 0.118], [0.71, 0.118], [0.722, 0.108], [0.722, 0.094]]), m1, s1, { na: 14, nv: 4, ...fo }); q.add(torus(0.114, 0.014, 5, 16), full ? j : ORANGE, full ? js : 'paint', { y: 0.68, rx: H, ...fo, ao: 0 }); }); q.add(box(0.034, 0.2, 0.07, 0.01), m1, s1, { x: x + s * 0.118, y: 0.705, ...fo });
    if (lv > 1) disc(fo, x + s * 0.13, 0.79, 0, 0.078);
    if (lv > 2) { q.at({ x }, () => skin(q, new Loft([[0.86, 0.098], [0.863, 0.114], [0.9, 0.118], [0.912, 0.1]]), m1, s1, { na: 14, nv: 3, ...up })); q.add(box(0.032, 0.17, 0.06, 0.01), m1, s1, { x: x + s * 0.12, y: 0.875, ...up }); }
    if (st < 2) return;
    // 肩甲：绕肩轴对称，胳膊抡起来也不变形
    q.at({ x: 0.262 * s, y: 1.005, rz: -s * 0.2 }, () => {
      const g = lv > 4 ? 1.1 : 0.98, P = new Ball(0.13 * g, 0.168 * g, 0.175 * g, { e: 2.2 }); skin(q, P, padC, 'paint', { na: 18, nv: 10, a0: s > 0 ? 0.0 : -PI, a1: s > 0 ? PI : 0, ...up, zones: gold ? [{ v: [0.42, 0.58], c: '#ffb726', s: 'gold' }] : lv > 6 && !full ? [{ v: [0.3, 0.4], c: INK }, { v: [0.5, 0.6], c: INK }, { v: [0.7, 0.8], c: INK }] : full ? [{ v: [0.42, 0.58], c: '#ef4a2a' }] : [] });
      q.add(torus(0.17 * g, 0.024, 6, 18), gold ? '#ffd870' : full ? dk : STEEL, gold ? 'gold' : full ? 'satin' : 'brushed', { ry: H, ...up }); disc(up, s * 0.13 * g, -0.01, 0, 0.05);
      if (lv > 4) q.add(box(0.035, 0.09, 0.26, 0.014), gold ? '#ffd870' : full ? dk : '#d65a14', gold ? 'gold' : 'paint', { x: s * 0.118, y: -0.15, rz: s * 0.1, ...up });
      if (lv > 10) for (let i = -1; i < 2; i++) q.add(taper(0.16, 0.13, 0.05, 0.075, 0.035, 0.012, s * 0.03), i ? (gold ? '#ffb726' : ORANGE) : gold ? '#ffd870' : CREAM, gold ? 'gold' : 'paint', { x: s * 0.03, y: 0.2 - Math.abs(i) * 0.015, z: i * 0.085, rx: i * 0.28, rz: -s * 0.2, ...up }); // 散热鳍
    });
    if (lv > 5) for (const z of [-0.105, 0.105]) { q.add(cyl(0.034, 0.034, 0.12, 10, 0.006), full ? dk : '#ffd02e', 'paint', { x: x + s * 0.09, y: 0.885, z, ...up }); q.add(cyl(0.018, 0.018, 0.13, 8, 0), rod, rs, { x: x + s * 0.09, y: 0.785, z, ...up }); q.add(cyl(0.028, 0.028, 0.03, 10, 0), full ? j : RED, full ? js : 'paint', { x: x + s * 0.09, y: 0.735, z, ...up, ao: 0 }); } // 液压推杆
    if (st < 3) return;
    // 腿架：胯盘 → 大腿杆 → 膝盘 → 小腿杆，关节发光
    const th = { bone: s > 0 ? B.thighL : B.thighR }, sh = { bone: s > 0 ? B.shinL : B.shinR }, X = 0.245 * s, big = lv > 9; disc(th, X + s * (big ? 0.03 : 0), 0.53, 0.02, big ? 0.13 : 0.066); if (big) { q.add(torus(0.125, 0.018, 6, 18), gold ? '#ffd870' : ORANGE, gold ? 'gold' : 'paint', { x: X + s * 0.045, y: 0.53, z: 0.02, ry: H, ...th, ao: 0 }); q.add(soft(0.075, 0.15, 0.13, 0.03, 2), gold ? '#b3221f' : '#ef4a2a', 'paint', { x: X + s * 0.02, y: 0.5, z: -0.13, ...th }); q.add(cyl(0.03, 0.03, 0.1, 10, 0.006), CYAN, 'glow', { x: X + s * 0.045, y: 0.51, z: -0.2, ...th, ao: 0 }); } q.add(box(0.034, 0.2, 0.07, 0.01), m1, s1, { x: X - s * 0.006, y: 0.42, rz: s * 0.05, ...th }); disc(sh, X - s * 0.012, 0.3, 0, 0.062); q.add(box(0.034, 0.17, 0.062, 0.01), m1, s1, { x: X - s * 0.022, y: 0.2, ...sh });
    if (lv > 8) { q.add(soft(0.17, 0.16, 0.09, 0.035, 2), m1, s1, { x: 0.115 * s, y: 0.315, z: 0.112, ...sh }); q.add(box(0.1, 0.028, 0.03, 0), gold ? CYAN : ORANGE, gold ? 'glow' : 'paint', { x: 0.115 * s, y: 0.32, z: 0.153, ...sh, ao: 0 }); }
  });
  if (st < 2) return; const C = { bone: B.chest };
  k.add(tube([[-0.27, 1.05, -0.1], [-0.17, 1.12, -0.17], [0, 1.13, -0.19], [0.17, 1.12, -0.17], [0.27, 1.05, -0.1]], 0.026, 14, 7), rod, rs, C); // 颈后横梁
  if (full) k.both((q, s) => q.add(tube([[0.26 * s, 0.55, -0.02], [0.262 * s, 0.7, -0.11], [0.26 * s, 0.9, -0.14], [0.25 * s, 1.03, -0.11]], 0.022, 10, 6), rod, rs, T)); // 体侧主梁
}

// ---------------------------------------------------------------- 头上：放大镜 / 目镜；腰上：工具卷
/** 头面上一点：a 左右、el 仰角，局部 +Z 朝外 */
const onHead = (S, a, el, h) => { const p = S.at(a, Ball.el(el), h); return { x: p.x, y: p.y, z: p.z, ry: a, rx: -el, order: 'YXZ' }; };
export function pick(k, { lv, st, v }) {
  const o = { bone: B.head }, o0 = { bone: B.head, ao: 0 };
  if (st < 2) { // 腰前工具卷：红皮卷，插着一排撬针
    const S = bodySurf(v), p = S.at(-0.5, S.vy(0.665), 0.045), n = lv > 1 ? 6 : 3; k.at({ x: p.x, y: p.y, z: p.z, ry: -0.5 }, (q) => { q.add(cyl(0.056, 0.056, 0.24, 12, 0.012), '#e8bd6a', 'leather', { rz: H, ...T }); q.both((e, s) => e.add(torus(0.058, 0.014, 5, 12), '#7a4526', 'leather', { x: s * 0.075, ry: H, ...T0 })); for (let i = 0; i < n; i++) { const h = 0.1 + (i % 3) * 0.022; q.add(box(0.016, h, 0.012, 0), STEEL, 'chrome', { x: -0.075 + (i / (n - 1)) * 0.15, y: 0.03 + h / 2, z: 0.01, rx: 0.15, ...T0 }); q.add(sphere(0.014, 6, 5), i & 1 ? ORANGE : TEAL, 'paint', { x: -0.075 + (i / (n - 1)) * 0.15, y: 0.03 + h, z: 0.018, ...T0 }); } });
    if (lv > 2) { const g = S.at(-1.05, S.vy(0.63), 0.05); k.at({ x: g.x, y: g.y - 0.04, z: g.z, ry: -0.95, s: 1.5 }, (q) => { q.add(torus(0.062, 0.013, 5, 16), GOLD, 'gold', T0); for (let i = -1; i < 2; i++) q.at({ x: i * 0.045, y: -0.055, rz: i * 0.35 }, () => { q.add(box(0.02, 0.1, 0.014, 0), i ? '#ffd870' : STEEL, i ? 'gold' : 'chrome', { y: -0.05, ...T0 }); q.add(box(0.045, 0.02, 0.014, 0), i ? '#ffd870' : STEEL, i ? 'gold' : 'chrome', { x: 0.012, y: -0.085, ...T0 }); }); }); } // 一大串钥匙
    return;
  }
  const S = headBall(), top = st > 2; k.at({ y: HY, z: -0.036, rx: -0.42 }, (q) => q.at({ y: -HY, z: 0.036 }, () => { const V = S.vy(HY + 0.055), w = top ? 0.05 : 0.034; skin(q, S, top ? INK : '#5b2f1a', 'leather', { na: 26, nv: 1, v0: V - w, v1: V + w, h: 0.014, ...o }); if (top) for (const d of [-w, w]) q.add(hoop(S, V + d, 0.01, { h: 0.012, n: 24 }), ORANGE, 'paint', o0); })); // 绕头一圈的箍带
  const lens = (a, r, d, rim, rsf, glass, gs) => k.at(onHead(S, a, 0.56, 0.0), (q) => { q.add(cyl(r * 1.08, r * 1.2, d, 18, 0.01), top ? INK : '#8a5a24', top ? 'satin' : 'brass', { z: d / 2 - 0.01, rx: H, ...o }); q.add(torus(r * 1.04, r * 0.2, 6, 20), rim, rsf, { z: d, ...o0 }); q.add(sphere(r * 0.98, 14, 8), glass, gs, { z: d - 0.004, sz: 0.34, ...o0 }); q.add(box(r * 0.34, r * 0.16, 0.012, 0), '#ffffff', 'lit', { x: -r * 0.32, y: r * 0.42, z: d + r * 0.24, rz: 0.5, ...o0 }); });
  if (top) { lens(0.36, 0.09, 0.075, '#ffb726', 'gold', CYAN, 'glow'); lens(-0.36, 0.09, 0.075, '#ffb726', 'gold', CYAN, 'glow'); k.at(onHead(S, 0, 0.62, 0.03), (q) => q.add(box(0.07, 0.05, 0.05, 0.012), GOLD, 'gold', o0)); k.both((q, s) => q.at(onHead(S, s * 0.8, 0.42, 0.012), () => { q.add(box(0.07, 0.09, 0.05, 0.012), ORANGE, 'paint', { z: 0.01, ...o }); q.add(box(0.03, 0.05, 0.01, 0), '#fff27a', 'glow', { z: 0.037, ...o0 }); })); return; }
  const tint = lv > 6; lens(-0.36, 0.086, 0.07, GOLD, 'gold', tint ? '#48d6c4' : '#cfeef0', tint ? 'warm' : 'gloss'); if (lv > 4) lens(0.32, 0.066, 0.05, GOLD, 'gold', tint ? '#48d6c4' : '#ffcf7a', tint ? 'warm' : 'gloss');
  if (lv > 5) k.at(onHead(S, 0.0, 0.72, 0.012), (q) => { q.add(cyl(0.074, 0.056, 0.07, 14, 0.01), ORANGE, 'paint', { z: 0.03, rx: H, ...o }); q.add(cyl(0.058, 0.058, 0.012, 14, 0), '#fff3b0', 'hot', { z: 0.07, rx: H, ...o0 }); q.add(torus(0.064, 0.011, 5, 16), STEEL, 'chrome', { z: 0.066, ...o0 }); }); // 头灯
}

// ---------------------------------------------------------------- 手腕、胯侧、大腿 / 左肩、胸前
/** 左腕：玻璃刀 → 激光腕炮，装在前臂迎面一侧，抬手时正好朝上 */
export function cutter(k, { lv, st }) {
  const o = { bone: B.foreL }, o0 = { bone: B.foreL, ao: 0 };
  k.at({ x: 0.235, y: 0.7, ry: 0.55 }, (q) => q.at({ z: 0.118 }, () => {
    if (st < 2) { q.add(box(0.1, 0.16, 0.04, 0.012), TEAL, 'paint', { z: 0.004, ...o }); q.add(cyl(0.02, 0.02, 0.17, 8, 0.004), '#ffd23a', 'paint', { y: -0.05, z: 0.04, ...o }); for (const x of lv > 2 ? [-0.034, 0.034] : [0]) { const r = lv > 2 ? 0.052 : 0.036; q.add(cyl(r, r, 0.014, 14, 0), '#e9f4f6', 'chrome', { x, y: -0.145, z: 0.05, rz: H, ...o0 }); if (lv > 2) q.add(cyl(0.018, 0.018, 0.03, 8, 0), GOLD, 'gold', { x, y: -0.145, z: 0.05, rz: H, ...o0 }); } if (lv > 1) { q.add(cyl(0.08, 0.04, 0.056, 16, 0.01), RED, 'rubber', { y: 0.06, z: 0.06, rx: H, ...o }); q.add(cyl(0.05, 0.05, 0.01, 12, 0), '#8f2114', 'rubber', { y: 0.06, z: 0.09, rx: H, ...o0 }); } return; }
    const L = 0.18 + (lv > 4 ? 0.13 : 0); q.add(soft(0.12, 0.2, 0.1, 0.028, 2), '#eef2ea', 'paint', { y: 0.03, z: 0.025, ...o }); q.add(box(0.126, 0.05, 0.106, 0.01), RED, 'paint', { y: 0.06, z: 0.025, ...o0 });
    for (const [x, z] of lv > 5 ? [[-0.038, 0.012], [0.038, 0.012], [0, 0.068]] : [[0, 0.03]]) { const r = lv > 5 ? 0.026 : 0.036; q.add(cyl(r, r, L, 10, 0.004), IRON, 'metal', { x, y: -0.07 - L / 2 + 0.02, z, ...o }); q.add(torus(r + 0.004, 0.009, 5, 12), GOLD, 'gold', { x, y: -0.06 - L * 0.55, z, rx: H, ...o0 }); q.add(cyl(r * 0.5, r * 1.02, 0.045, 10, 0), '#ff3a22', 'glow', { x, y: -0.07 - L, z, rx: PI, ...o0 }); }
    q.add(box(0.05, 0.016, 0.012, 0), '#ff5a3a', 'glow', { y: 0.1, z: 0.078, ...o0 });
  }));
}
export function winch(k, { lv, st }) {
  const o = { bone: B.hips }, o0 = { bone: B.hips, ao: 0 }, R = st > 1 ? 0.15 : lv > 1 ? 0.125 : 0.1, W = st > 1 ? 0.13 : 0.1, c = st > 1 ? RED : ORANGE;
  k.at({ x: -0.325, y: 0.6, z: -0.08 }, (q) => {
    q.add(box(0.05, 0.16, 0.13, 0.014), INK, 'satin', { x: 0.075, ...o }); const drum = (x, w) => { q.add(cyl(R * 0.72, R * 0.72, w, 14, 0), '#c9d2d0', 'brushed', { x, rz: H, ...o }); for (let i = 0; i < 4; i++) q.add(torus(R * 0.74, w * 0.13, 4, 16), i & 1 ? '#8b9698' : '#dbe2e0', 'brushed', { x: x - w * 0.36 + (i * w * 0.72) / 3, ry: H, ...o0 }); q.both((e, s) => e.add(cyl(R, R, 0.024, 18, 0.006), c, 'paint', { x: x + s * w / 2, rz: H, ...o })); };
    drum(lv > 4 ? -0.005 : -0.01, W); if (lv > 4) drum(-0.005 - W - 0.03, W * 0.8); const out = lv > 4 ? -0.18 - W * 0.4 : -0.01 - W / 2; q.add(cyl(R * 0.42, R * 0.34, 0.04, 12, 0.008), GOLD, 'gold', { x: out - 0.015, rz: H, ...o0 }); for (let i = 0; i < 4; i++) { const a = (i / 4) * 2 * PI + 0.4; q.add(cyl(0.014, 0.014, 0.03, 6, 0), INK, 'metal', { x: out - 0.006, y: Math.cos(a) * R * 0.72, z: Math.sin(a) * R * 0.72, rz: H, ...o0 }); }
    if (lv > 2) { q.add(tube([[-0.02, 0, R * 0.8], [-0.02, -0.1, R * 0.95], [-0.02, -0.16, R * 0.95]], 0.012, 8, 6), STEEL, 'chrome', o); q.add(cyl(0.036, 0.036, 0.055, 10, 0.01), RED, 'paint', { x: -0.02, y: -0.17, z: R * 0.95, ...o }); q.add(tube([[-0.02, -0.19, R * 0.95], [-0.02, -0.24, R * 0.95 + 0.045], [-0.02, -0.3, R * 0.95 + 0.035], [-0.02, -0.325, R * 0.95 - 0.02], [-0.02, -0.29, R * 0.95 - 0.06]], 0.023, 16, 7), '#ffb726', 'gold', o); } // 吊钩
    if (st > 1) { q.add(soft(0.12, 0.09, 0.13, 0.025, 1), IRON, 'metal', { x: 0.02, y: R + 0.015, ...o }); q.add(cyl(0.02, 0.02, 0.012, 8, 0), '#ff5a2a', 'glow', { x: 0.02, y: R + 0.065, ...o0 }); }
  });
}
export function drill(k, { lv, st, v }) {
  if (st < 2) { // 右大腿外侧的枪套
    const o = { bone: B.thighR }, o0 = { bone: B.thighR, ao: 0 }; k.at({ x: v > 1 ? -0.315 : -0.255, y: 0.385, z: 0.02 }, (q) => { q.add(box(0.04, 0.17, 0.15, 0.012), INK, 'leather', { x: 0.035, ...o }); q.add(soft(0.1, 0.15, 0.12, 0.03, 2), ORANGE, 'paint', { x: -0.02, y: 0.03, ...o }); q.add(soft(0.055, 0.1, 0.06, 0.02, 1), INK, 'rubber', { x: -0.02, y: 0.11, z: -0.07, rx: 0.7, ...o }); q.add(cyl(0.034, 0.042, 0.05, 10, 0.006), IRON, 'metal', { x: -0.02, y: -0.065, ...o }); const L = lv > 1 ? 0.25 : 0.13; bit(q, lv > 1 ? 0.038 : 0.03, L, { x: -0.02, y: -0.085 - L / 2, rx: PI }, o0, 4); if (lv > 2) { q.add(box(0.1, 0.14, 0.085, 0.016), TEAL, 'paint', { x: -0.035, y: 0.06, z: 0.1, ...o }); for (let i = 0; i < 3; i++) q.add(box(0.012, 0.022, 0.05, 0), i > 1 ? '#ffd23a' : '#a8f06a', 'glow', { x: -0.088, y: 0.02 + i * 0.038, z: 0.1, ...o0 }); } });
    return;
  }
  const C = { bone: B.chest }, C0 = { bone: B.chest, ao: 0 }, o = { bone: B.bit, ao: 0 }, L = lv > 4 ? 0.34 : 0.27, r = lv > 4 ? 0.085 : 0.066, hot = lv > 5; // 左肩：短炮一样的热熔钻，架在一块厚肩垫上
  k.add(soft(0.2, 0.06, 0.22, 0.03, 2), INK, 'leather', { x: 0.29, y: 1.105, z: -0.01, rz: -0.28, ...C }); k.add(tube([[0.24, 1.1, -0.1], [0.31, 1.2, -0.12], [0.4, 1.23, -0.1]], 0.02, 8, 6), STEEL, 'chrome', C); k.add(tube([[0.33, 1.1, 0.06], [0.4, 1.13, 0.05]], 0.024, 3, 6), STEEL, 'chrome', C);
  k.at({ x: 0.46, y: 1.2, z: 0 }, (q) => {
    q.add(cyl(0.092, 0.092, 0.26, 16, 0.016), ORANGE, 'paint', { z: -0.06, rx: H, ...C }); q.add(torus(0.094, 0.014, 5, 16), INK, 'satin', { z: -0.02, ...C0 }); q.add(torus(0.094, 0.014, 5, 16), INK, 'satin', { z: -0.09, ...C0 }); q.add(cyl(0.07, 0.092, 0.06, 14, 0.008), IRON, 'metal', { z: 0.1, rx: H, ...C }); q.add(cyl(0.06, 0.06, 0.05, 12, 0.008), IRON, 'metal', { z: -0.21, rx: H, ...C }); q.add(cyl(0.042, 0.042, 0.02, 10, 0), hot ? '#ff7a2a' : CYAN, 'glow', { z: -0.238, rx: H, ...C0 });
    q.add(box(0.06, 0.12, 0.12, 0.014), INK, 'satin', { x: -0.05, y: -0.12, z: -0.05, rz: -0.4, ...C }); q.add(tube([[-0.02, 0.09, -0.14], [-0.02, 0.15, -0.1], [-0.02, 0.15, 0.0], [-0.02, 0.09, 0.04]], 0.015, 10, 6), STEEL, 'chrome', C); if (hot) q.both((e, s) => e.add(cyl(0.022, 0.022, 0.2, 8, 0.004), RED, 'paint', { x: s * 0.085, y: 0.055, z: -0.06, rx: H, ...C }));
    bit(q, r, L, { z: 0.13 + L / 2, rx: H }, o, 5, hot);
  });
}
/** 螺旋钻头：锥体 + 一圈圈刃，尖朝 +Y */
function bit(q, r, L, at, o, n, hot = false) { q.at(at, () => { q.add(cyl(r * 0.82, 0.004, L, 12, 0), hot ? '#ff8a3a' : '#c9d2d0', hot ? 'hot' : 'chrome', o); for (let i = 0; i < n; i++) { const t = i / n, R = r * (1 - t * 0.9); q.add(torus(R, r * 0.17, 4, 14), hot ? '#ffd23a' : i & 1 ? '#8b9698' : GOLD, hot ? 'gold' : 'metal', { y: (t - 0.44) * L, rx: H + 0.24, ...o }); } }); }
/** 胸前的闪光弹：每级多挂一颗，三颗起斜背弹带，五颗排成交叉 */
export function flash(k, { lv, v, hs }) {
  const S = bodySurf(v), y = (h) => S.vy(h), at = (s, t) => [s * (-0.62 + t * 1.24), 0.965 - t * 0.235], n = [[], [[-1, 0.12]], [[-1, 0.12], [1, 0.12]], [[1, 0.1], [1, 0.5], [1, 0.9]], [[1, 0.1], [1, 0.5], [1, 0.9], [-1, 0.1]], [[1, 0.1], [1, 0.5], [1, 0.9], [-1, 0.1], [-1, 0.9]]][lv];
  if (!hs) for (const s of lv > 4 ? [1, -1] : lv > 2 ? [1] : []) k.add(tube([[-0.13 * s, 1.0, -0.19], [-0.155 * s, 1.1, -0.04], ...[-0.1, 0.1, 0.5, 0.9, 1.15].map((t) => { const [a, h] = at(s, t); return S.at(a, y(h), 0.008).toArray(); }), S.at(1.6 * s, y(0.66), 0.008).toArray()], 0.03, 18, 5), '#6b3a1e', 'leather', T);
  for (const [s, t] of n) { const [a, h] = at(s, t), p = S.at(a, y(h), 0.045); k.at({ x: p.x, y: p.y, z: p.z, ry: a * 0.9, rz: s * 0.32, s: 1.25 }, (q) => { q.add(cyl(0.041, 0.041, 0.115, 12, detail.lite > 1 ? 0 : 0.012), '#f4f1e4', 'paint', T); q.add(cyl(0.043, 0.043, 0.03, 12, 0), RED, 'paint', { y: -0.01, ...T0 }); q.add(cyl(0.024, 0.03, 0.035, 10, 0.004), IRON, 'metal', { y: 0.072, ...T }); q.add(box(0.018, 0.09, 0.012, 0), GOLD, 'gold', { x: 0.026, y: 0.05, z: 0.032, ...T0 }); if (detail.lite < 2) q.add(torus(0.02, 0.0055, 4, 10), GOLD, 'gold', { x: -0.036, y: 0.078, z: 0.01, ...T0 }); }); }
}
