// 造船台：把放样、扫掠、车削、挤出都汇进一份几何，一艘船只占一次绘制。
// 每个顶点带材质编号（K），由 skin.ts 的一份着色器按编号取纹理层与算法。
import * as THREE from 'three';
import type { RGB } from '../../core/types';
import { Rng } from '../../core/rng';

export type V3 = [number, number, number];
/** 材质编号。参数 r 粗糙、m 与 x 的含义随编号变，见各行 */
export const K = {
  /** 素塑料：m 金属度 x 清漆 */ PLAIN: 0, /** 亮漆：m 金属闪片，自带清漆 */ PAINT: 1, /** 织物：x 反光布 */ FABRIC: 2, /** 薄布（帆、旗）：x 透光 */ CLOTH: 3, /** 泡沫甲板：x 板宽，uv=(顺向米, 横向/板宽) */ DECK: 4, ROPE: 5, METAL: 6, /** 橡胶与防滑垫 */ RUBBER: 7,
  /** 亮漆底 + 贴纸图集：uv 为图集坐标，x 夜里自发光 */ DECAL: 8, /** 船壳：uv 为涂装画布坐标 */ HULL: 9, /** 自发光：m 是模式 GM.*，x 强度 */ GLOW: 10, /** 皮肤 */ SKIN: 11, /** 音箱网罩 */ GRILL: 12, /** 纸盆：uv=(朝向 yaw, 位移米)，随底鼓前后动 */ CONE: 13, HAIR: 14, /** LED 屏：uv 为 0..1，x 选图案 */ SCREEN: 15, /** 深色亮玻璃 */ GLASS: 16, /** 太阳能板：uv 以电池片计 */ SOLAR: 17, /** 织物底 + 图集：x 反光 */ PRINT: 18,
} as const;
/** 发光模式：随船灯、常亮、跟四个频段 */
export const GM = { LAMP: 0, ON: 1 / 255, KICK: 2 / 255, SNARE: 3 / 255, HAT: 4 / 255, LEAD: 5 / 255 } as const;
const RAW = new Set<number>([K.DECK, K.DECAL, K.HULL, K.CONE, K.SCREEN, K.SOLAR, K.PRINT]);
/** 纹理层对应的米数：0 细磨砂 1 尼龙（带褶）2 格子防撕布 3 编织绳 4 拉丝金属 5 防滑菱纹 6 网罩孔 7 发丝 */
export const TILE_M = [0.9, 0.42, 0.16, 0.06, 0.5, 0.16, 0.09, 0.2];
/** 编号 → 纹理层 */
export const LAY: number[] = [0, 0, 1, 2, 0, 3, 4, 5, 0, 0, 0, 0, 6, 0, 7, 0, 0, 0, 1];
export interface Paint { k: number; c: RGB; r?: number; m?: number; x?: number }
export const paint = (k: number, c: RGB, r = 0.6, m = 0, x = 0): Paint => ({ k, c, r, m, x });
/** sRGB 十六进制 → 线性反照率；k 压一压，免得白得发光 */
export const hex = (h: number | string, k = 0.86): RGB => { const n = typeof h === 'string' ? parseInt(h.replace('#', ''), 16) : h, f = (v: number) => { const x = v / 255; return (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4) * k; }; return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)]; };
export const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** 每条色带首尾各一行顶点，色界才是硬的：n 条 → vs 或 us，第 i 行属于第 stripe(i) 条 */
export const bands = (n: number): number[] => Array.from({ length: n * 2 }, (_, i) => (i >> 1) / n + (i & 1) / n);
export const mulc = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

