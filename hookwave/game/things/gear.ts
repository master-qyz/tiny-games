// 收鱼船架子上那四样（粗线、金线轮、大红马达、网兜），换下来的旧家伙，接旧家伙的桶；还有竿、漂、拖鞋、渔具箱。
// 挂着的几样，原点都在挂钩上，身子往下垂：单独一样摆到架子的钩子上，正好盖住架子上那样。
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smooth } from '../../src/core/math';
import type { Gear } from '../sea1';
import { Pen, hex, paint, type C3, type V3 } from '../set-pen';
import { glb } from '../who/glb';
import { coat, group, lamp, mesh, piece, type Item } from './bits';
import { ON } from './spots';

export type Good = 'line' | 'reel' | 'motor' | 'net'; export const GOODS: readonly Good[] = ['line', 'reel', 'motor', 'net']; const PRICE = ['40', '120', '200', '300'];
const sq = (v: number) => v * v;

/** 亮面的颜料：铜、漆、上了油的木头 */
let shine: THREE.Material | null = null; export const gloss = () => (shine ??= paint({ react: 0.3, rough: 0.4 }));

/** 一圈拧着劲的绳：沿圈走，斜着一道道深色 */
const ply = (p: Pen, R: number, r: number, y: number, z: number, n: number, a: C3, b: C3, twist: number) => { p.push(); p.move(0, y, z); p.grid(n, 6, (u, v) => { const q = u * TAU, w = v * TAU, k = R + Math.cos(w) * r; return [Math.cos(q) * k, Math.sin(q) * k, Math.sin(w) * r]; }, { m: (u, v) => { const t = (u * twist + v) % 1; p.c = t < 0.26 ? b : a; } }); p.pop(); };
const DRAW: Record<string, (p: Pen) => void> = {
  /** 旧线：细细一小卷，发黄，散着两根毛头 */
  line0(p) { const a = hex('#c9b98e'), b = hex('#9b8a63'); p.jit = 0; for (let i = 0; i < 3; i++) ply(p, 0.082 + i * 0.016, 0.0095, -0.19, i % 2 ? 0.01 : -0.006, 26, a, b, 12); p.ink('#8a7a56'); p.tube([[0, 0, 0], [0.004, -0.05, 0], [0, -0.1, 0]], [0.005, 0.005, 0.005], 4); p.ink('#c9b98e'); p.tube([[0.1, -0.25, 0], [0.13, -0.29, -0.01], [0.1, -0.34, -0.02], [0.14, -0.38, 0]], [0.006, 0.006, 0.005, 0.003], 4); p.tube([[-0.08, -0.27, 0], [-0.1, -0.32, 0.02], [-0.06, -0.36, 0.01]], [0.006, 0.005, 0.003], 4); },
  /** 旧线轮：木头的，掉了漆，缺一颗把手 */
  reel0(p) { p.ink('#7a6a52'); p.tube([[0, 0, 0], [0, -0.07, 0]], [0.005, 0.005], 4); p.push(); p.move(0, -0.17, 0); p.push(); p.rotZ(Math.PI / 2); p.ink('#b9ab86'); p.lathe([[0.062, -0.05], [0.062, 0.05]], 14); for (const s of [1, -1]) { p.ink('#8a6440', 0, 0.1); p.lathe([[0.06, s * 0.046], [0.105, s * 0.046], [0.105, s * 0.072], [0.03, s * 0.076], [0, s * 0.076]], 16); p.ink('#a4552c'); p.ball(0.05, s * 0.076, 0.02, 0.02, 0.006, 0.026); } p.pop(); p.ink('#6c5a44'); p.rbox(0, -0.125, 0, 0.05, 0.022, 0.17, 0.01, { seg: 1, bottom: true }); p.ink('#9a5a34'); p.beam([0.08, 0.03, 0], [0.084, -0.085, -0.02], 0.012, 0.022); p.pop(); },
};
/** 各样在模型 gear 里叫什么、挂在架子上缩到多大、拎到跟前放到多大。都只在 set 里乘，s 写几还是几 */
const WARE: Record<string, [part: string, hung: number, near: number]> = { line1: ['ThickLine', 0.5, 0.8], reel1: ['GoldReel', 0.54, 0.86], motor1: ['BigMotor', 0.34, 0.74], net1: ['SideNet', 0.48, 0.8] };
/** 新家伙，单独一样。原点在挂钩上、往下垂，刚露面跟架子上挂着的那只一样大，接着长到拎在手里看得清的大小 */
export const ware = (k: keyof typeof WARE) => (): Item => { const [part, hung, near] = WARE[k]!, g = piece('gear', part), o = group(g.root); let t = 0; return { o, len: 0.5, beam: 0.5, off() { t = 0; }, set(_, f) { g.root.scale.setScalar(lerp(hung, near, smooth(0, 0.4, (t += f.dt)))); } }; };
/** 换下来的旧家伙 */
export const worn = (k: string) => (): Item => { const p = new Pen(21); DRAW[k]!(p); return { o: group(mesh(p, gloss())), len: 0.5, beam: 0.5 }; };
export function motor0(): Item { const g = piece('gear', 'OldMotor'); g.root.scale.setScalar(0.72); g.root.position.y = -0.5; return { o: group(g.root), len: 0.5, beam: 0.5 }; }

