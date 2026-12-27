/** 头面：按"侧面轮廓线 × 半宽线 × 截面方圆"放样，再压出眼窝、鼻、唇、颊；发根椭球供头发/帽饰贴附 */
import { Matrix4 } from 'three';
import type { Geo, V3 } from '../gear/mesh';
import { gs, lut, memo, mesh, norms, st } from './sdf';

/** 下巴高度；以下 h 均为相对下巴的高度 */
export const CH = 1.42;
const W = lut([[0, 0.008], [0.005, 0.0165], [0.013, 0.0272], [0.024, 0.0405], [0.037, 0.0555], [0.052, 0.0708], [0.07, 0.0832], [0.092, 0.0898], [0.115, 0.0932], [0.145, 0.0955], [0.175, 0.0955], [0.205, 0.089], [0.235, 0.071], [0.258, 0.044], [0.272, 0.01]]);
const F = lut([[0, 0.062], [0.006, 0.0715], [0.016, 0.0765], [0.026, 0.0762], [0.034, 0.0768], [0.048, 0.0805], [0.062, 0.0822], [0.08, 0.0822], [0.1, 0.0812], [0.118, 0.0815], [0.138, 0.086], [0.16, 0.0885], [0.185, 0.087], [0.212, 0.076], [0.238, 0.056], [0.26, 0.028], [0.272, 0.002]]);
const B = lut([[0, 0.05], [0.01, 0.036], [0.024, 0.014], [0.04, -0.016], [0.056, -0.044], [0.075, -0.068], [0.1, -0.086], [0.14, -0.1], [0.18, -0.101], [0.215, -0.088], [0.245, -0.062], [0.262, -0.036], [0.272, -0.016]]);
const M = lut([[0, 0.058], [0.012, 0.05], [0.028, 0.036], [0.045, 0.02], [0.065, 0.006], [0.09, -0.004], [0.13, -0.008], [0.272, -0.008]]);
const E = lut([[0, 1], [0.02, 0.97], [0.05, 0.92], [0.09, 0.87], [0.14, 0.85], [0.18, 0.88], [0.23, 0.96], [0.272, 1]]);
const NOSE = lut([[0.056, 0], [0.0635, 0.0028], [0.069, 0.0082], [0.0738, 0.01], [0.082, 0.0072], [0.093, 0.0044], [0.108, 0.0024], [0.125, 0.0008], [0.135, 0]]);
export const EYE_X = 0.0425, EYE_H = 0.103;
/** 头面点：a 方位(0 正前，+ 左侧)，h 高度；d=0 去掉五官起伏（取柔和法线用） */
export function headS(a: number, h: number, d = 1): V3 {
  const s = Math.sin(a), c = Math.cos(a), e = E(h), w = W(h), zm = M(h), x = w * Math.sign(s) * Math.abs(s) ** e; let z: number;
  if (c >= 0) z = zm + (F(h) - zm) * c ** e; else z = zm + (B(h) - zm) * -c;
  let X = x; if (d && c > 0) { const ax = Math.abs(x), n = Math.max(0, NOSE(h)); z += d * n * gs(x, 0.0058 + 0.4 * Math.max(0, n - 0.004) * (h < 0.0775 ? 1 : 0.35));
    z -= d * 0.0058 * gs(ax - 0.041, 0.024) * gs(h - 0.105, 0.021); const ck = gs(ax - 0.052, 0.026) * gs(h - 0.06, 0.022); z += d * 0.0042 * ck; X += d * Math.sign(x) * 0.0028 * ck;
    z += d * gs(x, 0.0125) * (0.0016 * gs(h - 0.0355, 0.005) + 0.0018 * gs(h - 0.047, 0.0048) - 0.001 * gs(h - 0.0415, 0.0025)) - d * 0.0008 * gs(x, 0.014) * gs(h - 0.026, 0.006); }
  return [X, CH + h, z];
}
/** 头面外扩 o 米 */
export const headO = (a: number, h: number, o: number): V3 => { const p = headS(a, h, 0), n = headN(a, h, 0); return [p[0] + n[0] * o, p[1] + n[1] * o, p[2] + n[2] * o]; };
const headN = (a: number, h: number, d: number): V3 => { const p = headS(a - 0.03, h, d), q = headS(a + 0.03, h, d), r = headS(a, Math.max(0, h - 0.004), d), t = headS(a, Math.min(0.272, h + 0.004), d), ux = q[0] - p[0], uz = q[2] - p[2], uy = q[1] - p[1], vx = t[0] - r[0], vy = t[1] - r[1], vz = t[2] - r[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
/** 五官贴图覆盖的范围：|x|≤FX，h∈[FY0,FY1] */
export const FX = 0.08, FY0 = 0.016, FY1 = 0.164;
const HS = [0, 0.003, 0.008, 0.014, 0.022, 0.031, 0.0415, 0.048, 0.056, 0.0645, 0.07, 0.0755, 0.084, 0.096, 0.111, 0.13, 0.15, 0.172, 0.198, 0.23];
/** 正脸（带贴图坐标；法线向平滑头型靠拢，明暗干净）；侧后与下颌底 */
export const faceGeo = () => memo('face', makeFace);
function makeFace(): { front: Geo; back: Geo } {
  const nu = 24, A = 1.72, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], ao: number[] = [];
  for (const h of HS) for (let i = 0; i <= nu; i++) { const t = (i / nu) * 2 - 1, a = A * Math.sign(t) * Math.abs(t) ** 1.35, p = headS(a, h), n = headN(a, h, 1), m = headN(a, h, 0), s: V3 = [p[0] / 0.0085, (h - 0.13) / (h < 0.13 ? 0.034 : 0.016), (p[2] + 0.012) / 0.0085], sl = Math.hypot(...s), under = 0.45 * st(0.006, 0, h), q = 0.82 * (1 - under); pos.push(...p); const v = [0, 1, 2].map(i => n[i] * 0.1 + m[i] * (0.08 + 0.6 * under) + s[i] / sl * q), l = Math.hypot(...v); nor.push(v[0] / l, v[1] / l, v[2] / l); uv.push(0.5 + p[0] / (2 * FX), (FY1 - h) / (FY1 - FY0)); ao.push(1 - 0.42 * st(0.007, 0, h) - 0.12 * st(0.02, 0.004, h) - 0.42 * st(0.122, 0.175, h)); }
  const w = nu + 1; for (let j = 0; j < HS.length - 1; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, c, b, d, c); }
  const P2: number[] = [], I2: number[] = [], A2: number[] = [], HB = [0, 0.007, 0.017, 0.031, 0.05, 0.075, 0.105, 0.14], nb = 12, w2 = nb + 1; for (const h of HB) for (let i = 0; i <= nb; i++) { const p = headS(A + (i / nb) * (Math.PI * 2 - 2 * A), h); P2.push(...p); A2.push(0.42 + 0.3 * st(0.05, -0.02, Math.abs(p[2])) * 0); }
  for (let j = 0; j < HB.length - 1; j++) for (let i = 0; i < nb; i++) { const a = j * w2 + i, b = a + 1, c = a + w2, d = c + 1; I2.push(a, b, c, b, d, c); } const o = P2.length / 3; P2.push(0, CH - 0.0005, 0.058); A2.push(0.45); for (let i = 0; i < nb; i++) I2.push(o, i + 1, i);
  return { front: mesh(pos, nor, idx, ao, uv), back: mesh(P2, norms(P2, I2), I2, A2) };
}
/** 耳：外轮廓 → 耳轮 → 耳甲 */
export const earGeo = (s: 1 | -1) => memo('ear' + s, () => makeEar(s));
function makeEar(s: 1 | -1): Geo {
  const n = 12, R: [number, number, number][] = [[1.0, -0.006, 0.6], [1.03, 0.007, 0.92], [0.84, 0.0105, 0.95], [0.62, 0.004, 0.35], [0.2, 0.0025, 0.25]], pos: number[] = [], idx: number[] = [], ao: number[] = [];
  for (const [k, o, c] of R) for (let j = 0; j < n; j++) { const t = (j / n) * Math.PI * 2, sy = Math.sin(t), cx = Math.cos(t), y = sy * (sy > 0 ? 0.0215 : 0.0245) * k, z = cx * 0.0135 * k * (1 + 0.18 * sy) - 0.004 * sy; pos.push(s * (0.0905 + o + (z < 0 ? -z * 0.55 : 0) * (k > 0.7 ? 1 : 0.7)), CH + 0.104 + y, -0.017 + z); ao.push(c); }
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); } const l = (R.length - 1) * n; for (let j = 1; j < n - 1; j++) idx.push(l, l + j + 1, l + j); if (s < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
  const N = norms(pos, idx); let q = 0; for (let i = 0; i < n; i++) q += N[(n + i) * 3] * s; if (q < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i]; return mesh(pos, N, idx, ao);
}
/** 发根椭球 */
export const EC: V3 = [0, 1.565, -0.007], ER: V3 = [0.0965, 0.127, 0.0955];
export const scalp = (az: number, el: number, o = 0): V3 => { const c = Math.cos(el); return [EC[0] + Math.sin(az) * c * (ER[0] + o), EC[1] + Math.sin(el) * (ER[1] + o), EC[2] + Math.cos(az) * c * (ER[2] + o)]; };
export const scalpN = (az: number, el: number): V3 => { const c = Math.cos(el), x = Math.sin(az) * c / ER[0], y = Math.sin(el) / ER[1], z = Math.cos(az) * c / ER[2], l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
/** 旧帽饰按旧头型坐标书写，整体收小套到新头上 */
export const HAT = new Matrix4().makeScale(0.715, 0.78, 0.73).setPosition(0, 1.565 - 1.548 * 0.78 + 0.004, -0.007 - 0.004 * 0.73);
