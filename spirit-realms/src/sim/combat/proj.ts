/** 投射物：扇形/环形/连射/天降；追踪、穿透、弹射、回旋、滚雪球、拖尾；考虑高度、地形与墙体 */
import type { ProjOp, WorldFx } from '../../shared/types';
import { angDiff, clamp, TAU } from '../../shared/math';
import type { CastCtx, Ent, Unit } from '../ents';
import { isUnit } from '../ents';
import type { World } from '../world';
import { cs, here, hyp, later, MAX_PROJ, type Proj } from './state';
import { baseY, elOf, harms, helps, isAlly, isFoe, landAt, mid, nearestFoe, rayCol, segUnit, type Pt } from './geom';
import { area, castOps, emit, lifeOnHit, muzzle, nest, pointOf, r2, self, strike } from './ops';
import { groundFx, isLife, lifeArea, lifeFx, lifeHit, nearestLife, wants } from './life';
import { sweepZones } from './react';
import { trailZone } from './area';

/** gravity ≤3 视为倍率(×20)，否则为 m/s²；homing ≤1.5 视为档位(×6)，否则为弧度/秒 */
const gOf = (op: ProjOp) => { const g = op.gravity ?? 0; return g <= 0 ? 0 : g <= 3 ? g * 20 : g; };
const turnOf = (op: ProjOp) => { const h = op.homing ?? 0; return h <= 0 ? 0 : h <= 1.5 ? h * 6 : Math.min(h, 14); };

export function spawnProj(w: World, c: Unit | null, op: ProjOp, ctx: CastCtx) {
  const n = clamp(Math.round(op.count), 1, 40), pat = op.pattern ?? 'fan'; if (pat === 'rain') return rain(w, c, op, ctx, n);
  const shot = (i: number) => {
    const alive = here(w, c) && c.hp > 0, near = ctx.nested && alive && hyp(c.x - ctx.ox, c.z - ctx.oz) < 1.2 && Math.abs(c.y - ctx.oy) < 2;   // 以自身为原点的触发(释放/冲刺结束/受击)仍朝瞄准点射出
    const at = op.at ?? (ctx.nested && !near ? 'origin' : 'aim'); let s: Pt, dir: { x: number; y: number; z: number }, rot = ctx.rot;
    const tgt = ctx.nested && at === 'origin' ? undefined : w.get(ctx.target);
    if (at === 'origin' || !alive) { s = { x: ctx.ox, y: ctx.oy + 0.8, z: ctx.oz }; dir = level(rot); }
    else {
      const from = self(w, c, ctx), aim: Pt = tgt && !tgt.dead && (!isUnit(tgt) || tgt.hp > 0) && (at === 'target' || hyp(tgt.x - ctx.ax, tgt.z - ctx.az) < 4) ? { x: tgt.x, y: isUnit(tgt) ? mid(tgt) : tgt.y + 0.4, z: tgt.z } : soft(w, c, ctx) ?? { x: ctx.ax, y: ctx.ay + 0.2, z: ctx.az };
      if (hyp(aim.x - from.x, aim.z - from.z) > 0.3) rot = Math.atan2(aim.x - from.x, aim.z - from.z);
      s = muzzle(c, rot, pat === 'ring' ? 1 : 3.2); const d = hyp(aim.x - s.x, aim.z - s.z), g = gOf(op);
      if (pat === 'ring') dir = level(rot);
      else if (g) { const t = clamp(d, 0.5, op.dist) / op.speed; dir = { x: Math.sin(rot), y: clamp((aim.y - s.y + 0.5 * g * t * t) / t / op.speed, -1.5, 2.5), z: Math.cos(rot) }; }
      else { const dy = aim.y - s.y, l = hyp(Math.max(d, 0.6), dy); dir = { x: Math.sin(rot) * Math.max(d, 0.6) / l, y: dy / l, z: Math.cos(rot) * Math.max(d, 0.6) / l }; }
    }
    let off = 0;
    if (pat === 'ring') { off = i / n * TAU; if (op.at === 'aim' || op.at === 'target') { const p = pointOf(w, c, op, ctx, 'aim'); s = { x: p.x, y: p.y + 0.8, z: p.z }; } }
    else if (pat === 'fan') { const sp = op.spread ?? Math.min(2.2, 0.13 * (n - 1)); off = n > 1 ? (i / (n - 1) - 0.5) * sp : 0; }
    else off = n > 1 ? w.rng.range(-0.5, 0.5) * (op.spread ?? 0.12) : 0;
    if (off) { const co = Math.cos(off), si = Math.sin(off); dir = { x: dir.x * co + dir.z * si, y: dir.y, z: dir.z * co - dir.x * si }; }
    launchProj(w, c, op, ctx, s, dir, pat === 'ring' || (ctx.nested && at === 'origin') ? undefined : tgt && isUnit(tgt) ? tgt.id : undefined, false, n);
  };
  const gap = op.interval ?? (pat === 'burst' ? 0.09 : 0);
  for (let i = 0; i < n; i++) if (gap > 0 && i) later(w, i * gap, () => { if (!c || ctx.nested || (here(w, c) && c.hp > 0)) shot(i); }, ctx.nested ? null : c); else shot(i);
}
const level = (rot: number) => ({ x: Math.sin(rot), y: 0, z: Math.cos(rot) });
/** 玩家瞄准点附近 1.8m 内有敌人时自动修正到其身体中心 */
const soft = (w: World, c: Unit | null, ctx: CastCtx): Pt | undefined => { if (c?.kind !== 'player') return undefined; const u = nearestFoe(w, c, ctx, ctx.ax, ctx.ay, ctx.az, 1.8); return u && { x: u.x, y: mid(u), z: u.z }; };

