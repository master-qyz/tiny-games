// 港口的加料：风暴站的风机、电门、道旗、看台、地面大闪电，云上站的彩虹门与大风车花。都是一眼能认的大件，补前景与天际线的空。
import { mul3, type C3, type V3 } from './geo';
import { at, decal, glow, mover, tubeN, type Kit } from './kit-house';
import type { Folk } from './npc-crowd';
import { always, flagpole, INK, M, night, TAU, WHITE, YEL } from './kit-props';

/** 三叶风机：白塔黄尖，机舱一圈灯。R 是叶长，叶尖离地要留 3 米以上 */
export function turbine(K: Kit, h: number, R: number, c: C3, o: { spd?: number; yaw?: number } = {}) {
  const { g, S } = K; g.pen(S.base, M.CONC); g.lathe([[1.7, -1.2], [1.5, 0.5], [0.9, 0.5]], 14); g.pen(WHITE, M.PAINT, { jit: 0 }); g.lathe([[0.72, 0.4], [0.34, h]], 14); for (const [a, b] of [[0.2, 0.26], [0.32, 0.36]] as const) { g.pen(c, M.PAINT, { jit: 0 }); g.lathe([[0.74 - 0.38 * a, h * a], [0.74 - 0.38 * b, h * b]], 14); }
  at(K, 0, h, 0, o.yaw ?? 0, () => {
    g.pen(WHITE, M.PAINT); g.rbox(0, -0.1, -0.5, 1.15, 1.1, 2.9, 0.4, { seg: 2, bottom: true }); g.pen(c, M.PAINT); g.box(0, 0.98, -1.2, 0.12, 0.7, 1.1, 63); g.pen([1, 0.16, 0.1], M.NEON, { glow: always(5), z: 0.2 }); g.at(0, 1.7, -1.4, 0, () => g.lathe([[0.12, 0], [0.12, 0.16], [0, 0.24]], 7)); g.lamp(0, 1.8, -1.4, [1, 0.16, 0.08], 0.5, 5, 0.9);
    const ph = K.R.next() * TAU, w = o.spd ?? 1.5; mover(K, [0, 0.45, 1.15], (k) => { const q = k.g; q.pen(c, M.PAINT, { jit: 0 }); q.push(); q.rotX(Math.PI / 2); q.lathe([[0.52, -0.25], [0.5, 0.25], [0.3, 0.6], [0, 0.72]], 12); q.pop();
      for (let i = 0; i < 3; i++) { q.push(); q.rotZ((i / 3) * TAU); /* 叶片：根粗尖细、带一点扭角，正反两面 */ const F = (a: number, b: number) => { for (const f of [1, -1]) q.grid(2, 3, (u, v) => { const t = a + (b - a) * v, x = (u - 0.5) * (0.82 * (1 - t) ** 0.7 + 0.16) * 1.35; return [x * f, 0.4 + t * (R - 0.4), (u === 0.5 ? f * (0.2 * (1 - t) + 0.03) : 0) - x * f * (0.5 * (1 - t) + 0.05)]; }, { su: 1, sv: 3 }); }; q.pen(WHITE, M.PAINT, { jit: 0 }); F(0, 0.72); q.pen(c, M.PAINT, { jit: 0 }); F(0.72, 1); q.pop(); }
    }, (m, t) => { m.rotation.z = ph - t * w; }); });
}
/** 电门：一串霓虹拱架，从广场一路罩到台阶口 */
export function hoops(K: Kit, a: V3, b: V3, n: number, w: number, h: number, cs: C3[]) {
  const { g } = K, dx = b[0] - a[0], dz = b[2] - a[2], ry = Math.atan2(dx, dz); for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0; at(K, a[0] + dx * t, a[1] + (b[1] - a[1]) * t, a[2] + dz * t, ry, () => {
    const p = (r: number, z: number): V3[] => [[-w / 2 + r, 0, z], [-w / 2 + r, h * 0.62, z], [-w * 0.3, h - r, z], [w * 0.3, h - r, z], [w / 2 - r, h * 0.62, z], [w / 2 - r, 0, z]]; const q = p(0, 0); g.pen(mul3(cs[i % cs.length]!, 0.5), M.PAINT, { jit: 0 }); for (let j = 0; j < 5; j++) g.beam(q[j]!, q[j + 1]!, 0.34, 0.42, false); for (const s of [1, -1]) tubeN(K, p(0.02, s * 0.25), cs[i % cs.length]!, { r: 0.06, glow: always(4.5), z: 0.2 + (i % 4) * 0.25 });
    g.pen(YEL, M.HAZ, { jit: 0 }); for (const s of [1, -1]) g.rbox((s * w) / 2, 0, 0, 0.8, 0.7, 0.9, 0.08, { seg: 1 }); if (i === (n >> 1)) glow(K, 0, h * 0.8, 0, w * 1.8, cs[0]!, 1.6, 2, 1.2); }); }
}
/** 一排竖长道旗，跟着风抖 */
export function feathers(K: Kit, a: V3, b: V3, n: number, h: number, ry: number) { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0; flagpole(K, a[0] + (b[0] - a[0]) * t, a[1], a[2] + (b[2] - a[2]) * t, h, i, { long: true, w: h * 0.5, ry }); } }
/** 地上刷的大闪电，尖头朝海 */
export function boltPaint(K: Kit, x: number, z: number, s: number, ry: number, c: C3, rim: C3) {
  const P: [number, number][] = [[0.24, -1], [-0.62, 0.12], [-0.06, 0.12], [-0.3, 1], [0.62, -0.22], [0.06, -0.22]]; at(K, x, 0, z, ry, () => { for (const [k, y, q] of [[1.24, 0.135, rim], [1, 0.15, c]] as const) { K.g.pen(q, M.PAINT, { jit: 0 }); const v = P.map(([u, w]): V3 => [u * s * k, y, w * s * (k - (k - 1) * 0.55)]); for (const t of [[0, 1, 2], [0, 2, 5], [2, 3, 4], [2, 4, 5]] as const) { const [a, b, d] = t.map((i) => v[i]!) as [V3, V3, V3], up = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) > 0; K.g.poly(up ? [a, b, d] : [a, d, b]); } } });
}
/** 追风看台：彩色台阶加斜雨棚 */
export function stand(K: Kit, w: number, rows: number, cs: C3[], roofC: C3): Folk[] {
  const { g } = K; for (let i = 0; i < rows; i++) { g.pen(cs[i % cs.length]!, M.PAINT, { jit: 0.02 }); g.box(0, 0, -i * 0.95, w, 0.55 + i * 0.55, 0.95, 63); g.pen(WHITE, M.PAINT, { jit: 0 }); g.box(0, 0.55 + i * 0.55, -i * 0.95 + 0.43, w, 0.05, 0.1, 63); }
  const D = rows * 0.95, H = rows * 0.55 + 3.1; for (const s of [1, 0, -1]) { g.pen(INK, M.PAINT, { jit: 0 }); g.beam([s * w * 0.48, 0, -D], [s * w * 0.48, H + 0.5, -D], 0.2, 0.2, false); g.beam([s * w * 0.48, H + 0.4, -D], [s * w * 0.48, H - 0.5, 0.9], 0.16, 0.2, false); }
  g.pen(roofC, M.SEAM, { jit: 0 }); const a: V3 = [-w * 0.53, H - 0.44, 1.2], b: V3 = [w * 0.53, H - 0.44, 1.2], c: V3 = [w * 0.53, H + 0.6, -D - 0.4], d: V3 = [-w * 0.53, H + 0.6, -D - 0.4]; g.sheet(a, b, c, d, 1.8); g.pen(WHITE, M.PAINT); const dn = (p: V3): V3 => [p[0], p[1] - 0.12, p[2]]; g.poly([dn(b), dn(a), dn(d), dn(c)]); g.pen(YEL, M.HAZ, { jit: 0 }); g.box(0, H - 0.72, 1.24, w * 1.07, 0.42, 0.1, 63);
  tubeN(K, [[-w * 0.5, H - 0.62, 1.0], [w * 0.5, H - 0.62, 1.0]], [1, 0.92, 0.25], { r: 0.05, glow: night(7), z: 0.5 }); decal(K, 'icon:bolt:c', 0, H - 1.6, -D + 0.12, 1.6, 1.6, { glow: night(3) }); glow(K, 0, H - 1, 0.6, w, [1, 0.86, 0.4], 1.4, 0, 1);
  return Array.from({ length: K.low ? 3 : 7 }, (_, i) => { const r = i % rows; return { p: [(((i * 0.618) % 1) - 0.5) * w * 0.86, 0.55 + r * 0.55, -r * 0.95 - 0.05] as V3, ry: (i % 3 - 1) * 0.2, dance: i % 2 === 0 }; });
}
/** 彩虹门：几道同心的粗拱，骑在栈桥根上；最里一道夜里发光 */
export function rainbow(K: Kit, r: number, cs: C3[], d = 1.1) {
  const { g } = K, w = 0.52, n = K.low ? 12 : 22; cs.forEach((c, i) => { const a = r - i * w, z = d / 2 - i * 0.05, P = (t: number, q: number, zz: number): V3 => [Math.cos(Math.PI * (1 - t)) * q, Math.sin(Math.PI * (1 - t)) * q, zz]; g.pen(c, M.PAINT, { jit: 0, glow: night(0.6) });
    g.grid(n, 1, (u, v) => P(u, a - w * (1 - v), z), { su: a * 3, sv: w }); g.grid(n, 1, (u, v) => P(1 - u, a - w * (1 - v), -z), { su: a * 3, sv: w }); if (i === 0) g.grid(n, 1, (u, v) => P(u, a, z - d * v), { su: a * 3, sv: d }); if (i === cs.length - 1) g.grid(n, 1, (u, v) => P(1 - u, a - w, z - d * v), { su: a * 3, sv: d }); });
  const q = r - cs.length * w - 0.02; for (const z of [d / 2, -d / 2]) tubeN(K, Array.from({ length: 17 }, (_, i) => [-Math.cos((i / 16) * Math.PI) * q, Math.sin((i / 16) * Math.PI) * q, z] as V3), [1, 0.93, 0.8], { r: 0.07, glow: night(7), z: 0.5 }); for (const s of [1, -1]) { g.pen(WHITE, M.PAINT, { jit: 0 }); for (const [x, y, z, k] of [[0, 0.1, 0, 1.5], [0.9, -0.1, 0.5, 1.05], [-0.9, -0.1, 0.3, 1], [0.2, 0, -0.9, 1.1]] as const) g.rock(s * (r - cs.length * w * 0.5) + x, y, z, k, k * 0.72, k, { d: 2, cuts: 0, rough: 0, flat: 0 }); } glow(K, 0, r * 0.7, 0, r * 2, [1, 0.8, 0.7], 1.2, 0, 1);
}
/** 大风车花：糖果色花瓣，慢慢转 */
export function pinwheel(K: Kit, h: number, r: number, cs: C3[], spd = 0.8) {
  const { g } = K; g.pen(WHITE, M.PAINT, { jit: 0 }); g.lathe([[0.5, -3], [0.36, 0.2], [0.16, h]], 10); const ph = K.R.next() * TAU; mover(K, [0, h, 0.3], (k) => { const q = k.g, n = 6; for (let i = 0; i < n; i++) { q.push(); q.rotZ((i / n) * TAU); for (const f of [1, -1]) { q.pen(cs[i % cs.length]!, M.PAINT, { jit: 0, glow: night(0.8) }); q.grid(6, 5, (u, v) => { const t = v, b = Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.08)) * r * 0.3; return [(u - 0.5) * 2 * b * f, 0.25 + t * (r - 0.25), f * 0.03 + Math.sin(u * Math.PI) * (f > 0 ? 0.22 : -0.02) * r * 0.25 + (u - 0.5) * f * b * 0.5]; }, { su: 1, sv: 2 }); } q.pop(); } q.pen(YEL, M.PAINT, { jit: 0, glow: night(1.5) }); q.rock(0, 0, 0.2, r * 0.17, r * 0.17, r * 0.14, { d: 2, cuts: 0, rough: 0, flat: 0 }); }, (m, t) => { m.rotation.z = ph - t * spd; });
}
