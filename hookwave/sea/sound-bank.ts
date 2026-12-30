// 声音的原料：这片海自己做的采样。都不带低频——闷鼓似的那一截全切掉，平板小喇叭也不轰头。
// 撞击只有五件（撞船、撞礁、船落水、大鱼砸水、鱼到手），各是一整声，不靠几样叠出来；鱼的动静一律是水声、呼啸、气声。
// 甩竿、咬钩、提鱼、揭晓各有自己的几件，都短，一下就完，把地方让给歌里的音。
import { lerp, smooth } from '../src/core/math';
import type { Buf } from '../src/audio/bank';
import { Biquad, Rand, Svf, TAU, bubbles, buf, burst, drive, fades, filt, grains, level, modes, wrap } from '../src/audio/dsp/core';
import { Kit, type ShotId } from '../ride/engine-sound';

const R = 24000;
/** 收尾：切低频、去头尾的咔哒、按响度校齐 */
const one = (o: Float32Array, pk: number, win = 0.12, cut = 150) => { filt(o, 'hp', cut, R); filt(o, 'hp', cut, R, 0.6); fades(o, R, 0.001, 0.02); level([o], R, pk, 0.95, win); return o; };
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
  /** 大鱼抢食，水面开了锅：细密的一大片，不带咚咚的大泡 */
  boil() { const n = Math.floor(R * 2.4), o = new Float32Array(n + 5400), r = new Rand(44), v = new Svf(R); bubbles(o, R, { dur: 2.6, n: 190, f: [520, 2800], amp: 0.7, seed: 45, early: 1, rise: 0.5 }); let a = 0; for (let i = 0; i < o.length; i++) { if ((i & 63) === 0) { const w = TAU * i / n; v.set(1150 + 320 * Math.sin(w * 5), 0.7); a = 0.2 * (1 + 0.35 * Math.sin(w * 3 + Math.sin(w * 2))); } v.p(r.bi()); o[i]! += v.bp * a; } const x = wrap(o, n); filt(x, 'hp', 320, R); level([x], R, -20, 0.95, 1); return x; },
  /** 弦乐长音：几把琴拉同一个 A（220 赫兹），差一点点，四秒转一圈。危险近了靠它，不靠鼓 */
  bow() { const n = R * 4, o = new Float32Array(n), r = new Rand(17), z = new Float32Array(n + 4800), v = new Svf(R); for (const [f, a] of [[219.25, 0.7], [219.75, 1], [220.25, 1], [220.75, 0.7], [440.5, 0.3], [110, 0.35]] as const) { let p = r.uni(); const d = f / R; for (let i = 0; i < n; i++) { p += d; if (p >= 1) p -= 1; let y = 2 * p - 1; if (p < d) { const q = p / d; y -= q + q - q * q - 1; } else if (p > 1 - d) { const q = (p - 1) / d; y -= q * q + q + q + 1; } o[i]! += y * a; } } const l = new Biquad('lp', 2600, R, 0.6), b = new Biquad('pk', 900, R, 1.2, 4); for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const y = b.p(l.p(o[i]!)); if (k) o[i] = y; } for (let i = 0; i < z.length; i++) { if ((i & 63) === 0) v.set(1700, 1.1); v.p(r.bi()); z[i] = v.bp * 0.18; } const w = wrap(z, n); for (let i = 0; i < n; i++) o[i]! += w[i]!; level([o], R, -20, 0.9, 1); return o; },
  /** 金光亮着：高高的一层玻璃音，A5。几个八度叠着，各自慢慢地一明一暗 */
  glow() { const n = R * 2, o = new Float32Array(n); for (const [f, a, w] of [[880, 1, 1], [880.5, 0.8, 0], [1760, 0.55, 2], [1761, 0.45, 1], [2640.5, 0.22, 3], [3520.5, 0.2, 2]] as const) for (let i = 0; i < n; i++) o[i]! += a * (1 + 0.4 * Math.sin(TAU * w * i / n + f)) * Math.sin(TAU * f * i / R + f); level([o], R, -20, 0.9, 1); return o; },
  /** 放线：顺顺溜溜的「唰——」，底下一丝线轮的轻哨 */
  pay() { const n = R * 2, o = new Float32Array(n + 4800), r = new Rand(51), v = new Svf(R), w = new Svf(R); for (let i = 0; i < o.length; i++) { const q = TAU * i / n; if ((i & 63) === 0) { v.set(2500 + 260 * Math.sin(q * 3), 0.9); w.set(5200, 0.7); } const x = r.bi(); v.p(x); w.p(x); o[i] = v.bp + 0.4 * w.bp + (0.06 * Math.sin(q * 1240 + 0.6 * Math.sin(q * 60)) + 0.025 * Math.sin(q * 2480)) * (1 + 0.2 * Math.sin(q * 5)); } const x = wrap(o, n); filt(x, 'hp', 500, R); level([x], R, -20, 0.95, 1); return x; },
  /** 线轮打滑：按着不放又收不动，沙沙啦啦地磨 */
  grit() { const n = Math.floor(R * 1.5), o = new Float32Array(n + 3600), r = new Rand(52), v = new Svf(R).set(1900, 0.8); let t = 0.002; while (t < o.length / R - 0.02) { modes(o, R, t, [[980 + 120 * r.bi(), 0.8, 0.011], [1840 + 200 * r.bi(), 0.8, 0.008], [3300, 0.35, 0.005]], 0.35 + 0.65 * r.uni()); t += r.range(0.009, 0.019); } for (let i = 0; i < o.length; i++) { v.p(r.bi()); o[i]! += v.bp * 0.16; } const x = wrap(o, n); filt(x, 'hp', 420, R); level([x], R, -20, 0.95, 1); return x; },
};
const SHOT = {
  // ── 撞击：一件一声 ──
  /** 撞船：厚木板挨了一下，木头的闷脆，边上溅起一片水 */
  knock() { const o = buf(0.8, R); modes(o, R, 0, [[286, 0.5, 0.1], [437, 1, 0.085], [702, 0.85, 0.06], [1160, 0.5, 0.04], [1930, 0.3, 0.025]]); burst(o, R, { dur: 0.045, f0: 2600, q: 0.7, amp: 1.5, kind: 'lp', a: 0.02, k: 5, seed: 3 }); burst(o, R, { t: 0.03, dur: 0.72, f0: 2300, f1: 1000, q: 0.6, amp: 0.55, a: 0.09, k: 4, seed: 4 }); bubbles(o, R, { t: 0.1, dur: 0.5, n: 22, f: [700, 2800], amp: 0.3, seed: 5 }); return one(o, -10.5, 0.12, 180); },
  /** 撞礁：石头碴子，嚓啦一下 */
  stone() { const o = buf(0.7, R); modes(o, R, 0, [[520, 0.5, 0.06], [910, 1, 0.05], [1530, 0.8, 0.035], [2700, 0.5, 0.02]]); burst(o, R, { dur: 0.05, f0: 1700, q: 0.5, amp: 1.5, a: 0.02, k: 5, seed: 6 }); grains(o, R, { t: 0.02, dur: 0.3, n: 26, f: [900, 4200], amp: 0.5, t60: [0.01, 0.04], seed: 7 }); burst(o, R, { t: 0.04, dur: 0.6, f0: 1900, f1: 900, q: 0.6, amp: 0.4, a: 0.1, k: 4, seed: 8 }); return one(o, -13, 0.12, 220); },
  /** 船落水：船底拍开一片水，哗 */
  flat() { const o = buf(0.95, R); burst(o, R, { dur: 0.09, f0: 3400, f1: 1500, q: 0.6, kind: 'lp', amp: 1.1, a: 0.12, k: 4, seed: 9 }); burst(o, R, { t: 0.02, dur: 0.9, f0: 1500, f1: 700, q: 0.5, amp: 1.2, a: 0.09, k: 3.6, seed: 10 }); burst(o, R, { t: 0.05, dur: 0.6, f0: 3600, f1: 2200, q: 0.6, amp: 0.3, a: 0.12, k: 4, seed: 11 }); bubbles(o, R, { t: 0.15, dur: 0.65, n: 30, f: [600, 2600], amp: 0.35, seed: 12 }); return one(o, -13.5, 0.15, 220); },
  /** 大鱼翻身砸在水上：先是一大片肉拍开水面，再哗啦啦落一阵 */
  belly() { const o = buf(1.5, R); burst(o, R, { dur: 0.12, f0: 3000, f1: 1100, q: 0.6, kind: 'lp', amp: 2, a: 0.04, k: 4, seed: 13 }); burst(o, R, { t: 0.01, dur: 1, f0: 1200, f1: 560, q: 0.5, amp: 1.5, a: 0.06, k: 3.4, seed: 14 }); burst(o, R, { t: 0.12, dur: 1.3, f0: 2600, f1: 3400, q: 0.5, amp: 0.6, a: 0.2, k: 2.8, seed: 15 }); bubbles(o, R, { t: 0.25, dur: 1.1, n: 60, f: [600, 3400], amp: 0.5, seed: 16, early: 0.9 }); return one(o, -11.5, 0.2, 200); },
  /** 鱼到手：湿漉漉的一大条拍在掌心里，啪 */
  pat() { const o = buf(0.42, R); burst(o, R, { dur: 0.034, f0: 4200, f1: 1500, q: 0.6, kind: 'lp', amp: 2.2, a: 0.02, k: 5, seed: 17 }); modes(o, R, 0.001, [[392, 0.5, 0.075], [690, 0.6, 0.05], [1240, 0.4, 0.028], [2300, 0.25, 0.014]]); burst(o, R, { t: 0.012, dur: 0.34, f0: 3000, f1: 1500, q: 0.7, amp: 0.42, a: 0.05, k: 5.5, seed: 18 }); bubbles(o, R, { t: 0.04, dur: 0.24, n: 12, f: [900, 3000], amp: 0.3, seed: 19 }); return one(o, -12, 0.08, 220); },
  // ── 鱼：水声、呼啸、气声 ──
  /** 别的鱼在旁边闹：很轻的一小捧水，两个样子换着用 */
  ripA() { const o = buf(0.42, R); burst(o, R, { dur: 0.36, f0: 1500, f1: 2500, q: 0.7, amp: 0.8, a: 0.22, k: 4, seed: 21 }); bubbles(o, R, { t: 0.05, dur: 0.3, n: 14, f: [900, 3600], amp: 0.5, seed: 22 }); return one(o, -17, 0.1, 500); },
  ripB() { const o = buf(0.5, R); burst(o, R, { dur: 0.46, f0: 2600, f1: 1300, q: 0.6, amp: 0.8, a: 0.16, k: 3.6, seed: 23 }); bubbles(o, R, { t: 0.08, dur: 0.36, n: 18, f: [750, 3000], amp: 0.5, seed: 24 }); return one(o, -17, 0.1, 500); },
  /** 扑上来：水被劈开，唰 */
  lunge() { const o = buf(0.6, R); burst(o, R, { dur: 0.56, f0: 480, f1: 2300, q: 0.8, amp: 1.2, a: 0.42, k: 4.5, seed: 25 }); burst(o, R, { t: 0.1, dur: 0.46, f0: 2600, f1: 4200, q: 0.7, amp: 0.4, a: 0.35, k: 4, seed: 26 }); bubbles(o, R, { t: 0.2, dur: 0.34, n: 16, f: [600, 2600], amp: 0.3, seed: 27 }); return one(o, -14, 0.12, 220); },
  /** 扑空：一口咬在水上，气声一泄 */
  miss() { const o = buf(0.5, R); burst(o, R, { dur: 0.46, f0: 2400, f1: 620, q: 0.9, amp: 1.1, a: 0.06, k: 4, seed: 28, curve: 0.6 }); bubbles(o, R, { t: 0.06, dur: 0.36, n: 18, f: [700, 2400], amp: 0.5, seed: 29 }); return one(o, -15, 0.1, 300); },
  /** 冲过来：一大股水被顶着往前涌，越涌越高。后面接一直响着的那层水墙 */
  gush() { const o = buf(1.25, R); burst(o, R, { dur: 1.22, f0: 260, f1: 1250, q: 0.7, amp: 1.5, a: 0.55, k: 3.2, seed: 30 }); burst(o, R, { t: 0.1, dur: 1.1, f0: 900, f1: 3000, q: 0.6, amp: 0.5, a: 0.6, k: 3.4, seed: 31 }); bubbles(o, R, { t: 0.2, dur: 0.9, n: 44, f: [420, 2200], amp: 0.35, seed: 32, early: 0.8 }); return one(o, -14, 0.2, 200); },
  /** 掉头瞪着你：吸进一口气，憋住 */
  inhale() { const o = buf(0.95, R); burst(o, R, { dur: 0.94, f0: 380, f1: 1800, q: 1.5, amp: 1.2, a: 0.88, k: 9, seed: 33, curve: 1.3 }); burst(o, R, { dur: 0.94, f0: 1000, f1: 3400, q: 0.8, amp: 0.45, a: 0.88, k: 9, seed: 34 }); return one(o, -15.5, 0.12, 220); },
  /** 使上劲了：呼——地喷一口 */
  huff() { const o = buf(0.55, R); burst(o, R, { dur: 0.52, f0: 620, f1: 1500, q: 1.1, amp: 1.2, a: 0.28, k: 4, seed: 35 }); burst(o, R, { dur: 0.5, f0: 2200, f1: 3000, q: 0.7, amp: 0.35, a: 0.3, k: 4.5, seed: 36 }); return one(o, -16, 0.12, 260); },
  /** 擦身而过：呼——，过去了调子就沉下去 */
  swish() { const o = buf(1, R); burst(o, R, { dur: 0.98, f0: 2100, f1: 420, q: 1.3, amp: 1.2, a: 0.16, k: 3.8, seed: 51, curve: 0.55 }); burst(o, R, { dur: 0.9, f0: 900, f1: 300, q: 0.7, amp: 0.8, a: 0.18, k: 4, seed: 52 }); bubbles(o, R, { t: 0.14, dur: 0.6, n: 26, f: [600, 2600], amp: 0.3, seed: 53 }); return one(o, -13, 0.12, 220); },
  /** 滑头虚晃一枪：呼——地扑上来，半路一拐，风声滑下去 */
  bend() { const o = buf(0.7, R); burst(o, R, { dur: 0.22, f0: 700, f1: 2600, q: 1.4, amp: 1.1, a: 0.85, k: 5, seed: 61 }); burst(o, R, { t: 0.19, dur: 0.5, f0: 2600, f1: 420, q: 1.8, amp: 1.3, a: 0.06, k: 2.6, seed: 62, curve: 0.7 }); return one(o, -14, 0.12, 260); },
  /** 又从另一侧冒出来 */
  swoop() { const o = buf(0.6, R); burst(o, R, { dur: 0.58, f0: 420, f1: 2800, q: 1.3, amp: 1.2, a: 0.8, k: 6, seed: 63, curve: 1.3 }); return one(o, -14.5, 0.12, 260); },
  /** 沉下去：水面在它头顶合拢，咕噜噜越来越闷 */
  plunge() { const o = buf(1.35, R); burst(o, R, { dur: 1.2, f0: 2600, f1: 340, q: 0.8, amp: 1.2, a: 0.08, k: 2.4, seed: 64, curve: 0.6 }); bubbles(o, R, { t: 0.15, dur: 1.05, n: 40, f: [300, 1100], amp: 0.8, seed: 65, early: 1.2, rise: 0.6 }); return one(o, -14, 0.25, 220); },
  /** 从底下顶上来：八成时间里一路往上拱，到顶还撑着，等破水那一下来接 */
  upsurge() { const o = buf(1.05, R), T = 0.8 / 1.05, up = (u: number) => Math.min(1, u / T); burst(o, R, { dur: 1.05, f0: 300, f1: 4200, q: 0.8, amp: 1.2, a: 0.3, k: 0.1, seed: 66, curve: 1.15 }); bubbles(o, R, { t: 0.1, dur: 0.85, n: 60, f: [420, 2600], amp: 0.6, seed: 67, early: 0.5 }); for (let i = 0; i < o.length; i++) o[i]! *= 0.1 + 0.9 * Math.pow(up(i / o.length), 1.7); return one(o, -13, 0.12, 220); },
  /** 破水：水柱掀上天，再哗啦啦落回来 */
  breach() { const o = buf(1.9, R); burst(o, R, { dur: 0.5, f0: 3600, f1: 700, q: 0.6, kind: 'lp', amp: 2, a: 0.03, k: 3.4, seed: 68 }); burst(o, R, { t: 0.02, dur: 1.7, f0: 1200, f1: 3200, q: 0.5, amp: 1.5, a: 0.07, k: 2.6, seed: 69 }); bubbles(o, R, { t: 0.45, dur: 1.35, n: 70, f: [800, 3800], amp: 0.6, seed: 70, early: 0.8 }); return one(o, -11.5, 0.2, 200); },
  /** 甩上天：抽一鞭，一道风顺着绳子跑远 */
  lash() { const o = buf(0.7, R); burst(o, R, { dur: 0.13, f0: 700, f1: 3800, q: 1.3, amp: 0.8, a: 0.9, k: 3, seed: 3 }); burst(o, R, { t: 0.115, dur: 0.05, f0: 2400, q: 0.7, amp: 0.8, a: 0.03, k: 6, seed: 5 }); burst(o, R, { t: 0.13, dur: 0.52, f0: 3300, f1: 900, q: 3, amp: 0.9, a: 0.03, k: 3.6, seed: 8 }); return one(o, -13, 0.1, 350); },
  /** 翻着肚皮扑腾：尾巴轻轻拨一下水 */
  flop() { const o = buf(0.3, R); burst(o, R, { dur: 0.26, f0: 1900, f1: 1200, q: 0.7, amp: 0.9, a: 0.16, k: 4.5, seed: 74 }); bubbles(o, R, { t: 0.03, dur: 0.22, n: 9, f: [900, 3000], amp: 0.5, seed: 75 }); return one(o, -17, 0.08, 500); },
  // ── 绳与线轮 ──
  /** 棘轮的一格：亮亮的一颗，主音 A6。按和弦变调，连起来就是一串往上爬的小音 */
  tick() { const o = buf(0.06, R); modes(o, R, 0, [[1760, 1, 0.034], [3525, 0.5, 0.018], [5270, 0.3, 0.01], [880, 0.22, 0.02]]); burst(o, R, { dur: 0.004, f0: 5200, amp: 0.6, kind: 'hp', k: 3, seed: 2 }); fades(o, R, 0.0004, 0.01); level([o], R, -22, 0.9, 0.03); return o; },
  /** 绳子勒上柱子：吱—— */
  zip() { const o = buf(0.42, R); let t = 0.004; while (t < 0.3) { const u = t / 0.3; modes(o, R, t, [[1080 + 900 * u, 1, 0.022], [1930 + 1300 * u, 0.7, 0.014], [3300 + 900 * u, 0.3, 0.008]], (0.35 + 0.65 * u) * Math.min(1, (1 - u) * 5)); t += 1 / (170 + 330 * u); } return one(o, -16, 0.12, 400); },
  /** 绳子猛地绷直：拨了一下弦，A3 */
  pluck() { const o = buf(0.8, R), H = 10; let p = 0; for (let i = 0; i < o.length; i++) { const t = i / R; p += TAU * 220 * (1 + 0.03 * Math.exp(-t / 0.02)) / R; let y = 0; for (let k = 1; k <= H; k++) y += Math.sin(k * p + k * k) * Math.exp(-t * (4 + 1.9 * k)) / Math.pow(k, 0.7); o[i] = y * Math.min(1, t / 0.004); } return one(o, -16, 0.12, 200); },
  /** 钩子松了：嘎——吱 */
  rusty() { const o = buf(0.3, R); let t = 0.004; while (t < 0.2) { const u = t / 0.2, hi = u > 0.38; modes(o, R, t, hi ? [[1500 + 700 * u, 1, 0.016], [2950 + 900 * u, 0.7, 0.01], [4700, 0.3, 0.006]] : [[840, 1, 0.02], [1480, 0.8, 0.014], [2300, 0.35, 0.01]], hi ? 0.9 : 0.65); t += 1 / (hi ? 230 + 160 * u : 120); } return one(o, -16, 0.08, 400); },
  /** 泄了气：嘘——呜 */
  sigh() { const o = buf(0.75, R); burst(o, R, { dur: 0.7, f0: 2600, f1: 520, q: 1.2, amp: 1, a: 0.1, k: 2.8, seed: 71, curve: 0.7 }); glide(o, 0.03, 0.66, (u) => 540 * Math.pow(0.4, u) * (1 + 0.05 * Math.sin(TAU * 15 * u)), (u) => 0.5 * Math.min(1, u * 9) * (1 - 0.7 * u), 0.45); return one(o, -16); },
  /** 又磨掉它一截：咚，结结实实一下，像槌子敲在厚木头上。A3，不带闷低音 */
  dun() { const o = buf(0.42, R); modes(o, R, 0, [[220, 0.9, 0.21], [441, 1, 0.15], [663, 0.5, 0.08], [874, 0.5, 0.055], [1530, 0.28, 0.02]]); burst(o, R, { dur: 0.014, f0: 2400, f1: 1100, q: 0.6, kind: 'lp', amp: 1.1, a: 0.02, k: 5, seed: 111 }); return one(o, -12.5, 0.08, 165); },
  /** 船背着它使劲：船帮闷闷地哼一声，呣—— */
  groan() { const o = buf(0.95, R), v = new Svf(R), w = new Svf(R), r = new Rand(112), n = Math.floor(0.9 * R); let p = 0; for (let i = 0; i < n; i++) { const u = i / n, hz = 172 - 34 * smooth(0, 1, u) + 5 * Math.sin(TAU * 7 * u); if ((i & 31) === 0) { v.set(390 + 150 * Math.sin(Math.PI * u), 3.2); w.set(880, 2.2); } p = (p + hz / R) % 1; const x = (2 * p - 1) * (0.75 + 0.25 * r.uni()) + 0.16 * r.bi(); v.p(x); w.p(x); o[i] = (v.bp + 0.3 * w.bp) * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.02)), 0.8); } return one(o, -16, 0.15, 170); },
  // ── 深浅 ──
  /** 它往下潜：咕噜，咕噜噜，一串比一串低 */
  glug() { const o = buf(1.1, R), r = new Rand(113); [[0, 520], [0.11, 455], [0.27, 420], [0.36, 372], [0.45, 335], [0.63, 300], [0.72, 268]].forEach(([t, f], i) => glide(o, t! + 0.012 * r.bi(), 0.085, (u) => f! * (0.72 + 0.75 * u * u), (u) => (1 - 0.07 * i) * Math.exp(-2.2 * u), 0.3)); burst(o, R, { dur: 0.95, f0: 900, f1: 380, q: 0.8, amp: 0.34, a: 0.12, k: 2.6, seed: 114 }); bubbles(o, R, { t: 0.05, dur: 0.95, n: 22, f: [320, 1000], amp: 0.34, seed: 115, early: 1, rise: 0.6 }); return one(o, -15, 0.12, 200); },
  /** 从深处拽出水面：哗—— */
  wash() { const o = buf(1.05, R); burst(o, R, { dur: 1, f0: 620, f1: 2700, q: 0.55, amp: 1.4, a: 0.17, k: 3.2, seed: 116, curve: 0.6 }); burst(o, R, { t: 0.1, dur: 0.85, f0: 2600, f1: 4200, q: 0.6, amp: 0.5, a: 0.2, k: 3.2, seed: 117 }); bubbles(o, R, { t: 0.22, dur: 0.75, n: 46, f: [900, 3900], amp: 0.45, seed: 118, early: 0.9 }); return one(o, -13.5, 0.15, 240); },
  // ── 甩竿 ──
  /** 竿往后一沉：咔，竿身跟着吱地弯过去 */
  cock() { const o = buf(0.3, R); modes(o, R, 0, [[610, 1, 0.034], [1180, 0.8, 0.022], [2350, 0.5, 0.012], [4100, 0.3, 0.006]]); burst(o, R, { dur: 0.006, f0: 4200, amp: 0.8, kind: 'hp', k: 3, seed: 81 }); modes(o, R, 0.034, [[930, 0.55, 0.022], [1900, 0.4, 0.012], [3600, 0.2, 0.006]]); let t = 0.06; while (t < 0.24) { const u = (t - 0.06) / 0.18; modes(o, R, t, [[430 + 260 * u, 0.3, 0.018], [980 + 420 * u, 0.24, 0.011]], Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.08)) * 0.7); t += 1 / (88 + 60 * u); } return one(o, -15, 0.05, 260); },
  /** 蓄力走过十米：木头的一声嗒，A5。按和弦变调 */
  tok() { const o = buf(0.1, R); modes(o, R, 0, [[880, 1, 0.05], [1762, 0.4, 0.028], [2430, 0.3, 0.014], [4650, 0.16, 0.006]]); burst(o, R, { dur: 0.003, f0: 4800, amp: 0.5, kind: 'hp', k: 3, seed: 82 }); fades(o, R, 0.0004, 0.02); level([o], R, -18, 0.9, 0.04); return o; },
  /** 竿抽出去：嗖！起得快，收得利落，尾巴跟着线跑远 */
  fling() { const o = buf(0.62, R); burst(o, R, { dur: 0.17, f0: 520, f1: 3600, q: 1.1, amp: 1.5, a: 0.62, k: 5, seed: 83, curve: 0.8 }); burst(o, R, { t: 0.09, dur: 0.2, f0: 4600, f1: 2200, q: 0.8, amp: 0.7, a: 0.12, k: 4.5, seed: 84 }); burst(o, R, { t: 0.12, dur: 0.48, f0: 2900, f1: 1300, q: 2.2, amp: 0.5, a: 0.06, k: 3.8, seed: 85 }); return one(o, -12.5, 0.1, 320); },
  /** 饵带着漂落水：噗，通 */
  dunk() { const o = buf(0.5, R); burst(o, R, { dur: 0.05, f0: 1900, f1: 800, q: 0.7, kind: 'lp', amp: 1.3, a: 0.1, k: 5, seed: 86 }); glide(o, 0.035, 0.13, (u) => 290 + 420 * u * u, (u) => 1.1 * Math.exp(-2.4 * u), 0.35); glide(o, 0.12, 0.07, (u) => 560 + 620 * u, (u) => 0.4 * (1 - u), 0.2); burst(o, R, { t: 0.03, dur: 0.38, f0: 2600, f1: 1500, q: 0.6, amp: 0.34, a: 0.12, k: 4.6, seed: 87 }); bubbles(o, R, { t: 0.1, dur: 0.34, n: 16, f: [800, 3200], amp: 0.4, seed: 88 }); return one(o, -13.5, 0.1, 210); },
  /** 线轮卡住：咔哒 */
  clack() { const o = buf(0.16, R); modes(o, R, 0, [[1420, 0.8, 0.02], [2680, 0.7, 0.013], [4400, 0.4, 0.007]]); burst(o, R, { dur: 0.004, f0: 5000, amp: 0.6, kind: 'hp', k: 3, seed: 89 }); modes(o, R, 0.05, [[1040, 1, 0.032], [2090, 0.7, 0.02], [3700, 0.35, 0.008], [620, 0.4, 0.03]]); burst(o, R, { t: 0.05, dur: 0.006, f0: 3800, amp: 0.7, kind: 'hp', k: 3, seed: 90 }); return one(o, -15.5, 0.05, 320); },
  // ── 咬钩 ──
  /** 漂点了一下：指尖碰一碰那么轻 */
  nib() { const o = buf(0.16, R); modes(o, R, 0, [[1310, 1, 0.034], [2640, 0.35, 0.016], [3900, 0.15, 0.008]]); glide(o, 0.03, 0.05, (u) => 780 + 700 * u, (u) => 0.55 * (1 - u), 0.1); return one(o, -17, 0.05, 420); },
  /** 整个沉下去：水面在它头顶合上，低低一声「咕」。起得快，好卡着点按 */
  sunk() { const o = buf(0.42, R); glide(o, 0, 0.26, (u) => 410 * Math.pow(0.5, Math.pow(u, 0.6)), (u) => Math.exp(-2.2 * u), 0.55); burst(o, R, { dur: 0.05, f0: 1500, f1: 600, q: 0.7, kind: 'lp', amp: 1.1, a: 0.04, k: 5, seed: 91 }); bubbles(o, R, { t: 0.09, dur: 0.26, n: 9, f: [380, 1100], amp: 0.5, seed: 92, rise: 0.6 }); return one(o, -12, 0.1, 190); },
  /** 刺中：一记脆的砸在实处，跟着往上一蹿。像车轮咬住地面那一下 */
  launch() { const o = buf(0.44, R); burst(o, R, { dur: 0.04, f0: 5200, f1: 1800, q: 0.6, kind: 'lp', amp: 1.9, a: 0.015, k: 5, seed: 93 }); modes(o, R, 0, [[330, 1, 0.09], [523, 0.7, 0.06], [990, 0.5, 0.035], [2050, 0.3, 0.014]]); burst(o, R, { t: 0.02, dur: 0.3, f0: 900, f1: 5200, q: 1.2, amp: 0.95, a: 0.45, k: 5, seed: 94, curve: 0.8 }); glide(o, 0.03, 0.2, (u) => 440 * Math.pow(4, u), (u) => 0.34 * (1 - u * 0.6), 0.5); return one(o, -11, 0.1, 240); },
  // ── 提鱼 ──
  /** 线一崩：叭！像弹断一根琴弦，水珠甩了一路 */
  crack() { const o = buf(0.3, R); burst(o, R, { dur: 0.022, f0: 5600, f1: 2400, q: 0.6, amp: 2.2, a: 0.01, k: 5, seed: 95 }); glide(o, 0.002, 0.16, (u) => 1500 * Math.pow(0.36, Math.pow(u, 0.5)), (u) => 0.8 * Math.exp(-4.2 * u), 0.7); bubbles(o, R, { t: 0.03, dur: 0.22, n: 16, f: [1500, 4600], amp: 0.5, seed: 96 }); return one(o, -12.5, 0.05, 360); },
  /** 破水：嘭！底下一大口闷气顶开水面，水柱跟着往上蹿 */
  gout() { const o = buf(0.8, R); burst(o, R, { dur: 0.09, f0: 2600, f1: 900, q: 0.6, kind: 'lp', amp: 2, a: 0.04, k: 4, seed: 97 }); glide(o, 0, 0.17, (u) => 236 + 210 * u, (u) => 1.3 * Math.exp(-2.6 * u), 0.6); burst(o, R, { t: 0.02, dur: 0.72, f0: 1000, f1: 3800, q: 0.6, amp: 1.25, a: 0.1, k: 3.4, seed: 98, curve: 0.7 }); bubbles(o, R, { t: 0.14, dur: 0.6, n: 40, f: [900, 4000], amp: 0.5, seed: 99, early: 0.9 }); return one(o, -11, 0.14, 210); },
  /** 挣脱：绷得死紧的线一下弹开，嘣——噔噔，抖着松下来 */
  sproing() { const o = buf(0.62, R); burst(o, R, { dur: 0.016, f0: 5200, f1: 2600, q: 0.6, amp: 1.7, a: 0.01, k: 5, seed: 119 }); glide(o, 0, 0.56, (u) => 980 * Math.pow(0.3, Math.pow(u, 0.42)) * (1 + 0.07 * Math.sin(TAU * 15 * u) * (1 - u)), (u) => (0.55 + 0.45 * Math.cos(TAU * 8 * u)) * Math.exp(-3.4 * u), 0.75); return one(o, -13, 0.07, 240); },
  // ── 揭晓 ──
  /** 亮开之前：往里吸的一口亮气，半秒里越收越紧，到头一下断掉 */
  draw() { const o = buf(0.5, R), r = new Rand(101); burst(o, R, { dur: 0.5, f0: 900, f1: 5200, q: 1, amp: 0.7, a: 0.95, k: 30, seed: 100, curve: 1.4 }); for (let i = 0; i < 26; i++) { const u = Math.pow((i + r.uni()) / 26, 0.62); modes(o, R, u * 0.47, [[3100 + 3400 * r.uni(), 1, 0.045], [6200 + 3000 * r.uni(), 0.4, 0.03]], 0.08 + 0.34 * u * u); } for (let i = 0; i < o.length; i++) o[i]! *= Math.pow(i / o.length, 1.3); return one(o, -16, 0.1, 420); },
  // ── 人与船 ──
  /** 有人喊：嘿！ */
  hey() { const o = buf(0.5, R); voice(o, 0, 0.44, [[0, 190, 620, 1750, 2600, 0, 1], [0.1, 200, 620, 1750, 2600, 0.7, 0.95], [0.2, 262, 640, 1800, 2650, 1, 0.12], [0.55, 292, 520, 2000, 2750, 0.95, 0.1], [0.8, 236, 380, 2200, 2850, 0.6, 0.14], [1, 196, 350, 2200, 2850, 0, 0.3]]); return one(o, -14); },
  /** 欢呼：哟——吼 */
  yahoo() { const o = buf(0.95, R); voice(o, 0, 0.3, [[0, 230, 360, 1900, 2700, 0, 0.3], [0.2, 250, 420, 1700, 2650, 0.8, 0.12], [0.8, 300, 700, 1250, 2550, 0.9, 0.1], [1, 310, 700, 1200, 2550, 0.25, 0.3]]); voice(o, 0.27, 0.62, [[0, 380, 420, 900, 2500, 0, 0.8], [0.12, 455, 430, 850, 2500, 1, 0.12], [0.5, 470, 400, 800, 2450, 0.9, 0.1], [1, 300, 350, 760, 2400, 0, 0.3]], 1, 6); return one(o, -14.5); },
  /** 诶？ */
  eh() { const o = buf(0.44, R); voice(o, 0, 0.4, [[0, 232, 540, 1850, 2550, 0, 0.7], [0.12, 226, 540, 1880, 2550, 1, 0.12], [0.45, 212, 470, 2020, 2650, 0.95, 0.1], [0.8, 282, 400, 2180, 2750, 0.75, 0.12], [1, 318, 380, 2220, 2800, 0, 0.3]], 1, 8); return one(o, -14); },
  /** 小汽笛：嘟，嘟—— */
  toot() { const o = buf(1.15, R), r = new Rand(12), v = new Svf(R); for (const [t0, d] of [[0, 0.24], [0.36, 0.62]] as const) { const s = Math.floor(t0 * R), n = Math.floor(d * R); for (let i = 0; i < n; i++) { const t = i / R, e = Math.min(1, t / 0.03) * Math.min(1, (d - t) / 0.07), b = 1 - 0.05 * Math.exp(-t / 0.03); if ((i & 63) === 0) v.set(1500, 0.8); v.p(r.bi()); let y = v.bp * 0.25; for (const f of [392, 493.9]) for (let k = 1; k <= 6; k++) y += Math.sin(TAU * f * b * k * t + k) * Math.exp(-Math.pow((f * k - 950) / 900, 2)); o[s + i]! += y * e; } } return one(o, -16); },
  /** 远处的号角：呜——呜————。A 调，放的时候再挪到歌的调上 */
  horn() { const o = buf(2.9, R), v = new Svf(R); for (const [t0, d] of [[0, 0.75], [0.95, 1.85]] as const) { const s = Math.floor(t0 * R), n = Math.floor(d * R); let p = 0, q = 0, w = 0; for (let i = 0; i < n; i++) { const t = i / R, e = Math.min(1, t / 0.12) * Math.min(1, (d - t) / 0.3), f = 220 * (1 - 0.06 * Math.exp(-t / 0.05)) * (1 + 0.003 * Math.sin(TAU * 4.6 * t)); if ((i & 31) === 0) v.set(380 + 900 * e * e, 0.9); p = (p + f / R) % 1; q = (q + f * 1.0045 / R) % 1; w = (w + f / 2 / R) % 1; v.p(2 * p + 2 * q + 2 * w - 3); o[s + i]! += v.lp * e; } } drive(o, 0.8); return one(o, -14, 0.4); },
};
export type Mine = keyof typeof SHOT;
/** 采样柜：马达、水沫这些拿上一个样片的，再添上面这几件。载入时一件一件做，不卡载入画面；now 为真就当场做完 */
export class Shop {
  private old: Kit; private own = new Map<string, Buf>(); private left: string[] = [...Object.keys(LOOP), ...Object.keys(SHOT)];
  constructor(now = false) { this.old = new Kit(now); if (typeof AudioBuffer === 'undefined') { this.left = []; return; } if (now) while (this.next()); else { const f = () => { if (this.next()) setTimeout(f, 14); }; setTimeout(f, 90); } }
  private next(): boolean { const id = this.left.shift(); if (!id) return false; const loop = id in LOOP, d = (loop ? LOOP[id as keyof typeof LOOP] : SHOT[id as Mine])(), b = new AudioBuffer({ numberOfChannels: 1, length: d.length, sampleRate: R }); b.copyToChannel(d as Float32Array<ArrayBuffer>, 0); this.own.set(id, { b, loop: loop ? [0, d.length / R] : undefined }); return this.left.length > 0; }
  get ready() { return !this.left.length && this.own.size > 0 && this.old.ready; }
  has(id: string): id is Mine | ShotId { return id in SHOT || this.old.has(id); }
  get(id: string) { return this.own.get(id) ?? this.old.m.get(id); }
}
