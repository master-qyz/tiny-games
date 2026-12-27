/** 衣袍与四肢：上衣是一整片平滑并集（肩颈、腋下无接缝），在手臂外展的姿势里取面再折回绑定姿势；裙、袖、靴有厚边、内衬与褶影 */
import { Color, Float32BufferAttribute } from 'three';
import { TAU, clamp } from '../../../../shared/math';
import { col, hsl, lum, mix, type Geo, type Paint, type PutOpt, type V3 } from '../gear/mesh';
import { CAPE_Y, FORE, HIP, SHIN, SHOULDER, SKIRT_Y, THIGH, UPPER } from './rig';
import { curve, ell, grad, gs, limb, lut, memo, mesh, nets, norms, smax, smin, st, strip, surf, wrap, type Pt, type Ring, type Sd } from './sdf';

export type W = [string, number][];
export const bl = (a: string, b: string, k: number): W => k <= 0 ? [[a, 1]] : k >= 1 ? [[b, 1]] : [[a, 1 - k], [b, k]];
const [SX, SY, SZ] = SHOULDER, EY = SY - UPPER, WY = EY - FORE, KY = HIP[1] - THIGH, AY = KY - SHIN;
// ───────── 蒙皮权重（绑定姿势） ─────────
export const wTorso = (_x: number, y: number): W => y < 1.05 ? bl('hips', 'spine', (y - 0.95) / 0.09) : y < 1.22 ? bl('spine', 'chest', (y - 1.08) / 0.12) : bl('chest', 'neck', (y - 1.352) / 0.035);
export const wArm = (s: string) => (_x: number, y: number): W => y > 1.27 ? bl('arm' + s, 'chest', Math.min(0.5, (y - 1.27) / 0.12)) : y > WY + 0.06 ? bl('fore' + s, 'arm' + s, (y - EY + 0.035) / 0.07) : bl('hand' + s, 'fore' + s, (y - WY + 0.014) / 0.034);
export const wLeg = (s: string) => (_x: number, y: number): W => y > 0.7 ? bl('leg' + s, 'hips', (y - HIP[1] + 0.01) / 0.05) : y > 0.2 ? bl('shin' + s, 'leg' + s, (y - KY + 0.045) / 0.09) : bl('foot' + s, 'shin' + s, (y - AY - 0.005) / 0.05);
export const wSkirt = (x: number, y: number, z: number): W => { const a = ((Math.atan2(x, z) - Math.PI / 8 + TAU * 2) % TAU) / TAU * 8, i = Math.floor(a) % 8, f = a - Math.floor(a), j = (i + 1) % 8, k = clamp((SKIRT_Y[1] + 0.09 - y) / 0.18, 0, 1), h = clamp((y - 0.95) / 0.06, 0, 1); if (h >= 1) return [['hips', 1]]; if (h > 0) return [['hips', h], ['sk' + i, (1 - h) * (1 - f)], ['sk' + j, (1 - h) * f]]; return k <= 0 ? [['sk' + i, 1 - f], ['sk' + j, f]] : [['sk' + i, (1 - f) * (1 - k)], ['sk' + j, f * (1 - k)], ['skb' + i, (1 - f) * k], ['skb' + j, f * k]]; };
export const wCape = (x: number, y: number): W => { const t = clamp(x / (0.2 + (1.34 - y) * 0.16) + 1, 0, 2), i = Math.min(1, Math.floor(t)), f = t - i, r = clamp((CAPE_Y[0] - y) / 0.315, 0, 2.999), q = Math.floor(r), g = clamp((r - q - 0.6) / 0.4, 0, 1), P = ['ca', 'cb', 'cc'], A = P[Math.min(2, q)], B = P[Math.min(2, q + 1)]; return y > CAPE_Y[0] - 0.02 ? [['chest', 1]] : [[A + i, (1 - f) * (1 - g)], [A + (i + 1), f * (1 - g)], [B + i, (1 - f) * g], [B + (i + 1), f * g]]; };

