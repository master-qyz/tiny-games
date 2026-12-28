// 大活、零号金库、回家、灯会 的声音。五个 sfx*.js 都导出同样三样，audio/sfx.js、loops.js、core/haptics.js 固定引它们，加声音只改这个文件：
//   sfx(def, K)   登记一次性音效：def(名字, 响度dB, (r, 变体号) => 波形, { n gap poly room jit duck })；K 是 sfx.js 里现成的零件（thud metal shards creak whooshy coin coins paper play …）
//   loops(K)      返回循环音 { 名字: { lv, gen } }；K = { bed, am, wrap, cfilt }
//   HAPTIC        { 名字: [重 0–1, 轻 0–1, 毫秒] }，跟着同名音效一起震
// 后台线程也引这个文件，所以这里不许引界面、画面的东西。后面几章的大活照着往下加就行。
import { buf, SR, perc, hump, line, slide, filt, ring, hiss, tone, voice, add, drive, fade, loopify } from './dsp.js';

/** 一米宽的大金币自己的那一声：低、厚，尾巴里两条挨得很近的音在打拍子 */
const gong = (x, t, g, d = 1, k = 1) => { ring(x, t, [[196 * k, 0.8, 1.5 * d], [197.6 * k, 0.6, 1.4 * d], [431 * k, 0.55, 0.9 * d], [742 * k, 0.36, 0.55 * d], [1180 * k, 0.22, 0.34 * d], [1710 * k, 0.12, 0.2 * d], [2620 * k, 0.05, 0.12 * d]], g, 0.0008); };
/** 猫喉咙里那一声咕噜：一粒一粒的低音 */
const purr = (x, t, d, r, g = 1, hz = 25) => {
  const n = Math.floor(d * hz); for (let i = 0; i < n; i++) { const s = i / n, a = Math.sin(Math.PI * Math.min(1, s * 1.1 + 0.05)) ** 0.7 * (i & 1 ? 0.72 : 1), u = t + i / hz + (r() - 0.5) * 0.004; tone(x, u, 0.045, { f: slide(118 - s * 22, 62, 0.02), env: perc(0.003, 0.038), g: g * a * 0.9 }); hiss(x, u, 0.03, { f: 420, q: 0.8, env: perc(0.002, 0.024), g: g * a * 0.55, rng: r }); }
};

