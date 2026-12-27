// Sunny Cay 三条的规矩。也是样板：三种常见写法各一例——
//   The Manager：隔一阵插一段自己的戏（搬鱼的位置、给时机、按结果赏罚），平时照常打；
//   Knock Knock：不碰走位，只改伤害怎么算；
//   Table for Eight：整场接管走位，把「赢」换成另一件事。
import { t as tr } from '../../i18n';
import { clamp, damp } from '../../core/math';
import type { Rule } from './kit';

const FIVE: [number, number][] = [[-1, 0], [-0.72, 0.7], [0, 1], [0.72, 0.7], [1, 0]];

/** The Manager：隔几秒整群换一次位，停住的一瞬，竿指着带线那条再顿 */
const zhanggui = (): Rule => {
  const FREE = 4, SET = 0.9; let HOLD = 1.35; let q = 3.2, e = -1, slots: number[] = [], swaps = 0, cx = 0, cz = 0, cy = -0.4, done = false, no = 0; const at: { x: number; z: number }[] = [];
  return {
    init(n) { HOLD *= n.ease; for (let i = 0; i < FREE + 7; i++) n.echo('s' + i, { sp: 'sardine', len: 0.16 + (i % 4) * 0.02, x: n.fish.x, y: -1.5, z: n.fish.z, yaw: 0, a: 1, speed: 2 }); n.gauge('ok', tr('Right ones'), 'pips', 0, 5); },
    step(n, dt) {
      const f = n.fish, [rx, rz] = n.right, hx = n.S.hx, hz = n.S.hz, E = n.st.echoes, move = (i: number, x: number, y: number, z: number, k: number) => { const p = E[i]!, ox = p.x, oz = p.z; p.x = damp(p.x, x, k, dt); p.y = damp(p.y, y, k, dt); p.z = damp(p.z, z, k, dt); if ((p.x - ox) ** 2 + (p.z - oz) ** 2 > 1e-6) p.yaw = Math.atan2(-(p.x - ox), -(p.z - oz)); };
      // 平时：伙计们绕着它、拖在后面
      for (let i = e < 0 ? 0 : FREE; i < E.length; i++) { const a = n.st.t * 1.3 + i * 2.4, r = 1.1 + (i % 5) * 0.42; move(i, f.x + Math.cos(a) * r, Math.min(-0.3, f.y + Math.sin(i * 1.7) * 0.5), f.z + Math.sin(a) * r, 3.2); }
      if (e < 0) { if (n.idle && (q -= dt) <= 0) { e = 0; done = false; no++; const L = clamp(Math.hypot(f.x - n.boat.x, f.z - n.boat.z), 8, 15); cx = n.boat.x + hx * L; cz = n.boat.z + hz * L; slots = n.rng.shuffle([0, 1, 2, 3, 4]); swaps = n.left < 0.5 ? 3 : 2; n.say(tr('They swap! Watch the line.')); } return; }
      // 换位的戏：散开 → 对调几回 → 停住
      n.hush(1.2); n.safe(); const was = e; e += dt; const T0 = 0.8, T1 = T0 + swaps * 0.62;
      for (let k = 0; k < swaps; k++) if (was < T0 + k * 0.62 && e >= T0 + k * 0.62) { const a = n.rng.int(1, FREE), b = slots[0]!; slots[0] = slots[a]!; slots[a] = b; if (n.rng.chance(0.6)) { const c = n.rng.int(1, FREE), d = n.rng.int(1, FREE), t = slots[c]!; slots[c] = slots[d]!; slots[d] = t; } n.fx('water.ring', 0.4, { x: cx, y: -0.2, z: cz }); }
      for (let i = 0; i <= FREE; i++) { const v = FIVE[slots[i]!]!; at[i] = { x: cx + rx * v[0] * 4 + hx * (v[1] * 3.4 - 0.8), z: cz + rz * v[0] * 4 + hz * (v[1] * 3.4 - 0.8) }; if (i) move(i - 1, at[i]!.x, cy, at[i]!.z, 7); }
      const p = at[0]!, k = 1 - Math.exp(-7 * dt); f.x += (p.x - f.x) * k; f.z += (p.z - f.z) * k; f.y = damp(f.y, cy, 5, dt); f.yaw = Math.atan2(-hx, -hz) + 1.4; n.S.b.pull = 0.42;
      const dir = FIVE[slots[0]!]!, open = e >= T1 + 0.18; if (open) n.st.coach = { k: 'p' + no, lean: dir, keep: [0.4, 0.62], at: n.s.t - (e - T1 - 0.18) + SET, win: 0.3 };
      for (let i = 0; i <= FREE; i++) n.mark('r' + i, { kind: 'ring', x: at[i]!.x, y: 0.02, z: at[i]!.z, r: 0.9, a: open ? 0.7 : 0.18, hue: 'white', v: open ? clamp(1 - (e - T1 - 0.18) / HOLD) : 1 });
      if (e >= T1 + 0.18 + HOLD || done) { if (!done) { n.punish(1.3); n.say(tr('It finished counting. Gone!')); n.fx('splash.m', 0.5, { x: f.x, y: 0, z: f.z }); } e = -1; q = n.rng.range(3.6, 5.2); n.noMark('r*'); }
      return true;
    },
    event(n, ev) {
      if (ev.k !== 'strike' || e < 0 || done) return; const T1 = 0.8 + swaps * 0.62 + 0.18; if (e < T1) return; const L = n.S.inp.lean, d = FIVE[slots[0]!]!, l = Math.hypot(L[0], L[1]); done = true; // 顿早了不算数，顿错了才算
      if (l > 0.35 && (L[0] * d[0] + L[1] * d[1]) / (l * Math.hypot(d[0], d[1])) > 0.86) { n.d.ok = (n.d.ok ?? 0) + 1; n.gauge('ok', tr('Right ones'), 'pips', Math.min(5, n.d.ok), 5); n.chip(0.115); n.posture(16); n.jin(10); n.heal(3); n.fx('gold.ring', 1); n.say([tr("That's the boss!"), tr('Got it again!'), tr('And again!'), tr("It's sweating."), tr("You'd know it anywhere.")][Math.min(4, n.d.ok - 1)]!); }
      else { n.punish(1.7); n.S.unhook(10); n.say(tr('Wrong one. He just works here.')); }
    },
    after(n) { n.vul = 0.55; },
  };
};

