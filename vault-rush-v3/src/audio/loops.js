// 持续声：预先合成一段无缝循环，播放时只调音量/转速/滤波，每帧调用几乎零开销。
import { makeRng } from '../core/util.js';
import { buf, SR, line, hump, perc, ring, hiss, tone, filt, drive, dc, level, loopify, SVF } from './dsp.js';
import { alarmBell } from './sfx.js';
import { toBuffer, VOICES, untilEnd } from './synth.js';
import { loops as chaseLoops } from '../heist/chase/stageSound.js';
import { loops as kitLoops } from './sfxKit.js';
import { loops as streetLoops } from './sfxStreet.js';
import { loops as specialLoops } from './sfxSpecial.js';
import { loops as storyLoops } from './sfxStory.js';
import { loops as relicLoops } from './sfxRelic.js';

const TAU = Math.PI * 2;
/** 平稳噪声段（多铺 x 秒用于首尾交叉） */
const bed = (sec, r, layers, x = 0.25) => { const o = buf(sec + x); for (const l of layers) hiss(o, 0, sec + x, { rng: r, ...l }); return o; };
/** 周期噪声：把与时长整除的调幅直接乘上去，保证接缝处相位连续 */
const am = (o, hz, depth, shape = 1) => { for (let i = 0; i < o.length; i++) { const s = 0.5 + 0.5 * Math.sin((TAU * hz * i) / SR); o[i] *= 1 - depth + depth * s ** shape; } return o; };
/** 环形叠加：越过末尾的部分绕回开头，天然无缝 */
const wrap = (sec, tail, fn) => { const o = buf(sec + tail), n = Math.round(sec * SR); fn(o); const out = o.slice(0, n); for (let i = n; i < o.length; i++) out[i - n] += o[i]; return out; };

/** 环形滤波：先空跑一圈让滤波器进入稳态，接缝处不留瞬态 */
const circ = (o, fn) => { const y = new Float32Array(o.length * 2); y.set(o); y.set(o, o.length); return fn(y).slice(o.length); };
const cfilt = (o, type, f, q) => circ(o, (y) => filt(y, type, f, q));

/** 一段爆燃循环：rate 点火频率，整数个点火周期 */
const engineLoop = (r, hz, fires, modes, nz) => wrap(fires / hz, 0.25, (o) => {
  const amp = Array.from({ length: 8 }, () => 0.75 + r() * 0.45), jt = Array.from({ length: 8 }, () => (r() - 0.5) * 0.05);
  for (let i = 0; i < fires; i++) ring(o, (i + 0.1 + jt[i % 8]) / hz, modes, amp[i % 8] * (0.92 + r() * 0.16), 0.0012);
  for (let i = 0; i < fires; i++) hiss(o, i / hz, 0.7 / hz, { f: 900, q: 0.5, env: perc(0.002, 0.7 / hz), g: nz, rng: r });
});

/**
 * lv 响度；rate:[最低,最高]；lp(level, rate) → 低通截止（省略则不加滤波）；
 * layers 多层时按 rate 交叉淡化；fade 淡入淡出时间常数
 */
