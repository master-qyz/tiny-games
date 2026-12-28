// 带着什么道具，身上就看得出来：棒球手套、滑轮鞋、腰上的捆货绳、腰上的炸药、背后的铁锤和托盘。
// 每件都是一张硬网格挂在骨头上（原点 = 骨头），进场前就挂好，全场合批照收，不多花绘制次数。左右各造一只，不许用负缩放镜像。
import { box, cyl, ring, torus, tube, soft, taper, cachedMesh, detail } from './kit.js';
import { B } from './characterKit.js';
import { toyTier } from './toyShader.js';

const PI = Math.PI, INK = '#2a1d1a', CREAM = '#fff3d8', RED = '#ef4a2a', GOLD = '#ffc23a', TEAL = '#1f6f6b', ORANGE = '#f2812a', TAN = '#b8693a', TAN2 = '#8f4a26';
const lod = () => (toyTier.hi ? 2 : toyTier.lod < 0.6 ? 0 : 1);
const part = (key, build, o) => cachedMesh('kh_' + key + lod(), (k) => { const { e, lite } = detail, l = lod(); detail.e = [0.012, 0.006, 0.002][l]; detail.lite = l < 2 ? 1 : 0; try { build(k); } finally { detail.e = e; detail.lite = lite; } }, o);

/** 挂到骨头上。at：相对骨头的 x y z rx ry rz s。顺手记进 ch.worn：这些要排在剪影之后画，见 mods/skill/count.js 的 hud */
export function wear(ch, bone, m, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 } = {}) { onBody(ch, m); ch.mesh.skeleton.bones[B[bone]].add(m); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.setScalar(s); return m; }

/** 不挂骨头、但也总在人身前的（怀里的托盘、捆塔的绳子） */
export function onBody(ch, m) { (ch.worn ||= new Set()).add(m); return m; }

/** 棒球手套 0.24×0.27×0.17，挂 handL / handR。side：左 1 右 -1（拇指朝身体前面） */
export const mitt = (side = 1) => part('mitt' + side, (k) => {
  k.add(soft(0.12, 0.2, 0.17, 0.05), TAN, 'leather', { x: 0.01 * side, y: -0.085 }); for (let i = 0; i < 4; i++) k.add(cyl(0.028, 0.024, 0.12, 8), TAN, 'leather', { x: 0.015 * side, y: -0.2 + Math.abs(i - 1.5) * 0.012, z: -0.06 + i * 0.042 });
  k.add(cyl(0.03, 0.026, 0.12, 8), TAN, 'leather', { x: -0.03 * side, y: -0.09, z: 0.1, rx: -0.7 }); k.add(box(0.03, 0.1, 0.05, 0.008), TAN2, 'leather', { x: -0.015 * side, y: -0.16, z: 0.075, rx: -0.3 }); for (let i = 0; i < 3; i++) k.add(box(0.034, 0.012, 0.02, 0), CREAM, 'fabric', { x: -0.015 * side, y: -0.13 - i * 0.025, z: 0.075, ao: 0 });
  k.add(torus(0.062, 0.018, 6, 14), RED, 'leather', { y: 0.015, rx: PI / 2 }); k.add(cyl(0.018, 0.018, 0.012, 8), GOLD, 'brass', { x: 0.07 * side, y: -0.06, rz: PI / 2 });
});
/** 滑轮鞋的轮架 0.24×0.09×0.34，挂 footL / footR，轮子在鞋底外侧。userData.wheels 无（轮子太小，不转） */
export const skate = (side = 1) => part('skate' + side, (k) => {
  k.add(box(0.13, 0.025, 0.3, 0.008), TEAL, 'metal', { y: -0.072, z: 0.045 }); for (const z of [-0.065, 0.155]) for (const x of [-0.1, 0.1]) { k.add(cyl(0.042, 0.042, 0.036, 12), ORANGE, 'rubber', { x, y: -0.038, z, rz: PI / 2 }); k.add(cyl(0.017, 0.017, 0.042, 8), CREAM, 'metal', { x, y: -0.038, z, rz: PI / 2 }); }
  k.add(cyl(0.026, 0.03, 0.05, 8), RED, 'rubber', { y: -0.05, z: 0.215, rx: 0.5 });
});
/** 一盘捆货绳，挂 hips 右后侧，直径 0.2 */
export const strapCoil = () => part('coil', (k) => { for (let i = 0; i < 3; i++) k.add(torus(0.078 - i * 0.006, 0.013, 6, 16), i % 2 ? GOLD : ORANGE, 'fabric', { z: (i - 1) * 0.022, rx: (i - 1) * 0.12 }); k.add(tube([[0.05, -0.05, 0], [0.09, -0.1, 0.01], [0.07, -0.15, 0]], 0.009, 5, 5), ORANGE, 'fabric'); k.add(box(0.03, 0.04, 0.012, 0.004), '#9db0b4', 'metal', { x: 0.07, y: -0.17 }); });
/** 腰带上的炸药筒（带几根看得见几根），挂 hips 左后侧 */
export const dynaBelt = () => part('dynabelt', (k) => { for (const x of [-0.034, 0.034]) { k.add(cyl(0.026, 0.026, 0.16, 8), RED, 'paint', { x }); k.add(cyl(0.027, 0.027, 0.01, 8), CREAM, 'matte', { x, y: 0.08 }); k.add(tube([[x, 0.08, 0], [x + 0.01, 0.11, 0.01], [x + 0.03, 0.12, 0]], 0.005, 4, 4), INK, 'fabric'); } k.add(box(0.14, 0.03, 0.06, 0.006), INK, 'leather', { y: 0.01 }); });
/** 胸前一枚记分牌别针（带记分牌的人）0.1 见方，挂 chest */
export const scorePin = () => part('pin', (k) => { k.add(cyl(0.05, 0.05, 0.016, 14), ORANGE, 'rubber', { rx: PI / 2 }); k.add(torus(0.05, 0.006, 5, 14), INK, 'satin'); k.add(box(0.09, 0.006, 0.006, 0), INK, 'satin', { z: 0.01, ao: 0 }); k.add(box(0.006, 0.09, 0.006, 0), INK, 'satin', { z: 0.01, ao: 0 }); });
/** 折起来背着的蹦床：半圆 0.62×0.34×0.09，挂 bag 后面 */
export const trampPack = () => part('tramppack', (k) => { k.add(ring(0.3, 0.262, 0.05, 20, 0.01), RED, 'paint', { rx: PI / 2 }); k.add(cyl(0.265, 0.265, 0.022, 20), '#2b7bb9', 'fabric', { rx: PI / 2 }); k.add(cyl(0.07, 0.07, 0.03, 14), GOLD, 'fabric', { rx: PI / 2 }); k.add(taper(0.06, 0.5, 0.07, 0.05, 0.06, 0.012), INK, 'leather'); });
