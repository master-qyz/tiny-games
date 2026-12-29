/**
 * 四款帽子：笠、发带、冠、盔，九代轮着用，换材质与小装饰。直接按捏脸头骨的绑定坐标写(头心 (0,1.578,-.012)，头顶 1.72，面朝 +z)，挂在头骨下。
 * 戴上不穿头发：每款帽子各给一个「头发要让到哪」的函数，合并人物几何时把头发收进去(avatar.ts)。
 */
import * as THREE from 'three';
import { TAU } from '../../../../shared/math';
import type { Avatar } from '../../../../shared/avatar';
import { matOf, type Mat } from '../gear/arms';
import { Rig, cyl, ext, lathe, mix, oct, sheet, sph, tor, tube, type Blueprint, type V3 } from '../gear/mesh';
import { cloud } from '../gear/parts-kit';
import { apose } from './avatar-index';
import { HATS, type HatKind } from './hat-kinds';

const kindOf = (t: number): HatKind => HATS[Math.min(HATS.length - 1, t)];
export const hatFlags = (t: number): string[] => t < 0 ? [] : ['hat:' + kindOf(t)];

const CZ = -0.012, PI = Math.PI, lit = (c: string, k = 0.25) => mix(c, '#ffffff', k), dim = (c: string, k = 0.3) => mix(c, '#20182c', k), sm = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
/** 头发让位：把一个发丝顶点收到帽子里侧 */
export function press(kind: HatKind, p: V3): V3 {
  let [x, y, z] = p; const r = Math.hypot(x, z - CZ) || 1e-4, fit = (R: number, k = 1) => { if (r > R) { const q = 1 + (R / r - 1) * k; x *= q; z = CZ + (z - CZ) * q; } };
  if (kind === 'li') { if (y > 1.655) fit(Math.max(0.02, (1.852 - y) * 1.32), sm((y - 1.655) / 0.03)); }
  else if (kind === 'dai') { const k = 1 - sm((Math.abs(y - BAND(z)) - 0.02) / 0.035), e = Math.hypot(x / 0.147, (z - CZ) / (z > CZ ? 0.146 : 0.153)); if (e > 1 && k > 0) { const q = 1 + (1 / e - 1) * k; x *= q; z = CZ + (z - CZ) * q; } }
  else if (kind === 'guan') { const k = 1 - sm((r - 0.075) / 0.03); if (y > 1.752 && k > 0) y += (1.752 - y) * k; }
  else { const k = sm((y - 1.585) / 0.04), h = Math.max(0, y - 1.62) / 0.158, R = Math.sqrt(Math.max(0.02, 1 - h * h)), e = Math.hypot(x / 0.143, (z - CZ) / 0.15) / R; if (y > 1.772) y = 1.772; if (e > 1 && k > 0) { const q = 1 + (1 / e - 1) * k; x *= q; z = CZ + (z - CZ) * q; } }
  return [x, y, z];
}
/** 发带走的高度：额前高、脑后低 */
const BAND = (z: number) => 1.648 + (z - CZ) * 0.14;

