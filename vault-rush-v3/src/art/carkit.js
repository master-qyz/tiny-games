// 车身钣金工具：先给一个光滑的"面包形"曲面，再在它的展开面 (u, v) 上裁轮廓、挖孔。
// 车门、轮拱、车窗都是真切出来的——有弧度、有卷边、有缝，清漆和镀铬才有东西可照。
import * as THREE from 'three';
import { cyl, lathe, box, cachedGeo, withDetail } from './kit.js';
import { toyTier } from './toyShader.js';
import { ROUND } from '../data/tune/van.js';

const V3 = THREE.Vector3, HPI = Math.PI / 2, PI = Math.PI;
const _a = new V3(), _n = new V3(), _o = new V3(), _t = new V3();
const lerp = (a, b, t) => a + (b - a) * t, clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** 中低画质：同样的外形，省掉一半以上的面（卷边一折、压条三角截面、铆钉不做） */
const lean = () => !toyTier.hi;
/** 低画质再省一档 */
const bare = () => !toyTier.hi && toyTier.lod < 0.6;
/** 几何缓存用的档位号：2 高 / 1 中 / 0 低 */
export const lodKey = () => (toyTier.hi ? 2 : bare() ? 0 : 1);

/** 中低档建车：圆件段数按误差够用就好，小盒子不倒角（见 kit.js 的 detail） */
export const trimmed = (fn) => (lean() ? withDetail(bare() ? { e: 0.011, k: 0.42, lite: 2 } : { e: 0.0065, k: 0.55, lite: 1 }, fn) : fn());

/** 关键点 [[x, y]…] → 光滑曲线函数（两端水平延伸） */
export function curve(pts) {
  const n = pts.length, m = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); });
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = x1 - x0, t = (x - x0) / h, t2 = t * t, t3 = t2 * t;
    return y0 * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2);
  };
}

// ---------------------------------------------------------------- 曲面
/** 任意曲面：fn(u, v, out)。约定 ∂u × ∂v 朝外；从外面看，+u 是右手方向（贴字不会反） */
export class Sheet {
  constructor(fn) { this.fn = fn; }
  at(u, v, o) { this.fn(u, v, o); return o; }
  normal(u, v, o) {
    const e = 0.012, a = new V3(), b = new V3(), c = new V3(), d = new V3(); this.at(u + e, v, a).sub(this.at(u - e, v, b)); this.at(u, v + e, c).sub(this.at(u, v - e, d)); // 曲面函数里可能又求别的曲面的法线，不能共用临时量
    o.crossVectors(a, c); return o.lengthSq() < 1e-14 ? o.set(0, 1, 0) : o.normalize();
  }
}
/**
 * "面包"曲面：俯视是圆角方块，往上先竖直、再圆角收成拱顶。
 * u = 沿俯视轮廓的弧长：0 在车头正中，正数往车右侧（+x）绕到车尾，负数为左侧；v = 高度，过了 y1 是圆角，再往上是车顶直到中线。
 * W 半宽，zf / zb 车头 / 车尾，df db 圆角进深，pf qf 圆角的方正程度；hw(y) 各高度的宽度比例，sf(y) sb(y) 车头 / 车尾在该高度往里缩多少，lf lb 缩进影响的长度
 * y1 圆角起点，ry 圆角高，rk 圆角内收比例，crown 车顶拱高，pull 车顶前后缘往里收的比例，warp(p) 最后再整体变形
 */