// ───────── 上色 ─────────
const tc = new Color();
/** 三段色：k 0 暗部(偏冷偏浓) → 0.5 本色 → 1 受光(偏暖偏淡) */
export const tone = (c: string) => { const L = lum(c), d = col(hsl(c, L > 0.6 ? -0.02 : 0.018, L > 0.6 ? 0.1 : 0.06, L > 0.6 ? -0.17 : L > 0.25 ? -0.15 : -0.08)), m = col(c), h = col(mix(c, '#fff6e0', L > 0.6 ? 0.35 : 0.16)); return (k: number, out = tc) => { k = clamp(k, 0, 1); return k < 0.5 ? out.copy(d).lerp(m, k * 2) : out.copy(m).lerp(h, k * 2 - 1); }; };
/** 按烘焙的遮蔽上色 */
export const aoPaint = (g: Geo, c: string | ((x: number, y: number, z: number) => string), k = 1, add?: (x: number, y: number, z: number) => number): Paint => { const ao = g.userData.ao as number[] | undefined, T = new Map<string, ReturnType<typeof tone>>(); return (x, y, z, i) => { const s = typeof c === 'string' ? c : c(x, y, z); let t = T.get(s); if (!t) T.set(s, (t = tone(s))); return t(0.62 - (1 - (ao?.[i] ?? 1)) * 0.75 * k + (add?.(x, y, z) ?? 0)); }; };

