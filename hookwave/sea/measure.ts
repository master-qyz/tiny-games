// 量具：同一种局面，换不同的开法各玩很多局，看结果是不是真的不一样。测试和调手感都用它。
import { SeaBot, type Fight } from './bot';
import type { FishState, SeaEvent, SeaInput, SeaState, Temper, World } from './api';
import { GATE, at } from './map';
import { Sea } from './sim';

export const OPEN: World = { depth: () => 20 }, F = 1 / 60;
/** 测试直接摆局面要碰的口子 */
export interface Guts { s: SeaState; ev: SeaEvent[]; tick(dt: number, i: SeaInput): number; bite(f: FishState, steal: boolean): void; lastT: number }
export const NONE: SeaInput = { x: 0, y: 0, reel: false }, fx = (a: number) => -Math.sin(a), fz = (a: number) => -Math.cos(a);
export const sea = (seed: number, u?: number, v?: number) => { const g = new Sea(OPEN, seed) as unknown as Guts; if (u !== undefined) { const p = at(u, v!), b = g.s.boat; b.x = p.x; b.z = p.z; } return g; };
/** 别的鱼都清走，只留一条，刚咬上钩 */
export function hooked(kind: 'mahi' | 'mako', seed: number, u = 0, v = -20): Guts {
  const g = sea(seed, u, v), b = g.s.boat, f = g.s.fish.find((q) => q.kind === kind && !q.big)!, a = seed * 2.4; b.yaw = seed; b.vx = fx(seed) * 9; b.vz = fz(seed) * 9; f.x = b.x + Math.cos(a) * 11; f.z = b.z + Math.sin(a) * 11; f.yaw = a; g.s.fish = [f]; g.s.schools.length = 0; g.s.rope.tail = 'bait'; g.s.bait.x = f.x; g.s.bait.z = f.z; g.bite(f, false); return g;
}
export interface Bout { end: 'air' | 'board' | 'snap' | 'spit' | 'none'; t: number; flips: string[]; rams: number; leaps: number }
/** 打一条，最多 secs 秒 */
export function bout(g: Guts, play: (s: SeaState) => SeaInput, secs = 45): Bout {
  const o: Bout = { end: 'none', t: secs, flips: [], rams: 0, leaps: 0 }; for (let i = 0; i < secs / F && o.end === 'none'; i++) { g.tick(F, play(g.s)); for (const e of g.ev) { if (e.k === 'flip') o.flips.push(e.how); if (e.k === 'ram') o.rams++; if (e.k === 'leap') o.leaps++; if (e.k === 'catch') { o.end = e.air ? 'air' : 'board'; o.t = i * F; } if (e.k === 'snap' || e.k === 'spit') { o.end = e.k; o.t = i * F; } } } return o;
}
/** 五种一招鲜：直冲反方向死拽、跟着跑、抢落点、斗牛、绕柱 */
export const WAYS: Record<string, (seed: number) => (s: SeaState) => SeaInput> = {
  死拽: () => (s) => { const f = s.hooked; return f ? { ...SeaBot.go(s, 2 * s.boat.x - f.x, 2 * s.boat.z - f.z), reel: true } : NONE; },
  跟着: () => (s) => { const f = s.hooked; return f ? { ...SeaBot.go(s, f.x, f.z), reel: false } : NONE; },
  只收线: () => () => ({ x: 0, y: 0, reel: true }),
  直冲: () => (s) => ({ ...SeaBot.go(s, s.boat.x + fx(s.boat.yaw) * 9, s.boat.z + fz(s.boat.yaw) * 9), reel: false }),
  抢落点: () => { const b = new SeaBot(); return (s) => { const f = s.hooked; return f ? b.mahi(s, f) : NONE; }; },
  斗牛: () => bull('matador'), 绕柱: () => bull('pillar'),
};
const bull = (fight: Fight) => { const b = new SeaBot({ fight }); return (s: SeaState) => { const f = s.hooked; return f ? b.shark(s, f) : NONE; }; };
/** 冲锋时，还差几秒撞上才急转（late 为负就是不转）。返回第一次的结局 */
export function dodge(seed: number, late: number, react = 0.05): 'ram' | 'flip' | 'pass' | 'none' {
  const g = hooked('mako', seed), bot = new SeaBot({ fight: 'matador', react }); bot.late = late; let pass = 0; for (let i = 0; i < 24 / F; i++) { if (g.s.hooked) g.s.hooked.tired = Math.min(0.2, g.s.hooked.tired); /* 只看躲闪，不让它先被遛到船边 */ g.tick(F, bot.play(g.s)); for (const e of g.ev) { if (e.k === 'ram') return 'ram'; if (e.k === 'flip') return 'flip'; if (e.k === 'pass' && ++pass > 1) return 'pass'; } } return 'none';
}
/** 冲一群沙丁：rounds 为先绕几圈，返回一把捞起几条 */
export function haul(seed: number, rounds: number): number {
  const g = sea(seed, 2, -62), b = g.s.boat, c = g.s.schools[0]!; g.s.fish.length = 0; let acc = 0, last = 0, go = !rounds, out: { x: number; z: number } | null = null, left = 90;
  for (let i = 0; i < 24 / F && left > 0; i++) { const dx = b.x - c.cx, dz = b.z - c.cz, a = Math.atan2(dz, dx); let q: { x: number; y: number }; if (!go) { if (i) acc += Math.atan2(Math.sin(a - last), Math.cos(a - last)); const R = 12.5 - Math.min(4, Math.abs(acc) * 0.3), t = a + 0.5; q = SeaBot.go(g.s, c.cx + Math.cos(t) * R, c.cz + Math.sin(t) * R); go = Math.abs(acc) > rounds * 6.28; } else if (!out) { q = SeaBot.go(g.s, c.cx, c.cz); if (Math.hypot(dx, dz) < 1.5) out = { x: b.vx, z: b.vz }; } else { q = SeaBot.go(g.s, b.x + out.x, b.z + out.z); left--; } last = a; g.tick(F, { ...q, reel: false }); } return g.s.tally.sardine;
}
/** 拖小船：几秒拖出来，拖不动返回 Infinity。side 1 往外拽，-1 从里头反着拽 */
export function tow(seed: number, side: 1 | -1, secs = 40): number { const g = sea(seed, GATE.u + 7 * side, GATE.v), bot = new SeaBot(); g.s.fish.length = 0; const ox = fx(GATE.out) * side, oz = fz(GATE.out) * side; for (let i = 0; i < secs / F; i++) { const b = g.s.boat; g.tick(F, g.s.rope.tail !== 'skiff' ? bot.tug(g.s) : { ...SeaBot.go(g.s, b.x + ox * 9, b.z + oz * 9), reel: true }); if (g.ev.some((e) => e.k === 'freed')) return i * F; } return Infinity; }
/** 不看鱼的瞎按：原地转圈，几秒一圈、一秒里收多久线 */
export const spin = (T: number, on = 1) => (s: SeaState): SeaInput => ({ x: Math.cos((s.t * 6.283) / T), y: Math.sin((s.t * 6.283) / T), reel: on >= 1 || s.t % 1 < on });
/** 指定脾气的一条，刚咬上钩（当作已经钓过几条，不再让着新手） */
export function tempered(temper: Temper, seed: number, u = 0, v = -20): Guts { const g = hooked(temper === 'high' || temper === 'skip' ? 'mahi' : 'mako', seed, u, v); g.s.hooked!.temper = temper; g.s.tally.mahi = g.s.tally.mako = 1; return g; }
export const med = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1]! : NaN; };
/** 摆好：鱼在正前方往外逃（surge 为假就是在喘），线已绷直，船跟着走。自己不拐弯，好量人的手有多大用处 */
export function pose(seed: number, temper: Temper = 'plain', d = 11, surge = true): { g: Guts; a: number } {
  const g = tempered(temper, seed), s = g.s, f = s.hooked!, b = s.boat, m = (g as unknown as { mind: Map<number, { course: number; wantT: number; puff: number; passed: number }> }).mind.get(f.id)!, a = seed * 1.7, v = surge ? 13 : 2;
  f.x = b.x + fx(a) * d; f.z = b.z + fz(a) * d; f.yaw = m.course = a; f.vx = fx(a) * v; f.vz = fz(a) * v; b.yaw = a; b.vx = f.vx * 0.6; b.vz = f.vz * 0.6; m.wantT = 3; m.puff = 3; m.passed = 9; f.deed = f.kind === 'mako' ? 'flee' : 'dart'; f.t = 0; f.dur = surge ? 99 : 5; f.surge = surge; s.rope.len = d - 0.8; s.rope.span = d; g.lastT = 8; return { g, a };
}
/** 相对鱼的方向推摇杆：ahead 朝着它、side 横着 */
export const push = (s: SeaState, ahead: number, side: number, reel: boolean): SeaInput => { const f = s.hooked!, b = s.boat, dx = f.x - b.x, dz = f.z - b.z; return { ...SeaBot.go(s, b.x + dx * ahead - dz * side, b.z + dz * ahead + dx * side), reel }; };
