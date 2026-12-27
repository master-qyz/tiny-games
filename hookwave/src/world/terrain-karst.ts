// 石灰岩的拱与尖峰：悬挑、海蚀槽、偏心的孔洞，行列网格都捏不出来，改用距离场雕形、再抽成网格（surface nets）。
// 三级细节各按自己的格距重抽一遍，共用一份顶点缓冲。
import { clamp, lerp, smooth } from '../core/math';
import { Rng } from '../core/rng';
import { n2, n3, type Mono, type MonoMesh } from './terrain-grid';

type SD = (x: number, y: number, z: number) => number;
type Box = readonly [number, number, number, number, number, number];
/** 石灰岩的岩性号，见 terrain-glsl 的 surface() */
export const KARST = 5;
/** Math.hypot 在 V8 里比开方慢一个量级，这里每块岩要量上百万次 */
const len = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** 两端半径不同的胶囊；z 向压扁成 1/w */
const bone = (x: number, y: number, z: number, a: readonly number[], b: readonly number[], w: number) => {
  const dx = b[0]! - a[0]!, dy = b[1]! - a[1]!, dz = b[2]! - a[2]!, t = clamp(((x - a[0]!) * dx + (y - a[1]!) * dy + (z - a[2]!) * dz) / (dx * dx + dy * dy + dz * dz)), s = t * t * (3 - 2 * t);
  return len(x - a[0]! - dx * t, y - a[1]! - dy * t, (z - a[2]! - dz * t) * w) - lerp(a[3]!, b[3]!, s); };
const blob = (x: number, y: number, z: number, c: readonly number[]) => { const u = (x - c[0]!) / c[3]!, v = (y - c[1]!) / c[4]!, w = (z - c[2]!) / c[5]!, l = len(u, v, w); return (l - 1) * Math.min(c[3]!, c[4]!, c[5]!); };

