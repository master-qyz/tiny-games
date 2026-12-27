// Atlas：最后一竿。你站在自家灯塔上，钓的是脚下的鱼。不是要把它拉上来，是要把它叫醒。
// 六段：拨弦 → 起身 → 睁眼 → 认人 → 拉绳 → 放。八片海的手法各来一遍，一路攒下的八样东西一样一样起作用。
// 岛就是它的背：人钉在灯塔上不动，动的是海。d.rise 是起身的程度（海面往下退），d.fin 是松手之后的秒数，收尾全按 FIN 走。
import { t as tr } from '../../i18n';
import type { FightModule } from '../fight/api';
import { REGIONS } from '../../data/regions';
import type { StatMods } from '../fight/api';
import { clamp, wrapPi } from '../../core/math';
import { type Deal, type Giant, type GiantDef, type PhaseDef } from './kit';
import { deal, fightOf, reward, shift, step, sway, to, type Names } from './kit-b';

const HOME = REGIONS.hush.islands.find((i) => i.id === 'home_n')!, A = HOME.seed * 2.399;
/** 灯塔脚下（与 render/land 的 landmarkSpot 同一公式）、岛心、灯塔朝外的方向 */
export const KUN = { x: HOME.x + Math.cos(A) * HOME.r * 0.62, z: HOME.z + Math.sin(A) * HOME.r * 0.62, ix: HOME.x, iz: HOME.z, dx: Math.cos(A), dz: Math.sin(A), yaw: Math.atan2(-Math.cos(A), -Math.sin(A)), len: 4200 };
/** 人站的地方：灯塔外廊，偏右前，好让镜头从灯室旁边望出去 */
export const STAND = [KUN.x + KUN.dx * 1.2 + Math.cos(KUN.yaw) * 2.3, 26.1, KUN.z + KUN.dz * 1.2 - Math.sin(KUN.yaw) * 2.3] as const;
/** 收尾拍点（松手那一刻为 0，秒）。界面字幕、配乐、换海都对着它 */
export const FIN = { release: 0, leap: 22, rush: 33, breach: 39, apex: 49, wings: 53, sky: 64, end: 78 };
/** 一路攒下的八样，次序同 GIFT 与 LINE；由 i18n/tables.ts 换语言 */
export const ITEMS: string[] = ['String|~fishing line', 'Rod Tip', 'Hook|~fish hook', 'Slipknot', 'Lamp|~lighthouse lamp', 'High Note', 'Lullaby', 'Dinner'];
const GIFT: StatMods[] = [{ lineHp: { mul: 1.2 } }, { elastic: { mul: 1.4 } }, { hook: { mul: 2 } }, { strength: { mul: 1.12 } }, { window: { mul: 1.12 } }, { posture: { mul: 1.3 } }, { redCost: { mul: 0.6 } }, { power: { mul: 1.15 } }];
const LINE = [tr('The string is singing.'), tr('Bent double. Sprang back.'), tr('No barb. Holds fine.'), tr('Slipknot. Holds, then opens.'), tr('Lamp on. It sees you.'), tr('High note! Got it!'), tr('Same song, backward.'), tr("DINNER'S READY!")];
const N: Names = {
  cut: [tr('Rolls over'), tr('Lean against it.')], dash: [tr('Twitch'), tr('Give, then Strike.')], dive: [tr('Sinking'), tr('Lean up. Reel!')], bolt: [tr('Sleep Running'), tr('Give, then Strike.')], wallcling: [tr('Under the Crust'), tr('Strike, strike, strike!')], deadweight: [tr('So Heavy'), tr('Up, down, repeat.')], serpentine: [tr('Tossing and Turning'), tr('Follow the curve.')],
  gulp: [tr('Tide'), tr('In: Give. Out: Reel.')], burnline: [tr('Hot Spot'), tr('Down, wait, Strike!')], tow: [tr('Moving Island'), tr('Follow the beam.')], wavewall: [tr('Pushes the Sea'), tr('Face the wave.')], listen: [tr('Listening'), tr('Hands off!')], shock: [tr('Sparks'), tr('Hands off!')],
  mirage: [tr('Many Moons'), tr('One of them blinks.')], blink: [tr('Eyes Shut'), tr('Listen for it.')], falsecue: [tr('Sleep Talk'), tr("Don't trust words.")], counterlure: [tr('Fishing for You'), tr("Don't touch it.")], song: [tr('Sings Back'), tr('Hold the note.')], pulse: [tr('Heartbeat'), tr('Strike the beat.')], chord: [tr('Three Notes'), tr('One by one.')], glide: [tr('Yawn'), tr('Slide with it.')],
  roll: [tr('Backward Hum'), tr('Circle against it.')], twist: [tr('Backward Hum'), tr('Watch it turn!')], frostline: [tr('Old Frost'), tr('Spin it off!')], charge: [tr('Here It Comes'), tr('Reel, reel, reel!')], ram: [tr('Head Bump'), tr('Reel, then dodge!')], rebound: [tr('Turns Back'), tr('Give, then Reel.')], skyrun: [tr('Skims By'), tr('Give, then Strike.')],
};
const L: Deal[][] = [ // 每样东西对应一片海的手法
  [{ id: 'cut', w: 2, p: { hold: 0.6 } }, { id: 'dash', w: 2, p: { dist: 16 } }, { id: 'dive', w: 2 }, { id: 'pulse', w: 1, p: { n: 3, bpm: 46 } }],
  [{ id: 'wallcling', w: 2, p: { n: 4, gap: 0.5 } }, { id: 'deadweight', w: 2, p: { n: 5 } }, { id: 'serpentine', w: 2, p: { n: 4, gap: 0.9 } }, { id: 'pulse', w: 0.8, p: { n: 3, bpm: 46 } }],
  [{ id: 'gulp', w: 3, p: { cycles: 3, inT: 1.6, outT: 1.6 } }, { id: 'burnline', w: 2 }, { id: 'dive', w: 1 }],
  [{ id: 'tow', w: 2, p: { speed: 6, dense: 0 }, cd: 14 }, { id: 'wavewall', w: 2, cd: 18 }, { id: 'listen', w: 1.4, cd: 14 }, { id: 'shock', w: 1.4 }, { id: 'gulp', w: 1, p: { cycles: 2, inT: 1.6, outT: 1.6 } }],
  [{ id: 'mirage', w: 2.4, p: { n: 5 } }, { id: 'blink', w: 2 }, { id: 'counterlure', w: 1.6 }, { id: 'falsecue', w: 1.6 }, { id: 'listen', w: 0.8, cd: 20 }],
  [{ id: 'song', w: 3, p: { hold: 2 } }, { id: 'pulse', w: 2.4, p: { n: 5, bpm: 54 } }, { id: 'chord', w: 1.6, cd: 18 }, { id: 'glide', w: 1.4 }],
  [{ id: 'roll', w: 2.4, p: { turns: 3 } }, { id: 'twist', w: 2 }, { id: 'frostline', w: 1.4, p: { turns: 3 } }, { id: 'song', w: 1.4, p: { hold: 1.8 } }],
  [{ id: 'charge', w: 2.4 }, { id: 'rebound', w: 2 }, { id: 'ram', w: 1.6, cd: 16 }, { id: 'cut', then: ['dash'], w: 1, cd: 24 }, { id: 'gulp', w: 0.8, p: { cycles: 2, inT: 1.4, outT: 1.4 } }, { id: 'pulse', then: ['chord'], w: 1, p: { n: 3, bpm: 60 }, cd: 24 }, { id: 'roll', w: 0.8, p: { turns: 3 } }, { id: 'wavewall', w: 0.8, cd: 24 }],
];
const MAIN: Parameters<typeof reward>[2][] = [{ oppose: 0.15, give: 0.15, hoist: 0.15, rhythm: 0.11 }, { pluck: 0.15, pump: 0.15, arc: 0.15, rhythm: 0.1 }, { breath: 0.16, bow: 0.16, hoist: 0.08 }, { steer: 0.16, still: 0.14, breath: 0.08 }, { track: 0.16, doubt: 0.16, still: 0.1 }, { tune: 0.15, rhythm: 0.14 }, { unwind: 0.15, tune: 0.1 }, { chase: 0.14, oppose: 0.07, give: 0.07, breath: 0.07, rhythm: 0.07, tune: 0.08, unwind: 0.07, steer: 0.07 }];

