/** 浮岛：旧图（岛的核心）原样生成后搬到大画布中央，再往外续写一圈——岸线、山群、地貌、落点、道路、构件。
 * 旧图一格不动（环山除外：整圈抹去，换成同一套噪声往外延伸的原野），外圈另起随机数流。各界外圈长什么样见 outer.ts，规格见 docs/WORLDGEN.md 第 1.1 节 */
import type { WorldDef } from '../types';
import type { Biome, Fall, Poi, PoiKind, Shore, Site, Solid, Terrain } from '../terrain';
import { Rng, TAU, clamp, hashStr, hyp, lerp, smooth } from '../math';
import { fbm, vnoise } from './noise';
import { BIOMES, Gen, VOID_Y, type Pad, type Steps } from './field';
import { buildCore } from './layout';
import type { Style } from './styles';
import { camp, roadLamps, ruin } from './decor';
import { OUTER, type Outer, type SkyIsle } from './outer';

/** 粗网格上的量，双线性取值 */
export class Coarse {
  readonly m: number; readonly a: Float32Array;
  constructor(readonly half: number, readonly step: number) { this.m = Math.round(2 * half / step) + 1; this.a = new Float32Array(this.m * this.m); }
  *fill(f: (x: number, z: number) => number): Steps { const { m, step: s, half: H, a } = this; for (let j = 0, k = 0; j < m; j++) { for (let i = 0; i < m; i++) a[k++] = f(i * s - H, j * s - H); if (j % 32 === 31) yield; } }
  at(x: number, z: number) { const { m, a } = this, u = clamp((x + this.half) / this.step, 0, m - 1.001), v = clamp((z + this.half) / this.step, 0, m - 1.001), i = u | 0, j = v | 0, fu = u - i, k = j * m + i, p = a[k] + (a[k + 1] - a[k]) * fu; return p + (a[k + m] + (a[k + m + 1] - a[k + m]) * fu - p) * (v - j); }
  /** 值为 0 的格子是源头，其余换成到最近源头的米数（倒角距离，误差几个百分点） */
  *spread(): Steps {
    const { m, a, step: s } = this, t = s * Math.SQRT2; for (let k = 0; k < a.length; k++) if (a[k]) a[k] = 1e4;
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = j * m + i; let v = a[k]; if (i && a[k - 1] + s < v) v = a[k - 1] + s; if (j) { if (a[k - m] + s < v) v = a[k - m] + s; if (i && a[k - m - 1] + t < v) v = a[k - m - 1] + t; if (i < m - 1 && a[k - m + 1] + t < v) v = a[k - m + 1] + t; } a[k] = v; } yield;
    for (let j = m - 1; j >= 0; j--) for (let i = m - 1; i >= 0; i--) { const k = j * m + i; let v = a[k]; if (i < m - 1 && a[k + 1] + s < v) v = a[k + 1] + s; if (j < m - 1) { if (a[k + m] + s < v) v = a[k + m] + s; if (i < m - 1 && a[k + m + 1] + t < v) v = a[k + m + 1] + t; if (i && a[k + m - 1] + t < v) v = a[k + m - 1] + t; } a[k] = v; } yield;
  }
}
/** 塑形时的地貌：top=值得去的落脚点（山顶、湖畔、林间空地），gap=占地半径 */
export interface Place extends Site { top?: [number, number]; foot?: number }
type Shape = (h: number, x: number, z: number, d: number) => number;
export interface RaiseOpt { /** 不在岸边渐隐：断崖、入海的河 */ shore?: boolean; /** 离开旧图边多少米才长到全高 */ lead?: number }

export class Isle {
  readonly g: Gen; readonly rng: Rng; readonly W: number | null; readonly H: number;
  /** 出旧图多远（≤0 即旧图内） / 离虚空多远（虚空里为负） / 离旧图留在外圈的路与落点多远 */
  readonly out: Coarse; readonly sea: Coarse; readonly clr: Coarse;
  /** 岸线：到岸边多少米，岛内为正 */ coast: (x: number, z: number) => number = () => 1;
  /** 指定方向的岸线半径（极坐标岸线才有） */ reach: (a: number) => number = () => this.H;
  places: Place[] = []; tints: { x: number; z: number; r: number; f: (x: number, z: number, h: number, sl: number, d: number) => Biome | undefined }[] = [];
  /** 虚空上新架的桥面 */ deck = new Set<number>(); /** 渡海石桥的外岸桥头 */ heads: Pad[] = [];
  /** 岬角方位；首个留给断崖 */ capes: number[] = []; /** 天浮：外圈新岛 */ sky: SkyIsle[] = []; /** 太初：旋向与相位 */ turn: [number, number] = [1, 0];
  constructor(readonly def: WorldDef, readonly seed: number, readonly c: Gen, readonly st: Style, readonly plan: Outer) {
    this.g = new Gen(def, seed, 0); this.rng = this.g.rng = new Rng(hashStr(`${def.id}:outer:${seed}`)); this.W = def.terrain.water; this.H = this.g.half;
    this.out = new Coarse(this.H, 4); this.sea = new Coarse(this.H, 4); this.clr = new Coarse(this.H, 4);
  }
  /** 旧图格号 → 新图格号 */
  *carry(fn: (k: number, o: number) => void): Steps { const c = this.c, g = this.g, q = g.half - c.half; for (let j = 0; j < c.n; j++) { const a = (j + q) * g.n + q, b = j * c.n; for (let i = 0; i < c.n; i++) fn(a + i, b + i); if (j % 128 === 127) yield; } }

