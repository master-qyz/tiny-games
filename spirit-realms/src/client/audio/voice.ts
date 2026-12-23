/** 灵兽叫声：体型决定基频与共鸣腔，叫型(按物种指定，缺省按体态/家族推导)决定轮廓，元素决定尾韵，情绪调制音高/粗糙度/时长。 */
import type { Element, SpeciesDef } from '../../shared/types';
import { getSpecies } from '../../shared/data';
import { hashStr } from '../../shared/math';
import type { Syn } from './synth';
import { TEX } from './elements';

/** p：起始时刻 t、响度 v、基频 f、腔体系数 k、音高走势 u(>1 上扬)、粗糙 r(0..1)、时长系数 q、次数 n、个体随机 h(0..1) */
interface P { s: Syn; t: number; v: number; f: number; k: number; u: number; r: number; q: number; n: number; h: number }
interface Voc { w?: OscillatorType | 'voice'; form?: [number, number][]; br?: number; vib?: [number, number]; rough?: number; rate?: number; drive?: number; a?: number; sub?: number }
/** 声带 + 三共振峰。fs：音高关键点；form：[F1,F2] 起止（会按体型缩放） */
function voc(p: P, t: number, d: number, fs: number[], v: number, o: Voc = {}) {
  const { s } = p, c = s.c, out = s.gain(1), form = o.form ?? [[700, 1500], [550, 1200]], rg = Math.min(1, (o.rough ?? 0) + p.r * 0.7), k = p.k; let bus: AudioNode = out;
  if (o.drive || p.r > 0.4) bus = s.drive(o.drive ?? 2.5, out);
  const src = c.createGain(); src.gain.setValueAtTime(0, t); src.gain.linearRampToValueAtTime(v, t + Math.min(d * 0.4, o.a ?? 0.03)); src.gain.linearRampToValueAtTime(v * 0.75, t + d * 0.65); src.gain.linearRampToValueAtTime(0, t + d);
  const amp = rg > 0.05 ? s.am(t, d + 0.05, (o.rate ?? 38) * (0.9 + p.h * 0.3), rg, src, 'triangle') : src;
  for (const m of o.sub ? [1, 0.5] : [1]) {
    const os = c.createOscillator(); if (o.w && o.w !== 'voice') os.type = o.w; else os.type = 'sawtooth';
    const n = 32, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * (fs.length - 1), j = Math.min(fs.length - 2, Math.floor(x)), y = x - j, e = y * y * (3 - 2 * y); cv[i] = p.f * m * fs[j] * (fs[j + 1] / fs[j]) ** e * (1 + (s.R() - 0.5) * (0.012 + rg * 0.05)); }
    os.frequency.setValueCurveAtTime(cv, t, d); if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg).connect(os.detune); l.start(t); l.stop(t + d); }
    os.connect(m === 1 ? amp : s.gain(o.sub!, amp)); os.start(t); os.stop(t + d + 0.02);
  }
  if (o.br) { const g = s.gain(o.br, amp); s.noise(t, d, 0.5, 2200, 1600, { to: g, a: 0.02, hold: d * 0.6, q: 0.4 }); }
  [[0, 1, 5], [1, 0.75, 7]].forEach(([i, g, q]) => { const b = c.createBiquadFilter(), z = s.gain(g * 2.2, bus); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(form[0][i] * k, t); b.frequency.linearRampToValueAtTime(form[form.length - 1][i] * k, t + d); src.connect(b).connect(z); });
  src.connect(s.filt('lowpass', 2600 * k ** 0.5, 0.5, s.gain(0.22, bus)));
}
const rep = (p: P, gap: number, f: (t: number, i: number) => void, n = p.n) => { for (let i = 0; i < n; i++) f(p.t + i * gap * p.q, i); };
type Cry = (p: P) => void;
const CRY: Record<string, Cry> = {
  squeak: p => rep(p, 0.17, (t, i) => p.s.tone(t, 0.13 * p.q, p.f * 1.5, p.f * 1.5 * (1.35 * p.u + i * 0.1), p.v * 0.7, { a: 0.02, w: 'triangle', vib: [30, 50] })),
  yip: p => rep(p, 0.2, (t, i) => voc(p, t, (i === p.n - 1 ? 0.26 : 0.13) * p.q, i === p.n - 1 ? [1, 1.7 * p.u, 0.9] : [1.1, 1.5 * p.u, 1.1], p.v, { form: [[620, 1900], [980, 1500]], br: 0.35, a: 0.012 })),
  chitter: p => rep(p, 0.075, (t, i) => voc(p, t, 0.055 * p.q, [1.3 + (i % 3) * 0.16, 1.1], p.v * (0.6 + 0.4 * Math.sin(i + 1)), { form: [[800, 2300]], br: 0.3, a: 0.006 }), p.n * 3 + 2),
  grunt: p => rep(p, 0.24, (t, i) => voc(p, t, 0.17 * p.q, [0.62, 0.8 * p.u, 0.5], p.v * (1 - i * 0.12), { rough: 0.7, rate: 31, br: 0.6, form: [[430, 1100], [380, 900]], a: 0.01, sub: 0.6 })),
  meow: p => voc(p, p.t, 0.75 * p.q, [0.95, 1.35 * p.u, 1.25, 0.85], p.v, { form: [[420, 2300], [900, 1500], [480, 1000]], vib: [6, 25], a: 0.07, br: 0.12 }),
  howl: p => voc(p, p.t, 1.9 * p.q, [0.75, 1.15, 1.32 * p.u, 1.28, 0.9], p.v, { form: [[420, 900], [520, 1050], [380, 800]], vib: [5, 28], a: 0.2, br: 0.18 }),
  bark: p => rep(p, 0.25, t => voc(p, t, 0.16 * p.q, [0.9, 1.25 * p.u, 0.7], p.v, { rough: 0.35, form: [[700, 1500], [500, 1100]], br: 0.4, a: 0.008, drive: 2 })),
  baa: p => voc(p, p.t, 0.85 * p.q, [1, 1.12 * p.u, 0.95], p.v, { rough: 0.75, rate: 10.5, form: [[720, 1750], [650, 1600]], a: 0.04, br: 0.1 }),
  bugle: p => { voc(p, p.t, 1.35 * p.q, [1.1, 2.3 * p.u, 2.6 * p.u, 1.7], p.v, { form: [[600, 1300], [800, 1700], [500, 1100]], vib: [6.5, 18], a: 0.12, br: 0.16, sub: 0.5 }); p.s.tone(p.t + 0.1, 1.2 * p.q, p.f * 4.6, p.f * 4.2, p.v * 0.12, { a: 0.3, vib: [6, 20] }); },
  bellow: p => { voc(p, p.t, 1.25 * p.q, [0.7, 1.05 * p.u, 0.95, 0.6], p.v, { rough: 0.5, rate: 27, form: [[420, 950], [560, 1150], [340, 780]], drive: 3, sub: 0.8, br: 0.4, a: 0.09 }); p.s.noise(p.t, 1.2 * p.q, p.v * 0.4, 130, 70, { type: 'lowpass', col: 'b', a: 0.2 }); },
  roar: p => { voc(p, p.t, 1.7 * p.q, [0.9, 1.45 * p.u, 1.2, 0.6], p.v, { rough: 0.65, rate: 34, form: [[480, 1200], [820, 1650], [380, 850]], drive: 4, sub: 0.9, br: 0.8, a: 0.12 }); voc(p, p.t + 0.03, 1.6 * p.q, [1.36, 2.1 * p.u, 1.75, 0.85], p.v * 0.4, { rough: 0.5, rate: 47, drive: 3, a: 0.16, form: [[700, 1900], [1000, 2300], [500, 1300]] }); p.s.noise(p.t, 1.9 * p.q, p.v * 0.8, 170, 55, { type: 'lowpass', col: 'b', a: 0.15 }); },
  screech: p => rep(p, 0.5, t => { voc(p, t, 0.48 * p.q, [2.1, 2.7 * p.u, 2.3, 1.7], p.v, { form: [[1500, 3000], [1200, 2500]], rough: 0.3, rate: 62, br: 0.5, a: 0.02 }); }, Math.max(1, p.n - 1)),
  caw: p => rep(p, 0.38, t => voc(p, t, 0.3 * p.q, [0.8, 0.95 * p.u, 0.62], p.v, { rough: 0.9, rate: 44, form: [[900, 1700], [700, 1400]], br: 0.7, drive: 3, a: 0.015 })),
  hoot: p => { const w = 'xiao', f = p.f * 0.72; p.s.tone(p.t, 0.17 * p.q, f, f * 0.98, p.v * 0.7, { w, a: 0.03 }); p.s.tone(p.t + 0.27 * p.q, 0.62 * p.q, f * 1.06 * p.u, f * 0.86, p.v, { w, a: 0.06, vib: [7, 22] }); },
  chirp: p => rep(p, 0.11, (t, i) => { const f = p.f * (2.4 + ((i * 5 + Math.floor(p.h * 7)) % 4) * 0.42); p.s.tone(t, 0.085 * p.q, f, f * (i % 2 ? 0.72 : 1.4 * p.u), p.v * 0.65, { a: 0.01, vib: [44, 70] }); }, p.n + 2),
  trill: p => { rep(p, 0.052, (t, i) => p.s.tone(t, 0.06, p.f * 2 * (i % 2 ? 1.19 : 1) * p.u ** (i / 8), p.f * 2.05 * (i % 2 ? 1.19 : 1), p.v * 0.5, { a: 0.008 }), 11); p.s.tone(p.t + 0.58 * p.q, 0.42 * p.q, p.f * 2.4, p.f * 3.2 * p.u, p.v * 0.6, { a: 0.03, vib: [9, 40] }); },
  bat: p => rep(p, 0.07, (t, i) => p.s.tone(t, 0.045, p.f * (5.5 + (i % 3)), p.f * 3, p.v * 0.6, { a: 0.004, w: 'triangle' }), p.n * 2 + 2),
  hiss: p => { p.s.noise(p.t, 0.85 * p.q, p.v, 5200, 3600, { col: 'w', a: 0.12, hold: 0.25, q: 0.9 }); const g = p.s.am(p.t + 0.1, 0.8 * p.q, 27, 1, p.s.out, 'square'); p.s.noise(p.t + 0.1, 0.7 * p.q, p.v * 0.6, 6800, 7600, { col: 'w', a: 0.2, q: 2, to: g }); voc(p, p.t, 0.5 * p.q, [0.5, 0.62 * p.u, 0.42], p.v * 0.3, { rough: 0.8, rate: 30, br: 0.4 }); },
  clicks: p => rep(p, 0.075, (t, i) => { p.s.smp('log', 76 - Math.log2(p.k) * -8 + (i % 3) * 3, t, p.v * 0.6); p.s.grit(t, 2600, p.v * 0.5, 0.008); }, p.n * 2 + 1),
  stridul: p => rep(p, 0.23, t => { const g = p.s.am(t, 0.2, 58 + p.h * 40, 1, p.s.out, 'square'); p.s.tone(t, 0.18 * p.q, p.f * 4.6, p.f * 4.6 * p.u, p.v * 0.5, { w: 'triangle', to: g, a: 0.03 }); }),
  buzz: p => { const g = p.s.am(p.t, 0.8 * p.q, 19, 0.6, p.s.filt('bandpass', 1500 * p.k, 0.7)); p.s.tone(p.t, 0.75 * p.q, p.f * 0.42, p.f * 0.52 * p.u, p.v * 0.9, { w: 'sawtooth', to: g, a: 0.08, vib: [9, 90] }); p.s.tone(p.t, 0.75 * p.q, p.f * 0.63, p.f * 0.78 * p.u, p.v * 0.5, { w: 'square', to: g, a: 0.1, vib: [7, 90] }); },
  song: p => { const f = p.f * 1.5; [[1, 1.5 * p.u, 0], [1.5, 1.12, 0.55], [1.12, 1.68 * p.u, 1]].forEach(([a, b, d], i) => { p.s.tone(p.t + d * p.q, 0.85 * p.q, f * a, f * b, p.v * 0.55, { a: 0.22, vib: [5, 24], w: i % 2 ? 'glassy' : 'xun' }); p.s.tone(p.t + d * p.q, 0.8 * p.q, f * a * 2.01, f * b * 2.01, p.v * 0.12, { a: 0.3 }); }); },
  whale: p => { voc(p, p.t, 1.5 * p.q, [1.3, 0.8, 1.7 * p.u, 2.1], p.v, { w: 'triangle', form: [[260, 800], [520, 1300]], vib: [4, 20], a: 0.3 }); voc(p, p.t + 1.15 * p.q, 1.2 * p.q, [2.6, 3.4 * p.u, 1.4], p.v * 0.5, { w: 'triangle', form: [[500, 1200], [300, 800]], vib: [5, 30], a: 0.25 }); p.s.tone(p.t, 2.2 * p.q, p.f * 0.5, p.f * 0.42, p.v * 0.6, { a: 0.5 }); },
  blorp: p => rep(p, 0.17, (t, i) => { p.s.tone(t, 0.15 * p.q, p.f * (0.6 + i * 0.12), p.f * (1.5 + i * 0.25) * p.u, p.v * 0.8, { a: 0.03, w: 'triangle' }); p.s.bub(t + 0.08, p.f * 1.8, p.v * 0.4); }),
  bubbly: p => { rep(p, 0.13, (t, i) => { p.s.tone(t, 0.12, p.f * (1.5 + i * 0.3), p.f * (2.2 + i * 0.35) * p.u, p.v * 0.6, { a: 0.02, vib: [26, 70] }); }); p.s.many(5, p.t, 0.45, x => p.s.bub(x, p.s.rr(500, 1300), p.v * 0.35)); },
  clam: p => { p.s.smp('log', 58, p.t, p.v * 0.8); p.s.smp('log', 63, p.t + 0.12, p.v * 0.6); [79, 84, 91].forEach((m, i) => p.s.smp('celesta', m, p.t + 0.18 + i * 0.07, p.v * 0.4)); },
  whistle: p => rep(p, 0.34, (t, i) => { p.s.tone(t, 0.32 * p.q, p.f * (1.5 + i * 0.25), p.f * (2.1 + i * 0.3) * p.u, p.v * 0.55, { a: 0.07, vib: [6, 25], w: 'xiao' }); p.s.noise(t, 0.3 * p.q, p.v * 0.18, p.f * 3, p.f * 4.4, { q: 5, a: 0.07 }); }, Math.max(1, p.n - 1)),
  whirr: p => { const g = p.s.am(p.t, 0.95 * p.q, 15, 0.8); [0, 4, 7].forEach((n, i) => p.s.tone(p.t + i * 0.13, 0.55 * p.q, p.f * 1.1 * 2 ** (n / 12), p.f * 1.1 * 2 ** (n / 12) * p.u, p.v * 0.4, { w: 'flute', to: g, a: 0.06 })); p.s.noise(p.t, 0.85 * p.q, p.v * 0.3, 700, 1700, { q: 2, a: 0.25, to: g }); },
  poof: p => { p.s.tone(p.t, 0.14, p.f * 0.7, p.f * 1.5 * p.u, p.v * 0.8, { a: 0.01 }); p.s.noise(p.t + 0.05, 0.35 * p.q, p.v * 0.5, 800, 2600, { a: 0.03 }); rep(p, 0.12, (t, i) => p.s.smp('log', 72 + i * 4, t + 0.12, p.v * 0.4)); },
  ghost: p => { const f = p.f; for (const d of [1, 1.012]) p.s.tone(p.t, 1.25 * p.q, f * 1.4 * d, f * 1.05 * p.u * d, p.v * 0.4, { a: 0.45, vib: [5.4, 45], w: 'glassy' }); p.s.noise(p.t, 1.1 * p.q, p.v * 0.4, f * 5, f * 2.6, { q: 6, a: 0.5 }); p.s.smp('glass', 79, p.t + 0.75 * p.q, p.v * 0.3); },
  beep: p => rep(p, 0.12, (t, i) => p.s.tone(t, 0.09, p.f * [1.5, 2.2, 1.8, 2.7][(i + Math.floor(p.h * 4)) % 4], p.f * [1.6, 2, 2.2, 2.9][(i + Math.floor(p.h * 4)) % 4] * p.u, p.v * 0.45, { w: 'square', a: 0.004, to: p.s.filt('lowpass', 3200) }), p.n + 1),
  ribbit: p => rep(p, 0.3, t => { const g = p.s.am(t, 0.24, 41, 0.95, p.s.filt('bandpass', 980 * p.k, 1.2), 'square'); p.s.tone(t, 0.22 * p.q, p.f * 0.55, p.f * 0.8 * p.u, p.v * 1.3, { w: 'sawtooth', to: g, a: 0.03 }); }, Math.max(2, p.n)),
  golem: p => { const g = p.s.drive(3); p.s.fm(p.t, 0.95 * p.q, p.f * 0.8, 1.41, 3, p.v * 0.5, { f1: p.f * 0.6 * p.u, a: 0.06, to: g }); p.s.smp('metal', 50 + p.h * 6, p.t, p.v * 0.5); p.s.smp('metal', 45, p.t + 0.45 * p.q, p.v * 0.4); p.s.noise(p.t, 0.9 * p.q, p.v * 0.6, 240, 110, { type: 'lowpass', a: 0.15 }); },
  titan: p => { const g = p.s.drive(3); for (const m of [1, 1.5, 2.01]) p.s.tone(p.t, 1.7 * p.q, p.f * m, p.f * m * 0.94 * p.u, p.v * 0.3, { w: 'sawtooth', a: 0.12, hold: 0.7, to: p.s.filt('lowpass', 1300, 1, g), vib: [4, 14] }); p.s.fm(p.t, 1.5 * p.q, p.f * 1.5, 2.76, 2.5, p.v * 0.25, { a: 0.05 }); [0, 0.5, 1].forEach(d => p.s.smp('metal', 40, p.t + d * p.q, p.v * 0.6)); p.s.noise(p.t, 1.6, p.v * 0.5, 120, 60, { type: 'lowpass', col: 'b', a: 0.1 }); },
  cuckoo: p => { p.s.smp('tick', 0, p.t, p.v * 0.6); p.s.tone(p.t + 0.06, 0.2, p.f * 1.5 * p.u, p.f * 1.48, p.v * 0.6, { w: 'xiao', a: 0.02 }); p.s.tone(p.t + 0.33, 0.34, p.f * 1.19, p.f * 1.17, p.v * 0.6, { w: 'xiao', a: 0.02 }); p.s.smp('tick', -3, p.t + 0.3, p.v * 0.6); p.s.smp('box', 84, p.t + 0.62, p.v * 0.3); },
  boing: p => { p.s.tone(p.t, 0.5 * p.q, p.f * 1.3, p.f * 0.7, p.v * 0.8, { w: 'triangle', a: 0.01, vib: [13, 260] }); p.s.tone(p.t + 0.34 * p.q, 0.24, p.f * 1.1, p.f * 2 * p.u, p.v * 0.5, { a: 0.03 }); },
  hum: p => { voc(p, p.t, 1.1 * p.q, [1, 1.2 * p.u, 1.12, 1], p.v * 0.9, { form: [[380, 900], [520, 1250]], vib: [5, 18], a: 0.2 }); p.s.smp('zhong', 74, p.t + 0.3, p.v * 0.4); },
  sword: p => { [83, 88, 95].forEach((m, i) => p.s.smp('metal', m, p.t + i * 0.09, p.v * 0.4)); p.s.noise(p.t, 0.5 * p.q, p.v * 0.4, 2200, 6400, { a: 0.3, q: 3 }); p.s.tone(p.t, 1.1 * p.q, 1244 * p.u, 1318 * p.u, p.v * 0.16, { a: 0.35, vib: [7, 14] }); },
  creak: p => { const f = p.s.filt('bandpass', 760, 3); p.s.tone(p.t, 0.4 * p.q, 72, 140 * p.u, p.v * 0.9, { w: 'sawtooth', to: f, a: 0.08, vib: [21, 180] }); rep(p, 0.13, (t, i) => voc(p, t + 0.38, 0.1, [0.9 - i * 0.08, 0.6], p.v * 0.8, { rough: 0.6, rate: 40, form: [[600, 1100]], a: 0.006 })); p.s.smp('log', 46, p.t + 0.78 * p.q, p.v * 0.8); },
  trumpet: p => { voc(p, p.t, 0.95 * p.q, [0.8, 1.1, 1.5 * p.u, 1.15], p.v, { form: [[520, 1250], [900, 1900], [480, 1000]], vib: [6, 24], a: 0.09, br: 0.12 }); [91, 88, 84].forEach((m, i) => p.s.smp('box', m, p.t + 0.35 + i * 0.12, p.v * 0.24)); },
  scrape: p => { rep(p, 0.17, t => { const g = p.s.am(t, 0.16, 90, 1, p.s.out, 'square'); p.s.noise(t, 0.15 * p.q, p.v * 0.9, 2600, 4600 * p.u, { q: 4, a: 0.02, to: g }); }); p.s.tone(p.t, 0.8 * p.q, p.f * 1.9, p.f * 0.8, p.v * 0.3, { a: 0.25, vib: [8, 60] }); },
};
/** 物种 → 叫型[:音高倍率[:次数]] */
const OF: Record<string, string> = {
  mossbun: 'squeak:1:2', leafox: 'yip:1.1:3', galehawk: 'screech:1.1:2', pebblehog: 'grunt:1:2', dewmoth: 'stridul:1:2', verdantstag: 'bugle:1.25', cindercub: 'chitter:1:2', magmole: 'grunt:0.8:3', sandviper: 'hiss', ashvulture: 'caw:0.95:2', glassscarab: 'clicks:1:2', magmadon: 'bellow:0.9',
  snowpaw: 'chitter:1.15:1', frostowl: 'hoot', icicrab: 'clicks:0.8:3', auroray: 'song:1.1', yetimp: 'bark:0.9:3', frostwyrm: 'roar:1.1', bubblefin: 'bubbly:1:3', coralturtle: 'hum:0.6', voltel: 'buzz:1.2', inkoct: 'blorp:0.8:3', pearlclam: 'clam', leviakun: 'whale:1.2',
  cloudsheep: 'baa:0.95', thunderlark: 'chirp:1:4', windkoi: 'whistle:1.1:3', starbeetle: 'stridul:0.8:3', pinwheel: 'whirr', skyqilin: 'bugle:0.95', soulcat: 'meow:1.05', gravebat: 'bat:1:3', bonewolf: 'howl:1.05', lanternfungus: 'poof:0.9:2', mirrorwraith: 'ghost:1.2', ninefox: 'howl:2.1',
  gearmouse: 'beep:1.3:3', magnetoad: 'ribbit:0.9:2', dronebee: 'buzz:1.6', furnagolem: 'golem', clockowl: 'cuckoo:1.2', mechtitan: 'titan', chaosmochi: 'boing:1.1', phoenixling: 'trill:1.3', baize: 'hum:1.05', taotiecub: 'bark:0.7:2', jadeserpent: 'song:0.9', primordragon: 'roar:1.05',
  swordspirit: 'sword', mimicchest: 'creak:0.6:4', dreamtapir: 'trumpet:0.95', voidmantis: 'scrape:1:3',
};
const PLAN: Record<string, string> = { quad: 'yip', biped: 'bark', bird: 'chirp', bat: 'bat', serpent: 'hiss', dragon: 'roar', fish: 'bubbly', whale: 'whale', manta: 'song', turtle: 'hum', crab: 'clicks', octopus: 'blorp', clam: 'clam', moth: 'stridul', beetle: 'clicks', mantis: 'scrape', toad: 'ribbit', blob: 'boing', mushroom: 'poof', pinwheel: 'whirr', ghost: 'ghost', golem: 'golem', drone: 'buzz', chest: 'creak', swords: 'sword' };
/** 情绪 → [音高, 走势, 粗糙, 时长, 次数增量, 音量] */
const MOOD: Record<string, [number, number, number, number, number, number]> = { call: [1, 1, 0, 1, 0, 1], idle: [1.05, 1, 0, 0.8, -1, 0.7], happy: [1.16, 1.18, 0, 0.85, 1, 1], angry: [0.86, 0.94, 0.55, 0.9, 0, 1.1], hurt: [1.2, 0.72, 0.35, 0.5, -2, 1], die: [0.92, 0.5, 0.2, 1.5, 0, 0.9], roar: [0.8, 1.05, 0.6, 1.2, 1, 1.2] };
const GENERIC = { id: '?', element: 'wood' as Element, body: { plan: 'quad', size: 1 } } as unknown as SpeciesDef;

