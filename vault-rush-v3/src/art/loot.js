// 战利品模型。原点在底部中心，正面朝 +Z。
import * as THREE from 'three';
import { Kit, box, quad, taper, soft, cyl, ring, sphere, lathe, extrude, starPts, tube, torus, deform, cachedMesh, cachedGeo, hexa, withDetail } from './kit.js';
import { Loft, skin, decal, ellipse, pad, stitch, path, stud } from './sculpt.js';
import { cashMat, goldMat, wrapMat } from './materials.js';
import { toyTier } from './toyShader.js';
import { artMat } from './artworks.js';
import { statueCat, statueBull, TROPHIES } from './treasures.js';
import { atm } from './furniture.js';
import { nestBuild } from './special/mansion.js';
import { brick, junk } from './bricks.js';
export { cashMat, goldMat };

const mark = (g) => { g.userData.shared = true; return g; };
/** 顶点列表 → 几何体。V: [x,y,z,nx,ny,nz,u,v]… Q: 四边形/三角形下标 */
function build(V, Q) {
  const g = new THREE.BufferGeometry(), at = (o, n) => new THREE.Float32BufferAttribute(V.flatMap((v) => v.slice(o, o + n)), n), I = []; for (const q of Q) { I.push(q[0], q[1], q[2]); if (q.length > 3) I.push(q[0], q[2], q[3]); }
  g.setAttribute('position', at(0, 3)); g.setAttribute('normal', at(3, 3)); g.setAttribute('uv', at(6, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
// ---------------------------------------------------------------- 可实例化的两种
/**
 * 钞票捆：配 cashMat。0.34×0.12×0.18，底部中心为原点。
 * 纸被封条勒住，中间窄两头鼓；最上面一张错开一点、翘着角
 */
export const cashGeo = mark((() => {
  const V = [], Q = [], W = 0.17, D = 0.09, put = (...v) => V.push(v) - 1, quad = (a, b, c, d) => Q.push([a, b, c, d]);
  const top = (x) => 0.108 + 0.009 * Math.sin(Math.min(1, Math.abs(x) / 0.12) * 1.57) ** 2 - Math.max(0, Math.abs(x) - 0.13) * 0.16, X = [-W, -0.125, -0.044, 0.044, 0.125, W], n = X.length;
  const sl = (x) => (top(x + 0.004) - top(x - 0.004)) / 0.008;
  // 顶面 + 两条长侧面（纸层）
  const T = X.map((x) => [-1, 1].map((s) => put(x, top(x), s * D, -sl(x), 1, 0, (x + W) / (2 * W), s < 0 ? 1 : 0.5)));
  for (let i = 0; i < n - 1; i++) quad(T[i][0], T[i][1], T[i + 1][1], T[i + 1][0]);
  for (const s of [-1, 1]) { const S = X.map((x) => { const b = Math.abs(x) < 0.05 ? 0 : 0.003, u = ((x + W) / (2 * W)) * 0.7; return [put(x, 0.0015, s * D, 0, 0, s, u, 0), put(x, 0.06, s * (D + b), 0, 0, s, u, 0.25), put(x, top(x), s * D, 0, 0.25, s, u, 0.5)]; }); for (let i = 0; i < n - 1; i++) for (let j = 0; j < 2; j++) s > 0 ? quad(S[i][j], S[i + 1][j], S[i + 1][j + 1], S[i][j + 1]) : quad(S[i + 1][j], S[i][j], S[i][j + 1], S[i + 1][j + 1]); }
  // 两头
  for (const s of [-1, 1]) { const a = [put(s * W, 0.0015, s * D, s, 0, 0, 0, 0), put(s * W, 0.0015, -s * D, s, 0, 0, 0.37, 0), put(s * W, top(W), -s * D, s, 0.2, 0, 0.37, 0.5), put(s * W, top(W), s * D, s, 0.2, 0, 0, 0.5)]; quad(...a); }
  // 最上面那张：转一点、右上角卷起来
  const c = Math.cos(0.045), si = Math.sin(0.045), G = []; for (let i = 0; i < 5; i++) { const row = []; for (let j = 0; j < 3; j++) { const x = -W + (i / 4) * 2 * W, z = -D + j * D, k = Math.max(0, i / 4 - 0.55) * Math.max(0, 1 - j / 1.4), lift = k * k * 0.14; row.push(put(x * c - z * si, top(x) + 0.0025 + lift, x * si + z * c, -k * 0.9, 1, k * 0.8, i / 4, 1 - j / 4)); } G.push(row); } for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) quad(G[i][j], G[i][j + 1], G[i + 1][j + 1], G[i + 1][j]);
  // 封条：四面一圈，棱上斜切
  const B = 0.041, y1 = 0.1135, z1 = D + 0.0042, prof = [[0.001, z1, 0, 1, 0.005], [y1 - 0.006, z1, 0.15, 1, 0.09], [y1, z1 - 0.006, 1, 0.4, 0.1], [y1, -z1 + 0.006, 1, -0.4, 0.1], [y1 - 0.006, -z1, 0.15, -1, 0.09], [0.001, -z1, 0, -1, 0.005]], R = prof.map(([y, z, ny, nz, v]) => [-1, 1].map((s) => put(s * B, y, z, 0, ny, nz, s < 0 ? 0.7 : 1, v)));
  for (let i = 0; i < 5; i++) quad(R[i][0], R[i][1], R[i + 1][1], R[i + 1][0]);
  // 顶面那段封条单独取整幅 $ 图案
  const P = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => put(x * B, y1 + 0.0004, z * (z1 - 0.006), 0, 1, 0, x < 0 ? 0.7 : 1, z > 0 ? 0 : 0.5)); quad(...P);
  for (const s of [-1, 1]) { const e = [put(s * B, y1, s * (z1 - 0.004), s, 0.3, 0, 0.72, 0.02), put(s * B, y1, -s * (z1 - 0.004), s, 0.3, 0, 0.72, 0.48), put(s * B, 0.1, -s * (z1 - 0.004), s, 0, 0, 0.73, 0.48), put(s * B, 0.1, s * (z1 - 0.004), s, 0, 0, 0.73, 0.02)]; s > 0 ? quad(e[0], e[3], e[2], e[1]) : quad(e[0], e[3], e[2], e[1]); }
  return build(V, Q);
})());
/** 金条：配 goldMat。0.42×0.13×0.2 梯形锭：大倒角、顶面压出凹池、池底是冲压字 */
export const goldGeo = mark((() => {
  const bar = taper(0.42, 0.13, 0.2, 0.345, 0.135, 0.016, 0, 0, 0.35), P = bar.attributes.position, N = bar.attributes.normal, V = [], Q = [];
  const uvOf = (x, y, z, nx, ny, nz) => (ny > 0.6 ? [x / 0.36 + 0.5, 0.75 - z / 0.3] : Math.abs(nz) > 0.5 ? [Math.sign(nz) * x / 0.44 + 0.5, 0.25 + y / 0.28] : [z / 0.5 + 0.5, 0.02 + (y + 0.065) * 0.12]);
  for (let i = 0; i < P.count; i++) { const v = [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)]; V.push([v[0], v[1] + 0.065, v[2], v[3], v[4], v[5], ...uvOf(...v)]); }
  const I = bar.index.array; for (let i = 0; i < I.length; i += 3) { const t = [I[i], I[i + 1], I[i + 2]]; if (t.every((j) => V[j][1] > 0.1299)) continue; Q.push(t); } // 顶面挖掉，换成凹池
  const rx = 0.1565, rz = 0.0515, R = [[rx, rz, 0.13, 0.2, 1], [rx - 0.012, rz - 0.012, 0.1315, -0.25, 1], [rx - 0.02, rz - 0.02, 0.1235, 0, 1]], id = R.map(([x, z, y, t, ny]) => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => V.push([a * x, y, b * z, a * t, ny, b * t, ...uvOf(a * x, 0, b * z, 0, 1, 0)]) - 1));
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; Q.push([id[r][i], id[r][j], id[r + 1][j], id[r + 1][i]]); } Q.push(id[2]);
  return build(V, Q);
})());