const FRAME: Record<HatKind, (b: Rig, M: Mat, t: number) => void> = {
  // 笠：宽檐，竹篾一圈圈；檐口一道包边，脑后两条系带
  li(b, M, t) {
    const n = 14, prof: [number, number][] = [[0.3, 1.652], [0.262, 1.678], [0.2, 1.716], [0.13, 1.768], [0.066, 1.822], [0.014, 1.86]], c = t ? [M.metal, mix(M.metal, M.edge, 0.25), M.metal] : ['#c9a262', '#dcbd80', '#b88d4e'], at: V3 = [0, 0, CZ];
    b.put(lathe(prof, n), c, { p: at, flat: true, glow: M.glow * 0.4 }); b.put(lathe([[0.012, 1.85], [0.12, 1.752], [0.19, 1.708], [0.285, 1.65]], n), dim(c[0], 0.42), { p: at, flat: true });
    for (const [r, y] of [prof[0], prof[2], prof[3]]) b.put(tor(r, r > 0.25 ? 0.009 : 0.005, 4, n), r > 0.25 ? [M.trim, lit(M.trim)] : dim(c[2], 0.12), { p: [0, y + 0.002, CZ], r: [PI / 2, 0, PI / n] });
    b.put(lathe([[0.03, 1.84], [0.034, 1.852], [0.012, 1.878], [0, 1.882]], 8), [M.trim, lit(M.trim)], { p: at }); b.put(lathe([[0.132, 1.7], [0.138, 1.674], [0.13, 1.655]], 16), M.cord, { p: at });
    for (const s of [-1, 1]) b.put(sheet((u, v) => [s * (0.05 + v * 0.03) + (u - 0.5) * 0.028, 1.665 - v * 0.24, -0.165 - Math.sin(v * 2.2) * 0.03], 1, 5), [M.cord, dim(M.cord, 0.2)], { sway: 0.004 });
    if (t) for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + PI / 4; b.at([Math.sin(a) * 0.236, 1.703, CZ + Math.cos(a) * 0.236], [0, a, 0], undefined, () => b.put(ext(cloud(0.05, 0.045), 0.008, 0.002), [M.trim, lit(M.trim, 0.4)], { r: [-0.95, 0, 0] })); }
  },
  // 发带：一道织带绕额，正中一片额饰，脑后打结垂两条
  dai(b, M, t) {
    const ring = (o: number, h: number, c: string[], glow = 0) => b.put(sheet((u, v) => { const a = u * TAU, z = CZ + Math.cos(a) * (Math.cos(a) > 0 ? 0.151 : 0.158) * (1 + o), x = Math.sin(a) * 0.152 * (1 + o); return [x, BAND(z) + (v - 0.5) * h, z]; }, 28, 2), c, { glow });
    ring(0.008, 0.036, [M.cord, lit(M.cord, 0.15), M.cord]); ring(0.03, 0.01, [M.trim, lit(M.trim)], M.glow);
    b.at([0, BAND(0.146) + 0.004, 0.148], [-0.16, 0, 0], undefined, () => { b.put(ext(cloud(t > 4 ? 0.1 : 0.078, t > 4 ? 0.066 : 0.05), 0.012, 0.004), [dim(M.metal, 0.1), M.metal, M.edge], { glow: M.glow }); b.put(oct(0.012, 0.017, 0.009), [M.gem, lit(M.gem, 0.5)], { p: [0, 0.002, 0.011], glow: 0.5 }); });
    if (t > 4) for (const s of [-1, 1]) { b.at([s * 0.104, BAND(0.098) + 0.012, 0.102], [0, s * 0.86, 0], undefined, () => { b.put(ext([[-0.034, -0.012], [0.03, -0.014], [0.062 * s + 0.0, 0.05], [0, 0.018]], 0.008, 0.002), [M.trim, M.edge], { glow: M.glow }); }); b.put(oct(0.007, 0.013, 0.006), [M.gem, '#ffffff'], { p: [s * 0.124, BAND(0.08) + 0.002, 0.088], glow: 0.6 }); }
    b.put(sph(0.022, 0.018, 0.014, 8, 6), [M.cord, lit(M.cord)], { p: [0, BAND(-0.17), -0.176] }); for (const s of [-1, 1]) b.put(sheet((u, v) => [s * (0.012 + v * 0.045) + (u - 0.5) * 0.03, BAND(-0.17) - v * 0.26, -0.178 - Math.sin(v * 2.4) * 0.04], 1, 6), [M.cord, lit(M.cord, 0.1), M.trim], { sway: 0.007 });
  },
  // 冠：扣在顶心的小冠，两侧起翼，横插一支簪
  guan(b, M, t) {
    const y = 1.742, z = CZ - 0.004; b.put(lathe([[0.07, y - 0.012], [0.078, y], [0.074, y + 0.018], [0.062, y + 0.03]], 12), [M.trim, lit(M.trim, 0.3)], { p: [0, 0, z] });
    b.put(sheet((u, v) => { const a = u * TAU, pk = 1 + 0.55 * Math.max(0, Math.cos(a)) ** 3, r = 0.066 + v * 0.012; return [Math.sin(a) * r, y + 0.016 + v * 0.068 * pk, z + Math.cos(a) * r]; }, 14, 3), [M.metal, lit(M.metal, 0.12), M.edge], { flat: true, glow: M.glow }); b.put(sph(0.05, 0.04, 0.05, 9, 6), [dim(M.cord), M.cord], { p: [0, y + 0.03, z] });
    for (const s of [-1, 1]) { b.at([s * 0.07, y + 0.02, z], [0, s * PI / 2 + PI / 2, 0], undefined, () => b.put(ext([[-0.01, -0.012], [0.03, -0.004], [0.086, 0.052], [0.05, 0.05], [0.066, 0.094], [0.02, 0.056], [-0.012, 0.03]].map(([px, py]) => [px * (s > 0 ? -1 : 1) * -1, py] as [number, number]), 0.01, 0.003), [M.metal, M.trim, M.edge], { glow: M.glow })); }
    b.put(cyl(0.005, 0.005, 0.23, 6), [M.trim, lit(M.trim)], { p: [-0.115, y + 0.034, z], r: [0, 0, -PI / 2] }); for (const s of [-1, 1]) b.put(oct(0.012, 0.018, 0.012), [M.gem, lit(M.gem, 0.5)], { p: [s * 0.12, y + 0.034, z], glow: 0.45 });
    b.at([0, y + 0.05, z + 0.082], [-0.1, 0, 0], undefined, () => { b.put(ext(cloud(0.045, 0.05), 0.01, 0.003), [M.trim, lit(M.trim, 0.4)]); b.put(oct(0.01, 0.015, 0.008), [M.gem, lit(M.gem, 0.6)], { p: [0, 0.002, 0.009], glow: 0.6 }); });
    if (t > 4) for (const s of [-1, 1]) b.put(sheet((u, v) => [s * (0.05 + v * 0.02) + (u - 0.5) * 0.02, y - v * 0.2, z - 0.1 - Math.sin(v * 1.7) * 0.075], 1, 6), [M.cord, lit(M.cord, 0.2)], { sway: 0.005 });
  },
  // 盔：圆顶、额檐、护颈，顶上一缕缨；混沌代两侧起角
  kui(b, M, t) {
    const at: V3 = [0, 0, CZ], n = 16, el = (r: number, y: number, a: number): V3 => [Math.sin(a) * r * 0.96, y, CZ + Math.cos(a) * r * 1.0];
    const rim = (a: number) => 1.622 + 0.034 * Math.max(0, Math.cos(a)) ** 2 + 0.004 * Math.cos(a);
    b.put(sheet((u, v) => { const a = u * TAU, y0 = rim(a), h = y0 + (1.793 - y0) * v, k = Math.max(0, h - 1.62) / 0.175; return el(0.168 * Math.sqrt(Math.max(0, 1 - k ** 2.3)) + 0.002, h, a); }, n, 6), [dim(M.metal, 0.12), M.metal, lit(M.metal, 0.2)], { flat: true, glow: M.glow * 0.5 });
    b.put(sheet((u, v) => { const a = u * TAU; return el(0.171 + v * 0.004, rim(a) - 0.008 + v * 0.026, a); }, 24, 1), [M.trim, lit(M.trim)]);
    for (const a of [0, PI / 2, -PI / 2, PI]) b.put(tube([0, 0.25, 0.5, 0.75, 0.96].map(v => { const y0 = rim(a) + 0.02, h = y0 + (1.8 - y0) * v, k = Math.max(0, h - 1.62) / 0.178; return el(0.172 * Math.sqrt(Math.max(0, 1 - k ** 2.3)) + 0.002, h, a); }), 0.0075, 4, 8), [M.trim, lit(M.trim)]);
    // 护颈三叠与两颊
    for (let i = 0; i < 2; i++) b.put(sheet((u, v) => { const a = PI + (u - 0.5) * 2.9, r = 0.17 + i * 0.012 + v * 0.02; return el(r, 1.624 - i * 0.034 - v * 0.05, a); }, 8, 1), [M.metal, lit(M.metal, 0.1), M.trim], { flat: true });
    for (const s of [-1, 1]) b.put(sheet((u, v) => el(0.168 - v * 0.016, 1.63 - v * (0.105 - 0.03 * u), s * (1.02 + u * 0.55 + v * 0.05)), 2, 3), [M.metal, M.edge, M.trim], { flat: true });
    b.at([0, rim(0) + 0.03, CZ + 0.17], [-0.18, 0, 0], undefined, () => { b.put(ext(cloud(0.082, 0.07), 0.013, 0.004), [dim(M.trim, 0.1), M.trim, lit(M.trim, 0.4)]); b.put(oct(0.012, 0.019, 0.01), [M.gem, lit(M.gem, 0.5)], { p: [0, 0.004, 0.012], glow: 0.5 }); });
    b.put(lathe([[0.026, 1.786], [0.03, 1.8], [0.014, 1.822], [0.01, 1.84]], 8), [M.trim, lit(M.trim)], { p: at }); for (let i = 0; i < 7; i++) { const a = PI + (i - 3) * 0.3; b.put(sheet((u, v) => { const o = 0.012 + v * 0.17; return [Math.sin(a) * o + (u - 0.5) * 0.026 * (1 - v * 0.6), 1.838 + Math.sin(v * 2.5) * 0.05 - v * v * 0.13, CZ + Math.cos(a) * o]; }, 1, 5), i % 2 ? [M.cord, dim(M.cord, 0.2)] : [lit(M.cord, 0.2), M.cord], { sway: 0.006 }); }
    if (t >= 6) for (const s of [-1, 1]) b.put(tube([[s * 0.14, 1.7, CZ + 0.05], [s * 0.2, 1.735, CZ + 0.07], [s * (t > 7 ? 0.235 : 0.215), t > 7 ? 1.82 : 1.785, CZ + 0.04], [s * (t > 7 ? 0.2 : 0.2), t > 7 ? 1.905 : 1.83, CZ - 0.01]], k => 0.02 * (1 - k * 0.92) + 0.001, 6, 9), t > 7 ? [M.metal, M.gem, M.edge] : [M.metal, M.edge], { glow: t > 7 ? 0.3 : M.glow });
  },
};
const cache = new Map<number, Blueprint>(), HEAD = new THREE.Matrix4().fromArray([...apose.head, 0, 0, 0, 1]).transpose().invert();
/** 某一代的帽子：几何(共享、常驻)与它在头骨下的位置 */
export function hatOf(tier: number, _a: Avatar): { bp: Blueprint; at: THREE.Matrix4 } {
  let bp = cache.get(tier); if (!bp) { const b = new Rig(); FRAME[kindOf(tier)](b, matOf(tier), tier); cache.set(tier, bp = b.build()); } return { bp, at: HEAD };
}
