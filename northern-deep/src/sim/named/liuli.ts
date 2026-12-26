// 琉璃夜海三条的规矩。
//   多出来的那颗：五盏灯各闪各的，只有一盏跟着你的弦亮。一松一紧试出来，竿指住它收；
//   第二十四弦：它弹一句，收放顿都是音，你照样弹回去；
//   半夜下楼：放它往下走，看着它那口气，算好了回头。回得来才算本事。
import { clamp, damp } from '../../core/math';
import type { Named, Rule } from './kit';
import { frame, hand, outward, spot, type Frame } from './leize';

const FIVE: [number, number][] = [[-1, 0], [-0.72, 0.7], [0, 1], [0.72, 0.7], [1, 0]];

/** 多出来的那颗 */
const duochulai = (): Rule => {
  let on = false, q = 3.2, e = 0, F: Frame, real = 0, ph: number[] = [], w: number[] = [], out: boolean[] = [], aim = -1, pull = 0, no = 0, tries = 0, hi = 0, lo = 1, seen = 0, asked = 0, bright = 0.5, mock = -1, end = 0; const LIM = 6.8;
  const at = (n: Named, i: number) => { const v = FIVE[i]!; return spot(n, F, 11.5 + v[1] * 4.6, v[0] * 6); };
  const close = (n: Named) => { end = 0.5; n.noMark('ring'); n.noGauge('left'); };
  return {
    init(n) { n.gauge('ok', '找着', 'pips', 0, 5); },
    step(n, dt, inp) {
      const f = n.fish; n.vul = 0.55; if (!on) { if (!n.idle || (q -= dt) > 0) return; on = true; e = 0; no++; tries = 0; aim = -1; pull = 0; hi = 0; lo = 1; seen = 0; asked = 0; end = 0; bright = 0.5; F = frame(n); real = n.rng.int(0, 4); ph = FIVE.map(() => n.rng.range(0, 6.28)); w = n.rng.shuffle([1.1, 1.5, 1.9, 2.4, 2.9]); out = FIVE.map(() => false); mock = n.left < 0.5 ? (real + n.rng.int(1, 4)) % 5 : -1; n.say('它钻进灯堆里了。收一收，放一放'); n.fx('spirit.shatter', 0.8); }
      e += dt; n.safe(); n.hush(1.2); const T = n.line.tension;
      if (end > 0) { hand(n, inp, 0.42, 0.62, 0.24); f.y = damp(f.y, -1.4, 4, dt); for (let i = 0; i < 5; i++) { const m = n.st.marks.find((x) => x.k === 'l' + i); if (m) m.a = Math.max(0, m.a - dt * 2); } if ((end -= dt) <= 0) { on = false; q = n.rng.range(4, 5.6); n.noMark('*'); } return true; }
      hand(n, inp, 0.4, 0.72, 0.14); const c = spot(n, F, 13.5, 0), k = 1 - Math.exp(-5 * dt); f.x += (c.x - f.x) * k; f.z += (c.z - f.z) * k; f.y = damp(f.y, -6.5, 4, dt); f.yaw = outward(F) + 1.2 * Math.sin(e); n.S.b.anim = 'vanish'; // 它沉在灯影底下，线垂在正中，光看线看不出来
      if (e < 0.6) return true;
      const own = clamp((T - 0.14) / 0.52); bright = damp(bright, 0.08 + 0.92 * own, 10, dt); hi = Math.max(hi, bright); lo = Math.min(lo, bright); if (hi - lo > 0.42) seen += dt;
      const L = n.S.inp.lean, ll = Math.hypot(L[0], L[1]); let want = -1; if (ll > 0.35) for (let i = 0; i < 5; i++) { const d = FIVE[i]!; if (!out[i] && (L[0] * d[0] + L[1] * d[1]) / (ll * Math.hypot(d[0], d[1])) > 0.88) want = i; }
      if (want !== aim) { aim = want; pull = 0; } pull = aim >= 0 && inp.reel ? pull + dt / 0.85 : Math.max(0, pull - dt * 2);
      for (let i = 0; i < 5; i++) { const p = at(n, i), wave = 0.5 + 0.42 * Math.sin(e * w[i]! + ph[i]!), a = out[i] ? 0 : i === real ? bright : i === mock ? 1.02 - bright : wave; n.mark('l' + i, { kind: 'lamp', x: p.x, y: 0.35, z: p.z, r: 0.75, a: 0.06 + 0.94 * a, hue: 'gold' }); }
      if (aim >= 0) { const p = at(n, aim); n.mark('ring', { kind: 'ring', x: p.x, y: 0.05, z: p.z, r: 1.5, a: 0.9, hue: 'white', v: clamp(pull) }); } else n.noMark('ring');
      const T9 = LIM * n.ease; n.gauge('left', '灯要散', 'bar', clamp(1 - (e - 0.6) / T9), 1, { warn: e > T9 - 2 });
      // 先试：紧一下、松一下。看得出来了再指
      if (seen > 0.35) { const g = Math.floor(seen / 2.2); if (g !== asked) asked = g; n.st.coach = { k: `p${no}.${tries}.${asked}`, lean: FIVE[real]!, hand: 'reel' }; } else { const s = Math.floor((e - 0.6) / 0.85); n.st.coach = { k: `t${no}.${s}`, lean: [0, 0], hand: s % 2 ? 'give' : 'reel' }; }
      if (pull >= 1) {
        pull = 0; const p = at(n, aim);
        if (aim === real) { n.d.ok = (n.d.ok ?? 0) + 1; n.gauge('ok', '找着', 'pips', Math.min(5, n.d.ok), 5); f.x = p.x; f.z = p.z; f.y = -0.8; n.chip(tries ? 0.075 : 0.11); n.posture(18); n.jin(10); n.heal(3); f.open = 1.8; n.fx('gold.burst', 1.4, { x: p.x, y: 0.3, z: p.z }); n.fx('bell.temple', 0.6); n.say(['是这盏', '又是这盏', '它亮得有点心虚', '它不太想亮了', '你一收弦，它就脸红'][Math.min(4, n.d.ok - 1)]!); close(n); }
        else { out[aim] = true; tries++; aim = -1; n.punish(0.75); n.fx('spirit.burst', 0.6, { x: p.x, y: 0.3, z: p.z }); n.say('那盏真是灯'); }
      }
      if (e - 0.6 > T9 && end <= 0) { n.punish(1.05); n.say('灯散了，它混过去了'); n.fx('spirit.trail', 1); close(n); }
      return true;
    },
  };
};

