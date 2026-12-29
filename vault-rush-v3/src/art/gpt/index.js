// GPT 用 Blender 建的模型：同目录每个 <id>.js 是一份压缩数据（由打包脚本 pack.mjs 生成，别手改），这里负责解开。
//   model(id)        → { id, root, nodes, sockets, geo, size }；没有这个模型就返回 null，调用的地方接着用初稿
//   geoOf(id, node)  → 一块的几何（默认 body），给 InstancedMesh、合批用
//   whole(id)        → 所有零件按静止的样子并成一个几何（老物件那种“一件就是一个网格”的地方用）
//   into(k, id, o)   → 倒进 Kit / CityKit / 街上的 Grp，和别的零件并成一个网格
//   warm(ids)        → 进场前先解好，免得第一次用到时顿一下（一个约一两毫秒，同步）
// 几何和 Kit 拼出来的一模一样：position / normal / color / pbr 四个属性，配 toyMat（一批的配 toyInst）。
// 同一个模型只解一次，大家共用，标了 userData.shared，离场不会被释放。谁也不许改它的顶点，要变形先 clone。
// 单位米，正面朝 +Z，原点照任务表（一般是脚底中心）。nodes 里会动的零件静止时旋转全是 0，绕自己的原点转。
import * as THREE from 'three';
import { SURF } from '../kit.js';
import { ToyMaterial, toyMat } from '../materials.js';
import { KIND } from '../toyShader.js';

// ---------------------------------------------------------------- 区间编码
// 自己写一套而不用 meshopt：那个要带一份 wasm、要等它异步准备好，而且压出来大一倍多。
// 每个“是 / 否”按以往出现的比例收费，猜得越准越省。编码和解码走同一段 walk()，只是换了 io，不会两边对不上。
// 会影响解码结果的计算只许用加减乘除和开方：这几样在所有浏览器里一位不差，三角函数不是。
const RATE = Uint16Array.from({ length: 255 }, (_, n) => 65536 / (Math.min(n, 40) + 1.7)), CTX = 16384;
/** 概率表：越用越准 */
export class Odds {
  constructor() { this.p = new Uint16Array(CTX).fill(32768); this.n = new Uint8Array(CTX); }
  hit(c, y) { const n = this.n[c]; this.p[c] += Math.trunc(((y ? 65472 : 64) - this.p[c]) * RATE[n] / 65536); if (n < 250) this.n[c]++; }
}
class Reader extends Odds {
  constructor(b64) { super(); const s = atob(b64); this.b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) this.b[i] = s.charCodeAt(i); this.i = 0; this.lo = 0; this.hi = 0xffffffff; this.x = 0; for (let i = 0; i < 4; i++) this.x = (this.x << 8 | (this.b[this.i++] ?? 0)) >>> 0; }
  bit(c) {
    const r = this.hi - this.lo, p = this.p[c], mid = this.lo + (r >>> 16) * p + ((r & 65535) * p >>> 16), y = this.x <= mid; y ? (this.hi = mid) : (this.lo = mid + 1); this.hit(c, y);
    while (((this.lo ^ this.hi) & 0xff000000) === 0) { this.lo = this.lo << 8 >>> 0; this.hi = (this.hi << 8 | 255) >>> 0; this.x = (this.x << 8 | (this.b[this.i++] ?? 0)) >>> 0; }
    return y;
  }
}
const NB = 128; // 一个整数占多少格概率
/** 非负整数：先报有几位，再报高两位（各有各的概率），余下的低位 */
function uint(io, c, v = 0) {
  const w = v + 1, k = 31 - Math.clz32(w); let n = 0; while (io.bit(c + n, k > n)) n++;
  let x = 1; for (let i = n - 1; i >= 0; i--) x = x << 1 | io.bit(x < 4 ? c + 32 + n * 4 + x : c + 24 + Math.min(i, 5), w >> i & 1);
  return x - 1;
}
/** 有正负的 */
function int(io, c, v = 0) { const a = uint(io, c, Math.abs(v)); return a && io.bit(c + 30, v < 0) ? -a : a; }
const mag = (r) => { r = Math.abs(r); return r < 1 ? 0 : r < 4 ? 1 : r < 24 ? 2 : 3; };

