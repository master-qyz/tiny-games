// The Lighthouse：雾里那盏长、长、短的灯，长在一条鮟鱇的额头上。它不会说话，只会亮；它太想有人来了。
// 一段「找灯」：雾里亮着好几座灯塔，只有一座是它；认准了，假的就全灭。
// 二段「灯灭」：船已经在嘴里了。黑里它会说假话，稳得住不伸手，灯才重新亮——亮的那几秒，你才看见它有多大。
// 三段「长长短」：几百盏灯替你打招呼，照它的节奏回它。收尾：放手，它把嘴合上，给你照路。
import { t as tr } from '../../i18n';
import { clamp, wrapPi } from '../../core/math';
import { bodyPoint, ease, giantFight, headingTo, type Deal, type Giant, type P3 } from './kit';

/** 解剖（局部米制，头朝 -z，y=0 为海面）。大半个身子在水下，露出来的只有额、眼和上颌 */
export const DENGTA = {
  len: 420, /** 灯塔（饵）立在嘴前面 */ lamp: { x: 0, z: -252, h: 46 }, /** 灯柄根 */ stalk: { x: 0, y: 62, z: -96 },
  /** 嘴：口沿椭圆，z 为口沿平面 */ mouth: { x: 0, y: 2, z: -176, w: 92, h: 60 }, eye: { x: 78, y: 66, z: -138, r: 12 },
  /** 二段两处钓位：左右各一颗下牙 */ teeth: [{ x: -30, z: -190 }, { x: 32, z: -188 }],
} as const;
const P: P3 = { x: 0, y: 0, z: 0 }, Q: P3 = { x: 0, y: 0, z: 0 };
const local = (g: Giant, x: number, y: number, z: number, o = P) => bodyPoint(g.d, x, y, z, o);
const seek: Deal[] = [{ id: 'mirage', w: 3 }, { id: 'gulp', w: 1.1, p: { cycles: 2, inT: 1.3, outT: 1.1, dur: 4.8 }, cd: 10 }, { id: 'listen', w: 0.8, cd: 12 }, { id: 'dive', w: 0.6, cd: 14 }];
const dark: Deal[] = [{ id: 'counterlure', w: 1.5 }, { id: 'falsecue', w: 1.6 }];
const lit: Deal[] = [{ id: 'gulp', w: 1.4, p: { cycles: 3, inT: 1.15, outT: 1, dur: 6.45 } }, { id: 'sounding', w: 1 }, { id: 'sweep', w: 0.8, cd: 14 }, { id: 'headshake', w: 0.8 }];
const late: Deal[] = [{ id: 'vortex', w: 1, cd: 22 }, { id: 'counterlure', w: 0.6, cd: 14 }, { id: 'gulp', w: 0.8, p: { cycles: 3, inT: 1.1, outT: 1, dur: 6.3 } }, { id: 'sounding', w: 0.5 }];

/** 长、长、短：把合鸣的拍子换成它自己的那一句 */
export const HAIL = [0, 0.95, 1.9] as const;
function hail(g: Giant, reps: number): boolean {
  if (!g.play({ id: 'pulse', p: { n: 3 * reps } })) return false; const r = g.S.run!, m = r.m, D: { at: number; note: number }[] = []; for (let k = 0; k < reps; k++) for (let i = 0; i < 3; i++) D.push({ at: 0.3 + k * 3.1 + HAIL[i]!, note: i < 2 ? 4 : 0 });
  m.demo = D; m.beats = D.map((d) => ({ at: d.at + 0.2 })); r.n = D.length; r.gap = 0.95; r.d0 = 0; m.tell = D[D.length - 1]!.at + 0.75; m.dur = m.beats[m.beats.length - 1]!.at + 0.5; g.emit('hail', reps); return true;
}
function lamp(g: Giant, on: boolean, sec: number) { const d = g.d; d.lampT = sec; if ((d.lit! > 0) === on) return; d.lit = on ? 1 : 0; g.emit(on ? 'lamp_on' : 'lamp_off'); if (on) g.say(tr('Light on. Reel!'), 3); else g.say(tr("Dark. Don't trust it!"), 4); }

