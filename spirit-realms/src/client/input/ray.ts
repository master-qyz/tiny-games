/** 射线与地形/碰撞体求交：镜头防穿、准星落点、建造与投掷共用。不使用 three 的 Raycaster，零几何依赖。 */
import type { Terrain } from '../../shared/terrain';
import type { Col, ColliderSet } from '../../shared/physics';

export interface RayHit { t: number; id: number; /** 命中面朝上（可站立顶面） */ top: boolean }
const hit: RayHit = { t: 0, id: 0, top: false };
/** 射线与竖直圆柱/盒求交，返回进入距离，未命中 -1；起点在内部返回 0 */
export function rayCol(c: Col, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, pad = 0): number {
  let a = 0, b = max;
  const slab = (o: number, d: number, lo: number, hi: number) => { if (Math.abs(d) < 1e-7) return o >= lo && o <= hi; let p = (lo - o) / d, q = (hi - o) / d; if (p > q) { const k = p; p = q; q = k; } if (p > a) a = p; if (q < b) b = q; return a <= b; };
  if (!slab(oy, dy, c.y0 - pad, c.y1 + pad)) return -1;
  if (c.t === 'box') return slab(ox, dx, c.x - c.hx - pad, c.x + c.hx + pad) && slab(oz, dz, c.z - c.hz - pad, c.z + c.hz + pad) ? a : -1;
  const ex = ox - c.x, ez = oz - c.z, r = c.r + pad, A = dx * dx + dz * dz, B = ex * dx + ez * dz, C = ex * ex + ez * ez - r * r;
  if (A < 1e-9) return C <= 0 ? a : -1; const D = B * B - A * C; if (D < 0) return -1; const s = Math.sqrt(D); a = Math.max(a, (-B - s) / A); b = Math.min(b, (-B + s) / A); return a <= b ? a : -1;
}
let stamp = 0; const seen = new WeakMap<Col, number>();
/** 沿射线找最近的碰撞体；skip 返回 true 则忽略 */
export function castCols(cs: ColliderSet, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skip?: (c: Col) => boolean, pad = 0): RayHit | null {
  stamp++; let best = max, found = false; const h = Math.hypot(dx, dz), step = h > 1e-3 ? 6 / h : max, n = Math.min(24, Math.ceil(max / step));
  const test = (c: Col) => {
    if (seen.get(c) === stamp) return; seen.set(c, stamp); if (skip?.(c)) return;
    const t = c.t === 'box' && c.ramp !== undefined ? rayRamp(c, ox, oy, oz, dx, dy, dz, best) : rayCol(c, ox, oy, oz, dx, dy, dz, best, pad); if (t < 0 || t >= best) return;
    best = t; found = true; hit.t = t; hit.id = c.id; hit.top = Math.abs(oy + dy * t - c.y1) < 0.02 + pad;
  };
  for (let i = 0; i <= n; i++) { const t = Math.min(max, (i + 0.5) * step); if (t - step * 0.5 > best) break; cs.query(ox + dx * t, oz + dz * t, Math.min(3.2, h * max + 0.5), test); }
  return found ? hit : null;
}
/** 斜坡：在包围盒内沿射线细分，取首个低于坡面的点 */
function rayRamp(c: Extract<Col, { t: 'box' }>, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
  const a = rayCol(c, ox, oy, oz, dx, dy, dz, max); if (a < 0) return -1;
  for (let i = 0; i <= 24; i++) { const t = a + i * 0.16; if (t > max) return -1; const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t, u = (x - c.x) / (2 * c.hx) + 0.5, v = (z - c.z) / (2 * c.hz) + 0.5; if (u < -0.02 || v < -0.02 || u > 1.02 || v > 1.02 || y < c.y0) { if (i) return -1; continue; } const k = c.ramp === 0 ? v : c.ramp === 1 ? u : c.ramp === 2 ? 1 - v : 1 - u; if (y <= c.y0 + (c.y1 - c.y0) * k) return t; }
  return -1;
}
/** 射线与地形（含水面可选）求交：自适应步长 + 二分；未命中返回 -1 */
export function castTerrain(t: Terrain, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, water = false, lift = 0): number {
  const wt = water && t.water !== null ? t.water : -1e9, f = (s: number) => { const x = ox + dx * s, z = oz + dz * s, h = t.height(x, z), g = t.void !== null && h <= t.void ? -1e6 : h; return oy + dy * s - Math.max(g, wt) - lift; };
  let s = 0, d = f(0); if (d <= 0) return 0; const hs = Math.max(0.15, Math.hypot(dx, dz) * 0.8 - dy);
  for (let i = 0; i < 160 && s < max; i++) { const p = s; s = Math.min(max, s + Math.max(0.25, Math.min(4, d / (hs + 0.6)))); d = f(s); if (d <= 0) { let a = p, b = s; for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (f(m) <= 0) b = m; else a = m; } return b; } }
  return -1;
}