export class Loaf extends Sheet {
  constructor(o) {
    super(null);
    Object.assign(this, { W: 1, zf: 2.5, zb: -2.5, df: 0.6, db: 0.3, pf: 4, qf: 2.2, pb: 5, qb: 2.2, hw: () => 1, sf: () => 0, sb: () => 0, lf: 1.5, lb: 1, y1: 2.1, ry: 0.2, rk: 0.24, crown: 0.05, pull: 0.5, warp: null }, o);
    const { W, zf, zb, df, db, pf, qf, pb, qb } = this, P = [], N = 260;
    for (let i = 0; i <= N; i++) { const t = (i / N) ** (pf / 2) * HPI; P.push([W * Math.sin(t) ** (2 / pf), zf - df + df * Math.cos(t) ** (2 / qf)]); }
    for (let i = N; i >= 0; i--) { const t = (i / N) ** (pb / 2) * HPI; P.push([W * Math.sin(t) ** (2 / pb), zb + db - db * Math.cos(t) ** (2 / qb)]); }
    P[N][1] = zf - df; P[N + 1][1] = zb + db; P[0][0] = P[P.length - 1][0] = 0;
    const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const M = 1400, U = (this.U = L[L.length - 1]); this.M = M; this.du = U / M; const T = (this.T = new Float32Array((M + 2) * 2));
    for (let i = 0, j = 0; i <= M + 1; i++) { const u = Math.min(U, i * this.du); while (j < L.length - 2 && L[j + 1] < u) j++; const f = clamp01((u - L[j]) / (L[j + 1] - L[j] || 1)); T[i * 2] = lerp(P[j][0], P[j + 1][0], f); T[i * 2 + 1] = lerp(P[j][1], P[j + 1][1], f); }
    this.ca = (Math.hypot(this.ry, this.rk * W) * PI) / 2.8; this.cw = W * (1 - this.rk); this.V = this.y1 + this.ca + this.cw;
  }
  at(u, v, o) {
    let s = u < 0 ? -1 : 1, a = Math.abs(u); const { U, V, T, y1, zf, zb, lf, lb } = this;
    if (a > U) { a = 2 * U - a; s = -s; } if (v > V) { v = 2 * V - v; s = -s; }
    const q = a / this.du, i = Math.min(this.M, q | 0), f = q - i; let x = lerp(T[i * 2], T[i * 2 + 2], f), z = lerp(T[i * 2 + 1], T[i * 2 + 3], f), y = v, k = 0;
    if (v > y1 + this.ca) { const w = (v - y1 - this.ca) / this.cw; k = this.rk + (1 - this.rk) * w; y = y1 + this.ry + this.crown * (1 - (1 - w) * (1 - w)); } else if (v > y1) { const t = ((v - y1) / this.ca) * HPI; y = y1 + this.ry * Math.sin(t); k = this.rk * (1 - Math.cos(t)); }
    const yy = Math.min(v, y1), gf = clamp01((z - zf + lf) / lf), gb = clamp01((zb + lb - z) / lb);
    if (gf > 0) { z -= this.sf(yy) * gf ** 1.3; if (k) z = zf - lf + (z - zf + lf) * (1 - k * this.pull); }
    if (gb > 0) { z += this.sb(yy) * gb ** 1.3; if (k) z = zb + lb + (z - zb - lb) * (1 - k * this.pull); }
    o.set(x * this.hw(yy) * (1 - k) * s, y, z); if (this.warp) this.warp(o); return o;
  }
  _find(ok) { let a = 0, b = this.M; while (b - a > 1) { const m = (a + b) >> 1; ok(this.T[m * 2], this.T[m * 2 + 1], m) ? (b = m) : (a = m); } const z = this.T; return [a, b, z]; }
  /** 侧面上 z 处的 u（正数，右侧） */
  uz(z) { const [a, b, T] = this._find((x, q) => q <= z), z0 = T[a * 2 + 1], z1 = T[b * 2 + 1]; return (a + clamp01((z0 - z) / (z0 - z1 || 1))) * this.du; }
  /** 车头（rear 为真时车尾）上 x 处的 u */
  ux(x, rear = false) { const mid = this.M / 2; if (rear) { const [a, b, T] = this._find((q, z, m) => m > mid && q <= x); return (a + clamp01((T[a * 2] - x) / (T[a * 2] - T[b * 2] || 1))) * this.du; } const [a, b, T] = this._find((q, z, m) => m > mid || q >= x); return (a + clamp01((x - T[a * 2]) / (T[b * 2] - T[a * 2] || 1))) * this.du; }
}

