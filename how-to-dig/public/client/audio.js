// 全部声音都是 WebAudio 现场合成，没有任何音频文件。
// 结构：BUF 预渲染小样本 → 基础发声件 → INST 乐器 / SFX 音效 / SONGS 乐曲 → createAudioEngine(ctx) → audio 单例
// createAudioEngine 只依赖传入的 context，所以同一套代码可以丢进 OfflineAudioContext 里离线验证。
import { DYNAMITE, SHIFT } from '../shared/constants.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const num = (x, d) => (typeof x === 'number' && x === x && x !== Infinity && x !== -Infinity ? x : d);
const rnd = (a, b) => a + Math.random() * (b - a);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const TAU = Math.PI * 2;

// ───────────────────────── 预渲染样本（惰性生成并缓存） ─────────────────────────

function normalize(a, peak = 0.95) {
  let m = 0;
  for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > m) m = v; }
  if (m > 0) { const k = peak / m; for (let i = 0; i < a.length; i++) a[i] *= k; }
  return a;
}
// 几个衰减正弦叠加：parts=[[倍频, 音量, 衰减秒]...]
function modal(sr, dur, f, parts, click = 0) {
  const n = (dur * sr) | 0, a = new Float32Array(n);
  for (const [mul, g, dec] of parts) {
    const fr = f * mul;
    if (fr > sr * 0.45) continue;
    const w = (TAU * fr) / sr, k = Math.exp(-1 / (dec * sr));
    // 递推正弦，比逐点 Math.sin 快很多
    const c = 2 * Math.cos(w);
    let s1 = -Math.sin(w), s2 = -Math.sin(2 * w), e = g;
    for (let i = 0; i < n; i++) { const s = c * s1 - s2; s2 = s1; s1 = s; a[i] += s * e; e *= k; }
  }
  if (click) for (let i = 0, m = Math.min(n, (0.004 * sr) | 0); i < m; i++) a[i] += (Math.random() * 2 - 1) * click * (1 - i / m);
  const at = (0.0012 * sr) | 0, rel = Math.min(n, (0.02 * sr) | 0);
  for (let i = 0; i < at; i++) a[i] *= i / at;
  for (let i = 0; i < rel; i++) a[n - 1 - i] *= i / rel;
  return normalize(a);
}
// 拨弦（Karplus-Strong）
function pluckBuf(sr, f, dur, sustain, soft, bright) {
  const n = (dur * sr) | 0, a = new Float32Array(n), P = sr / f, D = P - soft, di = Math.floor(D), fr = D - di;
  let lp = 0, prev = 0;
  const burst = Math.ceil(P), pick = Math.max(1, Math.round(P * 0.18)), ex = new Float32Array(burst);
  for (let i = 0; i < burst; i++) { lp += (Math.random() * 2 - 1 - lp) * bright; ex[i] = lp; }
  const loss = Math.pow(0.001, 1 / (sustain * f));
  for (let i = 0; i < n; i++) {
    let x = 0;
    if (i < burst) x = ex[i] - (i >= pick ? ex[i - pick] : 0) * 0.8;
    const p = i - di;
    const s = p > 0 ? a[p] * (1 - fr) + a[p - 1] * fr : 0;
    a[i] = x + loss * (s * (1 - soft) + prev * soft);
    prev = s;
  }
  let dc = 0; // 去直流
  for (let i = 0; i < n; i++) { dc += (a[i] - dc) * 0.002; a[i] -= dc; }
  const rel = (0.05 * sr) | 0;
  for (let i = 0; i < rel; i++) a[n - 1 - i] *= i / rel;
  return normalize(a);
}
// 扫频鼓：f0→f1 指数下滑 + 噪声
function drum(sr, dur, f0, f1, sweep, dec, noiseG, noiseDec, noiseLp = 1, clickG = 0) {
  const n = (dur * sr) | 0, a = new Float32Array(n);
  let ph = 0, lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (TAU * (f1 + (f0 - f1) * Math.exp(-t / sweep))) / sr;
    lp += (Math.random() * 2 - 1 - lp) * noiseLp;
    a[i] = Math.sin(ph) * Math.exp(-t / dec) + lp * noiseG * Math.exp(-t / noiseDec) + (t < 0.003 ? (Math.random() - 0.5) * clickG : 0);
    const tail = (dur - t) / (dur * 0.4);
    if (tail < 1) a[i] *= tail * tail; // 低频尾巴慢慢收，不留“嗒”声
  }
  return normalize(a);
}
// 高通噪声类打击：attack/decay
function hiss(sr, dur, att, dec, hp = 1) {
  const n = (dur * sr) | 0, a = new Float32Array(n);
  let p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = Math.random() * 2 - 1, d1 = w - p1 * hp; p1 = w;
    const d2 = d1 - p2 * hp * 0.6; p2 = d1;
    a[i] = d2 * (t < att ? t / att : Math.exp(-(t - att) / dec));
    if (t > dur - 0.01) a[i] *= (dur - t) / 0.01;
  }
  return normalize(a);
}

const BUF = {
  white(sr) { const a = new Float32Array(sr * 2); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; return a; },
  // 首尾交叉淡化的粉噪，可循环
  pink(sr) {
    const n = sr * 3, x = (sr * 0.2) | 0, r = new Float32Array(n + x);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < r.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      r[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
    const a = r.slice(0, n);
    for (let i = 0; i < x; i++) { const k = i / x; a[i] = r[i] * Math.sqrt(k) + r[n + i] * Math.sqrt(1 - k); }
    return normalize(a);
  },
  // 碎石颗粒：一堆随机的小“咔”
  gravel(sr) {
    const n = (sr * 1.6) | 0, a = new Float32Array(n);
    for (let g = 0; g < 420; g++) {
      const at = (Math.random() * n) | 0, f = 500 * Math.pow(9, Math.random()), dec = rnd(0.0012, 0.006) * sr, amp = Math.pow(Math.random(), 2.2) + 0.08;
      const m = (dec * 5) | 0, w = (TAU * f) / sr;
      for (let i = 0; i < m; i++) a[(at + i) % n] += Math.sin(i * w) * Math.exp(-i / dec) * amp;
    }
    return normalize(a);
  },
  // 柴油机“突突突”循环：8 次点火，轻重不一，尾巴绕回开头所以无缝
  diesel(sr) {
    const fire = 14, n = Math.round((sr * 8) / fire), a = new Float32Array(n), amp = [1, 0.62, 0.86, 0.58, 1.05, 0.66, 0.8, 0.5];
    for (let p = 0; p < 8; p++) {
      const at = Math.round((p + (p % 2 ? 0.05 : 0)) * (n / 8)), m = (0.16 * sr) | 0, det = 1 + (p % 3) * 0.03;
      let lp = 0;
      for (let i = 0; i < m; i++) {
        const t = i / sr, atk = Math.min(1, t / 0.0025);
        lp += (Math.random() * 2 - 1 - lp) * 0.22;
        a[(at + i) % n] += amp[p] * atk * (Math.sin(TAU * 68 * det * t) * Math.exp(-t / 0.05) + 0.6 * Math.sin(TAU * 137 * det * t + 0.4) * Math.exp(-t / 0.032)
          + 0.42 * Math.sin(TAU * 251 * t) * Math.exp(-t / 0.018) + 0.22 * Math.sin(TAU * 612 * det * t) * Math.exp(-t / 0.009) + lp * 0.9 * Math.exp(-t / 0.02));
      }
    }
    return normalize(a);
  },
  // 滚石：布朗噪声 + 颠簸
  rumble(sr) {
    const n = sr * 3, x = (sr * 0.25) | 0, r = new Float32Array(n + x);
    let b = 0, l = 0;
    for (let i = 0; i < r.length; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.12; l += (b - l) * 0.35; r[i] = l; }
    const a = r.slice(0, n);
    for (let i = 0; i < x; i++) { const k = i / x; a[i] = r[i] * Math.sqrt(k) + r[n + i] * Math.sqrt(1 - k); }
    normalize(a, 0.55);
    for (let g = 0; g < 26; g++) { // 一颠一颠
      const at = ((g + rnd(-0.3, 0.3)) / 26) * n, m = (0.16 * sr) | 0, f = rnd(48, 105), amp = rnd(0.25, 0.75);
      for (let i = 0; i < m; i++) { const t = i / sr; a[(Math.floor(at + i) + n) % n] += amp * Math.min(1, t / 0.006) * Math.sin(TAU * f * t) * Math.exp(-t / 0.035); }
    }
    return normalize(a);
  },
  // 立体声混响脉冲
  hall(sr) {
    const n = (sr * 1.7) | 0, ch = [new Float32Array(n), new Float32Array(n)];
    for (const a of ch) {
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, k = 0.75 * Math.exp(-t * 1.6) + 0.06;
        lp += (Math.random() * 2 - 1 - lp) * k;
        a[i] = lp * Math.exp(-t * 3.6) * Math.min(1, t / 0.012);
      }
      for (let e = 0; e < 5; e++) a[(rnd(0.012, 0.08) * sr) | 0] += rnd(0.25, 0.5) * (e % 2 ? -1 : 1);
    }
    return ch;
  },
  kick: (sr) => drum(sr, 0.32, 175, 47, 0.028, 0.1, 0.12, 0.008, 0.5, 0.5),
  thud: (sr) => drum(sr, 0.4, 120, 42, 0.045, 0.12, 0.7, 0.03, 0.12, 0),
  tom: (sr) => drum(sr, 0.4, 190, 98, 0.06, 0.14, 0.1, 0.02, 0.4, 0.3),
  stomp: (sr) => drum(sr, 0.36, 110, 55, 0.03, 0.08, 1.1, 0.045, 0.16, 0.6),
  snare(sr) {
    const a = drum(sr, 0.26, 260, 180, 0.02, 0.05, 0, 1), h = hiss(sr, 0.26, 0.001, 0.062, 0.75);
    for (let i = 0; i < a.length; i++) a[i] = a[i] * 0.55 + h[i] * 0.8;
    return normalize(a);
  },
  brush: (sr) => hiss(sr, 0.22, 0.018, 0.05, 0.6),
  hat: (sr) => hiss(sr, 0.08, 0.0005, 0.016),
  ohat: (sr) => hiss(sr, 0.32, 0.001, 0.085),
  shaker: (sr) => hiss(sr, 0.12, 0.022, 0.018),
  clap(sr) {
    const n = (0.26 * sr) | 0, a = new Float32Array(n), h = hiss(sr, 0.26, 0.0005, 1, 0.55);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let e = 0;
      for (const o of [0, 0.011, 0.021]) if (t >= o) e = Math.max(e, Math.exp(-(t - o) / 0.005));
      if (t >= 0.03) e = Math.max(e, 0.7 * Math.exp(-(t - 0.03) / 0.045));
      a[i] = h[i] * e;
    }
    return normalize(a);
  },
  crash(sr) {
    const a = hiss(sr, 1.6, 0.002, 0.42, 0.9), m = modal(sr, 1.6, 420, [[1, 0.3, 0.5], [2.41, 0.4, 0.4], [3.87, 0.4, 0.45], [6.13, 0.4, 0.4], [9.2, 0.3, 0.3]]);
    for (let i = 0; i < a.length; i++) a[i] = a[i] * 0.8 + m[i] * 0.2;
    return normalize(a);
  },
  block: (sr) => modal(sr, 0.12, 980, [[1, 1, 0.022], [1.53, 0.5, 0.014], [2.7, 0.2, 0.006]], 0.25),
  cowbell: (sr) => modal(sr, 0.3, 562, [[1, 0.8, 0.06], [1.5, 1, 0.075], [2.98, 0.35, 0.03], [4.5, 0.2, 0.02]], 0.2),
  pipe: (sr) => modal(sr, 0.55, 640, [[1, 0.8, 0.1], [2.57, 1, 0.12], [4.1, 0.5, 0.07], [5.41, 0.6, 0.09], [8.9, 0.25, 0.04]], 0.4),
};
// 有音高的样本：每 5 个半音采一个，播放时变速
const ZONED = {
  marimba: (sr, f) => modal(sr, 1.0, f, [[1, 1, 0.12 + 32 / f], [3.93, 0.32, 0.045 + 6 / f], [9.4, 0.1, 0.014]], 0.16),
  glock: (sr, f) => modal(sr, 1.6, f, [[1, 1, 0.38], [2.76, 0.38, 0.16], [5.4, 0.2, 0.07], [8.93, 0.07, 0.03]], 0.1),
  uke: (sr, f) => pluckBuf(sr, f, 1.3, 2.4, 0.26, 0.4),
  banjo: (sr, f) => pluckBuf(sr, f, 0.9, 1.5, 0.06, 0.8),
  pizz: (sr, f) => pluckBuf(sr, f, 0.6, 0.42, 0.5, 0.28),
};

// ───────────────────────── 基础发声件 ─────────────────────────
// v = { k:工具箱, c:context, t:起始时间, r:音高倍率, out:输出节点 }