// 概率表怎么分
const C = { seed: 0, near1: 16, near2: 80, fresh: 144, edge: 176, sameM: 208, w0: 216, w1: 240, pick: 280, flat: 300, mode: 310, far: 512, mat: 640, pos: 1024, nrm: 4096, col: 6144 };

/**
 * 一块几何的顶点和三角形。沿着已有的边一片一片往外长：先猜这条边对面是不是边界上现成的点，不是就是新点，
 * 新点的位置按平行四边形猜，只记差多少。硬边、换材质只在过那条边时记一笔。
 * io 读或写；T 三角形数；M 材质数；src 只有打包时给：要写的内容从它那里问。返回 { tv 顶点号, tw 法线组号, tm 材质, tc 第几个零件, X 整数坐标, wv 法线组属于哪个顶点 }
 */
export function walk(io, T, M, src = null) {
  const tv = new Uint32Array(T * 3), tw = new Uint32Array(T * 3), tm = new Uint8Array(T), tc = new Uint16Array(T), X = [], wv = [], fan = [], outs = [], ins = [], gates = [], p = [0, 0, 0];
  let n = 0, comp = -1, big = 2, home = [0, 0, 0];
  const newV = (s) => { let b = big; const i = X.length / 3; for (let k = 0; k < 3; k++) { const r = int(io, C.pos + (k * 4 + b) * NB, src ? src.P[s * 3 + k] - p[k] : 0); X.push(p[k] + r); b = mag(r); big = k ? Math.max(big, b) : b; } fan.push([]); outs.push([]); ins.push([]); if (src) src.vm[s] = i; return i; };
  const newW = (v, s) => { const i = wv.length; wv.push(v); fan[v].push(i); if (src) { src.wm[s] = i; src.ws.push(s); } return i; };
  const anyW = (v, not, s) => { const f = fan[v], want = src ? src.wm[s] : -1; for (let i = f.length - 1, j = 0; i >= 0; i--) if (f[i] !== not && io.bit(C.pick + Math.min(j++, 7), f[i] === want)) return f[i]; return newW(v, s); };
  const newM = (s) => (M > 1 ? uint(io, C.mat, s) : 0);
  const has = (a, b) => outs[a].includes(b), link = (a, b, i) => { outs[a].push(b); ins[b].push(a); if (i >= 0) gates.push(i); }; // 一个点周围没几条边，挨个看比查表快
  const emit = (a, b, c, x, y, z, m, go) => { const i = n * 3; tv[i] = a; tv[i + 1] = b; tv[i + 2] = c; tw[i] = x; tw[i + 1] = y; tw[i + 2] = z; tm[n] = m; tc[n] = comp; n++; link(a, b, go ? i : -1); link(b, c, i + 1); link(c, a, i + 2); };
  const near = (x, l) => { if (x < 0) return 4; const a = X[x * 3] - p[0], b = X[x * 3 + 1] - p[1], c = X[x * 3 + 2] - p[2], d = a * a + b * b + c * c; return d < l * 0.06 ? 0 : d < l * 0.6 ? 1 : d < l * 4 ? 2 : 3; };
  /** 两个面折了多少，分五档：过硬边时法线多半要换 */
  const fold = (a, b, c, d) => { const s = (i, j, k) => X[i * 3 + k] - X[j * 3 + k], ux = s(b, a, 0), uy = s(b, a, 1), uz = s(b, a, 2), vx = s(c, a, 0), vy = s(c, a, 1), vz = s(c, a, 2), wx = s(d, a, 0), wy = s(d, a, 1), wz = s(d, a, 2);
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, mx = wy * uz - wz * uy, my = wz * ux - wx * uz, mz = wx * uy - wy * ux, q = (nx * mx + ny * my + nz * mz) / (Math.sqrt((nx * nx + ny * ny + nz * nz) * (mx * mx + my * my + mz * mz)) || 1); return q > 0.94 ? 0 : q > 0.8 ? 1 : q > 0.6 ? 2 : q > 0.1 ? 3 : 4; };
  while (n < T) {
    if (!gates.length) { // 另起一个零件
      comp++; const cur = src?.seed(), v = []; p[0] = home[0]; p[1] = home[1]; p[2] = home[2];
      for (let k = 0; k < 3; k++) { const s = src ? cur.v[k] : 0, id = src ? src.vm[s] : -1; v[k] = X.length && io.bit(C.seed + k, id >= 0) ? X.length / 3 - 1 - uint(io, C.far, X.length / 3 - 1 - id) : newV(s); if (!k) home = X.slice(v[0] * 3, v[0] * 3 + 3); for (let q = 0; q < 3; q++) p[q] = X[v[k] * 3 + q]; }
      const m = newM(cur?.m), w = v.map((a, k) => anyW(a, -1, cur?.w[k])); emit(v[0], v[1], v[2], w[0], w[1], w[2], m, true); continue;
    }
    const g = gates.pop(), t = (g / 3) | 0, c = g % 3, j = t * 3 + (c + 1) % 3, u = tv[g], v = tv[j], o = tv[t * 3 + (c + 2) % 3]; if (has(v, u)) continue;
    let l = 0; for (let k = 0; k < 3; k++) { const a = X[u * 3 + k], b = X[v * 3 + k]; p[k] = a + b - X[o * 3 + k]; l += (a - b) * (a - b); }
    const cur = src ? src.gate(v, u) : null, want = cur ? src.vm[cur.v[2]] : -2; let A = -1, B = -1, w;
    for (let i = ins[u].length - 1; i >= 0; i--) { const x = ins[u][i]; if (x !== v && !has(u, x)) { A = x; break; } }
    for (let i = outs[v].length - 1; i >= 0; i--) { const x = outs[v][i]; if (x !== u && !has(x, v)) { B = x; break; } }
    const a = near(A, l), b = near(B, l), q = a * 5 + b + (A === B ? 25 : 0);
    if (A >= 0 && io.bit(C.near1 + q, want === A)) w = A; else if (B >= 0 && B !== A && io.bit(C.near2 + q, want === B)) w = B; else if (io.bit(C.fresh + a * 5 + b, want === -1)) w = -1; else if (io.bit(C.edge, !cur && !!src)) continue; else w = X.length / 3 - 1 - uint(io, C.far, X.length / 3 - 1 - want);
    const old = w >= 0; if (!old) w = newV(cur?.v[2]);
    const same = M < 2 || io.bit(C.sameM, cur?.m === tm[t]), m = same ? tm[t] : newM(cur?.m), f = fold(v, u, w, o) + (same ? 0 : 5), gv = tw[j], gu = tw[g];
    const x = io.bit(C.w0 + f, src && src.wm[cur.w[0]] === gv) ? gv : -1, y = io.bit(C.w1 + f + (x < 0 ? 10 : 0), src && src.wm[cur.w[1]] === gu) ? gu : -1;
    emit(v, u, w, x < 0 ? anyW(v, gv, cur?.w[0]) : x, y < 0 ? anyW(u, gu, cur?.w[1]) : y, old ? anyW(w, -1, cur?.w[2]) : newW(w, cur?.w[2]), m, false);
  }
  return { T, tv, tw, tm, tc, X, wv };
}
/** 夹角的近似（弧度），误差千分之一以内；不用 Math.acos，理由见上 */
const angle = (c) => { const a = Math.min(1, Math.abs(c)), r = Math.sqrt(1 - a) * (1.5707288 + a * (-0.2121144 + a * (0.074261 - 0.0187293 * a))); return c < 0 ? 3.14159265 - r : r; };
/** 光看形状，每个法线组的法线该朝哪：把用到它的面加起来。by 0 按面积 1 按夹角（Blender 默认） */
export function guess(G, by) {
  const { T, tv, tw, X, wv } = G, N = new Float64Array(wv.length * 3), e = new Float64Array(9);
  for (let t = 0; t < T; t++) {
    for (let k = 0; k < 3; k++) { const a = tv[t * 3 + k] * 3, b = tv[t * 3 + (k + 1) % 3] * 3; let l = 0; for (let q = 0; q < 3; q++) { const d = X[b + q] - X[a + q]; e[k * 3 + q] = d; l += d * d; } l = Math.sqrt(l) || 1; if (by) for (let q = 0; q < 3; q++) e[k * 3 + q] /= l; }
    let x = e[1] * e[5] - e[2] * e[4], y = e[2] * e[3] - e[0] * e[5], z = e[0] * e[4] - e[1] * e[3]; if (by) { const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l; }
    for (let k = 0; k < 3; k++) { const h = (k + 2) % 3, s = by ? angle(-(e[k * 3] * e[h * 3] + e[k * 3 + 1] * e[h * 3 + 1] + e[k * 3 + 2] * e[h * 3 + 2])) : 1, w = tw[t * 3 + k] * 3; N[w] += x * s; N[w + 1] += y * s; N[w + 2] += z * s; }
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.sqrt(N[i] * N[i] + N[i + 1] * N[i + 1] + N[i + 2] * N[i + 2]); if (l > 1e-9) { N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } else { N[i] = N[i + 2] = 0; N[i + 1] = 1; } }
  return N;
}
/** 以猜的法线为正中的八面体坐标：差得越少数越小。to 为真：世界 → 坐标（打包用），否则坐标 → 世界。直接改写 v */
export function turn(N, i, v, to) {
  const x = N[i], y = N[i + 1], z = N[i + 2], s = z < 0 ? -1 : 1, a = -1 / (s + z), b = x * y * a, t = [1 + s * x * x * a, s * b, -s * x, b, s + y * y * a, -y]; let [p, q, r] = v;
  if (to) { v = [p * t[0] + q * t[1] + r * t[2], p * t[3] + q * t[4] + r * t[5], p * x + q * y + r * z]; const l = Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) || 1; p = v[0] / l; q = v[1] / l; if (v[2] < 0) [p, q] = [(1 - Math.abs(q)) * (p < 0 ? -1 : 1), (1 - Math.abs(p)) * (q < 0 ? -1 : 1)]; return [p, q]; }
  r = 1 - Math.abs(p) - Math.abs(q); if (r < 0) [p, q] = [(1 - Math.abs(q)) * (p < 0 ? -1 : 1), (1 - Math.abs(p)) * (q < 0 ? -1 : 1)];
  const l = Math.sqrt(p * p + q * q + r * r); p /= l; q /= l; r /= l; return [p * t[0] + q * t[3] + r * x, p * t[1] + q * t[4] + r * y, p * t[2] + q * t[5] + r * z];
}
export const NQ = 96, CQ = 63; // 法线一格约半度；顶点色每个通道 64 级（按眼睛看的明暗分）
/** 法线：猜的和真的差多少。R 只有打包时给：每个法线组的 [a, b] */
export function normals(io, G, R = null) {
  const by = +io.bit(C.mode, R?.by === 1), N = guess(G, by), n = G.wv.length; let last = 0, a, b;
  for (let i = 0; i < n; i++) { const r = R?.[i], z = io.bit(C.flat + last, !!r && !r[0] && !r[1]); last = (last << 1 | +z) & 3; if (z) continue; a = int(io, C.nrm + (last & 1) * NB, r?.[0]); b = int(io, C.nrm + (2 + mag(a)) * NB, r?.[1]); const v = turn(N, i * 3, [a / NQ, b / NQ, 0], false); N[i * 3] = v[0]; N[i * 3 + 1] = v[1]; N[i * 3 + 2] = v[2]; }
  return N;
}
/** 顶点色（乘在材质本色上，1 = 不变）。only[m] 这种材质有没有；S 只有打包时给：每个法线组的三个整数 */
export function tints(io, G, only, S = null) {
  const n = G.wv.length, K = new Uint8Array(n * 3).fill(CQ), got = new Uint8Array(n); if (!only.some(Boolean)) return K;
  for (let t = 0; t < G.T; t++) if (only[G.tm[t]]) for (let k = 0; k < 3; k++) {
    const w = G.tw[t * 3 + k]; if (got[w]) continue; let c = 0, s = [0, 0, 0]; for (let q = 1; q < 3; q++) { const o = G.tw[t * 3 + (k + q) % 3]; if (got[o]) { c++; for (let h = 0; h < 3; h++) s[h] += K[o * 3 + h]; } } if (!c && w) { c = 1; for (let h = 0; h < 3; h++) s[h] = K[w * 3 - 3 + h]; }
    let d = 0; for (let h = 0; h < 3; h++) { const g = Math.min(CQ, Math.max(0, (c ? Math.round(s[h] / c) : CQ) + d)), r = int(io, C.col + (h * 4 + mag(d)) * NB, S ? S[w * 3 + h] - g : 0); K[w * 3 + h] = g + r; d = r + (h ? d : 0); } got[w] = 1;
  }
  return K;
}

