// 阿浪。十七岁那身：借船上钓手的骨架和全部动作（src/render/boat），只从外面把网格换掉。五岁那身：模型 kid_alang，关节照同一副骨架每帧摆。
// 骨头号、静止姿势、头骨的形状都照 src/render/boat/dude.ts，那边改了这里要跟着改。
import * as THREE from 'three';
import { clamp, smooth } from '../../src/core/math';
import type { RGB } from '../../src/core/types';
import type { Stage } from '../../src/game/stage';
import type { AnglerRig } from '../../src/render/api';
import { B, HEM_Y, NHEM } from '../../src/render/boat/dude';
import { GM, K, type Mesher, circ, curve, hex, mixc, mulc, paint, rect, xf, type SkinFn, type V3 } from '../../src/render/boat/geo';
import { DET, FB, GL, Kit, PL, RB } from '../../src/render/boat/kit';
import { matte, model, skinned } from './glb';

const SK = hex('#D98A4B', 0.95), HAIR = hex('#22337F', 0.95), PALE = hex('#FBE6A6', 0.95), YEL = hex('#FFD01A', 0.95), RED = hex('#E0333B', 0.92), DARK = hex('#B3202C', 0.9), WHITE = hex('#F7F8FA', 0.86), NAVY = hex('#24386B', 0.95), BLACK = hex('#14161D', 0.95), INK = hex('#0E1738', 0.95);
const mix1 = (a: number, b: number, t: number): [number, number][] => [[a, 1 - t], [b, t]], ip = (a: readonly number[], v: number) => { const q = clamp(v) * (a.length - 1), i = Math.min(a.length - 2, q | 0); return a[i]! + (a[i + 1]! - a[i]!) * (q - i); };

