// 角色建模：把每种角色的零件合并成一个蒙皮几何体。这里是自己人（红猫、跑腿兔、大力熊、开锁獾），保安特警路人在 characterCops.js
import * as THREE from 'three';
import { Kit, detail, arcN, fine, horn, box, taper, soft, cyl, ring, sphere, capsule, torus, tube, extrude, starPts, deform, fromTris } from './kit.js';
import { Loft, Ball, skin, decal, ellipse, almond, pad, pipe, hoop, stitch, path } from './sculpt.js';
import { BONES, B, HY, KINDS, INK, CREAM, RED, GOLD, TEAL, PI, H, wTorso, wArm, legs, arms, torsoSurf, collar, eyes, blush, brush, mouth, noseTip } from './characterKit.js';
import { COPS } from './characterCops.js';
import { CREW } from './characterCrew.js';
import { toyTier } from './toyShader.js';
import { makeRng, clamp, smooth } from '../core/util.js';
export { BONES, B, KINDS };

const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
const hd = { bone: B.head }, T = { bone: wTorso }, T0 = { bone: wTorso, ao: 0 };

// ---------------------------------------------------------------- 背包（跟着 bag 骨骼鼓起来）
function backpack(k, { col = TEAL, dark = '#134a47', flap = '#2b8a83', strap = '#8a5230' } = {}) {
  const o = { bone: B.bag }, o0 = { ...o, ao: 0 }, Y = 0.605;
  const S = new Loft([[Y, 0.12, 0.08, 0, 0, 2.6], [Y + 0.012, 0.19, 0.12, 0, 0, 2.8], [Y + 0.09, 0.212, 0.142, 0, 0, 3], [Y + 0.24, 0.205, 0.138, 0, 0.004, 3], [Y + 0.36, 0.186, 0.122, 0, 0.012, 2.8], [Y + 0.42, 0.17, 0.108, 0, 0.018, 2.6], [Y + 0.435, 0.15, 0.09, 0, 0.018, 2.4]], (a, v) => 1 + 0.012 * Math.sin(a * 6 + v * 9) * bump(v, 0.5, 0.25));
  k.at({ z: -0.292, ry: PI }, (q) => { // 正面朝后
    skin(q, S, col, 'cloth', { na: 22, nv: 8, ...o, zones: [{ v: [0, S.vy(Y + 0.075)], c: strap, s: 'leather' }] });
    q.add(hoop(S, S.vy(Y + 0.078), 0.006, { h: 0.001, n: 18, rad: 3 }), dark, 'cloth', o0);
    // 前袋：带盖，两排缝线
    q.add(decal(S, 0, S.vy(Y + 0.165), pad(0.25, 0.15, 0.035, 3), { t: 0.034, dome: 0.018, rings: [0.5, 0.84, 0.95] }), flap, 'cloth', o); q.add(decal(S, 0, S.vy(Y + 0.225), pad(0.262, 0.062, 0.022, 3), { t: 0.05, dome: 0.004, rings: [0.6, 0.94] }), strap, 'leather', o);
    q.add(cyl(0.017, 0.017, 0.012, 12, 0.004), GOLD, 'gold', { y: Y + 0.214, z: 0.198, rx: H, ...o0 });
    q.add(stitch(S, path([-0.62, S.vy(Y + 0.115)], [0.62, S.vy(Y + 0.115)]), 11, { h: 0.053, w: 0.005 }), CREAM, 'matte', o0);
    // 侧袋
    q.both((e, s) => { e.add(decal(S, s * 1.5, S.vy(Y + 0.16), pad(0.13, 0.17, 0.035, 2), { t: 0.03, dome: 0.012 }), flap, 'cloth', o); });
    // 顶盖：软塌塌地翻下来
    const F = new Loft([[Y + 0.32, 0.206, 0.146, 0, 0.012, 2.8], [Y + 0.33, 0.214, 0.153, 0, 0.012, 2.8], [Y + 0.4, 0.207, 0.147, 0, 0.012, 2.7], [Y + 0.448, 0.172, 0.118, 0, 0.012, 2.5], [Y + 0.468, 0.1, 0.066, 0, 0.012, 2.2], [Y + 0.472, 0.0005, 0.0005, 0, 0.012]]);
    skin(q, F, flap, 'cloth', { na: 22, nv: 7, ...o, zones: [{ v: [0, 0.2], c: strap, s: 'leather' }] }); q.add(stitch(F, path([-PI, 0.27], [PI, 0.27]), 34, { w: 0.005 }), CREAM, 'matte', o0);
    // 皮带 + 铜扣
    q.both((e, s) => { const X = 0.098 * s; e.add(tube([[X, Y + 0.468, 0.02], [X, Y + 0.446, 0.115], [X, Y + 0.385, 0.166], [X, Y + 0.31, 0.176], [X, Y + 0.255, 0.182]], 0.019, 10, 5), strap, 'leather', { ...o }); e.add(torus(0.024, 0.0065, 5, 12), GOLD, 'gold', { x: X, y: Y + 0.318, z: 0.196, ...o0 }); });
    q.add(decal(F, 0, 0.45, ellipse(0.036, 0.036, 16), { t: 0.006, da: 0.2 }), CREAM, 'fabric', o0); q.add(decal(F, 0, 0.45, starPts(0.026, 0.012), { t: 0.004, h: 0.006, da: 0.2, rings: [0.9] }), RED, 'fabric', o0);
    q.add(torus(0.032, 0.0095, 6, 12, PI), strap, 'leather', { y: Y + 0.468, z: -0.075, ...o }); // 提手
  });
  // 肩带
  k.both((q, s) => q.add(deform(tube([[0.12 * s, 1.03, -0.17], [0.142 * s, 1.092, -0.03], [0.146 * s, 1.058, 0.09], [0.152 * s, 0.95, 0.172], [0.16 * s, 0.82, 0.198], [0.19 * s, 0.7, 0.13], [0.2 * s, 0.66, -0.05]], 0.021, 16, 5), (v) => { v.x += (v.x - 0.15 * s) * 0.5; }), dark, 'cloth', T));
  k.both((q, s) => { q.add(box(0.066, 0.05, 0.014, 0.008), GOLD, 'gold', { x: 0.156 * s, y: 0.875, z: 0.207, rx: -0.12, ...T0 }); });
  // 冒出来的钞票
  const m = { bone: B.bagTop };
  [[-0.1, 0.02, 0.3, 0.02], [0.0, 0.055, -0.1, -0.03], [0.1, 0.02, -0.38, 0.01], [-0.02, 0.0, 0.12, 0.05]].forEach(([x, y, rz, z], i) => k.at({ x, y: 1.125 + y, z: -0.3 + z, rz, rx: 0.12 * (i - 1) }, () => { k.add(box(0.15, 0.19, 0.036, 0.008), i & 1 ? '#6fbd78' : '#82cb88', 'matte', m); k.add(box(0.1, 0.13, 0.04, 0), '#a9dba4', 'matte', { ...m, ao: 0 }); k.add(box(0.156, 0.045, 0.042, 0), CREAM, 'matte', m); }));
}
/** 三角立耳：外壳 + 内耳 + 深色耳尖。朝向由 rz / rx 决定 */
function pointyEar(q, s, { az = 0.6, col, tip, inner, len = 0.27, w = 0.118, surf = 'fabric', r = 0.3 }) {
  q.at({ y: HY }, () => q.at({ rz: -az * s, rx: -0.08 }, () => q.at({ y: r, ry: -0.1 * s }, () => {
    const E = new Loft([[0, w, 0.06, 0, 0, 2.2], [0.05, w * 0.97, 0.056, 0, -0.004, 2.2], [len * 0.45, w * 0.76, 0.044, 0, -0.012, 2.1], [len * 0.75, w * 0.42, 0.03, 0, -0.016], [len * 0.94, w * 0.13, 0.014, 0, -0.012], [len, 0.0005, 0.0005, 0, -0.01]]);
    skin(q, E, col, surf, { na: 16, nv: 9, bone: B.ear, zones: tip ? [{ v: [E.vy(len * 0.66), 1], c: tip }] : [] });
    q.add(decal(E, 0, E.vy(len * 0.4), [[-w * 0.6, -len * 0.24], [0, -len * 0.27], [w * 0.6, -len * 0.24], [w * 0.5, -0.01], [w * 0.28, len * 0.18], [0, len * 0.34], [-w * 0.28, len * 0.18], [-w * 0.5, -0.01]], { t: 0.004, dome: 0 }), inner, 'velvet', { bone: B.ear, ao: 0 });
  })));
}

