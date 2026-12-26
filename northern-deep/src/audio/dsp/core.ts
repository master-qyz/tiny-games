// 合成基元。纯数值，可在 Worker、主线程分片、Node 里跑。
// 长循环一律用 chunks 分块并 yield：没有 Worker 时靠它把活切碎，不卡主线程。
export const TAU = 6.283185307179586;
export type Gen<T = void> = Generator<void, T, void>;
/** loop 为循环起止秒；midi 为采样的原始音高 */
export interface Sample { sr: number; ch: Float32Array[]; loop?: [number, number]; midi?: number }
export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export const db = (d: number) => Math.pow(10, d / 20);
export const cl = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const buf = (sec: number, sr: number) => new Float32Array(Math.max(8, Math.ceil(sec * sr)));

export class Rand {
  s: number;
  constructor(seed = 1) { this.s = (Math.imul(seed | 0, 2654435761) ^ 0x5bd1e995) | 0 || 1; for (let i = 0; i < 4; i++) this.bi(); }
  bi() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x; return x / 2147483648; }
  uni() { return this.bi() * 0.5 + 0.5; }
  range(a: number, b: number) { return a + (b - a) * this.uni(); }
}
export function* chunks(n: number, f: (a: number, b: number) => void, step = 8192): Gen { for (let i = 0; i < n; i += step) { f(i, Math.min(n, i + step)); yield; } }

