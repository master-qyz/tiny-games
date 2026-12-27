// The Stacks 三条的规矩。
//   So Close：每一回连跳三下，一回比一回久。离水就躬，躬到它落水才顿；
//   Neighborhood Watch：它守的那块地方会换。竿引着它过去，到了就松手，别碰；
//   Front of the Line：四十八米的身子就是谱。弯子从头那边一节节传过来，传到亮的那节，竿往那边接。
import { t as tr } from '../../i18n';
import { clamp, damp, lerp } from '../../core/math';
import { HAND, type Named, type Rule } from './kit';

/** So Close：三跳连着来。离了水就躬着，落水那一下才顿。难在一跳比一跳久 */
const zhuangyuan = (): Rule => {
  const RUN = [0.8, 0.95, 1.1], AIR = [1.05, 1.65, 2.3], HI = [1.2, 2.1, 3.1], AT = [0, 3.4, -3.4, 0.6], CH = ['1', '2', '3'], IN = 1.3;
  let q = 3, i = -1, t = 0, air = false, low = 0, hit = -1, rash = false, no = 0, side = 1, parade = 0, WIN = 0.25, y0 = -1, again = false; const o = { x: 0, z: 0, rx: 1, rz: 0 };
  const spot = (k: number) => ({ x: o.x + o.rx * (k * side), z: o.z + o.rz * (k * side) });
  const close = (n: Named) => { i = -1; q = n.rng.range(5, 6.5); n.noMark('g*'); n.noMark('land'); n.noGauge('hand'); };
  const show = (n: Named, k: number) => n.gauge('top', tr('Jumps'), 'pips', k, 3);
  return {
    init(n) { WIN *= n.ease; show(n, 0); },
    step(n, dt, inp) {
      const f = n.fish, b = n.S.b; n.vul = parade > 0 ? 2.4 : 0.42; if (parade > 0 && (parade -= dt) <= 0) { n.say(tr('And now, the rerun.')); show(n, 0); }
      if (n.s.phase !== 'fight') { if (i >= 0) close(n); return; }
      if (i < 0) { if (!n.idle || parade > 0 || (q -= dt) > 0) return; i = 0; t = -IN; air = again = false; no++; side = n.rng.chance(0.5) ? 1 : -1; [o.rx, o.rz] = n.right; const L = clamp(Math.hypot(f.x - n.boat.x, f.z - n.boat.z), 9, 14); o.x = n.boat.x + n.S.hx * L; o.z = n.boat.z + n.S.hz * L; y0 = f.y; show(n, 0); n.say(no > 1 ? tr('Once more, from the top!') : tr('Three jumps. Each one bigger!')); }
      n.hush(1.2); n.safe(); t += dt; const T = air ? AIR[i]! : RUN[i]!, a = spot(AT[i]!), c = spot(AT[i + 1]!);
      for (let k = i; k < 3; k++) { const m = spot((AT[k]! + AT[k + 1]!) / 2); n.mark('g' + k, { kind: 'glyph', ch: CH[k]!, x: m.x, y: HI[k]! + 0.5, z: m.z, r: 0.9, a: k === i ? 1 : 0.4, hue: 'white' }); }
      if (!air) n.st.coach = { k: `r${no}${i}`, lean: [0, 0], keep: [0.4, 0.62] };
      if (t < 0) { const k = 1 - Math.exp(-4 * dt); f.x += (a.x - f.x) * k; f.z += (a.z - f.z) * k; f.y = damp(f.y, -0.5, 4, dt); y0 = f.y; b.pull = 0.45; b.anim = 'swim'; n.gauge('hand', tr('Hands'), 'seq', -1, 2, { chars: [tr('Lean down'), HAND.strike] }); return true; }
      if (!air) { // 助跑：沉下去再冲上来
        f.x = a.x; f.z = a.z; const u = clamp(t / T); f.y = Math.min(-0.15, y0 * (1 - u) - (1.1 + i * 0.7) * Math.sin(Math.PI * u)); b.pull = 0.52; b.anim = 'dash'; n.gauge('hand', tr('Hands'), 'seq', -1, 2);
        if (t >= T) { t -= T; air = true; low = 0; hit = -1; rash = false; n.S.emit({ k: 'jump', size: 1.1 + i * 0.5 }); n.fx('water.burst', 0.7 + i * 0.3, { x: f.x, y: 0, z: f.z }); }
      } else {
        const u = clamp(t / T), down = inp.lean[1] <= -0.45 && !inp.reel, near = Math.abs(t - T) < WIN; f.x = lerp(a.x, c.x, u); f.z = lerp(a.z, c.z, u); f.y = t < T ? 4 * HI[i]! * u * (1 - u) : -0.3; if (down) low += dt; b.pull = down || t > T - 0.2 ? 0.3 : 0.92; b.anim = 'leap'; f.yaw = Math.atan2(-(c.x - a.x), -(c.z - a.z)); f.roll = Math.sin(t * 4) * 0.6;
        n.mark('land', { kind: 'ring', x: c.x, y: 0.03, z: c.z, r: 0.9 + 2.6 * (1 - u), a: 0.9, hue: near ? 'gold' : 'white', v: u }); n.gauge('hand', tr('Hands'), 'seq', near ? 1 : 0, 2); n.st.coach = { k: `a${no}${i}`, lean: [0, -1], hand: 'free', at: n.s.t + T - t, win: WIN };
        if (t > T && t - dt <= T) n.S.emit({ k: 'splash', size: 1.2 + i * 0.5, x: f.x, z: f.z });
        if (t >= T && (hit >= 0 || t > T + WIN)) {
          const bowed = low > (T * 0.5) / n.ease;
          if (bowed && hit >= 0) { const pf = hit < WIN * 0.35; n.chip([0.04, 0.055, 0.085][i]! * (pf ? 1.2 : 1)); n.posture(10 + i * 6); n.jin(8); n.heal(2); n.fx('gold.ring', 0.8 + i * 0.4, { x: c.x, y: 0, z: c.z }); n.noMark('g' + i); n.noMark('land'); show(n, i + 1); n.say([tr('Over the first!'), tr('Over the second!'), tr('ALL THREE!')][i]!); t = 0; air = false; y0 = -0.3; if (++i > 2) { close(n); parade = 5.5; n.posture(24); n.slow(0.45, 0.4); } }
          else { n.punish((0.8 + i * 0.12) / n.ease); n.S.unhook(8); n.fx('splash.l', 0.8, { x: f.x, y: 0, z: f.z }); n.say(!bowed ? tr('Lean down while it flies!') : rash ? tr('Too soon! Wait for the splash.') : tr('Strike on the splash!')); if (n.ease >= 1.3 && !again) { again = true; t = -0.9; air = false; y0 = -0.3; n.noMark('land'); } else close(n); } // 慢弦准补跳一回
        }
      }
      return true;
    },
    event(n, e) { if (e.k !== 'strike' || i < 0 || !air || hit >= 0 || rash) return; const d = Math.abs(t - n.S.inp.strikeAge - AIR[i]!); if (d <= WIN) hit = d; else if (t > 0.15) rash = true; },
  };
};

