// Skysea 三条的规矩。天上的东西都轻，力气用不上：一条要捧，一条要坐稳，一条要跟着风转。
import type { MoveId } from '../../core/types';
import { t as tr } from '../../i18n';
import { clamp, damp, wrapPi } from '../../core/math';
import { DIR8 } from '../fight/kit';
import type { Named, Rule } from './kit';

/** 云面上的一处：船前 L 米，再往屏幕右 x、往远处 y */
const spot = (n: Named, L: number, x: number, y: number) => { const [rx, rz] = n.right, hx = n.S.hx, hz = n.S.hz; return { x: n.boat.x + hx * (L + y) + rx * x, z: n.boat.z + hz * (L + y) + rz * x }; };
const reach = (n: Named, near: number, far: number) => clamp(Math.hypot(n.fish.x - n.boat.x, n.fish.z - n.boat.z), near, far);
const toward = (l: readonly number[], d: readonly number[]) => { const m = Math.hypot(l[0]!, l[1]!); return m < 0.45 ? 0 : (l[0]! * d[0]! + l[1]! * d[1]!) / (m * Math.hypot(d[0]!, d[1]!)); };
/** 赏多少：慢弦多给一点，少拖几回合 */
const gain = (n: Named, k: number) => k * Math.sqrt(n.ease);
/** 朝某个方向的风：世界偏航 */
const yawOf = (n: Named, d: readonly number[]) => { const [rx, rz] = n.right, x = rx * d[0]! + n.S.hx * d[1]!, z = rz * d[0]! + n.S.hz * d[1]!; return Math.atan2(-x, -z); };

