/**
 * 建造吸附与合法性（纯函数，服务器校验与客户端放置预览共用同一份）。
 * 约定：BldEnt.y 为底面高度；rot 参数为四分之一圈 0..3（实体上存弧度 q*π/2）。
 * snapBuilding 幂等：把吸附结果再次传入得到同一结果，因此客户端直接发送预览坐标即可。
 */
import type { BuildingDef } from './types';
import type { EntView } from './protocol';
import type { Terrain, PoiKind } from './terrain';
import { GRID, PLAYER } from './constants';
import { getBuilding, getNode } from './data';

export const BUILD_REACH = 12;             // 放置距离
export const STORE_REACH = 12;             // 就近箱子取料/入库距离
const EPS = 0.08, SHRINK = 0.16, SPAN = 3; // 悬挑：最多离支撑点 3 格
export type Quarter = 0 | 1 | 2 | 3;
export interface Placement { x: number; y: number; z: number; rot: Quarter }
export interface BldLike { id: number; def: string; x: number; y: number; z: number; rot: number }
export interface Blocker { x: number; y: number; z: number; r: number; h: number; k: string }
export interface BuildEnv {
  terrain: Terrain; realm?: boolean;
  /** 返回中心在 r 米内的建筑 / 障碍（可多返回，不可漏） */
  blds(x: number, z: number, r: number): BldLike[];
  blockers(x: number, z: number, r: number): Blocker[];
}
export const quarterOf = (rad: number): Quarter => ((Math.round(rad / (Math.PI / 2)) % 4) + 4) % 4 as Quarter;
/** 占地半宽 [x, z] */
export const footprint = (d: BuildingDef, q: number): [number, number] => q % 2 ? [d.size[2] / 2, d.size[0] / 2] : [d.size[0] / 2, d.size[2] / 2];
export const isRamp = (d: BuildingDef) => d.id.startsWith('stairs');
/** 地基/楼板：可站立的薄板 */
export const isSlab = (d: BuildingDef) => d.snap === 'grid' && !!d.walkTop && d.size[1] <= 1 && d.cat === 'struct' && !isRamp(d);
const isWall = (d: BuildingDef) => d.snap === 'edge' && d.solid && d.size[1] >= 2;
const isRoof = (d: BuildingDef) => d.snap === 'grid' && d.cat === 'struct' && !isSlab(d) && !isRamp(d);
/** 立柱：自由摆放，柱顶可架楼板与屋顶 */
const isPost = (d: BuildingDef) => d.snap === 'free' && d.solid && d.cat === 'struct' && d.size[1] >= 2;
const cells = (len: number) => Math.max(1, Math.round(len / GRID));
const snapC = (v: number, n: number) => n % 2 ? Math.floor(v / GRID) * GRID + GRID / 2 : Math.round(v / GRID) * GRID;

/** 占地内地形起伏 */
function relief(t: Terrain, x: number, z: number, hx: number, hz: number) {
  let min = Infinity, max = -Infinity; const nx = Math.max(1, Math.ceil(hx)), nz = Math.max(1, Math.ceil(hz));
  for (let i = -nx; i <= nx; i++) for (let j = -nz; j <= nz; j++) { const h = t.height(x + i / nx * hx * 0.95, z + j / nz * hz * 0.95); if (h < min) min = h; if (h > max) max = h; }
  return { min, max };
}
const slopeTol = (d: BuildingDef) => isSlab(d) ? 2.4 : d.snap === 'edge' ? 1.6 : Math.min(1.4, 0.5 + Math.max(d.size[0], d.size[2]) * 0.2);

