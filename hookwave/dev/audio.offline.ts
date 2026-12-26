// 极小的离线 WebAudio 替身：让 src/audio 的整套信号图在 Node 里原样跑起来，供单元测试与快速调音。
// 只实现用到的节点；压缩器按规范近似，最终数值以 tools/audiocheck.mjs 在 Chromium 里量的为准。
const Q = 128;
type Ev = { k: 'set' | 'tgt' | 'curve'; t: number; v: number; tc: number; c?: Float32Array; d: number };
class Param {
  ev: Ev[] = []; i = 0; mods: Node_[] = []; private _v: number; private a: Ev | null = null; buf = new Float32Array(Q); flat = true;
  constructor(private c: Offline, v: number) { this._v = v; }
  get value() { return this._v; } set value(v: number) { this._v = v; this.a = null; this.ev.length = this.i; }
  private add(e: Ev) { let j = this.ev.length; while (j > this.i && this.ev[j - 1]!.t > e.t) j--; this.ev.splice(j, 0, e); return this; }
  setValueAtTime(v: number, t: number) { return this.add({ k: 'set', t, v, tc: 0, d: 0 }); }
  setTargetAtTime(v: number, t: number, tc: number) { if (!Number.isFinite(v + t + tc)) throw new TypeError('非有限参数'); return this.add({ k: 'tgt', t: Math.max(t, this.c.currentTime), v, tc, d: 0 }); }
  cancelScheduledValues(t: number) { let j = this.i; while (j < this.ev.length && this.ev[j]!.t < t) j++; this.ev.length = j; return this; }
  setValueCurveAtTime(c: Float32Array, t: number, d: number) { return this.add({ k: 'curve', t, v: 0, tc: 0, c, d }); }
  run(): Float32Array {
    const b = this.buf, sr = this.c.sampleRate, t0 = this.c.currentTime, end = t0 + Q / sr; if (!this.a && !this.mods.length && !(this.ev[this.i] && this.ev[this.i]!.t < end)) { if (!this.flat || b[0] !== this._v) b.fill(this._v); this.flat = true; return b; } this.flat = false; let v = this._v, a = this.a, k = a?.k === 'tgt' ? 1 - Math.exp(-1 / (sr * a.tc)) : 0;
    for (let n = 0; n < Q; n++) { const t = t0 + n / sr; while (this.i < this.ev.length && this.ev[this.i]!.t <= t + 1e-9) { const e = this.ev[this.i++]!; if (e.k === 'set') { v = e.v; a = null; } else { a = e; if (e.k === 'tgt') k = e.tc > 0 ? 1 - Math.exp(-1 / (sr * e.tc)) : 1; } } if (a) { if (a.k === 'tgt') { v += (a.v - v) * k; } else { const L = a.c!.length - 1, x = Math.min(L, (t - a.t) / a.d * L), j = Math.min(L - 1, Math.floor(x)); v = a.c![j]! + (a.c![j + 1]! - a.c![j]!) * (x - j); if (x >= L) a = null; } } b[n] = v; }
    if (a?.k === 'tgt' && Math.abs(a.v - v) < 1e-6) { v = a.v; a = null; } this._v = v; this.a = a; for (const m of this.mods) { const [L] = m.pull(); for (let n = 0; n < Q; n++) b[n] = b[n]! + L![n]!; } return b;
  }
}
const Z = new Float32Array(Q);
abstract class Node_ {
  ins: Node_[] = []; outs: (Node_ | Param)[] = []; q = -1; L = new Float32Array(Q); R = new Float32Array(Q); quiet = true;
  constructor(readonly ctx: Offline) {}
  connect(d: Node_ | Param) { if (d instanceof Param) d.mods.push(this); else d.ins.push(this); this.outs.push(d); return d; }
  disconnect() { for (const d of this.outs) { const a = d instanceof Param ? d.mods : d.ins; let i: number; while ((i = a.indexOf(this)) >= 0) a.splice(i, 1); } this.outs = []; }
  pull(): [Float32Array, Float32Array] { if (this.q === this.ctx.quantum) return [this.L, this.R]; this.q = this.ctx.quantum; this.proc(); return [this.L, this.R]; }
  protected sum(): boolean { this.L.fill(0); this.R.fill(0); let any = false; for (const n of this.ins) { const [l, r] = n.pull(); if (n.quiet) continue; any = true; for (let i = 0; i < Q; i++) { this.L[i] = this.L[i]! + l[i]!; this.R[i] = this.R[i]! + r[i]!; } } return any; }
  abstract proc(): void;
}
class Gain extends Node_ { gain = new Param(this.ctx, 1); proc() { const any = this.sum(), g = this.gain.run(); this.quiet = !any; if (any) for (let i = 0; i < Q; i++) { this.L[i] = this.L[i]! * g[i]!; this.R[i] = this.R[i]! * g[i]!; } } }
class Pan extends Node_ { pan = new Param(this.ctx, 0); proc() { const any = this.sum(), p = this.pan.run(); this.quiet = !any; if (any) for (let i = 0; i < Q; i++) { const x = Math.max(-1, Math.min(1, p[i]!)), l = this.L[i]!, r = this.R[i]!; if (x <= 0) { const a = (x + 1) * Math.PI / 2; this.L[i] = l + r * Math.cos(a); this.R[i] = r * Math.sin(a); } else { const a = x * Math.PI / 2; this.L[i] = l * Math.cos(a); this.R[i] = r + l * Math.sin(a); } } } }
class Biq extends Node_ {
  type = 'lowpass'; frequency = new Param(this.ctx, 350); Q = new Param(this.ctx, 1); gain = new Param(this.ctx, 0); private z = new Float64Array(8); private tail = 0;
  proc() { const any = this.sum(), f = Math.min(this.ctx.sampleRate / 2 - 10, this.frequency.run()[0]!), q = this.Q.run()[0]!; if (any) this.tail = 0; else if ((this.tail += Q) > 8000) { this.quiet = true; return; } this.quiet = false; const w = 2 * Math.PI * f / this.ctx.sampleRate, c = Math.cos(w), s = Math.sin(w); let b0, b1, b2, a0, a1, a2;
    if (this.type === 'highshelf') { const A = Math.pow(10, this.gain.value / 40), al = s / 2 * Math.SQRT2, k = 2 * Math.sqrt(A) * al; b0 = A * (A + 1 + (A - 1) * c + k); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - k); a0 = A + 1 - (A - 1) * c + k; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - k; } else if (this.type === 'lowshelf') { const A = Math.pow(10, this.gain.value / 40), al = s / 2 * Math.SQRT2, k = 2 * Math.sqrt(A) * al; b0 = A * (A + 1 - (A - 1) * c + k); b1 = 2 * A * (A - 1 - (A + 1) * c); b2 = A * (A + 1 - (A - 1) * c - k); a0 = A + 1 + (A - 1) * c + k; a1 = -2 * (A - 1 + (A + 1) * c); a2 = A + 1 + (A - 1) * c - k; } else { const al = s / (2 * Math.pow(10, q / 20)); a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; if (this.type === 'lowpass') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (this.type === 'highpass') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else throw new Error('未实现的滤波类型 ' + this.type); }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; const z = this.z; for (const [x, o] of [[this.L, 0], [this.R, 4]] as const) for (let i = 0; i < Q; i++) { const v = x[i]!, y = b0 * v + b1 * z[o]! + b2 * z[o + 1]! - a1 * z[o + 2]! - a2 * z[o + 3]!; z[o + 1] = z[o]!; z[o] = v; z[o + 3] = z[o + 2]!; z[o + 2] = y; x[i] = y; } }
}
class Src extends Node_ {
  buffer: Buf | null = null; playbackRate = new Param(this.ctx, 1); loop = false; loopStart = 0; loopEnd = 0; onended: (() => void) | null = null; t0 = Infinity; t1 = Infinity; pos = 0; done = false;
  start(t = 0, off = 0) { this.t0 = Math.max(t, this.ctx.currentTime); this.pos = off * this.buffer!.sampleRate; } stop(t = 0) { this.t1 = Math.min(this.t1, Math.max(t, this.ctx.currentTime)); }
  proc() {
    this.quiet = true; const c = this.ctx, sr = c.sampleRate, t = c.currentTime; if (this.done || this.t0 >= t + Q / sr) return; if (this.t1 <= t) { this.end(); return; } const b = this.buffer!, k = b.sampleRate / sr, r = this.playbackRate.run(), a = b.d[0]!, e = b.d[1] ?? a, n = b.length, ls = this.loopStart * b.sampleRate, le = this.loopEnd * b.sampleRate; let p = this.pos; this.quiet = false;
    for (let i = 0; i < Q; i++) { const u = t + i / sr; if (u < this.t0 - 1e-9 || u >= this.t1) { this.L[i] = this.R[i] = 0; continue; } if (this.loop) while (p >= le) p -= le - ls; const j = Math.floor(p); if (j >= n) { this.L[i] = this.R[i] = 0; if (!this.loop) this.t1 = Math.min(this.t1, u); continue; } const j1 = this.loop && j + 1 >= le ? Math.floor(ls) : Math.min(n - 1, j + 1), f = p - j; this.L[i] = a[j]! + (a[j1]! - a[j]!) * f; this.R[i] = e[j]! + (e[j1]! - e[j]!) * f; p += r[i]! * k; } this.pos = p;
  }
  private end() { if (this.done) return; this.done = true; const f = this.onended; if (f) this.ctx.later.push(f); }
}
class Osc extends Node_ { frequency = new Param(this.ctx, 440); private on = false; private p = 0; start() { this.on = true; } stop() { this.on = false; } proc() { this.quiet = !this.on; if (!this.on) return; const f = this.frequency.run(); for (let i = 0; i < Q; i++) { this.L[i] = this.R[i] = Math.sin(this.p); this.p += 2 * Math.PI * f[i]! / this.ctx.sampleRate; } } }
class Shaper extends Node_ { curve: Float32Array | null = null; proc() { this.quiet = !this.sum(); const c = this.curve!, n = c.length - 1; for (const x of [this.L, this.R]) for (let i = 0; i < Q; i++) { const v = Math.max(0, Math.min(n, (x[i]! + 1) / 2 * n)), j = Math.min(n - 1, Math.floor(v)); x[i] = c[j]! + (c[j + 1]! - c[j]!) * (v - j); } } }
/** 静态曲线 + 起落平滑 + 6 毫秒前瞻 + 规范的补偿增益 */
class Comp extends Node_ {
  threshold = new Param(this.ctx, -24); ratio = new Param(this.ctx, 12); knee = new Param(this.ctx, 30); attack = new Param(this.ctx, 0.003); release = new Param(this.ctx, 0.25); reduction = 0; private env = 0; private dl = new Float32Array(1024); private dr = new Float32Array(1024); private w = 0;
  private out(x: number) { const T = this.threshold.value, K = this.knee.value, R = this.ratio.value; if (x <= T) return x; if (K > 0 && x < T + K) { const u = x - T; return x + (1 / R - 1) * u * u / (2 * K); } return T + K / 2 + (1 / R) * (x - T - K / 2); }
  proc() { this.sum(); this.quiet = false; const mk = Math.pow(10, -this.out(0) * 0.6 / 20), D = Math.round(0.006 * this.ctx.sampleRate), sr = this.ctx.sampleRate, ka = 1 - Math.exp(-1 / (sr * this.attack.value)), kr = 1 - Math.exp(-1 / (sr * this.release.value)); for (let i = 0; i < Q; i++) { const l = this.L[i]!, r = this.R[i]!, a = Math.max(Math.abs(l), Math.abs(r)), x = 20 * Math.log10(a + 1e-9), g = this.out(x) - x; this.env += (g - this.env) * (g < this.env ? ka : kr); const m = Math.pow(10, this.env / 20) * mk; this.dl[this.w] = l; this.dr[this.w] = r; const j = (this.w - D + 1024) & 1023; this.L[i] = this.dl[j]! * m; this.R[i] = this.dr[j]! * m; this.w = (this.w + 1) & 1023; } this.reduction = this.env; }
}
/** 延迟：先吐旧的，输入等整张图算完再收，回授环才不会死循环 */
class Delay extends Node_ {
  delayTime = new Param(this.ctx, 0); private B = 1 << 17; private a = new Float32Array(this.B); private b = new Float32Array(this.B); private w = 0; private il = new Float32Array(Q); private ir = new Float32Array(Q);
  proc() { const d = Math.max(Q, Math.round(this.delayTime.run()[0]! * this.ctx.sampleRate)), M = this.B - 1; this.quiet = false; for (let i = 0; i < Q; i++) { const j = (this.w + i - d) & M; this.L[i] = this.a[j]!; this.R[i] = this.b[j]!; } this.ctx.post.push(() => { this.il.fill(0); this.ir.fill(0); for (const n of this.ins) { const [l, r] = n.pull(); if (n.quiet) continue; for (let i = 0; i < Q; i++) { this.il[i] = this.il[i]! + l[i]!; this.ir[i] = this.ir[i]! + r[i]!; } } for (let i = 0; i < Q; i++) { const j = (this.w + i) & M; this.a[j] = this.il[i]!; this.b[j] = this.ir[i]!; } this.w = (this.w + Q) & M; }); }
}
function fft(re: Float64Array, im: Float64Array, inv = false) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]!; re[i] = re[j]!; re[j] = t; t = im[i]!; im[i] = im[j]!; im[j] = t; } } for (let l = 2; l <= n; l <<= 1) { const a = (inv ? 2 : -2) * Math.PI / l, h = l / 2, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += l) { let c = 1, s = 0; for (let k = 0; k < h; k++) { const p = i + k, q = p + h, x = re[q]! * c - im[q]! * s, y = re[q]! * s + im[q]! * c; re[q] = re[p]! - x; im[q] = im[p]! - y; re[p] = re[p]! + x; im[p] = im[p]! + y; const t = c * wr - s * wi; s = c * wi + s * wr; c = t; } } } if (inv) for (let i = 0; i < n; i++) { re[i] = re[i]! / n; im[i] = im[i]! / n; } }
/** 分块卷积；比真的多 46 毫秒延迟，测试无碍 */
class Conv extends Node_ {
  normalize = true; private B = 2048; private H: [Float64Array, Float64Array][][] = []; private X: [Float64Array, Float64Array][][] = [[], []]; private inp = [new Float64Array(4096), new Float64Array(4096)]; private o = [new Float32Array(2048), new Float32Array(2048)]; private n = 0;
  set buffer(b: Buf | null) { this.H = []; if (!b) return; for (let c = 0; c < 2; c++) { const s = b.d[c] ?? b.d[0]!, P: [Float64Array, Float64Array][] = []; for (let i = 0; i < s.length; i += this.B) { const re = new Float64Array(4096), im = new Float64Array(4096); for (let j = 0; j < this.B && i + j < s.length; j++) re[j] = s[i + j]!; fft(re, im); P.push([re, im]); } this.H.push(P); } this.X = [[], []]; }
  proc() {
    this.sum(); this.quiet = !this.H.length; if (this.quiet) return; const B = this.B, src = [this.L, this.R]; for (let c = 0; c < 2; c++) for (let i = 0; i < Q; i++) { const x = src[c]![i]!; src[c]![i] = this.o[c]![this.n + i]!; this.inp[c]![B + this.n + i] = x; } this.n += Q; if (this.n < B) return; this.n = 0;
    for (let c = 0; c < 2; c++) { const re = this.inp[c]!.slice(), im = new Float64Array(4096); fft(re, im); this.X[c]!.unshift([re, im]); if (this.X[c]!.length > this.H[c]!.length) this.X[c]!.pop(); const yr = new Float64Array(4096), yi = new Float64Array(4096); this.X[c]!.forEach(([a, b], k) => { const [h, g] = this.H[c]![k]!; for (let i = 0; i < 4096; i++) { yr[i] = yr[i]! + a[i]! * h[i]! - b[i]! * g[i]!; yi[i] = yi[i]! + a[i]! * g[i]! + b[i]! * h[i]!; } }); fft(yr, yi, true); for (let i = 0; i < B; i++) this.o[c]![i] = yr[B + i]!; this.inp[c]!.copyWithin(0, B); }
  }
}
export class Buf { d: Float32Array[]; length: number; sampleRate: number; numberOfChannels: number; constructor(o: { numberOfChannels: number; length: number; sampleRate: number }) { this.length = o.length; this.sampleRate = o.sampleRate; this.numberOfChannels = o.numberOfChannels; this.d = Array.from({ length: o.numberOfChannels }, () => new Float32Array(o.length)); } get duration() { return this.length / this.sampleRate; } getChannelData(i: number) { return this.d[i]!; } copyToChannel(x: Float32Array, i: number) { this.d[i]!.set(x); } }
class Dest extends Node_ { proc() { this.sum(); this.quiet = false; } }
export class Offline {
  quantum = 0; later: (() => void)[] = []; post: (() => void)[] = []; destination: Dest; nodes = 0; state = 'running';
  constructor(readonly sampleRate = 44100) { this.destination = new Dest(this); }
  get currentTime() { return this.quantum * Q / this.sampleRate; }
  createGain() { this.nodes++; return new Gain(this); } createStereoPanner() { this.nodes++; return new Pan(this); } createBiquadFilter() { this.nodes++; return new Biq(this); } createBufferSource() { this.nodes++; return new Src(this); } createOscillator() { return new Osc(this); } createDelay() { return new Delay(this); } createWaveShaper() { return new Shaper(this); } createDynamicsCompressor() { return new Comp(this); } createConvolver() { return new Conv(this); } createBuffer(n: number, l: number, sr: number) { return new Buf({ numberOfChannels: n, length: l, sampleRate: sr }); }
  /** 渲染 sec 秒；每 dt 秒回调一次 */
  render(sec: number, dt = 0, step?: (t: number) => void): { L: Float32Array; R: Float32Array; sr: number } { const N = Math.ceil(sec * this.sampleRate / Q), L = new Float32Array(N * Q), R = new Float32Array(N * Q); let next = 0; for (let k = 0; k < N; k++) { const t = this.currentTime; if (step && t >= next) { step(t); next += dt; } const [l, r] = this.destination.pull(); L.set(l, k * Q); R.set(r, k * Q); const ps = this.post; this.post = []; for (const f of ps) f(); this.quantum++; if (this.later.length) { const f = this.later; this.later = []; for (const g of f) g(); } } return { L, R, sr: this.sampleRate }; }
}
void Z;
