// 打击与钟磬
import { Biquad, Rand, add, buf, burst, drive, fades, filt, grains, level, modes, mtof, room, sweep, type Gen, type Sample } from './core';
const out = (o: Float32Array, sr: number, loud: number, midi?: number, r = 0.08): Sample => { fades(o, sr, 0.0005, r); level([o], sr, loud, 0.96); return { sr, ch: [o], midi }; };
/** 鼓膜固有频率比（圆膜的贝塞尔零点） */
const MEM = [1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501];
export function* drum(o: { f: number; dur: number; t60: number; bend: number; skin: number; cut: number; sr?: number; loud?: number; seed?: number; wood?: number; mem?: number }): Gen<Sample> {
  const sr = o.sr ?? 24000, b = buf(o.dur, sr);
  sweep(b, sr, 0, o.dur, o.f * (1 + o.bend), o.f, 1, 6.9 * o.dur / o.t60, 0.12, 0.0015); yield;
  modes(b, sr, 0, MEM.slice(1).map((r, i) => [o.f * r, (o.mem ?? 0.3) / (1 + i * 0.55), o.t60 * 0.5 / (1 + i * 0.35)] as [number, number, number])); yield;
  burst(b, sr, { dur: 0.09, f0: o.cut, f1: o.cut * 0.4, q: 0.7, amp: o.skin, kind: 'lp', a: 0.01, k: 7, seed: o.seed ?? 3 }); burst(b, sr, { dur: 0.012, f0: o.cut * 2.4, q: 0.8, amp: o.skin * 0.5, a: 0.02, k: 5, seed: 9 });
  if (o.wood) modes(b, sr, 0.001, [[430, o.wood, 0.05], [760, o.wood * 0.7, 0.04], [1240, o.wood * 0.4, 0.03]]); drive(b, 1.15); return out(b, sr, o.loud ?? -13);
}
/** 大鼓、堂鼓、排鼓、手鼓 */
export const taiko = () => drum({ f: 62, dur: 1.7, t60: 1.5, bend: 0.75, skin: 1.1, cut: 900, wood: 0.12, loud: -12 });
export const tang = () => drum({ f: 118, dur: 0.9, t60: 0.7, bend: 0.4, skin: 1, cut: 1500, wood: 0.14, loud: -13.5 });
export const tom = () => tuned();
function* tuned(): Gen<Sample> { const s = yield* drum({ f: 164.81, dur: 1.1, t60: 0.95, bend: 0.22, skin: 0.6, cut: 1400, mem: 0.2, loud: -14, sr: 32000 }); s.midi = 52; return s; }
export const frame = () => drum({ f: 205, dur: 0.4, t60: 0.22, bend: 0.25, skin: 1.4, cut: 3200, wood: 0.1, loud: -15, sr: 32000 });
/** 鼓边 / 板 / 木鱼 / 竹 */
export function* wood(f: number, t60: number, hard: number, seed = 1): Gen<Sample> { const sr = 32000, b = buf(Math.max(0.16, t60 * 1.6), sr); modes(b, sr, 0, [[f, 1, t60], [f * 2.72, 0.42, t60 * 0.55], [f * 5.1, 0.16 * hard, t60 * 0.3], [f * 1.51, 0.2, t60 * 0.7]]); burst(b, sr, { dur: 0.012, f0: f * 3, q: 0.6, amp: 0.8 * hard, a: 0.02, k: 5, seed }); yield; return out(b, sr, -17, undefined, 0.03); }
/** 竹琴（可定音） */
export function* bamboo(m: number): Gen<Sample> { const sr = 32000, f = mtof(m), T = 0.95 - (m - 60) * 0.011, b = buf(1.3, sr); modes(b, sr, 0, [[f, 1, T], [f * 3.93, 0.2, T * 0.3], [f * 9.2, 0.07, T * 0.12], [f * 2.0, 0.09, T * 0.5]], 1, 0.001); burst(b, sr, { dur: 0.025, f0: 900, f1: 500, q: 0.8, amp: 0.55, a: 0.02, k: 6, seed: m }); yield; modes(b, sr, 0, [[310, 0.12, 0.06], [620, 0.08, 0.04]]); return out(b, sr, -18, m, 0.2); }
/** 编钟：一击两层，基音清、余韵短，不像西洋钟那样糊成一片 */
export function* chime(m: number): Gen<Sample> { const sr = 32000, f = mtof(m), T = 3.6 - (m - 60) * 0.035, b = buf(Math.max(1.8, T * 0.95), sr); modes(b, sr, 0, [[f, 1, T], [f * 1.0021, 0.35, T * 0.9], [f * 2, 0.42, T * 0.55], [f * 3.01, 0.2, T * 0.35], [f * 4.17, 0.16, T * 0.22], [f * 5.43, 0.12, T * 0.14], [f * 6.8, 0.08, T * 0.1], [f * 0.5, 0.12, T * 0.5]], 1, 0.0012); yield; burst(b, sr, { dur: 0.012, f0: 5200, q: 0.7, amp: 0.16, a: 0.03, k: 5 }); return out(b, sr, -18, m, 0.5); }
/** 铃：细、亮，做闪光 */
export function* bell(m: number): Gen<Sample> { const sr = 32000, f = mtof(m), T = 2.4 - (m - 72) * 0.03, b = buf(Math.max(1.2, T), sr); modes(b, sr, 0, [[f, 1, T], [f * 1.003, 0.3, T], [f * 2.756, 0.28, T * 0.35], [f * 5.404, 0.12, T * 0.14], [f * 2.01, 0.12, T * 0.6]], 1, 0.0008); yield; return out(b, sr, -20, m, 0.4); }
/** 大锣与吊镲：密集非谐模态，亮部晚半拍才开 */
export function* gong(o: { f: number; dur: number; n: number; hi: number; bloom: number; loud: number; seed: number }): Gen<Sample> {
  const sr = 32000, b = buf(o.dur, sr), r = new Rand(o.seed), lo: [number, number, number][] = [], hi: [number, number, number][] = [];
  for (let i = 0; i < o.n; i++) { const u = i / o.n, f = o.f * Math.pow(o.hi / o.f, Math.pow(u, 0.8)) * r.range(0.96, 1.04), a = r.range(0.4, 1) / (1 + u * 3.2), t = o.dur * r.range(0.7, 1.1) * (1 - u * 0.65); (u < 0.3 ? lo : hi).push([f, a, t]); }
  modes(b, sr, 0, lo, 1, 0.004); yield; const h = buf(o.dur, sr); for (let i = 0; i < hi.length; i += 12) { modes(h, sr, 0, hi.slice(i, i + 12), 1, o.bloom); yield; } add(b, h, sr, 0, 0.8); if (o.hi > 8000) burst(b, sr, { dur: o.dur, f0: 7000, f1: 5200, q: 0.5, amp: 0.9, kind: 'hp', a: 0.004, k: 7, seed: 21 }); burst(b, sr, { dur: 0.05, f0: 1200, q: 0.6, amp: 1.2, a: 0.02, k: 6 }); return out(b, sr, o.loud, undefined, o.dur * 0.4);
}
export const luo = () => gong({ f: 74, dur: 4.6, n: 54, hi: 3600, bloom: 0.16, loud: -15, seed: 4 });
export const crash = () => gong({ f: 330, dur: 2.6, n: 84, hi: 11000, bloom: 0.012, loud: -18, seed: 8 });
export function* swell(): Gen<Sample> { const s = yield* gong({ f: 300, dur: 2.2, n: 70, hi: 9500, bloom: 0.02, loud: -18, seed: 12 }), b = s.ch[0]!; b.reverse(); for (let i = 0; i < b.length; i++) { const u = i / b.length; b[i]! *= u * u; } fades(b, s.sr, 0.05, 0.05); level([b], s.sr, -19, 0.9); return s; }
/** 沙锤、碰铃、铁砧 */
export function* shaker(): Gen<Sample> { const sr = 32000, b = buf(0.14, sr); burst(b, sr, { dur: 0.12, f0: 5200, q: 0.9, amp: 1, a: 0.3, k: 6 }); yield; return out(b, sr, -26); }
export function* tick(): Gen<Sample> { const sr = 32000, b = buf(0.9, sr); modes(b, sr, 0, [[2637, 1, 0.8], [2651, 0.5, 0.75], [7300, 0.3, 0.25], [10800, 0.12, 0.1]]); yield; return out(b, sr, -22, 100); }
export function* anvil(): Gen<Sample> { const sr = 32000, b = buf(1.1, sr); modes(b, sr, 0, [[520, 0.5, 0.25], [1320, 1, 0.9], [2190, 0.7, 0.7], [3470, 0.6, 0.5], [5240, 0.4, 0.3], [7900, 0.25, 0.18]]); burst(b, sr, { dur: 0.02, f0: 3000, q: 0.5, amp: 1.5, a: 0.02, k: 6 }); yield; room(b, sr, 0.5, 0.25); return out(b, sr, -16); }
/** 寺钟：低、慢、有拍频 */
export function* temple(): Gen<Sample> { const sr = 24000, f = 98, b = buf(7, sr); modes(b, sr, 0, [[f, 1, 7], [f * 1.006, 0.7, 6.4], [f * 2.02, 0.8, 4.4], [f * 2.032, 0.4, 4], [f * 2.71, 0.5, 2.8], [f * 3.98, 0.42, 2], [f * 5.42, 0.3, 1.2], [f * 7.1, 0.2, 0.7], [f * 9.6, 0.12, 0.4]], 1, 0.003); yield; burst(b, sr, { dur: 0.06, f0: 700, f1: 260, q: 0.7, amp: 1.4, kind: 'lp', a: 0.02, k: 6 }); filt(b, 'hs', 4000, sr, 0.7, -4); return out(b, sr, -15, 43, 2); }