/** Neighborhood Watch：两块地方，守一块疑一块。引它到亮的圈里，到了就松手 */
const guatian = (): Rule => {
  const LONG = 4.4; let R = 2.2, px = 0, pz = 0, ox = 0, oz = 0, w = 0, no = 0, stay = 3.6, out = 0, home = false, set = false, sulk = 0, lost = 0, away = false;
  /** 换一块地方：换到另一边，远近也换 */
  const pick = (n: Named) => { const f = n.fish, [rx, rz] = n.right, dx = f.x - n.boat.x, dz = f.z - n.boat.z, D = Math.hypot(dx, dz), s = no % 2 ? 1 : -1, far = D < 11 ? n.rng.range(3, 5) : -n.rng.range(3, 5), L = clamp(D + far, 7.5, 17), v = s * n.rng.range(3.4, 5.4); ox = px; oz = pz; px = n.boat.x + n.S.hx * L + rx * v; pz = n.boat.z + n.S.hz * L + rz * v; };
  return {
    init(n) { R *= n.ease; n.gauge('out', tr('Away'), 'bar', 0, 1); },
    step(n, dt, inp) {
      const f = n.fish, b = n.S.b; if (!set) { set = true; px = f.x; pz = f.z; ox = px + n.right[0] * 5; oz = pz + n.right[1] * 5; n.say(tr("This is its rock. Don't touch it.")); }
      if (n.s.phase !== 'fight' || n.S.run) away = true; else if (away) { // 它冲过来、或翻白时被你拉到船边：圈跟着挪近些。不挪的话十米外够不着，逾时又冲一回，越欠越多
        away = false; out = Math.min(out, 1); const q = Math.hypot(px - f.x, pz - f.z); if (q > 5.2) { const u = 5.2 / q; px = f.x + (px - f.x) * u; pz = f.z + (pz - f.z) * u; const D = Math.hypot(px - n.boat.x, pz - n.boat.z), k = Math.max(1, 6.8 / Math.max(D, 0.5)); px = n.boat.x + (px - n.boat.x) * k; pz = n.boat.z + (pz - n.boat.z) * k; } }
      const [rx, rz] = n.right, dx = px - f.x, dz = pz - f.z, d = Math.hypot(dx, dz), side = dx * rx + dz * rz, deep = dx * n.S.hx + dz * n.S.hz, was = home; home = d < R + (home ? 0.5 : 0) && f.y < 0.1;
      n.mark('here', { kind: 'ring', x: px, y: 0.03, z: pz, r: R, a: 0.95, hue: home ? 'green' : 'red', v: home ? clamp(stay / 4) : 1 }); n.mark('ch', { kind: 'glyph', ch: w ? 'B' : 'A', x: px, y: 1.5, z: pz, r: 0.7, a: 1, hue: home ? 'green' : 'red' }); n.mark('there', { kind: 'ring', x: ox, y: 0.02, z: oz, r: R, a: home && stay < 1.2 ? 0.55 : 0.16, hue: 'white' });
      if (home) n.noMark('way'); else n.mark('way', { kind: 'line', x: f.x, y: 0.05, z: f.z, r: 0.12, a: 0.8, hue: 'red', to: { x: px, y: 0.05, z: pz } });
      n.vul = home ? 1.35 : 0.2; n.gauge('out', tr('Away'), 'bar', clamp(out / (LONG * n.ease)), 1, { warn: out > LONG * 0.6 * n.ease }); if (n.s.phase !== 'fight') return; if (n.S.run) return; n.plant();
      if (home) {
        if (!was && no) { n.chip(0.032); n.posture(8); n.jin(8); n.heal(2); n.fx('wood.ring', 0.8, { x: px, y: 0, z: pz }); n.say([tr('Home. Hands off!'), tr("It's calm. Hands off!"), tr('Good. Hands still.')][no % 3]!, 2.4); } out = Math.max(0, out - dt * 3);
        b.pull = 0.52 + 0.04 * Math.sin(n.st.t * 1.6); b.lat = clamp(side * 0.7, -0.7, 0.7) + inp.lean[0] * 1.8; b.vert = (-0.9 - f.y) * 0.8; b.agil = 3; n.st.coach = { k: 'h' + no, lean: [0, 0], hand: 'free' };
        if ((stay -= dt) <= 0) { const a = px, c = pz; w = 1 - w; no++; pick(n); ox = a; oz = c; stay = n.rng.range(3, 4.4); home = false; out = lost = 0; sulk = 0.5; n.fx('splash.s', 0.6); n.say(w ? tr('Thief at the other rock! Lead it over.') : tr('Now the first rock! Lead it back.'), 2.8); }
        return true;
      }
      // 不在家：它乱窜，竿往哪边它才往哪边
      out += dt * clamp(n.S.slow, 0.35, 1); /* 被冻住、缠住的时候它想回也回不快，不算你的 */ lost += dt; sulk = Math.max(0, sulk - dt); const need = Math.abs(side) > 0.9, ok = !need || inp.lean[0] * side > 0.35 * Math.abs(side); b.lat = inp.lean[0] * 3.4 + (ok ? 0 : -Math.sign(side) * 0.7) + 0.9 * Math.sin(n.st.t * 3.1); b.pull = sulk > 0 ? 0.8 : ok ? 0.5 : 0.74; b.vert = (-0.6 - f.y) * 1.2; b.agil = 5; b.anim = ok ? 'swim' : 'dash';
      n.st.coach = { k: `g${no}_${Math.floor(lost / 2.4)}`, lean: [need ? Math.sign(side) : 0, 0], hand: deep < -0.9 ? 'reel' : deep > 0.9 ? 'give' : 'free' };
      if (out > LONG * n.ease) { out = 1; n.punish(0.9); n.say(tr('Too long away. It panics!')); n.play('charge', { speed: 1.15 }); } return true;
    },
  };
};

