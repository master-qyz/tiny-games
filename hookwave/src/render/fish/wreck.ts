// 嵌着的沉船：半条断开的木船。有嘴的横着卡在嘴里，蟹与龟之类驮在背上。
import { clamp, lerp, smooth } from '../../core/math';
import { Rng } from '../../core/rng';
import type { Body } from './body';
import type { At } from './extras';
import { type Geo, MAT, TY, type V3, add, cross, mad, mix3, mul, norm } from './geo';
import type { Spec } from './spec';
export function wreck(g: Geo, S: Spec, b: Body | null, at: At): void {
  const D = S.detail, rng = new Rng(S.seed + 9), bite = !!b && S.mouth.jc > 0.03 && S.h > 0.15; let o: V3, X: V3, Y: V3, L: number, s: number;
  if (bite) { const m = S.mouth, r = b!.ring(m.jc * 0.5), y = b!.at(r, b!.mouthPhi(m.jc * 0.5), 1)[1]; s = 0.02; L = Math.min(0.62, S.W(m.jc) * 7.5); o = [L * 0.06, y - S.h * 0.02, m.jc * 0.42 - 0.5]; X = norm([1, 0.16, -0.22]); Y = norm([-0.1, 0.9, -0.42]); }
  else { const a = at(b ? 0.42 : 0.5, 0, 1); s = a.s; L = b ? 0.42 : S.plan === 'crab' ? 0.56 : 0.5; o = add(a.p, [0, -L * 0.03, 0]); X = norm([0.18, 0.13, -1]); Y = norm([0.22, 1, 0.1]); }
  Y = norm(add(Y, mul(X, -(X[0] * Y[0] + X[1] * Y[1] + X[2] * Y[2])))); const Z = cross(X, Y), W = L * 0.155, H = L * 0.17, P = (x: number, y: number, z: number): V3 => add(add(mad(o, X, x), mul(Y, y)), mul(Z, z)), jw = bite ? 0.42 : 0;
  const st = () => { g.s = s; g.bx = jw; }; // 船随下颌动一小半，看着像卡住而不是粘住
  const cut = (v: number) => 0.62 + 0.13 * Math.sin(v * 9 + 1) + 0.09 * Math.sin(v * 23), sec = (u: number) => { const x = lerp(-1, 1, u); return { w: W * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 2.6)), 0.62) + W * 0.03, sheer: H * 0.42 * x * x, k: 1 - 0.32 * Math.pow(Math.abs(x), 4) }; };
  const hull = (u: number, v: number, off: number): V3 => { const uu = Math.min(u, 1) * (0.5 + 0.5 * cut(v)), q = sec(uu), a = v * Math.PI, c = Math.cos(a), sn = Math.sin(a); return P(lerp(-1, 1, uu) * L * 0.5, -(sn ** 0.8) * H * q.k + H * 0.5 + q.sheer * (1 - sn) + off * sn, c * (q.w - off)); };
  for (const off of D ? [0, L * 0.012] : [0]) { g.part(MAT.wood, 420, 200, 'hull' + (off ? 1 : 0)); g.grid([5, 14, 30][D], [6, 10, 18][D], (u, v) => { st(); g.kx = u * 2.2; g.ky = v; g.m1 = 13; g.dk = 0; const p = hull(u, v, off); g.vert(p[0], p[1], p[2], u, v); }, !!off); }
  const beam = (p: V3[], r: number, key: string, planks = 1, sides = [3, 4, 6][D], flat = 1) => { g.part(MAT.wood, 128, 32, key); g.tube(p, () => r, sides, (t) => { st(); g.m1 = planks; g.kx = t * 1.5; }, { cap: true, flat }); };
  if (!D) return;
  for (const v of [0.004, 0.996]) beam(Array.from({ length: 11 }, (_, i) => hull(i / 10, v, 0)), L * 0.0135, 'gun'); // 舷缘
  for (let i = 0; i < 7; i += D === 2 ? 1 : 2) { const u = lerp(0.1, 1, i / 6), n = D === 2 ? 9 : 6, p: V3[] = []; for (let k = 0; k <= n; k++) { const v = lerp(0.02, i > 4 ? 0.98 - 0.3 * rng.next() : 0.98, k / n), uu = u * 0.5 + u * 0.5 * (i > 4 ? 0.86 + 0.09 * i * 0.2 : 0.7), q = sec(clamp(uu)), a = v * Math.PI; p.push(P(lerp(-1, 1, uu) * L * 0.5, -(Math.sin(a) ** 0.8) * H * q.k + H * 0.5 + q.sheer * (1 - Math.sin(a)) + L * 0.016, Math.cos(a) * (q.w - L * 0.014))); } beam(p, L * 0.009, 'rib'); } // 肋骨，断口处露在外面
  beam(Array.from({ length: 10 }, (_, i) => hull(i / 9, 0.5, -L * 0.012)), L * 0.014, 'keel');
  for (const u of [0.2, 0.42, 0.6]) { const q = sec(u); beam([P(lerp(-1, 1, u) * L * 0.5, H * 0.28, -q.w * 0.95), P(lerp(-1, 1, u) * L * 0.5, H * 0.28, 0), P(lerp(-1, 1, u) * L * 0.5, H * 0.28, q.w * 0.95)], L * 0.02, 'thwart', 2, [3, 5, 6][D], 0.35); }
  // 断桅、斜桁、破帆、垂缆
  const m0 = P(-L * 0.06, -H * 0.35, 0), m1 = P(L * 0.05, L * 0.4, L * 0.05); beam([m0, mix3(m0, m1, 0.5), m1], L * 0.0165, 'mast'); const y0 = P(-L * 0.16, L * 0.33, -L * 0.03), y1 = P(L * 0.24, L * 0.25, L * 0.12); beam([y0, mix3(y0, y1, 0.5), y1], L * 0.0088, 'yard');
  g.part(MAT.cloth, 160, 160, 'cloth'); g.grid(D === 2 ? 14 : 8, D === 2 ? 14 : 8, (u, v) => { const top = mix3(y0, y1, u), d = P(0, -1, 0), dd: V3 = [d[0] - o[0], d[1] - o[1], d[2] - o[2]], sag = Math.sin(u * 7) * 0.012 * v; g.type = TY.fin; g.s = s; g.flex = v; g.ph = u * 3; g.bx = top[0]; g.by = top[1]; g.bz = top[2]; g.bw = L * 0.05; g.kx = u; g.ky = v; g.de = 1; const q = add(mad(top, dd, v * L * 0.26 * (1 - 0.25 * Math.sin(u * 11) ** 2)), mul(Z, sag * L + 0.02 * L * Math.sin(v * 3))); g.vert(q[0], q[1], q[2], u, v); });
  for (let i = 0; i < 6; i++) { const u = rng.range(0.1, 0.75), v = i % 2 ? 0.01 : 0.99, a = hull(u, v, 0), n = 8, ln = L * rng.range(0.14, 0.34), p: V3[] = Array.from({ length: n + 1 }, (_, k) => [a[0], a[1] - (k / n) * ln, a[2] + 0.12 * ln * (k / n) ** 2] as V3); g.part(MAT.wood, 8, 64, 'rope'); g.m1 = 1; g.line(p, () => L * 0.0045, (t) => { g.flex = t; g.ph = i; g.bx = 0.012; g.by = 0; g.bz = 0.006; g.s = s; g.m1 = 1; }); }
  for (let i = 0; i < 9; i++) { const u = rng.range(0.05, 0.8), v = rng.range(0.05, 0.4) + (i % 2) * 0.5, a = hull(u, v, -L * 0.004), n = 5, ln = L * rng.range(0.06, 0.16), p: V3[] = Array.from({ length: n + 1 }, (_, k) => [a[0], a[1] - (k / n) * ln, a[2] + 0.3 * ln * (k / n)] as V3); g.part(MAT.moss, 8, 64, 'hair' + MAT.moss + '0'); g.line(p, (t) => L * 0.011 * (1 - t * 0.6), (t) => { g.flex = t; g.ph = i; g.bx = 0.01; g.by = 0.004; g.bz = 0.008; g.s = s; }); }
  void smooth;
}
