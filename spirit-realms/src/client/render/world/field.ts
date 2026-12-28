/** 地形采样场：把 Terrain 函数展开成 1m 网格，并派生岸线/虚空/熔岩距离、环境遮蔽、高度贴图 */
import * as THREE from 'three';
import type { Biome, Terrain } from '../../../shared/terrain';
import { clamp } from '../../../shared/math';

export const BIOMES: Biome[] = ['grass', 'forest', 'sand', 'rock', 'snow', 'path', 'water', 'void', 'lava', 'swamp', 'metal', 'crystal'];
export const BI = Object.fromEntries(BIOMES.map((b, i) => [b, i])) as Record<Biome, number>;
export class Field {
  n: number; half: number; H: Float32Array; B: Uint8Array;
  /** 水中到岸(+)/陆上到水(-)的距离，米，截断 24 */ shore: Float32Array | null = null;
  /** 到岛缘的有向距离（岛内为正，截断 24；轻磨过一遍，零线即画出来的断口） */ edge: Float32Array | null = null;
  /** 架在虚空上的桥面（不在岸线之内的陆地），底下没有岛身 */ deck: Uint8Array | null = null;
  /** 到发光流体(熔岩/冥河/胃酸)的距离 */ heat: Float32Array | null = null; ao: Float32Array; tex: THREE.DataTexture;
  constructor(public t: Terrain, glow: 'lava' | 'swamp' | 'water' | null) {
    const n = this.n = t.size + 1, H = this.half = t.half, c = n * n; this.H = new Float32Array(c); this.B = new Uint8Array(c); this.ao = new Float32Array(c).fill(1);
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { this.H[k] = t.height(Math.min(i - H, H - 1e-3), Math.min(j - H, H - 1e-3)); this.B[k] = BI[t.biome(i - H, j - H)]; }
    const W = t.water, V = t.void;
    if (W !== null) { const a = this.dist(k => this.H[k] >= W), b = this.dist(k => this.H[k] < W); this.shore = a; for (let k = 0; k < c; k++) if (this.H[k] >= W) a[k] = -b[k]; }
    if (V !== null) this.rim(V);
    if (glow) { const g = BI[glow]; this.heat = this.dist(k => this.B[k] === g); }
    for (const s of t.solids) { // 构件根部的接触阴影
      if (s.decor && s.model !== 'gear_big') continue; const g = this.h(s.x, s.z); if (s.y0 > g + 1.5) continue; const R = Math.min(2.4, 0.7 + (s.y1 - g) * 0.22), x0 = s.x - s.hx - R, x1 = s.x + s.hx + R, z0 = s.z - s.hz - R, z1 = s.z + s.hz + R;
      for (let j = Math.max(0, Math.ceil(z0 + H)); j <= Math.min(n - 1, z1 + H); j++) for (let i = Math.max(0, Math.ceil(x0 + H)); i <= Math.min(n - 1, x1 + H); i++) { const dx = Math.max(0, Math.abs(i - H - s.x) - s.hx), dz = Math.max(0, Math.abs(j - H - s.z) - s.hz), q = 1 - Math.hypot(dx, dz) / R; if (q > 0) { const k = j * n + i; this.ao[k] = Math.min(this.ao[k], 1 - 0.5 * q * q); } }
    }
    const d = new Uint16Array(c * 2), f = THREE.DataUtils.toHalfFloat; for (let k = 0; k < c; k++) { d[k * 2] = f(clamp(this.H[k], -100, 200)); d[k * 2 + 1] = f(this.shore ? this.shore[k] : -24); }
    this.tex = new THREE.DataTexture(d, n, n, THREE.RGFormat, THREE.HalfFloatType); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
  }
  /** 岛缘：有向距离场；断口外三米内的高度抄自最近的陆地，裁边与水深才不会被虚空的 -60 拽下去 */
  private rim(V: number) {
    const { n, H } = this, a = this.dist(k => H[k] <= V), b = this.dist(k => H[k] > V), S = this.edge = new Float32Array(n * n); for (let k = 0; k < S.length; k++) S[k] = a[k] > 0 ? a[k] - 0.5 : 0.5 - b[k];
    for (let r = 0; r < 2; r++) { const o = Float32Array.from(S); for (let j = 1; j < n - 1; j++) for (let i = 1, k = j * n + 1; i < n - 1; i++, k++) if (Math.abs(o[k]) < 4) S[k] = o[k] * 0.36 + (o[k - 1] + o[k + 1] + o[k - n] + o[k + n]) * 0.11 + (o[k - n - 1] + o[k - n + 1] + o[k + n - 1] + o[k + n + 1]) * 0.05; }
    for (let r = 1; r < 4; r++) for (let j = 1; j < n - 1; j++) for (let i = 1, k = j * n + 1; i < n - 1; i++, k++) if (H[k] <= V && b[k] > r - 1 && b[k] <= r + 0.5) { let y = 0, w = 0; for (const q of [k - 1, k + 1, k - n, k + n, k - n - 1, k - n + 1, k + n - 1, k + n + 1]) if (H[q] > V && b[q] < b[k] - 0.3) { y += H[q]; w++; } if (w) H[k] = y / w; }
    // 岸线圈起来的是岛身，圈外的陆地是桥面：逐行求交，奇偶填充（虚空洞自然挖空）
    const I = new Uint8Array(n * n); for (const { pts } of this.t.shores ?? []) for (let i = 0, m = pts.length / 3; i < m; i++) { const q = (i + 1) % m, x0 = pts[i * 3] + this.half, z0 = pts[i * 3 + 1] + this.half, x1 = pts[q * 3] + this.half, z1 = pts[q * 3 + 1] + this.half, lo = Math.ceil(Math.min(z0, z1)), hi = Math.ceil(Math.max(z0, z1)); for (let j = Math.max(0, lo); j < hi && j < n; j++) { const x = Math.ceil(x0 + (x1 - x0) * (j - z0) / (z1 - z0)); if (x < n) I[j * n + Math.max(0, x)] ^= 1; } }
    for (let j = 0, k = 0; j < n; j++) { let v = 0; for (let i = 0; i < n; i++, k++) { v ^= I[k]; I[k] = v; } } let any = false; const D = new Uint8Array(n * n);
    for (let j = 3; j < n - 3; j++) for (let i = 3, k = j * n + 3; i < n - 3; i++, k++) if (S[k] > 0 && !I[k] && !(I[k - 3] | I[k + 3] | I[k - 3 * n] | I[k + 3 * n] | I[k - 2 * n - 2] | I[k - 2 * n + 2] | I[k + 2 * n - 2] | I[k + 2 * n + 2])) { D[k] = 1; any = true; } if (any) this.deck = D;
  }
  /** 断口上的这一点是不是桥面的边 */
  onDeck(x: number, z: number) { const D = this.deck; if (!D) return false; const n = this.n, k = this.idx(x, z); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (D[k + j * n + i]) return true; return false; }
  /**
   * 沿岛缘裁好的一片：把 [i0,i1)×[j0,j1) 按 s 米一格铺成三角，断口处切在零线上。keep=这一格要不要；grid/cut 登记格点与切点并返回顶点号；rim=朝外的断口边。
   * 粗格也按一米一步找断口，远近两级的岛缘因此对得上。
   */
  sheet(i0: number, j0: number, i1: number, j1: number, s: number, grid: (i: number, j: number) => number, cut: (x: number, z: number) => number, tri: (a: number, b: number, c: number) => void, o: { keep?: (i: number, j: number) => boolean; rim?: (a: number, b: number) => void } = {}) {
    const S = this.edge!, n = this.n, on = (i: number, j: number) => i >= 0 && j >= 0 && i < n && j < n && S[j * n + i] > 0, seen = new Map<number, number>();
    const mid = (a: readonly [number, number], b: readonly [number, number]) => { // a 在岛上，b 在外
      const key = (Math.min(a[1], b[1]) * n + Math.min(a[0], b[0])) * 2 + (a[0] === b[0] ? 1 : 0), old = seen.get(key); if (old !== undefined) return old; const dx = Math.sign(b[0] - a[0]), dz = Math.sign(b[1] - a[1]); let i = a[0], j = a[1]; while (on(i + dx, j + dz)) { i += dx; j += dz; } const p = S[j * n + i], qi = i + dx, qj = j + dz, q = qi >= 0 && qj >= 0 && qi < n && qj < n ? S[qj * n + qi] : -1, t = p / Math.max(1e-4, p - q), v = cut(i + dx * t - this.half, j + dz * t - this.half); seen.set(key, v); return v; };
    for (let j = j0; j < j1; j += s) for (let i = i0; i < i1; i += s) {
      if (o.keep && !o.keep(i, j)) continue; const c = [[i, j], [i, j + s], [i + s, j + s], [i + s, j]] as const, L = c.map(q => on(q[0], q[1])), m = +L[0] + +L[1] + +L[2] + +L[3]; if (!m) continue;
      if (m === 4) { const a = grid(i, j), b = grid(i, j + s), d = grid(i + s, j + s), e = grid(i + s, j); if (((i + j) / s) & 1) { tri(a, b, e); tri(e, b, d); } else { tri(a, b, d); tri(a, d, e); } continue; }
      const poly: number[] = [], out: number[] = []; for (let q = 0; q < 4; q++) { const a = c[q], b = c[(q + 1) & 3], A = L[q], B = L[(q + 1) & 3]; if (A) poly.push(grid(a[0], a[1])); if (A !== B) { const v = A ? mid(a, b) : mid(b, a); poly.push(v); out.push(A ? v : -v - 1); } }
      for (let q = 1; q < poly.length - 1; q++) tri(poly[0], poly[q], poly[q + 1]); if (o.rim) for (let q = 0; q < out.length; q++) if (out[q] >= 0) { const nx = out[(q + 1) % out.length]; if (nx < 0) o.rim(out[q], -nx - 1); }
    }
  }
  /** 倒角距离变换：到满足 f 的最近格的距离 */
  private dist(f: (k: number) => boolean, max = 24): Float32Array {
    const n = this.n, d = new Float32Array(n * n); for (let k = 0; k < d.length; k++) d[k] = f(k) ? 0 : max; const D = 1.4142;
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { let v = d[k]; if (!v) continue; if (i) v = Math.min(v, d[k - 1] + 1); if (j) { v = Math.min(v, d[k - n] + 1); if (i) v = Math.min(v, d[k - n - 1] + D); if (i < n - 1) v = Math.min(v, d[k - n + 1] + D); } d[k] = v; }
    for (let j = n - 1, k = n * n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--, k--) { let v = d[k]; if (!v) continue; if (i < n - 1) v = Math.min(v, d[k + 1] + 1); if (j < n - 1) { v = Math.min(v, d[k + n] + 1); if (i < n - 1) v = Math.min(v, d[k + n + 1] + D); if (i) v = Math.min(v, d[k + n - 1] + D); } d[k] = v; }
    return d;
  }
  idx(x: number, z: number) { const n = this.n; return clamp(Math.round(z + this.half), 0, n - 1) * n + clamp(Math.round(x + this.half), 0, n - 1); }
  h(x: number, z: number) { return this.t.height(x, z); }
  biome(x: number, z: number): number { return this.B[this.idx(x, z)]; }
  /** 双线性读取派生场 */
  at(a: Float32Array, x: number, z: number) { const n = this.n, u = clamp(x + this.half, 0, n - 1.001), v = clamp(z + this.half, 0, n - 1.001), i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * n + i; return (a[k] * (1 - fu) + a[k + 1] * fu) * (1 - fv) + (a[k + n] * (1 - fu) + a[k + n + 1] * fu) * fv; }
  dispose() { this.tex.dispose(); }
}