/** Is This Seat Taken?：它不落地。抬竿给它当枝，手别动，等它落稳；再抬着竿放线，把枝子低下来。一收它就飞 */
const zhushi = (): Rule => {
  const N = 7, BR: [number, number][] = [[-0.72, 0.7], [0, 1], [0.72, 0.7]]; let L = N, m: 'fly' | 'land' | 'sit' = 'fly', q = 2.6, t = 0, ok = 0, bad = 0, off = 0, p = 0, no = 0, sore = 0, acts = 0, dir = BR[1]!; const SKIM = 0.06; /* 贴着云面飞：再高镜头就要扑上去，枝子出了画 */
  const leave = (n: Named, sec: number) => { m = 'fly'; q = sec; n.noMark('*'); n.noGauge('sit'); };
  return {
    init(n) { n.gauge('up', tr('Branches'), 'pips', N, N); },
    step(n, dt, inp) {
      n.vul = 0.12; const f = n.fish, b = n.S.b; if (!n.idle) { if (m !== 'fly') leave(n, 1.6); return; } n.hush(1.5); t += dt; b.vk = true; b.vkk = 5; b.agil = 3.4; b.anim = 'swim'; const T = n.S.T, D = reach(n, 8, 13), climb = (y: number, v: number) => { b.vert = clamp((y - f.y) * 1.8, -v, v); };
      if (m === 'fly') { // 绕着枝头盘旋；弦一重它就往上挪
        climb(SKIM - 0.25 + 0.25 * Math.sin(n.st.t * 1.7), 3); b.pull = 0.31; b.lat = 2.6 * Math.sin(n.st.t * 0.85); n.st.coach = { k: 'f' + no, lean: [0, 0], keep: [0.24, 0.42] };
        if (T > 0.6) sore += dt; else sore = Math.max(0, sore - dt * 1.5); if (sore > 1.15 * n.ease) { sore = 0; n.punish(0.75); if (L < N) { L++; n.mend(0.05); n.gauge('up', tr('Branches'), 'pips', L, N); } n.say(tr('Too rough. It moves up a branch.')); n.fx('wind.burst', 0.8); }
        if ((q -= dt) > 0) return true; if (acts++ % 3 === 1) { q = 1.8; n.play(n.rng.pick<MoveId>(['leap', 'skyrun', 'gulp'])); return true; }
        m = 'land'; t = ok = bad = p = 0; no++; dir = n.rng.pick(BR.filter((d) => d !== dir)); n.say(no < 3 ? tr('It wants to sit. Lean up. Be a branch!') : tr('It wants to sit down.')); n.fx('wood.ring', 0.7); return true;
      }
      const P = spot(n, D, dir[0] * 4.6, 0), [rx, rz] = n.right, side = (P.x - f.x) * rx + (P.z - f.z) * rz, held = toward(inp.lean, dir) > 0.85; b.lat = clamp(side * 2.6, -8, 8); b.agil = 7; b.pull = 0.28; n.safe();
      climb(SKIM, 3); const tip = spot(n, 2.4, dir[0] * 1.8, 0), pass = m === 'sit' || held; n.mark('twig', { kind: 'line', ...tip, y: 3.1 - 1.7 * p, to: { ...P, y: 0.7 }, r: 0.12, a: pass ? 0.95 : 0.45, hue: pass ? 'gold' : 'green' });
      if (m === 'land') {
        n.mark('knot', { kind: 'lamp', ...P, y: 0.8, r: 0.5, a: 0.9, hue: held ? 'gold' : 'green' }); const W = 3 * n.ease; n.mark('perch', { kind: 'ring', ...P, y: 0.25, r: 2, a: 0.9, hue: held ? 'gold' : 'green', v: clamp(1 - t / W) }); n.st.coach = { k: `l${no}.${t > W * 0.45 && ok <= 0 ? 1 : 0}`, lean: dir, hand: 'free' };
        if (inp.reel) bad += dt; if (held && !inp.reel && !inp.give) ok += dt; else ok = Math.max(0, ok - dt * 2);
        if (ok >= 0.7) { m = 'sit'; t = p = bad = off = 0; n.fx('gold.ring', 0.7); n.say(no < 3 ? tr("It's sitting! Stay up, and Give.") : tr("It's sitting!")); n.noMark('perch'); n.noMark('knot'); } else if (bad > 0.75 * n.ease) { n.punish(0.7); n.say(tr('You reeled. It left.')); n.fx('wind.burst', 0.8); leave(n, 2); } else if (t > W) { n.punish(0.55); n.say(tr('Nowhere to sit. Off it goes.')); leave(n, 2); } return true;
      }
      if (inp.reel) bad += dt; if (held) off = 0; else off += dt; if (inp.give && held) p += dt / 1.25; const W = 3.6 * n.ease; n.gauge('sit', tr('Lower'), 'bar', p, 1, { warn: bad > 0.1 || off > 0.3 }); n.mark('drop', { kind: 'ring', ...P, y: 0.25, r: 2, a: 0.9, hue: 'gold', v: Math.max(0.04, p) }); n.st.coach = { k: `s${no}.${t > W * 0.45 && p <= 0 ? 1 : 0}`, lean: dir, hand: 'give' };
      if (p >= 1) { L = Math.max(0, L - 1); n.d.down = (n.d.down ?? 0) + 1; n.gauge('up', tr('Branches'), 'pips', L, N); n.chip(gain(n, 0.128)); n.posture(12); n.jin(10); n.heal(4); n.fx('gold.ring', 1.2); n.say(['', tr('One more branch!'), tr("It's fixing its feathers."), tr('It might like you.'), tr('It takes a look at you.'), tr('Down a branch.'), tr('Right next to you.')][L ? Math.min(5, L) : 6]!); if (!L) L = 1; leave(n, n.rng.range(2.6, 3.8)); }
      else if (bad > 0.45 * n.ease) { n.punish(0.75); n.say(tr('You tugged. Empty branch.')); n.fx('wind.burst', 0.9); leave(n, 2); } else if (off > 0.65 * n.ease || t > W) { n.punish(0.55); n.say(t > W ? tr('It got bored.') : tr('The branch is gone. So is the bird.')); leave(n, 2); } return true;
    },
  };
};

