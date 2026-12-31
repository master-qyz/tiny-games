/** 音效配方表。键为 `名字[:参数…]`，resolve() 解析成可离线渲染的配方。v=相对响度 r=混响量 n=随机变体数。 */
import type { Element } from '../../shared/types';
import { ELEMENTS } from '../../shared/types';
import { getReaction } from '../../shared/data';
import { hashStr } from '../../shared/math';
import { mtof } from './dsp';
import type { Syn } from './synth';
import { EL_NOTE, TEX, pen } from './elements';
import { beastCall } from './voice';

export interface Recipe { d: number; v: number; r: number; n?: number; f(s: Syn): void }
type F = (s: Syn) => void;
const X = (d: number, v: number, r: number, f: F, n = 1): Recipe => ({ d, v, r, f, n });
/** 旋律小句：音高列表 + 间隔 */
const run = (s: Syn, inst: string, ms: number[], t: number, gap: number, v: number, vg = 0) => ms.forEach((m, i) => s.smp(inst, m, t + i * gap, v + vg * i));
const thud = (s: Syn, t: number, f: number, v: number, d = 0.2) => s.tone(t, d, f * 1.9, f * 0.7, v);

/** 固定音效：sim 的 sfx/magic 名、special id、界面音、生活音 */
export const NAMED: Record<string, Recipe> = {
  // ── sim 'sfx' ──
  chest: X(1.6, 0.9, 0.3, s => { s.smp('log', 46, 0, 0.8); s.tone(0.05, 0.4, 88, 150, 0.35, { w: 'sawtooth', to: s.filt('bandpass', 900, 3), vib: [19, 120], a: 0.05 }); s.smp('metal', 74, 0.1, 0.15, 0.1); run(s, 'celesta', [79, 84, 88, 91, 96], 0.34, 0.07, 0.34); s.noise(0.32, 0.8, 0.12, 4000, 8000, { col: 'w', a: 0.3 }); }),
  coin: X(0.7, 0.62, 0.15, s => { for (const [t, m] of [[0, 90], [0.055, 95], [0.12, 93], [0.2, 98]] as const) { s.smp('metal', m, t, 0.4, 0.09); s.smp('box', m + 5, t, 0.3); } }, 3),
  pickup: X(0.4, 0.55, 0.12, s => { s.smp('box', 79, 0, 0.6); s.smp('box', 86, 0.055, 0.6); s.noise(0, 0.07, 0.25, 1800, 3600, { a: 0.02 }); }, 3),
  parry: X(1.4, 1.1, 0.35, s => { s.noise(0, 0.03, 0.9, 3500, 5000, { type: 'highpass', col: 'w', a: 0.001 }); s.smp('metal', 76, 0, 0.8); s.smp('metal', 83, 0.008, 0.55); s.smp('qing', 88, 0, 0.5); thud(s, 0, 90, 0.5); s.tone(0.02, 0.9, 1318, 1318, 0.12, { a: 0.02 }); }),
  roar: X(2.4, 1.35, 0.5, s => beastCall(s, 'verdantstag', 'roar')),
  raider_alert: X(0.9, 0.8, 0.25, s => { s.tone(0, 0.16, 1500, 2350, 0.4, { a: 0.02, vib: [28, 60] }); s.tone(0.2, 0.4, 1650, 2500, 0.45, { a: 0.03, vib: [28, 60] }); s.noise(0, 0.6, 0.12, 2000, 2600, { q: 3 }); s.smp('tang', 0, 0, 0.6); }),
  mimic: X(1.3, 1.1, 0.35, s => { s.smp('log', 40, 0, 0.9); s.smp('log', 47, 0.09, 0.9); const g = s.am(0.1, 1, 24, 0.9, s.drive(4, s.gain(0.4)), 'square'); s.tone(0.12, 0.8, 210, 95, 0.8, { w: 'sawtooth', to: g, a: 0.03 }); s.tone(0.12, 0.8, 223, 88, 0.6, { w: 'sawtooth', to: g, a: 0.03 }); s.many(6, 0.15, 0.6, x => s.smp('metal', s.rr(60, 78), x, 0.16, 0.05)); }),
  unlock: X(1.8, 0.95, 0.4, s => { s.smp('metal', 64, 0, 0.35, 0.07); s.smp('log', 58, 0.02, 0.6); s.smp('metal', 71, 0.13, 0.4, 0.09); run(s, 'zhong', [67, 74, 79], 0.22, 0.1, 0.42); run(s, 'celesta', [86, 91, 98], 0.32, 0.08, 0.24); }),
  search: X(0.75, 0.5, 0.08, s => { s.many(11, 0, 0.6, x => s.noise(x, s.rr(0.03, 0.09), s.rr(0.2, 0.6), s.rr(900, 3200), s.rr(1200, 2600), { a: 0.015, q: 0.9 })); s.smp('log', 60, 0.15, 0.25); s.smp('metal', 80, 0.42, 0.1, 0.05); }, 3),
  reveal: X(0.5, 0.5, 0.15, s => { s.noise(0, 0.12, 0.35, 1400, 3000, { a: 0.04 }); s.smp('box', 81, 0.05, 0.6); }, 2),
  reveal_rare: X(1.1, 0.75, 0.3, s => { s.noise(0, 0.2, 0.3, 1600, 5000, { a: 0.1 }); run(s, 'celesta', [79, 84, 88], 0.08, 0.075, 0.5); s.smp('zhong', 72, 0.24, 0.4); }),
  reveal_epic: X(2.4, 1, 0.5, s => { s.noise(0, 0.35, 0.4, 700, 6000, { a: 0.3 }); thud(s, 0.32, 60, 0.7, 0.5); s.smp('gongbell', 55, 0.32, 0.45); run(s, 'celesta', [79, 84, 86, 91, 96, 98, 103], 0.34, 0.07, 0.42); run(s, 'zhong', [67, 71, 74], 0.36, 0.02, 0.3); s.many(14, 0.7, 1.2, x => s.smp('glass', s.pick([98, 100, 103, 105]), x, 0.08)); }),
  extract_start: X(2, 0.85, 0.5, s => { s.noise(0, 1.5, 0.35, 300, 2600, { a: 1.1, q: 1.6 }); run(s, 'zhong', [62, 69, 74], 0, 0.22, 0.42); s.tone(0, 1.8, 146.8, 293.7, 0.2, { a: 1, w: 'strings' }); s.smp('gongbell', 50, 0, 0.35); }),
  dream_tide: X(3.2, 0.95, 0.6, s => { for (const [m, d] of [[69, 0], [70.3, 0.1], [76, 0.3], [81.2, 0.5]] as const) s.tone(d, 2.6, mtof(m), mtof(m - 3), 0.2, { a: 1, vib: [4.4, 45] }); s.noise(0, 3, 0.4, 260, 1500, { f2: 300, a: 1.4, q: 1.5 }); s.many(9, 0.3, 2, (x, i) => s.smp('box', pen(9 - i, 72) + (i % 2 ? 0.4 : 0), x, 0.16)); }),
  realm_shrink: X(3, 0.95, 0.5, s => { s.smp('luo', 0, 0, 0.7); s.smp('taiko', 0, 0, 0.8); s.smp('taiko', -2, 0.55, 0.6); s.tone(0.1, 2.6, 110, 87, 0.3, { w: 'strings', a: 1 }); s.noise(0.2, 2.6, 0.35, 260, 1300, { f2: 260, a: 1.2, q: 1.4 }); }),
  realm_collapse: X(3.8, 1.15, 0.5, s => { s.smp('luo', -3, 0, 0.9); for (const [t, v] of [[0, 1], [0.4, 0.6], [0.6, 0.7], [0.8, 1], [1.4, 1]] as const) s.smp('taiko', -3, t, v * 0.8); TEX.rock.hit(s, 0.8, 0.6, 1); s.noise(0, 3.6, 0.9, 95, 55, { type: 'lowpass', col: 'b', a: 0.8, hold: 1 }); for (const m of [45, 46, 52]) s.tone(0.2, 3.2, mtof(m), mtof(m - 1), 0.16, { w: 'sawtooth', a: 1, to: s.filt('lowpass', 500) }); }),
  victory: X(4.8, 1.15, 0.5, s => { s.smp('luo', 2, 0, 0.45); s.smp('taiko', 0, 0, 0.8); for (const t of [0.18, 0.36, 0.54]) s.smp('tang', 0, t, 0.5); const L: [number, number, number][] = [[67, 0, 0.18], [72, 0.18, 0.18], [74, 0.36, 0.18], [79, 0.54, 0.7], [76, 1.26, 0.18], [79, 1.44, 0.18], [84, 1.62, 2.1]]; for (const [m, t, d] of L) { s.tone(t, d + 0.25, mtof(m), mtof(m), 0.32, { w: 'horn', a: 0.03, hold: d * 0.7, vib: [5, 12] }); s.tone(t, d + 0.25, mtof(m - 12), mtof(m - 12), 0.2, { w: 'horn', a: 0.03, hold: d * 0.7 }); s.smp('zheng', m, t, 0.35); } for (const m of [60, 64, 67, 72]) s.smp('zhong', m, 1.62, 0.3); s.smp('taiko', 0, 1.62, 0.8); s.smp('cym', 0, 1.62, 0.35); run(s, 'zheng', [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88], 1.75, 0.055, 0.22); }),
  defeat: X(4, 0.95, 0.6, s => { s.smp('gongbell', 45, 0, 0.6); run(s, 'qin', [64, 62, 57, 52], 0.1, 0.42, 0.5); for (const m of [45, 52, 57, 60]) s.tone(0.2, 3.4, mtof(m), mtof(m), 0.12, { w: 'strings', a: 1.2 }); s.noise(0, 3, 0.16, 600, 220, { a: 0.8 }); }),
  thunder: X(3.6, 1.35, 0.4, s => { TEX.thunder.hit(s, 0, 1, 1); s.noise(0.05, 3.3, 1.5, 420, 60, { type: 'lowpass', col: 'b', a: 0.04, hold: 0.3 }); s.many(7, 0.25, 2, x => s.noise(x, s.rr(0.25, 0.6), s.rr(0.4, 1), s.rr(140, 320), 70, { type: 'lowpass', col: 'b', a: 0.05 }), 1.3); }, 2),
  rockfall: X(1.8, 1.2, 0.3, s => { TEX.rock.hit(s, 0, 1, 1); s.many(6, 0.12, 0.9, x => { s.smp('log', s.rr(36, 48), x, s.rr(0.2, 0.5)); s.grit(x, s.rr(400, 1200), 0.5, 0.03); }, 1.4); }, 2),
  blast: X(1.4, 1.15, 0.35, s => { TEX.fire.hit(s, 0, 0.9, 1); thud(s, 0, 62, 0.8, 0.6); }, 2),
  power_on: X(1, 0.6, 0.15, s => { s.smp('metal', 60, 0, 0.35, 0.05); s.tone(0.03, 0.8, 55, 220, 0.35, { w: 'sawtooth', to: s.filt('lowpass', 900), a: 0.3 }); s.tone(0.03, 0.8, 110, 440, 0.2, { a: 0.4 }); s.smp('box', 84, 0.42, 0.35); }),
  power_off: X(1, 0.55, 0.15, s => { s.tone(0, 0.85, 220, 41, 0.45, { w: 'sawtooth', to: s.filt('lowpass', 800), a: 0.01 }); s.tone(0, 0.8, 440, 82, 0.22); s.smp('log', 48, 0.02, 0.4); }),
  door_open: X(0.8, 0.6, 0.15, s => { s.smp('metal', 78, 0, 0.18, 0.04); s.smp('log', 57, 0.01, 0.5); const f = s.filt('bandpass', 820, 5); s.tone(0.06, 0.5, 62, 118, 0.7, { w: 'sawtooth', to: f, a: 0.08, vib: [17, 160] }); s.noise(0.08, 0.5, 0.14, 400, 900, { a: 0.15 }); }, 2),
  door_close: X(0.7, 0.65, 0.15, s => { s.tone(0, 0.26, 112, 70, 0.4, { w: 'sawtooth', to: s.filt('bandpass', 760, 5), a: 0.05, vib: [15, 150] }); s.smp('log', 45, 0.26, 0.9); thud(s, 0.26, 70, 0.7); s.smp('metal', 74, 0.31, 0.15, 0.04); }, 2),
  drink: X(0.95, 0.6, 0.05, s => { for (let i = 0; i < 3; i++) { const t = i * 0.24; s.tone(t, 0.13, 240, 480 + i * 60, 0.5, { a: 0.02 }); s.tone(t + 0.05, 0.09, 420, 260, 0.3); s.noise(t, 0.12, 0.25, 700, 1500, { q: 2, a: 0.02 }); } s.smp('glass', 91, 0.74, 0.16); }, 2),
  eat: X(0.8, 0.6, 0.03, s => { for (let i = 0; i < 3; i++) s.many(7, i * 0.2, 0.1, x => s.grit(x, s.rr(900, 2800), s.rr(0.3, 0.9), s.rr(0.006, 0.02))); s.tone(0.66, 0.1, 190, 120, 0.35); }, 3),
  // ── sim 'magic' / special ──
  gather: X(0.45, 0.5, 0.1, s => { s.noise(0, 0.14, 0.4, 1200, 2800, { a: 0.03 }); s.smp('ruan', 74, 0.02, 0.6); s.smp('box', 86, 0.07, 0.3); }, 3),
  plant: X(0.6, 0.5, 0.1, s => { s.many(9, 0, 0.18, x => s.grit(x, s.rr(500, 1500), s.rr(0.3, 0.7), 0.02)); thud(s, 0.02, 80, 0.4, 0.12); s.tone(0.18, 0.22, 420, 980, 0.3, { a: 0.03 }); s.smp('ruan', 79, 0.22, 0.45); }, 3),
  till: X(0.5, 0.65, 0.05, s => { thud(s, 0, 75, 0.7, 0.16); s.many(20, 0, 0.32, x => s.grit(x, s.rr(350, 1400), s.rr(0.3, 0.9), s.rr(0.012, 0.03)), 1.3); }, 3),
  water: X(1, 0.5, 0.1, s => TEX.water.hold(s, 0, 0.9, 0.8), 2),
  build: X(0.75, 0.85, 0.12, s => { for (const [t, m, v] of [[0, 50, 1], [0.13, 57, 0.7], [0.24, 53, 0.9]] as const) { s.smp('log', m, t, v); thud(s, t, 80, v * 0.5, 0.12); } s.many(8, 0, 0.35, x => s.grit(x, 1600, 0.25, 0.01)); s.smp('ruan', 67, 0.26, 0.35); }, 2),
  demolish: X(0.95, 0.85, 0.12, s => { thud(s, 0, 60, 0.8, 0.3); s.many(9, 0, 0.5, x => s.smp('log', s.rr(42, 62), x, s.rr(0.25, 0.7)), 1.5); s.many(24, 0, 0.7, x => s.grit(x, s.rr(500, 2600), s.rr(0.2, 0.7), s.rr(0.008, 0.03)), 1.5); }, 2),
  upgrade: X(1.5, 0.85, 0.35, s => { s.noise(0, 0.5, 0.3, 700, 4200, { a: 0.4 }); run(s, 'zheng', [67, 69, 72, 74, 79], 0, 0.065, 0.42); run(s, 'celesta', [84, 86, 91], 0.32, 0.07, 0.34); s.smp('zhong', 67, 0.32, 0.4); }),
  harvest: X(0.7, 0.65, 0.12, s => { s.noise(0, 0.12, 0.5, 2200, 5200, { col: 'w', a: 0.03 }); s.many(9, 0.02, 0.24, x => s.noise(x, 0.025, 0.35, 3500, 2600, { col: 'w' })); run(s, 'ruan', [72, 76, 79], 0.06, 0.06, 0.5); }, 3),
  portal: X(1.7, 0.9, 0.5, s => { s.noise(0, 1.1, 0.6, 240, 3400, { f2: 500, a: 0.5, q: 2.6 }); s.tone(0, 0.9, 110, 440, 0.25, { a: 0.5, vib: [9, 60] }); s.tone(0.05, 1, 165, 662, 0.2, { a: 0.5, vib: [7, 60] }); thud(s, 0.62, 58, 0.55, 0.4); run(s, 'glass', [79, 86, 91], 0.6, 0.06, 0.24); }, 2),
  shatter: X(1.1, 1, 0.3, s => { TEX.ice.hit(s, 0, 1, 1); s.many(12, 0.05, 0.55, x => s.smp('glass', s.rr(84, 104), x, s.rr(0.08, 0.24), 0.25), 1.6); }, 3),
  rebirth: X(2.6, 1.15, 0.5, s => { TEX.fire.hold(s, 0, 1.6, 0.7); s.noise(0, 1, 0.5, 300, 3600, { a: 0.8 }); thud(s, 0.7, 60, 0.8, 0.5); run(s, 'celesta', [72, 76, 79, 84, 88, 91, 96], 0.65, 0.07, 0.4); beastCall(s, 'phoenixling', 'happy', 0.75, 0.6); }),
  devour: X(1, 0.95, 0.2, s => { s.noise(0, 0.32, 0.8, 1500, 180, { a: 0.2, q: 1.4 }); s.tone(0.28, 0.22, 230, 58, 0.9, { a: 0.01 }); s.tone(0.42, 0.16, 90, 190, 0.6); s.bub(0.55, 180, 0.5, 0.12); }, 2),
  souls: X(1.7, 0.75, 0.55, s => { for (let i = 0; i < 5; i++) { const f = mtof(pen(i + 4, 57)); s.tone(i * 0.13, 0.95, f, f * 1.12, 0.24, { a: 0.3, vib: [5.5, 40] }); s.noise(i * 0.13, 0.6, 0.12, f * 2, f * 3, { q: 7, a: 0.3 }); } s.smp('bowl', 57, 0.75, 0.3); }),
  decoyBurst: X(0.9, 0.7, 0.35, s => { s.noise(0, 0.3, 0.7, 900, 3200, { a: 0.01 }); s.tone(0, 0.2, 620, 180, 0.35); run(s, 'glass', [91, 86, 81], 0.03, 0.05, 0.25); }),
  dreamBurst: X(1.7, 0.95, 0.5, s => { s.noise(0, 0.26, 0.4, 500, 5200, { a: 0.24 }); TEX.shadow.hit(s, 0.24, 0.7, 0.6); run(s, 'box', [96, 91, 87, 84, 79], 0.24, 0.05, 0.4); s.smp('glass', 82, 0.25, 0.3); }),
  cleanse: X(1.4, 0.75, 0.5, s => { s.noise(0, 0.9, 0.24, 2400, 8200, { a: 0.3, col: 'w' }); run(s, 'qing', [79, 86, 91], 0, 0.09, 0.45); TEX.water.whoosh(s, 0, 0.5, 0.3); }),
  reset: X(0.9, 0.7, 0.3, s => { for (let i = 0; i < 6; i++) s.smp('tick', 4 - i, i * (0.085 - i * 0.009), 0.6); s.tone(0, 0.4, 330, 990, 0.25, { a: 0.3 }); s.smp('celesta', 91, 0.37, 0.5); s.smp('celesta', 98, 0.41, 0.4); }),
  coins: X(1, 0.7, 0.2, s => s.many(11, 0, 0.65, x => { const m = s.pick([88, 90, 93, 95, 98]); s.smp('metal', m, x, s.rr(0.15, 0.4), 0.07); s.smp('box', m + 5, x, 0.2); }), 2),
  absorb: X(1, 0.75, 0.3, s => { s.noise(0, 0.6, 0.6, 3000, 320, { a: 0.4, q: 2 }); s.tone(0, 0.6, 880, 165, 0.35, { a: 0.35 }); s.smp('bowl', 62, 0.5, 0.45); }),
  link: X(1.2, 0.65, 0.4, s => { s.tone(0, 0.9, mtof(64), mtof(64), 0.2, { a: 0.2, w: 'glassy' }); s.tone(0.12, 0.9, mtof(71), mtof(71), 0.2, { a: 0.2, w: 'glassy' }); run(s, 'zheng', [76, 83, 88], 0.05, 0.11, 0.4); }),
  burrowEnd: X(1.1, 1, 0.2, s => { TEX.rock.hit(s, 0, 1, 0.8); s.noise(0, 0.5, 0.4, 700, 1700, { a: 0.02 }); }),
  burrow: X(1, 0.8, 0.1, s => { TEX.rock.whoosh(s, 0, 0.8, 0.9); s.many(16, 0, 0.7, x => s.grit(x, s.rr(300, 1100), s.rr(0.3, 0.8), 0.03)); }),
  heal: X(1.3, 0.65, 0.4, s => { run(s, 'celesta', [76, 79, 84, 88], 0, 0.085, 0.36); s.tone(0, 0.9, mtof(64), mtof(67), 0.14, { a: 0.3, w: 'glassy' }); s.noise(0, 0.8, 0.12, 2200, 6000, { a: 0.4, col: 'w' }); TEX.water.whoosh(s, 0.05, 0.35, 0.2); }, 2),
  healtick: X(0.5, 0.36, 0.3, s => { s.smp('celesta', s.pick([84, 86, 88, 91]), 0, 0.5); s.noise(0, 0.25, 0.1, 3000, 6000, { a: 0.08, col: 'w' }); }, 4),
  revive: X(2.4, 1, 0.55, s => { s.noise(0, 1.1, 0.4, 400, 5200, { a: 0.9 }); for (const m of [60, 67, 72, 76]) s.tone(0.1, 2, mtof(m), mtof(m), 0.13, { w: 'strings', a: 0.8 }); run(s, 'zheng', [60, 64, 67, 72, 76, 79, 84], 0.3, 0.075, 0.38); s.smp('zhong', 72, 0.95, 0.45); }),
  feed: X(0.7, 0.55, 0.1, s => { s.many(6, 0, 0.12, x => s.grit(x, s.rr(900, 2300), 0.5, 0.012)); run(s, 'box', [84, 88], 0.2, 0.08, 0.5); }, 2),
  love: X(1.2, 0.6, 0.35, s => { run(s, 'box', [79, 84, 88, 86, 91], 0, 0.1, 0.42); s.tone(0, 0.8, mtof(67), mtof(72), 0.12, { a: 0.3, vib: [5, 30] }); }),
  hatch: X(1.7, 0.9, 0.3, s => { for (const t of [0, 0.17, 0.3]) { s.smp('log', 78, t, 0.6); s.many(5, t, 0.05, x => s.grit(x, 3200, 0.5, 0.007)); } s.noise(0.42, 0.18, 0.5, 2500, 5000, { col: 'w' }); s.tone(0.52, 0.14, 1100, 1900, 0.35, { a: 0.02 }); s.tone(0.7, 0.16, 1300, 2200, 0.35, { a: 0.02 }); run(s, 'celesta', [84, 88, 91, 96], 0.55, 0.08, 0.34); }),
  produce: X(0.6, 0.5, 0.15, s => { s.bub(0, 420, 0.5, 0.1); s.smp('ruan', 76, 0.06, 0.5); s.smp('box', 88, 0.12, 0.35); }, 2),
  warm: X(0.9, 0.5, 0.15, s => { TEX.fire.whoosh(s, 0, 0.7, 0.8); s.smp('ruan', 69, 0.1, 0.35); }, 2),
  work: X(0.6, 0.32, 0.12, s => { s.smp('log', 64, 0, 0.5); s.smp('ruan', s.pick([67, 69, 72]), 0.05, 0.4); }, 3),
  extract: X(2.6, 0.85, 0.55, s => { s.noise(0, 2.2, 0.35, 260, 3000, { a: 1.8, q: 1.5 }); run(s, 'zhong', [62, 67, 69, 74], 0, 0.4, 0.34); s.tone(0, 2.4, 146.8, 440, 0.16, { a: 1.9, w: 'strings' }); }),
  taunt: X(1, 1, 0.3, s => { s.smp('tang', -3, 0, 0.8); s.smp('tang', 0, 0.12, 0.6); s.tone(0.05, 0.6, 180, 240, 0.4, { w: 'horn', a: 0.05, vib: [8, 40] }); }),
  rewind: X(1.6, 0.85, 0.4, s => { for (let i = 0; i < 9; i++) s.smp('tick', i * 0.7, i * (0.17 - i * 0.012), 0.5); s.noise(0, 1.1, 0.5, 4200, 300, { a: 0.9, q: 1.6 }); s.tone(0, 1.1, 1318, 220, 0.25, { a: 0.8 }); s.smp('bowl', 69, 1.05, 0.4); }),
  mimicry: X(1, 0.7, 0.4, s => { run(s, 'glass', [84, 91, 88, 96], 0, 0.06, 0.4); run(s, 'glass', [96, 88, 91, 84], 0.3, 0.06, 0.25); s.noise(0, 0.6, 0.18, 3000, 7000, { col: 'w', a: 0.3 }); }),
  stance: X(0.8, 0.8, 0.25, s => { s.smp('metal', 66, 0, 0.45); s.noise(0, 0.2, 0.4, 900, 4200, { a: 0.12 }); s.smp('zhong', 62, 0.05, 0.4); }),
  decoy: X(0.8, 0.65, 0.35, s => { s.noise(0, 0.35, 0.6, 500, 2400, { a: 0.04 }); s.tone(0, 0.3, 240, 720, 0.3, { a: 0.05 }); s.smp('glass', 86, 0.12, 0.3); }),
  timestop: X(2.6, 1.05, 0.5, s => { s.tone(0, 1.1, 520, 42, 0.55, { a: 0.01 }); s.noise(0, 1.1, 0.6, 4200, 110, { type: 'lowpass', a: 0.01 }); for (let i = 0; i < 5; i++) s.smp('tick', -4, 0.3 + i * (0.2 + i * 0.09), 0.8 - i * 0.1); s.smp('gongbell', 43, 0.05, 0.5); }),
  bubble: X(0.9, 0.65, 0.25, s => { s.tone(0, 0.45, 210, 760, 0.45, { a: 0.1, vib: [11, 70] }); s.many(7, 0.05, 0.6, x => s.bub(x, s.rr(420, 1100), 0.3)); }, 2),
  magnet: X(1.3, 0.8, 0.2, s => { const g = s.am(0, 1.3, 17, 0.8, s.filt('lowpass', 1200)); s.tone(0, 1.1, 62, 196, 0.6, { w: 'sawtooth', to: g, a: 0.6 }); s.tone(0, 1.1, 93, 294, 0.3, { w: 'square', to: g, a: 0.6 }); s.many(6, 0.4, 0.7, x => s.smp('metal', s.rr(60, 80), x, 0.2, 0.06)); }),
  overclock: X(1.5, 0.8, 0.2, s => { s.tone(0, 1.2, 70, 560, 0.35, { w: 'sawtooth', to: s.filt('lowpass', 1500), a: 0.8 }); let t = 0; for (let i = 0; i < 15; i++) { s.smp('tick', i * 0.4, t, 0.5); s.smp('log', 60 + i, t, 0.2); t += 0.13 * 0.88 ** i + 0.02; } s.smp('box', 91, 1.1, 0.4); }),
  dream: X(2.4, 0.75, 0.6, s => { run(s, 'box', [91, 88, 84, 86, 79], 0, 0.22, 0.42); s.tone(0, 2, mtof(60), mtof(59), 0.14, { a: 0.8, vib: [3.5, 30] }); s.tone(0, 2, mtof(67.2), mtof(66), 0.12, { a: 0.8, vib: [3.1, 30] }); s.noise(0, 2, 0.16, 500, 1300, { a: 1, f2: 400 }); }),
  scan: X(1.7, 0.7, 0.55, s => { s.tone(0, 1.2, 1480, 1400, 0.4, { a: 0.004 }); s.tone(0.42, 0.9, 1480, 1400, 0.16, { a: 0.004 }); s.noise(0, 0.9, 0.24, 700, 4800, { a: 0.35, q: 3 }); s.smp('glass', 90, 0, 0.3); }),
  sow: X(0.9, 0.55, 0.12, s => { s.many(26, 0, 0.6, x => s.grit(x, s.rr(1800, 4600), s.rr(0.2, 0.6), 0.006)); run(s, 'ruan', [72, 74, 79], 0.2, 0.09, 0.4); }, 2),
  sprout: X(0.95, 0.6, 0.2, s => { s.tone(0, 0.4, 170, 720, 0.4, { a: 0.1 }); s.many(9, 0.1, 0.4, x => s.noise(x, 0.03, 0.35, 3400, 2400, { col: 'w' })); run(s, 'ruan', [67, 72, 76, 79], 0.1, 0.09, 0.45); }, 2),
  weather: X(2.4, 0.9, 0.6, s => { s.noise(0, 2.1, 0.6, 260, 2100, { f2: 420, a: 1, q: 1.4 }); s.smp('gongbell', 48, 0, 0.5); s.noise(0.5, 1.7, 0.7, 180, 70, { type: 'lowpass', col: 'b', a: 0.2 }); run(s, 'zhong', [60, 67, 74], 0.2, 0.25, 0.3); }),
  coinrain: X(1.3, 0.75, 0.2, s => s.many(18, 0, 0.95, x => { const m = s.pick([86, 88, 90, 93, 95, 98]); s.smp('metal', m, x, s.rr(0.12, 0.4), 0.08); s.smp('box', m + 5, x, 0.16); })),
  swap: X(0.8, 0.75, 0.3, s => { s.noise(0, 0.25, 0.6, 400, 4200, { a: 0.18, q: 2 }); s.noise(0.24, 0.25, 0.6, 4200, 400, { a: 0.01, q: 2 }); s.tone(0, 0.24, 330, 990, 0.3, { a: 0.1 }); s.tone(0.24, 0.24, 990, 330, 0.3); }),
  // ── 捕捉 / 成长 / 幻化 ──
  cap_throw: X(0.6, 0.6, 0.12, s => { s.noise(0, 0.32, 0.7, 700, 2600, { f2: 1100, a: 0.08, q: 1.5 }); s.many(9, 0, 0.35, (x, i) => s.noise(x, 0.018, 0.4, 2800 - i * 90, 2200, { col: 'w' })); s.smp('box', 84, 0.02, 0.25); }, 2),
  cap_fail: X(1.1, 0.75, 0.25, s => { s.many(10, 0, 0.12, x => s.grit(x, s.rr(1800, 4200), 0.7, 0.012)); s.noise(0, 0.25, 0.5, 2600, 700); run(s, 'zheng', [74, 69, 65, 60], 0.05, 0.1, 0.42); s.tone(0.05, 0.5, 380, 140, 0.25); }),
  cap_ok: X(3, 1.05, 0.45, s => { s.smp('taiko', 4, 0, 0.55); s.noise(0, 0.5, 0.35, 900, 6000, { a: 0.35 }); run(s, 'zheng', [60, 64, 67, 72, 76, 79, 84], 0, 0.06, 0.42); run(s, 'celesta', [84, 88, 91, 96, 100], 0.42, 0.08, 0.4); for (const m of [60, 67, 72, 76]) { s.smp('zhong', m, 0.44, 0.24); s.tone(0.4, 2.2, mtof(m), mtof(m), 0.09, { w: 'strings', a: 0.4 }); } s.smp('gongbell', 48, 0.44, 0.3); }),
  level: X(2.8, 1, 0.45, s => { s.smp('taiko', 2, 0, 0.5); run(s, 'zheng', [62, 64, 67, 69, 74, 76, 79, 81, 86], 0, 0.045, 0.4); for (const [m, t] of [[74, 0.45], [81, 0.6], [86, 0.75]] as const) { s.smp('celesta', m + 12, t, 0.36); s.smp('zhong', m, t, 0.3); s.tone(t, 0.9, mtof(m), mtof(m), 0.16, { w: 'horn', a: 0.03 }); } for (const m of [50, 57, 62, 66]) s.tone(0.4, 2, mtof(m), mtof(m), 0.1, { w: 'strings', a: 0.3 }); s.many(10, 0.9, 1, x => s.smp('glass', s.pick([98, 102, 105, 93]), x, 0.08)); }),
  morph_off: X(0.8, 0.55, 0.3, s => { s.noise(0, 0.55, 0.5, 2600, 420, { a: 0.03, q: 1.3 }); run(s, 'glass', [91, 86, 79], 0, 0.07, 0.25); }),
  ultseg: X(.46, .38, .25, s => { s.tone(0, .24, 1380, 1440, .38, { w: 'glassy' }); s.tone(.01, .31, 2750, 2750, .08); }),
  ultwave: X(.44, .61, .15, s => { s.noise(0, .36, .74, 630, 4200, { a: .074, f2: 300 }); s.tone(.036, .25, 340, 64, .27); }, 3),
  ultpin: X(.65, .77, .23, s => { s.noise(0, .13, .52, 5400, 380, { a: .003 }); s.tone(0, .09, 228, 52, .5); for (const f of [930, 2190, 3720]) s.tone(.008, .55, f * 1.15, f, .13, { a: .001 }); }),
  ultbrace: X(1.6, 1.14, .48, s => { s.noise(0, .24, .58, 220, 2200, { a: .19 }); s.tone(.24, .46, 148, 39, .9); for (const f of [196, 396, 539, 1044, 1887]) s.tone(.24, 1.28, f * 1.022, f, .34, { a: .002 }); }),
  ultbloom: X(1.3, .98, .5, s => { s.noise(0, .81, .36, 440, 4850, { a: .29 }); for (let i = 0; i < 6; i++) s.tone(.058 * i, .81, 385 + i * 127, 528 + 142 * i, .18, { w: 'glassy', a: .04 }); }),
  ultpack: X(1.12, 1.06, .32, s => { for (const t of [0, .092, .184]) { s.noise(t, .42, .78, 630, 5700, { a: .27 }); s.tone(t, .34, 380, 1570 - t * 3200, .23); } s.noise(.54, .42, .81, 2100, 108, { col: 'b' }); }),
  ultfield: X(1.26, 1.13, .34, s => { s.noise(0, .47, .88, 180, 3600, { a: .39 }); s.tone(.43, .7, 162, 26, 1.1); s.noise(.43, .78, 1, 4600, 73, { col: 'b' }); }),
  ultbeat: X(.64, 1.16, .18, s => { s.smp('taiko', -2, 0, .94); s.tone(0, .46, 151, 49, .91); s.noise(0, .125, .68, 2800, 300, { a: .002 }); }),
  ultshadow: X(1.08, 1, .41, s => { s.noise(0, .56, .83, 3600, 126, { a: .14 }); s.tone(.05, .48, 906, 112, .38, { w: 'glassy' }); s.noise(.36, .47, .77, 135, 4400, { a: .24 }); s.tone(.61, .38, 320, 274, .27); }),
  ultnine: X(1.17, 1.18, .37, s => { s.noise(0, .36, .7, 300, 5500, { a: .25 }); s.tone(.08, .27, 260, 1390, .24, { w: 'glassy', a: .18 }); s.tone(.35, .55, 188, 29, 1.1); s.noise(.35, .58, .97, 2600, 90, { col: 'b', a: .002 }); s.smp('taiko', -6, .35, .87); }),
  ultmark: X(1.35, 1.12, .42, s => { s.noise(0, .27, .75, 550, 4300, { a: .22 }); for (const t of [0, .044, .13, .29]) { s.noise(t, .14, .74, 6700, 350, { a: .001, col: 'w' }); s.tone(t, .36, 139, 30, .65); } s.noise(.01, 1, .9, 420, 55, { type: 'lowpass', col: 'b' }); }),
  ultrecall: X(1.32, 1.04, .47, s => { for (const t of [0, .075, .16]) s.noise(t, .45, .53, 250, 4800, { a: .32 }); s.smp('metal', 77, .56, .64); for (const f of [670, 1530, 2760]) s.tone(.56, .73, f * 1.02, f, .2, { a: .002 }); s.tone(.56, .19, 300, 65, .53); }),
  ult_ready: X(1.5, 0.7, 0.45, s => { run(s, 'qing', [74, 81, 86], 0, 0.1, 0.5); s.tone(0.05, 1.1, mtof(62), mtof(69), 0.18, { a: 0.35, w: 'glassy' }); s.noise(0, 0.6, 0.2, 1800, 6400, { a: 0.4, col: 'w' }); }),
  ult_off: X(1.7, 0.85, 0.5, s => { s.noise(0, 1.3, 0.6, 3000, 180, { a: 0.05 }); s.tone(0, 1.2, 330, 70, 0.4); run(s, 'zhong', [74, 67, 62], 0, 0.14, 0.32); }),
  // ── 单位 ──
  hurt: X(0.45, 1, 0.08, s => { s.tone(0, 0.2, 190, 62, 1); s.noise(0, 0.13, 0.7, 1300, 280, { a: 0.002 }); s.smp('log', 41, 0, 0.5); }, 3),
  hit: X(0.24, 0.62, 0.05, s => { s.tone(0, 0.12, 240, 85, 0.8); s.noise(0, 0.07, 0.8, 2300, 700, { a: 0.001 }); s.smp('log', s.rr(50, 56), 0, 0.35); }, 4),
  crit: X(0.65, 1.05, 0.15, s => { s.tone(0, 0.24, 260, 48, 1); s.noise(0, 0.05, 1, 3200, 2000, { type: 'highpass', col: 'w', a: 0.001 }); s.noise(0, 0.18, 0.8, 1700, 240, { type: 'lowpass' }); s.smp('metal', s.rr(79, 82), 0.004, 0.3, 0.12); s.smp('qing', 86, 0.01, 0.22); }, 3),
  miss: X(0.3, 0.35, 0.05, s => s.noise(0, 0.22, 0.6, 900, 2600, { a: 0.08, q: 2 }), 2),
  die: X(1.1, 0.7, 0.3, s => { s.noise(0, 0.6, 0.6, 1100, 260, { a: 0.03 }); s.tone(0, 0.5, 260, 70, 0.4); run(s, 'glass', [84, 79, 74, 67], 0.06, 0.08, 0.18); s.many(6, 0.1, 0.5, x => s.bub(x, s.rr(500, 1100), 0.12)); }, 2),
  warn: X(0.5, 0.42, 0.1, s => { s.tone(0, 0.34, 294, 392, 0.4, { a: 0.12, w: 'triangle' }); s.tone(0, 0.34, 311, 415, 0.25, { a: 0.12, w: 'triangle' }); }),
  mark: X(0.9, 0.7, 0.3, s => { s.smp('qing', 86, 0, 0.6); s.smp('qing', 93, 0.1, 0.5); }),
  emote: X(0.5, 0.45, 0.15, s => { s.smp('box', 84, 0, 0.6); s.smp('box', 89, 0.07, 0.6); }, 2),
  revealmark: X(1, 0.4, 0.4, s => { s.smp('glass', 93, 0, 0.4); s.smp('glass', 98, 0.06, 0.3); }),
  // ── 动作 ──
  jump: X(0.3, 0.4, 0.03, s => { s.noise(0, 0.2, 0.6, 420, 1300, { a: 0.05, q: 1.2 }); s.noise(0, 0.05, 0.5, 1500, 900); }, 2),
  land: X(0.35, 0.6, 0.05, s => { thud(s, 0, 62, 0.8, 0.16); s.noise(0, 0.12, 0.7, 900, 260, { a: 0.003 }); }, 2),
  dodge: X(0.45, 0.65, 0.08, s => { s.noise(0, 0.32, 0.9, 380, 1900, { f2: 600, a: 0.08, q: 1.4 }); s.many(5, 0, 0.18, x => s.noise(x, 0.04, 0.3, 2400, 1500, { col: 'w' })); }, 3),
  splash: X(0.9, 0.7, 0.1, s => TEX.water.hit(s, 0, 0.9, 0.4), 3),
  swim: X(0.6, 0.45, 0.06, s => { s.noise(0, 0.45, 0.7, 420, 1300, { f2: 500, a: 0.15, q: 1 }); s.many(5, 0.1, 0.35, x => s.bub(x, s.rr(350, 900), 0.22)); }, 3),
  // ── 环境单发 ──
  amb_bird: X(1.5, 0.5, 0.45, s => { const n = 2 + Math.floor(s.R() * 4), b = s.rr(2300, 3900); for (let i = 0; i < n; i++) { const t = i * s.rr(0.13, 0.24), f = b * s.rr(0.86, 1.2); s.tone(t, s.rr(0.06, 0.14), f, f * s.pick([0.7, 1.35, 1.5, 0.85]), 0.4, { a: 0.015, vib: s.R() < 0.4 ? [38, 90] : undefined }); } }, 8),
  amb_cuckoo: X(1.1, 0.5, 0.6, s => { s.tone(0, 0.24, 784, 770, 0.5, { a: 0.03, w: 'xiao' }); s.tone(0.38, 0.4, 622, 612, 0.5, { a: 0.03, w: 'xiao' }); }),
  amb_gull: X(1.6, 0.5, 0.5, s => { const f = s.filt('bandpass', 1900, 1.2); for (let i = 0; i < 3; i++) s.tone(i * 0.36, 0.32, 1250 + i * 60, 820, 0.7, { w: 'sawtooth', a: 0.05, to: f, vib: [13, 45] }); }, 3),
  amb_owl: X(2, 0.5, 0.65, s => { s.tone(0, 0.2, 392, 380, 0.5, { a: 0.04, w: 'xun' }); s.tone(0.34, 0.14, 392, 385, 0.35, { a: 0.03, w: 'xun' }); s.tone(0.62, 0.7, 400, 350, 0.55, { a: 0.08, w: 'xun', vib: [7, 20] }); }, 2),
  amb_wolf: X(3.4, 0.45, 0.8, s => beastCall(s, 'bonewolf', 'call')),
  amb_vulture: X(1.8, 0.4, 0.6, s => beastCall(s, 'ashvulture', 'call')),
  amb_whale: X(4.4, 0.55, 0.8, s => beastCall(s, 'leviakun', 'call')),
  amb_chime: X(2.6, 0.45, 0.6, s => { const n = 2 + Math.floor(s.R() * 4); for (let i = 0; i < n; i++) s.smp('qing', pen(Math.floor(s.R() * 9), 79), i * s.rr(0.1, 0.35), s.rr(0.2, 0.5)); }, 6),
  amb_dewbell: X(1.6, 0.4, 0.6, s => { s.many(5, 0, 0.8, x => s.smp('celesta', pen(Math.floor(s.R() * 9), 84), x, s.rr(0.15, 0.4))); }, 6),
  amb_thunder: X(4.6, 0.8, 0.6, s => { s.noise(0, 4.2, 1.2, 220, 45, { type: 'lowpass', col: 'b', a: 0.3, hold: 0.4 }); s.many(6, 0.2, 2.6, x => s.noise(x, s.rr(0.4, 0.9), s.rr(0.4, 1), s.rr(110, 210), 50, { type: 'lowpass', col: 'b', a: 0.12 })); }, 3),
  amb_rumble: X(3.6, 0.7, 0.4, s => { s.noise(0, 3.4, 1.4, 90, 48, { type: 'lowpass', col: 'b', a: 1 }); s.many(8, 0.5, 2, x => s.grit(x, s.rr(200, 600), 0.18, 0.05)); }, 2),
  amb_icecrack: X(1.7, 0.45, 0.7, s => { s.tone(0, 0.5, 2400, 190, 0.4, { a: 0.001 }); s.many(9, 0, 0.3, x => s.grit(x, s.rr(1500, 4000), 0.5, 0.006), 1.6); s.tone(0.05, 0.9, 620, 90, 0.2); }, 3),
  amb_steam: X(1.8, 0.35, 0.3, s => { s.noise(0, 1.5, 0.6, 4200, 2600, { col: 'w', a: 0.08, hold: 0.5 }); s.smp('metal', 55, 1.4, 0.2, 0.2); }, 2),
  amb_clank: X(1.6, 0.4, 0.6, s => { s.smp('metal', s.rr(45, 58), 0, 0.6); s.smp('log', 40, 0, 0.6); if (s.R() < 0.6) s.smp('metal', s.rr(50, 62), 0.3, 0.35); }, 4),
  amb_bell: X(5.4, 0.5, 0.8, s => { s.smp('gongbell', s.pick([42, 45, 47]), 0, 0.8); }, 2),
  amb_wail: X(3.4, 0.4, 0.85, s => { const f = s.rr(330, 520); s.tone(0, 2.8, f, f * 0.72, 0.4, { a: 1, vib: [5.2, 38], w: 'xun' }); s.noise(0, 2.6, 0.2, f * 2, f * 1.4, { q: 8, a: 1 }); }, 4),
  amb_groan: X(3.2, 0.7, 0.5, s => { const f = s.filt('lowpass', 330, 2); s.tone(0, 2.8, 48, 34, 0.8, { w: 'sawtooth', to: f, a: 0.9, vib: [6, 60] }); s.tone(0, 2.8, 71, 47, 0.5, { w: 'sawtooth', to: f, a: 1, vib: [5, 80] }); s.many(5, 0.4, 2, x => s.bub(x, s.rr(80, 200), 0.3, 0.2)); }, 3),
  amb_scrape: X(2.4, 0.35, 0.8, s => { s.many(3, 0, 0.7, x => s.smp('metal', s.rr(70, 84), x, 0.3)); s.noise(0, 1.8, 0.3, 2600, 4200, { q: 14, a: 0.6 }); }, 3),
  amb_drop: X(1, 0.4, 0.8, s => { const f = s.rr(700, 1500); s.bub(0, f, 0.6, 0.08); s.bub(0.18, f, 0.22, 0.08); }, 4),
  amb_vent: X(1.7, 0.5, 0.3, s => { TEX.fire.whoosh(s, 0, 1.3, 1); s.tone(0, 0.8, 60, 38, 0.6, { a: 0.2 }); }, 2),
  // ── 界面（玉/竹/纸/弦） ──
  ui_hover: X(0.12, 0.2, 0, s => { s.smp('box', 88, 0, 0.4, 0.03); s.noise(0, 0.03, 0.12, 3200, 4200); }),
  ui_click: X(0.22, 0.42, 0.04, s => { s.smp('log', 79, 0, 0.7); s.smp('qing', 91, 0.004, 0.25, 0.06); }, 2),
  ui_open: X(0.7, 0.48, 0.14, s => { s.noise(0, 0.24, 0.45, 900, 3400, { a: 0.12, q: 0.9 }); s.many(7, 0, 0.2, x => s.noise(x, 0.02, 0.28, 3000, 4200, { col: 'w' })); s.smp('zheng', 74, 0.09, 0.5); s.smp('zheng', 81, 0.15, 0.5); }),
  ui_close: X(0.55, 0.42, 0.1, s => { s.noise(0, 0.2, 0.4, 3000, 800, { a: 0.03, q: 0.9 }); s.smp('zheng', 81, 0, 0.42, 0.25); s.smp('zheng', 74, 0.07, 0.42, 0.3); s.smp('log', 67, 0.16, 0.35); }),
  ui_error: X(0.4, 0.5, 0.05, s => { s.smp('log', 50, 0, 0.9); s.smp('log', 47, 0.11, 0.9); s.tone(0, 0.24, 155, 130, 0.3, { w: 'triangle' }); }),
  ui_ok: X(0.8, 0.5, 0.18, s => { s.smp('zheng', 74, 0, 0.55); s.smp('zheng', 81, 0.075, 0.6); s.smp('celesta', 93, 0.08, 0.22); }),
  ui_equip: X(0.9, 0.62, 0.2, s => { s.noise(0, 0.13, 0.55, 700, 3400, { a: 0.07 }); s.smp('log', 53, 0.1, 0.6); s.smp('metal', 72, 0.1, 0.28, 0.12); s.smp('zhong', 74, 0.13, 0.4); s.smp('celesta', 90, 0.17, 0.24); }),
  ui_discover: X(3, 0.9, 0.55, s => { s.noise(0, 0.6, 0.24, 800, 5200, { a: 0.5 }); s.smp('bowl', 62, 0, 0.35); run(s, 'zheng', [62, 69, 74, 76, 81], 0.12, 0.11, 0.42); run(s, 'celesta', [88, 93, 98], 0.68, 0.12, 0.34); for (const m of [50, 57, 64, 69]) s.tone(0.1, 2.5, mtof(m), mtof(m), 0.09, { w: 'strings', a: 0.7 }); }),
};
/** 别名：sim 或其他模块可能使用的名字 → 已有配方 */
const ALIAS: Record<string, string> = {
  ui_levelup: 'level', levelup: 'level', ui_coin: 'coin', click: 'ui_click', open: 'ui_open', close: 'ui_close', error: 'ui_error', ok: 'ui_ok', hover: 'ui_hover', equip: 'ui_equip', discover: 'ui_discover', craft: 'build', repair: 'build', capture: 'cap_throw', meteor: 'blast', explode: 'blast', lightning: 'thunder', surge: 'blast',
  parry_stance: 'stance', soulreap: 'souls', revive_ally: 'revive', mimic_skill: 'mimicry', throw: 'cap_throw', footstep: 'step:grass', death: 'defeat', lose: 'defeat', win: 'victory',
};
/** special op id → 配方 */
export const SPECIAL: Record<string, string> = { mimic: 'mimicry', parry: 'stance', rebirth: 'rebirth', soulreap: 'souls', capture: 'cap_throw', timestop: 'timestop' };

