// 定稿模型搬进游戏前的三样小修：换颜色、挪点、磨圆。原件是大家共用的，这里每样都出一份新的，不动原来那份。
import * as THREE from 'three';
import { geoOf, has } from './gpt/index.js';
import { SURF } from './kit.js';
import { soften } from './soften.js';
import { toyTier } from './toyShader.js';

const _c = new THREE.Color(), lin = (h) => _c.set(h).toArray(), long = (a) => Math.hypot(a[0], a[1], a[2]);
/** 换颜色 [模型里的, 换成, 表面, 像到几成就算]：顶点色 = 本色 × 明暗，所以比三个通道的比例，明暗留着。每个点只换一次（kitGpt.js 的 recolor 不肯把漆换成金，这里可以）。顶点上另外画过颜色的要放宽最后那个数 */
export function tint(g, L) {
  const q = g.clone(), C = q.attributes.color, S = q.attributes.pbr, T = L.map(([a, b, s, near = 0.9997]) => { const f = lin(a), t = lin(b); return [f, t, SURF[s], long(f), near]; }); q.userData = {};
  for (let i = 0; i < C.count; i++) { const v = [C.getX(i), C.getY(i), C.getZ(i)], l = long(v); for (const [a, b, s, la, near] of T) { if (!l || (v[0] * a[0] + v[1] * a[1] + v[2] * a[2]) / l / la < near) continue; const k = l / la; C.setXYZ(i, b[0] * k, b[1] * k, b[2] * k); S.setXYZ(i, ...s); break; } } return q;
}
/** 定稿真的能用（文件在，而且解得开）。位置、挂点跟着换的地方要问这个，别只问 has：不然形状退回了初稿，位置还是定稿的 */
export const ready = (id, node = 'body') => has(id) && !!geoOf(id, node);
/** 逐点挪：fn(点) 直接改 */
export const moved = (g, fn) => { const q = g.clone(), P = q.attributes.position, v = new THREE.Vector3(); q.userData = {}; for (let i = 0; i < P.count; i++) { fn(v.fromBufferAttribute(P, i)); P.setXYZ(i, v.x, v.y, v.z); } q.computeBoundingSphere(); q.computeBoundingBox(); return q; };
/** 高画质磨圆，中低档用原样（面数正好在预算里）。方板子别磨，会鼓成枕头 */
export const fine = (g, tol = 0.005, crease = 50) => (toyTier.hi ? soften(g, { tol, crease }) : g);
/** 只把挑中的那些小东西磨圆（果子、杯子），别的原样：pick 同 only 的 keep。中低档原样返回 */
export const plump = (g, pick, tol = 0.002) => (toyTier.hi ? [only(g, (...a) => !pick(...a)), soften(only(g, pick), { tol, crease: 180 })] : [g]);
/** 停电的晚上：自己发光的面全灭 */
export function unlit(g) { const q = g.clone(), C = q.attributes.color, S = q.attributes.pbr; q.userData = {}; for (let i = 0; i < S.count; i++) if (S.getZ(i) > 0) { S.setXYZ(i, 0.58, 0, 0); C.setXYZ(i, C.getX(i) * 0.3, C.getY(i) * 0.3, C.getZ(i) * 0.34); } return q; }
/** 按表面挑三角形：keep(颜色 [r,g,b] 线性, 表面 [糙, 金, 光], 三个点的平均位置) 为真的留下 */
export function only(g, keep) {
  const { position: P, color: C, pbr: S } = g.attributes, I = g.index.array, out = [], v = (A, i) => [A.getX(i), A.getY(i), A.getZ(i)]; for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; if (keep(v(C, a), v(S, a), [0, 1, 2].map((k) => (P.getComponent(a, k) + P.getComponent(b, k) + P.getComponent(c, k)) / 3))) out.push(a, b, c); }
  const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1)); return q;
}
const memo = new Map();
/** 会动的零件单独一个网格，几何只做一次：key 起个不重的名字 */
export const once = (key, raw, make) => { let o = memo.get(key); if (!o || o.raw !== raw) { o = { raw, g: make(raw) }; o.g.userData.shared = true; memo.set(key, o); } return o.g; };