// ---------------------------------------------------------------- 展开面上的轮廓
/** 折线各角倒圆。r 为统一半径或逐点数组 */
export function round2(pts, r, n = 4) {
  if (lean()) n = Math.min(n, 2);
  const N = pts.length, o = [];
  pts.forEach((p, i) => {
    const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], R = Array.isArray(r) ? r[i] : r; if (!R) { o.push(p); return; }
    const ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by), q = Math.min(R, la * 0.49, lb * 0.49);
    const p0 = [p[0] + (ax / la) * q, p[1] + (ay / la) * q], p1 = [p[0] + (bx / lb) * q, p[1] + (by / lb) * q];
    for (let j = 0; j <= n; j++) { const t = j / n, s = 1 - t, m = 0.12; o.push([p0[0] * s * s + 2 * s * t * lerp(p[0], (p0[0] + p1[0]) / 2, m) + p1[0] * t * t, p0[1] * s * s + 2 * s * t * lerp(p[1], (p0[1] + p1[1]) / 2, m) + p1[1] * t * t]); }
  });
  return o;
}
export const rect2 = (u0, v0, u1, v1, r = 0, n = 4) => round2([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], r, n);
export const circle2 = (u, v, r, n = 18, ry = r) => Array.from({ length: n }, (_, i) => { const a = (i / n) * PI * 2; return [u + Math.cos(a) * r, v + Math.sin(a) * ry]; });
/** 轮拱弧（z, y 平面）映射到展开面：从车后侧绕到车前侧 */
export const arch2 = (S, cz, cy, r, a0 = PI, a1 = 0, n0 = 14, side = 1, n = Math.ceil(n0 * ROUND.arch[lodKey()])) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [side * S.uz(cz + Math.cos(a) * r), cy + Math.sin(a) * r]; });
export const flip2 = (pts) => pts.map(([u, v]) => [-u, v]);
const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % P.length]; s += a * d - c * b; } return s / 2; };

