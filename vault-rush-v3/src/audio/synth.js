// 乐器库：每件乐器按几个半音采一个样（现算现用、全局缓存），演奏时只用 BufferSource 变调。
// 口哨是唯一的实时乐器：需要滑音和呼吸般的颤音。
import { makeRng } from '../core/util.js';
import {
  SR, mtof, buf, perc, hump, slide, SVF, filt, peak, ring, hiss, tone, pluck,
  drive, dc, fade, add, room, level, trim,
} from './dsp.js';

const TAU = Math.PI * 2;

/** 铜管一支：带限锯齿 + 随力度打开的低通，起音有滑入和唇颤 */
function horn(f, dur, rng, { open = 3400, close = 1500, atk = 0.03, scoop = 0.045, vib = 0.004, fall = 0, players = 3, swell = 0 }) {
  const out = buf(dur), F1 = new SVF(600, 0.8), F2 = new SVF(600, 0.7);
  const V = Array.from({ length: players }, (_, i) => ({
    p: rng(), det: 1 + (i - (players - 1) / 2) * 0.0042 + (rng() - 0.5) * 0.001, dly: i * 0.007 * rng(), vr: 4.7 + rng() * 0.9, vp: rng() * TAU,
  }));
  const bright = Math.min(1.5, Math.max(0.7, (f / 330) ** 0.4));
  let nz = 0, body = 1;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, ctl = (i & 15) === 0;
    let x = 0;
    for (const v of V) {
      const tt = t - v.dly; if (tt < 0) continue;
      if (ctl || !v.dt) { // 音高按控制率更新，省一大半三角函数
        const sc = 1 - scoop * Math.exp(-tt / 0.022), fl = fall && tt > dur * 0.35 ? 2 ** (-(((tt - dur * 0.35) / (dur * 0.65)) ** 1.6) * fall / 12) : 1;
        v.dt = (f * v.det * sc * fl * (1 + vib * Math.min(1, Math.max(0, (tt - 0.28) * 3)) * Math.sin(TAU * v.vr * t + v.vp))) / SR;
      }
      const dt = v.dt;
      let s = 2 * v.p - 1;
      if (v.p < dt) { const q = v.p / dt; s -= q + q - q * q - 1; } else if (v.p > 1 - dt) { const q = (v.p - 1) / dt; s -= q * q + q + q + 1; }
      x += s; v.p += dt; if (v.p >= 1) v.p -= 1;
    }
    const a = t < atk ? t / atk : 1;
    if (ctl) {
      body = swell ? 0.62 + 0.38 * Math.min(1, t / swell) : 0.74 + 0.26 * Math.exp(-Math.max(0, t - atk) / 0.09);
      const fc = bright * (close * 0.35 + (open - close * 0.35) * a * Math.exp(-Math.max(0, t - atk) / (swell ? 9 : 0.13)) + close * 0.65 * a * (swell ? Math.min(1, t / swell) : 1));
      F1.set(Math.max(200, fc), 0.95); F2.set(Math.max(200, fc * 1.35), 0.6);
    }
    nz += ((rng() * 2 - 1) - nz) * 0.5;
    out[i] = F2.lp(F1.lp(x / players + (t < 0.12 ? nz * 0.35 * Math.exp(-t / 0.02) : 0))) * a * a * body;
  }
  peak(out, 1250 * Math.sqrt(bright), 1.1, 1.55);
  filt(out, 'hp', Math.min(160, f * 0.7), 0.7);
  return fade(drive(out, 1.5, 0.12), 0.001, fall ? 0.12 : 0.04);
}

/** 拨弦乐器共用的琴身共鸣 */
const body = (x, modes) => { for (const [f, q, g] of modes) peak(x, f, q, g); return x; };

/**
 * 乐器表：lo/hi 音域、step 采样间隔（半音）、lv 响度、rel 松音时间常数、gen(频率, rng)
 */
