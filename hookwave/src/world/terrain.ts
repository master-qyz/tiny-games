// 高度场：岛屿、海床、钓点水深的唯一来源。纯逻辑，Node、Worker、主线程共用。
// 流程：每岛先在粗格上定轮廓与到岸距离、按河流下切方程长出脊谷 → 在 1.5 米细格上叠岸线、滩、礁台、台地 → 合成全域场与有符号距离。
// 细格以 768 米见方的「片」存放，只覆盖岛屿周围；片外由 6 米全域格表达。渲染层直接读同一份数组，因此画面、碰撞、植被、海浪一致。
import { clamp, lerp, smooth, TAU } from '../core/math';
import { Rng } from '../core/rng';
import type { IslandDef, RegionDef } from '../core/types';
import type { HeightField } from './api';
import { harborPad, landmarkSpot, type HarborPad } from '../render/land/api';
import { buildMono, fbm, n2, ridge, type Mono, type MonoMesh, type SkyTop } from './terrain-mono';

/** 细格边长、全域格点数（6 米）、格点原点；一片的顶点数与格数 */
export const CELL = 1.5, GN = 1024, GSTEP = 4, ORG = -3072, SPAN = 6144, TN = 513, TC = 512;
export interface Tile { ix: number; iz: number; /** 含岩体顶面的查询高度 */ t: Float32Array; /** 只有地面、供网格渲染 */ g: Float32Array; /** 遮罩：各地貌含义不同（沟谷湿润、熔岩、晶脉） */ m: Uint8Array }
export interface Own { id: string; def: IslandDef; pad: HarborPad | null; lm: { x: number; z: number; y: number } | null; cx: number; cz: number; half: number; tiles: Tile[]; monos: Mono[]; meshes: MonoMesh[]; floes: { x: number; z: number; r: number; k: number; yaw: number }[] }
export interface LandField extends HeightField { /** 全域地面（不含岩体） */ g: Float32Array; tiles: Tile[]; owners: string[]; own: Own[]; sdfAt(x: number, z: number): number; groundAt(x: number, z: number): number }
export const shown = (d: IslandDef, f: Record<string, number>) => !(d.hiddenIf && f[d.hiddenIf]) && !(d.shownIf && !f[d.shownIf]);
const smin = (a: number, b: number, k: number) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return lerp(b, a, h) - k * h * (1 - h); };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

// ───── 到岸距离：记最近过零点坐标，来回扫两遍 ─────
function sweep(px: Float32Array, pz: Float32Array, n: number) {
  const BIG = 1e9, dist = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) { if (px[k]! < -1e8) dist[k] = BIG; else { const x = px[k]! - (k % n), z = pz[k]! - ((k / n) | 0); dist[k] = x * x + z * z; } }
  const take = (k: number, i: number, j: number, q: number) => { const a = px[q]!; if (a < -1e8) return; const x = a - i, z = pz[q]! - j, d = x * x + z * z; if (d < dist[k]!) { dist[k] = d; px[k] = a; pz[k] = pz[q]!; } };
  for (let j = 0; j < n; j++) { const r = j * n;
    for (let i = 0; i < n; i++) { const k = r + i; if (j) { take(k, i, j, k - n); if (i) take(k, i, j, k - n - 1); if (i < n - 1) take(k, i, j, k - n + 1); } if (i) take(k, i, j, k - 1); }
    for (let i = n - 2; i >= 0; i--) take(r + i, i, j, r + i + 1); }
  for (let j = n - 1; j >= 0; j--) { const r = j * n;
    for (let i = n - 1; i >= 0; i--) { const k = r + i; if (j < n - 1) { take(k, i, j, k + n); if (i) take(k, i, j, k + n - 1); if (i < n - 1) take(k, i, j, k + n + 1); } if (i < n - 1) take(k, i, j, k + 1); }
    for (let i = 1; i < n; i++) take(r + i, i, j, r + i - 1); }
  return dist;
}
/** v>0 为陆。返回海为正的距离（米） */
function signedDist(v: Float32Array, n: number, cell: number): Float32Array {
  const px = new Float32Array(n * n).fill(-1e9), pz = new Float32Array(n * n);
  const put = (k: number, i: number, j: number, x: number, z: number) => { const a = px[k]!, d = (x - i) ** 2 + (z - j) ** 2; if (a < -1e8 || d < (a - i) ** 2 + (pz[k]! - j) ** 2) { px[k] = x; pz[k] = z; } };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, a = v[k]!;
    if (i < n - 1) { const b = v[k + 1]!; if (a > 0 !== b > 0) { const t = a / (a - b); put(k, i, j, i + t, j); put(k + 1, i + 1, j, i + t, j); } }
    if (j < n - 1) { const b = v[k + n]!; if (a > 0 !== b > 0) { const t = a / (a - b); put(k, i, j, i, j + t); put(k + n, i, j + 1, i, j + t); } }
  }
  const d = sweep(px, pz, n); for (let k = 0; k < n * n; k++) d[k] = Math.min(4000, Math.sqrt(d[k]!) * cell) * (v[k]! > 0 ? -1 : 1);
  return d;
}

// ───── 河流下切（隐式解）：抬升 U 与沿汇水方向的侵蚀平衡，得到真实的树枝状沟谷与刀脊 ─────
function erode(n: number, cell: number, d: Float32Array, h: Float32Array, U: Float32Array, o: { it: number; k: number; dt: number; talus: number; diff: number }): Float32Array {
  const N = n * n, land: number[] = []; for (let k = 0; k < N; k++) if (d[k]! < 0) land.push(k); else h[k] = 0;
  const rcv = new Int32Array(N), rd = new Float32Array(N), nd = new Uint8Array(N), A = new Float32Array(N), q = new Int32Array(land.length), OFF = [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1], L = land.length, D2 = cell * Math.SQRT2, tmp = new Float32Array(N);
  for (let it = 0; it < o.it; it++) {
    for (let a = 0; a < L; a++) { nd[land[a]!] = 0; }
    for (let a = 0; a < L; a++) { const k = land[a]!, hk = h[k]!; let best = 0, r = k, dd = cell; for (let c = 0; c < 8; c++) { const m = k + OFF[c]!, ds = c < 4 ? cell : D2, s = (hk - h[m]!) / ds; if (s > best) { best = s; r = m; dd = ds; } } rcv[k] = r; rd[k] = dd; if (r !== k) nd[r]!++; A[k] = cell * cell; }
    let head = 0, tail = 0; for (let a = 0; a < L; a++) { const k = land[a]!; if (!nd[k]) q[tail++] = k; }
    while (head < tail) { const k = q[head++]!, r = rcv[k]!; if (r !== k && d[r]! < 0) { A[r]! += A[k]!; if (--nd[r]! === 0) q[tail++] = r; } }
    for (let a = tail - 1; a >= 0; a--) { const k = q[a]!, r = rcv[k]!; if (r === k) { h[k]! += o.dt * U[k]!; continue; } const F = (o.k * o.dt * Math.sqrt(A[k]!)) / rd[k]!; h[k] = Math.min((h[k]! + o.dt * U[k]! + F * h[r]!) / (1 + F), h[r]! + o.talus * rd[k]!); }
    if (o.diff) { for (let a = 0; a < L; a++) { const k = land[a]!; tmp[k] = (h[k - 1]! + h[k + 1]! + h[k - n]! + h[k + n]!) * 0.25; } for (let a = 0; a < L; a++) { const k = land[a]!; h[k] = lerp(h[k]!, tmp[k]!, o.diff); } }
  }
  return A;
}

