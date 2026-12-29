import { F } from './wheelFit.js';
// 主角面包车的车身：老式送奶车的圆脸、外翻的铁皮、木地板车厢、尾门。颜色读 vanPaint.js 的 C；改装件在 vanMods.js / vanPower.js，组装与动画在 van.js。
import * as THREE from 'three';
import { Kit, box as box0, taper, cyl as cyl0, ring, sphere as sphere0, lathe as lathe0, extrude, rrect, tube as tube0, capsule, torus } from './kit.js';
import { Loaf, Sheet, curve, panel, bead, mount, studs, soil, splash, vnoise, headlamp, lampDot, round2, rect2, circle2, arch2, flip2, lodKey } from './carkit.js';
import { C, cell, flatDecal, topDecal, skinDecal, mergeDecals } from './vanPaint.js';
import { stageOf } from '../data/stages.js';
import { makeRng } from '../core/util.js';
import { EN } from '../i18n.js';

// 中低画质：小件不倒角、圆件少分段，外形不变
export const few = (n, k, lo) => (lodKey() > 1 ? n : Math.max(lo, Math.round(n * k)));
export const box = (x, y, z, b) => box0(x, y, z, lodKey() < 2 && Math.min(x, y, z) < 0.13 ? 0 : b), cyl = (a, c, h, n = 16, b) => cyl0(a, c, h, few(n, 0.6, 6), lodKey() < 2 && Math.min(h, Math.max(a, c)) < 0.13 ? 0 : b);
export const tube = (p, r, n = 12, m = 7, closed) => tube0(p, r, few(n, 0.7, 2), few(m, 0.7, 5), closed); export const sphere = (r, a = 12, b = 8) => sphere0(r, few(a, 0.7, 6), few(b, 0.7, 5)), lathe = (p, n = 16, b, o) => lathe0(p, few(n, 0.65, 8), lodKey() < 2 && b < 0.012 ? 0 : b, o);

const PI = Math.PI, HPI = PI / 2;
export const FR = 1.52, AY = 0.42, BELT = 1.19, TOP = 2.055;
export const FLOOR = 0.71;

// 曲面参数：下宽上窄、腰部微鼓、车头随高度后倾
const HW = curve([[0.3, 0.945], [0.46, 0.968], [0.85, 1], [1.25, 0.996], [1.7, 0.968], [2.1, 0.925]]), SF = curve([[0.3, 0.1], [0.5, 0.035], [0.82, 0], [1.12, 0.025], [1.32, 0.1], [1.7, 0.29], [2.1, 0.52]]);
export const vanSurf = (Z0) => new Loaf({ W: 1, zf: 2.5, zb: Z0 - 0.6, df: 0.62, db: 0.3, pf: 4.2, qf: 2.1, hw: HW, sf: SF, lf: 1.55, y1: 2.1, ry: 0.2, rk: 0.25, crown: 0.06, pull: 0.55 });
/**
 * 整车尺寸表：各改装占哪块地方都从这里取，任意搭配互不打架。
 * 屋顶中线从后往前：油塔位 [Z0, Z0+0.64] → 货架 / 高顶 [rk0, rk1] → 驾驶室顶进气斗；两肩（|x|>0.78）归氮气尾翼与推进舱；
 * 两侧上半：Z0+0.44 以后竖着挂氮气罐，往前到 0.46 归货箱，0.5~0.78 归烟囱；两侧下半归装甲；车头上半归引擎、下半归防撞杠与铲；尾部下沿 |x|<0.55 归喷口。
 * 车厢口（|x|<0.87、高 0.66~2.14）和尾门扫过的地方谁都不许占
 */
export function plan(L) {
  const s = (id) => stageOf(id, L[id] || 0), cs = s('cargo'), ts = s('tires'), ext = Math.min(0.9, (L.cargo || 0) * 0.07), Z0 = -2.5 - ext, R = F.radius[ts], AR = F.lip[ts], six = cs >= 4, z2 = Z0 + AR + 0.075;
  return { L, cs, ts, es: s('engine'), as: s('armor'), ns: s('nitro'), ext, Z0, R, AR, ww: F.width[ts], wx: F.track[ts], lift: F.lift[ts], ax: six ? [z2 + Math.max(0.96, 2 * R + 0.075), z2] : [-1.5 - ext * 0.75], truck: cs >= 5, tw: 1.13, beam: (L.armor || 0) >= 7, cab: s('engine') < 2 && s('armor') < 5,
    bare: s('armor') < 2, sideFree: s('engine') < 3, noseFree: s('engine') < 4, noScoop: s('engine') < 2, // 车身建模只问“这块地方空不空”，别直接读等级：车库里换别的件时车身就能原样沿用
   
    rk0: Z0 + 0.66, rk1: 0.46, deck: cs >= 5 ? 2.72 : 2.335, sh: cs >= 5 ? 2.72 : 2.27, top: cs >= 5 ? 2.72 : cs >= 3 ? 2.67 + Math.min(2, L.cargo - 7) * 0.035 : 2.345 }; // 屋顶别再高了：追车时镜头要越过它看前面的路
}
const lean = (n) => (lodKey() ? n : Math.ceil(n * .75)); // 低画质弧线少四分之一
/** 轮拱开口：单桥是半圆，双桥两头半圆中间拉平 */
const archOut = (S, Q, r) => (Q.ax.length > 1 ? [...arch2(S, Q.ax[1], AY, r, PI, HPI, lean(9)), ...arch2(S, Q.ax[0], AY, r, HPI, 0, lean(9))] : arch2(S, Q.ax[0], AY, r, PI, 0, lean(16)));
/** 每个轮拱的轮眉走线（右侧），给宽轮眉用 */
export const archLines = (S, Q, r) => [archOut(S, Q, r), arch2(S, FR, AY, r, PI + 0.02, -0.02, lean(20))];
/** 车头双色分界：两侧齐腰，到中间收成一个 V */
const swoop = (u, w) => { const t = Math.min(1, Math.abs(u) / w), s = t * t * (3 - 2 * t); return 0.77 + (BELT - 0.77) * s ** 0.85; };

