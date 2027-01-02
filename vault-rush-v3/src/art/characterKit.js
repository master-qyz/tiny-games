// 角色通用部件：骨骼表、蒙皮权重、裤子、鞋、袖子、手套、上衣、眼睛、人脸。
// 静止姿势 = 站直、双臂下垂，面朝 +Z（左手在 +X）。细节都用 sculpt.js 贴着曲面生成。
import { Color } from 'three';
import { capsule, tube, torus, fine, detail } from './kit.js';
import { Loft, Ball, skin, decal, ellipse, almond, pad, pipe, hoop, stitch, path } from './sculpt.js';
import { clamp, smooth } from '../core/util.js';

// [名称, 父骨骼, 相对父骨骼位置]
export const BONES = [
  ['hips', -1, 0, 0.56, 0], ['chest', 0, 0, 0.18, 0], ['head', 1, 0, 0.33, 0],
  ['armL', 1, 0.235, 0.25, 0], ['foreL', 3, 0, -0.2, 0], ['handL', 4, 0, -0.2, 0],
  ['armR', 1, -0.235, 0.25, 0], ['foreR', 6, 0, -0.2, 0], ['handR', 7, 0, -0.2, 0],
  ['thighL', 0, 0.115, -0.02, 0], ['shinL', 9, 0, -0.24, 0], ['footL', 10, 0, -0.22, 0],
  ['thighR', 0, -0.115, -0.02, 0], ['shinR', 12, 0, -0.24, 0], ['footR', 13, 0, -0.22, 0],
  ['bag', 1, 0, -0.08, -0.15], ['bagTop', 15, 0, 0.4, -0.12], ['ear', 2, 0, 0.5, 0], ['eyes', 2, 0, 0.3, 0.2], ['tail', 0, 0, 0.02, -0.13],
  // 主角装备专用：rig 背架（跟胸口走，不随背包鼓起来）、dish 雷达、gyro 陀螺臂、bit 钻头、coat 外套后摆
  ['rig', 1, 0, 0.1, -0.15], ['dish', 20, 0, 0.6, -0.3], ['gyro', 0, 0.2, 0.1, 0.12], ['bit', 1, 0.43, 0.38, 0.15], ['coat', 0, 0, 0.08, -0.1],
  // 表情骨只接在末尾，旧动作和街上共用的前二十根顺序不变
  ['browL', 2, .11, .43, .23], ['browR', 2, -.11, .43, .23], ['upper', 2, 0, .354, .22], ['lower', 2, 0, .354, .22],
  ['jaw', 2, 0, .153, .22], ['lipL', 2, .104, .216, .25], ['lipR', 2, -.104, .216, .25],
  // 肩膀的过渡：和大臂同一个点，分别只转三分之一、三分之二。只有带贴图的新角色用，骨骼贴图没变大
  ['shL1', 1, .235, .25, 0], ['shL2', 1, .235, .25, 0], ['shR1', 1, -.235, .25, 0], ['shR2', 1, -.235, .25, 0],
];
export const B = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
/* 新猫用不着陀螺臂和外套后摆，这两块借给左右护肩 */
B.padL = B.gyro; B.padR = B.coat;
/** 静止姿势下各骨骼的模型空间位置 */
export const REST = []; for (const [, p, x, y, z] of BONES) { const q = REST[p] || [0, 0, 0]; REST.push([q[0] + x, q[1] + y, q[2] + z]); }
export const HY = 0.74 + 0.33 + 0.31; // 头球心高度
export const KINDS = {
  player: { scale: 1, bulk: 1 }, runner: { scale: 0.93, bulk: 0.9 }, muscle: { scale: 1.16, bulk: 1.42 }, smith: { scale: 1, bulk: 0.94 },
  guard: { scale: 1.02, bulk: 1.1 }, swat: { scale: 1.08, bulk: 1.24 }, civ: { scale: 0.97, bulk: 1 }, hacker: { scale: 0.97, bulk: 1 }, driver: { scale: 1, bulk: 1 },
};
export const INK = '#2a1d1a', CREAM = '#fff3d8', RED = '#ef4a2a', GOLD = '#ffc23d', TEAL = '#1f6f6b', PI = Math.PI, H = Math.PI / 2;

