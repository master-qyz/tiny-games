/** 低多边形构件工具：基元 → 上色 → 按骨骼合并为 solid/glass 两个网格（每件装备最多 2 次绘制 + 1 组粒子） */
import * as THREE from 'three';
import { TAU } from '../../../../shared/math';

export type V3 = [number, number, number];
/** 颜色 | 沿局部 y 渐变 | 指定轴渐变 | 逐点函数 */
export type Paint = string | string[] | { ax: 0 | 1 | 2; c: string[] } | ((x: number, y: number, z: number, i: number) => THREE.Color);
export interface PutOpt { p?: V3; r?: V3; s?: number | V3; /** 自发光；函数形式按顶点序号给(灵体刃的边缘亮线) */ glow?: number | ((i: number) => number); /** 画成灵体(半透明发光)，与实物分开成另一个网格 */ soul?: boolean; sway?: number; alpha?: number; flat?: boolean; glass?: boolean; skin?: (x: number, y: number, z: number, i: number) => [string, number][]; uv?: [number, number, number, number]; ph?: number }
export type Geo = THREE.BufferGeometry;

const cc = new Map<string, THREE.Color>();
export const col = (s: string): THREE.Color => { let c = cc.get(s); if (!c) cc.set(s, (c = new THREE.Color(s))); return c; };
const hx = (c: THREE.Color) => '#' + c.getHexString();
export const mix = (a: string, b: string, t: number) => hx(new THREE.Color().copy(col(a)).convertLinearToSRGB().lerp(new THREE.Color().copy(col(b)).convertLinearToSRGB(), t).convertSRGBToLinear());
export const hsl = (c: string, dh = 0, ds = 0, dl = 0) => { const h = { h: 0, s: 0, l: 0 }; new THREE.Color(c).getHSL(h, THREE.SRGBColorSpace); return hx(new THREE.Color().setHSL((h.h + dh + 1) % 1, Math.min(1, Math.max(0, h.s + ds)), Math.min(1, Math.max(0, h.l + dl)), THREE.SRGBColorSpace)); };
export const lum = (c: string) => { const o = col(c); return o.r * 0.3 + o.g * 0.59 + o.b * 0.11; };
export const hslHex = (h: number, s: number, l: number) => hx(new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l, THREE.SRGBColorSpace));
export const gz = (...c: string[]): Paint => ({ ax: 2, c });
export const gx = (...c: string[]): Paint => ({ ax: 0, c });