/** 细分线：只在曲面真的拐弯的地方加密（相邻法线夹角超过 6°），平的地方放宽到 far */
const _p1 = new V3(), _p2 = new V3();
function lines(S, ax, a, b, o0, o1, near, far, tol = 0.9945) {
  const o = [], N = (t, k, out) => S.normal(ax ? lerp(o0, o1, k) : t, ax ? t : lerp(o0, o1, k), out), bend = (p, q) => { for (const k of [0.08, 0.5, 0.92]) if (N(p, k, _p1).dot(N(q, k, _p2)) < tol) return true; return false; };
  const go = (p, q) => { const d = q - p, m = (p + q) / 2; if (d > far || (d > near && (bend(p, q) || bend(p, m)))) { go(p, m); o.push(m); go(m, q); } }; go(a, b); return o;
}
/** 用一组平行线切一个凸多边形 */
function slice(polys, ax, at) {
  const out = [];
  for (const P of polys) {
    let lo = Infinity, hi = -Infinity; for (const p of P) { lo = Math.min(lo, p[ax]); hi = Math.max(hi, p[ax]); }
    if (hi <= at + 1e-6 || lo >= at - 1e-6) { out.push(P); continue; }
    const A = [], B = [];
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], dp = p[ax] - at, dq = q[ax] - at; if (dp <= 1e-7) A.push(p); if (dp >= -1e-7) B.push(p); if ((dp > 1e-7 && dq < -1e-7) || (dp < -1e-7 && dq > 1e-7)) { const t = dp / (dp - dq), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; A.push(m); B.push(m); } }
    if (A.length > 2) out.push(A); if (B.length > 2) out.push(B);
  }
  return out;
}
const key2 = (p) => Math.round(p[0] * 2e4) * 1e6 + Math.round(p[1] * 2e4);
function regroup(polys, us, vs, loops, gu, gv) {
  const keep = new Set(), cells = new Map(), out = [], idx = (a, x) => { let i = 0; while (i < a.length && x > a[i]) i++; return i; }; for (const L of loops) for (const p of L) keep.add(key2(p)); for (const u of gu) for (const v of gv) keep.add(key2([u, v]));
  for (const P of polys) { if (Math.abs(area(P)) < 1e-9) continue; let x = 0, y = 0; for (const p of P) { x += p[0]; y += p[1]; } const k = idx(us, x / P.length) * 4096 + idx(vs, y / P.length); (cells.get(k) || cells.set(k, []).get(k)).push(area(P) > 0 ? P : [...P].reverse()); }
  for (const C of cells.values()) {
    const E = new Map(), rings = []; for (const P of C) for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ka = key2(a), kb = key2(b); if (ka === kb) continue; const r = kb + '|' + ka; if (E.has(r)) E.delete(r); else E.set(ka + '|' + kb, [ka, kb, a]); }
    const from = new Map(); let bad = false; for (const e of E.values()) { if (from.has(e[0])) bad = true; from.set(e[0], e); }
    while (!bad && from.size) { const [k0] = from.keys(), R = []; let k = k0; while (from.has(k)) { const e = from.get(k); from.delete(k); if (keep.has(k)) R.push(e[2]); k = e[1]; } if (k !== k0) bad = true; else if (R.length > 2) rings.push(R); }
    const outer = rings.filter((r) => area(r) > 1e-9), inner = rings.filter((r) => area(r) < -1e-9); if (bad || (inner.length && outer.length !== 1)) { out.push(...C); continue; }
    for (const r of outer) { if (r.length < 4 && !inner.length) { out.push(r); continue; } const V = (a) => a.map((p) => new THREE.Vector2(p[0], p[1])), all = [r, ...inner].flat(); for (const f of THREE.ShapeUtils.triangulateShape(V(r), inner.map(V))) out.push(f.map((i) => all[i])); }
  }
  return out;
}
/** 组装几何体，顺便按顶点法线修正绕序 */
function pack(pos, nor, idx, uv) {
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    if ((uy * vz - uz * vy) * (nor[a] + nor[b] + nor[c]) + (uz * vx - ux * vz) * (nor[a + 1] + nor[b + 1] + nor[c + 1]) + (ux * vy - uy * vx) * (nor[a + 2] + nor[b + 2] + nor[c + 2]) < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

/**
 * 一块钣金。out 外轮廓 [[u, v]…]
 * o.holes 孔；step 弯处最密的细分间距（数或 [u, v]）；far 平处最疏的间距；lift 沿法线抬高；edge 卷边半径（0 = 不卷）；deep 往里折多深；flip 朝里（内饰板，此时 lift 为往里）
 * raw(u, v) 为真的边不卷（与邻板拼接处）；uv 为 [u0, v0, u1, v1, 贴图框] 时带贴图坐标
 */
export function panel(S, out, { holes = [], step = 0.1, far = 0.7, tol, lift = 0, edge = 0.012, deep = 0.05, flip = false, raw = null, uv = null } = {}) {
  const all = [out, ...holes].map((P, i) => (area(P) > 0 === (i === 0) ? P : [...P].reverse())), sg = flip ? -1 : 1, L0 = lean(), [su, sv] = (Array.isArray(step) ? step : [step, step]).map((x) => (L0 ? Math.max(x * (bare() ? 2 : 1.5), 0.3) : x)); if (L0) { far = Math.max(far, 1.3); tol = Math.min(tol ?? 0.93, bare() ? 0.9 : 0.93); }
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (const [u, v] of out) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const us = lines(S, 0, u0, u1, v0, v1, su, far, tol), vs = lines(S, 1, v0, v1, u0, u1, sv, far, tol), pts = all.flat(), V = (P) => P.map((p) => new THREE.Vector2(p[0], p[1]));
  let polys = THREE.ShapeUtils.triangulateShape(V(all[0]), all.slice(1).map(V)).map((f) => f.map((i) => pts[i]));
  for (const u of us) polys = slice(polys, 0, u); for (const v of vs) polys = slice(polys, 1, v);
  // 轮廓按同样的细分线打断；格子里的碎片重新并成整块，只留轮廓点、格点和两者的交点
  const loops = all.map((L) => { const o = []; L.forEach((p, i) => { const q = L[(i + 1) % L.length], ts = [0]; for (const u of us) { const t = (u - p[0]) / (q[0] - p[0]); if (t > 1e-4 && t < 1 - 1e-4) ts.push(t); } for (const v of vs) { const t = (v - p[1]) / (q[1] - p[1]); if (t > 1e-4 && t < 1 - 1e-4) ts.push(t); } ts.sort((a, b) => a - b); for (const t of ts) o.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]); }); return o; });
  polys = regroup(polys, us, vs, loops, [u0, ...us, u1], [v0, ...vs, v1]);
  const pos = [], nor = [], idx = [], tex = uv ? [] : null, seen = new Map(), P = new V3(), N = new V3();
  const put = (u, v) => { const k = Math.round(u * 2e4) * 1e6 + Math.round(v * 2e4); let i = seen.get(k); if (i === undefined) { i = pos.length / 3; seen.set(k, i); S.at(u, v, P); S.normal(u, v, N).multiplyScalar(sg); pos.push(P.x + N.x * lift, P.y + N.y * lift, P.z + N.z * lift); nor.push(N.x, N.y, N.z); if (tex) { const [a, b, c, d, R] = uv, x = (u - a) / (c - a), y = (v - b) / (d - b); tex.push(R ? lerp(R[0], R[2], x) : x, R ? lerp(R[1], R[3], y) : y); } } return i; };
  for (const Q of polys) { if (Math.abs(area(Q)) < 1e-8) continue; const I = Q.map((p) => put(p[0], p[1])); for (let i = 1; i < I.length - 1; i++) { const a = I[0], b = I[i], c = I[i + 1]; if (a === b || b === c || a === c) continue; idx.push(a, b, c); } }
  if (edge > 0 && !(L0 && _q < 1)) for (const D of loops) { // 卷边：每个边界点先鼓出一小段圆角再往里折
    const n = D.length, base = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const p = D[(i + n - 1) % n], c = D[i], q = D[(i + 1) % n], l1 = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1, l2 = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1; let ox = (c[1] - p[1]) / l1 + (q[1] - c[1]) / l2, oy = -(c[0] - p[0]) / l1 - (q[0] - c[0]) / l2; const ol = Math.hypot(ox, oy) || 1; ox /= ol; oy /= ol;
      S.at(c[0], c[1], P); S.normal(c[0], c[1], N); S.at(c[0] + ox * 0.01, c[1] + oy * 0.01, _o).sub(P); _o.addScaledVector(N, -_o.dot(N)).normalize(); N.multiplyScalar(sg); P.addScaledVector(N, lift);
      pos.push(P.x, P.y, P.z); nor.push(N.x, N.y, N.z); P.addScaledVector(_o, edge).addScaledVector(N, -edge); pos.push(P.x, P.y, P.z); nor.push(_o.x, _o.y, _o.z); P.addScaledVector(N, edge - deep); pos.push(P.x, P.y, P.z); nor.push(_o.x, _o.y, _o.z); if (tex) tex.push(0, 0, 0, 0, 0, 0);
    }
    for (let i = 0; i < n; i++) { const c = D[i], q = D[(i + 1) % n]; if (raw?.((c[0] + q[0]) / 2, (c[1] + q[1]) / 2)) continue; const a = base + i * 3, b = base + ((i + 1) % n) * 3; if (L0) idx.push(a, a + 2, b + 2, a, b + 2, b); else for (const k of [0, 1]) idx.push(a + k, a + k + 1, b + k + 1, a + k, b + k + 1, b + k); }
  }
  return pack(pos, nor, idx, tex);
}
/** 贴在曲面上的压条 / 胶条 / 凸筋：半圆截面，宽 2w 高 h。h 可为负做凹槽 */
export function bead(S, path, { w = 0.02, h = 0.014, lift = 0, closed = false, n = 4, step = 0.14, flip = false } = {}) {
  if (lean()) { n = bare() && w < 0.012 ? 1 : 2; step = bare() ? Math.max(0.45, step * 2.6) : Math.max(0.3, step * 1.8); }
  const Q = [], sg = flip ? -1 : 1, M = path.length;
  for (let i = 0; i < (closed ? M : M - 1); i++) { const p = path[i], q = path[(i + 1) % M], l = Math.hypot(q[0] - p[0], q[1] - p[1]); S.normal(p[0], p[1], _p1); let flat = l > step * 1.2; for (let j = 1; flat && j < 5; j++) if (S.normal(lerp(p[0], q[0], j / 4), lerp(p[1], q[1], j / 4), _p2).dot(_p1) < 0.9985) flat = false; const k = flat ? 1 : Math.max(1, Math.ceil(l / step)); for (let j = 0; j < k; j++) Q.push([lerp(p[0], q[0], j / k), lerp(p[1], q[1], j / k)]); } if (!closed) Q.push(path[M - 1]);
  const K = Q.length, X = Q.map((p) => S.at(p[0], p[1], new V3())), pos = [], nor = [], idx = [], b = new V3();
  for (let i = 0; i < K; i++) {
    S.normal(Q[i][0], Q[i][1], _n).multiplyScalar(sg); const p = X[closed ? (i + K - 1) % K : Math.max(0, i - 1)], q = X[closed ? (i + 1) % K : Math.min(K - 1, i + 1)]; _t.subVectors(q, p).normalize(); b.crossVectors(_t, _n).normalize();
    for (let j = 0; j <= n; j++) { const a = (j / n) * PI, c = Math.cos(a), s = n > 1 ? Math.sin(a) : 1, ww = !closed && (i === 0 || i === K - 1) ? w * 0.5 : w; pos.push(X[i].x + _n.x * (lift + h * s) + b.x * c * ww, X[i].y + _n.y * (lift + h * s) + b.y * c * ww, X[i].z + _n.z * (lift + h * s) + b.z * c * ww); _o.copy(b).multiplyScalar(c / w).addScaledVector(_n, s / Math.max(0.004, Math.abs(h))).normalize(); nor.push(_o.x, _o.y, _o.z); }
  }
  for (let i = 0; i < (closed ? K : K - 1); i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, c = ((i + 1) % K) * (n + 1) + j; idx.push(a, c, a + 1, c, c + 1, a + 1); }
  return pack(pos, nor, idx);
}
/** 曲面上某点的摆放矩阵：局部 +Z 朝外、+Y 朝上，用来装灯、把手、徽章 */
export function mount(S, u, v, lift = 0) {
  S.at(u, v, _a); const p = _a.clone(), n = S.normal(u, v, new V3()), x = new V3(0, 1, 0).cross(n); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); const y = new V3().crossVectors(n, x);
  return new THREE.Matrix4().makeBasis(x, y, n).setPosition(p.addScaledVector(n, lift));
}
/** 曲面上一排铆钉 */
export function studs(k, S, path, step, r, color, surf = 'metal') {
  if (lean()) return;
  for (let i = 0; i < path.length - 1; i++) { const p = path[i], q = path[i + 1], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); for (let j = 0; j < n; j++) { const t = (j + 0.5) / n; k.at(mount(S, lerp(p[0], q[0], t), lerp(p[1], q[1], t)), () => k.add(cap(r), color, surf, { ao: 0 })); } }
}
/** 圆零件统一从这里取分段数 */
const cap = (r) => lathe([[r, 0], [r * 0.75, r * 0.5], [0, r * 0.66]], 6, 0, { smooth: true }).rotateX(HPI);

