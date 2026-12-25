/** WebAudio 合成层：乐器采样库(惰性生成、跨上下文共享) + 吹管/拉弦/铺底发声 + 音效配方用的 Syn 原语。 */
import { DRUMS, SR, mtof, type NoiseKind } from './dsp';
import { generate, type Raw } from './bank';

export type Ctx2 = BaseAudioContext;
const cache = new Map<string, AudioBuffer>(), pending = new Set<string>(), queue: string[] = []; let worker: Worker | null = null, busy = 0;
const wrap = ({ sr, ch }: Raw) => { const b = new AudioBuffer({ length: ch[0].length, numberOfChannels: ch.length, sampleRate: sr }); ch.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i)); return b; };
let missing: Set<string> | null = null, hush: AudioBuffer | null = null;
const memo = (k: string) => { let b = cache.get(k); if (b) return b; if (missing) { missing.add(k); return hush ??= new AudioBuffer({ length: 64, numberOfChannels: 1, sampleRate: SR }); } cache.set(k, b = wrap(generate(k))); return b; };
/** 搭一遍合成图。用到的采样若还没生成，不在主线程当场合成，而是返回缺的键名：交给采样线程备好再重搭一遍 */
export function rehearse(build: () => void): string[] { if (!worker) { build(); return []; } const m = missing = new Set<string>(); try { build(); } finally { missing = null; } return [...m]; }
/** 等采样线程把这些采样备好；太久没好就算了，由主线程补上 */
export async function gather(keys: string[], ms = 1500) { const end = performance.now() + ms; while (!keys.map(want).every(Boolean) && performance.now() < end) await new Promise(r => setTimeout(r, 12)); }
/** 依次派发给采样线程：乐器优先，环境循环(较慢)垫后；已被当场生成的跳过 */
const feed = () => { while (worker && busy < 2 && queue.length) { const i = Math.max(0, queue.findIndex(k => k[0] !== 'l')), k = queue.splice(i, 1)[0]; if (cache.has(k)) { pending.delete(k); continue; } busy++; worker.postMessage(k); } };
/** 交给采样线程；之后 want() 只在后台生成 */
export function useWorker(w: Worker) { worker = w; w.onmessage = (e: MessageEvent<Raw & { key: string }>) => { busy--; pending.delete(e.data.key); if (!cache.has(e.data.key)) cache.set(e.data.key, wrap(e.data)); feed(); }; w.onerror = e => { console.warn('[audio] 采样线程不可用', e.message); worker = null; busy = 0; queue.length = 0; pending.clear(); }; }
/** 采样是否就绪；未就绪则请求后台生成(无线程时当场生成) */
export function want(k: string): boolean { if (cache.has(k)) return true; if (!worker) { memo(k); return true; } if (!pending.has(k)) { pending.add(k); queue.push(k); feed(); } return false; }

export const noiseBuf = (k: NoiseKind) => memo('n:' + k);
export const loopBuf = (id: string) => memo('l:' + id);
export const dropLoop = (id: string) => cache.delete('l:' + id);
export const drumBuf = (k: string, v = 0) => memo(`d:${k}:${v}`);
export const isDrum = (k: string) => k in DRUMS || k === 'cym' || k === 'luo';
export const impulseKey = (dur: number, dark: number, sr: number) => `i:${dur}:${dark}:${sr}`;
export const impulseBuf = (dur: number, dark: number, sr: number) => memo(impulseKey(dur, dark, sr));
/** 音高乐器：每 3 个半音生成一份采样，其余变速 */
export const toneKey = (inst: string, m: number) => `t:${inst}:${Math.round(m / 3) * 3}`;
export const toneBuf = (inst: string, m: number): { b: AudioBuffer; rate: number } => ({ b: memo(toneKey(inst, m)), rate: 2 ** ((m - Math.round(m / 3) * 3) / 12) });
export const cacheStats = () => { let n = 0; for (const b of cache.values()) n += b.length * b.numberOfChannels * 4; return { count: cache.size, mb: n / 1048576 }; };
/** 循环使用的混音缓冲：按长度分档，播放结束后归还，避免持续分配 */
const pool = new Map<number, AudioBuffer[]>();
export function takeBuf(sec: number): { b: AudioBuffer; d: Float32Array<ArrayBuffer>; free(): void } { const n = Math.ceil(sec) * SR, l = pool.get(n) ?? (pool.set(n, []), pool.get(n)!), b = l.pop() ?? new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: SR }), d = b.getChannelData(0); d.fill(0); return { b, d, free: () => { if (l.length < 12) l.push(b); } }; }

