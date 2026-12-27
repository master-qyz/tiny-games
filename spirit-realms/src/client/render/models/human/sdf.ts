/** 隐式曲面小工具：平滑并集 + 两种取面（沿骨线射线包裹 / 均匀格点取面）。法线取梯度，顺手烘焙环境遮蔽(userData.ao) */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { TAU } from '../../../../shared/math';
import type { Geo, V3 } from '../gear/mesh';

export type Sd = (x: number, y: number, z: number) => number;
export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
/** 平滑阶跃；a>b 时反向 */
export const st = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const gs = (x: number, s: number) => Math.exp(-(x * x) / (s * s));
export const ell = (cx: number, cy: number, cz: number, a: number, b: number, c: number): Sd => (x, y, z) => { const X = x - cx, Y = y - cy, Z = z - cz, p = Math.hypot(X / a, Y / b, Z / c), q = Math.hypot(X / (a * a), Y / (b * b), Z / (c * c)); return q < 1e-6 ? -Math.min(a, b, c) : p * (p - 1) / q; };
/** 圆台肢段 */
export const limb = (A: V3, B: V3, ra: number, rb = ra): Sd => { const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = dx * dx + dy * dy + dz * dz; return (x, y, z) => { const t = Math.min(1, Math.max(0, ((x - A[0]) * dx + (y - A[1]) * dy + (z - A[2]) * dz) / L)); return Math.hypot(x - A[0] - dx * t, y - A[1] - dy * t, z - A[2] - dz * t) - ra - (rb - ra) * t; }; };
/** 过点光滑曲线（非均匀 Catmull-Rom），两端夹住 */
export const curve = (P: [number, number][]) => { const n = P.length, m = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); }); return (x: number) => { if (x <= P[0][0]) return P[0][1]; if (x >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (x > P[i + 1][0]) i++; const [x0, y0] = P[i], [x1, y1] = P[i + 1], h = x1 - x0, t = (x - x0) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * m[i + 1]; }; };
/** 光滑曲线的查表版：密集取样的场函数用 */
export const lut = (P: [number, number][], n = 320) => { const c = curve(P), a = P[0][0], b = P[P.length - 1][0], T = Float64Array.from({ length: n + 2 }, (_, i) => c(a + (b - a) * Math.min(1, i / n))), k = n / (b - a); return (x: number) => { const t = (x - a) * k; if (t <= 0) return T[0]; if (t >= n) return T[n]; const i = t | 0; return T[i] + (T[i + 1] - T[i]) * (t - i); }; };
/** 形状与配色无关：几何按键缓存，换装只重新上色 */
const GC = new Map<string, unknown>();
export const memo = <T>(k: string, f: () => T): T => { let v = GC.get(k) as T | undefined; if (v === undefined) GC.set(k, (v = f())); return v; };
export const grad = (f: Sd, x: number, y: number, z: number, e = 0.0015): V3 => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
const AO: [number, number][] = [[0.012, 0.5], [0.03, 0.35], [0.06, 0.25]];
export const occ = (f: Sd, p: V3, n: V3, o = 0) => { let s = 0; for (const [d, w] of AO) s += w * Math.min(1, Math.max(0, (d - (f(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d) - o)) / d)); return Math.max(0, 1 - s); };
export const mesh = (pos: number[], nor: number[], idx: number[], ao?: number[], uv?: number[]): Geo => { const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); if (uv) g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(idx); if (ao) g.userData.ao = ao; return g; };
/** 一圈截面：中心、两根张成截面的轴；o 相对曲面外扩 */
export interface Ring { c: V3; a?: V3; b?: V3; o?: number }
/** 从中心向外射线找面，得到走线规整的管状网格。ends: 两端是否封口 */
export function wrap(f: Sd, rings: Ring[], n: number, o: { ends?: [boolean, boolean]; max?: number; arc?: [number, number]; ao?: Sd } = {}): Geo {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], ao: number[] = [], M = o.max ?? 0.35, arc = o.arc, m = arc ? n + 1 : n, F = o.ao ?? f;
  const hit = (c: V3, d: V3, off: number): V3 => { let t = 0; for (let i = 0; i < 22; i++) { const v = f(c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t) - off; if (v > -2e-5) break; t += Math.max(3e-4, -v * 0.92); if (t > M) { t = M; break; } } return [c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t]; };
  const push = (p: V3, off: number) => { const g = grad(f, p[0], p[1], p[2]); pos.push(...p); nor.push(...g); ao.push(occ(F, p, g, off)); return pos.length / 3 - 1; };
  for (const r of rings) { const A = r.a ?? [1, 0, 0], B = r.b ?? [0, 0, 1]; for (let j = 0; j < m; j++) { const t = arc ? arc[0] + (arc[1] - arc[0]) * j / n : (j / n) * TAU, s = Math.sin(t), c = Math.cos(t); push(hit(r.c, [A[0] * s + B[0] * c, A[1] * s + B[1] * c, A[2] * s + B[2] * c], r.o ?? 0), r.o ?? 0); } }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m; idx.push(a, c, b, b, c, d); }
  const E = o.ends ?? [false, false]; [0, rings.length - 1].forEach((ri, e) => { if (!E[e] || arc) return; const r = rings[ri], q = rings[e ? ri - 1 : 1], d: V3 = [r.c[0] - q.c[0], r.c[1] - q.c[1], r.c[2] - q.c[2]], l = Math.hypot(...d), k = push(hit(r.c, [d[0] / l, d[1] / l, d[2] / l], r.o ?? 0), r.o ?? 0); for (let j = 0; j < n; j++) { const a = ri * m + j, b = ri * m + (j + 1) % m; if (e) idx.push(a, k, b); else idx.push(a, b, k); } });
  return mesh(pos, nor, fixWind(pos, nor, idx), ao);
}
/** 绕向以法线为准 */
const fixWind = (P: number[], N: number[], I: number[]) => { let s = 0; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; s += (uy * vz - uz * vy) * N[a] + (uz * vx - ux * vz) * N[a + 1] + (ux * vy - uy * vx) * N[a + 2]; } if (s < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } return I; };
/** 均匀格点取面：交叉处（肩、腋）一整片连续；再松弛一遍并落回曲面，三角更匀 */
export function nets(f: Sd, lo: V3, hi: V3, c: number): Geo {
  const nx = Math.ceil((hi[0] - lo[0]) / c) + 1, ny = Math.ceil((hi[1] - lo[1]) / c) + 1, nz = Math.ceil((hi[2] - lo[2]) / c) + 1, V = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i: number, j: number, k: number) => i + nx * (j + ny * k), P: number[] = [], idx: number[] = [], Q: number[] = [];
  const far = c * 2.6;
  // 离面远的格点一步跨过，只在曲面附近取样
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = at(i, j, k), v = V[o] = f(lo[0] + i * c, lo[1] + j * c, lo[2] + k * c); let m = Math.min(nx - 1 - i, Math.floor(Math.abs(v) * 0.85 / c - 1.2)); if (m > 0) { i += m; for (let q = 1; m > 0; m--, q++) V[o + q] = v; } }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = at(i, j, k); if (V[o] > far || V[o] < -far) continue; let n = 0, x = 0, y = 0, z = 0; for (const [a, b] of ED) { const A = V[o + (a & 1) + nx * ((a >> 1 & 1) + ny * (a >> 2))], B = V[o + (b & 1) + nx * ((b >> 1 & 1) + ny * (b >> 2))]; if (A < 0 === B < 0) continue; const t = A / (A - B); n++; x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; }
    if (n) { id[o] = P.length / 3; P.push(lo[0] + (i + x / n) * c, lo[1] + (j + y / n) * c, lo[2] + (k + z / n) * c); }
  }
  const quad = (a: number, b: number, d: number, e: number, s: boolean) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (s) Q.push(a, b, d, e); else Q.push(e, d, b, a); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const V0 = V[at(i, j, k)]; if (V0 > far || V0 < -far) continue; const v = V0 < 0; if (v !== V[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], v); if (v !== V[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], v); if (v !== V[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], v); }
  const N = P.length / 3, S = new Float64Array(N * 4), e = 0.003; for (let r = 0; r < 2; r++) {
    S.fill(0); for (let q = 0; q < Q.length; q += 4) for (let i = 0; i < 4; i++) { const a = Q[q + i] * 4, b = Q[q + (i + 1) % 4] * 3; S[a] += P[b]; S[a + 1] += P[b + 1]; S[a + 2] += P[b + 2]; S[a + 3]++; }
    for (let i = 0; i < N; i++) { const s = i * 4, p = i * 3, w = S[s + 3]; if (w > 2) for (let a = 0; a < 3; a++) P[p + a] += (S[s + a] / w - P[p + a]) * 0.6; const x = P[p], y = P[p + 1], z = P[p + 2], v = f(x, y, z), a = f(x + e, y, z) - v, b = f(x, y + e, z) - v, d = f(x, y, z + e) - v, q = v / (Math.hypot(a, b, d) || 1); P[p] -= a * q; P[p + 1] -= b * q; P[p + 2] -= d * q; }
  }
  const D = (a: number, b: number) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2, nor: number[] = [], ao: number[] = []; for (let q = 0; q < Q.length; q += 4) { const a = Q[q], b = Q[q + 1], d = Q[q + 2], g = Q[q + 3]; if (D(a, d) < D(b, g)) idx.push(a, b, d, a, d, g); else idx.push(a, b, g, b, d, g); }
  for (let i = 0; i < P.length; i += 3) { const g = grad(f, P[i], P[i + 1], P[i + 2], 0.003); nor.push(g[0], g[1], g[2]); ao.push(occ(f, [P[i], P[i + 1], P[i + 2]], g)); } return mesh(P, nor, fixWind(P, nor, idx), ao);
}
const ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
/** 参数曲面：法线焊接(u 向可闭合)；t(i,j) 给出曲面点 */
export function surf(nu: number, nv: number, t: (u: number, v: number, i: number, j: number) => V3, close = false, uv?: (u: number, v: number) => [number, number]): Geo {
  const w = nu + 1, pos: number[] = [], idx: number[] = [], U: number[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...t(i / nu, j / nv, i, j)); if (uv) U.push(...uv(i / nu, j / nv)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, c, b, b, c, d); }
  const nor = norms(pos, idx); if (close) for (let j = 0; j <= nv; j++) { const a = j * w * 3, b = a + nu * 3; let l = 0; for (let k = 0; k < 3; k++) { nor[a + k] += nor[b + k]; l += nor[a + k] ** 2; } l = Math.sqrt(l) || 1; for (let k = 0; k < 3; k++) nor[b + k] = nor[a + k] /= l; }
  return mesh(pos, nor, idx, undefined, uv ? U : undefined);
}
export const norms = (P: number[], I: number[]) => { const N = new Array<number>(P.length).fill(0); for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; };
/** 路径点：位置、面法线、半宽系数、厚度系数 */
export interface Pt { p: V3; n: V3; w?: number; h?: number }
/** 沿路径扫掠一条带：prof 为 [横向 -1..1, 隆起 0..1]（从一侧到另一侧，闭合时自动补底）；uv.x 横向 uv.y 纵向 */
export function strip(P: Pt[], w: number, h: number, seg: number, prof: [number, number][], o: { close?: boolean; tip?: [boolean, boolean]; wf?: (t: number) => number; hf?: (t: number) => number; /** 取样疏密：>1 时根部更密 */ tw?: number } = {}): Geo {
  const n = P.length - 1, cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), at = (T: number, k: 'p' | 'n'): V3 => { const x = Math.min(n - 1e-6, Math.max(0, T * n)), i = Math.floor(x), t = x - i, g = (j: number) => P[Math.min(n, Math.max(0, j))][k]; return [0, 1, 2].map(a => cr(g(i - 1)[a], g(i)[a], g(i + 1)[a], g(i + 2)[a], t)) as V3; }, sc = (T: number, k: 'w' | 'h') => { const x = Math.min(n - 1e-6, Math.max(0, T * n)), i = Math.floor(x), t = x - i, a = P[i][k] ?? 1, b = P[i + 1][k] ?? 1; return a + (b - a) * t * t * (3 - 2 * t); };
  const m = prof.length, cl = o.close ?? false, W = cl ? m + 1 : m, pos: number[] = [], idx: number[] = [], uv: number[] = [], norm = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, x3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let i = 0; i <= seg; i++) { const t = (i / seg) ** (o.tw ?? 1), p = at(t, 'p'), q0 = at(Math.max(0, t - 0.02), 'p'), q1 = at(Math.min(1, t + 0.02), 'p'), T = norm([q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]]), B = norm(x3(norm(at(t, 'n')), T)), N = x3(T, B), a = w * sc(t, 'w') * (o.wf?.(t) ?? 1), b = h * sc(t, 'h') * (o.hf?.(t) ?? 1); for (let j = 0; j < W; j++) { const [u, v] = prof[j % m]; pos.push(p[0] + B[0] * u * a + N[0] * v * b, p[1] + B[1] * u * a + N[1] * v * b, p[2] + B[2] * u * a + N[2] * v * b); uv.push(u, t); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
  const nor = norms(pos, idx); if (cl) for (let i = 0; i <= seg; i++) { const a = i * W * 3, b = a + m * 3; let l = 0; for (let k = 0; k < 3; k++) { nor[a + k] += nor[b + k]; l += nor[a + k] ** 2; } l = Math.sqrt(l) || 1; for (let k = 0; k < 3; k++) nor[b + k] = nor[a + k] /= l; }
  return mesh(pos, nor, idx, undefined, uv);
}
