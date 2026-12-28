/** 纯 JS 采样合成：拨弦(Karplus-Strong)、模态钟磬、鼓组、噪声与无缝环境循环。不碰 AudioContext，可在任意线程/测试中运行。 */
import { Rng, clamp } from '../../shared/math';

export const SR = 32000;
const TAU = Math.PI * 2;
export const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
export type Wave = Float32Array<ArrayBuffer>;

/** 归一化到 peak，去直流，尾部淡出 */
export function finish(b: Wave, peak = 0.9, fade = 0.12): Wave {
  let px = 0, py = 0, m = 1e-6; const n = b.length;
  for (let i = 0; i < n; i++) { const x = b[i]; py = x - px + 0.995 * py; px = x; b[i] = py; const a = py < 0 ? -py : py; if (a > m) m = a; }
  const k = peak / m, f = Math.min(n, Math.floor(n * fade)); for (let i = 0; i < n; i++) b[i] *= k; for (let i = 0; i < f; i++) b[n - 1 - i] *= i / f; return b;
}
/** 叠加一个带通共鸣（琴体） */
function body(b: Wave, f: number, q: number, g: number) {
  const w = TAU * f / SR, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < b.length; i++) { const x = b[i], y = b0 * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; b[i] = x + y * g; }
}

// ───────── 拨弦 ─────────
export interface Pluck { dur: number; t60: number; bright: number; damp: number; pos: number; body: [number, number, number][]; click: number; det?: number }
export const PLUCKS: Record<string, Pluck> = {
  zheng: { dur: 2.6, t60: 3.6, bright: 5200, damp: 0.16, pos: 0.13, body: [[240, 2, 0.5], [620, 3, 0.4], [2300, 1.5, 0.35]], click: 0.10, det: 1.6 },
  pipa: { dur: 1.3, t60: 1.1, bright: 7500, damp: 0.26, pos: 0.09, body: [[420, 3, 0.9], [950, 3, 0.6], [2600, 2, 0.5]], click: 0.28 },
  ruan: { dur: 1.9, t60: 1.8, bright: 2300, damp: 0.4, pos: 0.24, body: [[190, 2, 0.8], [430, 2.5, 0.5]], click: 0.08 },
  qin: { dur: 4.2, t60: 5.4, bright: 1700, damp: 0.36, pos: 0.2, body: [[130, 2, 0.8], [310, 2.5, 0.7], [820, 3, 0.25]], click: 0.06, det: 0.8 },
  pizz: { dur: 0.55, t60: 0.34, bright: 2600, damp: 0.46, pos: 0.2, body: [[280, 1.6, 1], [700, 2, 0.5]], click: 0.12 },
};
export function pluck(f: number, o: Pluck, seed = 1): Wave {
  const n = Math.floor(SR * o.dur), out = new Float32Array(n), R = new Rng(seed * 7919 + Math.round(f * 10)), t60 = o.t60 * (220 / f) ** 0.4, damp = o.damp * clamp((300 / f) ** 0.35, 0.45, 1.15);
  for (const c of o.det ? [-o.det, o.det] : [0]) {
    const P = SR / (f * 2 ** (c / 1200)), L = Math.max(3, Math.floor(P - damp - 0.25)), fr = P - damp - L, C = (1 - fr) / (1 + fr), g = 10 ** (-3 * P / (SR * t60));
    const ex = new Float32Array(L), ln = new Float32Array(L), k = 1 - Math.exp(-TAU * Math.min(o.bright, f * 14) / SR), off = Math.max(1, Math.round(o.pos * L)); let lp = 0, mean = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < L; i++) { if (!j) ex[i] = R.next() * 2 - 1; lp += k * ((j ? ex[i] : 0) - lp); if (j) ex[i] = lp; }
    for (let i = 0; i < L; i++) { ln[i] = ex[i] - 0.9 * ex[(i - off + L) % L]; mean += ln[i] / L; } for (let i = 0; i < L; i++) ln[i] -= mean;
    let x1 = 0, ax = 0, ay = 0, i = 0;
    for (let t = 0; t < n; t++) { const x = ln[i], l = g * ((1 - damp) * x + damp * x1); x1 = x; ay = C * l + ax - C * ay; ax = l; ln[i] = ay; if (++i >= L) i = 0; out[t] += x; }
  }
  for (const b of o.body) body(out, ...b);
  let m = 0; for (let i = 0; i < 2000; i++) m = Math.max(m, Math.abs(out[i])); let lp = 0; for (let i = 0; i < 260; i++) { lp += 0.35 * (R.next() * 2 - 1 - lp); out[i] += lp * o.click * m * 2 * (1 - i / 260) ** 2; }
  for (let i = 0; i < 24; i++) out[i] *= i / 24;
  return finish(out, 0.9, 0.25);
}