// ───────── 参数化配方 ─────────
const isEl = (e: string | undefined): e is Element => !!e && (ELEMENTS as string[]).includes(e);
const K = [0, 0.5, 1], LEN = [0.55, 0.85, 1.3];
const whomp = (s: Syn, k: number, v: number) => { s.tone(0, 0.2 + k * 0.5, 130 - k * 50, 34, v); };
/** op:<op>:<元素>:<体量0-2> */
const OPS: Record<string, (el: Element, k: number, z: number) => Recipe> = {
  melee: (el, k, z) => X(0.5 + k * 0.25, 0.72 + k * 0.3, 0.08, s => { const d = 0.17 + k * 0.13; s.noise(0, d, 0.8, 420 - k * 160, 2100 - k * 800, { f2: 500, q: 1.5, a: d * 0.45 }); TEX[el].whoosh(s, 0.01, d * 1.25, 0.55); if (z) TEX[el].hit(s, d * 0.55, 0.3, k * 0.6); }, 3),
  proj: (el, k) => X(0.5 + k * 0.3, 0.66 + k * 0.25, 0.1, s => { TEX[el].whoosh(s, 0, 0.26 + k * 0.16, 0.85); TEX[el].hit(s, 0, 0.32, k * 0.3); s.tone(0, 0.13, 520 - k * 220, 190 - k * 90, 0.32); }, 3),
  projhit: (el, k) => X(0.6 + k * 0.4, 0.66 + k * 0.4, 0.12, s => { TEX[el].hit(s, 0, 0.8, k * 0.7); s.noise(0, 0.06, 0.4, 2300, 700); }, 3),
  beam: (el, _k, z) => { const d = [0.8, 1.6, 2.8][z]; return X(d + 0.4, 0.85, 0.15, s => { TEX[el].hold(s, 0, d, 1); const f = s.filt('lowpass', 1500, 1), m = EL_NOTE[el]; for (const x of [m - 12, m - 11.9, m - 5]) s.tone(0, d, mtof(x), mtof(x), 0.18, { w: 'sawtooth', to: f, a: 0.12, hold: d * 0.7 }); TEX[el].whoosh(s, 0, 0.3, 0.6); }); },
  nova: (el, k) => X(0.9 + k * 0.9, 0.85 + k * 0.35, 0.22, s => { TEX[el].hit(s, 0, 1, 0.3 + k * 0.7); whomp(s, k, 0.45 + k * 0.3); }, 2),
  zone: (el, k, z) => { const d = LEN[z] + 0.9; return X(d + 0.4, 0.62 + k * 0.2, 0.25, s => { TEX[el].whoosh(s, 0, 0.45, 0.8); TEX[el].hold(s, 0.15, d, 0.75); }, 2); },
  orbit: el => X(1.35, 0.66, 0.15, s => { for (let i = 0; i < 4; i++) TEX[el].whoosh(s, i * 0.24, 0.32, 0.8 - i * 0.13); }, 2),
  trap: el => X(0.8, 0.6, 0.12, s => { s.smp('log', 57, 0, 0.6); s.smp('metal', 70, 0.05, 0.22, 0.05); s.smp('log', 64, 0.09, 0.5); TEX[el].whoosh(s, 0.12, 0.4, 0.5); }, 2),
  dash: el => X(0.75, 0.8, 0.12, s => { s.noise(0, 0.4, 0.8, 300, 2700, { f2: 500, a: 0.09, q: 1.3 }); TEX[el].whoosh(s, 0, 0.5, 0.8); }, 2),
  blink: el => X(0.75, 0.78, 0.35, s => { s.noise(0, 0.16, 0.6, 700, 5200, { a: 0.14, q: 1.5 }); s.tone(0, 0.16, 260, 1300, 0.35, { a: 0.12 }); TEX[el].hit(s, 0.16, 0.5, 0.1); s.smp('glass', 91, 0.16, 0.25); }, 2),
  launch: el => X(0.95, 0.8, 0.15, s => { s.noise(0, 0.7, 0.9, 240, 2300, { a: 0.3, q: 1.2 }); whomp(s, 0.4, 0.5); TEX[el].whoosh(s, 0.02, 0.6, 0.7); }, 2),
  buff: el => X(1.25, 0.62, 0.4, s => { const b = EL_NOTE[el] + 12; [0, 5, 7, 12].forEach((n, i) => s.smp(i % 2 ? 'zheng' : 'celesta', b + n, i * 0.065, 0.42)); TEX[el].whoosh(s, 0, 0.6, 0.5); s.tone(0.05, 0.9, mtof(b - 12), mtof(b - 12), 0.12, { a: 0.3, w: 'glassy' }); }),
  chain: (el, k) => X(0.8, 0.85, 0.18, s => { for (let i = 0; i < 2 + Math.round(k * 3); i++) TEX[el].hit(s, i * 0.07, 0.75 * 0.78 ** i, 0); }, 2),
  summon: el => X(1.5, 0.8, 0.4, s => { TEX[el].whoosh(s, 0, 0.5, 0.8); s.tone(0, 0.5, 90, 270, 0.3, { a: 0.4 }); TEX[el].hit(s, 0.46, 0.55, 0.3); s.smp('zhong', EL_NOTE[el], 0.46, 0.5); s.smp('tang', -4, 0.46, 0.5); }),
  wall: el => X(1.3, 0.9, 0.2, s => { TEX.rock.whoosh(s, 0, 0.5, 0.6); TEX[el].hold(s, 0, 0.55, 0.6); TEX[el].hit(s, 0.42, 0.7, 0.5); whomp(s, 0.5, 0.3); }),
  platform: el => X(1.1, 0.65, 0.3, s => { TEX[el].whoosh(s, 0, 0.35, 0.8); s.smp('qing', EL_NOTE[el] + 7, 0.26, 0.4); s.smp('qing', EL_NOTE[el] + 14, 0.32, 0.35); s.tone(0.24, 0.2, 170, 80, 0.4); }, 2),
};
/** 普攻挥击：按兵器类别 */
const SWING: Record<string, F> = {
  blade: s => { s.noise(0, 0.17, 0.8, 800, 3600, { f2: 1200, q: 2, a: 0.07 }); s.smp('metal', s.rr(88, 92), 0.03, 0.09, 0.05); },
  heavy: s => { s.noise(0, 0.32, 1, 190, 900, { f2: 260, q: 1.2, a: 0.14 }); s.tone(0.05, 0.22, 95, 60, 0.4, { a: 0.08 }); },
  pole: s => { s.noise(0, 0.22, 0.85, 480, 2200, { f2: 620, q: 2.2, a: 0.1 }); s.smp('log', 69, 0.02, 0.14); },
  bow: s => { s.smp('pizz', 57, 0, 0.7); s.noise(0.01, 0.2, 0.5, 2600, 1300, { q: 2.4, a: 0.01 }); },
  gun: s => { s.noise(0, 0.14, 1, 3200, 260, { type: 'lowpass', a: 0.001 }); s.tone(0, 0.12, 220, 55, 0.8); s.smp('metal', 74, 0.05, 0.14, 0.04); },
  lute: s => { s.smp('pipa', pen(Math.floor(s.R() * 6), 64), 0, 0.8); s.smp('pipa', pen(Math.floor(s.R() * 6), 64), 0.05, 0.5); },
  soft: s => s.noise(0, 0.2, 0.7, 500, 1700, { f2: 700, q: 1.3, a: 0.08 }),
};
export const SWING_OF: Record<string, string> = { sword: 'blade', dagger: 'blade', scythe: 'heavy', ring: 'blade', fan: 'soft', greatsword: 'heavy', hammer: 'heavy', fist: 'soft', spear: 'pole', staff: 'pole', whip: 'pole', umbrella: 'pole', bow: 'bow', gun: 'gun', cannon: 'gun', lute: 'lute' };
/** 弹体/技能外形的点缀 */
const SHAPE: Record<string, F> = {
  metal: s => { s.noise(0, 0.14, 0.4, 1800, 5200, { a: 0.05, q: 2 }); s.smp('metal', s.rr(82, 87), 0.01, 0.4, 0.14); }, gun: SWING.gun, bow: SWING.bow, lute: SWING.lute, coin: s => { s.smp('metal', 93, 0, 0.5, 0.08); s.smp('box', 98, 0.02, 0.4); },
  ghost: s => { s.tone(0, 0.6, 480, 330, 0.4, { a: 0.15, vib: [6, 50] }); s.noise(0, 0.5, 0.3, 1100, 700, { q: 6, a: 0.15 }); }, gear: s => { s.many(5, 0, 0.16, x => s.smp('tick', 0, x, 0.5)); s.smp('metal', 62, 0, 0.3, 0.06); }, bubble: s => s.many(4, 0, 0.2, x => s.bub(x, s.rr(450, 1100), 0.4)),
  bell: s => { s.smp('zhong', 74, 0, 0.6); s.smp('celesta', 86, 0.02, 0.3); }, clock: s => { s.smp('tick', 0, 0, 0.8); s.smp('tick', -4, 0.12, 0.7); }, beast: s => { s.noise(0, 0.24, 0.5, 500, 1200, { a: 0.06, q: 1.6 }); s.tone(0, 0.3, 150, 90, 0.6, { w: 'sawtooth', to: s.filt('lowpass', 700), a: 0.03, vib: [31, 90] }); },
  fall: s => { s.tone(0, 0.55, 1500, 420, 0.32, { a: 0.1 }); s.noise(0, 0.5, 0.4, 2400, 700, { a: 0.15, q: 2.5 }); },
};
export const SHAPE_OF: Record<string, string> = { sword: 'metal', blade: 'metal', scythe: 'metal', spear: 'metal', needle: 'metal', bullet: 'gun', missile: 'gun', arrow: 'bow', note: 'lute', coin: 'coin', soul: 'ghost', skull: 'ghost', bat: 'ghost', gear: 'gear', drone: 'gear', bubble: 'bubble', lantern: 'bell', sun: 'bell', star: 'bell', moon: 'bell', clock: 'clock', wolf: 'beast', dragon: 'beast', claw: 'beast', fang: 'beast', meteor: 'fall' };
/** 脚步：地表质感 */
const STEP: Record<string, F> = {
  // 脚跟轻轻压实，草叶弯下去、脚尖再蹭出来：两阵沙沙首尾相接。不用正弦（会咚）、不用分开的短粒（会嚓嚓响）
  grass: s => {
    const k = s.rr(0.88, 1.14), leaf = s.gate(0, 0.34, 240, 0.55), b = s.rr(0.03, 0.05);
    s.noise(0, 0.1, 0.34, 520 * k, 240, { type: 'lowpass', q: 0.4, a: 0.014 });
    s.noise(0.004, 0.2, 0.62, 1500 * k, 900 * k, { q: 0.45, a: 0.02, hold: 0.025, to: leaf });
    s.noise(b, 0.27, s.rr(0.6, 0.8), 2400 * k, 1300 * k, { q: 0.45, a: 0.035, hold: 0.03, to: leaf });
    s.noise(b, 0.2, 0.06, 4600, 4000, { type: 'highpass', col: 'w', q: 0.4, a: 0.035, hold: 0.02, to: leaf });
  },
  sand: s => { s.noise(0, 0.15, 0.9, 1500, 700, { a: 0.03, q: 0.8 }); s.tone(0, 0.08, 100, 60, 0.35); },
  rock: s => { s.smp('log', s.rr(60, 65), 0, 0.5); s.noise(0, 0.04, 0.6, 1900, 1100, { a: 0.001 }); s.grit(0.04, 1500, 0.3); s.tone(0, 0.06, 170, 85, 0.5); },
  snow: s => { s.many(9, 0, 0.13, x => s.grit(x, s.rr(1300, 2900), s.rr(0.35, 0.8), s.rr(0.01, 0.02))); s.noise(0, 0.13, 0.45, 800, 500, { a: 0.02 }); },
  wood: s => { s.smp('log', s.rr(48, 53), 0, 0.8); s.tone(0, 0.08, 150, 80, 0.4); }, metal: s => { s.smp('metal', s.rr(55, 60), 0, 0.3, 0.07); s.tone(0, 0.07, 190, 95, 0.5); s.noise(0, 0.03, 0.4, 2600, 1800); },
  water: s => { s.noise(0, 0.16, 0.7, 2200, 700, { a: 0.012 }); s.many(3, 0.02, 0.14, x => s.bub(x, s.rr(400, 1000), 0.4)); }, flesh: s => { s.noise(0, 0.11, 0.8, 700, 220, { a: 0.01, q: 1.6 }); s.bub(0.04, 230, 0.6, 0.07); }, crystal: s => { s.smp('glass', s.rr(84, 92), 0, 0.22, 0.1); s.grit(0, 2600, 0.5); s.tone(0, 0.06, 170, 90, 0.45); },
};
export const STEP_OF: Record<string, string> = { grass: 'grass', forest: 'grass', sand: 'sand', rock: 'rock', snow: 'snow', path: 'sand', water: 'water', void: 'rock', lava: 'rock', swamp: 'flesh', metal: 'metal', crystal: 'crystal' };
/** 采集：资源类别受击 / 破碎 */
const NODE: Record<string, F> = {
  tree: s => { s.smp('log', s.rr(43, 47), 0, 1); s.tone(0, 0.1, 190, 75, 0.7); s.noise(0, 0.05, 0.7, 1500, 600, { a: 0.001 }); s.many(5, 0.02, 0.16, x => s.noise(x, 0.03, 0.22, 3600, 2600, { col: 'w' })); },
  rock: s => { s.smp('metal', s.rr(83, 88), 0, 0.32, 0.09); s.smp('log', 56, 0, 0.7); s.tone(0, 0.1, 210, 80, 0.6); s.many(7, 0.01, 0.2, x => s.grit(x, s.rr(700, 2200), s.rr(0.3, 0.8), 0.018), 1.5); }, bush: s => s.many(13, 0, 0.2, x => s.noise(x, s.rr(0.015, 0.04), s.rr(0.3, 0.9), s.rr(2000, 4600), 2200, { col: 'w' }), 1.3),
  crystal: s => { s.smp('glass', s.rr(83, 89), 0, 0.6, 0.35); s.smp('qing', s.rr(88, 92), 0.005, 0.35, 0.2); s.noise(0, 0.04, 0.6, 3000, 2200, { a: 0.001 }); s.tone(0, 0.08, 220, 100, 0.4); }, fish: s => TEX.water.hit(s, 0, 0.8, 0.1), lock: s => { s.smp('zhong', 57, 0, 0.7); s.smp('log', 48, 0, 0.6); s.noise(0, 0.1, 0.4, 900, 500); },
};
export const NODE_OF: Record<string, string> = { tree: 'tree', rock: 'rock', ore: 'rock', bush: 'bush', herb: 'bush', fish: 'fish', crystal: 'crystal', lock: 'lock' };

