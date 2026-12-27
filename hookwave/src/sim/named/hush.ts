// The Hush 三条的规矩。水太静，什么都有回应：一条学你的手，一条等你接话，一条等你表态。
import { t as say } from '../../i18n';
import { TECH_INFO, type MoveId } from '../../core/types';
import { clamp, damp } from '../../core/math';
import { MOVE_MAP } from '../../data/moves';
import { DIR8 } from '../fight/kit';
import type { Named, Rule } from './kit';

/** 水面上的一处：中心在鱼的上方，x 为屏幕右，y 为屏幕上（离船更远） */
const spot = (n: Named, x: number, y: number, near = 11, far = 17) => { const f = n.fish, [rx, rz] = n.right, hx = n.S.hx, hz = n.S.hz, L = clamp(Math.hypot(f.x - n.boat.x, f.z - n.boat.z), near, far); return { x: n.boat.x + hx * (L + y) + rx * x, y: 0.05, z: n.boat.z + hz * (L + y) + rz * x }; };
/** 赏多少：慢弦多给一点，少拖几回合 */
const gain = (n: Named, k: number) => k * Math.sqrt(n.ease);
const toward = (l: readonly number[], d: readonly number[]) => { const m = Math.hypot(l[0]!, l[1]!); return m < 0.45 ? 0 : (l[0]! * d[0]! + l[1]! * d[1]!) / (m * Math.hypot(d[0]!, d[1]!)); };

/** Copycat：它学你的竿，慢半拍、反着来。先往一边骗稳它，再忽然换边，两根竿叠上的那一下顿 */
const lingyige = (): Rule => {
  const past: [number, number][] = [[0, 0]], R = 3.6; let on = false, rest = 3.4, left = 0, span = 1, q = 0, side = 0, firm = 0, met = -1, no = 0, tr = 0, lost = 0, hits = 0;
  const away = (n: Named, sec: number) => { on = false; rest = sec; firm = 0; n.noMark('*'); n.noEcho('*'); };
  return {
    init(n) { n.gauge('hit', say('Caught'), 'pips', 0, 8); },
    step(n, dt, inp) {
      const f = n.fish, t = n.st.t, lag = (0.62 + 0.3 * n.left) * n.ease; n.vul = 0.32; past.push([t, inp.lean[0]]); while (past.length > 1 && past[1]![0] <= t - lag) past.shift();
      if (!on) { q = damp(q, 0, 5, dt); if (n.idle && (rest -= dt) <= 0) { on = true; no++; tr = 0; lost = 0; firm = side = 0; left = span = 7.5 * n.ease; met = -1; n.say(no < 3 ? say('It picks up a rod too.') : say("It's copying you again.")); n.fx('spirit.ring', 0.8); } return; }
      if (!n.idle) { away(n, 2); return; }
      n.hush(1.1); q = damp(q, -past[0]![1], 11, dt); const s = q > 0.6 ? 1 : q < -0.6 ? -1 : 0, x = inp.lean[0]; if (s && s === side) firm = Math.min(1, firm + dt / 0.8); else firm = s ? 0 : Math.max(0, firm - dt * 2); side = s;
      const set = firm >= 1, over = set && x * side > 0.5; if (over) { if (met < 0) met = n.s.t; } else met = -1;
      // 两根竿：白的是你，紫的是它；弧是它学稳了几成
      const me = n.s.rod.lean[0] * R, p = spot(n, me, 0), r = spot(n, q * R, 0); n.mark('me', { kind: 'ring', ...p, r: 1, a: 0.8, hue: over ? 'gold' : 'white', v: clamp(left / span) }); n.mark('it', { kind: 'ring', ...r, r: 1.35, a: 0.35 + 0.6 * firm, hue: over ? 'gold' : 'violet', v: Math.max(0.05, firm) });
      const far = spot(n, q * R * 1.5, 12); n.mark('rod', { kind: 'line', x: f.x, y: Math.min(-0.2, f.y), z: f.z, to: { ...far, y: 1.6 }, r: 0.06, a: 0.25 + 0.5 * firm, hue: over ? 'gold' : 'violet' }); n.echo('you', { len: f.inst.len * 0.8, x: r.x, y: -1.1, z: r.z, yaw: f.yaw + Math.PI, a: 0.35 + 0.4 * firm, tint: 'ink', speed: 0.8 });
      const b = n.S.b; b.pull = 0.44 + 0.03 * Math.sin(t * 1.3); b.lat = q * 1.5; b.vert = clamp((-1.8 - f.y) * 0.8, -3, 5); b.agil = 3;
      if (!side && (lost += dt) > 1.2) { lost = 0; tr++; } if (side) lost = 0; // 愣着不动，它也不动
      const to = side || (no % 2 ? 1 : -1); n.st.coach = { k: `${set ? 'b' : 'a'}${no}.${tr}`, lean: [set ? to : -to, 0], keep: [0.44, 0.64], ...(met >= 0 ? { at: met + 0.3, win: 0.25 } : {}) };
      if ((left -= dt) <= 0) { away(n, n.rng.range(2.6, 3.6)); n.punish(1.1); n.say(say('It learned that one. It went first!')); n.fx('ink.burst', 1); } return true;
    },
    event(n, e) {
      if (e.k !== 'strike' || !on || firm < 1) return; const x = n.S.inp.lean[0]; if (Math.abs(x) < 0.35) return; // 没倾就顿，不算
      if (x * side > 0.5) { n.d.hit = ++hits; n.gauge('hit', say('Caught'), 'pips', Math.min(8, hits), 8); n.chip(gain(n, 0.102)); n.posture(15); n.jin(8); n.heal(3); n.fx('gold.ring', 1.2); n.say([say('Caught it!'), say('Again!'), say('It blinks.'), say("It can't keep up."), say("Who's copying who?")][Math.min(4, hits - 1)]!); away(n, n.rng.range(3, 4.4)); }
      else { n.punish(0.9); firm = 0; n.say(say("Missed. It's on the other side.")); }
    },
  };
};