/** 十七岁的阿浪。静止姿势：直立垂手，面朝 -z，脚底 y=0 */
export function alangMesh(det: number): Mesher {
  const k = new Kit('alang', det), m = k.m, n = (x: number) => Math.max(4, Math.round(x * det)), skin = paint(K.SKIN, SK, 0.5);
  // ── 腿：藏青及膝短裤，光小腿，拖鞋 ──
  const legW = (s: number): SkinFn => { const th = s < 0 ? B.thL : B.thR; return (_x, y) => (y > 0.76 ? mix1(th, B.pelvis, smooth(0.78, 0.93, y)) : y > 0.3 ? mix1(th + 1, th, smooth(0.4, 0.54, y)) : mix1(th + 2, th + 1, smooth(0.07, 0.15, y))); };
  for (const s of [-1, 1] as const) {
    m.skin = legW(s); m.use(skin); const X = s * 0.126, ft = s < 0 ? B.ftL : B.ftR;
    m.tube([[s * 0.116, 0.56, -0.004], [s * 0.118, 0.47, -0.008], [s * 0.12, 0.4, 0.004], [s * 0.121, 0.31, 0.012], [s * 0.123, 0.2, 0.008], [s * 0.125, 0.11, 0.002], [s * 0.126, 0.06, 0.002]], (t) => ip([0.064, 0.062, 0.058, 0.062, 0.052, 0.042, 0.042], t), n(10), { caps: false });
    m.use(FB(NAVY, 0.85)); m.tube([[s * 0.056, 0.985, 0.002], [s * 0.086, 0.9, 0.002], [s * 0.102, 0.8, 0], [s * 0.11, 0.69, -0.004], [s * 0.116, 0.58, -0.006], [s * 0.118, 0.5, -0.006], [s * 0.118, 0.44, -0.004]], (t) => ip([0.1, 0.122, 0.124, 0.118, 0.112, 0.112, 0.118], t) * (1 + 0.025 * Math.sin(t * 31 + s)), n(13), { uvs: [1, 0.6], tint: (t) => 0.9 + 0.14 * Math.sin(t * 23 + s), caps: false });
    m.use(FB(mulc(NAVY, 0.5), 0.9)); m.tube([[s * 0.118, 0.5, -0.006], [s * 0.118, 0.442, -0.004]], 0.108, n(12)); m.use(FB(mulc(NAVY, 1.7), 0.85)); m.tube([[s * 0.118, 0.468, -0.005], [s * 0.118, 0.436, -0.004]], 0.1215, n(13), { caps: false }); // 裤口翻边，里头是暗的
    // 光脚，五个圆脚趾
    m.skin = () => [[ft, 1]]; m.use(skin); m.sweep([[X, 0.075, 0.072], [X, 0.088, 0.04], [X, 0.092, -0.01], [X * 1.02, 0.08, -0.07], [X * 1.04, 0.066, -0.13], [X * 1.05, 0.058, -0.165]], circ(1, n(10)), { up: [0, 1, 0], scale: (t) => [ip([0.03, 0.046, 0.05, 0.056, 0.062, 0.05], t), ip([0.03, 0.045, 0.05, 0.04, 0.028, 0.018], t)] });
    for (let i = 0; i < 4; i++) k.go(X * 1.05 + s * (-0.042 + i * 0.028), 0.055, -0.176 + i * 0.009, () => m.ball(i ? 0.0155 : 0.021, 0.017, i ? 0.021 : 0.026, 7, 5));
    // 藏青拖鞋，脚背一道宽带，带上一条黄杠
    const sole = Array.from({ length: 16 }, (_, i): [number, number] => { const a = (i / 16) * 6.2832, y = Math.sin(a) * 0.168; return [Math.cos(a) * (0.066 + 0.016 * clamp(-y * 9 + 0.2)), y]; }); k.go(X * 1.03, 0, -0.055, () => { m.use(RB(mulc(NAVY, 0.7), 0.7)); k.go(0, 0.014, 0, () => m.with(xf(0, 0, 0, Math.PI / 2), () => m.slab(sole, 0.028))); m.use(PL(mulc(NAVY, 1.5), 0.6)); k.go(0, 0.034, 0, () => m.with(xf(0, 0, 0, Math.PI / 2, 0, 0, [0.97, 0.98, 1]), () => m.slab(sole, 0.014))); });
    const arch = (z: number, r: number, h: number): V3[] => Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (i / 8); return [X * 1.035 - Math.cos(a) * r, 0.034 + Math.sin(a) * h, z + 0.014 * Math.sin(a)]; }); m.use(PL(NAVY, 0.55, 0.2)); m.sweep(arch(-0.085, 0.073, 0.076), rect(0.014, 0.092, 0.005), { up: [0, 0, -1] }); m.use(PL(YEL, 0.5, 0.2)); m.sweep(arch(-0.087, 0.0785, 0.0815), rect(0.009, 0.032, 0.003), { up: [0, 0, -1] });
  }
  // ── 身子：白背心，外头敞着的红马甲 ──
  const ys = [0.86, 0.92, 0.98, 1.05, 1.12, 1.2, 1.28, 1.34, 1.385, 1.42, 1.45], rx = [0.15, 0.152, 0.146, 0.14, 0.146, 0.16, 0.172, 0.168, 0.132, 0.078, 0.056], rz = [0.116, 0.116, 0.11, 0.104, 0.108, 0.118, 0.124, 0.114, 0.09, 0.066, 0.054];
  const vy = (y: number) => { let i = 0; while (i < ys.length - 2 && y > ys[i + 1]!) i++; return clamp((i + (y - ys[i]!) / (ys[i + 1]! - ys[i]!)) / (ys.length - 1)); }, body = (y: number, a: number, o = 0): V3 => { const v = vy(y); return [(ip(rx, v) + o) * Math.sin(a), y, (ip(rz, v) + o) * Math.cos(a) + 0.006]; }; // a=0 在背后，π 在胸前
  const torsoW: SkinFn = (_x, y) => { if (y > 1.38) return mix1(B.chest, B.head, smooth(1.41, 1.5, y) * 0.3); const c = smooth(1.02, 1.2, y), p = smooth(1.0, 0.9, y); return [[B.chest, c + 1e-3], [B.spine, (1 - c) * (1 - p)], [B.pelvis, (1 - c) * p]]; };
  m.skin = torsoW; m.use(skin); m.grid(n(22), 5, (u, v) => body(1.2 + 0.25 * v, u * 6.2832), { wrapU: true });
  const neck = (a: number) => { const f = Math.abs(Math.sin(a)); return 1.3 + 0.085 * smooth(0.25, 0.62, f) - 0.14 * smooth(0.72, 0.98, f) - (Math.cos(a) < 0 ? 0.02 : 0) * smooth(0.5, 0.1, f); }; /* 领口前后开得低，两根肩带，腋下挖空 */ m.use(FB(WHITE, 0.75)); m.grid(n(30), 9, (u, v) => { const a = u * 6.2832; return body(0.885 + (neck(a) - 0.885) * v, a, 0.006 + 0.004 * Math.sin(a * 7 + v * 9) * (1 - v)); }, { wrapU: true, tint: (u, v) => 0.95 + 0.05 * Math.sin(u * 40 + v * 7) });
  m.use(PL(BLACK, 0.5)); m.sweep(Array.from({ length: n(20) + 1 }, (_, i) => body(0.905, (i / n(20)) * 6.2832, 0.012)), rect(0.012, 0.03), { closed: true, up: [0, 1, 0] }); m.use(PL(YEL, 0.35, 0.6)); k.go(0, 0.905, -0.122, () => m.rbox(0.05, 0.036, 0.012, 0.004)); // 腰带
  const vestW: SkinFn = (x, y, z) => { const t = torsoW(x, y, z, 0, 0), h = smooth(1.08, 0.94, y) * 0.55; if (h < 0.01) return t; const q = (((Math.atan2(x / 0.19, z / 0.14) + 6.2832) % 6.2832) / 6.2832) * NHEM, i = Math.floor(q) % NHEM, f = q - Math.floor(q); return [[B.hem + i, h * (1 - f)], [B.hem + ((i + 1) % NHEM), h * f], [B.chest, (1 - h) * 0.4], [B.spine, (1 - h) * 0.6]]; };
  void HEM_Y; m.skin = vestW; const gap = (y: number) => 0.5 + 0.28 * smooth(1.3, 0.95, y) + 0.1 * smooth(1.3, 1.42, y), out = (y: number) => 0.021 + 0.03 * smooth(1.1, 0.93, y) + 0.012 * smooth(1.24, 1.36, y), vest = (y: number, t: number, o = 0) => body(y, Math.PI + gap(y) + (6.2832 - 2 * gap(y)) * t, out(y) + o + 0.004 * Math.sin(t * 26 + y * 9));
  const V0 = 0.93, V1 = 1.415; m.use(FB(RED, 0.7)); m.grid(n(30), 9, (u, v) => vest(V0 + (V1 - V0) * v, u), { tint: (u, v) => 0.93 + 0.09 * Math.sin(u * 34 + v * 8) });
  m.use(FB(DARK, 0.7)); const edge = (t: number) => Array.from({ length: 9 }, (_, i) => vest(V0 + (V1 - V0) * (i / 8), t, 0.002)); for (const t of [0, 1]) m.tube(edge(t), 0.0095, 5); m.tube(Array.from({ length: n(26) + 1 }, (_, i) => vest(V0, i / n(26), 0.002)), 0.011, 5); // 门襟、下摆滚边
  m.use(FB(mulc(RED, 0.86), 0.7)); for (const s of [-1, 1]) { const p = body(1.06, Math.PI + s * 1.05, 0.045); k.go(p[0], p[1], p[2], () => { m.rbox(0.085, 0.085, 0.02, 0.008); m.use(FB(DARK, 0.7)); k.go(0, 0.034, -0.008, () => m.rbox(0.09, 0.026, 0.014, 0.005)); m.use(FB(mulc(RED, 0.86), 0.7)); }, -s * 0.95); } // 两只口袋
  for (const s of [-1, 1]) { m.use(FB(DARK, 0.7)); m.with(xf(s * 0.158, 1.318, 0.002, 0, 0, s * 0.3), () => m.tube(Array.from({ length: n(14) + 1 }, (_, i): V3 => { const a = (i / n(14)) * 6.2832; return [0, Math.cos(a) * 0.086, Math.sin(a) * 0.074]; }), 0.014, 5, { closed: true, up: [1, 0, 0] })); } // 袖窿
  { // 立领：后头高高立着，两只领尖往外翻
    const ring = (u: number, v: number, o: number): V3 => { const a = Math.PI + 0.62 + (6.2832 - 1.24) * u, c = Math.cos(a), f = smooth(0.1, -0.9, c), r = 0.083 + 0.052 * v + 0.03 * v * f + o; return [r * Math.sin(a) * 1.1, 1.396 + (0.108 - 0.045 * f) * v, r * c * 0.95 + 0.004]; }; m.use(FB(RED, 0.7)); m.grid(n(20), 3, (u, v) => ring(u, v, 0)); m.use(FB(DARK, 0.7)); m.grid(n(20), 2, (u, v) => ring(u, v, -0.008), { flip: true }); m.tube(Array.from({ length: n(20) + 1 }, (_, i) => ring(i / n(20), 1, -0.003)), 0.0085, 5);
    for (const s of [-1, 1]) { m.use(FB(mulc(RED, 1.12), 0.7)); const q = (t: number, y: number, o: number): V3 => { const p = vest(y, s > 0 ? t : 1 - t, o); return p; }; m.grid(4, 4, (u, v) => q(0.012 + 0.15 * u * (1 - 0.75 * v), 1.405 - 0.2 * v, 0.016 + 0.012 * Math.sin(u * Math.PI)), { flip: s > 0 }); m.grid(4, 4, (u, v) => q(0.012 + 0.15 * u * (1 - 0.75 * v), 1.405 - 0.2 * v, 0.008), { flip: s < 0 }); }
  }
  m.skin = torsoW; m.use(PL(BLACK, 0.6)); m.tube(curve([[-0.06, 1.425, -0.01], [-0.05, 1.37, -0.095], [0, 1.285, -0.132], [0.05, 1.37, -0.095], [0.06, 1.425, -0.01]], n(12)), 0.0055, 5); m.use(PL(WHITE, 0.4, 0.6)); m.with(xf(0, 1.27, -0.136), () => m.ball(0.011, 0.017, 0.007, 7, 5)); // 脖子上一根黑绳
  // ── 胳膊：光肩膀，黑手袖从肘上到手腕 ──
  for (const s of [-1, 1] as const) {
    const ua = s < 0 ? B.uaL : B.uaR, fa = ua + 1, ha = ua + 2, armW: SkinFn = (x, y) => (y > 1.27 ? mix1(ua, B.chest, smooth(1.3, 1.4, y) * (Math.abs(x) < 0.18 ? 0.7 : 0.2)) : y > 0.96 ? mix1(fa, ua, smooth(1.03, 1.13, y)) : mix1(ha, fa, smooth(0.82, 0.87, y))); m.skin = armW; m.use(skin);
    m.tube(curve([[s * 0.125, 1.378, 0.002], [s * 0.168, 1.366, 0.001], [s * 0.193, 1.325, 0], [s * 0.2, 1.26, 0], [s * 0.202, 1.12, 0.002]], n(9)), (t) => ip([0.036, 0.052, 0.06, 0.057, 0.052, 0.05, 0.049], t), n(11), { caps: false });
    m.use(FB(BLACK, 0.75)); m.tube([[s * 0.2015, 1.175, 0.001], [s * 0.2, 1.08, 0.004], [s * 0.204, 1.0, 0], [s * 0.208, 0.92, 0], [s * 0.21, 0.845, 0]], (t) => ip([0.057, 0.053, 0.055, 0.047, 0.04], t), n(11), { caps: false, tint: (t) => 0.9 + 0.3 * Math.sin(t * 33) ** 2 }); m.use(FB(mulc(NAVY, 1.5), 0.7)); m.tube([[s * 0.2015, 1.182, 0.001], [s * 0.2012, 1.162, 0.001]], 0.0585, n(11));
    m.use(skin); m.tube([[s * 0.21, 0.87, 0], [s * 0.21, 0.83, 0], [s * 0.211, 0.8, 0]], 0.033, n(9)); m.skin = () => [[ha, 1]]; const G = 1.28, h = (x: number, y: number, z: number): V3 => [s * (0.21 + x * G), 0.83 + y * G, z * G]; // 虚握，握轴沿 z，虎口朝 -z
    m.with(xf(s * (0.21 + 0.012 * G), 0.83 - 0.047 * G, 0, 0, 0, s * 0.12), () => m.ball(0.019 * G, 0.045 * G, 0.041 * G, n(10), n(8)));
    for (let i = 0; i < 4; i++) { const z = -0.032 + i * 0.0215, q = [1, 1.08, 1.02, 0.86][i]!; m.tube(curve([h(0.02, -0.055, z), h(0.0265, -0.085, z), h(0.012, -0.085 - 0.029 * q, z), h(-0.014 * q, -0.105, z), h(-0.021, -0.08, z), h(-0.012, -0.066, z)], det < 1 ? 5 : 7), (t) => (0.0124 - 0.002 * t) * G, 5); }
    m.tube(curve([h(0.006, -0.035, -0.034), h(-0.018, -0.056, -0.05), h(-0.027, -0.08, -0.05), h(-0.016, -0.101, -0.043)], 5), (t) => (0.0138 - 0.003 * t) * G, 6);
  }
  head(k, det); m.skin = null; m.bakeAO(0.026, 0.28, 1e9, 0.8); return m;
}

