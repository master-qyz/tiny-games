/** 角色与碰撞体（sim 与 client 共用） */
import type { Terrain } from './terrain';
import { getBuilding, getNode } from './data';
/** 轴对齐盒；ramp=斜坡，朝该方向(0:+z 1:+x 2:-z 3:-x)升高 */
export interface BoxCol { t: 'box'; id: number; x: number; z: number; hx: number; hz: number; y0: number; y1: number; walk: boolean; ramp?: 0 | 1 | 2 | 3 }
export interface CircCol { t: 'circ'; id: number; x: number; z: number; r: number; y0: number; y1: number; walk?: boolean }
export type Col = BoxCol | CircCol;
const CELL = 4;
export class ColliderSet {
  private cells = new Map<number, Col[]>();
  private byId = new Map<number, Col[]>();
  private key(cx: number, cz: number) { return (cx + 4096) * 8192 + (cz + 4096); }
  private each(c: Col, fn: (k: number) => void) {
    const hx = c.t === 'box' ? c.hx : c.r, hz = c.t === 'box' ? c.hz : c.r;
    for (let i = Math.floor((c.x - hx) / CELL); i <= Math.floor((c.x + hx) / CELL); i++) for (let j = Math.floor((c.z - hz) / CELL); j <= Math.floor((c.z + hz) / CELL); j++) fn(this.key(i, j));
  }
  add(...cols: Col[]) { for (const c of cols) { let l = this.byId.get(c.id); if (!l) this.byId.set(c.id, l = []); l.push(c); this.each(c, k => { let a = this.cells.get(k); if (!a) this.cells.set(k, a = []); a.push(c); }); } }
  remove(id: number) { const l = this.byId.get(id); if (!l) return; for (const c of l) this.each(c, k => { const a = this.cells.get(k); if (a) { const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); } }); this.byId.delete(id); }
  set(id: number, cols: Col[]) { this.remove(id); if (cols.length) this.add(...cols); }
  has(id: number) { return this.byId.has(id); }
  clear() { this.cells.clear(); this.byId.clear(); }
  query(x: number, z: number, r: number, fn: (c: Col) => void) {
    const seen = new Set<Col>();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const a = this.cells.get(this.key(i, j)); if (a) for (const c of a) if (!seen.has(c)) { seen.add(c); fn(c); }
    }
  }
}
const topAt = (c: Col, x: number, z: number) => {
  if (c.t === 'circ' || c.ramp === undefined) return c.y1;
  const u = (x - (c.x - c.hx)) / (2 * c.hx), v = (z - (c.z - c.hz)) / (2 * c.hz);
  const t = c.ramp === 0 ? v : c.ramp === 1 ? u : c.ramp === 2 ? 1 - v : 1 - u;
  return c.y0 + (c.y1 - c.y0) * Math.min(1, Math.max(0, t));
};
const inside = (c: Col, x: number, z: number, pad = 0) => c.t === 'box' ? Math.abs(x - c.x) <= c.hx + pad && Math.abs(z - c.z) <= c.hz + pad : (x - c.x) ** 2 + (z - c.z) ** 2 <= (c.r + pad) ** 2;
/** 脚下可站立高度：地形与可行走碰撞体顶面（不高于 y+step）的最大值 */
export function groundAt(t: Terrain, cs: ColliderSet, x: number, z: number, y: number, step = 0.55): number {
  let g = t.height(x, z);
  cs.query(x, z, 0.1, c => { if ((c.t === 'circ' && !c.walk) || (c.t === 'box' && !c.walk)) return; if (!inside(c, x, z, 0.12)) return; const top = topAt(c, x, z); if (top <= y + step && top > g) g = top; });
  return g;
}
/** 岛缘截停：自 (x,z) 沿 (dx,dz) 被推开或冲出去时，落点在虚空就收在岸上。返回走得到的比例 0..1；gap=途中跨过了虚空而对岸接得住。
 *  hop=自己的位移技，可以越过缺口落到对岸；否则（被击退、闪避）遇到第一处虚空就停。起点已在虚空上空时不管 */
