// Aurora Shelf 三条的规矩。
//   Shut the Door：贴在冰台上，哪边翘起来就往哪边撬，跟挪柜子一样，左一下右一下；
//   Five More Minutes：打呼的时候收，静下来就别动，梦游的时候放着走。吵醒了硬打一阵；
//   Checkers：一黑一白轮着来。应完一头，松着弦把竿扫给另一头。
import { t as tr } from '../../i18n';
import { clamp, damp } from '../../core/math';
import type { MoveId } from '../../core/types';
import type { Named, Rule } from './kit';
import { frame, hand, outward, spot, type Frame } from './voltage';

/** Shut the Door */
const menban = (): Rule => {
  const NEED = 3.5; let stuck = false, q = 2.6, F: Frame, side: 1 | -1 = 1, sideT = 2, since = 0, p = 0, wrong = 0, dull = 0, idle = 0, e = 0, no = 0, flips = 0;
  const flip = (n: Named) => { stuck = false; flips++; q = (8.5 - Math.min(2, flips * 0.3)) * Math.min(1.25, n.ease); n.noMark('*'); n.chip(0.04); n.posture(20); n.jin(10); n.heal(4); n.fish.open = 2; n.fx('ice.shatter', 1.4); n.fx('splash.l'); n.slow(0.45, 0.35); n.say([tr('Open! Reel!'), tr('Open again!'), tr('The hinges are getting loose.'), tr('It wanted some air too.')][Math.min(3, flips - 1)]!); };
  return {
    init(n) { n.gauge('feng', tr('Gap'), 'bar', 0, 1); },
    step(n, dt, inp) {
      const f = n.fish; if (!stuck) { n.vul = 1; n.gauge('feng', flips ? tr('Open') : tr('Gap'), 'bar', flips ? clamp(q / 8.5) : 0, 1, { warn: flips > 0 && q < 2 }); q -= dt; if (!n.idle || q > 0) return; stuck = true; F = frame(n); side = n.rng.chance(0.5) ? 1 : -1; sideT = n.rng.range(1.8, 2.8); since = 0; p = 0; wrong = dull = idle = e = 0; no++; n.stop(); n.say(tr("It's flat on the ice. Which side lifts?")); n.fx('ice.crack', 1); }
      e += dt; n.vul = 0.08; n.safe(); n.hush(1.3); hand(n, inp, 0.5, 0.78, 0.26); const c = spot(n, F, 9.5, 0), k = 1 - Math.exp(-5 * dt); f.x += (c.x - f.x) * k; f.z += (c.z - f.z) * k; f.y = damp(f.y, -2.6, 5, dt); f.yaw = outward(F); n.S.b.anim = 'cling';
      if (e < 0.7) { n.S.b.roll = 0; return true; }
      since += dt; if ((sideT -= dt) <= 0) { side = -side as 1 | -1; sideT = n.rng.range(1.5, 2.7); since = 0; wrong = 0; n.fx('boat.creak', 0.9); n.say(side > 0 ? tr('Right side!') : tr('Left side!'), 1.3); }
      const lx = inp.lean[0] * side, right = lx > 0.4, back = lx < -0.4; n.S.b.roll = side * (0.16 + 0.4 * p); idle += dt;
      if (right && inp.reel) { p = clamp(p + dt / NEED); idle = Math.max(0, idle - dt * 2); wrong = 0; n.chip(0.006 * dt); n.S.vibK = Math.max(n.S.vibK, 0.25); } else if (back && inp.reel && since > 0.5 * n.ease) wrong += dt; else p = Math.max(0, p - dt * 0.05);
      dull = inp.reel && !right && !back ? dull + dt : 0; if (dull > 1.4) { dull = 0; n.say(tr("Don't pull straight. Lean!"), 1.8); p = Math.max(0, p - 0.08); }
      if (wrong > 0.45 * n.ease) { wrong = 0; since = 0; p = Math.max(0, p - 0.3); n.punish(0.85); n.fx('ice.crack', 1); n.say(tr('Wrong side. SLAM.')); }
      if (idle > 6.5 * n.ease) { idle = 0; n.punish(0.9); n.fx('ice.groan', 1); n.say(tr('It grips harder. The boat dips.')); }
      // 冰台、两条边。翘起来的那边亮，门缝有多宽柱子就有多高
      n.mark('ice', { kind: 'disc', x: c.x, y: -3.1, z: c.z, r: 5, a: 0.5, hue: 'blue' }); const half = 0.5 * f.inst.len * 0.62; for (const s of [-1, 1]) { const x = f.x + F.rx * s * half, z = f.z + F.rz * s * half, up = s === side; n.mark('e' + s, { kind: 'beam', x, y: -2.4, z, r: 0.35, a: up ? 1 : 0.12, hue: up ? 'gold' : 'blue', v: up ? 0.25 + 0.75 * p : 0.08 }); if (up) n.mark('ch', { kind: 'glyph', x: f.x + F.rx * s * (half + 1.2), y: 1, z: f.z + F.rz * s * (half + 1.2), r: 0.8, a: 1, hue: right ? 'gold' : 'white', ch: tr('LIFT|~pry it up') }); }
      n.gauge('feng', tr('Gap'), 'bar', p, 1, { warn: wrong > 0 || idle > 4.5 * n.ease }); n.st.coach = { k: `${side}.${no}.${Math.floor(since / 1.4)}`, lean: [side, 0], hand: 'reel' }; if (p >= 1) flip(n); return true;
    },
  };
};

