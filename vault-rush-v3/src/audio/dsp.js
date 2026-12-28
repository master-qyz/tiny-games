// 采样级合成工具箱：纯 JS 计算 Float32Array，不依赖 AudioContext（node 里也能跑）。
// 所有乐器与音效都先在这里"录"成短采样，播放时只需一个 BufferSource，手机上也很轻。
export const SR = 44100;
const TAU = Math.PI * 2;
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
export const buf = (sec) => new Float32Array(Math.ceil(sec * SR));
export const db = (d) => 10 ** (d / 20);

// ---------- 包络（都是 t => 振幅） ----------
/** 快起指数落：a 起音秒，d 为衰减 60dB 所需秒 */
export const perc = (a, d) => (t) => (t < a ? t / a : Math.exp((-6.908 * (t - a)) / d));
/** 起-持-落，总长 = a + h + r，两端平滑 */
export const hump = (a, h, r) => (t) => {
  if (t < a) { const x = t / a; return x * x * (3 - 2 * x); }
  if (t < a + h) return 1;
  const x = 1 - (t - a - h) / r;
  return x <= 0 ? 0 : x * x * (3 - 2 * x);
};
/** 线性插值折线：pts = [[t,v],...] */
export const line = (...pts) => (t) => {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (t < pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]); }
  }
  return pts[pts.length - 1][1];
};
/** 指数滑音 f0→f1，时间常数 k 秒 */
export const slide = (f0, f1, k) => (t) => f1 + (f0 - f1) * Math.exp(-t / k);

// ---------- 滤波 ----------
/** 状态变量滤波器（TPT 结构，扫频稳定） */
export class SVF {
  constructor(f = 1000, q = 0.7) { this.a = 0; this.b = 0; this.set(f, q); }
  set(f, q) {
    const g = Math.tan((Math.PI * Math.min(f, SR * 0.46)) / SR);
    this.k = 1 / q; this.g = g;
    this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
  }
  _run(x) {
    const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.v1 = v1; this.v2 = v2;
  }
  lp(x) { this._run(x); return this.v2; }
  bp(x) { this._run(x); return this.v1 * this.k; } // 峰值增益 = 1
  hp(x) { this._run(x); return x - this.k * this.v1 - this.v2; }
}

/** 对整段做滤波（原地） */
export function filt(out, type, f, q = 0.7) {
  const s = new SVF(typeof f === 'function' ? f(0) : f, q), dyn = typeof f === 'function';
  for (let i = 0; i < out.length; i++) {
    if (dyn && (i & 31) === 0) s.set(f(i / SR), q);
    out[i] = s[type](out[i]);
  }
  return out;
}
/** 峰值均衡：在 f 处提升 gain 倍（>1 提升，<1 衰减） */
export function peak(out, f, q, gain) {
  const s = new SVF(f, q);
  for (let i = 0; i < out.length; i++) { const x = out[i]; out[i] = x + (gain - 1) * s.bp(x); }
  return out;
}

// ---------- 发声层（把声音叠加进 out） ----------
/** 模态合成：一组阻尼正弦，用于金属/木头/玻璃/颤音琴。parts: [[频率, 振幅, t60秒], ...] */
export function ring(out, t0, parts, g = 1, atk = 0.0003) {
  const i0 = Math.round(t0 * SR), ak = 1 - Math.exp(-1 / (atk * SR));
  for (const [f, a, d] of parts) {
    if (f > 16500 || f < 15) continue;
    const r = Math.exp(-6.908 / (d * SR)), w = (TAU * f) / SR, c = 2 * r * Math.cos(w), r2 = r * r;
    let y1 = 0, y2 = (-Math.sin(w) * a * g) / r, e = 0;
    const n = Math.min(out.length - i0, Math.ceil(d * 1.15 * SR));
    for (let i = 0; i < n; i++) {
      out[i0 + i] += y1 * e;
      e += (1 - e) * ak;
      const y = c * y1 - r2 * y2; y2 = y1; y1 = y;
    }
  }
  return out;
}

/** 噪声层。f 可为数或 t=>Hz；env(t)；rough>0 时叠加颗粒感（纸张、砂石） */
export function hiss(out, t0, dur, { f = 1000, q = 0.7, type = 'bp', env = null, g = 1, rng, rough = 0, grain = 0.002 }) {
  const i0 = Math.round(t0 * SR), n = Math.min(out.length - i0, Math.ceil(dur * SR));
  const dyn = typeof f === 'function', s = new SVF(dyn ? f(0) : f, q), ed = Math.min(0.004, dur * 0.2) * SR;
  let gr = 1, gt = 1, left = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if (dyn && (i & 15) === 0) s.set(f(t), q);
    if (rough && --left <= 0) { left = grain * SR * (0.4 + rng() * 1.6); gt = 1 - rough + rough * rng() ** 2 * 2.4; }
    gr += (gt - gr) * 0.02;
    const tail = i > n - ed ? (n - i) / ed : 1;
    out[i0 + i] += s[type](rng() * 2 - 1) * (env ? env(t) : 1) * g * gr * tail;
  }
  return out;
}

