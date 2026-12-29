/**
 * 灵体刃：灵兽化作的那一段。形状随兵器种类(沿各自的中线铺开)，边缘走势随元素九种(叶齿、火舌、浪、羽、雷折、石阶、冰棱、直光、逆钩)，
 * 根部再按灵兽的角、耳、翼、甲岔出一对护刃片。全是有棱的光片：棱上自发光 1(画成亮线)，脊上 0(通透)，金色铭文另写 0.4。
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { TAU } from '../../../../shared/math';
import type { Element, WeaponType } from '../../../../shared/types';
import { ico, tor, type Rig, type V3 } from './mesh';
import type { Pal } from './motif';
import { Spine, env, line, type Row, type TS } from './parts-kit';

const PI = Math.PI, INKGOLD = '#ffb21a', LINE = '#e8f4ff';
type Tooth = [number, number, number][];   // [一齿之内的位置, 刃侧宽, 背侧宽]
/** 每种元素：剑长上几个齿、一齿怎么走 */
const TEETH: Record<Element, [number, Tooth]> = {
  wood: [5, [[0, 0.8, 0.8], [0.93, 1.08, 1.08]]], fire: [4, [[0, 0.78, 1.06], [0.28, 1.04, 0.9], [0.55, 1.0, 0.72], [0.8, 0.74, 0.92]]], water: [3, [[0, 0.94, 0.56], [0.35, 1.02, 0.66], [0.72, 1.04, 0.98], [0.95, 0.98, 1.2]]],
  wind: [5, [[0, 0.88, 0.5], [0.9, 0.94, 1.32]]], thunder: [3, [[0, 1.2, 0.4], [0.5, 1.06, 0.46], [0.56, 0.44, 1.16], [0.97, 0.4, 1.1]]], rock: [4, [[0, 1.04, 1.0], [0.84, 1.04, 1.0], [0.87, 0.72, 0.72], [0.97, 0.72, 0.72]]],
  ice: [3, [[0, 0.62, 0.66], [0.42, 1.14, 0.84], [0.56, 0.96, 1.14]]], light: [2, [[0, 0.84, 0.84], [0.96, 0.8, 0.8]]], shadow: [4, [[0, 0.92, 1.36], [0.14, 0.95, 0.74], [0.9, 1.02, 0.66]]],
};
let P0!: Pal, el: Element = 'light', side = 0, vary = 0;
/** 一片带棱的光：菱形截面，两条刃棱亮，中脊通透 */
function lume(b: Rig, S: Spine, rows: Row[], o: { sway?: number; tip?: number } = {}) {
  if (S.curl) rows = rows.flatMap((r, i) => { const n = rows[i + 1], k = n ? Math.ceil((n[0] - r[0]) / 0.16) : 1; return k < 2 ? [r] : Array.from({ length: k }, (_, j): Row => { const q = j / k; return [r[0] + (n[0] - r[0]) * q, r[1] + (n[1] - r[1]) * q, r[2] + (n[2] - r[2]) * q]; }); });
  const pos: number[] = [], gl: number[] = [], R = rows.map(([t, f, k]) => { const m = (f - k) / 2, h = S.H * Math.min(1, (f + k) * 1.4); return [S.p(t, f), S.p(t, m, h), S.p(t, -k), S.p(t, m, -h)] as V3[]; }), G = [1, 0, 1, 0], tri = (...v: [V3, number][]) => { for (const [p, g] of v) { pos.push(...p); gl.push(g); } };
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < 4; j++) { const n = (j + 1) % 4, A: [V3, number] = [R[i][j], G[j]], B: [V3, number] = [R[i][n], G[n]], C: [V3, number] = [R[i + 1][j], G[j]], D: [V3, number] = [R[i + 1][n], G[n]]; tri(A, C, B); tri(B, C, D); }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); b.put(g, LINE, { soul: true, glow: i => gl[i], sway: o.sway ?? 0.0015 });
}
/** 按元素铺齿。w 放宽，shape 包络 */
const teeth = (n: number, shape: (t: number) => number, t0 = 0, t1 = 1): Row[] => { const [, T] = TEETH[el], r: Row[] = [], h = (t1 - t0) / n; for (let i = 0; i < n; i++) for (const [u, f, k] of T) { const t = t0 + (i + u) * h, e = shape(t); r.push([t, Math.max(0.02, f * e), Math.max(0.02, k * e)]); } r.push([t1, 0.012, 0.012]); return r; };
const count = (L: number) => Math.max(2, Math.round(TEETH[el][0] * L + vary));
/** 一枚岔出去的光片(角、翼、火舌、冰棱都是它) */
const shard = (b: Rig, S: Spine, t: number, s: number, l: number, turn: number, bend: number, w: number) => lume(b, S.twig(t, s, l, turn, bend, w, S.H * 0.75), el === 'fire' || el === 'water' ? [[0, 0.5, 0.5], [0.35, 1, 0.8], [0.72, 0.45, 0.5], [1, 0.01, 0.01]] : [[0, 0.62, 0.62], [0.3, 1, 0.9], [1, 0.01, 0.01]], { sway: 0.0025 });
/** 铭文：一串方折回纹，金光 */
const rune = (b: Rig, S: Spine, t0: number, t1: number, n: number, w = 0.42, h = S.H * 1.25) => { const d = (t1 - t0) / n; for (let i = 0; i < n; i++) { const a = t0 + d * (i + 0.08), c = a + d * 0.84, m = (a + c) / 2, q = i % 2 ? -1 : 1, P: TS[] = [[a, -w * q], [c, -w * q], [c, w * q], [a + d * 0.2, w * q], [a + d * 0.2, -w * 0.15 * q], [m + d * 0.1, -w * 0.15 * q]]; line(b, S, P, Math.max(0.0032, Math.abs(S.W) * 0.05), INKGOLD, { h, taper: 0, soul: true, glow: 0.4 }); } };
/** 环状的光：绕 y 轴一圈圈连起来，rs=[y, r, 棱亮] */
function drum(b: Rig, rs: [number, number, number][], n: number, p: V3, r?: V3) {
  const pos: number[] = [], gl: number[] = [], at = (i: number, j: number): [V3, number] => { const a = (j + 0.5) / n * TAU, [y, q, g] = rs[i]; return [[Math.cos(a) * q, y, Math.sin(a) * q], g]; }, tri = (...v: [V3, number][]) => { for (const [q, g] of v) { pos.push(...q); gl.push(g); } };
  for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < n; j++) { const A = at(i, j), B = at(i, j + 1), C = at(i + 1, j), D = at(i + 1, j + 1); tri(A, C, B); tri(B, C, D); }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); b.put(g, LINE, { p, r, soul: true, glow: i => gl[i] });
}
/** 护刃片：按灵兽的长相岔一对。r 尺寸，y0 所在中线位置 */
function flare(b: Rig, S: Spine, t: number, r: number) {
  const f = P0.f, one = S.curl ? [-1] : [1, -1]; for (const s of one) {
    if (f.horns && f.horns !== '0') { shard(b, S, t, s * 0.5, r * 3.0, s * 0.62, s * -0.7, r * 0.3); shard(b, S, t + r * 0.7 / S.L, s * 0.7, r * 1.5, s * 1.0, s * -0.5, r * 0.22); }
    else if (P0.f.wings || P0.sp.body.hover) { shard(b, S, t, s * 0.5, r * 2.6, s * 1.05, s * -0.75, r * 0.34); shard(b, S, t - r * 0.4 / S.L, s * 0.5, r * 1.8, s * 1.5, s * -0.8, r * 0.28); }
    else if (f.back === 'shell' || f.back === 'stone' || f.armor) shard(b, S, t, s * 0.45, r * 1.5, s * 1.25, s * -0.2, r * 0.62);
    else shard(b, S, t, s * 0.5, r * 2.1, s * 0.7, s * -0.25, r * 0.42);
  }
}

