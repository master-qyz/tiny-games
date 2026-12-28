/** 八界地貌。每种风格填充高度场并给出落点/道路/群系规则与专属构件。 */
import type { Biome } from '../terrain';
import { TAU, clamp, hash2, hyp, lerp, smooth } from '../math';
import { fbm, ridge, vnoise } from './noise';
import { type Gen, type RoadOpts, VOID_Y } from './field';
import { arch, bridge, scatter } from './decor';

export interface Style {
  /** 能否放置 poi */ ok(x: number, z: number): boolean;
  road: RoadOpts;
  biome(x: number, z: number, h: number, slope: number, k: number): Biome;
  spawn?: [number, number]; boss?: [number, number];
  /** 道路完成后布置专属构件 */ dress(): void;
  // ── 以下供外圈续写（isle.ts）：g.open 置真后，环山不再参与任何一条规则 ──
  /** 原始高度函数与它的采样步长 */ raw(x: number, z: number): number; step: number;
  /** 出了旧图多远（米，≤0=仍在旧图，原样保留） */ out(x: number, z: number): number;
  /** 外圈此处能否放置 poi（只看地貌；水深、陡坡、离岸另查） */ fit(x: number, z: number, h: number): boolean;
  /** 旧图里的岛（沧溟：往里添岛即多出外海的岛） */ isl?: { x: number; z: number; r: number; h?: number; y?: number }[];
  /** 架在虚空上的桥面（旧图格号，仅天浮） */ deck?: Set<number>;
}
type Make = (g: Gen) => Generator<void, Style>;
const TILT = 0.7;
/** 边缘距离（圆角方形），配合噪声让边界自然 */
const edge = (g: Gen, x: number, z: number, wob = 16) => lerp(Math.max(Math.abs(x), Math.abs(z)), hyp(x, z) * 0.82, 0.45) + (fbm(x / 44, z / 44, g.seed + 71, 2) - 0.5) * wob * 2;
/** 旧图的环山 0..1：如今只标出旧图的边界，外圈续写时整圈去掉 */
const rim = (g: Gen, x: number, z: number, a = 0.78, b = 0.95) => g.open ? 0 : smooth(g.half * a, g.half * b, edge(g, x, z));
/** 旧图最外缘的绝壁 */
const cliff = (g: Gen, x: number, z: number) => g.open ? 0 : 34 * smooth(g.half - 13, g.half - 4, Math.max(Math.abs(x), Math.abs(z)) + 2.5 * vnoise(x / 9, z / 9, g.seed + 72));
/** 出了环山起点多远：明显在内或在外时不必算噪声 */
const beyond = (g: Gen, a = 0.78) => (x: number, z: number) => { const e = lerp(Math.max(Math.abs(x), Math.abs(z)), hyp(x, z) * 0.82, 0.45) - g.half * a; return e < -17 || e > 60 ? e : edge(g, x, z) - g.half * a; };
/** 分块索引：给出 (x,z) 所在的 32 米方格里够得着的岛（次序不变），逐格取高时不必每座都量一遍 */
export const nearby = <T extends { x: number; z: number; r: number }>(l: T[], k: number, half: number) => {
  const n = (2 * half >> 5) + 1, cells = Array.from({ length: n * n }, (_, c) => { const x = (c % n) * 32 + 16 - half, z = ((c / n) | 0) * 32 + 16 - half; return l.filter(i => Math.abs(x - i.x) <= i.r * k + 17 && Math.abs(z - i.z) <= i.r * k + 17); });
  return (x: number, z: number): T[] => cells[clamp((z + half) >> 5, 0, n - 1) * n + clamp((x + half) >> 5, 0, n - 1)];
};
/** 群系用的斑块噪声：旧图逐格照算；外圈四米一采样再插值（随用随算），省去大半开销 */
const patch = (g: Gen, d: number, salt: number, oct = 3) => {
  const M = 256, s = g.seed + salt, a = new Float32Array(M * M).fill(-1), v = (i: number, j: number) => { const k = j * M + i, q = a[k]; return q >= 0 ? q : a[k] = fbm((i - 128) * 4 / d, (j - 128) * 4 / d, s, oct); };
  return (x: number, z: number) => { if (!g.open) return fbm(x / d, z / d, s, oct); const u = x / 4 + 128, w = z / 4 + 128, i = u | 0, j = w | 0, fu = u - i; return lerp(lerp(v(i, j), v(i + 1, j), fu), lerp(v(i, j + 1), v(i + 1, j + 1), fu), w - j); };
};
/** 蜿蜒曲线：返回 [沿向 u, 到中线有符号距离 v] */
const curve = (ang: number, off: number, amp: number, len: number, ph: number) => { const s = Math.sin(ang), c = Math.cos(ang); return (x: number, z: number): [number, number] => { const u = x * s + z * c, v = x * c - z * s; return [u, v - off - amp * Math.sin(u / len + ph) - amp * 0.42 * Math.sin(u / (len * 0.43) + ph * 2.3)]; }; };
/** 曲线上某点的世界坐标 */
const onCurve = (ang: number, off: number, amp: number, len: number, ph: number, u: number): [number, number] => { const s = Math.sin(ang), c = Math.cos(ang), v = off + amp * Math.sin(u / len + ph) + amp * 0.42 * Math.sin(u / (len * 0.43) + ph * 2.3); return [u * s + v * c, u * c - v * s]; };

