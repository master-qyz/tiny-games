/** 几何：射线/线段与碰撞体、地形、单位的求交；敌我枚举 */
import type { Element, Payload } from '../../shared/types';
import type { Col } from '../../shared/physics';
import { clamp } from '../../shared/math';
import type { CastCtx, Ent, Unit } from '../ents';
import { isUnit } from '../ents';
import type { World } from '../world';
import { hyp, playerSide } from './state';
import { goodStatus } from './status';

export interface Pt { x: number; y: number; z: number }
/** 地表高度（水面算地面；虚空返回 -Infinity） */
export function floorAt(w: World, x: number, z: number, y = 1e4): number {
  const t = w.terrain; if (t.void !== null && w.isVoid(x, z)) { const g = w.ground(x, z, y); return g > t.void + 0.1 ? g : -Infinity; }
  const g = w.ground(x, z, y); return t.water !== null && g < t.water ? t.water : g;
}
/** 仅地形与水面（投射物用，便宜） */
export function landAt(w: World, x: number, z: number): number { const t = w.terrain, h = t.height(x, z); if (t.void !== null && h <= t.void) return -Infinity; return t.water !== null && h < t.water ? t.water : h; }
export const baseY = (w: World, x: number, z: number, y: number) => { const f = floorAt(w, x, z, y + 1.5); return Number.isFinite(f) ? f : y; };

const slab = (p: number, d: number, lo: number, hi: number): [number, number] => { if (Math.abs(d) < 1e-9) return p < lo || p > hi ? [1, 0] : [0, 1]; const a = (lo - p) / d, b = (hi - p) / d; return a < b ? [a, b] : [b, a]; };
/** 线段与碰撞体首个交点 t(0..1)；忽略平台、NPC 与己方召唤墙；起点已在内部的碰撞体忽略 */
export function rayCol(w: World, ax: number, ay: number, az: number, bx: number, by: number, bz: number, team: string | undefined, pad = 0): { t: number; id: number; nx: number; nz: number } | null {
  const dx = bx - ax, dy = by - ay, dz = bz - az; let best: { t: number; id: number; nx: number; nz: number } | null = null;
  w.cols.query((ax + bx) / 2, (az + bz) / 2, hyp(dx, dz) / 2 + pad + 0.05, (c: Col) => {
    if (c.id > 0) { const e = w.ents.get(c.id); if (e && (e.kind === 'platform' || e.kind === 'npc' || (e.kind === 'wall' && e.team === team))) return; }
    const y1 = c.t === 'box' && c.ramp !== undefined ? (c.y0 + c.y1) / 2 : c.y1; if (Math.min(ay, by) > y1 || Math.max(ay, by) < c.y0) return;
    let t0 = 0, t1 = 1, nx = 0, nz = 0;
    if (c.t === 'box') {
      const hx = c.hx + pad, hz = c.hz + pad, [x0, x1] = slab(ax, dx, c.x - hx, c.x + hx), [z0, z1] = slab(az, dz, c.z - hz, c.z + hz);
      t0 = Math.max(x0, z0); t1 = Math.min(x1, z1); if (x0 > z0) nx = -Math.sign(dx); else nz = -Math.sign(dz);
    } else {
      const r = c.r + pad, ox = ax - c.x, oz = az - c.z, a = dx * dx + dz * dz, b = ox * dx + oz * dz, k = ox * ox + oz * oz - r * r; if (a < 1e-9) return; const D = b * b - a * k; if (D < 0) return;
      const q = Math.sqrt(D); t0 = (-b - q) / a; t1 = (-b + q) / a; nx = (ox + dx * t0) / r; nz = (oz + dz * t0) / r;
    }
    const [u0, u1] = slab(ay, dy, c.y0, y1); t0 = Math.max(t0, u0); t1 = Math.min(t1, u1);
    if (t0 > t1 || t0 < 0 || t0 > 1) return; if (!best || t0 < best.t) best = { t: t0, id: c.id, nx, nz };
  });
  return best;
}
/** 视线：墙体/建筑/巨石遮挡，地形隆起遮挡 */
export function los(w: World, a: Pt, b: Pt, team?: string): boolean {
  const h = rayCol(w, a.x, a.y, a.z, b.x, b.y, b.z, team); if (h && h.t < 0.97) return false;
  const d = hyp(b.x - a.x, b.z - a.z), n = Math.min(12, Math.floor(d / 2.5));
  for (let i = 1; i < n; i++) { const t = i / n; if (w.terrain.height(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) > a.y + (b.y - a.y) * t + 0.5) return false; }
  return true;
}
/** 射线长度裁剪（光束/闪现用） */
export function clip(w: World, a: Pt, dx: number, dy: number, dz: number, len: number, team?: string): number {
  const h = rayCol(w, a.x, a.y, a.z, a.x + dx * len, a.y + dy * len, a.z + dz * len, team); let l = h ? h.t * len : len;
  for (let s = 1.5; s < l; s += 1.5) if (w.terrain.height(a.x + dx * s, a.z + dz * s) > a.y + dy * s + 0.6) { l = s; break; }
  return l;
}
export const mid = (u: Ent) => u.y + Math.min(u.height * 0.5, 3);
/** 线段到单位（竖直圆柱）的命中参数 t；未命中返回 -1 */
export function segUnit(ax: number, ay: number, az: number, bx: number, by: number, bz: number, e: Ent, r: number): number {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, R = r + e.radius, ox = e.x - ax, oz = e.z - az;
  const t = l < 1e-9 ? 0 : clamp((ox * dx + oz * dz) / l, 0, 1), px = ax + dx * t - e.x, pz = az + dz * t - e.z; if (px * px + pz * pz > R * R) return -1;
  const y = ay + (by - ay) * t; return y > e.y - r - 0.3 && y < e.y + e.height + r + 0.2 ? t : -1;
}

