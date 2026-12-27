// Voltage Bay 三条的规矩。
//   Left Sock：带着线上天。绷着弦把电攒上去，雷落下来之前松手，让它自己挨；
//   After You：两边对峙，谁先动谁吃亏。它忍不住刺过来，到船边那一下顿；
//   One More Time：不拉它，送它。压竿放线助它跑，起跳那一下往上扬。
import { t as tr } from '../../i18n';
import { clamp, damp } from '../../core/math';
import type { FightInput } from '../fight/api';
import type { Named, Rule } from './kit';

// ── 自己搬鱼的时候用的三样小件（另外两片海也用） ──
/** 冻住此刻的前后左右：一段戏里都按它来，镜头跟着鱼转也不会错位 */
export interface Frame { hx: number; hz: number; rx: number; rz: number }
export const frame = (n: Named): Frame => { const { hx, hz } = n.S; return { hx, hz, rx: -hz, rz: hx }; };
/** 船前 f 米、屏幕偏右 r 米 */
export const spot = (n: Named, F: Frame, f: number, r = 0) => ({ x: n.boat.x + F.hx * f + F.rx * r, z: n.boat.z + F.hz * f + F.rz * r });
/** 搬鱼时张力由手说了算：不动、收、放各是多少。谁的装备来都一样，规矩才看得准 */
export const hand = (n: Named, inp: FightInput, idle: number, reel: number, give: number) => { const S = n.S, a = inp.amt ?? 1, lr = inp.give ? -0.22 : inp.reel ? 0.26 * Math.min(1.6, S.st.reel) * a : 0, want = inp.give ? give : inp.reel ? idle + (reel - idle) * a : idle; S.b.pull = (want - lr) / S.force; };
/** 朝外的 yaw；朝船加半圈 */
export const outward = (F: Frame) => Math.atan2(-F.hx, -F.hz);
const glide = (n: Named, to: { x: number; z: number }, y: number, k: number, dt: number) => { const f = n.fish, q = 1 - Math.exp(-k * dt); f.x += (to.x - f.x) * q; f.z += (to.z - f.z) * q; f.y = damp(f.y, y, k, dt); };

