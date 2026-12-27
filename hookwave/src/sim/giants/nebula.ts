// Nebula：你以为是倒影的那片星空，是一条魟的背。
// 一段「倒影」钩子挂在勺子上，一颗颗唱亮；二段「掀翅」左翅抬出水面，天与海的星一起转；三段「银河」船搁在它背上，沿银河滑。
// 线总挂在一颗星上：身体局部坐标 STARS[段][i]（米），背面朝上、头朝 -z。画面用同一份表连星成图。
import { T as TT, t as tr } from '../../i18n';
import type { FightModule } from '../fight/api';
import { clamp, wrapPi } from '../../core/math';
import { ease, type Giant, type GiantDef } from './kit';
import { deal, fightOf, reward, step, sway, to, type Names } from './kit-b';

/** 体长、半展、背高（米） */
export const XL = { len: 1700, half: 1150, tail: 1500 };
export interface Fig { name: string; /** 星位：前 hot 颗要唱，余下的在成图时自己亮 */ at: [number, number][]; hot: number; line: [number, number][] }
/** 三幅星图：北边的勺子、翅膀、银河上的渡船 */
export const STARS: Fig[] = [
  { name: 'The Dipper', hot: 5, at: [[62, -46], [44, -8], [2, -2], [-6, -38], [-44, -52], [-78, -44], [-112, -58]], line: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] },
  { name: 'The Wing', hot: 4, at: [[-150, 40], [-196, 6], [-240, 52], [-286, 14], [-250, -40], [-330, 60], [-352, -16]], line: [[0, 1], [1, 2], [2, 3], [1, 4], [4, 3], [3, 5], [3, 6]] },
  { name: 'The Ferry', hot: 5, at: [[-66, 96], [-26, 74], [16, 92], [58, 70], [98, 100], [22, 34], [14, 138], [-104, 128], [140, 134]], line: [[0, 1], [1, 2], [2, 3], [3, 4], [5, 2], [2, 6], [7, 0], [4, 8]] },
];
/** 多出来的那一颗：北 */
export const NORTH: [number, number] = [0, -300];

/** 身体跟着钩子走：让第 pi 颗星正好在钩点上。换星时身体在水下滑过去，整片倒影随之平移 */
function carry(g: Giant, dt: number, k: number) {
  const d = g.d, f = g.s.fish, F = STARS[g.phase - 1]!, [lx, lz] = g.rel >= 0 ? NORTH : F.at[Math.min(g.pi, F.hot - 1)]!, c = Math.cos(d.byaw!), s = Math.sin(d.byaw!);
  const tx = f.x - (lx * c + lz * s), tz = f.z - (-lx * s + lz * c); if (k <= 0) { d.bx = tx; d.bz = tz; return; } d.bx = to(d.bx!, tx, k, dt); d.bz = to(d.bz!, tz, k, dt);
}
/** 身子慢慢转到好看的角度：a 是相对镜头的朝向。它一转，满海的星跟着转 */
const face = (g: Giant, a: number, rate: number, dt: number) => { g.d.byaw = wrapPi(g.d.byaw! + clamp(wrapPi(g.s.viewYaw + a - g.d.byaw!), -rate * dt, rate * dt)); };
const lit = (g: Giant, i: number) => { const F = STARS[g.phase - 1]!; g.d[`lit${g.phase}`] = i + 1; g.emit('star', i); if (i === F.hot - 1) { g.emit('figure', g.phase); g.say(TT`${F.name}: complete!`, 4); } };
const SONG: Names = { song: [tr('Shaky Star'), tr('Hold its note.')], pulse: [tr('Blinking'), tr('Strike the beat.')], glide: [tr('Shooting Star'), tr('Slide down with it.')], mirage: [tr('Reflections'), tr('One of them blinks.')], chord: [tr('Three Stars'), tr('One by one.')], tow: [tr('Milky Way Ride'), tr('Follow the stars.')], sounding: [tr('Sinking Star'), tr('Lean up. Reel!')], wavewall: [tr('Wing Down'), tr('Face the wave.')], cut: [tr('Sidestep'), tr('Lean against it.')], listen: [tr('Listening'), tr('Hands off!')], offbeat: [tr('Wrong Blink'), tr('Strike between blinks.')] };
const names = SONG as unknown as Parameters<typeof deal>[3];