// ───── 每岛的规划 ─────
const hashN = (d: IslandDef) => d.seed * 13.37;
/** 渡口前的航道：返回 [权重, 目标高度] */
const basin = (p: HarborPad, x: number, z: number, o: { w: number; y: number }) => {
  const dx = x - p.x, dz = z - p.z, t = Math.hypot(dx, dz), a = dx * p.dir[0] + dz * p.dir[1], b = Math.abs(dx * p.dir[1] - dz * p.dir[0]), s = t - p.pad;
  if (a <= 0 || s <= 0) { o.w = 0; return; }
  o.w = smooth(0.12, 0.42, a / t) * (1 - smooth(p.pad + 26, p.pad + 64, b)); o.y = s < 13 ? 2.2 - s * 0.52 : -4.56 - (s - 13) * 0.05; // 停泊处（台缘外 16 米）至少 4.6 米深
};
/** 玩家多半从哪边来：有港口的朝港口，没有的朝海域中心。拱与主柱按这个方向摆剪影 */
export const faceDir = (d: IslandDef) => (d.harbor ? d.harbor.angle : Math.atan2(-d.z, -d.x));
/** 横纹砂岩群柱。高宽比 2:1~4:1，柱间留出不小于柱宽的水道，每岛一座贯通的拱站在侧翼，让天从洞里透出来 */
function addTowers(d: IslandDef, r: Rng, pad: HarborPad | null, lm: { x: number; z: number } | null, out: Mono[]) {
  const ok = (x: number, z: number, R: number) => { if (pad) { if (Math.hypot(x - pad.x, z - pad.z) < pad.pad + R * 1.4 + 9) return false; const a = (x - pad.x) * pad.dir[0] + (z - pad.z) * pad.dir[1], b = Math.abs((x - pad.x) * pad.dir[1] - (z - pad.z) * pad.dir[0]); if (a > -10 && b < pad.pad + R * 1.4 + 14) return false; } return !lm || Math.hypot(x - lm.x, z - lm.z) > R * 1.3 + 17; };
  const put = (dx: number, dz: number, R: number, H: number, o: Partial<Mono> = {}) => { const t = r.next(); out.push({ kind: 'tower', x: d.x + dx, z: d.z + dz, y0: -Math.max(16, 8 + R * 0.4), y1: H, r: R, seed: r.int(1, 9999), ax: r.range(0.84, 1.2), rot: r.range(0, TAU), sq: r.range(0.1, 0.5), lean: [r.range(-0.05, 0.05) * H, r.range(-0.05, 0.05) * H], form: H < 60 ? (t < 0.6 ? 'mush' : 'cake') : t < 0.3 ? 'mush' : t < 0.58 ? 'cake' : t < 0.8 ? 'pillar' : 'butte', ...o }); };
  const f = faceDir(d), cf = Math.cos(f), sf = Math.sin(f), side = d.seed % 4 < 2 ? 1 : -1, span = clamp(d.r * 0.14, 17, 34), AH = clamp(d.h * 0.42, 42, 88);
  const bow = (al: number, ac: number, W: number, H: number) => { const x = d.x + cf * al - sf * ac, z = d.z + sf * al + cf * ac; if (!ok(x, z, W * 1.5)) return false; out.push({ kind: 'arch', x, z, y0: -16, y1: H, r: W, a: W * 0.62, rot: Math.PI / 2 - f + r.range(-0.22, 0.22), seed: r.int(1, 9999) }); return true; };
  const S: Record<string, [number, number, number, number, Partial<Mono>?][]> = {
    drumstick: [[4, -4, 33, 1, { form: 'mush', lean: [7, -5], ax: 1.05 }], [-66, 34, 22, 0.44, { form: 'cake' }], [58, 50, 17, 0.26, { form: 'mush' }]],
    keyhole: [[-78, -10, 31, 1, { form: 'butte', ax: 0.9 }], [84, -30, 27, 0.8, { form: 'cake' }], [74, 62, 18, 0.42, { form: 'mush' }]],
    slotcanyon: [[-52, -14, 44, 0.92, { form: 'pillar', ax: 0.72, rot: 0.12, sq: 0.6 }], [58, 16, 46, 1, { form: 'butte', ax: 0.72, rot: 0.1, sq: 0.6 }], [146, -56, 25, 0.45, { form: 'mush' }], [-150, 50, 26, 0.5, { form: 'cake' }]],
    bigmushroom: [[0, 0, 31, 1, { form: 'mush', lean: [6, -3] }], [-64, 34, 17, 0.46, { form: 'mush' }], [56, 52, 13, 0.3, { form: 'mush' }]],
    slouch: [[-6, 6, 38, 1, { form: 'cake', lean: [22, 6] }], [76, -46, 25, 0.56, { form: 'cake' }], [-82, -50, 18, 0.36, { form: 'mush' }]],
  };
  // 拱先占位：主拱在来向的侧翼，差不多齐着柱群前沿
  const tryBow = (list: [number, number, number, number][]) => list.some(([al, ac, W, H]) => bow(al, ac, W, H));
  if (d.id === 'keyhole') bow(d.r * 0.1, 4, 36, 92); else tryBow([1, -1, 1, -1].map((k, i) => [d.r * (0.36 - 0.24 * i), side * k * d.r * (0.72 + 0.06 * i), span, AH] as [number, number, number, number]));
  if (d.r > 190) tryBow([[-d.r * 0.3, -side * d.r * 0.82, span * 0.72, AH * 0.62], [-d.r * 0.6, -side * d.r * 0.6, span * 0.72, AH * 0.62]]);
  const gap = (x: number, z: number, R: number) => out.every((m) => Math.hypot(m.x - d.x - x, m.z - d.z - z) > (m.kind === 'arch' ? m.r * 1.7 + R * 1.3 + 6 : (m.r + R) * 1.08 + Math.min(m.r, R) * 1.5));
  for (const [x, z, R, h, o] of S[d.id] ?? []) if (ok(d.x + x, d.z + z, R)) put(x, z, R, d.h * h, o);
  const want = d.id === 'toyblocks' ? 15 : Math.round(d.r / 19) + 2; let first = !S[d.id];
  for (let i = 0; i < 520 && out.length < want; i++) {
    const a = r.next() * TAU, q = first ? r.range(0, 0.3) : Math.sqrt(r.next()), H = first ? d.h : d.h * lerp(0.82, 0.16, clamp(q * r.range(0.6, 1.3))) * r.range(0.8, 1.1), R = clamp(H / (2 * r.range(1.7, 3.1)), 8, d.r * 0.2), x = Math.cos(a) * q * (d.r * 0.92 - R), z = Math.sin(a) * q * (d.r * 0.92 - R);
    if (!ok(d.x + x, d.z + z, R) || !gap(x, z, R)) continue;
    put(x, z, R, H, d.id === 'toyblocks' ? { sq: 0.7, form: r.chance(0.7) ? 'cake' : 'mush', rot: r.range(-0.3, 0.3) } : first ? { form: r.pick(['cake', 'butte', 'mush'] as const) } : {}); first = false;
  }
}
function addIce(d: IslandDef, r: Rng, pad: HarborPad | null, lm: { x: number; z: number } | null, out: Mono[]) {
  const back = pad ? [-pad.dir[0], -pad.dir[1]] : [0, 0], R = d.r, sh = pad ? Math.max(0, pad.pad + 20 + R * 0.62 - R * 0.8) : 0, bx = d.x + back[0]! * sh, bz = d.z + back[1]! * sh, big = d.r > 300;
  const flat = (H: number): Mono['flat'] => (lm ? [lm.x, lm.z, 15, H + 3] : undefined), sl = (x: number, z: number, r0: number, H: number, o: Partial<Mono> = {}) => out.push({ kind: 'slab', x, z, y0: -46, y1: H, r: r0, seed: r.int(1, 9999), ax: 1, rot: 0, ...o }), sp = (x: number, z: number, r0: number, H: number, o: Partial<Mono> = {}) => out.push({ kind: 'spire', cls: 1, x, z, y0: 6, y1: H, r: r0, seed: r.int(1, 9999), ax: r.range(0.8, 1.3), rot: r.range(0, 3), ...o });
  if (d.id === 'bluegate') { sl(d.x - 88, d.z + 6, 92, 64, { ax: 0.72 }); sl(d.x + 92, d.z - 14, 84, 52, { ax: 0.8, flat: flat(52) }); sp(d.x - 100, d.z + 10, 58, d.h, { ax: 0.8 }); sp(d.x + 104, d.z - 44, 34, d.h * 0.62); }
  else if (big) { sl(d.x, d.z, R * 0.86, 46, { ax: 1.3, rot: 0.5, flat: flat(46) }); for (const [x, z, q, h, a] of [[-84, 46, 128, 1, 1.35], [92, -56, 104, 0.72, 1.3], [-190, 112, 66, 0.42, 1.2], [196, -112, 60, 0.36, 1.2], [-20, 110, 56, 0.4, 1]] as const) sp(d.x + x, d.z + z, q, d.h * h, { ax: a, rot: 0.5, y0: 30 }); }
  else { const H = clamp(d.h * 0.3, 20, 48); sl(bx, bz, R * 0.66, H, { ax: r.range(0.9, 1.2), rot: r.range(0, 3), flat: flat(H) }); const n = d.id === 'icebox' ? 6 : 3;
    for (let i = 0, k = 0; i < 90 && k < n; i++) { const a = r.next() * TAU, q = R * r.range(0.1, 0.42), x = bx + Math.cos(a) * q, z = bz + Math.sin(a) * q, h = k ? d.h * r.range(0.45, 0.8) : d.h, w = clamp(h * 0.42, 16, 60); if ((lm && Math.hypot(x - lm.x, z - lm.z) < w * 1.2 + 20) || out.some((m) => m.kind === 'spire' && Math.hypot(m.x - x, m.z - z) < (m.r + w) * 0.72)) continue; sp(x, z, w, h, { y0: H * 0.6 }); k++; } }
  { const f = faceDir(d), k = d.seed % 4 < 2 ? 1 : -1, W = clamp(R * 0.17, 20, 40); // 冰拱：水道旁一座蓝得发亮的门
    for (const [da, q] of [[k * 0.95, 1.12], [-k * 0.95, 1.12], [k * 1.3, 1.16], [-k * 1.4, 1.2], [k * 1.6, 1.3]] as const) { const x = d.x + Math.cos(f + da) * R * q, z = d.z + Math.sin(f + da) * R * q; if ((pad && Math.hypot(x - pad.x, z - pad.z) < pad.pad + W * 1.8 + 34) || out.some((m) => Math.hypot(m.x - x, m.z - z) < m.r * (m.kind === 'slab' ? 1.15 : 0.9) + W * 1.5)) continue; out.push({ kind: 'arch', cls: 1, form: 'karst', ax: da > 0 ? 1 : -1, x, z, y0: -40, y1: W * 2.75, r: W, a: W * 0.75, rot: Math.PI / 2 - f + da * 0.3, seed: r.int(1, 9999) }); break; } }
  for (let i = 0; i < (big ? 9 : 6); i++) { const a = r.next() * TAU, q = R * r.range(1.02, 1.3), x = d.x + Math.cos(a) * q, z = d.z + Math.sin(a) * q; if (pad && (x - pad.x) * pad.dir[0] + (z - pad.z) * pad.dir[1] > -40 && Math.abs((x - pad.x) * pad.dir[1] - (z - pad.z) * pad.dir[0]) < pad.pad + 70) continue; r.chance(0.5) ? sl(x, z, r.range(16, 34), r.range(7, 20), { y0: -30 }) : sp(x, z, r.range(12, 24), r.range(14, 34), { y0: -22 }); }
}
/** 风暴岬：几堵并排的巨崖，壁立、顶面顺着岩层斜下去，崖间是刀劈的水道；外海散几根残柱，侧翼一座拱 */
function addStorm(d: IslandDef, r: Rng, pad: HarborPad | null, lm: { x: number; z: number } | null, out: Mono[]) {
  const f = faceDir(d), cf = Math.cos(f), sf = Math.sin(f), sd = d.seed % 4 < 2 ? 1 : -1;
  const ok = (x: number, z: number, R: number) => { if (pad) { if (Math.hypot(x - pad.x, z - pad.z) < pad.pad + R + 8) return false; const a = (x - pad.x) * pad.dir[0] + (z - pad.z) * pad.dir[1], b = Math.abs((x - pad.x) * pad.dir[1] - (z - pad.z) * pad.dir[0]); if (a > -8 && b < pad.pad + R + 12) return false; } return (!lm || Math.hypot(x - lm.x, z - lm.z) > R + 17) && out.every((m) => Math.hypot(m.x - x, m.z - z) > (m.r + R) * 1.12 + 5); };
  const put = (al: number, ac: number, R: number, H: number, o: Partial<Mono> = {}) => { const x = d.x + cf * al - sf * ac, z = d.z + sf * al + cf * ac; if (!ok(x, z, R * (o.kind === 'arch' ? 1.5 : 1.1))) return false; out.push({ kind: 'tower', x, z, y0: -Math.max(18, R * 0.5), y1: H, r: R, seed: r.int(1, 9999), form: 'cliff', sq: 0.55, ax: r.range(0.72, 0.92), rot: Math.PI / 2 - f + Math.PI / 2 + r.range(-0.3, 0.3), ...o }); return true; };
  if (d.id === 'thunderdrum' || d.id === 'oldcoil' || d.id === 'conductor' || d.id === 'brokenbridge') for (const [al, ac] of [[0.34, 0.86], [0.1, 0.95], [-0.2, 1]] as const) if (put(al * d.r, sd * ac * d.r, 24, clamp(d.h * 0.42, 44, 74), { kind: 'arch', form: undefined, a: 17, rot: Math.PI / 2 - f + r.range(-0.2, 0.2) })) break;
  const n = d.r > 170 ? 6 : 4; // 主崖最高，向两翼跌落
  for (let i = 0, k = 0; i < 240 && k < n; i++) { const w = k ? r.range(-1, 1) : -sd * 0.18, H = d.h * (k ? lerp(0.86, 0.34, Math.abs(w)) * r.range(0.8, 1.1) : 1), R = clamp(k ? d.r * r.range(0.13, 0.24) : d.r * 0.29, 16, H * 0.62 + 8), al = k ? r.range(-0.62, 0.42) * d.r : -0.16 * d.r - (i > 40 ? r.range(0, 0.4) * d.r : 0); if (put(al, (k ? w * 0.8 : w + (i > 40 ? r.range(-0.4, 0.4) : 0)) * d.r, R, H)) k++; }
  for (let i = 0, k = 0; i < 60 && k < 6; i++) { const a = r.next() * TAU, q = d.r * r.range(0.9, 1.25), H = r.range(16, 58), R = H * r.range(0.17, 0.26); if (put(Math.cos(a) * q, Math.sin(a) * q, R, H, { form: r.chance(0.6) ? 'cliff' : 'pillar', ax: 1 })) k++; }
}