export function sfx(def, K) {
  const { thud, metal, creak, whooshy, paper, play } = K;
  // ---------------- 猫头门
  def('catknock', -19, (r, v) => { // 笃笃，里头是空的；猫在梦里哼了一声
    const x = buf(1.15); for (const [t, g] of [[0, 1], [0.15, 0.85]]) { thud(x, t, r, { f: 150, d: 0.12, g: 0.9 * g, nz: 0.5, nf: 700 }); ring(x, t, [[262, 0.6, 0.34], [408, 0.4, 0.26], [655, 0.3, 0.18], [1090, 0.12, 0.09]], g, 0.0008); }
    add(x, voice([[0.07, 210 + v * 24, 320, 1500, 2600, 0.35, 0.15, 1400], [0.14, 268 + v * 24, 480, 1700, 2700, 0.6, 0.1, 1500], [0.17, 196, 300, 1200, 2500, 0.3, 0.12, 1100]], r), 0.46, 0.55); return fade(x, 0.0008, 0.12);
  }, { n: 2, poly: 1, gap: 0.3, room: 1 });
  def('catpurr', -17, (r) => { const x = buf(1.15); purr(x, 0, 0.42, r, 0.9, 27); purr(x, 0.52, 0.55, r, 1, 24); return fade(filt(x, 'lp', 1700, 0.7), 0.004, 0.1); }, { poly: 1, gap: 0.3 }); // 咕噜，咕噜
  def('catjaw', -13, (r) => { // 半个铁头往上掀：锁一松，一格一格吱上去，到顶哐一下
    const x = buf(1.7); thud(x, 0, r, { f: 72, d: 0.2, g: 1, nz: 0.8 }); metal(x, 0.01, r, 310, 6, 0.3, 0.6); creak(x, 0.06, 0.66, r, { rate: (s) => 46 + s * 74, modes: [[168, 0.5, 0.07], [342, 0.42, 0.05], [710, 0.2, 0.03]], g: 0.9 });
    for (let i = 0; i < 6; i++) metal(x, 0.1 + i * 0.1, r, 520 + i * 46, 3, 0.05, 0.26); thud(x, 0.74, r, { f: 58, d: 0.3, g: 1.2, nz: 0.7 }); ring(x, 0.74, [[131, 0.7, 0.8], [262, 0.4, 0.55], [523, 0.16, 0.3]], 0.8, 0.001);
    add(x, voice([[0.1, 170, 420, 900, 2400, 0.4, 0.3, 1200], [0.34, 236, 820, 1180, 2600, 0.8, 0.22, 1600], [0.3, 150, 380, 800, 2300, 0.35, 0.3, 1000]], r), 0.72, 0.5); return fade(drive(x, 1.3), 0.0008, 0.3); // 打了个大哈欠
  }, { poly: 1, gap: 0.6, room: 1, duck: [0.55, 0.7] });
  def('cattongue', -19, (r) => { const x = buf(0.75); whooshy(x, 0, 0.4, r, 260, 760, 420, 1.1, 0.8); for (let i = 0; i < 7; i++) hiss(x, 0.03 + i * 0.05, 0.05, { f: 520 + i * 40, q: 0.7, env: hump(0.012, 0.01, 0.024), g: 0.5, rng: r }); thud(x, 0.42, r, { f: 96, d: 0.12, g: 0.9, nz: 0.8, nf: 380 }); tone(x, 0.43, 0.2, { f: slide(420, 150, 0.05), env: perc(0.004, 0.13), g: 0.2 }); return fade(filt(x, 'lp', 2400, 0.7), 0.003, 0.08); }, { poly: 1, gap: 0.5 }); // 红绒毯子一路铺出来，啪嗒
  // ---------------- 大金币
  def('coinup', -16, (r) => { const x = buf(1.1); creak(x, 0, 0.16, r, { rate: () => 90, modes: [[540, 0.3, 0.03], [980, 0.2, 0.02]], g: 0.3 }); tone(x, 0.02, 0.3, { f: line([0, 150], [0.26, 330]), wave: 'tri', env: hump(0.2, 0.02, 0.07), g: 0.3 }); gong(x, 0.28, 0.6, 0.6, 1.18); thud(x, 0.28, r, { f: 104, d: 0.12, g: 0.8, nz: 0.6 }); return fade(x, 0.003, 0.25); }, { poly: 2, gap: 0.2, room: 1 }); // 扶正，站稳那一下
  def('coinbump', -13.5, (r, v) => { const x = buf(1.8); thud(x, 0, r, { f: 66, d: 0.24, g: 1.2, nz: 0.9, nf: 520 }); gong(x, 0.002, 1, 1, [1, 1.06, 0.95][v]); hiss(x, 0, 0.05, { f: 2100, q: 0.5, env: perc(0.0005, 0.035), g: 0.8, rng: r }); return fade(drive(x, 1.4), 0.0006, 0.5); }, { n: 3, poly: 2, gap: 0.14, room: 1, duck: [0.65, 0.4], jit: 0.02 });
  def('coinpush', -16, (r) => { const x = buf(0.9); whooshy(x, 0, 0.42, r, 220, 950, 480, 1.1, 0.9); add(x, voice([[0.04, 190, 420, 1100, 2400, 0.3, 0.3, 1400], [0.12, 262, 620, 1050, 2500, 0.8, 0.2, 1500]], r), 0, 0.5); gong(x, 0.07, 0.34, 0.5, 1.1); hiss(x, 0.1, 0.6, { f: line([0, 500], [0.6, 260]), q: 0.8, env: hump(0.05, 0.12, 0.4), g: 0.7, rng: r, rough: 0.6, grain: 0.009 }); return fade(x, 0.002, 0.2); }, { poly: 1, gap: 0.2 }); // 嘿——推出去
  def('coindrop', -13, (r) => { // 倒下来打转：呜嗡、呜嗡，越转越快，啪地贴住地
    const x = buf(2.3); thud(x, 0, r, { f: 62, d: 0.24, g: 1, nz: 0.8 }); gong(x, 0, 0.8, 0.8); let t = 0.3, gap = 0.27, i = 0; while (t < 1.72) { const k = Math.min(1, t / 1.7), g = 0.62 - k * 0.3; ring(x, t, [[210 + k * 260, 0.7, 0.1 + gap * 0.5], [470 + k * 420, 0.4, 0.06 + gap * 0.3], [1050 + k * 700, 0.2, 0.05]], g, 0.004); hiss(x, t, Math.min(0.06, gap), { f: 900 + k * 900, q: 0.8, env: hump(0.006, 0.004, 0.02), g: 0.34 * g, rng: r }); t += gap; gap *= 0.86; if (++i > 60 || gap < 0.022) gap = 0.022; }
    thud(x, 1.74, r, { f: 84, d: 0.16, g: 0.9, nz: 0.9 }); metal(x, 1.74, r, 392, 4, 0.2, 0.3); return fade(x, 0.0006, 0.4);
  }, { poly: 1, gap: 0.4, room: 1, duck: [0.6, 0.6] });
  def('coinflat', -13.5, (r) => { const x = buf(1.05); thud(x, 0, r, { f: 58, d: 0.26, g: 1.3, nz: 1, nf: 360 }); gong(x, 0, 0.42, 0.4, 0.9); tone(x, 0.03, 0.34, { f: line([0, 1250], [0.08, 1780], [0.34, 560]), wave: 'tri', env: line([0, 0], [0.02, 0.6], [0.2, 0.5], [0.34, 0]), g: 0.3 }); for (let i = 0; i < 6; i++) paper(x, 0.32 + i * 0.075, 0.06, r, { f: 1700 + r() * 800, g: 0.42 * (1 - i / 8) }); return fade(x, 0.0006, 0.12); }, { poly: 1, gap: 0.3, duck: [0.65, 0.4] }); // 噗叽，压成一张纸
  def('coinpop', -17, (r) => { const x = buf(0.8); for (let i = 0; i < 4; i++) paper(x, i * 0.045, 0.05, r, { f: 1500 + i * 500, g: 0.5 }); const f = (s) => (240 + 420 * (1 - Math.exp(-s * 9))) * (1 + 0.12 * Math.exp(-s * 5) * Math.sin(s * 95)); tone(x, 0.16, 0.5, { f, env: perc(0.004, 0.36), g: 0.7 }); tone(x, 0.16, 0.3, { f: (s) => f(s) * 2.02, env: perc(0.003, 0.18), g: 0.25 }); hiss(x, 0.16, 0.04, { f: 1300, q: 0.7, env: perc(0.001, 0.03), g: 0.7, rng: r }); return fade(x, 0.001, 0.08); }, { poly: 2, gap: 0.12 }); // 抖一抖，啵地鼓回来
  def('bigload', -12.5, (r) => { // 上车：弹簧一沉，再弹一下，三声小号
    const x = buf(2.1); thud(x, 0, r, { f: 52, d: 0.32, g: 1.4, nz: 0.9, nf: 420 }); gong(x, 0.004, 0.7, 0.8, 0.94); creak(x, 0.05, 0.4, r, { rate: (s) => 120 - s * 120, modes: [[230, 0.5, 0.05], [610, 0.3, 0.03], [1240, 0.12, 0.02]], g: 0.6 }); thud(x, 0.34, r, { f: 78, d: 0.16, g: 0.6 }); for (const [n, t, d, g] of [['D4', 0.42, 0.11, 0.7], ['G4', 0.56, 0.11, 0.8], ['B4', 0.7, 0.62, 1], ['G4', 0.7, 0.62, 0.6], ['D4', 0.7, 0.62, 0.5]]) play(x, 'brass', n, t, d, g); return fade(x, 0.0006, 0.4);
  }, { poly: 1, gap: 0.8, room: 1, duck: [0.5, 1] });
  def('coachspin', -18, (r) => { const x = buf(1.35); for (let i = 0; i < 3; i++) whooshy(x, i * 0.12, 0.17, r, 420, 1300 - i * 200, 620, 0.9 - i * 0.2); tone(x, 0, 0.5, { f: (s) => 520 + 170 * Math.sin(s * 38) - s * 380, wave: 'tri', env: hump(0.02, 0.24, 0.2), g: 0.35 }); thud(x, 0.5, r, { f: 118, d: 0.14, g: 0.9, nz: 0.7 }); for (let i = 0; i < 5; i++) tone(x, 0.62 + i * 0.12, 0.09, { f: line([0, 2300 + (i % 2) * 420], [0.05, 2900], [0.09, 2500]), env: hump(0.01, 0.03, 0.04), g: 0.18 * (1 - i * 0.13) }); return fade(x, 0.002, 0.06); }, { poly: 2, gap: 0.2 }); // 转一圈坐下，头上小鸟叫
  // ---------------- 回家路上、装上去
  def('roofbell', -24, (r, v) => { const x = buf(1.2), f = [880, 987.8, 830.6][v]; ring(x, 0, [[f, 0.7, 0.8], [f * 1.006, 0.4, 0.7], [f * 2.62, 0.3, 0.3], [f * 4.9, 0.08, 0.1]], 1, 0.0008); thud(x, 0, r, { f: 260, d: 0.04, g: 0.3, nz: 0.4 }); return fade(x, 0.0006, 0.3); }, { n: 3, poly: 3, gap: 0.12, jit: 0.02, room: 1 });
  def('partfly', -20, (r) => { const x = buf(1.35); [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => ring(x, i * 0.11, [[f, 0.5, 0.42], [f * 2.76, 0.12, 0.14]], 0.8 - i * 0.05, 0.002)); hiss(x, 0, 1.1, { f: line([0, 900], [0.55, 3600], [1.1, 1500]), q: 1.4, env: hump(0.5, 0.05, 0.5), g: 0.4, rng: r }); return fade(x, 0.003, 0.3); }, { poly: 1, gap: 0.4, room: 1 });
  def('catfit', -14, (r) => { // 纸箱子闷闷一沉，卡住了，后面跟一个暖和的和弦
    const x = buf(1.7); thud(x, 0, r, { f: 92, d: 0.18, g: 1.2, nz: 1.1, nf: 300 }); for (let i = 0; i < 3; i++) paper(x, 0.01 + i * 0.04, 0.05, r, { f: 760 + i * 260, g: 0.6 }); metal(x, 0.09, r, 660, 4, 0.12, 0.4); for (const [n, t, g] of [['C5', 0.18, 0.55], ['E5', 0.23, 0.5], ['G5', 0.28, 0.5], ['C6', 0.35, 0.6]]) play(x, 'vibes', n, t, 0.9, g); return fade(x, 0.0008, 0.4);
  }, { poly: 1, gap: 0.3, room: 1, duck: [0.6, 0.7] });
  def('catcreak', -21, (r) => { const x = buf(0.95); creak(x, 0, 0.42, r, { rate: (s) => 60 + s * 70, modes: [[210, 0.5, 0.05], [430, 0.35, 0.03], [820, 0.15, 0.02]], g: 0.9 }); for (let i = 0; i < 4; i++) paper(x, 0.05 + i * 0.09, 0.06, r, { f: 620 + i * 90, g: 0.5 }); thud(x, 0.6, r, { f: 130, d: 0.1, g: 0.8, nz: 0.8, nf: 300 }); return fade(filt(x, 'lp', 2600, 0.7), 0.003, 0.08); }, { poly: 1, gap: 0.3 }); // 箱子往前栽，被顶回去
  def('neonfizz', -20, (r) => { const x = buf(0.85), on = (s) => (Math.sin(s * 61) + Math.sin(s * 23.7) > 0.1 ? 1 : 0.06); tone(x, 0, 0.8, { f: 120, wave: 'saw', env: (s) => on(s) * hump(0.01, 0.66, 0.1)(s), g: 0.4 }); tone(x, 0, 0.8, { f: 241, wave: 'sqr', duty: 0.3, env: (s) => on(s) * 0.4, g: 0.24 }); hiss(x, 0, 0.8, { f: 3400, q: 0.7, env: (s) => on(s) * hump(0.01, 0.66, 0.1)(s), g: 0.4, rng: r, rough: 0.85, grain: 0.003 }); return fade(filt(x, 'hp', 90, 0.7), 0.002, 0.05); }, { poly: 1, gap: 0.3 }); // 霓虹管接触不良
  def('neondie', -16, (r) => { const x = buf(1.2); hiss(x, 0, 0.3, { f: line([0, 5200], [0.3, 1400]), q: 0.6, env: perc(0.0006, 0.24), g: 1.1, rng: r, rough: 0.8, grain: 0.003 }); ring(x, 0, [[1420, 0.4, 0.05], [2850, 0.2, 0.03]], 1, 0.0004); tone(x, 0.02, 0.85, { f: line([0, 236], [0.7, 58], [0.85, 46]), wave: 'saw', env: line([0, 0], [0.02, 0.6], [0.5, 0.3], [0.85, 0]), g: 0.34 }); thud(x, 0.86, r, { f: 88, d: 0.12, g: 0.6 }); return fade(filt(x, 'hp', 40, 0.7), 0.0008, 0.08); }, { poly: 1, gap: 0.3, room: 2, duck: [0.55, 0.6] }); // 滋——灭了
  def('windowpop', -19, (r) => { const x = buf(1); ring(x, 0, [[900, 0.5, 0.02], [2100, 0.3, 0.014]], 1, 0.0004); thud(x, 0.002, r, { f: 210, d: 0.05, g: 0.5, nz: 0.6 }); play(x, 'vibes', 'G5', 0.03, 0.7, 0.7); play(x, 'vibes', 'D6', 0.09, 0.6, 0.45); return fade(x, 0.0005, 0.3); }, { poly: 2, gap: 0.1, room: 1 }); // 啪，一扇窗亮了
}