/** Left Sock */
const shouyigan = (): Rule => {
  const H = 6.5, LOOSE = 0.44; let up = false, q = 3.4, e = 0, F: Frame, at: number[] = [], from = 0, i = 0, c = 0, no = 0, trips = 0, flash = 0, struck = 0, down = -1;
  const show = (n: Named, warn = false) => n.gauge('dian', tr('Charge'), 'bar', c, 1, { warn });
  return {
    init(n) { show(n); },
    step(n, dt, inp) {
      const f = n.fish, T = n.line.tension; if (flash > 0 && (flash -= dt) <= 0) n.noMark('bolt');
      if (!up) { n.vul = 0.75; c = Math.max(0, c - dt); show(n); if (!n.idle || (q -= dt) > 0) return; up = true; e = 0; i = 0; c = 0; struck = 0; down = -1; F = frame(n); trips++; at = []; let t = 1.2; for (let k = 0; k < (trips < 2 ? 1 : n.left > 0.5 ? 2 : 3); k++) at.push((t += n.rng.range(2.3, 3.2))); from = 1.2; n.say(tr('It took your line up there!')); n.fx('wind.burst', 1); n.fx('splash.m'); }
      e += dt; n.safe(); n.hush(1.2); n.vul = 0.5; const warn = 0.78 * n.ease, tb = at[i] ?? 0, left = tb - e;
      hand(n, inp, 0.36, 0.68, 0.17);
      if (down < 0) { const p = spot(n, F, 12.5, 3.4 * Math.sin(e * 0.9)); glide(n, p, H + 0.7 * Math.sin(e * 1.7) - (T - 0.36) * 4, 3, dt); f.yaw = outward(F) + 0.5 * Math.cos(e * 0.9); n.S.b.roll = 0.35 * Math.cos(e * 0.9); n.S.b.anim = 'swim'; }
      else { down += dt; glide(n, spot(n, F, 11, 0), -1.4, 4.5, dt); n.S.b.anim = 'leap'; n.S.b.pull = 0.36 / n.S.force; if (down > 1) { up = false; q = n.rng.range(4.6, 6.4); n.noMark('c'); n.noMark('r'); n.fx('splash.l'); if (struck) { f.open = 1.2 + 0.6 * struck; n.say(tr("It's seeing stars. Reel!")); } } return true; }
      if (e < 1.2) return true;
      // 绷着就往上攒，松着就漏掉
      c = clamp(c + (T > 0.5 ? dt / 1.35 : T < LOOSE ? -dt * 0.42 : 0)); const lit = left < warn; show(n, lit && T > LOOSE);
      n.mark('c', { kind: 'disc', x: f.x, y: H + 9, z: f.z, r: 3.2, a: lit ? 0.95 : 0.35 + 0.3 * c, hue: lit ? 'white' : 'violet' });
      n.mark('r', { kind: 'ring', x: f.x, y: f.y, z: f.z, r: 1.9 + 1.4 * clamp(left / 2), a: lit ? 1 : 0.5, hue: lit ? 'white' : 'blue', v: clamp(left / (tb - from)) });
      if (lit && !(n.d.lit === no * 10 + i)) { n.d.lit = no * 10 + i; n.fx('thunder.far', 0.7); n.say(tr('Cloud lit up. Give!'), 1.1); }
      n.st.coach = lit ? { k: `b${no}.${i}`, hand: 'give' } : { k: `c${no}.${i}`, keep: [0.58, 0.74] };
      if (left > 0) return true;
      // 落雷
      n.mark('bolt', { kind: 'bolt', x: f.x, y: H + 9, z: f.z, r: 9, a: 1, hue: 'white', to: { x: f.x, y: f.y, z: f.z } }); flash = 0.35; n.fx('thunder.near', 1);
      if (T > LOOSE + 0.05 * (n.ease - 1) * 2) { n.punish(1.25 + 0.6 * c); n.S.unhook(5); n.fx('thunder.burst', 1, { x: n.boat.x, y: 1.5, z: n.boat.z }); n.say(tr('Down the line, into you. Ow!')); }
      else if (c > 0.22) { struck++; n.d.hit = (n.d.hit ?? 0) + 1; n.chip(0.018 + 0.052 * c); n.posture(6 + 10 * c); n.jin(6); n.fx('thunder.burst', 0.8 + c); n.say(c > 0.7 ? tr('Direct hit!') : tr('Zap!'), 1.6); }
      else { n.fx('thunder.ring', 0.4); n.say(tr('No charge. Keep the line tight first.'), 2.2); }
      c = 0; from = tb; i++; no++; if (i >= at.length) down = 0; return true;
    },
  };
};