// ───────── 青岚：起伏草原 + 中央湖 + 河谷 + 森林带 + 远山 ─────────
const hills: Make = function* (g) {
  const { amp, scale } = g.def.terrain, s = g.seed, la = g.rng.next() * TAU, lx = Math.sin(la) * 74, lz = Math.cos(la) * 74, river = curve(la + g.rng.range(-0.5, 0.5), 0, 20, 62, g.rng.range(0, 6));
  const ra = la; const rs = Math.sin(ra), rc = Math.cos(ra);
  const raw = (x: number, z: number) => {
    let h = 2.2 + amp * Math.pow(fbm(x / scale, z / scale, s, 4), 1.25) * 1.15 + 5 * smooth(0.5, 0.8, vnoise(x / 120, z / 120, s + 5));
    const u = (x - lx) * rs + (z - lz) * rc, [, v0] = river(x - lx, z - lz), v = Math.abs(v0 - river(0, 0)[1] * smooth(120, 0, u));
    const d = hyp(x - lx, z - lz) / (46 + (fbm(x / 34, z / 34, s + 9, 2) - 0.5) * 40); h = lerp(1.5, h, smooth(0.95, 2.3, d));
    if (u > 0) h = lerp(-1.9, lerp(1.4, h, smooth(12, 46, v)), smooth(4.5, 13, v)); h = lerp(-6, h, smooth(0.6, 1.08, d));       // 湖水由远山河谷注入
    const e = rim(g, x, z); return e > 0 ? h + e * (18 + 34 * ridge(x / 70, z / 70, s + 3, 3)) + cliff(g, x, z) : h;
  }; yield* g.fill(raw);
  const forest = patch(g, 58, 21);
  return {
    raw, step: 2, out: beyond(g), fit: (x, z, h) => h > 1.4,
    ok: (x, z) => g.height(x, z) > 1.4 && rim(g, x, z) < 0.02, road: { ford: -0.35 },
    biome: (x, z, h, sl) => sl > TILT ? 'rock' : h < 0.7 ? 'sand' : rim(g, x, z) > 0.55 ? 'rock' : forest(x, z) > 0.53 ? 'forest' : 'grass',
    dress() { scatter(g, 26, 3, (x, z) => g.stand('boulder', x, z, g.rng.range(1, 2.2), g.rng.range(1, 2.2), g.rng.range(1.2, 3))); scatter(g, 5, 5, (x, z) => arch(g, x, z, 'pillar_broken')); },
  };
};

// ───────── 熔砂：沙丘 + 台地 + 熔岩峡谷 + 石拱 ─────────
const dunes: Make = function* (g) {
  const { amp, scale } = g.def.terrain, s = g.seed, a = g.rng.next() * TAU, off = g.rng.chance(0.5) ? 66 : -66, len = 74, ph = g.rng.range(0, 6), c = curve(a, off, 26, len, ph), L = g.lavaY = -9;
  const gaps = [g.rng.range(-150, -90), g.rng.range(100, 160)], open = (u: number) => gaps.reduce((m, q) => Math.max(m, 1 - smooth(8, 30, Math.abs(u - q))), 0);
  const w = g.rng.range(0, TAU), wx = Math.sin(w), wz = Math.cos(w);
  const raw = (x: number, z: number) => {
    const wp = fbm(x / 60, z / 60, s, 2) * 40, d = Math.abs(Math.sin((x * wx + z * wz + wp) / 17)), big = fbm(x / scale, z / scale, s + 1, 3);
    let h = 2 + amp * 0.62 * big + 3.4 * Math.pow(1 - d, 1.25) * smooth(0.3, 0.55, vnoise(x / 70, z / 70, s + 2) + 0.12);
    h += 8.5 * smooth(0.6, 0.66, fbm(x / 74, z / 74, s + 11, 3));                                    // 台地
    const [u, v] = c(x, z), k = 1 - open(u), wall = smooth(13 + 5 * vnoise(x / 16, z / 16, s + 4), 27, Math.abs(v)); h = lerp(lerp(h, L + 1.3 + vnoise(x / 9, z / 9, s + 6) * 0.9, k), h, wall);
    if (k > 0.85 && Math.abs(v) < 7) h = lerp(L, h, smooth(4.6, 6.6, Math.abs(v)));
    const e = rim(g, x, z); return h + e * (16 + 12 * smooth(0.3, 0.7, fbm(x / 26, z / 26, s + 7, 2)) + 8 * smooth(0.5, 0.6, e)) + cliff(g, x, z);
  }; yield* g.fill(raw, 1);
  const river = (x: number, z: number) => { const [u, v] = c(x, z); return Math.abs(v) < 6 && open(u) < 0.15; };
  for (const u of [g.rng.range(-50, -10), g.rng.range(35, 70)]) bridge(g, ...onCurve(a, off, 26, len, ph, u));
  return {
    raw, step: 1, out: beyond(g), fit: (x, z) => Math.abs(c(x, z)[1]) > 30,
    ok: (x, z) => rim(g, x, z) < 0.02 && Math.abs(c(x, z)[1]) > 30, road: { lava: L + 0.8 },
    biome: (x, z, h, sl) => h < L + 0.35 && river(x, z) ? 'lava' : sl > TILT || h > 14 ? 'rock' : Math.abs(c(x, z)[1]) < 13 ? 'rock' : 'sand',
    dress() {
      scatter(g, 26, 3, (x, z) => g.stand('spire_rock', x, z, g.rng.range(0.8, 1.8), g.rng.range(0.8, 1.8), g.rng.range(3, 8))); scatter(g, 7, 7, (x, z) => arch(g, x, z, 'arch_leg', g.rng.range(5, 8)));
      scatter(g, 4, 8, (x, z) => { for (let i = 0; i < 5; i++) { g.stand('rib', x - 6 + i * 3, z - 2.4, 0.3, 0.3, 3.6 - Math.abs(i - 2) * 0.5); g.stand('rib', x - 6 + i * 3, z + 2.4, 0.3, 0.3, 3.6 - Math.abs(i - 2) * 0.5); } g.stand('skull', x + 9, z, 1.6, 1.4, 2, { decor: true }); });
    },
  };
};

