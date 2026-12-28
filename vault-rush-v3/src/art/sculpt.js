// 曲面工具：先定义一张曲面（放样体 / 椭球），再在上面铺颜色分区、贴花、缝线、滚边，所有细节都严丝合缝贴着曲面走。
// 约定：a 是绕 Y 轴的角度，0 = 正前方(+Z)，正 = +X（角色左侧）；v 从下(0)到上(1)。
import * as THREE from 'three';
import { fromTris, tube, detail, arcN, segN } from './kit.js';

const PI = Math.PI, _p = new THREE.Vector3(), _q = new THREE.Vector3(), _r = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3();
const spow = (x, e) => (e === 1 ? x : Math.sign(x) * Math.abs(x) ** e), EMPTY = () => fromTris([], [], []); // 省掉的零件

class Surface {
  /** 曲面上一点，沿法线抬高 h */
  at(a, v, h = 0, out = new THREE.Vector3()) { this.raw(a, v, out); if (h) out.addScaledVector(this.normal(a, v, _n), h); return out; }
  normal(a, v, out = new THREE.Vector3()) {
    const da = 0.01, dv = 0.004, vv = Math.min(0.996, Math.max(0.004, v));
    this.raw(a + da, vv, _p); this.raw(a - da, vv, _q); this.raw(a, vv + dv, _r); this.raw(a, vv - dv, _s);
    return out.subVectors(_r, _s).cross(_p.sub(_q)).normalize().negate();
  }
  /** 高度 y 对应的 v（要求从下到上单调） */
  vy(y) { let lo = 0, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; this.raw(0, m, _p); _p.y < y ? (lo = m) : (hi = m); } return (lo + hi) / 2; }
}
/** 放样体。rows 从下到上 [y, rx, rz, cx, cz, e]，e 为截面方圆度（2 圆，3 接近圆角方）。warp(a, v)→半径倍率，用来做褶皱 */
export class Loft extends Surface {
  constructor(rows, warp = null) { super(); this.R = rows.map((r) => [r[0], r[1], r[2] ?? r[1], r[3] || 0, r[4] || 0, r[5] || 2]); this.n = rows.length - 1; this.warp = warp; this.C = new Map(); this.S = null; this._v = -1; this.rad = Math.max(...this.R.map((r) => Math.max(r[1], r[2]))); }
  sec(v) {
    if (v === this._v) return this.S; this._v = v; const hit = this.C.get(v); if (hit) return (this.S = hit); // 同一层会被反复查，记下来
    const S = (this.S = new Float64Array(6)); this.C.set(v, S);
    const R = this.R, x = Math.min(1, Math.max(0, v)) * this.n, i = Math.min(this.n - 1, Math.floor(x)), t = x - i, t2 = t * t, t3 = t2 * t;
    for (let j = 0; j < 6; j++) { // 单调三次插值：不会鼓包
      const p1 = R[i][j], p2 = R[i + 1][j], d = p2 - p1, d0 = i > 0 ? p1 - R[i - 1][j] : d, d2 = i + 2 <= this.n ? R[i + 2][j] - p2 : d;
      const lim = (m, a, b) => (a * b <= 0 ? 0 : Math.sign(m) * Math.min(Math.abs(m), 3 * Math.min(Math.abs(a), Math.abs(b))));
      const m1 = lim((d0 + d) / 2, d0, d), m2 = lim((d + d2) / 2, d, d2);
      S[j] = (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2 + (t3 - t2) * m2;
    }
    return S;
  }
  normal(a, v, out = new THREE.Vector3()) { // 没有褶皱时少算几次幂
    if (this.warp) return super.normal(a, v, out);
    const vv = Math.min(0.996, Math.max(0.004, v)), s = this.sec(vv), e = 2 / s[5], u = this.sec(vv + 0.004), d = this.sec(vv - 0.004), sn = spow(Math.sin(a), e), cs = spow(Math.cos(a), e);
    const ax = s[1] * (spow(Math.sin(a + 0.01), e) - spow(Math.sin(a - 0.01), e)), az = s[2] * (spow(Math.cos(a + 0.01), e) - spow(Math.cos(a - 0.01), e)), vx = u[3] - d[3] + (u[1] - d[1]) * sn, vy = u[0] - d[0], vz = u[4] - d[4] + (u[2] - d[2]) * cs;
    return out.set(-vy * az, vx * az - vz * ax, vy * ax).normalize();
  }
  raw(a, v, out) { const s = this.sec(v), k = this.warp ? this.warp(a, v) : 1, e = 2 / s[5]; return out.set(s[3] + s[1] * k * spow(Math.sin(a), e), s[0], s[4] + s[2] * k * spow(Math.cos(a), e)); }
}
/** 椭球（可方可圆）。e 水平截面方圆度，ev 竖向；mod(p) 再捏一把。side=true 时两极在左右两侧（a：0 前，-π/2 头顶，±π 后；v：右→左），适合做从额头绕到后脑的条纹 */
export class Ball extends Surface {
  constructor(rx, ry, rz, { x = 0, y = 0, z = 0, e = 2, ev = 2, mod = null, side = false } = {}) { super(); Object.assign(this, { rx, ry, rz, x, y, z, e: 2 / e, ev: 2 / ev, mod, side, rad: Math.max(side ? ry : rx, rz), rv: Math.max(rx, ry, rz) }); }
  raw(a, v, out) {
    const t = v * PI, r = spow(Math.sin(t), this.ev);
    if (this.side) out.set(-this.rx * spow(Math.cos(t), this.ev), -this.ry * r * spow(Math.sin(a), this.e), this.rz * r * spow(Math.cos(a), this.e)); else out.set(this.rx * r * spow(Math.sin(a), this.e), -this.ry * spow(Math.cos(t), this.ev), this.rz * r * spow(Math.cos(a), this.e));
    this.mod?.(out); out.x += this.x; out.y += this.y; out.z += this.z; return out;
  }
  /** 仰角 → v */
  static el(el) { return el / PI + 0.5; }
}

const lines = (a, b, n, extra) => { // 均匀网格线 + 必须对齐的分界线
  const st = (b - a) / n, o = extra.filter((x) => x > a + 1e-4 && x < b - 1e-4); const hard = [a, b, ...o];
  for (let i = 1; i < n; i++) { const x = a + st * i; if (hard.every((h) => Math.abs(h - x) > st * 0.42)) o.push(x); }
  return [...new Set([a, b, ...o])].sort((p, q) => p - q);
};
/**
 * 把曲面铺成网格并按分区上色，加进 Kit。
 * zones: [{ a:[起,止], v:[下,上], c 颜色, s 表面, both 左右各一, h 抬高 }]，后写的盖住先写的；c 为 null 表示挖空
 */
export function skin(k, S, color, surf, { na = 16, nv = 10, a0 = -PI, a1 = PI, v0 = 0, v1 = 1, zones = [], h = 0, ...o } = {}) {
  const Z = zones.flatMap((z) => (z.both ? [z, { ...z, a: [-z.a[1], -z.a[0]] }] : [z])).map((z) => ({ a: [-9, 9], v: [-1, 2], ...z }));
  const fa = (a1 - a0) / (2 * PI), n0 = Math.max(fa > 0.99 ? 5 : 2, Math.ceil(arcN(S.rad, Math.round(na / fa), 5) * fa)), m0 = S.rv ? Math.max(1, Math.min(nv, Math.ceil((arcN(S.rv, 64, 6) / 2) * (v1 - v0)))) : segN(nv, Math.min(nv, 3));
  const A = lines(a0, a1, detail.e ? n0 : Math.max(6, na), Z.flatMap((z) => z.a)), V = lines(v0, v1, detail.e ? m0 : nv, Z.flatMap((z) => z.v)), groups = new Map();
  const cache = new Map(), vert = (i, j) => { const key = i * 4096 + j; let c = cache.get(key); if (!c) { const n = S.normal(A[i], V[j]), p = S.raw(A[i], V[j], new THREE.Vector3()); if (h) p.addScaledVector(n, h); cache.set(key, (c = [p, n])); } return c; };
  for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < A.length - 1; i++) {
    const am = (A[i] + A[i + 1]) / 2, vm = (V[j] + V[j + 1]) / 2; let g = -1; for (let z = 0; z < Z.length; z++) { const q = Z[z]; if (am > q.a[0] && am < q.a[1] && vm > q.v[0] && vm < q.v[1]) g = z; }
    if (g >= 0 && Z[g].c === null) continue; const key = g < 0 ? '-' : Z[g].c + '|' + (Z[g].s || surf);
    let G = groups.get(key); if (!G) groups.set(key, (G = { c: g < 0 ? color : Z[g].c, s: g < 0 ? surf : Z[g].s || surf, id: new Map(), pos: [], nor: [], tri: [] }));
    const id = (ii, jj) => { const q = ii * 4096 + jj; let r = G.id.get(q); if (r === undefined) { const [p, n] = vert(ii, jj); r = G.pos.length / 3; G.id.set(q, r); G.pos.push(p.x, p.y, p.z); G.nor.push(n.x, n.y, n.z); } return r; };
    const p = id(i, j), q = id(i + 1, j), r = id(i + 1, j + 1), s = id(i, j + 1); G.tri.push([p, q, r], [p, r, s]);
  }
  for (const G of groups.values()) k.add(fromTris(G.pos, G.nor, G.tri), G.c, G.s, o);
  return k;
}
// 局部米制坐标 → 曲面参数
const frame = (S, a, v, da = 0.02) => { const dv = 0.01; const ka = da / S.raw(a + da / 2, v, _p).distanceTo(S.raw(a - da / 2, v, _q)), kv = dv / S.raw(a, v + dv / 2, _p).distanceTo(S.raw(a, v - dv / 2, _q)); return [ka, kv]; };
/**
 * da：量横向比例用的角宽。方圆截面的正前 / 正后方参数很挤，贴大块要给 0.3 左右，否则会被压窄
 * 贴花 / 凸起的小块：outline 是以 (a, v) 为中心、单位米的星形轮廓（ox oy 再偏移几米）。t 厚度，dome 中间鼓起的高度，rot 旋转，h 起始高度
 */
