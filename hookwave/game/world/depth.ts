// 湾里的水有多深、脚下有多高。规则、机器人、画面都问这一份；node 里也能跑，不碰画面。
// 礁石滩的算式也在这里：一块块石头在哪、多高、边在哪。reef.ts 照它画石头，印水面高度图也用它，所以看着是石头的地方就真的是石头。
import type { World } from '../api';
import { chartIslands, REEF, SPOT, TIP } from '../chart';
import { Rng } from '../../src/core/rng';
import { buildOwn, compose } from '../../src/world/terrain';
import { noise3 } from '../../src/render/land/parts/geo';

type P2 = [number, number];
const sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const smax = (a: number, b: number, k: number) => { const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (a - b)) / k)); return b + (a - b) * h + k * h * (1 - h); };

/** 一块石头：中心、顶高、顶面往 x、z 歪多少、轮廓（open[i] 说第 i 条边外头是海）、从边上往里几米才到平顶。pool 是石头缺了一块、积着水的地方，这时 y 是水面 */
export interface Stone { x: number; z: number; r: number; y: number; a: number; b: number; pool: boolean; poly: P2[]; open: boolean[]; slope: number; /** 离礁石边多远，里头为正 */ e: number; /** 特意摆的那几块：顶要平，不撒碎石 */ flat: boolean }
export interface ReefPlan {
  stones: Stone[]; /** 脚下多高；不在石头上给 -9 */ top(x: number, z: number): number; /** 石头和石头中间那道沟有多高 */ low(x: number, z: number): number;
  /** 离最近的石头几米，踩在石头上是负的；30 米外都算 30 */ gap(x: number, z: number): number; box: { x0: number; z0: number; x1: number; z1: number };
}

/** 石头的侧面：脚下是缓坡，摊开去跟邻居连成一片，往上越来越陡，到顶忽然一平 */
export const FOOT = 0.3, flare = (k: number) => (k < 0.5 ? k * 2 * FOOT : FOOT + (k - 0.5) * 2 * (1 - FOOT));

