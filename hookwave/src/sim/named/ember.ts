// Ember Coast 三条的规矩。
//   Draft 81：它看你做三样，照着画三笔。总有一笔不像你，就在那一笔上顿；
//   Three Bangs and a Nap：三锤一停。锤上顿，停时收，弦红了放一放；
//   Laundry Day：陪它憋气。它下去，收线按住别松，松紧全靠竿子抬压；它上来喷气，你才能松手。
import { T as TT, t as tr } from '../../i18n';
import { clamp, damp } from '../../core/math';
import type { FightInput } from '../fight/api';
import { HAND, type Coach, type Hand, type Named, type Rule } from './kit';

/** 接管走位时把鱼平顺地挪到某处；位置由规矩定，张力就只看 pull 与收放 */
const glide = (n: Named, x: number, y: number, z: number, k: number, dt: number) => { const f = n.fish, e = 1 - Math.exp(-k * dt); f.x += (x - f.x) * e; f.y += (y - f.y) * e; f.z += (z - f.z) * e; };

/** Draft 81：看你做三样，照着画三笔。总有一笔不像你，在那一笔上顿；三笔都对，就别动手 */
const bashiyi = (): Rule => {
  const ALL: Hand[] = ['reel', 'right', 'strike', 'left', 'give'], HOLD = 0.4;
  let q = 3.2, st = 0, t = 0, no = 0, mine: Hand[] = [], pic: Hand[] = [], wrong = -1, i = 0, sheet = 0, left = 0, ok = 0, G = 1.25, open = 0, struck = -1, tipT = 0, tip: Hand | '' = '', tipAt = 0, ax = 0, az = 0, cx = 0, cz = 0, jab = false; const acc: Record<string, number> = {};
  const doing = (c: Hand, p: FightInput) => (c === 'reel' ? p.reel : c === 'give' ? p.give : c === 'left' ? p.lean[0] < -0.5 : c === 'right' ? p.lean[0] > 0.5 : false);
  const how = (c: Hand, k: string, at: number): Coach => (c === 'reel' || c === 'give' ? { k, hand: c, lean: [0, 0] } : c === 'strike' ? { k, at, win: 0.3, lean: [0, 0], keep: [0.42, 0.62] } : { k, lean: [c === 'left' ? -1 : 1, 0], keep: [0.42, 0.62] });
  const end = (n: Named) => { st = 0; q = n.rng.range(4.4, 6); mine = []; pic = []; for (const k of ['m*', 'p*', 'c*', 'now']) n.noMark(k); n.noGauge('me'); n.noGauge('pic'); };
  const add = (n: Named, c: Hand) => { mine.push(c); tipT = 0; tip = ''; n.fx('ink.mark', 0.7, { x: ax, y: 2.6, z: az }); n.fx('ui.stamp'); };
  /** 起一张新稿：抄你的三笔，画错一笔。凑到第四张，就是对的那张 */
  const draw = (n: Named, again = false) => { st = 2; t = -1.1; i = 0; struck = -1; pic = [...mine]; wrong = ok >= 3 || (no > 1 && n.rng.chance(0.15)) ? -1 : n.rng.int(0, 2); if (wrong >= 0) pic[wrong] = n.rng.pick(ALL.filter((c) => !mine.includes(c))); { const d = 78 + Math.min(3, ok); n.say(sheet < 2 ? TT`Draft ${d}. Strike the wrong one!` : again ? TT`Draft ${d}, take two.` : TT`Draft ${d}. Look closely.`, 2.8); } sheet++; };
  const papers = (n: Named, dt: number) => { // 上一排是你做的，下一排是它画的
    const [rx, rz] = n.right, hide = st === 2 && ok > 1 && n.ease < 1.3; ax = damp(ax, cx, 3, dt); az = damp(az, cz, 3, dt);
    for (let k = 0; k < 3; k++) {
      const v = (k - 1) * 2.3, x = ax + rx * v, z = az + rz * v; if (mine[k]) n.mark('m' + k, { kind: 'glyph', ch: hide ? '?' : HAND[mine[k]!], x, y: 3.3, z, r: 0.62, a: hide ? 0.4 : 1, hue: 'gold' }); if (st < 2) continue; const all = st === 3 || t >= k * G - 0.25;
      n.mark('p' + k, { kind: 'disc', x, y: 1.3, z, r: 0.95, a: 0.6, hue: 'white' }); if (all) n.mark('c' + k, { kind: 'glyph', ch: HAND[pic[k]!], x, y: 1.3, z, r: 0.75, a: st === 2 && k < i ? 0.5 : 1, hue: st === 3 && k === wrong ? 'red' : 'ink' }); else n.noMark('c' + k); if (st === 2 && k === i && t >= 0) n.mark('now', { kind: 'ring', x, y: 1.3, z, r: 1.15, a: 1, hue: 'red', v: clamp(1 - (t - k * G) / G) });
    }
    n.gauge('me', tr('You'), 'seq', st === 1 ? mine.length : 3, 3, { chars: [0, 1, 2].map((k) => (mine[k] && !hide ? HAND[mine[k]!] : '?')) }); if (st > 1) n.gauge('pic', tr('Drawing'), 'seq', st === 3 ? 3 : Math.max(0, i), 3, { chars: [0, 1, 2].map((k) => (st === 3 || t >= k * G - 0.25 ? HAND[pic[k]!] : '?')) });
  };
  /** 判完停一停，让人看清错在哪，再翻下一张 */
  const pause = (n: Named, again: boolean) => { st = 3; n.noMark('now'); n.later(1.6, () => { if (st === 3) { if (left > 0) draw(n, again); else end(n); } }); };
  const good = (n: Named, text: string) => {
    ok++; left--; n.gauge('n', tr('Drafts'), 'pips', Math.min(4, ok), 4); n.chip(0.05); n.posture(14); n.jin(10); n.heal(3); n.fx('ink.ring', 1.4);
    if (ok === 4) { open = 6.5; n.chip(0.07); n.posture(40); n.slow(0.45, 0.5); n.fx('gold.ring', 1.6); n.say(tr('A perfect draft! It keeps this one.'), 4); end(n); return; } n.say(text, 2); pause(n, false);
  };
  const bad = (n: Named, v: number, text: string) => { left--; n.punish(v); n.fx('ink.burst', 1.4, { x: ax, y: 1.2, z: az }); n.say(text); pause(n, true); };
  return {
    init(n) { G *= n.ease; n.gauge('n', tr('Drafts'), 'pips', 0, 4); },
    step(n, dt, inp) {
      const f = n.fish, b = n.S.b; n.vul = open > 0 ? 2.2 : 0.45; if (open > 0 && (open -= dt) <= 0) { ok = 0; n.gauge('n', tr('Drafts'), 'pips', 0, 4); n.say(tr('Wait. The eyebrows. Start over!')); } if (n.s.phase !== 'fight') { if (st) end(n); return; }
      if (!st) { if (!n.idle || open > 0 || (q -= dt) > 0) return; st = 1; t = 0; no++; mine = []; tipT = 0; tip = ''; jab = false; for (const c of ALL) acc[c] = 0; { const D = clamp(Math.hypot(f.x - n.boat.x, f.z - n.boat.z), 12.5, 17); cx = n.boat.x + n.S.hx * D; cz = n.boat.z + n.S.hz * D; } ax = cx; az = cz; n.say(no > 1 ? tr("It's staring again. Three more moves!") : tr("It's drawing you! Make any three moves."), 3); n.fx('ink.ring', 1); }
      n.hush(1.3); n.safe(); t += dt; b.pull = 0.5; b.anim = 'swim'; { const v = Math.sin(t * 0.8) * 0.8, [rx, rz] = n.right; glide(n, cx + rx * v, -1.4, cz + rz * v, 2.2, dt); f.yaw = Math.atan2(n.S.hx, n.S.hz); } // 停在不远不近的地方，脸朝着你
      if (st === 1) {
        for (const c of ALL) if (!mine.includes(c) && mine.length < 3) { acc[c] = c === 'strike' ? (jab ? 9 : 0) : doing(c, inp) ? acc[c]! + dt : 0; if (acc[c]! > HOLD) add(n, c); } jab = false;
        if (!tip && (tipT += dt) > 0.7) { tip = ALL.map((_, k) => ALL[(k + no * 2) % 5]!).find((c) => !mine.includes(c))!; tipAt = n.s.t + 0.5; } if (tip) n.st.coach = how(tip, `l${no}_${mine.length}`, tipAt);
        if (t > 7 && mine.length < 3) { add(n, n.rng.pick(ALL.filter((c) => !mine.includes(c)))); n.say(tr('You froze. It made one up.')); t = 5.8; }
        if (mine.length === 3) { left = ok === 3 ? 1 : 2; draw(n); } papers(n, dt); return true;
      }
      if (st === 3) { papers(n, dt); n.st.coach = { k: `h${sheet}`, hand: 'free', lean: [0, 0] }; return true; }
      i = Math.max(0, Math.min(2, Math.floor(t / G))); papers(n, dt); n.st.coach = t >= 0 && i === wrong ? { k: `d${sheet}_${i}`, at: n.s.t - t + (i + 0.6) * G, win: 0.42 * G, hand: 'free', lean: [0, 0] } : { k: `h${sheet}`, hand: 'free', lean: [0, 0] };
      if (struck >= 0) { const k = struck; struck = -1; if (k === wrong) good(n, [tr("Right. That one isn't you."), tr('It squints. Fair point.'), tr('Rip! Next page.')][sheet % 3]!); else bad(n, 1.1, tr('That one was right. It looks hurt.')); }
      else if (wrong >= 0 && t > (wrong + 1) * G + 0.12) bad(n, 1.1, tr('You never did that. Too late now!')); else if (t > 3 * G) good(n, tr("All three right! It can't believe it."));
      return true;
    },
    event(n, e) { if (e.k !== 'strike') return; if (st === 1) jab = true; else if (st === 2 && e.power) { const w = t - n.S.inp.strikeAge; if (w > 0.1) struck = Math.min(2, Math.floor(w / G)); } },
  };
};

