// 船壳：带硬折角的现代滑行艇 / 拖船 / 双体浮筒。横剖面 = 龙骨 → 折角 → 舷缘，底与舷各成一片，折角处法线断开，吃得到一条利落的高光。
import * as THREE from 'three';
import { K, type Mesher, type Paint, type V3, paint, rect } from './geo';
import type { LiveryBox } from './art';

/** 过控制点的光滑曲线（非均匀 Hermite） */
export const prof = (k: [number, number][]) => (t: number) => {
  const n = k.length - 1; if (t <= k[0][0]) return k[0][1]; if (t >= k[n][0]) return k[n][1];
  let i = 0; while (i < n - 1 && t > k[i + 1][0]) i++;
  const s = (a: number) => { const l = Math.max(0, a - 1), r = Math.min(n, a + 1); return (k[r][1] - k[l][1]) / (k[r][0] - k[l][0]); };
  const [x0, y0] = k[i], [x1, y1] = k[i + 1], h = x1 - x0, u = (t - x0) / h, u2 = u * u, u3 = u2 * u; return y0 * (2 * u3 - 3 * u2 + 1) + s(i) * h * (u3 - 2 * u2 + u) + y1 * (3 * u2 - 2 * u3) + s(i + 1) * h * (u3 - u2);
};
export interface ShellSpec {
  len: number; /** 半宽、折角半宽、折角高、舷缘高、龙骨高，全是 t（0 船头 1 船尾）的函数 */
  beam: (t: number) => number; chine: (t: number) => number; cy: (t: number) => number; sheer: (t: number) => number; keel: (t: number) => number;
  /** 舷侧外飘：>0 上部外张（船头），<0 内倾 */ flare?: (t: number) => number; /** 艏柱前倾：上部比水线多伸出的米数 */ rake: number; /** 尾板内收 */ stern?: number;
  th: number; nt?: number; /** 船体中线偏移（双体） */ cx?: number;
}
const cl = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export class Shell {
  nt: number;
  constructor(public s: ShellSpec) { this.nt = s.nt ?? 26; }
  /** 双体：左右两条各做一遍 */
  private each(m: Mesher, f: () => void) { const c = this.s.cx ?? 0; for (const x of c ? [c, -c] : [0]) m.with(new THREE.Matrix4().makeTranslation(x, 0, 0), f); }
  z = (t: number) => (t - 0.5) * this.s.len; tz = (z: number) => z / this.s.len + 0.5;
  /** 船头密、船尾疏的采样 */
  tu = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : 0.55 * u + 0.45 * u * u);
  private zz(t: number, y: number) { const { s } = this, k = s.keel(t), h = Math.max(1e-3, s.sheer(t) - k), q = cl((y - k) / h), f = Math.pow(1 - t, 5); return this.z(t) + f * s.rake * (1 - q) - Math.pow(t, 14) * (s.stern ?? 0) * (1 - q) * 0 + Math.pow(t, 14) * (s.stern ?? 0) * q; }
  /** 舷侧：v 0 折角 1 舷缘 */
  side(t: number, v: number, inset = 0): V3 { const { s } = this, fl = s.flare?.(t) ?? 0, a = s.chine(t), b = s.beam(t), y0 = s.cy(t), y1 = s.sheer(t), y = y0 + (y1 - y0) * v; return [Math.max(0, a + (b - a) * v - fl * Math.sin(v * Math.PI) - inset), y + (inset ? Math.min(inset, inset * (1 - v) * 1.2) : 0), this.zz(t, y)]; }
  bottom(t: number, v: number): V3 { const { s } = this, a = s.chine(t), k = s.keel(t), y = k + (s.cy(t) - k) * Math.pow(v, 1.15); return [a * v, y, this.zz(t, y)]; }
  /** 高度 y 处的外壳半宽 */
  xAt(t: number, y: number, inset = 0) { const { s } = this, y0 = s.cy(t), y1 = s.sheer(t); if (y >= y1) return Math.max(0, s.beam(t) - inset); if (y >= y0) return this.side(t, (y - y0) / Math.max(1e-3, y1 - y0), inset)[0]; const k = s.keel(t); return y <= k ? 0 : Math.max(0, s.chine(t) * Math.pow((y - k) / Math.max(1e-3, y0 - k), 0.87) - inset); }
  /** 全程沿舷 v 处走的线 */
  /** 舷缘顶上一点（装羊角、旗杆用）：k 为左右 */
  rim(t: number, k: number, inn = 0.05): V3 { const p = this.side(t, 1); return [k * (p[0] - inn), p[1] + 0.03, p[2]]; }
  line(v: number, out = 0, dy = 0, t0 = 0, t1 = 1, n = this.nt): V3[] { return Array.from({ length: n + 1 }, (_, i) => { const t = t0 + (t1 - t0) * this.tu(i / n), p = this.side(t, v); return [p[0] + out, p[1] + dy, p[2]]; }); }
  /** 涂装画布的范围；各船按自己尺寸来 */
  box(y0 = -0.35, y1?: number): LiveryBox { let m = -9; for (let i = 0; i <= 20; i++) m = Math.max(m, this.s.sheer(i / 20)); return { z0: this.z(0) - 0.02, z1: this.z(1) + (this.s.stern ?? 0) + 0.02, y0, y1: y1 ?? m + 0.04, bw: Math.max(0.3, this.s.beam(1) * 2.06) }; }
  /** 外壳 + 内壁 + 尾板。inn 为空则不做内壁（封了甲板的船） */
  build(m: Mesher, B: LiveryBox, inn: Paint | null, o: { rough?: number; floor?: number; nv?: number; one?: boolean } = {}) {
    const { s, nt } = this, uv = (p: V3, port: boolean): [number, number] => [(p[2] - B.z0) / (B.z1 - B.z0), cl((p[1] - B.y0) / (B.y1 - B.y0), 0.004, 0.996) / 3 + (port ? 1 / 3 : 2 / 3)], H = paint(K.HULL, [1, 1, 1], o.rough ?? 0.2);
    const T = this.tu, nv = o.nv ?? 7;
    const put = (port: boolean) => {
      m.use(H); m.grid(nt, nv, (u, v) => this.side(T(u), v), { flip: true, uv: (u, v) => uv(this.side(T(u), v), port) });
      m.grid(nt, 4, (u, v) => this.bottom(T(u), v), { flip: true, uv: (u, v) => uv(this.bottom(T(u), v), port) });
      if (inn) { const f0 = o.floor ?? -9; m.use(inn); m.grid(nt, 3, (u, v) => { const t = T(u), y0 = s.cy(t), y1 = s.sheer(t), v0 = cl((f0 - y0) / Math.max(1e-3, y1 - y0), 0, 0.92), q = this.side(t, v0 + (1 - v0) * v, s.th); return [q[0], q[1], q[2] + (t < 0.03 ? s.th * 1.6 : t > 0.99 ? -s.th : 0)]; }, { uv: (u, v) => [this.z(T(u)), v * 0.5] }); }
    };
    this.each(m, () => m.both((sd) => put(sd < 0)));
    if (s.beam(1) > 0.05) this.each(m, () => { // 尾板：一块平板，两侧跟着船壳收
      const e = (v: number): V3 => (v < 0.4 ? this.bottom(1, v / 0.4) : this.side(1, (v - 0.4) / 0.6)), vs = [0, 0.2, 0.4, 0.4, 0.7, 1]; m.use(H); m.grid(4, 5, (u, v) => { const p = e(v); return [p[0] * (u * 2 - 1), p[1], p[2]]; }, { vs, uv: (u, v) => { const p = e(v); return [0.5 + (p[0] * (u * 2 - 1)) / B.bw, uv(p, true)[1] - 1 / 3]; } });
      if (inn) { m.use(inn); m.grid(3, 2, (u, v) => { const p = this.side(1, 0.15 + 0.85 * v, s.th); return [p[0] * (u * 2 - 1), p[1], p[2] - s.th]; }, { flip: true }); } });
    if (s.beam(0) > 0.05) this.each(m, () => { const e = (v: number): V3 => (v < 0.4 ? this.bottom(0, v / 0.4) : this.side(0, (v - 0.4) / 0.6)); m.use(H); m.grid(6, 5, (u, v) => { const p = e(v), q = u * 2 - 1; return [p[0] * q, p[1], p[2] - 0.35 * s.beam(0) * (1 - q * q)]; }, { flip: true, vs: [0, 0.2, 0.4, 0.4, 0.7, 1], uv: (u, v) => { const p = e(v); return [0.012, uv(p, u < 0.5)[1]]; } }); });
  }
  /** 甲板或舱底：跟着船壳的平面形状，y 随 t */
  deck(m: Mesher, y: (t: number) => number, t0: number, t1: number, p: Paint, o: { inset?: number; camber?: number; nt?: number; nx?: number; hole?: (t: number) => number } = {}) {
    const W = p.x || 0.1, nt = o.nt ?? 14, nx = o.nx ?? 4, ins = o.inset ?? this.s.th * 0.6, cam = o.camber ?? 0; m.use({ ...p, x: W });
    const X = (t: number, Y: number) => Math.max(0.004, this.xAt(t, Y, ins)), zz = (t: number, Y: number) => this.zz(t, Y);
    if (o.hole) this.each(m, () => m.both(() => m.grid(nt, 1, (u, v) => { const t = t0 + (t1 - t0) * u, Y = y(t), a = Math.min(o.hole!(t), X(t, Y)), b = X(t, Y); return [a + (b - a) * v, Y, zz(t, Y)]; }, { uv: (u, v) => { const t = t0 + (t1 - t0) * u, Y = y(t), a = o.hole!(t), b = X(t, Y); return [this.z(t), (a + (b - a) * v) / W + 0.5]; } })));
    else this.each(m, () => m.grid(nt, nx, (u, v) => { const t = t0 + (t1 - t0) * u, Y = y(t), q = v * 2 - 1; return [X(t, Y) * q, Y + cam * (1 - q * q), zz(t, Y)]; }, { uv: (u, v) => { const t = t0 + (t1 - t0) * u; return [this.z(t), (X(t, y(t)) * (v * 2 - 1)) / W + 50.5]; } }));
  }
  /** 沿舷的条：护舷胶条、舷缘压条 */
  rail(m: Mesher, w: number, h: number, p: Paint, o: { v?: number; out?: number; dy?: number; t0?: number; t1?: number; bevel?: number; stern?: boolean } = {}) {
    m.use(p); const pr = rect(w, h, o.bevel ?? Math.min(w, h) * 0.3); this.each(m, () => {
      m.both(() => m.sweep(this.line(o.v ?? 1, o.out ?? 0, o.dy ?? 0, o.t0 ?? 0, o.t1 ?? 1), pr, { up: [0, 1, 0] }));
      if (o.stern !== false && (o.t1 ?? 1) === 1) { const q = this.side(1, o.v ?? 1); m.sweep([[q[0] + (o.out ?? 0) + w / 2, q[1] + (o.dy ?? 0), q[2]], [-(q[0] + (o.out ?? 0) + w / 2), q[1] + (o.dy ?? 0), q[2]]], pr, { up: [0, 1, 0] }); } });
  }
  /** 舱口封盖：只写深度，画在水面之前，海水就不会出现在船舱里 */
  lid(dy = -0.012): THREE.BufferGeometry {
    const n = 32, p: number[] = [], ix: number[] = [], cx = this.s.cx ?? 0, sides = cx ? [cx, -cx] : [0];
    for (const c of sides) { const b0 = p.length / 3; for (let i = 0; i <= n; i++) { const e = this.side(this.tu(i / n), 1); for (const q of [-1, 1]) p.push(c + e[0] * q * 0.995, e[1] + dy, e[2]); if (i < n) { const a = b0 + i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); g.computeBoundingSphere(); return g;
  }
}