/** 天降：首枚落在中心（或范围内敌人），其余一半锁定敌人、一半随机散布 */
function rain(w: World, c: Unit | null, op: ProjOp, ctx: CastCtx, n: number) {
  const p = pointOf(w, c, op, ctx, 'aim'), R = op.area ?? 3, gap = op.interval ?? 0.09, tgt0 = w.unit(ctx.target);
  for (let i = 0; i < n; i++) {
    const drop = () => {
      let x = p.x, z = p.z; const foes: Unit[] = []; w.eachUnit(p.x, p.z, R + 1, e => { if (isFoe(c, ctx, e) && Math.abs(e.y - p.y) < 8) foes.push(e); });
      if (i === 0 && tgt0 && tgt0.hp > 0 && hyp(tgt0.x - p.x, tgt0.z - p.z) < R + 2) { x = tgt0.x; z = tgt0.z; } else if (foes.length && i % 2 === 0) { const u = w.rng.pick(foes); x = u.x; z = u.z; } else if (i > 0) { const a = w.rng.next() * TAU, q = Math.sqrt(w.rng.next()) * R; x += Math.sin(a) * q; z += Math.cos(a) * q; }
      const y = baseY(w, x, z, p.y + 2), h = clamp(op.dist, 8, 18), sx = w.rng.range(-2, 2), sz = w.rng.range(-2, 2), l = hyp(sx, h, sz);
      launchProj(w, c, op, ctx, { x: x - sx, y: y + h, z: z - sz }, { x: sx / l, y: -h / l, z: sz / l }, undefined, true, n);
    };
    if (i * gap > 0) later(w, i * gap, drop, null); else drop();
  }
}
/** 低空射出的平射弹压到齐胸高度（悬浮/巨型单位的环形弹也能命中地面目标）；真正的高空施放保持水平 */
const hugOf = (h: number) => h > 4.5 || !(h > -1) ? undefined : clamp(h, 0.6, 1.1);
function launchProj(w: World, c: Unit | null, op: ProjOp, ctx: CastCtx, s: Pt, d: { x: number; y: number; z: number }, tgt: number | undefined, isRain: boolean, n: number) {
  const st = cs(w), el = elOf(op.payload, ctx, op.element), sp = clamp(op.speed, 1, 90), g = isRain ? 0 : gOf(op);
  const p: Proj = { id: w.game.nextId(), caster: c, ctx, op, el, x: s.x, y: s.y, z: s.z, vx: d.x * sp, vy: d.y * sp, vz: d.z * sp, speed: sp, left: isRain ? 60 : Math.max(0.5, op.dist), trav: 0, r: op.radius, age: 0, hits: new Set(), pierce: Math.round(op.pierce ?? 0), bounce: Math.round(op.bounce ?? 0), back: false, rain: isRain, g, turn: isRain ? 0 : turnOf(op), tgt, retarget: 0, life: 1 + Math.max(0, Math.round(op.pierce ?? 0)), trailAt: 0, trails: 0, frozen: 0, hug: d.y === 0 && !g && !isRain ? hugOf(s.y - landAt(w, s.x, s.z)) : undefined };
  if (ctx.nested && ctx.target !== undefined && !isRain) p.skip = ctx.target;        // 命中后分裂出的弹体不再打刚命中的目标（0.25s 内）
  st.projs.push(p); if (st.projs.length > MAX_PROJ) finish(w, st.projs.shift()!, false, false);
  emit(w, c, op, el, p, Math.atan2(p.vx, p.vz), { vx: r2(p.vx), vy: r2(p.vy), vz: r2(p.vz), speed: r2(sp), dist: r2(p.left), radius: r2(op.radius), gravity: g || undefined, homing: p.turn ? r2(p.turn) : undefined, target: tgt, boomerang: op.boomerang, grow: op.grow, hug: p.hug ? r2(p.hug) : undefined, pattern: isRain ? 'rain' : op.pattern, n }, p.id);
}

