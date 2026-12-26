// 海图数据：把高度场变成界面能直接画的东西——等高轮廓多边形，或一张灰度小图。只出数组，不碰画布。
import { REGIONS, isleUp } from '../data/regions';
import { homeAt, sameHarbor } from '../data/quests/text';
import { clamp, lerp, smooth } from '../core/math';
import type { EnvState, FishZone, RegionDef, RegionId } from '../core/types';
import type { HeightField } from './api';

/** 一条等值线围成的闭环或开口折线。pts 为 x,z,x,z… 世界坐标；高处总在前进方向的同一侧 */
export interface Contour { level: number; closed: boolean; pts: Float32Array }
/** 双线性取样，越界钳到边缘 */
const field = (f: HeightField, a: Float32Array, x: number, z: number) => {
  const u = clamp(((x - f.x0) / f.size) * (f.n - 1), 0, f.n - 1.001), v = clamp(((z - f.z0) / f.size) * (f.n - 1), 0, f.n - 1.001), i = u | 0, j = v | 0, p = u - i, q = v - j, k = j * f.n + i;
  return (a[k]! * (1 - p) + a[k + 1]! * p) * (1 - q) + (a[k + f.n]! * (1 - p) + a[k + f.n + 1]! * p) * q;
};
/** 步进方格取等值线。res 为取样边长（缺省 192），tol 为简化容差（米） */
export function contours(f: HeightField, levels: number[], o: { res?: number; tol?: number; minLen?: number; clip?: number } = {}): Contour[] {
  const n = o.res ?? 192, c = o.clip ?? Infinity, half = Math.min(f.size / 2, c), cx = f.x0 + f.size / 2, cz = f.z0 + f.size / 2, x0 = cx - half, z0 = cz - half, s = (2 * half) / (n - 1), g = new Float32Array(n * n), out: Contour[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = i === 0 || j === 0 || i === n - 1 || j === n - 1 ? -1e4 : field(f, f.h, x0 + i * s, z0 + j * s); // 四边压低，轮廓必闭合
  for (const L of levels) {
    // 每条格边给唯一编号：横边 2k，竖边 2k+1；线段起点→终点，再串成环
    const next = new Map<number, number>(), px = new Map<number, [number, number]>();
    const hx = (i: number, j: number) => { const k = j * n + i, id = 2 * k; if (!px.has(id)) { const a = g[k]!, b = g[k + 1]!; px.set(id, [x0 + (i + clamp((L - a) / (b - a || 1))) * s, z0 + j * s]); } return id; };
    const vx = (i: number, j: number) => { const k = j * n + i, id = 2 * k + 1; if (!px.has(id)) { const a = g[k]!, b = g[k + n]!; px.set(id, [x0 + i * s, z0 + (j + clamp((L - a) / (b - a || 1))) * s]); } return id; };
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const k = j * n + i, a = g[k]! > L ? 1 : 0, b = g[k + 1]! > L ? 2 : 0, d = g[k + n + 1]! > L ? 4 : 0, e = g[k + n]! > L ? 8 : 0, m = a | b | d | e; if (m === 0 || m === 15) continue;
      const T = () => hx(i, j), B = () => hx(i, j + 1), Lf = () => vx(i, j), Rt = () => vx(i + 1, j), seg = (p: number, q: number) => next.set(p, q);
      switch (m) {
        case 1: seg(Lf(), T()); break; case 2: seg(T(), Rt()); break; case 3: seg(Lf(), Rt()); break; case 4: seg(Rt(), B()); break; case 6: seg(T(), B()); break; case 7: seg(Lf(), B()); break;
        case 8: seg(B(), Lf()); break; case 9: seg(B(), T()); break; case 11: seg(B(), Rt()); break; case 12: seg(Rt(), Lf()); break; case 13: seg(Rt(), T()); break; case 14: seg(T(), Lf()); break;
        case 5: seg(Lf(), T()); seg(Rt(), B()); break; case 10: seg(T(), Rt()); seg(B(), Lf()); break;
      }
    }
    while (next.size) {
      const st = next.keys().next().value as number, ring: [number, number][] = []; let at: number | undefined = st, closed = false;
      while (at !== undefined) { ring.push(px.get(at)!); const nx: number | undefined = next.get(at); next.delete(at); if (nx === st) { closed = true; break; } at = nx; }
      const p = simplify(ring, o.tol ?? s * 0.35, closed); let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]);
      if (p.length >= 3 && len >= (o.minLen ?? s * 5)) out.push({ level: L, closed, pts: Float32Array.from(p.flat()) });
    }
  }
  return out;
}
function simplify(p: [number, number][], tol: number, closed: boolean): [number, number][] {
  if (p.length < 4) return p; const keep = new Uint8Array(p.length); let far = p.length - 1;
  if (closed) { let d = -1; for (let i = 1; i < p.length; i++) { const e = Math.hypot(p[i]![0] - p[0]![0], p[i]![1] - p[0]![1]); if (e > d) { d = e; far = i; } } }
  const st: [number, number][] = closed ? [[0, far], [far, p.length]] : [[0, far]]; keep[0] = keep[Math.min(far, p.length - 1)] = 1; const at = (i: number) => p[i % p.length]!;
  while (st.length) { const [a, b] = st.pop()!, A = at(a), B = at(b), dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz) || 1e-6; let m = -1, md = tol; for (let i = a + 1; i < b; i++) { const q = at(i), d = Math.abs((q[0] - A[0]) * dz - (q[1] - A[1]) * dx) / l; if (d > md) { md = d; m = i; } } if (m > 0) { keep[m % p.length] = 1; st.push([a, m], [m, b]); } }
  return p.filter((_, i) => keep[i]);
}
/** 灰度小图：n×n，一字节一格，行序自北向南。0 最深 … 119 岸边，120 起为陆地（带西北来光的晕渲） */
export function grayMap(f: HeightField, n = 128, clip?: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(n * n), half = Math.min(f.size / 2, clip ?? Infinity), cx = f.x0 + f.size / 2, cz = f.z0 + f.size / 2, s = (2 * half) / n; let deep = 1; for (let i = 0; i < f.h.length; i += 37) deep = Math.max(deep, -f.h[i]!);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = cx - half + (i + 0.5) * s, z = cz - half + (j + 0.5) * s, h = field(f, f.h, x, z);
    if (h <= 0) { out[j * n + i] = Math.round(119 * (1 - Math.pow(clamp(-h / deep), 0.42))); continue; }
    const e = s * 0.8, sh = (field(f, f.h, x - e, z - e) - field(f, f.h, x + e, z + e)) / (2.83 * e); out[j * n + i] = Math.round(clamp(150 + 55 * smooth(0, 120, h) - 70 * clamp(sh, -0.8, 0.8), 120, 255));
  }
  return out;
}
export interface ChartData {
  /** 世界坐标包围盒：西北角与边长 */ x: number; z: number; size: number; radius: number;
  coast: Contour[]; /** 浅水线（3 米） */ shoal: Contour[]; /** 深水等深线 */ depth: Contour[]; /** 山形等高线 */ hill: Contour[];
  gray: { n: number; data: Uint8ClampedArray };
  islands: { id: string; name: string; x: number; z: number; r: number }[]; harbors: { id: string; name: string; x: number; z: number }[];
}
/** 一次生成整张海图（约 20~40 毫秒），进海域时算好缓存即可 */
export function buildChart(f: HeightField, r: RegionDef, flags: Record<string, number> = {}, o: { res?: number; gray?: number } = {}): ChartData {
  const clip = Math.min(f.size / 2, r.radius * 1.08), base = { res: o.res ?? 224, clip }, isl = r.islands.filter((d) => !(d.hiddenIf && flags[d.hiddenIf]) && !(d.shownIf && !flags[d.shownIf])), sd = r.seabed.depth;
  const all = contours(f, [0, -3, 12, 40, 90], base), dl = [0.3, 0.7, 1.25, 1.8].map((k) => -Math.round(Math.max(6, sd * k))), cx = f.x0 + f.size / 2, cz = f.z0 + f.size / 2;
  return {
    x: cx - clip, z: cz - clip, size: clip * 2, radius: r.radius, coast: all.filter((c) => c.level === 0), shoal: all.filter((c) => c.level === -3), hill: all.filter((c) => c.level > 0), depth: contours(f, dl, { ...base, res: 128 }).filter((c) => { for (let i = 0; i < c.pts.length; i += 2) if (Math.hypot(c.pts[i]! - cx, c.pts[i + 1]! - cz) < clip * 0.97) return true; return false; }),
    gray: { n: o.gray ?? 160, data: grayMap(f, o.gray ?? 160, clip) },
    islands: isl.map((d) => ({ id: d.id, name: d.name, x: d.x, z: d.z, r: d.r })),
    harbors: isl.filter((d) => d.harbor).map((d) => ({ id: d.id, name: d.harbor!.name ?? d.name, x: d.x + Math.cos(d.harbor!.angle) * d.r * 0.95, z: d.z + Math.sin(d.harbor!.angle) * d.r * 0.95 })),
  };
}
/** 世界 → 海图 0..1（u 向东，v 向南） */
export const toChart = (c: Pick<ChartData, 'x' | 'z' | 'size'>, x: number, z: number): [number, number] => [(x - c.x) / c.size, (z - c.z) / c.size];
/** 声呐弦：沿一条方位线取水深剖面，供界面画海底起伏 */
export function sounding(f: HeightField, x: number, z: number, yaw: number, range = 120, n = 48): Float32Array { const o = new Float32Array(n); for (let i = 0; i < n; i++) { const d = lerp(-range * 0.25, range, i / (n - 1)); o[i] = f.depthAt(x - Math.sin(yaw) * d, z - Math.cos(yaw) * d); } return o; }

