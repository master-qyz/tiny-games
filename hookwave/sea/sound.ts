// 声音。只读规则的状态与事件：绷多紧、鲨鱼离多近、沙丁在哪边，不看画面也听得出来。
// 采样、配乐、总线用 src/audio 现成的，马达与拟音的底子从上一个样片拿；这里只添这片海才有的几件，再把每件事排开。
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { MusicScene } from '../src/audio/api';
import type { Buf } from '../src/audio/bank';
import type { Core } from '../src/audio/core';
import { Rand, Svf, TAU, bubbles, buf, burst, drive, fades, filt, level, modes, sweep, wrap } from '../src/audio/dsp/core';
import type { Voice } from '../src/audio/graph';
import type { SfxId } from '../src/audio/ids';
import { createAudio } from '../src/audio/index';
import { playNote } from '../src/audio/perform';
import { Kit, Par, type ShotId } from '../ride/engine-sound';
import type { FishState, SeaEvent, SeaState } from './api';
import { K } from './map';
import { G } from './spec';

// ───── 这片海自己的采样 ─────
const R = 24000, one = (o: Float32Array, pk: number, win = 0.12) => { fades(o, R, 0.001, 0.02); level([o], R, pk, 0.95, win); return o; };
/** 滑音：f(u) 频率、a(u) 音量，叠上二三倍频，平板喇叭也听得见 */
function glide(o: Float32Array, t: number, dur: number, f: (u: number) => number, a: (u: number) => number, h = 0.25) { let p = 0; const s = Math.floor(t * R), N = dur * R, n = Math.min(o.length - s, Math.floor(N)); for (let i = 0; i < n; i++) { const u = i / N; p += TAU * f(u) / R; o[s + i]! += (Math.sin(p) + h * Math.sin(2 * p) + h * 0.4 * Math.sin(3 * p)) * a(u) * Math.min(1, i / 60) * Math.min(1, (1 - u) * 16); } }
/** 人声：锯齿声带加气声，过三个共振峰。k 为 [时间比, 音高, 峰一, 峰二, 峰三, 音量, 气声] */
function voice(o: Float32Array, t: number, dur: number, k: number[][], amp = 1, seed = 5) {
  const s = Math.floor(t * R), n = Math.min(o.length - s, Math.floor(dur * R)), F = [new Svf(R), new Svf(R), new Svf(R)], r = new Rand(seed); let p = 0, j = 0, hz = 0, e = 0, br = 0; const at = (u: number, c: number) => { const a = k[j]!, b = k[j + 1]!, x = smooth(a[0]!, b[0]!, u); return lerp(a[c]!, b[c]!, x); };
  for (let i = 0; i < n; i++) { if ((i & 31) === 0) { const u = i / n; while (j < k.length - 2 && u > k[j + 1]![0]!) j++; hz = at(u, 1) * (1 + 0.012 * r.bi()); for (let c = 0; c < 3; c++) F[c]!.set(at(u, 2 + c), 6 + 2 * c); e = at(u, 5); br = at(u, 6); } p = (p + hz / R) % 1; const x = (1 - 2 * p) * (1 - br) + r.bi() * br * 0.8; let y = 0; for (let c = 0; c < 3; c++) { F[c]!.p(x); y += F[c]!.bp * [1, 0.75, 0.35][c]!; } o[s + i]! += y * e * amp; }
}
const LOOP = {
  /** 沙丁在水面上蹭来蹭去：一大片细碎的水珠 */
  patter() { const n = Math.floor(R * 2.6), o = new Float32Array(n + 7200); bubbles(o, R, { dur: 2.85, n: 210, f: [850, 4300], amp: 0.8, seed: 14, early: 1, rise: 0.6 }); const r = new Rand(8), v = new Svf(R); for (let i = 0; i < o.length; i++) { if ((i & 63) === 0) v.set(3600 + 900 * Math.sin(i * 0.0021), 0.8); v.p(r.bi()); const w = TAU * i / n; o[i]! += v.bp * 0.05 * (1 + Math.sin(w * 23 + 2 * Math.sin(w * 7))); } const x = wrap(o, n); level([x], R, -20, 0.95, 1); return x; },
  /** 鲨鱼冲过来的轰鸣：低沉的一团，底下在打滚 */
  growl() { const n = R * 2, o = new Float32Array(n), z = new Float32Array(n + 7200), r = new Rand(23), v = new Svf(R); for (let i = 0; i < n; i++) { const t = i / R; let y = 0; for (const f of [48, 48.5, 96.5]) y += 2 * ((f * t) % 1) - 1; o[i] = y * 0.4 * (0.75 + 0.25 * Math.sin(TAU * 11 * t)); } for (let i = 0; i < z.length; i++) { if ((i & 63) === 0) v.set(420 + 160 * Math.sin(TAU * i / n * 5), 0.8); v.p(r.bi()); z[i] = v.lp * (1 + 0.6 * Math.sin(TAU * i / n * 17)); } const w = wrap(z, n); for (let i = 0; i < n; i++) o[i]! += w[i]! * 1.5; drive(o, 1.7); filt(o, 'hp', 62, R); level([o], R, -20, 0.95, 1); return o; },
};
const SHOT = {
  /** 掉头瞪着你：吸进一口气，憋住 */
  inhale() { const o = buf(0.95, R); burst(o, R, { dur: 0.94, f0: 320, f1: 1700, q: 1.5, amp: 1.2, a: 0.88, k: 9, seed: 31, curve: 1.3 }); burst(o, R, { dur: 0.94, f0: 900, f1: 3400, q: 0.8, amp: 0.4, a: 0.88, k: 9, seed: 32 }); glide(o, 0.05, 0.85, (u) => 78 + 84 * u * u, (u) => 0.75 * u * u, 0.6); return one(o, -14); },
  /** 绳子勒上柱子：吱——咯 */
  zip() { const o = buf(0.6, R); let t = 0.004; while (t < 0.27) { const u = t / 0.27; modes(o, R, t, [[1080 + 900 * u, 1, 0.022], [1930 + 1300 * u, 0.7, 0.014], [3300 + 900 * u, 0.3, 0.008]], 0.35 + 0.65 * u); t += 1 / (150 + 330 * u); } sweep(o, R, 0.27, 0.2, 260, 105, 5, 5); burst(o, R, { t: 0.268, dur: 0.05, f0: 1500, q: 0.8, kind: 'lp', amp: 5, a: 0.02, k: 6, seed: 4 }); return one(o, -13); },
  /** 绳子猛地绷直：嘣 */
  thrum() { const o = buf(0.95, R), H = 9; let p = 0; for (let i = 0; i < o.length; i++) { const t = i / R; p += TAU * 104 * (1 + 0.42 * Math.exp(-t / 0.022)) / R; let y = 0; for (let k = 1; k <= H; k++) y += Math.sin(k * p + k * k) * Math.exp(-t * (3.6 + 1.7 * k)) / Math.pow(k, 0.55); o[i] = y; } burst(o, R, { dur: 0.03, f0: 1900, q: 0.6, amp: 3, kind: 'lp', a: 0.02, k: 6, seed: 9 }); drive(o, 0.8); return one(o, -12); },
  /** 有人喊：嘿！ */
  hey() { const o = buf(0.5, R); voice(o, 0, 0.44, [[0, 190, 620, 1750, 2600, 0, 1], [0.1, 200, 620, 1750, 2600, 0.7, 0.95], [0.2, 262, 640, 1800, 2650, 1, 0.12], [0.55, 292, 520, 2000, 2750, 0.95, 0.1], [0.8, 236, 380, 2200, 2850, 0.6, 0.14], [1, 196, 350, 2200, 2850, 0, 0.3]]); return one(o, -14); },
  /** 欢呼：哟——吼 */
  yahoo() { const o = buf(0.95, R); voice(o, 0, 0.3, [[0, 230, 360, 1900, 2700, 0, 0.3], [0.2, 250, 420, 1700, 2650, 0.8, 0.12], [0.8, 300, 700, 1250, 2550, 0.9, 0.1], [1, 310, 700, 1200, 2550, 0.25, 0.3]]); voice(o, 0.27, 0.62, [[0, 380, 420, 900, 2500, 0, 0.8], [0.12, 455, 430, 850, 2500, 1, 0.12], [0.5, 470, 400, 800, 2450, 0.9, 0.1], [1, 300, 350, 760, 2400, 0, 0.3]], 1, 6); return one(o, -14.5); },
  /** 小汽笛：嘟，嘟—— */
  toot() { const o = buf(1.15, R), r = new Rand(12), v = new Svf(R); for (const [t0, d] of [[0, 0.24], [0.36, 0.62]] as const) { const s = Math.floor(t0 * R), n = Math.floor(d * R); for (let i = 0; i < n; i++) { const t = i / R, e = Math.min(1, t / 0.03) * Math.min(1, (d - t) / 0.07), b = 1 - 0.05 * Math.exp(-t / 0.03); if ((i & 63) === 0) v.set(1500, 0.8); v.p(r.bi()); let y = v.bp * 0.25; for (const f of [392, 493.9]) for (let k = 1; k <= 6; k++) y += Math.sin(TAU * f * b * k * t + k) * Math.exp(-Math.pow((f * k - 950) / 900, 2)); o[s + i]! += y * e; } } return one(o, -16); },
  /** 心跳：咚哒。基频低，二三倍频留给小喇叭 */
  lub() { const o = buf(0.5, R); glide(o, 0, 0.17, (u) => 72 + 74 * Math.exp(-u * 6), (u) => Math.exp(-2.4 * u), 0.9); glide(o, 0.2, 0.15, (u) => 84 + 84 * Math.exp(-u * 6), (u) => 0.62 * Math.exp(-2.6 * u), 0.8); drive(o, 1.6); filt(o, 'lp', 700, R); return one(o, -13); },
  /** 咬空：上下牙一磕 */
  clack() { const o = buf(0.3, R); for (const [t, a] of [[0, 1], [0.032, 0.7]] as const) { modes(o, R, t, [[930, 1, 0.05], [1720, 0.8, 0.035], [2850, 0.5, 0.02]], a); burst(o, R, { t, dur: 0.02, f0: 2600, q: 0.7, amp: 1.6 * a, a: 0.02, k: 6, seed: 6 }); } burst(o, R, { t: 0.03, dur: 0.25, f0: 1500, f1: 600, q: 0.8, amp: 0.7, a: 0.08, k: 5, seed: 7 }); return one(o, -14, 0.06); },
  /** 擦身而过：呼——，过去了调子就沉下去 */
  swish() { const o = buf(1, R); burst(o, R, { dur: 0.98, f0: 1900, f1: 330, q: 1.3, amp: 1.2, a: 0.13, k: 4, seed: 51, curve: 0.55 }); burst(o, R, { dur: 0.9, f0: 620, f1: 130, q: 0.8, kind: 'lp', amp: 1.6, a: 0.16, k: 4.5, seed: 52 }); glide(o, 0, 0.8, (u) => 172 - 74 * smooth(0.05, 0.5, u), (u) => 0.5 * Math.min(1, u * 8) * Math.exp(-3.4 * u), 0.7); bubbles(o, R, { t: 0.12, dur: 0.6, n: 26, f: [300, 1800], amp: 0.35, seed: 53 }); return one(o, -12); },
};
type Mine = keyof typeof SHOT;
/** 采样柜：上一个样片的那柜子照搬，再添上面这几件。载入时一件一件做，不卡载入画面；now 为真就当场做完 */
export class Shop {
  private old: Kit; private own = new Map<string, Buf>(); private left: string[] = [...Object.keys(LOOP), ...Object.keys(SHOT)];
  constructor(now = false) { this.old = new Kit(now); if (typeof AudioBuffer === 'undefined') { this.left = []; return; } if (now) while (this.next()); else { const f = () => { if (this.next()) setTimeout(f, 14); }; setTimeout(f, 90); } }
  private next(): boolean { const id = this.left.shift(); if (!id) return false; const loop = id in LOOP, d = (loop ? LOOP[id as keyof typeof LOOP] : SHOT[id as Mine])(), b = new AudioBuffer({ numberOfChannels: 1, length: d.length, sampleRate: R }); b.copyToChannel(d as Float32Array<ArrayBuffer>, 0); this.own.set(id, { b, loop: loop ? [0, d.length / R] : undefined }); return this.left.length > 0; }
  get ready() { return !this.left.length && this.own.size > 0 && this.old.ready; }
  has(id: string): id is Mine | ShotId { return id in SHOT || this.old.has(id); }
  get(id: string) { return this.own.get(id) ?? this.old.m.get(id); }
}

