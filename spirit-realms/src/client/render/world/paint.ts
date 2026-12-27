/** 手绘笔触贴图：地表（草笔/泥痕/卵石/落叶）与枝叶图集（草丛、叶簇、花枝…），均在启动时用解析笔画直接绘入数组，地形、植被、资源点共用 */
import * as THREE from 'three';
import { Rng, clamp } from '../../../shared/math';

type P2 = [number, number];
/** 画布：四通道浮点，坐标以像素计；wrap 时首尾相接（要求边长为 2 的幂） */
class Pad {
  d: Float32Array;
  constructor(public w: number, public h: number, private wrap: boolean) { this.d = new Float32Array(w * h * 4); }
  /** 弯曲笔锋：a→b→c 二次曲线拆成 N 段逐段落笔，半宽 r·shape(t)；set(像素, 覆盖率, t, 侧) */
  blade(a: P2, b: P2, c: P2, r: number, shape: (t: number) => number, set: (k: number, cov: number, t: number, side: number) => void, N = 5) {
    const { w, h, wrap } = this; let px = a[0], py = a[1];
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N, v = 1 - t1, qx = a[0] * v * v + 2 * b[0] * v * t1 + c[0] * t1 * t1, qy = a[1] * v * v + 2 * b[1] * v * t1 + c[1] * t1 * t1, ex = qx - px, ey = qy - py, L = Math.hypot(ex, ey) || 1e-3, ux = ex / L, uy = ey / L, w0 = r * shape(t0), w1 = r * shape(t1), R = Math.max(w0, w1) + 1;
      let x0 = Math.floor(Math.min(px, qx) - R), x1 = Math.ceil(Math.max(px, qx) + R), y0 = Math.floor(Math.min(py, qy) - R), y1 = Math.ceil(Math.max(py, qy) + R); if (!wrap) { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w - 1, x1); y1 = Math.min(h - 1, y1); }
      for (let y = y0; y <= y1; y++) { const dy = y + 0.5 - py, row = (wrap ? y & (h - 1) : y) * w; for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - px, sd = ux * dy - uy * dx; if (sd > R || sd < -R) continue; let q = (dx * ux + dy * uy) / L, cv: number; const e = q < 0 ? 0 : q > 1 ? 1 : q, W = w0 + (w1 - w0) * e; if (q === e) cv = W - Math.abs(sd) + 0.5; else { if ((q < 0 && i) || q > 1 + 0.6 / L && i < N - 1) continue; const ox = dx - ux * e * L, oy = dy - uy * e * L; cv = W - Math.sqrt(ox * ox + oy * oy) + 0.5; }
        if (cv > 0.01) set((row + (wrap ? x & (w - 1) : x)) * 4, cv > 1 ? 1 : cv, (i + e) / N, sd / (W || 1)); } }
      px = qx; py = qy;
    }
  }
  /** 旋转椭圆；set(k, 覆盖, u, v) 其中 u,v∈[-1,1] 为椭圆内坐标；wob 为轮廓起伏 */
  oval(cx: number, cy: number, rx: number, ry: number, rot: number, soft: number, set: (k: number, cov: number, u: number, v: number) => void, wob = 0, seed = 0) {
    const { w, h, wrap } = this, c = Math.cos(rot), s = Math.sin(rot), R = 1 + wob, X = Math.hypot(rx * c, ry * s) * R + 1, Y = Math.hypot(rx * s, ry * c) * R + 1, m = Math.min(rx, ry), bias = soft > 1 ? 0 : 0.5; let x0 = Math.floor(cx - X), x1 = Math.ceil(cx + X), y0 = Math.floor(cy - Y), y1 = Math.ceil(cy + Y); if (!wrap) { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w - 1, x1); y1 = Math.min(h - 1, y1); }
    for (let y = y0; y <= y1; y++) { const dy = y + 0.5 - cy, row = (wrap ? y & (h - 1) : y) * w; for (let x = x0; x <= x1; x++) { const dx = x + 0.5 - cx, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry; let l = u * u + v * v; if (l > R * R * 1.2) continue; l = Math.sqrt(l); if (wob) { const n = u / (l + 1e-6), q = v / (l + 1e-6); l /= 1 + wob * (Math.sin(n * 3.1 + seed) * 0.6 + Math.sin(q * 4.7 + seed * 2.3) * 0.4); } const cv = (1 - l) * m / soft + bias; if (cv > 0.01) set((row + (wrap ? x & (w - 1) : x)) * 4, cv > 1 ? 1 : cv, u, v); } }
  }
}
const over = (d: Float32Array, k: number, v: number, a: number) => { d[k] += (v - d[k]) * a; };

