// 海床上的活物与杂物：珊瑚丛、海扇、海草、藻林、热泉烟囱、沉木。按 24 米小格随镜头流式生成，每类一次实例化绘制。
import * as THREE from 'three';
import type { Engine, FrameInfo } from '../engine';
import type { EnvState, RegionDef, RGB } from '../../core/types';
import { Rng } from '../../core/rng';
import { clamp, lerp, TAU } from '../../core/math';
import { LAYER, patchMaterial, setLayer, U } from '../shared';
import { n2 } from '../../world/terrain-grid';
import type { LandField } from '../../world/terrain';
import type { LandUniforms } from './terrain-glsl';

export interface SeabedView { group: THREE.Group; update(env: EnvState, f: FrameInfo): void; reset(): void; dispose(): void }
type V = [number, number, number];
/** 极简网格拼装：颜色是明暗（乘实例色），w 是随流摆动的权重 */
class Mesh3 {
  p: number[] = []; n: number[] = []; c: number[] = []; i: number[] = [];
  v(a: V, n: V, k: number, w = 0): number { this.p.push(...a); this.n.push(...n); this.c.push(k, w); return this.p.length / 3 - 1; }
  /** 锥台：a→b，截面 s 边 */
  tube(a: V, b: V, r0: number, r1: number, s: number, k0: number, k1: number, w0 = 0, w1 = 0) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), x = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), y = d.clone().cross(x), base = this.p.length / 3;
    for (let q = 0; q <= s; q++) { const t = (q / s) * TAU, nx = x.x * Math.cos(t) + y.x * Math.sin(t), ny = x.y * Math.cos(t) + y.y * Math.sin(t), nz = x.z * Math.cos(t) + y.z * Math.sin(t); this.v([a[0] + nx * r0, a[1] + ny * r0, a[2] + nz * r0], [nx, ny, nz], k0, w0); this.v([b[0] + nx * r1, b[1] + ny * r1, b[2] + nz * r1], [nx, ny, nz], k1, w1); }
    for (let q = 0; q < s; q++) { const o = base + q * 2; this.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  }
  /** 带状：沿折线，宽 w0→w1 */
  ribbon(pts: V[], side: V, w0: number, w1: number, k0: number, k1: number, sway: (t: number) => number) { const base = this.p.length / 3, m = pts.length - 1; pts.forEach((q, j) => { const t = j / m, w = lerp(w0, w1, t) * 0.5, n: V = [side[2] * 0.6, 0.55, -side[0] * 0.6]; for (const s of [-1, 1]) this.v([q[0] + side[0] * w * s, q[1], q[2] + side[2] * w * s], n, lerp(k0, k1, t), sway(t)); }); for (let j = 0; j < m; j++) { const o = base + j * 2; this.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } }
  dome(cx: number, cy: number, cz: number, r: number, h: number, nu: number, nv: number, bump: (u: number, v: number) => number, k0: number, k1: number) {
    const base = this.p.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = (i / nu) * TAU, e = (j / nv) * Math.PI * 0.5, b = 1 + bump((i % nu) / nu, j / nv), x = Math.cos(a) * Math.cos(e), z = Math.sin(a) * Math.cos(e), y = Math.sin(e); this.v([cx + x * r * b, cy + y * h * b, cz + z * r * b], new THREE.Vector3(x / r, y / h, z / r).normalize().toArray() as V, lerp(k0, k1, j / nv) * (0.85 + b * 0.15)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + nu + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  /** 石块：半球加三个频率的起伏与层理台阶，法线由邻点差分得出，轮廓才不是多边形 */
  blob(cx: number, cy: number, cz: number, r: number, h: number, nu: number, nv: number, sd: number) {
    const base = this.p.length / 3, P: V[] = [], W = nu + 1, f = (a: number, e: number): V => { const x = Math.cos(a) * Math.cos(e), z = Math.sin(a) * Math.cos(e), y = Math.sin(e), b = 1 + 0.42 * n2(x * 1.3 + sd, z * 1.3 + y * 1.7) + 0.2 * n2(x * 3.1 + y * 2.3, z * 3.1 + sd) + 0.09 * n2(x * 7 + sd, z * 7 - y * 6), st = Math.max(0, n2(y * 5 + sd, x * 0.6)) * 0.1; return [cx + x * r * (b + st), cy + y * h * b * (y > 0.7 ? 0.92 : 1), cz + z * r * (b + st) * 0.86]; };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(((i % nu) / nu) * TAU, (j / nv) * Math.PI * 0.5));
    const c0 = new THREE.Vector3(), c1 = new THREE.Vector3(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = P[j * W + ((i + 1) % nu)]!, b = P[j * W + ((i + nu - 1) % nu)]!, c = P[Math.min(nv, j + 1) * W + i]!, d = P[Math.max(0, j - 1) * W + i]!; c0.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]); c1.set(c[0] - d[0], c[1] - d[1], c[2] - d[2]).cross(c0); if (j === nv || c1.lengthSq() < 1e-9) c1.set(0, 1, 0); c1.normalize(); this.v(P[j * W + i]!, c1.toArray() as V, 0.42 + 0.6 * (j / nv)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * W + i, b = a + W; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  done(): THREE.InstancedBufferGeometry { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('kw', new THREE.Float32BufferAttribute(this.c, 2)); g.setIndex(this.i); return g; }
}
// ───── 造型（单位尺寸约 1 米，脚在原点） ─────
type Kind = 'stag' | 'table' | 'brain' | 'fan' | 'grass' | 'tubes' | 'kelp' | 'wood' | 'vent' | 'worms' | 'rock';
const MAKE: Record<Kind, (r: Rng, fine: boolean) => THREE.InstancedBufferGeometry> = {
  stag: (r) => { const m = new Mesh3(); const grow = (a: V, d: V, len: number, w: number, lv: number) => { const b: V = [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len]; m.tube(a, b, w, w * 0.62, 4, lerp(0.35, 1.0, clamp(a[1] * 1.1)), lerp(0.4, 1.3, clamp(b[1] * 1.1))); if (lv > 1) return; for (let i = 0; i < 2; i++) { const e = new THREE.Vector3(d[0] + r.range(-0.75, 0.75), d[1] + r.range(0.1, 0.7), d[2] + r.range(-0.75, 0.75)).normalize(); grow(b, [e.x, e.y, e.z], len * r.range(0.6, 0.85), w * 0.62, lv + 1); } }; for (let i = 0; i < 6; i++) { const a = i * 1.05 + r.range(-0.3, 0.3), t = r.range(0.35, 0.9), e = new THREE.Vector3(Math.cos(a) * t, 1, Math.sin(a) * t).normalize(); grow([Math.cos(a) * 0.08, -0.05, Math.sin(a) * 0.08], [e.x, e.y, e.z], r.range(0.3, 0.42), 0.055, 0); } return m.done(); },
  table: (r) => { const m = new Mesh3(); m.tube([0, -0.1, 0], [0.04, 0.42, 0.02], 0.16, 0.1, 6, 0.3, 0.5); for (const [y, R, ox] of [[0.44, 0.62, 0], [0.64, 0.4, 0.22]] as const) { const base = m.p.length / 3, n = 13, rr = Array.from({ length: n }, () => r.range(0.82, 1.12)); for (const s of [1, -1]) { const c = m.v([ox, y - 0.03, 0], [0, s, 0], s > 0 ? 0.8 : 0.3); for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, q = R * rr[i % n]!; m.v([ox + Math.cos(a) * q, y + 0.05, Math.sin(a) * q], [Math.cos(a) * 0.25, s, Math.sin(a) * 0.25], s > 0 ? 1.25 : 0.4); } for (let i = 0; i < n; i++) s > 0 ? m.i.push(c, c + i + 2, c + i + 1) : m.i.push(c, c + i + 1, c + i + 2); } void base; } return m.done(); },
  brain: () => { const m = new Mesh3(); m.dome(0, -0.06, 0, 0.5, 0.46, 14, 6, (u, v) => 0.07 * Math.sin(u * TAU * 5 + Math.sin(v * 9) * 1.4) * (1 - v * 0.6), 0.45, 1.05); m.dome(0.46, -0.05, 0.2, 0.26, 0.24, 9, 4, (u) => 0.05 * Math.sin(u * TAU * 4), 0.4, 1.15); return m.done(); },
  fan: (r) => { // 海扇：主脉一路分叉，细脉左右交替，铺成一片蕾丝，不是几根树杈
    const m = new Mesh3(), rib = (x: number, y: number, a: number, len: number, w: number, lv: number) => {
      const n = lv ? 3 - lv : 4, base = m.p.length / 3, kids: [number, number, number][] = []; let px = x, py = y, b = a;
      for (let i = 0; i <= n; i++) { const k = w * (1 - (i / n) * 0.6), nx = -Math.sin(b) * k, ny = Math.cos(b) * k, z = Math.sin(px * 3.1) * 0.05, h = clamp(Math.hypot(px, py)); for (const q of [1, -1]) m.v([px + nx * q, py + ny * q, z], [0.35 * q, 0.35, 1], 0.45 + h * 0.75, h * 0.35); if (i < n) { if ((i || lv) && lv < 2) { const g = r.range(0.42, 0.68); kids.push([px, py, b + g], [px, py, b - g]); } px += (Math.cos(b) * len) / n; py += (Math.sin(b) * len) / n; b += r.range(-0.14, 0.14); } }
      for (let i = 0; i < n; i++) { const o = base + i * 2; m.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } for (const [p, q, c] of kids) rib(p, q, c, len * 0.52, w * 0.62, lv + 1); };
    for (let i = 0; i < 4; i++) rib(0, 0, Math.PI / 2 + (i - 1.5) * 0.46, r.range(0.62, 0.82), 0.021, 0); return m.done(); },
  grass: (r) => { const m = new Mesh3(); for (let i = 0; i < 9; i++) { const a = r.next() * TAU, d = r.range(0, 0.32), h = r.range(0.5, 1), bx = Math.cos(a) * r.range(0.05, 0.22), bz = Math.sin(a) * r.range(0.05, 0.22), x = Math.cos(a * 3) * d, z = Math.sin(a * 3) * d, t = r.next() * TAU; m.ribbon([0, 0.34, 0.68, 1].map((k) => [x + bx * k * k, k * h, z + bz * k * k] as V), [Math.cos(t), 0, Math.sin(t)], 0.045, 0.012, 0.45, 1.25, (k) => k * k * h * 0.5); } return m.done(); },
  tubes: (r) => { const m = new Mesh3(); for (let i = 0; i < 6; i++) { const a = i * 1.1, d = i ? r.range(0.12, 0.26) : 0, h = r.range(0.35, 0.95), x = Math.cos(a) * d, z = Math.sin(a) * d, w = r.range(0.06, 0.1), t: V = [x * 1.7, h, z * 1.7]; m.tube([x, -0.05, z], t, w * 0.75, w, 7, 0.45, 1.1); m.tube([t[0], h, t[2]], [t[0], h - 0.12, t[2]], w, w * 0.7, 7, 0.5, 0.08); } return m.done(); },
  kelp: (r) => { const m = new Mesh3(), P: V[] = Array.from({ length: 9 }, (_, i) => [Math.sin(i * 1.3) * 0.02, i / 8, Math.cos(i * 1.1) * 0.02] as V); m.ribbon(P, [1, 0, 0], 0.012, 0.006, 0.5, 1, (t) => t); for (let i = 1; i < 28; i++) { // 叶片柳叶形：先宽后收，沿弧线垂下
    const y = i / 28 + r.range(-0.012, 0.012), a = i * 2.4 + r.range(-0.3, 0.3), l = r.range(0.06, 0.13) * (1.15 - y * 0.5), at = (t: number): V => { const b = a + t * 0.7; return [Math.cos(b) * l * t, y + 0.011 * Math.sin(t * 2.6) - 0.012 * t * t, Math.sin(b) * l * t]; }, sd: V = [-Math.sin(a + 0.3), 0, Math.cos(a + 0.3)];
    m.ribbon([0, 0.2, 0.42].map(at), sd, 0.003, 0.021, 0.62, 0.95, (t) => y + t * 0.03); m.ribbon([0.42, 0.64, 0.84, 1].map(at), sd, 0.021, 0.001, 0.95, 1.3, (t) => y + 0.03 + t * 0.05); } return m.done(); },
  wood: (r) => { const m = new Mesh3(); for (let i = 0; i < 4; i++) { const a = r.next() * TAU, l = r.range(0.5, 1.2), y = i * 0.05, c = Math.cos(a) * l * 0.5, s = Math.sin(a) * l * 0.5, o = r.range(-0.2, 0.2); m.tube([-c + o, y - 0.04, -s], [c + o, y + r.range(0, 0.35), s], 0.05, 0.045, 4, 0.6, 1); } return m.done(); },
  vent: (r) => { const m = new Mesh3(); for (let k = 0; k < 4; k++) { let a: V = k ? [Math.cos(k * 2.1) * 0.24, -0.1, Math.sin(k * 2.1) * 0.24] : [0, -0.1, 0], w = k ? 0.09 : 0.17; const H = k ? r.range(0.35, 0.7) : 1, n = k ? 4 : 7; for (let i = 0; i < n; i++) { const b: V = [a[0] + r.range(-0.04, 0.04), a[1] + H / n, a[2] + r.range(-0.04, 0.04)], q = w * r.range(0.78, 0.98); m.tube(a, b, w * r.range(1, 1.25), q, 7, 0.4 + r.range(0, 0.5), 0.5 + r.range(0, 0.7)); a = b; w = q; } m.tube(a, [a[0], a[1] - 0.06, a[2]], w, w * 0.5, 7, 1.6, 0.05); } return m.done(); },
  worms: (r) => { const m = new Mesh3(); for (let i = 0; i < 10; i++) { const a = r.next() * TAU, d = Math.sqrt(r.next()) * 0.34, x = Math.cos(a) * d, z = Math.sin(a) * d, h = r.range(0.3, 0.8), t: V = [x * 1.3, h, z * 1.3]; m.tube([x, -0.05, z], t, 0.022, 0.026, 5, 0.9, 1.1, 0, h * 0.12); m.tube(t, [t[0], h + 0.11, t[2]], 0.026, 0.045, 5, -0.7, -1.2, h * 0.12, h * 0.2); } return m.done(); },
  rock: (r, fine) => { const m = new Mesh3(), S = r.range(0, 90), D = fine ? [16, 7, 10, 4] : [12, 5, 8, 3]; /* 隔着水看，几百块摞起来曾占全场两成三角 */ for (const [cx, cz, q, h] of [[0, 0, 0.5, 0.46], [0.42, 0.2, 0.27, 0.22], [-0.2, 0.44, 0.17, 0.13]] as const) m.blob(cx, -0.1, cz, q, h, q > 0.3 ? D[0]! : D[2]!, q > 0.3 ? D[1]! : D[3]!, S + cx * 9); return m.done(); },
};
const CORAL: RGB[] = [[0.98, 0.2, 0.42], [1, 0.4, 0.07], [0.98, 0.74, 0.1], [0.52, 0.2, 0.92], [0.08, 0.62, 0.6], [0.92, 0.8, 0.62], [0.9, 0.06, 0.1], [0.5, 0.8, 0.14]];
interface Rule { k: Kind; /** 相对密度 */ w: number; d: [number, number]; s: [number, number]; /** 成片尺度 */ patch: number; col: RGB[]; flex?: number; /** 依水深拉高 */ tall?: boolean }
const RULES: Record<string, Rule[]> = {
  coral: [{ k: 'stag', w: 9, d: [1.6, 26], s: [0.7, 2.1], patch: 0.1, col: CORAL }, { k: 'table', w: 5, d: [2, 24], s: [0.9, 2.6], patch: 0.2, col: [CORAL[5]!, CORAL[4]!, CORAL[2]!, CORAL[1]!] }, { k: 'brain', w: 6, d: [1.4, 34], s: [0.6, 2.2], patch: 0, col: [CORAL[2]!, CORAL[7]!, CORAL[5]!, CORAL[0]!] }, { k: 'fan', w: 4, d: [4, 40], s: [0.9, 2.2], patch: 0.25, col: [CORAL[3]!, CORAL[0]!, CORAL[6]!, CORAL[2]!] }, { k: 'grass', w: 13, d: [1.8, 12], s: [0.5, 1.0], patch: -0.35, col: [[0.08, 0.26, 0.05], [0.16, 0.34, 0.06]] }, { k: 'tubes', w: 3, d: [5, 40], s: [0.6, 1.5], patch: 0.2, col: [CORAL[3]!, CORAL[2]!, CORAL[1]!] }, { k: 'rock', w: 2, d: [0.8, 60], s: [0.8, 2.6], patch: -0.05, col: [[0.52, 0.42, 0.34], [0.44, 0.36, 0.36]] }],
  weed: [{ k: 'kelp', w: 12, d: [5, 60], s: [1, 1], patch: 0.05, col: [[0.2, 0.15, 0.03], [0.16, 0.14, 0.035]], tall: true, flex: 1 }, { k: 'grass', w: 14, d: [1, 24], s: [0.6, 1.6], patch: 0, col: [[0.13, 0.12, 0.03], [0.08, 0.1, 0.03]] }, { k: 'wood', w: 4, d: [1, 60], s: [1.4, 4.5], patch: 0.1, col: [[0.13, 0.09, 0.055], [0.09, 0.075, 0.055]] }, { k: 'rock', w: 5, d: [0.5, 60], s: [0.8, 3], patch: 0, col: [[0.16, 0.14, 0.09]] }, { k: 'tubes', w: 2, d: [6, 60], s: [0.6, 1.4], patch: 0.2, col: [CORAL[5]!, CORAL[2]!] }],
  lava: [{ k: 'vent', w: 1.6, d: [14, 120], s: [2.5, 8], patch: 0.25, col: [[0.13, 0.1, 0.08], [0.2, 0.13, 0.05]] }, { k: 'worms', w: 5, d: [14, 120], s: [0.9, 2], patch: 0.2, col: [[0.5, 0.45, 0.36]] }, { k: 'rock', w: 9, d: [1, 120], s: [0.8, 3.4], patch: -0.1, col: [[0.05, 0.046, 0.046], [0.09, 0.055, 0.035]] }, { k: 'stag', w: 2, d: [3, 22], s: [0.5, 1.2], patch: 0.25, col: [CORAL[1]!, CORAL[6]!] }, { k: 'fan', w: 2, d: [6, 50], s: [0.8, 1.8], patch: 0.25, col: [CORAL[6]!, CORAL[1]!] }],
  mud: [{ k: 'grass', w: 12, d: [1.5, 14], s: [0.6, 1.4], patch: 0, col: [[0.07, 0.13, 0.03], [0.1, 0.14, 0.04]] }, { k: 'rock', w: 7, d: [1, 60], s: [0.8, 3.6], patch: 0.05, col: [[0.2, 0.2, 0.17], [0.14, 0.15, 0.12]] }, { k: 'kelp', w: 4, d: [5, 26], s: [1, 1], patch: 0.2, col: [[0.09, 0.14, 0.04]], tall: true, flex: 1 }, { k: 'tubes', w: 2, d: [6, 50], s: [0.5, 1.2], patch: 0.2, col: [CORAL[5]!, CORAL[7]!] }],
  ice: [{ k: 'rock', w: 6, d: [1, 90], s: [0.8, 3], patch: 0, col: [[0.3, 0.38, 0.44]] }, { k: 'tubes', w: 5, d: [6, 90], s: [0.7, 1.8], patch: 0.1, col: [[0.6, 0.62, 0.6], [0.55, 0.4, 0.2]] }, { k: 'fan', w: 4, d: [8, 90], s: [0.8, 2], patch: 0.15, col: [[0.6, 0.3, 0.32], [0.6, 0.5, 0.4]] }],
};
const BYKIND: Record<string, string> = { sand: 'coral', coral: 'coral', weed: 'weed', lava: 'lava', mud: 'mud', ice: 'ice' };
/** 石头上的附着物：颜色与厚度 */
const BEDT: Record<string, [number, number, number, number]> = { sand: [0.62, 0.17, 0.3, 0.75], coral: [0.62, 0.17, 0.3, 0.75], weed: [0.1, 0.1, 0.025, 0.85], mud: [0.06, 0.11, 0.035, 0.8], lava: [0.2, 0.09, 0.03, 0.5], ice: [0.32, 0.2, 0.2, 0.35] };
const CELLM = 24;
interface Cell { key: number; n: number[]; m: Float32Array[]; y: number; vents: number[]; d: number }