const blend = (a, b, y0, y1) => (x, y) => { const t = smooth(clamp((y - y0) / (y1 - y0), 0, 1)); return [[a, 1 - t], [b, t]]; }; // y0→a, y1→b
export const wTorso = blend(B.hips, B.chest, 0.6, 0.86);
export const wArm = (s) => { const u = s > 0 ? B.armL : B.armR, f = u + 1; return blend(f, u, 0.72, 0.86); };
export const wLeg = (s) => { const u = s > 0 ? B.thighL : B.thighR; return blend(u + 1, u, 0.22, 0.36); };
const EYE = [0.3, 0, 0]; // 眼珠：清漆很亮但倒影是糊的，别抢画上去的高光
const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
/** 角度限制在 ±π 内的分区（左右袖子的外侧条纹会绕过背面） */
const wrapZone = (a0, a1, z) => (a1 > PI ? [{ ...z, a: [a0, PI] }, { ...z, a: [-PI, a1 - 2 * PI] }] : a0 < -PI ? [{ ...z, a: [a0 + 2 * PI, PI] }, { ...z, a: [-PI, a1] }] : [{ ...z, a: [a0, a1] }]);
const outer = (s, o0, o1, z) => (s > 0 ? wrapZone(H + o0, H + o1, z) : wrapZone(-H - o1, -H - o0, z)); // 外侧偏后为正

