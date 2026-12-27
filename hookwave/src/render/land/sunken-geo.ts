// 沉在水里、一眼认得出的大件：静海里悬着的三角钢琴，风暴海里系泊的收雷线圈，深水里的发光水母。单位米。
// 顶点属性 kw：x = 材质号 + 明暗(0~0.95)，y = 随流摆动的权重。材质号的含义见 sunken.ts 的片元。
import * as THREE from 'three';
import type { Rng } from '../../core/rng';
import { TAU } from '../../core/math';
import { Mesh3, type V } from './seabed-geo';

export const MAT = { LACQ: 0, GOLD: 1, BLACK: 2, KEYS: 3, STRING: 4, HAZARD: 5, COIL: 6, STEEL: 7, RUST: 8, ARC: 9, POLYP: 10, PAPER: 11 } as const;
const tri = (m: Mesh3, a: V, b: V, c: V, k: number, w = 0) => { const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize().toArray() as V; m.i.push(m.v(a, n, k, w), m.v(b, n, k, w), m.v(c, n, k, w)); };
const quad = (m: Mesh3, a: V, b: V, c: V, d: V, k: number, w = 0) => { tri(m, a, b, c, k, w); tri(m, a, c, d, k, w); };
type Map3 = (p: V) => V;
const same: Map3 = (p) => p;
function box(m: Mesh3, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, k: number, f: Map3 = same) {
  const P = (x: number, y: number, z: number): V => f([x, y, z]), a = P(x0, y0, z0), b = P(x1, y0, z0), c = P(x1, y0, z1), d = P(x0, y0, z1), e = P(x0, y1, z0), g = P(x1, y1, z0), h = P(x1, y1, z1), i = P(x0, y1, z1);
  quad(m, a, b, c, d, k); quad(m, e, i, h, g, k); quad(m, a, e, g, b, k); quad(m, b, g, h, c, k); quad(m, c, h, i, d, k); quad(m, d, i, e, a, k);
}
/** 平面轮廓拉成一块板；kt 顶面、ks 侧面、kb 底面的材质 */
function slab(m: Mesh3, O: [number, number][], y0: number, y1: number, kt: number, ks: number, kb: number, f: Map3 = same) {
  const T = THREE.ShapeUtils.triangulateShape(O.map(([x, z]) => new THREE.Vector2(x, z)), []), P = (i: number, y: number): V => f([O[i]![0], y, O[i]![1]]);
  for (const [a, b, c] of T as [number, number, number][]) { tri(m, P(a, y1), P(c, y1), P(b, y1), kt); tri(m, P(a, y0), P(b, y0), P(c, y0), kb); }
  O.forEach((_, i) => { const j = (i + 1) % O.length; quad(m, P(i, y0), P(i, y1), P(j, y1), P(j, y0), ks); });
}
/** 三角钢琴的俯视轮廓：键盘在 z=0，低音侧（x 负）是直边，高音侧收成那条弯腰 */
const BODY: [number, number][] = [[-0.76, 0], [-0.76, 1.2], [-0.76, 2.28], [-0.71, 2.5], [-0.57, 2.63], [-0.38, 2.64], [-0.2, 2.54], [-0.07, 2.35], [0, 2.08], [0.04, 1.8], [0.11, 1.52], [0.25, 1.28], [0.45, 1.1], [0.63, 0.92], [0.73, 0.7], [0.76, 0.45], [0.76, 0]];
const inset = (O: [number, number][], d: number): [number, number][] => O.map((p, i) => { const a = O[(i + O.length - 1) % O.length]!, b = O[(i + 1) % O.length]!, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [p[0] + (dz / l) * d, p[1] - (dx / l) * d]; });