/** Knock Knock：没开完怎么拉都是白拉；完美开一道，化解开半道 */
const santuishuan = (): Rule => {
  let open = 0, free = 0, round = 0; const show = (n: import('./kit').Named) => { n.gauge('bolt', free > 0 ? tr('Open') : tr('Locks'), 'pips', free > 0 ? 0 : 3 - Math.floor(open), 3, { warn: free > 0 && free < 2.5 }); };
  return {
    init(n) { show(n); n.guard = 0.5; },
    step(n, dt) {
      if (free > 0) { free -= dt; n.vul = 2.3; n.guard = 1.3; if (free <= 0) { open = 0; round++; n.say(round > 1 ? tr('Locked again. A bit slower.') : tr('Click, click, click. Locked again.')); n.fx('iron.ring', 1); show(n); } else if (free < 2.5) show(n); }
      else { n.vul = 0.1; n.guard = 0.5; }
      const f = n.fish, left = free > 0 ? 0 : 3 - Math.floor(open); for (let i = 0; i < 3; i++) { const on = i < left; if (on) n.mark('b' + i, { kind: 'post', x: f.x, y: f.y + 0.35 + i * 0.16, z: f.z, r: 0.3, yaw: f.yaw, a: 0.95, hue: open % 1 && i === left - 1 ? 'red' : 'gold' }); else n.noMark('b' + i); }
    },
    judged(n, e) {
      if (e.grade === 'miss') { if (free <= 0 && open % 1 && n.ease < 1.3) { open = Math.floor(open); n.say(tr('Half open. It snapped back.')); show(n); } return; } if (free > 0) return;
      const was = Math.floor(open); open = Math.min(3, open + (e.grade === 'perfect' ? 1 : 0.5)); if (Math.floor(open) > was) { n.fx('iron.ring', 1); n.slow(0.45, 0.35); n.chip(0.03); n.say(['', tr('One lock!'), tr('Two locks!'), tr("It's open! Go!")][Math.floor(open)]!); } else n.say(tr('Half a lock.'));
      if (open >= 3) { free = (9.5 - round) * n.ease; n.posture(22); n.jin(15); n.fx('gold.ring', 1.4); } show(n);
    },
  };
};