export function decal(S, a, v, outline, { t = 0.006, dome = 0, rot = 0, h = 0, sx = 1, sy = 1, ox = 0, oy = 0, da, rings = dome ? [0.55, 0.92] : [0.93] } = {}) {
  if (detail.lite > 2) return EMPTY(); const lite = detail.lite > 0;
  const [ka, kv] = frame(S, a, v, da), c = Math.cos(rot), s = Math.sin(rot), O = outline.map(([x, y]) => [(x * sx * c - y * sy * s) * ka, (x * sx * s + y * sy * c) * kv]), N = O.length; a += ox * ka; v += oy * kv;
  const pos = [], nor = [], tri = [], P = (q, f, hh) => S.at(a + q[0] * f, v + q[1] * f, hh), o0 = P([0, 0], 0, 0), dir = O.map((q) => P(q, 1, 0).sub(o0).normalize());
  const push = (p, n) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); return pos.length / 3 - 1; }, R = Math.max(...outline.map(([x, y]) => Math.hypot(x * sx, y * sy))); if (lite) rings = R > (detail.lite > 1 ? 0.085 : 0.06) ? [0.62] : [];
  const mid = push(P([0, 0], 0, h + t + dome), S.normal(a, v)); let prev = null;
  const ringAt = (f, hh, tilt) => O.map((q, i) => { const n = S.normal(a + q[0] * f, v + q[1] * f).addScaledVector(dir[i], tilt).normalize(); return push(P(q, f, hh), n); });
  const link = (r0, r1) => { for (let i = 0; i < N; i++) { const j = (i + 1) % N; tri.push([r0[i], r1[i], r1[j]], [r0[i], r1[j], r0[j]]); } };
  for (const f of rings) { const r = ringAt(f, h + t + dome * (1 - f * f), (dome * 2 * f) / (R * 0.8)); if (prev) link(prev, r); else for (let i = 0; i < N; i++) tri.push([mid, r[i], r[(i + 1) % N]]); prev = r; }
  if (lite) { const r = ringAt(1, h + t, dome ? 0.5 : 0.15); if (prev) link(prev, r); else for (let i = 0; i < N; i++) tri.push([mid, r[i], r[(i + 1) % N]]); if (t > 0.0015 + detail.e * 0.6) link(r, ringAt(1, h - 0.003, 4)); }
  else if (t > 0.0015) { const e = ringAt(1, h + t * 0.55, 1.2); link(prev, e); link(e, ringAt(1, h - 0.003, 5)); } else link(prev, ringAt(1, h + t, dome ? 0.6 : 0));
  return fromTris(pos, nor, tri);
}
/** 小圆珠：朝 +Z 的六棱半球，只有 n 个三角，靠法线显圆 */
export const stud = (r, n = 6) => { const p = [0, 0, r * 0.8], q = [0, 0, 1], t = []; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, c = Math.cos(a), s = Math.sin(a); p.push(c * r, s * r, 0); q.push(c * 0.95, s * 0.95, 0.3); t.push([0, i + 1, ((i + 1) % n) + 1]); } return fromTris(p, q, t); };
export const ellipse = (rx, ry, n = 14) => Array.from({ length: (n = arcN(Math.max(rx, ry), n, 5)) }, (_, i) => { const a = (i / n) * PI * 2; return [Math.cos(a) * rx, Math.sin(a) * ry]; });
/** 水滴 / 杏仁形：一头或两头收尖。p 尖锐度 0~1，两端可不同 */
export const almond = (rx, ry, p0 = 0.6, p1 = 0.6, n = 18) => Array.from({ length: (n = 2 * Math.ceil(arcN(rx * 1.5, n, 6) / 2)) }, (_, i) => { const a = (i / n) * PI * 2, c = Math.cos(a), s = Math.sin(a), p = c > 0 ? p1 : p0; return [c * rx, s * ry * (1 - p * Math.abs(c) ** 1.6)]; });
/** 圆角矩形（星形轮廓版，点数少） */
export const pad = (w, h, r = Math.min(w, h) * 0.3, n = 2) => { const o = []; if (detail.e) n = Math.min(n, Math.max(1, Math.round(arcN(r, 12, 4) / 4))); for (const [cx, cy, q] of [[w / 2 - r, h / 2 - r, 0], [r - w / 2, h / 2 - r, 1], [r - w / 2, r - h / 2, 2], [w / 2 - r, r - h / 2, 3]]) for (let i = 0; i <= n; i++) { const a = ((q + i / n) * PI) / 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; };
/** 贴着曲面走的细管：滚边、绳子、嘴线。path [[a,v]…] */
export const pipe = (S, path, r = 0.006, { h = 0, seg = path.length * 2, rad = 5, closed = false } = {}) => detail.lite > 2 || r < detail.e * 0.55 ? EMPTY() : tube(path.map(([a, v]) => S.at(a, v, h).toArray()), r, seg, rad, closed);
/** 滚边的直接扫掠版：分段和蒙皮网格对齐，低面数时也不会忽隐忽现 */
function band(S, v, r, h, a0, a1, n, rad, full) {
  const pos = [], nor = [], tri = [], P = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), m = full ? n : n + 1;
  for (let i = 0; i < m; i++) {
    const a = a0 + ((a1 - a0) * i) / n; S.at(a, v, h, P); S.raw(a + 0.02, v, T); S.raw(a - 0.02, v, _s); S.normal(a, v, N); T.sub(_s.copy(S.raw(a - 0.02, v, _s))).cross(N).normalize();
    for (let j = 0; j < rad; j++) { const w = (j / rad) * PI * 2, c = Math.cos(w), s = Math.sin(w), x = N.x * c + T.x * s, y = N.y * c + T.y * s, z = N.z * c + T.z * s; pos.push(P.x + x * r, P.y + y * r, P.z + z * r); nor.push(x, y, z); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < rad; j++) { const p = i * rad, q = ((i + 1) % m) * rad, k = (j + 1) % rad; tri.push([p + j, q + j, q + k], [p + j, q + k, p + k]); }
  return fromTris(pos, nor, tri);
}
/** 一圈滚边：从 a0 到 a1 的水平线 */
export const hoop = (S, v, r, { h = 0, a0 = -PI, a1 = PI, n = 16, rad = 5 } = {}) => { const full = a1 - a0 > 6.2; if (detail.lite > 2 || r < detail.e * 0.55) return EMPTY(); if (detail.e) return band(S, v, r, h, a0, a1, Math.max(full ? 6 : 2, Math.ceil(arcN(S.rad, full ? Math.max(n, 26) : 64, 6) * (a1 - a0) / (2 * PI))), arcN(r, rad), full); return pipe(S, Array.from({ length: full ? n : n + 1 }, (_, i) => [a0 + ((a1 - a0) * i) / n, v]), r, { h, seg: n, rad, closed: full }); };
/** 缝线：沿路径等距排开的小短线（每针 2 个三角） */
export function stitch(S, path, n, { len = 0.55, w = 0.0045, h = 0.003 } = {}) {
  if (detail.lite > 1) return EMPTY();
  const pts = path.map(([a, v]) => S.at(a, v, h)), seg = []; let L = 0; for (let i = 1; i < pts.length; i++) { const d = pts[i].distanceTo(pts[i - 1]); seg.push([L, d]); L += d; }
  const par = (s) => { let i = 0; while (i < seg.length - 1 && s > seg[i][0] + seg[i][1]) i++; const t = (s - seg[i][0]) / (seg[i][1] || 1), p = path[i], q = path[i + 1]; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
  const pos = [], nor = [], tri = [], x = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const s0 = ((i + 0.5 - len / 2) / n) * L, s1 = ((i + 0.5 + len / 2) / n) * L, A = par(s0), B = par(s1), p = S.at(A[0], A[1], h), q = S.at(B[0], B[1], h), nn = S.normal(A[0], A[1]); x.subVectors(q, p).cross(nn).normalize().multiplyScalar(w / 2); const b = pos.length / 3;
    for (const [e, sg] of [[p, 1], [q, 1], [q, -1], [p, -1]]) { pos.push(e.x + x.x * sg, e.y + x.y * sg, e.z + x.z * sg); nor.push(nn.x, nn.y, nn.z); } tri.push([b, b + 1, b + 2], [b, b + 2, b + 3]);
  }
  return fromTris(pos, nor, tri);
}
/** 首尾相接的折线路径细分（保证长线段也贴着曲面） */
export const path = (...pts) => { const o = []; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 4; j++) o.push([pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * j) / 4, pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * j) / 4]); o.push(pts[pts.length - 1]); return o; };
