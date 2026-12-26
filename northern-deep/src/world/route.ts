// 航线与自动航行。用高度场抽一张粗网格跑 A*，再把折线拉直；跟线时看着前方的礁石临时绕。
import { clamp, wrapPi } from '../core/math';
import type { HeightField, SailInput, SailState } from './api';
import { bearing } from './sail';

export interface Rock { x: number; z: number; r: number }
export interface NavGrid { n: number; cell: number; x0: number; z0: number; /** 0 不可走，1 起为代价 */ cost: Float32Array }
export interface Route { pts: { x: number; z: number }[]; len: number; /** 目标落在陆上时已挪到最近的水面 */ moved: boolean }

/** cell 米一格；离岸越近代价越高，航线自然走在水道中间。rocks 是高度场里没有的礁石 */
export function buildNav(f: HeightField, o: { radius: number; draft?: number; clear?: number; cell?: number; rocks?: Rock[] }): NavGrid {
  const cell = o.cell ?? 24, R = o.radius * 0.97, n = Math.ceil((2 * R) / cell), x0 = -R, z0 = -R, cost = new Float32Array(n * n), need = (o.draft ?? 0.5) + 0.7, clear = o.clear ?? 4;
  const sdfAt = (x: number, z: number) => { const u = clamp(Math.round(((x - f.x0) / f.size) * (f.n - 1)), 0, f.n - 1), v = clamp(Math.round(((z - f.z0) / f.size) * (f.n - 1)), 0, f.n - 1); return f.sdf[v * f.n + u]!; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell; if (x * x + z * z > R * R) continue;
    const q = cell * 0.36, d = Math.min(f.depthAt(x, z), f.depthAt(x + q, z + q), f.depthAt(x - q, z + q), f.depthAt(x + q, z - q), f.depthAt(x - q, z - q)), s = sdfAt(x, z);
    if (d < need || s < clear) continue;
    cost[j * n + i] = 1 + 2.2 * clamp(1 - (s - clear) / 60) ** 2 + 0.8 * clamp(1 - (d - need) / 4);
  }
  for (const k of o.rocks ?? []) {
    const rr = k.r + clear + cell * 0.35, a = Math.floor((k.x - rr - x0) / cell), b = Math.ceil((k.x + rr - x0) / cell), c = Math.floor((k.z - rr - z0) / cell), e = Math.ceil((k.z + rr - z0) / cell);
    for (let j = Math.max(0, c); j <= Math.min(n - 1, e); j++) for (let i = Math.max(0, a); i <= Math.min(n - 1, b); i++) if (Math.hypot(x0 + (i + 0.5) * cell - k.x, z0 + (j + 0.5) * cell - k.z) < rr) cost[j * n + i] = 0;
  }
  return { n, cell, x0, z0, cost };
}
const freeNear = (g: NavGrid, x: number, z: number, max = 14): number => {
  const ci = clamp(Math.floor((x - g.x0) / g.cell), 0, g.n - 1), cj = clamp(Math.floor((z - g.z0) / g.cell), 0, g.n - 1); let best = -1, bd = 1e9;
  for (let r = 0; r <= max; r++) {
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= g.n || j >= g.n || g.cost[j * g.n + i] === 0) continue;
      const d = Math.hypot(g.x0 + (i + 0.5) * g.cell - x, g.z0 + (j + 0.5) * g.cell - z); if (d < bd) { bd = d; best = j * g.n + i; }
    }
    if (best >= 0 && r * g.cell > bd) break;
  }
  return best;
};
/** 直线是否全程可走，且不比绕行更贴岸 */
const clearLine = (g: NavGrid, ax: number, az: number, bx: number, bz: number, cap: number) => {
  const l = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(l / (g.cell * 0.4)));
  for (let i = 1; i < k; i++) { const u = Math.floor((ax + ((bx - ax) * i) / k - g.x0) / g.cell), v = Math.floor((az + ((bz - az) * i) / k - g.z0) / g.cell); if (u < 0 || v < 0 || u >= g.n || v >= g.n) return false; const c = g.cost[v * g.n + u]!; if (c === 0 || c > cap) return false; }
  return true;
};
export function findRoute(g: NavGrid, ax: number, az: number, bx: number, bz: number): Route | null {
  const N = g.n, S = freeNear(g, ax, az), E = freeNear(g, bx, bz); if (S < 0 || E < 0) return null;
  const gs = new Float32Array(N * N).fill(1e9), par = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N), ei = E % N, ej = (E / N) | 0;
  const H: number[] = [], K: number[] = []; // 二叉堆：节点与键
  const push = (v: number, k: number) => { let i = H.length; H.push(v); K.push(k); while (i > 0) { const p = (i - 1) >> 1; if (K[p]! <= k) break; H[i] = H[p]!; K[i] = K[p]!; i = p; } H[i] = v; K[i] = k; };
  const pop = () => { const r = H[0]!, v = H.pop()!, k = K.pop()!; const n = H.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1]! < K[c]!) c++; if (K[c]! >= k) break; H[i] = H[c]!; K[i] = K[c]!; i = c; } H[i] = v; K[i] = k; } return r; };
  const h = (v: number) => { const a = Math.abs((v % N) - ei), b = Math.abs(((v / N) | 0) - ej); return Math.max(a, b) + 0.4142 * Math.min(a, b); };
  gs[S] = 0; push(S, h(S));
  while (H.length) {
    const v = pop(); if (v === E) break; if (done[v]) continue; done[v] = 1; const i = v % N, j = (v / N) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue; const w = b * N + a, c = g.cost[w]!;
      if (c === 0 || done[w] || (di && dj && (g.cost[j * N + a] === 0 || g.cost[b * N + i] === 0))) continue;
      const t = gs[v]! + (di && dj ? 1.4142 : 1) * (c + g.cost[v]!) * 0.5; if (t < gs[w]!) { gs[w] = t; par[w] = v; push(w, t + h(w)); }
    }
  }
  if (E !== S && par[E] < 0) return null;
  const cells: { x: number; z: number; c: number }[] = []; for (let v = E; v >= 0; v = par[v]!) cells.push({ x: g.x0 + ((v % N) + 0.5) * g.cell, z: g.z0 + (((v / N) | 0) + 0.5) * g.cell, c: g.cost[v]! }); cells.reverse();
  const bc = g.cost[clamp(Math.floor((bz - g.z0) / g.cell), 0, N - 1) * N + clamp(Math.floor((bx - g.x0) / g.cell), 0, N - 1)]!, moved = bc === 0;
  // 拉直：从每个点往后找最远还能直达、且不会更贴岸的点
  const pts: { x: number; z: number }[] = [{ x: ax, z: az }]; let i = 0; if (Math.hypot(cells[0]!.x - ax, cells[0]!.z - az) > g.cell) pts.push({ x: cells[0]!.x, z: cells[0]!.z }); // 起点在浅滩里，先退到能走的水面
  while (i < cells.length - 1) { let j = cells.length - 1; for (; j > i + 1; j--) { let cap = 1.35; for (let k = i; k <= j; k++) cap = Math.max(cap, cells[k]!.c * 1.1); if (clearLine(g, cells[i]!.x, cells[i]!.z, cells[j]!.x, cells[j]!.z, cap)) break; } i = j; pts.push({ x: cells[i]!.x, z: cells[i]!.z }); }
  if (!moved) { if (pts.length > 1) pts[pts.length - 1] = { x: bx, z: bz }; else pts.push({ x: bx, z: bz }); }
  let len = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k]!.x - pts[k - 1]!.x, pts[k]!.z - pts[k - 1]!.z);
  return { pts, len, moved };
}