// ───────── 霜穹：冰川台地 + 冻湖冰洞 + 雪峰 ─────────
const glacier: Make = function* (g) {
  const { amp, scale } = g.def.terrain, s = g.seed, la = g.rng.next() * TAU, lakes = [{ x: Math.sin(la) * 82, z: Math.cos(la) * 82, r: 46 }, { x: Math.sin(la + 2.6) * 135, z: Math.cos(la + 2.6) * 135, r: 36 }];
  // 大湖封冻，凿有冰窟；小湖是不冻的活水（鱼群栖身处）
  const big = lakes[0], pool = lakes[1], holes = Array.from({ length: 6 }, (_, j) => { const a = g.rng.next() * 0.5 + la + j * TAU / 6, d = j % 2 ? 29 : 15; return { x: big.x + Math.sin(a) * d, z: big.z + Math.cos(a) * d, r: g.rng.range(5.5, 8) }; });
  const poolD = (x: number, z: number) => hyp(x - pool.x, z - pool.z) / (pool.r * (0.82 + 0.16 * vnoise(x / 9, z / 9, s + 31)));
  const peaks = Array.from({ length: 4 }, (_, i) => { const a = la + 1.2 + i * 1.15, d = g.rng.range(140, 185); return { x: Math.sin(a) * d, z: Math.cos(a) * d, s: g.rng.range(20, 28), h: g.rng.range(22, 34) }; });
  const lakeD = (x: number, z: number) => { let m = 9; for (const l of lakes) m = Math.min(m, hyp(x - l.x, z - l.z) / (l.r + (fbm(x / 24, z / 24, s + 9, 2) - 0.5) * l.r * 0.6)); return m; };
  const raw = (x: number, z: number) => {
    const t = (2 + amp * fbm(x / scale, z / scale, s, 4) * 1.35) / 5.5, q = Math.floor(t); let h = (q + smooth(0.5, 1, t - q)) * 5.5 + vnoise(x / 13, z / 13, s + 1) * 0.7;
    for (const p of peaks) { const d = hyp(x - p.x, z - p.z); if (d < p.s * 3.2) h += p.h * Math.exp(-d * d / (2 * p.s * p.s)) * (0.72 + 0.5 * ridge(x / 32, z / 32, s + 4, 3)); }
    h = lerp(0.28, h, smooth(0.96, 1.6, lakeD(x, z))); for (const o of holes) { const d = hyp(x - o.x, z - o.z); if (d < o.r + 2) h = lerp(-3.6, h, smooth(o.r - 1.8, o.r, d)); }
    const pd = poolD(x, z); if (pd < 1.1) h = lerp(-2.8, h, smooth(0.78, 1, pd));
    const e = rim(g, x, z); return h + e * (18 + 36 * ridge(x / 58, z / 58, s + 3, 3)) + cliff(g, x, z);
  }; yield* g.fill(raw, 1);
  const high = (x: number, z: number) => peaks.some(p => hyp(x - p.x, z - p.z) < p.s * 1.5);
  const forest = patch(g, 52, 21);
  return {
    raw, step: 1, out: beyond(g), fit: (x, z, h) => h > 0.9 && lakeD(x, z) > 1.35 && !high(x, z),
    ok: (x, z) => rim(g, x, z) < 0.02 && lakeD(x, z) > 1.35 && !high(x, z), road: { ford: 0.28 },
    biome: (x, z, h, sl) => lakeD(x, z) < 1.03 && h < 0.7 ? 'crystal' : sl > TILT ? 'rock' : h > 3 && forest(x, z) > 0.56 ? 'forest' : 'snow',
    dress() { scatter(g, 30, 3, (x, z) => { const h = g.rng.range(3, 9); g.stand('spire_ice', x, z, h * 0.16, h * 0.16, h, { walk: false }); }); scatter(g, 14, 3, (x, z) => g.stand('boulder', x, z, g.rng.range(1, 2.4), g.rng.range(1, 2.4), g.rng.range(1.2, 2.8))); scatter(g, 4, 6, (x, z) => arch(g, x, z, 'arch_leg', 5)); },
  };
};