/** 距离场 → 三级网格。paint 给出植被与锈染；法线取场的梯度，凹处按场值估遮蔽 */
function sculpt(sd: SD, box: Box, cell: number, paint: (x: number, y: number, z: number, ny: number, o: [number, number]) => void, wx: (x: number, z: number) => [number, number], rot: readonly [number, number], cls = KARST): MonoMesh {
  const P: number[] = [], N: number[] = [], A: number[] = [], idx: Uint32Array[] = [], o: [number, number] = [0, 0];
  for (const s of [1, 2, 4]) {
    const c = cell * s, nx = Math.ceil((box[3] - box[0]) / c) + 1, ny = Math.ceil((box[4] - box[1]) / c) + 1, nz = Math.ceil((box[5] - box[2]) / c) + 1, F = new Float32Array(nx * ny * nz), V = new Int32Array(nx * ny * nz).fill(-1), I: number[] = [], sy = nx, sz = nx * ny;
    for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) { const d = (F[q] = sd(box[0] + i * c, box[1] + j * c, box[2] + k * c)); for (let n = Math.min(nx - 1 - i, Math.floor((Math.abs(d) - 11) / c)); n > 0; n--) { F[++q] = d; i++; } } // 离面还远：按距离一步跨过去
    // 遮蔽只要个大概，从算好的格子里插值，不再重算场
    const at = (x: number, y: number, z: number) => { const u = clamp((x - box[0]) / c, 0, nx - 1.001), v = clamp((y - box[1]) / c, 0, ny - 1.001), w = clamp((z - box[2]) / c, 0, nz - 1.001), i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, q = k * sz + j * sy + i, q2 = q + sz; return lerp(lerp(lerp(F[q]!, F[q + 1]!, a), lerp(F[q + sy]!, F[q + sy + 1]!, a), b), lerp(lerp(F[q2]!, F[q2 + 1]!, a), lerp(F[q2 + sy]!, F[q2 + sy + 1]!, a), b), w - k); };
    const E = [[0, 1], [sy, sy + 1], [sz, sz + 1], [sy + sz, sy + sz + 1], [0, sy], [1, 1 + sy], [sz, sz + sy], [1 + sz, 1 + sy + sz], [0, sz], [1, 1 + sz], [sy, sy + sz], [1 + sy, 1 + sy + sz]] as const, C = (d: number) => [d === 1 || d === 1 + sy || d === 1 + sz || d === 1 + sy + sz ? 1 : 0, d % sz >= sy ? 1 : 0, d >= sz ? 1 : 0] as const, EC = E.map(([a, b]) => [C(a), C(b)] as const);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const q = k * sz + j * sy + i; let x = 0, y = 0, z = 0, n = 0;
      for (let e = 0; e < 12; e++) { const a = F[q + E[e]![0]]!, b = F[q + E[e]![1]]!; if (a < 0 === b < 0) continue; const t = a / (a - b), [p, r] = EC[e]!; x += lerp(p[0], r[0], t); y += lerp(p[1], r[1], t); z += lerp(p[2], r[2], t); n++; }
      if (!n) continue; x = box[0] + (i + x / n) * c; y = box[1] + (j + y / n) * c; z = box[2] + (k + z / n) * c;
      const h = c * 0.4, f0 = sd(x + h, y - h, z - h), f1 = sd(x - h, y - h, z + h), f2 = sd(x - h, y + h, z - h), f3 = sd(x + h, y + h, z + h), d = clamp((f0 + f1 + f2 + f3) * 0.25, -c * 0.5, c * 0.5); let gx = f0 - f1 - f2 + f3, gy = f2 + f3 - f0 - f1, gz = f1 + f3 - f0 - f2; /* 四面体取梯度：四次求场，兼得中心值 */ const l = len(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; x -= gx * d; y -= gy * d; z -= gz * d;
      V[q] = P.length / 3; const [X, Z] = wx(x, z); P.push(X, y, Z); N.push((gx * rot[0] + gz * rot[1]) * 127, gy * 127, (-gx * rot[1] + gz * rot[0]) * 127, 0);
      const ao = clamp(0.5 + 0.28 * clamp(at(x + gx * 1.8, y + gy * 1.8, z + gz * 1.8) / 1.8) + 0.3 * clamp(at(x + gx * 6, y + gy * 6, z + gz * 6) / 6), 0.3, 1); o[0] = o[1] = 0; paint(x, y, z, gy, o); A.push(clamp(cls === 1 ? 0.55 + 0.45 * ao : ao * (gy < -0.2 ? 0.82 : 1)) * 255, /* 冰是透的，凹处不黑 */ clamp(o[0]) * 255, clamp(o[1]) * 255, cls * 32);
    }
    const quad = (f: boolean, a: number, b: number, d: number, e: number) => { const p = V[a]!, q = V[b]!, r = V[d]!, t = V[e]!; if (p < 0 || q < 0 || r < 0 || t < 0) return; if (f) I.push(p, q, r, p, r, t); else I.push(p, r, q, p, t, r); };
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const q = k * sz + j * sy + i, a = F[q]! < 0;
      if (j && k && a !== F[q + 1]! < 0) quad(a, q - sy - sz, q - sz, q, q - sy);
      if (i && k && a !== F[q + sy]! < 0) quad(a, q - sz - 1, q - 1, q, q - sz);
      if (i && j && a !== F[q + sz]! < 0) quad(a, q - 1 - sy, q - sy, q, q - 1);
    }
    idx.push(new Uint32Array(I));
  }
  // 水线占地：0.6 米高处切一刀，段首尾相接成环
  const foot: Float32Array[] = [], c = cell, nx = Math.ceil((box[3] - box[0]) / c) + 1, nz = Math.ceil((box[5] - box[2]) / c) + 1, S = new Float32Array(nx * nz), next = new Map<number, [number, number, number]>();
  if (box[1] < 0.6) {
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) S[k * nx + i] = i && k && i < nx - 1 && k < nz - 1 ? sd(box[0] + i * c, 0.6, box[2] + k * c) : 1;
    // 边号：横边 2q，竖边 2q+1。走向统一让岩体在左手，环才接得上
    const at = (e: number): [number, number] => { const q = e >> 1, i = q % nx, k = Math.floor(q / nx), a = S[q]!, b = S[e & 1 ? q + nx : q + 1]!, t = a / (a - b); return e & 1 ? [box[0] + i * c, box[2] + (k + t) * c] : [box[0] + (i + t) * c, box[2] + k * c]; };
    for (let k = 0; k < nz - 1; k++) for (let i = 0; i < nx - 1; i++) { const q = k * nx + i, m = (S[q]! < 0 ? 1 : 0) | (S[q + 1]! < 0 ? 2 : 0) | (S[q + nx + 1]! < 0 ? 4 : 0) | (S[q + nx]! < 0 ? 8 : 0); if (!m || m === 15) continue; const B = 2 * q, R = 2 * (q + 1) + 1, T = 2 * (q + nx), L = 2 * q + 1, seg = (a: number, b: number) => next.set(a, [b, ...at(a)]);
      switch (m) { case 1: seg(B, L); break; case 2: seg(R, B); break; case 3: seg(R, L); break; case 4: seg(T, R); break; case 5: seg(B, L); seg(T, R); break; case 6: seg(T, B); break; case 7: seg(T, L); break; case 8: seg(L, T); break; case 9: seg(B, T); break; case 10: seg(R, B); seg(L, T); break; case 11: seg(R, T); break; case 12: seg(L, R); break; case 13: seg(B, R); break; case 14: seg(L, B); break; } }
    while (next.size) { const [s0] = next.keys(), out: number[] = []; let e = s0!; for (let g = 0; g < 20000; g++) { const v = next.get(e); if (!v) break; next.delete(e); const [X, Z] = wx(v[1], v[2]); out.push(X, Z); e = v[0]; } if (out.length > 9) foot.push(new Float32Array(out)); }
  }
  const pos = new Float32Array(P); let cx = 0, cy = 0, cz = 0, br = 0; const n = pos.length / 3; for (let i = 0; i < pos.length; i += 3) { cx += pos[i]! / n; cy += pos[i + 1]! / n; cz += pos[i + 2]! / n; } for (let i = 0; i < pos.length; i += 3) br = Math.max(br, len(pos[i]! - cx, pos[i + 1]! - cy, pos[i + 2]! - cz));
  return { pos, nor: new Int8Array(N), aux: new Uint8Array(A), idx, foot, bound: [cx, cy, cz, br] };
}
/** 岩壁肌理：层间凹槽、竖向溶沟、鼓包；离面远的点不必算 */
const skin = (s: number, amp: number, notch: number, bed = 1, flute = 1) => (d: number, x: number, y: number, z: number): number => {
  if (d > 5.5 || d < -5.5) return d; const w = smooth(1.5, 7, y);
  const lay = (y + n2(x / 31 + s, z / 31) * 3.2) / 5.2, f = lay - Math.floor(lay), rib = smooth(0, 0.16, f) - 0.75 * smooth(0.7, 1, f); // 每五米一道檐：上沿圆、下沿往里收
  d -= amp * (n3(x / 13 + s, y / 17, z / 13) * 2.6 * (0.4 + 0.6 * bed) + w * (rib - 0.45) * 0.95 * bed); const rest = amp * (1.8 * flute * w + 0.42) + 0.9;
  if (d > rest || d < -rest - notch) return d; // 剩下两层细纹加起来也翻不了号，不必算
  d -= amp * ((Math.abs(n3(x / (4.6 * flute), y / (21 * flute) + s, z / (4.6 * flute))) - 0.22) * 2.3 * flute * w + n3(x / 3.4, y / 3.4, z / 3.4 + s) * 0.42);
  return d + notch * Math.exp(-(((y - 1.5) / 1.75) ** 2)) - 0.9 * smooth(-0.4, -5, y); }; // 潮水啃出的一圈凹槽，槽下是外伸的礁脚

