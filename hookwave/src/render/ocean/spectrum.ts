// 海浪频谱（纯逻辑，不依赖 three）：JONSWAP + TMA 浅水修正 + 方向展宽 + 短波抑制。
// JS 与 GLSL 并排放在同一文件里，两边必须逐项相同，否则船会浮在错误的高度上。
import { hash2 } from '../../core/rng';
import { TAU, clamp } from '../../core/math';

export const G = 9.81;
/** 所有频率量化到 2π/PERIOD 的整数倍，相位时间取 uTime % PERIOD，长时间运行不丢精度 */
export const PERIOD = 200, DW = TAU / PERIOD;
/** 级联边长互质且各自旋转，瓦片格线永不重合；第一级联在所有画质下相同，CPU 才能只算它的低频 */
export const CASC_L = [281, 44.7, 8.1] as const, CASC_ROT = [0.21, 1.13, 2.47] as const;

export interface SpecParams { alpha: number; wp: number; dirX: number; dirZ: number; depth: number; short: number; gain: number; wind: number }
export function specParams(wind: number, dir: number, depth: number, mirror: number): SpecParams {
  const u = Math.max(0.5, wind), fetch = Math.min(110e3, 3500 * Math.pow(u / 5, 2.5)); // 礁湖吹程短、外海吹程长
  return {
    alpha: 0.076 * Math.pow((u * u) / (fetch * G), 0.22), wp: 22 * Math.cbrt((G * G) / (u * fetch)),
    dirX: -Math.sin(dir), dirZ: -Math.cos(dir), depth: Math.max(4, depth),
    short: 0.018 + mirror * 0.5, gain: 1 - mirror * 0.72, wind: u,
  };
}
/** 角频率 ω(k)，含水深，已量化；返回整数倍数 */
export const omegaN = (k: number, depth: number) => Math.max(1, Math.round(Math.sqrt(G * k * Math.tanh(Math.min(20, k * depth))) / DW));
/** 方向谱密度 S(kx,kz)，单位 m^4；∫S dk² = 波高方差 */
export function specDensity(kx: number, kz: number, p: SpecParams): number {
  const k = Math.sqrt(kx * kx + kz * kz); if (k < 1e-4) return 0;
  const w = Math.sqrt(G * k), r = w / p.wp, sg = r > 1 ? 0.09 : 0.07, g = Math.exp(-((r - 1) * (r - 1)) / (2 * sg * sg));
  let s = (p.alpha * G * G) / Math.pow(w, 5) * Math.exp(-1.25 / (r * r * r * r)) * Math.pow(3.3, g);
  const wh = w * Math.sqrt(p.depth / G); s *= wh < 1 ? 0.5 * wh * wh : wh < 2 ? 1 - 0.5 * (2 - wh) * (2 - wh) : 1;
  const sp = clamp(9 * Math.pow(r, r > 1 ? -1.3 : 4), 0.6, 9), c = (kx * p.dirX + kz * p.dirZ) / k;
  const D = Math.sqrt(sp + 0.27) * 0.2820948 * Math.pow(Math.max(0, 0.5 + 0.5 * c), sp) * 0.93 + 0.07 / TAU; // 少量各向同性，让小浪活起来
  return s * (G / (2 * w * k)) * D * Math.exp(-(k * p.short) * (k * p.short)) * p.gain * p.gain;
}
export const GLSL_SPEC = /* glsl */ `
uniform vec4 uSpA, uSpB; // alpha wp dirX dirZ | depth short gain
float specDensity(vec2 kv) {
  float k = length(kv); if (k < 1e-4) return 0.0;
  float w = sqrt(9.81 * k), r = w / uSpA.y, sg = r > 1.0 ? 0.09 : 0.07, g = exp(-((r - 1.0) * (r - 1.0)) / (2.0 * sg * sg));
  float s = uSpA.x * 96.2361 / pow(w, 5.0) * exp(-1.25 / (r * r * r * r)) * pow(3.3, g);
  float wh = w * sqrt(uSpB.x / 9.81); s *= wh < 1.0 ? 0.5 * wh * wh : wh < 2.0 ? 1.0 - 0.5 * (2.0 - wh) * (2.0 - wh) : 1.0;
  float sp = clamp(9.0 * pow(r, r > 1.0 ? -1.3 : 4.0), 0.6, 9.0), c = dot(kv, uSpA.zw) / k;
  float D = sqrt(sp + 0.27) * 0.2820948 * pow(max(0.0, 0.5 + 0.5 * c), sp) * 0.93 + 0.07 / 6.2831853;
  return s * (9.81 / (2.0 * w * k)) * D * exp(-(k * uSpB.y) * (k * uSpB.y)) * uSpB.z * uSpB.z;
}`;
/** 波矢下标 → 一对标准正态数；与画质无关，低频模态处处相同 */
export function gaussAt(nx: number, nz: number, c: number): [number, number] {
  const a = Math.sqrt(-2 * Math.log(1 - 0.999999 * hash2(nx, nz, 911 + c * 17))), b = TAU * hash2(nx, nz, 4177 + c * 29);
  return [a * Math.cos(b), a * Math.sin(b)];
}
/** 每级联负责的波数区间：上一级联奈奎斯特的 0.9 倍处交接 */
export function cascadeBands(n: number, count: number): [number, number][] {
  const out: [number, number][] = []; let lo = 0;
  for (let i = 0; i < count; i++) { const hi = i === count - 1 ? 1e6 : (Math.PI * n * 0.9) / CASC_L[i]!; out.push([lo, hi]); lo = hi; }
  return out;
}
const ACC = new Float64Array(73);
/** 尺度 ≥ w_i = 2^(i-5) 米之下、纹理表达不了的坡度方差表：远处法线细节折算成粗糙度，高光才不闪 */
export function slopeVariance(p: SpecParams, out: Float32Array): void {
  const N = 72, k0 = 0.02, k1 = 420, dl = Math.log(k1 / k0) / N, acc = ACC; let s = 0;
  for (let i = N; i >= 0; i--) { const k = k0 * Math.exp(i * dl); let d = 0; for (let j = 0; j < 8; j++) { const a = (j / 8) * TAU + 0.2; d += specDensity(k * Math.cos(a), k * Math.sin(a), p); } s += (d / 8) * TAU * k * k * k * k * dl; acc[i] = s; }
  for (let i = 0; i < out.length; i++) { const k = Math.PI / Math.pow(2, i - 5) * 0.8, x = clamp(Math.log(k / k0) / dl, 0, N), j = Math.min(N - 1, Math.floor(x)); out[i] = acc[j]! + (acc[j + 1]! - acc[j]!) * (x - j); }
}

