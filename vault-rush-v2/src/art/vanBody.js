// 主角面包车的全部几何体：老式送奶车的圆脸、外翻的铁皮、木地板车厢、行李架和一层层改装。组装与动画在 van.js。
import * as THREE from 'three';
import { Kit, box as box0, taper, cyl as cyl0, ring, sphere as sphere0, lathe as lathe0, extrude, rrect, tube as tube0, capsule, hexa, torus, fine } from './kit.js';
import { Loaf, Sheet, curve, panel, bead, mount, studs, soil, splash, vnoise, wheel, headlamp, lampDot, round2, rect2, circle2, arch2, flip2, lodKey } from './carkit.js';
import { textTex, texMat, fitText } from './materials.js';
import { makeRng } from '../core/util.js';

// 中低画质：小件不倒角、圆件少分段，外形不变
const few = (n, k, lo) => (lodKey() > 1 ? n : Math.max(lo, Math.round(n * k)));
const box = (x, y, z, b) => box0(x, y, z, lodKey() < 2 && Math.min(x, y, z) < 0.13 ? 0 : b), cyl = (a, c, h, n = 16, b) => cyl0(a, c, h, few(n, 0.6, 6), lodKey() < 2 && Math.min(h, Math.max(a, c)) < 0.13 ? 0 : b);
const tube = (p, r, n = 12, m = 7, closed) => tube0(p, r, few(n, 0.7, 2), few(m, 0.7, 5), closed), sphere = (r, a = 12, b = 8) => sphere0(r, few(a, 0.7, 6), few(b, 0.7, 5)), lathe = (p, n = 16, b, o) => lathe0(p, few(n, 0.65, 8), lodKey() < 2 && b < 0.012 ? 0 : b, o);

const PI = Math.PI, HPI = PI / 2;
export const C = { red: '#e8401f', dk: '#9c2713', cream: '#fbecc9', ink: '#2a1d1a', chr: '#eef2f2', gold: '#ffc23a', steel: '#b9c5c7', teal: '#1f6f6b', wood: '#b57a45', rub: '#262022' };
const FR = 1.52, AY = 0.42, AR = 0.5, BELT = 1.19, TOP = 2.055;
export const FLOOR = 0.71;

// 曲面参数：下宽上窄、腰部微鼓、车头随高度后倾
const HW = curve([[0.3, 0.945], [0.46, 0.968], [0.85, 1], [1.25, 0.996], [1.7, 0.968], [2.1, 0.925]]), SF = curve([[0.3, 0.1], [0.5, 0.035], [0.82, 0], [1.12, 0.025], [1.32, 0.1], [1.7, 0.29], [2.1, 0.52]]);
export const vanSurf = (Z0) => new Loaf({ W: 1, zf: 2.5, zb: Z0 - 0.6, df: 0.62, db: 0.3, pf: 4.2, qf: 2.1, hw: HW, sf: SF, lf: 1.55, y1: 2.1, ry: 0.2, rk: 0.25, crown: 0.06, pull: 0.55 });
export const rearAxle = (Z0) => -1.5 - (-Z0 - 2.5) * 0.75;
/** 车头双色分界：两侧齐腰，到中间收成一个 V */
const swoop = (u, w) => { const t = Math.min(1, Math.abs(u) / w), s = t * t * (3 - 2 * t); return 0.77 + (BELT - 0.77) * s ** 0.85; };