const DEF: GiantDef = {
  id: 'nebula', stam: 1.38, hurt: 1.3,
  init(g) { Object.assign(g.d, { byaw: g.rng.range(-0.5, 0.5), wing: 0, rise: 0, gal: 0, by: -9, hum: 0 }); },
  phases: [
    { share: 0.3, gap: [2.6, 4], parts: ['dipper1', 'dipper2', 'dipper3', 'dipper4', 'dipper5'].map((id) => ({ id, r: 5 })),
      enter(g) { carry(g, 0, 0); g.busy = 4; g.say(tr("One star isn't blinking."), 6); },
      step(g, dt) {
        face(g, -1.17, 0.014, dt); g.d.by = to(g.d.by!, -7, 0.3, dt); sway(g, { dist: 18, depth: -1.3, amp: 1.1, om: 0.35 }); carry(g, dt, g.busy > 0 ? 1.5 : 5);
        deal(g, dt, [{ id: 'song', w: 3, p: { hold: 1.5, tol: 0.1 } }, { id: 'pulse', w: 2.4, p: { n: 5, bpm: 60 } }, { id: 'glide', w: 1.2, p: { hold: 2 } }, { id: 'cut', w: 0.8 }, { id: 'listen', w: 0.7, cd: 30 }], names);
      },
      judged(g, e) { reward(g, e, { tune: 0.26, rhythm: 0.24, still: 0.12 }); }, broke(g, i) { lit(g, i); g.busy = i === 4 ? 4.5 : 3.2; } },
    { share: 0.32, gap: [2.4, 3.8], parts: ['wing1', 'wing2', 'wing3', 'wing4'].map((id) => ({ id, r: 6 })),
      enter(g) { g.busy = 7; g.emit('wing'); g.d.lit1 = 5; },
      step(g, dt) {
        const d = g.d, w = 0.35 + 0.65 * ((g.pi + (1 - g.left)) / 4); d.wing = step(d.wing!, w, g.busy > 0 ? 0.09 : 0.03, dt); d.flap = Math.max(0, (d.flap ?? 0) - dt * 0.45); // 翅膀越抬越高，星空跟着斜
        face(g, -1.17, g.busy > 0 ? 0.07 : 0.03, dt); d.broll = to(d.broll!, -0.1 * d.wing!, 0.4, dt); d.by = to(d.by!, -5, 0.3, dt);
        sway(g, { dist: 20, depth: -1.4, amp: 1.8, om: 0.45 }); carry(g, dt, g.busy > 0 ? 1.1 : 4);
        if (deal(g, dt, [{ id: 'song', w: 2, p: { hold: 1.6 } }, { id: 'glide', w: 2, p: { hold: 2.2 } }, { id: 'offbeat', w: 1.4, p: { bpm: 72 } }, { id: 'mirage', w: 1.8, p: { n: 5 }, cd: 16 }, { id: 'wavewall', w: 1.6, cd: 26 }, { id: 'pulse', w: 1.2, p: { n: 6, bpm: 66 } }], names) && g.s.move?.id === 'wavewall') { d.flap = 1.6; g.emit('slap'); }
      },
      judged(g, e) { reward(g, e, { tune: 0.24, rhythm: 0.22, track: 0.2, steer: 0.16 }); if (e.tech === 'steer') g.rock(g.move ? 1.6 : 1); }, broke(g, i) { lit(g, i); g.busy = i === 3 ? 4 : 3.4; } },
    { share: 0.38, gap: [2.2, 3.6], parts: ['ferry1', 'ferry2', 'ferry3', 'ferry4', 'ferry5'].map((id) => ({ id, r: 6 })),
      enter(g) { Object.assign(g.d, { lit1: 5, lit2: 4, wing: Math.max(g.d.wing!, 0.6) }); g.busy = 9; g.emit('galaxy'); },
      step(g, dt) {
        const d = g.d; d.wing = step(d.wing!, 0.24 + 0.12 * Math.sin(g.t * 0.22), 0.12, dt); d.rise = step(d.rise!, 1, 0.1, dt); d.gal = step(d.gal!, 0.35 + 0.65 * ((g.pi + 1 - g.left) / 5), 0.12, dt); face(g, 0.32, g.busy > 0 ? 0.09 : 0.03, dt); d.broll = to(d.broll!, 0.03 * Math.sin(g.t * 0.3), 0.6, dt); d.by = to(d.by!, -2.6, 0.4, dt); d.bpitch = to(d.bpitch!, 0.012, 0.3, dt);
        sway(g, { dist: 19, depth: -1.2, amp: 1.6, om: 0.4 }); if (g.guide(wrapPi(d.byaw! + 1.42 + 0.5 * Math.sin(g.t * 0.5)))) d.rush = to(d.rush ?? 0, 1, 1.5, dt); else d.rush = to(d.rush ?? 0, 0, 1, dt); carry(g, dt, g.busy > 0 ? 1.1 : d.rush! > 0.2 ? 0.5 : 4);
        deal(g, dt, [{ id: 'chord', w: 2.2, cd: 14 }, { id: 'song', w: 1.6, p: { hold: 1.8 } }, { id: 'pulse', w: 1.8, p: { n: 7, bpm: 60 } }, { id: 'tow', w: 1.6, p: { speed: 8, dense: 0 }, cd: 24 }, { id: 'sounding', w: 1.1, p: { depth: 26 }, cd: 22 }, { id: 'mirage', w: 1, p: { n: 6 }, cd: 24 }, { id: 'pulse', then: ['chord'], w: 1, p: { n: 4, bpm: 72 }, cd: 34 }], names);
      },
      judged(g, e) { reward(g, e, { tune: 0.24, rhythm: 0.2, steer: 0.24, hoist: 0.16, track: 0.16 }); }, broke(g, i) { lit(g, i); g.busy = i === 4 ? 0 : 3.2; if (i === 4) g.emit('north'); } },
  ],
  release(g, dt, k) { const d = g.d; sway(g, { dist: 20, depth: -1.5, amp: 0.4 }); d.north = to(d.north ?? 0, 1, 1, dt); d.gal = to(d.gal!, 1, 0.8, dt); d.rise = to(d.rise!, 1 - 0.5 * ease(clamp(k)), 0.5, dt); carry(g, dt, 0.8); },
};
export const nebula = (): FightModule => fightOf(DEF, (g) => { g.d.hum = clamp((g.d.hum ?? 0) * 0.98 + (g.s.move?.tech === 'tune' ? (g.s.move.progress ?? 0) * 0.03 : 0)); });