export interface GridOpt { uv?: (u: number, v: number) => [number, number]; flip?: boolean; wrapU?: boolean; wrapV?: boolean; col?: (u: number, v: number) => RGB; tint?: (u: number, v: number) => number; us?: number[]; vs?: number[] }
export interface SweepOpt { up?: V3; closed?: boolean; caps?: boolean; scale?: (t: number) => number | [number, number]; tint?: (t: number, a: number) => number; col?: (t: number) => RGB; uvs?: [number, number] }
export type SkinFn = (x: number, y: number, z: number, u: number, v: number) => [number, number][];

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
export const xf = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | V3 = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** 过点的平滑曲线 */
export const curve = (pts: V3[], n: number, closed = false): V3[] => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'centripetal'); return Array.from({ length: n + 1 }, (_, i) => c.getPoint(i / n).toArray() as V3); };
/** 倒角矩形截面：八个点，面积加权法线让大面保持平整、棱边吃到高光 */
export const rect = (w: number, h: number, b = Math.min(w, h) * 0.16): [number, number][] => { const x = w / 2, y = h / 2; return [[x, -y + b], [x, y - b], [x - b, y], [-x + b, y], [-x, y - b], [-x, -y + b], [-x + b, -y], [x - b, -y]]; };
export const circ = (r: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r]);

