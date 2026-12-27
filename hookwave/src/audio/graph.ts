// 信号图：四条类别总线（乐、效、境、弦）→ 粘合压缩 → 限幅 → 软削顶；共享一条板混响与一条乒乓延迟；全局声部数上限。
// 包络只用 setTargetAtTime：后来的事件从当前值接着走，抢占与提前收声都不会有台阶。
import type { Bank, Buf } from './bank';
import type { InstId } from './dsp/specs';
export type BusId = 'music' | 'sfx' | 'amb' | 'line';
export interface Voice { src: AudioBufferSourceNode; g: GainNode; t0: number; t1: number; pr: number; tag: string; dead?: boolean }
export interface PlayOpt { t?: number; v?: number; pan?: number; rate?: number; /** 目的地，缺省走 sfx */ to?: AudioNode; bus?: BusId; wet?: number; wetTo?: AudioNode; /** 延迟送出 */ dly?: number; /** 从这个速率滑到 rate，glide 为时间常数 */ from?: number; glide?: number; /** 低通赫兹，隔水 */ lp?: number; pr?: number; tag?: string; dur?: number; att?: number; rel?: number; off?: number; curve?: Float32Array; curveDur?: number }
const CAP = 44;
export class Graph {
  readonly bus = {} as Record<BusId, { in: GainNode; dry: GainNode; wet: GainNode; dl: GainNode; tone: BiquadFilterNode; duck: GainNode }>;
  readonly mix: GainNode; readonly out: GainNode; private conv: ConvolverNode; private dn: DelayNode[] = []; private comp: DynamicsCompressorNode; private lim: DynamicsCompressorNode;
  voices: Voice[] = []; peakVoices = 0;
  constructor(readonly ctx: BaseAudioContext, readonly bank: Bank) {
    const c = ctx; this.mix = c.createGain(); this.out = c.createGain();
    // 粘合压缩 + 限幅。DynamicsCompressor 自带补偿增益，这里按规范公式抵掉
    const comp = this.comp = c.createDynamicsCompressor(), lim = this.lim = c.createDynamicsCompressor(), mk = c.createGain(), mk2 = c.createGain(), sh = c.createWaveShaper(), hp = c.createBiquadFilter();
    comp.threshold.value = -17; comp.ratio.value = 1.9; comp.knee.value = 12; comp.attack.value = 0.018; comp.release.value = 0.2; lim.threshold.value = -5; lim.ratio.value = 20; lim.knee.value = 0; lim.attack.value = 0.002; lim.release.value = 0.14;
    mk.gain.value = MAKEUP.comp; mk2.gain.value = MAKEUP.lim * 0.5; hp.type = 'highpass'; hp.frequency.value = 26; hp.Q.value = 0.6;
    const N = 2049, k = new Float32Array(N); for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1) * 2, a = Math.abs(x); k[i] = Math.sign(x) * (a < 0.54 ? a : 0.54 + 0.22 * Math.tanh((a - 0.54) / 0.22)); } sh.curve = k;
    this.mix.connect(hp); hp.connect(comp); comp.connect(mk); mk.connect(lim); lim.connect(mk2); mk2.connect(sh); sh.connect(this.out); this.out.connect(c.destination);
    const conv = this.conv = c.createConvolver(); conv.normalize = false; const rt = c.createBiquadFilter(); rt.type = 'highshelf'; rt.frequency.value = 3800; rt.gain.value = -3; conv.connect(rt); rt.connect(this.mix);
    // 乒乓延迟：左右互喂，回授里低高各切一刀，越弹越远
    const di = c.createGain(), dh = c.createBiquadFilter(), dl = c.createBiquadFilter(), d1 = c.createDelay(1.5), d2 = c.createDelay(1.5), fb = c.createGain(), pl = c.createStereoPanner(), pr = c.createStereoPanner(), dw = c.createGain(); dh.type = 'highpass'; dh.frequency.value = 380; dl.type = 'lowpass'; dl.frequency.value = 4200; fb.gain.value = 0.42; pl.pan.value = -0.75; pr.pan.value = 0.75; d1.delayTime.value = d2.delayTime.value = 0.35;
    di.connect(dh); dh.connect(dl); dl.connect(d1); d1.connect(d2); d2.connect(fb); fb.connect(dh); d1.connect(pl); d2.connect(pr); pl.connect(this.mix); pr.connect(this.mix); d2.connect(dw); dw.gain.value = 0.25; dw.connect(conv); this.dn = [d1, d2];
    for (const id of ['music', 'sfx', 'amb', 'line'] as const) {
      const i = c.createGain(), tone = c.createBiquadFilter(), duck = c.createGain(), dry = c.createGain(), wet = c.createGain(), dl = c.createGain(); tone.type = 'lowpass'; tone.frequency.value = 20000; tone.Q.value = 0.5;
      if (id === 'music') { // 音乐整体倾斜：低架收一点、高架抬一点。平板与手机喇叭放不出六十赫兹，那里的能量只会顶限幅器
        const lo = c.createBiquadFilter(), hi = c.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 95; lo.gain.value = -5.5; hi.type = 'highshelf'; hi.frequency.value = 1500; hi.gain.value = 5; i.connect(lo); lo.connect(hi); hi.connect(tone);
      } else i.connect(tone);
      tone.connect(duck); duck.connect(dry); dry.connect(this.mix); wet.connect(conv); dl.connect(di); this.bus[id] = { in: i, dry, wet, dl, tone, duck };
    }
  }
  setIR(b: AudioBuffer) {
    const c = this.ctx; if (b.sampleRate !== c.sampleRate) { const r = b.sampleRate / c.sampleRate, n = Math.floor(b.length / r) - 2, d = c.createBuffer(2, n, c.sampleRate), g = Math.sqrt(r); for (let k = 0; k < 2; k++) { const s = b.getChannelData(k), o = d.getChannelData(k); for (let i = 0; i < n; i++) { const p = i * r, j = p | 0, f = p - j; o[i] = (s[j]! * (1 - f) + s[j + 1]! * f) * g; } } b = d; }
    this.conv.buffer = b;
  }
  /** 延迟跟着曲速走（附点八分） */
  echo(sec: number) { for (const d of this.dn) d.delayTime.setTargetAtTime(Math.max(0.05, Math.min(1.4, sec)), this.now, 0.02); }
  get now() { return this.ctx.currentTime; }
  ramp(p: AudioParam, v: number, tc = 0.05, t = this.now) { p.setTargetAtTime(v, t, Math.max(0.001, tc)); }
  /** 某一刻还在响的声部 */
  active(t: number, tag?: string) { let n = 0; for (const v of this.voices) if (!v.dead && v.t0 <= t + 0.002 && v.t1 > t && (!tag || v.tag === tag)) n++; return n; }
  private room(t: number, pr: number): boolean {
    const now = this.now; if (this.voices.length > 24) this.voices = this.voices.filter((v) => v.t1 > now && !v.dead);
    const live = this.voices.filter((v) => !v.dead && v.t1 > t && v.t0 <= t + 0.002); this.peakVoices = Math.max(this.peakVoices, Math.min(CAP, live.length + 1));
    if (live.length < CAP) return true; let w: Voice | null = null; for (const v of live) if (v.pr <= pr && (!w || v.pr < w.pr || (v.pr === w.pr && v.t0 < w.t0))) w = v; if (!w) return false; this.kill(w, t, 0.012); return true;
  }
  kill(v: Voice, t = this.now, tc = 0.03) { if (v.dead) return; v.dead = true; v.g.gain.setTargetAtTime(0, t, tc); try { v.src.stop(t + tc * 6); } catch { /* 已停 */ } v.t1 = Math.min(v.t1, t + tc * 4); }
  /** 播放一段采样。返回句柄，声部满且优先级不够时返回 null */
  start(b: Buf, o: PlayOpt = {}): Voice | null {
    const c = this.ctx, t = Math.max(o.t ?? 0, this.now), pr = o.pr ?? 5; if (!this.room(t, pr)) return null;
    const src = c.createBufferSource(), g = c.createGain(), rate = o.rate ?? 1, v = o.v ?? 1, att = o.att ?? 0; src.buffer = b.b;
    if (o.curve && o.curve.length > 1) { try { src.playbackRate.setValueCurveAtTime(o.curve, t, o.curveDur ?? 1); } catch { src.playbackRate.value = rate; } } else if (o.from) { src.playbackRate.setValueAtTime(o.from, t); src.playbackRate.setTargetAtTime(rate, t, o.glide ?? 0.04); } else src.playbackRate.value = rate;
    const loop = b.loop && o.dur !== undefined; if (loop) { src.loop = true; src.loopStart = b.loop![0]; src.loopEnd = b.loop![1]; }
    if (att > 0) { g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(v, t, att / 3); } else g.gain.setValueAtTime(v, t);
    const natural = (b.b.duration - (o.off ?? 0)) / rate, rel = o.rel ?? 0.08; let end = loop ? Infinity : t + natural;
    if (o.dur !== undefined && Number.isFinite(o.dur)) { const te = t + o.dur; if (loop || te < end) { g.gain.setTargetAtTime(0, te, rel / 3.2); end = Math.min(end, te + rel * 1.9); } }
    let n: AudioNode = src; if (o.lp && o.lp < 16000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = 0.5; n.connect(f); n = f; } n.connect(g); let last: AudioNode = g;
    if (o.pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); last = p; }
    const bus = this.bus[o.bus ?? 'sfx']; last.connect(o.to ?? bus.in); let w: GainNode | null = null; if (o.wet) { w = c.createGain(); w.gain.value = o.wet; last.connect(w); w.connect(o.wetTo ?? bus.wet); } let dl: GainNode | null = null; if (o.dly) { dl = c.createGain(); dl.gain.value = o.dly; last.connect(dl); dl.connect(bus.dl); }
    src.onended = () => { src.disconnect(); g.disconnect(); if (last !== g) last.disconnect(); w?.disconnect(); dl?.disconnect(); };
    src.start(t, o.off ?? 0); if (Number.isFinite(end)) src.stop(end + 0.02);
    const V: Voice = { src, g, t0: t, t1: end, pr, tag: o.tag ?? '' }; this.voices.push(V); return V;
  }
  /** 类别音量；干湿一起动 */
  volume(id: BusId, v: number, tc = 0.03) { const b = this.bus[id]; this.ramp(b.dry.gain, v, tc); this.ramp(b.wet.gain, v, tc); this.ramp(b.dl.gain, v, tc); }
  /** 让一条总线短暂退后 */
  duck(id: BusId, to: number, hold: number, t = this.now) { const g = this.bus[id].duck.gain; g.setTargetAtTime(to, t, 0.025); g.setTargetAtTime(1, t + hold, 0.22); }
  dispose() { for (const v of this.voices) { try { v.src.stop(); } catch { /* 未启动 */ } } this.voices = []; this.out.disconnect(); this.comp.disconnect(); this.lim.disconnect(); }
}
/** 规范里的补偿增益 (1/满刻度增益)^0.6，两级分别实测校到 0 dB 附近 */
const MAKEUP = { comp: 0.66, lim: 0.84 };
export type { InstId };
