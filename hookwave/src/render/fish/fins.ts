// 鳍：有鳍条、有厚薄、边缘参差的薄膜；鲸、鲨、龟的硬鳍为双面翼形。
import { clamp, lerp, smooth } from '../../core/math';
import { Rng } from '../../core/rng';
import { type Geo, MAT, TY, type V3, add, cross, mad, mul, norm, sub } from './geo';
import type { Body } from './body';
import type { Spec, TailShape } from './spec';
const PI = Math.PI;
export interface Sheet {
  base: (u: number) => V3; /** 方向可随 v 弯 */ dir: (u: number, v: number) => V3; len: (u: number) => number;
  nu: number; nv: number; rays: number; /** 0 软鳍 1 棘鳍 2 厚肉鳍 3 飘纱 4 羽翼 */ style: number; type?: number; amp?: number; thick?: number;
  s?: number | ((z: number) => number); px?: [number, number]; key?: string; pivot?: V3; flip?: boolean; ph?: number; mat?: number; de?: number; /** 鳍根处身体的明暗位置：0 背 1 腹 */ tone?: number | ((u: number) => number);
}
export function sheet(g: Geo, o: Sheet): void {
  const sOf = typeof o.s === 'number' ? () => o.s as number : (o.s ?? ((z: number) => clamp(z + 0.5)));
  const P = (u: number, v: number): V3 => mad(o.base(u), o.dir(u, v), o.len(u) * v), key = o.key ?? 'fin' + g.count;
  const face = (sg: number) => {
    g.part(o.mat ?? (o.style === 2 ? MAT.skin : MAT.fin), o.px?.[0] ?? 192, o.px?.[1] ?? 96, key + (o.mat === undefined && o.style !== 2 ? '' : sg));
    g.grid(o.nu, o.nv, (u, v) => {
      let p = P(u, v); const b = o.base(u);
      if (o.thick) { const e = 0.01, n = norm(cross(sub(P(Math.min(1, u + e), Math.max(v, 0.05)), P(Math.max(0, u - e), Math.max(v, 0.05))), o.dir(u, v))); p = mad(p, n, sg * o.thick * Math.pow(clamp(4 * u * (1 - u)), 0.6) * (1.3 - 0.6 * u) * Math.pow(1 - v, 0.75)); }
      g.type = o.type ?? TY.fin; g.s = sOf(p[2]); g.flex = v; g.ph = (o.ph ?? 0) + u * 2.2; const pv = o.pivot ?? b; g.bx = pv[0]; g.by = pv[1]; g.bz = pv[2]; g.bw = o.amp ?? 0.01;
      g.kx = u; g.ky = v; g.m1 = o.style === 2 && o.mat === undefined ? 0.35 + 0.3 * v : o.rays; g.m2 = o.style === 2 && o.mat === undefined ? 0.2 : o.style; g.m3 = o.style === 2 && o.mat === undefined ? 1 : typeof o.tone === 'function' ? o.tone(u) : (o.tone ?? 0.3); g.de = o.de ?? (o.style === 2 || o.mat !== undefined ? 0 : 1); g.du = u * 2; g.dv = v * 2; g.dk = o.style === 2 ? 0.5 : 0;
      if (o.style === 2 && o.mat === undefined) { g.kx = p[2] + 0.5; g.ky = p[0] + v * 0.2; }
      g.vert(p[0], p[1], p[2], u, v);
    }, (sg < 0) !== !!o.flip);
  };
  if (o.thick) { face(1); face(-1); } else face(1);
}
const jag = (rng: Rng, n0: number, a: number) => { const n = Math.round(n0), t = Array.from({ length: n + 1 }, () => 1 - a * rng.next()); return (u: number) => { const x = clamp(u) * n, i = Math.min(n - 1, Math.floor(x)); return lerp(t[i], t[i + 1], x - i); }; };

