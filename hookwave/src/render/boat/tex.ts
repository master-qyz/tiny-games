// 细节纹理：一张 8 层纹理数组（层号见 geo.ts TILE_M）。R 反照率倍率（0.5 为不变）G 粗糙度偏移 BA 高度场斜率（真实坡度 dh/dm）。
// 每个像素只取一次，移动端负担得起。
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { TILE_M } from './geo';

/** 可平铺的格点噪声，周期 px × py */
class Lat {
  a: Float32Array;
  constructor(public px: number, public py: number, r: Rng) { this.a = new Float32Array(px * py); for (let i = 0; i < this.a.length; i++) this.a[i] = r.next(); }
  at(u: number, v: number) {
    const { px, py, a } = this; let x = (u - Math.floor(u)) * px, y = (v - Math.floor(v)) * py; const i = Math.floor(x), j = Math.floor(y); x -= i; y -= j; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y);
    const i0 = i % px, i1 = (i + 1) % px, j0 = (j % py) * px, j1 = ((j + 1) % py) * px, p = a[j0 + i0], q = a[j1 + i0];
    return (p + (a[j0 + i1] - p) * x) * (1 - y) + (q + (a[j1 + i1] - q) * x) * y;
  }
}
const fr = (x: number) => x - Math.floor(x), sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (a: number, b: number, x: number) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
let cache: { n: number; tex: THREE.DataArrayTexture } | null = null;

export function detailTexture(n: number): THREE.DataArrayTexture {
  if (cache && cache.n >= n) return cache.tex;
  const L = TILE_M.length, out = new Uint8Array(n * n * 4 * L), h = new Float32Array(n * n), r = new Rng(77);
  const l = (px: number, py: number) => new Lat(px, py, r), big = [l(3, 3), l(7, 7), l(17, 17), l(41, 41)], fb = (u: number, v: number) => big[0].at(u, v) * 0.45 + big[1].at(u, v) * 0.28 + big[2].at(u, v) * 0.17 + big[3].at(u, v) * 0.1;
  const st = [l(3, 70), l(5, 130), l(9, 240)], warp = [l(2, 3), l(4, 6)], fine = l(128, 128);
  // 每层返回 [反照率 0..1, 粗糙 0..1, 高度 米]
  const res: [number, number, number] = [0, 0, 0], set = (a: number, b: number, c: number) => { res[0] = a; res[1] = b; res[2] = c; }, TAU = Math.PI * 2, crease = l(5, 5), crease2 = l(11, 11);
  const ridge = (x: number) => 1 - Math.abs(x * 2 - 1);
  const fns: ((u: number, v: number) => void)[] = [
    // 细磨砂：几乎看不出，只让大面的高光别像塑料片
    (u, v) => { const b = fb(u, v), f = fine.at(u, v); set(0.5 + (b - 0.5) * 0.1 + (f - 0.5) * 0.02, 0.5 + (b - 0.5) * 0.35, (f * 0.12 + b * 0.8) * 0.0011); },
    // 尼龙风衣：揉过的折痕压过经纬
    (u, v) => { const c1 = ridge(crease.at(u, v)), c2 = ridge(crease2.at(u, v)), w = 0.5 + 0.5 * Math.sin((u + v) * TAU * 60), k = c1 * c1 * c1, k2 = c2 * c2 * c2; set(0.47 + k * 0.05 + k2 * 0.03 + (w - 0.5) * 0.06, 0.5 - k * 0.22 + (w - 0.5) * 0.12, k * 0.0052 + k2 * 0.0019 + w * 0.00016); },
    // 防撕布：三厘米一格的粗纱
    (u, v) => { const g = Math.max(sm(0.9, 0.97, Math.abs(fr(u * 5) * 2 - 1)), sm(0.9, 0.97, Math.abs(fr(v * 5) * 2 - 1))), w = 0.5 + 0.25 * Math.sin(u * TAU * 90) + 0.25 * Math.sin(v * TAU * 90), b = fb(u, v); set(0.5 - g * 0.07 + (w - 0.5) * 0.05, 0.5 + g * 0.1, (g * 0.35 + w * 0.12 + b * 0.8) * 0.0009); },
    // 编织伞绳：人字纹里跳两根异色纱
    (u, v) => { const y = fr(v * 2) * 2 - 1, x = u * 3 + Math.abs(y) * 0.5, a = fr(x), q = Math.sin(a * Math.PI), dot = fr(x / 3 + 0.17) < 0.3333 && Math.abs(y) < 0.55 ? 1 : 0; set(0.26 + q * 0.24 + dot * 0.34, 0.55, (q * 1.4 + (1 - y * y) * 0.6) * 0.0009); },
    // 拉丝金属：细长划痕加少量磕碰
    (u, v) => { const s = st[2].at(v, u) * 0.6 + st[1].at(v, u) * 0.4, p = sm(0.74, 0.86, big[2].at(u, v)), b = fb(u, v); set(0.5 + (s - 0.5) * 0.16 - p * 0.05 + (b - 0.5) * 0.1, 0.46 + (s - 0.5) * 0.5 + p * 0.16, (s * 0.24 - p * 0.3) * 0.0007); },
    // 防滑垫：交错的菱形凸点
    (u, v) => { const x = u * 6, y = v * 6, a = Math.abs(fr(x + y) - 0.5), b = Math.abs(fr(x - y) - 0.5), par = (Math.floor(x + y) + Math.floor(x - y)) & 1, len = par ? a * 0.55 + b * 1.7 : a * 1.7 + b * 0.55, k = 1 - sm(0.34, 0.5, len); set(0.44 + k * 0.1, 0.52 - k * 0.1, k * 0.0016); },
    // 网罩：错排圆孔，R 低处就是孔
    (u, v) => { const x = u * 8, y = v * 9.2376, i = Math.floor(y), dx = fr(x + (i & 1) * 0.5) - 0.5, dy = fr(y) - 0.5, d = Math.hypot(dx, dy * 0.866); const k = sm(0.27, 0.36, d); set(0.06 + k * 0.46, 0.55 - k * 0.12, k * 0.0011); },
    // 发丝：顺 u 走
    (u, v) => { const w = (warp[0].at(u, v) - 0.5) * 0.05, s = st[0].at(u, v + w) * 0.42 + st[1].at(u, v - w) * 0.36 + st[2].at(u, v) * 0.22; set(0.24 + s * 0.52, 0.5 + (s - 0.5) * 0.3, s * 0.0026); },
  ];
  for (let z = 0; z < L; z++) {
    const f = fns[z], o = z * n * n * 4, dm = TILE_M[z] / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { f((i + 0.5) / n, (j + 0.5) / n); const q = o + (j * n + i) * 4; out[q] = sat(res[0]) * 255; out[q + 1] = sat(res[1]) * 255; h[j * n + i] = res[2]; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = o + (j * n + i) * 4, a = h[j * n + ((i + 1) % n)] - h[j * n + ((i + n - 1) % n)], b = h[((j + 1) % n) * n + i] - h[((j + n - 1) % n) * n + i]; out[q + 2] = sat(0.5 + (a / (2 * dm)) * 0.5) * 255; out[q + 3] = sat(0.5 + (b / (2 * dm)) * 0.5) * 255; }
  }
  const t = new THREE.DataArrayTexture(out, n, n, L); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  cache?.tex.dispose(); cache = { n, tex: t }; return t; // 旧的若还有人用，下次绑定会自动重传
}
