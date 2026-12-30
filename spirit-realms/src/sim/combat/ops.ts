/** 技能 DSL 解释器：castOps 逐条执行 SkillOp[] */
import type { BeamOp, BlinkOp, BuffOp, ChainOp, DashOp, Element, LaunchOp, MeleeOp, NovaOp, Payload, SkillOp } from '../../shared/types';
import type { FxEvent } from '../../shared/protocol';
import { angDiff, clamp } from '../../shared/math';
import type { CastCtx, Ent, Unit } from '../ents';
import { isUnit } from '../ents';
import type { World } from '../world';
import { cs, here, hyp, later, MAX_OPS } from './state';
import { addBuff, addShield, applyStatus, disabled, getStatus } from './status';
import { around, baseY, elOf, harms, helps, isAlly, isFoe, los, mid, nearestFoe, segUnit, type Pt } from './geom';
import { fireProcs, heal, help, hit } from './damage';
import { groundFx, isLife, lifeArea, lifeFx, lifeHit, nearestLife } from './life';
import { sweepZones } from './react';
import { blink, dash, launch } from './motion';
import { spawnProj } from './proj';
import { spawnBeam, spawnOrbit, spawnTraps, spawnZone, trailZone } from './area';
import { batterWalls, spawnPlatforms, spawnSummons, spawnWall } from './summon';
import { special } from './special';

export function castOps(w: World, caster: Unit | null, ops: SkillOp[] | undefined, ctx: CastCtx) {
  if (!ops?.length) return; if (ctx.key === 'ai' && !ctx.nested && !ctx.depth && caster && disabled(caster)) return;
  for (const op of ops) if (op.delay && op.delay > 0) later(w, op.delay, () => exec(w, caster, op, ctx, true), ctx.nested ? null : caster); else exec(w, caster, op, ctx, false);
}
function exec(w: World, caster: Unit | null, op: SkillOp, ctx: CastCtx, late: boolean) {
  if (ctx.batch?.retired && ['zone', 'summon', 'wall', 'trap', 'orbit', 'beam'].includes(op.op)) return;
  if (++cs(w).ops > MAX_OPS) return; if (late && !ctx.nested && caster && (!here(w, caster) || caster.hp <= 0)) return;
  if (ctx.follow && (op.op === 'platform' || op.op === 'buff' || op.op === 'special' && op.id !== 'magnet')) return;
  const bond = ctx.bond;
  if (bond && caster?.kind === 'player') {
    // 到期那一拍还要放出原招的收尾，提前震散才取消。
    if (bond.cancelled && !ctx.nested) return;
    if (op.op === 'buff' || op.op === 'special' && ['parry', 'rebirth', 'link'].includes(op.id)) {
      if (!bond.closed) bond.apply(w, caster, () => {
        if (op.op === 'buff') buff(w, caster, op, ctx); else special(w, caster, op, ctx);
      });
      return;
    }
  }
  if (op.yaw) ctx = turned(w, caster, op.yaw, ctx);
  switch (op.op) {
    case 'melee': return melee(w, caster, op, ctx);
    case 'proj': return spawnProj(w, caster, op, ctx);
    case 'beam': return spawnBeam(w, caster, op, ctx);
    case 'nova': return nova(w, caster, op, ctx);
    case 'zone': { const p = pointOf(w, caster, op, ctx, 'aim'); spawnZone(w, caster, op, ctx, p); return; }
    case 'wall': return spawnWall(w, caster, op, ctx);
    case 'dash': return dashOp(w, caster, op, ctx);
    case 'blink': return blinkOp(w, caster, op, ctx);
    case 'launch': return launchOp(w, caster, op, ctx);
    case 'buff': return buff(w, caster, op, ctx);
    case 'summon': return spawnSummons(w, caster, op, ctx);
    case 'orbit': return spawnOrbit(w, caster, op, ctx);
    case 'chain': return chain(w, caster, op, ctx);
    case 'trap': return spawnTraps(w, caster, op, ctx);
    case 'platform': return spawnPlatforms(w, caster, op, ctx);
    case 'special': return special(w, caster, op, ctx);
  }
}