export function pianoGeo(r: Rng, fine: boolean): THREE.BufferGeometry {
  const m = new Mesh3(), L = MAT.LACQ, B = MAT.BLACK, IN = inset(BODY, 0.055), lid = 0.78;
  slab(m, BODY, 0, 0.05, L + 0.5, L + 0.6, L + 0.3); // 底板
  BODY.forEach((p, i) => { const j = (i + 1) % BODY.length, q = BODY[j]!, a = IN[i]!, b = IN[j]!, y = 0.36; quad(m, [p[0], 0.05, p[1]], [p[0], y, p[1]], [q[0], y, q[1]], [q[0], 0.05, q[1]], L + 0.8); quad(m, [p[0], y, p[1]], [a[0], y, a[1]], [b[0], y, b[1]], [q[0], y, q[1]], L + 0.95); quad(m, [a[0], y, a[1]], [a[0], 0.2, a[1]], [b[0], 0.2, b[1]], [b[0], y, b[1]], L + 0.55); });
  slab(m, IN, 0.18, 0.22, MAT.GOLD + 0.7, MAT.GOLD + 0.4, MAT.GOLD + 0.2);
  for (let i = 0; i < 9; i++) { const x = -0.6 + i * 0.12, z = [2.3, 2.42, 2.4, 2.25, 1.98, 1.6, 1.25, 1.05, 0.85][i]!; box(m, x - 0.018, x + 0.018, 0.22, 0.25, 0.42, z, MAT.GOLD + 0.95); } // 铸铁骨架的肋
  for (let i = 0, n = fine ? 26 : 14; i < n; i++) { const t = i / (n - 1), x = -0.64 + t * 1.26, z = 0.36 + (t < 0.35 ? 2.02 : 2.02 - Math.pow((t - 0.35) / 0.65, 0.8) * 1.72); m.pipe([[x, 0.285, 0.3], [x - 0.05 * (1 - t), 0.285, z]], [0.0075, 0.0075], 3, [MAT.STRING + t * 0.9, MAT.STRING + t * 0.9], [], false); }
  // 琴盖：铰链在直边，掀起来像一面帆
  const c = Math.cos(lid), e = Math.sin(lid), up: Map3 = (p) => { const x = p[0] + 0.76, y = p[1] - 0.37; return [-0.76 + x * c - y * e, 0.37 + x * e + y * c, p[2]]; }; slab(m, BODY.map(([x, z]) => [x, Math.max(z, 0.42)] as [number, number]).filter((p, i, a) => !i || p[0] !== a[i - 1]![0] || p[1] !== a[i - 1]![1]), 0.37, 0.4, L + 0.9, L + 0.95, L + 0.75, up);
  { const t = up([0.6, 0.37, 0.75]); m.pipe([[0.68, 0.34, 0.72], t], [0.016, 0.014], 5, [L + 0.7, L + 0.8]); }
  // 键床、键盘、黑键、谱架、踏板
  box(m, -0.76, 0.76, 0.02, 0.17, -0.3, 0, L + 0.8); for (const s of [-1, 1]) box(m, s > 0 ? 0.67 : -0.76, s > 0 ? 0.76 : -0.67, 0.17, 0.29, -0.3, 0, L + 0.9); box(m, -0.67, 0.67, 0.17, 0.205, -0.275, -0.01, MAT.KEYS + 0.8); box(m, -0.67, 0.67, 0.17, 0.4, -0.02, 0.03, B + 0.5);
  for (let o = 0, kw = 1.34 / 28; o < 28; o++) if (o < 27 && ![2, 6].includes(o % 7)) box(m, -0.67 + (o + 1) * kw - 0.0095, -0.67 + (o + 1) * kw + 0.0095, 0.205, 0.228, -0.16, -0.02, B + 0.8);
  quad(m, [-0.42, 0.4, 0.16], [0.42, 0.4, 0.16], [0.36, 0.68, 0.26], [-0.36, 0.68, 0.26], L + 0.85); box(m, -0.4, 0.4, 0.37, 0.4, 0.1, 0.3, L + 0.8);
  for (const [x, z] of [[-0.62, 0.16], [0.62, 0.16], [-0.4, 2.2]] as const) { m.pipe([[x, 0.02, z], [x, -0.12, z], [x, -0.2, z], [x, -0.62, z]], [0.085, 0.09, 0.055, 0.035], fine ? 9 : 6, [L + 0.6, L + 0.8, L + 0.85, L + 0.7]); m.pipe([[x, -0.62, z], [x, -0.68, z], [x, -0.72, z]], [0.02, 0.042, 0.02], 6, [MAT.GOLD + 0.8, MAT.GOLD + 0.9, MAT.GOLD + 0.6]); }
  for (const x of [-0.09, 0.09]) m.pipe([[x, 0.02, 0.1], [x * 0.8, -0.3, 0.08], [x, -0.54, 0.02]], [0.014, 0.018, 0.014], 5, [L + 0.7, L + 0.7, L + 0.7]); box(m, -0.14, 0.14, -0.6, -0.53, -0.03, 0.08, L + 0.8); for (const x of [-0.07, 0, 0.07]) box(m, x - 0.014, x + 0.014, -0.585, -0.57, -0.13, 0, MAT.GOLD + 0.95);
  // 十几年没人弹：琴尾和琴腿上长出发光的珊瑚虫，底下垂着藤
  const P = MAT.POLYP; for (let i = 0, n = fine ? 26 : 12; i < n; i++) { const t = r.next(), a = BODY[8 + Math.floor(t * 7)]!, h = r.range(0.06, 0.2), x = a[0] + r.range(-0.12, 0.02), z = a[1] + r.range(-0.1, 0.08), y = 0.34; m.pipe([[x, y, z], [x + r.range(-0.03, 0.05), y + h * 0.6, z], [x + r.range(-0.05, 0.08), y + h, z + r.range(-0.03, 0.03)]], [0.012, 0.014, 0.024], 5, [P + 0.1, P + 0.35, P + 0.95], [0, 0.02, 0.05]); }
  for (let i = 0, n = fine ? 18 : 9; i < n; i++) { const a = BODY[Math.floor(r.next() * BODY.length)]!, x = a[0] * 0.9, z = a[1] * 0.94, l = r.range(0.4, 1.7), pts: V[] = [], w: number[] = [], k: number[] = [], rd: number[] = []; for (let j = 0; j <= 5; j++) { const t = j / 5; pts.push([x + Math.sin(t * 4 + i) * 0.05, 0.02 - l * t, z + Math.cos(t * 3 + i) * 0.05]); w.push(t * t * l * 0.35); k.push(P + (j === 5 ? 0.95 : 0.05 + 0.3 * t)); rd.push(j === 5 ? 0.02 : 0.009); } m.pipe(pts, rd, 3, k, w); }
  // 还在往外飘的谱纸
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.4, R = 0.5 + i * 0.17, cx = 0.1 + Math.cos(a) * R, cz = 0.35 + Math.sin(a) * R * 0.8, cy = 0.95 + i * 0.24, q = r.next() * TAU, tl = r.range(-0.7, 0.7), at = (u: number, v: number): V => { const lx = (u - 0.5) * 0.24, lz = (v - 0.5) * 0.33, y = Math.sin((v - 0.5) * 2.6 + i) * 0.05 + lx * tl; return [cx + lx * Math.cos(q) - lz * Math.sin(q), cy + y, cz + lx * Math.sin(q) + lz * Math.cos(q)]; }; for (let j = 0; j < 3; j++) quad(m, at(0, j / 3), at(0, (j + 1) / 3), at(1, (j + 1) / 3), at(1, j / 3), MAT.PAPER + 0.3 + j * 0.25, 0.25); }
  return pack(m);
}

