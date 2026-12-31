/** 元素附着与反应：单位附着、区域相遇、区域与地面、生活目标附着 */
import type { Element, ReactionDef } from '../../shared/types';
import { QI } from '../../shared/constants';
import { REACTIONS } from '../../shared/data/reactions';
import type { CastCtx, Ent, Unit } from '../ents';
import type { World } from '../world';
import { cs, hyp, MAX_DEPTH, playerSide, REACT_BURST, REACT_RATE, REACT_TICK, uc, type Zone } from './state';
import type { Pt } from './geom';
import { fireProcs, gainUlt, master } from './damage';
import { castOps } from './ops';
import { lifeArea, lifeFx } from './life';
import { special } from './special';
import { forget, reacted, recordGoal, remember, type ArraySource } from '../systems/array';

const PAIRS = new Map<string, ReactionDef>();
for (const r of REACTIONS) { PAIRS.set(r.pair[0] + r.pair[1], r); PAIRS.set(r.pair[1] + r.pair[0], r); }
export const reactionOf = (a: Element, b: Element) => PAIRS.get(a + b);

/** 反应限流：避免多人混战时成片单位同时连锁 */
function allow(w: World, src: Unit | null): boolean {
  const c = cs(w); if (c.reacts >= REACT_TICK) return false; if (src) { const s = uc(master(w, src)); s.reactN = Math.min(REACT_BURST, s.reactN + Math.max(0, w.time - s.reactT) * REACT_RATE); s.reactT = w.time; if (s.reactN < 1) return false; s.reactN--; }
  c.reacts++; return true;
}
/** 反应热度衰减：范围反应打在扎堆敌人身上本会按人数平方放大，同名反应连续触发时伤害按 1/(1+n) 递减，每秒回落 1 层；生活作用不衰减 */
function decay(w: World, src: Unit | null, id: string): number {
  if (!src) return 1; const m = uc(src).heat, h = m.get(id); if (!h) { m.set(id, { n: 1, t: w.time }); return 1; }
  h.n = Math.max(0, h.n - Math.max(0, w.time - h.t)); h.t = w.time; const k = 1 / (1 + h.n); h.n = Math.min(8, h.n + 1); return k;
}
/** 在 at 处触发反应：伤害基数 = 施法者灵力强度 ×(1+反应加成)，连锁层数 +1 */
export function trigger(w: World, r: ReactionDef, at: Pt, src0: Unit | null, ctx: CastCtx, tgt?: Unit) {
  if (ctx.depth >= MAX_DEPTH) return; const src = src0 ? master(w, src0) : null, k = ctx.spi * Math.max(0.2, 1 + (src?.stats.mods.reaction ?? 0));
  w.fx({ f: 'reaction', r: r.id, x: at.x, y: at.y, z: at.z, radius: r.worldRadius ?? 3 });
  const c: CastCtx = { key: 'reaction', follow: ctx.follow, skillId: r.id, species: ctx.species, atk: k, spi: k, element: r.pair[0], ax: at.x, ay: at.y, az: at.z, rot: ctx.rot, target: tgt?.id, ox: at.x, oy: at.y, oz: at.z, procs: [], depth: ctx.depth + 1, chain: ctx.chain, mul: Math.max(0.4, Math.min(1.5, ctx.mul)) * decay(w, src, r.id), world: ctx.world, nested: true, fac: ctx.fac };
  if (ctx.round) c.round = ctx.round;
  w.game.bus.emit('reaction', { w, id: r.id, src, x: at.x, z: at.z, ctx: c });
  castOps(w, src, r.ops, c);
  if (r.world && playerSide(src, c)) lifeArea(w, src, at.x, at.y, at.z, r.worldRadius ?? 4, r.world, c, r.pair[0]);
  gainUlt(w, src, QI.react); fireProcs(w, src, 'reaction', at, { ...c, key: 'proc', procs: ctx.procs }, tgt);
}

