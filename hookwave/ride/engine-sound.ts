// 船、风、线这几层一直响着的声音，加上拟音库里没有的几件：马达、压弯吃水、空转、线的警报、鱼在天上的哨音、五种闹法的前兆。
// 全接在 src/audio 那张信号图的总线上：静音、切后台、来电中断都跟着它走，这里不另开 AudioContext。
import { clamp, lerp, smooth } from '../src/core/math';
import type { Buf } from '../src/audio/bank';
import type { Core } from '../src/audio/core';
import { Biquad, Rand, Svf, TAU, bubbles, buf, burst, drive, fades, filt, level, modes, sweep, wrap } from '../src/audio/dsp/core';
import type { RideState } from './api';

const R = 24000;
/** 尾巴折回开头：一下一下的敲击做成循环才接得上 */
const fold = (o: Float32Array, n: number) => { const r = o.slice(0, n); for (let i = n; i < o.length; i++) r[i % n]! += o[i]!; return r; };
/** 滑音：f(u) 给频率，a(u) 给音量，h 是二倍频的量，让手机喇叭也听得见 */
function glide(o: Float32Array, t: number, dur: number, f: (u: number) => number, a: (u: number) => number, h = 0.25) { let p = 0; const s = Math.floor(t * R), n = Math.min(o.length - s, Math.floor(dur * R)); for (let i = 0; i < n; i++) { const u = i / (dur * R); p += TAU * f(u) / R; o[s + i]! += (Math.sin(p) + h * Math.sin(2 * p) + h * 0.4 * Math.sin(3 * p)) * a(u) * Math.min(1, i / 60) * Math.min(1, (1 - u) * 16); } }
const one = (o: Float32Array, pk: number, win = 0.12) => { fades(o, R, 0.001, 0.02); level([o], R, pk, 0.95, win); return o; };
/** 每件都是几十毫秒就算完的小段；数字是响度分贝，配平都在这里 */
const LOOP = {
  /** 双缸外挂机：一百二十八下点火，两缸一轻一重，每下都差一点点，循环才听不出来 */
  motor() { const c = 320, n = c * 128, o = new Float32Array(n + 4800), r = new Rand(9), b = new Svf(R); for (let k = 0; k < 128; k++) { const a = (k & 1 ? 0.74 : 1) * (1 + 0.16 * r.bi()), t = (k * c + 7 * r.bi() + 8) / R; modes(o, R, t, [[92, 0.34, 0.03], [186, 0.75, 0.026], [410, 1, 0.017], [930, 0.62, 0.009], [2050, 0.26, 0.005]], a); const s = Math.floor(t * R); b.set(1300, 1.1); for (let i = 0; i < 150; i++) { b.p(r.bi()); o[s + i]! += b.bp * 0.22 * a * (1 - i / 150); } } const x = fold(o, n); drive(x, 1.9); filt(x, 'hp', 85, R); filt(x, 'ls', 160, R, 0.7, -4); level([x], R, -20, 0.95, 1); return x; },
  /** 齿轮的尖音，空转时才冒头 */
  whine() { const n = R * 0.8, o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / R; o[i] = (Math.sin(TAU * 600 * t) + 0.4 * Math.sin(TAU * 1200 * t + 1) + 0.18 * Math.sin(TAU * 1800 * t)) * (1 + 0.35 * Math.sin(TAU * 75 * t)); } level([o], R, -20, 0.9, 0.5); return o; },
  /** 船帮吃进水里：咕噜噜的一团 */
  gurgle() { const n = Math.floor(R * 2.1), o = new Float32Array(n + 7200), r = new Rand(31), v = new Svf(R); let a = 0; for (let i = 0; i < o.length; i++) { if ((i & 31) === 0) { const w = TAU * i / n; v.set(330 + 130 * Math.sin(w * 17) + 70 * Math.sin(w * 41), 1.5); a = 0.55 + 0.45 * Math.sin(w * 27 + 2 * Math.sin(w * 5)); } v.p(r.bi()); o[i] = v.bp * a; } bubbles(o, R, { dur: 2.2, n: 60, f: [140, 760], amp: 0.6, seed: 4 }); const x = wrap(o, n); level([x], R, -20, 0.9, 1); return x; },
  /** 噪声底子：水沫、风、哨音都从它滤出来 */
  hiss() { const n = Math.floor(R * 2.7), o = new Float32Array(n + 7200), r = new Rand(77), b = new Biquad('hs', 2600, R, 0.7, -5); for (let i = 0; i < o.length; i++) o[i] = b.p(r.bi()); const x = wrap(o, n); level([x], R, -20, 0.95, 1); return x; },
  /** 绷紧的弦：两根差四赫兹，自己会颤 */
  strain() { const n = R / 2, o = new Float32Array(n), r = new Rand(5), b = new Biquad('bp', 1500, R, 1.2); for (let k = 1; k <= 7; k++) for (const f of [440, 444]) { const a = 1 / Math.pow(k, 1.15); for (let i = 0; i < n; i++) o[i]! += Math.sin(TAU * f * k * i / R + k * k) * a; } const z = new Float32Array(n + 2400); for (let i = 0; i < z.length; i++) z[i] = b.p(r.bi()); const w = wrap(z, n); for (let i = 0; i < n; i++) o[i] = o[i]! * (0.8 + 0.2 * Math.sin(TAU * 22 * i / R)) + w[i]! * 1.1; level([o], R, -20, 0.9, 0.5); return o; },
};
const SHOT = {
  /** 闪光：短、亮、不刺 */
  ting() { const o = buf(0.5, R); modes(o, R, 0, [[2349, 1, 0.4], [3520, 0.45, 0.26], [4711, 0.5, 0.18], [7070, 0.2, 0.08]]); burst(o, R, { dur: 0.008, f0: 5200, amp: 0.5, kind: 'hp', k: 3 }); return one(o, -17); },
  /** 鞭子：抽过去、炸一下、一道波顺着线跑远 */
  whip() { const o = buf(0.62, R); burst(o, R, { dur: 0.12, f0: 420, f1: 3800, q: 1.3, amp: 0.8, a: 0.9, k: 3, seed: 3 }); burst(o, R, { t: 0.105, dur: 0.06, f0: 1700, q: 0.8, amp: 1.7, kind: 'hp', a: 0.01, k: 7, seed: 5 }); sweep(o, R, 0.105, 0.07, 900, 160, 1.3, 4); burst(o, R, { t: 0.13, dur: 0.42, f0: 4600, f1: 1100, q: 5, amp: 0.8, a: 0.02, k: 4, seed: 8 }); return one(o, -12); },
  /** 鱼身拍水：先是一记脆的，再是水 */
  slap() { const o = buf(0.5, R); burst(o, R, { dur: 0.07, f0: 2600, q: 0.7, amp: 1.5, kind: 'lp', a: 0.01, k: 6 }); sweep(o, R, 0, 0.16, 210, 78, 1.4, 4); burst(o, R, { t: 0.015, dur: 0.4, f0: 1700, f1: 520, q: 0.8, amp: 0.8, a: 0.03, k: 5, seed: 4 }); bubbles(o, R, { t: 0.08, dur: 0.35, n: 26, f: [300, 1600], amp: 0.35, seed: 6 }); return one(o, -12); },
  /** 落到手里那一下。基频往下掉，二三倍频留给手机喇叭 */
  sub() { const o = buf(1.15, R); glide(o, 0, 1.1, (u) => 44 + 92 * Math.exp(-u * 13), (u) => Math.exp(-3.1 * u), 0.7); burst(o, R, { dur: 0.03, f0: 1400, q: 0.7, amp: 0.7, kind: 'lp', a: 0.02, k: 5 }); glide(o, 0, 0.34, (u) => 230 + 420 * Math.exp(-u * 7), (u) => 0.5 * Math.exp(-3.4 * u), 0.5); burst(o, R, { dur: 0.3, f0: 950, f1: 300, q: 0.7, amp: 0.85, a: 0.01, k: 4, seed: 18 }); drive(o, 2.2); return one(o, -10.5, 0.2); },
  /** 横冲：唰。连着两下，往它跑的那边挪 */
  slash() { const o = buf(0.24, R); burst(o, R, { dur: 0.2, f0: 1300, f1: 3400, q: 0.9, amp: 1, a: 0.22, k: 4.5, seed: 12 }); burst(o, R, { dur: 0.12, f0: 700, f1: 1500, q: 1.4, amp: 0.6, a: 0.3, k: 4, seed: 14 }); return one(o, -10.5); },
  /** 狂奔：越敲越快、越敲越高的一串蹄子 */
  gallop() { const o = buf(0.52, R); [0, 0.11, 0.2, 0.272, 0.33, 0.376, 0.413].forEach((t, i) => { const f = 233 * Math.pow(2, i / 6); modes(o, R, t, [[f, 1, 0.13], [f * 2.42, 0.75, 0.075], [f * 4.1, 0.5, 0.045]], 0.7 + 0.05 * i); burst(o, R, { t, dur: 0.02, f0: 2100, amp: 0.9, k: 4, seed: i + 2 }); }); drive(o, 3.2); return one(o, -9); },
  /** 跃出：一声往上翘的滑哨，尾巴上带水泡 */
  up() { const o = buf(0.5, R); glide(o, 0, 0.42, (u) => 294 * Math.pow(4, Math.pow(u, 1.25)), (u) => 0.45 + 0.55 * u); bubbles(o, R, { t: 0.05, dur: 0.34, n: 22, f: [500, 1900], amp: 0.4, seed: 21 }); return one(o, -15); },
  /** 冲船：低低的几步，越走越近 */
  stalk() { const o = buf(0.95, R); [0, 0.31, 0.53, 0.69].forEach((t, i) => { const s = Math.floor(t * R), n = Math.floor(0.22 * R), v = new Svf(R); for (let j = 0; j < n && s + j < o.length; j++) { const x = j / R, u = j / n; let y = 0; for (const f of [73.4, 77.8, 146.8]) y += 2 * ((f * x) % 1) - 1; if ((j & 31) === 0) v.set((760 + 260 * i) * (1.5 - u), 1.2); v.p(y); o[s + j]! += v.lp * Math.min(1, j / 90) * Math.exp(-3.4 * u) * Math.min(1, (1 - u) * 8) * (0.55 + 0.15 * i); } }); drive(o, 1.8); filt(o, 'ls', 170, R, 0.7, -5); return one(o, -12, 0.2); },
  /** 下扎：往下滑、越来越闷，咕噜噜沉下去 */
  down() { const o = buf(0.68, R); glide(o, 0, 0.44, (u) => 784 * Math.pow(0.16, Math.pow(u, 0.8)), (u) => 1 - 0.45 * u, 0.18); bubbles(o, R, { t: 0.24, dur: 0.38, n: 16, f: [120, 460], amp: 0.9, seed: 23, rise: 0.7 }); filt(o, 'lp', 1500, R); return one(o, -14); },
  /** 瓶塞出水：啵 */
  cork() { const o = buf(0.42, R); glide(o, 0, 0.055, (u) => 210 + 1150 * u * u, () => 1, 0.15); burst(o, R, { t: 0.046, dur: 0.05, f0: 1500, q: 0.8, amp: 1.3, a: 0.02, k: 5, seed: 9 }); modes(o, R, 0.048, [[430, 0.9, 0.09], [860, 0.35, 0.05]]); bubbles(o, R, { t: 0.09, dur: 0.28, n: 14, f: [500, 1800], amp: 0.4, seed: 27 }); return one(o, -12); },
  /** 一口吞：咔，咕嘟 */
  gulp() { const o = buf(0.62, R); burst(o, R, { dur: 0.06, f0: 1300, q: 0.8, amp: 1.5, kind: 'lp', a: 0.02, k: 5, seed: 15 }); sweep(o, R, 0, 0.1, 240, 70, 1.2, 3); glide(o, 0.12, 0.13, (u) => 430 * Math.pow(0.3, u), (u) => Math.sin(Math.PI * Math.min(1, u * 1.2))); glide(o, 0.28, 0.16, (u) => 120 * Math.pow(3.6, u), (u) => Math.sin(Math.PI * u)); bubbles(o, R, { t: 0.4, dur: 0.18, n: 7, f: [260, 700], amp: 0.5, seed: 33 }); return one(o, -12); },
  /** 船底磕浪、鱼打水漂，都用它 */
  chop() { const o = buf(0.17, R); burst(o, R, { dur: 0.06, f0: 800, q: 0.8, amp: 1.3, kind: 'lp', a: 0.03, k: 6, seed: 40 }); burst(o, R, { t: 0.006, dur: 0.15, f0: 2300, f1: 1400, q: 0.7, amp: 0.45, a: 0.06, k: 5, seed: 41 }); return one(o, -17, 0.06); },
  /** 一滴水 */
  drip() { const o = buf(0.2, R); glide(o, 0, 0.05, (u) => 900 + 900 * u, (u) => 1 - u, 0.05); glide(o, 0.07, 0.03, (u) => 1500 + 1300 * u, (u) => 0.5 * (1 - u), 0.05); return one(o, -20, 0.05); },
  /** 巨物从头顶过去：一大团风先压下来，过了头顶调子往下一沉 */
  pass() { const o = buf(2.9, R), r = new Rand(61), v = new Svf(R), w = new Svf(R); let p = 0, near = 0, dop = 1; for (let i = 0; i < o.length; i++) { if ((i & 31) === 0) { const t = i / R, d = (t - 1.25) / 0.62; near = Math.exp(-d * d); dop = 1 - 0.36 * smooth(0.85, 1.7, t); v.set((130 + 520 * near) * dop, 0.9); w.set((320 + 1500 * near) * dop, 1.6); } const x = r.bi(); v.p(x); w.p(x); p += TAU * 82 * dop / R; o[i] = v.lp * (0.12 + near) * 1.5 + w.bp * near * near * 0.6 + Math.tanh(1.6 * (Math.sin(p) + 0.6 * Math.sin(2 * p) + 0.35 * Math.sin(3 * p + 1))) * near * 0.34; } fades(o, R, 0.2, 0.5); level([o], R, -13, 0.95, 0.4); return o; },
  /** 没接住，弹起来 */
  boing() { const o = buf(0.46, R); glide(o, 0, 0.42, (u) => (240 + 330 * u) * (1 + 0.16 * (1 - u) * Math.sin(TAU * 19 * u * 0.42)), (u) => Math.exp(-3 * u), 0.3); return one(o, -15); },
};
type LoopId = keyof typeof LOOP; export type ShotId = keyof typeof SHOT;
/** 现做的采样。AudioBuffer 不属于哪个 context，重建之后照样能用 */
export class Kit {
  readonly m = new Map<string, Buf>(); private left: string[] = [...Object.keys(LOOP), ...Object.keys(SHOT)];
  /** 载入时一件一件做，不卡载入画面；now 为真就当场做完 */
  constructor(now = false) { if (typeof AudioBuffer === 'undefined') { this.left = []; return; } if (now) while (this.next()); else { const f = () => { if (this.next()) setTimeout(f, 12); }; setTimeout(f, 60); } }
  private next(): boolean { const id = this.left.shift(); if (!id) return false; const loop = id in LOOP, d = (loop ? LOOP[id as LoopId] : SHOT[id as ShotId])(), b = new AudioBuffer({ numberOfChannels: 1, length: d.length, sampleRate: R }); b.copyToChannel(d as Float32Array<ArrayBuffer>, 0); this.m.set(id, { b, loop: loop ? [0, d.length / R] : undefined }); return this.left.length > 0; }
  get ready() { return !this.left.length && this.m.size > 0; }
  has(id: string): id is ShotId { return id in SHOT; }
}
/** 变化够大、隔得够久才写一次，自动化时间线不会越积越长 */
export class Par {
  private v = NaN; private t = -9;
  constructor(private p: AudioParam, private eps: number) {}
  to(v: number, tc: number, now: number) { if (Math.abs(v - this.v) < this.eps || (now - this.t < 0.022 && this.v === this.v)) return; this.v = v; this.t = now; this.p.setTargetAtTime(v, now, tc); }
}
/** 一直响着的几层。节点在开头建好就不再增减 */
export class Hull {
  private nodes: AudioNode[] = []; private srcs: AudioScheduledSourceNode[] = []; private P: Record<string, Par> = {}; readonly out: GainNode; private boat: GainNode;
  private dip = 0; private cough = 0; private last = 0; private rnd = new Rand(19); private y = 0; private chopT = 0; private creakT = 0; private dripT = 0;
  /** 转速，供自检 */ rev = 0;
  constructor(private core: Core, private kit: Kit) {
    const c = core.g.ctx, now = c.currentTime, gain = (v = 0) => { const g = c.createGain(); g.gain.value = v; this.nodes.push(g); return g; }, bq = (t: BiquadFilterType, f: number, q: number) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; this.nodes.push(b); return b; }, pan = () => { const p = c.createStereoPanner(); this.nodes.push(p); return p; };
    const src = (id: LoopId, off = 0) => { const s = c.createBufferSource(), b = kit.m.get(id)!; s.buffer = b.b; s.loop = true; s.loopStart = 0; s.loopEnd = b.loop![1]; s.start(now, off); this.srcs.push(s); this.nodes.push(s); return s; }, chain = (...n: AudioNode[]) => { for (let i = 1; i < n.length; i++) n[i - 1]!.connect(n[i]!); return n; }, osc = (f: number) => { const o = c.createOscillator(); o.frequency.value = f; o.start(now); this.srcs.push(o); this.nodes.push(o); return o; }, par = (k: string, p: AudioParam, eps: number) => { this.P[k] = new Par(p, eps); };
    this.out = gain(1); this.out.connect(core.g.mix); this.boat = gain(1); this.boat.connect(this.out);
    const m = src('motor'), ml = bq('lowpass', 900, 0.9), mg = gain(), w = src('whine'), wg = gain(); chain(m, ml, mg, this.boat); chain(w, wg, this.boat); par('rev', m.playbackRate, 0.004); par('wrev', w.playbackRate, 0.004); par('mlp', ml.frequency, 15); par('mg', mg.gain, 0.004); par('wg', wg.gain, 0.002);
    const u = src('gurgle'), ug = gain(); chain(u, ug, this.boat); par('ug', ug.gain, 0.004); par('ur', u.playbackRate, 0.01);
    const f = src('hiss'), fb = bq('bandpass', 900, 0.6), fg = gain(), fp = pan(); chain(f, fb, fg, fp, this.boat); par('ff', fb.frequency, 15); par('fg', fg.gain, 0.004); par('fp', fp.pan, 0.02);
    const a = src('hiss', 1.1), ab = bq('bandpass', 500, 0.9), ag = gain(); chain(a, ab, ag, this.out); par('af', ab.frequency, 8); par('ag', ag.gain, 0.004);
    // 哨音：窄缝里挤出来的风，加一点点纯音，鱼飞多高它就多高
    const h = src('hiss', 1.9), hb = bq('bandpass', 600, 16), hg = gain(), o = osc(600), og = gain(), hp = pan(); chain(h, hb, hg, hp, this.out); chain(o, og, hp); hp.connect(core.g.bus.sfx.wet); par('hf', hb.frequency, 3); par('of', o.frequency, 2); par('hg', hg.gain, 0.004); par('og', og.gain, 0.002); par('hp', hp.pan, 0.02);
    // 警报：绷紧的弦一闪一闪地颤，越热闪得越快
    const s = src('strain'), sl = bq('lowpass', 1700, 0.5), am = gain(0.54), lfo = osc(7), dep = gain(0.46), sg = gain(), sp = pan(); chain(s, sl, am, sg, sp, this.out); lfo.connect(dep); dep.connect(am.gain); par('sr', s.playbackRate, 0.003); par('sg', sg.gain, 0.003); par('sf', lfo.frequency, 0.15); par('sp', sp.pan, 0.02);
  }
  /** 一声小的：船底磕浪、线吱、水珠 */
  private bit(id: ShotId, v: number, rate: number, pan = 0, wet = 0.1) { const b = this.kit.m.get(id); if (b) this.core.g.start(b, { v, rate, pan, wet, pr: 2, tag: 'bit' }); }
  /** 落水、磕碰：转速往下一沉 */
  thud(v: number) { this.dip = Math.max(this.dip, 0.1 + 0.2 * v); }
  /** 让一让：要紧的声音响时，船先退半步 */
  hush(to: number, hold: number) { const g = this.boat.gain, t = this.core.g.now; g.setTargetAtTime(to, t, 0.03); g.setTargetAtTime(1, t + hold, 0.18); }
  /** 整层收住或放开 */ off = false;
  rest(on: boolean) { this.off = on; const t = this.core.g.now; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(on ? 0 : 1, t, 0.12); }
  /** 掀船、撞飞：马达呛几口水 */
  choke(sec: number) { this.cough = sec; }
  /** 每帧。pan 为鱼在左还是右 */
  tick(s: RideState, pan: number) {
    const g = this.core.g, now = g.now, dt = clamp(now - this.last, 0, 0.1); if (dt <= 0) return; this.last = now; const P = this.P, b = s.boat, l = s.line, f = s.fish, a = s.air, thick = 0.5 + 0.5 * s.slow, r = this.rnd;
    const up = b.hop > 0.15 ? 1 : 0, v = clamp(b.speed / 22), side = Math.max(Math.abs(b.lean), clamp(Math.abs(b.drift ?? 0) * 1.3)), w = s.wake, draft = w && Math.abs(w.off) < w.r ? 1 : 0, gain = f && f.act === 'run' && f.phase === 'go' ? f.k : 0, bite = side * side * (1 - up), sky = s.phase === 'air' ? 1 : 0, pull = l.mode === 'tight' ? clamp(l.tension) : 0; this.dip = Math.max(0, this.dip - dt); this.cough = Math.max(0, this.cough - dt);
    // 马达：快了就高，压弯和拉紧往下坠，钻在尾流里越吸越尖，离水没了阻力一下子蹿上去，落水又被闷住
    let rev = 0.72 + 0.5 * v + 0.12 * b.surge + 0.3 * s.charge + 0.26 * gain - 0.13 * bite - 0.06 * pull; rev *= up ? 1.5 : 1; if (this.dip > 0) rev *= 0.76; if (this.cough > 0) rev *= 0.62 + 0.2 * Math.sin(now * 31) * Math.sin(now * 13); rev *= thick; this.rev = rev;
    const tc = up ? 0.045 : 0.07, lp = up ? 4600 : (620 + 1500 * v + 900 * s.charge) * (1 - 0.72 * bite) * (this.dip > 0 ? 0.6 : 1); P.rev!.to(rev, tc, now); P.wrev!.to(rev * (up ? 1.12 : 1), tc, now); P.mlp!.to(sky ? 380 : lp, 0.06, now); P.mg!.to((0.2 + 0.16 * v + 0.12 * s.charge + 0.06 * bite) * (sky ? 0.22 : 1) * (this.cough > 0 && Math.sin(now * 43) > 0.2 ? 0.3 : 1), sky ? 0.05 : 0.07, now); P.wg!.to(sky ? 0 : up ? 0.13 : 0.008 + 0.03 * s.charge + (draft ? 0.05 + 0.09 * gain : 0), 0.05, now);
    // 水：侧立时船帮咬进水里，沫子往外甩
    const wet = 1 - up; P.ug!.to(wet * (sky ? 0.03 : 0.04 + 0.42 * bite * (0.4 + 0.6 * v)), 0.06, now); P.ur!.to((0.8 + 0.5 * v) * thick, 0.1, now); P.ff!.to(650 + 900 * v + 500 * side, 0.08, now); P.fg!.to(wet * (sky ? 0.25 : 1) * (0.05 + 0.17 * Math.pow(v, 1.3) + 0.15 * bite * v), 0.07, now); P.fp!.to(clamp(b.lean * 0.6, -0.6, 0.6), 0.1, now);
    const gap = 0.62 - 0.46 * v; if (up || sky) this.chopT = Math.min(this.chopT, 0.05); else if ((this.chopT -= dt) <= 0) { this.chopT = gap * (0.6 + 0.8 * r.uni()); this.bit('chop', (0.12 + 0.3 * v) * (0.6 + 0.5 * r.uni()), 0.75 + 0.3 * r.uni() + 0.15 * v, 0.2 * r.bi()); }
    // 风：平时跟着船速，钻进尾流就忽然没了；鱼在天上时别的都退下去，只剩它
    P.af!.to((300 + 620 * v + (sky ? 260 : 0) + 200 * up) * (0.45 + 0.55 * s.slow), 0.09, now); P.ag!.to((0.02 + 0.78 * Math.pow(v, 1.8)) * (draft ? 0.1 : 1) + (sky ? 0.2 : 0) + 0.06 * up, sky ? 0.12 : 0.08, now);
    if (sky && (this.dripT -= dt * s.slow) <= 0) { this.dripT = 0.05 + 0.13 * r.uni(); this.bit('drip', 0.12 + 0.3 * r.uni() * r.uni(), 0.6 + 1.1 * r.uni(), 0.8 * r.bi(), 0.5); }
    // 鱼飞多高，哨音就多高。大鱼低，小鱼高
    const y = f ? Math.max(0, f.y) : 0, vy = Math.abs(y - this.y) / Math.max(dt, 0.004); this.y = y; const top = a ? a.h : 5, q = clamp(y / top, 0, 1.2), base = 520 * Math.pow(clamp((f?.draw ?? 3) / 3.3, 0.3, 4), -0.45), hz = base * Math.pow(2, 1.7 * q) * (0.86 + 0.14 * s.slow), blow = f && s.phase !== 'caught' ? smooth(0.35, 1.2, y) : 0; void vy;
    P.hf!.to(hz, 0.035, now); P.of!.to(hz, 0.035, now); P.hg!.to(blow * (sky ? 1.1 : 0.5), 0.05, now); P.og!.to(blow * (sky ? 0.05 : 0.02), 0.05, now); P.hp!.to(pan * 0.6, 0.08, now);
    // 线热：六成开始吱，七成往上像警报一样颤
    const on = l.mode === 'tight' && s.phase === 'fight', hot = on ? l.heat : 0, red = smooth(0.52, 0.82, hot), tone = Math.pow(2, (g.ctx ? this.core.music.key.tonic - 57 + 4 * smooth(0.6, 1, hot) : 0) / 12); P.sr!.to(tone, 0.06, now); P.sg!.to(1.05 * red, 0.07, now); P.sf!.to(6 + 8 * clamp((hot - 0.6) / 0.4), 0.1, now); P.sp!.to(pan * 0.4, 0.1, now);
    if (on && hot > 0.35) { if ((this.creakT -= dt * (0.4 + 0.6 * s.slow)) <= 0) { this.creakT = lerp(0.62, 0.15, smooth(0.35, 0.95, hot)) * (0.75 + 0.5 * r.uni()); const k = g.bank.one('lineCreak'); if (k) g.start(k, { v: 0.22 + 0.4 * hot, rate: 0.95 + 0.7 * hot + 0.1 * r.bi(), pan: pan * 0.4, pr: 3, tag: 'bit', dur: 0.22, rel: 0.06 }); } }
  }
  dispose() { for (const s of this.srcs) try { s.stop(); } catch { /* 没起来 */ } for (const n of this.nodes) n.disconnect(); }
}
