// 董事长的豪宅：家具（MAKE）、大床、套娃柜、套娃里的五件。有 GPT 定稿的（art/gpt/mansion_*）由 mansionGpt.js 摆上，没有的用这里的初稿：尺寸、挂点、会动的节点两版一样。
//   摆到场景里、怎么动在 heist/mods/place/mansionView.js。
//   坐标：米，原点脚底正中，正面 +Z。任务表是 Blender 坐标 (x, y, z)，换到这里是 (x, z, −y)。
import * as THREE from 'three';
import { box, capsule, cachedGeo, cyl, deform, extrude, horn, lathe, soft, sphere, starPts, torus, tube } from '../kit.js';
import { piece } from '../furnKit.js';
import { toyMat } from '../materials.js';
import * as FIN from './mansionGpt.js';

const PI = Math.PI, H = PI / 2, WOOD = '#6b2a1c', DWOOD = '#451a12', OAK = '#8a5230', AU = '#ffc23a', AU2 = '#ffd977', GREEN = '#17503a', CREAM = '#fff3dc', INK = '#241814', RED = '#a3202c';

// ---------------------------------------------------------------- 家具
/** 金元宝：两头翘的小船加一颗圆肚。w 宽 */
export function ingot(k, w, o = {}, col = AU, surf = 'gold') { k.at(o, () => { k.add(deform(new THREE.BoxGeometry(w, w * 0.26, w * 0.42, 6, 1, 2), (p) => { const t = Math.abs(p.x) / (w / 2); p.y += t * t * w * 0.2; p.z *= (1 - t * 0.35) * (p.y < 0 ? 0.7 : 1); }), col, surf, { y: w * 0.13, ao: 0 }); k.add(sphere(w * 0.17, 9, 6), col === AU ? AU2 : col, surf, { y: w * 0.24, sy: 0.8, ao: 0 }); }); }
const wardrobe = (k) => {
  k.add(box(1.92, 1.62, 0.54, 0.02), WOOD, 'polished', { y: 0.95 }); k.add(box(2, 0.14, 0.6, 0.02), DWOOD, 'polished', { y: 0.07 }); k.add(box(2, 0.1, 0.6, 0.025), DWOOD, 'polished', { y: 1.8 }); ingot(k, 0.5, { y: 1.84, z: 0.1 });
  for (const s of [1, -1]) { k.add(box(0.9, 1.5, 0.04, 0.015), '#7d3524', 'polished', { x: s * 0.47, y: 0.95, z: 0.28 }); k.add(box(0.66, 1.16, 0.03, 0.012), s > 0 ? '#c9d6e4' : '#8a3b28', s > 0 ? 'chrome' : 'polished', { x: s * 0.47, y: 1, z: 0.3 }); k.add(sphere(0.035, 8, 6), AU, 'gold', { x: s * 0.07, y: 0.95, z: 0.33 }); }
  k.add(box(0.4, 0.34, 0.2, 0.05), GREEN, 'cloth', { x: -0.62, y: 0.3, z: 0.2, rz: 0.1 }); // 夹在门缝里的睡袍角
};
const dining = (k) => {
  k.add(box(3.4, 0.08, 1.4, 0.03), WOOD, 'polished', { y: 0.76 }); k.add(box(3.46, 0.02, 0.62, 0), CREAM, 'cloth', { y: 0.812 }); for (const s of [1, -1]) { k.add(lathe([[0.3, 0], [0.32, 0.06], [0.1, 0.14], [0.15, 0.4], [0.1, 0.64], [0.26, 0.74]], 12, 0), DWOOD, 'polished', { x: s * 1.05 }); k.add(box(0.02, 0.26, 0.62, 0), CREAM, 'cloth', { x: s * 1.72, y: 0.69 }); }
  for (const x of [-1.15, -0.4, 0.4, 1.15]) for (const s of [1, -1]) k.at({ x, y: 0.82, z: s * 0.48 }, () => { k.add(cyl(0.16, 0.13, 0.02, 14, 0), '#fffaf0', 'gloss'); k.add(torus(0.15, 0.01, 4, 14), AU, 'gold', { y: 0.012, rx: H }); k.add(lathe([[0.04, 0], [0.012, 0.02], [0.012, 0.1], [0.05, 0.14], [0.045, 0.22]], 8, 0), '#dff2f4', 'glassy', { x: 0.2, z: -s * 0.1 }); });
  k.at({ y: 0.82 }, () => { k.add(cyl(0.12, 0.16, 0.05, 12, 0.01), AU, 'gold', { y: 0.025 }); k.add(cyl(0.03, 0.03, 0.3, 8, 0), AU, 'gold', { y: 0.2 }); k.add(tube([[-0.3, 0.34, 0], [-0.2, 0.24, 0], [0, 0.28, 0], [0.2, 0.24, 0], [0.3, 0.34, 0]], 0.02, 12, 6), AU, 'gold'); for (const x of [-0.3, 0, 0.3]) { k.add(cyl(0.024, 0.024, 0.16, 7, 0), CREAM, 'satin', { x, y: 0.43 }); k.add(sphere(0.026, 6, 5), '#ffd070', 'glow', { x, y: 0.54, sy: 1.7 }); } }); // 三头烛台
  for (const [x, s] of [[-1.4, 0], [1.4, 1]]) k.add(cyl(0.2, 0.24, 0.08, 14, 0.02), '#dfe6e8', 'chrome', { x: x * 0.52, y: 0.86, z: s ? 0.05 : -0.05 }), k.add(sphere(0.18, 12, 6), '#dfe6e8', 'chrome', { x: x * 0.52, y: 0.88, z: s ? 0.05 : -0.05, sy: 0.7 });
};
const fireplace = (k) => {
  k.add(box(1.96, 0.1, 0.55, 0.02), '#8d8590', 'matte', { y: 0.05 }); for (const s of [1, -1]) k.add(box(0.44, 1.1, 0.46, 0.03), '#d8cfc4', 'satin', { x: s * 0.74, y: 0.62, z: -0.02 }); k.add(box(1.1, 0.42, 0.44, 0.02), '#d8cfc4', 'satin', { y: 1.0, z: -0.03 }); k.add(box(2, 0.12, 0.55, 0.03), WOOD, 'polished', { y: 1.26 });
  k.add(box(1.06, 0.72, 0.1, 0), '#1c1214', 'matte', { y: 0.46, z: -0.2 }); for (const [x, r] of [[-0.18, 0.5], [0.16, -0.4], [0, 0.1]]) k.add(cyl(0.07, 0.07, 0.6, 8, 0.01), '#3a2018', 'matte', { x, y: 0.19 + Math.abs(r) * 0.12, z: 0.0, rz: H + r * 0.4, ry: r }); // 只剩余火
  for (const [x, z, s] of [[-0.2, 0.04, 0.09], [0.05, 0.08, 0.11], [0.24, 0.02, 0.08], [0.0, -0.05, 0.1]]) k.add(sphere(s, 7, 5), '#ff7a2a', 'glow', { x, y: 0.17, z, sy: 0.6, ao: 0 });
  ingot(k, 0.42, { y: 1.32 }); for (const s of [1, -1]) { k.add(cyl(0.05, 0.07, 0.04, 10, 0), AU, 'gold', { x: s * 0.7, y: 1.34 }); k.add(cyl(0.03, 0.03, 0.18, 8, 0), CREAM, 'satin', { x: s * 0.7, y: 1.45 }); }
};
const winerack = (k) => {
  k.add(box(1.8, 0.1, 0.5, 0.02), DWOOD, 'polished', { y: 0.05 }); k.add(box(1.8, 0.08, 0.5, 0.02), DWOOD, 'polished', { y: 1.56 }); for (const s of [1, -1]) k.add(box(0.08, 1.5, 0.48, 0.015), WOOD, 'polished', { x: s * 0.86, y: 0.8 }); k.add(box(1.7, 1.46, 0.04, 0), '#2c1610', 'matte', { y: 0.8, z: -0.22 });
  for (let j = 0; j < 4; j++) { k.add(box(1.66, 0.03, 0.44, 0), OAK, 'wood', { y: 0.36 + j * 0.34 }); for (let i = 0; i < 6; i++) { const x = -0.7 + i * 0.28, c = ['#1f4a32', '#5a1420', '#2c3f6a', '#1f4a32'][(i * 3 + j) % 4]; if ((i * 5 + j * 3) % 11 === 0) continue; k.add(cyl(0.075, 0.075, 0.26, 9, 0), c, 'gloss', { x, y: 0.455 + j * 0.34, z: 0.02, rx: H }); k.add(cyl(0.026, 0.03, 0.12, 7, 0), (i + j) % 3 ? AU : RED, 'satin', { x, y: 0.455 + j * 0.34, z: 0.2, rx: H }); } }
};
const barrel = (k) => {
  k.add(lathe([[0, 0], [0.36, 0], [0.43, 0.28], [0.45, 0.52], [0.43, 0.76], [0.36, 1.04], [0.32, 1.04], [0.32, 1.0], [0, 1.0]], 18, 0), OAK, 'wood'); for (const [y, r] of [[0.14, 0.4], [0.36, 0.445], [0.68, 0.445], [0.9, 0.4]]) k.add(cyl(r + 0.006, r + 0.006, 0.05, 18, 0), '#59616a', 'metal', { y });
  k.add(cyl(0.05, 0.04, 0.08, 8, 0), '#c98a52', 'wood', { y: 0.5, z: 0.46, rx: H }); k.add(cyl(0.02, 0.02, 0.14, 6, 0), AU, 'brass', { y: 0.2, z: 0.46, rx: H });
};
const F = { wardrobe, dining, fireplace, winerack, barrel };
export const MAKE = Object.fromEntries(Object.entries(F).map(([id, fn]) => [id, () => piece('ms_' + id, (k) => FIN.furn(k, id) || fn(k))]));

