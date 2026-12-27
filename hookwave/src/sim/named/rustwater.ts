// Rustwater 三条的规矩。
//   Put It on My Tab：失手不当场算，记账；收线拿的货也记账。到月底，欠几笔盖几个章，一章一顿；
//   Roll Call：它敲几下，你就顿几下，多一下不行。最后点名，十一个；
//   Plus Nine：十条胳膊搭在船边，各要各的。竿指着谁，就照谁头上的字办。
import { P as PP, T as TT, t as tr } from '../../i18n';
import { clamp } from '../../core/math';
import { HAND, sides, type Coach, type Named, type Rule } from './kit';

/** 说话的时候停在不远不近的地方，记号才摆得开。o 由调用的人留着，头一次给空的 */
const stay = (n: Named, o: { x: number; z: number; on: boolean }, y: number, dt: number) => {
  const f = n.fish; if (!o.on) { o.on = true; const D = clamp(Math.hypot(f.x - n.boat.x, f.z - n.boat.z), 11.5, 17); o.x = n.boat.x + n.S.hx * D; o.z = n.boat.z + n.S.hz * D; } const k = 1 - Math.exp(-2.4 * dt); f.x += (o.x - f.x) * k; f.z += (o.z - f.z) * k; f.y += (y - f.y) * k;
};