export function buildShell(k, g, L, Z0) {
  const S = vanSurf(Z0), zr = rearAxle(Z0), U = (z) => S.uz(z), P = (pts, col, o = {}) => k.add(panel(S, pts, { far: col === C.red ? 0.24 : 0.6, ...o }), col, o.surf || 'paint', { ao: 0 }), i0 = k.pos.length / 3;
  const uDoor = U(1.945), uB = U(0.8), uE = U(Z0), sides = [1, -1], at = (s) => (s > 0 ? (p) => p : flip2), belt = (u, v) => Math.abs(v - BELT) < 1e-3;
  const win = round2([[U(0.95), 1.35], [U(1.85), 1.35], [U(1.85), 1.93], [U(0.95), 1.95]], [0.07, 0.07, 0.13, 0.08], 5), pane = round2([[0.045, 1.355], [S.ux(0.86), 1.355], [S.ux(0.84), 1.985], [0.045, 1.985]], [0.06, 0.12, 0.12, 0.06], 5), port = circle2(U(Z0 + 0.54), 1.66, 0.2, 24);
  for (const s of sides) {
    const f = at(s);
    // 货厢侧板：下红上奶油，轮拱真的挖开
    P(f([[uE, 0.45], [uE, BELT], [uB, BELT], [uB, 0.45], ...arch2(S, zr, AY, AR, 0, PI, 16)]), C.red, { raw: belt });
    P(f([[uE, BELT], [uE, TOP], [uB, TOP], [uB, BELT]]), C.cream, { raw: (u, v) => belt(u, v) || v > TOP - 1e-3, holes: [f(port)] });
    // 车门：独立一块，四周留缝
    const A = Math.acos((1.93 - FR) / 0.535), B = PI - Math.asin((0.52 - AY) / 0.535);
    P(f([[U(0.815), 0.52], [U(0.815), BELT], [U(1.93), BELT], ...arch2(S, FR, AY, 0.535, A, B, 12)]), C.red, { raw: belt });
    P(f(round2([[U(0.815), BELT], [U(0.815), TOP - 0.012], [U(1.93), TOP - 0.012], [U(1.93), BELT]], [0, 0.03, 0.05, 0])), C.cream, { raw: belt, holes: [f(win)] });
    k.add(bead(S, f([[U(0.807), 0.5], [U(0.807), TOP], [U(1.937), TOP], [U(1.937), 0.8]]), { w: 0.02, h: 0.002, lift: -0.03, n: 2 }), '#120c0c', 'matte', { ao: 0 });
    // 轮眉：外翻的一圈铁皮，压一道镀铬
    for (const [c, a, b] of [[zr, PI, 0], [FR, PI + 0.02, -0.02]]) { k.add(bead(S, f(arch2(S, c, AY, AR + 0.012, a, b, 20)), { w: 0.034, h: 0.05 }), C.red, 'paint', { ao: 0 }); k.add(bead(S, f(arch2(S, c, AY, AR + 0.036, a, b, 20)), { w: 0.01, h: 0.036, n: 3 }), C.chr, 'chrome', { ao: 0 }); }
    // 腰线镀铬条、下沿黑胶条、冲压筋、铆钉
    k.add(bead(S, f([[uE, BELT], [U(1.99), BELT]]), { w: 0.026, h: 0.024, step: 0.3 }), C.chr, 'chrome', { ao: 0 });
    for (const [a, b] of [[uE, U(zr - AR - 0.05)], [U(zr + AR + 0.05), U(FR - AR - 0.06)]]) k.add(bead(S, f([[a, 0.462], [b, 0.462]]), { w: 0.035, h: 0.022, step: 0.4 }), C.rub, 'rubber', { ao: 0 });
    k.add(bead(S, f([[uE - 0.06, 1.335], [uB + 0.08, 1.335]]), { w: 0.018, h: 0.009, step: 0.4 }), C.cream, 'paint', { ao: 0 }); k.add(bead(S, f([[uE - 0.06, 1.985], [uB + 0.08, 1.985]]), { w: 0.018, h: 0.009, step: 0.4 }), C.cream, 'paint', { ao: 0 });
    studs(k, S, f([[uE - 0.03, 0.52], [uE - 0.03, 1.12]]), 0.12, 0.012, C.chr); studs(k, S, f([[uE - 0.03, 1.27], [uE - 0.03, 2.0]]), 0.12, 0.012, C.chr); studs(k, S, f([[uB + 0.03, 1.27], [uB + 0.03, 2.0]]), 0.12, 0.012, C.chr);
    // 圆窗、门窗：胶条 + 镀铬压条 + 玻璃
    k.add(bead(S, f(port), { w: 0.034, h: 0.03, closed: true }), C.chr, 'chrome', { ao: 0 }); k.add(panel(S, f(circle2(U(Z0 + 0.54), 1.66, 0.205, 24)), { lift: -0.03, edge: 0 }), glassTint, 'glassy', { ao: 0 });
    k.add(bead(S, f(win), { w: 0.024, h: 0.016, closed: true }), C.rub, 'rubber', { ao: 0 }); g.add(panel(S, f(win), { lift: -0.018, edge: 0 }), '#ffffff', 'glassy', { ao: 0 });
    k.add(bead(S, f([[U(1.6), 1.36], [U(1.6), 1.94]]), { w: 0.016, h: 0.016, lift: -0.01 }), C.chr, 'chrome', { ao: 0 });
    // 门把手、合页、油箱盖、侧灯、百叶
    k.at(mount(S, s * U(1.0), 1.06), (q) => { q.add(box(0.07, 0.045, 0.012, 0.005), C.chr, 'chrome', { ao: 0 }); q.add(tube([[-0.07, 0, 0.012], [-0.06, 0, 0.035], [0.05, 0, 0.038], [0.075, 0, 0.026]], 0.013, 8, 6), C.chr, 'chrome', { ao: 0 }); });
    for (const y of [0.98, 1.44]) k.at(mount(S, s * U(1.935), y), (q) => q.add(capsule(0.014, 0.06, 3, 7), C.chr, 'chrome', { z: 0.012, ao: 0 }));
    if (s > 0) k.at(mount(S, U(0.42), 1.02), (q) => { q.add(lathe([[0.082, 0], [0.082, 0.012], [0.06, 0.024], [0, 0.028]], 18, 0.004), C.chr, 'chrome', { rx: HPI, ao: 0 }); q.add(box(0.07, 0.016, 0.014, 0.004), C.ink, 'satin', { z: 0.03, rz: 0.5, ao: 0 }); });
    k.at(mount(S, s * U(0.64), 0.72), (q) => lampDot(q, 0.032, '#ff9a1a', 'warm')); k.at(mount(S, s * (uE - 0.16), 0.72), (q) => lampDot(q, 0.032, '#e0200c', 'lit'));
    for (let i = 0; i < 5; i++) k.add(bead(S, f([[U(Z0 + 0.95), 1.42 + i * 0.075], [U(Z0 + 1.2), 1.42 + i * 0.075]]), { w: 0.02, h: 0.02, n: 3 }), i % 2 ? '#e9dcc0' : C.cream, 'paint', { ao: 0 });
    // 镀铬圆后视镜：长臂架在门柱上
    const m = S.at(s * U(1.98), 1.3, new THREE.Vector3()); k.add(tube([[m.x, m.y, m.z], [m.x + 0.12 * s, m.y + 0.05, m.z + 0.12], [m.x + 0.22 * s, m.y + 0.26, m.z + 0.14]], 0.012, 8, 6), C.chr, 'chrome', { ao: 0 }); k.add(tube([[m.x, m.y + 0.2, m.z - 0.05], [m.x + 0.1 * s, m.y + 0.22, m.z + 0.06], [m.x + 0.22 * s, m.y + 0.24, m.z + 0.14]], 0.009, 6, 5), C.chr, 'chrome', { ao: 0 });
    k.at({ x: m.x + 0.23 * s, y: m.y + 0.33, z: m.z + 0.14, ry: -0.18 * s }, (q) => { q.add(lathe([[0, 0.05], [0.05, 0.045], [0.088, 0.02], [0.098, -0.012], [0.09, -0.02]], 18, 0, { smooth: true }), C.chr, 'chrome', { rx: HPI, ao: 0 }); q.add(cyl(0.09, 0.09, 0.006, 18, 0), '#5d7f86', 'glassy', { rx: HPI, z: -0.018, ao: 0 }); });
    // 门下踏板
    k.add(box(0.12, 0.035, 0.5, 0.012), C.rub, 'rubber', { x: 0.985 * s, y: 0.44, z: 0.52 }); k.add(box(0.015, 0.03, 0.5, 0.004), C.chr, 'chrome', { x: 1.047 * s, y: 0.442, z: 0.52, ao: 0 });
  }
  // —— 车头：红脸奶油 V 字，中间不断开
  const W = uDoor, n = 18, sw = Array.from({ length: n + 1 }, (_, i) => { const u = -W + (2 * W * i) / n; return [u, swoop(u, U(2.02))]; }), hx = S.ux(0.665), lamp = (s) => circle2(s * hx, 0.86, 0.165, 22), archF = (s) => { const a0 = Math.acos((1.945 - FR) / 0.5), a1 = Math.asin((0.45 - AY) / 0.5), o = arch2(S, FR, AY, AR, a0, a1, 6); return s > 0 ? o : flip2(o).reverse(); };
  const onSwoop = (u, v) => Math.abs(v - swoop(u, U(2.02))) < 0.012;
  P([...archF(-1).slice(0, -1), [-W, 0.7], ...sw, [W, 0.7], ...archF(1).slice(1)].filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-3), C.red, { holes: [lamp(1), lamp(-1)], raw: onSwoop, step: 0.12 });
  P([...sw, [W, TOP], [-W, TOP]], C.cream, { holes: [pane, flip2(pane)], raw: (u, v) => onSwoop(u, v) || v > TOP - 1e-3, step: 0.12 });
  k.add(bead(S, sw, { w: 0.024, h: 0.022, step: 0.08 }), C.chr, 'chrome', { ao: 0 });
  // 驾驶室顶（货厢顶在 buildRoof，可单独掀开）
  P([[-uB, TOP], [uB, TOP], [uB, S.V], [-uB, S.V]], C.cream, { step: [0.13, 0.11], raw: (u, v) => v < TOP + 1e-3 || v > S.V - 1e-3 });
  k.add(bead(S, [[-uB, 2.09], [uB, 2.09]], { w: 0.02, h: 0.03, step: 0.1 }), C.cream, 'paint', { ao: 0 });
  // 大灯、转向灯、徽章、格栅
  for (const s of sides) {
    k.at(mount(S, s * hx, 0.86, 0.012), (q) => headlamp(q, 0.148)); k.at(mount(S, s * S.ux(0.86), 1.06), (q) => lampDot(q, 0.045, '#ff9a1a', 'warm'));
    const f = at(s); k.add(bead(S, f(pane), { w: 0.03, h: 0.02, closed: true, step: 0.1 }), C.rub, 'rubber', { ao: 0 }); k.add(bead(S, f(pane), { w: 0.008, h: 0.01, lift: 0.016, closed: true, n: 3, step: 0.1 }), C.chr, 'chrome', { ao: 0 }); g.add(panel(S, f(pane), { lift: -0.016, edge: 0 }), '#ffffff', 'glassy', { ao: 0 });
    // 雨刷：贴着玻璃弧面
    const a = [s * 0.3, 1.36], b = [s * 0.56, 1.62]; k.at(mount(S, a[0], a[1] - 0.03, 0.02), (q) => q.add(cyl(0.02, 0.016, 0.04, 10, 0.004), C.chr, 'chrome', { rx: HPI, ao: 0 })); k.add(bead(S, [a, b], { w: 0.007, h: 0.012, lift: 0.03, n: 3 }), C.chr, 'metal', { ao: 0 }); k.add(bead(S, [[b[0] - s * 0.2, b[1] - 0.17], [b[0] + s * 0.12, b[1] + 0.14]], { w: 0.007, h: 0.02, lift: 0.008, n: 3 }), C.rub, 'rubber', { ao: 0 });
  }
  k.at(mount(S, 0, 1.03, 0.006), (q) => { q.add(lathe([[0.158, 0], [0.16, 0.02], [0.145, 0.032], [0.13, 0.02], [0.125, 0]], 26, 0.003, { smooth: true }), C.gold, 'gold', { rx: HPI, ao: 0 }); q.add(cyl(0.128, 0.128, 0.02, 24, 0.002), C.red, 'gloss', { rx: HPI, ao: 0 }); q.add(box(0.028, 0.18, 0.016, 0.005), C.cream, 'gloss', { z: 0.016, ao: 0 }); q.add(tube([[0.055, 0.05, 0], [0.02, 0.072, 0], [-0.045, 0.058, 0], [-0.045, 0.012, 0], [0.045, -0.012, 0], [0.045, -0.058, 0], [-0.02, -0.072, 0], [-0.055, -0.05, 0]], 0.014, 20, 6), C.cream, 'gloss', { z: 0.018, ao: 0 }); });
  k.add(panel(S, rect2(-0.35, 0.575, 0.35, 0.735, 0.075, 5), { lift: 0.004, edge: 0.004, deep: 0.01 }), '#1c1314', 'satin', { ao: 0 }); k.add(bead(S, rect2(-0.35, 0.575, 0.35, 0.735, 0.075, 5), { w: 0.016, h: 0.022, closed: true, step: 0.08 }), C.chr, 'chrome', { ao: 0 }); for (let i = 0; i < 4; i++) k.add(bead(S, [[-0.33, 0.605 + i * 0.033], [0.33, 0.605 + i * 0.033]], { w: 0.008, h: 0.018, lift: 0.004, n: 3, step: 0.1 }), C.chr, 'chrome', { ao: 0 });
  // 遮阳帽檐：红漆，从挡风玻璃上沿挑出来
  { const n = 14, pos = [], q = new THREE.Vector3(), N = new THREE.Vector3(), W2 = S.ux(0.86); for (let i = 0; i <= n; i++) { const u = -W2 + (2 * W2 * i) / n; S.at(u, 2.035, q); S.normal(u, 2.035, N); const d = 0.2 - 0.05 * (u / W2) ** 2; pos.push([q.clone().addScaledVector(N, 0.005), q.clone().add(new THREE.Vector3(N.x * d * 0.6, -0.055, d)), N.clone()]); } const vis = new Sheet((u, v, o) => { const f = Math.min(n - 1e-4, Math.max(0, u * n)), i = f | 0, t = f - i, a = pos[i], b = pos[i + 1], e = v; o.lerpVectors(a[0], a[1], e); q.lerpVectors(b[0], b[1], e); o.lerp(q, t); o.y += 0.035 * Math.sin(e * PI); });
    k.add(panel(vis, rect2(0.01, 0, 0.99, 1, 0.03, 3), { step: [1 / n, 0.25], edge: 0.008, deep: 0.012 }), C.red, 'paint', { ao: 0 }); k.add(panel(vis, rect2(0.01, 0, 0.99, 1, 0.03, 3), { step: [1 / n, 0.25], edge: 0, flip: true, lift: 0.012 }), C.dk, 'satin', { ao: 0 }); }
  // —— 尾门框：一整片带孔的铁皮，外沿跟着车身截面走
  { const q = new THREE.Vector3(), out = [], N = 10; for (let i = 0; i <= 8; i++) { S.at(uE, 0.45 + ((TOP + 0.045 - 0.45) * i) / 8, q); out.push([-q.x, q.y]); } for (let i = 1; i <= N; i++) { S.at(uE, 2.1 + ((S.V - 2.1) * i) / N, q); out.push([-q.x, q.y]); } const all = [...out, ...out.slice(0, -1).reverse().map(([x, y]) => [-x, y])], face = new Sheet((u, v, o) => o.set(-u, v, Z0 - 0.012));
    const hole = round2([[-0.865, 0.665], [0.865, 0.665], [0.865, 2.0], [0.7, 2.135], [-0.7, 2.135], [-0.865, 2.0]], [0.05, 0.05, 0.12, 0.2, 0.2, 0.12], 4);
    k.add(panel(face, all, { holes: [hole], step: 0.3, edge: 0.014, deep: 0.09 }), (x, y) => (y > BELT ? C.cream : C.red), 'paint', { ao: 0 }); k.add(bead(face, hole, { w: 0.022, h: 0.024, closed: true, step: 0.3 }), C.rub, 'rubber', { ao: 0 });
    k.add(box(1.86, 0.16, 0.06, 0.02), C.red, 'paint', { y: 0.56, z: Z0 - 0.02, ao: 0 }); for (const s of sides) for (const y of [0.86, 1.72]) k.at({ x: 0.945 * s, y, z: Z0 - 0.03 }, (q) => { q.add(cyl(0.026, 0.026, 0.15, 10, 0.006), C.chr, 'chrome', { ao: 0 }); q.add(box(0.05, 0.11, 0.014, 0.004), C.chr, 'chrome', { x: 0.02 * s, z: 0.012, ao: 0 }); }); }
  interior(k, S, L, Z0, zr); chassis(k, L, Z0, zr);
  k.at({ y: 0 }, () => cabin(k, S, uB));
  // 泥与灰：轮子后方甩起来的泥、裙边的土、车门缝的积灰
  soil(k, i0, { mud: ((f) => (x, y, z) => (y < 1.15 && Math.abs(x) > 0.86 ? f(x, y, z) : y < 0.55 ? f(x, y, z) * 0.7 : 0))(splash([FR, zr], { top: 0.66, k: 0.72 })), dark: (x, y, z, nx, ny) => (y < 0.62 ? (0.62 - y) * 0.5 : 0) + (ny < -0.4 ? 0.25 : 0) });
  return { S, zr };
}
/** 假内景的玻璃：上缘映天，下缘发暗 */
const _g = new THREE.Color(), _g2 = new THREE.Color('#0b1c1e'); function glassTint(x, y) { return _g.set('#2f5a5a').lerp(_g2, Math.min(1, Math.max(0, (1.84 - y) / 0.22))); }