/** 头比真人大一成多，三十米外靠它认人：藏青刺猬头全往后倒，额前一撮浅黄，黄头带系在右后边、飘两截尾巴 */
function head(k: Kit, det: number) {
  const m = k.m, n = (x: number) => Math.max(4, Math.round(x * det)), Y = 1.592, SZ = 1.2, g2 = (x: number, y: number, x0: number, y0: number, a: number, b: number) => Math.exp(-(((x - x0) / a) ** 2) - ((y - y0) / b) ** 2), on: SkinFn = () => [[B.head, 1]];
  m.skin = (_x, y) => mix1(B.chest, B.head, smooth(1.4, 1.48, y)); m.use(paint(K.SKIN, SK, 0.5)); m.tube([[0, 1.37, 0.014], [0, 1.44, 0.01], [0, 1.54, 0]], 0.053, n(11), { caps: false }); m.skin = on;
  m.with(xf(0, 1.455 * (1 - SZ), 0, 0, 0, 0, SZ), () => {
    const skull = (d: V3): V3 => { const x = d[0] * 0.108 * (1 - 0.34 * smooth(0.0, 1, -d[1])), y = d[1] * 0.132; let z = d[2] * (d[2] < 0 ? 0.112 : 0.118); if (d[2] < 0.2) { const f = smooth(0.2, -0.5, d[2]); z -= f * (0.021 * g2(x, y, 0, -0.03, 0.012, 0.015) + 0.009 * g2(x, y, 0, -0.108, 0.03, 0.024) + 0.004 * g2(x, y, 0, -0.066, 0.03, 0.014)) - f * 0.006 * (g2(x, y, 0.045, 0.004, 0.026, 0.026) + g2(x, y, -0.045, 0.004, 0.026, 0.026)); } return [x, Y + y, z]; };
    const dir = (u: number, v: number): V3 => { const a = u * 6.2832, b = (v - 0.5) * Math.PI; return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)]; }, blush = mixc(SK, [0.8, 0.14, 0.08], 0.4);
    m.use(paint(K.SKIN, SK, 0.48)); m.grid(n(28), n(20), (u, v) => skull(dir(u, v)), { wrapU: true, col: (u, v) => { const d = dir(u, v), p = skull(d), y = p[1] - Y; return d[2] > 0 ? SK : mixc(SK, blush, 0.7 * (g2(Math.abs(p[0]), y, 0.066, -0.042, 0.022, 0.016) + 0.7 * g2(p[0], y, 0, -0.03, 0.013, 0.012))); } });
    /** 脸上 (x, y) 那一点的皮面在哪 */
    const face = (x: number, y: number, o: number): V3 => { let dx = x / 0.1, dy = y / 0.132; for (let i = 0; i < 3; i++) { const p = skull([dx, dy, -Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy))]); dx += (x - p[0]) / 0.1; dy += (y - (p[1] - Y)) / 0.132; } const p = skull([dx, dy, -Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy))]); return [x, Y + y, p[2] - o]; };
    /** 贴在脸上的一片：上沿、下沿两条线之间 */
    const patch = (x0: number, x1: number, top: (t: number) => number, low: (t: number) => number, o: number, nu = 10, nv = 2, tilt = 0) => m.grid(nu, nv, (u, v) => { const x = x0 + (x1 - x0) * u; return face(x, low(u) + (top(u) - low(u)) * v + tilt * (x - (x0 + x1) / 2), o); }, { flip: true });
    for (const s of [-1, 1]) { // 眼：白底、金瞳、黑仁、一点光；粗眉毛里头低外头高，一脸不服气
      const ex = s * 0.0445, e = face(ex, 0.002, 0); m.use(paint(K.SKIN, [0.97, 0.96, 0.95], 0.3)); k.go(e[0], e[1], e[2] + 0.0015, () => m.ball(0.0265, 0.0245, 0.0085, 12, 8), s * -0.34); m.use(PL(hex('#E89A10', 0.95), 0.3, 0.6)); k.go(e[0] - s * 0.004, e[1] - 0.001, e[2] - 0.0042, () => m.ball(0.0172, 0.0205, 0.0065, 12, 8), s * -0.34); m.use(PL([0.03, 0.012, 0.01], 0.3, 0.6)); k.go(e[0] - s * 0.0045, e[1] - 0.001, e[2] - 0.0085, () => m.ball(0.0088, 0.0115, 0.0042, 10, 7), s * -0.34); m.use(GL([1, 1, 1], 0.16, GM.ON)); k.go(e[0] - s * 0.0045 + 0.006, e[1] + 0.009, e[2] - 0.0115, () => m.ball(0.0048, 0.0054, 0.002, 7, 5));
      m.use(paint(K.HAIR, INK, 0.6)); m.tube(curve([face(s * 0.0165, 0.0165, 0.004), face(s * 0.042, 0.0275, 0.0075), face(s * 0.071, 0.026, 0.004), face(s * 0.079, 0.018, 0.002)], 7), (t) => 0.0068 * (1 - 0.45 * t), 5); /* 上眼皮 */ m.use(paint(K.HAIR, HAIR, 0.6)); m.tube(curve([face(s * 0.012, 0.034, 0.005), face(s * 0.042, 0.0525, 0.006), face(s * 0.082, 0.058, 0.003)], 7), (t) => 0.0112 * (1.05 - 0.75 * t), 6);
      m.use(paint(K.SKIN, SK, 0.5)); k.go(s * 0.108, Y - 0.014, 0.014, () => m.ball(0.013, 0.033, 0.023, 8, 7), s * 0.3); m.use(paint(K.SKIN, mixc(SK, [0.6, 0.12, 0.06], 0.35), 0.6)); k.go(s * 0.117, Y - 0.014, 0.01, () => m.ball(0.006, 0.02, 0.012, 7, 5), s * 0.3);
    }
    // 咧着嘴笑：一排白牙，一边嘴角挑得高
    const top = (t: number) => -0.066 + 0.016 * (2 * t - 1) ** 2 + 0.005 * t, low = (t: number) => -0.066 - 0.026 * (1 - (2 * t - 1) ** 2) + 0.017 * (2 * t - 1) ** 2 + 0.005 * t; m.use(PL([0.3, 0.03, 0.03], 0.6)); patch(-0.037, 0.041, (t) => top(t) + 0.0035, (t) => low(t) - 0.0035, 0.0022, 12, 2); m.use(PL([0.95, 0.95, 0.93], 0.3, 0.4)); patch(-0.033, 0.037, (t) => top(t) - 0.001, (t) => low(t) + 0.002, 0.0048, 12, 2);
    m.use(PL(WHITE, 0.7)); patch(-0.034, 0.034, () => -0.0065, () => -0.0215, 0.0052, 12, 2, -0.16); m.use(PL(hex('#E9D9B8'), 0.8)); patch(-0.01, 0.01, () => -0.008, () => -0.02, 0.0064, 4, 1, -0.16); // 鼻梁上一条胶布
    // ── 头发 ──
    const cap = (d: V3, grow: number): V3 => { const f = smooth(0.12, -0.12, d[2] - 0.05 + Math.max(0, d[1] - 0.5) * 2.2), lo = smooth(-0.3, -0.5, d[1]), q = 1 + grow * (1 - Math.max(f, lo)) - 0.1 * Math.max(f, lo), p = skull(d); return [p[0] * q, Y + (p[1] - Y) * q, p[2] * q + 0.002]; }; m.use(paint(K.HAIR, HAIR, 0.5)); m.grid(n(24), n(13), (u, v) => cap(dir(u, v), 0.13), { wrapU: true, uv: (u, v) => [v * 0.4, u * 0.7] });
    const at = (az: number, el: number, r: number): V3 => [Math.cos(el) * Math.sin(az) * 0.108 * r, Y + Math.sin(el) * 0.132 * r, Math.cos(el) * Math.cos(az) * 0.116 * r];
    /** 一根刺：从头皮往外、往后、往上甩，尖上再翘一点。根子扁宽，尖子细 */
    const spike = (az: number, el: number, len: number, r: number, col: RGB, back = 0.75, rise = 0.25, lift = 0.16) => { const a = at(az, el, 0.94), o: V3 = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)], d: V3 = [o[0] * 0.8, o[1] * 0.75 + rise, o[2] * 0.8 + back], l = Math.hypot(...d); d.forEach((v, i) => (d[i as 0] = v / l)); const b: V3 = [a[0] + d[0] * len * 0.5 + o[0] * 0.02, a[1] + d[1] * len * 0.5 + o[1] * 0.02, a[2] + d[2] * len * 0.5 + o[2] * 0.02], c: V3 = [a[0] + d[0] * len, a[1] + d[1] * len + lift * len, a[2] + d[2] * len]; m.use(paint(K.HAIR, col, 0.45)); m.tube(curve([a, b, c], n(5)), (t) => r * (1.06 - 1.02 * Math.pow(t, 1.35)), n(6), { uvs: [1, 0.3], caps: false }); };
    const H2 = mulc(HAIR, 1.6), H3 = mulc(HAIR, 0.62), P = Math.PI;
    for (const [az, el, len, r, c] of [[P - 1.15, 0.78, 0.19, 0.05, 0], [P + 1.15, 0.78, 0.19, 0.05, 1], [P - 0.75, 0.95, 0.2, 0.056, 1], [P + 0.8, 0.95, 0.2, 0.056, 0], [0.9, 1.05, 0.2, 0.056, 0], [-0.9, 1.05, 0.2, 0.056, 1], [0, 1.25, 0.2, 0.058, 0], [0.5, 0.68, 0.2, 0.054, 1], [-0.5, 0.68, 0.2, 0.054, 0], [1.25, 0.5, 0.18, 0.05, 2], [-1.25, 0.5, 0.18, 0.05, 0], [0, 0.5, 0.19, 0.054, 2], [1.55, 0.72, 0.17, 0.046, 1], [-1.55, 0.72, 0.17, 0.046, 2]] as const) spike(az, el, len, r, c === 1 ? H2 : c === 2 ? H3 : HAIR, 1.0, 0.16, 0.26);
    /** 一绺：从头带上沿起，贴着头顶往后卷过去，到后脑勺上翘出一个尖 */
    const lock = (az: number, lean: number, col: RGB, r: number, h: number, l = 1) => { m.use(paint(K.HAIR, col, 0.45)); const a = at(P + az, 0.7, 1.02), b = at(P + az * 1.1 + lean * 0.3, 0.92, 1.24 + h), c = at(P + az * 1.5 + lean * 0.8, 1.24, 1.4 + h); m.tube(curve([a, b, c, [c[0] + lean * 0.16 * l + az * 0.03, c[1] + 0.05 * l, c[2] + 0.09 * l]], n(7)), (t) => r * (0.82 + 0.9 * t - 1.7 * t * t), n(6), { uvs: [1, 0.3], caps: false }); };
    lock(-0.95, -0.35, HAIR, 0.046, 0.0, 1.1); lock(1.05, 0.35, HAIR, 0.046, 0.0, 1.1); lock(-0.5, -0.25, H2, 0.046, 0.08, 1.2); lock(0.72, 0.3, H2, 0.044, 0.06, 1.2); // 两边藏青，当中偏左那三绺浅黄
    lock(-0.16, -0.15, PALE, 0.04, 0.12, 1.3); lock(0.12, 0.05, mulc(PALE, 0.9), 0.038, 0.2, 1.7); lock(0.4, 0.3, PALE, 0.038, 0.12, 1.4);
    for (const [az, el, len, r] of [[0.15, -0.12, 0.12, 0.042], [0.62, -0.1, 0.12, 0.04], [-0.35, -0.12, 0.12, 0.042], [-0.8, -0.08, 0.11, 0.038], [1.15, 0.0, 0.1, 0.034], [-1.2, 0.0, 0.1, 0.034]] as const) spike(az, el, len, r, H3, 0.5, -0.5, -0.1); // 头带底下、后脖颈上的一圈碎发
    for (const s of [-1, 1]) { m.use(paint(K.HAIR, HAIR, 0.45)); m.tube(curve([[s * 0.1, Y + 0.05, -0.05], [s * 0.114, Y + 0.004, -0.052], [s * 0.1, Y - 0.05, -0.058]], 5), (t) => 0.019 * (1.05 - t), 5); } // 鬓角
    m.use(paint(K.HAIR, PALE, 0.45)); for (const [x, l] of [[0.026, 0.05], [-0.014, 0.034]] as const) m.tube(curve([[x, Y + 0.112, -0.08], [x + 0.02, Y + 0.108, -0.128], [x + 0.034, Y + 0.1 - l, -0.13]], 5), (t) => 0.02 * (1.05 - t), 5);
    // ── 黄头带：系歪了，左边高右边低；结在右后边 ──
    const N = n(26), band = (i: number, o = 0): V3 => { const a = (i / N) * 6.2832, f = smooth(0.3, -0.6, Math.cos(a)), r = 1.145 - 0.085 * f + o; return [Math.sin(a) * 0.108 * r, Y + 0.05 + 0.024 * f - 0.016 * Math.sin(a), Math.cos(a) * 0.117 * r]; }; m.use(FB(YEL, 0.7)); m.sweep(Array.from({ length: N + 1 }, (_, i) => band(i)), rect(0.011, 0.038, 0.004), { closed: true, up: [0, 1, 0], tint: (t) => 0.96 + 0.05 * Math.sin(t * 60) });
    const q = band(N * 0.1, 0.05); k.go(q[0], q[1], q[2], () => m.ball(0.024, 0.021, 0.018, 8, 6)); // 结
    const pin: V3 = [q[0], 1.455 * (1 - SZ) + q[1] * SZ, q[2] * SZ]; m.skin = (x, y, z) => mix1(B.head, B.tail, smooth(0.015, 0.1, Math.hypot(x - pin[0] * SZ, y - pin[1], z - pin[2]))); // 两截尾巴挂在软骨头上：风一吹、船一跑就飘
    for (const [sx, l, w] of [[0.05, 0.3, 0.05], [-0.035, 0.25, 0.046]] as const) m.sweep(curve([[q[0], q[1], q[2] + 0.006], [q[0] + sx * 0.5, q[1] - l * 0.2, q[2] + l * 0.3], [q[0] + sx, q[1] - l * 0.55, q[2] + l * 0.52], [q[0] + sx * 1.3, q[1] - l * 0.98, q[2] + l * 0.66]], n(8)), rect(w, 0.006, 0.002), { up: [0, 0.6, 1], scale: (t) => [0.45 + 0.85 * smooth(0, 0.5, t) - 0.75 * smooth(0.86, 1, t), 1], tint: (t) => 0.94 + 0.1 * Math.sin(t * 15) }); m.skin = on;
  });
}