/** Put It on My Tab：平时随便赊，月底一笔一笔盖章 */
const qianzhe = (): Rule => {
  const TOP = 8, MONTH = 17; let K = 1, owe = 0, credit = 0, day = 0, st = 0, t = 0, no = 0, i = 0, N = 0, gap = 0.8, WIN = 0.21, bad = 0, treat = 0, last = false, paid = false; const O = { x: 0, z: 0, on: false };
  const book = (n: Named) => n.gauge('owe', tr('Tab'), 'pips', owe, TOP, { warn: owe >= 6 });
  const pay = (n: Named, v: number) => { n.S.hurtK = K; n.punish(v); n.S.hurtK = 0; };
  const open = (n: Named, end = false) => { st = 1; t = 0; i = 0; bad = 0; no++; O.on = false; last = end; N = Math.max(1, Math.min(TOP, owe)); gap = (N > 5 ? 0.66 : 0.76) * (1 + (n.ease - 1) * 0.6); n.noGauge('day'); n.say(end ? PP(N, 'Last bill! Strike {0} stamp.', 'Last bill! Strike {0} stamps.') : PP(N, 'Bill time! Strike {0} stamp.', 'Bill time! Strike {0} stamps.'), 3); n.fx('coin.many'); };
  const close = (n: Named) => { st = 0; day = 0; owe = 0; credit = 0; n.noMark('z*'); n.noGauge('bill'); n.S.hurtK = 0; book(n); };
  return {
    init(n) { K = n.S.hurtK; n.S.hurtK = 0; WIN *= n.ease; book(n); },
    step(n, dt, inp) {
      const f = n.fish, b = n.S.b; n.vul = st ? 0 : treat > 0 ? 1.7 : 0.5; if (treat > 0) treat -= dt; if (n.s.phase !== 'fight') { if (st && !last) { st = 0; n.noMark('z*'); n.noGauge('bill'); } return; }
      if (!st) {
        if (treat <= 0) day += dt; n.gauge('day', tr('Bill due'), 'bar', clamp(day / MONTH), 1, { warn: day > MONTH - 3 });
        if (inp.reel && n.idle && owe < TOP && (credit += dt) > 1.25) { credit = 0; owe++; n.chip(0.016); book(n); n.fx('coin.one'); n.fx('ink.mark', 0.6, { x: f.x, y: 0.6, z: f.z }); n.say([tr('Take now, pay later.'), tr('Put it on the tab.'), tr('Written down. No rush.')][owe % 3]!, 2); }
        if (n.idle && owe >= 5) n.st.coach = { k: `e${no}_${owe}`, hand: 'free' };
        if (!n.idle || (day < MONTH && owe < TOP)) return; if (!owe) { day = 0; treat = 5; n.chip(0.05); n.posture(20); n.fx('gold.ring', 1.2); n.say(tr('You owe nothing?! It needs a minute.')); return; } open(n);
      }
      // 月底：一章一章落下来，圈合拢就顿
      n.hush(1.4); n.safe(); t += dt; const at = 1.35 + i * gap; b.pull = 0.5; stay(n, O, -1.2, dt); b.anim = 'swim'; n.gauge('bill', tr('Stamps'), 'pips', i, N);
      const [rx, rz] = n.right; for (let k = 0; k < N; k++) { const v = (k - (N - 1) / 2) * 1.5, x = f.x + rx * v, z = f.z + rz * v; if (k < i) { n.mark('z' + k, { kind: 'glyph', ch: tr('PAID'), x, y: 1.4, z, r: 0.55, a: 0.75, hue: 'red' }); n.noMark('zr' + k); continue; } n.mark('z' + k, { kind: 'glyph', ch: tr('OWED'), x, y: 1.4, z, r: 0.55, a: k === i ? 1 : 0.4, hue: 'ink' }); if (k === i) { const u = clamp(1 - (at - t) / (i ? gap : 1.35)); n.mark('zr', { kind: 'ring', x, y: 1.4, z, r: 0.7 + 1.9 * (1 - u), a: 1, hue: Math.abs(t - at) < WIN ? 'gold' : 'white', v: u }); } }
      n.st.coach = { k: `z${no}_${i}`, at: n.s.t + at - t, win: WIN, lean: [0, 0], hand: 'free' };
      if (t > at + WIN) { bad++; pay(n, 0.85); n.fx('ink.burst', 0.9); n.say(tr('Missed a stamp. Plus interest!')); i++; } if (i >= N) {
        const clean = !bad; n.fx('ui.stamp'); if (last) { paid = true; close(n); n.vul = 1; n.say(tr('All square.')); n.chip(1); return true; } n.chip(clean ? 0.05 + N * 0.01 : 0.02); n.posture(clean ? 22 : 8); n.jin(12); n.heal(clean ? 4 : 1); treat = clean ? 3.6 : 0; n.say(clean ? tr("All square. It'll miss you.") : tr('Paid. It checks the book twice.')); close(n);
      }
      return true;
    },
    judged(n, e) { if (st || n.s.phase !== 'fight') return; if (e.grade === 'miss') { if (owe < TOP) owe++; n.fx('ink.mark', 1, { x: n.fish.x, y: 0.6, z: n.fish.z }); n.say(tr("Missed? It's on your tab."), 2.6); } else if (e.grade === 'perfect' && owe) { owe--; n.fx('gold.ring', 0.6); n.say(tr('Lovely. One off your tab.'), 2.2); } book(n); },
    event(n, e) { if (e.k !== 'strike' || !st) return; const at = 1.35 + i * gap, d = Math.abs(t - n.S.inp.strikeAge - at); if (d > WIN) return; n.heal(0.5); n.jin(3); n.chip(last ? 0 : 0.01); n.fx('iron.ring', 0.7, { x: n.fish.x, y: 0.5, z: n.fish.z }); n.fx('ui.stamp'); i++; },
    spent(n) { if (paid || (!owe && !st)) return false; if (!st) open(n, true); else last = true; return true; }, // 正在结账就接着结完，不重来
  };
};

