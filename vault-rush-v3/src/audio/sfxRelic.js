// 老物件 的声音。五个 sfx*.js 都导出同样三样，audio/sfx.js、loops.js、core/haptics.js 固定引它们，加声音只改这个文件：
//   sfx(def, K)   登记一次性音效：def(名字, 响度dB, (r, 变体号) => 波形, { n gap poly room jit duck })；K 是 sfx.js 里现成的零件（thud metal shards creak whooshy coin coins paper play …）
//   loops(K)      返回循环音 { 名字: { lv, gen } }；K = { bed, am, wrap, cfilt }
//   HAPTIC        { 名字: [重 0–1, 轻 0–1, 毫秒] }，跟着同名音效一起震
// 后台线程也引这个文件，所以这里不许引界面、画面的东西。名字一律 rl_ 开头。
import { SR, buf, perc, hump, line, slide, filt, ring, hiss, tone, voice, add, drive, fade } from './dsp.js';
import * as setB from './sfxRelicB.js'; // 第二套单开一个文件，由这里一起登记。以后几套照样
import * as setC from './sfxRelicC.js'; // 后六件

const cat = (x, segs, r, t = 0, g = 1) => add(x, voice(segs, r), t, g); // 把一段嗓音叠进去
/** 铜锅的泛音：不是整数倍，所以一听就是口锅，不是钟。d 尾巴多长 */
const copper = (x, t, f, d, g) => ring(x, t, [[f, 0.6, d], [f * 1.51, 0.45, d * 0.8], [f * 2.13, 0.34, d * 0.62], [f * 2.76, 0.26, d * 0.45], [f * 3.9, 0.14, d * 0.28], [f * 5.32, 0.08, d * 0.16]], g, 0.0006);
/** 鹦鹉的嗓子：捏着、带沙。词用 [时长, 音高倍数, 口型一, 口型二] 排 */
const beak = (x, t, f, words, r, g = 1) => { const segs = []; for (const [d, k, a, b, v = 1] of words) segs.push([d, f * k, a, b, 3300, v, v ? 0.3 : 0.75, 2900]); cat(x, segs, r, t, g); };