/** 第二十四弦 */
const ershisixian = (): Rule => {
  type Note = '收' | '放' | '顿'; const PITCH: Record<Note, number> = { 收: 4, 顿: 2, 放: 0 }; let mode = 0, q = 3.6, e = 0, F: Frame, len = 2, phrase: Note[] = [], i = 0, held = 0, bad = 0, no = 0, nt = 0, sung = 0, glow = 0;
  const GAP = 0.55, LIM = 1.7; const chars = () => phrase as string[];
  const compose = (n: Named) => { phrase = []; for (let k = 0; k < len; k++) { const pool = (['收', '放', '顿'] as Note[]).filter((x) => x !== phrase[k - 1] && !(x === '顿' && k === 0)); phrase.push(n.rng.pick(pool)); } };
  /** 背上的弦：一音一根，收高放低 */
  const strings = (n: Named, lit: number, done: number) => { const L = phrase.length; for (let k = 0; k < L; k++) { const p = spot(n, F, 11, (k - (L - 1) / 2) * 1.9), h = PITCH[phrase[k]!]; n.mark('s' + k, { kind: 'beam', x: p.x, y: 0, z: p.z, r: 0.16, a: k === lit ? 1 : k < done ? 0.75 : 0.28, hue: k < done ? 'gold' : k === lit ? 'white' : 'violet', v: 0.3 + h * 0.17 }); n.mark('g' + k, { kind: 'glyph', x: p.x, y: 1.6 + h * 0.55, z: p.z, r: 0.55, a: k === lit ? 1 : k < done ? 0.8 : 0.45, hue: k < done ? 'gold' : 'white', ch: phrase[k]! }); } };
  const finish = (n: Named, ok: boolean, why = '') => {
    mode = 3; e = 0; if (ok) { n.d.ok = (n.d.ok ?? 0) + 1; n.chip(0.03 + 0.014 * phrase.length); n.posture(8 + 5 * phrase.length); n.jin(10); n.heal(4); n.fish.open = 1.6; n.fx('sound.ring', 1.6); n.say(['对上了', '它换了一句长的', '又对上了', '它越弹越高兴', '它开始往里头加花'][Math.min(4, n.d.ok - 1)]!); len = Math.min(6, len + 1); }
    else { n.punish(0.75 + 0.06 * phrase.length); n.fx('line.creak', 1); n.say(why); len = Math.max(2, len - 1); }
  };
  const right = (n: Named) => { n.fx('note.' + PITCH[phrase[i]!], 1); n.chip(0.007); glow = 0.3; i++; held = 0; bad = 0; nt = 0; if (i >= phrase.length) finish(n, true); };
  return {
    init(n) { n.gauge('who', '轮到', 'turn', 0, 2, { chars: ['它', '你'] }); },
    step(n, dt, inp) {
      const f = n.fish; n.vul = 0.6; if (mode === 0) { if (!n.idle || (q -= dt) > 0) return; mode = 1; e = 0; no++; i = 0; sung = 0; F = frame(n); compose(n); n.say('它弹，你先听', 2); }
      e += dt; n.safe(); n.hush(1.2); glow = Math.max(0, glow - dt); hand(n, inp, 0.44, 0.7, 0.18); const c = spot(n, F, 12.5, 0), k = 1 - Math.exp(-4 * dt); f.x += (c.x - f.x) * k; f.z += (c.z - f.z) * k; f.y = damp(f.y, -0.9 + (glow > 0 ? 0.5 : 0), 5, dt); f.yaw = outward(F) + Math.PI / 2; n.S.b.anim = 'sing';
      if (mode === 1) { // 它弹
        const s = Math.floor((e - 0.5) / GAP); if (s >= sung && sung < phrase.length && e > 0.5) { n.fx('note.' + PITCH[phrase[sung]!], 0.9); n.S.vibK = 0.7; sung++; } strings(n, sung - 1, 0); n.gauge('who', '轮到', 'turn', 0, 2, { chars: ['它', '你'] }); n.gauge('ju', '这一句', 'seq', sung, phrase.length, { chars: chars() });
        if (e > 0.5 + GAP * phrase.length + 0.35) { mode = 2; e = 0; i = 0; held = bad = nt = 0; n.say('该你了，照着弹', 2.2); } return true;
      }
      if (mode === 2) { // 你弹
        nt += dt; const w = phrase[i]!, lim = LIM * n.ease * (i === 0 ? 1.35 : 1); n.gauge('who', '轮到', 'turn', 1, 2, { chars: ['它', '你'] }); n.gauge('ju', '这一句', 'seq', i, phrase.length, { chars: chars(), warn: nt > lim * 0.65 }); strings(n, i, i);
        const wrong = (inp.reel && w !== '收') || (inp.give && w !== '放'), good = (w === '收' && inp.reel) || (w === '放' && inp.give); if (good) held += dt; if (wrong && nt > 0.3 * n.ease) bad += dt; // 上一个音的手还没撤干净，不算错
        const half = nt > 0.85 ? 'b' : 'a'; n.st.coach = w === '顿' ? { k: `n${no}.${i}${half}`, hand: 'free', at: n.s.t - nt + (half === 'a' ? 0.5 : 1.25), win: 0.25 } : { k: `n${no}.${i}${half}`, hand: w === '收' ? 'reel' : 'give' };
        if (held > 0.26) { right(n); return true; } if (bad > 0.32 * n.ease) { finish(n, false, `走调了。这个音是「${w}」`); return true; } if (nt > lim) finish(n, false, `慢了。这个音是「${w}」`); return true;
      }
      strings(n, -1, i); for (const m of n.st.marks) m.a *= clamp(1 - e / 0.9); if (e > 0.9) { mode = 0; q = n.rng.range(3.4, 5); n.noMark('*'); n.noGauge('ju'); n.gauge('who', '轮到', 'turn', 0, 2, { chars: ['它', '你'] }); } return true;
    },
    event(n, ev) { if (ev.k !== 'strike' || mode !== 2) return; if (phrase[i] === '顿') right(n); else if (nt > 0.3 * n.ease) finish(n, false, `走调了。这个音是「${phrase[i]!}」`); },
  };
};

