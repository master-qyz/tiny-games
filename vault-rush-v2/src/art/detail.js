// 细节纹理：一张多层贴图（sampler2DArray），每层一种材料，路面、路肩、楼房、岩壁共用。
// 一次采样拿到全部信息：R 明暗（0.5 为不变） G B 法线 xy  A 粗糙度倍数（0.5 为不变）。全部由下面的小函数算出来，无外部素材。
import * as THREE from 'three';
import { onRebake } from '../core/rebake.js';
import { makeRng } from '../core/util.js';

/** 层号；TILE 为每层一格对应的真实米数 */
export const D = { none: 0, asphalt: 1, paving: 2, grass: 3, gravel: 4, rock: 5, tile: 6, brick: 7, stucco: 8, siding: 9, metal: 10, roof: 11, concrete: 12, wood: 13 };
export const TILE = [1, 2.4, 3.2, 4.5, 2.6, 9, 1.6, 2.1, 3.4, 1.8, 1.4, 2.4, 4, 2.2];
const N = TILE.length;

/** 可平铺的分形噪声表，n×n，值域约 0~1 */
function fractal(n, seed, base = 8, oct = 5) {
  const r = makeRng(seed), out = new Float32Array(n * n); let a = 0.5, sum = 0;
  for (let o = 0, f = base; o < oct; o++, f *= 2, a *= 0.5) {
    const G = new Float32Array(f * f).map(() => r()); sum += a;
    for (let y = 0; y < n; y++) { const v = (y / n) * f, j = v | 0, j2 = (j + 1) % f; let t = v - j; t = t * t * (3 - 2 * t); for (let x = 0; x < n; x++) { const u = (x / n) * f, i = u | 0, i2 = (i + 1) % f; let s = u - i; s = s * s * (3 - 2 * s); const p = G[j * f + i], q = G[j * f + i2], k = G[j2 * f + i], l = G[j2 * f + i2]; out[y * n + x] += a * (p + (q - p) * s + (k - p + (l - k - q + p) * s) * t); } }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}
const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const mod = (a, n) => ((a % n) + n) % n, st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 每层：(u,v 0~1, S(频率倍数,偏移)→大块噪声, F(偏移)→细颗粒) → [高度, 明暗, 粗糙度]；bump 为法线强度 */
const LAYER = [
  null,
  { bump: 1.0, f: (u, v, S, F) => { const g = S(1, 0.3), c = F(0.1), k = st(0.55, 0.66, c), d = st(0.44, 0.34, F(0.6)); return [k * 0.6 + c * 0.4 - d * 0.3, 0.45 + k * 0.17 - d * 0.12 + (g - 0.5) * 0.22, 0.52 - k * 0.14 + (g - 0.5) * 0.12]; } }, // 沥青：石子露头
  { bump: 1.1, f: (u, v, S) => { // 人行道方砖：错缝、每块深浅不一、个别裂开
    const y = v * 4, r = Math.floor(y), x = u * 4 + (r & 1 ? 0.5 : 0), c = mod(Math.floor(x), 4), fx = x - Math.floor(x), fy = y - r, e = Math.min(fx, 1 - fx, fy, 1 - fy), j = st(0.012, 0.035, e), h = hash(c + 3, r + 7), n = S(1, 0), cr = h > 0.8 ? st(0.012, 0, Math.abs(fx - 0.45 - (S(1, h) - 0.5) * 0.7)) : 0;
    return [j * 0.8 + n * 0.2 - cr * 0.6 + h * 0.12, (0.28 + 0.22 * j) * (0.86 + h * 0.26) + (n - 0.5) * 0.16 - cr * 0.12, 0.5 + (1 - j) * 0.1]; } },
  { bump: 1.3, f: (u, v, S, F) => { const a = S(2, 0.2), b = F(0.4), c = S(1, 0.7); return [b * 0.8 + a * 0.3, 0.44 + (b - 0.5) * 0.62 + (a - 0.5) * 0.12 + (c - 0.5) * 0.44, 0.55]; } }, // 草
  { bump: 1.3, f: (u, v, S, F) => { const a = S(1, 0), b = F(0.3), k = st(0.52, 0.6, b); return [k * 0.8 + b * 0.35, 0.4 + k * 0.16 + (b - 0.5) * 0.34 + (a - 0.5) * 0.3, 0.55]; } }, // 碎石
  { bump: 2.6, f: (u, v, S) => { // 岩壁：水平岩层 + 竖向节理
    const w = S(1, 0.1), b = mod(v * 7 + (w - 0.5) * 1.5, 1), k = Math.floor(v * 7 + (w - 0.5) * 1.5), l = st(0, 0.16, b) * st(1, 0.86, b), cr = st(0.02, 0, Math.abs(S(1, 0.55) - 0.5)), h = hash(mod(k, 7), 2);
    return [l * 0.5 + w * 0.7 + h * 0.4 - cr * 0.5 + S(4, 0.3) * 0.25, 0.4 + (h - 0.5) * 0.16 + l * 0.08 + (S(3, 0.2) - 0.5) * 0.3 - cr * 0.16, 0.52]; } },
  { bump: 0.8, f: (u, v, S) => { const x = u * 8, y = v * 8, fx = x - Math.floor(x), fy = y - Math.floor(y), e = Math.min(fx, 1 - fx, fy, 1 - fy), j = st(0.03, 0.09, e), h = hash(Math.floor(x), Math.floor(y)); return [j, (0.3 + 0.22 * j) * (0.92 + h * 0.16) + (S(1, 0) - 0.5) * 0.1, j ? 0.18 + (1 - j) * 0.4 : 0.6]; } }, // 瓷砖
  { bump: 1.1, f: (u, v, S) => { // 砖墙
    const y = v * 10, r = Math.floor(y), x = u * 5 + (r & 1 ? 0.5 : 0), c = mod(Math.floor(x), 5), fx = x - Math.floor(x), fy = y - r, e = Math.min(Math.min(fx, 1 - fx) * 2, Math.min(fy, 1 - fy)), j = st(0.05, 0.13, e), h = hash(c + 11, r + 5);
    return [j * 0.8 + S(4, 0) * 0.2, j * (0.34 + h * 0.2) + (1 - j) * 0.6 + (S(1, 0.4) - 0.5) * 0.2, 0.52]; } },
  { bump: 0.7, f: (u, v, S) => { const a = S(1, 0), b = S(5, 0.2); return [a * 0.5 + b * 0.4, 0.5 + (a - 0.5) * 0.24 + (b - 0.5) * 0.1, 0.5]; } }, // 抹灰墙：水渍般的深浅
  { bump: 1.5, f: (u, v, S) => { const y = v * 8, r = Math.floor(y), f = y - r, h = hash(r, 3); return [st(0, 0.1, f) * (1 - f * 0.65), (0.36 + 0.18 * st(0, 0.14, f) + f * 0.02) * (0.95 + h * 0.1) + (S(2, 0) - 0.5) * 0.1, 0.48]; } }, // 横向木披叠板
  { bump: 1.3, f: (u, v, S) => { const f = Math.sin(u * 16 * Math.PI); return [f * 0.4 + 0.5, 0.46 + f * 0.09 + (S(1, 0.6) - 0.5) * 0.22, 0.42 + S(1, 0.3) * 0.12]; } }, // 瓦楞铁
  { bump: 1.7, f: (u, v, S) => { const y = v * 7, r = Math.floor(y), x = u * 8 + (r & 1 ? 0.5 : 0), c = mod(Math.floor(x), 8), fx = x - Math.floor(x), fy = y - r, g = st(0, 0.06, Math.min(fx, 1 - fx)), h = hash(c, r + 9); return [(1 - fy) * 0.7 * g + 0.1, (0.3 + 0.24 * st(0, 0.18, fy) * g) * (0.84 + h * 0.3) + (S(2, 0) - 0.5) * 0.08, 0.5]; } }, // 瓦片
  { bump: 0.6, f: (u, v, S) => { const x = u * 2, y = v * 2, fx = x - Math.floor(x), fy = y - Math.floor(y), e = Math.min(fx, 1 - fx, fy, 1 - fy), j = st(0.004, 0.014, e), a = S(1, 0); return [j * 0.6 + S(4, 0) * 0.2, 0.34 + 0.16 * j + (a - 0.5) * 0.3 + (S(5, 0.3) - 0.5) * 0.08, 0.5]; } }, // 混凝土板
  { bump: 1.0, f: (u, v, S) => { const x = u * 9, c = Math.floor(x), f = x - c, j = st(0, 0.07, Math.min(f, 1 - f)), g = S(1, hash(c, 1)); return [j * 0.7, (0.3 + 0.2 * j) * (0.86 + hash(c, 4) * 0.28) + (g - 0.5) * 0.14, 0.5]; } }, // 木板
];

const cache = new Map();
/** size 每层边长：高画质 512，低画质 256 */
export function detailTex(size = 512) {
  let t = cache.get(size); if (t) return t;
  t = new THREE.DataArrayTexture(paint(size), size, size, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = size > 256 ? 8 : 2; t.needsUpdate = true; t.userData.shared = true;
  t.onUpdate = free; cache.set(size, t); return t;
}
const free = (t) => { t.image.data = null; t.onUpdate = null; }; // 上传后释放内存里的副本
onRebake('detail', () => { for (const [n, t] of cache) { t.image.data = paint(n); t.onUpdate = free; t.needsUpdate = true; } });
function paint(size) {
  const n = size, px = n * n, big = new Uint8Array(px * 4 * N), A = fractal(n, 31, 6, 6), G = fractal(n, 77, n >> 3, 3), H = new Float32Array(px), hi = (n / 512);
  const S = (k, o) => { const s = Math.round(o * 97) * 7; return A[((((Y * k + s) | 0) % n) * n) + (((X * k + s * 3) | 0) % n)]; }; let X = 0, Y = 0;
  const F = (o) => { const s = Math.round(o * 97) * 5; return G[((Y + s) % n) * n + ((X + s * 3) % n)]; };
  for (let l = 0; l < N; l++) {
    const B = l * px * 4; if (!LAYER[l]) { for (let i = 0; i < px; i++) { big[B + i * 4] = big[B + i * 4 + 1] = big[B + i * 4 + 2] = big[B + i * 4 + 3] = 128; } continue; }
    const { f, bump } = LAYER[l];
    for (Y = 0; Y < n; Y++) for (X = 0; X < n; X++) { const i = Y * n + X, o = f(X / n, Y / n, S, F); H[i] = o[0]; big[B + i * 4] = Math.max(0, Math.min(255, o[1] * 255)); big[B + i * 4 + 3] = Math.max(0, Math.min(255, o[2] * 255)); }
    const k = bump * 5 * hi * 12;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, dx = H[y * n + ((x + 1) % n)] - H[y * n + ((x + n - 1) % n)], dy = H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]; const a = -dx * k * 0.1, b = -dy * k * 0.1, q = 1 / Math.sqrt(1 + a * a + b * b); big[B + i * 4 + 1] = 127.5 + a * q * 127; big[B + i * 4 + 2] = 127.5 + b * q * 127; }
  }
  return big;
}
/** 片段着色器公用：采样、由导数求切线把细节法线贴到任意表面 */
export const DETAIL_GLSL = /* glsl */`
  uniform highp sampler2DArray tDet;
  vec4 det(vec2 uv, float layer){ return texture(tDet, vec3(uv, layer)); }
  vec3 bumpBy(vec3 N, vec3 P, vec2 uv, vec2 g){ vec3 q0 = dFdx(P), q1 = dFdy(P); vec2 a = dFdx(uv), b = dFdy(uv); vec3 u = cross(q1, N), w = cross(N, q0), T = u * a.x + w * b.x, B = u * a.y + w * b.y; float m = max(dot(T, T), dot(B, B)); return m < 1e-20 ? N : normalize(N - (T * g.x + B * g.y) * inversesqrt(m)); }`;