/** 特意摆的石头。礁尖那块站人、镜头老盯着；右手边矮的一块给钓上来的那条船搁船头 */
const SET: { x: number; z: number; r: number; y: number }[] = [
  { ...TIP, r: 3.5, y: 1.3 }, { x: SPOT.beach.x - 2.3, z: SPOT.beach.z - 4.4, r: 2.5, y: 0.5 },
  // 礁尖后头两级台阶，人从里头走过来不用跳
  { x: TIP.x - 1.2, z: TIP.z - 6.3, r: 2.9, y: 1.55 }, { x: TIP.x + 3.6, z: TIP.z - 7.6, r: 2.3, y: 1.15 },
];
const plans = new Map<number, ReefPlan>();
/** 石头的排法：撒一地大大小小的点，越大的占地越多，相邻两点中间切一刀，就是两块石头的缝 */
export function reefPlan(seed: number = REEF.seed): ReefPlan {
  const had = plans.get(seed); if (had) return had;
  const o = REEF, R = new Rng(seed * 977 + 3), stones: Stone[] = [];
  /** 边上的坑洼。礁尖跟前收住：那儿得是最靠外的一块，前头不许再冒石头 */
  const wob = (x: number, z: number) => ((noise3(x * 0.06, seed, z * 0.06) - 0.5) * 17 + (noise3(x * 0.19, seed + 9, z * 0.19) - 0.5) * 6) * (0.12 + 0.88 * sm(9, 26, Math.hypot(x - TIP.x, z - TIP.z)));
  /** 离边多远（里头为正）：一个大椭圆，边上啃得坑坑洼洼；礁尖往外探出去一块；西边盖住一道露头的沙埂 */
  const inside = (x: number, z: number) => {
    const u = (x - o.x) / o.rx, v = (z - o.z) / o.rz, q = Math.hypot(u, v) || 1e-4; let e = ((1 - q) * Math.hypot(x - o.x, z - o.z)) / q + wob(x, z);
    e = smax(e, 11 - Math.hypot((x + 41) * 0.8, z + 182) + wob(x, z) * 0.4, 4);
    const t = SET[0]!, b = SET[1]!; e = smax(e, 4 - Math.hypot(x - t.x, (z - t.z) * (z > t.z ? 1 : 0.35)), 1.5); return smax(e, 2.9 - Math.hypot(x - b.x, (z - b.z) * (z > b.z ? 1 : 0.5)), 1.2);
  };
  // 撒点。大的先撒，小的填空
  const C = 8, grid = new Map<number, number[]>(), key = (i: number, j: number) => (i + 500) * 1000 + j + 500, S: { x: number; z: number; r: number; set: number }[] = [];
  const put = (x: number, z: number, r: number, set = -1) => { const k = key(Math.floor(x / C), Math.floor(z / C)), a = grid.get(k); S.push({ x, z, r, set }); if (a) a.push(S.length - 1); else grid.set(k, [S.length - 1]); };
  const near = (x: number, z: number, n: number, f: (i: number) => void) => { const a = Math.floor(x / C), b = Math.floor(z / C); for (let j = b - n; j <= b + n; j++) for (let i = a - n; i <= a + n; i++) for (const k of grid.get(key(i, j)) ?? []) f(k); };
  SET.forEach((s, i) => put(s.x, s.z, s.r, i));
  const X0 = o.x - o.rx - 24, X1 = o.x + o.rx + 24, Z0 = o.z - o.rz - 20, Z1 = o.z + o.rz + 24;
  for (const [n, r0, r1] of [[130, 4.3, 5.6], [500, 2.8, 3.8], [5200, 1.5, 2.3]] as const) for (let i = 0; i < n; i++) {
    const x = R.range(X0, X1), z = R.range(Z0, Z1), r = R.range(r0, r1); const e = inside(x, z); if (e < -9 || (e < 3.5 && e > -3 && r < 2.1)) continue; // 边上不摆碎的，不然出来一圈尖爪子
    let ok = true; near(x, z, 2, (k) => { const q = S[k]!; if (Math.hypot(q.x - x, q.z - z) < (q.r + r) * (q.set >= 0 ? 0.98 : 0.84)) ok = false; }); if (ok) put(x, z, r);
  }
  const own = new Map<number, Stone>(), isle = S.map((s) => s.set >= 0 || inside(s.x, s.z) >= 0.2);
  /** 沟底：靠海的地方沉到水面下，浪能灌进来；越往里越高 */
  const low = (x: number, z: number) => { const e = inside(x, z); return -0.45 + (0.72 + 0.62 * noise3(x * 0.11, seed + 31, z * 0.11)) * sm(-0.5, 7, e) + 0.35 * sm(14, 34, e); };
  for (let i = 0; i < S.length; i++) {
    const s = S[i]!, e = inside(s.x, s.z), r1 = R.next(), r2 = R.next(), r3 = R.next(), r4 = R.next(); if (!isle[i]) continue;
    let P: { p: P2; /** 从这一点出发的那条边外头是哪一块 */ n: number }[] = ([[s.x - 9, s.z - 9], [s.x - 9, s.z + 9], [s.x + 9, s.z + 9], [s.x + 9, s.z - 9]] as P2[]).map((p) => ({ p, n: -1 }));
    near(s.x, s.z, 2, (k) => {
      if (k === i) return; const q = S[k]!, dx = q.x - s.x, dz = q.z - s.z, t = 0.5 + (s.r * s.r - q.r * q.r) / (2 * (dx * dx + dz * dz)), mx = s.x + dx * t, mz = s.z + dz * t, d = (p: P2) => (p[0] - mx) * dx + (p[1] - mz) * dz, out: typeof P = [];
      for (let m = 0; m < P.length; m++) { const c = P[m]!, n = P[(m + 1) % P.length]!, dp = d(c.p), dn = d(n.p), cut = (): P2 => { const w = dp / (dp - dn); return [c.p[0] + (n.p[0] - c.p[0]) * w, c.p[1] + (n.p[1] - c.p[1]) * w]; }; if (dp <= 0) { out.push(c); if (dn > 0) out.push({ p: cut(), n: k }); } else if (dn < 0) out.push({ p: cut(), n: c.n }); } P = out;
    });
    if (P.length < 3) continue; const g = SET[s.set], poly = P.map((q) => q.p), open = P.map((q) => q.n < 0 || !isle[q.n]), mid = low(s.x, s.z), deep = sm(0, 9, e);
    const pool = !g && e > 2.6 && s.r > 1.7 && Math.hypot(s.x - TIP.x, s.z - TIP.z) > 8 && open.every((o) => !o) && r4 < (s.r > 4 ? 0.2 : 0.42), rim = Math.min(...poly.map((p) => low(p[0], p[1])));
    const y = g ? g.y : pool ? rim - 0.05 : Math.max(0.45, mid + 0.4 + (r1 * r1 * 1.1 + sm(1.6, 4.5, s.r) * 0.75) * (0.3 + 0.7 * deep) + 0.15 * deep), tilt = g || pool ? 0 : 0.2;
    const t: Stone = { x: s.x, z: s.z, r: s.r, y, a: (r2 - 0.5) * tilt, b: (r3 - 0.5) * tilt, pool, poly, open, slope: pool ? s.r * 0.5 : g ? 1.1 : Math.min(s.r * 0.42, 0.42 + 0.42 * (y - mid)), e, flat: !!g }; stones.push(t); own.set(i, t);
  }
  const at = (x: number, z: number) => { let b = -1, d = 1e9; near(x, z, 1, (k) => { const q = S[k]!, w = (q.x - x) ** 2 + (q.z - z) ** 2 - q.r * q.r; if (w < d) { d = w; b = k; } }); return own.get(b); };
  // 一张离石头多远的格子图：先标哪格是石头，再来回扫两遍记最近的那格
  const G = 0.75, x0 = X0 - 12, z0 = Z0 - 12, nx = Math.ceil((X1 + 12 - x0) / G), nz = Math.ceil((Z1 + 12 - z0) / G), D = new Float32Array(nx * nz), rock = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) rock[j * nx + i] = at(x0 + i * G, z0 + j * G) ? 1 : 0;
  const scan = (want: number, out: Float32Array) => { const px = new Int32Array(nx * nz), pz = new Int32Array(nx * nz); for (let k = 0; k < nx * nz; k++) { const hit = rock[k] === want; out[k] = hit ? 0 : 1e9; px[k] = k % nx; pz[k] = (k / nx) | 0; }
    const take = (k: number, q: number, i: number, j: number) => { if (out[q]! > 1e8) return; const d = (px[q]! - i) ** 2 + (pz[q]! - j) ** 2; if (d < out[k]!) { out[k] = d; px[k] = px[q]!; pz[k] = pz[q]!; } };
    for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) { const k = j * nx + i; if (j) { take(k, k - nx, i, j); if (i) take(k, k - nx - 1, i, j); if (i < nx - 1) take(k, k - nx + 1, i, j); } if (i) take(k, k - 1, i, j); } for (let i = nx - 2; i >= 0; i--) take(j * nx + i, j * nx + i + 1, i, j); }
    for (let j = nz - 2; j >= 0; j--) { for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; take(k, k + nx, i, j); if (i) take(k, k + nx - 1, i, j); if (i < nx - 1) { take(k, k + nx + 1, i, j); take(k, k + 1, i, j); } } for (let i = 1; i < nx; i++) take(j * nx + i, j * nx + i - 1, i, j); } };
  const inn = new Float32Array(nx * nz); scan(1, D); scan(0, inn); for (let k = 0; k < nx * nz; k++) D[k] = (Math.sqrt(D[k]!) - Math.sqrt(inn[k]!)) * G + (rock[k] ? G / 2 : -G / 2);
  const gap = (x: number, z: number) => { const u = (x - x0) / G, v = (z - z0) / G, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return 30; const a = u - i, b = v - j, k = j * nx + i; return Math.min(30, (D[k]! * (1 - a) + D[k + 1]! * a) * (1 - b) + (D[k + nx]! * (1 - a) + D[k + nx + 1]! * a) * b); };
  const top = (x: number, z: number) => {
    const s = at(x, z); if (!s) return -9; let b = 9; const n = s.poly.length; for (let i = 0; i < n; i++) { const p = s.poly[i]!, q = s.poly[(i + 1) % n]!, ex = q[0] - p[0], ez = q[1] - p[1]; b = Math.min(b, Math.abs((x - p[0]) * ez - (z - p[1]) * ex) / (Math.hypot(ex, ez) || 1)); }
    const k = Math.min(1, b / s.slope), l = low(x, z); return s.pool ? l + (s.y - 0.5 - l) * k : l + (s.y + (x - s.x) * s.a + (z - s.z) * s.b - l) * flare(k);
  };
  const p: ReefPlan = { stones, top, low, gap, box: { x0, z0, x1: x0 + (nx - 1) * G, z1: z0 + (nz - 1) * G } }; plans.set(seed, p); return p;
}

