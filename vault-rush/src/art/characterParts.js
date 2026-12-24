// 角色建模：把每种角色的零件合并成一个蒙皮几何体。静止姿势 = 站直、双臂下垂，面朝 +Z（左手在 +X）。
import { Kit, box, taper, soft, cyl, ring, sphere, capsule, torus, tube, lathe, extrude, rrect, starPts, deform } from './kit.js';
import { makeRng, clamp, smooth } from '../core/util.js';

// [名称, 父骨骼, 相对父骨骼位置]
export const BONES = [
  ['hips', -1, 0, 0.56, 0], ['chest', 0, 0, 0.18, 0], ['head', 1, 0, 0.33, 0],
  ['armL', 1, 0.235, 0.25, 0], ['foreL', 3, 0, -0.2, 0], ['handL', 4, 0, -0.2, 0],
  ['armR', 1, -0.235, 0.25, 0], ['foreR', 6, 0, -0.2, 0], ['handR', 7, 0, -0.2, 0],
  ['thighL', 0, 0.115, -0.02, 0], ['shinL', 9, 0, -0.24, 0], ['footL', 10, 0, -0.22, 0],
  ['thighR', 0, -0.115, -0.02, 0], ['shinR', 12, 0, -0.24, 0], ['footR', 13, 0, -0.22, 0],
  ['bag', 1, 0, -0.08, -0.15], ['bagTop', 15, 0, 0.4, -0.12], ['ear', 2, 0, 0.5, 0], ['eyes', 2, 0, 0.3, 0.2],
];
export const B = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const HY = 0.74 + 0.33 + 0.31; // 头球心高度
export const KINDS = {
  player: { scale: 1, bulk: 1 }, runner: { scale: 0.93, bulk: 0.9 }, muscle: { scale: 1.16, bulk: 1.42 }, smith: { scale: 1, bulk: 0.94 },
  guard: { scale: 1.02, bulk: 1.1 }, swat: { scale: 1.08, bulk: 1.24 }, civ: { scale: 0.97, bulk: 1 },
};
const INK = '#2a1d1a', CREAM = '#fff3d8', RED = '#ef4a2a', GOLD = '#ffc23d', TEAL = '#1f6f6b';

const blend = (a, b, y0, y1) => (x, y) => { const t = smooth(clamp((y - y0) / (y1 - y0), 0, 1)); return [[a, 1 - t], [b, t]]; }; // y0→a, y1→b
const wTorso = blend(B.hips, B.chest, 0.6, 0.86);
const wArm = (s) => { const u = s > 0 ? B.armL : B.armR, f = u + 1; return blend(f, u, 0.72, 0.86); };
const wLeg = (s) => { const u = s > 0 ? B.thighL : B.thighR; return blend(u + 1, u, 0.22, 0.36); };

/** 头部球面摆放：az 左右(弧度,正=角色左侧) el 上下，r 半径 */
const onHead = (k, az, el, r, fn, cy = HY) => k.at({ y: cy }, () => k.at({ ry: az }, () => k.at({ rx: -el }, () => k.at({ z: r }, fn))));