// ───────── 谐波波形 ─────────
const HARM: Record<string, number[]> = {
  flute: [1, 0.62, 0.42, 0.2, 0.14, 0.07, 0.05, 0.03], xiao: [1, 0.24, 0.17, 0.05, 0.03], xun: [1, 0.07, 0.12, 0.02, 0.02],
  erhu: [0.8, 1, 0.75, 0.62, 0.34, 0.3, 0.28, 0.2, 0.14, 0.12, 0.08, 0.06, 0.05, 0.04], suona: [0.45, 0.7, 1, 0.95, 0.6, 0.5, 0.42, 0.3, 0.24, 0.16, 0.12, 0.09, 0.06], horn: [1, 0.85, 0.6, 0.42, 0.26, 0.16, 0.1, 0.06, 0.03],
  strings: [1, 0.6, 0.45, 0.3, 0.24, 0.17, 0.14, 0.1, 0.08, 0.07, 0.05, 0.04, 0.03], glassy: [1, 0, 0.12, 0, 0.05, 0, 0, 0.03], sub: [1, 0.35, 0.1, 0.04], voice: [1, 0.7, 0.5, 0.42, 0.36, 0.3, 0.26, 0.22, 0.18, 0.16, 0.14, 0.12, 0.1, 0.09, 0.08, 0.07],
};
const waves = new WeakMap<Ctx2, Map<string, PeriodicWave>>();
export function wave(c: Ctx2, k: string): PeriodicWave { let m = waves.get(c); if (!m) waves.set(c, m = new Map()); let w = m.get(k); if (!w) { const h = HARM[k], re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1); h.forEach((v, i) => { im[i + 1] = v; }); m.set(k, w = c.createPeriodicWave(re, im)); } return w; }