// ───── 地表：R 草笔 G 泥沙笔触 B 卵石(0 无，其余为明暗) A 落叶(0 无，其余为明暗) ─────
const GN = 512; let gt: THREE.DataTexture | null = null, at: THREE.DataTexture | null = null;
/** 两张贴图整个会话各画一次，换世界时直接复用 */
export const groundTexture = () => gt ??= paintGround();
let leaves: Generator<void, THREE.DataTexture> | null = null; const leafStep = () => { const n = (leaves ??= paintLeaves()).next(); if (n.done) at = n.value; return !!n.done; };
export const leafAtlas = (): THREE.DataTexture => { while (!at) leafStep(); return at; };
/** 趁标题页空闲一格一格画好叶片图集，进界时便不用等 */
export const warmLeaves = () => { if (!at && !leafStep()) setTimeout(warmLeaves, 40); };
function paintGround(): THREE.DataTexture {
  const p = new Pad(GN, GN, true), d = p.d, r = new Rng(4021), N = GN; for (let i = 0; i < d.length; i += 4) { d[i] = 0.34; d[i + 1] = 0.5; }
  // 草：一层压一层的短笔，朝向由低频场统领，根暗尖亮
  const flow = (x: number, y: number) => { const u = x / N * Math.PI * 2, v = y / N * Math.PI * 2; return 1.2 * Math.sin(u + Math.sin(v * 2) * 0.9) + 1.1 * Math.cos(v * 2 + Math.sin(u) * 1.3) + 0.6 * Math.sin(u * 3 - v * 2); };
  for (let i = 0; i < 1900; i++) { const x = r.next() * N, y = r.next() * N, a = flow(x, y) + r.range(-0.55, 0.55), l = r.range(20, 40), b = r.range(-7, 7), c = Math.cos(a), s = Math.sin(a), lum = r.range(-0.17, 0.17); p.blade([x, y], [x + c * l * 0.5 - s * b, y + s * l * 0.5 + c * b], [x + c * l, y + s * l], r.range(1.9, 3.3), t => 1 - t * t * 0.96, (k, cov, t, sd) => over(d, k, clamp(0.26 + t * 0.46 + lum + sd * 0.07, 0, 1), cov)); }
  // 泥：宽软的横扫笔触 + 细砂粒
  for (let i = 0; i < 190; i++) { const v = r.range(0.2, 0.82), a = r.range(-0.5, 0.5) + (r.next() < 0.2 ? 1.3 : 0), rx = r.range(16, 44); p.oval(r.next() * N, r.next() * N, rx, rx * r.range(0.22, 0.4), a, 5, (k, cov, u, w) => over(d, k + 1, v + w * 0.07, cov * 0.62), 0.12, i); }
  for (let i = 0; i < 700; i++) { const v = r.next() < 0.5 ? 0.22 : 0.86, q = r.range(0.7, 1.7); p.oval(r.next() * N, r.next() * N, q * 1.3, q, r.next() * 3, 1, (k, cov) => over(d, k + 1, v, cov * 0.55)); }
  // 卵石：上亮下暗，外圈压一道影
  for (let i = 0; i < 95; i++) { const big = i < 16, q = big ? r.range(8, 13) : r.range(2.6, 6), x = r.next() * N, y = r.next() * N, a = r.next() * 3, c = Math.cos(a), s = Math.sin(a), h = r.range(-0.1, 0.12), e = r.range(0.66, 0.92); p.oval(x + 0.8, y + 1.4, q * 1.22, q * e * 1.22, a, 2.5, (k, cov) => { over(d, k + 1, 0.12, cov * 0.75); if (d[k + 2] < 0.2) d[k + 2] = 0; }, 0.1, i); p.oval(x, y, q, q * e, a, 1, (k, cov, u, v) => { const ny = u * s + v * e * c; over(d, k + 2, clamp(0.66 - ny * 0.24 + h - (u * u + v * v) * 0.1, 0.32, 1), cov); }, 0.1, i); }
  // 落叶：一头尖的小叶片，带中脉
  for (let i = 0; i < 130; i++) { const x = r.next() * N, y = r.next() * N, a = r.next() * 6.283, l = r.range(9, 16), c = Math.cos(a), s = Math.sin(a), v = r.range(0.4, 0.95), b = r.range(-3, 3); p.blade([x, y], [x + c * l * 0.5 - s * b, y + s * l * 0.5 + c * b], [x + c * l, y + s * l], l * r.range(0.2, 0.3), t => Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) ** 0.8, (k, cov, t, sd) => over(d, k + 3, v * (Math.abs(sd) < 0.16 ? 0.76 : sd > 0 ? 1 : 0.86), cov)); }
  return tex(p, false);
}

