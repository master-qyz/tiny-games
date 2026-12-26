// 鱼的网格搭建器：一条鱼所有部件（皮、鳍、眼、口腔、附件）合成一份几何，一次绘制。
// 每个部件占图集里一块矩形「岛」；bake.ts 在贴图空间里光栅化同一份几何，把颜色与法线烘进图集。
import * as THREE from 'three';
export type V3 = [number, number, number];
/** 烘焙材质编号，与 bake.ts 的 GLSL 对应 */
export const MAT = { skin: 0, fin: 1, eye: 2, mouth: 3, horn: 4, shell: 5, coral: 6, moss: 7, crystal: 8, wood: 9, bulb: 10, arm: 11, hair: 12, gold: 13, cloth: 14, bell: 15 } as const;
/** 顶点动画类型，与 skin.ts 的 GLSL 对应 */
export const TY = { body: 0, fin: 1, pec: 2, tent: 3, line: 4, leg: 5, bell: 6 } as const;
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const mad = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** 绕单位轴旋转 */
export const rotA = (v: V3, k: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a), x = cross(k, v), d = dot(k, v) * (1 - c); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };

export class Geo {
  p: number[] = []; n: number[] = []; l: number[] = []; a: number[] = []; b: number[] = []; d: number[] = []; k: number[] = []; m: number[] = []; ix: number[] = [];
  private vi: number[] = []; private grp: number[] = []; private isl: { w: number; h: number }[] = []; private keys = new Map<string, number>(); private g = 0; private eg: boolean[] = []; private onEdge = true;
  // 当前顶点状态：调用 vert 前按需改
  s = 0; type = 0; flex = 0; ph = 0; bx = 0; by = 0; bz = 0; bw = 0; du = 0; dv = 0; dk = 0; de = 0; kx = 0; ky = 0; mat = 0; m1 = 0; m2 = 0; m3 = 0;
  private cur = 0;
  /** 开一块岛，w h 为期望像素（只看相对大小）；同 key 复用同一块（牙、刺等重复件） */
  part(mat: number, w: number, h: number, key?: string): this {
    this.g++; this.mat = mat; this.type = 0; this.flex = this.ph = this.bx = this.by = this.bz = this.bw = this.du = this.dv = this.dk = this.de = this.kx = this.ky = this.m1 = this.m2 = this.m3 = 0;
    const old = key !== undefined ? this.keys.get(key) : undefined;
    if (old !== undefined) { this.cur = old; return this; }
    this.cur = this.isl.length; this.isl.push({ w, h }); if (key !== undefined) this.keys.set(key, this.cur);
    return this;
  }
  /** 新平滑组：同一块岛里不想被抹平的棱 */
  crease(): this { this.g++; return this; }
  get tris() { return this.ix.length / 3; }
  get count() { return this.p.length / 3; }
  vert(x: number, y: number, z: number, u: number, v: number, nx = 0, ny = 0, nz = 0): number {
    const i = this.p.length / 3;
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.l.push(u, v); this.a.push(this.s, this.type, this.flex, this.ph); this.b.push(this.bx, this.by, this.bz, this.bw);
    this.d.push(this.du, this.dv, this.dk, this.de); this.k.push(this.kx, this.ky); this.m.push(this.mat, this.m1, this.m2, this.m3); this.vi.push(this.cur);
    this.grp.push(nx || ny || nz ? -1 : this.g); this.eg.push(this.onEdge); return i;
  }
  tri(a: number, b: number, c: number) { this.ix.push(a, b, c); }
  /** (nu+1)×(nv+1) 网格；f 里恰好调用一次 vert。外法线 = ∂u × ∂v */
  grid(nu: number, nv: number, f: (u: number, v: number, i: number, j: number) => void, flip = false): number {
    const o = this.count, w = nv + 1;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { this.onEdge = i === 0 || i === nu || j === 0 || j === nv; f(i / nu, j / nv, i, j); }
    this.onEdge = true;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * w + j, b = a + w; if (flip) this.ix.push(a, b + 1, b, a, a + 1, b + 1); else this.ix.push(a, b, b + 1, a, b + 1, a + 1); }
    return o;
  }
  /** 沿路径的锥管。r 随 t；f 可逐环改状态（flex、s 等） */
  tube(path: V3[], r: (t: number) => number, sides: number, f?: (t: number, i: number) => void, o: { flat?: number; up?: V3; cap?: boolean; star?: number } = {}): void {
    const n = path.length - 1; let up: V3 = o.up ?? [0, 1, 0];
    const fr = path.map((_, i) => { const t = norm(sub(path[Math.min(n, i + 1)], path[Math.max(0, i - 1)])); let x = cross(up, t); if (Math.hypot(...x) < 1e-3) x = cross([0.3, 0.9, 0.31], t); x = norm(x); up = norm(cross(t, x)); return { t, x, y: up }; });
    this.grid(n, sides, (u, v, i) => {
      f?.(u, i); const a = v * Math.PI * 2, F = fr[i], R = r(u) * (o.star ? 1 + o.star * Math.cos(a * 5) : 1), c = -Math.cos(a) * R * (o.flat ?? 1), s = Math.sin(a) * R, q = path[i]; this.kx = u; this.ky = v;
      this.vert(q[0] + F.y[0] * -c + F.x[0] * s, q[1] + F.y[1] * -c + F.x[1] * s, q[2] + F.y[2] * -c + F.x[2] * s, u, v);
    });
    if (o.cap) { // 末端封口
      const F = fr[n], q = path[n], e = r(1); f?.(1, n); this.kx = 1; this.ky = 0.5;
      const c = this.vert(q[0] + F.t[0] * e * 0.6, q[1] + F.t[1] * e * 0.6, q[2] + F.t[2] * e * 0.6, 1, 0.5), base = c - (sides + 1);
      for (let j = 0; j < sides; j++) this.tri(base + j, c, base + j + 1);
    }
  }
  /** 朝相机的细带：法线槽存切线，bw 存带符号半宽，bx..bz 存摆动向量 */
  line(path: V3[], r: (t: number) => number, f?: (t: number, i: number) => void): void {
    this.type = TY.line; const n = path.length - 1;
    this.grid(n, 1, (u, v, i) => { f?.(u, i); this.type = TY.line; const t = norm(sub(path[Math.min(n, i + 1)], path[Math.max(0, i - 1)])), q = path[i]; this.bw = (v * 2 - 1) * r(u); this.kx = u; this.ky = v; this.vert(q[0], q[1], q[2], u, v, ...t); });
  }
  /** 椭球（或其一部分），轴 = 本地 y */
  blob(c: V3, r: V3, nu: number, nv: number, o: { ax?: V3; from?: number; to?: number; warp?: (d: V3) => number; f?: (u: number, v: number) => void } = {}): void {
    const y = norm(o.ax ?? [0, 1, 0]), x = norm(cross(Math.abs(y[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], y)), z = cross(x, y), a0 = o.from ?? 0, a1 = o.to ?? 1;
    this.grid(nu, nv, (u, v) => { const th = (a0 + (a1 - a0) * u) * Math.PI, ph = -v * Math.PI * 2, st = Math.sin(th), d: V3 = [st * Math.cos(ph), Math.cos(th), st * Math.sin(ph)], k = o.warp ? o.warp(d) : 1; this.kx = u; this.ky = v; o.f?.(u, v); const X = d[0] * r[0] * k, Y = d[1] * r[1] * k, Z = d[2] * r[2] * k; this.vert(c[0] + x[0] * X + y[0] * Y + z[0] * Z, c[1] + x[1] * X + y[1] * Y + z[1] * Z, c[2] + x[2] * X + y[2] * Y + z[2] * Z, u, v); });
  }
  build(size: [number, number]): THREE.BufferGeometry {
    const N = this.count, P = this.p, ac = new Float32Array(N * 3);
    for (let t = 0; t < this.ix.length; t += 3) {
      const a = this.ix[t] * 3, b = this.ix[t + 1] * 3, c = this.ix[t + 2] * 3, x1 = P[b] - P[a], y1 = P[b + 1] - P[a + 1], z1 = P[b + 2] - P[a + 2], x2 = P[c] - P[a], y2 = P[c + 1] - P[a + 1], z2 = P[c + 2] - P[a + 2];
      const nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; for (const i of [a, b, c]) { ac[i] += nx; ac[i + 1] += ny; ac[i + 2] += nz; }
    }
    const seam = new Map<string, number[]>(); // 岛边缘上位置重合、同一平滑组的顶点合并法线
    for (let i = 0; i < N; i++) { if (this.grp[i] < 0 || !this.eg[i]) continue; const k = this.grp[i] + '|' + Math.round(P[i * 3] * 2e5) + '|' + Math.round(P[i * 3 + 1] * 2e5) + '|' + Math.round(P[i * 3 + 2] * 2e5), e = seam.get(k); if (e) e.push(i); else seam.set(k, [i]); }
    for (const e of seam.values()) if (e.length > 1) { let x = 0, y = 0, z = 0; for (const i of e) { x += ac[i * 3]; y += ac[i * 3 + 1]; z += ac[i * 3 + 2]; } for (const i of e) { ac[i * 3] = x; ac[i * 3 + 1] = y; ac[i * 3 + 2] = z; } }
    for (let i = 0; i < N; i++) { if (this.grp[i] < 0) { ac[i * 3] = this.n[i * 3]; ac[i * 3 + 1] = this.n[i * 3 + 1]; ac[i * 3 + 2] = this.n[i * 3 + 2]; continue; } const l = Math.hypot(ac[i * 3], ac[i * 3 + 1], ac[i * 3 + 2]); if (l < 1e-14) ac[i * 3 + 1] = 1; else { ac[i * 3] /= l; ac[i * 3 + 1] /= l; ac[i * 3 + 2] /= l; } }
    const rect = pack(this.isl, size), uv = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const r = rect[this.vi[i]]; uv[i * 2] = (r.x + PAD + this.l[i * 2] * (r.w - 2 * PAD)) / size[0]; uv[i * 2 + 1] = (r.y + PAD + this.l[i * 2 + 1] * (r.h - 2 * PAD)) / size[1]; }
    const g = new THREE.BufferGeometry(), at = (n: string, v: Float32Array, s: number) => g.setAttribute(n, new THREE.BufferAttribute(v, s));
    at('position', new Float32Array(P), 3); at('normal', ac, 3); at('uv', uv, 2); at('aA', new Float32Array(this.a), 4); at('aB', new Float32Array(this.b), 4); at('aD', new Float32Array(this.d), 4); at('aK', new Float32Array(this.k), 2); at('aM', new Float32Array(this.m), 4);
    g.setIndex(N > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.ix), 1) : new THREE.BufferAttribute(new Uint16Array(this.ix), 1));
    g.computeBoundingSphere(); g.boundingSphere!.center.set(0, 0, 0); let R = 0; for (let i = 0; i < N * 3; i += 3) R = Math.max(R, Math.hypot(P[i], P[i + 1], P[i + 2])); g.boundingSphere!.radius = R * 1.25; // 留出动画余量
    return g;
  }
}
const PAD = 1.5;
/** 货架装箱：整体缩放到恰好放得下 */
function pack(isl: { w: number; h: number }[], [W, H]: [number, number]) {
  const order = isl.map((_, i) => i).sort((a, b) => isl[b].h - isl[a].h), area = isl.reduce((s, r) => s + r.w * r.h, 0), out = isl.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
  for (let k = Math.sqrt((W * H) / Math.max(1, area)) * 1.02; k > 0.001; k *= 0.965) {
    let x = 0, y = 0, sh = 0, ok = true;
    for (const i of order) { const w = Math.min(W, Math.max(6, isl[i].w * k)), h = Math.max(6, isl[i].h * k); if (x + w > W + 0.01) { x = 0; y += sh; sh = 0; } if (y + h > H + 0.01) { ok = false; break; } Object.assign(out[i], { x, y, w, h }); x += w; sh = Math.max(sh, h); }
    if (ok) return out;
  }
  return out;
}
