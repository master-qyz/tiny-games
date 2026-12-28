/** 环境声景：按世界/天气/昼夜/临水临岩浆混合若干无缝循环与随机单发，全部低开销(每层 1 循环源 + 1~2 滤波)。 */
import type { WeatherId } from '../../shared/types';
import { clamp, lerp } from '../../shared/math';
import type { Graph } from './graph';
import type { Sfx } from './sfx';
import { LOOPS } from './dsp';
import { dropLoop, loopBuf, noiseBuf, want } from './synth';

export interface AmbState { world: string | null; weather: WeatherId; day: number; /** 0..1 周围水面占比 */ water: number; lava: number; /** 离地/滑翔风速 0..1 */ rush: number; indoor: number; height: number }
type Mix = Record<string, number>;
interface LoopNode { src: AudioScheduledSourceNode[]; g: GainNode; f?: BiquadFilterNode; v: number; idle: number }
/** 程序化层：噪声 + 滤波，由 tick 随机起伏 */
const NOISES: Record<string, { col: 'w' | 'p' | 'b'; type: BiquadFilterType; f: [number, number]; q: number; g: number; tau: number; wide?: boolean }> = {
  wind: { col: 'p', type: 'bandpass', f: [220, 620], q: 0.6, g: 0.3, tau: 1.6, wide: true }, howl: { col: 'p', type: 'bandpass', f: [430, 980], q: 9, g: 0.42, tau: 1.2, wide: true }, leaves: { col: 'w', type: 'highpass', f: [2200, 3800], q: 0.4, g: 0.05, tau: 0.9, wide: true },
  sand: { col: 'w', type: 'bandpass', f: [1300, 3400], q: 0.7, g: 0.16, tau: 0.8, wide: true }, downpour: { col: 'p', type: 'bandpass', f: [500, 900], q: 0.4, g: 0.12, tau: 2.5, wide: true }, waves: { col: 'p', type: 'lowpass', f: [280, 1700], q: 0.3, g: 0.34, tau: 1.5, wide: true }, rumble: { col: 'b', type: 'lowpass', f: [60, 110], q: 0.7, g: 0.8, tau: 2 },
  hollow: { col: 'p', type: 'bandpass', f: [130, 260], q: 3, g: 0.5, tau: 2.4, wide: true }, rush: { col: 'p', type: 'bandpass', f: [500, 1100], q: 0.7, g: 0.5, tau: 0.35 }, steam: { col: 'w', type: 'highpass', f: [3000, 5200], q: 0.3, g: 0.02, tau: 1.5 },
};
/** 世界底色：d=白昼 n=夜 */
const WORLD: Record<string, (d: number, n: number, s: AmbState) => Mix> = {
  verdant: (d, n, s) => ({ wind: 0.42, leaves: 0.5, crickets: n * 0.42, frogs: n * s.water * 0.8, cicada: d * 0.1, stream: s.water * 0.55 }), ember: (d, n, s) => ({ wind: 0.55, sand: 0.22, rumble: 0.22 + s.lava * 0.5, lava: s.lava, ember: 0.25 + s.lava * 0.4, crickets: n * 0.12, cicada: d * 0.14 }),
  frost: (_d, n, s) => ({ wind: 0.6, howl: 0.16 + n * 0.12, shimmer: n * 0.12, stream: s.water * 0.3 }), tide: (d, n, s) => ({ waves: 0.35 + s.water * 0.75, wind: 0.4, leaves: 0.25, crickets: n * 0.3, cicada: d * 0.12 }), sky: (d, n) => ({ wind: 0.75, howl: 0.14, leaves: 0.25 * d, shimmer: n * 0.12 }),
  shade: (_d, _n, s) => ({ hollow: 0.6, whisper: 0.2 + s.water * 0.45, wind: 0.2, stream: s.water * 0.3, drips: 0.12 }), gear: (d, _n, s) => ({ machine: 0.55, rumble: 0.35, steam: 0.4, wind: 0.2 * d, lava: s.lava * 0.4 }), primal: (_d, n, s) => ({ shimmer: 0.24 + n * 0.12, wind: 0.42, hollow: 0.25, rumble: 0.2, stream: s.water * 0.4 }),
  tomb: () => ({ hollow: 0.75, drips: 0.42, whisper: 0.07 }), mirage: (_d, _n, s) => ({ shimmer: 0.3, waves: 0.12 + s.water * 0.3, wind: 0.22, stream: 0.12, whisper: 0.05 }), maw: (_d, _n, s) => ({ flesh: 0.85, rumble: 0.45, drips: 0.2, lava: 0.15 + s.lava * 0.5, hollow: 0.25 }), title: () => ({ wind: 0.4, shimmer: 0.12, stream: 0.22 }),
};
const WEATHER: Partial<Record<WeatherId, (m: Mix) => void>> = {
  rain: m => { add(m, 'rain', 0.52); add(m, 'downpour', 0.08); quiet(m); }, storm: m => { add(m, 'rain', 0.6); add(m, 'downpour', 0.18); add(m, 'wind', 0.3); add(m, 'howl', 0.08); quiet(m); }, snow: m => { add(m, 'wind', 0.12); quiet(m, 0.5); }, blizzard: m => { add(m, 'wind', 0.5); add(m, 'howl', 0.42); add(m, 'sand', 0.18); quiet(m, 0); },
  sand: m => { add(m, 'sand', 0.5); add(m, 'wind', 0.4); add(m, 'howl', 0.12); quiet(m, 0.2); }, ash: m => { add(m, 'rumble', 0.45); add(m, 'ember', 0.5); add(m, 'wind', 0.15); quiet(m, 0.4); }, fog: m => { add(m, 'hollow', 0.2); quiet(m, 0.6); }, wind: m => { add(m, 'wind', 0.75); add(m, 'leaves', 0.5); add(m, 'howl', 0.12); }, aurora: m => add(m, 'shimmer', 0.4), spiritrain: m => { add(m, 'rain', 0.26); add(m, 'shimmer', 0.3); quiet(m, 0.6); },
};
const add = (m: Mix, k: string, v: number) => { m[k] = (m[k] ?? 0) + v; };
const quiet = (m: Mix, k = 0.3) => { for (const x of ['crickets', 'cicada', 'frogs']) if (m[x]) m[x] *= k; };
/** 单发：[音效, 每分钟次数, 音量, 条件] */
type Shot = [string, number, number, (s: AmbState, d: number, dry: boolean) => number];
const always = () => 1, day: Shot[3] = (_s, d, dry) => (dry ? d : d * 0.1), night: Shot[3] = (_s, d, dry) => (dry ? 1 - d : 0);
const SHOTS: Record<string, Shot[]> = {
  verdant: [['amb_bird', 16, 0.5, day], ['amb_cuckoo', 1.2, 0.5, day], ['amb_owl', 2, 0.55, night]], ember: [['amb_vulture', 1.6, 0.5, day], ['amb_rumble', 1.5, 0.7, always], ['amb_vent', 7, 0.6, s => s.lava]], frost: [['amb_icecrack', 3, 0.6, always], ['amb_wolf', 0.7, 0.5, night], ['amb_owl', 1.5, 0.5, night]], tide: [['amb_gull', 5, 0.5, day], ['amb_whale', 0.6, 0.6, always], ['amb_bird', 4, 0.4, day]],
  sky: [['amb_chime', 5, 0.55, always], ['amb_bird', 6, 0.4, day]], shade: [['amb_wail', 2.6, 0.6, always], ['amb_bell', 0.7, 0.5, always], ['amb_wolf', 0.6, 0.45, always]], gear: [['amb_clank', 7, 0.55, always], ['amb_steam', 5, 0.6, always]], primal: [['amb_chime', 3.5, 0.5, always], ['amb_dewbell', 4, 0.5, always], ['amb_whale', 0.5, 0.4, always]],
  tomb: [['amb_scrape', 1.6, 0.6, always], ['amb_bell', 0.6, 0.5, always], ['amb_drop', 6, 0.6, always], ['amb_wail', 0.8, 0.4, always]], mirage: [['amb_chime', 4, 0.5, always], ['amb_dewbell', 4, 0.5, always], ['amb_wail', 0.5, 0.3, always]], maw: [['amb_groan', 3, 0.8, always], ['amb_drop', 5, 0.5, always]], title: [['amb_chime', 2, 0.4, always], ['amb_bird', 5, 0.3, always]],
};
const W_SHOTS: Partial<Record<WeatherId, Shot[]>> = { storm: [['amb_thunder', 2.2, 0.6, always]], rain: [['amb_thunder', 0.25, 0.35, always]], spiritrain: [['amb_dewbell', 18, 0.7, always]], aurora: [['amb_dewbell', 7, 0.6, always]], ash: [['amb_rumble', 2.5, 0.8, always]] };