/** Five More Minutes */
const sibailingyi = (): Rule => {
  type Ph = 'snore' | 'quiet' | 'dream'; const Z: Record<Ph, string> = { snore: 'Zzz', quiet: '!', dream: '?' }; let awake = 0, F: Frame | null = null, ph: Ph = 'snore', left = 3.4, all = 3.4, t = 0, wake = 0, no = 0, woke = 0, near = 24, puff = 0, side = 1, off = 0, nap = 0;
  const turn = (n: Named, to: Ph) => { ph = to; no++; t = 0; const r = n.rng; all = left = to === 'snore' ? r.range(2.6, 4.4) : to === 'quiet' ? r.range(1.3, 2.1) : r.range(1.8, 2.6); if (to === 'quiet') { n.say(tr('It stopped snoring. Hands off!'), 1.5); n.fx('whiteout.hush', 0.7); } if (to === 'dream') { side = r.chance(0.5) ? 1 : -1; n.say(tr("It's sleepswimming. Give!"), 2); n.fx('water.whirl', 0.6); } };
  const stir = (n: Named, v: number) => { wake = clamp(wake + v); if (wake >= 1 && !awake) { awake = 12; woke++; nap = 0; n.noMark('*'); n.say(woke > 1 ? tr('Awake again. Even grumpier.') : tr("You woke it. It's grumpy.")); n.punish(0.8); n.fx('giant.roar', 0.8); n.fx('splash.xl'); n.S.ai.next = 0.5; } };
  return {
    init(n) { n.gauge('xing', tr('Waking up'), 'bar', 0, 1); },
    step(n, dt, inp) {
      const f = n.fish; if (awake > 0) { n.vul = 0.5; awake -= dt; n.gauge('xing', tr('Awake'), 'bar', clamp(awake / 12), 1, { warn: true }); if ((awake <= 0 && n.idle) || n.s.phase === 'broken') { if (n.s.phase === 'broken') return; awake = 0; wake = 0.25; F = null; n.say(tr('Big yawn. Back to sleep.')); turn(n, 'snore'); } else if (awake <= 0) awake = 0.01; return; }
      if (n.s.phase === 'broken') return; if (!F) { F = frame(n); near = clamp(n.S.dh, 8, 26); n.stop(); nap = 0; if (!no) n.say(tr('Still asleep. Reel while it snores.')); }
      nap += dt; n.safe(); n.hush(1.5); t += dt; left -= dt; n.vul = 0.3; const grace = 0.5 * n.ease, press = inp.reel || inp.give; hand(n, inp, 0.34, 0.6, 0.18);
      if (ph === 'snore') { wake = Math.max(0, wake - dt * 0.05); if (inp.reel) n.chip(dt * 0.0078, 'nap'); puff -= dt; if (puff <= 0) { puff = 1.3; n.fx('whiteout.breath', 0.5); } n.st.coach = { k: 'h' + no, hand: 'reel' }; }
      else if (ph === 'quiet') { if (press && t > grace) stir(n, dt * (inp.reel ? 0.71 : 0.48)); n.st.coach = { k: 'j' + no, hand: 'free' }; }
      else { if (t > grace && !inp.give) stir(n, dt * (inp.reel ? 0.71 : 0.42)); else if (inp.give) n.chip(dt * 0.006, 'nap'); n.st.coach = { k: 'm' + no, hand: 'give' }; }
      if (awake > 0) return;
      // 一点点往船边挪；梦游时往一边晃出去
      near = damp(near, 7.5 + 15 * n.left + (ph === 'dream' ? 5 : 0), 1.2, dt); off = damp(off, ph === 'dream' ? side * 5 : 0, 1.5, dt); const p = spot(n, F, near, off), k = 1 - Math.exp(-2.5 * dt); f.x += (p.x - f.x) * k; f.z += (p.z - f.z) * k; f.y = damp(f.y, -2.2 + 0.25 * Math.sin(n.st.t * 1.6), 2, dt); f.yaw += clamp(Math.sin(outward(F) + Math.PI / 2 + off * 0.1 - f.yaw), -0.6, 0.6) * dt; n.S.b.roll = 0.3; n.S.b.anim = ph === 'dream' ? 'swim' : 'breathe';
      const y = 1.6 + f.inst.len * 0.12 + (ph === 'snore' ? 0.5 * Math.sin(t * 3.6) : 0); n.mark('z', { kind: 'glyph', x: f.x, y, z: f.z, r: ph === 'snore' ? 1.1 + 0.25 * Math.sin(t * 3.6) : 1, a: 1, hue: ph === 'snore' ? 'blue' : ph === 'quiet' ? 'red' : 'violet', ch: Z[ph] });
      n.mark('ring', { kind: 'ring', x: f.x, y: 0.05, z: f.z, r: 3.4, a: 0.7, hue: ph === 'snore' ? 'blue' : ph === 'quiet' ? 'red' : 'violet', v: clamp(left / all) }); if (ph === 'dream') n.mark('go', { kind: 'gust', x: f.x, y: 0.2, z: f.z, r: 5, yaw: Math.atan2(-F.rx * side, -F.rz * side), a: 0.8, hue: 'violet' }); else n.noMark('go');
      n.gauge('xing', tr('Waking up'), 'bar', wake, 1, { warn: wake > 0.55 || (ph === 'quiet' && press && t > grace) });
      if (left <= 0) { if (ph === 'quiet') { if (t > 0) wake = Math.max(0, wake - 0.04); turn(n, 'snore'); } else if (ph === 'dream') turn(n, 'snore'); else turn(n, n.left < 0.74 && n.rng.chance(0.4) ? 'dream' : 'quiet'); } return true;
    },
    event(n, ev) { if (ev.k === 'strike' && F && awake <= 0 && nap > 0.6) { stir(n, 0.3 / n.ease); if (awake <= 0) n.say(tr("Don't Strike! It frowned."), 1.6); } },
    spent(n) { if (!n.d.over) { n.d.over = 1; n.say(woke ? tr("It yawns. It can't be bothered.") : tr('All the way in. Never woke up.'), 5); n.noMark('*'); } return false; },
  };
};