// fs = [f0, t1,f1, t2,f2 ...]（秒为相对时间）
function sweep(p, t, fs, r, max) {
  p.setValueAtTime(clamp(fs[0] * r, 8, max), t);
  for (let i = 1; i < fs.length; i += 2) p.exponentialRampToValueAtTime(clamp(fs[i + 1] * r, 8, max), t + fs[i]);
}
function envl(p, t, a, d, g, hold) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(g, t + a);
  if (hold) p.setValueAtTime(g, t + Math.max(a, hold));
  p.exponentialRampToValueAtTime(Math.max(1e-5, g * 0.002), t + d);
  p.linearRampToValueAtTime(0, t + d + 0.015);
}
function lfo(c, param, rate, depth, t, d, type = 'sine') {
  const l = c.createOscillator(), g = c.createGain();
  l.type = type; l.frequency.value = rate; g.gain.value = depth;
  l.connect(g); g.connect(param); l.start(t); l.stop(t + d);
}
// 单个振荡器：o={at, a, hold, vib:[Hz,音分], am:[Hz,深度], out, fixed}
function tone(v, type, fs, d, g, o = 0) {
  const c = v.c, t = v.t + (o.at || 0), os = c.createOscillator(), ga = c.createGain(), end = d + 0.03;
  os.type = type;
  sweep(os.frequency, t, fs, o.fixed ? 1 : v.r, v.k.nyq);
  envl(ga.gain, t, o.a || 0.004, d, g, o.hold);
  if (o.vib) lfo(c, os.detune, o.vib[0], o.vib[1], t, end);
  if (o.am) {
    const m = c.createGain(); m.gain.value = 1 - o.am[1] / 2;
    lfo(c, m.gain, o.am[0], o.am[1] / 2, t, end, o.am[2]);
    os.connect(m); m.connect(ga);
  } else os.connect(ga);
  ga.connect(o.out || v.out);
  os.start(t); os.stop(t + end);
}
// 过滤噪声：fs 为滤波频率轨迹；o={at,a,hold,buf,rate,am,out}
function noise(v, ftype, fs, q, d, g, o = 0) {
  const c = v.c, t = v.t + (o.at || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), ga = c.createGain();
  const b = v.k.buf(o.buf || 'white');
  s.buffer = b; s.loop = true; s.playbackRate.value = o.rate || 1;
  f.type = ftype; f.Q.value = q;
  sweep(f.frequency, t, fs, o.track ? v.r : 1, v.k.nyq);
  envl(ga.gain, t, o.a || 0.003, d, g, o.hold);
  s.connect(f); f.connect(ga); ga.connect(o.out || v.out);
  if (o.am) { ga.gain.value = 0; lfo(c, f.detune, o.am[0], o.am[1], t, d + 0.03); }
  s.start(t, Math.random() * (b.duration - 0.1)); s.stop(t + d + 0.03);
}
// 播一个预渲染样本
function hit(v, name, g, o = 0) {
  const c = v.c, t = v.t + (o.at || 0), s = c.createBufferSource(), ga = c.createGain();
  s.buffer = v.k.buf(name);
  s.playbackRate.value = (o.rate || 1) * (o.fixed ? 1 : v.r);
  ga.gain.value = g;
  s.connect(ga); ga.connect(o.out || v.out);
  s.start(t);
}
// 有音高的样本；damp=提前捂住余音
function note(v, name, midi, g, o = 0) {
  v.k.sample(o.out || v.out, name, v.t + (o.at || 0), midi, g, o.fixed ? 1 : v.r, o.damp);
}
const VOWEL = { a: [800, 1200, 2800], o: [450, 820, 2700], u: [330, 700, 2500], e: [480, 1750, 2600], i: [300, 2250, 3000], ae: [700, 1650, 2700] };
// 会说话的嗓子：锯齿波过三个共振峰。vow='a' 或 ['u',0.1,'a',...]，size 越大嗓门越粗
function voice(v, fs, vow, size, d, g, o = 0) {
  const c = v.c, t = v.t + (o.at || 0), end = d + 0.03, os = c.createOscillator(), src = c.createGain(), ga = c.createGain();
  os.type = o.type || 'sawtooth';
  sweep(os.frequency, t, fs, v.r, v.k.nyq);
  if (o.vib) lfo(c, os.detune, o.vib[0], o.vib[1], t, end);
  if (o.am) { src.gain.value = 1 - o.am[1] / 2; lfo(c, src.gain, o.am[0], o.am[1] / 2, t, end, o.am[2]); }
  os.connect(src);
  if (o.breath) { // 气声
    const n = c.createBufferSource(), ng = c.createGain();
    n.buffer = v.k.buf('white'); n.loop = true; ng.gain.value = o.breath;
    n.connect(ng); ng.connect(src); n.start(t); n.stop(t + end);
  }
  const seq = Array.isArray(vow) ? vow : [vow];
  for (let i = 0; i < 3; i++) {
    const f = c.createBiquadFilter(), fg = c.createGain();
    f.type = 'bandpass'; f.Q.value = o.q || [6, 8, 9][i]; fg.gain.value = [3.2, 2, 0.9][i];
    const pts = [VOWEL[seq[0]][i] / size];
    for (let j = 1; j < seq.length; j += 2) pts.push(seq[j], VOWEL[seq[j + 1]][i] / size);
    sweep(f.frequency, t, pts, Math.sqrt(v.r), v.k.nyq);
    src.connect(f); f.connect(fg); fg.connect(ga);
  }
  envl(ga.gain, t, o.a || 0.012, d, g, o.hold || d * 0.55);
  ga.connect(o.out || v.out);
  os.start(t); os.stop(t + end);
}
const drop = (v, at, f, g) => tone(v, 'sine', [f, 0.05, f * rnd(1.7, 2.3)], 0.075, g, { at, a: 0.003 }); // 水滴

// ───────────────────────── 乐器（持续音类） ─────────────────────────
// (k, out, t, midi, 秒, 力度)

