// 货车改装件（一）：货厢、装甲、漏油。每件一个函数，按等级往 k（车身）和 r（车顶，可整体隐藏）里添零件；占位见 vanBody.js 的 plan()。
// 节点等级换大件，中间每一级也至少多一样看得见的东西。
import * as THREE from 'three';
import { taper, ring, extrude, hexa, torus, capsule } from './kit.js';
import { Sheet, panel, bead, mount, studs, rect2, arch2, flip2, headlamp, lodKey } from './carkit.js';
import { box, cyl, tube, lathe, sphere, FR, AY } from './vanBody.js';
import { C, flatDecal } from './vanPaint.js';

const PI = Math.PI, HPI = PI / 2, sides = [1, -1];
const STEEL = [0.4, 0.55, 0], BLK = '#231c1d';
/** 抬高一层的曲面：给焊在车身外的钢板打铆钉 */
export class Lift extends Sheet { constructor(S, h) { super(null); this.S = S; this.h = h; this._n = new THREE.Vector3(); } at(u, v, o) { this.S.at(u, v, o); return o.addScaledVector(this.S.normal(u, v, this._n), this.h); } }
/** 平面上一排大铆钉。axis 为朝外的轴 */
export function rivets(k, pts, r = 0.02, axis = 'x', c = C.rivet) { if (lodKey() < 2) return; for (const [x, y, z] of pts) { const s = axis === 'x' ? Math.sign(x) || 1 : 1; k.add(lathe([[r, 0], [r * 0.75, r * 0.5], [0, r * 0.7]], 6, 0, { smooth: true }), c, 'metal', { x, y, z, ...(axis === 'x' ? { rz: -s * HPI } : axis === 'z' ? { rx: HPI } : axis === '-z' ? { rx: -HPI } : {}), ao: 0 }); } }
/** 右侧写好的八角块翻到左侧：x 取反、左右两列对调，免得里外翻面 */
export const hexS = (P, s, b, puff) => hexa(s > 0 ? P : P.map((_, i) => { const [x, y, z] = P[i ^ 1]; return [-x, y, z]; }), b, puff);
const row = (n, a, b, fn) => Array.from({ length: n }, (_, i) => fn(a + ((b - a) * (i + 0.5)) / n));

