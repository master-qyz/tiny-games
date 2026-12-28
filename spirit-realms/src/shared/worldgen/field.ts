/** 地形画布：1m 高度网格 + 群系网格 + 平整/道路/构件工具。所有风格共用。
 * 逐行遍历全图的重活写成生成器（yield* 调用），整份地形因此可以摊到多帧完成；yield 处不改变随机数次序与结果 */
import type { RealmDef, WorldDef } from '../types';
import type { Biome, Poi, PoiKind, Solid, Terrain } from '../terrain';
import { Rng, clamp, hyp, lerp, smooth } from '../math';
import { vnoise } from './noise';

export const BIOMES: Biome[] = ['grass', 'forest', 'sand', 'rock', 'snow', 'path', 'water', 'void', 'lava', 'swamp', 'metal', 'crystal'];
const BI = Object.fromEntries(BIOMES.map((b, i) => [b, i])) as Record<Biome, number>;
export const VOID_Y = -60;
const NODE = 4;                                   // 寻路网格步长
/** 可暂停的步骤 */
export type Steps = Generator<void, void>;
export interface Pad { x: number; z: number; r: number; blend: number; y: number; /** 首次压平时的高度 */ y0?: number }
/** 桥：寻路可直达、不改动地形的连接 */
export interface Link { ax: number; az: number; bx: number; bz: number; y: number; /** b 端高度（缺省同 a 端） */ by?: number }
export interface RoadOpts { ford?: number; lava?: number; width?: number; blend?: number; grade?: number; /** 小径：不描绘路面 */ trail?: boolean; /** 外圈修路：某处的造价倍率，Infinity=不许过 */ toll?(x: number, z: number): number; /** 压路的力度 0..1（旧图为 0，原样不动） */ ease?(k: number): number }