/** 右边是哪边：镜头朝向不变，世界方向直接换成左右 */
const RX = Math.cos(K), RZ = -Math.sin(K);
interface Ear { /** 沙丁：多响、哪边、多慌 */ fry: number; fryPan: number; fear: number; /** 冲过来的那条：多近、哪边 */ near: number; nearPan: number; rush: number; /** 天上那条 */ fly: FishState | null; flyPan: number; /** 浪：多近、哪边 */ surf: number; surfPan: number; tailPan: number }

// ───── 一直响着的几层 ─────
/** 节点在开头建好就不再增减，每帧只拧旋钮 */
export class Rig {
  private nodes: AudioNode[] = []; private srcs: AudioScheduledSourceNode[] = []; private P: Record<string, Par> = {}; readonly out: GainNode; private boat: GainNode; private dip = 0; private cough = 0; private last = 0; private rnd = new Rand(19); private chopT = 0; private creakT = 0; private dripT = 0; /** 整层收住 */ off = false; /** 转速，供自检 */ rev = 0;
  constructor(private core: Core, private kit: Shop) {
    const c = core.g.ctx, now = c.currentTime, keep = <T extends AudioNode>(n: T) => { this.nodes.push(n); return n; }, gain = (v = 0) => { const g = keep(c.createGain()); g.gain.value = v; return g; }, bq = (t: BiquadFilterType, f: number, q: number) => { const b = keep(c.createBiquadFilter()); b.type = t; b.frequency.value = f; b.Q.value = q; return b; }, pan = () => keep(c.createStereoPanner()), par = (k: string, p: AudioParam, eps: number) => { this.P[k] = new Par(p, eps); }, chain = (...n: AudioNode[]) => { for (let i = 1; i < n.length; i++) n[i - 1]!.connect(n[i]!); };
    const src = (id: string, off = 0) => { const s = keep(c.createBufferSource()), b = kit.get(id)!; s.buffer = b.b; s.loop = true; s.loopStart = 0; s.loopEnd = b.loop![1]; s.start(now, off); this.srcs.push(s); return s; }, osc = (f: number) => { const o = keep(c.createOscillator()); o.frequency.value = f; o.start(now); this.srcs.push(o); return o; };
    this.out = gain(1); this.out.connect(core.g.mix); this.boat = gain(1); this.boat.connect(this.out);
    // 马达、齿轮、船帮吃水、船头的沫子、风
    const m = src('motor'), ml = bq('lowpass', 900, 0.9), mg = gain(), w = src('whine'), wg = gain(), u = src('gurgle'), ug = gain(); chain(m, ml, mg, this.boat); chain(w, wg, this.boat); chain(u, ug, this.boat); par('rev', m.playbackRate, 0.004); par('wrev', w.playbackRate, 0.004); par('mlp', ml.frequency, 15); par('mg', mg.gain, 0.004); par('wg', wg.gain, 0.002); par('ug', ug.gain, 0.004); par('ur', u.playbackRate, 0.01);
    const f = src('hiss'), fb = bq('bandpass', 900, 0.6), fg = gain(), fp = pan(), a = src('hiss', 1.1), ab = bq('bandpass', 500, 0.9), ag = gain(); chain(f, fb, fg, fp, this.boat); chain(a, ab, ag, this.out); par('ff', fb.frequency, 15); par('fg', fg.gain, 0.004); par('fp', fp.pan, 0.02); par('af', ab.frequency, 8); par('ag', ag.gain, 0.004);
    // 哨音：鱼飞多高它就多高
    const h = src('hiss', 1.9), hb = bq('bandpass', 600, 16), hg = gain(), o = osc(600), og = gain(), hp = pan(); chain(h, hb, hg, hp, this.out); chain(o, og, hp); hp.connect(core.g.bus.sfx.wet); par('hf', hb.frequency, 3); par('of', o.frequency, 2); par('hg', hg.gain, 0.004); par('og', og.gain, 0.002); par('hp', hp.pan, 0.02);
    // 快断的绳：一闪一闪地颤，越危险闪得越快
    const s = src('strain'), sl = bq('lowpass', 2100, 0.5), am = gain(0.54), lfo = osc(7), dep = gain(0.46), sg = gain(), sp = pan(); chain(s, sl, am, sg, sp, this.out); lfo.connect(dep); dep.connect(am.gain); par('sr', s.playbackRate, 0.003); par('sg', sg.gain, 0.003); par('sf', lfo.frequency, 0.15); par('sp', sp.pan, 0.02);
    // 沙丁、鲨鱼的轰鸣、推过来的浪
    const p = src('patter'), pg = gain(), pp = pan(); chain(p, pg, pp, this.out); par('pr', p.playbackRate, 0.01); par('pg', pg.gain, 0.004); par('pp', pp.pan, 0.02);
    const g = src('growl'), gl = bq('lowpass', 300, 0.7), gg = gain(), gp = pan(); chain(g, gl, gg, gp, this.out); par('gr', g.playbackRate, 0.004); par('gl', gl.frequency, 10); par('gg', gg.gain, 0.004); par('gp', gp.pan, 0.02);
    const q = src('hiss', 0.5), ql = bq('lowpass', 500, 0.6), qg = gain(), qp = pan(); chain(q, ql, qg, qp, this.out); par('ql', ql.frequency, 10); par('qg', qg.gain, 0.004); par('qp', qp.pan, 0.02);
  }
  private bit(id: ShotId, v: number, rate: number, pan = 0, wet = 0.1) { const b = this.kit.get(id); if (b) this.core.g.start(b, { v, rate, pan, wet, pr: 2, tag: 'bit' }); }
  /** 落水、磕碰：转速往下一沉 */ thud(v: number) { this.dip = Math.max(this.dip, 0.1 + 0.2 * v); }
  /** 撞懵了：马达呛几口水 */ choke(sec: number) { this.cough = Math.max(this.cough, sec); }
  /** 要紧的声音响时，船先退半步 */ hush(to: number, hold: number) { const g = this.boat.gain, t = this.core.g.now; g.setTargetAtTime(to, t, 0.03); g.setTargetAtTime(1, t + hold, 0.18); }
  rest(on: boolean) { this.off = on; const t = this.core.g.now; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(on ? 0 : 1, t, 0.12); }
  tick(s: SeaState, e: Ear) {
    const g = this.core.g, now = g.now, dt = clamp(now - this.last, 0, 0.1); if (dt <= 0) return; this.last = now; const P = this.P, b = s.boat, r = this.rnd, thick = 0.5 + 0.5 * s.slow, up = b.air, v = clamp(b.speed / 17), side = Math.abs(b.lean), bite = up ? 0 : side * side, gas = b.stun > 0 ? 0 : b.gas, tow = up ? 0 : b.tow; this.dip = Math.max(0, this.dip - dt); this.cough = Math.max(b.stun, this.cough - dt); const sick = this.cough > 0;
    // 马达：跟油门也跟船速。被大鱼拖着时憋住、一喘一喘；飞起来没了阻力一下子蹿上去；撞懵了一呛一呛
    let rev = 0.6 + 0.2 * gas + 0.4 * v * (0.25 + 0.75 * gas) - 0.1 * bite * gas; rev *= 1 - tow * (0.17 + 0.07 * Math.sin(now * 38)); if (up) rev = (0.86 + 0.5 * gas) * (1 + 0.1 * smooth(0, 0.8, b.airT)); if (this.dip > 0) rev *= 0.76; if (sick) rev *= 0.62 + 0.2 * Math.sin(now * 31) * Math.sin(now * 13); rev *= thick; this.rev = rev; const tc = up ? 0.045 : 0.07;
    P.rev!.to(rev, tc, now); P.wrev!.to(rev * (up ? 1.12 : 1), tc, now); P.mlp!.to(up ? 4300 : (520 + 900 * gas + 1000 * v) * (1 - 0.55 * bite) * (1 - 0.45 * tow) * (this.dip > 0 ? 0.6 : 1), 0.06, now); P.mg!.to((0.1 + 0.09 * gas + 0.04 * v + 0.09 * tow + (up ? 0.05 : 0)) * (sick && Math.sin(now * 43) > 0.2 ? 0.25 : 1), 0.07, now); P.wg!.to(up ? 0.11 : 0.006 + 0.012 * gas * v, 0.05, now);
    // 水：侧立时船帮咬进水里；被拖着跑时船头劈出一大片沫子。离了水全都没了
    P.ug!.to(up ? 0 : 0.03 + 0.36 * bite * (0.35 + 0.65 * v) + 0.2 * tow, 0.06, now); P.ur!.to((0.8 + 0.5 * v) * thick, 0.1, now); P.ff!.to(620 + 900 * v + 450 * side + 500 * tow, 0.08, now); P.fg!.to(up ? 0 : 0.03 + 0.17 * Math.pow(v, 1.3) + 0.12 * bite * v + 0.22 * tow, up ? 0.03 : 0.07, now); P.fp!.to(clamp(b.lean * 0.6, -0.6, 0.6), 0.1, now);
    // 风：跟着船速；一起跳就收住，像憋了口气，落水再回来
    P.af!.to((280 + 560 * v + 260 * tow) * (0.45 + 0.55 * s.slow), 0.09, now); P.ag!.to(up ? 0.03 : 0.02 + 0.5 * Math.pow(v, 1.8) + 0.22 * tow, up ? 0.035 : 0.1, now);
    if (up) this.chopT = Math.min(this.chopT, 0.05); else if ((this.chopT -= dt) <= 0) { this.chopT = (0.64 - 0.44 * v) * (0.6 + 0.8 * r.uni()); if (v > 0.06) this.bit('chop', (0.08 + 0.26 * v + 0.2 * tow) * (0.6 + 0.5 * r.uni()), 0.75 + 0.3 * r.uni() + 0.15 * v, 0.2 * r.bi()); }
    // 天上那条：大鱼低，小鱼高
    const f = e.fly, y = f ? Math.max(0, f.y) : 0, big = f?.mood === 'flip', base = 560 * Math.pow(clamp((f?.draw ?? 3) / 3.3, 0.3, 4), -0.45), hz = base * Math.pow(2, (big ? 2.1 : 1.5) * clamp(y / 4.6, 0, 1.2)) * (0.86 + 0.14 * s.slow), blow = smooth(0.3, 1.2, y) * (big ? 1 : 0.35); P.hf!.to(hz, 0.035, now); P.of!.to(hz, 0.035, now); P.hg!.to(blow * 1.05, 0.05, now); P.og!.to(blow * 0.06, 0.05, now); P.hp!.to(e.flyPan * 0.8, 0.08, now);
    if (big && y > 0.8 && (this.dripT -= dt * s.slow) <= 0) { this.dripT = 0.05 + 0.12 * r.uni(); this.bit('drip', 0.12 + 0.28 * r.uni() * r.uni(), 0.6 + 1.1 * r.uni(), 0.8 * r.bi(), 0.5); }
    // 绳子磨着了：三成起就听得见，越往上越尖、颤得越快
    const T = s.rope.tail === 'fish' || s.rope.tail === 'skiff' ? s.rope.tension : 0, hot = T > 0.1 ? s.rope.fray : 0, red = smooth(0.12, 0.62, hot); P.sr!.to(Math.pow(2, (this.core.music.key.tonic - 57 + 7 * smooth(0.2, 1, hot)) / 12), 0.06, now); P.sg!.to(0.95 * red, 0.06, now); P.sf!.to(6 + 11 * hot, 0.1, now); P.sp!.to(e.tailPan * 0.4, 0.1, now);
    if (T > 0.55 && (this.creakT -= dt * (0.4 + 0.6 * s.slow)) <= 0) { this.creakT = lerp(0.9, 0.17, smooth(0.55, 1.15, T + 0.4 * hot)) * (0.75 + 0.5 * r.uni()); const wood = s.rope.tail === 'skiff', k = g.bank.one(wood ? 'creakA' : 'lineCreak'); if (k) g.start(k, { v: 0.12 + 0.3 * clamp(T - 0.4), rate: (wood ? 0.8 : 0.9) + 0.6 * clamp(T - 0.4) + 0.1 * r.bi(), pan: e.tailPan * 0.5, pr: 3, tag: 'bit', dur: wood ? 0.5 : 0.22, rel: 0.06 }); }
    P.pg!.to(0.62 * e.fry, 0.12, now); P.pr!.to((0.86 + 0.42 * e.fear) * thick, 0.1, now); P.pp!.to(e.fryPan * 0.8, 0.12, now);
    // 冲过来：远时只有闷闷的底，越近越亮、越高，贴身时压过马达
    const n = e.near; P.gg!.to(e.rush * (0.16 + 1.15 * n * n), e.rush > 0 ? 0.08 : 0.16, now); P.gl!.to(240 + 2500 * n * n, 0.07, now); P.gr!.to((e.rush > 0 ? 0.8 + 0.62 * n : 0.62) * thick, 0.09, now); P.gp!.to(e.nearPan * 0.75, 0.08, now);
    P.qg!.to(0.34 * e.surf * (up ? 0.3 : 1), 0.15, now); P.ql!.to(260 + 900 * e.surf, 0.15, now); P.qp!.to(e.surfPan * 0.6, 0.15, now);
  }
  dispose() { for (const s of this.srcs) try { s.stop(); } catch { /* 没起来 */ } for (const n of this.nodes) n.disconnect(); }
}