/** 环：圆心 c、大半径 R、管径 q、轴向 ax 0=竖直 1=x 2=z */
function torus(m: Mesh3, c: V, R: number, q: number, n: number, s: number, k: (a: number) => number, ax = 0) {
  const base = m.p.length / 3, put = (x: number, y: number, z: number): V => (ax === 0 ? [x, y, z] : ax === 1 ? [y, z, x] : [x, z, y]);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= s; j++) { const a = (i / n) * TAU, b = (j / s) * TAU, u = Math.cos(b), p = put(Math.cos(a) * (R + q * u), Math.sin(b) * q, Math.sin(a) * (R + q * u)), o = put(Math.cos(a) * u, Math.sin(b), Math.sin(a) * u); m.v([c[0] + p[0], c[1] + p[1], c[2] + p[2]], o, k(a)); }
  for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) { const a = base + i * (s + 1) + j, b = a + s + 1; if (ax === 2) m.i.push(a, b, a + 1, a + 1, b, b + 1); else m.i.push(a, a + 1, b, a + 1, b + 1, b); }
}
/** 收雷线圈：黄黑浮筒上立一根缠满铜线的柱子，顶着一只金属圆环，电丝从环上往外爬。原点在浮筒顶面；下面三条腿，再往下是一条锚链 */
export function coilGeo(r: Rng, fine: boolean): THREE.BufferGeometry {
  const m = new Mesh3(), S = MAT.STEEL, n = fine ? 24 : 14, H = 4.1;
  m.pipe([[0, -0.95, 0], [0, -0.9, 0], [0, -0.05, 0], [0, 0, 0]], [1.1, 1.32, 1.32, 1.2], n, [MAT.HAZARD + 0.5, MAT.HAZARD + 0.7, MAT.HAZARD + 0.9, MAT.HAZARD + 0.95]); torus(m, [0, -0.02, 0], 1.3, 0.09, n, 5, () => S + 0.7); torus(m, [0, -0.92, 0], 1.3, 0.09, n, 5, () => S + 0.4);
  for (let i = 0; i < 4; i++) torus(m, [0, 0.2 + i * 0.1, 0], 0.72 + i * 0.13, 0.036, n, 5, () => MAT.COIL + 0.95); // 初级线圈：四圈越来越大的铜管
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; m.pipe([[Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], [Math.cos(a) * 1.16, 0.56, Math.sin(a) * 1.16]], [0.035, 0.035], 4, [S + 0.5, S + 0.7]); }
  m.pipe([[0, 0, 0], [0, 0.12, 0], [0, H - 0.1, 0], [0, H, 0]], [0.44, 0.38, 0.38, 0.46], fine ? 20 : 12, [S + 0.6, MAT.COIL + 0.6, MAT.COIL + 0.9, S + 0.9]);
  torus(m, [0, H + 0.34, 0], 0.98, 0.34, fine ? 32 : 18, fine ? 12 : 7, () => S + 0.95); m.pipe([[0, H, 0], [0, H + 0.34, 0], [0, H + 0.8, 0], [0, H + 1.05, 0], [0, H + 1.2, 0]], [0.62, 0.7, 0.1, 0.17, 0.1], 10, [S + 0.6, S + 0.8, S + 0.8, S + 0.95, S + 0.95]);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, x = Math.cos(a), z = Math.sin(a); m.pipe([[x * 1.1, -0.8, z * 1.1], [x * 1.7, -3.2, z * 1.7]], [0.075, 0.06], 5, [MAT.RUST + 0.8, MAT.RUST + 0.4]); const b = ((i + 1) / 3) * TAU; for (const [y0, y1] of [[-1.5, -2.6], [-2.6, -1.5]] as const) { const q0 = 1.1 + (-0.8 - y0) * 0.25, q1 = 1.1 + (-0.8 - y1) * 0.25; m.pipe([[x * q0, y0, z * q0], [Math.cos(b) * q1, y1, Math.sin(b) * q1]], [0.035, 0.035], 4, [MAT.RUST + 0.7, MAT.RUST + 0.5]); } }
  for (let i = 0; i < (fine ? 30 : 16); i++) { const y = -1.15 - i * 0.42; torus(m, [0, y, 0], 0.15, 0.045, 8, 4, () => MAT.RUST + 0.9 - i * 0.02, 1 + (i % 2)); }
  // 电丝：先贴着圆环，再弓出去，末梢分叉。摆动权重大，由着色器让它一直爬
  const arc = (a: number, el: number, len: number, rad: number, depth: number, from?: V) => { const N = fine ? 9 : 6, o: V = from ?? [Math.cos(a) * 1.26, H + 0.34 + el * 0.2, Math.sin(a) * 1.26], pts: V[] = [], w: number[] = [], k: number[] = [], rd: number[] = []; for (let j = 0; j <= N; j++) { const t = j / N, h = len * t, jx = j && j < N ? r.range(-0.13, 0.13) : 0; pts.push([o[0] + Math.cos(a) * h * Math.cos(el) + jx, o[1] + Math.sin(el) * h - h * h * 0.1 + (j ? r.range(-0.14, 0.14) : 0), o[2] + Math.sin(a) * h * Math.cos(el) - jx]); w.push(0.05 + t * 0.5); k.push(MAT.ARC + 0.9 - t * 0.75); rd.push(rad * (1 - t * 0.45)); } m.pipe(pts, rd, 3, k, w); if (depth && fine) for (const j of [3, 5, 7]) arc(a + r.range(-1, 1), el + r.range(-0.7, 0.7), len * 0.42, rad * 0.7, depth - 1, pts[j]); };
  for (let i = 0; i < 6; i++) arc((i / 6) * TAU + r.range(-0.3, 0.3), r.range(-0.35, 0.75), r.range(1.6, 3.3), 0.052, 1);
  for (let i = 0; i < 2; i++) { const a = r.next() * TAU; m.pipe(Array.from({ length: 8 }, (_, j): V => { const t = j / 7, q = 1.05 - 0.55 * Math.sin(t * 3); return [Math.cos(a + t * 1.6) * q, H + 0.1 - t * (H - 0.5), Math.sin(a + t * 1.6) * q]; }), [0.03, 0.026, 0.024, 0.024, 0.024, 0.024, 0.026, 0.03], 3, Array.from({ length: 8 }, () => MAT.ARC + 0.7), Array.from({ length: 8 }, (_, j) => 0.4 * Math.sin((j / 7) * 3.1))); } // 从环顺着线圈爬回底座
  for (let i = 0; i < (fine ? 22 : 10); i++) { const a = r.next() * TAU, y = r.range(-0.9, 0.05), h = r.range(0.08, 0.2); m.pipe([[Math.cos(a) * 1.31, y, Math.sin(a) * 1.31], [Math.cos(a) * (1.31 + h), y + h * 0.5, Math.sin(a) * (1.31 + h)]], [0.05, 0.02], 4, [MAT.POLYP + 0.05, MAT.POLYP + 0.6]); }
  return pack(m);
}
/** 水母：伞半径 1，伞沿在 y=0。kw.x 0~1 伞（自顶到沿）、1~2 触丝、2~3 口腕；y 摆动权重 */
export function jellyGeo(r: Rng, fine: boolean): THREE.BufferGeometry {
  const m = new Mesh3(), nu = fine ? 28 : 16, nv = fine ? 9 : 6, W = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = (i / nu) * TAU, t = j / nv, e = t * 1.72, q = Math.sin(e) * (1 + 0.035 * Math.cos(a * 8) * t * t), y = 0.62 * Math.cos(e) + 0.09; m.v([Math.cos(a) * q, y + 0.02 * Math.cos(a * 8) * t * t, Math.sin(a) * q], new THREE.Vector3(Math.cos(a) * Math.sin(e), Math.cos(e) * 1.5, Math.sin(a) * Math.sin(e)).normalize().toArray() as V, t * 0.98); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * W + i; m.i.push(o, o + 1, o + W, o + 1, o + W + 1, o + W); }
  for (let i = 0, n = fine ? 16 : 9; i < n; i++) { const a = (i / n) * TAU, l = r.range(1.3, 3.2), c = Math.cos(a) * 0.95, e = Math.sin(a) * 0.95, N = 6; m.pipe(Array.from({ length: N + 1 }, (_, j): V => [c * (1 - 0.25 * (j / N)), -l * (j / N), e * (1 - 0.25 * (j / N))]), Array.from({ length: N + 1 }, (_, j) => 0.02 * (1 - 0.7 * (j / N))), 3, Array.from({ length: N + 1 }, (_, j) => 1 + (j / N) * 0.95), Array.from({ length: N + 1 }, (_, j) => (j / N) ** 2 * l)); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.3, N = fine ? 9 : 6, b = m.p.length / 3, l = 1.9; for (let j = 0; j <= N; j++) { const t = j / N, w = 0.2 * (1 - t * 0.75), cx = Math.cos(a) * 0.2, cz = Math.sin(a) * 0.2, f = Math.sin(t * 11 + i) * 0.1; for (const s of [-1, 1]) m.v([cx - Math.sin(a) * w * s + Math.cos(a) * f * s, 0.1 - l * t, cz + Math.cos(a) * w * s + Math.sin(a) * f * s], [Math.cos(a), 0, Math.sin(a)], 2 + t * 0.95, t * t * l); } for (let j = 0; j < N; j++) { const o = b + j * 2; m.i.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
  return pack(m);
}
function pack(m: Mesh3): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.n, 3)); g.setAttribute('kw', new THREE.Float32BufferAttribute(m.c, 2)); g.setIndex(m.i); return g; }
