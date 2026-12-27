// 合并网格的「笔」：所有建筑、礁石、地标、植株都往同一种顶点格式里画，最后一次绘制画完。
// 顶点通道 aM（四个 0..255）：建筑类 = 图层, 自发光, 青苔/飘动, 遮蔽；植物类 = 摆动, 颤动, 遮蔽, 自发光。
import * as THREE from 'three';
import { Rng } from '../../../core/rng';
export type C3 = readonly [number, number, number];
export type V3 = readonly [number, number, number];
/** 程序纹理图层（见 tex.ts） */
export const L = { PLAIN: 0, WOOD: 1, PLANK: 2, BARK: 3, TILE: 4, THATCH: 5, PLASTER: 6, STONE: 7, COBBLE: 8, CLOTH: 9, LATTICE: 10, ROCK: 11, ROCK2: 12, ICE: 13, METAL: 14, NET: 15 } as const;
/** 每层一个平铺单元对应的米数 */
const TS = [3, 2.2, 1.8, 1.6, 2, 2.2, 5, 3, 3.6, 2, 1, 9, 11, 10, 2, 1.1];
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix3 = (a: C3, b: C3, t: number): C3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mul3 = (a: C3, k: number): C3 => [a[0] * k, a[1] * k, a[2] * k];
export interface Lamp { p: V3; c: C3; i: number; r: number; halo: number }
export interface RopeSeg { a: V3; b: V3; w: number; c: C3 }
const _v = new THREE.Vector3(), _m = new THREE.Matrix4();

