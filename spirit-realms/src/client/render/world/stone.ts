/**
 * 手绘感岩石：从方块逐刀切出凸多面体，再给每条棱倒角。大面平整、棱角圆润发亮，比噪声球更像石头，三角形也更少。
 * 物件（models/props）与场景（world/models）共用；结果按 (种子, 刀数, 倒角) 缓存。
 */
import { Rng } from '../../../shared/math';

type V = [number, number, number];
/** 三角形列表：p 位置、n 法线、k 明暗倍率（棱亮、各面略有深浅） */
export interface Stone { p: number[]; n: number[]; k: number[] }
const cache = new Map<string, Stone>();
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], key = (v: V) => `${Math.round(v[0] * 400)},${Math.round(v[1] * 400)},${Math.round(v[2] * 400)}`;
const nrm = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** 绕 n 逆时针排序 */
const wind = <T,>(ps: T[], at: (t: T) => V, n: V): T[] => { const c: V = [0, 0, 0]; for (const p of ps) { const v = at(p); c[0] += v[0] / ps.length; c[1] += v[1] / ps.length; c[2] += v[2] / ps.length; } const t = nrm(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), b = cross(n, t); return ps.map(p => { const v = at(p), d: V = [v[0] - c[0], v[1] - c[1], v[2] - c[2]]; return [Math.atan2(dot(d, b), dot(d, t)), p] as [number, T]; }).sort((x, y) => x[0] - y[0]).map(x => x[1]); };

/** cuts 刀数（6 简陋 ~ 14 细致）；bevel 倒角宽（0 不倒角）；半径约为 1，底面在 y≈-0.6 */
export function stone(seed: number, cuts = 11, bevel = 0.1): Stone {
  const id = `${seed}|${cuts}|${bevel}`, hit = cache.get(id); if (hit) return hit; const r = new Rng(seed * 7919 + 13), q = 1.25;
  let F: { n: V; v: V[] }[] = ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as V[]).map(n => { const a: V = Math.abs(n[1]) > 0.5 ? [1, 0, 0] : [0, 1, 0], t = cross(a, n), b = cross(n, t); return { n, v: ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => [n[0] * q + t[0] * x * q + b[0] * y * q, n[1] * q + t[1] * x * q + b[1] * y * q, n[2] * q + t[2] * x * q + b[2] * y * q] as V) }; });
  const cut = (n: V, d: number) => {
    const rim = new Map<string, V>(), out: typeof F = [];
    for (const f of F) { const v: V[] = []; for (let i = 0; i < f.v.length; i++) { const a = f.v[i], b = f.v[(i + 1) % f.v.length], da = dot(a, n) - d, db = dot(b, n) - d; if (da <= 0) v.push(a); if (da < 0 !== db < 0) { const t = da / (da - db), p: V = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; v.push(p); rim.set(key(p), p); } } const u: V[] = []; for (const p of v) if (!u.length || key(p) !== key(u[u.length - 1])) u.push(p); while (u.length > 1 && key(u[0]) === key(u[u.length - 1])) u.pop(); if (u.length > 2) out.push({ n: f.n, v: u }); }
    if (rim.size > 2) out.push({ n, v: wind([...rim.values()], p => p, n) }); F = out;
  };
  cut(nrm([r.range(-0.22, 0.22), 1, r.range(-0.22, 0.22)]), r.range(0.72, 0.9)); cut([0, -1, 0], 0.6);
  for (let i = 0; i < cuts; i++) { const y = 0.82 - 1.25 * ((i + 0.5) / cuts) + r.range(-0.12, 0.12), a = i * 2.4 + r.range(-0.45, 0.45), h = Math.sqrt(Math.max(0.05, 1 - y * y)); cut([Math.sin(a) * h, y, Math.cos(a) * h], r.range(0.78, 0.98)); }
  const o: Stone = { p: [], n: [], k: [] }, put = (p: V, n: V, k: number) => { o.p.push(...p); o.n.push(...n); o.k.push(k); };
  const E = new Map<string, { a: V; na: V; b: V; nb: V }>(), C = new Map<string, { p: V; n: V }[]>();
  for (const f of F) {
    const c: V = [0, 0, 0]; for (const v of f.v) for (let e = 0; e < 3; e++) c[e] += v[e] / f.v.length; const K = 1 + r.range(-0.1, 0.08);
    const I = f.v.map(v => { const d = Math.hypot(v[0] - c[0], v[1] - c[1], v[2] - c[2]) || 1, t = Math.min(0.42, bevel / d); return [v[0] + (c[0] - v[0]) * t, v[1] + (c[1] - v[1]) * t, v[2] + (c[2] - v[2]) * t] as V; });
    for (let i = 1; i < I.length - 1; i++) { put(I[0], f.n, K); put(I[i], f.n, K); put(I[i + 1], f.n, K); } if (!bevel) continue;
    f.v.forEach((v, i) => { const j = (i + 1) % f.v.length, kv = key(v), kw = key(f.v[j]), L = C.get(kv) ?? []; L.push({ p: I[i], n: f.n }); C.set(kv, L);
      const e = E.get(kw + '/' + kv); if (!e) { E.set(kv + '/' + kw, { a: I[i], b: I[j], na: f.n, nb: f.n }); return; }
      const q: [V, V][] = [[e.a, e.na], [I[j], f.n], [I[i], f.n], [e.b, e.nb]], u = 1.16 + 0.12 * Math.max(0, f.n[1] + e.na[1]); for (const s of [0, 1, 2, 0, 2, 3]) put(q[s][0], q[s][1], u); });
  }
  for (const L of C.values()) if (L.length > 2) { const n: V = [0, 0, 0]; for (const x of L) for (let e = 0; e < 3; e++) n[e] += x.n[e]; const w = wind(L, x => x.p, nrm(n)); for (let i = 1; i < w.length - 1; i++) for (const x of [w[0], w[i], w[i + 1]]) put(x.p, x.n, 1.24); }
  cache.set(id, o); return o;
}