// ---------------------------------------------------------------- 整数 → 能画的几何
const _c = new THREE.Color(), LIN = Float32Array.from({ length: CQ + 1 }, (_, i) => _c.setRGB(i / CQ, 0, 0, THREE.SRGBColorSpace).r), WOOD = [-KIND.woodX, -KIND.woodY, -KIND.woodZ];
/** 材质写成 '表面 十六进制颜色 [*]'，带 * 的有顶点色 */
export const surfOf = (s) => { const [k, c, v] = s.split(' '); if (!SURF[k]) throw new Error('未知表面 ' + k); return { name: k, pbr: SURF[k], rgb: _c.set('#' + c).toArray(), vc: v === '*' }; };
// 换装动画按原表面的分组和顺序飞入。替换料留在解码缓存里，等 into 按老顺序装好再写入 Kit。
const finishes = new WeakMap();
function bake(G, N, K, mats, step, ao, finish, node) {
  const coat = finish && [];
  // 每个零件：木纹顺着最长边（和 Kit 一样按材质分开看），底下和朝下的面略暗一点
  const { T, tv, tw, tm, tc, X } = G, nm = mats.length, box = new Map(); for (let t = 0; t < T; t++) { const key = tc[t] * nm + tm[t]; let b = box.get(key); if (!b) box.set(key, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])); for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) { const x = X[tv[t * 3 + k] * 3 + q]; if (x < b[q]) b[q] = x; if (x > b[q + 3]) b[q + 3] = x; } }
  for (const [key, b] of box) { const [x, y, z] = [b[3] - b[0], b[4] - b[1], b[5] - b[2]]; const axis = y > x && y > z ? 1 : z > x ? 2 : 0; b.grain = WOOD[axis]; if (finish) b.surface = finish(node, key % nm, axis, b[4] * step); }
  const nw = G.wv.length, head = new Int32Array(nw).fill(-1), next = [], sig = [], P = new Float32Array(T * 9), Q = P.slice(), H = P.slice(), B = P.slice(), I = new Uint32Array(T * 3); let n = 0;
  for (let t = 0; t < T; t++) {
    const m = mats[tm[t]], part = tc[t] * nm + tm[t], b = box.get(part), wood = m.pbr[2] === WOOD[0], shade = ao > 0 && m.pbr[2] <= 0, key = wood || shade ? part : -1 - tm[t], y0 = b[1], hh = Math.max(1, b[4] - b[1]);
    for (let k = 0; k < 3; k++) {
      const w = tw[t * 3 + k]; let i = head[w]; while (i >= 0 && sig[i] !== key) i = next[i];
      if (i < 0) { i = n++; next[i] = head[w]; head[w] = i; sig[i] = key; const v = tv[t * 3 + k] * 3, d = shade ? 1 - ao * (0.55 * (1 - (X[v + 1] - y0) / hh) + 0.45 * Math.max(0, -N[w * 3 + 1])) : 1; // 和 Kit 的假遮蔽同一条公式
        for (let q = 0; q < 3; q++) { const j = i * 3 + q; P[j] = X[v + q] * step; Q[j] = N[w * 3 + q]; H[j] = m.rgb[q] * d * (m.vc ? LIN[K[w * 3 + q]] : 1); } B[i * 3] = m.pbr[0]; B[i * 3 + 1] = m.pbr[1]; B[i * 3 + 2] = wood ? b.grain : m.pbr[2]; if (coat) coat[i] = b.surface; }
      I[t * 3 + k] = i;
    }
  }
  const g = new THREE.BufferGeometry(); for (const [a, l] of [['position', P], ['normal', Q], ['color', H], ['pbr', B]]) g.setAttribute(a, new THREE.BufferAttribute(l.slice(0, n * 3), 3)); // 次序和 Kit 一样，合批靠它
  if (coat) finishes.set(g, coat);
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? I : new Uint16Array(I), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.shared = true; return g;
}
/** 解开一份数据 → 每块一个几何，次序同 d.parts */
export function decode(d, finish) {
  if (d.v !== 1) throw new Error(`模型 ${d.id} 的格式是第 ${d.v} 版，这里只认第 1 版，重新打包一次`);
  const io = new Reader(d.d), mats = d.mats.map(surfOf), only = mats.map((m) => m.vc);
  return d.parts.map((p) => { const G = walk(io, p.tris, mats.length), N = normals(io, G), K = tints(io, G, only), g = bake(G, N, K, mats, d.step, d.ao, finish, p.n); g.name = d.id + (p.n ? '.' + p.n : ''); return g; });
}