// ---------------------------------------------------------------- 大床
/** 挂点（床自己的坐标，床头朝 −Z）：quilt 被子的转轴（竖着放大缩小），sleep 睡着时头枕在这，top 蹦床的床面，notice 床头那块空牌子的正中 */
export const BED = { size: [2.6, 2.1, 3], quilt: [0, 0.7, 0.3], sleep: [0, 0.85, -0.75], top: [0, 1, 0.3], get notice() { return FIN.hasBed() ? FIN.BOARD : [0, 1.16, -1.33]; } };
/**
 * 四柱大床（初稿）：宽 2.6 深 3，柱子到 2.1，没有顶棚；床头板顶在 1.5 以内——豪宅里床头朝着镜头，再高就挡住他的脸。
 * k 可以是 Kit 也可以是街上的那种，只用 add 和 at。不带被子。low：豪宅里那张（定稿的床头板高，压低了才看得见脸）
 */
export const bedLow = (k) => bedGeo(k, true);
export function bedGeo(k, low = false) {
  if (FIN.bed(k, low)) return;
  k.add(box(2.5, 0.34, 2.9, 0.05), WOOD, 'polished', { y: 0.34 }); k.add(soft(2.3, 0.3, 2.74, 0.12, 2), CREAM, 'fabric', { y: 0.6 });
  for (const x of [1, -1]) for (const z of [1, -1]) { k.add(cyl(0.09, 0.075, 1.84, 10, 0.01), DWOOD, 'polished', { x: x * 1.2, y: 0.92, z: z * 1.4 }); k.add(sphere(0.13, 11, 8), AU, 'gold', { x: x * 1.2, y: 1.96, z: z * 1.4 }); k.add(torus(0.095, 0.02, 4, 12), AU, 'gold', { x: x * 1.2, y: 0.9, z: z * 1.4, rx: H, ao: 0 }); }
  const top = []; for (let i = 0; i <= 14; i++) { const t = 1 - i / 7, a = Math.abs(t); top.push([t * 1.14, 1.12 + 0.34 * a ** 2.4 + 0.2 * Math.max(0, 1 - (t / 0.42) ** 2) ** 0.5]); } // 元宝形的床头板
  k.add(extrude([[-1.14, 0.3], [1.14, 0.3], ...top], 0.12, 0.02), WOOD, 'polished', { z: -1.44 }); k.add(box(0.62, 0.42, 0.03, 0.01), '#7d3524', 'polished', { y: 1.1, z: -1.37 }); k.add(box(2.24, 0.5, 0.1, 0.03), WOOD, 'polished', { y: 0.55, z: 1.44 });
  for (const s of [1, -1]) k.add(deform(soft(1.0, 0.3, 0.6, 0.14, 2), (p) => { p.y *= 1 - 0.35 * Math.max(0, 1 - Math.hypot(p.x / 0.3, p.z / 0.2)); }), '#fffaf0', 'fabric', { x: s * 0.54, y: 0.86, z: -1.0, rx: 0.16 }); // 两只大枕头
  for (let i = 0; i < 2; i++) k.add(box(0.5, 0.18 * (2 - i), 0.24, 0.02), DWOOD, 'polished', { x: -1.52, y: 0.09 * (2 - i), z: 0.4 + (i - 0.5) * 0.26, ry: H }); // 上床踩的小凳
}
/** 被子（初稿）：原点在 BED.quilt，竖着放大缩小就是呼吸。六只绣金元宝，床尾搭一条金穗毯 */
export function quiltGeo(k) {
  if (FIN.quilt(k)) return;
  k.add(deform(new THREE.BoxGeometry(2.42, 0.34, 1.86, 16, 3, 10), (p) => { const u = p.x / 1.21, v = p.z / 0.93, e = Math.max(Math.abs(u) ** 8, Math.abs(v) ** 8); p.y *= 1 - 0.55 * e; if (p.y > 0) p.y += 0.24 * Math.max(0, 1 - u * u * 1.2) * Math.max(0, 1 - ((v + 0.1) / 1.1) ** 2) + Math.sin(p.x * 7) * 0.012; else p.y -= 0.08 * Math.abs(u) ** 3; }), GREEN, 'velvet', { y: 0.06, z: 0.2 });
  for (let i = 0; i < 6; i++) { const x = (i % 3 - 1) * 0.74, z = -0.42 + Math.floor(i / 3) * 0.62, u = x / 1.21, v = z / 0.93; ingot(k, 0.34, { x, y: 0.19 + 0.24 * Math.max(0, 1 - u * u * 1.2) * Math.max(0, 1 - ((v + 0.1) / 1.1) ** 2), z: z + 0.2, rx: 0.35 * v + 0.35, sy: 0.45 }, AU, 'satin'); }
  k.add(box(2.46, 0.05, 0.5, 0.02), '#c9962e', 'cloth', { y: 0.2, z: 0.86, rx: 0.2 }); for (let i = 0; i < 12; i++) k.add(box(0.06, 0.12, 0.02, 0), AU2, 'cloth', { x: -1.1 + i * 0.2, y: 0.09, z: 1.13, ao: 0 });
}