function sus(k, t, d, g, a, rel) { // 有平台的包络
  const n = k.ctx.createGain(), p = n.gain;
  p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a);
  p.setValueAtTime(g, t + Math.max(a, d - rel * 0.3)); p.linearRampToValueAtTime(0, t + Math.max(a, d - rel * 0.3) + rel);
  return n;
}
function oscs(k, dst, t, end, type, f, cents) {
  for (let i = 0; i < cents.length; i++) {
    const o = k.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents[i];
    o.connect(dst); o.start(t); o.stop(end);
  }
}
function biq(k, type, f, q, gain) {
  const n = k.ctx.createBiquadFilter(); n.type = type; n.frequency.value = Math.min(f, k.nyq); n.Q.value = q; if (gain) n.gain.value = gain; return n;
}
const INST = {
  // 口哨：正弦 + 迟到的颤音 + 一点气声
  whistle(k, out, t, m, d, g) {
    const c = k.ctx, f = mtof(m), end = t + d + 0.1, o = c.createOscillator(), e = sus(k, t, d, g * 0.5, 0.028, 0.07);
    o.frequency.setValueAtTime(f * 0.945, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.045);
    const vb = c.createOscillator(), vg = c.createGain();
    vb.frequency.value = 5.6; vg.gain.setValueAtTime(0, t + 0.1); vg.gain.linearRampToValueAtTime(20, t + 0.32);
    vb.connect(vg); vg.connect(o.detune); vb.start(t); vb.stop(end);
    const n = c.createBufferSource(), nf = biq(k, 'bandpass', f, 5), ng = c.createGain();
    n.buffer = k.buf('white'); n.loop = true; ng.gain.value = 0.22; n.connect(nf); nf.connect(ng); ng.connect(e); n.start(t, Math.random()); n.stop(end);
    o.connect(e); e.connect(out); o.start(t); o.stop(end);
  },
  // 卡祖笛：鼻音很重
  kazoo(k, out, t, m, d, g) {
    const c = k.ctx, f = mtof(m), end = t + d + 0.08, e = sus(k, t, d, g * 0.34, 0.02, 0.05), hp = biq(k, 'highpass', 380, 0.7), pk = biq(k, 'peaking', 1350, 1.6, 13), lp = biq(k, 'lowpass', 4200, 0.7);
    for (const [type, dt] of [['sawtooth', 0], ['square', 9]]) {
      const o = c.createOscillator(); o.type = type; o.detune.value = dt;
      o.frequency.setValueAtTime(f * 0.93, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      lfo(c, o.detune, 6.3, 22, t, d + 0.1); o.connect(hp); o.start(t); o.stop(end);
    }
    hp.connect(pk); pk.connect(lp); lp.connect(e); e.connect(out);
  },
  brass(k, out, t, m, d, g) {
    const f = mtof(m), end = t + d + 0.12, e = sus(k, t, d, g * 0.3, 0.022, 0.09), lp = biq(k, 'lowpass', 500, 1.1);
    lp.frequency.setValueAtTime(350 + f * 0.6, t); lp.frequency.linearRampToValueAtTime(Math.min(k.nyq, 1100 + f * 3.6), t + 0.05);
    lp.frequency.exponentialRampToValueAtTime(700 + f * 1.8, t + Math.max(0.12, d));
    oscs(k, lp, t, end, 'sawtooth', f, [-7, 6]); lp.connect(e); e.connect(out);
  },
  // 大管味的低音簧片，鬼鬼祟祟专用
  reed(k, out, t, m, d, g) {
    const f = mtof(m), dd = Math.min(d, 0.5), end = t + dd + 0.08, e = sus(k, t, dd, g * 0.42, 0.014, 0.05), lp = biq(k, 'lowpass', Math.min(2600, 700 + f * 2), 0.8), pk = biq(k, 'peaking', 520, 1.5, 7);
    oscs(k, pk, t, end, 'square', f, [0]); oscs(k, pk, t, end, 'sawtooth', f, [5]); pk.connect(lp); lp.connect(e); e.connect(out);
  },
  accordion(k, out, t, m, d, g) {
    const end = t + d + 0.08, e = sus(k, t, d, g * 0.2, 0.025, 0.05), lp = biq(k, 'lowpass', 2400, 0.5);
    oscs(k, lp, t, end, 'sawtooth', mtof(m), [-11, 10]); oscs(k, lp, t, end, 'square', mtof(m), [0]); lp.connect(e); e.connect(out);
  },
  // 水手合唱“嚯——”
  choir(k, out, t, m, d, g) {
    const c = k.ctx, end = t + d + 0.16, e = sus(k, t, d, g * 0.5, 0.05, 0.14), mix = c.createGain(), f = mtof(m);
    oscs(k, mix, t, end, 'sawtooth', f, [-13, 4]); oscs(k, mix, t, end, 'sawtooth', f / 2, [9, -5]);
    for (const [ff, q, a] of [[480, 3.5, 1.5], [880, 5, 1], [2500, 6, 0.28]]) {
      const b = biq(k, 'bandpass', ff, q), bg = c.createGain(); bg.gain.value = a;
      b.frequency.setValueAtTime(ff * 0.75, t); b.frequency.linearRampToValueAtTime(ff, t + 0.09); mix.connect(b); b.connect(bg); bg.connect(e);
    }
    e.connect(out);
  },
  strings(k, out, t, m, d, g) {
    const end = t + d + 0.5, e = sus(k, t, d, g * 0.13, Math.min(0.35, d * 0.4), 0.45), lp = biq(k, 'lowpass', 1500, 0.4);
    oscs(k, lp, t, end, 'sawtooth', mtof(m), [-9, 8]); lp.connect(e); e.connect(out);
  },
  // 大号：蓬擦蓬擦的“蓬”
  tuba(k, out, t, m, d, g) {
    const c = k.ctx, f = mtof(m), end = t + d + 0.08, e = sus(k, t, d, g * 0.62, 0.016, 0.06), lp = biq(k, 'lowpass', 300, 1.4), o = c.createOscillator(), s = c.createOscillator(), sg = c.createGain();
    lp.frequency.setValueAtTime(240 + f, t); lp.frequency.linearRampToValueAtTime(520 + f * 3, t + 0.03); lp.frequency.exponentialRampToValueAtTime(260 + f, t + Math.max(0.1, d));
    o.type = 'sawtooth'; s.type = 'triangle'; sg.gain.value = 0.9;
    for (const x of [o, s]) { x.frequency.setValueAtTime(f * 0.9, t); x.frequency.exponentialRampToValueAtTime(f, t + 0.03); x.start(t); x.stop(end); }
    o.connect(lp); lp.connect(e); s.connect(sg); sg.connect(e); e.connect(out);
  },
  // 圆润的指弹贝斯
  bass(k, out, t, m, d, g) {
    const f = mtof(m), e = k.ctx.createGain(), lp = biq(k, 'lowpass', 900, 1.2), dd = Math.max(0.12, d);
    envl(e.gain, t, 0.006, dd + 0.12, g * 0.8);
    lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(240, t + 0.2);
    oscs(k, lp, t, t + dd + 0.16, 'triangle', f, [0]); oscs(k, lp, t, t + dd + 0.16, 'sawtooth', f, [4]); lp.connect(e); e.connect(out);
  },
};
for (const s of Object.keys(ZONED)) INST[s] = (k, out, t, m, d, g) => k.sample(out, s, t, m, g, 1);

// ───────────────────────── 音效 ─────────────────────────
// f(v) 返回时长（秒）。vol 由离线响度表校准；gap 最短间隔；max 同名并发；wet 混响；range 传播距离倍数；duck 压低音乐 [到多少, 保持秒]

const chime = (v, inst, notes, step, g, at = 0) => { for (let i = 0; i < notes.length; i++) note(v, inst, notes[i], g, { at: at + i * step }); };

const SFX = {
  __proto__: null,
  dig: { vol: 0.8, gap: 0.06, max: 4, f(v) {
    const j = rnd(0.85, 1.2);
    noise(v, 'bandpass', [1500 * j, 0.09, 420 * j], 0.9, 0.12, 0.55, { a: 0.008 });
    noise(v, 'highpass', [700], 0.5, 0.15, 0.8, { buf: 'gravel', rate: rnd(0.8, 1.3), a: 0.01, hold: 0.06 });
    tone(v, 'sine', [135 * j, 0.06, 62], 0.09, 0.42);
    return 0.17;
  } },
  clang: { vol: 0.49, gap: 0.07, max: 3, wet: 0.12, f(v) {
    const j = rnd(0.94, 1.08);
    hit(v, 'pipe', 0.7, { rate: 1.25 * j });
    hit(v, 'pipe', 0.3, { rate: 1.92 * j, at: 0.012 });
    noise(v, 'highpass', [3500], 0.7, 0.03, 0.5);
    return 0.46;
  } },
  scoop: { vol: 0.39, gap: 0.07, max: 3, f(v) {
    noise(v, 'bandpass', [350, 0.16, 1500], 1.6, 0.2, 0.5, { a: 0.05 });
    noise(v, 'highpass', [900], 0.5, 0.16, 0.35, { buf: 'gravel', a: 0.02 });
    tone(v, 'sine', [170, 0.15, 560], 0.2, 0.55, { a: 0.03, at: 0.03 });
    tone(v, 'triangle', [340, 0.13, 1100], 0.12, 0.1, { a: 0.03, at: 0.05 });
    return 0.26;
  } },
  pop: { vol: 0.3, gap: 0.05, max: 4, wet: 0.14, f(v) {
    tone(v, 'sine', [260, 0.045, 980], 0.075, 0.9, { a: 0.002 });
    noise(v, 'bandpass', [1800], 1.2, 0.025, 0.5);
    chime(v, 'marimba', [79, 84, 88], 0.055, 0.4, 0.06);
    note(v, 'glock', 100, 0.16, { at: 0.19, damp: 0.15 });
    return 0.7;
  } },
  fling: { vol: 0.63, gap: 0.06, max: 3, f(v) {
    noise(v, 'bandpass', [280, 0.12, 1900, 0.5, 380], 1.3, 0.55, 0.8, { a: 0.07, track: 1 });
    noise(v, 'highpass', [2500, 0.4, 5000], 0.5, 0.3, 0.1, { a: 0.08 });
    tone(v, 'sine', [380, 0.16, 1050, 0.5, 700], 0.5, 0.13, { a: 0.05, vib: [9, 30] });
    return 0.58;
  } },
  charge_full: { vol: 0.24, gap: 0.12, max: 2, f(v) {
    for (let i = 0; i < 3; i++) hit(v, 'block', 0.3, { at: i * 0.028, rate: 1.3 + i * 0.16 });
    note(v, 'glock', 88, 0.5, { at: 0.08, damp: 0.1 }); note(v, 'glock', 95, 0.42, { at: 0.13, damp: 0.13 });
    noise(v, 'highpass', [3000], 0.5, 0.14, 0.14, { at: 0.08, a: 0.01 }); // 气阀“呲”
    return 0.55;
  } },
  land: { vol: 0.28, gap: 0.08, max: 3, f(v) {
    hit(v, 'thud', 0.95, { rate: rnd(0.92, 1.08) });
    noise(v, 'lowpass', [1400, 0.12, 200], 0.7, 0.2, 0.5);
    noise(v, 'highpass', [600], 0.4, 0.22, 0.35, { buf: 'gravel', at: 0.02 });
    tone(v, 'triangle', [520, 0.05, 780, 0.12, 430, 0.2, 610], 0.24, 0.1, { at: 0.06, a: 0.02 }); // 避震吱呀
    return 0.36;
  } },
  jump: { vol: 0.61, gap: 0.08, max: 3, f(v) {
    noise(v, 'highpass', [1600, 0.12, 4500], 0.7, 0.16, 0.32, { a: 0.004 });
    tone(v, 'triangle', [150, 0.2, 560], 0.24, 0.6, { a: 0.008 });
    tone(v, 'sine', [300, 0.2, 1120], 0.2, 0.2, { a: 0.02, vib: [22, 60] });
    hit(v, 'thud', 0.35, { rate: 1.5 });
    return 0.28;
  } },
  honk: { vol: 0.29, gap: 0.07, max: 4, wet: 0.08, range: 1.4, f(v) {
    // 小丑喇叭：起音往上拱，收尾泄气
    const f = 262, pk = biq(v.k, 'peaking', 950, 1.6, 14), pk2 = biq(v.k, 'peaking', 2300, 2.4, 9), hp = biq(v.k, 'highpass', 220, 0.7);
    hp.connect(pk); pk.connect(pk2); pk2.connect(v.out);
    const line = (m, g) => tone(v, 'sawtooth', [f * m * 0.72, 0.035, f * m * 1.04, 0.07, f * m, 0.24, f * m * 1.01, 0.36, f * m * 0.66], 0.36, g, { a: 0.008, hold: 0.24, out: hp });
    line(1, 0.2); line(1.26, 0.17);
    tone(v, 'square', [f * 0.36, 0.035, f * 0.52, 0.24, f * 0.5, 0.36, f * 0.33], 0.34, 0.07, { a: 0.01, hold: 0.22, out: hp });
    noise(v, 'bandpass', [1300], 1, 0.05, 0.12);
    return 0.42;
  } },
  bonk: { vol: 0.69, gap: 0.06, max: 4, wet: 0.1, f(v) {
    hit(v, 'block', 0.95, { rate: 0.62 });
    tone(v, 'sine', [620, 0.05, 330], 0.1, 0.7, { a: 0.0015 });
    hit(v, 'thud', 0.45, { rate: 1.6 });
    tone(v, 'triangle', [440, 0.45, 300], 0.45, 0.26, { at: 0.05, a: 0.01, vib: [17, 260] }); // 脑瓜子嗡嗡的
    return 0.52;
  } },
  bounce: { vol: 0.82, gap: 0.05, max: 4, f(v) {
    const j = rnd(0.95, 1.06);
    tone(v, 'sine', [190 * j, 0.04, 380 * j, 0.17, 235 * j], 0.2, 0.8, { a: 0.003 });
    tone(v, 'triangle', [380 * j, 0.04, 780 * j, 0.14, 470 * j], 0.12, 0.16, { a: 0.003 });
    noise(v, 'lowpass', [900], 0.7, 0.03, 0.35);
    return 0.23;
  } },
  squeak: { vol: 0.54, gap: 0.07, max: 3, f(v) {
    const f = rnd(880, 1010);
    tone(v, 'square', [f, 0.035, f * 1.75, 0.1, f * 1.5], 0.115, 0.2, { a: 0.006, hold: 0.08, vib: [48, 70] });
    noise(v, 'bandpass', [2600], 2, 0.1, 0.22, { a: 0.01 });
    tone(v, 'square', [f * 1.2, 0.04, f * 1.42, 0.12, f * 0.82], 0.13, 0.15, { at: 0.135, a: 0.008, hold: 0.07, vib: [40, 80] });
    return 0.29;
  } },
  scream: { vol: 0.14, gap: 0.15, max: 3, wet: 0.08, f(v) {
    // 小嗓门大情绪：“咿呀啊啊啊——”
    const f = rnd(560, 640);
    voice(v, [f * 0.8, 0.08, f * 1.75, 0.45, f * 1.9, 0.85, f * 1.05], ['i', 0.12, 'ae', 0.8, 'a'], 0.62, 0.86, 0.5, { vib: [15, 110], hold: 0.55, a: 0.02, breath: 0.06 });
    return 0.92;
  } },
  boing: { vol: 0.82, gap: 0.06, max: 3, wet: 0.08, f(v) {
    const c = v.c, f = biq(v.k, 'bandpass', 700, 5), g = c.createGain(), t = v.t; g.gain.value = 2.6;
    f.connect(g); g.connect(v.out);
    let q = 0.05; f.frequency.setValueAtTime(350, t); // 口弦式的越弹越快
    for (let i = 0, p = 0.03; i < 9; i++) { f.frequency.exponentialRampToValueAtTime(i % 2 ? 420 : 1900 - i * 130, t + p); p += q; q *= 0.93; }
    tone(v, 'sawtooth', [92, 0.08, 150, 0.5, 118], 0.55, 0.5, { a: 0.004, out: f });
    tone(v, 'sine', [130, 0.09, 330, 0.3, 200], 0.34, 0.5, { a: 0.005 });
    noise(v, 'lowpass', [700, 0.08, 260], 3, 0.09, 0.35);
    return 0.6;
  } },
  crack: { vol: 0.45, gap: 0.07, max: 3, wet: 0.14, f(v) {
    noise(v, 'highpass', [2600], 0.8, 0.07, 0.8, { a: 0.001 });
    noise(v, 'bandpass', [1300], 1, 0.05, 0.6, { a: 0.001 });
    for (let i = 0; i < 9; i++) note(v, 'glock', 90 + Math.random() * 20, rnd(0.08, 0.26) * (1 - i * 0.05), { at: i * i * 0.0052 + rnd(0, 0.03) });
    noise(v, 'highpass', [2800], 0.5, 0.4, 0.45, { buf: 'gravel', rate: 1.8, at: 0.05, a: 0.02 });
    return 0.9;
  } },
  splat: { vol: 0.55, gap: 0.06, max: 3, f(v) {
    hit(v, 'thud', 0.6, { rate: 1.3 });
    noise(v, 'lowpass', [3800, 0.07, 700, 0.25, 260], 4, 0.3, 0.7, { a: 0.002 });
    noise(v, 'bandpass', [600, 0.05, 1700, 0.13, 500], 3, 0.16, 0.6, { at: 0.03, a: 0.01 });
    for (let i = 0; i < 5; i++) drop(v, 0.1 + i * 0.05 + rnd(0, 0.03), rnd(300, 760), 0.22);
    return 0.46;
  } },
  boom: { vol: 0.25, gap: 0.08, max: 3, wet: 0.35, range: 3, duck: [0.35, 0.35], f(v) {
    noise(v, 'highpass', [1200], 0.5, 0.05, 0.7, { a: 0.001 });
    tone(v, 'sine', [165, 0.12, 62, 0.9, 27], 1.05, 1, { a: 0.003, hold: 0.12 });
    tone(v, 'triangle', [230, 0.2, 58], 0.4, 0.4, { a: 0.002 });
    noise(v, 'lowpass', [5200, 0.16, 1100, 1.2, 130], 0.9, 1.35, 0.95, { a: 0.003, hold: 0.07, buf: 'pink' });
    noise(v, 'highpass', [500], 0.4, 1.1, 0.5, { buf: 'gravel', at: 0.28, a: 0.12, rate: 0.8 }); // 泥块落地
    return 1.55;
  } },
  fuse: { vol: 0.16, gap: 0.2, max: 3, f(v) {
    const d = DYNAMITE.fuse;
    noise(v, 'highpass', [3200, d, 5600], 1.2, d, 0.32, { a: 0.03, hold: d * 0.96 });
    noise(v, 'bandpass', [2200, d, 4200], 0.8, d, 0.75, { buf: 'gravel', rate: 1.5, a: 0.03, hold: d * 0.96 });
    // 越来越急的滴答
    for (let x = 0, p = 0.34; x < d - 0.04; x += p, p = Math.max(0.07, p * 0.86)) tone(v, 'square', [760 + (x / d) * 900], 0.03, 0.11 + 0.09 * (x / d), { at: x, a: 0.002 });
    return d + 0.05;
  } },
  gulp: { vol: 0.31, gap: 0.1, max: 2, wet: 0.1, range: 1.4, f(v) {
    voice(v, [150, 0.07, 235, 0.16, 92], ['o', 0.1, 'a', 0.17, 'u'], 1.5, 0.2, 0.5, { a: 0.01 });
    tone(v, 'sine', [430, 0.13, 105], 0.17, 0.75, { a: 0.006, at: 0.05 });
    tone(v, 'sine', [95, 0.07, 270, 0.15, 160], 0.2, 0.8, { a: 0.006, at: 0.23 });
    noise(v, 'lowpass', [900, 0.1, 250], 5, 0.13, 0.4, { at: 0.2, a: 0.01 });
    return 0.48;
  } },
  ribbit: { vol: 0.47, gap: 0.12, max: 2, wet: 0.12, range: 1.4, f(v) {
    // “呱——呱！”
    voice(v, [118, 0.06, 150, 0.17, 128], ['o', 0.1, 'a'], 1.35, 0.19, 0.55, { am: [38, 0.95, 'triangle'], a: 0.015, hold: 0.14 });
    voice(v, [135, 0.05, 190, 0.26, 122], ['u', 0.07, 'a', 0.26, 'o'], 1.25, 0.3, 0.75, { at: 0.21, am: [44, 0.9, 'triangle'], a: 0.012, hold: 0.2 });
    return 0.56;
  } },
  spit: { vol: 1.44, gap: 0.08, max: 3, range: 1.3, f(v) {
    noise(v, 'bandpass', [900, 0.05, 2600, 0.2, 800], 1.4, 0.2, 0.75, { a: 0.012 });
    tone(v, 'sine', [140, 0.03, 520, 0.16, 170], 0.17, 0.75, { a: 0.003 });
    tone(v, 'sawtooth', [92, 0.16, 58], 0.18, 0.16, { a: 0.004, am: [34, 0.9, 'square'] }); // 嘴唇噗噜噜
    for (let i = 0; i < 3; i++) drop(v, 0.14 + i * 0.05, rnd(700, 1300), 0.12);
    return 0.34;
  } },
  cash: { vol: 0.22, gap: 0.05, max: 4, wet: 0.12, ui: 1, f(v) {
    hit(v, 'block', 0.45, { rate: 0.8, fixed: 1 });
    noise(v, 'bandpass', [2400], 1.5, 0.05, 0.4, { a: 0.002 });
    noise(v, 'highpass', [5200], 0.7, 0.1, 0.16, { at: 0.05 });
    note(v, 'glock', 88, 0.55, { at: 0.07 }); note(v, 'glock', 92, 0.42, { at: 0.075 }); note(v, 'glock', 100, 0.3, { at: 0.13 });
    hit(v, 'pipe', 0.12, { rate: 3.1, at: 0.075 });
    return 0.95;
  } },
  mult: { vol: 0.25, gap: 0.045, max: 5, wet: 0.1, ui: 1, f(v) {
    note(v, 'glock', 81, 0.6); note(v, 'marimba', 81, 0.45);
    tone(v, 'triangle', [880, 0.05, 890], 0.12, 0.14, { a: 0.002 });
    return 0.6;
  } },
  coin: { vol: 0.44, gap: 0.04, max: 5, f(v) {
    const j = rnd(0.98, 1.02);
    tone(v, 'triangle', [1396 * j], 0.05, 0.4, { a: 0.002 });
    tone(v, 'triangle', [2093 * j], 0.2, 0.42, { a: 0.002, at: 0.05 });
    tone(v, 'sine', [5270 * j], 0.12, 0.07, { a: 0.002, at: 0.05 });
    return 0.28;
  } },
  buy: { vol: 0.25, gap: 0.12, max: 2, wet: 0.12, ui: 1, f(v) {
    for (let i = 0; i < 5; i++) hit(v, 'block', 0.3, { at: i * 0.032, rate: 1.7 + (i % 2) * 0.3 }); // 棘轮扳手
    hit(v, 'pipe', 0.32, { at: 0.17, rate: 1.7 });
    chime(v, 'marimba', [72, 76, 79, 84], 0.062, 0.5, 0.19);
    note(v, 'glock', 96, 0.28, { at: 0.38 });
    return 1.0;
  } },
  deny: { vol: 0.19, gap: 0.12, max: 1, ui: 1, f(v) {
    const lp = biq(v.k, 'lowpass', 1500, 1); lp.connect(v.out);
    for (const at of [0, 0.15]) { tone(v, 'square', [175, 0.11, 160 - at * 160], 0.13, 0.3, { at, hold: 0.1, a: 0.005, out: lp }); tone(v, 'square', [248, 0.11, 227 - at * 200], 0.13, 0.2, { at, hold: 0.1, a: 0.005, out: lp }); }
    return 0.3;
  } },
  gacha: { vol: 0.2, gap: 0.3, max: 2, wet: 0.18, ui: 1, f(v) {
    for (let i = 0, x = 0; i < 9; i++, x += 0.075 - i * 0.004) hit(v, 'block', 0.36, { at: x, rate: 1.05 + i * 0.05 }); // 拧把手
    tone(v, 'sine', [520, 0.1, 190], 0.13, 0.55, { at: 0.56 }); // 扭蛋落下
    hit(v, 'thud', 0.4, { at: 0.64, rate: 1.7 }); hit(v, 'block', 0.4, { at: 0.72, rate: 0.9 });
    noise(v, 'bandpass', [1500], 1, 0.03, 0.4, { at: 0.82 });
    chime(v, 'glock', [84, 88, 91, 96, 100], 0.05, 0.34, 0.84);
    chime(v, 'marimba', [72, 76, 79], 0.004, 0.42, 1.09);
    return 1.9;
  } },
  contract: { vol: 0.25, gap: 0.3, max: 2, wet: 0.16, ui: 1, f(v) {
    noise(v, 'highpass', [2500], 0.6, 0.12, 0.2, { a: 0.03 }); // 翻纸
    hit(v, 'stomp', 0.8, { at: 0.13, rate: 1.1 }); // 盖章
    chime(v, 'marimba', [67, 72, 76], 0.085, 0.55, 0.26);
    note(v, 'marimba', 84, 0.62, { at: 0.55 }); note(v, 'glock', 91, 0.3, { at: 0.55 }); note(v, 'glock', 96, 0.26, { at: 0.55 });
    return 1.35;
  } },
  chapter: { vol: 0.22, gap: 1, max: 1, wet: 0.32, ui: 1, duck: [0.15, 2.3], f(v) {
    // 挖、挖、挖——哇！（游戏主题动机）
    const b = (m, at, d, g) => INST.brass(v.k, v.out, v.t + at, m, d, g);
    for (let i = 0; i < 3; i++) { b(67, i * 0.16, 0.11, 0.75); b(64, i * 0.16, 0.11, 0.6); b(55, i * 0.16, 0.11, 0.55); hit(v, 'snare', 0.22, { at: i * 0.16, fixed: 1 }); }
    b(72, 0.48, 0.42, 0.85); b(67, 0.48, 0.42, 0.65); b(64, 0.48, 0.42, 0.55); b(48, 0.48, 0.42, 0.75);
    hit(v, 'tom', 0.6, { at: 0.48, rate: 0.8 });
    b(69, 0.96, 0.2, 0.75); b(65, 0.96, 0.2, 0.6); b(53, 0.96, 0.2, 0.6); b(74, 1.18, 0.2, 0.8); b(71, 1.18, 0.2, 0.6); b(55, 1.18, 0.2, 0.6);
    for (let i = 0; i < 6; i++) hit(v, 'tom', 0.2 + i * 0.05, { at: 0.98 + i * 0.066, rate: 0.75 });
    for (const [m, g] of [[76, 0.85], [72, 0.7], [67, 0.65], [60, 0.55], [48, 0.8]]) b(m, 1.42, 1.0, g);
    hit(v, 'crash', 0.4, { at: 1.42, fixed: 1 }); hit(v, 'kick', 0.8, { at: 1.42, fixed: 1 });
    chime(v, 'glock', [84, 88, 91, 96], 0.07, 0.24, 1.5);
    return 2.9;
  } },
  beep: { vol: 0.51, gap: 0.04, max: 3, ui: 1, f(v) {
    tone(v, 'sine', [1180], 0.06, 0.6, { a: 0.003, hold: 0.025 });
    tone(v, 'triangle', [2360], 0.035, 0.12, { a: 0.003 });
    tone(v, 'sine', [1180], 0.05, 0.1, { a: 0.003, at: 0.095 });
    return 0.16;
  } },
  mole: { vol: 0.15, gap: 0.2, max: 2, f(v) {
    // “嘿嘿嘿”
    const f = rnd(330, 380);
    for (let i = 0; i < 3; i++) voice(v, [f * (1.12 - i * 0.03), 0.03, f * (1.4 - i * 0.07), 0.1, f * (1.0 - i * 0.04)], ['e', 0.08, 'i'], 0.8, 0.105, 0.55, { at: i * 0.125, a: 0.01, breath: 0.12 });
    noise(v, 'lowpass', [500], 0.8, 0.3, 0.3, { buf: 'gravel', rate: 0.6, a: 0.05 }); // 拱土声
    return 0.44;
  } },
  mole_hit: { vol: 0.24, gap: 0.08, max: 3, wet: 0.08, f(v) {
    hit(v, 'block', 0.8, { rate: 0.5 }); hit(v, 'thud', 0.7, { rate: 1.4 });
    voice(v, [420, 0.05, 900, 0.28, 380], ['i', 0.12, 'e', 0.28, 'u'], 0.75, 0.3, 0.42, { at: 0.02, a: 0.01, vib: [20, 90] });
    for (let i = 0; i < 4; i++) tone(v, 'sine', [2100, 0.04, 2950, 0.075, 2350], 0.08, 0.13, { at: 0.36 + i * 0.12, a: 0.01, fixed: 1 }); // 头顶小鸟
    return 0.86;
  } },
  king_roar: { vol: 0.56, gap: 0.6, max: 1, wet: 0.3, range: 2.5, duck: [0.35, 1.2], f(v) {
    // 威风的吼叫……最后破音了
    voice(v, [62, 0.25, 128, 0.8, 112, 1.1, 78], ['o', 0.25, 'a', 0.9, 'ae'], 1.7, 1.12, 0.8, { am: [29, 0.7, 'triangle'], a: 0.08, hold: 0.9, breath: 0.35 });
    voice(v, [93, 0.25, 191, 0.8, 166, 1.1, 118], ['o', 0.3, 'a'], 1.5, 1.1, 0.4, { am: [23, 0.8], a: 0.1, hold: 0.85 });
    noise(v, 'lowpass', [300, 0.3, 1700, 1.1, 300], 1, 1.1, 0.45, { a: 0.12, hold: 0.7, buf: 'pink' });
    voice(v, [240, 0.05, 700, 0.17, 960, 0.3, 520], ['a', 0.12, 'i'], 0.95, 0.3, 0.42, { at: 1.12, a: 0.012 });
    return 1.75;
  } },
  siren: { vol: 0.32, gap: 1, max: 1, wet: 0.22, range: 3, duck: [0.45, 2.2], f(v) {
    const lp = biq(v.k, 'lowpass', 2600, 1.5); lp.connect(v.out);
    const path = [330]; for (let i = 0; i < 3; i++) path.push(0.42 + i * 0.86, 880, 0.86 + i * 0.86, 400);
    tone(v, 'sawtooth', path, 2.62, 0.34, { a: 0.05, hold: 2.3, out: lp });
    tone(v, 'square', path.map((x, i) => (i % 2 ? x : x * 1.5)), 2.62, 0.1, { a: 0.05, hold: 2.3, out: lp });
    for (let i = 0; i < 12; i++) note(v, 'glock', i % 2 ? 91 : 86, 0.32, { at: i * 0.21, fixed: 1 }); // 叮铃铃
    return 2.9;
  } },
  inhale: { vol: 0.19, gap: 5, max: 1, wet: 0.3, range: 6, duck: [0.55, SHIFT.inhale * 0.9], f(v) {
    const d = SHIFT.inhale - 0.35; // 喷嚏前留一口气的寂静
    const c = v.c, swell = c.createGain(), t = v.t;
    swell.gain.setValueAtTime(0.1, t); swell.gain.exponentialRampToValueAtTime(0.42, t + d * 0.6); swell.gain.exponentialRampToValueAtTime(1, t + d * 0.985); swell.gain.linearRampToValueAtTime(0, t + d);
    swell.connect(v.out);
    const o = { out: swell, fixed: 1 };
    noise(v, 'bandpass', [130, d, 1250], 0.9, d, 0.9, { ...o, a: 1.2, hold: d - 0.05, buf: 'pink', am: [0.35, 350] });
    noise(v, 'bandpass', [420, d, 2500], 14, d, 0.75, { ...o, a: 3, hold: d - 0.05, am: [0.6, 260] }); // 灌风哨声
    tone(v, 'triangle', [38, d * 0.5, 55, d, 118], d, 0.42, { ...o, a: 1, hold: d - 0.05, vib: [3.2, 45] });
    tone(v, 'sine', [76, d * 0.5, 110, d, 236], d, 0.2, { ...o, a: 1, hold: d - 0.05, vib: [3.6, 60] });
    // “啊……啊……啊——”酝酿喷嚏
    for (const [p, f, len, g] of [[0.42, 74, 0.7, 0.35], [0.6, 88, 0.75, 0.45], [0.75, 105, 0.7, 0.55], [0.86, 128, 0.6, 0.7], [0.93, 150, 0.95, 0.95]])
      voice(v, [f * 0.86, len * 0.4, f * 1.18, len, f * 1.5], ['u', len * 0.3, 'a'], 1.8, len, g, { at: d * p, a: 0.12, hold: len * 0.85, breath: 0.5, vib: [7, 40] });
    return SHIFT.inhale;
  } },
  sneeze: { vol: 0.21, gap: 1, max: 1, wet: 0.4, range: 8, duck: [0.12, 2.2], cut: 'inhale', f(v) {
    // “——嚏！！！”+ 水柱
    noise(v, 'bandpass', [4200, 0.12, 2300], 1.2, 0.16, 0.8, { a: 0.004 });
    voice(v, [330, 0.1, 250, 0.7, 70], ['i', 0.12, 'u'], 1.9, 0.75, 0.8, { a: 0.01, breath: 0.6, hold: 0.25 });
    tone(v, 'sine', [150, 0.15, 66, 1.3, 26], 1.5, 0.95, { a: 0.006, hold: 0.3, at: 0.05 });
    noise(v, 'lowpass', [7000, 0.35, 2400, 1.8, 260], 0.8, 1.9, 0.9, { buf: 'pink', a: 0.02, hold: 0.25, at: 0.05 });
    noise(v, 'bandpass', [900, 0.5, 2600, 3, 1100], 0.6, 3.1, 0.42, { a: 0.1, hold: 1.6, at: 0.08 }); // 喷泉
    noise(v, 'highpass', [4000], 0.5, 3.3, 0.12, { a: 0.5, hold: 2, at: 0.3 });
    for (let i = 0; i < 16; i++) drop(v, rnd(1.1, 3.6), rnd(350, 1300), rnd(0.06, 0.16));
    return 3.9;
  } },
  whale: { vol: 0.19, gap: 1.5, max: 1, wet: 0.7, range: 6, duck: [0.5, 2.6], f(v) {
    const g = [[0, 1.9, [150, 0.5, 285, 1.1, 236, 1.9, 178]], [1.75, 2.1, [210, 0.7, 428, 1.2, 372, 2.1, 118]]];
    for (const [at, d, path] of g) {
      tone(v, 'sine', path, d, 0.6, { at, a: 0.28, hold: d * 0.6, vib: [4.6, 24] });
      tone(v, 'triangle', path.map((x, i) => (i % 2 ? x : x * 2.005)), d, 0.13, { at, a: 0.4, hold: d * 0.5, vib: [4.6, 30] });
      tone(v, 'sine', path.map((x, i) => (i % 2 ? x : x * 0.5)), d, 0.4, { at, a: 0.3, hold: d * 0.6 });
      noise(v, 'bandpass', path.map((x, i) => (i % 2 ? x : x * 4)), 6, d, 0.1, { at, a: 0.4 });
    }
    return 4.6;
  } },
  giggle: { vol: 0.28, gap: 0.6, max: 1, wet: 0.35, range: 5, duck: [0.6, 1.2], f(v) {
    // 大块头被挠痒痒：“咕嚯嚯嚯嚯呵~”
    const s = [108, 142, 128, 150, 132, 118];
    for (let i = 0; i < s.length; i++) {
      const f = s[i] * 1.05;
      voice(v, [f * 0.9, 0.05, f * 1.22, 0.16, f * 0.86], ['u', 0.05, i < 4 ? 'o' : 'a', 0.16, 'u'], 1.75, 0.165, 0.75 - i * 0.05, { at: i * 0.185 + (i > 3 ? 0.04 : 0), a: 0.018, breath: 0.25 });
      drop(v, i * 0.185 + 0.05, rnd(180, 300), 0.18); // 肚子里的泡泡
    }
    voice(v, [140, 0.12, 215, 0.42, 96], ['o', 0.15, 'a', 0.42, 'u'], 1.7, 0.44, 0.6, { at: 1.2, a: 0.03, breath: 0.35 });
    return 1.75;
  } },
  splash: { vol: 0.93, gap: 0.07, max: 3, wet: 0.1, f(v) {
    noise(v, 'lowpass', [600, 0.05, 5200, 0.5, 700], 0.8, 0.6, 0.6, { a: 0.015, buf: 'pink' });
    noise(v, 'bandpass', [2400, 0.4, 900], 0.8, 0.45, 0.38, { a: 0.03 });
    tone(v, 'sine', [240, 0.12, 70], 0.16, 0.55, { a: 0.003 });
    for (let i = 0; i < 7; i++) drop(v, 0.1 + Math.random() * 0.45, rnd(420, 1400), rnd(0.08, 0.2));
    return 0.72;
  } },
  bury: { vol: 0.36, gap: 0.12, max: 3, f(v) {
    hit(v, 'thud', 0.9, { rate: 0.95 });
    noise(v, 'lowpass', [1500, 0.35, 220], 0.7, 0.45, 0.8, { a: 0.02, buf: 'pink' });
    noise(v, 'bandpass', [1400], 0.4, 0.6, 0.65, { buf: 'gravel', rate: 0.8, a: 0.03, hold: 0.2 });
    voice(v, [165, 0.08, 240, 0.22, 170], 'u', 1.15, 0.23, 0.42, { at: 0.3 }); // “唔！”
    return 0.72;
  } },
  wriggle: { vol: 0.63, gap: 0.05, max: 3, f(v) {
    const f = rnd(420, 560);
    tone(v, 'triangle', [f, 0.05, f * 1.9, 0.11, f * 1.1], 0.12, 0.5, { a: 0.008 });
    tone(v, 'triangle', [f * 1.25, 0.05, f * 2.2, 0.1, f * 1.3], 0.11, 0.4, { a: 0.008, at: 0.1 });
    noise(v, 'bandpass', [900, 0.2, 1700], 1.4, 0.2, 0.3, { a: 0.02 });
    return 0.24;
  } },
  tension: { vol: 0.49, gap: 0.1, max: 2, f(v) {
    // 绳子吱——嘎——：低频脉冲激励木头共鸣
    const c = v.c, a = biq(v.k, 'bandpass', 760, 9), b = biq(v.k, 'bandpass', 1480, 11), g = c.createGain(); g.gain.value = 4;
    a.connect(g); b.connect(g); g.connect(v.out);
    const o = { a: 0.06, hold: 0.42, out: a, vib: [7, 180] }, path = [34, 0.25, 62, 0.45, 48, 0.62, 88];
    tone(v, 'sawtooth', path, 0.64, 0.5, o); tone(v, 'sawtooth', path, 0.64, 0.3, { ...o, out: b });
    tone(v, 'sine', [92, 0.6, 128], 0.62, 0.07, { a: 0.1, hold: 0.4 });
    return 0.7;
  } },
  snap: { vol: 0.85, gap: 0.12, max: 2, wet: 0.14, range: 1.5, f(v) {
    noise(v, 'highpass', [1800], 0.6, 0.05, 1, { a: 0.0008 });
    hit(v, 'block', 0.7, { rate: 1.5 }); hit(v, 'thud', 0.5, { rate: 1.6 });
    tone(v, 'sawtooth', [520, 0.4, 82], 0.42, 0.24, { a: 0.002, vib: [31, 160] });
    noise(v, 'bandpass', [3200, 0.22, 500], 1.6, 0.26, 0.45, { at: 0.03, a: 0.03 });
    return 0.5;
  } },
  ui: { vol: 3.1, gap: 0.03, max: 3, ui: 1, f(v) {
    hit(v, 'block', 0.5, { rate: 1.55 });
    tone(v, 'sine', [900, 0.03, 1250], 0.045, 0.24, { a: 0.002 });
    return 0.1;
  } },
  chat: { vol: 0.46, gap: 0.05, max: 3, ui: 1, f(v) {
    tone(v, 'sine', [420, 0.05, 820], 0.07, 0.55, { a: 0.004 });
    tone(v, 'sine', [620, 0.05, 1180], 0.08, 0.5, { a: 0.004, at: 0.075 });
    return 0.18;
  } },
  join: { vol: 0.21, gap: 0.2, max: 2, wet: 0.12, ui: 1, f(v) {
    chime(v, 'marimba', [67, 72, 76, 79], 0.075, 0.55);
    note(v, 'glock', 91, 0.3, { at: 0.3 });
    const f = biq(v.k, 'peaking', 1100, 1.5, 12); f.connect(v.out); // 新人按两下小喇叭
    for (const at of [0.36, 0.48]) tone(v, 'sawtooth', [330, 0.03, 415, 0.07, 392], 0.085, 0.13, { at, hold: 0.06, a: 0.006, out: f });
    return 0.95;
  } },
};

// ───────────────────────── 乐曲 ─────────────────────────
// 旋律写法：音名+八度:步数，r 是休止，| 分小节。全部按 C 大调/a 小调写，再用 tr 移调。
// 所有曲子共享一个动机“挖 挖 挖 —— 哇”（三个同音 + 往上一跳）。

const SONGS = {
  // 标题：口哨 + 尤克里里 + 大号，慢悠悠上工
  title: {
    bpm: 104, spb: 16, swing: 0.63, unit: 2, tr: 5, vol: 0.7, mix: { drum: 1.5 },
    sec: {
      A: {
        ch: 'C|Am|F|G|C|E7|F|G7',
        mel: `E5:2 E5:2 E5:2 G5:6 r:4 | A5:2 G5:2 E5:2 C5:6 r:4 | F5:2 F5:2 F5:2 A5:4 C6:2 A5:4 | G5:10 r:6
            | E5:2 E5:2 E5:2 G5:6 C6:4 | B5:4 G#5:4 E5:4 D5:4 | C5:2 F5:2 A5:2 C6:4 A5:2 F5:4 | G5:4 F5:2 E5:2 D5:6 r:2`,
      },
      B: {
        ch: 'Am|Em|F|C|Dm|G7|C|G7',
        mel: `C6:2 C6:2 C6:2 E6:4 C6:2 A5:4 | B5:2 B5:2 B5:2 G5:6 r:4 | A5:2 A5:2 A5:2 C6:4 A5:2 F5:4 | G5:6 E5:2 C5:4 r:4
            | D5:2 F5:2 A5:4 G5:2 F5:2 E5:2 D5:2 | G5:2 F5:2 D5:2 B4:6 D5:2 F5:2 | E5:2 D5:2 C5:2 G4:2 C5:6 r:2 | r:4 G4:2 A4:2 B4:2 D5:2 G5:2 r:2`,
      },
    },
    pat: {
      soft: { bass: 'R.......5.......', strum: '....x..o....x.o.', drum: { shaker: 'o.-.x.-.o.-.x.-.', block: '..............o.' } },
      full: { bass: 'R.....5.5...R.A.', strum: '....x.o.....x.o.', arp: '0.2.3.2.1.2.3.2.', drum: { kick: 'x.......x.....o.', snare: '....o.......o..-', shaker: 'o.-.x.-.o.-.x.-.', pipe: '..........-.....' } },
    },
    form: [
      { s: 'A', p: 'soft', lead: 'whistle' },
      { s: 'A', p: 'full', lead: 'whistle', dbl: 'marimba', dblO: 0 },
      { s: 'B', p: 'full', lead: 'marimba' },
      { s: 'A', p: 'full', lead: 'kazoo', leadO: -12, dbl: 'marimba', dblO: 0 },
      { s: 'B', p: 'soft', lead: 'uke', leadO: -12 },
    ],
    bassI: 'tuba', bassLen: 3, strumI: 'uke', arpI: 'banjo',
  },
  // 挖宝：要连听半小时，所以段落多、配器轮换、留白多
  dig: {
    bpm: 108, spb: 16, swing: 0.57, unit: 1, tr: 0, vol: 0.68,
    sec: {
      A: {
        ch: 'C|C|F|G|C|Am|F G|C',
        mel: `E5:2 E5:2 E5:2 G5:2 r:2 A5:2 G5:4 | E5:2 C5:2 D5:2 E5:4 r:6 | F5:2 F5:2 F5:2 A5:2 r:2 C6:2 A5:4 | G5:2 E5:2 F5:2 D5:4 r:2 G4:2 A4:1 B4:1
            | C5:2 E5:2 G5:2 C6:4 B5:2 A5:2 G5:2 | A5:2 E5:2 r:2 C5:2 E5:2 A5:2 G#5:1 A5:1 G#5:1 A5:1 | F5:2 A5:2 G5:2 F5:2 E5:2 D5:2 B4:2 D5:2 | C5:2 r:2 G4:1 A4:1 B4:2 C5:4 r:4`,
      },
      B: {
        ch: 'F|C|Dm|G|Em|Am|D7|G7',
        mel: `A5:6 C6:2 A5:4 G5:4 | G5:6 E5:2 C5:4 r:4 | F5:6 A5:2 F5:4 E5:4 | D5:12 r:4
            | G5:4 B5:4 E6:6 D6:2 | C6:4 A5:4 E5:4 r:4 | F#5:2 A5:2 D6:4 C6:4 A5:4 | B5:2 G5:2 A5:2 B5:2 D6:2 r:2 G5:4`,
      },
      C: { // 铁锹间奏：混合利底亚小 riff，一问一答
        ch: 'C7|Bb|F|C7|C7|Bb|F|G',
        mel: `C5:2 r:2 E5:1 G5:1 r:2 Bb5:2 G5:2 r:4 | r:8 F5:1 D5:1 Bb4:2 D5:2 r:2 | A4:2 r:2 C5:1 F5:1 r:2 A5:2 F5:2 r:4 | r:8 G5:1 E5:1 C5:2 E5:2 r:2
            | C5:2 r:2 E5:1 G5:1 r:2 Bb5:2 G5:2 r:4 | r:8 D6:1 Bb5:1 F5:2 Bb5:2 r:2 | A5:2 F5:2 C5:2 F5:2 A5:2 C6:2 A5:2 F5:2 | G5:2 r:2 G5:2 r:2 G5:1 G5:1 G5:1 G5:1 G5:2 r:2`,
      },
      D: { // 休息段：没有主旋律，只有律动
        ch: 'Am|F|C|G|Am|F|G|G7',
        mel: `r:16 | r:16 | r:8 G5:2 E5:2 r:4 | r:8 D5:2 G5:2 r:4 | r:16 | r:8 A5:2 C6:2 r:4 | r:16 | r:8 G4:2 A4:2 B4:2 D5:2`,
      },
    },
    pat: {
      light: { bass: 'R.....5.R...5...', strum: '....x.......x.o.', drum: { kick: 'x.......x.......', shaker: 'o-x-o-x-o-x-o-x-', block: '.......o......o.' } },
      full: { bass: 'R..R..5.R...5.A.', strum: '..x...x...x...xo', drum: { kick: 'x.....o.x.o.....', snare: '....x.......x..-', hat: 'o-x-o-x-o-x-o-x-', pipe: '.......-......o.' } },
      calm: { bass: 'R.......5.......', arp: '0.2.1.3.2.3.1.2.', drum: { kick: 'x.........o.....', brush: '....o.......o...', shaker: '-.o.-.o.-.o.-.o.' } },
      funk: { bass: 'R..R..8..R.5..A.', strum: '....x..o....x..o', drum: { kick: 'x..o..o...x.....', snare: '....x..-.-..x...', hat: 'xoxoxoxoxoxoxoxo', pipe: 'o..o..o.....o...', cowbell: '........-.....-.' } },
    },
    form: [
      { s: 'A', p: 'light', lead: 'marimba' },
      { s: 'A', p: 'full', lead: 'marimba', dbl: 'whistle', dblO: 0 },
      { s: 'B', p: 'calm', lead: 'whistle' },
      { s: 'C', p: 'funk', lead: 'marimba' },
      { s: 'D', p: 'calm', lead: 'glock' },
      { s: 'A', p: 'full', lead: 'kazoo', leadO: -12, dbl: 'marimba', dblO: 0 },
      { s: 'B', p: 'light', lead: 'uke', leadO: -12, dbl: 'glock', dblO: 0 },
      { s: 'D', p: 'funk', lead: 'marimba' },
    ],
    bassI: 'bass', strumI: 'uke', arpI: 'banjo',
  },
  // 狂欢：天降横财 22 秒，铜管 + 四踩
  fever: {
    bpm: 150, spb: 16, swing: 0.5, unit: 1, tr: 2, vol: 0.66, mix: { lead: 0.85, strum: 1.4 },
    sec: {
      A: {
        ch: 'C|C|F|G|C|Am|F|G7',
        mel: `E5:1 E5:1 r:1 E5:1 G5:2 A5:2 G5:2 E5:2 C5:2 E5:2 | G5:2 r:2 G5:1 A5:1 G5:2 E5:2 r:2 C5:1 D5:1 E5:2 | F5:1 F5:1 r:1 F5:1 A5:2 C6:2 A5:2 F5:2 A5:2 C6:2 | B5:2 G5:2 D5:2 G5:2 B5:1 C6:1 D6:2 B5:2 G5:2
            | C6:1 C6:1 r:1 C6:1 G5:2 E5:2 C6:2 G5:2 E5:2 G5:2 | A5:2 C6:2 E6:4 D6:2 C6:2 A5:2 B5:2 | C6:2 A5:2 F5:2 A5:2 C6:2 D6:2 C6:2 A5:2 | G5:2 A5:2 B5:2 C6:2 D6:4 r:4`,
      },
      B: {
        ch: 'F|G|Em|Am|F|G|C|G7',
        mel: `C6:4 A5:4 F5:4 A5:4 | D6:6 B5:2 G5:8 | E6:4 B5:4 G5:4 B5:4 | C6:6 E6:2 A5:8
            | A5:2 C6:2 F6:4 E6:4 C6:4 | D6:2 E6:2 D6:2 B5:2 G5:4 B5:4 | C6:2 r:1 C6:1 C6:2 G5:2 E5:2 G5:2 C6:4 | r:4 G5:1 A5:1 B5:1 C6:1 D6:2 E6:2 F6:2 G6:2`,
      },
    },
    pat: {
      go: { bass: 'R.8.R.8.5.8.R.A.', strum: '..x...x...x...x.', drum: { kick: 'x...x...x...x...', clap: '....x.......x...', ohat: '..x...x...x...x.', hat: 'x.-.x.-.x.-.x.-.', cowbell: '......o.......o.' }, crash: 1 },
      big: { bass: 'R.8.R.8.5.8.R.A.', strum: '..x...x...x...x.', arp: '0123432101234321', stab: 'x..x..x.....x...', drum: { kick: 'x...x...x...x..o', snare: '....x..-....x.-o', ohat: '..x...x...x...x.', shaker: 'xoxoxoxoxoxoxoxo' }, crash: 1 },
    },
    form: [{ s: 'A', p: 'go', lead: 'marimba', dbl: 'glock', dblO: 12 }, { s: 'B', p: 'big', lead: 'brass', leadO: -12, dbl: 'glock', dblO: 0 }, { s: 'A', p: 'big', lead: 'kazoo', leadO: -12, dbl: 'marimba', dblO: 0 }, { s: 'B', p: 'big', lead: 'brass', leadO: -12, dbl: 'whistle', dblO: 0 }],
    bassI: 'bass', strumI: 'banjo', arpI: 'marimba', stabI: 'brass',
  },
  // 地鼠王：贼眉鼠眼的探戈
  boss: {
    bpm: 128, spb: 16, swing: 0.54, unit: 1, tr: 5, vol: 0.64,
    sec: {
      A: {
        ch: 'Am|Am|E7|E7|Am|Dm|E7|Am',
        mel: `A4:2 r:1 A4:1 C5:2 B4:2 A4:2 r:2 E5:4 | D#5:2 E5:2 F5:2 E5:2 C5:2 B4:2 A4:2 r:2 | G#4:2 r:1 G#4:1 B4:2 D5:2 F5:2 r:2 E5:4 | D5:2 C5:2 B4:2 A4:2 G#4:2 r:2 E4:2 G#4:2
            | A4:2 r:1 A4:1 C5:2 E5:2 A5:2 r:2 A5:4 | F5:2 E5:2 D5:2 A4:2 D5:2 F5:2 A5:2 F5:2 | E5:1 F5:1 E5:1 D5:1 C5:2 B4:2 G#4:2 B4:2 D5:2 F5:2 | E5:2 C5:2 A4:4 r:8`,
      },
      B: {
        ch: 'F|C|Dm|Am|F|Bb|E7|E7',
        mel: `C6:6 A5:2 F5:4 C5:4 | G5:6 E5:2 C5:8 | A5:6 F5:2 D5:4 F5:4 | E5:6 C5:2 A4:8
            | C6:2 r:2 C6:2 r:2 A5:2 F5:2 A5:2 C6:2 | D6:2 r:2 D6:2 r:2 Bb5:2 F5:2 Bb5:2 D6:2 | E6:2 D6:1 C6:1 B5:2 G#5:2 E5:2 F5:2 E5:2 D5:2 | E5:2 r:2 E5:2 r:2 E5:1 F5:1 E5:1 D#5:1 E5:4`,
      },
    },
    pat: {
      sneak: { bass: 'R..5..8.R..5..A.', strum: '....x.......x...', drum: { stomp: 'x.....o.x.......', block: '..o...o...o..o.o', snare: '...............-' } },
      stomp: { bass: 'R..5..8.R..5..A.', strum: '....x..x....x...', stab: 'x......x........', drum: { kick: 'x..x..x.x..x..x.', snare: '....x.......x.oo', hat: 'x-o-x-o-x-o-x-o-', tom: '..............x.' }, crash: 1 },
    },
    form: [{ s: 'A', p: 'sneak', lead: 'reed', leadO: -12, dbl: 'pizz', dblO: 0 }, { s: 'A', p: 'stomp', lead: 'reed', leadO: -12, dbl: 'marimba', dblO: 0 }, { s: 'B', p: 'stomp', lead: 'brass', leadO: -12, dbl: 'glock', dblO: 0 }, { s: 'A', p: 'stomp', lead: 'kazoo', leadO: -12, dbl: 'reed', dblO: -12 }],
    bassI: 'tuba', bassLen: 3, strumI: 'pizz', arpI: 'pizz', stabI: 'brass',
  },
  // 拔钩子：6/8 水手号子，一二三——嚯！
  finale: {
    bpm: 88, spb: 12, swing: 0.5, unit: 1, tr: 5, vol: 0.72, mix: { strum: 1.3, arp: 1.4 },
    sec: {
      A: {
        ch: 'Am|Am|G|G|Am|Am|G|Am',
        mel: `E5:4 E5:2 E5:4 D5:2 | C5:4 D5:2 E5:6 | D5:4 D5:2 D5:4 C5:2 | B4:4 C5:2 D5:6
            | E5:4 E5:2 A5:4 G5:2 | E5:4 D5:2 C5:4 A4:2 | B4:4 D5:2 G5:4 B4:2 | A4:6 r:6`,
        resp: `r:12 | r:6 A4:3 r:1 A4:2 | r:12 | r:6 G4:3 r:1 G4:2 | r:12 | r:12 | r:12 | r:6 A4:3 r:1 A4:2`,
      },
      B: {
        ch: 'C|C|G|G|Am|F|G|Am',
        mel: `G5:6 E5:4 G5:2 | C6:6 G5:6 | B5:4 A5:2 G5:4 D5:2 | D5:6 r:2 E5:2 F#5:2
            | A5:6 E5:4 A5:2 | C6:4 B5:2 A5:4 F5:2 | G5:4 A5:2 B5:4 G5:2 | A5:6 r:6`,
        resp: `r:12 | r:12 | r:12 | r:6 G4:3 r:1 G4:2 | r:12 | r:12 | r:12 | r:6 A4:3 r:1 A4:2`,
      },
    },
    pat: {
      verse: { bass: 'R.....5.....', strum: '..x.o...x.o.', drum: { stomp: 'x.....x.....', clap: '......o.....', shaker: 'o.-.o.o.-.o.' } },
      chorus: { bass: 'R...R.5...A.', strum: 'x.x.o.x.x.o.', arp: '0.1.2.3.2.1.', drum: { stomp: 'x.....x...o.', snare: '......x....-', hat: 'x.o.o.x.o.o.', tom: 'o...........' }, crash: 1 },
    },
    form: [{ s: 'A', p: 'verse', lead: 'accordion' }, { s: 'A', p: 'chorus', lead: 'choir', leadO: -12, dbl: 'accordion', dblO: 0 }, { s: 'B', p: 'chorus', lead: 'choir', leadO: -12, dbl: 'brass', dblO: 0 }, { s: 'A', p: 'verse', lead: 'whistle' }, { s: 'B', p: 'chorus', lead: 'brass', leadO: -12, dbl: 'choir', dblO: -12 }],
    bassI: 'tuba', bassLen: 3, strumI: 'accordion', arpI: 'pizz', respI: 'choir',
  },
  // 飞上天：标题动机放慢一倍，配钟琴和弦乐
  sky: {
    bpm: 88, spb: 16, swing: 0.5, unit: 1, tr: 3, vol: 0.64, mix: { bass: 0.6, pad: 1.5 },
    sec: {
      A: {
        ch: 'Cmaj7|Em7|Fmaj7|G|Am7|Em7|Fmaj7|G7',
        mel: `E5:4 E5:4 E5:4 G5:4 | B5:12 A5:4 | A5:4 G5:4 E5:4 C5:4 | D5:12 r:4
            | E5:4 E5:4 E5:4 C6:4 | B5:8 G5:8 | A5:4 B5:4 C6:4 E6:4 | D6:12 r:4`,
      },
      B: {
        ch: 'Fmaj7|G|Em7|Am7|Dm7|G7|C|C',
        mel: `C6:8 A5:4 E5:4 | B5:8 G5:4 D5:4 | G5:8 E5:4 B4:4 | C5:12 E5:4 | F5:4 A5:4 C6:4 F6:4 | E6:6 D6:2 B5:8 | C6:14 r:2 | r:16`,
      },
    },
    pat: {
      drift: { bass: 'R.......5.......', arp: '0.1.2.3.4.3.2.1.', pad: 1, drum: { shaker: '-...o...-...o...', kick: 'o...............' } },
      soar: { bass: 'R.....R.5...8...', arp: '0.2.1.3.2.4.3.2.', pad: 1, strum: '....o..o....o...', drum: { kick: 'x.......x.o.....', brush: '....x.......x...', shaker: 'o-x-o-x-o-x-o-x-' } },
    },
    form: [{ s: 'A', p: 'drift', lead: 'whistle' }, { s: 'A', p: 'soar', lead: 'whistle', dbl: 'marimba', dblO: 0 }, { s: 'B', p: 'soar', lead: 'choir', leadO: -12, dbl: 'glock', dblO: 0 }, { s: 'B', p: 'drift', lead: 'whistle' }],
    bassI: 'bass', bassLen: 8, strumI: 'uke', arpI: 'glock', padI: 'strings',
  },
};

const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11] };
function parseMel(str, spb) { // → 每步一个 {m,len}|undefined
  const out = [];
  str.split('|').forEach((bar, b) => {
    let p = b * spb;
    for (const tok of bar.trim().split(/\s+/)) {
      const [n, l] = tok.split(':'), len = +l;
      if (n !== 'r') out[p] = { m: PC[n.slice(0, -1)] + (+n.slice(-1) + 1) * 12, len };
      p += len;
    }
  });
  return out;
}
function parseChord(s) {
  const root = s[1] === '#' || s[1] === 'b' ? s.slice(0, 2) : s[0];
  return { root: PC[root], iv: QUAL[s.slice(root.length)] };
}
const VEL = { x: 1, o: 0.6, '-': 0.3 };
let compiled = false;
function compileSongs() { // 第一次用到音乐时才解析
  if (compiled) return SONGS;
  compiled = true;
  for (const s of Object.values(SONGS)) {
    s.step = 60 / s.bpm / (s.spb === 12 ? 6 : 4);
    for (const q of Object.values(s.sec)) {
      q.lead = parseMel(q.mel, s.spb);
      if (q.resp) q.answer = parseMel(q.resp, s.spb);
      const bars = q.ch.split('|');
      q.bars = bars.length;
      q.chord = []; // 每步的和弦
      bars.forEach((b, i) => { const c = b.trim().split(/\s+/).map(parseChord); for (let j = 0; j < s.spb; j++) q.chord[i * s.spb + j] = c[Math.floor((j * c.length) / s.spb)]; });
    }
  }
  return SONGS;
}
// 声部音量 / 声像 / 混响
const TRACK = { lead: [0.5, 0.08, 0.16], dbl: [0.2, -0.22, 0.2], strum: [0.17, -0.34, 0.08], arp: [0.18, 0.36, 0.14], bass: [0.42, 0, 0], stab: [0.2, 0.2, 0.12], pad: [0.22, 0, 0.3], resp: [0.42, -0.1, 0.25], drum: [0.5, 0.05, 0.05] };
// 各乐器响度对齐（离线测得）
const INST_G = { marimba: 0.87, glock: 0.55, uke: 1.2, banjo: 1.05, pizz: 1.4, whistle: 0.63, kazoo: 0.23, brass: 0.88, reed: 0.3, accordion: 0.75, choir: 0.39, strings: 1, tuba: 0.44, bass: 0.67 };
const DRUM_G = { kick: 0.62, stomp: 0.7, snare: 0.6, brush: 0.32, clap: 0.5, hat: 0.2, ohat: 0.16, shaker: 0.25, block: 0.5, pipe: 0.28, cowbell: 0.24, tom: 0.42, crash: 0.17 };