/** 反应的“姿态”尾音：让同为两元素相撞的反应一听便知是汽、是旋、是炸、是绽 */
const GEST: Record<string, (s: Syn, t: number) => void> = {
  hiss(s, t) { s.noise(t, 1.5, 0.75, 6400, 1500, { col: 'w', a: 0.12, q: 0.5 }); s.noise(t + 0.1, 1.2, 0.3, 2600, 900, { a: 0.3, q: 2 }); },
  whirl(s, t) { for (let i = 0; i < 5; i++) s.noise(t + i * 0.24, 0.42, 0.95 - i * 0.13, 380 + i * 60, 1900 + i * 170, { f2: 460, q: 2.6, a: 0.2 }); s.tone(t, 1.3, 74, 128, 0.3, { a: 0.5, w: 'sawtooth', to: s.filt('lowpass', 420) }); },
  boom(s, t) { s.tone(t + 0.12, 1.1, 82, 24, 1.15); s.noise(t + 0.12, 1, 1, 900, 90, { type: 'lowpass', col: 'b' }); s.many(16, t + 0.25, 0.9, x => s.grit(x, s.rr(500, 2600), s.rr(0.15, 0.5), 0.02), 1.5); },
  chill(s, t) { [103, 98, 96, 91, 86, 84, 79].forEach((m, i) => s.smp('glass', m, t + 0.04 + i * 0.075, 0.42 - i * 0.03)); s.tone(t + 0.3, 0.7, 610, 350, 0.09, { w: 'sawtooth', vib: [31, 160], to: s.filt('bandpass', 1500, 3) }); },
  arc(s, t) { for (let i = 0; i < 5; i++) { const x = t + 0.1 + i * 0.17 + s.rr(0, 0.05), g = s.gate(x, 0.12, 90, 0, s.filt('bandpass', 2100 + i * 380, 1)); s.tone(x, 0.12, 190 + i * 70, 420 + i * 120, 0.75 - i * 0.09, { w: 'sawtooth', to: g }); s.noise(x, 0.1, 0.6, 3600, 5200, { col: 'w', to: g }); } },
  bloom(s, t) { [60, 62, 64, 67, 69, 72, 74, 76, 79, 81].forEach((m, i) => s.smp('zheng', m + 5, t + 0.05 + i * 0.055, 0.34 + i * 0.012)); s.many(26, t + 0.1, 0.8, x => s.noise(x, 0.03, s.rr(0.1, 0.35), s.rr(2400, 5200), s.rr(2000, 4200), { col: 'w' })); },
  abyss(s, t) { s.noise(t, 0.62, 0.8, 200, 2600, { a: 0.58, q: 1.4 }); s.tone(t, 0.62, 70, 260, 0.3, { a: 0.58, w: 'sawtooth', to: s.filt('lowpass', 900) }); s.tone(t + 0.66, 1.1, 130, 23, 1.2); for (const f of [116.5, 123.5, 164.8]) s.tone(t + 0.66, 1.1, f, f * 0.7, 0.2, { w: 'voice', to: s.filt('lowpass', 850), vib: [5, 40] }); },
  prism(s, t) { [72, 76, 79, 84, 88, 91, 96, 100, 103].forEach((m, i) => { s.smp('celesta', m, t + 0.03 + i * 0.042, 0.34); if (i % 2) s.smp('qing', m, t + 0.03 + i * 0.042, 0.13); }); },
  mire(s, t) { s.many(9, t + 0.05, 1, x => s.tone(x, s.rr(0.12, 0.26), s.rr(90, 170), s.rr(190, 330), s.rr(0.35, 0.7), { a: 0.04 })); s.noise(t, 0.9, 0.7, 260, 170, { type: 'lowpass', col: 'b', a: 0.1 }); },
};
const GEST_OF: Record<string, string> = { steam: 'hiss', thaw: 'hiss', burn: 'boom', melt: 'mire', blast: 'boom', sunflare: 'prism', shatter: 'boom', firewhirl: 'whirl', waterspout: 'whirl', blizzard: 'whirl', sandstorm: 'whirl', aurorawind: 'whirl', nightwind: 'whirl', freeze: 'chill', gloomfrost: 'chill', superconduct: 'chill', electro: 'arc', catalyze: 'arc', magstorm: 'arc', nethervolt: 'arc', judgment: 'arc', thunderstorm: 'arc', bloom: 'bloom', frostbloom: 'bloom', petals: 'bloom', photosyn: 'bloom', annihilate: 'abyss', collapse: 'abyss', netherflame: 'abyss', inkstain: 'abyss', wither: 'abyss', prism: 'prism', rainbow: 'prism', crystallize: 'prism', mire: 'mire', entwine: 'mire' };
/** 元素反应：两元素爆发错落叠合 + 各自定音构成的和音 + 姿态尾音；变调与节奏由反应 id 决定，36 种互不相同 */
function reaction(id: string): Recipe {
  const p = getReaction(id)?.pair ?? ['fire', 'light'], h = hashStr(id), gap = 0.05 + (h % 5) * 0.018, a = p[h & 1], b = p[1 - (h & 1)], inst = (['zhong', 'zheng', 'qing', 'celesta'] as const)[(h >> 3) & 3], up = (h >> 5) & 1 ? 12 : 7;
  return X(2, 1.15, 0.38, s => { TEX[a].whoosh(s, 0, gap + 0.12, 0.6); TEX[a].hit(s, gap, 0.62, 0.45); TEX[b].hit(s, gap * 2 + 0.04, 0.64, 0.6); GEST[GEST_OF[id] ?? 'boom'](s, gap * 2 + 0.05); s.tone(gap, 0.6, 105, 32, 0.6); const n = [EL_NOTE[a] + 12, EL_NOTE[b] + 12, EL_NOTE[a] + 12 + up, EL_NOTE[b] + 24]; if ((h >> 7) & 1) n.reverse(); run(s, inst, n, gap, 0.045 + (h >> 8 & 3) * 0.012, 0.4); s.smp('gongbell', EL_NOTE[b] - 12, gap * 2, 0.22); });
}
const shake = (n: number): Recipe => X(0.55, 0.75, 0.2, s => { s.smp('log', 57 + n * 3, 0, 0.8); s.smp('log', 60 + n * 3, 0.085, 0.6); s.smp('qing', 74 + [0, 2, 5, 7, 12][Math.min(4, n)], 0.01, 0.45); s.noise(0, 0.12, 0.3, 1200, 2200, { a: 0.02 }); });
const morph = (el: Element, slot: string): Recipe => X(1.5, 0.85, 0.35, s => { const b = EL_NOTE[el] + 12; TEX[el].whoosh(s, 0, 0.42, 0.9); s.noise(0, 0.4, 0.35, 500, 5000, { a: 0.36 }); TEX[el].hit(s, 0.38, 0.5, 0.25); const m = slot === 'weapon' ? 'metal' : slot === 'armor' ? 'log' : slot === 'wing' ? 'glass' : 'zhong'; s.smp(m, slot === 'armor' ? 45 : b, 0.38, m === 'metal' ? 0.4 : 0.6); if (slot === 'wing') s.noise(0.38, 0.4, 0.6, 400, 1700, { f2: 500, a: 0.1, q: 1.4 }); run(s, 'zheng', [b, b + 5, b + 7, b + 12], 0.36, 0.05, 0.36); });
/** 变身分三下，各自对着时间轴放(events.ts)：蓄力一路往上卷、展开时清亮的一击、触地低沉的一响 */
const ult = (el: Element): Recipe => X(0.9, 1.05, 0.35, s => { TEX[el].hold(s, 0, 0.42, 0.6); s.noise(0, 0.46, 0.8, 200, 5600, { a: 0.42, q: 1.1 }); s.tone(0, 0.46, 60, 360, 0.4, { a: 0.42, w: 'sawtooth', to: s.filt('lowpass', 1400) }); s.noise(0.3, 0.26, 0.9, 700, 3400, { f2: 900, a: 0.07, q: 1.3 }); });
const ultOpen = (el: Element): Recipe => X(1.9, 1.05, 0.6, s => { const b = EL_NOTE[el]; TEX[el].hit(s, 0, 0.5, 0.2); s.noise(0, 0.05, 0.6, 5200, 9000, { type: 'highpass', col: 'w', a: 0.001 }); s.smp('qing', b + 24, 0, 0.75); s.smp('metal', b + 31, 0.006, 0.28); s.smp('glass', b + 36, 0.02, 0.34); run(s, 'celesta', [b + 24, b + 28, b + 31, b + 36, b + 40], 0.03, 0.035, 0.24); for (const n of [0, 7, 12]) s.tone(0, 1.2, mtof(b + 12 + n), mtof(b + 12 + n), 0.1, { w: 'voice', to: s.filt('lowpass', 2600), a: 0.03, vib: [5, 14] }); });
const ultLand = (el: Element): Recipe => X(1.8, 1.35, 0.45, s => { const b = EL_NOTE[el]; s.smp('taiko', -4, 0, 1); s.smp('taiko', -9, 0.012, 0.8); s.tone(0, 0.7, 96, 26, 1.1, { a: 0.002 }); s.noise(0, 0.5, 0.9, 900, 70, { type: 'lowpass', col: 'b', a: 0.002 }); TEX[el].hit(s, 0.01, 0.6, 1); s.smp('luo', -3, 0, 0.4); for (const n of [-12, -5]) s.tone(0.02, 1.4, mtof(b + n), mtof(b + n), 0.14, { w: 'voice', to: s.filt('lowpass', 900), a: 0.05, vib: [5, 12] }); });
const charge = (el: Element): Recipe => X(0.75, 0.5, 0.2, s => { TEX[el].whoosh(s, 0, 0.55, 0.8); const m = EL_NOTE[el]; s.tone(0, 0.5, mtof(m), mtof(m + 12), 0.2, { a: 0.4, w: 'triangle' }); });
const elhit = (el: Element): Recipe => X(0.4, 0.6, 0.06, s => { TEX[el].hit(s, 0, 0.55, 0); s.tone(0, 0.1, 230, 90, 0.5); }, 3);