export function createSeabed(engine: Engine, region: RegionDef, field: () => LandField, land: LandUniforms): SeabedView {
  const group = new THREE.Group(), name = BYKIND[region.seabed.kind], rules = name ? RULES[name]! : []; group.name = 'seabed'; 
  if (!rules.length) return { group, update() {}, reset() {}, dispose() {} };
  const q = engine.q.level, R = q === 'low' ? 44 : q === 'mid' ? 64 : 88, dens = (q === 'low' ? 110 : q === 'mid' ? 300 : 440) * (name === 'coral' ? 2 : 1), rad = Math.ceil(R / CELLM), uR = { value: 1 }, garden = name === 'coral', glow = region.sea.glow ? 1 : 0, wsum = rules.reduce((s, r) => s + r.w, 0);
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.82, side: THREE.DoubleSide }), { caustics: true, uniforms: { uR, uMat: land.uMat, uBedT: { value: new THREE.Vector4(...BEDT[region.seabed.kind] ?? BEDT.sand!) }, uGlow: { value: region.sea.glow ? new THREE.Vector3(...region.sea.glow) : new THREE.Vector3() }, uFl: U.uSunCol },
    vertPars: 'attribute vec2 kw; attribute vec4 mA, mB, mC; attribute vec4 iC; uniform vec3 uCam; uniform float uR; varying vec4 vC; varying float vK;\n', // 自带 3×4 实例矩阵，免去 InstancedMesh 的整块上传
    vert: `{ float w = kw.y * iC.w; vec3 o = vec3(mA.w, mB.w, mC.w); vec3 q = transformed; q = vec3(dot(mA.xyz, q), q.y * mB.y , dot(mC.xyz, q));
      float ph = uTime * 1.1 + o.x * 0.21 + o.z * 0.17; q.xz += vec2(sin(ph) + 0.4 * sin(ph * 2.3 + 1.0), cos(ph * 0.8)) * w * 0.5; q *= 1.0 - smoothstep(mB.x * 0.72 * uR, mB.x * uR, distance(uCam.xz, o.xz)); // mB.x：该株的消失距离，近密远疏
      transformed = o + q; vC = iC; vK = kw.x; }`,
    fragPars: 'varying vec4 vC; varying float vK; uniform vec3 uGlow, uFl; uniform sampler2DArray uMat; uniform vec4 uBedT; vec4 tx_;', // iC.w < 0 是石头：借地形图集做纹理，顶上长一层附着物
    frag: `{ float k = abs(vK), rk = step(vC.w, 0.0); tx_ = texture(uMat, vec3(vWp.xz * 0.31 + vWp.y * vec2(0.23, -0.19), rk > 0.5 ? 0.0 : 7.0)); diffuseColor.rgb = (vK < 0.0 ? vec3(0.55, 0.03, 0.02) : vC.rgb) * mix(0.35, 1.0, clamp(k, 0.0, 1.0)) * (0.6 + 0.4 * k) * mix((0.5 + 0.56 * tx_.z) * (0.45 + 0.95 * tx_.w), (0.35 + 1.3 * tx_.z) * mix(0.5, 1.1, tx_.w), rk);
      if (rk > 0.5) { float g = texture(uMat, vec3(vWp.xz * 0.07, 3.0)).z; diffuseColor.rgb = mix(diffuseColor.rgb, uBedT.rgb * (0.4 + 1.2 * tx_.w), smoothstep(0.38, 0.66, g * 0.7 + k * 0.45 - 0.12) * uBedT.w); } }`,
    fragNormal: 'normal = normalize(normal + (viewMatrix * vec4(tx_.x * 2.0 - 1.0, 0.0, tx_.y * 2.0 - 1.0, 0.0)).xyz * (vC.w <= 0.0 ? 0.7 : 0.35));',
    // 珊瑚自带荧光，隔着水仍有颜色
    fragEmissive: `totalEmissiveRadiance += uGlow * vC.rgb * smoothstep(0.7, 1.25, vK) * ${glow}.0 * (vC.w <= 0.0 ? 0.25 : 1.6) ; totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * uFl * (vC.w > 0.0 ? 0.2 : 0.06);` });
  // 法线也要随实例旋转
  { const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey(); mat.onBeforeCompile = (s, r) => { prev.call(mat, s, r); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(vec3(dot(mA.xyz, objectNormal), objectNormal.y * mB.y, dot(mC.xyz, objectNormal)));'); }; mat.customProgramCacheKey = () => key + '|inst'; }
  const seed = new Rng(region.order * 97), cap = q === 'low' ? 260 : q === 'mid' ? 400 : 1100, STRIDE = 16, far = q === 'low' || q === 'mid' ? 0.7 : 1; // 中低档铺近一些，远处隔着水本来也看不清
  const layers = rules.map((r) => { const g = MAKE[r.k](seed.fork(r.k), q === 'high' || q === 'ultra'), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STRIDE), STRIDE, 1); buf.setUsage(THREE.DynamicDrawUsage); for (const [n, o] of [['mA', 0], ['mB', 4], ['mC', 8], ['iC', 12]] as const) g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, o)); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = false; m.name = r.k; m.visible = false; group.add(m); return { r, g, buf, m }; });
  // 热泉的烟
  const vi = rules.findIndex((r) => r.k === 'vent'), PUFF = 9, pg = new THREE.InstancedBufferGeometry(), pb = new THREE.InstancedBufferAttribute(new Float32Array(40 * PUFF * 4), 4); let plume: THREE.Mesh | null = null;
  if (vi >= 0) { const pl = new THREE.PlaneGeometry(1, 1); pg.setIndex(pl.index); pg.setAttribute('position', pl.attributes.position!); pg.setAttribute('uv', pl.attributes.uv!); pg.setAttribute('iP', pb); pb.setUsage(THREE.DynamicDrawUsage); pg.instanceCount = 0;
    plume = new THREE.Mesh(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U }, vertexShader: 'attribute vec4 iP; uniform float uTime; varying vec2 v; varying float a; varying vec3 w; void main(){ float k = fract(uTime * 0.09 + iP.w); vec3 c = iP.xyz + vec3(sin(k * 5.0 + iP.w * 40.0) * k * 1.4 + k * k * 2.0, k * 11.0, cos(k * 4.0 + iP.w * 30.0) * k * 1.2); vec4 m = viewMatrix * vec4(c, 1.0); m.xy += position.xy * (0.7 + k * 4.6); v = uv * 2.0 - 1.0; a = smoothstep(0.0, 0.06, k) * (1.0 - k) * (1.0 - k); w = c; gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying vec2 v; varying float a; varying vec3 w; uniform vec3 uSunCol, uSkyAmb; uniform float uTime; float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.0), f.x), f.y); } void main(){ float r = dot(v, v), d = n(v * 2.2 + w.xz * 3.0 - vec2(0.0, uTime * 0.5)) * 0.6 + n(v * 5.0 + 9.0 - uTime * 0.4) * 0.4; float k = smoothstep(1.0, 0.1 + 0.0, 1.0) * 0.0 + (1.0 - smoothstep(0.15, 1.0, r + (d - 0.5) * 0.9)); gl_FragColor = vec4(vec3(0.035, 0.03, 0.028) * (uSunCol + uSkyAmb) * (0.6 + d), k * a * 0.8); }'.replace('smoothstep(1.0, 0.1 + 0.0, 1.0) * 0.0 + ', '') }));
    plume.frustumCulled = false; plume.visible = false; plume.name = 'plume'; group.add(plume); }
  setLayer(group, LAYER.WORLD);

  const cells = new Map<number, Cell>(), key = (i: number, j: number) => (i + 2048) * 4096 + (j + 2048), M = new Float32Array(16);
  const make = (ci: number, cj: number): Cell => {
    const F = field(), r = new Rng(key(ci, cj) * 31 + region.order), tmp: number[][] = rules.map(() => []), vents: number[] = [], near: [number, number][] = []; let lo = 0; const x0 = ci * CELLM, z0 = cj * CELLM, mid = F.groundAt(x0 + 12, z0 + 12);
    if (mid < -95 || mid > 14) return { key: key(ci, cj), n: rules.map(() => 0), m: rules.map(() => M), y: 0, vents, d: 0 };
    for (let k = 0; k < dens; k++) {
      let x = x0 + r.next() * CELLM, z = z0 + r.next() * CELLM; if (garden && near.length && r.next() < 0.55) { const p = near[Math.floor(r.next() * near.length)]!; x = p[0] + (r.next() - 0.5) * 4.6; z = p[1] + (r.next() - 0.5) * 4.6; } // 六成挨着已有的长
      const y = F.groundAt(x, z), sc = r.next(), yaw = r.next() * TAU, cp = r.next(), jit = r.next(), dep = -y; let pick = r.next() * wsum, a = 0; while (a < rules.length - 1 && (pick -= rules[a]!.w) > 0) a++;
      const ru = rules[a]!; if (dep < ru.d[0] || dep > ru.d[1]) continue; const rf = R * (0.24 + 0.76 * Math.pow(1 - (k + 0.5) / dens, garden ? 4.6 : 2.4)) * (ru.k === 'kelp' || ru.k === 'vent' ? 1.4 : 1); const pn = garden && ru.patch >= 0 ? n2(x / 27 + 3, z / 27 + 5) * 0.62 + n2(x / 8, z / 8) * 0.34 + n2(x / 21 + a * 3.7, z / 21 + 5) * 0.3 + 0.16 : n2(x / 21 + a * 3.7, z / 21 + 5) * 0.75 + n2(x / 7, z / 7 + a) * 0.25; // 珊瑚认同一张礁图，聚成一座座花园，中间留沙 if (ru.patch < 0 ? pn > -ru.patch * 0.5 : pn < ru.patch - 0.12) continue;
      let s = lerp(ru.s[0], ru.s[1], sc * sc * sc * 0.6 + sc * 0.4); if (dep < 3) s = Math.min(s, (dep - 0.5) * 0.7); const sy = ru.tall ? Math.min(dep * lerp(0.45, 0.94, sc), 22) : s * lerp(0.8, 1.2, jit), sh = ru.tall ? Math.min(9, sy) * lerp(0.7, 1.1, jit) : s; if (s < 0.2) continue; if (garden && ru.patch >= 0 && near.length < 90) near.push([x, z]);
      const col = ru.col[Math.floor(clamp((n2(x / 9 + 40, z / 9) * 0.9 + 0.5) * 0.45 + cp * 0.55, 0, 0.999) * ru.col.length)]!, v = 0.75 + 0.5 * jit, c = Math.cos(yaw), q2 = Math.sin(yaw), tx = (F.groundAt(x + 1, z) - y) * -0.35, tz = (F.groundAt(x, z + 1) - y) * -0.35;
      tmp[a]!.push(c * sh, tx * sy, q2 * sh, x, Math.min(R, rf), sy, 0, y - 0.05 * s, -q2 * sh, tz * sy, c * sh, z, col[0] * v, col[1] * v, col[2] * v, ru.k === 'rock' ? 0 : ru.flex ? 2.6 : s * 0.5); lo = Math.min(lo, y); if (a === vi && vents.length < 3 * PUFF * 4) for (let p = 0; p < PUFF; p++) vents.push(x, y + sy * 0.98, z, (p + jit) / PUFF);
    }
    return { key: key(ci, cj), n: tmp.map((t) => t.length / STRIDE), m: tmp.map((t) => new Float32Array(t)), y: lo, vents, d: 0 };
  };
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 28); let sig = -1;
  return {
    group,
    update(_env, f) {
      const cam = f.camera, cx = cam.position.x, cz = cam.position.z, ci = Math.floor(cx / CELLM), cj = Math.floor(cz / CELLM); if (cam.position.y > 90) { for (const l of layers) l.m.visible = false; if (plume) plume.visible = false; sig = -1; return; }
      const vk = lerp(1, 0.55, clamp((cam.position.y - 0.4) / 2)) * far; uR.value = vk; // 眼睛在水面上时隔着水看，远处的省掉
      fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let budget = f.frame < 3 ? 400 : 2, h = 17; const vis: Cell[] = [];
      for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) { const X = (ci + i + 0.5) * CELLM, Z = (cj + j + 0.5) * CELLM; if (Math.hypot(X - cx, Z - cz) > R + 12) continue; const k = key(ci + i, cj + j); let c = cells.get(k); if (!c) { if (budget-- <= 0) continue; c = make(ci + i, cj + j); cells.set(k, c); } if (c.n.every((v) => !v)) continue; sph.center.set(X, c.y * 0.6, Z); sph.radius = 18 - c.y * 0.5; if (!fr.intersectsSphere(sph)) continue; const dx = Math.max(0, Math.abs(X - cx) - 12), dz = Math.max(0, Math.abs(Z - cz) - 12); c.d = Math.max(0, Math.hypot(dx, dz) - 2); vis.push(c); h = Math.imul(h, 31) + (k & 0xffffff); } h = Math.imul(h, 31) + Math.round(cx / 2) * 4099 + Math.round(cz / 2) + Math.round(vk * 20) * 7919; vis.sort((a, b) => a.d - b.d);
      if (cells.size > 420) for (const [k] of cells) { cells.delete(k); if (cells.size <= 300) break; }
      if (h === sig) return; sig = h; vis.sort((a, b) => a.d - b.d); // 近的先进缓冲：实例满了丢的是远处，不是脚下
      layers.forEach((l, a) => { let n = 0; const arr = l.buf.array as Float32Array; for (const c of vis) { const m = c.m[a]!; let k = Math.min(c.n[a]!, cap - n); if (k <= 0) continue; if (m[(k - 1) * STRIDE + 4]! * vk < c.d) { let lo = 0, hi = k; while (lo < hi) { const q = (lo + hi) >> 1; if (m[q * STRIDE + 4]! * vk < c.d) hi = q; else lo = q + 1; } k = lo; if (!k) continue; } // 同格内按消失距离降序，二分截断
        arr.set(k === c.n[a] ? m : m.subarray(0, k * STRIDE), n * STRIDE); n += k; } l.g.instanceCount = n; l.m.visible = n > 0; if (n) { l.buf.clearUpdateRanges(); l.buf.addUpdateRange(0, n * STRIDE); l.buf.needsUpdate = true; } });
      if (plume) { let n = 0; const arr = pb.array as Float32Array; for (const c of vis) for (let k = 0; k < c.vents.length && n < arr.length; k++) arr[n++] = c.vents[k]!; pg.instanceCount = n / 4; plume.visible = n > 0; pb.needsUpdate = true; }
    },
    reset() { cells.clear(); sig = -1; },
    dispose() { for (const l of layers) l.g.dispose(); mat.dispose(); pg.dispose(); (plume?.material as THREE.Material | undefined)?.dispose(); },
  };
}