// ───────── 旋律人声/管弦：连音滑入、延迟颤音、气声 ─────────
interface WindT { a: number; r: number; vr: number; vd: number; br: number; bf: number; lp: number; swell: number; g: number }
export const WINDS: Record<string, WindT> = {
  flute: { a: 0.04, r: 0.1, vr: 5.3, vd: 15, br: 0.16, bf: 2.6, lp: 7, swell: 1.12, g: 0.62 }, xiao: { a: 0.085, r: 0.18, vr: 4.5, vd: 13, br: 0.26, bf: 1.8, lp: 5, swell: 1.2, g: 0.8 },
  xun: { a: 0.12, r: 0.22, vr: 4.2, vd: 18, br: 0.22, bf: 1.2, lp: 4, swell: 1.15, g: 0.9 }, erhu: { a: 0.075, r: 0.12, vr: 5.9, vd: 24, br: 0.03, bf: 4, lp: 6, swell: 1.25, g: 0.5 },
  suona: { a: 0.03, r: 0.07, vr: 5.6, vd: 17, br: 0.04, bf: 3, lp: 9, swell: 1.05, g: 0.34 }, horn: { a: 0.07, r: 0.2, vr: 4.8, vd: 8, br: 0.02, bf: 2, lp: 5, swell: 1.2, g: 0.6 },
};
export interface BlowOpt { from?: number; slide?: number; soft?: boolean }
export function blow(c: Ctx2, out: AudioNode, kind: string, t: number, m: number, d: number, v: number, o: BlowOpt = {}) {
  const w = WINDS[kind], f = mtof(m), os = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(), end = t + d + w.r * 3.2, pk = v * w.g, a = Math.min(w.a * (o.soft ? 1.5 : 1), d * 0.5);
  os.setPeriodicWave(wave(c, kind)); os.frequency.setValueAtTime(f, t);
  if (o.from !== undefined) { os.frequency.setValueAtTime(mtof(o.from), t); os.frequency.setTargetAtTime(f, t + 0.012, o.slide ?? 0.022); }
  lp.type = 'lowpass'; lp.Q.value = 0.4; lp.frequency.setValueAtTime(f * w.lp * 0.5, t); lp.frequency.linearRampToValueAtTime(Math.min(f * w.lp * (0.6 + v * 0.7), c.sampleRate * 0.45), t + a * 1.6);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + a); if (d > 0.35) g.gain.linearRampToValueAtTime(pk * w.swell, t + d * 0.6); g.gain.setTargetAtTime(0, t + d, w.r * 0.5);
  if (d > 0.42) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = w.vr * (0.95 + Math.random() * 0.1); lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + 0.2); lg.gain.linearRampToValueAtTime(w.vd, t + Math.min(d, 0.75)); l.connect(lg).connect(os.detune); l.start(t); l.stop(end); }
  const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain(); n.buffer = noiseBuf('p'); n.loop = true; nf.type = 'bandpass'; nf.frequency.value = Math.min(9000, f * w.bf); nf.Q.value = 1.1;
  ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(pk * w.br * 3, t + a * 0.5); ng.gain.setTargetAtTime(pk * w.br, t + a, 0.05); ng.gain.setTargetAtTime(0, t + d, w.r * 0.4);
  os.connect(lp).connect(g).connect(out); n.connect(nf).connect(ng).connect(out); os.start(t); os.stop(end); n.start(t, Math.random() * 3); n.stop(end);
}
/** 铺底和弦：每音两支微失谐振荡器；音色在层滤波器中塑形 */
export function pad(c: Ctx2, out: AudioNode, w: string, t: number, d: number, ms: number[], v: number, atk = 1.1) {
  const a = Math.min(atk, d * 0.45), r = Math.min(1.8, d * 0.6), g = c.createGain(), end = t + d + r * 1.6; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + d, r * 0.4); g.connect(out);
  ms.forEach((m, i) => { for (const s of [-1, 1]) { const o = c.createOscillator(); o.setPeriodicWave(wave(c, w)); o.frequency.value = mtof(m); o.detune.value = s * (4 + i * 1.3); o.connect(g); o.start(t + i * 0.01); o.stop(end); } });
}
/** 播放一个采样：衰减由采样自带，off 为提前制音 */
export function hit(c: Ctx2, out: AudioNode, b: AudioBuffer, t: number, v: number, rate = 1, off?: number, bend?: [from: number, tau: number]) {
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.setValueAtTime(v, t); if (bend) { s.playbackRate.setValueAtTime(rate * 2 ** (bend[0] / 12), t); s.playbackRate.setTargetAtTime(rate, t + 0.03, bend[1]); } else s.playbackRate.value = rate;
  s.connect(g).connect(out); s.start(t); if (off !== undefined && off < b.duration / rate) { g.gain.setTargetAtTime(0, t + off, 0.05); s.stop(t + off + 0.4); }
}

