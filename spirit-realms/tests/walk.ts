/** 步行可达性：在 step 米栅格上按真实碰撞与坡度做 BFS（同一格可有多层，例如桥上与桥下） */
import { ColliderSet, collidersForSolids, groundAt, pushOut } from '../src/shared/physics';
import type { Terrain } from '../src/shared/terrain';
export function reachable(t: Terrain, from: { x: number; z: number; y: number }, step = 2) {
  const cs = new ColliderSet(); cs.add(...collidersForSolids(t)); const n = Math.floor(t.size / step) + 1, seen = new Set<number>(), q: [number, number, number][] = [], at = new Map<number, number[]>();
  const push = (i: number, j: number, y: number) => { const k = (j * n + i) * 64 + Math.max(0, Math.min(63, Math.round((y + 60) / 2.5))); if (seen.has(k)) return; seen.add(k); q.push([i, j, y]); const c = j * n + i, l = at.get(c); if (l) l.push(y); else at.set(c, [y]); };
  push(Math.round((from.x + t.half) / step), Math.round((from.z + t.half) / step), from.y);
  for (let h = 0; h < q.length; h++) {
    const [i, j, y] = q[h];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (!a && !b) continue; const u = i + a, v = j + b; if (u < 1 || v < 1 || u >= n - 1 || v >= n - 1) continue; const x = u * step - t.half, z = v * step - t.half, d = step * Math.hypot(a, b);
      if (t.void !== null && t.height(x, z) <= t.void) continue; let g = y, ok = true;
      // 半步采样，避免跨越薄墙与窄沟
      for (const f of [0.5, 1]) { const px = i * step - t.half + a * step * f, pz = j * step - t.half + b * step * f, ng = groundAt(t, cs, px, pz, g); if (Math.abs(ng - g) > Math.max(0.6, 1.1 * d * 0.5) || (t.water !== null && ng < t.water - 1) || (t.biome(px, pz) === 'lava' && ng < (t.lavaY ?? -99) + 0.3)) { ok = false; break; } const p = pushOut(cs, px, pz, ng, 0.4, 1.7); if (p.hit && Math.hypot(p.x - px, p.z - pz) > 0.3) { ok = false; break; } g = ng; }
      if (ok) push(u, v, g);
    }
  }
  /** 目标周围 r 米内是否有可达且高差不大的格 */
  const near = (p: { x: number; y: number; z: number }, r = 3) => { for (let i = Math.floor((p.x - r + t.half) / step); i <= Math.ceil((p.x + r + t.half) / step); i++) for (let j = Math.floor((p.z - r + t.half) / step); j <= Math.ceil((p.z + r + t.half) / step); j++) { const l = at.get(j * n + i); if (l && Math.hypot(i * step - t.half - p.x, j * step - t.half - p.z) <= r && l.some(y => Math.abs(y - p.y) < 3)) return true; } return false; };
  return { near, cells: at.size };
}