/** 给单位附着元素；与已有异元素相遇时抵消并触发反应（同目标同反应 0.5s 内置冷却） */
export function applyElement(w: World, tgt: Unit, el: Element, gauge: number, src: Unit | null, ctx?: CastCtx) {
  if (!(gauge > 0) || tgt.hp <= 0 || tgt.dead) return; const g = tgt.gauges; let o: Element | undefined, best = 0;
  for (const e in g) if (e !== el && g[e as Element]! > best) { best = g[e as Element]!; o = e as Element; }
  if (o) {
    const r = reactionOf(el, o), icd = uc(tgt).icd, key = r && 'r:' + r.id;
    if (!src && !ctx) { const u = Math.min(gauge, best); g[o] = best - u; if (g[o]! <= 0.05) delete g[o]; gauge -= u; w.touch(tgt); }      // 环境附着只互相抵消
    else if (r && ctx && ctx.depth < MAX_DEPTH && w.time - (icd.get(key!) ?? -9) >= 0.5 && allow(w, src)) {
      icd.set(key!, w.time); const u = Math.min(gauge, best); g[o] = best - u; if (g[o]! <= 0.05) delete g[o]; gauge -= u; w.touch(tgt);
      trigger(w, r, { x: tgt.x, y: tgt.y, z: tgt.z }, src, ctx, tgt); if (tgt.hp <= 0 || tgt.dead) return;
    }
  }
  if (gauge > 0.05) { const old = g[el] ?? 0; g[el] = Math.min(3, Math.max(old, gauge)); if (!old) w.touch(tgt); }
}

/** 资源点/作物/建筑也会挂元素：先浇水再催木=繁生。每实体 1 秒内置冷却，每 tick 限量 */
interface Mark { el: Element; until: number; icd: number; by?: ArraySource }
const marks = new WeakMap<Ent, Mark>();
function expose(w: World, e: Ent, el?: Element) {
  if (!w.game.opts.attach || e.wet === el) return;
  e.wet = el; w.touch(e);
  const set: Set<Ent> = w.state.marked ??= new Set();
  if (el) set.add(e); else set.delete(e);
}
export function clearMark(w: World, e: Ent) {
  marks.delete(e); forget(e); expose(w, e);
}
export function fadeMarks(w: World) {
  const set: Set<Ent> | undefined = w.state.marked;
  if (set) for (const e of set) {
    if (e.dead) set.delete(e);
    else if ((marks.get(e)?.until ?? 0) <= w.time + 1e-6) expose(w, e);
  }
}

/** 同一轮先给每株定下变种，再结算范围收割；同名范围重叠的地方只吃一次力道。 */
export interface Pulse { after: (() => void)[]; areas: Map<string, Set<number>>; nodes: Map<number, CastCtx> }
function homeReaction(w: World, r: ReactionDef, e: Ent, by: ArraySource, ctx: CastCtx, pulse?: Pulse) {
  const into = remember(e, by.steps, r.pair);
  if (into) recordGoal(w, by.owner, into);
  const { x, z } = e, y = e.y + .3, radius = r.worldRadius ?? 4;
  const run = () => {
    const first = !pulse?.areas.has(r.id), seen = pulse?.areas.get(r.id) ?? new Set<number>();
    if (first) pulse?.areas.set(r.id, seen);
    const c: CastCtx = { ...ctx, key: 'reaction', skillId: r.id, element: r.pair[0], depth: ctx.depth + 1,
      ax: x, ay: y, az: z, ox: x, oy: y, oz: z, fac: true, array: by, round: undefined, procs: [], nested: true };
    if (first) {
      reacted(w, by, r.id);
      w.fx({ f: 'reaction', r: r.id, x, y, z, radius });
      w.game.bus.emit('reaction', { w, id: r.id, src: null, x, z, ctx: c });
    }
    if (r.world) {
      const fx = lifeFx(null, { power: 0, world: r.world }, c, c.element);
      lifeArea(w, null, x, y, z, radius, fx, c, c.element, first, t => {
        if (seen.has(t.id) || t.carried !== undefined) return false;
        if (t.kind === 'node') pulse?.nodes.set(t.id, c);
        seen.add(t.id); return true;
      });
    }
    // 磁力的采矿与吸附写在 special 里，只走生活部分。
    if (first) for (const op of r.ops) if (op.op === 'special' && op.id === 'magnet') special(w, null, op, c);
  };
  if (pulse) pulse.after.push(run); else run();
}
function allowHome(w: World) {
  const a = w.state.arrayBudget;
  if (!a || a.tick !== w.time) w.state.arrayBudget = { tick: w.time, left: 96 };
  return w.state.arrayBudget.left-- > 0;
}
export function markLife(w: World, src: Unit | null, e: Ent, el: Element, ctx: CastCtx, pulse?: Pulse) {
  const m = marks.get(e);
  if (m && m.until > w.time + (w.game.opts.attach ? 1e-6 : 0) && m.el !== el && w.time >= m.icd && ctx.depth < 2) {
    const r = reactionOf(m.el, el), by = ctx.array ?? m.by;
    if (r && (by ? allowHome(w) : cs(w).lifeReact < 4 && allow(w, src))) {
      m.until = 0; m.icd = w.time + 1; expose(w, e);
      if (by) {
        const steps = [...(m.by?.steps ?? []), ...(ctx.array?.steps ?? [])];
        homeReaction(w, r, e, { ...by, steps }, ctx, pulse);
      } else {
        cs(w).lifeReact++;
        if (w.game.opts.attach) {
          remember(e, [], r.pair);
          const p = src && master(w, src);
          if (p?.kind === 'player') reacted(w, { owner: p.pid, x: e.x, z: e.z, steps: [] }, r.id);
        }
        trigger(w, r, { x: e.x, y: e.y + .3, z: e.z }, src, ctx);
      }
      return;
    }
  }
  marks.set(e, { el, until: w.time + 8, icd: m?.icd ?? 0, by: ctx.array });
  if (ctx.array) remember(e, ctx.array.steps);
  expose(w, e, el);
}

