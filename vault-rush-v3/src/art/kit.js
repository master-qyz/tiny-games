// 建模工具箱：带倒角（面加权法线）的低面数几何体 + 顶点色合并器。
// 约定：几何体以自身中心为原点；Kit.add 时再摆放、上色、指定表面。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toyMat } from './materials.js';
import { KIND } from './toyShader.js';
import { SHELL_ROUGH } from '../data/tune/face.js';

/**
 * 表面：[粗糙度, 金属度, 自发光 | 负数 = 类别（见 toyShader.js 的 KIND）]
 * matte 哑光漆 / satin 半光塑料 / gloss 亮漆 / paint 烤漆（后两种自动带清漆层） / vinyl 搪胶 / fabric cloth 布 / knit 粗针织 / velvet 丝绒 / fur 植绒
 * leather 皮革 / rubber 橡胶 / wood 木头（纹路自动沿零件最长边） / polished 上过漆的木头 / brass gold chrome metal brushed 金属 / gem 切面宝石（几何体要用平直法线）
 */
export const SURF = {
  smooth: [SHELL_ROUGH, 0, -KIND.smooth], matte: [0.86, 0, 0], satin: [0.58, 0, 0], gloss: [0.3, 0, 0], paint: [0.22, 0, 0], rubber: [0.82, 0, -KIND.rubber], cloth: [1, 0, -KIND.cloth],
  fabric: [0.92, 0, -KIND.cloth], knit: [1, 0, -KIND.fur], fur: [0.95, 0, -KIND.fur], velvet: [0.96, 0, -KIND.velvet], vinyl: [0.46, 0, -KIND.vinyl], leather: [0.5, 0, -KIND.leather],
  wood: [0.68, 0, -KIND.woodX], polished: [0.33, 0, -KIND.woodX], gem: [0.05, 0, -KIND.gem],
  metal: [0.36, 1, 0], brushed: [0.5, 1, 0], chrome: [0.12, 1, 0], gold: [0.23, 1, 0], brass: [0.34, 1, 0], glassy: [0.06, 0, 0],
  lit: [0.6, 0, 0.45], warm: [0.6, 0, 0.9], glow: [0.6, 0, 1.7], hot: [0.6, 0, 3],
};

/**
 * 角色建模的细分控制（只在 buildCharacter 里临时改）：e 允许的弦高误差（米，0 = 不限），圆的段数按半径自动够用就好；k 长度方向的细分倍率；
 * lite 0 全要 / 1 小盒子不倒角、贴花少一圈 / 2 连缝线也省 / 3 投影替身：只留大块
 */
export const detail = { e: 0, k: 1, lite: 0 };
/** 半径 r 的整圆要几段：请求 n 段，按允许误差封顶，至少 lo 段 */
export const arcN = (r, n, lo = 3) => (detail.e ? Math.min(n, Math.max(lo, Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - detail.e / Math.max(r, 1e-4)))))) : n);
/** 五官、镜片这些盯着看的地方：允许误差收紧一半多 */
export const fine = (fn) => { const e = detail.e; detail.e = e * 0.4; try { return fn(); } finally { detail.e = e; } };
/** 临时换一档细分去建一组零件 */
export const withDetail = (d, fn) => { const o = { ...detail }; Object.assign(detail, d); try { return fn(); } finally { Object.assign(detail, o); } };
export const segN = (n, lo = 2) => Math.min(n, Math.max(lo, Math.round(n * detail.k)));

