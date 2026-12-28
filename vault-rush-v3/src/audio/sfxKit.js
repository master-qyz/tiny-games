// 道具、招牌、手艺、突发 的声音。五个 sfx*.js 都导出同样三样，audio/sfx.js、loops.js、core/haptics.js 固定引它们，加声音只改这个文件：
//   sfx(def, K)   登记一次性音效：def(名字, 响度dB, (r, 变体号) => 波形, { n gap poly room jit duck })；K 是 sfx.js 里现成的零件（thud metal shards creak whooshy coin coins paper play …）
//   loops(K)      返回循环音 { 名字: { lv, gen } }；K = { bed, am, wrap, cfilt }
//   HAPTIC        { 名字: [重 0–1, 轻 0–1, 毫秒] }，跟着同名音效一起震
// 后台线程也引这个文件，所以这里不许引界面、画面的东西。
import { buf, SR, perc, hump, line, slide, filt, ring, hiss, tone, voice, add, drive, fade, loopify } from './dsp.js';

const cat = (x, segs, r, t = 0, g = 1) => add(x, voice(segs, r), t, g); // 把一段嗓音叠进去
/** 哨音：一根细笛子里有颗小珠子在滚。pts 是音高折线，tr 是颤多快 */
const pipe = (x, t, d, r, pts, tr, g = 1) => {
  const f = line(...pts), w = (s) => f(s) * (1 + (tr ? 0.035 * Math.sin(s * tr * 6.283) : 0)), e = (s) => hump(0.012, d - 0.05, 0.035)(s) * (tr ? 0.72 + 0.28 * Math.sin(s * tr * 6.283 + 1) : 1);
  tone(x, t, d, { f: w, env: e, g: g * 0.55 }); tone(x, t, d, { f: (s) => w(s) * 2.01, env: e, g: g * 0.12 }); hiss(x, t, d, { f: (s) => w(s) * 1.02, q: 5, env: e, g: g * 0.9, rng: r });
};