export class Geo {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; mm: number[] = []; idx: number[] = []; lit: Float32Array | null = null; /** 细管上的点 → 管半径（米）。远了不足一像素时顶点里按它加粗，否则采样点落空，杆子就一段一段地断 */ readonly thin = new Map<number, number>();
  t = new THREE.Matrix4(); private st: THREE.Matrix4[] = [];
  // 画笔状态
  c: C3 = [0.2, 0.2, 0.2]; L: number = L.WOOD; glow = 0; z = 0; ao = 1; /** 每个部件的明暗抖动：木板、石块彼此不同，才不像塑料 */ jit = 0.1;
  private k = 1; lamps: Lamp[] = []; ropes: RopeSeg[] = []; smokes: { p: V3; s: number; c?: C3 }[] = [];
  r: Rng; /** 每层贴图一个单元的米数；建筑笔换成全 1，uv 直接就是米 */ ts = TS;
  constructor(seed: number | Rng = 1) { this.r = typeof seed === 'number' ? new Rng(seed) : seed; }
  /** 木纹顺着长边走；墙板、瓦楞这类有上下之分的层不转 */
  grain() { return true; }
  get n() { return this.pos.length / 3; }
  push() { this.st.push(this.t.clone()); return this; }
  pop() { this.t.copy(this.st.pop()!); return this; }
  move(x: number, y: number, z: number) { this.t.multiply(_m.makeTranslation(x, y, z)); return this; }
  rotY(a: number) { this.t.multiply(_m.makeRotationY(a)); return this; }
  rotX(a: number) { this.t.multiply(_m.makeRotationX(a)); return this; }
  rotZ(a: number) { this.t.multiply(_m.makeRotationZ(a)); return this; }
  scale(x: number, y = x, z = x) { this.t.multiply(_m.makeScale(x, y, z)); return this; }
  /** 在局部坐标系里画一段 */
  at(x: number, y: number, z: number, ry: number, f: () => void, s = 1) { this.push(); this.move(x, y, z); if (ry) this.rotY(ry); if (s !== 1) this.scale(s); f(); this.pop(); return this; }
  /** 浮在水上、会动的东西不长潮痕青苔（层号加 64 告诉着色器） */ clean = false;
  pen(c: C3, layer: number, o: { glow?: number; z?: number; ao?: number; jit?: number } = {}) { this.c = c; this.L = layer; this.glow = o.glow ?? 0; this.z = o.z ?? 0; this.ao = o.ao ?? 1; this.jit = o.jit ?? 0.1; return this; }
  /** 新部件：换一次明暗 */
  part() { this.k = 1 + (this.r.next() * 2 - 1) * this.jit; return this; }
  world(p: V3): V3 { _v.set(p[0], p[1], p[2]).applyMatrix4(this.t); return [_v.x, _v.y, _v.z]; }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, k = 1): number {
    const e = this.t.elements, i = this.pos.length / 3;
    this.pos.push(e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!);
    nx /= e[0]! ** 2 + e[1]! ** 2 + e[2]! ** 2; ny /= e[4]! ** 2 + e[5]! ** 2 + e[6]! ** 2; nz /= e[8]! ** 2 + e[9]! ** 2 + e[10]! ** 2;
    const a = e[0]! * nx + e[4]! * ny + e[8]! * nz, b = e[1]! * nx + e[5]! * ny + e[9]! * nz, c = e[2]! * nx + e[6]! * ny + e[10]! * nz, l = Math.sqrt(a * a + b * b + c * c);
    if (l > 1e-9) this.nor.push(a / l, b / l, c / l); else this.nor.push(0, 1, 0); // 退化面给个朝上法线：零向量进着色器归一化就是 NaN，会被泛光扩成一团死白
    this.uv.push(u, v);
    const q = this.k * k; this.col.push(this.c[0] * q, this.c[1] * q, this.c[2] * q);
    this.mm.push(this.clean ? this.L + 64 : this.L, this.glow, this.z * 255, this.ao * 255);
    return i;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  quadI(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  /** 平面多边形（逆时针），贴图按米平铺；along 指定木纹走向 */
  poly(p: V3[], o: { uv?: number[]; along?: V3; two?: boolean; off?: [number, number] } = {}) {
    const s = this.ts[this.L]!, n = norm(cross(sub(p[1]!, p[0]!), sub(p[2]!, p[0]!))), a = norm(o.along ?? sub(p[1]!, p[0]!)), b = cross(n, a), ou = o.off?.[0] ?? 0, ov = o.off?.[1] ?? 0;
    for (const f of o.two ? [1, -1] : [1]) {
      const i = p.map((q, j) => this.v(q[0], q[1], q[2], n[0] * f, n[1] * f, n[2] * f, o.uv ? o.uv[j * 2]! : dot(q, a) / s + ou, o.uv ? o.uv[j * 2 + 1]! : dot(q, b) / s + ov));
      for (let j = 2; j < i.length; j++) f > 0 ? this.tri(i[0]!, i[j - 1]!, i[j]!) : this.tri(i[0]!, i[j]!, i[j - 1]!);
    }
    return this;
  }
  /** 细分四边形：大面积的墙和地要有足够顶点来承接烘焙的灯光与遮蔽 */
  sheet(a: V3, b: V3, c: V3, d: V3, step = 1.2, o: { off?: [number, number]; fit?: boolean } = {}) {
    const nu = Math.max(1, Math.round(len(sub(b, a)) / step)), nv = Math.max(1, Math.round(len(sub(d, a)) / step)), s = this.ts[this.L]!, n = norm(cross(sub(b, a), sub(d, a))), i0 = this.n, lu = o.fit ? s : len(sub(b, a)), lv = o.fit ? s : len(sub(d, a));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = add(add(add(mul3(a, (1 - u) * (1 - v)), b, u * (1 - v)), c, u * v), d, (1 - u) * v); this.v(p[0], p[1], p[2], n[0], n[1], n[2], (u * lu) / s + (o.off?.[0] ?? 0), (v * lv) / s + (o.off?.[1] ?? 0)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = i0 + j * (nu + 1) + i; this.quadI(q, q + 1, q + nu + 2, q + nu + 1); }
    return this;
  }
  /** 长方体，(x,z) 为中心、y 为底。faces 位掩码 +x1 -x2 +y4 -y8 +z16 -z32；taper 顶面缩放 */
  box(x: number, y: number, z: number, w: number, h: number, d: number, faces = 55, taper = 1) {
    this.part(); const X = w / 2, Z = d / 2, s = this.ts[this.L]!, ox = this.r.next(), oy = this.r.next(), T = taper;
    const f = (p: V3[], n: V3, a: number, b: number) => { const sw = b > a * 1.2 && this.grain(), i = p.map((q, j) => { const u = (j === 1 || j === 2 ? a : 0) / s, v = (j > 1 ? b : 0) / s; return this.v(x + q[0], y + q[1], z + q[2], n[0], n[1], n[2], (sw ? v : u) + ox, (sw ? u : v) + oy); }); this.quadI(i[0]!, i[1]!, i[2]!, i[3]!); };
    const b: V3[] = [[-X, 0, Z], [X, 0, Z], [X, 0, -Z], [-X, 0, -Z]], t: V3[] = [[-X * T, h, Z * T], [X * T, h, Z * T], [X * T, h, -Z * T], [-X * T, h, -Z * T]];
    if (faces & 1) f([b[1]!, b[2]!, t[2]!, t[1]!], [1, 0, 0], d, h); if (faces & 2) f([b[3]!, b[0]!, t[0]!, t[3]!], [-1, 0, 0], d, h);
    if (faces & 4) f([t[0]!, t[1]!, t[2]!, t[3]!], [0, 1, 0], w, d); if (faces & 8) f([b[3]!, b[2]!, b[1]!, b[0]!], [0, -1, 0], w, d);
    if (faces & 16) f([b[0]!, b[1]!, t[1]!, t[0]!], [0, 0, 1], w, h); if (faces & 32) f([b[2]!, b[3]!, t[3]!, t[2]!], [0, 0, -1], w, h);
    return this;
  }
  /** 圆角长方体：竖棱倒圆 r，顶棱倒角 b。u 沿周长、v 沿高，都以米计 */
  rbox(x: number, y: number, z: number, w: number, h: number, d: number, r = 0.12, o: { b?: number; seg?: number; step?: number; taper?: number; bottom?: boolean; open?: boolean } = {}) {
    this.part(); const seg = o.seg ?? 3, b = Math.min(o.b ?? r * 0.6, h * 0.45), X = w / 2, Z = d / 2, q = Math.min(r, X, Z), P: [number, number, number, number, number][] = [], s = this.ts[this.L]!, tp = o.taper ?? 1, st = o.step ?? 1e9;
    const cs: [number, number, number][] = [[X - q, Z - q, 0], [X - q, -Z + q, 1], [-X + q, -Z + q, 2], [-X + q, Z - q, 3]]; let u = 0; // 俯视从 +z 面右端起，顺着 +x 面往后绕
    cs.forEach(([cx, cz, k], c) => { for (let i = 0; i <= seg; i++) { const a = (k + i / seg) * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a), px = cx + nx * q, pz = cz + nz * q, l = P[P.length - 1]; if (l) u += Math.hypot(px - l[0], pz - l[1]); P.push([px, pz, nx, nz, u]); } const n = cs[(c + 1) % 4]!, a = (k + 1) * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a), l = P[P.length - 1]!, ex = n[0] + nx * q, ez = n[1] + nz * q, L_ = Math.hypot(ex - l[0], ez - l[1]), m = Math.floor(L_ / st); for (let i = 1; i <= m; i++) { const t = i / (m + 1); P.push([l[0] + (ex - l[0]) * t, l[1] + (ez - l[1]) * t, nx, nz, l[4] + L_ * t]); } u = P[P.length - 1]![4]; });
    const f = P[0]!; P.push([f[0], f[1], f[2], f[3], u + Math.hypot(f[0] - P[P.length - 1]![0], f[1] - P[P.length - 1]![1])]);
    const nv = Math.max(1, Math.round((h - b) / Math.min(st, 1e3))), R: [number, number, number][] = []; for (let i = 0; i <= nv; i++) R.push([((h - b) * i) / nv, 0, 0]); if (b > 0.004) R.push([h, b, 0.75]); const i0 = this.n, W = P.length, ku = this.grain() ? 1 : 1; void ku;
    for (const [yy, ins, up] of R) { const t = 1 + (tp - 1) * (yy / h); for (const p of P) { const hx = (p[0] - p[2] * ins) * t, hz = (p[1] - p[3] * ins) * t; this.v(x + hx, y + yy, z + hz, p[2] * (1 - up), up, p[3] * (1 - up), p[4] / s, (yy + ins * 0.4) / s); } }
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = i0 + j * W + i; this.quadI(a, a + 1, a + W + 1, a + W); }
    if (!o.open) { const c = this.v(x, y + h, z, 0, 1, 0, x / s, z / s), j0 = this.n; for (const p of P) { const ins = b > 0.004 ? b : 0; this.v(x + (p[0] - p[2] * ins) * tp, y + h, z + (p[1] - p[3] * ins) * tp, 0, 1, 0, (x + p[0]) / s, (z + p[1]) / s); } for (let i = 0; i < W - 1; i++) this.tri(c, j0 + i, j0 + i + 1); }
    if (o.bottom) { const c = this.v(x, y, z, 0, -1, 0, x / s, z / s), j0 = this.n; for (const p of P) this.v(x + p[0], y, z + p[1], 0, -1, 0, (x + p[0]) / s, (z + p[1]) / s); for (let i = 0; i < W - 1; i++) this.tri(c, j0 + i + 1, j0 + i); }
    return this;
  }
  /** 圆环，轴沿局部 z；a0..a1 为弧段 */
  torus(x: number, y: number, z: number, R: number, r: number, n = 20, m = 6, a0 = 0, a1 = Math.PI * 2) { this.push(); this.move(x, y, z); this.grid(n, m, (u, v) => { const a = a0 + (a1 - a0) * u, b = v * Math.PI * 2, q = R + Math.cos(b) * r; return [Math.cos(a) * q, Math.sin(a) * q, Math.sin(b) * r]; }, { su: R * (a1 - a0), sv: r * 6.28 }); return this.pop(); }
  /** 直纹板：平面轮廓（xy，逆时针、凸）沿 z 拉伸 t 厚 */
  slab(p: readonly (readonly [number, number])[], t: number, o: { back?: boolean } = {}) { this.part(); const n = p.length, f = p.map((q) => [q[0], q[1], t / 2] as V3), b = p.map((q) => [q[0], q[1], -t / 2] as V3); this.poly(f, { along: [1, 0, 0] }); if (o.back !== false) this.poly([...b].reverse(), { along: [-1, 0, 0] }); for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.poly([f[i]!, b[i]!, b[j]!, f[j]!], { along: [0, 0, -1] }); } return this; }
  /** 从 a 到 b 的方木 */
  beam(a: V3, b: V3, w: number, h = w, ends = true) {
    this.part(); const d = norm(sub(b, a)), s0 = Math.abs(d[1]) > 0.95 ? ([1, 0, 0] as V3) : norm(cross([0, 1, 0], d)), u0 = cross(d, s0), l = len(sub(b, a)), s = this.ts[this.L]!, o = this.r.next(), W = w / 2, H = h / 2;
    const c = (p: V3, i: number, j: number) => add(add(p, s0, i * W), u0, j * H);
    const f = (p: V3[], n: V3, a1: number, b1: number) => { const i = p.map((q, j) => this.v(q[0], q[1], q[2], n[0], n[1], n[2], (j === 1 || j === 2 ? a1 : 0) / s + o, (j > 1 ? b1 : 0) / s + o * 3)); this.quadI(i[0]!, i[1]!, i[2]!, i[3]!); };
    f([c(a, 1, -1), c(b, 1, -1), c(b, 1, 1), c(a, 1, 1)].reverse(), s0, l, h); f([c(b, -1, -1), c(a, -1, -1), c(a, -1, 1), c(b, -1, 1)].reverse(), mul3(s0, -1), l, h);
    f([c(a, -1, 1), c(b, -1, 1), c(b, 1, 1), c(a, 1, 1)], u0, l, w); f([c(a, 1, -1), c(b, 1, -1), c(b, -1, -1), c(a, -1, -1)], mul3(u0, -1), l, w);
    if (ends) { f([c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1)], d, w, h); f([c(a, 1, -1), c(a, -1, -1), c(a, -1, 1), c(a, 1, 1)], mul3(d, -1), w, h); }
    return this;
  }
  /** 沿折线的圆管。rad 为各点半径；uv 可给矩形区域（植物图集） */
  tube(p: V3[], rad: number[], sides = 6, o: { rect?: readonly number[]; cap?: boolean; k?: (i: number) => number; m?: (i: number) => void; vs?: number } = {}) {
    this.part(); const n = p.length, i0 = this.n; let side: V3 = [1, 0, 0], acc = 0; const s = this.ts[this.L]!, R = o.rect;
    for (let i = 0; i < n; i++) {
      const d = norm(sub(p[Math.min(n - 1, i + 1)]!, p[Math.max(0, i - 1)]!));
      if (i === 0) side = Math.abs(d[1]) > 0.9 ? norm(cross([0, 0, 1], d)) : norm(cross([0, 1, 0], d)); side = norm(sub(side, mul3(d, dot(side, d))));
      const up = cross(d, side); if (i) acc += len(sub(p[i]!, p[i - 1]!)); o.m?.(i);
      const slope = i < n - 1 ? (rad[i]! - rad[i + 1]!) / (len(sub(p[i + 1]!, p[i]!)) || 1) : 0;
      if (!R && rad[i]! < 0.2) for (let j = 0; j <= sides; j++) this.thin.set(this.n + j, Math.max(rad[i]!, 0.004));
      for (let j = 0; j <= sides; j++) { const a = (j / sides) * Math.PI * 2, c = Math.cos(a), t = Math.sin(a), nn = add(add(mul3(side, c), up, t), d, slope), q = add(p[i]!, add(mul3(side, c), up, t), rad[i]!);
        const u = j / sides, v = R ? (R[1]! + (R[3]! - R[1]!) * (Math.abs((((acc * (o.vs ?? 0.25)) % 2) + 2) % 2 - 1))) : acc / s;
        this.v(q[0], q[1], q[2], nn[0], nn[1], nn[2], R ? R[0]! + (R[2]! - R[0]!) * u : v, R ? v : u * Math.max(1, Math.round((rad[0]! * 6.28) / s)), o.k?.(i) ?? 1); }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const q = i0 + i * (sides + 1) + j; this.quadI(q, q + 1, q + sides + 2, q + sides + 1); }
    if (o.cap) { const d = norm(sub(p[n - 1]!, p[n - 2]!)), c = p[n - 1]!, a = this.v(c[0], c[1], c[2], d[0], d[1], d[2], R ? R[0]! : 0, R ? R[1]! : 0), b = i0 + (n - 1) * (sides + 1); for (let j = 0; j < sides; j++) this.tri(b + j, b + j + 1, a); }
    return this;
  }
  /** 旋转体，轮廓 [半径, 高]，自下而上；相邻同点表示硬边 */
  lathe(pf: readonly (readonly [number, number])[], seg = 10, o: { a0?: number; a1?: number; wob?: number } = {}) {
    this.part(); const i0 = this.n, s = this.ts[this.L]!, a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, R = Math.max(...pf.map((q) => q[0])), rep = Math.max(1, Math.round((R * (a1 - a0)) / s)); let acc = 0;
    for (let i = 0; i < pf.length; i++) {
      const a = pf[Math.max(0, i - 1)]!, b = pf[Math.min(pf.length - 1, i + 1)]!, q = pf[i]!, same = (x: typeof a, y: typeof a) => x[0] === y[0] && x[1] === y[1];
      const p0 = i && same(a, q) ? q : a, p1 = i < pf.length - 1 && same(b, q) ? q : b; let dr = p1[0] - p0[0], dy = p1[1] - p0[1]; if (!dr && !dy) dy = 1; const l = Math.hypot(dr, dy); if (i) acc += Math.hypot(q[0] - a[0], q[1] - a[1]);
      for (let j = 0; j <= seg; j++) { const t = a0 + ((a1 - a0) * j) / seg, c = Math.sin(t), z = Math.cos(t), w = 1 + (o.wob ? Math.sin(t * 3 + q[1]) * o.wob : 0); this.v(q[0] * c * w, q[1], q[0] * z * w, (dy / l) * c, -dr / l, (dy / l) * z, (j / seg) * rep, acc / s); }
    }
    for (let i = 0; i < pf.length - 1; i++) for (let j = 0; j < seg; j++) { const q = i0 + i * (seg + 1) + j; if (pf[i]![0] === pf[i + 1]![0] && pf[i]![1] === pf[i + 1]![1]) continue; if (pf[i]![0] < 1e-4) this.tri(q, q + seg + 2, q + seg + 1); else if (pf[i + 1]![0] < 1e-4) this.tri(q, q + 1, q + seg + 1); else this.quadI(q, q + 1, q + seg + 2, q + seg + 1); }
    return this;
  }
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, seg = 8, cap = true) { this.push(); this.move(x, y, z); this.lathe(cap ? [[r0, 0], [r1, h], [r1, h], [0, h]] : [[r0, 0], [r1, h]], seg); return this.pop(); }
  /** 参数曲面：f(u,v) 返回位置；法线由有限差分得出。su/sv 为贴图米数 */
  grid(nu: number, nv: number, f: (u: number, v: number) => V3, o: { su?: number; sv?: number; flip?: boolean; two?: boolean; m?: (u: number, v: number) => number | void; rect?: readonly number[] } = {}) {
    this.part(); const s = this.ts[this.L]!, su = (o.su ?? s) / s, sv = (o.sv ?? s) / s, P: V3[] = [], W = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
    for (const fl of o.two ? [false, true] : [!!o.flip]) {
      const i0 = this.n;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const p = P[j * W + i]!, du = sub(P[j * W + Math.min(nu, i + 1)]!, P[j * W + Math.max(0, i - 1)]!), dv = sub(P[Math.min(nv, j + 1) * W + i]!, P[Math.max(0, j - 1) * W + i]!); let n = norm(cross(du, dv)); if (fl) n = mul3(n, -1);
        const k = o.m?.(i / nu, j / nv) ?? 1, R = o.rect; this.v(p[0], p[1], p[2], n[0], n[1], n[2], R ? R[0]! + (R[2]! - R[0]!) * (i / nu) : (i / nu) * su, R ? R[1]! + (R[3]! - R[1]!) * (j / nv) : (j / nv) * sv, k as number);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = i0 + j * W + i; fl ? this.quadI(q, q + W, q + W + 1, q + 1) : this.quadI(q, q + 1, q + W + 1, q + W); }
    }
    return this;
  }
  /** 有棱角的石块：被平面切过的球，加层理台阶；每面独立法线，贴图按主轴投影 */
  rock(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, o: { d?: number; cuts?: number; strata?: number; rough?: number; seed?: number; tint?: (x: number, y: number, z: number, n: V3) => number; shape?: (d: V3) => V3; flat?: number } = {}) {
    const R = new Rng(o.seed ?? Math.floor(this.r.next() * 1e9)), pl: { n: V3; d: number }[] = [], base = ico(o.d ?? 2), s = this.ts[this.L]!;
    for (let i = 0; i < (o.cuts ?? 9); i++) pl.push({ n: norm([R.range(-1, 1), R.range(-0.75, 1), R.range(-1, 1)]), d: R.range(0.62, 0.92) });
    const sx = R.range(0, 9), rough = o.rough ?? 0.09, st = o.strata ?? 0;
    const pts = base.p.map((d) => {
      let q: V3 = d; for (const c of pl) { const k = dot(q, c.n); if (k > c.d) q = add(q, c.n, c.d - k); }
      const nz = noise3(d[0] * 2.3 + sx, d[1] * 2.3, d[2] * 2.3) - 0.5, nf = (o.d ?? 2) > 2 ? noise3(d[0] * 6.1, d[1] * 7.3 + sx, d[2] * 6.1) - 0.5 : 0; q = mul3(q, 1 + nz * rough * 4 + nf * rough * 1.7);
      if (st) { const yy = q[1] * ry, b = yy / st + noise3(q[0] * 1.5, sx, q[2] * 1.5) * 0.8, f = b - Math.floor(b); q = [q[0] * (1 + (f - 0.5) * 0.16), q[1], q[2] * (1 + (f - 0.5) * 0.16)]; }
      if (o.shape) q = o.shape(q);
      return [cx + q[0] * rx, cy + q[1] * ry, cz + q[2] * rz] as V3;
    });
    const sm: V3[] = o.flat === undefined ? [] : pts.map(() => [0, 0, 0] as V3), F = o.flat ?? 1; if (sm.length) for (const f of base.f) { const n = cross(sub(pts[f[1]]!, pts[f[0]]!), sub(pts[f[2]]!, pts[f[0]]!)); for (const i of f) sm[i] = add(sm[i]!, n); }
    this.part(); const j0 = this.jit;
    for (const f of base.f) {
      const a = pts[f[0]]!, b = pts[f[1]]!, c = pts[f[2]]!, n = norm(cross(sub(b, a), sub(c, a))); if (!isFinite(n[0])) continue;
      const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]), uvp = (p: V3): [number, number] => ay > ax && ay > az ? [p[0] / s, p[2] / s] : ax > az ? [p[2] / s, p[1] / s] : [p[0] / s, p[1] / s];
      const i = f.map((q) => { const p = pts[q]!, t = uvp(p), m = sm.length ? norm(add(mul3(norm(sm[q]!), 1 - F), n, F)) : n; return this.v(p[0], p[1], p[2], m[0], m[1], m[2], t[0], t[1], o.tint ? o.tint(p[0], p[1], p[2], n) : 1 + (noise3(p[0] * 0.7, p[1] * 0.7, p[2] * 0.7) - 0.5) * 0.5 * (j0 * 10)); }); this.tri(i[0]!, i[1]!, i[2]!);
    }
    return this;
  }
  /** 悬垂绳索：只记录线段，由 lines.ts 画成朝相机的细带 */
  rope(a: V3, b: V3, sag = 0.4, w = 0.025, c: C3 = [0.16, 0.12, 0.07], n = 8) { let p = this.world(a); for (let i = 1; i <= n; i++) { const t = i / n, q = this.world([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); this.ropes.push({ a: p, b: q, w, c }); p = q; } return this; }
  /** 登记一盏灯：烘焙暖光、画光晕 */
  lamp(x: number, y: number, z: number, c: C3 = [1, 0.55, 0.2], i = 1, r = 9, halo = 1) { this.lamps.push({ p: this.world([x, y, z]), c, i, r, halo }); return this; }
  smoke(x: number, y: number, z: number, s = 1, c?: C3) { this.smokes.push({ p: this.world([x, y, z]), s, c }); return this; }
  append(g: Geo, m?: THREE.Matrix4) {
    const i0 = this.n; const e = m?.elements;
    if (!e) { for (const v of g.pos) this.pos.push(v); for (const v of g.nor) this.nor.push(v); }
    else for (let i = 0; i < g.n; i++) { const x = g.pos[i * 3]!, y = g.pos[i * 3 + 1]!, z = g.pos[i * 3 + 2]!, a = g.nor[i * 3]!, b = g.nor[i * 3 + 1]!, c = g.nor[i * 3 + 2]!, n = norm([e[0]! * a + e[4]! * b + e[8]! * c, e[1]! * a + e[5]! * b + e[9]! * c, e[2]! * a + e[6]! * b + e[10]! * c]); this.pos.push(e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!); this.nor.push(n[0], n[1], n[2]); }
    for (const k of ['uv', 'col', 'mm'] as const) for (const v of g[k]) this[k].push(v);
    for (const [i, r] of g.thin) this.thin.set(i + i0, r); for (const i of g.idx) this.idx.push(i + i0); return i0;
  }
  /** 打包成显存紧凑的几何体。org：以该点为原点存储，避免大坐标丢精度 */
  build(o: { norm?: boolean; org?: V3 } = {}): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.n, p = new Float32Array(this.pos), N = new Int8Array(n * 4), C = new Uint16Array(n * 4), G = this.lit ? new Uint8Array(n * 4) : null;
    if (o.org) for (let i = 0; i < n; i++) { p[i * 3]! -= o.org[0]; p[i * 3 + 1]! -= o.org[1]; p[i * 3 + 2]! -= o.org[2]; }
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { N[i * 4 + k] = Math.round(this.nor[i * 3 + k]! * 127); C[i * 4 + k] = Math.min(65535, Math.max(0, this.col[i * 3 + k]! * 65535)); if (G) G[i * 4 + k] = Math.min(255, Math.sqrt(this.lit![i * 3 + k]! / 4) * 255); }
    for (let i = 0; i < n; i++) C[i * 4 + 3] = 65535; if (!o.norm) for (const [i, r] of this.thin) C[i * 4 + 3] = Math.round((1 - r / 0.2) * 32767); // 只有实体件用得到；植株的这一格另有用处
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(this.mm.map((v) => Math.min(255, Math.max(0, Math.round(v))))), 4, !!o.norm));
    if (G) g.setAttribute('aL', new THREE.BufferAttribute(G, 4, true));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

