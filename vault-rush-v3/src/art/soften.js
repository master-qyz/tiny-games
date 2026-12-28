// 把低面数的模型磨圆：定稿模型一千来面，直接画近看是一块一块的。这里做两件事，都在第一次用到时算一遍、记下来：
//   1. 法线重算：夹角小于 crease 的相邻面连成一片，过了就留硬边
//   2. 弯得厉害的边中间加一个点，按两头的法线鼓出去（PN 三角形那一套，只切一次、只切弯的边），轮廓就圆了；平的地方一个面也不多
// 同一条边只算一次中点，两边的面用同一个点，不会裂缝。硬边不鼓，只取直线中点。进出都是 position / normal / color / pbr 四个属性的几何
import * as THREE from 'three';

const memo = new WeakMap(), long = (x, y, z) => Math.sqrt(x * x + y * y + z * z), key = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a);
/**
 * crease 超过多少度算硬边；tol 鼓出去不到这么多（米）就不切，越大越省面，Infinity = 只重算法线；keep 只对这些三角形动手（(x,y,z)=>布尔），省得切看不见的
 * 返回新的几何（共用，标了 shared），原来那份不动
 */
export function soften(g, { crease = 62, tol = .0025 } = {}) {
  if (!g) return null; const id = crease + '/' + tol, had = memo.get(g) || memo.set(g, new Map()).get(g); if (had.has(id)) return had.get(id);
  const P0 = g.attributes.position.array, C0 = g.attributes.color.array, B0 = g.attributes.pbr.array, I = g.index.array, T = I.length / 3, weld = new Map(), at = new Int32Array(P0.length / 3), P = [];
  for (let i = 0; i < at.length; i++) { const x = P0[i * 3], y = P0[i * 3 + 1], z = P0[i * 3 + 2], k = Math.round(x * 2e4) + ',' + Math.round(y * 2e4) + ',' + Math.round(z * 2e4); let v = weld.get(k); if (v === undefined) { weld.set(k, (v = P.length / 3)); P.push(x, y, z); } at[i] = v; }
  // 每个面的法线、每个角的张角；每个点周围有哪些角
  const F = new Float32Array(T * 3), A = new Float32Array(T * 3), ring = Array.from({ length: P.length / 3 }, () => []), dead = new Uint8Array(T);
  for (let t = 0; t < T; t++) {
    const v = [at[I[t * 3]], at[I[t * 3 + 1]], at[I[t * 3 + 2]]]; if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) { dead[t] = 1; continue; }
    const e = [0, 1, 2].map((k) => { const a = v[k] * 3, b = v[(k + 1) % 3] * 3, d = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], l = long(...d) || 1; return d.map((q) => q / l); }), n = [e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]], l = long(...n); if (l < 1e-6) { dead[t] = 1; continue; }
    for (let k = 0; k < 3; k++) { F[t * 3 + k] = n[k] / l; const h = e[(k + 2) % 3], q = e[k]; A[t * 3 + k] = Math.acos(Math.max(-1, Math.min(1, -(q[0] * h[0] + q[1] * h[1] + q[2] * h[2])))); ring[v[k]].push(t * 3 + k); }
  }
  const cos = Math.cos((crease * Math.PI) / 180), N = new Float32Array(T * 9), dot = (a, b) => F[a * 3] * F[b * 3] + F[a * 3 + 1] * F[b * 3 + 1] + F[a * 3 + 2] * F[b * 3 + 2];
  for (const R of ring) for (const c of R) { const t = (c / 3) | 0; let x = 0, y = 0, z = 0; for (const d of R) { const s = (d / 3) | 0; if (s !== t && dot(s, t) < cos) continue; x += F[s * 3] * A[d]; y += F[s * 3 + 1] * A[d]; z += F[s * 3 + 2] * A[d]; } const l = long(x, y, z) || 1; N[c * 3] = x / l; N[c * 3 + 1] = y / l; N[c * 3 + 2] = z / l; }
  // 每条边：要不要切、中点在哪
  const E = new Map(), mid = new Map(); if (tol < 1) {
    for (let t = 0; t < T; t++) if (!dead[t]) for (let k = 0; k < 3; k++) { const a = at[I[t * 3 + k]], b = at[I[t * 3 + (k + 1) % 3]], q = key(a, b); (E.get(q) || E.set(q, []).get(q)).push(t * 3 + k); }
    for (const [q, L] of E) {
      const c = L[0], t = (c / 3) | 0, k = c % 3, a = at[I[c]], b = at[I[t * 3 + (k + 1) % 3]], d = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], len = long(...d); if (L.length !== 2 || dot((L[1] / 3) | 0, t) < cos) continue; // 硬边、敞口：不动
      const n = (v) => { let x = 0, y = 0, z = 0; for (const e of L) { const s = (e / 3) | 0; for (let j = 0; j < 3; j++) if (at[I[s * 3 + j]] === v) { const w = (s * 3 + j) * 3; x += N[w]; y += N[w + 1]; z += N[w + 2]; } } const l = long(x, y, z) || 1; return [x / l, y / l, z / l]; }, na = n(a), nb = n(b);
      const wa = d[0] * na[0] + d[1] * na[1] + d[2] * na[2], wb = -(d[0] * nb[0] + d[1] * nb[1] + d[2] * nb[2]), o = [0, 1, 2].map((j) => -(wa * na[j] + wb * nb[j]) / 8), m = long(...o); if (m < tol) continue; const s = Math.min(1, (len * .16) / m); // 鼓得太过就收一收
      mid.set(q, P.length / 3); P.push(...[0, 1, 2].map((j) => (P[a * 3 + j] + P[b * 3 + j]) / 2 + o[j] * s));
    }
  }
  // 重新拼：一个面切成 1–4 个；一样的顶点并起来
  const out = { p: [], n: [], c: [], b: [] }, idx = [], seen = new Map(), vert = (v, n, c, b) => {
    const L = seen.get(v) || seen.set(v, []).get(v); for (const i of L) { const q = i * 3; if (out.n[q] * n[0] + out.n[q + 1] * n[1] + out.n[q + 2] * n[2] > .9995 && Math.abs(out.c[q] - c[0]) + Math.abs(out.c[q + 1] - c[1]) + Math.abs(out.c[q + 2] - c[2]) < .004 && out.b[q] === b[0] && out.b[q + 1] === b[1] && out.b[q + 2] === b[2]) return i; }
    const i = out.p.length / 3; out.p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); out.n.push(...n); out.c.push(...c); out.b.push(...b); L.push(i); return i;
  };
  for (let t = 0; t < T; t++) {
    if (dead[t]) continue; const c = [0, 1, 2].map((k) => { const i = I[t * 3 + k], w = (t * 3 + k) * 3; return [at[i], [N[w], N[w + 1], N[w + 2]], [C0[i * 3], C0[i * 3 + 1], C0[i * 3 + 2]], [B0[i * 3], B0[i * 3 + 1], B0[i * 3 + 2]]]; });
    const m = [0, 1, 2].map((k) => { const a = c[k], b = c[(k + 1) % 3], v = mid.get(key(a[0], b[0])); if (v === undefined) return -1; const n = a[1].map((x, j) => x + b[1][j]), l = long(...n) || 1; return vert(v, n.map((x) => x / l), a[2].map((x, j) => (x + b[2][j]) / 2), a[3]); }), v = c.map((q) => vert(...q)), cut = m.filter((x) => x >= 0).length;
    if (!cut) idx.push(...v); else if (cut === 3) idx.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]);
    else if (cut === 1) { const k = m.findIndex((x) => x >= 0), a = v[k], b = v[(k + 1) % 3], d = v[(k + 2) % 3]; idx.push(a, m[k], d, m[k], b, d); }
    else { const k = m.findIndex((x) => x < 0), a = v[k], b = v[(k + 1) % 3], d = v[(k + 2) % 3], p = m[(k + 1) % 3], q = m[(k + 2) % 3]; idx.push(p, d, q, a, b, p, a, p, q); }
  }
  const r = new THREE.BufferGeometry(); for (const [n, a] of [['position', out.p], ['normal', out.n], ['color', out.c], ['pbr', out.b]]) r.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), 3)); // 次序和 Kit 一样，合批靠它
  r.setIndex(new THREE.BufferAttribute(out.p.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1)); r.computeBoundingSphere(); r.computeBoundingBox(); r.userData.shared = true; r.name = g.name; had.set(id, r); return r;
}