/** 奇鳍（背、臀）。up=1 背 -1 腹 */
export function median(g: Geo, b: Body, o: { shape: string; at: number; len: number; size: number }, up: 1 | -1): void {
  const S = b.S, D = S.detail, rng = new Rng(S.seed + (up > 0 ? 3 : 7)), stiff = S.plan === 'shark' || S.plan === 'whale', plan = S.plan;
  const base = (s: number, k = 0.1): V3 => { const r = b.ring(s); return [0, r.C + up * (up > 0 ? r.T : r.B) * (1 - k), s - 0.5]; };
  const fin = (at: number, len: number, prof: (u: number) => number, lean: (u: number, v: number) => number, size: number, style: number, rays: number, nu: number, nv: number, amp: number, thick = 0) => {
    const jg = jag(rng, Math.max(3, rays), D ? 0.035 : 0);
    sheet(g, { base: (u) => base(at + u * len, thick ? 0.25 : 0.12), dir: (u, v) => { const a = lean(u, v); return [0, up * Math.cos(a), Math.sin(a)]; }, len: (u) => Math.max(1e-4, size * prof(u) * jg(u)) + (up > 0 ? b.ring(at + u * len).T : b.ring(at + u * len).B) * 0.12, nu: Math.max(D ? 3 : 2, nu), nv, rays, style, amp, thick: D ? thick : 0, px: [Math.max(64, 700 * len), Math.max(48, 520 * size)], flip: up < 0, ph: up > 0 ? 0 : 1.5, tone: up > 0 ? 0.12 : 0.8 });
  };
  const nv = [1, 4, 7][D], den = [5, 26, 64][D], sz = o.size, soft = [0.9, 1, 1][D] * 0.012;
  const tri = (at: number, len: number, size: number) => fin(at, len, (u) => lerp(1, 0.2, Math.pow(u, 0.62)), (u, v) => lerp(0.42, 1.12, u) + v * v * (stiff ? 0.32 : 0.38), size * 1.12, stiff ? 2 : 0, 14, [2, 6, 14][D], nv, soft * 0.6, stiff ? 0.013 * (len / 0.13) : 0);
  switch (o.shape) {
    case 'none': return;
    case 'triangle': if (plan === 'sunfish') { fin(o.at, o.len, (u) => 1 - 0.4 * u * u, (u, v) => 0.12 + v * 0.4 + u * 0.1 - v * u * 0.42, sz, 2, 18, [2, 7, 14][D], nv + 2, 0.02, 0.016); return; }
      tri(o.at, o.len, sz); if (stiff && up > 0 && plan === 'shark') tri(0.7, 0.05, sz * 0.3); if (plan === 'catfish' && up > 0) fin(S.end - 0.16, 0.08, (u) => Math.pow(Math.sin(PI * Math.min(1, u * 0.8 + 0.1)), 0.7), () => 0.9, 0.032, 0, 6, [2, 4, 8][D], nv, soft * 0.3); return;
    case 'sail': { const n = Math.round(o.len * den) + 2; fin(o.at, o.len, (u) => Math.pow(Math.sin(PI * Math.pow(clamp(u * 0.97 + 0.03), 0.62)), 0.55) * (0.82 + 0.18 * Math.sin(u * 9 + 1)) * (1 - 0.35 * u), (u, v) => 0.18 + 0.5 * u + v * 0.22, sz, 1, 22, Math.max(6, n), nv + 2, soft * 1.8); return; }
    case 'spiny': { const k = Math.round([4, 13, 26][D]); fin(o.at, o.len, (u) => { const sp = u < 0.6 ? Math.pow(Math.sin(PI * clamp(u / 0.66 + 0.1)), 0.6) * 0.86 : 0, so = u > 0.52 ? Math.pow(Math.sin(PI * clamp((u - 0.52) / 0.5)), 0.6) * 1.04 : 0, i = u * k, scal = D && u < 0.58 ? 1 - 0.28 * (1 - Math.abs(((i + 0) % 2) - 1)) : 1; return Math.max(sp * scal, so, 0.12); }, (u, v) => 0.35 + 0.45 * u + v * 0.12, sz, 1, k / 2, k, nv, soft * 0.8); return; }
    case 'long': {
      const n = Math.round(clamp(o.len * den * (plan === 'eel' || plan === 'ribbon' ? 1.1 : 1), 5, D === 2 ? 70 : 34)), rear = plan === 'disc', soft_ = plan !== 'eel' && plan !== 'ribbon' && plan !== 'flat' && !rear;
      const prof = (u: number) => rear ? smooth(0, 0.12, u) * (0.45 + 0.75 * smooth(0.25, 0.8, u)) * (1 - smooth(0.88, 1, u) * 0.75) : plan === 'flat' ? Math.pow(Math.sin(PI * clamp(u * 0.94 + 0.03)), 0.5) : soft_ ? smooth(-0.02, 0.1, u) * (1 - 0.55 * Math.pow(u, 0.7)) * (1 + 0.1 * smooth(0.8, 1, u)) : smooth(0, 0.05, u) * (1 - smooth(0.9, 1, u) * 0.6) * (plan === 'ribbon' ? 1 - 0.35 * u : 1);
      fin(o.at, o.len, prof, (u, v) => (rear ? 0.45 + 0.65 * smooth(0.4, 0.95, u) + v * 0.35 * u : plan === 'flat' ? 0.3 + 0.7 * u : 0.42 + 0.3 * u + v * (soft_ ? 0.45 : 0.25)), sz, 0, Math.round(clamp(o.len * 74, 12, 70)), n, nv, soft * (plan === 'eel' || plan === 'ribbon' ? 1.1 : 1)); return;
    }
    case 'cod': for (const [q, l, z] of [[0, 0.26, 1], [0.35, 0.3, 0.92], [0.74, 0.26, 0.78]] as const) tri(o.at + o.len * q, o.len * l, sz * z); return;
    case 'low': fin(o.at, o.len, (u) => Math.pow(Math.sin(PI * clamp(u * 0.86 + 0.1)), 0.65) * (1 - 0.2 * u), (u, v) => 0.4 + 0.55 * u + v * 0.15, sz, stiff ? 2 : 0, 12, [2, 7, 14][D], nv, soft * 1.1, stiff ? 0.008 : 0); return;
    case 'split': {
      const a = o.at, L = o.len; fin(a, L * 0.42, (u) => Math.pow(1 - u, 0.65) * smooth(-0.12, 0.08, u) * (D ? 1 - 0.22 * Math.abs(((u * 9) % 1) - 0.5) * 2 : 1), (u) => 0.3 + 0.5 * u, sz, 1, 9, [3, 9, 18][D], nv, soft * 0.7);
      fin(a + L * 0.58, L * 0.36, (u) => lerp(1, 0.28, Math.pow(u, 0.6)), (u, v) => lerp(0.45, 1.05, u) + v * v * 0.3, sz * 0.9, 0, 12, [2, 6, 12][D], nv, soft * 0.6); return;
    }
  }
}
/** 鲭科尾柄上下的小离鳍 */
export function finlets(g: Geo, b: Body, from: number): void {
  const S = b.S, n = S.detail === 2 ? 7 : 5;
  for (const up of [1, -1] as const) for (let i = 0; i < n; i++) { const s = lerp(from, S.end - 0.012, i / (n - 1)), r = b.ring(s), y = up * (up > 0 ? r.T : r.B) * 0.9, L = 0.022 * (1 - i * 0.05); sheet(g, { base: (u) => [0, y, s - 0.5 + u * 0.014], dir: (u) => [0, up * 0.62, 0.78 + u * 0.3], len: (u) => L * (1 - 0.75 * u), nu: 1, nv: 2, rays: 3, style: 0, amp: 0.002, key: 'finlet', px: [24, 24], flip: up < 0 }); }
}
export function tailFin(g: Geo, b: Body): void {
  const S = b.S, D = S.detail, ts = S.ts, sh = S.tail; if (sh === 'none' || ts <= 0) return;
  const r = b.ring(S.end), rng = new Rng(S.seed + 5), fluke = S.plan === 'whale', nu = [6, 18, 44][D], nv = [2, 6, 12][D], full = S.P.ped === 1, jg = jag(rng, 18, D && !fluke ? 0.03 : 0);
  const cfg: Record<Exclude<TailShape, 'none'>, [am: number, L: (q: number) => number, bend: number]> = {
    fork: [0.66, (q) => lerp(0.4, 1, Math.pow(Math.abs(q), 1.35)), 0.3], lunate: [1.12, (q) => lerp(0.2, 1, Math.pow(Math.abs(q), 2.1)), 0.62], round: [0.56, (q) => 0.8 + 0.2 * Math.cos(q * 1.5), -0.1],
    fan: [0.72, (q) => 0.76 + 0.24 * Math.pow(Math.abs(q), 1.8) - 0.06 * smooth(0.86, 1, Math.abs(q)), 0.12], pointed: [0.3, (q) => 1 - 0.62 * Math.pow(Math.abs(q), 1.1), 0.1], hetero: [0.95, (q) => (q < 0 ? lerp(0.3, 1, Math.pow(-q, 1.5)) : lerp(0.3, 0.55, Math.pow(q, 1.3))), 0.45], veil: [0.62, (q) => 0.5 + 0.5 * Math.pow(Math.abs(q), 1.2), 0.5],
  };
  const [am, L, bend] = cfg[sh], low = S.plan === 'flying' ? 1.35 : 1, hw = fluke ? Math.max(r.W, 0.012) : 1;
  const root = (q: number): V3 => fluke ? [q * hw, r.C + (r.T - r.B) * 0.3, S.end - 0.5 - 0.014] : [0, r.C + (q < 0 ? -q * r.T : -q * r.B) * 0.96, S.end - 0.5 - (full ? 0.004 : 0.03 - 0.018 * q * q)];
  const Lq = (q: number) => ts * (full ? 0.85 + 0.15 * Math.cos(q * 21) * (1 - q * q) + (1 - q * q) * 0.35 : L(q) * (q > 0 ? low : 1)) * jg((q + 1) / 2) + (full ? 0.012 : 0.03);
  sheet(g, { base: (u) => root(u * 2 - 1), dir: (u, v) => { const q = u * 2 - 1, a0 = sh === 'hetero' ? (q < 0 ? -q * am * 0.82 : -q * am * 1.1) : -q * am * (full ? 0.35 : 1), a = a0 * (1 - bend * (v - 0.35)); return fluke ? [-Math.sin(a), 0.03 * v, Math.cos(a)] : [0, Math.sin(a) - (sh === 'veil' ? v * v * 0.28 : 0), Math.cos(a)]; }, len: (u) => Lq(u * 2 - 1), nu, nv, rays: full ? 14 : 26, style: fluke ? 2 : S.plan === 'shark' ? 2 : sh === 'veil' ? 3 : 0, amp: sh === 'veil' ? 0.055 : fluke ? 0.004 : 0.012 * (ts / 0.17), thick: fluke ? 0.016 : S.plan === 'shark' && D ? 0.009 : 0, px: [300, 200 * clamp(ts / 0.17, 0.6, 2)], flip: fluke, tone: (u) => 0.08 + 0.84 * u });
}
/** 偶鳍（胸、腹）一侧一片 */
export function paired(g: Geo, b: Body, sd: 1 | -1, o: { s: number; phi: number; size: number; shape: string; pelvic?: boolean }): void {
  const S = b.S, D = S.detail, f = b.frame(o.s, o.phi, sd), P = mad(f.p, f.n, -0.004 - 0.02 * S.w), rng = new Rng(S.seed + 11), jg = jag(rng, 10, D ? 0.045 : 0), Z = o.size, sh = o.shape;
  const X: V3 = [sd, 0, 0], Y: V3 = [0, 1, 0], K: V3 = [0, 0, 1], nu = [3, 9, 20][D], nv = [1, 5, 9][D], stiff = S.plan === 'shark' || S.plan === 'whale' || S.plan === 'turtle' || S.plan === 'bill';
  const mixv = (a: number, c: number, d: number): V3 => norm(add(add(mul(X, a), mul(Y, c)), mul(K, d)));
  let e1: V3, ch: V3, a0: number, a1: number, L: (u: number) => number, rw: number, sweep = 0.15, style = 0, thick = 0, rays = 14, amp = 0.014 * (Z / 0.15);
  if (o.pelvic) { e1 = mixv(0.3, -0.62, 0.72); ch = mixv(0.35, 0.15, 0.9); a0 = -0.25; a1 = 0.5; L = (u) => lerp(1, 0.38, Math.pow(u, 0.8)); rw = Z * 0.24; rays = 7; if (stiff) { e1 = mixv(0.7, -0.45, 0.5); style = 2; thick = 0.006; } }
  else if (sh === 'round' || sh === 'veil') { e1 = mixv(0.62, -0.14, 0.76); ch = mixv(-0.1, -0.95, 0.12); a0 = -0.75; a1 = 0.75; L = (u) => (sh === 'veil' ? 1.8 : 1) * (0.62 + 0.38 * Math.pow(Math.sin(PI * (0.14 + 0.72 * u)), 0.9)); rw = Z * 0.26; if (sh === 'veil') style = 3; }
  else if (sh === 'pointed') { e1 = mixv(0.5, -0.12, 0.85); ch = mixv(0.05, -0.9, 0.35); a0 = -0.12; a1 = 0.6; L = (u) => lerp(1, 0.3, Math.pow(u, 0.75)); rw = Z * 0.24; rays = 12; }
  else if (sh === 'sickle') { e1 = mixv(0.83, -0.36, 0.42); ch = K; a0 = -0.05; a1 = 0.85; L = (u) => lerp(1, 0.26, Math.pow(u, 0.62)); rw = Z * 0.34; sweep = 0.45; style = 2; thick = 0.011 * (Z / 0.2); amp *= 0.35; }
  else if (sh === 'wing') { e1 = mixv(0.93, 0.12, 0.3); ch = mixv(0, -0.25, 0.95); a0 = -0.12; a1 = 1.15; L = (u) => lerp(1, 0.42, Math.pow(u, 0.9)) * (1 + 0.03 * Math.cos(u * 60)); rw = Z * 0.12; rays = 15; sweep = 0.2; amp *= 0.5; }
  else { e1 = mixv(0.8, -0.38, 0.48); ch = K; a0 = -0.1; a1 = 0.42; L = (u) => 1 - 0.5 * u * u - 0.1 * (1 - u); rw = Z * 0.3; sweep = 0.4; style = 2; thick = 0.014 * (Z / 0.2); amp *= 0.3; }
  const nrm = norm(cross(e1, ch)), t2 = norm(cross(nrm, e1)), sg = Math.sign(t2[0] * ch[0] + t2[1] * ch[1] + t2[2] * ch[2]) || 1, e2 = mul(t2, sg);
  sheet(g, { base: (u) => mad(P, ch, (u - 0.5) * rw), dir: (u, v) => { const a = lerp(a0, a1, u) + v * sweep * (sh === 'flipper' ? 1 : 0.6); return norm(add(mul(e1, Math.cos(a)), mul(e2, Math.sin(a)))); }, len: (u) => Z * L(u) * jg(u), nu, nv, rays, style, type: TY.pec, pivot: P, s: o.s, amp, thick: D ? thick : 0, key: (o.pelvic ? 'pelv' : 'pec') + sd, px: [170, 170 * clamp(Z / 0.17, 0.5, 2)], flip: sd < 0, tone: o.pelvic ? 0.82 : 0.5 });
}
export function fins(g: Geo, b: Body): void {
  const S = b.S; median(g, b, S.dorsal, 1);
  if (S.dorsal.shape === 'split' && (S.plan === 'fusiform' || S.tail === 'lunate') && S.detail) finlets(g, b, S.dorsal.at + S.dorsal.len + 0.01); else if (S.plan === 'bill' && S.detail) median(g, b, { shape: 'low', at: 0.79, len: 0.035, size: 0.03 }, 1);
  if (S.anal) median(g, b, { shape: S.anal.shape ?? (S.plan === 'eel' || S.plan === 'ribbon' || S.plan === 'flat' || S.plan === 'disc' || S.plan === 'catfish' ? 'long' : S.plan === 'puffer' || S.plan === 'box' || S.plan === 'angler' || S.plan === 'gar' ? 'low' : S.plan === 'slab' ? 'low' : 'triangle'), at: S.anal.at, len: S.anal.len, size: S.anal.size }, -1);
  tailFin(g, b);
  for (const sd of [1, -1] as const) {
    if (S.pec && !S.ex.has('wings')) paired(g, b, sd, { ...S.pec, shape: S.tail === 'veil' && S.pec.shape === 'round' ? 'veil' : S.pec.shape });
    if (S.pelv) { if (S.plan === 'ribbon') oar(g, b, sd); else paired(g, b, sd, { s: S.pelv.s, phi: S.plan === 'ray' ? 2.2 : 2.72, size: S.pelv.size, shape: 'pelvic', pelvic: true }); }
  }
}
/** 皇带鱼的腹鳍：一根长丝，末端一片小桨 */
function oar(g: Geo, b: Body, sd: 1 | -1): void {
  const S = b.S, p0 = b.frame(S.pelv!.s, 2.7, sd).p, L = S.pelv!.size, n = S.detail === 2 ? 12 : 5, path: V3[] = []; for (let i = 0; i <= n; i++) { const t = i / n; path.push([p0[0] + sd * t * 0.03, p0[1] - t * L * 0.42, p0[2] + t * t * L * 0.8]); }
  g.part(MAT.fin, 16, 64, 'oarline'); g.s = S.pelv!.s; g.m1 = 1; g.m2 = 2; g.de = 1; g.line(path, () => 0.0022, (t) => { g.flex = t; g.bx = sd * 0.02; g.by = 0.02; });
  const e = path[n]; sheet(g, { base: (u) => [e[0], e[1] + (0.5 - u) * 0.004, e[2]], dir: (u) => norm([0, -(u - 0.5) * 1.2 - 0.35, 0.9]), len: (u) => 0.045 * Math.pow(Math.sin(PI * (0.1 + u * 0.8)), 0.6), nu: 4, nv: 2, rays: 6, style: 0, type: TY.fin, s: S.pelv!.s, amp: 0.004, key: 'paddle', px: [32, 32] });
}