// ───────── 模态（钟/磬/铃/木/金） ─────────
/** 分音 [频率比, 幅度, T60 秒] */
export interface Modal { dur: number; p: [number, number, number][]; a?: number; hit?: number; hitLp?: number; beat?: number }
export const MODALS: Record<string, Modal> = {
  zhong: { dur: 3.4, p: [[0.5, 0.18, 4], [1, 1, 3.4], [1.504, 0.3, 1.6], [2.01, 0.42, 1.7], [2.74, 0.22, 0.9], [3.76, 0.16, 0.6], [5.1, 0.1, 0.35], [6.9, 0.05, 0.2]], hit: 0.12, hitLp: 0.3, beat: 1.4 },
  qing: { dur: 2.4, p: [[1, 1, 2.1], [2.756, 0.45, 1.1], [5.404, 0.2, 0.5], [8.93, 0.09, 0.22]], hit: 0.16, hitLp: 0.6 },
  celesta: { dur: 1.9, p: [[1, 1, 1.9], [2, 0.06, 1], [3.96, 0.3, 0.55], [9.6, 0.08, 0.14]], hit: 0.07, hitLp: 0.5 },
  glass: { dur: 2.8, p: [[1, 1, 2.8], [2.32, 0.3, 1.7], [4.25, 0.16, 1], [6.63, 0.08, 0.6]], a: 0.012, beat: 2.2 },
  box: { dur: 1.3, p: [[1, 1, 1.2], [3.1, 0.12, 0.5], [5.9, 0.28, 0.25], [11.2, 0.1, 0.1]], hit: 0.12, hitLp: 0.8 },
  bowl: { dur: 4.6, p: [[1, 1, 5], [2.71, 0.5, 3.6], [5.12, 0.22, 2.1], [8.1, 0.08, 1]], a: 0.02, beat: 1.1 },
  gongbell: { dur: 5.5, p: [[0.5, 0.5, 6], [1, 1, 5], [1.19, 0.5, 4.2], [1.5, 0.34, 3], [2, 0.6, 3], [2.52, 0.3, 1.8], [3.01, 0.24, 1.4], [4.17, 0.18, 0.9], [5.43, 0.1, 0.5]], hit: 0.18, hitLp: 0.12, beat: 0.7 },
  log: { dur: 0.5, p: [[1, 1, 0.22], [2.57, 0.5, 0.12], [4.95, 0.3, 0.06]], hit: 0.35, hitLp: 0.35 },
  metal: { dur: 1.2, p: [[1, 0.7, 0.9], [1.47, 0.8, 0.8], [2.09, 0.9, 0.62], [2.56, 0.6, 0.5], [3.89, 0.6, 0.4], [5.31, 0.5, 0.3], [6.8, 0.35, 0.22]], hit: 0.35, hitLp: 0.9 },
};
export function modal(f: number, o: Modal, seed = 1): Wave {
  const n = Math.floor(SR * o.dur), out = new Float32Array(n), R = new Rng(seed * 104729 + Math.round(f)), hi = clamp((440 / f) ** 0.3, 0.45, 1.7);
  for (const [r, a, t60] of o.p) for (const d of o.beat ? [-o.beat / 2, o.beat / 2] : [0]) {
    const fr = f * r + d * (0.6 + r * 0.4); if (fr > SR * 0.46) continue;
    const w = TAU * fr / SR, q = 10 ** (-3 / (SR * t60 * hi)), k = 2 * Math.cos(w) * q, q2 = q * q, ph = R.next() * 0.5; let y1 = Math.sin(ph - w) / q, y2 = Math.sin(ph - 2 * w) / q2; const v = a * (o.beat ? 0.55 : 1);
    for (let i = 0; i < n; i++) { const y = k * y1 - q2 * y2; y2 = y1; y1 = y; out[i] += y * v; }
  }
  if (o.hit) { let lp = 0; const k = o.hitLp ?? 0.5; for (let i = 0; i < 700; i++) { lp += k * (R.next() * 2 - 1 - lp); out[i] += lp * o.hit * 3 * Math.exp(-i / 90); } }
  const a = Math.floor((o.a ?? 0.0008) * SR); for (let i = 0; i < a; i++) out[i] *= i / a;
  return finish(out, 0.9, 0.3);
}

