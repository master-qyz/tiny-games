// 声音的原料：这片海自己做的采样。都不带低频——闷鼓似的那一截全切掉，平板小喇叭也不轰头。
// 撞击只有五件（撞船、撞礁、船落水、大鱼砸水、鱼到手），各是一整声，不靠几样叠出来；鱼的动静一律是水声、呼啸、气声。
// 甩竿、咬钩、提鱼、揭晓各有自己的几件，都短，一下就完，把地方让给歌里的音。
// 线、轮、竿的声音照真家伙来：棘爪一格一格、泄力盘一格一格、尼龙线粗粗地嗡、竿身一格一格地错开（嘎——吱）。全是零碎的短响拼起来的，间隔乱着来，没有一根长音，也没有滑着走的调子。
// 劲落在两百到五千赫兹：平板的小喇叭放得出来的就是这一段，再低的只占地方。
import { clamp, lerp, smooth } from '../src/core/math';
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
/** 一小撮噪声，几毫秒就没：咔哒那一下最脆的头 */
function nick(o: Float32Array, t: number, ms: number, a: number, r: Rand, k = 4) { const s = Math.floor(t * R), n = Math.floor((ms / 1000) * R); let z = 0; for (let i = 0; i < n && s + i < o.length; i++) { const x = r.bi(); o[s + i]! += (x - z) * a * Math.exp((-k * i) / n); z = x; } }
/** 棘爪落一格：薄铁片磕在塑料壳里，干、近、短，落下去再弹一小下 */
const pawl = (o: Float32Array, t: number, a: number, r: Rand) => { const j = () => 1 + 0.12 * r.bi(); modes(o, R, t, [[520 * j(), 0.5, 0.014], [900 * j(), 0.6, 0.012], [1420 * j(), 0.75, 0.01], [3150 * j(), 0.85, 0.007], [4900 * j(), 0.6, 0.005], [7300 * j(), 0.3, 0.004]], a); nick(o, t, 1.4, 0.7 * a, r); const b = t + 0.0024 + 0.0016 * r.uni(); modes(o, R, b, [[1650 * j(), 0.4, 0.007], [3900 * j(), 0.5, 0.005]], a * 0.42); nick(o, b, 0.8, 0.3 * a, r); };
/** 泄力盘跳一格：咔。脆，底下带着轮座那一小块实的 */
const click = (o: Float32Array, t: number, a: number, r: Rand) => { const j = () => 1 + 0.17 * r.bi(); modes(o, R, t, [[640 * j(), 0.65, 0.009], [1220 * j(), 0.9, 0.007], [2350 * j(), 0.8, 0.005], [4000 * j(), 0.8, 0.005], [6400 * j(), 0.8, 0.004], [8900 * j(), 0.45, 0.004]], a); nick(o, t, 0.9, 1.3 * a, r); nick(o, t + 0.0017 + 0.001 * r.uni(), 0.6, 0.45 * a, r); };
/** 一圈棘轮：每秒 hz 格，每格早一点晚一点、轻一点重一点，转一圈里还有松紧，听着是机器在走，不是一个音。尾巴折回开头 */
function train(hz: number, sec: number, one: typeof pawl, seed: number, loose: number) { const n = Math.floor(R * sec), o = new Float32Array(n + 960), r = new Rand(seed), w = r.uni() * 6; let t = 0.4 / hz; for (let i = 0; t < sec - 0.45 / hz; i++) { one(o, t, (0.72 + 0.28 * r.uni()) * (i & 1 ? 0.78 : 1) * (1 + 0.22 * Math.sin((TAU * 3 * t) / sec + w)), r); t += (1 + loose * r.bi()) / hz; } const x = o.slice(0, n); for (let i = n; i < o.length; i++) x[i - n]! += o[i]!; filt(x, 'hp', 420, R); level([x], R, -20, 0.95, 1); return x; }
/** 碳素竿吃劲：空心薄管，干巴巴的几下错动，间隔忽长忽短。f 是管子多粗，t0 起 n 下 */
function strainAt(o: Float32Array, t0: number, n: number, f: number, a: number, r: Rand, gap: [number, number] = [0.005, 0.03]) { let t = t0; for (let i = 0; i < n; i++) { const j = () => 1 + 0.06 * r.bi(), v = a * (0.35 + 0.65 * r.uni()) * Math.sin(Math.PI * (0.18 + (0.72 * i) / Math.max(1, n))); modes(o, R, t, [[f * j(), 1, 0.02], [f * 2.31 * j(), 0.85, 0.013], [f * 4.05 * j(), 0.55, 0.008], [f * 6.4 * j(), 0.25, 0.005]], v); nick(o, t, 1.2, 0.35 * v, r); t += gap[0] * Math.pow(gap[1] / gap[0], r.uni()); } }
/** 竿身错开一格：先是一小团木头似的闷响，外头裹着碳素薄壳的脆。每一格粗细都不一样，听不出是哪个音。f 多粗 */
function crunch(o: Float32Array, t: number, f: number, a: number, r: Rand, ms = 7) { const j = () => 1 + 0.2 * r.bi(), s = Math.floor(t * R), n = Math.floor(R * 0.0042 * ms), v = new Svf(R).set(f * j(), 1.2), w = new Svf(R).set(f * 2.7 * j(), 1), k = 1000 / (ms * R); for (let i = 0; i < n && s + i < o.length; i++) { const x = r.bi(), e = Math.exp(-i * k) * Math.min(1, i / 9); v.p(x); w.p(x); o[s + i]! += (1.9 * v.bp + 0.8 * w.bp) * e * a; } modes(o, R, t, [[f * j(), 0.45, 0.016], [f * 2.2 * j(), 0.5, 0.011], [f * 4.3 * j(), 0.35, 0.007]], 0.7 * a); nick(o, t, 1.3, 0.55 * a, r); }
/** 一把错动：从 t0 起到 t1，每格隔 gap 秒，忽长忽短、忽轻忽重 */
function creak(o: Float32Array, t0: number, t1: number, gap: [number, number], f: [number, number], a: number, r: Rand, ms = 7) { for (let t = t0; t < t1; t += gap[0] * Math.pow(gap[1] / gap[0], r.uni())) crunch(o, t, lerp(f[0], f[1], r.uni()), a * (0.4 + 0.6 * r.uni()) * (0.45 + 0.55 * Math.sin(Math.PI * clamp((t - t0) / (t1 - t0) + 0.12))), r, ms); }
/** 一直响着的那几层错动、嗡、打滑：一簇一簇的，簇里紧、簇间喘一口。尾巴折回开头 */
function clump(sec: number, seed: number, gap: [number, number], many: [number, number], rest: [number, number], hit: (o: Float32Array, t: number, a: number, r: Rand) => void) { const n = Math.floor(R * sec), o = new Float32Array(n + 2400), r = new Rand(seed); let t = 0.004; const end = sec + 0.09; while (t < end) { const k = Math.round(lerp(many[0], many[1], r.uni())), v = 0.55 + 0.45 * r.uni(); for (let i = 0; i < k && t < end; i++) { hit(o, t, v * (0.5 + 0.5 * r.uni()), r); t += gap[0] * Math.pow(gap[1] / gap[0], r.uni()); } t += rest[0] * Math.pow(rest[1] / rest[0], r.uni()); } drive(o, 1.5); const x = wrap(o, n); filt(x, 'hp', 170, R); level([x], R, -18, 0.95, 1); return x; }
/** 细裂：尼龙一丝一丝崩开，啪 */
const crackle = (o: Float32Array, t: number, a: number, r: Rand) => { nick(o, t, 3.2, 1.5 * a, r, 6); modes(o, R, t, [[2650 * (1 + 0.1 * r.bi()), 0.6, 0.009], [5400 * (1 + 0.1 * r.bi()), 0.7, 0.006], [1180, 0.35, 0.008]], a); };
/** 泄力盘、线轮各备几档快慢，常驻层在两档之间换 */
export const DRAG = [22, 33, 49, 74] as const, CRANK = [13, 19.5, 29, 44] as const, /** 细密的泄力盘，四档 */ FINE = [52, 78, 117, 175.5] as const;
/** 好渔轮的泄力片：又轻又细的一小格，密起来就是顺顺的一声「吱——」 */
const fine = (o: Float32Array, t: number, a: number, r: Rand) => { const j = () => 1 + 0.2 * r.bi(); modes(o, R, t, [[1500 * j(), 0.35, 0.004], [2600 * j(), 0.6, 0.0032], [4300 * j(), 0.7, 0.0024], [6900 * j(), 0.4, 0.0016]], a); nick(o, t, 0.5, 0.5 * a, r); };
const LOOP = {
  /** 出线：泄力盘咔咔咔咔，四档 */
  drag0: () => train(DRAG[0], 1.9, click, 201, 0.2), drag1: () => train(DRAG[1], 1.7, click, 202, 0.2), drag2: () => train(DRAG[2], 1.5, click, 203, 0.24), drag3: () => train(DRAG[3], 1.7, click, 204, 0.3),
  /** 出线，细密的那一种 */
  fine0: () => train(FINE[0], 1.7, fine, 231, 0.12), fine1: () => train(FINE[1], 1.6, fine, 232, 0.13), fine2: () => train(FINE[2], 1.5, fine, 233, 0.15), fine3: () => train(FINE[3], 1.4, fine, 234, 0.18),
  /** 线吃着劲：一层顺顺的摩擦声，忽轻忽重。多亮由外头那道滤波照着拉力拧 */
  draw() { const n = Math.floor(R * 2.6), o = new Float32Array(n + 4800), r = new Rand(235), v = new Svf(R), w = new Svf(R).set(4200, 0.5); let e = 0.8, to = 1; for (let i = 0; i < o.length; i++) { if (i % 1700 === 0) to = 0.55 + 0.7 * r.uni(); if ((i & 63) === 0) v.set(1500 + 500 * e, 0.5); e += (to - e) * 0.0016; const x = r.bi(); v.p(x); w.p(x); o[i] = (v.bp + 0.6 * w.bp) * e; } const x = wrap(o, n); filt(x, 'hp', 500, R); level([x], R, -20, 0.95, 1); return x; },
  /** 湿麻绳勒在木头上：闷、软、慢，一股一股地错 */
  hide: () => clump(3.3, 236, [0.05, 0.12], [2, 5], [0.12, 0.4], (o, t, a, r) => { const s = Math.floor(t * R), v = new Svf(R).set(330 + 170 * r.uni(), 0.8), w = new Svf(R).set(1100 + 500 * r.uni(), 0.7), n = 1150; for (let i = 0; i < n && s + i < o.length; i++) { const x = r.bi(), e = Math.min(1, i / 130) * Math.exp(-i / 300); v.p(x); w.p(x); o[s + i]! += (1.7 * v.bp + 0.5 * w.bp) * e * a; } }),
  /** 收线：棘爪嗒嗒嗒，四档。再慢的就一颗一颗单放 */
  crank0: () => train(CRANK[0], 2.1, pawl, 211, 0.1), crank1: () => train(CRANK[1], 1.8, pawl, 212, 0.11), crank2: () => train(CRANK[2], 1.6, pawl, 213, 0.14), crank3: () => train(CRANK[3], 1.8, pawl, 214, 0.2),
  /** 轮子转起来：轴承顺顺的唰，细细密密，没有调子 */
  bearing() { const n = Math.floor(R * 2.2), o = new Float32Array(n + 4800), r = new Rand(221), v = new Svf(R), w = new Svf(R).set(5200, 0.6); let e = 1, to = 1; for (let i = 0; i < o.length; i++) { if (i % 61 === 0) { to = 0.55 + 0.9 * r.uni(); v.set(2100 + 500 * r.bi(), 0.7); } e += (to - e) * 0.02; const x = r.bi(); v.p(x); w.p(x); o[i] = (v.bp + 0.55 * w.bp) * e; } const x = wrap(o, n); filt(x, 'hp', 700, R); level([x], R, -20, 0.95, 1); return x; },
  /** 竿身吃着劲：嘎、嘎嘎，粗粗的一格一格，簇间喘一口 */
  bind: () => clump(3.1, 215, [0.022, 0.056], [3, 8], [0.07, 0.2], (o, t, a, r) => crunch(o, t, 300 + 210 * r.uni(), a, r, 6)),
  /** 绷得快到头了：更密、更硬，像要撕开 */
  tear: () => clump(2.7, 216, [0.013, 0.036], [4, 10], [0.05, 0.13], (o, t, a, r) => { crunch(o, t, 420 + 460 * r.uni(), a, r, 3.6); if (r.uni() < 0.22) crackle(o, t + 0.004, 0.5 * a, r); }),
  /** 尼龙线绷着抖：嗡嗡嗡，粗糙的一粒一粒，间隔乱，听不出音高 */
  buzz: () => clump(2.9, 217, [0.016, 0.042], [5, 14], [0.03, 0.12], (o, t, a, r) => { const s = Math.floor(t * R), v = new Svf(R).set(420 + 420 * r.uni(), 0.7), w = new Svf(R).set(2300 + 1300 * r.uni(), 0.8), n = 420; for (let i = 0; i < n && s + i < o.length; i++) { const x = r.bi(), e = Math.min(1, i / 26) * Math.exp(-i / 90); v.p(x); w.p(x); o[s + i]! += (1.5 * v.bp + 0.8 * w.bp) * e * a; } }),
  /** 手在摇、线却往外滑：咔咔咔咔，爪子咬不住，一格一格硬跳过去 */
  skid: () => clump(2.6, 218, [0.03, 0.056], [6, 14], [0.012, 0.05], (o, t, a, r) => { crunch(o, t, 560 + 240 * r.uni(), 0.7 * a, r, 5); click(o, t + 0.001, 0.9 * a, r); click(o, t + 0.009 + 0.005 * r.uni(), 0.45 * a, r); }),
  /** 摇把飞转：呼、呼、呼，一圈一阵风。只有风，没有调子 */
  whirl() { const sec = 1.92, turn = 0.12, n = Math.floor(R * sec), o = new Float32Array(n + 4800), r = new Rand(219), v = new Svf(R), w = new Svf(R).set(2600, 0.6); let a = 1; for (let i = 0; i < o.length; i++) { const u = (i / R / turn) % 1; if (i % Math.floor(turn * R) === 0) a = 0.7 + 0.3 * r.uni(); const e = Math.pow(0.5 + 0.5 * Math.cos(TAU * (u - 0.42)), 1.7); if ((i & 31) === 0) v.set(560 + 620 * e, 0.8); const x = r.bi(); v.p(x); w.p(x); o[i] = (v.bp + 0.3 * w.bp * e) * (0.1 + 0.9 * e) * a; } const x = wrap(o, n); filt(x, 'hp', 260, R); level([x], R, -20, 0.95, 1); return x; },
  /** 尼龙线吃着劲：极细的一道嗞，忽轻忽重，全是六七千赫兹上的碎沫 */
  nylon() { const n = Math.floor(R * 2.7), o = new Float32Array(n + 4800), r = new Rand(222), b = new Biquad('bp', 6500, R, 1.7), c = new Biquad('hp', 3800, R, 0.8); let e = 0, to = 0; for (let i = 0; i < o.length; i++) { if (i % 1100 === 0) to = Math.pow(r.uni(), 1.6); e += (to - e) * 0.0022; const x = r.bi() * 0.35 + (r.uni() < 0.03 ? 3.4 * r.bi() : 0); o[i] = c.p(b.p(x)) * (0.3 + e); } const x = wrap(o, n); level([x], R, -20, 0.95, 1); return x; },
  /** 线从轮上一圈圈脱出去：嘶，松松的 */
  peel() { const n = Math.floor(R * 1.9), o = new Float32Array(n + 4800), r = new Rand(223), v = new Svf(R), w = new Svf(R).set(6800, 0.8); let e = 1, to = 1; for (let i = 0; i < o.length; i++) { if (i % 240 === 0) { to = 0.35 + r.uni(); v.set(3100 + 700 * r.bi(), 0.8); } e += (to - e) * 0.012; const x = r.bi(); v.p(x); w.p(x); o[i] = (v.bp + 0.5 * w.bp) * e; } const x = wrap(o, n); filt(x, 'hp', 900, R); level([x], R, -20, 0.95, 1); return x; },
  /** 侧着拽，线和鱼身子把水切开：哗哗的一片，亮，里头有碎珠 */
  shear() { const n = Math.floor(R * 2.3), o = new Float32Array(n + 7200), r = new Rand(224), v = new Svf(R), w = new Svf(R); bubbles(o, R, { dur: 2.55, n: 130, f: [1100, 4600], amp: 0.5, seed: 225, early: 1, rise: 0.5 }); let e = 1, to = 1; for (let i = 0; i < o.length; i++) { if (i % 900 === 0) to = 0.45 + 0.9 * r.uni(); if ((i & 63) === 0) { v.set(1500 + 700 * e, 0.6); w.set(3600, 0.7); } e += (to - e) * 0.002; const x = r.bi(); v.p(x); w.p(x); o[i]! += (v.bp * 0.24 + w.bp * 0.12) * e; } const x = wrap(o, n); filt(x, 'hp', 480, R); level([x], R, -20, 0.95, 1); return x; },
  /** 船被它拖着走：船底犁开水，一团一团闷闷地翻 */
  plow() { const n = Math.floor(R * 2.5), o = new Float32Array(n + 7200), r = new Rand(226), v = new Svf(R), w = new Svf(R); bubbles(o, R, { dur: 2.7, n: 70, f: [240, 900], amp: 0.5, seed: 227, early: 1, rise: 0.5 }); let e = 0.6, to = 1; for (let i = 0; i < o.length; i++) { if (i % 2300 === 0) to = 0.3 + 0.95 * r.uni(); if ((i & 31) === 0) { v.set(300 + 230 * e, 0.8); w.set(900, 0.6); } e += (to - e) * 0.0011; const x = r.bi(); v.p(x); w.p(x); o[i]! += (v.bp * 0.6 + w.bp * 0.16) * e; } const x = wrap(o, n); filt(x, 'hp', 170, R); level([x], R, -20, 0.95, 1); return x; },
  /** 骑在浪上滑水：轻快的细沫子，沙沙地往后飞 */
  skim() { const n = Math.floor(R * 2.1), o = new Float32Array(n + 7200), r = new Rand(228), v = new Svf(R); bubbles(o, R, { dur: 2.35, n: 150, f: [1700, 5600], amp: 0.5, seed: 229, early: 1, rise: 0.4 }); let e = 1, to = 1; for (let i = 0; i < o.length; i++) { if (i % 620 === 0) { to = 0.5 + 0.8 * r.uni(); v.set(3400 + 600 * r.bi(), 0.6); } e += (to - e) * 0.004; v.p(r.bi()); o[i]! += v.bp * 0.2 * e; } const x = wrap(o, n); filt(x, 'hp', 900, R); level([x], R, -20, 0.95, 1); return x; },
  /** 沙丁在水面上蹭来蹭去：一大片细碎的水珠 */
  patter() { const n = Math.floor(R * 2.6), o = new Float32Array(n + 7200); bubbles(o, R, { dur: 2.85, n: 210, f: [850, 4300], amp: 0.8, seed: 14, early: 1, rise: 0.6 }); const r = new Rand(8), v = new Svf(R); for (let i = 0; i < o.length; i++) { if ((i & 63) === 0) v.set(3600 + 900 * Math.sin(i * 0.0021), 0.8); v.p(r.bi()); const w = TAU * i / n; o[i]! += v.bp * 0.05 * (1 + Math.sin(w * 23 + 2 * Math.sin(w * 7))); } const x = wrap(o, n); level([x], R, -20, 0.95, 1); return x; },
  /** 大鱼抢食，水面开了锅：细密的一大片，不带咚咚的大泡 */
  boil() { const n = Math.floor(R * 2.4), o = new Float32Array(n + 5400), r = new Rand(44), v = new Svf(R); bubbles(o, R, { dur: 2.6, n: 190, f: [520, 2800], amp: 0.7, seed: 45, early: 1, rise: 0.5 }); let a = 0; for (let i = 0; i < o.length; i++) { if ((i & 63) === 0) { const w = TAU * i / n; v.set(1150 + 320 * Math.sin(w * 5), 0.7); a = 0.2 * (1 + 0.35 * Math.sin(w * 3 + Math.sin(w * 2))); } v.p(r.bi()); o[i]! += v.bp * a; } const x = wrap(o, n); filt(x, 'hp', 320, R); level([x], R, -20, 0.95, 1); return x; },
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
  // ── 线、轮、竿 ──
  /** 收得慢时棘爪一格一格的，三颗换着用 */
  tickA() { const o = buf(0.05, R); pawl(o, 0.0005, 1, new Rand(231)); return one(o, -17, 0.03, 260); },
  tickB() { const o = buf(0.05, R); pawl(o, 0.0005, 1, new Rand(232)); return one(o, -17, 0.03, 260); },
  tickC() { const o = buf(0.05, R); pawl(o, 0.0005, 1, new Rand(233)); return one(o, -17, 0.03, 260); },
  /** 竿身弯下去：嘎——吱。四个样子，粗、近，一格一格顿着走 */
  groanA() { const o = buf(0.62, R), r = new Rand(301); creak(o, 0.002, 0.33, [0.019, 0.042], [290, 420], 1, r, 9); creak(o, 0.37, 0.52, [0.008, 0.019], [620, 980], 0.75, r, 5); drive(o, 1.9); return one(o, -13, 0.12, 170); },
  groanB() { const o = buf(0.4, R), r = new Rand(302); creak(o, 0.002, 0.3, [0.022, 0.05], [270, 380], 1, r, 10); drive(o, 2); return one(o, -13, 0.12, 170); },
  groanC() { const o = buf(0.86, R), r = new Rand(303); creak(o, 0.002, 0.24, [0.014, 0.034], [330, 520], 0.8, r, 8); creak(o, 0.29, 0.6, [0.021, 0.055], [280, 400], 1, r, 9); creak(o, 0.63, 0.76, [0.009, 0.02], [560, 900], 0.6, r, 5); drive(o, 1.9); return one(o, -13, 0.14, 170); },
  groanD() { const o = buf(0.36, R), r = new Rand(304); creak(o, 0.002, 0.12, [0.007, 0.018], [680, 1050], 0.8, r, 5); creak(o, 0.15, 0.28, [0.026, 0.05], [300, 400], 1, r, 10); drive(o, 1.9); return one(o, -13.5, 0.1, 170); },
  /** 突然吃上劲：咚——嘣。竿根在手里一沉，线跟着绷直，竿身错开几格 */
  yank() { const o = buf(0.52, R), r = new Rand(305); burst(o, R, { dur: 0.1, f0: 1100, f1: 300, q: 0.7, kind: 'lp', amp: 2.3, a: 0.03, k: 4.5, seed: 306 }); modes(o, R, 0, [[212, 1, 0.085], [335, 0.9, 0.065], [560, 0.6, 0.04], [980, 0.35, 0.02]], 1.1); nick(o, 0, 2.4, 0.8, r); const b = 0.088; crunch(o, b, 640, 1.6, r, 9); modes(o, R, b, [[720, 0.8, 0.036], [1310, 0.8, 0.024], [2550, 0.6, 0.013], [4300, 0.3, 0.007]], 1.1); nick(o, b, 2, 1.4, r); creak(o, 0.13, 0.36, [0.014, 0.04], [360, 620], 0.55, r, 7); drive(o, 1.7); return one(o, -10.5, 0.1, 140); },
  /** 竿身轻轻咯吱：蓄力甩竿、拖小船的粗绳用 */
  rodA() { const o = buf(0.3, R), r = new Rand(241); strainAt(o, 0.002, 4, 430, 1, r, [0.009, 0.026]); strainAt(o, 0.115, 9, 700, 0.8, r, [0.004, 0.016]); return one(o, -17, 0.06, 260); },
  rodB() { const o = buf(0.18, R); strainAt(o, 0.002, 7, 540, 1, new Rand(242), [0.004, 0.02]); return one(o, -16.5, 0.05, 260); },
  rodC() { const o = buf(0.46, R); strainAt(o, 0.002, 17, 480, 1, new Rand(243), [0.006, 0.05]); return one(o, -17.5, 0.08, 260); },
  rodD() { const o = buf(0.16, R), r = new Rand(244); strainAt(o, 0.002, 2, 390, 1, r, [0.03, 0.06]); strainAt(o, 0.07, 2, 610, 0.6, r, [0.012, 0.03]); return one(o, -17, 0.05, 240); },
  /** 线快断了：一丝一丝崩开，三个样子 */
  papA() { const o = buf(0.05, R); crackle(o, 0.0005, 1, new Rand(251)); return one(o, -16, 0.03, 500); },
  papB() { const o = buf(0.06, R), r = new Rand(252); crackle(o, 0.0005, 1, r); crackle(o, 0.017, 0.5, r); return one(o, -16, 0.03, 500); },
  papC() { const o = buf(0.05, R), r = new Rand(253); crackle(o, 0.0005, 0.55, r); crackle(o, 0.009, 1, r); return one(o, -16, 0.03, 500); },
  /** 绷着的线上弹开一颗水珠 */
  bead() { const o = buf(0.05, R), r = new Rand(254); modes(o, R, 0, [[3300, 1, 0.012], [5250, 0.5, 0.008]]); nick(o, 0, 1.5, 0.5, r); return one(o, -24, 0.03, 900); },
  /** 真断了：一声干脆的炸响，线头抽回来，竿身空磕两下。没有余音 */
  snap() { const o = buf(0.62, R), r = new Rand(255); nick(o, 0.0005, 3, 4.6, r, 3); nick(o, 0.0022, 26, 2.4, r, 5); modes(o, R, 0.0005, [[430, 1.1, 0.045], [820, 1.1, 0.03], [1250, 1, 0.024], [2700, 1.1, 0.016], [5200, 0.9, 0.009]], 1.5); burst(o, R, { t: 0.03, dur: 0.42, f0: 4800, f1: 700, q: 0.9, amp: 0.8, a: 0.06, k: 4, seed: 261 }); burst(o, R, { t: 0.012, dur: 0.16, f0: 6200, f1: 1700, q: 0.8, amp: 0.55, a: 0.04, k: 5, seed: 256 }); for (const [t, a] of [[0.062, 0.6], [0.118, 0.34], [0.151, 0.2]] as const) { modes(o, R, t, [[470, 0.9, 0.03], [1090, 0.7, 0.018], [2300, 0.4, 0.009]], a); nick(o, t, 1.5, 0.3 * a, r); } drive(o, 2); return one(o, -5.5, 0.05, 190); },
  /** 线由松一下绷直：竿尖被拽得一沉，嘣，水珠甩开 */
  tug() { const o = buf(0.26, R), r = new Rand(257); modes(o, R, 0, [[318, 0.9, 0.05], [742, 1, 0.032], [1660, 0.6, 0.016], [3300, 0.3, 0.007]]); nick(o, 0, 2.4, 1, r); for (let i = 0; i < 9; i++) modes(o, R, 0.012 + 0.13 * r.uni(), [[2600 + 2800 * r.uni(), 0.13 + 0.12 * r.uni(), 0.01]]); return one(o, -15.5, 0.05, 240); },
  /** 又磨掉它一截：竿根在手里一顿，咚。空心碳管的声，带着轮座磕一下，不拖尾 */
  thunk() { const o = buf(0.2, R), r = new Rand(258); modes(o, R, 0, [[272, 0.85, 0.075], [548, 1, 0.055], [1265, 0.6, 0.026], [2600, 0.35, 0.011]]); nick(o, 0, 2, 0.9, r); pawl(o, 0.021, 0.4, r); return one(o, -14, 0.06, 210); },
  /** 绳子勒上柱子：粗绳在石头上蹭过去，嚓啦 */
  zip() { const o = buf(0.42, R), r = new Rand(259); let t = 0.004; while (t < 0.3) { const u = t / 0.3; modes(o, R, t, [[1080 * (1 + 0.25 * r.bi()), 0.8, 0.012], [2300 * (1 + 0.25 * r.bi()), 0.7, 0.008], [3900, 0.3, 0.005]], (0.3 + 0.7 * r.uni()) * Math.min(1, (1 - u) * 5)); t += 0.003 + 0.011 * r.uni(); } burst(o, R, { dur: 0.36, f0: 1600, f1: 2600, q: 0.7, amp: 0.6, a: 0.2, k: 4, seed: 260 }); return one(o, -16, 0.12, 400); },
  /** 钩子松了：铁钩在牙缝里咯噔、一滑 */
  rusty() { const o = buf(0.24, R), r = new Rand(261); for (const [t, a] of [[0.002, 1], [0.034, 0.55], [0.095, 0.9], [0.112, 0.5], [0.126, 0.36]] as const) { modes(o, R, t, [[1180 * (1 + 0.1 * r.bi()), 0.8, 0.02], [2640 * (1 + 0.1 * r.bi()), 0.8, 0.013], [4700, 0.4, 0.007]], a); nick(o, t, 1.6, 0.5 * a, r); } return one(o, -16, 0.06, 400); },
  /** 泄了气：嘘—— */
  sigh() { const o = buf(0.75, R); burst(o, R, { dur: 0.7, f0: 2600, f1: 620, q: 0.8, amp: 1, a: 0.1, k: 2.8, seed: 71, curve: 0.7 }); return one(o, -17); },
  // ── 大家伙换段 ──
  /** 水底下压上来的一声低吼：全是水和气，一阵一阵地滚，不是哪个音 */
  growl() { const o = buf(1.35, R), r = new Rand(311); burst(o, R, { dur: 1.3, f0: 210, f1: 620, q: 0.7, amp: 1.8, a: 0.2, k: 3, seed: 312 }); burst(o, R, { t: 0.12, dur: 1.15, f0: 700, f1: 1700, q: 0.6, amp: 0.4, a: 0.24, k: 3.2, seed: 313 }); for (let t = 0.03; t < 1.2; t += 0.018 + 0.036 * r.uni()) { const u = t / 1.2; crunch(o, t, 230 + 190 * r.uni(), (0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05))) * (0.5 + 0.5 * r.uni()), r, 16); } bubbles(o, R, { t: 0.1, dur: 1.1, n: 46, f: [230, 900], amp: 0.6, seed: 314, early: 0.8, rise: 0.5 }); drive(o, 1.8); return one(o, -11.5, 0.25, 130); },
  /** 整个砸回海里：先是一大片肉拍实在水面上，水墙往外推，再哗啦啦落好一阵 */
  slam() { const o = buf(2.5, R); burst(o, R, { dur: 0.16, f0: 4600, f1: 700, q: 0.6, kind: 'lp', amp: 3, a: 0.02, k: 3.6, seed: 321 }); burst(o, R, { dur: 0.3, f0: 420, f1: 190, q: 0.8, amp: 3, a: 0.03, k: 3.4, seed: 322 }); burst(o, R, { t: 0.02, dur: 1.5, f0: 1500, f1: 480, q: 0.5, amp: 1.9, a: 0.05, k: 3, seed: 323 }); burst(o, R, { t: 0.2, dur: 2.2, f0: 2400, f1: 3600, q: 0.5, amp: 0.75, a: 0.16, k: 2.6, seed: 324 }); bubbles(o, R, { t: 0.35, dur: 1.9, n: 110, f: [500, 3600], amp: 0.6, seed: 325, early: 0.9 }); drive(o, 1.5); return one(o, -8, 0.2, 130); },
  // ── 冲刺、侧拉、浪 ──
  /** 油门一把推到底：轰——。一下一下的点火越赶越密，后头接一直响着的那层 */
  roar() { const o = buf(0.72, R), r = new Rand(271); let t = 0.002; while (t < 0.6) { const u = t / 0.6, a = Math.min(1, 0.45 + u * 3) * Math.pow(1 - u, 0.7), j = 1 + 0.05 * r.bi(); modes(o, R, t, [[205 * j, 0.5, 0.022], [455 * j, 1, 0.015], [1020 * j, 0.75, 0.009], [2150, 0.4, 0.005]], a * (0.8 + 0.2 * r.uni())); nick(o, t, 4, 0.28 * a, r); t += (1 + 0.1 * r.bi()) / (62 + 95 * Math.min(1, u * 1.8)); } drive(o, 2.1); burst(o, R, { t: 0.05, dur: 0.6, f0: 900, f1: 2900, q: 0.6, amp: 0.32, a: 0.35, k: 4, seed: 272 }); return one(o, -14, 0.12, 190); },
  /** 力气用光，马达呛住：咳、咳，噗 */
  cough() { const o = buf(0.6, R), r = new Rand(273); for (const [t, a] of [[0.002, 1], [0.028, 0.6], [0.15, 0.8], [0.179, 0.4], [0.33, 0.5]] as const) { modes(o, R, t, [[196, 0.7, 0.045], [432, 1, 0.03], [905, 0.6, 0.016]], a); burst(o, R, { t, dur: 0.075, f0: 1500, f1: 500, q: 0.6, kind: 'lp', amp: 0.9 * a, a: 0.05, k: 5, seed: 274 + Math.floor(t * 100) }); nick(o, t, 3, 0.3 * a, r); } return one(o, -14.5, 0.1, 190); },
  /** 侧着一拽，拽动了：哗，水被切开一道 */
  carve() { const o = buf(0.85, R); burst(o, R, { dur: 0.8, f0: 1100, f1: 3300, q: 0.55, amp: 1.2, a: 0.3, k: 3.8, seed: 281, curve: 0.7 }); bubbles(o, R, { t: 0.14, dur: 0.6, n: 34, f: [1200, 4400], amp: 0.45, seed: 282 }); return one(o, -15, 0.12, 420); },
  /** 它猛一扭头换边：尾巴抽在水上，啪——哗 */
  thrash() { const o = buf(0.9, R); burst(o, R, { dur: 0.1, f0: 600, f1: 2600, q: 0.9, amp: 0.7, a: 0.85, k: 4, seed: 283 }); burst(o, R, { t: 0.085, dur: 0.045, f0: 4200, f1: 1600, q: 0.6, kind: 'lp', amp: 2, a: 0.02, k: 5, seed: 284 }); burst(o, R, { t: 0.095, dur: 0.7, f0: 1300, f1: 3000, q: 0.5, amp: 1.1, a: 0.08, k: 3.8, seed: 285 }); bubbles(o, R, { t: 0.18, dur: 0.6, n: 36, f: [800, 3800], amp: 0.5, seed: 286 }); return one(o, -13, 0.12, 260); },
  /** 一道浪推过来：呼——哗 */
  heave() { const o = buf(1.75, R); burst(o, R, { dur: 1.1, f0: 330, f1: 1150, q: 0.55, amp: 1.3, a: 0.7, k: 4, seed: 287 }); burst(o, R, { t: 0.62, dur: 1.1, f0: 1500, f1: 3100, q: 0.5, amp: 0.95, a: 0.18, k: 3.4, seed: 288 }); bubbles(o, R, { t: 0.75, dur: 0.85, n: 54, f: [900, 4000], amp: 0.45, seed: 289 }); return one(o, -14, 0.2, 220); },
  /** 骑上去了：船头一翘，唰地滑起来 */
  mount() { const o = buf(0.7, R); burst(o, R, { dur: 0.62, f0: 1000, f1: 4400, q: 0.7, amp: 1, a: 0.35, k: 4, seed: 290, curve: 0.7 }); bubbles(o, R, { t: 0.12, dur: 0.5, n: 30, f: [1600, 5200], amp: 0.4, seed: 291 }); return one(o, -16, 0.12, 500); },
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
  /** 竿子猛地一扬：啪，竿身弹直，水珠甩了一路 */
  crack() { const o = buf(0.3, R), r = new Rand(262); nick(o, 0.0005, 5, 2, r, 5); modes(o, R, 0.0005, [[520, 0.8, 0.035], [1190, 0.9, 0.02], [2800, 0.5, 0.01]]); burst(o, R, { t: 0.004, dur: 0.17, f0: 900, f1: 4200, q: 0.9, amp: 0.8, a: 0.4, k: 5, seed: 95 }); bubbles(o, R, { t: 0.03, dur: 0.22, n: 16, f: [1500, 4600], amp: 0.5, seed: 96 }); return one(o, -12.5, 0.05, 330); },
  /** 破水：嘭！底下一大口闷气顶开水面，水柱跟着往上蹿 */
  gout() { const o = buf(0.8, R); burst(o, R, { dur: 0.09, f0: 2600, f1: 900, q: 0.6, kind: 'lp', amp: 2, a: 0.04, k: 4, seed: 97 }); glide(o, 0, 0.17, (u) => 236 + 210 * u, (u) => 1.3 * Math.exp(-2.6 * u), 0.6); burst(o, R, { t: 0.02, dur: 0.72, f0: 1000, f1: 3800, q: 0.6, amp: 1.25, a: 0.1, k: 3.4, seed: 98, curve: 0.7 }); bubbles(o, R, { t: 0.14, dur: 0.6, n: 40, f: [900, 4000], amp: 0.5, seed: 99, early: 0.9 }); return one(o, -11, 0.14, 210); },
  /** 挣脱：吃着的劲一下没了，线啪地弹开，竿尖空抖几下 */
  slack() { const o = buf(0.5, R), r = new Rand(263); nick(o, 0.0005, 4, 2.2, r, 5); modes(o, R, 0.0005, [[640, 0.8, 0.025], [1500, 0.9, 0.015], [3300, 0.5, 0.008]]); burst(o, R, { t: 0.006, dur: 0.24, f0: 5000, f1: 1500, q: 0.7, amp: 0.7, a: 0.06, k: 4.5, seed: 119 }); let t = 0.07, a = 0.5; for (let i = 0; i < 6; i++) { modes(o, R, t, [[430 * (1 + 0.05 * r.bi()), 0.9, 0.022], [990, 0.6, 0.012]], a); nick(o, t, 1, 0.25 * a, r); t += 0.052 + 0.02 * r.uni(); a *= 0.72; } return one(o, -13, 0.05, 260); },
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
