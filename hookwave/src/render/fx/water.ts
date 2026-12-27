// 水的一切：溅水、船首飞沫、跃出时的水帘、滴水、气泡、白沫、鲸喷、浪尖飞沫。
// 尺度换算只在 splashScale 一处：v 是落水物的体长（米），得到水冠高度 H；其余时长、初速全由重力推出来，巨物自然慢而重。
import { U } from '../shared';
import type { C, Kit } from './kit';
import { arcPts, rnd, rr, rs, sph, wind } from './kit';
import type { C3 } from './core';
import { ORI, type Q } from './parts';
import { TEX } from './atlas';

export const WHITE: C3 = [0.9, 0.94, 0.96], CLEAR: C3 = [0.62, 0.8, 0.85];
const G = 9.8;
export const splashScale = (v: number) => { const H = 0.16 + 0.6 * Math.pow(Math.max(v, 0.02), 0.86); return { H, vy: Math.sqrt(2 * G * H), tf: 2 * Math.sqrt((2 * H) / G), R: 0.06 + 0.2 * Math.pow(Math.max(v, 0.02), 0.9) }; };
const DROP: Partial<Q> = { tex: TEX.bead, ori: ORI.vel, g: G, drag: 0.12, stretch: 0.03, sea: 1, c0: CLEAR, a: 0.95, fin: 0, fout: 0.9 };
const CLUS: Partial<Q> = { tex: TEX.drops, ori: ORI.vel, g: G, drag: 0.3, sea: 1, c0: WHITE, a: 0.95, ero: 0.9, fin: 0.02, fout: 0.35 };
const FING: Partial<Q> = { tex: TEX.sheet, ori: ORI.vel, g: G, drag: 0.25, c0: WHITE, a: 0.95, ero: 1, fin: 0.02, fout: 0.15, asp: 0.62 };
const SPRAY: Partial<Q> = { tex: TEX.spray, ori: ORI.bill, g: G, drag: 0.55, c0: WHITE, a: 0.85, ero: 0.95, fin: 0.03, fout: 0.2, ease: 0.6, sea: 1 };
const MIST: Partial<Q> = { tex: TEX.puff, ori: ORI.bill, g: 0.4, drag: 1.4, c0: [0.86, 0.9, 0.93], a: 0.4, fin: 0.15, fout: 0.2, ease: 0.6 };

/** 圆周上抛一颗：半径 r、向外 vr、向上 vy */
const ring = (q: Q, c: C, a: number, r: number, vr: number, vy: number) => { q.x = c.x + Math.cos(a) * r; q.z = c.z + Math.sin(a) * r; q.y = c.sea; q.vx = Math.cos(a) * vr; q.vz = Math.sin(a) * vr; q.vy = vy; };