export class Ambience {
  s: AmbState = { world: null, weather: 'clear', day: 1, water: 0, lava: 0, rush: 0, indoor: 0, height: 0 };
  private on = new Map<string, LoopNode>(); private acc = 0; private low: BiquadFilterNode; private bus: GainNode; private wave = 0;
  constructor(readonly g: Graph, readonly sfx: Sfx) { const c = g.c; this.low = c.createBiquadFilter(); this.low.type = 'lowpass'; this.low.frequency.value = 16000; this.low.Q.value = 0.2; this.bus = c.createGain(); this.bus.gain.value = 1.25; this.bus.connect(this.low).connect(g.amb); }
  mix(): Mix { const { s } = this; if (!s.world) return {}; const d = clamp(s.day, 0, 1), m = (WORLD[s.world] ?? WORLD.verdant)(d, 1 - d, s); if (s.world !== 'maw' && s.world !== 'tomb') WEATHER[s.weather]?.(m); if (s.rush > 0.02) add(m, 'rush', s.rush); return m; }
  /** 建立循环层（每次最多一个，避免卡顿） */
  private make(id: string): LoopNode {
    const c = this.g.c, g = c.createGain(); g.gain.value = 0; g.connect(this.bus); const z = NOISES[id];
    if (z) { const f = c.createBiquadFilter(), src: AudioBufferSourceNode[] = []; f.type = z.type; f.frequency.value = z.f[0]; f.Q.value = z.q; for (const p of z.wide ? [-0.7, 0.7] : [0]) { const s = c.createBufferSource(); s.buffer = noiseBuf(z.col); s.loop = true; s.playbackRate.value = 1 + p * 0.06; if (p) { const pn = c.createStereoPanner(); pn.pan.value = p; s.connect(pn).connect(f); } else s.connect(f); s.start(0, Math.random() * 3); src.push(s); } f.connect(g); return { src, g, f, v: 0, idle: 0 }; }
    const s = c.createBufferSource(); s.buffer = loopBuf(id); s.loop = true; const src = [s]; if (id === 'machine' || id === 'flesh') s.connect(g); else { const L = c.createStereoPanner(), P = c.createStereoPanner(), s2 = c.createBufferSource(); L.pan.value = -0.6; P.pan.value = 0.6; s2.buffer = s.buffer; s2.loop = true; s2.playbackRate.value = 0.97; s.connect(L).connect(g); s2.connect(P).connect(g); s2.start(0, s.buffer.duration * 0.43); src.push(s2); } s.start(0); return { src, g, v: 0, idle: 0 };
  }
  /** 约 4Hz 调用：渐变各层、随机起伏、触发单发 */
  tick(dt: number) {
    this.acc += dt; if (this.acc < 0.25) return; const st = this.acc; this.acc = 0; const { s } = this, t = this.g.c.currentTime, m = this.mix(); let made = 0;
    for (const id in m) if (m[id] > 0.02 && !this.on.has(id) && (NOISES[id] ? want('n:' + NOISES[id].col) : LOOPS[id] && want('l:' + id)) && !made++) this.on.set(id, this.make(id));
    this.wave += st;
    for (const [id, n] of this.on) {
      const v = m[id] ?? 0, z = NOISES[id]; n.v = lerp(n.v, v, Math.min(1, st / (id === 'rush' ? 0.3 : 1.6))); let k = n.v;
      if (z) { const r = id === 'waves' ? 0.5 - 0.5 * Math.cos(this.wave * (Math.PI * 2 / 8.6)) : Math.random(); if (id === 'waves') { const sw = r ** 1.7; n.f!.frequency.setTargetAtTime(lerp(z.f[0], z.f[1], sw), t, 0.5); k *= 0.28 + 0.9 * sw; } else if (Math.random() < st / z.tau) n.f!.frequency.setTargetAtTime(lerp(z.f[0], z.f[1], r), t, z.tau); if (id !== 'waves' && id !== 'rush') { (n as LoopNode & { r?: number }).r = lerp((n as LoopNode & { r?: number }).r ?? 0.7, 0.35 + Math.random() * 0.95, st / z.tau); k *= (n as LoopNode & { r?: number }).r!; } k *= z.g; } else k *= 0.34;
      n.g.gain.setTargetAtTime(k, t, id === 'rush' ? 0.12 : 0.4); if (n.v < 0.01) { n.idle += st; if (n.idle > 6) { for (const x of n.src) x.stop(); n.g.disconnect(); this.on.delete(id); if (!z) dropLoop(id); } } else n.idle = 0;
    }
    this.low.frequency.setTargetAtTime(s.indoor > 0.5 ? 1500 : 16000, t, 0.5);
    if (s.world) { const dry = s.weather !== 'rain' && s.weather !== 'storm' && s.weather !== 'blizzard' && s.weather !== 'sand', d = clamp(s.day, 0, 1); for (const l of [SHOTS[s.world], W_SHOTS[s.weather]]) if (l) for (const [id, pm, v, c] of l) if (Math.random() < pm / 60 * st * c(s, d, dry)) this.sfx.play(id, { bus: 'amb', pan: Math.random() * 1.5 - 0.75, dist: 6 + Math.random() * 26, vol: v * (0.7 + Math.random() * 0.5), rate: 0.94 + Math.random() * 0.12, late: 3 }); }
  }
}
