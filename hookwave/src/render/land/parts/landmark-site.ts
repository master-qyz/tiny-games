// 地标的公共件：岩体、树冠、立石、池、光柱登记。局部坐标：原点在台地中心地面，+z 朝最近的海。
import type { IslandCtx } from '../api';
import type { RegionId } from '../../../core/types';
import type { Puff } from './fx';
import { mix3, noise3, type C3, type V3 } from './geo';
import { M, type Kit } from './kit-house';
import { TAU } from './kit-props';

export interface Beam { p: V3; len: number; r0: number; r1: number; color: C3; speed?: number; down?: boolean; amt?: number }
export interface Site {
  K: Kit; c: IslandCtx; /** 局部坐标地面高（相对台地） */ H(x: number, z: number): number; /** 台地海拔 */ y0: number; /** 沿 +z 到海的距离 */ shore: number; rg: RegionId; lv: number;
  puffs: Puff[]; beams: Beam[]; /** 高出台地的半径：细件在多远之外才藏 */ reach?: number; cell?: number; dist?: number;
}
export type Draw = (s: Site) => void;
/** 沿折线扫出的岩柱：半径逐段给，表面有层理与缺口 */
export function crag(K: Kit, p: V3[], r: number[], o: { seg?: number; sub?: number; rough?: number; seed?: number; c?: C3; l?: number; z?: number; flat?: number; /** 沿长度 0..1 的涂装：返回颜色就刷上，不返回就露石头 */ paint?: (v: number) => C3 | undefined } = {}) {
  const { g } = K, n = o.seg ?? 14, m = o.sub ?? 4, N = (p.length - 1) * m, sd = o.seed ?? 3, ro = o.rough ?? 0.22, ix = (q: number) => Math.min(p.length - 2, Math.floor(q)), pt = (q: number): V3 => { const i = ix(q), t = q - i, x = p[i]!, y = p[i + 1]!; return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]; }, rad = (q: number) => { const i = ix(q); return r[i]! + (r[i + 1]! - r[i]!) * (q - i); };
  // 中心线先平滑，免得折角露棱
  const P = (q: number): V3 => { const k = 0.5, a = pt(Math.max(0, q - k)), b = pt(q), c = pt(Math.min(p.length - 1, q + k)); return [(a[0] + b[0] * 2 + c[0]) / 4, (a[1] + b[1] * 2 + c[1]) / 4, (a[2] + b[2] * 2 + c[2]) / 4]; };
  g.pen(o.c ?? [0.5, 0.45, 0.4], o.l ?? M.ROCK, { z: o.z ?? 0.5, jit: 0.02 }); const F = (u: number, v: number): V3 => { const q = v * (p.length - 1), c = P(q), a0 = P(Math.max(0, q - 0.05)), a1 = P(Math.min(p.length - 1, q + 0.05)), d = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], L = Math.hypot(...d) || 1, D = d.map((e) => e / L), S = Math.abs(D[2]!) > 0.95 ? [1, 0, 0] : [0, 0, 1], X = [D[1]! * S[2]! - D[2]! * S[1]!, D[2]! * S[0]! - D[0]! * S[2]!, D[0]! * S[1]! - D[1]! * S[0]!], xl = Math.hypot(...X), U = X.map((e) => e / xl), W = [U[1]! * D[2]! - U[2]! * D[1]!, U[2]! * D[0]! - U[0]! * D[2]!, U[0]! * D[1]! - U[1]! * D[0]!], a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), R0 = rad(q), nx = ca * 1.7, nz = sa * 1.7, st = (c[1] / 2.6) % 1, k = 1 + (noise3(nx + sd, c[1] * 0.16 + v * 3, nz) - 0.5) * 2 * ro + (noise3(nx * 2.6, c[1] * 0.42 + sd, nz * 2.6) - 0.5) * ro - (Math.abs(st) > 0.72 ? (Math.abs(st) - 0.72) * 0.3 : 0); return [0, 1, 2].map((i) => c[i]! + (U[i]! * ca + W[i]! * sa * (o.flat ?? 1)) * R0 * k) as unknown as V3; };
  const base = g.c; g.grid(n, N, F, { su: r[0]! * 6, sv: p.length * 6, flip: true, m: o.paint ? (_u, v) => { g.c = o.paint!(v) ?? base; } : undefined }); g.c = base; for (const e of [0, 1]) if (r[e ? r.length - 1 : 0]! > 0.4 && e) { const c = P(p.length - 1), ps = Array.from({ length: n }, (_, i) => F(i / n, 1)).reverse(); for (let i = 0; i < n; i++) g.poly([ps[i]!, ps[(i + 1) % n]!, [c[0], c[1] + r[r.length - 1]! * 0.12, c[2]]]); }
}
/** 一团树冠：里头是暗的实心球，外头插大叶片 */
export function canopy(K: Kit, x: number, y: number, z: number, r: number, n: number, cs: C3[], o: { s?: number; ry?: number; glow?: number; band?: number } = {}) {
  const { g, k, R } = K, ry = o.ry ?? 0.62; g.pen(mix3(cs[0]!, [0.02, 0.05, 0.03], 0.55), M.CLOTH, { jit: 0.05 }); g.push(); g.move(x, y, z); g.grid(9, 6, (u, v) => { const a = u * TAU, e = (v - 0.5) * Math.PI, q = r * 0.84 * (0.86 + 0.28 * noise3(u * 5 + x, v * 5, z)); return [Math.sin(a) * Math.cos(e) * q, Math.sin(e) * q * ry, Math.cos(a) * Math.cos(e) * q]; }, { su: 4, sv: 3 }); g.pop();
  const m = K.low ? Math.round(n * 0.5) : n; for (let i = 0; i < m; i++) { const f = (i + 0.5) / m, e = Math.asin(1 - 1.72 * f), a = i * 2.39996 + x, q = r * R.range(0.82, 1.04), nx = Math.sin(a) * Math.cos(e), ny = Math.sin(e), nz = Math.cos(a) * Math.cos(e), s = (o.s ?? 1.5) * R.range(0.75, 1.25), c = cs[Math.floor(R.next() * cs.length)]!, sh = 0.8 + 0.35 * (ny * 0.5 + 0.5); k.pen([c[0] * sh, c[1] * sh, c[2] * sh], M.LEAF, { z: 0.4, jit: 0.12, glow: o.glow ?? 0 }); k.push(); k.move(x + nx * q, y + ny * q * ry, z + nz * q); k.rotY(a); k.rotX(0.9 - e * 0.75 + R.range(-0.35, 0.35)); k.rotZ(R.range(-0.8, 0.8)); k.poly([[-s * 0.5, -s * 0.1, 0], [s * 0.5, -s * 0.1, 0], [s * 0.5, s, 0], [-s * 0.5, s, 0]], { uv: [0, 0, 0, 1, 1, 1, 1, 0] }); k.pop(); }
}
/** 巨石板：平顶微斜，立在地里 */
export function slab(K: Kit, w: number, h: number, d: number, o: { c?: C3; l?: number; z?: number; seed?: number } = {}) { const { g } = K, sd = o.seed ?? 1; g.pen(o.c ?? [0.45, 0.42, 0.4], o.l ?? M.ROCK, { z: o.z ?? 0.3, jit: 0.02 }); const F = (u: number, v: number): V3 => { const a = u * TAU, c = Math.cos(a), s = Math.sin(a), q = Math.max(Math.abs(c), Math.abs(s)) ** 0.72, t = 1 - 0.16 * v, n = 1 + (noise3(c * 2 + sd, v * 4, s * 2) - 0.5) * 0.16; return [(c / q) * w * 0.5 * t * n, -2 + (h + 2) * v * (1 + (noise3(c + sd, 3, s) - 0.5) * 0.08 * v), (s / q) * d * 0.5 * t * n]; }; g.grid(16, 9, F, { su: (w + d) * 2, sv: h, flip: true }); const ps = Array.from({ length: 16 }, (_, i) => F(i / 16, 1)).reverse(); for (let i = 0; i < 16; i++) g.poly([ps[i]!, ps[(i + 1) % 16]!, [0, h + 0.2, 0]]); }