// ───────── 公共工具（其余 op 文件共用） ─────────
/** 广播 op 特效。p 参数表见 docs/FX.md */
export function emit(w: World, caster: Unit | null, op: SkillOp, el: Element, at: Pt, rot: number, p: Extract<FxEvent, { f: 'op' }>['p'], id?: number) { w.fx({ f: 'op', op: op.op, id, src: caster?.id ?? 0, x: r2(at.x), y: r2(at.y), z: r2(at.z), rot: r2(rot), el, shape: op.shape, p }); }
export const r2 = (v: number) => Math.round(v * 100) / 100;
/** onHit/onEnd 上下文：以 at 为原点；tgt 为刚命中的单位 */
export const nest = (ctx: CastCtx, at: Pt, rot = ctx.rot, target?: number): CastCtx => ({ ...ctx, nested: true, ox: at.x, oy: at.y, oz: at.z, rot, target });
/** 位移越过瞄准点后，把瞄准点改到前方 8m */
const ahead = (c: CastCtx): CastCtx => (c.ax - c.ox) * Math.sin(c.rot) + (c.az - c.oz) * Math.cos(c.rot) < 1 ? { ...c, ax: c.ox + Math.sin(c.rot) * 8, ay: c.oy, az: c.oz + Math.cos(c.rot) * 8 } : c;
/** op.yaw：朝向与瞄准点绕施法者（嵌套时绕触发点）水平旋转 */
function turned(w: World, c: Unit | null, yaw: number, ctx: CastCtx): CastCtx {
  const s = ctx.nested ? { x: ctx.ox, z: ctx.oz } : self(w, c, ctx), dx = ctx.ax - s.x, dz = ctx.az - s.z, co = Math.cos(yaw), si = Math.sin(yaw);
  return { ...ctx, rot: ctx.rot + yaw, ax: s.x + dx * co + dz * si, az: s.z + dz * co - dx * si, target: undefined };
}
export const self = (w: World, c: Unit | null, ctx: CastCtx): Pt => here(w, c) ? { x: c.x, y: c.y, z: c.z } : { x: ctx.ox, y: ctx.oy, z: ctx.oz };
const rangeMul = (c: Unit | null) => (c && getStatus(c, 'farsight') ? 1.25 : 1);
/** 解析作用点 */
export function pointOf(w: World, c: Unit | null, op: SkillOp, ctx: CastCtx, dflt: 'self' | 'aim'): Pt {
  const at = op.at ?? (ctx.nested ? 'origin' : dflt), s = self(w, c, ctx); if (at === 'self') return s; if (at === 'origin') return { x: ctx.ox, y: ctx.oy, z: ctx.oz };
  const max = (op.range ?? 12) * rangeMul(c); if (at === 'target') { const t = w.get(ctx.target); if (t && !t.dead && hyp(t.x - s.x, t.z - s.z) <= Math.max(max, 30)) return { x: t.x, y: t.y, z: t.z }; }
  const dx = ctx.ax - s.x, dz = ctx.az - s.z, d = hyp(dx, dz); if (d <= max) return { x: ctx.ax, y: baseY(w, ctx.ax, ctx.az, Math.max(ctx.ay, s.y - 30)), z: ctx.az };
  const x = s.x + dx / d * max, z = s.z + dz / d * max; return { x, y: baseY(w, x, z, s.y + 3), z };
}
/** 出手点（胸口前方） */
/** 出手点。cap：平射类(光束/环形弹)的最大离地高度，避免巨型单位的招式从人头顶飞过 */
export const muzzle = (u: Unit, rot = u.rot, cap = 3.2): Pt => ({ x: u.x + Math.sin(rot) * Math.min(1.5, u.radius + 0.2), y: u.y + clamp(u.height * 0.62, 0.35, cap), z: u.z + Math.cos(rot) * Math.min(1.5, u.radius + 0.2) });