// ---------------------------------------------------------------- 几何体
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
export function fromTris(pos, nor, tris) {
  // 按顶点法线修正绕序
  const idx = [];
  for (const [i, j, k] of tris) {
    const a = i * 3, b = j * 3, c = k * 3, x = pos[a], y = pos[a + 1], z = pos[a + 2], ux = pos[b] - x, uy = pos[b + 1] - y, uz = pos[b + 2] - z, vx = pos[c] - x, vy = pos[c + 1] - y, vz = pos[c + 2] - z;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-14) continue;
    const d = nx * (nor[a] + nor[b] + nor[c]) + ny * (nor[a + 1] + nor[b + 1] + nor[c + 1]) + nz * (nor[a + 2] + nor[b + 2] + nor[c + 2]);
    d < 0 ? idx.push(i, k, j) : idx.push(i, j, k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
const FACES = [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]]; // +x -x +y -y +z -z
/** 任意凸六面体 + 倒角。corners[i]：bit0=x bit1=y bit2=z。puff>0 让平面法线外张，金属面上会出现渐变反光 */
export function hexa(corners, b = 0.02, puff = 0) {
  if (b < detail.e * 2.5) b = 0;
  const C = corners.map((c) => new THREE.Vector3(...c));
  const pos = [], nor = [], tris = [], vid = {};
  FACES.forEach((f, fi) => {
    const n = new THREE.Vector3().subVectors(C[f[2]], C[f[0]]).cross(new THREE.Vector3().subVectors(C[f[3]], C[f[1]])).normalize();
    const mid = puff ? C[f[0]].clone().add(C[f[1]]).add(C[f[2]]).add(C[f[3]]).multiplyScalar(0.25) : null;
    f.forEach((c, i) => {
      const p = C[c], e1 = _a.subVectors(C[f[(i + 1) % 4]], p), l1 = e1.length(), e2 = _b.subVectors(C[f[(i + 3) % 4]], p), l2 = e2.length();
      const q = p.clone().addScaledVector(e1, Math.min(b, l1 * 0.49) / (l1 || 1)).addScaledVector(e2, Math.min(b, l2 * 0.49) / (l2 || 1));
      vid[fi + '_' + c] = pos.length / 3; pos.push(q.x, q.y, q.z);
      if (puff) { const m = q.clone().sub(mid); m.multiplyScalar(puff / (m.length() || 1)).add(n).normalize(); nor.push(m.x, m.y, m.z); } else nor.push(n.x, n.y, n.z);
    });
    const v = f.map((c) => vid[fi + '_' + c]); tris.push([v[0], v[1], v[2]], [v[0], v[2], v[3]]);
  });
  if (b > 0) {
    const edges = new Map(), cor = Array.from({ length: 8 }, () => []);
    FACES.forEach((f, fi) => f.forEach((c, i) => {
      const d = f[(i + 1) % 4], k = Math.min(c, d) + '_' + Math.max(c, d);
      (edges.get(k) || edges.set(k, []).get(k)).push(fi); cor[c].push(fi);
    }));
    for (const [k, [fa, fb]] of edges) { const [c, d] = k.split('_'), v = [vid[fa + '_' + c], vid[fa + '_' + d], vid[fb + '_' + d], vid[fb + '_' + c]]; tris.push([v[0], v[1], v[2]], [v[0], v[2], v[3]]); }
    cor.forEach((fs, c) => tris.push(fs.map((f) => vid[f + '_' + c])));
  }
  return fromTris(pos, nor, tris);
}
/** 倒角盒，44 三角 */
export const box = (w, h, d, b = Math.min(w, h, d) * 0.16) => taper(w, h, d, w, d, b);
/** 上小下大（或相反）的倒角台体，可让顶面偏移 */
export function taper(w, h, d, tw, td, b = Math.min(w, h, d) * 0.16, ox = 0, oz = 0, puff = 0) {
  const c = [];
  for (let i = 0; i < 8; i++) { const top = i & 2, W = top ? tw : w, D = top ? td : d; c.push([(i & 1 ? 0.5 : -0.5) * W + (top ? ox : 0), top ? h / 2 : -h / 2, (i & 4 ? 0.5 : -0.5) * D + (top ? oz : 0)]); }
  return hexa(c, b, puff);
}
/** 全圆角软盒（角色躯干、枕头状物体） */
export const soft = (w, h, d, r, seg = 2) => { if (detail.lite > 1 || (detail.lite && Math.max(w, h, d) < 0.17)) return taper(w, h, d, w, d, r * 0.75, 0, 0, 0.4); const g = new RoundedBoxGeometry(w, h, d, detail.lite ? 1 : seg, r); g.deleteAttribute('uv'); return g; };

/** 回转体：pts=[[r,y]...] 从下往上，逐段法线恒定、拐角自动倒角 b。closed=true 时首尾相连（圆环） */
export function lathe(pts, seg = 16, b = 0.01, { closed = false, arc = Math.PI * 2, smooth = false } = {}) {
  const P = pts.map((p) => new THREE.Vector2(...p)), N = P.length, segs = []; if (detail.e) { seg = Math.max(3, Math.ceil((arcN(Math.max(...pts.map((p) => p[0])), Math.ceil(seg / (arc / Math.PI / 2)), 6) * arc) / Math.PI / 2)); if (b < detail.e * 2.5) b = 0; }
  for (let i = 0; i < (closed ? N : N - 1); i++) {
    const p = P[i], q = P[(i + 1) % N], d = q.clone().sub(p), l = d.length(); if (l < 1e-6) continue; d.divideScalar(l);
    segs.push({ p, q, d, l, n: new THREE.Vector2(d.y, -d.x) });
  }
  const ring = []; // [r,y,nr,ny]
  const M = segs.length;
  segs.forEach((s, i) => {
    const ba = (closed || i > 0) && s.p.x > 1e-6 ? Math.min(b, s.l * 0.45) : 0, bb = (closed || i < M - 1) && s.q.x > 1e-6 ? Math.min(b, s.l * 0.45) : 0;
    let n0 = s.n, n1 = s.n;
    if (smooth) { const a = segs[(i - 1 + M) % M], c = segs[(i + 1) % M]; if (closed || i > 0) n0 = s.n.clone().add(a.n).normalize(); if (closed || i < M - 1) n1 = s.n.clone().add(c.n).normalize(); }
    ring.push([s.p.x + s.d.x * ba, s.p.y + s.d.y * ba, n0.x, n0.y], [s.q.x - s.d.x * bb, s.q.y - s.d.y * bb, n1.x, n1.y]);
  });
  const pos = [], nor = [], tris = [], R = ring.length;
  for (let j = 0; j <= seg; j++) { const a = (j / seg) * arc, c = Math.cos(a), s = Math.sin(a); for (const [r, y, nr, ny] of ring) { pos.push(r * s, y, r * c); nor.push(nr * s, ny, nr * c); } }
  for (let j = 0; j < seg; j++) for (let i = 0; i < (closed ? R : R - 1); i++) {
    const i2 = (i + 1) % R, a = j * R + i, d = j * R + i2, e = (j + 1) * R + i, f = (j + 1) * R + i2;
    tris.push([a, e, d], [e, f, d]);
  }
  return fromTris(pos, nor, tris);
}
/** 倒角圆柱（Y 轴）。r2 为顶半径 */
export const cyl = (r1, r2, h, seg = 16, b = Math.min(r1 || r2, h) * 0.14) => lathe([[0, -h / 2], [r1, -h / 2], [r2, h / 2], [0, h / 2]], seg, b);
/** 圆环/管（Y 轴） */
export const ring = (ro, ri, h, seg = 20, b = 0.01) => lathe([[ri, -h / 2], [ro, -h / 2], [ro, h / 2], [ri, h / 2]], seg, b, { closed: true });
export const sphere = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, (w = arcN(r, w, 5)), detail.e ? Math.min(h, Math.max(3, Math.ceil(w * 0.6))) : h);
export const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
export const capsule = (r, len, cap = 4, rad = 10, hs = 1) => new THREE.CapsuleGeometry(r, len, detail.e ? Math.min(cap, Math.max(1, Math.round(arcN(r, rad, 5) / 4))) : cap, arcN(r, rad, 5), segN(hs, 1));
export const torus = (R, r, rs = 8, ts = 20, arc) => new THREE.TorusGeometry(R, r, arcN(r, rs), detail.e ? Math.min(ts, Math.max(4, Math.ceil((arcN(R, 64, 7) * (arc ?? Math.PI * 2)) / Math.PI / 2))) : ts, arc);
export function tube(pts, r, seg = 12, rad = 7, closed = false) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), n = segN(Math.round(seg)); if (detail.e) c.arcLengthDivisions = n * 3; // 默认量 200 次弧长，太奢侈
  return new THREE.TubeGeometry(c, n, r, arcN(r, rad), closed);
}
/** 逐渐变细的管子（牛角、尾巴）：半径 r0 → r1 */
export function horn(pts, r0, r1, seg = 10, rad = 7) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, seg, 1, rad), P = g.attributes.position, v = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { c.getPointAt(i / seg, m); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; v.fromBufferAttribute(P, k).sub(m).multiplyScalar(r0 + (r1 - r0) * (i / seg)).add(m); P.setXYZ(k, v.x, v.y, v.z); } }
  return g;
}
/** XY 平面轮廓（逆时针）沿 Z 挤出，前后缘倒角；夹角小于 crease 的侧边做平滑 */
export function extrude(pts, depth, b = 0.03, { crease = 0.7, back = true } = {}) {
  if (detail.lite && b < detail.e * 2.5) b = 0;
  let P = pts.map((p) => new THREE.Vector2(p[0], p[1]));
  if (THREE.ShapeUtils.isClockWise(P)) P = P.reverse();
  const N = P.length, en = P.map((p, i) => { const q = P[(i + 1) % N]; return new THREE.Vector2(q.y - p.y, p.x - q.x).normalize(); });
  const inset = P.map((p, i) => { // 角平分线内缩
    const a = en[(i - 1 + N) % N], c = en[i], m = a.clone().add(c); const k = m.lengthSq() < 0.05 ? 1 : 2 / m.lengthSq();
    return p.clone().addScaledVector(m, -b * Math.min(k, 2.2) * 0.5 * (m.lengthSq() < 0.05 ? 0 : 1));
  });
  const pos = [], nor = [], tris = [], push = (x, y, z, nx, ny, nz) => { pos.push(x, y, z); nor.push(nx, ny, nz); return pos.length / 3 - 1; };
  const cap = THREE.ShapeUtils.triangulateShape(inset, []), z = depth / 2;
  const f = inset.map((p) => push(p.x, p.y, z, 0, 0, 1)), k = back ? inset.map((p) => push(p.x, p.y, -z, 0, 0, -1)) : null;
  for (const [i, j, l] of cap) { tris.push([f[i], f[j], f[l]]); if (k) tris.push([k[i], k[j], k[l]]); }
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, n = en[i], np = en[(i - 1 + N) % N], nn = en[j];
    const n0 = n.dot(np) > Math.cos(crease) ? n.clone().add(np).normalize() : n, n1 = n.dot(nn) > Math.cos(crease) ? n.clone().add(nn).normalize() : n;
    const zz = z - b;
    const a = push(P[i].x, P[i].y, zz, n0.x, n0.y, 0), c = push(P[j].x, P[j].y, zz, n1.x, n1.y, 0), d = push(P[i].x, P[i].y, -zz, n0.x, n0.y, 0), e = push(P[j].x, P[j].y, -zz, n1.x, n1.y, 0);
    tris.push([a, c, e], [a, e, d], [f[i], f[j], c], [f[i], c, a]);
    if (k) tris.push([k[i], k[j], e], [k[i], e, d]);
  }
  return fromTris(pos, nor, tris);
}
/** 圆角矩形 / 圆弧等轮廓点 */
export function rrect(w, h, r, n = 3) {
  if (detail.e) n = Math.min(n, Math.max(1, Math.round(arcN(r, 16, 4) / 4)));
  const o = [];
  for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]])
    for (let i = 0; i <= n; i++) { const a = (a0 + i / n) * Math.PI / 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return o;
}
export const arcPts = (cx, cy, r, a0, a1, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * (i / n); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
export const starPts = (R, r, n = 5, rot = Math.PI / 2) => Array.from({ length: n * 2 }, (_, i) => { const a = rot + (i * Math.PI) / n, k = i & 1 ? r : R; return [Math.cos(a) * k, Math.sin(a) * k]; });
export const quad = (w, h) => new THREE.PlaneGeometry(w, h);
/** 逐点变形并重算法线 */
export function deform(g, fn, renormal = true) {
  if (renormal) { if (g.attributes.uv) g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4); } // 焊接接缝，保证重算后仍然平滑
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, i); p.setXYZ(i, v.x, v.y, v.z); }
  if (renormal) g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- 合并器
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _nm = new THREE.Matrix3(), _m4 = new THREE.Matrix4(), _col = new THREE.Color(); let _w = new Float32Array(6000);
export const xform = (o = {}) => new THREE.Matrix4().compose(
  _p.set(o.x || 0, o.y || 0, o.z || 0),
  _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ')),
  _s.set((o.sx ?? 1) * (o.s ?? 1), (o.sy ?? 1) * (o.s ?? 1), (o.sz ?? 1) * (o.s ?? 1)));

