// 四处特殊地点共用的小工具：对讲机排队、第一次来的教学票、几成怎么写、没有专门声音时先用哪个顶上。没有默认导出，不会被当成插件。
import { L } from '../../../i18n.js';
import { SPECIAL } from '../../../data/tune.js';
import { SFX_NAMES, LOOP_NAMES } from '../../../audio/audio.js';

/** 系统里打开了“减少动画”：灯不跑、霓虹不闪 */
export const CALM = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** SAY 里的一句 [中, 英] → 当前语言；{n} 换成 n */
export const say = (pair, n) => { const s = L(...pair); return n === undefined ? s : s.replace('{n}', n); };
const TENTHS = L('零 一 两 三 四 五 六 七 八 九 十', '0 1 2 3 4 5 6 7 8 9 10').split(' ');
/** 几盏灯写成几成：中文“八成”，英文“80%” */
export const tenths = (n) => TENTHS[n];

/** 对讲机：两句至少隔几秒，挤在一起就排队；排得太久的不说了 */
export class Talk {
  constructor(S) { this.S = S; this.q = []; this.t = -1e9; }
  say(text, keep = 8) { this.q.push({ text, till: this.S.t + keep }); }
  update() { const S = this.S; if (!this.q.length || S.t - this.t < SPECIAL.talkGap) return; const m = this.q.shift(); if (S.t > m.till) return; this.t = S.t; S.hud.radio(m.text); }
}

/** 第一次来的教学票：一张一张出，做到了盖章收走。steps = [{ title, text, when(), ok() }] */
export class Teach {
  constructor(S, steps) { this.S = S; this.steps = steps; this.i = 0; this.on = false; this.t = 0; }
  update(dt) {
    const s = this.steps[this.i]; if (!s) return; const H = this.S.hud;
    if (this.t > 0) { if ((this.t -= dt) <= 0) { H.tut(null); this.on = false; this.i++; } return; }
    if (!this.on) { if (!s.when()) return; this.on = true; H.tut({ n: this.i + 1, total: this.steps.length, title: s.title, text: s.text }); this.S.audio.play('open', { vol: 0.5 }); }
    if (s.ok()) { H.tut(s, true); this.S.audio.play('stepdone', { vol: 0.6 }); this.t = 1.1; }
  }
  stop() { if (this.on) this.S.hud?.tut(null); this.i = this.steps.length; this.on = false; }
}

/** 专门的声音还没做好时先用现成的顶上：[名字, 音量, 快慢] */
const STAND = {
  tg_open: ['open', 0.35, 0.8], tg_bite: ['land', 0.7, 1.35], tg_chew: ['clank', 0.35, 0.7], tg_hit: ['stepdone', 0.8, 1.1], tg_hold: ['goldwobble', 0.5, 0.8], tg_spit: ['count', 0.9, 1], tg_big: ['bigwin', 0.9, 1],
  tg_gulp: ['bagfull', 0.7, 0.7], tg_lamp: ['click', 0.4, 0.8], tg_sleep: ['close', 0.6, 0.6], tg_no: ['deny', 0.6, 0.85],
};
const HAVE = new Set(SFX_NAMES), LOOPS = new Set(LOOP_NAMES);
export const hasSound = (name) => HAVE.has(name);
export function sound(S, name, { vol = 1, rate = 1, delay = 0 } = {}) {
  if (HAVE.has(name)) return S.audio.play(name, { vol, rate, delay }); const q = STAND[name]; if (q) S.audio.play(q[0], { vol: vol * q[1], rate: rate * q[2], delay });
}
/** 循环声：没做好就不放 */
export const hum = (S, name, k) => { if (LOOPS.has(name)) S.audio.loop(name, k); };
