// 界面与器物：拨片、磁带机、气塞、汽笛。都很短，都不抢戏。
import { Biquad, Rand, Svf, TAU, buf, burst, chunks, fades, filt, level, modes, sweep, wrap, type Gen, type Sample } from './core';
const xp = Math.exp, sr = 44100;
function* one(dur: number, loud: number, f: (o: Float32Array, c: number) => void, chs = 1): Gen<Sample> { const ch = Array.from({ length: chs }, () => buf(dur, sr)); ch.forEach(f); yield; for (const o of ch) fades(o, sr, 0.0004, Math.min(0.03, dur / 4)); level(ch, sr, loud, 0.95, 0.08); return { sr, ch }; }
/** 拨片刮过闷住的弦 */
export const pick = () => one(0.09, -21, (o) => { modes(o, sr, 0, [[1180, 0.8, 0.03], [2360, 0.5, 0.02], [3540, 0.25, 0.013], [5200, 0.12, 0.008]]); burst(o, sr, { dur: 0.012, f0: 4200, q: 0.7, amp: 0.7, a: 0.1, k: 5, seed: 2 }); });
export const pickLo = () => one(0.13, -20, (o) => { modes(o, sr, 0, [[392, 1, 0.055], [784, 0.4, 0.035], [1960, 0.2, 0.014]]); burst(o, sr, { dur: 0.012, f0: 2600, q: 0.7, amp: 0.5, a: 0.1, k: 5, seed: 3 }); });
/** 磁带键按下：塑料一响、弹簧一响 */
export const keyDn = () => one(0.16, -19, (o) => { for (const [t, a] of [[0, 1], [0.034, 0.6]] as const) { modes(o, sr, t, [[210, 0.9, 0.05], [640, 0.6, 0.035], [1500, 0.4, 0.02], [3100, 0.25, 0.012]], a); burst(o, sr, { t, dur: 0.02, f0: 2800, q: 0.6, amp: 0.7 * a, a: 0.05, k: 5, seed: 5 }); } });
export const keyUp = () => one(0.12, -21, (o) => { modes(o, sr, 0, [[320, 0.7, 0.03], [980, 0.6, 0.025], [2300, 0.4, 0.015]]); burst(o, sr, { dur: 0.018, f0: 3600, q: 0.6, amp: 0.6, a: 0.05, k: 5, seed: 7 }); });
/** 磁带走带：短短一截快进 */
export const spool = () => one(0.3, -24, (o) => { const v = new Svf(sr), r = new Rand(9); for (let i = 0; i < o.length; i++) { const u = i / o.length; if ((i & 31) === 0) v.set(1400 + 3600 * u, 3); v.p(r.bi() + 0.4 * Math.sign(Math.sin(TAU * (60 + 90 * u) * i / sr))); o[i] = v.bp * Math.sin(Math.PI * Math.min(1, u * 1.05)); } });
/** 磁带停转：音高与亮度一起掉下去 */
export function* tapeStop(): Gen<Sample> { const n = Math.floor(1.1 * sr), ch = [new Float32Array(n), new Float32Array(n)]; for (let c = 0; c < 2; c++) { const o = ch[c]!, v = new Svf(sr), r = new Rand(11 + c); let p = 0; yield* chunks(n, (a, b) => { for (let i = a; i < b; i++) { const u = i / n, k = Math.pow(1 - u, 1.6); if ((i & 31) === 0) v.set(120 + 4200 * k * k, 0.9); p += (30 + 330 * k) / sr; const w = ((p % 1) * 2 - 1) * 0.5 + (((p * 1.5 + c * 0.1) % 1) * 2 - 1) * 0.35; v.p(w + r.bi() * 0.18 * k); o[i] = v.lp * Math.min(1, i / 60) * Math.pow(1 - u, 0.4); } }); fades(o, sr, 0.001, 0.08); } level(ch, sr, -17, 0.9, 0.3); return { sr, ch }; }
/** 搓碟一下 */
export const scratch = () => one(0.26, -20, (o) => { const r = new Rand(13), v = new Svf(sr); for (let i = 0; i < o.length; i++) { const u = i / o.length, s = Math.sin(TAU * 1.5 * u); if ((i & 15) === 0) v.set(500 + 3800 * Math.abs(s), 2.4); v.p(r.bi() * 0.7 + Math.sign(Math.sin(TAU * 170 * Math.abs(s) * i / sr))); o[i] = v.bp * Math.abs(s) * xp(-u * 1.2); } });
/** 吸盘与开瓶：啵 */
export const pop = () => one(0.2, -17, (o) => { sweep(o, sr, 0, 0.12, 260, 980, 1, 5, 0.6); burst(o, sr, { dur: 0.03, f0: 1800, q: 0.8, amp: 0.5, a: 0.05, k: 6, seed: 17 }); });
/** 气喇叭浮标 */
export function* airhorn(): Gen<Sample> { const n = Math.floor(0.85 * sr), ch = [new Float32Array(n), new Float32Array(n)]; for (let c = 0; c < 2; c++) { const o = ch[c]!; const F = [466.2, 554.4, 698.5]; yield* chunks(n, (a, b) => { for (let i = a; i < b; i++) { const t = i / sr, bd = 1 - 0.09 * xp(-t / 0.03); let s = 0; F.forEach((f, k) => { const x = (f * bd * (1 + (c ? 0.003 : -0.003) * (k - 1)) * t + k * 0.3) % 1; s += Math.tanh((x * 2 - 1) * 3); }); o[i] = Math.tanh(s * 0.7) * Math.min(1, t / 0.008) * (t > 0.6 ? xp(-(t - 0.6) / 0.07) : 1); } }); filt(o, 'hp', 330, sr); filt(o, 'pk', 1900, sr, 0.8, 6); fades(o, sr, 0.001, 0.04); } level(ch, sr, -17, 0.9, 0.2); return { sr, ch }; }
/** 能量升起：短琶音似的亮粉 */
export const spark2 = () => one(0.7, -23, (o, c) => { const r = new Rand(19 + c); for (let j = 0; j < 26; j++) { const u = j / 26; modes(o, sr, u * 0.42 + r.uni() * 0.02, [[2600 + 5200 * u + r.bi() * 500, 0.5 + 0.5 * r.uni(), 0.06 + 0.1 * u]], 0.5); } }, 2);
/** 海风里的一口铃浮标，也当沉船铃用 */
export const buoy = () => one(2.4, -19, (o, c) => { const d = c ? 1.002 : 1; modes(o, sr, 0, [[587 * d, 1, 1.9], [1174 * 1.006, 0.4, 1.2], [1560 * d, 0.5, 1], [2430, 0.28, 0.6], [3620 * d, 0.16, 0.35], [296, 0.2, 1.3]], 0.6); }, 2);
/** 港口人声：一群人在说谁也听不清的话 */
export function* crowd(): Gen<Sample> {
  const s = 24000, D = 11, N = D * s, ch: Float32Array[] = []; for (let c = 0; c < 2; c++) { const o = new Float32Array(N + 12000), r = new Rand(200 + c * 17);
    for (let k = 0; k < 13; k++) { const f0 = k & 1 ? r.range(95, 150) : r.range(165, 260), v1 = new Biquad('bp', 500, s, 5), v2 = new Biquad('bp', 1500, s, 7); let p = r.uni(), f = f0, a = 0, ta = 0, tf = f0, left = 0, F1 = 500, F2 = 1500; const g = r.range(0.35, 1); for (let i = 0; i < o.length; i++) { if (--left <= 0) { left = Math.floor(s * r.range(0.07, 0.22)); ta = r.uni() < 0.24 ? 0 : r.range(0.4, 1); tf = f0 * r.range(0.86, 1.22); F1 = r.range(300, 820); F2 = r.range(900, 2300); v1.set('bp', F1, s, 5); v2.set('bp', F2, s, 7); } a += (ta - a) * 0.0016; f += (tf - f) * 0.0008; p = (p + f / s) % 1; const x = (p * 2 - 1) * a; o[i]! += (v1.p(x) + v2.p(x) * 0.55) * g; } yield; }
    filt(o, 'lp', 1900, s); filt(o, 'hp', 160, s); ch.push(wrap(o, N)); } level(ch, s, -27, 0.7, 1); return { sr: s, ch, loop: [0, D] };
}
/** 船尾马达：低沉的一转一转，变速即转速 */
export function* engine(): Gen<Sample> { const s = 24000, D = 3, N = D * s, ch: Float32Array[] = []; for (let c = 0; c < 2; c++) { const o = new Float32Array(N + 2400), r = new Rand(230 + c), b = new Biquad('bp', 420, s, 0.7); for (let i = 0; i < o.length; i++) { const p = (54 * i / s) % 1, q = (27 * i / s) % 1; o[i] = Math.tanh((xp(-p * 7) - 0.14) * 1.7 + (xp(-q * 9) - 0.11) * 0.9) * 0.8 + b.p(r.bi()) * (0.12 + 0.3 * xp(-p * 6)) + Math.sin(TAU * 162 * i / s + c) * 0.06; } filt(o, 'lp', 900, s); ch.push(wrap(o, N)); yield; } level(ch, s, -26, 0.7, 1); return { sr: s, ch, loop: [0, D] }; }
