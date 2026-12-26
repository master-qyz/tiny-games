// 警车与社会车辆的车身：下车身、座舱都是连续曲面，轮拱、车窗、车门缝真切出来。每款车合成一个网格，街上再多也是一次绘制。
import * as THREE from 'three';
import { box, taper, cyl, ring, sphere, lathe, extrude, rrect, starPts, tube, capsule, hexa } from './kit.js';
import { Loaf, Sheet, curve, panel, bead, mount, studs, soil, splash, wheel, headlamp, lampDot, round2, rect2, arch2, flip2, roundness, lodKey } from './carkit.js';
import { toyTier } from './toyShader.js';

const PI = Math.PI, HPI = PI / 2, INK = '#241a1a', CHR = '#eef2f2', RUB = '#262022', LINE = '#c4ced0';
export const CREAM = '#fbecc9', GOLD = '#ffc23a', RED = '#e8401f', NAVY = '#24508f', STEEL = '#a9b7ba';
const _g = new THREE.Color(), _d = new THREE.Color('#0a1719');
/** 实心车窗的颜色：上沿映天、往下迅速变暗，像看进一个没开灯的车厢 */
const pane = (y0, y1) => (x, y) => _g.set('#35605e').lerp(_d, Math.min(1, Math.max(0, (y1 - y) / Math.max(0.05, (y1 - y0) * 0.55))));
const NOE = { ao: 0 }, sides = [1, -1], mir = (s) => (s > 0 ? (p) => p : flip2);
/** 细节档：中低画质少切几刀 */
/** 贴在车身外面的薄片要抬多高：面越省、弦差越大，抬得越高才不会陷进去 */
export const over = () => [0.034, 0.02, 0.004][lodKey()];
let crowd = false; // 正在建街上成群的车：再省一档
const D = () => (toyTier.hi ? (crowd ? { step: 0.26, far: 1.0, tol: 0.955 } : { step: 0.2, far: 0.9, tol: 0.97 }) : { step: 0.3, far: 1.2, tol: 0.93 });

/** 贴着车头 / 车尾弧度走的镀铬保险杠。w 半宽，y 高度，out 往外探多少 */
function bumper(k, S, y, { rear = false, w = 0.98, h = 0.075, out = 0.07, surf = 'chrome', color = CHR } = {}) {
  const c = rear ? S.U : 0, x0 = S.ux(w * S.W, rear), a = rear ? x0 - 0.16 : -x0 - 0.16, b = rear ? 2 * S.U - x0 + 0.16 : x0 + 0.16, N = new THREE.Vector3();
  const B = new Sheet((u, v, o) => { S.at(u, y, o); S.normal(u, y, N); N.y = 0; N.normalize(); o.addScaledVector(N, out + 0.02 * Math.cos((v / h) * HPI)); o.y = y + v; }); void c;
  // 半圆截面的一整条，根部贴着车身，不留翻边
  k.add(bead(B, [[a, 0], [a + 0.05, 0], [b - 0.05, 0], [b, 0]], { w: h, h: out + 0.035, lift: -out, step: 0.13, n: 6 }), color, surf, NOE); k.add(bead(B, [[a + 0.08, 0], [b - 0.08, 0]], { w: 0.018, h: 0.012, lift: 0.032, step: 0.16, n: 2 }), RUB, 'rubber', NOE);
  return B;
}
/** 牌照：白底凸边一块小牌 */
const plate = (k, y, z, col = CREAM, w = 0.4) => { k.add(box(w, 0.12, 0.02, 0.008), col, 'gloss', { y, z, ao: 0 }); for (let i = 0; i < 5; i++) k.add(box(0.034, 0.062, 0.006, 0), INK, 'satin', { x: (i - 2) * w * 0.165 + (i > 1 ? 0.02 : -0.01), y, z: z + Math.sign(z) * 0.012, ao: 0 }); };
/** 圆后视镜 */
const mirror = (k, p, s, r = 0.075) => { k.add(tube([[p.x, p.y, p.z], [p.x + 0.1 * s, p.y + 0.07, p.z + 0.04]], 0.012, 3, 5), CHR, 'chrome', NOE); k.add(lathe([[0, 0.045], [r * 0.6, 0.038], [r, 0.0], [r * 0.9, -0.012], [0, -0.012]], 12, 0, { smooth: true }), CHR, 'chrome', { x: p.x + 0.13 * s, y: p.y + 0.12, z: p.z + 0.04, rx: HPI, ao: 0 }); };

/**
 * 两厢 / 三厢小车。p: { L, W, belt, roof, ground, axle:[后, 前], r, hood:[[z, 高]…] 沿车身的肩线, cab:{ f, b 座舱前后脚, rf, rb 前后挡倾斜, w 宽比例, wall 竖直的后挡 }
 *   body, top 颜色, doors 几道门缝 z, win 侧窗分隔 z, bed 皮卡货斗 [z0, z1], low 下半截换色, strip 镀铬腰条 }
 */
