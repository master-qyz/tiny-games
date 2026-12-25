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

/** 掉下去还能不能回来：从 from 往外铺（跳跃 1.5 米、任意高度跌落、游泳都算），再从 from 倒着铺回，返回铺得到却回不来的格子数与其中一处。rough 之外的边缘绝壁不计 */
export function trapped(t: Terrain, from: { x: number; z: number; y: number }, edge = t.half - 40) {
  const cs = new ColliderSet(); cs.add(...collidersForSolids(t)); const vd = t.void ?? -1e9, J = 1.5, node = new Map<number, [number, number, number]>(), back = new Map<number, number[]>(), q: number[] = [], key = (x: number, z: number, y: number) => ((x + 1024) * 2048 + z + 1024) * 64 + Math.max(0, Math.min(63, Math.round((y + 60) / 2.5)));
  const rim = (x: number, z: number, c: number) => { const v = t.height(x, z); return v <= vd ? c : v; }, steep = (x: number, z: number) => { const c = t.height(x, z), e = 0.55; return Math.hypot(rim(x + e, z, c) - rim(x - e, z, c), rim(x, z + e, c) - rim(x, z - e, c)) / 1.1; };
  const free = (x: number, z: number, y: number) => { const p = pushOut(cs, x, z, y, 0.42, 1.7); return !(p.hit && Math.hypot(p.x - x, p.z - z) > 0.3); }, surf = (x: number, z: number, y: number) => { const n = groundAt(t, cs, x, z, y, 0.42); return n <= vd ? NaN : t.water !== null && n < t.water - 1.15 ? t.water - 1.12 : n; }, onLand = (x: number, z: number, y: number) => Math.abs(y - t.height(x, z)) < 0.05;
  const add = (x: number, z: number, y: number) => { const k = key(x, z, y); if (!node.has(k)) { node.set(k, [x, z, y]); q.push(k); } return k; }, k0 = add(Math.round(from.x), Math.round(from.z), surf(Math.round(from.x), Math.round(from.z), from.y + 1));
  for (let h = 0; h < q.length; h++) {
    const k = q[h], [x, z, y] = node.get(k)!, sliding = steep(x, z) > 1.4 && onLand(x, z, y), link = (a: number, b: number, c: number) => { const n = add(a, b, c), l = back.get(n); if (l) l.push(k); else back.set(n, [k]); };
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (!a && !b || Math.max(Math.abs(x + a), Math.abs(z + b)) > edge) continue; const d = Math.hypot(a, b); let c = y, ok = true;
      for (let e = 1; e <= 4 && ok; e++) { const px = x + a * e / 4, pz = z + b * e / 4, n = surf(px, pz, c); if (n !== n || n - c > Math.max(0.42, 1.15 * d / 4) || !free(px, pz, n) || (n > c + 0.05 && steep(px, pz) > 1.15 && onLand(px, pz, n))) ok = false; c = n; }
      if (ok) { link(x + a, z + b, c); continue; } if (sliding) continue;
      for (const m of [1, 2]) { const u = x + a * m, v = z + b * m, n = surf(u, v, y + J - 0.42), mid = m === 2 ? surf(x + a, z + b, y + J - 0.42) : -1e9; if (n !== n || n > y + J || !free(u, v, Math.max(n, y + 0.6)) || (m === 2 && (!(mid <= y + J - 0.1) || !free(x + a, z + b, y + 0.9))) || (steep(u, v) > 1.4 && n > y && onLand(u, v, n)) || Math.max(Math.abs(u), Math.abs(v)) > edge) continue; link(u, v, n); }
    }
  }
  const good = new Set([k0]), r = [k0]; for (let h = 0; h < r.length; h++) for (const p of back.get(r[h]) ?? []) if (!good.has(p)) { good.add(p); r.push(p); } const bad = [...node].filter(([k]) => !good.has(k)); return { all: node.size, bad: bad.length, at: bad[bad.length >> 1]?.[1] };
}