// ---------------------------------------------------------------- 套娃柜
/** 一层外壳：宽 1.4 高 1.75，下一层照 SCALE 缩小。hinge 左右半壳的转轴（竖着转），dial 锁盘中心，inner 里面那只站哪；漆色一层一种 */
export const NESTBOX = { size: [1.4, 1.75, 1.4], scale: [1, 0.78, 0.6, 0.45, 0.32], hinge: [0.45, 0, -0.3], get dial() { return FIN.hasNest() ? FIN.DIAL.at : [0, 0.62, 0.7]; }, get tilt() { return FIN.hasNest() ? 0 : -0.12; }, inner: [0, 0.06, 0], swing: 2.6, paint: ['#1c5f45', '#8c1c38', '#25408a', '#f4e6c6', '#ffb92e'] };
const OUT = [[0.5, 0], [0.62, 0.05], [0.695, 0.3], [0.7, 0.56], [0.6, 0.86], [0.47, 1.02], [0.45, 1.08], [0.5, 1.26], [0.45, 1.5], [0.29, 1.68], [0.02, 1.75]], IN = OUT.map(([r, y]) => [Math.max(0.012, r * 0.86), 0.05 + y * 0.95]).reverse();
/** 右半壳（左半壳转半圈就是），原点在柜子脚底正中 */
function half(k, col, trim) {
  const metal = col === NESTBOX.paint[4], s = metal ? 'gold' : 'paint'; k.add(lathe([...OUT, ...IN], 14, 0, { closed: true, arc: PI }), col, s); for (const q of [1, -1]) k.add(extrude([...OUT, ...IN], 0.02, 0), '#c3c9cc', 'metal', { ry: q * H, x: 0.011, ao: 0 }); // 接缝处露出来的厚钢板
  for (const [r, y, w] of [[0.655, 0.12, 0.05], [0.66, 0.74, 0.04], [0.462, 1.05, 0.05]]) k.add(lathe([[r, y - w / 2], [r + 0.018, y - w / 2], [r + 0.018, y + w / 2], [r - 0.01, y + w / 2]], 14, 0, { arc: PI }), trim, 'gold', { ao: 0 });
  for (const [a, y] of [[0.7, 0.42], [1.5, 0.42], [2.3, 0.42], [1.1, 1.36], [2.0, 1.36]]) { const r = y > 1 ? 0.5 : 0.7; k.add(sphere(0.1, 8, 5), trim, 'gold', { x: Math.sin(a) * r, y, z: Math.cos(a) * r, ry: a, sz: 0.2, sx: 0.7, sy: 1.2, ao: 0 }); } // 描金叶子
  k.add(cyl(0.04, 0.04, 0.16, 7, 0), '#c3c9cc', 'chrome', { x: 0.56, y: 0.4, z: -0.4 }); k.add(cyl(0.035, 0.035, 0.12, 7, 0), '#c3c9cc', 'chrome', { x: 0.42, y: 1.3, z: -0.3 });
}
/** 第 i 层（0 起）的半壳。side：1 右 | −1 左。几何的原点挪到了转轴上 */
export const shellGeo = (i, side) => cachedGeo(`ms_shell${i}${side}`, (k) => { if (FIN.shell(k, side, NESTBOX.paint[i], i === 4)) return; const [hx, , hz] = NESTBOX.hinge, c = NESTBOX.paint[i], t = i === 4 ? '#fff0c4' : AU; k.at({ x: -side * hx, z: -hz }, () => { if (side > 0) half(k, c, t); else k.at({ ry: PI }, () => half(k, c, t)); }); });
/** 锁盘：大铬盘四只握把，上头两颗铆钉、下头一道弧，像张憋着气的脸。原点在盘心，正面 +Z */
export const dialGeo = () => cachedGeo('ms_dial', (k) => {
  if (FIN.dial(k)) return;
  k.add(cyl(0.25, 0.25, 0.05, 24, 0.012), '#8d959a', 'metal', { rx: H }); k.add(torus(0.23, 0.028, 6, 24), '#f2f6f7', 'chrome', { z: 0.03 }); k.add(cyl(0.1, 0.13, 0.09, 16, 0.012), '#f2f6f7', 'chrome', { rx: H, z: 0.06 }); for (let i = 0; i < 4; i++) { const a = i * H; k.add(cyl(0.024, 0.024, 0.22, 7, 0), '#f2f6f7', 'chrome', { x: Math.cos(a) * 0.13, y: Math.sin(a) * 0.13, z: 0.07, rz: a - H }); k.add(sphere(0.045, 8, 6), i ? '#f2f6f7' : RED, i ? 'chrome' : 'gloss', { x: Math.cos(a) * 0.25, y: Math.sin(a) * 0.25, z: 0.07 }); }
});
/** 锁盘四周的铆钉和弧，像一张脸。定稿画在外壳上了，这里就是 null */
export const faceGeo = () => FIN.hasNest() ? null : cachedGeo('ms_face', (k) => { for (const s of [1, -1]) k.add(sphere(0.05, 9, 6), '#f2f6f7', 'chrome', { x: s * 0.17, y: 0.34, z: -0.09, sz: 0.6 }); k.add(torus(0.16, 0.022, 5, 12, PI), '#f2f6f7', 'chrome', { y: -0.27, z: -0.02, rz: PI }); });