/** 货厢内饰：木地板、胶合板护墙、奶油漆铁皮与加强筋、顶灯、隔板 */
function interior(k, S, L, Z0, zr) {
  const a = S.uz(0.77), b = S.uz(Z0 + 0.02), warm = (z) => { const _z = Math.min(1, Math.max(0, (0.6 - z) / (0.6 - Z0))); return _z; }, inC = new THREE.Color('#e9d5ab'), sh = new THREE.Color('#8a5f38'), t = new THREE.Color();
  const wall = (x, y, z) => t.copy(sh).lerp(inC, 0.35 + 0.65 * (1 - warm(z) * 0.25) * Math.min(1, Math.max(0, (y - 0.7) / 0.9)));
  for (const s of [1, -1]) {
    const f = s > 0 ? (p) => p : flip2; k.add(panel(S, f([[a, 0.66], [b, 0.66], [b, 1.3], [a, 1.3]]), { flip: true, lift: 0.055, edge: 0, step: 0.3 }), '#a86f3e', 'wood', { ao: 0 });
    k.add(panel(S, f([[a, 1.3], [b, 1.3], [b, 2.1], [a, 2.1]]), { flip: true, lift: 0.05, edge: 0, step: 0.2 }), wall, [0.6, 0, 0.1], { ao: 0 }); k.add(bead(S, f([[a, 1.3], [b, 1.3]]), { flip: true, lift: 0.05, w: 0.025, h: 0.03, step: 0.6 }), '#7d4d28', 'wood', { ao: 0 });
    for (let z = Z0 + 0.42; z < 0.7; z += 0.62) k.add(bead(S, f([[S.uz(z), 1.32], [S.uz(z), 2.14]]), { flip: true, lift: 0.045, w: 0.035, h: 0.035, step: 0.2, n: 3 }), '#e2cda0', [0.6, 0, 0.08], { ao: 0 });
    k.add(tube([[0.875 * s, 1.52, 0.6], [0.86 * s, 1.52, (0.6 + Z0) / 2], [0.875 * s, 1.52, Z0 + 0.2]], 0.014, 10, 6), C.chr, 'chrome', { ao: 0 }); // 系物杆 + 一截红绑带
    k.add(box(0.012, 0.42, 0.05, 0.003), '#d8431f', 'cloth', { x: 0.868 * s, y: 1.32, z: Z0 + 0.95 + (s > 0 ? 0.3 : 0), ao: 0 });
    k.add(taper(0.24, 0.3, 1.1, 0.2, 0.84, 0.06), '#d9c08d', 'satin', { x: 0.79 * s, y: 0.82, z: zr });
  }
  // 地板：木条 + 镀锌压条
  const n = 9, w = 1.76 / n, len = 0.78 - Z0; k.add(box(1.82, 0.1, len, 0.02), '#4a3022', 'matte', { y: 0.64, z: (0.78 + Z0) / 2 }); const r = makeRng(4);
  for (let i = 0; i < n; i++) k.add(box(w - 0.012, 0.03, len - 0.02, 0.005), i % 2 ? '#a9713f' : '#b98049', 'polished', { x: -0.88 + w * (i + 0.5), y: 0.693, z: (0.78 + Z0) / 2, k: 0.86 + r() * 0.2, ao: 0 }); for (const x of [-0.58, 0, 0.58]) k.add(box(0.022, 0.034, len - 0.04, 0.004), '#c4ced0', 'brushed', { x, y: 0.694, z: (0.78 + Z0) / 2, ao: 0 });
  k.add(box(1.76, 0.05, 0.05, 0.012), '#c4ced0', 'brushed', { y: 0.69, z: Z0 + 0.015, ao: 0 });
  // 前隔板：竖条木板 + 钢框
  for (let i = 0; i < 8; i++) k.add(box(0.216, 1.44, 0.03, 0.006), i % 2 ? '#a26a3a' : '#96602f', 'wood', { x: -0.77 + i * 0.22, y: 1.41, z: 0.765, ao: 0.3 }); for (const y of [0.78, 2.02]) k.add(box(1.76, 0.06, 0.03, 0.01), '#d9c08d', 'satin', { y, z: 0.745, ao: 0 });
}
/** 底盘：大梁、弹簧钢板、后桥、排气、挡泥板 */
function chassis(k, L, Z0, zr) {
  k.add(box(1.5, 0.1, 2.36 - Z0, 0.03), '#41332d', 'matte', { y: 0.47, z: (2.2 + Z0) / 2 }); // 翻车时整个底盘朝着镜头：大梁、横撑、传动轴、油箱都要有
  for (const x of [-0.42, 0.42]) k.add(box(0.09, 0.1, 2.2 - Z0, 0.012), '#8a4a32', 'satin', { x, y: 0.39, z: (2.1 + Z0) / 2 }); for (let i = 0; i < 5; i++) k.add(box(0.8, 0.07, 0.08, 0.01), '#7a4430', 'satin', { y: 0.39, z: 1.95 + ((Z0 + 0.2 - 1.95) * i) / 4 });
  k.add(cyl(0.04, 0.04, FR - zr - 0.3, 10, 0.01), '#b9c0c0', 'brushed', { y: 0.35, z: (FR + zr) / 2, rx: HPI, ao: 0 }); k.add(box(0.5, 0.14, 0.62, 0.04), '#a9b0ae', 'brushed', { x: 0.12, y: 0.33, z: zr + 0.92 }); for (const z of [FR, zr]) { k.add(cyl(0.05, 0.05, 1.5, 8, 0.01), '#8d8684', 'metal', { y: 0.4, z, rz: HPI }); k.add(sphere(0.13, 10, 8), '#8d8684', 'metal', { y: 0.38, z }); }
  k.both((q, s) => { for (const z of [FR, zr]) { q.add(box(0.07, 0.03, 0.9, 0.01), '#3a3335', 'metal', { x: 0.6 * s, y: 0.34, z }); q.add(taper(0.36, 0.5, 1.12, 0.34, 0.8, 0.02), '#0f0a0a', 'matte', { x: (lodKey() > 1 ? 0.76 : 0.68) * s, y: 0.62, z, ao: 0 }); } // 轮拱内衬
    q.add(box(0.3, 0.27, 0.018, 0.006), '#231c1e', 'rubber', { x: 0.84 * s, y: 0.27, z: zr - AR - 0.05, rx: 0.08, ao: 0.2 }); q.add(box(0.12, 0.05, 0.022, 0.006), C.red, 'satin', { x: 0.84 * s, y: 0.21, z: zr - AR - 0.052, rx: 0.08, ao: 0 }); });
  if (L.engine < 1) { k.add(tube([[-0.5, 0.3, 0.4], [-0.52, 0.27, zr], [-0.56, 0.3, Z0 + 0.1], [-0.58, 0.31, Z0 - 0.12]], 0.036, 14, 8), '#8b8f90', 'brushed', { ao: 0 }); k.add(ring(0.045, 0.032, 0.07, 12, 0.004), '#6a5f58', 'brushed', { x: -0.58, y: 0.31, z: Z0 - 0.14, rx: HPI, ao: 0 }); k.add(cyl(0.11, 0.11, 0.6, 12, 0.03), '#77706c', 'brushed', { x: -0.5, y: 0.28, z: 0.2, rx: HPI }); }
}
/** 驾驶室内饰：仪表台、方向盘、长条座椅（透过玻璃看得见） */
function cabin(k, S, uB) {
  k.add(panel(S, [[-uB, 0.8], [uB, 0.8], [uB, 1.34], [-uB, 1.34]], { flip: true, lift: 0.05, edge: 0, step: 0.3 }), '#5b3324', 'satin', { ao: 0 }); k.add(panel(S, [[-uB, 2.0], [uB, 2.0], [uB, S.V], [-uB, S.V]], { flip: true, lift: 0.04, edge: 0, step: 0.25 }), '#d8c193', 'cloth', { ao: 0 });
  k.add(box(1.8, 0.05, 1.15, 0.02), '#3a2620', 'matte', { y: 0.86, z: 1.33 }); k.add(box(1.4, 0.05, 0.4, 0.01), '#3a2620', 'matte', { y: 0.858, z: 2.05 }); k.add(box(1.8, 1.2, 0.03, 0.01), '#c9ad78', 'satin', { y: 1.45, z: 0.83 });
  k.add(taper(1.74, 0.26, 0.4, 1.66, 0.24, 0.06, 0, 0.06), C.red, 'gloss', { y: 1.26, z: 2.1 }); k.add(box(1.7, 0.03, 0.34, 0.012), '#2f1c18', 'leather', { y: 1.385, z: 2.16 }); k.add(box(0.34, 0.12, 0.02, 0.02), C.cream, 'satin', { x: 0.42, y: 1.28, z: 1.915, rx: -0.2, ao: 0 }); for (const x of [0.34, 0.5]) k.add(cyl(0.045, 0.045, 0.02, 14, 0.004), '#ffe9b0', [0.5, 0, 0.5], { x, y: 1.28, z: 1.905, rx: HPI - 0.2, ao: 0 });
  k.add(box(1.6, 0.18, 0.5, 0.07), C.teal, 'vinyl', { y: 1.06, z: 1.2 }); k.add(box(1.6, 0.52, 0.16, 0.07), C.teal, 'vinyl', { y: 1.36, z: 0.96, rx: -0.12 }); for (const x of [-0.4, 0, 0.4]) k.add(box(0.012, 0.5, 0.165, 0.004), '#134b48', 'vinyl', { x, y: 1.36, z: 0.963, rx: -0.12, ao: 0 });
  k.at({ x: 0.42, y: 1.36, z: 1.78, rx: 0.62 }, (q) => { q.add(torus(0.2, 0.016, 7, 28), '#f3e2bd', 'gloss', { rx: HPI, ao: 0 }); q.add(box(0.38, 0.012, 0.03, 0.004), C.chr, 'chrome', { ao: 0 }); q.add(cyl(0.05, 0.04, 0.03, 14, 0.008), C.red, 'gloss', { y: 0.01, ao: 0 }); q.add(cyl(0.022, 0.022, 0.4, 8, 0.004), '#3a2a26', 'satin', { y: -0.2, ao: 0 }); });
  k.at({ x: 0, y: 1.92, z: 2.02 }, (q) => { q.add(tube([[0, 0.02, 0], [0, -0.05, -0.01]], 0.005, 2, 4), C.ink, 'satin', { ao: 0 }); q.add(sphere(0.035, 10, 8), C.gold, 'gold', { y: -0.09, z: -0.012, ao: 0 }); }); // 挂在后视镜下的小金坠
}
/** 车顶外板 + 内顶 + 行李架（可单独隐藏，露出车厢） */
export function buildRoof(k, S, Z0, L) {
  const uB = S.uz(0.8), uE = S.uz(Z0), a = S.uz(0.77), b = S.uz(Z0 + 0.02);
  for (const s of [1, -1]) {
    const f = s > 0 ? (p) => p : flip2, raw = (u, v) => v < TOP + 1e-3 || v > S.V - 1e-3; k.add(panel(S, f([[uE, TOP], [uE, S.V], [uB, S.V], [uB, TOP]]), { raw, step: [0.3, 0.1] }), C.cream, 'paint', { ao: 0 });
    k.add(bead(S, f([[uE - 0.01, 2.09], [uB, 2.09]]), { w: 0.02, h: 0.032, step: 0.4 }), C.cream, 'paint', { ao: 0 });
    k.add(panel(S, f([[uE - 0.02, 2.58], [uE - 0.02, 2.72], [uB + 0.03, 2.72], [uB + 0.03, 2.58]]), { lift: 0.004, edge: 0.003, deep: 0.006, step: 0.4 }), C.red, 'paint', { ao: 0 }); // 两道红条纹
    for (let z = Z0 + 0.36; z < 0.7; z += 0.72) k.add(bead(S, f([[S.uz(z), 2.2], [S.uz(z), S.V]]), { w: 0.022, h: 0.01, step: 0.14 }), C.cream, 'paint', { ao: 0 }); // 横向压筋
    k.add(panel(S, f([[a, 2.08], [b, 2.08], [b, S.V], [a, S.V]]), { flip: true, lift: 0.045, edge: 0, step: 0.3 }), '#ead9b2', [0.6, 0, 0.12], { ao: 0 });
    for (let z = Z0 + 0.42; z < 0.7; z += 0.62) k.add(bead(S, f([[S.uz(z), 2.12], [S.uz(z), S.V]]), { flip: true, lift: 0.04, w: 0.03, h: 0.03, step: 0.2, n: 3 }), '#dcc698', [0.6, 0, 0.1], { ao: 0 });
  }
  k.add(box(0.16, 0.03, 0.34, 0.012), C.chr, 'chrome', { y: 2.29, z: Z0 + 0.75, ao: 0 }); k.add(box(0.12, 0.03, 0.29, 0.012), '#ffe2a0', 'warm', { y: 2.275, z: Z0 + 0.75, ao: 0 }); // 车厢顶灯
  // 尾檐示宽灯座
  k.add(box(0.76, 0.05, 0.07, 0.016), C.red, 'paint', { y: 2.335, z: Z0 + 0.03, ao: 0 });
  rack(k, Z0, L);
}
/** 行李架与杂物：旧皮箱、油布包、奶瓶箱、卷毯、备胎 */
function rack(k, Z0, L) {
  const a = Z0 + 0.32, b = 0.5, m = (a + b) / 2, Y = 2.48, tubeR = 0.018;
  k.both((q, s) => { q.add(tube([[0.7 * s, Y, a], [0.72 * s, Y, a + 0.1], [0.72 * s, Y, m], [0.72 * s, Y, b - 0.1], [0.66 * s, Y + 0.02, b]], tubeR, 14, 7), C.chr, 'chrome', { ao: 0 }); for (const z of [a + 0.12, m, b - 0.12]) { q.add(cyl(0.013, 0.013, 0.15, 7, 0.003), C.chr, 'chrome', { x: 0.72 * s, y: Y - 0.08, z, ao: 0 }); q.add(cyl(0.035, 0.04, 0.02, 10, 0.006), C.rub, 'rubber', { x: 0.72 * s, y: Y - 0.155, z, ao: 0 }); } });
  for (let i = 0; i < 7; i++) k.add(cyl(0.012, 0.012, 1.42, 7, 0.002), C.chr, 'chrome', { y: Y - 0.012, z: a + 0.06 + (i * (b - a - 0.12)) / 6, rz: HPI, ao: 0 }); k.add(tube([[-0.7, Y, a], [0, Y + 0.02, a - 0.02], [0.7, Y, a]], tubeR, 10, 7), C.chr, 'chrome', { ao: 0 });
  const y = Y + 0.012;
  // 旧皮箱：包角、皮带、铜扣、提手
  k.at({ x: -0.3, y: y + 0.11, z: b - 0.4, ry: 0.07 }, (q) => { q.add(box(0.64, 0.22, 0.44, 0.045), '#a35e33', 'leather'); q.both((c, s) => { c.add(box(0.05, 0.232, 0.452, 0.012), '#5f331d', 'leather', { x: 0.18 * s, ao: 0 }); c.add(box(0.045, 0.045, 0.012, 0.004), C.gold, 'brass', { x: 0.18 * s, y: 0.0, z: -0.232, ao: 0 }); if (lodKey()) for (const z of [-1, 1]) c.add(box(0.08, 0.08, 0.08, 0.03), '#6b3a22', 'leather', { x: 0.29 * s, y: 0.08, z: 0.19 * z, ao: 0 }); }); q.add(tube([[-0.09, 0, -0.22], [-0.06, 0.02, -0.27], [0.06, 0.02, -0.27], [0.09, 0, -0.22]], 0.012, 8, 6), '#5f331d', 'leather', { ao: 0 }); });
  // 奶瓶箱：这车以前真送过牛奶
  k.at({ x: 0.36, y: y + 0.09, z: b - 0.42, ry: -0.08 }, (q) => { for (const z of [-0.17, 0.17]) q.add(box(0.5, 0.17, 0.022, 0.006), C.teal, 'satin', { z }); for (const x of [-0.24, 0.24]) q.add(box(0.022, 0.17, 0.34, 0.006), C.teal, 'satin', { x }); q.add(box(0.48, 0.02, 0.33, 0.004), '#154f4c', 'satin', { y: -0.075 }); for (let i = 0; i < 6; i++) { const p = { x: -0.155 + (i % 3) * 0.155, z: i < 3 ? -0.075 : 0.08 }; q.add(lathe(lodKey() > 1 ? [[0.05, -0.08], [0.056, -0.06], [0.056, 0.05], [0.03, 0.1], [0.026, 0.14], [0.031, 0.15]] : [[0.056, -0.06], [0.056, 0.05], [0.029, 0.11], [0.031, 0.15]], 9, 0, { smooth: true }), '#fffaf0', 'gloss', { ...p, ao: 0 }); q.add(cyl(0.032, 0.03, 0.02, 8, 0.004), i % 2 ? C.red : C.gold, 'metal', { ...p, y: 0.155, ao: 0 }); } });
  // 卷毯
  k.at({ y: y + 0.12, z: b - 0.86, rz: HPI }, (q) => { q.add(cyl(0.12, 0.12, 1.22, 16, 0.03), '#b83a22', 'fabric'); for (const x of [-0.5, -0.42, 0.42, 0.5]) q.add(cyl(0.1225, 0.1225, 0.03, 16, 0), '#f3d9a0', 'fabric', { y: x, ao: 0 }); for (const x of [-0.27, 0.27]) q.add(cyl(0.127, 0.127, 0.05, 16, 0.008), '#5f331d', 'leather', { y: x, ao: 0 }); if (lodKey()) for (const s of [1, -1]) for (let i = 0; i < 3; i++) q.add(torus(0.03 + i * 0.032, 0.011, 4, 10 + i * 2), i % 2 ? '#8f2a18' : '#f3d9a0', 'fabric', { y: 0.612 * s, rx: HPI, ao: 0 }); });
  // 备胎平躺在后段
  k.at({ y: y + 0.105, z: a + 0.46, rz: HPI }, (q) => wheel(q, { R: 0.35, w: 0.19, white: false, cap: 'dish', sides: [1], seg: [9, 13, 18][lodKey()], lite: lodKey() < 2 })); k.add(box(0.05, 0.02, 0.78, 0.004), '#5f331d', 'leather', { y: y + 0.215, z: a + 0.46, ao: 0 }); k.add(box(0.78, 0.02, 0.05, 0.004), '#5f331d', 'leather', { y: y + 0.216, z: a + 0.46, ao: 0 });
  if (L.nitro >= 1) { // 氮气瓶：绑在备胎两侧，追车时抬眼就看得见
    const bottle = (q, long = 0.5) => { q.add(capsule(0.085, long, 5, 14), '#2795b4', 'paint', { rx: HPI, ao: 0 }); for (const z of lodKey() ? [-0.14, 0.14] : [0.14]) q.add(cyl(0.091, 0.091, 0.035, 14, 0.006), C.chr, 'chrome', { z, rx: HPI, ao: 0 }); q.add(cyl(0.0885, 0.0885, 0.08, 14, 0), C.gold, 'gloss', { rx: HPI, ao: 0 }); q.add(cyl(0.028, 0.034, 0.09, 10, 0.008), C.gold, 'brass', { z: -0.37, rx: HPI, ao: 0 }); if (lodKey()) q.add(tube([[0, 0, -0.4], [0, -0.05, -0.46], [0, -0.16, -0.44]], 0.012, 6, 5), C.rub, 'rubber', { ao: 0 }); };
    const n = 1 + (L.nitro >= 3) + (L.nitro >= 6); for (const s of [1, -1]) for (let i = 0; i < Math.min(2, n); i++) k.at({ x: 0.53 * s, y: y + 0.09 + i * 0.165, z: a + 0.5 }, bottle); if (n > 2) k.at({ y: y + 0.31, z: a + 0.46 }, bottle);
    for (const s of [1, -1]) k.add(box(0.21, 0.02, 0.05, 0.004), '#5f331d', 'leather', { x: 0.53 * s, y: y + 0.18 + (n > 1 ? 0.165 : 0), z: a + 0.62, ao: 0 });
  }
  if (L.engine >= 7) k.at({ y: 2.33, z: 1.3 }, () => { k.add(taper(0.7, 0.3, 0.66, 0.58, 0.44, 0.07, 0, -0.05), C.chr, 'chrome', { y: 0.12 }); k.add(box(0.52, 0.17, 0.05, 0.03), '#140d0d', 'satin', { y: 0.13, z: 0.3 }); for (let i = 0; i < 3; i++) k.add(box(0.5, 0.022, 0.05, 0.006), C.red, 'gloss', { y: 0.075 + i * 0.055, z: 0.32, rx: 0.4, ao: 0 }); }); // 车顶进气口
}
/** 升级外挂件 */
export function buildMods(k, S, L, Z0, zr) {
  const A = L.armor, E = L.engine, N = L.nitro, st = C.steel, U = (z) => S.uz(z), weld = (z0, z1, y0, y1) => { for (const s of [1, -1]) { const f = s > 0 ? (p) => p : flip2, r = rect2(U(z1), y0, U(z0), y1, 0.05, 3); k.add(panel(S, f(r), { lift: 0.03, edge: 0.008, deep: 0.035 }), '#a9b7ba', [0.42, 0.55, 0], { ao: 0 }); studs(k, new Lift(S, 0.03), f([[U(z1) + 0.05, y1 - 0.05], [U(z0) - 0.05, y1 - 0.05]]), 0.16, 0.02, C.chr, 'metal'); studs(k, new Lift(S, 0.03), f([[U(z1) + 0.05, y0 + 0.05], [U(z0) - 0.05, y0 + 0.05]]), 0.16, 0.02, C.chr, 'metal'); } };
  if (A >= 1) { k.both((q, s) => q.add(tube([[0.46 * s, 0.4, 2.62], [0.5 * s, 0.76, 2.8], [0.42 * s, 1.12, 2.7]], 0.036, 12, 9), C.chr, 'chrome', { ao: 0 })); for (const [y, w, z] of [[0.62, 0.98, 2.76], [0.84, 0.98, 2.8], [1.06, 0.86, 2.735]]) k.add(cyl(0.027, 0.027, w, 9, 0.004), C.chr, 'chrome', { y, z, rz: HPI, ao: 0 }); }
  if (A >= 3) { weld(zr + 0.6, 0.72, 0.54, 1.12); weld(Z0 + 0.06, zr - 0.6, 0.54, 1.12); }
  if (A >= 5) { for (const s of [1, -1]) { const f = s > 0 ? (p) => p : flip2; for (let i = 0; i < 4; i++) k.add(bead(S, f([[0.1 + i * 0.22, 1.35], [0.1 + i * 0.2, 2.0]]), { w: 0.014, h: 0.03, lift: 0.035, n: 3 }), st, 'metal', { ao: 0 }); } for (const y of [1.52, 1.78]) k.add(bead(S, [[-0.92, y], [0.92, y]], { w: 0.014, h: 0.026, lift: 0.04, n: 3, step: 0.1 }), st, 'metal', { ao: 0 }); weld(0.58, 0.74, 1.24, 1.98); weld(Z0 + 0.04, Z0 + 0.2, 1.24, 1.98); }
  if (A >= 8) { k.add(hexa([[-1.05, 0.2, 2.62], [1.05, 0.2, 2.62], [-1.0, 0.78, 2.62], [1.0, 0.78, 2.62], [-0.9, 0.16, 3.0], [0.9, 0.16, 3.0], [-0.9, 0.5, 2.76], [0.9, 0.5, 2.76]], 0.04, 0.2), C.gold, 'paint'); for (let i = -2; i < 3; i++) k.add(hexa([[-0.09, 0, 0], [0.09, 0, 0], [0.03, 0.42, -0.24], [0.21, 0.42, -0.24], [-0.09, 0, 0.012], [0.09, 0, 0.012], [0.03, 0.42, -0.228], [0.21, 0.42, -0.228]].map(([x, y, z]) => [x + i * 0.38 - 0.06, y * 0.78 + 0.18, z + 3.0]), 0), C.ink, 'satin', { ao: 0 }); k.both((q, s) => { for (const x of [0.35, 0.8]) q.add(cyl(0.03, 0.03, 0.03, 8, 0.008), C.chr, 'metal', { x: x * s, y: 0.6, z: 2.76, rx: 1.0, ao: 0 }); }); }
  if (E >= 1) fine(() => k.both((q, s) => { if (s > 0 && E < 3) return; q.add(tube([[0.5 * s, 0.3, zr], [0.58 * s, 0.32, Z0 + 0.1], [0.6 * s, 0.33, Z0 - 0.16]], 0.055, 10, 10), C.chr, 'chrome', { ao: 0 }); q.add(lathe([[0.05, 0], [0.066, 0.0], [0.078, 0.16], [0.07, 0.175], [0.056, 0.16], [0.045, 0.04]], 16, 0.004, { smooth: true }), C.chr, 'chrome', { x: 0.6 * s, y: 0.33, z: Z0 - 0.12, rx: -HPI, ao: 0 }); q.add(cyl(0.05, 0.05, 0.01, 12, 0), '#0d0808', 'matte', { x: 0.6 * s, y: 0.33, z: Z0 - 0.17, rx: HPI, ao: 0 }); }));
  if (E >= 4) k.both((q, s) => { q.add(tube([[0.98 * s, 0.5, 0.56], [1.09 * s, 0.6, 0.74], [1.1 * s, 1.1, 0.76], [1.08 * s, 2.0, 0.76], [1.09 * s, 2.42, 0.74], [1.12 * s, 2.58, 0.64]], 0.05, lodKey() > 1 ? 26 : 14, 10), C.chr, 'chrome', { ao: 0 }); q.add(cyl(0.074, 0.074, 0.72, 14, 0.012), '#c4ced0', 'brushed', { x: 1.092 * s, y: 1.5, z: 0.76, ao: 0 }); for (let i = 0; i < 6; i++) q.add(box(0.012, 0.055, 0.04, 0.004), '#2a2224', 'matte', { x: 1.163 * s, y: 1.22 + i * 0.11, z: 0.76, ao: 0 }); });
  if (N >= 1) {
    fine(() => k.both((q, s) => { q.add(lathe([[0.043, 0], [0.064, 0.02], [0.085, 0.18], [0.095, 0.21], [0.084, 0.21], [0.06, 0.05]], 18, 0.004, { smooth: true }), '#b9a58c', 'metal', { x: 0.3 * s, y: 0.31, z: Z0 - 0.05, rx: -HPI, ao: 0 }); q.add(cyl(0.057, 0.057, 0.01, 14, 0), '#1d3f66', [0.4, 0, 0.35], { x: 0.3 * s, y: 0.31, z: Z0 - 0.09, rx: HPI, ao: 0 }); })); }
}
/** 抬高一层的曲面，给焊在车身外的钢板打铆钉用 */
class Lift extends Sheet { constructor(S, h) { super(null); this.S = S; this.h = h; this._n = new THREE.Vector3(); } at(u, v, o) { this.S.at(u, v, o); return o.addScaledVector(this.S.normal(u, v, this._n), this.h); } }

