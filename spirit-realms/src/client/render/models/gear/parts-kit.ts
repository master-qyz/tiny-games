/** 灵刃工具：刃沿一条中线铺开，线条贴着刃面走。坐标同兵器：握把在原点，+y 指向刃尖，+z 为刃口，x 为扁平面 */
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { col, loft, type PutOpt, type Rig, type V3 } from './mesh';

/** [沿中线 0..1, 横向(以半宽为 1，正=刃口侧 负=背侧)] */
export type TS = [number, number];
/** 刃片一行：[沿中线, 刃侧宽, 背侧宽, 厚比] */
export type Row = [number, number, number, number?];
export type Hue = string | string[] | ((t: number, s: number) => Color);
const PI = Math.PI, tc = new Color(), up = Math.max, lo = Math.min;
/** 沿 0..1 的多段渐变 */
export const ramp = (c: string[], t: number, out = tc) => { const n = c.length - 1, x = lo(1, up(0, t)) * n, i = lo(n - 1, Math.floor(x)); return n ? out.lerpColors(col(c[i]), col(c[i + 1]), x - i) : out.copy(col(c[0])); };
/** 软边叶形包络：a 起始宽，p 最宽处 */
export const env = (t: number, a = 0.5, p = 0.4, e = 0.8) => t < p ? a + (1 - a) * Math.sin((t / p) * PI / 2) : Math.cos(((t - p) / (1 - p)) * PI / 2) ** e;

/** 中线：mid 为 [z, y] 控制点；W 半宽，H 半厚，back 背侧相对刃侧的宽窄 */
export class Spine {
  private q: [number, number, number, number][] = []; L = 0; /** 是否弯曲：弯的刃片放样时自动加密 */ curl = false;
  constructor(mid: TS[], public W: number, public H: number, public back = 1, n = 48) {
    const P = (i: number) => mid[lo(mid.length - 1, up(0, i))], raw: TS[] = [], m = mid.length - 1;
    for (let k = 0; k <= n * 4; k++) { const u = (k / (n * 4)) * m, i = lo(m - 1, Math.floor(u)), f = u - i, [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], cr = (j: 0 | 1) => m < 2 ? b[j] + (c[j] - b[j]) * f : 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f ** 3); raw.push([cr(0), cr(1)]); }
    const acc = [0]; for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1])); this.L = acc[acc.length - 1];
    for (let k = 0, j = 0; k <= n; k++) { const l = (k / n) * this.L; while (j < acc.length - 2 && acc[j + 1] < l) j++; const f = (l - acc[j]) / up(1e-9, acc[j + 1] - acc[j]), A = raw[j], B = raw[j + 1], d = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; this.q.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, (B[0] - A[0]) / d, (B[1] - A[1]) / d]); }
    this.curl = this.q.some(a => a[2] * this.q[0][2] + a[3] * this.q[0][3] < 0.97);
  }
  /** 同一中线，放宽 k 倍 */
  wide(k: number) { const o = new Spine([[0, 0], [0, 1]], this.W * k, this.H, this.back, 1); o.q = this.q; o.L = this.L; o.curl = this.curl; return o; }
  private g(t: number) { const n = this.q.length - 1, x = lo(1, up(0, t)) * n, i = lo(n - 1, Math.floor(x)), f = x - i, a = this.q[i], b = this.q[i + 1]; return [0, 1, 2, 3].map(k => a[k] + (b[k] - a[k]) * f); }
  /** 曲线坐标 → 世界；t 越界时沿端点切线外推 */
  p(t: number, s = 0, x = 0): V3 { const [z, y, dz, dy] = this.g(t), w = s * this.W * (s < 0 ? this.back : 1), e = (t > 1 ? t - 1 : t < 0 ? t : 0) * this.L; return [x, y + dy * e - dz * w, z + dz * e + dy * w]; }
  /** 切线倾角(绕 x) */
  a(t: number) { const [, , dz, dy] = this.g(t); return Math.atan2(dz, dy); }
  /** 局部坐标系：+y 顺着中线，+z 朝刃口 */
  at(b: Rig, t: number, s: number, f: () => void, turn = 0, x = 0) { b.at(this.p(t, s, x), [this.a(t) + turn, 0, 0], undefined, f); }
  /** 由某点岔出的小中线(叶、火舌、鳍)：len 长，turn 岔角(正=朝刃口)，bend 再弯多少 */
  twig(t: number, s: number, len: number, turn: number, bend: number, W: number, H = this.H * 0.7) { if (this.W < 0) { turn = -turn; bend = -bend; } const [, y, z] = this.p(t, s), a = this.a(t) + turn, k = (q: number): TS => { const r = a + bend * q; return [z + Math.sin(r) * len * q, y + Math.cos(r) * len * q]; }; return new Spine([k(0), k(0.34), k(0.68), k(1)], W, H, 1, 20); }
}