// ───── 粗格：轮廓、山形 ─────
interface Coarse { n: number; cell: number; x0: number; z0: number; d: Float32Array; e: Float32Array; fl: Float32Array }
const capsule = (x: number, z: number, ax: number, az: number, bx: number, bz: number, r0: number, r1: number) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return lerp(r0, r1, t) - Math.hypot(x - ax - dx * t, z - az - dz * t); };
/** 归岛轮廓暗合一条朝北的大鱼：北端月牙湾是嘴，两侧沙嘴是胸鳍，南端两岬是尾。[朝北位置, 半宽] */
const HOME_W: [number, number][] = [[-1.08, 0], [-0.98, 0.22], [-0.86, 0.4], [-0.72, 0.36], [-0.56, 0.23], [-0.36, 0.3], [-0.06, 0.5], [0.24, 0.62], [0.54, 0.62], [0.76, 0.55], [0.9, 0.3], [0.97, 0]];
function homeOutline(x: number, z: number, r: number): number {
  const u = -z / r, a = Math.abs(x) / r; let w = 0; for (let i = 0; i + 1 < HOME_W.length; i++) { const p = HOME_W[i]!, q = HOME_W[i + 1]!; if (u >= p[0] && u < q[0]) w = lerp(p[1], q[1], smooth(0, 1, (u - p[0]) / (q[0] - p[0]))); }
  let f = Math.min((w - a) * r * 0.8, (0.98 - Math.abs(u + 0.06)) * r);
  f = smin(f, (Math.hypot(a, (u + 1.06) * 0.8) - 0.21) * r, 14); // 尾叉之间的小湾
  f = smax(f, capsule(a, u, 0.5, 0.62, 0.6, 0.94, 0.12, 0.085) * r, 14); f = smax(f, capsule(a, u, 0.6, 0.94, 0.49, 1.12, 0.085, 0.045) * r, 8); // 环抱港口的两岬
  return smax(f, capsule(a, u, 0.5, 0.16, 0.83, -0.1, 0.1, 0.025) * r, 12);
}
/** 热带高岛的双尖峰：站在主峰的位置，山体在它脚下让低一截，中间的石窗才露在天上。[x, z, 底半宽, 山脚高, 峰高, 朝向] */
const hornOf = (d: IslandDef): [number, number, number, number, number, number] | null => { if (d.kind !== 'tropical' || d.h < 40) return null; const a = faceDir(d), sd = d.seed % 4 < 2 ? 1 : -1, tw = d.id === 'doubletop', u = tw ? 0.02 : -0.27 * sd, w = tw ? 0 : 0.12, R = tw ? 32 : clamp(d.r * 0.21, 36, 52); return [d.x + (-Math.sin(a) * u - Math.cos(a) * w) * d.r, d.z + (Math.cos(a) * u - Math.sin(a) * w) * d.r, R, d.h * 0.42, d.h * 0.42 + R * (tw ? 2.6 : 3.05), Math.atan2(-Math.cos(a) * sd, -Math.sin(a) * sd)]; };
/** 白沙湾：来向偏一侧的圆弧大湾，水下是潟湖。[心 x, 心 z, 半径] */
const bayOf = (d: IslandDef): [number, number, number] | null => { if (d.kind !== 'tropical' || d.id === 'sugarspit' || d.r < 120) return null; const a = faceDir(d) + (d.seed % 4 < 2 ? 0.78 : -0.78), q = d.r * 1.02; return [d.x + Math.cos(a) * q, d.z + Math.sin(a) * q, d.r * 0.36]; };
function shapeCoarse(own: Own): Coarse {
  const d = own.def, big = own.half > 400, n = big ? 257 : 193, cell = (own.half * 2) / (n - 1), x0 = own.cx - own.half, z0 = own.cz - own.half, N = n * n, f = new Float32Array(N), s = hashN(d), r = d.r, k = d.kind, rg = new Rng(d.seed * 77 + 5), pad = own.pad, lm = own.lm, bs = { w: 0, y: 0 };
  const bay = bayOf(d), towers = own.monos.filter((m) => m.kind === 'tower' || m.kind === 'blade'), ice = k === 'ice', skirt = towers.map((m) => (m.seed % 7 < 5 ? 1 : 0));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const X = x0 + i * cell, Z = z0 + j * cell; let x = X - d.x, z = Z - d.z; const wx = fbm(X / (r * 0.8) + s, Z / (r * 0.8), 3), wz = fbm(X / (r * 0.8), Z / (r * 0.8) + s + 40, 3); let v: number;
    if (k === 'home') { x += wx * 26; z += wz * 26; v = homeOutline(x, z, r); }
    else if (d.id === 'sugarspit') { x += wx * 26; z += wz * 26; const a = Math.atan2(z + 26, x - 14), q = Math.hypot(x - 14, z + 26), t = Math.abs(((a - 1.9 + Math.PI * 3) % TAU) - Math.PI); v = lerp(34, -26, smooth(1.35, 2.35, t)) + 14 * Math.cos(a * 2 + 1) - Math.abs(q - r * 0.56) * 0.9; }
    else if (k === 'mesa' || k === 'storm') { v = -60; for (let t = 0; t < towers.length; t++) { const m = towers[t]!, blade = m.kind === 'blade'; if (blade) { const c = Math.cos(m.rot!), q = Math.sin(m.rot!), dx = X - m.x, dz = Z - m.z, u = dx * c - dz * q, w = dx * q + dz * c, e = Math.sqrt(clamp(1 - (u / m.r) ** 2)); v = Math.max(v, Math.min(m.r * 1.04 - Math.abs(u), 13 - Math.max(-w - m.y1 * 0.5 * e, w - m.y1 * 0.24 * e)) + wx * 22); } else if (skirt[t]) v = smax(v, m.r * 1.1 + 13 + wx * 30 - Math.hypot(X - m.x, Z - m.z), 12); } if (k === 'storm') v = smax(v, r * 0.5 - Math.hypot(x, z) + wx * 40, 10); }
    else if (ice || k === 'sky') v = -60;
    else if (k === 'wreck') { x += wx * r * 0.5; z += wz * r * 0.5; const q = Math.hypot(x, z), a = Math.atan2(z, x); v = r * (0.6 + 0.16 * Math.sin(a * 2 + s) + 0.1 * Math.sin(a * 3 + s * 2)) - q + n2(X / 38 + s, Z / 38) * 15; v = smax(v, (0.05 * r * (1 + n2(X / 60, Z / 60 + s)) - Math.abs(q - r * (0.88 + 0.07 * Math.sin(a * 2 + 1)))) * 0.7 - 30 * smooth(0.1, 0.5, Math.abs(((a - s + Math.PI * 40) % TAU) - Math.PI) - 0.75), 6); }
    else { x += wx * r * (k === 'volcano' ? 0.16 : 0.3); z += wz * r * (k === 'volcano' ? 0.16 : 0.3); const q = Math.hypot(x, z), a = Math.atan2(z, x), ca = Math.cos(a), sa = Math.sin(a); v = r * (0.8 + (k === 'tropical' ? 0.17 : 0.09) * n2(ca * 1.2 + s, sa * 1.2) + 0.07 * n2(ca * 3 + s, sa * 3 + 7)) - q; if (bay) v = smin(v, Math.hypot(X - bay[0], Z - bay[1]) - bay[2], 22); }
    if (pad) { const pn = n2(X / 26 + s, Z / 26) * 9; v = smax(v, pad.pad + 15 + pn - Math.hypot(X - pad.x, Z - pad.z), 16); const b = ice ? 0.5 : 0.28; v = smax(v, capsule(X, Z, pad.x, pad.z, lerp(d.x, pad.x, b), lerp(d.z, pad.z, b), pad.pad * 1.05, r * (ice ? 0.24 : 0.2)) + pn, 14); basin(pad, X, Z, bs); if (bs.w > 0) v = Math.min(v, lerp(v, pad.pad + 3 - Math.hypot(X - pad.x, Z - pad.z), bs.w)); }
    if (lm && !ice && k !== 'sky') v = smax(v, 25 + n2(X / 20, Z / 20 + s) * 6 - Math.hypot(X - lm.x, Z - lm.z), 12);
    f[j * n + i] = i === 0 || j === 0 || i === n - 1 || j === n - 1 ? -20 : v;
  }
  const D = signedDist(f, n, cell), e = new Float32Array(N), fl = new Float32Array(N);
  if (k === 'mesa') { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let u = -400; for (const t of towers) { const q = Math.hypot(x0 + i * cell - t.x, z0 + j * cell - t.z) - t.r * 1.05; u = Math.max(u, -4.6 - Math.max(0, q) * 0.17 - Math.max(0, q - 60) * 0.3); } e[j * n + i] = u; } } // 石峰脚下的水深
  if (k === 'mesa' || k === 'storm' || ice || k === 'sky') return { n, cell, x0, z0, d: D, e, fl };
  const U = new Float32Array(N), P: [number, number, number, number][] = []; // 山峰 [x, z, 半径, 权]
  if (k === 'home') { P.push([lm!.x, lm!.z, 74, 1]); for (const [u, w, q] of [[0.52, 0.42, 46], [0.24, 0.62, 54], [-0.05, 0.74, 56], [-0.3, 0.66, 50]] as const) P.push([d.x + 10 * Math.sin(u * 9), d.z - u * r, q, w]); } // 一节一节的背脊
  else if (d.id === 'doubletop') P.push([d.x - 40, d.z + 8, 42, 1], [d.x + 34, d.z - 14, 38, 0.86]);
  else if (k === 'tropical' && d.h > 40) { // 剪影按来向设计：一主一次两座峰、中间一道鞍，主峰偏在一侧
    const a = faceDir(d), sd = d.seed % 4 < 2 ? 1 : -1, px = -Math.sin(a) * sd, pz = Math.cos(a) * sd, bx = Math.cos(a), bz = Math.sin(a), at = (u: number, w: number, q: number, k2: number) => P.push([d.x + (px * u - bx * w) * r, d.z + (pz * u - bz * w) * r, q * r, k2]);
    at(-0.24, 0.12, 0.2, 1); at(-0.02, 0.2, 0.15, 0.58); at(0.36, 0.04, 0.18, 0.6); at(-0.5, -0.1, 0.16, 0.34); at(0.1, 0.48, 0.2, 0.42);
  } else { const c = k === 'tropical' ? 5 : 3; for (let i = 0; i < c; i++) { const a = s + i * 2.4, q = r * (i ? 0.16 + 0.1 * i : 0.05); P.push([d.x + Math.cos(a) * q, d.z + Math.sin(a) * q, r * rg.range(0.24, 0.4), i ? rg.range(0.4, 0.8) : 1]); } }
  const crater = d.landmark === 'crater', cone = k === 'volcano', rough = k === 'wreck' ? 1 : 0;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const q = j * n + i; if (D[q]! >= 0) continue; const X = x0 + i * cell, Z = z0 + j * cell, di = -D[q]!; let u = 0.12;
    for (const [px, pz, pr, w] of P) { const t = ((X - px) ** 2 + (Z - pz) ** 2) / (pr * pr); u = Math.max(u, w / (1 + t * t * 0.5)); }
    u *= smooth(0, k === 'home' ? 46 : 34, di) * (0.75 + 0.5 * ridge(X / (r * 0.5) + s, Z / (r * 0.5), 3)); if (rough) u = ridge(X / 62 + s, Z / 62, 4) ** 2 * smooth(4, 60, di) * u; U[q] = u;
    if (cone) { const a = Math.hypot(X - d.x, Z - d.z) / r; e[q] = d.h * Math.pow(clamp(1 - a / 0.92), 1.85) * 1.22 + n2(X / 21, Z / 21) * d.h * 0.03 + (ridge(X / (r * 0.3) + s, Z / (r * 0.3), 3) - 0.5) * d.h * 0.16 * smooth(0.95, 0.3, a); } else e[q] = u * d.h * 0.35 + (1 + n2(X / 13 + s, Z / 13)) * 2;
  }
  const soft = k === 'home', A = erode(n, cell, D, e, U, cone ? { it: 26, k: 0.02, dt: 1, talus: 1.0, diff: 0.05 } : k === 'crystal' ? { it: 5, k: 0.002, dt: 1, talus: 1.3, diff: 0.5 } : { it: 34, k: soft ? 0.06 : k === 'tropical' ? 0.05 : 0.035, dt: d.h * 0.12, talus: soft ? 0.62 : k === 'tropical' ? 0.78 : 1.15, diff: soft ? 0.2 : k === 'tropical' ? 0.14 : 0.05 });
  let mx = 0; for (let q = 0; q < N; q++) mx = Math.max(mx, e[q]!);
  for (let q = 0; q < N; q++) { e[q] = d.h * Math.pow(e[q]! / Math.max(mx, 1e-3), rough ? 1.55 : k === 'tropical' && d.h > 40 ? 1.3 : 1); fl[q] = clamp((Math.log2(Math.max(1, A[q]! / (cell * cell))) - 2) / 7); }
  const hn = hornOf(d); if (hn) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i, t = Math.hypot(x0 + i * cell - hn[0], z0 + j * cell - hn[1]) / hn[2], cap = lerp(hn[3], d.h * 1.2, smooth(0.75, 2.1, t)); e[q] = smin(e[q]!, cap, 8); }
  if (crater) { const R = 74, X0 = (d.x - x0) / cell, Z0 = (d.z - z0) / cell; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i, t = Math.hypot(i - X0, j - Z0) * cell; if (t > R * 2.4) continue; const a = Math.atan2(j - Z0, i - X0), br = smooth(0.75, 0.1, Math.abs(((a - lavaAng(d) + Math.PI * 3) % TAU) - Math.PI)), rim = d.h * (0.97 - 0.075 * br + 0.045 * n2(Math.cos(a) * 2 + s, Math.sin(a) * 2)); e[q] = t < R ? rim - d.h * 0.13 * (1 - smooth(R * 0.35, R, t)) : lerp(rim, e[q]!, smooth(R, R * 2.4, t)); } }
  if (d.id === 'home' || k === 'home') { const q = Math.round((lm!.z - z0) / cell) * n + Math.round((lm!.x - x0) / cell); const add = d.h - 2 - e[q]!; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const X = x0 + i * cell, Z = z0 + j * cell, t = ((X - lm!.x) ** 2 + (Z - lm!.z) ** 2) / (62 * 62), c = j * n + i; if (D[c]! < 0) e[c]! += add * Math.exp(-t * 1.3) * smooth(0, 40, -D[c]!); } } // 灯塔山头必须是全岛最高处
  return { n, cell, x0, z0, d: D, e, fl };
}
/** 熔岩河：[起始方位差, 下坡后的岔开, 半宽米]。四面八方都看得见至少一条 */
const LAVA: [number, number, number][] = [[0, 0, 19], [0, 0.55, 12], [0, -0.46, 12], [2.05, 0.1, 17], [2.05, 0.62, 11], [-2.0, -0.1, 16], [-2.0, 0.5, 10], [3.6, 0, 9]];
const lavaAng = (d: IslandDef) => (d.id === 'bigmama' ? Math.atan2(-360, -440) : hashN(d) % TAU);
/** 三次 B 样条放大到细格（分两轴，二阶连续，不留粗格折痕） */
function upsample(c: Coarse, src: Float32Array, t: { ix: number; iz: number }): Float32Array {
  const n = c.n, idx = new Int32Array(TN * 4), jdx = new Int32Array(TN * 4), W = new Float32Array(TN * 4), V = new Float32Array(TN * 4), out = new Float32Array(TN * TN), row = new Float32Array(TN * n);
  const prep = (org: number, c0: number, I: Int32Array, w: Float32Array) => { for (let i = 0; i < TN; i++) { const p = (ORG + (org + i) * CELL - c0) / c.cell, b = Math.floor(p), f = p - b, g = 1 - f; w[i * 4] = (g * g * g) / 6; w[i * 4 + 1] = (4 - 6 * f * f + 3 * f * f * f) / 6; w[i * 4 + 2] = (4 - 6 * g * g + 3 * g * g * g) / 6; w[i * 4 + 3] = (f * f * f) / 6; for (let k = 0; k < 4; k++) I[i * 4 + k] = clamp(b - 1 + k, 0, n - 1); } };
  prep(t.ix, c.x0, idx, W); prep(t.iz, c.z0, jdx, V);
  for (let j = 0; j < n; j++) for (let i = 0; i < TN; i++) { const q = i * 4, b = j * n; row[j * TN + i] = src[b + idx[q]!]! * W[q]! + src[b + idx[q + 1]!]! * W[q + 1]! + src[b + idx[q + 2]!]! * W[q + 2]! + src[b + idx[q + 3]!]! * W[q + 3]!; }
  for (let j = 0; j < TN; j++) { const q = j * 4, a = jdx[q]! * TN, b = jdx[q + 1]! * TN, e = jdx[q + 2]! * TN, g = jdx[q + 3]! * TN; for (let i = 0; i < TN; i++) out[j * TN + i] = row[a + i]! * V[q]! + row[b + i]! * V[q + 1]! + row[e + i]! * V[q + 2]! + row[g + i]! * V[q + 3]!; }
  return out;
}