/** Checkers：主鱼永远是弦上那一头，另一头是 echo「two」。cur 0 黑 1 白 */
const heibaizi = (): Rule => {
  const CH = [tr('Dark|~checkers side'), tr('Light|~checkers side')], HUE = ['ink', 'white'] as const; let cur = 0, turn = 0, swap = 0, sd: 1 | -1 = 1, over = 0, no = 0, bait = 0, lure = false, ex = 0, ez = 0, ey = -2, eyaw = 0, moves = 0; const LIM = 3.2;
  const pass = (n: Named) => { turn = 1 - cur; swap = 1e-6; over = 0; no++; sd = n.rng.chance(0.5) ? 1 : -1; bait = n.left < 0.62 && n.rng.chance(0.55) ? 0.35 : 0; lure = false; n.say(turn ? tr("Light fish's turn. Loosen up and lean over!") : tr("Dark fish's turn. Loosen up and lean over!"), 2.2); n.fx(turn ? 'bell.temple' : 'ink.ring', 0.6); };
  /** 弦递到另一头嘴边：两头对调位置，弦长跟着改，不然会凭空绷一下 */
  const trade = (n: Named) => { const f = n.fish, l = n.line, d0 = l.dist, x = f.x, y = f.y, z = f.z, w = f.yaw; f.x = ex; f.y = Math.min(ey, -0.6); f.z = ez; f.yaw = eyaw; ex = x; ey = Math.min(y, -0.8); ez = z; eyaw = w; const d1 = Math.hypot(f.x - n.boat.x, f.y - 1.5, f.z - n.boat.z); l.out = clamp(l.out + d1 - d0, 2.4, l.max); l.dist = d1; f.vx = f.vz = f.vy = 0; cur = turn; swap = 0; over = 0; n.hush(0.9); n.fx('water.ring', 1); };
  return {
    init(n) { ex = n.fish.x + 6; ez = n.fish.z; eyaw = n.fish.yaw; n.gauge('turn', tr('Turn'), 'turn', 0, 2, { chars: CH }); },
    step(n, dt, inp) {
      const f = n.fish, F = frame(n); if (swap > 0) {
        swap += dt; n.vul = 0.15; n.safe(); if (!n.S.run) n.hush(0.6); const lx = inp.lean[0] * sd, lim = LIM * n.ease; over = lx > 0.42 && inp.give ? over + dt : Math.max(0, over - dt); n.st.coach = { k: `w${no}.${Math.floor(swap / 1.5)}`, lean: [sd, 0], hand: 'give' };
        if (bait > 0 && swap > bait && n.idle) { bait = 0; lure = n.play(n.rng.pick(['cut', 'dash', 'leap'] as MoveId[])); if (lure) n.say(cur ? tr('The light fish faked a move. Ignore it!') : tr('The dark fish faked a move. Ignore it!'), 2); }
        if (over > 0.38) { if (n.S.run) n.stop(); lure = false; trade(n); n.d.ok = (n.d.ok ?? 0) + 1; n.chip(0.013); f.open = 1.2; n.jin(4); n.fx('judge.good', 0.8); }
        else if (swap > lim && !(n.S.run && lure)) { n.punish(1.05); n.say(turn ? tr('The light fish got tired of waiting. Bump!') : tr('The dark fish got tired of waiting. Bump!')); n.fx('boat.slam', 1); n.fx('splash.l', 1, { x: n.boat.x + F.rx * sd * 3, y: 0, z: n.boat.z + F.rz * sd * 3 }); trade(n); }
      } else n.vul = 0.7;
      // 另一头：平时跟在后头，轮到它就游到旁边、浮上来等
      const D = clamp(n.S.dh, 8, 22), on = swap > 0, to = spot(n, F, on ? D : D + 6, on ? sd * 7 : -sd * 5 + 2 * Math.sin(n.st.t * 0.7)), k = 1 - Math.exp(-(on ? 3.4 : 1.4) * dt), ox = ex, oz = ez; ex += (to.x - ex) * k; ez += (to.z - ez) * k; ey = damp(ey, on ? -0.7 : -2.6, 3, dt); const v = Math.hypot(ex - ox, ez - oz) / dt; if (v > 0.4) eyaw += Math.atan2(Math.sin(Math.atan2(-(ex - ox), -(ez - oz)) - eyaw), Math.cos(Math.atan2(-(ex - ox), -(ez - oz)) - eyaw)) * Math.min(1, 4 * dt);
      n.gauge('turn', tr('Turn'), 'turn', turn, 2, { chars: CH, warn: on && swap > LIM * n.ease * 0.6 });
    },
    // 位置在一切结算之后再写给画面，跟主鱼同一步
    after(n) {
      const f = n.fish, L = f.inst.len, on = swap > 0, o = 1 - cur; n.echo('two', { len: L * 0.98, x: ex, y: ey, z: ez, yaw: eyaw, a: on ? 1 : 0.75, tint: o ? 'white' : 'ink', anim: 'swim', speed: 3 }); if (cur) n.echo('self', { len: L * 1.03, x: f.x, y: f.y, z: f.z, yaw: f.yaw, roll: f.roll, a: 1, tint: 'white', anim: f.anim, speed: 3 }); else n.noEcho('self');
      const y = (h: number) => Math.max(0.4, h) + 2.4; n.mark('a', { kind: 'glyph', x: f.x, y: y(f.y), z: f.z, r: on ? 0.8 : 1.1, a: on ? 0.35 : 1, hue: HUE[cur]!, ch: CH[cur]! }); n.mark('b', { kind: 'glyph', x: ex, y: y(ey), z: ez, r: on ? 1.3 : 0.7, a: on ? 1 : 0.3, hue: HUE[o]!, ch: CH[o]! });
      if (on) n.mark('ring', { kind: 'ring', x: ex, y: 0.05, z: ez, r: 3.2, a: 1, hue: 'gold', v: clamp(1 - swap / (LIM * n.ease)) }); else n.mark('ring', { kind: 'ring', x: f.x, y: 0.05, z: f.z, r: 3.2, a: 0.35, hue: 'gold', v: 1 });
    },
    judged(n, e) {
      if (n.s.phase !== 'fight') return; if (swap > 0) { if (lure) { lure = false; swap = Math.min(swap, 1); if (e.grade !== 'miss') { n.punish(0.8); n.say(cur ? tr('The light fish went twice. Not allowed!') : tr('The dark fish went twice. Not allowed!')); } } return; }
      moves++; if (e.grade !== 'miss') { n.chip(e.grade === 'perfect' ? 0.022 : 0.015); n.heal(1); } pass(n);
    },
  };
};

export const R_AURORA: Record<string, () => Rule> = { nm_aurora_1: menban, nm_aurora_2: sibailingyi, nm_aurora_3: heibaizi };
