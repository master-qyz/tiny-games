// 从 GPT 做的一块里挑着用：有几样小东西做得不好（菱形番茄、六棱门把手、挂在门外头的吊灯），扔掉它们、别的照用，扔掉的地方由店里自己补。
// 按连在一起的整块认，用包围盒说是哪几块。挑好的做成新几何缓存起来，共享的原件不动。
import * as THREE from 'three';
import { geoOf } from '../art/gpt/index.js';

const DONE = new Map();
/** drop([x0, x1, y0, y1, z0, z1], 几个面) 返回真 = 这一块不要。tag 给这种挑法起个名（缓存用）。没有模型返回 null，交给 into / tinted 的 geo 就行 */
export function without(id, node, tag, drop) {
  const g = geoOf(id, node); if (!g) return null; const at = id + '/' + node + '/' + tag, had = DONE.get(at); if (had?.from === g) return had.geo;
  const P = g.attributes.position, I = g.index.array, up = new Map(), box = new Map(), key = (i) => P.getX(i).toFixed(3) + ',' + P.getY(i).toFixed(3) + ',' + P.getZ(i).toFixed(3), top = (k) => { while (up.get(k) !== k) k = up.get(k); return k; };
  for (let i = 0; i < P.count; i++) { const k = key(i); up.set(k, k); } for (let t = 0; t < I.length; t += 3) for (const j of [1, 2]) up.set(top(key(I[t + j])), top(key(I[t])));
  for (const k of up.keys()) { const r = top(k), b = box.get(r) || [9, -9, 9, -9, 9, -9]; k.split(',').forEach((v, j) => { b[j * 2] = Math.min(b[j * 2], +v); b[j * 2 + 1] = Math.max(b[j * 2 + 1], +v); }); box.set(r, b); }
  const n = new Map(), idx = [], roots = []; for (let t = 0; t < I.length; t += 3) { const r = top(key(I[t])); roots.push(r); n.set(r, (n.get(r) || 0) + 1); } const off = new Set([...box].filter(([r, b]) => drop(b, n.get(r) || 0)).map(([r]) => r)); roots.forEach((r, t) => { if (!off.has(r)) idx.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); });
  const geo = new THREE.BufferGeometry(); for (const a in g.attributes) geo.setAttribute(a, g.attributes[a]); geo.setIndex(idx); geo.name = at; geo.userData.shared = true; DONE.set(at, { from: g, geo }); return geo;
}
/** 有口子没封上的（扫把头底下是空的，从前面看得见里头）：每圈口子补一把扇形，颜色照边上的。给一份新的，原件不动 */
export function sealed(g) {
  const I = g.index.array, A = g.attributes, P = A.position, key = (i) => P.getX(i).toFixed(3) + ',' + P.getY(i).toFixed(3) + ',' + P.getZ(i).toFixed(3), all = new Map(), next = new Map(); for (let t = 0; t < I.length; t += 3) for (let j = 0; j < 3; j++) { const a = I[t + j], b = I[t + ((j + 1) % 3)]; all.set(key(a) + '|' + key(b), [a, b]); }
  for (const [k, [a, b]] of all) { const [x, y] = k.split('|'); if (!all.has(y + '|' + x)) next.set(x, [y, a, b]); } if (!next.size) return g; const out = Object.fromEntries(Object.keys(A).map((n) => [n, [...A[n].array]])), idx = [...I]; let n = P.count;
  while (next.size) {
    const E = []; let at = next.keys().next().value; while (next.has(at)) { const e = next.get(at); next.delete(at); E.push(e); at = e[0]; } if (E.length < 3) continue; const c = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), N = new THREE.Vector3(); for (const [, a] of E) c.add(v.fromBufferAttribute(P, a)); c.divideScalar(E.length);
    for (const [, a, b] of E) N.add(v.fromBufferAttribute(P, b).sub(c).cross(w.fromBufferAttribute(P, a).sub(c))); N.normalize(); const one = (i, p) => { for (const k in out) out[k].push(...(k === 'position' ? [p.x, p.y, p.z] : k === 'normal' ? [N.x, N.y, N.z] : [0, 1, 2].map((j) => A[k].array[i * 3 + j]))); return n++; }, mid = one(E[0][1], c); for (const [, a, b] of E) idx.push(one(b, v.fromBufferAttribute(P, b)), one(a, v.fromBufferAttribute(P, a)), mid);
  }
  const q = new THREE.BufferGeometry(); for (const k in out) q.setAttribute(k, new THREE.Float32BufferAttribute(out[k], 3)); q.setIndex(idx); return q;
}
