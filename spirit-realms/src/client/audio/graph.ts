/** 总线：音乐/音效/环境/界面 → 混响与闪避 → 限幅 → 软削波(峰值恒 ≤0.96)。可挂在实时或离线上下文上。 */
import { clamp } from '../../shared/math';
import { impulseBuf, impulseKey, want, type Ctx2 } from './synth';

const softClip = () => { const n = 2049, a = new Float32Array(n), k = 0.72; for (let i = 0; i < n; i++) { const x = (i / 1024 - 1) * 2, m = Math.abs(x); a[i] = Math.sign(x) * (m < k ? m : k + (0.96 - k) * Math.tanh((m - k) / (0.96 - k))); } return a; };
/** 滑块值 → 增益（听感曲线） */
export const taper = (v: number) => clamp(v, 0, 1) ** 1.5;
export class Graph {
  master: GainNode; music: GainNode; sfx: GainNode; amb: GainNode; ui: GainNode; musicRev: GainNode; sfxRev: GainNode; analyser: AnalyserNode;
  private duckN: GainNode; private vMusic: GainNode; private vSfx: GainNode; private vAmb: GainNode; private vUi: GainNode; private space: GainNode;
  constructor(readonly c: Ctx2, lite = false) {
    const g = (v: number, to: AudioNode) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    const clip = c.createWaveShaper(); clip.curve = softClip(); this.analyser = c.createAnalyser(); this.analyser.fftSize = 2048; clip.connect(this.analyser); clip.connect(c.destination);
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.16; lim.connect(g(0.5 * 0.62, clip)); // 0.5=削波曲线的 2 倍量程；0.62 抵消压缩器自动补偿
    this.master = g(1, lim); this.vMusic = g(1, this.master); this.vSfx = g(1, this.master); this.vAmb = g(1, this.master); this.vUi = g(1, this.master);
    this.duckN = g(1, this.vMusic); this.music = g(1, this.duckN); this.sfx = g(1, this.vSfx); this.amb = g(1, this.vAmb); this.ui = g(1, this.vUi); this.space = g(0.8, this.vSfx);
    const rev = (dur: number, dark: number, to: AudioNode) => { const v = c.createConvolver(), i = c.createGain(); v.normalize = false; i.connect(v).connect(to); const set = () => { if (want(impulseKey(dur, dark, c.sampleRate))) v.buffer = impulseBuf(dur, dark, c.sampleRate); else setTimeout(set, 40); }; set(); return i; };
    this.musicRev = rev(lite ? 1.5 : 2.6, 0.55, this.duckN); this.sfxRev = rev(lite ? 0.8 : 1.5, 0.5, this.space);
  }
  volumes(master: number, music: number, sfx: number, tau = 0.08) { const t = this.c.currentTime, s = (n: GainNode, v: number) => { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(v, t, tau); }; s(this.master, taper(master)); s(this.vMusic, taper(music) * 1.5); s(this.vSfx, taper(sfx)); s(this.vAmb, taper(sfx)); s(this.vUi, taper(sfx)); }
  /** 空间感：洞窟/秘境更湿 */
  setSpace(w: number) { this.space.gain.setTargetAtTime(w, this.c.currentTime, 0.6); }
  /** 大事件时压低音乐 */
  duck(k: number, dur: number) { const p = this.duckN.gain, t = this.c.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(k, t, 0.06); p.setTargetAtTime(1, t + dur, 0.7); }
}