export function buildShell(k, g, S, Q) {
  const { Z0, AR } = Q, DR = AR + 0.035, U = (z) => S.uz(z), P = (pts, col, o = {}) => k.add(panel(S, pts, { far: col === C.red ? 0.34 : 0.7, step: lodKey() ? 0.14 : 0.3, ...o }), col, o.surf || 'paint', { ao: 0 }), i0 = k.pos.length / 3;
  const uDoor = U(1.945), uB = U(0.8), uE = U(Z0), sides = [1, -1], at = (s) => (s > 0 ? (p) => p : flip2), belt = (u, v) => Math.abs(v - BELT) < 1e-3;
  const win = round2([[U(0.95), 1.35], [U(1.905), 1.35], [U(1.905), 1.93], [U(0.95), 1.95]], [0.07, 0.07, 0.055, 0.08], 5), pane = round2([[0.045, 1.355], [S.ux(0.86), 1.355], [S.ux(0.84), 1.985], [0.045, 1.985]], [0.06, 0.12, 0.12, 0.06], 5), port = circle2(U(Z0 + 0.72), 1.66, 0.2, 24), bare = Q.cs < 2;
  for (const s of sides) {
    const f = at(s);
    // 货厢侧板：下红上奶油，轮拱真的挖开
    P(f([[uE, 0.45], [uE, BELT], [uB, BELT], [uB, 0.45], ...archOut(S, Q, AR).reverse()]), C.red, { raw: belt });
    { const e = Q.truck ? U(0.42) : uE; P(f([[e, BELT], [e, TOP], [uB, TOP], [uB, BELT]]), C.cream, { raw: (u, v) => belt(u, v) || v > TOP - 1e-3, holes: bare ? [f(port)] : [] }); }
    // 车门：独立一块，四周留缝
    const A = Math.acos((1.93 - FR) / DR), B = PI - Math.asin((0.52 - AY) / DR);
    P(f([[U(0.815), 0.52], [U(0.815), BELT], [U(1.93), BELT], ...arch2(S, FR, AY, DR, A, B, 12)]), C.red, { raw: belt });
    P(f(round2([[U(0.815), BELT], [U(0.815), TOP - 0.012], [U(1.93), TOP - 0.012], [U(1.93), BELT]], [0, 0.03, 0.05, 0])), C.cream, { raw: belt, holes: [f(win)] });
    k.add(bead(S, f([[U(0.807), 0.5], [U(0.807), TOP], [U(1.937), TOP], [U(1.937), 0.8]]), { w: 0.02, h: 0.002, lift: -0.03, n: 2 }), '#120c0c', 'matte', { ao: 0 });
    // 轮眉：外翻的一圈铁皮，压一道镀铬
    if (!Q.ts) for (const [i, a] of archLines(S, Q, AR + 0.012).entries()) { k.add(bead(S, f(a), { w: 0.034, h: 0.05 }), C.red, 'paint', { ao: 0 }); k.add(bead(S, f(archLines(S, Q, AR + 0.036)[i]), { w: 0.01, h: 0.036, n: 3 }), C.chr, 'chrome', { ao: 0 }); }
    // 腰线镀铬条、下沿黑胶条、冲压筋、铆钉
    k.add(bead(S, f([[Q.truck ? uB : uE, BELT], [U(1.99), BELT]]), { w: 0.026, h: 0.024, step: 0.3 }), C.chr, 'chrome', { ao: 0 });
    for (const [a, b] of [[uE, U(Q.ax.at(-1) - AR - 0.05)], [U(Q.ax[0] + AR + 0.05), U(FR - AR - 0.06)]]) if (Math.abs(a - b) > 0.06 && Q.bare) k.add(bead(S, f([[a, 0.462], [b, 0.462]]), { w: 0.035, h: 0.022, step: 0.4 }), C.rub, 'rubber', { ao: 0 });
    if (!Q.truck) for (const y of [1.335, 1.985]) k.add(bead(S, f([[uE - 0.06, y], [uB + 0.08, y]]), { w: 0.018, h: 0.009, step: 0.4 }), C.cream, 'paint', { ao: 0 });
    if (Q.bare) studs(k, S, f([[uE - 0.03, 0.52], [uE - 0.03, 1.12]]), 0.12, 0.012, C.chr); if (bare) { studs(k, S, f([[uE - 0.03, 1.27], [uE - 0.03, 2.0]]), 0.12, 0.012, C.chr); studs(k, S, f([[uB + 0.03, 1.27], [uB + 0.03, 2.0]]), 0.12, 0.012, C.chr); }
    // 圆窗、门窗：胶条 + 镀铬压条 + 玻璃
    if (bare) { k.add(bead(S, f(port), { w: 0.034, h: 0.03, closed: true }), C.chr, 'chrome', { ao: 0 }); k.add(panel(S, f(circle2(U(Z0 + 0.72), 1.66, 0.205, 24)), { lift: -0.03, edge: 0 }), glassTint, 'glassy', { ao: 0 }); }
    k.add(bead(S, f(win), { w: 0.024, h: 0.016, closed: true }), C.rub, 'rubber', { ao: 0 }); g.add(panel(S, f(win), { lift: -0.018, edge: 0 }), '#ffffff', 'glassy', { ao: 0 });
    g.add(bead(S, f([[U(1.6), 1.36], [U(1.6), 1.94]]), { w: 0.016, h: 0.016, lift: -0.01 }), C.chr, 'chrome', { ao: 0 });
    // 门把手、合页、油箱盖、侧灯、百叶
    k.at(mount(S, s * U(1.0), 1.06), (q) => { q.add(box(0.07, 0.045, 0.012, 0.005), C.chr, 'chrome', { ao: 0 }); q.add(tube([[-0.07, 0, 0.012], [-0.06, 0, 0.035], [0.05, 0, 0.038], [0.075, 0, 0.026]], 0.013, 8, 6), C.chr, 'chrome', { ao: 0 }); });
    for (const y of [0.98, 1.44]) k.at(mount(S, s * U(1.935), y), (q) => q.add(capsule(0.014, 0.06, 3, 7), C.chr, 'chrome', { z: 0.012, ao: 0 }));
    if (s > 0 && Q.bare) k.at(mount(S, U(0.42), 1.02), (q) => { q.add(lathe([[0.082, 0], [0.082, 0.012], [0.06, 0.024], [0, 0.028]], 18, 0.004), C.chr, 'chrome', { rx: HPI, ao: 0 }); q.add(box(0.07, 0.016, 0.014, 0.004), C.ink, 'satin', { z: 0.03, rz: 0.5, ao: 0 }); });
    k.at(mount(S, s * U(0.64), 0.72), (q) => lampDot(q, 0.032, '#ff9a1a', 'warm')); if (Q.bare && Q.ax.length < 2) k.at(mount(S, s * (uE - 0.16), 0.72), (q) => lampDot(q, 0.032, '#e0200c', 'lit'));
    // 镀铬圆后视镜：长臂架在门柱上
    const m = S.at(s * U(1.98), 1.3, new THREE.Vector3()); k.add(tube([[m.x, m.y, m.z], [m.x + 0.12 * s, m.y + 0.05, m.z + 0.12], [m.x + 0.22 * s, m.y + 0.26, m.z + 0.14]], 0.012, 8, 6), C.chr, 'chrome', { ao: 0 }); k.add(tube([[m.x, m.y + 0.2, m.z - 0.05], [m.x + 0.1 * s, m.y + 0.22, m.z + 0.06], [m.x + 0.22 * s, m.y + 0.24, m.z + 0.14]], 0.009, 6, 5), C.chr, 'chrome', { ao: 0 });
    k.at({ x: m.x + 0.23 * s, y: m.y + 0.33, z: m.z + 0.14, ry: -0.18 * s }, (q) => { q.add(lathe([[0, 0.05], [0.05, 0.045], [0.088, 0.02], [0.098, -0.012], [0.09, -0.02]], 18, 0, { smooth: true }), C.chr, 'chrome', { rx: HPI, ao: 0 }); q.add(cyl(0.09, 0.09, 0.006, 18, 0), '#5d7f86', 'glassy', { rx: HPI, z: -0.018, ao: 0 }); });
    // 门下踏板
    if (Q.sideFree) k.add(box(0.12, 0.035, 0.5, 0.012), C.rub, 'rubber', { x: 0.985 * s, y: 0.44, z: 0.52 }); if (Q.sideFree) k.add(box(0.015, 0.03, 0.5, 0.004), C.chr, 'chrome', { x: 1.047 * s, y: 0.442, z: 0.52, ao: 0 });
  }
  // —— 车头：红脸奶油 V 字，中间不断开
  const W = uDoor, n = 18, sw = Array.from({ length: n + 1 }, (_, i) => { const u = -W + (2 * W * i) / n; return [u, swoop(u, U(2.02))]; }), hx = S.ux(0.665), lamp = (s) => circle2(s * hx, 0.86, 0.165, 22), archF = (s) => { const a0 = Math.acos((1.945 - FR) / AR), a1 = Math.asin((0.45 - AY) / AR), o = arch2(S, FR, AY, AR, a0, a1, 6); return s > 0 ? o : flip2(o).reverse(); };
  const onSwoop = (u, v) => Math.abs(v - swoop(u, U(2.02))) < 0.012;
  P([...archF(-1).slice(0, -1), [-W, 0.7], ...sw, [W, 0.7], ...archF(1).slice(1)].filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-3), C.red, { holes: [lamp(1), lamp(-1)], raw: onSwoop, step: 0.15 });
  P([...sw, [W, TOP], [-W, TOP]], C.cream, { holes: [pane, flip2(pane)], raw: (u, v) => onSwoop(u, v) || v > TOP - 1e-3, step: 0.15 });
  k.add(bead(S, sw, { w: 0.024, h: 0.022, step: 0.08 }), C.chr, 'chrome', { ao: 0 });
  // 驾驶室顶（货厢顶在 buildRoof，可单独掀开）
  P([[-uB, TOP], [uB, TOP], [uB, S.V], [-uB, S.V]], C.roof, { step: [0.13, 0.11], raw: (u, v) => v < TOP + 1e-3 || v > S.V - 1e-3 });
  k.add(bead(S, [[-uB, 2.09], [uB, 2.09]], { w: 0.02, h: 0.03, step: 0.1 }), C.cream, 'paint', { ao: 0 });
  g.side = g.idx.length; // 侧窗和窗条排在风挡前，摇下车窗只切绘制范围
  // 大灯、转向灯、徽章、格栅
  for (const s of sides) {
    k.at(mount(S, s * hx, 0.86, 0.012), (q) => headlamp(q, 0.148)); k.at(mount(S, s * S.ux(0.86), 1.06), (q) => lampDot(q, 0.045, '#ff9a1a', 'warm'));
    const f = at(s); k.add(bead(S, f(pane), { w: 0.03, h: 0.02, closed: true, step: 0.1 }), C.rub, 'rubber', { ao: 0 }); k.add(bead(S, f(pane), { w: 0.008, h: 0.01, lift: 0.016, closed: true, n: 3, step: 0.1 }), C.chr, 'chrome', { ao: 0 }); g.add(panel(S, f(pane), { lift: -0.016, edge: 0 }), '#ffffff', 'glassy', { ao: 0 });
    // 雨刷：贴着玻璃弧面
    const a = [s * 0.3, 1.36], b = [s * 0.56, 1.62]; k.at(mount(S, a[0], a[1] - 0.03, 0.02), (q) => q.add(cyl(0.02, 0.016, 0.04, 10, 0.004), C.chr, 'chrome', { rx: HPI, ao: 0 })); k.add(bead(S, [a, b], { w: 0.007, h: 0.012, lift: 0.03, n: 3 }), C.chr, 'metal', { ao: 0 }); k.add(bead(S, [[b[0] - s * 0.2, b[1] - 0.17], [b[0] + s * 0.12, b[1] + 0.14]], { w: 0.007, h: 0.02, lift: 0.008, n: 3 }), C.rub, 'rubber', { ao: 0 });
  }
  if (Q.noseFree) k.at(mount(S, 0, 1.03, 0.006), (q) => { q.add(lathe([[0.158, 0], [0.16, 0.02], [0.145, 0.032], [0.13, 0.02], [0.125, 0]], 26, 0.003, { smooth: true }), C.gold, 'gold', { rx: HPI, ao: 0 }); q.add(cyl(0.128, 0.128, 0.02, 24, 0.002), C.red, 'gloss', { rx: HPI, ao: 0 }); q.add(box(0.028, 0.18, 0.016, 0.005), C.cream, 'gloss', { z: 0.016, ao: 0 }); q.add(tube([[0.055, 0.05, 0], [0.02, 0.072, 0], [-0.045, 0.058, 0], [-0.045, 0.012, 0], [0.045, -0.012, 0], [0.045, -0.058, 0], [-0.02, -0.072, 0], [-0.055, -0.05, 0]], 0.014, 20, 6), C.cream, 'gloss', { z: 0.018, ao: 0 }); });
  k.add(panel(S, rect2(-0.35, 0.575, 0.35, 0.735, 0.075, 5), { lift: 0.004, edge: 0.004, deep: 0.01 }), '#1c1314', 'satin', { ao: 0 }); k.add(bead(S, rect2(-0.35, 0.575, 0.35, 0.735, 0.075, 5), { w: 0.016, h: 0.022, closed: true, step: 0.08 }), C.chr, 'chrome', { ao: 0 }); for (let i = 0; i < 4; i++) k.add(bead(S, [[-0.33, 0.605 + i * 0.033], [0.33, 0.605 + i * 0.033]], { w: 0.008, h: 0.018, lift: 0.004, n: 3, step: 0.1 }), C.chr, 'chrome', { ao: 0 });
  // 遮阳帽檐：红漆，从挡风玻璃上沿挑出来
  { const n = 14, pos = [], q = new THREE.Vector3(), N = new THREE.Vector3(), W2 = S.ux(0.86); for (let i = 0; i <= n; i++) { const u = -W2 + (2 * W2 * i) / n; S.at(u, 2.035, q); S.normal(u, 2.035, N); const d = 0.2 - 0.05 * (u / W2) ** 2; pos.push([q.clone().addScaledVector(N, 0.005), q.clone().add(new THREE.Vector3(N.x * d * 0.6, -0.055, d)), N.clone()]); } const vis = new Sheet((u, v, o) => { const f = Math.min(n - 1e-4, Math.max(0, u * n)), i = f | 0, t = f - i, a = pos[i], b = pos[i + 1], e = v; o.lerpVectors(a[0], a[1], e); q.lerpVectors(b[0], b[1], e); o.lerp(q, t); o.y += 0.035 * Math.sin(e * PI); });
    k.add(panel(vis, rect2(0.01, 0, 0.99, 1, 0.03, 3), { step: [1 / n, 0.25], edge: 0.008, deep: 0.012 }), C.visor, 'paint', { ao: 0 }); k.add(panel(vis, rect2(0.01, 0, 0.99, 1, 0.03, 3), { step: [1 / n, 0.25], edge: 0, flip: true, lift: 0.012 }), C.dk, 'satin', { ao: 0 }); }
  // —— 尾门框：一整片带孔的铁皮，外沿跟着车身截面走
  { const q = new THREE.Vector3(), out = [], N = 10; for (let i = 0; i <= 8; i++) { S.at(uE, 0.45 + ((TOP + 0.045 - 0.45) * i) / 8, q); out.push([-q.x, q.y]); } for (let i = 1; i <= N; i++) { S.at(uE, 2.1 + ((S.V - 2.1) * i) / N, q); out.push([-q.x, q.y]); } const all = [...out, ...out.slice(0, -1).reverse().map(([x, y]) => [-x, y])], face = new Sheet((u, v, o) => o.set(-u, v, Z0 - 0.012));
    const hole = round2([[-0.865, 0.665], [0.865, 0.665], [0.865, 2.0], [0.7, 2.135], [-0.7, 2.135], [-0.865, 2.0]], [0.05, 0.05, 0.12, 0.2, 0.2, 0.12], 4);
    k.add(panel(face, all, { holes: [hole], step: 0.3, edge: 0.014, deep: 0.09 }), (x, y) => (y > BELT ? C.tailU : C.tailL), 'paint', { ao: 0 }); k.add(bead(face, hole, { w: 0.022, h: 0.024, closed: true, step: 0.3 }), C.rub, 'rubber', { ao: 0 });
    k.add(box(1.86, 0.16, 0.06, 0.02), C.tailL, 'paint', { y: 0.56, z: Z0 - 0.02, ao: 0 }); for (const s of sides) for (const y of [0.86, 1.72]) k.at({ x: 0.95 * s, y, z: Z0 - 0.09 }, (q) => { q.add(cyl(0.026, 0.026, 0.15, 10, 0.006), C.chr, 'chrome', { ao: 0 }); q.add(box(0.05, 0.11, 0.014, 0.004), C.chr, 'chrome', { x: 0.02 * s, z: 0.012, ao: 0 }); }); }
  interior(k, S, Q); chassis(k, S, Q);
  k.at({ y: 0 }, () => cabin(k, S, uB));
  // 泥与灰：轮子后方甩起来的泥、裙边的土、车门缝的积灰
  soil(k, i0, { mud: ((f) => (x, y, z) => (y < 1.15 && Math.abs(x) > 0.86 ? f(x, y, z) : y < 0.55 ? f(x, y, z) * 0.7 : 0))(splash([FR, ...Q.ax], { top: 0.66, k: [0.72, 0.4, 0.45, 0.8, 0.16][Q.rank] })), dark: (x, y, z, nx, ny) => (y < 0.62 ? (0.62 - y) * 0.5 : 0) + (ny < -0.4 ? 0.25 : 0) });
}
/** 假内景的玻璃：上缘映天，下缘发暗 */
const _g = new THREE.Color(), _g2 = new THREE.Color('#0b1c1e'); function glassTint(x, y) { return _g.set('#2f5a5a').lerp(_g2, Math.min(1, Math.max(0, (1.84 - y) / 0.22))); }