// ================================================================ 货厢
/** list：收集贴字 */
export function modCargo(k, r, Q, list) {
  const { cs } = Q; if (cs === 1 || cs === 2) rack(r, Q); if (cs >= 2 && cs < 5) sideBoxes(k, Q); if (cs === 3 || cs === 4) highTop(r, Q); if (cs === 5) truck(k, r, Q, list);
}
/** 车顶货架：围栏 + 一级多一样行李（皮箱备胎 → 奶瓶箱 → 卷毯 → 大油布包） */
function rack(k, Q) {
  const lv = Q.L.cargo, a = Q.rk0, b = Q.rk1, m = (a + b) / 2, Y = 2.5, R = 0.022, hi = lodKey();
  k.both((q, s) => { q.add(tube([[0.7 * s, Y, a], [0.72 * s, Y, a + 0.1], [0.72 * s, Y, m], [0.72 * s, Y, b - 0.1], [0.66 * s, Y + 0.02, b]], R, 12, 7), C.chr, 'chrome', { ao: 0 }); q.add(tube([[0.72 * s, Y - 0.08, a + 0.06], [0.72 * s, Y - 0.08, b - 0.06]], 0.013, 2, 6), C.chr, 'chrome', { ao: 0 }); for (const z of [a + 0.12, m, b - 0.12]) q.add(cyl(0.02, 0.028, 0.19, 8, 0), C.chr, 'chrome', { x: 0.72 * s, y: Y - 0.095, z, ao: 0 }); });
  for (let i = 0; i < 5; i++) k.add(cyl(0.014, 0.014, 1.42, 6, 0), C.chr, 'chrome', { y: Y - 0.07, z: a + 0.1 + (i * (b - a - 0.2)) / 4, rz: HPI, ao: 0 }); for (const z of [a, b]) k.add(tube([[-0.7, Y, z], [0, Y + 0.02, z + (z > 0 ? 0.03 : -0.02)], [0.7, Y, z]], R, 8, 7), C.chr, 'chrome', { ao: 0 });
  const y = Y - 0.055;
  k.at({ x: -0.32, y: y + 0.13, z: b - 0.36, ry: 0.07 }, (q) => { q.add(box(0.62, 0.26, 0.44, 0.05), '#a35e33', 'leather'); q.both((c, s) => { c.add(box(0.055, 0.272, 0.452, 0), '#5f331d', 'leather', { x: 0.18 * s, ao: 0 }); c.add(box(0.05, 0.05, 0.02, 0), C.gold, 'brass', { x: 0.18 * s, z: -0.23, ao: 0 }); }); q.add(tube([[-0.09, 0, -0.22], [-0.06, 0.02, -0.28], [0.06, 0.02, -0.28], [0.09, 0, -0.22]], 0.014, 6, 6), '#5f331d', 'leather', { ao: 0 }); });
  k.at({ y: y + 0.11, z: a + 0.44 }, (q) => { q.add(ring(0.36, 0.2, 0.2, 18, 0.05), '#2a2426', 'rubber'); q.add(cyl(0.21, 0.21, 0.1, 14, 0.02), C.rim, 'gloss', { ao: 0 }); q.add(cyl(0.08, 0.07, 0.14, 10, 0.02), C.chr, 'chrome', { ao: 0 }); q.add(box(0.05, 0.02, 0.8, 0), '#5f331d', 'leather', { y: 0.105, ao: 0 }); q.add(box(0.8, 0.02, 0.05, 0), '#5f331d', 'leather', { y: 0.106, ao: 0 }); });
  if (lv >= 2) k.at({ x: 0.37, y: y + 0.1, z: b - 0.37, ry: -0.08 }, (q) => { for (const z of [-0.18, 0.18]) q.add(box(0.5, 0.2, 0.025, 0), C.box, 'satin', { z }); for (const x of [-0.24, 0.24]) q.add(box(0.025, 0.2, 0.36, 0), C.box, 'satin', { x }); q.add(box(0.48, 0.02, 0.35, 0), '#154f4c', 'satin', { y: -0.085 }); for (let i = 0; i < 6; i++) { const p = { x: -0.155 + (i % 3) * 0.155, z: i < 3 ? -0.08 : 0.085 }; q.add(lathe([[0.058, -0.06], [0.058, 0.07], [0.031, 0.14], [0.034, 0.19]], hi > 1 ? 10 : 6, 0, { smooth: true }), '#fffaf0', 'gloss', { ...p, ao: 0 }); q.add(cyl(0.036, 0.034, 0.025, 8, 0), i % 2 ? '#e8401f' : C.gold, 'metal', { ...p, y: 0.195, ao: 0 }); } });
  if (lv >= 3) k.at({ y: y + 0.14, z: b - 0.8, rz: HPI }, (q) => { q.add(cyl(0.14, 0.14, 1.24, 14, 0.03), '#b83a22', 'fabric'); for (const x of [-0.46, 0.46]) q.add(cyl(0.1425, 0.1425, 0.1, 14, 0), '#f3d9a0', 'fabric', { y: x, ao: 0 }); for (const x of [-0.24, 0.24]) q.add(cyl(0.148, 0.148, 0.05, 14, 0), '#5f331d', 'leather', { y: x, ao: 0 }); });
  if (lv >= 6) k.at({ x: 0.02, y: y + 0.36, z: b - 0.42 }, (q) => { q.add(capsule(0.17, 0.72, 4, 12), '#6d7a4a', 'fabric', { rz: HPI, sy: 1, sz: 0.85 }); for (const x of [-0.24, 0.24]) q.add(cyl(0.175, 0.175, 0.05, 12, 0), '#4b3324', 'leather', { x, rz: HPI, sz: 0.87, ao: 0 }); });
}
/** 侧挂货箱：外壁上半挂出来的大铁箱，翻盖、皮带、铜搭扣。4 级一口长箱，5 级起后面再接一口带抽屉的 */
function sideBoxes(k, Q) {
  const lv = Q.L.cargo, y = 1.565, chest = (q, s, z0, z1, drawers) => {
    const len = z1 - z0, z = (z0 + z1) / 2, X = 1.085 * s; q.add(box(0.29, 0.62, len, 0.055), C.box, 'paint', { x: X, y, z }); q.add(box(0.315, 0.1, len + 0.03, 0.04), C.lid, 'paint', { x: X, y: y + 0.32, z, ao: 0 }); q.add(box(0.27, 0.05, len - 0.08, 0.012), '#3a3335', 'metal', { x: X - 0.01 * s, y: y - 0.325, z, ao: 0 });
    for (const e of [z0 + 0.075, z1 - 0.075]) { q.add(box(0.305, 0.635, 0.055, 0.008), C.band === C.box ? C.lid : C.band, 'satin', { x: X, y, z: e, ao: 0 }); q.add(box(0.03, 0.09, 0.075, 0.008), C.gold, 'brass', { x: X + 0.15 * s, y: y + 0.22, z: e, ao: 0 }); }
    if (drawers) for (const dy of [-0.16, 0.08]) { q.add(box(0.02, 0.2, len - 0.24, 0.006), C.lid, 'paint', { x: X + 0.143 * s, y: y + dy, z, ao: 0 }); q.add(box(0.03, 0.03, 0.22, 0.008), C.chr, 'chrome', { x: X + 0.158 * s, y: y + dy + 0.03, z, ao: 0 }); }
  };
  k.both((q, s) => { chest(q, s, -1.3, 0.46, false); if (lv >= 5) chest(q, s, Q.Z0 + 0.46, -1.34, true); q.add(tube([[1.0 * s, 1.95, Q.Z0 + 0.5], [1.0 * s, 1.97, -0.4], [1.0 * s, 1.95, 0.42]], 0.02, 6, 6), C.chr, 'chrome', { ao: 0 }); });
}
/** 高顶货厢：车顶中段整块升起来，暖光侧窗、红色加强箍；往后每级添护栏帆布卷、冷风机、天线、警示灯、排灯 */
function highTop(k, Q) {
  const lv = Q.L.cargo, T = Q.top, z0 = Q.rk0, z1 = Q.rk1 + 0.1, B = 2.25, w0 = 0.77, w1 = 0.67, len = z1 - z0, slab = (e, za, zb, ya, yb, c, surf = 'paint', bv = 0.07) => { const f = (y) => (y - B) / (T - B), wa = w0 + (w1 - w0) * f(ya) + e, wb = w0 + (w1 - w0) * f(yb) + e; k.add(hexa([[-wa, ya, za], [wa, ya, za], [-wb, yb, za + 0.07 * f(yb)], [wb, yb, za + 0.07 * f(yb)], [-wa, ya, zb], [wa, ya, zb], [-wb, yb, zb - 0.3 * f(yb)], [wb, yb, zb - 0.3 * f(yb)]].map(([x, y, z]) => [x, y, z]), bv), c, surf); };
  slab(0, z0, z1, B, T, C.top); slab(0.018, z0 - 0.015, z1 + 0.02, B, B + 0.09, C.band, 'satin', 0.02); // 底边一圈压条
  for (const t of [0.12, 0.5, 0.86]) { const z = z0 + (z1 - 0.3 - z0) * t; k.add(hexa([[-w0 - 0.02, B, z - 0.04], [w0 + 0.02, B, z - 0.04], [-w1 - 0.02, T + 0.018, z - 0.04], [w1 + 0.02, T + 0.018, z - 0.04], [-w0 - 0.02, B, z + 0.04], [w0 + 0.02, B, z + 0.04], [-w1 - 0.02, T + 0.018, z + 0.04], [w1 + 0.02, T + 0.018, z + 0.04]], 0.012), C.band, 'satin', { ao: 0 }); }
  k.both((q, s) => { const h = T - B, tilt = Math.atan(0.1 / h); for (const t of [0.31, 0.68]) q.at({ x: (w0 - 0.1 * 0.56) * s, y: B + h * 0.56, z: z0 + (len - 0.3) * t, rz: tilt * s }, () => { q.add(box(0.05, 0.25, len * 0.19, 0.02), C.chr, 'chrome', { ao: 0 }); q.add(box(0.062, 0.19, len * 0.19 - 0.07, 0.02), '#ffd68a', [0.35, 0, 0.55], { ao: 0 }); }); });
  k.at({ y: B + (T - B) * 0.55, z: z1 - 0.15, rx: -Math.atan(0.3 / (T - B)) }, (q) => { for (const x of [-0.38, 0, 0.38]) { q.add(cyl(0.075, 0.075, 0.04, 14, 0.01), C.chr, 'chrome', { x, rx: HPI, ao: 0 }); q.add(cyl(0.055, 0.045, 0.05, 12, 0.01), '#ffb52e', 'warm', { x, z: 0.012, rx: HPI, ao: 0 }); } });
  if (lv >= 8) { k.both((q, s) => { q.add(tube([[0.56 * s, T + 0.1, z0 + 0.12], [0.56 * s, T + 0.1, z1 - 0.42]], 0.02, 2, 7), C.chr, 'chrome', { ao: 0 }); for (const t of [0.05, 0.5, 0.95]) q.add(cyl(0.015, 0.02, 0.1, 6, 0), C.chr, 'chrome', { x: 0.56 * s, y: T + 0.05, z: z0 + 0.12 + (len - 0.54) * t, ao: 0 }); }); k.add(capsule(0.12, 0.7, 4, 12), '#6d7a4a', 'fabric', { y: T + 0.12, z: z1 - 0.56, rz: HPI }); for (const x of [-0.22, 0.22]) k.add(cyl(0.125, 0.125, 0.045, 12, 0), '#4b3324', 'leather', { x, y: T + 0.12, z: z1 - 0.56, rz: HPI, ao: 0 }); }
  if (lv >= 9) k.at({ y: T, z: z0 + 0.36 }, (q) => { q.add(taper(0.62, 0.16, 0.5, 0.54, 0.42, 0.03), '#d9dedb', 'satin', { y: 0.08 }); q.add(cyl(0.18, 0.18, 0.03, 18, 0.006), BLK, 'matte', { y: 0.17, ao: 0 }); for (let i = 0; i < 4; i++) q.add(box(0.3, 0.012, 0.05, 0), C.chr, 'chrome', { y: 0.19, ry: (i * PI) / 4, ao: 0 }); });
  if (lv >= 11) k.both((q, s) => { q.add(cyl(0.006, 0.014, 0.85, 6, 0), C.chr, 'chrome', { x: 0.58 * s, y: T + 0.42, z: z0 + 0.1, rx: -0.12, ao: 0 }); q.add(sphere(0.035, 8, 6), '#ff3b1c', 'lit', { x: 0.58 * s, y: T + 0.84, z: z0 + 0.05, ao: 0 }); });
  if (lv >= 12) k.both((q, s) => beacon(q, 0.5 * s, T, z1 - 0.9));
  if (lv >= 13) { k.add(box(1.1, 0.05, 0.08, 0.015), '#3a3335', 'metal', { y: T + 0.06, z: z1 - 0.36, ao: 0 }); for (let i = 0; i < 4; i++) k.at({ x: -0.42 + i * 0.28, y: T + 0.17, z: z1 - 0.32 }, (q) => headlamp(q, 0.085, { color: '#ffe08a', glow: 'warm' })); }
}
const beacon = (q, x, y, z, s = 1) => q.at({ x, y, z, s }, () => { q.add(cyl(0.085, 0.075, 0.05, 12, 0.012), '#3a3335', 'metal', { y: 0.025, ao: 0 }); q.add(lathe([[0.065, 0.05], [0.065, 0.13], [0.045, 0.165], [0, 0.175]], 12, 0, { smooth: true }), '#ffa21c', 'glow', { ao: 0 }); });
/** 重装运钞卡车：方头方脑的装甲厢体，角柱、护栏、侧面一扇保险库圆门，尾檐一块大字牌 */
function truck(k, r, Q, list) {
  const z0 = Q.Z0 + 0.004, z1 = 0.46, len = z1 - z0, zc = (z0 + z1) / 2, W = Q.tw, dz = Q.Z0 + 0.86, T = Q.top, B = 2.295, H = T - B, m = (T + B) / 2;
  k.both((q, s) => {
    q.add(box(0.2, 1.22, len, 0.04), C.cream, 'paint', { x: (W - 0.1) * s, y: 1.72, z: zc });
    for (const y of [1.16, 2.31]) q.add(box(0.07, 0.1, len + 0.01, 0.016), C.plate, STEEL, { x: (W - 0.012) * s, y, z: zc, ao: 0 }); for (const z of [z0 + 0.06, z1 - 0.06]) { q.add(box(0.1, 1.3, 0.13, 0.02), C.plate, STEEL, { x: (W - 0.022) * s, y: 1.72, z, ao: 0 }); rivets(q, row(5, 1.2, 2.25, (y) => [(W + 0.026) * s, y, z]), 0.024); }
    rivets(q, [1.16, 2.31].flatMap((y) => row(Math.round(len / 0.26), z0 + 0.15, z1 - 0.15, (z) => [(W + 0.021) * s, y, z])), 0.02);
    for (const y of [1.42, 1.56]) q.add(box(0.035, 0.055, len - 1.72, 0.012), C.band, 'satin', { x: W * s, y, z: (z1 - 0.12 + z0 + 1.42) / 2, ao: 0 });
    // 库门：镀铬外圈 + 刻度盘 + 舵轮
    q.at({ x: W * s, y: 2.0, z: dz, rz: -HPI * s }, () => { q.add(lathe([[0.4, -0.02], [0.42, 0.03], [0.38, 0.055], [0.32, 0.045]], 26, 0.008, { smooth: true }), C.chr, 'chrome', { ao: 0 }); q.add(cyl(0.34, 0.33, 0.05, 24, 0.006), C.plate, STEEL, { y: 0.018, ao: 0 }); q.add(torus(0.16, 0.02, 6, 18), C.gold, 'gold', { y: 0.095, rx: HPI, ao: 0 }); for (let i = 0; i < 3; i++) q.add(cyl(0.014, 0.014, 0.4, 6, 0), C.gold, 'gold', { y: 0.095, rx: HPI, ry: 0, rz: (i * PI) / 3, ao: 0 }); q.add(cyl(0.05, 0.04, 0.09, 12, 0.012), C.gold, 'gold', { y: 0.07, ao: 0 }); });
  });
  r.add(box(2 * W, H, len, 0.08), C.top, 'paint', { y: m, z: zc }); r.both((q, s) => { for (let i = 0, n = 4; i < n; i++) { const z = z0 + 0.45 + ((len - 0.8) * i) / (n - 1); q.add(box(0.03, 0.16, 0.4, 0.02), C.chr, 'chrome', { x: W * s, y: m + 0.03, z, ao: 0 }); q.add(box(0.036, 0.1, 0.33, 0.02), '#ffd68a', [0.35, 0, 0.55], { x: (W + 0.002) * s, y: m + 0.03, z, ao: 0 }); } });
  for (const z of [z0 + 0.05, z1 - 0.08, z0 + len * 0.36, z0 + len * 0.68]) r.add(box(2 * W + 0.02, H + 0.02, 0.07, 0.075), C.band, 'satin', { y: m, z, ao: 0 });
  // 导流罩：从厢顶斜到驾驶室顶
  r.add(hexa([[-1.0, 2.22, z1 - 0.05], [1.0, 2.22, z1 - 0.05], [-0.98, T - 0.05, z1 - 0.05], [0.98, T - 0.05, z1 - 0.05], [-0.86, 2.22, z1 + 0.42], [0.86, 2.22, z1 + 0.42], [-0.8, 2.37, z1 + 0.36], [0.8, 2.37, z1 + 0.36]], 0.05), C.top, 'paint'); for (const x of [-0.6, -0.3, 0, 0.3, 0.6]) r.add(capsule(0.032, 0.1, 3, 8), '#ffb52e', 'glow', { x, y: T - 0.09, z: z1 + 0.03, rz: HPI, ao: 0 });
  r.both((q, s) => beacon(q, 0.92 * s, T - 0.012, z1 - 0.32, 1.2));
  // 尾檐大字牌
  r.add(box(0.98, 0.36, 0.05, 0.03), C.tailL, 'paint', { y: m + 0.01, z: z0 - 0.015, ao: 0 }); r.add(box(1.04, 0.42, 0.03, 0.03), C.chr, 'chrome', { y: m + 0.01, z: z0 - 0.008, ao: 0 }); list.push(flatDecal(-0.22, m + 0.01, z0 - 0.044, PI, 0.34, 0.34, 'ban'), flatDecal(0.22, m + 0.01, z0 - 0.044, PI, 0.34, 0.34, 'kuai'));
}