const scale = (p: Proj) => p.op.grow ? Math.min(4, 1 + p.op.grow * p.trav) : 1;
const pctx = (p: Proj): CastCtx => { const k = scale(p), l = hyp(p.vx, p.vz) || 1; return { ...p.ctx, element: p.op.element ?? p.ctx.element, mul: p.ctx.mul * Math.min(3, k), ox: p.x - p.vx / l, oy: p.y, oz: p.z - p.vz / l, rot: Math.atan2(p.vx, p.vz), nested: false }; };
/** 结束：天降弹落地造成范围伤害；其余在终点施放 onEnd 并对地面产生一次生活作用 */
function finish(w: World, p: Proj, hit: boolean, act = true) {
  w.fx({ f: 'projEnd', id: p.id, x: r2(p.x), y: r2(p.y), z: r2(p.z), hit }); if (!act) return; const c = pctx(p), at = { x: p.x, y: p.y, z: p.z };
  if (p.rain) area(w, p.caster, at, p.r * scale(p) + 0.8, p.op.payload, { ...c, nested: p.ctx.nested }, p.op.element, p.op.onHit);
  else if (!hit) { const fx = lifeFx(p.caster, p.op.payload, c, p.el); if (fx) { const l = lifeArea(w, p.caster, at.x, at.y, at.z, Math.max(0.9, p.r), fx, c, p.el, true, e => !p.hits.has(e.id)); lifeOnHit(w, p.caster, l, c, p.op.onHit); } }
  if (!p.rain && (p.op.payload.gauge ?? 1) > 0) sweepZones(w, p.caster, at.x, at.y, at.z, p.r, p.el, c);
  if (p.op.onEnd && !p.back) castOps(w, p.caster, p.op.onEnd, nest(c, { x: at.x, y: landing(w, at), z: at.z }, c.rot, undefined));
}
const landing = (w: World, p: Pt) => { const l = landAt(w, p.x, p.z); return Number.isFinite(l) && p.y - l < 2.2 ? Math.max(l, p.y - 1) : p.y - 0.5; };

