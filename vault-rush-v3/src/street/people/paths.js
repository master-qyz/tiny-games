// 街上怎么走：漫步的沿 data/town.js 的路网，各靠右边；去岗位、去店门口用格子寻路再拉直。纯算术，不碰 three，测试直接引
import { NODES } from '../../data/town.js';
import { clamp, wrapAngle } from '../../core/util.js';

const hyp = Math.hypot, CELL = .2, X0 = -8.4, Z0 = -7.6, NX = 148, NZ = 112, BODY = .15, LANE = .26;
/** 点到线段 */
export const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return hyp(a[0] + dx * t - x, a[1] + dz * t - z); };

/** 一条走好的线：点之间按弧长取位置和朝向，转弯提前一点点看路，不会原地拧 */
export class Track {
  constructor(pts, closed = false) { this.pts = pts; this.closed = closed; this.cum = [0]; for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this.len = this.cum.at(-1); }
  /** 走到 s 米处在哪，写进 out {x, z} */
  at(s, out) {
    const { cum, pts, len } = this; s = this.closed && len ? ((s % len) + len) % len : clamp(s, 0, len); let a = 0, b = cum.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] <= s) a = m; else b = m; }
    const d = cum[b] - cum[a], k = d ? (s - cum[a]) / d : 0; out.x = pts[a][0] + (pts[b][0] - pts[a][0]) * k; out.z = pts[a][1] + (pts[b][1] - pts[a][1]) * k; out.i = k > .5 ? b : a; return out;
  }
  /** 走到 s 米处脸朝哪：看前后各 0.22 米 */
  yaw(s) { const p = this.at(s - .22, TMP), x = p.x, z = p.z, q = this.at(s + .22, TMP); return Math.atan2(q.x - x, q.z - z); }
}
const TMP = { x: 0, z: 0, i: 0 };