export const INST = {
  // 70 年代平卷弦电贝斯：指弹、圆润，留足 200~800Hz 让小喇叭也听得见
  bass: { lo: 26, hi: 52, step: 3, lv: -17, rel: 0.022, gen: (f, r) => {
    const x = pluck(f, 1.5, { t60: 2.6, damp: 0.62, pos: 0.14, bright: 0.52, nz: 0.18, rng: r });
    filt(x, 'lp', 2300, 0.6); peak(x, 720, 0.9, 1.9);
    tone(x, 0, 0.9, { f, env: perc(0.006, 1.1), g: 0.2 });
    hiss(x, 0, 0.03, { f: 1500, q: 0.8, env: perc(0.001, 0.024), g: 0.1, rng: r });
    return fade(drive(x, 1.7, 0.1), 0.0015, 0.2);
  } },
  // 低音提琴：木头味重，音头"嘣"，尾音短
  upright: { lo: 26, hi: 52, step: 3, lv: -17, rel: 0.04, gen: (f, r) => {
    const x = pluck(f, 1.15, { t60: 1.25, damp: 0.8, pos: 0.2, bright: 0.34, nz: 0.25, rng: r });
    body(x, [[105, 3, 1.5], [215, 3, 1.7], [520, 1.4, 1.8]]);
    ring(x, 0, [[96, 0.16, 0.09], [188, 0.12, 0.07]], 1, 0.002);
    hiss(x, 0, 0.05, { f: 900, q: 0.8, env: perc(0.002, 0.04), g: 0.09, rng: r });
    return fade(drive(x, 1.5, 0.08), 0.002, 0.25);
  } },
  // 颤音琴：1:4:10 泛音列，软槌
  vibes: { lo: 53, hi: 91, step: 4, lv: -20, rel: 0.14, gen: (f, r) => {
    const x = buf(2.3);
    ring(x, 0, [[f, 1, 3.2], [f * 1.0013, 0.25, 2.4], [f * 3.99, 0.26, 0.75], [f * 10.05, 0.05, 0.12], [f * 2.02, 0.04, 0.5]], 0.5, 0.0012);
    hiss(x, 0, 0.02, { f: 1800, q: 0.8, env: perc(0.001, 0.014), g: 0.07, rng: r });
    return fade(x, 0.0005, 0.7);
  } },
  // 电钢琴：调频音叉 + 一点点过载的"吠"
  rhodes: { lo: 41, hi: 84, step: 4, lv: -20, rel: 0.09, gen: (f) => {
    const x = buf(2.1), w = (TAU * f) / SR, soft = Math.min(1, 520 / f + 0.25);
    let e = 1, mi = 1.15; const ek = Math.exp(-1 / (0.95 * SR)), mk = Math.exp(-1 / (0.28 * SR));
    for (let i = 0; i < x.length; i++, e *= ek, mi *= mk) {
      const t = i / SR, a = t < 0.02 ? 1 - Math.exp(-t / 0.0014) : 1, m = (mi + 0.28) * soft;
      const tine = t < 0.3 ? Math.sin(w * 7 * i) * 0.16 * Math.exp(-t / 0.045) * soft : 0;
      const s = Math.sin(w * i + m * Math.sin(w * i) + tine);
      x[i] = (s + 0.22 * s * s) * e * a;
    }
    return fade(dc(drive(x, 1.25)), 0.0005, 0.6);
  } },
  // 电吉他（清音单线圈），哇音效果在音轨总线上做
  guitar: { lo: 52, hi: 84, step: 4, lv: -20, rel: 0.018, gen: (f, r) => {
    const x = pluck(f, 0.95, { t60: 1.5, damp: 0.34, pos: 0.1, bright: 0.86, nz: 0.35, rng: r });
    filt(x, 'hp', 180, 0.7); peak(x, 2100, 0.9, 1.7);
    return fade(filt(drive(x, 1.8, 0.08), 'lp', 5600, 0.6), 0.0006, 0.2);
  } },
  // 克拉维琴：追车段落的低音连复段，硬而短
  clav: { lo: 36, hi: 72, step: 4, lv: -20, rel: 0.012, gen: (f, r) => {
    const x = pluck(f, 0.7, { t60: 1.1, damp: 0.26, pos: 0.07, bright: 0.93, nz: 0.12, rng: r });
    filt(x, 'hp', 150, 0.7); peak(x, 1500, 0.8, 1.8);
    return fade(filt(drive(x, 2.2, 0.15), 'lp', 5200, 0.7), 0.0006, 0.15);
  } },
  // 弦乐拨奏：踮脚尖的主角
  pizz: { lo: 43, hi: 88, step: 3, lv: -19, rel: 0.07, gen: (f, r) => {
    const x = pluck(f, 0.62, { t60: 0.52, damp: 0.56, pos: 0.16, bright: 0.62, nz: 0.28, rng: r });
    body(x, [[280, 2.2, 1.8], [470, 2.4, 1.6], [1050, 1.6, 1.4]]);
    ring(x, 0, [[255, 0.1, 0.06], [432, 0.07, 0.05]], 1, 0.001);
    return fade(filt(x, 'lp', 4600, 0.6), 0.0008, 0.12);
  } },
  // 铜管组：stab 短促刺音，brass 长音渐强，fall 甩落
  stab: { lo: 50, hi: 86, step: 3, lv: -17, rel: 0.045, gen: (f, r) => horn(f, 0.5, r, { open: 4300, close: 1700, atk: 0.016 }) },
  brass: { lo: 46, hi: 86, step: 4, lv: -18, rel: 0.06, gen: (f, r) => horn(f, 1.7, r, { open: 3600, close: 2100, atk: 0.026, vib: 0.005 }) },
  swell: { lo: 46, hi: 86, step: 5, lv: -18, rel: 0.06, gen: (f, r) => horn(f, 1.9, r, { open: 1300, close: 3400, atk: 0.07, swell: 1.5, vib: 0.004 }) },
  fall: { lo: 55, hi: 86, step: 5, lv: -17, rel: 0.06, gen: (f, r) => horn(f, 0.75, r, { open: 4300, close: 2200, atk: 0.016, fall: 9 }) },
  // 弱音小号：慵懒、鼻音、带一点沙
  mute: { lo: 55, hi: 88, step: 4, lv: -21, rel: 0.06, gen: (f, r) => {
    const x = horn(f, 1.6, r, { open: 5200, close: 4200, atk: 0.028, players: 1, vib: 0.009, scoop: 0.03 });
    filt(x, 'hp', 520, 0.7); peak(x, 1650, 2.2, 3); filt(x, 'lp', 4200, 0.8);
    return fade(x, 0.001, 0.25);
  } },
  // 长笛：气声明显，延后颤音
  flute: { lo: 60, hi: 93, step: 4, lv: -21, rel: 0.06, gen: (f, r) => {
    const x = buf(1.7); let p = 0; const bn = new SVF(f * 1.02, 5), hn = new SVF(3600, 0.8);
    for (let i = 0; i < x.length; i++) {
      const t = i / SR, v = Math.min(1, Math.max(0, (t - 0.22) * 2.6)) * Math.sin(TAU * 5.1 * t);
      p += (f * (1 + 0.0055 * v - 0.02 * Math.exp(-t / 0.02))) / SR; if (p >= 1) p -= 1;
      const a = TAU * p, n = r() * 2 - 1, on = 1 - Math.exp(-t / 0.03);
      const s = Math.sin(a) + 0.34 * Math.sin(2 * a) * (0.8 + 0.4 * v) + 0.13 * Math.sin(3 * a) + 0.04 * Math.sin(4 * a);
      x[i] = s * on * (0.86 + 0.14 * v) + bn.bp(n) * 0.5 * on + hn.bp(n) * (0.05 + 0.4 * Math.exp(-t / 0.02));
    }
    return fade(x, 0.003, 0.25);
  } },
  // 弦乐群：六把琴各自走调一点点，合起来就是"电影感"
  strings: { lo: 55, hi: 96, step: 5, lv: -22, rel: 0.13, gen: (f, r) => {
    const x = buf(3.1), V = Array.from({ length: 6 }, () => ({ p: r(), d: 1 + (r() - 0.5) * 0.013, w: 4.6 + r() * 1.6, h: r() * TAU }));
    for (let i = 0; i < x.length; i++) {
      const t = i / SR, ctl = (i & 31) === 0; let s = 0;
      for (const v of V) {
        if (ctl) v.dt = (f * v.d * (1 + 0.0042 * Math.sin(TAU * v.w * t + v.h))) / SR;
        const dt = v.dt;
        let y = 2 * v.p - 1;
        if (v.p < dt) { const q = v.p / dt; y -= q + q - q * q - 1; } else if (v.p > 1 - dt) { const q = (v.p - 1) / dt; y -= q * q + q + q + 1; }
        s += y; v.p += dt; if (v.p >= 1) v.p -= 1;
      }
      x[i] = (s / 6) * (t < 0.4 ? 1 - Math.exp(-t / 0.055) : 1);
    }
    filt(x, 'hp', Math.max(180, f * 0.8), 0.7); filt(x, 'lp', Math.min(5200, 1500 + f * 3), 0.6); peak(x, 1100, 1, 1.3);
    return fade(x, 0.002, 0.5);
  } },
};

