// 立体岩体：高度场表达不了的竖壁、悬挑、海蚀槽、拱与浮岛，用参数曲面单独成网。纯逻辑，Node 与 Worker 都能跑。
// 每个岩体自带三级细节（同一套行列抽稀），world/terrain.ts 把它的顶面栅格化回高度场，因此碰撞、植被与画面一致。
import { clamp, lerp, smooth, TAU } from '../core/math';
import { Rng } from '../core/rng';

// ───── 噪声 ─────
const PERM = new Uint8Array(1024), GX = new Float32Array(256), GZ = new Float32Array(256), G3 = new Float32Array(768);
{
  const r = new Rng(90210), a = Array.from({ length: 256 }, (_, i) => i); r.shuffle(a);
  for (let i = 0; i < 1024; i++) PERM[i] = a[i & 255]!;
  for (let i = 0; i < 256; i++) { const t = r.next() * TAU, y = r.next() * 2 - 1, q = Math.sqrt(1 - y * y); GX[i] = Math.cos(t); GZ[i] = Math.sin(t); G3[i * 3] = GX[i]! * q; G3[i * 3 + 1] = y; G3[i * 3 + 2] = GZ[i]! * q; }
}
/** 二维梯度噪声，约 -1..1 */
export function n2(x: number, z: number): number {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, X = xi & 255, Z = zi & 255;
  const a = PERM[X]! + Z, b = PERM[X + 1]! + Z, h0 = PERM[a]!, h1 = PERM[b]!, h2 = PERM[a + 1]!, h3 = PERM[b + 1]!;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const p = GX[h0]! * fx + GZ[h0]! * fz, q = GX[h1]! * (fx - 1) + GZ[h1]! * fz, r = GX[h2]! * fx + GZ[h2]! * (fz - 1), s = GX[h3]! * (fx - 1) + GZ[h3]! * (fz - 1);
  const m = p + (q - p) * u; return (m + (r + (s - r) * u - m) * v) * 1.5;
}
/** 三维梯度噪声，约 -1..1 */
export function n3(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), X = xi & 255, Y = yi & 255, Z = zi & 255;
  const g = (h: number, a: number, b: number, c: number) => { const k = h * 3; return G3[k]! * a + G3[k + 1]! * b + G3[k + 2]! * c; };
  const A = PERM[X]! + Y, B = PERM[X + 1]! + Y, a0 = PERM[A]! + Z, a1 = PERM[A + 1]! + Z, b0 = PERM[B]! + Z, b1 = PERM[B + 1]! + Z;
  const p = lerp(lerp(g(PERM[a0]!, fx, fy, fz), g(PERM[b0]!, fx - 1, fy, fz), u), lerp(g(PERM[a1]!, fx, fy - 1, fz), g(PERM[b1]!, fx - 1, fy - 1, fz), u), v);
  const q = lerp(lerp(g(PERM[a0 + 1]!, fx, fy, fz - 1), g(PERM[b0 + 1]!, fx - 1, fy, fz - 1), u), lerp(g(PERM[a1 + 1]!, fx, fy - 1, fz - 1), g(PERM[b1 + 1]!, fx - 1, fy - 1, fz - 1), u), v);
  return (p + (q - p) * w) * 1.6;
}
export function fbm(x: number, z: number, o: number, gain = 0.5): number { let s = 0, a = 1, t = 0; for (let i = 0; i < o; i++) { s += a * n2(x, z); t += a; a *= gain; const X = x * 1.63 - z * 1.17; z = x * 1.17 + z * 1.63 + 17.3; x = X + 5.1; } return s / t; }
/** 脊状噪声 0..1，1 为脊 */
export function ridge(x: number, z: number, o: number): number { let s = 0, a = 1, t = 0, w = 1; for (let i = 0; i < o; i++) { const v = 1 - Math.abs(n2(x, z)); s += a * v * v * w; t += a; w = clamp(v * 1.4); a *= 0.5; const X = x * 1.63 - z * 1.17; z = x * 1.17 + z * 1.63 + 9.7; x = X + 3.3; } return s / t; }

// ───── 岩体 ─────
export type MonoKind = 'tower' | 'slab' | 'spire' | 'blade' | 'arch' | 'sky' | 'columns' | 'crystals' | 'floe';
export interface Mono {
  kind: MonoKind; x: number; z: number; /** 底、顶 */ y0: number; y1: number; r: number; seed: number;
  /** 椭圆比（x/z）、朝向 */ ax?: number; rot?: number; /** 顶部水平偏移 */ lean?: [number, number];
  /** 方正度 0 圆 1 方 */ sq?: number; /** tower：顶部圆润程度；blade：倾角；sky：缘高 */ a?: number; /** 细节倍率 */ res?: number;
  /** 顶面平整处 [x, z, 半径, 高]；sky 的渡口台地另记在 pad */ flat?: [number, number, number, number]; pad?: [number, number, number, number];
}
export interface MonoMesh {
  pos: Float32Array; nor: Int8Array; /** 环境光遮蔽、草雪遮罩、特殊（裂隙/发光/潮痕）、类别 */ aux: Uint8Array;
  /** 三级细节的索引 */ idx: Uint32Array[]; /** 水线处的占地多边形 xz… */ foot: Float32Array[]; bound: [number, number, number, number];
}
/** 顶点 aux.w：材质里按它选岩性。0 围岩 1 冰 2 晶体 3 柱状节理 4 浮岛根 */
const CLS: Record<MonoKind, number> = { tower: 0, slab: 1, spire: 0, blade: 0, arch: 0, sky: 4, columns: 3, crystals: 2, floe: 1 };