// ───────── 基元（均返回带法线的几何体，原点居中或沿 +y 生长） ─────────
const geo = (pos: number[], idx: number[], flat = false): Geo => { let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); if (flat) g = g.toNonIndexed(); g.computeVertexNormals(); return g; };
/** 细节系数：小件/远处用更低分段 */
export const LOD = { k: 1 };
export const detail = (k: number, f: () => void) => { const o = LOD.k; LOD.k = o * k; f(); LOD.k = o; };
const sg = (n: number, m: number) => Math.max(m, Math.round(n * LOD.k));
export const sph = (rx: number, ry = rx, rz = rx, w = 10, h = 7): Geo => new THREE.SphereGeometry(1, sg(w, 5), sg(h, 4)).scale(rx, ry, rz) as Geo;
/** 半球(穹顶)：从极点展开 a 弧度 */
export const dome = (rx: number, ry: number, rz: number, a = Math.PI / 2, w = 12, h = 5): Geo => new THREE.SphereGeometry(1, sg(w, 6), sg(h, 3), 0, TAU, 0, a).scale(rx, ry, rz) as Geo;
export const cyl = (rt: number, rb: number, h: number, n = 8, open = false): Geo => new THREE.CylinderGeometry(rt, rb, h, n, 1, open).translate(0, h / 2, 0) as Geo;
export const cone = (r: number, h: number, n = 7): Geo => new THREE.ConeGeometry(r, h, n, 1).translate(0, h / 2, 0) as Geo;
export const tor = (R: number, r: number, a = 6, b = 16, arc = TAU): Geo => new THREE.TorusGeometry(R, r, sg(a, 3), sg(b, 6), arc);
export const oct = (rx: number, ry = rx, rz = rx): Geo => new THREE.OctahedronGeometry(1, 0).scale(rx, ry, rz) as Geo;
export const ico = (r: number, d = 0): Geo => new THREE.IcosahedronGeometry(r, d);
export const disc = (r: number, n = 14): Geo => new THREE.CircleGeometry(r, n);
export const lathe = (pts: [number, number][], n = 12): Geo => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
/** 直角方块(12 面，细小纹样用) */
export const slab = (w: number, h: number, d: number): Geo => new THREE.BoxGeometry(w, h, d);
/** 倒角方块 */
export function box(w: number, h: number, d: number, b = Math.min(w, h, d) * 0.18): Geo {
  const x = w / 2, y = h / 2, z = d / 2, X = x - b, Y = y - b, Z = z - b, pos: number[] = [], idx: number[] = [];
  const v = (...p: number[]) => (pos.push(...p), pos.length / 3 - 1), q = (a: V3, bb: V3, c: V3, dd: V3) => { const i = v(...a), j = v(...bb), k = v(...c), l = v(...dd); idx.push(i, j, k, i, k, l); };
  const face = (o: (a: number, b: number, c: number) => V3) => q(o(-1, -1, 1), o(1, -1, 1), o(1, 1, 1), o(-1, 1, 1));
  face((a, c) => [a * X, c * Y, z]); face((a, c) => [-a * X, c * Y, -z]); face((a, c) => [x, c * Y, -a * Z]); face((a, c) => [-x, c * Y, a * Z]); face((a, c) => [a * X, y, -c * Z]); face((a, c) => [a * X, -y, c * Z]);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const e = (A: V3, B: V3, C: V3, D: V3, f: boolean) => f ? q(A, B, C, D) : q(D, C, B, A);
    e([sx * x, sy * Y, Z], [sx * x, sy * Y, -Z], [sx * X, sy * y, -Z], [sx * X, sy * y, Z], sx * sy > 0); e([sx * X, sy * Y, z], [sx * x, sy * Y, Z], [sx * x, -sy * Y, Z], [sx * X, -sy * Y, z], sx * sy < 0); e([sx * X, sy * Y, -z], [sx * x, sy * Y, -Z], [sx * x, -sy * Y, -Z], [sx * X, -sy * Y, -z], sx * sy > 0);
    e([sx * X, sy * y, Z], [-sx * X, sy * y, Z], [-sx * X, sy * Y, z], [sx * X, sy * Y, z], sx * sy < 0); e([sx * X, sy * y, -Z], [-sx * X, sy * y, -Z], [-sx * X, sy * Y, -z], [sx * X, sy * Y, -z], sx * sy > 0);
    for (const sz of [-1, 1]) { const i = v(sx * x, sy * Y, sz * Z), j = v(sx * X, sy * y, sz * Z), k = v(sx * X, sy * Y, sz * z); if (sx * sy * sz > 0) idx.push(i, j, k); else idx.push(i, k, j); }
  }
  return geo(pos, idx, true);
}
/** 闭合环放样 */
export function loft(rings: V3[][], cap = true, flat = false): Geo {
  const n = rings[0].length, pos: number[] = [], idx: number[] = []; for (const r of rings) for (const p of r) pos.push(p[0], p[1], p[2]);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
  if (cap) for (const [ri, f] of [[0, 1], [rings.length - 1, -1]] as const) { const r = rings[ri], o = pos.length / 3; let x = 0, y = 0, z = 0; for (const p of r) { x += p[0]; y += p[1]; z += p[2]; } pos.push(x / n, y / n, z / n); for (const p of r) pos.push(p[0], p[1], p[2]); for (let j = 0; j < n; j++) { const a = o + 1 + j, b = o + 1 + (j + 1) % n; if (f > 0) idx.push(o, a, b); else idx.push(o, b, a); } }
  return geo(pos, idx, flat);
}
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion();
/** 样条管（角、尾、藤、柄、发束）。r(t) 可返回 [法向半径, 副法向半径] */
export function tube(pts: V3[], r: number | ((t: number) => number | [number, number]), sides = 6, seg = (pts.length - 1) * 3, o: { cap?: boolean; flat?: boolean; up?: V3 } = {}): Geo {
  sides = sg(sides, 3); seg = Math.max(pts.length - 1, sg(seg, 2));
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), rings: V3[][] = [], T = new THREE.Vector3(), N = new THREE.Vector3(...(o.up ?? [0, 0, 1])), P = new THREE.Vector3(), prev = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg; pts.length < 3 ? P.lerpVectors(v1.set(...pts[0]), v2.set(...pts[1]), t) : c.getPoint(t, P); pts.length < 3 ? T.subVectors(v2.set(...pts[1]), v1.set(...pts[0])).normalize() : c.getTangent(t, T);
    if (i) N.applyQuaternion(q1.setFromUnitVectors(prev, T)); N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-6) N.set(1, 0, 0).addScaledVector(T, -T.x); N.normalize(); prev.copy(T); v3.crossVectors(T, N);
    const w = typeof r === 'number' ? r : r(t), a = typeof w === 'number' ? w : w[0], b = typeof w === 'number' ? w : w[1], ring: V3[] = [];
    for (let j = 0; j < sides; j++) { const k = (j / sides) * TAU, x = Math.cos(k) * Math.max(a, 1e-4), y = Math.sin(k) * Math.max(b, 1e-4); ring.push([P.x + N.x * x + v3.x * y, P.y + N.y * x + v3.y * y, P.z + N.z * x + v3.z * y]); }
    rings.push(ring.reverse());
  }
  return loft(rings, o.cap !== false, o.flat);
}
/** 菱形截面的刃：中线在 yz 平面(沿 +y)，w(t)=[刃侧宽, 背侧宽]，厚度 th(t)，扁平着色 */
export function blade(mid: [number, number][], w: (t: number) => [number, number], th: number | ((t: number) => number), seg = 8, ridge = 0): Geo {
  const c = new THREE.CatmullRomCurve3(mid.map(p => new THREE.Vector3(0, p[1], p[0])), false, 'centripetal'), rings: V3[][] = [], P = new THREE.Vector3(), T = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg; if (mid.length < 3) { P.set(0, mid[0][1] + (mid[1][1] - mid[0][1]) * t, mid[0][0] + (mid[1][0] - mid[0][0]) * t); T.set(0, mid[1][1] - mid[0][1], mid[1][0] - mid[0][0]).normalize(); } else { c.getPoint(t, P); c.getTangent(t, T); }
    const ny = -T.z, nz = T.y, [f, b] = w(t), h = (typeof th === 'number' ? th * Math.min(1, (f + b) * 14) : th(t)), m = ridge * f;
    rings.push([[0, P.y + ny * f, P.z + nz * f], [h, P.y + ny * m, P.z + nz * m], [0, P.y - ny * b, P.z - nz * b], [-h, P.y + ny * m, P.z + nz * m]]);
  }
  return loft(rings, true, true);
}
/** 参数曲面（布、膜、叶） */
export function sheet(f: (u: number, v: number) => V3, nu = 6, nv = 6, flat = false): Geo {
  const pos: number[] = [], idx: number[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, c, b, d, c); } return geo(pos, idx, flat);
}
/** 叶片：沿 +y 长 l、宽 w；fold 中脉折角，bend 向 +z 弯 */
export const leafG = (l: number, w: number, fold = 0.25, bend = 0.25, tip = 0.75, n = 5): Geo => sheet((u, v) => { const x = (u - 0.5) * w * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(v, tip) * 0.97 + 0.015)), 0.9), a = v * bend * 2; return [x, l * v * Math.cos(a * 0.5), l * v * Math.sin(a * 0.5) + Math.abs(x) * fold]; }, 2, n);
/** 羽片 */
export const featherG = (l: number, w: number, bend = 0.2, n = 5): Geo => sheet((u, v) => { const p = v < 0.12 ? v / 0.12 * 0.75 : v > 0.72 ? Math.sqrt(Math.max(0, 1 - ((v - 0.72) / 0.28) ** 2)) : 0.75 + (v - 0.12) * 0.42, x = (u - 0.42) * w * p; return [x, l * v, l * bend * v * v + Math.abs(x) * 0.18]; }, 2, n);
/** 火苗（S 形水滴） */
export const flameG = (l: number, r: number, s = 0.25, sides = 5): Geo => tube([[0, 0, 0], [0, l * 0.3, l * s * 0.5], [0, l * 0.65, -l * s * 0.35], [0, l, l * s * 0.6]], t => r * (t < 0.3 ? 0.55 + t * 1.5 : 1 - ((t - 0.3) / 0.7) ** 1.15) , sides, 6);
/** 晶柱 */
export const crystalG = (h: number, r: number, n = 6): Geo => { const R = (y: number, k: number): V3[] => Array.from({ length: n }, (_, i) => { const a = -(i / n) * TAU; return [Math.cos(a) * r * k, y, Math.sin(a) * r * k] as V3; }); return loft([R(0, 0.72), R(h * 0.7, 1), R(h, 0.02)], true, true); };
export const rockG = (r: number, seed = 1, d = 1, amp = 0.22): Geo => { const g = new THREE.IcosahedronGeometry(r, d), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 23 / r * 0.13 + seed * 3.1) + Math.sin(y * 31 / r * 0.13 + seed * 1.7) * Math.cos(z * 27 / r * 0.13 + seed); const k = 1 + n * amp * 0.5; p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; };
/** 平面轮廓挤出（沿 z 厚 d，居中），带倒角 */
export function ext(pts: [number, number][], d: number, b = d * 0.3, holes: [number, number][][] = []): Geo { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(...p)))); const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, d - b * 2), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 1, steps: 1, curveSegments: 6 }); g.translate(0, 0, -(d - b * 2) / 2); g.deleteAttribute('uv'); g.computeVertexNormals(); return g; }
export const ringPts = (r: number, n: number, k = 1, a0 = 0): [number, number][] => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * TAU; return [Math.cos(a) * r, Math.sin(a) * r * k]; });
/** 齿轮轮廓 */
export const gearG = (r: number, n: number, d: number, hole = 0.35): Geo => { const p: [number, number][] = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, s = TAU / n; for (const [k, rr] of [[0, 0.8], [0.22, 0.8], [0.32, 1], [0.68, 1], [0.78, 0.8]]) p.push([Math.cos(a + s * k) * r * rr, Math.sin(a + s * k) * r * rr]); } return ext(p, d, d * 0.15, hole ? [ringPts(r * hole, 10).reverse()] : []); };