export function saloon(k, p) {
  const { L, W, belt, roof, ground = 0.3, axle, r, cab, body, top = body, low = null, bed = null, front = 0.34 } = p, d = D(), i0 = k.pos.length / 3, h2 = L / 2, hw = W / 2, sh = belt - 0.13, hood = curve(p.hood);
  // 下车身：肩线随 z 起伏，引擎盖往前收低
  const S = new Loaf({ W: hw, zf: h2 - 0.06, zb: -h2 + 0.06, df: p.df ?? 0.5, db: 0.42, pf: 4.4, qf: 2.2, pb: 4.6, qb: 2.2, hw: curve([[ground, 0.935], [ground + 0.16, 0.985], [belt * 0.66, 1], [sh, 0.965]]), sf: curve([[ground, 0.1], [ground + 0.2, 0], [belt * 0.72, 0.0], [sh, 0.05]]), sb: curve([[ground, 0.12], [ground + 0.2, 0], [belt * 0.7, 0.01], [sh, 0.05]]), lf: 0.6, lb: 0.6, y1: sh, ry: 0.13, rk: 0.17, crown: 0.035, pull: 0.5, warp: (o) => { const m = ground + 0.28; if (o.y > m) o.y = m + ((o.y - m) * (hood(o.z) - m)) / (belt - m); } });
  const U = (z) => S.uz(z), a = r + 0.085, yt = sh + S.ca, face = [], P = (S2, o, c, x = {}, surf = 'paint') => k.add(panel(S2, o, { ...d, ...x }), c, surf, NOE);
  for (const s of sides) {
    const f = mir(s), end = bed ? [[S.U, yt], [U(bed[1]), yt], [U(bed[1]), S.V], [0, S.V]] : [[S.U, S.V], [0, S.V]], raw = (u, v) => Math.abs(u) < 1e-3 || Math.abs(Math.abs(u) - S.U) < 1e-3 || v > S.V - 1e-3;
    P(S, f([[0, ground], ...arch2(S, axle[1], r, a, -0.12, PI + 0.12, 14), ...arch2(S, axle[0], r, a, -0.12, PI + 0.12, 14), [S.U, ground], ...end]), body, { raw, far: 0.5, deep: 0.04 });
    for (const z of axle) { k.add(bead(S, f(arch2(S, z, r, a + 0.012, PI + 0.05, -0.05, 16)), { w: 0.026, h: 0.034, n: 3 }), body, 'paint', NOE); if (p.trim) k.add(bead(S, f(arch2(S, z, r, a + 0.034, PI + 0.05, -0.05, 14)), { w: 0.006, h: 0.026, n: 2 }), LINE, 'metal', NOE); k.add(taper(0.3, a, a * 2.02, 0.28, a * 1.3, 0.02), '#0f0a0a', 'matte', { x: (hw - (toyTier.hi ? 0.2 : 0.3)) * s, y: r + a * 0.52, z, ao: 0 }); }
    // 门缝、门把手、腰线镀铬条、门槛
    const m0 = ground + 0.12; for (const z of p.doors) k.add(bead(S, f([[U(z), m0], [U(z), sh + 0.06]]), { w: 0.009, h: 0.0025, n: 2 }), '#150d0d', 'matte', NOE);
    for (const z of p.handles || []) k.at(mount(S, s * U(z), belt - 0.2), (q) => q.add(capsule(0.014, 0.11, 1, 5), CHR, 'chrome', { rz: HPI, z: 0.022, ao: 0 }));
    if (p.strip !== false) { const y = p.stripY ?? belt * 0.68, c = Math.sqrt(Math.max(0, (a + 0.05) ** 2 - (y - r) ** 2)), X = [-h2 + 0.5, axle[0] - c, axle[0] + c, axle[1] - c, axle[1] + c, h2 - 0.42]; for (let i = 0; i < 6; i += 2) if (X[i + 1] - X[i] > 0.12) k.add(bead(S, f([[U(X[i]), y], [U(X[i + 1]), y]]), { w: 0.011, h: 0.016, n: 3 }), LINE, 'metal', NOE); } // 腰线到轮拱就断开
    k.add(bead(S, f([[U(axle[0] + a + 0.05), ground + 0.035], [U(axle[1] - a - 0.05), ground + 0.035]]), { w: 0.03, h: 0.02, n: 3 }), p.sill || CHR, p.sill ? 'rubber' : 'chrome', NOE);
    // 头灯、转向、尾灯
    const hx = hw * (p.lampX ?? 0.72), hy = p.lampY ?? hood(h2) - 0.17, R = p.lampR ?? 0.11; k.at(mount(S, s * S.ux(hx), hy, 0.016), (q) => { headlamp(q, R); }); k.at(mount(S, s * S.ux(hw * 0.9), hy - 0.17), (q) => q.add(capsule(0.028, 0.07, 2, 7), '#ff9a1a', 'warm', { rz: HPI, z: 0.012, ao: 0 }));
    const tx = hw * (p.tailX ?? 0.8), ty = p.tailY ?? belt - 0.24; k.at(mount(S, s * S.ux(tx, true), ty), (q) => { if (p.fin) { q.add(capsule(0.05, 0.17, 2, 8), CHR, 'chrome', { ao: 0 }); q.add(capsule(0.036, 0.16, 2, 8), '#ff1a08', [0.25, 0, 0.75], { z: 0.024, ao: 0 }); } else { lampDot(q, 0.062, '#ff1a08', [0.25, 0, 0.75]); q.at({ y: -0.13 }, () => lampDot(q, 0.036, '#ffd9a0', 'lit')); } });
  }
  // 引擎盖缝、后备箱缝、车头徽标条
  const seam = (pts) => k.add(bead(S, pts, { w: 0.008, h: 0.0025, n: 2 }), '#150d0d', 'matte', NOE); { const hv = sh + S.ca * 0.62, zc = cab.f + 0.1, zh = h2 - front; for (const s of sides) { const f = mir(s); seam(f([[U(zh), hv], [U(zc), hv]])); if (!bed) seam(f([[U(cab.b - 0.12), hv], [U(-h2 + 0.36), hv]])); } if (p.spine !== false) k.add(bead(S, [[0, sh - 0.1], [0, S.V], [U(zc), S.V]], { w: 0.011, h: 0.016, n: 3, step: 0.12 }), CHR, 'chrome', NOE); }
  // 格栅：深色底 + 镀铬框 + 横条
  { const y = p.grilleY ?? (p.lampY ?? hood(h2) - 0.17) - 0.02, w = p.grilleW ?? S.ux(hw * 0.72) - 0.2, h = p.grilleH ?? 0.085, o = rect2(-w, y - h, w, y + h, Math.min(h, 0.07), 4); P(S, o, '#150e0f', { lift: 0.004, edge: 0, step: 0.2 }, 'satin'); k.add(bead(S, o, { w: 0.013, h: 0.024, closed: true, step: 0.14, n: 3 }), CHR, 'chrome', NOE); const n = p.bars ?? 4; for (let i = 0; i < n; i++) k.add(bead(S, [[-w + 0.02, y - h + ((i + 1) * h * 2) / (n + 1)], [w - 0.02, y - h + ((i + 1) * h * 2) / (n + 1)]], { w: 0.007, h: 0.016, n: 2, step: 0.16 }), CHR, 'chrome', NOE); }
  bumper(k, S, ground + 0.13, { surf: p.bump ? 'satin' : 'chrome', color: p.bump || CHR }); bumper(k, S, ground + 0.15, { rear: true, surf: p.bump ? 'satin' : 'chrome', color: p.bump || CHR }); plate(k, ground + 0.13, h2 + 0.075); plate(k, ground + 0.36, -h2 + 0.02, GOLD, 0.38);
  k.add(box(W - 0.28, 0.12, L - 0.7, 0.02), '#171011', 'matte', { y: ground + 0.02 }); k.add(tube([[-hw + 0.42, ground - 0.02, -h2 + 0.5], [-hw + 0.42, ground - 0.02, -h2 - 0.04]], 0.028, 2, 8), '#8b8f90', 'brushed', NOE);
  // 座舱：四面窗开在同一张曲面上，立柱自然成形
  const cw = hw * (cab.w ?? 0.86), y0 = belt - 0.05, yr = roof - 0.13, Cw = curve([[y0, 1], [yr, cab.t ?? 0.87]]), C = new Loaf({ W: cw, zf: cab.f, zb: cab.b, df: 0.24, db: 0.22, pf: 3.6, qf: 2.4, pb: 3.6, qb: 2.4, hw: Cw, sf: curve([[y0, 0], [y0 + 0.1, 0.08], [yr, cab.rf]]), sb: curve([[y0, 0], [y0 + 0.1, cab.rb * 0.18], [yr, cab.rb]]), lf: 1.0, lb: 1.0, y1: yr, ry: 0.13, rk: 0.2, crown: 0.035, pull: 0.35 });
  const cx = cw * 0.86, uf = C.ux(cx), ub = C.ux(cx, true), wy0 = belt + 0.035, wy1 = yr - 0.015, uA = C.ux(cw * 0.985), uB = C.uz(cab.b + 0.12), glass = pane(wy0, wy1), rawT = (u, v) => v > yr - 1e-3 || v < y0 + 1e-3, frame = (S2, o, w = 0.014) => { k.add(bead(S2, o, { w, h: 0.014, closed: true, step: 0.2, n: 2 }), LINE, 'metal', NOE); P(S2, o, glass, { lift: -0.012, edge: 0 }, 'glassy'); };
  const ws = round2([[-uf + 0.02, wy0], [uf - 0.02, wy0], [uf - 0.05, wy1], [-uf + 0.05, wy1]], [0.06, 0.06, 0.1, 0.1], 4), rw = round2([[ub + 0.04, wy0 + 0.02], [2 * C.U - ub - 0.04, wy0 + 0.02], [2 * C.U - ub - 0.08, wy1], [ub + 0.08, wy1]], [0.06, 0.06, 0.1, 0.1], 4);
  P(C, [[-uA, y0], [uA, y0], [uA, yr], [-uA, yr]], top, { holes: [ws], raw: (u, v) => rawT(u, v) || Math.abs(Math.abs(u) - uA) < 1e-3 }); frame(C, ws); P(C, [[uB, y0], [2 * C.U - uB, y0], [2 * C.U - uB, yr], [uB, yr]], top, { holes: [rw], raw: (u, v) => rawT(u, v) || Math.abs(u - uB) < 1e-3 || Math.abs(u - 2 * C.U + uB) < 1e-3 }); frame(C, rw);
  const zs = p.win; for (const s of sides) {
    const f = mir(s), H = []; for (let i = 0; i < zs.length; i++) { const [z1, z0] = zs[i], sl = Math.min(0.5, i === 0 ? cab.rf * 0.8 : 0.0), sb = i === zs.length - 1 ? cab.rb * 0.55 : 0; H.push(f(round2([[C.uz(z1), wy0], [C.uz(z0), wy0], [C.uz(z0 + sb), wy1], [C.uz(z1 - sl), wy1]], 0.055, 3))); }
    P(C, f([[uA, y0], [uB, y0], [uB, yr], [uA, yr]]), top, { holes: H, raw: () => true }); for (const o of H) frame(C, o, 0.012); P(C, f([[0, yr], [C.U, yr], [C.U, C.V], [0, C.V]]), top, { raw: () => true }); k.add(bead(C, f([[C.ux(cw * 0.7), yr + 0.012], [C.ux(cw * 0.7, true), yr + 0.012]]), { w: 0.012, h: 0.02, n: 3 }), CHR, 'chrome', NOE);
    mirror(k, S.at(s * U(cab.f - 0.02), sh + 0.02, new THREE.Vector3()), s);
    const w0 = s * uf * 0.18; k.add(bead(C, [[w0, wy0 + 0.02], [w0 + s * uf * 0.42, wy0 + 0.17]], { w: 0.007, h: 0.012, lift: 0.006, n: 2 }), INK, 'rubber', NOE);
  }
  soil(k, i0, { mud: splash(axle, { top: ground + 0.26, k: 0.5, floor: ground }), dark: (x, y, z, nx, ny) => (y < ground + 0.2 ? (ground + 0.2 - y) * 0.8 : 0) + (ny < -0.4 ? 0.3 : 0) });
  return { S, C, U, sh, face };
}

