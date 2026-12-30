import { ULT_STYLES as A } from '../../shared/data/ult-styles';
import { pushOut } from '../../shared/physics';
import type { PlayerEnt, Unit } from '../ents';
import type { World } from '../world';
import { floorAt, type Pt } from './geom';
import { hasStatus, locked, clearStatus } from './status';
import { circle, extra } from './ult-effects';
import type { ArtState } from './ultimate';

export const anchorPoint = ([x, y, z]: [number, number, number]) => ({ x, y, z });
export function clearGround(w: World, p: PlayerEnt, a: ArtState) {
  const g = a.gauge;
  if (a.fire) for (const u of a.fire.keys()) clearStatus(w, u, 'slow', p.id, true);
  a.fire = undefined;
  if (g.anchor) w.touch(p);
  delete g.anchor; delete g.embers; delete g.radius;
}
export function field(w: World, p: PlayerEnt, a: ArtState) {
  const g = a.gauge, f = A.field, { set, variant } = a;
  if (!g.anchor) {
    g.anchor = [p.x, p.y, p.z]; g.radius = set.radius ?? f.radius; w.touch(p);
  }
  const inside = circle(w, p, anchorPoint(g.anchor), g.radius!), fire = a.fire ??= new Map<Unit, number>();
  const occupants = new Set(inside), check = { seg: g.seg }, embers: [number, number][] = [];
  for (const u of fire.keys()) if (!occupants.has(u)) {
    fire.delete(u); clearStatus(w, u, 'slow', p.id, true);
    if (w.unit(u.id) === u) extra(w, p, variant, a.used, 'exit', u, check);
  }
  for (const u of inside) {
    if (!fire.has(u)) fire.set(u, w.time);
    const n = Math.floor((w.time - fire.get(u)! + 1e-6) / (set.emberInterval ?? f.emberInterval));
    embers.push([u.id, Math.min(f.perFoe, n + (set.initialEmbers ?? f.initialEmbers))]);
    if (variant && 'trigger' in variant && variant.trigger === 'inside') extra(w, p, variant, new Set(), 'inside', u, check);
  }
  if (g.embers?.length !== embers.length || embers.some(([id, n], i) => g.embers![i][0] !== id || g.embers![i][1] !== n)) {
    g.embers = embers; w.touch(p);
  }
  return { inside, n: Math.min(f.totalCap, embers.reduce((s, [, v]) => s + v, 0)) };
}

function floor(w: World, { x, y, z }: Pt) {
  if (Math.max(Math.abs(x), Math.abs(z)) > w.terrain.half - 1.5 || w.isVoid(x, z)) return -Infinity;
  return floorAt(w, x, z, y);
}
const solid = (w: World, p: PlayerEnt, q: Pt) => pushOut(w.cols, q.x, q.z, q.y, p.radius, p.height).hit;
export function leaveShadow(w: World, p: PlayerEnt, a: ArtState) {
  const g = a.gauge;
  if (g.anchor) {
    const q = anchorPoint(g.anchor);
    // 地面消失要重留，临时挡住落点则保留旧影。
    if (Math.abs(floor(w, q) - q.y) <= .1) return;
    delete g.anchor; w.touch(p);
  }
  const y = floor(w, p);
  if (!p.airborne && Math.abs(y - p.y) <= .12 && !solid(w, p, { x: p.x, y, z: p.z })) {
    g.anchor = [p.x, y, p.z]; w.touch(p);
  }
}
export function shadowPath(w: World, p: PlayerEnt, a: ArtState) {
  const anchor = a.gauge.anchor;
  if (!anchor) return { blocked: a.gauge.seg >= A.shadow.anchorAt ? '落到实地再留影' : undefined };
  const q = anchorPoint(anchor), dx = q.x - p.x, dz = q.z - p.z, distance = Math.hypot(dx, dz);
  const max = a.set.maxRange ?? A.shadow.maxRange;
  if (distance > max) return { distance, blocked: '靠近影子至' + max + '米内' };
  if (locked(p) || hasStatus(p, 'silence')) return { distance, blocked: '受控中，无法回影' };
  if (Math.abs(q.y - p.y) > 3) return { distance, blocked: '影子高差过大' };
  // 按人物碰撞柱逐段验路，地面台阶沿用行走的 0.55 米上限，不能越过两岛间的缺口。
  const steps = Math.max(1, Math.ceil(distance / .2));
  let y = p.y;
  for (let i = 0; i <= steps; i++) {
    const x = p.x + dx * i / steps, z = p.z + dz * i / steps, h = floor(w, { x, y, z });
    if (!Number.isFinite(h) || Math.abs(h - y) > (i ? .55 : 3) || solid(w, p, { x, y: h, z }))
      return { distance, blocked: '回影路径受阻' };
    y = h;
  }
  return { distance, blocked: Math.abs(q.y - y) > .1 ? '影点无法落脚' : undefined };
}