/** 货厢内饰：木地板、胶合板护墙、奶油漆铁皮与加强筋、顶灯、隔板 */
function interior(k, S, Q) {
  const { Z0 } = Q, a = S.uz(0.77), b = S.uz(Z0 + 0.02), warm = (z) => { const _z = Math.min(1, Math.max(0, (0.6 - z) / (0.6 - Z0))); return _z; }, inC = new THREE.Color('#e9d5ab'), sh = new THREE.Color('#8a5f38'), t = new THREE.Color();
  const wall = (x, y, z) => t.copy(sh).lerp(inC, 0.35 + 0.65 * (1 - warm(z) * 0.25) * Math.min(1, Math.max(0, (y - 0.7) / 0.9)));
  for (const s of [1, -1]) {
    const f = s > 0 ? (p) => p : flip2; k.add(panel(S, f([[a, 1.01], [b, 1.01], [b, 1.3], [a, 1.3]]), { flip: true, lift: 0.055, edge: 0, step: 0.3 }), '#a86f3e', 'wood', { ao: 0 });
    k.add(panel(S, f([[a, 1.3], [b, 1.3], [b, 2.1], [a, 2.1]]), { flip: true, lift: 0.05, edge: 0, step: 0.2 }), wall, [0.6, 0, 0.1], { ao: 0 }); k.add(bead(S, f([[a, 1.3], [b, 1.3]]), { flip: true, lift: 0.05, w: 0.025, h: 0.03, step: 0.6 }), '#7d4d28', 'wood', { ao: 0 });
    for (let z = Z0 + 0.42; z < 0.7; z += 0.62) k.add(bead(S, f([[S.uz(z), 1.32], [S.uz(z), 2.14]]), { flip: true, lift: 0.045, w: 0.035, h: 0.035, step: 0.2, n: 3 }), '#e2cda0', [0.6, 0, 0.08], { ao: 0 });
    k.add(tube([[0.875 * s, 1.52, 0.6], [0.86 * s, 1.52, (0.6 + Z0) / 2], [0.875 * s, 1.52, Z0 + 0.2]], 0.014, 10, 6), C.chr, 'chrome', { ao: 0 }); // 系物杆 + 一截红绑带
    k.add(box(0.012, 0.42, 0.05, 0.003), '#d8431f', 'cloth', { x: 0.868 * s, y: 1.32, z: Z0 + 0.95 + (s > 0 ? 0.3 : 0), ao: 0 });
    // 轮井罩连成一块，双桥也封住地板下方
    const span = Q.ax[0] - Q.ax.at(-1), mid = Q.ax[0] - span / 2;
    k.add(box(.42, .045, span + Q.AR * 2, .012), '#754b32', 'wood', { x: .75 * s, y: Q.R * 2 - Q.lift + .17, z: mid });
  }
  // 地板：木条 + 镀锌压条
  const n = lodKey() ? 9 : 5, w = 1.08 / n, len = 0.78 - Z0; k.add(box(1.09, 0.1, len, 0), '#4a3022', 'matte', { y: 0.64, z: (0.78 + Z0) / 2 }); const r = makeRng(4);
  for (let i = 0; i < n; i++) k.add(box(w - 0.012, 0.03, len - 0.02, 0.005), i % 2 ? '#a9713f' : '#b98049', 'polished', { x: -.54 + w * (i + 0.5), y: 0.693, z: (0.78 + Z0) / 2, k: 0.86 + r() * 0.2, ao: 0 }); for (const x of [-.42, 0, .42]) k.add(box(0.022, 0.034, len - 0.04, 0.004), '#c4ced0', 'brushed', { x, y: 0.694, z: (0.78 + Z0) / 2, ao: 0 });
  k.add(box(1.76, 0.05, 0.05, 0.012), '#c4ced0', 'brushed', { y: 0.69, z: Z0 + 0.015, ao: 0 });
  for (const s of [1,-1]) for (const [a,b] of [[Z0,Q.ax.at(-1)-Q.AR],[Q.ax[0]+Q.AR,.78]]) if (b>a) k.add(box(.38,.11,b-a,0), '#a9713f', 'wood', { x:.73*s, y:.65, z:(a+b)/2 });
  // 轮井上盖和靠过道的立板，挡住内衬边缘，也托住两侧的金条。
  for (const s of [1,-1]) { const z = (Q.ax[0]+Q.ax.at(-1))/2, d = Q.ax[0]-Q.ax.at(-1)+Q.AR*2;
    k.add(box(.39,.05,d,0), '#925a34', 'wood', { x:.735*s, y:1.035, z });
    k.add(box(.035,.37,d,0), '#754124', 'wood', { x:.53*s, y:.865, z });
  }
  // 前隔板：竖条木板 + 钢框
  for (let i = 0, m = lodKey() ? 8 : 4; i < m; i++) k.add(box(1.73 / m, 1.44, 0.03, 0.006), i % 2 ? '#a26a3a' : '#96602f', 'wood', { x: -0.88 + (1.76 / m) * (i + 0.5), y: 1.41, z: 0.765, ao: 0.3 }); for (const y of [0.78, 2.02]) k.add(box(1.76, 0.06, 0.03, 0.01), '#d9c08d', 'satin', { y, z: 0.745, ao: 0 });
}
/** 底盘：大梁、弹簧钢板、后桥、排气、挡泥板 */
function chassis(k, S, Q) {
  const { Z0, AR } = Q, zr = Q.ax.at(-1);
  k.add(box(1.09, 0.1, 2.36 - Z0, 0.03), '#41332d', 'matte', { y: 0.47, z: (2.2 + Z0) / 2 }); // 翻车时整个底盘朝着镜头：大梁、横撑、传动轴、油箱都要有
  for (const x of [-0.42, 0.42]) k.add(box(0.09, 0.1, 2.2 - Z0, 0.012), '#8a4a32', 'satin', { x, y: 0.39, z: (2.1 + Z0) / 2 }); for (let i = 0; i < 5; i++) k.add(box(0.8, 0.07, 0.08, 0.01), '#7a4430', 'satin', { y: 0.39, z: 1.95 + ((Z0 + 0.2 - 1.95) * i) / 4 });
  k.add(cyl(0.04, 0.04, FR - zr - 0.3, 10, 0.01), '#b9c0c0', 'brushed', { y: 0.35, z: (FR + zr) / 2, rx: HPI, ao: 0 }); k.add(box(0.5, 0.14, 0.62, 0.04), '#a9b0ae', 'brushed', { x: 0.12, y: 0.33, z: zr + 0.92 }); for (const z of lodKey() ? [FR, ...Q.ax] : []) { k.add(cyl(0.05, 0.05, 1.09, 8, 0.01), '#8d8684', 'metal', { y: 0.4, z, rz: HPI }); k.add(sphere(0.13, 10, 8), '#8d8684', 'metal', { y: 0.38, z }); }
  k.both((q, s) => { for (const z of [FR, ...Q.ax]) { if (lodKey()) q.add(box(0.07, 0.03, 0.9, 0.01), '#3a3335', 'metal', { x: .5 * s, y: 0.34, z }); q.add(taper(.06, AR + .12, AR * 2.2, .06, AR * 1.8, 0), '#0f0a0a', 'matte', { x: .523 * s, y: .62, z, ao: 0 }); } // 轮拱内衬
    q.add(box(.42,.035,AR*2,0), '#20191a', 'matte', { x:.73*s, y:Q.R*2-Q.lift+F.margin+F.crown+.02, z:FR }); // 低头看轮井时别露出座垫底
    q.add(box(0.3, 0.27, 0.018, 0.006), '#231c1e', 'rubber', { x: 0.84 * s, y: 0.27, z: zr - AR - 0.05, rx: 0.08, ao: 0.2 }); q.add(box(0.12, 0.05, 0.022, 0.006), C.stripe, 'satin', { x: 0.84 * s, y: 0.21, z: zr - AR - 0.052, rx: 0.08, ao: 0 }); });
  if (Q.es < 1) { k.add(tube([[-0.5, 0.3, 0.4], [-0.52, 0.27, zr], [-0.56, 0.3, Z0 + 0.1], [-0.58, 0.31, Z0 - 0.12]], 0.036, 14, 8), '#8b8f90', 'brushed', { ao: 0 }); k.add(ring(0.045, 0.032, 0.07, 12, 0.004), '#6a5f58', 'brushed', { x: -0.58, y: 0.31, z: Z0 - 0.14, rx: HPI, ao: 0 }); k.add(cyl(0.11, 0.11, 0.6, 12, 0.03), '#77706c', 'brushed', { x: -0.5, y: 0.28, z: 0.2, rx: HPI }); }
}
/** 驾驶室内饰：仪表台、方向盘、长条座椅（透过玻璃看得见） */
function cabin(k, S, uB) {
  k.add(panel(S, [[-uB, 1.0], [uB, 1.0], [uB, 1.34], [-uB, 1.34]], { flip: true, lift: 0.05, edge: 0, step: 0.3 }), '#5b3324', 'satin', { ao: 0 }); k.add(panel(S, [[-uB, 2.0], [uB, 2.0], [uB, S.V], [-uB, S.V]], { flip: true, lift: 0.04, edge: 0, step: 0.25 }), '#d8c193', 'cloth', { ao: 0 });
  k.add(box(1.09, 0.05, 1.15, 0), '#3a2620', 'matte', { y: 0.86, z: 1.33 }); k.add(box(1.09, 0.05, 0.4, 0), '#3a2620', 'matte', { y: 0.858, z: 2.05 }); k.add(box(1.8, 1.2, 0.03, 0.01), '#c9ad78', 'satin', { y: 1.45, z: 0.83 });
  k.add(taper(1.74, 0.26, 0.4, 1.66, 0.24, 0.06, 0, 0.06), C.red, 'gloss', { y: 1.26, z: 2.1 }); k.add(box(1.7, 0.03, 0.34, 0.012), '#2f1c18', 'leather', { y: 1.385, z: 2.16 }); k.add(box(0.34, 0.12, 0.02, 0.02), C.cream, 'satin', { x: 0.42, y: 1.28, z: 1.915, rx: -0.2, ao: 0 }); for (const x of [0.34, 0.5]) k.add(cyl(0.045, 0.045, 0.02, 14, 0.004), '#ffe9b0', [0.5, 0, 0.5], { x, y: 1.28, z: 1.905, rx: HPI - 0.2, ao: 0 });
  k.add(box(1.6, 0.18, 0.5, 0.07), C.teal, 'vinyl', { y: 1.06, z: 1.2 }); k.add(box(1.6, 0.52, 0.16, 0.07), C.teal, 'vinyl', { y: 1.36, z: 0.96, rx: -0.12 }); for (const x of [-0.4, 0, 0.4]) k.add(box(0.012, 0.5, 0.165, 0.004), '#134b48', 'vinyl', { x, y: 1.36, z: 0.963, rx: -0.12, ao: 0 });
  k.at({ x: 0.42, y: 1.36, z: 1.78, rx: 0.62 }, (q) => { q.add(torus(0.2, 0.016, 6, 22), '#f3e2bd', 'gloss', { rx: HPI, ao: 0 }); q.add(box(0.38, 0.012, 0.03, 0.004), C.chr, 'chrome', { ao: 0 }); q.add(cyl(0.05, 0.04, 0.03, 14, 0.008), C.red, 'gloss', { y: 0.01, ao: 0 }); q.add(cyl(0.022, 0.022, 0.4, 8, 0.004), '#3a2a26', 'satin', { y: -0.2, ao: 0 }); });
  k.at({ x: 0, y: 1.92, z: 2.02 }, (q) => { q.add(tube([[0, 0.02, 0], [0, -0.05, -0.01]], 0.005, 2, 4), C.ink, 'satin', { ao: 0 }); q.add(sphere(0.035, 10, 8), C.gold, 'gold', { y: -0.09, z: -0.012, ao: 0 }); }); // 挂在后视镜下的小金坠
}
/** 从正上方看下去的屋顶曲面：p 向右（从车后看）、q 向前，直接按 (x, z) 贴东西 */
export class RoofSheet extends Sheet {
  constructor(S) { super(null); this.S = S; this.g = []; const P = new THREE.Vector3(), u1 = S.uz(0.7); for (let i = 0; i <= 26; i++) for (let j = 0; j <= 12; j++) { const u = (u1 * i) / 26, v = 2.1 + ((S.V - 2.1) * j) / 12; S.at(u, v, P); this.g.push([P.x, P.z, u, v]); } }
  at(p, q, o) {
    const S = this.S, x = Math.abs(p), a = _r0, b = _r1; let u, v; if (q < 0.9) { u = S.uz(q); v = S.V - x / 1.02; } else { let d = 1e9; for (const g of this.g) { const e = (g[0] - x) ** 2 + (g[1] - q) ** 2; if (e < d) { d = e; u = g[2]; v = g[3]; } } }
    for (let i = 0; i < 6; i++) { S.at(u, v, a); const ex = x - a.x, ez = q - a.z; if (Math.abs(ex) + Math.abs(ez) < 1e-4) break; S.at(u + 0.004, v, b); const xu = (b.x - a.x) / 0.004, zu = (b.z - a.z) / 0.004; S.at(u, v - 0.004, b); const xv = (a.x - b.x) / 0.004, zv = (a.z - b.z) / 0.004, D = xu * zv - xv * zu; if (Math.abs(D) < 1e-3) break; u = Math.max(0.001, u + Math.max(-0.3, Math.min(0.3, (ex * zv - xv * ez) / D))); v = Math.max(2.06, Math.min(S.V, v + Math.max(-0.2, Math.min(0.2, (xu * ez - ex * zu) / D)))); }
    S.at(u, v, a); return o.set(-p, a.y, q);
  }
}
const _r0 = new THREE.Vector3(), _r1 = new THREE.Vector3();
/** 车顶外板 + 内顶 + 驾驶室顶的涂装（可单独隐藏，露出车厢）。运钞车厢自带顶盖，外板省掉 */
export function buildRoof(k, S, Q) {
  const { Z0 } = Q, uB = S.uz(0.8), uE = S.uz(Q.truck ? 0.42 : Z0), a = S.uz(0.77), b = S.uz(Z0 + 0.02), P = new THREE.Vector3();
  for (const s of [1, -1]) {
    const f = s > 0 ? (p) => p : flip2, raw = (u, v) => v < TOP + 1e-3 || v > S.V - 1e-3;
    k.add(panel(S, f([[uE, TOP], [uE, S.V], [uB, S.V], [uB, TOP]]), { raw, step: [0.3, 0.1] }), C.roof, 'paint', { ao: 0 });
    if (!Q.truck) {
      k.add(panel(new Sheet((u, v, o) => { S.at(s * uE, u, P); o.set(P.x, P.y + 0.002, P.z + 0.02 + (Z0 - 0.016 - P.z - 0.02) * v); }), rect2(2.1, 0, S.V, 1), { step: [0.07, 1], edge: 0, flip: s > 0 }), C.roof, 'paint', { ao: 0 }); // 弧顶收尾处补到尾门框
      k.add(bead(S, f([[uE - 0.01, 2.09], [uB, 2.09]]), { w: 0.02, h: 0.032, step: 0.4 }), C.cream, 'paint', { ao: 0 });
      if (Q.cs < 3) for (let z = Z0 + 0.4; z < 0.7; z += 0.8) k.add(bead(S, f([[S.uz(z), 2.2], [S.uz(z), S.V]]), { w: 0.022, h: 0.01, step: 0.14 }), C.roof, 'paint', { ao: 0 }); // 横向压筋
    }
    k.add(panel(S, f([[a, 2.08], [b, 2.08], [b, S.V], [a, S.V]]), { flip: true, lift: 0.045, edge: 0, step: 0.3 }), '#ead9b2', [0.6, 0, 0.12], { ao: 0 });
    for (let z = Z0 + 0.42; z < 0.7; z += 0.93) k.add(bead(S, f([[S.uz(z), 2.12], [S.uz(z), S.V]]), { flip: true, lift: 0.04, w: 0.03, h: 0.03, step: 0.2, n: 3 }), '#dcc698', [0.6, 0, 0.1], { ao: 0 });
  }
  k.add(box(0.16, 0.03, 0.34, 0.012), C.chr, 'chrome', { y: 2.29, z: Z0 + 0.75, ao: 0 }); k.add(box(0.12, 0.03, 0.29, 0.012), '#ffe2a0', 'warm', { y: 2.275, z: Z0 + 0.75, ao: 0 }); // 车厢顶灯
  k.add(box(0.76, 0.05, 0.07, 0.016), C.visor, 'paint', { y: 2.335, z: Z0 + 0.03, ao: 0 }); // 尾檐示宽灯座
  // 光头送奶车：驾驶室顶上立着大奶瓶，屋顶一对蘑菇通风帽
  if (Q.noScoop && Q.rank === 0) k.at({ y: 2.33, z: 1.28 }, (q) => { q.add(cyl(0.2, 0.17, 0.05, 16, 0.015), C.red, 'paint', { ao: 0 }); q.add(lathe([[0.135, 0.02], [0.15, 0.06], [0.15, 0.27], [0.075, 0.4], [0.07, 0.47], [0.085, 0.49]], 18, 0.01, { smooth: true }), '#fffaf0', 'gloss', { ao: 0 }); q.add(cyl(0.09, 0.085, 0.045, 16, 0.012), C.red, 'gloss', { y: 0.51, ao: 0 }); q.add(cyl(0.1515, 0.1515, 0.07, 18, 0), C.teal, 'gloss', { y: 0.17, ao: 0 }); });
  if (!Q.cs) for (const z of [-0.5, -1.35]) k.at({ y: 2.35, z }, (q) => { q.add(cyl(0.1, 0.09, 0.07, 14, 0.01), C.chr, 'chrome', { ao: 0 }); q.add(lathe([[0.15, 0.03], [0.15, 0.05], [0.09, 0.09], [0, 0.1]], 16, 0.006, { smooth: true }), C.chr, 'chrome', { ao: 0 }); });
}
/** 屋顶涂装：条纹（几何）写进 k，图案贴字写进 list。T 为曲面（弧顶或平顶），宽 ±w，前后 [z0, z1] */
export function roofPaint(k, list, T, Q, w, z0, z1, { cab = true, big = true } = {}) {
  const st = (x0, x1, c = C.stripe) => { for (const s of [1, -1]) k.add(panel(T, rect2(Math.min(s * x0, s * x1), z0, Math.max(s * x0, s * x1), z1, 0.02, 2), { lift: lodKey() ? 0.005 : 0.016, edge: 0.003, deep: 0.008, step: 0.3 }), c, 'paint', { ao: 0 }); }, art = (n, zc, W, Ln, rot = false) => list.push(panel(rot ? new Sheet((u, v, o) => T.at(v, zc - u, o)) : new Sheet((u, v, o) => T.at(u, zc + v, o)), rot ? rect2(-Ln / 2, -W / 2, Ln / 2, W / 2) : rect2(-W / 2, -Ln / 2, W / 2, Ln / 2), { lift: lodKey() ? 0.009 : 0.022, edge: 0, step: 0.2, uv: rot ? [-Ln / 2, -W / 2, Ln / 2, W / 2, cell(n)] : [-W / 2, -Ln / 2, W / 2, Ln / 2, cell(n)] })), r = Q.rank, len = z1 - z0, mid = (z0 + z1) / 2;
  if (r === 0) { st(w * 0.72, w * 0.88); return; }
  if (r === 1) st(w * 0.14, w * 0.5); if (r === 4) { st(w * 0.86, w * 0.94); st(w * 0.7, w * 0.76); }
  if (r === 2 && cab) art('strip', z1 - Math.min(len, 2.1) / 2, w * 1.9, Math.min(len, 2.1), true);
  if (r === 3) { const n = Math.min(0.34, len * 0.2); for (const z of big ? [z0 + n / 2, z1 - n / 2] : [mid]) list.push(panel(new Sheet((u, v, o) => T.at(u, z + v, o)), rect2(-w * 0.96, -n / 2, w * 0.96, n / 2), { lift: lodKey() ? 0.009 : 0.022, edge: 0, step: 0.2, uv: [-w * 0.96, -n / 2, w * 0.96, n / 2, cell('strip')] })); }
  if (big && len > 1.1) { const W = Math.min(w * 1.5, len * 0.6); art('roof', r === 2 && cab ? z0 + W * 0.42 : mid, W, W * 0.735); }
}
/** 前保险杠：跟着车头弧度走的镀铬大杠 + 护角 + 黄雾灯。单独一块，挨撞会歪 */
export function buildBumper(k, S, Q) {
  const w = S.ux(0.97) + 0.12, bar = new Sheet((u, v, o) => { S.at(u, 0.48, o); const z = o.z; o.y = 0.48 + v; o.z = z + 0.085 + 0.02 * Math.cos((v / 0.1) * HPI); o.x *= 1.06; });
  k.add(panel(bar, rect2(-w, -0.085, w, 0.085, 0.07, 5), { step: [0.1, 0.045], edge: 0.02, deep: 0.05 }), C.chr, 'chrome', { ao: 0 }); k.add(bead(bar, [[-w + 0.1, 0], [w - 0.1, 0]], { w: 0.022, h: 0.014, step: 0.1 }), C.rub, 'rubber', { ao: 0 });
  k.both((q, s) => { if (!Q.as) q.add(capsule(0.05, 0.2, 4, 10), C.chr, 'chrome', { x: 0.5 * s, y: 0.5, z: 2.63, sz: 0.9, ao: 0 }); if (Q.as >= 4) return; q.at({ x: 0.66 * s, y: 0.655, z: 2.6 }, () => headlamp(q, 0.07, { color: '#ffd45e', glow: 'warm' })); q.add(cyl(0.012, 0.012, 0.09, 6, 0), C.chr, 'chrome', { x: 0.66 * s, y: 0.58, z: 2.57, ao: 0 }); });
  if (Q.rank < 4) soil(k, 0, { mud: (x, y, z) => (y < 0.46 ? (vnoise(x * 9, y * 9, z * 9) - 0.45) * 0.9 : 0) });
}
/** 尾部：保险杠踏板 + 尾灯组（会随刹车变亮，单独一块） */
export function buildTail(k, lit, Q) {
  const { Z0 } = Q, z = Z0 - 0.1, i0 = k.pos.length / 3; if (!Q.beam) k.add(extrude(rrect(1.98, 0.13, 0.05, 4), 0.14, 0.03), C.chr, 'chrome', { y: 0.45, z, ao: 0 }); k.add(box(1.2, 0.02, 0.15, 0.006), C.rub, 'rubber', { y: 0.52, z, ao: 0 }); for (let i = 0; i < 6; i++) k.add(box(0.024, 0.012, 0.13, 0), '#4a3d3f', 'rubber', { x: -0.5 + i * 0.2, y: 0.533, z, ao: 0 });
  k.both((q, s) => { q.add(box(0.05, 0.09, 0.22, 0.012), '#3a3335', 'metal', { x: 0.55 * s, y: 0.44, z: Z0 + 0.03, ao: 0 });
    // 尾灯三连：镀铬座子里红、橙、白
    q.add(box(0.33, 0.125, 0.05, 0.03), C.chr, 'chrome', { x: 0.75 * s, y: 0.6, z: Z0 - 0.055, ao: 0 });
    for (const [x, r, c, g] of [[0.855, 0.05, '#ff1404', 1], [0.74, 0.042, '#ff9018', 0.5], [0.65, 0.034, '#fff1d8', 0.3]]) { q.add(ring(r + 0.008, r, 0.02, 14, 0), C.chr, 'chrome', { x: x * s, y: 0.6, z: Z0 - 0.084, rx: HPI, ao: 0 }); (g === 1 ? lit : q).add(lathe([[r, 0], [r * 0.9, 0.018], [r * 0.5, 0.028], [0, 0.031]], 12, 0, { smooth: true }), c, [0.25, 0, g], { x: x * s, y: 0.6, z: Z0 - 0.082, rx: -HPI, ao: 0 }); }
    // 高位刹车灯：车尾檐两角 + 中间三联
    lit.add(lathe([[0.045, 0], [0.04, 0.03], [0.022, 0.045], [0, 0.048]], 12, 0, { smooth: true }), '#ff1404', [0.25, 0, 1], { x: 0.62 * s, y: 2.21, z: Z0 - 0.02, rx: -HPI, ao: 0 }); q.add(ring(0.056, 0.045, 0.02, 12, 0), C.chr, 'chrome', { x: 0.62 * s, y: 2.21, z: Z0 - 0.02, rx: HPI, ao: 0 }); });
  for (const x of [-0.24, 0, 0.24]) lit.add(box(0.16, 0.034, 0.02, 0.008), '#ff1404', [0.25, 0, 1], { x, y: 2.335, z: Z0 - 0.01, ao: 0 });
  if (Q.truck) k.both((q, s) => { for (const x of [0.62, 0.86]) { lit.add(cyl(0.062, 0.062, 0.03, 12, 0.008), '#ff1404', [0.25, 0, 1], { x: x * s, y: Q.top - 0.2, z: Z0 - 0.05, rx: HPI, ao: 0 }); q.add(ring(0.08, 0.062, 0.04, 12, 0), C.chr, 'chrome', { x: x * s, y: Q.top - 0.2, z: Z0 - 0.04, rx: HPI, ao: 0 }); } });
  if (Q.rank < 4) soil(k, i0, { mud: (x, y, zz) => (y < 0.62 ? (vnoise(x * 8, y * 9, zz * 8) - 0.42) * 1.1 : 0) });
}
/** 尾门。铰链在 x=0，门板向 −s 方向伸展；外侧朝 −Z */
export function buildDoor(k, s, grille) {
  const W = 0.925, H0 = -0.48, H1 = 0.94, y1 = 0.02, bulge = (y) => 0.03 * (1 - ((y - 0.16) / 0.85) ** 2), D = new Sheet((u, v, o) => o.set(-u, v, -0.035 - bulge(v) * (1 - 0.25 * (Math.abs(u) / W - 0.5) ** 2))), In = new Sheet((u, v, o) => o.set(u, v, 0.03));
  const f = s > 0 ? (p) => p : flip2, fi = (p) => p.map(([u, v]) => [-s * u, v]), win = round2([[0.17, 0.42], [0.79, 0.42], [0.79, 0.77], [0.22, 0.77]], [0.07, 0.07, 0.08, 0.12], 4), top = round2([[0.004, y1], [0.004, 0.83], [0.17, H1], [W, H1], [W, y1]], [0, 0.12, 0.1, 0.02, 0], 4), low = round2([[0.004, y1], [0.004, H0], [W, H0], [W, y1]], [0, 0.03, 0.03, 0]), raw = (u, v) => Math.abs(v - y1) < 1e-3;
  k.add(panel(D, f(low), { raw, edge: 0.014, deep: 0.05 }), C.tailL, 'paint', { ao: 0 }); k.add(panel(D, f(top), { raw, holes: [f(win)], edge: 0.014, deep: 0.05 }), C.tailU, 'paint', { ao: 0 }); k.add(bead(D, f([[0.01, y1], [W - 0.01, y1]]), { w: 0.026, h: 0.022, step: 0.3 }), C.chr, 'chrome', { ao: 0 });
  k.add(bead(D, f(rect2(0.09, -0.42, W - 0.09, -0.08, 0.06)), { w: 0.014, h: 0.008, closed: true, step: 0.2 }), C.stripe, 'paint', { ao: 0 });
  if (grille) for (const x of [0.32, 0.46, 0.6, 0.74]) k.add(cyl(0.016, 0.016, 0.42, 8, 0), C.steel, 'metal', { x: -s * x, y: 0.6, z: -0.085, ao: 0 });
  k.add(bead(D, f(win), { w: 0.022, h: 0.018, closed: true }), C.rub, 'rubber', { ao: 0 }); k.add(panel(D, f(win), { lift: -0.02, edge: 0 }), (x, y) => _g.set('#2f5a5a').lerp(_g2, Math.min(1, Math.max(0, (0.77 - y) / 0.16))), 'glassy', { ao: 0 });
  // 里侧：压型铁皮 + 青绿软包 + 反光三角
  k.add(panel(In, fi(round2([[0.01, H0 + 0.005], [W - 0.005, H0 + 0.005], [W - 0.005, H1 - 0.005], [0.17, H1 - 0.005], [0.01, 0.83]], [0.03, 0.03, 0.02, 0.1, 0.12])), { holes: [fi(win)], edge: 0.01, deep: 0.03, step: 0.4 }), C.in, 'gloss', { ao: 0 });
  for (const [a, b] of [[-0.42, -0.06], [0.02, 0.34]]) { k.add(panel(In, fi(rect2(0.1, a, W - 0.09, b, 0.05)), { lift: 0.014, edge: 0.014, deep: 0.016, step: 0.3 }), a < -0.1 ? C.padL : C.pad, C.padL === '#a86f3e' && a < -0.1 ? 'wood' : 'vinyl', { ao: 0 }); }
  k.add(bead(In, fi(win), { w: 0.02, h: 0.016, closed: true }), C.rub, 'rubber', { ao: 0 }); k.add(panel(In, fi(win), { lift: 0, edge: 0 }), '#173033', 'glassy', { ao: 0 });
  k.add(extrude([[-0.09, -0.07], [0.09, -0.07], [0, 0.085]], 0.012, 0.004), '#ff3a1c', [0.2, 0, 0.35], { x: -s * 0.47, y: -0.3, z: 0.055, ao: 0 });
  // 把手、门闩杆、铰链片
  if (s > 0) { k.add(tube([[-s * (W - 0.09), 0.06, -0.075], [-s * (W - 0.09), 0.08, -0.12], [-s * (W - 0.09), 0.26, -0.12], [-s * (W - 0.09), 0.28, -0.075]], 0.014, 10, 7), C.chr, 'chrome', { ao: 0 }); } k.add(cyl(0.012, 0.012, 1.26, 7, 0.002), C.chr, 'chrome', { x: -s * (W - 0.045), y: 0.22, z: -0.07, ao: 0 }); for (const y of [-0.4, 0.16, 0.8]) k.add(box(0.05, 0.045, 0.03, 0.008), C.chr, 'chrome', { x: -s * (W - 0.045), y, z: -0.068, ao: 0 });
  for (const y of [-0.31, 0.55]) k.add(extrude([[0, -0.03], [0.2, -0.014], [0.2, 0.014], [0, 0.03]], 0.014, 0.004), C.chr, 'chrome', { x: 0, y, z: -0.075, ...(s > 0 ? { ry: PI } : {}), ao: 0 });
  soil(k, 0, { mud: (x, y, z) => (z < 0.02 ? Math.max(0, -y - 0.32) * 1.5 + (y < -0.1 ? (vnoise(x * 7, y * 9, 3) - 0.6) * 1.2 : 0) : 0) });
}
/** 损伤贴片：露底漆、焦痕、凹坑，按 drawRange 逐渐显现 */
export function buildDamage(S, Z0) {
  const k = new Kit({ ao: 0 }), r = makeRng(11), blob = (u, v, R, n = 9, e = 1) => Array.from({ length: n }, (_, j) => { const a = (j / n) * PI * 2, q = R * r.range(0.55, 1.2); return [u + Math.cos(a) * q * 1.5 * e, v + Math.sin(a) * q]; });
  // 车尾是玩家一直盯着的那一面：门楣、门框、踏板保险杠各挨几下，和别处的伤穿插着出现
  const q = makeRng(23), flat = (z) => new Sheet((u, v, o) => o.set(-u, v, z)), top = flat(Z0 - 0.029), bar = flat(Z0 - 0.174), step = new Sheet((u, v, o) => o.set(-u, 0.535, Z0 - 0.1 - v)), rust = '#a8562a', bare = '#b9c2c2';
  const nick = (F, u, v, R, c, w = 1.3) => { const lean = lodKey() < 2; k.add(panel(F, blob2(u, v, R, w), { lift: 0.002, edge: 0 }), F === top ? C.scar : '#4b403c', 'matte'); if (!lean || R > 0.03) k.add(panel(F, blob2(u, v, R * 0.55, w), { lift: 0.004, edge: 0 }), c, c === bare ? 'brushed' : 'matte'); }, blob2 = (u, v, R, w) => Array.from({ length: 9 }, (_, j) => { const a = ((j + q.range(-0.3, 0.3)) / 9) * PI * 2, d = R * q.range(0.72, 1.12); return [u + Math.cos(a) * d * w, v + Math.sin(a) * d]; });
  const gash = (F, u, v, du, dv, c = '#dfe6e6') => k.add(bead(F, [[u - du, v - dv], [u, v + dv * 0.3], [u + du, v + dv]], { w: 0.005, h: 0.003, lift: 0.004, n: 2 }), c, 'brushed');
  const tail = [() => gash(bar, 0.62, 0.45, 0.2, 0.02, '#5a4a44'), () => nick(top, -0.34, 2.2, 0.03, bare, 1.9), () => { nick(bar, -0.84, 0.455, 0.036, rust, 2.2); gash(bar, -0.6, 0.44, 0.16, -0.015, '#5a4a44'); }, () => { gash(top, 0.38, 2.215, 0.17, 0.018); gash(top, 0.44, 2.19, 0.12, 0.012); }, () => nick(top, 0.92, 1.42, 0.034, bare, 0.9), () => nick(step, 0.3, 0.02, 0.05, rust, 1.8), () => { nick(bar, 0.3, 0.465, 0.034, bare, 2.4); gash(bar, 0.36, 0.48, 0.2, -0.01, '#5a4a44'); }, () => nick(top, -0.925, 0.95, 0.036, bare, 0.9), () => { nick(top, 0.1, 2.215, 0.026, bare, 2); gash(top, -0.2, 2.18, 0.2, -0.015); }, () => nick(bar, 0.87, 0.445, 0.036, rust, 2)];
  for (let i = 0; i < 30; i++) {
    if (i % 3 === 1) tail[(i / 3) | 0]();
    const s = r.chance(0.5) ? 1 : -1, where = r(), scorch = r.chance(0.35), R = r.range(0.05, 0.17), u = where < 0.8 ? s * S.uz(r.range(Z0 + 1.6, 2.2)) : r.range(-0.8, 0.8), v = where < 0.6 ? r.range(0.62, 1.12) : where < 0.8 ? r.range(1.28, 1.95) : r.range(0.8, 1.12);
    if (where < .8 && v + 1.6 * R > 1.32 && Math.abs(u) < S.uz(.94) + .36) continue; // 裂痕别横跨能打开的窗子
    if (where < 0.8 && Math.abs(u) < S.uz(1.02) && Math.hypot(1.52 - (2.5 - Math.abs(u) + 0.6), v - 0.42) < 0.6 && v < 0.9) continue;
    k.add(panel(S, blob(u, v, R), { lift: 0.005, edge: 0 }), scorch ? '#2f2320' : C.scar, 'matte'); if (!scorch) k.add(panel(S, blob(u, v, R * 0.62), { lift: 0.008, edge: 0 }), r.chance(0.6) ? '#b9c2c2' : '#d8a27a', r.chance(0.6) ? 'brushed' : 'matte');
    if (r.chance(0.5)) { const a = r.range(-0.3, 0.3); k.add(bead(S, [[u - 0.3, v + a * 0.3], [u + 0.28, v - a * 0.3]], { w: 0.006, h: 0.003, lift: 0.004, n: 2 }), '#c9d0d0', 'brushed'); }
  }
  return k.geometry();
}