/** 敌对：同队安全；中立不可伤害 */
export const hostile = (a: Unit, b: Unit) => a !== b && a.team !== b.team && a.faction !== 'neutral' && b.faction !== 'neutral';
export const friendly = (a: Unit, b: Unit) => a === b || a.team === b.team;
/** 可被本次施放伤害的单位（臣服/被契符收拢中的灵兽不受伤害） */
export function isFoe(c: Unit | null, ctx: CastCtx, u: Unit): boolean {
  if (u.hp <= 0 || u.dead || (u.kind === 'beast' && (u.mood === 'capture' || u.ai.submit))) return false;
  if (c) return hostile(c, u); return playerSide(c, ctx) && (u.faction === 'wild' || u.faction === 'raider');
}
export const isAlly = (c: Unit | null, ctx: CastCtx, u: Unit) => u.hp > 0 && !u.dead && (c ? friendly(c, u) : playerSide(c, ctx) && u.faction === 'player');
/** 载荷是否对友方有意义 */
export const helps = (pl: Payload) => !!(pl.heal || pl.shield || pl.status?.some(s => goodStatus(s.id)));
export const harms = (pl: Payload) => pl.power > 0 || !!pl.knock || !!pl.lift || !!pl.status?.some(s => !goodStatus(s.id));
/** 圆柱范围内的单位：水平半径 + 竖直容差 */
export function around(w: World, x: number, y: number, z: number, r: number, f: (u: Unit) => boolean, up = Math.max(2.5, r * 0.7)): Unit[] {
  const o: Unit[] = []; w.each(x, z, r, e => { if (isUnit(e) && e.hp > 0 && e.y - up < y && e.y + e.height + up > y && f(e)) o.push(e); }); return o;
}
export const nearestFoe = (w: World, c: Unit | null, ctx: CastCtx, x: number, y: number, z: number, r: number, skip?: Set<number>): Unit | undefined => {
  let b: Unit | undefined, bd = 1e9; w.each(x, z, r, (e, d) => { if (isUnit(e) && d < bd && !skip?.has(e.id) && Math.abs(e.y - y) < Math.max(4, r) && isFoe(c, ctx, e) && !e.statuses.some(s => s.id === 'stealth')) { b = e; bd = d; } }); return b;
};
/** 本次载荷实际元素：棱镜 > 载荷 > 上下文 */
export const elOf = (pl: Payload | undefined, ctx: CastCtx, opEl?: Element): Element => ctx.prism ?? pl?.element ?? opEl ?? ctx.element;