/** 海蚀拱：一条粗腿一条细腿，粗腿外侧再搭一道小飞拱，顶上是外挑的厚帽子。r 为主洞半宽 */
export function seaArch(m: Mono): MonoMesh {
  const k = m.r / 16, R = new Rng(m.seed * 41 + 3), s = m.seed * 3.3, j = (a: number, b: number) => R.range(a, b), flip = m.ax && m.ax < 0 ? -1 : 1, top = (m.cls === 1 ? 34 : 43) + j(-2, 3), c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0), Q = skin(s, 1, 2.9);
  const legA = [[-29, -13, 1, 9.6], [-23 + j(-1, 1), 15, 0, 7.4], [-17, 34, 0, 8.8]], span = [[-17, 34, 0, 8.4], [-4, 38.5 + j(-1, 1), 0.5, 5.4], [9, 32, 1, 4.6], [18, 19, 1.5, 4.0], [21 + j(-1, 2), 6, 1.5, 4.6], [24, -13, 1, 7.4]], fly = [[-24, 21, 0, 4.6], [-36, 16.5, -1, 3.5], [-43 + j(-2, 1), 5, -2, 3.6], [-45, -13, -2, 5.6]];
  const caps = m.cls === 1 ? [[-12, 37.5, 0, 25, 7, 10.5], [6, 36, 0.5, 15, 5, 8.5], [-37, 20.5, -1, 8, 4, 6.5]] : [[-18, top - 3, 0, 15.5, 5.4, 11.5], [-3, 42.5, 0.5, 10, 3.6, 7.6], [-37, 20.5, -1, 7, 2.8, 5.6]] /* 冰的顶是一整块平板：单挑一顶帽子会像兽头 */, S0 = [[37, -13, 5, 5.4], [38.5, 13, 5, 3.5]], capS = [38.5, 16.6, 5, 6.4, 3.4, 5.6];
  const base: SD = (x, y, z) => { let d = 1e9; for (const L of [legA, span, fly]) for (let i = 0; i + 1 < L.length; i++) d = smin(d, bone(x, y, z, L[i]!, L[i + 1]!, 0.86), 4.5); for (const b of caps) d = smin(d, blob(x, y, z, b), 3.2); return Math.min(d, smin(bone(x, y, z, S0[0]!, S0[1]!, 1), blob(x, y, z, capS), 2.4)); };
  // 冰拱：同一副骨架，换成崩解面——空间切成歪斜的大块，每块只留过表面那一点的切平面，块与块错开，缝里透蓝
  const ice = m.cls === 1, BX = 10, BY = 13, near = new Map<number, readonly number[]>();
  const cell = (i: number, j: number, l: number) => { const key = ((i + 64) * 128 + j + 64) * 128 + l + 64; let e = near.get(key); if (!e) { const h = Math.sin(i * 127.1 + j * 311.7 + l * 74.7 + s) * 43758.5453, r0 = h - Math.floor(h), r1 = (r0 * 57.31) % 1, r2 = (r0 * 191.7) % 1, x = (i + r0) * BX, y = (j + r1) * BY, z = (l + r2) * BX, d = base(x, y, z), u = base(x + 1, y, z) - base(x - 1, y, z) + (r1 - 0.5) * 0.55, v = base(x, y + 1, z) - base(x, y - 1, z), w = base(x, y, z + 1) - base(x, y, z - 1) + (r2 - 0.5) * 0.55, q = len(u, v, w) || 1; e = [x, y, z, u / q, v / q, w / q, d + (r0 - 0.5) * 2.4]; near.set(key, e); } return e; };
  /** [切平面距离, 到块缝的距离] */
  const cut = (x: number, y: number, z: number): readonly [number, number] => { let a = 1e9, b = 1e9, v = 0; const X = Math.floor(x / BX), Y = Math.floor(y / BY), Z = Math.floor(z / BX); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let l = -1; l < 2; l++) { const e = cell(X + i, Y + j, Z + l), dx = x - e[0]!, dy = y - e[1]!, dz = z - e[2]!, q = len(dx, dy * 0.8, dz); if (q < a) { b = a; a = q; v = Math.abs(e[6]!) > 9 ? NaN : e[6]! + dx * e[3]! + dy * e[4]! + dz * e[5]!; } else if (q < b) b = q; } return [v, b - a]; };
  const sd: SD = (X, y, z) => { const x = (X * flip) / k; y /= k; z /= k; const d = base(x, y, z); if (!ice) return Q(d, x, y, z) * k; if (d > 7 || d < -7) return d * k; const [v, e] = cut(x, y, z); return (lerp(d, v === v ? clamp(v, d - 3.5, d + 3.5) : d, 0.85) + 0.7 * smooth(0.7, 0, e) + 1.6 * Math.exp(-(((y - 1) / 1.6) ** 2)) - smooth(0, -6, y) * 2) * k; };
  return sculpt(sd, flip > 0 ? [-55 * k, -12 * k, -17 * k, 49 * k, 52 * k, 17 * k] : [-49 * k, -12 * k, -17 * k, 55 * k, 52 * k, 17 * k], (1.36 * k) / (m.res ?? 1), (x, y, z, ny, o) => { const n = n2(x / 9 + s, z / 9); o[0] = smooth(0.42, 0.72, ny + n * 0.3) * smooth(4, 9, y); o[1] = smooth(0.1, -0.5, ny) * 0.8 + 0.5 * Math.exp(-(((y - 1.5 * k) / (2 * k)) ** 2)); if (ice) { o[0] = smooth(0.5, 0.75, ny) * smooth(5, 10, y); o[1] = 0.02 + 0.3 * o[1] + 0.9 * smooth(1.3, 0.1, cut((x * flip) / k, y / k, z / k)[1]); } },
    (x, z) => [m.x + x * c + z * sn, m.z - x * sn + z * c], [c, sn], ice ? 1 : KARST);
}