// ---------------------------------------------------------------- 鞋
/** 运动鞋 / 皮鞋：鞋底、鞋头、鞋带、后跟提带。dress=true 为皮鞋 */
export function shoe(k, s, x, foot, { col, sole = CREAM, toe = null, trim = INK, lace = CREAM, dress = false, size = 1 }) {
  const o = { bone: foot };
  k.at({ x, y: 0, z: 0.045, sx: size, sz: size }, (q) => {
    const S = new Loft([[0, 0.07, 0.136, 0, 0, 2.5], [0.014, 0.083, 0.153, 0, 0, 2.5], [0.038, 0.083, 0.153, 0, 0, 2.5], [0.047, 0.077, 0.146, 0, 0, 2.5]]);
    skin(q, S, sole, dress ? 'polished' : 'rubber', { na: 16, nv: 3, ...o, ao: 0.5, zones: dress ? [] : [{ v: [0.42, 0.62], c: trim }] });
    const U = new Loft([[0.044, 0.079, 0.147, 0, 0, 2.4], [0.066, 0.08, 0.143, 0, -0.002, 2.4], [0.09, 0.075, 0.122, 0, -0.016, 2.3], [0.115, 0.067, 0.092, 0, -0.038, 2.2], [0.14, 0.063, 0.074, 0, -0.05, 2], [0.16, 0.062, 0.07, 0, -0.052, 2]]);
    skin(q, U, col, dress ? 'paint' : 'vinyl', { na: 16, nv: 5, ...o, zones: toe ? [{ a: [-0.85, 0.85], v: [0, 0.3], c: toe, s: 'rubber' }, { a: [2.5, PI], both: true, v: [0.28, 1], c: trim }] : [] });
    if (!dress) for (let i = 0; i < 3; i++) q.add(pipe(U, [[-0.5 + i * 0.05, 0.5 + i * 0.15], [0, 0.46 + i * 0.15], [0.5 - i * 0.05, 0.5 + i * 0.15]], 0.0085, { h: 0.004, seg: 3, rad: 3 }), lace, 'fabric', { ...o, ao: 0 });
    else q.add(hoop(U, 0.34, 0.004, { h: 0.001, a0: -1.2, a1: 1.2, n: 8, rad: 4 }), trim, 'matte', { ...o, ao: 0 });
  });
}
// ---------------------------------------------------------------- 腿
/** shorts：短裤颜色（膝盖以上），此时 skinCol 露出来；shoeOpt 传 null 不做鞋（主角的鞋另算） */
export function legs(k, { pants, surf = 'fabric', hem = null, shoeOpt = {}, flare = 0.34, r = 0.092, stripes = null, bulk = 1, shorts = null, skinCol = '#e8b48a', knee = null, belt = null, seam = null }) {
  k.both((q, s) => {
    const x = 0.115 * (1 + (bulk - 1) * 0.5) * s, w = wLeg(s), foot = s > 0 ? B.footL : B.footR, R = r * (1 + (bulk - 1) * 0.35), f = 1 + flare;
    if (shoeOpt) shoe(q, s, x, foot, { size: 1 + (bulk - 1) * 0.35, ...shoeOpt });
    const L = new Loft([[0.1, R * f * 0.94], [0.106, R * f], [0.135, R * f], [0.2, R * (1 + flare * 0.6)], [0.28, R * (1 + flare * 0.18)], [0.36, R * 1.02], [0.45, R * 1.12, R * 1.16], [0.53, R * 1.18, R * 1.24], [0.59, R * 1.0, R * 1.1]],
      (a, v) => 1 + 0.028 * Math.sin(v * 46 + a * 1.3) * (bump(v, 0.5, 0.1) + bump(v, 0.17, 0.09) * 0.8) * (0.6 + 0.4 * Math.cos(a)));
    const Z = []; if (hem) Z.push({ v: [0, L.vy(0.137)], c: hem }); if (stripes) for (const [o0, o1, c] of stripes) Z.push(...outer(s, o0, o1, { c })); if (shorts) Z.push({ v: [L.vy(0.3), 1], c: shorts }); if (knee) Z.push({ a: [-0.7, 0.7], v: [L.vy(0.27), L.vy(0.37)], c: knee, s: 'leather' });
    q.at({ x }, () => { skin(q, L, shorts ? skinCol : pants, shorts ? 'vinyl' : surf, { na: 14, nv: 9, zones: Z, bone: w }); if (seam) q.add(stitch(L, path([s * (H - 0.35), 0.06], [s * (H - 0.35), 0.86]), 15, { w: 0.006 }), seam, 'matte', { bone: w, ao: 0 }); });
  });
  const b1 = 1 + (bulk - 1) * 0.6, b2 = 1 + (bulk - 1) * 0.4, P = new Loft([[0.455, 0.05, 0.05], [0.465, 0.13 * b1, 0.09 * b2], [0.5, 0.178 * b1, 0.128 * b2], [0.56, 0.19 * b1, 0.148 * b2, 0, 0, 2.3], [0.64, 0.186 * b1, 0.15 * b2, 0, 0, 2.3], [0.67, 0.17 * b1, 0.13 * b2]]);
  skin(k, P, shorts || pants, surf, { na: 18, nv: 6, bone: B.hips });
  if (belt) beltAt(k, P, belt);
}
function beltAt(k, P, { y = 0.625, col = '#5b3420', buckle = GOLD, bone = B.hips }) { const v = P.vy(y); skin(k, P, col, 'leather', { na: 18, nv: 1, v0: v - 0.08, v1: v + 0.08, h: 0.012, bone }); k.add(decal(P, 0, v, pad(0.085, 0.066, 0.014), { t: 0.02, h: 0.01 }), buckle, 'gold', { bone, ao: 0 }); k.add(decal(P, 0, v, pad(0.05, 0.034, 0.008), { t: 0.004, h: 0.028 }), col, 'leather', { bone, ao: 0 }); }
// ---------------------------------------------------------------- 手
/** 胖手套：手掌连着三根并拢的手指（指缝是压出来的沟）+ 拇指。darts：手背三道缝的颜色 */
export function hand(q, s, x, col, surf = 'leather', { darts = null, cuff = null, size = 1 } = {}) {
  const o = { bone: s > 0 ? B.handL : B.handR };
  const P = new Loft([[-0.128, 0.0005, 0.0005, -s * 0.03], [-0.122, 0.02, 0.034, -s * 0.029, 0, 2.6], [-0.098, 0.033, 0.054, -s * 0.024, 0, 2.6], [-0.066, 0.039, 0.06, -s * 0.012, 0, 2.5], [-0.03, 0.042, 0.057, 0, 0, 2.3], [0.004, 0.04, 0.045], [0.022, 0.044, 0.046]],
    (a, v) => 1 - 0.17 * clamp(1.15 - v * 2.1, 0, 1) * Math.max(0, Math.cos(Math.cos(a) * 5.6)) ** 6 * Math.abs(Math.sin(a)));
  q.at({ x, y: 0.588, s: size }, () => {
    skin(q, P, col, surf, { na: 18, nv: 8, ...o });
    q.add(capsule(0.0215, 0.03, 2, 7), col, surf, { x: -s * 0.014, y: -0.052, z: 0.058, rx: -0.7, rz: -s * 0.25, ...o });
    if (darts) for (let i = -1; i < 2; i++) q.add(stitch(P, path([s * H + i * 0.5, 0.5], [s * H + i * 0.44, 0.78]), 1, { len: 1, w: 0.008, h: 0.0025 }), darts, 'matte', { ...o, ao: 0 });
    if (cuff) q.add(torus(0.049, 0.016, 5, 12), cuff, surf, { y: 0.012, rx: H, ...o });
  });
}
// ---------------------------------------------------------------- 袖子
/** short：短袖颜色；cuff：罗纹袖口；stripes [[偏移起, 止, 颜色]…]；shape 可传整套自定义截面；glove 传 null 不做手 */
export function arms(k, { sleeve, surf = 'fabric', glove, gloveSurf = 'leather', darts = null, gloveCuff = null, r = 0.076, stripes = null, bulk = 1, short = null, cuff = null, shape = null, handSize = 1, cap = null, seam = null, na = 12 }) {
  k.both((q, s) => {
    const x = 0.235 * bulk * s, w = wArm(s), hb = s > 0 ? B.foreL : B.foreR;
    const L = new Loft(shape || [[0.617, r * 0.5], [0.617, r * 0.92], [0.622, r * 1.05], [0.65, r * 1.12], [0.7, r * 1.08], [0.78, r * 1.03], [0.86, r * 1.12], [0.94, r * 1.24, r * 1.28], [0.985, r * 1.24, r * 1.28, -s * 0.002], [1.02, r * 1.1, r * 1.16, -s * 0.007], [1.045, r * 0.86, r * 0.93, -s * 0.014], [1.06, r * 0.54, r * 0.6, -s * 0.022], [1.067, 0.0005, 0.0005, -s * 0.03]],
      shape ? null : (a, v) => 1 + 0.026 * Math.sin(v * 52 + a * 1.4) * (bump(v, 0.44, 0.1) + bump(v, 0.2, 0.08)));
    const Z = []; if (stripes) for (const [o0, o1, c] of stripes) Z.push(...outer(s, o0, o1, { c, v: [0, 0.9] })); if (cap) Z.push({ v: [L.vy(0.96), 1], c: cap }); if (short) Z.push({ v: [L.vy(0.86), 1], c: short, s: 'fabric' });
    q.at({ x }, () => {
      skin(q, L, sleeve, surf, { na, nv: 13, zones: Z, bone: w });
      if (short) q.add(hoop(L, L.vy(0.866), 0.009, { n: 12, rad: 5 }), short, 'fabric', { bone: w, k: 0.9 });
      if (cuff) { const C = new Loft([[0.59, r * 0.55], [0.59, r * 0.9], [0.606, r * 0.96], [0.632, r * 1.0], [0.636, r * 0.9]]); skin(q, C, cuff, 'knit', { na: 14, nv: 3, bone: hb }); }
      if (seam) q.add(stitch(L, path([-s * H * 0.3, 0.1], [-s * H * 0.3, 0.75]), 12, { w: 0.006 }), seam, 'matte', { bone: w, ao: 0 });
    });
    if (glove) hand(q, s, x, glove, gloveSurf, { darts, cuff: gloveCuff, size: handSize });
  });
}
// ---------------------------------------------------------------- 上身
/** 躯干曲面。belly 肚子、chestW 胸宽倍率（倒三角身材 >1）、long 下摆到多低 */
export const torsoSurf = ({ w = 0.44, d = 0.31, bulk = 1, belly = 0.03, top = 1, y0 = 0.575, waist = 1, folds = 1 } = {}) => {
  const W = (w / 2) * bulk, D = (d / 2) * (1 + (bulk - 1) * 0.55);
  return new Loft([[y0, W * 0.93 * waist, D * 1.02], [y0 + 0.008, W * waist, D * 1.12, 0, 0.006, 2.3], [0.66, W * 1.01 * waist, D * 1.18 + belly * 0.2, 0, belly * 0.4, 2.4], [0.75, W * 1.02 * (0.5 + waist * 0.5), D * 1.18 + belly * 0.35, 0, belly * 0.55, 2.4], [0.84, W * 1.0 * (0.5 + top * 0.5), D * 1.14 + belly * 0.15, 0, belly * 0.35, 2.4], [0.93, W * 0.95 * top, D * 1.02, 0, 0.008, 2.4], [1.0, W * 0.8 * top, D * 0.86, 0, 0.004, 2.2], [1.045, W * 0.56 * top, D * 0.7, 0, 0, 2], [1.075, W * 0.36, D * 0.52]],
    folds ? (a, v) => 1 + 0.016 * folds * Math.sin(v * 38 + Math.cos(a) * 2.2) * bump(v, 0.22, 0.13) * (0.4 + 0.6 * Math.abs(Math.sin(a))) : null);
};
/** 立领 / 帽兜堆在脖子上的一圈 */
export const collar = (k, col, { r = 0.15, t = 0.05, y = 1.06, surf = 'fabric', bone = B.chest, z = 0.004, sz = 0.92, tilt = 0.12 } = {}) => k.add(torus(r, t, 8, 20), col, surf, { y, z, rx: H + tilt, sy: sz, bone, k: 0.94 });