// ---------- 鼓组 ----------
const JINGLE = [[5210, 0.5, 0.16], [6420, 0.6, 0.13], [7350, 0.5, 0.11], [8190, 0.35, 0.1], [9640, 0.25, 0.08]];
const cym = (x, t, g, d, r, lo = 5200) => { // 镲片：不谐和方波簇 + 噪声
  const y = buf(x.length / SR - t);
  for (const f of [317, 465.5, 540, 622.4, 791, 1047]) tone(y, 0, d * 1.1, { f: f * 1.62, wave: 'sqr', env: perc(0.0008, d), g: 0.13, phase: r() });
  hiss(y, 0, d * 1.1, { f: 8200, q: 0.5, env: perc(0.0008, d * 0.9), g: 0.75, rng: r });
  filt(y, 'hp', lo, 0.8); filt(y, 'lp', 11500, 0.6);
  return add(x, y, t, g);
};
const conga = (f, d, slap, g = 1) => (r) => {
  const x = buf(0.42);
  tone(x, 0, 0.4, { f: slide(f * 1.14, f, 0.018), env: perc(0.0012, d), g });
  ring(x, 0, [[f * 1.58, 0.3 * g, d * 0.45], [f * 2.28, 0.18 * g, d * 0.3], [f * 3.3, 0.1, 0.05]], 1, 0.0008);
  hiss(x, 0, 0.06, { f: 1700, q: 0.8, env: perc(0.0006, 0.018 + slap * 0.02), g: 0.25 + slap * 0.8, rng: r });
  if (slap) ring(x, 0, [[980, 0.3, 0.05], [1530, 0.24, 0.035]], slap, 0.0005);
  return fade(x, 0.0003, 0.05);
};
/** 打击乐：n 为轮换变体数，lv 为响度 */
export const DRUM = {
  kick: { n: 1, lv: -15, gen: (r) => {
    const x = buf(0.36);
    tone(x, 0, 0.35, { f: (t) => 51 + 82 * Math.exp(-t / 0.022) + 60 * Math.exp(-t / 0.005), env: perc(0.0015, 0.34), g: 0.95 });
    ring(x, 0, [[168, 0.22, 0.07], [1150, 0.1, 0.014]], 1, 0.0008);
    hiss(x, 0, 0.02, { f: 1900, q: 0.7, env: perc(0.0006, 0.012), g: 0.28, rng: r });
    return fade(drive(x, 1.9), 0.0008, 0.05);
  } },
  snare: { n: 2, lv: -15, gen: (r) => {
    const x = buf(0.28);
    tone(x, 0, 0.16, { f: slide(232, 186, 0.014), env: perc(0.0008, 0.13), g: 0.62 });
    ring(x, 0, [[332, 0.3, 0.09], [478, 0.12, 0.06]], 1, 0.0006);
    hiss(x, 0, 0.26, { f: 3300, q: 0.55, env: perc(0.0008, 0.19), g: 0.85, rng: r });
    hiss(x, 0, 0.03, { f: 5200, q: 0.8, env: perc(0.0004, 0.018), g: 0.45, rng: r });
    return fade(drive(filt(x, 'lp', 8200, 0.6), 1.6), 0.0004, 0.04);
  } },
  ghost: { n: 3, lv: -26, gen: (r) => {
    const x = buf(0.13);
    tone(x, 0, 0.08, { f: 192, env: perc(0.0015, 0.06), g: 0.3 });
    hiss(x, 0, 0.12, { f: 2600 + r() * 500, q: 0.7, env: perc(0.002, 0.075), g: 0.6, rng: r });
    return fade(filt(x, 'lp', 6000), 0.0006, 0.03);
  } },
  rim: { n: 1, lv: -21, gen: (r) => {
    const x = buf(0.16);
    ring(x, 0, [[432, 0.5, 0.05], [1720, 0.55, 0.045], [2480, 0.25, 0.025]], 1, 0.0003);
    hiss(x, 0, 0.012, { f: 3000, env: perc(0.0003, 0.008), g: 0.3, rng: r });
    return room(x, 0.25);
  } },
  hat: { n: 3, lv: -28, gen: (r) => fade(cym(buf(0.1), 0, 1, 0.05 + r() * 0.012, r, 6200), 0.0004, 0.02) },
  ohat: { n: 1, lv: -26, gen: (r) => fade(cym(buf(0.36), 0, 1, 0.36, r, 5600), 0.0004, 0.08) },
  foot: { n: 1, lv: -29, gen: (r) => { const x = buf(0.12); cym(x, 0.004, 1, 0.075, r, 4200); return fade(filt(x, 'lp', 7000), 0.004, 0.03); } },
  ride: { n: 2, lv: -26, gen: (r) => {
    const x = buf(0.8);
    ring(x, 0, [[2870, 0.22, 0.5], [3790, 0.18, 0.42], [4630, 0.16, 0.4], [5480, 0.12, 0.3], [1180, 0.05, 0.3]], 1, 0.0004);
    cym(x, 0, 0.42, 0.75, r, 4600);
    return fade(x, 0.0004, 0.2);
  } },
  crash: { n: 1, lv: -20, gen: (r) => {
    const x = buf(1.7);
    cym(x, 0, 0.9, 1.7, r, 2600);
    hiss(x, 0, 1.6, { f: 4200, q: 0.5, env: perc(0.003, 1.2), g: 0.4, rng: r });
    return fade(filt(x, 'lp', 9000, 0.6), 0.0008, 0.5);
  } },
  tap: { n: 3, lv: -24, gen: (r) => { // 鼓刷轻拍
    const x = buf(0.2);
    hiss(x, 0, 0.18, { f: 2900 + r() * 400, q: 0.55, env: perc(0.003, 0.12), g: 0.7, rng: r, rough: 0.3 });
    tone(x, 0, 0.07, { f: 205, env: perc(0.002, 0.06), g: 0.22 });
    return fade(filt(x, 'lp', 7000), 0.001, 0.03);
  } },
  swirl: { n: 2, lv: -32, gen: (r) => { // 鼓刷画圈
    const x = buf(0.5);
    hiss(x, 0, 0.5, { f: (t) => 2300 + 1500 * Math.sin(Math.PI * t * 2), q: 0.6, env: hump(0.2, 0.02, 0.27), g: 0.6, rng: r, rough: 0.35 });
    return x;
  } },
  snap: { n: 2, lv: -23, gen: (r) => { // 响指
    const x = buf(0.2), f = 1900 + r() * 250;
    hiss(x, 0, 0.012, { f: 2600, q: 0.8, env: perc(0.0006, 0.008), g: 0.4, rng: r });
    ring(x, 0.011, [[f, 0.7, 0.045], [f * 1.42, 0.4, 0.03], [f * 0.62, 0.3, 0.04]], 1, 0.0005);
    hiss(x, 0.011, 0.05, { f: 2300, q: 0.9, env: perc(0.0006, 0.035), g: 0.8, rng: r });
    return fade(room(x, 0.55, 1.1), 0.0004, 0.03);
  } },
  conga: { n: 2, lv: -20, gen: conga(212, 0.3, 0) },
  slap: { n: 2, lv: -20, gen: conga(238, 0.12, 0.8, 0.5) },
  tumba: { n: 1, lv: -19, gen: conga(148, 0.36, 0) },
  bongo: { n: 2, lv: -21, gen: conga(402, 0.14, 0.15, 0.8) },
  shaker: { n: 3, lv: -31, gen: (r) => { const x = buf(0.1); hiss(x, 0, 0.09, { f: 6000, q: 0.7, env: hump(0.028, 0.004, 0.05), g: 0.6, rng: r, rough: 0.4 }); return x; } },
  tamb: { n: 2, lv: -28, gen: (r) => {
    const x = buf(0.24);
    for (const d of [0, 0.007, 0.019]) ring(x, d * (0.7 + r() * 0.6), JINGLE.map(([f, a, t]) => [f * (0.97 + r() * 0.06), a, t]), 0.4, 0.0006);
    hiss(x, 0, 0.12, { f: 7200, q: 0.8, env: perc(0.001, 0.09), g: 0.4, rng: r });
    return fade(filt(x, 'lp', 9500), 0.0004, 0.04);
  } },
  cowbell: { n: 1, lv: -24, gen: () => { const x = buf(0.3); tone(x, 0, 0.3, { f: 562, wave: 'sqr', env: perc(0.0008, 0.2), g: 0.4 }); tone(x, 0, 0.3, { f: 845, wave: 'sqr', env: perc(0.0008, 0.24), g: 0.4 }); return fade(filt(x, 'bp', 1300, 0.9), 0.0006, 0.05); } },
  // 颤响器：劫匪片招牌的"咔啦啦啦"
  vibra: { n: 1, lv: -21, gen: (r) => {
    const x = buf(1.25);
    ring(x, 0, [[640, 0.3, 0.08], [2480, 0.5, 0.05]], 1, 0.0004);
    for (let t = 0.012, k = 0; t < 1.1; t += 0.026 + 0.0035 * r(), k++) {
      const g = Math.exp(-t * 3) * (0.8 + r() * 0.3);
      ring(x, t, [[2480, 0.6, 0.024], [3350, 0.35, 0.018], [1240, 0.25, 0.02]], g, 0.0006);
      hiss(x, t, 0.014, { f: 2700, q: 1, env: perc(0.0008, 0.011), g: g * 0.5, rng: r });
    }
    return fade(room(x, 0.3), 0.0004, 0.15);
  } },
  tom: { n: 1, lv: -17, gen: (r) => {
    const x = buf(0.5);
    tone(x, 0, 0.48, { f: slide(165, 104, 0.03), env: perc(0.0012, 0.42), g: 0.9 });
    ring(x, 0, [[238, 0.25, 0.12]], 1, 0.0008);
    hiss(x, 0, 0.04, { f: 1500, env: perc(0.0008, 0.028), g: 0.35, rng: r });
    return fade(drive(x, 1.4), 0.0006, 0.08);
  } },
  timp: { n: 1, lv: -17, gen: (r) => { // 定音鼓 D2
    const x = buf(1.5), f = mtof(38);
    ring(x, 0, [[f, 0.6, 1.5], [f * 1.5, 0.55, 1.2], [f * 1.99, 0.32, 0.9], [f * 2.44, 0.2, 0.6], [f * 2.9, 0.12, 0.4]], 1, 0.0025);
    hiss(x, 0, 0.09, { f: 320, q: 0.6, env: perc(0.002, 0.07), g: 0.7, rng: r });
    return fade(x, 0.001, 0.4);
  } },
  chk: { n: 3, lv: -24, gen: (r) => { // 吉他闷音扫弦，配合哇音
    const x = buf(0.075);
    for (let s = 0; s < 4; s++) {
      const y = pluck(196 * (1 + s * 0.36), 0.06, { t60: 0.035, damp: 0.35, pos: 0.08, bright: 0.9, nz: 0.9, rng: r });
      add(x, y, s * 0.0028, 0.6);
    }
    hiss(x, 0, 0.05, { f: 2400, q: 0.6, env: perc(0.001, 0.035), g: 0.25, rng: r });
    return fade(filt(x, 'hp', 260), 0.0004, 0.015);
  } },
  crackle: { n: 3, lv: -40, gen: (r) => { // 黑胶炒豆，极轻
    const x = buf(0.7);
    for (let i = 0; i < 6; i++) ring(x, r() * 0.62, [[1400 + r() * 3000, 0.3 + r() * 0.6, 0.004]], 1, 0.0002);
    hiss(x, 0, 0.7, { f: 3000, q: 0.4, env: hump(0.1, 0.4, 0.18), g: 0.012, rng: r });
    return x;
  } },
};