// ───────── 躯干 ─────────
type Row4 = [y: number, rx: number, rz: number, zc: number];
const MALE: Row4[] = [[0.84, 0.128, 0.104, -0.006], [0.9, 0.13, 0.106, -0.006], [0.97, 0.121, 0.096, -0.003], [1.04, 0.11, 0.087, 0], [1.08, 0.109, 0.086, 0.001], [1.14, 0.118, 0.093, 0.001], [1.2, 0.131, 0.102, 0], [1.255, 0.138, 0.102, -0.003], [1.3, 0.132, 0.09, -0.011], [1.335, 0.106, 0.074, -0.018], [1.36, 0.072, 0.06, -0.021], [1.385, 0.052, 0.052, -0.022], [1.42, 0.046, 0.047, -0.021]];
const FEMALE: Row4[] = [[0.84, 0.13, 0.106, -0.008], [0.9, 0.131, 0.108, -0.008], [0.97, 0.115, 0.093, -0.004], [1.04, 0.096, 0.078, 0], [1.08, 0.092, 0.075, 0.001], [1.14, 0.102, 0.084, 0.002], [1.2, 0.117, 0.097, 0.003], [1.255, 0.122, 0.095, -0.002], [1.3, 0.117, 0.081, -0.011], [1.335, 0.094, 0.067, -0.018], [1.36, 0.064, 0.055, -0.021], [1.385, 0.045, 0.046, -0.022], [1.42, 0.039, 0.041, -0.021]];
export interface Bust { f: Sd; /** 含斜方肌 */ g: Sd; /** 躯干环半径 */ ring(y: number): [number, number, number]; /** 正面(+1)/背面(-1)的 z */ z(x: number, y: number, o?: number, s?: 1 | -1): number }
const busts = new Map<string, Bust>();
/** 躯干曲面：slim 为贴身内衬(穿甲时) */
export function bust(fem: boolean, slim: boolean): Bust {
  const key = `${fem}${slim}`, hit = busts.get(key); if (hit) return hit; const T = fem ? FEMALE : MALE, k = slim ? -0.008 : 0, rx = lut(T.map(r => [r[0], r[1] + k])), rz = lut(T.map(r => [r[0], r[2] + k])), zc = lut(T.map(r => [r[0], r[3]]));
  const tor: Sd = (x, y, z) => { const c = rz(y), Z = z - zc(y), u = x / rx(y), v = Z / c, m = u * u + v * v, l = Math.sqrt(x * x + Z * Z); if (m < 1e-9) return -c; const h = 2 * u * v / m; /* 近似 2.35 次超椭圆 */ return l - l / (Math.sqrt(m) * (1 - 0.05 * h * h)); }, B1 = ell(0.05, 1.212, 0.058, 0.05, 0.047, 0.047), f: Sd = fem ? (x, y, z) => smin(tor(x, y, z), B1(Math.abs(x), y, z), 0.05) : tor;
  const jx = armX(fem), r = slim ? 0.85 : 1, trap = limb([0.03, 1.377, -0.026], [jx - 0.028, SY + 0.005, SZ - 0.002], 0.024 * r, (fem ? 0.0305 : 0.034) * r), g: Sd = (x, y, z) => smin(f(x, y, z), trap(Math.abs(x), y, z), 0.05);
  const o: Bust = { f, g, ring: y => [rx(y), rz(y), zc(y)], z: (x, y, off = 0, s = 1) => { let a = 0, b = 0.2; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (g(x, y, m * s + zc(y)) < off) a = m; else b = m; } return a * s + zc(y); } }; busts.set(key, o); return o;
}
/** 手臂外展角：在此姿势取面 */
const AB = 0.44, SA = Math.sin(AB), CA = Math.cos(AB);
/** 交领 V 口半宽（y 起自领尖） */
const V0 = 1.262, vee = (y: number) => (y - V0) * 0.5;
const armX = (fem: boolean) => SX - (fem ? 0.007 : 0);
export type SleeveCut = 'full' | 'short' | 'slim';
/** 折臂后按实际三角重算法线，再与曲面法线折中：腋下不起黑斑 */
const smoothN = (g: Geo) => { const P = g.attributes.position.array, N = g.attributes.normal, M = norms(P as unknown as number[], g.index!.array as unknown as number[]); for (let i = 0; i < N.count; i++) { const x = M[i * 3] * 0.75 + N.getX(i) * 0.25, y = M[i * 3 + 1] * 0.75 + N.getY(i) * 0.25, z = M[i * 3 + 2] * 0.75 + N.getZ(i) * 0.25, l = Math.hypot(x, y, z) || 1; N.setXYZ(i, x / l, y / l, z / l); } };
const tops = new Map<string, { g: Geo; w: W[] }>();
/** 上衣：躯干 + 斜方 + 三角肌 + 上臂；s 沿臂长。cut: full 到前臂中段(收进护腕)、short 到上臂(接广袖) */
export function topGeo(fem: boolean, cut: SleeveCut, vneck: boolean): { g: Geo; w: W[] } {
  const key = `${fem}${cut}${vneck}`, hit = tops.get(key); if (hit) return hit; const slim = cut === 'slim', B = bust(fem, slim), jx = armX(fem), r = (slim ? 0.85 : 1) * (fem ? 0.92 : 1), L = cut === 'full' ? UPPER + 0.069 : cut === 'slim' ? UPPER + 0.18 : 0.15;
  // 袖管：肩头窄、上臂匀、肘下堆量后收进护腕
  const prof = lut(slim ? [[0, 0.037], [0.06, 0.0425], [0.14, 0.041], [UPPER, 0.036], [0.42, 0.028]] : [[0, 0.036], [0.05, 0.0418], [0.1, 0.0438], [0.17, 0.0425], [0.225, 0.0445], [0.268, 0.05], [0.292, 0.0465], [0.312, 0.037]]), armS: Sd = (x, y, z) => { const s = clamp((x - jx) * SA + (SY - y) * CA, 0, L); return Math.hypot(x - jx - SA * s, y - SY + CA * s, z - SZ) - prof(s) * r; };
  const fold = (x: number, y: number, z: number, s: number) => slim ? 0 : 0.0034 * Math.sin(s * 84 + z * 42 + x * 9) * st(0.13, 0.25, s) + 0.003 * Math.sin(x * 84 + z * 30 + 0.6 * Math.sin(y * 40)) * st(1.2, 1.1, y) * st(0.13, 0.09, x - Math.abs(z) * 0.3);
  const f: Sd = (x0, y, z) => { const x = Math.abs(x0), s = (x - jx) * SA + (SY - y) * CA, body = B.g(x0, y, z), arm = smax(armS(x, y, z), s - L, 0.012); let v = smin(body, arm, 0.05) - fold(x, y, z, s); v = smax(v, bot - y, 0.01); if (slim) v = smax(v, y - 1.366, 0.008); else { v = smax(v, y - 1.375 - 0.005 * st(0, -0.04, z), 0.008); if (vneck) v = smax(v, -Math.max((x - vee(y - 0.016)) * 0.88, -z, -body - 0.02), 0.006); } return v; }, bot = slim ? 0.84 : 1.015;
  const c = 0.0235, g = nets(f, [-0.36 - (cut === 'short' ? -0.07 : 0.02), bot - 0.03, -0.15], [0.36 + (cut === 'short' ? -0.07 : 0.02) + 0.001, 1.405, 0.15], c), P = g.attributes.position, N = g.attributes.normal, w: W[] = [];
  for (let i = 0; i < P.count; i++) {
    const x0 = P.getX(i), y = P.getY(i), z = P.getZ(i), q = x0 < 0 ? -1 : 1, x = x0 * q, s = (x - jx) * SA + (SY - y) * CA, lat = (x - jx) * CA + (y - SY) * SA, dT = B.f(x0, y, z), dA = armS(x, y, z), k = st(-0.07, 0.065, s + 0.25 * lat) * st(-0.03, 0.022, dT - dA), S = q > 0 ? 'L' : 'R';
    // 折回绑定姿势：逆线性混合
    const a = 1 - k + k * CA, b = k * SA, det = a * a + b * b, dx = x - jx, dy = y - SY, Tx = k * 0, rx = dx - Tx, ry = dy; void Tx; P.setXYZ(i, q * (jx + (a * rx + b * ry) / det), SY + (-b * rx + a * ry) / det, z); const nx = N.getX(i) * q, ny = N.getY(i), l = Math.hypot(a * nx + b * ny, -b * nx + a * ny, N.getZ(i)) || 1; N.setXYZ(i, q * (a * nx + b * ny) / l, (-b * nx + a * ny) / l, N.getZ(i) / l);
    const e = st(UPPER - 0.035, UPPER + 0.035, s), W: W = []; const t = wTorso(x, y); for (const [n, v] of t) if (v * (1 - k) > 0.004) W.push([n, v * (1 - k)]); if (k * (1 - e) > 0.004) W.push(['arm' + S, k * (1 - e)]); if (k * e > 0.004) W.push(['fore' + S, k * e]); w.push(W.sort((m, n) => n[1] - m[1]).slice(0, 4));
  }
  smoothN(g); const o = { g, w }; tops.set(key, o); return o;
}
/** 颈与锁骨前的一小片胸口 */
export const neckGeo = (fem: boolean) => memo('neck' + fem, () => makeNeck(fem));
function makeNeck(fem: boolean): Geo {
  const B = bust(fem, true), r = fem ? 0.035 : 0.041, neck = limb([0, 1.33, -0.026], [0, 1.51, -0.022], r, r * 0.98), scm = limb([0.012, 1.352, 0.02], [0.04, 1.46, -0.018], 0.006, 0.01), f: Sd = (x, y, z) => smin(smin(neck(x, y, z), scm(Math.abs(x), y, z), 0.018), B.f(x, y, z) + 0.002, 0.045);
  return wrap(f, ([[1.505, -0.02], [1.47, -0.02], [1.435, -0.02], [1.405, -0.021], [1.382, -0.022], [1.362, -0.02], [1.34, -0.01], [1.305, -0.002], [1.255, 0]] as [number, number][]).map(([y, z]): Ring => ({ c: [0, y, z] })), 18, { max: 0.12 });
}
/** 沿 V 口的领缘路径：绕颈后 → 颈侧 → 领尖 → 斜襟到腰。side=+1 从左肩压到右腰（右衽在外） */
export function lapel(fem: boolean, side: 1 | -1, o: number, end: [number, number], dw = 0, loose = 0): Pt[] {
  const B = bust(fem, false), P: Pt[] = [], nk = (fem ? 0.0495 : 0.056) + loose, up = (x: number, z: number) => { let a = 1.3, b = 1.4; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (B.g(x, m, z) < 0) a = m; else b = m; } return Math.min(1.3745, a); }, pipe = dw > 0.015, lift = (p: V3): V3 => pipe ? [p[0], Math.max(p[1], up(p[0], p[2]) + 0.0015), p[2]] : p; for (const [a, y, ny] of [[Math.PI + (loose ? 0.16 : 0), 1.39, 0.35], [2.4, 1.389, 0.35], [1.75, 1.384, 0.3]] as const) P.push({ p: lift([side * Math.sin(a) * (nk + o + dw * 0.45), y - dw * 0.85, -0.022 + Math.cos(a) * (nk + o + dw * 0.3)]), n: [side * Math.sin(a), ny, Math.cos(a)] });
  const at = (x: number, y: number, k = 1, sink = 0): Pt => { const X = x + side * dw * 0.9, Y = y - dw * 0.42, z = B.z(X, Y, 0.004 + o - sink), g = grad(B.g, X, Y, z); return { p: [X, Y, z], n: [g[0] * k, g[1] * k + 0.05, g[2] * k + (1 - k)] }; };
  P.push({ p: lift([side * (vee(1.372) + 0.002 + dw), 1.372 - dw * 0.4, Math.max(0.006, B.z(side * (vee(1.372) + dw), 1.36, 0.004 + o) - 0.012)]), n: [side * 0.75, 0.45, 0.6] }); for (const y of [1.335, 1.3]) P.push(at(side * vee(y), y)); P.push(at(side * 0.004, V0)); const [ex, ey] = end; if (side < 0) P.push(at(ex, ey)); else for (const t of [0.3, 0.65, 1]) P.push(at(-side * ex * t, V0 + (ey - V0) * t, 1, 0.008 * st(0.5, 1, t))); return P;
}
export const BAND: [number, number][] = [[-1, -0.6], [-0.9, 0.8], [0, 1.1], [0.9, 0.8], [1, -0.6]], FLAT: [number, number][] = [[-1, -0.6], [-0.85, 0.9], [0.85, 0.9], [1, -0.6]], PIPE: [number, number][] = [[-1, 0], [0, 1], [1, 0]];
/** 躯干环带（腰封等） */
export const hoop = (fem: boolean, R: [y: number, o: number][], n = 26, slim = false): Geo => memo('hoop' + [fem, R.join(';'), n, slim], () => { const B = bust(fem, slim); return wrap(B.f, R.map(([y, o]): Ring => ({ c: [0, y, B.ring(y)[2]], o })), n, { ao: () => 1 }); });