/** 模型里一壳一壳的零件：每个点所在那一壳的外框 [x0, x1, y0, y1]。同一壳的点共用一个框 */
export function shells(g) {
  const P = g.attributes.position, I = g.index.array, up = [], at = new Map(), id = new Int32Array(P.count), top = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 2e3)).join(); let v = at.get(k); if (v === undefined) { at.set(k, (v = up.length)); up.push(v); } id[i] = v; }
  for (let t = 0; t < I.length; t += 3) { up[top(id[I[t]])] = top(id[I[t + 1]]); up[top(id[I[t + 1]])] = top(id[I[t + 2]]); }
  const box = new Map(); for (let i = 0; i < P.count; i++) { const r = top(id[i]), b = box.get(r) || box.set(r, [9, -9, 9, -9]).get(r), x = P.getX(i), y = P.getY(i); b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y); }
  return Array.from(id, (v) => box.get(top(v)));
}
/** 按壳拆开：key(框) 相同的归一份，返回 Map(key → 几何)，顶点还是同一份，只是索引不同。key 给 null 的不要 */
export function split(g, key) {
  const box = shells(g), I = g.index.array, by = new Map(), out = new Map(); for (let t = 0; t < I.length; t += 3) { const k = key(box[I[t]]); if (k !== null) (by.get(k) || by.set(k, []).get(k)).push(I[t], I[t + 1], I[t + 2]); }
  for (const [k, l] of by) { const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(new THREE.BufferAttribute(new Uint32Array(l), 1)); q.userData.shared = true; out.set(k, q); } return out;
}