// ---------- 采样缓存 ----------
const raw = new Map(), bufs = new Map();
const seedOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** 取原始采样（Float32Array）。name 为乐器或鼓件；k 为音高（乐器）或变体号（鼓） */
export function rawSample(name, k) {
  const key = name + ':' + k;
  let x = raw.get(key);
  if (!x) {
    const I = INST[name], rng = makeRng(seedOf(key));
    x = I ? level(trim(I.gen(mtof(k), rng)), I.lv, 0.95) : level(trim(DRUM[name].gen(rng)), DRUM[name].lv, 0.95);
    raw.set(key, x);
  }
  return x;
}
export function toBuffer(x) {
  const b = new AudioBuffer({ length: x.length, numberOfChannels: 1, sampleRate: SR });
  b.copyToChannel(x, 0);
  return b;
}
const sample = (name, k) => {
  const key = name + ':' + k;
  let b = bufs.get(key);
  if (!b) { b = toBuffer(rawSample(name, k)); bufs.set(key, b); raw.delete(key); }
  return b;
};
export const nearest = (name, midi) => {
  const I = INST[name], m = Math.min(I.hi, Math.max(I.lo, midi));
  return I.lo + Math.round((m - I.lo) / I.step) * I.step;
};
/** 预热：提前合成一个采样 */
export const warm = (name, k) => { if (!bufs.has(name + ':' + k)) sample(name, k); };
export const isWarm = (name, k) => bufs.has(name + ':' + k);
/** 收下后台线程合成好的采样 */
export const putSample = (name, k, x) => { bufs.set(name + ':' + k, toBuffer(x)); };
/** 后台线程还在合成时置为 true：没准备好的音先略过，不在主线程上硬算 */
export const LAZY = { on: false };

