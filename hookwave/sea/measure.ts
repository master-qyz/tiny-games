// 量具：同一种局面，换不同的开法各玩很多局，看结果是不是真的不一样。测试和调手感都用它。
import { SeaBot, type Fight } from './bot';
import type { Coat, FishState, SeaEvent, SeaInput, SeaState, Temper, World } from './api';
import { BAY, GATE, SURF, at, uv } from './map';
import { Sea } from './sim';

export const OPEN: World = { depth: () => 20 }, F = 1 / 60;
/** 测试直接摆局面要碰的口子 */
export interface Guts { s: SeaState; ev: SeaEvent[]; tick(dt: number, i: SeaInput): number; bite(f: FishState, steal: boolean, grade?: 0 | 1 | 2): void; wave(x: number, z: number): number; lastT: number; mind: Map<number, Mind>; draw(): Coat; stream(dt: number): void; swellT: number }
/** 规则心里记着的那些里，测试要看、要摆的几样 */
export interface Mind { wr: number; up: boolean; course: number; wantT: number; puff: number; passed: number; push: number; calm: number; leash: number; won: number; bored: number; gold: number; close: number; deep: number; slips: number; doomed: boolean; loosed: boolean; beat: number; spent: boolean; rush: number; dash: number; fear: number; lift: boolean; lock: boolean; leaps: number; /** 被侧着扳了多久、能忍多久、换边以后还死扛几秒、往哪边扛 */ turned: number; nerve: number; dig: number; was: number }
export const NONE: SeaInput = { x: 0, y: 0, reel: false }, fx = (a: number) => -Math.sin(a), fz = (a: number) => -Math.cos(a);
export const sea = (seed: number, u?: number, v?: number) => { const g = new Sea(OPEN, seed) as unknown as Guts; if (u !== undefined) { const p = at(u, v!), b = g.s.boat; b.x = p.x; b.z = p.z; } return g; };
/** 别的鱼都清走，只留一条，刚咬上钩。calm：真打起来头一道浪六到九秒就到（给飞天一拽），量鱼自己的脾气时不要它搅进来，浪照没钩着鱼时的钟点来；要量真打多久的，传 false */
export function hooked(kind: 'mahi' | 'mako', seed: number, u = 0, v = -20, calm = true): Guts {
  const g = sea(seed, u, v), b = g.s.boat, f = g.s.fish.find((q) => q.kind === kind && !q.big)!, a = seed * 2.4; b.yaw = seed; b.vx = fx(seed) * 9; b.vz = fz(seed) * 9; f.x = b.x + Math.cos(a) * 11; f.z = b.z + Math.sin(a) * 11; f.yaw = a; g.s.fish = [f]; g.s.schools.length = 0; g.s.rope.tail = 'bait'; g.s.bait.x = f.x; g.s.bait.z = f.z; if (calm) (g as unknown as { brisk: boolean }).brisk = false; else g.s.tally.mahi = g.s.tally.mako = 1; /* 头一条鱼没有这些浪 */ g.bite(f, false); return g;
}
export interface Bout { end: 'air' | 'board' | 'snap' | 'spit' | 'none'; t: number; flips: string[]; rams: number; leaps: number }
/** 打一条，最多 secs 秒 */
export function bout(g: Guts, play: (s: SeaState) => SeaInput, secs = 45): Bout {
  const o: Bout = { end: 'none', t: secs, flips: [], rams: 0, leaps: 0 }; for (let i = 0; i < secs / F && o.end === 'none'; i++) { g.tick(F, play(g.s)); for (const e of g.ev) { if (e.k === 'flip') o.flips.push(e.how); if (e.k === 'ram') o.rams++; if (e.k === 'leap') o.leaps++; if (e.k === 'catch') { o.end = e.air ? 'air' : 'board'; o.t = i * F; } if (e.k === 'snap' || e.k === 'spit') { o.end = e.k; o.t = i * F; } } } return o;
}
/** 各种一招鲜 */
export const WAYS: Record<string, (seed: number) => (s: SeaState) => SeaInput> = {
  死拽: () => (s) => { const f = s.hooked; return f ? { ...SeaBot.go(s, 2 * s.boat.x - f.x, 2 * s.boat.z - f.z), reel: true } : NONE; },
  跟着: () => (s) => { const f = s.hooked; return f ? { ...SeaBot.go(s, f.x, f.z), reel: false } : NONE; },
  只收线: () => () => ({ x: 0, y: 0, reel: true }),
  直冲: () => (s) => ({ ...SeaBot.go(s, s.boat.x + fx(s.boat.yaw) * 9, s.boat.z + fz(s.boat.yaw) * 9), reel: false }),
  去圈里: () => fights('matador'), 不去圈里: () => { const b = new SeaBot({ ring: false }); return (s) => (s.hooked ? { ...b.fight(s, s.hooked), x: 0, y: 0 } : NONE); },
  斗牛: () => fights('matador'), 绕柱: () => fights('pillar'), /** 船不动，只看线收放；金光亮了提 */ 只看线: () => fights('still'), /** 一样，可它喘气的时候偏不收 */ 喘时不收: () => fights('still', false),
};
const fights = (fight: Fight, rest = true) => { const b = new SeaBot({ fight, rest }); return (s: SeaState) => (s.hooked ? b.play(s) : NONE); };
/** 冲锋时，还差几秒撞上才急转（late 为负就是不转）。返回第一次的结局 */
export function dodge(seed: number, late: number, react = 0.05): 'ram' | 'flip' | 'pass' | 'none' {
  const g = risen(hooked('mako', seed)), bot = new SeaBot({ fight: 'matador', react }); bot.late = late; let pass = 0; for (let i = 0; i < 24 / F; i++) { if (g.s.hooked) g.s.hooked.tired = Math.min(0.2, g.s.hooked.tired); /* 只看躲闪，不让它先被遛到船边 */ g.tick(F, bot.play(g.s)); for (const e of g.ev) { if (e.k === 'ram') return 'ram'; if (e.k === 'flip') return 'flip'; if (e.k === 'pass' && ++pass > 1) return 'pass'; } } return 'none';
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
export function tempered(temper: Temper, seed: number, u = 0, v = -20, calm = true): Guts { const g = hooked(temper === 'high' || temper === 'skip' ? 'mahi' : 'mako', seed, u, v, calm); g.s.hooked!.temper = temper; g.s.tally.mahi = g.s.tally.mako = 1; return g; }
/** 当作它已经上过水面：专量后半场水面上的那些规矩（冲撞、起跳、拽翻、够得着提），不等它在底下磨够 */
export const risen = <T extends Guts>(g: T): T => { const f = g.s.hooked; if (f) g.mind.get(f.id)!.up = true; return g; };
export const med = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1]! : NaN; };
/** 摆好：鱼在正前方往外逃（surge 为假就是在喘），线已绷直，船跟着走。自己不拐弯，好量人的手有多大用处 */
export function pose(seed: number, temper: Temper = 'plain', d = 11, surge = true, u = 0, v0 = -20): { g: Guts; a: number } {
  const g = risen(tempered(temper, seed, u, v0)), s = g.s, f = s.hooked!, b = s.boat, m = g.mind.get(f.id)!, a = seed * 1.7, v = surge ? 13 : 2;
  f.x = b.x + fx(a) * d; f.z = b.z + fz(a) * d; f.yaw = m.course = a; f.vx = fx(a) * v; f.vz = fz(a) * v; b.yaw = a; b.vx = f.vx * 0.6; b.vz = f.vz * 0.6; m.wantT = 3; m.puff = 3; m.passed = 9; f.deed = f.kind === 'mako' ? 'flee' : 'dart'; f.t = 0; f.dur = surge ? 99 : 5; f.surge = surge; s.rope.len = d - 0.8; s.rope.span = d; g.lastT = 8; return { g, a };
}
/** 它喘着的这一口气里怎么开船。站着收、踩满油门追着收、只追不收、踩满油门往反方向开着收、一样可是快红了就停一停、什么都不按 */
export type Way = 'stand' | 'chase' | 'only' | 'pull' | 'ease' | 'none';
/** 近 = 每秒拉近几米（负数是反倒远了）；out 它往外游得最慢的一刻，每秒几米；heat 平均绷几成；wear 磨掉几成；y0 → y1 从多深到多深；five 头一回近到五米内是第几秒 */
export interface Breath { d0: number; d1: number; near: number; out: number; heat: number; worst: number; red: number; wear: number; y0: number; y1: number; five: number; secs: number }
export function breath(temper: Temper, seed: number, way: Way, tired: number, o: { secs?: number; d?: number; deep?: number } = {}): Breath {
  const secs = o.secs ?? 3.5, { g } = pose(seed, temper, o.d ?? 14, false, 0, -62), s = g.s, b = s.boat, f = s.hooked!, m = g.mind.get(f.id)!, r: Breath = { d0: 0, d1: 0, near: 0, out: 99, heat: 0, worst: 0, red: 0, wear: 0, y0: 0, y1: 0, five: 99, secs: 0 }, dist = () => Math.hypot(f.x - b.x, f.z - b.z); b.vx = b.vz = 0; f.tired = tired; m.beat = 9; m.deep = o.deep ?? 1.5; f.y = -m.deep; f.dur = secs + 1; r.d0 = dist(); r.y0 = -f.y; let n = 0;
  for (; n < secs / F && s.hooked === f && f.mood === 'hooked' && !f.surge; n++) { const k = way === 'stand' || way === 'none' ? 0 : way === 'pull' ? -1 : way === 'ease' ? (s.tug.heat > 0.72 ? 0 : -1) : 1; g.tick(F, { ...(k ? push(s, k, 0, false) : NONE), reel: way !== 'only' && way !== 'none' && !(way === 'ease' && (s.tug.heat > 0.82 || s.tug.strain > 0.12)) }); const d = dist(); if (n * F > 0.4) r.out = Math.min(r.out, (f.vx * (f.x - b.x) + f.vz * (f.z - b.z)) / d); r.heat += s.tug.heat; r.worst = Math.max(r.worst, s.tug.heat); if (s.tug.red) r.red += F; if (r.five > 90 && d < 5) r.five = n * F; }
  r.secs = n * F; r.d1 = dist(); r.near = (r.d0 - r.d1) / r.secs; r.heat /= n; r.wear = f.tired - tired; r.y1 = -f.y; return r;
}
/** 相对鱼的方向推摇杆：ahead 朝着它、side 横着 */
export const push = (s: SeaState, ahead: number, side: number, reel: boolean): SeaInput => { const f = s.hooked!, b = s.boat, dx = f.x - b.x, dz = f.z - b.z; return { ...SeaBot.go(s, b.x + dx * ahead - dz * side, b.z + dz * ahead + dx * side), reel }; };
/** 甩一竿：按住 hold 秒再松手，等它落水。返回落点、离松手时的船多远、飞了几秒；没甩出去返回 null */
export function cast(g: Guts, hold: number, stick: { x: number; y: number } = NONE): { x: number; z: number; far: number; fly: number } | null {
  const s = g.s, b = s.boat; for (let i = 0; i < 0.6 / F; i++) g.tick(F, NONE); for (let i = 0; i < Math.max(1, Math.round(hold / F)); i++) g.tick(F, { x: stick.x, y: stick.y, reel: true }); const x = b.x, z = b.z; for (let i = 0; i < 2 / F; i++) { g.tick(F, NONE); for (const e of g.ev) if (e.k === 'splash') return { x: e.x, z: e.z, far: Math.hypot(e.x - x, e.z - z), fly: i * F }; } return null;
}
/** 海里只留一条这种脾气的影子，离船 d 米，正闲逛 */
export function lone(temper: Temper, seed: number, d: number, u = 0, v = -20): { g: Guts; f: FishState } {
  const g = sea(seed, u, v), s = g.s, f = s.fish.find((q) => q.kind === (temper === 'high' || temper === 'skip' ? 'mahi' : 'mako') && !q.big)!, a = seed * 2.4; s.tally.mahi = s.tally.mako = 4; s.fish = [f]; s.schools.length = 0; f.temper = temper; f.x = s.boat.x + Math.cos(a) * d; f.z = s.boat.z + Math.sin(a) * d; f.show = 1; g.stream = () => {}; return { g, f };
}
/** 一整局的账：甩了几竿、几秒上钩、遛几秒、怎么收的、怎么揭晓的、挪动有没有跳、有没有僵住 */
export interface Log { casts: number[]; bites: { t: number; temper: Temper }[]; grades: number[]; fights: { t: number; temper: Temper; big: boolean; /** ring 半空接住、hoist 提上来 */ end: 'ring' | 'hoist' | 'snap' | 'spit' }[]; reveals: { temper: Temper; how: string; coat: Coat }[]; spooks: Temper[]; /** 两次有事发生最多隔多久 */ gap: number; /** 一帧里跳得最远的一下：谁、多远 */ jump: { who: string; d: number }; golds: { ok: boolean; how: string }[]; /** 每条从揭晓到落手：没揭晓就落手的有几条 */ blind: number; stolen: number }
/** 直接摆出一条钩上了的大家伙：远海巨鲨或内湾大鲯鳅 */
export const huge = (kind: 'mako' | 'mahi', seed: number, u = 20, v = -40): Guts => { const g = sea(seed, kind === 'mako' ? u : BAY.u + 12, kind === 'mako' ? v : BAY.v - 6), s = g.s, b = s.boat, k = g as unknown as { spawn(kind: string, u: number, v: number, big: boolean): FishState; bite(f: FishState, steal: boolean, grade: number): void }, p = uv(b.x, b.z); s.tally.mako = s.tally.mahi = 4; let f = s.fish.find((q) => q.big && q.kind === kind); if (!f) f = k.spawn('mako', p.u + 6, p.v + 14, true); const a = seed * 1.7; f.x = b.x + Math.cos(a) * 12; f.z = b.z + Math.sin(a) * 12; f.mood = 'roam'; s.bait.x = f.x; s.bait.z = f.z; s.rope.tail = 'bait'; k.bite(f, false, 1); return g; };
export const match = (g: Guts, play: (s: SeaState) => SeaInput, secs: number, hz = 60, watch?: (g: Guts, t: number) => void): Log => {
  const o: Log = { casts: [], bites: [], grades: [], fights: [], reveals: [], spooks: [], gap: 0, jump: { who: '', d: 0 }, golds: [], blind: 0, stolen: 0 }, s = g.s, was = new Map<number, { x: number; y: number; z: number; m: string; f: FishState }>(), D = 1 / hz; let wet = -1, on = 0, last = 0, glow = false, bared = new Set<number>(), bx = s.boat.x, bz = s.boat.z, by = s.boat.y;
  for (let n = 0; n < secs * hz; n++) {
    const t = n * D; g.tick(D, play(s)); watch?.(g, t); const jump = (who: string, d: number) => { if (d > o.jump.d) o.jump = { who: `${who} 第 ${t.toFixed(2)} 秒`, d }; };
    for (const e of g.ev) { const tp = 'id' in e && typeof e.id === 'number' ? s.fish.find((f) => f.id === e.id)?.temper ?? 'plain' : 'plain'; if (e.k === 'cast') o.casts.push(e.far); if (e.k === 'splash') wet = t; if (e.k === 'spook') o.spooks.push(tp); if (e.k === 'steal') o.stolen++; if (e.k === 'set') { if (wet >= 0) { o.bites.push({ t: t - wet, temper: tp }); o.grades.push(e.grade); } wet = -1; on = t; last = t; bared.delete(e.id); }
      if (e.k === 'reveal') { bared.add(e.id); o.reveals.push({ temper: e.temper, how: e.how, coat: e.coat }); } if (e.k === 'gold') glow = true; if (glow && (e.k === 'hoist' || e.k === 'surge' || e.k === 'recover' || e.k === 'snap' || e.k === 'spit' || e.k === 'flip')) { o.golds.push({ ok: e.k === 'hoist', how: e.k }); glow = false; }
      if (e.k === 'catch' || e.k === 'snap' || e.k === 'spit') { const f = e.k === 'catch' ? s.fish.find((q) => q.id === e.id)! : [...was.values()].find((q) => q.m !== 'gone' && q.f.t < 0.1 && q.f.mood === 'miss')?.f; o.fights.push({ t: t - on, temper: f?.temper ?? 'plain', big: !!f?.big, end: e.k === 'catch' ? (e.air ? 'ring' : 'hoist') : e.k }); if (e.k === 'catch') { if (!bared.has(e.id) && !e.big) o.blind++; bared.delete(e.id); } o.gap = Math.max(o.gap, t - last); last = t; } }
    for (const f of s.fish) { const p = was.get(f.id); if (p && p.f === f && p.m !== 'gone' && f.mood !== 'gone') jump(`${f.temper} ${p.m}→${f.mood}/${f.deed}`, Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z)); was.set(f.id, { x: f.x, y: f.y, z: f.z, m: f.mood, f }); }
    const b = s.boat; if (n) jump(`船 ${b.air ? '飞' : ''}${b.stun > 0 ? '懵' : ''}`, Math.hypot(b.x - bx, b.y - by, b.z - bz)); bx = b.x; by = b.y; bz = b.z;
  } o.gap = Math.max(o.gap, secs - last); return o;
};
// ───── 第八稿：谁拖着谁走、侧着拉、浪 ─────
/** 它憋足劲往外冲的时候怎么拉。站着收、踩油门往后开、冲刺往后开、侧着拉而且它换边就跟着换、侧着拉可是死守一边、只开船不收线地侧着、松着手 */
export type Haul = 'stand' | 'back' | 'dash' | 'side' | 'stuck' | 'loose';
/** boat 船沿着线往后走多快（负的是被它拖过去）；out 鱼往外跑多快；heat 平均绷几成；wear 每秒磨几成；edge 侧着拽得多管用；turn 鱼头偏出去几度；jinks 换了几回边；gone 离船远了几米
 * dig 它换边以后死扛着的那阵、free 别的时候，各是绷几成、每秒磨几成、每秒远几米 */