/** 结算一个单位 + onHit；返回是否对敌命中 */
export function strike(w: World, c: Unit | null, u: Unit, pl: Payload, ctx: CastCtx, onHit?: SkillOp[]): boolean {
  if (!isFoe(c, ctx, u)) { if (!ctx.follow && helps(pl) && isAlly(c, ctx, u)) help(w, c, u, pl, ctx); return false; }
  hit(w, c, u, pl, ctx); if (onHit) castOps(w, c, onHit, nest(ctx, { x: u.x, y: u.y, z: u.z }, hyp(u.x - ctx.ox, u.z - ctx.oz) > 0.3 ? Math.atan2(u.x - ctx.ox, u.z - ctx.oz) : ctx.rot, u.id)); return true;
}
/** 圆形范围瞬时结算（单位 + 生活 + 引爆异元素区域）。ex=排除的单位 */
export function area(w: World, c: Unit | null, at: Pt, r: number, pl: Payload, ctx: CastCtx, opEl?: Element, onHit?: SkillOp[], ex?: number, ground = true) {
  const hc: CastCtx = { ...ctx, ox: at.x, oy: at.y, oz: at.z }, el = elOf(pl, ctx, opEl), h = helps(pl), f = harms(pl) || (pl.gauge ?? 1) > 0; hc.element = opEl ?? ctx.element;
  for (const u of around(w, at.x, at.y, at.z, r, u => u.id !== ex && ((f && isFoe(c, ctx, u)) || (h && isAlly(c, ctx, u))))) strike(w, c, u, pl, hc, onHit);
  const l = lifeArea(w, c, at.x, at.y, at.z, r, lifeFx(c, pl, ctx, el), hc, el, ground); lifeOnHit(w, c, l, hc, onHit);
  if ((pl.gauge ?? 1) > 0) sweepZones(w, c, at.x, at.y, at.z, r, el, ctx); if (!ctx.follow && pl.power > 0) batterWalls(w, c, at.x, at.z, r, pl.power * ctx.atk * ctx.mul);
}
/** 命中生活目标同样触发 onHit（每次最多 3 个，避免成片作物引发风暴） */
export function lifeOnHit(w: World, c: Unit | null, l: Ent[], ctx: CastCtx, onHit?: SkillOp[]) { if (onHit) for (const e of l.filter(e => e.kind !== 'drop').slice(0, 3)) castOps(w, c, onHit, nest(ctx, { x: e.x, y: e.y, z: e.z }, Math.atan2(e.x - ctx.ox, e.z - ctx.oz), e.id)); }

