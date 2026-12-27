// 主角的行头（上）：全身配色、头、尾巴、裤子、外套、鞋、手套。装备件在 characterTools.js，拼装与缓存在 characterGear.js
import { detail, box, taper, soft, cyl, sphere, capsule, torus, tube, extrude, starPts } from './kit.js';
import { Loft, Ball, skin, decal, ellipse, pad, pipe, hoop, stitch, path } from './sculpt.js';
import { B, HY, INK, CREAM, RED, GOLD, PI, H, wTorso, legs, arms, hand, shoe, torsoSurf, collar, eyes, blush, brush, mouth, noseTip } from './characterKit.js';
import { pointyEar, tail } from './characterParts.js';
import { clamp, smooth } from '../core/util.js';

const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
const hd = { bone: B.head }, hd0 = { bone: B.head, ao: 0 }, T = { bone: wTorso }, T0 = { bone: wTorso, ao: 0 };
export const TEALD = '#174f4c', STEEL = '#aebbbd', IRON = '#4a4f55', ORANGE = '#ff8a2a', AMBER = '#ffb648', CYAN = '#5fe6d2';

/** 全身配色，按称号（stages.js 的 GEAR_RANKS）换：帽兜始终是红的，条纹、耳尖、裤子、尾巴一路升级 */
export const PALS = [
  { hood: RED, dk: '#a82612', stripe: CREAM, edge: null, tip: '#3a2320', inner: '#ffd9bf', pants: '#c19a66', hem: '#94734a', line: null, knee: '#9a7446', tail: [RED, '#a82612', CREAM], crest: 0 },
  { hood: RED, dk: '#a82612', stripe: CREAM, edge: '#1f7f79', tip: '#1f6f6b', inner: '#ffd9bf', pants: RED, hem: '#a82612', line: CREAM, knee: null, tail: [RED, '#1f7f79', CREAM], crest: 0 },
  { hood: '#ea432a', dk: '#8e1f12', stripe: '#33262a', edge: GOLD, tip: '#33262a', inner: '#ffcf9a', pants: '#43343c', hem: '#2b2026', line: GOLD, knee: '#2b2026', tail: ['#ea432a', '#33262a', GOLD], crest: 1 },
  { hood: '#dc3a24', dk: '#6e1a14', stripe: '#237d77', edge: '#e4ebe2', tip: STEEL, inner: '#ffcf9a', pants: '#1d5552', hem: '#123a39', line: ORANGE, knee: STEEL, tail: ['#dc3a24', '#237d77', '#e4ebe2'], crest: 2 },
  { hood: '#c3201f', dk: '#5c0e12', stripe: '#5c0e12', edge: GOLD, tip: GOLD, inner: '#ffd98a', pants: '#43191d', hem: '#d9971f', line: GOLD, knee: GOLD, tail: ['#c3201f', GOLD, GOLD], crest: 3 },
];