// ───── 排开每件事 ─────
interface Say { v?: number; rate?: number; pan?: number; /** 晚几秒 */ t?: number; /** 9 必须听见，6 平常，3 可以让路 */ pr?: number; wet?: number; /** 只响这么久 */ d?: number; /** 同一声至少隔几秒 */ gap?: number }
type Id = Mine | ShotId | SfxId;
/** 一小节十六格，谁先响：数越小越早进来 */
const BEAT = [0.12, 0.8, 0.5, 0.92, 0.3, 0.74, 0.42, 0.86, 0.18, 0.7, 0.55, 0.9, 0.36, 0.62, 0.24, 0.78], HAND = ['conH', 'shk', 'conL', 'shk', 'shk', 'conH', 'conH', 'shk', 'conL', 'shk', 'conH', 'shk', 'shk', 'conH', 'conL', 'conH'];
/** 绑在一个 Core 上，离线自检也直接用它 */
export class Desk {
  rig: Rig | null = null; private q: SeaEvent[] = []; private at: MusicScene | '' = ''; private last = 0; private busy = 0; private crowd = 0; private bed: { v: Voice; p: Par } | null = null; private tone: Par; private push: Par; private gaps = new Map<string, number>(); private rnd = new Rand(41); /** 供自检：让了路的声音 */ dropped: string[] = [];
  /** 沙丁：这一把捞了几条、响过几声、下一声最早何时 */ private got = 0; private rung = 0; private ringT = 0; private len = 0; private rate = 0; private reel: { v: Voice; id: string; g: Par; r: Par; idle: number } | null = null;
  private stage = 1; private stageT = 0; private party = 0; private hot = 0; private mu = -1; private muT = 0; private slot = -1; private beatN = 0; private beatAt = 0; private beatK = -99; private flapT = 0; private gullT = 14; private ear: Ear = { fry: 0, fryPan: 0, fear: 0, near: 0, nearPan: 0, rush: 0, fly: null, flyPan: 0, surf: 0, surfPan: 0, tailPan: 0 };
  /** 紧张程度，供自检：0 没事 1 盯上了 2 上钩 3 冲过来 */ lv = 0;
  constructor(readonly core: Core, private kit: Shop, private scene: (s: MusicScene, fade: number) => void) { this.tone = new Par(core.g.bus.music.tone.frequency, 25); this.push = new Par(core.g.bus.music.in.gain, 0.02); }
  event(e: SeaEvent) { this.q.push(e); }
  private has(k: SeaEvent['k']) { for (const e of this.q) if (e.k === k) return true; return false; }
  /** 同一刻挤进来的声音越多，后来的越轻，次要的干脆不响 */
  private say(id: Id, o: Say = {}) {
    const g = this.core.g, pr = o.pr ?? 6, now = g.now; if (o.gap) { if (now - (this.gaps.get(id) ?? -9) < o.gap) return; this.gaps.set(id, now); } if (pr < 9 && (this.busy > (pr < 5 ? 2.5 : 5.5) || this.crowd > (pr < 5 ? 10 : 15))) { if (this.dropped.length < 400) this.dropped.push(id); return; } const v = (o.v ?? 1) * (pr >= 9 ? 1 : 1 / (1 + 0.14 * this.busy)); this.busy += pr >= 9 ? 1.4 : 1;
    if (this.kit.has(id)) { const b = this.kit.get(id); if (b) g.start(b, { t: now + (o.t ?? 0), v, rate: o.rate, pan: o.pan, wet: o.wet ?? 0.14, pr, dur: o.d, rel: o.d ? 0.09 : undefined }); } else this.core.sfx.play(id, { v, rate: o.rate, pan: o.pan, delay: o.t, pr });
  }
  /** 采样库里没编成音效的单件：木头、扣子 */
  private raw(id: string, o: { v: number; rate?: number; pan?: number; t?: number; pr?: number }) { const g = this.core.g, b = g.bank.one(id); if (b) g.start(b, { t: g.now + (o.t ?? 0), v: o.v, rate: o.rate, pan: o.pan, wet: 0.14, pr: o.pr ?? 6 }); }
  private note(i: 'mar' | 'bel' | 'plk' | 'brs' | 'blp', n: number, v: number, t = 0, d = 0.4, wet = 0.3, pan = 0) { const g = this.core.g; playNote(g, i, this.core.music.tone(n), { t: g.now + t, d, v, wet, pan, pr: 6 }); }
  private pan(x: number, z: number, s: SeaState) { const dx = x - s.boat.x, dz = z - s.boat.z, d = Math.hypot(dx, dz); return d < 0.5 ? 0 : clamp((dx * RX + dz * RZ) / Math.max(d, 6), -1, 1) * 0.8; }
  /** 远处的事轻一些 */
  private far(x: number, z: number, s: SeaState) { const d = Math.max(0, Math.hypot(x - s.boat.x, z - s.boat.z) - 9) / 20; return 1 / (1 + d * d); }
  private fish(id: number, s: SeaState) { for (const f of s.fish) if (f.id === id) return f; return null; }

