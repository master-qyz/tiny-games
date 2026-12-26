// 船壳放样：肋位曲线（半宽、舷弧、龙骨）× 横剖面。外板按列板逐条生成，板与板之间留棱，像真的拼板船。
import * as THREE from 'three';
import { K, type Mesher, type Paint, type V3, rect } from './mesh';

/** 过控制点的光滑曲线（非均匀 Hermite） */
export const prof = (k: [number, number][]) => (t: number) => {
  const n = k.length - 1; if (t <= k[0]![0]) return k[0]![1]; if (t >= k[n]![0]) return k[n]![1];
  let i = 0; while (i < n - 1 && t > k[i + 1]![0]) i++;
  const s = (a: number) => { const l = Math.max(0, a - 1), r = Math.min(n, a + 1); return (k[r]![1] - k[l]![1]) / (k[r]![0] - k[l]![0]); };
  const [x0, y0] = k[i]!, [x1, y1] = k[i + 1]!, h = x1 - x0, u = (t - x0) / h, u2 = u * u, u3 = u2 * u; return y0 * (2 * u3 - 3 * u2 + 1) + s(i) * h * (u3 - 2 * u2 + u) + y1 * (3 * u2 - 2 * u3) + s(i + 1) * h * (u3 - u2);
};
/** 圆舭剖面：p 越小底越平，q 越大舷越直 */
export const round = (p: (t: number) => number, q: (t: number) => number) => (s: number, t: number): [number, number] => { const a = s * Math.PI / 2; return [Math.pow(Math.sin(a), p(t)), 1 - Math.pow(Math.cos(a), q(t))]; };
export interface HullSpec { len: number; beam: (t: number) => number; sheer: (t: number) => number; keel: (t: number) => number; sec: (s: number, t: number) => [number, number]; /** 首尾的倾斜：下部往里收 */ rake?: (t: number, yy: number) => number; th: number; planks: number; nt: number; ends?: [boolean, boolean] }