// ───── 细格：岸、滩、礁台、地貌细节 ─────
const terrace = (h: number, s: number, lip: number) => { const q = h / s, b = Math.floor(q), f = q - b; return (b + smooth(1 - lip, 1, f)) * s; };
type CellFn = (x: number, z: number, d: number, e: number, fl: number, o: { g: number; m: number }) => void;
function cellFn(own: Own): CellFn {
  const D = own.def, s = hashN(D), h = D.h, r = D.r, lava = lavaAng(D), bay = bayOf(D);
  /** 泻湖 → 礁坪 → 礁缘陡降 */
  const lagoon = (x: number, z: number, d: number, sand: number) => {
    const a = n2(x / 95 + s, z / 95), LW = lerp(26, 66, clamp(0.5 + a * 0.8)) * (0.45 + 0.55 * sand), pass = smooth(-0.15, 0.2, n2(x / 60 + 7, z / 60 + s)), knob = ridge(x / 15, z / 15 + s, 2);
    let y = -0.13 * Math.min(d, 7) - Math.max(0, d - 7) * lerp(0.4, 0.045, sand) * 1.1; y = Math.max(y, -3.4 - a * 1.2 - (1 - sand) * 3);
    const crest = -1.15 - 0.5 * knob; y = lerp(y, crest, smooth(LW * 0.7, LW * 0.95, d) * pass * 0.9); // 礁坪几乎贴着水面
    const out = d - LW - 9; if (out > 0) y = smin(y, -1.6 - out * 0.34 - out * out * 0.0016, 2.2) + knob * 1.7 * smooth(0, 26, out); y += knob * 0.5 * smooth(6, 24, d);
    // 礁坪外几弯露出水面的白沙洲；渡口正面留给船走
    const face = own.pad ? smooth(0.55, 0.95, Math.abs(((Math.atan2(z - D.z, x - D.x) - Math.atan2(own.pad.dir[1], own.pad.dir[0]) + Math.PI * 5) % TAU) - Math.PI)) : 1, bw = smooth(0.1, 0.36, n2(x / 62 + s * 3, z / 62)) * face * smooth(LW + 95, LW + 45, d); if (bw > 0) { const w = 8 + 9 * bw, dc = LW + 24 + 16 * n2(x / 88, z / 88 + s), e = (d - dc) / w; y = lerp(y, 0.62 - 0.9 * e * e, bw * Math.exp(-e * e * 0.55)); }
    return y;
  };
  switch (D.kind) {
    case 'tropical': case 'home': return (x, z, d, e, fl, o) => {
      const home = D.kind === 'home', cove = bay ? smooth(bay[2] * 1.75, bay[2] * 1.1, Math.hypot(x - bay[0], z - bay[1])) : 0, sand = Math.max(cove, D.id === 'sugarspit' || D.id === 'bigrib' ? 1 : smooth(-0.22, 0.12, n2(x / 150 + s, z / 150) + (home ? 0.2 : D.h > 110 ? -0.02 : 0.14))), di = -d; o.m = fl;
      if (d >= 0) { o.g = lagoon(x, z, d, sand); return; }
      const beach = 0.078 * di + 0.05 * Math.max(0, di - 9) + Math.max(0, di - 36) ** 2 * 0.018 + 0.4 * Math.exp(-(((di - 25) / 7) ** 2)) * (1 + 0.6 * n2(x / 17, z / 17 + s)), rock = di * 1.7 + ridge(x / 20, z / 20 + s, 3) * 5 * smooth(0, 8, di), amp = smooth(3, 30, e) * (home ? 0.35 : 1);
      const land = e + (fbm(x / 34 + s, z / 34, 3) * 4.2 + (ridge(x / 26, z / 26 + s, 3) - 0.5) * 5 * (1 - fl)) * amp + 1.4 * smooth(0, 26, di) + n2(x / 11, z / 11) * 0.35 * smooth(20, 45, di);
      o.g = smin(land, lerp(rock, beach, sand), 2.6 * smooth(0, 9, di) + 0.01);
    };
    case 'volcano': return (x, z, d, e, fl, o) => {
      const di = -d, dx = x - D.x, dz = z - D.z, q = Math.hypot(dx, dz), sand = smooth(-0.12, 0.16, n2(x / 170 + s, z / 170));
      if (d >= 0) { o.g = -lerp(0.62, 0.09, sand) * Math.min(d, 9) - Math.max(0, d - 9) * (0.26 + 0.12 * n2(x / 60 + s, z / 60)) + (ridge(x / 24 + s, z / 24, 3) - 0.4) * 3 * smooth(3, 22, d); o.m = 0; return; }
      const a = Math.atan2(dz, dx), wig = fbm(q / 90 + s, 3.3, 3) * 0.55; let ch = 9; for (let k = 0; k < LAVA.length; k++) { const t = Math.abs(((a - lava - LAVA[k]![0] - wig * (1 + (k % 3) * 0.3) - LAVA[k]![1] * smooth(0.2, 0.75, q / r) + Math.PI * 5) % TAU) - Math.PI) * q; ch = Math.min(ch, t / (LAVA[k]![2] * (0.55 + 0.6 * smooth(0.12, 0.8, q / r)))); }
      if (h < 100) ch = 9; // 只有大火山还淌着熔岩
      const cl = ridge(x / 9 + s, z / 9, 3), rock = 3 + di * 1.5 + ridge(x / 26, z / 26 + s, 2) * 9 * smooth(0, 10, di), beach = 0.1 * di + Math.max(0, di - 26) ** 2 * 0.03, amp = smooth(4, 40, e), flow = smooth(0.2, 0.62, n2(x / 70 + s * 2, z / 160) + 0.2);
      let g = e * 1.0 + 1.5 * smooth(0, 20, di) + (cl - 0.45) * lerp(1.2, 3.4, flow) * amp + (ridge(x / 46 + s, z / 46, 3) - 0.5) * 9 * amp * (1 - fl * 0.8); const lv = smooth(1, 0.35, ch); g += (smooth(2.1, 1.1, ch) - lv * 1.7) * 2.2; // 熔岩沟槽两侧堆起的堤
      if (D.id === 'saltpans') g = lerp(g, terrace(g, 3.4, 0.3), 0.85); if (D.landmark === 'pools') g = lerp(g, terrace(g, 8, 0.35), 0.6 * smooth(6, 16, g));
      o.g = smin(g, lerp(rock, beach, sand), 2 * smooth(0, 8, di) + 0.01); o.m = Math.max(lv, D.landmark === 'crater' ? smooth(66, 20, q) * smooth(0.3, 0.75, ridge(x / 17 + s, z / 17, 2)) * smooth(17, 24, q) : 0) * smooth(-2, 1, di);
    };
    case 'wreck': return (x, z, d, e, fl, o) => {
      const di = -d, kn = ridge(x / 13 + s, z / 13, 3); o.m = clamp(fl * 0.6 + n2(x / 30, z / 30 + s) * 0.6);
      if (d >= 0) { o.g = -0.05 * Math.min(d, 46) - 0.3 - Math.max(0, d - 46) * 0.42 + (kn - 0.55) * lerp(1.1, 4, smooth(20, 80, d)) * smooth(0, 14, d); return; }
      const bed = e + kn * 2.2 * smooth(2, 12, e), t = terrace(bed + n2(x / 40, z / 40 + s) * 1.5, 4.2, 0.24), flat = 0.06 * di + 0.5 * kn * smooth(2, 18, di); // 礁灰岩一层层错台
      o.g = smin(flat + lerp(bed, t, 0.8) * smooth(0, 26, di), di * 0.9 + 0.02 + Math.max(0, 1 - di / 9) * -di * 0.8, 0.8 * smooth(0, 5, di) + 0.01);
    };
    case 'crystal': case 'mirror': return (x, z, d, e, _fl, o) => {
      const di = -d, st = clamp(h / 11, 4.5, 11), sw = n2(x / 60 + s, z / 60) * st * 0.9, y = e * 0.98 + sw * smooth(2, 14, e) + di * 0.05;
      if (d >= 0) { const u = 0.055 * Math.min(d, 40) + Math.max(0, d - 40) * 0.45; o.g = -lerp(terrace(u, 1.5, 0.5), u, smooth(20, 44, d)) * 0.95 - 0.1 * d ** 0.5 + n2(x / 22, z / 22 + s) * 0.3 * smooth(0, 9, d); o.m = 0; return; }
      const q = y / st, f = q - Math.floor(q); o.g = Math.min(terrace(y, st, 0.34) + 0.32 * smooth(0, 0.16, f) * (1 - smooth(0.16, 0.42, f)) * st * 0.18 + 0.7 * smooth(0, 14, di), di * 0.55 + 0.04 * di * di); o.m = Math.exp(-(((f - 0.03) / 0.05) ** 2)) * smooth(2, 7, y) * smooth(0.05, 0.4, n2(x / 34, z / 34 + s)); // 釉台的唇口隐隐发光
    };
    default: { // 石峰、斜岩、冰、浮岛：地面只是裙脚
      const storm = D.kind === 'storm', ice = D.kind === 'ice';
      return (x, z, d, e, _fl, o) => {
        o.m = 0; if (D.kind === 'sky') { o.g = -9000; return; }
        if (d < 0) { const di = -d; o.g = storm ? Math.min(di * 0.7, 2.6 + 3.4 * ridge(x / 26 + s, z / 26, 3) + di * 0.03 + terrace(fbm(x / 50, z / 50 + s, 3) * 3, 1.2, 0.3)) : ice ? Math.min(di * 0.4, 1.9 + fbm(x / 40 + s, z / 40, 2) * 1.4 + di * 0.012) : smin(di * 0.1 + 0.014 * di * di, 6 + fbm(x / 44 + s, z / 44, 3) * 8 + di * 0.22, 2 * smooth(0, 8, di) + 0.01); return; }
        let u = storm ? -0.5 * d + (ridge(x / 30 + s, z / 30, 3) - 0.5) * 5 * smooth(2, 20, d) : ice ? -1.1 * d : -0.1 * Math.min(d, 10) - Math.max(0, d - 10) * 0.2;
        if (!storm && !ice) u = smax(u, e + n2(x / 16, z / 16 + s) * 0.9, 3);
        o.g = u;
      };
    }
  }
}
/** 岩体顶面栅格化回细格：只认水线占地多边形之内（悬挑下方仍是水） */
function stamp(own: Own, m: MonoMesh, free: boolean) {
  for (const t of own.tiles) {
    const X0 = ORG + t.ix * CELL, Z0 = ORG + t.iz * CELL, P = m.pos, I = m.idx[0]!; let a = 1e9, b = -1e9, c = 1e9, e = -1e9;
    for (let i = 0; i < P.length; i += 3) { a = Math.min(a, P[i]!); b = Math.max(b, P[i]!); c = Math.min(c, P[i + 2]!); e = Math.max(e, P[i + 2]!); }
    const i0 = Math.max(0, Math.floor((a - X0) / CELL)), i1 = Math.min(TC, Math.ceil((b - X0) / CELL)), j0 = Math.max(0, Math.floor((c - Z0) / CELL)), j1 = Math.min(TC, Math.ceil((e - Z0) / CELL)); if (i1 <= i0 || j1 <= j0) continue;
    const w = i1 - i0 + 1, top = new Float32Array(w * (j1 - j0 + 1)).fill(-1e9), inside = new Uint8Array(top.length);
    if (free) inside.fill(1); else for (const f of m.foot) for (let j = j0; j <= j1; j++) { const z = Z0 + j * CELL, xs: number[] = []; for (let q = 0, n = f.length / 2; q < n; q++) { const p = ((q + 1) % n) * 2, za = f[q * 2 + 1]!, zb = f[p + 1]!; if (za > z !== zb > z) xs.push(f[q * 2]! + ((z - za) / (zb - za)) * (f[p]! - f[q * 2]!)); } xs.sort((x, y) => x - y); for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(i0, Math.ceil((xs[q]! - X0) / CELL)); i <= Math.min(i1, Math.floor((xs[q + 1]! - X0) / CELL)); i++) inside[(j - j0) * w + i - i0] = 1; }
    for (let q = 0; q < I.length; q += 3) {
      const A = I[q]! * 3, B = I[q + 1]! * 3, C = I[q + 2]! * 3, ax = (P[A]! - X0) / CELL, az = (P[A + 2]! - Z0) / CELL, bx = (P[B]! - X0) / CELL, bz = (P[B + 2]! - Z0) / CELL, cx = (P[C]! - X0) / CELL, cz = (P[C + 2]! - Z0) / CELL, det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(det) < 1e-6) continue;
      const u0 = Math.max(i0, Math.ceil(Math.min(ax, bx, cx) - 0.01)), u1 = Math.min(i1, Math.floor(Math.max(ax, bx, cx) + 0.01)), v0 = Math.max(j0, Math.ceil(Math.min(az, bz, cz) - 0.01)), v1 = Math.min(j1, Math.floor(Math.max(az, bz, cz) + 0.01));
      for (let j = v0; j <= v1; j++) for (let i = u0; i <= u1; i++) { const l = ((bz - cz) * (i - cx) + (cx - bx) * (j - cz)) / det, k = ((cz - az) * (i - cx) + (ax - cx) * (j - cz)) / det, o = 1 - l - k; if (l < -0.01 || k < -0.01 || o < -0.01) continue; const y = l * P[A + 1]! + k * P[B + 1]! + o * P[C + 1]!, h = (j - j0) * w + i - i0; if (y > top[h]!) top[h] = y; }
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const h = (j - j0) * w + i - i0, k = j * TN + i; if (inside[h] && top[h]! > t.t[k]!) t.t[k] = top[h]!; }
  }
}
/** 单岛全部数据。约 60~200 毫秒，互不依赖，可放进多个 Worker */
export function buildOwn(def: IslandDef, region: RegionDef): Own {
  const pad = harborPad(def), big = def.r > 300, sp = def.landmark ? landmarkSpot(def) : null, al = (v: number) => Math.round((v - ORG) / CELL / 64) * 64, cx = al(def.x), cz = al(def.z), h = big ? 512 : 256, r = new Rng(def.seed * 1009 + 3);
  const own: Own = { id: def.id, def, pad, lm: sp && { ...sp, y: 0 }, cx: ORG + cx * CELL, cz: ORG + cz * CELL, half: h * CELL, tiles: [], monos: [], meshes: [], floes: [] }, M = own.monos;
  if (def.kind === 'mesa') addTowers(def, r, pad, sp, M); else if (def.kind === 'ice') addIce(def, r, pad, sp, M); else if (def.kind === 'storm') addStorm(def, r, pad, sp, M);
  const c = shapeCoarse(own), at = (src: Float32Array, x: number, z: number) => { const i = clamp((x - c.x0) / c.cell, 0, c.n - 1.001), j = clamp((z - c.z0) / c.cell, 0, c.n - 1.001), a = Math.floor(i), b = Math.floor(j), u = i - a, v = j - b, k = b * c.n + a; return lerp(lerp(src[k]!, src[k + 1]!, u), lerp(src[k + c.n]!, src[k + c.n + 1]!, u), v); };
  // 需要知道岸线才能落位的岩体：海蚀柱、柱状节理、晶簇、火山颈
  const coast = (a: number, off: number): [number, number] => { let q = def.r * 1.25; while (q > 5 && at(c.d, def.x + Math.cos(a) * q, def.z + Math.sin(a) * q) > off) q -= 3; return [def.x + Math.cos(a) * q, def.z + Math.sin(a) * q]; };
  const clear = (x: number, z: number, R: number) => (!pad || (Math.hypot(x - pad.x, z - pad.z) > pad.pad + R + 12 && !((x - pad.x) * pad.dir[0] + (z - pad.z) * pad.dir[1] > 0 && Math.abs((x - pad.x) * pad.dir[1] - (z - pad.z) * pad.dir[0]) < pad.pad + R + 26))) && (!sp || Math.hypot(x - sp.x, z - sp.z) > 18 + R);
  if (def.kind === 'tropical' || def.kind === 'home' || def.kind === 'wreck' || def.kind === 'volcano') { // 礁石拱站在来向侧翼的浅水里，四周散几朵蘑菇礁
    const home = def.kind === 'home', f = faceDir(def), sd = def.seed % 4 < 2 ? 1 : -1, lime = home || def.kind === 'tropical', hn = hornOf(def);
    if (def.h > 12 && lime) { for (const [da, off] of [[sd * 0.95, 3], [-sd * 0.95, 3], [sd * 1.35, 3], [-sd * 1.5, 3], [sd * 2.1, 2]] as const) { const [x, z] = coast(f + da, off), W = home ? 10.5 : clamp(def.r * 0.062, 8, 16.5); if (!clear(x, z, W * 2.2)) continue; M.push({ kind: 'arch', form: 'karst', x, z, y0: -9, y1: W * 2.75, r: W, ax: da > 0 ? 1 : -1, rot: Math.PI / 2 - f - da * 0.5, seed: r.int(1, 9999) }); break; } }
    else if (def.h > 12) for (const [da, off] of [[sd * 0.95, -13], [-sd * 0.95, -13], [sd * 1.35, -12], [-sd * 1.5, -12]] as const) { const [x, z] = coast(f + da, off), W = clamp(def.r * 0.052, 8, 13.5); if (!clear(x, z, W * 1.7)) continue; M.push({ kind: 'arch', x, z, y0: -9, y1: W * 2.15, r: W, a: W * 0.78, rot: Math.PI / 2 - f + da * 0.35, seed: r.int(1, 9999), res: 0.85 }); break; }
    if (hn) M.push({ kind: 'spire', form: 'horn', x: hn[0], z: hn[1], y0: hn[3] - 16, y1: hn[4], a: hn[3], r: hn[2], rot: hn[5], seed: def.seed, res: big ? 1 : 0.95 });
    const n = def.h < 12 ? 2 : home || def.kind === 'volcano' ? 4 : 8; for (let i = 0; i < n; i++) { const [x, z] = coast(r.next() * TAU, r.chance(0.7) ? r.range(-22, -5) : r.range(4, 22)), H = r.range(6, clamp(def.h * 0.2, 9, 20)), R = H * r.range(0.3, 0.46); if (clear(x, z, R) && M.every((m) => Math.hypot(m.x - x, m.z - z) > m.r * 1.9 + R + 4)) M.push({ kind: 'tower', x, z, y0: -9, y1: H, r: R, seed: r.int(1, 9999), ax: r.range(0.8, 1.25), rot: r.next() * 3, form: ((k) => (lime ? 'karst' : k ? 'mush' : 'cake'))(r.chance(0.72)), lean: [r.range(-1, 1), r.range(-1, 1)], res: 0.8, cls: lime ? 5 : undefined }); } }
  if (def.kind === 'volcano') { for (let i = 0; i < 6; i++) { const [x, z] = coast(r.next() * TAU, r.range(-9, 3)), R = r.range(13, 24), H = r.range(12, 30); if (clear(x, z, R)) M.push({ kind: 'columns', x, z, y0: -6, y1: H, r: R, seed: r.int(1, 9999) }); }
    if (def.id === 'blackfang') M.push({ kind: 'spire', x: def.x - 34, z: def.z + 14, y0: 10, y1: def.h, r: 46, seed: 5, ax: 0.8, lean: [10, 6] }, { kind: 'spire', x: def.x + 22, z: def.z + 62, y0: 4, y1: def.h * 0.52, r: 30, seed: 9 }, { kind: 'spire', x: def.x - 84, z: def.z - 20, y0: 0, y1: def.h * 0.34, r: 22, seed: 15 });
    if (def.id === 'chippedtooth') M.push({ kind: 'spire', x: def.x - 40, z: def.z - 40, y0: 10, y1: def.h, r: 44, seed: 8, lean: [26, 14] }); }
  if (def.kind === 'crystal') { const n = def.id === 'prismcaves' ? 15 : 9; for (let i = 0, k = 0; i < 60 && k < n; i++) { const [x, z] = k % 3 ? coast(r.next() * TAU, r.range(-60, 6)) : coast(r.next() * TAU, r.range(-4, 16)), H = r.range(8, 22) * (k < (def.id === 'prismcaves' ? 6 : 3) ? 2.7 : 1), R = H * 0.42, g = Math.max(-3, at(c.e, x, z) * 0.9); if (!clear(x, z, R)) continue; M.push({ kind: 'crystals', x, z, y0: g - 2.5, y1: g + H, r: R, seed: r.int(1, 9999) }); k++; } }
  const fn = cellFn(own), o = { g: 0, m: 0 }, bs = { w: 0, y: 0 }, Z = region.zones;
  let top: SkyTop | undefined;
  if (def.kind === 'sky') { const rim = 17, s = hashN(def), pk = Array.from({ length: 4 }, (_, i) => { const a = s + i * 2.1, q = def.r * (0.1 + 0.13 * i); return [def.x + Math.cos(a) * q, def.z + Math.sin(a) * q, def.r * r.range(0.16, 0.3), (def.h - rim) * (i ? r.range(0.25, 0.6) : 0.96)] as const; });
    top = (x, z) => { let y = 4 + fbm(x / 60 + s, z / 60, 3) * 6; for (const [px, pz, w, k] of pk) { const t = Math.hypot(x - px, z - pz) / w; y = smax(y, k * (1 - t * 0.62) * (0.86 + 0.28 * ridge(x / 52 + s, z / 52, 3)), 9); } return Math.max(0, y); };
    M.push({ kind: 'sky', x: def.x, z: def.z, y0: -120, y1: def.h, r: def.r * 0.96, seed: def.seed, a: rim, flat: sp ? [sp.x, sp.z, 15, rim + top(sp.x, sp.z)] : undefined, pad: pad ? [pad.x, pad.z, pad.pad, pad.y] : undefined, res: 1.15 });
    for (let i = 0; i < 8; i++) { const a = s + i * 0.785 + r.range(-0.2, 0.2), R = r.range(13, 38), y = r.range(24, def.h * 0.8), q = def.r * r.range(1.05, 1.5); M.push({ kind: 'sky', x: def.x + Math.cos(a) * q, z: def.z + Math.sin(a) * q, y0: y - R * r.range(0.85, 1.35), y1: y + R * 0.4, r: R, a: y, seed: r.int(1, 9999), res: 0.75 }); } }
  if (def.kind === 'ice') for (let i = 0; i < 46; i++) { const a = r.next() * TAU, R = r.range(3, 13), q = def.r * r.range(1.02, 1.5); const x = def.x + Math.cos(a) * q, z = def.z + Math.sin(a) * q; if (!clear(x, z, R) || own.floes.some((f) => Math.hypot(f.x - x, f.z - z) < f.r + R + 3) || M.some((m) => Math.hypot(m.x - x, m.z - z) < m.r * 1.25 + R)) continue; own.floes.push({ x, z, r: R, k: r.int(0, 3), yaw: r.next() * TAU }); }
  own.meshes = M.map((m) => buildMono(m, m.x === def.x && m.z === def.z ? top : undefined));
  const eval1 = (x: number, z: number) => { fn(x, z, at(c.d, x, z), at(c.e, x, z), at(c.fl, x, z), o); return o.g; };
  if (own.lm) own.lm.y = def.kind === 'sky' || (def.kind === 'ice' && M[0]?.flat) ? 0 : Math.max(def.kind === 'mesa' ? 3 : 2.6, def.landmark === 'crater' ? eval1(own.lm.x, own.lm.z) : (eval1(own.lm.x, own.lm.z) + eval1(own.lm.x + 8, own.lm.z) + eval1(own.lm.x, own.lm.z + 8)) / 3);
  const lm = own.lm && own.lm.y > 0 ? own.lm : null, lr = def.kind === 'mesa' ? 20 : 26;
  for (let tj = 0; tj < (big ? 2 : 1); tj++) for (let ti = 0; ti < (big ? 2 : 1); ti++) {
    const t: Tile = { ix: cx - h + ti * TC, iz: cz - h + tj * TC, g: new Float32Array(TN * TN), t: new Float32Array(0), m: new Uint8Array(TN * TN) }, D = upsample(c, c.d, t), E = upsample(c, c.e, t), F = upsample(c, c.fl, t);
    const near = Z.filter((q) => Math.abs(q.x - own.cx) < own.half + q.r && Math.abs(q.z - own.cz) < own.half + q.r);
    for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) {
      const k = j * TN + i, x = ORG + (t.ix + i) * CELL, z = ORG + (t.iz + j) * CELL, d = D[k]!; fn(x, z, d, E[k]!, F[k]!, o); let g = o.g;
      if (def.kind !== 'sky') {
        if (d > 3) for (const q of near) { const w = Math.hypot(x - q.x, z - q.z) / q.r; if (w < 1) g = lerp(g, -q.depth * (0.96 + 0.1 * n2(x / 45, z / 45)), (1 - smooth(0.3, 1, w)) * smooth(3, 46, d)); }
        if (lm) { const w = Math.hypot(x - lm.x, z - lm.z); if (w < 15 + lr) g = lerp(lm.y, g, smooth(15, 15 + lr, w)); }
        if (pad) { const w = Math.hypot(x - pad.x, z - pad.z); if (w < pad.pad + 30) g = lerp(pad.y, g, smooth(pad.pad + 0.5, pad.pad + 30, w)); basin(pad, x, z, bs); if (bs.w > 0) g = lerp(g, Math.min(g, bs.y), bs.w); }
      }
      t.g[k] = g; t.m[k] = clamp(o.m) * 255;
    }
    t.t = M.length ? t.g.slice() : t.g; own.tiles.push(t);
  }
  M.forEach((m, i) => { if (m.kind !== 'sky' || m.x === def.x) stamp(own, own.meshes[i]!, m.kind === 'sky'); });
  return own;
}