// ---------------------------------------------------------------- 脸
/**
 * 大眼睛：黑底 + 彩色虹膜 + 瞳孔 + 一大一小两颗高光，全部贴着脸的曲面，眨眼由 eyes 骨骼压扁。
 * shape：轮廓；iris null 则是一颗亮黑豆豆眼；white 眼白颜色
 */
export function eyes(k, S, { a = 0.4, el = 0.02, rx = 0.05, ry = 0.06, p0 = 0, p1 = 0, tilt = 0, iris = null, white = null, col = '#1a1110', dome = 0.012, look = 0.12, lid = null, glow = null, pupil = 0.62 }) {
  const v = Ball.el(el), o = { bone: B.eyes, ao: 0 };
  k.both((q, s) => fine(() => {
    const A = a * s, put = (outl, c, sf, opt) => q.add(decal(S, A, v, outl, opt), c, sf, o), e = p0 || p1 ? (s > 0 ? almond(rx, ry, p0, p1) : almond(rx, ry, p1, p0)) : ellipse(rx, ry, 16), R = Math.max(rx, ry), cx = -s * rx * look;
    // 每一层都顺着眼球的弧度鼓起来，不会互相穿插
    const on = (r, up) => ({ t: 0.0005, h: 0.004 + dome * (1 - (r / R) ** 2) + up, dome: dome * (r / R) ** 2 * 0.9 }), ir = Math.min(rx * 0.8, ry * (white ? 0.66 : 0.78));
    put(e, white || col, white ? 'gloss' : EYE, { t: 0.004, dome, rot: tilt * s });
    if (iris || white) put(ellipse(ir, ir * 1.06, 16), iris || col, EYE, { ...on(ir, 0.0025), ox: cx });
    if (glow) put(ellipse(ir * 0.74, ir * 0.5, 14), glow, 'lit', { ...on(ir * 0.7, 0.0035), ox: cx, oy: -ir * 0.42 }); // 虹膜下半圈透亮，像玻璃珠
    if (iris) put(ellipse(ir * pupil, ir * pupil * 1.2, 14), col, EYE, { ...on(ir * 0.7, 0.0045), ox: cx, oy: ir * 0.08 });
    const hi = Math.min(rx, ry); put(ellipse(hi * 0.25, hi * 0.31, 10), '#ffffff', 'warm', { t: 0.0005, h: dome + 0.009, rings: [0.9], ox: cx + hi * 0.3, oy: hi * 0.38 }); put(ellipse(hi * 0.12, hi * 0.12, 6), '#ffffff', 'lit', { t: 0.0005, h: dome + 0.0085, rings: [0.9], ox: cx - hi * 0.3, oy: -hi * 0.34 });
    if (lid) q.add(pipe(S, almondTop(S, A, v, rx, ry, tilt * s), 0.0085, { h: 0.006, seg: 8, rad: 5 }), lid, 'vinyl', o);
  }));
}
// 上眼线：沿眼睛上缘走的一道弧
function almondTop(S, a, v, rx, ry, rot) { const r = 0.3, c = Math.cos(rot), s = Math.sin(rot); return Array.from({ length: 7 }, (_, i) => { const t = -1.08 + (i / 6) * 2.16, x = t * rx, y = ry * Math.sqrt(Math.max(0, 1 - (t / 1.15) ** 2)) + 0.006; return [a + (x * c - y * s) / r, v + (x * s + y * c) / (r * PI)]; }); }
/** 腮红：两团贴着脸的淡色 */
export const blush = (k, S, a, el, r = 0.045, col = '#ff9c84') => k.both((q, s) => q.add(decal(S, a * s, Ball.el(el), ellipse(r, r * 0.68, 12), { t: 0.001, h: 0.001 }), col, 'vinyl', { bone: B.head, ao: 0 }));
/** 贴在脸上的一笔（眉毛、花纹）：中间粗两头细 */
export const brush = (k, S, a, el, len, wid, rot, col, { surf = 'vinyl', t = 0.006, both = true, p = 0.75, bone = B.head } = {}) => { const f = (q, s) => q.add(decal(S, a * s, Ball.el(el), almond(len / 2, wid / 2, p, p, 14), { t, rot: rot * s, dome: 0.002 }), col, surf, { bone, ao: 0 }); both ? k.both(f) : f(k, 1); };
/** 嘴：a 坐标序列画线 */
export const mouth = (k, S, pts, col = INK, r = 0.0055, h = 0.001) => k.add(pipe(S, pts.map(([a, el]) => [a, Ball.el(el)]), Math.max(r, detail.e * 0.6), { h, seg: pts.length * 3, rad: 5 }), col, 'satin', { bone: B.head, ao: 0 });
/** 亮鼻头：黑色小三角 + 高光 */
export function noseTip(k, { y, z, w = 0.045, h = 0.034, col = INK, d = 0.03 }) { const N = new Ball(w, h, d, { y, z, e: 2.2, mod: (p) => { p.x *= 1 + (p.y / h) * 0.28; } }), o = { bone: B.head, ao: 0 }; skin(k, N, col, 'glassy', { na: 12, nv: 8, ...o }); k.add(decal(N, 0.25, 0.74, ellipse(w * 0.3, h * 0.16, 8), { t: 0.001, h: 0.001 }), '#ffffff', 'lit', o); }