const geos = new Map<number, THREE.BufferGeometry>();
/** 换过衣裳的身子：画质一换，船那边会把人重造一遍，认出来就再套一次。平时每帧只比一个指针 */
const PALM = new THREE.Vector3();
export class Hero {
  /** 原来那具身子（28 根骨头）；五岁那具 */ body: THREE.SkinnedMesh | null = null; readonly kid: Kid; /** 光着的竿和轮子两张网格，人空着手时藏起来 */ private gear: THREE.Object3D[] = []; tris = 0;
  constructor(private st: Stage) { this.kid = new Kid(st); }
  /** 每帧叫。small：这会儿是五岁；rod：竿拿在手里 */
  wear(small: boolean, rod: boolean, seen = true) {
    const b = this.body; if (!b?.parent?.parent || b.geometry !== geos.get(this.det)) this.find(); if (this.body) this.body.visible = seen && !small; this.kid.show(seen && small); for (const o of this.gear) o.visible = rod;
  }
  private det = 1;
  private find() {
    const o = this.st.boat.object; this.body = null; o.traverse((q) => { const s = q as THREE.SkinnedMesh; if (s.isSkinnedMesh && s.skeleton.bones.length === 28) this.body = s; }); this.gear = o.children.filter((q) => (q as THREE.Mesh).isMesh && q.userData.cast === 'near'); const b = this.body as THREE.SkinnedMesh | null; if (!b) return;
    const det = (this.det = DET[this.st.engine.q.level]); let g = geos.get(det); if (!g) { const m = alangMesh(det); geos.set(det, (g = m.build())); } this.tris = g.index!.count / 3; if (b.geometry !== g) { b.geometry.dispose(); b.geometry = g; }
  }
  /** 掌心这一帧在世界里哪儿：s 左手 -1 右手 1。五岁那具的手也摆在这儿 */
  palmAt(s: 1 | -1, o: THREE.Vector3) { const m = this.bone(s < 0 ? B.haL : B.haR); return m ? o.set(0, -0.11, 0).applyMatrix4(m) : o; }
  /** 掌心那儿立一副坐标：原点掌心，y 指头，z 手心（跟 who/puppet.ts 一个规矩） */
  palmFrame(s: 1 | -1, o: THREE.Matrix4) { const m = this.bone(s < 0 ? B.haL : B.haR); if (!m) return o; const e = m.elements, q = o.elements; for (let i = 0; i < 3; i++) { q[i] = -s * e[8 + i]!; q[4 + i] = -e[4 + i]!; q[8 + i] = -s * e[i]!; } this.palmAt(s, PALM); return o.setPosition(PALM); }
  /** 某根骨头这一帧在哪（世界矩阵） */
  bone(i: number) { return this.body?.skeleton.bones[i]?.matrixWorld ?? null; }
}