// ---------- 演奏 ----------
export const VOICES = { live: 0, nodes: 0 }; // 活跃声部计数，测试泄漏用
// 有些声源断开输出后，浏览器会在 ended 事件送达前就收走包装对象。按声音自己的时钟兜底，后台挂起不误杀。
const pending = new WeakMap();
export function untilEnd(src, end, close) {
  const ctx = src.context;
  let playing = pending.get(ctx); if (!playing) pending.set(ctx, playing = new Map());
  playing.set(src, end);
  src.onended = () => { if (!playing.delete(src)) return; src.onended = null; close(); };
}
export function sweep(ctx) {
  const list = pending.get(ctx); if (!list) return;
  const now = ctx.currentTime; list.forEach((end,src) => { if (now > end) src.onended?.(); });
}
export function track(src, end, ...nodes) {
  VOICES.live++; VOICES.nodes += nodes.length + 1;
  untilEnd(src, end, () => { VOICES.live--; VOICES.nodes -= nodes.length + 1; src.disconnect(); for (const n of nodes) n.disconnect(); });
}

/** 演奏一个音。dur 秒，vel 0~1；midi 可为小数 */
export function playNote(ctx, dest, name, t, midi, dur, vel, opt) {
  if (name === 'whistle') return whistle(ctx, dest, t, midi, dur, vel, opt?.from);
  const I = INST[name], k = nearest(name, midi); if (LAZY.on && !isWarm(name, k)) return;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = sample(name, k);
  const rate = 2 ** ((midi - k) / 12), natural = src.buffer.duration / rate;
  src.playbackRate.value = rate;
  g.gain.value = vel;
  src.connect(g).connect(dest);
  src.start(t);
  if (dur < natural) { g.gain.setValueAtTime(vel, t + dur); g.gain.setTargetAtTime(0, t + dur, I.rel); src.stop(t + dur + I.rel * 7); }
  track(src, t + Math.min(natural, dur + I.rel * 7), g);
}
export function playDrum(ctx, dest, name, t, vel, i = 0, rate = 1) {
  const D = DRUM[name]; if (LAZY.on && !isWarm(name, i % D.n)) return;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = sample(name, i % D.n);
  src.playbackRate.value = rate;
  g.gain.value = vel;
  src.connect(g).connect(dest);
  src.start(t);
  track(src, t + src.buffer.duration / rate, g);
}

