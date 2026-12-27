// 层叠岩：横纹砂岩的石柱、蘑菇顶、叠歪的松饼、阶梯山，与平顶天然拱。
// 行对着岩层走：每层四行（凹脚、下面、上面、檐口），台阶因此是硬的；隔四行抽稀后仍是一层一行，远看剪影不变。
import { clamp, lerp, smooth, TAU } from '../core/math';
import { Rng } from '../core/rng';
import { BED_IX, BEDS, CLS, DIP, facets, flatten, grid, ledge, mul4, n2, n3, ringAt, type Mono, type MonoMesh } from './terrain-grid';

const LOW = -2.4, ROWS = [0.05, 0.34, 0.68, 0.955] as const, TOP = 8;

export function tower(m: Mono): MonoMesh {
  const s = m.seed * 7.13, H = m.y1, q = m.res ?? 1, r = m.r, rr = new Rng(m.seed * 29 + 11), form = m.form ?? 'pillar', small = H < 34;
  const nu = mul4(clamp(26 + r * 0.9, 24, 76) * q), ax = m.ax ?? 1, c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0), [lx, lz] = m.lean ?? [0, 0], sq = m.sq ?? 0.25;
  // 行表：水下四行，其上一层四行，末尾是顶面。小礁石一层只有几米，改成等距细分
  const ys: number[] = [m.y0, lerp(m.y0, LOW, 0.55), LOW, -0.3];
  if (small) { const n = mul4(clamp(H * 1.1, 8, 28) * q); for (let i = 0; i < n; i++) ys.push(lerp(0.4, H, Math.pow((i + 0.6) / n, 1.05))); }
  else for (const b of BEDS) { if (b.y + b.t < 2.5) continue; if (b.y > H - 2.4) break; for (const f of ROWS) ys.push(clamp(b.y + b.t * f, 0.5 + f, H)); }
  while (ys.length % 4) ys.push(H); const side = ys.length, nv = side + TOP - 1;
  // 竖向节理：几道贯通的窄缝，把柱身分成几块
  const joints = Array.from({ length: form === 'cliff' ? 9 : rr.int(3, 6) }, (_, i) => [((i + rr.range(-0.3, 0.3)) / (form === 'cliff' ? 9 : 5)) * TAU, rr.range(0.045, 0.09), rr.range(0.05, 0.13) * (form === 'cliff' ? 1.7 : 1)] as const);
  // 松饼：两三层一摞，每摞自己错开、自己胖瘦
  const cakes = Array.from({ length: 9 }, () => { const a = rr.next() * TAU, d = rr.range(0.04, 0.17); return [Math.cos(a) * d * r, Math.sin(a) * d * r, rr.range(0.78, 1.12)] as const; }), cn = clamp(Math.round(H / (small ? 5 : 26)), 3, 8);
  const F = facets(m.seed + 5, 9, 0.2);
  const S = (h: number): number => {
    if (form === 'mush') return lerp(1.06, 0.55, smooth(0.02, 0.55, h)) + 0.8 * smooth(0.6, 0.84, h);
    if (form === 'butte') return 1.24 - 0.17 * smooth(0.24, 0.27, h) - 0.2 * smooth(0.5, 0.54, h) - 0.17 * smooth(0.76, 0.79, h) - 0.12 * h;
    if (form === 'cake') return 1;
    if (form === 'cliff') return 1.05 - 0.1 * smooth(0, 0.3, h) + 0.09 * smooth(0.4, 1, h);
    return 1.08 - 0.2 * smooth(0, 0.5, h) + 0.2 * smooth(0.72, 0.96, h);
  };
  const cake = (h: number, k: 0 | 1 | 2) => { const p = h * cn, i = Math.min(cn - 1, Math.floor(p)), f = p - i, a = cakes[i]![k], b = cakes[Math.min(cn - 1, i + 1)]![k]; return lerp(k === 2 && i === cn - 1 ? 1.12 : a, k === 2 && i + 1 >= cn - 1 ? 1.12 : b, smooth(0.86, 1, f)); };
  const g = grid(nu, nv, true, (u, v, o) => {
    const th = u * TAU, ct = Math.cos(th), st = Math.sin(th), j = Math.round(v * nv), up = j >= side - 1, w = up ? (j - side + 1) / TOP : 0, y = up ? H : ys[j]!, h = clamp(y / H);
    let k = S(h), ao = 1, veg = 0, notch = 0, ox = 0, oz = 0; if (form === 'cake') { k = cake(h, 2) * (1.06 - 0.12 * h); ox = cake(h, 0); oz = cake(h, 1); }
    if (y < 0) k *= 1 + 0.1 * clamp(-y / 14); else notch = Math.exp(-((y - 1.1) * (y - 1.1)) / 3.2);
    const box = 1 / Math.pow(Math.pow(Math.abs(ct), 5) + Math.pow(Math.abs(st), 5), 0.2), lob = n2(ct * 0.95 + s, st * 0.95 - s), mid = n3(ct * 2.2 + s, y / 38, st * 2.2), fine = n3(ct * 5.5, y / 7 + s, st * 5.5), wall = smooth(1.5, 7, y);
    let jt = 0; for (const [a, wd, dp] of joints) { const e = Math.abs(((th - a - 0.1 * n2(y / 30, a) + Math.PI * 5) % TAU) - Math.PI) / wd; if (e < 1) jt = Math.max(jt, (1 - e) * dp); }
    // 每层自有一圈胖瘦、自己崩掉几块：同一高度绕一圈不该像车床车出来的
    const bi = small ? Math.floor((y + s) * 0.9) : BED_IX(y), own = n2(ct * 1.9 + bi * 3.17, st * 1.9 + s), bite = smooth(0.2, 0.36, n2(ct * 2.7 + bi * 5.71 + s, st * 2.7)), L = small ? ledge(y * 5.5 + s) * 0.55 : ledge(y), amp = clamp(r * 0.1, 0.35, 3.4) * clamp(0.75 + 0.9 * own, 0.1, 1.5);
    let R = r * k * lerp(1, box, sq) * (0.72 * (1 + 0.13 * lob) + 0.28 * F(th) + 0.05 * mid * wall - jt * wall - 0.075 * bite * wall + 0.035 * own * wall) + (L * amp + fine * Math.min(1.3, r * 0.05)) * (y < 0 ? 0.3 : lerp(0.35, 1, wall)) - notch * clamp(r * 0.13, 0.5, 3.4);
    ao = (L < 0 ? 0.62 + 0.2 * (1 + L) : 0.9 + 0.1 * L) * (1 - 3.2 * jt) * lerp(0.72, 1, smooth(1, 14, y)) * (form === 'mush' ? 1 - 0.45 * smooth(0.5, 0.66, h) * (1 - smooth(0.78, 0.9, h)) : 1);
    let yy = y;
    if (up) { const e = 1 - w; R *= w === 0 ? 1 : 0.97 * Math.pow(e, 0.9); veg = smooth(0.02, 0.14, w); ao = lerp(0.95, 1, w); } else if (!small && L > 0.4 && y > 9) veg = 0.42 * clamp(n2(ct * 2.1 + y, st * 2.1 + s) * 2);
    if (v >= 1) R = 0; R = Math.max(R, 0);
    const ex = R * ct * ax, ez = R * st / ax, hh = h * h * (3 - 2 * h), wx = m.x + ex * c + ez * sn + lx * hh + ox, wz = m.z - ex * sn + ez * c + lz * hh + oz;
    if (up && w > 0) { yy = H + (0.5 + n2(wx / 13, wz / 13) * 0.9) * Math.min(1, w * 5) * Math.min(1.6, r * 0.09) + (1 - (1 - w) ** 2) * r * 0.1; yy = flatten(m.flat, wx, wz, yy); }
    if (form === 'cliff') yy -= ((wx - m.x) * DIP[0] + (wz - m.z) * DIP[1]) * smooth(0.04, 0.4, h); // 整摞岩层斜着
    o[0] = wx; o[1] = yy; o[2] = wz; o[3] = ao; o[4] = veg; o[5] = notch;
  }, m.cls ?? CLS.tower, true);
  return { ...g, foot: [ringAt(g, nu, nv, 0.6)], grid: [nu, nv, side - 1] };
}

