// 可平铺的小图：鳞、骨板、六角、皮肤（RG 法线、B 凹凸明暗、A 逐鳞随机），以及状态外观用的噪声图。CPU 生成一次，所有鱼共用。
import * as THREE from 'three';
import { hash2 } from '../../core/rng';
import { clamp, smooth } from '../../core/math';
export type TileKind = 'scale' | 'skin' | 'plate' | 'hex';
const cache = new Map<string, THREE.DataTexture>();
const mod = (a: number, n: number) => ((a % n) + n) % n;
const lat = new Map<number, Float32Array>();
/** n×n 周期格点随机数，预先算好 */
const lattice = (n: number, sd: number) => { const k = n * 1000 + sd; let a = lat.get(k); if (!a) { a = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) a[j * n + i] = hash2(i, j, sd); lat.set(k, a); } return a; };
const vn = (x: number, y: number, n: number, L: Float32Array) => { let i = Math.floor(x), j = Math.floor(y); const f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); i = mod(i, n); j = mod(j, n); const i1 = i + 1 === n ? 0 : i + 1, j1 = (j + 1 === n ? 0 : j + 1) * n; j *= n; return (L[j + i] * (1 - u) + L[j + i1] * u) * (1 - v) + (L[j1 + i] * (1 - u) + L[j1 + i1] * u) * v; };
/** 周期分形噪声；周期 Voronoi（最近、次近距离与胞号） */
const fbmF = (n0: number, sd: number, o = 4) => { const Ls = Array.from({ length: o }, (_, k) => lattice(n0 << k, sd + k)), w = 1 / (1 - Math.pow(0.5, o)); return (x: number, y: number) => { let s = 0, a = 0.5, n = n0; for (let k = 0; k < o; k++) { s += a * vn(x * n, y * n, n, Ls[k]); n *= 2; a *= 0.5; } return s * w; }; };
const vorF = (n: number, sd: number) => { const X = lattice(n, sd), Y = lattice(n, sd + 1), Z = lattice(n, sd + 2); return (x: number, y: number): [number, number, number] => { x *= n; y *= n; const i = Math.floor(x), j = Math.floor(y); let a = 99, b = 99, id = 0; for (let v = -1; v <= 1; v++) { const cj = mod(j + v, n) * n; for (let u = -1; u <= 1; u++) { const c = cj + mod(i + u, n), dx = i + u + 0.15 + 0.7 * X[c] - x, dy = j + v + 0.15 + 0.7 * Y[c] - y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; id = Z[c]; } else if (d < b) b = d; } } return [Math.sqrt(a), Math.sqrt(b), id]; }; };
function tex(key: string, N: number, f: (u: number, v: number) => [h: number, cav: number, id: number], bump: number): THREE.DataTexture {
  const old = cache.get(key); if (old) return old;
  const H = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const [h, c, id] = f((i + 0.5) / N, (j + 0.5) / N), k = j * N + i; H[k] = h; d[k * 4 + 2] = clamp(c) * 255; d[k * 4 + 3] = clamp(id) * 255; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = (H[j * N + mod(i + 1, N)] - H[j * N + mod(i - 1, N)]) * bump * N * 0.5, y = (H[mod(j + 1, N) * N + i] - H[mod(j - 1, N) * N + i]) * bump * N * 0.5, l = 1 / Math.hypot(x, y, 1); d[k * 4] = (-x * l * 0.5 + 0.5) * 255; d[k * 4 + 1] = (-y * l * 0.5 + 0.5) * 255; }
  return finish(key, d, N);
}
function finish(key: string, d: Uint8Array, N: number) { const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; cache.set(key, t); return t; }
/** 一张图里 8 行鳞；u 沿体轴向尾，v 绕体周 */
export function scaleTile(kind: TileKind): THREE.DataTexture {
  if (kind === 'scale') return tex('scale', 384, (u, v) => {
    const x = u * 16, y = v * 8, R = 1.32; // x 单位 = 半个鳞距；前鳞盖后鳞
    let shade = 1;
    for (let c = Math.floor(x) - 2; c <= Math.floor(x) + 1; c++) {
      const off = mod(c, 2) * 0.5, j = Math.round(y - off), dy = (y - off - j) * 2, dx = x - c, id = hash2(mod(c, 16), mod(j, 8), 5), d = Math.hypot(dx * 0.92, dy * 1.12);
      if (dx < -0.2) continue;
      if (d < R) { const e = R - d, ring = 0.05 * Math.sin(d * 34) * smooth(0.1, 0.5, e); return [0.1 * (dx / R) + 0.055 * (1 - dy * dy) + ring * 0.05 - 0.05 * smooth(0.12, 0, e), Math.min(shade, 0.35 + 0.65 * smooth(0, 0.2, e)) * (0.92 + 0.08 * Math.cos(dy * 14)), id]; }
      shade = Math.min(shade, 0.25 + 0.75 * smooth(0, 0.42, d - R));
    }
    return [0, shade, 0.5];
  }, 0.085);
  if (kind === 'plate') return tex('plate', 256, (u, v) => { const x = u * 8 + v * 4, y = v * 8 - u * 4, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, e = Math.min(fx, 1 - fx, fy, 1 - fy), id = hash2(mod(i, 12), mod(j, 12), 9); return [0.1 * smooth(0, 0.16, e) + 0.05 * (fx - fy) * 0.5, 0.25 + 0.75 * smooth(0.01, 0.13, e), 0.3 + 0.4 * id]; }, 0.08);
  if (kind === 'hex') return tex('hex', 256, (u, v) => { const n = 4, x = u * n * 2, y = v * n * 2, k = 1; let a = 9, b = 9, id = 0; for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 2; j++) for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 2; i++) { const px = i + mod(j, 2) * 0.5 * k, d = Math.hypot(px - x, (j - y) * 1.0); if (d < a) { b = a; a = d; id = hash2(mod(i, 8), mod(j, 8), 3); } else if (d < b) b = d; } const e = b - a; return [0.12 * smooth(0, 0.3, e) + 0.05 * (1 - a), 0.3 + 0.7 * smooth(0.02, 0.24, e), 0.35 + 0.3 * id]; }, 0.08);
  const f1 = fbmF(5, 41, 3), f2 = fbmF(9, 21, 4), v1 = vorF(26, 7), v2 = vorF(38, 77);
  return tex('skin', 256, (u, v) => { const w = f1(u, v), a = f2(u + w * 0.12, v), [d0, d1, id] = v1(u + w * 0.04, v + a * 0.03), cr = smooth(0, 0.35, d1 - d0), pit = smooth(0.1, 0.3, v2(u, v)[0]); return [0.05 * a + 0.022 * cr + 0.012 * pit, 0.62 + 0.38 * cr * (0.7 + 0.3 * pit) + (a - 0.5) * 0.3, 0.35 + 0.3 * a + 0.12 * (id - 0.5)]; }, 0.075);
}
export function fxTile(): THREE.DataTexture {
  const old = cache.get('fx'); if (old) return old; const N = 192, d = new Uint8Array(N * N * 4), f1 = fbmF(4, 3), f2 = fbmF(5, 13), f3 = fbmF(4, 71, 5), f4 = fbmF(3, 91, 5), v1 = vorF(6, 31), v2 = vorF(15, 57);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N, v = (j + 0.5) / N, k = (j * N + i) * 4, w = f1(u, v) - 0.5, z = f2(u, v) - 0.5, [a, b] = v1(u + w * 0.16, v + z * 0.16), [c, e] = v2(u + z * 0.1, v + w * 0.1);
    d[k] = clamp(Math.max(1 - (b - a) * 3.2, (1 - (e - c) * 4.5) * 0.78)) * 255; d[k + 1] = clamp((f3(u, v) - 0.5) * 1.7 + 0.5) * 255;
    d[k + 2] = clamp(1 - Math.abs(f4(u + z * 0.2, v + w * 0.2) - 0.5) * 7) * 255; d[k + 3] = hash2(i, j, 5) * 255;
  }
  return finish('fx', d, N);
}