// ───────── 裙摆 ─────────
export interface Skirt { /** 几何缓存键 */ key: string; y0: number; hem: (a: number) => number; gap?: (v: number) => number; a0?: number; o?: number; fl?: number; n?: number; amp?: number; nu?: number; nv?: number; ph?: number; /** 镶边高 */ band?: number; /** 襟边宽(弧度) */ side?: number; lining?: boolean; pow?: number }
export interface SkirtCol { c: string; hem?: string; band?: string; trim?: string; lining?: string; k?: number }
/** 裙褶：圆浑的外褶 + 锐利的内谷；厚边翻进内衬 */
export function skirtGeo(fem: boolean, S: Skirt, C: SkirtCol): { g: Geo; paint: Paint } {
  const B = bust(fem, false), [bx, bz, zc] = B.ring(S.y0), n = S.n ?? 11, ph = S.ph ?? 0.4, amp = S.amp ?? 1, gap = S.gap ?? (() => 0), open = !!S.gap, a0 = S.a0 ?? 0, o = S.o ?? 0.006, fl = S.fl ?? 1, band = S.band ?? 0.05, lin = S.lining ?? true;
  const lobe = (a: number) => { const x = n * a / 2 + ph + 0.55 * Math.sin(2 * a + 0.7) + 0.3 * Math.sin(3 * a + 1.9); return Math.abs(Math.sin(x)) ** 0.8; };
  // 行：上部均匀，下缘依次为镶边、滚边、翻边、内衬；列：襟边各带镶边与翻边
  const nv = S.nv ?? 8, H0 = S.hem(Math.PI) , len = S.y0 - H0, tb = band ? 1 - band / len : 1, tt = band ? 1 - 0.011 / len : 1, VS: [number, number][] = []; for (let i = 0; i <= nv; i++) VS.push([i / nv * tb, 0]); if (band) VS.push([tb + 0.003, 0], [tt, 0], [tt + 0.002, 0]); VS.push([1, 0]); if (lin) VS.push([1, 1], [1 - 0.05 / len, 1.15]);
  const nu = S.nu ?? n * 5, US: [number, number][] = [], sd = S.side ?? 0.1; if (open) { if (lin) US.push([0.06, 1.1]); US.push([0, 0], [sd, 0], [sd + 0.004, 0]); for (let i = 1; i < nu; i++) US.push([-1, i / nu]); US.push([-sd - 0.004, 0], [-sd, 0], [-1e-9, 0]); if (lin) US.push([-0.06, 1.1]); } else for (let i = 0; i <= nu; i++) US.push([-1, i / nu]);
  const ang = (u: [number, number], v: number) => { const g = gap(v), w = TAU - g * 2; if (!open) return a0 + u[1] * TAU; return u[0] === -1 ? a0 + g + sd + (w - sd * 2) * u[1] : u[0] >= 0 ? a0 + g + u[0] : a0 + TAU - g + u[0]; }, inU = (u: [number, number]) => open && u[0] !== -1 ? u[1] : 0;
  const pt = (a: number, v: number, inn: number): V3 => { const y1 = S.hem(a), y = S.y0 + (y1 - S.y0) * v, k = Math.max(0, S.y0 - y), f = lobe(a) - 0.6, r = fl * (0.2 * k ** (S.pow ?? 1.02)) + amp * (0.004 * st(0, 0.06, k) + 0.075 * k ** 1.15) * f - inn * 0.0075 + o; return [Math.sin(a) * (bx + r), y - amp * 0.012 * k * f, zc + Math.cos(a) * (bz + r * 1.02)]; };
  const nU = US.length - 1, nV = VS.length - 1, g = memo('skirt' + S.key + fem, () => pattern(surf(nU, nV, (_u, _v, i, j) => { const [v, iv] = VS[j]; return pt(ang(US[i], v), v, Math.max(iv, inU(US[i]))); }, !open), i => { const [v, iv] = VS[Math.floor(i / (nU + 1))], u = US[i % (nU + 1)]; return band && !iv && !inU(u) && !(open && u[0] !== -1 && Math.abs(u[0]) <= sd + 1e-6) && v > tb + 0.001 && v <= tt + 1e-6 && band > 0.035 ? [ang(u, v) * 0.21 / band, (v - tb) / (tt - tb)] : null; })), T0 = tone(C.c), T1 = tone(C.hem ?? C.c), TB = tone(C.band ?? C.c), TT = tone(C.trim ?? C.band ?? C.c), TL = tone(C.lining ?? mix(C.c, '#20182c', 0.35)), t2 = new Color();
  return { g, paint: (_x, y, _z, q) => { const i = q % (nU + 1), j = Math.floor(q / (nU + 1)), [v, iv] = VS[j], u = US[i], a = ang(u, v), f = lobe(a), k = S.y0 - y, dp = clamp(k * 2.2, 0.25, 1), s = 0.56 + (C.k ?? 0) + (f - 0.62) * 0.95 * dp - 0.42 * gs(k, 0.035); if (iv > 0 || inU(u) > 0) return TL(0.42 + (f - 0.6) * 0.5); const edge = open && u[0] !== -1 && (Math.abs(u[0]) <= sd + 1e-6); if (band && v >= tt + 0.001) return TT(s + 0.06); if ((band && v > tb + 0.001) || edge) return TB(s); T0(s); return C.hem ? tc.lerp(T1(s, t2), st(0.35, 1, v) * 0.9) : tc; } };
}

