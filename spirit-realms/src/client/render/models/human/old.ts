/**
 * 旧身材的骨架与体表函数：52 套护甲按这套绝对坐标写成。
 * 新身材比例不同，护甲另配一份骨架绑定(Skel.suit)：同一批骨头，逆绑定 = 贴合缩放 × 旧绑定逆，护甲便自动跟着新比例走。
 */
import { Color, Matrix4 } from 'three';
import { TAU, clamp } from '../../../../shared/math';
import { col, mix, sheet, type BoneDef, type Paint, type PutOpt, type Rig, type V3 } from '../gear/mesh';
type Row = [name: string, parent: string | null, x: number, y: number, z: number];
const both = (n: string, p: string, x: number, y: number, z: number, side = true): Row[] => [[n + 'L', p + (side ? 'L' : ''), x, y, z], [n + 'R', p + (side ? 'R' : ''), -x, y, z]];
const SHOULDER: V3 = [0.156, 1.258, -0.008], HIP: V3 = [0.082, 0.83, 0];
/** 裙摆 8 片：角度(0=正前，逆时针到左侧) */
const SKIRT = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8), SKIRT_Y = [0.93, 0.64, 0.36];
const CAPE_X = [-0.13, 0, 0.13], CAPE_Y = [1.29, 0.98, 0.67];
const ROWS: Row[] = [
  ['root', null, 0, 0, 0], ['hips', 'root', 0, 0.86, 0], ['spine', 'hips', 0, 0.97, 0], ['chest', 'spine', 0, 1.1, 0], ['neck', 'chest', 0, 1.335, -0.012], ['head', 'neck', 0, 1.39, -0.005],
  ...both('arm', 'chest', ...SHOULDER, false), ...both('fore', 'arm', 0.156, 1.033, -0.008), ...both('hand', 'fore', 0.156, 0.818, -0.008), ...both('fing', 'hand', 0.156, 0.752, -0.002), ...both('sleeve', 'fore', 0.156, 0.9, -0.03),
  ...both('leg', 'hips', ...HIP, false), ...both('shin', 'leg', 0.082, 0.455, 0), ...both('foot', 'shin', 0.082, 0.08, -0.01),
  ...SKIRT.flatMap((a, i): Row[] => { const x = Math.sin(a), z = Math.cos(a); return [['sk' + i, 'hips', x * 0.115, SKIRT_Y[0], z * 0.095], ['skb' + i, 'sk' + i, x * 0.19, SKIRT_Y[1], z * 0.17]]; }),
  ...CAPE_X.flatMap((x, i): Row[] => [['ca' + i, 'chest', x, CAPE_Y[0], -0.1], ['cb' + i, 'ca' + i, x * 1.35, CAPE_Y[1], -0.15], ['cc' + i, 'cb' + i, x * 1.6, CAPE_Y[2], -0.19]]),
  ['ha0', 'head', 0, 1.62, -0.17], ['ha1', 'ha0', 0, 1.47, -0.22], ['ha2', 'ha1', 0, 1.3, -0.24], ['hlL', 'head', 0.145, 1.52, 0.05], ['hlR', 'head', -0.145, 1.52, 0.05], ['rbL', 'head', 0.05, 1.68, -0.16], ['rbR', 'head', -0.05, 1.68, -0.16],
  ['sash0', 'hips', 0.09, 0.93, 0.1], ['sash1', 'sash0', 0.1, 0.74, 0.13],
];
const order = new Map(ROWS.map((r, i) => [r[0], i]));
/** 护甲蓝图用的旧绑定（下标与 HUMAN_BONES 一一对应） */
export const SUIT_BONES: BoneDef[] = ROWS.map(r => ({ name: r[0], parent: r[1] === null ? -1 : order.get(r[1])!, m: new Matrix4().makeTranslation(r[2], r[3], r[4]) }));

// ───────── 蒙皮权重 ─────────
type W = [string, number][]; const bl = (a: string, b: string, k: number): W => k <= 0 ? [[a, 1]] : k >= 1 ? [[b, 1]] : [[a, 1 - k], [b, k]];
export const wTorso = (_x: number, y: number): W => y < 0.96 ? bl('hips', 'spine', (y - 0.9) / 0.09) : y < 1.17 ? bl('spine', 'chest', (y - 1.03) / 0.11) : bl('chest', 'neck', (y - 1.31) / 0.04);
export const wArm = (s: string) => (_x: number, y: number): W => y > 1.225 ? bl('arm' + s, 'chest', Math.min(0.5, (y - 1.225) / 0.11)) : y > 0.86 ? bl('fore' + s, 'arm' + s, (y - 1.0) / 0.07) : bl('hand' + s, 'fore' + s, (y - 0.805) / 0.03);
export const wLeg = (s: string) => (_x: number, y: number): W => y > 0.7 ? bl('leg' + s, 'hips', (y - 0.82) / 0.05) : y > 0.2 ? bl('shin' + s, 'leg' + s, (y - 0.41) / 0.09) : bl('foot' + s, 'shin' + s, (y - 0.08) / 0.05);
export const wSkirt = (x: number, y: number, z: number): W => { const a = ((Math.atan2(x, z) - Math.PI / 8 + TAU * 2) % TAU) / TAU * 8, i = Math.floor(a) % 8, f = a - Math.floor(a), j = (i + 1) % 8, k = clamp((SKIRT_Y[1] + 0.09 - y) / 0.18, 0, 1), h = clamp((y - 0.9) / 0.05, 0, 1); if (h >= 1) return [['hips', 1]]; if (h > 0) return [['hips', h], ['sk' + i, (1 - h) * (1 - f)], ['sk' + j, (1 - h) * f]]; return k <= 0 ? [['sk' + i, 1 - f], ['sk' + j, f]] : [['sk' + i, (1 - f) * (1 - k)], ['sk' + j, f * (1 - k)], ['skb' + i, (1 - f) * k], ['skb' + j, f * k]]; };
export const wCape = (x: number, y: number): W => { const t = clamp(x / (0.2 + (1.3 - y) * 0.16) + 1, 0, 2), i = Math.min(1, Math.floor(t)), f = t - i, r = clamp((CAPE_Y[0] - y) / 0.31, 0, 2.999), q = Math.floor(r), g = clamp((r - q - 0.6) / 0.4, 0, 1), P = ['ca', 'cb', 'cc'], A = P[Math.min(2, q)], B = P[Math.min(2, q + 1)]; return y > CAPE_Y[0] - 0.02 ? [['chest', 1]] : [[A + i, (1 - f) * (1 - g)], [A + (i + 1), f * (1 - g)], [B + i, (1 - f) * g], [B + (i + 1), f * g]]; };