/** 前保险杠：跟着车头弧度走的镀铬大杠 + 护角 + 黄雾灯。单独一块，挨撞会歪 */
export function buildBumper(k, S) {
  const w = S.ux(0.97) + 0.12, bar = new Sheet((u, v, o) => { S.at(u, 0.48, o); const z = o.z; o.y = 0.48 + v; o.z = z + 0.085 + 0.02 * Math.cos((v / 0.1) * HPI); o.x *= 1.06; });
  k.add(panel(bar, rect2(-w, -0.085, w, 0.085, 0.07, 5), { step: [0.1, 0.045], edge: 0.02, deep: 0.05 }), C.chr, 'chrome', { ao: 0 }); k.add(bead(bar, [[-w + 0.1, 0], [w - 0.1, 0]], { w: 0.022, h: 0.014, step: 0.1 }), C.rub, 'rubber', { ao: 0 });
  k.both((q, s) => { q.add(capsule(0.05, 0.2, 5, 12), C.chr, 'chrome', { x: 0.5 * s, y: 0.5, z: 2.63, sz: 0.9, ao: 0 }); q.at({ x: 0.66 * s, y: 0.655, z: 2.6 }, () => headlamp(q, 0.07, { color: '#ffd45e', glow: 'warm' })); q.add(cyl(0.012, 0.012, 0.09, 6, 0), C.chr, 'chrome', { x: 0.66 * s, y: 0.58, z: 2.57, ao: 0 }); });
  soil(k, 0, { mud: (x, y, z) => (y < 0.46 ? (vnoise(x * 9, y * 9, z * 9) - 0.45) * 0.9 : 0) });
}
/** 尾部：保险杠踏板 + 尾灯组（会随刹车变亮，单独一块） */
export function buildTail(k, lit, Z0) {
  const z = Z0 - 0.1, i0 = k.pos.length / 3; k.add(extrude(rrect(1.98, 0.13, 0.05, 4), 0.14, 0.03), C.chr, 'chrome', { y: 0.45, z, ao: 0 }); k.add(box(1.2, 0.02, 0.15, 0.006), C.rub, 'rubber', { y: 0.52, z, ao: 0 }); for (let i = 0; i < 9; i++) k.add(box(0.02, 0.012, 0.13, 0.003), '#3a3032', 'rubber', { x: -0.52 + i * 0.13, y: 0.533, z, ao: 0 });
  k.both((q, s) => { q.add(box(0.05, 0.09, 0.22, 0.012), '#3a3335', 'metal', { x: 0.55 * s, y: 0.44, z: Z0 + 0.03, ao: 0 });
    // 尾灯三连：镀铬座子里红、橙、白
    q.add(box(0.33, 0.125, 0.05, 0.03), C.chr, 'chrome', { x: 0.75 * s, y: 0.6, z: Z0 - 0.055, ao: 0 });
    for (const [x, r, c, g] of [[0.855, 0.05, '#ff1404', 1], [0.74, 0.042, '#ff9018', 0.5], [0.65, 0.034, '#fff1d8', 0.3]]) { q.add(ring(r + 0.008, r, 0.02, 14, 0), C.chr, 'chrome', { x: x * s, y: 0.6, z: Z0 - 0.084, rx: HPI, ao: 0 }); (g === 1 ? lit : q).add(lathe([[r, 0], [r * 0.9, 0.018], [r * 0.5, 0.028], [0, 0.031]], 12, 0, { smooth: true }), c, [0.25, 0, g], { x: x * s, y: 0.6, z: Z0 - 0.082, rx: -HPI, ao: 0 }); }
    // 高位刹车灯：车尾檐两角 + 中间三联
    lit.add(lathe([[0.045, 0], [0.04, 0.03], [0.022, 0.045], [0, 0.048]], 12, 0, { smooth: true }), '#ff1404', [0.25, 0, 1], { x: 0.62 * s, y: 2.21, z: Z0 - 0.02, rx: -HPI, ao: 0 }); q.add(ring(0.056, 0.045, 0.02, 12, 0), C.chr, 'chrome', { x: 0.62 * s, y: 2.21, z: Z0 - 0.02, rx: HPI, ao: 0 }); });
  for (const x of [-0.24, 0, 0.24]) lit.add(box(0.16, 0.034, 0.02, 0.008), '#ff1404', [0.25, 0, 1], { x, y: 2.335, z: Z0 - 0.01, ao: 0 });
  soil(k, i0, { mud: (x, y, zz) => (y < 0.62 ? (vnoise(x * 8, y * 9, zz * 8) - 0.42) * 1.1 : 0) });
}
/** 尾门。铰链在 x=0，门板向 −s 方向伸展；外侧朝 −Z */
export function buildDoor(k, s) {
  const W = 0.925, H0 = -0.61, H1 = 0.94, y1 = 0.02, bulge = (y) => 0.03 * (1 - ((y - 0.16) / 0.85) ** 2), D = new Sheet((u, v, o) => o.set(-u, v, -0.035 - bulge(v) * (1 - 0.25 * (Math.abs(u) / W - 0.5) ** 2))), In = new Sheet((u, v, o) => o.set(u, v, 0.03));
  const f = s > 0 ? (p) => p : flip2, fi = (p) => p.map(([u, v]) => [-s * u, v]), win = round2([[0.17, 0.42], [0.79, 0.42], [0.79, 0.77], [0.22, 0.77]], [0.07, 0.07, 0.08, 0.12], 4), top = round2([[0.004, y1], [0.004, 0.83], [0.17, H1], [W, H1], [W, y1]], [0, 0.12, 0.1, 0.02, 0], 4), low = round2([[0.004, y1], [0.004, H0], [W, H0], [W, y1]], [0, 0.03, 0.03, 0]), raw = (u, v) => Math.abs(v - y1) < 1e-3;
  k.add(panel(D, f(low), { raw, edge: 0.014, deep: 0.05 }), C.red, 'paint', { ao: 0 }); k.add(panel(D, f(top), { raw, holes: [f(win)], edge: 0.014, deep: 0.05 }), C.cream, 'paint', { ao: 0 }); k.add(bead(D, f([[0.01, y1], [W - 0.01, y1]]), { w: 0.026, h: 0.022, step: 0.3 }), C.chr, 'chrome', { ao: 0 });
  k.add(bead(D, f(rect2(0.09, -0.53, W - 0.09, -0.08, 0.06)), { w: 0.014, h: 0.008, closed: true, step: 0.2 }), C.red, 'paint', { ao: 0 });
  k.add(bead(D, f(win), { w: 0.022, h: 0.018, closed: true }), C.rub, 'rubber', { ao: 0 }); k.add(panel(D, f(win), { lift: -0.02, edge: 0 }), (x, y) => _g.set('#2f5a5a').lerp(_g2, Math.min(1, Math.max(0, (0.77 - y) / 0.16))), 'glassy', { ao: 0 });
  // 里侧：压型铁皮 + 青绿软包 + 反光三角
  k.add(panel(In, fi(round2([[0.01, H0 + 0.005], [W - 0.005, H0 + 0.005], [W - 0.005, H1 - 0.005], [0.17, H1 - 0.005], [0.01, 0.83]], [0.03, 0.03, 0.02, 0.1, 0.12])), { holes: [fi(win)], edge: 0.01, deep: 0.03, step: 0.4 }), '#ecd9ae', 'gloss', { ao: 0 });
  for (const [a, b] of [[-0.54, -0.06], [0.02, 0.34]]) { k.add(panel(In, fi(rect2(0.1, a, W - 0.09, b, 0.05)), { lift: 0.014, edge: 0.014, deep: 0.016, step: 0.3 }), a < -0.1 ? '#a86f3e' : '#c9aa72', a < -0.1 ? 'wood' : 'satin', { ao: 0 }); }
  k.add(bead(In, fi(win), { w: 0.02, h: 0.016, closed: true }), C.rub, 'rubber', { ao: 0 }); k.add(panel(In, fi(win), { lift: 0, edge: 0 }), '#173033', 'glassy', { ao: 0 });
  k.add(extrude([[-0.09, -0.07], [0.09, -0.07], [0, 0.085]], 0.012, 0.004), '#ff3a1c', [0.2, 0, 0.35], { x: -s * 0.47, y: -0.3, z: 0.055, ao: 0 });
  // 把手、门闩杆、铰链片
  if (s > 0) { k.add(tube([[-s * (W - 0.09), 0.06, -0.075], [-s * (W - 0.09), 0.08, -0.12], [-s * (W - 0.09), 0.26, -0.12], [-s * (W - 0.09), 0.28, -0.075]], 0.014, 10, 7), C.chr, 'chrome', { ao: 0 }); } k.add(cyl(0.012, 0.012, 1.4, 7, 0.002), C.chr, 'chrome', { x: -s * (W - 0.045), y: 0.16, z: -0.07, ao: 0 }); for (const y of [-0.5, 0.16, 0.8]) k.add(box(0.05, 0.045, 0.03, 0.008), C.chr, 'chrome', { x: -s * (W - 0.045), y, z: -0.068, ao: 0 });
  for (const y of [-0.31, 0.55]) k.add(extrude([[0, -0.03], [0.2, -0.014], [0.2, 0.014], [0, 0.03]], 0.014, 0.004), C.chr, 'chrome', { x: 0, y, z: -0.075, ...(s > 0 ? { ry: PI } : {}), ao: 0 });
  soil(k, 0, { mud: (x, y, z) => (z < 0.02 ? Math.max(0, -y - 0.32) * 1.5 + (y < -0.1 ? (vnoise(x * 7, y * 9, 3) - 0.6) * 1.2 : 0) : 0) });
}
/** 损伤贴片：露底漆、焦痕、凹坑，按 drawRange 逐渐显现 */
export function buildDamage(S, Z0) {
  const k = new Kit({ ao: 0 }), r = makeRng(11), blob = (u, v, R, n = 9, e = 1) => Array.from({ length: n }, (_, j) => { const a = (j / n) * PI * 2, q = R * r.range(0.55, 1.2); return [u + Math.cos(a) * q * 1.5 * e, v + Math.sin(a) * q]; });
  // 车尾是玩家一直盯着的那一面：门楣、门框、踏板保险杠各挨几下，和别处的伤穿插着出现
  const q = makeRng(23), flat = (z) => new Sheet((u, v, o) => o.set(-u, v, z)), top = flat(Z0 - 0.029), bar = flat(Z0 - 0.174), step = new Sheet((u, v, o) => o.set(-u, 0.535, Z0 - 0.1 - v)), rust = '#a8562a', bare = '#b9c2c2';
  const nick = (F, u, v, R, c, w = 1.3) => { const lean = lodKey() < 2; k.add(panel(F, blob2(u, v, R, w), { lift: 0.002, edge: 0 }), F === top ? '#6e2212' : '#4b403c', 'matte'); if (!lean || R > 0.03) k.add(panel(F, blob2(u, v, R * 0.55, w), { lift: 0.004, edge: 0 }), c, c === bare ? 'brushed' : 'matte'); }, blob2 = (u, v, R, w) => Array.from({ length: 9 }, (_, j) => { const a = ((j + q.range(-0.3, 0.3)) / 9) * PI * 2, d = R * q.range(0.72, 1.12); return [u + Math.cos(a) * d * w, v + Math.sin(a) * d]; });
  const gash = (F, u, v, du, dv, c = '#dfe6e6') => k.add(bead(F, [[u - du, v - dv], [u, v + dv * 0.3], [u + du, v + dv]], { w: 0.005, h: 0.003, lift: 0.004, n: 2 }), c, 'brushed');
  const tail = [() => gash(bar, 0.62, 0.45, 0.2, 0.02, '#5a4a44'), () => nick(top, -0.34, 2.2, 0.03, bare, 1.9), () => { nick(bar, -0.84, 0.455, 0.036, rust, 2.2); gash(bar, -0.6, 0.44, 0.16, -0.015, '#5a4a44'); }, () => { gash(top, 0.38, 2.215, 0.17, 0.018); gash(top, 0.44, 2.19, 0.12, 0.012); }, () => nick(top, 0.92, 1.42, 0.034, bare, 0.9), () => nick(step, 0.3, 0.02, 0.05, rust, 1.8), () => { nick(bar, 0.3, 0.465, 0.034, bare, 2.4); gash(bar, 0.36, 0.48, 0.2, -0.01, '#5a4a44'); }, () => nick(top, -0.925, 0.95, 0.036, bare, 0.9), () => { nick(top, 0.1, 2.215, 0.026, bare, 2); gash(top, -0.2, 2.18, 0.2, -0.015); }, () => nick(bar, 0.87, 0.445, 0.036, rust, 2)];
  for (let i = 0; i < 30; i++) {
    if (i % 3 === 1) tail[(i / 3) | 0]();
    const s = r.chance(0.5) ? 1 : -1, where = r(), scorch = r.chance(0.35), R = r.range(0.05, 0.17), u = where < 0.8 ? s * S.uz(r.range(Z0 + 1.6, 2.2)) : r.range(-0.8, 0.8), v = where < 0.6 ? r.range(0.62, 1.12) : where < 0.8 ? r.range(1.28, 1.95) : r.range(0.8, 1.12);
    if (where < 0.8 && Math.abs(u) < S.uz(1.02) && Math.hypot(1.52 - (2.5 - Math.abs(u) + 0.6), v - 0.42) < 0.6 && v < 0.9) continue;
    k.add(panel(S, blob(u, v, R), { lift: 0.005, edge: 0 }), scorch ? '#2f2320' : '#7a2412', 'matte'); if (!scorch) k.add(panel(S, blob(u, v, R * 0.62), { lift: 0.008, edge: 0 }), r.chance(0.6) ? '#b9c2c2' : '#d8a27a', r.chance(0.6) ? 'brushed' : 'matte');
    if (r.chance(0.5)) { const a = r.range(-0.3, 0.3); k.add(bead(S, [[u - 0.3, v + a * 0.3], [u + 0.28, v - a * 0.3]], { w: 0.006, h: 0.003, lift: 0.004, n: 2 }), '#c9d0d0', 'brushed'); }
  }
  return k.geometry();
}

