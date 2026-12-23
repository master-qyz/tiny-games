/** 地形采样场：把 Terrain 函数展开成 1m 网格，并派生岸线/虚空/熔岩距离、环境遮蔽、高度贴图 */
import * as THREE from 'three';
import type { Biome, Terrain } from '../../../shared/terrain';
import { clamp } from '../../../shared/math';

export const BIOMES: Biome[] = ['grass', 'forest', 'sand', 'rock', 'snow', 'path', 'water', 'void', 'lava', 'swamp', 'metal', 'crystal'];
export const BI = Object.fromEntries(BIOMES.map((b, i) => [b, i])) as Record<Biome, number>;
export class Field {
  n: number; half: number; H: Float32Array; B: Uint8Array;
  /** 水中到岸(+)/陆上到水(-)的距离，米，截断 24 */ shore: Float32Array | null = null;
  /** 陆地到虚空边缘的距离 */ edge: Float32Array | null = null;
  /** 到发光流体(熔岩/冥河/胃酸)的距离 */ heat: Float32Array | null = null; ao: Float32Array; tex: THREE.DataTexture;
  constructor(public t: Terrain, glow: 'lava' | 'swamp' | 'water' | null) {
    const n = this.n = t.size + 1, H = this.half = t.half, c = n * n; this.H = new Float32Array(c); this.B = new Uint8Array(c); this.ao = new Float32Array(c).fill(1);
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { this.H[k] = t.height(Math.min(i - H, H - 1e-3), Math.min(j - H, H - 1e-3)); this.B[k] = BI[t.biome(i - H, j - H)]; }
    const W = t.water, V = t.void;
    if (W !== null) { const a = this.dist(k => this.H[k] >= W), b = this.dist(k => this.H[k] < W); this.shore = a; for (let k = 0; k < c; k++) if (this.H[k] >= W) a[k] = -b[k]; }
    if (V !== null) this.edge = this.dist(k => this.H[k] <= V);
    if (glow) { const g = BI[glow]; this.heat = this.dist(k => this.B[k] === g); }
    for (const s of t.solids) { // 构件根部的接触阴影
      if (s.decor && s.model !== 'gear_big') continue; const g = this.h(s.x, s.z); if (s.y0 > g + 1.5) continue; const R = Math.min(2.4, 0.7 + (s.y1 - g) * 0.22), x0 = s.x - s.hx - R, x1 = s.x + s.hx + R, z0 = s.z - s.hz - R, z1 = s.z + s.hz + R;
      for (let j = Math.max(0, Math.ceil(z0 + H)); j <= Math.min(n - 1, z1 + H); j++) for (let i = Math.max(0, Math.ceil(x0 + H)); i <= Math.min(n - 1, x1 + H); i++) { const dx = Math.max(0, Math.abs(i - H - s.x) - s.hx), dz = Math.max(0, Math.abs(j - H - s.z) - s.hz), q = 1 - Math.hypot(dx, dz) / R; if (q > 0) { const k = j * n + i; this.ao[k] = Math.min(this.ao[k], 1 - 0.5 * q * q); } }
    }
    const d = new Uint16Array(c * 2), f = THREE.DataUtils.toHalfFloat; for (let k = 0; k < c; k++) { d[k * 2] = f(clamp(this.H[k], -100, 200)); d[k * 2 + 1] = f(this.shore ? this.shore[k] : -24); }
    this.tex = new THREE.DataTexture(d, n, n, THREE.RGFormat, THREE.HalfFloatType); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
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