// ---------------------------------------------------------------- 头
/** 帽兜中缝上的一点：a 从 -0.6（额头）到 -π（后脑），返回贴着曲面、+Y 朝外的摆放 */
const ridge = (S, a, h) => { const p = S.at(a, 0.5, h); return { x: 0, y: p.y, z: p.z, rx: Math.atan2(Math.cos(a), -Math.sin(a)) }; };
export const hoodBall = () => new Ball(0.338, 0.33, 0.342, { y: HY + 0.004, z: -0.036, side: true, e: 2.08, ev: 2.1 });
/** 同一颗头，两极在上下：箍带绕着它走 */
export const headBall = () => new Ball(0.338, 0.33, 0.342, { y: HY + 0.004, z: -0.036, e: 2.08, ev: 2.1 });
export function head(k, { P }) {
  const red = P.hood, dk = P.dk, Hd = hoodBall(), W = P.crest ? 0.05 : 0.038, E = P.edge ? 0.022 : 0, back = [-PI, -0.6], under = [2.2, PI], mid = (w) => [0.5 - w, 0.5 + w];
  skin(k, Hd, red, 'fabric', { na: 26, nv: 14, ...hd, zones: [...(E ? [{ a: back, v: mid(W + E), c: P.edge }, { a: under, v: mid(W + E), c: P.edge }] : []), { a: back, v: mid(W), c: P.stripe }, { a: under, v: mid(W), c: P.stripe }, { a: [-0.62, 0.86], v: [0.17, 0.83], c: null }] });
  if (!P.crest) k.both((q, s) => q.add(stitch(Hd, path([-0.7, 0.5 + s * (W + E + 0.018)], [-1.6, 0.5 + s * (W + E + 0.018)], [-2.9, 0.5 + s * (W + E + 0.018)]), 26, { w: 0.005 }), '#ffb29a', 'matte', hd0));
  // 头顶一路升级：铜钉 → 钢鳍 → 金冠
  if (P.crest === 1) for (let i = 0; i < 6; i++) k.at(ridge(Hd, -0.86 - i * 0.36, 0), (q) => q.add(cyl(0.026, 0.014, 0.024, 8, 0.004), GOLD, 'gold', { y: 0.01, ...hd0 }));
  if (P.crest === 2) for (let i = 0; i < 6; i++) k.at(ridge(Hd, -0.88 - i * 0.37, 0), (q) => { q.add(taper(0.1, 0.055, 0.122, 0.05, 0.085, 0.012), i % 2 ? '#8d9b9d' : STEEL, 'brushed', { y: 0.018, ...hd0 }); q.add(taper(0.04, 0.05, 0.1, 0.018, 0.05, 0.006, 0, -0.03), ORANGE, 'paint', { y: 0.06, ...hd0 }); });
  if (P.crest === 3) for (let i = 0; i < 6; i++) { const h = [0.08, 0.14, 0.17, 0.14, 0.1, 0.07][i]; k.at(ridge(Hd, -0.84 - i * 0.37, 0), (q) => { q.add(taper(0.095, 0.05, 0.125, 0.06, 0.1, 0.012), GOLD, 'gold', { y: 0.018, ...hd0 }); q.add(taper(0.06, h, 0.115, 0.02, 0.04, 0.008, 0, -0.04), i % 2 ? '#ffd870' : '#ffb726', 'gold', { y: 0.03 + h / 2, ...hd0 }); }); }
  // 面具：和帽兜之间留一道深缝，有厚度
  const M = new Ball(0.292, 0.283, 0.262, { y: HY - 0.004, z: 0.068, e: 2.1, mod: (p) => { const t = clamp(-p.y / 0.283, 0, 1); p.x *= 1 + bump(p.y, -0.06, 0.09) * 0.045 - t * t * 0.3; if (p.z > 0) p.z += bump(p.y, -0.09, 0.08) * bump(p.x, 0, 0.09) * 0.05; if (p.y > 0.13) p.z -= (p.y - 0.13) * 0.3; } });
  k.add(torus(detail.lite ? 0.266 : 0.277, detail.lite ? 0.031 : 0.034, 5, 24), P.crest === 3 ? GOLD : dk, P.crest === 3 ? 'gold' : 'fabric', { y: HY + 0.002, z: 0.074, sy: 1.02, rx: -0.03, ...hd, ao: 0.4 });
  skin(k, M, '#fff0d2', 'vinyl', { na: 24, nv: 13, a0: -1.75, a1: 1.75, ...hd });
  // 吻部、鼻头、猫嘴、胡须点
  const Mz = new Ball(0.098, 0.066, 0.088, { y: HY - 0.098, z: 0.302, e: 2.1, mod: (p) => { if (p.z > 0) p.x *= 1 - p.z * 2.4; p.y += Math.max(0, p.z) * 0.12; } }); skin(k, Mz, '#fffaf0', 'vinyl', { na: 16, nv: 9, ...hd });
  noseTip(k, { y: HY - 0.058, z: 0.383, w: 0.036, h: 0.025, d: 0.024 });
  mouth(k, Mz, [[0, 0.32], [0, -0.1], [0.25, -0.42], [0.62, -0.28], [0.9, 0.06], [1.02, 0.24]], INK, 0.0055); mouth(k, Mz, [[0, -0.1], [-0.25, -0.42], [-0.62, -0.3], [-0.85, -0.04]], INK, 0.0055); // 一边嘴角翘得更高：坏笑
  k.add(decal(Mz, 0.44, Ball.el(-0.47), [[-0.011, 0.009], [0.011, 0.009], [0.001, -0.017]], { t: 0.005 }), P.crest === 3 ? GOLD : '#ffffff', P.crest === 3 ? 'gold' : 'gloss', hd0); // 小虎牙，传奇镶金
  k.both((q, s) => { for (const [a, e] of [[0.62, 0.0], [0.86, 0.1], [0.8, -0.18]]) q.add(decal(Mz, a * s, Ball.el(e), ellipse(0.0055, 0.0055, 6), { t: 0.001, h: 0.001 }), '#8a4a34', 'matte', hd0); });
  eyes(k, M, { a: 0.46, el: 0.045, rx: 0.07, ry: 0.073, p0: 0.02, p1: 0.42, tilt: 0.24, iris: '#ee7a12', glow: '#ffbe3c', pupil: 0.72, dome: 0.015, lid: '#3a1c16' });
  blush(k, M, 0.7, -0.33, 0.05, '#ffad8c');
  brush(k, M, 0.46, 0.55, 0.13, 0.046, 0.4, red, { both: false }); brush(k, M, -0.46, 0.585, 0.13, 0.046, -0.18, red, { both: false }); // 挑起一边眉毛
  brush(k, M, 1.0, -0.1, 0.1, 0.03, 0.14, red); brush(k, M, 0.98, -0.26, 0.085, 0.027, 0.34, red);
  k.add(decal(M, 0, Ball.el(0.62), [[-0.032, 0.06], [0, 0.078], [0.032, 0.06], [0.014, -0.03], [0, -0.062], [-0.014, -0.03]], { t: 0.006 }), red, 'vinyl', hd0);
  k.both((q, s) => pointyEar(q, s, { col: red, tip: P.tip, inner: P.inner }));
  // 耳尖套：钢 / 金
  if (P.crest > 1) k.both((q, s) => q.at({ y: HY }, () => q.at({ rz: -0.6 * s, rx: -0.08 }, () => q.at({ y: 0.3, ry: -0.1 * s }, () => { q.add(taper(0.125, 0.12, 0.07, 0.012, 0.012, 0.004, 0, -0.004), P.tip, P.crest === 3 ? 'gold' : 'brushed', { y: 0.225, z: -0.012, bone: B.ear }); q.add(box(0.15, 0.03, 0.085, 0.008), P.crest === 3 ? '#ffe08a' : ORANGE, P.crest === 3 ? 'gold' : 'paint', { y: 0.16, z: -0.01, bone: B.ear }); }))));
}
/** 尾巴。side：背包变大后往左边甩开，不和背包、画筒穿插 */
export function tailPart(k, { P, side }) {
  const [c, b, t] = P.tail, metal = P.crest === 3 ? 'gold' : 'fur';
  tail(k, side ? [[0, 0.575, -0.1], [0.13, 0.46, -0.25], [0.33, 0.42, -0.4], [0.5, 0.52, -0.46], [0.58, 0.69, -0.42], [0.55, 0.86, -0.36]] : [[0, 0.575, -0.1], [0.1, 0.5, -0.27], [0.25, 0.5, -0.41], [0.35, 0.63, -0.47], [0.36, 0.79, -0.44], [0.3, 0.92, -0.4]], side ? 0.052 : 0.046, c, [[0.4, 0.47, b], [0.58, 0.66, b], [0.8, 1, t]], 'fur', metal);
}

