// 第一片海的戏要用、柜子里又没有的几件：浪墙在滚、滋啦、贝币、快门、四样新家伙各响一声。由 sound-bank 一起做好，叫法跟别的件一样。
// 规矩照旧：全是短响和水声，没有一根长音，没有滑着走的调子，也不带鼓似的低频。「轰」靠的是两三百赫兹那一团，平板的小喇叭才放得出来。
import { Rand, Svf, TAU, bubbles, buf, burst, drive, fades, filt, grains, level, modes, wrap } from '../../src/audio/dsp/core';

const R = 24000;
const one = (o: Float32Array, pk: number, win = 0.1, cut = 150) => { filt(o, 'hp', cut, R); fades(o, R, 0.001, 0.03); level([o], R, pk, 0.95, win); return o; };
const loop = (o: Float32Array, n: number, pk: number, cut = 140) => { filt(o, 'hp', cut, R); const x = wrap(o, n); level([x], R, pk, 0.95, 1); return x; };
/** 贝币碰贝币：硬壳，十几毫秒就没。没有金属那种嗡嗡的尾巴 */
const shell = (o: Float32Array, t: number, k: number, a: number, seed: number) => { modes(o, R, t, [[k, a, 0.016], [k * 1.93, a * 0.65, 0.011], [k * 3.1, a * 0.4, 0.007], [k * 0.55, a * 0.35, 0.014]]); burst(o, R, { t, dur: 0.004, f0: 4200, q: 0.5, amp: a * 0.6, a: 0.05, k: 5, seed }); };
/** 大马达点一下火 */
const fire = (o: Float32Array, t: number, a: number, r: Rand) => { const j = 1 + 0.05 * r.bi(); modes(o, R, t, [[118 * j, 0.55, 0.045], [205 * j, 1, 0.038], [395 * j, 0.9, 0.022], [830 * j, 0.55, 0.012], [1900 * j, 0.3, 0.006]], a); burst(o, R, { t, dur: 0.018, f0: 1500, q: 0.6, amp: 0.55 * a, a: 0.03, k: 4, seed: 900 + Math.floor(t * 997) }); };