// ---------------------------------------------------------------- 套娃里的五件（n = 1–5），各自原点在底部正中
const LOOT = {
  1: (k) => { for (let i = 0; i < 3; i++) k.add(box(0.3, 0.05, 0.15, 0.008), i & 1 ? '#8fa36a' : '#7a9058', 'matte', { y: 0.03 + i * 0.05, ry: (i - 1) * 0.09 }); k.add(box(0.035, 0.168, 0.165, 0.004), '#c8452e', 'rubber', { x: 0.03, y: 0.085 }); }, // 一沓私房旧钞，橡皮筋扎着
  2: (k) => { k.add(cyl(0.12, 0.12, 0.05, 20, 0.012), AU, 'gold', { y: 0.13, rx: H }); k.add(cyl(0.1, 0.1, 0.01, 18, 0), '#fffaf0', 'gloss', { y: 0.13, z: 0.028, rx: H }); k.add(box(0.01, 0.07, 0.006, 0), INK, 'satin', { y: 0.16, z: 0.036 }); k.add(box(0.05, 0.01, 0.006, 0), INK, 'satin', { x: 0.02, y: 0.13, z: 0.036 }); k.add(torus(0.03, 0.009, 5, 10), AU, 'gold', { y: 0.285 }); k.add(tube([[0, 0.3, 0], [0.12, 0.2, 0.04], [0.18, 0.02, 0.06], [0.06, 0.01, 0.12]], 0.01, 12, 4), AU2, 'gold'); k.add(cyl(0.12, 0.12, 0.02, 20, 0.006), AU2, 'gold', { x: -0.17, y: 0.13, z: 0.07, rx: H, ry: 0, rz: 0, order: 'YXZ' }); }, // 表盖弹开的金怀表
  3: (k) => { k.add(box(0.36, 0.08, 0.24, 0.02), '#24366e', 'velvet', { y: 0.04 }); k.add(box(0.36, 0.22, 0.05, 0.02), '#24366e', 'velvet', { y: 0.17, z: -0.13, rx: -0.3 }); for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.105; k.add(box(0.045, 0.012, 0.08, 0), i & 1 ? '#f4e6c6' : RED, 'cloth', { x, y: 0.088, z: -0.04 }); k.add(i & 1 ? cyl(0.045, 0.045, 0.02, 12, 0) : extrude(starPts(0.055, 0.026), 0.02, 0.004), AU, 'gold', { x, y: 0.095, z: 0.045, rx: i & 1 ? 0 : -H }); } }, // 一盒没发出去的勋章
  4: (k) => { for (const s of [1, -1]) k.at({ y: s > 0 ? 0.12 : 0.05, rx: s > 0 ? -0.28 : 0, z: s > 0 ? -0.02 : 0 }, () => { k.add(torus(0.105, 0.036, 7, 14, PI), AU, 'gold', { rx: H, sz: 1, y: s * 0.022, z: -0.02, ry: 0, rz: 0, order: 'XYZ' }); for (let i = 0; i < 6; i++) { const a = 0.35 + (i * (PI - 0.7)) / 5; k.add(box(0.046, 0.05, 0.034, 0.008), '#e0183c', 'gem', { x: Math.cos(a) * 0.108, y: -s * 0.018, z: Math.sin(a) * 0.108 - 0.02, ry: H - a, ao: 0 }); } }); }, // 红宝石假牙，咧着嘴
  5: (k) => { k.add(soft(0.32, 0.1, 0.32, 0.05, 2), '#c3203a', 'velvet', { y: 0.05 }); for (const x of [1, -1]) for (const z of [1, -1]) k.add(horn([[x * 0.14, 0.04, z * 0.14], [x * 0.18, 0.03, z * 0.18], [x * 0.19, 0.0, z * 0.19]], 0.016, 0.026, 3, 5), AU, 'cloth'); k.add(cyl(0.1, 0.12, 0.03, 12, 0), AU, 'gold', { y: 0.105 }); const g = lathe([[0, 0], [0.075, 0.045], [0.105, 0.12], [0.085, 0.2], [0.035, 0.245], [0, 0.25]], 9, 0).toNonIndexed(); g.computeVertexNormals(); k.add(g, '#dff6ff', 'gem', { y: 0.11, ao: 0 }); }, // 鸽子蛋：像颗蛋一样托在小垫子上
};
/** 套娃第 n 层里那件 → 网格。art/loot.js 的 nest1–nest5 也用它 */
export const nestBuild = (k, n) => FIN.nest(k, n) || (LOOT[n] || LOOT[1])(k);
export function nestGeo(n) { return cachedGeo('ms_nest' + n, (k) => nestBuild(k, n)); }
export function nestLoot(n) { const m = new THREE.Mesh(nestGeo(n), toyMat); m.castShadow = true; m.name = 'nest' + n; return m; }

