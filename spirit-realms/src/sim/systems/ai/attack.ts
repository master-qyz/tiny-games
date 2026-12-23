/** 招式：选择 → 前摇(锁定朝向 + 预警) → 执行 ops；前摇期间被硬控会打断 */
import type { BeastAttack, CastAnim, SkillOp } from '../../../shared/types';
import type { BeastEnt, Unit } from '../../ents';
import { svc } from '../../services';
import type { World } from '../../world';
import { addTele, brain, d2, def, hasSt, stunned, type Npc, type Tele } from './common';
import { awayFrom, goTo, stand, drive } from './move';
import { sight } from './nav';

type TeleSpec = { kind: 'circle' | 'cone' | 'line'; size: number; angle?: number; at: 'self' | 'target' } | null;
/** 由 ops 推断预警形状 */
export function teleOf(ops: SkillOp[], range: number): TeleSpec {
  for (const o of ops) {
    const at = o.at === 'aim' || o.at === 'target' ? 'target' as const : 'self' as const;
    switch (o.op) {
      case 'melee': return { kind: 'cone', size: o.reach, angle: o.angle, at: 'self' };
      case 'nova': return { kind: 'circle', size: o.radius, at };
      case 'zone': return { kind: 'circle', size: o.radius, at: o.follow || o.at === 'self' ? 'self' : 'target' };
      case 'dash': return { kind: 'line', size: o.dist, at: 'self' };
      case 'beam': return { kind: 'line', size: o.length, at: 'self' };
      case 'proj': return o.pattern === 'rain' ? { kind: 'circle', size: o.area ?? 4, at: o.at === 'self' ? 'self' : 'target' } : o.pattern === 'ring' ? null : { kind: 'line', size: Math.min(range, o.dist), at: 'self' };
      case 'trap': return { kind: 'circle', size: Math.max(o.radius, o.spread ?? 0), at: 'target' };
    }
  }
  return null;
}
export const animOf = (ops: SkillOp[]): CastAnim => { switch (ops[0]?.op) { case 'melee': return 'slash'; case 'proj': case 'chain': return 'shoot'; case 'dash': return 'dash'; case 'nova': return 'smash'; case 'beam': return 'channel'; case 'launch': return 'leap'; case 'summon': return 'raise'; case 'orbit': return 'spin'; default: return 'cast'; } };

/** 出手后需要保持站定的时长：冲刺与跟随光束期间不移动 */
export const holdOf = (ops: SkillOp[]) => ops.reduce((m, o) => Math.max(m, o.op === 'dash' ? (o.delay ?? 0) + o.time : o.op === 'beam' ? Math.min(1.6, o.dur) : 0), 0);

/** 进入前摇：dur 秒后执行 run。期间朝向锁定 rot */
export function windup(w: World, u: Npc, dur: number, tele: TeleSpec, tx: number, ty: number, tz: number, rot: number, run: () => void, hold?: number) {
  const b = brain(u); u.rot = rot; u.anim = 'windup'; u.animLock = dur;
  if (tele) { const self = tele.at === 'self'; addTele(w, u, { kind: tele.kind as Tele['kind'], x: self ? u.x : tx, z: self ? u.z : tz, rot, size: tele.size, angle: tele.angle }, self ? u.y : ty, dur); }
  b.cast = { t: w.time, until: w.time + dur, run, hold };
}
/** 推进前摇；返回 true 表示正在出招（不可移动） */
export function tickCast(w: World, u: Npc, dt: number): boolean {
  const b = brain(u), c = b.cast; if (!c) return false;
  if (c.done === undefined && w.time >= c.until) { c.done = w.time + Math.max(0.35, c.hold ?? 0); u.anim = 'attack'; u.animLock = 0.35; u.lastCombat = w.time; c.run(); }
  if (c.done !== undefined && w.time >= c.done) b.cast = undefined;
  if (u.hp > 0) drive(w, u, dt, 0, 0, 0, u.rot); return true;
}
export function interrupt(w: World, u: Npc) { const b = brain(u); if (b.cast && b.cast.done === undefined) { b.cast = undefined; b.next = w.time + 1; u.animLock = 0; b.interrupted = w.time; } }