export class Gen {
  readonly n: number; readonly half: number; h: Float32Array; b: Uint8Array;
  /** 到最近主路/小径中线的距离 */ rd: Float32Array; td: Float32Array; paths: { x: number; z: number; y: number }[][] = [];
  private fx = new Map<number, [number, number, number]>();
  solids: Solid[] = []; pois: Poi[] = []; pads: Pad[] = []; links: Link[] = [];
  /** 旧图已经定稿，正在续写外圈：各风格的环山就此隐去 */ open = false;
  /** 主路/小径在各格的路面高度（外圈续写时照原样重压） */ rdY?: Float32Array; tdY?: Float32Array;
  isles?: Terrain['isles']; rooms?: Terrain['rooms']; lavaY?: number;
  rng: Rng;
  constructor(public def: WorldDef | RealmDef, public seed: number, public tier: number) {
    this.n = def.size + 1; this.half = def.size / 2; const c = this.n * this.n;
    this.h = new Float32Array(c); this.b = new Uint8Array(c); this.rd = new Float32Array(c).fill(99); this.td = new Float32Array(c).fill(99); this.rng = new Rng(seed ^ 0x5eed);
  }
  // ───── 网格读写 ─────
  /** 以 step 米采样 f 并双线性放大填充（大尺度噪声用 2m 足够） */
  *fill(f: (x: number, z: number) => number, step = 2): Steps {
    const n = this.n, m = Math.floor((n - 1) / step) + 2, c = new Float32Array(m * m), H = this.half;
    for (let j = 0; j < m; j++) { for (let i = 0; i < m; i++) c[j * m + i] = f(i * step - H, j * step - H); if (j % 4 === 3) yield; }
    for (let j = 0; j < n; j++) { const v = j / step, b = v | 0, fv = v - b; for (let i = 0; i < n; i++) { const u = i / step, a = u | 0, fu = u - a, k = b * m + a; this.h[j * n + i] = lerp(lerp(c[k], c[k + 1], fu), lerp(c[k + m], c[k + m + 1], fu), fv); } if (j % 64 === 63) yield; }
  }
  /** 遍历圆形范围内的格点 */
  around(x: number, z: number, r: number, fn: (k: number, d: number, px: number, pz: number) => void) {
    const H = this.half, n = this.n, i0 = Math.max(0, Math.ceil(x + H - r)), i1 = Math.min(n - 1, Math.floor(x + H + r)), j0 = Math.max(0, Math.ceil(z + H - r)), j1 = Math.min(n - 1, Math.floor(z + H + r));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = i - H, pz = j - H, d = hyp(px - x, pz - z); if (d <= r) fn(j * n + i, d, px, pz); }
  }
  *each(fn: (k: number, x: number, z: number) => void): Steps { const n = this.n, H = this.half; for (let j = 0, k = 0; j < n; j++) { for (let i = 0; i < n; i++, k++) fn(k, i - H, j - H); if (j % 8 === 7) yield; } }
  idx(x: number, z: number) { const n = this.n; return clamp(Math.round(z + this.half), 0, n - 1) * n + clamp(Math.round(x + this.half), 0, n - 1); }
  height = (x: number, z: number): number => sample(this.h, this.n, this.half, x, z);
  slope = (x: number, z: number): number => { const n = this.n, h = this.h, i = clamp(Math.round(x + this.half), 1, n - 2), j = clamp(Math.round(z + this.half), 1, n - 2), k = j * n + i; return Math.min(1, hyp(h[k + 1] - h[k - 1], h[k + n] - h[k - n]) / 2); };
  mean(x: number, z: number, r: number) { let s = 0, c = 0; this.around(x, z, r, k => { if (this.h[k] > VOID_Y + 1) { s += this.h[k]; c++; } }); return c ? s / c : this.height(x, z); }
  /** 半径内高差（虚空视为无穷大） */
  rough(x: number, z: number, r: number) { let a = 1e9, b = -1e9; this.around(x, z, r, k => { const v = this.h[k]; if (v < a) a = v; if (v > b) b = v; }); return b - a; }
  // ───── 平地 ─────
  pad(x: number, z: number, r: number, blend: number, y?: number) { const p = { x, z, r, blend, y: y ?? this.mean(x, z, r) }; this.pads.push(p); return p; }
  /** 应用全部平地（重叠处按权重融合，不会出现断层） */
  applyPads(pads = this.pads, can?: (k: number) => boolean) {
    const w = this.acc ??= new Float32Array(this.n * this.n * 3), c = this.n * this.n, hit: number[] = [];   // 三段：权重、加权高度、最大权重；只碰平地所在的格子
    for (const p of pads) this.around(p.x, p.z, p.r + p.blend, (k, d) => { const q = 1 - smooth(p.r, p.r + p.blend, d); if (q <= 0) return; const e = q * q * q + 1e-6 * q; if (!w[k + 2 * c]) hit.push(k); w[k] += e; w[k + c] += e * p.y; if (q > w[k + 2 * c]) w[k + 2 * c] = q; });
    for (const k of hit) { if (this.h[k] > VOID_Y + 1 && (!can || can(k))) this.h[k] = lerp(this.h[k], w[k + c] / w[k], w[k + 2 * c]); w[k] = w[k + c] = w[k + 2 * c] = 0; }
  }
  private acc?: Float32Array;
  // ───── 道路：从 root 出发一次 Dijkstra，得到通往所有目标的路径树并压实为缓坡 ─────
  *roads(root: { x: number; z: number }, targets: { x: number; z: number }[], o: RoadOpts = {}): Steps {
    const H = this.half, m = Math.floor(this.def.size / NODE) + 1, N = m * m, y = new Float32Array(N), cost = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
    const nx = (k: number) => (k % m) * NODE - H, nz = (k: number) => ((k / m) | 0) * NODE - H, at = (x: number, z: number) => clamp(Math.round((z + H) / NODE), 0, m - 1) * m + clamp(Math.round((x + H) / NODE), 0, m - 1);
    const D = o.trail ? this.td : this.rd, Y = (o.trail ? this.tdY : this.rdY) ?? new Float32Array(D.length), wet = new Float32Array(N), ford = o.ford ?? -Infinity, lava = o.lava ?? -Infinity, maxG = o.grade ?? 0.42;
    if (o.trail) this.tdY = Y; else this.rdY = Y;
    for (let k = 0; k < N; k++) { if (k % 4096 === 4095) yield; y[k] = this.height(nx(k), nz(k)); if (y[k] < ford) { wet[k] = y[k] < ford - 2.5 ? 9 : 4; y[k] = ford; } if (this.lavaY !== undefined && y[k] < lava) { wet[k] = 14; y[k] = lava; } wet[k] = (wet[k] + 1) * (0.55 + 0.9 * vnoise(nx(k) / 26, nz(k) / 26, this.seed + 99)); if (o.toll) wet[k] *= o.toll(nx(k), nz(k)); }
    const jumps = new Map<number, { to: number; c: number; l: Link }[]>();
    for (const l of this.links) { const a = at(l.ax, l.az), b = at(l.bx, l.bz), c = hyp(l.ax - l.bx, l.az - l.bz) * 0.9; for (const [p, q] of [[a, b], [b, a]]) { const v = jumps.get(p) ?? []; v.push({ to: q, c, l }); jumps.set(p, v); } y[a] = l.y; y[b] = l.by ?? l.y; }
    const heap = new Heap(), r0 = at(root.x, root.z), via = new Map<number, Link>(), own = o.trail ? new Uint8Array(N) : null; cost[r0] = 0; heap.push(0, r0);
    if (own) for (let k = 0; k < N; k++) if (this.rd[this.idx(nx(k), nz(k))] < 2.5) own[k] = 1;   // 小径愿意借主路走
    yield; let turn = 0;
    while (heap.size) {
      if (++turn % 2048 === 0) yield; const c = heap.top, k = heap.pop(); if (c > cost[k]) continue; const i = k % m, j = (k / m) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 1 || b < 1 || a >= m - 1 || b >= m - 1) continue; const q = b * m + a; if (y[q] <= VOID_Y + 1 || wet[q] === Infinity) continue;
        const len = NODE * (di && dj ? 1.4142 : 1), g = Math.abs(y[q] - y[k]) / len; if (g > 6) continue;
        const nc = c + len * ((own && own[q] ? 0.45 : wet[q]) + 3 * g + 22 * Math.max(0, g - 0.3)); if (nc < cost[q] - 1e-4) { cost[q] = nc; prev[q] = k; if (via.size) via.delete(q); heap.push(nc, q); }
      }
      if (jumps.size) for (const e of jumps.get(k) ?? []) if (c + e.c < cost[e.to] - 1e-4) { cost[e.to] = c + e.c; prev[e.to] = k; via.set(e.to, e.l); heap.push(cost[e.to], e.to); }
    }
    // 沿前驱回溯；与已有道路汇合处位置与高度固定
    const fx = this.fx; if (!fx.has(r0)) fx.set(r0, [root.x, root.z, this.height(root.x, root.z)]);
    type P = { x: number; z: number; y: number; k: number };
    const flush = (p: P[]) => {
      if (p.length < 2) return; const L = p.length - 1;
      for (let it = 0; it < 3; it++) { let ax = p[0].x, az = p[0].z; for (let i = 1; i < L; i++) { const q = p[i], tx = q.x, tz = q.z; q.x = (ax + 2 * tx + p[i + 1].x) / 4; q.z = (az + 2 * tz + p[i + 1].z) / 4; ax = tx; az = tz; } }
      const floor = (x: number, z: number) => { const v = this.height(x, z); return v < ford ? ford : this.lavaY !== undefined && v < lava ? lava : v; };
      if (this.def.terrain.style !== 'skyisles') for (let i = 1; i < L; i++) p[i].y = floor(p[i].x, p[i].z);   // 天浮界沿用节点高度，避免平滑后落到桥外
      for (let it = 0; it < 90; it++) {
        let worst = 0, a = p[0].y; for (let i = 1; i <= L; i++) worst = Math.max(worst, Math.abs(p[i].y - p[i - 1].y) / Math.max(1, hyp(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)));
        if (it >= 3 && worst <= maxG) break;
        for (let i = 1; i < L; i++) { const t = p[i].y; p[i].y = (a + 2 * t + p[i + 1].y) / 4; a = t; }
      }
      for (let i = 1; i < L; i++) if (p[i].y < ford) p[i].y = ford;
      for (const q of p) if (!fx.has(q.k)) fx.set(q.k, [q.x, q.z, q.y]);
      this.stamp(p, (o.width ?? 3.6) / 2 + (o.blend ?? 6), D, Y); if (!o.trail) this.paths.push(p);
    };
    for (const t of [...targets].sort((a, b) => cost[at(a.x, a.z)] - cost[at(b.x, b.z)])) {
      yield; let k = at(t.x, t.z); if (!Number.isFinite(cost[k])) continue;
      let line: P[] = [{ x: t.x, z: t.z, y: this.height(t.x, t.z), k: -1 }];
      while (k >= 0) {
        const f = fx.get(k); if (f) { line.push({ x: f[0], z: f[1], y: f[2], k }); break; }
        line.push({ x: nx(k), z: nz(k), y: y[k], k }); const l = via.get(k);
        if (l) { const nearA = hyp(nx(k) - l.ax, nz(k) - l.az) < hyp(nx(k) - l.bx, nz(k) - l.bz), e = nearA ? [l.ax, l.az] : [l.bx, l.bz], s = nearA ? [l.bx, l.bz] : [l.ax, l.az], ya = l.y, yb = l.by ?? l.y; line[line.length - 1] = { x: e[0], z: e[1], y: nearA ? ya : yb, k }; flush(line); line = [{ x: s[0], z: s[1], y: nearA ? yb : ya, k: -1 }]; }
        k = prev[k];
      }
      flush(line);
    }
    yield; this.press((o.width ?? 3.6) / 2, o.blend ?? 6, D, Y, o.ease);
  }
  /** 外圈修路：把已有的路登记成路网节点，新路修到这里便接上 */
  join(x: number, z: number) { const m = Math.floor(this.def.size / NODE) + 1, i = Math.round((x + this.half) / NODE), j = Math.round((z + this.half) / NODE); this.fx.set(j * m + i, [i * NODE - this.half, j * NODE - this.half, this.height(i * NODE - this.half, j * NODE - this.half)]); }
  private stamp(p: { x: number; z: number; y: number }[], R: number, D: Float32Array, Y: Float32Array) {
    for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], n = Math.max(1, Math.ceil(hyp(b.x - a.x, b.z - a.z))); for (let s = i === 1 ? 0 : 1; s <= n; s++) { const t = s / n, y = lerp(a.y, b.y, t); this.around(lerp(a.x, b.x, t), lerp(a.z, b.z, t), R, (k, d) => { if (d < D[k]) { D[k] = d; Y[k] = y; } }); } }
  }
  press(w: number, blend: number, D: Float32Array, Y: Float32Array, ease?: (k: number) => number) { const h = this.h, e = w + blend; for (let k = 0, n = h.length; k < n; k++) if (D[k] < e && h[k] > VOID_Y + 1) h[k] = lerp(h[k], Y[k], (1 - smooth(w, e, D[k])) * (ease ? ease(k) : 1)); }
  // ───── POI 与构件 ─────
  poi(kind: PoiKind, x: number, z: number, r: number, id?: string, data?: Record<string, unknown>) { const p: Poi = { kind, x, y: 0, z, r, id, data }; this.pois.push(p); return p; }
  /** 圆形范围是否可放构件：不压道路、不压 poi */
  free(x: number, z: number, r: number, padPoi = 1): boolean {
    if (Math.max(Math.abs(x), Math.abs(z)) > this.half - 6) return false; const k = this.idx(x, z); if (this.rd[k] < r + 2.6 || this.td[k] < r + 1.6) return false;
    for (const p of this.pois) if (hyp(p.x - x, p.z - z) < p.r + r + padPoi) return false; return true;
  }
  solid(model: string, x: number, z: number, hx: number, hz: number, y0: number, y1: number, o: Partial<Solid> = {}) { const s: Solid = { x, z, y0, y1, hx, hz, model, seed: this.rng.int(0, 9999), ...o }; this.solids.push(s); return s; }
  /** 立在地面上的构件（底部埋入 0.6m） */
  stand(model: string, x: number, z: number, hx: number, hz: number, h: number, o: Partial<Solid> = {}) { const y = this.height(x, z); return y <= VOID_Y + 1 ? undefined : this.solid(model, x, z, hx, hz, y - 0.6, y + h, o); }
  /** 随机找点：在 [r0,r1] 环带内满足 ok 且与 avoid 保持距离；取评分最低者 */
  find(cx: number, cz: number, r0: number, r1: number, ok: (x: number, z: number) => boolean, avoid: { x: number; z: number; r: number }[], score?: (x: number, z: number) => number, tries = 60): [number, number] | null {
    let best: [number, number] | null = null, bs = Infinity, lim = this.half - 14;
    for (let i = 0, hit = 0; i < tries * 6 && hit < tries; i++) {
      const a = this.rng.next() * Math.PI * 2, r = Math.sqrt(lerp(r0 * r0, r1 * r1, this.rng.next())), x = Math.round(cx + Math.sin(a) * r), z = Math.round(cz + Math.cos(a) * r);
      if (Math.abs(x) > lim || Math.abs(z) > lim || !ok(x, z) || avoid.some(p => hyp(p.x - x, p.z - z) < p.r)) continue; hit++;
      const s = score ? score(x, z) : i; if (s < bs) { bs = s; best = [x, z]; }
    }
    return best;
  }
  *setBiomes(f: (x: number, z: number, h: number, slope: number, k: number) => Biome): Steps {
    const n = this.n, h = this.h, w = this.def.terrain.water;
    yield* this.each((k, x, z) => {
      const i = k % n, j = (k / n) | 0, y = h[k];
      if (y <= VOID_Y + 1) { this.b[k] = BI.void; return; }
      if (w !== null && y < w - 0.05) { this.b[k] = BI.water; return; }
      const a = i > 0 ? h[k - 1] : y, b = i < n - 1 ? h[k + 1] : y, c = j > 0 ? h[k - n] : y, d = j < n - 1 ? h[k + n] : y, s = Math.min(1, hyp(b - a, d - c) / 2);
      this.b[k] = BI[this.rd[k] < 1.9 && f(x, z, y, s, k) !== 'lava' ? 'path' : f(x, z, y, s, k)];
    });
  }
  /** 定稿 */
  finish(): Terrain {
    const { n, half, h, b, def } = this, v = def.terrain.void ?? null; this.rd = this.td = new Float32Array(0); this.rdY = this.tdY = this.acc = undefined;   // 仅布局期使用；不随地形常驻内存
    for (const p of this.pois) p.y = v === null ? sample(h, n, half, p.x, p.z) : sampleVoid(h, n, half, p.x, p.z, v);
    const height = v === null ? (x: number, z: number) => sample(h, n, half, x, z) : (x: number, z: number) => sampleVoid(h, n, half, x, z, v);
    return { size: def.size, half, water: def.terrain.water, void: v, height, slope: this.slope, biome: (x, z) => BIOMES[b[clamp(Math.round(z + half), 0, n - 1) * n + clamp(Math.round(x + half), 0, n - 1)]], solids: this.solids, pois: this.pois, isles: this.isles, rooms: this.rooms, lavaY: this.lavaY };
  }
}
/** 双线性插值 */
export function sample(h: Float32Array, n: number, half: number, x: number, z: number): number {
  let u = x + half, v = z + half; const m = n - 1.0001; u = u > 0 ? (u < m ? u : m) : 0; v = v > 0 ? (v < m ? v : m) : 0;
  const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * n + i, a = h[k], b = h[k + 1], c = h[k + n], d = h[k + n + 1];
  const p = a + (b - a) * fu; return p + (c + (d - c) * fu - p) * fv;
}
/** 含虚空的插值：岛缘利落断开（陆地角权重过半才算陆地），不会出现可站立的"半空陡坡" */
function sampleVoid(h: Float32Array, n: number, half: number, x: number, z: number, vy: number): number {
  const u = x + half, v = z + half; if (!(u >= 0 && v >= 0 && u < n - 1 && v < n - 1)) return VOID_Y;
  const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * n + i; let s = 0, w = 0;
  const a = h[k], b = h[k + 1], c = h[k + n], d = h[k + n + 1];
  if (a > vy && b > vy && c > vy && d > vy) { const p = a + (b - a) * fu; return p + (c + (d - c) * fu - p) * fv; }   // 岛内（绝大多数）：与 sample 同式
  const wa = (1 - fu) * (1 - fv), wb = fu * (1 - fv), wc = (1 - fu) * fv, wd = fu * fv;
  if (a > vy) { s += a * wa; w += wa; } if (b > vy) { s += b * wb; w += wb; } if (c > vy) { s += c * wc; w += wc; } if (d > vy) { s += d * wd; w += wd; }
  return w >= 0.5 ? s / w : VOID_Y;
}
class Heap {
  private c: number[] = []; private v: number[] = [];
  get size() { return this.c.length; } get top() { return this.c[0]; }
  push(c: number, v: number) { const C = this.c, V = this.v; let i = C.length; C.push(c); V.push(v); while (i) { const p = (i - 1) >> 1; if (C[p] <= c) break; C[i] = C[p]; V[i] = V[p]; i = p; } C[i] = c; V[i] = v; }
  pop(): number {
    const C = this.c, V = this.v, rv = V[0], c = C.pop()!, v = V.pop()!, n = C.length;
    if (n) { let i = 0; for (;;) { let l = i * 2 + 1; if (l >= n) break; if (l + 1 < n && C[l + 1] < C[l]) l++; if (C[l] >= c) break; C[i] = C[l]; V[i] = V[l]; i = l; } C[i] = c; V[i] = v; }
    return rv;
  }
}