export const lighthouse = () => giantFight({
  id: 'lighthouse', stam: 1.18, slack: 5.5, hurt: 0.58,
  init(g) { const f = g.s.fish, b = g.boat, d = g.d; d.byaw = wrapPi(headingTo(b.x, b.z, f.x, f.z) + Math.PI); Object.assign(d, { n: 3, sure: 0, lit: 1, lampT: 99, lampY: 0, gape: 0.25, suck: 0, show: 0, friend: 0, eyes: 0, fake: 1 }); seat(g, 0, DENGTA.lamp.z - 36); },
  phases: [
    { // ── 找灯 ──
      share: 0.29, force: 0.84, gap: [1.7, 2.6], parts: [{ id: 'lamp1', r: 7 }, { id: 'lamp2', r: 7 }],
      enter(g) { Object.assign(g.d, { n: 3, sure: 0, lit: 1, lampY: 0, gape: 0.25, show: 0 }); g.say(tr('Long, long, short.'), 7); g.after(1, () => g.emit('lamp_on')); },
      step(g, dt) {
        const d = g.d, L = DENGTA.lamp; d.sure = Math.max(0, d.sure! - dt); d.fake = d.fake! + ((d.sure > 0 ? 0 : 1) - d.fake!) * (1 - Math.exp(-1.5 * dt)); suck(g, dt, 0.35); local(g, L.x, 0, L.z - 5); g.hook(P.x, 2 + Math.sin(g.t * 0.6), P.z, dt, 1.5); local(g, 0, 0, L.z - 38 + 9 * d.suck!, Q); g.station(Q.x, Q.z, dt, 6, headingTo(g.boat.x, g.boat.z, P.x, P.z));
        if (d.turn) { const st = Math.sign(d.turn) * Math.min(Math.abs(d.turn), dt * 0.35); d.turn -= st; orbit(g, st); } g.vul = d.sure! > 0 ? 1.4 : 0.6; g.deal(dt, d.sure! > 4 ? seek.slice(1) : seek);
      },
      judged(g, e) { const d = g.d; if (e.tech !== 'track') return; if (e.grade === 'miss') { d.sure = 0; g.emit('fooled'); } else { d.sure = e.grade === 'perfect' ? 15 : 11; g.emit('found'); g.say(tr("That's the one!"), 2.5); } },
      broke(g, i) { if (i) return; const d = g.d; g.busy = 6; d.lit = 0; g.emit('lamp_off'); d.turn = (g.rng.chance(0.5) ? 1 : -1) * 1.1; g.after(3.6, () => { d.lit = 1; d.n = 5; d.sure = 0; g.emit('lamp_on'); g.say(tr('Five lights now!'), 4); }); },
    },
    { // ── 灯灭 ──
      share: 0.33, force: 0.78, hurt: 0.7, gap: [1.4, 2.2], parts: [{ id: 'tooth1', r: 7 }, { id: 'tooth2', r: 7 }],
      enter(g) { const d = g.d; Object.assign(d, { n: 1, fake: 0, turn: 0, show: 1 }); d.lit = 0; g.busy = 7; g.emit('lamp_off'); g.after(3.4, () => { g.emit('breath'); g.rock(1.5); }); g.after(4.6, () => { d.lit = 1; d.lampT = 6; g.emit('lamp_on'); g.emit('maw'); }); g.say(tr('Lights out!'), 4); },
      step(g, dt) {
        const d = g.d, T = DENGTA.teeth[g.pi]!; d.lampY = d.lampY! + (1 - d.lampY!) * (1 - Math.exp(-0.8 * dt)); suck(g, dt, 0.5); const o = 0.72 + 0.28 * d.suck! - 0.1 * d.lit!; d.gape = d.gape! + (o - d.gape!) * (1 - Math.exp(-1.1 * dt)); d.eyes = d.eyes! + ((d.lit! ? 1 : 0.4) - d.eyes!) * (1 - Math.exp(-1.5 * dt));
        local(g, T.x, 0, T.z); g.hook(P.x, 4 + 1.5 * Math.sin(g.t * 0.8), P.z, dt, 1.5); local(g, T.x * 0.2, 0, DENGTA.mouth.z - 48 + 8 * d.suck!, Q); g.station(Q.x, Q.z, dt, 9, headingTo(g.boat.x, g.boat.z, P.x, P.z));
        if (g.busy <= 0 && (d.lampT = d.lampT! - dt) <= 0 && !g.move) lamp(g, false, 1e9); g.vul = d.lit! ? 1.45 : 0.55; if (g.deal(dt, d.lit! ? lit : dark) && !d.lit) d.dk = (d.dk ?? 0) + 1;
      },
      judged(g, e) { const d = g.d, dbt = e.tech === 'doubt' || e.move === 'falsecue'; if (!d.lit && dbt) { if (e.grade === 'miss') { g.emit('bite'); g.rock(3); d.gape = 0.35; } else lamp(g, true, e.grade === 'perfect' ? 15 : 11); } },
      broke(g, i) { g.emit('tooth', i); g.rock(2.5); g.busy = 5; if (!i) lamp(g, true, 9); },
    },
    { // ── 长长短 ──
      share: 0.38, force: 0.92, gap: [1.4, 2.2], parts: [{ id: 'hail', r: 8 }, { id: 'mouth', hp: 0.9, r: 14 }],
      enter(g) { const d = g.d; Object.assign(d, { lit: 1, show: 1, friend: 0.12, hn: 0, fake: 0, lampT: 1e9 }); g.busy = 8; g.after(1.2, () => g.emit('lanterns')); for (let i = 0; i < 3; i++) g.after(2.6 + HAIL[i]!, () => g.emit('flash', i)); g.after(6.2, () => { g.emit('startle'); d.eyes = 1.4; }); g.say(tr('Answer: long, long, short.'), 8); },
      step(g, dt) {
        const d = g.d, L = DENGTA.lamp; d.lampY = d.lampY! + (0.35 - d.lampY!) * (1 - Math.exp(-0.8 * dt)); suck(g, dt, 0.25 * (1 - d.friend!)); d.eyes = d.eyes! + (1 - d.eyes!) * (1 - Math.exp(-0.5 * dt)); const o = 0.75 - 0.35 * d.friend! + 0.2 * d.suck!; d.gape = d.gape! + (o - d.gape!) * (1 - Math.exp(-0.9 * dt)); d.friend = clamp(d.friend! - 0.004 * dt, 0, 1);
        local(g, L.x, 0, L.z - 4); g.hook(P.x, 9 + 2 * Math.sin(g.t * 0.5), P.z, dt, 1.4); local(g, 0, 0, L.z - 42 + 7 * d.suck!, Q); g.station(Q.x, Q.z, dt, 7, headingTo(g.boat.x, g.boat.z, P.x, P.z)); g.vul = 0.75 + 0.7 * d.friend!;
        if (!g.move && g.busy <= 0 && g.cool <= dt && (d.hn = (d.hn ?? 0) + 1) % 2 === 1) { if (hail(g, g.pi || d.hn > 4 ? 2 : 1)) { g.rest(); return; } } g.deal(dt, late);
      },
      judged(g, e) { const d = g.d; if (e.tech !== 'rhythm') return; const was = d.friend!; d.friend = clamp(was + (e.grade === 'perfect' ? 0.24 : e.grade === 'good' ? 0.14 : -0.12)); g.emit(e.grade === 'miss' ? 'confused' : 'reply', d.friend); if (was < 0.6 && d.friend >= 0.6) g.say(tr('It learned to say hi!'), 4); },
      broke(g, i) { if (!i) { g.busy = 5; g.d.friend = Math.max(g.d.friend!, 0.5); g.emit('startle'); g.say(tr('It forgot its size!'), 4); g.rock(3); } },
    },
  ],
  release(g, dt, k) { const d = g.d, L = DENGTA.lamp; d.friend = 1; d.lit = 1; d.gape = d.gape! + (0.42 * (1 - k) - d.gape!) * (1 - Math.exp(-2 * dt)); d.suck = 0; d.lampY = d.lampY! + (0.5 + 0.3 * ease(k) - d.lampY!) * (1 - Math.exp(-1 * dt)); local(g, L.x, 0, L.z - 4); g.hook(P.x, 10, P.z, dt, 1.4); local(g, 0, 0, L.z - 44, Q); g.station(Q.x, Q.z, dt, 4); },
});
/** 海往低处流，低处是它的嘴：吸气时把船往里带 */
function suck(g: Giant, dt: number, base: number) { const m = g.move, on = !!m && m.tech === 'breath' && m.phase === 'act', d = g.d, to = on ? (m!.exhale ? -0.3 : 1) : base * (0.7 + 0.3 * Math.sin(g.t * 0.45)); if (on && d.ex !== (m!.exhale ? 1 : 0)) { d.ex = m!.exhale ? 1 : 0; g.emit(m!.exhale ? 'exhale' : 'inhale'); } d.suck = d.suck! + (to - d.suck!) * (1 - Math.exp(-(on ? 2.2 : 0.9) * dt)); }
/** 让船落在局部 (x,z) */
function seat(g: Giant, x: number, z: number) { const d = g.d; d.bx = 0; d.bz = 0; local(g, x, 0, z, Q); d.bx = g.boat.x - Q.x; d.bz = g.boat.z - Q.z; d.cut = (d.cut ?? 0) + 1; }
/** 它绕着船游开一段：趁灯灭 */
function orbit(g: Giant, a: number) { const d = g.d, b = g.boat, x = d.bx! - b.x, z = d.bz! - b.z, c = Math.cos(a), s = Math.sin(a); d.bx = b.x + x * c + z * s; d.bz = b.z - x * s + z * c; d.byaw = wrapPi(d.byaw! + a); }