// ───────── 鼓组 ─────────
interface Drum { d: number; f: number; sweep: number; sw: number; dec: number; modes?: [number, number, number][]; n: number; nd: number; nlp: number; nhp?: number; sat?: number }
const D = (d: number, f: number, sweep: number, sw: number, dec: number, n: number, nd: number, nlp: number, o: Partial<Drum> = {}): Drum => ({ d, f, sweep, sw, dec, n, nd, nlp, ...o });
export const DRUMS: Record<string, Drum> = {
  taiko: D(1.5, 54, 78, 26, 4.2, 0.5, 38, 0.09, { modes: [[1.59, 0.4, 9], [2.14, 0.25, 13], [2.65, 0.14, 18]], sat: 1.8 }),
  tom: D(0.9, 96, 92, 24, 7.5, 0.35, 45, 0.16, { modes: [[1.59, 0.35, 14], [2.3, 0.2, 20]], sat: 1.3 }),
  tang: D(0.55, 172, 90, 34, 11, 0.4, 60, 0.3, { modes: [[1.6, 0.5, 18], [2.2, 0.3, 26]], sat: 1.2 }),
  dum: D(0.7, 84, 40, 30, 8.5, 0.18, 60, 0.12, { modes: [[2.1, 0.2, 18]] }),
  tak: D(0.22, 340, 160, 60, 26, 0.9, 42, 0.55, { modes: [[1.7, 0.6, 34], [2.9, 0.4, 44]], nhp: 0.2 }),
  heart: D(0.5, 44, 30, 30, 11, 0.06, 40, 0.05, { sat: 1.6 }),
  shaker: D(0.14, 1, 0, 1, 90, 1, 34, 0.95, { nhp: 0.7 }),
  tick: D(0.06, 3100, 0, 1, 90, 0.5, 160, 0.9, { nhp: 0.3 }),
  clap: D(0.2, 1300, 200, 80, 60, 1, 26, 0.7, { nhp: 0.25 }),
};
export function drum(k: string, seed = 1): Wave {
  const R = new Rng(seed * 31 + 5);
  if (k === 'cym' || k === 'luo') { // 镲 / 大锣：密集非谐分音 + 噪声；锣带下滑音高
    const g = k === 'luo', n = Math.floor(SR * (g ? 4 : 1.8)), out = new Float32Array(n);
    for (let p = 0; p < 26; p++) { const f0 = g ? 92 * (1 + p * 0.37 + R.next() * 0.3) : 1900 + R.next() * 9500, a = g ? 1 / (1 + p * 0.22) : 0.4, dec = g ? 0.9 + p * 0.09 : 2.4 + R.next() * 3; let ph = R.next() * TAU; for (let i = 0; i < n; i++) { const t = i / SR; ph += TAU * f0 * (g ? 1 - 0.07 * (1 - Math.exp(-t * 2.4)) : 1) / SR; out[i] += Math.sin(ph) * a * Math.exp(-t * dec) * (g && p > 6 ? Math.min(1, t * 9) : 1); } }
    let lp = 0; for (let i = 0; i < n; i++) { const w = R.next() * 2 - 1; lp += 0.4 * (w - lp); out[i] += (w - lp) * (g ? 0.5 : 5) * Math.exp(-i / SR * (g ? 5 : 3.2)); } return finish(out, 0.9, 0.35);
  }
  const o = DRUMS[k], n = Math.floor(SR * o.d), out = new Float32Array(n); let ph = 0, lp = 0, h = 0;
  const md = (o.modes ?? []).map(([r, a, d]) => ({ r, a, d, p: R.next() }));
  for (let i = 0; i < n; i++) {
    const t = i / SR, e = Math.exp(-t * o.sw); ph += TAU * (o.f + o.sweep * e) / SR; let y = Math.sin(ph) * Math.exp(-t * o.dec);
    for (const m of md) y += Math.sin(ph * m.r + m.p) * m.a * Math.exp(-t * m.d);
    const w = R.next() * 2 - 1; lp += o.nlp * (w - lp); let z = lp; if (o.nhp) { h += o.nhp * (lp - h); z = lp - h; } y += z * o.n / Math.sqrt(o.nlp) * Math.exp(-t * o.nd); out[i] = o.sat ? Math.tanh(y * o.sat) : y;
  }
  for (let i = 0; i < 16; i++) out[i] *= i / 16; return finish(out, 0.92, 0.2);
}