// ───────── 沧溟：群岛 + 浅滩 + 珊瑚礁 ─────────
const archipelago: Make = function* (g) {
  const { amp, scale } = g.def.terrain, s = g.seed, isl: { x: number; z: number; r: number; h: number }[] = [{ x: 0, z: 0, r: 72, h: 1 }];
  for (let t = 0; t < 900 && isl.length < 15; t++) { const a = g.rng.next() * TAU, d = Math.sqrt(g.rng.next()) * g.half * 0.98, x = Math.sin(a) * d, z = Math.cos(a) * d, r = isl.length < 4 ? 42 : g.rng.range(18, 34); if (Math.max(Math.abs(x), Math.abs(z)) + r > g.half - 22 || isl.some(o => hyp(o.x - x, o.z - z) < o.r + r + 14)) continue; isl.push({ x, z, r, h: g.rng.range(0.5, 1.3) }); }
  g.isles = isl.map(i => ({ x: i.x, z: i.z, r: i.r, y: 2 }));
  const raw = (x: number, z: number) => {
    let m = -9, hh = 1; const nz = (fbm(x / 27, z / 27, s, 3) - 0.5) * 24; for (const i of isl) { const k = i.r + nz - hyp(x - i.x, z - i.z); if (k > m) { m = k; hh = i.h; } }
    const sea = lerp(-1.1, -10 - 3 * fbm(x / 40, z / 40, s + 2, 2), smooth(-3, -44, m)) + (vnoise(x / 11, z / 11, s + 8) - 0.5) * 1.1 * smooth(0, -8, m);
    if (m <= -4) return sea; const land = 0.3 + 1.5 * smooth(0, 9, m) + (2.2 + amp * 0.85 * hh * fbm(x / (scale * 0.55), z / (scale * 0.55), s + 1, 3)) * smooth(7, 40, m) * smooth(0.28, 0.62, fbm(x / 46, z / 46, s + 5, 2) + 0.1);
    return lerp(sea, land, smooth(-4, 3, m));
  }; yield* g.fill(raw);
  const forest = patch(g, 40, 21);
  return {
    raw, step: 2, out: (x, z) => Math.max(Math.abs(x), Math.abs(z)) - g.half, fit: (x, z, h) => h > 1.3, isl,
    ok: (x, z) => g.height(x, z) > 1.3 && Math.max(Math.abs(x), Math.abs(z)) < g.half - 26, road: { ford: -0.32, width: 5, blend: 8 },
    biome: (x, z, h, sl) => sl > TILT ? 'rock' : h < 1.75 ? 'sand' : forest(x, z) > 0.52 ? 'forest' : 'grass',
    dress() {
      const reef = (x: number, z: number) => { const h = g.height(x, z); return h < -0.8 && h > -5; };
      scatter(g, 46, 2, (x, z) => g.stand('coral_big', x, z, g.rng.range(0.7, 1.8), g.rng.range(0.7, 1.8), g.rng.range(1, 3.4), { walk: true }), reef);
      scatter(g, 16, 3, (x, z) => g.stand('boulder', x, z, g.rng.range(1.2, 3), g.rng.range(1.2, 3), g.rng.range(2, 5)), (x, z) => { const h = g.height(x, z); return h > -3 && h < 3; });
      scatter(g, 3, 9, (x, z) => { const y = g.height(x, z); g.solid('shipwreck', x, z, 6, 2, y - 0.5, y + 2.6); g.solid('pillar_broken', x - 2, z, 0.25, 0.25, y + 2.6, y + 8, { decor: true }); }, (x, z) => { const h = g.height(x, z); return h > -1.6 && h < 0.8; }); scatter(g, 5, 6, (x, z) => arch(g, x, z, 'pillar', 5));
    },
  };
};