// ───────── 音效配方原语 ─────────
export interface ToneO { w?: OscillatorType | string; a?: number; to?: AudioNode; vib?: [number, number]; lin?: boolean; hold?: number }
export interface NzO { q?: number; type?: BiquadFilterType; a?: number; col?: NoiseKind; to?: AudioNode; f2?: number; hold?: number }
const STD = new Set(['sine', 'square', 'sawtooth', 'triangle']);
export class Syn {
  constructor(readonly c: Ctx2, readonly out: AudioNode, readonly R: () => number) {}
  rr = (a: number, b: number) => a + (b - a) * this.R();
  pick = <T>(l: readonly T[]): T => l[Math.floor(this.R() * l.length)];
  gain(v: number, to: AudioNode = this.out) { const g = this.c.createGain(); g.gain.value = v; g.connect(to); return g; }
  filt(type: BiquadFilterType, f: number, q = 0.7, to: AudioNode = this.out, gain = 0) { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; b.connect(to); return b; }
  /** 幅度包络：a 秒起、hold 秒保持、之后指数落到 t+d */
  env(p: AudioParam, t: number, d: number, v: number, a = 0.003, hold = 0) { a = Math.min(a, d * 0.95); p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + a); if (hold) p.setValueAtTime(v, t + a + hold); p.setTargetAtTime(0, t + a + hold, Math.max(0.004, (d - a - hold) / 5)); }
  tone(t: number, d: number, f0: number, f1: number, v: number, o: ToneO = {}) {
    const s = this.c.createOscillator(), g = this.c.createGain(), w = o.w ?? 'sine'; if (STD.has(w)) s.type = w as OscillatorType; else s.setPeriodicWave(wave(this.c, w));
    s.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.lin ? s.frequency.linearRampToValueAtTime(f1, t + d) : s.frequency.exponentialRampToValueAtTime(Math.max(8, f1), t + d);
    if (o.vib) { const l = this.c.createOscillator(), lg = this.c.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg).connect(s.detune); l.start(t); l.stop(t + d + 0.05); }
    this.env(g.gain, t, d, v, o.a, o.hold); s.connect(g).connect(o.to ?? this.out); s.start(t); s.stop(t + d + 0.05); return s;
  }
  noise(t: number, d: number, v: number, f0: number, f1: number, o: NzO = {}) {
    const s = this.c.createBufferSource(), f = this.c.createBiquadFilter(), g = this.c.createGain(); s.buffer = noiseBuf(o.col ?? 'p'); s.loop = true; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 0.8;
    f.frequency.setValueAtTime(f0, t); if (o.f2) { f.frequency.exponentialRampToValueAtTime(f1, t + d * 0.45); f.frequency.exponentialRampToValueAtTime(o.f2, t + d); } else if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + d);
    this.env(g.gain, t, d, v * 2, o.a, o.hold); s.connect(f).connect(g).connect(o.to ?? this.out); s.start(t, this.R() * 3); s.stop(t + d + 0.05);
  }
  fm(t: number, d: number, f: number, ratio: number, idx: number, v: number, o: { a?: number; f1?: number; to?: AudioNode; dec?: number } = {}) {
    const m = this.c.createOscillator(), mg = this.c.createGain(), s = this.c.createOscillator(), g = this.c.createGain(); s.frequency.setValueAtTime(f, t); m.frequency.setValueAtTime(f * ratio, t); if (o.f1) { s.frequency.exponentialRampToValueAtTime(o.f1, t + d); m.frequency.exponentialRampToValueAtTime(o.f1 * ratio, t + d); }
    mg.gain.setValueAtTime(f * idx, t); mg.gain.setTargetAtTime(f * idx * 0.05, t, o.dec ?? d * 0.3); this.env(g.gain, t, d, v, o.a); m.connect(mg).connect(s.frequency); s.connect(g).connect(o.to ?? this.out); m.start(t); s.start(t); m.stop(t + d + 0.05); s.stop(t + d + 0.05);
  }
  /** 采样乐器/鼓 */
  smp(k: string, m: number, t: number, v: number, off?: number, to: AudioNode = this.out, bend?: [number, number]) { if (isDrum(k)) hit(this.c, to, drumBuf(k), t, v, 2 ** (m / 12), off); else { const { b, rate } = toneBuf(k, m); hit(this.c, to, b, t, v, rate, off, bend); } }
  /** 颗粒撒布：在 d 秒内放 n 粒，shape>1 前密后疏 */
  many(n: number, t: number, d: number, f: (t: number, i: number, k: number) => void, shape = 1) { for (let i = 0; i < n; i++) { const k = ((i + this.R()) / n) ** shape; f(t + k * d, i, k); } }
  bub(t: number, f: number, v: number, d = this.rr(0.04, 0.1)) { this.tone(t, d, f, f * this.rr(1.5, 2.3), v, { a: d * 0.15 }); }
  grit(t: number, f: number, v: number, d = 0.014) { this.noise(t, d, v, f, f * 0.8, { q: 1.4, col: 'w', a: 0.001 }); }
  /** 随机门限（电弧、碎裂抖动）：返回一个被抖动调制的输入节点 */
  gate(t: number, d: number, rate: number, lo = 0, to: AudioNode = this.out) { const n = Math.max(2, Math.floor(d * rate)), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = this.R() < 0.45 ? lo : 0.4 + this.R() * 0.6; a[n - 1] = 0; const g = this.c.createGain(); g.gain.setValueCurveAtTime(a, t, d); g.connect(to); return g; }
  am(t: number, d: number, rate: number, depth: number, to: AudioNode = this.out, w: OscillatorType = 'sine') { const g = this.c.createGain(), l = this.c.createOscillator(), lg = this.c.createGain(); g.gain.value = 1 - depth / 2; l.type = w; l.frequency.value = rate; lg.gain.value = depth / 2; l.connect(lg).connect(g.gain); l.start(t); l.stop(t + d); g.connect(to); return g; }
  drive(k: number, to: AudioNode = this.out) { const w = this.c.createWaveShaper(), n = 513, a = new Float32Array(n), z = Math.tanh(k); for (let i = 0; i < n; i++) a[i] = Math.tanh(k * (i / 256 - 1)) / z; w.curve = a; w.connect(to); return w; }
}