// ---------------------------------------------------------------- 通用部件
function legs(k, { pants, shoe, sole = CREAM, flare = 0.34, r = 0.092, stripe, bulk = 1, shorts = null, skin = '#e8b48a' }) {
  k.both((q, s) => {
    const x = 0.115 * (1 + (bulk - 1) * 0.5) * s, w = wLeg(s), foot = s > 0 ? B.footL : B.footR, R = r * (1 + (bulk - 1) * 0.35);
    const g = deform(capsule(R, 0.4, 2, 8, 5), (v) => { const y = v.y + 0.33, f = 1 + flare * smooth(clamp((0.3 - y) / 0.2, 0, 1)); v.x *= f; v.z *= f; if (v.y < -0.24) v.y = -0.24; });
    q.add(g, shorts ? (px, py) => (py > 0.3 ? shorts : skin) : pants, 'matte', { x, y: 0.33, bone: w });
    if (stripe) q.add(deform(capsule(0.024, 0.34, 1, 5, 4), (v) => { v.x = v.x * 0.5 + R * flare * smooth(clamp((0.0 - v.y) / 0.2, 0, 1)) * 0.95; }), stripe, 'matte', { x: x + s * (R - 0.004), y: 0.33, sx: s, bone: w, ao: 0 });
    q.add(taper(0.17, 0.1, 0.29, 0.13, 0.2, 0.045, 0, -0.03), shoe, 'satin', { x, y: 0.085, z: 0.045, bone: foot });
    q.add(box(0.185, 0.045, 0.31, 0.02), sole, 'satin', { x, y: 0.024, z: 0.045, bone: foot, ao: 0 });
  });
  k.add(soft(0.36 * (1 + (bulk - 1) * 0.6), 0.2, 0.27 * (1 + (bulk - 1) * 0.4), 0.09, 1), shorts || pants, 'matte', { y: 0.56, bone: B.hips });
}
function arms(k, { sleeve, glove, r = 0.076, stripe, bulk = 1, short = null, cuff = null }) {
  k.both((q, s) => {
    const x = 0.235 * bulk * s, w = wArm(s), hand = s > 0 ? B.handL : B.handR;
    const g = deform(capsule(r, 0.31, 2, 8, 5), (v) => { const f = 1 + 0.16 * smooth(clamp((v.y + 0.02) / 0.14, 0, 1)); v.x *= f; v.z *= f; });
    q.add(g, sleeve, 'matte', { x, y: 0.815, bone: w });
    if (short && short !== sleeve) q.add(cyl(r * 1.42, r * 1.12, 0.17, 9, 0.03), short, 'matte', { x, y: 0.935, bone: s > 0 ? B.armL : B.armR });
    if (stripe) q.add(capsule(0.022, 0.29, 1, 5, 4), stripe, 'matte', { x: x + s * (r + 0.004), y: 0.8, sx: 0.55, bone: w, ao: 0 });
    if (cuff) q.add(cyl(r * 1.12, r * 1.12, 0.05, 9, 0.014), cuff, 'matte', { x, y: 0.625, bone: hand });
    q.add(sphere(0.082, 8, 6), glove, 'satin', { x, y: 0.555, sx: 0.85, sy: 1.08, bone: hand });
    q.add(sphere(0.036, 5, 4), glove, 'satin', { x: x - s * 0.05, y: 0.575, z: 0.055, sy: 1.3, bone: hand });
  });
}
function torso(k, { top, bulk = 1, w = 0.44, d = 0.31, hem, belly = 0.05, surf = 'matte' }) {
  const g = deform(soft(w * bulk, 0.52, d * (1 + (bulk - 1) * 0.55), 0.14, 2), (v) => {
    const t = clamp(v.y / 0.26, -1, 1);
    v.x *= bulk > 1.2 ? 1 + t * 0.13 : 1 - t * 0.05; v.z *= 1 - t * 0.06; if (v.z > 0) v.z += belly * (1 - (t + 0.25) ** 2);
  });
  k.add(g, top, surf, { y: 0.81, bone: wTorso });
  if (hem) k.add(soft(w * bulk * (bulk > 1.2 ? 0.92 : 1.05), 0.075, d * (1 + (bulk - 1) * 0.55) + 0.06, 0.035, 1), hem, surf, { y: 0.585, z: 0.012, bone: wTorso });
}
/** 椭圆黑眼睛 + 高光 */
function eyes(k, { az = 0.36, el = 0.02, r = 0.3, sx = 1, sy = 1, size = 0.05, white = null, tilt = 0, col = '#1d1412', glint = true }) {
  k.both((q, s) => onHead(q, az * s, el, r, () => {
    if (white) q.add(sphere(size * 1.55, 9, 7), white, 'gloss', { sz: 0.3, sy: 1.15, z: -0.008, bone: B.eyes, ao: 0 });
    q.add(sphere(size, 8, 6), col, 'glassy', { sx: 0.78 * sx, sy: 1.2 * sy, sz: 0.38, rz: tilt * s, bone: B.eyes, ao: 0 });
    if (glint) q.add(sphere(size * 0.3, 4, 3), '#ffffff', 'lit', { x: 0.014, y: size * 0.5, z: size * 0.36, sz: 0.5, bone: B.eyes });
  }));
}
/** 动物面具上的一笔红纹 */
const stroke = (k, az, el, r, len, wid, rz, col = RED) => onHead(k, az, el, r, () => k.add(capsule(wid, len, 1, 5), col, 'satin', { rz, sz: 0.42, bone: B.head, ao: 0 }));
function backpack(k, { col = TEAL, dark = '#164f4c', flap = '#2b8a83' }) {
  const bo = { bone: B.bag };
  k.add(deform(soft(0.42, 0.46, 0.27, 0.1, 2), (v) => { const t = v.y / 0.23; v.x *= 1 - t * 0.09; v.z *= 1 - t * 0.12; }), col, 'matte', { y: 0.82, z: -0.29, ...bo });
  k.add(soft(0.41, 0.14, 0.29, 0.06, 1), flap, 'matte', { y: 1.015, z: -0.292, ...bo });
  k.add(soft(0.27, 0.19, 0.09, 0.04, 1), dark, 'matte', { y: 0.735, z: -0.435, ...bo });
  k.add(box(0.24, 0.03, 0.03, 0.01), CREAM, 'satin', { y: 0.815, z: -0.475, ...bo, ao: 0 });
  k.both((q, s) => { q.add(box(0.035, 0.2, 0.025, 0.008), '#7a4a2a', 'satin', { x: 0.1 * s, y: 0.96, z: -0.435, rx: 0.06, ...bo }); q.add(box(0.06, 0.05, 0.02, 0.008), GOLD, 'gold', { x: 0.1 * s, y: 0.9, z: -0.452, ...bo }); });
  // 肩带
  k.both((q, s) => q.add(tube([[0.13 * s, 1.04, -0.16], [0.15 * s, 1.085, 0], [0.155 * s, 0.98, 0.155], [0.165 * s, 0.82, 0.185], [0.2 * s, 0.7, 0.06]], 0.026, 7, 4), dark, 'matte', { sz: 1, bone: wTorso }));
  // 冒出来的钞票
  const m = { bone: B.bagTop };
  [[-0.1, 0.03, 0.3], [0.02, 0.06, -0.12], [0.12, 0.02, -0.4]].forEach(([x, y, rz], i) => k.at({ x, y: 1.14 + y, z: -0.29 + (i - 1) * 0.03, rz, rx: 0.12 * (i - 1) }, () => { k.add(box(0.15, 0.17, 0.045, 0.01), '#74c07c', 'matte', m); k.add(box(0.156, 0.05, 0.05, 0.008), CREAM, 'matte', m); }));
}
function hood(k, col, { r = 0.33, rim = true, z = -0.035 } = {}) {
  k.add(deform(sphere(r, 14, 9), (v) => { if (v.z < 0) { v.z *= 1.04; if (v.y > 0) v.y *= 1.02; } }), col, 'matte', { y: HY, z, bone: B.head });
  if (rim) k.add(torus(0.272, 0.034, 5, 16), col, 'matte', { y: HY + 0.005, z: 0.112, rx: -0.05, k: 0.9, bone: B.head });
  k.add(ring(0.2, 0.1, 0.09, 10, 0.03), col, 'matte', { y: 1.075, k: 0.86, bone: B.chest });
}
const foxEar = (q, s, { az = 0.6, col, inner, len = 0.27 }) => q.at({ y: HY }, () => q.at({ rz: -az * s, rx: -0.1 }, () => q.at({ y: 0.4 }, () => {
  q.add(taper(0.25, len, 0.12, 0.035, 0.035, 0.028, 0, -0.012), col, 'matte', { bone: B.ear });
  q.add(taper(0.16, len * 0.7, 0.03, 0.02, 0.016, 0.01, 0, -0.03), inner, 'matte', { y: -0.028, z: 0.052, bone: B.ear, ao: 0 });
})));