// ---------------------------------------------------------------- 裤子
export function pants(k, { P, boot }) {
  legs(k, { pants: P.pants, hem: boot ? null : P.hem, stripes: P.line ? [[-0.2, 0.2, P.line]] : null, flare: boot ? -0.12 : 0.26, knee: P.knee, shoeOpt: null, belt: P.line ? null : {}, seam: P.line ? null : '#8a6a42' });
  if (P.crest > 1) k.both((q, s) => q.at({ x: 0.115 * s, y: 0.315, z: 0.1 }, () => { q.add(soft(0.13, 0.13, 0.06, 0.028, 2), P.knee, P.crest === 3 ? 'gold' : 'brushed', { bone: s > 0 ? B.shinL : B.shinR }); q.add(box(0.07, 0.03, 0.03, 0.008), P.crest === 3 ? '#8e1f12' : ORANGE, 'paint', { z: 0.028, bone: s > 0 ? B.shinL : B.shinR, ao: 0 }); }));
}

// ---------------------------------------------------------------- 外套（金蝉外套的四种样子）
/** 各件外套的躯干曲面：背带、弹带、护腰都贴着它走 */
export const bodySurf = (v) => torsoSurf([{ belly: 0.03 }, { w: 0.475, d: 0.335, belly: 0.045 }, { w: 0.465, d: 0.33, belly: 0.03, folds: 0.5 }, { w: 0.475, d: 0.335, belly: 0.03, folds: 0 }, { w: 0.48, d: 0.34, belly: 0.03, folds: 0 }][v]);
/** 下摆：越往下越跟着大腿和后摆骨骼走 */
const wSkirt = (x, y, z) => { const t = smooth(clamp((0.63 - y) / 0.28, 0, 1)), b = smooth(clamp((0.05 - z) / 0.17, 0, 1)), th = t * (1 - b) * 0.6; return [[B.hips, 1 - t * b - th], [B.coat, t * b], [x > 0 ? B.thighL : B.thighR, th]]; };
/** 双层裙摆：外面 c，里子 lin。lo 下沿高度，gap 前面敞开的半角 */
function skirt(k, c, lin, surf, { lo = 0.27, gap = 0.42, out = 0.285, trim = null } = {}) {
  const m = (0.645 + lo) / 2, S = new Loft([[0.63, 0.185, 0.15], [m + 0.08, 0.176 + (out - 0.2) * 0.45, 0.146 + (out - 0.2) * 0.45], [lo + 0.012, out - 0.022, out - 0.05], [lo, out + 0.006, out - 0.022], [lo + 0.035, out, out - 0.028], [m + 0.08, 0.2 + (out - 0.2) * 0.45, 0.17 + (out - 0.2) * 0.45], [0.65, 0.212, 0.178, 0, 0.004, 2.2]]);
  skin(k, S, c, surf, { na: 20, nv: 8, a0: gap, a1: 2 * PI - gap, bone: wSkirt, ao: 0.6, zones: [{ v: [-1, 0.42], c: lin, s: 'fabric' }, ...(trim ? [{ v: [0.42, 0.67], c: trim }] : [])] }); return S;
}
export function coat(k, { v, P, pads }) {
  const S = bodySurf(v), y = (h) => S.vy(h), zip = (c, m, t = 0.93) => k.add(pipe(S, path([0, 0.06], [0, t]), 0.0075, { h: 0.001, seg: 14, rad: 5 }), c, m, T0);
  const hem = (c, r = 0) => skin(k, new Loft([[0.555, 0.19 + r, 0.152 + r, 0, 0, 2.3], [0.56, 0.213 + r, 0.176 + r, 0, 0.004, 2.3], [0.598, 0.222 + r, 0.184 + r, 0, 0.006, 2.3], [0.61, 0.212 + r, 0.176 + r, 0, 0.006, 2.3]]), c, 'knit', { na: 24, nv: 3, ...T });
  if (v === 0) { // 运动外套：奶油色肩片、拉链、斜插袋、罗纹下摆
    const st = [[-0.42, -0.14, CREAM], [0.14, 0.42, CREAM]], deep = '#7c1a10'; arms(k, { sleeve: RED, stripes: st, cuff: deep, glove: null });
    skin(k, S, RED, 'fabric', { na: 24, nv: 10, ...T, zones: [{ v: [y(0.945), 1], c: CREAM }, { v: [y(0.945) - 0.022, y(0.945)], c: '#a82612' }, { a: [-0.028, 0.028], c: deep, s: 'matte' }] }); hem(deep); zip(GOLD, 'brass'); k.add(box(0.026, 0.05, 0.014, 0.006), GOLD, 'gold', { y: 0.925, z: 0.176, rx: -0.3, ...T0 });
    k.both((q, s) => { q.add(pipe(S, [[0.42 * s, y(0.77)], [0.72 * s, y(0.665)]], 0.0085, { h: 0.001, seg: 5, rad: 5 }), '#a82612', 'fabric', T0); q.add(stitch(S, [[0.36 * s, y(0.765)], [0.66 * s, y(0.655)]], 7), CREAM, 'matte', T0); });
    k.add(decal(S, 0.52, y(0.9), ellipse(0.032, 0.032, 16), { t: 0.005 }), GOLD, 'fabric', T0); k.add(decal(S, 0.52, y(0.9), starPts(0.024, 0.011), { t: 0.004, h: 0.005, rings: [0.9] }), deep, 'fabric', T0);
    collar(k, P.dk, { r: 0.142, t: 0.056, y: 1.068 });
  } else if (v === 1) { // 防风夹克：青绿撞橙，立领，鼓鼓的
    const c = '#238a82'; arms(k, { sleeve: c, surf: 'satin', stripes: [[-0.26, 0.26, ORANGE]], cuff: ORANGE, cap: CREAM, glove: null, r: 0.088 });
    skin(k, S, c, 'satin', { na: 24, nv: 11, ...T, zones: [{ v: [y(0.88), 1], c: CREAM }, { v: [y(0.82), y(0.88)], c: ORANGE }, { a: [-0.035, 0.035], c: TEALD, s: 'matte' }] }); hem(ORANGE, 0.012); zip(CREAM, 'satin', 0.97);
    k.both((q, s) => q.add(decal(S, 0.62 * s, y(0.72), pad(0.1, 0.05, 0.015, 2), { t: 0.01, rot: -0.35 * s }), TEALD, 'satin', T0)); collar(k, CREAM, { r: 0.152, t: 0.06, y: 1.05 }); collar(k, ORANGE, { r: 0.156, t: 0.042, y: 1.098 });
  } else if (v === 2) { // 皮质风衣：棕皮长摆，大翻领，铜扣腰带
    const c = '#96552c', d = '#5b2f1a'; arms(k, { sleeve: c, surf: 'leather', glove: null, r: 0.084, seam: '#d9a066' }); k.both((q, s) => q.at({ x: 0.235 * s }, () => skin(q, new Loft([[0.6, 0.06], [0.6, 0.096], [0.612, 0.104], [0.68, 0.107], [0.69, 0.098]]), d, 'leather', { na: 14, nv: 3, bone: s > 0 ? B.foreL : B.foreR })));
    skin(k, S, c, 'leather', { na: 24, nv: 10, ...T, zones: [{ a: [-0.2, 0.2], v: [y(0.8), 2], c: CREAM, s: 'fabric' }] }); skirt(k, c, '#c8452a', 'leather', { lo: 0.25 });
    k.both((q, s) => { q.add(decal(S, 0.42 * s, y(0.94), [[-0.05 * s, 0.09], [0.045 * s, 0.09], [0.082 * s, 0.03], [0.045 * s, 0.0], [0.055 * s, -0.03], [0.0, -0.1], [-0.045 * s, -0.17], [-0.045 * s, -0.05]], { t: 0.018, rings: [0.92] }), d, 'leather', T0); for (const h of [0.7, 0.77]) q.add(decal(S, 0.3 * s, y(h), ellipse(0.017, 0.017, 10), { t: 0.01, dome: 0.004 }), GOLD, 'gold', T0); });
    const V = y(0.63); skin(k, S, d, 'leather', { na: 24, nv: 1, v0: V - 0.06, v1: V + 0.06, h: 0.012, ...T }); k.add(decal(S, 0, V, pad(0.1, 0.075, 0.016), { t: 0.016, h: 0.012 }), GOLD, 'gold', T0); collar(k, d, { r: 0.158, t: 0.062, y: 1.066, surf: 'leather', tilt: 0.2 });
  } else if (v === 3) { // 铆钉战衣：黑皮、红里子、一身铜钉
    const c = '#382a30', r = '#d2341f'; arms(k, { sleeve: c, surf: 'leather', stripes: [[-0.16, 0.16, r]], glove: null, r: 0.086 }); k.both((q, s) => { const L = new Loft([[0.6, 0.06], [0.6, 0.098], [0.614, 0.106], [0.7, 0.108], [0.71, 0.098]]); q.at({ x: 0.235 * s }, () => { skin(q, L, r, 'leather', { na: 14, nv: 3, bone: s > 0 ? B.foreL : B.foreR }); for (let i = 0; i < 5; i++) { const a = s * (H - 1.1 + i * 0.55); q.add(decal(L, a, 0.6, ellipse(0.014, 0.014, 6), { t: 0.002, dome: 0.014 }), GOLD, 'gold', { bone: s > 0 ? B.foreL : B.foreR, ao: 0 }); } }); });
    skin(k, S, c, 'leather', { na: 24, nv: 10, ...T, zones: [{ a: [-0.09, 0.09], c: r, s: 'leather' }] }); const K = skirt(k, c, r, 'leather', { lo: 0.32, out: 0.3, gap: 0.36, trim: r }); zip(GOLD, 'brass', 0.96);
    for (const [h, n] of [[0.96, 4], [0.86, 4], [0.76, 4]]) k.both((q, s) => { for (let i = 0; i < n; i++) q.add(decal(S, s * (0.24 + i * 0.27), y(h), ellipse(0.016, 0.016, 6), { t: 0.002, dome: 0.016 }), GOLD, 'gold', T0); });
    if (!detail.lite) for (let i = 0; i < 14; i++) { const a = 0.6 + (i / 13) * (2 * PI - 1.2); k.add(decal(K, a, 0.4, ellipse(0.015, 0.015, 6), { t: 0.002, dome: 0.014 }), GOLD, 'gold', { bone: wSkirt, ao: 0 }); }
    const V = y(0.63); skin(k, S, '#201619', 'leather', { na: 24, nv: 1, v0: V - 0.06, v1: V + 0.06, h: 0.014, ...T }); k.add(decal(S, 0, V, starPts(0.06, 0.03), { t: 0.018, h: 0.012, rings: [0.8] }), GOLD, 'gold', T0);
    collar(k, r, { r: 0.156, t: 0.058, y: 1.064, surf: 'leather' });
    if (pads) k.both((q, s) => q.at({ x: 0.255 * s, y: 1.0, rz: -s * 0.35 }, () => { const o = { bone: s > 0 ? B.armL : B.armR }; q.add(sph(0.142, 0.1, 0.142), c, 'leather', { y: 0.02, ...o }); for (const [x, z] of [[0, 0], [0.075, 0.06], [0.075, -0.06], [-0.05, 0.085], [-0.05, -0.085]]) q.add(cyl(0.027, 0.002, 0.075, 6, 0), GOLD, 'gold', { x: x * s, y: 0.125 - (x * x + z * z) * 5, z, rz: -x * 6 * s, rx: z * 6, ...o, ao: 0 }); }));
  } else { // 金蝉外套：一节一节的金甲，深红滚边，下摆是两对半透的金翅膀
    const g = '#f4ab1f', g2 = '#ffcf5a', r = '#8e1b1a'; arms(k, { sleeve: '#b3221f', surf: 'velvet', stripes: [[-0.24, 0.24, g2]], cuff: GOLD, cap: g, glove: null, r: 0.087 });
    skin(k, S, g, 'paint', { na: 24, nv: 12, ...T, zones: [{ v: [y(0.615), y(0.66)], c: r }, { v: [y(0.66), y(0.71)], c: g2 }, { v: [y(0.72), y(0.735)], c: r }, { v: [y(0.795), y(0.81)], c: r }, { v: [y(0.95), 1], c: g2 }, { a: [-0.14, 0.14], v: [y(0.74), 2], c: r, s: 'velvet' }] });
    for (const h of [0.728, 0.803]) k.add(hoop(S, y(h), 0.012, { h: 0.003, n: 22 }), g2, 'gold', T0);
    skirt(k, '#b3221f', '#ffcf5a', 'velvet', { lo: 0.4, out: 0.268, gap: 0.5, trim: g2 }); hem(r, 0.008); collar(k, r, { r: 0.156, t: 0.05, y: 1.052, surf: 'velvet' }); collar(k, g2, { r: 0.166, t: 0.034, y: 1.1, surf: 'gold' });
    k.add(decal(S, 0, y(0.87), [[0, 0.055], [0.04, 0.02], [0.034, -0.03], [0, -0.06], [-0.034, -0.03], [-0.04, 0.02]], { t: 0.022, rings: [0.6] }), '#ff5a2a', 'gem', T0);
    k.both((q, s) => { wing(q, s, { x: 0.15, y: 0.68, z: -0.16, len: 0.62, w: 0.25, rz: 0.62, rx: 0.42, ry: 0.35 }); wing(q, s, { x: 0.18, y: 0.66, z: -0.1, len: 0.46, w: 0.2, rz: 1.0, rx: 0.3, ry: 0.2 }); });
  }
}
const sph = (x, y, z) => { const g = capsule(1, 0.001, 3, 10); g.scale(x, y, z); return g; };
/** 蝉翼：琥珀色薄片 + 金边 + 翅脉，挂在后摆骨骼上 */
function wing(q, s, { x, y, z, len, w, rz, rx, ry }) {
  const n = detail.lite > 1 ? 6 : 10, side = (d) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [d * w * 0.5 * Math.sin(Math.min(1, t * 1.02) ** 0.72 * PI) * (d > 0 ? 1.15 : 0.7), -t * len]; }), R = side(1), L = side(-1), P = [...R, ...L.slice(1, -1).reverse()].map(([a, b]) => [a * s, b]), o = { bone: B.coat, ao: 0 };
  q.at({ x: x * s, y, z, rz: rz * s, rx, ry: ry * s }, () => {
    q.add(extrude(P, 0.014, 0), '#ffdf94', 'warm', o); q.add(tube(P.map(([a, b]) => [a, b, 0]), 0.014, [26, 14, 8, 8][detail.lite], detail.lite > 1 ? 3 : 5, true), '#ffb726', 'gold', o);
    if (detail.lite < 2) for (const [a, b] of [[0.34, 0.86], [0.02, 0.95], [-0.2, 0.7]]) q.add(tube([[0, -0.04, 0], [a * w * s * 0.8, -len * 0.45, 0.004], [a * w * s * 0.9, -len * b, 0]], 0.0085, 6, 4), '#e08a14', 'gold', o);
  });
}

