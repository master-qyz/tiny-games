// 断路追逐的声音：音效、循环声由 audio/sfx.js、audio/loops.js 收走，登记在“第一局用得到”的那一段，进场后后台线程先做好，响铃时直接播，不在那一刻现算。
// 后台线程也引这个文件，所以这里不许引界面、画面的东西。
import { buf, perc, hump, line, slide, filt, ring, hiss, tone, drive, fade } from '../../audio/dsp.js';

/** 大电铃：两只碗口大的铜铃轮流挨锤子，比报警钮那只低一截、厚一截，压掉刺耳的高频 */
const gong = (x, t, d, r, g) => {
  for (let s = 0, i = 0; s < d; s += 0.0625, i++) { const f = i & 1 ? 698 : 587, k = g * (0.86 + r() * 0.22) * (i < 2 ? 1.25 : 1); ring(x, t + s, [[f, 0.52, 0.42], [f * 1.007, 0.3, 0.38], [f * 0.5, 0.2, 0.2], [f * 2.41, 0.2, 0.2], [f * 3.86, 0.08, 0.1]], k, 0.0007); hiss(x, t + s, 0.012, { f: 1900, q: 0.6, env: perc(0.0005, 0.009), g: g * 0.22, rng: r }); }
};
/** 音效：def(名字, 响度, 合成, 选项)。K 是 sfx.js 里现成的零件 */
export function sfx(def, K) {
  const { thud, metal, shards, creak, whooshy, play } = K;
  // 刚抱起来：底座弹簧“嗒”地一松，后面就没声了。低音只留一点点垫底：戴耳机时再重就成了嗡嗡声，不像静下来
  def('ck_hush', -24, (r) => { const x = buf(0.7); metal(x, 0, r, 1450, 5, 0.06, 0.5); ring(x, 0.004, [[212, 0.5, 0.09], [430, 0.3, 0.06]], 0.8, 0.0008); metal(x, 0.085, r, 980, 4, 0.05, 0.3); tone(x, 0.06, 0.6, { f: slide(74, 41, 0.2), env: hump(0.05, 0.05, 0.45), g: 0.02 }); return fade(x, 0.0005, 0.2); }, { poly: 1, gap: 0.4, room: 1 });
  // 铃的头一声：先是一记重锤，再接着响，后面由循环声接上
  def('ck_bell', -13.5, (r) => { const x = buf(2.1); ring(x, 0, [[294, 0.6, 0.9], [587, 0.5, 0.8], [591, 0.3, 0.7], [1415, 0.2, 0.3], [2270, 0.08, 0.16]], 1, 0.0006); thud(x, 0, r, { f: 88, d: 0.2, g: 0.7, nz: 0.4 }); gong(x, 0.0625, 1.1, r, 0.62); return fade(filt(x, 'lp', 4600, 0.7), 0.0006, 0.6); }, { poly: 1, gap: 0.8, room: 2, duck: [0.5, 0.5] });
  // 卷闸往下掉：钢片哗啦啦，越来越快
  def('ck_fall', -19, (r) => { const x = buf(0.55); for (let i = 0, t = 0; t < 0.33; i++) { metal(x, t, r, 540 + r() * 260, 4, 0.05, 0.3 + t * 1.6); hiss(x, t, 0.02, { f: 2300, q: 0.6, env: perc(0.0005, 0.016), g: 0.35 + t, rng: r }); t += 0.034 - t * 0.055; } whooshy(x, 0, 0.36, r, 240, 620, 900, 0.7); return fade(x, 0.002, 0.1); }, { poly: 2, gap: 0.2, room: 1 });
  // 砸地：最低的一下是身子能感觉到的，中间是铁板，尾巴是钢片还在抖
  def('ck_slam', -10.5, (r) => {
    const x = buf(2.2); thud(x, 0, r, { f: 41, d: 0.62, g: 1.4, nz: 1.1, nf: 520 }); thud(x, 0.005, r, { f: 96, d: 0.24, g: 1 }); hiss(x, 0, 0.4, { f: line([0, 1900], [0.4, 600]), q: 0.4, env: perc(0.0006, 0.3), g: 1.2, rng: r });
    metal(x, 0.001, r, 78, 13, 1.1, 1.2, 0.0008); metal(x, 0.004, r, 214, 9, 0.55, 0.6); thud(x, 0.11, r, { f: 60, d: 0.2, g: 0.6 }); metal(x, 0.112, r, 150, 7, 0.35, 0.45);
    for (let i = 0; i < 12; i++) metal(x, 0.16 + i * 0.045 + r() * 0.02, r, 480 + r() * 420, 4, 0.08, 0.2 * (1 - i / 13)); return fade(drive(x, 2), 0.0005, 0.7);
  }, { poly: 1, gap: 0.3, room: 2, duck: [0.18, 0.9] });
  // 侧窗炸开：一记爆响、满地玻璃、窗扇撞墙两下、风灌进来
  def('ck_glass', -14, (r) => {
    const x = buf(1.7); thud(x, 0, r, { f: 150, d: 0.1, g: 0.9, nz: 1.2, nf: 1200 }); hiss(x, 0, 0.12, { f: 3300, q: 0.5, env: perc(0.0004, 0.08), g: 1.1, rng: r }); shards(x, 0.002, 34, 0.5, 0.5, r); shards(x, 0.28, 22, 0.7, 0.26, r);
    for (const [t, g] of [[0.13, 1], [0.17, 0.8], [0.4, 0.35]]) { ring(x, t, [[186, 0.6, 0.1], [402, 0.4, 0.07], [830, 0.2, 0.04]], g, 0.0008); thud(x, t, r, { f: 118, d: 0.07, g: g * 0.5 }); } whooshy(x, 0.05, 1.3, r, 300, 760, 380, 0.45, 0.8); return fade(filt(x, 'lp', 7200, 0.6), 0.0004, 0.4);
  }, { poly: 1, gap: 0.3, room: 1, duck: [0.5, 0.4] });
  // 货替人挨一下：闷，像拍在厚木箱上，带一声表簧颤
  def('ck_block', -14, (r) => { const x = buf(1.1); thud(x, 0, r, { f: 68, d: 0.24, g: 1.3, nz: 0.7, nf: 340 }); ring(x, 0.001, [[143, 0.8, 0.16], [262, 0.55, 0.12], [418, 0.3, 0.08]], 1, 0.001); ring(x, 0.02, [[523, 0.16, 0.6], [1318, 0.09, 0.42], [2093, 0.04, 0.25]], 0.7, 0.002); return fade(drive(filt(x, 'lp', 3000, 0.6), 1.5), 0.0006, 0.3); }, { poly: 1, gap: 0.2, room: 1, duck: [0.4, 0.4] });
  // 扑进车厢：衣服带起的风、身子砸在车板上、减震吱一声
  def('ck_leap', -13, (r) => { const x = buf(1.2); whooshy(x, 0, 0.3, r, 320, 1500, 700, 1); thud(x, 0.27, r, { f: 72, d: 0.26, g: 1.2, nz: 0.7, nf: 460 }); metal(x, 0.272, r, 132, 7, 0.28, 0.5); thud(x, 0.4, r, { f: 92, d: 0.12, g: 0.5 }); creak(x, 0.34, 0.34, r, { rate: (s) => 62 + s * 90, modes: [[640, 0.4, 0.03], [1180, 0.2, 0.02]], g: 0.22 }); return fade(x, 0.002, 0.3); }, { poly: 1, gap: 0.3, room: 1 });
  // 差一点：先是擦身而过的一声，再两下上扬的亮音（用的音都在 F 大调五声里，和配乐不打架）
  def('ck_close', -12.5, (r) => {
    const x = buf(1.9); whooshy(x, 0, 0.42, r, 520, 2600, 420, 1.1, 1.3); tone(x, 0.02, 0.5, { f: slide(62, 38, 0.12), env: perc(0.004, 0.45), g: 0.9 });
    for (const [n, t, g] of [['A4', 0.2, 0.7], ['D5', 0.2, 0.6], ['C5', 0.33, 0.8], ['F5', 0.33, 0.9], ['C6', 0.33, 0.45]]) play(x, 'vibes', n, t, 0.9, g * 0.7); for (let i = 0; i < 9; i++) ring(x, 0.36 + i * 0.045, [[2350 + i * 190, 0.16, 0.16]], 1 - i / 11, 0.001); return fade(x, 0.002, 0.5);
  }, { poly: 1, gap: 0.5, room: 2, duck: [0.3, 1.1] });
}
/** 循环声：大电铃一直响。响得久，所以比头一声再闷一点、留出喘气的空 */
export const loops = (K) => ({ ck_bell: { lv: -24, room: 2, fade: 0.05, gen: (r) => K.cfilt(K.wrap(1.5, 0.5, (o) => gong(o, 0, 1.12, r, 0.6)), 'lp', 2900, 0.6) } });
/** 跟着同名音效一起震：[重, 轻, 毫秒] */
export const HAPTIC = { ck_bell: [0.5, 0.8, 260], ck_slam: [1, 0.4, 340], ck_glass: [0.3, 0.8, 160], ck_block: [0.9, 0.6, 180], ck_leap: [0.6, 0.3, 140], ck_close: [0.4, 1, 280] };

