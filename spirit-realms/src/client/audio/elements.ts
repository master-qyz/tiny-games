/** 九元素音色：whoosh=掠过/蓄势 hit=爆发(k 0..1 体量) hold=持续质感。技能音效 = 元素音色 × op 包络。 */
import type { Element } from '../../shared/types';
import type { Syn } from './synth';

export interface Tex { whoosh(s: Syn, t: number, d: number, v: number): void; hit(s: Syn, t: number, v: number, k: number): void; hold(s: Syn, t: number, d: number, v: number): void }
const PEN = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const pen = (i: number, base = 72) => base + PEN[((i % 11) + 11) % 11];

export const TEX: Record<Element, Tex> = {
  fire: {
    whoosh(s, t, d, v) { s.noise(t, d, v, 260, 1500, { f2: 420, a: d * 0.35, q: 0.7 }); s.noise(t, d, v * 0.5, 120, 340, { type: 'lowpass', a: d * 0.3, col: 'b' }); s.many(7, t, d, x => s.grit(x, s.rr(1800, 4800), v * s.rr(0.1, 0.45), 0.009)); },
    hit(s, t, v, k) { s.tone(t, 0.3 + k * 0.45, 150 - k * 40, 38, v); s.noise(t, 0.35 + k * 0.6, v * 0.95, 2600, 180, { type: 'lowpass', a: 0.006 }); s.noise(t + 0.03, 0.25 + k * 0.4, v * 0.4, 700, 1400, { a: 0.05, q: 1 }); s.many(8 + k * 14, t + 0.04, 0.3 + k * 0.6, x => s.grit(x, s.rr(1500, 5200), v * s.rr(0.1, 0.5), s.rr(0.004, 0.014)), 1.5); },
    hold(s, t, d, v) { s.noise(t, d, v * 0.6, 420, 420, { type: 'lowpass', a: 0.15, hold: d * 0.6 }); s.many(Math.ceil(d * 9), t, d * 0.9, x => s.noise(x, s.rr(0.09, 0.22), v * s.rr(0.2, 0.6), s.rr(300, 700), s.rr(500, 1200), { a: 0.04 })); s.many(Math.ceil(d * 20), t, d * 0.9, x => s.grit(x, s.rr(1600, 5200), v * s.rr(0.08, 0.4), 0.008)); },
  },
  water: {
    whoosh(s, t, d, v) { s.noise(t, d, v * 0.8, 380, 1500, { f2: 600, q: 1.3, a: d * 0.4 }); s.many(6, t, d, (x, i) => s.bub(x, 380 + i * 130 + s.rr(0, 120), v * 0.35)); },
    hit(s, t, v, k) { s.tone(t, 0.22 + k * 0.2, 210, 62, v * 0.7); s.noise(t, 0.3 + k * 0.45, v * 0.8, 3200, 500, { q: 0.5, a: 0.004 }); s.noise(t + 0.05, 0.4 + k * 0.4, v * 0.3, 5200, 2600, { a: 0.06, q: 0.6 }); s.many(7 + k * 10, t + 0.03, 0.35 + k * 0.4, x => s.bub(x, s.rr(320, 1300), v * s.rr(0.15, 0.45)), 1.3); },
    hold(s, t, d, v) { s.noise(t, d, v * 0.5, 760, 900, { q: 0.9, a: 0.15, hold: d * 0.6 }); s.noise(t, d, v * 0.2, 2600, 2200, { q: 0.8, a: 0.2, hold: d * 0.55 }); s.many(Math.ceil(d * 22), t, d * 0.92, x => s.bub(x, s.rr(300, 1500), v * s.rr(0.08, 0.32))); },
  },
  ice: {
    whoosh(s, t, d, v) { s.noise(t, d, v * 0.55, 2600, 7000, { a: d * 0.4, q: 1.2, col: 'w' }); s.many(4, t, d * 0.8, (x, i) => s.smp('glass', 88 + pen(i * 2, 0), x, v * 0.2)); },
    hit(s, t, v, k) { s.tone(t, 0.16 + k * 0.2, 170, 58, v * 0.55); s.noise(t, 0.09, v * 0.8, 5200, 3000, { type: 'highpass', col: 'w', a: 0.001 }); s.many(10 + k * 12, t, 0.13 + k * 0.25, x => s.grit(x, s.rr(1800, 4600), v * s.rr(0.25, 0.8), s.rr(0.004, 0.012)), 1.4); s.many(4 + k * 4, t, 0.1 + k * 0.22, x => s.smp('glass', s.pick([86, 91, 93, 98, 100, 103]) - k * 5, x, v * s.rr(0.16, 0.34))); },
    hold(s, t, d, v) { s.noise(t, d, v * 0.3, 5200, 6400, { col: 'w', a: 0.25, hold: d * 0.5, q: 0.7 }); s.many(Math.ceil(d * 5), t, d * 0.8, x => s.smp('glass', s.pick([84, 86, 91, 93, 96, 98]), x, v * s.rr(0.1, 0.24))); s.many(Math.ceil(d * 12), t, d * 0.9, x => s.grit(x, s.rr(2600, 6000), v * s.rr(0.08, 0.35), 0.006)); },
  },
  thunder: {
    whoosh(s, t, d, v) { const g = s.gate(t, d, 70, 0.05, s.filt('bandpass', 1900, 0.8)); s.tone(t, d, 92, 210, v * 0.7, { w: 'sawtooth', to: g, a: d * 0.4 }); s.tone(t, d, 137, 330, v * 0.4, { w: 'square', to: g, a: d * 0.4 }); s.noise(t, d, v * 0.3, 2400, 5200, { col: 'w', a: d * 0.5, to: g }); },
    hit(s, t, v, k) { s.noise(t, 0.045, v * 1.2, 1700, 2600, { type: 'highpass', col: 'w', a: 0.001 }); s.tone(t, 0.11 + k * 0.08, 3100, 110, v * 0.5, { w: 'sawtooth', a: 0.001 }); const g = s.gate(t + 0.01, 0.2 + k * 0.35, 85, 0, s.filt('bandpass', 2600, 0.6)); s.noise(t + 0.01, 0.2 + k * 0.35, v * 0.95, 2600, 1400, { col: 'w', to: g }); s.tone(t, 0.25 + k * 0.5, 120, 36, v * 0.8); s.noise(t + 0.02, 0.3 + k * 0.9, v * 0.6, 1100, 90, { type: 'lowpass', a: 0.02 }); },
    hold(s, t, d, v) { const g = s.gate(t, d, 55, 0.08, s.filt('bandpass', 1500, 0.6)); s.tone(t, d, 100, 100, v * 0.5, { w: 'sawtooth', to: g, a: 0.05, hold: d * 0.7 }); s.tone(t, d, 151, 149, v * 0.35, { w: 'square', to: g, a: 0.05, hold: d * 0.7 }); s.noise(t, d, v * 0.35, 3200, 2800, { col: 'w', to: g, a: 0.05, hold: d * 0.6 }); s.tone(t, d, 50, 50, v * 0.25, { a: 0.1, hold: d * 0.6 }); },
  },
  wind: {
    whoosh(s, t, d, v) { s.noise(t, d, v * 0.95, 480, 2300, { f2: 800, q: 1.9, a: d * 0.42 }); s.noise(t + d * 0.08, d * 0.9, v * 0.3, 1100, 2900, { f2: 1500, q: 9, a: d * 0.4 }); },
    hit(s, t, v, k) { s.noise(t, 0.24 + k * 0.35, v, 1900, 320, { q: 0.7, a: 0.008 }); s.tone(t, 0.16 + k * 0.2, 130, 52, v * 0.5); s.noise(t + 0.05, 0.35 + k * 0.4, v * 0.45, 700, 2100, { f2: 900, q: 2.4, a: 0.1 }); s.noise(t + 0.02, 0.3 + k * 0.4, v * 0.16, 1700, 3300, { q: 11, a: 0.08 }); },
    hold(s, t, d, v) { const n = Math.max(2, Math.ceil(d * 2.6)); for (let i = 0; i < n; i++) s.noise(t + i * d / n * 0.86, d / n * 1.8, v * 0.55, s.rr(350, 600), s.rr(1200, 2100), { f2: s.rr(400, 800), q: 2, a: d / n * 0.7 }); s.noise(t, d, v * 0.12, 1300, 1900, { q: 12, a: d * 0.3, hold: d * 0.3 }); },
  },
  wood: {
    whoosh(s, t, d, v) { s.noise(t, d, v * 0.45, 600, 1500, { f2: 700, a: d * 0.4 }); s.many(16, t, d, x => s.noise(x, s.rr(0.012, 0.035), v * s.rr(0.2, 0.6), s.rr(2600, 5200), s.rr(2200, 4200), { col: 'w', q: 1, a: 0.004 })); },
    hit(s, t, v, k) { s.smp('log', 55 - k * 9, t, v * 0.95); s.smp('log', 62 - k * 9, t + 0.012, v * 0.5); s.tone(t, 0.16 + k * 0.2, 160, 60, v * 0.55); s.many(10 + k * 12, t + 0.02, 0.25 + k * 0.35, x => s.noise(x, s.rr(0.012, 0.04), v * s.rr(0.15, 0.5), s.rr(2200, 4800), s.rr(1800, 3600), { col: 'w', a: 0.003 }), 1.4); s.smp('ruan', pen(3 - Math.round(k * 2), 60), t + 0.02, v * 0.35); },
    hold(s, t, d, v) { s.many(Math.ceil(d * 26), t, d * 0.92, x => s.noise(x, s.rr(0.02, 0.06), v * s.rr(0.1, 0.4), s.rr(1800, 4200), s.rr(1600, 3600), { col: 'w', a: 0.008 })); const f = s.filt('bandpass', 720, 2.5); for (let i = 0; i < Math.ceil(d * 1.6); i++) s.tone(t + s.rr(0, d * 0.7), s.rr(0.18, 0.4), s.rr(52, 74), s.rr(70, 105), v * 0.45, { w: 'sawtooth', to: f, a: 0.06, vib: [23, 90] }); s.many(Math.ceil(d * 2.5), t, d * 0.7, (x, i) => s.smp('ruan', pen(i * 2 % 7, 60), x, v * 0.28)); },
  },
  rock: {
    whoosh(s, t, d, v) { s.noise(t, d, v * 0.9, 130, 420, { type: 'lowpass', f2: 180, a: d * 0.4, col: 'b' }); s.many(9, t, d, x => s.grit(x, s.rr(420, 1300), v * s.rr(0.25, 0.7), s.rr(0.012, 0.03))); },
    hit(s, t, v, k) { s.tone(t, 0.3 + k * 0.45, 118 - k * 26, 32, v * 1.1); s.noise(t, 0.16 + k * 0.3, v * 0.9, 1500, 130, { type: 'lowpass', a: 0.002 }); s.smp('log', 43 - k * 5, t, v * 0.6); s.smp('qing', 52 - k * 4, t, v * 0.12, 0.08); s.many(9 + k * 16, t + 0.03, 0.35 + k * 0.6, x => s.grit(x, s.rr(380, 1500), v * s.rr(0.2, 0.75), s.rr(0.01, 0.035)), 1.6); },
    hold(s, t, d, v) { s.noise(t, d, v * 1.1, 150, 130, { type: 'lowpass', col: 'b', a: 0.12, hold: d * 0.6 }); s.many(Math.ceil(d * 15), t, d * 0.9, x => s.grit(x, s.rr(300, 1100), v * s.rr(0.2, 0.6), s.rr(0.015, 0.04))); },
  },
  shadow: {
    whoosh(s, t, d, v) { s.noise(t, d, v * 0.6, 1300, 260, { q: 3.2, a: d * 0.65 }); const f = s.filt('lowpass', 900, 2); s.tone(t, d, 233, 98, v * 0.32, { w: 'sawtooth', to: f, a: d * 0.6 }); s.tone(t, d, 247, 92, v * 0.28, { w: 'sawtooth', to: f, a: d * 0.6 }); },
    hit(s, t, v, k) { s.tone(t, 0.4 + k * 0.5, 96, 28, v); const f = s.filt('lowpass', 1100 - k * 300, 1.5); for (const r of [1, 1.06, 1.414]) s.tone(t, 0.35 + k * 0.45, 174 * r, 82 * r, v * 0.24, { w: 'sawtooth', to: f, a: 0.004 }); s.noise(t, 0.4 + k * 0.4, v * 0.42, 2400, 900, { q: 3.5, a: 0.02 }); s.fm(t + 0.02, 0.45 + k * 0.4, 311, 1.414, 2.2, v * 0.12, { f1: 196 }); },
    hold(s, t, d, v) { const f = s.filt('lowpass', 420, 2); for (const x of [73.4, 74.6, 110.3]) s.tone(t, d, x, x * 0.985, v * 0.34, { w: 'sawtooth', to: f, a: 0.2, hold: d * 0.55 }); s.many(Math.ceil(d * 3), t, d * 0.8, x => s.noise(x, s.rr(0.18, 0.4), v * s.rr(0.15, 0.4), s.rr(900, 2300), s.rr(500, 1500), { q: 5, a: 0.1 })); },
  },
  light: {
    whoosh(s, t, d, v) { s.noise(t, d, v * 0.28, 3600, 8200, { col: 'w', a: d * 0.5, q: 0.9 }); for (let i = 0; i < 4; i++) s.smp('celesta', [84, 88, 91, 96][i], t + d * i * 0.2, v * 0.22); s.tone(t, d, 880, 1318, v * 0.12, { a: d * 0.5 }); },
    hit(s, t, v, k) { s.tone(t, 0.18 + k * 0.25, 190, 70, v * 0.55); s.noise(t, 0.12, v * 0.35, 6500, 5200, { type: 'highpass', col: 'w', a: 0.002 }); const b = 84 - Math.round(k) * 5; [0, 4, 7, 12, 16].forEach((n, i) => s.smp('celesta', b + n, t + i * 0.011, v * 0.3)); s.smp('zhong', b - 12, t, v * (0.2 + k * 0.25)); s.many(4 + k * 5, t + 0.06, 0.3 + k * 0.3, x => s.smp('glass', s.pick([96, 98, 100, 103]), x, v * 0.1)); },
    hold(s, t, d, v) { const g = s.am(t, d + 0.1, 6.5, 0.4); for (const [m, a] of [[76, 0.22], [83, 0.16], [88, 0.12], [91, 0.07]] as const) s.tone(t, d, 440 * 2 ** ((m - 69) / 12), 440 * 2 ** ((m - 69) / 12), v * a, { a: 0.15, hold: d * 0.6, to: g, w: 'glassy' }); s.many(Math.ceil(d * 6), t, d * 0.85, x => s.smp('celesta', s.pick([91, 93, 96, 98, 100]), x, v * s.rr(0.06, 0.15))); },
  },
};
/** 元素对应的“定音”，用于反应与界面点缀（五声内取音，任意两元素同响皆和谐） */
export const EL_NOTE: Record<Element, number> = { rock: 55, shadow: 57, fire: 60, wood: 62, water: 64, wind: 67, thunder: 69, light: 72, ice: 74 };