// ---------------------------------------------------------------- 上色后处理
const MUD = new THREE.Color('#7b5636'), _mc = new THREE.Color();
const h3 = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
/** 三维值噪声 0~1 */
export function vnoise(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z); let r = 0; for (let i = 0; i < 8; i++) r += h3(X + (i & 1), Y + ((i >> 1) & 1), Z + (i >> 2)) * (i & 1 ? a : 1 - a) * (i & 2 ? b : 1 - b) * (i & 4 ? c : 1 - c); return r; }
/** 对 from 之后写入的顶点按位置加泥、压暗。mud / dark: (x, y, z, nx, ny, nz) → 0~1 */
export function soil(k, from, { mud = null, dark = null, color = null } = {}) {
  const c = color ? _mc.set(color) : MUD, { r, g, b } = c;
  for (let i = from; i < k.pos.length / 3; i++) {
    const o = i * 3; if (k.pbr[o + 2] > 0) continue; const X = k.pos[o], Y = k.pos[o + 1], Z = k.pos[o + 2], nx = k.nor[o], ny = k.nor[o + 1], nz = k.nor[o + 2];
    const m = mud ? clamp01(mud(X, Y, Z, nx, ny, nz)) : 0; if (m > 0.004) { k.col[o] = lerp(k.col[o], r, m); k.col[o + 1] = lerp(k.col[o + 1], g, m); k.col[o + 2] = lerp(k.col[o + 2], b, m); k.pbr[o] = lerp(k.pbr[o], 0.92, m); k.pbr[o + 1] *= 1 - m * 0.85; }
    const d = dark ? 1 - clamp01(dark(X, Y, Z, nx, ny, nz)) : 1; if (d < 1) { k.col[o] *= d; k.col[o + 1] *= d; k.col[o + 2] *= d; }
  }
}
/** 车轮溅起来的泥：越靠近地面、越靠近轮子后方越厚。axles 为各轴 z */
export const splash = (axles, { top = 0.72, k = 0.85, floor = 0.3 } = {}) => (x, y, z) => {
  const n = vnoise(x * 5, y * 6, z * 5) * 0.6 + vnoise(x * 17, y * 17, z * 17) * 0.4; let a = clamp01((top - y) / (top - floor)) ** 1.5 * 0.55;
  for (const c of axles) { const d = Math.hypot(z - c + 0.28, (y - 0.42) * 0.8); a += clamp01(1 - d / 0.95) ** 1.6 * clamp01((top + 0.35 - y) / 0.5) * 0.8; }
  return clamp01((a + (n - 0.62) * 0.9) * 1.25) * k;
};