/** 绕向是否朝里：以顶点均值为心算有向体积，近乎平的片不判 */
function inward(g: Geo) {
  const a = g.attributes.position.array, I = g.index?.array, n = I ? I.length : a.length / 3, N = a.length; let cx = 0, cy = 0, cz = 0, v = 0, r = 0; for (let i = 0; i < N; i += 3) { cx += a[i]; cy += a[i + 1]; cz += a[i + 2]; } const k = 3 / N; cx *= k; cy *= k; cz *= k;
  for (let i = 0; i < n; i += 3) {
    const p = (I ? I[i] : i) * 3, q = (I ? I[i + 1] : i + 1) * 3, s = (I ? I[i + 2] : i + 2) * 3, ax = a[p] - cx, ay = a[p + 1] - cy, az = a[p + 2] - cz, ux = a[q] - a[p], uy = a[q + 1] - a[p + 1], uz = a[q + 2] - a[p + 2], wx = a[s] - a[p], wy = a[s + 1] - a[p + 1], wz = a[s + 2] - a[p + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; v += ax * nx + ay * ny + az * nz; r += Math.sqrt((ax * ax + ay * ay + az * az) * (nx * nx + ny * ny + nz * nz));
  }
  return v < -0.12 * r;
}
// ───────── 合并器 ─────────
interface Bucket { pos: number[]; nor: number[]; col: number[]; fx: number[]; uv: number[]; si: number[]; sw: number[]; idx: number[] }
const bucket = (): Bucket => ({ pos: [], nor: [], col: [], fx: [], uv: [], si: [], sw: [], idx: [] });
/** 收展关节：q 收拢时的附加欧拉角，p 位移，s 缩放；flap 扇动幅度(欧拉)，ph 相位，hz 频率倍率，lag 展开滞后 */
export interface Joint { q?: V3; p?: V3; s?: number; flap?: V3; ph?: number; hz?: number; lag?: number }
export interface BoneDef { name: string; parent: number; m: THREE.Matrix4; j?: Joint }
/** 环境粒子：在骨骼/根坐标下的发射体 */
export interface MoteSpec { kind: MoteKind; n: number; at: V3; ext: V3; size?: number; c?: string; c2?: string; rise?: number; speed?: number; swirl?: number }
export type MoteKind = 'flame' | 'leaves' | 'snow' | 'sparks' | 'bubbles' | 'souls' | 'dust' | 'petals' | 'stars' | 'shadow' | 'gears' | 'water' | 'glow' | 'notes' | 'runes';
export interface Blueprint { solid: Geo | null; glass: Geo | null; /** 灵体部分(兵器的刃) */ soul?: Geo | null; /** 整件画成灵体时用的合并几何，头一次用到才拼 */ ghost?: Geo; bones: BoneDef[]; motes: MoteSpec[]; tris: number }
const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), n0 = new THREE.Matrix3(), e0 = new THREE.Euler(), q0 = new THREE.Quaternion(), p0 = new THREE.Vector3(), s0 = new THREE.Vector3(), ct = new THREE.Color();
export const trs = (p?: V3, r?: V3, s?: number | V3, out = new THREE.Matrix4()) => out.compose(p0.set(...(p ?? [0, 0, 0])), q0.setFromEuler(e0.set(...(r ?? [0, 0, 0]))), typeof s === 'number' ? s0.set(s, s, s) : s0.set(...(s ?? [1, 1, 1])));
export class Rig {
  bones: BoneDef[] = [{ name: 'root', parent: -1, m: new THREE.Matrix4() }]; motes: MoteSpec[] = []; M = new THREE.Matrix4(); cur = 0;
  private s = bucket(); private g = bucket(); private e = bucket(); private d: PutOpt = {};
  /** 预置骨架（人体） */
  constructor(bones?: BoneDef[]) { if (bones) this.bones = [...bones]; }
  idx(name: string) { const i = this.bones.findIndex(b => b.name === name); if (i < 0) throw new Error('bone ' + name); return i; }
  /** 局部坐标系 */
  at(p: V3, r: V3 | undefined, s: number | V3 | undefined, f: () => void) { const k = this.M; this.M = m1.multiplyMatrices(k, trs(p, r, s, m0)).clone(); f(); this.M = k; return this; }
  /** 默认属性 */
  set(d: PutOpt, f: () => void) { const k = this.d; this.d = { ...k, ...d }; f(); this.d = k; return this; }
  /** 新建可动骨骼，f 内几何体随骨骼运动 */
  bone(name: string, p: V3, r: V3 | undefined, f: () => void) { this.at(p, r, undefined, () => { const k = this.cur; const n = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); this.M.decompose(n, q, sc); this.bones.push({ name, parent: k, m: new THREE.Matrix4().compose(n, q, new THREE.Vector3(1, 1, 1)) }); this.cur = this.bones.length - 1; f(); this.cur = k; }); return this; }
  /** 收展关节骨骼（镜像侧自动翻转 y/z 转角与 x 位移） */
  joint(name: string, p: V3, r: V3 | undefined, j: Joint, f: () => void) { const n = this.bones.length, mir = this.M.determinant() < 0; this.bone(name, p, r, f); const g = (v?: V3): V3 | undefined => v && mir ? [v[0], -v[1], -v[2]] : v; this.bones[n].j = { ...j, q: g(j.q), flap: g(j.flap), p: j.p && mir ? [-j.p[0], j.p[1], j.p[2]] : j.p }; return this; }
  /** 骨链：沿 pts 依次嵌套，f 得到按 t(0..1) 取权重的函数 */
  chain(id: string, pts: V3[], f: (w: (t: number) => [string, number][]) => void) { const n = pts.length - 1, nm = (i: number) => `ch${id}_${i}`, k = this.cur; for (let i = 0; i < n; i++) { const m = m1.multiplyMatrices(this.M, trs(pts[i], undefined, undefined, m0)).clone(), v = new THREE.Vector3().setFromMatrixPosition(m); this.bones.push({ name: nm(i), parent: i ? this.bones.length - 1 : k, m: new THREE.Matrix4().makeTranslation(v.x, v.y, v.z) }); } f(t => { const x = Math.min(0.999, Math.max(0, t)) * n - 0.5, i = Math.max(0, Math.floor(x)), g = Math.max(0, x - i); return i >= n - 1 ? [[nm(n - 1), 1]] : [[nm(i), 1 - g], [nm(i + 1), g]]; }); return this; }
  /** 绑定到预置骨骼，坐标系原点移到该骨骼 */
  on(name: string, f: () => void) { const k = this.cur, M = this.M; this.cur = this.idx(name); this.M = this.bones[this.cur].m.clone(); f(); this.cur = k; this.M = M; return this; }
  /** 曲面放进来；绕向朝里的会翻成朝外：双面材质看不出差别，但取影点沿法线外推时方向错了会整片误入阴影 */
  put(g: Geo, c: Paint, o0: PutOpt = {}) {
    const o = { ...this.d, ...o0 }; if (o.flat && g.index) { const t = g.toNonIndexed(); t.computeVertexNormals(); g.dispose(); g = t; }
    const b = o.soul ? this.e : o.glass ? this.g : this.s, gw = o.glow, gf = typeof gw === 'function' ? gw : null, g0 = gf ? 0 : (gw as number | undefined) ?? 0, P = g.attributes.position, N = g.attributes.normal, base = b.pos.length / 3, m = m1.multiplyMatrices(this.M, trs(o.p, o.r, o.s, m0)).clone(), I = g.index, n = I ? I.count : P.count, inv = inward(g), sn = inv ? -1 : 1, flip = m.determinant() < 0 !== inv; n0.getNormalMatrix(m);
    let lo = 0, hi = 1, ax = 1, cs: THREE.Color[] | null = null, fn: ((x: number, y: number, z: number, i: number) => THREE.Color) | null = null;
    if (typeof c === 'string') cs = [col(c)]; else if (typeof c === 'function') fn = c; else { const a = Array.isArray(c) ? c : c.c; ax = Array.isArray(c) ? 1 : c.ax; cs = a.map(col); g.computeBoundingBox(); const bb = g.boundingBox!; lo = bb.min.getComponent(ax); hi = Math.max(lo + 1e-6, bb.max.getComponent(ax)); }
    const ph = o.ph ?? ((base * 0.137) % 1), al = o.alpha ?? 1;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i); p0.set(x, y, z).applyMatrix4(m); b.pos.push(p0.x, p0.y, p0.z); const wx = p0.x, wy = p0.y, wz = p0.z; p0.set(N.getX(i) * sn, N.getY(i) * sn, N.getZ(i) * sn).applyMatrix3(n0).normalize(); b.nor.push(p0.x, p0.y, p0.z);
      let k: THREE.Color; if (fn) k = fn(x, y, z, i); else if (cs!.length === 1) k = cs![0]; else { const t = ((ax === 0 ? x : ax === 1 ? y : z) - lo) / (hi - lo) * (cs!.length - 1), a = Math.min(cs!.length - 2, Math.floor(t)); k = ct.lerpColors(cs![a], cs![a + 1], t - a); }
      b.col.push(k.r, k.g, k.b, al); b.fx.push(gf ? gf(i) : g0, o.sway ?? 0, ph); const u = o.uv; if (u) { const tu = g.attributes.uv; b.uv.push(u[0] + (tu ? tu.getX(i) : 0) * u[2], u[1] + (tu ? tu.getY(i) : 0) * u[3]); } else b.uv.push(-1, -1);
      if (o.skin) { const w = o.skin(wx, wy, wz, i); let s = 0; for (let j = 0; j < 4; j++) s += w[j]?.[1] ?? 0; for (let j = 0; j < 4; j++) { b.si.push(w[j] ? this.idx(w[j][0]) : 0); b.sw.push((w[j]?.[1] ?? 0) / (s || 1)); } } else { b.si.push(this.cur, 0, 0, 0); b.sw.push(1, 0, 0, 0); }
    }
    for (let i = 0; i < n; i += 3) { const a = I ? I.getX(i) : i, d = I ? I.getX(i + 1) : i + 1, e = I ? I.getX(i + 2) : i + 2; flip ? b.idx.push(base + a, base + e, base + d) : b.idx.push(base + a, base + d, base + e); }
    g.dispose(); return this;
  }
  /** 左右镜像各执行一次（x 轴） */
  pair(f: (s: 1 | -1) => void) { f(1); const k = this.M; this.M = m1.multiplyMatrices(k, m0.makeScale(-1, 1, 1)).clone(); f(-1); this.M = k; return this; }
  mote(m: MoteSpec) { const p = new THREE.Vector3(...m.at).applyMatrix4(this.M), k = Math.cbrt(Math.abs(this.M.determinant())); this.motes.push({ ...m, at: [p.x, p.y, p.z], ext: [m.ext[0] * k, m.ext[1] * k, m.ext[2] * k], size: (m.size ?? 1) * (k < 0.5 ? Math.max(0.3, k * 1.6) : k) }); return this; }
  private fin(b: Bucket): Geo | null {
    if (!b.pos.length) return null; const g = new THREE.BufferGeometry(), f = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', b.pos, 3); f('normal', b.nor, 3); f('color', b.col, 4); f('aFx', b.fx, 3); if (b.uv.some(v => v >= 0)) f('aFuv', b.uv, 2);
    if (this.bones.length > 1) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(b.si, 4)); f('skinWeight', b.sw, 4); } g.setIndex(b.idx); g.computeBoundingSphere(); return g;
  }
  build(): Blueprint { return { solid: this.fin(this.s), glass: this.fin(this.g), soul: this.fin(this.e), bones: this.bones, motes: this.motes, tris: (this.s.idx.length + this.g.idx.length + this.e.idx.length) / 3 }; }
}