export function sfx(def, K) {
  setB.sfx(def, K); setC.sfx(def, K);
  const { thud, metal, shards, creak, whooshy, paper, play } = K;
  // ---------------- 公用：听见、看见、拿起、绑好
  // 不知道是什么的那种声音：八音盒两三个音，隔着门也听得出来
  def('rl_hum', -25, (r, v) => { const x = buf(1.7), N = [[659.3, 784, 987.8], [784, 659.3, 1174.7], [587.3, 987.8, 784]][v]; N.forEach((f, i) => ring(x, i * 0.21, [[f, 0.5, 0.7], [f * 2.76, 0.1, 0.2], [f * 5.4, 0.03, 0.07]], 0.9 - i * 0.12, 0.001)); return fade(x, 0.001, 0.4); }, { n: 3, seq: 1, poly: 1, gap: 0.6, room: 2 });
  def('rl_found', -18, (r) => { const x = buf(1.7); [392, 523.3, 659.3, 784].forEach((f, i) => ring(x, i * 0.085, [[f, 0.5, 0.8], [f * 2, 0.22, 0.5], [f * 3.01, 0.08, 0.24]], 0.85, 0.002)); play(x, 'brass', 'C5', 0.34, 0.5, 0.35); for (let i = 0; i < 7; i++) ring(x, 0.4 + r() * 0.5, [[2600 + r() * 1700, 0.14, 0.14]], 0.4, 0.001); return fade(x, 0.001, 0.4); }, { poly: 1, gap: 1, room: 2, duck: [0.55, 0.7] });
  // “噗嘶噗嘶”，有人在墙角叫你
  def('rl_psst', -21, (r) => { const x = buf(0.62); for (const t of [0, 0.27]) { hiss(x, t, 0.03, { f: 900, q: 0.7, env: perc(0.001, 0.02), g: 0.7, rng: r }); hiss(x, t + 0.03, 0.17, { f: line([0, 4200], [0.17, 5200]), q: 1.1, env: hump(0.015, 0.09, 0.06), g: 1, rng: r }); } return fade(x, 0.001, 0.05); }, { poly: 1, gap: 0.8, room: 1 });
  def('rl_friend', -17, (r) => { const x = buf(1.3); metal(x, 0, r, 640, 5, 0.09, 0.7); thud(x, 0.05, r, { f: 120, d: 0.12, g: 0.8 }); creak(x, 0.1, 0.42, r, { rate: (s) => 34 + s * 30, modes: [[310, 0.4, 0.05], [560, 0.3, 0.03]], g: 0.3 }); [523.3, 659.3, 784].forEach((f, i) => ring(x, 0.32 + i * 0.1, [[f, 0.4, 0.5], [f * 2, 0.14, 0.3]], 0.7, 0.002)); return fade(x, 0.001, 0.3); }, { poly: 1, gap: 1, room: 1 });
  def('rl_lift', -21, (r) => { const x = buf(0.5); whooshy(x, 0, 0.26, r, 240, 720, 460, 0.8); thud(x, 0.13, r, { f: 132, d: 0.1, g: 0.8, nz: 0.4, nf: 500 }); ring(x, 0.16, [[587.3, 0.3, 0.2], [880, 0.22, 0.16]], 0.6, 0.003); return fade(x, 0.002, 0.08); }, { poly: 1, gap: 0.2 });
  // 绑带抽紧两下，车顶一沉
  def('rl_tie', -16, (r) => { const x = buf(1.25); thud(x, 0, r, { f: 74, d: 0.24, g: 1, nz: 0.5, nf: 380 }); metal(x, 0.01, r, 210, 6, 0.24, 0.35); for (const t of [0.24, 0.52]) { hiss(x, t, 0.17, { f: line([0, 700], [0.16, 2600]), q: 1.6, env: hump(0.1, 0.03, 0.04), g: 0.9, rng: r }); for (let i = 0; i < 5; i++) metal(x, t + 0.02 + i * 0.028, r, 1500 + i * 90, 3, 0.02, 0.4); ring(x, t + 0.18, [[196 + t * 60, 0.5, 0.12], [392, 0.2, 0.07]], 0.7, 0.001); } return fade(x, 0.001, 0.2); }, { poly: 1, gap: 0.5, room: 1 });
  // ---------------- 大铜锅
  // 没人碰它，自己在那儿咕嘟、盖子轻轻磕
  def('rl_simmer', -24, (r, v) => { const x = buf(1.5); for (let i = 0; i < 9; i++) { const t = i * 0.11 + r() * 0.05; tone(x, t, 0.07, { f: slide(190 + r() * 150, 420 + r() * 160, 0.03), env: perc(0.004, 0.05), g: 0.45 + r() * 0.3 }); } for (let i = 0; i < 3 + v; i++) copper(x, 0.25 + i * 0.13 + r() * 0.03, 470, 0.22, 0.24 - i * 0.03); return fade(x, 0.002, 0.3); }, { n: 2, poly: 1, gap: 0.6, room: 2 });
  def('rl_pot_on', -18, (r) => { const x = buf(1.1); copper(x, 0, 318, 0.55, 0.8); thud(x, 0, r, { f: 170, d: 0.07, g: 0.6 }); copper(x, 0.12, 330, 0.3, 0.3); return fade(x, 0.0006, 0.3); }, { poly: 1, gap: 0.3, room: 1 });
  def('rl_clang', -14.5, (r, v) => { const x = buf(1), f = [322, 346, 305][v]; copper(x, 0, f, 0.42, 1); hiss(x, 0, 0.02, { f: 2600, q: 0.5, env: perc(0.0004, 0.014), g: 0.8, rng: r }); thud(x, 0, r, { f: 190, d: 0.05, g: 0.6 }); copper(x, 0.085, f * 1.03, 0.2, 0.35); return fade(filt(x, 'lp', 5200, 0.6), 0.0005, 0.3); }, { n: 3, poly: 2, gap: 0.2, room: 1 });
  // 咣——！整口锅连着脑袋一起响
  def('rl_gong', -10, (r) => { const x = buf(2.8); copper(x, 0, 164, 1.7, 1.2); copper(x, 0.002, 168.5, 1.5, 0.8); copper(x, 0.004, 322, 0.7, 0.6); thud(x, 0, r, { f: 78, d: 0.3, g: 1.1, nz: 0.8, nf: 700 }); hiss(x, 0, 0.05, { f: 2300, q: 0.5, env: perc(0.0004, 0.035), g: 1.1, rng: r }); for (let i = 0; i < x.length; i++) x[i] *= 1 - 0.28 * (0.5 + 0.5 * Math.sin((i / SR) * 34)); return fade(drive(x, 1.5), 0.0005, 0.8); }, { poly: 1, gap: 0.4, room: 2, duck: [0.22, 1] });
  // ---------------- 鹦鹉
  def('rl_squawk', -21, (r, v) => { const x = buf(1), f = 520 + v * 60; beak(x, 0, f, [[0.03, 0.8, 500, 1900], [0.1, 1.5, 900, 2100], [0.07, 1.1, 700, 1700]], r, 0.9); beak(x, 0.34, f * 0.9, [[0.03, 1, 450, 2000], [0.07, 1.7, 820, 2300], [0.13, 0.9, 620, 1600]], r, 0.75); return fade(filt(x, 'hp', 500, 0.7), 0.002, 0.08); }, { n: 3, poly: 1, gap: 0.8, room: 2 });
  // “有贼！”：两个音节，第二个往上掀
  def('rl_thief', -12.5, (r) => { const x = buf(1.05); beak(x, 0, 480, [[0.04, 0.9, 380, 1500], [0.16, 1, 640, 1150], [0.04, 0.95, 420, 1700, 0.3]], r, 1); beak(x, 0.27, 620, [[0.04, 1, 330, 2500, 0], [0.12, 1.45, 520, 2300], [0.24, 1.2, 760, 1900], [0.06, 0.8, 600, 1700]], r, 1.2); return fade(drive(filt(x, 'hp', 420, 0.7), 2.2), 0.001, 0.08); }, { poly: 1, gap: 0.6, room: 2, duck: [0.45, 0.6] });
  // “往那边跑了！”：五个音节，得意洋洋
  def('rl_thatway', -13.5, (r) => { const x = buf(1.35); [[0, 1.3, 640, 1100], [0.18, 1, 760, 1300], [0.34, 1.05, 520, 1800], [0.52, 1.5, 700, 1200], [0.74, 1.15, 560, 900]].forEach(([t, k, a, b], i) => beak(x, t, 500, [[0.03, k * 0.9, a * 0.7, b, 0.3], [i > 2 ? 0.17 : 0.1, k, a, b], [0.03, k * 0.8, a * 0.8, b, 0.4]], r, 1)); return fade(drive(filt(x, 'hp', 420, 0.7), 1.9), 0.001, 0.1); }, { poly: 1, gap: 0.8, room: 2, duck: [0.55, 0.6] });
  def('rl_shh', -22, (r) => { const x = buf(0.72); hiss(x, 0, 0.62, { f: line([0, 2700], [0.12, 3500], [0.62, 3000]), q: 0.9, env: hump(0.06, 0.32, 0.22), g: 1, rng: r }); return fade(x, 0.004, 0.08); }, { poly: 1, gap: 0.4 });
  // ---------------- 大礼花筒
  def('rl_creak', -23, (r, v) => { const x = buf(1.3); creak(x, 0, 0.5 + v * 0.12, r, { rate: (s) => 26 + s * 34, modes: [[240, 0.5, 0.06], [430, 0.34, 0.04], [760, 0.16, 0.03]], g: 0.5 }); thud(x, 0.62 + v * 0.1, r, { f: 98, d: 0.13, g: 0.6 }); paper(x, 0.72, 0.34, r, { g: 0.35 }); return fade(x, 0.003, 0.2); }, { n: 2, poly: 1, gap: 0.8, room: 2 });
  def('rl_knock', -14, (r) => { const x = buf(0.9); thud(x, 0, r, { f: 92, d: 0.2, g: 1.2, nz: 0.7, nf: 460 }); ring(x, 0, [[208, 0.7, 0.18], [334, 0.4, 0.12], [520, 0.2, 0.08]], 0.9, 0.0008); metal(x, 0.01, r, 890, 5, 0.12, 0.35); return fade(x, 0.0005, 0.2); }, { poly: 2, gap: 0.15, room: 1 });
  // 引信点着：嗤的一声窜起来
  def('rl_spark', -14.5, (r) => { const x = buf(0.95); hiss(x, 0, 0.85, { f: line([0, 1400], [0.09, 5200], [0.85, 3600]), q: 0.7, env: line([0, 0], [0.03, 1], [0.2, 0.55], [0.85, 0]), g: 1.1, rng: r, rough: 0.6, grain: 0.003 }); for (let i = 0; i < 12; i++) ring(x, 0.03 + r() * 0.55, [[2400 + r() * 2600, 0.3, 0.02]], 0.8, 0.0005); return fade(x, 0.001, 0.12); }, { poly: 1, gap: 0.5, room: 1, duck: [0.5, 0.5] });
  // 一炮：低、短、胸口能感觉到；后头是漫天彩纸和一嗓子铜号
  def('rl_boom', -8.5, (r) => {
    const x = buf(3); thud(x, 0, r, { f: 36, d: 0.8, g: 1.6, nz: 1.3, nf: 760 }); thud(x, 0.004, r, { f: 82, d: 0.32, g: 1.2 }); hiss(x, 0, 0.75, { f: line([0, 3200], [0.75, 420]), q: 0.35, env: perc(0.0006, 0.5), g: 1.5, rng: r }); ring(x, 0.002, [[118, 0.7, 0.5], [204, 0.4, 0.3]], 1, 0.0008);
    for (let i = 0; i < 26; i++) hiss(x, 0.3 + r() * 1.7, 0.05, { f: 2600 + r() * 2600, q: 1, env: perc(0.004, 0.035), g: 0.16 * (1 - i / 34), rng: r }); play(x, 'brass', 'G4', 0.42, 0.13, 0.4); play(x, 'brass', 'C5', 0.58, 0.55, 0.5); shards(x, 0.5, 6, 0.8, 0.07, r); return fade(drive(x, 2.1), 0.0004, 0.8);
  }, { poly: 1, gap: 0.6, room: 2, duck: [0.12, 1.4] });
}

export const loops = (K) => {
  const { bed, am } = K;
  return {
    ...setC.loops(K),
    // 引信嘶嘶地烧
    rl_fuse: { lv: -21, room: 1, gen: (r) => am(am(bed(1, r, [{ f: 5200, q: 0.9, g: 1, rough: 0.6, grain: 0.002 }, { f: 2600, q: 1.4, g: 0.5 }]), 27, 0.45), 8, 0.3) },
  };
};

export const HAPTIC = {
  ...setB.HAPTIC, ...setC.HAPTIC,
  rl_found: [0.2, 0.5, 160], rl_friend: [0.2, 0.4, 120], rl_lift: [0.1, 0.25, 50], rl_tie: [0.5, 0.35, 180], rl_pot_on: [0.2, 0.35, 90], rl_clang: [0.15, 0.4, 70], rl_gong: [0.9, 0.7, 420],
  rl_thief: [0.1, 0.5, 160], rl_thatway: [0, 0.4, 120], rl_knock: [0.55, 0.3, 130], rl_spark: [0.2, 0.6, 200], rl_boom: [1, 0.9, 520],
};