export const LOOPS = {
  // 警铃：响 0.95 秒歇 0.55 秒，隔着墙的感觉，长时间听也不烦
  alarm: { lv: -26, room: 1, gen: (r) => cfilt(wrap(1.5, 0.35, (o) => alarmBell(o, 0, 0.95, r, 0.5)), 'lp', 2600, 0.6) },
  // 热熔钻：电机嗡鸣 + 磨削颗粒
  drill: { lv: -27, gen: (r) => {
    const o = bed(1.5, r, [{ f: 1900, q: 1.1, g: 0.42, rough: 0.6, grain: 0.003 }, { f: 620, q: 0.8, g: 0.5, rough: 0.4 }]);
    tone(o, 0, o.length / SR, { f: 92, wave: 'saw', g: 0.3 }); tone(o, 0, o.length / SR, { f: 276, wave: 'sqr', g: 0.08, duty: 0.4 });
    return cfilt(am(loopify(o, 0.25), 14, 0.35), 'lp', 3400, 0.7);
  } },
  // 绞盘：低频电机 + 棘轮咔哒 + 石头刮地
  winch: { lv: -25, gen: (r) => {
    const o = am(loopify(bed(2, r, [{ f: 240, q: 0.7, g: 0.9, rough: 0.8, grain: 0.018 }, { f: 720, q: 0.8, g: 0.35, rough: 0.9, grain: 0.012 }]), 0.25), 3, 0.3);
    const n = wrap(2, 0.2, (x) => { for (let i = 0; i < 16; i++) ring(x, i * 0.125 + 0.004, [[610, 0.4, 0.035], [1130, 0.3, 0.025], [260, 0.5, 0.05]], 0.4 + (i % 2) * 0.12, 0.0006); tone(x, 0, 2, { f: 55, wave: 'saw', g: 0.12 }); tone(x, 0, 2, { f: 165, g: 0.12 }); });
    for (let i = 0; i < o.length && i < n.length; i++) o[i] += n[i];
    return cfilt(o, 'lp', 3000, 0.7);
  } },
  // 地牛推车：小轮碾地砖缝
  cartroll: { lv: -26, rate: [0.5, 1.6], lp: (l) => 900 + l * 2600, gen: (r) => {
    const o = loopify(bed(1.6, r, [{ f: 170, q: 0.7, g: 1, rough: 0.6, grain: 0.01 }, { f: 950, q: 0.8, g: 0.26, rough: 0.9, grain: 0.006 }]), 0.25);
    const n = wrap(1.6, 0.2, (x) => { for (let i = 0; i < 8; i++) for (const d of [0, 0.055]) { ring(x, i * 0.2 + d + r() * 0.008, [[138, 0.7, 0.05], [390, 0.35, 0.035], [840, 0.18, 0.02]], d ? 0.6 : 0.85, 0.001); } for (let i = 0; i < 5; i++) ring(x, r() * 1.5, [[1650 + r() * 500, 0.12, 0.05]], 0.6, 0.002); });
    for (let i = 0; i < o.length && i < n.length; i++) o[i] += n[i];
    return o;
  } },
  // 警笛：缓慢的 wail，低通后像隔着几条街
  siren: { lv: -28, room: 2, rate: [0.6, 1.6], gen: () => {
    const T = 3.2, o = buf(T), f = (t) => 760 - 300 * Math.cos((TAU * t) / T); let p = 0;
    const cyc = Math.round(760 * T) / (760 * T); // 微调使整段恰为整数周期
    for (let i = 0; i < o.length; i++) { p += (f(i / SR) * cyc) / SR; const a = TAU * p; o[i] = Math.sin(a) + 0.32 * Math.sin(2 * a) + 0.2 * Math.sin(3 * a) + 0.08 * Math.sin(5 * a); }
    return o;
  } },
  // 面包车引擎：低转、高转两层，按转速交叉（基频与 at 成正比，交叉时音高一致）
  engine: { lv: -23.5, rate: [0.45, 2.6], lp: (l, k) => 500 + k * 1100 + l * 900, fade: 0.05, layers: [
    { at: 0.6, gen: (r) => drive(engineLoop(r, 34, 48, [[68, 0.42, 0.06], [124, 0.55, 0.055], [214, 0.6, 0.045], [390, 0.5, 0.032], [760, 0.3, 0.02], [1350, 0.12, 0.012]], 0.6), 1.8) },
    { at: 1.5, gen: (r) => drive(engineLoop(r, 85, 120, [[88, 0.35, 0.04], [172, 0.55, 0.036], [330, 0.6, 0.03], [610, 0.5, 0.022], [1150, 0.32, 0.014], [2050, 0.12, 0.008]], 0.7), 2) },
  ] },
  // 氮气：喷焰呼啸
  nitro: { lv: -21, rate: [0.7, 1.5], fade: 0.06, gen: (r) => { const o = bed(1.6, r, [{ f: 380, q: 0.6, g: 0.9, rough: 0.35, grain: 0.012 }, { f: 1700, q: 0.7, g: 0.6, rough: 0.3 }, { f: 3900, q: 0.8, g: 0.14 }]); return cfilt(drive(am(loopify(o, 0.25), 17.5, 0.25), 1.6), 'lp', 4800, 0.6); } },
  // 轮胎尖啸：窄带噪声 + 走调的锯齿，压住高频
  skid: { lv: -25, rate: [0.7, 1.35], fade: 0.035, gen: (r) => {
    const o = buf(1.45); let w = 0;
    const nb = [new SVF(860, 9), new SVF(1290, 10), new SVF(1950, 9)];
    let p = 0; for (let i = 0; i < o.length; i++) {
      if ((i & 63) === 0) { w += (r() * 2 - 1) * 9 - w * 0.03; nb[0].set(860 + w * 2, 9); nb[1].set(1290 + w * 3, 10); nb[2].set(1950 + w * 4, 9); }
      p += (860 + w * 2) / SR; const n = r() * 2 - 1, q = p % 1;
      o[i] = nb[0].bp(n) * 1.7 + nb[1].bp(n) * 1.1 + nb[2].bp(n) * 0.5 + (2 * q - 1) * 0.1;
    }
    return cfilt(loopify(o, 0.25), 'lp', 3200, 0.7);
  } },
  // 直升机：桨叶拍打
  heli: { lv: -24, rate: [0.8, 1.25], gen: (r) => {
    const o = wrap(1.6, 0.2, (x) => { for (let i = 0; i < 18; i++) { const t = (i * 1.6) / 18, g = i % 2 ? 0.85 : 1; tone(x, t, 0.08, { f: line([0, 105], [0.07, 52]), env: hump(0.012, 0.012, 0.05), g: g * 0.75 }); ring(x, t + 0.012, [[215, 0.35, 0.05], [430, 0.2, 0.035]], g, 0.004); hiss(x, t, 0.07, { f: 780, q: 0.5, env: hump(0.014, 0.008, 0.045), g: g * 1.5, rng: r }); } });
    const b = loopify(bed(1.6, r, [{ f: 900, q: 0.6, g: 0.12 }]), 0.25);
    for (let i = 0; i < o.length && i < b.length; i++) o[i] += b[i];
    return o;
  } },
  // 火车：低频轰鸣 + 轮轨"哐当—哐当"
  train: { lv: -21, room: 1, gen: (r) => {
    const o = loopify(bed(1.8, r, [{ f: 95, q: 0.6, g: 1.2, rough: 0.4, grain: 0.02 }, { f: 430, q: 0.6, g: 0.45, rough: 0.5, grain: 0.01 }]), 0.25);
    const n = wrap(1.8, 0.35, (x) => { for (const t of [0, 0.13, 0.9, 1.03]) { ring(x, t + 0.002, [[92, 0.9, 0.13], [236, 0.6, 0.1], [515, 0.35, 0.09], [1220, 0.16, 0.07], [2080, 0.07, 0.05]], t === 0 || t === 0.9 ? 1 : 0.75, 0.001); hiss(x, t, 0.05, { f: 1200, env: perc(0.001, 0.045), g: 0.4, rng: r }); } });
    for (let i = 0; i < o.length && i < n.length; i++) o[i] += n[i] * 0.9;
    return drive(o, 1.6);
  } },
  // 风声
  wind: { lv: -30, rate: [0.7, 1.5], lp: (l) => 500 + l * 2600, gen: (r) => {
    const o = buf(3.6); hiss(o, 0, 3.6, { f: (t) => 560 + 210 * Math.sin((TAU * t) / 3.2) + 90 * Math.sin((TAU * t * 3) / 3.2), q: 0.9, g: 0.8, rng: r }); hiss(o, 0, 3.6, { f: 1700, q: 0.5, g: 0.2, rng: r });
    return loopify(o, 0.4);
  } },
  // 玻璃刀：细而轻的吱吱转圈
  cutting: { lv: -31, gen: (r) => { const o = bed(1.2, r, [{ f: 2650, q: 5, g: 0.8, rough: 0.5 }, { f: 1320, q: 6, g: 0.5, rough: 0.5 }, { f: 700, q: 0.8, g: 0.18, rough: 0.7 }]); return am(loopify(o, 0.25), 5, 0.6, 1.5); } },
};
/** 后来各块自己的循环声：块名 → 名字，同 sfx.js 的 BLOCKS */
export const LOOP_BLOCKS = {};
for (const [id, f] of Object.entries({ chase: chaseLoops, street: streetLoops, kit: kitLoops, story: storyLoops, relic: relicLoops, special: specialLoops })) { const o = f({ bed, am, wrap, cfilt }); LOOP_BLOCKS[id] = Object.keys(o); for (const n in o) { if (LOOPS[n]) throw new Error('循环声 ' + n + ' 登记了两次'); LOOPS[n] = o[n]; } }
export const LOOP_NAMES = Object.keys(LOOPS);

