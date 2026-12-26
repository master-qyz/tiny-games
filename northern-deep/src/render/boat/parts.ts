// 船上的零碎：灯笼、鱼篓、绳盘、锚、橹、舵、瓦顶……人用过的痕迹都在这里。
import type { RGB } from '../../core/types';
import { K, curve, mixc, mulc, paint, rect, xf, type Mesher, type Paint, type V3 } from './mesh';

export const COL = {
  honey: [0.21, 0.135, 0.075] as RGB, cedar: [0.17, 0.095, 0.052] as RGB, teak: [0.2, 0.125, 0.07] as RGB, dark: [0.058, 0.038, 0.025] as RGB, ink: [0.02, 0.019, 0.019] as RGB, bamboo: [0.25, 0.185, 0.08] as RGB, green: [0.14, 0.16, 0.055] as RGB,
  cinnabar: [0.42, 0.055, 0.028] as RGB, teal: [0.03, 0.125, 0.13] as RGB, bone: [0.43, 0.4, 0.33] as RGB, gold: [0.62, 0.38, 0.12] as RGB, iron: [0.045, 0.045, 0.05] as RGB, hemp: [0.24, 0.175, 0.1] as RGB, straw: [0.27, 0.19, 0.085] as RGB, clay: [0.23, 0.085, 0.045] as RGB, paper: [0.62, 0.2, 0.08] as RGB, cream: [0.44, 0.38, 0.27] as RGB,
};
export const WD = (c: RGB, r = 0.72, lac = 0): Paint => paint(K.WOOD, c, r, lac);
export const PK = (c: RGB, w = 0.16, r = 0.78, lac = 0): Paint => paint(K.PLANK, c, r, lac, w);
export const MT = (c: RGB, r = 0.42): Paint => paint(K.METAL, c, r, 1);
export const RP = paint(K.ROPE, COL.hemp, 0.92);

