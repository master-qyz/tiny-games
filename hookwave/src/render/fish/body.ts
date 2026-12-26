// 放样鱼身：头（嘴能张、有口腔与牙）、眼（眼眶、虹膜、角膜曲面）、鳃盖。所有「像鱼的」体型都从这里出。
import { clamp, lerp, smooth } from '../../core/math';
import { Rng } from '../../core/rng';
import { type Geo, MAT, type V3, add, cross, mad, mix3, mul, norm, sub } from './geo';
import type { Spec } from './spec';
const PI = Math.PI, G1 = (x: number, w: number) => Math.exp(-(x * x) / (w * w));
export interface Ring { s: number; T: number; B: number; W: number; C: number; arc: number[]; half: number; q: number }
const NA = 20;
export class Body {
  readonly qs: number[] = []; readonly girthMax: number;
  constructor(readonly S: Spec) {
    let gm = 0; const gs: number[] = []; for (let i = 0; i <= 64; i++) { const s = (i / 64) * S.end, a = (S.T(s) + S.B(s)) / 2, b = S.W(s), g = PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))); gs.push(g); gm = Math.max(gm, g); }
    this.girthMax = gm; let q = 0; this.qs.push(0); for (let i = 1; i <= 64; i++) { q += S.end / 64 / Math.max((gs[i] + gs[i - 1]) / 2, gm * 0.22); this.qs.push(q); }
  }
  /** 鳞格纵向坐标：∫ds / 周长，使鳞片各处近似等比，向尾柄渐小 */
  qAt(s: number) { const x = clamp(s / this.S.end) * 64, i = Math.min(63, Math.floor(x)); return lerp(this.qs[i], this.qs[i + 1], x - i); }
  private memo = new Map<number, Ring>();
  ring(s: number): Ring { let r = this.memo.get(s); if (!r) this.memo.set(s, (r = this.mkRing(s))); return r; }
  private mkRing(s: number): Ring {
    const S = this.S, r: Ring = { s, T: S.T(s), B: S.B(s), W: S.W(s), C: S.C(s), arc: [0], half: 0, q: this.qAt(s) };
    let px = 0, py = r.T; for (let i = 1; i <= NA; i++) { const [x, y] = this.sec(r, (i / NA) * PI); r.half += Math.hypot(x - px, y - py); r.arc.push(r.half); px = x; py = y; }
    return r;
  }
  sec(r: Ring, phi: number): [number, number] { const c = Math.cos(phi), s = Math.max(0, Math.sin(phi)), S = this.S; return [r.W * Math.pow(s, S.px), c >= 0 ? r.T * Math.pow(c, S.py) : -r.B * Math.pow(-c, S.py)]; }
  arcAt(r: Ring, phi: number) { const x = clamp(phi / PI) * NA, i = Math.min(NA - 1, Math.floor(x)); return lerp(r.arc[i], r.arc[i + 1], x - i); }
  /** 鳃盖后缘（向后凸的弧） */
  gillEdge(phi: number) { const g = this.S.gill; return g * (0.93 + 0.13 * Math.cos(clamp((phi - 1.75) * 1.25, -PI / 2, PI / 2))); }
  mouthPhi(s: number) { const m = this.S.mouth; if (s <= m.sj) return m.f0; const t = clamp((s - m.sj) / (m.jc - m.sj)), k = m.f0 > 3 ? Math.pow(t, 0.42) : t; return s <= m.jc ? lerp(m.f0, m.f1, k) : lerp(m.f1, PI / 2, smooth(m.jc, m.jc + 0.16, s)); }
  /** 鼓胀时这一处撑开多少；河豚的脸不跟着鼓，眼睛与刺也按同一条曲线走才不会陷进去 */
  puff(s: number, phi: number) { const p = this.S.plan, u = p === 'puffer'; return (u ? 1 : 0.35) * smooth(u ? 0.05 : 0.02, u ? 0.34 : 0.2, s) * (1 - smooth(0.55, 0.8, s)) * (u || p === 'angler' ? 1 : smooth(1.1, 2.2, phi)); }
  bony() { const p = this.S.plan; return !(p === 'shark' || p === 'ray' || p === 'whale' || p === 'eel' || p === 'horse' || p === 'puffer' || p === 'box'); }
  disp(r: Ring, phi: number): number {
    const S = this.S, R = (r.T + r.B) * 0.5, e = S.eye; if (S.detail === 0 || r.s > S.gill * 1.6 + 0.05) return this.extra(r, phi, R); let d = 0;
    if (e.r > 0) { const dd = Math.hypot(r.s - e.s, (phi - e.phi) * Math.max(R * 0.8, e.r)) / e.r; d += e.r * (0.3 * G1(dd - 1.35, 0.5) - 0.42 * G1(dd, 0.95)); d += e.r * 0.28 * G1((r.s - e.s) / e.r, 2.2) * G1((phi - e.phi + 0.42) / 0.3, 1); }
    if (this.bony()) { const ed = this.gillEdge(phi), m = smooth(0.55, 0.95, phi) * (1 - smooth(2.6, 3, phi)); d += R * 0.075 * m * smooth(ed - S.gill * 0.45, ed - S.gill * 0.06, r.s) * (r.s < ed ? 1 : Math.exp(-(r.s - ed) / 0.007)); d += R * 0.05 * G1((r.s - lerp(e.s, S.gill, 0.42)) / (S.gill * 0.2), 1) * G1((phi - 1.95) / 0.45, 1); }
    // 唇：口裂两侧鼓起一道
    const m = S.mouth; if (r.s < m.jc * 1.25) { const f = this.mouthPhi(r.s), a = Math.abs(phi - f) * Math.max(R, 0.004), lw = 0.0075 * S.lip * (0.6 + S.h) + R * 0.05; d += lw * 0.9 * S.lip * G1(a / lw - 0.75, 0.75) * (1 - smooth(m.jc * 0.85, m.jc * 1.25, r.s)) * smooth(0, 0.25, (r.s - m.sj) / Math.max(1e-4, m.jc - m.sj) + (m.sj > 0 ? 0 : 0.2)) - lw * 0.4 * G1(a / lw, 0.4); }
    return d + this.extra(r, phi, R);
  }
  private extra(r: Ring, phi: number, R: number): number {
    const S = this.S; if (S.plan === 'horse' && r.s > 0.2) { const k = r.s < 0.52 ? 34 : 46, a = Math.abs(((r.s * k) % 1) - 0.5) * 2; return R * (0.13 * Math.pow(a, 3) * (0.5 + 0.7 * Math.pow(Math.abs(Math.cos(phi * 3.5)), 4)) - 0.02); }
    if (S.plan === 'angler' && S.detail) { // 一身疙瘩、眉骨压着眼、颊上两道肉褶：底栖伏击的丑相全在这几处
      const w = Math.sin(r.s * 71 + 3 * Math.sin(phi * 5)) * Math.sin(phi * 9.3 + r.s * 23) * 0.5 + 0.5, e = S.eye, face = 1 - smooth(S.gill * 0.8, S.gill * 1.6, r.s); return R * (0.055 * w * w * smooth(0.01, 0.06, r.s) + 0.13 * face * G1((r.s - e.s - 0.005) / 0.055, 1) * G1((phi - e.phi + 0.34) / 0.2, 1) + 0.06 * face * G1((r.s - S.mouth.jc * 1.12) / 0.018, 1) * smooth(1.1, 1.5, phi) * (1 - smooth(2.3, 2.8, phi)));
    }
    if (S.ex.has('armor') && r.s > S.gill * 0.3) { const f = phi / PI, a = 1 - Math.abs(((f * 5 + 0.5) % 1) - 0.5) * 2; return R * 0.07 * Math.pow(a, 3); }
    return 0;
  }
  at(r: Ring, phi: number, sd: number): V3 { const [x, y] = this.sec(r, phi), d = this.disp(r, phi), sn = Math.sin(phi), l = Math.hypot(sn * (r.T + r.B) * 0.5, Math.cos(phi) * r.W) || 1; return [(x + (d * sn * (r.T + r.B) * 0.5) / l) * sd, r.C + y + (d * Math.cos(phi) * r.W) / l, r.s - 0.5]; }
  /** 表面点与外法线 */
  frame(s: number, phi: number, sd: number): { p: V3; n: V3; r: Ring } { const e = 0.004, r = this.ring(s), p = this.at(r, phi, sd), a = this.at(this.ring(Math.max(0, s - e)), phi, sd), b = this.at(this.ring(s + e), phi, sd), c = this.at(r, phi - 0.05, sd), d = this.at(r, phi + 0.05, sd); return { p, n: mul(norm(cross(sub(b, a), sub(d, c))), sd), r }; }
  jawW(s: number, phi: number, lower: boolean): number {
    const m = this.S.mouth; if (this.S.detail === 0) return 0;
    if (lower) { if (s <= m.jc) return 1; const e = m.jc + Math.max(0.02, (this.S.gill - m.jc) * 0.62); return (1 - smooth(m.jc, e, s)) * smooth(0, 0.5, phi - this.mouthPhi(s)); }
    return m.f0 > 3 ? 0 : -0.24 * smooth(1, 0, s / m.jc) * smooth(m.f1 + 0.1, 0.2, phi * 0.6);
  }
}
/** 上下颌的转轴（y, z），供着色器与 mouth() 用 */
export const hinge = (b: Body): [number, number] => { const m = b.S.mouth, p = b.at(b.ring(m.jc), m.f1, 1); return [p[1], p[2] + 0.004]; };