function createPlayer(k, song, dest, wetDest, startAt, startPart) {
  const c = k.ctx, spb = song.spb, st = song.step, tracks = {};
  const out = c.createGain(); out.connect(dest);
  const wet = c.createGain(); wet.connect(wetDest);
  const track = (name) => {
    let n = tracks[name];
    if (!n) {
      const [g, p, w] = TRACK[name];
      n = tracks[name] = c.createGain(); n.gain.value = g * ((song.mix && song.mix[name]) || 1);
      const pn = k.pan(p); n.connect(pn); pn.connect(out);
      if (w) { const s = c.createGain(); s.gain.value = w; n.connect(s); s.connect(wet); }
    }
    return n;
  };
  let part = startPart % song.form.length, step = 0, next = startAt, dead = false;
  const advance = () => { if (++step >= song.sec[song.form[part].s].bars * spb) { step = 0; part = (part + 1) % song.form.length; } };
  // 把均匀的格子揉出摇摆
  const u = song.unit, sw = song.swing;
  const warp = (s) => { const p = s % (u * 2); return (p < u ? p * 2 * sw : u * 2 * sw + (p - u) * 2 * (1 - sw)) - p; };
  const fit = (pc, lo) => lo + ((((pc - lo) % 12) + 12) % 12);
  const play = (inst, tr, t, m, len, g) => INST[inst](k, track(tr), t, m, len, g * INST_G[inst]);

  function playStep(t0) {
    const f = song.form[part], sec = song.sec[f.s], pt = song.pat[f.p], b = step % spb, t = Math.max(c.currentTime, t0 + warp(b) * st), ch = sec.chord[step], tr = song.tr;
    const last = step >= (sec.bars - 1) * spb, hum = () => rnd(0.9, 1.06), jit = () => Math.random() * 0.005;
    // 旋律 + 叠声部
    const n = sec.lead[step];
    if (n) {
      const len = n.len * st * 0.94, accent = b % 4 === 0 ? 1 : 0.86;
      play(f.lead, 'lead', t, n.m + tr + (f.leadO || 0), len, accent * hum());
      if (f.dbl) play(f.dbl, 'dbl', t + 0.004, n.m + tr + f.dblO, len, accent * hum());
    }
    const a = sec.answer && sec.answer[step];
    if (a) play(song.respI, 'resp', t, a.m + tr, a.len * st, 1);
    // 贝斯：R 根音 5 五音 8 高八度 A 走向下一个和弦的经过音
    const bc = pt.bass && pt.bass[b];
    if (bc && bc !== '.') {
      const root = fit(ch.root + tr, 33);
      let m = root, len = 1;
      if (bc === '5') m = root + 7 > 47 ? root - 5 : root + 7;
      else if (bc === '8') m = root + 12;
      else if (bc === 'A') { const nx = sec.chord[(step - b + spb) % sec.chord.length]; m = fit(nx.root + tr, 33) - 1; if (m < 31) m += 12; }
      while (len < (song.bassLen || 4) && b + len < spb && pt.bass[b + len] === '.') len++;
      play(song.bassI, 'bass', t, m, len * st * 0.85, bc === 'R' ? 1 : 0.85);
    }
    // 扫弦 / 和弦短音
    const sc = pt.strum && VEL[pt.strum[b]];
    if (sc) chordHit(song.strumI, 'strum', t + jit(), ch, tr, 60, 4, sc * hum(), song.strumI === 'accordion' ? 0 : b % 8 < 4 ? 0.011 : -0.009, st * 1.5);
    const sb = pt.stab && VEL[pt.stab[b]];
    if (sb) chordHit(song.stabI, 'stab', t, ch, tr, 62, 3, sb, 0, st * 1.4);
    if (pt.pad && b === 0) chordHit(song.padI, 'pad', t, ch, tr, 53, 4, 1, 0, st * spb);
    // 分解和弦
    const ac = pt.arp && pt.arp[b];
    if (ac && ac !== '.') { const i = +ac, L = ch.iv.length; play(song.arpI, 'arp', t + jit(), fit(ch.root + tr, song.arpI === 'glock' ? 72 : 57) + ch.iv[i % L] + 12 * Math.floor(i / L), st * 2, hum() * (b % 4 ? 0.8 : 1)); }
    // 鼓；每段最后半小节加花
    const fill = last && b >= spb / 2 && !pt.pad;
    for (const d in pt.drum) { const g = VEL[pt.drum[d][b]]; if (g && !(fill && (d === 'snare' || d === 'clap'))) drumHit(d, t + (d === 'kick' ? 0 : jit()), g); }
    if (fill) { const fp = spb === 12 ? 'x.oxox' : 'x.o.xoxx', g = VEL[fp[b - spb / 2]]; if (g) drumHit(b - spb / 2 > spb / 4 ? 'tom' : pt.drum.snare ? 'snare' : 'block', t, g * 0.8, 1 + (spb - b) * 0.04); }
    if (pt.crash && step === 0) drumHit('crash', t, 1);
  }
  function chordHit(inst, tr, t, ch, trn, lo, count, g, spread, len) {
    for (let i = 0; i < count; i++) {
      const L = ch.iv.length, o = spread < 0 ? count - 1 - i : i;
      const m = voicing(ch.root + trn, ch.iv, L, lo, i);
      play(inst, tr, t + o * Math.abs(spread), m, len, g * (0.85 + 0.15 * (i === count - 1 ? 1 : 0)));
    }
  }
  // 从 lo 往上数第 i 个和弦音（就近转位，声部不乱跳；大七和弦省略根音，免得半音打架）
  function voicing(root, iv, L, lo, i) {
    let m = lo;
    for (;; m++) { const r = (((m - root) % 12) + 12) % 12; let ok = false; for (let j = iv[3] === 11 ? 1 : 0; j < L; j++) if (iv[j] === r) ok = true; if (ok && i-- === 0) return m; }
  }
  function drumHit(name, t, g, rate = 1) {
    const s = c.createBufferSource(), ga = c.createGain();
    s.buffer = k.buf(name); s.playbackRate.value = rate * rnd(0.98, 1.02); ga.gain.value = g * DRUM_G[name] * rnd(0.88, 1.05);
    s.connect(ga); ga.connect(track('drum')); s.start(t);
  }

  return {
    out, wet,
    get part() { return part; },
    get next() { return next; },
    pump(horizon) {
      if (dead) return 0;
      const now = c.currentTime;
      let skipped = 0;
      if (next < now - 0.03) { // 标签页被节流：静静跳过错过的格子，不补发
        skipped = Math.ceil((now + 0.05 - next) / st); next += skipped * st;
        for (let i = skipped % 20000; i > 0; i--) advance();
      }
      while (next < horizon) { playStep(next); advance(); next += st; }
      return skipped;
    },
    fade(g, tau) { const t = c.currentTime; for (const n of [out, wet]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(g, t, tau); } },
    kill() { dead = true; out.disconnect(); wet.disconnect(); },
  };
}