export const soulEdge = {
  begin(P: Pal, s: number) { P0 = P; el = P.sp.element; side = s; vary = [0, 1, 0, -1][P.id.length % 4]; },
  /** 剑、巨剑、匕、枪、镰 */
  blade(b: Rig, type: WeaponType, S0: Spine) {
    const big = type === 'greatsword', sc = type === 'scythe', sp = type === 'spear', dg = type === 'dagger', S = S0.wide(big ? 0.98 : sp ? 1.15 : sc ? 1.05 : 1.12), r = sp ? 0.07 : big ? 0.11 : dg ? 0.036 : 0.066;
    const shape = (t: number) => sp ? env(t, 0.42, 0.34, 0.9) : sc ? env(t, 0.62, 0.35, 0.8) : (big ? 0.82 + 0.2 * t : 1 - 0.1 * t) * (t > 0.76 ? Math.max(0.02, 1 - (t - 0.76) / (big ? 0.3 : 0.25)) ** 0.8 : 1);
    const N = count(sp || dg ? 0.6 : big ? 1.1 : 1); lume(b, S, teeth(N, shape)); flare(b, S, sp ? 0.1 : 0.05, r);
    if (el === 'fire') { shard(b, S, 0.42, -0.6, S.L * 0.3, -0.42, 0.5, S.W * 0.3); if (!dg) shard(b, S, 0.62, 0.6, S.L * 0.24, 0.4, -0.5, S.W * 0.26); }
    if (el === 'light' && !dg) for (const s of sc ? [-1] : [1, -1]) lume(b, S.twig(0.16, s * 1.38, S.L * 0.46, 0, sc ? 0.5 : 0, S.W * 0.13, S.H * 0.6), [[0, 0.02, 0.02], [0.2, 1, 1], [0.8, 1, 1], [1, 0.02, 0.02]]);
    if (el === 'ice') for (const s of sc ? [-1] : [1, -1]) shard(b, S, 0.3, s * 0.7, S.L * 0.22, s * 0.5, 0, S.W * 0.2);
    rune(b, S, sp ? 0.24 : 0.16, sp ? 0.56 : big ? 0.5 : 0.46, dg ? 1 : big ? 3 : 2, 0.34); void side;
  },
  /** 锤头：六棱光筒，锤面一圈亮棱，背上三道鳍 */
  drum(b: Rig, { y, r, l }: { y: number; r: number; l: number }) {
    drum(b, [[-l, 0.002, 0.5], [-l * 0.99, r * 0.6, 0.45], [-l * 0.95, r * 0.8, 1], [-l * 0.84, r * 0.98, 0.35], [-l * 0.68, r * 1.02, 1], [-l * 0.36, r * 0.8, 0.12], [l * 0.3, r * 0.8, 0.12], [l * 0.6, r * 1.16, 1], [l * 0.78, r * 1.18, 0.35], [l * 0.93, r * 1.08, 1], [l, r * 0.7, 0.45], [l * 0.96, 0.002, 0.6]], el === 'rock' ? 6 : 8, [0, y, 0], [PI / 2, 0, 0]);
    for (const a of [0, 1.15, -1.15]) b.at([0, y, 0], [0, 0, a], undefined, () => { const S = new Spine([[l * 0.55, r * 0.98], [-l * 0.2, r * 1.2], [-l * 0.95, r * (a ? 1.24 : 1.42)], [-l * (a ? 1.25 : 1.5), r * (a ? 1.12 : 1.75)]], r * (a ? 0.24 : 0.42), 0.014); lume(b, S, teeth(count(0.5), t => env(t, 0.4, 0.4, 0.8))); if (!a) rune(b, S, 0.2, 0.62, 2, 0.32); });
  },
  /** 杖头：两片弯起的光翼托着一枚灵核 */
  core(b: Rig, { y }: { y: number; r: number }) {
    for (const s of [1, -1]) { const S = new Spine([[s * 0.03, y + 0.02], [s * 0.2, y + 0.14], [s * 0.225, y + 0.36], [s * 0.08, y + 0.6]], 0.07 * s, 0.013); lume(b, S, teeth(count(0.7), t => env(t, 0.4, 0.42, 0.8))); shard(b, S, 0.16, 0.6, 0.2, 0.9, -0.5, 0.035 * s); rune(b, S, 0.3, 0.62, 1, 0.36); }
    b.bone('bob#g', [0, y + 0.32, 0], undefined, () => { b.put(ico(0.068, 1), LINE, { soul: true, glow: 0.62, flat: true }); b.bone('spinY1.4#h', [0, 0, 0], [0.42, 0, 0.2], () => b.put(tor(0.115, 0.005, 4, 20), LINE, { soul: true, glow: 1, r: [PI / 2, 0, 0] })); });
  },
  /** 弓臂(上臂，下臂由调用者镜像) */
  limb(b: Rig, S: Spine) { lume(b, S, teeth(count(0.8), t => 1.15 * env(t, 0.66, 0.4, 0.62))); shard(b, S, 0.06, 0.7, 0.2, 0.85, -0.6, 0.036); shard(b, S, 0.96, 0, 0.15, 0.35, 0.8, 0.026); rune(b, S, 0.16, 0.5, 2, 0.4); },
  /** 枪管、炮口：一截收口的光筒，三片散开的鳍 */
  barrel(b: Rig, y: number, z: number, l: number, r: number) {
    drum(b, [[0, r * 0.92, 1], [l * 0.08, r * 0.84, 0.2], [l * 0.3, r * 0.76, 0.1], [l * 0.72, r * 0.86, 0.15], [l * 0.84, r * 1.36, 1], [l * 0.92, r * 1.34, 0.4], [l, r * 1.22, 1], [l * 0.9, r * 0.7, 0.3]], 8, [0, y, z], [PI / 2, 0, 0]);
    for (const a of [0, 2.1, -2.1]) b.at([0, y, z], [0, 0, a], undefined, () => { const S = new Spine([[l * 0.7, r * 1.0], [l * 0.3, r * 1.25], [-l * 0.15, r * 1.75], [-l * 0.5, r * 2.0]], r * 0.55, 0.006 + r * 0.04); lume(b, S, teeth(2, t => env(t, 0.4, 0.4, 0.8))); });
  },
  /** 拳套：指节一圈光，三道前伸的爪光 */
  fist(b: Rig) { drum(b, [[-0.05, 0.075, 1], [0.03, 0.062, 0], [0.075, 0.07, 1], [0.09, 0.002, 0.3]], 6, [0, 0.01, 0], [PI / 2, 0, 0]); for (const x of [-0.045, 0, 0.045]) b.at([x, 0.02, 0], [0, x * 3, 0], undefined, () => lume(b, new Spine([[0.04, 0.02], [0.13, 0.045], [0.25, 0.0]], 0.03, 0.009), teeth(2, t => env(t, 0.6, 0.35, 0.8)))); },
  link(b: Rig, i: number, n: number, k: number) { if (i === n - 1) { const S = new Spine([[0, -0.05], [0.02, 0.12], [0, 0.3]], 0.05, 0.01); lume(b, S, teeth(3, t => env(t, 0.4, 0.4, 0.8))); return; } lume(b, new Spine([[0, -0.062], [0, 0.058]], 0.03 * k, 0.014 * k), i % 2 ? [[0, 0.3, 0.3], [0.6, 1, 1], [1, 0.05, 0.05]] : [[0, 0.3, 0.3], [0.5, 0.7, 0.7], [1, 0.1, 0.1]]); },
  leaf(b: Rig, i: number, x: number) { b.at([x, 0, 0], undefined, undefined, () => { const S = new Spine([[0, 0.11], [0, 0.48]], 0.068, 0.006); lume(b, S, teeth(2, t => 0.42 + 0.62 * t)); if (i % 2) line(b, S, [[0.3, 0], [0.7, 0]], 0.006, INKGOLD, { h: 0.007, taper: 0.4, soul: true, glow: 0.4 }); }); },
  hoop(b: Rig, r: number) { b.at([0, 0, 0], [0, -PI / 2, 0], undefined, () => { const S = new Spine(Array.from({ length: 17 }, (_, i): TS => [Math.cos(i / 16 * TAU) * r, Math.sin(i / 16 * TAU) * r]), 0.052, 0.01), [n, T] = TEETH[el], k = n + 3, R: Row[] = []; for (let i = 0; i < k; i++) for (const [u, f, q] of T) R.push([(i + u) / k, Math.max(f, q) * 1.15, 0.3]); R.push([1, R[0][1], R[0][2]]); lume(b, S, R); }); },
  canopy(b: Rig, R: number) { for (let i = 0; i < 8; i++) b.at([0, 0, 0], [0, (i + 0.5) * TAU / 8, 0], undefined, () => b.at([0, -0.01, 0], undefined, [R * 0.39 / 0.012, 1, 1], () => { const S = new Spine([[R * 0.06, 0], [R * 0.5, -0.1 * R], [R * 1.02, -0.46 * R]], 0.012, 0.008); void S; const pos: number[] = [], g: number[] = [], N = 5, pt = (u: number, v: number): V3 => { const q = R * (0.06 + v * (0.98 - 0.08 * (1 - (u * 2 - 1) ** 2))), y = -0.45 * R * v ** 1.7 + 0.03 * (1 - (u * 2 - 1) ** 2) * v; return [(u - 0.5) * 0.0235 * v, y, q]; }; for (let j = 0; j < N; j++) for (let h = 0; h < 2; h++) { const a = h / 2, c = (h + 1) / 2, v0 = j / N, v1 = (j + 1) / N, e = (u: number, v: number) => u === 0.5 ? (v > 0.99 ? 1 : 0) : 1; for (const [u, v] of [[a, v0], [a, v1], [c, v0], [c, v0], [a, v1], [c, v1]]) { pos.push(...pt(u, v)); g.push(e(u, v)); } } const G = new BufferGeometry(); G.setAttribute('position', new Float32BufferAttribute(pos, 3)); G.computeVertexNormals(); b.put(G, LINE, { soul: true, glow: k => g[k] }); })); },
  /** 琴：琴身两侧各生一片共鸣的光翼 */
  lute(b: Rig) { for (const s of [1, -1]) b.at([s * 0.14, -0.1, 0.0], [0, s * PI / 2, 0], undefined, () => { const S = new Spine([[0.02, -0.2], [0.12, -0.08], [0.17, 0.14], [0.08, 0.4]], 0.055, 0.01); lume(b, S, teeth(count(0.7), t => env(t, 0.4, 0.4, 0.8))); rune(b, S, 0.3, 0.6, 1, 0.36); }); },
};