/** 人脸：头、耳朵、鼻子、腮红、脖子。返回头部曲面 */
export function humanHead(k, col, { jaw = 0.12, rx = 0.292, rosy = null, nose = true, beard = null } = {}) {
  const h = { bone: B.head }, S = new Ball(rx, 0.292, 0.285, { y: HY, e: 2.15, mod: (p) => { const t = clamp(-p.y / 0.29, 0, 1); p.x *= 1 - t * t * jaw + bump(p.y, -0.09, 0.08) * 0.04; p.z *= 1 - t * t * 0.05; } });
  skin(k, S, col, 'vinyl', { na: 20, nv: 13, ...h, zones: beard ? [{ a: [-1.75, 1.75], v: [0, 0.34], c: beard, s: 'matte' }] : [] });
  k.add(capsule(0.085, 0.1, 2, 12), col, 'vinyl', { y: 1.08, k: 0.8, bone: B.chest });
  k.both((q, s) => q.at({ x: 0.287 * s, y: HY - 0.025, ry: 0.35 * s }, () => { skin(q, new Ball(0.026, 0.066, 0.05), col, 'vinyl', { na: 10, nv: 7, ...h, k: 0.97 }); q.add(tube([[0.02 * s, 0.03, 0.02], [0.026 * s, 0.02, -0.02], [0.026 * s, -0.02, -0.012], [0.02 * s, -0.03, 0.012]], 0.007, 6, 4), col, 'vinyl', { k: 0.74, ao: 0, ...h }); }));
  if (nose) skin(k, new Ball(0.045, 0.04, 0.038, { y: HY - 0.045, z: 0.285 }), col, 'vinyl', { na: 10, nv: 8, k: 0.94, ...h });
  blush(k, S, 0.72, -0.24, 0.046, rosy || new Color(col).lerp(new Color('#f0563a'), 0.3).getStyle()); return S;
}