/** Table for Eight：陪它走一圈。弦在不紧不松之间、拐弯时竿往里带，路才算走了 */
const baxianzhuo = (): Rule => {
  const LO = 0.36, HI = 0.72; let side = 1, turn = 0, wait = 5, walked = 0, off = 0, calm = 0, no = 0, sulk = 0, rest = 9;
  return {
    init(n) { n.gauge('walk', tr('The walk'), 'bar', 0, 1); n.d.side = 0; },
    step(n, dt, inp) {
      const f = n.fish, b = n.S.b, T = n.S.T; n.vul = 0.3; if (n.S.run || n.s.phase !== 'fight') { n.noMark('w*'); return false; }
      const turning = turn > 0; if (turning) turn -= dt; else if ((wait -= dt) <= 0) { side = n.rng.chance(0.5) ? 1 : -1; turn = 4.2; wait = n.rng.range(4.5, 7.5); no++; n.say(side > 0 ? tr('Turning right.') : tr('Turning left.'), 2.6); }
      const v = 1.5; b.pull = sulk > 0 ? 0.86 : 0.5 + 0.05 * Math.sin(n.st.t * 0.9); b.lat = turning ? side * v * 1.25 : 0.35 * Math.sin(n.st.t * 0.5); b.vert = clamp((-2.6 - (sulk > 0 ? 5 : 0) - f.y) * 0.5, -1.2, 1.2); b.turn = 0.9; b.agil = 1.2; b.anim = 'swim';
      // 前头三盏星点指路
      const [rx, rz] = n.right; for (let i = 0; i < 3; i++) { const a = 5 + i * 4.5, w = turning ? side * (i + 1) * (i + 1) * 1.5 : 0; n.mark('w' + i, { kind: 'lamp', x: f.x + n.S.hx * a + rx * w, y: 0.05, z: f.z + n.S.hz * a + rz * w, r: 0.5, a: sulk > 0 ? 0.1 : 0.85 - i * 0.2, hue: 'blue' }); }
      const slack = (n.ease - 1) * 0.16, steady = T >= LO - slack && T <= HI + slack, lead = !turning || inp.lean[0] * side > 0.4, good = steady && lead && sulk <= 0; n.st.coach = { k: turning ? 't' + no : 's' + no, lean: turning ? [side, 0] : [0, 0], keep: [0.46, 0.62] };
      if (T > 0.88) off += dt; else off = Math.max(0, off - dt * 1.5); if (off > 1.1 * n.ease && sulk <= 0) { off = 0; sulk = 3.2; calm = 0; n.punish(0.8); n.say(tr("Don't pull. It's walking off!")); }
      if (sulk > 0) { sulk -= dt; if (sulk <= 0) n.say(tr('It slows down for you.')); }
      calm = good ? calm + dt : Math.max(0, calm - dt * 2); if (good) { const k = (dt / 235) * (1 + Math.min(1, calm / 6) * 0.6) * (turning ? 1.4 : 1); walked += k; n.chip(k, 'walk'); if (calm > 3) n.heal(0.4 * dt); }
      n.gauge('walk', tr('The walk'), 'bar', clamp(1 - n.left), 1, { warn: off > 0.4 || (turning && !lead) }); if ((rest -= dt) <= 0 && !turning) { rest = n.rng.range(7, 10.5) * n.ease; n.play(n.rng.chance(0.65) ? 'dive' : 'sweep', { depth: 14, speed: 0.8 }); } return true; // 它不怎么跟你较劲，隔十来秒才想起来沉一下。再稀就没有输的可能了
    },
    spent(n) { if (!n.d.bow) { n.d.bow = 1; n.say(tr("That's the whole walk. Up it comes.")); n.fx('gold.ring', 2.2); } return false; },
  };
};

export const R_SUNNY: Record<string, () => Rule> = { nm_sunny_1: zhanggui, nm_sunny_2: santuishuan, nm_sunny_3: baxianzhuo };
