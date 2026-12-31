/** 生活作用：同一套幻技作用于资源点/作物/设施/掉落/机关与地面 */
import type { Element, Payload, WorldFx } from '../../shared/types';
import { QI } from '../../shared/constants';
import { ELEMENT_WORLD } from '../../shared/data/elements';
import type { CastCtx, Ent, Unit } from '../ents';
import { svc } from '../services';
import type { World } from '../world';
import { cs, playerSide } from './state';
import { fireProcs, gainUlt } from './damage';
import { touchHost } from '../systems/attach-home';
import { markLife } from './react';

export const isLife = (e: Ent) => e.kind === 'node' || e.kind === 'plot' || e.kind === 'bld' || e.kind === 'drop' || e.kind === 'chest';
const add = (o: WorldFx, f: WorldFx, k: number) => { for (const i in f) { const q = i as keyof WorldFx; o[q] = (o[q] ?? 0) + (f[q] ?? 0) * k; } };
/** 普攻只管打架：砍、凿、割、翻地交给工具与幻技，免得挥剑误伤庄稼草木。浇灌、催熟、吹拂、安抚、修补与元素作用照旧 */
export const calmFx = (fx: WorldFx, ctx: CastCtx): WorldFx => { if (!ctx.idle) return fx; const { chop: _c, mine: _m, reap: _r, till: _t, ...o } = fx; return o; };
/** 载荷的生活作用量；非玩家方或无作用时返回 null */
export function lifeFx(src: Unit | null, pl: Payload, ctx: CastCtx, el: Element): WorldFx | null {
  if (!playerSide(src, ctx)) return null; const k = (ctx.world ?? 1) * ctx.mul, o: WorldFx = {}, g = pl.gauge ?? (ctx.key === 'reaction' ? 0 : 1);
  if (pl.world) add(o, pl.world, k); else if (g > 0) add(o, ELEMENT_WORLD[el], k * g * Math.max(0.5, pl.power));
  if (ctx.prism && pl.world) add(o, ELEMENT_WORLD[ctx.prism], k * 0.5);
  if (pl.infuse) for (const i of pl.infuse) add(o, ELEMENT_WORLD[i.element], k * i.gauge * 0.6);
  const l = calmFx(o, ctx); for (const i in l) if (l[i as keyof WorldFx]) return l; return null;
}
/** 该目标当前是否会响应作用（用于召唤物/追踪选取采集目标） */
export function wants(e: Ent, fx: WorldFx): boolean {
  if (e.kind === 'node') return e.hp > 0 && e.def.need.some(n => (fx[n] ?? 0) > 0);
  if (e.kind === 'plot') return e.crop ? e.growth >= 1 ? !!fx.reap : !!(fx.grow || (fx.water && e.water < 0.6)) : false;
  return e.kind === 'drop' && !!fx.gust;
}
/** 最近的一处活计。带水的招式先找口渴的苗：灵纹附带的催熟对每株苗都有用，不能因此总围着已经浇透的那几株转 */
export function nearestLife(w: World, x: number, z: number, r: number, fx: WorldFx, skip?: Set<number>): Ent | undefined { let b: Ent | undefined, bd = 1e9; w.each(x, z, r, (e, d) => { if (!isLife(e) || e.kind === 'drop' || skip?.has(e.id)) return; const k = d + (fx.water && e.kind === 'plot' && e.water >= 0.6 && e.growth < 1 ? 50 : 0); if (k < bd && wants(e, fx)) { b = e; bd = k; } }); return b; }
/** 离 (x,z) 至少 min 米的最近掉落物（供会叼东西的召唤物寻物） */
export function nearestDrop(w: World, x: number, z: number, r: number, min: number): Ent | undefined { let b: Ent | undefined, bd = 1e9; w.each(x, z, r, (e, d) => { if (e.kind === 'drop' && !e.dead && e.magnet === undefined && d >= min && d < bd) { b = e; bd = d; } }); return b; }
const ripe = (e: Ent) => e.kind === 'node' ? e.hp > 0 : e.kind === 'plot' ? e.growth >= 1 : false;

/** 作用于单个实体。返回是否生效 */
export function lifeHit(w: World, src: Unit | null, e: Ent, fx: WorldFx, ctx: CastCtx, el: Element): boolean {
  // 教学田先让人看清前两次收成，靶场的箭和夺宝者的招都不能顺便替它干活。
  if (w.game.opts.attach && (e.kind === 'plot' || e.kind === 'bld') && e.data?._lesson && !ctx.array) return false;
  if (e.dead || e.carried !== undefined) return false; const c = cs(w), was = ripe(e); let ok = false;
  if (w.game.opts.attach && !ctx.array && ctx.key !== 'reaction') markLife(w, src, e, el, ctx);
  c.inLife++;
  try { ok = svc.worldHit(w, src, e, fx, ctx.element === el ? ctx : { ...ctx, element: el }); } finally { c.inLife--; }
  if (ctx.array) return ok;
  if (ctx.round && !ctx.idle && (e.kind === 'bld' || e.kind === 'plot')) touchHost(w, e.id, ctx);
  if (ok) { gainUlt(w, src, QI.touch); if (was && (e.dead || !ripe(e))) { gainUlt(w, src, QI.work); fireProcs(w, src, 'harvest', { x: e.x, y: e.y, z: e.z }, ctx); } else if (was && e.kind === 'node') fireProcs(w, src, 'harvest', { x: e.x, y: e.y, z: e.z }, ctx, undefined, true); }
  if (!w.game.opts.attach && e.kind !== 'drop' && !e.dead && ctx.key !== 'reaction') markLife(w, src, e, el, ctx); return ok;
}
/** 圆形范围内全部生活目标 + 地面。返回命中实体（最多 90 个） */
export function lifeArea(w: World, src: Unit | null, x: number, y: number, z: number, r: number, fx: WorldFx | null, ctx: CastCtx, el: Element, ground = true, filter?: (e: Ent) => boolean): Ent[] {
  if (!fx) return []; const l: Ent[] = [];
  w.each(x, z, r + 1.2, (e, d) => { if (l.length < 90 && isLife(e) && d <= r + e.radius && e.y - r - 3 < y && e.y + e.height + r + 1.5 > y && (e.kind !== 'node' || e.hp > 0) && (!filter || filter(e))) l.push(e); });
  const hit: Ent[] = []; for (const e of l) if (lifeHit(w, src, e, fx, ctx, el)) hit.push(e);
  if (ground) groundFx(w, src, x, z, r, fx, ctx, el); return hit;
}
export function groundFx(w: World, src: Unit | null, x: number, z: number, r: number, fx: WorldFx, ctx: CastCtx, el: Element) { const c = cs(w); c.inLife++; try { svc.groundFx(w, src, x, z, r, fx, ctx.element === el ? ctx : { ...ctx, element: el }); } finally { c.inLife--; } }