// ───────── 天浮：浮空群岛 + 天然石桥 + 踏空碎岛 ─────────
const skyisles: Make = function* (g) {
  const { amp } = g.def.terrain, s = g.seed, rng = g.rng; type I = { x: number; z: number; r: number; y: number; p: number }; const isl: I[] = [{ x: 0, z: 0, r: 50, y: 4, p: -1 }];
  const need = 13; let ring = 0;
  for (let t = 0; t < 3000 && isl.length < need; t++) {
    const k = isl.length, r = k === 1 ? 40 : k < 5 ? rng.range(32, 38) : rng.range(19, 30), par = rng.int(0, k - 1), P = isl[par], a = rng.next() * TAU, d = P.r + r + rng.range(16, 30), x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
    if (Math.max(Math.abs(x), Math.abs(z)) + r > g.half - 8 || isl.some((o, i) => i !== par && hyp(o.x - x, o.z - z) < o.r + r + 10)) { if (++ring > 2600) break; continue; }
    isl.push({ x, z, r, y: clamp(P.y + rng.range(-7, 9), -14, 34), p: par });
  }
  const foot = (i: I, x: number, z: number) => i.r * (1 + (fbm(x / 21, z / 21, s + 3, 3) - 0.5) * 0.62) - hyp(x - i.x, z - i.z);
  const by = nearby(isl, 1.35, g.half), raw = (x: number, z: number) => { let b: I | undefined, m = 0; for (const i of by(x, z)) { if (Math.abs(x - i.x) > i.r * 1.35 || Math.abs(z - i.z) > i.r * 1.35) continue; const f = foot(i, x, z); if (f > m) { m = f; b = i; } } return b ? b.y + amp * (fbm(x / 34, z / 34, s + b.r, 3) - 0.45) * smooth(0, 14, m) - 0.8 * (1 - smooth(0, 5, m)) : VOID_Y; }; yield* g.fill(raw, 1);
  const lines: [I, I, boolean][] = isl.filter(i => i.p >= 0).map(i => [isl[i.p], i, true]);
  for (let i = 0; i < isl.length; i++) for (let j = i + 1; j < isl.length; j++) { const a = isl[i], b = isl[j], gap = hyp(a.x - b.x, a.z - b.z) - a.r - b.r; if (a.p !== j && b.p !== i && gap < 34 && Math.abs(a.y - b.y) < gap * 0.34 && lines.length < isl.length + 5) lines.push([a, b, false]); }
  const ends = new Set<I>(isl); const bridgeK = new Set<number>();
  for (const [a, b, solid] of lines) {
    const L = hyp(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / L, dz = (b.z - a.z) / L; let t0 = 0, t1 = L;
    for (let t = 0; t < L; t += 0.5) if (g.height(a.x + dx * t, a.z + dz * t) > VOID_Y + 1) t0 = t; else break; for (let t = L; t > t0; t -= 0.5) if (g.height(a.x + dx * t, a.z + dz * t) > VOID_Y + 1) t1 = t; else break;
    if (t1 <= t0 + 1) { if (!solid) continue; t0 = t1 = (t0 + t1) / 2; } t0 -= 5; t1 += 5; const y0_ = () => g.mean(a.x + dx * t0, a.z + dz * t0, 2.5), y1_ = () => g.mean(b.x - dx * (L - t1), b.z - dz * (L - t1), 2.5); let y0 = y0_(), y1 = y1_(), long = 0;
    // 两岛贴得近而高差大时，桥头往岛内退，把坡放缓到走得上去（角色最多走 1.15 的坡）
    if (solid) while (Math.abs(y1 - y0) > 0.5 * (t1 - t0 - 12) && long < 24 && t0 > 4 && t1 < L - 4) { t0--; t1++; long++; y0 = y0_(); y1 = y1_(); }
    const put = (x: number, z: number, r: number, y: number, blend: number) => g.around(x, z, r + blend, (k, d) => { if (g.h[k] <= VOID_Y + 1) { if (d <= r) { g.h[k] = y; bridgeK.add(k); } } else if (blend) g.h[k] = bridgeK.has(k) ? (d < 1 ? y : g.h[k]) : lerp(g.h[k], y, 1 - smooth(r * 0.6, r + blend, d)); });
    if (long) {   // 桥面大半压在岛上：每一格按它在中线上的投影定高，岛面与桥面才接得平
      const W = 3, B = 4, cx = a.x + dx * (t0 + t1) / 2, cz = a.z + dz * (t0 + t1) / 2; g.around(cx, cz, (t1 - t0) / 2 + W + B, (k, _, px, pz) => { const x = px - a.x, z = pz - a.z, t = x * dx + z * dz, side = Math.abs(x * dz - z * dx); if (t < t0 || t > t1 || side > W + B) return; const y = lerp(y0, y1, clamp((t - t0 - 6) / (t1 - t0 - 12), 0, 1)); if (g.h[k] <= VOID_Y + 1) { if (side <= W) { g.h[k] = y; bridgeK.add(k); } } else g.h[k] = lerp(g.h[k], y, (1 - smooth(W, W + B, side)) * smooth(t0, t0 + 4, t) * (1 - smooth(t1 - 4, t1, t))); });
    } else if (solid) { const n = Math.ceil((t1 - t0) * 2); for (let i = 0; i <= n; i++) { const t = lerp(t0, t1, i / n), f = clamp((t - t0 - 6) / (t1 - t0 - 12), 0, 1), bend = Math.sin(f * Math.PI) * Math.sin(t / 9) * 1.4; put(a.x + dx * t - dz * bend, a.z + dz * t + dx * bend, 2.6 + 0.7 * vnoise(t / 4, 3, s), lerp(y0, y1, f) + Math.sin(f * Math.PI) * 0.9, f < 0.08 || f > 0.92 ? 4 : 0); } }
    else { const span = t1 - t0 - 10, n = Math.max(1, Math.round(span / 7.2)), st = span / (n + 1); for (let i = 1; i <= n; i++) { const t = t0 + 5 + st * i, y = lerp(y0, y1, (t - t0) / (t1 - t0)) + rng.range(-0.35, 0.35), o = rng.range(-1.1, 1.1); put(a.x + dx * t - dz * o, a.z + dz * t + dx * o, rng.range(2.4, 3), y, 0); g.isles?.push({ x: a.x + dx * t - dz * o, z: a.z + dz * t + dx * o, r: 2.6, y }); } }
  }
  const tiny = g.isles ?? []; g.isles = [...ends].map(i => ({ x: i.x, z: i.z, r: i.r, y: i.y })).concat(tiny);
  const far = isl.slice(1).sort((a, b) => (b.r >= 32 ? 1000 : 0) + hyp(b.x, b.z) - (a.r >= 32 ? 1000 : 0) - hyp(a.x, a.z))[0];
  const inner = (x: number, z: number) => isl.some(i => foot(i, x, z) > 5);
  const forest = patch(g, 30, 21);
  return {
    raw, step: 1, out: (x, z) => Math.max(Math.abs(x), Math.abs(z)) - g.half, fit: () => true, isl, deck: bridgeK,
    ok: inner, road: { width: 3.2, blend: 3 }, boss: [far.x, far.z],
    biome: (x, z, h, sl, k) => bridgeK.has(k) ? 'path' : sl > 0.9 ? 'rock' : forest(x, z) > 0.55 ? 'forest' : 'grass',
    dress() {
      scatter(g, 18, 2.5, (x, z) => g.stand('pillar_broken', x, z, 0.6, 0.6, g.rng.range(2, 5)), inner); scatter(g, 8, 6, (x, z) => arch(g, x, z, 'pillar', 5), inner);
      for (let i = 0; i < 26; i++) { const a = rng.next() * TAU, d = rng.range(40, g.half - 10), x = Math.sin(a) * d, z = Math.cos(a) * d; if (g.rough(x, z, 9) > 1 || g.height(x, z) > VOID_Y + 1) continue; const r = rng.range(1.5, 5), y = rng.range(-16, 30); g.solid('float_rock', x, z, r, r, y, y + r * 0.9, { decor: true }); }
    },
  };
};

// ───────── 幽冥：裂谷 + 冥河 + 枯林 ─────────
const chasm: Make = function* (g) {
  const { amp, scale } = g.def.terrain, s = g.seed, W = g.def.terrain.water!, a = g.rng.next() * TAU, p1 = [a, 58, 22, 70, g.rng.range(0, 6)] as const, p2 = [a + 1.25, -84, 18, 58, g.rng.range(0, 6)] as const, c1 = curve(...p1), c2 = curve(...p2);
  const gap = g.rng.range(-150, -100), gap2 = g.rng.range(90, 140), open = (u: number, q: number) => 1 - smooth(7, 26, Math.abs(u - q));
  const rift = (x: number, z: number) => { const [u, v] = c1(x, z), [u2, v2] = c2(x, z); return [Math.abs(v) + open(u, gap) * 30, Math.abs(v2) + open(u2, gap2) * 30 + 3]; };
  /** 上崖谷道：谷壁陡得爬不上去，沿两道裂谷每隔一段、左右轮流切一条缓坡，掉下去的人总有路回来。返回 [离中线多远, 有多像谷道 0..1]。避开桥头与陆桥 */
  const bu = [g.rng.range(-40, 0), g.rng.range(50, 90)], gully = (x: number, z: number): [number, number] => {
    let v = 99, w = 0; for (const [c, q, no] of [[c1, gap, [[bu[0], 13], [bu[1], 13]]], [c2, gap2, [[-40, 33]]]] as const) { const [u, d] = c(x, z), k = Math.round((u - 14) / 46), u0 = k * 46 + 14; if ((d > 0) !== (k % 2 === 0) || Math.abs(d) > 46 || Math.abs(u0 - q) < 30 || no.some(n => Math.abs(u0 - n[0]) < n[1])) continue; const e = 1 - smooth(2.6, 5, Math.abs(u - u0)); if (e > w) { w = e; v = Math.abs(d); } }
    return [v, w];
  };
  const raw = (x: number, z: number) => {
    let h = 3 + amp * (fbm(x / scale, z / scale, s, 4) - 0.2) * 1.1 + 2.4 * ridge(x / 40, z / 40, s + 1, 2); const [d1, d2] = rift(x, z), d = Math.min(d1, d2) + (vnoise(x / 13, z / 13, s + 2) - 0.5) * 5;
    const top = h, [gv, gw] = gully(x, z); h = lerp(lerp(W - 3.8, W + 0.7, smooth(4, 9.5, d)), h, smooth(12, 23, d)); if (gw > 0) h = Math.min(top, lerp(h, lerp(W + 0.7, top, clamp((gv - 10) / 30, 0, 1)), gw * smooth(7, 11, gv)));
    const crack = Math.abs(fbm(x / 64, z / 64, s + 14, 2) - 0.5); if (crack < 0.012) h -= 2.2 * (1 - crack / 0.012) * smooth(24, 40, d);          // 地表细裂
    const e = rim(g, x, z); return h + e * (20 + 30 * ridge(x / 46, z / 46, s + 3, 3)) + cliff(g, x, z);
  }; yield* g.fill(raw, 1);
  for (const u of bu) bridge(g, ...onCurve(...p1, u)); bridge(g, ...onCurve(...p2, g.rng.range(-60, -20)));
  const dist = (x: number, z: number) => Math.min(...rift(x, z));
  const forest = patch(g, 50, 21);
  return {
    raw, step: 1, out: beyond(g), fit: (x, z) => dist(x, z) > 27 && !gully(x, z)[1],
    ok: (x, z) => rim(g, x, z) < 0.02 && dist(x, z) > 27 && !gully(x, z)[1], road: { ford: W + 0.5 },
    biome: (x, z, h, sl) => sl > TILT ? 'rock' : h < W + 2.2 ? 'swamp' : forest(x, z) > 0.5 ? 'forest' : 'grass',
    dress() {
      scatter(g, 30, 2.5, (x, z) => { const h = g.rng.range(3, 8); g.stand('spire_rock', x, z, h * 0.16, h * 0.16, h, { walk: false }); }); scatter(g, 9, 6, (x, z) => { for (let i = 0; i < 4; i++) g.stand(g.rng.chance(0.5) ? 'pillar_broken' : 'ruin_block', x + g.rng.range(-4, 4), z + g.rng.range(-4, 4), 0.5, 0.5, g.rng.range(0.8, 3.4)); }); scatter(g, 6, 6, (x, z) => arch(g, x, z, 'arch_leg', 6));
    },
  };
};

// ───────── 机巧：棋盘街区 + 阶梯平台 + 齿轮坑 ─────────
const terraces: Make = function* (g) {
  const P = g.def.terrain.scale, s = g.seed, R = P / 2 - 7, N = Math.floor(g.half / P), plaza = (i: number, j: number) => !i && !j;
  const lift = (i: number, j: number) => { if (plaza(i, j)) return 0; const r = hash2(i, j, s + 6); return r < 0.17 ? -5 : r < 0.42 ? 1.5 : r < 0.72 ? 3 : 4.5; };
  const street = (x: number, z: number) => 2 + 7 * fbm(x / 130, z / 130, s, 2) + 0.05 * vnoise(x, z, s);
  const cell = (x: number, z: number): [number, number, number, number] => { const i = Math.round(x / P), j = Math.round(z / P); return [i, j, x - i * P, z - j * P]; };
  const raw = (x: number, z: number) => {
    const [i, j, u, v] = cell(x, z), L = lift(i, j), st = street(x, z), e = rim(g, x, z, 0.84, 0.9); let h = st;
    if (L) { const au = Math.abs(u), av = Math.abs(v), d = R - Math.max(au, av), top = street(i * P, j * P) + L; if (d > 0) { const run = Math.abs(L) / 0.36, side = Math.min(au, av), rampK = clamp(d / run, 0, 1), wall = smooth(0, 1.4, d); h = lerp(st, top, lerp(rampK, wall, smooth(3.6, 4.8, side))); } }
    return h + e * (15 + 9 * Math.floor(3 * hash2(Math.round(x / 14), Math.round(z / 14), s + 2))) + cliff(g, x, z);
  }; yield* g.fill(raw, 1);
  const spot = (x: number, z: number) => { const [i, j, u, v] = cell(x, z); return { L: lift(i, j), in: R - Math.max(Math.abs(u), Math.abs(v)), i, j, u, v }; };
  return {
    raw, step: 1, out: beyond(g, 0.84), fit: (x, z) => spot(x, z).L >= 0,
    ok: (x, z) => rim(g, x, z, 0.84, 0.9) < 0.01 && Math.max(Math.abs(x), Math.abs(z)) < g.half * 0.78 && spot(x, z).L >= 0, road: { width: 5, blend: 2.5, grade: 0.4 },
    biome: (x, z, h, sl) => { const c = spot(x, z); return sl > TILT ? 'rock' : c.in > 0 ? 'metal' : Math.abs(c.in + 7) < 3.6 ? 'path' : 'rock'; },
    dress() {
      for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
        const L = lift(i, j), cx = i * P, cz = j * P; if (plaza(i, j) || rim(g, cx, cz, 0.84, 0.9) > 0.1 || Math.max(Math.abs(cx), Math.abs(cz)) > g.half * 0.86) continue; const y = g.height(cx, cz);
        if (L < 0) { if (!g.pois.some(p => hyp(p.x - cx, p.z - cz) < p.r + 12)) g.solid('gear_big', cx, cz, 7.5, 7.5, y + 0.1, y + 1.1, { decor: true }); continue; }
        for (const [su, sv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {                                                         // 四角楼宇，十字通道留空
          const hx = g.rng.range(2.4, 4.4), hz = g.rng.range(2.4, 4.4), x = cx + su * (R - hx - 1.6), z = cz + sv * (R - hz - 1.6); if (g.rng.chance(0.22) || !g.free(x, z, Math.max(hx, hz) + 0.6)) continue;
          const tall = g.rng.chance(0.3); g.stand(tall ? 'tower_metal' : 'block_metal', x, z, tall ? hx * 0.6 : hx, tall ? hz * 0.6 : hz, tall ? g.rng.range(11, 19) : g.rng.range(3.5, 8), { walk: !tall });
        }
      }
      scatter(g, 14, 4, (x, z) => { const ax = g.rng.chance(0.5); g.stand('pipe_big', x, z, ax ? 4 : 0.6, ax ? 0.6 : 4, 1.1, { walk: true }); }); scatter(g, 26, 1.5, (x, z) => g.stand('lantern_post', x, z, 0.16, 0.16, 3.4, { walk: false }));
    },
  };
};

// ───────── 太初：旋升大地 + 星池 + 悬浮巨岩 + 晶簇，四周是混沌海 ─────────
const primal: Make = function* (g) {
  const { amp } = g.def.terrain, s = g.seed, sa = g.rng.next() * TAU, dir = g.rng.chance(0.5) ? 1 : -1, W = g.def.terrain.water!, H = g.half;
  const pools = Array.from({ length: 4 }, (_, i) => { const a = sa + 0.75 + i * 1.45, d = g.rng.range(95, 165); return { x: Math.sin(a) * d, z: Math.cos(a) * d, r: g.rng.range(13, 19) }; });
  const land = (x: number, z: number) => H * 0.86 + (fbm(x / 46, z / 46, s, 3) - 0.5) * 70 - hyp(x, z);
  const spiral = (x: number, z: number) => { const r = hyp(x, z), p = r / 52 + dir * Math.atan2(x, z) / TAU * 2, f = p - Math.floor(p); return smooth(0.05, 0.42, f) * (1 - smooth(0.62, 0.98, f)); };
  const raw = (x: number, z: number) => {
    const m = land(x, z), r = hyp(x, z); let h = 2 + amp * 0.75 * (1 - smooth(20, H * 0.75, r)) + 6 * spiral(x, z) * smooth(26, 50, r) + 4 * fbm(x / 40, z / 40, s + 1, 3);
    for (const p of pools) { const d = hyp(x - p.x, z - p.z) / p.r; h = lerp(W - 2.6, lerp(W + 1.2, h, smooth(1, 3.1, d)), smooth(0.6, 1.05, d)); } return lerp(W - 11, h, smooth(-14, 12, m));
  }; yield* g.fill(raw, 1);
  const dry = (x: number, z: number) => pools.every(p => hyp(x - p.x, z - p.z) > p.r * 1.9 + 4);
  const gems = patch(g, 34, 21), forest = patch(g, 60, 22, 2);
  return {
    raw, step: 1, out: (x, z) => -14 - land(x, z), fit: dry,
    ok: (x, z) => land(x, z) > 22 && dry(x, z), road: { ford: W + 0.4 }, spawn: [Math.sin(sa) * 158, Math.cos(sa) * 158], boss: [0, 0],
    biome: (x, z, h, sl) => sl > TILT ? 'rock' : h < W + 1.6 ? 'sand' : gems(x, z) > 0.57 ? 'crystal' : forest(x, z) > 0.6 ? 'forest' : 'grass',
    dress() {
      const inn = (x: number, z: number) => land(x, z) > 8;
      scatter(g, 34, 3, (x, z) => { const h = g.rng.range(3, 10); g.stand('spire_crystal', x, z, h * 0.15, h * 0.15, h, { walk: false }); }, inn);
      for (let i = 0; i < 40; i++) { const a = g.rng.next() * TAU, d = Math.sqrt(g.rng.next()) * (H - 20), x = Math.sin(a) * d, z = Math.cos(a) * d, r = g.rng.range(1.6, 5.5), y = Math.max(W, g.height(x, z)) + g.rng.range(9, 26); if (g.pois.some(p => hyp(p.x - x, p.z - z) < p.r + r + 6)) continue; g.solid('float_rock', x, z, r, r, y, y + r * 1.1, { decor: true }); }
      scatter(g, 9, 5, (x, z) => { const y = g.height(x, z); for (let i = 0; i < 4; i++) { const t = i * 1.5; g.solid('float_rock', x + Math.sin(t) * 3.4, z + Math.cos(t) * 3.4, 1.4, 1.4, y + 0.6 + i * 1.3, y + 1.2 + i * 1.3); } }, inn); scatter(g, 6, 6, (x, z) => arch(g, x, z, 'pillar', 6), inn);
    },
  };
};
export const STYLES: Record<string, Make> = { hills, dunes, glacier, archipelago, skyisles, chasm, terraces, primal };