// ───── 五岁 ─────
/** 模型里没有膝盖和腰，这里照高度分一分，腿才蹲得下去。关节号 */
const J = { hips: 0, chest: 1, head: 2, uaL: 3, faL: 4, uaR: 5, faR: 6, thL: 7, shL: 8, thR: 9, shR: 10, ftL: 11, ftR: 12, slR: 13 } as const, NJ = 14;
/** 大人的肩膀比他的高多少：竿和手都从肩膀量起，所以把大人那副骨架往下沉这么多，手就正好落在他够得着的地方 */
const DROP = 0.78, SMALL = 0.45;
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
export class Kid {
  mesh: THREE.SkinnedMesh | null = null; /** 右脚那只拖鞋还在不在 */ slipper = true; private j: THREE.Bone[] = []; private at: THREE.Vector3[] = []; private on = false; tris = 0;
  private a = V(); private b = V(); private c = V(); private x = V(); private y = V(); private z = V(); private p = V(); private qc = Q(); private qp = Q(); private qh = Q(); private q = Q(); private m = new THREE.Matrix4(); private m2 = new THREE.Matrix4(); private s = V(); private e = V(); private pole = V(); private chest = V(); private hips = V(); private tail = V(); private tailV = V();
  constructor(private st: Stage) { void model('kid_alang').then((g) => { if (g) this.build(g.names, g.rest, g.geo); }); }
  show(k: boolean) { this.on = k; if (this.mesh) this.mesh.visible = k; }
  private build(names: string[], rest: THREE.Matrix4[], src: THREE.BufferGeometry) {
    const where = (n: string) => { const i = names.indexOf(n), v = V(); return i < 0 ? v : v.setFromMatrixPosition(rest[i]!); }, mid = (n: string) => where(n), A = this.at = Array.from({ length: NJ }, V); A[J.hips]!.copy(mid('Hips')); A[J.chest]!.copy(A[J.hips]!).add(this.a.set(0, 0.09, 0)); A[J.head]!.copy(mid('Head')); for (const [s, u, f, t, h, o] of [['L', J.uaL, J.faL, J.thL, J.shL, J.ftL], ['R', J.uaR, J.faR, J.thR, J.shR, J.ftR]] as const) { A[u]!.copy(mid('Arm' + s)); A[f]!.copy(mid('Fore' + s)); A[t]!.copy(mid('Leg' + s)); A[o]!.copy(mid('Slipper' + s)); A[h]!.lerpVectors(A[t]!, A[o]!, 0.5); } A[J.slR]!.copy(A[J.ftR]!);
    const g = src.clone(), P = g.attributes.position!, I = g.attributes.skinIndex!, n = P.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), put = (i: number, a: number, b = 0, t = 0) => { si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = 1 - t; sw[i * 4 + 1] = t; }, hip = A[J.hips]!.y;
    for (let i = 0; i < n; i++) {
      const w = names[I.getX(i)] ?? '', y = P.getY(i), L = w.endsWith('L'); if (w === 'Head') put(i, J.head); else if (w.startsWith('Arm')) put(i, L ? J.uaL : J.uaR); else if (w.startsWith('Fore')) put(i, L ? J.faL : J.faR, L ? J.uaL : J.uaR, smooth(A[J.faL]!.y - 0.012, A[J.faL]!.y + 0.03, y) * 0.5); else if (w === 'SlipperR') put(i, J.slR); else if (w === 'SlipperL') put(i, J.ftL);
      else if (w.startsWith('Leg')) { const th = L ? J.thL : J.thR, sh = th + 1, ft = L ? J.ftL : J.ftR, kn = A[sh]!.y; if (y > kn - 0.05) { const t = smooth(kn - 0.035, kn + 0.035, y); put(i, sh, th, t); } else put(i, ft, sh, smooth(0.05, 0.085, y)); } else put(i, J.hips, J.chest, smooth(hip + 0.05, hip + 0.13, y)); }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); this.tris = g.index!.count / 3;
    this.j = A.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; }); const one = this.j.map(() => new THREE.Matrix4()); this.mesh = skinned(g, matte(), new THREE.Skeleton(this.j, one)); this.mesh.frustumCulled = false; this.mesh.userData.cast = 'near'; this.mesh.visible = this.on; this.mesh.name = 'kid'; this.st.engine.scene.add(this.mesh); // 骨头不进场景树：矩阵每帧直接写世界坐标，逆矩阵并在里头了
  }
  /** 叫船那边摆人之前：把大人的架势缩到他的个头。o 是他踩着（坐着）的那一点，不给就当站在甲板上、两脚正中 */
  shrink(G: AnglerRig, o?: THREE.Vector3) {
    const p = G.p as Record<string, number>, L = G.footL, R = G.footR, y = o ? o.y : 0.35, x = o ? o.x : (L.x + R.x) / 2, z = o ? o.z : (L.z + R.z) / 2; for (const f of [L, R]) { f.x = x + (f.x - x) * 0.5; f.z = z + (f.z - z) * 0.5; f.y = y + (f.y - y) * 0.5; }
    G.hip.x = x + (G.hip.x - x) * SMALL; G.hip.z = z + (G.hip.z - z) * SMALL; G.hip.y = y + 0.79 - DROP + 0.13 + (G.hip.y - y - 0.79) * SMALL; for (const k of ['gx', 'gy', 'gz', 'lx', 'ly', 'lz', 'rx', 'rY', 'rz']) p[k]! *= 0.5; p.hp! *= 0.6; p.sp! *= 0.7; p.ls = Math.min(p.ls!, p.rs! + 0.18);
  }
  /** 一节骨头：静止时从 p0 指向 p1，现在从 a 指向 b；pole 是关节朝哪边鼓，zs 静止时那一边是 +z 还是 -z */
  private seg(i: number, p1: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, pole: THREE.Vector3, zs: number) {
    const p0 = this.at[i]!, { x, y, z, m, m2 } = this; y.copy(p0).sub(p1).normalize(); z.set(0, 0, zs).addScaledVector(y, -y.z * zs).normalize(); x.crossVectors(y, z); m.makeBasis(x, y, z).transpose(); y.copy(a).sub(b).normalize(); z.copy(pole).addScaledVector(y, -pole.dot(y)).normalize(); x.crossVectors(y, z); m2.makeBasis(x, y, z).multiply(m); this.write(i, m2, a);
  }
  /** 转到 R、把关节搬到 a：直接写蒙皮要的那个矩阵 */
  private write(i: number, R: THREE.Matrix4, a: THREE.Vector3) { const M = this.j[i]!.matrixWorld.copy(R), o = this.p.copy(this.at[i]!).applyMatrix4(R); M.setPosition(a.x - o.x, a.y - o.y, a.z - o.z); }
  private turn(i: number, q: THREE.Quaternion, a: THREE.Vector3) { this.write(i, this.m.makeRotationFromQuaternion(q), a); }
  /** 两节够过去，够不着就伸直 */
  private limb(u: number, l: number, end: THREE.Vector3, A: THREE.Vector3, T: THREE.Vector3, pole: THREE.Vector3, zs: number) {
    const l1 = this.at[u]!.distanceTo(this.at[l]!), l2 = this.at[l]!.distanceTo(end), d = this.c.copy(T).sub(A); let D = d.length(); d.divideScalar(D || 1); const mx = l1 + l2 - 0.001; if (D > mx) { D = mx; T.copy(A).addScaledVector(d, D); } D = Math.max(D, 0.05); const c = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)), e = this.e.copy(pole).addScaledVector(d, -pole.dot(d)).normalize().multiplyScalar(h).add(A).addScaledVector(d, c);
    this.seg(u, this.at[l]!, A, e, pole, zs); this.seg(l, end, e, T, pole, zs); return T;
  }
  /** 船、人都摆好以后叫（-900 那一下）：读大人骨架这一帧的矩阵，摆他的关节 */
  pose(h: Hero) {
    if (!this.on || !this.mesh) return; const C = h.bone(B.chest), P = h.bone(B.pelvis), H = h.bone(B.head); if (!C || !P || !H) return; const A = this.at, { a, b, s, qc, qp, qh, q, pole } = this; qc.setFromRotationMatrix(C); qp.setFromRotationMatrix(P); qh.setFromRotationMatrix(H); qp.slerp(qc, 0.25);
    if (s.set(0, 1, 0).applyQuaternion(qh).y > 0.3) { const d = Math.asin(Math.max(-1, a.set(0, 0, -1).applyQuaternion(qh).y)) + 0.12; if (d < 0) qh.premultiply(q.setFromAxisAngle(b.crossVectors(a, s.set(0, 1, 0)).normalize(), -0.8 * d)); } // 使劲的时候身子往前趴，他脑袋大，跟着低下去就只剩头顶了：把脸抬起来
    const shy = (A[J.uaL]!.y + A[J.uaR]!.y) / 2, ch = this.chest.set(0, 0.21, 0).applyMatrix4(C).sub(a.set(0, shy - A[J.chest]!.y, 0).applyQuaternion(qc)), hp = this.hips.copy(ch).sub(a.set(0, A[J.chest]!.y - A[J.hips]!.y, 0).applyQuaternion(qp)); this.turn(J.hips, qp, hp); this.turn(J.chest, qc, ch); this.turn(J.head, qh, a.copy(A[J.head]!).sub(A[J.chest]!).applyQuaternion(qc).add(ch));
    for (const k of [-1, 1] as const) {
      const L = k < 0, u = L ? J.uaL : J.uaR, f = L ? J.faL : J.faR, t = L ? J.thL : J.thR, sh = t + 1, ft = L ? J.ftL : J.ftR, W = h.bone(L ? B.haL : B.haR)!, F = h.bone(L ? B.ftL : B.ftR)!;
      s.copy(A[u]!).sub(A[J.chest]!).applyQuaternion(qc).add(ch); a.set(0, -0.09, 0).applyMatrix4(W); pole.set(k * 0.7, -0.75, 0.55).applyQuaternion(qc); b.copy(A[f]!).add(this.tail.set(k * 0.022, -0.118, -0.03)); this.limb(u, f, b, s, a, pole, 1);
      s.copy(A[t]!).sub(A[J.hips]!).applyQuaternion(qp).add(hp); q.setFromRotationMatrix(F); a.setFromMatrixPosition(F).add(pole.set(0, A[ft]!.y - 0.07, 0).applyQuaternion(q)); pole.set(k * 0.25, 0.1, -1).applyQuaternion(q); this.limb(t, sh, A[ft]!, s, a, pole, -1); this.turn(ft, q, a); if (!L) { this.j[J.slR]!.matrixWorld.copy(this.j[ft]!.matrixWorld); if (!this.slipper) this.j[J.slR]!.matrixWorld.makeScale(0, 0, 0); }
    }
    void this.tailV;
  }
}
