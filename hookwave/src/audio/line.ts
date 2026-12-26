// 鱼线。四层循环按张力交叠，共用一个音高；一根 LFO 管颤动；久握不动就自己退到背景里去。
import type { Graph, Voice } from './graph';
import { SCALES, type Key } from './theory';
export interface LineOpt { note: number; tension: number; vib: number; pan: number; reel: number }
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const LOOPS = ['lineHum', 'lineSing', 'lineHarm', 'lineTear', 'ratchet', 'spin'] as const;
/** 张力 → 四层音量（低嗡、弦鸣、泛音与摩擦、撕裂） */
export const lineMix = (T: number): [number, number, number, number] => [0.85 - 0.6 * ss(0.28, 0.62, T), ss(0.16, 0.5, T) * (1 - 0.3 * ss(0.85, 1.05, T)), 0.9 * ss(0.74, 0.96, T), ss(0.95, 1.12, T)];
/** 音高朝五声音级轻轻靠拢：仍是连续的滑音，但停在哪里都不难听 */
export function lean(k: Key, semi: number, m = 0.62): number {
  const S = SCALES[k.scale], o = Math.floor(semi / 12), x = semi - o * 12; let a = 0, b = 12; for (const s of S) { if (s <= x) a = s; else { b = s; break; } } const f = (x - a) / (b - a); return o * 12 + a + (b - a) * (f * (1 - m) + f * f * f * (f * (f * 6 - 15) + 10) * m);
}
/** 只在变化够大时才写参数，免得自动化时间线越积越长 */
class Par { private v = NaN; private t = -9; constructor(private p: AudioParam, private eps: number) {} to(v: number, tc: number, now: number) { if (Math.abs(v - this.v) < this.eps || (now - this.t < 0.022 && !Number.isNaN(this.v))) return; this.v = v; this.t = now; this.p.setTargetAtTime(v, now, tc); } get value() { return this.v; } }
interface Lay { vo: Voice; g: Par; r: Par; lfo: GainNode; ld: Par; idle: number }
export class Line {
  key: Key; private inG: GainNode; private lp: BiquadFilterNode; private pan: StereoPannerNode; private lfo: OscillatorNode; private P: Record<'g' | 'lp' | 'pan' | 'f', Par>; private lay = new Map<string, Lay>(); on = false; private still = 0; private lastT = 0; private slow = 0; private tm = 0; note = 0; tension = 0;
  constructor(private g: Graph, k: Key) {
    this.key = k; const c = g.ctx; this.inG = c.createGain(); this.inG.gain.value = 0; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.6; this.lp.frequency.value = 900; this.pan = c.createStereoPanner(); this.lfo = c.createOscillator(); this.lfo.frequency.value = 5.6; this.lfo.start();
    const w = c.createGain(); w.gain.value = 0.22; this.inG.connect(this.lp); this.lp.connect(this.pan); this.pan.connect(g.bus.line.in); this.pan.connect(w); w.connect(g.bus.line.wet); this.P = { g: new Par(this.inG.gain, 0.004), lp: new Par(this.lp.frequency, 12), pan: new Par(this.pan.pan, 0.02), f: new Par(this.lfo.frequency, 0.1) };
  }
  private layer(id: string, v: number, rate: number, vib: number, now: number, tc: number, to: AudioNode) {
    let l = this.lay.get(id); if (!l) {
      if (v < 0.012) return; const b = this.g.bank.one(id); if (!b) return; const vo = this.g.start(b, { v: 0, rate, dur: Infinity, to, pr: 10, tag: 'line', off: b.loop![0] + (now * 7.31 % 1) * (b.loop![1] - b.loop![0]) }); if (!vo) return;
      const lf = this.g.ctx.createGain(); lf.gain.value = 0; this.lfo.connect(lf); lf.connect(vo.src.playbackRate); l = { vo, g: new Par(vo.g.gain, 0.003), r: new Par(vo.src.playbackRate, rate * 0.0004), lfo: lf, ld: new Par(lf.gain, 0.0004), idle: 0 }; this.lay.set(id, l);
    }
    l.g.to(v, tc, now); l.r.to(rate, 0.035, now); l.ld.to(rate * vib, 0.05, now); if (v < 0.012) { if (!l.idle) l.idle = now; else if (now - l.idle > 0.8) this.end(id, l, now); } else l.idle = 0;
  }
  private end(id: string, l: Lay, now: number) { this.g.kill(l.vo, now, 0.06); l.lfo.disconnect(); this.lay.delete(id); }
  /** 每帧。返回无 */
  set(on: boolean, o?: LineOpt) {
    const now = this.g.now, dt = Math.min(0.2, Math.max(0, now - this.tm)); this.tm = now;
    if (!on || !o) { if (this.on) { this.on = false; this.P.g.to(0, 0.09, now); this.still = 0; } else if (this.lay.size && now - this.lastT > 0.7) for (const [k, l] of [...this.lay]) this.end(k, l, now); if (this.on === false && !this.lastT) this.lastT = now; return; }
    this.on = true; this.lastT = 0; const T = Math.max(0, o.tension), v = Math.max(0, Math.min(1, o.vib)); this.note = o.note; this.tension = T;
    // 变化慢的声音耳朵会自己忽略，混音也跟着让一步；一有动静立刻回来
    this.slow += (T - this.slow) * Math.min(1, dt * 1.1); this.still = Math.abs(T - this.slow) < 0.05 && v < 0.4 && Math.abs(o.reel) < 0.4 ? this.still + dt : Math.max(0, this.still - dt * 6); const calm = 1 - 0.5 * ss(2, 6, this.still) * (T > 0.9 ? 0.3 : 1);
    const midi = this.key.line + lean(this.key, o.note) + (T > 1 ? 0.35 * Math.sin(now * 37) * (T - 1) * 4 : 0), rate = Math.pow(2, (midi - 52) / 12), [a, b, c, d] = lineMix(T), tc = 0.05;
    this.P.g.to((0.2 + 0.34 * ss(0.15, 0.6, T) + 0.3 * ss(0.8, 1.05, T) + 0.16 * v) * calm, 0.06, now); this.P.lp.to(Math.min(7200, 420 * Math.pow(2, 3.1 * Math.min(1.25, T)) * (1 + 0.5 * v)), 0.06, now); this.P.pan.to(Math.max(-0.7, Math.min(0.7, o.pan * 0.7)), 0.08, now); this.P.f.to(4.6 + 3.4 * v + 3 * ss(0.95, 1.1, T), 0.1, now);
    const vb = 0.0022 + 0.02 * v * v; this.layer('lineHum', a, rate, vb, now, tc, this.inG); this.layer('lineSing', b, rate, vb, now, tc, this.inG); this.layer('lineHarm', c, rate, vb, now, tc, this.inG); this.layer('lineTear', d, rate, vb * 1.6, now, tc, this.inG);
    // 收线的棘轮与放线的轮鸣：直接进总线，不受弦的低通影响
    const r = o.reel, m = Math.min(8, Math.abs(r)); this.layer('ratchet', r > 0.05 ? 0.13 + 0.03 * m : 0, Math.max(0.3, Math.min(1.9, 0.34 + 0.4 * m)), 0, now, 0.04, this.g.bus.line.in); this.layer('spin', r < -0.05 ? 0.1 + 0.055 * m : 0, Math.max(0.4, Math.min(2, 0.45 + 0.24 * m)), 0, now, 0.05, this.g.bus.line.in);
  }
  dispose() { for (const [k, l] of [...this.lay]) this.end(k, l, this.g.now); try { this.lfo.stop(); } catch { /* 已停 */ } this.pan.disconnect(); }
}