export const LOOP1 = {
  /** 守在原地的浪墙：水一直在翻，忽厚忽薄没个准，听不出拍子。第二道浪放慢了用，就更沉 */
  roll() {
    const n = Math.floor(R * 5.3), o = new Float32Array(n + 12000), r = new Rand(611), a = new Svf(R), b = new Svf(R); let e = 0.6, to = 1, w = 0.4, wt = 0.8, left = 0, lw = 0;
    for (let i = 0; i < o.length; i++) { if (--left < 0) { left = R * r.range(0.3, 1.1); to = r.range(0.35, 1); } if (--lw < 0) { lw = R * r.range(0.12, 0.5); wt = r.range(0.1, 1); } e += (to - e) * 1.6e-4; w += (wt - w) * 3.5e-4; if ((i & 31) === 0) { a.set(300 + 320 * e, 0.5); b.set(1300 + 1500 * w, 0.5); } a.p(r.bi()); b.p(r.bi()); o[i] = a.lp * (0.7 + 0.8 * e) + b.bp * 0.55 * (0.25 + w * w); }
    bubbles(o, R, { dur: 5.7, n: 210, f: [300, 1900], amp: 0.3, seed: 613, early: 1 }); return loop(o, n, -20);
  },
  /** 油在滋啦：细细密密的小炸点，底下垫一层沙沙的热气 */
  sizz() { const n = Math.floor(R * 2.3), o = new Float32Array(n + 4800), r = new Rand(621), v = new Svf(R), w = new Svf(R).set(7200, 0.6); let e = 0, h = 0.5, to = 0.8; for (let i = 0; i < o.length; i++) { if (r.uni() < 0.011) e += r.uni() ** 4 * 2.4; e *= 0.994; if (r.uni() < 3e-4) to = r.range(0.3, 1); h += (to - h) * 6e-4; if ((i & 63) === 0) v.set(3600 + 900 * h, 0.7); const x = r.bi(); v.p(x * e); w.p(x); o[i] = v.bp * 1.5 + w.bp * 0.22 * h; } return loop(o, n, -21, 900); },
  /** 一把一把的贝币往罐子里灌。要灌多久放多久 */
  shells() { const n = Math.floor(R * 1.7), o = new Float32Array(n + 4800), r = new Rand(631); for (let i = 0; i < 74; i++) shell(o, (i + r.uni()) / 74 * 1.88, r.range(1150, 2900), r.range(0.3, 1), 640 + i); burst(o, R, { dur: 1.88, f0: 1700, q: 0.5, amp: 0.1, a: 0.02, k: 0.1, seed: 633 }); return loop(o, n, -19, 400); },
};
export const SHOT1 = {
  /** 落进罐子的最后几枚 */
  shell() { const o = buf(0.12, R); shell(o, 0.001, 1750, 1, 641); return one(o, -19, 0.03, 300); },
  /** 老相机：咔——嚓。帘子弹开、合上，各一小块铁片 */
  shutter() { const o = buf(0.24, R), r = new Rand(643); modes(o, R, 0.001, [[1180, 0.5, 0.02], [2250, 0.9, 0.013], [3900, 0.8, 0.009], [6100, 0.5, 0.005]]); burst(o, R, { dur: 0.01, f0: 4200, q: 0.5, amp: 1, a: 0.05, k: 4, seed: 644 }); modes(o, R, 0.078, [[620, 0.55, 0.03], [1420, 0.9, 0.02], [2900, 0.7, 0.012], [5200, 0.4, 0.006]]); burst(o, R, { t: 0.078, dur: 0.055, f0: 5200, f1: 3000, q: 0.6, amp: 0.9, a: 0.12, k: 4, seed: 645 }); for (let i = 0; i < 4; i++) modes(o, R, 0.125 + 0.016 * i + 0.004 * r.uni(), [[2600, 0.14, 0.006], [4700, 0.12, 0.004]]); return one(o, -14, 0.06, 300); },
  /** 画面一顿：低低的一声，像有人拿肩膀顶了一下船帮。闷、短，不是鼓 */
  oomph() { const o = buf(0.5, R); burst(o, R, { dur: 0.34, f0: 620, f1: 210, q: 0.6, kind: 'lp', amp: 2.2, a: 0.03, k: 4.6, seed: 651 }); modes(o, R, 0.002, [[132, 0.6, 0.15], [217, 0.7, 0.12], [338, 0.45, 0.08]]); burst(o, R, { t: 0.02, dur: 0.42, f0: 900, f1: 500, q: 0.6, amp: 0.3, a: 0.15, k: 4, seed: 652 }); return one(o, -13.5, 0.12, 90); },
  /** 粗线绷直：嗡。一根粗尼龙绳弹了一下，半秒多收住。A 调，放的时候挪到歌的调上 */
  hum() { const o = buf(0.72, R), r = new Rand(655); for (let k = 1; k <= 11; k++) modes(o, R, 0.001, [[110 * k * (1 + 0.0006 * k * k), (k < 3 ? 0.8 : 1) / Math.pow(k, 0.55) * (0.8 + 0.4 * r.uni()), 0.62 / Math.pow(k, 0.35)]]); for (let i = 0; i < o.length; i++) { const t = i / R; o[i]! *= 1 + 0.35 * Math.sin(TAU * 27 * t) * Math.exp(-t * 7); } burst(o, R, { dur: 0.02, f0: 2400, q: 0.6, amp: 1.1, a: 0.03, k: 5, seed: 656 }); drive(o, 1.3); return one(o, -13.5, 0.15, 90); },
  /** 金线轮：嗒、嗒、嗒嗒嗒嗒——飕。棘爪越赶越密，最后一把风带过去 */
  spin() { const o = buf(1.15, R), r = new Rand(661); let t = 0.004; while (t < 0.9) { const u = t / 0.9, s = 1 + 0.75 * u, a = 0.55 + 0.45 * u; modes(o, R, t, [[820 * s, 0.5, 0.012], [1500 * s, 0.8, 0.009], [3000 * s, 0.8, 0.006], [5100 * s, 0.4, 0.004]], a * (0.85 + 0.3 * r.uni())); t += 1 / (15 * Math.pow(12, u)) * (1 + 0.08 * r.bi()); } burst(o, R, { t: 0.18, dur: 0.95, f0: 1100, f1: 5600, q: 0.8, amp: 0.95, a: 0.76, k: 4.5, seed: 662 }); return one(o, -14, 0.15, 300); },
  /** 大马达头一把油：轰！蹿上去，再落回来突突地喘着气等你 */
  vroom() { const o = buf(1.55, R), r = new Rand(671); let t = 0.003; while (t < 1.42) { const up = Math.min(1, t / 0.26), dn = Math.max(0, (t - 0.5) / 0.9), hz = (34 + 92 * Math.pow(up, 0.8)) * (1 - 0.56 * dn), a = (0.5 + 0.5 * up) * (1 - 0.72 * Math.pow(dn, 0.8)); fire(o, t, a * (0.88 + 0.24 * r.uni()), r); t += (1 / hz) * (1 + 0.05 * r.bi()); } burst(o, R, { dur: 1.1, f0: 380, f1: 950, q: 0.6, amp: 0.9, a: 0.2, k: 3.4, seed: 672 }); drive(o, 1.5); return one(o, -11.5, 0.2, 90); },
  /** 网兜从船帮翻出去：呼——啪，坠子哗啦一下 */
  net() { const o = buf(0.5, R); burst(o, R, { dur: 0.1, f0: 800, f1: 3200, q: 0.9, amp: 0.7, a: 0.85, k: 4, seed: 681 }); burst(o, R, { t: 0.085, dur: 0.075, f0: 3400, f1: 900, q: 0.6, kind: 'lp', amp: 2.4, a: 0.03, k: 4.5, seed: 682 }); modes(o, R, 0.087, [[310, 0.6, 0.06], [560, 0.5, 0.04]]); grains(o, R, { t: 0.11, dur: 0.24, n: 16, f: [1500, 3800], amp: 0.5, t60: [0.01, 0.03], seed: 683 }); return one(o, -12.5, 0.08, 180); },
  /** 一圈人拍巴掌叫好：五六双手，各拍各的，先密后疏 */
  claps() { const o = buf(2.3, R), r = new Rand(691); for (let p = 0; p < 7; p++) { const f = r.range(950, 1900), g = r.range(0.55, 1), d = r.range(0.17, 0.25); let t = 0.02 + 0.2 * r.uni(); while (t < 2.1) { const a = g * Math.min(1, t / 0.15) * Math.pow(1 - t / 2.15, 0.7) * r.range(0.6, 1); burst(o, R, { t, dur: 0.028, f0: f * r.range(0.9, 1.12), q: 1.1, amp: a, a: 0.06, k: 5, seed: 700 + Math.floor(t * 991) + p }); burst(o, R, { t: t + 0.011, dur: 0.05, f0: f * 1.7, q: 0.6, amp: a * 0.16, a: 0.1, k: 4, seed: 800 + p }); t += d * r.range(0.86, 1.16); } } return one(o, -18, 0.3, 300); },
};