let breath = null;
const breathBuf = () => { // 口哨的气声：一段循环噪声
  if (!breath) { const x = buf(1.1), r = makeRng(77); for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1; breath = toBuffer(x); }
  return breath;
};
const waves = new WeakMap();
/** 口哨：近似正弦，从上一个音滑入，长音后半段慢慢颤起来 */
function whistle(ctx, dest, t, midi, dur, vel, from) {
  const f = mtof(midi), o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), ld = ctx.createGain();
  let w = waves.get(ctx);
  if (!w) waves.set(ctx, (w = ctx.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, 0.055, 0.02, 0.006]))));
  o.setPeriodicWave(w);
  const f0 = from ? mtof(from) : f * 0.93, end = t + dur;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f, t + (from ? 0.075 : 0.06));
  lfo.frequency.value = 5.3;
  ld.gain.setValueAtTime(0, t);
  ld.gain.setValueAtTime(0, t + 0.2);
  ld.gain.linearRampToValueAtTime(f * 0.011, t + 0.55);
  lfo.connect(ld).connect(o.frequency);
  const v = vel * 0.3;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.045);
  g.gain.setTargetAtTime(v * 0.82, t + 0.06, 0.25);
  g.gain.setTargetAtTime(0, end, 0.035);
  const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
  n.buffer = breathBuf(); n.loop = true;
  bp.type = 'bandpass'; bp.frequency.value = f * 1.02; bp.Q.value = 5; ng.gain.value = 0.22;
  n.connect(bp).connect(ng).connect(g);
  o.connect(g).connect(dest);
  const stop = end + 0.25;
  o.start(t); lfo.start(t); n.start(t, (midi * 0.37) % 1);
  o.stop(stop); lfo.stop(stop); n.stop(stop);
  track(o, stop, g, lfo, ld, n, bp, ng);
}