const blep = (p, dt) => {
  if (p < dt) { p /= dt; return p + p - p * p - 1; }
  if (p > 1 - dt) { p = (p - 1) / dt; return p * p + p + p + 1; }
  return 0;
};
/** 振荡器层：wave = sin|tri|saw|sqr，f 可为数或 t=>Hz */
export function tone(out, t0, dur, { f = 440, wave = 'sin', env = null, g = 1, duty = 0.5, phase = 0 }) {
  const i0 = Math.round(t0 * SR), n = Math.min(out.length - i0, Math.ceil(dur * SR)), dyn = typeof f === 'function';
  const ed = Math.min(0.004, dur * 0.2) * SR;
  let p = phase, dt = (dyn ? f(0) : f) / SR;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if (dyn && (i & 7) === 0) dt = f(t) / SR;
    let v;
    if (wave === 'sin') v = Math.sin(TAU * p);
    else if (wave === 'saw') v = 2 * p - 1 - blep(p, dt);
    else if (wave === 'tri') v = 1 - 4 * Math.abs(p - 0.5);
    else v = (p < duty ? 1 : -1) + blep(p, dt) - blep((p + 1 - duty) % 1, dt);
    const tail = i > n - ed ? (n - i) / ed : 1;
    out[i0 + i] += v * (env ? env(t) : 1) * g * tail;
    p += dt; if (p >= 1) p -= 1;
  }
  return out;
}

/** 拨弦（Karplus-Strong）：damp 越大越闷，pos 拨弦位置，nz 噪声激励占比 */
export function pluck(f, dur, { t60 = 2, damp = 0.3, pos = 0.13, bright = 0.6, nz = 0.4, rng }) {
  const n = Math.ceil(dur * SR), out = new Float32Array(n), w = (TAU * f) / SR, period = SR / f;
  const pd = Math.atan2(damp * Math.sin(w), 1 - damp * Math.cos(w)) / w; // 环路低通的相位延迟
  const mag = (1 - damp) / Math.sqrt(1 - 2 * damp * Math.cos(w) + damp * damp);
  const g = Math.min(0.99995, 10 ** ((-3 * period) / (SR * t60)) / mag);
  const dl = period - pd, N = Math.max(2, Math.floor(dl - 0.35)), d = dl - N, eta = (1 - d) / (1 + d);
  // 激励：窄脉冲 + 噪声，再按拨弦位置做梳状
  const e = new Float32Array(N), pw = Math.max(2, N * (0.04 + 0.22 * (1 - bright)));
  let lpv = 0; const k = 0.08 + 0.92 * bright * bright;
  for (let i = 0; i < N; i++) {
    lpv += (rng() * 2 - 1 - lpv) * k;
    e[i] = lpv * nz + (i < pw ? 0.5 - 0.5 * Math.cos((TAU * i) / pw) : 0) * (1 - nz) * 1.6;
  }
  let mean = 0; for (let i = 0; i < N; i++) mean += e[i]; mean /= N;
  const b = new Float32Array(N), off = Math.max(1, Math.round(pos * N));
  for (let i = 0; i < N; i++) b[i] = e[i] - mean - (e[(i - off + N) % N] - mean);
  let j = 0, lp = 0, ax = 0, ay = 0;
  for (let i = 0; i < n; i++) {
    const x = b[j]; out[i] = x;
    lp += (x - lp) * (1 - damp);
    const y = eta * lp + ax - eta * ay; ax = lp; ay = y;
    b[j] = y * g;
    if (++j === N) j = 0;
  }
  return out;
}

/** 人声共振峰合成。segs: [[时长, 音高, F1, F2, F3, 浊音量, 气声量, 气声中心频率], ...]，段间平滑过渡 */
export function voice(segs, rng) {
  let total = 0; for (const s of segs) total += s[0];
  const out = buf(total + 0.06), F = [new SVF(), new SVF(), new SVF(), new SVF(3400, 9)], nf = new SVF();
  const cur = segs[0].slice(1); let p = 0, si = 0, end = segs[0][0], jit = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    while (si < segs.length - 1 && t > end) end += segs[++si][0];
    const tgt = segs[si], done = t > total;
    if ((i & 15) === 0) {
      for (let c = 0; c < 7; c++) cur[c] += ((done && (c === 4 || c === 5) ? 0 : tgt[c + 1]) - cur[c]) * (c === 4 || c === 5 ? 0.05 : c === 0 ? 0.012 : 0.022);
      F[0].set(cur[1], 6); F[1].set(cur[2], 10); F[2].set(cur[3], 11); nf.set(Math.max(300, cur[6]), 1.3);
      jit += (rng() * 2 - 1 - jit) * 0.1;
    }
    const dt = (cur[0] * (1 + jit * 0.03)) / SR;
    p += dt; if (p >= 1) p -= 1;
    const src = (2 * p - 1 - blep(p, dt)) * cur[4], n = (rng() * 2 - 1);
    const asp = n * cur[5];
    out[i] = F[0].bp(src + asp * 0.25) * 1.1 + F[1].bp(src + asp * 0.5) * 0.85 + F[2].bp(src + asp * 0.4) * 0.5 + F[3].bp(src) * 0.22 + nf.bp(asp) * 0.8;
  }
  return out;
}