// ---------------------------------------------------------------- 鞋
const wBoot = (s) => { const f = s > 0 ? B.footL : B.footR; return (x, y) => { const t = smooth(clamp((y - 0.11) / 0.11, 0, 1)); return [[f, 1 - t], [f - 1, t]]; }; };
export function shoes(k, { lv }) {
  if (lv < 1) { k.both((q, s) => shoe(q, s, 0.115 * s, s > 0 ? B.footL : B.footR, { col: '#d8c6a0', sole: '#8f7a58', toe: '#cbb78e', trim: '#a08a62', lace: '#8f7a58' })); return; }
  if (lv < 4) { // 跑鞋：亮青配橙，越来越厚的白底
    const size = 1.13 + lv * 0.035;
    k.both((q, s) => { const f = s > 0 ? B.footL : B.footR, x = 0.115 * s; shoe(q, s, x, f, { col: '#1fa396', sole: '#fffaf0', toe: ORANGE, trim: ORANGE, lace: '#fffaf0', size });
      if (lv > 1) q.at({ x, z: 0.045 }, () => { skin(q, new Loft([[0, 0.088, 0.17, 0, 0, 2.5], [0.012, 0.104, 0.192, 0, -0.004, 2.5], [0.05, 0.104, 0.192, 0, -0.004, 2.5], [0.058, 0.094, 0.176, 0, 0, 2.5]]), '#fffaf0', 'rubber', { na: 16, nv: 3, bone: f, zones: [{ v: [0.5, 0.72], c: ORANGE }] }); });
      if (lv > 2) q.at({ x, z: 0.045 }, () => q.both((e, d) => { e.add(box(0.014, 0.05, 0.2, 0), '#fff27a', 'glow', { x: d * 0.095, y: 0.092, z: -0.03, rx: 0.16, bone: f }); if (d > 0) e.add(box(0.13, 0.05, 0.014, 0), '#fff27a', 'glow', { y: 0.1, z: -0.142, bone: f }); })); });
    return;
  }
  const jet = lv > 7, c = jet ? '#5a3040' : RED, sole = jet ? '#2b2026' : '#fffaf0', sz = 1.2 + (lv - 4) * 0.025;
  k.both((q, s) => {
    const f = s > 0 ? B.footL : B.footR, w = wBoot(s), o = { bone: f }, o0 = { bone: f, ao: 0 };
    q.at({ x: 0.122 * s, z: 0.045, sx: sz, sz, sy: 1.08 }, () => {
      skin(q, new Loft([[0, 0.086, 0.162, 0, 0, 2.6], [0.014, 0.104, 0.186, 0, 0, 2.6], [0.058, 0.104, 0.186, 0, 0, 2.6], [0.07, 0.092, 0.168, 0, 0, 2.6]]), sole, 'rubber', { na: 18, nv: 3, ...o });
      const U = new Loft([[0.062, 0.094, 0.168, 0, 0, 2.5], [0.1, 0.1, 0.158, 0, -0.004, 2.4], [0.135, 0.098, 0.13, 0, -0.022, 2.3], [0.175, 0.096, 0.108, 0, -0.044, 2.2], [0.23, 0.1, 0.106, 0, -0.05], [0.275, 0.106, 0.112, 0, -0.05], [0.285, 0.095, 0.1, 0, -0.05]]);
      skin(q, U, c, jet ? 'paint' : 'vinyl', { na: 18, nv: 7, bone: w, zones: [{ a: [-0.95, 0.95], v: [0, 0.3], c: lv > 5 ? (jet ? GOLD : STEEL) : CREAM, s: lv > 5 ? 'brushed' : 'rubber' }, { v: [0.78, 2], c: jet ? GOLD : CREAM, s: jet ? 'gold' : 'knit' }] });
      for (let i = 0; i < 2; i++) q.add(box(0.15, 0.03, 0.03, 0.008), jet ? GOLD : CREAM, jet ? 'gold' : 'fabric', { y: 0.155 + i * 0.05, z: 0.074 - i * 0.016, rx: -0.5, bone: w, ao: 0 }); // 魔术贴
      if (lv > 4 && !jet) for (let i = 0; i < 3; i++) q.both((e, d) => e.add(cyl(0.031, 0.031, 0.024, 10, 0), CYAN, 'glow', { x: 0.1 * d, y: 0.038, z: -0.1 + i * 0.082, rz: H, ...o0 })); // 透明气柱
      if (lv > 6) q.both((e, d) => { e.add(cyl(0.066, 0.058, 0.034, 14, 0.008), jet ? GOLD : STEEL, jet ? 'gold' : 'brushed', { x: 0.106 * d, y: 0.2, z: -0.05, rz: H, bone: f - 1 }); e.add(cyl(0.034, 0.034, 0.042, 10, 0), jet ? CYAN : ORANGE, jet ? 'glow' : 'paint', { x: 0.108 * d, y: 0.2, z: -0.05, rz: H, bone: f - 1, ao: 0 }); });
      if (jet) { // 脚跟大喷管、火舌、踝外侧小金翅
        q.at({ y: 0.15, z: -0.185, rx: 0.8 }, () => { q.add(cyl(0.082, 0.05, 0.13, 14, 0.01), '#c4ced0', 'chrome', o); q.add(torus(0.08, 0.017, 6, 16), GOLD, 'gold', { y: -0.062, rx: H, ...o0 }); q.add(cyl(0.064, 0.064, 0.02, 12, 0), '#ffd23a', 'glow', { y: -0.058, ...o0 }); q.add(cyl(0.004, 0.052, 0.15, 8, 0), '#ff8a2a', 'glow', { y: -0.14, ...o0 }); });
        for (let i = 0; i < 3; i++) q.add(taper(0.022, 0.15 - i * 0.028, 0.075, 0.012, 0.024, 0.005, 0, -0.08), i % 2 ? '#ffd870' : '#ffb726', 'gold', { x: 0.13 * s, y: 0.27 - i * 0.055, z: -0.1 - i * 0.012, rz: -0.45 * s, rx: -0.3 - i * 0.3, bone: f - 1, ao: 0 });
      }
    });
  });
}