export function sfx(def, K) {
  const { thud, metal, shards, creak, whooshy, paper, play } = K;
  // ---------------- 飞派
  def('brick', -21, (r) => { const x = buf(0.42); hiss(x, 0, 0.2, { f: line([0, 700], [0.18, 2600]), q: 0.9, env: hump(0.02, 0.1, 0.07), g: 0.9, rng: r }); tone(x, 0.19, 0.12, { f: slide(210, 460, 0.03), env: perc(0.002, 0.1), g: 0.9 }); ring(x, 0.192, [[980, 0.3, 0.05], [1620, 0.14, 0.03]], 0.8, 0.0008); thud(x, 0.2, r, { f: 120, d: 0.08, g: 0.5, nz: 0.2 }); return fade(x, 0.001, 0.06); }, { gap: 0.08 }); // 噗——啵
  def('catchpaw', -15, (r) => { const x = buf(1); thud(x, 0, r, { f: 84, d: 0.16, g: 1.1, nz: 0.5, nf: 320 }); hiss(x, 0, 0.09, { f: 900, q: 0.5, env: perc(0.003, 0.07), g: 0.5, rng: r }); for (const [t, f, g] of [[0.04, 2349, 0.6], [0.1, 2793, 0.45], [0.17, 3520, 0.3]]) ring(x, t, [[f, 0.5, 0.42], [f * 1.51, 0.18, 0.2], [f * 2.4, 0.06, 0.1]], g, 0.0008); return fade(filt(x, 'lp', 7200, 0.6), 0.0006, 0.2); }, { poly: 1, gap: 0.2, room: 1, duck: [0.5, 0.35] }); // 闷闷一声加铃铛
  def('flip', -23, (r, v) => { const x = buf(0.2); for (const [t, g] of [[0, 0.6], [0.045 + v * 0.008, 1]]) { metal(x, t, r, 760 + v * 90, 4, 0.035, 0.7 * g); ring(x, t, [[420, 0.5, 0.03], [1180, 0.3, 0.02]], g, 0.0006); hiss(x, t, 0.012, { f: 2600, q: 0.6, env: perc(0.0004, 0.009), g: 0.6 * g, rng: r }); } return fade(x, 0.0004, 0.04); }, { n: 3, gap: 0.05, jit: 0.02 });
  def('airhorn', -14.5, (r) => { const x = buf(0.95), e = (s) => line([0, 0], [0.02, 1], [0.1, 0.35], [0.14, 1], [0.7, 0.92], [0.85, 0])(s); for (const [f, g] of [[349.2, 0.4], [440, 0.36], [523.3, 0.3]]) { tone(x, 0, 0.86, { f: (s) => f * (1 + 0.05 * Math.exp(-s * 26)), wave: 'saw', env: e, g }); tone(x, 0, 0.86, { f: f * 1.004, wave: 'sqr', duty: 0.36, env: e, g: g * 0.4 }); } hiss(x, 0, 0.86, { f: 2100, q: 0.6, env: e, g: 0.14, rng: r }); return fade(drive(filt(x, 'lp', 3600, 0.7), 1.7), 0.002, 0.08); }, { poly: 1, gap: 0.5, room: 1, duck: [0.35, 0.8] }); // F 大三和弦，和配乐不打架
  def('boing', -17, (r) => { const x = buf(0.75), f = (s) => (170 + 260 * Math.exp(-s * 4.2)) * (1 + 0.16 * Math.exp(-s * 3) * Math.sin(s * 88)); tone(x, 0, 0.7, { f, env: perc(0.003, 0.62), g: 0.8 }); tone(x, 0, 0.6, { f: (s) => f(s) * 2.02, env: perc(0.003, 0.34), g: 0.34 }); tone(x, 0, 0.4, { f: (s) => f(s) * 3.9, wave: 'tri', env: perc(0.002, 0.16), g: 0.16 }); thud(x, 0, r, { f: 96, d: 0.09, g: 0.6, nz: 0.5 }); creak(x, 0.02, 0.16, r, { rate: () => 120, modes: [[1900, 0.3, 0.02]], g: 0.12 }); return fade(x, 0.001, 0.12); }, { gap: 0.08, jit: 0.05 });
  def('pffft', -20, (r) => { const x = buf(1.35), e = line([0, 0], [0.02, 1], [0.5, 0.75], [1.1, 0.35], [1.3, 0]); hiss(x, 0, 1.3, { f: line([0, 3100], [1.3, 900]), q: 0.9, env: (s) => e(s) * (0.72 + 0.28 * Math.sin(s * (95 - s * 45))), g: 1, rng: r, rough: 0.4 }); tone(x, 0.05, 1.1, { f: (s) => 330 - 190 * s + 18 * Math.sin(s * 70), wave: 'saw', env: (s) => e(s) * 0.12, g: 1 }); return fade(x, 0.002, 0.1); }, { poly: 1, gap: 0.4 });
  // ---------------- 高派
  def('bungee', -17.5, (r) => { const x = buf(0.55); hiss(x, 0, 0.22, { f: line([0, 500], [0.2, 3400]), q: 2.2, env: hump(0.14, 0.02, 0.05), g: 1.2, rng: r }); tone(x, 0.02, 0.2, { f: line([0, 150], [0.18, 520]), wave: 'tri', env: hump(0.12, 0.02, 0.05), g: 0.35 }); hiss(x, 0.21, 0.04, { f: 2300, q: 0.5, env: perc(0.0004, 0.03), g: 1.5, rng: r }); thud(x, 0.21, r, { f: 170, d: 0.09, g: 1, nz: 0.8 }); metal(x, 0.215, r, 1500, 3, 0.05, 0.3); tone(x, 0.22, 0.26, { f: (s) => 190 + 34 * Math.sin(s * 150) * Math.exp(-s * 14), wave: 'tri', env: perc(0.002, 0.2), g: 0.3 }); return fade(x, 0.001, 0.08); }, { poly: 2, gap: 0.12 }); // 嗖——啪
  // ---------------- 响派
  def('hammerup', -22, (r) => { const x = buf(0.5); whooshy(x, 0, 0.46, r, 180, 620, 1250, 1.2, 0.9); creak(x, 0.03, 0.2, r, { rate: (s) => 40 + s * 60, modes: [[520, 0.3, 0.03], [880, 0.2, 0.02]], g: 0.16 }); return fade(x, 0.01, 0.05); }, { poly: 1, gap: 0.2 });
  def('hammer', -9.5, (r, v) => {
    const x = buf(1.7); thud(x, 0, r, { f: 46, d: 0.44, g: 1.4, nz: 1.1, nf: 620 }); thud(x, 0.003, r, { f: 118, d: 0.18, g: 1.1 }); metal(x, 0, r, 196 + v * 14, 10, 0.7, 1, 0.0006); metal(x, 0.002, r, 640, 6, 0.22, 0.5);
    hiss(x, 0, 0.34, { f: line([0, 2600], [0.34, 700]), q: 0.45, env: perc(0.0005, 0.24), g: 1.3, rng: r, rough: 0.5, grain: 0.004 }); for (let i = 0; i < 9; i++) thud(x, 0.12 + i * 0.05 + r() * 0.04, r, { f: 190 + r() * 160, d: 0.05, g: 0.34 * (1 - i / 11), nz: 0.7 }); // 掉渣
    shards(x, 0.05, 7, 0.4, 0.12, r); return fade(drive(x, 1.9), 0.0004, 0.5);
  }, { n: 2, poly: 2, gap: 0.2, room: 1, duck: [0.3, 0.6] });
  def('megaphone', -18, (r, v) => { // 电流一声，再咿呀一句听不出词的话。三种音高轮着来
    const x = buf(1.25), f = [150, 188, 226][v]; tone(x, 0, 0.09, { f: 1180, wave: 'sqr', env: hump(0.004, 0.06, 0.02), g: 0.12 }); hiss(x, 0, 1.15, { f: 1900, q: 0.7, env: hump(0.02, 1, 0.1), g: 0.05, rng: r, rough: 0.8 });
    cat(x, [[0.1, f, 520, 1100, 2500, 0.9, 0.1, 1800], [0.13, f * 1.25, 760, 1250, 2600, 1, 0.1, 2000], [0.05, f * 1.1, 400, 1500, 2500, 0.1, 0.5, 2600], [0.16, f * 1.4, 360, 2050, 2900, 1, 0.08, 2400], [0.05, f, 500, 1200, 2400, 0.05, 0.5, 2200], [0.12, f * 1.18, 820, 1300, 2600, 1, 0.1, 2000], [0.3, f * (v === 1 ? 1.5 : 0.92), 450, 880, 2300, 0.9, 0.1, 1700]], r, 0.1, 1);
    return fade(drive(filt(filt(x, 'hp', 420, 0.8), 'lp', 3100, 1.1), 3.2), 0.002, 0.08);
  }, { n: 3, seq: 1, poly: 1, gap: 0.35, room: 1 });
  // ---------------- 险、静、精、人
  def('capeflap', -19, (r, v) => { const x = buf(0.6); for (let i = 0; i < 3 + v; i++) { const t = i * 0.13 + r() * 0.02; whooshy(x, t, 0.15, r, 260, 900 + r() * 300, 420, 1.1, 0.7); hiss(x, t + 0.07, 0.05, { f: 620, q: 0.6, env: perc(0.002, 0.04), g: 1.1, rng: r }); thud(x, t + 0.07, r, { f: 130, d: 0.05, g: 0.34, nz: 0.5 }); } return fade(x, 0.004, 0.08); }, { n: 2, poly: 1, gap: 0.2 });
  def('oleho', -16, (r) => { const x = buf(1.9); for (const [n, t, d, g] of [['A4', 0, 0.12, 0.9], ['A4', 0.15, 0.07, 0.7], ['A4', 0.24, 0.07, 0.75], ['D5', 0.34, 0.34, 1], ['C5', 0.72, 0.1, 0.8], ['D5', 0.84, 0.1, 0.8], ['F5', 0.96, 0.62, 1.1]]) play(x, 'brass', n, t, d, g); play(x, 'brass', 'A4', 0.96, 0.62, 0.55); hiss(x, 0.96, 0.4, { f: 5200, q: 0.5, env: perc(0.002, 0.34), g: 0.12, rng: r }); return fade(x, 0.001, 0.3); }, { poly: 1, gap: 1, room: 1, duck: [0.45, 1.4] });
  def('ticktock', -23, (r) => { const x = buf(0.62); for (const [t, f] of [[0, 1960], [0.28, 1470]]) { ring(x, t, [[f, 0.6, 0.05], [f * 2.3, 0.3, 0.03], [f * 0.41, 0.4, 0.04]], 1, 0.0005); hiss(x, t, 0.008, { f: 3600, q: 0.7, env: perc(0.0003, 0.006), g: 0.6, rng: r }); ring(x, t + 0.012, [[f * 1.7, 0.2, 0.03]], 0.6, 0.0005); } return fade(x, 0.0004, 0.05); }, { poly: 2, gap: 0.2 });
  def('panic', -18, (r, v) => { const x = buf(0.95), f = 340 + v * 70; for (let i = 0; i < 3; i++) cat(x, [[0.03, f, 380, 2100, 2900, 0.3, 0.2, 2400], [0.07, f * 1.35, 520, 1800, 2800, 1, 0.12, 2300], [0.1, f * (1.5 - i * 0.12), 880, 1450, 2800, 1, 0.14, 2200], [0.05, f, 700, 1300, 2600, 0.1, 0.2, 2000]], r, i * 0.26, 1 - i * 0.12); return fade(x, 0.002, 0.08); }, { n: 2, poly: 2, gap: 0.3 }); // 呀呀呀
  def('hushpuff', -31, (r) => { const x = buf(0.2); hiss(x, 0, 0.17, { f: line([0, 520], [0.17, 260]), q: 0.6, type: 'lp', env: hump(0.03, 0.02, 0.11), g: 1.4, rng: r }); tone(x, 0.01, 0.09, { f: slide(130, 82, 0.03), env: perc(0.012, 0.07), g: 0.18 }); return fade(x, 0.004, 0.04); }, { poly: 2, gap: 0.12 });
  def('ahem', -19, (r) => { const x = buf(0.75), h = (t, f, g) => cat(x, [[0.03, f, 480, 1100, 2400, 0.05, 0.7, 1300], [0.09, f * 1.1, 560, 1050, 2400, 0.9, 0.35, 1300], [0.09, f * 0.85, 300, 1000, 2300, 0.6, 0.12, 900]], r, t, g); h(0, 118, 0.85); h(0.3, 132, 1); cat(x, [[0.16, 124, 260, 980, 2200, 0.7, 0.04, 800]], r, 0.42, 0.7); return fade(x, 0.002, 0.08); }, { poly: 1, gap: 0.4 });
  def('sparkle', -22, (r) => { const x = buf(1.1); [1046.5, 1396.9, 1760, 2093, 2793.8].forEach((f, i) => ring(x, i * 0.052, [[f, 0.5, 0.5], [f * 2.76, 0.12, 0.16], [f * 5.4, 0.04, 0.05]], 0.9 - i * 0.08, 0.001)); for (let i = 0; i < 8; i++) ring(x, 0.28 + r() * 0.4, [[3200 + r() * 3000, 0.1, 0.14]], 1 - i / 10, 0.001); return fade(x, 0.001, 0.3); }, { poly: 2, gap: 0.12, room: 1 });
  def('whistle1', -17.5, (r) => { const x = buf(0.42); pipe(x, 0, 0.36, r, [[0, 1900], [0.05, 2350], [0.3, 2350], [0.36, 2050]], 26); return fade(x, 0.002, 0.04); }, { poly: 1, gap: 0.2, room: 1 });
  def('whistle2', -17.5, (r) => { const x = buf(0.48); pipe(x, 0, 0.13, r, [[0, 2100], [0.03, 2480], [0.13, 2400]], 28); pipe(x, 0.19, 0.2, r, [[0, 2200], [0.04, 2620], [0.2, 2480]], 28); return fade(x, 0.002, 0.04); }, { poly: 1, gap: 0.2, room: 1 });
  def('whistle3', -16.5, (r) => { const x = buf(1.05); pipe(x, 0, 0.98, r, [[0, 1900], [0.08, 2420], [0.7, 2560], [0.98, 2150]], 31); return fade(x, 0.002, 0.08); }, { poly: 1, gap: 0.4, room: 1, duck: [0.6, 0.6] });
  // ---------------- 特技、招牌
  def('cablecut', -13, (r) => { const x = buf(1.05); ring(x, 0, [[92, 0.8, 0.5], [187, 0.6, 0.42], [283, 0.4, 0.3], [571, 0.2, 0.16]], 1, 0.0006); hiss(x, 0, 0.03, { f: 1700, q: 0.5, env: perc(0.0004, 0.024), g: 1.5, rng: r }); whooshy(x, 0.06, 0.24, r, 500, 2400, 3600, 1.1, 1.3); hiss(x, 0.29, 0.03, { f: 3400, q: 0.5, env: perc(0.0003, 0.022), g: 2.2, rng: r }); metal(x, 0.31, r, 720, 5, 0.18, 0.4); return fade(drive(x, 1.4), 0.0004, 0.25); }, { poly: 2, gap: 0.2, room: 1, duck: [0.45, 0.4] }); // 嘣——啪
  def('crowd', -17, (r) => { // 一群人“噢——！”：二十来条嗓子，每条起步、音高都差一点
    const x = buf(1.7); for (let i = 0; i < 18; i++) { const f = (i % 3 ? 150 : 250) * (0.86 + r() * 0.34), t = r() * 0.13, d = 0.55 + r() * 0.35; cat(x, [[0.07, f * 0.9, 430, 850, 2500, 0.5, 0.2, 1600], [d * 0.4, f * 1.28, 540, 920, 2550, 1, 0.12, 1600], [d * 0.6, f * 1.05, 470, 820, 2450, 0.85, 0.12, 1500]], r, t, 0.3 + r() * 0.2); }
    hiss(x, 0, 1.4, { f: 1300, q: 0.5, env: hump(0.12, 0.5, 0.75), g: 0.4, rng: r }); for (let i = 0; i < 22; i++) hiss(x, 0.5 + r() * 0.95, 0.018, { f: 1100 + r() * 1200, q: 0.8, env: perc(0.0005, 0.014), g: 0.7 * r(), rng: r }); return fade(x, 0.004, 0.35);
  }, { poly: 1, gap: 0.8, room: 2, duck: [0.55, 1] });
  def('stampseal', -14, (r) => { const x = buf(0.95); paper(x, 0, 0.05, r, { f: 2600, g: 0.4 }); thud(x, 0.05, r, { f: 82, d: 0.17, g: 1.3, nz: 0.8, nf: 460 }); ring(x, 0.05, [[310, 0.5, 0.06], [660, 0.3, 0.04]], 1, 0.0006); for (const [n, t, g] of [['F5', 0.12, 0.6], ['A5', 0.12, 0.45], ['C6', 0.18, 0.55]]) play(x, 'vibes', n, t, 0.55, g); return fade(x, 0.0008, 0.25); }, { poly: 1, gap: 0.3, room: 1, duck: [0.55, 0.45] });
}