export interface War { boat: number; out: number; heat: number; worst: number; wear: number; edge: number; turn: number; jinks: number; gone: number; snap: boolean; red: number; dig: Spell; free: Spell }
export interface Spell { secs: number; heat: number; wear: number; away: number }
const spell = (): Spell => ({ secs: 0, heat: 0, wear: 0, away: 0 }), mean = (q: Spell): Spell => (q.secs ? { secs: q.secs, heat: q.heat / q.secs, wear: q.wear / q.secs, away: q.away / q.secs } : q);
/** 拔河 secs 秒：它一口气不断、不跳、不掉头，好比较拉法。size 是体长的几倍，tired 累到几成，lag 它换边后几秒你才跟过来，pull 拇指往外拉多远；手上快红就松、松下来再收 */
export function war(temper: Temper, seed: number, way: Haul, o: { size?: number; tired?: number; secs?: number; lag?: number; pull?: number; wave?: boolean; /** 它正喘着（一直喘） */ rest?: boolean } = {}): War {
  const { g } = pose(seed, temper, 12, !o.rest, 20, -50), s = g.s, b = s.boat, f = s.hooked!, m = g.mind.get(f.id)!, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), r: War = { boat: 0, out: 0, heat: 0, worst: 0, wear: 0, edge: 0, turn: 0, jinks: 0, gone: 0, snap: false, red: 0, dig: spell(), free: spell() };
  if (!o.wave) { s.swells.length = 0; g.swellT = 1e9; (g as unknown as { rollT: number }).rollT = 1e9; } f.len = (f.kind === 'mako' ? 3 : 1.2) * (o.size ?? 1); f.draw = f.len * (f.kind === 'mako' ? 1.75 : 2.7); f.tired = o.tired ?? 0; m.beat = 9; m.leash = 99; b.vx = b.vz = 0; const secs = o.secs ?? 6, dist = () => Math.hypot(f.x - b.x, f.z - b.z); let on = true, sd = seed % 2 ? 1 : -1, turnAt = -9, next = sd, d0 = dist(), n = 0;
  for (let i = 0; i < secs / F && s.hooked === f && f.mood === 'hooked'; i++) {
    const t = i * F, dx = f.x - b.x, dz = f.z - b.z; m.puff = 1; m.push = 0; f.t = Math.min(f.t, 0.5); if (o.rest) f.dur = 9; m.bored = 0; s.tug.pow = 0; /* 只量拉法，不掺和猛拽 */ if (o.tired !== undefined) f.tired = Math.min(f.tired, o.tired + 0.1); if (way === 'side' && t - turnAt > (o.lag ?? 0.3)) sd = next; on = way !== 'loose' && (s.tug.heat > 0.84 ? false : s.tug.heat < 0.6 ? true : on);
    const k = way === 'side' || way === 'stuck' ? push(s, 0, -sd, on) : way === 'back' || way === 'dash' ? push(s, -1, 0, on) : { ...NONE, reel: on }, was = f.tired, l0 = dist(); if (o.pull !== undefined) k.pull = o.pull; g.tick(F, way === 'dash' ? { ...k, dash: true } : k); for (const e of g.ev) { if (e.k === 'jink') { r.jinks++; turnAt = t; next = e.side; } if (e.k === 'snap') r.snap = true; } if (!s.hooked) break;
    const q = m.dig > 0 ? r.dig : r.free, l = dist(); if (t < 1) { d0 = l; continue; } n++; q.secs += F; q.heat += s.tug.heat * F; q.wear += f.tired - was; q.away += l - l0; r.boat += -(b.vx * dx + b.vz * dz) / l0; r.out += (f.vx * dx + f.vz * dz) / l0; r.heat += s.tug.heat; r.worst = Math.max(r.worst, s.tug.heat); r.wear += f.tired - was; r.edge += s.tug.edge; r.turn += Math.abs(wrap(f.yaw - Math.atan2(-dx, -dz))) * 57.3; if (s.tug.red) r.red += F; r.gone = l - d0;
  } const N = Math.max(1, n); r.boat /= N; r.out /= N; r.heat /= N; r.wear /= N * F; r.edge /= N; r.turn /= N; r.dig = mean(r.dig); r.free = mean(r.free); return r;
}
/** 只来一道远海的浪，船在它前头：照 play 开，记下船顺着浪走了几米、浪在身下时最快最慢多快、骑了几秒、体力剩几成、有没有推一把、骑上浪这两声 */
export interface Wash { along: number; best: number; low: number; calm: number; surf: number; under: number; wind: number; shove: number; ride: number; air: number; step: number }
export function wash(seed: number, play: (s: SeaState, under: boolean) => SeaInput, o: { wave?: boolean; secs?: number; hz?: number } = {}): Wash {
  const g = sea(seed, 20 + seed, -60), s = g.s, b = s.boat, hz = o.hz ?? 60, k = g as unknown as { rollT: number; roll(only?: number): void }; s.fish.length = 0; s.schools.length = 0; s.swells.length = 0; g.stream = () => {}; g.swellT = 1e9; k.rollT = 1e9; if (o.wave !== false) k.roll(0); const q = s.swells[0], ax = q ? fx(q.yaw) : 0, az = q ? fz(q.yaw) : -1, X = q ? ax : fx(SURF.yaw), Z = q ? az : fz(SURF.yaw), x0 = b.x, z0 = b.z, r: Wash = { along: 0, best: -99, low: 99, calm: 0, surf: 0, under: 0, wind: 1, shove: 0, ride: 0, air: 0, step: 0 }; let px = b.x, py = b.y, pz = b.z;
  for (let i = 0; i < (o.secs ?? 14) * hz; i++) { const e = q ? (b.x - q.x) * ax + (b.z - q.z) * az : 99, on = !!q && s.swells.includes(q) && q.h > 0.3 && Math.abs(e) < q.w * 2.2; g.tick(1 / hz, play(s, on)); const v = b.vx * X + b.vz * Z; if (on) { r.under += 1 / hz; r.best = Math.max(r.best, v); r.low = Math.min(r.low, v); r.surf += b.surf / hz; if (b.air) r.air += 1 / hz; } else if (!r.under) r.calm = v; r.wind = Math.min(r.wind, b.wind); for (const ev of g.ev) { if (ev.k === 'shove') r.shove++; if (ev.k === 'surf') r.ride++; } r.step = Math.max(r.step, Math.hypot(b.x - px, b.y - py, b.z - pz) * hz); px = b.x; py = b.y; pz = b.z; } r.along = (b.x - x0) * X + (b.z - z0) * Z; return r;
}