/** 半夜下楼 */
const banyexialou = (): Rule => {
  const STEP = 5, MAX = 12; let mode = 0, q = 4.4, e = 0, F: Frame, fl = 0, air = 1, deep = 0, turn = 0, no = 0, lag = 0, bell = 0, told = 0;
  const climb = (d: number) => 1 / (0.3 + 0.03 * d); // 每秒上几层：越深越冷，越慢
  /** 从 d 层上来要几秒 */ const need = (d: number) => 0.3 * d + 0.015 * d * d;
  const HOLD = 13.5; // 一口气几秒
  const show = (n: Named, warn = false) => { n.gauge('qi', '那口气', 'bar', air, 1, { warn }); n.gauge('lou', '楼下', 'bar', fl, MAX); };
  return {
    init(n) { show(n); },
    step(n, dt, inp) {
      const f = n.fish; if (mode === 0) { n.vul = 0.95; air = Math.min(1, air + dt * 0.4); fl = 0; show(n); if (!n.idle || (q -= dt) > 0) return; mode = 1; e = 0; air = 1; fl = 0; deep = 0; turn = 0; told = 0; no++; F = frame(n); n.say('它下楼了。放线，陪它走'); n.fx('water.dive', 1); }
      e += dt; n.vul = 0.22; n.safe(); n.hush(1.4); const up = inp.reel && inp.lean[1] > 0.3, T9 = HOLD * n.ease; air = Math.max(0, air - dt / T9); const was = Math.floor(fl);
      if (mode === 1) { // 往下：放得快就下得快，攥着不放它就硬拽
        hand(n, inp, 0.72, 0.97, 0.36); const v = inp.give ? 1.55 : inp.reel ? 0.12 : 0.55; fl = Math.min(MAX, fl + v * dt); deep = Math.max(deep, fl); turn = up ? turn + dt : Math.max(0, turn - dt * 2); if (inp.reel && !up) { lag += dt; if (lag > 1.6) { lag = 0; n.punish(0.3); n.say('抬着竿收，它才肯回头', 1.8); } } else lag = 0;
        if (turn > 0.45) { mode = 2; e = 0; n.say(deep < 3 ? '才几层就回头' : '它掉头了。一直收'); n.fx('water.whirl', 0.7); }
      } else if (mode === 2) { // 往上：手不能停
        hand(n, inp, 0.5, 0.7, 0.22); fl += up ? -climb(fl) * dt : inp.reel ? -climb(fl) * 0.55 * dt : inp.give ? 0.9 * dt : 0.25 * dt; if (fl <= 0) { surface(n, true); return true; }
      } else { // 换气
        hand(n, inp, 0.4, 0.66, 0.22); f.y = damp(f.y, -0.6, 3, dt); n.S.b.anim = 'breathe'; if (e > 1.3) { mode = 0; q = n.rng.range(3.8, 5.4); n.noMark('*'); } return true;
      }
      const k = 1 - Math.exp(-3 * dt), c = spot(n, F, 12 + fl * 0.6, 2.5 * Math.sin(e * 0.4)); f.x += (c.x - f.x) * k; f.z += (c.z - f.z) * k; f.y = damp(f.y, -2 - fl * STEP, 5, dt); f.yaw = outward(F); n.S.b.anim = mode === 1 ? 'dive' : 'rise';
      if (Math.floor(fl) !== was) { bell = 0.3; n.fx('ui.beat', 0.6); } bell = Math.max(0, bell - dt);
      // 楼梯：一层一盏灯，走过的亮着；水面上一圈是那口气
      for (let i = 1; i <= MAX; i++) { const p = spot(n, F, 12 + i * 0.6, 2.2); n.mark('f' + i, { kind: 'lamp', x: p.x, y: -2 - i * STEP, z: p.z, r: 0.5, a: i <= fl + 0.2 ? 0.95 : 0.16, hue: i > 8 ? 'violet' : 'blue' }); }
      const left = air * T9, late = left < need(fl) * 1.35 + 1.1, gone = left < need(fl) * 0.98; const s = spot(n, F, 12, 0); n.mark('qi', { kind: 'ring', x: s.x, y: 0.05, z: s.z, r: 3.4, a: 0.9, hue: late ? 'red' : 'white', v: air }); show(n, late);
      if (mode === 1 && late && !told) { told = 1; n.say('气只够回来了。抬竿，收'); n.fx('whale.song', 0.8); } if (mode === 2 && gone && told < 2) { told = 2; n.say('怕是赶不上了', 1.6); }
      n.st.coach = mode === 1 && !late ? { k: 'd' + no, lean: [0, 0], hand: 'give' } : { k: `u${no}.${Math.floor(e / 1.6)}${mode}`, lean: [0, 1], hand: 'reel' };
      if (air <= 0) surface(n, false); return true;
    },
  };
  function surface(n: Named, ok: boolean) {
    mode = 3; e = 0; n.noMark('f*'); n.noMark('qi'); const f = n.fish; f.y = Math.max(f.y, -14); if (ok) { const d = Math.floor(deep), c = 0.0065 * d ** 1.32; n.d.best = Math.max(n.d.best ?? 0, d); n.chip(c); n.posture(3 * d); n.jin(10); n.heal(d > 5 ? 5 : 2); f.open = d > 5 ? 2.4 : 1; n.fx('whale.blow', 1.2); n.fx('water.burst', 1.5); n.say(d < 3 ? '才到楼梯口' : d < 6 ? `到了第 ${d} 层` : d < 9 ? `第 ${d} 层。呼——` : `第 ${d} 层！它喘得像风箱`); fl = 0; }
    else { n.punish(1); n.S.unhook(8); n.fx('water.shatter', 1.4); n.fx('giant.roar', 0.6); n.say('它憋不住了，自己冲上来的'); fl = 0; }
  }
};

export const R_LIULI: Record<string, () => Rule> = { nm_liuli_1: duochulai, nm_liuli_2: ershisixian, nm_liuli_3: banyexialou };