/** 数字牌只用得着 0 1 2 3 4：一笔一笔画，不贴图 */
const NUM: Record<string, [number, number][]> = { '0': [[0.5, 1], [0.12, 0.82], [0.06, 0.5], [0.12, 0.18], [0.5, 0], [0.88, 0.18], [0.94, 0.5], [0.88, 0.82], [0.5, 1]], '1': [[0.2, 0.78], [0.55, 1], [0.55, 0]], '2': [[0.08, 0.78], [0.3, 0.98], [0.7, 0.98], [0.9, 0.74], [0.75, 0.45], [0.06, 0.02], [0.94, 0.02]], '3': [[0.1, 0.92], [0.55, 1], [0.88, 0.78], [0.5, 0.54], [0.92, 0.28], [0.55, 0], [0.08, 0.1]], '4': [[0.72, 0], [0.72, 1], [0.06, 0.3], [0.96, 0.3]] };
function digits(p: Pen, s: string, x: number, y: number, z: number, h: number) { const w = h * 0.6, g = h * 0.2, W = s.length * w + (s.length - 1) * g; for (let i = 0; i < s.length; i++) { const P = NUM[s[i]!]!, x0 = x + W / 2 - i * (w + g), q = P.map(([a, b]) => [x0 - a * w, y + (b - 0.5) * h, z] as V3); p.tube(q, q.map(() => h * 0.085), 4); } }
/** 架子：木板、横杆、铁钩、空价牌都是收鱼船模型自己带的，这儿只管钩子上那四样和牌子上的数字。n 是亮着哪样；买走了的、正单独摆出来的，钩子上就空着 */
export function rack(gone: (i: number) => boolean): () => Item { return () => {
  const p = new Pen(22), o = group(); p.ink('#2b3140'); GOODS.forEach((w, i) => digits(p, PRICE[i]!, ON.rack[`${w}1`][0], 0.871, 0.05, 0.075)); const tags = mesh(p, coat(), false); o.add(tags);
  const hung = GOODS.map((w, i) => { const [part, size] = WARE[`${w}1`]!, g = piece('gear', part), l = lamp(), at = ON.rack[`${w}1`]; g.root.position.set(at[0], at[1], at[2]); g.root.scale.setScalar(size); o.add(g.root); void g.ready.then(() => l.wear(g)); return { q: g.root, lit: l.lit, i }; });
  return { o, len: 1.3, beam: 0.3, set(q, f) { const on = q.n; for (const { q: m, lit, i } of hung) { m.visible = !gone(i); const me = on === i; lit.value = damp(lit.value, on < 0 ? 1 : me ? 1.25 : 0.42, 7, f.dt); m.rotation.z = Math.sin(f.t * (me ? 2.4 : 1.1) + i * 1.9) * (me ? 0.075 : 0.014); } } };
}; }

