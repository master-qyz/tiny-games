/** 程序化几何构建器：带变换栈、顶点色、aux 通道的可增长缓冲；构件/植被/远景共用 */
import * as THREE from 'three';
import { clamp, hash2 } from '../../../shared/math';
import { type Cell, cellUV } from './paint';
import { enc } from './shared';
import { stone } from './stone';

export type P3 = [number, number, number];
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _t = new THREE.Vector3(), _m = new THREE.Matrix4(), cc = new THREE.Color();
const ICO = (() => { const t = (1 + Math.sqrt(5)) / 2, l = Math.hypot(1, t), V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v => v.map(a => a / l) as P3), F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const out: P3[][][] = [F.map(f => f.map(i => V[i]))]; for (let d = 0; d < 2; d++) { const nx: P3[][] = []; for (const [a, b, c] of out[d]) { const m = (p: P3, q: P3): P3 => { const v: P3 = [p[0] + q[0], p[1] + q[1], p[2] + q[2]], k = Math.hypot(...v); return [v[0] / k, v[1] / k, v[2] / k]; }, ab = m(a, b), bc = m(b, c), ca = m(c, a); nx.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); } out.push(nx); } return out; })();

export class Geo {
  p = new Float32Array(3072); nr = new Int8Array(4096); c = new Uint8Array(4096); a = new Uint8Array(4096); n = 0;
  m = new THREE.Matrix4(); private st: THREE.Matrix4[] = []; private r = 1; private g = 1; private b = 1; glow = 0; mat = 0; phase = 0; sway = 0; ao = 1; /** 1=远景简模：各图元自动减面（团块降一级、旋成体减边、盒子去倒角） */ lod: 0 | 1 = 0;
  /** 竖直渐变：局部 y 从 y0 到 y1，亮度 k0→k1 */ grad: [number, number, number, number] | null = null; private vary = 0; private vs = 0; /** 图集坐标（用到叶片卡才有；0,0 表示实心） */ uv: Float32Array | null = null; private cu = 0; private cv = 0;
  push(x = 0, y = 0, z = 0, ry = 0, s: number | P3 = 1, rx = 0, rz = 0) { this.st.push(this.m.clone()); _s.set(...(typeof s === 'number' ? [s, s, s] as P3 : s)); this.m.multiply(_m.compose(_t.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s)); return this; }
  pop() { this.m.copy(this.st.pop()!); return this; }
  /** 设置颜色；k 亮度倍率 */
  col(s: string | THREE.Color, k = 1, glow = 0) { cc.set(s as string); this.r = cc.r * k; this.g = cc.g * k; this.b = cc.b * k; this.glow = glow; return this; }
  mix(a: string, b: string, t: number, k = 1) { return this.col(cc2.set(a).lerp(cc3.set(b), clamp(t, 0, 1)), k); }
  jitter(v: number) { this.vary = v; return this; }
  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number) {
    if ((this.n + 1) * 3 > this.p.length) { const g = <T extends Float32Array | Int8Array | Uint8Array>(o: T): T => { const q = new (o.constructor as new (n: number) => T)(o.length * 2); q.set(o as never); return q; }; this.p = g(this.p); this.nr = g(this.nr); this.c = g(this.c); this.a = g(this.a); }
    if (this.uv) { if ((this.n + 1) * 2 > this.uv.length) { const q = new Float32Array(this.uv.length * 2); q.set(this.uv); this.uv = q; } this.uv[this.n * 2] = this.cu; this.uv[this.n * 2 + 1] = this.cv; }
    const i = this.n * 3, q = this.n * 4; if (this.grad) { const [y0, y1, k0, k1] = this.grad; k *= k0 + (k1 - k0) * clamp((y - y0) / (y1 - y0), 0, 1); } _v.set(x, y, z).applyMatrix4(this.m); this.p[i] = _v.x; this.p[i + 1] = _v.y; this.p[i + 2] = _v.z; this.nr[q] = nx * 127; this.nr[q + 1] = ny * 127; this.nr[q + 2] = nz * 127;
    this.c[q] = enc(this.r * k); this.c[q + 1] = enc(this.g * k); this.c[q + 2] = enc(this.b * k); this.c[q + 3] = this.glow * 255; this.a[q] = this.mat; this.a[q + 1] = this.ao * 255; this.a[q + 2] = this.phase * 255; this.a[q + 3] = this.sway * 255; this.n++;
  }
  private nm(nx: number, ny: number, nz: number): P3 { const e = this.m.elements, sx = Math.hypot(e[0], e[1], e[2]) || 1, sy = Math.hypot(e[4], e[5], e[6]) || 1, sz = Math.hypot(e[8], e[9], e[10]) || 1; nx /= sx; ny /= sy; nz /= sz; const x = e[0] / sx * nx + e[4] / sy * ny + e[8] / sz * nz, y = e[1] / sx * nx + e[5] / sy * ny + e[9] / sz * nz, z = e[2] / sx * nx + e[6] / sy * ny + e[10] / sz * nz, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
  tri(a: P3, b: P3, c: P3, na?: P3, nb?: P3, nc?: P3) {
    const k = this.vary ? 1 + (hash2(this.vs++, 7, 3) - 0.5) * 2 * this.vary : 1; let n = na; if (!n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; }
    const x = this.nm(...n), y = nb ? this.nm(...nb) : x, z = nc ? this.nm(...nc) : x; this.vert(...a, ...x, k); this.vert(...b, ...y, k); this.vert(...c, ...z, k); return this;
  }
  quad(a: P3, b: P3, c: P3, d: P3) { const v = this.vary, k = this.vs; this.tri(a, b, c); if (v) this.vs = k; this.tri(a, c, d); return this; }
  /** 叶片卡：图集里一格贴在四边形上。底边中点 (x,y,z)，朝向 ry，向外倾 lean 弧度；m0/m1 为根/尖的 mat；v0,v1 取格子的一段；seg=2 时上半段再弯 bend。nc 给出球心则法线朝外，否则朝上 */
  card(cell: Cell, x: number, y: number, z: number, w: number, h: number, ry: number, o: { lean?: number; m0?: number; m1?: number; v0?: number; v1?: number; bend?: number; nc?: P3; k0?: number; k1?: number } = {}) {
    this.uv ??= new Float32Array(this.nr.length / 2); const c = Math.cos(ry), s = Math.sin(ry), mt = this.mat, m0 = o.m0 ?? mt, m1 = o.m1 ?? m0, v0 = o.v0 ?? 0, v1 = o.v1 ?? 1, S = o.bend ? 2 : 1, k0 = o.k0 ?? 1, k1 = o.k1 ?? k0; let px = x, py = y, pz = z, a = o.lean ?? 0;
    for (let i = 0; i < S; i++) {
      const L = h / S, qx = px + s * Math.sin(a) * L, qy = py + Math.cos(a) * L, qz = pz + c * Math.sin(a) * L, t0 = i / S, t1 = (i + 1) / S, V = (sd: number, t: number, bx: number, by: number, bz: number) => { const X = bx + c * w / 2 * sd, Z = bz - s * w / 2 * sd, uv = cellUV(cell, (sd + 1) / 2, v0 + (v1 - v0) * t), n = o.nc ? this.nm(X - o.nc[0], by - o.nc[1], Z - o.nc[2]) : this.nm(0, 1, 0); this.cu = uv[0]; this.cv = uv[1]; this.mat = m0 + (m1 - m0) * t; this.vert(X, by, Z, ...n, k0 + (k1 - k0) * t); };
      V(-1, t0, px, py, pz); V(1, t0, px, py, pz); V(1, t1, qx, qy, qz); V(-1, t0, px, py, pz); V(1, t1, qx, qy, qz); V(-1, t1, qx, qy, qz); px = qx; py = qy; pz = qz; a += o.bend ?? 0;
    } this.mat = mt; this.cu = this.cv = 0; return this;
  }
  /** 双面四边形 */
  sheet(a: P3, b: P3, c: P3, d: P3) { return this.quad(a, b, c, d).quad(d, c, b, a); }
  /** 倒角盒：中心 (x,z)、底 y、宽高深、倒角 e；top/bot=false 省略面 */
  box(x: number, y: number, z: number, w: number, h: number, d: number, e = 0.05, bot = false) {
    const X = w / 2, Z = d / 2, E = this.lod ? 0 : Math.min(e, X * 0.8, Z * 0.8, h * 0.45), P = (a: number, b: number, c: number): P3 => [x + a, y + b, z + c], x1 = X - E, z1 = Z - E, y0 = bot ? E : 0, y1 = h - E;
    this.quad(P(-x1, h, z1), P(x1, h, z1), P(x1, h, -z1), P(-x1, h, -z1));
    this.quad(P(-x1, y0, Z), P(x1, y0, Z), P(x1, y1, Z), P(-x1, y1, Z)).quad(P(x1, y0, -Z), P(-x1, y0, -Z), P(-x1, y1, -Z), P(x1, y1, -Z)).quad(P(X, y0, z1), P(X, y0, -z1), P(X, y1, -z1), P(X, y1, z1)).quad(P(-X, y0, -z1), P(-X, y0, z1), P(-X, y1, z1), P(-X, y1, -z1));
    if (E > 0.001) {
      this.quad(P(-x1, y1, Z), P(x1, y1, Z), P(x1, h, z1), P(-x1, h, z1)).quad(P(x1, y1, -Z), P(-x1, y1, -Z), P(-x1, h, -z1), P(x1, h, -z1)).quad(P(X, y1, z1), P(X, y1, -z1), P(x1, h, -z1), P(x1, h, z1)).quad(P(-X, y1, -z1), P(-X, y1, z1), P(-x1, h, z1), P(-x1, h, -z1));
      this.quad(P(x1, y0, Z), P(X, y0, z1), P(X, y1, z1), P(x1, y1, Z)).quad(P(X, y0, -z1), P(x1, y0, -Z), P(x1, y1, -Z), P(X, y1, -z1)).quad(P(-x1, y0, -Z), P(-X, y0, -z1), P(-X, y1, -z1), P(-x1, y1, -Z)).quad(P(-X, y0, z1), P(-x1, y0, Z), P(-x1, y1, Z), P(-X, y1, z1));
      this.tri(P(x1, y1, Z), P(X, y1, z1), P(x1, h, z1)).tri(P(X, y1, -z1), P(x1, y1, -Z), P(x1, h, -z1)).tri(P(-x1, y1, -Z), P(-X, y1, -z1), P(-x1, h, -z1)).tri(P(-X, y1, z1), P(-x1, y1, Z), P(-x1, h, z1));
    }
    if (bot) this.quad(P(-X, y0, -Z), P(X, y0, -Z), P(X, y0, Z), P(-X, y0, Z)); return this;
  }
  /** 旋成体：剖面 [半径, 高]，自下而上；flat=平面着色 */
  lathe(pr: [number, number][], seg = 10, flat = false, x = 0, z = 0, sq = 1) {
    if (this.lod) seg = Math.max(3, Math.ceil(seg * 0.6));
    const A = (i: number): [number, number] => { const a = i / seg * Math.PI * 2; return [Math.sin(a), Math.cos(a) * sq]; };
    for (let j = 0; j < pr.length - 1; j++) { const [r0, y0] = pr[j], [r1, y1] = pr[j + 1], sl = r0 - r1, dy = y1 - y0; if (r0 < 1e-4 && r1 < 1e-4) continue;
      for (let i = 0; i < seg; i++) { const [s0, c0] = A(i), [s1, c1] = A(i + 1), a: P3 = [x + s0 * r0, y0, z + c0 * r0], b: P3 = [x + s1 * r0, y0, z + c1 * r0], c: P3 = [x + s1 * r1, y1, z + c1 * r1], d: P3 = [x + s0 * r1, y1, z + c0 * r1]; const n0: P3 | undefined = flat ? undefined : [s0 * dy, sl, c0 * dy], n1: P3 | undefined = flat ? undefined : [s1 * dy, sl, c1 * dy]; if (r0 > 1e-4) this.tri(a, b, c, n0, n1, n1); if (r1 > 1e-4) this.tri(a, c, d, n0, n1, n0); } }
    return this;
  }
  /** 斜切断柱顶等：直接传顶圈高度函数 */
  drum(r: number, y0: number, top: (a: number) => number, seg = 9, x = 0, z = 0) { if (this.lod) seg = Math.max(5, Math.ceil(seg * 0.6)); const Q = (i: number, y: number): P3 => { const a = i / seg * Math.PI * 2; return [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; }, T = (i: number) => top((i % seg) / seg * Math.PI * 2); let m = 0; for (let i = 0; i < seg; i++) m += T(i) / seg; for (let i = 0; i < seg; i++) { this.quad(Q(i, y0), Q(i + 1, y0), Q(i + 1, T(i + 1)), Q(i, T(i))); this.tri(Q(i, T(i)), Q(i + 1, T(i + 1)), [x, m, z]); } return this; }
  /** 带噪声的团块；detail 0..2 */
  blob(x: number, y: number, z: number, rx: number, ry: number, rz: number, detail = 1, noise = 0.18, seed = 1, flat = true, cut = -9) {
    const f = (p: P3): P3 => { const h = hash2(Math.round(p[0] * 97) + Math.round(p[2] * 53) * 131, Math.round(p[1] * 71), seed), k = 1 + (h - 0.5) * 2 * noise; return [x + p[0] * rx * k, y + Math.max(cut, p[1] * k) * ry, z + p[2] * rz * k]; }, N = (p: P3): P3 => [p[0] / rx, p[1] / ry, p[2] / rz];
    for (const [a, b, c] of ICO[this.lod ? Math.max(0, detail - 1) : detail]) flat ? this.tri(f(a), f(b), f(c)) : this.tri(f(a), f(b), f(c), N(a), N(b), N(c)); return this;
  }
  /** 倒角岩石：半径 rx/ry/rz，cuts 刀数（越多越碎） */
  rock(x: number, y: number, z: number, rx: number, ry: number, rz: number, seed = 1, cuts = 12) {
    const s = stone(seed % 29, this.lod ? 7 : cuts, this.lod ? 0 : 0.1), P = s.p, N = s.n; for (let i = 0; i < P.length; i += 3) this.vert(x + P[i] * rx, y + P[i + 1] * ry, z + P[i + 2] * rz, ...this.nm(N[i] / rx, N[i + 1] / ry, N[i + 2] / rz), s.k[i / 3]); return this;
  }
  /** 沿折线的管 */
  tube(pts: P3[], rad: number[] | number, seg = 6, flat = true) {
    if (this.lod) seg = Math.max(3, Math.ceil(seg * 0.6));
    const R = (i: number) => typeof rad === 'number' ? rad : rad[i], rings: P3[][] = [], up = new THREE.Vector3(), d = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
    pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); up.set(0.13, Math.abs(d.y) > 0.9 ? 0 : 1, Math.abs(d.y) > 0.9 ? 1 : 0.07); u.crossVectors(up, d).normalize(); w.crossVectors(d, u); rings.push(Array.from({ length: seg }, (_, k) => { const q = k / seg * Math.PI * 2, s = Math.sin(q) * R(i), c = Math.cos(q) * R(i); return [p[0] + u.x * c + w.x * s, p[1] + u.y * c + w.y * s, p[2] + u.z * c + w.z * s] as P3; })); });
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) { const a = rings[i][k], b = rings[i][(k + 1) % seg], c = rings[i + 1][(k + 1) % seg], e = rings[i + 1][k]; const dn = (r: P3, p: P3): P3 => [r[0] - p[0], r[1] - p[1], r[2] - p[2]]; if (flat) { this.tri(a, b, c); if (R(i + 1) > 1e-3) this.tri(a, c, e); } else { this.tri(a, b, c, dn(a, pts[i]), dn(b, pts[i]), R(i + 1) > 1e-3 ? dn(c, pts[i + 1]) : dn(b, pts[i])); if (R(i + 1) > 1e-3) this.tri(a, c, e, dn(a, pts[i]), dn(c, pts[i + 1]), dn(e, pts[i + 1])); } } return this;
  }
  build(o: { up?: boolean } = {}): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); const N = this.nr.slice(0, n * 4); if (o.up) for (let i = 0; i < n; i++) { N[i * 4] *= 0.35; N[i * 4 + 1] = 110; N[i * 4 + 2] *= 0.35; } g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, n * 4), 4, true)); g.setAttribute('aux', new THREE.BufferAttribute(this.a.slice(0, n * 4), 4, true)); if (this.uv) g.setAttribute('cuv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2)); g.computeBoundingSphere(); return g;
  }
}
const cc2 = new THREE.Color(), cc3 = new THREE.Color();