// ───────────────────────── 引擎：总线、限流、空间化、循环声 ─────────────────────────

const LOOPS = 4, NEAR = 12, FAR = 16;

export function createAudioEngine(ctx, lazy = false) {
  const sr = ctx.sampleRate, cache = new Map();
  const k = {
    ctx, nyq: sr * 0.45,
    pan(p) { if (!ctx.createStereoPanner) return ctx.createGain(); const n = ctx.createStereoPanner(); n.pan.value = p; return n; },
    buf(name, midi) {
      const key = midi ? name + midi : name;
      let b = cache.get(key);
      if (!b) {
        const d = midi ? ZONED[name](sr, mtof(midi)) : BUF[name](sr), chs = Array.isArray(d) ? d : [d];
        b = ctx.createBuffer(chs.length, chs[0].length, sr);
        chs.forEach((a, i) => b.copyToChannel(a, i));
        cache.set(key, b);
      }
      return b;
    },
    sample(out, name, t, midi, g, r, damp) {
      const z = clamp(Math.round(midi / 5) * 5, 45, 100), s = ctx.createBufferSource(), ga = ctx.createGain();
      s.buffer = k.buf(name, z); s.playbackRate.value = r * Math.pow(2, (midi - z) / 12); ga.gain.value = g;
      if (damp) { ga.gain.setValueAtTime(g, t); ga.gain.setTargetAtTime(0, t + 0.01, damp); }
      s.connect(ga); ga.connect(out); s.start(t);
    },
  };
  const G = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
  const comp = (th, ratio, knee, a, r) => { const n = ctx.createDynamicsCompressor(); n.threshold.value = th; n.ratio.value = ratio; n.knee.value = knee; n.attack.value = a; n.release.value = r; return n; };

  // 总线：音乐/音效 → 主音量 → 限幅器 → 软削波（保证 <1）→ 输出
  const clip = ctx.createWaveShaper(), curve = new Float32Array(4097);
  for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 1.5, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.26 * Math.tanh((a - 0.7) / 0.26)); }
  clip.curve = curve; clip.connect(ctx.destination);
  const post = G(0.55, clip), limit = comp(-7, 20, 2, 0.002, 0.14), master = G(1, limit);
  limit.connect(post); // 0.55 ≈ 抵消压缩器自带的 makeup，再除以曲线的 1.5 倍输入余量
  const sfxComp = comp(-16, 3, 8, 0.004, 0.12), sfx = G(1, sfxComp), sfxTrim = G(0.72, master); sfxComp.connect(sfxTrim);
  const duck = G(1, master), music = G(1, duck);
  const rev = ctx.createConvolver(), revOut = G(0.9, sfxTrim), revIn = G(1, rev), mrevOut = G(1, duck);
  rev.connect(revOut);
  // 音乐的混响单独走一路，跟着音乐音量和闪避
  const mrev = ctx.createConvolver(), mrevIn = G(1); mrevIn.connect(mrev); mrev.connect(mrevOut);
  const loadHall = () => { rev.buffer = mrev.buffer = k.buf('hall'); };
  if (!lazy) loadHall();

  const vol = { master: 0.9, music: 0.7, sfx: 0.9 };
  let muted = false, hidden = false;
  const taper = (x) => Math.pow(x, 1.5);
  function applyVol(tau = 0.03) {
    const t = ctx.currentTime, set = (p, x) => { p.cancelScheduledValues(t); p.setTargetAtTime(x, t, tau); };
    set(master.gain, muted || hidden ? 0 : taper(vol.master)); set(sfx.gain, taper(vol.sfx) * 1.15); set(revIn.gain, taper(vol.sfx));
    set(music.gain, taper(vol.music) * 0.95); set(mrevIn.gain, taper(vol.music) * 0.95);
  }
  master.gain.value = taper(vol.master); sfx.gain.value = taper(vol.sfx) * 1.15; revIn.gain.value = taper(vol.sfx); music.gain.value = mrevIn.gain.value = taper(vol.music) * 0.95;

  // 听者
  let lx = 0, ly = 0, lz = 0, rx = -1, rz = 0, fx = 0, fz = 1;
  // 结果写进模块级变量，避免每帧分配
  let sG = 1, sP = 0, sD = 0;
  function spatial(pos, range) {
    const dx = num(pos.x, lx) - lx, dy = num(pos.y, ly) - ly, dz = num(pos.z, lz) - lz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const q = Math.max(0, d - NEAR * range) / (FAR * range);
    sD = d; sG = 1 / (1 + q * Math.sqrt(q)); // 12 米内满音量，之后平缓衰减
    const inv = 1 / Math.max(8, d);
    sP = clamp((dx * rx + dz * rz) * inv * 0.72, -0.72, 0.72);
    if (dx * fx + dz * fz < 0) sG *= 0.9; // 身后稍闷
  }

  // 单次音效
  const live = [], lastAt = {}, lastG = {};
  function play(name, pos, opts) {
    const s = SFX[name];
    if (!s) return;
    const now = ctx.currentTime, rate = clamp(num(opts && opts.rate, 1), 0.25, 4);
    let g = clamp(num(opts && opts.gain, 1), 0, 2), pan = 0, dist = 0;
    if (pos) { spatial(pos, s.range || 1); g *= sG; pan = sP; dist = sD / (s.range || 1); }
    if (g < 0.012) return;
    // 限流：同名太密就丢掉，除非新的明显更响（近处盖过远处）
    if (now - (lastAt[name] ?? -9) < s.gap && g < (lastG[name] || 0) * 1.6) return;
    let same = 0, quiet = null;
    for (let i = 0; i < live.length; i++) { const l = live[i]; if (l.name === name && l.end > now) { same++; if (!quiet || l.g < quiet.g) quiet = l; } }
    if (same >= s.max) { if (quiet.g > g * 1.05) return; stop(quiet, 0.03); same--; }
    if (live.length > 44 && g < 0.5) return;
    lastAt[name] = now; lastG[name] = g;
    if (s.cut) for (const l of live) if (l.name === s.cut) stop(l, 0.05);

    const out = ctx.createGain(); out.gain.value = g * s.vol / Math.sqrt(1 + same * 0.6);
    let tail = out;
    if (dist > 22) { const lp = biq(k, 'lowpass', Math.max(900, 16000 / (1 + (dist - 22) / 14)), 0.5); tail.connect(lp); tail = lp; } // 远处的声音发闷
    if (pan && !s.ui) { const p = k.pan(pan); tail.connect(p); tail = p; }
    tail.connect(sfx);
    let w = null;
    if (s.wet) { w = G(Math.min(1, s.wet * (1 + dist / 60)), revIn); out.connect(w); }
    const d = s.f({ k, c: ctx, t: now + 0.004, r: rate, out });
    live.push({ name, end: now + d + 0.1, g, out, tail, w });
    if (s.duck && g > 0.15) duckTo(1 - (1 - s.duck[0]) * Math.min(1, g), s.duck[1]);
  }
  function stop(l, tau) { const t = ctx.currentTime; l.out.gain.cancelScheduledValues(t); l.out.gain.setTargetAtTime(0, t, tau); l.end = Math.min(l.end, t + tau * 6); l.name = ''; }
  let duckEnd = 0, duckG = 1;
  function duckTo(g, hold) {
    const t = ctx.currentTime;
    if (t < duckEnd) { g = Math.min(g, duckG); hold = Math.max(hold, duckEnd - t); }
    duckG = g; duckEnd = t + hold;
    for (const p of [duck.gain]) { p.cancelScheduledValues(t); p.setTargetAtTime(g, t, 0.04); p.setTargetAtTime(1, t + hold, 0.35); }
  }

  // 持续声（引擎 / 滚动），各最多 4 路，抢占最安静的一路
  function loopBank(range, make, drive) {
    const slots = [];
    function free(s, tau) {
      const t = ctx.currentTime;
      s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(0, t, tau);
      for (const n of s.src) n.stop(t + tau * 6);
      setTimeoutSafe(() => s.pan.disconnect(), tau * 6000 + 60);
      slots.splice(slots.indexOf(s), 1);
    }
    return {
      slots,
      set(id, pos, a, b) {
        let s = null;
        for (let i = 0; i < slots.length; i++) if (slots[i].id === id) { s = slots[i]; break; }
        if (!pos) { if (s) free(s, 0.06); return; }
        const now = ctx.currentTime;
        if (s && now - s.at < 0.045 && now >= s.at) { s.seen = now; return; } // 参数 ~20Hz 更新足够平滑
        spatial(pos, range);
        const loud = sG, pan = sP;
        if (!s) {
          if (loud < 0.03) return;
          if (slots.length >= LOOPS) {
            let q = slots[0];
            for (let i = 1; i < slots.length; i++) if (slots[i].loud < q.loud) q = slots[i];
            if (loud < q.loud * 1.4 || now - q.born < 0.6) return;
            free(q, 0.05);
          }
          s = make(); s.id = id; s.born = now; s.g.gain.value = 0; s.g.connect(s.pan); s.pan.connect(sfx);
          for (const n of s.src) n.start(now, n.buffer ? Math.random() * n.buffer.duration : undefined);
          slots.push(s);
        }
        s.at = s.seen = now; s.loud = loud;
        if (s.pan.pan) s.pan.pan.setTargetAtTime(pan, now, 0.06);
        drive(s, now, loud, clamp(num(a, 0), 0, 1e3), clamp(num(b, 0), 0, 1));
      },
      reap(now) { for (let i = slots.length - 1; i >= 0; i--) if (now - slots[i].seen > 0.5) free(slots[i], 0.08); }, // 没人喂就自己熄火
      clear() { while (slots.length) free(slots[0], 0.05); },
    };
  }
  const setTimeoutSafe = (f, ms) => { if (typeof setTimeout === 'function') setTimeout(f, ms); };
  const loopSrc = (name) => { const s = ctx.createBufferSource(); s.buffer = k.buf(name); s.loop = true; return s; };
  const engines = loopBank(1, () => {
    const s = loopSrc('diesel'), lp = biq(k, 'lowpass', 500, 0.8), g = ctx.createGain(), w = ctx.createOscillator(), wg = G(0);
    w.type = 'triangle'; w.frequency.value = 260;
    s.connect(lp); lp.connect(g); w.connect(wg); wg.connect(g);
    s.playbackRate.value = 0.62 * rnd(0.97, 1.03);
    return { src: [s, w], g, lp, s, w, wg, pan: k.pan(0), tune: rnd(0.95, 1.06) };
  }, (s, t, loud, rpm, load) => {
    rpm = Math.min(1, rpm);
    s.s.playbackRate.setTargetAtTime((0.62 + rpm * 1.25 - load * 0.1) * s.tune, t, 0.09);
    s.lp.frequency.setTargetAtTime((330 + rpm * 900 + load * 1300) * (0.4 + 0.6 * loud), t, 0.08);
    s.w.frequency.setTargetAtTime((230 + rpm * 210 + load * 260) * s.tune, t, 0.07); // 液压泵的哼唧
    s.wg.gain.setTargetAtTime(load * 0.07 + rpm * 0.012, t, 0.08);
    s.g.gain.setTargetAtTime(loud * (0.055 + rpm * 0.055 + load * 0.045), t, 0.07);
  });
  const rolls = loopBank(1.3, () => {
    const s = loopSrc('rumble'), lp = biq(k, 'lowpass', 400, 1), g = ctx.createGain();
    s.connect(lp); lp.connect(g);
    return { src: [s], g, lp, s, pan: k.pan(0) };
  }, (s, t, loud, speed, weight) => {
    const v = clamp(speed / 14, 0, 1.3);
    s.s.playbackRate.setTargetAtTime((0.62 + v * 1.25) * (1.3 - weight * 0.6), t, 0.08);
    s.lp.frequency.setTargetAtTime((240 + v * 1500) * (1.25 - weight * 0.5) * (0.4 + 0.6 * loud), t, 0.08);
    s.g.gain.setTargetAtTime(speed < 0.25 ? 0 : loud * Math.min(1, 0.12 + v) * (0.28 + weight * 0.72) * 0.5, t, 0.07);
  });

  // 音乐：前瞻调度 + 交叉淡化
  let mood = null, cur = null;
  const dying = [], resumeAt = {};
  function setMusic(m) {
    m = typeof m === 'string' && Object.prototype.hasOwnProperty.call(SONGS, m) ? m : null;
    if (m === mood) return;
    const now = ctx.currentTime, urgent = m === 'fever' || m === 'boss';
    if (cur) {
      if (mood === 'dig') resumeAt.dig = cur.part + 1; // 回来时接着下一段，不总从头听
      cur.fade(0, m ? (urgent ? 0.12 : 0.35) : 0.5); dying.push({ p: cur, at: now + (m ? (urgent ? 1 : 2.4) : 3) });
      cur = null;
    }
    mood = m;
    if (m === 'title') for (const l of live) if (l.end - now > 1.5) stop(l, 0.2); // 回标题：掐掉还在响的长音
    if (!m) return;
    const song = compileSongs()[m];
    cur = createPlayer(k, song, music, mrevIn, now + (urgent ? 0.06 : dying.length ? 0.35 : 0.1), resumeAt[m] || 0);
    for (const n of [cur.out, cur.wet]) { n.gain.setValueAtTime(0, now); n.gain.linearRampToValueAtTime(song.vol * 0.8, now + (urgent ? 0.08 : dying.length ? 0.9 : 0.12)); }
  }
  const LOOKAHEAD = 0.28;
  function tick(horizon) {
    const now = ctx.currentTime;
    if (cur) cur.pump(horizon || now + LOOKAHEAD);
    for (let i = dying.length - 1; i >= 0; i--) if (now > dying[i].at) { dying[i].p.kill(); dying.splice(i, 1); }
    for (let i = live.length - 1; i >= 0; i--) if (now > live[i].end) { const l = live[i]; l.out.disconnect(); if (l.tail !== l.out) l.tail.disconnect(); if (l.w) l.w.disconnect(); live[i] = live[live.length - 1]; live.pop(); }
    engines.reap(now); rolls.reap(now);
  }

  return {
    ctx, play, tick,
    stop(name, tau = 0.08) { for (const l of live) if (l.name === name) stop(l, tau); },
    engine(id, pos, rpm, load) { engines.set(id, pos, rpm, load); },
    rolling(id, pos, speed, weight) { rolls.set(id, pos, speed, weight); },
    music: setMusic,
    listener(x, y, z, yaw) { lx = num(x, lx); ly = num(y, ly); lz = num(z, lz); yaw = num(yaw, 0); fx = Math.sin(yaw); fz = Math.cos(yaw); rx = -fz; rz = fx; },
    setVolume(v) { for (const n in vol) vol[n] = clamp(num(v[n], vol[n]), 0, 1); applyVol(); },
    setMuted(m) { muted = !!m; applyVol(); },
    setHidden(h) { hidden = !!h; if (h) { engines.clear(); rolls.clear(); } applyVol(h ? 0.03 : 0.12); },
    warm(i) { // 空闲时一点点预热样本，返回 false 表示完事
      if (!i--) { if (lazy) loadHall(); return true; }
      const list = ['gravel', 'white', 'pink', 'diesel', 'rumble', 'thud', 'block', 'pipe', 'kick', 'snare', 'hat', 'shaker', 'stomp', 'tom', 'clap', 'ohat', 'brush', 'cowbell', 'crash'];
      const zoned = []; for (const n of ['marimba', 'glock', 'uke', 'banjo', 'pizz']) for (let z = 60; z <= 90; z += 5) zoned.push([n, z]);
      if (i < list.length) k.buf(list[i]); else if (i - list.length < zoned.length) k.buf(...zoned[i - list.length]); else return false;
      return true;
    },
    get stats() { return { voices: live.length, engines: engines.slots.length, rolls: rolls.slots.length, mood, part: cur ? cur.part : -1, next: cur ? cur.next : 0 }; },
  };
}
export const SOUND_NAMES = Object.keys(SFX);
export const MOODS = Object.keys(SONGS);

