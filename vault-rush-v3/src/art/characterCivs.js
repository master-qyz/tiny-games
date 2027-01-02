// 银行里的平民：柜员、大堂经理、老太太、看报的先生、快递员、贵妇、游客。都用 characterKit 的零件拼，每人只靠两三个大特征认出来。
// 只在破门演出和之后蹲着发抖时出场，不参与玩法；姿势在 CIV_POSE，由 heist/people.js 播放。
import { surfaces } from './characterSurface.js';
import { neighbour, wearNeighbour, dressedSurface } from './neighbours.js';
import { geoOf, into } from './gpt/index.js';
import { PlaneGeometry } from 'three';
import { box, cyl, sphere, capsule, torus, tube, soft, deform, extrude, starPts } from './kit.js';
import { Loft, Ball, skin, decal, ellipse, almond, pad, pipe, hoop, stitch, path } from './sculpt.js';
import { B, HY, INK, CREAM, RED, GOLD, TEAL, PI, H, wTorso, legs, arms, torsoSurf, collar, eyes, brush, mouth, humanHead } from './characterKit.js';

const hd = { bone: B.head }, h0 = { bone: B.head, ao: 0 }, T = { bone: wTorso }, T0 = { bone: wTorso, ao: 0 };
const SKIN = ['#f6caa4', '#e3a676', '#b87a50', '#f0bd94'], HAIR = ['#2f1f1a', '#5a3220', '#a8632c', '#c98a3a'];

// 街上同一位柜员、经理到了银行，衣服取银行的颜色。种子挑肤色、发色的顺序和原来一样。
export function dressCivilian(k, name, lod, color, rng) {
  if (name === 'granny') { wearNeighbour(k, name, lod === 3 ? 2 : lod ? 0 : 1, null, null, { skin: rng.pick(['#f6caa4', '#f0bd94', '#e8b48a']), color }); return; }
  const skin = rng.pick(name === 'tourist' ? ['#f6b48a', '#e3a676', '#b87a50'] : SKIN), hair = rng.pick(({ clerk: HAIR.slice(0, 2), lady: ['#5a2418', '#c98a3a', '#2f1f1a'], reader: ['#5a3220', '#8a8580', '#a8632c'] })[name] || HAIR);
  wearNeighbour(k, name, lod === 3 ? 2 : lod ? 0 : 1, null, null, { skin, hair, color });
}