// ---------------------------------------------------------------- 小工具
const flat = (g) => { const o = g.index ? g.toNonIndexed() : g; o.computeVertexNormals(); return o; };
/** 简单切面宝石（平直着色）：r 半径，y=0 为腰线 */
export const gem = (r = 0.1, seg = 8, top = 0.45, bot = 0.75) => flat(lathe([[0, -r * bot], [r, 0], [r * 0.62, r * top], [0, r * top]], seg, 0));
/** 明亮式切工：八边台面、风筝面、星面，亭部两层。y=0 为腰线，约 100 三角 */
export function brilliant(r = 0.1, { top = 0.36, bot = 0.78, n = 8, sx = 1, sz = 1 } = {}) {
  const P = [], R = (k, off, rad, y) => { const a = ((k + off) / n) * Math.PI * 2; return [Math.sin(a) * rad * r * sx, y * r, Math.cos(a) * rad * r * sz]; }, tri = (a, b, c) => P.push(...a, ...b, ...c);
  for (let i = 0; i < n; i++) {
    const t0 = R(i, 0, 0.56, top), t1 = R(i + 1, 0, 0.56, top), m = R(i, 0.5, 0.79, top * 0.56), m0 = R(i - 1, 0.5, 0.79, top * 0.56), g0 = R(i, 0, 1, 0.02), g1 = R(i + 1, 0, 1, 0.02), gm = R(i, 0.5, 1, 0.02), b0 = R(i, 0, 1, -0.03), b1 = R(i + 1, 0, 1, -0.03), bm = R(i, 0.5, 1, -0.03);
    tri([0, top * r, 0], t0, t1); tri(t0, m, t1); tri(t0, m0, g0); tri(t0, g0, m); tri(m, g0, gm); tri(m, gm, g1); tri(g0, b0, bm); tri(g0, bm, gm); tri(gm, bm, b1); tri(gm, b1, g1);
    const p0 = R(i, 0, 0.42, -bot * 0.62), p1 = R(i + 1, 0, 0.42, -bot * 0.62); tri(b0, p0, bm); tri(bm, p0, p1); tri(bm, p1, b1); tri(p0, [0, -bot * r, 0], p1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
/** 镶在四爪金托里的宝石 */
const setGem = (k, r, c, o, { sx = 1, sz = 1 } = {}) => k.at(o, () => { k.add(brilliant(r, { sx, sz }), c, 'gem', { ao: 0 }); k.add(torus(r * 0.97, r * 0.1, 4, 16), GOLDC, 'gold', { y: -r * 0.12, rx: Math.PI / 2, sx, sy: sz, ao: 0 }); for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2; k.add(sphere(1, 4, 2), GOLDC, 'gold', { ry: a, sx: r * 0.09, sy: r * 0.19, sz: r * 0.09, x: Math.sin(a) * r * 0.96 * sx, y: r * 0.04, z: Math.cos(a) * r * 0.96 * sz, ao: 0 }); } });
/** 立体 $ 符号（XY 平面，高约 h） */
export function dollar(k, h, color, surf, o = {}) {
  const s = h / 1.3, r = 0.075; // S 曲线
  const pts = [[0.27, 0.27], [0.16, 0.42], [-0.04, 0.46], [-0.24, 0.36], [-0.24, 0.16], [-0.02, 0.02], [0.23, -0.12], [0.25, -0.34], [0.04, -0.46], [-0.17, -0.42], [-0.28, -0.26]].map(([x, y]) => [x, y, 0]);
  k.at({ ...o, s }, () => { k.add(tube(pts, r, 13, 3), color, surf, { ao: 0, sz: 0.8 }); k.add(box(0.085, 1.24, 0.09, 0), color, surf, { ao: 0 }); });
}
/** 一枚金币：滚边 + 齿 + 五角星 */
const coinAt = (k, r, o) => k.at(o, () => { k.add(lathe([[r, -r * 0.13], [r, r * 0.13], [r * 0.84, r * 0.13], [r * 0.8, r * 0.07], [0, r * 0.07]], 12, 0), GOLDC, 'gold', { ao: 0 }); k.add(extrude(starPts(r * 0.5, r * 0.22), r * 0.08, 0, { back: false }), '#ffdb7a', 'gold', { y: r * 0.09, rx: -Math.PI / 2, ao: 0 }); });

const GOLDC = '#ffc02c', SACK = ['#d3a267', '#bd8650', '#dcb988'];
const GEMS = ['#ff2646', '#12c07a', '#2a8cf0', '#f56a00', '#ff62b0'];
const BUILD = {
  coin(k, v) { // 金币袋：粗帆布、侧缝、麻绳扎口、印戳，袋口和脚边露着金币
    const c = SACK[v % 3], dk = new THREE.Color(c).multiplyScalar(0.62).getStyle(), t = v * 2.1;
    const S = new Loft([[0, 0.12], [0.004, 0.2], [0.05, 0.258], [0.13, 0.284, 0.276], [0.22, 0.278, 0.27], [0.32, 0.232, 0.226], [0.4, 0.15], [0.445, 0.092], [0.47, 0.083], [0.495, 0.1], [0.54, 0.148], [0.575, 0.168], [0.578, 0.158], [0.55, 0.12], [0.52, 0.07], [0.515, 0.0005]],
      (a, y) => 1 + 0.03 * Math.sin(a * 3 + t) * (1 - y) + (0.05 + 0.05 * Math.sin(a * 2 + t)) * Math.sin(a * 11 + t) * Math.max(0, y - 0.32) * 1.6);
    skin(k, S, c, 'cloth', { na: 28, nv: 10, zones: [{ v: [0.72, 1], c: dk }] }); const sack = k.idx.length;
    k.both((q, s) => q.add(stitch(S, path([s * 1.62, 0.1], [s * 1.6, 0.42]), 9, { w: 0.012, h: 0.004 }), '#fff0cc', 'matte', { ao: 0 }));
    k.add(torus(0.092, 0.02, 5, 14), '#e9c27a', 'knit', { y: 0.472, rx: Math.PI / 2, ao: 0.4 }); k.add(tube([[0.05, 0.47, 0.095], [0.1, 0.42, 0.15], [0.09, 0.36, 0.19]], 0.011, 5, 4), '#e9c27a', 'knit'); k.add(tube([[0.05, 0.47, 0.095], [0.03, 0.41, 0.15], [0.02, 0.35, 0.2]], 0.011, 5, 4), '#e9c27a', 'knit'); k.add(sphere(0.026, 6, 4), '#e9c27a', 'knit', { x: 0.05, y: 0.47, z: 0.1 });
    for (const a of [0, Math.PI - 0.001]) { const y = S.vy(0.2), f = a ? -1 : 1; k.add(decal(S, a, y, ellipse(0.128, 0.128, 20), { t: 0.001, h: 0.006, rings: [0.52] }), '#fff0cf', 'fabric', { ao: 0 }); const p = S.at(0, y, 0.0); dollar(k, 0.185, '#1f6a42', 'satin', { y: 0.2, z: f * (p.z + 0.01), ry: f > 0 ? 0 : Math.PI, rx: -0.04 * f }); }
    k.add(decal(S, 1.05, S.vy(0.12), pad(0.1, 0.09, 0.012), { t: 0.005, rot: 0.2 }), dk, 'cloth', { ao: 0 }); k.add(stitch(S, path([0.95, S.vy(0.15)], [1.2, S.vy(0.16)]), 4, { w: 0.009, h: 0.007 }), '#fff0cc', 'matte', { ao: 0 });
    coinAt(k, 0.058, { x: 0.03, y: 0.558, z: 0.045, rx: 0.75, rz: 0.2 }); coinAt(k, 0.058, { x: -0.05, y: 0.553, z: -0.01, rx: -0.3, rz: 0.65 }); coinAt(k, 0.05, { x: 0.27, y: 0.045, z: 0.14, rx: 1.05, ry: 1.1 });
    const g = k.geometry(); g.userData.sack = sack; return g; // 投影只要袋身，不必再画袋面上的印花、金币和缝线
  },
  nest1: (k) => nestBuild(k, 1), nest2: (k) => nestBuild(k, 2), nest3: (k) => nestBuild(k, 3), nest4: (k) => nestBuild(k, 4), nest5: (k) => nestBuild(k, 5), // 套娃一层层里的那五件
  brick, junk, // 印钞厂的钞砖和花票
  token(k) { k.add(lathe([[0, -0.025], [0.17, -0.025], [0.17, 0.025], [0.136, 0.025], [0.126, 0.009], [0, 0.009]], 12, 0), GOLDC, 'gold', { y: 0.025 }); k.add(new THREE.CircleGeometry(0.071, 5), '#a85a08', 'gold', { y: 0.036, rx: -Math.PI / 2, ao: 0 }); }, // 大硬币：平躺，中间压一个五角
  jewel(k, v) { // 丝绒首饰盒：靠垫上的宝石项链
    const c = GEMS[v % 5], vel = ['#3a1526', '#4a1d2a', '#2a1f3a', '#1f3a38', '#26324f'][v % 5];
    k.add(soft(0.36, 0.05, 0.28, 0.018, 1), '#5b2f1c', 'polished', { y: 0.026 }); k.add(extrudeRing(0.352, 0.272, 0.012, 0.018), GOLDC, 'gold', { y: 0.052, rx: -Math.PI / 2, ao: 0 });
    k.add(deform(soft(0.31, 0.06, 0.232, 0.026, 2), (p) => { if (p.y > 0) p.y *= 1 + 0.6 * Math.max(0, 1 - (p.x / 0.16) ** 2) * Math.max(0, 1 - (p.z / 0.12) ** 2); }), vel, 'velvet', { y: 0.07 });
    for (let i = 0; i < 11; i++) { const a = Math.PI * (0.06 + (i / 10) * 0.88), x = Math.cos(a) * 0.13, z = 0.062 - Math.sin(a) * 0.145; k.add(sphere(i & 1 ? 0.0105 : 0.0165, i & 1 ? 4 : 6, i & 1 ? 2 : 4), i & 1 ? GOLDC : '#fff6e8', i & 1 ? 'gold' : 'paint', { x, y: 0.112 - Math.abs(x) * 0.12, z, ao: 0 }); }
    setGem(k, 0.076, c, { y: 0.142, z: 0.045, rx: 0.42 }, { sz: 1.12 }); k.both((q, s) => { q.at({ x: 0.1 * s, y: 0.115, z: 0.062, rx: 0.35, rz: -0.12 * s }, () => { q.add(gem(0.036, 7), c, 'gem', { ao: 0 }); q.add(torus(0.035, 0.0045, 4, 10), GOLDC, 'gold', { y: -0.004, rx: Math.PI / 2, ao: 0 }); }); q.add(gem(0.02, 6), '#e8fbff', 'gem', { x: 0.062 * s, y: 0.122, z: -0.045, rx: 0.2, ao: 0 }); });
  },
  bond(k) { // 一叠无记名债券：花边、火漆、丝带卷轴
    for (let i = 0; i < 4; i++) k.add(box(0.31, 0.008, 0.22, i < 3 ? 0 : 0.002), i & 1 ? '#efe0b8' : '#fff4d6', 'matte', { y: 0.005 + i * 0.0085, ry: [0.05, -0.04, 0.02, 0.07][i], x: [0.004, -0.004, 0.003, 0][i] });
    k.at({ y: 0.036, ry: 0.07 }, () => { for (const [w, h, t] of [[0.285, 0.196, 0.012], [0.252, 0.164, 0.003]]) k.add(moulding(w, h, [[0, 0.001], [t, 0.001]]), '#2f8a5a', 'matte', { rx: -Math.PI / 2, ao: 0 }); for (const x of [-0.118, 0.118]) for (const z of [-0.074, 0.074]) k.add(new THREE.CircleGeometry(0.014, 8), '#2f8a5a', 'matte', { rx: -Math.PI / 2, x, y: 0.0014, z, ao: 0 }); const F = { y: 0.0012, rx: -Math.PI / 2, ao: 0 }; k.add(quad(0.14, 0.016), '#c8892a', 'satin', { ...F, z: 0.012 }); for (let i = 0; i < 3; i++) k.add(quad(0.1 - i * 0.014, 0.005), '#8a6a4a', 'matte', { ...F, x: -0.03, z: 0.034 + i * 0.014 }); });
    k.at({ y: 0.074, z: -0.035, ry: 0.22, rz: Math.PI / 2 }, () => { k.add(cyl(0.035, 0.035, 0.28, 16, 0.002), '#fff1cd', 'matte'); for (const s of [-1, 1]) { for (const r of [0.026, 0.015]) k.add(new THREE.RingGeometry(r - 0.003, r + 0.003, 12, 1), '#b8955a', 'matte', { y: 0.1405 * s, rx: -s * Math.PI / 2, ao: 0 }); } k.add(cyl(0.0372, 0.0372, 0.036, 16, 0.003), '#e2402a', 'satin'); });
    k.add(box(0.05, 0.03, 0.02, 0.006), '#e2402a', 'satin', { x: 0.0, y: 0.112, z: -0.03, ry: 0.5 }); for (const a of [0.5, -0.4]) k.add(box(0.022, 0.003, 0.09, 0.001), '#e2402a', 'satin', { x: 0.02 * Math.sign(a), y: 0.07, z: 0.03, ry: a, rx: 0.7, ao: 0 });
    k.add(deform(cyl(0.036, 0.034, 0.012, 16, 0.004), (p) => { const f = 1 + 0.09 * Math.sin(Math.atan2(p.x, p.z) * 5); p.x *= f; p.z *= f; }), '#c22a18', 'paint', { x: 0.098, y: 0.043, z: 0.06 }); k.add(extrude(starPts(0.021, 0.0095), 0.007, 0.002), GOLDC, 'gold', { x: 0.098, y: 0.05, z: 0.06, rx: -Math.PI / 2, ao: 0 });
  },
  watch(k) { // 名表：丝绒表枕上的计时金表
    k.add(soft(0.23, 0.04, 0.23, 0.014, 1), '#4a2418', 'polished', { y: 0.021 }); k.add(soft(0.19, 0.14, 0.17, 0.06, 2), '#23504c', 'velvet', { y: 0.095 });
    const S = '#7a3f22'; k.add(ring(0.102, 0.09, 0.07, 16, 0), S, 'leather', { y: 0.115, rz: Math.PI / 2, sx: 0.84 }); for (const x of [-0.028, 0.028]) k.add(torus(0.1022, 0.0018, 3, 14), CREAMC, 'matte', { x, y: 0.115, ry: Math.PI / 2, sy: 0.84, ao: 0 });
    k.at({ y: 0.21, z: 0.03, rx: 0.36 }, () => {
      k.add(lathe([[0, -0.018], [0.08, -0.018], [0.09, -0.006], [0.09, 0.01], [0.082, 0.021], [0.071, 0.021], [0.069, 0.0145]], 20, 0.003), GOLDC, 'gold'); k.add(new THREE.CircleGeometry(0.0695, 20), '#fffaf0', 'satin', { rx: -Math.PI / 2, y: 0.0158, ao: 0 });
      for (let i = 0; i < 12; i++) { const a = (i / 6) * Math.PI; k.add(box(0.0055, 0.003, i % 3 ? 0.009 : 0.018, 0), i % 3 ? '#8a6a3a' : '#2a1d1a', 'gloss', { x: Math.sin(a) * 0.057, y: 0.0175, z: Math.cos(a) * 0.057, ry: a, ao: 0 }); } for (const [x, z] of [[-0.026, 0], [0.026, 0], [0, 0.028]]) { k.add(new THREE.RingGeometry(0.0115, 0.0148, 12, 1), GOLDC, 'gold', { x, y: 0.0172, z, rx: -Math.PI / 2, ao: 0 }); k.add(box(0.002, 0.002, 0.011, 0), '#ef4a2a', 'matte', { x, y: 0.018, z: z - 0.004, ry: x * 40, ao: 0 }); }
      k.add(box(0.008, 0.003, 0.04, 0), '#2a1d1a', 'gloss', { x: 0.012, y: 0.0215, z: -0.011, ry: -0.9, ao: 0 }); k.add(box(0.006, 0.003, 0.054, 0), '#2a1d1a', 'gloss', { x: -0.009, y: 0.0225, z: -0.023, ry: 0.35, ao: 0 }); k.add(cyl(0.005, 0.005, 0.008, 8, 0), GOLDC, 'gold', { y: 0.022, ao: 0 });
      k.add(cyl(0.012, 0.012, 0.022, 10, 0.003), GOLDC, 'gold', { x: 0.099, rz: Math.PI / 2 }); for (const z of [-0.036, 0.036]) k.add(cyl(0.0085, 0.0085, 0.018, 6, 0), GOLDC, 'gold', { x: 0.092, z, rz: Math.PI / 2, ry: -z * 9 }); for (const z of [-1, 1]) for (const x of [-0.034, 0.034]) k.add(box(0.014, 0.014, 0.036, 0), GOLDC, 'gold', { x, y: -0.006, z: 0.09 * z, rx: 0.35 * z });
    });
  },
  ledger(k) { // 黑账本：皮面、书脊竹节、包角、铜扣、书签带
    k.at({ ry: 0.15 }, () => {
      k.add(box(0.25, 0.058, 0.32, 0.002), '#efdcb0', 'matte', { x: 0.006, y: 0.041 }); for (let i = 0; i < 5; i++) k.add(box(0.2505, 0.0015, 0.3205, 0), '#c9ab74', 'matte', { x: 0.0065, y: 0.02 + i * 0.0105, ao: 0 });
      const L = '#33273a'; for (const y of [0.008, 0.075]) k.add(box(0.272, 0.014, 0.345, 0.006), L, 'leather', { y }); k.add(deform(soft(0.03, 0.082, 0.345, 0.013, 2), (p) => { if (p.x < 0) p.x -= 0.008 * (1 - (p.y / 0.041) ** 2); }), L, 'leather', { x: -0.13, y: 0.0415 }); for (const z of [-0.11, 0, 0.11]) k.add(box(0.012, 0.074, 0.016, 0.005), GOLDC, 'gold', { x: -0.149, y: 0.0415, z });
      for (const x of [-0.117, 0.12]) for (const z of [-0.155, 0.155]) { k.add(box(0.046, 0.019, 0.044, 0.006), GOLDC, 'gold', { x, y: 0.0755, z }); k.add(sphere(0.007, 6, 4), '#ffdb7a', 'gold', { x: x * 0.93, y: 0.086, z: z * 0.95, ao: 0 }); }
      k.at({ y: 0.0822, x: 0.002 }, () => k.add(extrudeRing(0.17, 0.25, 0.002, 0.004), GOLDC, 'gold', { rx: -Math.PI / 2, ao: 0 })); k.add(box(0.04, 0.092, 0.05, 0.008), '#7a3a22', 'leather', { x: 0.122, y: 0.0415 }); k.add(box(0.03, 0.012, 0.034, 0.005), GOLDC, 'gold', { x: 0.114, y: 0.089 });
      dollar(k, 0.125, GOLDC, 'gold', { x: -0.008, y: 0.084, rx: -Math.PI / 2 }); k.add(tube([[-0.05, 0.04, 0.155], [-0.05, 0.036, 0.19], [-0.045, 0.006, 0.215], [-0.03, 0.004, 0.255]], 0.007, 8, 4), '#ef4a2a', 'satin', { sy: 1, ao: 0 });
    });
  },
  diamond(k) { // 裸钻袋：丝绒袋敞着口，钻石滚了一地
    k.at({ z: -0.05 }, () => { const S = new Loft([[0, 0.05], [0.004, 0.096], [0.05, 0.122], [0.1, 0.108], [0.14, 0.072], [0.162, 0.06], [0.18, 0.074], [0.212, 0.1], [0.214, 0.092], [0.19, 0.05], [0.188, 0.0005]], (a, y) => 1 + 0.09 * Math.sin(a * 9) * Math.max(0, y - 0.35) * 1.5); skin(k, S, '#4a2a5a', 'velvet', { na: 26, nv: 11 }); k.add(torus(0.063, 0.0095, 5, 16), GOLDC, 'gold', { y: 0.163, rx: Math.PI / 2, ao: 0 }); k.add(tube([[0.05, 0.163, 0.045], [0.08, 0.12, 0.09], [0.075, 0.075, 0.118]], 0.005, 5, 4), GOLDC, 'gold', { ao: 0 }); k.add(sphere(0.012, 7, 5), GOLDC, 'gold', { x: 0.075, y: 0.07, z: 0.12, ao: 0 }); });
    [[0.005, 0.042, 0.125, 0.062, 0.32, 0.2], [0.112, 0.03, 0.085, 0.044, 0.7, -0.5], [-0.108, 0.031, 0.09, 0.046, -0.5, 0.6], [0.075, 0.02, 0.168, 0.029, 0.5, 0.3], [-0.062, 0.02, 0.172, 0.03, 0.4, -0.3], [0.0, 0.222, -0.045, 0.05, 0.25, 0.1], [0.045, 0.21, -0.065, 0.034, -0.3, -0.4]].forEach(([x, y, z, r, a, b], i) => k.add(brilliant(r, i === 3 || i === 4 || i === 6 ? { n: 5 } : {}), i === 3 ? '#ffd9ec' : '#e6fbff', 'gem', { x, y, z, rx: a, rz: b, ao: 0 }));
  },
  box(k) { // 抽屉式保管箱
    k.add(box(0.34, 0.16, 0.42, 0.012), '#93a5aa', 'brushed', { y: 0.085 }); k.add(box(0.35, 0.024, 0.43, 0.008), '#7d9095', 'metal', { y: 0.158 }); k.add(box(0.31, 0.122, 0.016, 0.006), '#cdd7d9', 'metal', { y: 0.08, z: 0.212 }); k.add(box(0.12, 0.04, 0.008, 0.003), GOLDC, 'brass', { y: 0.118, z: 0.222, ao: 0 });
    k.add(tube([[-0.062, 0.062, 0.22], [-0.06, 0.06, 0.252], [-0.04, 0.056, 0.262], [0.04, 0.056, 0.262], [0.06, 0.06, 0.252], [0.062, 0.062, 0.22]], 0.0095, 14, 6), GOLDC, 'gold'); for (const x of [-0.118, 0.118]) { k.add(cyl(0.02, 0.02, 0.012, 14, 0.003), GOLDC, 'gold', { x, y: 0.08, z: 0.222, rx: Math.PI / 2, ao: 0 }); k.add(box(0.006, 0.018, 0.006, 0), '#2a1d1a', 'matte', { x, y: 0.08, z: 0.228, ao: 0 }); }
    for (const x of [-0.14, 0.14]) for (const y of [0.032, 0.128]) k.add(sphere(0.006, 6, 4), '#e8eef0', 'chrome', { x, y, z: 0.221, ao: 0 });
  },
  pallet(k) { // 木托盘 + 打包带；钞票在 palletCash 里
    for (const x of [-0.6, 0, 0.6]) for (const z of [-0.46, 0, 0.46]) k.add(box(0.15, 0.08, 0.16, 0.01), '#a5713f', 'wood', { x, y: 0.042, z }); for (const z of [-0.5, 0, 0.5]) k.add(box(1.5, 0.018, 0.13, 0.005), '#99683a', 'wood', { y: 0.009, z }); for (let i = 0; i < 7; i++) k.add(box(1.5, 0.032, 0.142, 0.007), ['#c98f55', '#b97f49', '#d09a60'][i % 3], 'wood', { y: 0.106, z: -0.5 + i * 0.1667, ry: ((i * 5) % 3 - 1) * 0.004 });
    for (const z of [-0.33, 0.33]) { k.add(box(1.405, 1.145, 0.055, 0.006), '#ef4a2a', 'satin', { y: 0.695, z }); k.add(box(0.13, 0.03, 0.09, 0.008), '#dfe6e8', 'metal', { x: 0.25, y: 1.277, z }); }
    k.at({ x: 0.36, y: 0.78, z: 0.557 }, () => { k.add(box(0.3, 0.22, 0.006, 0.002), '#fff4da', 'satin', { ao: 0 }); k.add(box(0.3, 0.05, 0.008, 0.001), '#ef4a2a', 'satin', { y: 0.085, ao: 0 }); for (let i = 0; i < 9; i++) k.add(box(0.006 + (i % 3) * 0.004, 0.07, 0.008, 0), '#2a1d1a', 'matte', { x: -0.1 + i * 0.0245, y: -0.05, ao: 0 }); k.add(box(0.2, 0.012, 0.008, 0), '#8a6a4a', 'matte', { x: -0.03, y: 0.025, ao: 0 }); });
  },
};
const CREAMC = '#fff0cf';
/** 钞票垛的外壳：只生成看得见的那一层钞票捆，配 cashMat 的图集 */
const palletCash = () => cachedGeo('loot_palletcash', () => {
  const V = [], Q = [], w = 0.34, d = 0.208, h = 0.166; let s = 5; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
  const face = (o, u, v, n, U0, V0, U1, V1) => { const b = V.length; for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) V.push([o[0] + u[0] * a + v[0] * c, o[1] + u[1] * a + v[1] * c, o[2] + u[2] * a + v[2] * c, ...n, U0 + (U1 - U0) * a, V0 + (V1 - V0) * c]); Q.push([b, b + 1, b + 2, b + 3]); };
  for (let l = 0; l < 7; l++) for (let c = 0; c < 4; c++) for (let r = 0; r < 5; r++) {
    const topL = l === 6, out = c === 0 || c === 3 || r === 0 || r === 4; if (topL && (c * 5 + r * 3) % 7 === 0) continue; if (!topL && !out && l < 5) continue;
    const H = topL ? 0.098 : h - 0.006, x = -0.68 + c * w + rnd() * 0.014, z = -0.52 + r * d + rnd() * 0.014, y = 0.124 + l * h, W = w - 0.012, D = d - 0.01, vh = topL ? 0.42 : 0.5, U = 0.38 * W, B = 0.24 * W;
    const strap = (o, u, n, uu) => { face(o, u, [0, H, 0], n, ...uu); };
    if (r === 4 || topL) { face([x, y, z + D], [W, 0, 0], [0, H, 0], [0, 0, 1], 0, 0, 0.69, vh); strap([x + U, y, z + D + 0.004], [B, 0, 0], [0, 0, 1], [0.7, 0, 1, 0.5]); } if (r === 0 || topL) { face([x + W, y, z], [-W, 0, 0], [0, H, 0], [0, 0, -1], 0, 0, 0.69, vh); strap([x + U + B, y, z - 0.004], [-B, 0, 0], [0, 0, -1], [0.7, 0, 1, 0.5]); }
    if (c === 3 || topL) face([x + W, y, z + D], [0, 0, -D], [0, H, 0], [1, 0, 0], 0, 0, 0.42, vh); if (c === 0 || topL) face([x, y, z], [0, 0, D], [0, H, 0], [-1, 0, 0], 0, 0, 0.42, vh);
    if (l >= 5) { face([x, y + H, z + D], [W, 0, 0], [0, 0, -D], [0, 1, 0], 0, 0.5, 1, 1); face([x + U, y + H + 0.004, z + D], [B, 0, 0], [0, 0, -D], [0, 1, 0], 0.7, 0, 1, 0.5); }
  }
  return build(V, Q);
});
/** 矩形环（画框、托盘边） */
function extrudeRing(w, h, depth, t) {
  const k = new Kit({ ao: 0 }); const W = w / 2, H = h / 2, d = depth / 2;
  const bar = (a, b, c, e) => hexa([[a[0], a[1], -d], [b[0], b[1], -d], [c[0], c[1], -d], [e[0], e[1], -d], [a[0], a[1], d], [b[0], b[1], d], [c[0], c[1], d], [e[0], e[1], d]], Math.min(t, depth) * 0.22);
  k.add(bar([-W, -H], [W, -H], [-W + t, -H + t], [W - t, -H + t])); k.add(bar([-W + t, H - t], [W - t, H - t], [-W, H], [W, H])); k.add(bar([-W, -H], [-W + t, -H + t], [-W, H], [-W + t, H - t])); k.add(bar([W - t, -H + t], [W, -H], [W - t, H - t], [W, H]));
  const g = k.geometry(); g.deleteAttribute('color'); g.deleteAttribute('pbr'); return g;
}
export { extrudeRing };
/** 画框线脚：把断面 [[离外沿多远, 高度]…] 沿矩形扫一圈，四角 45° 拼接 */
export function moulding(w, h, prof) {
  const pos = [], nor = [], idx = [], n = prof.length, W = w / 2, H = h / 2;
  const N = prof.map((p, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)], x = -(b[1] - a[1]), z = b[0] - a[0], l = Math.hypot(x, z) || 1; return [x / l, z / l]; }); // [朝内分量, 朝前分量]
  for (let e = 0; e < 4; e++) { const [ux, uy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][e], ix = -uy, iy = ux, L = e & 1 ? H : W, D = e & 1 ? W : H, b = pos.length / 3; // 沿边方向 u，朝内 i
    prof.forEach(([d, z], j) => { for (const s of [-1, 1]) { const t = s * (L - d), o = D - d; pos.push(ux * t - ix * o, uy * t - iy * o, z); nor.push(ix * N[j][0], iy * N[j][0], N[j][1]); } });
    for (let j = 0; j < n - 1; j++) { const a = b + j * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

/** 名画：1.3×1.0×0.1。三种框：洛可可金框、胡桃木金线框、黑漆金角框 */
function painting(seed) {
  const g = new THREE.Group(), st = seed % 3;
  g.add(cachedMesh('loot_frame' + st, (k) => {
    const A = '#ffb92a', L = '#ffd98a', [c, sf] = [[A, 'gold'], ['#7d4526', 'polished'], ['#241a1c', 'paint']][st];
    k.at({ y: 0.5 }, () => {
      k.add(moulding(1.3, 1.0, [[0.006, -0.05], [0, -0.03], [0.004, 0.012], [0.02, 0.034], [0.042, 0.046], [0.06, 0.04], [0.072, 0.026], [0.088, 0.024]]), c, sf); // 外框：弧背
      k.add(moulding(1.124, 0.824, [[0, 0.0], [0.002, 0.03], [0.01, 0.036], [0.02, 0.03], [0.03, 0.018], [0.036, 0.008]]), st ? A : L, 'gold', { ao: 0 }); // 金色内线
      k.add(box(1.26, 0.96, 0.03, 0.004), '#6b4a30', 'wood', { z: -0.036 });
      const bead = (x, y, r) => k.add(stud(r), st ? A : L, 'gold', { x, y, z: 0.028, ao: 0 });
      if (st === 0) { for (let i = 0; i < 11; i++) { const x = -0.46 + i * 0.092; for (const s of [-1, 1]) bead(x, s * 0.424, 0.0135); } for (let i = 0; i < 7; i++) { const y = -0.276 + i * 0.092; for (const s of [-1, 1]) bead(s * 0.574, y, 0.0135); } }
      // 四角：贝壳叶饰
      k.both((q, s) => { for (const y of [-1, 1]) q.at({ x: 0.598 * s, y: 0.448 * y, z: 0.024, rz: Math.atan2(-y, -s) }, () => {
        if (st === 1) { q.add(box(0.075, 0.075, 0.05, 0.012), A, 'gold', { rz: Math.PI / 4 }); q.add(sphere(0.02, 8, 6), L, 'gold', { z: 0.028, ao: 0 }); return; }
        for (let i = -2; i < 3; i++) q.add(sphere(1, 5, 3), A, 'gold', { sx: 0.0185, sy: 0.058 - Math.abs(i) * 0.007, x: Math.cos(i * 0.5) * 0.05, y: Math.sin(i * 0.5) * 0.05, z: 0.016 - Math.abs(i) * 0.003, rz: i * 0.5 - Math.PI / 2, sz: 0.016 }); q.add(sphere(0.031, 7, 4), L, 'gold', { x: -0.004, z: 0.02, ao: 0 });
      }); });
      // 上下左右的卷草
      if (st === 0) for (const [x, y, rz, w] of [[0, 0.478, 0, 1], [0, -0.478, Math.PI, 1]]) k.at({ x, y, z: 0.026, rz, s: w }, () => { k.add(sphere(0.034, 8, 4), L, 'gold', { sz: 0.7, sx: 1.2, ao: 0 }); k.both((q, s) => { q.add(sphere(1, 6, 3), A, 'gold', { sx: 0.017, sy: 0.055, sz: 0.017, x: 0.068 * s, y: 0.004, rz: 1.35 * s }); q.add(torus(0.021, 0.0095, 4, 8, 4.6), A, 'gold', { x: 0.122 * s, y: -0.006, rz: s > 0 ? 1.2 : -1.6, sx: s }); }); });
      k.add(box(0.17, 0.042, 0.012, 0.004), A, 'brass', { y: -0.452, z: 0.05, ao: 0 }); for (const y of [-0.446, -0.459]) k.add(box(0.11 - (y < -0.45 ? 0.04 : 0), 0.005, 0.004, 0), '#5b3414', 'matte', { y, z: 0.0565, ao: 0 }); // 铭牌
    });
  }));
  const art = new THREE.Mesh(cachedGeo('loot_canvas', () => new THREE.PlaneGeometry(1.07, 0.77)), artMat(seed)); art.position.set(0, 0.5, 0.012); art.receiveShadow = true; g.add(art);
  return g;
}

/** 按画质收细分：钱袋、首饰、巨像在低档各省一半以上的面，高档不变 */
const lod = () => (toyTier.hi ? 2 : toyTier.lod < 0.6 ? 0 : 1), lean = (fn, hi = null, l = lod()) => (k) => { return l > 1 ? (hi ? withDetail(hi, () => fn(k)) : fn(k)) : withDetail({ e: l ? 0.006 : 0.012, k: l ? 0.75 : 0.55, lite: 1 }, () => fn(k)); };
/**
 * lootMesh(type, {skin, seed}) → Object3D。type: LOOT 的键或 'box'
 * cash/gold 返回单个 Mesh（几何体与材质可直接拿去做 InstancedMesh）
 */
export function lootMesh(type, { skin = 0, seed = 0, lite = false } = {}) {
  const sd = Math.abs(Math.floor(seed)) || 0;
  if (type === 'cash' || type === 'gold') { const m = new THREE.Mesh(type === 'cash' ? cashGeo : goldGeo, type === 'cash' ? cashMat : goldMat); m.castShadow = m.receiveShadow = true; return m; }
  if (type === 'painting') return painting(sd);
  if (type === 'statue') return cachedMesh('statue' + (skin === 5 ? 5 : 4) + '_' + lod(), lean(skin === 5 ? statueBull : statueCat, { e: 0.003, k: 0.85, lite: 0 }));
  if (type === 'trophy') return TROPHIES[skin in TROPHIES ? skin : 0]();
  if (type === 'atm') return atm({ v: sd % 3 });
  const v = type === 'coin' ? sd % 3 : type === 'jewel' ? sd % 5 : 0;
  const l = lite ? Math.min(1, lod()) : lod(), m = cachedMesh('loot_' + type + v + '_' + l, lean((k) => (BUILD[type] || BUILD.box)(k, v), type === 'coin' || type === 'jewel' ? { e: 0.003, k: 0.85, lite: 0 } : null, l)); // 钱袋、首饰一屏十几件，高档也稍收
  if (type === 'pallet') { const g = new THREE.Group(), w = new THREE.Mesh(cachedGeo('loot_wrap', () => { const b = box(1.44, 1.13, 1.1, 0.05); b.translate(0, 0.7, 0); return b; }), wrapMat), c = new THREE.Mesh(palletCash(), cashMat); c.castShadow = c.receiveShadow = true; w.renderOrder = 2; g.add(m, c, w); return g; }
  return m;
}