/** 接旧家伙的铁皮桶，里头已经有几样破烂 */
export function bin(): Item { const p = new Pen(23); p.scale(0.8); p.ink('#8fa3ae', 0, 0); p.lathe([[0.17, 0.0], [0.235, 0.46], [0.25, 0.47], [0.25, 0.49], [0.225, 0.49], [0.165, 0.06], [0, 0.06]], 18); p.ink('#6f838f'); for (const y of [0.14, 0.33]) p.lathe([[0.172 + y * 0.141, y - 0.014], [0.186 + y * 0.141, y], [0.172 + y * 0.141, y + 0.014]], 18); p.ink('#39424f'); { const P: V3[] = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [Math.cos(a) * 0.25, 0.46 - Math.sin(a) * 0.14, -Math.sin(a) * 0.27]; }); p.tube(P, P.map(() => 0.008), 5); } p.ink('#b07a46', 0, 0.1); p.tube([[-0.05, 0.1, 0.05], [0.08, 0.62, 0.02]], [0.02, 0.016], 6, { cap: true }); p.ink('#c9b98e'); p.push(); p.move(0.03, 0.4, -0.05); p.rotX(1.1); p.torus(0, 0, 0, 0.1, 0.02, 14, 5); p.pop(); p.ink('#9a5a34'); p.ball(-0.09, 0.38, 0.06, 0.08, 0.07, 0.08); return { o: group(mesh(p)), len: 0.5, beam: 0.5 }; }

/** 光一根黄竿：躺着、漂着。竿把在原点，竿尖朝 -z */
export function rod(): Item { const p = new Pen(24), L = 3.1, at = (t: number): V3 => [0, 0.05 * sq(t) * 2, 0.35 - L * t], n = 12; p.ink('#ffc928', 0, 0); p.tube(Array.from({ length: n + 1 }, (_, i) => at(0.16 + (0.84 * i) / n)), Array.from({ length: n + 1 }, (_, i) => 0.024 - 0.018 * (i / n)), 7, { cap: true }); p.ink('#3a2c22'); p.tube([at(0), at(0.1), at(0.17)], [0.03, 0.034, 0.028], 8, { cap: true }); p.ink('#e8432e'); for (const t of [0.175, 0.4, 0.62, 0.82]) p.tube([at(t), at(t + 0.008)], [0.03 - 0.021 * t, 0.03 - 0.021 * t], 7, { cap: true }); p.ink('#39424f'); for (const t of [0.4, 0.62, 0.82, 0.99]) { const o = at(t); p.torus(o[0], o[1] - 0.03, o[2], 0.022, 0.004, 9, 4); } p.ink('#8a6440'); p.push(); p.move(0, -0.06, -0.06); p.rotZ(Math.PI / 2); p.lathe([[0, -0.04], [0.06, -0.04], [0.062, 0.04], [0, 0.04]], 12); p.pop(); return { o: group(mesh(p, gloss())), len: 2, beam: 0.4 }; }

/** 黄漂：上半截黄、下半截白，一根红尖。原点在吃水线上 */
export function bobber(): Item { const p = new Pen(25); p.ink('#fbf7ea', 0, 0); p.lathe([[0, -0.13], [0.05, -0.105], [0.078, -0.05], [0.083, 0]], 14); p.ink('#ffc61a'); p.lathe([[0.083, 0], [0.078, 0.05], [0.05, 0.1], [0.018, 0.125]], 14); p.ink('#2b3140'); p.lathe([[0.0845, -0.008], [0.0845, 0.008]], 14); p.ink('#e8432e'); p.tube([[0, 0.12, 0], [0, 0.26, 0]], [0.014, 0.01], 7, { cap: true }); p.ball(0, 0.265, 0, 0.018); p.ink('#39424f'); p.tube([[0, -0.12, 0], [0, -0.2, 0]], [0.007, 0.005], 5, { cap: true }); return { o: group(mesh(p, gloss())), len: 0.4, beam: 0.4 }; }