// ---------------------------------------------------------------- 贴花：一个模型最多一张小图（任务表写了 decal 的才有），单独一个网格
function decalOf(d) {
  const { img, p, i } = d.decal, n = p.length / 8, A = (k, w, s) => new THREE.Float32BufferAttribute(Float32Array.from({ length: n * w }, (_, j) => p[((j / w) | 0) * 8 + k + (j % w)] * s), w), g = new THREE.BufferGeometry();
  g.setAttribute('position', A(0, 3, d.step)); g.setAttribute('normal', A(3, 3, 1 / 127)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('pbr', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => SURF[d.decal.s]).flat(), 3)); g.setAttribute('uv', A(6, 2, 1 / 4096)); g.setIndex(i); g.computeBoundingSphere(); g.userData.shared = true;
  const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; t.userData.shared = true; const im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; }; im.src = img; // 图是内嵌的，下一拍就到
  const m = new ToyMaterial({ map: t, transparent: true, alphaTest: 0.02, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.userData.shared = true; return { g, m };
}

// ---------------------------------------------------------------- 取用
let FILES = {}; try { FILES = import.meta.glob(['./*.js', '!./index.js'], { eager: true, import: 'default' }); } catch { /* 不经过 vite（node 里跑测试）时没有这个功能，要用的模型由 register 塞进来 */ }
const DATA = new Map(Object.values(FILES).map((d) => [d.id, d])), OPEN = new Map();
/** 手工塞一份数据进来：测试和样品用 */
export const register = (d) => { DATA.set(d.id, d); OPEN.delete(d.id); };
export const has = (id) => DATA.has(id);
export const list = () => [...DATA.keys()];
// 街坊可能先被预热或单独取过手里的东西。第一次指定选料函数时才把原版换成人物版。
function open(id, surface) {
  let o = OPEN.get(id); if (o !== undefined && (!surface || !o || o.surface === surface)) return o; const d = DATA.get(id); if (!d) return null; // 没有的不记账：样品可能晚一点才塞进来
  try { const g = decode(d, surface?.(d)); o = { d, surface, geo: new Map(d.parts.map((p, i) => [p.n || 'body', g[i]])), decal: d.decal ? decalOf(d) : null }; } catch (e) { console.error(`模型 ${id} 解不开，先用初稿`, e); o = null; }
  OPEN.set(id, o); return o;
}
export const warm = (ids = list()) => { for (const id of ids) open(id); };
/** 一块的几何。没有这个模型、没有这一块都返回 null */
export const geoOf = (id, node = 'body', surface) => open(id, surface)?.geo.get(node) || null;
/** 整件并成一个几何：会动的零件停在静止的位置。只有 body 的就是 body 本身 */
export function whole(id) {
  const o = open(id); if (!o) return null; if (o.whole) return o.whole; if (o.geo.size === 1 && o.geo.has('body')) return (o.whole = o.geo.get('body'));
  const at = new Map([['', [0, 0, 0]]]), L = o.d.parts.map((p) => { const [up, ...v] = p.at || ['', 0, 0, 0], w = v.map((x, k) => x + at.get(up)[k]); at.set(p.n, w); return [o.geo.get(p.n || 'body'), w]; }), nv = L.reduce((s, [g]) => s + g.attributes.position.count, 0), out = new THREE.BufferGeometry(), I = [];
  for (const k of ['position', 'normal', 'color', 'pbr']) { const a = new Float32Array(nv * 3); let n = 0; for (const [g, w] of L) { const b = g.attributes[k].array; a.set(b, n); if (k === 'position') for (let i = 0; i < b.length; i++) a[n + i] += w[i % 3]; n += b.length; } out.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
  let n = 0; for (const [g] of L) { for (const i of g.index.array) I.push(i + n); n += g.attributes.position.count; } out.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1)); out.computeBoundingSphere(); out.computeBoundingBox(); out.userData.shared = true; out.name = id; return (o.whole = out);
}
/**
 * 摆一个出来：几何共用，壳子每次新的。nodes.body 是不动的主体，nodes.xxx 是 N_xxx，sockets.xxx 是 S_xxx（空物体，往上挂东西）。
 * material 换材质（街上每块店有自己的一份）；cast / receive 投影和接影
 */
