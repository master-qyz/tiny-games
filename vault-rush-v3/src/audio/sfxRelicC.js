// 最后六件老物件（点唱机、发动机、钢琴、不倒翁、龙头、大白鹅）和那两辆庙会的车的声音。写法和 sfxRelic.js 一样，由它顺手叫进来；名字一律 rl_ 开头。
// 后台线程也引这个文件，所以这里不许引界面、画面的东西。
import { buf, SR, mtof, perc, hump, line, slide, filt, ring, hiss, tone, pluck, voice, add, drive, fade } from './dsp.js';

/** 钢琴弦：两根弦差一点点音准，再加一下木槌。d 响多久 */
const string = (x, t, midi, d, g, r) => { const f = mtof(midi); add(x, pluck(f, Math.min(d, x.length / SR - t), { t60: d * 1.5, damp: 0.4, pos: 0.12, bright: 0.62, nz: 0.22, rng: r }), t, g); add(x, pluck(f * 1.0022, Math.min(d, x.length / SR - t), { t60: d * 1.3, damp: 0.46, pos: 0.12, bright: 0.5, nz: 0.2, rng: r }), t, g * 0.7); ring(x, t, [[f * 0.5 + 90, 0.2, 0.04], [410, 0.12, 0.03]], g, 0.0008); };
/** 鹅叫：又扁又冲的一嗓子。f 音高，d 多长 */
const gaa = (x, t, f, d, r, g = 1) => add(x, voice([[0.03, f * 0.8, 620, 1500, 2700, 0.4, 0.4, 2400], [d * 0.55, f * 1.12, 1020, 1750, 2900, 1, 0.3, 2500], [d * 0.45, f * 0.86, 820, 1500, 2700, 0.9, 0.32, 2300], [0.04, f * 0.6, 520, 1200, 2500, 0.1, 0.4, 2000]], r), t, g);
/** 一个铃铛：几颗小珠子在铜壳里 */
const jingle = (x, t, r, g) => { for (let i = 0; i < 4; i++) ring(x, t + i * 0.022 + r() * 0.012, [[2100 + r() * 500, 0.4, 0.12], [3350 + r() * 600, 0.3, 0.08], [5200, 0.12, 0.04]], g * (1 - i * 0.18), 0.0008); };
/** 突突：老发动机响一下 */
const putt = (x, t, r, g, f = 74) => { ring(x, t, [[f, 0.9, 0.08], [f * 2.1, 0.5, 0.05], [f * 4.6, 0.2, 0.03]], g, 0.0014); hiss(x, t, 0.06, { f: 780, q: 0.6, env: perc(0.002, 0.045), g: g * 0.7, rng: r }); };