// ---------------------------------------------------------------- 零件
/** 脸：大眼睛 + 一直微微张着的小嘴，远看就是一副受惊的样子 */
function face(k, col, { brow = INK, lash = null, open = true, jaw = 0.12, rosy = null } = {}) {
  const M = humanHead(k, col, { jaw, rosy }); eyes(k, M, { a: 0.34, el: 0.04, rx: 0.046, ry: 0.058, white: '#fffdf6', iris: '#4a2f22', dome: 0.012, pupil: 0.7, lid: lash });
  brush(k, M, 0.36, 0.33, 0.1, 0.026, -0.16, brow, { surf: 'fur', t: 0.009 }); // 眉毛内侧挑高：八字眉
  if (open) { k.add(decal(M, 0, Ball.el(-0.46), ellipse(0.032, 0.026, 12), { t: 0.003 }), '#6a2418', 'satin', h0); k.add(decal(M, 0, Ball.el(-0.5), ellipse(0.018, 0.009, 8), { t: 0.003, h: 0.002 }), '#e8705a', 'satin', h0); } else mouth(k, M, [[-0.14, -0.44], [0, -0.47], [0.14, -0.44]], '#7a3324', 0.0065, 0.002);
  return M;
}
/** 贴头皮的短发：len 盖到多低，side 鬓角 */
const hairCap = (k, M, col, len = 0.32, front = 0.71) => skin(k, M, col, 'fur', { na: 26, nv: 14, v0: len, v1: 1, h: 0.026, ...hd, zones: [{ a: [-0.95, 0.95], v: [0, front], c: null }, { a: [0.95, 1.35], v: [0, 0.4], c: null, both: true }] });
/** 圆框眼镜 */
function specs(k, rim, { r = 0.082, tint = null } = {}) {
  k.both((q, s) => q.at({ x: 0.108 * s, y: HY + 0.012, z: 0.3, ry: 0.36 * s }, () => { if (tint) q.add(cyl(r, r, 0.01, 18, 0.003), tint, 'glassy', { rx: H, ...hd }); q.add(torus(r, 0.0095, 6, 24), rim, 'satin', h0); q.add(box(0.012, 0.012, 0.2, 0.003), rim, 'satin', { x: r * s, z: -0.1, ry: 0.25 * s, ...h0 }); }));
  k.add(tube([[-0.03, HY + 0.02, 0.322], [0, HY + 0.032, 0.328], [0.03, HY + 0.02, 0.322]], 0.0085, 6, 5), rim, 'satin', h0);
}
/** 衬衫 + 马甲：前襟 V 形露出衬衫，两颗铜扣，口袋巾 */
function vest(k, S, col, shirt, { tie = null, bow = null, btn = GOLD, edge = null, badge = null } = {}) {
  skin(k, S, shirt, 'fabric', { na: 26, nv: 13, ...T }); const v0 = S.vy(0.58), vN = S.vy(0.8), v1 = S.vy(1.0);
  skin(k, S, col, 'cloth', { na: 28, nv: 10, v0, v1, h: 0.012, ...T, zones: [{ a: [-0.13, 0.13], v: [vN, 1], c: null }, { a: [0.13, 0.27], v: [S.vy(0.86), 1], c: null, both: true }, { a: [0.27, 0.4], v: [S.vy(0.94), 1], c: null, both: true }, ...(edge ? [{ v: [0, S.vy(0.6)], c: edge }] : [])] });
  k.both((q, s) => q.add(pipe(S, [[0.02 * s, S.vy(0.79)], [0.2 * s, S.vy(0.87)], [0.36 * s, S.vy(0.95)], [0.46 * s, S.vy(1.01)]], 0.008, { h: 0.012, seg: 10 }), edge || col, 'cloth', T0));
  for (const y of [0.65, 0.73]) k.add(decal(S, 0, S.vy(y), ellipse(0.017, 0.017, 10), { t: 0.008, h: 0.012, dome: 0.004 }), btn, 'gold', T0);
  if (badge) { k.add(decal(S, 0.52, S.vy(0.89), pad(0.1, 0.045, 0.012), { t: 0.01, h: 0.012 }), badge, 'satin', T0); k.add(decal(S, 0.52, S.vy(0.89), pad(0.066, 0.012, 0.004), { t: 0.003, h: 0.022 }), INK, 'matte', T0); }
  collar(k, shirt, { r: 0.112, t: 0.036, y: 1.056 });
  if (tie) { k.add(decal(S, 0, S.vy(0.985), pad(0.055, 0.05, 0.014), { t: 0.02, h: 0.008 }), tie, 'cloth', T0); k.add(decal(S, 0, S.vy(0.885), [[-0.022, 0.075], [0.022, 0.075], [0.038, -0.045], [0, -0.085], [-0.038, -0.045]], { t: 0.014, h: 0.004 }), tie, 'cloth', T0); }
  if (bow) { k.both((q, s) => q.add(deform(soft(0.09, 0.075, 0.035, 0.016, 2), (p) => { p.y *= 0.55 + Math.abs(p.x * s + 0.045) * 6; }), bow, 'velvet', { x: 0.052 * s, y: 1.012, z: 0.152, rx: -0.2, ...T0 })); k.add(sphere(0.022, 10, 8), bow, 'velvet', { y: 1.012, z: 0.165, ...T0 }); }
}
/** 裙子 / 大衣下摆：从腰上罩下来的钟形，随胯骨动 */
const skirt = (k, col, surf, { y0 = 0.2, r = 0.25, hem = null, folds = 0.05, waist = 0.2 } = {}) => { const L = new Loft([[y0, r * 0.93, r * 0.86], [y0 + 0.012, r, r * 0.93], [y0 + 0.12, r * 0.97, r * 0.9], [0.45, r * 0.86, r * 0.76], [0.56, waist, waist * 0.8], [0.64, waist * 0.95, waist * 0.76]], (a, v) => 1 + folds * (1 - v) * Math.sin(a * 9)); skin(k, L, col, surf, { na: 40, nv: 7, bone: B.hips, zones: hem ? [{ v: [0, L.vy(y0 + 0.05)], c: hem }] : [] }); return L; };
/** 帽子：帽顶 + 帽檐 + 帽带。tilt 往后仰 */
function hat(k, col, band, { surf = 'cloth', brim = 0.44, top = 0.23, dent = true, y = 0.15, tilt = -0.1, curl = 0.03 } = {}) {
  k.at({ y: HY + y, rx: tilt }, () => {
    const C = new Loft([[0, 0.292, 0.3, 0, 0, 2.1], [0.02, 0.296, 0.304, 0, 0, 2.1], [top * 0.6, 0.272, 0.28, 0, 0, 2.2], [top * 0.94, 0.236, 0.244, 0, 0, 2.3], [top, 0.18, 0.19, 0, 0, 2.2], [top + 0.004, 0.0005, 0.0005]]); skin(k, C, col, surf, { na: 24, nv: 7, ...hd, zones: [{ v: [0, C.vy(0.062)], c: band }] });
    if (dent) k.add(deform(capsule(0.035, 0.26, 3, 8, 2), (p) => { p.x *= 0.7; }), col, surf, { y: top + 0.002, rx: H, k: 0.7, ...h0 });
    const R = new Loft([[-0.012, 0.28, 0.29], [-0.01 + curl, brim, brim * 0.97], [0.006 + curl, brim, brim * 0.97], [0.012, 0.28, 0.29]]); skin(k, R, col, surf, { na: 30, nv: 5, ...hd });
  });
}
const shoesD = (col) => ({ shoeOpt: { col, sole: INK, trim: INK, dress: true } });

