// 合成乐器的预渲染：波表多复音、滤波包络、FM、共振峰人声、拨弦。
// 循环段里每个声部都转整数圈、滤波器都已定住，所以接缝天生无缝，不用交叠。
import { Biquad, Rand, Svf, TAU, buf, chunks, cl, fades, level, modes, mtof, type Gen, type Sample } from './core';
type Kind = 'saw' | 'sqr' | 'pul' | 'tri' | 'sin' | 'org';
const N = 4096, tabs = new Map<string, Float32Array>();
/** 带限波表：按谐波逐个加，最高只到奈奎斯特以下 */
function table(key: string, K: number, amp: (k: number) => number): Float32Array {
  const id = key + K, old = tabs.get(id); if (old) return old; const t = new Float32Array(N + 1), P = 0.5;
  for (let k = 1; k <= K; k++) { const a = amp(k); if (Math.abs(a) < 1e-5) continue; const w = TAU * k / N, c = 2 * Math.cos(w); let y1 = 0, y0 = Math.sin(-w); const s = P * a; for (let i = 0; i <= N; i++) { t[i]! += s * y1; const y = c * y1 - y0; y0 = y1; y1 = y; } }
  if (tabs.size > 90) tabs.clear(); tabs.set(id, t); return t;
}
const AMP: Record<Kind, (k: number) => number> = {
  saw: (k) => 1 / k, sqr: (k) => (k & 1 ? 1.2 / k : 0), pul: (k) => (1.4 / k) * Math.sin(Math.PI * k * 0.23), tri: (k) => (k & 1 ? ((k >> 1) & 1 ? -1 : 1) * 1.3 / (k * k) : 0), sin: (k) => (k === 1 ? 1.2 : 0), org: (k) => ({ 1: 1, 2: 0.7, 3: 0.45, 4: 0.3, 6: 0.18, 8: 0.14 } as Record<number, number>)[k] ?? 0,
};
const wave = (k: Kind, f: number, sr: number) => table(k, Math.max(1, Math.min(220, Math.floor(Math.min(sr * 0.46, 17000) / f))), AMP[k]);
/** 一个振荡声部：k 波形 s 半音 c 音分 g 音量 p 声像 */
export interface V { k: Kind; s?: number; c?: number; g?: number; p?: number }
export interface Syn {
  midi: number; sr?: number; /** 循环前的秒数，包络都要在这段里走完 */ pre?: number; /** 循环秒数；0 为一次性 */ loop?: number; dur?: number; v: V[]; /** 截止频率（赫兹）随时间 */ fc?: (t: number) => number; q?: number; four?: boolean; hp?: number; amp?: (t: number) => number; drive?: number;
  vib?: [hz: number, cents: number, delay: number]; /** 音高包络（半音），只在循环前起作用 */ bend?: (t: number) => number; /** 起音噪声 [音量, 频率, Q, 衰减秒] */ hit?: [number, number, number, number]; /** 常驻气声 [音量, 频率, Q] */ breath?: [number, number, number]; loud?: number; pk?: number; mono?: boolean; /** 波表替身（共振峰） */ tab?: (f: number, sr: number) => Float32Array; /** 另一张波表与两者的交叉时刻 */ tab2?: [(f: number, sr: number) => Float32Array, number]; trem?: [number, number];
}
/** 多复音：n 个声部在 ±cents 内铺开，边上的稍轻 */
export const uni = (n: number, cents: number, width: number, k: Kind = 'saw', g = 1, s = 0): V[] => Array.from({ length: n }, (_, i) => { const x = n === 1 ? 0 : (i / (n - 1)) * 2 - 1; return { k, s, c: cents * Math.sign(x) * Math.pow(Math.abs(x), 1.3), g: g * (1 - 0.35 * Math.abs(x)) / Math.sqrt(n), p: width * (i & 1 ? -1 : 1) * Math.abs(x) }; });
export function* syn(o: Syn): Gen<Sample> {
  const sr = o.sr ?? 44100, loop = o.loop ?? 0, pre = o.pre ?? 0.25, f0 = mtof(o.midi), ln = loop ? Math.round(Math.round(f0 * loop) / f0 * sr) : 0, /* 循环取基频的整圈，低音才不跑调 */ n = Math.ceil(loop ? (pre + 0.02) * sr + ln : (o.dur ?? 1) * sr), r = new Rand(Math.round(o.midi * 7 + 3)), mono = !!o.mono, L = new Float32Array(n), R = mono ? L : new Float32Array(n);
  const [vr, vc, vd] = o.vib ?? [5, 0, 0], T = loop ? ln / sr : 1, vN = Math.max(1, Math.round(vr * T)), vf = TAU * vN / T, vibA = vc ? (Math.pow(2, vc / 1200) - 1) : 0; let mod: Float32Array | null = null;
  if (vibA || o.bend) { mod = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / sr, b = o.bend && (!loop || t < pre) ? Math.pow(2, o.bend(t) / 12) : 1; mod[i] = b * (1 + vibA * Math.sin(vf * t) * cl((t - vd) / 0.35)); } }
  for (const v of o.v) {
    let f = f0 * Math.pow(2, (v.s ?? 0) / 12 + (v.c ?? 0) / 1200); if (loop) f = Math.max(1, Math.round(f * T)) / T; // 取整圈
    const t1 = o.tab ? o.tab(f, sr) : wave(v.k, f, sr), t2 = o.tab2?.[0](f, sr), tx = o.tab2?.[1] ?? 0, inc = f / sr * N, g = v.g ?? 1, pan = (v.p ?? 0) * 0.7854 + 0.7854, gl = mono ? g : g * Math.cos(pan) * 1.2, gr = g * Math.sin(pan) * 1.2; let p = r.uni() * N;
    yield* chunks(n, (a, b) => { for (let i = a; i < b; i++) { const j = p | 0, u = p - j; let y = t1[j]! + (t1[j + 1]! - t1[j]!) * u; if (t2) { const z = t2[j]! + (t2[j + 1]! - t2[j]!) * u, x = cl(i / sr / tx); y = z + (y - z) * x; } L[i]! += y * gl; if (!mono) R[i]! += y * gr; p += mod ? inc * mod[i]! : inc; if (p >= N) p -= N; } }, 32768);
  }
  // 气声要能循环：先造一圈，再重复铺
  if (o.breath) { const [g, f, q] = o.breath, m = loop ? ln : n, xf = Math.min(m >> 1, 2400); for (const X of mono ? [L] : [L, R]) { const w = new Float32Array(m + xf), b = new Biquad('bp', f, sr, q); for (let i = 0; i < w.length; i++) w[i] = b.p(r.bi()); for (let i = 0; i < xf; i++) { const k = i / xf; w[i] = w[i]! * Math.sqrt(k) + w[m + i]! * Math.sqrt(1 - k); } for (let i = 0; i < n; i++) X[i]! += w[i % m]! * g; } yield; }
  if (o.hit) { const [g, f, q, d] = o.hit, b = new Biquad('bp', f, sr, q), m = Math.min(n, Math.floor(d * 5 * sr)); for (let i = 0; i < m; i++) { const y = b.p(r.bi()) * g * Math.exp(-i / sr / d); L[i]! += y; if (!mono) R[i]! += y; } }
  for (const X of mono ? [L] : [L, R]) {
    const s1 = new Svf(sr), s2 = new Svf(sr), q = o.q ?? 0.8, h = o.hp ? new Biquad('hp', o.hp, sr, 0.7) : null, dr = o.drive ?? 0, dn = dr ? 1 / Math.tanh(dr) : 1;
    yield* chunks(n, (a, b) => { for (let i = a; i < b; i++) { let x = X[i]!; if (o.fc) { if ((i & 15) === 0) { const t = i / sr, f = o.fc(loop ? Math.min(t, pre) : t); s1.set(f, o.four ? 0.6 : q); if (o.four) s2.set(f, q); } x = s1.p(x); if (o.four) x = s2.p(x); } if (dr) x = Math.tanh(x * dr) * dn; if (h) x = h.p(x); if (o.amp) x *= o.amp(loop ? Math.min(i / sr, pre) : i / sr); X[i] = x; } }, 32768);
  }
  if (o.trem && !mono) for (let i = 0; i < n; i++) { const k = o.trem[1] * Math.sin(TAU * o.trem[0] * i / sr); L[i]! *= 1 + k; R[i]! *= 1 - k; }
  if (loop) fadeIn(L, R, sr); else { fades(L, sr, 0.0008, 0.05); if (!mono) fades(R, sr, 0.0008, 0.05); }
  const ch = mono ? [L] : [L, R]; level(ch, sr, o.loud ?? -18, o.pk ?? 0.95, loop ? 0.5 : 0.2);
  return loop ? { sr, ch, loop: [pre, pre + ln / sr], midi: o.midi } : { sr, ch, midi: o.midi };
}
const fadeIn = (L: Float32Array, R: Float32Array, sr: number) => { const m = Math.floor(0.0015 * sr); for (let i = 0; i < m; i++) { L[i]! *= i / m; if (R !== L) R[i]! *= i / m; } };
const xp = Math.exp, key = (m: number, k = 0.5, c = 60) => Math.pow(2, (m - c) / 12 * k);
type M = (m: number) => Gen<Sample>;
// ── 持续音 ──
/** 超级锯齿：七把锯齿铺满左右 */
export const saw: M = (m) => syn({ midi: m, pre: 0.12, loop: 1.6, v: [...uni(7, 13, 0.9), { k: 'saw', s: -12, g: 0.22 }], fc: () => 11500, hp: mtof(m) * 0.62, loud: -18 });
/** 和弦垫：暗、宽、会慢慢流动 */
export const pad: M = (m) => syn({ midi: m, sr: 22050, pre: 0.4, loop: 2.6, v: [...uni(6, 9, 1), { k: 'tri', g: 0.35 }, { k: 'tri', s: 12, c: 4, g: 0.14 }], fc: () => 1250 * key(m, 0.45), q: 0.7, loud: -19 });
/** 合奏弦：脉冲波，比垫亮，八十年代那口气 */
export const str: M = (m) => syn({ midi: m, sr: 24000, pre: 0.3, loop: 2.6, v: [...uni(4, 8, 1, 'pul'), ...uni(3, 11, 0.7, 'saw', 0.7)], fc: () => 3200 * key(m, 0.3), hp: mtof(m) * 0.7, vib: [5.1, 5, 0.2], loud: -19 });
/** 玻璃气垫 */
export const air: M = (m) => syn({ midi: m, sr: 24000, pre: 0.5, loop: 2.2, v: [{ k: 'sin', g: 1 }, { k: 'sin', c: 5, g: 0.6, p: 0.8 }, { k: 'sin', s: 12, c: -4, g: 0.24, p: -0.8 }, { k: 'sin', s: 19, c: 3, g: 0.1, p: 0.5 }, { k: 'sin', s: 24, c: -6, g: 0.05, p: -0.5 }], breath: [0.1, Math.min(6000, mtof(m) * 3), 2.5], vib: [4.2, 4, 0.2], loud: -19 });
/** 独奏铅音：两把锯齿加低八度方波，颤音晚一点进来 */
export const lead: M = (m) => syn({ midi: m, sr: 32000, pre: 0.55, loop: 1.4, v: [{ k: 'saw', c: -6, g: 0.7, p: -0.25 }, { k: 'saw', c: 6, g: 0.7, p: 0.25 }, { k: 'sqr', s: -12, g: 0.3 }], fc: (t) => (2600 + 3400 * xp(-t / 0.09)) * key(m, 0.5, 69), q: 1.3, drive: 1.3, vib: [5.6, 16, 0.22], loud: -18 });
/** 方波铅音 */
export const sqr: M = (m) => syn({ midi: m, sr: 32000, pre: 0.4, loop: 1.2, v: [{ k: 'pul', c: -4, g: 0.8, p: -0.3 }, { k: 'pul', c: 4, g: 0.8, p: 0.3 }], fc: (t) => 4200 + 3800 * xp(-t / 0.05), q: 0.9, vib: [6, 12, 0.2], loud: -19 });
/** 口哨：正弦加气声 */
export const whis: M = (m) => syn({ midi: m, mono: true, sr: 32000, pre: 0.6, loop: 1.6, v: [{ k: 'sin', g: 1 }, { k: 'sin', s: 12, g: 0.12 }, { k: 'tri', c: 6, g: 0.3, p: 0.6 }], breath: [0.34, mtof(m) * 1.01, 6], hit: [0.5, mtof(m) * 1.5, 1.2, 0.03], bend: (t) => -0.7 * xp(-t / 0.045), vib: [5.2, 17, 0.28], loud: -18 });
/** 合成铜管：滤波器慢半拍张开 */
export const brs: M = (m) => syn({ midi: m, sr: 32000, pre: 0.6, loop: 1.6, v: [...uni(4, 8, 0.7), { k: 'saw', s: -12, g: 0.35 }], fc: (t) => (500 + 2900 * (1 - xp(-t / 0.045)) * (0.55 + 0.45 * xp(-t / 0.22))) * key(m, 0.5), q: 1, bend: (t) => -0.35 * xp(-t / 0.04), vib: [5.2, 7, 0.3], loud: -17.5 });
/** 风琴 */
export const org: M = (m) => syn({ midi: m, mono: true, sr: 32000, pre: 0.12, loop: 1.4, v: [{ k: 'org', g: 0.8, p: -0.3 }, { k: 'org', c: 5, g: 0.5, p: 0.5 }], hit: [0.4, 2300, 1, 0.004], loud: -18 });
// ── 人声切片 ──
const VOW: Record<string, [number, number, number][]> = { ah: [[790, 110, 1], [1240, 140, 0.62], [2700, 260, 0.26], [3600, 320, 0.13]], oh: [[500, 90, 1], [880, 120, 0.55], [2600, 260, 0.12], [3400, 320, 0.06]], oo: [[350, 80, 1], [760, 110, 0.35], [2500, 280, 0.05]], eh: [[560, 100, 1], [1850, 170, 0.55], [2650, 260, 0.35], [3700, 320, 0.14]] };
/** 共振峰波表：谐波幅度直接读元音的包络，不用真的过滤波器 */
const vow = (v: string) => (f: number, sr: number) => { const F = VOW[v]!, fq = Math.round(Math.log2(f) * 24) / 24, fr = Math.pow(2, fq); return table('v' + v + fq.toFixed(2), Math.max(2, Math.floor(Math.min(sr * 0.45, 9000) / f)), (k) => { let a = 0.02; const x = fr * k; for (const [c, w, g] of F) a += g / (1 + Math.pow((x - c) / w, 2)); return a / Math.pow(k, 0.35); }); };
export const vox: M = (m) => syn({ midi: m, sr: 32000, pre: 0.5, loop: 1.5, v: [{ k: 'saw', g: 1 }, { k: 'saw', c: 9, g: 0.5, p: 0.8 }, { k: 'saw', c: -9, g: 0.5, p: -0.8 }], tab: vow('ah'), tab2: [vow('oo'), 0.075], breath: [0.05, 3400, 0.8], hit: [0.22, 2600, 0.7, 0.012], bend: (t) => -1.6 * xp(-t / 0.028), vib: [5.4, 15, 0.25], hp: mtof(m) * 0.7, loud: -18 });
export const voh: M = (m) => syn({ midi: m, mono: true, sr: 32000, pre: 0.5, loop: 1.7, v: [{ k: 'saw', g: 1 }, { k: 'saw', c: 7, g: 0.5, p: 0.7 }, { k: 'saw', c: -7, g: 0.5, p: -0.7 }], tab: vow('oh'), tab2: [vow('eh'), 0.11], breath: [0.06, 2900, 0.8], bend: (t) => 0.9 * xp(-t / 0.04), vib: [5, 13, 0.25], hp: mtof(m) * 0.7, loud: -18 });
export const choir: M = (m) => syn({ midi: m, sr: 24000, pre: 0.5, loop: 2.2, v: uni(6, 15, 1), tab: vow('ah'), tab2: [vow('oh'), 0.4], breath: [0.05, 3000, 0.6], vib: [4.9, 9, 0.1], loud: -18.5 });
// ── 低音 ──
export const sub: M = (m) => syn({ midi: m, sr: 22050, pre: 0.1, loop: 1, mono: true, v: [{ k: 'sin', g: 1 }, { k: 'tri', g: 0.35 }, { k: 'sin', s: 12, g: 0.14 }], drive: 1.2, loud: -20 });
/** 多普勒低音：两组失谐锯齿互相打架 */
export const rees: M = (m) => syn({ midi: m, mono: true, sr: 24000, pre: 0.2, loop: 2.4, v: [{ k: 'saw', c: -17, g: 0.7, p: -0.7 }, { k: 'saw', c: 15, g: 0.7, p: 0.7 }, { k: 'saw', c: 2, g: 0.5 }, { k: 'sin', g: 0.9 }], fc: (t) => 620 + 1500 * xp(-t / 0.06), q: 1.1, drive: 1.8, loud: -17.5 });
/** 滚动锯齿低音：滤波包络收得快 */
export const sbas: M = (m) => syn({ midi: m, mono: true, sr: 24000, pre: 0.4, loop: 2.4, v: [{ k: 'saw', c: -5, g: 0.6, p: -0.2 }, { k: 'saw', c: 5, g: 0.6, p: 0.2 }, { k: 'sqr', g: 0.22 }, { k: 'sin', g: 0.7 }], fc: (t) => 380 + 2300 * xp(-t / 0.07), q: 1.5, four: true, drive: 1.3, loud: -17 });
/** FM 咆哮低音 */
export function* fmb(m: number): Gen<Sample> {
  const sr = 32000, pre = 0.3, loop = 1.2, cyc = Math.round(mtof(m) * loop), T = Math.round(cyc / mtof(m) * sr) / sr, f = cyc / T, n = Math.ceil((pre + T + 0.02) * sr), L = new Float32Array(n), R = new Float32Array(n), w = TAU * f / sr; let fb = 0;
  yield* chunks(n, (a, b) => { for (let i = a; i < b; i++) { const t = i / sr, e = Math.min(1, t / 0.012), ix = (2.4 + 2.2 * xp(-t / 0.08)) * e, md = Math.sin(w * i * 2 + 0.7 * fb); fb = md; const md3 = Math.sin(w * i * 3) * 0.45, c = Math.tanh((Math.sin(w * i + ix * md) + 0.5 * Math.sin(w * i * 2 + ix * 0.8 * md3 + 1)) * 1.3), s = Math.sin(w * i) * 0.6; L[i] = c * 0.7 + s; R[i] = Math.tanh((Math.sin(w * i + ix * 0.94 * md) + 0.5 * Math.sin(w * i * 2 + ix * 0.85 * md3 + 1.5)) * 1.3) * 0.7 + s; } });
  fadeIn(L, R, sr); level([L, R], sr, -17, 0.95, 0.5); return { sr, ch: [L, R], loop: [pre, pre + T], midi: m };
}
/** 808：音高一头栽下去，尾巴很长。变速即滑音 */
export function* b808(m: number): Gen<Sample> {
  const sr = 32000, n = Math.floor(2.4 * sr), o = new Float32Array(n), f = mtof(m); let p = 0;
  yield* chunks(n, (a, b) => { for (let i = a; i < b; i++) { const t = i / sr; p += TAU * f * (1 + 2.4 * xp(-t / 0.018)) / sr; o[i] = Math.tanh((Math.sin(p) + 0.12 * Math.sin(p * 2 + 0.4)) * (1.9 * xp(-t / 0.75) + 0.6 * xp(-t / 0.05))) * Math.min(1, i / 24) * xp(-t / 1.15); } });
  fades(o, sr, 0, 0.3); level([o], sr, -14, 0.92, 0.3); return { sr, ch: [o], midi: m };
}
/** 圆润的弹拨低音 */
export const pbas: M = (m) => syn({ midi: m, sr: 32000, dur: 0.9, mono: true, v: [{ k: 'saw', g: 0.5 }, { k: 'sqr', c: 4, g: 0.3 }, { k: 'sin', g: 1 }], fc: (t) => 240 + 1700 * xp(-t / 0.055), q: 1.1, drive: 1.4, amp: (t) => xp(-t / 0.42), hit: [0.18, 1500, 1, 0.006], loud: -15.5 });
/** 电贝斯味道的 FM */
export const ebas: M = (m) => fm({ midi: m, sr: 32000, dur: 1.4, ops: [[1, 1, (t) => 1.6 * xp(-t / 0.18)], [1, 3, (t) => 0.5 * xp(-t / 0.05)]], amp: (t) => xp(-t / 0.6), mono: true, loud: -15.5, hit: [0.12, 1100, 0.8, 0.008] });
// ── 拨与敲 ──
interface Fm { midi: number; sr?: number; dur: number; ops: [carrier: number, ratio: number, index: (t: number) => number, g?: number][]; amp: (t: number) => number; mono?: boolean; loud?: number; trem?: [number, number]; hit?: [number, number, number, number]; spread?: number; drive?: number }
function* fm(o: Fm): Gen<Sample> {
  const sr = o.sr ?? 44100, n = Math.floor(o.dur * sr), f = mtof(o.midi), ch = o.mono ? [new Float32Array(n)] : [new Float32Array(n), new Float32Array(n)], r = new Rand(o.midi);
  for (let c = 0; c < ch.length; c++) { const X = ch[c]!, d = 1 + (c ? 1 : -1) * (o.spread ?? 0.0006) * (o.mono ? 0 : 1); for (const [cr, mr, ix, g] of o.ops) { const wc = TAU * f * cr * d / sr, wm = TAU * f * mr / sr, G = g ?? 1; if (f * Math.max(cr, mr) > sr * 0.45) continue; yield* chunks(n, (a, b) => { for (let i = a; i < b; i++) X[i]! += Math.sin(wc * i + ix(i / sr) * Math.sin(wm * i)) * G; }); } if (o.hit) { const [g, hf, q, dd] = o.hit, b = new Biquad('bp', hf, sr, q); for (let i = 0; i < Math.min(n, dd * 5 * sr); i++) X[i]! += b.p(r.bi()) * g * xp(-i / sr / dd); } const D = o.drive ?? 0; for (let i = 0; i < n; i++) { let y = X[i]! * o.amp(i / sr); if (D) y = Math.tanh(y * D) / Math.tanh(D); X[i] = y * (1 + (o.trem ? (c ? -1 : 1) * o.trem[1] * Math.sin(TAU * o.trem[0] * i / sr) : 0)); } fades(X, sr, 0.001, 0.06); }
  level(ch, sr, o.loud ?? -18, 0.95, 0.2); return { sr, ch, midi: o.midi };
}
/** 电钢琴：一比一的身子，加一声高频音叉 */
export const ep: M = (m) => fm({ midi: m, sr: 32000, dur: 2.6, ops: [[1, 1, (t) => (0.9 + 0.5 * xp(-t / 0.3)) * key(m, -0.35) * xp(-t / 1.4)], [1, 14, (t) => 0.32 * xp(-t / 0.09) * key(m, -0.6), 0.4]], amp: (t) => 0.75 * xp(-t / 0.95) + 0.25 * xp(-t / 0.2), trem: [4.6, 0.16], loud: -17.5, hit: [0.1, 900, 0.9, 0.01] });
/** 铃：不成整数的调制比 */
export const bel: M = (m) => fm({ midi: m, sr: 32000, dur: 2, ops: [[1, 3.5, (t) => 1.5 * xp(-t / 0.35) * key(m, -0.5, 72)], [2, 7.02, (t) => 0.8 * xp(-t / 0.12), 0.24]], amp: (t) => 0.6 * xp(-t / 0.55) + 0.4 * xp(-t / 0.14), loud: -19, spread: 0.0012 });
/** 热带拨奏：木琴的身子、合成器的皮 */
export function* mar(m: number): Gen<Sample> {
  const sr = 44100, n = Math.floor(1.1 * sr), f = mtof(m), L = new Float32Array(n), R = new Float32Array(n), k = key(m, -0.6);
  modes(L, sr, 0, [[f, 1, 0.75 * k + 0.12], [f * 2, 0.16, 0.4 * k], [f * 3.98, 0.32, 0.17 * k + 0.02], [f * 9.2, 0.08, 0.05]], 0.7); modes(R, sr, 0.0006, [[f * 1.0009, 1, 0.75 * k + 0.12], [f * 2.003, 0.2, 0.4 * k], [f * 4.02, 0.28, 0.16 * k + 0.02]], 0.7); yield; const r = new Rand(m), b = new Biquad('bp', 3200, sr, 0.8); for (let i = 0; i < 700; i++) { const x = b.p(r.bi()) * 0.3 * xp(-i / 130); L[i]! += x; R[i]! += x * 0.8; } fades(L, sr, 0.0008, 0.05); fades(R, sr, 0.0008, 0.05); level([L, R], sr, -17, 0.95, 0.15); return { sr, ch: [L, R], midi: m };
}
/** 锯齿拨奏：滤波器啪地合上 */
export const plk: M = (m) => syn({ midi: m, dur: 0.95, v: [...uni(5, 10, 0.85), { k: 'sqr', s: -12, g: 0.16 }], fc: (t) => (320 + 7600 * xp(-t / 0.052)) * key(m, 0.35), q: 1.2, amp: (t) => 0.8 * xp(-t / 0.2) + 0.2 * xp(-t / 0.5), hp: mtof(m) * 0.6, loud: -17.5 });
/** 酸线：高共振，一声呜 */
export const acd: M = (m) => syn({ midi: m, sr: 32000, dur: 0.55, mono: true, v: [{ k: 'saw', g: 1 }], fc: (t) => (260 + 2900 * xp(-t / 0.085)) * key(m, 0.3, 45), q: 6.5, drive: 2.2, amp: (t) => xp(-t / 0.24), hp: 60, loud: -17 });
/** 清音电吉他：拨弦模型加拾音器的鼻音 */
function* pluckStr(m: number, dur: number, t60: number, bright: number, mute: number): Gen<Sample> {
  const sr = 32000, n = Math.floor(dur * sr), f = mtof(m), r = new Rand(m * 3 + 1), out = [new Float32Array(n), new Float32Array(n)];
  for (let c = 0; c < 2; c++) {
    const P = sr / (f * (1 + (c ? 0.0009 : -0.0009))) - mute, l = Math.floor(P), fr = P - l, M = l + 1, e = new Float32Array(M), d = new Float32Array(M), X = out[c]!, off = Math.floor(l * 0.17), g = Math.pow(0.001, 1 / (f * t60)); let z = 0, lp = 0, dc = 0, w = 0;
    for (let i = 0; i < M; i++) { lp += (r.bi() - lp) * bright; e[i] = lp; } for (let i = 0; i < M; i++) { d[i] = e[i]! - e[(i + off) % M]!; dc += d[i]! / M; } for (let i = 0; i < M; i++) d[i]! -= dc; // 拨点在弦长六分之一处
    yield* chunks(n, (a, b) => { for (let i = a; i < b; i++) { const j = w + 1 === M ? 0 : w + 1, y = d[j]! * (1 - fr) + d[w]! * fr; X[i] = y; d[w] = (y * (1 - mute) + z * mute) * g; z = y; w = j; } });
    const pk = new Biquad('pk', 2300, sr, 0.9, 5), hp = new Biquad('hp', 130, sr, 0.7), l2 = new Biquad('lp', 6200, sr, 0.7); for (let i = 0; i < n; i++) X[i] = Math.tanh(l2.p(hp.p(pk.p(X[i]!))) * 1.4); fades(X, sr, 0.0006, 0.06);
  }
  level(out, sr, -17.5, 0.95, 0.15); return { sr, ch: out, midi: m };
}
export const gtr: M = (m) => pluckStr(m, 1.8, 1.7 * key(m, -0.4), 0.55, 0.42);
export const mgt: M = (m) => pluckStr(m, 0.35, 0.2, 0.4, 0.5);
/** 亮钢琴：轻微拉伸的泛音列 */
export function* pno(m: number): Gen<Sample> {
  const sr = 32000, n = Math.floor(2.4 * sr), f = mtof(m), out: Float32Array[] = [], B = 0.0004 * Math.pow(2, (m - 60) / 14), r = new Rand(m);
  for (let c = 0; c < 2; c++) { const o = buf(2.4, sr), ps: [number, number, number][] = []; for (let k = 1; k < 22; k++) { const fk = f * k * Math.sqrt(1 + B * k * k) * (1 + (c ? 0.0005 : -0.0005) * (k & 1 ? 1 : -1)); ps.push([fk, Math.abs(Math.sin(k * 0.39)) / Math.pow(k, 0.85) / (1 + Math.pow(fk / 4200, 2)), (3.4 / (1 + k * 0.28)) * key(m, -0.45)]); } modes(o, sr, 0, ps, 0.5, 0.002); const b = new Biquad('bp', 1900, sr, 0.5); for (let i = 0; i < 1400; i++) o[i]! += b.p(r.bi()) * 0.3 * xp(-i / 260); fades(o, sr, 0.0008, 0.2); out.push(o.subarray(0, n) as Float32Array); yield; }
  level(out, sr, -17, 0.95, 0.15); return { sr, ch: out.map((x) => new Float32Array(x)), midi: m };
}
/** 音高鼓：合成筒鼓，鱼的鼓点动机与填充都用它 */
export function* tomz(m: number): Gen<Sample> { const sr = 32000, n = Math.floor(0.7 * sr), o = new Float32Array(n), f = mtof(m), r = new Rand(m), b = new Biquad('bp', 1800, sr, 0.6); let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += TAU * f * (1 + 1.1 * xp(-t / 0.028)) / sr; o[i] = Math.tanh(Math.sin(p) * 1.5) * xp(-t / 0.19) + b.p(r.bi()) * 0.5 * xp(-t / 0.012); } yield; fades(o, sr, 0.0005, 0.08); level([o], sr, -14.5, 0.95, 0.12); return { sr, ch: [o], midi: m }; }
/** 短音：界面用，干净的一小颗 */
export function* blp(m: number): Gen<Sample> { const sr = 32000, n = Math.floor(0.32 * sr), o = new Float32Array(n), w = TAU * mtof(m) / sr; for (let i = 0; i < n; i++) { const t = i / sr; o[i] = (Math.sin(w * i + 0.5 * xp(-t / 0.02) * Math.sin(w * i * 2)) + 0.18 * Math.sin(w * i * 3) * xp(-t / 0.02)) * xp(-t / 0.075); } yield; fades(o, sr, 0.0015, 0.04); level([o], sr, -18, 0.95, 0.1); return { sr, ch: [o], midi: m }; }