/** 红拖鞋：纯红，一条宽带子。鞋尖朝 -z，鞋底在 y=0 */
function slip(p: Pen, s: number) { p.push(); p.scale(s); const c = '#ea1620', out = (t: number) => { const a = t * TAU, z = -Math.cos(a) * 0.15, k = z < 0 ? 0.06 : 0.06 - 0.012 * (z / 0.15); return [Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.62 * k, z] as const; }, n = 22; p.jit = 0;
  const lift = (z: number) => 0.012 * sq(Math.max(0, -z / 0.15)) * 1.6; for (const [y0, y1, k0, k1, q] of [[0, 0.018, 0.96, 1, '#b50e18'], [0.018, 0.034, 1, 0.97, c]] as const) { p.ink(q); p.grid(n, 1, (u, v) => { const o = out(u), k = v ? k1 : k0; return [o[0] * k, (v ? y1 : y0) + lift(o[1]), o[1] * k]; }, { two: true }); }
  const top = (y: number, k: number, q: string, up: boolean) => { p.ink(q); const P = Array.from({ length: n }, (_, i) => { const o = out(i / n); return [o[0] * k, y + lift(o[1]), o[1] * k] as V3; }); p.poly(up ? P.reverse() : P); }; top(0.034, 0.97, c, true); top(0, 0.96, '#9c0a14', false); top(0.0352, 0.78, '#f23a3e', true);
  p.ink(c); p.grid(10, 3, (u, v) => { const a = (u - 0.5) * 2, z = -0.085 + v * 0.085, w = 0.062 + 0.004 * v; return [Math.sin(a * 1.57) * w, 0.022 + Math.cos(a * 1.57) * (0.056 + 0.006 * v), z]; }, { two: true }); p.ink('#b50e18'); for (const v of [0, 1]) p.tube(Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * 2, w = 0.063 + 0.004 * v; return [Math.sin(a * 1.57) * w, 0.022 + Math.cos(a * 1.57) * (0.057 + 0.006 * v), -0.085 + v * 0.085] as V3; }), Array.from({ length: 9 }, () => 0.0042), 4); p.pop(); }
export function slipper(): Item { const p = new Pen(26); slip(p, 1); return { o: group(mesh(p)), len: 0.4, beam: 0.4 }; }

