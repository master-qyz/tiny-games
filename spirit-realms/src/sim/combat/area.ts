/** 持续效果：区域、光束、环绕物、陷阱 */
import type { BeamOp, Element, FxShape, OrbitOp, Payload, TrapOp, ZoneOp } from '../../shared/types';
import { clamp, TAU } from '../../shared/math';
import type { CastCtx, Unit } from '../ents';
import type { World } from '../world';
import { type Beam, cs, here, hyp, MAX_ZONE, type Orbit, playerSide, type Trap, type Zone } from './state';
import { around, baseY, clip, elOf, harms, helps, isFoe, nearestFoe, type Pt } from './geom';
import { area, castOps, emit, muzzle, nest, pointOf, r2, strike, sweepLine } from './ops';
import { calmFx, groundFx, lifeArea, lifeFx, nearestLife } from './life';
import { push } from './motion';
import { useOf } from './summon';

// ───────── 区域 ─────────
export function spawnZone(w: World, c: Unit | null, op: ZoneOp, ctx: CastCtx, at: Pt): Zone {
  const st = cs(w), rot = hyp(ctx.ax - at.x, ctx.az - at.z) > 1 && !ctx.nested ? Math.atan2(ctx.ax - at.x, ctx.az - at.z) : ctx.rot, el = elOf(op.payload, ctx, op.element), tick = Math.max(0.1, op.tick || 0.5), dur = clamp(op.dur, 0.1, 120);
  // 同一反应的领域彼此重叠时只刷新时长，不层层叠加
  if (ctx.key === 'reaction') { const o = st.zones.find(z => z.src === op && z.ctx.follow === ctx.follow && !z.dead && z.caster?.team === c?.team && hyp(z.x - at.x, z.z - at.z) < op.radius * 0.7); if (o) { o.until = Math.max(o.until, w.time + dur); return o; } }
  const z: Zone = { id: w.game.nextId(), caster: c, ctx: { ...ctx, periodic: true, rot, element: op.element ?? ctx.element }, op: { ...op, tick }, el, x: at.x, y: op.follow ? at.y : baseY(w, at.x, at.z, at.y), z: at.z, r: op.radius, until: w.time + dur, next: w.time + Math.min(0.1, tick), dx: Math.sin(rot) * (op.drift ?? 0), dz: Math.cos(rot) * (op.drift ?? 0), reactAt: 0, groundAt: w.time + 0.3, inert: ctx.key === 'reaction' || ctx.depth > 1 || (op.payload.gauge ?? 1) <= 0, src: op };
  st.zones.push(z); if (st.zones.length > MAX_ZONE) endZone(w, st.zones.shift()!, false);
  emit(w, c, op, el, z, rot, { radius: r2(op.radius), dur: r2(dur), tick: r2(tick), follow: op.follow, drift: op.drift, pull: op.pull, heal: helps(op.payload) || undefined }, z.id); return z;
}
/** 拖尾小区域（位移/投射路径） */
export const trailZone = (w: World, c: Unit | null, t: { radius: number; dur: number; tick: number; payload: Payload }, ctx: CastCtx, at: Pt, shape?: FxShape, element?: Element) => {
  if (ctx.round && t.payload.element) shape = t.payload.element === 'fire' ? 'flame' : t.payload.element === 'water' ? 'drop' : shape;
  const z = spawnZone(w, c, { op: 'zone', radius: t.radius, dur: t.dur, tick: t.tick, payload: t.payload, shape, element }, { ...ctx, nested: true }, at); z.reactAt = w.time + 0.5;
};
function endZone(w: World, z: Zone, ops: boolean) { if (z.dead) return; z.dead = true; if (w.time < z.until - 0.05) w.fx({ f: 'end', id: z.id }, z.x, z.z); if (ops && z.op.onEnd) castOps(w, z.caster, z.op.onEnd, nest(z.ctx, z, z.ctx.rot)); }
export function tickZones(w: World, dt: number) {
  const st = cs(w); if (!st.zones.length) return;
  for (const z of [...st.zones]) {
    if (z.dead) continue; const op = z.op;
    if (z.ctx.bond?.cancelled || z.ctx.bond?.closed && z.until > w.time + .001) { endZone(w, z, false); continue; }
    if (op.follow) { if (!here(w, z.caster) || z.caster.hp <= 0) { endZone(w, z, false); continue; } z.x = z.caster.x; z.y = z.caster.y; z.z = z.caster.z; }
    else if (op.drift) { z.x += z.dx * dt; z.z += z.dz * dt; z.y = baseY(w, z.x, z.z, z.y); }
    if (w.time >= z.next) {
      z.next += op.tick; const hc: CastCtx = { ...z.ctx, ox: z.x, oy: z.y, oz: z.z };
      area(w, z.caster, z, z.r, op.payload, { ...hc, depth: Math.max(hc.depth, 0) }, op.element, undefined, undefined);
      if (op.pull) for (const u of around(w, z.x, z.y, z.z, z.r, u => isFoe(z.caster, z.ctx, u))) { const dx = z.x - u.x, dz = z.z - u.z, d = hyp(dx, dz), k = Math.sign(op.pull) * Math.min(Math.abs(op.pull), op.pull > 0 ? Math.max(0, d - 0.4) : 9); if (d > 0.4) push(w, u, dx / d * k, dz / d * k); }
      if (op.onTick) castOps(w, z.caster, op.onTick, nest(z.ctx, z, z.ctx.rot, nearestFoe(w, z.caster, z.ctx, z.x, z.y, z.z, z.r + 6)?.id));
    }
    if (w.time >= z.until) endZone(w, z, true);
  }
  st.zones = st.zones.filter(z => !z.dead);
}