export type BqType = 'lp' | 'hp' | 'bp' | 'pk' | 'hs' | 'ls';
export class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0; z1 = 0; z2 = 0;
  constructor(t: BqType, f: number, sr: number, q = 0.707, g = 0) { this.set(t, f, sr, q, g); }
  set(t: BqType, f: number, sr: number, q = 0.707, g = 0) {
    const w = TAU * cl(f, 5, sr * 0.48) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, g / 40); let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    if (t === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (t === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (t === 'bp') { b0 = al; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (t === 'pk') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    else { const r = 2 * Math.sqrt(A) * al, S = t === 'hs' ? 1 : -1; b0 = A * (A + 1 + S * (A - 1) * c + r); b1 = -S * 2 * A * (A - 1 + S * (A + 1) * c); b2 = A * (A + 1 + S * (A - 1) * c - r); a0 = A + 1 - S * (A - 1) * c + r; a1 = S * 2 * (A - 1 - S * (A + 1) * c); a2 = A + 1 - S * (A - 1) * c - r; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0; return this;
  }
  p(x: number) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; }
}
/** 梯形积分状态变量滤波，扫频不炸 */
export class Svf {
  g = 0; k = 1; h = 0; s1 = 0; s2 = 0; lp = 0; bp = 0; hp = 0;
  constructor(private sr: number) {}
  set(f: number, q: number) { this.g = Math.tan(Math.PI * cl(f, 5, this.sr * 0.47) / this.sr); this.k = 1 / q; this.h = 1 / (1 + this.g * (this.g + this.k)); return this; }
  p(x: number) { const v1 = this.h * (this.s1 + this.g * (x - this.s2)), v2 = this.s2 + this.g * v1; this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2; this.lp = v2; this.bp = v1 * this.k; this.hp = x - this.k * v1 - v2; return v2; }
}
export const filt = (o: Float32Array, t: BqType, f: number, sr: number, q = 0.707, g = 0) => { const b = new Biquad(t, f, sr, q, g); for (let i = 0; i < o.length; i++) o[i] = b.p(o[i]!); return o; };
/** 起讫淡化，避免爆音 */
export function fades(o: Float32Array, sr: number, a = 0.002, r = 0.03) { const n = o.length, A = Math.min(n >> 1, Math.floor(a * sr)), R = Math.min(n >> 1, Math.floor(r * sr)); for (let i = 0; i < A; i++) o[i]! *= i / A; for (let i = 0; i < R; i++) { const k = i / R; o[n - 1 - i]! *= k * k * (3 - 2 * k); } return o; }
export const peak = (o: Float32Array) => { let m = 0; for (let i = 0; i < o.length; i++) { const v = Math.abs(o[i]!); if (v > m) m = v; } return m; };
/** 感知响度：K 加权后最响 win 秒的均方根 */
export function loud(chs: Float32Array[], sr: number, win = 0.2) {
  const n = chs[0]!.length, w = Math.max(1, Math.floor(win * sr)), h = Math.max(1, w >> 2), bins = new Float64Array(Math.ceil(n / h) + 1);
  for (const c of chs) { const a = new Biquad('hs', 1500, sr, 0.71, 4), b = new Biquad('hp', 60, sr, 0.5); for (let i = 0; i < n; i++) { const y = b.p(a.p(c[i]!)); bins[(i / h) | 0]! += y * y; } }
  let m = 0; for (let i = 0; i < bins.length; i++) { let s = 0; for (let j = 0; j < 4 && i + j < bins.length; j++) s += bins[i + j]!; if (s > m) m = s; }
  return Math.sqrt(m / (Math.min(w, n) * chs.length));
}
/** 按响度归一（目标 dB），峰值不超过 pk */
export function level(chs: Float32Array[], sr: number, target: number, pk = 0.97, win = 0.2) {
  const l = loud(chs, sr, win); let p = 0; for (const c of chs) p = Math.max(p, peak(c)); if (l <= 0 || p <= 0) return;
  const g = Math.min(db(target) / l, pk / p); for (const c of chs) for (let i = 0; i < c.length; i++) c[i]! *= g;
}
/** 衰减正弦组（双极点递推）。parts: [频率, 幅度, T60 秒] */
export function modes(o: Float32Array, sr: number, t0: number, parts: [number, number, number][], amp = 1, att = 0) {
  const s = Math.floor(t0 * sr);
  for (const [f, a, t60] of parts) {
    if (f >= sr * 0.47 || a === 0) continue; const w = TAU * f / sr, r = Math.pow(0.001, 1 / (Math.max(0.004, t60) * sr)), c = 2 * r * Math.cos(w), rr = r * r, n = Math.min(o.length, s + Math.floor(t60 * 1.3 * sr)), A = att * sr; let y1 = a * amp * Math.sin(w), y2 = 0;
    for (let i = s; i < n; i++) { const e = i - s; o[i]! += A > 0 && e < A ? y1 * (e / A) : y1; const y = c * y1 - rr * y2; y2 = y1; y1 = y; }
  }
}
/** 滑频正弦：f0→f1，指数衰减 */
export function sweep(o: Float32Array, sr: number, t0: number, dur: number, f0: number, f1: number, amp: number, k = 4, curve = 1, att = 0.002) {
  const s = Math.floor(t0 * sr), n = Math.min(o.length - s, Math.floor(dur * sr)); let ph = 0; const lr = Math.log(f1 / f0);
  for (let i = 0; i < n; i++) { const u = i / (dur * sr); ph += TAU * f0 * Math.exp(lr * Math.pow(u, curve)) / sr; const e = Math.min(1, i / (att * sr)) * Math.exp(-k * u) * Math.min(1, (1 - u) * 12); if (s + i >= 0) o[s + i]! += Math.sin(ph) * e * amp; }
}
export interface Burst { t?: number; dur: number; f0: number; f1?: number; q?: number; amp: number; kind?: 'lp' | 'bp' | 'hp'; a?: number; k?: number; seed?: number; curve?: number; /** 颤动 [频率, 深度] */ flut?: [number, number] }
/** 扫频滤波噪声：a 为起音占比，k 为衰减陡度 */
export function burst(o: Float32Array, sr: number, b: Burst) {
  const r = new Rand(b.seed ?? 7), v = new Svf(sr), s = Math.floor((b.t ?? 0) * sr), n = Math.min(o.length - s, Math.floor(b.dur * sr)), f1 = b.f1 ?? b.f0, lr = Math.log(f1 / b.f0), a = b.a ?? 0.02, k = b.k ?? 5, kind = b.kind ?? 'bp', q = b.q ?? 1, N = b.dur * sr;
  for (let i = 0; i < n; i++) {
    const u = i / N; if ((i & 31) === 0) v.set(b.f0 * Math.exp(lr * Math.pow(u, b.curve ?? 1)), q); v.p(r.bi());
    let e = u < a ? Math.sin((u / a) * 1.5708) : Math.exp(-k * (u - a) / (1 - a)) * Math.min(1, (1 - u) * 10); if (b.flut) e *= 1 - b.flut[1] * (0.5 + 0.5 * Math.sin(TAU * b.flut[0] * i / sr + (b.seed ?? 0)));
    o[s + i]! += (kind === 'lp' ? v.lp : kind === 'hp' ? v.hp : v.bp) * e * b.amp;
  }
}
/** 水声的本体是气泡：每个气泡是一声上滑的短正弦（Minnaert 共振，越小越高） */
export function bubbles(o: Float32Array, sr: number, o2: { t?: number; dur: number; n: number; f: [number, number]; amp: number; seed?: number; early?: number; rise?: number }) {
  const r = new Rand(o2.seed ?? 3);
  for (let j = 0; j < o2.n; j++) {
    const u = Math.pow(r.uni(), o2.early ?? 1), t = (o2.t ?? 0) + u * o2.dur, f = o2.f[0] * Math.pow(o2.f[1] / o2.f[0], r.uni()), d = cl(14 / f, 0.004, 0.09) * r.range(0.8, 1.6), a = o2.amp * Math.pow(r.uni(), 2) * (1 - u * 0.75) * Math.pow(700 / Math.max(300, f), 0.35);
    const s = Math.floor(t * sr), n = Math.min(o.length - s, Math.floor(d * 5 * sr)), rise = (o2.rise ?? 0.35) * r.range(0.3, 1.4); let ph = 0;
    for (let i = 0; i < n; i++) { const x = i / (d * sr); ph += TAU * f * (1 + rise * x * 0.35) / sr; o[s + i]! += Math.sin(ph) * Math.exp(-x * 1.6) * Math.min(1, i / 12) * a; }
  }
}
/** 碎粒：许多极短的模态敲击（冰碴、铁屑、沙） */
export function grains(o: Float32Array, sr: number, g: { t?: number; dur: number; n: number; f: [number, number]; amp: number; t60?: [number, number]; seed?: number; early?: number }) {
  const r = new Rand(g.seed ?? 5), T = g.t60 ?? [0.02, 0.12];
  for (let j = 0; j < g.n; j++) { const u = Math.pow(r.uni(), g.early ?? 1.5), f = g.f[0] * Math.pow(g.f[1] / g.f[0], r.uni()), a = g.amp * Math.pow(r.uni(), 1.6) * (1 - u * 0.6), t = r.range(T[0], T[1]); modes(o, sr, (g.t ?? 0) + u * g.dur, [[f, a, t], [f * r.range(1.4, 2.7), a * 0.5, t * 0.6]]); }
}
/** 噪声首尾交叠成无缝循环：把 [att, att+len) 之后的 xf 段叠回开头 */
export function seam(o: Float32Array, s0: number, s1: number, xf: number) { for (let i = 0; i < xf; i++) { const k = (i + 0.5) / xf, a = s1 - xf + i, b = s0 - xf + i; if (b >= 0 && a < o.length) o[a] = o[a]! * Math.cos(k * 1.5708) + o[b]! * Math.sin(k * 1.5708); } }
/** 整段循环：n+xf 长的素材折成 n 长 */
export function wrap(o: Float32Array, n: number) { const xf = o.length - n, r = o.slice(0, n); for (let i = 0; i < xf; i++) { const k = (i + 0.5) / xf; r[i] = o[i]! * Math.sin(k * 1.5708) + o[n + i]! * Math.cos(k * 1.5708); } return r; }
export function add(o: Float32Array, x: Float32Array, sr: number, t = 0, g = 1, rate = 1) { const s = Math.floor(t * sr), n = Math.min(o.length - s, Math.floor((x.length - 2) / rate)); for (let i = Math.max(0, -s); i < n; i++) { const p = i * rate, j = p | 0, f = p - j; o[s + i]! += (x[j]! * (1 - f) + x[j + 1]! * f) * g; } }
export const drive = (o: Float32Array, g: number) => { const n = Math.tanh(g); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i]! * g) / n; return o; };
export const rev = (o: Float32Array) => { o.reverse(); return o; };
/** 小型混响（四条梳状 + 两级全通），给单个音效加空间；正式混响走卷积 */
export function room(o: Float32Array, sr: number, t60: number, wet: number, damp = 0.4) {
  const L = [0.0297, 0.0371, 0.0411, 0.0437].map((x) => Math.floor(x * sr)), n = o.length, w = new Float32Array(n);
  for (const l of L) { const b = new Float32Array(l), g = Math.pow(0.001, l / sr / t60); let p = 0, z = 0; for (let i = 0; i < n; i++) { const y = b[p]!; z = y * (1 - damp) + z * damp; b[p] = o[i]! + z * g; if (++p >= l) p = 0; w[i]! += y; } }
  for (const s of [0.005, 0.0017]) { const l = Math.floor(s * sr), b = new Float32Array(l); let p = 0; for (let i = 0; i < n; i++) { const d = b[p]!, x = w[i]! + d * 0.7; b[p] = x; w[i] = d - 0.7 * x; if (++p >= l) p = 0; } }
  for (let i = 0; i < n; i++) o[i] = o[i]! * (1 - wet * 0.4) + w[i]! * wet * 0.3; return o;
}