const icoCache = new Map<number, { p: V3[]; f: [number, number, number][] }>();
/** 细分二十面体（共享顶点）。d=1 80 面，2 320 面 */
export function ico(d: number) {
  const hit = icoCache.get(d); if (hit) return hit;
  const t = (1 + Math.sqrt(5)) / 2; let p: V3[] = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(norm);
  let f: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let k = 0; k < d; k++) { const m = new Map<number, number>(), mid = (a: number, b: number) => { const key = a < b ? a * 65536 + b : b * 65536 + a; let i = m.get(key); if (i === undefined) { i = p.length; p.push(norm(add(p[a]!, p[b]!))); m.set(key, i); } return i; }; p = p.slice(); f = f.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]] as [number, number, number][]; }); }
  const r = { p, f }; icoCache.set(d, r); return r;
}
const h3 = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 & 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** 三维值噪声 0..1 */
export function noise3(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = (q: number) => { const c00 = h3(i, j, k + q), c10 = h3(i + 1, j, k + q), c01 = h3(i, j + 1, k + q), c11 = h3(i + 1, j + 1, k + q); return (c00 + (c10 - c00) * u) * (1 - v) + (c01 + (c11 - c01) * u) * v; };
  return a(0) + (a(1) - a(0)) * w;
}
export const fbm2 = (x: number, y: number, s: number, o = 3) => { let a = 0, k = 0.5, t = 0; for (let i = 0; i < o; i++) { a += noise3(x, s + i * 7.3, y) * k; t += k; x = x * 2.03 + 5.1; y = y * 2.03 + 1.7; k *= 0.5; } return a / t; };