export function beastCall(s: Syn, sp: string, mood = 'call', t = 0, vol = 1) {
  const d = getSpecies(sp) ?? GENERIC, [k0, pm, n0] = (OF[sp] ?? PLAN[d.body.plan] ?? 'yip').split(':'), m = MOOD[mood] ?? MOOD.call, h = hashStr(sp) % 997 / 997, z = Math.max(0.4, d.body.size);
  // 咆哮：大型首领以本嗓叠加通用低吼，体小者仅加粗糙
  const p: P = { s, t, v: 0.6 * vol * m[5], f: 520 * z ** -0.86 * (+(pm ?? 1) || 1) * m[0] * (0.95 + h * 0.1), k: Math.min(1.6, Math.max(0.5, 1.05 * z ** -0.36)), u: m[1], r: m[2], q: m[3] * Math.min(1.5, 0.9 + z * 0.09), n: Math.max(1, +(n0 ?? 1) + m[4]), h };
  (CRY[k0] ?? CRY.yip)(p); if (mood === 'roar' && k0 !== 'roar') CRY.roar({ ...p, v: p.v * (z > 2 ? 0.55 : 0.2), f: Math.max(58, p.f * (k0 === 'howl' ? 0.42 : 0.62)) });
  if (mood === 'happy') { const b = 79 + Math.floor(h * 4) * 2; s.smp('box', b, t + 0.12, 0.2 * vol); s.smp('box', b + 7, t + 0.22, 0.2 * vol); }
  if (mood === 'die') s.noise(t + 0.5, 0.9, 0.16 * vol, 900, 260, { a: 0.4 });
  if (mood !== 'hurt') TEX[d.element].whoosh(s, t + 0.04, 0.45, (mood === 'roar' ? 0.35 : mood === 'angry' ? 0.18 : 0.1) * vol);
  if (mood === 'roar') TEX[d.element].hit(s, t + 0.08, 0.3 * vol, 0.8);
}