// ───────── 噪声 ─────────
export type NoiseKind = 'w' | 'p' | 'b';
export function noise(kind: NoiseKind, dur = 4, seed = 1): Wave {
  const x = Math.floor(SR * 0.25), n = Math.floor(SR * dur), b = new Float32Array(n + x), R = new Rng(seed * 977 + kind.charCodeAt(0)); let a = 0, c = 0, d = 0, br = 0;
  for (let i = 0; i < n + x; i++) { const w = R.next() * 2 - 1; if (kind === 'w') b[i] = w * 0.6; else if (kind === 'p') { a = 0.99765 * a + w * 0.099046; c = 0.963 * c + w * 0.2965164; d = 0.57 * d + w * 1.0526913; b[i] = (a + c + d + w * 0.1848) * 0.16; } else { br = (br + 0.02 * w) / 1.02; b[i] = br * 3.2; } }
  for (let i = 0; i < x; i++) { const k = i / x; b[i] = b[i] * Math.sqrt(k) + b[n + i] * Math.sqrt(1 - k); } return b.slice(0, n);
}

// ───────── 环境循环（环形写入，首尾天然无缝） ─────────
class Ring {
  b: Wave; R: Rng;
  constructor(dur: number, seed: number) { this.b = new Float32Array(Math.floor(SR * dur)); this.R = new Rng(seed); }
  /** 在 t 秒处写入 d 秒的 f(局部秒, 归一化进度) */
  at(t: number, d: number, f: (s: number, k: number) => number) { const n = this.b.length, o = Math.floor(t * SR), m = Math.floor(d * SR); for (let i = 0; i < m; i++) this.b[(o + i) % n] += f(i / SR, i / m); }
  /** 衰减正弦/滑音：气泡、水滴、虫鸣的基本粒子 */
  blip(t: number, d: number, f0: number, f1: number, a: number, atk = 0.04) { let ph = 0; this.at(t, d, (_s, k) => { ph += TAU * (f0 + (f1 - f0) * k) / SR; return Math.sin(ph) * a * Math.min(1, k / atk) * (1 - k) ** 2; }); }
  puff(t: number, d: number, lpk: number, hpk: number, a: number) { let l = 0, h = 0; this.at(t, d, (_s, k) => { l += lpk * (this.R.next() * 2 - 1 - l); h += hpk * (l - h); return (l - h) * a * Math.min(1, k * 12) * (1 - k) ** 2; }); }
  get T() { return this.b.length / SR; }
}
export const LOOPS: Record<string, { v: number; make: () => Wave }> = {
  // 雨以远处的绵密沙沙声打底，近处只零星几滴；尖细的高频雨点一多，平板喇叭听着就刺耳
  rain: { v: 1, make() { const r = new Ring(7, 11), { R } = r; for (let i = 0; i < 620; i++) { const f = 900 + R.next() ** 2 * 1700; r.blip(R.next() * r.T, 0.012 + R.next() * 0.02, f, f * 0.85, 0.02 + R.next() ** 4 * 0.16, 0.25); } for (let i = 0; i < 90; i++) r.blip(R.next() * r.T, 0.04 + R.next() * 0.04, 380 + R.next() * 420, 700 + R.next() * 500, 0.05 + R.next() * 0.1, 0.12); const w = noise('p', 7, 4); let l = 0, q = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < r.b.length; i++) { l += 0.2 * (w[i] - l); q += 0.32 * (l - q); if (k) r.b[i] += q * 0.8; } return r.b; } },
  crickets: { v: 1, make() { const r = new Ring(8, 21), { R } = r; for (let c = 0; c < 5; c++) { const f = 3700 + c * 330 + R.next() * 160, per = 8 / Math.round(8 / (0.55 + R.next() * 0.7)), np = 2 + Math.floor(R.next() * 3), a = 0.12 + R.next() * 0.3, ph = R.next() * per; for (let t = 0; t < 8 - 1e-6; t += per) for (let p = 0; p < np; p++) r.blip(ph + t + p * 0.034 + R.next() * 0.002, 0.026, f, f * 0.985, a * (0.7 + 0.3 * p / np), 0.3); } return r.b; } },
  cicada: { v: 1, make() { const r = new Ring(8, 33), n = noise('w', 8, 7); let l = 0, h = 0; for (let i = 0; i < r.b.length; i++) { const t = i / SR; l += 0.72 * (n[i] - l); h += 0.52 * (l - h); const sw = Math.max(0, Math.sin(TAU * t / 8)) ** 1.5 + 0.5 * Math.max(0, Math.sin(TAU * t / 4 + 2)) ** 2; r.b[i] = ((l - h) * 0.8 + Math.sin(TAU * 4675 * t) * 0.12) * (0.55 + 0.45 * Math.sin(TAU * 92 * t)) * sw; } return r.b; } },
  frogs: { v: 1, make() { const r = new Ring(9, 45), { R } = r; for (const [f, per, a] of [[310, 1.5, 0.5], [420, 2.25, 0.35], [240, 3, 0.45]] as const) for (let t = R.next(); t < 9 + 0.5; t += per) { if (R.next() < 0.3) continue; let ph = 0; r.at(t, 0.24, (s, k) => { ph += TAU * f * (1 + 0.25 * k) / SR; return Math.sin(ph + 1.8 * Math.sin(ph * 2)) * a * Math.sin(Math.PI * k) * (0.5 + 0.5 * Math.sign(Math.sin(TAU * 34 * s))) * 0.6; }); } return r.b; } },
  lava: { v: 1, make() { const r = new Ring(8, 55), { R } = r; for (let i = 0; i < 46; i++) { const f = 60 + R.next() * 130, a = 0.3 + R.next() * 0.6, t = R.next() * 8; r.blip(t, 0.12 + R.next() * 0.2, f, f * 2.3, a, 0.1); if (R.next() < 0.6) r.puff(t + 0.1, 0.07, 0.35, 0.05, a * 0.9); } for (let i = 0; i < 180; i++) r.puff(R.next() * 8, 0.004 + R.next() * 0.01, 0.8, 0.3, 0.1 + R.next() ** 3 * 0.8); const b = noise('b', 8, 3); for (let i = 0; i < r.b.length; i++) r.b[i] += b[i] * 0.5; return r.b; } },
  ember: { v: 1, make() { const r = new Ring(6, 61), { R } = r; for (let i = 0; i < 90; i++) r.puff(R.next() * 6, 0.003 + R.next() * 0.012, 0.75, 0.25, 0.1 + R.next() ** 4 * 1.2); return r.b; } },
  machine: { v: 1, make() { // 4 秒 = 8 拍，齿轮咬合 + 活塞 + 蒸汽
    const r = new Ring(8, 71), { R } = r; const ring = (t: number, f: number, a: number, d: number) => { for (const [m, g] of [[1, 1], [1.52, 0.7], [2.76, 0.5], [4.1, 0.3]]) r.blip(t, d / Math.sqrt(m), f * m, f * m, a * g * 0.5, 0.004); };
    for (let i = 0; i < 32; i++) { const t = i * 0.25; r.puff(t, 0.018, 0.7, 0.3, i % 4 ? 0.22 : 0.4); if (i % 8 === 0) { r.blip(t, 0.3, 74, 42, 0.9, 0.02); r.puff(t, 0.1, 0.2, 0.03, 0.7); } if (i % 8 === 4) ring(t + 0.01, 410, 0.28, 0.5); if (i % 16 === 11) ring(t, 655, 0.16, 0.7); }
    r.puff(2.55, 0.9, 0.7, 0.3, 0.32); r.puff(6.3, 1.2, 0.6, 0.35, 0.26); for (let t = 0; t < 8; t += 1 / 6) r.blip(t + R.next() * 0.004, 0.012, 2300, 1900, 0.1, 0.1); for (let i = 0; i < r.b.length; i++) { const t = i / SR; r.b[i] += (Math.sin(TAU * 50 * t) * 0.16 + Math.sin(TAU * 100 * t) * 0.1 + Math.sin(TAU * 150.125 * t) * 0.05) * (0.8 + 0.2 * Math.sin(TAU * t / 2)); } return r.b; } },
  drips: { v: 1, make() { const r = new Ring(11, 83), { R } = r; for (let i = 0; i < 13; i++) { const t = R.next() * 11, f = 650 + R.next() * 1300, a = 0.25 + R.next() * 0.6; for (let e = 0; e < 5; e++) r.blip(t + e * (0.17 + R.next() * 0.03), 0.09, f, f * 1.7, a * 0.42 ** e, 0.03); } return r.b; } },
  flesh: { v: 1, make() { const r = new Ring(9.6, 97), { R } = r; for (let i = 0; i < 8; i++) { const t = i * 1.2; r.blip(t, 0.26, 58, 36, 1.1, 0.06); r.blip(t + 0.3, 0.3, 50, 32, 0.75, 0.06); } for (let i = 0; i < 26; i++) { const t = R.next() * 9.6, f = 120 + R.next() * 260; r.blip(t, 0.08 + R.next() * 0.16, f, f * (R.next() < 0.5 ? 2 : 0.5), 0.16 + R.next() * 0.16, 0.2); r.puff(t, 0.1, 0.16, 0.03, 0.4); } const n = noise('p', 9.6, 5); let l = 0; for (let i = 0; i < r.b.length; i++) { l += 0.06 * (n[i] - l); r.b[i] += l * 1.5 * Math.max(0, Math.sin(TAU * i / SR / 4.8)) ** 2; } return r.b; } },
  shimmer: { v: 1, make() { const r = new Ring(12, 101), { R } = r; for (let p = 0; p < 16; p++) { const m = [79, 84, 86, 88, 91, 93, 96, 98][p % 8] + (p > 7 ? 12 : 0), f = Math.round(mtof(m) * 12) / 12 + (p % 3) / 12, c = 1 + Math.floor(R.next() * 3), ph = R.next() * TAU, a = 0.12 / (1 + p * 0.09); for (let i = 0; i < r.b.length; i++) { const t = i / SR, e = 0.5 + 0.5 * Math.sin(TAU * c * t / 12 + ph); r.b[i] += Math.sin(TAU * f * t) * a * e * e * e; } } return r.b; } },
  whisper: { v: 1, make() { // 冥河低语：噪声经游走的双共振峰，按“音节”起落
    const r = new Ring(12, 113), { R } = r; const V = [[320, 2300], [620, 1250], [440, 1900], [360, 820], [700, 1700]];
    for (let t = 0; t < 11.6;) { if (R.next() < 0.2) { t += 0.5 + R.next() * 1.1; continue; } const d = 0.12 + R.next() * 0.24, [a, b] = V[Math.floor(R.next() * 5)], [c, e] = V[Math.floor(R.next() * 5)], g = 0.5 + R.next() * 0.5; let s1 = 0, s2 = 0, u1 = 0, u2 = 0; r.at(t, d, (_s, k) => { const w = R.next() * 2 - 1, f1 = TAU * (a + (c - a) * k) / SR, f2 = TAU * (b + (e - b) * k) / SR; const y1 = 1.976 * Math.cos(f1) * s1 - 0.9761 * s2 + w * 0.05; s2 = s1; s1 = y1; const y2 = 1.97 * Math.cos(f2) * u1 - 0.9702 * u2 + w * 0.05; u2 = u1; u1 = y2; return (y1 * 0.7 + y2) * g * Math.sin(Math.PI * k); }); t += d * (0.8 + R.next() * 0.5); }
    return r.b; } },
  stream: { v: 1, make() { const r = new Ring(7, 127), { R } = r; for (let i = 0; i < 620; i++) { const f = 350 + R.next() ** 1.6 * 1900; r.blip(R.next() * 7, 0.025 + R.next() * 0.06, f, f * (1.1 + R.next() * 0.7), 0.05 + R.next() ** 3 * 0.35, 0.15); } const n = noise('p', 7, 9); let l = 0; for (let i = 0; i < r.b.length; i++) { l += 0.2 * (n[i] - l); r.b[i] += l * 0.4; } return r.b; } },
};
/** 循环归一到统一 RMS（峰值封顶） */
export function loopWave(id: string): Wave { const b = LOOPS[id].make(); let s = 0, m = 0; for (let i = 0; i < b.length; i++) { s += b[i] * b[i]; m = Math.max(m, Math.abs(b[i])); } const k = Math.min(0.1 / Math.sqrt(s / b.length + 1e-12), 0.95 / (m + 1e-9)); for (let i = 0; i < b.length; i++) b[i] *= k; return b; }