export function sfx(def, K) {
  const { thud, metal, creak, whooshy, play } = K;
  // ---------------- 老点唱机
  // 隔着门：唱片卡在一句上，三个音来回磨
  def('rl_juke', -23, (r, v) => { const x = buf(1.7), N = [['C5', 'E5', 'G5'], ['G5', 'E5', 'A5'], ['E5', 'C5', 'D5']][v]; N.forEach((n, i) => play(x, 'vibes', n, 0.08 + i * 0.26, 0.5, 0.7)); hiss(x, 0, 1.4, { f: 3400, q: 0.5, env: hump(0.05, 1.1, 0.25), g: 0.16, rng: r, rough: 0.9, grain: 0.012 }); return fade(filt(x, 'lp', 3600, 0.7), 0.003, 0.3); }, { n: 3, seq: 1, poly: 1, gap: 0.9, room: 2 });
  // “沙沙……”：唱针落在空槽里，一圈咔一下
  def('rl_static', -17, (r) => { const x = buf(1.55); hiss(x, 0, 1.5, { f: line([0, 2300], [1.5, 4200]), q: 0.45, env: line([0, 0], [0.05, 0.8], [1.2, 1], [1.5, 0]), g: 0.8, rng: r, rough: 0.85, grain: 0.006 }); for (let i = 0; i < 16; i++) { const t = 0.05 + r() * 1.35; ring(x, t, [[1500 + r() * 2600, 0.5, 0.008]], 0.4 + r() * 0.7, 0.0002); } for (const t of [0.1, 0.55, 1, 1.4]) thud(x, t, r, { f: 170, d: 0.03, g: 0.5 }); return fade(x, 0.004, 0.06); }, { poly: 1, gap: 0.8, room: 1 });
  // 开唱：机械臂咔哒落下
  def('rl_drop', -17, (r) => { const x = buf(0.6); metal(x, 0, r, 820, 4, 0.04, 0.6); thud(x, 0.09, r, { f: 130, d: 0.08, g: 1, nz: 0.4, nf: 600 }); hiss(x, 0.1, 0.35, { f: 2600, q: 0.5, env: perc(0.003, 0.2), g: 0.5, rng: r, rough: 0.7 }); return fade(x, 0.001, 0.1); }, { poly: 1, gap: 0.5, room: 1 });
  // “啪”：一巴掌拍在木壳上，弹簧跟着抖
  def('rl_slap', -14, (r) => { const x = buf(0.7); hiss(x, 0, 0.03, { f: 1900, q: 0.4, env: perc(0.0003, 0.022), g: 1.5, rng: r }); thud(x, 0, r, { f: 142, d: 0.1, g: 1.1, nz: 0.5, nf: 620 }); ring(x, 0.004, [[312, 0.5, 0.08], [498, 0.3, 0.06]], 0.9, 0.0006); for (let i = 0; i < 4; i++) metal(x, 0.05 + i * 0.045, r, 1200 - i * 90, 3, 0.05, 0.25 - i * 0.05); return fade(x, 0.0004, 0.15); }, { poly: 1, gap: 0.2 });
  // 有人忍不住跟着扭
  def('rl_groove', -17, (r) => { const x = buf(0.9); play(x, 'guitar', 'E5', 0, 0.12, 0.8); play(x, 'guitar', 'G5', 0.12, 0.12, 0.8); play(x, 'brass', 'C5', 0.26, 0.2, 0.45); hiss(x, 0.02, 0.05, { f: 6200, q: 0.5, env: perc(0.001, 0.035), g: 0.5, rng: r }); hiss(x, 0.26, 0.07, { f: 5200, q: 0.5, env: perc(0.001, 0.05), g: 0.6, rng: r }); return fade(x, 0.001, 0.2); }, { poly: 2, gap: 0.15, room: 1 });
  // ---------------- 老发动机
  def('rl_putt', -21, (r, v) => { const x = buf(1.5); for (let i = 0; i < 7 + v; i++) putt(x, i * 0.15 + r() * 0.02 + (i > 4 ? 0.06 : 0), r, 0.8 + r() * 0.3); hiss(x, 1.18, 0.2, { f: 1500, q: 0.6, env: hump(0.03, 0.05, 0.1), g: 0.4, rng: r }); return fade(x, 0.002, 0.15); }, { n: 2, poly: 1, gap: 0.8, room: 2 });
  // 漏一滩油：啪嗒，咕叽
  def('rl_drip', -23, (r, v) => { const x = buf(0.45); tone(x, 0, 0.1, { f: slide(230 + v * 30, 120, 0.05), env: perc(0.004, 0.08), g: 0.9 }); hiss(x, 0.02, 0.16, { f: line([0, 700], [0.16, 300]), q: 0.8, env: hump(0.02, 0.03, 0.09), g: 0.8, rng: r, rough: 0.6, grain: 0.006 }); return fade(x, 0.002, 0.08); }, { n: 3, poly: 2, gap: 0.12 });
  // ---------------- 钢琴
  // 隔着门：没人碰，自己叮咚两三个音
  def('rl_plink', -21, (r, v) => { const x = buf(1.9); [[72, 76, 79], [79, 77, 72], [76, 79, 84]][v].forEach((m, i) => string(x, i * 0.2 + (i === 2 ? 0.08 : 0), m, 1.1, 0.8 - i * 0.08, r)); return fade(x, 0.0008, 0.5); }, { n: 3, seq: 1, poly: 1, gap: 0.8, room: 2 });
  // “咚——！”：一胳膊肘砸在低音区，弦全嗡起来
  def('rl_chord', -11, (r, v) => { const x = buf(2.6); thud(x, 0, r, { f: 82, d: 0.24, g: 1.1, nz: 0.7, nf: 480 }); for (const [i, m] of [[36, 43, 48, 51, 54, 60], [34, 41, 46, 49, 53, 58], [38, 44, 50, 53, 57, 63]][v].entries()) string(x, 0.004 + i * 0.009, m, 2, 0.75, r); metal(x, 0.01, r, 240, 6, 0.3, 0.25); return fade(drive(x, 1.5), 0.0006, 0.8); }, { n: 3, poly: 2, gap: 0.25, room: 1, duck: [0.55, 1] });
  // 撞飞人的那一声高音
  def('rl_ping', -14, (r) => { const x = buf(1.4); string(x, 0, 96, 0.9, 1, r); string(x, 0.045, 100, 0.9, 0.7, r); ring(x, 0, [[2093, 0.4, 0.4], [4190, 0.16, 0.2]], 0.8, 0.0006); return fade(x, 0.0005, 0.4); }, { poly: 2, gap: 0.1, room: 1 });
  // 自己弹起来的一小串：街上、花车上用
  def('rl_riff', -16, (r) => { const x = buf(3); [[48, 0], [60, 0], [64, 0.16], [67, 0.3], [72, 0.44], [55, 0.6], [71, 0.6], [67, 0.76], [74, 0.9], [76, 1.06], [48, 1.22], [64, 1.22], [72, 1.22], [79, 1.38], [84, 1.54]].forEach(([m, t]) => string(x, t, m, 1.2, m < 57 ? 0.8 : 0.62, r)); return fade(x, 0.0008, 0.6); }, { poly: 1, gap: 0.8, room: 1 });
  // ---------------- 不倒翁
  // 隔着门：晃一晃，肚子里的铃铛跟着响
  def('rl_bell', -23, (r, v) => { const x = buf(1.5); for (let i = 0; i < 4; i++) { jingle(x, 0.05 + i * (0.3 + v * 0.03), r, 0.7 - i * 0.13); thud(x, 0.02 + i * (0.3 + v * 0.03), r, { f: 120, d: 0.06, g: 0.3 }); } return fade(x, 0.001, 0.25); }, { n: 2, poly: 1, gap: 0.8, room: 2 });
  // 放下以后左右摇
  def('rl_wobble', -19, (r) => { const x = buf(1.7); for (let i = 0; i < 6; i++) { const t = i * 0.25; thud(x, t, r, { f: 104 - i * 3, d: 0.1, g: 0.9 - i * 0.12, nz: 0.3, nf: 260 }); jingle(x, t + 0.05, r, 0.5 - i * 0.07); } return fade(x, 0.001, 0.25); }, { poly: 1, gap: 0.3 });
  // 弹回来：一根大弹簧，咚——嗡
  def('rl_boing', -13.5, (r) => { const x = buf(0.9), f = (s) => (132 + 210 * Math.exp(-s * 5)) * (1 + 0.2 * Math.exp(-s * 3.4) * Math.sin(s * 74)); thud(x, 0, r, { f: 92, d: 0.16, g: 1.2, nz: 0.5, nf: 340 }); tone(x, 0.01, 0.8, { f, env: perc(0.003, 0.66), g: 0.9 }); tone(x, 0.01, 0.6, { f: (s) => f(s) * 2.01, env: perc(0.003, 0.4), g: 0.3 }); jingle(x, 0.06, r, 0.6); return fade(x, 0.0008, 0.2); }, { poly: 2, gap: 0.12, room: 1 });
  // ---------------- 龙头
  // 隔着门：竹骨头和弹簧须窸窸窣窣，下巴“嗒”一合
  def('rl_rattle', -22, (r, v) => { const x = buf(1.4); for (let i = 0; i < 12; i++) ring(x, r() * 0.7, [[900 + r() * 700, 0.4, 0.025], [1900 + r() * 700, 0.2, 0.015]], 0.4 + r() * 0.4, 0.0006); for (const t of [0.78, 0.98 + v * 0.05]) { thud(x, t, r, { f: 210, d: 0.05, g: 0.9, nz: 0.5, nf: 900 }); ring(x, t, [[620, 0.5, 0.05]], 0.7, 0.0006); } jingle(x, 0.4, r, 0.35); return fade(x, 0.002, 0.2); }, { n: 2, poly: 1, gap: 0.8, room: 2 });
  // 甩尾巴：布筒子抡一大圈，铜铃跟着甩
  def('rl_whip', -14.5, (r) => { const x = buf(0.95); whooshy(x, 0, 0.42, r, 260, 1900, 520, 1.3); whooshy(x, 0.1, 0.36, r, 420, 2600, 700, 0.7); for (let i = 0; i < 5; i++) jingle(x, 0.05 + i * 0.08, r, 0.4); hiss(x, 0.34, 0.05, { f: 1500, q: 0.4, env: perc(0.0004, 0.035), g: 0.9, rng: r }); return fade(x, 0.003, 0.2); }, { poly: 1, gap: 0.3 });
  // 扫倒一片：龙吼一嗓子，后头一声锣
  def('rl_roar', -12.5, (r) => { const x = buf(1.8); add(x, voice([[0.06, 96, 380, 900, 2300, 0.5, 0.5, 1200], [0.34, 142, 720, 1150, 2400, 1, 0.45, 1400], [0.26, 104, 520, 980, 2300, 0.8, 0.5, 1200], [0.08, 70, 340, 800, 2200, 0.1, 0.4, 900]], r), 0, 1); ring(x, 0.08, [[214, 0.7, 1.1], [329, 0.5, 0.9], [517, 0.34, 0.6], [853, 0.2, 0.35]], 0.7, 0.002); return fade(drive(x, 1.8), 0.002, 0.4); }, { poly: 1, gap: 0.4, room: 1, duck: [0.5, 0.8] });
  // ---------------- 大白鹅
  def('rl_honk', -20, (r, v) => { const x = buf(1.1); gaa(x, 0, 268 + v * 22, 0.2, r, 0.9); gaa(x, 0.34, 236 + v * 18, 0.26, r, 0.7); return fade(filt(x, 'hp', 260, 0.7), 0.003, 0.15); }, { n: 3, poly: 1, gap: 0.8, room: 2, jit: 0.05 });
  def('rl_gaa', -12.5, (r, v) => { const x = buf(0.8); gaa(x, 0, 292 + v * 24, 0.3, r, 1.1); whooshy(x, 0.02, 0.2, r, 420, 1300, 600, 0.4); return fade(drive(filt(x, 'hp', 240, 0.7), 1.7), 0.002, 0.12); }, { n: 3, poly: 2, gap: 0.12, room: 1, jit: 0.05 });
  def('rl_peck', -16, (r, v) => { const x = buf(0.35); thud(x, 0, r, { f: 230 + v * 40, d: 0.045, g: 1, nz: 0.6, nf: 1200 }); ring(x, 0, [[880, 0.5, 0.03], [1420, 0.3, 0.02]], 1, 0.0004); hiss(x, 0.05, 0.12, { f: 900, q: 0.6, env: hump(0.02, 0.02, 0.06), g: 0.5, rng: r }); return fade(x, 0.0004, 0.06); }, { n: 2, poly: 2, gap: 0.08 });
  // ---------------- 庙会的车：花车喇叭、龙船鼓点
  def('rl_toot', -14, (r) => { const x = buf(1.3); for (const [t, d] of [[0, 0.16], [0.24, 0.62]]) for (const [f, g] of [[392, 0.5], [494, 0.4], [587, 0.32]]) tone(x, t, d, { f: (s) => f * (1 + 0.02 * Math.exp(-s * 40)), wave: 'saw', env: hump(0.012, d - 0.06, 0.045), g }); void r; return fade(filt(x, 'lp', 3200, 0.9), 0.002, 0.1); }, { poly: 1, gap: 0.5, room: 2 });
  def('rl_drums', -13.5, (r) => { const x = buf(2); for (const [t, g, f] of [[0, 1, 78], [0.24, 0.6, 96], [0.36, 0.6, 96], [0.48, 1, 78], [0.72, 0.7, 96], [0.96, 1.2, 72]]) thud(x, t, r, { f, d: 0.22, g, nz: 0.4, nf: 420 }); for (const t of [0.48, 0.96]) ring(x, t, [[1240, 0.4, 0.5], [1870, 0.3, 0.4], [2950, 0.2, 0.25]], 0.6, 0.001); return fade(drive(x, 1.4), 0.001, 0.3); }, { poly: 1, gap: 0.6, room: 2, duck: [0.65, 0.8] });
}