/**
 * 体素光线烘焙：环境遮蔽写入 aM.w，灯的暖光写入 aL。屋檐下、栈桥底、巷子里的暗，和夜里灯下的一圈亮，全靠它，运行时零成本。
 * ground：该高度以下视为实心（地面）
 */
export function bake(g: Geo, o: { cell?: number; dist?: number; rays?: number; ground?: ((x: number, z: number) => number) | null; min?: number; lamps?: Lamp[]; more?: Geo[] } = {}) {
  const c = o.cell ?? 0.55, D = Math.round((o.dist ?? 7) / c), rays = o.rays ?? 14, n = g.n; if (!n) return;
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) { const x = g.pos[i * 3]!, y = g.pos[i * 3 + 1]!, z = g.pos[i * 3 + 2]!; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 -= c; y0 -= c; z0 -= c; const X = Math.min(420, Math.ceil((x1 - x0) / c) + 2), Y = Math.min(200, Math.ceil((y1 - y0) / c) + 2), Z = Math.min(420, Math.ceil((z1 - z0) / c) + 2), vox = new Uint8Array(X * Y * Z);
  const put = (x: number, y: number, z: number) => { const i = ((x - x0) / c) | 0, j = ((y - y0) / c) | 0, k = ((z - z0) / c) | 0; if (i >= 0 && j >= 0 && k >= 0 && i < X && j < Y && k < Z) vox[(k * Y + j) * X + i] = 1; };
  for (const q of [g, ...(o.more ?? [])]) for (let t = 0; t < q.idx.length; t += 3) {
    const a = q.idx[t]! * 3, b = q.idx[t + 1]! * 3, d = q.idx[t + 2]! * 3, P = q.pos, ax = P[a]!, ay = P[a + 1]!, az = P[a + 2]!, ux = P[b]! - ax, uy = P[b + 1]! - ay, uz = P[b + 2]! - az, vx = P[d]! - ax, vy = P[d + 1]! - ay, vz = P[d + 2]! - az;
    const m = Math.min(60, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / (c * 0.8))); for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const u = i / m, v = j / m; put(ax + ux * u + vx * v, ay + uy * u + vy * v, az + uz * u + vz * v); }
  }
  if (o.ground) for (let k = 0; k < Z; k++) for (let i = 0; i < X; i++) { const h = o.ground(x0 + (i + 0.5) * c, z0 + (k + 0.5) * c), m = Math.min(Y, ((h - y0) / c) | 0); for (let j = 0; j < m; j++) vox[(k * Y + j) * X + i] = 1; }
  const hit = (x: number, y: number, z: number) => { const i = ((x - x0) / c) | 0, j = ((y - y0) / c) | 0, k = ((z - z0) / c) | 0; return x > x0 && y > y0 && z > z0 && i < X && j < Y && k < Z && vox[(k * Y + j) * X + i] === 1; };
  const dirs: V3[] = []; for (let i = 0; i < rays; i++) { const y = 1 - (i + 0.5) / rays, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  const L_ = o.lamps ?? [], lit = L_.length ? (g.lit = new Float32Array(n * 3)) : null, mn = o.min ?? 0.32;
  for (let i = 0; i < n; i++) {
    const nx = g.nor[i * 3]!, ny = g.nor[i * 3 + 1]!, nz = g.nor[i * 3 + 2]!, px = g.pos[i * 3]! + nx * c * 1.35, py = g.pos[i * 3 + 1]! + ny * c * 1.35, pz = g.pos[i * 3 + 2]! + nz * c * 1.35;
    const sg = nz >= 0 ? 1 : -1, a = -1 / (sg + nz), b = nx * ny * a, tx = 1 + sg * nx * nx * a, ty = sg * b, tz = -sg * nx, bx = b, by = sg + ny * ny * a, bz = -ny; let open = 0;
    for (const d of dirs) { const dx = tx * d[0] + bx * d[2] + nx * d[1], dy = ty * d[0] + by * d[2] + ny * d[1], dz = tz * d[0] + bz * d[2] + nz * d[1]; let s = 1; for (let k = 1; k <= D; k++) if (hit(px + dx * c * k, py + dy * c * k, pz + dz * c * k)) { s = (k - 1) / D; break; } open += s; }
    g.mm[i * 4 + 3]! *= mn + (1 - mn) * Math.min(1, (open / rays) * 1.12);
    if (lit) for (const l of L_) {
      const dx = l.p[0] - g.pos[i * 3]!, dy = l.p[1] - g.pos[i * 3 + 1]!, dz = l.p[2] - g.pos[i * 3 + 2]!, d = Math.hypot(dx, dy, dz); if (d > l.r) continue;
      const m = Math.max(0.12, (dx * nx + dy * ny + dz * nz) / (d || 1)); let vis = 1; const st = Math.floor(d / c) - 2; for (let k = 1; k < st; k++) { const f = (k * c) / d; if (hit(px + (l.p[0] - px) * f, py + (l.p[1] - py) * f, pz + (l.p[2] - pz) * f)) { vis = 0.12; break; } }
      const e = (l.i * m * vis * (1 - (d / l.r) ** 2) ** 2) / (0.35 + d * d * 0.22); lit[i * 3]! += l.c[0] * e; lit[i * 3 + 1]! += l.c[1] * e; lit[i * 3 + 2]! += l.c[2] * e;
    }
  }
}