/** After You */
const xiandongshou = (): Rule => {
  const FLY = 0.72; let mode = 0, q = 3.6, e = 0, F: Frame, L = 13, wait = 3, calm = 0.9, mv = 0, no = 0, feints: number[] = [], jerk = 0, res = 0, won = 0, early = false; const names = [tr('It hits thin air!'), tr('Thin air again!'), tr('Long nose, short temper.'), tr("It's starting to doubt itself.")];
  const over = (n: Named, ok: boolean) => { res = ok ? 1 : -1; mode = 4; e = 0; n.noGauge('ren'); n.noMark('*'); };
  return {
    init(n) { n.d.won = 0; },
    step(n, dt, inp) {
      const f = n.fish; n.vul = 0.62; if (mode === 0) { if (!n.idle || (q -= dt) > 0) return; mode = 1; e = 0; mv = 0; res = 0; jerk = 0; early = false; no++; F = frame(n); L = clamp(n.S.dh, 11.5, 14.5); calm = 0.95 * n.ease; wait = n.rng.range(1.8, 3.6); feints = []; const k = n.left > 0.72 ? 0 : n.left > 0.4 ? 1 : 2; for (let i = 0; i < k; i++) feints.push(wait * (0.25 + 0.38 * i) + n.rng.range(0, 0.35)); n.say(tr('It stops. It stares.')); n.fx('skill.iron', 0.6); }
      e += dt; n.safe(); n.hush(1.4); const face = outward(F) + Math.PI; n.S.b.anim = 'swim';
      const line = (a: number, hue: 'red' | 'gold') => { const h = f.inst.len / 2; n.mark('sword', { kind: 'line', x: f.x - F.hx * h, y: 0.1, z: f.z - F.hz * h, r: 0.1, a, hue, to: { x: n.boat.x + F.hx * 2, y: 0.4, z: n.boat.z + F.hz * 2 } }); };
      if (mode <= 2) { // 对峙。头一口气让你把手松开
        hand(n, inp, 0.34, 0.62, 0.2); jerk = Math.max(0, jerk - dt); glide(n, spot(n, F, L - 1.9 * Math.sin(Math.PI * clamp(jerk / 0.34)), 0), -0.7, 5, dt); f.yaw = face; const t = e - calm, press = inp.reel || inp.give;
        if (mode === 1 && t >= 0) { mode = 2; n.fx('ui.tick', 0.7); }
        if (mode === 2) { if (press) mv += dt; for (let i = feints.length - 1; i >= 0; i--) if (t >= feints[i]!) { feints.splice(i, 1); jerk = 0.34; n.fx('splash.s', 0.6); n.say(tr('Just a twitch!'), 1.2); } }
        n.gauge('ren', tr('Its patience'), 'bar', clamp(1 - Math.max(0, t) / wait), 1, { warn: press }); line(0.45, 'red'); n.st.coach = { k: 'h' + no, hand: 'free' };
        if (mv > 0.16 * n.ease || early) { n.say(tr('You moved first!')); n.punish(1.2); n.S.unhook(6); n.fx('iron.burst', 1.2); n.fx('boat.slam', 0.7); over(n, false); return true; }
        if (t >= wait) { mode = 3; e = 0; n.say(tr('It moved! Strike!'), 1.1); n.fx('gold.burst', 0.8); n.fx('whoosh', 0.8); } return true;
      }
      if (mode === 3) { // 刺过来：到船边那一下
        hand(n, inp, 0.4, 0.6, 0.22); const p = clamp(e / FLY), W = 0.3 * n.ease; glide(n, spot(n, F, L + (5 - L) * p * p, 0), -0.5, 30, dt); f.yaw = face; n.S.b.anim = 'charge'; line(1, 'gold'); const b = spot(n, F, 2.6, 0); n.mark('hit', { kind: 'ring', x: b.x, y: 0.1, z: b.z, r: 1.1 + 2.6 * (1 - p), a: 1, hue: 'gold', v: 1 }); n.st.coach = { k: 'l' + no, hand: 'free', at: n.s.t - e + FLY, win: 0.28 };
        if (e > FLY + W) { n.say(tr('Strike when it gets here!')); n.punish(0.92); n.fx('iron.burst', 1); over(n, false); } return true;
      }
      // 分出胜负，退开
      hand(n, inp, 0.36, 0.64, 0.2); const s = no % 2 ? 1 : -1; glide(n, spot(n, F, res > 0 ? 6 + 5 * clamp(e) : 13, res > 0 ? s * (3 + 3 * e) : 0), -1, 5, dt); n.S.b.anim = res > 0 ? 'turn' : 'swim'; if (e > 0.75) { mode = 0; q = n.rng.range(4.2, 6); } return true;
    },
    event(n, ev) {
      if (ev.k !== 'strike') return; if (mode === 2) { early = true; return; } if (mode !== 3) return; const d = Math.abs(e - FLY), W = 0.3 * n.ease;
      if (d > W) { n.say(e < FLY ? tr('Too soon!') : tr('Too late!')); n.punish(0.92); n.fx('iron.burst', 1); over(n, false); return; }
      const pf = d < 0.1 * n.ease; won++; n.d.won = won; n.chip(pf ? 0.105 : 0.085); n.posture(pf ? 26 : 18); n.jin(10); n.heal(3); n.fish.open = pf ? 2 : 1.3; n.slow(0.4, 0.3); n.fx('gold.ring', 1.2); n.fx('judge.' + (pf ? 'perfect' : 'good')); n.say(names[Math.min(3, won - 1)]!); over(n, true);
    },
  };
};