// ───── 枝叶图集：4×4 格，每格 128。R 明暗(0.5 居中) G 花穗/花瓣遮罩 B 尖梢(随风提亮) A 轮廓 ─────
const AN = 512, CN = 128;
export const CELL = { turf: 0, turf2: 1, tall: 2, dry: 3, leaf: 4, round: 5, pine: 6, fluff: 7, fern: 8, daisy: 9, bell: 10, ear: 11, clover: 12, litter: 13, wide: 14, solid: 15 } as const;
export type Cell = keyof typeof CELL;
/** 格内坐标 u,v∈0..1（v 向上）→ 图集坐标；四边各让出 1 像素防串格 */
export const cellUV = (c: Cell, u: number, v: number): P2 => { const i = CELL[c]; if (i === 15) return [(3.5 * CN) / AN, (3.5 * CN) / AN]; const e = 1.5, f = (q: number) => e + q * (CN - 2 * e); return [((i & 3) * CN + f(u)) / AN, ((i >> 2) * CN + f(v)) / AN]; };
function* paintLeaves(): Generator<void, THREE.DataTexture> {
  const out = new Pad(AN, AN, false), C = CN;
  /** 画一格：y 轴向上为正 */
  const cell = (name: Cell, seed: number, f: (p: Pad, r: Rng, ink: (k: number, cov: number, lum: number, flower?: number, tip?: number) => void) => void, bg = (y: number) => 0.3 + y * 0.4) => {
    const p = new Pad(C, C, false), d = p.d; for (let y = 0, k = 0; y < C; y++) for (let x = 0; x < C; x++, k += 4) { d[k] = bg(y / C); d[k + 2] = y / C; }
    f(p, new Rng(seed), (k, cov, lum, fl = 0, tip = 0) => { over(d, k, clamp(lum, 0, 1), cov); over(d, k + 1, fl, cov); over(d, k + 2, tip, cov); d[k + 3] = Math.max(d[k + 3], cov); });
    const i = CELL[name], ox = (i & 3) * C, oy = (i >> 2) * C; for (let y = 0; y < C; y++) out.d.set(d.subarray(y * C * 4, (y + 1) * C * 4), ((oy + y) * AN + ox) * 4);
  };
  /** 一丛草：由后往前叠，后排偏暗；w 叶宽 lean 外撇 */
  const tuft = (n: number, h: [number, number], w: [number, number], lean: number, spread = 0.36, k0 = 0.3) => (p: Pad, r: Rng, ink: (k: number, cov: number, lum: number, fl?: number, tip?: number) => void) => {
    for (let i = 0; i < n; i++) { const q = i / (n - 1), u = r.range(-1, 1), x = C * (0.5 + u * spread), H = C * r.range(h[0], h[1]) * (1 - u * u * 0.3) * (1.04 - q * 0.3), dx = clamp(u * lean + r.range(-0.16, 0.16), -0.46, 0.46) * C, tx = clamp(x + dx, 3, C - 3), lum = r.range(-0.08, 0.08) + q * 0.1, rw = r.range(w[0], w[1]); p.blade([x, -2], [x + dx * 0.18, H * 0.62], [tx, H], rw, t => (1 - t ** 2.2) * 0.97 + 0.03, (k, cov, t, s) => ink(k, cov, k0 + t * 0.42 + lum + (s > 0 ? 0.07 : -0.05), 0, t * t)); }
  };
  cell('turf', 11, tuft(34, [0.5, 0.97], [4.2, 6.4], 0.26)); yield; cell('turf2', 23, tuft(26, [0.4, 0.94], [5, 8], 0.34)); yield; cell('tall', 37, tuft(20, [0.6, 0.98], [2.8, 4.2], 0.42, 0.24)); yield; cell('dry', 41, tuft(17, [0.45, 0.97], [1.9, 3], 0.62, 0.16)); yield;
  /** 一片叶：a→c，半宽 w，尖叶；中脉与一侧受光 */
  const leaf = (p: Pad, ink: (k: number, cov: number, lum: number, fl?: number, tip?: number) => void, x: number, y: number, a: number, l: number, w: number, lum: number, bend = 0, fl = 0, blunt = 0.86) => { const c = Math.cos(a), s = Math.sin(a); p.blade([x, y], [x + c * l * 0.5 - s * bend, y + s * l * 0.5 + c * bend], [x + c * l, y + s * l], w, t => Math.sin(Math.PI * Math.min(1, t * blunt + 0.1)) ** 0.75, (k, cov, t, sd) => ink(k, cov, lum + (t - 0.5) * 0.12 + (Math.abs(sd) < 0.13 ? 0.09 : sd * s > 0 || (Math.abs(s) < 0.2 && sd > 0) ? 0.06 : -0.05), fl, t)); };
  /** 叶簇：外圈先画，朝外散开，中间压暗托出层次 */
  const clump = (n: number, l: [number, number], w: number, blunt: number, sz = 0.36) => (p: Pad, r: Rng, ink: (k: number, cov: number, lum: number, fl?: number, tip?: number) => void) => { for (let i = 0; i < n; i++) { const q = i / (n - 1), a = i * 2.4 + r.range(-0.4, 0.4), R = sz * Math.sqrt(1 - q * 0.92), len = C * r.range(l[0], l[1]), x = C * (0.5 + Math.cos(a) * R * 0.72), y = C * (0.5 + Math.sin(a) * R * 0.72), dir = a + r.range(-0.7, 0.7); leaf(p, ink, x - Math.cos(dir) * len * 0.35, y - Math.sin(dir) * len * 0.35, dir, len, len * w, 0.34 + q * 0.26 + Math.sin(a) * 0.1 + r.range(-0.07, 0.07), r.range(-3, 3), 0, blunt); } };
  cell('leaf', 51, clump(26, [0.24, 0.34], 0.24, 0.9), () => 0.45); yield; cell('round', 63, clump(34, [0.17, 0.23], 0.4, 0.98, 0.39), () => 0.45); yield; cell('wide', 71, clump(15, [0.34, 0.44], 0.3, 0.92, 0.33), () => 0.45); yield;
  cell('pine', 83, (p, r, ink) => { // 松枝：中轴朝上，两侧下垂的针叶
    for (let i = 0; i < 46; i++) { const t = 1 - i / 46, sd = i & 1 ? 1 : -1, y = C * (0.04 + t * 0.8), x = C * 0.5 + Math.sin(t * 2.4) * 4, l = C * (0.45 - t * 0.31) * r.range(0.86, 1.1), a = Math.PI / 2 - sd * (1.02 - t * 0.35) + r.range(-0.12, 0.12); leaf(p, ink, x, y, a, l, 2.9, 0.4 + (sd > 0 ? 0.13 : -0.03) + t * 0.08 + r.range(-0.06, 0.08), sd * 6, 0, 0.9); } leaf(p, ink, C * 0.52, C * 0.83, 1.52, C * 0.14, 3, 0.62); p.blade([C * 0.5, 0], [C * 0.53, C * 0.4], [C * 0.53, C * 0.9], 2.6, t => 1 - t * 0.7, (k, cov) => ink(k, cov, 0.26));
  }, () => 0.42); yield;
  cell('fluff', 97, (p, r, ink) => { for (let i = 0; i < 24; i++) { const q = i / 23, a = i * 2.4, R = 0.31 * Math.sqrt(1 - q), v = r.range(-0.05, 0.05); p.oval(C * (0.5 + Math.cos(a) * R), C * (0.5 + Math.sin(a) * R), C * r.range(0.13, 0.18), C * r.range(0.12, 0.16), a, 1.4, (k, cov, _u, w) => ink(k, cov, 0.48 + q * 0.16 + v + Math.sin(a) * 0.1 * (1 - q) - (_u * _u + w * w) * 0.1, 0, q), 0.07, i); } }, () => 0.5); yield;
  cell('fern', 101, (p, r, ink) => { // 羽叶：小叶一对对张开，叶间留缝
    for (let i = 0; i < 13; i++) { const t = 1 - i / 13, y = C * (0.05 + t * 0.86), l = C * 0.5 * Math.sin(Math.min(1, t * 0.84 + 0.2) * Math.PI) ** 0.75; for (const s of [1, -1]) leaf(p, ink, C * 0.5, y + (s > 0 ? 0 : C * 0.03), Math.PI / 2 - s * (1.16 - t * 0.55), l * r.range(0.92, 1.04), 3.9, 0.42 + t * 0.2 + (s > 0 ? 0.08 : -0.04), -s * 5, 0, 0.92); }
    leaf(p, ink, C * 0.5, C * 0.86, Math.PI / 2, C * 0.12, 3, 0.66); p.blade([C * 0.5, -1], [C * 0.5, C * 0.5], [C * 0.5, C * 0.96], 1.9, t => 1 - t * 0.6, (k, cov) => ink(k, cov, 0.36));
  }); yield;
  /** 花枝：细茎 + 花头，G 通道标出花瓣 */
  const sprig = (n: number, head: (p: Pad, r: Rng, ink: (k: number, cov: number, lum: number, fl?: number, tip?: number) => void, x: number, y: number, s: number) => void) => (p: Pad, r: Rng, ink: (k: number, cov: number, lum: number, fl?: number, tip?: number) => void) => {
    tuft(12, [0.22, 0.42], [2.6, 4], 0.4, 0.26)(p, r, ink); const H: [number, number, number][] = []; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1, x = C * (0.5 + u * 0.36 + r.range(-0.03, 0.03)), y = C * (0.5 + 0.36 * Math.abs(Math.sin(i * 2.4 + 0.6)) + r.range(-0.02, 0.02)), rx = C * (0.5 + u * 0.14); p.blade([rx, 0], [rx + (x - rx) * 0.2, y * 0.6], [x, y], 1.35, () => 1, (k, cov, t) => ink(k, cov, 0.36 + t * 0.2, 0, t * 0.6)); H.push([x, y, r.range(0.85, 1.15)]); } for (const [x, y, s] of H) head(p, r, ink, x, y, s);
  };
  cell('daisy', 113, sprig(7, (p, r, ink, x, y, s) => { const n = 5 + (r.next() < 0.4 ? 1 : 0), a0 = r.next() * 3; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283; p.oval(x + Math.cos(a) * 5.4 * s, y + Math.sin(a) * 4.3 * s, 4.7 * s, 3.1 * s, a, 1, (k, cov, u) => ink(k, cov, 0.6 + u * 0.1 + Math.sin(a) * 0.07, 1, 0.7)); } p.oval(x, y, 2.6 * s, 2.3 * s, 0, 1, (k, cov) => ink(k, cov, 0.98, 1, 0.7)); })); yield;
  cell('bell', 127, sprig(5, (p, r, ink, x, y, s) => { for (let j = 8; j >= 0; j--) { const t = j / 8, sd = j & 1 ? 1 : -1, q = (4.6 - t * 2.3) * s; p.oval(x + sd * (3.4 - t * 2.6) * s, y - 15 * s + t * 27 * s, q, q * 1.1, 0, 1, (k, cov, u, v) => ink(k, cov, 0.5 + t * 0.16 + v * 0.1 - sd * 0.03, 1, 0.8)); } void r; })); yield;
  cell('ear', 131, (p, r, ink) => { // 灵草：叶宽而挺，穗沉甸甸垂下
    tuft(20, [0.42, 0.74], [3.6, 5.2], 0.4, 0.24)(p, r, ink); for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6 * 2 - 1, x0 = C * (0.5 + u * 0.16), x1 = C * (0.5 + u * 0.36), top = C * (0.93 - Math.abs(u) * 0.13 - (i % 2) * 0.06), hx = x1 + u * 14, hy = top - 11; p.blade([x0, 0], [x0 + (x1 - x0) * 0.4, top * 0.75], [x1, top], 1.5, () => 1, (k, cov, t) => ink(k, cov, 0.5 + t * 0.15, 0.25, t)); for (let j = 0; j < 9; j++) { const t = j / 8, sd = j & 1 ? 1 : -1, bx = x1 + (hx - x1) * t, by = top + (hy - top) * t * t + 1; p.oval(bx + sd * 1.8, by, 3.3 - t * 0.9, 2.3 - t * 0.5, u * 0.9 + sd * 0.5, 1, (k, cov, _a, v) => ink(k, cov, 0.66 + v * 0.16, 1, 1)); } }
  }); yield;
  cell('clover', 139, (p, r, ink) => { for (let i = 0; i < 26; i++) { const q = i / 25, a = i * 2.4, R = 0.4 * Math.sqrt(1 - q * 0.96), x = C * (0.5 + Math.cos(a) * R), y = C * (0.5 + Math.sin(a) * R), s = r.range(4.6, 6.4), b = r.next() * 6, lum = 0.4 + q * 0.18 + r.range(-0.06, 0.06); for (let j = 0; j < 3; j++) { const c = b + j * 2.094; p.oval(x + Math.cos(c) * s * 0.78, y + Math.sin(c) * s * 0.78, s * 0.8, s * 0.7, c, 1, (k, cov, u) => ink(k, cov, lum + (u > 0.25 ? 0.08 : u < -0.5 ? -0.08 : 0), 0, 0.5)); } } }, () => 0.45); yield;
  cell('litter', 149, (p, r, ink) => { for (let i = 0; i < 13; i++) { const a = i * 2.4, R = 0.38 * Math.sqrt(r.next()), l = r.range(17, 26); leaf(p, ink, C * (0.5 + Math.cos(a) * R) - l / 2, C * (0.5 + Math.sin(a) * R), r.next() * 6.283, l, l * 0.25, r.range(0.34, 0.72), r.range(-4, 4), i % 3 / 2); } }, () => 0.5); yield;
  { const i = CELL.solid; for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const k = (((i >> 2) * C + y) * AN + (i & 3) * C + x) * 4; out.d[k] = 0.5; out.d[k + 1] = 0; out.d[k + 2] = 0.5; out.d[k + 3] = 1; } }
  yield; return tex(out, true);
}
/** 收尾：转 8 位并自建多级纹理；cut 时逐格把缩小后的轮廓按原覆盖率放大，远处的叶片才不会越来越稀 */
function tex(p: Pad, cut: boolean): THREE.DataTexture {
  const N = p.w, mips: { data: Uint8Array; width: number; height: number }[] = [], u0 = new Uint8Array(N * N * 4), G = 4, cov: number[] = [], hist = new Uint32Array(256); for (let k = 0; k < u0.length; k++) u0[k] = clamp(p.d[k], 0, 1) * 255; let cur = u0, n = N;
  for (;;) {
    if (!cut) break; const c = n / G; if (cut && c >= 2) for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      hist.fill(0); for (let y = 0; y < c; y++) for (let x = 0, k = ((j * c + y) * n + i * c) * 4 + 3; x < c; x++, k += 4) hist[cur[k]]++; const q = j * G + i, at = (v: number) => { let s = 0; for (let e = v; e < 256; e++) s += hist[e]; return s / (c * c); };
      if (n === N) { cov[q] = at(128); continue; } let v = 255, s = 0; while (v > 32 && (s += hist[v] / (c * c)) < cov[q]) v--; const g = 128 / v; if (g > 1.02) for (let y = 0; y < c; y++) for (let x = 0, k = ((j * c + y) * n + i * c) * 4 + 3; x < c; x++, k += 4) cur[k] = Math.min(255, cur[k] * g);
    }
    mips.push({ data: cur, width: n, height: n }); if (n === 1) break;
    const m = n >> 1, nx = new Uint8Array(m * m * 4), w = n * 4; for (let y = 0, o = 0; y < m; y++) for (let x = 0, a = y * 2 * w; x < m; x++, a += 8) for (let e = 0; e < 4; e++, o++) nx[o] = (cur[a + e] + cur[a + 4 + e] + cur[a + w + e] + cur[a + w + 4 + e] + 2) >> 2; cur = nx; n = m;
  }
  const t = new THREE.DataTexture(u0, N, N, THREE.RGBAFormat); if (cut) t.mipmaps = mips as never; t.generateMipmaps = !cut; t.wrapS = t.wrapT = cut ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = cut ? 1 : 4; t.needsUpdate = true; return t;
}