/** Where Was I?：它拿亮点画半句（转弯的、来回的），停下来；剩下半句你用竿画完 */
const huashuoyiban = (): Rule => {
  const AR = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'], R = 6.2; let m: 'rest' | 'hear' | 'say' = 'rest', q = 3, t = 0, i = 0, held = 0, no = 0, full = 0, seq: number[] = [], cut = 3;
  const line = (n: Named) => { // 三种说法：弧（一格一格转）、摆（两头来回）、圈（一个角一个角走）
    const kind = no < 3 ? no : n.rng.int(0, 2), s = n.rng.chance(0.5) ? 1 : -1, big = n.left < 0.55; cut = kind === 0 ? 3 : big ? 2 : 3; if (kind === 0) { const a = s > 0 ? 6 : 2; return Array.from({ length: 5 }, (_, k) => (a + s * k + 8) % 8); }
    if (kind === 1) { const a = n.rng.pick([6, 7, 0]); return Array.from({ length: big ? 5 : 5 }, (_, k) => (a + (k % 2 ? 4 : 0)) % 8); } cut = 3; const a = n.rng.pick([0, 2, 6]); return Array.from({ length: 5 }, (_, k) => (a + s * 2 * k + 16) % 8);
  };
  const at = (n: Named, k: number) => { const d = DIR8[seq[k]!]!; return spot(n, d[0] * R, d[1] * R * 0.85, 12, 18); };
  const draw = (n: Named, upto: number) => { for (let k = 0; k < upto; k++) { const p = at(n, k), mine = k >= cut; n.mark('s' + k, { kind: 'lamp', ...p, y: 0.3, r: 0.55, a: 0.45 + (0.55 * (k + 1)) / upto, hue: mine ? 'gold' : 'blue' }); if (k) { const o = at(n, k - 1); n.mark('l' + k, { kind: 'line', ...o, y: 0.3, to: { ...p, y: 0.3 }, r: 0.07, a: 0.55, hue: mine ? 'gold' : 'blue' }); } } n.gauge('word', say('Sentence'), 'seq', upto, 5, { chars: seq.map((d, k) => (k < upto ? AR[d]! : '·')) }); };
  const end = (n: Named, sec: number) => { m = 'rest'; q = sec; n.noMark('*'); };
  return {
    init(n) { n.gauge('done', say('Finished'), 'pips', 0, 7); },
    step(n, dt, inp) {
      n.vul = 0.3; if (!n.idle) { if (m !== 'rest') { end(n, 2.4); n.noGauge('word'); } return; }
      if (m === 'rest') { if ((q -= dt) <= 0) { m = 'hear'; t = -0.5; i = 0; seq = line(n); no++; n.noGauge('word'); n.say(say("It's about to say something.")); n.S.vibK = 1; } return; }
      n.hush(1.2); const b = n.S.b, f = n.fish; b.pull = 0.42; b.lat = 0; b.vert = clamp((-7 - f.y) * 0.6, -3, 5); t += dt; const beat = Math.max(0.42, 0.62 - no * 0.02) * (0.6 + 0.4 * n.ease);
      if (m === 'hear') { n.st.coach = { k: 'h' + no, lean: [0, 0], keep: [0.44, 0.64] }; if (t >= i * beat && i < cut) { i++; n.S.vibK = 1; n.fx('sound.ring', 0.8, at(n, i - 1)); n.fx('note.' + (seq[i - 1]! % 5)); } if (i) draw(n, i); if (i >= cut && t >= cut * beat + 0.12) { m = 'say'; t = held = 0; n.say(no < 3 ? say('It stopped. Finish it with your rod!') : say('Your turn!')); } return true; }
      // 你来说：照着它的走法往下接。过了一半还没接上，下一处会浮出来
      const W = (i === cut ? 1.75 : 1.3) * n.ease, d = DIR8[seq[i]!]!, p = at(n, i), late = t > W * 0.5; draw(n, i); if (late || no < 3) n.mark('next', { kind: 'ring', ...p, r: 1.1, a: late ? 0.7 : 0.35, hue: 'gold' }); else n.noMark('next'); n.mark('time', { kind: 'ring', ...spot(n, 0, 0, 12, 18), r: 1.6, a: 0.5, hue: 'white', v: clamp(1 - t / W) });
      n.st.coach = { k: `s${no}.${i}.${late ? 1 : 0}`, lean: d, keep: [0.42, 0.66] };
      if (toward(inp.lean, d) > 0.85) { if ((held += dt) >= 0.09) { held = t = 0; i++; n.S.vibK = 0.8; n.fx('note.' + (seq[i - 1]! % 5)); n.fx('gold.ring', 0.4, p); if (i >= seq.length) { draw(n, i); n.d.full = ++full; n.gauge('done', say('Finished'), 'pips', Math.min(7, full), 7); n.chip(gain(n, 0.125)); n.posture(18); n.jin(12); n.heal(4); n.fx('sound.ring', 1.8); n.say([say("That's it! That's the rest!"), say('It says the whole thing again.'), say("It's on a roll."), say("It's never talked this much.")][Math.min(3, full - 1)]!); end(n, n.rng.range(3.8, 5.2)); } } return true; } held = 0;
      if (t > W) { n.punish(1); n.say(i > cut ? say('So close. It says never mind.') : say('Nobody answered. It says never mind.')); n.fx('splash.m', 0.6); end(n, n.rng.range(3.2, 4.4)); } return true;
    },
  };
};