/** Three Bangs and a Nap：三锤一停。锤上跟着顿，停下来使劲收；收得越多弦越红，红了要放一放 */
const touyilu = (): Rule => {
  const HI = 0.7, ROUND = 3, REST = 2.3; let q = 3.4, st = 0, t = 0, no = 0, r = 0, heat = 0, beat = 0, hits = 0, slip = false, G = 0.8, WIN = 0.21, T1 = 1.2, cx = 0, cz = 0, sway = 0;
  const clear = (n: Named) => { st = 0; q = n.rng.range(4.5, 6); n.noMark('*'); n.noGauge('fire'); n.noGauge('hand'); };
  const hammer = (n: Named) => { st = 1; t = 0; beat = hits = 0; slip = false; T1 = r ? 0.95 : 1.2; G = (n.left < 0.5 ? 0.66 : 0.8) * (1 + (n.ease - 1) * 0.6); };
  const turn = (n: Named) => { if (++r >= ROUND) { n.say(tr('Break time.')); clear(n); } else hammer(n); };
  const burn = (n: Named) => { heat = 0.62; n.punish(1.05); n.fx('fire.burst', 1.6); n.say(tr('Line on fire! When it glows, Give.')); };
  return {
    init(n) { WIN *= n.ease; },
    step(n, dt, inp) {
      const f = n.fish, b = n.S.b; n.vul = st === 2 ? 2.3 : 0.42; if (n.s.phase !== 'fight') { if (st) clear(n); return; }
      if (!st) { if (!n.idle || (q -= dt) > 0) return; no++; r = 0; heat = 0.12; sway = 0; const D = clamp(Math.hypot(f.x - n.boat.x, f.z - n.boat.z), 14, 20); cx = n.boat.x + n.S.hx * D; cz = n.boat.z + n.S.hz * D; hammer(n); n.say(no > 1 ? tr('Back to work!') : tr('Three bangs. Strike on every one!'), 3); }
      n.hush(1.3); t += dt; sway += dt; const [rx, rz] = n.right; glide(n, cx + rx * Math.sin(sway * 0.7) * 1.2, -1.5, cz + rz * Math.sin(sway * 0.7) * 1.2, 2.2, dt); f.yaw = Math.atan2(-rx, -rz);
      n.gauge('hand', tr('Hammer'), 'seq', st === 1 ? beat : 3, 4, { chars: [tr('BANG'), tr('BANG'), tr('BANG'), st === 3 ? HAND.give : HAND.reel] }); n.gauge('fire', tr('Heat'), 'bar', heat, 1, { warn: heat > HI });
      n.mark('wire', { kind: 'line', x: n.boat.x + n.S.hx * 2.2, y: 2, z: n.boat.z + n.S.hz * 2.2, r: 0.1 + heat * 0.16, a: clamp(heat * 1.3 - 0.1), hue: heat > HI ? 'red' : 'gold', to: { x: f.x, y: 0, z: f.z } });
      if (st === 1) { // 三锤：圈合拢就顿；锤上别收
        n.safe(); const at = T1 + beat * G, u = clamp(1 - (at - t) / (beat ? G : T1)); b.pull = 0.5; b.anim = 'slam'; n.mark('ham', { kind: 'ring', x: f.x, y: 0.1, z: f.z, r: 1.2 + 4.5 * (1 - u), a: 1, hue: Math.abs(t - at) < WIN ? 'gold' : 'white', v: u });
        n.st.coach = { k: `h${no}_${r}_${beat}`, at: n.s.t + at - t, win: WIN, hand: 'free', lean: [0, 0] }; if (inp.reel && Math.abs(t - at) < 0.1) slip = true;
        if (t > at + WIN) { n.punish(0.6); n.fx('iron.shatter', 0.8); n.say(slip ? tr("Ouch! Don't Reel. Strike!") : tr('Missed a bang!')); slip = false; beat++; } if (beat > 2) { st = 2; t = 0; n.noMark('ham'); if (hits === 3) { n.chip(0.022); n.posture(10); n.fx('gold.ring', 1.1); } n.say(hits === 3 ? tr('Three for three! Nap time. Reel!') : tr('Nap time. Reel!'), 2); }
        return true;
      }
      // 停与淬：收是送火，放是下水
      heat = clamp(heat + (inp.reel ? 0.34 / n.ease ** 0.6 : inp.give ? -0.8 : -0.1) * dt); if (heat >= 0.995) burn(n);
      if (st === 2) { b.pull = 0.42; b.anim = 'limp'; n.st.coach = heat > HI ? { k: `x${no}_${r}`, lean: [0, 0], hand: 'free' } : { k: `r${no}_${r}`, lean: [0, 0], keep: [0.56, 0.78] }; if (t > REST) { t = 0; if (heat > HI - 0.12) { st = 3; n.say(tr('Red hot. Give!'), 2.4); } else turn(n); } return true; }
      n.safe(); b.pull = 0.6; b.anim = 'swim'; n.st.coach = { k: `q${no}_${r}_${Math.floor(t / 1.4)}`, lean: [0, 0], hand: 'give' };
      if (heat < 0.24) { heat = 0.14; n.chip(0.025); n.posture(8); n.jin(8); n.heal(2.5); n.fx('water.burst', 1); n.fx('ice.mark', 0.8); n.say(tr('Tsss. Nice and cool.'), 1.8); turn(n); } else if (t > 3.1 * n.ease) { heat = 0.2; n.punish(0.85); n.fx('fire.burst', 1); n.say(tr('Too hot! The line went soft.')); turn(n); }
      return true;
    },
    event(n, e) { if (e.k !== 'strike' || st !== 1 || beat > 2) return; const d = Math.abs(t - n.S.inp.strikeAge - (T1 + beat * G)); if (d > WIN) return; hits++; const pf = d < WIN * 0.35; heat = Math.min(0.6, heat + 0.05); n.chip(0.013 + (pf ? 0.006 : 0)); n.posture(pf ? 7 : 5); n.jin(4); n.heal(0.8); n.fx('fire.burst', 0.8 + beat * 0.3, { x: n.fish.x, y: 0, z: n.fish.z }); n.fx('skill.iron'); slip = false; beat++; },
  };
};