// ---------------------------------------------------------------- 各角色
const MAKE = {
  player(k, C) {
    const red = C || RED, dk = '#b92f17';
    legs(k, { pants: red, shoe: CREAM, sole: INK, stripe: CREAM });
    torso(k, { top: red, hem: dk });
    arms(k, { sleeve: red, glove: INK, stripe: CREAM, cuff: dk });
    // 拉链、口袋、抽绳
    k.add(box(0.02, 0.4, 0.02, 0.005), CREAM, 'satin', { y: 0.79, z: 0.208, rx: -0.03, bone: wTorso, ao: 0 });
    k.add(box(0.035, 0.05, 0.02, 0.006), GOLD, 'gold', { y: 0.93, z: 0.208, bone: wTorso });
    k.both((q, s) => { q.add(capsule(0.009, 0.1, 2, 5), CREAM, 'matte', { x: 0.055 * s, y: 0.955, z: 0.186, bone: wTorso, ao: 0 }); q.add(box(0.1, 0.018, 0.015, 0.005), dk, 'matte', { x: 0.115 * s, y: 0.71, z: 0.196, rz: 0.45 * s, ry: 0.2 * s, bone: wTorso, ao: 0 }); });
    hood(k, red);
    // 狐狸面具：奶油底、红纹、尖吻
    k.add(deform(sphere(0.29, 16, 11), (v) => { const t = clamp(-v.y / 0.29, 0, 1); v.x *= 1.04 - t * 0.3; if (v.z > 0) v.z += t * 0.03; }), CREAM, 'satin', { y: HY, z: 0.062, bone: B.head });
    k.add(deform(sphere(1, 12, 9), (v) => { const t = clamp((v.z + 0.3) / 1.3, 0, 1), r = 0.16 - t * 0.095; v.x *= r * 1.05; v.y = v.y * r * 0.8 + t * 0.022; v.z *= 0.2; }), CREAM, 'satin', { y: HY - 0.1, z: 0.3, bone: B.head });
    k.add(sphere(0.045, 8, 6), INK, 'glassy', { y: HY - 0.052, z: 0.487, sx: 1.15, sy: 0.85, bone: B.head });
    
    eyes(k, { az: 0.46, el: 0.09, r: 0.353, size: 0.05, tilt: 0.5, sx: 1.75, sy: 0.72 });
    k.both((q, s) => {
      stroke(q, 0.47 * s, 0.33, 0.342, 0.1, 0.02, (Math.PI / 2 + 0.5) * s);   // 上扬的眉纹
      stroke(q, 0.95 * s, -0.2, 0.312, 0.1, 0.016, (Math.PI / 2 + 0.25) * s); stroke(q, 0.9 * s, -0.37, 0.308, 0.075, 0.014, (Math.PI / 2 + 0.4) * s); // 颊纹
      foxEar(q, s, { col: RED, inner: CREAM });
    });
    onHead(k, 0, 0.5, 0.336, () => k.add(taper(0.02, 0.13, 0.03, 0.075, 0.03, 0.01), red, 'satin', { bone: B.head, ao: 0 }));
    backpack(k, {});
  },
  runner(k, C) {
    const y = C || GOLD, dk = '#d9921c';
    legs(k, { pants: INK, shoe: RED, sole: CREAM, stripe: y, flare: 0.05, r: 0.08 });
    torso(k, { top: y, w: 0.4, hem: dk });
    arms(k, { sleeve: y, glove: CREAM, stripe: INK, cuff: dk, r: 0.068, bulk: 0.9 });
    k.add(box(0.36, 0.07, 0.02, 0.008), INK, 'matte', { y: 0.86, z: 0.19, bone: wTorso, ao: 0 });
    k.add(ring(0.2, 0.09, 0.1, 12, 0.03), dk, 'matte', { y: 1.07, bone: B.chest });
    // 兔子面具
    k.add(sphere(0.305, 14, 10), '#fffaf0', 'satin', { y: HY, sx: 0.98, bone: B.head });
    k.both((q, s) => { q.add(sphere(0.1, 8, 6), '#fffaf0', 'satin', { x: 0.062 * s, y: HY - 0.1, z: 0.26, sy: 0.82, bone: B.head }); onHead(q, 0.8 * s, -0.2, 0.3, () => q.add(sphere(0.05, 8, 6), '#ffab9a', 'matte', { sz: 0.25, bone: B.head, ao: 0 })); });
    k.add(sphere(0.034, 7, 5), '#ff7a6b', 'gloss', { y: HY - 0.045, z: 0.335, sy: 0.75, bone: B.head });
    k.add(box(0.07, 0.075, 0.03, 0.008), '#ffffff', 'gloss', { y: HY - 0.2, z: 0.27, bone: B.head });
    eyes(k, { az: 0.4, el: 0.08, r: 0.292, size: 0.05 });
    k.both((q, s) => q.at({ x: 0.115 * s, y: HY + 0.26, rz: -0.16 * s, rx: -0.1 }, () => {
      q.add(capsule(0.062, 0.27, 2, 7, 2), '#fffaf0', 'satin', { y: 0.17, sz: 0.5, bone: B.ear }); q.add(capsule(0.034, 0.21, 2, 6), '#ffab9a', 'matte', { y: 0.17, z: 0.02, sz: 0.5, bone: B.ear, ao: 0 });
    }));
    // 头带 + 斜挎包
    k.add(ring(0.312, 0.28, 0.07, 14, 0.014), RED, 'matte', { y: HY + 0.14, sx: 0.93, sz: 0.93, bone: B.head });
    k.add(soft(0.3, 0.24, 0.13, 0.05, 1), '#a8643a', 'matte', { x: 0.06, y: 0.72, z: -0.22, bone: B.bag }); k.add(box(0.31, 0.09, 0.14, 0.03), '#8a4e2c', 'matte', { x: 0.06, y: 0.82, z: -0.222, bone: B.bag }); k.add(box(0.05, 0.05, 0.02, 0.006), GOLD, 'gold', { x: 0.06, y: 0.785, z: -0.296, bone: B.bag });
    k.add(tube([[0.17, 0.78, -0.17], [-0.02, 1.0, -0.17], [-0.17, 1.075, 0], [-0.06, 0.93, 0.2], [0.14, 0.7, 0.19], [0.2, 0.7, 0]], 0.018, 10, 4), '#8a4e2c', 'matte', { bone: wTorso });
  },
  muscle(k, C) {
    const top = C || TEAL, skin = '#d99a6c', b = 1.42;
    legs(k, { pants: '#4a3a4a', shoe: '#7a4a2a', sole: INK, flare: 0.1, r: 0.115, bulk: b });
    torso(k, { top, bulk: b, d: 0.34, belly: 0.05 });
    k.add(soft(0.36, 0.16, 0.25, 0.07, 1), skin, 'matte', { y: 1.045, z: 0.015, bone: B.chest });
    k.both((q, s) => { q.add(soft(0.17, 0.3, 0.3, 0.07, 1), skin, 'matte', { x: 0.285 * s, y: 0.9, bone: wTorso }); q.add(box(0.03, 0.4, 0.02, 0.006), CREAM, 'matte', { x: 0.3 * s, y: 0.72, z: 0.17, ry: 0.5 * s, bone: wTorso, ao: 0 }); });
    k.add(extrude(starPts(0.105, 0.05), 0.03, 0.008), CREAM, 'satin', { y: 0.84, z: 0.255, bone: wTorso, ao: 0 });
    k.add(soft(0.6, 0.1, 0.42, 0.04, 1), '#6b3a22', 'satin', { y: 0.585, z: 0.012, bone: wTorso }); k.add(box(0.14, 0.11, 0.03, 0.015), GOLD, 'gold', { y: 0.585, z: 0.235, bone: wTorso });
    arms(k, { sleeve: skin, glove: '#7a4a2a', r: 0.112, bulk: b, cuff: RED });
    k.both((q, s) => q.add(sphere(0.135, 9, 7), skin, 'matte', { x: 0.24 * b * s, y: 0.985, bone: s > 0 ? B.armL : B.armR }));
    // 熊面具（小头大身）
    const br = '#8a5636', q0 = { bone: B.head };
    k.add(sphere(0.285, 14, 10), br, 'matte', { y: HY - 0.03, sx: 1.06, ...q0 });
    k.add(sphere(0.13, 10, 7), '#f0d3a0', 'matte', { y: HY - 0.12, z: 0.215, sx: 1.2, sy: 0.85, ...q0 });
    k.add(sphere(0.045, 8, 6), INK, 'glassy', { y: HY - 0.07, z: 0.335, sx: 1.35, sy: 0.85, ...q0 });
    k.add(box(0.012, 0.06, 0.012, 0.004), INK, 'matte', { y: HY - 0.135, z: 0.342, ...q0 });
    k.both((q, s) => { q.add(sphere(0.095, 10, 7), br, 'matte', { x: 0.2 * s, y: HY + 0.2, sz: 0.6, bone: B.ear }); q.add(sphere(0.055, 8, 6), '#f0d3a0', 'matte', { x: 0.2 * s, y: HY + 0.2, z: 0.04, sz: 0.5, bone: B.ear }); });
    eyes(k, { az: 0.4, el: 0.05, r: 0.283, size: 0.042 });
    k.both((q, s) => onHead(q, 0.4 * s, 0.3, 0.285, () => q.add(capsule(0.017, 0.075, 2, 5), '#5a3420', 'matte', { rz: Math.PI / 2 - 0.32 * s, sz: 0.6, ...q0 })));
    k.add(ring(0.306, 0.27, 0.085, 14, 0.015), RED, 'matte', { y: HY + 0.105, ...q0 });
    k.add(box(0.16, 0.05, 0.02, 0.01), RED, 'matte', { x: 0.05, y: HY + 0.05, z: -0.3, rz: -0.6, ...q0 }); k.add(box(0.16, 0.05, 0.02, 0.01), RED, 'matte', { x: 0.1, y: HY + 0.1, z: -0.3, rz: -0.15, ...q0 });
  },
  smith(k, C) {
    const plum = C || '#6d3a5c', dk = '#4a2440', b = 0.94, h = { bone: B.head };
    legs(k, { pants: '#4b4347', shoe: INK, sole: '#7a4a2a', flare: 0.05, r: 0.08 });
    torso(k, { top: plum, w: 0.42, bulk: b });
    k.add(taper(0.13, 0.3, 0.03, 0.2, 0.03, 0.01), CREAM, 'matte', { y: 0.92, z: 0.178, rx: -0.12, bone: wTorso, ao: 0 });
    k.both((q, s) => q.add(taper(0.055, 0.16, 0.03, 0.1, 0.03, 0.01), dk, 'matte', { x: 0.095 * s, y: 0.945, z: 0.183, rz: -0.35 * s, rx: -0.12, bone: wTorso }));
    k.both((q, s) => { q.add(taper(0.1, 0.075, 0.05, 0.03, 0.03, 0.012), RED, 'satin', { x: 0.052 * s, y: 1.045, z: 0.19, rz: Math.PI / 2 * s, bone: B.chest }); q.add(sphere(0.018, 6, 5), GOLD, 'gold', { x: 0, y: s > 0 ? 0.8 : 0.72, z: 0.206, bone: wTorso }); q.add(taper(0.15, 0.3, 0.035, 0.19, 0.04, 0.012), plum, 'matte', { x: 0.095 * s, y: 0.47, z: -0.145, rx: 0.14, bone: B.hips }); });
    k.add(sphere(0.03, 7, 5), '#c7341a', 'satin', { y: 1.045, z: 0.2, bone: B.chest });
    arms(k, { sleeve: plum, glove: CREAM, r: 0.07, bulk: b, cuff: CREAM });
    // 听诊器
    k.add(tube([[0.13, 1.06, -0.03], [0.15, 1.0, 0.16], [0.07, 0.83, 0.225], [0.02, 0.76, 0.225], [-0.07, 0.83, 0.225], [-0.15, 1.0, 0.16], [-0.13, 1.06, -0.03]], 0.012, 14, 4), '#3b4a4c', 'gloss', { bone: wTorso }); k.add(cyl(0.045, 0.045, 0.028, 12, 0.008), '#dfe6e8', 'chrome', { x: 0.02, y: 0.72, z: 0.23, rx: Math.PI / 2, bone: wTorso });
    // 浣熊面具
    const g = '#a9a39c';
    k.add(sphere(0.295, 14, 10), g, 'matte', { y: HY, sx: 1.03, ...h });
    k.both((q, s) => { onHead(q, 0.42 * s, 0.03, 0.262, () => q.add(sphere(0.105, 10, 7), '#3b3135', 'matte', { sx: 1.25, sy: 0.85, sz: 0.5, rz: -0.35 * s, ...h, ao: 0 })); onHead(q, 0.5 * s, 0.36, 0.272, () => q.add(capsule(0.024, 0.1, 2, 6), CREAM, 'matte', { rz: Math.PI / 2 - 0.35 * s, sz: 0.8, ...h, ao: 0 })); q.add(taper(0.12, 0.12, 0.07, 0.05, 0.035, 0.025), g, 'matte', { x: 0.215 * s, y: HY + 0.2, rz: -0.55 * s, bone: B.ear }); });
    k.add(taper(0.15, 0.12, 0.16, 0.11, 0.15, 0.04), CREAM, 'matte', { y: HY - 0.11, z: 0.285, ...h }); k.add(sphere(0.036, 8, 6), INK, 'glassy', { y: HY - 0.06, z: 0.368, sx: 1.2, sy: 0.85, ...h });
    eyes(k, { az: 0.4, el: 0.04, r: 0.312, size: 0.04, white: '#fffaf0' });
    onHead(k, -0.4, 0.04, 0.345, () => { k.add(torus(0.072, 0.011, 4, 14), GOLD, 'gold', h); }); k.add(tube([[-0.21, HY - 0.02, 0.29], [-0.26, HY - 0.16, 0.2], [-0.2, 1.04, 0.13]], 0.006, 8, 4), GOLD, 'gold', h);
    // 礼帽
    k.at({ y: HY + 0.235, rz: -0.13, rx: -0.07, x: 0.02 }, () => { k.add(cyl(0.3, 0.3, 0.035, 16, 0.014), '#33272d', 'satin', h); k.add(cyl(0.185, 0.215, 0.3, 14, 0.025), '#33272d', 'satin', { y: 0.155, ...h }); k.add(cyl(0.195, 0.199, 0.065, 14, 0.008), RED, 'satin', { y: 0.055, ...h }); });
  },
  guard(k, C, rng) {
    const navy = C || '#2f4f86', dk = '#22365e', skin = rng.pick(['#eebd94', '#d9996a', '#a66a45']), b = 1.1, h = { bone: B.head }, hair = rng.pick(['#4a2c1e', '#7a4a2a', '#6b6460']);
    legs(k, { pants: dk, shoe: '#231a1c', sole: '#4a3f42', flare: 0.04, stripe: GOLD, r: 0.09, bulk: b });
    torso(k, { top: navy, bulk: b, belly: 0.075, d: 0.32 });
    k.add(soft(0.47 * b, 0.075, 0.405, 0.035, 1), '#231a1c', 'satin', { y: 0.59, z: 0.03, bone: wTorso }); k.add(box(0.1, 0.085, 0.03, 0.012), GOLD, 'gold', { y: 0.59, z: 0.238, bone: wTorso });
    k.both((q, s) => { q.add(box(0.075, 0.09, 0.06, 0.015), '#3a2a28', 'satin', { x: 0.19 * s, y: 0.565, z: 0.16, ry: 0.5 * s, bone: wTorso }); q.add(box(0.12, 0.09, 0.02, 0.01), '#263f70', 'matte', { x: 0.12 * s, y: 0.87, z: 0.193, rx: -0.1, ry: 0.13 * s, bone: wTorso }); q.add(soft(0.13, 0.035, 0.13, 0.015, 1), GOLD, 'satin', { x: 0.2 * b * s, y: 1.055, rz: -0.35 * s, bone: B.chest }); });
    k.add(taper(0.075, 0.27, 0.025, 0.05, 0.02, 0.01), '#1d1a20', 'satin', { y: 0.88, z: 0.222, rx: -0.05, bone: wTorso, ao: 0 }); k.add(extrude(starPts(0.05, 0.026), 0.02, 0.006), GOLD, 'gold', { x: 0.13, y: 0.955, z: 0.188, bone: wTorso });
    k.add(ring(0.17, 0.08, 0.07, 12, 0.02), navy, 'matte', { y: 1.07, bone: B.chest, k: 0.85 });
    arms(k, { sleeve: navy, glove: skin, bulk: b, cuff: GOLD, r: 0.08 });
    head(k, skin, { ears: true, nose: true });
    k.add(deform(sphere(0.304, 14, 8), (v) => { if (v.y < 0.02) v.y = 0.02 + (v.y - 0.02) * 0.5; if (v.z > 0.12) v.z = 0.12; }), hair, 'matte', { y: HY + 0.0, z: -0.02, sx: 1.02, ...h });
    eyes(k, { az: 0.33, el: 0.03, r: 0.292, size: 0.04 });
    k.both((q, s) => { onHead(q, 0.35 * s, 0.24, 0.297, () => q.add(capsule(0.017, 0.07, 2, 5), hair, 'matte', { rz: Math.PI / 2 + 0.28 * s, ...h })); q.add(capsule(0.034, 0.085, 3, 7), hair, 'matte', { x: 0.058 * s, y: HY - 0.13, z: 0.292, rz: (Math.PI / 2 - 0.38) * s, ry: 0.35 * s, sz: 0.8, ...h }); });
    // 大檐帽
    k.at({ y: HY + 0.175, rx: -0.14, s: 0.93 }, () => {
      k.add(cyl(0.305, 0.305, 0.095, 16, 0.02), dk, 'matte', { y: 0, ...h }); k.add(cyl(0.311, 0.311, 0.03, 16, 0.008), GOLD, 'satin', { y: -0.02, ...h });
      k.add(deform(lathe([[0, 0], [0.3, 0], [0.365, 0.08], [0.33, 0.125], [0, 0.145]], 16, 0.03), (v) => { v.y += Math.max(0, v.z) * 0.16; }), navy, 'matte', { y: 0.035, ...h });
      k.add(deform(lathe([[0.2, -0.012], [0.44, -0.012], [0.44, 0.012], [0.2, 0.012]], 10, 0.008, { closed: true, arc: Math.PI }), (v) => { v.y -= Math.max(0, v.z - 0.18) ** 1.2 * 0.45; }), '#1a1518', 'gloss', { y: -0.05, z: -0.02, ry: -Math.PI / 2, ...h });
      k.add(extrude(starPts(0.075, 0.042, 6), 0.03, 0.01), GOLD, 'gold', { y: 0.085, z: 0.35, rx: -0.2, ...h });
    });
    // 手电筒
    const f = { bone: B.handR }, X = -0.235 * b; k.add(cyl(0.028, 0.03, 0.2, 10, 0.006), '#2a2c30', 'metal', { x: X, y: 0.5, z: 0.07, rx: Math.PI / 2, ...f }); k.add(cyl(0.032, 0.055, 0.07, 12, 0.008), '#2a2c30', 'metal', { x: X, y: 0.5, z: 0.19, rx: Math.PI / 2, ...f }); k.add(cyl(0.045, 0.045, 0.012, 12, 0.003), '#fff2c0', 'glow', { x: X, y: 0.5, z: 0.228, rx: Math.PI / 2, ...f });
  },
  swat(k, C) {
    const c0 = C || '#5f7280', dk = '#3d4a57', b = 1.24, h = { bone: B.head }, w = wTorso;
    legs(k, { pants: c0, shoe: '#2b2f36', sole: '#3a3a3e', flare: 0.02, r: 0.1, bulk: b });
    k.both((q, s) => q.add(soft(0.13, 0.13, 0.06, 0.03, 1), dk, 'satin', { x: 0.13 * s, y: 0.32, z: 0.1, bone: s > 0 ? B.shinL : B.shinR }));
    torso(k, { top: c0, bulk: b, d: 0.33, belly: 0.03 });
    k.add(soft(0.48 * b * 0.9, 0.36, 0.42, 0.07, 2), dk, 'satin', { y: 0.86, bone: w });
    for (let i = -1; i < 2; i++) k.add(box(0.12, 0.13, 0.06, 0.02), '#52616e', 'matte', { x: i * 0.145, y: 0.76, z: 0.225, bone: w });
    k.add(box(0.26, 0.075, 0.02, 0.008), '#e9e2d2', 'satin', { y: 0.93, z: 0.212, bone: w, ao: 0 }); k.add(box(0.3, 0.1, 0.02, 0.008), '#e9e2d2', 'satin', { y: 0.92, z: -0.212, bone: w, ao: 0 });
    for (const z of [0.223, -0.223]) for (let i = -2; i < 3; i++) k.add(box(0.03, 0.04, 0.008, 0.002), dk, 'matte', { x: i * 0.045, y: z > 0 ? 0.93 : 0.92, z, bone: w, ao: 0 });
    k.add(soft(0.56, 0.07, 0.42, 0.03, 1), '#2b2f36', 'satin', { y: 0.6, bone: w });
    arms(k, { sleeve: c0, glove: '#2b2f36', bulk: b, r: 0.09 });
    k.both((q, s) => q.add(soft(0.17, 0.13, 0.19, 0.055, 1), dk, 'satin', { x: 0.26 * b * s, y: 1.0, bone: s > 0 ? B.armL : B.armR }));
    k.add(sphere(0.27, 14, 10), '#2a2226', 'matte', { y: HY - 0.02, ...h });
    k.add(deform(sphere(0.325, 18, 12), (v) => { if (v.y < -0.02) v.y = -0.02 + (v.y + 0.02) * (v.z > 0.05 ? 0.1 : 0.45); }), c0, 'satin', { y: HY + 0.05, ...h });
    k.add(deform(lathe([[0.31, -0.1], [0.345, -0.1], [0.345, 0.07], [0.31, 0.07]], 12, 0.012, { closed: true, arc: 2.5 }), () => {}, false), '#3fb0a4', 'glassy', { y: HY + 0.0, ry: -1.25, ...h });
    k.add(box(0.2, 0.05, 0.05, 0.015), dk, 'satin', { y: HY + 0.13, z: 0.32, ...h }); k.add(taper(0.16, 0.09, 0.1, 0.13, 0.08, 0.03), dk, 'satin', { y: HY - 0.2, z: 0.2, ...h });
    k.both((q, s) => q.add(cyl(0.07, 0.07, 0.05, 10, 0.015), dk, 'satin', { x: 0.315 * s, y: HY - 0.02, rz: Math.PI / 2, ...h }));
    // 盾牌（挂在胸骨上，跟随左臂方向）
    const S = { bone: B.chest }; k.at({ x: 0.13, y: 0.8, z: 0.47, ry: 0.12 }, () => {
      const bend = (g) => deform(g, (v) => { v.z -= v.x * v.x * 0.5; }, false);
      k.add(bend(extrude(rrect(0.62, 0.98, 0.09, 3), 0.045, 0.014)), '#44525f', 'satin', S);
      k.add(bend(extrude(rrect(0.4, 0.17, 0.04, 2), 0.05, 0.008)), '#8fe0d4', 'glassy', { y: 0.27, z: 0.006, ...S });
      k.add(bend(extrude(rrect(0.5, 0.2, 0.03, 2), 0.05, 0.006)), '#fff3d8', 'satin', { y: -0.04, z: 0.005, ...S, ao: 0 });
      k.add(extrude(starPts(0.085, 0.04), 0.03, 0.006), '#ef4a2a', 'satin', { y: -0.04, z: 0.03, ...S, ao: 0 });
      k.both((q, s) => q.add(box(0.12, 0.05, 0.02, 0.008), '#2f4f86', 'satin', { x: 0.17 * s, y: -0.04, z: 0.017, ry: 0.15 * s, ...S, ao: 0 }));
    });
  },
  civ(k, C, rng) {
    const shirt = C || rng.pick(['#e0723c', '#3f8f8a', '#e8b23c', '#b8455a', '#6f9a4c', '#f0dcb0', '#7d5a8a']), pants = rng.pick(['#7a4a34', '#4a5a6a', '#8a7a4c', '#5a3a4a', '#c9a26a']), skin = rng.pick(['#f0c09a', '#d99a6c', '#a86c46', '#7a4a32']), hair = rng.pick(['#2f1f1a', '#6b3a22', '#a8632c', '#d9a84a', '#8a8580']), h = { bone: B.head };
    legs(k, { pants, shoe: rng.pick(['#7a4a2a', '#e8dcc0', '#8a2f2a']), sole: INK, flare: 0.5 });
    torso(k, { top: shirt, hem: rng.chance(0.5) ? pants : null });
    if (rng.chance(0.5)) for (let i = 0; i < 2; i++) k.add(soft(0.452, 0.045, 0.36, 0.02, 1), CREAM, 'matte', { y: 0.74 + i * 0.11, z: 0.012, bone: wTorso, ao: 0 }); else k.both((q, s) => q.add(taper(0.05, 0.12, 0.025, 0.1, 0.03, 0.01), CREAM, 'matte', { x: 0.07 * s, y: 0.99, z: 0.16, rz: -0.5 * s, rx: -0.3, bone: wTorso, ao: 0 }));
    arms(k, { sleeve: rng.chance(0.5) ? skin : shirt, glove: skin, short: shirt });
    head(k, skin, { ears: true, nose: true });
    eyes(k, { az: 0.34, el: 0.03, r: 0.29, size: 0.04 });
    const st = rng.int(0, 4);
    if (st === 0) { k.add(sphere(0.4, 14, 11), hair, 'cloth', { y: HY + 0.13, z: -0.07, sy: 0.92, ...h }); } // 爆炸头
    else if (st === 4) { k.add(deform(sphere(0.315, 16, 9), (v) => { if (v.y < 0.06) v.y = 0.06; }), RED, 'matte', { y: HY + 0.02, ...h }); k.add(soft(0.3, 0.04, 0.22, 0.02, 1), RED, 'matte', { y: HY + 0.1, z: 0.33, rx: 0.1, ...h }); k.add(deform(sphere(0.305, 12, 8), (v) => { if (v.z > 0.02) v.z = 0.02; }), hair, 'matte', { y: HY - 0.03, z: -0.02, ...h }); } else {
      k.add(deform(sphere(0.325, 16, 11), (v) => { if (v.z > 0 && v.y < 0.13) { v.z *= 0.2; } if (st === 2 && v.z <= 0.05 && v.y < 0) { v.y *= 1.35; v.x *= 1.1; } }), hair, 'matte', { y: HY + 0.02, z: -0.025, ...h });
      if (st === 1) k.add(sphere(0.13, 10, 8), hair, 'matte', { y: HY + 0.36, z: -0.06, ...h });
      if (st === 3) { k.add(deform(torus(0.29, 0.05, 6, 14, Math.PI), (v) => { v.z += 0.02; }), hair, 'matte', { y: HY + 0.05, z: 0.09, rx: -0.6, ...h }); }
    }
    if (rng.chance(0.35)) { k.both((q, s) => onHead(q, 0.36 * s, 0.03, 0.315, () => { q.add(cyl(0.085, 0.085, 0.02, 14, 0.006), rng() > 0.5 ? '#c7672a' : '#7a3a4a', 'glassy', { rx: Math.PI / 2, ...h }); })); k.add(box(0.08, 0.015, 0.015, 0.004), GOLD, 'gold', { y: HY + 0.02, z: 0.32, ...h }); }
    if (rng.chance(0.3)) k.both((q, s) => q.add(capsule(0.028, 0.07, 3, 6), hair, 'matte', { x: 0.05 * s, y: HY - 0.13, z: 0.285, rz: (Math.PI / 2 - 0.3) * s, ry: 0.3 * s, ...h }));
  },
};
function head(k, skin, { ears, nose }) {
  const h = { bone: B.head };
  k.add(deform(sphere(0.29, 14, 10), (v) => { if (v.y < 0) v.x *= 1 - v.y * v.y * 1.2; }), skin, 'satin', { y: HY, ...h });
  k.add(cyl(0.1, 0.09, 0.1, 10, 0.02), skin, 'satin', { y: 1.09, k: 0.85, bone: B.chest });
  if (ears) k.both((q, s) => q.add(sphere(0.06, 8, 6), skin, 'satin', { x: 0.29 * s, y: HY - 0.03, sx: 0.55, k: 0.93, ...h }));
  if (nose) k.add(sphere(0.048, 8, 6), skin, 'satin', { y: HY - 0.055, z: 0.3, sy: 0.85, k: 0.92, ...h });
}

export function buildCharacter(kind, color, seed = 0) {
  const k = new Kit({ ao: 0.2 });
  k.si = []; k.sw = [];
  (MAKE[kind] || MAKE.civ)(k, color, makeRng(seed * 7919 + 13));
  return k.geometry();
}