export function splash(k: Kit, c: C, v: number, o: { quiet?: boolean; side?: number } = {}) {
  const u = k.under; k.under = false; const { H, vy, tf, R } = splashScale(v), big = Math.min(1, Math.max(0, (v - 2) / 10)), w = wind(), dx = c.dir.x * vy * 0.35 + w[0] * 0.05, dz = c.dir.z * vy * 0.35 + w[1] * 0.05, y = c.sea;
  const T = tf * 0.24;
  // 水冠：外圈张开，内圈更立；巨物再补一圈迟到的
  k.sheet({ x: c.x, y, z: c.z, r: R, vr: vy * 0.36, vy, T, drift: [dx, dz], white: 0.12 + big * 0.35, jag: 0.5, drag: 0.1, rep: v > 4 ? 5 : 3 });
  if (v > 0.35) k.sheet({ x: c.x, y, z: c.z, t0: T * 0.25, r: R * 0.72, vr: vy * 0.17, vy: vy * 1.06, T: T * 1.2, drift: [dx, dz], white: 0.3 + big * 0.35, jag: 0.6, drag: 0.12, rep: v > 4 ? 4 : 2 });
  if (v > 5) k.sheet({ x: c.x, y, z: c.z, t0: T * 0.8, r: R * 1.35, vr: vy * 0.5, vy: vy * 0.62, T: T * 1.1, drift: [dx, dz], white: 0.55, jag: 0.6, drag: 0.15, rep: 6 });
  // 中心回弹水柱：空腔合拢后才起。细长的一股，顶端断成珠
  const tj = tf * 0.42, lg = Math.log2(1 + v);
  if (v > 0.15) { k.sheet({ x: c.x, y, z: c.z, t0: tj, r: R * 0.34 + 0.015, vr: vy * 0.045, vy: vy * (0.8 + big * 0.3), T: T * 1.5, white: 0.45 + big * 0.35, jag: 0.12, drag: 0.08, rep: 1 });
    k.emit(5 + 3 * lg, { ...FING, s0: H * 0.1, s1: H * 0.26, life: tf * 0.5 }, (q) => { ring(q, c, rnd() * 6.283, R * 0.25 * rnd(), vy * 0.05, vy * rr(0.55, 1.05 + big * 0.2)); q.t0 = tj + rnd() * T; q.asp = rr(0.5, 0.8) * (rnd() < 0.5 ? -1 : 1); });
    k.emit(5 + 5 * lg, { ...SPRAY, s0: H * 0.05, s1: H * 0.2, life: tf * 1.1 }, (q) => { ring(q, c, rnd() * 6.283, R * 0.2, vy * 0.09 * rnd(), vy * rr(0.45, 1.15 + big * 0.2)); q.t0 = tj + rnd() * T * 1.4; q.rot = rnd() * 6; }); }
  // 冠缘：水舌只活在上升段；夹着同向甩出去的碎水串，疏密靠一条低频波分，四面一样密就成了王冠
  const ph = rnd() * 6.283, lob = (a: number) => 0.62 + 0.24 * Math.sin(a * 2 + ph) + 0.2 * Math.sin(a * 3 + ph * 2.3);
  k.emit(9 + 6 * lg, { ...FING, s0: H * 0.15, s1: H * 0.42 }, (q, i) => { const a = (i + rnd() * 0.12) * 6.283, l = lob(a), s = rr(0.55, 1) * l * 1.12; ring(q, c, a, R * rr(0.7, 1.2), vy * rr(0.16, 0.5), vy * s); q.vx += dx; q.vz += dz; q.t0 = rnd() * T * 0.9; q.asp = rr(0.6, 1.15) * (rnd() < 0.5 ? -1 : 1); q.s1 *= rr(0.55, 1.2) * l; q.life = tf * rr(0.36, 0.52) * s; q.a = rr(0.6, 0.92); });
  k.emit(8 + 9 * lg, { ...SPRAY, ori: ORI.vel, s0: H * 0.09, s1: H * 0.26, life: tf, stretch: 0.02 }, (q) => { const a = rnd() * 6.283, l = lob(a); ring(q, c, a, R * rr(0.7, 1.15), vy * rr(0.25, 0.62), vy * rr(0.5, 1.1) * l * 1.15); q.vx += dx; q.vz += dz; q.t0 = rnd() * T * 1.1; q.asp = rr(0.4, 0.75); q.s1 *= rr(0.6, 1.3); });
  // 水沫团：白的主体
  k.emit(12 + 12 * lg, { ...SPRAY, s0: H * 0.07, s1: H * 0.3, life: tf * 1.25 }, (q) => { ring(q, c, rnd() * 6.283, R * rr(0.4, 1.1), vy * rr(0.08, 0.5), vy * rr(0.35, 1.08)); q.vx += dx; q.vz += dz; q.t0 = rnd() * T * 1.5; q.rot = rnd() * 6; q.s1 *= rr(0.7, 1.25); });
  // 成簇的碎水与单颗水珠
  k.emit(7 + 9 * lg, { ...CLUS, tex: H > 1.6 ? TEX.spray : TEX.drops, s0: H * 0.12, s1: H * 0.32, life: tf * 1.4 }, (q) => { ring(q, c, rnd() * 6.283, R * rr(0.3, 1.1), vy * rr(0.1, 0.66), vy * rr(0.55, 1.2)); q.vx += dx; q.vz += dz; q.t0 = rnd() * T * 1.3; q.drip = 0.4; q.drag = rr(0.1, 0.4); });
  const ds = 0.007 + 0.011 * Math.pow(v, 0.5);
  k.emit(18 + 18 * lg, { ...DROP, life: tf * 1.8 }, (q) => { ring(q, c, rnd() * 6.283, R * rr(0.5, 1.2), vy * Math.pow(rnd(), 1.4) * 0.85, vy * rr(0.55, 1.35)); q.vx += dx; q.vz += dz; q.t0 = rnd() * T; q.s0 = q.s1 = ds * (0.5 + 1.6 * Math.pow(rnd(), 3)); q.drip = 0.8; });
  // 薄雾：小水花几乎没有，大家伙的雾要挂很久
  if (v > 0.7) k.emit(3 + 4 * lg, { ...MIST, life: tf * 1.7 + 0.5, floor: y, a: 0.1 + 0.18 * big }, (q) => { const a = rnd() * 6.283; ring(q, c, a, R * rr(0.2, 1.3), vy * rr(0.06, 0.3), vy * rr(0.15, 0.62)); q.y += H * 0.1; q.vx += w[0] * 0.55; q.vz += w[1] * 0.55; q.t0 = T * 0.6 + rnd() * T * 2; q.s0 = H * rr(0.2, 0.32); q.s1 = H * rr(0.6, 1.05); q.rot = rnd() * 6; q.spin = rs() * 0.25; q.g = 0.5; });
  // 水面：白沫摊开、涟漪推远
  if (!o.quiet) {
    const fl = 1.6 + 1.5 * Math.pow(v, 0.45); k.decal({ x: c.x, y, z: c.z, tex: TEX.foam, map: 4, rep: Math.min(3.2, 0.7 + H * 0.8), r0: R * 0.8, r1: R * 2.6 + H * 0.8, w0: R * 0.5, w1: R * 2, life: fl, a: 0.85, ero: 0.95, fin: 0.06, fout: 0.1, c: WHITE, rot: rnd() });
    for (let i = 0; i < (v > 0.4 ? 3 : 2); i++) k.decal({ x: c.x, y, z: c.z, map: 3, t0: i * tf * 0.28, r0: R, r1: R * 2 + H * (3.2 - i * 0.5), ease: 0.7, w0: R * 0.35 + 0.02, w1: R * 0.6 + 0.05, life: tf * 1.3 + 0.5, a: 0.24 - i * 0.06, rot: rnd(), rep: 1 + Math.floor(rnd() * 3), fin: 0.05, fout: 0.05 });
    const s = k.sea; s.disturb?.(c.x, c.z, R * 1.6, Math.min(3, H * 0.6)); s.foam?.(c.x, c.z, R * 1.8 + H * 0.3, Math.min(1, 0.35 + v * 0.1)); k.later(tj + tf * 0.8, () => { s.disturb?.(c.x, c.z, R * 1.2, Math.min(2.5, H * 0.45)); s.foam?.(c.x, c.z, R * 1.5 + H * 0.4, Math.min(1, 0.25 + v * 0.08)); });
  }
  // 回落的水瀑：高处的碎水成片砸下来，第二圈白
  if (v > 3) { k.later(tf * 0.85, () => { k.emit(10 + 14 * big, { ...CLUS, tex: TEX.spray, s0: H * 0.12, s1: H * 0.24, life: tf }, (q) => { ring(q, c, rnd() * 6.283, R * rr(1, 2.6), vy * 0.12, vy * rr(0.18, 0.45)); q.t0 = rnd() * tf * 0.4; q.rot = rnd() * 6; }); k.emit(5 + 6 * big, { ...MIST, floor: y, life: tf * 1.4, a: 0.22 }, (q) => { ring(q, c, rnd() * 6.283, R * rr(1, 2.4), vy * 0.2, vy * 0.1); q.y += H * 0.1; q.s0 = H * 0.2; q.s1 = H * 0.62; q.rot = rnd() * 6; q.t0 = rnd() * 0.4; }); }); }
  k.under = u;
}
/** 船首破浪：dir 为船行方向，v 0..1.5 强度。每帧调用由 loop 控量 */
export function bow(k: Kit, x: number, y: number, z: number, dx: number, dz: number, v: number, n: number) {
  const u = k.under; k.under = false; const sp = 1.6 + 2.8 * v;
  k.emit(n, {}, (q) => {
    const side = rnd() < 0.5 ? -1 : 1, px = -dz * side, pz = dx * side, f = rr(0.05, 0.5), o = rnd(), kind = rnd();
    q.x = x + px * 0.25 * f - dx * o * 0.8; q.y = y + 0.05; q.z = z + pz * 0.25 * f - dz * o * 0.8; const out = sp * rr(0.35, 0.85), up = sp * rr(0.35, 1) * (1 - o * 0.4); q.vx = px * out + dx * sp * 0.35; q.vz = pz * out + dz * sp * 0.35; q.vy = up;
    if (kind < 0.42) { Object.assign(q, FING, { s0: 0.1 + 0.12 * v, s1: 0.28 + 0.4 * v, life: 0.35 + 0.35 * v, asp: rr(0.45, 0.8) }); } else if (kind < 0.8) Object.assign(q, CLUS, { s0: 0.12 + 0.1 * v, s1: 0.3 + 0.34 * v, life: 1, rot: rnd() * 6, drip: 0.3 }); else Object.assign(q, MIST, { s0: 0.2, s1: 0.6 + 0.8 * v, life: 0.9, a: 0.12 + 0.1 * v, floor: y, rot: rnd() * 6, g: 1 });
  }, true); k.under = u;
}
/** 滴水、跃起时身上拖着的水帘。L 为体长 */
export function drape(k: Kit, x: number, y: number, z: number, L: number, vel: [number, number, number], n: number) {
  const u = k.under; k.under = false;
  k.emit(n, {}, (q) => { const a = rnd() * 6.283, kind = rnd(), s = Math.sqrt(L); q.x = x + rs() * L * 0.32; q.y = y - L * 0.06 * rnd(); q.z = z + rs() * L * 0.32; q.vx = vel[0] * 0.45 + Math.cos(a) * 0.35 * s; q.vy = vel[1] * 0.45 + rr(-0.6, 0.3) * s; q.vz = vel[2] * 0.45 + Math.sin(a) * 0.35 * s;
    if (kind < 0.14) Object.assign(q, FING, { s0: L * 0.06, s1: L * 0.15, life: 0.35 + 0.14 * s, asp: rr(0.6, 1), stretch: 0.02, a: 0.7 }); else if (kind < 0.42) Object.assign(q, SPRAY, { ori: ORI.vel, s0: L * 0.05, s1: L * 0.15, life: 0.6 + 0.25 * s, asp: rr(0.45, 0.8), stretch: 0.04, a: 0.75 }); else if (kind < 0.78) Object.assign(q, CLUS, { s0: L * 0.07, s1: L * 0.16, life: 1.6, drip: 0.5, rot: rnd() * 6 }); else Object.assign(q, DROP, { s0: 0.012 + 0.014 * s, s1: 0.012 + 0.014 * s, life: 3, drip: 0.8 }); }, true); k.under = u;
}
export function drip(k: Kit, x: number, y: number, z: number, n: number, r = 0.1) { const u = k.under; k.under = false; k.emit(n, { ...DROP, life: 3, drip: 1 }, (q) => { q.x = x + rs() * r; q.y = y; q.z = z + rs() * r; q.vx = rs() * 0.15; q.vz = rs() * 0.15; q.s0 = q.s1 = rr(0.012, 0.03); }, true); k.under = u; }
export function bubbles(k: Kit, c: C, n: number, r: number, size = 1) {
  const u = k.under; k.under = true; k.emit(n, { tex: TEX.bubble, ori: ORI.bill, c0: [0.75, 0.95, 1], a: 0.85, glow: 0.35, occl: 0.35, sea: -1, fin: 0.05, fout: 0.95, turb: 0.16 * size, tf: 1.4, drag: 2 }, (q) => { const d = sph(), f = Math.cbrt(rnd()) * r; q.x = c.x + d[0] * f; q.y = Math.min(c.y + d[1] * f, c.sea - 0.05); q.z = c.z + d[2] * f; q.vx = d[0] * r * 0.8; q.vz = d[2] * r * 0.8; q.s0 = size * rr(0.02, 0.09) * (0.4 + rnd()); q.s1 = q.s0 * 1.5; q.g = -2 * rr(1.1, 2.6) * (0.5 + size * 0.5); q.vy = d[1] * r * 0.6; q.life = rr(1.2, 3.2); q.t0 = rnd() * 0.25; }); k.under = u;
}
/** 鲸喷：两股合一的高柱，顶端散成伞，随风拖走 */
export function spout(k: Kit, c: C, v: number) {
  const u = k.under; k.under = false; const w = wind(), H = 2.6 + 3.2 * v, vy = Math.sqrt(2 * G * H) * 1.9, y = c.sea;
  k.sheet({ x: c.x, y, z: c.z, r: 0.12 * v + 0.1, vr: vy * 0.03, vy: vy * 0.62, T: 0.45, white: 0.9, jag: 0.5, drag: 0.8, drift: [w[0] * 0.2, w[1] * 0.2], rep: 2 });
  k.emit(22, { ...FING, drag: 1.5, s0: 0.18 * v + 0.1, s1: 0.7 * v + 0.3, life: 1.1 }, (q) => { const a = rnd() * 6.283; ring(q, c, a, 0.12 * v, vy * 0.07, vy * rr(0.75, 1.1)); q.t0 = rnd() * 0.5; q.vx += w[0] * 0.15; q.vz += w[1] * 0.15; q.asp = 0.5; });
  k.emit(34, { ...MIST, drag: 1.7, life: 2.6, a: 0.34 }, (q) => { const a = rnd() * 6.283; ring(q, c, a, 0.15 * v, vy * 0.09 * rnd(), vy * rr(0.5, 1.15)); q.t0 = rnd() * 0.6; q.vx += w[0] * 0.75; q.vz += w[1] * 0.75; q.s0 = 0.2 + 0.16 * v; q.s1 = (0.7 + 0.75 * v) * rr(0.7, 1.2); q.g = 2.2; q.rot = rnd() * 6; q.spin = rs() * 0.4; });
  k.emit(24, { ...DROP, drag: 0.8, life: 4 }, (q) => { ring(q, c, rnd() * 6.283, 0.1, vy * rr(0.03, 0.16), vy * rr(0.5, 1)); q.t0 = rnd() * 0.5; q.s0 = q.s1 = rr(0.02, 0.05) * (1 + v * 0.3); q.drip = 0.4; });
  k.under = u;
}
/** 浪尖飞沫：风把浪峰撕下来，横着走。雷泽由 loop('crest') 在镜头周围撒 */
export function crest(k: Kit, x: number, y: number, z: number, v: number) {
  const u = k.under; k.under = false; const w = wind(), l = Math.hypot(w[0], w[1]) || 1, dx = w[0] / l, dz = w[1] / l, sp = 4 + l * 0.55;
  k.emit(3 + 3 * v, { ...MIST, tex: TEX.spray, ori: ORI.vel, drag: 0.7, g: 2.2, stretch: 0.12, life: 1.1, a: 0.4, ero: 0.7 }, (q) => { const o = rs() * 1.6 * v; q.x = x - dz * o; q.y = y + 0.1; q.z = z + dx * o; q.vx = dx * sp * rr(0.7, 1.2); q.vz = dz * sp * rr(0.7, 1.2); q.vy = rr(0.4, 1.6); q.s0 = 0.4; q.s1 = rr(1, 2) * v; q.t0 = rnd() * 0.25; }, true);
  k.emit(5 + 5 * v, { ...CLUS, drag: 0.5, life: 1.6 }, (q) => { const o = rs() * 1.6 * v; q.x = x - dz * o; q.y = y + 0.05; q.z = z + dx * o; q.vx = dx * sp * rr(0.6, 1.1); q.vz = dz * sp * rr(0.6, 1.1); q.vy = rr(0.5, 2.4); q.s0 = 0.16; q.s1 = rr(0.4, 0.8) * v; q.rot = rnd() * 6; q.t0 = rnd() * 0.2; });
  k.under = u;
}
/** 潜水、入水瞬间的水下气泡团 + 水面一圈 */
export function dive(k: Kit, c: C, v: number) { bubbles(k, { ...c, y: Math.min(c.y, c.sea - 0.2) }, 26, 0.3 + v * 0.25, 0.8 + v * 0.3); }
void arcPts; void U;
