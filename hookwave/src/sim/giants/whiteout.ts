// Whiteout：Aurora Shelf 最高的那座冰山，翻过身来是一条鲸。
// 一段「裂缝」线下在冰壁的缝里，霜顺着线爬，崖一块块塌进海；二段「歌停」它侧过半身，船会被冻住，要把歌接上；三段「翻身」每解开一圈，山就真的转一点，直到眼睛转到你面前。
// 山不动，船动：钩点钉在冰壁上（ANCHOR），收线拉近的是船。身体头朝 -z、背朝 +y；broll=1.2π 时肚皮连着冰峰朝天，转到 2π 背朝天；山往外倒，眼睛从水里升上来。船总在身体的世界右侧。
import { t as tr } from '../../i18n';
import type { FightModule } from '../fight/api';
import { REGIONS } from '../../data/regions';
import { clamp } from '../../core/math';
import { ease, fwd, headingTo, right, type Giant, type GiantDef } from './kit';
import { deal, fightOf, rename, reward, shift, step, sway, to, type Names } from './kit-b';

/** 体长与半径（米），水线处冰壁离中轴的距离，钩点离中轴的距离 */
export const XY = { len: 730, r: 108, wall: 116, out: 138 };
/** 各段钩点沿身体的位置（局部 z，负为头侧） */
export const ANCHOR: number[][] = [[44, -22, -86], [-86, -28], [-118, -146, -168]];
/** 眼睛的局部坐标 */
export const XY_EYE: [number, number, number] = [84, 46, -200];
const PI = Math.PI, NAMES: Names = {
  frostline: [tr('Frosty Line'), tr('Spin it off!')], roll: [tr('Iceberg Roll'), tr('Circle against it.')], twist: [tr('Rolls Over'), tr('Watch it turn!')], wavewall: [tr('Falling Cliff'), tr('Face the wave.')], wallcling: [tr('Frozen Hook'), tr('Strike, strike, strike!')], armor: [tr('Frozen Boat'), tr('Strike the beat!')],
  song: [tr('Fill In'), tr('Hold its note.')], glide: [tr('Long Note'), tr('Slide with it.')], pulse: [tr('Heartbeat'), tr('Strike the beat.')], sounding: [tr('Sinking Mountain'), tr('Lean up. Reel!')], deadweight: [tr('Dead Weight'), tr('Up, down, repeat.')], chord: [tr('Whale Trio'), tr('One by one.')], listen: [tr('Creaking Ice'), tr('Hands off!')],
};
const anchor = (g: Giant, z: number, out = XY.out) => { const d = g.d, [fx, fz] = fwd(d.byaw!), [rx, rz] = right(d.byaw!); return [d.bx! - fx * z + rx * out, d.bz! - fz * z + rz * out] as const; };
const home = (g: Giant) => { const [rx, rz] = right(g.d.byaw!); return Math.atan2(rx, rz); }; // 从船看向冰壁的朝向角
const icy = (g: Giant) => { g.say(tr('Boat frozen!'), 5); g.emit('freeze'); g.play({ id: 'armor', p: { n: 4, gap: 0.62 } }); rename(g, NAMES); };