/** CPU 侧：第一级联最低 M×M 模态，R² 网格逆变换。Dx、Dz 打包成一个复数场，Dy 单独一个 */
export class CpuWaves {
  static readonly M = 40; static readonly R = 64;
  private hr = new Float64Array(CpuWaves.M ** 2); private hi = new Float64Array(CpuWaves.M ** 2); private om = new Float64Array(CpuWaves.M ** 2);
  private kx = new Float64Array(CpuWaves.M ** 2); private kz = new Float64Array(CpuWaves.M ** 2); private kl = new Float64Array(CpuWaves.M ** 2); // 波矢只算一次，逐帧不再开方也不产生垃圾
  private a = new Float64Array(CpuWaves.R ** 2 * 2); private b = new Float64Array(CpuWaves.R ** 2 * 2);
  private cs = new Float64Array(CpuWaves.R); private rev = new Uint8Array(CpuWaves.R); private ga = new Float64Array(CpuWaves.M ** 2 * 2);
  /** 位移场：xyz 交错 */
  readonly d = new Float32Array(CpuWaves.R ** 2 * 3);
  constructor() {
    const { M, R } = CpuWaves;
    for (let i = 0; i < R; i++) { this.cs[i] = Math.cos((TAU * i) / R); let r = 0; for (let b = 0; b < 6; b++) if (i & (1 << b)) r |= 32 >> b; this.rev[i] = r; }
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const g = gaussAt(i - M / 2, j - M / 2, 0), q = (j * M + i) * 2; this.ga[q] = g[0]; this.ga[q + 1] = g[1]; }
    const L = CASC_L[0], c = Math.cos(CASC_ROT[0]), s = Math.sin(CASC_ROT[0]); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const q = j * M + i, kx = (TAU * (i - M / 2)) / L, kz = (TAU * (j - M / 2)) / L; this.kx[q] = c * kx - s * kz; this.kz[q] = s * kx + c * kz; this.kl[q] = Math.hypot(this.kx[q]!, this.kz[q]!); }
  }
  setParams(p: SpecParams, hiBand: number) {
    const { M } = CpuWaves, dk = TAU / CASC_L[0];
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const q = j * M + i, k = this.kl[q]!, a = i && j && k < hiBand ? 0.5 * dk * Math.sqrt(specDensity(this.kx[q]!, this.kz[q]!, p)) : 0;
      this.hr[q] = this.ga[q * 2]! * a; this.hi[q] = this.ga[q * 2 + 1]! * a; this.om[q] = k > 0 ? omegaN(k, p.depth) : 0;
    }
  }
  step(t: number, chop: number) {
    const { M, R } = CpuWaves, a = this.a, b = this.b, tt = (t % PERIOD) / PERIOD; a.fill(0); b.fill(0);
    for (let j = 1; j < M; j++) for (let i = 1; i < M; i++) {
      const q = j * M + i, m = (M - j) * M + (M - i), ph = TAU * ((this.om[q]! * tt) % 1), c = Math.cos(ph), s = Math.sin(ph);
      const r0 = this.hr[q]!, i0 = this.hi[q]!, r1 = this.hr[m]!, i1 = -this.hi[m]!;
      const re = r0 * c + i0 * s + r1 * c - i1 * s, im = i0 * c - r0 * s + i1 * c + r1 * s;
      const k = this.kl[q]! || 1, ux = this.kx[q]! / k, uz = this.kz[q]! / k;
      const w = (((j - M / 2 + R) % R) * R + ((i - M / 2 + R) % R)) * 2;
      a[w] = -uz * re - ux * im; a[w + 1] = ux * re - uz * im; b[w] = re; b[w + 1] = im;
    }
    for (const x of [a, b]) { for (let j = 0; j < R; j++) if (j <= M / 2 || j >= R - M / 2) this.fft(x, j * R, 1); for (let i = 0; i < R; i++) this.fft(x, i, R); }
    for (let i = 0, d = this.d; i < R * R; i++) { d[i * 3] = a[i * 2]! * chop; d[i * 3 + 1] = b[i * 2]!; d[i * 3 + 2] = a[i * 2 + 1]! * chop; }
  }
  private fft(x: Float64Array, off: number, st: number) {
    const { R } = CpuWaves, cs = this.cs, rev = this.rev;
    for (let i = 0; i < R; i++) { const j = rev[i]!; if (j > i) { const p = (off + i * st) * 2, q = (off + j * st) * 2, a = x[p]!, b = x[p + 1]!; x[p] = x[q]!; x[p + 1] = x[q + 1]!; x[q] = a; x[q + 1] = b; } }
    for (let h = 1; h < R; h <<= 1) { const step = R / (2 * h);
      for (let k = 0; k < h; k++) { const c = cs[k * step]!, s = cs[(k * step + R * 3 / 4) % R]!;
        for (let i = k; i < R; i += 2 * h) { const p = (off + i * st) * 2, q = (off + (i + h) * st) * 2, re = x[q]! * c - x[q + 1]! * s, im = x[q]! * s + x[q + 1]! * c; x[q] = x[p]! - re; x[q + 1] = x[p + 1]! - im; x[p]! += re; x[p + 1]! += im; } } }
  }
  /** 三次卷积取样（最短波只有 4 个采样点，双线性会削掉三成波高） */
  sample(px: number, pz: number, out: { x: number; y: number; z: number }) {
    const R = 64, L = CASC_L[0], c = COS0, s = SIN0, d = this.d;
    const u = ((c * px + s * pz) / L) * R, v = ((-s * px + c * pz) / L) * R, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv;
    let X = 0, Y = 0, Z = 0; // 一帧要问上千次：横向四个权重与下标先算好，边长是二的幂，取余用按位与
    const w0 = cr(0, fu), w1 = cr(1, fu), w2 = cr(2, fu), w3 = cr(3, fu), q0 = ((iu - 1) & 63) * 3, q1 = (iu & 63) * 3, q2 = ((iu + 1) & 63) * 3, q3 = ((iu + 2) & 63) * 3;
    for (let j = 0; j < 4; j++) { const wj = cr(j, fv), row = ((iv + j - 1) & 63) * R * 3, a = row + q0, b = row + q1, e = row + q2, f = row + q3, A = wj * w0, B = wj * w1, E = wj * w2, F = wj * w3;
      X += A * d[a]! + B * d[b]! + E * d[e]! + F * d[f]!; Y += A * d[a + 1]! + B * d[b + 1]! + E * d[e + 1]! + F * d[f + 1]!; Z += A * d[a + 2]! + B * d[b + 2]! + E * d[e + 2]! + F * d[f + 2]!; }
    out.x = X; out.y = Y; out.z = Z;
  }
}
const COS0 = Math.cos(CASC_ROT[0]), SIN0 = Math.sin(CASC_ROT[0]);
const cr = (i: number, f: number) => i === 0 ? f * (-0.5 + f * (1 - 0.5 * f)) : i === 1 ? 1 + f * f * (-2.5 + 1.5 * f) : i === 2 ? f * (0.5 + f * (2 - 1.5 * f)) : f * f * (-0.5 + 0.5 * f);