/** 渔具箱：旧皮箱，提手边挂一只红拖鞋，里头压着一只空相框。k 是盖子开几成。模型盖子里那张照片没有人，换成我们自己画的这张。别的东西都朝 -z，只有它正面（提手那面）朝 +z：戏里就是对着镜头这么摆的 */
export function tacklebox(): Item {
  const g = glb('tacklebox'), p = new Pen(28), turn = group(g.root); p.jit = 0; photo(p, 0.494, 0.296, 0); const pic = mesh(p, coat(), false), hinge = group(pic), OPEN = 1.92; pic.position.set(0, 0.0305, -0.2065); hinge.position.set(0, 0.193, 0.206); turn.rotation.y = Math.PI; let lid: THREE.Object3D | null = null, rest = 0;
  void g.ready.then((ok) => { if (!ok) return; lid = g.node('Lid'); rest = lid?.rotation.x ?? 0; turn.add(hinge); });
  return { o: group(turn), len: 0.7, beam: 0.5, set(q) { const a = (clamp(q.k) - 1) * OPEN; if (lid) lid.rotation.x = rest - a; hinge.rotation.x = OPEN + a; hinge.visible = q.k > 0.05; } };
}
/** 那张照片：黑白的。船在半空倒扣着，底下两个人倒挂，再底下一大片白水花。贴在盖子里面，盖子立起来时是正的 */
function photo(q: Pen, w: number, h: number, y: number) {
  const g = (v: number): C3 => { const c = v * v; return [c * 1.02, c, c * 0.95]; }, P = (c: number, d: number, pts: [number, number][]) => { q.ink(g(c)); q.poly(pts.map(([a, b]) => [a * w, y - 0.0006 * d, -b * h] as V3), { two: true }); };
  q.push(); q.ink('#efe6d2'); q.box(0, y - 0.0002, 0, w + 0.03, 0.002, h + 0.03, 63); const sky = [0.72, 0.8, 0.88, 0.94]; for (let i = 0; i < 4; i++) P(sky[i]!, 1, [[-0.5, 0.5 - i * 0.17], [0.5, 0.5 - i * 0.17], [0.5, 0.33 - i * 0.17], [-0.5, 0.33 - i * 0.17]]); P(0.42, 2, [[-0.5, -0.18], [0.5, -0.18], [0.5, -0.5], [-0.5, -0.5]]); P(0.55, 3, [[-0.5, -0.18], [0.5, -0.18], [0.5, -0.215], [-0.5, -0.215]]);
  for (const [x, yy, r, c] of [[-0.33, 0.33, 0.09, 0.97], [-0.24, 0.3, 0.07, 0.97], [0.36, 0.2, 0.08, 0.98], [0.28, 0.17, 0.05, 0.98]] as const) P(c, 2, Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU; return [x + Math.cos(a) * r * 1.5, yy + Math.sin(a) * r * 0.62]; }));
  // 水花：一丛往上炸的尖瓣
  for (const [x, yy, r, c] of [[0, -0.36, 0.34, 1], [-0.27, -0.34, 0.1, 0.96], [0.28, -0.34, 0.1, 0.96], [-0.17, -0.3, 0.09, 0.93], [0.18, -0.3, 0.1, 0.93], [-0.06, -0.27, 0.09, 1], [0.07, -0.25, 0.08, 1], [-0.24, -0.24, 0.018, 1], [0.27, -0.22, 0.02, 1], [-0.13, -0.17, 0.016, 1], [0.02, -0.13, 0.018, 1], [0.19, -0.15, 0.014, 1], [0.34, -0.27, 0.014, 1], [-0.34, -0.26, 0.014, 1]] as const) P(c, 4 + (c === 1 ? 1 : 0), Array.from({ length: 12 }, (_, i) => { const b = (i / 12) * TAU; return [x + Math.cos(b) * r, yy + Math.sin(b) * (r > 0.2 ? 0.07 : r * 1.1)]; }));
  // 倒扣的船：底朝天，稍微歪着
  const rot = (x0: number, y0: number, a: number, L: [number, number][]): [number, number][] => L.map(([x, yy]) => { const X = x * w, Y = yy * h; return [x0 + (Math.cos(a) * X - Math.sin(a) * Y) / w, y0 + (Math.sin(a) * X + Math.cos(a) * Y) / h]; }); const B = (c: number, d: number, L: [number, number][]) => P(c, d, rot(0.02, 0.28, 0.16, L)); B(0.24, 7, [[-0.25, -0.02], [0.29, -0.02], [0.2, 0.085], [0.05, 0.12], [-0.13, 0.115], [-0.22, 0.07]]); B(0.4, 8, [[-0.255, -0.045], [0.3, -0.045], [0.29, -0.015], [-0.25, -0.015]]); B(0.34, 8, [[-0.235, 0.03], [0.25, 0.03], [0.24, 0.042], [-0.23, 0.042]]);
  // 倒挂的两个人：大的老爸、小的你，头朝下、胳膊腿张开
  const man = (x: number, yy: number, s: number, a: number, c: number) => { const M = (k: number, d: number, L: [number, number][]) => P(k, d, rot(x, yy, a, L.map(([u, v]) => [u * s, v * s] as [number, number]))), b = (x0: number, y0: number, x1: number, y1: number, r: number, k: number, d = 9) => { const l = Math.hypot((x1 - x0) * w, (y1 - y0) * h), nx = (-(y1 - y0) * h * r) / l, ny = ((x1 - x0) * w * r) / l; M(k, d, [[x0 + nx, y0 + ny * (w / h)], [x1 + nx, y1 + ny * (w / h)], [x1 - nx, y1 - ny * (w / h)], [x0 - nx, y0 - ny * (w / h)]]); }; b(0.012, 0.06, 0.055, 0.15, 0.014, c); b(-0.012, 0.06, -0.035, 0.165, 0.014, c); b(0.02, -0.03, 0.08, -0.09, 0.011, c + 0.25); b(-0.02, -0.03, -0.085, -0.06, 0.011, c + 0.25); M(c + 0.12, 10, [[-0.03, 0.07], [0.03, 0.07], [0.034, -0.045], [-0.034, -0.045]]); M(0.82, 11, Array.from({ length: 10 }, (_, i) => { const t = (i / 10) * TAU; return [Math.cos(t) * 0.028, -0.083 + Math.sin(t) * 0.028 * (w / h)]; })); M(0.12, 12, [[-0.03, -0.09], [0.03, -0.09], [0.018, -0.132], [-0.02, -0.136]]); }; man(-0.12, 0.05, 1.4, 0.25, 0.16); man(0.15, 0.04, 1.02, -0.35, 0.22); q.pop();
}
/** 这样已经买走了 */
export const owned = (g: Gear, i: number) => g[GOODS[i]!] > 0;