// ---------------------------------------------------------------- 通用零件
const RUB = '#2a2426', CHR = '#eef2f2', INK = '#2a1d1a';
let _q = 1;
/** 圆零件的分段倍率：街上成群的车用 0.6，主角用 1。建完记得调回 1 */
export const roundness = (v) => { _q = v; };
const sg = (n) => Math.max(8, Math.round(n * _q * (bare() ? 0.5 : lean() ? 0.6 : 1)));
/** 只管投影的替身：两块盒子顶替整车的细节去画阴影贴图，正片里不出颜色。b: { w, y0, y1, zf, zb }，c 座舱同理（wt/zft/zbt 为顶部收窄后的尺寸） */
export function caster(key, b, c = null, open = false) {
  const m = new THREE.Mesh(cachedGeo('cast_' + key, () => {
    const pos = [], put = (o) => { const { w, y0, y1, zf, zb, wt = w, zft = zf, zbt = zb } = o, P = [[-w, y0, zf], [w, y0, zf], [wt, y1, zft], [-wt, y1, zft], [-w, y0, zb], [w, y0, zb], [wt, y1, zbt], [-wt, y1, zbt]]; for (const [i, j, k, l] of [[0, 1, 2, 3], [1, 5, 6, 2], [4, 0, 3, 7], [3, 2, 6, 7], [4, 5, 1, 0], ...(open ? [] : [[5, 4, 7, 6]])]) for (const q of [i, j, k, i, k, l]) pos.push(...P[q]); };
    put(b); if (c) put(c); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }), casterMat(open)); m.castShadow = true; m.name = 'caster'; return m;
}
const _cm = []; const casterMat = (open) => (_cm[+open] ||= (() => { const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: open ? THREE.DoubleSide : null }); m.userData.shared = true; return m; })());
/**
 * 车轮（轴向 X，中心在原点）。R 半径 w 宽；white 白圈胎；rim 轮辋漆色；cap: 'moon' 镀铬半球盖 | 'dish' 平盖 | 'gold' 深盘金轮；blocks 越野胎块；sides 要做哪几面；lite 省面版
 */