// ---------------------------------------------------------------- 各角色
const MAKE = {
  player(k, C) {
    const red = C || RED, dk = '#a82612', deep = '#7c1a10';
    const st = [[-0.42, -0.14, CREAM], [0.14, 0.42, CREAM]];
    legs(k, { pants: red, hem: dk, stripes: st, flare: 0.3, shoeOpt: { col: CREAM, sole: '#fffaf0', toe: '#fffaf0', trim: red } });
    arms(k, { sleeve: red, stripes: st, cuff: deep, glove: '#3a2a28', darts: '#5a433c', gloveCuff: null });
    // 运动外套：奶油色肩片、拉链、斜插袋、罗纹下摆
    const S = torsoSurf({ belly: 0.03 }), yY = S.vy(0.945);
    skin(k, S, red, 'fabric', { na: 24, nv: 10, ...T, zones: [{ v: [yY, 1], c: CREAM }, { v: [yY - 0.022, yY], c: dk }, { a: [-0.028, 0.028], c: deep, s: 'matte' }] });
    const Hm = new Loft([[0.555, 0.19, 0.152, 0, 0, 2.3], [0.56, 0.213, 0.176, 0, 0.004, 2.3], [0.598, 0.222, 0.184, 0, 0.006, 2.3], [0.61, 0.212, 0.176, 0, 0.006, 2.3]], null); skin(k, Hm, deep, 'knit', { na: 24, nv: 3, ...T });
    k.add(pipe(S, path([0, 0.06], [0, 0.93]), 0.0065, { h: 0.001, seg: 14, rad: 5 }), GOLD, 'brass', T0); k.add(box(0.026, 0.05, 0.014, 0.006), GOLD, 'gold', { y: 0.925, z: 0.176, rx: -0.3, ...T0 });
    k.both((q, s) => { q.add(pipe(S, [[0.42 * s, S.vy(0.77)], [0.72 * s, S.vy(0.665)]], 0.0085, { h: 0.001, seg: 5, rad: 5 }), dk, 'fabric', T0); q.add(stitch(S, [[0.36 * s, S.vy(0.765)], [0.66 * s, S.vy(0.655)]], 7), CREAM, 'matte', T0); });
    k.add(decal(S, 0.52, S.vy(0.9), ellipse(0.032, 0.032, 16), { t: 0.005 }), GOLD, 'fabric', T0); k.add(decal(S, 0.52, S.vy(0.9), starPts(0.024, 0.011), { t: 0.004, h: 0.005, rings: [0.9] }), deep, 'fabric', T0); // 胸前徽章
    // 帽兜：奶油色中缝从额头一直盖到后脑，俯视时一眼认出来
    collar(k, dk, { r: 0.142, t: 0.056, y: 1.068, surf: 'fabric' });
    const Hd = new Ball(0.338, 0.33, 0.342, { y: HY + 0.004, z: -0.036, side: true, e: 2.08, ev: 2.1 }), W = 0.036;
    skin(k, Hd, red, 'fabric', { na: 26, nv: 14, ...hd, zones: [{ a: [-PI, -0.6], v: [0.5 - W, 0.5 + W], c: CREAM }, { a: [2.2, PI], v: [0.5 - W, 0.5 + W], c: CREAM }, { a: [-0.62, 0.86], v: [0.17, 0.83], c: null }] });
    k.both((q, s) => q.add(stitch(Hd, path([-0.7, 0.5 + s * (W + 0.018)], [-1.6, 0.5 + s * (W + 0.018)], [-2.9, 0.5 + s * (W + 0.018)]), 26, { w: 0.005 }), '#ffb29a', 'matte', { ...hd, ao: 0 }));
    // 面具：和帽兜之间留一道深缝，有厚度
    const M = new Ball(0.292, 0.283, 0.262, { y: HY - 0.004, z: 0.068, e: 2.1, mod: (p) => { const t = clamp(-p.y / 0.283, 0, 1); p.x *= 1 + bump(p.y, -0.06, 0.09) * 0.045 - t * t * 0.3; if (p.z > 0) p.z += bump(p.y, -0.09, 0.08) * bump(p.x, 0, 0.09) * 0.05; if (p.y > 0.13) p.z -= (p.y - 0.13) * 0.3; } });
    k.add(torus(detail.lite ? 0.266 : 0.277, detail.lite ? 0.031 : 0.034, 5, 24), dk, 'fabric', { y: HY + 0.002, z: 0.074, sy: 1.02, rx: -0.03, ...hd, ao: 0.4 });
    skin(k, M, '#fff0d2', 'vinyl', { na: 24, nv: 13, a0: -1.75, a1: 1.75, ...hd });
    // 吻部、鼻头、猫嘴、胡须点
    const Mz = new Ball(0.098, 0.066, 0.088, { y: HY - 0.098, z: 0.302, e: 2.1, mod: (p) => { if (p.z > 0) p.x *= 1 - p.z * 2.4; p.y += Math.max(0, p.z) * 0.12; } }); skin(k, Mz, '#fffaf0', 'vinyl', { na: 16, nv: 9, ...hd });
    noseTip(k, { y: HY - 0.058, z: 0.383, w: 0.036, h: 0.025, d: 0.024 });
    mouth(k, Mz, [[0, 0.32], [0, -0.1], [0.25, -0.42], [0.62, -0.28], [0.9, 0.06], [1.02, 0.24]], INK, 0.0055); mouth(k, Mz, [[0, -0.1], [-0.25, -0.42], [-0.62, -0.3], [-0.85, -0.04]], INK, 0.0055); // 一边嘴角翘得更高：坏笑
    k.add(decal(Mz, 0.44, Ball.el(-0.47), [[-0.011, 0.009], [0.011, 0.009], [0.001, -0.017]], { t: 0.005 }), '#ffffff', 'gloss', { ...hd, ao: 0 }); // 小虎牙
    k.both((q, s) => { for (const [a, e] of [[0.62, 0.0], [0.86, 0.1], [0.8, -0.18]]) q.add(decal(Mz, a * s, Ball.el(e), ellipse(0.0055, 0.0055, 6), { t: 0.001, h: 0.001 }), '#8a4a34', 'matte', { ...hd, ao: 0 }); });
    eyes(k, M, { a: 0.46, el: 0.045, rx: 0.07, ry: 0.073, p0: 0.02, p1: 0.42, tilt: 0.24, iris: '#ee7a12', glow: '#ffbe3c', pupil: 0.72, dome: 0.015, lid: '#3a1c16' });
    blush(k, M, 0.7, -0.33, 0.05, '#ffad8c');
    brush(k, M, 0.46, 0.55, 0.13, 0.046, 0.4, red, { both: false }); brush(k, M, -0.46, 0.585, 0.13, 0.046, -0.18, red, { both: false }); // 挑起一边眉毛
    brush(k, M, 1.0, -0.1, 0.1, 0.03, 0.14, red); brush(k, M, 0.98, -0.26, 0.085, 0.027, 0.34, red);
    k.add(decal(M, 0, Ball.el(0.62), [[-0.032, 0.06], [0, 0.078], [0.032, 0.06], [0.014, -0.03], [0, -0.062], [-0.014, -0.03]], { t: 0.006 }), red, 'vinyl', { ...hd, ao: 0 });
    k.both((q, s) => pointyEar(q, s, { col: red, tip: '#3a2320', inner: '#ffd9bf' }));
    backpack(k, {});
    tail(k, [[0, 0.575, -0.1], [0.1, 0.5, -0.27], [0.25, 0.5, -0.41], [0.35, 0.63, -0.47], [0.36, 0.79, -0.44], [0.3, 0.92, -0.4]], 0.046, red, [[0.58, 0.66, dk], [0.8, 1, CREAM]]);
  },
  runner(k, C) {
    const y = C || GOLD, dk = '#e08a14', fur = '#fff8ec', pink = '#ffb9ab';
    const st = [[-0.2, 0.2, INK]];
    legs(k, { pants: '#33262a', stripes: [[-0.2, 0.2, y]], flare: 0.02, r: 0.08, hem: '#1f1719', shoeOpt: { col: RED, sole: CREAM, toe: CREAM, trim: INK } });
    arms(k, { sleeve: y, stripes: st, cuff: INK, glove: fur, gloveSurf: 'fur', r: 0.068, bulk: 0.9, handSize: 0.92 });
    const S = torsoSurf({ w: 0.4, d: 0.3, belly: 0.02 }), c = S.vy(0.845);
    skin(k, S, y, 'satin', { na: 26, nv: 13, ...T, zones: [{ v: [c - 0.055, c + 0.055], c: INK }, { v: [S.vy(0.965), 1], c: dk }, { a: [-0.026, 0.026], v: [0, c - 0.055], c: dk }] });
    skin(k, new Loft([[0.557, 0.17, 0.14], [0.563, 0.194, 0.168, 0, 0.004, 2.3], [0.598, 0.2, 0.174, 0, 0.004, 2.3], [0.608, 0.19, 0.165, 0, 0.004, 2.3]], null), INK, 'knit', { na: 22, nv: 3, ...T });
    // 胸前号码牌、背后大号 7
    k.add(decal(S, 0, c, pad(0.15, 0.115, 0.018, 2), { t: 0.007 }), CREAM, 'fabric', T0); seven(k, S, 0, c, 0.075, RED, 0.008);
    k.add(decal(S, PI - 0.001, S.vy(0.93), ellipse(0.088, 0.08, 20), { t: 0.006, da: 0.3 }), CREAM, 'fabric', T0); seven(k, S, PI - 0.001, S.vy(0.93), 0.09, RED, 0.007);
    collar(k, dk, { r: 0.125, t: 0.05, y: 1.058, surf: 'fabric' });
    // 兔子头：圆脸、鼓腮、门牙、长耳朵（一只折下来）
    const M = new Ball(0.302, 0.292, 0.29, { y: HY - 0.002, e: 2.1, mod: (p) => { p.x *= 1 + bump(p.y, -0.1, 0.1) * 0.07 - clamp(-p.y / 0.29, 0, 1) ** 2 * 0.16; } });
    skin(k, M, fur, 'fur', { na: 24, nv: 14, ...hd });
    k.both((q, s) => { skin(q, new Ball(0.07, 0.054, 0.06, { x: 0.05 * s, y: HY - 0.105, z: 0.262 }), '#fffdf8', 'fur', { na: 14, nv: 9, ...hd }); for (const [a, b] of [[0.075, -0.09], [0.09, -0.115], [0.066, -0.125]]) q.add(sphere(0.0055, 5, 4), '#c98a78', 'matte', { x: a * s, y: HY + b, z: 0.318 - (a - 0.066) * 0.4, ...hd, ao: 0 }); });
    noseTip(k, { y: HY - 0.062, z: 0.318, w: 0.03, h: 0.022, d: 0.02, col: '#f2645a' });
    k.both((q, s) => q.add(box(0.032, 0.058, 0.02, 0.007), '#ffffff', 'gloss', { x: 0.0172 * s, y: HY - 0.172, z: 0.283, rx: 0.12, ...hd, ao: 0 }));
    eyes(k, M, { a: 0.43, el: 0.07, rx: 0.043, ry: 0.06, dome: 0.013 }); blush(k, M, 0.84, -0.24, 0.052, '#ffc4b4');
    k.both((q, s) => { q.add(pipe(M, [[0.32 * s, Ball.el(0.37)], [0.46 * s, Ball.el(0.4)], [0.58 * s, Ball.el(0.35)]], 0.009, { h: 0.002, seg: 6, rad: 5 }), '#8a6a5a', 'matte', { ...hd, ao: 0 }); });
    const ear = (q, s, pts, wmax) => { const C2 = tubeEar(pts, wmax); q.add(C2[0], fur, 'fur', { bone: B.ear }); q.add(C2[1], pink, 'fabric', { bone: B.ear, ao: 0 }); };
    k.at({ y: HY + 0.2 }, (q) => { ear(q, 1, [[0.1, 0, -0.01], [0.13, 0.12, -0.03], [0.16, 0.25, -0.045], [0.18, 0.36, -0.04]], 0.066); ear(q, -1, [[-0.1, 0, -0.01], [-0.135, 0.12, -0.03], [-0.17, 0.225, -0.03], [-0.225, 0.262, 0.025], [-0.27, 0.215, 0.07]], 0.066); });
    // 红头带：后脑打结，两条尾巴飘着
    const HB = M.vy(HY + 0.125); skin(k, M, RED, 'fabric', { na: 26, nv: 2, v0: HB - 0.045, v1: HB + 0.045, h: 0.011, ...hd }); for (const s of [-1, 1]) k.add(hoop(M, HB + s * 0.045, 0.007, { h: 0.006, n: 24, rad: 5 }), '#c93418', 'fabric', { ...hd, ao: 0 });
    k.add(sphere(0.036, 9, 7), RED, 'fabric', { y: HY + 0.13, z: -0.285, sx: 1.2, ...hd }); for (const [x, rz, l] of [[-0.05, 0.42, 0.2], [0.05, -0.3, 0.17]]) k.add(deform(box(0.052, l, 0.014, 0.005), (v) => { v.z -= (0.5 - v.y / l) ** 2 * 0.06; v.x *= 1.25 - v.y / l * 0.5; }), RED, 'fabric', { x, y: HY + 0.05, z: -0.3, rz: -rz, bone: B.ear });
    // 斜挎皮包
    const bg = { bone: B.bag }; k.at({ x: 0.05, y: 0.735, z: -0.225, ry: PI }, (q) => { q.add(soft(0.29, 0.21, 0.12, 0.045, 3), '#a8643a', 'leather', bg); q.add(deform(soft(0.3, 0.13, 0.13, 0.04, 3), (v) => { if (v.y < 0) v.x *= 1 - v.y * v.y * 12; }), '#8a4a28', 'leather', { y: 0.052, z: 0.008, ...bg }); q.add(box(0.05, 0.042, 0.02, 0.008), GOLD, 'gold', { y: -0.004, z: 0.078, ...bg, ao: 0 }); });
    k.add(tube([[0.17, 0.78, -0.18], [-0.02, 1.0, -0.165], [-0.15, 1.075, -0.01], [-0.075, 0.965, 0.16], [0.08, 0.77, 0.19], [0.19, 0.68, 0.08], [0.2, 0.7, -0.08]], 0.016, 20, 5), '#7a4024', 'leather', T);
  },
  muscle(k, C) {
    const top = C || TEAL, dkT = '#124a48', furC = '#8f5732', b = 1.42;
    legs(k, { pants: '#55414f', seam: '#8a7082', flare: 0.08, r: 0.115, bulk: b, hem: '#3d2e3a', knee: null, belt: null, shoeOpt: { col: '#8a5230', sole: '#3a2a24', toe: '#6b3d22', trim: '#3a2a24' } });
    // 毛茸茸的大胳膊：三角肌、二头肌、粗前臂
    const r = 0.112, sh = [[0.6, r * 0.5], [0.61, r * 0.8], [0.66, r * 0.98], [0.7, r * 1.14], [0.745, r * 1.12], [0.79, r * 0.98], [0.85, r * 1.16], [0.92, r * 1.24], [0.985, r * 1.4, r * 1.44], [1.045, r * 1.22, r * 1.3], [1.09, r * 0.72, r * 0.8], [1.108, 0.0005, 0.0005]];
    arms(k, { sleeve: furC, surf: 'fur', glove: '#7a4526', gloveSurf: 'leather', darts: '#5b3018', bulk: b, r, shape: sh, handSize: 1.3, na: 16 });
    k.both((q, s) => { const L = new Loft([[0.606, 0.06], [0.606, 0.114], [0.616, 0.13], [0.664, 0.141], [0.678, 0.126]]); q.at({ x: 0.235 * b * s }, () => { skin(q, L, RED, 'knit', { na: 16, nv: 3, bone: s > 0 ? B.foreL : B.foreR }); q.add(hoop(L, 0.55, 0.0055, { h: 0.002, n: 14, rad: 4 }), CREAM, 'knit', { bone: s > 0 ? B.foreL : B.foreR, ao: 0 }); }); });
    // 倒三角躯干：毛皮打底，背心挖袖窿
    const S = torsoSurf({ bulk: b, w: 0.42, d: 0.34, top: 1.1, waist: 0.92, belly: 0.05, folds: 0.6 });
    skin(k, S, furC, 'fur', { na: 22, nv: 8, ...T });
    const vh = detail.lite ? 0.017 : 0.009, vz = [{ a: [H - 0.5, H + 0.5], v: [S.vy(0.82), 1.2], c: null, both: true }, { a: [-0.62, 0.62], v: [S.vy(0.985), 2], c: null }, { a: [PI - 0.6, PI + 0.01], both: true, v: [S.vy(1.0), 2], c: null }, { v: [S.vy(1.05), 2], c: null }];
    skin(k, S, top, 'cloth', { na: 24, nv: 11, h: vh, ...T, zones: [{ a: [H - 0.62, H + 0.62], v: [S.vy(0.8), 1.2], c: CREAM, both: true }, { a: [-0.74, 0.74], v: [S.vy(0.968), 2], c: CREAM }, { a: [PI - 0.72, PI + 0.01], both: true, v: [S.vy(0.985), 2], c: CREAM }, ...vz] });
    const star = (a, y, R) => { const v = S.vy(y); k.add(decal(S, a, v, starPts(R, R * 0.48), { t: 0.008, h: vh, rings: [0.9] }), CREAM, 'fabric', T0); }; star(0, 0.835, 0.105); star(PI - 0.001, 0.86, 0.13);
    // 举重腰带
    const W = S.vy(0.625); skin(k, S, '#7a4024', 'leather', { na: 28, nv: 3, v0: W - 0.075, v1: W + 0.075, h: vh + (detail.lite ? 0.018 : 0.011), ...T }); for (const s of [-1, 1]) k.add(hoop(S, W + s * 0.07, 0.009, { h: vh + 0.009, n: 26, rad: 5 }), '#5b2e18', 'leather', T0);
    k.add(decal(S, 0, W, pad(0.15, 0.105, 0.02, 3), { t: 0.016, h: vh + 0.011, dome: 0.006 }), GOLD, 'gold', T0); k.add(decal(S, 0, W, starPts(0.036, 0.017), { t: 0.008, h: vh + 0.031, rings: [0.9] }), '#e08a14', 'gold', T0);
    // 金链子 + 狗牌
    k.add(tube([[0.13, 1.045, -0.06], [0.15, 1.02, 0.08], [0.09, 0.965, 0.17], [0, 0.938, 0.19], [-0.09, 0.965, 0.17], [-0.15, 1.02, 0.08], [-0.13, 1.045, -0.06]], 0.0095, 24, 5), GOLD, 'gold', T0); k.add(box(0.045, 0.062, 0.012, 0.006), GOLD, 'gold', { y: 0.905, z: 0.196, rx: -0.1, ...T0 });
    // 熊头：小头大身，鼓腮，咬着牙签
    const M = new Ball(0.298, 0.272, 0.27, { y: HY - 0.028, e: 2.1, mod: (p) => { p.x *= 1 + bump(p.y, -0.09, 0.1) * 0.08; } }); skin(k, M, furC, 'fur', { na: 24, nv: 14, ...hd }); k.add(capsule(0.17, 0.1, 3, 16), furC, 'fur', { y: 1.02, z: 0.01, k: 0.86, bone: B.chest });
    const Mz = new Ball(0.136, 0.102, 0.112, { y: HY - 0.12, z: 0.222, e: 2.2 }); skin(k, Mz, '#f3d6a4', 'fur', { na: 20, nv: 12, ...hd }); noseTip(k, { y: HY - 0.068, z: 0.325, w: 0.052, h: 0.034, d: 0.028 });
    mouth(k, Mz, [[0, 0.1], [0, -0.32], [0.22, -0.5], [0.52, -0.42]]); mouth(k, Mz, [[0, -0.32], [-0.22, -0.5], [-0.52, -0.42]]); k.add(capsule(0.006, 0.1, 1, 5), '#f7dc9c', 'satin', { x: -0.095, y: HY - 0.165, z: 0.34, rz: 1.1, rx: 0.5, ...hd, ao: 0 });
    k.both((q, s) => q.at({ x: 0.212 * s, y: HY + 0.185, rz: -0.5 * s }, () => { const E = new Ball(0.09, 0.088, 0.05, { e: 2 }); skin(q, E, furC, 'fur', { na: 16, nv: 10, bone: B.ear }); q.add(decal(E, 0, 0.5, ellipse(0.056, 0.055, 14), { t: 0.003 }), '#f3d6a4', 'velvet', { bone: B.ear, ao: 0 }); }));
    eyes(k, M, { a: 0.43, el: 0.07, rx: 0.036, ry: 0.044, dome: 0.012 }); brush(k, M, 0.43, 0.29, 0.115, 0.04, 0.16, '#4f2c18', { surf: 'fur', t: 0.012 }); blush(k, M, 0.88, -0.14, 0.045, '#b0693c');
    const HB = M.vy(HY + 0.085); skin(k, M, RED, 'knit', { na: 28, nv: 3, v0: HB - 0.055, v1: HB + 0.055, h: 0.013, ...hd }); k.add(hoop(M, HB, 0.0085, { h: 0.012, n: 26, rad: 4 }), CREAM, 'knit', { ...hd, ao: 0 }); for (const s of [-1, 1]) k.add(hoop(M, HB + s * 0.054, 0.009, { h: 0.006, n: 26, rad: 5 }), '#c93418', 'knit', { ...hd, ao: 0 });
  },
  smith(k, C) {
    const plum = C || '#74395f', dk = '#43203a', b = 0.94, g = '#9d9790', g2 = '#c9c3b8', mask = '#362b30';
    legs(k, { pants: '#40383f', seam: null, stripes: [[-0.09, 0.09, dk]], flare: 0.03, r: 0.08, hem: '#2c262b', shoeOpt: { col: '#241a1c', sole: '#7a4a2a', trim: '#5b4a48', dress: true } });
    arms(k, { sleeve: plum, surf: 'velvet', glove: '#fffaf0', gloveSurf: 'fabric', darts: '#cfc3b2', gloveCuff: '#fffaf0', r: 0.07, bulk: b, cuff: null });
    k.both((q, s) => { for (let i = 0; i < 2; i++) q.add(sphere(0.009, 6, 5), GOLD, 'gold', { x: 0.235 * b * s + s * 0.072, y: 0.65 + i * 0.03, z: 0.02, bone: s > 0 ? B.foreL : B.foreR, ao: 0 }); });
    // 燕尾服：酒红丝绒、缎面翻领、奶油马甲、怀表链
    const S = torsoSurf({ w: 0.42, bulk: b, belly: 0.02 });
    skin(k, S, plum, 'velvet', { na: 24, nv: 10, ...T,  });
    k.add(decal(S, 0, S.vy(0.79), [[0, 0.13], [0.05, 0.2], [0.075, 0.23], [0.082, 0.1], [0.05, -0.02], [0.085, -0.17], [0.09, -0.195], [0, -0.175], [-0.09, -0.195], [-0.085, -0.17], [-0.05, -0.02], [-0.082, 0.1], [-0.075, 0.23], [-0.05, 0.2]].map(([x, y]) => [x * 1.05, y]), { t: 0.004, rings: [0.35, 0.7, 0.97] }), '#e8b04a', 'satin', T0);
    k.add(decal(S, 0, S.vy(0.955), [[0, -0.125], [0.04, -0.03], [0.074, 0.07], [0.03, 0.08], [-0.03, 0.08], [-0.074, 0.07], [-0.04, -0.03]], { t: 0.004, h: 0.003, rings: [0.5, 0.97] }), CREAM, 'fabric', T0);
    k.both((q, s) => { q.add(decal(S, 0.52 * s, S.vy(0.92), [[-0.045 * s, 0.1], [0.03 * s, 0.092], [0.058 * s, 0.03], [0.026 * s, 0.012], [0.04 * s, -0.012], [0.0, -0.11], [-0.03 * s, -0.17], [-0.036 * s, -0.05]], { t: 0.013, rings: [0.92] }), dk, 'gloss', T0); // 翻领
      skin(q, new Loft([[0.3, 0.2, 0.225], [0.42, 0.2, 0.205], [0.54, 0.205, 0.182], [0.63, 0.2, 0.165]]), plum, 'velvet', { na: 8, nv: 4, a0: s > 0 ? PI - 0.92 : -PI + 0.05, a1: s > 0 ? PI - 0.05 : -PI + 0.92, bone: B.hips, ao: 0.5 }); });
    for (let i = 0; i < 3; i++) k.add(decal(S, 0, S.vy(0.66 + i * 0.075), ellipse(0.0125, 0.0125, 10), { t: 0.007 }), GOLD, 'gold', T0);
    k.add(tube([[0.0, 0.735, 0.196], [0.05, 0.705, 0.2], [0.1, 0.715, 0.182]], 0.005, 8, 5), GOLD, 'gold', T0); k.add(decal(S, 0.55, S.vy(0.86), [[-0.03, -0.012], [0.03, -0.012], [0.026, 0.012], [0.016, 0.034], [0, 0.016], [-0.014, 0.04], [-0.026, 0.012]], { t: 0.01, h: 0.012 }), RED, 'fabric', T0); // 表链、口袋巾
    // 领结
    k.both((q, s) => q.add(deform(soft(0.082, 0.07, 0.036, 0.015, 2), (v) => { v.y *= 0.55 + Math.max(0, v.x * s + 0.041) * 8; }), RED, 'satin', { x: 0.048 * s, y: 1.05, z: 0.176, ry: 0.25 * s, bone: B.chest })); k.add(sphere(0.022, 9, 7), '#c7341a', 'satin', { y: 1.05, z: 0.188, bone: B.chest }); collar(k, CREAM, { r: 0.105, t: 0.032, y: 1.062, surf: 'fabric' });
    // 听诊器：开锁的家伙
    k.add(tube([[0.12, 1.07, -0.03], [0.145, 1.0, 0.13], [0.09, 0.86, 0.205], [0.03, 0.79, 0.215], [-0.05, 0.82, 0.21], [-0.13, 0.98, 0.15], [-0.12, 1.07, -0.03]], 0.0105, 26, 6), '#2f3c40', 'rubber', T0); k.add(cyl(0.012, 0.012, 0.05, 8, 0.003), '#dfe6e8', 'chrome', { x: 0.025, y: 0.775, z: 0.216, ...T0 });
    k.at({ x: 0.025, y: 0.735, z: 0.216, rx: H - 0.08 }, () => { k.add(cyl(0.044, 0.044, 0.022, 20, 0.006), '#dfe6e8', 'chrome', T0); k.add(cyl(0.032, 0.032, 0.006, 18, 0.002), '#3b4a4c', 'gloss', { y: 0.012, ...T0 }); });
    // 浣熊脸：眼罩斑、白眉、尖吻
    const M = new Ball(0.302, 0.285, 0.278, { y: HY, e: 2.1, mod: (p) => { const t = clamp(-p.y / 0.285, 0, 1); p.x *= 1 + bump(p.y, -0.07, 0.11) * 0.09 - t * t * 0.14; } });
    const cg = new THREE.Color(g), cg2 = new THREE.Color(g2), ct = new THREE.Color(); skin(k, M, (x, y, z) => ct.copy(cg).lerp(cg2, smooth(clamp((HY - 0.02 - y) / 0.14, 0, 1)) * smooth(clamp((z + 0.02) / 0.16, 0, 1))), 'fur', { na: 24, nv: 14, ...hd }); // 下半张脸渐浅
    k.both((q, s) => { q.add(decal(M, 0.52 * s, Ball.el(0.03), s > 0 ? almond(0.135, 0.092, 0.12, 0.72, 20) : almond(0.135, 0.092, 0.72, 0.12, 20), { t: 0.006, rot: -0.28 * s }), mask, 'fur', { ...hd, ao: 0 }); q.add(decal(M, 0.52 * s, Ball.el(0.4), almond(0.095, 0.032, 0.5, 0.8, 14), { t: 0.012, rot: -0.22 * s, dome: 0.004 }), '#fff6e4', 'fur', { ...hd, ao: 0 }); });
    tail(k, [[0, 0.56, -0.1], [0.08, 0.44, -0.27], [0.2, 0.42, -0.4], [0.31, 0.53, -0.47], [0.33, 0.7, -0.45], [0.28, 0.86, -0.4]], 0.056, g, [[0.22, 0.34, mask], [0.46, 0.58, mask], [0.7, 0.82, mask], [0.92, 1, mask]]); // 环纹大尾巴
    const Mz = new Ball(0.094, 0.068, 0.108, { y: HY - 0.105, z: 0.268, e: 2.1, mod: (p) => { if (p.z > 0) p.x *= 1 - p.z * 3; } }); skin(k, Mz, '#fff6e4', 'fur', { na: 18, nv: 11, ...hd }); noseTip(k, { y: HY - 0.082, z: 0.368, w: 0.033, h: 0.026, d: 0.024 }); mouth(k, Mz, [[0, -0.1], [0.3, -0.5], [0.8, -0.3]]); mouth(k, Mz, [[0, -0.1], [-0.3, -0.5], [-0.8, -0.3]]);
    k.both((q, s) => q.at({ x: 0.222 * s, y: HY + 0.16, rz: -0.75 * s }, () => { const E = new Ball(0.078, 0.078, 0.042); skin(q, E, g, 'fur', { na: 14, nv: 9, bone: B.ear }); q.add(decal(E, 0, 0.55, ellipse(0.046, 0.044, 12), { t: 0.003 }), mask, 'velvet', { bone: B.ear, ao: 0 }); }));
    eyes(k, M, { a: 0.42, el: 0.03, rx: 0.05, ry: 0.054, white: '#fffaf0', iris: '#5a8f6a', look: 0.08, dome: 0.014 });
    // 单片眼镜
    k.at({ x: -0.113, y: HY + 0.008, z: 0.288, ry: -0.4 }, () => fine(() => k.add(torus(0.07, 0.0105, 7, 26), GOLD, 'gold', { ...hd, ao: 0 }))); k.add(tube([[-0.18, HY - 0.01, 0.262], [-0.225, HY - 0.1, 0.21], [-0.19, 1.13, 0.17], [-0.14, 1.0, 0.17]], 0.0045, 16, 5), GOLD, 'gold', { ...hd, ao: 0 });
    // 礼帽：帽檐翻边、缎带、插一张黑桃牌
    k.at({ y: HY + 0.215, rz: -0.13, rx: -0.09, x: 0.02 }, () => {
      const br = new Loft([[-0.012, 0.18, 0.18], [-0.012, 0.29, 0.285], [0.004, 0.318, 0.305], [0.03, 0.322, 0.306], [0.04, 0.312, 0.297], [0.02, 0.28, 0.27], [0.012, 0.2, 0.2]]), hat = '#33262d'; skin(k, br, hat, 'velvet', { na: 26, nv: 8, ...hd }); k.add(torus(0.316, 0.0075, 5, 30), dk, 'gloss', { y: 0.036, rx: H, sy: 0.96, ...hd, ao: 0 });
      const top = new Loft([[0, 0.196], [0.02, 0.19], [0.12, 0.186], [0.26, 0.208], [0.302, 0.216], [0.316, 0.205], [0.318, 0.12], [0.316, 0.0005]]); skin(k, top, hat, 'velvet', { na: 24, nv: 9, ...hd, zones: [{ v: [top.vy(0.018), top.vy(0.092)], c: RED, s: 'satin' }] }); k.add(soft(0.05, 0.085, 0.03, 0.012, 2), '#c7341a', 'satin', { x: 0.17, y: 0.055, z: 0.09, ry: 1.05, ...hd });
      k.at({ x: -0.12, y: 0.115, z: 0.158, ry: -0.65, rz: 0.22 }, () => { k.add(box(0.075, 0.11, 0.005, 0.002), '#fffaf0', 'satin', { ...hd, ao: 0 }); k.add(extrude([[0, 0.026], [0.019, 0], [0.012, -0.013], [0.004, -0.01], [0.008, -0.024], [-0.008, -0.024], [-0.004, -0.01], [-0.012, -0.013], [-0.019, 0]], 0.004, 0.001), INK, 'satin', { y: 0.012, z: 0.003, ...hd, ao: 0 }); });
    });
  },
  ...COPS, ...CREW,
};
/** 尾巴：越往上越蓬，尖端收圆；bands 按长度分色 [[起, 止, 颜色]…] */
function tail(k, pts, r, col, bands, surf = 'fur') {
  const m = arcN(r * 1.6, 10, 5), n = detail.e > 0.003 ? (detail.lite > 1 ? 9 : 12) : 18, c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), F = c.computeFrenetFrames(n), W = (t) => r * (0.62 + 0.62 * Math.sin(Math.min(1, t * 1.15) * 1.9)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.82) / 0.18) ** 2));
  const cuts = bands.flatMap(([a, b]) => [a, b]).filter((t) => t < 1), at = [...Array(n + 1).keys()].map((i) => i / n).map((t) => cuts.find((q) => Math.abs(q - t) < 0.5 / n) ?? t), P = at.map((t) => c.getPointAt(t));
  for (let i = 0; i < n; i++) { // 逐段成环，颜色分界干净
    const pos = [], nor = [], tri = []; for (const j of [i, i + 1]) for (let q = 0; q < m; q++) { const w = (q / m) * PI * 2, cs = Math.cos(w), sn = Math.sin(w), N = F.normals[j], S = F.binormals[j], x = N.x * cs + S.x * sn, y = N.y * cs + S.y * sn, z = N.z * cs + S.z * sn, R = W(at[j]), e = Math.max(0, at[j] - 0.86) * 5, T = F.tangents[j]; pos.push(P[j].x + x * R, P[j].y + y * R, P[j].z + z * R); nor.push(x + T.x * e, y + T.y * e, z + T.z * e); }
    for (let q = 0; q < m; q++) { const b = (q + 1) % m; tri.push([q, m + q, m + b], [q, m + b, b]); }
    const mid = (at[i] + at[i + 1]) / 2, z = bands.find((b) => mid > b[0] && mid < b[1]); k.add(fromTris(pos, nor, tri), z ? z[2] : col, surf, { bone: B.tail, ao: 0.4 });
  }
}
/** 数字 7：两笔贴在曲面上 */
function seven(k, S, a, v, h, col, up) { const w = h * 0.62, t = h * 0.2; k.add(decal(S, a, v, [[-w / 2, 0], [w / 2, 0], [w / 2, -t], [-w / 2, -t]], { oy: h / 2, t: 0.004, h: up, rings: [0.95] }), col, 'fabric', T0); k.add(decal(S, a, v, [[w * 0.18, h * 0.4], [w * 0.5, h * 0.4], [0.0, -h * 0.5], [-w * 0.34, -h * 0.5]], { t: 0.004, h: up + 0.0006, rings: [0.95] }), col, 'fabric', T0); }
/** 长耳朵：沿路径放样的扁管 + 内耳面 */
function tubeEar(pts, w) {
  const n = detail.e ? (detail.lite > 1 ? 7 : 9) : 14, m = arcN(w * 1.3, 10, 5), W = m + 1, g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, 1, m), P = g.attributes.position, N = g.attributes.normal, c = [];
  const prof = (t) => w * Math.sqrt(Math.max(0.0001, 1 - Math.max(0, (t - 0.6) / 0.4) ** 2.4)) * (0.62 + 0.38 * Math.sin(Math.min(1, t / 0.55) * H));
  for (let i = 0; i <= n; i++) { let x = 0, y = 0, z = 0; for (let j = 0; j < m; j++) { const k = i * W + j; x += P.getX(k); y += P.getY(k); z += P.getZ(k); } c.push([x / m, y / m, z / m]); }
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const k = i * W + j, r = prof(i / n); P.setXYZ(k, c[i][0] + (P.getX(k) - c[i][0]) * r, c[i][1] + (P.getY(k) - c[i][1]) * r, c[i][2] + (P.getZ(k) - c[i][2]) * r * 0.42); N.setXYZ(k, N.getX(k) * 0.6, N.getY(k) * 0.6, N.getZ(k) * 1.4); }
  const inner = g.clone(), Q = inner.attributes.position, mid = n >> 1; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const k = i * W + j, f = 0.62 * Math.sqrt(Math.max(0, 1 - Math.abs((i / n - 0.45) / 0.4) ** 3)), ii = f > 0 ? i : mid; Q.setXYZ(k, c[ii][0] + (P.getX(k) - c[i][0]) * f, c[ii][1] + (P.getY(k) - c[i][1]) * f, c[ii][2] + (P.getZ(k) - c[i][2]) * f + (f > 0 ? 0.0135 : -0.01)); }
  return [g, inner];
}