  /** 重算离虚空的距离（有正负，四米网格） */
  *margin(land: (x: number, z: number) => boolean): Steps { const s = this.sea, v = new Coarse(this.H, 4); yield* s.fill((x, z) => land(x, z) ? 1 : 0); for (let k = 0; k < v.a.length; k++) v.a[k] = 1 - s.a[k]; yield* s.spread(); yield* v.spread(); for (let k = 0; k < v.a.length; k++) s.a[k] -= v.a[k]; }

  // ───── 岸线 ─────
  /** 极坐标岸线：base=基准半径 min=至少留多宽 bumps=[方位,幅度,半宽(弧度)]（正为岬角、负为海湾与缺口） */
  polar(base: (a: number) => number, min: (a: number) => number, bumps: [number, number, number][]) {
    const N = 2048, R = new Float32Array(N + 1), s = this.seed + 901, H = this.H - 7;
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU, x = Math.sin(a), z = Math.cos(a), lim = H / Math.max(Math.abs(x), Math.abs(z)); let r = base(a) + (fbm(x * 1.7, z * 1.7, s, 2) - 0.5) * 74 + (fbm(x * 6, z * 6, s + 1, 2) - 0.5) * 26;
      for (const [b, amp, w] of bumps) { let d = Math.abs(a - b) % TAU; if (d > Math.PI) d = TAU - d; if (d < w * 2.4) r += amp * Math.exp(-((d / w) ** 4)); }
      r = Math.max(r, min(a)); r += (fbm(x * 23, z * 23, s + 2, 2) - 0.5) * 11 + (vnoise(x * 64, z * 64, s + 3) - 0.5) * 3; if (r > lim - 16) r = lim - 16 + 15 * (1 - Math.exp(-(r - lim + 16) / 15)); R[i] = r;
    }
    R[N] = R[0]; this.reach = a => { const u = (a / TAU - Math.floor(a / TAU)) * N, i = u | 0; return R[i] + (R[i + 1] - R[i]) * (u - i); }; this.coast = (x, z) => this.reach(Math.atan2(x, z)) - hyp(x, z);
  }
  private lock?: Float32Array;
  /** 旧图的边在某方向上有多远 */
  lockAt(a: number) {
    const N = 256, L = this.lock ??= Float32Array.from({ length: N }, (_, i) => { const b = i / N * TAU, x = Math.sin(b), z = Math.cos(b); let r = this.c.half * 0.55; while (r < this.H * 1.4 && this.out.at(x * r, z * r) < 0) r += 3; return r; });
    const u = (a / TAU - Math.floor(a / TAU)) * N, i = u | 0; return L[i % N] + (L[(i + 1) % N] - L[i % N]) * (u - i);
  }

  // ───── 塑形 ─────
  /** 改圆形范围内的外圈地面：贴近旧图、旧路旧落点与岛缘处渐隐，因此不会出现断坎 */
  *raise(x: number, z: number, r: number, f: Shape, o: RaiseOpt = {}): Steps {
    const { g, H } = this, n = g.n, i0 = Math.max(0, Math.ceil(x + H - r)), i1 = Math.min(n - 1, Math.floor(x + H + r)), j0 = Math.max(0, Math.ceil(z + H - r)), j1 = Math.min(n - 1, Math.floor(z + H + r)); let c = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (++c % 5000 === 0) yield; const px = i - H, pz = j - H, d = hyp(px - x, pz - z), k = j * n + i; if (d > r || g.h[k] <= VOID_Y + 1) continue; const u = this.out.at(px, pz); if (u <= 0) continue;
      const a = smooth(0, o.lead ?? 26, u) * smooth(3, 30, this.clr.at(px, pz)) * (o.shore === false ? 1 : smooth(3, 24, this.sea.at(px, pz))); if (a > 0) { const h = g.h[k]; g.h[k] = h + (f(h, px, pz, d) - h) * a; }
    }
  }
  tint(x: number, z: number, r: number, f: Biome | ((x: number, z: number, h: number, sl: number, d: number) => Biome | undefined)) { this.tints.push({ x, z, r, f: typeof f === 'string' ? () => f : f }); }
  /** 选址：占地 r、离岸 [lo,hi]、与别的地貌隔 gap。朝 a 方向 ±w 内（缺省整圈）。逐步放宽，总有结果 */
  spot(r: number, lo: number, hi: number, gap = 14, a?: number, w = Math.PI, tuck = 1): [number, number] {
    let best: [number, number] = [0, 0], top = -1e9;
    for (let i = 0; i < 260; i++) {
      const loose = i < 130 ? 1 : 0.72, t = a === undefined ? this.rng.next() * TAU : a + this.rng.range(-w, w), R = this.reach(t), q = R - this.rng.range(lo, Math.max(lo + 1, hi)), x = Math.round(Math.sin(t) * q), z = Math.round(Math.cos(t) * q);
      const s1 = this.out.at(x, z) - (r * tuck + 8) * loose, s2 = this.clr.at(x, z) - r * loose * Math.min(1, tuck + 0.15), s3 = this.sea.at(x, z) - lo * 0.7; let s4 = 1e3; for (const p of this.places) s4 = Math.min(s4, hyp(p.x - x, p.z - z) - p.r - r - gap * loose);
      let bad = 0; if (this.def.terrain.style !== 'archipelago') for (let k = 0; k < 7; k++) { const u = x + (k ? Math.sin(k) * r * 0.5 : 0), v = z + (k ? Math.cos(k) * r * 0.5 : 0); if (this.wet(u, v) || !this.st.fit(u, v, this.g.height(u, v))) bad += k ? 1 : 4; }   // 避开裂谷、冥河、熔岩与旧湖
      const s = Math.min(0, s1) + Math.min(0, s2) + Math.min(0, s3) + Math.min(0, s4) * 1.5 + Math.min(40, s2) * 0.05 - bad * 5 + this.rng.next() * 2; if (s > top) { top = s; best = [x, z]; }
    }
    return best;
  }
  place(p: Omit<Place, 'y'>) { const q = { ...p, y: 0 }; this.places.push(q); return q; }

  // ───── 落点 ─────
  /** (x,z) 周围 r 米内有没有陆地（撒漂石时避开） */
  isleAt(x: number, z: number, r: number) { for (let a = 0; a < 8; a++) if (this.g.height(x + Math.sin(a * TAU / 8) * r, z + Math.cos(a * TAU / 8) * r) > VOID_Y + 1) return true; return this.g.height(x, z) > VOID_Y + 1; }
  wet(x: number, z: number, pad = 0.6) { return this.W !== null && this.g.height(x, z) < this.W + pad; }
  /** 外圈此处能放半径 r 的落点 */
  can(x: number, z: number, r: number) { return this.out.at(x, z) > r + 5 && this.sea.at(x, z) > r + 13 && !this.wet(x, z) && this.st.fit(x, z, this.g.height(x, z)); }
}

