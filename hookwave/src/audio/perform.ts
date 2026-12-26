// 演奏法：把一个音变成一次发声。滑入、滑出、颤音画成一条变速曲线，不多占节点。
import type { Graph, Voice } from './graph';
import type { InstId } from './dsp/specs';
import { INST } from './dsp/specs';
interface Touch { att: number; rel: number; /** 松手后还响多久（只对会自己衰减的） */ ring: number }
export const TOUCH: Record<InstId, Touch> = {
  saw: { att: 0.004, rel: 0.12, ring: 0 }, pad: { att: 0.5, rel: 0.9, ring: 0 }, str: { att: 0.16, rel: 0.5, ring: 0 }, air: { att: 0.7, rel: 1.2, ring: 0 }, lead: { att: 0.006, rel: 0.13, ring: 0 }, sqr: { att: 0.003, rel: 0.08, ring: 0 }, whis: { att: 0.03, rel: 0.16, ring: 0 }, brs: { att: 0.01, rel: 0.2, ring: 0 }, org: { att: 0.003, rel: 0.06, ring: 0 },
  vox: { att: 0.006, rel: 0.12, ring: 0 }, voh: { att: 0.02, rel: 0.2, ring: 0 }, choir: { att: 0.22, rel: 0.7, ring: 0 }, sub: { att: 0.006, rel: 0.05, ring: 0 }, rees: { att: 0.005, rel: 0.05, ring: 0 }, sbas: { att: 0.002, rel: 0.05, ring: 0 }, fmb: { att: 0.002, rel: 0.05, ring: 0 },
  b808: { att: 0, rel: 0.12, ring: 0.1 }, pbas: { att: 0, rel: 0.08, ring: 0.04 }, ebas: { att: 0, rel: 0.1, ring: 0.05 }, ep: { att: 0, rel: 0.35, ring: 0.3 }, bel: { att: 0, rel: 0.5, ring: 0.9 }, mar: { att: 0, rel: 0.2, ring: 0.5 }, plk: { att: 0, rel: 0.12, ring: 0.3 }, acd: { att: 0, rel: 0.05, ring: 0.02 }, gtr: { att: 0, rel: 0.3, ring: 0.5 }, mgt: { att: 0, rel: 0.1, ring: 0.3 }, pno: { att: 0, rel: 0.22, ring: 0.12 }, tomz: { att: 0, rel: 0.1, ring: 0.6 }, blp: { att: 0, rel: 0.05, ring: 0.3 },
};
const sm = (x: number) => { const t = x < 0 ? 0 : x > 1 ? 1 : x; return t * t * (3 - 2 * t); };
/** 音高偏移曲线（半音）：^ 自下滑入 v 自上滑入 ~ 细颤 w 宽颤 _ 往下掉。返回 null 表示平直 */
export function bend(orn: string, d: number): ((t: number) => number) | null {
  const up = orn.includes('^'), dn = orn.includes('v'), th = orn.includes('~'), wd = orn.includes('w'), fall = orn.includes('_'); if (!up && !dn && !th && !wd && !fall) return null;
  return (t) => { let s = 0; if (up) s -= 3 * (1 - sm(t / 0.11)); if (dn) s += 3 * (1 - sm(t / 0.12)); if (th && t > 0.18) s += 0.25 * Math.sin(35 * (t - 0.18)) * sm((t - 0.18) / 0.2); if (wd && t > 0.15) s += 0.55 * Math.sin(28 * (t - 0.15)) * sm((t - 0.15) / 0.25); if (fall) s -= 9 * Math.pow(Math.max(0, Math.min(1, t / Math.max(0.2, d))), 1.6); return s; };
}
export interface NoteOpt { t: number; d: number; v: number; to?: AudioNode; bus?: 'music' | 'sfx'; wet?: number; dly?: number; pan?: number; lp?: number; orn?: string; /** 从哪个音高滑过来 */ from?: number; glide?: number; pr?: number; tag?: string; att?: number; rel?: number }
/** 奏一个音。采样未就绪返回 null */
export function playNote(g: Graph, inst: InstId, midi: number, o: NoteOpt): Voice | null {
  const n = g.bank.note(inst, midi); if (!n) return null; const T = TOUCH[inst], sus = 'sus' in INST[inst], dur = sus ? Math.max(0.05, o.d) : Math.max(o.d, 0.08) + T.ring;
  const f = o.orn ? bend(o.orn, o.d) : null; let curve: Float32Array | undefined, cd = 0;
  if (f) { cd = Math.min(sus ? dur + (o.rel ?? T.rel) : dur, 3.2); const N = Math.max(8, Math.min(200, Math.ceil(cd * 60))); curve = new Float32Array(N); for (let i = 0; i < N; i++) curve[i] = n.rate * Math.pow(2, f(i / (N - 1) * cd) / 12); }
  return g.start(n.b, { t: o.t, v: o.v, rate: n.rate, from: o.from === undefined || f ? undefined : n.rate * Math.pow(2, (o.from - midi) / 12), glide: o.glide, curve, curveDur: cd, dur, att: o.att ?? T.att, rel: o.rel ?? T.rel, to: o.to, bus: o.bus, wet: o.wet, dly: o.dly, pan: o.pan, lp: o.lp, pr: o.pr, tag: o.tag });
}