/** 天然拱：一堵层理分明的平顶石墙，中间蚀穿一个圆拱洞。r 洞半宽，a 墙厚，y1 顶高 */
export function arch(m: Mono): MonoMesh {
  const s = m.seed * 4.1, q = m.res ?? 1, nu = mul4(clamp(44 + m.r * 0.5, 40, 76) * q), F = 7, nw = F * 4, c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0), H = m.y1, T = m.a ?? m.r * 0.5, W = m.r, leg = Math.max(T * 1.15, W * 0.62), hole = H * 0.7, small = H < 34;
  // 截面一圈四面：洞内壁、前脸、外壁兼顶面、背脸。前后两脸在洞沿与外沿之间拉直，条带沿拱身走
  const g = grid(nw, nu, true, (v0, u, o) => { const v = 1 - v0; // 倒着走一圈，面才朝外
    const a = u * Math.PI, ca = -Math.cos(a), sa = Math.sin(a), fi = v * 4, f = Math.floor(fi) % 4, w = fi - Math.floor(fi);
    const ix = Math.sign(ca) * Math.pow(Math.abs(ca), 0.8) * W, iy = lerp(m.y0, hole, Math.pow(sa, 0.55)); // 洞沿
    const p = 1 / Math.pow(Math.pow(Math.abs(ca), 7) + Math.pow(sa, 7), 1 / 7), ex = clamp(ca * p, -1, 1) * (W + leg), ey = lerp(m.y0, H, Math.min(1, sa * p)); // 外沿是圆角方框，才有平顶
    let t = 0, side = 0; if (f === 0) { t = 0; side = lerp(1, -1, w); } else if (f === 1) { t = w; side = -1; } else if (f === 2) { t = 1; side = lerp(-1, 1, w); } else { t = 1 - w; side = 1; }
    let x = lerp(ix, ex, t), y = lerp(iy, ey, t); const wall = smooth(0.5, 6, y), L = small ? ledge(y * 5.5 + s) * 0.6 : ledge(y), n = n3(x / 19 + s, y / 19, side * 1.3) * 0.5 + n3(x / 6, y / 6 + s, side * 2) * 0.22, rim = t * (1 - t) * 4, thick = T * 0.5 * (0.9 + 0.3 * n + 0.14 * L * wall + 0.26 * (1 - smooth(0, 0.5, sa)));
    const z = Math.sign(side) * Math.pow(Math.abs(side), 0.8) * thick * (f & 1 ? 1 + 0.06 * rim : 1), top = f === 2 ? smooth(0.35, 0.6, sa) : 0;
    if (f === 2 && !top) x += Math.sign(x) * L * T * 0.09 * wall; if (f === 0) { x -= Math.sign(ca) * n * T * 0.2; y += sa * n * T * 0.18; }
    x -= Math.sign(x) * Math.exp(-((y - 1.1) ** 2) / 3) * clamp(T * 0.1, 0.3, 2.2) * (f === 0 ? -1 : 1); y += top * (n2(x / 9 + s, z / 9) * 0.8 + 0.6 * (1 - side * side)) * Math.min(1.4, T * 0.12);
    o[0] = m.x + x * c + z * sn; o[1] = Math.max(m.y0, y); o[2] = m.z - x * sn + z * c;
    o[3] = (f === 0 ? 0.6 + 0.2 * Math.abs(side) : L < 0 ? 0.76 : 1) * lerp(0.72, 1, smooth(1, 12, y)); o[4] = Math.max(top * smooth(0.98, 0.7, Math.abs(side)), !small && L > 0.4 && y > 9 && f !== 0 ? 0.3 * clamp(n * 3) : 0); o[5] = m.cls === 1 ? clamp(0.3 + 0.5 * (f === 0 ? 1 : 0) - 0.35 * L + n * 0.4) : Math.exp(-((y - 1.1) ** 2) / 3.2);
  }, m.cls ?? CLS.arch, false);
  const foot: Float32Array[] = [], D = nw + 1; // 两条腿各一个占地多边形
  for (const dir of [1, -1]) { const p = new Float32Array(nw * 2); for (let i = 0; i < nw; i++) { let j = dir > 0 ? 0 : nu; while (j + dir >= 0 && j + dir <= nu && g.pos[(j * D + i) * 3 + 1]! < 0.6) j += dir; p[i * 2] = g.pos[(j * D + i) * 3]!; p[i * 2 + 1] = g.pos[(j * D + i) * 3 + 2]!; } foot.push(p); }
  return { ...g, foot };
}