// ───────── 瞬发 op ─────────
function melee(w: World, c: Unit | null, op: MeleeOp, ctx: CastCtx) {
  const hits = clamp(Math.round(op.hits ?? 1), 1, 24), el = elOf(op.payload, ctx, op.element), fx = lifeFx(c, op.payload, ctx, el);
  for (let i = 0; i < hits; i++) {
    const run = () => {
      const p = pointOf(w, c, op, ctx, 'self'), rot = ctx.rot, big = c ? c.radius * 0.7 : 0, reach = op.reach + big, half = op.angle / 2, up = Math.max(2, reach * 0.55), hc: CastCtx = { ...ctx, element: op.element ?? ctx.element, ox: p.x, oy: p.y, oz: p.z };
      emit(w, c, op, el, p, rot, { reach: r2(reach), angle: r2(op.angle), i, hits });
      const inCone = (e: Ent) => { const dx = e.x - p.x, dz = e.z - p.z, d = hyp(dx, dz); return d < e.radius + 0.7 || op.angle >= 6.2 || Math.abs(angDiff(rot, Math.atan2(dx, dz))) <= half + Math.asin(Math.min(1, e.radius / Math.max(d, 0.1))); };
      const eye = { x: p.x, y: p.y + 1, z: p.z }, h = helps(op.payload);
      for (const u of around(w, p.x, p.y, p.z, reach, u => (isFoe(c, ctx, u) || (h && isAlly(c, ctx, u))) && inCone(u), up)) if (hyp(u.x - p.x, u.z - p.z) < 1.6 || los(w, eye, { x: u.x, y: mid(u), z: u.z }, c?.team)) strike(w, c, u, op.payload, hc, op.onHit);
      const l = lifeArea(w, c, p.x, p.y, p.z, reach, fx, hc, el, false, inCone); lifeOnHit(w, c, l, hc, op.onHit);
      if (!ctx.follow && op.payload.power > 0) batterWalls(w, c, p.x, p.z, reach, op.payload.power * ctx.atk * ctx.mul);
      if (fx) groundFx(w, c, p.x + Math.sin(rot) * reach * 0.55, p.z + Math.cos(rot) * reach * 0.55, Math.max(0.8, reach * 0.5), fx, hc, el);
    };
    if (i === 0) run(); else later(w, i * (op.interval ?? 0.14), () => { if (!c || ctx.nested || (here(w, c) && c.hp > 0)) run(); }, ctx.nested ? null : c);
  }
}
function nova(w: World, c: Unit | null, op: NovaOp, ctx: CastCtx) {
  const p = pointOf(w, c, op, ctx, 'self'), el = elOf(op.payload, ctx, op.element); emit(w, c, op, el, p, ctx.rot, { radius: r2(op.radius), heal: helps(op.payload) || undefined }); area(w, c, p, op.radius, op.payload, ctx, op.element, op.onHit);
}
/** 沿线段扫过的单位/生活目标，各只命中一次 */
export function sweepLine(w: World, c: Unit | null, a: Pt, b: Pt, r: number, pl: Payload, ctx: CastCtx, seen: Set<number>, opEl?: Element, onHit?: SkillOp[], groundEvery = true) {
  const el = elOf(pl, ctx, opEl), fx = lifeFx(c, pl, ctx, el), h = helps(pl), hc: CastCtx = { ...ctx, element: opEl ?? ctx.element, ox: a.x, oy: a.y, oz: a.z }, us: Unit[] = [], ls: Ent[] = [];
  w.each((a.x + b.x) / 2, (a.z + b.z) / 2, hyp(b.x - a.x, b.z - a.z) / 2 + r + 1.5, e => {
    if (seen.has(e.id)) return; if (isUnit(e)) { if (e.hp > 0 && (isFoe(c, ctx, e) || (h && isAlly(c, ctx, e))) && segUnit(a.x, a.y, a.z, b.x, b.y, b.z, e, r + 0.4) >= 0) us.push(e); }
    else if (fx && isLife(e) && (e.kind !== 'node' || e.hp > 0) && segUnit(a.x, a.y, a.z, b.x, b.y, b.z, e, r + 0.8) >= 0) ls.push(e);
  });
  for (const u of us) { seen.add(u.id); strike(w, c, u, pl, hc, onHit); }
  const ok: Ent[] = []; for (const e of ls) { seen.add(e.id); if (lifeHit(w, c, e, fx!, hc, el)) ok.push(e); } lifeOnHit(w, c, ok, hc, onHit);
  if (fx && groundEvery) groundFx(w, c, b.x, b.z, Math.max(0.8, r), fx, hc, el);
}
/** 幻技里的突进与瞬移也算闪避；普攻自带的那一小步（双匕、拳套的末式）不算 */
const darted = (w: World, c: Unit, ctx: CastCtx) => { if (ctx.key !== 'basic') fireProcs(w, c, 'dash', c, ctx); };
/** 走到目标身前的距离 */
export const short = (c: Unit, t: Unit) => Math.max(0.3, hyp(t.x - c.x, t.z - c.z) - t.radius - c.radius - 0.2);
function dashOp(w: World, c: Unit | null, op: DashOp, ctx: CastCtx) {
  if (!here(w, c) || c.hp <= 0 || (c.kind === 'summon' && c.form === 'totem')) return;
  const rot = op.dir === 'back' ? ctx.rot + Math.PI : op.dir === 'move' && c.kind === 'player' ? c.rot : ctx.rot, el = elOf(op.payload, ctx, op.element), seen = new Set<number>(), wd = (op.width ?? 1.6) / 2 + c.radius * 0.5; let last: Pt = { x: c.x, y: c.y + 0.8, z: c.z }, acc = 0;
  // AI 的扑击（只在终点造成伤害）停在目标身前，避免越过近身目标
  let len = op.dist; if (c.kind !== 'player' && !op.payload && op.onEnd && op.dir !== 'back') { const t = w.unit(ctx.target); if (t && t.hp > 0) len = Math.min(len, short(c, t)); }
  emit(w, c, op, el, c, rot, { dist: r2(len), time: op.time, width: r2(wd * 2), trail: op.trail ? op.trail.radius : undefined });
  const drop = (p: Pt) => { if (op.trail) trailZone(w, c, op.trail, ctx, p, op.shape, op.element); }; drop(c);
  dash(w, c, rot, len, op.time, {
    invuln: op.invuln, hop: true, step: () => { const now = { x: c.x, y: c.y + 0.8, z: c.z }; acc += hyp(now.x - last.x, now.z - last.z); if (op.payload) sweepLine(w, c, last, now, wd, op.payload, { ...ctx, rot }, seen, op.element, op.onHit); if (op.trail && acc >= Math.max(1.4, op.trail.radius * 1.3)) { acc = 0; drop(c); } last = now; },
    end: () => { if (op.onEnd) castOps(w, c, op.onEnd, ahead(nest(ctx, { x: c.x, y: c.y, z: c.z }, rot, ctx.target))); },
  });
  darted(w, c, ctx);
}
function blinkOp(w: World, c: Unit | null, op: BlinkOp, ctx: CastCtx) {
  if (!here(w, c) || c.hp <= 0 || (c.kind === 'summon' && c.form === 'totem')) return; const a = { x: c.x, y: c.y + 0.8, z: c.z }, el = elOf(op.payload, ctx, op.element);
  let d = op.dist; if (op.at === 'target' || op.at === 'aim') { const p = pointOf(w, c, { ...op, range: op.range ?? op.dist }, ctx, 'aim'); d = Math.min(op.dist, hyp(p.x - c.x, p.z - c.z)); }
  else if (c.kind !== 'player' && !op.payload) { const t = w.unit(ctx.target); if (t && t.hp > 0) d = Math.min(d, short(c, t)); }   // AI 瞬移停在目标身前，后续招式才能命中
  const e = blink(w, c, ctx.rot, d); emit(w, c, op, el, { x: a.x, y: a.y - 0.8, z: a.z }, ctx.rot, { dist: r2(hyp(e.x - a.x, e.z - a.z)), x2: r2(e.x), y2: r2(e.y), z2: r2(e.z) });
  if (op.payload) { const seen = new Set<number>(); sweepLine(w, c, a, { x: e.x, y: e.y + 0.8, z: e.z }, 1.1, op.payload, ctx, seen, op.element); }
  if (op.onEnd) castOps(w, c, op.onEnd, ahead(nest(ctx, e, ctx.rot, ctx.target))); darted(w, c, ctx);
}
function launchOp(w: World, c: Unit | null, op: LaunchOp, ctx: CastCtx) {
  if (!here(w, c) || c.hp <= 0) return; emit(w, c, op, op.element ?? ctx.prism ?? ctx.element, c, ctx.rot, { up: op.up, forward: op.forward, glide: op.glide, radius: op.allies }); launch(w, c, op.up, ctx.rot, op.forward, op.glide);
  if (op.allies) for (const u of around(w, c.x, c.y, c.z, op.allies, u => u !== c && isAlly(c, ctx, u) && u.kind !== 'summon')) launch(w, u, op.up, ctx.rot, op.forward, op.glide);
}
function buff(w: World, c: Unit | null, op: BuffOp, ctx: CastCtx) {
  const s = self(w, c, ctx), r = op.radius ?? 12, el = op.element ?? ctx.prism ?? ctx.element; let l: Unit[] = [];
  if (op.who === 'self') { if (here(w, c)) l = [c]; } else if (op.who === 'allies') l = around(w, s.x, s.y, s.z, r, u => isAlly(c, ctx, u), 12);
  else { l = c ? [...w.units.values()].filter(u => u.hp > 0 && (u.kind === 'beast' || u.kind === 'summon') && u.owner === c.id && hyp(u.x - s.x, u.z - s.z) < 60) : []; if (!l.length && here(w, c)) l = [c]; }        // 没有随行时惠及自身，保证组合不落空
  if (!l.length) return; emit(w, c, op, el, s, ctx.rot, { radius: op.who === 'self' ? 0 : r2(r), dur: op.dur, who: op.who, name: op.name });
  const id = op.id ?? `${ctx.skillId ?? ctx.species ?? ctx.key}:${op.name ?? 'buff'}`, k = ctx.spi * ctx.mul;
  for (const u of l) {
    if (u.hp <= 0) continue; if (op.stats || op.procs || op.name) addBuff(w, u, { id, name: op.name ?? '幻技增益', dur: op.dur, stats: op.stats, procs: op.procs, src: c?.id });
    for (const x of op.status ?? []) applyStatus(w, u, x, c, ctx.atk); if (op.shield) addShield(w, u, op.shield * k, Math.max(4, op.dur)); if (op.heal) heal(w, c, u, op.heal * k);
  }
}
/** 弹跳链：优先敌人；从资源点出发或附近无敌人时在生活目标间跳跃；单体时在原目标上回弹(45%) */
function chain(w: World, c: Unit | null, op: ChainOp, ctx: CastCtx) {
  const el = elOf(op.payload, ctx, op.element), s = pointOf(w, c, { ...op, at: op.at === 'origin' ? 'origin' : ctx.nested && !op.at ? 'origin' : 'self' }, ctx, 'self'), range = op.range ?? 14, seen = new Set<number>(), fall = op.falloff ?? 0.85, fx = lifeFx(c, op.payload, ctx, el), pts: Pt[] = [{ x: s.x, y: s.y + 1, z: s.z }];
  const from = w.get(ctx.target), first = !ctx.nested || !from; let life = !!from && !isUnit(from), cur: Pt = s, left = clamp(Math.round(op.jumps), 0, 30) + (first ? 1 : 0), k = 1, prev: Ent | undefined;
  if (!first) { seen.add(from!.id); prev = from; }
  for (let i = 0; left > 0; i++, left--) {
    const r = i === 0 && first ? range : op.jumpRange; let t: Ent | undefined;
    if (i === 0 && first && from && hyp(from.x - s.x, from.z - s.z) <= range && (isUnit(from) ? isFoe(c, ctx, from) : fx && isLife(from))) t = from;
    if (!t && i === 0 && first) t = nearestFoe(w, c, ctx, ctx.ax, ctx.ay, ctx.az, 4, seen);
    if (!t && !life) t = nearestFoe(w, c, ctx, cur.x, cur.y, cur.z, r, seen);
    if (!t && fx) { t = i === 0 && first ? nearestLife(w, ctx.ax, ctx.az, 3, fx, seen) ?? nearestLife(w, cur.x, cur.z, r, fx, seen) : nearestLife(w, cur.x, cur.z, r, fx, seen); if (t) life = true; }
    if (!t && prev && !prev.dead && (!isUnit(prev) || prev.hp > 0)) { t = prev; k *= 0.45; if (k < 0.12) break; }
    if (!t) break; const hc: CastCtx = { ...ctx, element: op.element ?? ctx.element, mul: ctx.mul * k, ox: cur.x, oy: cur.y, oz: cur.z };
    if (isUnit(t)) { pts.push({ x: t.x, y: mid(t), z: t.z }); hit(w, c, t, op.payload, hc); } else if (fx) { pts.push({ x: t.x, y: t.y + 0.6, z: t.z }); lifeHit(w, c, t, lifeFx(c, op.payload, hc, el) ?? fx, hc, el); }
    seen.add(t.id); prev = t; cur = { x: t.x, y: t.y, z: t.z }; k *= fall;
  }
  if (pts.length === 1) { if (ctx.nested) return; const p = pointOf(w, c, { ...op, at: 'aim', range }, ctx, 'aim'); pts.push({ x: p.x, y: p.y + 0.3, z: p.z }); lifeArea(w, c, p.x, p.y, p.z, 1.2, fx, ctx, el); }
  // 雷鳗单靶回跳的点几乎重合。只抬高特效起点，命中和元素反应仍用原招。
  const bolt = ctx.round && op.shape === 'spark';
  if (bolt && pts.every(t => hyp(t.x - s.x, t.z - s.z) < .5)) pts[0].y += 4;
  emit(w, c, op, bolt ? 'thunder' : el, pts[0], ctx.rot, { n: pts.length, pts: pts.map(p => `${r2(p.x)},${r2(p.y)},${r2(p.z)}`).join(';') });
}