// ================================================================ 装甲
export function modArmor(k, r, Q, S, RS, list) {
  const A = Q.L.armor, { as, Z0, AR } = Q, U = (z) => S.uz(z), at = (s) => (s > 0 ? (p) => p : flip2); if (!as) return;
  const plate = (f, out, o = {}) => { k.add(panel(S, f(out), { lift: 0.045, edge: 0.012, deep: 0.05, ...o }), C.plate, STEEL, { ao: 0 }); }, weld = (s, z0, z1, y0, y1) => { const f = at(s), a = U(z1), b = U(z0), L = new Lift(S, 0.045); plate(f, rect2(a, y0, b, y1, 0.05, 3)); if (b - a > 0.5) k.add(bead(L, f(rect2(a + 0.13, y0 + 0.13, b - 0.13, y1 - 0.13, 0.05, 2)), { w: 0.014, h: 0.012, closed: true, step: 0.3 }), C.plate, STEEL, { ao: 0 }); for (const y of [y0 + 0.055, y1 - 0.055]) studs(k, L, f([[a + 0.04, y], [b - 0.04, y]]), 0.17, 0.023, C.rivet); };
  // 防撞杠：粗管三横两竖，外侧各弯出一圈护灯；2 级加一对射灯
  const PL = as >= 4, bar = C.chr;
  if (!PL) { k.both((q, s) => { q.add(tube([[0.4 * s, 0.32, 2.6], [0.44 * s, 0.62, 2.86], [0.4 * s, 1.02, 2.76]], 0.048, 10, 9), bar, 'chrome', { ao: 0 }); q.add(tube([[0.42 * s, 0.42, 2.78], [0.8 * s, 0.44, 2.74], [0.98 * s, 0.6, 2.56], [0.96 * s, 0.98, 2.5], [0.72 * s, 1.12, 2.64], [0.42 * s, 1.0, 2.76]], 0.036, 16, 8), bar, 'chrome', { ao: 0 }); }); for (const [y, w, z] of [[0.62, 0.9, 2.86], [1.0, 0.86, 2.775]]) k.add(cyl(0.042, 0.042, w, 10, 0), bar, 'chrome', { y, z, rz: HPI, ao: 0 }); }
  if (A >= 2) k.both((q, s) => q.at({ x: (Q.es >= 4 ? 0.52 : 0.26) * s, y: Q.es >= 4 ? 1.1 : 1.13, z: Q.es >= 4 ? 2.76 : 2.8 }, () => { q.add(cyl(0.02, 0.02, 0.12, 6, 0), '#3a3335', 'metal', { y: -0.1, ao: 0 }); headlamp(q, 0.135, { color: '#ffe08a', glow: 'warm' }); q.add(torus(0.142, 0.018, 6, 18), C.gold, 'gold', { z: 0.02, ao: 0 }); }));
  // 侧装甲板
  if (as >= 2) for (const s of sides) { weld(s, Q.ax[0] + AR + 0.09, 0.44, 0.5, 1.14); if (Q.ax.at(-1) - AR - 0.09 - Z0 > 0.22) weld(s, Z0 + 0.03, Q.ax.at(-1) - AR - 0.08, 0.5, 1.14); }
  if (A >= 4) k.both((q, s) => { const a = Q.ax[0] + AR + 0.16; q.add(tube([[1.0 * s, 0.4, 0.62], [1.12 * s, 0.4, 0.5], [1.12 * s, 0.4, a + 0.12], [1.0 * s, 0.4, a]], 0.06, 10, 8), C.chr, 'chrome', { ao: 0 }); q.add(box(0.13, 0.02, 0.42 - a, 0.008), C.hz, 'paint', { x: 1.12 * s, y: 0.462, z: (a + 0.62) / 2, ao: 0 }); for (const t of [0.2, 0.8]) q.add(box(0.14, 0.05, 0.06, 0.01), '#3a3335', 'metal', { x: 1.04 * s, y: 0.4, z: a + (0.5 - a) * t, ao: 0 }); });
  // 防弹窗栅：挡风玻璃、车门、圆窗（尾门上的在 buildDoor）
  if (as >= 3) for (const s of sides) {
    const f = at(s); for (let i = 0; i < 4; i++) k.add(bead(S, f([[0.1 + i * 0.22, 1.35], [0.1 + i * 0.2, 2.0]]), { w: 0.017, h: 0.036, lift: 0.03, n: 3 }), C.chr, 'metal', { ao: 0 }); for (const y of [1.36, 1.66, 1.97]) k.add(bead(S, f([[0.0, y], [0.92, y]]), { w: 0.02, h: 0.03, lift: 0.045, n: 3, step: 0.1 }), C.chr, 'metal', { ao: 0 });
    for (const z of [1.08, 1.28, 1.48, 1.68]) k.add(bead(S, f([[U(z), 1.33], [U(z), 1.96]]), { w: 0.017, h: 0.03, lift: 0.02, n: 3 }), C.chr, 'metal', { ao: 0 }); for (const y of [1.33, 1.96]) k.add(bead(S, f([[U(0.96), y], [U(1.84), y]]), { w: 0.026, h: 0.034, lift: 0.02, n: 3 }), C.plate, STEEL, { ao: 0 });
  }
  if (A >= 6 && !PL) k.both((q, s) => q.at(mount(S, s * S.ux(0.665), 0.86, 0.075), () => { q.add(torus(0.215, 0.03, 6, 20), C.hz, 'paint', { ao: 0 }); for (const x of [-0.085, 0.085]) { q.add(cyl(0.02, 0.02, 0.4, 6, 0), BLK, 'satin', { x, z: 0.03, ao: 0 }); q.add(cyl(0.02, 0.02, 0.4, 6, 0), BLK, 'satin', { y: x, z: 0.03, rz: HPI, ao: 0 }); } })); // 黄圈黑网，大灯外面一眼看得见
  // 重型尾杠：钢梁两头刷警示色
  if (A >= 7) { const z = Z0 - 0.15; k.add(box(1.5, 0.25, 0.2, 0.04), C.plate, STEEL, { y: 0.42, z, ao: 0.3 }); k.both((q, s) => { q.add(box(0.38, 0.27, 0.22, 0.045), C.hz, 'paint', { x: 0.93 * s, y: 0.42, z, ao: 0 }); for (const x of [0.83, 0.99]) q.add(hexS([[-0.075, -0.139, -0.114], [0.005, -0.139, -0.114], [0.0, 0.139, -0.114], [0.08, 0.139, -0.114], [-0.075, -0.139, 0.1], [0.005, -0.139, 0.1], [0, 0.139, 0.1], [0.08, 0.139, 0.1]], s, 0), BLK, 'satin', { x: x * s, y: 0.42, z, ao: 0 }); q.add(torus(0.055, 0.02, 6, 12), '#e8401f', 'gloss', { x: 0.64 * s, y: 0.36, z: z - 0.13, ao: 0 }); }); rivets(k, row(5, -0.5, 0.5, (x) => [x, 0.5, z - 0.1]), 0.022, '-z'); }
  if (PL) plough(k, Q, A);
  // 全身重甲：前翼子板、车门、驾驶室顶、肩墙、后轮裙板
  if (as >= 5) {
    const r1 = AR + (Q.ts ? 0.13 : 0.08), B = PI - Math.asin((0.54 - AY) / r1), sk = Math.max(1.07, Q.wx + Q.ww / 2 + 0.045);
    for (const s of sides) {
      const f = at(s), L = new Lift(S, 0.045); plate(f, [[U(0.83), 0.54], [U(0.83), 1.15], [U(2.12), 1.15], ...arch2(S, FR, AY, r1, 0.45, B, 12)]); studs(k, L, f([[U(0.86), 1.1], [U(2.08), 1.1]]), 0.17, 0.023, C.rivet); studs(k, L, f([[U(0.87), 0.6], [U(0.87), 1.05]]), 0.16, 0.023, C.rivet);
      if (!Q.truck) { const a = Z0 + 1.3, b = 0.42; r.add(hexS([[0.8, 2.2, a], [0.86, 2.2, a], [0.9, 2.52, a + 0.16], [0.96, 2.52, a + 0.16], [0.8, 2.2, b], [0.86, 2.2, b], [0.9, 2.52, b - 0.16], [0.96, 2.52, b - 0.16]], s, 0.018), C.plate, STEEL, { ao: 0 }); for (const t of [0.3, 0.7]) r.add(box(0.09, 0.05, (b - a) * 0.22, 0.01), BLK, 'matte', { x: 0.9 * s, y: 2.39, z: a + (b - a) * t, rz: -0.3 * s, ao: 0 }); rivets(r, row(6, a + 0.1, b - 0.1, (z) => [0.876 * s, 2.25, z]), 0.02); }
      for (const z of Q.ax) { k.add(extrude([[-0.46, 0.02], [0.46, 0.02], [0.4, 0.4], [0.3, 0.5], [-0.3, 0.5], [-0.4, 0.4]], 0.05, 0.014), C.plate, STEEL, { x: sk * s, y: 0.56, z, ry: HPI, ao: 0 }); rivets(k, [[-0.3, 0.1], [0.3, 0.1], [-0.25, 0.42], [0.25, 0.42]].map(([a, y]) => [(sk + 0.025) * s, 0.56 + y, z + a]), 0.024); k.add(box(0.05, 0.055, 0.34, 0.01), C.hz, 'paint', { x: (sk + 0.008) * s, y: 0.8, z, ao: 0 }); }
      if (Q.ax.length > 1) k.add(box(0.05, 0.12, Q.ax[0] - Q.ax[1], 0.012), C.plate, STEEL, { x: sk * s, y: 0.98, z: (Q.ax[0] + Q.ax[1]) / 2, ao: 0 });
    }
    r.add(panel(RS, rect2(-0.68, 0.84, 0.68, 1.72, 0.12, 4), { lift: 0.03, edge: 0.012, deep: 0.035, step: 0.2 }), C.plate, STEEL, { ao: 0 }); studs(r, new Lift(RS, 0.03), [[-0.6, 0.9], [0.6, 0.9]], 0.2, 0.024, C.rivet); studs(r, new Lift(RS, 0.03), [[-0.6, 1.66], [0.6, 1.66]], 0.2, 0.024, C.rivet);
    k.add(box(1.5, 0.12, 0.05, 0.015), C.plate, STEEL, { y: 2.215, z: Z0 - 0.028, ao: 0 }); list.push(flatDecal(0, 2.215, Z0 - 0.056, PI, 1.4, 0.1, 'strip'));
  }
}
/** 推土铲：V 形凹面，中间高两头低，黄黑斜纹；9 级长出钢牙 */
function plough(k, Q, A) {
  const top = (x) => 0.6 + 0.3 * Math.max(0, 1 - Math.abs(x) / 0.46), P = new Sheet((u, v, o) => o.set(u, 0.12 + top(u) * v, 3.12 - 0.34 * Math.min(1.2, Math.abs(u)) - 0.62 * v * (1 - v) - 0.1 * v)), W = 1.17;
  for (const s of sides) {
    const f = s > 0 ? (p) => p : flip2; k.add(panel(P, f([[0, 0], [W, 0], [W, 1], [0.46, 1], [0, 1]]), { step: [0.24, 0.16], edge: 0.014, deep: 0.07, raw: (u) => Math.abs(u) < 1e-3 }), C.blade, 'paint', { ao: 0 }); k.add(panel(P, f([[0, 0], [W, 0], [W, 1], [0.46, 1], [0, 1]]), { step: [0.6, 0.3], flip: true, lift: 0.06, edge: 0 }), '#5a4a30', 'satin', { ao: 0 });
    for (let i = 0; i < 4; i++) { const x = 0.06 + i * 0.29, d = 0.17; k.add(panel(P, f([[x, 0.02], [x + 0.13, 0.02], [Math.min(W - 0.01, x + 0.13 + d), 0.98], [Math.min(W - 0.02, x + d), 0.98]]), { step: 0.2, lift: lodKey() ? 0.005 : 0.03, edge: 0.002, deep: 0.005 }), BLK, 'satin', { ao: 0 }); }
    k.add(tube([[0.02 * s, 1.03, 3.0], [0.25 * s, 0.9, 2.93], [0.5 * s, 0.735, 2.85], [W * s, 0.73, 2.62]], 0.034, 10, 8), C.chr, 'chrome', { ao: 0 }); k.add(box(0.05, 0.62, 0.2, 0.014), C.plate, STEEL, { x: W * s, y: 0.42, z: 2.66, ao: 0 });
    k.add(tube([[0.5 * s, 0.4, 2.3], [0.52 * s, 0.4, 2.86]], 0.05, 2, 8), '#3a3335', 'metal', { ao: 0 }); k.add(tube([[0.4 * s, 0.9, 2.5], [0.36 * s, 1.06, 2.76], [0.14 * s, 1.05, 2.9]], 0.036, 8, 8), C.chr, 'chrome', { ao: 0 });
    if (A >= 9) for (let i = 0; i < 4; i++) { const x = 0.16 + i * 0.28; k.add(hexa([[-0.09, -0.02, 0], [0.09, -0.02, 0], [-0.075, 0.2, 0], [0.075, 0.2, 0], [-0.014, 0.05, 0.3], [0.014, 0.05, 0.3], [-0.014, 0.09, 0.3], [0.014, 0.09, 0.3]], 0), '#f1f4f2', 'chrome', { x: x * s, y: 0.1, z: 3.1 - 0.34 * x, ry: 0.32 * s, ao: 0 }); }
  }
}