/** Good for Nothing：船坐在它背上。圈里那颗灯滑向哪边，就往反边倾；灯在正中，收着线，它才漏气。后半场前后也滑 */
const meichuyong = (): Rule => {
  const IN = 0.45, U = 1, R = 4.4; let x = 0, y = 0, wx = 0.18, wy = 0, wt = 3, calm = 0, grace = 2.5, rest = 8, puff = 0, two = false, oct = -1;
  return {
    init(n) { n.gauge('air', tr('Air'), 'bar', 1, 1); },
    step(n, dt, inp) {
      const f = n.fish, b = n.S.b; n.vul = 0.2; n.gauge('air', tr('Air'), 'bar', n.left, 1, { warn: Math.hypot(x, y) > 0.75 }); if (!n.idle) { x = damp(x, 0, 0.8, dt); y = damp(y, 0, 0.8, dt); calm = 0; grace = Math.max(grace, 0.7); n.noMark('*'); return; }
      n.hush(1.5); const T = n.S.T; if (!two && n.left < 0.55) { two = true; n.say(tr('It rolls! Now you slide both ways.')); n.fx('wind.burst', 1.2); grace = 1.2; }
      if ((wt -= dt) <= 0) { wt = n.rng.range(2.4, 3.8); const a = n.rng.range(0.14, 0.22) + 0.07 * (1 - n.left); wx = n.rng.chance(0.65) ? -Math.sign(wx) * a : Math.sign(wx) * a; wy = two ? (n.rng.chance(0.5) ? 1 : -1) * a * 0.8 : 0; if (two) wx *= 0.8; }
      // 离正中越远滑得越快；拽得越狠滑得越快——拽它就是拽自己
      const k = 0.24 + 0.32 * Math.min(1, T), hard = 1 + Math.max(0, T - 0.78) * 4, g = grace > 0 ? 0.3 : 1; grace -= dt; const push = (v: number, a: number) => v * (v * a > 0 && Math.abs(a) > 0.12 ? 0.35 : U); /* 顺着滑的方向倾，只算推了一小把 */ x += ((x * k + wx * hard) * g + push(inp.lean[0], x)) * dt; y = two ? y + ((y * k + wy * hard) * g + push(inp.lean[1], y)) * dt : damp(y, 0, 2, dt); const r = Math.hypot(x, y), good = r < IN;
      // 它趴在船前头，背拱到船底下
      const D = 8.5 + 0.35 * Math.sin(n.st.t * 0.6), s = spot(n, D, 0, 0), mv = (a: number, c: number) => clamp((c - a) * 2.2, -7, 7) * dt; f.x += mv(f.x, s.x); f.z += mv(f.z, s.z); f.y += mv(f.y, -6.4 + 0.5 * Math.sin(n.st.t * 0.9)); f.yaw = wrapPi(f.yaw + wrapPi(Math.atan2(-n.right[0], -n.right[1]) - f.yaw) * Math.min(1, dt)); b.pull = 0.45; b.anim = 'swim';
      const c = spot(n, 8, 0, 0), l = spot(n, 8, x * R, y * R * 0.9), hue = good ? 'gold' as const : r > 0.75 ? 'red' as const : 'white' as const; n.mark('rim', { kind: 'ring', ...c, y: 0.35, r: R, a: 0.5, hue: 'white' }); n.mark('mid', { kind: 'ring', ...c, y: 0.35, r: R * IN, a: 0.9, hue: good ? 'gold' : 'white', v: clamp(calm / 4) }); n.mark('ball', { kind: 'lamp', ...l, y: 0.6, r: 0.8, a: 1, hue });
      if (r > 0.15) n.mark('slide', { kind: 'gust', ...l, y: 0.5, r: 1.2 + r * 1.6, yaw: yawOf(n, [x, y]), a: clamp(r), hue }); else n.noMark('slide');
      const want = Math.atan2(-x, -y) / (Math.PI / 4); if (r < (oct >= 0 ? 0.16 : 0.3)) oct = -1; else if (oct < 0 || Math.abs(((want - oct + 12) % 8) - 4) > 0.8) oct = (Math.round(want) + 8) % 8; const o = oct; n.st.coach = { k: `${o}${r > 0.62 ? '!' : ''}${r > 0.82 ? '!' : ''}`, lean: o < 0 ? [0, 0] : DIR8[o]!, keep: [0.5, 0.72] };
      calm = good ? calm + dt : Math.max(0, calm - dt * 3); if (good && T > 0.34 && T < 0.92) { n.chip(gain(n, (dt / 128) * (1 + 0.8 * Math.min(1, calm / 4))), 'air'); if (calm > 2) n.heal(0.7 * dt); if ((puff -= dt) <= 0) { puff = 1.5; n.fx('wind.ring', 0.6, { ...c, y: 0.3 }); } }
      if (r > 1) { const w = Math.sign(x) || 1; x = y = 0; calm = 0; grace = 1.8; n.punish(0.42); n.S.rollV += w * 1.6; n.fx('splash.l', 0.8); n.fx('wind.burst', 1, { ...c, y: 0 }); n.say(tr('You slid off. Climb back on.')); }
      if ((rest -= dt) <= 0 && good) { rest = n.rng.range(9, 13); n.play(n.rng.pick<MoveId>(['puffup', 'headshake', 'puffup', 'deadweight'])); } return true;
    },
    after(n) { if (n.idle) n.boat.roll = damp(n.boat.roll, clamp(x * 0.34, -0.4, 0.4), 6, n.S.dt); },
  };
};