const DEF: GiantDef = {
  id: 'whiteout', stam: 2, hurt: 0.76,
  init(g) {
    const S = g.S, f = g.s.fish, b = g.s.boat, isle = REGIONS.aurora.islands.find((i) => i.id === 'whiteout_isle')!, near = S.setup.region === 'aurora' && Math.hypot(isle.x - b.x, isle.z - b.z) < 900;
    const beta = near ? headingTo(b.x, b.z, isle.x, isle.z) : Math.atan2(-S.hx, -S.hz), d = g.d; d.byaw = Math.atan2(-Math.cos(beta), Math.sin(beta)); // 身体横在面前，头在右手
    const z = ANCHOR[clamp(Math.round(S.setup.resume?.phase ?? 1), 1, 3) - 1]![0]!, [fx, fz] = fwd(d.byaw), [rx, rz] = right(d.byaw), hx = b.x - Math.sin(beta) * 24, hz = b.z - Math.cos(beta) * 24; f.x = hx; f.z = hz; f.y = -2;
    Object.assign(d, { cx: hx - rx * XY.out + fx * z, cz: hz - rz * XY.out + fz * z, broll: 1.2 * PI, by: -34, hz: z, frost: 0, eye: 0, ice: 1, pier: 0, turn: 0, breath: 0, drift: 0 });
    d.sx = near ? isle.x : d.cx! - rx * 90; d.sz = near ? isle.z : d.cz! - rz * 90; d.bx = d.sx; d.bz = d.sz; S.hx = -Math.sin(beta); S.hz = -Math.cos(beta);
  },
  phases: [
    { share: 0.32, gap: [2.6, 4.2], parts: ['crack1', 'crack2', 'crack3'].map((id) => ({ id, r: 8 })),
      enter(g) { g.busy = 9; g.d.drift = 1; g.emit('drift'); g.after(3, () => g.say(tr('The mountain moved.'), 5)); g.after(8.5, () => g.emit('crack', 0)); },
      step(g, dt) {
        base(g, dt, 1.2 + 0.07 * ((g.pi + 1 - g.left) / 3), -34); sway(g, { dist: 24, depth: -2, amp: 1, om: 0.4, home: home(g) });
        if (deal(g, dt, [{ id: 'frostline', w: 3, p: { turns: 3 } }, { id: 'roll', w: 2, p: { turns: 3 } }, { id: 'wallcling', w: 2, p: { n: 4, gap: 0.5 } }, { id: 'wavewall', w: 2, cd: 26 }, { id: 'listen', w: 0.8, cd: 30 }, { id: 'frostline', then: ['roll'], w: 1, p: { turns: 2 }, cd: 30 }], NAMES) && g.move!.id === 'wavewall') calve(g);
      },
      judged(g, e) { reward(g, e, { unwind: 0.18, pluck: 0.18, steer: 0.13, still: 0.1 }); if (e.tech === 'unwind' && e.grade !== 'miss') g.d.turn! += 0.012 * PI; }, broke(g, i) { g.busy = 5.5; g.emit('crack', i + 1); calve(g); g.d.hz = ANCHOR[0]![Math.min(2, i + 1)]!; } },
    { share: 0.32, gap: [2.6, 4], parts: ['song1', 'song2'].map((id) => ({ id, r: 8 })),
      enter(g) { Object.assign(g.d, { hz: ANCHOR[1]![0]!, frost: 0, drift: 0 }); g.busy = 10; g.d.heave = 1; g.emit('hush'); g.after(4, () => g.emit('heave')); g.after(7, () => g.say(tr('Finish its song!'), 6)); },
      step(g, dt) {
        const d = g.d; base(g, dt, 1.32 + 0.28 * ((g.pi + 1 - g.left) / 2), -22); d.ice = to(d.ice!, 0.55, 0.12, dt); d.pier = step(d.pier!, 0.7, 0.05, dt); sway(g, { dist: 23, depth: -2, amp: 0.8, om: 0.35, home: home(g) });
        if (g.busy > 0 || g.rel >= 0) return; const m = g.move, stuck = d.stuck === 1; if (!stuck) d.frost = clamp(d.frost! + dt * (m?.tech === 'tune' ? 0.004 : 0.017));
        if (d.frost! >= 1 && !m && !stuck) { d.stuck = 1; icy(g); return; } if (stuck) { g.S.bvx *= 0.9; g.S.bvz *= 0.9; if (!m && g.t > (d.again ?? 0)) icy(g); return; }
        if (deal(g, dt, [{ id: 'song', w: 3, p: { hold: 1.8 } }, { id: 'glide', w: 2, p: { hold: 2.4 } }, { id: 'pulse', w: 2, p: { n: 5, bpm: 44, gap: 1 } }, { id: 'frostline', w: 1.6, p: { turns: 3 } }, { id: 'deadweight', w: 1.2, cd: 24 }, { id: 'wavewall', w: 1, cd: 34 }], NAMES) && g.move!.id === 'wavewall') calve(g);
      },
      judged(g, e) {
        const d = g.d, ok = e.grade !== 'miss'; reward(g, e, { tune: 0.15, rhythm: 0.12, unwind: 0.1, pump: 0.1, pluck: 0.1, steer: 0.08 }); if (ok && (e.tech === 'tune' || e.tech === 'rhythm')) d.frost = Math.max(0, d.frost! - 0.4);
        if (d.stuck === 1 && e.tech === 'pluck') { if (ok) { d.stuck = 0; d.frost = 0; g.emit('icebreak'); g.S.heal(4); } else { d.again = g.t + 1.2; } }
      },
      broke(g, i) { g.busy = 5.5; g.d.frost = 0; g.d.stuck = 0; g.emit('answer', i + 1); g.d.hz = ANCHOR[1]![Math.min(1, i + 1)]!; } },
    { share: 0.36, gap: [2.2, 3.8], parts: ['turn1', 'turn2', 'turn3'].map((id) => ({ id, r: 9 })),
      enter(g) { Object.assign(g.d, { hz: ANCHOR[2]![0]!, frost: 0, stuck: 0, drift: 0, pier: 1 }); g.busy = 10; g.d.heave = 1; g.emit('heave'); g.after(5.5, () => { g.emit('eye'); }); },
      step(g, dt) {
        const d = g.d; base(g, dt, 1.72 + 0.24 * ((g.pi + 1 - g.left) / 3), -8); d.ice = to(d.ice!, 0.12, 0.1, dt); if (g.t > 5) d.eye = step(d.eye!, 1, 0.14, dt); sway(g, { dist: 25, depth: -2.2, amp: 1.1, om: 0.4, home: home(g) });
        if (deal(g, dt, [{ id: 'twist', w: 3, p: { turns: 3 } }, { id: 'roll', w: 2, p: { turns: 4 } }, { id: 'wavewall', then: ['wavewall', 'wavewall'], w: 1.8, cd: 36 }, { id: 'sounding', w: 1.6, p: { depth: 30 }, cd: 20 }, { id: 'deadweight', w: 1.4, cd: 22 }, { id: 'chord', w: 1.8, cd: 22 }, { id: 'song', w: 1, p: { hold: 1.8 } }], NAMES) && g.move!.id === 'wavewall') { calve(g); g.d.heave = 0.8; }
      },
      judged(g, e) { reward(g, e, { unwind: 0.17, steer: 0.07, hoist: 0.14, pump: 0.14, tune: 0.16 }); if (e.tech === 'unwind' && e.grade !== 'miss') { g.d.turn! += 0.03 * PI; g.emit('turn', e.grade === 'perfect' ? 2 : 1); g.rock(0.8); } }, broke(g, i) { g.busy = i === 2 ? 0 : 5; g.d.heave = 1; g.emit('heave'); g.d.hz = ANCHOR[2]![Math.min(2, i + 1)]!; } },
  ],
  release(g, dt, k) { const d = g.d; base(g, dt, 2 - 0.04 * (1 - ease(k)), 8); d.ice = to(d.ice!, 0, 0.5, dt); if (g.rel >= 1 && !d.breath) { d.breath = 1e-3; g.emit('breath'); } if (d.breath! > 0) d.breath! += dt; },
};
const calve = (g: Giant) => { g.d.calve = 1; g.d.cside = g.rng.chance(0.5) ? 1 : -1; g.emit('calve'); };
/** 身体位姿：k 为想要的滚转（π 的倍数）。山转得慢，有惯性；unwind 解开的圈数额外推它一把 */
function base(g: Giant, dt: number, k: number, by: number) {
  const d = g.d, S = g.S; d.drift = step(d.drift!, 0, 1 / 14, dt); const e = ease(1 - d.drift!); d.bx = d.sx! + (d.cx! - d.sx!) * e; d.bz = d.sz! + (d.cz! - d.sz!) * e; if (g.phase > 1) { d.bx = d.cx!; d.bz = d.cz!; }
  d.turn = d.turn! * Math.exp(-0.02 * dt); const want = k * PI + Math.min(d.turn!, 0.1 * PI) * (k < 1.95 ? 1 : 0); d.rv = to(d.rv ?? 0, clamp((want - d.broll!) * 0.35, -0.11, 0.11), 0.7, dt); d.broll! += d.rv! * dt; d.by = to(d.by!, by + 2 * Math.sin(g.s.t * 0.21), 0.3, dt); d.bpitch = 0.012 * Math.sin(g.s.t * 0.17);
  d.calve = Math.max(0, (d.calve ?? 0) - dt / 6); d.heave = Math.max(0, (d.heave ?? 0) - dt / 9); if (d.heave! > 0.2) S.rollV += Math.sin(g.t * 2.1) * d.heave! * 0.5 * dt;
}
/** 把钩点钉在冰壁上，换缝时锚点沿山滑过去，船被线带着走 */
export const whiteout = (): FightModule => fightOf(DEF, (g, dt) => {
  const d = g.d, f = g.s.fish; d.az = d.az === undefined ? d.hz! : step(d.az, d.hz!, 15, dt); const [x, z] = d.drift! > 0 && g.phase === 1 ? [f.x, f.z] : anchor(g, d.az); d.pin = to(d.pin ?? 0, 1, 0.6, dt); const q = d.drift! > 0 ? 0 : 1 - Math.exp(-4 * d.pin! * dt); shift(g, (x - f.x) * q, (z - f.z) * q);
});
