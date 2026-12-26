// 程序纹理：一张 8 层纹理数组。R 反照率倍率（0.5 为不变）G 粗糙度偏移 BA 高度场斜率（真实坡度 dh/dm）。
// 整船只取一次细节、一次大尺度变化，移动端负担得起。
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { TILE_M } from './mesh';

/** 可平铺的格点噪声，周期 px × py */
class Lat {
  a: Float32Array;
  constructor(public px: number, public py: number, r: Rng) { this.a = new Float32Array(px * py); for (let i = 0; i < this.a.length; i++) this.a[i] = r.next(); }
  at(u: number, v: number) {
    const { px, py, a } = this; let x = (u - Math.floor(u)) * px, y = (v - Math.floor(v)) * py; const i = Math.floor(x), j = Math.floor(y); x -= i; y -= j; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y);
    const i0 = i % px, i1 = (i + 1) % px, j0 = (j % py) * px, j1 = ((j + 1) % py) * px, p = a[j0 + i0]!, q = a[j1 + i0]!;
    return (p + (a[j0 + i1]! - p) * x) * (1 - y) + (q + (a[j1 + i1]! - q) * x) * y;
  }
}
const fr = (x: number) => x - Math.floor(x), sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (a: number, b: number, x: number) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
let cache: { n: number; tex: THREE.DataArrayTexture } | null = null;