/** 纸灯笼，原点在挂点。shape: 0 冬瓜灯 1 船用竹骨方灯 2 圆月灯 */
export function lantern(m: Mesher, shape = 0, col: RGB = COL.paper) {
  m.use(paint(K.ROPE, COL.dark, 0.9)); m.rope([[0, 0, 0], [0, -0.1, 0]], 0.006, 4);
  if (shape === 1) {
    m.use(paint(K.GLOW, col, 0.9, 0, 0.42)); const g = (y: number) => 0.72 + 0.5 * Math.exp(-Math.pow((y + 0.24) / 0.09, 2)); for (let i = 0; i < 4; i++) m.with(xf(0, 0, 0, 0, (i * Math.PI) / 2, 0), () => m.grid(3, 5, (u, v) => [0.082 * (u * 2 - 1), -0.36 + 0.22 * v, 0.082], { tint: (u, v) => g(-0.36 + 0.22 * v) * (1 - 0.25 * Math.abs(u * 2 - 1)) }));
    m.use(WD(COL.dark)); for (const y of [-0.37, -0.13]) m.with(xf(0, y, 0), () => m.box(0.2, 0.024, 0.2)); for (const x of [-1, 1]) for (const z of [-1, 1]) m.with(xf(x * 0.086, -0.25, z * 0.086), () => m.box(0.016, 0.25, 0.016));
    m.with(xf(0, -0.085, 0, 0, Math.PI / 4), () => m.lathe([[0.15, -0.04], [0.15, -0.03], [0.05, 0.02], [0, 0.03]], 4)); return;
  }
  const H = shape === 2 ? 0.27 : 0.24, R = shape === 2 ? 0.15 : 0.125, y0 = -0.12 - H; m.use(paint(K.GLOW, col, 0.9, 0, 0.42));
  m.lathe(Array.from({ length: 10 }, (_, i) => { const v = i / 9, a = (v - 0.5) * 2; return [R * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a), shape === 2 ? 2 : 2.8) * 0.72), 0.5) + (i % 2 ? 0.0035 : -0.0035), y0 + H * v] as [number, number]; }), 12, { tint: (_, v) => 0.5 + 0.8 * Math.exp(-Math.pow((v - 0.42) / 0.3, 2)) });
  m.use(WD(COL.dark, 0.5)); for (const y of [y0 - 0.012, y0 + H - 0.006]) m.with(xf(0, y, 0), () => m.lathe([[0, 0], [0.055, 0], [0.062, 0.009], [0.055, 0.02], [0, 0.02]], 10));
  m.use(paint(K.CLOTH, COL.cinnabar, 0.9)); m.tube([[0, y0 - 0.01, 0], [0, y0 - 0.05, 0], [0, y0 - 0.15, 0]], (t) => 0.004 + 0.012 * Math.min(1, t * 2.5), 5);
}
/** 鱼篓 */
export function basket(m: Mesher, r = 0.17, h = 0.3, lid = false) {
  m.use(paint(K.WEAVE, COL.bamboo, 0.75)); const S: [number, number][] = [[r * 0.72, 0], [r * 0.95, h * 0.2], [r, h * 0.45], [r * 0.8, h * 0.72], [r * 0.55, h * 0.88], [r * 0.66, h]]; m.lathe([[0, 0.004], ...S], 14, { tint: (_, v) => 0.6 + v * 0.45 }); m.lathe([...S].reverse().map((p) => [p[0] * 0.93, p[1]] as [number, number]), 14, { tint: (_, v) => 0.35 + 0.25 * (1 - v) });
  m.use(WD(mulc(COL.bamboo, 0.8), 0.6)); for (const [y, k] of [[h, 0.66], [h * 0.45, 1.01], [h * 0.03, 0.76]] as const) { const p = Array.from({ length: 15 }, (_, i): V3 => [Math.cos((i / 14) * 6.2832) * r * k, y, Math.sin((i / 14) * 6.2832) * r * k]); m.tube(p, r * 0.045, 5, { closed: true, up: [0, 1, 0] }); }
  if (lid) { m.use(paint(K.WEAVE, mulc(COL.bamboo, 0.85), 0.7)); m.with(xf(0, h, 0, 0.12), () => m.lathe([[r * 0.68, 0], [r * 0.5, 0.035], [0, 0.06]], 12)); }
}
/** 盘好的缆绳 */
export function coil(m: Mesher, R = 0.2, r = 0.017, n = 5, c = COL.hemp) {
  m.use(paint(K.ROPE, c, 0.92)); const p: V3[] = [], N = n * 14; for (let i = 0; i <= N; i++) { const a = (i / 14) * 6.2832, k = i / N, rr = R * (1 - 0.1 * k) + 0.008 * Math.sin(i * 2.1); p.push([Math.cos(a) * rr, r + k * n * r * 1.55, Math.sin(a) * rr]); } p.push([R * 0.4, r * 2, R * 0.9], [R * 0.7, r, R * 1.7]); m.rope(p, r, 5);
}
/** 陶坛 */
export function jar(m: Mesher, r = 0.2, h = 0.42, c: RGB = COL.clay) {
  m.use(paint(K.PLAIN, c, 0.42)); m.lathe([[0, 0], [r * 0.6, 0], [r * 0.95, h * 0.35], [r, h * 0.6], [r * 0.72, h * 0.86], [r * 0.5, h * 0.92], [r * 0.56, h]], 14, { tint: (_, v) => 0.65 + 0.5 * v });
  m.use(paint(K.CLOTH, COL.cinnabar, 0.9)); m.with(xf(0, h * 0.98, 0), () => m.lathe([[r * 0.66, -h * 0.1], [r * 0.6, 0.01], [r * 0.3, 0.05], [0, 0.055]], 10)); m.use(RP); m.with(xf(0, h * 0.9, 0), () => m.lathe([[r * 0.58, -0.01], [r * 0.64, 0], [r * 0.58, 0.012]], 10));
}
/** 四爪木碇 / 铁锚，原点在环 */
export function anchor(m: Mesher, L = 1) {
  m.use(MT(COL.iron, 0.6)); m.spar([[0, 0, 0], [0, -L, 0]], L * 0.035, 7); for (let i = 0; i < 4; i++) m.with(xf(0, -L, 0, 0, (i * Math.PI) / 2), () => { m.tube(curve([[0, 0, 0], [0, 0.02 * L, 0.18 * L], [0, 0.12 * L, 0.32 * L], [0, 0.3 * L, 0.4 * L]], 8), (t) => L * (0.034 - 0.014 * t), 6); m.with(xf(0, 0.27 * L, 0.39 * L, -0.35), () => m.box(L * 0.11, L * 0.13, L * 0.018)); });
  m.tube(Array.from({ length: 11 }, (_, i): V3 => [Math.cos((i / 10) * 6.2832) * L * 0.075, Math.sin((i / 10) * 6.2832) * L * 0.075 + L * 0.03, 0]), L * 0.016, 5, { closed: true, up: [0, 0, 1] });
  m.use(WD(COL.dark)); m.with(xf(0, -L * 0.16, 0), () => m.box(L * 0.66, L * 0.06, L * 0.06));
}
/** 桨：原点在桨脐，桨叶朝 +x */
export function oar(m: Mesher, inb = 0.85, out = 2, c = COL.honey) {
  m.use(WD(c)); m.spar([[-inb, 0, 0], [out * 0.55, 0, 0], [out * 0.72, 0, 0]], (t) => 0.024 - 0.004 * t, 8);
  m.grid(8, 8, (u, v) => { const a = v * 6.2832, w = 0.075 * Math.pow(Math.sin(Math.min(1, u * 1.12 + 0.12) * Math.PI * 0.62), 0.7) + 0.012; return [out * (0.62 + 0.38 * u), Math.sin(a) * w, Math.cos(a) * Math.max(0.008, 0.021 * (1 - u))]; }, { wrapV: true, flip: true, uv: (u, v) => [u, v * 0.3] });
  m.with(xf(out, 0, 0), () => m.ball(0.012, 0.045, 0.008, 6, 4));
  m.use(paint(K.CLOTH, COL.cinnabar, 0.9)); m.tube([[out * 0.66, 0, 0], [out * 0.7, 0, 0]], 0.027, 8); m.use(RP); m.rope([[-0.05, 0, 0], [0.05, 0, 0]], 0.036, 7); m.use(WD(COL.dark)); m.spar([[-inb, 0, 0.07], [-inb, 0, -0.07]], 0.017, 6);
}
/** 龙目：红黑白三层木雕，福船船首 */
export function eye(m: Mesher, r = 0.3) { m.use(paint(K.PLAIN, COL.bone, 0.5)); m.lathe([[r, 0], [r * 0.98, 0.03], [r * 0.7, 0.07], [0, 0.085]], 20); m.use(paint(K.PLAIN, COL.ink, 0.35)); m.with(xf(0, 0.075, 0), () => m.lathe([[r * 0.55, 0], [r * 0.5, 0.02], [r * 0.3, 0.045], [0, 0.055]], 16)); m.use(paint(K.PLAIN, COL.cinnabar, 0.5)); m.lathe([[r * 1.12, -0.01], [r * 1.14, 0.02], [r * 1.0, 0.035], [r * 0.98, 0.0]], 20); }
/** 缆桩 */
export function bitt(m: Mesher, h = 0.35, w = 0.09) { m.use(WD(COL.dark, 0.6)); m.with(xf(0, h / 2, 0), () => m.box(w, h, w)); m.with(xf(0, h * 0.72, 0), () => m.spar([[-w * 1.9, 0, 0], [w * 1.9, 0, 0]], w * 0.26, 7)); m.use(RP); m.with(xf(0, h * 0.3, 0), () => m.lathe([[w * 0.72, 0], [w * 0.86, 0.02], [w * 0.74, 0.04], [w * 0.88, 0.06], [w * 0.74, 0.08]], 8)); }
/** 栏杆：沿路径立望柱、上下枋与立棂 */
export function balustrade(m: Mesher, path: V3[], h: number, c: RGB, o: { post?: number; bars?: number; cap?: RGB; w?: number } = {}) {
  const w = o.w ?? 0.055; for (let i = 0; i < path.length; i++) { const p = path[i]!; m.use(WD(c, 0.6, 0.6)); m.beam([p[0], p[1], p[2]], [p[0], p[1] + h * 1.14, p[2]], w * 1.35, w * 1.35, { up: [0, 0, 1] }); if (o.cap) { m.use(paint(K.PLAIN, o.cap, 0.4)); m.with(xf(p[0], p[1] + h * 1.16, p[2]), () => m.ball(w * 0.85, w * 1.1, w * 0.85, 7, 5)); }
    const q = path[i + 1]; if (!q) continue; m.use(WD(c, 0.6, 0.6)); for (const [y, t] of [[h, w], [h * 0.72, w * 0.6], [h * 0.12, w * 0.7]] as const) m.beam([p[0], p[1] + y, p[2]], [q[0], q[1] + y, q[2]], t, t, { caps: false });
    const n = o.bars ?? 4; for (let k = 1; k < n; k++) { const f = k / n, x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f, z = p[2] + (q[2] - p[2]) * f; m.beam([x, y + h * 0.12, z], [x, y + h * 0.72, z], w * 0.45, w * 0.45, { caps: false, up: [0, 0, 1], bevel: 0 }); } }
}
/** 飞檐瓦顶。矩形平面 hx×hz（檐口半长），脊长半 rl 沿 z，檐角起翘。原点在檐口高度 */
export function roof(m: Mesher, hx: number, hz: number, rl: number, H: number, lift: number, tile: RGB, trim: RGB, det = 1) {
  const n = Math.round(12 * det), nv = Math.round(6 * det); const crn = (a: number) => Math.pow(Math.abs(a * 2 - 1), 3.2), rise = (v: number) => H * (0.55 * v + 0.45 * v * v * v) - 0.12 * H * Math.sin(v * Math.PI);
  const side = (long: boolean, s: number) => (a: number, v: number): V3 => { const k = crn(a) * (1 - v) * (1 - v), ext = 1 + 0.05 * k; const y = rise(v) + lift * k; return long ? [s * (hx * ext + (0 - hx * ext) * v), y, s * -(a * 2 - 1) * (hz * ext + (rl - hz * ext) * v)] : [s * (a * 2 - 1) * hx * ext * (1 - v), y, s * (hz * ext + (rl - hz * ext) * v)]; };
  for (const long of [true, false]) for (const s of [1, -1]) {
    const f = side(long, s), W = long ? hz : hx, D = Math.hypot(long ? hx : hz - rl, H); m.use(paint(K.TILE, tile, 0.42)); m.grid(n, nv, f, { uv: (a, v) => [-(v * D), (a * 2 - 1) * W * 1.0] as [number, number], tint: (_, v) => 0.85 + v * 0.3 });
    m.use(PK(trim, 0.14, 0.7, 0.4)); m.grid(n, 2, (a, v) => { const p = f(a, v * 0.42); return [p[0], p[1] - 0.07 - v * 0.03, p[2]]; }, { flip: true, uv: (a, v) => [v * D * 0.4, a * W * 14], tint: () => 0.55 });
    m.use(WD(trim, 0.6, 0.5)); m.sweep(Array.from({ length: n + 1 }, (_, i) => { const p = f(i / n, 0); return [p[0], p[1] - 0.045, p[2]] as V3; }), rect(0.05, 0.1), {});
  }
  m.use(paint(K.PLAIN, mulc(tile, 0.62), 0.5)); for (const sx of [1, -1]) for (const sz of [1, -1]) { const p: V3[] = []; for (let i = 0; i <= 8; i++) { const v = 1 - i / 8, q = side(true, 1)(sz > 0 ? 0 : 1, v); p.push([q[0] * sx, q[1] + 0.05, q[2]]); } const e = p[8]!, d = p[7]!; p.push([e[0] + (e[0] - d[0]) * 0.35, e[1] + 0.14, e[2] + (e[2] - d[2]) * 0.35]); m.tube(p, (t) => 0.06 - 0.03 * t, 6); }
  m.tube(curve([[0, H + 0.24, -rl - 0.12], [0, H + 0.06, -rl * 0.8], [0, H + 0.03, 0], [0, H + 0.06, rl * 0.8], [0, H + 0.24, rl + 0.12]], 14), 0.085, 7); m.use(paint(K.METAL, COL.gold, 0.35, 1)); m.with(xf(0, H + 0.1, 0), () => m.lathe([[0.07, 0], [0.1, 0.1], [0.04, 0.2], [0.07, 0.27], [0, 0.42]], 8));
}
/** 木格窗：底衬自发光的窗纸，外罩棂条。原点在中心，朝 +z */
export function lattice(m: Mesher, w: number, h: number, c: RGB, glow = 0.2, n = 4) {
  m.use(paint(K.GLOW, [0.6, 0.36, 0.15], 0.9, 0, glow)); m.grid(2, 2, (u, v) => [(u - 0.5) * w, (v - 0.5) * h, 0], { tint: (u, v) => 0.7 + 0.5 * v * (1 - Math.abs(u - 0.5)) }); m.use(WD(c, 0.6, 0.5));
  for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * w, k = i % n ? 0.022 : 0.05; m.beam([x, -h / 2, 0.018], [x, h / 2, 0.018], k, k, { up: [0, 0, 1], caps: false, bevel: 0 }); } const r = Math.max(2, Math.round((h / w) * n * 0.8)); for (let i = 0; i <= r; i++) { const y = (i / r - 0.5) * h, k = i % r ? 0.02 : 0.05; m.beam([-w / 2, y, 0.018], [w / 2, y, 0.018], k, k, { caps: false, bevel: 0 }); }
}
/** 三角或燕尾旗的布面（静态起伏），杆在 x=0 */
export const patchCloth = (a: RGB, k: number): RGB => mixc(a, [0.3, 0.26, 0.2], k);
