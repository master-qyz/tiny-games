// 房子的画法：墙板带真洞口、窗框、窗台、门、阳台、遮阳棚，七种屋顶。大面干净、倒角大、一栋一色。
import type * as THREE from 'three';
import { Rng } from '../../../core/rng';
import { AGeo, always, hx, M, night } from './arch';
import { cell } from './atlas';
import { mix3, mul3, type C3, type V3 } from './geo';
import type { RoofKind, Style } from './kit-style';

/** 登记到引擎灯池的灯（局部坐标，装配时换成世界坐标） */
export interface Glow { p: V3; r: number; col: C3; k: number; beat: 0 | 1 | 2 | 3 | 4; prio: number }
export interface Kit { /** 实心 */ g: AGeo; /** 布、旗、贴花、叶：双面镂空 */ k: AGeo; S: Style; R: Rng; lights: Glow[]; /** 会动的大件：缆车、摩天轮、塔吊、雷达 */ mov: Mover[]; /** 低画质少画细件 */ low: boolean; /** 局部坐标的地面高；有它，基座会一直砌到地里 */ ground?: (x: number, z: number) => number }
/** 自己一张网格的活动件。p 为挂点（局部坐标），f 每帧摆姿势；b 是四频段能量 */
export interface Mover { K: Kit; p: V3; f(o: THREE.Object3D, t: number, b: THREE.Vector4): void }
export const kit = (S: Style, seed: number, low = false): Kit => { const R = new Rng(seed); return { g: new AGeo(new Rng(seed + 1)), k: new AGeo(new Rng(seed + 2)), S, R, lights: [], mov: [], low }; };
/** 登记一个活动件，返回它自己的笔 */
/** 画一件漂着的或晾在沙滩上的东西：不沾潮痕 */
export const afloat = (K: Kit, draw: () => void) => { const a = K.g.clean, b = K.k.clean; K.g.clean = K.k.clean = true; draw(); K.g.clean = a; K.k.clean = b; };
export const mover = (K: Kit, p: V3, draw: (k: Kit) => void, f: Mover['f']) => { const k = kit(K.S, Math.floor(K.R.next() * 1e6), K.low); k.g.clean = k.k.clean = true; draw(k); K.mov.push({ K: k, p: K.g.world(p), f }); return k; };
/** 实心与镂空两支笔同进同退 */
export function at(K: Kit, x: number, y: number, z: number, ry: number, f: () => void, s = 1) { for (const g of [K.g, K.k]) { g.push(); g.move(x, y, z); if (ry) g.rotY(ry); if (s !== 1) g.scale(s); } f(); for (const g of [K.g, K.k]) g.pop(); }
export const WHITE: C3 = hx('#FFF9EE', 0.74), INK: C3 = hx('#241A3E', 0.7), STEEL: C3 = hx('#8E9AAE', 0.55), CHROME: C3 = hx('#D8E0EA', 0.7), RUBBER: C3 = [0.03, 0.028, 0.04];
/** 一盏真灯：照亮人、船与地面；墙上的那份另由烘焙给 */
export const glow = (K: Kit, x: number, y: number, z: number, r: number, col: C3, k = 1, beat: Glow['beat'] = 0, prio = 1) => { K.lights.push({ p: K.g.world([x, y, z]), r, col, k, beat, prio }); };

// ───────────── 贴图块 ─────────────
/** 竖直贴片，中心 (x,y,z)，朝 +z；h 不给就按图的比例 */
export function decal(K: Kit, key: string, x: number, y: number, z: number, w: number, h?: number, o: { cut?: boolean; glow?: number; c?: C3 } = {}) {
  const r = cell(key), H = h ?? w / r[4], g = o.cut ? K.k : K.g; g.pen(o.c ?? [0.82, 0.82, 0.82], M.ATLAS, { glow: o.glow ?? 0, jit: 0 }); g.poly([[x - w / 2, y - H / 2, z], [x + w / 2, y - H / 2, z], [x + w / 2, y + H / 2, z], [x - w / 2, y + H / 2, z]], { uv: [r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]] }); return H;
}
/** 带边框的招牌箱：夜里自己亮 */
export function signBox(K: Kit, key: string, x: number, y: number, z: number, w: number, o: { frame?: C3; two?: boolean; t?: number; glow?: number; tube?: C3; legs?: number } = {}) {
  const r = cell('sign:' + key), h = w / r[4], t = o.t ?? 0.18, { g } = K; g.pen(o.frame ?? WHITE, M.PAINT); g.rbox(x, y - h / 2 - 0.09, z, w + 0.2, h + 0.18, t, 0.07, { bottom: true, b: 0.03, seg: 2 });
  decal(K, 'sign:' + key, x, y, z + t / 2 + 0.008, w, h, { glow: o.glow ?? night(1.5) }); if (o.two) at(K, x, y, z, Math.PI, () => decal(K, 'sign:' + key, 0, 0, t / 2 + 0.008, w, h, { glow: o.glow ?? night(1.5) }));
  if (o.tube) { g.pen(o.tube, M.NEON, { glow: night(7), z: 0.2 }); const X = w / 2 + 0.17, Y = h / 2 + 0.15; ring(K, [[x - X, y - Y, z + t / 2], [x + X, y - Y, z + t / 2], [x + X, y + Y, z + t / 2], [x - X, y + Y, z + t / 2]], 0.035); }
  if (o.legs) { g.pen(K.S.post, M.PAINT); for (const s of [1, -1]) g.box(x + s * w * 0.36, y - h / 2 - o.legs, z, 0.12, o.legs, 0.12, 51); }
  return h;
}
/** 闭合细管 */
export function ring(K: Kit, p: V3[], r: number, sides = 4) { const q = [...p, p[0]!]; for (let i = 0; i < p.length; i++) K.g.tube([q[i]!, q[i + 1]!], [r, r], sides); }
export const tubeN = (K: Kit, p: V3[], c: C3, o: { r?: number; glow?: number; z?: number; sides?: number } = {}) => { K.g.pen(c, M.NEON, { glow: o.glow ?? night(7), z: o.z ?? 0, jit: 0 }); K.g.tube(p, p.map(() => o.r ?? 0.045), o.sides ?? 5); };

