// 特效的共同语言：音乐可视化 + 水 + 撞色贴纸。每个动作都由三样东西拼出来：一块干脆的图形（贴纸、网点、音波环、均衡器柱）、
// 一件真东西（水、冰、碎片、彩纸）、一点光。十二元的颜色也只在这里定。
import * as THREE from 'three';
import { U } from '../shared';
import { ORI, type Q } from './parts';
import { TEX } from './atlas';
import type { C, Kit } from './kit';
import { line, rnd, rr, rs, sph } from './kit';
import { hex, mul, type C3 } from './core';
import type { D } from './decals';

/** 压在亮部后面的影子：深紫，不是黑 */
export const INK: C3 = [0.045, 0.02, 0.13];
const H = (s: string, k = 1): C3 => mul(hex(s), k);
/** 场上通用的撞色：彩纸、音符、柱子都从这里挑 */
export const POPS: C3[] = [H('#FF2E93'), H('#FFD21F'), H('#19E3FF'), H('#7A4DFF'), H('#FF6A2B'), H('#7BFF5A')];
export const HOT = POPS[0]!, SUN = POPS[1]!, AQUA = POPS[2]!, VIO = POPS[3]!, CORAL = H('#FF4B3E'), LIME = H('#C6FF3D'), PAPER: C3 = [0.98, 0.98, 1];
/** a 主色、b 亮芯、d 撞色（尾迹、网点、第二圈） */
export const PAL: Record<string, { a: C3; b: C3; d: C3 }> = {
  thunder: { a: H('#F6FF3D', 1.25), b: [2.6, 2.6, 1.7], d: H('#7A3BFF', 1.3) },
  ice: { a: H('#4FD8FF', 1.1), b: [1.4, 1.7, 1.8], d: H('#3A6BFF') },
  water: { a: H('#00E0D0'), b: [1.0, 1.25, 1.25], d: H('#0086E0') },
  fire: { a: H('#FF5A1F', 1.5), b: H('#FFD23D', 2.2), d: H('#FF2E7E', 1.2) },
  wind: { a: H('#A8FF5C', 1.05), b: [1.3, 1.45, 1.25], d: H('#00C9A7') },
  blood: { a: H('#19E3FF', 1.1), b: H('#FFE14D', 1.3), d: H('#FFB02E') },
  ink: { a: H('#FF2BD6', 1.1), b: H('#C6FF3D', 1.1), d: H('#19E3FF') },
  gold: { a: H('#FFB21F', 1.2), b: H('#FFF1A8', 1.8), d: H('#FF5FA2') },
  spirit: { a: H('#8E5BFF', 1.25), b: H('#FF9BE8', 1.5), d: H('#3DE0FF') },
  sound: { a: H('#FF2E93', 1.2), b: H('#FFE14D', 1.6), d: H('#3D5BFF', 1.2) },
  iron: { a: H('#FF4B3E', 1.15), b: H('#FFE3C2', 1.8), d: H('#3B3F6B') },
  wood: { a: H('#2EE08A'), b: H('#FFF3B0', 1.3), d: H('#FF8A3D') },
};
export const pal = (c: C, e: string) => { const p = PAL[e]!; if (!c.col) return p; const m = Math.max(...p.a), t = mul(c.col, m); return { a: t, b: [t[0] * 1.2 + m * 0.5, t[1] * 1.2 + m * 0.5, t[2] * 1.2 + m * 0.5] as C3, d: mul(t, 0.25) }; };
export const toCam = (x: number, y: number, z: number): C3 => { const e = U.uCam.value, d = [e.x - x, e.y - y, e.z - z], l = Math.hypot(d[0]!, d[1]!, d[2]!) || 1; return [d[0]! / l, d[1]! / l, d[2]! / l]; };
export const P0 = (c: C): C3 => [c.x, c.y, c.z];
/** 终点：没给 to 就沿 dir 或水平右方伸出去 */
export const P1 = (c: C): C3 => c.hasTo ? [c.to.x, c.to.y, c.to.z] : c.dir.lengthSq() > 0.1 ? [c.x + c.dir.x * c.S * 3, c.y + c.dir.y * c.S * 3, c.z + c.dir.z * c.S * 3] : [c.x + c.S * 3, c.y, c.z];
export const mid = (a: C3, b: C3, k: number): C3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const dist = (a: C3, b: C3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
/** 贴水面的高度：水上贴海面，水下就用自身深度 */
export const ground = (k: Kit, c: C, x = c.x, z = c.z) => (c.under ? c.y : k.h0(x, z));
/** 往镜头方向挪 d 米（负数为往后退）：图形叠放的前后次序都靠它 */
export const push = (x: number, y: number, z: number, d: number): { x: number; y: number; z: number } => { const v = toCam(x, y, z); return { x: x + v[0] * d, y: y + v[1] * d, z: z + v[2] * d }; };
/** 镜头平面里的右与上 */
export const basis = (x: number, y: number, z: number): [C3, C3] => { const d = toCam(x, y, z), l = Math.hypot(d[0], d[2]) || 1, r: C3 = [d[2] / l, 0, -d[0] / l]; return [r, [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]]]; };
export const inPlane = (c: { x: number; y: number; z: number }, r: C3, u: C3, x: number, y: number): C3 => [c.x + r[0] * x + u[0] * y, c.y + r[1] * x + u[1] * y, c.z + r[2] * x + u[2] * y];
/** 一枚贴纸：弹出来、停住、利落收掉。不透明，正午夜里都读得清 */
export function pop(k: Kit, tex: number, x: number, y: number, z: number, s: number, col: C3, o: Partial<Q> = {}) { k.emit(1, { ...push(x, y, z, s * 0.3), tex, s0: s * 0.25, s1: s, ease: -0.22, life: 0.8, glow: 1, occl: 1, c0: col, fin: 0.02, fout: 0.86, rot: rs() * 0.25, ...o }, undefined, true); }
/** 网点底：漫画式的色块，垫在主体后面 */
export function dots(k: Kit, x: number, y: number, z: number, s: number, col: C3, o: Partial<Q> = {}) { k.emit(1, { ...push(x, y, z, -s * 0.35), tex: TEX.half, s0: s * 0.45, s1: s, ease: 0.25, life: 0.55, glow: 1, occl: 1, a: 0.92, c0: col, fin: 0.02, fout: 0.25, ero: 1, rot: rnd() * 6, spin: 0.35, ...o }, undefined, true); }
/** 甩出去的小图形：音符、星、闪电……抛物线、转着圈 */
export function fling(k: Kit, x: number, y: number, z: number, S: number, n: number, sp: number, tex: readonly number[], cols: readonly C3[], o: Partial<Q> = {}) {
  k.emit(n, { x, y, z, glow: 1, occl: 1, g: k.under ? 0.4 : 5.5, drag: k.under ? 2.6 : 0.9, life: 1.05, fin: 0.02, fout: 0.8, ease: -0.2, sea: k.under ? 0 : 1, ...o }, (q, u, i) => { const d = sph(0.45), v = sp * rr(0.55, 1); q.tex = tex[i % tex.length]!; q.c0 = cols[(i * 7 + Math.floor(u * 3)) % cols.length]!; q.vx = d[0] * v; q.vy = d[1] * v; q.vz = d[2] * v; q.s0 = 0; q.s1 = S * rr(0.09, 0.17); q.rot = rs() * 0.6; q.spin = rs() * 3; q.t0 += rnd() * 0.05; q.life *= rr(0.7, 1.15); });
}
/** 压在亮部后面的一团：深紫软影 + 网点 */
export function inkBack(k: Kit, c: C, s: number, a = 0.6, life = 0.9, _tex: number = TEX.half, col: C3 = INK) { k.emit(1, { ...push(c.x, c.y, c.z, -s * 0.4), tex: TEX.soft, s0: s * 0.8, s1: s * 1.35, ease: 0.35, life: life * 0.8, a: a * 0.6, glow: 1, c0: col, fin: 0.04, fout: 0.2 }, undefined, true); }
/** 一瞬的光：不用大片白，只有细芒与软晕 */
export function glint(k: Kit, x: number, y: number, z: number, s: number, c: C3, t0 = 0, life = 0.18, tex: number = TEX.glint) { c = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8]; k.emit(1, { ...push(x, y, z, s * 0.2), tex, s0: s, s1: s * 0.35, t0, life, glow: 1, occl: 0, c0: c, a: 1, fin: 0, fout: 0.1, rot: rnd() * 0.8, spin: 1.2 }, undefined, true); }
export function haze(k: Kit, x: number, y: number, z: number, s: number, c: C3, a = 0.4, life = 0.4, t0 = 0) { k.emit(1, { x, y, z, floor: k.under ? -999 : k.h0(x, z) - 0.05, tex: TEX.soft, s0: s * 0.7, s1: s, t0, life, glow: 1, occl: 0, c0: c, a, fin: 0.05, fout: 0.05 }, undefined, true); }
/** 面向镜头的圆环 */
export function halo(k: Kit, x: number, y: number, z: number, o: Partial<D>) { return k.decal({ x, y, z, sea: false, n: toCam(x, y, z), map: 2, tex: TEX.streak, glow: 1, occl: 0, life: 0.5, ...o }); }
/** 音波环：粗、干脆、断成一截一截。seg 为段数 */
export function sonic(k: Kit, x: number, y: number, z: number, r0: number, r1: number, col: C3, o: Partial<D> = {}, seg = 24) { return halo(k, x, y, z, { map: 6, rep: seg, r0, r1, ease: 0.35, w0: r1 * 0.16, w1: r1 * 0.05, c: col, core: [1.05, 1.05, 1.05], occl: 1, a: 0.95, life: 0.55, fin: 0, fout: 0.45, spin: 0.6, ...o }); }
/** 贴在水面上的音波环 */
export const seaSonic = (k: Kit, c: C, r0: number, r1: number, col: C3, o: Partial<D> = {}, seg = 32) => k.decal({ x: c.x, y: ground(k, c), z: c.z, sea: !c.under, map: 6, rep: seg, r0, r1, ease: 0.4, w0: r1 * 0.14, w1: r1 * 0.05, c: col, core: [1.05, 1.05, 1.05], glow: 1, occl: 1, a: 0.95, life: 0.8, fin: 0, fout: 0.45, spin: 0.4, ...o });
/** 水面上一圈会跳的条子 */
export const seaEq = (k: Kit, c: C, r: number, col: C3, tip: C3, o: Partial<D> = {}, n = 40) => k.decal({ x: c.x, y: ground(k, c), z: c.z, sea: !c.under, map: 5, rep: n, r0: r * 0.55, r1: r, ease: 0.3, w0: r * 0.25, w1: r * 0.5, c: col, core: tip, glow: 1, occl: 1, a: 0.95, life: 1.2, fin: 0.05, fout: 0.65, spin: 0.25, ...o });
/** 一圈均衡器柱从水里顶出来 */
export function columns(k: Kit, c: C, r: number, n: number, h: number, w: number, lo: C3, hi: C3, o: { t0?: number; life?: number; stagger?: number; band?: number; arc?: number; a0?: number; rate?: number } = {}) {
  n = Math.max(6, Math.round(n * Math.min(1, k.mulN + 0.25))); const arc = o.arc ?? 6.2832, a0 = o.a0 ?? 0, V = toCam(c.x, c.y, c.z), vl = Math.hypot(V[0], V[2]) || 1; // 挡在镜头这一侧的柱子压矮，别遮住圈里的戏
  for (let i = 0; i < n; i++) { const a = a0 + (i / n) * arc, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; const E = U.uCam.value, nd = Math.max(0.12, Math.min(1, (Math.hypot(x - E.x, z - E.z) - 1.5) / (h * 2.2 + 1))); /* 贴着镜头的柱子会糊满画面 */ k.col({ x, y: c.under ? c.y : c.sea, z, sea: !c.under, w: w * 0.62 * nd, h: nd * h * (0.75 + 0.25 * Math.sin(i * 2.4)) * (1 - 0.72 * Math.max(0, Math.min(1, ((Math.cos(a) * V[0] + Math.sin(a) * V[2]) / vl) * 1.6 + 0.1))), lo, hi, yaw: -a, band: i % 4, rate: o.rate ?? 7, t0: (o.t0 ?? 0) + (o.stagger ?? 0) * (i % 2 ? i : n - i) / n, life: o.life ?? 1.1 }); }
}
/** 黑胶：立在镜头前或平躺在水上转 */
export const vinyl = (k: Kit, x: number, y: number, z: number, s: number, label: C3, o: Partial<Q> = {}) => k.emit(1, { ...push(x, y, z, -s * 0.15), tex: TEX.vinyl, s0: s * 0.3, s1: s, ease: -0.2, life: 0.9, glow: 1, occl: 1, c0: label, fin: 0.02, fout: 0.82, spin: 7, rot: rnd() * 6, ...o }, undefined, true);
/** 一把彩纸从中心炸开 */
export const confettiAt = (k: Kit, x: number, y: number, z: number, S: number, n: number, sp: number, cols: readonly C3[] = POPS, up = 0.6) => k.confetti(n, cols, { x, y, z, len: S * 0.12, wid: S * 0.06, g: k.under ? 0.3 : 3.4, seaDie: true }, (h) => { const d = sph(up), v = sp * rr(0.5, 1); h.x += d[0] * S * 0.15; h.y += d[1] * S * 0.15; h.z += d[2] * S * 0.15; h.vx = d[0] * v; h.vy = d[1] * v; h.vz = d[2] * v; h.glow = 0.12; h.len *= rr(0.7, 1.2); });
export const motes = (k: Kit, c: C, n: number, base: Partial<Q>, sp: number) => k.emit(n, { x: c.x, y: c.y, z: c.z, tex: TEX.soft, glow: 1, occl: 0, fin: 0.02, fout: 0.3, drag: 2.5, turb: c.S * 0.15, tf: 1.2, ...base }, (q) => { const d = sph(); const v = sp * rr(0.25, 1); q.vx = d[0] * v; q.vy = d[1] * v; q.vz = d[2] * v; q.t0 += rnd() * 0.06; });
/** 十二元的印记：网点铺开、贴纸弹出、一圈音波环锁住。水面附近的整体抬高，免得下半截没入水里 */
export function mark(k: Kit, c: C, glyph: number, e: string) {
  const p = pal(c, e), s = c.S * 0.62, y = c.under ? c.y : Math.max(c.y, c.sea + s * 1.45), cap = (q: C3): C3 => { const m = Math.max(1, q[0], q[1], q[2]); return [q[0] / m, q[1] / m, q[2] / m]; }; c.y = y;
  dots(k, c.x, y, c.z, s * 2, cap(p.d), { life: 1.7, fout: 0.6, a: 0.85 }); pop(k, glyph, c.x, y, c.z, s * 1.12, cap(p.a), { life: 1.75, ease: -0.12, fout: 0.92, rot: rs() * 0.12 });
  sonic(k, c.x, y, c.z, s * 2.3, s * 1.42, cap(p.d), { ease: 0.2, life: 1.7, w0: s * 0.4, w1: s * 0.13, fout: 0.85, spin: 0.7 }, 16); fling(k, c.x, y, c.z, c.S * 0.9, 5, c.S * 2.4, [TEX.star, TEX.note], [cap(p.b), cap(p.a)], { t0: 0.06, life: 0.8 });
}
/** 连锁的节点：a 到 b 之间左右跳跃的 n 个点 */
export function nodes(c: C, n: number, amp = 0.28): C3[] { const a = P0(c), b = P1(c), L = dist(a, b), o: C3[] = []; for (let i = 0; i < n; i++) { const m = mid(a, b, i / (n - 1)), e = i === 0 || i === n - 1 ? 0 : (i % 2 ? 1 : -1) * L * amp * rr(0.5, 1); o.push([m[0] - ((b[2] - a[2]) / L) * e * 0.7, m[1] + e * 0.35 * (i % 2 ? 1 : 0.4), m[2] + ((b[0] - a[0]) / L) * e * 0.7]); } return o; }
/** 两点间的拱线 */
export const hop = (a: C3, b: C3, h: number, n = 9) => line(a, b, n, (t) => [0, 4 * h * t * (1 - t), 0]);
/** 颜色封顶到 1：贴纸与彩纸不该过曝 */
export const flat = (q: C3): C3 => { const m = Math.max(1, q[0], q[1], q[2]); return [q[0] / m, q[1] / m, q[2] / m]; };
export { ORI, TEX, rr, rs, rnd, sph };
export type { THREE };