// ---------------------------------------------------------------- 各位
export const CIVS = {
  /** 柜员：绿色遮光帽檐、马甲、袖箍、圆眼镜 */
  teller(k, C, rng) {
    const sk = rng.pick(SKIN), hr = rng.pick(HAIR), col = C || TEAL, bun = rng.chance(0.5); legs(k, { pants: '#3a3340', surf: 'cloth', flare: 0.3, ...shoesD('#5a3020') });
    arms(k, { sleeve: '#fff6e2', surf: 'fabric', glove: sk, gloveSurf: 'vinyl', cuff: CREAM, stripes: null }); k.both((q, s) => q.add(torus(0.087, 0.012, 6, 16), RED, 'fabric', { x: 0.235 * s, y: 0.9, rx: H, bone: s > 0 ? B.armL : B.armR, ao: 0 })); // 袖箍
    vest(k, torsoSurf({ belly: 0.035 }), col, '#fff6e2', { bow: RED, edge: '#123f3d', badge: GOLD }); const M = face(k, sk, { brow: hr }); hairCap(k, M, hr); if (bun) { k.add(sphere(0.13, 14, 10), hr, 'fur', { y: HY + 0.3, z: -0.17, ...hd }); k.add(torus(0.08, 0.02, 6, 14), GOLD, 'satin', { y: HY + 0.235, z: -0.13, rx: H - 0.6, ...hd }); }
    specs(k, '#c7672a'); // 遮光帽檐：一圈头箍 + 半透明绿檐
    const V = new Ball(0.316, 0.31, 0.312, { y: HY + 0.035 }), a = Ball.el(0.5); k.add(hoop(V, a, 0.024, { n: 26, rad: 6 }), '#2f7a4d', 'cloth', hd); k.add(deform(cyl(0.34, 0.34, 0.016, 26, 0.004), (p) => { const f = Math.max(0, p.z); p.y -= p.x * p.x * 0.8 + f * 0.12; if (p.z < 0) p.z *= 0.1; }), '#4fbf72', 'glassy', { y: HY + 0.185, z: 0.2, ...h0 });
  },
  /** 大堂经理：深色西装、红领带、三七分油头、胸牌 */
  clerk(k, C, rng) {
    const sk = rng.pick(SKIN), hr = rng.pick(HAIR.slice(0, 2)), suit = C || '#34425c', S = torsoSurf({ belly: 0.05, w: 0.46 }); legs(k, { pants: suit, surf: 'cloth', flare: 0.34, ...shoesD(INK) }); arms(k, { sleeve: suit, surf: 'cloth', glove: sk, gloveSurf: 'vinyl', r: 0.08 });
    skin(k, S, '#fff6e2', 'fabric', { na: 26, nv: 12, ...T }); skin(k, S, suit, 'cloth', { na: 30, nv: 11, v0: 0, v1: S.vy(1.035), h: 0.014, ...T, zones: [{ a: [-0.12, 0.12], v: [S.vy(0.76), 1], c: null }, { a: [0.12, 0.26], v: [S.vy(0.84), 1], c: null, both: true }, { a: [0.26, 0.38], v: [S.vy(0.93), 1], c: null, both: true }] });
    k.both((q, s) => q.add(decal(S, 0.36 * s, S.vy(0.9), [[-0.05 * s, 0.085], [0.045 * s, 0.1], [0.055 * s, 0.03], [0.024 * s, 0.02], [-0.045 * s, -0.12], [-0.06 * s, -0.09]], { t: 0.012, h: 0.014 }), '#48587a', 'cloth', T0)); collar(k, '#fff6e2', { r: 0.112, t: 0.034, y: 1.056 });
    k.add(decal(S, 0, S.vy(0.985), pad(0.055, 0.05, 0.014), { t: 0.02, h: 0.006 }), RED, 'cloth', T0); k.add(decal(S, 0, S.vy(0.87), [[-0.022, 0.09], [0.022, 0.09], [0.038, -0.045], [0, -0.09], [-0.038, -0.045]], { t: 0.012, h: 0.006 }), RED, 'cloth', T0); k.add(decal(S, 0, S.vy(0.68), ellipse(0.018, 0.018, 10), { t: 0.01, h: 0.014 }), GOLD, 'gold', T0); k.add(decal(S, 0.62, S.vy(0.885), pad(0.1, 0.045, 0.01), { t: 0.01, h: 0.014 }), GOLD, 'gold', T0);
    const M = face(k, sk, { brow: hr }); hairCap(k, M, hr, 0.36, 0.7); k.add(deform(capsule(0.085, 0.26, 4, 12, 4), (p) => { p.y += p.x * 0; p.z -= p.y * p.y * 0.9; }), hr, 'polished', { x: -0.05, y: HY + 0.225, z: 0.15, rz: H - 0.22, sz: 0.85, ...hd }); // 油头
    k.both((q, s) => q.add(decal(M, 0.13 * s, Ball.el(-0.3), almond(0.055, 0.02, 0.3, 0.9), { t: 0.016, rot: -0.2 * s, dome: 0.006 }), hr, 'fur', h0));
  },
  /** 老太太：灰紫色盘发、披肩、长裙、珍珠项链 */
  granny(k, C, rng) {
    const sk = rng.pick(['#f6caa4', '#f0bd94', '#e8b48a']), dress = C || '#8a5a86', S = torsoSurf({ belly: 0.05, w: 0.43 }), hr = '#d8d0dc'; legs(k, { pants: '#e8c8a8', surf: 'fabric', flare: 0.1, r: 0.07, ...shoesD('#6a2f3a') });
    skirt(k, dress, 'cloth', { y0: 0.19, r: 0.265, hem: '#f4e2c4' }); skin(k, S, dress, 'cloth', { na: 26, nv: 12, ...T }); arms(k, { sleeve: dress, surf: 'cloth', glove: sk, gloveSurf: 'vinyl', cuff: '#f4e2c4' });
    const W = new Loft([[0.79, 0.3, 0.225, 0, 0.005, 2.3], [0.8, 0.312, 0.232, 0, 0.005, 2.3], [0.9, 0.3, 0.215, 0, 0, 2.3], [1.0, 0.225, 0.168, 0, 0, 2.1], [1.06, 0.135, 0.12]], (a) => 1 + 0.02 * Math.sin(a * 14)); skin(k, W, '#e0774a', 'knit', { na: 40, nv: 6, ...T, zones: [{ v: [0, W.vy(0.83)], c: '#f7e2b8' }, { v: [W.vy(0.88), W.vy(0.905)], c: '#f7e2b8' }] }); // 针织披肩
    k.add(sphere(0.03, 10, 8), GOLD, 'gold', { y: 0.955, z: 0.21, ...T0 }); for (let i = 0; i < 9; i++) { const a = -1.1 + i * 0.275; k.add(sphere(0.0175, 8, 6), '#fffaf0', 'gloss', { x: Math.sin(a) * 0.13, y: 1.055 - Math.cos(a) * 0.022, z: Math.cos(a) * 0.135, ...T0 }); }
    const M = face(k, sk, { brow: '#b8adc0', rosy: '#f08a78' }); hairCap(k, M, hr, 0.34, 0.7); for (let i = 0; i < 7; i++) { const a = -1.05 + i * 0.35; k.add(sphere(0.082, 12, 9), hr, 'fur', { x: Math.sin(a) * 0.25, y: HY + 0.21 - Math.abs(a) * 0.05, z: Math.cos(a) * 0.2, ...hd }); } k.add(sphere(0.155, 16, 12), hr, 'fur', { y: HY + 0.33, z: -0.09, sy: 0.85, ...hd }); k.add(tube([[-0.2, HY + 0.36, -0.02], [0.2, HY + 0.4, -0.1]], 0.009, 2, 5), RED, 'satin', h0); k.add(sphere(0.026, 8, 6), RED, 'gloss', { x: -0.21, y: HY + 0.36, z: -0.02, ...h0 });
    specs(k, GOLD, { r: 0.074 });
  },
  /** 看报的先生：礼帽、风衣、大胡子 */
  reader(k, C, rng) {
    const sk = rng.pick(SKIN), hr = rng.pick(['#5a3220', '#8a8580', '#a8632c']), coat = C || '#c89a5c', dk = '#8a6234', S = torsoSurf({ belly: 0.07, w: 0.48 }); legs(k, { pants: '#4f4238', surf: 'cloth', flare: 0.4, ...shoesD('#3a231a') });
    skirt(k, coat, 'cloth', { y0: 0.36, r: 0.255, folds: 0.02, waist: 0.225, hem: dk }); skin(k, S, coat, 'cloth', { na: 28, nv: 13, ...T, zones: [{ a: [-0.13, 0.13], v: [S.vy(0.88), 1], c: '#fff6e2', s: 'fabric' }] }); arms(k, { sleeve: coat, surf: 'cloth', glove: sk, gloveSurf: 'vinyl', r: 0.083, cuff: dk });
    k.both((q, s) => { q.add(decal(S, 0.32 * s, S.vy(0.95), [[-0.045 * s, 0.07], [0.06 * s, 0.075], [0.075 * s, -0.01], [0.02 * s, -0.09], [-0.05 * s, -0.05]], { t: 0.018, h: 0.004 }), coat, 'cloth', { ...T0, k: 0.88 }); for (const y of [0.74, 0.82]) q.add(decal(S, 0.3 * s, S.vy(y), ellipse(0.02, 0.02, 10), { t: 0.012 }), dk, 'gloss', T0); });
    const W = S.vy(0.665); skin(k, S, dk, 'cloth', { na: 26, nv: 1, v0: W - 0.05, v1: W + 0.05, h: 0.014, ...T }); k.add(decal(S, 0, W, pad(0.085, 0.065, 0.012), { t: 0.012, h: 0.014 }), GOLD, 'gold', T0); collar(k, coat, { r: 0.14, t: 0.045, y: 1.045 }); k.add(decal(S, 0, S.vy(0.985), pad(0.06, 0.05, 0.014), { t: 0.02 }), TEAL, 'cloth', T0);
    const M = face(k, sk, { brow: hr, open: false }); hairCap(k, M, hr, 0.36); hat(k, '#7a4f2c', RED); k.both((q, s) => q.add(deform(capsule(0.034, 0.09, 4, 10, 3), (p) => { p.x += p.y * p.y * 2.2 * -s; }), hr, 'fur', { x: 0.062 * s, y: HY - 0.105, z: 0.297, rz: s * 1.25, ...hd })); // 八字胡
  },
  /** 快递员：反光条短袖、鸭舌帽、身后一只大保温箱 */
  courier(k, C, rng) {
    const sk = rng.pick(SKIN), hr = rng.pick(HAIR), col = C || '#ffb52e', S = torsoSurf({ belly: 0.02 }); legs(k, { pants: '#3b4a58', shorts: '#3b4a58', skinCol: sk, flare: 0.12, shoeOpt: { col: '#fff3d8', sole: RED, trim: RED } });
    skin(k, S, col, 'fabric', { na: 24, nv: 12, ...T, zones: [{ v: [S.vy(0.77), S.vy(0.82)], c: '#fffaf0', s: 'satin' }, { v: [S.vy(0.82), S.vy(0.835)], c: TEAL }] }); collar(k, TEAL, { r: 0.11, t: 0.034, y: 1.058 });
    arms(k, { sleeve: sk, surf: 'vinyl', glove: sk, gloveSurf: 'vinyl', short: col, shape: [[0.6, 0.035], [0.602, 0.056], [0.66, 0.06], [0.72, 0.067], [0.78, 0.066], [0.84, 0.072], [0.87, 0.086], [0.94, 0.095, 0.098], [1.0, 0.09, 0.094], [1.045, 0.06, 0.066], [1.062, 0.022, 0.026], [1.064, 0.0005, 0.0005]] });
    const o = { bone: B.chest }; k.at({ y: 0.86, z: -0.33 }, () => { k.add(soft(0.44, 0.46, 0.3, 0.05, 2), TEAL, 'satin', o); k.add(box(0.46, 0.05, 0.32, 0.015), '#fff3d8', 'satin', { y: 0.12, ...o, ao: 0 }); k.add(extrude(starPts(0.09, 0.04), 0.02, 0.005), GOLD, 'satin', { z: -0.155, y: -0.05, ry: PI, ...o, ao: 0 }); }); k.both((q, s) => q.add(tube([[0.13 * s, 1.03, -0.17], [0.145 * s, 1.09, -0.03], [0.15 * s, 1.05, 0.1], [0.16 * s, 0.9, 0.18], [0.18 * s, 0.72, 0.14]], 0.024, 12, 5), '#134a47', 'cloth', T));
    const M = face(k, sk, { brow: hr }); hairCap(k, M, hr, 0.36); const Cp = new Ball(0.324, 0.3, 0.32, { y: HY + 0.035 }); skin(k, Cp, TEAL, 'cloth', { na: 26, nv: 9, v0: 0.6, v1: 1, ...hd, zones: [{ a: [-0.6, 0.6], v: [0.6, 0.88], c: '#fff3d8' }] }); k.add(deform(soft(0.34, 0.03, 0.26, 0.013, 3), (p) => { p.y -= p.x * p.x * 0.9; p.x *= 1 - Math.max(0, p.z) * 1.3; }), RED, 'cloth', { y: HY + 0.13, z: 0.38, rx: 0.1, ...hd }); k.add(decal(Cp, 0, 0.72, starPts(0.05, 0.024), { t: 0.006 }), RED, 'cloth', h0);
  },
  /** 贵妇：宽檐帽、毛领、长裙 */
  lady(k, C, rng) {
    const sk = rng.pick(SKIN), hr = rng.pick(['#5a2418', '#c98a3a', '#2f1f1a']), col = C || '#b8344a', S = torsoSurf({ belly: 0.02, w: 0.41 }); legs(k, { pants: '#4a2a34', surf: 'fabric', flare: 0.08, r: 0.068, ...shoesD('#7a1f2a') }); skirt(k, col, 'velvet', { y0: 0.21, r: 0.235, folds: 0.03, hem: '#7a1f2a' });
    skin(k, S, col, 'velvet', { na: 26, nv: 12, ...T }); arms(k, { sleeve: col, surf: 'velvet', glove: '#fff6e2', gloveSurf: 'cloth', cuff: '#fff6e2', r: 0.07 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; k.add(sphere(0.072, 10, 8), '#f7ead2', 'fur', { x: Math.sin(a) * 0.17, y: 1.02 - Math.cos(a) * 0.035, z: Math.cos(a) * 0.14, ...T }); }
    k.add(extrude(starPts(0.034, 0.018, 6), 0.02, 0.005), '#7fe0ea', 'glassy', { y: 0.95, z: 0.215, ...T0 }); const M = face(k, sk, { brow: hr, lash: INK }); k.add(decal(M, 0, Ball.el(-0.46), ellipse(0.04, 0.032, 12), { t: 0.002 }), '#d8263a', 'gloss', h0); k.add(decal(M, 0, Ball.el(-0.46), ellipse(0.02, 0.015, 10), { t: 0.004 }), '#5a1418', 'satin', h0); hairCap(k, M, hr, 0.3);
    k.both((q, s) => { q.add(capsule(0.075, 0.13, 4, 12, 3), hr, 'fur', { x: 0.24 * s, y: HY - 0.14, z: -0.04, ...hd }); q.add(sphere(0.024, 8, 6), '#fffaf0', 'gloss', { x: 0.302 * s, y: HY - 0.11, z: 0.04, ...h0 }); }); hat(k, '#3b2430', '#f2b13c', { brim: 0.52, top: 0.17, dent: false, tilt: -0.2, curl: -0.012 });
  },
  /** 游客：花衬衫、草帽、挂在胸前的相机 */
  tourist(k, C, rng) {
    const sk = rng.pick(['#f6b48a', '#e3a676', '#b87a50']), hr = rng.pick(HAIR), col = C || '#2f9fb0', S = torsoSurf({ belly: 0.09, w: 0.47 }); legs(k, { pants: '#e8d2a4', shorts: '#e8d2a4', skinCol: sk, flare: 0.14, shoeOpt: { col: '#8a5230', sole: '#3a2a20', trim: '#3a2a20' } });
    skin(k, S, col, 'fabric', { na: 24, nv: 12, ...T }); const fl = [[0.5, 0.92], [-0.6, 0.84], [0.62, 0.7], [-0.36, 0.67], [1.5, 0.8], [-1.6, 0.7], [2.6, 0.86], [-2.6, 0.72]]; fl.forEach(([a, y], i) => { k.add(decal(S, a, S.vy(y), starPts(0.062, 0.03), { t: 0.003, rings: [0.9], rot: i }), i & 1 ? '#ffd45e' : '#ff8a6a', 'fabric', T0); k.add(decal(S, a, S.vy(y), ellipse(0.016, 0.016, 8), { t: 0.005 }), '#fff6e2', 'fabric', T0); });
    collar(k, col, { r: 0.12, t: 0.038, y: 1.05 }); arms(k, { sleeve: sk, surf: 'vinyl', glove: sk, gloveSurf: 'vinyl', short: col, shape: [[0.6, 0.035], [0.602, 0.058], [0.66, 0.062], [0.72, 0.069], [0.78, 0.068], [0.84, 0.076], [0.87, 0.092], [0.94, 0.1, 0.103], [1.0, 0.094, 0.098], [1.045, 0.062, 0.068], [1.062, 0.022, 0.026], [1.064, 0.0005, 0.0005]] });
    k.both((q, s) => q.add(tube([[0.1 * s, 1.07, 0.04], [0.14 * s, 0.98, 0.16], [0.09 * s, 0.86, 0.225]], 0.011, 8, 4), INK, 'leather', T0)); k.at({ y: 0.83, z: 0.255, rx: 0.1 }, () => { k.add(box(0.19, 0.12, 0.07, 0.018), '#2a2628', 'satin', T0); k.add(box(0.194, 0.035, 0.074, 0.01), '#c8ccd0', 'metal', { y: 0.045, ...T0 }); k.add(cyl(0.045, 0.048, 0.06, 16, 0.008), '#1a1618', 'satin', { z: 0.055, rx: H, ...T0 }); k.add(cyl(0.033, 0.033, 0.01, 14, 0.002), '#5fb8d8', 'glassy', { z: 0.087, rx: H, ...T0 }); });
    const M = face(k, sk, { brow: hr, rosy: '#f08a68' }); hairCap(k, M, hr, 0.36); hat(k, '#e8c878', RED, { surf: 'knit', brim: 0.47, top: 0.2, dent: false });
  },
};

/** 平民专用姿势：格式同 characters.js 的 POSE，经 state.pose 传入 */
export const CIV_POSE = {
  hands:  { L: [2.85, 0.42, 0.35, 0], R: [2.85, 0.42, 0.35, 0], lean: -0.1, headX: -0.08 },               // 举手
  startle:{ L: [1.5, 1.15, 0.7, 0], R: [1.5, 1.15, 0.7, 0], lean: -0.26, headX: -0.12 },                  // 吓一跳：身体后仰、双臂张开
  flee:   { L: [2.5, 0.5, 0.6, 0.35], R: [2.5, 0.5, 0.6, 0.35], lean: 0.22, headX: -0.1 },               // 举着手跑
  cower:  { cower: true, L: [2.45, 0.3, 2.0, 0], R: [2.45, 0.3, 2.0, 0], lean: 0.52, headX: 0.24, crouch: 0.3 },       // 抱头蹲下
  peek:   { L: [1.75, 0.1, 1.95, 0], R: [1.75, 0.1, 1.95, 0], lean: 0.2, headX: -0.16, crouch: 0.23 },    // 捂着嘴探头看
  read:   { L: [1.02, 0.2, 0.95, 0], R: [1.02, 0.2, 0.95, 0], lean: 0, headX: 0.16 },                     // 看报
  bag:    { L: [0.42, 0.05, 1.05, 0.05], R: [0.42, 0.05, 1.05, 0.05], lean: 0.04 },                       // 双手拎包在身前
  wind:   { L: [2.95, 0.5, 0.25, 0], R: [2.95, 0.5, 0.25, 0], lean: -0.24, headX: -0.1 },                  // 抡起手
  slap:   { L: [1.35, 0.02, 0.02, 0], R: [1.35, 0.02, 0.02, 0], lean: 0.34, headX: -0.5 },                  // 拍下去
};

/** 手里的东西：演出里会脱手。newspaper 摊开的报纸（原点在中心，正面朝持有者） */
export function newspaper(k) {
  if (neighbour('reader')) {
    for (const s of [1, -1]) k.at({ x: .256 * s, ry: -.2 * s }, () => {
      k.add(box(.518, .46, .012, 0), '#f3ead6', surfaces.paper);
      for (const z of [1, -1]) for (const [x, y, w, h] of [[0, .17, .44, .044], [-.12 * s, .048, .17, .148], [.1 * s, .08, .21, .016], [.1 * s, .03, .21, .016], [0, -.08, .44, .02], [0, -.14, .44, .02]]) k.add(new PlaneGeometry(w, h), y > .14 ? '#574239' : '#978277', 'matte', { x, y, z: z * .008, ry: z > 0 ? 0 : PI });
    });
    return;
  }
  for (const s of [1, -1]) k.at({ x: 0.17 * s, ry: -0.24 * s }, () => { k.add(box(0.34, 0.46, 0.012, 0), '#f3ead6', 'matte', {}); for (const z of [1, -1]) { k.add(box(0.28, 0.045, 0.002, 0), '#3a3230', 'matte', { y: 0.175, z: 0.008 * z, ao: 0 }); k.add(box(0.13, 0.13, 0.002, 0), '#8a7f78', 'matte', { x: -0.07 * s, y: 0.065, z: 0.008 * z, ao: 0 }); for (let i = 0; i < 9; i++) k.add(box(i < 4 ? 0.12 : 0.27, 0.011, 0.002, 0), '#857a70', 'matte', { x: i < 4 ? 0.075 * s : 0, y: 0.115 - i * 0.036, z: 0.008 * z, ao: 0 }); } });
}
// 包仍是手里的独立物件，沿用原来的中心和扔包动画。
export function purse(k) {
  const geo = geoOf('folk_cast_lady', 'nloose', dressedSurface), b = geo.boundingBox, p = b.min.clone().lerp(b.max, .5);
  into(k, null, { geo, x: -p.x * 1.52, y: -p.y * 1.2, z: -p.z - .04, sx: 1.52, sy: 1.2 });
  k.both((q,s) => q.add(tube([[s*.142,.213,-.064],[s*.142,.14,-.054],[s*.114,-.051,-.021]], .018, 4, 6), '#b0752c', 'metal'));
  k.add(box(.53, .052, .058, 0), '#cf842a', 'metal', { y: .216, z: -.064 });
}
export function handbag(k) {
  if (neighbour('granny')) return into(k, null, { geo: geoOf('folk_cast_granny', 'nloose', dressedSurface) });
  k.add(deform(soft(0.3, 0.2, 0.13, 0.045, 3), (p) => { p.x *= 1 - p.y * 0.5; p.z *= 1 - p.y * 1.1; }), '#a8322a', 'leather', {}); k.add(box(0.21, 0.028, 0.055, 0.01), GOLD, 'gold', { y: 0.1 }); k.both((q, s) => q.add(sphere(0.02, 8, 6), GOLD, 'gold', { x: 0.018 * s, y: 0.122 })); k.add(torus(0.095, 0.0125, 7, 18, PI), '#7a1f1a', 'leather', { y: 0.1 }); k.add(decalStrip(), '#7a1f1a', 'leather', { y: -0.005, z: 0.066 });
}
const decalStrip = () => box(0.27, 0.016, 0.008, 0.002);