const flatten = (f: Mono['flat'], x: number, z: number, y: number) => { if (!f) return y; const d = Math.hypot(x - f[0], z - f[1]); return d > f[2] * 1.9 ? y : lerp(f[3], y, smooth(f[2], f[2] * 1.9, d)); };
/** 行列网格 → 网格体；wrap 首尾相接。法线由网格差分得来，细节层抽稀共用顶点次序 */
function grid(nu: number, nv: number, wrap: boolean, f: (u: number, v: number, o: Float32Array) => void, cls: number, cap: boolean): Omit<MonoMesh, 'foot'> {
  const W = nu + 1, H = nv + 1, n = W * H, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), aux = new Uint8Array(n * 4), o = new Float32Array(6);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    if (wrap && i === nu) { pos.copyWithin(k * 3, j * W * 3, j * W * 3 + 3); aux.copyWithin(k * 4, j * W * 4, j * W * 4 + 4); continue; }
    o[3] = 1; o[4] = 0; o[5] = 0; f(i / nu, j / nv, o);
    pos[k * 3] = o[0]!; pos[k * 3 + 1] = o[1]!; pos[k * 3 + 2] = o[2]!;
    aux[k * 4] = clamp(o[3]!) * 255; aux[k * 4 + 1] = clamp(o[4]!) * 255; aux[k * 4 + 2] = clamp(o[5]!) * 255; aux[k * 4 + 3] = cls * 32;
  }
  let cx = 0, cy = 0, cz = 0; for (let k = 0; k < n; k++) { cx += pos[k * 3]!; cy += pos[k * 3 + 1]!; cz += pos[k * 3 + 2]!; } cx /= n; cy /= n; cz /= n;
  let br = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, il = wrap ? (i + nu - 1) % nu : Math.max(0, i - 1), ir = wrap ? (i + 1) % nu : Math.min(nu, i + 1), a = (j * W + il) * 3, b = (j * W + ir) * 3, c = (Math.max(0, j - 1) * W + i) * 3, d = (Math.min(nv, j + 1) * W + i) * 3;
    const ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!, vx = pos[d]! - pos[c]!, vy = pos[d + 1]! - pos[c + 1]!, vz = pos[d + 2]! - pos[c + 2]!;
    let x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, l = Math.hypot(x, y, z);
    if (cap && j === nv || l < 1e-7) { x = 0; y = 1; z = 0; l = 1; }
    nor[k * 4] = (x / l) * 127; nor[k * 4 + 1] = (y / l) * 127; nor[k * 4 + 2] = (z / l) * 127;
    br = Math.max(br, Math.hypot(pos[k * 3]! - cx, pos[k * 3 + 1]! - cy, pos[k * 3 + 2]! - cz));
  }
  const lod = (s: number) => { const a: number[] = []; for (let j = 0; j < nv; j += s) for (let i = 0; i < nu; i += s) { const p = j * W + i, q = p + s, r = p + s * W, t = r + s; a.push(p, r, q); if (!(cap && j + s >= nv)) a.push(q, r, t); } return new Uint32Array(a); };
  return { pos, nor, aux, idx: [lod(1), lod(2), lod(4)], bound: [cx, cy, cz, br] };
}
/** 一行顶点连成水线多边形 */
const ringAt = (m: { pos: Float32Array }, nu: number, nv: number, y: number): Float32Array => {
  const W = nu + 1, out = new Float32Array(nu * 2);
  for (let i = 0; i < nu; i++) { let k = i; for (let j = 0; j < nv; j++) { k = j * W + i; if (m.pos[(k + W) * 3 + 1]! >= y) break; } out[i * 2] = m.pos[k * 3]!; out[i * 2 + 1] = m.pos[k * 3 + 2]!; }
  return out;
};
const mul4 = (x: number) => Math.max(8, Math.round(x / 4) * 4);