export interface Autopilot {
  readonly route: Route | null; readonly active: boolean; /** 剩余航程米 */ readonly left: number;
  /** 定目标。返回 null 为到不了；玩家一动舵就该 cancel() */
  goto(s: SailState, x: number, z: number, arrive?: number): Route | null; cancel(): void;
  /** 每帧取代玩家输入；到达后返回 done */
  drive(s: SailState, dt: number, vmax: number): SailInput & { done: boolean; eta: number };
}
/** 一片海配一条船的自动航行。radius 是海域半径，hull 是船身半径：两个都叫半径，别传反 */
export function seaPilot(f: HeightField, o: { radius: number; draft: number; hull: number; near(x: number, z: number, r: number): Rock[] }): Autopilot { return createAutopilot(buildNav(f, { radius: o.radius, draft: o.draft + 0.4, clear: 5, rocks: o.near(0, 0, o.radius * 1.1) }), o.near, o.hull); }
/** near 传 LandApi.colliders 即可绕开高度场里没有的礁石 */
export function createAutopilot(g: NavGrid, near?: (x: number, z: number, r: number) => Rock[], hull = 2): Autopilot {
  let route: Route | null = null, at = 1, left = 0, arrive = 14, stuck = 0, back = 0, side = 1, goal = { x: 0, z: 0 }, tries = 0, best = 1e9, idle = 0, from = 0;
  const api: Autopilot = {
    get route() { return route; }, get active() { return !!route; }, get left() { return left; },
    goto(s, x, z, r = 14) { goal = { x, z }; route = findRoute(g, s.x, s.z, x, z); at = 1; arrive = r; stuck = back = tries = idle = 0; best = 1e9; from = left = route?.len ?? 0; return route; },
    cancel() { route = null; left = 0; },
    drive(s, dt, vmax) {
      if (!route) return { throttle: 0, steer: 0, done: true, eta: 0 };
      const P = route.pts, v = Math.abs(s.speed), look = clamp(10 + v * 2.2, 14, 46), end = P[P.length - 1]!;
      while (at < P.length - 1) { const a = P[at - 1]!, b = P[at]!, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = ((s.x - a.x) * (b.x - a.x) + (s.z - a.z) * (b.z - a.z)) / l; if (l - t < look * 0.55 || Math.hypot(b.x - s.x, b.z - s.z) < look * 0.6) at++; else break; }
      const a = P[at - 1]!, b = P[at]!, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = clamp((((s.x - a.x) * (b.x - a.x) + (s.z - a.z) * (b.z - a.z)) / l + look) / l), tx = a.x + (b.x - a.x) * t, tz = a.z + (b.z - a.z) * t;
      left = Math.hypot(b.x - s.x, b.z - s.z); for (let k = at + 1; k < P.length; k++) left += Math.hypot(P[k]!.x - P[k - 1]!.x, P[k]!.z - P[k - 1]!.z);
      const dEnd = Math.hypot(end.x - s.x, end.z - s.z);
      if (left < best - 3) { best = left; idle = 0; } else idle += dt;
      if (at === P.length - 1 && (dEnd < arrive || (dEnd < arrive * 2.2 && idle > 6 && best < from - 3))) { route = null; left = 0; return { throttle: 0, steer: 0, done: true, eta: 0 }; }
      let want = bearing(s.x, s.z, tx, tz); // 避礁：前方扇形里有石头就往空的一边偏
      if (near) for (const k of near(s.x, s.z, 14 + v * 3.2)) {
        const dx = k.x - s.x, dz = k.z - s.z, fw = -Math.sin(s.yaw) * dx - Math.cos(s.yaw) * dz, rt = Math.cos(s.yaw) * dx - Math.sin(s.yaw) * dz, m = k.r + hull + 4;
        if (fw > -k.r && fw < 14 + v * 3.2 + k.r && Math.abs(rt) < m) want += (rt >= 0 ? 1 : -1) * clamp((m - Math.abs(rt)) / m) * 1.1 * clamp(1.3 - fw / (14 + v * 3.2)); // 石头在右 → yaw 增大（左转）
      }
      const err = wrapPi(want - s.yaw), turn = Math.abs(err);
      if (back > 0) { back -= dt; if (back <= 0 && tries < 4) { const q = findRoute(g, s.x, s.z, goal.x, goal.z); if (q) { route = q; at = 1; best = 1e9; } } return { throttle: -0.35, steer: side * 0.8, done: false, eta: left / Math.max(1, vmax * 0.7) }; }
      stuck = s.throttle > 0.25 && v < 0.6 ? stuck + dt : Math.max(0, stuck - dt * 2);
      if (stuck > 2.2 || idle > 25) { stuck = idle = 0; back = 3; side = err > 0 ? 1 : -1; tries++; } // 顶住了：倒几桨再重新找路
      const brake = clamp(dEnd / (6 + vmax * 2.4), 0.22, 1), thr = at === P.length - 1 ? Math.min(1, brake) : 1;
      if (turn > 1) { // 掉头：前面有余地就慢慢兜过去，没有就倒着打舵（倒船时舵效相反）
        const q = 9 + hull * 3, u = Math.floor((s.x - Math.sin(s.yaw) * q - g.x0) / g.cell), w = Math.floor((s.z - Math.cos(s.yaw) * q - g.z0) / g.cell), wall = !(g.cost[w * g.n + u]! > 0);
        const sw = clamp(-err * 1.9, -1, 1); return { throttle: wall ? -0.35 : turn > 1.7 ? 0.16 : 0.3, steer: s.speed < -0.3 ? -sw : sw, done: false, eta: left / Math.max(1, vmax * 0.8) };
      }
      return { throttle: turn > 0.6 ? Math.min(thr, 0.6) : thr, steer: clamp(-err * 1.9 + (s.rate ?? 0) * 0.9, -1, 1), done: false, eta: left / Math.max(1, vmax * 0.88) };
    },
  };
  return api;
}