/** Front of the Line：弯子顺着身子传过来，竿往那边接住，这一节就扣上了 */
const paitou = (): Rule => {
  const N = 9, GAP = 5.2; let cur = 0, q = 5, e = -1, no = 0, id = 0, straight = 0, plan = 0, next = 0; let wave: { id: number; side: 1 | -1; t: number; T: number; ok: boolean }[] = [];
  const T0 = () => lerp(2.3, 1.25, cur / (N - 1)), show = (n: Named) => n.gauge('raft', tr('In line'), 'pips', cur, N);
  return {
    init(n) { show(n); },
    step(n, dt, inp) {
      const f = n.fish, b = n.S.b, dx = -Math.sin(f.yaw), dz = -Math.cos(f.yaw), [rx, rz] = n.right; n.vul = straight > 0 ? 2.3 : 0.42;
      const bend = (k: number) => { let v = 0; for (const w of wave) { const u = lerp(N - 0.4, cur, w.t / w.T); v += w.side * 2.6 * Math.exp(-((k - u) ** 2) / 0.7); } return v; };
      for (let k = 0; k < N; k++) { const s = (k - (N - 1) / 2) * GAP, v = k >= cur ? bend(k) : 0, tied = k < cur; n.mark('j' + k, { kind: 'post', x: f.x + dx * s + rx * v, y: 0.25, z: f.z + dz * s + rz * v, r: k === cur && e >= 0 ? 0.62 : 0.4, a: tied ? 0.95 : k === cur ? 1 : 0.5, hue: tied ? 'gold' : k === cur ? 'green' : 'white' }); }
      const drop = () => { e = -1; wave = []; n.noMark('w*'); q = n.rng.range(5, 6.6); };
      if (n.s.phase !== 'fight') { if (e >= 0) drop(); return; } if (straight > 0 && (straight -= dt) <= 0) { cur = 5; show(n); q = 3; n.say(tr('It let go. A few came loose.')); }
      if (e < 0) { if (!n.idle || straight > 0 || (q -= dt) > 0) return; e = 0; no++; plan = cur > 4 ? 4 : 3; next = 1.7; const D = Math.hypot(f.x - n.boat.x, f.z - n.boat.z); if (D < 30) n.sim.ctx.pull(-(30 - D)); n.say(no > 1 ? tr('It shakes its head again!') : tr('Here comes a wave. Lean where it lands!')); n.fx('wood.trail', 1.4, { x: f.x + dx * 22, y: 0, z: f.z + dz * 22 }); }
      e += dt; n.hush(1.4); n.safe(); b.pull = 0.5; b.lat = 0; b.vert = (-1.6 - f.y) * 0.5; b.fo = 1; b.fl = 0; b.turn = 4; b.anim = 'swim';
      if (plan > 0 && e >= next) { plan--; next = e + Math.max(1.15, T0() * 0.62); const side: 1 | -1 = n.rng.chance(0.5) ? 1 : -1; wave.push({ id: ++id, side, t: 0, T: T0() * (1 + (n.ease - 1) * 0.5), ok: false }); n.fx('splash.m', 0.7, { x: f.x + dx * 22, y: 0, z: f.z + dz * 22 }); }
      n.st.coach = { k: 'b' + no, lean: [0, 0], keep: [0.44, 0.62] };
      for (const w of wave) { w.t += dt; const u = lerp(N - 0.4, cur, Math.min(1, w.t / w.T)), s = (u - (N - 1) / 2) * GAP; n.mark('w' + w.id, { kind: 'lamp', x: f.x + dx * s + rx * w.side * 3.2, y: 0.5, z: f.z + dz * s + rz * w.side * 3.2, r: 0.8, a: 1, hue: 'blue' }); }
      const w = wave[0]; if (w) {
        const left = w.T - w.t, LATE = 0.3 * n.ease; if (left < 0.7) n.st.coach = { k: 'w' + w.id, lean: [w.side, 0], keep: [0.44, 0.62] };
        if (left <= 0.06 && inp.lean[0] * w.side > 0.42) w.ok = true;
        if (w.ok || left < -LATE) {
          wave.shift(); n.noMark('w' + w.id); const s = (cur - (N - 1) / 2) * GAP, at = { x: f.x + dx * s, y: 0, z: f.z + dz * s };
          if (w.ok) { cur++; n.chip(0.045); n.posture(7); n.jin(5); n.heal(1.5); n.fx('wood.ring', 1, at); n.fx('note.' + (cur % 5)); if (cur >= N) { drop(); straight = 11; n.posture(30); n.slow(0.45, 0.5); n.fx('gold.ring', 2); n.say(tr('All in line! Straight as a ruler!')); } else n.say([tr('Click. One more.'), tr('And another.')][cur % 2]!, 1.4); }
          else { if (cur && n.ease < 1.3) cur--; n.punish(0.6); n.fx('wood.shatter', 1, at); n.say(w.side > 0 ? tr('It slipped by on the right.') : tr('It slipped by on the left.')); } show(n);
        }
      }
      if (e >= 0 && !plan && !wave.length) drop(); return true;
    },
  };
};

export const R_STACKS: Record<string, () => Rule> = { nm_stacks_1: zhuangyuan, nm_stacks_2: guatian, nm_stacks_3: paitou };