/** 解析键；未知名返回 null */
export function resolve(key: string): Recipe | null {
  const nm = Object.hasOwn(NAMED, key) ? key : Object.hasOwn(ALIAS, key) ? ALIAS[key] : ''; if (Object.hasOwn(NAMED, nm)) return NAMED[nm];
  const [k, a, b, c] = (nm || key).split(':');
  switch (k) {
    case 'op': { const z = Math.min(2, Math.max(0, +(c ?? 0) || 0)); return isEl(b) && Object.hasOwn(OPS, a) ? OPS[a](b, K[z], z) : null; }
    case 'reaction': return a ? reaction(a) : null;
    case 'cry': case 'beast': { const m = b || 'call', d = m === 'roar' ? 2.8 : m === 'call' || m === 'die' ? 2.4 : 1.5; return a ? X(d, m === 'roar' ? 1.35 : m === 'hurt' ? 0.55 : m === 'idle' ? 0.55 : 0.8, m === 'roar' ? 0.5 : 0.22, s => beastCall(s, a, m), m === 'idle' || m === 'hurt' ? 2 : 1) : null; }
    case 'step': return Object.hasOwn(STEP, a) ? a === 'grass' ? X(0.38, 0.22, 0.02, STEP[a], 8) : X(0.26, 0.36, 0.03, STEP[a], 4) : null;
    case 'stomp': return X(0.8, 1, 0.2, s => { s.tone(0, 0.35, 88, 30, 1); s.noise(0, 0.2, 0.7, 600, 90, { type: 'lowpass' }); STEP[Object.hasOwn(STEP, a) ? a : 'rock'](s); }, 2);
    case 'node': return Object.hasOwn(NODE, a) ? X(0.55, 0.8, 0.12, NODE[a], 4) : null;
    case 'break': return Object.hasOwn(NODE, a) ? X(1.2, 0.9, 0.2, s => { NODE[a](s); NAMED.demolish.f(s); if (a === 'crystal') s.many(8, 0.05, 0.5, x => s.smp('glass', s.rr(80, 98), x, 0.2, 0.3)); }, 2) : null;
    case 'swing': return Object.hasOwn(SWING, a) ? X(0.42, 0.5, 0.05, SWING[a], 4) : null;
    case 'shape': return Object.hasOwn(SHAPE, a) ? X(0.8, 0.45, 0.15, SHAPE[a], 3) : null;
    case 'shake': return shake(+a || 0);
    case 'morph': return isEl(a) ? morph(a, b ?? 'weapon') : null;
    case 'ult': return isEl(a) ? ult(a) : null; case 'ultopen': return isEl(a) ? ultOpen(a) : null; case 'ultland': return isEl(a) ? ultLand(a) : null;
    case 'charge': return isEl(a) ? charge(a) : null;
    case 'elhit': return isEl(a) ? elhit(a) : null;
    default: return Object.hasOwn(SPECIAL, key) ? NAMED[SPECIAL[key]] : null;
  }
}
/** 供陈列页与自检列举 */
export const catalog = () => ({ named: Object.keys(NAMED), ops: Object.keys(OPS), swings: Object.keys(SWING), shapes: Object.keys(SHAPE), steps: Object.keys(STEP), nodes: Object.keys(NODE) });