// ───── 海床与合成 ─────
/** 片外海床，24 米粗格再样条放大 */
function seaFloor(region: RegionDef): Float32Array {
  const n = GN / 4 + 3, base = new Float32Array(n * n), dep = region.seabed.depth, k = region.seabed.kind, s = region.order * 31.7, out = new Float32Array(GN * GN), R = region.radius;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ORG + (i - 1) * 24, z = ORG + (j - 1) * 24, q = Math.hypot(x, z) / R; let y = -dep * (1 + 0.22 * fbm(x / 420 + s, z / 420, 4) - 0.16 * ridge(x / 300, z / 300 + s, 3)) * lerp(1, dep < 100 ? 2.1 : 1.3, smooth(0.8, 1.2, q));
    for (const w of region.zones) { const t = Math.hypot(x - w.x, z - w.z) / w.r; if (t < 1.25) y = lerp(y, -w.depth * (0.97 + 0.08 * n2(x / 60, z / 60)), 1 - smooth(0.35, 1.25, t)); }
    base[j * n + i] = y;
  }
  const w4 = [0, 1, 2, 3].map((q) => { const f = q / 4, g = 1 - f; return [(g * g * g) / 6, (4 - 6 * f * f + 3 * f * f * f) / 6, (4 - 6 * g * g + 3 * g * g * g) / 6, (f * f * f) / 6]; }), row = new Float32Array(GN * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < GN; i++) { const a = j * n + (i >> 2), w = w4[i & 3]!; row[j * GN + i] = base[a]! * w[0]! + base[a + 1]! * w[1]! + base[a + 2]! * w[2]! + base[a + 3]! * w[3]!; }
  const bumpy = dep < 260 && k !== 'cloud', coral = k === 'coral';
  for (let j = 0; j < GN; j++) { const a = (j >> 2) * GN, w = w4[j & 3]!; for (let i = 0; i < GN; i++) {
    let y = row[a + i]! * w[0]! + row[a + GN + i]! * w[1]! + row[a + 2 * GN + i]! * w[2]! + row[a + 3 * GN + i]! * w[3]!;
    if (bumpy && y > -120) { const x = ORG + i * 6, z = ORG + j * 6; y += n2(x / 34 + s, z / 34) * 1.6; if (coral) { const b = n2(x / 62 + 9, z / 62 + s); if (b > 0.28) y += (Math.min(-y * 0.62, 15) * smooth(0.28, 0.62, b)); } else if (k === 'lava') y += ridge(x / 48 + s, z / 48, 2) * 7; } // 珊瑚礁丘 / 枕状熔岩脊
    out[j * GN + i] = y;
  } }
  return out;
}
/** 离去的岛留下的环礁：沿原岸线一圈一两米深的沙梁，圈里十来米，永不出水 */
function atoll(S: Float32Array, d: IslandDef) {
  const i0 = Math.max(0, Math.floor((d.x - d.r * 1.3 - ORG) / 6)), i1 = Math.min(GN - 1, Math.ceil((d.x + d.r * 1.3 - ORG) / 6)), j0 = Math.max(0, Math.floor((d.z - d.r * 1.3 - ORG) / 6)), j1 = Math.min(GN - 1, Math.ceil((d.z + d.r * 1.3 - ORG) / 6)), R = d.r * 0.8;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = ORG + i * 6, z = ORG + j * 6, a = Math.atan2(z - d.z, x - d.x), q = Math.hypot(x - d.x, z - d.z) - R * (1 + 0.09 * Math.sin(a * 2 + d.seed) + 0.06 * Math.sin(a * 5 + 1)) - n2(x / 40, z / 40) * 9;
    const y = q > 0 ? -1.9 - q * q * 0.0045 - q * 0.05 : Math.max(-1.9 - q * q * 0.0045, -11), v = Math.min(-1, y + n2(x / 24 + 5, z / 24) * 1.1); if (v > S[j * GN + i]!) S[j * GN + i] = v; }
}
const floors = new Map<string, Float32Array>();
/** 合成：把可见的岛叠到海床上，求全域场与到岸距离。约 150 毫秒，剧情开关变化时重跑 */
export function compose(region: RegionDef, own: Own[], flags: Record<string, number>): LandField {
  let S = floors.get(region.id); if (!S) { floors.clear(); floors.set(region.id, (S = seaFloor(region))); }
  for (const d of region.islands) if (d.hiddenIf && flags[d.hiddenIf]) { S = S.slice(); atoll(S, d); } // 岛走了，原处只剩一圈浅滩围着一汪浅水
  const vis = own.filter((o) => shown(o.def, flags)), g = S.slice(), h = S.slice(), tiles: Tile[] = [], owners: string[] = [], dep = region.seabed.depth, coral = region.seabed.kind === 'coral', L = GN * GSTEP;
  const flat = vis.flatMap((o) => o.tiles.map((t) => ({ o, t }))), edge = (o: Own, x: number, z: number) => 1 - smooth(0.85, 0.985, Math.max(Math.abs(x - o.cx), Math.abs(z - o.cz)) / o.half);
  for (const { o, t } of flat) {
    const T: Tile = { ix: t.ix, iz: t.iz, g: new Float32Array(TN * TN), t: t.t === t.g ? new Float32Array(0) : new Float32Array(TN * TN), m: t.m }, two = t.t !== t.g, others = flat.filter((q) => q.o !== o && Math.abs(q.o.cx - o.cx) < q.o.half + o.half && Math.abs(q.o.cz - o.cz) < q.o.half + o.half), zs = region.zones.filter((q) => Math.abs(q.x - (ORG + (t.ix + TC / 2) * CELL)) < TC * CELL * 0.5 + q.r && Math.abs(q.z - (ORG + (t.iz + TC / 2) * CELL)) < TC * CELL * 0.5 + q.r), G = two ? T.t : (T.t = T.g);
    for (let j = 0; j < TN; j++) { const lz = t.iz + j, z = ORG + lz * CELL, gj = Math.min(GN - 2, lz >> 2), fz = lz / 4 - gj; for (let i = 0; i < TN; i++) {
      const lx = t.ix + i, x = ORG + lx * CELL, gi = Math.min(GN - 2, lx >> 2), fx = lx / 4 - gi, q = gj * GN + gi, k = j * TN + i, s0 = lerp(lerp(S[q]!, S[q + 1]!, fx), lerp(S[q + GN]!, S[q + GN + 1]!, fx), fz), w = edge(o, x, z), a = t.g[k]!;
      let v = a > 0 ? a : s0 + w * (smax(s0, a, Math.min(6, 1.5 - a)) - s0), u = two && t.t[k]! > a + 0.01 ? t.t[k]! : -1e9; // u：只记岩体，地面归 v
      if (v < 0 && w > 0 && s0 > -90) v += (coral ? ridge(x / 8.5, z / 8.5, 2) * 0.9 - 0.3 : n2(x / 7, z / 7) * 0.35) * smooth(-2.5, -9, v) * w;
      if (others.length) for (const p of others) { const oi = lx - p.t.ix, oj = lz - p.t.iz; if (oi < 0 || oj < 0 || oi > TC || oj > TC) continue; const b = p.t.g[oj * TN + oi]!, wb = edge(p.o, x, z), c = b > 0 ? b : s0 + wb * (smax(s0, b, Math.min(6, 1.5 - b)) - s0); v = Math.max(v, c); const pt = p.t.t[oj * TN + oi]!; if (pt > b + 0.01) u = Math.max(u, pt); }
      // 钓点标深说了算：两座岛的水下裙坡叠起来会把它填浅，过了岸边两米水深就让到标深，形成一道坎
      if (v < -0.5) for (const c of zs) { const e = Math.hypot(x - c.x, z - c.z) / c.r; if (e < 0.92) v += (-c.depth * (0.98 + 0.05 * n2(x / 40, z / 40)) - v) * (1 - smooth(0.3, 0.92, e)) * (1 - smooth(-2.4, -0.5, v)); }
      T.g[k] = v; if (two) G[k] = Math.max(u, v);
    } }
    tiles.push(T); owners.push(o.id);
    for (let j = (4 - (t.iz & 3)) & 3; j < TN; j += 4) for (let i = (4 - (t.ix & 3)) & 3; i < TN; i += 4) { const q = ((t.iz + j) >> 2) * GN + ((t.ix + i) >> 2), k = j * TN + i; g[q] = T.g[k]!; h[q] = T.t[k]!; }
  }
  void dep; void L;
  // 到岸距离：过零点取自细格，岩壁边缘才准
  const px = new Float32Array(GN * GN).fill(-1e9), pz = new Float32Array(GN * GN), put = (x: number, z: number) => { const i0 = Math.floor(x), j0 = Math.floor(z); for (let j = j0; j < j0 + 2; j++) for (let i = i0; i < i0 + 2; i++) { if (i < 0 || j < 0 || i >= GN || j >= GN) continue; const k = j * GN + i, a = px[k]!, d = (x - i) ** 2 + (z - j) ** 2; if (a < -1e8 || d < (a - i) ** 2 + (pz[k]! - j) ** 2) { px[k] = x; pz[k] = z; } } };
  const cr = (a: number, b: number) => { a = clamp(a, -1.5, 1.5); b = clamp(b, -1.5, 1.5); return a / (a - b || 1); };
  for (const t of tiles) for (let j = 0; j < TC; j++) for (let i = 0; i < TC; i++) { const k = j * TN + i, a = t.t[k]!, b = t.t[k + 1]!, c = t.t[k + TN]!; if (a > 0 !== b > 0) put((t.ix + i + cr(a, b)) / 4, (t.iz + j) / 4); if (a > 0 !== c > 0) put((t.ix + i) / 4, (t.iz + j + cr(a, c)) / 4); }
  const sdf = sweep(px, pz, GN); for (let k = 0; k < GN * GN; k++) sdf[k] = Math.min(3000, Math.sqrt(sdf[k]!) * 6) * (h[k]! > 0 ? -1 : 1);
  // 查询：先找片，再退到全域格
  const NB = 64, look = new Int8Array(NB * NB).fill(-1); tiles.forEach((t, q) => { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const a = (t.iz >> 6) + j, b = (t.ix >> 6) + i; if (a >= 0 && b >= 0 && a < NB && b < NB && look[a * NB + b]! < 0) look[a * NB + b] = q; } });
  const bil = (A: Float32Array, n: number, u: number, v: number) => { const i = clamp(Math.floor(u), 0, n - 2), j = clamp(Math.floor(v), 0, n - 2), a = clamp(u - i), b = clamp(v - j), k = j * n + i; return (A[k]! * (1 - a) + A[k + 1]! * a) * (1 - b) + (A[k + n]! * (1 - a) + A[k + n + 1]! * a) * b; };
  const query = (key: 't' | 'g', G: Float32Array) => (x: number, z: number) => { const u = (x - ORG) / CELL, v = (z - ORG) / CELL, a = v >> 6, b = u >> 6, q = u >= 0 && v >= 0 && a < NB && b < NB ? look[a * NB + b]! : -1; if (q >= 0) { const t = tiles[q]!; return bil(t[key], TN, u - t.ix, v - t.iz); } return bil(G, GN, u / 4, v / 4); };
  const heightAt = query('t', h);
  return { region: region.id, n: GN, x0: ORG - 3, z0: ORG - 3, size: SPAN, h, sdf, g, tiles, owners, own, heightAt, groundAt: query('g', g), depthAt: (x, z) => Math.max(0, -heightAt(x, z)), sdfAt: (x, z) => bil(sdf, GN, (x - ORG) / 6, (z - ORG) / 6) };
}
/** 契约入口：同步生成整片海域。h[j*n+i] 位于 (x0 + (i+0.5)·size/n, z0 + (j+0.5)·size/n) */
export function buildField(region: RegionDef, flags: Record<string, number> = {}): LandField { return compose(region, region.islands.map((d) => buildOwn(d, region)), flags); }