/** All the Way Up：一层换一种风。一面风，竿顺着倒；转圈的风，竿跟着转；最上头没有风，自己转出来 */
const jiuwanli = (): Rule => {
  const W3 = 7.5; let on = false, q = 3.4, t = 0, no = 0, ok = 0, d: readonly number[] = DIR8[6]!, th = 0, spin = 1, w = 0, was = NaN, dir = 0, late = 0, R = 6; const all = () => [DIR8[6]!, DIR8[2]!, DIR8[0]!]; const at = (a: number): [number, number] => [Math.sin(a), Math.cos(a)];
  const stop = (n: Named, sec: number) => { on = false; q = sec; n.noMark('*'); n.noGauge('wind'); };
  const rise = (n: Named, k: number, say: string) => { n.d.up = (n.d.up ?? 0) + 1; n.chip(gain(n, k)); n.posture(14); n.jin(10); n.heal(4); n.fx('wind.burst', 1.5); n.fx('gold.ring', 1); n.say(say); };
  const fall = (n: Named, v: number, say: string) => { n.punish(v); n.fx('wind.shatter', 1); n.say(say); };
  return {
    phases: [0.34, 0.33, 0.33],
    init(n) { n.gauge('li', tr('Height'), 'bar', 0, 9); },
    phase(n, i) { stop(n, i ? 1.6 : 3.4); no = 0; n.say([tr('Lean where the wind goes.'), tr('One level up. This wind runs in circles.'), tr('The top. No wind at all.')][i]!, 4.5); if (i) n.fx('wind.field', 1.6); },
    step(n, dt, inp) {
      n.vul = 0.2; const f = n.fish, b = n.S.b, i = n.phase; n.gauge('li', tr('Height'), 'bar', 9 * (1 - n.left), 9); if (!n.idle) { if (on) stop(n, 1.6); return; }
      if (!on) { if (q < 1.4 && no) n.hush(0.5); /* 歇口气，它自己出一招 */ if ((q -= dt) > 0) return; on = true; t = ok = w = 0; was = NaN; dir = late = 0; no++; spin = n.rng.chance(0.5) ? 1 : -1; if (i === 0) { const o = d; d = n.rng.pick(all().filter((z) => z !== o)); } th = n.rng.pick([0, Math.PI / 2, -Math.PI / 2]); n.say(i === 0 ? tr('Here comes the wind!') : i === 1 ? tr("It's spinning! Lean around with it.") : tr('No wind. Spin it yourself!')); n.fx('wind.trail', 1); }
      n.hush(1.2); t += dt; const L = reach(n, 11, 17), l = inp.lean, c = spot(n, L, 0, 0); b.agil = 2.6; b.anim = 'swim'; const go = (v: readonly number[], s: number) => { b.lat = v[0]! * s; b.vert = clamp((-5 + v[1]! * 2.5 - f.y) * 0.9, -3, 4); };
      const gusts = (v: readonly number[], a: number, hue: 'white' | 'blue' | 'gold') => { const yaw = yawOf(n, v); for (let k = 0; k < 7; k++) { const u = ((n.st.t * (0.5 + 0.06 * k) + k * 0.37) % 1) * 2 - 1, s = ((k * 0.618) % 1) * 2 - 1, p = spot(n, L, v[0]! * u * R * 1.4 - v[1]! * s * R, v[1]! * u * R + v[0]! * s * R * 0.7); n.mark('w' + k, { kind: 'gust', ...p, y: 0.5 + (k % 3) * 0.7, r: 3.2, yaw, a: a * (1 - u * u), hue }); } };
      if (i === 0) { // 一面风：先飘几缕，再刮实
        const S0 = 0.95, D = 2.3, blow = t > S0, good = toward(l, d) > 0.7; if (blow && good) ok += dt; b.pull = blow ? 0.52 : 0.4; go(d, blow ? 4.5 : 1.5); gusts(d, blow ? 1 : 0.45, good ? 'gold' : 'white'); const p = spot(n, L, d[0]! * R, d[1]! * R * 0.8); n.mark('to', { kind: 'ring', ...p, y: 0.4, r: 1.5, a: 0.8, hue: good ? 'gold' : 'blue', v: clamp(ok / (D * 0.6)) });
        if (blow && !late && !good && t > S0 + 0.25) { late = 1; n.S.vibK = 1; } n.st.coach = { k: `g${no}.${late}`, lean: d as [number, number], keep: [0.46, 0.68] }; if (t >= S0 + D) { if (ok >= (D * 0.6) / Math.sqrt(n.ease)) rise(n, 0.066, [tr('Up we go!'), tr('A bit higher.'), tr('Light as a feather.')][no % 3]!); else fall(n, 0.85, tr('Against the wind. Ouch.')); stop(n, n.rng.range(2.6, 3.8)); } return true;
      }
      if (i === 1) { // 转圈风：灯绕着走，竿指着灯
        const S0 = 1.1, D = 5.2, blow = t > S0; if (blow) th += spin * ((Math.PI * 2) / (3.7 * Math.sqrt(n.ease))) * dt; if (no > 2 && blow && t - dt <= S0 + D * 0.5 && t > S0 + D * 0.5) { spin = -spin; n.say(tr('The wind turned around!')); } const v = at(th), good = toward(l, v) > 0.5; if (blow && good) ok += dt; b.pull = 0.46; go(v, 4.5);
        for (let k = 0; k < 6; k++) { const a = th - spin * k * 0.42, z = at(a), p = spot(n, L, z[0] * R, z[1] * R * 0.8); n.mark('c' + k, { kind: k ? 'disc' : 'lamp', ...p, y: 0.5, r: k ? 0.5 - k * 0.05 : 0.8, a: k ? 0.6 - k * 0.09 : 1, hue: good ? 'gold' : 'blue' }); } n.mark('eye', { kind: 'ring', ...c, y: 0.3, r: R, a: 0.35, hue: 'white', v: clamp(1 - (t - S0) / D) }); n.gauge('wind', tr('Tailwind'), 'bar', clamp(ok / (D * 0.6)), 1);
        if (blow && !good && late < 2 && t > S0 + 0.5 + late * 1.5) { late++; n.S.vibK = 1; } n.st.coach = { k: `c${no}.${late}`, lean: v, keep: [0.44, 0.68] }; if (t >= S0 + D) { if (ok >= (D * 0.6) / Math.sqrt(n.ease)) rise(n, 0.092, [tr('Once around, and up!'), tr('Another lap!'), tr('The clouds are under your feet.')][no % 3]!); else fall(n, 0.9, tr('Lost the wind. Down a bit.')); stop(n, n.rng.range(2.6, 3.8)); } return true;
      }
      // 没有风：你画圈，它跟着你的竿转；停手就散
      const m = Math.hypot(l[0], l[1]), a = Math.atan2(l[0], l[1]); if (m > 0.5) { if (!Number.isNaN(was)) { const da = clamp(wrapPi(a - was), -1.6, 1.6); if (Math.abs(da) > 1e-4) { const s = Math.sign(da); if (s === dir || w <= 0.02) { dir = s; w += Math.abs(da) / (Math.PI * 2 * 1.9); } else w -= Math.abs(da) / (Math.PI * 2); } } was = a; th = a; } else was = NaN; w = clamp(w - dt * 0.07);
      const v = at(th), T3 = W3 * n.ease; b.pull = 0.42; go(v, m > 0.5 ? 5 : 0.5); n.gauge('wind', tr('Your wind'), 'bar', w, 1, { warn: t > T3 * 0.7 && w < 0.6 }); n.mark('eye', { kind: 'ring', ...c, y: 0.3, r: R, a: 0.4, hue: 'white', v: clamp(1 - t / T3) }); const p = spot(n, L, v[0] * R, v[1] * R * 0.8); n.mark('hand', { kind: 'lamp', ...p, y: 0.5, r: 0.7, a: 0.5 + 0.5 * w, hue: 'gold' }); if (w > 0.12) gusts([v[1] * dir, -v[0] * dir], w, 'gold'); else n.noMark('w*');
      const turn = no % 2 ? 1 : -1; if (m < 0.4 && late < 2 && t > 1.2 + late * 1.8) { late++; n.S.vibK = 1; } n.st.coach = { k: `u${no}.${late}`, lean: at(turn * n.st.t * Math.PI * 2 * 0.62), keep: [0.44, 0.68] };
      if (w >= 1) { rise(n, 0.108, [tr("You're the wind now."), tr('One more lap! Almost the top!'), tr("It's spinning with you.")][no % 3]!); stop(n, n.rng.range(2.4, 3.4)); } else if (t > T3) { fall(n, 0.9, tr("Didn't catch. Down a bit.")); n.mend(0.015); stop(n, n.rng.range(2.4, 3.4)); } return true;
    },
  };
};

export const R_SKYSEA: Record<string, () => Rule> = { nm_skysea_1: zhushi, nm_skysea_2: meichuyong, nm_skysea_3: jiuwanli };
