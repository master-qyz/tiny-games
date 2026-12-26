// 持续音色：箫、胡琴、人声、号、玻璃、弦垫、低弓。起音 + 无缝循环段。
// 循环内所有周期成分都是整数圈（音高、颤音、拍频），噪声首尾交叠，所以循环点听不出来。
import { Biquad, Rand, TAU, chunks, cl, level, mtof, seam, type Gen, type Sample } from './core';
type Formant = [f: number, bw: number, g: number][];
interface ToneOpt {
  midi: number; sr: number; att: number; len: number;
  /** 谐波幅度：k 为谐波号，f 为其频率 */ amp: (k: number, f: number) => number;
  /** 起音时更暗：额外的每谐波衰减 */ dark?: number; bloom?: number;
  /** 声部：每循环多转几圈（微分音差）、音量、颤音相位 */ voices?: [cyc: number, g: number, ph: number][];
  vib?: [rate: number, cents: number, delay: number]; trem?: number; scoop?: number;
  /** 气声、弓噪：[中心相对基频倍数, Q, 量] 与宽带 */ noise?: [number, number, number][]; hiss?: [f: number, q: number, g: number]; chiff?: number;
  stereo?: boolean; loud?: number; shimmer?: number; seed?: number; drive?: number;
}
const TB = 4096;
function table(amp: (k: number) => number, K: number, r: Rand, rand: boolean) { const t = new Float32Array(TB + 1); for (let k = 1; k <= K; k++) { const a = amp(k); if (a < 1e-5) continue; const ph = rand ? r.uni() * TAU : 0, w = TAU * k / TB; for (let i = 0; i < TB; i++) t[i]! += a * Math.sin(w * i + ph); } t[TB] = t[0]!; return t; }
export function* tone(o: ToneOpt): Gen<Sample> {
  const { sr } = o, f0 = mtof(o.midi), cyc = Math.round(f0 * o.len), L = Math.round(cyc * sr / f0), len = L / sr, A = Math.ceil(o.att * sr), n = A + L + 4, r = new Rand((o.seed ?? 1) * 97 + o.midi), K = Math.min(64, Math.floor(sr * 0.45 / f0)), nch = o.stereo ? 2 : 1, ch: Float32Array[] = [];
  const voices = o.voices ?? [[0, 1, 0]], [vr, vc, vd] = o.vib ?? [5, 0, 0.1], vN = Math.max(1, Math.round(vr * len)), fv = vN / len, dark = o.dark ?? 0.35, bloom = o.bloom ?? o.att * 0.8;
  for (let c = 0; c < nch; c++) {
    const out = new Float32Array(n);
    for (let vi = 0; vi < voices.length; vi++) {
      const [dc, g, vp] = voices[vi]!, ra = !!o.stereo || voices.length > 1, seed = r.s, bright = table((k) => o.amp(k, f0 * k), K, r, ra); r.s = seed; const drk = table((k) => o.amp(k, f0 * k) * Math.exp(-dark * (k - 1)), K, r, ra); yield;
      const w = (cyc + dc * (c ? -1 : 1)) / L, dev = (Math.pow(2, vc / 1200) - 1) * f0 / fv / TAU, ph0 = (ra ? r.uni() : 0) + 4, gv = nch > 1 ? g * (0.75 + 0.5 * ((vi + c) & 1)) : g, sN = 1 + (vi % 3), vph = vp + c * 0.9, sc = (o.scoop ?? 0) / 1200 * Math.LN2 * f0 * 0.05;
      // 慢变量每 16 点算一次再线性插值，省掉逐点的 sin
      const Q = 16, m = Math.ceil(n / Q) + 2, dP = new Float64Array(m), gB = new Float32Array(m), gD = new Float32Array(m);
      for (let j = 0; j < m; j++) {
        const i = j * Q, t = (i - A) / sr, ts = i / sr, on = i < A ? cl((ts - vd) / Math.max(0.05, o.att - vd)) : 1, lfo = Math.sin(TAU * fv * t + vph), b = cl(ts / bloom) * (o.shimmer ? 1 - o.shimmer * (0.5 + 0.5 * Math.sin(TAU * sN / len * t + vi * 2.1 + c)) : 1);
        dP[j] = dev * lfo * on + (sc ? sc * Math.exp(-ts / 0.05) : 0) + ph0 + 4104 * 8; const e = (i < A ? Math.sin(cl(ts / (o.att * 0.9)) * 1.5708) : 1) * gv * (1 + (o.trem ?? 0) * lfo * on); gB[j] = b * e; gD[j] = (1 - b) * e;
      }
      yield* chunks(n, (i0, i1) => {
        for (let i = i0; i < i1; i++) {
          const q = i >> 4, u = (i & 15) / 16, ph = w * (i - A) + dP[q]! + (dP[q + 1]! - dP[q]!) * u, x = (ph - Math.floor(ph)) * TB, j = x | 0, fr = x - j;
          out[i]! += (drk[j]! + (drk[j + 1]! - drk[j]!) * fr) * (gD[q]! + (gD[q + 1]! - gD[q]!) * u) + (bright[j]! + (bright[j + 1]! - bright[j]!) * fr) * (gB[q]! + (gB[q + 1]! - gB[q]!) * u);
        }
      });
    }
    ch.push(out);
  }
  if (o.drive) for (const c of ch) { let m = 0; for (const v of c) m = Math.max(m, Math.abs(v)); for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i]! / m * o.drive); }
  if (o.noise || o.hiss) for (const c of ch) {
    let e = 0; for (let i = A; i < n; i++) e += c[i]! ** 2; const lv = Math.sqrt(e / (n - A)), nz = new Float32Array(n), bs = (o.noise ?? []).map(([m, q, g]) => [new Biquad('bp', f0 * m, sr, q), new Biquad('bp', f0 * m, sr, q), g * Math.sqrt(q)] as const), hs = o.hiss ? new Biquad('bp', o.hiss[0], sr, o.hiss[1]) : null, hg = o.hiss?.[2] ?? 0, cf = o.chiff ?? 0;
    yield* chunks(n, (i0, i1) => { for (let i = i0; i < i1; i++) { const x = r.bi(); let y = hs ? hs.p(x) * hg : 0; for (const [a, b, g] of bs) y += b.p(a.p(x)) * g * 2.2; const ts = i / sr; nz[i] = y * cl(ts / 0.03) * (1 + cf * Math.exp(-ts / 0.045)); } });
    seam(nz, A, A + L, Math.min(A, Math.floor(0.25 * sr))); for (let i = A + L; i < n; i++) nz[i] = nz[i - L]!; for (let i = 0; i < n; i++) c[i]! += nz[i]! * lv * 1.4;
  }
  yield; level(ch, sr, o.loud ?? -18, 0.9, 0.4); return { sr, ch, loop: [A / sr, (A + L) / sr], midi: o.midi };
}
const fm = (fs: Formant, floor = 0.02) => (f: number) => { let a = floor; for (const [c, bw, g] of fs) a += g / (1 + Math.pow((f - c) / bw, 2)); return a; };
/** 箫：几乎是正弦，二三次谐波与气声给它肉身 */
export const xiao = (m: number) => { const h = [0, 1, 0.42, 0.2, 0.07, 0.045, 0.02, 0.012], b = cl((m - 60) / 30); return tone({ midi: m, sr: 32000, att: 0.42, len: 2.4, amp: (k) => (h[k] ?? 0) * (k > 1 ? 1 - b * 0.45 : 1), dark: 0.6, bloom: 0.22, vib: [4.9, 11, 0.32], trem: 0.1, scoop: -55, noise: [[1, 9, 0.16], [2, 9, 0.1], [3, 8, 0.05]], hiss: [2600, 0.5, 0.05], chiff: 3.5, loud: -18 }); };
/** 胡琴：弓弦锯齿过琴筒共鸣，八百与一千四处最亮 */
export const huqin = (m: number) => { const F = fm([[420, 160, 0.7], [820, 200, 1], [1450, 330, 0.75], [2700, 600, 0.3]], 0.06); return tone({ midi: m, sr: 32000, att: 0.4, len: 2.3, amp: (k, f) => F(f) / Math.pow(k, 0.95) / (1 + Math.pow(f / 4600, 4)), dark: 0.16, bloom: 0.16, vib: [5.6, 19, 0.24], trem: 0.12, scoop: -70, hiss: [2300, 0.6, 0.045], chiff: 2.2, loud: -18.5 }); };
/** 人声：四个人哼「呜」，远、没有词 */
export const voice = (m: number) => { const lo = m < 55, F = fm(lo ? [[340, 90, 1], [720, 130, 0.45], [2350, 260, 0.06]] : [[420, 130, 1], [880, 170, 0.4], [2700, 320, 0.05]], 0.012); return tone({ midi: m, sr: 24000, att: 0.6, len: 3.2, amp: (k, f) => F(f) / Math.pow(k, 0.75), dark: 0.4, bloom: 0.5, voices: [[0, 1, 0], [2, 0.8, 1.7], [-2, 0.8, 3.1], [1, 0.6, 4.6]], vib: [4.7, 14, 0.4], trem: 0.05, noise: [[1, 5, 0.05]], hiss: [2400, 0.5, 0.018], loud: -19 }); };
/** 张口的「啊」，天物与终章才用 */
export const choir = (m: number) => { const F = fm(m < 55 ? [[600, 110, 1], [1040, 150, 0.6], [2250, 250, 0.16]] : [[760, 150, 1], [1220, 190, 0.6], [2700, 320, 0.16]], 0.02); return tone({ midi: m, sr: 24000, att: 0.6, len: 3.2, amp: (k, f) => F(f) / Math.pow(k, 0.7), dark: 0.3, bloom: 0.55, voices: [[0, 1, 0], [2, 0.9, 1.3], [-3, 0.9, 2.9], [4, 0.6, 4.4]], vib: [5, 17, 0.35], trem: 0.05, hiss: [2600, 0.5, 0.02], loud: -18.5, stereo: true }); };
/** 号：螺号与长角之间，低处厚，吹开了才亮 */
export const horn = (m: number) => { const F = fm([[260, 160, 0.8], [560, 260, 1], [1150, 420, 0.4]], 0.04); return tone({ midi: m, sr: 24000, att: 0.5, len: 2.4, amp: (k, f) => F(f) / Math.pow(k, 0.55) / (1 + Math.pow(f / 2300, 3)), dark: 0.55, bloom: 0.3, vib: [4.4, 6, 0.4], trem: 0.05, scoop: -40, voices: [[0, 1, 0], [1, 0.55, 2]], hiss: [1200, 0.7, 0.02], chiff: 2, loud: -17.5 }); };
/** 玻璃：湿手指绕杯口 */
export const glass = (m: number) => tone({ midi: m, sr: 32000, att: 0.45, len: 2.6, amp: (k) => [0, 1, 0.1, 0.055, 0.02, 0.012][k] ?? 0, dark: 0.8, bloom: 0.4, voices: [[0, 1, 0], [3, 0.45, 2]], vib: [3.6, 3, 0.4], trem: 0.12, noise: [[1, 14, 0.05]], hiss: [5200, 1, 0.012], loud: -19 });
/** 弦垫：柔弓齐奏，立体声 */
export const pad = (m: number) => { const F = fm([[300, 260, 0.8], [900, 500, 0.5]], 0.2); return tone({ midi: m, sr: 24000, att: 0.7, len: 4.2, amp: (k, f) => F(f) / k / (1 + Math.pow(f / 1700, 2.4)), dark: 0.35, bloom: 0.7, voices: [[0, 1, 0], [2, 0.9, 1], [-2, 0.9, 2.4], [4, 0.7, 3.9], [-5, 0.6, 5.1]], vib: [4.9, 7, 0.4], hiss: [1700, 0.5, 0.012], loud: -20, stereo: true, shimmer: 0.35 }); };
/** 低弓：海底那一层，靠谐波让小喇叭也听得见 */
export const bow = (m: number) => { const F = fm([[110, 80, 1], [240, 140, 0.8], [520, 260, 0.35]], 0.05); return tone({ midi: m, sr: 24000, att: 0.8, len: 4.4, amp: (k, f) => F(f) / Math.pow(k, 0.7) / (1 + Math.pow(f / 1100, 3)), dark: 0.3, bloom: 0.8, voices: [[0, 1, 0], [1, 0.7, 2]], vib: [3.8, 5, 0.6], hiss: [420, 0.6, 0.03], loud: -17.5, shimmer: 0.4 }); };
/** 管子：芦苇哨的鼻音，赤礁专用 */
export const guan = (m: number) => { const F = fm([[620, 200, 0.7], [1150, 260, 1], [2300, 480, 0.35]], 0.05); return tone({ midi: m, sr: 32000, att: 0.34, len: 2.3, amp: (k, f) => (k & 1 ? 1 : 0.55) * F(f) / Math.pow(k, 0.6) / (1 + Math.pow(f / 3600, 4)), dark: 0.3, bloom: 0.12, vib: [5.2, 22, 0.26], trem: 0.1, scoop: -110, hiss: [2100, 0.6, 0.03], chiff: 2, loud: -19.5 }); };