/** Roll Call：敲几下，应几下 */
const erfu = (): Rule => {
  const BEAT = 0.62, SHOW = 3, ALL = 11; let q = 4, st = 0, t = 0, no = 0, N = 0, i = 0, c = 0, re = 0, quiet = 0, butt = false, nod = 0, calm = 6, called = false, slot = 0, bells: boolean[] = []; const O = { x: 0, z: 0, on: false };
  const lampAt = (n: Named, k: number, all: number): [number, number, number] => { const [rx, rz] = n.right, v = (k - (all - 1) / 2) * (all > 6 ? 0.95 : 1.5); return [n.fish.x + rx * v, 1.7 - Math.abs(v) * 0.06, n.fish.z + rz * v]; };
  const lamp = (n: Named, k: number, all: number, a: number, hue: 'gold' | 'white' | 'ink' | 'blue', r = 0.42) => { const [x, y, z] = lampAt(n, k, all); n.mark('l' + k, { kind: 'lamp', x, y, z, r, a, hue }); };
  const wipe = (n: Named) => { n.noMark('l*'); n.noGauge('ans'); n.noGauge('turn'); }, rest = (n: Named) => { st = 0; calm = n.rng.range(5.4, 7); q = calm; wipe(n); };
  const ring = (n: Named) => { st = 1; t = -0.7; i = 0; c = 0; butt = false; wipe(n); };
  return {
    init(n) { n.gauge('clock', tr('Next call'), 'bar', 0, 1); },
    step(n, dt) {
      const f = n.fish, b = n.S.b; n.vul = st ? 0 : nod > 0 ? 1.8 : 0.5; if (nod > 0) nod -= dt; if (n.s.phase !== 'fight') { if (st && st < 3) rest(n); return; }
      if (!st) {
        if (n.idle) q -= dt; n.gauge('clock', tr('Next call'), 'bar', clamp(1 - q / calm), 1); if (!n.idle || q > 0) return; no++; re = 0; O.on = false; N = no === 1 ? 2 : no === 2 ? 3 : n.rng.int(3, no > 4 ? 6 : 5); bells = Array.from({ length: N }, () => true);
        if (no > SHOW && n.ease < 1.3) bells.splice(n.rng.int(1, N - 1), 0, false); n.say(no > 1 ? (no === SHOW + 1 && n.ease < 1.3 ? tr("The dim one is an echo. Don't count it.") : tr('Here it goes. Count!')) : tr('It knocks. Strike the same number!'), 3); n.noGauge('clock'); ring(n);
      }
      n.hush(1.4); n.safe(); t += dt; b.pull = 0.48; stay(n, O, -1.4, dt); b.anim = 'limp';
      if (st === 3) { // 点名：十一下，一下一个人。应慢了也不怪你
        n.gauge('ans', tr('Roll call'), 'pips', c, ALL); for (let k = 0; k <= Math.min(i, ALL - 1); k++) if (k < c) lamp(n, k, ALL, 1, 'gold'); else lamp(n, k, ALL, 0.8, 'white');
        if (i < ALL) { n.st.coach = { k: 'n' + i, at: n.s.t - t + 0.42, win: 0.4, hand: 'free', lean: [0, 0] }; if (t > 1.7) { c = Math.max(c, i); i++; t = 0; if (i < ALL) n.fx('bell.wreck'); } } else if (t > 1.1) { called = true; st = 0; wipe(n); n.vul = 1; n.say(tr('All eleven, here.')); n.chip(1); }
        return true;
      }
      n.gauge('turn', tr('Turn'), 'turn', st - 1, 2, { chars: sides() }); const L = bells.length;
      if (st === 1) {
        if (t >= i * BEAT) { if (i < L) { const real = bells[i]!; n.fx('bell.wreck', real ? 1 : 0.35); n.fx(real ? 'sound.ring' : 'sound.mark', real ? 1 : 0.4, { x: f.x, y: 0.4, z: f.z }); b.anim = 'slam'; i++; } else { st = 2; t = 0; c = 0; quiet = 0; slot = 0; n.say(tr('Your turn!'), 1.6); } }
        for (let k = 0; k < i; k++) { const since = t - k * BEAT; lamp(n, k, L, bells[k] ? 0.55 + 0.45 * Math.exp(-since * 3) : 0.3, bells[k] ? 'gold' : 'ink', bells[k] ? 0.42 + 0.35 * Math.exp(-since * 6) : 0.26); } n.st.coach = { k: `b${no}_${re}`, hand: 'free', lean: [0, 0] }; return true;
      }
      // 该你了：灯灭成空的，你应一下亮一盏。头几回画出该有几盏，后来要自己记
      const known = no <= SHOW || n.ease >= 1.3 || re > 0, all = known ? N : 6; n.noMark('l*'); for (let k = 0; k < (known ? N : c); k++) lamp(n, k, all, k < c ? 1 : 0.35, k < c ? 'gold' : 'white', k < c ? 0.5 : 0.36); n.gauge('ans', tr('Here'), 'pips', c, all);
      quiet += dt; const lim = (N * 0.62 + 1.7) * n.ease; slot = Math.floor(t / 0.6); n.st.coach = c < N ? { k: `a${no}_${re}_${slot}`, at: n.s.t - t + slot * 0.6 + 0.42, win: 0.2, hand: 'free', lean: [0, 0] } : { k: `q${no}_${re}`, hand: 'free', lean: [0, 0] };
      if (c === N && quiet > 0.8) { n.chip((0.045 + 0.011 * N) * (re ? 0.6 : 1)); n.posture(12 + N * 2); n.jin(12); n.heal(4); nod = 3; n.fx('gold.ring', 1.2, { x: f.x, y: 0, z: f.z }); n.say([TT`${N} on the dot. It nods.`, tr('Correct! It writes that down.'), tr('Right on time.')][no % 3]!); rest(n); }
      else if (c < N && t > lim) { if (++re > 1) { n.punish(0.95); n.say(tr('Still short. It shakes its head.')); rest(n); } else { n.punish(0.45); n.say(TT`${N - c} short. It knocks again.`); bells = bells.filter((x) => x); ring(n); } }
      return true;
    },
    event(n, e) {
      if (e.k !== 'strike' || !st || !e.power) return; if (st === 3) { if (i < ALL && t > 0.12) { c = ++i; t = 0; n.fx('gold.ring', 0.5); n.fx('note.' + (c % 5)); if (i < ALL) n.later(0.32, () => n.fx('bell.wreck')); } return; }
      if (st === 1) { if (i && !butt) { butt = true; n.punish(0.35); n.say(tr("It's not done knocking!"), 2); } return; } if (t < 0.08) return; c++; quiet = 0; n.fx('sound.ring', 0.7, { x: n.fish.x, y: 0.4, z: n.fish.z }); n.fx('iron.mark', 0.6); if (c > N) { n.punish(1.3); n.fx('sound.shatter', 1.2); n.say(TT`One too many. It was ${N}.`); rest(n); }
    },
    spent(n) { if (called) return false; if (st !== 3) { wipe(n); n.noGauge('clock'); st = 3; t = -1.6; i = c = 0; O.on = false; n.say(tr('One last roll call. Eleven names.'), 5); n.later(1.6, () => n.fx('bell.wreck')); } return true; },
  };
};