// ---------------------------------------------------------------- 贴花
/** 车身上的字、火焰、徽章，合成一个网格。招牌跟着载体走：光板车身 → 侧挂货箱 → 运钞车厢 */
export function decalGeo(S, Q, extra = []) {
  const { Z0, rank } = Q, U = (z) => S.uz(z), out = [...extra], y = 1.655, SG = 352 / 1024;
  const a = Q.cs < 2 ? U(0.66) : 0, w = Math.min(1.78, U(Z0 + 1.02) - U(0.66)), h = w * SG, c = a + w / 2 + 0.02;
  for (const s of [1, -1]) {
    if (Q.cs < 2) out.push(skinDecal(S, s * c - w / 2, y - h / 2, s * c + w / 2, y + h / 2, 'sign'));
    else if (Q.truck) out.push(flatDecal(s * (Q.tw + 0.012), 1.985, (0.3 + Z0 + 1.42) / 2, s * HPI, 1.7, 1.7 * SG, 'sign'), /* 再高就被顶上那圈护板切掉字头 */ flatDecal(s * (Q.tw + 0.047), 2.0, Z0 + 0.86, s * HPI, 0.56, 0.56, 'dial'));
    else out.push(flatDecal(s * 1.2335, 1.575, -0.42, s * HPI, 1.52, 1.52 * SG, 'sign'));
    if (Q.as < 5) { const d = s * U(1.26), r = rank ? 0.19 : 0.15; out.push(skinDecal(S, d - r, 0.99 - r, d + r, 0.99 + r, 'badge', { step: 0.1 })); }
    // 腰间长条：火焰从前轮拱上方往后舔，战车是警示纹，金车是卷草；装了侧甲就只留露在外面的
    if (rank === 2) { const u0 = 0.012, u1 = U(-0.75), v0 = 0.55, v1 = 1.34, o = [[u0, 1.045], [U(0.94), 1.045], [U(0.86), 0.55], [!Q.bare ? U(0.5) : u1, 0.55], [!Q.bare ? U(0.5) : u1, 1.34], [u0, 1.34]]; out.push(skinDecal(S, s * u0, v0, s * u1, v1, 'strip', { back: s < 0, step: 0.12, out: s > 0 ? o : flip2(o) })); }
    else if (rank === 4 && Q.bare) out.push(skinDecal(S, s * U(0.6), 0.84, s * U(Q.ax[0] + Q.AR + 0.12), 1.12, 'strip', { back: s < 0 })); else if (rank === 1 && Q.bare) out.push(skinDecal(S, s * U(0.72), 0.62, s * U(Q.ax[0] + Q.AR + 0.04), 1.16, 'strip', { back: s < 0 }));
  }
  if (Q.as < 4) out.push(flatDecal(0, 0.485, 2.628, 0, 0.44, 0.165, 'plate')); out.push(flatDecal(0, 0.595, Z0 - 0.054, PI, 0.42, 0.158, 'plate'), flatDecal(0, 1.72, 0.745, PI, 0.66, 0.247, 'care'));
  return mergeDecals(out);
}
export const doorDecalGeo = (s) => { const S = new Sheet((u, v, o) => o.set(-u, v, -0.071)), c = s * 0.46, w = EN ? 0.29 : 0.2; /* 英文是整个词，贴宽一点才撑满门板 */ return panel(S, rect2(c - w, -0.407, c + w, -0.105), { edge: 0, step: 9, uv: [c - w, -0.407, c + w, -0.105, cell(s > 0 ? 'kuai' : 'ban')] }); };
export { topDecal };