// ---------------------------------------------------------------- 床头柜上的小东西
/** 老闹钟：两只铃铛一把小锤。天快亮的时候在床头柜上蹦 */
export const alarmClock = () => { const m = new THREE.Mesh(cachedGeo('ms_clock', (k) => { k.add(cyl(0.15, 0.15, 0.1, 18, 0.02), RED, 'paint', { y: 0.2, rx: H }); k.add(cyl(0.125, 0.125, 0.012, 18, 0), '#fffaf0', 'gloss', { y: 0.2, z: 0.05, rx: H }); k.add(box(0.012, 0.09, 0.006, 0), INK, 'satin', { y: 0.235, z: 0.06 }); k.add(box(0.06, 0.012, 0.006, 0), INK, 'satin', { x: 0.025, y: 0.2, z: 0.06 }); for (const s of [1, -1]) { k.add(sphere(0.065, 9, 6), AU, 'gold', { x: s * 0.09, y: 0.37, sy: 0.75, rz: -s * 0.4 }); k.add(cyl(0.02, 0.014, 0.1, 6, 0), AU, 'gold', { x: s * 0.09, y: 0.05, rz: s * 0.35 }); } k.add(capsule(0.012, 0.09, 2, 6), AU, 'gold', { y: 0.4 }); }), toyMat); m.castShadow = true; m.name = 'alarmClock'; return m; };