export const loops = (K) => ({
  // 一米宽的金币在石板地上滚：低低的滚动声，边上一圈齿一格一格咬过砖缝，时不时嗡一下。rate = 滚多快
  coinroll: { lv: -23, rate: [0.7, 1.35], lp: (l, k) => 700 + k * 1500 + l * 900, fade: 0.06, gen: (r) => {
    const o = loopify(K.bed(1.6, r, [{ f: 170, q: 0.8, g: 1, rough: 0.5, grain: 0.012 }, { f: 760, q: 0.8, g: 0.4, rough: 0.7, grain: 0.005 }]), 0.25), n = K.wrap(1.6, 0.5, (x) => { for (let i = 0; i < 16; i++) ring(x, i * 0.1 + r() * 0.006, [[392, 0.4, 0.06], [880, 0.22, 0.035], [1760, 0.1, 0.02]], (i % 4 ? 0.3 : 0.6), 0.001); for (const [t, g] of [[0, 0.5], [0.8, 0.34]]) ring(x, t, [[196, 0.8, 0.45], [198, 0.5, 0.4]], g, 0.02); });
    for (let i = 0; i < o.length && i < n.length; i++) o[i] += n[i]; return o;
  } },
});

export const HAPTIC = {
  catknock: [0.12, 0.2, 60], catpurr: [0.16, 0.12, 420], catjaw: [0.5, 0.3, 320], cattongue: [0.1, 0.2, 80], coinup: [0.35, 0.3, 90], coinbump: [0.7, 0.4, 150], coinpush: [0.3, 0.3, 110], coindrop: [0.7, 0.5, 420], coinflat: [0.6, 0.4, 150], coinpop: [0.1, 0.35, 70],
  bigload: [0.9, 0.5, 260], coachspin: [0.15, 0.3, 160], roofbell: [0, 0.1, 24], partfly: [0, 0.18, 120], catfit: [0.5, 0.35, 140], catcreak: [0.12, 0.16, 120], neonfizz: [0, 0.2, 200], neondie: [0.25, 0.3, 160], windowpop: [0.05, 0.2, 40],
};