// ───────────────────────── 单例 ─────────────────────────

let E = null, failed = false, wantMood = null, wantVol = null, isMuted = false, unlockedAt = 0, hideTimer = 0;
// 刚解锁的一瞬间 context 还没 running，也放行；之后被系统挂起时丢弃，避免恢复时一起炸响
const ready = () => E !== null && (E.ctx.state === 'running' || performance.now() - unlockedAt < 700);
const wake = () => { const c = E.ctx; if (c.state !== 'running' && c.state !== 'closed') { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } };

function onVisibility() {
  clearTimeout(hideTimer);
  if (document.hidden) { // 切走：淡出后挂起，时钟冻结，回来接着原位播
    E.setHidden(true);
    hideTimer = setTimeout(() => { if (document.hidden && E.ctx.state === 'running') E.ctx.suspend().catch(() => {}); }, 220);
  } else { wake(); E.setHidden(false); }
}

export const audio = {
  unlock() {
    if (failed) return;
    if (E) { if (!document.hidden) wake(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC({ latencyHint: 'interactive' });
      E = createAudioEngine(ctx, true);
      unlockedAt = performance.now();
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); // iOS 需要在手势里真的响一声
      wake();
      if (wantVol) E.setVolume(wantVol);
      if (isMuted) E.setMuted(true);
      setTimeout(() => { E.music(wantMood); E.tick(); }, 20); // 别让首次点击卡顿
      setInterval(() => { if (E.ctx.state === 'running') E.tick(); }, 50);
      document.addEventListener('visibilitychange', onVisibility);
      let i = 0;
      const warm = () => { if (E.warm(i++)) setTimeout(warm, 30); };
      setTimeout(warm, 80);
    } catch { failed = true; E = null; }
  },
  setVolume(v) {
    if (!v) return;
    wantVol = Object.assign(wantVol || {}, v);
    if (E) E.setVolume(v);
  },
  get muted() { return isMuted; },
  set muted(m) { isMuted = !!m; if (E) E.setMuted(isMuted); },
  listener(x, y, z, yaw) { if (E) E.listener(x, y, z, yaw); },
  play(name, pos, opts) { if (ready()) E.play(name, pos, opts); },
  stop(name) { if (E) E.stop(name); }, // 提前掐掉某个长音（inhale / siren / fuse）
  engine(id, pos, rpm, load) { if (E && E.ctx.state === 'running') E.engine(id, pos, rpm, load); },
  rolling(id, pos, speed, weight) { if (E && E.ctx.state === 'running') E.rolling(id, pos, speed, weight); },
  // 解锁前调用会记住，解锁后自动开始
  music(mood) { wantMood = mood; if (E) E.music(mood); },
  get stats() { return E ? E.stats : null; },
};