export interface SkinOpt extends PutOpt { /** 刃口色 */ rim?: string; /** 斜面占半宽几成，1=菱形截面 */ bev?: number; /** 菱形截面的脊落在哪(横向坐标)，缺省居中 */ ridge?: number }
/** 刃片：带斜面的扁六角截面沿中线放样 */
export function strip(b: Rig, S: Spine, rows: Row[], c: Hue, o: SkinOpt = {}) {
  if (S.curl) rows = rows.flatMap((r, i) => { const n = rows[i + 1], k = n ? Math.ceil((n[0] - r[0]) / 0.13) : 1; return k < 2 ? [r] : Array.from({ length: k }, (_, j): Row => { const q = j / k; return [0, 1, 2, 3].map(m => (r[m] ?? 1) + ((n[m] ?? 1) - (r[m] ?? 1)) * q) as Row; }); });
  const bev = o.bev ?? 0.45, dia = bev > 0.98, pos: number[] = [], cs: Color[] = [], C = (t: number, s: number) => typeof c === 'function' ? c(t, s).clone() : ramp(typeof c === 'string' ? [c] : c, t).clone(), rim = o.rim ? col(o.rim) : null;
  const R = rows.map(([t, f, k, h = 1]) => { const w = (f + k) / 2, m = (f - k) / 2, H = S.H * h * lo(1, w * 2.6), i = dia ? 0 : w * (1 - bev), e = (s: number, x: number, r: boolean): [V3, Color] => [S.p(t, s, x), r && rim ? rim : C(t, s)]; return dia ? [e(f, 0, true), e(o.ridge ?? m, H, false), e(-k, 0, true), e(o.ridge ?? m, -H, false)] : [e(f, 0, true), e(m + i, H, false), e(m - i, H, false), e(-k, 0, true), e(m - i, -H, false), e(m + i, -H, false)]; });
  const tri = (...v: [V3, Color][]) => { for (const [p, q] of v) { pos.push(...p); cs.push(q); } }, n = R[0].length;
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < n; j++) { const A = R[i][j], B = R[i][(j + 1) % n], D = R[i + 1][j], E = R[i + 1][(j + 1) % n]; tri(A, D, B); tri(B, D, E); }
  for (const [r, f] of [[R[0], 1], [R[R.length - 1], -1]] as const) for (let j = 1; j < n - 1; j++) f > 0 ? tri(r[0], r[j], r[j + 1]) : tri(r[0], r[j + 1], r[j]);
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); b.put(g, (_x, _y, _z, i) => cs[i], o);
}
/** 线：叶脉、裂纹、雷纹、星线。宽 w(米)，两面都露头；taper 末端收细 */
export function line(b: Rig, S: Spine, pts: TS[], w: number, c: Hue, o: PutOpt & { h?: number; taper?: number } = {}) {
  const P = pts.map(q => S.p(...q)), n = P.length, h = o.h ?? S.H * 1.2, C = typeof c === 'function' ? pts.map(q => c(...q).clone()) : null, rings = P.map((p, i): V3[] => { const a = P[up(0, i - 1)], d = P[lo(n - 1, i + 1)], dy = d[1] - a[1], dz = d[2] - a[2], l = Math.hypot(dy, dz) || 1, k = 1 - (o.taper ?? 0.7) * (i / (n - 1)), q = Math.abs(w) * k; return [[0, p[1] - dz / l * q, p[2] + dy / l * q], [h * (0.55 + 0.45 * k), p[1], p[2]], [0, p[1] + dz / l * q, p[2] - dy / l * q], [-h * (0.55 + 0.45 * k), p[1], p[2]]]; });
  b.put(loft(rings, true, false), C ? (_x, _y, _z, i) => C[lo(n - 1, Math.floor(i / 4))] : c as string | string[], { flat: true, ...o });
}
/** 垂饰：始终受重力下垂 */
export const dangle = (b: Rig, p: V3, f: () => void) => b.bone('dangle#' + b.bones.length, p, [PI, 0, 0], f);
/** 云头轮廓：三瓣相连，半宽 w、高 h，左右对称 */
export const cloud = (w: number, h: number, n = 26): TS[] => { const C = [[-0.6, -0.06, 0.4], [0.6, -0.06, 0.4], [0, 0.36, 0.5], [0, -0.1, 0.32]]; return Array.from({ length: n }, (_, i) => { const a = (i / n) * PI * 2 - PI / 2, u = Math.cos(a), v = Math.sin(a) * 0.72, y0 = 0.04; let r = 0; for (const [x, y, q] of C) { const A = u * u + v * v, B = u * x + v * (y - y0), D = B * B - A * (x * x + (y - y0) ** 2 - q * q); if (D > 0) r = up(r, (B + Math.sqrt(D)) / A); } return [u * r * w, (y0 + v * r) * h] as TS; }); };