  /** 每帧。先把这一帧的事一起排开，再调一直响着的几层和配乐 */
  frame(s: SeaState) {
    const c = this.core, g = c.g, now = g.now, dt = clamp(now - this.last, 0, 0.1); if (dt <= 0) return; this.last = now; this.busy = Math.max(0, this.busy - dt * 14); let n = 0; for (const v of g.voices) if (!v.tag && !v.dead && v.t0 <= now && v.t1 > now) n++; this.crowd = n; if (!this.rig && this.kit.ready) this.rig = new Rig(c, this.kit);
    for (const e of this.q) this.on(e, s); this.q.length = 0; this.listen(s); if (this.rig?.off) this.rig.rest(false); this.rig?.tick(s, this.ear); this.bells(now); this.line(s, now, dt); this.flap(s, dt);
    if (!this.bed) { const b = g.bank.one('sea'), v = b && g.start(b, { v: 0.45, att: 1.5, dur: Infinity, bus: 'amb', pr: 9, tag: 'sea' }); if (v) this.bed = { v, p: new Par(v.g.gain, 0.02) }; } else if (now - this.bed.v.t0 > 3) this.bed.p.to(0.4 + 0.3 * this.ear.surf, 0.4, now);
    if (this.lv) this.gullT = Math.max(this.gullT, 9); else if ((this.gullT -= dt) < 0) { this.gullT = 20 + 26 * this.rnd.uni(); this.say('gull', { v: 0.3, pan: 0.7 * this.rnd.bi(), pr: 3 }); }
    this.music(s, now, dt);
  }
  /** 看一圈：沙丁、鲨鱼、浪各在哪边、离多近 */
  private listen(s: SeaState) {
    const e = this.ear, b = s.boat, h = s.hooked; e.fry = e.fear = e.surf = 0; for (const c of s.schools) { const d = Math.max(0, Math.hypot(c.cx - b.x, c.cz - b.z) - c.spread), q = d > 26 ? 0 : smooth(26, 3, d) * (0.32 + 0.68 * c.fear); if (q > e.fry) { e.fry = q; e.fear = c.fear; e.fryPan = this.pan(c.cx, c.cz, s); } }
    e.rush = 0; if (h?.kind === 'mako' && h.mood === 'hooked' && (h.deed === 'charge' || h.deed === 'turn')) { const go = h.deed === 'charge'; /* 吸完那口气还瞪着你，底下就先滚起来了 */ e.rush = go ? smooth(0, 0.25, h.t) : 0.6 * smooth(0.75, 1.7, h.t); e.near = smooth(27, 2.5, Math.hypot(h.x - b.x, h.z - b.z)) * (go ? 1 : 0.6); e.nearPan = this.pan(h.x, h.z, s); }
    e.fly = h && (h.mood === 'flip' || h.mood === 'leap') ? h : null; if (!e.fly) for (const f of s.fish) if (f.mood === 'flip') e.fly = f; if (e.fly) e.flyPan = this.pan(e.fly.x, e.fly.z, s); const t = s.rope.tail === 'skiff' ? s.skiff : h; e.tailPan = t ? this.pan(t.x, t.z, s) : 0;
    for (const w of s.swells) { const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw), dx = w.x - b.x, dz = w.z - b.z, along = dx * fx + dz * fz, wide = Math.max(0, Math.abs(dx * -fz + dz * fx) - w.half), q = (w.h / G.swell.h) * Math.exp(-(along * along) / 90 - (wide * wide) / 160); if (q > e.surf) { e.surf = q; e.surfPan = this.pan(b.x + fx * along, b.z + fz * along, s); } }
  }
  /** 沙丁落进船里：一条一声，五声一组往上挪，像倒了一串铃铛。来得太快就跳着响，一秒最多十七声 */
  private bells(now: number) {
    while (this.rung < this.got && this.ringT < now + 0.02) { const left = this.got - this.rung; this.rung += left > 8 ? Math.ceil(left / 8) : 1; const i = this.rung - 1, k = i % 5, n = 5 + k + Math.min(6, Math.floor(i / 5)), t = Math.max(0, this.ringT - now), p = (i & 1 ? 1 : -1) * (0.15 + 0.08 * k); this.ringT = Math.max(now, this.ringT) + 0.058; this.note('mar', n, 0.62 / (1 + 0.03 * left), t, 0.1, 0.25, p); if (k === 4) this.note('bel', n, 0.26, t, 0.12, 0.4, -p); if (i % 3 === 0) { const b = this.kit.get('drip'); if (b) this.core.g.start(b, { t: now + t, v: 0.45, rate: 0.9 + 0.05 * k, pan: p, wet: 0.1, pr: 3, tag: 'bit' }); } }
  }
  /** 绳子：吃着劲才唱，越紧越高；收线的棘轮、放线的轮鸣跟着真实的快慢 */
  private line(s: SeaState, now: number, dt: number) {
    const r = s.rope, taut = r.tail === 'fish' || r.tail === 'skiff', T = r.tension, on = taut && T > 0.05; this.core.setLine(on, on ? { note: 13 * Math.min(1.25, T) + 3 * r.fray + 4 * (s.hooked?.mood === 'hooked' ? s.hooked.tilt : 0) /* 快拽翻时再往上拧一把 */, tension: clamp(T * 0.86 + 0.22 * r.fray, 0, 1.25), vib: clamp(0.08 + 1.1 * smooth(0.15, 0.95, r.fray)), pan: this.ear.tailPan, reel: 0 } : undefined);
    const v = r.tail === 'none' ? 0 : clamp((r.len - this.len) / Math.max(0.004, dt), -20, 20); this.len = r.len; this.rate = Math.abs(v) > 19.9 ? this.rate : damp(this.rate, v, 14, dt); const m = Math.abs(this.rate), id = this.rate < 0 ? 'ratchet' : 'spin', want = m < 0.5 || (id === 'ratchet' && !r.reeling) || (r.tail === 'bait' && id === 'spin') ? 0 : id === 'ratchet' ? (taut ? 0.3 : 0.15) + 0.012 * m : 0.1 + 0.03 * m, sp = id === 'ratchet' ? 0.5 + 0.1 * m : 0.55 + 0.11 * m; let k = this.reel;
    if (k && (k.id !== id || want <= 0)) { k.g.to(0, 0.03, now); if ((k.idle += dt) > 0.12) { this.core.g.kill(k.v, now, 0.03); this.reel = k = null; } else return; } if (!want) return;
    if (!k) { const b = this.core.g.bank.one(id), x = b && this.core.g.start(b, { v: 0, rate: sp, dur: Infinity, bus: 'line', pr: 8, tag: 'reel' }); if (!x) return; this.reel = k = { v: x, id, g: new Par(x.g.gain, 0.01), r: new Par(x.src.playbackRate, 0.01), idle: 0 }; } k.idle = 0; k.g.to(want, 0.03, now); k.r.to(sp, 0.04, now);
  }
  /** 翻着肚皮的：时不时拍一下水；快缓过来时越拍越急，催你收 */
  private flap(s: SeaState, dt: number) { const f = s.hooked; if (f?.mood !== 'belly') { this.flapT = 0.7; return; } if ((this.flapT -= dt * s.slow) > 0) return; const k = f.kind === 'mako' ? clamp(f.t / Math.max(1, f.dur)) : 0.2; this.flapT = lerp(0.95, 0.2, smooth(0.45, 1, k)) * (0.85 + 0.3 * this.rnd.uni()); this.say('chop', { v: 0.5 + 0.35 * k, rate: (f.draw > 4 ? 0.78 : 1.05) + 0.25 * k + 0.1 * this.rnd.bi(), pan: this.pan(f.x, f.z, s), pr: 4 }); }

  // ───── 配乐 ─────
  private go(sc: MusicScene, fade: number) { if (sc === this.at) return; this.at = sc; this.scene(sc, fade); this.core.pump(); this.slot = -1; }
  /** 重新开局：把上一局留下的念头清掉，正在响的由它们自己收尾 */
  reset() { this.q.length = 0; this.party = this.hot = this.stageT = this.muT = this.beatN = this.got = this.rung = 0; this.stage = 1; this.mu = -1; this.core.music.set({ stage: 1, broken: false, hush: false, chain: 0 }); }
  /** 收上来了：大鱼整段砸回来唱两小节，小鱼只多唱一会儿 */
  private cheer(big: boolean, now: number) { const M = this.core.music; if (big) { M.set({ stage: 3, broken: true, hush: false }); this.stage = 3; this.go('fight', 0.01); } this.party = now + (big ? 5 : 2.6); }
  private music(s: SeaState, now: number, dt: number) {
    const M = this.core.music, f = s.hooked, b = s.boat, fast = clamp((b.speed - 3) / 10); let eye: FishState | null = null, most = -1; for (const q of s.fish) { const w = q.mood === 'keen' || q.mood === 'strike' ? q.appetite + (q.kind === 'mako' ? 2 : 0) : -1; if (w > most) { most = w; eye = q; } } const tug = s.rope.tail === 'skiff'; if (eye || tug) this.hot = now + 3.5;
    const rage = f?.kind === 'mako' && f.mood === 'hooked' && f.deed !== 'flee' && f.deed !== 'dart', warm = now < this.hot; this.lv = f ? (rage ? 3 : 2) : warm ? 1 : 0;
    if (f) {
      if (this.party) { this.party = 0; if (M.mood.broken) M.set({ broken: false }); }
      const want = clamp((rage ? 3 : f.kind === 'mako' ? 2 : f.tired > 0.1 ? 2 : 1) + (f.big ? 1 : 0), 1, 3); if (this.at !== 'fight') { this.stage = want; this.stageT = now; M.mood.stage = want as 1; this.go('fight', 0.02); }
      // 加一层当场排到下个小节线上，自带过门；减一层等够一阵、并且正好走到小节线才减
      else if (want > this.stage) { this.stage = want; this.stageT = now; } else if (want < this.stage && now > this.stageT + 2.4) { const p = M.beat(now)?.pos ?? 0; if (p % 4 < 0.3) { this.stage = want; this.stageT = now; } }
      if (M.mood.stage !== this.stage || M.mood.hush) M.set({ stage: this.stage as 1, hush: false }); M.tension(0.46 + 0.42 * smooth(0.25, 1, s.rope.fray));
    } else if (now > this.party) { this.party = 0; this.go('sail', 0.3); this.stage = 1; if (now > this.muT) { const v = warm ? 1 : 0.3 + 0.7 * fast; if (Math.abs(v - this.mu) > 0.08) { this.mu = v; this.muT = now + 0.3; M.speed = v; M.apply(warm ? 0.25 : 0.7); } } }
    // 整首歌再过一道闸：鱼翻上天、自己飞起来、撞懵了，都像隔了一层；一落地就敞开。越紧张推得越满：副歌原本和主歌一样响，只加层听不出一级一级往上
    const flip = f?.mood === 'flip'; this.push.to(this.party ? 1.3 : [0.9, 1.04, 1.25, 1.46][this.lv]!, 0.35, now); this.tone.to(flip ? 620 : b.stun > 0 ? 800 : b.air && b.airT > 0.08 ? 2600 : 20000, flip || b.air ? 0.05 : 0.03, now);
    const shark = eye?.kind === 'mako', hunt = shark && f?.kind !== 'mako' ? eye!.appetite : -1 /* 钩上的鲯鳅被鲨鱼盯上了，心跳照样来 */, I = f ? (rage ? 0.95 : f.mood === 'belly' ? 0.4 : 0.5 + 0.2 * fast + 0.15 * clamp(s.rope.tension)) : warm ? (tug || shark ? 0.5 : 0.3) + 0.35 * (tug ? clamp(s.rope.tension) : (eye?.appetite ?? 0)) : 0.06 + 0.3 * fast + 0.4 * clamp(this.got / 12); this.drums(now, clamp(this.party ? 0.7 : I), hunt, rage ? 0.4 + 0.6 * this.ear.near : 0); if (hunt < 0) this.beatN = 0;
  }
  /** 手鼓、心跳、垫在底下的低音都踩在歌的格子上。hunt 为鲨鱼盯饵的兴头（没有为负），rush 为冲锋多近 */
  private drums(now: number, I: number, hunt: number, rush: number) {
    const c = this.core, b = c.music.beat(now), g = c.g; if (!b) { this.slot = -1; if (hunt >= 0 && now > this.beatAt) { this.beatAt = now + lerp(1.15, 0.5, hunt); this.heart(now, hunt); } return; } const step = 60 / b.bpm / 4, p = b.pos * 4, to = Math.floor(p + 0.13 / step); if (this.slot < p - 2 || this.slot > to + 2) this.slot = Math.floor(p);
    while (this.slot < to) {
      const k = ++this.slot, t = now + (k - p) * step, i = ((k % 16) + 16) % 16; if (t < now - 0.01) continue; const hit = (id: string, at: number, v: number, rate = 1) => { const x = g.bank.one(id); if (x) g.start(x, { t: at, v, rate, bus: 'music', pr: 2, tag: 'hand', pan: i & 1 ? 0.3 : -0.25 }); }, low = (n: number, v: number) => playNote(g, 'b808', c.music.root(t) - 12 + n, { t, d: 0.22, v, bus: 'music', pr: 3, tag: 'hand' });
      if (I > BEAT[i]!) { hit(HAND[i]!, t, 0.26 + 0.32 * I + (i % 4 ? 0 : 0.08)); if (I > 0.82 && i % 4 === 3) hit(HAND[i]!, t + step / 2, 0.3); if (I > 0.9 && i % 8 === 6) hit('tomH', t, 0.3); }
      // 盯上饵：先两三声心跳，兴头上来了一直跳，越来越密，底下的低音跟着进
      if (hunt >= 0) { const gap = hunt > 0.6 ? 4 : 8; if (i % 4 === 0 && (!this.beatN || Math.abs(k - this.beatK) >= gap) && (this.beatN < 3 || hunt > 0.3)) { this.beatK = k; this.heart(t, hunt); } if (hunt > 0.3 && (i === 0 || i === 6 || (hunt > 0.6 && i === 10))) low(0, 0.3 + 0.3 * hunt); }
      if (rush > 0) { if (i % 2 === 0) hit(i % 8 === 6 ? 'tomH' : 'tomL', t, 0.24 + 0.34 * rush); if (i % 4 === 0) low(i === 12 ? 5 : 0, 0.35 + 0.3 * rush); }
    }
  }
  private heart(t: number, k: number) { this.beatN++; const b = this.kit.get('lub'); if (b) this.core.g.start(b, { t, v: (0.32 + 0.42 * k) * (this.beatN > 3 && k < 0.6 ? 0.7 : 1), rate: 0.9 + 0.22 * k, wet: 0.1, pr: 8 }); }

  // ───── 一件一件的事 ─────
  private on(e: SeaEvent, s: SeaState) {
    const g = this.core.g, h = this.rig, f = 'id' in e && typeof e.id === 'number' ? this.fish(e.id, s) : null, x = 'x' in e ? e.x : (f?.x ?? s.boat.x), z = 'z' in e ? e.z : (f?.z ?? s.boat.z), pan = this.pan(x, z, s), far = this.far(x, z, s), size = clamp(Math.pow((f?.draw ?? 3.3) / 3.3, -0.25), 0.74, 1.25), mako = 'kind' in e && e.kind === 'mako';
    switch (e.k) {
      // 饵
      case 'hopbait': this.say('cork', { v: 0.32, rate: 1.35, pan, pr: 4 }); this.say('splash.xs', { v: 0.55, rate: 1.25, pan, pr: 3 }); break;
      case 'plop': if (this.has('belly') || this.has('catch')) break; if (e.v < 0.35) this.say('splash.xs', { v: 0.5 * far, rate: 1.05, pan, pr: 3 }); else this.say(e.v > 0.75 ? 'splash.l' : 'splash.m', { v: (0.5 + 0.4 * e.v) * far, rate: 1.15 - 0.2 * e.v, pan, pr: 5 }); break;
      case 'newbait': this.raw('latch', { v: 0.35, rate: 1.3 }); this.say('drip', { v: 0.7, t: 0.12, pr: 4 }); this.note('blp', 5, 0.24, 0.1, 0.1); break;
      case 'nobait': this.note('mar', 4, 0.42, 0.3); this.note('mar', 2, 0.42, 0.46); this.note('mar', 0, 0.42, 0.66, 0.6); break;
      // 盯上、扑、咬
      case 'keen': if (mako) { this.beatN = 0; this.beatAt = 0; this.say('water.bulge', { v: 0.4 * far, rate: 0.8, pan, pr: 5, gap: 2 }); } else this.say('mood', { v: 0.8, pan, pr: 4, gap: 1.2 }); break;
      case 'strike': if (mako) { this.say('water.bulge', { v: 0.8, rate: 1.25, pan }); this.say('slash', { v: 0.7, rate: 0.78, pan }); } else { this.say('slash', { v: 0.42 * far, rate: 1.3, pan, pr: 5, gap: 0.4 }); } break;
      case 'whiff': this.say('clack', { v: (mako ? 1 : 0.5) * far, rate: mako ? 0.85 : 1.3, pan, pr: mako ? 7 : 5 }); this.say(mako ? 'splash.m' : 'splash.s', { t: 0.05, v: 0.6 * far, pan, pr: 4 }); break;
      case 'bite': this.say('bite.hook', { pan: pan * 0.5, pr: 9, rate: mako ? 0.92 : 1.12, v: mako ? 1 : 0.85 }); this.say('bite.take', { v: 0.8, rate: size, pan }); if (mako) { this.say('clack', { v: 0.8, rate: 0.75, pan, pr: 9 }); this.say('sub', { v: 0.6, rate: 1.15, d: 0.4, pr: 9 }); } break;
      case 'steal': g.duck('music', 0.45, 0.4); this.say('gulp', { pr: 9, rate: 0.9, pan }); this.say('sub', { pr: 9, v: 0.8, rate: 1.05 }); this.say('splash.l', { t: 0.04, v: 0.8, pan }); for (let i = 0; i < 3; i++) this.note('plk', 3 + 2 * i, 0.55, 0.3 + 0.07 * i, 0.5); break;
      // 鲨鱼：吸一口气 → 轰着过来（那一层在 Rig 里跟着远近走）→ 擦过去，或者撞上
      case 'turn': g.duck('music', 0.4, 0.75); h?.hush(0.5, 0.7); this.say('inhale', { v: 1, pan: pan * 0.7, pr: 9, rate: size, wet: 0.2 }); break;
      case 'charge': this.say('stalk', { v: 0.75, rate: size * 1.1, pan: pan * 0.5, pr: 9 }); this.say('water.bulge', { v: 0.6, pan }); break;
      case 'pass': { const k = smooth(8, 1.6, e.near); this.say('swish', { v: 0.6 + 0.7 * k, rate: 0.92 + 0.12 * k, pan, pr: 9, wet: 0.22 }); if (k > 0.5) { this.say('splash.m', { t: 0.06, v: 0.6, pan, pr: 5 }); this.say('ting', { t: 0.05, v: 0.55 * k, wet: 0.35, pr: 9 }); } break; }
      case 'ram': h?.choke(0.8); g.duck('music', 0.28, 0.55); this.say('slap', { pr: 9, rate: 0.7, v: 0.8 + 0.3 * e.v }); this.say('sub', { pr: 9, v: 0.7 + 0.3 * e.v, rate: 1.05 }); this.say('crash.wreck', { t: 0.03, v: 0.6 }); this.say('splash.l', { t: 0.12, v: 0.7 }); this.say('status.drunk', { t: 0.42, v: 0.8 }); break;
      // 甩上天：抽一鞭，哨音跟着它往上爬；砸下来时拍水加重低音
      case 'flip': g.duck('music', 0.45, 0.5); this.say('whip', { v: 1.1 * (0.4 + 0.6 * far), pan: pan * 0.5, pr: 9, rate: size }); this.say('leap.l', { v: 0.9 * far, rate: size, pan, t: 0.03 }); this.say('sub', { v: 0.45 * far, rate: 1.5, d: 0.25, pr: 9 }); break;
      case 'belly': { const w = e.size > 4.4, v = clamp(e.size / 4, 0.35, 1) * (0.35 + 0.65 * far); if (e.size > 2) { this.say('slap', { v: v * (w ? 1.3 : 1.05), rate: w ? 0.86 : 1, pan, pr: 9 }); this.say('sub', { v: (w ? 1.05 : 0.6) * v, rate: w ? 0.82 : 1.2, d: w ? undefined : 0.35, pr: 9 }); this.say(w ? 'splash.xl' : 'splash.l', { t: 0.03, v: 0.85 * v, rate: size, pan }); } else { this.say('splash.m', { v: 0.8, rate: size, pan }); this.say('judge.early', { t: 0.1, v: 0.7 }); } break; }
      case 'recover': this.say('splash.m', { v: 0.8 * far, rate: 0.9, pan }); if (s.hooked === f) this.say('stalk', { v: 0.7, rate: size * 1.2, pan: pan * 0.5, t: 0.05 }); break;
      // 鲯鳅跳：一次比一次累，那两粒音也一次比一次高
      case 'leap': { const n = 5 + Math.round(5 * (f?.tired ?? 0)); this.say('leap.s', { v: 0.95 * far, rate: 1.15 * size, pan, pr: 7 }); this.say('up', { v: 0.42 * far, rate: 1.25 * size, pan, pr: 5 }); this.note('mar', n, 0.34 * far, 0.02, 0.2, 0.3, pan); this.note('mar', n + 2, 0.34 * far, 0.09, 0.3, 0.3, pan); break; }
      case 'catch': this.caught(e, s, size); break;
      case 'scoop': this.got = Math.max(e.total, this.rung); break;
      case 'haul': this.haul(e.n); break;
      // 绳
      case 'snap': this.say('line.snap', { pr: 9 }); this.core.music.tape(); this.party = 0; break;
      case 'spit': this.say('cork', { pr: 9, rate: 0.9 }); this.say('bite.gone', { t: 0.14 }); this.core.music.tape(); this.party = 0; break;
      case 'wrap': this.say('zip', { v: 0.45 + 0.7 * clamp(s.rope.tension), rate: 0.92 + 0.25 * clamp(s.rope.tension), pan, pr: 8, gap: 0.35 }); break;
      case 'unwrap': this.say('zip', { v: 0.55, rate: 0.7, pr: 4, gap: 0.5, d: 0.2 }); break;
      case 'taut': this.say('thrum', { v: 0.4 + 0.75 * e.v, rate: 1.18 - 0.3 * e.v, pr: 8, gap: 0.22, pan: this.ear.tailPan * 0.4 }); break;
      // 船和浪
      case 'jump': if (this.has('ram')) break; this.say('cast.whoosh', { v: 0.45 + 0.5 * e.v, rate: 1.05 - 0.25 * e.v }); this.say('splash.m', { v: 0.3 + 0.4 * e.v, rate: 1.05, pr: 5 }); break;
      case 'land': h?.thud(e.v); this.say(e.v > 0.4 ? 'slap' : 'chop', { v: 0.35 + 0.6 * e.v, rate: 0.72, pr: 7 }); if (e.v > 0.4) { this.say('boat.slam', { v: 0.45 + 0.55 * e.v, pr: 7 }); this.say('sub', { v: 0.35 * e.v, rate: 1.4, d: 0.22, pr: 7 }); } break;
      case 'bump': { const own = Math.hypot(e.x - s.boat.x, e.z - s.boat.z) < 4; if (own) h?.thud(e.v); this.say(e.v > 0.55 ? 'crash.rock' : 'boat.bump', { v: (0.45 + 0.55 * e.v) * far, pan, pr: 7 }); if (own) { this.raw('hitWood', { v: 0.2 + 0.2 * e.v, rate: 1.35, pan }); this.raw('creakB', { v: 0.3 + 0.3 * e.v, rate: 0.95, t: 0.07 }); } break; }
      case 'ground': h?.thud(0.6); this.say('crash.reef', { v: 0.6, rate: 0.95, pan, pr: 6, gap: 0.5 }); break;
      case 'overreef': this.say('skill.wind', { v: 0.6, pr: 7 }); [5, 7, 9, 10, 12, 14].forEach((n, i) => { this.note('plk', n, 0.42 + 0.03 * i, 0.04 + 0.065 * i, 0.35); if (i > 3) this.note('bel', n, 0.24, 0.04 + 0.065 * i, 0.6, 0.6); }); break;
      // 小船
      case 'grab': this.say('hey', { v: 1, pan: this.pan(s.skiff.x, s.skiff.z, s) * 0.6, pr: 9, wet: 0.22 }); this.raw('lineCreak', { v: 0.35, rate: 0.9, t: 0.16 }); this.say('strike.hit', { t: 0.2, v: 0.6 }); break;
      case 'jolt': { const p = this.pan(s.skiff.x, s.skiff.z, s) * 0.6; this.raw('creakL', { v: 0.55 + 0.35 * e.v, rate: 0.95 + 0.5 * e.loose, pan: p, pr: 8 }); this.raw('creakB', { v: 0.6 + 0.4 * e.v, rate: 0.9 + 0.35 * e.loose, pan: p, t: 0.05, pr: 8 }); this.raw('hitWood', { v: 0.28 + 0.34 * e.v, rate: 1 + 0.3 * e.loose, pan: p }); this.note('mar', Math.round(5 * e.loose), 0.36, 0.05); break; }
      case 'freed': { const p = this.pan(s.skiff.x, s.skiff.z, s) * 0.6, now = g.now; this.say('splash.l', { v: 0.95, pan: p, pr: 9 }); this.say('water.surface', { t: 0.08, v: 0.9, pan: p }); this.raw('hitWood', { v: 0.45, rate: 1.1, pan: p }); this.say('sub', { v: 0.6, rate: 1.2, d: 0.4, pr: 9 }); [0, 2, 4, 5, 7, 9].forEach((n, i) => { this.note('mar', n + 2, 0.5, 0.1 + 0.075 * i, 0.5); this.note('brs', n, 0.2, 0.1 + 0.075 * i, 1.1 - 0.07 * i, 0.45); }); this.say('yahoo', { t: 0.55, v: 0.9, pan: p, pr: 9, wet: 0.25 }); this.cheer(true, now); break; }
      case 'thanks': this.say('toot', { t: this.has('snap') ? 0.6 : 0.1, v: 0.95, pan: this.pan(s.skiff.x, s.skiff.z, s) * 0.7, pr: 9, wet: 0.35 }); this.note('mar', 5, 0.35, 1.25); this.note('mar', 9, 0.35, 1.33, 0.6); break;
      case 'moor': { const k = 0.45 + 0.55 * this.far(s.skiff.x, s.skiff.z, s), p = this.pan(s.skiff.x, s.skiff.z, s); this.say('ting', { v: k, pan: p, pr: 9, wet: 0.45 }); this.raw('bumpS', { v: 0.3 * k, pan: p }); this.note('bel', 9, 0.3 * k, 0.06, 1, 0.6, p); break; }
      // 头一次用出这招：慢半拍再夸。飞过浅礁、空中接住本来就有一串，不重复
      case 'trick': if (e.id !== 'hop' && e.id !== 'aircatch') this.say('judge.string', { t: 0.5, v: 0.7, pr: 9 }); break;
      default: { const no: never = e; void no; }
    }
  }
  /** 上船。空中接住是清脆的一声「啪」；拉上来的是沉沉的一墩 */
  private caught(e: Extract<SeaEvent, { k: 'catch' }>, s: SeaState, size: number) {
    const shark = e.kind === 'mako', big = shark || !!s.held?.big; this.rig?.thud(big ? 1 : 0.5); if (e.air) { this.say('slap', { pr: 9, v: 1.1, rate: 1.3 * size }); this.raw('clap', { v: 0.6, rate: 1.05, pr: 9 }); } else { this.say('slap', { pr: 9, v: 0.9, rate: 0.85 * size }); this.raw('bump', { v: 0.6, rate: size, pr: 8 }); } this.say('sub', { pr: 9, v: big ? 1.05 : 0.5, rate: big ? 0.9 : 1.3, d: big ? undefined : 0.3 });
    if (big) this.say(e.best ? 'land.gold' : 'land.perfect', { t: 0.14, pr: 9 }); else if (e.air) this.say('land.perfect', { t: 0.12, pr: 9, v: 0.85 }); else this.say('land.small', { t: 0.12, v: 0.95 }); this.say('land.flop', { t: 0.55, v: 0.8, rate: size }); if (e.best && !big) this.say('gain.record', { t: 0.7, v: 0.55 }); this.cheer(big || e.air, this.core.g.now);
  }
  /** 一把捞完：落在拍子上收一下，捞得越多收得越满 */
  private haul(n: number) {
    const now = this.core.g.now, t = Math.max(0, this.core.music.grid(2, 0.3) - now); this.got = this.rung = 0; if (n < 3) return; if (n < 7) { this.note('mar', 5, 0.42, t); this.note('mar', 9, 0.42, t + 0.08, 0.5); return; } if (n < 15) { this.say('land.small', { t, v: 0.95 }); this.raw('coins', { v: 0.25, t }); return; }
    for (const k of [0, 2, 4, 5, 7]) this.note('brs', k, 0.2, t, 0.9, 0.4); for (const k of [10, 12, 14]) this.note('bel', k, 0.34, t, 0.9, 0.5); this.say('slap', { t, v: 0.75, rate: 1.15, pr: 9 }); this.say('sub', { t, v: 0.75, rate: 1.1, d: 0.5, pr: 9 }); if (n >= 30) this.say('land.gold', { t: t + 0.18, v: 0.85, pr: 9 }); else this.raw('spark2', { t: t + 0.05, v: 0.5 });
  }
  /** 画面停了：一直响着的都收住，下一帧来了自己接上 */
  rest() { if (!this.rig || this.rig.off) return; this.rig.rest(true); this.core.setLine(false); if (this.reel) { this.core.g.kill(this.reel.v); this.reel = null; } }
  dispose() { this.rig?.dispose(); this.rig = null; }
}