/** One More Time */
const haichayitiao = (): Rule => {
  const GATE = 13, LEAD = 0.55, AIR = 1.9; let mode = 0, q = 4.2, e = 0, F: Frame, run = 3, m = 0, lift = 0, no = 0, ok = 0, paid = false, tall = 6, side = 1, A = { x: 0, z: 0 }, G = A, B = A, P0 = A, y0 = -2;
  const show = (n: Named, warn = false) => n.gauge('shi', tr('Speed'), 'bar', m, 1, { warn }), far = (n: Named) => (n.left > 0.7 ? tr('A whole boat short.') : n.left > 0.45 ? tr('An arm short.') : n.left > 0.2 ? tr('A hand short.') : tr('One scale short!'));
  const mix = (a: { x: number; z: number }, b: { x: number; z: number }, k: number) => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
  return {
    init(n) { show(n); },
    step(n, dt, inp) {
      const f = n.fish; n.vul = 0.3; if (mode === 0) { m = Math.max(0, m - dt); show(n); if (!n.idle || (q -= dt) > 0) return; mode = 1; e = 0; m = 0; lift = 0; paid = false; no++; side = -side; F = frame(n); run = n.rng.range(2.5, 3.6); A = spot(n, F, 20, -22 * side); G = spot(n, F, 38, 6 * side); B = mix(A, G, 1.75); P0 = { x: f.x, z: f.z }; y0 = f.y; n.say(tr('It backs up for another run.')); }
      e += dt; n.safe(); n.hush(1.5); n.S.b.anim = 'swim'; const go = Math.atan2(-(G.x - A.x), -(G.z - A.z)), at0 = mix(A, G, 0.62), T = n.line.tension;
      // 门：两根金柱，一道横梁
      const wx = Math.cos(go) * 7, wz = -Math.sin(go) * 7; if (mode < 4) for (const s of [-1, 1]) n.mark('post' + s, { kind: 'post', x: G.x + wx * s, y: 0, z: G.z + wz * s, r: GATE, a: 0.9, hue: 'gold' }); if (mode < 4) n.mark('top', { kind: 'line', x: G.x - wx, y: GATE, z: G.z - wz, r: 0.3, a: 0.9, hue: 'gold', to: { x: G.x + wx, y: GATE, z: G.z + wz } });
      if (mode === 1) { hand(n, inp, 0.42, 0.62, 0.24); const k = clamp(e / 2), g = k * k * (3 - 2 * k), p = mix(P0, A, g); f.x = p.x; f.z = p.z; f.y = y0 + (-3 - y0) * g - 2.5 * Math.sin(Math.PI * k); f.yaw = k < 0.7 ? Math.atan2(-(A.x - P0.x), -(A.z - P0.z)) : go; if (k >= 1) { mode = 2; e = 0; n.say(tr('Lean down and Give. Let it run!')); n.fx('water.bulge', 1); } return true; }
      if (mode === 2) { // 助跑：压低竿、放开线，势就起来
        hand(n, inp, 0.5, 0.74, 0.26); const p = clamp(e / run), w = mix(A, at0, p * p * 0.7 + p * 0.3); f.x = w.x; f.z = w.z; f.y = damp(f.y, -1.6, 3, dt); f.yaw = go; n.S.b.anim = 'dash'; const low = inp.lean[1] < -0.35, free = T < 0.42, left = run - e;
        if (left > LEAD) m = clamp(m + ((low ? 0.5 : 0) + (free ? 0.5 : 0)) * (dt / (run - LEAD - 0.55 * n.ease)) - (inp.reel ? dt * 0.3 : 0)); show(n, e > 0.7 && !(low && free) && left > LEAD); n.mark('go', { kind: 'gust', x: f.x, y: 0.3, z: f.z, r: 6 + 8 * m, yaw: go, a: 0.25 + 0.6 * m, hue: 'white' });
        n.mark('up', { kind: 'ring', x: at0.x, y: 0.1, z: at0.z, r: 3 + 6 * clamp(left / run), a: left < LEAD * 1.6 ? 1 : 0.45, hue: 'gold', v: 1 }); n.st.coach = left > LEAD ? { k: 'r' + no, lean: [0, -1], hand: 'give' } : { k: 'j' + no, lean: [0, 1], hand: 'free', at: n.s.t + left, win: 0.3 };
        if (e > run + 0.3 * n.ease || (lift > 0 && e >= run)) { mode = 3; e = 0; n.noMark('up'); n.noMark('go'); ok = 0.6 * m + lift; const pass = ok >= 0.7; tall = pass ? GATE * (1.02 - 0.34 * n.left) : 3 + 7 * ok; n.fx('leap.l'); n.fx('splash.xl'); if (pass) n.slow(0.5, 0.5); } return true;
      }
      if (mode === 4) { hand(n, inp, 0.4, 0.62, 0.22); const h = spot(n, F, 21, 5 * side); glide(n, h, -2.4, 1.6, dt); f.yaw = Math.atan2(-(h.x - f.x), -(h.z - f.z)); if (e > 1.7) { mode = 0; q = n.rng.range(3.6, 5.2); } return true; } // 游回来，歇口气
      // 腾空、落水
      hand(n, inp, 0.36, 0.6, 0.2); const k = clamp(e / AIR), w = mix(at0, B, k); f.x = w.x; f.z = w.z; f.y = -1.6 + (tall + 1.6) * 4 * k * (1 - k) - 2 * k; f.yaw = go; n.S.b.anim = 'leap';
      if (!paid && k >= 0.5) { paid = true; if (ok >= 0.7) { n.d.good = (n.d.good ?? 0) + 1; n.chip(0.115 + 0.035 * clamp((ok - 0.7) / 0.28)); n.posture(18); n.jin(10); n.heal(4); n.fx('gold.ring', 1.6); if (n.left > 0.01) n.say(far(n)); } else { n.punish(0.8); n.say(m < 0.55 ? tr('Too slow. Lean down and Give!') : tr('Lean up and Strike as it jumps!'), 3); } }
      if (k >= 1) { mode = 4; e = 0; n.fx('splash.xl', 1.2); n.noMark('*'); } return true;
    },
    event(n, ev) { if (ev.k !== 'strike' || mode !== 2 || lift) return; const d = Math.abs(e - run); if (d > 0.3 * n.ease) { if (run - e < 1) { lift = 0.02; n.say(e < run ? tr('Too soon!') : tr('Too late!'), 1.4); } return; } lift = n.S.inp.lean[1] > 0.3 ? (d < 0.11 * n.ease ? 0.4 : 0.34) : 0.12; n.fx('gold.burst', 1); },
    spent(n) { if (!n.d.over) { n.d.over = 1; n.say(tr('It made it!'), 5); n.fx('gold.ring', 3); n.fx('thunder.beam', 1.5); n.slow(0.3, 0.9); n.noMark('*'); } return false; },
  };
};

export const R_VOLTAGE: Record<string, () => Rule> = { nm_voltage_1: shouyigan, nm_voltage_2: xiandongshou, nm_voltage_3: haichayitiao };