export function loft(g: Geo, b: Body): void {
  const S = b.S, D = S.detail, nr = [11, 46, 120][D], nu = [2, 7, 15][D], nl = [2, 7, 14][D];
  // 环的疏密：头部、尾柄密，躯干疏
  const cum: number[] = [0]; for (let i = 1; i <= 400; i++) { const s = ((i - 0.5) / 400) * S.end; cum.push(cum[i - 1] + 1 + 5 * G1(s, 0.03) + (D ? 1.8 * G1(s - S.gill * 0.5, S.gill * 0.62) + 2.2 * G1(s - S.gill, 0.018) : 0) + 0.8 * G1(s - S.end, 0.08) + (S.plan === 'horse' ? 1.5 * smooth(0.18, 0.24, s) : 0)); }
  const ss: number[] = []; for (let i = 0, j = 0; i <= nr; i++) { const t = (i / nr) * cum[400]; while (j < 399 && cum[j + 1] < t) j++; ss.push(i === nr ? S.end : ((j + (t - cum[j]) / (cum[j + 1] - cum[j])) / 400) * S.end); }
  const rs = ss.map((s) => b.ring(s)), va = (0.5 * nu) / (nu + nl), k = S.rows / 8, scaled = S.tile[0] === 'scale' || S.tile[0] === 'plate', tailed = S.tail !== 'none' && S.end < 0.95 && S.plan !== 'whale' && S.plan !== 'sunfish';
  // 皮肤贴图的长宽按身长与围长之比分：鳐与圆盘形的围长远大于身长，平分会把斑点抹成横条
  const long = S.plan === 'eel' || S.plan === 'ribbon' || S.plan === 'dragon', ci = clamp(2 * (S.h + S.w), 0.5, 2), pw = Math.sqrt(524288 / ci); g.part(MAT.skin, long ? 1024 : pw, long ? 300 : pw * ci);
  const put = (i: number, phi: number, sd: number, v: number, lower: boolean) => {
    const r = rs[i], p = b.at(r, phi, sd), a = b.arcAt(r, phi), s = r.s, ed = b.gillEdge(phi), m = S.mouth;
    if (lower && S.jaw > 0 && s < m.jc) p[2] -= S.jaw * 0.045 * S.gill * smooth(m.jc, 0, s); // 地包天
    if (tailed && s > S.end - 0.06) { const e = smooth(S.end - 0.06, S.end, s), q = Math.sin(phi); p[2] += 0.02 * e * q * q; p[0] *= 1 - 0.72 * e * e; p[1] = r.C + (p[1] - r.C) * (1 - 0.1 * e * e); } // 尾柄收薄成圆弧，套住尾鳍根
    g.s = s; g.flex = b.puff(s, phi);
    g.bx = b.jawW(s, phi, lower); g.bw = b.bony() ? smooth(ed - S.gill * 0.5, ed, s) * (s <= ed + 0.004 ? 1 : 0) * smooth(0.6, 1.2, phi) * (1 - smooth(2.7, 3.1, phi)) : 0;
    g.kx = s; g.ky = a * sd; const av = (0.5 * a) / Math.max(1e-6, r.half); g.du = r.q * k; g.dv = (sd > 0 ? av : 1 - av) * k;
    g.dk = scaled ? S.tile[2] * smooth(ed - 0.012, ed + 0.02, s) + S.tile[2] * 0.35 * smooth(S.eye.s + S.eye.r, ed - 0.03, s) * (s < ed - 0.012 ? 1 : 0) : S.tile[2];
    g.m1 = phi / PI; g.m2 = s - ed; g.m3 = s < m.jc ? (phi - b.mouthPhi(s)) * (r.T + r.B) * 0.5 : Math.hypot(s - m.jc, (phi - m.f1) * (r.T + r.B) * 0.5) * (phi > m.f1 ? 1 : -1);
    g.vert(p[0], p[1], p[2], i / nr, v);
  };
  const fm = ss.map((s) => b.mouthPhi(s));
  g.grid(nr, nu, (_u, v, i) => put(i, v * fm[i], 1, v * va, false));
  g.grid(nr, nl, (_u, v, i) => put(i, lerp(fm[i], PI, v), 1, lerp(va, 0.5, v), true));
  g.grid(nr, nl, (_u, v, i) => put(i, lerp(PI, fm[i], v), -1, lerp(0.5, 1 - va, v), true));
  g.grid(nr, nu, (_u, v, i) => put(i, (1 - v) * fm[i], -1, lerp(1 - va, 1, v), false));
  if (D > 0) { mouth(g, b); teeth(g, b); }
  eyes(g, b);
}
function mouth(g: Geo, b: Body): void {
  const S = b.S, m = S.mouth, D = S.detail, n = D === 2 ? 14 : 6, nv = D === 2 ? 10 : 6, back = (S.gill - m.jc) * 0.7 + 0.01, s0 = m.sj + (m.jc - m.sj) * 0.03;
  const lip = (s: number) => { const r = b.ring(s); return { r, p: b.at(r, b.mouthPhi(s), 1) }; };
  g.part(MAT.mouth, 128, 128);
  for (const low of [false, true]) g.grid(n + 4, nv, (_u, v, i) => {
    const t = Math.min(1, i / n), deep = Math.max(0, i - n) / 4, s = lerp(s0, m.jc, t), { r, p } = lip(s), x = Math.cos(v * PI), arch = Math.sin(v * PI), w = Math.abs(p[0]) * (0.96 - 0.06 * t);
    const hgt = (low ? -r.B : r.T) * 0.62 * Math.min(1, t * 3 + 0.12) * (1 - Math.max(0, t - 0.6) * 0.5) * (m.f0 > 3 && low ? 0.5 : 1), sh = 1 - deep * 0.75;
    g.s = s + deep * back; g.bx = b.jawW(s, low ? 3 : 0.6, low) * (1 - deep); g.kx = t * 0.6 + deep * 0.4; g.ky = v; g.m1 = low ? 1 : 0;
    const tongue = low ? Math.exp(-((v - 0.5) ** 2) * 30) * 0.5 * Math.abs(hgt) * smooth(0.15, 0.5, t) * (1 - deep) : 0;
    g.vert(x * w * sh, p[1] + (hgt * arch + tongue) * sh, p[2] + 0.0015 + deep * back, (i / (n + 4)) * 0.98 + 0.01, v * 0.5 + (low ? 0.5 : 0));
  }, low);
}
function teeth(g: Geo, b: Body): void {
  const S = b.S, tt = S.P.teeth; if (!tt) return; const m = S.mouth, [sz, n0] = tt, rng = new Rng(S.seed), tusky = S.ex.has('tusks') ? 1.15 : 1;
  if (n0 === 1) { // 鲀的喙：上下各一片骨板
    for (const low of [false, true]) { const s = m.jc * 0.32, r = b.ring(s), p = b.at(r, b.mouthPhi(s), 1); g.part(MAT.horn, 24, 24, 'tooth'); g.s = s; g.m1 = 1; g.bx = low ? 1 : -0.24; g.blob([0, p[1] + (low ? -1 : 1) * sz * 0.1, p[2] - 0.001], [r.W * 0.72, sz * 0.62, sz * 0.75], 5, 8); }
    return;
  }
  const n = S.detail === 2 ? n0 : Math.ceil(n0 * 0.6), k = Math.min(1.3, 0.55 + S.h * 1.6) * tusky, shark = S.plan === 'shark';
  for (const low of [false, true]) for (const sd of [1, -1]) for (let i = 0; i < n; i++) {
    const t = (i + 0.5 + (low ? 0.25 : 0)) / (n + 0.3), s = lerp(m.sj, m.jc, 0.05 + t * 0.86), r = b.ring(s), p = b.at(r, b.mouthPhi(s), sd), dir = low ? 1 : -1;
    if (S.plan === 'bill' && !low) continue;
    const L = sz * k * (S.plan === 'angler' ? 0.45 + 0.75 * rng.next() : shark ? 0.75 + 0.35 * Math.sin(t * 5) : 0.7 + 0.6 * rng.next()) * (1 - t * 0.45), c: V3 = [p[0] * 0.93, p[1] - dir * L * 0.14, p[2] + 0.002];
    g.part(MAT.horn, 16, 24, 'tooth'); g.s = s; g.bx = b.jawW(s, low ? 3 : 0.6, low); g.m1 = 1;
    const tip: V3 = [c[0] * 0.9, c[1] + dir * L, c[2] + L * (shark ? 0.3 : 0.22)], mid = mix3(c, tip, 0.5); mid[0] += sd * L * 0.06;
    g.tube([c, mid, tip], (u) => L * (shark ? 0.36 : 0.16) * (1 - u) + 1e-4, S.detail === 2 ? 5 : 3, undefined, { flat: shark ? 0.35 : 1, up: [0, 0, 1] });
  }
}
/** 一对眼。pt(ψ, ρ) 给出距眼心 ρ 倍眼径处的皮肤点，用来让眼眶与头皮接缝 */
export function eyeball(g: Geo, D: number, P: V3, N: V3, r: number, sd: number, s: number, o: { skin?: (psi: number, rho: number) => { p: V3; set: () => void }; bulge?: number; pupil?: number; up?: V3; mat3?: number; flex?: number } = {}): void {
  const y = norm(sub(o.up ?? [0, 1, 0], mul(N, (o.up ?? [0, 1, 0])[0] * N[0] + (o.up ?? [0, 1, 0])[1] * N[1] + (o.up ?? [0, 1, 0])[2] * N[2]))), z = mul(cross(N, y), sd), R = r * 1.12, bul = o.bulge ?? 0.42, c = mad(P, N, -R * (1 - bul)), tm = Math.acos(clamp(1 - bul - 0.14, -0.9, 0.95));
  const [nr, na] = ([[1, 6], [4, 10], [10, 30]] as const)[D];
  g.part(MAT.eye, D === 2 ? 180 : 96, D === 2 ? 180 : 96, 'eye'); g.s = s; g.flex = o.flex ?? 0; g.m2 = o.pupil ?? 0;
  g.grid(nr, na, (u, v) => { const th = tm * Math.pow(u, 0.8), a = v * PI * 2, sn = Math.sin(th), d = add(mul(N, Math.cos(th)), add(mul(y, sn * Math.cos(a)), mul(z, sn * Math.sin(a)))); g.kx = u * Math.cos(a); g.ky = u * Math.sin(a) * sd; g.m1 = sd; const q = mad(c, d, R); g.vert(q[0], q[1], q[2], 0.5 + 0.5 * g.kx * 0.98, 0.5 + 0.5 * Math.sin(a) * u * 0.98); }, sd < 0);
  if (!o.skin || D === 0) return;
  const er = R * Math.sin(tm), en = c, ey = R * Math.cos(tm); g.part(MAT.skin, 64, 32, 'rim' + sd); g.s = s; g.flex = o.flex ?? 0;
  g.grid(D === 2 ? 6 : 3, na, (u, v) => { const a = v * PI * 2, rho = lerp(1.75, 1, u) * (er / r), sk = o.skin!(a, rho), pl = add(mad(en, N, ey), add(mul(y, Math.cos(a) * rho * r), mul(z, Math.sin(a) * rho * r))), w = smooth(0, 1, u); const q = mad(mix3(sk.p, pl, w), N, r * (0.2 * Math.sin(Math.min(1, u * 1.15) * PI) - 0.1 * smooth(0.8, 1, u))); sk.set(); g.dk *= 0.3; g.m3 = 1; g.vert(q[0], q[1], q[2], v, u); }, sd > 0);
}
function eyes(g: Geo, b: Body): void {
  const S = b.S, e = S.eye; if (e.r <= 0) return;
  const one = (s: number, phi: number, sd: number, r: number) => {
    const f = b.frame(s, phi, sd), R = Math.max(0.004, (f.r.T + f.r.B) * 0.5), N = norm([f.n[0], f.n[1] * 0.6 + 0.04, f.n[2] * 0.5 - (S.plan === 'puffer' || S.plan === 'box' ? 0.12 : 0.05)]);
    if (S.plan === 'ray') { N[1] = Math.max(N[1], 0.5); N[0] = sd * Math.abs(N[0]) + sd * 0.45; const l = Math.hypot(...N); N[0] /= l; N[1] /= l; N[2] /= l; }
    eyeball(g, S.detail, S.plan === 'ray' ? mad(f.p, N, r * 0.45) : f.p, N, r, sd, s, { flex: b.puff(s, phi), bulge: S.plan === 'ray' || S.plan === 'flat' ? 0.75 : S.plan === 'puffer' ? 0.5 : 0.4, pupil: S.plan === 'shark' || S.plan === 'ray' ? 1 : 0, skin: (a, rho) => { const s2 = Math.max(0.003, s + Math.sin(a) * rho * r), p2 = clamp(phi - (Math.cos(a) * rho * r) / R, 0.01, PI - 0.01), rr = b.ring(s2); return { p: b.at(rr, p2, sd), set: () => { g.kx = s2; g.ky = b.arcAt(rr, p2) * sd; g.m1 = p2 / PI; g.m2 = s2 - b.gillEdge(p2); } }; } });
  };
  if (S.plan === 'flat') { one(e.s, e.phi, 1, e.r); one(e.s - 0.028, e.phi - 0.52, 1, e.r); return; } // 比目鱼：两眼都在朝上的那一面
  for (const sd of [1, -1]) one(e.s, e.phi, sd, e.r);
}