/** Laundry Day：它憋着，你也憋着。收线按住不放，松紧用竿子抬压 */
const shouyifu = (): Rule => {
  let q = 4, st = 0, t = 0, no = 0, H = 6, air = 1, load = 0, want = 0, seg = 0, segT = 0, sg = 1, gulp = 0, off = 0, cx = 0, cz = 0, ok = 0; const DEEP = 11;
  const clear = (n: Named) => { st = 0; q = n.rng.range(4.5, 6); n.noMark('up'); n.noGauge('air'); n.noGauge('turn'); }, LAND = [tr("East side's laundry is in. Let go!"), tr("West side's laundry is in. Let go!"), tr("South side's laundry is in. Let go!"), tr('North side lost a blanket. Let go!'), tr("That's all the laundry! Let go!")];
  return {
    init(n) { n.gauge('n', tr('Breaths'), 'pips', 0, 5); },
    step(n, dt, inp) {
      const f = n.fish, b = n.S.b, F = n.S.force; n.vul = st === 2 ? 1.5 : st === 1 ? 0.5 : 0.45; if (n.s.phase !== 'fight') { if (st) clear(n); return; }
      if (!st) { if (!n.idle || (q -= dt) > 0) return; st = 1; t = 0; H = Math.min(9.5, 5.4 + no * 0.9); no++; air = 1; load = want = 0; seg = 0; segT = 1.5; sg = n.rng.chance(0.5) ? 1 : -1; off = 0; const D = clamp(Math.hypot(f.x - n.boat.x, f.z - n.boat.z), 20, 27); cx = n.boat.x + n.S.hx * D; cz = n.boat.z + n.S.hz * D; n.say(no > 1 ? tr('Down again. Hold Reel!') : tr('It holds its breath. You hold Reel!'), 3); n.fx('water.dive'); }
      n.hush(1.4); t += dt; n.gauge('turn', tr('Together'), 'turn', st - 1, 2, { chars: [tr('Hold'), tr('Let go')] });
      if (st === 1) {
        n.S.ai.grace = Math.max(n.S.ai.grace, 0.3); const u = clamp(t / H); glide(n, cx + n.right[0] * Math.sin(t * 0.4) * 3, -1.2 - DEEP * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7, cz + n.right[1] * Math.sin(t * 0.4) * 3, 2.4, dt); f.yaw = Math.atan2(-n.right[0], -n.right[1]); b.anim = u < 0.5 ? 'dive' : 'rise';
        // 水压一阵紧一阵松：按着收不放，紧了压竿，松了抬竿
        if ((segT -= dt) <= 0) { sg = -sg; seg++; want = u > 0.86 ? 0 : (sg > 0 ? 0.34 : -0.32) / n.ease; segT = n.rng.range(1.7, 2.4) * n.ease; if (want) n.say(want > 0 ? tr('Too tight! Lean down.') : tr('Too loose! Lean up.'), 1.5); } load = damp(load, want, 2.6, dt); const lift = clamp(inp.lean[1], -1, 1) * 0.33;
        const T = 0.57 + load + lift, lr = inp.give ? -0.22 : inp.reel ? 0.26 * Math.min(1.6, n.S.st.reel) * (inp.amt ?? 1) : 0; b.pull = (T - (inp.reel ? 0 : 0.14) - lr) / F; off = inp.reel ? 0 : off + dt;
        const loose = off > 0.3 * n.ease, bad = n.S.T > 0.85 || n.S.T < 0.33; air -= (dt / (H * 1.5)) * (1 + (loose && t > 1.2 ? 4.2 : 0) + (bad ? 2.6 / n.ease : 0)); n.gauge('air', tr('Your air'), 'bar', clamp(air), 1, { warn: loose || bad });
        n.mark('up', { kind: 'ring', x: f.x, y: 0.04, z: f.z, r: 5 - 2.5 * u, a: 0.35 + 0.6 * u, hue: air < 0.3 ? 'red' : 'blue', v: u }); n.st.coach = { k: `d${no}_${seg}`, hand: 'reel', lean: [0, want > 0 ? -1 : want < 0 ? 1 : 0] };
        if (air <= 0) { n.punish(1.7); n.fx('water.burst', 1.5, { x: f.x, y: 0, z: f.z }); n.say(loose ? tr('You let go. Glug.') : tr('Too wobbly. Glug.')); clear(n); return true; }
        if (u >= 1) { st = 2; t = 0; gulp = 0; ok++; n.gauge('n', tr('Breaths'), 'pips', Math.min(5, ok), 5); n.chip(0.055 + 0.05 * clamp(air)); n.posture(12); n.jin(14); n.heal(5); n.S.emit({ k: 'splash', size: 3.4, x: f.x, z: f.z }); n.fx('water.beam', 2.2, { x: f.x, y: 0, z: f.z }); n.fx('fire.rain', 1.4, { x: f.x, y: 9, z: f.z }); n.fx('whale.blow'); n.say(LAND[Math.min(4, ok - 1)]!, 2.6); if (ok === 5) { n.posture(40); n.fx('gold.ring', 2.4); } }
        return true;
      }
      // 换气：它喷，你松手
      n.safe(); glide(n, cx, -0.7, cz, 2, dt); b.pull = 0.56; b.anim = 'breathe'; n.mark('up', { kind: 'beam', x: f.x, y: 0, z: f.z, r: 1.1, a: clamp(1.4 - t / 2), hue: 'white', v: clamp(1 - t / 3) }); air = damp(air, 1, 2, dt); n.gauge('air', tr('Your air'), 'bar', clamp(air), 1); n.st.coach = { k: 's' + no, hand: 'free', lean: [0, 0] };
      if (inp.reel && t > 0.5 * n.ease && gulp >= 0 && (gulp += dt) > 0.4 * n.ease) { gulp = -1; n.punish(0.8); n.say(tr('Let go! Time to breathe.')); } if (t > 2.8) clear(n); return true;
    },
  };
};

export const R_EMBER: Record<string, () => Rule> = { nm_ember_1: bashiyi, nm_ember_2: touyilu, nm_ember_3: shouyifu };
