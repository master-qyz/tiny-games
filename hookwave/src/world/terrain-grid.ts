// 岩体公用底座：噪声、岩层表、行列网格。参数曲面的几何与法线都从这里出，纯逻辑，Node 与 Worker 都能跑。
import { clamp, lerp, smooth, TAU } from '../core/math';
import { Rng } from '../core/rng';

// ───── 噪声 ─────
const PERM = new Uint8Array(1024), GX = new Float32Array(256), GZ = new Float32Array(256), G3 = new Float32Array(768);
{
  const r = new Rng(90210), a = Array.from({ length: 256 }, (_, i) => i); r.shuffle(a);
  for (let i = 0; i < 1024; i++) PERM[i] = a[i & 255]!;
  for (let i = 0; i < 256; i++) { const t = r.next() * TAU, y = r.next() * 2 - 1, q = Math.sqrt(1 - y * y); GX[i] = Math.cos(t); GZ[i] = Math.sin(t); G3[i * 3] = GX[i]! * q; G3[i * 3 + 1] = y; G3[i * 3 + 2] = GZ[i]! * q; }
}
/** 二维梯度噪声，约 -1..1 */
export function n2(x: number, z: number): number {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, X = xi & 255, Z = zi & 255;
  const a = PERM[X]! + Z, b = PERM[X + 1]! + Z, h0 = PERM[a]!, h1 = PERM[b]!, h2 = PERM[a + 1]!, h3 = PERM[b + 1]!;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const p = GX[h0]! * fx + GZ[h0]! * fz, q = GX[h1]! * (fx - 1) + GZ[h1]! * fz, r = GX[h2]! * fx + GZ[h2]! * (fz - 1), s = GX[h3]! * (fx - 1) + GZ[h3]! * (fz - 1);
  const m = p + (q - p) * u; return (m + (r + (s - r) * u - m) * v) * 1.5;
}
/** 三维梯度噪声，约 -1..1 */
export function n3(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), X = xi & 255, Y = yi & 255, Z = zi & 255;
  const g = (h: number, a: number, b: number, c: number) => { const k = h * 3; return G3[k]! * a + G3[k + 1]! * b + G3[k + 2]! * c; };
  const A = PERM[X]! + Y, B = PERM[X + 1]! + Y, a0 = PERM[A]! + Z, a1 = PERM[A + 1]! + Z, b0 = PERM[B]! + Z, b1 = PERM[B + 1]! + Z;
  const p = lerp(lerp(g(PERM[a0]!, fx, fy, fz), g(PERM[b0]!, fx - 1, fy, fz), u), lerp(g(PERM[a1]!, fx, fy - 1, fz), g(PERM[b1]!, fx - 1, fy - 1, fz), u), v);
  const q = lerp(lerp(g(PERM[a0 + 1]!, fx, fy, fz - 1), g(PERM[b0 + 1]!, fx - 1, fy, fz - 1), u), lerp(g(PERM[a1 + 1]!, fx, fy - 1, fz - 1), g(PERM[b1 + 1]!, fx - 1, fy - 1, fz - 1), u), v);
  return (p + (q - p) * w) * 1.6;
}
export function fbm(x: number, z: number, o: number, gain = 0.5): number { let s = 0, a = 1, t = 0; for (let i = 0; i < o; i++) { s += a * n2(x, z); t += a; a *= gain; const X = x * 1.63 - z * 1.17; z = x * 1.17 + z * 1.63 + 17.3; x = X + 5.1; } return s / t; }
/** 脊状噪声 0..1，1 为脊 */
export function ridge(x: number, z: number, o: number): number { let s = 0, a = 1, t = 0, w = 1; for (let i = 0; i < o; i++) { const v = 1 - Math.abs(n2(x, z)); s += a * v * v * w; t += a; w = clamp(v * 1.4); a *= 0.5; const X = x * 1.63 - z * 1.17; z = x * 1.17 + z * 1.63 + 9.7; x = X + 3.3; } return s / t; }