/** Plus Nine：竿指着谁，照谁头上的字办 */
const shiwei = (): Rule => {
  type Want = 'give' | 'reel' | 'strike'; interface G { id: number; s: number; want: Want; life: number; T: number; p: number } const DIR: [number, number][] = [[-1, 0], [-0.72, 0.72], [0, 1], [0.72, 0.72], [1, 0]], WANTS: Want[] = ['reel', 'give', 'strike'];
  let gs: G[] = [], id = 0, q = 3, sat = 0, feast = 0, sel: G | null = null, plan: G | null = null, struck = false, wrongT = 0, lastWant: Want | '' = '', ck = '', cat = 0; const NEED: Record<Want, number> = { give: 0.6, reel: 0.8, strike: 0 };
  const show = (n: Named) => n.gauge('sat', tr('Seated'), 'pips', sat, 10), drop = (n: Named, g: G) => { gs = gs.filter((x) => x !== g); if (plan === g) plan = null; for (const k of ['g', 'r', 'a']) n.noMark(k + g.id); };
  const pointed = (l: readonly [number, number]) => { const m = Math.hypot(l[0], l[1]); if (m < 0.45) return null; let best: G | null = null, v = 0.86; for (const g of gs) { const d = DIR[g.s]!, c = (l[0] * d[0] + l[1] * d[1]) / m; if (c > v) { v = c; best = g; } } return best; };
  return {
    init(n) { show(n); },
    step(n, dt, inp) {
      const f = n.fish, [rx, rz] = n.right, h = n.S; n.vul = feast > 0 ? 2.2 : 0.42; const on = n.idle; if (feast > 0 && (feast -= dt) <= 0) { sat = 6; show(n); q = 2; n.say(tr('Four of them are up again. Still hungry!')); } if (n.s.phase !== 'fight') { struck = false; for (const g of gs) for (const k of ['g', 'r', 'a']) n.noMark(k + g.id); return; }
      const most = sat < 2 ? 1 : sat < 6 || n.ease >= 1.3 ? 2 : 3; if (on && feast <= 0 && gs.length < Math.min(most, 10 - sat) && (q -= dt) <= 0) {
        const free = [0, 1, 2, 3, 4].filter((s) => !gs.some((g) => Math.abs(g.s - s) < 2)), s = free.length ? n.rng.pick(free) : -1; if (s >= 0) { const W = WANTS.filter((w) => w !== lastWant && !gs.some((g) => g.want === w)), want = id < 3 ? WANTS[id]! : n.rng.pick(W.length ? W : WANTS); lastWant = want; const T = (sat < 5 ? 9 : 7.5) * n.ease; gs.push({ id: ++id, s, want, life: T, T, p: 0 }); if (id < 4) n.say(id === 1 ? tr('An arm! Lean at it and do what it says.') : TT`Another arm! It wants ${HAND[want]}.`, 3); n.fx('water.mark', 0.8); } q = n.rng.range(1.1, 1.9);
      }
      sel = on ? pointed(inp.lean) : null; wrongT = Math.max(0, wrongT - dt);
      for (const g of [...gs]) {
        const d = DIR[g.s]!, x = n.boat.x + h.hx * 7 + rx * d[0] * 5.2, z = n.boat.z + h.hz * 7 + rz * d[0] * 5.2, y = 1.1 + d[1] * 3.2, mine = g === sel, a = on ? 1 : 0.3; if (on) g.life -= dt * (mine ? 0.35 : 1);
        if (mine) { if (n.ease > 1.1 && g.want !== 'strike') n.safe(); /* 慢弦、触屏：照办的时候护着弦 */ if ((g.want === 'reel' && inp.reel) || (g.want === 'give' && inp.give)) g.p += dt; else if (g.want === 'strike' && struck) g.p = 1; else if (struck && g.want !== 'strike' && wrongT <= 0) { wrongT = 1.2; n.punish(0.35); n.say(TT`No, that arm wants ${HAND[g.want]}.`, 2); } }
        const late = g.life < 2.6 * n.ease; n.mark('g' + g.id, { kind: 'glyph', ch: HAND[g.want], x, y, z, r: mine ? 0.95 : 0.7, a, hue: late ? 'red' : mine ? 'gold' : 'white' }); n.mark('r' + g.id, { kind: 'ring', x, y, z, r: mine ? 1.25 : 1, a: a * (mine ? 1 : 0.6), hue: late ? 'red' : mine ? 'gold' : 'violet', v: clamp(g.life / g.T) }); n.mark('a' + g.id, { kind: 'line', x: f.x, y: Math.min(0.2, f.y + 1), z: f.z, r: 0.22, a: a * 0.55, hue: 'violet', to: { x, y: y - 0.9, z } });
        if (g.p > 0 && g.p >= NEED[g.want]) { drop(n, g); sat++; show(n); n.chip(0.038); n.posture(9); n.jin(7); n.heal(2.4); if (n.ease > 1.1) n.hush(2.2); n.fx('gold.ring', 0.9, { x, y, z }); n.fx('note.' + (sat % 5)); if (sat >= 10) { gs.length = 0; n.noMark('g*'); n.noMark('r*'); n.noMark('a*'); feast = 10; n.posture(40); n.slow(0.45, 0.5); n.fx('gold.ring', 2.4); n.say(tr("All ten sat down! Dinner's on. Reel!")); break; } n.say(TT`Number ${sat} sits down.`, 1.6); }
        else if (g.life <= 0) { drop(n, g); n.punish(0.85); n.fx('blood.ring', 1); n.say(tr('One got tired of waiting. Squeeze!')); q = Math.max(q, 1.6); }
      }
      struck = false; if (!on || !gs.length) { plan = null; return; }
      if (!plan || !gs.includes(plan)) { const T = n.S.T, w = (g: G) => g.life - (g.want === 'give' && T > 0.6 ? 3 : 0) - (g.want === 'reel' && T < 0.5 ? 3 : 0); plan = gs.reduce((a, b) => (w(b) < w(a) ? b : a)); }
      const g = plan, k = `g${g.id}_${Math.floor((g.T - g.life) / 2.4)}`, lean = DIR[g.s]!; if (k !== ck) { ck = k; cat = n.s.t + 0.75; } const C: Coach = g.want === 'strike' ? { k, lean, at: cat, win: 0.3 } : { k, lean, hand: g.want }; if (g.life < g.T - 0.35 * n.ease) n.st.coach = C;
      return;
    },
    event(n, e) { if (e.k === 'strike' && e.power && n.idle) struck = true; },
  };
};

export const R_RUSTWATER: Record<string, () => Rule> = { nm_rustwater_1: qianzhe, nm_rustwater_2: erfu, nm_rustwater_3: shiwei };