/** 车库里黑客和车神是用路人 + 专属颜色摆出来的，认颜色换成他们自己的造型 */
const CAST = { '#5fae6b': 'hacker', '#c98b4a': 'driver' };
const built = new Map(), KEEP = 24;
const LOD = [{ e: 0.01, k: 0.46, lite: 2 }, { e: 0.0058, k: 0.6, lite: 1 }, { e: 0.0025, k: 1, lite: 0 }], SHADE = { e: 0.016, k: 0.34, lite: 3 };
/** 保安只有肤色、发色两处随机：按长相而不是按种子缓存 */
const looks = (seed) => { const r = makeRng(seed * 7919 + 13), n = [0, 1, 2]; return r.pick(n) + '' + r.pick(n); };
/** 同款角色只建一次模，再来就复制一份顶点数据（几十毫秒 → 不到一毫秒） */
export function buildCharacter(kind, color, seed = 0) {
  if (kind === 'civ') kind = CAST[color] || kind; const lod = toyTier.lod, key = MAKE[kind] ? kind : 'civ', id = [lod, key, color || '', key === 'civ' ? seed : key === 'guard' ? looks(seed) : 0].join('|'); let g = built.get(id);
  if (!g) {
    const k = new Kit({ ao: 0.22 }), run = (d) => { Object.assign(detail, d); try { MAKE[key](k, color, makeRng(seed * 7919 + 13)); } finally { Object.assign(detail, { e: 0, k: 1, lite: 0 }); } }; k.si = []; k.sw = [];
    const q = lod === 1 ? 2 : lod > 0.6 ? 1 : 0; run(LOD[q]); const n = k.idx.length; if (q) run(SHADE); g = k.geometry(); if (q) { g.setDrawRange(0, n); g.userData.shade = [n, k.idx.length - n]; } // 低档没有投影，省下替身
    built.set(id, g); if (built.size > KEEP) built.delete(built.keys().next().value); }
  return g.clone();
}