/** 尖峰：两枚一高一矮、朝同一侧歪的石牙，中间悬着一座石桥，桥下是透天的窗。y1 主峰高，a 山脚高，r 底半宽 */
export function horn(m: Mono): MonoMesh {
  const Y = m.a ?? 0, H = m.y1 - Y, r = m.r, s = m.seed * 5.9, c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0), Q = skin(s, Math.max(0.8, r / 30), 0, 0.22, 1.7), [lx, lz] = m.lean ?? [r * 0.3, 0], rr = new Rng(m.seed * 13 + 1);
  // 每枚牙：几道随机的直壁夹出来的棱，肩上收两级，尖端歪
  const fang = (bx: number, bz: number, h: number, w: number, tilt: number) => { const pl = Array.from({ length: 7 }, (_, i) => { const a = ((i + rr.range(-0.3, 0.3)) / 7) * Math.PI * 2; return [Math.cos(a), Math.sin(a), rr.range(0.86, 1.14), rr.range(-0.05, 0.08)] as const; }), sh = [rr.range(0.38, 0.5), rr.range(0.66, 0.78)];
    return (x: number, y: number, z: number) => { const t = y / h, q = clamp(t), ox = bx + lx * tilt * q * q, oz = bz + lz * tilt * q * q, W = w * (Math.pow(clamp(1 - q), 0.62) * 0.9 + 0.1 - 0.1 * smooth(sh[0]! - 0.02, sh[0]! + 0.05, q) - 0.09 * smooth(sh[1]! - 0.02, sh[1]! + 0.04, q)) + Math.max(0, -y) * 0.3; let d = -1e9; const px = x - ox, pz = (z - oz) * 1.22; for (let i = 0; i < 7; i++) { const e = pl[i]!, v = px * e[0] + pz * e[1] - W * (e[2] + e[3] * q); if (v > d) d = v; } const rd = len(px, pz) - W * 1.02; return Math.max(d * 0.82 + rd * 0.18, (y - h) * 0.7) * 0.86; }; };
  const A = fang(-r * 0.3, 0, H, r * 0.66, 1), B = fang(r * 0.52, r * 0.06, H * 0.7, r * 0.44, 0.5), C = fang(-r * 0.88, r * 0.2, H * 0.42, r * 0.3, 0.2), yb = H * 0.5, b0 = [-r * 0.1, yb, 0, r * 0.15], b1 = [r * 0.55, yb * 0.94, r * 0.05, r * 0.15], eye = [r * 0.24, H * 0.345, 0, r * 0.25, H * 0.115, r * 1.4];
  const base: SD = (x, y, z) => { let d = smin(A(x, y, z), B(x, y, z), r * 0.12); d = smin(d, C(x, y, z), r * 0.08); d = smin(d, bone(x, y, z, b0, b1, 1), r * 0.12); return Math.max(d, -blob(x - y * 0.02, y, z, eye)); };
  return sculpt((x, y, z) => Q(base(x, y - Y, z), x, y - Y + 20, z), [-r * 1.4, m.y0, -r * 0.95, r * 1.45, m.y1 + 5, r * 0.95], (clamp(r / 19.5, 1.45, 2.9)) / (m.res ?? 1), (x, y, z, ny, o) => { const n = n2(x / 12 + s, z / 12 + y / 30); o[0] = clamp(smooth(0.3, 0.6, ny + n * 0.42) + smooth(0.52, 0.22, (y - Y) / H + n * 0.2) * smooth(-0.05, 0.35, ny + n * 0.5) * 0.9 + smooth(0.12, 0.4, n2(x / 8 + s, y / 15 + z / 9)) * smooth(-0.1, 0.3, ny) * 0.8); o[1] = smooth(0.1, -0.4, ny) * 0.8; },
    (x, z) => [m.x + x * c + z * sn, m.z - x * sn + z * c], [c, sn]);
}