const cache = new Map();
/** 合成某个循环的全部层 → [{at, data}] */
export function renderLoop(name) {
  const L = LOOPS[name], mk = (gen, i) => level(circ(gen(makeRng(name.charCodeAt(0) * 131 + name.length * 17 + i)), dc), L.lv, 0.9, 0.3);
  return L.layers ? L.layers.map((y, i) => ({ at: y.at, data: mk(y.gen, i) })) : [{ at: 0, data: mk(L.gen, 0) }];
}
export function loopBuffers(name) {
  let c = cache.get(name);
  if (!c) c = putLoop(name, renderLoop(name));
  return c;
}
/** 收下合成好的循环（来自后台线程或当场合成） */
export function putLoop(name, layers) { const c = layers.map((l) => ({ at: l.at, buffer: toBuffer(l.data) })); cache.set(name, c); return c; }
export const dropLoop = (name) => cache.delete(name);
export const loopReady = (name) => cache.has(name);

/** 一个正在响的循环 */
export class LoopVoice {
  constructor(ctx, name, dest, send) {
    const L = (this.L = LOOPS[name]), t = ctx.currentTime;
    this.ctx = ctx; this.lv = 0; this.k = 1; this.zeroAt = -1;
    this.g = ctx.createGain(); this.g.gain.value = 0;
    let head = this.g; this.nodes = [this.g];
    if (L.lp) { this.f = ctx.createBiquadFilter(); this.f.type = 'lowpass'; this.f.Q.value = 0.5; this.f.frequency.value = L.lp(0.5, 1); this.f.connect(this.g); head = this.f; this.nodes.push(this.f); }
    this.g.connect(dest);
    if (send && L.room) { const s = ctx.createGain(); s.gain.value = L.room * 0.25; this.g.connect(s).connect(send); this.nodes.push(s); }
    this.src = loopBuffers(name).map((l) => {
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = l.buffer; s.loop = true; s.connect(g).connect(head); s.start(t + 0.005, (l.buffer.duration * 0.37) % l.buffer.duration);
      this.nodes.push(g);
      return { s, g, at: l.at };
    });
    VOICES.nodes += this.nodes.length + this.src.length; this._mix(1, t, 0.001);
  }
  _mix(k, t, tc) {
    const a = this.src;
    if (a.length === 2) { const m = Math.min(1, Math.max(0, (k - a[0].at) / (a[1].at - a[0].at))); a[0].g.gain.setTargetAtTime(Math.cos((m * Math.PI) / 2), t, tc); a[1].g.gain.setTargetAtTime(Math.sin((m * Math.PI) / 2), t, tc); }
    // 双层引擎：每层以自身基准转速为 1，听感随转速连续上扬
    for (const x of a) x.s.playbackRate.setTargetAtTime(a.length === 2 ? k / x.at : k, t, tc);
  }
  /** 目标音量与转速；变化很小时直接返回 */
  set(level, rate, t) {
    const L = this.L, tc = L.fade || 0.07;
    if (L.rate) { const k = Math.min(L.rate[1], Math.max(L.rate[0], rate)); if (Math.abs(k - this.k) > 0.008) { this.k = k; this._mix(k, t, 0.05); } }
    if (Math.abs(level - this.lv) > 0.008 || (level === 0 && this.lv !== 0)) {
      this.lv = level; this.g.gain.setTargetAtTime(level, t, tc);
      if (this.f) this.f.frequency.setTargetAtTime(L.lp(level, this.k), t, 0.08);
      this.zeroAt = level === 0 ? t : -1;
    }
  }
  stop(t) { this.g.gain.cancelScheduledValues(t); this.g.gain.setTargetAtTime(0, t, 0.05); for (const x of this.src) x.s.stop(t + 0.35); untilEnd(this.src[0].s, t + 0.35, () => this.dispose()); }
  dispose() { this.src[0].s.onended = null; VOICES.nodes -= this.nodes.length + this.src.length; for (const x of this.src) x.s.disconnect(); for (const n of this.nodes) n.disconnect(); }
}