/** 混响脉冲：早期反射 + 渐暗的指数尾，立体声去相关。卷积器要求采样率与上下文一致，故按 sr 生成 */
export function impulse(dur: number, dark: number, sr: number, seed = 1): [Wave, Wave] {
  const mk = (s: number) => { const n = Math.floor(sr * dur), b = new Float32Array(n), R = new Rng(s); let lp = 0, e = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = 1 - (1 - Math.max(0.03, dark * Math.exp(-t * 2.2 / dur))) ** (SR / sr); lp += k * (R.next() * 2 - 1 - lp); const v = lp / Math.sqrt(k) * Math.exp(-6.4 * t / dur) * Math.min(1, t / 0.03); b[i] = v; } for (let i = 0; i < 9; i++) { const t = 0.011 + R.next() * 0.07; b[Math.floor(t * sr)] += (R.next() < 0.5 ? -1 : 1) * 1.6 * Math.exp(-t * 18); } for (const x of b) e += x * x; const k = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) b[i] *= k; return b; };
  return [mk(seed * 3 + 1), mk(seed * 3 + 2)];
}

// ───────── 响度测量（K 计权近似，60ms 窗最大值） ─────────
export function measure(d: ArrayLike<number>, sr = SR, win = 0.06): { peak: number; loud: number; rms: number; bad: number } {
  let peak = 0, bad = 0, h = 0, x1 = 0, l = 0, acc = 0, all = 0, loud = 0, c = 0; const w = Math.max(1, Math.floor(sr * win)), kh = Math.exp(-TAU * 90 / sr), kl = 1 - Math.exp(-TAU * 1700 / sr);
  for (let i = 0; i < d.length; i++) { const x = d[i]; if (!Number.isFinite(x)) { bad++; continue; } const a = Math.abs(x); if (a > peak) peak = a; h = kh * (h + x - x1); x1 = x; l += kl * (h - l); const y = l + (h - l) * 1.55; acc += y * y; all += y * y; if (++c === w) { loud = Math.max(loud, acc / w); acc = 0; c = 0; } }
  return { peak, loud: Math.sqrt(Math.max(loud, c ? acc / w : 0)), rms: Math.sqrt(all / Math.max(1, d.length)), bad };
}
/** 把一个采样混入 dst：线性插值变速；off 秒后提前制音；bend=[起始半音差, 归位时间常数]。乐队的打击/拨弦声部都在此合流，避免成百个音频节点 */
export function mixIn(dst: Wave, at: number, src: Wave, v: number, rate = 1, off?: number, bend?: [number, number]) {
  const n = src.length, N = dst.length, i0 = Math.max(0, Math.round(at * SR)); let i = i0;
  if (rate === 1 && !bend) { const e = Math.min(N, i0 + n, off === undefined ? Infinity : i0 + Math.round(off * SR)); for (let j = 0; i < e; i++, j++) dst[i] += src[j] * v; if (off !== undefined) { const kr = Math.exp(-1 / (0.05 * SR)); let g = v; for (let j = i - i0; j < n && i < N && g > v * 0.003; i++, j++) { dst[i] += src[j] * g; g *= kr; } } return; }
  const rel = off === undefined ? Infinity : i0 + Math.round(off * SR), kr = Math.exp(-1 / (0.05 * SR)), hold = i0 + 0.03 * SR, kb = bend ? 1 - Math.exp(-1 / (bend[1] * SR)) : 0; let p = 0, g = v, r = bend ? rate * 2 ** (bend[0] / 12) : rate;
  for (; i < N; i++) { const j = p | 0; if (j + 1 >= n) break; const a = src[j]; dst[i] += (a + (src[j + 1] - a) * (p - j)) * g; if (i >= rel) { g *= kr; if (g < v * 0.003) break; } if (bend && i > hold) r += (rate - r) * kb; p += r; }
}