export function detailTexture(n: number): THREE.DataArrayTexture {
  if (cache && cache.n >= n) return cache.tex;
  const L = TILE_M.length, out = new Uint8Array(n * n * 4 * L), h = new Float32Array(n * n), r = new Rng(77);
  const l = (px: number, py: number) => new Lat(px, py, r), big = [l(3, 3), l(7, 7), l(17, 17), l(41, 41)], fb = (u: number, v: number) => big[0]!.at(u, v) * 0.45 + big[1]!.at(u, v) * 0.28 + big[2]!.at(u, v) * 0.17 + big[3]!.at(u, v) * 0.1;
  const st = [l(3, 70), l(5, 130), l(9, 240)], warp = [l(2, 3), l(4, 6)], fine = l(128, 128), pore = l(26, 200), knot = [[0.23, 0.31], [0.71, 0.77]];
  // 每层返回 [反照率 0..1, 粗糙 0..1, 高度 米]
  const res: [number, number, number] = [0, 0, 0], set = (a: number, b: number, c: number) => { res[0] = a; res[1] = b; res[2] = c; };
  const fns: ((u: number, v: number) => void)[] = [
    (u, v) => { const b = fb(u, v), f = fine.at(u, v), s = st[0]!.at(v, u); set(0.5 + (b - 0.5) * 0.42 + (f - 0.5) * 0.05 + (s - 0.5) * 0.06, 0.5 + (b - 0.5) * 0.7, (f * 0.25 + s * 0.4 + b * 2.4) * 0.0011); },
    (u, v) => { // 木：年轮被低频扭曲，叠纤维与管孔，两处节疤
      let w = (warp[0]!.at(u, v) - 0.5) * 0.16 + (warp[1]!.at(u, v) - 0.5) * 0.05, kn = 0;
      for (const k of knot) { const dx = (fr(u - k[0]! + 0.5) - 0.5) * 0.45, dy = fr(v - k[1]! + 0.5) - 0.5, d = Math.sqrt(dx * dx + dy * dy); w += Math.exp(-d * d * 700) * 0.09 * Math.sign(dy || 1); kn = Math.max(kn, 1 - sm(0.006, 0.02, d)); }
      const ring = fr((v + w) * 9), rg = ring < 0.82 ? ring / 0.82 : 1 - (ring - 0.82) / 0.18, s = st[0]!.at(u, v + w) * 0.4 + st[1]!.at(u, v + w * 0.6) * 0.35 + st[2]!.at(u, v) * 0.25, po = sm(0.8, 0.95, pore.at(u, v + w * 0.4));
      set(0.56 + (s - 0.5) * 0.62 - rg * rg * 0.19 - po * 0.16 - kn * 0.3 + (fb(u, v) - 0.5) * 0.16, 0.5 + (s - 0.5) * 0.5 - rg * 0.12 + po * 0.2, (s * 1.5 - rg * 0.55 - po * 0.9 - kn) * 0.0011);
    },
    (u, v) => { // 篾：二上二下斜纹
      const S = 12, x = u * S, y = v * S, i = Math.floor(x), j = Math.floor(y), a = fr(x), b = fr(y), top = ((i + j) & 3) < 2; const q = top ? b : a, al = top ? a : b, ph = top ? ((i + j) & 3) + al : ((i + j) & 3) - 2 + al;
      const edge = 1 - Math.pow(Math.abs(q * 2 - 1), 5), arch = Math.sin((ph / 2) * Math.PI), id = fr(Math.sin((top ? j * 7.3 + 1.7 : i * 11.9 + 5.1) * 12.9898) * 43758.5), fi = st[2]!.at(top ? u * 1 : v * 1, top ? v : u);
      set(0.12 + edge * (0.3 + arch * 0.14) + (id - 0.5) * 0.2 + (fi - 0.5) * 0.22, 0.7 - edge * 0.35, (edge * 0.7 + arch * 1.3 * edge) * 0.0011);
    },
    (u, v) => { // 布：平纹，粗细不匀的纱
      const S = 56, x = u * S, y = v * S, a = Math.sin(fr(x) * Math.PI), b = Math.sin(fr(y) * Math.PI), t = ((Math.floor(x) + Math.floor(y)) & 1) === 1, h0 = t ? a * (0.6 + 0.4 * b) : b * (0.6 + 0.4 * a), sl = st[1]!.at(u, v) * 0.5 + st[1]!.at(v, u) * 0.5;
      set(0.34 + h0 * 0.18 + (sl - 0.5) * 0.36 + (fb(u, v) - 0.5) * 0.25, 0.5, (h0 * 0.5 + sl * 0.8) * 0.0007);
    },
    (u, v) => { const w = (warp[1]!.at(u, v) - 0.5) * 0.05, a = st[0]!.at(u, v + w), b = st[1]!.at(u, v - w), c = st[2]!.at(u, v), s = a * 0.4 + b * 0.35 + c * 0.25, d = sm(0.3, 0.62, s); set(0.1 + d * 0.62 + (c - 0.5) * 0.2, 0.55 - d * 0.1, s * 0.012); },
    (u, v) => { // 绳：三股
      const q = fr(v * 3 + u), c = q * 2 - 1, r0 = Math.sqrt(Math.max(0, 1 - c * c)), f = fr((v * 3 + u) * 6 - u * 9 + 0.5), fb1 = Math.abs(f * 2 - 1); set(0.12 + r0 * 0.42 - fb1 * 0.08, 0.55, (r0 * 6 - fb1 * 0.6) * 0.001);
    },
    (u, v) => { const b = fb(u, v), p = sm(0.62, 0.8, big[2]!.at(u, v)), f = fine.at(u, v); set(0.5 + (b - 0.5) * 0.5 - p * 0.12, 0.42 + p * 0.25 + (b - 0.5) * 0.5 + (f - 0.5) * 0.12, (big[2]!.at(u, v) * 2.2 - p * 0.8 + f * 0.12) * 0.0012); },
    (u, v) => { // 筒瓦：u 顺坡向下，v 横向；每行瓦口压着下一行
      const c = fr(v * 2), k = fr(u * 2), id = fr(Math.sin(Math.floor(v * 2) * 17.1 + Math.floor(u * 2) * 5.7) * 9137.3), cv = c < 0.5, q = cv ? (c - 0.25) / 0.25 : (c - 0.75) / 0.25, h0 = cv ? Math.sqrt(Math.max(0, 1 - q * q)) * 0.045 : q * q * 0.012, lip = sm(0.9, 0.96, k);
      set((cv ? 0.5 : 0.28) + (id - 0.5) * 0.2 + (fb(u, v) - 0.5) * 0.3 - lip * 0.24 - (cv ? 0 : (1 - q * q) * -0.05), 0.5 + (fb(u, v) - 0.5) * 0.4, h0 + k * 0.012 - lip * 0.014);
    },
  ];
  for (let z = 0; z < L; z++) {
    const f = fns[z]!, o = z * n * n * 4, dm = TILE_M[z]! / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { f((i + 0.5) / n, (j + 0.5) / n); const q = o + (j * n + i) * 4; out[q] = sat(res[0]) * 255; out[q + 1] = sat(res[1]) * 255; h[j * n + i] = res[2]; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = o + (j * n + i) * 4, a = h[j * n + ((i + 1) % n)]! - h[j * n + ((i + n - 1) % n)]!, b = h[((j + 1) % n) * n + i]! - h[((j + n - 1) % n) * n + i]!; out[q + 2] = sat(0.5 + (a / (2 * dm)) * 0.5) * 255; out[q + 3] = sat(0.5 + (b / (2 * dm)) * 0.5) * 255; }
  }
  const t = new THREE.DataArrayTexture(out, n, n, L); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  cache = { n, tex: t }; return t;
}