export interface Ground extends World { /** 石头顶、地面有多高，给人站 */ top(x: number, z: number): number; reef: ReefPlan }
/** 船身有宽有长，规则只看船心那一点：石头外头这么几米先算成没水，船头就不会整个扎进石头里。再往外很快就深 */
const HULL = 1.1, STEEP = 1.5;
/** 把礁石滩盖到一份地形上。浏览器里传 st.land.heightAt，node 里传现算的地形 */
export function groundOf(land: (x: number, z: number) => number, reef = reefPlan()): Ground {
  return {
    reef,
    depth(x, z) { const d = -land(x, z), e = reef.gap(x, z); return e <= 0 ? Math.min(d, -Math.max(0.1, reef.top(x, z))) : e < 30 ? Math.min(d, Math.max(0, (e - HULL) * STEEP)) : d; },
    top(x, z) { return Math.max(land(x, z), reef.top(x, z)); },
  };
}
/** 离湾太远、头二十分钟到不了的岛，node 里不算：省小一半时间，湾里的水深一厘米不差 */
const FAR = 900;
let once: Promise<Ground> | null = null;
/** node 里空跑用的海：真地形加礁石滩。头一回要算几秒，往后都是同一份 */
export function bayWorld(): Promise<Ground> {
  return (once ??= (async () => { const R = chartIslands(), near = { ...R, islands: R.islands.filter((d) => Math.hypot(d.x, d.z + 118) < FAR) }, f = compose(near, near.islands.map((d) => buildOwn(d, near)), {}); return groundOf((x, z) => f.heightAt(x, z)); })());
}