interface Level { y: number; bias: number; by?: BldLike; kind: 'ground' | 'top' | 'align' }
/** 该水平位置上所有可放置的底面高度 */
function levels(d: BuildingDef, x: number, z: number, q: number, env: BuildEnv, skip?: number): Level[] {
  const [hx, hz] = footprint(d, q), t = env.terrain, h = d.size[1], out: Level[] = [], slab = isSlab(d), g = relief(t, x, z, hx, hz);
  const dry = t.water === null || g.max >= t.water - 0.4, solid = t.void === null || g.min > t.void;
  if (solid && dry && g.max - g.min <= slopeTol(d)) out.push({ y: slab ? g.max + 0.15 - h : d.func.t === 'plot' ? g.max - 0.05 : g.min, bias: 0, kind: 'ground' });
  if (solid && !dry && slab && t.water! - g.min <= 8) out.push({ y: t.water! + 0.4 - h, bias: 0, kind: 'ground' });     // 水上栈台
  for (const b of env.blds(x, z, hx + hz + 6)) {
    if (b.id === skip) continue; const bd = getBuilding(b.def); if (!bd) continue;
    const bq = quarterOf(b.rot), [bx, bz] = footprint(bd, bq), ox = hx + bx - Math.abs(x - b.x), oz = hz + bz - Math.abs(z - b.z), top = b.y + bd.size[1];
    if (ox < -0.12 || oz < -0.12) continue;
    const share = Math.max(ox, oz) > 0.5, over = ox > 0.12 && oz > 0.12, center = Math.abs(x - b.x) <= bx && Math.abs(z - b.z) <= bz;
    if (d.snap === 'edge') {
      if (bd.walkTop && !isRamp(bd) && share) out.push({ y: top, bias: 0.6, by: b, kind: 'top' });
      else if (isWall(bd) && over && bq % 2 === q % 2) out.push({ y: top, bias: 0, by: b, kind: 'top' });
    } else if (d.snap === 'grid') {
      if (bd.walkTop && !isRamp(bd) && over) out.push({ y: top, bias: slab ? 0 : 0.6, by: b, kind: 'top' });
      else if (((isWall(bd) && share) || (isPost(bd) && ox > 0 && oz > 0)) && d.cat === 'struct') out.push({ y: top, bias: 0, by: b, kind: 'top' });
      if (isRamp(bd) && slab && share && !over) out.push({ y: top - h, bias: 0.3, by: b, kind: 'top' });
      if (share && !over && slab && isSlab(bd)) { const y = top - h; if (g.max <= y + h + 0.05) out.push({ y, bias: 1, by: b, kind: 'align' }); }
      if (share && !over && isRoof(d) && isRoof(bd)) for (const y of [b.y, top, b.y - h]) out.push({ y, bias: 0, by: b, kind: 'align' });
    } else if (center && ((bd.walkTop && !isRamp(bd)) || (bd.solid && bd.snap !== 'edge' && !isRamp(bd) && !isRoof(bd) && Math.max(d.size[0], d.size[2]) <= 1.3 && bd.size[1] <= 1.4))) out.push({ y: top, bias: 0.6, by: b, kind: 'top' });
  }
  return out;
}
/** 吸附：返回最接近 (x,y,z) 的合法网格位置与高度（不检查碰撞） */
export function snapBuilding(d: BuildingDef, x: number, y: number, z: number, rot: number, env: BuildEnv): Placement {
  const q = ((Math.round(rot) % 4) + 4) % 4 as Quarter;
  if (d.snap === 'grid') { x = snapC(x, cells(q % 2 ? d.size[2] : d.size[0])); z = snapC(z, cells(q % 2 ? d.size[0] : d.size[2])); }
  else if (d.snap === 'edge') { const n = cells(d.size[0]); if (q % 2) { x = Math.round(x / GRID) * GRID; z = snapC(z, n); } else { z = Math.round(z / GRID) * GRID; x = snapC(x, n); } }
  else { x = Math.round(x * 4) / 4; z = Math.round(z * 4) / 4; }
  let best: Level | undefined, bs = Infinity;
  for (const l of levels(d, x, z, q, env)) { const s = Math.abs(l.y - y) - l.bias; if (s < bs - 1e-6) { bs = s; best = l; } }
  return { x, y: best?.y ?? env.terrain.height(x, z), z, rot: q };
}
/**
 * 盖顶时准星该算指着哪一格：对着墙（里外都行）或屋里的地面，取墙围着、脚下有地基的那一格，底面取墙顶。
 * 只供放置预览挑落点，算出的点再交给 snapBuilding；近处没有墙、柱、邻顶可依时返回 null。楼板只在指着墙的上半截时才这么算。
 * 屋顶是单坡，低的一边（朝向 0 时为 -z）是檐：rot 之檐下没有墙而别的边有，就转过去，两排顶自然拼成人字。
 */