/** 一根轴上的两个轮子，合成一件 */
export function axlePair(k, W, r, { few = false, w = 0.22, rim = CREAM, ring: rc = null, white = false, cap = 'dish' } = {}) { const seg = few ? [10, 12, 14][lodKey()] : [12, 14, 20][lodKey()]; if (few) roundness(0.65); k.both((q, s) => q.at({ x: s * (W / 2 - w / 2 - 0.03) }, () => wheel(q, { R: r, w, rim, ring: rc, white, cap, sides: [s], seg, lite: true }))); roundness(1); }

// ---------------------------------------------------------------- 各车型
const lightbar = (k, y, z, w) => { // 老式双圆灯 + 中间的喇叭
  k.add(box(w, 0.045, 0.2, 0.018), CHR, 'chrome', { y: y + 0.02, z, ao: 0 }); k.both((q, s) => { q.add(cyl(0.024, 0.03, 0.07, 8, 0), INK, 'satin', { x: w * 0.36 * s, y: y - 0.03, z, ao: 0 }); q.add(lathe([[0.1, 0], [0.105, 0.03], [0.1, 0.1], [0.07, 0.148], [0.03, 0.165], [0, 0.168]], 14, 0, { smooth: true }), s > 0 ? '#e01808' : '#1450f0', [0.08, 0, 0.35], { x: w * 0.36 * s, y: y + 0.045, z, ao: 0 }); q.add(ring(0.115, 0.1, 0.03, 14, 0.004), CHR, 'chrome', { x: w * 0.36 * s, y: y + 0.055, z, ao: 0 }); });
  k.add(lathe([[0.02, 0], [0.03, 0.05], [0.055, 0.11], [0.085, 0.13]], 14, 0, { smooth: true }), CHR, 'chrome', { y: y + 0.11, z: z - 0.03, rx: HPI, ao: 0 }); k.add(cyl(0.05, 0.05, 0.008, 12, 0), INK, 'matte', { y: y + 0.11, z: z + 0.07, rx: HPI, ao: 0 });
};
export const POLICE = {
  car: { L: 4.4, W: 1.82, belt: 0.95, roof: 1.44, ground: 0.27, axle: [-1.34, 1.36], r: 0.36, hood: [[-2.2, 0.86], [-1.5, 0.94], [0.9, 0.96], [1.7, 0.92], [2.2, 0.82]], cab: { f: 0.98, b: -1.5, rf: 0.58, rb: 0.5 }, doors: [0.92, -0.18, -0.98], handles: [0.02, -0.78], win: [[0.62, -0.14], [-0.24, -1.12]], body: NAVY, top: CREAM, trim: true, spine: false, strip: false },
  suv: { L: 4.6, W: 1.96, belt: 1.2, roof: 1.9, ground: 0.4, axle: [-1.42, 1.45], r: 0.42, hood: [[-2.3, 1.18], [-1.5, 1.2], [0.9, 1.21], [1.8, 1.17], [2.3, 1.08]], cab: { f: 1.0, b: -2.12, rf: 0.5, rb: 0.12, w: 0.9 }, doors: [0.95, -0.12, -1.0], handles: [0.08, -0.8], win: [[0.66, -0.08], [-0.18, -0.98], [-1.1, -1.94]], body: NAVY, top: CREAM, lampR: 0.13, sill: RUB, trim: true, spine: false, strip: false, tailX: 0.86, df: 0.42 },
};
export function policeCar(k, kind) {
  const p = POLICE[kind], { S, C, U, sh } = saloon(k, p), suv = kind === 'suv', y0 = p.ground + 0.1;
  for (const s of sides) { const f = mir(s), a = p.r + 0.14; k.add(panel(S, f(round2([[U(0.9), y0], [U(p.axle[0] + a + 0.05), y0], [U(p.axle[0] + a - 0.16), sh], [U(0.9), sh]], 0.03, 2)), { lift: over(), edge: 0.003, deep: 0.006, step: 0.14, far: 0.4 }), CREAM, 'paint', NOE); for (const z of p.doors.slice(0, 2)) k.add(bead(S, f([[U(z), y0], [U(z), sh]]), { w: 0.008, h: 0.0025, lift: 0.004, n: 2 }), '#150d0d', 'matte', NOE); k.add(bead(S, f([[U(-p.L / 2 + 0.5), p.belt * 0.885], [U(p.L / 2 - 0.42), p.belt * 0.885]]), { w: 0.014, h: 0.018, lift: over(), n: 3 }), CHR, 'chrome', NOE); for (const z of p.handles) k.at(mount(S, s * U(z), p.belt - 0.2), (q) => q.add(capsule(0.014, 0.11, 1, 5), CHR, 'chrome', { rz: HPI, z: 0.026, ao: 0 })); k.at(mount(S, s * U(p.cab.f + 0.02), sh - 0.02), (q) => { q.add(cyl(0.012, 0.012, 0.16, 6, 0), CHR, 'chrome', { y: 0.06, z: 0.02, ao: 0 }); q.at({ y: 0.16, z: 0.06, x: 0, ry: -s * HPI }, () => headlamp(q, 0.07, { glow: 'warm' })); }); }
  // 前防撞架
  k.at({ y: p.ground + 0.3, z: p.L / 2 + 0.1 }, () => { k.both((q, s) => q.add(tube([[0.34 * s, -0.22, -0.02], [0.36 * s, 0, 0.05], [0.33 * s, 0.26, 0]], 0.026, 8, 7), INK, 'satin', NOE)); for (const y of [0.02, 0.2]) k.add(cyl(0.02, 0.02, 0.72, 7, 0), INK, 'satin', { y, z: 0.03, rz: HPI, ao: 0 }); });
  lightbar(k, p.roof + 0.05, suv ? -0.1 : -0.25, suv ? 1.3 : 1.15); k.add(cyl(0.009, 0.004, 0.9, 5, 0), INK, 'satin', { x: 0.55, y: p.belt + 0.4, z: -p.L / 2 + 0.36, rx: -0.22, ao: 0 });
  if (suv) { k.at({ y: 1.08, z: -2.42, ry: HPI }, (q) => wheel(q, { R: 0.35, w: 0.2, cap: 'dish', rim: CREAM, white: false, sides: [1], seg: 18, lite: true })); k.both((q, s) => { q.add(tube([[0.7 * s, 1.95, 0.2], [0.71 * s, 1.97, -0.9], [0.7 * s, 1.95, -1.9]], 0.018, 8, 6), CHR, 'chrome', NOE); for (const z of [0.1, -0.85, -1.8]) q.add(cyl(0.014, 0.014, 0.1, 6, 0), CHR, 'chrome', { x: 0.7 * s, y: 1.91, z, ao: 0 }); }); } void C;
}
/** 特警装甲车：平板焊接、铆钉、射击孔 */
export function policeTruck(k) {
  const d0 = D(), c = '#4a6374', d = '#33454f', i0 = k.pos.length / 3, S = new Loaf({ W: 1.1, zf: 2.84, zb: -2.86, df: 0.3, db: 0.16, pf: 6, qf: 2.6, pb: 7, qb: 2.6, hw: curve([[0.55, 1], [1.5, 1], [2.4, 0.93]]), sf: curve([[0.55, 0.06], [0.95, 0], [1.42, 0.06], [1.62, 0.7], [2.4, 1.32]]), lf: 1.9, y1: 2.38, ry: 0.13, rk: 0.12, crown: 0.03, pull: 0.12 }), U = (z) => S.uz(z), P = (o, col, x = {}, surf = [0.42, 0, 0]) => k.add(panel(S, o, { ...d0, edge: 0.014, ...x }), col, surf, NOE);
  for (const s of sides) {
    const f = mir(s), raw = (u, v) => Math.abs(u) < 1e-3 || Math.abs(Math.abs(u) - S.U) < 1e-3 || v > S.V - 1e-3, hole = [round2([[U(1.5), 1.72], [U(0.62), 1.72], [U(0.62), 2.24], [U(1.16), 2.24]], 0.05, 3)]; for (let i = 0; i < 3; i++) hole.push(rect2(U(-0.42 - i * 0.78), 1.92, U(-0.8 - i * 0.78), 2.16, 0.05, 3));
    P(f([[0, 0.6], ...arch2(S, 1.85, 0.48, 0.6, 0.2, PI - 0.2, 14), ...arch2(S, -1.75, 0.48, 0.6, 0.2, PI - 0.2, 14), [S.U, 0.6], [S.U, S.V], [0, S.V]]), c, { raw, holes: hole.map(f) }); for (const [i, o] of hole.entries()) { k.add(bead(S, f(o), { w: 0.026, h: 0.026, closed: true, n: 3 }), d, 'satin', NOE); P(f(o), pane(1.72, 2.24), { lift: -0.02, edge: 0 }, 'glassy'); if (i) k.add(bead(S, f([[U(-0.46 - (i - 1) * 0.78), 1.99], [U(-0.76 - (i - 1) * 0.78), 1.99]]), { w: 0.03, h: 0.02, n: 2 }), d, 'satin', NOE); }
    for (const z of [1.85, -1.75]) { k.add(bead(S, f(arch2(S, z, 0.48, 0.63, PI - 0.15, 0.15, 14)), { w: 0.05, h: 0.06, n: 3 }), d, 'satin', NOE); k.add(taper(0.34, 1.0, 1.24, 0.32, 0.9, 0.02), '#0f0a0a', 'matte', { x: 0.86 * s, y: 0.68, z, ao: 0 }); }
    P(f(rect2(U(0.42), 1.06, U(-2.7), 1.5, 0.04, 2)), CREAM, { lift: 0.012, edge: 0.008, deep: 0.02 }, 'gloss'); for (const y of [0.98, 1.6, 2.32]) studs(k, S, f([[U(0.45), y], [U(-2.75), y]]), 0.27, 0.022, '#8fa3ad'); for (const z of [0.52, -1.02]) k.add(bead(S, f([[U(z), 0.7], [U(z), 2.34]]), { w: 0.03, h: 0.014, n: 3 }), d, 'satin', NOE);
    k.at(mount(S, s * S.ux(0.82), 1.14, 0.02), (q) => { headlamp(q, 0.12); for (let i = -1; i < 2; i++) q.add(cyl(0.008, 0.008, 0.3, 5, 0), INK, 'satin', { x: i * 0.08, z: 0.08, ao: 0 }); }); k.at(mount(S, s * S.ux(0.86, true), 0.735), (q) => { q.add(box(0.28, 0.12, 0.05, 0.02), d, 'satin', NOE); q.add(box(0.13, 0.08, 0.03, 0.012), '#ff1a08', [0.25, 0, 0.75], { x: -0.05 * s, z: 0.03, ao: 0 }); q.add(box(0.07, 0.09, 0.03, 0.012), '#ff9a1a', 'lit', { x: 0.075 * s, z: 0.03, ao: 0 }); });
    k.add(box(0.94, 1.42, 0.05, 0.03), '#435a69', [0.42, 0, 0], { x: 0.49 * s, y: 1.5, z: -2.885, ao: 0.2 }); k.add(tube([[0.12 * s, 1.35, -2.92], [0.12 * s, 1.37, -2.97], [0.12 * s, 1.62, -2.97], [0.12 * s, 1.64, -2.92]], 0.016, 8, 6), CHR, 'metal', NOE); for (const y of [1.0, 2.0]) k.add(cyl(0.03, 0.03, 0.16, 8, 0.006), CHR, 'metal', { x: 0.98 * s, y, z: -2.91, ao: 0 }); k.add(box(0.4, 0.04, 0.24, 0.01), d, 'brushed', { x: 0.98 * s, y: 0.58, z: 0.9 });
    const m = S.at(s * U(1.6), 1.7, new THREE.Vector3()); k.add(tube([[m.x, m.y, m.z], [m.x + 0.18 * s, m.y + 0.1, m.z + 0.12]], 0.018, 3, 6), INK, 'satin', NOE); k.add(box(0.16, 0.3, 0.05, 0.02), INK, 'satin', { x: m.x + 0.22 * s, y: m.y + 0.16, z: m.z + 0.13, ao: 0 });
  }
  // 挡风玻璃：两块平板 + 护网
  for (const s of sides) { const o = rect2(s > 0 ? 0.05 : -0.9, 1.72, s > 0 ? 0.9 : -0.05, 2.22, 0.06, 3); k.add(bead(S, o, { w: 0.04, h: 0.03, closed: true, n: 3 }), d, 'satin', NOE); P(o, pane(1.72, 2.22), { lift: 0.006, edge: 0 }, 'glassy'); for (let i = 1; i < 4; i++) k.add(bead(S, [[s * (0.05 + i * 0.21), 1.74], [s * (0.05 + i * 0.21), 2.2]], { w: 0.009, h: 0.02, lift: 0.03, n: 2 }), INK, 'satin', NOE); }
  P(rect2(-0.48, 1.02, 0.48, 1.32, 0.05, 3), '#120c0d', { lift: 0.006, edge: 0 }, 'satin'); for (let i = 0; i < 5; i++) k.add(bead(S, [[-0.46, 1.06 + i * 0.055], [0.46, 1.06 + i * 0.055]], { w: 0.012, h: 0.02, n: 2 }), '#6d8391', 'metal', NOE);
  k.add(hexa([[-1.2, 0.32, 2.9], [1.2, 0.32, 2.9], [-1.15, 1.0, 2.86], [1.15, 1.0, 2.86], [-0.98, 0.28, 3.2], [0.98, 0.28, 3.2], [-1.0, 0.7, 3.04], [1.0, 0.7, 3.04]], 0.04, 0.2), '#241d20', [0.45, 0.4, 0]); for (let i = -2; i < 3; i++) k.add(hexa([[-0.1, 0, 0], [0.1, 0, 0], [0.04, 0.38, -0.145], [0.24, 0.38, -0.145], [-0.1, 0, 0.012], [0.1, 0, 0.012], [0.04, 0.38, -0.133], [0.24, 0.38, -0.133]].map(([x, y, z]) => [x + i * 0.38 - 0.07, y + 0.3, z + 3.2]), 0), GOLD, 'gloss', NOE);
  k.add(extrude(starPts(0.2, 0.1), 0.05, 0.01), GOLD, 'gold', { y: 1.555, z: 2.5, rx: -HPI + 0.3, ao: 0 }); k.add(cyl(0.42, 0.46, 0.14, 18, 0.03), d, 'satin', { y: 2.6, z: -0.9 }); k.add(ring(0.3, 0.26, 0.05, 18, 0.01), '#8fa3ad', 'metal', { y: 2.69, z: -0.9, ao: 0 }); k.add(box(2.0, 0.14, 5.2, 0.03), '#171011', 'matte', { y: 0.56 }); k.add(box(2.1, 0.12, 0.2, 0.03), INK, 'satin', { y: 0.62, z: -2.95 }); plate(k, 0.76, -2.93, GOLD, 0.42); lightbar(k, 2.56, 1.1, 1.5); for (const x of [-0.75, 0.75]) k.at({ x, y: 2.62, z: 1.2 }, (q) => headlamp(q, 0.075, { glow: 'warm' })); k.add(cyl(0.01, 0.005, 1.1, 5, 0), INK, 'satin', { x: 0.85, y: 3.0, z: -2.5, rx: -0.12, ao: 0 });
  soil(k, i0, { mud: splash([1.85, -1.75], { top: 0.95, k: 0.6, floor: 0.45 }), dark: (x, y) => (y < 0.8 ? (0.8 - y) * 0.6 : 0) });
}
/** 社会车辆 */
export function trafficCar(k, kind, c, r) { crowd = true; roundness(0.6); try { traffic(k, kind, c, r); } finally { crowd = false; roundness(1); } }
function traffic(k, kind, c, r) {
  const sedan = { L: 4.3, W: 1.78, belt: 0.93, roof: 1.41, ground: 0.27, axle: [-1.32, 1.34], r: 0.35, hood: [[-2.15, 0.8], [-1.5, 0.92], [0.9, 0.95], [1.7, 0.89], [2.15, 0.78]], cab: { f: 1.0, b: -1.42, rf: 0.6, rb: 0.56 }, doors: [0.94, -0.16, -0.96], handles: [0.04, -0.74], win: [[0.62, -0.1], [-0.2, -1.05]], body: c, fin: true };
  if (kind === 'sedan') { saloon(k, { ...sedan, top: r.chance(0.5) ? CREAM : c }); return; }
  if (kind === 'taxi') {
    const { S, U } = saloon(k, { ...sedan, L: 4.4, W: 1.8, axle: [-1.34, 1.36], body: '#ffb81f', top: '#ffb81f', fin: false, strip: false }); for (const s of sides) for (let i = 0; i < 20; i++) for (let j = 0; j < 2; j++) if ((i + j) & 1) { const z = -0.86 + i * 0.09; k.add(panel(S, mir(s)([[U(z + 0.09), 0.6 + j * 0.07], [U(z), 0.6 + j * 0.07], [U(z), 0.67 + j * 0.07], [U(z + 0.09), 0.67 + j * 0.07]]), { lift: 0.004, edge: 0 }), INK, 'gloss', NOE); }
    k.add(taper(0.62, 0.19, 0.24, 0.5, 0.18, 0.04), '#fff1cf', 'warm', { y: 1.54, z: -0.25 }); k.add(box(0.68, 0.04, 0.28, 0.015), CHR, 'chrome', { y: 1.445, z: -0.25 }); for (const s of sides) for (let i = 0; i < 4; i++) k.add(box(0.066, 0.09, 0.012, 0), RED, 'satin', { x: -0.17 + i * 0.113, y: 1.54, z: -0.25 + s * 0.108, rx: -s * 0.15, ao: 0 }); return;
  }
  if (kind === 'wagon') {
    const { S, U, C } = saloon(k, { ...sedan, L: 4.5, W: 1.8, roof: 1.47, axle: [-1.38, 1.38], hood: [[-2.25, 0.93], [-1.5, 0.95], [0.9, 0.96], [1.7, 0.9], [2.25, 0.79]], cab: { f: 1.02, b: -2.14, rf: 0.6, rb: 0.16 }, doors: [0.96, -0.14, -0.98], win: [[0.64, -0.08], [-0.18, -0.96], [-1.06, -1.98]], strip: false, fin: false }); void C;
    for (const s of sides) { const f = mir(s), o = f([[U(0.9), 0.5], [U(-0.9), 0.5], [U(-0.98), 0.74], [U(0.9), 0.74]]); k.add(panel(S, o, { lift: over(), edge: 0.003, deep: 0.006 }), '#a2622f', 'polished', NOE); k.add(bead(S, o, { w: 0.014, h: 0.014, closed: true, n: 3 }), '#e8c890', 'gloss', NOE); k.add(tube([[0.62 * s, 1.55, 0.2], [0.63 * s, 1.56, -0.8], [0.62 * s, 1.55, -1.8]], 0.016, 8, 6), CHR, 'chrome', NOE); }
    k.add(box(1.1, 0.24, 0.9, 0.07), '#c98b4a', 'fabric', { y: 1.63, z: -0.85 }); for (const z of [-0.6, -1.1]) k.add(box(1.12, 0.25, 0.04, 0.02), '#5f331d', 'leather', { y: 1.63, z, ao: 0 }); return;
  }
  if (kind === 'pickup') {
    saloon(k, { ...sedan, L: 4.8, W: 1.86, belt: 1.06, roof: 1.66, ground: 0.38, axle: [-1.48, 1.52], r: 0.4, hood: [[-2.4, 1.05], [-0.4, 1.06], [0.9, 1.08], [1.8, 1.03], [2.4, 0.93]], cab: { f: 1.1, b: -0.36, rf: 0.48, rb: 0.1 }, doors: [1.0, -0.2], handles: [0.0], win: [[0.76, -0.16]], bed: [-2.3, -0.42], top: CREAM, fin: false, lampR: 0.125, sill: RUB });
    const bz = -1.29, bl = 1.74; k.add(box(1.5, 0.04, bl, 0.01), '#8f5f35', 'wood', { y: 0.72, z: bz }); for (let i = 0; i < 6; i++) k.add(box(0.02, 0.012, bl, 0), CHR, 'metal', { x: -0.6 + i * 0.24, y: 0.742, z: bz, ao: 0 }); k.both((q, s) => { q.add(box(0.05, 0.38, bl, 0.01), c, 'satin', { x: 0.76 * s, y: 0.9, z: bz }); q.add(tube([[0.82 * s, 1.1, -0.5], [0.82 * s, 1.1, -2.16]], 0.02, 2, 6), CHR, 'chrome', NOE); }); for (const z of [-0.45, -2.16]) k.add(box(1.5, 0.4, 0.05, 0.01), c, 'satin', { y: 0.89, z });
    if (r.int(0, 1)) for (let i = 0; i < 3; i++) k.at({ x: -0.42 + i * 0.42, y: 0.96, z: -0.95 - (i % 2) * 0.68, ry: i * 0.3 }, (q) => { q.add(box(0.5, 0.42, 0.5, 0.02), i & 1 ? '#b8834c' : '#a87340', 'wood'); for (const s of sides) for (const y of [-0.17, 0.17]) q.add(box(0.53, 0.06, 0.03, 0.006), '#8d5c30', 'wood', { y, z: 0.25 * s, ao: 0 }); }); else for (let i = 0; i < 11; i++) k.add(sphere(0.2, 10, 7), i % 2 ? '#ff9a3c' : '#ef7f22', 'vinyl', { x: -0.48 + (i % 3) * 0.48 + (i > 8 ? 0.2 : 0), y: 0.92 + (i > 8 ? 0.24 : (i % 2) * 0.04), z: -0.75 - (Math.floor(i / 3) % 3) * 0.52, sy: 0.86 }); return;
  }
  const bus = kind === 'bus', Z = bus ? 4.04 : 2.4, W = bus ? 1.17 : 0.97, y0 = bus ? 0.42 : 0.4, belt = bus ? 1.32 : 1.14, y1 = bus ? 2.5 : 1.93, ax = bus ? [-2.35, 2.55] : [-1.5, 1.55], R = bus ? 0.46 : 0.38, d = D(), i0 = k.pos.length / 3, a = R + 0.1;
  const S = new Loaf({ W, zf: Z, zb: -Z, df: bus ? 0.55 : 0.5, db: 0.4, pf: 4.6, qf: 2.2, pb: 5, qb: 2.2, hw: curve([[y0, 0.965], [belt * 0.8, 1], [y1, 0.93]]), sf: bus ? curve([[y0, 0.06], [1, 0], [y1, 0.24]]) : curve([[y0, 0.08], [0.8, 0], [1.1, 0.06], [y1, 0.6]]), sb: curve([[y0, 0.06], [belt, 0], [y1, 0.1]]), lf: 1.4, lb: 0.8, y1, ry: bus ? 0.3 : 0.22, rk: 0.28, crown: 0.05, pull: 0.3 }), U = (z) => S.uz(z), P = (o, col, x = {}, surf = 'paint') => k.add(panel(S, o, { ...d, step: d.step * (bus ? 1.3 : 1), ...x }), col, surf, NOE), top = bus ? CREAM : c;
  const win = []; if (bus) for (let i = 0; i < 6; i++) win.push(rect2(U(2.84 - i * 1.08), 1.55, U(1.92 - i * 1.08), 2.26, 0.12, 4)); else win.push(round2([[U(1.72), 1.24], [U(0.8), 1.24], [U(0.8), 1.82], [U(1.34), 1.82]], 0.07, 4)); const fw = S.ux(W * 0.86), wy = bus ? [1.5, 2.3] : [1.24, 1.84], ws = [round2([[0.03, wy[0]], [fw, wy[0]], [fw - 0.04, wy[1]], [0.03, wy[1]]], 0.1, 4)], rx = S.ux(W * 0.7, true), rw = rect2(rx, wy[0] + 0.12, 2 * S.U - rx, wy[1] - 0.05, 0.12, 4), G = pane(wy[0], wy[1]);
  const uE = S.ux(W * 0.9, true), uS = S.ux(W * 0.985), rawAll = () => true;
  for (const s of sides) {
    const f = mir(s); P(f([[0, y0], ...arch2(S, ax[1], R, a, 0.1, PI - 0.1, 14), ...arch2(S, ax[0], R, a, 0.1, PI - 0.1, 14), [S.U, y0], [S.U, belt], [0, belt]]), c, { raw: (u, v) => v > belt - 1e-3 || Math.abs(u) < 1e-3 || Math.abs(Math.abs(u) - S.U) < 1e-3, far: 0.7 }); P(f([[uS, belt], [uE, belt], [uE, y1], [uS, y1]]), top, { holes: win.map(f), raw: rawAll }); P(f([[0, y1], [S.U, y1], [S.U, S.V], [0, S.V]]), top, { raw: rawAll });
    for (const o of win) { k.add(bead(S, f(o), { w: 0.018, h: 0.016, closed: true, n: 3, step: 0.2 }), bus ? CHR : RUB, bus ? 'chrome' : 'rubber', NOE); P(f(o), G, { lift: -0.014, edge: 0 }, 'glassy'); } k.add(bead(S, f(ws[0]), { w: 0.022, h: 0.018, closed: true, n: 3 }), RUB, 'rubber', NOE); P(f(ws[0]), G, { lift: -0.014, edge: 0 }, 'glassy');
    for (const z of ax) { k.add(bead(S, f(arch2(S, z, R, a + 0.02, PI - 0.05, 0.05, 14)), { w: 0.028, h: 0.036, n: 3 }), bus ? CHR : c, bus ? 'chrome' : 'paint', NOE); k.add(taper(0.34, a, a * 2.02, 0.32, a * 1.3, 0.02), '#0f0a0a', 'matte', { x: (W - (toyTier.hi ? 0.22 : 0.32)) * s, y: R + a * 0.52, z, ao: 0 }); }
    k.add(bead(S, f([[0, belt], [S.U, belt]]), { w: 0.026, h: 0.022, n: 3 }), CHR, 'chrome', NOE); if (bus) { k.add(bead(S, f([[U(Z - 0.5), 1.02], [U(-Z + 0.45), 1.02]]), { w: 0.055, h: 0.012, n: 3 }), GOLD, 'paint', NOE); k.add(bead(S, f([[U(3.4), 2.4], [U(-3.5), 2.4]]), { w: 0.018, h: 0.03, n: 3 }), CHR, 'chrome', NOE); for (let i = 0; i < 7; i++) k.add(bead(S, f([[U(-3.0 - i * 0.07), 0.62], [U(-3.0 - i * 0.07), 0.9]]), { w: 0.012, h: 0.014, n: 2 }), INK, 'satin', NOE); }
    else { P(f(rect2(U(0.5), 1.24, U(-2.0), 1.78, 0.05, 3)), CREAM, { lift: over(), edge: 0.003, deep: 0.006 }); for (let i = 0; i < 3; i++) k.at(mount(S, s * U(0.0 - i * 0.72), 1.5, 0.006), (q) => { q.add(cyl(0.18, 0.18, 0.012, 20, 0.003), [RED, GOLD, '#2f8f86'][i], 'gloss', { rx: HPI, ao: 0 }); q.add(cyl(0.11, 0.11, 0.016, 16, 0.003), CREAM, 'gloss', { rx: HPI, ao: 0 }); }); k.add(bead(S, f([[U(0.66), 0.52], [U(0.66), y1]]), { w: 0.01, h: 0.0025, n: 2 }), '#150d0d', 'matte', NOE); k.at(mount(S, s * U(0.8), 1.02), (q) => q.add(capsule(0.014, 0.11, 1, 5), CHR, 'chrome', { rz: HPI, z: 0.02, ao: 0 })); }
    k.at(mount(S, s * S.ux(W * 0.72), bus ? 0.96 : 0.84, 0.014), (q) => headlamp(q, bus ? 0.145 : 0.12)); k.at(mount(S, s * S.ux(W * 0.9), bus ? 1.2 : 1.03), (q) => lampDot(q, 0.04, '#ff9a1a', 'warm')); k.at(mount(S, s * S.ux(W * 0.8, true), 0.94), (q) => { lampDot(q, 0.075, '#ff1a08', [0.25, 0, 0.75]); q.at({ y: 0.17 }, () => lampDot(q, 0.045, '#ff9a1a', 'lit')); });
    const m = S.at(s * U(Z - 0.45), belt + 0.5, new THREE.Vector3()); if (bus) { k.add(tube([[m.x, m.y + 0.35, m.z], [m.x + 0.22 * s, m.y + 0.42, m.z + 0.35], [m.x + 0.22 * s, m.y + 0.2, m.z + 0.42]], 0.018, 8, 6), CHR, 'chrome', NOE); k.add(box(0.15, 0.32, 0.05, 0.03), CHR, 'chrome', { x: m.x + 0.22 * s, y: m.y + 0.04, z: m.z + 0.42, ao: 0 }); } else mirror(k, S.at(s * U(1.7), belt + 0.06, m), s, 0.085);
    const w0 = s * 0.18; k.add(bead(S, [[w0, wy[0] + 0.02], [w0 + s * 0.32, wy[0] + 0.24]], { w: 0.009, h: 0.014, lift: 0.006, n: 2 }), INK, 'rubber', NOE);
  }
  P([[-uS, belt], [uS, belt], [uS, y1], [-uS, y1]], top, { holes: [ws[0], flip2(ws[0])], raw: rawAll }); P([[uE, belt], [2 * S.U - uE, belt], [2 * S.U - uE, y1], [uE, y1]], top, { holes: [rw], raw: rawAll }); k.add(bead(S, rw, { w: 0.02, h: 0.016, closed: true, n: 3, step: 0.2 }), RUB, 'rubber', NOE); P(rw, G, { lift: -0.014, edge: 0 }, 'glassy');
  { const w = S.ux(W * 0.5), gy = bus ? 0.94 : 0.82, o = rect2(-w + 0.06, gy - 0.1, w - 0.06, gy + 0.1, 0.07, 4); P(o, '#150e0f', { lift: 0.004, edge: 0 }, 'satin'); k.add(bead(S, o, { w: 0.014, h: 0.022, closed: true, n: 3 }), CHR, 'chrome', NOE); for (let i = 0; i < 3; i++) k.add(bead(S, [[-w + 0.09, gy - 0.05 + i * 0.05], [w - 0.09, gy - 0.05 + i * 0.05]], { w: 0.008, h: 0.016, n: 2 }), CHR, 'chrome', NOE); }
  bumper(k, S, y0 + 0.12, { h: bus ? 0.095 : 0.08 }); bumper(k, S, y0 + 0.12, { rear: true, h: bus ? 0.095 : 0.08 }); plate(k, y0 + 0.12, Z + 0.105); plate(k, y0 + 0.36, -Z - 0.03, GOLD);
  if (bus) { k.add(box(1.46, 0.26, 0.1, 0.04), INK, 'gloss', { y: 2.5, z: Z - 0.2, rx: -0.1 }); k.add(box(1.34, 0.18, 0.04, 0.02), '#ffb63a', 'warm', { y: 2.5, z: Z - 0.15, rx: -0.1, ao: 0 }); for (let i = 0; i < 5; i++) k.add(box(0.13, 0.11, 0.02, 0), '#3a1c10', 'satin', { x: -0.42 + i * 0.21, y: 2.5, z: Z - 0.125, rx: -0.1, ao: 0 }); for (const z of [-2, 0.6]) { k.add(taper(1.1, 0.12, 1.1, 0.95, 0.95, 0.04), '#e6d6ac', 'gloss', { y: 2.9, z }); } k.both((q, s) => { q.add(tube([[0.72 * s, 2.93, 2.6], [0.74 * s, 2.95, 0], [0.72 * s, 2.93, -3.2]], 0.02, 10, 6), CHR, 'chrome', NOE); }); }
  else { for (const s of sides) k.add(bead(S, [[S.U + s * 0.006, 0.62], [S.U + s * 0.006, y1 - 0.02]], { w: 0.008, h: 0.0025, n: 2 }), '#150d0d', 'matte', NOE); k.both((q, s) => q.add(tube([[0.66 * s, 2.24, 0.7], [0.68 * s, 2.25, -0.7], [0.66 * s, 2.24, -2.0]], 0.016, 8, 6), CHR, 'chrome', NOE)); k.add(box(1.0, 0.2, 0.8, 0.05), '#2f7f78', 'fabric', { y: 2.3, z: -0.7 }); }
  k.add(box(W * 1.6, 0.14, Z * 1.85, 0.02), '#171011', 'matte', { y: y0 + 0.04 }); void rrect; void STEEL;
  soil(k, i0, { mud: splash(ax, { top: y0 + 0.3, k: 0.5, floor: y0 }), dark: (x, y, z, nx, ny) => (y < y0 + 0.24 ? (y0 + 0.24 - y) * 0.8 : 0) + (ny < -0.4 ? 0.3 : 0) });
}
