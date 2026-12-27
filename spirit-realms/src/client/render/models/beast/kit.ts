/**
 * 灵兽雕塑工具箱：SDF 软融合雕体(surface nets) + 放样件 + 贴花，全部写入同一份蒙皮几何。
 * 坐标：灵兽面朝 +z，左侧 +x；构建期用任意单位，finish() 时按 body.size 归一。
 */
import * as THREE from 'three';
export type V3 = [number, number, number];
export type Col = THREE.Color;
export const C = (h: string | Col) => new THREE.Color(h);
export const mix = (a: Col, b: Col, t: number) => a.clone().lerp(b, t);
export const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const sstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const flipX = (a: V3): V3 => [-a[0], a[1], a[2]];
/** yaw 0=正前(+z) 增大朝 +x；pitch 向上为正 */
export const dirOf = (yaw: number, pitch: number): V3 => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
export const rotv = (v: V3, r: V3): V3 => { const e = _v.set(v[0], v[1], v[2]).applyEuler(_e.set(r[0], r[1], r[2])); return [e.x, e.y, e.z]; };
const _v = new THREE.Vector3(), _e = new THREE.Euler();
export const rng = (seed: number) => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
export const D2R = Math.PI / 180;

/** 贴图集分区（uv） */
export const REG = { body: [0, 0, .5, .5], head: [.5, 0, .5, .5], wing: [0, .5, .5, .5], eye: [.5, .5, .25, .25], face: [.75, .5, .25, .25], tail: [.5, .75, .25, .25], limb: [.75, .75, .25, .25] } as const;
export type Reg = keyof typeof REG;
export const INSET = 0.03;
const uvAt = (r: Reg | undefined, u: number, v: number): [number, number] => { if (!r) return [.999, .999]; const q = REG[r]; return [q[0] + q[2] * (INSET + clamp(u) * (1 - 2 * INSET)), q[1] + q[3] * (INSET + clamp(v) * (1 - 2 * INSET))]; };

export interface Skin { i: number[]; w: number[] }
export interface Pt { p: V3; n: V3 }
export interface PO { b: string | [string, string]; c: Col | [Col, Col]; k?: number; reg?: Reg; m?: boolean; sub?: boolean; rot?: V3 }
interface Prim { t: 0 | 1 | 2; a: V3; b: V3; r: V3; r2: number; R?: number[]; k: number; b0: number; b1: number; c0: Col; c1: Col; reg?: Reg; sub: boolean; lo: V3; hi: V3 }
const FAR = 1e3;