export class Kit {
  /** ao: 自下而上的假环境光遮蔽强度 */
  constructor({ ao = 0.14 } = {}) { this.pos = []; this.nor = []; this.col = []; this.pbr = []; this.idx = []; this.si = null; this.sw = null; this.ao = ao; this.M = new THREE.Matrix4(); this.stack = []; }
  /** 在局部变换里摆一组零件 */
  at(o, fn) { this.stack.push(this.M.clone()); this.M.multiply(o.isMatrix4 ? o : xform(o)); fn(this); this.M.copy(this.stack.pop()); return this; }
  /** 左右镜像各来一次：fn(kit, side) side=±1 */
  both(fn) { fn(this, 1); fn(this, -1); return this; }
  /**
   * @param geo 几何体（会被消耗） @param color 颜色或 (x,y,z,nx,ny,nz)=>颜色
   * @param surf SURF 键名或 [r,m,e] @param o {x,y,z,rx,ry,rz,s,sx..., bone, ao, k(明度)}
   * bone: 数字，或 (x,y,z)=>[[骨骼,权重],[骨骼,权重]]（坐标为摆放后的模型空间）
   */
  add(geo, color = '#ffffff', surf = 'satin', o = {}) {
    const P = geo.attributes.position, n = P.count, sIn = Array.isArray(surf) ? surf : SURF[surf]; let s = sIn; if (!s) throw new Error('未知表面 ' + surf); if (!n) return this;
    const m = _m4.multiplyMatrices(this.M, xform(o)), E = m.elements, p = P.array, q = geo.attributes.normal.array, base = this.pos.length / 3, W = _w.length < n * 3 ? (_w = new Float32Array(n * 6)) : _w;
    if (P.isInterleavedBufferAttribute || P.itemSize !== 3) throw new Error('Kit 只收普通顶点');
    _nm.getNormalMatrix(m); const e = _nm.elements, fn = typeof color === 'function', ao = this.ao * (o.ao ?? (s[2] > 0 ? 0 : 1)), kk = o.k ?? 1;
    if (!fn) _col.set(color);
    let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < n * 3; i += 3) {
      const a = p[i], b = p[i + 1], c = p[i + 2], x = E[0] * a + E[4] * b + E[8] * c + E[12], y = E[1] * a + E[5] * b + E[9] * c + E[13], z = E[2] * a + E[6] * b + E[10] * c + E[14];
      W[i] = x; W[i + 1] = y; W[i + 2] = z; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    if (detail.lite > 2 && (x1 - x0 + 0.002) * (y1 - y0 + 0.002) * (z1 - z0 + 0.002) < 4e-4) { geo.dispose(); return this; } // 投影替身不要小零件
    if (s[2] === -KIND.woodX) { const X = x1 - x0, Y = y1 - y0, Z = z1 - z0; if (Y > X && Y > Z) s = [s[0], s[1], -KIND.woodY]; else if (Z > X) s = [s[0], s[1], -KIND.woodZ]; } // 木纹顺着最长边
    const hh = Math.max(1e-4, y1 - y0), bf = typeof o.bone === 'function', skinned = o.bone !== undefined || this.si; if (skinned) { this.si ||= []; this.sw ||= []; }
    for (let i = 0; i < n * 3; i += 3) {
      const a = q[i], b = q[i + 1], c = q[i + 2]; let nx = e[0] * a + e[3] * b + e[6] * c, ny = e[1] * a + e[4] * b + e[7] * c, nz = e[2] * a + e[5] * b + e[8] * c; const l = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l;
      const x = W[i], y = W[i + 1], z = W[i + 2]; if (fn) _col.set(color(x, y, z, nx, ny, nz));
      const d = kk * (1 - ao * (0.55 * (1 - (y - y0) / hh) + 0.45 * Math.max(0, -ny)));
      this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.col.push(_col.r * d, _col.g * d, _col.b * d); this.pbr.push(s[0], s[1], s[2]);
      if (skinned) { if (bf) { const w = o.bone(x, y, z); for (let k = 0; k < 4; k++) { this.si.push(w[k]?.[0] ?? 0); this.sw.push(w[k]?.[1] ?? 0); } } else { this.si.push(o.bone ?? 0, 0, 0, 0); this.sw.push(1, 0, 0, 0); } }
    }
    const flip = m.determinant() < 0, I = geo.index?.array, c = I ? I.length : n;
    for (let i = 0; i < c; i += 3) {
      const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, d = I ? I[i + 2] : i + 2;
      flip ? this.idx.push(base + a, base + d, base + b) : this.idx.push(base + a, base + b, base + d);
    }
    geo.dispose();
    return this;
  }
  get tris() { return this.idx.length / 3; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('pbr', new THREE.Float32BufferAttribute(this.pbr, 3));
    if (this.si) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); }
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
  mesh({ material = toyMat, cast = true, receive = true } = {}) { const m = new THREE.Mesh(this.geometry(), material); m.castShadow = cast; m.receiveShadow = receive; return m; }
}
export const setShadow = (o, cast = true, receive = true) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = receive; } }); return o; };

// ---------------------------------------------------------------- 几何缓存：同款物体反复生成时共享几何体
const geoCache = new Map();
/** 按 key 缓存合并后的几何体（标 shared，不被场景释放） */
export function cachedGeo(key, build) {
  let g = geoCache.get(key);
  if (!g) { const k = new Kit(); const r = build(k); g = (r instanceof THREE.BufferGeometry ? r : k.geometry()); g.userData.shared = true; geoCache.set(key, g); }
  else { geoCache.delete(key); geoCache.set(key, g); }
  return g;
}
/** 只在换场拆完旧景之后调用。由场景挑出已经没人用的一批，最久没用的先放。 */
export function trimGeos(idle, keep) {
  const keys = [...geoCache.keys()].filter(idle);
  for (let i = 0; i < keys.length - keep; i++) { const key = keys[i], g = geoCache.get(key); geoCache.delete(key); g.dispose(); }
}
/** 缓存几何体 + toyMat 的网格 */
export function cachedMesh(key, build, { material = toyMat, cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(cachedGeo(key, build), material); m.castShadow = cast; m.receiveShadow = receive; m.name = key; return m;
}