/** Show of Hands：几个「我」各出一案，落槌时竿倾着谁就办谁的。金的是小事一件，红的是大事两件，不表态全都办 */
const zhengzaikaihui = (): Rule => {
  const SMALL: MoveId[] = ['shock', 'gulp', 'cut', 'dash', 'pulse'], BIG: MoveId[][] = [['wrap', 'shock'], ['cut', 'dash'], ['mingle', 'gulp'], ['serpentine', 'pulse'], ['offbeat', 'cut']], SEAT: [number, number][] = [[-1, 0], [1, 0], [0, 1]];
  let P: { ids: MoveId[]; big: boolean; at: [number, number] }[] = [], open = false, t = 0, T = 2, swap = 0, late = 0, q = 2.2, held = -1, heldT = 0, no = 0, done = 0, last = ''; let job: { big: boolean; need: number; ok: number; all: boolean } | null = null;
  const word = (id: MoveId) => TECH_INFO[MOVE_MAP.get(id)!.tech].name, pos = (n: Named, s: [number, number], k = 1) => spot(n, s[0] * 7 * k, s[1] * 7 * k, 12, 18);
  const shut = (n: Named) => { open = false; n.noMark('*'); n.noEcho('*'); n.noGauge('vote'); };
  return {
    init(n) { n.gauge('done', say('Passed'), 'pips', 0, 9); },
    step(n, dt, inp) {
      n.vul = 0.34; n.hush(1.2); if (!n.idle) { if (open) { shut(n); q = 1; } return; } if (job && !n.S.ai.str) job = null; // 一件事办砸了，后面的也散了
      if (!open) {
        if ((q -= dt) > 0) return; open = true; no++; t = 0; const three = n.left < 0.45; T = (three ? 2.7 : 2.3) * n.ease; let s = n.rng.pick(SMALL); while (s === last) s = n.rng.pick(SMALL); last = s;
        const big = n.rng.shuffle([...BIG]).filter((x) => x[0] !== s).slice(0, three ? 2 : 1); P = n.rng.shuffle([{ ids: [s], big: false }, ...big.map((ids) => ({ ids, big: true }))]).map((x, i) => ({ ...x, at: SEAT[i]! })); swap = n.left < 0.75 && n.rng.chance(0.55) ? T * 0.36 : 0; held = -1; heldT = late = 0; n.say(no === 1 ? say('Meeting time! Lean to vote.') : three ? say('Three ideas.') : say('Two ideas.')); n.fx('spirit.ring', 0.8);
      }
      t += dt; if (swap && t >= swap) { swap = 0; const a = P[0]!.at; P[0]!.at = P[1]!.at; P[1]!.at = a; n.say(say('Somebody swapped seats!')); n.fx('water.ring', 0.8); }
      const f = n.fish, b = n.S.b; b.pull = 0.42; b.lat = 0; b.vert = clamp((-6 - f.y) * 0.6, -3, 5); let now = -1; P.forEach((p, i) => { if (toward(inp.lean, p.at) > 0.75) now = i; }); if (now === held) heldT += dt; else { held = now; heldT = 0; } if (!late && held < 0 && t > T * 0.55) { late = 1; n.say(say('Last chance to vote!')); n.S.vibK = 1; }
      P.forEach((p, i) => { const c = pos(n, p.at), on = held === i, hue = p.big ? 'red' as const : 'gold' as const, k = p.at[0] + 1 + p.at[1] * 3; p.ids.forEach((id, j) => { const g = spot(n, p.at[0] * 7 + (j - (p.ids.length - 1) / 2) * 1.9, p.at[1] * 7, 12, 18); n.mark(`w${i}.${j}`, { kind: 'glyph', ...g, y: 2.1, r: on ? 1.05 : 0.8, a: on ? 1 : 0.7, hue, ch: word(id) }); }); n.mark('r' + i, { kind: 'ring', ...c, r: p.big ? 2 : 1.5, a: on ? 0.95 : 0.35, hue, v: clamp(1 - t / T) }); n.echo('v' + i, { len: p.big ? 11 : 7, x: c.x, y: -1.3, z: c.z, yaw: f.yaw + k, a: on ? 0.95 : 0.55, tint: p.big ? 'glow' : 'gold', speed: on ? 2 : 1 }); });
      n.gauge('vote', say('Vote'), 'bar', clamp(1 - t / T), 1, { warn: held < 0 && t > T * 0.5 }); const c = P.findIndex((p) => !p.big); n.st.coach = { k: `v${no}.${P[c]!.at}.${late}`, lean: P[c]!.at, keep: [0.44, 0.66] };
      if (t < T) return true; const w = heldT > 0.1 ? held : -1, ids = w >= 0 ? P[w]!.ids : P.flatMap((p) => p.ids); job = { big: w >= 0 && P[w]!.big, need: ids.length, ok: 0, all: w < 0 }; shut(n); n.fx('wood.ring', 1); n.fx('bell.temple', 0.4); n.say(w < 0 ? say("Nobody voted. So it's all of them!") : job.big ? say('Passed: the big one!') : say('Passed: the small one.')); q = n.rng.range(1.4, 2.2); if (!n.play(ids[0]!, undefined, ids.slice(1))) job = null; return true;
    },
    judged(n, e) {
      if (!job) return; if (e.grade === 'miss') { if (job.all || job.big) n.punish(0.55); job = null; n.say(say('That went badly. Next meeting!')); return; } if (!job.all) n.chip(gain(n, e.grade === 'perfect' ? 0.022 : 0.014)); if (++job.ok < job.need) return;
      if (job.all) n.say(say('All done. Everybody needs a nap.')); else { n.d.done = ++done; n.gauge('done', say('Passed'), 'pips', Math.min(9, done), 9); n.chip(gain(n, job.big ? 0.115 : 0.066)); n.heal(job.big ? 6 : 3); n.posture(job.big ? 16 : 8); n.fx('gold.ring', job.big ? 1.6 : 1); n.say(job.big ? say('Big one, done! Lights everywhere!') : say('Done. Next item!')); } job = null;
    },
  };
};

export const R_HUSH: Record<string, () => Rule> = { nm_hush_1: lingyige, nm_hush_2: huashuoyiban, nm_hush_3: zhengzaikaihui };