export class Mesher {
  p: number[] = []; n: number[] = []; c: number[] = []; t: number[] = []; m: number[] = []; ix: number[] = []; si: number[] = []; sw: number[] = []; w: number[] = [];
  M = new THREE.Matrix4(); private st: THREE.Matrix4[] = []; cur: Paint = paint(0, [0.5, 0.5, 0.5]); skin: SkinFn | null = null; /** 软物权重：[随灯串横摆的米数, 旗子离旗杆的米数, 相位 0..1]，吃当前坐标 */ soft: ((x: number, y: number, z: number) => [number, number, number]) | null = null; rng: Rng;
  constructor(seed: number | string = 1) { this.rng = new Rng(seed); }
  use(p: Paint) { this.cur = p; return this; }
  with(m: THREE.Matrix4, f: () => void) { this.st.push(this.M.clone()); this.M.multiply(m); f(); this.M.copy(this.st.pop()!); }
  /** 左右各做一遍 */
  both(f: (s: 1 | -1) => void) { f(1); this.with(new THREE.Matrix4().makeScale(-1, 1, 1), () => f(-1)); }
  get tris() { return this.ix.length / 3; }
  private push(x: number, y: number, z: number, u: number, v: number, c: RGB, k: number, su: number, sv: number) {
    const q = this.cur; this.p.push(x, y, z); this.n.push(0, 0, 0); this.t.push(u, v);
    this.c.push(Math.sqrt(Math.max(0, c[0] * k)), Math.sqrt(Math.max(0, c[1] * k)), Math.sqrt(Math.max(0, c[2] * k)), 1); this.m.push(q.k / 255, q.r ?? 0.8, q.m ?? 0, q.x ?? 0);
    if (this.skin) { const w = this.skin(x, y, z, su, sv); let s = 0; for (const e of w) s += e[1]; for (let i = 0; i < 4; i++) { this.si.push(w[i]?.[0] ?? 0); this.sw.push(w[i] ? w[i][1] / s : 0); } }
    const w = this.soft?.(x, y, z); if (w || this.w.length) { while (this.w.length < this.p.length - 3) this.w.push(0); if (w) this.w.push(w[0], w[1], w[2]); else this.w.push(0, 0, 0); }
    return this.p.length / 3 - 1;
  }
  /** 参数曲面。正面法线 = ∂P/∂u × ∂P/∂v；wrap 会把接缝两侧的法线并到一起 */
  grid(nu: number, nv: number, f: (u: number, v: number) => V3, o: GridOpt = {}) {
    const det = this.M.determinant() < 0 !== !!o.flip, b = this.p.length / 3, q = this.cur, s = TILE_M[LAY[q.k]], w = nv + 1;
    const ou = this.rng.next(), ov = this.rng.next(), pl = RAW.has(q.k);
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = o.us ? o.us[i] : i / nu, v = o.vs ? o.vs[j] : j / nv; _a.set(...f(u, v)).applyMatrix4(this.M);
      const t = o.uv ? o.uv(u, v) : [u, v]; this.push(_a.x, _a.y, _a.z, pl ? t[0] : t[0] / s + ou, pl ? t[1] : t[1] / s + ov, o.col ? o.col(u, v) : q.c, o.tint ? o.tint(u, v) : 1, u, v);
    }
    const i0 = this.ix.length;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = b + i * w + j, e = a + w, c = a + 1, d = e + 1;
      if (det) { this.tri(a, d, e); this.tri(a, c, d); } else { this.tri(a, e, d); this.tri(a, d, c); }
    }
    if (this.ix.length === i0) return b;
    const mg = (x: number, y: number) => { for (let k = 0; k < 3; k++) { const s = this.n[x * 3 + k] + this.n[y * 3 + k]; this.n[x * 3 + k] = this.n[y * 3 + k] = s; } };
    if (o.wrapU) for (let j = 0; j <= nv; j++) mg(b + j, b + nu * w + j);
    if (o.wrapV) for (let i = 0; i <= nu; i++) mg(b + i * w, b + i * w + nv);
    return b;
  }
  /** 退化三角形丢弃，法线按面积累加 */
  tri(a: number, b: number, c: number) {
    const P = this.p; _a.set(P[a * 3], P[a * 3 + 1], P[a * 3 + 2]); _b.set(P[b * 3], P[b * 3 + 1], P[b * 3 + 2]).sub(_a); _c.set(P[c * 3], P[c * 3 + 1], P[c * 3 + 2]).sub(_a); _n.crossVectors(_b, _c);
    if (_n.lengthSq() < 1e-16) return; this.ix.push(a, b, c);
    for (const i of [a, b, c]) { this.n[i * 3] += _n.x; this.n[i * 3 + 1] += _n.y; this.n[i * 3 + 2] += _n.z; }
  }
  private poly(pts: V3[], out: V3, col: RGB, k = 1) { // 平面封口（凸）
    const s = TILE_M[LAY[this.cur.k]], b = this.p.length / 3; _c.set(...out);
    const ax: V3 = Math.abs(_c.y) > 0.7 ? [1, 0, 0] : [0, 1, 0], ay = new THREE.Vector3(...ax).cross(_c).normalize(), pl = this.cur.k === K.DECK;
    for (const q of pts) { const u = q[0] * ax[0] + q[1] * ax[1] + q[2] * ax[2], v = q[0] * ay.x + q[1] * ay.y + q[2] * ay.z; _a.set(...q).applyMatrix4(this.M); this.push(_a.x, _a.y, _a.z, pl ? u : u / s, pl ? v / (this.cur.x || 0.2) + 0.5 : v / s, col, k, 0, 0); }
    const det = this.M.determinant() < 0; for (let i = 1; i + 1 < pts.length; i++) if (det) this.tri(b, b + i + 1, b + i); else this.tri(b, b + i, b + i + 1);
  }
  /** 沿路径扫掠截面。截面 (x,y) 逆时针，x 在行进方向右侧、y 朝 up */
  sweep(path: V3[], prof: [number, number][], o: SweepOpt = {}) {
    const n = path.length - 1, m = prof.length, q = this.cur, L = [0], per = [0]; if (n < 1) return;
    for (let i = 1; i <= n; i++) L.push(L[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]));
    for (let j = 1; j <= m; j++) per.push(per[j - 1] + Math.hypot(prof[j % m][0] - prof[j - 1][0], prof[j % m][1] - prof[j - 1][1]));
    const T = path.map((_, i) => { const a = path[o.closed && i === 0 ? n - 1 : Math.max(0, i - 1)], b = path[o.closed && i === n ? 1 : Math.min(n, i + 1)]; return new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); });
    const N = new THREE.Vector3(...(o.up ?? [0, 1, 0])); if (!o.up && Math.abs(T[0].y) > 0.92) N.set(0, 0, 1);
    const fr = T.map((t) => { if (o.up) { N.set(...o.up); } N.addScaledVector(t, -N.dot(t)); if (N.lengthSq() < 1e-6) N.set(0, 0, 1).addScaledVector(t, -t.z); N.normalize(); return [new THREE.Vector3().crossVectors(t, N), N.clone()] as const; });
    const at = (i: number, j: number): V3 => { const [B, U] = fr[i], s = o.scale?.(L[i] / L[n]) ?? 1, sx = typeof s === 'number' ? s : s[0], sy = typeof s === 'number' ? s : s[1], a = prof[j % m], P = path[i]; return [P[0] + B.x * a[0] * sx + U.x * a[1] * sy, P[1] + B.y * a[0] * sx + U.y * a[1] * sy, P[2] + B.z * a[0] * sx + U.z * a[1] * sy]; };
    const us = o.uvs ?? [1, 1];
    this.grid(n, m, (u, v) => at(Math.round(u * n), Math.round(v * m)), { wrapV: true, wrapU: o.closed, uv: (u, v) => [L[Math.round(u * n)] * us[0], (o.uvs ? Math.round(v * m) / m : per[Math.round(v * m)]) * us[1]], tint: o.tint ? (u, v) => o.tint!(L[Math.round(u * n)] / L[n], v) : undefined, col: o.col ? (u) => o.col!(L[Math.round(u * n)] / L[n]) : undefined });
    if (o.caps !== false && !o.closed) for (const e of [0, n]) { const t = T[e], pts = prof.map((_, j) => at(e, j)), k = o.tint?.(e / n, 0) ?? 1; if (e) pts.reverse(); this.poly(pts, [t.x * (e ? 1 : -1), t.y * (e ? 1 : -1), t.z * (e ? 1 : -1)], o.col?.(e / n) ?? q.c, k); }
  }
  beam(a: V3, b: V3, w: number, h: number, o: SweepOpt & { bevel?: number } = {}) { this.sweep([a, b], rect(w, h, o.bevel), o); }
  tube(path: V3[], r: number | ((t: number) => number), seg = 6, o: SweepOpt = {}) { this.sweep(path, circ(1, seg), { ...o, scale: typeof r === 'number' ? () => r : r, uvs: o.uvs ?? [1, 1] }); }
  /** 圆木：木纹沿长，周长按真实尺度 */
  spar(path: V3[], r: number | ((t: number) => number), seg = 8, o: SweepOpt = {}) { const r0 = typeof r === 'number' ? r : r(0.5); this.tube(path, r, seg, { ...o, uvs: [1, Math.max(0.12, r0 * 6.28)] }); }
  rope(path: V3[], r: number, seg = 5, o: SweepOpt = {}) { this.tube(path, r, seg, { ...o, uvs: [0.022 / r, 0.11] }); }
  /** 绕 y 轴车削，剖面自下而上；重复点得到硬棱 */
  lathe(prof: [number, number][], seg = 16, o: { tint?: (u: number, v: number) => number; col?: (u: number, v: number) => RGB; arc?: number; uvs?: [number, number]; flip?: boolean } = {}) {
    const n = prof.length - 1, A = (o.arc ?? 1) * Math.PI * 2; let l = 0; const L = prof.map((p, i) => (l += i ? Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]) : 0)), R = Math.max(...prof.map((p) => p[0]));
    this.grid(seg, n, (u, v) => { const p = prof[Math.round(v * n)]; return [p[0] * Math.cos(u * A), p[1], -p[0] * Math.sin(u * A)]; }, { wrapU: !o.arc, flip: o.flip, uv: (u, v) => [u * (o.uvs?.[0] ?? A * R), L[Math.round(v * n)] * (o.uvs?.[1] ?? 1)], tint: o.tint, col: o.col });
  }
  ball(rx: number, ry = rx, rz = rx, su = 10, sv = 7, f?: (d: V3) => number) {
    this.grid(su, sv, (u, v) => { const a = u * Math.PI * 2, b = (v - 0.5) * Math.PI, d: V3 = [Math.cos(b) * Math.cos(a), Math.sin(b), -Math.cos(b) * Math.sin(a)], k = f?.(d) ?? 1; return [d[0] * rx * k, d[1] * ry * k, d[2] * rz * k]; }, { wrapU: true, uv: (u, v) => [u * 6.28 * rx, v * 3.14 * ry] });
  }
  box(w: number, h: number, d: number, bevel?: number) { // 木纹沿最长边
    if (d >= w && d >= h) this.beam([0, 0, d / 2], [0, 0, -d / 2], w, h, { bevel }); else if (w >= h) this.beam([-w / 2, 0, 0], [w / 2, 0, 0], d, h, { bevel }); else this.beam([0, -h / 2, 0], [0, h / 2, 0], w, d, { bevel, up: [0, 0, 1] });
  }
  /** 平面轮廓（xy，逆时针）挤出厚度 */
  slab(sh: [number, number][], th: number, o: { grain?: 'x' | 'y'; bevel?: number } = {}) {
    const pts = sh.map((p) => new THREE.Vector2(...p)), tr = THREE.ShapeUtils.triangulateShape(pts, []), s = TILE_M[LAY[this.cur.k]], pl = this.cur.k === K.DECK, det = this.M.determinant() < 0, r = this.rng.next();
    for (const z of [1, -1]) { const b = this.p.length / 3; for (const q of sh) { _a.set(q[0], q[1], (z * th) / 2).applyMatrix4(this.M); const u = o.grain === 'x' ? q[0] : q[1], v = o.grain === 'x' ? q[1] : q[0]; this.push(_a.x, _a.y, _a.z, pl ? u : u / s + r, pl ? v / (this.cur.x || 0.2) : v / s, this.cur.c, 1, 0, 0); } for (const t of tr) if (z > 0 !== det) this.tri(b + t[0], b + t[1], b + t[2]); else this.tri(b + t[0], b + t[2], b + t[1]); }
    const k = this.cur; if (pl) this.cur = { ...k, k: K.PLAIN };
    for (let i = 0; i < sh.length; i++) { const a = sh[i], c = sh[(i + 1) % sh.length]; this.grid(1, 1, (u, v) => [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, (0.5 - v) * -th], { uv: (u, v) => [u * Math.hypot(c[0] - a[0], c[1] - a[1]), v * th], tint: () => 0.85 }); }
    this.cur = k;
  }
  /** 圆角方块：每面九格，棱上一圈倒角，法线按面积焊接，大面保持平、棱吃高光 */
  rbox(w: number, h: number, d: number, r = Math.min(w, h, d) * 0.18, o: { tint?: (p: V3) => number; col?: (p: V3) => RGB; skip?: string } = {}) {
    const H = [w / 2, h / 2, d / 2], i0 = this.p.length / 3; r = Math.min(r, H[0] * 0.98, H[1] * 0.98, H[2] * 0.98);
    if (r < 0.026 || this.lite) return this.chamfer(H, r, i0, o);
    const pt = (p: V3): V3 => { const q = p.map((v, i) => Math.max(-H[i] + r, Math.min(H[i] - r, v))) as V3, e = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], l = Math.hypot(e[0], e[1], e[2]) || 1; return [q[0] + (e[0] / l) * r, q[1] + (e[1] / l) * r, q[2] + (e[2] / l) * r]; };
    const F: [string, number, number, number, number][] = [['+x', 2, 1, 0, -1], ['-x', 2, 1, 0, 1], ['+y', 0, 2, 1, -1], ['-y', 0, 2, 1, 1], ['+z', 0, 1, 2, 1], ['-z', 0, 1, 2, -1]];
    for (const [nm, a, b, c, s] of F) { if (o.skip?.includes(nm)) continue; const cu = (u: number, k: number) => [-H[k], -H[k] + r, H[k] - r, H[k]][Math.round(u * 3)], sg = nm[0] === '+' ? 1 : -1;
      this.grid(3, 3, (u, v) => { const p: V3 = [0, 0, 0]; p[a] = cu(u, a); p[b] = cu(v, b); p[c] = sg * H[c]; return pt(p); }, { flip: s < 0, uv: (u, v) => [cu(u, a), cu(v, b)], tint: o.tint ? (u, v) => { const p: V3 = [0, 0, 0]; p[a] = cu(u, a); p[b] = cu(v, b); p[c] = sg * H[c]; return o.tint!(p); } : undefined, col: o.col ? (u, v) => { const p: V3 = [0, 0, 0]; p[a] = cu(u, a); p[b] = cu(v, b); p[c] = sg * H[c]; return o.col!(p); } : undefined }); }
    this.weld(i0, 100);
  }
  /** 小件用单面倒角：一条棱两个三角，四十四面顶一百零八面，巴掌大的东西看不出差别 */
  lite = false;
  private chamfer(H: number[], r: number, i0: number, o: { tint?: (p: V3) => number; col?: (p: V3) => RGB; skip?: string }) {
    const v = (sx: number, sy: number, sz: number, ax: number): V3 => { const s = [sx, sy, sz]; return s.map((q, i) => q * (i === ax ? H[i] : H[i] - r)) as V3; }, quad = (a: V3, b: V3, c: V3, d: V3, ax: number) => { const P = [a, b, d, c], [ua, ub] = ax === 0 ? [2, 1] : ax === 1 ? [0, 2] : [0, 1], g = (u: number, w: number) => P[(w > 0.5 ? 2 : 0) + (u > 0.5 ? 1 : 0)], n = [0, 1, 2].map((i) => (b[(i + 1) % 3] - a[(i + 1) % 3]) * (d[(i + 2) % 3] - a[(i + 2) % 3]) - (b[(i + 2) % 3] - a[(i + 2) % 3]) * (d[(i + 1) % 3] - a[(i + 1) % 3])), out = n[0] * (a[0] + c[0]) + n[1] * (a[1] + c[1]) + n[2] * (a[2] + c[2]) > 0;
      this.grid(1, 1, g, { flip: !out, uv: (u, w) => { const p = g(u, w); return [p[ua], p[ub]]; }, tint: o.tint ? (u, w) => o.tint!(g(u, w)) : undefined, col: o.col ? (u, w) => o.col!(g(u, w)) : undefined }); };
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const q = (a: number, b: number): V3 => { const t = [0, 0, 0]; t[ax] = s; t[(ax + 1) % 3] = a; t[(ax + 2) % 3] = b; return v(t[0], t[1], t[2], ax); }; quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), ax);
      for (const s2 of [-1, 1]) { const bx = (ax + 1) % 3, cx = (ax + 2) % 3, e = (w: number, f: number): V3 => { const t = [0, 0, 0]; t[ax] = s; t[bx] = s2; t[cx] = w; return v(t[0], t[1], t[2], f); }; quad(e(-1, ax), e(1, ax), e(1, bx), e(-1, bx), ax); } }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const a = v(x, y, z, 0), b = v(x, y, z, 1), c = v(x, y, z, 2); quad(a, b, c, c, 0); }
    this.weld(i0, 100);
  }
  /** 把同一位置、夹角不超过 deg 的法线并起来；自第 from 个顶点起 */
  weld(from: number, deg = 60) {
    const P = this.p, N = this.n, map = new Map<string, number[]>(), c0 = Math.cos((deg * Math.PI) / 180), n = P.length / 3;
    for (let i = from; i < n; i++) { const k = `${Math.round(P[i * 3] * 2e3)},${Math.round(P[i * 3 + 1] * 2e3)},${Math.round(P[i * 3 + 2] * 2e3)}`, a = map.get(k); if (a) a.push(i); else map.set(k, [i]); }
    for (const g of map.values()) { if (g.length < 2) continue; const src = g.map((i) => [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]), len = src.map((v) => Math.hypot(v[0], v[1], v[2]) || 1e-9);
      g.forEach((i, a) => { let x = 0, y = 0, z = 0; src.forEach((v, b) => { if ((v[0] * src[a][0] + v[1] * src[a][1] + v[2] * src[a][2]) / (len[a] * len[b]) > c0) { x += v[0]; y += v[1]; z += v[2]; } }); N[i * 3] = x; N[i * 3 + 1] = y; N[i * 3 + 2] = z; }); }
  }
  /** 胶囊：两头圆的短柱，沿路径 */
  pill(a: V3, b: V3, r: number, seg = 8, cap = 3) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]) || 1, pt: V3[] = [], rs: number[] = []; for (let i = 0; i <= cap; i++) { const q = (1 - i / cap) * Math.PI / 2; pt.push([a[0] - (d[0] / L) * r * Math.sin(q), a[1] - (d[1] / L) * r * Math.sin(q), a[2] - (d[2] / L) * r * Math.sin(q)]); rs.push(Math.max(0.02 * r, r * Math.cos(q))); } for (let i = 0; i <= cap; i++) { const q = (i / cap) * Math.PI / 2; pt.push([b[0] + (d[0] / L) * r * Math.sin(q), b[1] + (d[1] / L) * r * Math.sin(q), b[2] + (d[2] / L) * r * Math.sin(q)]); rs.push(Math.max(0.02 * r, r * Math.cos(q))); } let l = 0; const S = pt.map((p, i) => (l += i ? Math.hypot(p[0] - pt[i - 1][0], p[1] - pt[i - 1][1], p[2] - pt[i - 1][2]) : 0)); this.tube(pt, (t) => { const x = t * l; let i = 0; while (i < S.length - 2 && x > S[i + 1]) i++; const f = Math.min(1, (x - S[i]) / Math.max(1e-6, S[i + 1] - S[i])); return rs[i] + (rs[i + 1] - rs[i]) * f; }, seg); }
  /** 圆环，默认躺在 xz 面 */
  torus(R: number, r: number, n = 20, seg = 7, up: 'y' | 'z' = 'y', o: SweepOpt = {}) { this.tube(Array.from({ length: n + 1 }, (_, i): V3 => { const a = (i / n) * Math.PI * 2; return up === 'y' ? [Math.cos(a) * R, 0, Math.sin(a) * R] : [Math.cos(a) * R, Math.sin(a) * R, 0]; }), r, seg, { closed: true, up: up === 'y' ? [0, 1, 0] : [0, 0, 1], ...o }); }
  /** 当前变换下局部 +z 的方位角，纸盆与旗杆要用 */
  get yaw() { const e = this.M.elements; return Math.atan2(e[8], e[10]); }
  /** 把另一份几何并进来 */
  add(o: Mesher) { const b = this.p.length / 3; if (o.w.length || this.w.length) { while (this.w.length < this.p.length) this.w.push(0); for (let i = 0; i < o.p.length; i++) this.w.push(o.w[i] ?? 0); } for (const k of ['p', 'n', 'c', 't', 'm', 'si', 'sw'] as const) for (const x of o[k]) this[k].push(x); for (const i of o.ix) this.ix.push(i + b); }

  /**
   * 把遮蔽烤进顶点：几何体素化后每个顶点射 16 条短光线。环境光来自 IBL，没有它船舱会亮得像纸盒。
   * box 限定参与遮挡的范围（桅杆之类又高又细的不必体素化）。
   */
  bakeAO(cell: number, dist: number, yMax = 1e9, k = 1) {
    const P = this.p, N = this.n, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < P.length; i += 3) { if (P[i + 1] > yMax) continue; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], P[i + a]); hi[a] = Math.max(hi[a], P[i + a]); } }
    const nx = Math.ceil((hi[0] - lo[0]) / cell) + 3, ny = Math.ceil((hi[1] - lo[1]) / cell) + 3, nz = Math.ceil((hi[2] - lo[2]) / cell) + 3, g = new Uint8Array(nx * ny * nz);
    const id = (x: number, y: number, z: number) => { const i = Math.floor((x - lo[0]) / cell) + 1, j = Math.floor((y - lo[1]) / cell) + 1, l = Math.floor((z - lo[2]) / cell) + 1; return i < 0 || j < 0 || l < 0 || i >= nx || j >= ny || l >= nz ? -1 : (l * ny + j) * nx + i; };
    for (let t = 0; t < this.ix.length; t += 3) {
      const a = this.ix[t] * 3, b = this.ix[t + 1] * 3, c = this.ix[t + 2] * 3; if (Math.min(P[a + 1], P[b + 1], P[c + 1]) > yMax) continue;
      const e1 = Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]), e2 = Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]), n1 = Math.min(200, Math.ceil((e1 / cell) * 1.4)), n2 = Math.min(200, Math.ceil((e2 / cell) * 1.4));
      for (let i = 0; i <= n1; i++) for (let j = 0; j <= n2; j++) { const u = i / Math.max(1, n1), v = j / Math.max(1, n2); if (u + v > 1.001) continue; const w = 1 - u - v, q = id(P[a] * w + P[b] * u + P[c] * v, P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, P[a + 2] * w + P[b + 2] * u + P[c + 2] * v); if (q >= 0) g[q] = 1; }
    }
    const D: V3[] = []; for (let i = 0; i < 16; i++) { const r = Math.sqrt((i + 0.5) / 16), a = i * 2.39996; D.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]); }
    const st = Math.ceil(dist / cell);
    for (let i = 0, v = 0; i < P.length; i += 3, v++) {
      _n.set(N[i], N[i + 1], N[i + 2]).normalize(); _b.set(Math.abs(_n.x) > 0.8 ? 0 : 1, Math.abs(_n.x) > 0.8 ? 1 : 0, 0).cross(_n).normalize(); _c.crossVectors(_n, _b); let o = 0;
      for (const d of D) { const x = _b.x * d[0] + _c.x * d[1] + _n.x * d[2], y = _b.y * d[0] + _c.y * d[1] + _n.y * d[2], z = _b.z * d[0] + _c.z * d[1] + _n.z * d[2], ox = P[i] + _n.x * cell * 1.35, oy = P[i + 1] + _n.y * cell * 1.35, oz = P[i + 2] + _n.z * cell * 1.35;
        for (let s = 0; s < st; s++) { const e = (s + 0.4) * cell, q = id(ox + x * e, oy + y * e, oz + z * e); if (q < 0) { if (s > 2) break; continue; } if (g[q]) { o += 1 - (s / st) * 0.65; break; } } }
      this.c[v * 4 + 3] *= 1 - k * (1 - Math.pow(1 - o / D.length, 1.25));
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), nv = this.p.length / 3, n8 = new Int8Array(nv * 4);
    const flat = new Map<number, number>(); for (let i = 0; i < nv; i++) if (Math.hypot(this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]) < 1e-6) flat.set(i, -1);
    if (flat.size) this.ix.forEach((v, k) => { if (flat.has(v)) flat.set(v, k - (k % 3)); }); // 收尖处法线会抵消成零，着色器一归一化就是坏像素：借所在三角的面法线
    const at = (v: number, o: THREE.Vector3) => o.set(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2]);
    for (let i = 0; i < nv; i++) { _n.set(this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]); const t = flat.get(i); if (t !== undefined) { if (t >= 0) { const a = at(this.ix[t], new THREE.Vector3()); _n.crossVectors(at(this.ix[t + 1], _b).sub(a), at(this.ix[t + 2], _c).sub(a)); } if (_n.lengthSq() < 1e-16) _n.set(0, 1, 0); } _n.normalize(); n8[i * 4] = Math.round(_n.x * 127); n8[i * 4 + 1] = Math.round(_n.y * 127); n8[i * 4 + 2] = Math.round(_n.z * 127); }
    const u8 = (a: number[]) => Uint8Array.from(a, (x) => Math.max(0, Math.min(255, Math.round(x * 255))));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(n8, 4, true));
    g.setAttribute('aC', new THREE.BufferAttribute(u8(this.c), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(u8(this.m), 4, true)); g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(this.t), 2));
    if (this.w.length) { while (this.w.length < this.p.length) this.w.push(0); g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(this.w), 3)); }
    if (this.si.length) { g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint8Array.from(this.si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(this.sw), 4)); }
    g.setIndex(nv > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.ix), 1) : new THREE.BufferAttribute(new Uint16Array(this.ix), 1)); g.computeBoundingSphere(); return g;
  }
}