// ───────────── 墙与洞口 ─────────────
export interface WallO { c: C3; l: number; trim: C3; glow?: number; glass?: C3; /** 遮阳棚色 */ awn?: C3 | null; bloom?: boolean; shut?: C3; door?: C3 }
type Op = [x0: number, x1: number, y0: number, y1: number];
/** 一开间：b 宽 h 高，中心在 x=0，外皮在 z=0。c 见 house() 的代号 */
export function bay(K: Kit, b: number, h: number, c: string, o: WallO) {
  const { g, R } = K, X = b / 2, wall = () => g.pen(o.c, o.l, { jit: 0, z: o.l === M.STUCCO ? 0.5 : 0 }), W = (x0: number, x1: number, y0: number, y1: number) => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) g.sheet([x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], 1.6, { off: [x0, y0] }); };
  if (c === '_') { wall(); W(-X, X, 0, h); return; }
  const k = Math.min(1, h / 3), m = Math.min(X - 0.22, 1.5);
  const op: Op = c === 'w' || c === 'h' || c === 'p' ? [-Math.min(m, 0.62), Math.min(m, 0.62), 0.95 * k, 2.35 * k] : c === 'W' ? [-m, m, 0.85 * k, 2.4 * k] : c === 'f' ? [-X + 0.14, X - 0.14, 0.16, h - 0.24] : c === 's' ? [-X + 0.16, X - 0.16, 0.5, 2.45 * k] : c === 'd' ? [-0.55, 0.55, 0, 2.35 * k] : c === 'D' ? [-Math.min(m, 1), Math.min(m, 1), 0, 2.5 * k] : c === 'b' ? [-Math.min(m, 0.8), Math.min(m, 0.8), 0.04, 2.35 * k] : c === 'g' ? [-X + 0.25, X - 0.25, 0, h - 0.5] : c === 'O' ? [-X + 0.2, X - 0.2, 0.95, h - 0.45] : [-0.55, 0.55, 1.0 * k, 2.1 * k];
  const [x0, x1, y0, y1] = op, dp = c === 'O' ? 1.4 : 0.2, w = x1 - x0, H = y1 - y0;
  if (c === 'o' || c === 'a') { // 圆窗、拱窗：洞口做成多边形
    const r = Math.min(m, c === 'o' ? 0.55 : 0.62), cy = c === 'o' ? 1.6 * k : 1.75 * k, n = 14, p: [number, number][] = []; if (c === 'o') for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / n) * 6.2832; p.push([Math.cos(a) * r, cy + Math.sin(a) * r]); } else { p.push([-r, 0.7 * k], [r, 0.7 * k]); for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; p.push([Math.cos(a) * r, cy + Math.sin(a) * r]); } }
    wall(); W(-X, X, 0, h); g.pen(o.glass ?? K.S.glass, M.GLASS, { glow: night(o.glow ?? K.S.glow), z: R.next(), jit: 0 }); g.poly(p.map(([x, y]) => [x, y, 0.03] as V3)); g.pen(o.trim, M.PAINT, { jit: 0 }); for (let i = 0; i < p.length; i++) { const a = p[i]!, d = p[(i + 1) % p.length]!; g.beam([a[0], a[1], 0.04], [d[0], d[1], 0.04], 0.16, 0.14, false); } g.box(0, c === 'o' ? cy - r : 0.7 * k, 0.05, 0.05, c === 'o' ? r * 2 : cy + r - 0.7 * k, 0.05, 51); return;
  }
  wall(); W(-X, x0, 0, h); W(x1, X, 0, h); W(x0, x1, 0, y0); W(x0, x1, y1, h);
  // 洞口侧壁
  g.pen(mix3(o.trim, o.c, 0.35), M.PAINT, { jit: 0 }); g.poly([[x0, y0, 0], [x0, y0, -dp], [x0, y1, -dp], [x0, y1, 0]]); g.poly([[x1, y0, -dp], [x1, y0, 0], [x1, y1, 0], [x1, y1, -dp]]); g.poly([[x0, y1, 0], [x0, y1, -dp], [x1, y1, -dp], [x1, y1, 0]]); if (y0 > 0.02) g.poly([[x0, y0, 0], [x1, y0, 0], [x1, y0, -dp], [x0, y0, -dp]]);
  const G = () => g.pen(o.glass ?? K.S.glass, M.GLASS, { glow: night(o.glow ?? K.S.glow), z: R.next(), jit: 0 }), T = () => g.pen(o.trim, M.PAINT, { jit: 0 }), pane = (a: number, d: number, e: number, f: number, z = -dp) => { G(); g.poly([[a, e, z], [d, e, z], [d, f, z], [a, f, z]], { off: [R.next() * 5, 0] }); };
  if (c === 'g') { g.pen(K.S.acc[Math.floor(R.next() * K.S.acc.length)]!, M.CORR, { jit: 0.1 }); g.push(); g.move((x0 + x1) / 2, (y0 + y1) / 2, -dp); g.rotZ(Math.PI / 2); g.poly([[-H / 2, -w / 2, 0], [H / 2, -w / 2, 0], [H / 2, w / 2, 0], [-H / 2, w / 2, 0]], { off: [0, 0] }); g.pop(); T(); g.box((x0 + x1) / 2, y1, 0.04, w + 0.3, 0.3, 0.3, 63); return; }
  if (c === 'O') { // 敞口柜台：里面亮、有货架
    g.pen(mul3(o.c, 0.5), M.PAINT, { glow: night(1.6) }); g.poly([[x0, y0 - 0.95, -dp], [x1, y0 - 0.95, -dp], [x1, y1, -dp], [x0, y1, -dp]]); for (let j = 0; j < 2; j++) { T(); g.box((x0 + x1) / 2, y0 + 0.4 + j * 0.55, -dp + 0.16, w, 0.05, 0.3, 63); for (let i = 0; i < Math.floor(w / 0.24); i++) { g.pen(R.pick(K.S.acc), M.PAINT, { glow: night(0.8) }); g.cyl(x0 + 0.18 + i * 0.24, y0 + 0.45 + j * 0.55, -dp + 0.16, 0.07, 0.06, R.range(0.16, 0.34), 6); } }
    g.pen(K.S.plank, M.WOOD); g.box((x0 + x1) / 2, y0 - 0.02, 0.12, w + 0.3, 0.09, 0.65, 63); glow(K, 0, y1 - 0.3, 0.4, 7, K.S.lamp, 1.6, 0, 0.8); g.lamp(0, y1 - 0.2, 0.5, K.S.lamp, 1.2, 5, 0);
  } else if (c === 'd') { g.pen(o.door ?? R.pick(K.S.acc), M.PAINT); g.box(0, 0, -dp + 0.03, w, H * 0.86, 0.07, 55); pane(x0, x1, H * 0.86, y1); G(); g.poly([[-0.3, 1.1 * k, -dp + 0.075], [0.3, 1.1 * k, -dp + 0.075], [0.3, 1.8 * k, -dp + 0.075], [-0.3, 1.8 * k, -dp + 0.075]]); g.pen(hx('#FFD24A', 0.8), M.METAL); g.box(0.42, 0.95 * k, -dp + 0.09, 0.06, 0.2, 0.06); }
  else pane(x0, x1, y0, y1);
  // 框、棂、台
  T(); const fw = 0.1, z = 0.035; g.box((x0 + x1) / 2, y1, z, w + fw * 2, fw, 0.12, 63); for (const s of [x0 - fw / 2, x1 + fw / 2]) g.box(s, y0, z, fw, H, 0.12, 51); if (y0 > 0.02) g.box((x0 + x1) / 2, y0 - 0.09, 0.08, w + 0.3, 0.09, 0.26, 63);
  if (c !== 'd' && c !== 'O') { const n = w > 1.9 ? Math.round(w / 1.05) : w > 1 && c !== 'p' ? 2 : 1; if (!K.low || w > 1.9) for (let i = 1; i < n; i++) g.box(x0 + (w * i) / n, y0, -dp + 0.02, 0.055, H, 0.06, 51); if ((c === 'w' || c === 'h' || c === 'f' || c === 's' || c === 'D') && !K.low) g.box((x0 + x1) / 2, c === 's' || c === 'D' ? y1 - 0.42 : y0 + H * 0.58, -dp + 0.02, w, 0.055, 0.06, 23); }
  if (c === 'D') { g.pen(hx('#FFD24A', 0.8), M.METAL); for (const s of [1, -1]) g.box(s * 0.09, 0.8, -dp + 0.08, 0.04, 0.6, 0.05, 63); }
  if (c === 'h') { const sc = o.shut ?? R.pick(K.S.acc); for (const s of [1, -1]) { g.pen(sc, M.SIDING, { jit: 0.05 }); g.box(s * (w / 2 + 0.36), y0 - 0.02, 0.035, 0.46, H + 0.04, 0.06, 55); } }
  if (c === 'p' || (o.bloom && c === 'w')) planter(K, 0, y0 - 0.34, 0.24, w + 0.25, 0.3);
  if ((c === 's' || c === 'O' || c === 'D') && o.awn) awning(K, 0, y1 + 0.38, 0.02, Math.min(b - 0.1, w + 0.5), 1.35, o.awn);
}
/** 花槽：矮叶与亮花。小而多，是一条街活起来的关键 */
export function planter(K: Kit, x: number, y: number, z: number, w: number, d = 0.36, o: { c?: C3; h?: number; tall?: number } = {}) {
  const { g, k, S, R } = K, h = o.h ?? 0.26; g.pen(o.c ?? WHITE, M.PAINT); g.box(x, y, z, w, h, d, 63); leaves(K, x, y + h - 0.02, z, w * 0.5, d * 0.62, Math.max(5, Math.round(w * 7)), 0.28 * (o.tall ?? 1), S.leaf, S.bloom[Math.floor(R.next() * S.bloom.length)]!); void k;
}
/** 一丛叶片：k 笔 LEAF 层，uv 为叶形坐标 */
export function leaves(K: Kit, x: number, y: number, z: number, rx: number, rz: number, n: number, s: number, c: C3, b?: C3) {
  const { k, R } = K; if (K.low) n = Math.ceil(n * 0.5);
  for (let i = 0; i < n; i++) { const a = R.next() * 6.283, q = Math.sqrt(R.next()), px = x + Math.cos(a) * q * rx, pz = z + Math.sin(a) * q * rz, t = R.range(-0.5, 0.5), L = s * R.range(0.8, 1.7), w = L * 0.3, ax = Math.cos(a + t), az = Math.sin(a + t), up = R.range(0.45, 1.1), fl = b && i % 3 === 0; k.pen(fl ? b! : mul3(c, R.range(0.75, 1.5)), M.LEAF, { z: 0.25, jit: 0 });
    const e: V3 = [px + ax * L * 0.7, y + L * up, pz + az * L * 0.7], sx = -az * w, sz = ax * w; k.poly([[px - sx, y, pz - sz], [px + sx, y, pz + sz], [e[0] + sx, e[1], e[2] + sz], [e[0] - sx, e[1], e[2] - sz]], { uv: [0, 0, 0, 1, 1, 1, 1, 0] }); }
}
/** 盆栽：芭蕉、龟背一类大叶 */
export function pot(K: Kit, x: number, y: number, z: number, s = 1, c?: C3) { const { g, S, R } = K; g.pen(c ?? R.pick(S.acc), M.PAINT); g.at(x, y, z, 0, () => g.lathe([[0.22 * s, 0], [0.32 * s, 0.42 * s], [0.36 * s, 0.42 * s], [0.36 * s, 0.5 * s], [0.28 * s, 0.5 * s], [0, 0.46 * s]], 10)); leaves(K, x, y + 0.46 * s, z, 0.16 * s, 0.16 * s, 9, 0.62 * s, S.leaf, R.next() < 0.5 ? S.bloom[0] : undefined); }
/** 条纹遮阳棚：鼓起一点，前沿扇贝边 */
export function awning(K: Kit, x: number, y: number, z: number, w: number, d: number, c: C3, o: { drop?: number; stripe?: number } = {}) {
  const { g, k } = K, dr = o.drop ?? 0.52, st = o.stripe ?? 0.36, n = Math.max(2, Math.round(w / st / 2) * 2); k.pen(c, M.AWN, { z: (w / n) / 2, jit: 0 }); k.push(); k.move(x - w / 2, y, z);
  const pf = (v: number): [number, number] => [-dr * v + Math.sin(v * 3.14) * 0.07, d * v]; k.grid(2, 4, (u, v) => { const [yy, zz] = pf(v); return [u * w, yy, zz]; }, { su: w, sv: d });
  for (let i = 0; i < n; i++) { const a = (i / n) * w, b = ((i + 1) / n) * w, m = (a + b) / 2, r = (b - a) / 2, p: V3[] = [[b, -dr, d], [a, -dr, d]]; for (let q = 0; q <= 4; q++) { const t = (q / 4) * Math.PI; p.push([m - Math.cos(t) * r, -dr - 0.14 - Math.sin(t) * r * 0.7, d + 0.01]); } k.poly(p.reverse(), { uv: p.flatMap((v) => [v[0], v[1]]) }); }
  for (const e of [0, w]) k.poly([[e, 0, 0], [e, -dr, d], [e, -dr - 0.1, d], [e, -0.1, 0]]); k.pop(); g.pen(WHITE, M.PAINT); g.box(x, y - 0.03, z + 0.03, w + 0.08, 0.1, 0.1, 63); for (const s of [1, -1]) g.beam([x + (s * w) / 2, y - dr - 0.7, z], [x + (s * w) / 2, y - dr, z + d * 0.96], 0.045, 0.045, false);
}
// ───────────── 屋顶 ─────────────
export interface RoofO { k: RoofKind; c: C3; l: number; pitch?: number; over?: number; trim: C3; /** 山墙色 */ wall?: C3; wallL?: number; thick?: number; turn?: boolean; deck?: boolean; gwin?: boolean }
/** 厚雪：坡屋顶上半截盖一床雪被，下沿波浪、边上鼓起来，露出一截彩色屋檐。局部坐标同 roof()，q(x,t,up) 给屋面上的点 */
function snowRoof(K: Kit, X: number, q: (x: number, t: number, up: number) => V3, th: number, seed: number) {
  const { g } = K, nu = K.low ? 6 : Math.max(8, Math.round(X * 3)), nv = 5, a = seed * 6.28, lo = (x: number) => 0.2 + 0.075 * Math.sin(x * 1.9 + a) + 0.05 * Math.sin(x * 4.3 + a * 2.7); g.pen(hx('#F4FAFF', 0.86), M.SNOW, { jit: 0 });
  g.grid(nu, nv, (u, v) => { const x = (u - 0.5) * 2 * (X - 0.06), l = lo(x), j = Math.round(v * nv), t = l + (1 - l) * [0, 0.05, 0.16, 0.5, 0.8, 1][j]!, e = Math.min(1, (j === 0 ? 0 : j === 1 ? 0.72 : 1) * Math.min(1, 0.35 + Math.min(u, 1 - u) * nu * 0.65)); return q(x, t, th + 0.02 + 0.3 * e); }, { su: X * 2, sv: 4 });
}
/** 平顶矩形 w×d，檐口在 y=0。返回最高处 */
export function roof(K: Kit, w: number, d: number, o: RoofO): number {
  const { g } = K, ov = o.over ?? 0.45, th = o.thick ?? 0.16, P = o.pitch ?? 0.6;
  if (o.k === 'none') return 0;
  if (o.turn) { let r = 0; at(K, 0, 0, 0, Math.PI / 2, () => { r = roof(K, d, w, { ...o, turn: false }); }); return r; }
  const slope = (a: V3, b: V3, c: V3, e: V3) => { g.pen(o.c, o.l, { jit: 0.02 }); g.sheet(a, b, c, e, 1.8); };
  if (o.k === 'gable') { const D = d / 2 + ov, h = (d / 2) * P, X = w / 2 + ov * 0.8, ye = -ov * P;
    for (const s of [1, -1]) { const q = (x: number, t: number, up: number): V3 => [x * s, ye + (h - ye) * t + up, s * D * (1 - t)]; slope(q(-X, 0, th), q(X, 0, th), q(X, 1, th), q(-X, 1, th)); g.pen(mul3(o.trim, 0.8), M.PAINT); g.poly([q(X, 0, 0), q(-X, 0, 0), q(-X, 1, 0), q(X, 1, 0)]); g.pen(o.trim, M.PAINT, { jit: 0 }); g.beam(q(-X, 0, th * 0.4), q(X, 0, th * 0.4), 0.14, 0.24); if (K.S.id === 'aurora') snowRoof(K, X, q, th, K.R.next()); }
    g.pen(o.trim, M.PAINT, { jit: 0 }); for (const e of [1, -1]) for (const s of [1, -1]) g.beam([e * X, ye + th * 0.4, s * D], [e * X, h + th * 0.4, 0], 0.13, 0.3); g.pen(mul3(o.c, 0.8), M.PAINT); g.beam([-X - 0.04, h + th + 0.03, 0], [X + 0.04, h + th + 0.03, 0], 0.26, 0.14);
    for (const e of [1, -1]) { g.pen(o.wall ?? o.trim, o.wallL ?? M.SIDING, { jit: 0 }); g.push(); g.move((e * w) / 2, 0, 0); g.rotY((e * Math.PI) / 2); const n = 4; for (let i = -n; i < n; i++) { const a = (i / n) * (d / 2), b = ((i + 1) / n) * (d / 2), ha = h * (1 - Math.abs(i / n)), hb = h * (1 - Math.abs((i + 1) / n)); const p: V3[] = [[a, 0, 0], [b, 0, 0]]; if (hb > 0.01) p.push([b, hb, 0]); if (ha > 0.01) p.push([a, ha, 0]); g.poly(p, { along: [1, 0, 0], off: [a, 0] }); } if (o.gwin !== false && h > 1.5) { const r = Math.min(0.55, h * 0.22); g.pen(K.S.glass, M.GLASS, { glow: night(K.S.glow), z: K.R.next() }); g.at(0, h * 0.42, 0.03, 0, () => g.poly(Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * 6.2832) * r, Math.sin((i / 12) * 6.2832) * r, 0] as V3))); g.pen(o.trim, M.PAINT); g.torus(0, h * 0.42, 0.04, r, 0.06, 12, 4); g.box(0, h * 0.42 - r, 0.05, 0.045, r * 2, 0.04, 51); } g.pop(); }
    return h + th; }
  if (o.k === 'shed') { const h = d * P * 0.62, X = w / 2 + ov * 0.7, Z = d / 2, q = (x: number, z: number, up = 0): V3 => [x, h * (0.5 - z / d) + up, z], F = Z + ov * 1.4, Bk = -Z - ov * 0.6; slope(q(-X, F, th), q(X, F, th), q(X, Bk, th), q(-X, Bk, th)); g.pen(mul3(o.trim, 0.8), M.PAINT); g.poly([q(X, F), q(-X, F), q(-X, Bk), q(X, Bk)]); g.pen(o.trim, M.PAINT, { jit: 0 }); g.beam(q(-X, F, th * 0.4), q(X, F, th * 0.4), 0.14, 0.26); g.beam(q(-X, Bk, th * 0.4), q(X, Bk, th * 0.4), 0.14, 0.26); for (const e of [1, -1]) g.beam(q(e * X, F, th * 0.4), q(e * X, Bk, th * 0.4), 0.12, 0.28);
    g.pen(o.wall ?? o.trim, o.wallL ?? M.SIDING, { jit: 0 }); const a: V3 = [-w / 2, 0, -Z], b: V3 = [w / 2, 0, -Z]; g.poly([b, a, [a[0], h, -Z], [b[0], h, -Z]], { along: [-1, 0, 0] }); for (const e of [1, -1]) { const p: V3[] = [[(e * w) / 2, 0, e * Z], [(e * w) / 2, 0, -e * Z], ...(e > 0 ? [[w / 2, h, -Z] as V3] : [[-w / 2, h, -Z] as V3])]; g.poly(e > 0 ? p : [p[0]!, p[1]!, p[2]!], { along: [0, 0, -e] }); } return h + th; }
  if (o.k === 'barrel' || o.k === 'dome') { const n = 12; if (o.k === 'barrel') { const h = d * 0.36, X = w / 2 + ov * 0.6, Z = d / 2 + 0.12; g.pen(o.c, o.l, { jit: 0.02 }); g.grid(n, Math.max(1, Math.round(w / 2)), (u, v) => { const a = u * Math.PI; return [(v - 0.5) * 2 * X, Math.sin(a) * h, Math.cos(a) * Z]; }, { su: d * 1.4, sv: 2 * X, flip: true }); g.pen(mul3(o.trim, 0.8), M.PAINT); g.grid(n, 1, (u, v) => { const a = u * Math.PI; return [(v - 0.5) * 2 * X, Math.sin(a) * h * 0.965, Math.cos(a) * Z * 0.975]; }); for (const e of [1, -1]) { g.pen(o.wall ?? o.trim, o.wallL ?? M.SIDING, { jit: 0 }); g.push(); g.move((e * w) / 2, 0, 0); g.rotY((e * Math.PI) / 2); g.poly(Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * Math.PI) * d / 2, Math.sin((i / n) * Math.PI) * h, 0] as V3), { along: [1, 0, 0] }); g.pen(o.trim, M.PAINT); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI; g.beam([Math.cos(a) * Z, Math.sin(a) * h, ov * 0.6], [Math.cos(b) * Z, Math.sin(b) * h, ov * 0.6], 0.16, 0.16, false); } g.pop(); } return h; }
    const r = Math.min(w, d) / 2 + 0.15; g.pen(o.trim, M.PAINT); g.box(0, 0, 0, w + 0.3, 0.22, d + 0.3, 63); g.at(0, 0.22, 0, 0, () => { g.lathe([[r + 0.1, 0], [r + 0.1, 0.3], [r, 0.3]], 20); g.pen(o.c, o.l, { jit: 0.02 }); g.lathe(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * 1.5; return [Math.cos(a) * r, 0.3 + Math.sin(a) * r * 0.92] as [number, number]; }), 20); g.pen(hx('#FFD24A', 0.8), M.METAL); g.lathe([[0.3, 0.3 + r * 0.9], [0.14, 0.45 + r * 0.92], [0.05, 1.1 + r * 0.92], [0, 1.2 + r * 0.92]], 8); }); return r + 0.8; }
  if (o.k === 'hip') { const h = Math.min(w, d) * 0.5 * P, X = w / 2 + ov, Z = d / 2 + ov, rx = Math.max(0, X - Z), rz = Math.max(0, Z - X), y0 = -0.05; const a: V3 = [-X, y0, Z], b: V3 = [X, y0, Z], c: V3 = [X, y0, -Z], e: V3 = [-X, y0, -Z], r1: V3 = [-rx, h, rz], r2: V3 = [rx, h, rx ? 0 : -rz]; const R1: V3 = [-rx, h, rx ? 0 : rz]; void r1; g.pen(o.c, o.l, { jit: 0.02 }); if (rx) { g.sheet(a, b, r2, R1, 2); g.sheet(c, e, R1, r2, 2); g.poly([b, c, r2]); g.poly([e, a, R1]); } else { g.sheet(b, c, r2, R1, 2); g.sheet(e, a, R1, r2, 2); g.poly([a, b, R1]); g.poly([c, e, r2]); } g.pen(o.trim, M.PAINT, { jit: 0 }); g.box(0, y0 - 0.24, 0, X * 2 + 0.08, 0.24, Z * 2 + 0.08, 63); return h; }
  if (o.k === 'saw') { const n = Math.max(2, Math.round(w / 3.2)), b = w / n, h = b * 0.72; for (let i = 0; i < n; i++) { const x = -w / 2 + i * b, Z = d / 2 + ov * 0.4; slope([x, 0.02, Z], [x + b, h, Z], [x + b, h, -Z], [x, 0.02, -Z]); g.pen(o.wall ?? o.trim, o.wallL ?? M.SIDING, { jit: 0 }); for (const s of [1, -1]) g.poly(s > 0 ? [[x, 0, d / 2], [x + b, 0, d / 2], [x + b, h - 0.04, d / 2]] : [[x + b, 0, -d / 2], [x, 0, -d / 2], [x + b, h - 0.04, -d / 2]], { along: [s, 0, 0] }); g.pen(K.S.glass, M.GLASS, { glow: night(K.S.glow), z: K.R.next() }); g.poly([[x + b, 0.25, Z], [x + b, 0.25, -Z], [x + b, h, -Z], [x + b, h, Z]]); g.pen(o.trim, M.PAINT); g.beam([x + b, h + 0.03, Z], [x + b, h + 0.03, -Z], 0.16, 0.12); g.beam([x, 0.02, Z], [x + b, h, Z], 0.1, 0.16, false); g.beam([x + b, 0.14, Z], [x + b, 0.14, -Z], 0.12, 0.26); } return h; }
  // 平顶：女儿墙、压顶、屋面
  const ph = o.deck ? 0.95 : 0.55, t = 0.22; g.pen(o.wall ?? o.trim, o.wallL ?? M.STUCCO, { jit: 0 }); for (const [x, z, a, b] of [[0, d / 2 - t / 2, w, t], [0, -d / 2 + t / 2, w, t], [w / 2 - t / 2, 0, t, d - t * 2], [-w / 2 + t / 2, 0, t, d - t * 2]] as const) g.box(x, 0, z, a, ph, b, 51); g.pen(o.trim, M.PAINT, { jit: 0 }); for (const [x, z, a, b] of [[0, d / 2 - t / 2, w + 0.16, t + 0.16], [0, -d / 2 + t / 2, w + 0.16, t + 0.16], [w / 2 - t / 2, 0, t + 0.16, d - t], [-w / 2 + t / 2, 0, t + 0.16, d - t]] as const) g.box(x, ph, z, a, 0.12, b, 63); g.pen(o.c, o.deck ? M.PLANK : M.PAINT, { jit: 0.03 }); g.sheet([-w / 2 + t, 0.05, d / 2 - t], [w / 2 - t, 0.05, d / 2 - t], [w / 2 - t, 0.05, -d / 2 + t], [-w / 2 + t, 0.05, -d / 2 + t], 1.8); return ph + 0.12;
}
// ───────────── 楼 ─────────────
export interface HouseO {
  w: number; d: number; h?: number; fl?: number; c?: C3; l?: number; /** 上层另一色 */ c2?: C3; l2?: number; trim?: C3; /** 逐层开间代号，自下而上：_ 实墙 w 窗 h 带百叶窗 p 窗下花槽 W 横窗 f 落地玻璃 s 橱窗 O 敞口柜台 d 门 D 双开玻璃门 b 阳台门 g 卷帘 o 圆窗 a 拱窗 */ front?: string | string[]; side?: string; back?: string;
  roof?: Partial<RoofO>; base?: number; r?: number; awn?: C3 | null; sign?: string; signY?: number; signW?: number; tube?: C3; balc?: number[]; stilt?: number; chim?: boolean; solar?: boolean; ac?: boolean; dish?: boolean; steps?: boolean; bloom?: boolean; lampL?: boolean; glow?: number; door?: C3;
}
/** 画一栋楼，正面朝 +z，底面中心在原点。返回 [檐口高, 屋顶最高处] */
export function house(K: Kit, o: HouseO): [number, number] {
  const { g, S, R } = K, h = o.h ?? 3.1, fl = o.fl ?? 1, c = o.c ?? R.pick(S.walls), l = o.l ?? R.pick(S.wallL), trim = o.trim ?? S.trim, b = (o.base ?? 0.35) + (o.stilt ?? 0), r = o.r ?? 0.22, W = o.w, D = o.d, fr = Array.isArray(o.front) ? o.front : [o.front ?? 'wdw'];
  if (o.stilt) { g.pen(S.post, M.PAINT); const nx = Math.max(2, Math.round(W / 2.8)); for (let i = 0; i <= nx; i++) for (const z of [-1, 1]) { g.cyl(-W / 2 + 0.35 + ((W - 0.7) * i) / nx, -1.6, z * (D / 2 - 0.3), 0.15, 0.13, b + 1.5, 7, false); } g.pen(S.plank, M.PLANK); g.box(0, b - 0.22, 0.4, W + 0.7, 0.2, D + 1.9, 63); }
  else { g.pen(S.base, S.baseL, { jit: 0.03 }); g.rbox(0, -0.9, 0, W + 0.3, b + 0.9, D + 0.3, r + 0.1, { b: 0.05, seg: 2, step: 2.4 }); }
  if (o.steps !== false && b > 0.2 && !o.stilt) { const n = Math.max(1, Math.round(b / 0.2)); g.pen(S.base, M.CONC); for (let i = 0; i < n; i++) g.box(0, 0, D / 2 + 0.3 + (n - i) * 0.3 - 0.15, 1.9, (b * (i + 1)) / (n + 1), 0.32, 53); }
  let y = b; const side = (len: number, code: string, col: C3, lay: number, f: number) => { const n = code.length, bw = (len - r * 2) / n; [...code].forEach((q, i) => at(K, -len / 2 + r + (i + 0.5) * bw, 0, 0, 0, () => bay(K, bw, h, q, { c: col, l: lay, trim, awn: f === 0 ? o.awn : null, bloom: o.bloom, glow: o.glow, door: o.door }))); };
  for (let f = 0; f < fl; f++) {
    const col = f && o.c2 ? o.c2 : c, lay = f && o.l2 !== undefined ? o.l2 : l, F = fr[Math.min(f, fr.length - 1)]!; const sd = o.side ?? '_w_', bk = o.back ?? '_w_';
    at(K, 0, y, D / 2, 0, () => side(W, F, col, lay, f)); at(K, W / 2, y, 0, Math.PI / 2, () => side(D, f ? sd.replace(/[dDsg]/g, 'w') : sd, col, lay, 1)); at(K, -W / 2, y, 0, -Math.PI / 2, () => side(D, f ? sd.replace(/[dDsg]/g, 'w') : sd, col, lay, 1)); at(K, 0, y, -D / 2, Math.PI, () => side(W, bk, col, lay, 1));
    g.pen(col, lay === M.SIDING || lay === M.CORR || lay === M.PLANK ? M.PAINT : lay, { jit: 0 }); if (lay === M.SIDING || lay === M.PLANK) g.pen(trim, M.PAINT, { jit: 0 }); for (const [sx, sz, a] of [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]] as const) g.at(sx * (W / 2 - r), y, sz * (D / 2 - r), (a * Math.PI) / 2, () => g.lathe([[r, 0], [r, h]], 3, { a0: 0, a1: Math.PI / 2 }));
    if (f) { g.pen(trim, M.PAINT, { jit: 0 }); g.rbox(0, y - 0.09, 0, W + 0.16, 0.2, D + 0.16, r, { b: 0.03, seg: 2, open: true }); }
    if (o.balc?.includes(f)) balcony(K, 0, y, D / 2, W - r * 2, 1.25); y += h;
  }
  const ro: RoofO = { k: R.pick(S.roofK), c: R.pick(S.roofs), l: S.roofL, pitch: S.pitch, trim, wall: o.c2 ?? c, wallL: fl > 1 && o.l2 !== undefined ? o.l2 : l, ...o.roof }; let top = y; at(K, 0, y, 0, 0, () => { g.pen(trim, M.PAINT, { jit: 0 }); if (ro.k !== 'none') g.rbox(0, -0.12, 0, W + 0.14, 0.2, D + 0.14, r, { b: 0.03, seg: 2, open: ro.k !== 'flat' }); top = y + roof(K, W, D, ro); });
  if (o.sign) { const sw = o.signW ?? Math.min(W * 0.72, 5.2); signBox(K, o.sign, 0, o.signY ?? b + (fl > 1 ? h + 0.05 : h - 0.02) + (o.awn ? 0.12 : 0), D / 2 + 0.16, sw, { tube: o.tube }); }
  if (o.chim) { at(K, -W * 0.27, 0, ro.turn ? -D * 0.24 : -D * 0.2, 0, () => { g.pen(mul3(S.base, 1.1), M.BRICK); const yt = top + 0.7; g.box(0, y - 0.4, 0, 0.75, yt - y + 0.4, 0.75, 51); g.pen(trim, M.PAINT); g.box(0, yt, 0, 0.95, 0.16, 0.95, 63); g.pen(INK, M.PAINT); g.cyl(0, yt + 0.16, 0, 0.2, 0.16, 0.35, 8); g.smoke(0, yt + 0.6, 0, 0.75); }); }
  if (o.solar && ro.k === 'flat') for (let i = 0; i < 2; i++) at(K, -W * 0.2 + i * 2.2, y + 0.5, -D * 0.12, 0, () => solar(K, 1.9, 1.2)); if (o.ac && ro.k === 'flat') at(K, W * 0.28, y + 0.08, -D * 0.2, 0.2, () => acUnit(K)); if (o.dish) at(K, W * 0.3, top - 0.1, D * 0.1, 0.7, () => dish(K, 0.62));
  if (o.lampL) for (const s of [1, -1]) wallLamp(K, s * (W / 2 - 0.35), b + 2.3, D / 2);
  return [y, top];
}
export function balcony(K: Kit, x: number, y: number, z: number, w: number, d: number) { const { g, S, R } = K; g.pen(S.trim, M.PAINT, { jit: 0 }); g.box(x, y - 0.16, z + d / 2, w, 0.16, d, 63); rail(K, [[x - w / 2 + 0.05, y, z], [x - w / 2 + 0.05, y, z + d - 0.05], [x + w / 2 - 0.05, y, z + d - 0.05], [x + w / 2 - 0.05, y, z]], { h: 0.95, c: S.trim }); if (R.next() < 0.8) planter(K, x + R.range(-0.2, 0.2) * w, y + 0.62, z + d + 0.12, Math.min(w * 0.5, 1.6), 0.26, { c: R.pick(S.acc) }); if (R.next() < 0.5) pot(K, x + w * 0.38, y, z + d * 0.45, 0.8); }
/** 栏杆：立柱 + 扶手 + 两道横杆 */
export function rail(K: Kit, p: V3[], o: { h?: number; c?: C3; step?: number; mid?: number } = {}) { const { g, S } = K, h = o.h ?? 1, c = o.c ?? S.post; g.pen(c, M.PAINT, { jit: 0 }); for (let i = 0; i < p.length - 1; i++) { const a = p[i]!, b = p[i + 1]!, L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / (o.step ?? 1.4))); for (let j = i ? 1 : 0; j <= n; j++) { const t = j / n; g.box(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 0.07, h, 0.07, 51); } g.beam([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.1, 0.07); for (let q = 1; q <= (K.low ? 1 : o.mid ?? 2); q++) { const y = (h * q) / ((K.low ? 1 : o.mid ?? 2) + 1); g.beam([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], 0.035, 0.035, false); } } }
export function solar(K: Kit, w: number, d: number, tilt = 0.5) { const { g } = K; g.push(); g.rotX(tilt); g.pen(CHROME, M.PAINT); g.box(0, -0.04, 0, w + 0.08, 0.05, d + 0.08, 63); g.pen([0.05, 0.08, 0.2], M.SOLAR, { jit: 0 }); g.poly([[-w / 2, 0.02, d / 2], [w / 2, 0.02, d / 2], [w / 2, 0.02, -d / 2], [-w / 2, 0.02, -d / 2]]); g.pop(); g.pen(STEEL, M.METAL); for (const s of [1, -1]) g.box(s * w * 0.4, -0.5, -d * 0.3, 0.05, 0.75, 0.05, 51); }
export function acUnit(K: Kit) { const { g } = K; g.pen(WHITE, M.PAINT); g.rbox(0, 0.1, 0, 1.1, 0.8, 0.5, 0.06, { seg: 1 }); g.pen(INK, M.GRILLE); g.at(0.18, 0.5, 0.256, 0, () => g.poly(Array.from({ length: 12 }, (_, i) => [Math.cos(i * 0.5236) * 0.28, Math.sin(i * 0.5236) * 0.28, 0] as V3))); g.pen(STEEL, M.METAL); for (const s of [1, -1]) g.box(s * 0.4, 0, 0, 0.08, 0.1, 0.5, 51); }
export function dish(K: Kit, r: number, c?: C3) { const { g } = K; g.pen(STEEL, M.METAL); g.box(0, 0, 0, 0.08, 0.9, 0.08, 51); g.push(); g.move(0, 1, 0.05); g.rotX(Math.PI / 2 - 0.6); g.pen(c ?? WHITE, M.PAINT); const p: [number, number][] = [[0, 0], [r * 0.5, r * 0.06], [r, r * 0.26]]; g.lathe(p.slice().reverse().map(([a, b]) => [a, b]), 14); g.lathe(p, 14); g.pen(STEEL, M.METAL); g.beam([r * 0.8, r * 0.2, 0], [0, r * 0.7, 0], 0.03); g.box(0, r * 0.65, 0, 0.1, 0.12, 0.1, 63); g.pop(); }
export function wallLamp(K: Kit, x: number, y: number, z: number, o: { r?: number; k?: number } = {}) { const { g, S } = K; g.pen(INK, M.PAINT); g.beam([x, y + 0.12, z], [x, y + 0.2, z + 0.3], 0.04); g.at(x, y + 0.02, z + 0.3, 0, () => g.lathe([[0.17, 0], [0.06, 0.16], [0, 0.18]], 8)); g.pen(S.lamp, M.PAINT, { glow: night(7) }); g.at(x, y - 0.1, z + 0.3, 0, () => g.lathe([[0, 0], [0.08, 0.05], [0.09, 0.12]], 7)); g.lamp(x, y - 0.1, z + 0.45, S.lamp, 1.1 * (o.k ?? 1), o.r ?? 5.5, 0.7); }
export { always, night, hx, M };