/** 旧图的定义：边长与虚空线照旧版 */
const coreDef = (d: WorldDef): WorldDef => ({ ...d, size: d.terrain.core!, terrain: { ...d.terrain, void: d.terrain.style === 'skyisles' ? d.terrain.void : undefined } });

export function* buildWorld(def: WorldDef, seed: number): Generator<void, Terrain> {
  const { g: c, st } = yield* buildCore(coreDef(def), seed); if (!def.terrain.core || def.terrain.core >= def.size) return c.finish(); yield;
  const plan = OUTER[def.terrain.style], I = new Isle(def, seed, c, st, plan), g = I.g, W = I.W, H = I.H, n = g.n; c.open = true;
  if (st.deck) { yield* I.out.fill((x, z) => Math.max(Math.abs(x), Math.abs(z)) < c.half && c.h[c.idx(x, z)] > VOID_Y + 1 ? 0 : 1); yield* I.out.spread(); const a = I.out.a; for (let k = 0; k < a.length; k++) a[k] -= 7; } else yield* I.out.fill(st.out); yield;   // 天浮的旧图不是一整块：离旧岛旧桥七米以外都算外圈
  plan.shore(I); yield;
  // ── 地基：旧图照搬，外圈用同一套噪声往外延伸 ──
  yield* I.margin((x, z) => I.coast(x, z) > 0 || I.out.at(x, z) <= 0);
  yield* ground(I); yield* I.carry((k, o) => { const x = o % c.n - c.half, z = ((o / c.n) | 0) - c.half; if (I.out.at(x, z) <= 0) g.h[k] = c.h[o]; g.rd[k] = c.rd[o]; g.td[k] = c.td[o]; });
  const rY = g.rdY = new Float32Array(n * n), tY = g.tdY = new Float32Array(n * n); yield* I.carry((k, o) => { rY[k] = c.rdY![o]; tY[k] = c.tdY![o]; });
  yield* I.clr.fill((x, z) => { if (Math.max(Math.abs(x), Math.abs(z)) > c.half - 1 || I.out.at(x, z) < -60) return 1; const k = c.idx(x, z); return c.rd[k] < 6 || c.td[k] < 5 ? 0 : 1; });
  for (const p of c.pads) for (let a = 0; a < 40; a++) { const q = (p.r + p.blend * 0.6) * Math.sqrt(a / 40), x = p.x + Math.sin(a * 2.4) * q, z = p.z + Math.cos(a * 2.4) * q, s = I.clr; s.a[clamp(Math.round((z + H) / 4), 0, s.m - 1) * s.m + clamp(Math.round((x + H) / 4), 0, s.m - 1)] = 0; }
  yield* I.clr.spread(); yield* plan.shape(I); if (!plan.bare) yield* lip(I); yield* I.margin((x, z) => g.h[g.idx(x, z)] > VOID_Y + 1);
  // ── 旧图越过边界的平地与道路：按原来的高度重压一遍，与核心严丝合缝 ──
  const free = (k: number) => I.out.at(k % n - H, ((k / n) | 0) - H) > 0, ro = st.road, only = (k: number) => free(k) ? 1 : 0, tw = trailWidth(def.terrain.style);
  const olds = c.pads.filter(p => I.out.at(p.x, p.z) > -(p.r + p.blend) - 24); g.applyPads(olds.map(p => ({ ...p, y: p.y0 ?? p.y })), free); yield;
  g.press((ro.width ?? 3.6) / 2, ro.blend ?? 6, g.rd, rY, only); g.press(tw[0] / 2, tw[1], g.td, tY, only); yield; g.applyPads(olds, free); yield;
  g.links = [...c.links]; g.pois = c.pois.map(p => ({ ...p })); const old = g.pois.length; yield* reseat(I); if (plan.cross) yield* plan.cross(I);
  // ── 新落点与新路 ──
  const { main, minor, pads } = yield* settle(I); g.applyPads(pads, free); yield;
  yield* roads(I, main, minor); for (const p of pads) p.y = lerp(p.y, g.mean(p.x, p.z, Math.max(1.5, p.r * 0.3)), 0.5); g.applyPads(pads, free); g.applyPads(I.heads, free); yield; yield* blunt(I);
  yield* biomes(I);
  for (const p of g.pois.slice(old)) { if (p.kind === 'ruin') { ruin(g, p.x, p.z, p.r); const a = I.rng.next() * TAU; g.poi('chest', p.x + Math.sin(a) * 2, p.z + Math.cos(a) * 2, 1, 'chest_old'); } else if (p.kind === 'raider') camp(g, p.x, p.z, p.r, true); } yield;
  plan.dress(I); yield; roadLamps(g, 34, (x, z) => I.out.at(x, z) > 4); yield;
  g.isles = c.isles ? [...c.isles, ...(g.isles ?? [])] : g.isles; g.lavaY = c.lavaY; const shores = yield* trace(I), falls = pour(I, shores); yield;
  const t = g.finish(); t.shores = shores; t.falls = falls; t.sites = I.places.map(({ id, name, x, z, r, kind }) => ({ id, name, x, z, r, kind, y: t.height(x, z) })); t.core = c.finish(); return t;
}
/** 各风格小径的路宽与缓坡宽（与 layout.ts 一致） */
const trailWidth = (style: string): [number, number] => [style === 'archipelago' ? 4 : 2.4, style === 'skyisles' ? 2.4 : 4.5];