/** 石峰：底部海蚀槽 → 溶蚀竖壁（贯通的裂隙、退台、岩舌）→ 参差的峰顶 */
function tower(m: Mono): MonoMesh {
  const s = m.seed * 7.13, H = m.y1, q = m.res ?? 1, nu = mul4(clamp(m.r * 1.9, 28, 92) * q), nv = mul4(clamp(24 + H * 0.26, 28, 80) * q), rr = new Rng(m.seed * 29 + 11);
  const ax = m.ax ?? 1, c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0), [lx, lz] = m.lean ?? [0, 0], sq = m.sq ?? 0, round = m.a ?? 0.3, shoulder = 1 - round, taper = sq ? 0.1 : rr.range(0.12, 0.42), blunt = rr.range(0.75, 1.25);
  const led = Array.from({ length: 3 }, (_, i) => [rr.range(0.24, 0.42) + i * 0.2, rr.range(0.06, 0.15), rr.range(0, 9)] as const);
  const tN = 7 / nv, tS = 1 - Math.max(0.26, round * 0.8); // 七行给水线上下的蚀槽
  const g = grid(nu, nv, true, (u, v, o) => {
    const th = u * TAU, ct = Math.cos(th), st = Math.sin(th); let y: number, k: number, ao = 1, notch = 0, top = 0;
    if (v < tN) { const w = v / tN; if (w < 0.3) { y = lerp(m.y0, -2.2, w / 0.3); k = lerp(1.04, 0.97, w / 0.3); } else { const e = (w - 0.3) / 0.7; y = lerp(-2.2, 4.6 + n2(ct * 2 + s, st * 2) * 1.4, e); notch = Math.sin(Math.PI * clamp(e * 1.08)) * (0.75 + 0.35 * n2(ct * 1.7 + s, st * 1.7 + 4)); k = 1; ao = 1 - notch * 0.6; } }
    else if (v < tS) { const w = (v - tN) / (tS - tN); y = lerp(4.6, H * shoulder, w); k = 1 + 0.03 * Math.sin(w * 3) - taper * Math.pow(w, 1.4); }
    else { const w = (v - tS) / (1 - tS), f = w * Math.PI / 2; y = H * shoulder + H * round * Math.sin(f) * (1 + 0.24 * n2(ct * 1.3 + s, st * 1.3) * Math.cos(f)); k = (1 + 0.03 * Math.sin(3) - taper) * Math.pow(Math.cos(f), blunt); top = w; }
    if (v >= 1) k = 0;
    const h = clamp(y / H), wall = smooth(3, 14, y), box = 1 / Math.pow(Math.pow(Math.abs(ct), 5) + Math.pow(Math.abs(st), 5), 0.2), yy = y / 46;
    const lob = n3(ct * 0.95 + s, yy * 0.8, st * 0.95 - s), mid = n3(ct * 2.5 + s, yy * 2.1 + 9, st * 2.5), sm = n3(ct * 6.5, y / 8 + s, st * 6.5), wob = n3(ct * 1.5, yy * 1.3, st * 1.5 + s) * 0.35;
    const cl = Math.pow(1 - Math.abs(n2(ct * 1.9 + s + wob, st * 1.9 + wob)), 7), fl = Math.pow(1 - Math.abs(n2(ct * 5.5 + wob * 2, st * 5.5 + s)), 4); // 大裂隙、细沟
    for (const [lh, ld, lp] of led) k -= ld * k * smooth(lh, lh + 0.035, h + 0.1 * n2(ct * 1.6 + lp, st * 1.6 + s)) * clamp(0.6 + n2(ct * 1.2 + lp * 3, st * 1.2));
    let R = m.r * k * lerp(1, box, sq) * (1 + 0.24 * lob + 0.1 * mid * wall - (0.2 * cl + 0.055 * fl) * wall) + sm * 1.6 * wall * Math.min(1, k * 2.2);
    R -= notch * clamp(m.r * 0.12, 2.4, 5); R = Math.max(R, 0);
    ao *= 1 - 0.55 * clamp(cl * 1.1 + fl * 0.35 - mid * 0.4 - sm * 0.2) * wall; ao *= lerp(0.7, 1, smooth(4, 26, y));
    const ex = R * ct * ax, ez = R * st / ax, hh = h * h * (3 - 2 * h);
    o[0] = m.x + ex * c + ez * sn + lx * hh; o[1] = y + top * (n2((ex + m.x) / 11, (ez + m.z) / 11) * 2.4 + n2((ex + m.x) / 27 + s, (ez + m.z) / 27) * m.r * 0.09); o[2] = m.z - ex * sn + ez * c + lz * hh;
    o[3] = ao; o[4] = smooth(shoulder - 0.12, shoulder + 0.1, h + 0.16 * lob + 0.06 * sm); o[5] = notch;
  }, CLS.tower, true);
  return { ...g, foot: [ringAt(g, nu, nv, 0.6)] };
}
/** 多边形化的外缘：崩解面是平的，棱角分明 */
function facets(seed: number, n: number, jag: number): (th: number) => number {
  const r = new Rng(seed * 131 + 7), a: { d: number; x: number; z: number }[] = [];
  for (let i = 0; i < n; i++) { const t = ((i + r.range(-0.36, 0.36)) / n) * TAU; a.push({ d: r.range(1 - jag, 1 + jag * 0.4), x: Math.cos(t), z: Math.sin(t) }); }
  return (th) => { const c = Math.cos(th), s = Math.sin(th); let m = 1.5; for (const p of a) { const q = c * p.x + s * p.z; if (q > 0.05) m = Math.min(m, p.d / q); } return m; };
}
/** 平顶冰架：竖直崩解面、横向年层、顶缘裂隙、水下外伸的冰脚 */
function slab(m: Mono): MonoMesh {
  const s = m.seed * 3.7, q = m.res ?? 1, nu = mul4(clamp(m.r * 1.25, 40, 176) * q), nv = mul4(44 * q), F = facets(m.seed, 11, 0.24), F2 = facets(m.seed + 9, 27, 0.07), ax = m.ax ?? 1, c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0), H = m.y1;
  const rr = new Rng(m.seed + 77), cr = Array.from({ length: 7 }, () => [rr.next() * TAU, rr.range(0.012, 0.03), rr.range(0.1, 0.34)] as const);
  const g = grid(nu, nv, true, (u, v, o) => {
    const th = u * TAU, ct = Math.cos(th), st = Math.sin(th); let R = F(th) * F2(th) * m.r * 0.92, crack = 0;
    for (const [a, w, d] of cr) { const e = Math.abs(((th - a + Math.PI * 3) % TAU) - Math.PI) / w; if (e < 1) crack = Math.max(crack, (1 - e) * d); }
    const top = H * (1 + 0.16 * n2(ct * 0.8 + s, st * 0.8 + 3)); let y: number, k = 1, ao = 1, snow = 0, blue = crack * 2.2;
    if (v < 0.18) { const w = v / 0.18; y = lerp(m.y0, -1.5, w); k = lerp(0.72, 1.07, Math.sqrt(w)) - 0.02 * w; blue = 0.6; }
    else if (v < 0.27) { const w = (v - 0.18) / 0.09; y = lerp(-1.5, 3.4, w); k = 1.05 - 0.05 * w - 0.035 * Math.sin(w * Math.PI); blue = Math.max(blue, Math.sin(w * Math.PI) * 0.8); ao = 1 - 0.3 * Math.sin(w * Math.PI); }
    else if (v < 0.66) { const w = (v - 0.27) / 0.39; y = lerp(3.4, top, w); k = 1 - 0.022 * w; }
    else { const w = (v - 0.66) / 0.34; k = 0.978 * (1 - w) ** 0.8; y = top + Math.sqrt(Math.min(w * 6, 1)) * 1.6 + w * 2; snow = smooth(0.0, 0.12, w); }
    if (v >= 1) k = 0;
    const wall = snow > 0 ? 0 : smooth(1, 6, y);
    R = R * k * (1 - crack * smooth(0.55, 0.97, k) * (0.4 + 0.6 * smooth(0, 10, y))) + wall * (n3(ct * 9 + s, y / 60, st * 9) * m.r * 0.022 + n3(ct * 22, y / 5.5 + s, st * 22) * 0.9 + n2(y / 3.2, s + ct) * 0.35);
    const ex = R * ct * ax, ez = R * st / ax, wx = m.x + ex * c + ez * sn, wz = m.z - ex * sn + ez * c;
    if (snow > 0) y += fbm(wx / 90 + s, wz / 90, 3) * H * 0.12 * snow + fbm(wx / 22, wz / 22 + s, 2) * 1.1 * snow - crack * 14 * smooth(0.5, 0.95, k);
    if (snow > 0.5) y = flatten(m.flat, wx, wz, y);
    o[0] = wx; o[1] = y; o[2] = wz; o[3] = ao * (1 - crack * 1.6); o[4] = snow; o[5] = clamp(blue + 0.25 * wall * clamp(n2(y / 2.6, s) * 0.8));
  }, CLS.slab, true);
  return { ...g, foot: [ringAt(g, nu, nv, 0.6)] };
}
/** 尖峰：由随机倾斜平面切出的多面锥（冰峰、火山颈） */
function spire(m: Mono): MonoMesh {
  const s = m.seed * 5.3, q = m.res ?? 1, H = m.y1, nu = mul4(clamp(m.r * 1.6, 36, 112) * q), nv = mul4(clamp(24 + H * 0.24, 32, 76) * q), rr = new Rng(m.seed * 17 + 3), ax = m.ax ?? 1, c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0), [lx, lz] = m.lean ?? [0, 0];
  // 崩解面：每面自有收顶高度与凹凸，再削一到两刀斜顶，才像冰峰而不是圆锥
  const pl = Array.from({ length: 11 }, (_, i) => { const t = ((i + rr.range(-0.45, 0.45)) / 11) * TAU; return { x: Math.cos(t), z: Math.sin(t), d: rr.range(0.72, 1.12), e: rr.range(0.72, 1.7), k: rr.range(0.55, 1.5) }; });
  const cut = [rr.range(0, TAU), rr.range(0, TAU)].map((a, i) => ({ x: Math.cos(a), z: Math.sin(a), t: rr.range(0.9, 1.7) * (H / m.r) * 0.55, y: H * (i ? rr.range(0.72, 0.86) : 0.97) }));
  const st3 = Array.from({ length: 3 }, (_, i) => [0.2 + i * 0.23 + rr.range(-0.06, 0.06), rr.range(0.05, 0.13), rr.range(0, 9)] as const);
  const g = grid(nu, nv, true, (u, v, o) => {
    const th = u * TAU, ct = Math.cos(th), st = Math.sin(th), h0 = v < 0.12 ? 0 : (v - 0.12) / 0.88; let y = v < 0.12 ? lerp(m.y0, 1, v / 0.12) : lerp(1, H, h0 ** 0.92), R = 1.6; const h = Math.max(0, y / H);
    for (const p of pl) { const w = ct * p.x + st * p.z; if (w > 0.04) R = Math.min(R, (p.d * Math.max(0, 1 - Math.pow(h / p.e, p.k + 0.35))) / w); }
    R = Math.min(R, 1.15 * Math.pow(Math.max(0, 1 - h), 0.6)); for (const [a, d, l] of st3) R *= 1 - d * smooth(a, a + 0.02, h + 0.09 * n2(ct * 1.8 + l, st * 1.8 + s)); if (v >= 1) R = 0; if (y < 0) R *= 1 + 0.12 * Math.min(1, -y / 20);
    const wall = smooth(0, 8, y) * clamp(R * 5), rg = n3(ct * 3.4 + s, y / 40, st * 3.4), fi = n3(ct * 11, y / 11 + s, st * 11), cr = Math.pow(1 - Math.abs(n2(ct * 4.4 + s, st * 4.4 + y * 0.004)), 6);
    const rad = Math.max(0, R * m.r + wall * (rg * m.r * 0.11 + fi * 1.7 - cr * m.r * 0.08)), px = rad * ct, pz = rad * st; for (const k of cut) y = Math.min(y, Math.max(4, k.y - k.t * (px * k.x + pz * k.z)) + rg * 2);
    const ex = px * ax, ez = pz / ax, hh = h * h;
    o[0] = m.x + ex * c + ez * sn + lx * hh; o[1] = y; o[2] = m.z - ex * sn + ez * c + lz * hh;
    o[3] = (1 - 0.55 * clamp(cr * 1.2 - rg * 0.4 - fi * 0.4)) * lerp(0.75, 1, smooth(0, 20, y)); o[4] = clamp(0.5 + n2(ct * 2 + s, y / 30) - 0.2); o[5] = clamp(cr * 1.1 - rg * 0.5);
  }, CLS.spire, true);
  return { ...g, foot: [ringAt(g, nu, nv, 0.6)] };
}
/** 刀锋：斜置岩层，一面是光滑的层面，一面是层层断口的陡崖。u 沿走向，v 自层面坡脚翻过刃口到崖脚 */
function blade(m: Mono): MonoMesh {
  const s = m.seed * 2.9, q = m.res ?? 1, L = m.r * (m.ax ?? 2.4), H = m.y1, dip = m.a ?? 0.85, nu = mul4(clamp(L * 0.55, 32, 120) * q), nv = mul4(clamp(30 + H * 0.12, 36, 60) * q), c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0);
  const rr = new Rng(m.seed * 19 + 1), peak = rr.range(-0.4, 0.4), dirS = rr.chance(0.5) ? 1 : -1, teeth = Array.from({ length: 8 }, (_, i) => { const a = i ? rr.range(-0.92, 0.92) : peak, h = i ? (1 - Math.abs(a - peak) / (1.05 + Math.abs(peak))) * rr.range(0.62, 1) : 1; return [a, h, rr.range(0.75, 1.5), rr.range(3.5, 9)] as const; });
  const crest = (t: number) => { let k = 0.56 * (1 - Math.pow(Math.abs(t - peak) / (1 + Math.abs(peak)), 1.5)); for (const [a, h, gen, stp] of teeth) { const e = (t - a) * dirS; k = Math.max(k, h - (e > 0 ? e * stp : -e * gen)); } return k; }; // 一排锯齿：迎浪侧陡、背浪侧缓
  const g = grid(nu, nv, false, (u, v, o) => {
    const t = u * 2 - 1, ends = clamp((1 - Math.abs(t)) * 7), hc = Math.max(m.y0 + 1, lerp(m.y0, H, clamp(crest(t)) * ends) + n2(t * 11 + s, 1) * 0.03 * H * ends), wD = (hc - m.y0) / Math.tan(dip), wS = (hc - m.y0) / Math.tan(1.34), along = t * L + n2(t * 2 + s, 5) * 6;
    let across: number, y: number, ao = 1, veg = 0, bed = 0;
    if (v < 0.5) { const w = v * 2; y = lerp(m.y0, hc, w); across = -wD * (1 - w); // 层面坡：大块剥落的阶
      const st = Math.floor(n2(along / 26 + s, y / 34) * 3.2 + 3) * 0.9 - 2.4 + n2(along / 9, y / 9 + s) * 0.7, k = Math.sin(w * Math.PI) ** 0.5; across -= st * k * Math.sin(dip); y += st * k * Math.cos(dip); veg = 0.7 * smooth(10, 30, y) * clamp(0.4 + n2(along / 30, y / 30 + s)); ao = lerp(0.75, 1, smooth(0, 14, y)); }
    else { const w = (v - 0.5) * 2; y = lerp(hc, m.y0, w); across = wS * w; const b = (y * Math.cos(dip) + across * Math.sin(dip)) / 6.5 + n2(along / 50 + s, y / 40) * 0.8, f = b - Math.floor(b), k = Math.min(1, w * 5) * smooth(-4, 6, y);
      bed = f; across += (smooth(0.0, 0.25, f) - 0.5 * f) * 4.2 * k + n3(along / 13, y / 24, s) * 4.5 * k + n3(along / 5, y / 5, s) * 1.1 * k; ao = lerp(0.6, 1, smooth(0, 14, y)) * (0.7 + 0.3 * smooth(0, 0.35, f)); if (y < 4 && y > -3) across -= 2.6 * Math.sin(((y + 3) / 7) * Math.PI) * ends; }
    o[0] = m.x + along * c + across * sn; o[1] = y; o[2] = m.z - along * sn + across * c; o[3] = ao; o[4] = veg; o[5] = bed * 0.5;
  }, CLS.blade, false);
  const W = nu + 1, foot: number[] = [];
  const cross = (from: number, to: number, i: number) => { const st = Math.sign(to - from); let k = from * W + i; for (let j = from; j !== to; j += st) { k = j * W + i; if (g.pos[((j + st) * W + i) * 3 + 1]! >= 0.6) return k; } return -1; };
  const half = nv / 2, A: number[] = [], B: number[] = [];
  for (let i = 0; i <= nu; i++) { const a = cross(0, half, i), b = cross(nv, half, i); if (a >= 0 && b >= 0) { A.push(a); B.push(b); } }
  for (const k of A) foot.push(g.pos[k * 3]!, g.pos[k * 3 + 2]!); for (const k of B.reverse()) foot.push(g.pos[k * 3]!, g.pos[k * 3 + 2]!);
  return { ...g, foot: foot.length > 5 ? [new Float32Array(foot)] : [] };
}
/** 海蚀拱：沿半椭圆扫掠的截面，腿粗顶薄 */
function arch(m: Mono): MonoMesh {
  const s = m.seed * 4.1, q = m.res ?? 1, nu = mul4(56 * q), nv = mul4(24 * q), c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0), S = m.r, H = m.y1, T = m.a ?? S * 0.3;
  const g = grid(nv, nu, true, (v, u, o) => {
    const a = u * Math.PI, lean = 0.12 * Math.cos(a), ca = Math.cos(a), sa = Math.sin(a), leg = Math.pow(Math.abs(ca), 1.6), ph = v * TAU, cp = Math.cos(ph), sp = -Math.sin(ph);
    const cx = -ca * S, cy = lerp(m.y0, H - T * 0.8, Math.pow(sa, 0.62)), tw = T * (1 + 0.95 * leg), th = T * (0.85 + 0.35 * leg), px = -ca * 0.9, py = sa; // 截面在 (径向, 横向) 平面，近似方形
    const bx = Math.sign(cp) * Math.pow(Math.abs(cp), 0.7), bz = Math.sign(sp) * Math.pow(Math.abs(sp), 0.7), n = n3(cx / 17 + s, cy / 17, bz * 1.4) * 0.3 + n3(cx / 6 + bx, cy / 5 + s, bz * 2) * 0.1, up = bx > 0 ? 1 + 0.5 * sa : 1;
    const rx = bx * th * up * (1 + n), rz = bz * tw * (1 + n); const ex = cx + px * rx + lean * 6, y = Math.max(m.y0, cy + py * rx), ez = rz;
    o[0] = m.x + ex * c + ez * sn; o[1] = y; o[2] = m.z - ex * sn + ez * c; o[3] = (bx < 0 ? 0.62 : 1) * (1 - 0.4 * clamp(-n * 2.4)); o[4] = bx > 0.6 ? smooth(0.5, 0.9, sa) : 0; o[5] = 0;
  }, CLS.arch, false);
  const foot: Float32Array[] = []; const W = nv + 1;
  for (const dir of [1, -1]) { const p = new Float32Array(nv * 2); for (let i = 0; i < nv; i++) { let j = dir > 0 ? 0 : nu; while (j > 0 - dir && j < nu - dir && g.pos[(j * W + i) * 3 + 1]! < 0.6) j += dir; p[i * 2] = g.pos[(j * W + i) * 3]!; p[i * 2 + 1] = g.pos[(j * W + i) * 3 + 2]!; } foot.push(p); }
  return { ...g, foot };
}
/** 浮空岛：倒锥形岩根 + 起伏草甸。top 为草甸相对缘高的起伏函数 */
export type SkyTop = (x: number, z: number) => number;
function sky(m: Mono, top?: SkyTop): MonoMesh {
  const s = m.seed * 6.7, q = m.res ?? 1, nu = mul4(clamp(m.r * 1.0, 28, 168) * q), nv = mul4(clamp(m.r * 0.55, 28, 88) * q), rim = m.a ?? 8, F = facets(m.seed + 3, 9, 0.16), root = 0.42, c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0), ax = m.ax ?? 1;
  const out = (ct: number, st: number, th: number) => lerp(1, F(th), 0.35) * (0.86 + 0.16 * n2(ct * 1.1 + s, st * 1.1) + 0.07 * n2(ct * 3.1 + s, st * 3.1));
  const P = m.pad, pa = P ? [P[0] - m.x, P[1] - m.z] as const : null;
  const g = grid(nu, nv, true, (u, v, o) => {
    const th = u * TAU, ct = Math.cos(th), st = Math.sin(th); let R0 = out(ct, st, th) * m.r, rimY = rim + n2(ct * 1.6 + s, st * 1.6 + 2) * Math.min(5, m.r * 0.06);
    if (P && pa) { const b = pa[0] * ct + pa[1] * st, k = P[2] + 4, q = b * b - (pa[0] ** 2 + pa[1] ** 2 - k * k); if (q > 0 && b > 0) R0 = Math.max(R0, b + Math.sqrt(q)); const w = Math.abs(pa[0] * st - pa[1] * ct); if (b > 0) rimY = lerp(P[3], rimY, smooth(P[2] + 2, P[2] + 26, w)); }
    let y: number, R: number, ao = 1, veg = 0;
    if (v < root) { const w = v / root, lob = n3(ct * 3.2 + s, w * 1.6, st * 3.2), hang = n3(ct * 8 + s, w * 1.2, st * 8); // 倒锥：上粗下尖，垂挂的岩舌
      const jag = Math.pow(1 - Math.abs(n2(ct * 4.2 + s, st * 4.2)), 3); R = R0 * Math.pow(w, 0.72 + 0.2 * lob) * (1 + 0.09 * hang * (1 - w) + 0.1 * lob * w * (1 - w) * 4); y = lerp(m.y0, rimY - 1.4, Math.pow(w, 1.2)) - (0.5 * jag + 0.35 * clamp(hang) + 0.3 * lob) * (rim - m.y0) * (1 - w) * w * 1.9; ao = 0.4 + 0.45 * w + 0.25 * hang; }
    else { const w = (v - root) / (1 - root), k = Math.pow(1 - w, 0.92); R = R0 * k * (1 + (w === 0 ? 0.012 : 0)); const px = m.x + (R * ct * ax) * c + (R * st / ax) * sn, pz = m.z - (R * ct * ax) * sn + (R * st / ax) * c, e = smooth(0, 0.3, 1 - k); y = rimY + Math.min(w * 14, 1) * 1.2 + (top ? top(px, pz) : m.y1 - rim) * e * (top ? 1 : clamp(1 - k * k)); veg = smooth(0.0, 0.05, w); y = flatten(m.flat, px, pz, y); if (P) { const d = Math.hypot(px - P[0], pz - P[1]); y = lerp(P[3], y, smooth(P[2], P[2] + 30, d)); } if (v >= 1) R = 0; }
    const ex = R * ct * ax, ez = R * st / ax; o[0] = m.x + ex * c + ez * sn; o[1] = y; o[2] = m.z - ex * sn + ez * c; o[3] = ao; o[4] = veg; o[5] = 0;
  }, CLS.sky, true);
  return { ...g, foot: [ringAt(g, nu, nv, 0.6)] };
}
/** 棱柱丛：玄武岩柱与晶簇，平直面用独立顶点 */
function prisms(m: Mono): MonoMesh {
  const rr = new Rng(m.seed * 23 + 5), cr = m.kind === 'crystals', P: number[] = [], N: number[] = [], A: number[] = [], I: number[] = [], cls = CLS[m.kind], foot: Float32Array[] = [];
  const list: { x: number; z: number; r: number; h: number; tx: number; tz: number; y0: number }[] = [];
  if (cr) { const n = Math.round(clamp(m.r * 1.1, 6, 15)); for (let i = 0; i < n; i++) { const a = i * 2.4 + rr.range(-0.4, 0.4), d = i === 0 ? 0 : Math.sqrt(i / n) * m.r * 0.62, k = i === 0 ? 1 : rr.range(0.3, 0.75) * (1 - (0.45 * d) / m.r), h = (m.y1 - m.y0) * k; list.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: clamp(h * rr.range(0.085, 0.13), 0.5, m.r * 0.34), h, tx: (Math.cos(a) * d) / m.r * h * 0.55 + rr.range(-0.06, 0.06) * h, tz: (Math.sin(a) * d) / m.r * h * 0.55 + rr.range(-0.06, 0.06) * h, y0: m.y0 }); } }
  else { const w = 2.5, k = Math.ceil(m.r / w); for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const x = (i + (j & 1) * 0.5) * w, z = j * w * 0.866, d = Math.hypot(x, z) / m.r + n2(i * 0.31 + m.seed, j * 0.31) * 0.22; if (d > 1) continue; const h = (m.y1 - m.y0) * (1 - smooth(0.25, 1.05, d + n2(i * 0.6, j * 0.6 + m.seed) * 0.2)) + rr.range(-0.8, 0.8); if (h < 1.5) continue; list.push({ x, z, r: w * 0.585, h, tx: 0, tz: 0, y0: m.y0 }); } }
  for (const p of list) {
    const a0 = cr ? rr.next() * TAU : TAU / 12, cap = cr ? p.r * 2.1 : 0, flat = cr ? rr.range(0.6, 1.3) : 1;
    const v = (k: number, y: number, sc: number) => { const a = a0 + (k / 6) * TAU, f = y / p.h; return [m.x + p.x + Math.cos(a) * p.r * sc * (k % 2 ? flat : 1) + p.tx * f, p.y0 + y, m.z + p.z + Math.sin(a) * p.r * sc * (k % 2 ? flat : 1) + p.tz * f] as const; };
    const face = (q: (readonly [number, number, number])[], ao: number[], sp: number[], top: number) => { const [a, b, c] = [q[0]!, q[1]!, q[2]!], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; let x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const b0 = P.length / 3; q.forEach((e, i) => { P.push(...e); N.push(x * 127, y * 127, z * 127, 0); A.push(ao[i]! * 255, top * 255, sp[i]! * 255, cls * 32); }); for (let i = 1; i + 1 < q.length; i++) I.push(b0, b0 + i, b0 + i + 1); };
    const ht = p.h - cap, tip = [m.x + p.x + p.tx, p.y0 + p.h, m.z + p.z + p.tz] as const, g0 = clamp(1 - 6 / p.h) * 0.4;
    for (let k = 0; k < 6; k++) { face([v(k, 0, 1), v(k, ht, 1), v(k + 1, ht, 1), v(k + 1, 0, 1)], [0.35, 1, 1, 0.35], [1, g0, g0, 1], 0); if (cr) face([v(k, ht, 1), tip, v(k + 1, ht, 1)], [1, 1, 1], [g0, 0.1, g0], 0); }
    if (!cr) face([5, 4, 3, 2, 1, 0].map((k) => v(k, p.h, 1)), [1, 1, 1, 1, 1, 1], [0, 0, 0, 0, 0, 0], 1);
    if (p.y0 < 0.6) { const f = new Float32Array(12); for (let k = 0; k < 6; k++) { const e = v(k, 0, 1); f[k * 2] = e[0]; f[k * 2 + 1] = e[2]; } foot.push(f); }
  }
  const pos = new Float32Array(P), idx = new Uint32Array(I); let br = 1; for (let i = 0; i < pos.length; i += 3) br = Math.max(br, Math.hypot(pos[i]! - m.x, pos[i + 1]! - (m.y0 + m.y1) / 2, pos[i + 2]! - m.z));
  return { pos, nor: new Int8Array(N), aux: new Uint8Array(A), idx: [idx, idx, idx], foot, bound: [m.x, (m.y0 + m.y1) / 2, m.z, br] };
}
/** 浮冰：不规则多边形板，原点在水面，供实例化 */
function floe(m: Mono): MonoMesh {
  const F = facets(m.seed + 31, 8, 0.3), s = m.seed * 1.9;
  const g = grid(28, 8, true, (u, v, o) => {
    const th = u * TAU, ct = Math.cos(th), st = Math.sin(th), R = F(th) * m.r, w = v * 8; let y: number, k: number;
    if (w < 1) { y = -m.r * 0.1 - 1; k = 0.8 + 0.2 * w; } else if (w < 2) { y = -0.25; k = 1.05; } else if (w < 3) { y = 0.2; k = 0.985; } else if (w < 4) { y = m.y1 * 0.8; k = 0.99; } else { const e = (w - 4) / 4; k = 0.95 * (1 - e); y = m.y1 * (1 + 0.35 * n2(ct * k * 2 + s, st * k * 2)) + e * 0.15; }
    if (v >= 1) k = 0; o[0] = m.x + ct * R * k; o[1] = y; o[2] = m.z + st * R * k; o[3] = 1; o[4] = w >= 4 ? 1 : 0; o[5] = w < 3 ? 0.9 : 0.35;
  }, CLS.floe, true);
  return { ...g, foot: [ringAt(g, 28, 8, 0)] };
}
export function buildMono(m: Mono, top?: SkyTop): MonoMesh {
  switch (m.kind) { case 'tower': return tower(m); case 'slab': return slab(m); case 'spire': return spire(m); case 'blade': return blade(m); case 'arch': return arch(m); case 'sky': return sky(m, top); case 'floe': return floe(m); default: return prisms(m); }
}
