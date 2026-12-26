// 拨弦物理模型：数字波导 + 两个偏振（快慢双衰减）+ 频散全通 + 琴箱模态。古琴、琵琶、扬琴、大阮共用。
import { Biquad, Rand, TAU, buf, chunks, cl, fades, level, modes, mtof, type Gen, type Sample } from './core';
type Body = [f: number, g: number, q: number][];
/** 琴箱共鸣：古琴是狭长的桐木槽腹，低频饱满、三千赫以上迅速收掉 */
const BODY: Record<string, Body> = {
  qin: [[92, 0.55, 7], [131, 0.8, 9], [178, 0.9, 11], [246, 1, 13], [338, 0.85, 13], [452, 0.7, 15], [588, 0.62, 15], [776, 0.5, 17], [1040, 0.42, 18], [1420, 0.32, 20], [1960, 0.2, 20], [2720, 0.12, 20]],
  pipa: [[210, 0.4, 8], [390, 0.7, 10], [560, 0.9, 11], [820, 0.9, 12], [1240, 0.8, 13], [1850, 0.7, 14], [2600, 0.5, 15], [3700, 0.35, 16]],
  yang: [[160, 0.5, 8], [290, 0.8, 10], [470, 0.8, 12], [760, 0.6, 14], [1250, 0.6, 15], [2100, 0.55, 16], [3400, 0.4, 16]],
};
export interface PluckOpt {
  midi: number; sr: number; dur: number;
  /** 基频与 3kHz 处的 T60 秒 */ t1: number; t2: number;
  /** 拨点占弦长比例、谐波斜率、激励截止频率 */ beta: number; tilt: number; cut: number;
  noise?: number; det?: number; disp?: number; glide?: number; body?: string; bodyMix?: number; thump?: number; harm?: number; strings?: number; loud?: number; tone?: number; nail?: number;
}
export function* pluck(p: PluckOpt): Gen<Sample> {
  const { sr } = p, f = mtof(p.midi), n = Math.ceil(p.dur * sr), out = new Float32Array(n), r = new Rand(p.midi * 17 + 3), P = sr / f, w1 = TAU * f / sr, fh = Math.min(sr * 0.4, Math.max(3000, f * 4)), w2 = TAU * fh / sr;
  // 激励：直接造一个周期的拨弦波形（谐波幅度由拨点与指甲硬度决定），外加一点噪声
  const ex = new Float32Array(Math.ceil(P) + 1), K = Math.min(80, Math.floor(sr * 0.46 / f));
  for (let k = 1; k <= K; k++) { const a = Math.sin(Math.PI * k * p.beta) / Math.pow(k, p.tilt) / (1 + Math.pow(k * f / p.cut, 2)); for (let i = 0; i < ex.length; i++) ex[i]! += a * Math.sin(TAU * k * i / P); }
  { let m = 1e-6; for (const v of ex) m = Math.max(m, Math.abs(v)); const lp = new Biquad('lp', p.cut * 1.4, sr); for (let i = 0; i < ex.length; i++) { const e = Math.sin(Math.PI * i / ex.length); ex[i] = ex[i]! / m + lp.p(r.bi()) * (p.noise ?? 0.15) * e; } }
  yield;
  // 环路滤波：一极点低通，按两个频率的 T60 反解
  const solve = (t1: number, t2: number) => {
    const G1 = Math.pow(10, -3 / (f * t1)), G2 = Math.pow(10, -3 / (f * Math.min(t1 * 0.98, t2))), R = G2 / G1; let lo = 0, hi = 0.985;
    for (let i = 0; i < 40; i++) { const a = (lo + hi) / 2, h = Math.sqrt((1 - 2 * a * Math.cos(w1) + a * a) / (1 - 2 * a * Math.cos(w2) + a * a)); if (h > R) lo = a; else hi = a; }
    const a = lo, g = Math.min(0.99998, G1 * Math.sqrt(1 - 2 * a * Math.cos(w1) + a * a) / (1 - a)); return { a, g, d: Math.atan2(a * Math.sin(w1), 1 - a * Math.cos(w1)) / w1 };
  };
  const c = -(p.disp ?? 0.25), M = 3, apd = 1 - (2 / w1) * Math.atan2(c * Math.sin(w1), 1 + c * Math.cos(w1)), S = p.strings ?? 1, det = p.det ?? 0.6, size = 1 << Math.ceil(Math.log2(P + 16)), mask = size - 1, glide = p.glide ?? 0.004;
  for (let s = 0; s < S; s++) for (let pol = 0; pol < 2; pol++) {
    const { a, g, d } = solve(pol ? p.t1 : p.t1 * 0.32, pol ? p.t2 : p.t2 * 0.55), cents = (pol ? 0 : det) + (S > 1 ? (s - (S - 1) / 2) * 3.2 : 0), D0 = P * Math.pow(2, -cents / 1200) - d - M * apd, amp = (pol ? 0.55 : 0.75) / S;
    const line = new Float32Array(size), z = new Float64Array(M), zy = new Float64Array(M); let lp = 0, w = 0, gl = glide; const gk = Math.exp(-1 / (0.05 * sr)), eN = ex.length;
    yield* chunks(n, (i0, i1) => {
      for (let i = i0; i < i1; i++) {
        const D = D0 / (1 + gl); gl *= gk; const id = Math.floor(D) - 1, x = D - id; // 三阶拉格朗日小数延时
        const y0 = line[(w - id) & mask]!, y1 = line[(w - id - 1) & mask]!, y2 = line[(w - id - 2) & mask]!, y3 = line[(w - id - 3) & mask]!, x1 = x - 1, x2 = x - 2, x3 = x - 3;
        let v = -y0 * x1 * x2 * x3 / 6 + y1 * x * x2 * x3 / 2 - y2 * x * x1 * x3 / 2 + y3 * x * x1 * x2 / 6;
        lp = v * (1 - a) + lp * a; v = lp * g;
        for (let m = 0; m < M; m++) { const u = c * v + z[m]! - c * zy[m]!; z[m] = v; zy[m] = u; v = u; }
        const y = (i < eN ? ex[i]! : 0) + v; line[w & mask] = y; w++; out[i]! += y * amp;
      }
    });
  }
  // 泛音：指腹轻触弦节的那一下，会带出极短的低次声
  if (p.harm) modes(out, sr, 0, [[f / p.harm, 0.35, 0.07], [f * 2 / p.harm, 0.2, 0.05]]);
  if (p.nail) { const hp = new Biquad('bp', 3600, sr, 0.8), N = Math.floor(0.02 * sr); for (let i = 0; i < N; i++) out[i]! += hp.p(r.bi()) * p.nail * Math.exp(-i / (0.004 * sr)); }
  const B = BODY[p.body ?? 'qin']!, bm = p.bodyMix ?? 0.6, thump = p.thump ?? 0.25, th = new Float32Array(Math.floor(0.03 * sr)), tl = new Biquad('lp', 500, sr); for (let i = 0; i < th.length; i++) th[i] = tl.p(r.bi()) * Math.exp(-i / (0.006 * sr)) * thump * 3;
  const src = out.slice(); for (let i = 0; i < n; i++) out[i] = src[i]! * (1 - bm * 0.45);
  for (const [bf, bg, q] of B) { const b = new Biquad('bp', bf, sr, q); yield* chunks(n, (i0, i1) => { for (let i = i0; i < i1; i++) out[i]! += b.p(src[i]! + (i < th.length ? th[i]! : 0)) * bg * bm; }, 16384); }
  const hs = new Biquad('hs', p.tone ?? 3200, sr, 0.7, p.body === 'pipa' ? -3 : -8), dc = new Biquad('hp', Math.min(60, f * 0.6), sr, 0.6);
  yield* chunks(n, (i0, i1) => { for (let i = i0; i < i1; i++) out[i] = dc.p(hs.p(out[i]!)); }, 16384);
  fades(out, sr, 0.0006, Math.min(0.5, p.dur * 0.25)); level([out], sr, p.loud ?? -17, 0.95); return { sr, ch: [out], midi: p.midi };
}
const reg = (m: number, a: number, b: number) => cl((m - a) / (b - a));
/** 散音：空弦，余韵最长 */
export const qinOpen = (m: number) => pluck({ midi: m, sr: 32000, dur: 5.2 - 2.2 * reg(m, 36, 70), t1: 9 - 5 * reg(m, 36, 74), t2: 1.7, beta: 0.145, tilt: 1.1, cut: 3200, noise: 0.12, det: 0.8, disp: 0.3, glide: 0.0045, thump: 0.3, nail: 0.05 });
/** 按音：左手按弦，衰减快，带一点木面声 */
export const qinStop = (m: number) => pluck({ midi: m, sr: 32000, dur: 3.6 - 1.4 * reg(m, 48, 84), t1: 4.6 - 2.4 * reg(m, 48, 84), t2: 0.8, beta: 0.17, tilt: 1.2, cut: 2900, noise: 0.16, det: 0.6, disp: 0.25, glide: 0.006, thump: 0.42, nail: 0.07, bodyMix: 0.7 });
/** 泛音：清、远、圆 */
export const qinHarm = (m: number) => pluck({ midi: m, sr: 32000, dur: 3.4 - 1 * reg(m, 60, 96), t1: 4.2 - 1.6 * reg(m, 60, 96), t2: 1.4, beta: 0.32, tilt: 2.1, cut: 3800, noise: 0.05, det: 0.35, disp: 0.12, glide: 0.001, thump: 0.12, harm: 2, bodyMix: 0.4, tone: 5200, loud: -18 });
export const pipa = (m: number) => pluck({ midi: m, sr: 32000, dur: 1.5, t1: 1.9 - 0.7 * reg(m, 48, 84), t2: 0.32, beta: 0.11, tilt: 0.85, cut: 5200, noise: 0.22, det: 1.1, disp: 0.2, glide: 0.008, thump: 0.25, nail: 0.16, body: 'pipa', bodyMix: 0.65, tone: 6000 });
export const yangqin = (m: number) => pluck({ midi: m, sr: 32000, dur: 2.4 - 0.8 * reg(m, 50, 90), t1: 3.4 - 1.6 * reg(m, 50, 90), t2: 0.9, beta: 0.09, tilt: 0.95, cut: 4200, noise: 0.1, det: 1.6, disp: 0.35, glide: 0.002, thump: 0.3, body: 'yang', bodyMix: 0.55, strings: 2, tone: 5200 });
export const daruan = (m: number) => pluck({ midi: m, sr: 24000, dur: 2.4, t1: 3.2, t2: 0.35, beta: 0.21, tilt: 1.35, cut: 1500, noise: 0.08, det: 0.4, disp: 0.2, glide: 0.006, thump: 0.5, bodyMix: 0.75, tone: 2200, loud: -15 });
/** 断弦：一声炸裂，弦尾抽回来 */
export function* snapped(): Gen<Sample> {
  const s = yield* pluck({ midi: 57, sr: 32000, dur: 1.6, t1: 0.9, t2: 0.4, beta: 0.05, tilt: 0.5, cut: 9000, noise: 0.8, det: 6, disp: 0.45, glide: -0.35, thump: 1.2, nail: 1.2, body: 'pipa', tone: 8000, loud: -10 }), o = s.ch[0]!; void buf; return { sr: s.sr, ch: [o] };
}