export function model(id, { material = toyMat, cast = true, receive = true } = {}) {
  const o = open(id); if (!o) return null; const { d } = o, root = new THREE.Group(), nodes = {}, sockets = {}, put = (q, name, [up, x, y, z], bag) => { q.name = name; q.position.set(x, y, z); bag[name] = q; (up ? nodes[up] : root).add(q); };
  root.name = id; for (const p of d.parts) { const m = new THREE.Mesh(o.geo.get(p.n || 'body'), material); m.castShadow = cast; m.receiveShadow = receive; put(m, p.n || 'body', p.at || ['', 0, 0, 0], nodes); }
  for (const s of d.sockets || []) { const q = new THREE.Object3D(); if (s.q) q.quaternion.set(...s.q); put(q, s.n, s.at, sockets); }
  if (o.decal) { const m = new THREE.Mesh(o.decal.g, o.decal.m); m.receiveShadow = receive; m.name = 'decal'; (d.decal.up ? nodes[d.decal.up] : root).add(m); }
  return { id, root, nodes, sockets, geo: nodes.body?.geometry || null, size: d.size };
}

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
/**
 * 倒进一个合并器（Kit、CityKit、街上的 Grp 都行），和别的零件并成一个网格：into(c, 'pot', { x, y, z, ry, s, node, cast })。
 * node 写 '*' 是整件一起；geo 直接给一份几何（已经磨圆、改过形的），就不按编号找。每种表面加一次，颜色逐点给，投影替身由 Grp 自己照样挑。返回 false 表示没有这个模型，用初稿
 */
