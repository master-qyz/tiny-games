// 鼓机与转场：全部参数化合成。底鼓归一到峰值，其余归一到响度，谱里的音量才有可比性。
import { Biquad, Rand, Svf, TAU, buf, burst, chunks, fades, filt, level, modes, peak, sweep, wrap, type Gen, type Sample } from './core';
const xp = Math.exp, norm = (chs: Float32Array[], p: number) => { let m = 0; for (const c of chs) m = Math.max(m, peak(c)); if (m > 0) for (const c of chs) for (let i = 0; i < c.length; i++) c[i]! *= p / m; };
interface Kick { f: number; top: number; tp: number; body: number; click: number; drive: number; dur?: number; noise?: number; lp?: number }
/** 底鼓：音高指数下坠 + 起音咔哒 + 饱和 */
function* kick(k: Kick): Gen<Sample> {
  const sr = 44100, n = Math.floor((k.dur ?? 0.55) * sr), o = new Float32Array(n), r = new Rand(4), h = new Biquad('hp', 1800, sr, 0.7); let p = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; p += TAU * (k.f + (k.top - k.f) * xp(-t / k.tp) + k.top * 2.2 * xp(-t / 0.0035)) / sr; const e = xp(-Math.max(0, t - 0.03) / k.body); o[i] = Math.tanh(Math.sin(p) * e * k.drive) + h.p(r.bi()) * k.click * xp(-t / 0.0028) + (k.noise ? r.bi() * k.noise * xp(-t / 0.03) : 0); }
  yield; if (k.lp) filt(o, 'lp', k.lp, sr); fades(o, sr, 0.0004, 0.05); norm([o], 0.95); return { sr, ch: [o] };
}
export const kHouse = () => kick({ f: 49, top: 190, tp: 0.026, body: 0.15, click: 0.12, drive: 1.5 });
export const k909 = () => kick({ f: 47, top: 240, tp: 0.03, body: 0.17, click: 0.3, drive: 2.3 });
export const kPunch = () => kick({ f: 58, top: 260, tp: 0.022, body: 0.09, click: 0.34, drive: 2.4, dur: 0.3 });
export const kLofi = () => kick({ f: 54, top: 150, tp: 0.03, body: 0.12, click: 0.05, drive: 1.8, noise: 0.06, lp: 3800 });
export const kTrap = () => kick({ f: 44, top: 210, tp: 0.034, body: 0.24, click: 0.22, drive: 1.9, dur: 0.7 });
export const kBig = () => kick({ f: 42, top: 260, tp: 0.04, body: 0.3, click: 0.3, drive: 2.8, dur: 0.9 });
/** 立体声噪声体：左右各一颗种子 */
function st(dur: number, sr: number, f: (o: Float32Array, c: number) => void) { const ch = [buf(dur, sr), buf(dur, sr)]; ch.forEach(f); return ch; }
interface Snare { tone: [number, number, number][]; n: number; f: number; k: number; dur: number; loud: number; clap?: number; crush?: number }
function* snare(s: Snare): Gen<Sample> {
  const sr = 44100, ch = st(s.dur, sr, (o, c) => { modes(o, sr, 0, s.tone, 0.8); sweep(o, sr, 0, 0.09, s.tone[0]![0] * 1.9, s.tone[0]![0], 0.5, 5); burst(o, sr, { dur: s.dur * 0.95, f0: s.f, q: 0.45, amp: s.n, a: 0.003, k: s.k, seed: 3 + c * 7 }); burst(o, sr, { dur: 0.05, f0: 6500, q: 0.6, amp: s.n * 0.7, a: 0.01, k: 5, seed: 9 + c, kind: 'hp' }); if (s.clap) for (const t of [0, 0.011, 0.021]) burst(o, sr, { t, dur: 0.035, f0: 1300, q: 1, amp: s.clap, a: 0.02, k: 6, seed: 20 + c + Math.round(t * 900) }); }); yield;
  if (s.crush) for (const o of ch) { let h = 0; for (let i = 0; i < o.length; i++) { if (i % s.crush === 0) h = Math.round(o[i]! * 40) / 40; o[i] = h; } filt(o, 'lp', 6200, sr); }
  for (const o of ch) { for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i]! * 1.5); fades(o, sr, 0.0004, 0.03); } level(ch, sr, s.loud, 0.95, 0.12); return { sr, ch };
}
export const s909 = () => snare({ tone: [[188, 0.7, 0.16], [330, 0.4, 0.1]], n: 0.9, f: 3200, k: 6.5, dur: 0.3, loud: -14 });
export const sDnb = () => snare({ tone: [[205, 1, 0.13], [410, 0.35, 0.07]], n: 0.8, f: 2600, k: 7, dur: 0.24, loud: -13.5, clap: 0.2 });
export const sLofi = () => snare({ tone: [[176, 0.8, 0.12]], n: 0.75, f: 1900, k: 7, dur: 0.24, loud: -15, crush: 5 });
export const sTrap = () => snare({ tone: [[215, 0.7, 0.14]], n: 0.9, f: 2500, k: 5.5, dur: 0.36, loud: -13.5, clap: 0.6 });
/** 八十年代门限混响军鼓：尾巴平着走，然后一刀切断 */
export function* sGate(): Gen<Sample> { const sr = 44100, ch = st(0.42, sr, (o, c) => { modes(o, sr, 0, [[172, 0.9, 0.2], [262, 0.4, 0.12]], 0.8); const r = new Rand(31 + c), b = new Svf(sr).set(2100, 0.5), G = 0.31 * sr; for (let i = 0; i < o.length; i++) { b.p(r.bi()); const e = i < G ? 0.45 + 0.55 * xp(-i / sr / 0.05) : xp(-(i - G) / sr / 0.012); o[i] = Math.tanh((o[i]! + (b.bp * 0.8 + b.hp * 0.35) * e) * 1.4); } }); yield; for (const o of ch) fades(o, sr, 0.0004, 0.02); level(ch, sr, -14, 0.95, 0.15); return { sr, ch }; }
export function* clap(): Gen<Sample> { const sr = 44100, ch = st(0.38, sr, (o, c) => { for (const [t, a] of [[0, 0.7], [0.0105, 0.85], [0.0215, 1]] as const) burst(o, sr, { t: t + c * 0.0007, dur: 0.03, f0: 1250, q: 0.9, amp: a, a: 0.01, k: 6, seed: 5 + c + Math.round(t * 1e3) }); burst(o, sr, { t: 0.024, dur: 0.33, f0: 1500, q: 0.7, amp: 0.75, a: 0.01, k: 6.5, seed: 15 + c }); filt(o, 'hp', 420, sr); }); yield; for (const o of ch) fades(o, sr, 0.0004, 0.05); level(ch, sr, -15, 0.95, 0.12); return { sr, ch }; }
export function* snap(): Gen<Sample> { const sr = 44100, ch = st(0.2, sr, (o, c) => { modes(o, sr, 0.004, [[1720, 0.8, 0.045], [2650, 0.45, 0.03]], 0.9); burst(o, sr, { dur: 0.16, f0: 2300, q: 1.2, amp: 0.8, a: 0.02, k: 9, seed: 4 + c }); }); yield; for (const o of ch) fades(o, sr, 0.0004, 0.03); level(ch, sr, -17, 0.9, 0.08); return { sr, ch }; }
/** 踩镲：六把方波互相打架，再高通 */
function* hat(dec: number, dur: number, loud: number, bright = 7600, seed = 1, lofi = 0): Gen<Sample> {
  const sr = 44100, F = [205.3, 304.4, 369.6, 522.7, 540, 800].map((x) => x * 1.42), ch = st(dur, sr, (o, c) => { const r = new Rand(seed + c * 5), h = new Biquad('hp', bright, sr, 0.8), b = new Biquad('bp', 9600, sr, 0.7); for (let i = 0; i < o.length; i++) { let s = 0; for (const f of F) s += (f * (1 + c * 0.004) * i / sr) % 1 < 0.5 ? 1 : -1; const x = s * 0.12 + r.bi() * 0.55; o[i] = (h.p(x) + b.p(x) * 0.5) * xp(-i / sr / dec) * Math.min(1, i / 20); } if (lofi) filt(o, 'lp', lofi, sr); });
  yield; for (const o of ch) fades(o, sr, 0.0003, Math.min(0.03, dur / 3)); level(ch, sr, loud, 0.85, 0.05); return { sr, ch };
}
export const hc = () => hat(0.022, 0.1, -21), ho = () => hat(0.15, 0.42, -20, 7000, 3), hl = () => hat(0.03, 0.12, -21, 5200, 5, 8200), ride = () => hat(0.4, 1.1, -21, 6000, 8);
export function* shk(): Gen<Sample> { const sr = 44100, ch = st(0.13, sr, (o, c) => { burst(o, sr, { dur: 0.12, f0: 7600, f1: 6400, q: 0.8, amp: 1, a: 0.35, k: 5, seed: 6 + c }); }); yield; for (const o of ch) fades(o, sr, 0.001, 0.02); level(ch, sr, -23, 0.8, 0.06); return { sr, ch }; }
export function* tamb(): Gen<Sample> { const sr = 44100, ch = st(0.26, sr, (o, c) => { const r = new Rand(12 + c); for (let j = 0; j < 9; j++) modes(o, sr, r.uni() * 0.02, [[r.range(6200, 11500), r.range(0.3, 1), r.range(0.05, 0.2)]], 0.5); burst(o, sr, { dur: 0.12, f0: 8800, q: 0.7, amp: 0.4, a: 0.03, k: 6, seed: 7 + c }); }); yield; for (const o of ch) fades(o, sr, 0.0005, 0.04); level(ch, sr, -22, 0.8, 0.06); return { sr, ch }; }
export function* rim(): Gen<Sample> { const sr = 44100, o = buf(0.09, sr); modes(o, sr, 0, [[1690, 1, 0.035], [520, 0.7, 0.03], [3300, 0.3, 0.015]]); yield; fades(o, sr, 0.0003, 0.02); level([o], sr, -19, 0.9, 0.05); return { sr, ch: [o] }; }
export function* cow(): Gen<Sample> { const sr = 44100, o = buf(0.36, sr), b = new Biquad('bp', 2100, sr, 0.8); for (let i = 0; i < o.length; i++) { const t = i / sr, s = ((562 * t) % 1 < 0.5 ? 1 : -1) + ((845 * t) % 1 < 0.5 ? 1 : -1); o[i] = b.p(s) * (0.6 * xp(-t / 0.03) + 0.4 * xp(-t / 0.11)); } yield; fades(o, sr, 0.0005, 0.05); level([o], sr, -20, 0.8, 0.08); return { sr, ch: [o] }; }
const skin = (f: number, d: number, slap: number, seed: number) => function* (): Gen<Sample> { const sr = 44100, o = buf(d * 2.2, sr); sweep(o, sr, 0, d * 1.6, f * 1.28, f, 0.9, 5, 0.25); modes(o, sr, 0, [[f * 2.3, 0.3, d * 0.4], [f * 3.6, 0.16, d * 0.25]], 0.8); burst(o, sr, { dur: 0.03, f0: 2400, q: 0.8, amp: slap, a: 0.02, k: 6, seed }); yield; fades(o, sr, 0.0004, 0.04); level([o], sr, -17, 0.95, 0.1); return { sr, ch: [o] }; };
export const conL = skin(196, 0.24, 0.3, 3), conH = skin(294, 0.17, 0.4, 5), bonL = skin(392, 0.13, 0.4, 6), bonH = skin(523, 0.1, 0.5, 8);
// ── 转场 ──
export function* crash(): Gen<Sample> { const sr = 44100, ch = st(2.4, sr, (o, c) => { const r = new Rand(40 + c), h = new Biquad('hp', 3600, sr, 0.6); for (let j = 0; j < 26; j++) modes(o, sr, r.uni() * 0.004, [[r.range(2600, 12500), r.range(0.1, 0.5), r.range(0.5, 2.2)]], 0.22); for (let i = 0; i < o.length; i++) { const t = i / sr; o[i] = o[i]! + h.p(r.bi()) * (0.5 * xp(-t / 0.1) + 0.42 * xp(-t / 0.62)); } }); yield; for (const o of ch) fades(o, sr, 0.0005, 0.3); level(ch, sr, -17.5, 0.95, 0.25); return { sr, ch }; }
/** 反向镲：正好在 1.6 秒处收口 */
export function* revc(): Gen<Sample> { const sr = 44100, D = 1.6, ch = st(D, sr, (o, c) => { const r = new Rand(60 + c), v = new Svf(sr), n = o.length; for (let i = 0; i < n; i++) { const u = i / n; if ((i & 31) === 0) v.set(2200 + 7000 * u * u, 0.7); v.p(r.bi()); o[i] = (v.bp + v.hp * 0.5) * Math.pow(u, 3.2) * Math.min(1, (1 - u) * 60); } }); yield; level(ch, sr, -18, 0.9, 0.25); return { sr, ch }; }
/** 立管：四秒噪声与锯齿一起往上拧 */
export function* rise(): Gen<Sample> {
  const sr = 32000, D = 4, ch = st(D, sr, () => {}); for (let c = 0; c < 2; c++) { const o = ch[c]!, n = o.length, r = new Rand(70 + c), v = new Svf(sr), w = new Svf(sr); let p = c * 0.3, q = 0.5; yield* chunks(n, (a, b) => { for (let i = a; i < b; i++) { const u = i / n; if ((i & 31) === 0) { v.set(500 * Math.pow(18, u), 1.6); w.set(700 * Math.pow(12, u), 0.8); } const f = 110 * Math.pow(8, u) * (1 + (c ? 0.006 : -0.006)); p = (p + f / sr) % 1; q = (q + f * 1.5 / sr) % 1; v.p(r.bi()); const gt = 0.62 + 0.38 * (Math.sin(TAU * (2 + 14 * u * u) * u * D) > 0 ? 1 : 0); o[i] = (v.bp * 0.9 + w.p((p * 2 - 1) * 0.3 + (q * 2 - 1) * 0.2)) * Math.pow(u, 1.7) * gt * Math.min(1, (1 - u) * 160); } }); }
  level(ch, sr, -17, 0.9, 0.4); return { sr, ch };
}
export function* fall(): Gen<Sample> { const sr = 32000, ch = st(2.6, sr, (o, c) => { burst(o, sr, { dur: 2.5, f0: 7000, f1: 260, q: 1, amp: 0.9, a: 0.004, k: 3.6, seed: 80 + c }); }); yield; for (const o of ch) fades(o, sr, 0.001, 0.2); level(ch, sr, -20, 0.9, 0.3); return { sr, ch }; }
/** 落点：低频坠落 + 噪声墙 */
export function* imp(): Gen<Sample> { const sr = 44100, ch = st(2.2, sr, (o, c) => { sweep(o, sr, 0, 1.9, 118, 33, 1, 3.4, 0.4, 0.001); burst(o, sr, { dur: 0.5, f0: 2400, f1: 300, q: 0.5, kind: 'lp', amp: 0.7, a: 0.002, k: 6, seed: 90 + c }); burst(o, sr, { dur: 1.8, f0: 5200, f1: 900, q: 0.6, amp: 0.26, a: 0.002, k: 4, seed: 95 + c }); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i]! * 1.7); }); yield; for (const o of ch) fades(o, sr, 0.0005, 0.3); level(ch, sr, -13, 0.95, 0.25); return { sr, ch }; }
/** 低频坠落：808 的滑音 */
export function* dive(): Gen<Sample> { const sr = 32000, n = Math.floor(2.2 * sr), o = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += TAU * (31 + 92 * xp(-t / 0.34)) / sr; o[i] = Math.tanh((Math.sin(p) + 0.1 * Math.sin(2 * p)) * 2.1 * xp(-t / 0.9)); } yield; fades(o, sr, 0.001, 0.3); level([o], sr, -13.5, 0.95, 0.3); return { sr, ch: [o] }; }
/** 激光短扫 */
export function* zap(): Gen<Sample> { const sr = 44100, o = buf(0.24, sr); sweep(o, sr, 0, 0.22, 3400, 180, 1, 4, 0.45, 0.0008); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i]! * 2.4); yield; fades(o, sr, 0.0005, 0.03); level([o], sr, -18, 0.9, 0.1); return { sr, ch: [o] }; }
/** 黑胶底噪：低哼加零星爆豆 */
export function* vinyl(): Gen<Sample> { const sr = 32000, D = 5, N = D * sr, ch: Float32Array[] = []; for (let c = 0; c < 2; c++) { const o = new Float32Array(N + 8000), r = new Rand(110 + c), b = new Biquad('bp', 3800, sr, 0.4), l = new Biquad('lp', 160, sr, 0.6); for (let i = 0; i < o.length; i++) { const x = r.bi(); o[i] = b.p(x) * 0.05 + l.p(x) * 0.12; } const q = new Rand(120 + (c >> 1)); for (let j = 0; j < 95; j++) { const t = q.uni() * (D - 0.05), a = Math.pow(q.uni(), 3); modes(o, sr, t, [[q.range(1400, 6000), a, q.range(0.002, 0.008)]], 0.9); } ch.push(wrap(o, N)); yield; } level(ch, sr, -30, 0.7, 1); return { sr, ch, loop: [0, D] }; }
