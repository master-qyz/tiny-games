/** 资源点布置：同一世界种子结果固定。生境加权 + 成簇 + 间距，避开水体、道路、陡坡、固定构件与兴趣点；出生点附近保底一圈新手资源 */
import type { NodeDef } from '../../../shared/types';
import type { Biome } from '../../../shared/terrain';
import type { World } from '../../world';
import { getNode } from '../../../shared/data';
import { Rng, hashStr } from '../../../shared/math';
import { pushOut } from '../../../shared/physics';

export interface Spot { slot: number; def: NodeDef; x: number; y: number; z: number; rot: number; scale: number }
interface Habitat { w: Partial<Record<Biome, number>>; slope: number; gap: number; group: number; spread: number; starter: number }
const H = (w: Habitat['w'], slope: number, gap: number, group: number, spread: number, starter: number): Habitat => ({ w, slope, gap, group, spread, starter });
/** gap=同类最小间距 group=每簇数量 spread=簇半径 starter=出生点保底数量 */
const HABITAT: Record<Exclude<NodeDef['kind'], 'lock'>, Habitat> = {
  tree: H({ forest: 1, grass: 0.3, snow: 0.7, sand: 0.8, rock: 0.2, metal: 0.7, crystal: 0.25, swamp: 0.4 }, 0.75, 3.2, 7, 12, 6),
  rock: H({ rock: 1, sand: 0.6, grass: 0.35, forest: 0.25, snow: 0.6, metal: 0.8, crystal: 0.6, swamp: 0.6 }, 0.9, 3.4, 3, 8, 4),
  ore: H({ rock: 1, crystal: 0.8, sand: 0.45, snow: 0.5, metal: 0.8, grass: 0.15, forest: 0.15, swamp: 0.4 }, 0.95, 3.6, 4, 8, 2),
  crystal: H({ crystal: 1, rock: 0.9, metal: 0.7, snow: 0.35, sand: 0.35, forest: 0.2, grass: 0.12, swamp: 0.5 }, 0.95, 5, 2, 6, 1),
  bush: H({ grass: 1, forest: 0.7, sand: 0.8, snow: 0.8, rock: 0.3, metal: 0.5, swamp: 0.7, crystal: 0.3 }, 0.7, 2.2, 4, 8, 5),
  herb: H({ forest: 1, grass: 0.8, swamp: 0.9, snow: 0.7, sand: 0.35, rock: 0.4, metal: 0.6, crystal: 0.5 }, 0.7, 2, 3, 6, 3),
  fish: H({ water: 1 }, 9, 9, 1, 0, 0),
};
/** 生长在浅水中的资源（按模型判断） */
const AQUATIC = new Set(['kelp', 'coral', 'clam']);
const MARGIN: Partial<Record<string, number>> = { spawn: 0, gate: 4, altar: 4, rift: 4, npc: 2.5, camp: 0, boss: 2, chest: 2.5, lock: 2, container: 2, extract: 3, guardian: 1, raider: 0, ruin: -99 };

export function layout(w: World): Spot[] {
  const t = w.terrain, rng = new Rng(hashStr(`${w.def.id}:nodes:${w.seed}`)), out: Spot[] = [], cells = new Map<number, Spot[]>(), C = 8, R = t.half - 6;
  const key = (x: number, z: number) => (Math.floor(x / C) + 512) * 1024 + Math.floor(z / C) + 512;
  const clash = (x: number, z: number, d: NodeDef, gap: number) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of cells.get(key(x + i * C, z + j * C)) ?? []) { const m = s.def.id === d.id || s.def.kind === d.kind ? Math.max(gap, d.radius + s.def.radius + 0.8) : d.radius + s.def.radius + 1.2; if ((s.x - x) ** 2 + (s.z - z) ** 2 < m * m) return true; }
    return false;
  };
  const nearPoi = (x: number, z: number) => t.pois.some(p => { const m = p.r + (MARGIN[p.kind] ?? 1); return m > 0 && (p.x - x) ** 2 + (p.z - z) ** 2 < m * m; });
  /** ease 0..1：反复失败时逐步放宽生境要求，保证数量 */
  const fits = (d: NodeDef, h: Habitat, x: number, z: number, ease: number): boolean => {
    if (Math.abs(x) > R || Math.abs(z) > R || w.isVoid(x, z)) return false; const y = t.height(x, z), depth = t.water === null ? -1 : t.water - y, b = t.biome(x, z);
    if (d.kind === 'fish') { if (depth < 0.7 - ease * 0.4) return false; }
    else if (AQUATIC.has(d.model) && t.water !== null) { if (depth < 0.15 - ease * 0.6 || depth > 3 + ease * 3 || b === 'lava' || b === 'path') return false; }
    else { if (depth > -0.15 || b === 'path' || b === 'lava' || b === 'water' || b === 'void' || t.slope(x, z) > h.slope) return false; if (rng.next() > Math.max(h.w[b] ?? 0.1, ease)) return false; }
    if (nearPoi(x, z) || clash(x, z, d, h.gap)) return false;
    return !pushOut(w.cols, x, z, y, Math.max(0.5, d.radius) + 0.5, 1.6).hit && w.ground(x, z, y + 1.5) - y < 0.3;
  };
  const push = (d: NodeDef, x: number, z: number) => {
    const scale = d.kind === 'tree' ? rng.range(0.82, 1.2) : d.kind === 'fish' ? 1 : rng.range(0.88, 1.12), s: Spot = { slot: out.length, def: d, x, y: d.kind === 'fish' ? t.water! : t.height(x, z), z, rot: rng.next() * Math.PI * 2, scale };
    out.push(s); const k = key(x, z), l = cells.get(k); if (l) l.push(s); else cells.set(k, [s]);
  };
  const uniform = (): [number, number] => { if (t.rooms?.length) { const r = rng.pick(t.rooms); return [r.x + rng.range(-r.hx, r.hx) * 0.85, r.z + rng.range(-r.hz, r.hz) * 0.85]; } return [rng.range(-R, R), rng.range(-R, R)]; };
  const spawn = w.tier ? undefined : t.pois.find(p => p.kind === 'spawn');
  for (const { id, n } of w.def.nodes) {
    const d = getNode(id); if (!d || d.kind === 'lock' || (d.kind === 'fish' && t.water === null)) continue; const h = HABITAT[d.kind]; let left = n;
    if (spawn && d.tier <= 1) for (let k = Math.min(left, h.starter, Math.ceil(n / 5)), i = 0; k > 0 && i < 160; i++) { const a = rng.next() * Math.PI * 2, r = spawn.r + rng.range(5, 40); const x = spawn.x + Math.sin(a) * r, z = spawn.z + Math.cos(a) * r; if (fits(d, h, x, z, Math.min(0.9, i / 80))) { push(d, x, z); k--; left--; } }
    for (let miss = 0; left > 0 && miss < 400;) {
      const [cx, cz] = uniform(); if (!fits(d, h, cx, cz, miss < 60 ? 0 : Math.min(1, (miss - 60) / 200))) { miss++; continue; }
      push(d, cx, cz); left--; miss = 0;
      for (let k = Math.min(left, rng.int(0, h.group * 2 - 2)), i = 0; k > 0 && i < h.group * 4; i++) { const a = rng.next() * Math.PI * 2, r = h.spread * Math.sqrt(rng.next()), x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; if (fits(d, h, x, z, 0.3)) { push(d, x, z); left--; k--; } }
    }
  }
  return out;
}