/** 地面自带元素：水面/熔岩/雨中 */
export function groundElement(w: World, x: number, z: number): Element | undefined {
  if (w.isWater(x, z)) return 'water'; const b = w.terrain.biome(x, z); if (b === 'lava') return 'fire'; if (b === 'water') return 'water';
  return wet(w) ? 'water' : undefined;
}
export const wet = (w: World) => w.weather === 'rain' || w.weather === 'spiritrain' || w.weather === 'storm';

/** 每秒：重叠的异元素区域互相反应；区域与地面元素反应 */
export function tickZoneReactions(w: World) {
  const c = cs(w); if (w.time < c.pairAt) return; c.pairAt = w.time + 0.25; const l = c.zones;
  for (let i = 0; i < l.length; i++) {
    const a = l[i]; if (a.inert || a.dead) continue;
    if (w.time >= a.groundAt && a.ctx.depth < 2) { a.groundAt = w.time + 2.5; const g = groundElement(w, a.x, a.z); if (g && g !== a.el) { const r = reactionOf(a.el, g); if (r && allow(w, a.caster)) trigger(w, r, a, a.caster, a.ctx); } }
    if (w.time < a.reactAt) continue;
    for (let j = i + 1; j < l.length; j++) {
      const b = l[j]; if (b.inert || b.dead || b.el === a.el || w.time < b.reactAt || Math.abs(a.y - b.y) > 4) continue; const d = hyp(a.x - b.x, a.z - b.z); if (d > (a.r + b.r) * 0.85) continue;
      const r = reactionOf(a.el, b.el); if (!r || !allow(w, b.caster)) continue; a.reactAt = b.reactAt = w.time + 1; meet(w, r, a, b, d); break;
    }
  }
}
const meet = (w: World, r: ReactionDef, a: Zone, b: Zone, d: number) => { const s = a.r < b.r ? a : b, o = s === a ? b : a, t = d < 0.01 ? 0 : Math.max(0, Math.min(0.5, (d - o.r * 0.6) / d)); trigger(w, r, { x: s.x + (o.x - s.x) * t, y: s.y, z: s.z + (o.z - s.z) * t }, b.caster, b.ctx); };
/** 瞬发技能扫过己方异元素区域时引爆一次反应 */
export function sweepZones(w: World, src: Unit | null, x: number, y: number, z: number, r: number, el: Element, ctx: CastCtx) {
  if (ctx.depth >= 2 || ctx.key === 'reaction') return;
  for (const a of cs(w).zones) { if (a.inert || a.dead || a.el === el || w.time < a.reactAt || Math.abs(a.y - y) > 4 || (src && a.caster && a.caster.team !== src.team) || hyp(a.x - x, a.z - z) > r + a.r * 0.8) continue; const q = reactionOf(a.el, el); if (q && allow(w, src)) { a.reactAt = w.time + 1; trigger(w, q, a, src, ctx); return; } }
}