/** 身体在脚下：潮汐、心跳、起身、侧身 */
function body(g: Giant, dt: number, rise: number) {
  const d = g.d, t = g.s.t, m = g.move; d.rise = step(d.rise!, rise, 0.045, dt); d.tide = to(d.tide ?? 0, m?.tech === 'breath' && m.phase === 'act' ? (m.exhale ? 1 : -1) : 0.35 * Math.sin(t * 0.32), 1.6, dt); d.heart = (d.heart! + dt * (0.55 + 0.35 * d.rise!)) % 1; if (d.heart! < (d.hb ?? 1) && d.fin! < 20) g.emit('heart'); d.hb = d.heart;
  d.heel = to(d.heel ?? 0, 0.04 * d.rise! * Math.sin(t * 0.23) + (g.helm ? clamp(wrapPi(g.boat.yaw - (m!.heading ?? 0))) * 0.09 : 0) + (d.lurch ?? 0), 0.9, dt); d.lurch = (d.lurch ?? 0) * Math.exp(-0.7 * dt); d.blink = Math.max(0, (d.blink ?? 0) - dt / 1.6);
}
/** 前面已经装好的东西排在第几样；段内第 i 处 */
const FIRST = [0, 2, 4, 5, 7];
const seg = (n: number, share: number, rise: number, eye: number, gap: [number, number], intro: (g: Giant) => void): PhaseDef => {
  const f = FIRST[n - 1]!, last = FIRST[n] ?? 8, ids = ITEMS.slice(f, last).map((_, k) => 'item' + (f + k));
  return {
    share, gap, parts: ids.map((id) => ({ id, r: 10 })),
    enter(g) { g.d.items = f; for (let i = 0; i < f; i++) g.S.addBuff('item' + i, ITEMS[i]!, 9999, { mods: GIFT[i]! }); if (g.d.rise === 0 && n > 1) g.d.rise = rise * 0.7; intro(g); },
    step(g, dt) {
      const d = g.d, i = Math.min(f + g.pi, 7); body(g, dt, rise * (0.8 + 0.2 * (g.pi + 1 - g.left) / ids.length)); d.eye = step(d.eye!, g.t > 1.5 ? eye : d.eye!, 0.11, dt); if (g.rel >= 0) return;
      sway(g, { dist: 96, depth: -2.5, amp: 1.3, om: 0.32, home: KUN.yaw }); if (g.guide(wrapPi(KUN.yaw + 0.55 * Math.sin(g.t * 0.62)))) d.lurch = 0;
      if (deal(g, dt, L[i]!, N) && (g.move!.id === 'wavewall' || g.move!.id === 'ram')) { d.lurch = 0.05; g.emit('lurch'); } if (g.move?.id === 'blink') d.blink = 1;
    },
    judged(g, e) { reward(g, e, MAIN[Math.min(f + g.pi, 7)]!); },
    broke(g, k) { const i = f + k; g.d.items = i + 1; g.S.addBuff('item' + i, ITEMS[i]!, 9999, { mods: GIFT[i]! }); g.emit('item', i); g.say(LINE[i]!, 5); g.busy = 4.5; g.d.lurch = 0.02; },
  };
};