/** 循环声 */
export const loops = (K) => ({
  // 地牛上的小电机：一条细细的嗡，加齿轮
  jackmotor: { lv: -29, rate: [0.7, 1.4], gen: (r) => { const o = K.bed(1.4, r, [{ f: 880, q: 1.2, g: 0.22, rough: 0.4, grain: 0.004 }]); tone(o, 0, o.length / SR, { f: 110, wave: 'saw', g: 0.24 }); tone(o, 0, o.length / SR, { f: 440, wave: 'tri', g: 0.12 }); return K.cfilt(K.am(loopify(o, 0.25), 20, 0.3), 'lp', 2200, 0.7); } },
  // 老吸尘器：风声压着一台喘气的电机。rate = 吸得多快
  vacuum: { lv: -26, rate: [0.8, 1.35], lp: (l, k) => 1200 + k * 1600 + l * 800, gen: (r) => { const o = K.bed(1.8, r, [{ f: 640, q: 0.6, g: 0.9, rough: 0.2, grain: 0.01 }, { f: 2300, q: 0.9, g: 0.34 }]); tone(o, 0, o.length / SR, { f: 175, wave: 'saw', g: 0.2 }); tone(o, 0, o.length / SR, { f: 350, wave: 'sqr', duty: 0.3, g: 0.07 }); return K.am(loopify(o, 0.25), 5, 0.18); } },
  // 四个小轮子碾石板：沙沙的滚动加砖缝
  skate: { lv: -27, rate: [0.55, 1.7], lp: (l, k) => 900 + k * 1900, fade: 0.05, gen: (r) => {
    const o = loopify(K.bed(1.2, r, [{ f: 1350, q: 0.7, g: 0.6, rough: 0.5, grain: 0.004 }, { f: 330, q: 0.7, g: 0.8, rough: 0.6, grain: 0.008 }]), 0.25), n = K.wrap(1.2, 0.15, (x) => { for (let i = 0; i < 6; i++) for (const d of [0, 0.032]) ring(x, i * 0.2 + d + r() * 0.006, [[260, 0.5, 0.03], [710, 0.34, 0.022], [1520, 0.16, 0.014]], d ? 0.5 : 0.8, 0.0009); });
    for (let i = 0; i < o.length && i < n.length; i++) o[i] += n[i]; return o;
  } },
  // 引信：嗤嗤冒火星。rate 越来越高
  fuse: { lv: -25, rate: [0.8, 1.7], fade: 0.03, gen: (r) => { const o = K.bed(1, r, [{ f: 4100, q: 0.7, g: 0.6, rough: 0.85, grain: 0.003 }, { f: 1900, q: 0.9, g: 0.5, rough: 0.7, grain: 0.005 }]); return K.cfilt(loopify(o, 0.25), 'lp', 6200, 0.6); } },
});

/** 跟着同名音效一起震：[重, 轻, 毫秒]。hammer catchpaw boing cablecut airhorn capeflap bungee stampseal whistle1 已经在 core/haptics.js 的总表里 */
export const HAPTIC = {
  brick: [0.25, 0.2, 70], flip: [0, 0.2, 30], pffft: [0.1, 0.25, 160], hammerup: [0, 0.15, 60], megaphone: [0, 0.2, 90], oleho: [0.1, 0.4, 160], ticktock: [0, 0.14, 24], panic: [0.1, 0.3, 90], hushpuff: [0, 0.08, 20],
  ahem: [0, 0.12, 40], sparkle: [0, 0.2, 60], whistle2: [0, 0.3, 70], whistle3: [0.1, 0.4, 160], crowd: [0.2, 0.5, 260],
};