export function into(k, id, { node = 'body', geo = null, ...o } = {}) {
  const g = geo || (node === '*' ? whole(id) : geoOf(id, node)); if (!g) return false; const { position: P, normal: N, color: H, pbr: B } = g.attributes, I = g.index.array, by = new Map();
  for (let t = 0; t < I.length; t += 3) { const v = I[t], key = B.getX(v) + ',' + B.getY(v) + ',' + B.getZ(v); (by.get(key) || by.set(key, []).get(key)).push(I[t], I[t + 1], I[t + 2]); }
  const coat = finishes.get(g);
  for (const l of by.values()) {
    const at = new Map(), idx = l.map((v) => at.get(v) ?? (at.set(v, at.size), at.size - 1)), src = [...at.keys()], q = new THREE.BufferGeometry(), v0 = src[0], pick = (A) => new THREE.Float32BufferAttribute(src.flatMap((v) => [A.getX(v), A.getY(v), A.getZ(v)]), 3); q.setAttribute('position', pick(P)); q.setAttribute('normal', pick(N)); q.setIndex(idx);
    let i = 0, z = B.getZ(v0); if (WOOD.includes(z)) { // 木纹朝向跟着摆放一起转；多一点零头是不让 Kit 再按整块重挑一次
      _v.set(+(z === WOOD[0]), +(z === WOOD[1]), +(z === WOOD[2])).transformDirection(_m.makeRotationFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ')).premultiply(k.M || k.k.M)); const a = Math.abs(_v.x), b = Math.abs(_v.y), c = Math.abs(_v.z); z = WOOD[b > a && b > c ? 1 : c > a ? 2 : 0] - 0.001;
    }
    const start = coat && k.pbr.length;
    k.add(q, () => _c.fromBufferAttribute(H, src[i++]), [B.getX(v0), B.getY(v0), z], { ...o, ao: 0 });
    if (coat) for (let j = 0, a = start; j < i; j++, a += 3) {
      const s = coat[src[j]]; if (s) { k.pbr[a] = s[0]; k.pbr[a + 1] = s[1]; k.pbr[a + 2] = s[2]; }
    }
  }
  return true;
}