// ───────── 光束 ─────────
export function spawnBeam(w: World, c: Unit | null, op: BeamOp, ctx: CastCtx) {
  const el = elOf(op.payload, ctx, op.element), at = op.at ?? (ctx.nested ? 'origin' : 'self'), src = at === 'origin' || !here(w, c), p = src ? { x: ctx.ox, y: ctx.oy + 0.9, z: ctx.oz } : at === 'aim' || at === 'target' ? raise(pointOf(w, c, op, ctx, 'aim')) : muzzle(c!, ctx.rot, 1.6);
  const d = hyp(ctx.ax - p.x, ctx.az - p.z), pitch = src ? 0 : clamp(Math.atan2(ctx.ay + 0.9 - p.y, Math.max(d, 1)), -0.9, 0.9), tick = Math.max(0.1, op.tick || 0.25);
  const b: Beam = { id: w.game.nextId(), caster: c, ctx: { ...ctx, periodic: true }, op: { ...op, tick, follow: op.follow && !src }, el, ...p, rot: ctx.rot, pitch, until: w.time + Math.max(0.05, Math.min(30, op.dur)), next: w.time }; const l = cs(w).beams; l.push(b); if (l.length > 80) l.shift();
  emit(w, c, op, el, b, b.rot, { length: r2(op.length), width: r2(op.width), dur: r2(op.dur), tick: r2(tick), follow: b.op.follow, pitch: r2(pitch) }, b.id);
}
const raise = (p: Pt): Pt => ({ x: p.x, y: p.y + 0.9, z: p.z });
export function tickBeams(w: World) {
  const st = cs(w); if (!st.beams.length) return; const l = st.beams; st.beams = [];
  const keep = l.filter(b => {
    const { op, caster: c } = b; if (op.follow) { if (!here(w, c) || c.hp <= 0) { w.fx({ f: 'end', id: b.id }, b.x, b.z); return false; } b.rot = c.rot + (op.yaw ?? 0); Object.assign(b, muzzle(c, b.rot, 1.6)); }
    if (w.time >= b.next && b.next < b.until) {
      b.next += op.tick; const cp = Math.cos(b.pitch), dx = Math.sin(b.rot) * cp, dy = Math.sin(b.pitch), dz = Math.cos(b.rot) * cp, len = Math.max(0.5, clip(w, b, dx, dy, dz, op.length, c?.team)), e = { x: b.x + dx * (len + 0.3), y: b.y + dy * len, z: b.z + dz * (len + 0.3) }, hc: CastCtx = { ...b.ctx, rot: b.rot, ox: b.x, oy: b.y, oz: b.z };
      sweepLine(w, c, b, e, op.width / 2, op.payload, hc, new Set(), op.element, op.onHit, true);
      const fx = lifeFx(c, op.payload, b.ctx, b.el); if (fx) for (let s = Math.max(1.5, op.width); s < len - 1; s += Math.max(2.5, op.width * 1.6)) groundFx(w, c, b.x + dx * s, b.z + dz * s, Math.max(0.8, op.width / 2), fx, hc, b.el);
    }
    return w.time < b.until;
  });
  st.beams = keep.concat(st.beams);
}