export const loops = (K) => {
  const { wrap, cfilt, bed } = K;
  /** 点唱机的歌：八拍一段，走路的低音、拨片吉他、拍手。带一点唱片的沙沙声 */
  const song = (r) => {
    const T = 0.2, B = [48, 48, 55, 52, 53, 53, 60, 55], M = [[0, 72], [1, 76], [2, 79], [3, 76], [5, 77], [6, 81], [7, 79], [9, 72], [10, 76], [11, 79], [12, 84], [14, 81], [15, 79]];
    const o = wrap(T * 16, 0.7, (x) => {
      B.forEach((m, i) => add(x, pluck(mtof(m), 0.42, { t60: 0.6, damp: 0.6, pos: 0.15, bright: 0.5, nz: 0.2, rng: r }), i * T * 2, 1)); M.forEach(([i, m]) => { const f = mtof(m), t = i * T + (i & 1 ? 0.03 : 0); ring(x, t, [[f, 0.55, 0.45], [f * 3.99, 0.14, 0.12], [f * 1.002, 0.2, 0.4]], 0.62, 0.0012); });
      for (let i = 0; i < 8; i++) { if (i & 1) for (const d of [0, 0.012, 0.021]) hiss(x, i * T * 2 + d, 0.09, { f: 1500, q: 0.7, env: perc(0.0006, 0.06), g: 0.5, rng: r }); else tone(x, i * T * 2, 0.16, { f: slide(130, 52, 0.03), env: perc(0.002, 0.13), g: 0.9 }); hiss(x, i * T * 2 + T, 0.03, { f: 7000, q: 0.6, env: perc(0.0006, 0.022), g: 0.3, rng: r }); }
    }), n = bed(T * 16, r, [{ f: 3000, q: 0.4, g: 0.05, rough: 0.9, grain: 0.01 }]); for (let i = 0; i < o.length; i++) o[i] += n[i]; return cfilt(cfilt(o, 'hp', 170, 0.7), 'lp', 4200, 0.8);
  };
  return {
    rl_song: { lv: -19, room: 1, gen: song },
    // 突突突：老发动机自己转着
    rl_motor: { lv: -23, rate: [0.7, 1.5], gen: (r) => cfilt(wrap(1.12, 0.2, (x) => { for (let i = 0; i < 8; i++) putt(x, i * 0.14 + (i % 4 === 3 ? 0.02 : 0), r, i % 4 === 0 ? 1 : 0.7, i % 4 === 0 ? 66 : 80); }), 'lp', 2400, 0.7) },
  };
};

export const HAPTIC = { rl_slap: [0.3, 0.3, 60], rl_chord: [0.7, 0.4, 260], rl_ping: [0.1, 0.4, 90], rl_boing: [0.6, 0.4, 160], rl_whip: [0.3, 0.5, 160], rl_roar: [0.8, 0.5, 300], rl_gaa: [0.1, 0.4, 90], rl_peck: [0.2, 0.3, 40], rl_groove: [0, 0.2, 60] };