// ---------- 后期 ----------
export function gain(out, g) { for (let i = 0; i < out.length; i++) out[i] *= g; return out; }
/** 软削波增加密度，amount 约 1~4 */
export function drive(out, amount = 2, asym = 0) {
  const n = 1 / Math.tanh(amount);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * amount + asym) * n;
  return asym ? dc(out) : out;
}
export function dc(out, f = 22) {
  const k = 1 - (TAU * f) / SR; let x1 = 0, y1 = 0;
  for (let i = 0; i < out.length; i++) { const x = out[i]; y1 = x - x1 + k * y1; x1 = x; out[i] = y1; }
  return out;
}
export function fade(out, tin = 0.001, tout = 0.01) {
  const a = Math.min(out.length, Math.round(tin * SR)), b = Math.min(out.length, Math.round(tout * SR));
  for (let i = 0; i < a; i++) out[i] *= i / a;
  for (let i = 0; i < b; i++) out[out.length - 1 - i] *= i / b;
  return out;
}
export function add(out, src, t0 = 0, g = 1, rate = 1) {
  const i0 = Math.round(t0 * SR);
  const n = Math.min(out.length - i0, Math.floor((src.length - 1) / rate));
  if (rate === 1) for (let i = 0; i < n; i++) out[i0 + i] += src[i] * g;
  else for (let i = 0; i < n; i++) { const x = i * rate, k = x | 0; out[i0 + i] += (src[k] + (src[k + 1] - src[k]) * (x - k)) * g; }
  return out;
}
/** 小房间早期反射，给干声一点空间（ms 级延迟，单声道） */
export function room(out, mix = 0.3, size = 1) {
  const src = out.slice(), taps = [[11, 0.8], [17, -0.62], [23, 0.55], [31, 0.42], [41, -0.36], [53, 0.27], [67, 0.2], [83, -0.14]];
  let lp = 0;
  for (let i = 0; i < src.length; i++) { lp += (src[i] - lp) * 0.35; src[i] = lp; }
  for (const [ms, g] of taps) add(out, src, (ms * size) / 1000, g * mix);
  return out;
}
/** 做成无缝循环：把尾部 x 秒交叉淡化到开头，返回缩短后的新数组 */
export function loopify(src, x = 0.15) {
  const n = Math.round(x * SR), len = src.length - n, out = src.slice(0, len);
  for (let i = 0; i < n; i++) { const k = i / n; out[i] = src[i] * Math.sqrt(k) + src[len + i] * Math.sqrt(1 - k); }
  return out;
}

/** 近似 K 计权的最大短时响度（dB，窗口 win 秒），用于自动配平音量 */
export function loudness(x, win = 0.1) {
  const hp = new SVF(85, 0.6), sh = new SVF(1700, 0.7), w = Math.round(win * SR), hop = w >> 2;
  const e = new Float64Array(Math.ceil((x.length + w) / hop) + 1);
  for (let i = 0; i < x.length; i++) { const a = hp.hp(x[i]), b = a + 0.58 * sh.hp(a); e[(i / hop) | 0] += b * b; }
  let max = 0;
  for (let i = 0; i + 3 < e.length; i++) max = Math.max(max, e[i] + e[i + 1] + e[i + 2] + e[i + 3]);
  if (x.length < w) { max = 0; for (const v of e) max += v; }
  return 10 * Math.log10(max / w + 1e-12);
}
export function peakOf(x) { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } return m; }
/** 截掉听不见的尾巴（低于峰值 -74dB），省内存 */
export function trim(x) {
  const th = peakOf(x) * 2e-4; let n = x.length;
  while (n > 64 && Math.abs(x[n - 1]) < th) n--;
  return n > x.length - 400 ? x : fade(x.slice(0, n), 0, 0.004);
}
/** 统一响度到 lv(dB)，同时保证峰值不超过 cap */
export function level(x, lv, cap = 0.89, win = 0.1) {
  const g = db(lv - loudness(x, win));
  const p = peakOf(x) * g;
  return gain(x, p > cap ? (g * cap) / p : g);
}