// ───── 岩体 ─────
export type MonoKind = 'tower' | 'slab' | 'spire' | 'blade' | 'arch' | 'sky' | 'columns' | 'crystals' | 'floe';
export interface Mono {
  kind: MonoKind; x: number; z: number; /** 底、顶 */ y0: number; y1: number; r: number; seed: number;
  /** 椭圆比（x/z）、朝向 */ ax?: number; rot?: number; /** 顶部水平偏移 */ lean?: [number, number];
  /** 方正度 0 圆 1 方 */ sq?: number; /** tower：顶部圆润程度；blade：倾角；sky：缘高 */ a?: number; /** 细节倍率 */ res?: number;
  /** tower 的剪影：直柱、蘑菇、叠歪的松饼、阶梯山、斜顶巨崖 */ form?: 'pillar' | 'mush' | 'cake' | 'butte' | 'cliff' | /** 石灰岩：海蚀拱、双尖峰（terrain-karst） */ 'karst' | 'horn';
  /** 覆盖岩性（见 CLS），冰拱用 1 */ cls?: number;
  /** 顶面平整处 [x, z, 半径, 高]；sky 的渡口台地另记在 pad */ flat?: [number, number, number, number]; pad?: [number, number, number, number];
}
export interface MonoMesh {
  pos: Float32Array; nor: Int8Array; /** 环境光遮蔽、草雪遮罩、特殊（裂隙/发光/潮痕）、类别 */ aux: Uint8Array;
  /** 三级细节的索引 */ idx: Uint32Array[]; /** 水线处的占地多边形 xz… */ foot: Float32Array[]; bound: [number, number, number, number];
  /** 行列数与顶缘所在行：植被沿列往下挂花瀑、在悬挑的顶上种树都靠它 */ grid?: [nu: number, nv: number, lip: number];
}
/** 浮空岛的草甸：相对缘高的起伏函数 */
export type SkyTop = (x: number, z: number) => number;
/** 顶点 aux.w：材质里按它选岩性。0 围岩 1 冰 2 晶体 3 柱状节理 4 浮岛根 */
export const CLS: Record<MonoKind, number> = { tower: 0, slab: 1, spire: 0, blade: 0, arch: 0, sky: 4, columns: 3, crystals: 2, floe: 1 };
export const flatten = (f: Mono['flat'], x: number, z: number, y: number) => { if (!f) return y; const d = Math.hypot(x - f[0], z - f[1]); return d > f[2] * 1.9 ? y : lerp(f[3], y, smooth(f[2], f[2] * 1.9, d)); };
/** 行列网格 → 网格体；wrap 首尾相接。法线由网格差分得来，细节层抽稀共用顶点次序 */
export function grid(nu: number, nv: number, wrap: boolean, f: (u: number, v: number, o: Float32Array) => void, cls: number, cap: boolean): Omit<MonoMesh, 'foot'> {
  const W = nu + 1, H = nv + 1, n = W * H, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), aux = new Uint8Array(n * 4), o = new Float32Array(6);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    if (wrap && i === nu) { pos.copyWithin(k * 3, j * W * 3, j * W * 3 + 3); aux.copyWithin(k * 4, j * W * 4, j * W * 4 + 4); continue; }
    o[3] = 1; o[4] = 0; o[5] = 0; f(i / nu, j / nv, o);
    pos[k * 3] = o[0]!; pos[k * 3 + 1] = o[1]!; pos[k * 3 + 2] = o[2]!;
    aux[k * 4] = clamp(o[3]!) * 255; aux[k * 4 + 1] = clamp(o[4]!) * 255; aux[k * 4 + 2] = clamp(o[5]!) * 255; aux[k * 4 + 3] = cls * 32;
  }
  let cx = 0, cy = 0, cz = 0; for (let k = 0; k < n; k++) { cx += pos[k * 3]!; cy += pos[k * 3 + 1]!; cz += pos[k * 3 + 2]!; } cx /= n; cy /= n; cz /= n;
  let br = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, il = wrap ? (i + nu - 1) % nu : Math.max(0, i - 1), ir = wrap ? (i + 1) % nu : Math.min(nu, i + 1), a = (j * W + il) * 3, b = (j * W + ir) * 3, c = (Math.max(0, j - 1) * W + i) * 3, d = (Math.min(nv, j + 1) * W + i) * 3;
    const ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!, vx = pos[d]! - pos[c]!, vy = pos[d + 1]! - pos[c + 1]!, vz = pos[d + 2]! - pos[c + 2]!;
    let x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, l = Math.hypot(x, y, z);
    if (cap && j === nv || l < 1e-7) { x = 0; y = 1; z = 0; l = 1; }
    nor[k * 4] = (x / l) * 127; nor[k * 4 + 1] = (y / l) * 127; nor[k * 4 + 2] = (z / l) * 127;
    br = Math.max(br, Math.hypot(pos[k * 3]! - cx, pos[k * 3 + 1]! - cy, pos[k * 3 + 2]! - cz));
  }
  const lod = (s: number) => { const a: number[] = []; for (let j = 0; j < nv; j += s) for (let i = 0; i < nu; i += s) { const p = j * W + i, q = p + s, r = p + s * W, t = r + s; a.push(p, r, q); if (!(cap && j + s >= nv)) a.push(q, r, t); } return new Uint32Array(a); };
  return { pos, nor, aux, idx: [lod(1), lod(2), lod(4)], bound: [cx, cy, cz, br] };
}
/** 一行顶点连成水线多边形 */
export const ringAt = (m: { pos: Float32Array }, nu: number, nv: number, y: number): Float32Array => {
  const W = nu + 1, out = new Float32Array(nu * 2);
  for (let i = 0; i < nu; i++) { let k = i; for (let j = 0; j < nv; j++) { k = j * W + i; if (m.pos[(k + W) * 3 + 1]! >= y) break; } out[i * 2] = m.pos[k * 3]!; out[i * 2 + 1] = m.pos[k * 3 + 2]!; }
  return out;
};
export const mul4 = (x: number) => Math.max(8, Math.round(x / 4) * 4);
/** 多边形化的外缘：崩解面是平的，棱角分明 */
export function facets(seed: number, n: number, jag: number): (th: number) => number {
  const r = new Rng(seed * 131 + 7), a: { d: number; x: number; z: number }[] = [];
  for (let i = 0; i < n; i++) { const t = ((i + r.range(-0.36, 0.36)) / n) * TAU; a.push({ d: r.range(1 - jag, 1 + jag * 0.4), x: Math.cos(t), z: Math.sin(t) }); }
  return (th) => { const c = Math.cos(th), s = Math.sin(th); let m = 1.5; for (const p of a) { const q = c * p.x + s * p.z; if (q > 0.05) m = Math.min(m, p.d / q); } return m; };
}