// ---------------------------------------------------------------- 手套
/** 粗布手套 → 橙色厚护指 → 红漆机械拳套 → 动力金拳 */
export function gloves(k, { lv }) {
  k.both((q, s) => {
    const x = 0.235 * s, o = { bone: s > 0 ? B.handL : B.handR }, o0 = { ...o, ao: 0 }, fo = { bone: s > 0 ? B.foreL : B.foreR };
    if (lv < 1) { hand(q, s, x, '#e8b48a', 'vinyl', { cuff: null }); return; } // 光着手
    if (lv < 4) { // 黄手套 + 红掌胶
      hand(q, s, x, '#ffc02e', 'fabric', { darts: '#c23a1c', size: 1.16 + lv * 0.05 });
      q.at({ x }, () => { skin(q, new Loft([[0.575, 0.05], [0.578, 0.074], [0.6, 0.084], [lv > 1 ? 0.705 : 0.634, lv > 1 ? 0.126 : 0.094], [lv > 1 ? 0.712 : 0.64, 0.08]]), '#ffc02e', 'fabric', { na: 14, nv: 3, ...fo }); if (lv > 1) q.add(torus(0.12, 0.018, 5, 16), '#c23a1c', 'fabric', { y: 0.7, rx: H, ...fo }); });
      if (lv > 2) q.at({ x: x - s * 0.018, y: 0.475 }, () => q.add(soft(0.1, 0.09, 0.15, 0.03, 1), '#d2341f', 'rubber', o));
      return;
    }
    const fist = (c, sf, cap, cs, w, h, d) => { // 攥紧的拳头：掌、四根卷起来的手指、拇指横在前面、一排指节
      q.add(soft(w, h, d, 0.045, 2), c, sf, { y: -0.03, ...o }); for (let i = 0; i < 4; i++) { const z = (i - 1.5) * d * 0.235; q.add(soft(w * 0.94, h * 0.5, d * 0.22, 0.02, 1), c, sf, { x: -s * w * 0.05, y: -0.03 - h * 0.46, z, ...o }); q.add(sphere(d * 0.115, 8, 6), cap, cs, { x: s * w * 0.4, y: -0.03 - h * 0.36, z, sx: 0.85, ...o0 }); }
      q.add(capsule(d * 0.13, w * 0.42, 2, 8), c, sf, { x: -s * w * 0.12, y: -0.075, z: d * 0.52, rz: H - s * 0.5, ...o });
    };
    if (lv < 7) { // 橙色厚护指：圆滚滚的拳头，奶油色护板
      q.at({ x: x + s * 0.008, y: 0.575, s: 1.12 + (lv - 4) * 0.09 }, () => {
        fist('#ff7a24', 'leather', lv > 4 ? INK : CREAM, 'rubber', 0.14, 0.13, 0.18); q.add(soft(0.036, 0.085, 0.14, 0.018, 1), CREAM, 'leather', { x: s * 0.068, y: -0.012, ...o }); q.add(box(0.012, 0.018, 0.15, 0), '#ff7a24', 'leather', { x: s * 0.085, y: -0.012, ...o0 });
        q.add(cyl(0.07, 0.088, 0.09, 14, 0.014), lv > 5 ? STEEL : '#d2341f', lv > 5 ? 'brushed' : 'leather', { y: 0.075, ...fo }); q.add(torus(0.086, 0.014, 6, 14), lv > 5 ? ORANGE : CREAM, lv > 5 ? 'paint' : 'leather', { y: 0.122, rx: H, ...fo, ao: 0 });
      });
      return;
    }
    const gold = lv > 9, c = gold ? '#ffb726' : '#e2381f', sf = gold ? 'gold' : 'paint', j = gold ? '#6e1318' : '#33282c'; // 机械拳：大方拳头、铜指节、手背能量盘、腕上活塞
    q.at({ x: x + s * 0.022, y: 0.55, s: gold ? 1.22 : 1.02 + (lv - 7) * 0.06 }, () => {
      fist(c, sf, gold ? CYAN : lv > 7 ? GOLD : STEEL, gold ? 'glow' : lv > 7 ? 'gold' : 'brushed', 0.18, 0.16, 0.23); q.add(soft(0.04, 0.12, 0.18, 0.02, 1), j, 'satin', { x: s * 0.086, y: -0.01, ...o }); q.add(cyl(0.045, 0.045, 0.026, 14, 0.005), gold ? '#ffd870' : STEEL, gold ? 'gold' : 'brushed', { x: s * 0.108, y: -0.01, rz: H, ...o }); q.add(cyl(0.028, 0.028, 0.032, 10, 0), gold ? CYAN : ORANGE, gold ? 'glow' : 'warm', { x: s * 0.11, y: -0.01, rz: H, ...o0 });
      q.add(cyl(0.082, 0.112, 0.085, 14, 0.012), j, 'satin', { y: 0.095, ...fo }); q.add(torus(0.106, 0.019, 6, 16), gold ? '#ffd870' : STEEL, gold ? 'gold' : 'brushed', { y: 0.142, rx: H, ...fo, ao: 0 });
      if (lv > 8) for (const zz of [-0.08, 0.08]) { q.add(cyl(0.021, 0.021, 0.17, 8, 0), gold ? '#ffe08a' : STEEL, gold ? 'gold' : 'chrome', { x: s * 0.075, y: 0.1, z: zz, ...fo }); q.add(cyl(0.028, 0.028, 0.055, 8, 0), gold ? '#c3201f' : ORANGE, 'paint', { x: s * 0.075, y: 0.18, z: zz, ...fo, ao: 0 }); }
    });
  });
}