export function overheadSpot(d: BuildingDef, x: number, y: number, z: number, env: BuildEnv, rot = 0): { x: number; y: number; z: number; rot: number } | null {
  const roof = isRoof(d); if (!roof && !d.id.startsWith('floor_')) return null; if (d.size[0] !== GRID || d.size[2] !== GRID) return null;
  const cx = snapC(x, 1), cz = snapC(z, 1), near = (v: number, c: number) => Math.abs(v - c) > GRID / 2 - 0.35 ? [c, c + Math.sign(v - c) * GRID] : [c], bl = env.blds(x, z, 8); let best: { x: number; y: number; z: number; rot: number } | null = null, bs = 0;
  for (const px of near(x, cx)) for (const pz of near(z, cz)) {
    let s = px === cx && pz === cz ? 0.1 : 0, top = NaN, full = false; const eave = [false, false, false, false];
    for (const b of bl) {
      const bd = getBuilding(b.def); if (!bd) continue; const [bx, bz] = footprint(bd, quarterOf(b.rot)), ox = GRID / 2 + bx - Math.abs(px - b.x), oz = GRID / 2 + bz - Math.abs(pz - b.z), t = b.y + bd.size[1]; if (ox < -0.12 || oz < -0.12) continue;
      if ((isWall(bd) && Math.max(ox, oz) > 0.5) || (isPost(bd) && ox > 0 && oz > 0)) { if (y < b.y - 0.5 || y > t + (roof ? 1.3 : 0.4) || (!roof && y < t - 1.4)) continue; s++; if (isWall(bd)) eave[Math.abs(b.x - px) > Math.abs(b.z - pz) ? (b.x > px ? 3 : 1) : b.z > pz ? 2 : 0] = true; if (!(Math.abs(top - y) < Math.abs(t - y))) top = t; }
      else if (roof && isRoof(bd)) { if (b.y < y - 1.3 || b.y > y + 3.6) continue; if (ox > 0.12 && oz > 0.12) full = true; else if (Math.max(ox, oz) > 0.5) { s += 0.5; if (Number.isNaN(top)) top = b.y; } }
      else if (isSlab(bd) && ox > 1 && oz > 1 && t > y - 3.6 && t < y + 0.6) s += 3;
    }
    if (!full && !Number.isNaN(top) && s > bs) { bs = s; best = { x: px, y: top, z: pz, rot: roof ? [rot, rot + 2, rot + 1, rot + 3].map(q => q % 4).find(q => eave[q]) ?? rot : rot }; }
  }
  return best;
}
/** 两点之间（高度 y 处）隔着墙；门洞不算 */
export function wallBetween(env: BuildEnv, ax: number, az: number, bx: number, bz: number, y: number): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.08)), l = env.blds((ax + bx) / 2, (az + bz) / 2, n * 0.04 + 2).flatMap(b => { const d = getBuilding(b.def); return d && isWall(d) && d.func.t !== 'door' && y > b.y && y < b.y + d.size[1] ? [[b.x, b.z, ...footprint(d, quarterOf(b.rot))]] : []; });
  if (l.length) for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (l.some(([wx, wz, hx, hz]) => Math.abs(x - wx) <= hx && Math.abs(z - wz) <= hz)) return true; }
  return false;
}
/** 是否有支撑；depth 递归用于悬挑楼板/屋面 */
export function supported(d: BuildingDef, p: Placement, env: BuildEnv, skip?: number, span = SPAN, seen: Set<number> = new Set()): boolean {
  const ls = levels(d, p.x, p.z, p.rot, env, skip); if (ls.some(l => l.kind !== 'align' && Math.abs(l.y - p.y) < EPS)) return true;
  if (isSlab(d)) { const [hx, hz] = footprint(d, p.rot), g = relief(env.terrain, p.x, p.z, hx, hz), top = p.y + d.size[1], t = env.terrain; if ((t.void === null || g.min > t.void) && g.max <= top + 0.05 && top - g.min <= 3.6) return true; }
  if (span <= 0) return false;
  for (const l of ls) if (l.kind === 'align' && Math.abs(l.y - p.y) < EPS && !seen.has(l.by!.id)) { seen.add(l.by!.id); const bd = getBuilding(l.by!.def)!; if (supported(bd, { x: l.by!.x, y: l.by!.y, z: l.by!.z, rot: quarterOf(l.by!.rot) }, env, skip, span - 1, seen)) return true; }
  return false;
}
const NO_BUILD: Partial<Record<PoiKind, number>> = { spawn: 2, gate: 6, boss: 30, altar: 6, npc: 3, rift: 6, lock: 3, chest: 2, extract: 6, way: 3 };
/** 床与灶虽能踩过去，也不许嵌进墙和地基 */
const embed = (a: BuildingDef, b: BuildingDef) => (a.func.t === 'bed' || a.func.t === 'station') && b.cat === 'struct';
/** 能否放置（位置须先经 snapBuilding）。from=玩家位置，提供则检查距离 */
export function canPlace(d: BuildingDef, p: Placement, env: BuildEnv, from?: { x: number; y?: number; z: number }): { ok: boolean; why?: string } {
  const no = (why: string) => ({ ok: false, why }), t = env.terrain, [hx, hz] = footprint(d, p.rot), h = d.size[1], y0 = p.y, y1 = p.y + h;
  if (env.realm) return no('秘境之中无法建造');
  if (![p.x, p.y, p.z].every(Number.isFinite)) return no('位置无效');
  if (from && Math.hypot(p.x - from.x, p.z - from.z) > BUILD_REACH + Math.max(hx, hz)) return no('距离太远');
  if (Math.abs(p.x) > t.half - 6 || Math.abs(p.z) > t.half - 6) return no('已到世界边缘');
  for (const o of t.pois) { const r = NO_BUILD[o.kind]; if (r !== undefined && Math.hypot(o.x - p.x, o.z - p.z) < Math.min(Math.max(o.r, 1), r) + Math.max(hx, hz)) return no('此处灵脉特殊，不可建造'); }
  if (t.void !== null && d.snap === 'grid' && t.height(p.x, p.z) <= t.void) return no('岛外是虚空，不能悬空往外盖');   // 楼板、楼梯、屋顶都不出岛，墙与摆设依着楼板，自然也出不去
  if (!supported(d, p, env)) { const g = relief(t, p.x, p.z, hx, hz); return no(t.void !== null && g.min <= t.void ? '下方是虚空，缺少支撑' : t.water !== null && g.max < t.water - 0.4 ? '水上需先搭建地基' : g.max - g.min > slopeTol(d) ? '地面过于陡峭' : '缺少支撑'); }
  for (const s of t.solids) if (!s.decor && Math.abs(s.x - p.x) < s.hx + hx - SHRINK && Math.abs(s.z - p.z) < s.hz + hz - SHRINK && s.y0 < y1 - EPS && s.y1 > y0 + EPS + (isSlab(d) ? h : 0)) return no('被遗迹挡住了');
  for (const b of env.blds(p.x, p.z, hx + hz + 6)) {
    const bd = getBuilding(b.def); if (!bd) continue; const bq = quarterOf(b.rot), [bx, bz] = footprint(bd, bq);
    const ox = hx + bx - Math.abs(p.x - b.x), oz = hz + bz - Math.abs(p.z - b.z); if (ox <= SHRINK || oz <= SHRINK || b.y >= y1 - EPS || b.y + bd.size[1] <= y0 + EPS) { if (d.snap !== 'edge' || bd.snap !== 'edge' || ox <= 0 || oz <= 0 || b.y >= y1 - EPS || b.y + bd.size[1] <= y0 + EPS) continue; }
    if (d.snap === 'edge' && bd.snap === 'edge') { if (bq % 2 === p.rot % 2 && Math.max(ox, oz) > 0.3) return no(`与「${bd.name}」重叠`); continue; }   // 墙角共边允许
    if ((!d.solid || !bd.solid) && b.def !== d.id && !embed(d, bd) && !embed(bd, d) && (d.snap === 'free' || bd.snap === 'free' || d.snap === 'top' || bd.snap === 'top')) continue;      // 地毯/挂饰等无体积物
    return no(`与「${bd.name}」重叠`);
  }
  const slab = isSlab(d);
  for (const b of env.blockers(p.x, p.z, Math.hypot(hx, hz) + 3)) {
    const dx = Math.max(0, Math.abs(b.x - p.x) - hx), dz = Math.max(0, Math.abs(b.z - p.z) - hz); if (dx * dx + dz * dz >= (b.r * 0.9) ** 2 || b.y >= y1 - EPS || b.y + b.h <= y0 + EPS) continue;
    if (b.k === 'player') { if (!d.solid || (slab && y1 <= b.y + PLAYER.step)) continue; return no('有人挡在这里'); }
    return no(b.k === 'plot' ? '这里种着作物' : b.k === 'node' ? '被资源点挡住了' : '这里被占用了');
  }
  return { ok: true };
}
/** 灌木/药草不阻挡建造，落成时自动清除 */
export const softNode = (defId: string) => { const n = getNode(defId); return !n || n.kind === 'bush' || n.kind === 'herb' || n.kind === 'fish'; };
/** 实体视图 -> 障碍 */
export function blockerOf(v: Pick<EntView, 'k' | 'x' | 'y' | 'z' | 'def' | 'hpp' | 'scale' | 'r' | 'h'>): Blocker | null {
  switch (v.k) {
    case 'player': return { x: v.x, y: v.y, z: v.z, r: PLAYER.radius, h: PLAYER.height, k: 'player' };
    case 'npc': return { x: v.x, y: v.y - 1, z: v.z, r: 1.2, h: 3, k: 'npc' };
    case 'node': { const n = getNode(v.def ?? ''); return !n || (v.hpp ?? 1) <= 0 || softNode(n.id) ? null : { x: v.x, y: v.y - 1, z: v.z, r: Math.max(0.3, n.radius * (v.scale ?? 1)), h: n.height * (v.scale ?? 1) + 1, k: 'node' }; }
    case 'chest': case 'portal': case 'extract': return { x: v.x, y: v.y - 1, z: v.z, r: 1, h: 3, k: v.k };
    case 'plot': return v.def ? { x: v.x, y: v.y - 0.2, z: v.z, r: 0.45, h: 0.6, k: 'plot' } : null;
    default: return null;
  }
}
/** 客户端：由实体视图集合构造放置环境 */
export function envFromViews(terrain: Terrain, views: Iterable<EntView>, realm = false): BuildEnv {
  const bl: BldLike[] = [], bk: Blocker[] = [];
  for (const v of views) { if (v.k === 'bld') bl.push({ id: v.id, def: v.def!, x: v.x, y: v.y, z: v.z, rot: v.rot }); else { const b = blockerOf(v); if (b) bk.push(b); } }
  const near = <T extends { x: number; z: number }>(l: T[], x: number, z: number, r: number) => l.filter(o => Math.abs(o.x - x) <= r && Math.abs(o.z - z) <= r);
  return { terrain, realm, blds: (x, z, r) => near(bl, x, z, r), blockers: (x, z, r) => near(bk, x, z, r) };
}
// ───── 开垦（1m 网格）─────
export const tillCell = (v: number) => Math.floor(v) + 0.5;
/** 该地面能否开垦（地形部分；占用由服务器检查）。返回原因或 null */
export function tillBlock(t: Terrain, x: number, z: number): string | null {
  const h = t.height(x, z), b = t.biome(x, z);
  if (t.void !== null && h <= t.void) return '脚下是虚空';
  if ((t.water !== null && h < t.water + 0.05) || b === 'water') return '水中无法开垦';
  if (t.slope(x, z) > 0.42) return '坡度太陡';
  if (b === 'path') return '这是踩实的土路，换到旁边的草地上翻';
  return b === 'rock' || b === 'lava' || b === 'metal' || b === 'crystal' || b === 'void' ? '土质坚硬，可改用种植床' : null;
}