/** 外圈地基 */
function* ground(I: Isle): Steps {
  const { g, st, H } = I, n = g.n, raw = I.plan.raw?.(I) ?? st.raw, two = I.def.terrain.style !== 'terraces' && !I.plan.bare; let c = 0; g.h.fill(VOID_Y);
  const inside = (x: number, z: number, e: number) => { const m = I.sea.at(x, z); return m > -12 && I.out.at(x, z) > -e && (m > 12 || I.coast(x, z) > -e); };
  if (I.sky.length) { for (const s of I.sky) { const R = Math.ceil(s.r * 1.32); for (let j = Math.max(0, s.z + H - R | 0); j <= Math.min(n - 1, s.z + H + R); j++) for (let i = Math.max(0, s.x + H - R | 0), k = j * n + i; i <= Math.min(n - 1, s.x + H + R); i++, k++) { if (++c % 2500 === 0) yield; const x = i - H, z = j - H; if (g.h[k] <= VOID_Y + 1 && I.out.at(x, z) > 0) g.h[k] = raw(x, z); } } return; }
  if (!two) { for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { const x = i - H, z = j - H; if (!inside(x, z, 0)) continue; g.h[k] = raw(x, z); if (++c % 2500 === 0) yield; } return; }
  // 两米一采样再插值；旧图若是一米一采样，紧贴它的几米照样逐格算，接缝才严
  const near = st.step === 1 ? 3 : -1;
  const m = (n >> 1) + 2, s = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = i * 2 - H, z = j * 2 - H; if (!inside(x, z, 4)) continue; s[j * m + i] = raw(x, z); if (++c % 2500 === 0) yield; }
  for (let j = 0, k = 0; j < n; j++) { const b = j >> 1, fv = (j & 1) / 2; for (let i = 0; i < n; i++, k++) { const x = i - H, z = j - H; if (!inside(x, z, 0)) continue; if (near > 0 && I.out.at(x, z) < near) { g.h[k] = raw(x, z); continue; } const q = b * m + (i >> 1), fu = (i & 1) / 2; g.h[k] = lerp(lerp(s[q], s[q + 1], fu), lerp(s[q + m], s[q + m + 1], fu), fv); } if (j % 64 === 63) yield; }
}
/** 岛缘：最后几米微微下沉，边上零星翘起碎石唇口；水面处不起唇，好让水流出去 */
function* lip(I: Isle): Steps {
  const { g, H, W } = I, n = g.n; for (let j = 0, k = 0; j < n; j++) { for (let i = 0; i < n; i++, k++) {
    const x = i - H, z = j - H, h = g.h[k]; if (h <= VOID_Y + 1 || I.sea.at(x, z) > 13 || I.out.at(x, z) <= 0) continue; const e = I.coast(x, z); if (e <= 0) { g.h[k] = VOID_Y; continue; } if (e > 8) continue;
    const dry = W === null || h > W + 1.2; g.h[k] = h - (dry ? 1.5 : 0.5) * (1 - smooth(0, 8, e)) + (dry ? 1.1 * smooth(0.54, 0.76, vnoise(x / 4.4, z / 4.4, I.seed + 77)) * smooth(0, 1.5, e) * (1 - smooth(2.5, 5.5, e)) : 0);
  } if (j % 64 === 63) yield; }
}
/** 磨掉外圈的孤针：噪声擦着门槛时只冒出一两格，几米高、一脚宽，看着是根绿刺，走着也绊脚。至少要有三个邻格够得着它，否则削到第三高的邻格上面一点 */
function* blunt(I: Isle): Steps {
  const { g, H } = I, n = g.n, h = g.h, TIP = 0.7, q = [0, 0, 0], N = [-1, 1, -n, n, -n - 1, 1 - n, n - 1, n + 1];
  for (let t = 0; t < 2; t++) for (let j = 1; j < n - 1; j++) { for (let i = 1, k = j * n + 1; i < n - 1; i++, k++) {   // 削低一格，旁边的可能又成了尖，过两遍
    const y = h[k], lo = y - TIP; if (y <= VOID_Y + 1 || (h[k - 1] > lo && h[k + 1] > lo && h[k - n] > lo)) continue; let c = 0, m = 0; q[0] = q[1] = q[2] = -1e9; for (const o of N) { const v = h[k + o]; if (v <= VOID_Y + 1) continue; m++; if (v > lo && ++c > 2) break; if (v > q[0]) { q[2] = q[1]; q[1] = q[0]; q[0] = v; } else if (v > q[1]) { q[2] = q[1]; q[1] = v; } else if (v > q[2]) q[2] = v; }
    if (c < 3 && m > 2 && I.out.at(i - H, j - H) > 0) h[k] = q[2] + TIP * 0.5;
  } if (j % 64 === 63) yield; }
}
/** 旧图的构件随脚下地面升降（环山抹去后，原先立在山脚的石头要落回地面） */
function* reseat(I: Isle): Steps {
  const { g, c } = I, d = (x: number, z: number) => g.height(x, z) - c.height(x, z), out: Solid[] = c.solids.map(s => ({ ...s }));
  for (let i = 0; i < out.length; i++) {
    const s = out[i]; if (I.out.at(s.x, s.z) < -12) continue; if (c.height(s.x, s.z) <= VOID_Y + 1) { if (g.height(s.x, s.z) > VOID_Y + 1) { const q = g.height(s.x, s.z) - 24 - s.y1; s.y0 += q; s.y1 += q; } continue; }   // 旧虚空里的漂石如今顶上有了岛：沉到岛下
    if (s.model === 'arch_top') { const top = Math.max(...[1, 2].map(k => g.height(out[i - k].x, out[i - k].z))) + s.y0 - Math.max(...[1, 2].map(k => c.height(out[i - k].x, out[i - k].z))); for (const k of [1, 2]) out[i - k].y1 = top; s.y1 += top - s.y0; s.y0 = top; continue; }
    const q = d(s.x, s.z); if (Math.abs(q) > 0.01) { s.y0 += q; s.y1 += q; }
  }
  g.solids = out;
  // 旧桥头若比脚下高出一截（桥头平地与别的落点挨得太近），补一级石阶，走着就能上桥
  for (const l of c.links) if (l.by === undefined) for (const [x, z, u, v] of [[l.ax, l.az, l.bx, l.bz], [l.bx, l.bz, l.ax, l.az]]) { const y = g.height(x, z), h = l.y + 0.04 - y, ax = Math.abs(u - x) > Math.abs(v - z), q = ax ? Math.sign(u - x) : Math.sign(v - z); if (h > 0.45 && h < 1.2) g.solid('step', x + (ax ? q * 0.7 : 0), z + (ax ? 0 : q * 0.7), ax ? 0.8 : 1.9, ax ? 1.9 : 0.8, y - 0.6, y + h / 2); }
  yield;
}
/** 新落点：传送石、遗迹、夺宝者营地、机关、宝箱 */
function* settle(I: Isle): Generator<void, { main: { x: number; z: number }[]; minor: { x: number; z: number }[]; pads: Pad[] }> {
  const { g, c, st, W, plan, rng } = I, main: { x: number; z: number }[] = [], minor: { x: number; z: number }[] = [], pads: Pad[] = [], taken: { x: number; z: number; r: number }[] = [...g.pois.map(p => ({ x: p.x, z: p.z, r: p.r + 4 })), ...I.heads.map(p => ({ ...p, r: 9 }))];
  const deep = I.def.terrain.style === 'chasm', put = (kind: PoiKind, x: number, z: number, r: number, pad: number, blend: number, id?: string, data?: Record<string, unknown>) => { taken.push({ x, z, r: r + 3 }); const y = g.mean(x, z, pad); pads.push({ x, z, r: pad, blend, y: W !== null && !deep ? Math.max(y, W + 1.1) : y }); return g.poi(kind, x, z, r, id, data); };
  const seek = (cx: number, cz: number, r0: number, r1: number, r: number, gap = 6): [number, number] | null => { for (let k = 0; k < 4; k++) { const p = g.find(cx, cz, Math.max(0, r0 * (1 - k * 0.2)), r1 + k * 18, (x, z) => I.can(x, z, r * (1 - k * 0.12)), taken.map(t => ({ ...t, r: t.r + r + gap * (1 - k * 0.3) })), (x, z) => g.rough(x, z, r) + rng.next() * 1.5, 26); if (p) return p; } return null; };
  // 名胜的落脚处：前四处立遗迹（附古纹宝箱），其余放宝箱
  const tops = I.places.filter(p => p.top); tops.forEach((p, i) => { const [x, z] = p.top!, high = p.kind === 'peak'; if (i < 4) main.push(put('ruin', x, z, high ? 8 : 10, high ? 7.5 : 9, high ? 6 : 10, undefined, { site: p.id, name: p.name })); else minor.push(put('chest', x, z, 2, 3, 6, 'chest_old')); }); yield;
  for (let i = 0; i < 2; i++) { const a = rng.next() * TAU, R = I.reach(a) - 60, p = seek(Math.sin(a) * R, Math.cos(a) * R, 0, 130, 8, 16) ?? seek(0, 0, 200, I.H * 1.2, 8, 8); if (p) main.push(put('raider', p[0], p[1], 8, 8.5, 9)); yield; }
  // 传送石：两处在旧图（出生广场旁、营地旁，不动一寸土），其余在外圈各方位的名胜脚下
  const sp = c.pois.find(p => p.kind === 'spawn')!, gate = c.pois.find(p => p.kind === 'gate')!, cp = c.pois.find(p => p.kind === 'camp')!, ways: [number, number][] = [];
  const nook = (x: number, z: number, r0: number, r1: number, own: Poi): [number, number] => { const pois = c.pois.filter(p => p !== own && p !== sp && hyp(p.x - x, p.z - z) < r1 + 10), sol = c.solids.filter(o => !o.decor && Math.abs(o.x - x) < o.hx + r1 + 4 && Math.abs(o.z - z) < o.hz + r1 + 4); let b: [number, number] = [x + r0, z], bs = 1e9; for (let i = 0; i < 360; i++) { const a = i * 2.39996, q = lerp(r0, r1, (i * 0.618) % 1), px = Math.round((x + Math.sin(a) * q) * 2) / 2, pz = Math.round((z + Math.cos(a) * q) * 2) / 2, k = c.idx(px, pz); let s = c.rough(px, pz, 2.2) * 6 + (c.rd[k] < 3 ? 2 : 0) + q * 0.02; if (W !== null && c.height(px, pz) < W + 0.6) s += 20; for (const p of pois) if (hyp(p.x - px, p.z - pz) < Math.min(p.r, 6) + 2.4) s += 9; for (const o of sol) if (Math.abs(o.x - px) < o.hx + 2.2 && Math.abs(o.z - pz) < o.hz + 2.2) s += 9; if (hyp(sp.x - px, sp.z - pz) < 4) s += 9; if (s < bs) { bs = s; b = [px, pz]; } } return b; };
  const mid: [number, number] = [(sp.x * 11 + gate.x * 3) / 14, (sp.z * 11 + gate.z * 3) / 14], w0 = nook(mid[0], mid[1], 9, 15, sp), w1 = nook(cp.x, cp.z, 6, cp.r + 6, cp);
  g.poi('way', w0[0], w0[1], 1.5, 'way0', { name: '出生广场' }); g.poi('way', w1[0], w1[1], 1.5, 'way1', { name: '旅人营地' }); ways.push(w0, w1); yield;
  const near = [...I.places].sort((a, b) => a.r - b.r); for (let i = 2; i < 6; i++) {
    let best: [Place, number] | null = null; for (const p of near) { const s = Math.min(...ways.map(w => hyp(w[0] - p.x, w[1] - p.z))); if (!best || s > best[1]) best = [p, s]; } if (!best || best[1] < 110) break; near.splice(near.indexOf(best[0]), 1);
    const p = best[0], q = seek(p.x, p.z, (p.foot ?? p.r) + 5, (p.foot ?? p.r) + 24, 3.4, 4); if (!q) { i--; continue; } ways.push(q); main.push(put('way', q[0], q[1], 1.5, 2.8, 6, 'way' + i, { name: p.name, site: p.id })); yield;
  }
  // 机关与宝箱：在外圈均匀散开，编号接在旧图之后
  const spread = (i: number, m: number, kind: 'lock' | 'chest', r: number, id: string) => { const a = i / m * TAU + turn + rng.range(-0.25, 0.25), R = I.reach(a), q = (R + Math.min(R - 30, I.lockAt(a))) / 2, p = seek(Math.sin(a) * q, Math.cos(a) * q, 0, 60, r, 8) ?? seek(0, 0, 190, I.H * 1.3, r, 5); if (p) minor.push(put(kind, p[0], p[1], r, r + 0.4, 5, id)); };
  let turn = rng.next() * TAU; const locks = (I.def.outer ?? []).filter(o => o.id.startsWith('lock_')).flatMap(o => Array<string>(o.n).fill(o.id)); for (let i = 0; i < locks.length; i++) { spread(i, locks.length, 'lock', 4, locks[i]); yield; }
  turn = rng.next() * TAU; for (let i = 0; i < plan.chests; i++) { spread(i, plan.chests, 'chest', 2, i % 3 === 2 ? 'chest_old' : 'chest_wild'); yield; }
  return { main, minor, pads };
}
/** 外圈的路：接在旧路网上往外修。旧图范围内只认路、不动土 */
function* roads(I: Isle, main: { x: number; z: number }[], minor: { x: number; z: number }[]): Steps {
  const { g, c, st, H, plan } = I, sp = c.pois.find(p => p.kind === 'spawn')!, style = I.def.terrain.style, S = 4, m = Math.floor(2 * H / S) + 1, hard = new Uint8Array(m * m), W = I.W ?? -1e9, n = g.n;
  for (const s of g.solids) { if (s.decor || s.y1 - s.y0 < 1 || s.model === 'bridge' || s.model === 'rail' || s.y0 > g.height(s.x, s.z) + 2) continue; for (let i = Math.ceil((s.x - s.hx - 2.4 + H) / S); i * S - H <= s.x + s.hx + 2.4; i++) for (let j = Math.ceil((s.z - s.hz - 2.4 + H) / S); j * S - H <= s.z + s.hz + 2.4; j++) if (i >= 0 && j >= 0 && i < m && j < m) hard[j * m + i] = 1; }
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = i * S - H, z = j * S - H; if (Math.max(Math.abs(x), Math.abs(z)) >= c.half - 1) continue; const k = c.idx(x, z); if (c.rd[k] < 2.6 || c.td[k] < 2) g.join(x, z); } yield;
  const toll = (x: number, z: number) => { if (style !== 'skyisles' && I.sea.at(x, z) < 13) return Infinity; const i = Math.round((x + H) / S), j = Math.round((z + H) / S), q = hard[j * m + i] ? 7 : 1; if (I.out.at(x, z) > 0) return q; const k = c.idx(x, z); if (c.rd[k] < 2.6) return 0.3; if (c.td[k] < 2) return 0.4; if (I.heads.length > 2 && (c.h[k] < W + 0.4 || c.slope(x, z) > 0.8)) return Infinity; return q * (c.slope(x, z) > 0.7 ? 8 : 1.1); };
  const ease = (k: number) => { const x = k % n - H, z = ((k / n) | 0) - H, u = I.out.at(x, z); return u > 0 ? plan.wade ? 1 : smooth(0, 10, u) : plan.wade && g.h[k] < W - 0.6 ? 1 : 0; }, tw = trailWidth(style);
  const root = { x: Math.round(sp.x / S) * S, z: Math.round(sp.z / S) * S }; g.join(root.x, root.z);
  yield* g.roads(root, main, { ...st.road, ...plan.road, toll, ease }); yield* g.roads(root, minor, { ...st.road, ...plan.road, width: tw[0], blend: tw[1], grade: 0.55, trail: true, toll, ease });
}
/** 群系：旧图照抄（出了 190 米的草地上补画新路），外圈按风格规则与各地貌的特例 */
function* biomes(I: Isle): Steps {
  const { g, c, st, H, W } = I, n = g.n, h = g.h, q = H - c.half, idx = Object.fromEntries(BIOMES.map((b, i) => [b, i])) as Record<Biome, number>, rim = !I.plan.wade && I.def.terrain.style !== 'skyisles', deck = I.deck.size ? new Uint8Array(n * n) : null; if (deck) for (const k of I.deck) deck[k] = 1;
  for (let j = 0, k = 0; j < n; j++) { for (let i = 0; i < n; i++, k++) {
    const y = h[k], x = i - H, z = j - H; if (y <= VOID_Y + 1) { g.b[k] = idx.void; continue; } const a = i - q, b = j - q;
    if (a >= 0 && b >= 0 && a < c.n && b < c.n) { const o = b * c.n + a; if (Math.abs(c.h[o] - y) < 0.01 && I.out.at(x, z) <= 0) { const v = c.b[o]; g.b[k] = rim && g.rd[k] < 1.7 && c.rd[o] > 2 && x * x + z * z > 190 * 190 && v !== idx.water && v !== idx.lava ? idx.path : v; continue; } }
    if (W !== null && y < W - 0.05) { g.b[k] = idx.water; continue; } if (deck?.[k]) { g.b[k] = idx.path; continue; }
    const l = i > 0 ? h[k - 1] : y, r = i < n - 1 ? h[k + 1] : y, u = j > 0 ? h[k - n] : y, d = j < n - 1 ? h[k + n] : y, sl = Math.min(1, hyp(r - l, d - u) / 2); let f: Biome | undefined;
    for (const t of I.tints) { const e = hyp(x - t.x, z - t.z); if (e < t.r && (f = t.f(x, z, y, sl, e))) break; } f ??= st.biome(x, z, y, sl, -1); g.b[k] = idx[g.rd[k] < 1.9 && f !== 'lava' ? 'path' : f];
  } if (j % 8 === 7) yield; }
}
/** 四角陆海的十六种情形各连哪几条线段（0上 1右 2下 3左），都让陆地落在同一侧 */
const EDGES = [[], [0, 3], [1, 0], [1, 3], [2, 1], [0, 1, 2, 3], [2, 0], [2, 3], [3, 2], [0, 2], [3, 0, 1, 2], [1, 2], [3, 1], [0, 1], [3, 0], []];
/** 描岸线：两米网格上走轮廓，串成闭合折线（架在虚空上的桥面不算岛） */
function* trace(I: Isle): Generator<void, Shore[]> {
  const { g, H } = I, S = 2, m = H + 1, n = g.n, q0 = H - I.c.half, span = I.st.deck, deck = (i: number, j: number) => I.deck.has(j * n + i) || (!!span && i >= q0 && j >= q0 && i < q0 + I.c.n && j < q0 + I.c.n && span.has((j - q0) * I.c.n + i - q0)), M = m + 2, on = new Uint8Array(M * M), next = new Map<number, number[]>(), id = (u: number, v: number) => (v + 4) * 8192 + u + 4;   // 顶点在半格上：坐标乘二取整
  const seg = (a: number, b: number) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) if (g.h[j * S * n + i * S] > VOID_Y + 1 && !deck(i * S, j * S)) on[(j + 1) * M + i + 1] = 1; yield;   // 四周留一圈空白
  for (let j = -1; j < m; j++) { for (let i = -1, k = (j + 1) * M; i < m; i++, k++) {
    const c = on[k] | on[k + 1] << 1 | on[k + M + 1] << 2 | on[k + M] << 3; if (!c || c === 15) continue; const v = [id(2 * i + 1, 2 * j), id(2 * i + 2, 2 * j + 1), id(2 * i + 1, 2 * j + 2), id(2 * i, 2 * j + 1)], q = EDGES[c]; for (let a = 0; a < q.length; a += 2) seg(v[q[a]], v[q[a + 1]]);
  } if (j % 64 === 63) yield; }
  const out: Shore[] = [], near = (x: number, z: number) => { let v = VOID_Y; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) v = Math.max(v, g.h[g.idx(x + a, z + b)]); return v; };
  for (const [s] of next) { let l = next.get(s); while (l?.length) {
    const q: [number, number][] = []; let k = s; do { const w = next.get(k); if (!w?.length) break; q.push([(k % 8192 - 4) * S / 2 - H, (Math.floor(k / 8192) - 4) * S / 2 - H]); k = w.pop()!; } while (k !== s);
    let A = 0, cx = 0, cz = 0; for (let i = 0; i < q.length; i++) { const [x0, z0] = q[i], [x1, z1] = q[(i + 1) % q.length], w = x0 * z1 - x1 * z0; A += w; cx += (x0 + x1) * w; cz += (z0 + z1) * w; } A /= 2; if (Math.abs(A) < 60) continue; cx /= 6 * A; cz /= 6 * A;
    const pts: number[] = []; let lx = 1e9, lz = 1e9, sy = 0; for (const [x, z] of q) { if (hyp(x - lx, z - lz) < 3.6) continue; const y = near(x, z); pts.push(x, z, y); sy += y; lx = x; lz = z; } out.push({ x: cx, z: cz, r: Math.sqrt(Math.abs(A) / Math.PI), y: sy / (pts.length / 3), pts: new Float32Array(pts), ...(A < 0 ? { hole: true } : {}) });
  } }
  return out.sort((a, b) => b.r - a.r);
}
/** 岸线上低于水面（或是熔岩）的一段段就是瀑布口 */
function pour(I: Isle, shores: Shore[]): Fall[] {
  const { g, W } = I, out: Fall[] = []; for (const s of shores) {
    const p = s.pts, m = p.length / 3; if (m < 6) continue; const at = (i: number) => { const k = (i % m + m) % m * 3, a = (i + 1) % m * 3, b = (i % m + m - 1) % m * 3, dx = p[a] - p[b], dz = p[a + 1] - p[b + 1], l = hyp(dx, dz) || 1; return { x: p[k], z: p[k + 1], nx: dz / l, nz: -dx / l }; };
    const kind = Array.from({ length: m }, (_, i) => { const { x, z, nx, nz } = at(i), u = x - nx * 2.5, v = z - nz * 2.5, k = g.idx(u, v), y = g.h[k]; return y <= VOID_Y + 1 ? 0 : W !== null && y < W - 0.35 ? 1 : BIOMES[g.b[k]] === 'lava' ? 2 : 0; });
    let from = kind.findIndex((v, i) => v !== kind[(i + m - 1) % m]); if (from < 0) { if (!kind[0]) continue; from = 0; }
    for (let i = 0; i < m;) { const v = kind[(from + i) % m]; let j = i; while (j < m && j - i < 4 && kind[(from + j) % m] === v) j++; if (v) { const a = at(from + i), b = at(from + Math.max(i, j - 1)), c = at(from + ((i + j - 1) >> 1)); out.push({ x: c.x, z: c.z, dir: Math.atan2(a.nx + b.nx + c.nx, a.nz + b.nz + c.nz), w: Math.max(4, hyp(a.x - b.x, a.z - b.z) + 4), y: v === 1 ? W! : g.lavaY ?? I.c.lavaY ?? 0, ...(v === 2 ? { lava: true } : {}) }); } i = j; }
  }
  return out;
}