// ───── 钓点 ─────
/** 秘境此刻是否开着（按真实钟点与天气；天气过渡过半即算） */
let slack = 0;
/** 灯塔修好后，秘境的时段前后各放宽几小时 */
export const setSecretSlack = (h: number) => { slack = h; };
export function secretOpen(z: FishZone, env: EnvState): boolean {
  const s = z.secret; if (!s) return true; const h = env.clock ?? env.time, w = env.mix > 0.5 ? env.next : env.weather;
  if (s.time) { const a = (s.time[0] - slack + 24) % 24, b = (s.time[1] + slack) % 24 || 24; if (!(s.time[0] === s.time[1] || slack * 2 >= 24 || (a <= b ? h >= a && h < b : h >= a || h < b))) return false; }
  return !s.weather || s.weather.includes(w);
}
/** 所在钓点。秘境没开时返回 null，除非 any */
export function zoneAt(r: RegionDef, x: number, z: number, env?: EnvState, any = false): FishZone | null {
  let best: FishZone | null = null, bd = 1; for (const k of r.zones) { const d = Math.hypot(k.x - x, k.z - z) / k.r; if (d < bd && (any || !env || secretOpen(k, env))) { bd = d; best = k; } } return best;
}

/** 循灯返港：灯塔 1 级回本海大港，2 级从哪儿都能回归岛，3 级去任何到过的港 */
export function beaconOk(lv: number, s: { region: RegionId; unlocked: RegionId[]; flags: Record<string, number> }, region: RegionId, harbor: string): boolean {
  const isle = REGIONS[region].islands.find((i) => i.id === harbor); if (!lv || !isle?.harbor || !isleUp(region, harbor, s.flags)) return false; const home = sameHarbor(harbor, 'home'); if (home && homeAt(s.flags).region !== region) return false;
  return (region === s.region && (isle.harbor.scale ?? 1) >= 2) || (lv >= 2 && home) || (lv >= 3 && s.unlocked.includes(region) && !!s.flags['dock:' + harbor]);
}
