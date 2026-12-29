// 带着什么道具，身上就看得出来：棒球手套、滑轮鞋、腰上的捆货绳、腰上的炸药、背后的铁锤和托盘；
// 后四派：腰后的红布角、胸前的怀表、肉垫鞋套、听诊器、燕尾服、单片放大镜，还有伙计穿的红帽衫。
// 每件都是一张硬网格挂在骨头上（原点 = 骨头），进场前就挂好，全场合批照收，不多花绘制次数。左右各造一只，不许用负缩放镜像。
import { box, cyl, ring, sphere, torus, tube, soft, taper, cachedMesh, detail } from './kit.js';
import { B, HY } from './characterKit.js';
import { Ball, skin } from './sculpt.js';
import { toyTier } from './toyShader.js';
import { into } from './gpt/index.js';
import { gpt } from './kitGpt.js';

const PI = Math.PI, INK = '#2a1d1a', CREAM = '#fff3d8', RED = '#ef4a2a', GOLD = '#ffc23a', TEAL = '#1f6f6b', ORANGE = '#f2812a', TAN = '#b8693a', TAN2 = '#8f4a26';
const lod = () => (toyTier.hi ? 2 : toyTier.lod < 0.6 ? 0 : 1);
const part = (key, build, o) => cachedMesh('kh_' + key + lod(), (k) => { const { e, lite } = detail, l = lod(); detail.e = [0.012, 0.006, 0.002][l]; detail.lite = l < 2 ? 1 : 0; try { build(k); } finally { detail.e = e; detail.lite = lite; } }, o);

/** 手套、鞋套要盖得住升到四级往上的大手套、大靴子：[看哪样装备, 宽高长各放大多少, 往外挪多少] */
const GROW = { mitt: ['gloves', 1.5, 1.12, 1.24, 0.03], paw: ['shoes', 1.22, 1, 1.24, 0] };
function grow(ch, bone, m) { const g = GROW[/^kh_(mitt|paw)/.exec(m.name)?.[1]]; if (!g || !(ch.plan?.L[g[0]] > 3)) return; m.scale.set(m.scale.x * g[1], m.scale.y * g[2], m.scale.z * g[3]); m.position.x += g[4] * (/L$/.test(bone) ? 1 : -1); }
/** 挂到骨头上。at：相对骨头的 x y z rx ry rz s。顺手记进 ch.worn：这些要排在剪影之后画，见 mods/skill/count.js 的 hud */
export function wear(ch, bone, m, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 } = {}) { onBody(ch, m); ch.mesh.skeleton.bones[B[bone]].add(m); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.setScalar(s); grow(ch, bone, m); return m; }

/** 不挂骨头、但也总在人身前的（怀里的托盘、捆塔的绳子） */
export function onBody(ch, m) { (ch.worn ||= new Set()).add(m); return m; }