export class Hull {
  constructor(public h: HullSpec) {}
  z = (t: number) => (t - 0.5) * this.h.len; tz = (z: number) => z / this.h.len + 0.5;
  private tu = (u: number) => u - 0.075 * Math.sin(u * Math.PI * 2);
  P(t: number, s: number, inset = 0): V3 {
    const { h } = this, k = h.keel(t), y1 = h.sheer(t), [x, y] = h.sec(s, t);
    return [Math.max(0, h.beam(t) * x - inset), k + (y1 - k) * y + inset * (1 - y) * 0.9, this.z(t) + (h.rake?.(t, y) ?? 0)];
  }
  /** 高度 y 处的外壳半宽 */
  xAt(t: number, y: number) { const { h } = this, k = h.keel(t), yy = (y - k) / Math.max(1e-3, h.sheer(t) - k); if (yy <= 0) return 0; if (yy >= 1) return h.beam(t); let a = 0, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (h.sec(m, t)[1] < yy) a = m; else b = m; } return h.beam(t) * h.sec(a, t)[0]; }
  sAt(t: number, y: number) { const { h } = this, k = h.keel(t), yy = (y - k) / Math.max(1e-3, h.sheer(t) - k); let a = 0, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (h.sec(m, t)[1] < yy) a = m; else b = m; } return a; }
  shell(m: Mesher, out: (j: number, n: number) => Paint, inn: Paint) {
    const { h } = this, n = h.planks, g = (() => { let s = 0, p = this.P(0.5, 0); for (let i = 1; i <= 20; i++) { const q = this.P(0.5, i / 20); s += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } return s; })(), W = Math.min(0.9, g / n);
    m.both(() => {
      for (let j = 0; j < n; j++) { m.use({ ...out(j, n), k: K.HULL, x: W }); m.grid(h.nt, 1, (u, v) => this.P(this.tu(u), (j + v) / n), { flip: true, uv: (u, v) => [this.z(this.tu(u)), j + v] }); }
      m.use({ ...inn, k: K.PLANK, x: W }); m.grid(h.nt, Math.max(5, n >> 1), (u, v) => this.P(this.tu(u), v, h.th), { uv: (u, v) => [this.z(this.tu(u)) + 1.3, v * n] });
    });
    for (const e of [0, 1]) { if (h.ends && !h.ends[e]) continue; if (h.beam(e) < 0.12) continue;
      for (let j = 0; j < n; j++) { m.use({ ...out(j, n), k: K.HULL, x: W }); m.grid(6, 1, (u, v) => { const p = this.P(e, (j + v) / n); return [p[0] * (u * 2 - 1), p[1], p[2]]; }, { flip: !e, uv: (u, v) => [u * h.beam(e) * 2, (j + v)] }); }
      m.use({ ...inn, k: K.PLANK, x: W }); m.grid(4, 4, (u, v) => { const p = this.P(e, v, h.th); return [p[0] * (u * 2 - 1), p[1], p[2] + (e ? -h.th : h.th)]; }, { flip: !!e, uv: (u, v) => [u * h.beam(e) * 2, v * n] }); }
  }
  /** 甲板，t0..t1，略拱 */
  deck(m: Mesher, y: (t: number) => number, t0: number, t1: number, p: Paint, camber = 0.03, nt = 16, nx = 6, inset = this.h.th * 0.5) {
    const W = p.x || 0.16; m.use({ ...p, k: K.PLANK, x: W });
    m.grid(nt, nx, (u, v) => { const t = t0 + (t1 - t0) * u, Y = y(t), x = Math.max(0.01, this.xAt(t, Y) - inset), q = v * 2 - 1; return [x * q, Y + camber * (1 - q * q), this.z(t)]; }, { uv: (u, v) => { const t = t0 + (t1 - t0) * u; return [this.z(t), (this.xAt(t, y(t)) * (v * 2 - 1)) / W + 50]; } });
  }
  /** 沿某条列板线的护舷木；s=1 即舷缘 */
  line(s: number, o = 0, dy = 0, n = this.h.nt, t0 = 0, t1 = 1): V3[] { return Array.from({ length: n + 1 }, (_, i) => { const t = t0 + (t1 - t0) * this.tu(i / n), p = this.P(t, s); return [p[0] + o, p[1] + dy, p[2]]; }); }
  rail(m: Mesher, w: number, hh: number, p: Paint, o: { s?: number; out?: number; dy?: number; t0?: number; t1?: number; bevel?: number; n?: number } = {}) { m.use(p); m.both(() => m.sweep(this.line(o.s ?? 1, o.out ?? -this.h.th * 0.4, o.dy ?? hh * 0.3, o.n ?? this.h.nt, o.t0 ?? 0, o.t1 ?? 1), rect(w, hh, o.bevel))); }
  /** 肋骨：贴着内壁从 y0 到舷缘 */
  ribs(m: Mesher, ts: number[], w: number, d: number, p: Paint, y0?: number, top = 0.985) { m.use(p); m.both(() => { for (const t of ts) { const s0 = y0 === undefined ? 0.04 : this.sAt(t, y0); m.sweep(Array.from({ length: 7 }, (_, i) => this.P(t, s0 + (top - s0) * (i / 6), this.h.th + d * 0.4)), rect(d, w), { up: [0, 0, 1] }); } }); }
  /** 横向木板墙（舱壁） */
  wall(m: Mesher, t: number, y0: number, y1: number, p: Paint, dz = 0.04) { m.use({ ...p, k: K.PLANK, x: p.x || 0.16 }); for (const s of [1, -1]) m.grid(8, 3, (u, v) => { const y = y0 + (y1 - y0) * v; return [(this.xAt(t, y) - this.h.th * 0.7) * (u * 2 - 1), y, this.z(t) + (dz / 2) * s]; }, { flip: s < 0, uv: (u, v) => [u * 4, (v * (y1 - y0)) / (p.x || 0.16)] }); }
  /** 舱口封盖：只写深度，画在水面之前，海水就不会出现在船舱里。严格沿舷弧，不超出船壳剪影 */
  lid(dy = -0.012): THREE.BufferGeometry {
    const { h } = this, n = 40, p: number[] = [], ix: number[] = [];
    for (let i = 0; i <= n; i++) { const t = this.tu(i / n), e = this.P(t, 1); for (const s of [-1, 1]) p.push(e[0] * s * 0.995, e[1] + dy, e[2]); if (i < n) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); g.computeBoundingSphere(); return g;
  }
}
