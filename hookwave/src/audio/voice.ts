// 鱼的声音：动机、来势的手势、应和。音色跟着动机走，个头越大越低、越慢、越远。动机用海域的五声音级，离开歌也认得出是谁。
import type { Motif, Tech } from '../core/types';
import type { Graph } from './graph';
import type { InstId } from './dsp/specs';
import { degMidi, motifEvents, type Key } from './theory';
import { playNote } from './perform';
export type Timbre = NonNullable<Motif['timbre']>;
/** 音色 → 乐器、音量、八度；low 是大块头改用的 */
export const TIMBRE: Record<Timbre, { i: InstId; v: number; oct: number; low?: InstId }> = { pluck: { i: 'mar', v: 0.75, oct: 1, low: 'gtr' }, bell: { i: 'bel', v: 0.6, oct: 1, low: 'mar' }, flute: { i: 'whis', v: 0.62, oct: 1 }, drum: { i: 'tomz', v: 0.8, oct: 0 }, voice: { i: 'vox', v: 0.6, oct: 1, low: 'voh' }, horn: { i: 'brs', v: 0.6, oct: 0 }, glass: { i: 'air', v: 0.6, oct: 1 } };
export interface CryOpt { gain?: number; muffle?: number; pan?: number; rate?: number; /** 体型级 1~10 */ tier?: number; /** 只唱前几个音 */ n?: number; /** 最多唱几秒，免得大鱼的慢调子压住正事 */ max?: number; from?: number; at?: number; pr?: number }
/** 体型 → 降几个八度、放慢多少、混响多少 */
export const sizeOf = (tier = 3) => ({ oct: tier >= 9 ? -2 : tier >= 6 ? -1 : 0, slow: tier >= 9 ? 0.62 : tier >= 7 ? 0.76 : tier >= 5 ? 0.9 : 1, wet: 0.24 + Math.max(0, tier - 3) * 0.075, v: 1 + Math.max(0, tier - 5) * 0.05 });
const lpOf = (m: number) => (m <= 0.02 ? undefined : 9000 * Math.pow(2, -5 * Math.min(1, m)));
/** 每种手法一个手势：[音级, 起, 长, 装饰]。先听懂来势，再看见字 */
export const GESTURE: Record<Tech, [number, number, number, string?][]> = {
  oppose: [[2, 0, 0.13], [0, 0.14, 0.32, 'v']], give: [[0, 0, 0.08], [1, 0.08, 0.08], [2, 0.16, 0.08], [3, 0.24, 0.08], [5, 0.32, 0.3]], bow: [[0, 0, 0.12], [7, 0.16, 0.42, '^']], hoist: [[5, 0, 0.13], [3, 0.14, 0.13], [0, 0.28, 0.4, 'v']],
  pluck: [[4, 0, 0.1], [4, 0.15, 0.1], [4, 0.3, 0.2]], pump: [[0, 0, 0.24], [-2, 0.26, 0.5, 'v']], unwind: [[3, 0, 0.09], [4, 0.1, 0.09], [3, 0.2, 0.09], [2, 0.3, 0.09], [3, 0.4, 0.26]], still: [[8, 0, 0.9, '']], rhythm: [[0, 0, 0.1]], tune: [[5, 0, 0.5, '']],
  track: [[0, 0, 0.1], [1, 0.2, 0.1], [2, 0.4, 0.2]], chase: [[8, 0, 0.08], [7, 0.08, 0.08], [5, 0.16, 0.3, 'v']], breath: [[-2, 0, 0.8, '^']], arc: [[0, 0, 0.1], [3, 0.11, 0.1], [5, 0.22, 0.12], [3, 0.35, 0.24]], steer: [[-5, 0, 0.28], [-2, 0.3, 0.5]], doubt: [[4, 0, 0.18], [3, 0.2, 0.18], [4, 0.44, 0.3]],
};
export class Cry {
  key: Key; constructor(private g: Graph, k: Key) { this.key = k; }
  private one(t: Timbre, semi: number, at: number, d: number, v: number, o: CryOpt, orn = '') {
    const T = TIMBRE[t], sz = sizeOf(o.tier), midi = degMidi(this.key, 0) + semi + (T.oct + sz.oct) * 12, inst = T.low && midi < (t === 'bell' ? 64 : 54) ? T.low : T.i;
    playNote(this.g, inst, t === 'drum' ? midi : Math.max(28, midi), { t: at, d, v: v * T.v * sz.v * (1 + 0.5 * (o.muffle ?? 0)), pan: o.pan, lp: lpOf(o.muffle ?? 0), wet: Math.min(0.9, sz.wet + 0.4 * (o.muffle ?? 0)), dly: 0.18, orn, pr: o.pr ?? 7 });
  }
  /** 唱一段动机，返回秒数 */
  sing(m: Motif, o: CryOpt = {}): number {
    const sz = sizeOf(o.tier), r = Math.max(0.35, Math.min(2.5, (o.rate ?? 1) * sz.slow)), all = motifEvents(m, this.key, r), a = o.from ?? 0, ev = all.slice(a, a + (o.n ?? 99)).filter((e, i) => i < 2 || e.t + e.d - all[a]!.t <= (o.max ?? 99)); if (!ev.length) return 0; const t0 = (o.at ?? this.g.now) - ev[0]!.t;
    for (const e of ev) this.one(m.timbre ?? 'pluck', e.semi, t0 + e.t, e.d * 0.95, o.gain ?? 1, o); const l = ev[ev.length - 1]!; return l.t + l.d - ev[0]!.t;
  }
  /** 来势。x 为屏幕左右，声音从反方向划过来 */
  gesture(t: Tech, timbre: Timbre, o: CryOpt & { x?: number; fake?: boolean } = {}) {
    const at = o.at ?? this.g.now, sz = sizeOf(o.tier), G = GESTURE[t], x = o.x ?? 0;
    for (const [d, s, l, orn] of G) this.one(timbre, degMidi(this.key, d) - degMidi(this.key, 0), at + s / sz.slow, l / sz.slow, o.gain ?? 1, { ...o, pan: G.length > 1 ? x * (-0.6 + 1.4 * s / Math.max(0.1, G[G.length - 1]![1])) : x * 0.6 }, orn);
    if (o.fake) { const [d, s] = G[G.length - 1]!; this.one('glass', degMidi(this.key, d) - degMidi(this.key, 0), at + s / sz.slow + 0.09, 0.4, 0.4, { ...o, muffle: 0.2 }); } // 假的那个，尾巴上有一丝不该有的回声
  }
  /** 唱一个准音（示范、应和、定音） */
  tone(timbre: Timbre, semi: number, d: number, o: CryOpt = {}) { this.one(timbre, semi, o.at ?? this.g.now, d, o.gain ?? 1, o); }
}