export function ashore(t: Terrain, cs: ColliderSet, x: number, z: number, y: number, dx: number, dz: number, hop = false): { k: number; gap: boolean } {
  const len = Math.hypot(dx, dz), v = t.void; if (v === null || len < 1e-4) return FULL; const n = Math.ceil(len / 0.35), firm = (k: number) => { const g = groundAt(t, cs, x + dx * k, z + dz * k, y); return g > v && (k === 0 || !hop || (g < y + 1.2 && g > y - 12)); };
  if (!firm(0)) return FULL; let last = 0, sea = -1; for (let i = 1; i <= n; i++) { if (firm(i / n)) last = i; else { if (sea < 0) sea = i; if (!hop) break; } }
  if (sea < 0) return FULL; const gap = last > sea; return last === n ? { k: 1, gap } : { k: Math.max(0, last / n - BRINK / len), gap };
}
const FULL = { k: 1, gap: false }, BRINK = 0.35;
/** 把圆柱体推出碰撞体；返回修正后的 xz 与是否碰撞 */
export function pushOut(cs: ColliderSet, x: number, z: number, y: number, r: number, h: number, step = 0.55): { x: number; z: number; hit: boolean } {
  let hit = false;
  for (let it = 0; it < 3; it++) {
    let moved = false;
    cs.query(x, z, r + 0.5, c => {
      const top = c.t === 'box' && c.ramp !== undefined ? topAt(c, x, z) : c.y1;
      if (y + h <= c.y0 + 0.05 || y + ((c.t === 'box' ? c.walk : c.walk) ? step : 0.05) >= top) return;
      if (c.t === 'circ') {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = r + c.r; if (d >= m) return;
        const k = d < 1e-4 ? 1 : m / d; x = c.x + (d < 1e-4 ? m : dx * k); z = c.z + dz * k; moved = hit = true;
      } else {
        const dx = x - c.x, dz = z - c.z, px = c.hx + r - Math.abs(dx), pz = c.hz + r - Math.abs(dz); if (px <= 0 || pz <= 0) return;
        const cx = Math.max(-c.hx, Math.min(c.hx, dx)), cz = Math.max(-c.hz, Math.min(c.hz, dz)), ex = dx - cx, ez = dz - cz, e = Math.hypot(ex, ez);
        if (e > 1e-5) { if (e >= r) return; x = c.x + cx + ex / e * r; z = c.z + cz + ez / e * r; }
        else if (px < pz) x = c.x + Math.sign(dx || 1) * (c.hx + r); else z = c.z + Math.sign(dz || 1) * (c.hz + r);
        moved = hit = true;
      }
    });
    if (!moved) break;
  }
  return { x, z, hit };
}
/** 根据实体视图生成碰撞体（建筑/资源点/宝箱/召唤墙/平台）。sim 与 client 必须用同一函数 */
export function collidersFor(v: { carried?: number; id: number; k: string; def?: string; x: number; y: number; z: number; rot: number; r?: number; h?: number; hpp?: number; scale?: number; data?: Record<string, unknown> }): Col[] {
  if (v.carried !== undefined) return [];
  switch (v.k) {
    case 'bld': {
      const d = getBuilding(v.def!); if (!d || !d.solid) return [];
      if (d.func.t === 'door' && v.data?.open) return [];
      const q = Math.round(v.rot / (Math.PI / 2)) & 3, sw = q % 2 === 1, w = (sw ? d.size[2] : d.size[0]) / 2, l = (sw ? d.size[0] : d.size[2]) / 2;
      return [{ t: 'box', id: v.id, x: v.x, z: v.z, hx: w, hz: l, y0: v.y, y1: v.y + d.size[1], walk: d.walkTop ?? false, ramp: d.id.startsWith('stairs') ? (q as 0 | 1 | 2 | 3) : undefined }];
    }
    case 'node': { if ((v.hpp ?? 1) <= 0) return []; const d = getNode(v.def!); if (!d || d.radius <= 0 || d.kind === 'fish' || d.kind === 'herb') return []; return [{ t: 'circ', id: v.id, x: v.x, z: v.z, r: d.radius * (v.scale ?? 1), y0: v.y - 1, y1: v.y + d.height * (v.scale ?? 1) }]; }
    case 'chest': return [{ t: 'box', id: v.id, x: v.x, z: v.z, hx: 0.55, hz: 0.55, y0: v.y, y1: v.y + 0.9, walk: false }];
    case 'npc': return [{ t: 'circ', id: v.id, x: v.x, z: v.z, r: 0.5, y0: v.y, y1: v.y + 1.8 }];
    case 'wall': { // 召唤墙：沿 rot 的垂直方向排成圆柱列
      const len = v.r ?? 4, n = Math.max(1, Math.round(len / 0.9)), out: Col[] = [], px = Math.cos(v.rot), pz = -Math.sin(v.rot);
      for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * (len / n); out.push({ t: 'circ', id: v.id, x: v.x + px * o, z: v.z + pz * o, r: 0.55, y0: v.y - 0.5, y1: v.y + (v.h ?? 2.5) }); }
      return out;
    }
    case 'platform': return [{ t: 'circ', id: v.id, x: v.x, z: v.z, r: v.r ?? 2, y0: v.y - 0.4, y1: v.y, walk: true }];
    default: return [];
  }
}
/** 地形自带构件 -> 碰撞体（id 用负数） */
export const collidersForSolids = (t: Terrain): Col[] => t.solids.flatMap((s, i) => s.decor ? [] : [{ t: 'box' as const, id: -1 - i, x: s.x, z: s.z, hx: s.hx, hz: s.hz, y0: s.y0, y1: s.y1, walk: s.walk ?? true }]);