/** 蘑菇礁：潮水啃细的腰、外挑的圆帽，帽沿下是阴影；一半在腰侧又长出一朵小的。r 帽半宽，y1 顶高 */
export function mushroom(m: Mono): MonoMesh {
  const H = m.y1, r = m.r, s = m.seed * 4.7, R = new Rng(m.seed * 29 + 7), c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0), ax = m.ax ?? 1, [lx, lz] = m.lean ?? [0, 0], Q = skin(s, 0.55, r * 0.16, 0.7, 0.8);
  const cap = [lx * 0.8, H * 0.7, lz * 0.8, r * 1.12 * ax, H * 0.29, r * 1.08], lobe = [lx + r * R.range(0.25, 0.5), H * R.range(0.55, 0.64), lz - r * R.range(-0.4, 0.4), r * 0.72, H * 0.2, r * 0.7], knob = [lx - r * 0.3, H * 0.84, lz + r * 0.1, r * 0.62, H * 0.15, r * 0.6];
  const foot = [0, -10, 0, r * 0.86], neck = [lx * 0.4, H * 0.3, lz * 0.4, r * R.range(0.4, 0.5)], neck2 = [lx * 0.8, H * 0.66, lz * 0.8, r * 0.62], twin = R.next() < 0.5, a = R.range(0, 6.28), tx = Math.cos(a) * r * 1.25, tz = Math.sin(a) * r * 1.25, th = H * R.range(0.38, 0.52), t0 = [tx * 0.8, -10, tz * 0.8, r * 0.5], t1 = [tx, th * 0.5, tz, r * 0.27], t2 = [tx * 1.06, th * 0.8, tz * 1.06, r * 0.56, th * 0.26, r * 0.52];
  const base: SD = (x, y, z) => { let d = smin(bone(x, y, z, foot, neck, 1), bone(x, y, z, neck, neck2, 1), r * 0.3); d = smin(d, smin(blob(x, y, z, cap), smin(blob(x, y, z, lobe), blob(x, y, z, knob), r * 0.3), r * 0.35), r * 0.22); return twin ? smin(d, smin(bone(x, y, z, t0, t1, 1), blob(x, y, z, t2), r * 0.14), r * 0.12) : d; };
  const w = r * (twin ? 2.05 : 1.45) + 2;
  return sculpt((x, y, z) => Q(base(x, y, z), x, y, z), [-w - Math.abs(lx), m.y0 - 2, -w - Math.abs(lz), w + Math.abs(lx), H + 2, w + Math.abs(lz)], clamp(r / 6, 0.7, 1.35) / (m.res ? Math.min(1, m.res * 1.25) : 1),
    (x, y, z, ny, o) => { const n = n2(x / 5 + s, z / 5); o[0] = smooth(0.4, 0.72, ny + n * 0.3) * smooth(H * 0.42, H * 0.6, y); o[1] = smooth(0.1, -0.5, ny) * 0.8 + 0.45 * Math.exp(-(((y - 1.4) / 1.2) ** 2)); }, (x, z) => [m.x + x * c + z * sn, m.z - x * sn + z * c], [c, sn]);
}