export function wheel(k, { R = 0.4, w = 0.25, white = true, rim = '#fbeed0', ring = '#ef4a2a', cap = 'moon', blocks = false, sides = [1, -1], seg = 26, lite = false } = {}) {
  const Z = { rz: HPI }, h = w / 2, r = R * 0.64, g = R - 0.014, sq = lean() ? seg : sg(20); // 省面时轮辋和轮胎同一个分段，不露缝
  k.add(lite ? lathe([[r, -h + 0.02], [R - 0.04, -h], [R, -h + 0.05], [R, h - 0.05], [R - 0.04, h], [r, h - 0.02]], seg, 0.006, { smooth: true }) : lathe([[r, -h + 0.02], [r + (R - r) * 0.35, -h - 0.004], [R - 0.05, -h + 0.006], [R - 0.012, -h + 0.03], [R, -h + 0.055], [R, -h * 0.36], [g, -h * 0.33], [g, -h * 0.24], [R, -h * 0.2], [R, h * 0.2], [g, h * 0.24], [g, h * 0.33], [R, h * 0.36], [R, h - 0.055], [R - 0.012, h - 0.03], [R - 0.05, h - 0.006], [r + (R - r) * 0.35, h + 0.004], [r, h - 0.02]], seg, 0.006, { smooth: true }), RUB, 'rubber', { ...Z, ao: 0 });
  if (blocks) for (let i = 0, N = bare() ? 10 : 16; i < N; i++) { const a = (i / N) * PI * 2; for (const s of lean() ? [i & 1 ? 1 : -1] : [1, -1]) k.add(box(w * 0.4, 0.05, 0.085, 0.012), '#231e20', 'rubber', { x: s * w * 0.27, y: Math.cos(a + s * 0.1) * (R + 0.006), z: Math.sin(a + s * 0.1) * (R + 0.006), rx: a + s * 0.1, ao: 0 }); }
  for (const s of sides) k.at({ x: s * h, rz: -s * HPI }, () => {
    if (white) k.add(lathe([[R - 0.075, 0.004], [R - 0.095, 0.009], [r + 0.022, 0.009], [r + 0.008, 0.002]], seg, 0.003), '#f6ead0', 'satin', { ao: 0 });
    const deep = cap === 'gold' ? 0.085 : 0.05; // 轮辋：镀铬外圈 → 下凹的漆面 → 轮盖
    k.add(lathe([[r + 0.012, -0.012], [r - 0.004, 0.012], [r - 0.022, 0.006], [r - 0.036, -deep]], seg, 0.004, { smooth: true }), cap === 'gold' ? '#ffc23a' : CHR, cap === 'gold' ? 'gold' : 'chrome', { ao: 0 });
    if (cap === 'gold') { k.add(lathe([[r - 0.034, -deep], [0, -deep]], 18, 0), '#3a2a20', 'satin', { ao: 0 }); for (let i = 0; i < 6; i++) k.add(box(0.05, 0.05, r - 0.05, 0.014), '#ffc23a', 'gold', { x: Math.sin((i / 6) * PI * 2) * (r - 0.02) * 0.5, y: -deep + 0.03, z: Math.cos((i / 6) * PI * 2) * (r - 0.02) * 0.5, ry: (i / 6) * PI * 2, ao: 0 }); k.add(lathe([[0.085, -0.05], [0.08, 0.0], [0.05, 0.022], [0, 0.026]], 14, 0.006, { smooth: true }), CHR, 'chrome', { ao: 0 }); return; }
    k.add(lathe([[r - 0.034, -deep], [r * 0.72, -deep + 0.02], [r * 0.5, -deep + 0.045], [0, -deep + 0.045]], sq, 0.008), rim, 'gloss', { ao: 0 });
    if (ring) k.add(lathe([[r * 0.8, -deep + 0.0165], [r * 0.72, -deep + 0.0235]], sq, 0), ring, 'gloss', { ao: 0 });
    for (let i = 0; i < 8 && !lite; i++) { const a = (i / 8) * PI * 2; k.add(box(0.05, 0.004, 0.022, 0), INK, 'matte', { x: Math.cos(a) * (r * 0.62), y: -deep + 0.036, z: Math.sin(a) * (r * 0.62), ry: -a + HPI, rx: 0, ao: 0 }); }
    if (cap === 'moon') k.add(lathe([[r * 0.5, -deep + 0.045], [r * 0.47, -deep + 0.075], [r * 0.36, -deep + 0.1], [r * 0.2, -deep + 0.114], [0, -deep + 0.118]], sq, 0, { smooth: true }), CHR, 'chrome', { ao: 0 });
    else { k.add(cyl(r * 0.3, r * 0.24, 0.05, 12, 0.012), CHR, 'chrome', { y: -deep + 0.06, ao: 0 }); for (let i = 0; i < 5 && !lean(); i++) { const a = (i / 5) * PI * 2; k.add(cyl(0.014, 0.014, 0.02, 5, 0), CHR, 'metal', { x: Math.cos(a) * r * 0.4, y: -deep + 0.052, z: Math.sin(a) * r * 0.4, ao: 0 }); } }
  });
}
/** 圆头灯：镀铬灯圈 + 反光碗 + 凸玻璃。先 k.at(mount(…)) 到位，局部 +Z 朝前 */
export function headlamp(k, r = 0.15, { ringCol = CHR, glow = 'glow', color = '#fff0c4' } = {}) {
  k.add(lathe([[r * 1.24, -0.05], [r * 1.26, 0.012], [r * 1.16, 0.04], [r * 1.02, 0.034], [r * 0.98, 0.0]], sg(22), 0.004, { smooth: true }), ringCol, 'chrome', { rx: HPI, ao: 0 });
  k.add(lathe([[r, 0.004], [r * 0.8, 0.022], [r * 0.58, 0.033]], sg(20), 0, { smooth: true }), '#f2c98a', [0.12, 0, 0.42], { rx: HPI, ao: 0 }); k.add(lathe([[r * 0.58, 0.033], [r * 0.3, 0.042], [0, 0.045]], sg(16), 0, { smooth: true }), color, glow, { rx: HPI, ao: 0 });
  if (!bare()) for (const x of [-0.46, 0, 0.46]) k.add(box(r * 0.045, r * 1.9 * Math.sqrt(1 - x * x), 0.012, 0.003), ringCol, 'chrome', { x: x * r, z: 0.05 - Math.abs(x) * 0.02, ao: 0 }); // 三道镀铬护条
}
/** 圆柱小灯（转向、示宽、尾灯），局部 +Z 朝前 */
export function lampDot(k, r, color, surf, { ring = CHR, h = 0.05 } = {}) {
  k.add(lathe(bare() && r < 0.05 ? [[r * 1.24, -0.01], [r, h * 0.42]] : [[r * 1.22, -0.03], [r * 1.22, h * 0.35], [r * 1.0, h * 0.42]], sg(16), 0.004), ring, 'chrome', { rx: HPI, ao: 0 });
  k.add(lathe(bare() && r < 0.05 ? [[r, h * 0.2], [r * 0.8, h * 0.85], [0, h]] : [[r, h * 0.2], [r * 0.92, h * 0.75], [r * 0.6, h * 0.95], [0, h]], sg(14), 0, { smooth: true }), color, surf, { rx: HPI, ao: 0 });
}
