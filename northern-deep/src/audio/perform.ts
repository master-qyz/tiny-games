// 演奏法：把一个音变成一次发声。吟猱绰注、走音、连弓的滑接都画成一条变速曲线，不多占节点。
import type { Graph, Voice } from './graph';
import type { InstId } from './dsp/specs';
interface Touch { att: number; rel: number; /** 连音时从上一个音滑过来的比例 */ glide: number; ring: number }
export const TOUCH: Record<string, Touch> = {
  qo: { att: 0, rel: 0.7, glide: 0, ring: 1.6 }, qs: { att: 0, rel: 0.5, glide: 0, ring: 0.9 }, qh: { att: 0, rel: 0.8, glide: 0, ring: 1.8 }, pipa: { att: 0, rel: 0.16, glide: 0, ring: 0.25 }, yang: { att: 0, rel: 0.4, glide: 0, ring: 0.7 }, ruan: { att: 0, rel: 0.22, glide: 0, ring: 0.1 },
  bamboo: { att: 0, rel: 0.3, glide: 0, ring: 0.6 }, chime: { att: 0, rel: 0.6, glide: 0, ring: 1.6 }, bell: { att: 0, rel: 0.5, glide: 0, ring: 1 }, tom: { att: 0, rel: 0.2, glide: 0, ring: 0.6 },
  xiao: { att: 0.06, rel: 0.26, glide: 0.22, ring: 0 }, huqin: { att: 0.08, rel: 0.3, glide: 0.4, ring: 0 }, guan: { att: 0.04, rel: 0.2, glide: 0.35, ring: 0 }, voice: { att: 0.24, rel: 0.7, glide: 0.35, ring: 0 }, choir: { att: 0.24, rel: 0.8, glide: 0.2, ring: 0 }, horn: { att: 0.09, rel: 0.38, glide: 0.18, ring: 0 },
  glass: { att: 0.2, rel: 0.9, glide: 0.1, ring: 0 }, pad: { att: 0.8, rel: 1.4, glide: 0, ring: 0.1 }, bow: { att: 0.5, rel: 1.1, glide: 0, ring: 0.05 },
};
const sm = (x: number) => { const t = x < 0 ? 0 : x > 1 ? 1 : x; return t * t * (3 - 2 * t); };
/** 音高偏移曲线（半音）。返回 null 表示平直 */
export function bend(orn: string, d: number, o: { from?: number; next?: number; plucked: boolean }): ((t: number) => number) | null {
  const up = orn.includes('^'), dn = orn.includes('v'), yin = orn.includes('~'), nao = orn.includes('w'), sl = orn.includes('s') && o.next !== undefined ? Math.max(-7, Math.min(7, o.next)) : 0, fr = o.from ?? 0; if (!up && !dn && !yin && !nao && !sl && Math.abs(fr) < 0.05) return null;
  return (t) => {
    let s = 0; if (up) s -= 2 * (1 - sm(t / 0.15)); if (dn) s += 2 * (1 - sm(t / 0.17)); if (fr) s += fr * (1 - sm(t / 0.085));
    if (yin && t > 0.2) s += 0.2 * Math.sin(32.7 * (t - 0.2)) * sm((t - 0.2) / 0.25) * Math.exp(-(t - 0.2) / 1.5); if (nao && t > 0.18) s += 0.42 * Math.sin(22 * (t - 0.18)) * sm((t - 0.18) / 0.3) * Math.exp(-(t - 0.18) / 1.7);
    if (sl) s += sl * sm((t - d * 0.66) / Math.max(0.08, d * 0.2)); return s;
  };
}
export interface NoteOpt { t: number; d: number; v: number; to?: AudioNode; bus?: 'music' | 'sfx'; wet?: number; pan?: number; lp?: number; orn?: string; from?: number; next?: number; pr?: number; tag?: string; att?: number; rel?: number }
/** 奏一个音。采样未就绪返回 null */
export function playNote(g: Graph, inst: InstId, midi: number, o: NoteOpt): Voice | null {
  const orn = o.orn ?? '', k: InstId = orn.includes('*') && (inst === 'qs' || inst === 'qo') ? 'qh' : inst, n = g.bank.note(k, midi); if (!n) return null; const T = TOUCH[k]!, sus = !!n.b.loop, dur = sus ? Math.max(0.09, o.d) : Math.max(o.d, 0.2) + T.ring;
  const f = bend(orn, o.d, { from: o.from, next: o.next === undefined ? undefined : o.next - midi, plucked: !sus }); let curve: Float32Array | undefined, cd = 0;
  if (f) { cd = Math.min(sus ? dur + (o.rel ?? T.rel) : dur, 3.2); const N = Math.max(8, Math.min(200, Math.ceil(cd * 60))); curve = new Float32Array(N); for (let i = 0; i < N; i++) curve[i] = n.rate * Math.pow(2, f(i / (N - 1) * cd) / 12); }
  return g.start(n.b, { t: o.t, v: o.v, rate: n.rate, curve, curveDur: cd, dur, att: o.att ?? T.att, rel: o.rel ?? T.rel, to: o.to, bus: o.bus, wet: o.wet, pan: o.pan, lp: o.lp, pr: o.pr, tag: o.tag });
}