/** 棒球手套 0.24×0.27×0.17，挂 handL / handR。side：左 1 右 -1（拇指朝身体前面） */
export const mitt = (side = 1) => part('mitt' + side, (k) => {
  if (gpt(k, 'mitt', { side })) return;
  k.add(soft(0.12, 0.2, 0.17, 0.05), TAN, 'leather', { x: 0.01 * side, y: -0.085 }); for (let i = 0; i < 4; i++) k.add(cyl(0.028, 0.024, 0.12, 8), TAN, 'leather', { x: 0.015 * side, y: -0.2 + Math.abs(i - 1.5) * 0.012, z: -0.06 + i * 0.042 });
  k.add(cyl(0.03, 0.026, 0.12, 8), TAN, 'leather', { x: -0.03 * side, y: -0.09, z: 0.1, rx: -0.7 }); k.add(box(0.03, 0.1, 0.05, 0.008), TAN2, 'leather', { x: -0.015 * side, y: -0.16, z: 0.075, rx: -0.3 }); for (let i = 0; i < 3; i++) k.add(box(0.034, 0.012, 0.02, 0), CREAM, 'fabric', { x: -0.015 * side, y: -0.13 - i * 0.025, z: 0.075, ao: 0 });
  k.add(torus(0.062, 0.018, 6, 14), RED, 'leather', { y: 0.015, rx: PI / 2 }); k.add(cyl(0.018, 0.018, 0.012, 8), GOLD, 'brass', { x: 0.07 * side, y: -0.06, rz: PI / 2 });
});
/** 滑轮鞋的轮架 0.24×0.09×0.34，挂 footL / footR，轮子在鞋底外侧。userData.wheels 无（轮子太小，不转） */
export const skate = (side = 1) => part('skate' + side, (k) => {
  if (gpt(k, 'skate', { side })) return;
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

// ---------------------------------------------------------------- 后四派。都是初稿：尺寸、挂点照任务表（gpt/jobs.json 的 tool_wear tool_limbs tool_clothes），样子等 GPT 的
/** 塞在腰后、露出一角的红布 0.3×0.34，挂 hips 右后 */
export const capeCorner = () => part('cape', (k) => { k.add(taper(0.05, 0.3, 0.02, 0.16, 0.03, 0.012), RED, 'cloth', { y: -0.1, rz: 0.1 }); k.add(taper(0.03, 0.17, 0.012, 0.05, 0.028, 0.01), '#ffb52e', 'cloth', { x: 0.07, y: -0.24, z: -0.012, rz: 0.4 }); k.add(torus(0.05, 0.022, 5, 10), '#a82612', 'cloth', { y: 0.01, rx: PI / 2 }); });
/** 胸前的金怀表 0.28×0.42×0.08，挂 chest，原点在贴身那一面。盖子掀着，没有数字 */
export const tickerWatch = () => part('ticker', (k) => {
  if (gpt(k, 'ticker')) return;
  k.add(cyl(0.1, 0.1, 0.045, 18, 0.01), GOLD, 'gold', { y: -0.04, z: 0.025, rx: PI / 2 }); k.add(cyl(0.082, 0.082, 0.012, 18), CREAM, 'satin', { y: -0.04, z: 0.05, rx: PI / 2 }); k.add(box(0.012, 0.06, 0.008, 0), INK, 'satin', { y: -0.015, z: 0.058, ao: 0 }); k.add(box(0.045, 0.012, 0.008, 0), RED, 'satin', { x: 0.018, y: -0.04, z: 0.058, ao: 0 });
  k.add(cyl(0.1, 0.1, 0.016, 18), GOLD, 'gold', { x: -0.13, y: -0.04, z: 0.075, rx: PI / 2, rz: 0.5 }); k.add(cyl(0.02, 0.02, 0.04, 8), GOLD, 'gold', { y: 0.075, z: 0.025 }); k.add(tube([[0, 0.09, 0.02], [0.06, 0.16, 0.02], [0.13, 0.2, 0]], 0.014, 6, 6), GOLD, 'gold');
});
/** 肉垫鞋套 0.24×0.16×0.36，套在鞋外面，左右一样，挂 footL / footR，原点在脚骨 */
export const pawShoe = () => part('paw', (k) => {
  if (gpt(k, 'paw')) return;
  k.add(soft(0.2, 0.12, 0.32, 0.055), '#b9b4b0', 'velvet', { y: -0.032, z: 0.05 }); k.add(torus(0.075, 0.022, 6, 14), '#8f8a88', 'velvet', { y: 0.03, z: -0.02, rx: PI / 2 });
  for (let i = 0; i < 3; i++) k.add(sphere(0.036, 8, 6), '#ff9fb0', 'rubber', { x: (i - 1) * 0.062, y: -0.03, z: 0.2, sy: 0.9 }); k.add(sphere(0.055, 10, 6), '#ff9fb0', 'rubber', { y: -0.082, z: 0.06, sy: 0.4, sx: 1.2 });
});
/** 挂在脖子上的听诊器 0.4×0.45×0.12，挂 chest。红胶管、亮铬听头 */
export const stethoscope = () => part('steth', (k) => {
  if (into(k, 'tool_steth')) return;
  k.add(tube([[-0.13, 0.02, -0.02], [-0.15, -0.1, 0.05], [-0.06, -0.22, 0.075], [0, -0.27, 0.08]], 0.017, 10, 6), RED, 'rubber'); k.add(tube([[0.13, 0.02, -0.02], [0.15, -0.1, 0.05], [0.06, -0.22, 0.075], [0, -0.27, 0.08]], 0.017, 10, 6), RED, 'rubber');
  k.add(tube([[0, -0.27, 0.08], [0.03, -0.32, 0.085], [0.02, -0.36, 0.085]], 0.018, 5, 6), RED, 'rubber'); k.add(cyl(0.062, 0.062, 0.03, 16, 0.006), '#e4ebe2', 'chrome', { x: 0.02, y: -0.4, z: 0.09, rx: PI / 2 }); k.add(cyl(0.03, 0.03, 0.02, 10), GOLD, 'brass', { x: 0.02, y: -0.4, z: 0.112, rx: PI / 2 });
});
/** 燕尾服前襟 0.4×0.42×0.1：硬白衬衫、黑翻领、两颗金扣，挂 chest */
export const butlerFront = () => part('butler', (k) => {
  if (gpt(k, 'butler', { sx: 1.07, sz: 1.08 })) return; // 比图上宽一点：里头还穿着连帽衫
  k.add(taper(0.12, 0.34, 0.07, 0.2, 0.06, 0.02), '#fffaf0', 'satin', { y: -0.13, z: 0.01 }); k.both((q, s) => { q.add(taper(0.13, 0.36, 0.07, 0.07, 0.05, 0.014), '#241c22', 'velvet', { x: 0.115 * s, y: -0.14, rz: -0.16 * s }); q.add(cyl(0.017, 0.017, 0.014, 8), GOLD, 'gold', { x: 0.085 * s, y: -0.25, z: 0.05, rx: PI / 2 }); });
  k.add(box(0.05, 0.035, 0.012, 0.002), '#ffffff', 'cloth', { x: 0.12, y: -0.05, z: 0.04, rz: 0.12 });
});
/** 领结 0.18×0.1，挂 chest；穿帮的时候崩飞，所以单独一块 */
export const bowTie = () => part('bowtie', (k) => { k.both((q, s) => q.add(taper(0.035, 0.085, 0.035, 0.09, 0.045, 0.01), '#241c22', 'satin', { x: 0.045 * s, rz: (PI / 2) * -s })); k.add(box(0.04, 0.045, 0.045, 0.01), '#3a2c36', 'satin'); });
/** 后面两片燕尾 0.36×0.4，挂 coat（跟着后摆晃） */
export const coatTails = () => part('tails', (k) => k.both((q, s) => q.add(taper(0.07, 0.42, 0.02, 0.17, 0.035, 0.012), '#241c22', 'velvet', { x: 0.095 * s, y: -0.14, z: -0.04, rx: 0.16, rz: 0.05 * s })));
/** 左眼上的单片放大镜 0.26×0.3×0.06，挂 head */
export const monocle = () => part('loupe', (k) => { if (gpt(k, 'loupe')) return; k.add(torus(0.088, 0.017, 6, 20), GOLD, 'gold'); k.add(cyl(0.082, 0.082, 0.008, 18), '#cfeaf2', 'glassy', { rx: PI / 2 }); k.add(tube([[0.085, -0.02, 0], [0.13, -0.1, -0.03], [0.12, -0.2, -0.08]], 0.008, 7, 5), GOLD, 'gold'); });
/** 伙计引开保安时穿的红帽兜：罩在头上，两只猫耳朵。挂 head */
export const redHood = () => part('redhood', (k) => {
  if (gpt(k, 'hood', { y: HY - 1.07 - 0.35 })) return;
  const y = HY - 1.07; skin(k, new Ball(0.372, 0.366, 0.378, { y: y + 0.01, z: -0.05, side: true, e: 2.1, ev: 2.1 }), RED, 'cloth', { na: 22, nv: 12, zones: [{ a: [-0.6, 0.9], v: [0.16, 0.84], c: null }, { a: [-PI, -0.6], v: [0.46, 0.54], c: CREAM }] });
  k.add(torus(0.29, 0.036, 6, 22), '#a82612', 'cloth', { y: y + 0.01, z: 0.1 }); k.both((q, s) => { q.add(taper(0.15, 0.03, 0.2, 0.08, 0.03, 0.01), RED, 'cloth', { x: 0.2 * s, y: y + 0.39, z: -0.02, rz: -0.38 * s }); q.add(taper(0.085, 0.02, 0.13, 0.03, 0.015, 0.006), '#ffd9bf', 'cloth', { x: 0.2 * s, y: y + 0.38, z: 0.03, rz: -0.38 * s }); });
  k.both((q, s) => q.add(cyl(0.012, 0.012, s > 0 ? 0.2 : 0.14, 6), CREAM, 'fabric', { x: 0.09 * s, y: y - 0.36, z: 0.24 }));
});
/** 红帽衫的身子：前襟大口袋，挂 chest */
export const redHoodie = () => part('redhoodie', (k) => { if (gpt(k, 'hoodie', { y: -0.38, sx: 1.04, sz: 1.08 })) return; k.add(soft(0.46, 0.34, 0.38, 0.13), RED, 'cloth', { y: -0.13 }); k.add(soft(0.24, 0.13, 0.06, 0.03), '#a82612', 'cloth', { y: -0.21, z: 0.18 }); k.add(torus(0.17, 0.045, 6, 16), '#a82612', 'cloth', { y: 0.05, rx: PI / 2 }); });