// ───── 岩层 ─────
/** 整片海共用一套水平岩层：几何的台阶、着色的色带查同一张表，所以隔着水道的两根石柱层层对得上。每 0.625 米一格，自 -40 米起 */
export const BED_Y0 = -40, BED_DY = 0.625, BED_N = 576;
export interface Bed { y: number; t: number; /** 软硬 0 凹 1 凸 */ h: number; /** 色号：0 浅 1 主 2 深，可为小数 */ c: number }
export const BEDS: Bed[] = [], BED_AT = new Uint8Array(BED_N);
{
  const r = new Rng(4242); let y = BED_Y0, k = 0;
  while (y < BED_Y0 + BED_N * BED_DY) { const m = k++ % 5, soft = m === 1 || m === 3, t = soft ? r.range(3.6, 5.4) : m === 2 ? r.range(4, 6) : r.range(5.6, 9); BEDS.push({ y, t, h: soft ? r.range(0, 0.3) : r.range(0.72, 1), c: soft ? r.range(0, 0.35) : m === 2 ? r.range(1.5, 2) : r.range(0.8, 1.25) }); y += t; }
  for (let i = 0, b = 0; i < BED_N; i++) { while (b + 1 < BEDS.length && BEDS[b + 1]!.y <= BED_Y0 + i * BED_DY) b++; BED_AT[i] = b; }
}
export const BED_IX = (y: number): number => BED_AT[clamp(Math.floor((y - BED_Y0) / BED_DY), 0, BED_N - 1)]!, bedAt = (y: number): Bed => BEDS[BED_IX(y)]!;
/** 岩层在竖直方向的进出，约 -1..1：硬层鼓成圆唇，软层往里缩 */
export function ledge(y: number): number { const b = bedAt(y), f = clamp((y - b.y) / b.t), q = 2 * f - 1; return b.h > 0.5 ? (0.35 + 0.65 * (1 - q * q * q * q)) * b.h : -(0.75 - 0.5 * b.h) * (1 - 0.35 * q * q); }
/** 风暴岬的岩层倾角（每米水平位移下降多少），着色那边的层理倾斜取同一个数 */
export const DIP: readonly [number, number] = [0.24, 0.13];