export class Paths {
  /** ground：data/cast.js 的 onGround(save)，街上真的摆着的那些圆 */
  constructor(ground = []) { this.queue = []; this.cost = []; this.grid = new Uint8Array(NX * NZ); this.g = new Float32Array(NX * NZ); this.from = new Int32Array(NX * NZ); this.set(ground); }
  set(ground) {
    this.discs = ground.filter(({ c }) => c[3] > 0).map(({ c }) => c); const G = this.grid; G.fill(0); this.cache = new Map();
    for (const [x, z, , w] of this.discs) { const r = w + BODY, i0 = Math.floor((x - r - X0) / CELL), i1 = Math.ceil((x + r - X0) / CELL), j0 = Math.floor((z - r - Z0) / CELL), j1 = Math.ceil((z + r - Z0) / CELL); for (let j = Math.max(0, j0); j <= Math.min(NZ - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(NX - 1, i1); i++) if (hyp(X0 + i * CELL - x, Z0 + j * CELL - z) < r) G[j * NX + i] = 1; }
  }
  /** a 到 b 直着走得通吗。skip：起点终点自己站在里面的那几个圆不算 */
  sees(a, b, skip) { for (const d of this.discs) if (!skip.includes(d) && segD(d[0], d[1], a, b) < d[3] + BODY - .02) return false; return true; }
  /** 从 [x, z] 走到 [x, z] → 拉直的折线（带两头），走不到返回 null */
  route(a, b) {
    const key = `${a[0].toFixed(1)},${a[1].toFixed(1)},${b[0].toFixed(1)},${b[1].toFixed(1)}`, old = this.cache.get(key); if (old) return [a, ...old.slice(1, -1), b];
    const skip = this.discs.filter((d) => hyp(d[0] - a[0], d[1] - a[1]) < d[3] + BODY || hyp(d[0] - b[0], d[1] - b[1]) < d[3] + BODY); if (this.sees(a, b, skip)) return [a, b];
    const G = this.grid, g = this.g, from = this.from, cell = ([x, z]) => { const i = clamp(Math.round((x - X0) / CELL), 0, NX - 1), j = clamp(Math.round((z - Z0) / CELL), 0, NZ - 1); let best = -1, bd = 1e9; for (let r = 0; r < 9 && best < 0; r++) for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) { if (Math.max(Math.abs(p), Math.abs(q)) !== r) continue; const u = i + p, w = j + q; if (u < 0 || w < 0 || u >= NX || w >= NZ || G[w * NX + u]) continue; const d = p * p + q * q; if (d < bd) { bd = d; best = w * NX + u; } } return best; };
    const s = cell(a), t = cell(b); if (s < 0 || t < 0) return null; g.fill(1e9); from.fill(-1); let size = 0; const heap = this.queue, cost = this.cost, tx = t % NX, tz = (t / NX) | 0, h = (n) => { const dx = Math.abs(n % NX - tx), dz = Math.abs(((n / NX) | 0) - tz); return Math.max(dx, dz) + .414 * Math.min(dx, dz); };
    // 寻路时只移动格子号和代价，沿用上一次的堆，别为每个邻格建一对数组。
    const push = (n, f) => { let i = size++; while (i) { const p = (i - 1) >> 1; if (cost[p] <= f) break; heap[i] = heap[p]; cost[i] = cost[p]; i = p; } heap[i] = n; cost[i] = f; };
    const pop = () => { const top = heap[0], n = heap[--size], f = cost[size]; let i = 0; while (2 * i + 1 < size) { let m = 2 * i + 1; if (m + 1 < size && cost[m + 1] < cost[m]) m++; if (cost[m] >= f) break; heap[i] = heap[m]; cost[i] = cost[m]; i = m; } heap[i] = n; cost[i] = f; return top; };
    g[s] = 0; push(s, h(s)); while (size) { const n = pop(); if (n === t) break; const i = n % NX, j = (n / NX) | 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { if (!p && !q) continue; const u = i + p, w = j + q; if (u < 0 || w < 0 || u >= NX || w >= NZ) continue; const m = w * NX + u; if (G[m] || (p && q && (G[j * NX + u] || G[w * NX + i]))) continue; const c = g[n] + (p && q ? 1.414 : 1); if (c < g[m] - 1e-3) { g[m] = c; from[m] = n; push(m, c + h(m)); } } }
    if (s !== t && from[t] < 0) return null; const raw = [b]; for (let n = t; n >= 0; n = from[n]) raw.push([X0 + (n % NX) * CELL, Z0 + ((n / NX) | 0) * CELL]); raw.push(a); raw.reverse();
    const out = [raw[0]]; for (let i = 0; i < raw.length - 1;) { let j = raw.length - 1; while (j > i + 1 && !this.sees(raw[i], raw[j], skip)) j--; out.push(raw[j]); i = j; } this.cache.set(key, out); return out;
  }
  /** 沿节点走的一条道，靠右错开一点；men 是一路上站着的人 [[x, z], …]，两边挤的地方自己收窄 */
  lane(ids, men = []) {
    const P = ids.map((id) => (typeof id === 'string' ? NODES[id] : id)), S = []; for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], l = hyp(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; let o = LANE; for (; o > 0; o -= .04) { const A = [a[0] + nx * o, a[1] + nz * o], B = [b[0] + nx * o, b[1] + nz * o]; if (this.discs.every((d) => segD(d[0], d[1], A, B) > d[3] + .17) && men.every((m) => segD(m[0], m[1], A, B) > .4)) break; } o = Math.max(0, o); S.push([[a[0] + nx * o, a[1] + nz * o], [b[0] + nx * o, b[1] + nz * o]]);
    }
    return P.map((_, i) => (i === 0 ? S[0][0] : i === P.length - 1 ? S.at(-1)[1] : [(S[i - 1][1][0] + S[i][0][0]) / 2, (S[i - 1][1][1] + S[i][0][1]) / 2]));
  }
  /** 一直走的圈：头尾同一个节点就绕圈，不是就走到头再回来 → { track, stops:[节点在第几米] } */
  loop(ids, men, back = false) { const l = back ? [...ids].reverse() : ids, ring = l[0] === l.at(-1), pts = this.lane(l, men); if (ring) pts[0] = pts[pts.length - 1] = [(pts[0][0] + pts.at(-1)[0]) / 2, (pts[0][1] + pts.at(-1)[1]) / 2]; else pts.push(...this.lane([...l].reverse(), men), pts[0]); const track = new Track(pts, true); return { track, stops: track.cum.slice(0, -1) }; }
}
/** 离这个点最近的节点 */
export const nearest = (x, z) => { let id = null, d = 1e9; for (const k in NODES) { const q = hyp(NODES[k][0] - x, NODES[k][1] - z); if (q < d) { d = q; id = k; } } return id; };
/** 往 to 转，一次最多转 max 弧度 */
export const turnTo = (a, to, max) => a + clamp(wrapAngle(to - a), -max, max);