export function tickProjs(w: World, dt: number) {
  const st = cs(w); if (!st.projs.length) return; const l = st.projs; st.projs = []; const keep: Proj[] = [];
  for (const p of l) if (step(w, p, dt)) keep.push(p);
  st.projs = keep.concat(st.projs);
}
/** 推进一枚；返回是否存活 */
function step(w: World, p: Proj, dt: number): boolean {
  if (p.frozen > w.time) return true; p.age += dt; if (p.age > 10) { finish(w, p, false); return false; }
  const c = p.caster, foeCtx = p.ctx;
  // 回旋：到达最远处后折返，回到施法者手中结束
  if (p.back) {
    if (!here(w, c) || c.hp <= 0) { finish(w, p, true); return false; } const dx = c.x - p.x, dy = c.y + c.height * 0.5 - p.y, dz = c.z - p.z, d = hyp(dx, dy, dz);
    if (d < 1 + p.speed * dt) { finish(w, p, true, false); return false; } const s = p.speed * 1.15; p.vx = dx / d * s; p.vy = dy / d * s; p.vz = dz / d * s;
  } else if (p.turn) steer(w, p, dt);
  if (p.g) p.vy -= p.g * dt;
  const r = p.r * scale(p), v = hyp(p.vx, p.vy, p.vz) || 1, hv = hyp(p.vx, p.vz); let len = v * dt; if (!p.back && !p.rain && !p.g) len = Math.min(len, p.left); const k = len / v, ax = p.x, ay = p.y, az = p.z; let bx = ax + p.vx * k, by = ay + p.vy * k, bz = az + p.vz * k, end = false, bounced = false, t1 = 1, nx = 0, nz = 0;
  // 墙体与建筑/巨石（己方召唤墙放行；生活实体由下方命中流程处理）
  const fx = p.op.grow ? lifeFx(c, p.op.payload, pctx(p), p.el) : p.fx === undefined ? (p.fx = lifeFx(c, p.op.payload, p.ctx, p.el)) : p.fx;
  if (!p.rain) { const h = rayCol(w, ax, ay, az, bx, by, bz, c?.team ?? (p.ctx.fac ? 'P' : undefined), Math.min(r * 0.5, 0.3)); if (h) { const e = h.id > 0 ? w.ents.get(h.id) : undefined; if (e?.kind === 'wall' && c && !p.ctx.follow) hitWall(w, e, p.op.payload.power * p.ctx.atk * p.ctx.mul); if (!(e && fx && isLife(e) && (p.pierce > 0 || p.hits.has(e.id)))) { t1 = h.t; nx = h.nx; nz = h.nz; end = true; } } }
  if (t1 < 1) { bx = ax + (bx - ax) * t1; by = ay + (by - ay) * t1; bz = az + (bz - az) * t1; }
  // 地面：抛物弹与带终结效果的弹体触地即止，平射弹贴地滑行，陡坡阻挡
  const g = p.rain ? Math.max(landAt(w, bx, bz), w.ground(bx, bz, ay)) : landAt(w, bx, bz);
  if (by < g + 0.05) {
    if (p.rain) { p.x = bx; p.y = g; p.z = bz; finish(w, p, true); return false; }
    const g0 = landAt(w, ax, az), run = hyp(bx - ax, bz - az), slope = run > 0.05 && Number.isFinite(g0) ? (g - g0) / run : 0, dive = hv > 0.1 ? -p.vy / hv : 9;
    if (p.bounce > 0 && p.g) { p.bounce--; p.vy = Math.max(2.5, Math.abs(p.vy) * 0.62); by = g + 0.1; bounced = true; }
    else if (p.g || slope > 1.5 || (p.op.onEnd && dive + slope > 0.16)) { by = g + 0.05; end = true; nx = -Math.sin(Math.atan2(p.vx, p.vz)); nz = -Math.cos(Math.atan2(p.vx, p.vz)); }
    else { by = g + Math.min(0.45, r + 0.15); if (p.vy < 0 && hv > 0.1) { const q = p.speed / hv; p.vx *= q; p.vz *= q; p.vy = 0; } }
  }
  else if (p.hug && p.vy === 0 && !end && by > g + p.hug) by = Math.max(g + p.hug, by - hyp(bx - ax, bz - az) * 1.2);
  p.x = bx; p.y = by; p.z = bz; const moved = hyp(bx - ax, by - ay, bz - az); p.trav += moved; if (!p.back) p.left -= moved;
  if (p.rain) return true;
  if (p.op.trail && p.trav >= p.trailAt && p.trails < 12) { p.trailAt = p.trav + Math.max(1.6, p.op.trail.radius * 1.6); p.trails++; trailZone(w, c, p.op.trail, p.ctx, { x: p.x, y: Math.max(landing(w, p), by - 1.2), z: p.z }, p.op.shape, p.op.element); }
  // 命中
  const mine = p.life === 1 && !p.back ? w.get(p.tgt) : undefined, bed = mine?.kind === 'plot' && !mine.dead ? mine.id : undefined;      // 已认领地块的弹体不会半路浇在别的苗上
  const cand: { e: Ent; t: number }[] = [], heals = helps(p.op.payload), bad = harms(p.op.payload) || (p.op.payload.gauge ?? 1) > 0 || !!p.op.onHit;
  w.each((ax + bx) / 2, (az + bz) / 2, hyp(bx - ax, bz - az) / 2 + r + 1.6, e => {
    if (p.hits.has(e.id) || (e.id === p.skip && p.age < 0.25)) return;
    if (isUnit(e)) { if (!((bad && isFoe(c, foeCtx, e)) || (heals && e !== c && isAlly(c, foeCtx, e)))) return; } else if (!fx || !isLife(e) || (bed !== undefined && e.kind === 'plot' && e.id !== bed) || (p.life <= 0 && !solid(e)) || (e.kind === 'node' && e.hp <= 0)) return;
    const t = segUnit(ax, ay, az, bx, by, bz, e, isUnit(e) ? r : r + (solid(e) ? 0.35 : 0.5)); if (t >= 0) cand.push({ e, t });
  });
  if (cand.length) {
    cand.sort((a, b) => a.t - b.t);
    for (const { e, t } of cand) {
      p.hits.add(e.id); const q = pctx(p), hx = ax + (bx - ax) * t, hy = ay + (by - ay) * t, hz = az + (bz - az) * t;
      if (isUnit(e)) { const foe = strike(w, c, e, p.op.payload, q, p.op.onHit); if (!foe && (harms(p.op.payload) || p.op.onHit)) continue; if ((p.op.payload.gauge ?? 1) > 0) sweepZones(w, c, hx, e.y, hz, r, p.el, q); }
      else {
        const keen = !solid(e) && e.kind !== 'drop' && wants(e, fx!), ok = lifeHit(w, c, e, fx!, q, p.el); if (ok) { groundFx(w, c, e.x, e.z, 0.8, fx!, q, p.el); lifeOnHit(w, c, [e], q, p.op.onHit); }
        if (!solid(e)) {
          if (!ok || e.kind === 'drop') continue; p.life--;
          // 太平时节：落在田里、草丛上的弹体用尽穿透后继续弹向下一处活计；带落点效果的就地绽开，而不是掠过整片田地飞到远处
          if (keen && p.life <= 0 && !p.g && !p.back && !p.op.boomerang && !w.unit(p.tgt) && !nearestFoe(w, c, foeCtx, hx, hy, hz, 14)) {
            if (p.bounce > 0) { p.bounce--; const nxt = nextJob(w, p, hx, hz, 9, fx!); if (nxt) { p.life = 1; ricochet(w, p, nxt, hx, hy, hz); return true; } }
            if (p.op.onEnd) { p.x = hx; p.y = hy; p.z = hz; finish(w, p, true); return false; }
          }
          continue;
        }
      }
      if (p.pierce > 0) { p.pierce--; continue; }
      if (p.bounce > 0 && !p.g) { const nxt = nearestFoe(w, c, foeCtx, hx, hy, hz, 11, p.hits) ?? (fx ? nearestLife(w, hx, hz, 9, fx, p.hits) : undefined); p.bounce--; if (nxt) { ricochet(w, p, nxt, hx, hy, hz); return true; } }
      if (p.op.boomerang && !p.back) { p.x = hx; p.y = hy; p.z = hz; return turnBack(w, p); }
      p.x = hx; p.y = hy; p.z = hz; finish(w, p, true); return false;
    }
  }
  if (bounced) { refx(w, p); if (p.left > 0) return true; end = true; }
  if (end && p.bounce > 0 && (nx || nz) && !p.g) { p.bounce--; const dot = p.vx * nx + p.vz * nz; p.vx -= 2 * dot * nx; p.vz -= 2 * dot * nz; p.x += nx * 0.2; p.z += nz * 0.2; refx(w, p); return true; }
  if (end || (p.left <= 0.001 && !p.g && !p.back) || (p.g && (p.trav > p.op.dist * 3 || p.y < -200))) { if (p.op.boomerang && !p.back) return turnBack(w, p); finish(w, p, false); return false; }
  return true;
}
/** 弹射：自命中点折向下一个目标 */
function ricochet(w: World, p: Proj, nxt: Ent, x: number, y: number, z: number) {
  const dx = nxt.x - x, dy = (isUnit(nxt) ? mid(nxt) : nxt.y + 0.5) - y, dz = nxt.z - z, d = hyp(dx, dy, dz) || 1; p.x = x; p.y = y; p.z = z; p.vx = dx / d * p.speed; p.vy = dy / d * p.speed; p.vz = dz / d * p.speed; p.left = Math.max(p.left, d + 1); if (!isUnit(nxt)) { p.tgt = nxt.id; claim(p, nxt.id); } refx(w, p);
}
/** 同一次施放的追踪/弹射弹体各认领不同的地块，免得十颗水珠全浇在同一株上 */
const claims = new WeakMap<CastCtx, Set<number>>();
const claim = (p: Proj, id: number) => { const s = claims.get(p.ctx); if (s) s.add(id); else claims.set(p.ctx, new Set([id])); };
const seenBy = (p: Proj): Set<number> => new Set([...p.hits, ...(claims.get(p.ctx) ?? [])]);
/** 弹体的下一处活计：先做本职，灌注灵纹带来的副业（如焰纹的劈柴）只在本职无事可做时才接 */
function nextJob(w: World, p: Proj, x: number, z: number, r: number, fx: WorldFx): Ent | undefined {
  const seen = seenBy(p), pl = p.op.payload, own = pl.infuse ? lifeFx(p.caster, { ...pl, infuse: undefined }, p.ctx, p.el) : null;
  return (own ? nearestLife(w, x, z, r, own, seen) : undefined) ?? nearestLife(w, x, z, r, fx, seen) ?? nearestLife(w, x, z, r, fx, p.hits);
}
const solid = (e: Ent) => (e.kind === 'node' && e.def.kind !== 'herb' && e.def.kind !== 'fish' && e.def.radius > 0) || e.kind === 'chest' || (e.kind === 'bld' && e.def.solid);
/** 弹体改变方向后重播一次特效（同 id 覆盖） */
const refx = (w: World, p: Proj, hold?: number) => emit(w, p.caster, p.op, p.el, p, Math.atan2(p.vx, p.vz), { vx: r2(p.vx), vy: r2(p.vy), vz: r2(p.vz), speed: r2(p.speed), dist: r2(p.left), radius: r2(p.r * scale(p)), gravity: p.g || undefined, homing: p.turn ? r2(p.turn) : undefined, target: p.tgt, boomerang: p.op.boomerang, back: p.back || undefined, grow: p.op.grow, redir: true, hold }, p.id);
function turnBack(w: World, p: Proj): boolean {
  if (p.op.onEnd) castOps(w, p.caster, p.op.onEnd, nest(pctx(p), { x: p.x, y: landing(w, p), z: p.z })); p.back = true; p.g = 0; p.hits.clear(); p.pierce = 99; p.life = Math.max(p.life, 1 + (p.op.pierce ?? 0)); refx(w, p); return true;
}
function steer(w: World, p: Proj, dt: number) {
  if (w.time >= p.retarget) {
    p.retarget = w.time + 0.2; const t = w.unit(p.tgt), job = t ? undefined : w.get(p.tgt); if (!t || t.hp <= 0 || p.hits.has(t.id)) { p.tgt = nearestFoe(w, p.caster, p.ctx, p.x + p.vx * 0.15, p.y, p.z + p.vz * 0.15, 13, p.hits)?.id; }
    if (p.tgt === undefined && p.life > 0) { const fx = lifeFx(p.caster, p.op.payload, p.ctx, p.el), e = !fx ? undefined : job && !job.dead && !p.hits.has(job.id) && wants(job, fx) ? job : nextJob(w, p, p.x, p.z, 10, fx); p.tgt = e?.id; if (e?.kind === 'plot') claim(p, e.id); }
  }
  const t = w.get(p.tgt); if (!t || t.dead) return; const ty = isUnit(t) ? mid(t) : t.y + 0.5, dx = t.x - p.x, dz = t.z - p.z, d = hyp(dx, dz); if (d < 0.05) return;
  const a = Math.atan2(p.vx, p.vz), want = Math.atan2(dx, dz), da = angDiff(a, want), max = p.turn * dt * (1 + Math.min(1, p.age)), na = a + clamp(da, -max, max), pitch = clamp((ty - p.y) / Math.max(d, 1), -1.2, 1.2), h = p.speed / hyp(1, pitch); if (Math.abs(da) > 1.2 && p.left < 6) p.left += p.speed * dt * 0.5;
  p.vx = Math.sin(na) * h; p.vz = Math.cos(na) * h; if (!p.g) p.vy = pitch * h;
}
/** 召唤墙受击 */
export function hitWall(w: World, e: Ent, dmg: number) { if (e.kind !== 'wall' || !(dmg > 0)) return; const d = e.data; d._hp = (d._hp ?? 100) - dmg; if (d._hp <= 0 && !e.dead) { e.dead = true; e.onExpire?.(); } }
/** 时停：冻结范围内敌方投射物 */
export const freezeProjs = (w: World, x: number, z: number, r: number, f: (p: Proj) => boolean, dur: number) => { let n = 0; for (const p of cs(w).projs) if (hyp(p.x - x, p.z - z) <= r && f(p)) { p.frozen = Math.max(p.frozen, w.time + dur); refx(w, p, dur); n++; } return n; };
/** 吸收范围内敌方投射物，返回数量 */
export const eatProjs = (w: World, x: number, z: number, r: number, f: (p: Proj) => boolean) => { const st = cs(w); let n = 0; st.projs = st.projs.filter(p => { if (hyp(p.x - x, p.z - z) > r || !f(p)) return true; n++; w.fx({ f: 'projEnd', id: p.id, x: r2(p.x), y: r2(p.y), z: r2(p.z), hit: true }); return false; }); return n; };
