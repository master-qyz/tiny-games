// 立体岩体：高度场表达不了的竖壁、悬挑、拱与浮岛，用参数曲面单独成网。层叠的岩柱、蘑菇顶与平顶拱在 terrain-stack.ts。
// 每个岩体自带三级细节（同一套行列抽稀），world/terrain.ts 把它的顶面栅格化回高度场，因此碰撞、植被与画面一致。
import { clamp, lerp, smooth, TAU } from '../core/math';
import { Rng } from '../core/rng';
import { CLS, facets, fbm, flatten, grid, mul4, n2, n3, ringAt, type Mono, type MonoMesh, type SkyTop } from './terrain-grid';
import { horn, mushroom, seaArch } from './terrain-karst';
import { arch, tower } from './terrain-stack';
export { fbm, n2, n3, ridge, type Mono, type MonoKind, type MonoMesh, type SkyTop } from './terrain-grid';

/** 平顶冰架：竖直崩解面、横向年层、顶缘裂隙、水下外伸的冰脚 */
function slab(m: Mono): MonoMesh {
  const s = m.seed * 3.7, q = m.res ?? 1, nu = mul4(clamp(m.r * 1.25, 40, 176) * q), nv = mul4(44 * q), F = facets(m.seed, 10, 0.32), F2 = facets(m.seed + 9, 26, 0.12), ax = m.ax ?? 1, c = Math.cos(m.rot ?? 0), sn = Math.sin(m.rot ?? 0), H = m.y1;
  const rr = new Rng(m.seed + 77), cr = Array.from({ length: 12 }, () => [rr.next() * TAU, rr.range(0.014, 0.045), rr.range(0.12, 0.42)] as const).sort((p, r) => p[0] - r[0]), nb = cr.length, bl = cr.map(() => [rr.range(0.55, 1.4), rr.range(0.88, 1.07)] as const);
  const g = grid(nu, nv, true, (u, v, o) => {
    const th = u * TAU, ct = Math.cos(th), st = Math.sin(th); let R = F(th) * F2(th) * m.r * 0.92, crack = 0;
    for (const [a, w, d] of cr) { const e = Math.abs(((th - a + Math.PI * 3) % TAU) - Math.PI) / w; if (e < 1) crack = Math.max(crack, (1 - e) * d); }
    // 冰裂把整圈切成块，各块高低、进出不一：崩过的冰架，不是一块蛋糕
    let a0 = -9, a1 = 9, ib = nb - 1; for (let i = 0; i < nb; i++) if (cr[i]![0] <= th) { a0 = cr[i]![0]; ib = i; } if (a0 < 0) a0 = cr[nb - 1]![0] - TAU; a1 = ib === nb - 1 ? (th < cr[0]![0] ? cr[0]![0] : cr[0]![0] + TAU) : cr[ib + 1]![0];
    const B0 = bl[ib]!, B1 = bl[(ib + 1) % nb]!, bt = smooth(a1 - 0.05, a1, th) * 0.5, Bm = bl[(ib + nb - 1) % nb]!, b0 = smooth(a0 + 0.05, a0, th) * 0.5, top = H * (B0[0] + (B1[0] - B0[0]) * bt + (Bm[0] - B0[0]) * b0) * (1 + 0.12 * n2(ct * 3 + s, st * 3)); R *= B0[1] + (B1[1] - B0[1]) * bt + (Bm[1] - B0[1]) * b0;
    let y: number, k = 1, ao = 1, snow = 0, blue = crack * 2.2;
    if (v < 0.18) { const w = v / 0.18; y = lerp(m.y0, -1.5, w); k = lerp(0.72, 1.07, Math.sqrt(w)) - 0.02 * w; blue = 0.6; }
    else if (v < 0.27) { const w = (v - 0.18) / 0.09; y = lerp(-1.5, 3.4, w); k = 1.05 - 0.05 * w - 0.035 * Math.sin(w * Math.PI); blue = Math.max(blue, Math.sin(w * Math.PI) * 0.8); ao = 1 - 0.3 * Math.sin(w * Math.PI); }
    else if (v < 0.66) { const w = (v - 0.27) / 0.39; y = lerp(3.4, top, w); k = 1 - 0.022 * w; }
    else { const w = (v - 0.66) / 0.34; k = 0.978 * (1 - w) ** 0.8; y = lerp(top, Math.max(top, H * 1.1), smooth(0.05, 0.6, w)) + Math.sqrt(Math.min(w * 6, 1)) * 1.6 + w * 2; snow = smooth(0.0, 0.12, w); }
    if (v >= 1) k = 0;
    const wall = snow > 0 ? 0 : smooth(1, 6, y);
    R = R * k * (1 - crack * smooth(0.55, 0.97, k) * (0.4 + 0.6 * smooth(0, 10, y))) + wall * ((Math.abs(n3(ct * 8 + s, y / 70, st * 8)) - 0.25) * m.r * 0.075 + n3(ct * 22, y / 5.5 + s, st * 22) * 0.9 + n2(y / 3.2, s + ct) * 0.35);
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
  }, m.cls ?? CLS.spire, true);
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
  return { ...g, foot: [ringAt(g, nu, nv, 0.6)], grid: [nu, nv, Math.round(nv * root)] };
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
  switch (m.kind) { case 'tower': return m.form === 'karst' ? mushroom(m) : tower(m); case 'slab': return slab(m); case 'spire': return m.form === 'horn' ? horn(m) : spire(m); case 'blade': return blade(m); case 'arch': return m.form === 'karst' ? seaArch(m) : arch(m); case 'sky': return sky(m, top); case 'floe': return floe(m); default: return prisms(m); }
}