/** 可用招式：冷却、距离、阶段、沉默（沉默时只剩第一招） */
export function pick(w: World, u: BeastEnt, atks: BeastAttack[], dist: number): BeastAttack | undefined {
  const b = brain(u), sil = hasSt(u, 'silence'), ok = atks.filter((a, i) => (a.phase ?? 1) <= u.phase && w.time >= (b.cd[a.id] ?? 0) && dist <= a.range && dist >= (a.min ?? 0) && !(sil && i));
  return ok.length ? w.rng.weighted(ok, a => (a.weight ?? 1) * ((a.phase ?? 1) > 1 && a.phase === u.phase ? 1.8 : 1)) : undefined;
}
export function begin(w: World, u: BeastEnt, a: BeastAttack, t: Unit, gap = 1) {
  const b = brain(u), d = def(u), el = a.element ?? d.element, blind = hasSt(u, 'blind') ? 3 : 0;
  let tx = t.x + w.rng.range(-blind, blind), tz = t.z + w.rng.range(-blind, blind); const ty = t.y, rot = Math.atan2(tx - u.x, tz - u.z);
  const spec = a.tele ? a.tele.kind === 'none' ? null : { kind: a.tele.kind, size: a.tele.size, angle: a.tele.angle, at: a.tele.kind === 'circle' ? a.tele.at ?? teleOf(a.ops, a.range)?.at ?? 'self' : 'self' as const } : teleOf(a.ops, a.range);
  const wind = Math.max(0.2, a.windup); b.cd[a.id] = w.time + wind + a.cd; b.next = w.time + wind + 0.35 + gap * w.rng.range(0.6, 1.3);
  w.fx({ f: 'cast', src: u.id, key: 'attack', anim: animOf(a.ops), dur: wind, name: a.name }, u.x, u.z);
  windup(w, u, wind, spec, tx, ty, tz, rot, () => {
    let r = rot; if (!spec) { const n = w.unit(t.id); if (n && n.hp > 0) { tx = n.x; tz = n.z; r = u.rot = Math.atan2(tx - u.x, tz - u.z); } }   // 无预警的招式在出手瞬间重新瞄准
    svc.castOps(w, u, a.ops, svc.makeCtx(u, el, { key: 'ai', atk: u.stats.atk * u.atkMul, spi: u.stats.spi, ax: tx, ay: ty, az: tz, rot: r, target: t.id, ox: u.x, oy: u.y, oz: u.z }));
  }, holdOf(a.ops));
}
/**
 * 通用作战：有招就出，没招就按最快转好的招式调整站位；等待冷却时环绕走位。
 * gap=出招间隔系数。返回 false 表示够不到目标（持续卡住）。
 */
export function fight(w: World, u: BeastEnt, t: Unit, dt: number, speed: number, gap = 1): boolean {
  const b = brain(u), atks = def(u).attacks, dist = d2(u, t) - t.radius, face = Math.atan2(t.x - u.x, t.z - u.z); b.tgt = t.id;
  if (!atks.length) { goTo(w, u, dt, t.x, t.z, speed, t.radius + u.radius + 0.5); return b.stuck < 4; }
  if (w.time >= b.next && Math.abs(t.y - u.y) < 9) {
    const a = pick(w, u, atks, dist);
    if (a && (a.range < 4 || w.time >= (b.losAt ?? 0))) { if (a.range < 4 || sight(w, u.x, u.y, u.z, t.x, t.y, t.z)) { b.stuck = 0; begin(w, u, a, t, gap); return true; } b.losAt = w.time + 0.5; }
  }
  // 站位：以最快可用的招式射程为准
  let want = atks[0], soon = 1e9;
  for (const a of atks) {
    if ((a.phase ?? 1) > u.phase) continue; let c = Math.max(b.next, b.cd[a.id] ?? 0) + a.range * 0.02;
    // 需要拉开距离的招式闲置太久：主动后撤腾出 3 秒，仍无机会则稍后再试
    if ((a.min ?? 0) > 1.5) { const idle = w.time - (b.cd[a.id] ??= w.time); if (idle > 7) b.cd[a.id] = w.time; else if (idle > 4) c = -1; }
    if (c < soon) { soon = c; want = a; }
  }
  const far = Math.max(1, want.range * 0.8), close = Math.min((want.min ?? 0) * 1.15, far * 0.9), blocked = w.time < (b.losAt ?? 0);
  if (dist > far || blocked) { goTo(w, u, dt, t.x, t.z, speed, blocked ? 1 : Math.max(0.4, far * 0.9 + t.radius)); return b.stuck < 5; }
  if (dist < close || dist < u.radius * 0.5) {
    if (u.mode === 'boss' && Math.hypot(u.x - u.home.x, u.z - u.home.z) > u.home.r * 0.65) { goTo(w, u, dt, u.home.x, u.home.z, speed, 1); return true; }   // 后撤不离开场地
    awayFrom(w, u, dt, t.x, t.z, speed * 0.8, face); return true;
  }
  b.stuck = 0; if (soon - w.time > 0.5) { const s = face + (b.side > 0 ? 1.57 : -1.57) + (dist < far * 0.5 ? 0.5 * -b.side : 0); drive(w, u, dt, Math.sin(s), Math.cos(s), speed * 0.35, face); if (w.rng.chance(dt * 0.4)) b.side = -b.side as 1 | -1; } else stand(w, u, dt, face);
  return true;
}
/** 硬控处理：打断前摇并呆立；返回 true 表示本 tick 不能行动 */
export function held(w: World, u: Npc, dt: number): boolean {
  if (!stunned(u)) return false; interrupt(w, u); const sl = hasSt(u, 'sleep'); if (u.animLock <= 0 || !sl) u.anim = sl ? 'sleep' : 'hurt'; if (hasSt(u, 'timestop')) { u.anim = 'idle'; return true; }
  drive(w, u, dt, 0, 0, 0, undefined, sl ? 'sleep' : 'hurt'); return true;
}