/** 腰下贴着外裙走的一点：a 方位、y 高度、o 外扩、fl 同裙 */
export const onSkirt = (fem: boolean, a: number, y: number, o: number, fl = 1.05): V3 => { const [x, z, c] = bust(fem, false).ring(1.045), r = fl * 0.2 * Math.max(0, 1.045 - y) ** 1.02 + o; return [Math.sin(a) * (x + r), y, c + Math.cos(a) * (z + r)]; };

// ───────── 手足 ─────────
/** 小臂/上臂上某高度的半径（沿 R 的光滑剖面） */
export const profR = (R: [number, number, number?][]) => { const C = curve(R.map(r => [-r[0], r[1]])); return (y: number) => C(-y); };
export const foreGeo = (fem: boolean, q: 1 | -1, R: [y: number, r: number, o?: number][], n = 14, sq = 1): Geo => memo('fore' + [fem, q, R.join(';'), n, sq], () => { const x = armX(fem) * q, C = curve(R.map(r => [-r[0], r[1]])), f: Sd = (X, y, z) => Math.hypot(X - x, (z - SZ) * sq) - C(-y); return wrap(f, R.map(([y, , o]): Ring => ({ c: [x, y, SZ], o: o ?? 0 })), n, { ao: () => 1 }); });
/** 手：掌 + 拇指 + 并拢微曲的四指，指缝有暗部 */
export const handGeo = (fem: boolean, q: 1 | -1) => memo('hand' + fem + q, () => makeHand(fem, q));
function makeHand(fem: boolean, q: 1 | -1): { palm: Geo; thumb: Geo; fing: Geo[] } {
  const x = armX(fem) * q, k = fem ? 0.9 : 1, y0 = WY, wr = limb([x, y0 + 0.03, SZ], [x, y0 - 0.004, SZ + 0.001], 0.0195 * k, 0.0185 * k), pl = ell(x - q * 0.001, y0 - 0.043, SZ + 0.004, 0.0155 * k, 0.045, 0.0365 * k), hl = ell(x - q * 0.007, y0 - 0.03, SZ + 0.022, 0.014 * k, 0.027, 0.016 * k), kn = limb([x, y0 - 0.073, SZ - 0.021 * k], [x, y0 - 0.076, SZ + 0.027 * k], 0.0112 * k, 0.012 * k), f: Sd = (X, y, z) => smin(smin(smin(wr(X, y, z), pl(X, y, z), 0.022), hl(X, y, z), 0.012), kn(X, y, z), 0.016);
  const palm = wrap(f, ([[0.035, 0], [0.012, 0], [-0.01, 0.002], [-0.03, 0.005], [-0.05, 0.004], [-0.068, 0.003], [-0.08, 0.003]] as [number, number][]).map(([d, z]): Ring => ({ c: [x, y0 + d, SZ + z] })), 10, { ends: [false, true], max: 0.06 });
  const tube = (P: V3[], r0: number, r1: number, m = 5): Geo => strip(P.map((p): Pt => ({ p, n: [0, 0, 1] })), 1, 1, 4, Array.from({ length: m }, (_, i) => { const a = i / m * TAU + 0.3; return [Math.sin(a), Math.cos(a)] as [number, number]; }), { close: true, wf: t => fr(t, r0, r1), hf: t => fr(t, r0, r1) }), fr = (t: number, a: number, b: number) => (a + (b - a) * t) * Math.sqrt(Math.max(0.0004, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2.4));
  const fing = [[-0.0235, 0.054, 0.0086], [-0.0078, 0.066, 0.0096], [0.0085, 0.07, 0.0098], [0.0245, 0.064, 0.0096]].map(([dz, l, r]) => tube([[x + q * 0.001, y0 - 0.068, SZ + 0.003 + dz * k], [x - q * 0.0005, y0 - 0.074 - l * 0.42, SZ + 0.003 + dz * k * 1.03], [x - q * 0.006, y0 - 0.074 - l * 0.76, SZ + 0.003 + dz * k], [x - q * 0.014, y0 - 0.074 - l, SZ + 0.003 + dz * k * 0.97]], r * k, r * k * 0.8));
  return { palm, thumb: tube([[x - q * 0.004, y0 - 0.02, SZ + 0.024 * k], [x - q * 0.009, y0 - 0.043, SZ + 0.04 * k], [x - q * 0.013, y0 - 0.063, SZ + 0.045 * k], [x - q * 0.017, y0 - 0.082, SZ + 0.043 * k]], 0.0122 * k, 0.0088 * k), fing };
}
/** 裤管 */
export const legGeo = (q: 1 | -1, slim: boolean, top: number): Geo => memo('leg' + [q, slim, top], () => { const x = HIP[0] * q, p = slim ? 0 : 0.008, R: [number, number, number][] = [[0.86, 0.071, -0.004], [0.76, 0.072, 0], [0.64, 0.065 + p * 0.5, 0.003], [0.55, 0.06 + p, 0.004], [KY, 0.055 + p, 0.006], [0.41, 0.052 + p * 1.2, 0], [0.35, 0.053 + p * 0.6, -0.006], [0.29, 0.048, -0.006], ...(top < 0.7 && !slim ? [[0.165, 0.037, -0.012] as [number, number, number]] : [])], C = curve(R.map(r => [-r[0], r[1]])), Z = curve(R.map(r => [-r[0], r[2]])), f: Sd = (X, y, z) => Math.hypot(X - x, z - Z(-y)) - C(-y) - (slim ? 0 : 0.0025 * Math.sin(y * 105 + X * 40) * gs(y - 0.4, 0.09)); return wrap(f, R.filter(r => r[0] <= top).map(([y, , z]): Ring => ({ c: [x, y, z] })), 11, { ao: () => 1 }); });
/** 靴：靴筒—脚踝—脚背—鞋尖一整片，平底微翘 */
export const bootGeo = (q: 1 | -1, top: number, o: { r?: number; off?: number } = {}) => memo('boot' + [q, top, o.r, o.off], () => makeBoot(q, top, o));
function makeBoot(q: 1 | -1, top: number, o: { r?: number; off?: number }): { f: Sd; g: Geo } {
  const x = HIP[0] * q, d = o.off ?? 0, tr = o.r ?? 0.062, shaft = limb([x, top + 0.02, -0.006], [x, 0.13, -0.014], tr + d, 0.0385 + d), ank = limb([x, 0.13, -0.014], [x, 0.065, -0.016], 0.037 + d, 0.04 + d), heel = ell(x, 0.036, -0.03, 0.039 + d, 0.042 + d, 0.043 + d), ball = ell(x + q * 0.004, 0.03, 0.085, 0.045 + d, 0.033 + d, 0.062 + d), toe = ell(x + q * 0.001, 0.03, 0.132, 0.031 + d, 0.023 + d, 0.045 + d), inst = limb([x, 0.095, -0.004], [x + q * 0.002, 0.042, 0.09], 0.037 + d, 0.026 + d);
  const f: Sd = (X, y, z) => smax(smin(smin(smin(shaft(X, y, z), ank(X, y, z), 0.03), smin(heel(X, y, z), inst(X, y, z), 0.035), 0.03), smin(ball(X, y, z), toe(X, y, z), 0.03), 0.035), 0.002 + 0.9 * Math.max(0, z - 0.135) ** 1.3 - y, 0.008);
  const R: Ring[] = []; for (const y of [top, top - 0.012, ...(top > 0.3 ? [top - 0.07, top - 0.13] : []), 0.16, 0.115].filter(y => y > 0.155 && y <= top || y === 0.115)) R.push({ c: [x, y, -0.008] }); for (const [y, z, t] of [[0.075, -0.004, 0.32], [0.052, 0.008, 0.72], [0.042, 0.03, 1.1], [0.036, 0.06, 1.4], [0.032, 0.095, 1.57], [0.03, 0.13, 1.57], [0.03, 0.158, 1.57]]) R.push({ c: [x, y, z], b: [0, Math.sin(t), Math.cos(t)] }); return { f, g: wrap(f, R, 13, { ends: [false, true], max: 0.12 }) };
}
/** 广袖：肩下渐宽，袖口后侧垂兜；厚边内衬 */
export function wideSleeve(fem: boolean, q: 1 | -1, o: { len?: number; fl?: number; drop?: number } = {}): { g: Geo; nu: number; rows: [number, number][]; fold: (u: number) => number } {
  const x = armX(fem) * q, nu = 20, L = o.len ?? 0.352, F = o.fl ?? 1, D = o.drop ?? 1, y0 = SY - 0.13, fold = (u: number) => Math.abs(Math.sin(u * Math.PI * 7 + 0.5 + 0.8 * Math.sin(u * TAU))) ** 0.8, fr = (fem ? 0.92 : 1) * 0.0432, rows: [number, number][] = [[0, 0], [0.14, 0], [0.36, 0], [0.6, 0], [0.84, 0], [0.846, 0], [0.965, 0], [0.972, 0], [1, 0], [1, 1], [0.93, 1.9], [0.8, 2.2]];
  return { nu, rows, fold, g: pattern(surf(nu, rows.length - 1, (u, _v, _i, j) => { const [v, inn] = rows[j], a = u * TAU, s = Math.sin(a), c = Math.cos(a), k = v ** 1.35, bk = Math.max(0, -c), f = (fold(u) - 0.6) * 0.016 * k, r0 = fr + 0.0012 - 0.003 * st(0, 0.4, v) - inn * 0.006, y = y0 - v * L - D * k * (0.095 * bk ** 1.4 - 0.012 * Math.max(0, c)); return [x + s * (r0 + k * 0.04 * F + f) + q * k * 0.008, y, SZ + c * (r0 + k * (c > 0 ? 0.044 : 0.115) * F + f) - k * 0.012]; }, true), i => { const [v, inn] = rows[Math.floor(i / (nu + 1))]; return !inn && v > 0.845 && v < 0.97 ? [(i % (nu + 1)) / nu * 12, (v - 0.846) / 0.119] : null; }) };
}
export const wSleeve = (s: string): PutOpt['skin'] => (_x, y, z) => { const k = clamp((SZ - z - 0.04) / 0.1, 0, 1) * clamp((1.02 - y) / 0.12, 0, 1); return y > EY - 0.036 ? (y > 1.2 ? bl('arm' + s, 'chest', 0) : bl('fore' + s, 'arm' + s, (y - EY + 0.035) / 0.07)) : [['fore' + s, 1 - k], ['sleeve' + s, k]]; };
/** 给带状几何写入纹样坐标：f(u,v) -> [沿长度(1=一个花纹), 横向 0..1]；返回可直接传给 put 的 uv 设定 */
export const PAT: PutOpt['uv'] = [0, 0, 1, 1];
export const pattern = (g: Geo, f: (i: number) => [number, number] | null): Geo => { const n = g.attributes.position.count, U = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const p = f(i); U[i * 2] = p ? p[0] + 1 : -1; U[i * 2 + 1] = p ? -1.4 + 0.8 * p[1] : -1; } g.setAttribute('uv', new Float32BufferAttribute(U, 2)); return g; };
export { EY as ELBOW_Y, WY as WRIST_Y, KY as KNEE_Y, V0 };
void mesh;