export class SeaSound {
  readonly a = createAudio(); private kit = new Shop(); private desk: Desk | null = null; private beat = 0;
  /** 没点开始就先把采样备好；画面停住不走时（显卡被收走、弹出提示），一直响着的几层也要停，免得马达空响 */
  constructor() { this.a.scene('sail', 0.6); if (typeof window !== 'undefined') window.setInterval(() => { if (performance.now() - this.beat > 700) this.desk?.rest(); }, 350); }
  /** 平板上要在头一次触摸里调；切后台与回来由 src/audio 自己管 */
  unlock() { this.a.unlock(); }
  mute(v: boolean) { this.a.setVolumes({ master: v ? 0 : 0.9, music: 0.68, sfx: 1, ambient: 0.8 }); }
  /** src/audio 只交出一层薄接口，马达这些要接在它的总线上才能一起静音、一起挂起，所以从里面取。中断后它会换一个新的，跟着换 */
  private get live(): Desk | null { const c = (this.a as unknown as { core?: Core | null }).core ?? null; if (c !== (this.desk?.core ?? null)) { this.desk?.dispose(); this.desk = c ? new Desk(c, this.kit, (s, f) => this.a.scene(s, f)) : null; } return this.desk && (this.desk.core.g.ctx as AudioContext).state === 'running' ? this.desk : null; }
  reset() { this.live?.reset(); }
  /** 四个频段：底鼓 军鼓 高频 旋律，画面跟拍用 */
  bands(): readonly number[] | null { return this.a.bands?.() ?? null; }
  event(e: SeaEvent, s: SeaState) { void s; this.live?.event(e); }
  frame(s: SeaState, rdt: number) { void rdt; this.beat = performance.now(); this.live?.frame(s); }
}