// ---------------------------------------------------------------- 贴花：一张图集，车身所有字都在里面
const BODYF = '"Noto Sans SC","PingFang SC","WenQuanYi Zen Hei",sans-serif', ATLAS = { sign: [0, 0, 1024, 352], kuai: [0, 352, 256, 608], ban: [256, 352, 512, 608], plate: [512, 352, 1024, 544], milk: [512, 544, 768, 800], care: [0, 608, 512, 800], no: [768, 544, 1024, 800] };
export const vanDecals = () => texMat('van_atlas', () => textTex(1024, 800, (g) => {
  g.lineJoin = 'round';
  g.save(); g.translate(512, 128); g.transform(1, 0, -0.12, 1, 0, 0); fitText(g, '金库快搬', 9, 10, 960, 224, { color: '#ffc23d', stroke: '#ffc23d', sw: 18, spacing: 8 }); fitText(g, '金库快搬', 0, 0, 960, 224, { color: '#d93a1c', stroke: '#d93a1c', sw: 12, spacing: 8 }); g.restore();
  g.fillStyle = '#14504f'; g.beginPath(); g.moveTo(66, 266); g.lineTo(958, 266); g.lineTo(934, 300); g.lineTo(958, 334); g.lineTo(66, 334); g.lineTo(90, 300); g.closePath(); g.fill(); g.strokeStyle = '#ffc23d'; g.lineWidth = 3; g.beginPath(); g.moveTo(104, 275); g.lineTo(920, 275); g.moveTo(104, 325); g.lineTo(920, 325); g.stroke();
  fitText(g, '专业搬运 · 随叫随到 · 不问来路', 512, 302, 780, 38, { color: '#fff3d8', font: BODYF, weight: 700 });
  fitText(g, '快', 128, 484, 236, 224, { color: '#fff3d8', stroke: '#fff3d8', sw: 12 }); fitText(g, '搬', 384, 484, 236, 224, { color: '#fff3d8', stroke: '#fff3d8', sw: 12 });
  g.fillStyle = '#ffc23d'; g.fillRect(512, 352, 512, 192); g.strokeStyle = '#2a1d1a'; g.lineWidth = 9; g.beginPath(); g.roundRect(526, 366, 484, 164, 22); g.stroke(); fitText(g, '快搬·888', 768, 452, 430, 118, { weight: 700, font: '"Barlow Condensed",' + BODYF, color: '#2a1d1a' }); g.fillStyle = '#7b6a52'; for (const x of [552, 984]) { g.beginPath(); g.arc(x, 392, 9, 0, 7); g.fill(); }
  // 褪色的老招牌：奶瓶圆章
  g.save(); g.translate(640, 672); g.globalAlpha = 0.92; g.strokeStyle = '#ffe9bd'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 112, 0, 7); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke(); g.fillStyle = '#ffe9bd'; g.beginPath(); g.moveTo(-14, -74); g.lineTo(14, -74); g.lineTo(14, -48); g.quadraticCurveTo(28, -34, 28, -14); g.lineTo(28, 26); g.lineTo(-28, 26); g.lineTo(-28, -14); g.quadraticCurveTo(-28, -34, -14, -48); g.closePath(); g.fill(); fitText(g, '每日鲜奶', 0, 58, 150, 38, { color: '#ffe9bd', font: BODYF, weight: 700 }); g.globalCompositeOperation = 'destination-out'; const r = makeRng(7); for (let i = 0; i < 70; i++) { g.globalAlpha = r.range(0.2, 0.7); g.beginPath(); g.arc(r.range(-120, 120), r.range(-120, 120), r.range(1, 7), 0, 7); g.fill(); } g.restore();
  g.fillStyle = '#c23a1f'; g.beginPath(); g.roundRect(10, 618, 492, 172, 16); g.fill(); g.strokeStyle = '#fff3d8'; g.lineWidth = 6; g.beginPath(); g.roundRect(24, 632, 464, 144, 10); g.stroke(); fitText(g, '轻拿轻放', 256, 686, 420, 84, { color: '#fff3d8', stroke: '#fff3d8', sw: 3 }); fitText(g, '本车概不退换', 256, 748, 400, 34, { color: '#ffd98a', font: BODYF, weight: 700 });
  g.fillStyle = '#fff3d8'; g.beginPath(); g.arc(896, 672, 112, 0, 7); g.fill(); fitText(g, '88', 896, 680, 190, 168, { weight: 700, font: '"Barlow Condensed",' + BODYF, color: '#d93a1c' });
}), { rough: 0.42, transparent: true, polygonOffset: true });
/** 图集里某一块的贴图框（v 朝上） */
const cell = (n) => { const [a, b, c, d] = ATLAS[n]; return [a / 1024, 1 - d / 800, c / 1024, 1 - b / 800]; };
const flat = (x, y, z, ry, w, h, n) => { const S = new Sheet((u, v, o) => o.set(x + Math.cos(ry) * u, y + v, z - Math.sin(ry) * u)); return panel(S, rect2(-w / 2, -h / 2, w / 2, h / 2), { step: 9, edge: 0, uv: [-w / 2, -h / 2, w / 2, h / 2, cell(n)] }); };
/** 车身上所有贴字合成一个网格 */
export function decalGeo(S, Z0) {
  const P = [], N = [], T = [], I = [], add = (g) => { const b = P.length / 3; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); T.push(...g.attributes.uv.array); for (const i of g.index.array) I.push(b + i); g.dispose(); };
  const a = S.uz(0.66), b = S.uz(Z0 + 1.28), w = Math.min(1.78, b - a), h = (w * 352) / 1024, c = (a + b) / 2, y = 1.655;
  for (const s of [1, -1]) { const u0 = s * c - w / 2, u1 = s * c + w / 2; add(panel(S, rect2(u0, y - h / 2, u1, y + h / 2), { lift: 0.0045, edge: 0, step: 0.2, uv: [u0, y - h / 2, u1, y + h / 2, cell('sign')] })); const d = s * S.uz(1.26), r = 0.15; add(panel(S, rect2(d - r, 0.99 - r, d + r, 0.99 + r), { lift: 0.0045, edge: 0, step: 0.1, uv: [d - r, 0.99 - r, d + r, 0.99 + r, cell('milk')] })); }
  add(flat(0, 0.485, 2.628, 0, 0.44, 0.165, 'plate')); add(flat(0, 0.595, Z0 - 0.054, PI, 0.42, 0.158, 'plate')); add(flat(0, 1.72, 0.745, PI, 0.66, 0.247, 'care'));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g;
}
export const doorDecalGeo = (s) => { const S = new Sheet((u, v, o) => o.set(-u, v, -0.071)), c = s * 0.46; return panel(S, rect2(c - 0.2, -0.505, c + 0.2, -0.105), { edge: 0, step: 9, uv: [c - 0.2, -0.505, c + 0.2, -0.105, cell(s > 0 ? 'kuai' : 'ban')] }); };
