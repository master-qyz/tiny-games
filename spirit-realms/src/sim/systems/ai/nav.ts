/** 网格寻路：仅在直线转向走不通时使用。地形通行性按格缓存；每世界每 tick 至多一次搜索，保证帧耗可控。 */
import { groundAt } from '../../../shared/physics';
import type { World } from '../../world';
import type { Caps } from './common';
export interface Path { pts: [number, number][]; i: number; tx: number; tz: number; partial: boolean }

/** 该点会否被碰撞体阻挡（可跨越的矮台阶与斜坡不算） */
export function solidAt(w: World, x: number, z: number, y: number, r: number, h: number): boolean {
  let hit = false;
  w.cols.query(x, z, r + 0.1, c => {
    if (hit || (c.t === 'box' && c.ramp !== undefined) || y + h <= c.y0 + 0.05 || y + (c.walk ? 0.6 : 0.05) >= c.y1) return;
    if (c.t === 'circ') { if ((x - c.x) ** 2 + (z - c.z) ** 2 < (r + c.r) ** 2) hit = true; return; }
    const ex = Math.max(0, Math.abs(x - c.x) - c.hx), ez = Math.max(0, Math.abs(z - c.z) - c.hz); if (ex * ex + ez * ez < r * r) hit = true;
  });
  return hit;
}
/** 视线：只被高墙类盒体遮挡（树木、地形起伏忽略） */
export function sight(w: World, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az), n = Math.min(48, Math.ceil(d / 0.9));
  for (let i = 1; i < n; i++) {
    const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t + 1; let hit = false;
    w.cols.query(x, z, 0.05, c => { if (!hit && c.t === 'box' && c.ramp === undefined && y > c.y0 && y < c.y1 && Math.abs(x - c.x) <= c.hx && Math.abs(z - c.z) <= c.hz) hit = true; });
    if (hit) return false;
  }
  return true;
}

interface Nav { at: number; used: number; maps: Map<number, number>[] }
const nav = (w: World): Nav => { const s = (w.state.aiNav ??= { at: w.time, used: -1, maps: [] }) as Nav; if (w.time - s.at > 12) { s.at = w.time; s.maps = []; } return s; };
const OFF = 1024, W = 2048;
/** 格高度；NaN=不可通行 */
function cell(w: World, n: Nav, c: Caps, i: number, j: number, s: number): number {
  const cls = (s > 1.5 ? 4 : 0) + (c.fly ? 2 : c.aqua ? 1 : 0), m = n.maps[cls] ??= new Map(), k = (i + OFF) * W + j + OFF; let h = m.get(k);
  if (h === undefined) {
    const x = i * s, z = j * s, half = w.terrain.half - 3; h = NaN;
    if (Math.abs(x) < half && Math.abs(z) < half && (c.fly || (!w.isVoid(x, z) && (c.aqua || !w.isWater(x, z))))) {
      const g = Math.max(groundAt(w.terrain, w.cols, x, z, w.terrain.height(x, z) + 0.6), c.fly && w.terrain.void !== null ? w.terrain.void : -1e9);
      if (!solidAt(w, x, z, g + c.hover, s > 1.5 ? 0.55 : 0.42, 1.5)) h = g;
    }
    m.set(k, h);
  }
  return h;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** A*；到不了时返回通往最近处的部分路径；本 tick 预算已用完返回 null */
export function findPath(w: World, c: Caps, x: number, z: number, tx: number, tz: number): Path | null {
  const n = nav(w); if (n.used === w.time) return null; n.used = w.time;
  const far = Math.hypot(tx - x, tz - z), s = far > 45 ? 2 : 1, max = far > 45 ? 5000 : 2600;
  const si = Math.round(x / s), sj = Math.round(z / s), gi = Math.round(tx / s), gj = Math.round(tz / s);
  const g = new Map<number, number>(), from = new Map<number, number>(), closed = new Set<number>(), hk: number[] = [], hf: number[] = [];
  const key = (i: number, j: number) => (i + OFF) * W + j + OFF, hOf = (i: number, j: number) => { const a = Math.abs(i - gi), b = Math.abs(j - gj); return Math.max(a, b) + 0.41 * Math.min(a, b); };
  const push = (k: number, f: number) => { let i = hk.length; hk.push(k); hf.push(f); while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hk[i] = hk[p]; hf[i] = hf[p]; i = p; } hk[i] = k; hf[i] = f; };
  const pop = () => { const r = hk[0], k = hk.pop()!, f = hf.pop()!, l = hk.length; if (l) { let i = 0; for (;;) { let a = 2 * i + 1; if (a >= l) break; if (a + 1 < l && hf[a + 1] < hf[a]) a++; if (hf[a] >= f) break; hk[i] = hk[a]; hf[i] = hf[a]; i = a; } hk[i] = k; hf[i] = f; } return r; };
  const start = key(si, sj); g.set(start, 0); push(start, hOf(si, sj)); let best = start, bh = hOf(si, sj), goal = -1, cnt = 0;
  while (hk.length && cnt++ < max) {
    const k = pop(); if (closed.has(k)) continue; closed.add(k); const i = Math.floor(k / W) - OFF, j = k % W - OFF, h = hOf(i, j); if (h < bh) { bh = h; best = k; } if (h < 0.5) { goal = k; break; }
    const y0 = cell(w, n, c, i, j, s), gk = g.get(k)!;
    for (const [a, b] of DIRS) {
      const ni = i + a, nj = j + b, nk = key(ni, nj); if (closed.has(nk)) continue; const y1 = cell(w, n, c, ni, nj, s), diag = a && b; if (y1 !== y1) continue;
      if (y0 === y0 && !c.fly && Math.abs(y1 - y0) > 1.15 * s * (diag ? 1.41 : 1)) continue;
      if (diag && (Number.isNaN(cell(w, n, c, i + a, j, s)) || Number.isNaN(cell(w, n, c, i, j + b, s)))) continue;
      const ng = gk + (diag ? 1.41 : 1); if (ng < (g.get(nk) ?? 1e9)) { g.set(nk, ng); from.set(nk, k); push(nk, ng + hOf(ni, nj)); }
    }
  }
  const pts: [number, number][] = []; let k = goal >= 0 ? goal : best; while (k !== start) { pts.push([(Math.floor(k / W) - OFF) * s, (k % W - OFF) * s]); k = from.get(k)!; }
  pts.reverse(); if (goal >= 0) pts.push([tx, tz]);
  // 抽稀：去掉共线点
  const out: [number, number][] = []; for (let q = 0; q < pts.length; q++) { const a = out[out.length - 1], b = pts[q], d = pts[q + 1]; if (a && d && Math.abs((b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0])) < 0.05) continue; out.push(b); }
  return { pts: out, i: 0, tx, tz, partial: goal < 0 };
}
/** 直线可走（逐米检查通行格） */
export function clearLine(w: World, c: Caps, x: number, z: number, tx: number, tz: number): boolean {
  const n = nav(w), d = Math.hypot(tx - x, tz - z), m = Math.min(60, Math.ceil(d)); let last = NaN;
  for (let i = 1; i < m; i++) { const h = cell(w, n, c, Math.round(x + (tx - x) * i / m), Math.round(z + (tz - z) * i / m), 1); if (h !== h || (!c.fly && last === last && Math.abs(h - last) > 1.6)) return false; last = h; }
  return true;
}