export class Sculpt {
  prims: Prim[] = [];
  /** 着色回调：可按位置/法线改色 */
  paint?: (c: Col, p: V3, n: V3) => void;
  uv: Partial<Record<Reg, (p: V3) => [number, number]>> = {};
  em?: (p: V3, n: V3) => number; mk = 0; fl?: (p: V3) => number;
  g: 0 | 1 = 0; al = 1; flat = false; lod = true;
  constructor(private B: Builder, public cell: number, public tc = 0.04, public tb = 0.06) {}
  private push(q: Omit<Prim, 'k' | 'b0' | 'b1' | 'c0' | 'c1' | 'reg' | 'sub' | 'lo' | 'hi'>, o: PO) {
    const bs = Array.isArray(o.b) ? o.b : [o.b, o.b], cs = Array.isArray(o.c) ? o.c : [o.c, o.c], rm = Math.max(q.r[0], q.r[1], q.r[2], q.r2);
    const mk = (a: V3, b: V3, R: number[] | undefined, bn: string[]) => this.prims.push({ ...q, a, b, R, k: o.k ?? 0.08, b0: this.B.bi(bn[0]), b1: this.B.bi(bn[1]), c0: cs[0], c1: cs[1], reg: o.reg, sub: !!o.sub, lo: [0, 1, 2].map(i => Math.min(a[i], b[i]) - rm) as V3, hi: [0, 1, 2].map(i => Math.max(a[i], b[i]) + rm) as V3 });
    const inv = (r?: V3) => { if (!r) return undefined; const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)).transpose().elements; return [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]]; };
    mk(q.a, q.b, inv(o.rot), bs); if (o.m) mk(flipX(q.a), flipX(q.b), inv(o.rot && [o.rot[0], -o.rot[1], -o.rot[2]]), bs.map(sideR)); return this;
  }
  ell(c: V3, r: V3 | number, o: PO) { return this.push({ t: 0, a: c, b: c, r: typeof r === 'number' ? [r, r, r] : r, r2: 0 }, o); }
  cone(a: V3, b: V3, ra: number, rb: number, o: PO) { return this.push({ t: 1, a, b, r: [ra, ra, ra], r2: rb }, o); }
  /** 圆角盒：h 半边长, rd 圆角 */
  box(c: V3, h: V3, rd: number, o: PO) { const q = this.push({ t: 2, a: c, b: c, r: h, r2: rd }, o), n = o.m ? 2 : 1; for (const p of this.prims.slice(-n)) { const e = Math.hypot(...h); p.lo = [c[0], c[1], c[2]].map((v, i) => (p.a[i] ?? v) - e) as V3; p.hi = p.a.map(v => v + e) as V3; } return q; }
  /** 链：多点锥串 */
  chain(ps: V3[], rs: number[], bs: string | string[], c: Col | Col[], o: Omit<PO, 'b' | 'c'> = {}) { for (let i = 0; i < ps.length - 1; i++) this.cone(ps[i], ps[i + 1], rs[i], rs[i + 1], { ...o, b: Array.isArray(bs) ? [bs[Math.min(i, bs.length - 1)], bs[Math.min(i + 1, bs.length - 1)]] : bs, c: Array.isArray(c) ? [c[Math.min(i, c.length - 1)], c[Math.min(i + 1, c.length - 1)]] : c }); return this; }
  static T = 0;
  private pd(q: Prim, x: number, y: number, z: number): number {
    let X = x - q.a[0], Y = y - q.a[1], Z = z - q.a[2]; Sculpt.T = 0;
    if (q.t === 1) { const bx = q.b[0] - q.a[0], by = q.b[1] - q.a[1], bz = q.b[2] - q.a[2], l = bx * bx + by * by + bz * bz, t = l ? clamp((X * bx + Y * by + Z * bz) / l) : 0; Sculpt.T = t; X -= bx * t; Y -= by * t; Z -= bz * t; return Math.sqrt(X * X + Y * Y + Z * Z) - (q.r[0] + (q.r2 - q.r[0]) * t); }
    if (q.R) { const R = q.R, a = R[0] * X + R[3] * Y + R[6] * Z, b = R[1] * X + R[4] * Y + R[7] * Z, c = R[2] * X + R[5] * Y + R[8] * Z; X = a; Y = b; Z = c; }
    const r = q.r;
    if (q.t === 2) { const a = Math.abs(X) - r[0] + q.r2, b = Math.abs(Y) - r[1] + q.r2, c = Math.abs(Z) - r[2] + q.r2; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - q.r2; }
    const a = X / r[0], b = Y / r[1], c = Z / r[2], k0 = Math.sqrt(a * a + b * b + c * c); if (k0 < 1e-5) return -Math.min(r[0], r[1], r[2]);
    const d = a / r[0], e = b / r[1], f = c / r[2]; return k0 * (k0 - 1) / Math.sqrt(d * d + e * e + f * f);
  }
  private static smin(a: number, b: number, k: number) { const h = k - Math.abs(a - b); return h > 0 ? Math.min(a, b) - h * h / (4 * k) : Math.min(a, b); }
  dist(x: number, y: number, z: number) {
    let f = FAR; for (const q of this.prims) { const m = q.k + .3; if (f < FAR && (x < q.lo[0] - m || x > q.hi[0] + m || y < q.lo[1] - m || y > q.hi[1] + m || z < q.lo[2] - m || z > q.hi[2] + m)) continue; const d = this.pd(q, x, y, z); f = q.sub ? -Sculpt.smin(-f, d, q.k) : Sculpt.smin(f, d, q.k); } return f;
  }
  grad(p: V3, e = 0.004): V3 { const [x, y, z] = p; return [(this.dist(x + e, y, z) - this.dist(x - e, y, z)) / (2 * e), (this.dist(x, y + e, z) - this.dist(x, y - e, z)) / (2 * e), (this.dist(x, y, z + e) - this.dist(x, y, z - e)) / (2 * e)]; }
  /** 从外向 o 沿 -d 逼近，返回表面点与法线 */
  out(o: V3, d: V3, far = 3): Pt { d = norm(d); let t = far, p = add(o, d, t); for (let i = 0; i < 90 && t > 0; i++) { const f = this.dist(p[0], p[1], p[2]); if (f < 0.002) break; t -= Math.max(0.002, Math.min(f, .5) * 0.8); p = add(o, d, t); } return { p, n: norm(this.grad(p)) }; }
  /** 贴向表面：从 q+n*h 射向 -n */
  snap(q: V3, n: V3, h = 0.4): Pt { let t = h, p = add(q, n, t); for (let i = 0; i < 60 && t > -h; i++) { const f = this.dist(p[0], p[1], p[2]); if (f < 0.002) return { p, n: norm(this.grad(p)) }; t -= Math.max(0.002, Math.min(f, .5) * 0.8); p = add(q, n, t); } return { p: q, n }; }
  /** 某点到各元件的距离与沿轴位置，供配色与蒙皮共用 */
  private around(p: V3) { const P = this.prims, n = P.length, ds = new Array<number>(n), ts = new Array<number>(n); let mn = FAR; for (let i = 0; i < n; i++) { const q = P[i], d = q.sub ? FAR : this.pd(q, p[0], p[1], p[2]); ds[i] = d; ts[i] = Sculpt.T; if (d < mn) mn = d; } return { ds, ts, mn }; }
  skin(p: V3, { ds, ts, mn } = this.around(p)): Skin {
    const W = new Map<number, number>(); this.prims.forEach((q, i) => { if (q.sub) return; const w = Math.exp(-(ds[i] - mn) / this.tb); if (w < .02) return; const t = q.b0 === q.b1 ? 0 : sstep(.1, .9, ts[i]); W.set(q.b0, (W.get(q.b0) ?? 0) + w * (1 - t)); if (t > 0) W.set(q.b1, (W.get(q.b1) ?? 0) + w * t); });
    return topSkin(W);
  }
  private shade({ ds, ts, mn }: ReturnType<Sculpt['around']>): { c: Col; r: Reg | undefined } {
    const c = new THREE.Color(0, 0, 0); let s = 0, best = -1, r: Reg | undefined; this.prims.forEach((q, i) => { if (q.sub) return; const w = Math.exp(-(ds[i] - mn) / this.tc); if (w < .01) return; const t = ts[i]; c.r += (q.c0.r + (q.c1.r - q.c0.r) * t) * w; c.g += (q.c0.g + (q.c1.g - q.c0.g) * t) * w; c.b += (q.c0.b + (q.c1.b - q.c0.b) * t) * w; s += w; if (w > best) { best = w; r = q.reg; } }); c.multiplyScalar(1 / s); return { c, r };
  }
  private last: { kk: number; n: number; coarse: number; v: { h: number; lo: V3; nx: number; ny: number; nz: number; F: Float32Array } } | null = null;
  /** 距离场采样；kk 为格子放大倍率。同一倍率连着用两次（先数面、再出网格）时直接复用 */
  private field(kk: number) {
    const L = this.last; if (L && L.kk === kk && L.n === this.prims.length && L.coarse === this.B.coarse) return L.v;
    const h = this.cell * (this.lod ? this.B.coarse : 1) * kk, lo: V3 = [FAR, FAR, FAR], hi: V3 = [-FAR, -FAR, -FAR]; for (const q of this.prims) if (!q.sub) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q.lo[i]); hi[i] = Math.max(hi[i], q.hi[i]); }
    const sym = Math.abs(lo[0] + hi[0]) < 1e-3; if (sym) { const e = (Math.floor(hi[0] / h) + 2.5) * h; lo[0] = -e; hi[0] = e; } else { lo[0] -= h * 1.6; hi[0] += h * 1.6; } for (const i of [1, 2]) { lo[i] -= h * 1.6; hi[i] += h * 1.6; }
    const nx = Math.round((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, F = new Float32Array(nx * ny * nz).fill(FAR), at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    // 细肢低于采样极限时临时加粗场，随后的投影会把顶点拉回真实表面
    for (const q of this.prims) { const thin = q.t === 1 && !q.sub && Math.min(q.r[0], q.r2) > h * .2, m = q.k + h * 2.2, a = [0, 1, 2].map(i => Math.max(0, Math.floor((q.lo[i] - m - lo[i]) / h))), n = [nx, ny, nz], e = [0, 1, 2].map(i => Math.min(n[i] - 1, Math.ceil((q.hi[i] + m - lo[i]) / h))); for (let k = a[2]; k <= e[2]; k++) for (let j = a[1]; j <= e[1]; j++) for (let i = a[0], o = at(i, j, k); i <= e[0]; i++, o++) { let d = this.pd(q, lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); if (thin) d -= Math.max(0, h * .72 - q.r[0] - (q.r2 - q.r[0]) * Sculpt.T); F[o] = q.sub ? -Sculpt.smin(-F[o], d, q.k) : F[o] === FAR ? d : Sculpt.smin(F[o], d, q.k); } }
    const v = { h, lo, nx, ny, nz, F }; this.last = { kk, n: this.prims.length, coarse: this.B.coarse, v }; return v;
  }
  /** 网格化会得到多少个三角：内部每条变号的格边恰好出一个四边形 */
  count(kk: number) {
    const { nx, ny, nz, F } = this.field(kk), sy = nx, sz = nx * ny; let n = 0;
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1, o = i + nx * (j + ny * k); i < nx - 1; i++, o++) { const s = F[o] < 0; if (s !== F[o + 1] < 0) n++; if (s !== F[o + sy] < 0) n++; if (s !== F[o + sz] < 0) n++; }
    return n * 2;
  }
  /** surface nets 提取。隔一段 yield 一次，好分摊到多帧 */
  *extract(kk = 1): Generator<void, { P: V3[]; tris: number[]; h: number }> {
    const { h, lo, nx, ny, nz, F } = this.field(kk), at = (i: number, j: number, k: number) => i + nx * (j + ny * k); this.last = null;
    const cell = new Int32Array(nx * ny * nz).fill(-1), P: V3[] = [], s = [0, 0, 0, 0, 0, 0, 0, 0]; let rest = 60;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) { if (P.length >= rest) { rest = P.length + 60; yield; } for (let i = 0; i < nx - 1; i++) {
      let m = 0; for (let c = 0; c < 8; c++) { s[c] = F[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (s[c] < 0) m |= 1 << c; } if (m === 0 || m === 255) continue;
      let X = 0, Y = 0, Z = 0, n = 0; for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) { const d = c | (1 << a); if (d === c || (s[c] < 0) === (s[d] < 0)) continue; const t = s[c] / (s[c] - s[d]); X += (c & 1) + (a === 0 ? t : 0); Y += (c >> 1 & 1) + (a === 1 ? t : 0); Z += (c >> 2) + (a === 2 ? t : 0); n++; }
      let p: V3 = [lo[0] + (i + X / n) * h, lo[1] + (j + Y / n) * h, lo[2] + (k + Z / n) * h]; for (let it = 0; it < 2; it++) { const f = this.dist(p[0], p[1], p[2]); if (Math.abs(f) < .001) break; const g = this.grad(p, h * .1), l = dot(g, g); if (l > .05) p = add(p, g, -clamp(f / l, -h * .6, h * .6)); }
      cell[at(i, j, k)] = P.length; P.push(p);
    } }
    const tris: number[] = [], quad = (a: number, b: number, c: number, d: number, f: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const q = f ? [a, b, c, d] : [a, d, c, b], l1 = len(sub(P[q[0]], P[q[2]])), l2 = len(sub(P[q[1]], P[q[3]])); if (l1 < l2) tris.push(q[0], q[1], q[2], q[0], q[2], q[3]); else tris.push(q[1], q[2], q[3], q[1], q[3], q[0]); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = F[at(i, j, k)] < 0;
      if (o !== F[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], o);
      if (o !== F[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], o);
      if (o !== F[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], o); }
    return { P, tris, h };
  }
  /** 网格化并写入 Builder */
  *mesh(kk = 1): Generator<void> {
    const { P, tris, h } = yield* this.extract(kk); yield; const of = (p: V3) => { const n = norm(this.grad(p, h * .15)), w = this.around(p), q = this.shade(w); this.paint?.(q.c, p, n); return { p, n, c: q.c, r: q.r, sk: this.skin(p, w), em: this.em?.(p, n) ?? 0, fl: this.fl?.(p) ?? 0 }; }, V: ReturnType<typeof of>[] = [], ids = new Map<string, number>(); for (let i = 0; i < P.length; i++) { V.push(of(P[i])); if (i % 50 === 49) yield; }
    const emit = (vi: number, r: Reg | undefined, n?: V3) => { const key = vi + (r ?? '-'); if (!n) { const e = ids.get(key); if (e !== undefined) return e; } const v = V[vi], f = r && this.uv[r], u = f ? uvAt(r, ...f(v.p)) : uvAt(undefined, 0, 0), id = this.B.vtx(this.g, v.p, n ?? v.n, v.c, u, [v.em, f ? this.mk : 0, v.fl, this.al], v.sk); if (!n) ids.set(key, id); return id; };
    for (let i = 0; i < tris.length; i += 3) { const t = [tris[i], tris[i + 1], tris[i + 2]], rs = t.map(a => V[a].r), r = rs[0] === rs[1] || rs[0] === rs[2] ? rs[0] : rs[1] === rs[2] ? rs[1] : rs[0]; const n = this.flat ? norm(cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]]))) : undefined; this.B.tri(this.g, emit(t[0], r, n), emit(t[1], r, n), emit(t[2], r, n)); }
  }
}
export const sideR = (n: string) => n.endsWith('L') ? n.slice(0, -1) + 'R' : n.replace(/L(\d+)$/, 'R$1');
const topSkin = (W: Map<number, number>): Skin => { const e = [...W].sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((a, x) => a + x[1], 0) || 1; while (e.length < 4) e.push([0, 0]); return { i: e.map(x => x[0]), w: e.map(x => x[1] / s) }; };