// ================================================================ 漏油
/** 油桶躺在尾顶：桶底朝后，黄底黑油滴，追车时正对着镜头。3 级起两根喷嘴探出车尾；5 级换成旋转油塔（塔头见 turretGeo） */
export function modOil(k, Q) {
  const lv = Q.L.oil, { os } = Q; if (!os) return; const y = Q.deck, z = Q.Z0 + 0.33, two = lv >= 2, xs = os >= 3 ? [0.57, -0.57] : two ? [0.23, -0.23] : [0], R = os >= 3 ? 0.165 : 0.2, Y = y + 0.03 + R;
  k.add(box(os >= 3 ? 1.46 : two ? 0.96 : 0.56, 0.06, 0.5, 0.015), '#3a3335', 'metal', { y: y + 0.02, z });
  for (const x of xs) {
    k.at({ x, y: Y, z }, (q) => { q.add(cyl(R, R, 0.58, 18, 0.02), '#2b2627', 'gloss', { rx: HPI, ao: 0 }); for (const d of [-0.2, 0, 0.2]) q.add(cyl(R + 0.012, R + 0.012, d ? 0.03 : 0.12, 18, 0), C.hz, 'paint', { z: d, rx: HPI, ao: 0 });
      q.add(cyl(R * 0.94, R * 0.94, 0.02, 18, 0.005), C.hz, 'paint', { z: -0.293, rx: HPI, ao: 0 }); q.add(extrude([[0, 0.105], [0.035, 0.035], [0.055, -0.02], [0.045, -0.062], [0, -0.082], [-0.045, -0.062], [-0.055, -0.02], [-0.035, 0.035]].map(([a, b]) => [a * R * 6, b * R * 6]), 0.02, 0), BLK, 'gloss', { z: -0.303, ao: 0 }); });
    k.add(box(0.05, 0.03, 0.54, 0), '#5f331d', 'leather', { x, y: Y + R + 0.004, z, ao: 0 });
  }
  if (os === 2) for (const x of xs) { const dx = x * 1.15, zz = Q.Z0; k.add(tube([[x, Y + R - 0.02, z - 0.1], [x, Y + R + 0.08, z - 0.2], [dx, Y + R + 0.06, zz - 0.04], [dx, Y + 0.02, zz - 0.2]], 0.045, 12, 8), '#d9a03c', 'brass', { ao: 0 }); k.at({ x: dx, y: Y - 0.03, z: zz - 0.235, rx: 0.5 }, (q) => { q.add(lathe([[0.05, 0.08], [0.06, 0.05], [0.1, -0.06], [0.1, -0.09], [0.075, -0.09]], 12, 0.006), BLK, 'gloss', { ao: 0 }); q.add(cyl(0.106, 0.106, 0.025, 12, 0), C.hz, 'paint', { y: -0.05, ao: 0 }); }); }
  if (os === 2 && lv >= 4) k.at({ y: Y + R + 0.03, z: z + 0.1 }, (q) => { q.add(cyl(0.19, 0.19, 0.07, 18, 0.014), C.chr, 'chrome', { rx: HPI - 0.4, y: 0.18, ao: 0 }); q.add(cyl(0.16, 0.16, 0.078, 18, 0), '#fff3d8', [0.5, 0, 0.4], { rx: HPI - 0.4, y: 0.18, ao: 0 }); q.add(box(0.026, 0.14, 0.092, 0), '#e8401f', 'gloss', { rx: -0.4, y: 0.215, rz: 0, ao: 0 }); q.add(cyl(0.03, 0.03, 0.1, 10, 0), BLK, 'gloss', { rx: HPI - 0.4, y: 0.18, ao: 0 }); q.add(box(0.36, 0.04, 0.08, 0.01), '#3a3335', 'metal', { ao: 0 }); });
  if (os >= 3) { k.add(cyl(0.33, 0.3, 0.12, 20, 0.02), C.plate, STEEL, { y: y + 0.08, z, ao: 0 }); k.add(ring(0.34, 0.27, 0.035, 20, 0), C.hz, 'paint', { y: y + 0.15, z, ao: 0 }); }
}
/** 油塔塔头：原点在转轴底部，炮口朝 −Z */
export function buildTurret(k) {
  k.add(lathe([[0.27, 0], [0.28, 0.06], [0.24, 0.17], [0.14, 0.25], [0, 0.27]], 18, 0.012, { smooth: true }), C.plate, STEEL, { ao: 0.4 }); k.add(cyl(0.283, 0.283, 0.04, 18, 0), C.hz, 'paint', { y: 0.06, ao: 0 });
  k.add(box(0.34, 0.15, 0.2, 0.04), C.plate, STEEL, { y: 0.13, z: -0.2, ao: 0 }); k.both((q, s) => { q.add(cyl(0.05, 0.05, 0.5, 12, 0.008), '#d9a03c', 'brass', { x: 0.09 * s, y: 0.13, z: -0.5, rx: HPI, ao: 0 }); q.add(cyl(0.075, 0.075, 0.12, 12, 0.012), BLK, 'gloss', { x: 0.09 * s, y: 0.13, z: -0.7, rx: HPI, ao: 0 }); q.add(cyl(0.08, 0.08, 0.03, 12, 0), C.hz, 'paint', { x: 0.09 * s, y: 0.13, z: -0.7, rx: HPI, ao: 0 }); });
  k.add(cyl(0.12, 0.12, 0.16, 14, 0.03), '#2b2627', 'gloss', { y: 0.31, ao: 0 }); k.add(cyl(0.125, 0.125, 0.05, 14, 0), C.hz, 'paint', { y: 0.31, ao: 0 }); k.add(sphere(0.055, 10, 8), '#ffa21c', 'glow', { y: 0.42, ao: 0 });
}
export { STEEL, BLK };