/** 躯干半径 [y, rx, rz] */
const TOR: V3[] = [[0.79, 0.118, 0.092], [0.86, 0.127, 0.1], [0.93, 0.11, 0.088], [1.0, 0.115, 0.091], [1.1, 0.13, 0.1], [1.19, 0.143, 0.103], [1.245, 0.143, 0.096], [1.282, 0.118, 0.083], [1.31, 0.08, 0.068], [1.335, 0.052, 0.052]];
export const torsoR = (y: number): [number, number] => { let i = 0; while (i < TOR.length - 2 && y > TOR[i + 1][0]) i++; const a = TOR[i], b = TOR[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
/** 躯干前(+1)/后(-1)表面 z */
export const torsoZ = (x: number, y: number, o = 0, s = 1) => { const [rx, rz] = torsoR(y), k = clamp(x / (rx + o), -0.985, 0.985); return s * (rz + o) * Math.sqrt(1 - k * k); };
export const ringAt = (y: number, o: number, n: number): V3[] => { const [rx, rz] = torsoR(y); return Array.from({ length: n }, (_, i) => { const a = -(i / n) * TAU; return [Math.sin(a) * (rx + o), y, Math.cos(a) * (rz + o)] as V3; }); };
export const HC: V3 = [0, 1.548, 0.004];
/** 头面：方位角 az(0=正前,+=左侧)、仰角 el、外扩 o */
export const headP = (az: number, el: number, o = 0): V3 => { const ny = Math.sin(el), c = Math.cos(el), d = Math.max(0, -ny), kx = 1 - 0.3 * d ** 2, kz = 1 - 0.16 * d ** 1.8; return [HC[0] + Math.sin(az) * c * (0.152 + o) * kx, HC[1] + ny * ((ny < 0 ? 0.158 : 0.17) + o), HC[2] + Math.cos(az) * c * (0.154 + o) * kz + 0.014 * d]; };

const tc = new Color();
/** 广袖：顶点序 13 列 × 7 行(i/13 为行号)，flare 袖口放量，drop 袖兜下垂 */
export function wideSleeve(b: Rig, s: 'L' | 'R', c: Paint, o: PutOpt & { flare?: number; drop?: number; w?: number; hem?: (u: number) => number } = {}) {
  const q = s === 'L' ? 1 : -1, x = 0.156 * q, F = o.flare ?? 1, D = o.drop ?? 1, w = o.w ?? 0;
  b.put(sheet((u, v) => { const a = u * TAU, k = v ** 1.2, y = 1.05 - v * (0.2 + 0.05 * Math.cos(a)) - (o.hem?.(u) ?? 0) * v, d = Math.max(0, -Math.cos(a)); const j = 0.0445 + Math.min(1, v * 4) * 0.007; return [x + Math.sin(a) * (j + w + k * 0.022 * F), y - d * k * 0.13 * D, -0.008 + Math.cos(a) * (j + 0.001 + w + k * 0.05 * F) - k * 0.02 - d * k * 0.05 * F]; }, 12, 6), c, { ...o, skin: (_x, y, z) => { const k = clamp((-z - 0.05) / 0.1, 0, 1) * clamp((1.0 - y) / 0.1, 0, 1); return y > 1.0 ? bl('fore' + s, 'arm' + s, (y - 1.0) / 0.07) : [['fore' + s, 1 - k], ['sleeve' + s, k]]; } });
}

/** 披风：贴背三列骨骼 */
export function cape(b: Rig, c: string, O: { trim: string; dark?: string }, torn = false, o: { len?: number; w?: number; paint?: Paint; off?: number } = {}) {
  const L = o.len ?? 0.78, W0 = o.w ?? 0.17, of = o.off ?? 0;
  b.put(sheet((u, v) => { const y = 1.315 - v * L * (torn ? 1 - 0.13 * (Math.abs(((u * 6) % 2) - 1)) * v : 1), x = (u - 0.5) * 2 * (W0 + v * 0.13), a = x / 0.32; return [x, y, -0.098 - of - v * 0.15 + 0.055 * a * a * (1 - v * 0.75) + 0.012 * Math.sin(u * 19) * v]; }, 14, 9), o.paint ?? ((_x, y, _z, i) => { const u = (i % 15) / 14, e = u < 0.05 || u > 0.95 || y < 1.315 - L + 0.09; return tc.copy(col(e && !torn ? O.trim : c)).lerp(col(O.dark ?? '#1a1420'), clamp((1.3 - y) * 0.55, 0, 0.5) * (e ? 0.3 : 1)); }), { skin: (x, y) => wCape(x, y) });
}