/**
 * 场上的声音谁来管：场景的 _sound 每帧自己推警铃和配乐，抱起镇店货以后换成追逐自己的一份，
 * 好做出“静半秒”和换铃声；其余照旧。换的是这一局这个场景对象，退场就还回去
 */
export class StageSound {
  constructor(S, stage) {
    this.S = S; this.st = stage; this.duckT = 0; const old = S._sound;
    S._sound = () => { const p = stage.mode; if (!p || p === 'wait') return old.call(S); this._tick(p); };
  }
  /** 压着配乐的那半秒里也可能暂停、退出：放开它，不然回到开始页音乐只剩一丝 */
  dispose() { delete this.S._sound; this.music(1, 0.2); }
  play(name, o) { this.S.audio.play(name, o); }
  /** 按离玩家多远定音量和左右 */
  at(name, x, z, { near = 1, far = 0.45, rate = 1, delay = 0 } = {}) { const p = this.S.player.pos, d = Math.hypot(x - p.x, z - p.z); this.S.audio.play(name, { vol: far + (near - far) * Math.max(0, 1 - d / 18), pan: Math.max(-0.7, Math.min(0.7, (x - p.x) / 14)), rate, delay }); }
  /** 直接压住 / 放开配乐。音效自带的闪避会把它放回去，所以静音那半秒里不播别的 */
  music(v, tc) { const B = this.S.audio.B; if (!B) return; const g = B.duck.gain, t = B.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, tc); }
  _tick(p) {
    const S = this.S, A = S.audio, live = S.phase === 'play' || S.phase === 'leaving', hush = p === 'hush';
    A.music('heist', S.phase === 'busted' ? 0.4 : hush ? 0.12 : 1); A.loop('alarm', 0); A.loop('ck_bell', live && !hush ? (this.st.since < 3 ? 0.62 : 0.4) : 0); A.loop('siren', live && !hush ? 0.3 : 0, { rate: 1 }); // 响过三秒铃声退下去，让脚步和喊声听得见
  }
}