type N1 = number | ((t: number) => number);
const ev = (f: N1 | undefined, t: number, d = 0) => f === undefined ? d : typeof f === 'number' ? f : f(t);
export interface LO {
  p: V3[]; r: (number | [number, number])[]; b?: string | string[]; sk?: Skin; c: Col | Col[] | ((t: number, a: number) => Col);
  seg?: number; n?: number; up?: V3; reg?: Reg; uvm?: 'around' | 'across' | 'full' | 'back'; em?: N1; mk?: number; fl?: N1; g?: 0 | 1; al?: N1; flat?: boolean; ao?: number; /** 骨链起止在 t 上的映射 */ bt?: number[];
  /** 截面形变：返回半径倍率 */ sec?: (a: number, t: number) => number;
}
const cr = (a: number, b: number, c: number, d: number, t: number) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

export interface BoneDef { name: string; parent: number; p: V3 }
export class Builder {
  bones: BoneDef[] = [{ name: 'root', parent: -1, p: [0, 0, 0] }]; private bmap = new Map([['root', 0]]);
  sculpts: Sculpt[] = []; coarse = 1; halos: { bone: string; p: V3; r: number; c: Col; k: number }[] = [];
  /** 构建期坐标下代表 body.size 的高度 */ unit = 1; radius = 0; info: Record<string, any> = {};
  pos: number[] = []; nor: number[] = []; col: number[] = []; uv: number[] = []; fx: number[] = []; si: number[] = []; sw: number[] = []; aoK: number[] = []; idx: [number[], number[]] = [[], []];
  bi(n: string) { const i = this.bmap.get(n); if (i === undefined) throw new Error('缺少骨骼 ' + n); return i; }
  has(n: string) { return this.bmap.has(n); }
  bp(n: string): V3 { return this.bones[this.bi(n)].p; }
  bone(name: string, parent: string, p: V3) { this.bmap.set(name, this.bones.length); this.bones.push({ name, parent: this.bi(parent), p }); return name; }
  /** 骨链：返回名字数组 */
  chainBones(pre: string, parent: string, ps: V3[]) { return ps.map((p, i) => this.bone(pre + i, i ? pre + (i - 1) : parent, p)); }
  sculpt(cell: number, tc?: number, tb?: number) { const s = new Sculpt(this, cell, tc, tb); this.sculpts.push(s); return s; }
  one(n: string): Skin { return { i: [this.bi(n), 0, 0, 0], w: [1, 0, 0, 0] }; }
  vtx(g: 0 | 1, p: V3, n: V3, c: Col, uv: [number, number], fx: [number, number, number, number], sk: Skin, ao = 1) { this.pos.push(...p); this.nor.push(...n); this.col.push(c.r, c.g, c.b); this.uv.push(...uv); this.fx.push(...fx); this.si.push(...sk.i); this.sw.push(...sk.w); this.aoK.push(fx[0] > .5 || g ? 0 : ao); return this.pos.length / 3 - 1; }
  tri(g: 0 | 1, a: number, b: number, c: number) { if (a !== b && b !== c && a !== c) this.idx[g].push(a, b, c); }
  private vp(i: number): V3 { return [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]]; }
  private smooth(v0: number, g: 0 | 1, i0: number) { // 按面积平均法线
    const I = this.idx[g]; for (let i = v0 * 3; i < this.nor.length; i++) this.nor[i] = 0;
    for (let i = i0; i < I.length; i += 3) { const n = cross(sub(this.vp(I[i + 1]), this.vp(I[i])), sub(this.vp(I[i + 2]), this.vp(I[i]))); for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) this.nor[I[i + k] * 3 + a] += n[a]; }
    for (let v = v0; v < this.pos.length / 3; v++) { const n = norm([this.nor[v * 3], this.nor[v * 3 + 1], this.nor[v * 3 + 2]]); this.nor[v * 3] = n[0]; this.nor[v * 3 + 1] = n[1]; this.nor[v * 3 + 2] = n[2]; }
  }
  /** 放样：管/叶片/羽/耳/角。r=[宽,厚] 时 up 为厚度方向 */
  loft(o: LO) {
    const g = o.g ?? 0, cs = 1 + (this.coarse - 1) * .5, seg = Math.max(3, Math.round((o.seg ?? 7) / cs)), m = o.p.length - 1, N0 = o.n ?? m, N = cs > 1 && N0 > 2 ? Math.max(2, Math.round(N0 / cs)) : N0, v0 = this.pos.length / 3, i0 = this.idx[g].length;
    const P = (i: number) => o.p[clamp(i, 0, m)], R = (i: number): [number, number] => { const r = o.r[clamp(i, 0, o.r.length - 1)]; return typeof r === 'number' ? [r, r] : r; };
    const at = (t: number): V3 => { const x = t * m, i = Math.min(m - 1, Math.floor(x)), f = x - i, a = i ? P(i - 1) : add(mul(P(0), 2), P(1), -1), d = i + 2 <= m ? P(i + 2) : add(mul(P(m), 2), P(m - 1), -1); return [0, 1, 2].map(k => cr(a[k], P(i)[k], P(i + 1)[k], d[k], f)) as V3; };
    const M = o.r.length - 1, rat = (t: number): [number, number] => { const x = t * M, i = Math.min(M - 1, Math.floor(x)), f = x - i; return [0, 1].map(k => Math.max(0, cr(R(i - 1)[k], R(i)[k], R(i + 1)[k], R(i + 2)[k], f))) as [number, number]; };
    const bs = o.b === undefined ? null : Array.isArray(o.b) ? o.b : [o.b], skin = (t: number): Skin => { if (o.sk) return o.sk; if (!bs || bs.length === 1) return this.one(bs ? bs[0] : 'root'); const bt = o.bt; let x: number; if (bt) { let i = 0; while (i < bt.length - 2 && t > bt[i + 1]) i++; x = i + clamp((t - bt[i]) / (bt[i + 1] - bt[i])); } else x = t * (bs.length - 1); const i = Math.min(bs.length - 2, Math.floor(x)), f = x - i; return { i: [this.bi(bs[i]), this.bi(bs[i + 1]), 0, 0], w: [1 - f, f, 0, 0] }; };
    const cf = (t: number, a: number): Col => typeof o.c === 'function' ? o.c(t, a) : Array.isArray(o.c) ? (() => { const x = t * (o.c.length - 1), i = Math.min(o.c.length - 2, Math.floor(x)); return mix(o.c[i], o.c[i + 1], x - i); })() : o.c;
    let up = norm(o.up ?? [0, 1, 0]), T0 = norm(sub(at(.001), at(0))); if (Math.abs(dot(up, T0)) > .98) up = Math.abs(T0[1]) > .9 ? [0, 0, 1] : [0, 1, 0];
    const rings: number[][] = [], sm = o.uvm === 'full' ? 1 : 0, MD = seg + sm;
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = at(t), T = norm(sub(at(Math.min(1, t + .01)), at(Math.max(0, t - .01)))), [rx, ry] = rat(t); up = norm(add(up, T, -dot(up, T))); const S = cross(up, T), sk = skin(t), em = ev(o.em, t), fl = ev(o.fl, t), al = ev(o.al, t, 1);
      const ring: number[] = [], one = Math.max(rx, ry) < 1e-3; for (let j = 0; j < (one ? 1 : seg + sm); j++) { const a = j / seg * Math.PI * 2, q = o.sec ? o.sec(a, t) : 1, x = Math.cos(a) * rx * q, y = Math.sin(a) * ry * q, u = o.uvm === 'across' ? .5 + .5 * (one ? 0 : Math.cos(a)) : sm ? j / seg : o.uvm === 'back' ? (one ? .5 : Math.abs((a + Math.PI * .5) % (Math.PI * 2) - Math.PI) / Math.PI) : Math.abs(a > Math.PI ? 2 * Math.PI - a : a) / Math.PI; ring.push(this.vtx(g, one ? p : [p[0] + S[0] * x + up[0] * y, p[1] + S[1] * x + up[1] * y, p[2] + S[2] * x + up[2] * y], [0, 1, 0], cf(t, a), uvAt(o.reg, u, t), [em, o.reg ? o.mk ?? 0 : 0, fl, al], sk, o.ao ?? 1)); } rings.push(ring);
    }
    const cap = (r: number[], t: number, f: boolean) => { if (r.length < 3) return; const c = this.vtx(g, at(t), [0, 1, 0], cf(t, 1.57), uvAt(o.reg, .5, t), [ev(o.em, t), 0, ev(o.fl, t), ev(o.al, t, 1)], skin(t), o.ao ?? 1); for (let j = 0; j < r.length; j++) { const a = r[j], b = r[(j + 1) % r.length]; f ? this.tri(g, c, b, a) : this.tri(g, c, a, b); } };
    for (let i = 0; i < N; i++) { const a = rings[i], b = rings[i + 1]; for (let j = 0; j < seg; j++) { const k = (j + 1) % MD; if (a.length === 1 && b.length === 1) continue; if (a.length === 1) this.tri(g, a[0], b[k], b[j]); else if (b.length === 1) this.tri(g, a[j], a[k], b[0]); else { this.tri(g, a[j], a[k], b[k]); this.tri(g, a[j], b[k], b[j]); } } }
    cap(rings[0], 0, true); cap(rings[N], 1, false);
    if (o.flat) this.facet(v0, g, i0); else this.smooth(v0, g, i0); return this;
  }
  private facet(v0: number, g: 0 | 1, i0: number) { // 拆面 -> 平直着色
    const I = this.idx[g].splice(i0), src = { pos: this.pos.splice(v0 * 3), nor: this.nor.splice(v0 * 3), col: this.col.splice(v0 * 3), uv: this.uv.splice(v0 * 2), fx: this.fx.splice(v0 * 4), si: this.si.splice(v0 * 4), sw: this.sw.splice(v0 * 4), ao: this.aoK.splice(v0) }, s3 = (a: number[], i: number) => a.slice(i * 3, i * 3 + 3) as V3;
    for (let i = 0; i < I.length; i += 3) { const t = [I[i] - v0, I[i + 1] - v0, I[i + 2] - v0], P = t.map(x => s3(src.pos, x)), n = norm(cross(sub(P[1], P[0]), sub(P[2], P[0]))), id = t.map((x, k) => { const c = s3(src.col, x), j = this.vtx(g, P[k], n, new THREE.Color(c[0], c[1], c[2]), src.uv.slice(x * 2, x * 2 + 2) as [number, number], src.fx.slice(x * 4, x * 4 + 4) as [number, number, number, number], { i: src.si.slice(x * 4, x * 4 + 4), w: src.sw.slice(x * 4, x * 4 + 4) }); this.aoK[j] = src.ao[x]; return j; }); this.tri(g, id[0], id[1], id[2]); }
  }
  /** 椭球小件（鼻、眼珠、浆果、关节） */
  ball(c: V3, r: number | V3, o: Omit<LO, 'p' | 'r'> & { rings?: number; ax?: V3 }) {
    const R: V3 = typeof r === 'number' ? [r, r, r] : r, n = o.rings ?? 4, ax = o.ax ?? [0, 1, 0], ps: V3[] = [], rs: [number, number][] = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; ps.push(add(c, ax, -Math.cos(a) * R[1])); rs.push([Math.sin(a) * R[0], Math.sin(a) * R[2]]); } rs[0] = rs[n] = [0, 0];
    return this.loft({ up: [0, 0, 1], ...o, p: ps, r: rs, seg: o.seg ?? 7 });
  }
  /** 参数曲面薄片 (u,v)->点；g=0 时双面各一层 */
  sheet(f: (u: number, v: number) => V3, nu: number, nv: number, o: { sk: (u: number, v: number) => Skin; c: (u: number, v: number) => Col; reg?: Reg; em?: (u: number, v: number) => number; mk?: number; fl?: (u: number, v: number) => number; al?: number; g?: 0 | 1; uv?: (u: number, v: number) => [number, number] }) {
    const g = o.g ?? 0; for (const side of g ? [0] : [0, 1]) { const v0 = this.pos.length / 3, i0 = this.idx[g].length;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, q = o.uv?.(u, v) ?? [u, v]; this.vtx(g, f(u, v), [0, 1, 0], o.c(u, v), uvAt(o.reg, q[0], q[1]), [o.em?.(u, v) ?? 0, o.mk ?? 0, o.fl?.(u, v) ?? 0, o.al ?? 1], o.sk(u, v), 0); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = v0 + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; side ? (this.tri(g, a, c, b), this.tri(g, b, c, d)) : (this.tri(g, a, b, c), this.tri(g, b, d, c)); } this.smooth(v0, g, i0); if (side) for (let i = v0 * 3; i < this.pos.length; i++) this.pos[i] += this.nor[i] * .008 * this.unit; } return this;
  }
  /** 沿表面贴合的盘状贴花（眼睛、镜面、花纹）。outline(a) 返回半径倍率；mir 镜像 uv */
  decal(s: Sculpt | null, q: Pt, up: V3, w: number, h: number, o: { b: string; reg?: Reg; c?: Col; dome?: number; eps?: number; seg?: number; em?: number; mk?: number; mir?: boolean; shape?: (a: number) => number; rot?: number; rings?: number[]; uv?: (x: number, y: number) => [number, number] }) {
    const n = q.n; up = norm(add(up, n, -dot(up, n))); let rt = cross(up, n); if (o.rot) { const c = Math.cos(o.rot), k = Math.sin(o.rot), r2 = add(mul(rt, c), up, k); up = add(mul(up, c), rt, -k); rt = r2; }
    const seg = o.seg ?? 12, rg = o.rings ?? [0, .62, 1], sk = this.one(o.b), v0 = this.pos.length / 3, i0 = this.idx[0].length, ids: number[][] = []; const wht = o.c ?? WHITE;
    for (const r of rg) { const ring: number[] = []; for (let j = 0; j < (r ? seg : 1); j++) { const a = j / seg * Math.PI * 2, k = r * (o.shape?.(a) ?? 1), x = Math.cos(a) * k, y = Math.sin(a) * k; let p = add(add(q.p, rt, x * w), up, y * h); if (s) p = s.snap(p, n, Math.max(w, h) * 1.2).p; p = add(p, n, (o.eps ?? .004) + (o.dome ?? 0) * (1 - r * r)); const u = o.uv ? o.uv(x, y) : [.5 + .5 * x * (o.mir ? -1 : 1), .5 - .5 * y] as [number, number]; ring.push(this.vtx(0, p, n, wht, uvAt(o.reg, ...u), [o.em ?? 0, o.mk ?? 0, 0, 1], sk, .3)); } ids.push(ring); }
    for (let i = 0; i < rg.length - 1; i++) { const a = ids[i], b = ids[i + 1]; for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; if (a.length === 1) this.tri(0, a[0], b[j], b[k]); else { this.tri(0, a[j], b[j], b[k]); this.tri(0, a[j], b[k], a[k]); } } } this.smooth(v0, 0, i0); return this;
  }
  /** 贴在表面的细线（嘴线、伤痕） */
  line(s: Sculpt, ps: Pt[], r: number, c: Col, b: string, em = 0) { return this.loft({ p: ps.map(q => { const t = s.snap(q.p, q.n, .15); return add(t.p, t.n, r * .25); }), r: ps.map((_, i) => i === 0 || i === ps.length - 1 ? r * .45 : r), c, b, seg: 4, em, n: ps.length > 3 ? ps.length - 1 : 3 }); }
  /** 其余部件就绪后再网格化雕体：按剩余三角预算自动选择格子大小 */
  /** 全部雕塑出网格，三角数压在 budget 以内 */
  *meshAll(budget: number, min = .45): Generator<void> {
    const S = this.sculpts, left = Math.max(budget * min, budget - this.idx[0].length / 3 - this.idx[1].length / 3), cnt = function* (k: number) { let a = 0; for (const s of S) { a += s.count(k); yield; } return a; };
    let kk = clamp(Math.sqrt((yield* cnt(1.25)) * 1.5625 / left), .92, 2.1); for (let i = 0; i < 3 && kk < 2.1; i++) { const n = yield* cnt(kk); if (n <= left * 1.01) break; kk = Math.min(2.1, kk * Math.sqrt(n / left) * 1.015); } for (const s of S) { yield* s.mesh(kk); yield; }
  }
  tris() { return [this.idx[0].length / 3, this.idx[1].length / 3]; }
  /** 烘焙环境遮蔽、归一尺寸，输出几何 */
  *finish(size: number): Generator<void, { geo: THREE.BufferGeometry; f: number }> {
    const f = size / this.unit, n = this.pos.length / 3, oc = (x: number, y: number, z: number) => { let d = FAR; for (const s of this.sculpts) if (!s.g) d = Math.min(d, s.dist(x, y, z)); return d; }, U = this.unit;
    for (let i = 0; i < n; i++) { if (i % 100 === 99) yield; if (!this.aoK[i]) continue; const a = i * 3; let o = 1; for (const h of [.07 * U, .2 * U]) o *= clamp(.35 + .65 * oc(this.pos[a] + this.nor[a] * h, this.pos[a + 1] + this.nor[a + 1] * h, this.pos[a + 2] + this.nor[a + 2] * h) / h, .3, 1); o = lerp(1, o, .56 * this.aoK[i]); this.col[a] *= Math.pow(o, .7); this.col[a + 1] *= o; this.col[a + 2] *= Math.pow(o, .72); }
    const gy = this.info.ground ?? 0; if (gy) { for (let i = 1; i < this.pos.length; i += 3) this.pos[i] -= gy; for (const b of this.bones.slice(1)) b.p = [b.p[0], b.p[1] - gy, b.p[2]]; for (const h of this.halos) h.p = [h.p[0], h.p[1] - gy, h.p[2]]; }
    const G = new THREE.BufferGeometry(), F = (a: number[], s: number, k = 1) => { const x = new Float32Array(a.length); for (let i = 0; i < a.length; i++) x[i] = a[i] * k; return new THREE.BufferAttribute(x, s); };
    for (let i = 2; i < this.fx.length; i += 4) this.fx[i] *= f;
    G.setAttribute('position', F(this.pos, 3, f)); G.setAttribute('normal', F(this.nor, 3)); G.setAttribute('color', F(this.col, 3)); G.setAttribute('uv', F(this.uv, 2)); G.setAttribute('fx', F(this.fx, 4)); G.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(this.si), 4)); G.setAttribute('skinWeight', F(this.sw, 4));
    G.setIndex([...this.idx[0], ...this.idx[1]]); G.addGroup(0, this.idx[0].length, 0); if (this.idx[1].length) for (const m of [1, 2]) G.addGroup(this.idx[0].length, this.idx[1].length, m); /* 琉璃部分画两遍：先背面后正面 */ G.computeBoundingBox(); G.computeBoundingSphere();
    return { geo: G, f };
  }
}
const WHITE = new THREE.Color(1, 1, 1);