// ───────── 环绕物 ─────────
export function spawnOrbit(w: World, c: Unit | null, op: OrbitOp, ctx: CastCtx) {
  if (!here(w, c) || c.hp <= 0) { if (op.release) castOps(w, c, op.release, { ...ctx, nested: true }); return; }
  const el = elOf(op.payload, ctx, op.element), n = clamp(Math.round(op.count), 1, 24), l = cs(w).orbits, dur = clamp(op.dur, 0.2, 60), sp = Math.abs(op.speed) || 4;
  // 每个目标的受击间隔 = 相邻两枚环绕物扫过的时间
  l.push({ id: w.game.nextId(), caster: c, ctx: { ...ctx, periodic: true, element: op.element ?? ctx.element }, op, el, until: w.time + dur, hits: new Map(), lifeAt: w.time + 0.1, icd: clamp(TAU / (n * sp), 0.22, 1.2) }); if (l.length > 80) l.shift();
  emit(w, c, op, el, c, ctx.rot, { count: n, radius: r2(op.radius), dur: r2(dur), speed: op.speed }, l[l.length - 1].id);
}
export function tickOrbits(w: World) {
  const st = cs(w); if (!st.orbits.length) return; const l = st.orbits; st.orbits = [];
  const keep = l.filter((o: Orbit) => {
    const c = o.caster, op = o.op; if (!here(w, c) || c.hp <= 0 || o.ctx.bond?.cancelled || o.ctx.bond?.closed && o.until > w.time + .001) { w.fx({ f: 'end', id: o.id }, c.x, c.z); return false; } const hc: CastCtx = { ...o.ctx, ox: c.x, oy: c.y, oz: c.z };
    if (harms(op.payload)) for (const u of around(w, c.x, c.y, c.z, op.radius + 0.7, u => isFoe(c, o.ctx, u) && (o.hits.get(u.id) ?? 0) <= w.time)) { o.hits.set(u.id, w.time + o.icd); strike(w, c, u, op.payload, hc, op.onHit); }
    if (w.time >= o.lifeAt) { o.lifeAt = w.time + 0.5; const fx = lifeFx(c, op.payload, o.ctx, o.el); if (fx) lifeArea(w, c, c.x, c.y, c.z, op.radius + 0.6, fx, hc, o.el); if (helps(op.payload)) strike(w, c, c, op.payload, hc); }
    if (w.time < o.until) return true;
    if (op.release) { const a = c.kind === 'player' ? c.aim : o.ctx, x = c.kind === 'player' ? c.aim.x : o.ctx.ax, y = c.kind === 'player' ? c.aim.y : o.ctx.ay, z = c.kind === 'player' ? c.aim.z : o.ctx.az, f = hyp(x - c.x, z - c.z) > 1, rot = f ? Math.atan2(x - c.x, z - c.z) : c.rot; castOps(w, c, op.release, { ...nest(o.ctx, c, rot, a.target), ax: x, ay: y, az: z }); }
    return false;
  });
  st.orbits = keep.concat(st.orbits);
}

// ───────── 陷阱 ─────────
export function spawnTraps(w: World, c: Unit | null, op: TrapOp, ctx: CastCtx) {
  const p = pointOf(w, c, op, ctx, 'aim'), n = clamp(Math.round(op.count), 1, 16), sp = op.spread ?? (n > 1 ? op.radius * 1.4 : 0), st = cs(w), el = op.element ?? ctx.prism ?? ctx.element, a0 = w.rng.next() * TAU;
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU, q = n === 1 ? 0 : sp * (i % 2 ? 1 : 0.55), x = p.x + Math.sin(a) * q, z = p.z + Math.cos(a) * q, y = baseY(w, x, z, p.y);
    const t: Trap = { id: w.game.nextId(), caster: c, ctx, op, el, x, y, z, armed: w.time + Math.max(0.05, op.arm), until: w.time + clamp(op.dur, 0.5, 180) }; st.traps.push(t); if (st.traps.length > 160) { const o = st.traps.shift()!; w.fx({ f: 'end', id: o.id }, o.x, o.z); }
    emit(w, c, op, el, t, ctx.rot, { radius: r2(op.radius), arm: op.arm, dur: op.dur }, t.id);
  }
}
export function tickTraps(w: World) {
  const st = cs(w); if (!st.traps.length) return;
  for (const t of [...st.traps]) {
    if (t.dead || w.time < t.armed) continue; const u = nearestFoe(w, t.caster, t.ctx, t.x, t.y, t.z, t.op.radius); let go = !!u, tid = u?.id;
    // 生活用途：布在资源点/作物上的陷阱，附近没有敌人、且陷阱本身对其有用时自行触发（火灯笼不会去炸菜地）
    if (!go && w.time > t.armed + 0.4 && playerSide(t.caster, t.ctx) && w.time - t.armed < 1.2) { const e = nearestLife(w, t.x, t.z, t.op.radius + 1.2, calmFx(useOf(t.op.ops, t.el).life, t.ctx)); if (e && !nearestFoe(w, t.caster, t.ctx, t.x, t.y, t.z, 12)) { go = true; tid = e.id; } }
    if (go) { t.dead = true; w.fx({ f: 'end', id: t.id }, t.x, t.z); castOps(w, t.caster, t.op.ops, { ...nest(t.ctx, t, u ? Math.atan2(u.x - t.x, u.z - t.z) : t.ctx.rot, tid), ax: u?.x ?? t.x, ay: u?.y ?? t.y, az: u?.z ?? t.z }); }
    else if (w.time >= t.until) t.dead = true;
  }
  st.traps = st.traps.filter(t => !t.dead);
}
/** 立即清除某单位的跟随类效果（离开世界/死亡） */
export function dropFollowers(w: World, u: Unit) {
  const st = cs(w); for (const z of st.zones) if (z.caster === u && z.op.follow) endZone(w, z, false); st.zones = st.zones.filter(z => !z.dead);
  for (const o of st.orbits) if (o.caster === u) w.fx({ f: 'end', id: o.id }, u.x, u.z); st.orbits = st.orbits.filter(o => o.caster !== u); st.beams = st.beams.filter(b => !(b.caster === u && b.op.follow));
}