const DEF: GiantDef = {
  id: 'atlas', stam: 4.6, hurt: 0.72,
  init(g) {
    const S = g.S, f = g.s.fish, b = g.s.boat; b.x = KUN.x; b.z = KUN.z; b.yaw = KUN.yaw; g.s.viewYaw = KUN.yaw; S.bvx = S.bvz = 0; f.x = KUN.x + KUN.dx * 96; f.z = KUN.z + KUN.dz * 96; f.y = -2; S.hx = KUN.dx; S.hz = KUN.dz; const D = Math.hypot(96, 3.5); g.s.line.out = g.s.line.dist = D; g.s.line.max = Math.max(g.s.line.max, D + 60);
    Object.assign(g.d, { bx: KUN.ix, bz: KUN.iz, by: 0, byaw: Math.PI, stand: 1, sx: STAND[0], sy: STAND[1], sz: STAND[2], rise: 0, eye: 0, items: 0, sink: 0, heart: 0, fin: -1 }); // stand=1：人站在灯塔上，船不在画里
  },
  phases: [
    seg(1, 0.22, 0.06, 0, [2.8, 4.4], (g) => { g.busy = 16; g.d.sink = 1e-3; g.emit('sink'); for (let i = 1; i <= 3; i++) g.after(9 + i * 1.1, () => { g.emit('knock', i); g.S.vibK = 0.9; }); g.after(14.6, () => { g.emit('answer', 3); g.S.vibK = 1; g.d.lurch = 0.012; }); }),
    seg(2, 0.24, 0.42, 0.06, [2.6, 4.2], (g) => { g.busy = 12; g.emit('well'); g.after(2.5, () => { g.emit('rise'); g.d.lurch = 0.06; }); }),
    seg(3, 0.12, 0.5, 1, [2.6, 4], (g) => { g.busy = 14; g.after(1.5, () => g.emit('eye')); g.after(11, () => g.emit('look')); }),
    seg(4, 0.24, 0.55, 0.5, [2.4, 3.8], (g) => { g.busy = 10; g.emit('doze'); g.after(5, () => g.emit('call')); }),
    seg(5, 0.18, 0.85, 0.9, [2, 3.4], (g) => { g.busy = 9; g.d.rope = 1; g.emit('rope'); g.after(3, () => { g.emit('rise'); g.d.lurch = 0.05; }); }),
  ],
  release(g, dt, k) {
    const d = g.d, G = g.s.giant!; if (G.phase !== 6) { G.phase = 6; g.emit('phase', 6); d.wait = 0; } d.wait! += dt; d.eye = to(d.eye!, 1, 0.5, dt); d.items = 8; sway(g, { dist: 96, depth: -2.5, amp: 0.2, home: KUN.yaw });
    if (g.rel < 1) { d.fin = -1; if (d.wait! > 14) { d.wait = 4; g.emit('waiting'); } return; } // 它在等。提醒一声，不催
    const was = d.fin! < 0 ? 0 : d.fin!, now = (d.fin = was + g.S.dt / Math.max(0.2, g.s.timeScale)); d.noline = now > 4 ? 1 : 0; void k; // 收尾按真实秒走，不受慢动作影响
    if (now < FIN.end) (g as unknown as { slack: number }).slack = Math.min((g as unknown as { slack: number }).slack, 1);
    for (const w of ['leap', 'rush', 'breach', 'apex', 'wings', 'sky'] as const) if (was < FIN[w] && now >= FIN[w]) g.emit(w);
  },
};
/** 人不动：把船拽回灯塔，钩点跟着平移，再收进扇形里，别绕到岛背后去 */
export const atlas = (): FightModule => fightOf(DEF, (g, dt) => {
  const b = g.boat, f = g.s.fish, S = g.S, d = g.d; if (d.sink! > 0) d.sink = Math.min(1, d.sink! + dt / 9); shift(g, KUN.x - b.x, KUN.z - b.z); S.bvx *= 0.9; S.bvz *= 0.9;
  let dx = f.x - KUN.x, dz = f.z - KUN.z, D = Math.hypot(dx, dz), a = wrapPi(Math.atan2(-dx, -dz) - KUN.yaw), e = 0; if (D < 84) { e = 84 - D; D = 84; g.s.line.out += e; } a = clamp(a, -0.42, 0.42) + KUN.yaw; dx = -Math.sin(a) * D; dz = -Math.cos(a) * D; f.x = KUN.x + dx; f.z = KUN.z + dz;
});
