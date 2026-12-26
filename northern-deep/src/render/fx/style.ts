// 「水墨 + 发光」的共同笔法：每个元素都有一层墨色的底影托着亮部，白天夜里都站得住；十二元的色也只在这里定。
import * as THREE from 'three';
import { U } from '../shared';
import { ORI, type Q } from './parts';
import { TEX } from './atlas';
import type { C, Kit } from './kit';
import { line, rnd, rr, rs, sph } from './kit';
import { mul, type C3 } from './core';
import type { D } from './decals';

export const INK: C3 = [0.012, 0.014, 0.02];
/** a 主色（自发光或反照率）、b 亮芯、d 尾色 */
export const PAL: Record<string, { a: C3; b: C3; d: C3 }> = {
  thunder: { a: [0.42, 0.2, 1.7], b: [2.4, 2.2, 3.0], d: [0.16, 0.08, 0.42] },
  ice: { a: [0.2, 0.62, 1.15], b: [1.1, 1.35, 1.5], d: [0.2, 0.42, 0.62] },
  water: { a: [0.1, 0.6, 0.72], b: [0.95, 1.05, 1.05], d: [0.05, 0.25, 0.32] },
  fire: { a: [1.7, 0.2, 0.01], b: [2.6, 1.05, 0.12], d: [0.7, 0.05, 0.01] },
  wind: { a: [0.66, 0.95, 0.84], b: [1.15, 1.3, 1.2], d: [0.3, 0.55, 0.5] },
  blood: { a: [0.42, 0.014, 0.018], b: [0.85, 0.06, 0.05], d: [0.13, 0.004, 0.008] },
  ink: { a: INK, b: [0.5, 0.62, 0.7], d: [0.03, 0.035, 0.05] },
  gold: { a: [1.5, 0.66, 0.08], b: [2.6, 1.9, 0.9], d: [0.5, 0.2, 0.03] },
  spirit: { a: [0.06, 0.95, 0.75], b: [1.0, 1.7, 1.55], d: [0.05, 0.3, 0.42] },
  sound: { a: [1.1, 0.5, 0.2], b: [1.9, 1.75, 1.45], d: [0.42, 0.12, 0.08] },
  iron: { a: [0.17, 0.15, 0.14], b: [2.8, 1.25, 0.35], d: [0.06, 0.05, 0.05] },
  wood: { a: [0.16, 0.34, 0.08], b: [0.8, 0.95, 0.35], d: [0.1, 0.07, 0.04] },
};
export const pal = (c: C, e: string) => { const p = PAL[e]!; if (!c.col) return p; const m = Math.max(...p.a), t = mul(c.col, m); return { a: t, b: [t[0] * 1.2 + m * 0.5, t[1] * 1.2 + m * 0.5, t[2] * 1.2 + m * 0.5] as C3, d: mul(t, 0.25) }; };
export const toCam = (x: number, y: number, z: number): C3 => { const e = U.uCam.value, d = [e.x - x, e.y - y, e.z - z], l = Math.hypot(d[0]!, d[1]!, d[2]!) || 1; return [d[0]! / l, d[1]! / l, d[2]! / l]; };
export const P0 = (c: C): C3 => [c.x, c.y, c.z];
/** 终点：没给 to 就沿 dir 或水平右方伸出去 */
export const P1 = (c: C): C3 => c.hasTo ? [c.to.x, c.to.y, c.to.z] : c.dir.lengthSq() > 0.1 ? [c.x + c.dir.x * c.S * 3, c.y + c.dir.y * c.S * 3, c.z + c.dir.z * c.S * 3] : [c.x + c.S * 3, c.y, c.z];
export const mid = (a: C3, b: C3, k: number): C3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const dist = (a: C3, b: C3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
/** 贴水面的高度：水上贴海面，水下就用自身深度 */
export const ground = (k: Kit, c: C, x = c.x, z = c.z) => (c.under ? c.y : k.h0(x, z));
/** 墨底：往镜头反方向退一点，垫在亮部后面 */
export function inkBack(k: Kit, c: C, s: number, a = 0.6, life = 0.9, tex: number = TEX.splat, col: C3 = INK) { const d = toCam(c.x, c.y, c.z), o = s * 0.4, at = { x: c.x - d[0] * o, y: c.y - d[1] * o, z: c.z - d[2] * o }; k.emit(1, { ...at, tex: TEX.soft, s0: s * 0.7, s1: s * 1.25, ease: 0.35, life: life * 0.8, a: a * 0.75, glow: 1, c0: col, fin: 0.04, fout: 0.2 }, undefined, true); if (tex !== TEX.soft) k.emit(1, { ...at, tex, s0: s * 0.5, s1: s * 1.05, ease: 0.25, life, a, glow: 1, ero: 1, fout: 0.2, fin: 0.03, c0: col, rot: rnd() * 6.3 }, undefined, true); }
/** 一瞬的光：不用大片白，只有细芒与软晕 */
export function glint(k: Kit, x: number, y: number, z: number, s: number, c: C3, t0 = 0, life = 0.18, tex: number = TEX.glint) { c = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8]; const d = toCam(x, y, z); k.emit(1, { x: x + d[0] * s * 0.2, y: y + d[1] * s * 0.2, z: z + d[2] * s * 0.2, tex, s0: s, s1: s * 0.35, t0, life, glow: 1, occl: 0, c0: c, a: 1, fin: 0, fout: 0.1, rot: rnd() * 0.8, spin: 1.2 }, undefined, true); }
export function haze(k: Kit, x: number, y: number, z: number, s: number, c: C3, a = 0.4, life = 0.4, t0 = 0) { k.emit(1, { x, y, z, floor: k.under ? -999 : k.h0(x, z) - 0.05, tex: TEX.soft, s0: s * 0.7, s1: s, t0, life, glow: 1, occl: 0, c0: c, a, fin: 0.05, fout: 0.05 }, undefined, true); }
/** 面向镜头的圆环 */
export function halo(k: Kit, x: number, y: number, z: number, o: Partial<D>) { const d = toCam(x, y, z); return k.decal({ x, y, z, sea: false, n: d, map: 2, tex: TEX.streak, glow: 1, occl: 0, life: 0.5, ...o }); }
export const motes = (k: Kit, c: C, n: number, base: Partial<Q>, sp: number) => k.emit(n, { x: c.x, y: c.y, z: c.z, tex: TEX.soft, glow: 1, occl: 0, fin: 0.02, fout: 0.3, drag: 2.5, turb: c.S * 0.15, tf: 1.2, ...base }, (q) => { const d = sph(); const v = sp * rr(0.25, 1); q.vx = d[0] * v; q.vy = d[1] * v; q.vz = d[2] * v; q.t0 += rnd() * 0.06; });
/** 十二元的印记：墨圈先落，符后亮，停住，散去。水面附近的整体抬高，免得下半截没入水里 */
export function mark(k: Kit, c: C, glyph: number, e: string) {
  const p = pal(c, e), s = c.S * 0.62, y = c.under ? c.y : Math.max(c.y, c.sea + s * 1.45), d = toCam(c.x, y, c.z), o = s * 0.12, dark = e === 'ink' || e === 'blood' || e === 'iron' || e === 'wood', at = (n: number) => ({ x: c.x - d[0] * o * n, y: y - d[1] * o * n, z: c.z - d[2] * o * n });
  c.y = y; k.emit(1, { ...at(3), tex: TEX.soft, s0: s * 1.7, s1: s * 1.9, life: 1.9, a: 0.55, glow: 1, c0: INK, fin: 0.08, fout: 0.6 }, undefined, true);
  k.emit(1, { ...at(2), tex: TEX.enso, s0: s * 2.1, s1: s * 1.42, ease: 0.2, rot: rnd() * 6, spin: 0.25, life: 1.9, a: 0.95, ero: 1, fin: 0.03, fout: 0.55, glow: 1, c0: INK }, undefined, true);
  k.emit(1, { ...at(0), tex: glyph, s0: s * 1.7, s1: s, ease: 0.16, life: 1.75, t0: 0.08, a: 1, ero: 1, fin: 0.04, fout: 0.55, glow: 1, occl: dark ? 1 : 0.5, c0: e === 'blood' ? [0.5, 0.03, 0.025] : dark ? p.b : [p.a[0] * 1.35, p.a[1] * 1.35, p.a[2] * 1.35], c1: e === 'iron' ? [0.7, 0.14, 0.03] : undefined }, undefined, true);
  if (!dark) haze(k, c.x, y, c.z, s * 1.7, p.d, 0.55, 1.6, 0.05);
}
/** 连锁的节点：a 到 b 之间左右跳跃的 n 个点 */
export function nodes(c: C, n: number, amp = 0.28): C3[] { const a = P0(c), b = P1(c), L = dist(a, b), o: C3[] = []; for (let i = 0; i < n; i++) { const m = mid(a, b, i / (n - 1)), e = i === 0 || i === n - 1 ? 0 : (i % 2 ? 1 : -1) * L * amp * rr(0.5, 1); o.push([m[0] - ((b[2] - a[2]) / L) * e * 0.7, m[1] + e * 0.35 * (i % 2 ? 1 : 0.4), m[2] + ((b[0] - a[0]) / L) * e * 0.7]); } return o; }
/** 两点间的拱线 */
export const hop = (a: C3, b: C3, h: number, n = 9) => line(a, b, n, (t) => [0, 4 * h * t * (1 - t), 0]);
export { ORI, TEX, rr, rs, rnd, sph };
export type { THREE };
