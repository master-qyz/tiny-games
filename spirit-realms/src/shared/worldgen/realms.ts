/** 秘境布局：葬剑古墟(石室迷城) / 幻海蜃楼(镜海楼阁) / 饕餮腹渊(血肉洞窟)。每次 seed 不同。 */
import type { ContainerDef, RealmDef } from '../types';
import type { Terrain } from '../terrain';
import { getContainer } from '../data';
import { TAU, clamp, lerp, smooth } from '../math';
import { fbm, vnoise } from './noise';
import { Gen, type Steps } from './field';

/** 房间图：slots=可放容器的位置（bias 越高越隐蔽/越适合好箱子） */
interface Room { x: number; z: number; hx: number; hz: number; y: number; r: number; kind: string; deg: number; i: number; slots: [number, number][] }
type Edge = [number, number];
/** 最小生成树 + 额外环路；剔除连不上主体的孤房(就地修改 rooms) */
function connect(g: Gen, rooms: Room[], can: (a: Room, b: Room) => boolean, extra: number): Edge[] {
  const cand: [number, Edge][] = []; for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) if (can(rooms[i], rooms[j])) cand.push([Math.hypot(rooms[i].x - rooms[j].x, rooms[i].z - rooms[j].z) * (0.7 + g.rng.next() * 0.6), [i, j]]);
  cand.sort((a, b) => a[0] - b[0]); const p = rooms.map((_, i) => i), root = (i: number): number => p[i] === i ? i : (p[i] = root(p[i])), out: Edge[] = [];
  for (const [, [a, b]] of cand) { const ra = root(a), rb = root(b); if (ra !== rb) p[ra] = rb; else if (g.rng.next() >= extra) continue; out.push([a, b]); }
  const size = new Map<number, number>(); rooms.forEach((_, i) => size.set(root(i), (size.get(root(i)) ?? 0) + 1)); const main = [...size].sort((a, b) => b[1] - a[1])[0]?.[0], keep = rooms.map((_, i) => root(i) === main), map: number[] = []; let c = 0; keep.forEach((k, i) => { map[i] = k ? c++ : -1; });
  const kept = rooms.filter((_, i) => keep[i]); rooms.length = 0; rooms.push(...kept); const edges = out.filter(([a]) => keep[a]).map(([a, b]): Edge => [map[a], map[b]]); for (const [a, b] of edges) { rooms[a].deg++; rooms[b].deg++; } return edges;
}
/** 给房间分派 撤离点/出生点/宝龛/夺宝者/守卫，并放置容器 */
function assign(g: Gen, rooms: Room[], def: RealmDef, tier: number) {
  const rng = g.rng, free = new Set(rooms), D = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  const far = (from: Room[], n: number, bonus: (r: Room) => number = () => 0) => { const out: Room[] = []; while (out.length < n && free.size) { let b: Room | undefined, bs = -Infinity; for (const r of free) { const s = Math.min(170, ...[...from, ...out].map(o => D(o, r))) + bonus(r); if (s > bs) { bs = s; b = r; } } free.delete(b!); out.push(b!); } return out; };
  const rim = (r: Room) => Math.hypot(r.x, r.z) * 0.35 + rng.next() * 20;
  const ex = far([], 3, rim); ex.forEach((r, i) => { r.kind = 'extract'; g.poi('extract', r.x, r.z, 4, ['open', 'timed', 'tribute'][i]); }); g.poi('guardian', ex[2].x + 3, ex[2].z + 3, 3, 'tribute');
  const vaults = far([...ex], 1 + (tier >= 2 ? 1 : 0) + (tier >= 4 ? 1 : 0), r => (r.deg === 1 ? 90 : 0) - rng.next() * 30); for (const r of vaults) { r.kind = 'vault'; g.poi('guardian', r.x, r.z, 3, 'vault'); }
  const spawns = far([...ex, ...vaults], Math.min(7, Math.max(5, rooms.length - 14)), rim); for (const r of spawns) { r.kind = 'spawn'; g.poi('spawn', r.x, r.z, 4); }
  const raiders = far(spawns, Math.min(6, 2 + tier), () => rng.next() * 40); for (const r of raiders) { r.kind = 'raider'; g.poi('raider', r.x, r.z, 5); }
  for (const r of rooms) g.poi('ruin', r.x, r.z, Math.min(r.hx, r.hz), r.kind);
  g.rooms = rooms.map(r => ({ x: r.x, z: r.z, hx: r.hx, hz: r.hz, y: r.y, kind: r.kind }));
  // 容器：好箱子优先进宝龛房与死胡同，其余均匀散布；出生房只放普通箱
  const bias = (id: string) => (getContainer(id) as ContainerDef | undefined)?.bias ?? 0, list = def.containers.flatMap(c => Array(Math.round(c.n * (0.85 + tier * 0.07))).fill(c.id) as string[]).sort((a, b) => bias(b) - bias(a));
  const slots = rooms.flatMap(r => r.slots.map(s => ({ s, r, w: (r.kind === 'vault' ? 3 : r.deg === 1 ? 1.2 : 0.4) + rng.next() * 1.3 - (r.kind === 'spawn' ? 2 : 0) }))).sort((a, b) => b.w - a.w), used = new Map<Room, number>();
  for (const id of list) { const k = slots.findIndex(s => (used.get(s.r) ?? 0) < (s.r.kind === 'vault' ? 5 : 3) && !(s.r.kind === 'spawn' && bias(id) > 0.5)); if (k < 0) break; const { s, r } = slots.splice(k, 1)[0]; used.set(r, (used.get(r) ?? 0) + 1); g.poi('container', s[0], s[1], 1, id); }
}
/** 向量朝向最近的构件用：放一个不压已有构件的盒 */
const box = (g: Gen, m: string, x: number, z: number, hx: number, hz: number, h: number, o: { walk?: boolean; decor?: boolean; up?: number } = {}) => { const y = g.height(x, z) + (o.up ?? 0); g.solid(m, x, z, hx, hz, o.up ? y : y - 0.6, y + h, { walk: o.walk ?? false, decor: o.decor }); };

// ───────── 葬剑古墟：7×7 石室网格 ─────────
function* ruins(g: Gen, def: RealmDef, tier: number): Steps {
  const P = 40, N = 7, rng = g.rng, want = Math.min(N * N - 6, 27 + tier * 3), key = (i: number, j: number) => j * N + i, on = new Map<number, Room>(), o = (N - 1) / 2;
  const mk = (i: number, j: number) => { const lv = Math.round(vnoise(i * 0.7 + 3, j * 0.7, g.seed) * 3 - 0.6) * 2.4, x = (i - o) * P, z = (j - o) * P; on.set(key(i, j), { x, z, hx: 18.5, hz: 18.5, y: Math.max(0, lv), r: 18, kind: 'room', deg: 0, i: key(i, j), slots: [] }); };
  mk(3, 3); while (on.size < want) { const [k] = rng.pick([...on]), i = k % N + rng.pick([-1, 0, 0, 1]), j = ((k / N) | 0) + rng.pick([-1, 0, 0, 1]); if (i < 0 || j < 0 || i >= N || j >= N || on.has(key(i, j)) || (i !== k % N && j !== ((k / N) | 0))) continue; mk(i, j); }
  const rooms = [...on.values()].sort((a, b) => a.i - b.i), edges = connect(g, rooms, (a, b) => Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - P) < 1, 0.42), linked = new Set(edges.flatMap(([a, b]) => [rooms[a].i * 100 + rooms[b].i, rooms[b].i * 100 + rooms[a].i]));
  const Y = (i: number, j: number) => { const r = on.get(key(clamp(i, 0, N - 1), clamp(j, 0, N - 1))); return r && i >= 0 && j >= 0 && i < N && j < N ? r.y : 13; };
  yield* g.fill((x, z) => { const u = x / P + o, v = z / P + o, i = Math.floor(u), j = Math.floor(v), tx = smooth(0.38, 0.62, u - i), tz = smooth(0.38, 0.62, v - j); let a = Y(i, j), b = Y(i + 1, j), c = Y(i, j + 1), d = Y(i + 1, j + 1);
    // 实心格只在墙后隆起，不影响房内地面
    const lo = Math.min(a, b, c, d), solidAt = (q: number, w: number) => q > 12 ? smooth(0.52, 0.6, w) * 13 : 0, wa = (1 - (u - i)) , wb = u - i, wc = 1 - (v - j), wd = v - j; const near = (uu: number, vv: number) => Math.min(uu, vv);
    const rock = Math.max(solidAt(a, near(wa, wc)), solidAt(b, near(wb, wc)), solidAt(c, near(wa, wd)), solidAt(d, near(wb, wd))); if (a > 12) a = NaN; if (b > 12) b = NaN; if (c > 12) c = NaN; if (d > 12) d = NaN;
    let s = 0, w = 0; for (const [q, k] of [[a, (1 - tx) * (1 - tz)], [b, tx * (1 - tz)], [c, (1 - tx) * tz], [d, tx * tz]]) if (q === q) { s += q * (k + 1e-6); w += k + 1e-6; }
    return (w ? s / w : lo) * (1) + rock + vnoise(x / 7, z / 7, g.seed) * 0.12;
  }, 1);
  // 墙：每条格边一道；相邻且连通则留门
  const T = 0.75, wall = (x: number, z: number, hx: number, hz: number, h = 6.4) => { const y0 = Math.min(g.height(x - hx, z - hz), g.height(x + hx, z + hz), g.height(x, z)), y1 = Math.max(g.height(x - hx * 0.8, z - hz * 0.8), g.height(x + hx * 0.8, z + hz * 0.8)); g.solid('wall_tomb', x, z, hx, hz, Math.min(y0, 0) - 1, Math.min(y1, y0 + 5) + h, { walk: false }); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (const [di, dj] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const A = on.get(key(i, j)); if (!A) continue; const a = i + di, b = j + dj, B = a >= 0 && b >= 0 && a < N && b < N ? on.get(key(a, b)) : undefined; if (B && (di < 0 || dj < 0)) continue;
    const cx = A.x + di * P / 2, cz = A.z + dj * P / 2, ax = dj !== 0; if (!B || !linked.has(A.i * 100 + B.i)) { wall(cx, cz, ax ? P / 2 : T, ax ? T : P / 2); continue; }
    const off = rng.range(-3, 3), w = rng.chance(0.25) ? 6 : 3.4, l = P / 2 + off - w, r = P / 2 - off - w;
    if (ax) { wall(cx - P / 2 + l / 2, cz, l / 2, T); wall(cx + P / 2 - r / 2, cz, r / 2, T); } else { wall(cx, cz - P / 2 + l / 2, T, l / 2); wall(cx, cz + P / 2 - r / 2, T, r / 2); }
    const dx = ax ? cx + off : cx, dz = ax ? cz : cz + off, y = g.height(dx, dz); if (w < 5) g.solid('tomb_door', dx, dz, ax ? w + 0.5 : T + 0.15, ax ? T + 0.15 : w + 0.5, y + 4.4, y + 6.4);
  }
  // 房间四象限陈设，十字通道留空
  for (const r of rooms) for (const [su, sv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cx = r.x + su * 12.6, cz = r.z + sv * 12.6, t = rng.next();
    if (t < 0.34) { // 耳室：L 形隔墙，朝通道留 3m 门
      const s = 5.4; box(g, 'wall_tomb', cx - su * s, cz + sv * 1.7, 0.5, s - 1.7, 4); box(g, 'wall_tomb', cx + su * 1.7, cz - sv * s, s - 1.7, 0.5, 4); r.slots.push([cx + su * 2.6, cz + sv * 2.6], [cx + su * 2.6, cz - sv * 1.6]); if (rng.chance(0.5)) box(g, 'coffin_slab', cx - su * 1.2, cz + sv * 3, 0.7, 1.4, 0.9, { walk: true });
    } else if (t < 0.52) { // 石台
      box(g, 'slab', cx, cz, 3.2, 3.2, 1, { walk: true }); box(g, 'step', cx - su * 4, cz, 0.8, 1.6, 0.5, { walk: true }); for (const s of [-1, 1]) box(g, 'pillar', cx + s * 4.4, cz + sv * 4.4, 0.5, 0.5, 5); r.slots.push([cx + su * 0.6, cz + sv * 0.6]);
    } else if (t < 0.7) { for (let i = 0; i < 3; i++) box(g, 'coffin_slab', cx + (i - 1) * 3.2, cz + sv * 1.2, 0.75, 1.6, 0.95, { walk: true }); r.slots.push([cx, cz - sv * 2.6], [cx + su * 3.4, cz - sv * 2.6]); }
    else if (t < 0.84) { box(g, 'statue', cx + su * 1.5, cz + sv * 1.5, 1, 1, 4.4); box(g, 'sword_giant', cx - su * 2.6, cz + sv * 2.8, 0.35, 0.35, 4.8); box(g, 'wall_tomb_low', cx - su * 1.5, cz - sv * 2.4, 2.2, 0.4, 1.3, { walk: true }); r.slots.push([cx - su * 1, cz + sv * 2.6]); }
    else { for (let i = 0; i < 3; i++) box(g, rng.chance(0.5) ? 'pillar_broken' : 'ruin_block', cx + rng.range(-4, 4), cz + rng.range(-4, 4), rng.range(0.5, 1.1), rng.range(0.5, 1.1), rng.range(0.8, 3.4), { walk: true }); r.slots.push([cx + su * 5, cz + sv * 5]); }
  }
  assign(g, rooms, def, tier); const G = g; for (const p of G.pois.filter(p => p.kind === 'spawn')) box(g, 'lantern_post', p.x + 4.4, p.z + 4.4, 0.16, 0.16, 3.2);
  yield; yield* g.setBiomes((x, z, h, sl) => h > 9 || sl > 0.8 ? 'rock' : Math.min(Math.abs(((x / P + 100.5) % 1) - 0.5), Math.abs(((z / P + 100.5) % 1) - 0.5)) * P < 3.6 ? 'path' : vnoise(x / 9, z / 9, g.seed + 4) > 0.66 ? 'grass' : 'rock');
}

// ───────── 幻海蜃楼：浅镜海上的楼阁与廊桥 ─────────
/** 入水石坡：台面高出水面两三米，从廊桥落水后得有路上来。每座水榭四面各一道 [沿 x 向?, 朝哪边, 偏哪侧]，风车状错开，与邻榭的坡不相撞；四个角落的水域各挨着一道 */
const SHORE = [[true, 1, 1], [true, -1, -1], [false, 1, -1], [false, -1, 1]] as const, SHORE_AT = 8;
function* mirage(g: Gen, def: RealmDef, tier: number): Steps {
  const P = 43, N = 6, rng = g.rng, o = (N - 1) / 2, cells: [number, number][] = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (Math.hypot(i - o, j - o) < 3.3) cells.push([i, j]);
  rng.shuffle(cells); const drop = Math.max(2, 9 - tier); const rooms: Room[] = cells.slice(drop).map(([i, j], n) => { const s = rng.range(11, 15.5); return { x: (i - o) * P, z: (j - o) * P, hx: Math.round(s), hz: Math.round(rng.range(11, 15.5)), y: 1.2 + rng.int(0, 3) * 1.1, r: s, kind: 'room', deg: 0, i: n, slots: [] }; });
  const near = (a: Room, b: Room, k: number) => (a.x === b.x || a.z === b.z) && Math.hypot(a.x - b.x, a.z - b.z) < P * k + 1, edges = connect(g, rooms, (a, b) => near(a, b, 2) && !rooms.some(c => c !== a && c !== b && near(a, c, 1) && near(b, c, 1) && Math.hypot(a.x - b.x, a.z - b.z) > P + 1 && (c.x - a.x) * (c.x - b.x) + (c.z - a.z) * (c.z - b.z) < 0), 0.35);
  yield* g.fill((x, z) => {
    let h = -0.3 - 0.12 * vnoise(x / 8, z / 8, g.seed); const out = Math.hypot(x, z) - (g.half - 16 + (fbm(x / 30, z / 30, g.seed, 2) - 0.5) * 16); h -= 5 * smooth(-4, 14, out);
    for (const r of rooms) { const d = Math.min(r.hx - Math.abs(x - r.x), r.hz - Math.abs(z - r.z)); if (d > -1.3) h = Math.max(h, lerp(h, r.y, smooth(-1.3, 0, d)));
      if (d > -9 && d < 0.5) for (const [ax, s, e] of SHORE) { const u = s * (ax ? x - r.x : z - r.z) - (ax ? r.hx : r.hz), v = Math.abs(e * (ax ? z - r.z : x - r.x) - SHORE_AT); if (u > -0.5 && v < 2.5) h = Math.max(h, lerp(h, r.y - Math.max(0, u) * 0.6, 1 - smooth(1.5, 2.5, v))); } }
    for (const [ia, ib] of edges) { const a = rooms[ia], b = rooms[ib], ax = a.z === b.z, t = ax ? x : z, off = Math.abs(ax ? z - a.z : x - a.x); if (off > 4) continue; const [p, q] = (ax ? a.x < b.x : a.z < b.z) ? [a, b] : [b, a], t0 = ax ? p.x + p.hx : p.z + p.hz, t1 = ax ? q.x - q.hx : q.z - q.hz; if (t < t0 - 2 || t > t1 + 2) continue; const f = clamp((t - t0) / (t1 - t0), 0, 1), y = lerp(p.y, q.y, smooth(0.08, 0.92, f)) + Math.sin(f * Math.PI) * 0.7; h = Math.max(h, lerp(h, y, 1 - smooth(2.7, 3.7, off))); }
    return h;
  }, 1);
  const doors = new Map<Room, Set<string>>(rooms.map(r => [r, new Set<string>()])); for (const [ia, ib] of edges) { const a = rooms[ia], b = rooms[ib], ax = a.z === b.z; doors.get(a)!.add(ax ? (b.x > a.x ? 'x1' : 'x-1') : (b.z > a.z ? 'z1' : 'z-1')); doors.get(b)!.add(ax ? (a.x > b.x ? 'x1' : 'x-1') : (a.z > b.z ? 'z1' : 'z-1')); }
  for (const r of rooms) {
    const t = rng.next(), y = r.y, W = (m: string, x: number, z: number, hx: number, hz: number, h: number, walk = false) => g.solid(m, x, z, hx, hz, y - 0.5, y + h, { walk });
    if (t < 0.42) { // 院落：四面白墙，廊桥处与一侧开口
      for (const [ax, s] of [[true, -1], [true, 1], [false, -1], [false, 1]] as const) { const open = doors.get(r)!.has((ax ? 'x' : 'z') + s), L = ax ? r.hz : r.hx, w = open ? 3.2 : 1.6; if (!open && rng.chance(0.25)) continue; for (const e of [-1, 1]) for (const [p, q] of SHORE.some(k => k[0] === ax && k[1] === s && k[2] === e) ? [[w, SHORE_AT - 1.8], [SHORE_AT + 1.8, L - 0.6]] : [[w, L - 0.6]]) { const len = (q - p) / 2, c = e * (p + len); if (len < 0.3) continue; if (ax) W('wall_mirage', r.x + s * (r.hx - 0.7), r.z + c, 0.35, len, 4.4); else W('wall_mirage', r.x + c, r.z + s * (r.hz - 0.7), len, 0.35, 4.4); } }
      for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) { r.slots.push([r.x + a * (r.hx - 2.6), r.z + b * (r.hz - 2.6)]); if (rng.chance(0.4)) W('rockery', r.x + a * (r.hx * 0.5), r.z + b * (r.hz * 0.5), rng.range(1, 1.7), rng.range(1, 1.7), rng.range(1.4, 3)); }
    } else if (t < 0.75) { // 高阁：中央石台 + 亭柱飞檐
      const s = 5.2; W('slab', r.x, r.z, s, s, 0.5, true); for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) W('pavilion_post', r.x + a * (s - 0.5), r.z + b * (s - 0.5), 0.3, 0.3, 5); g.solid('pavilion_roof', r.x, r.z, s + 1.4, s + 1.4, y + 5, y + 7.6, { decor: true });
      r.slots.push([r.x - 2.6, r.z + 2.6], [r.x + 2.6, r.z - 2.6], [r.x + (r.hx - 2) * 0.95, r.z + (r.hz - 2) * 0.95]); for (const e of [-1, 1]) if (rng.chance(0.7)) W('screen', r.x + e * (r.hx - 3), r.z - e * (r.hz - 3), 2, 0.2, 2.2);
    } else { // 山水园
      for (let i = 0; i < 6; i++) { const a = (i + rng.next() * 0.6) / 6 * TAU + 0.5, px = r.x + Math.sin(a) * r.hx * 0.66, pz = r.z + Math.cos(a) * r.hz * 0.66; if (Math.abs(px - r.x) < 3.8 || Math.abs(pz - r.z) < 3.8) continue; W('rockery', px, pz, rng.range(1, 2), rng.range(1, 2), rng.range(1.2, 3.6)); }
      r.slots.push([r.x + r.hx - 2, r.z + r.hz - 2], [r.x - r.hx + 2, r.z - r.hz + 2]); W('screen', r.x + 5, r.z, 0.2, 2, 2);
    }
    for (const [a, b] of [[-1, 1], [1, -1]]) W('lantern_post', r.x + a * (r.hx - 1), r.z + b * (r.hz - 1), 0.16, 0.16, 3);
  }
  for (let i = 0; i < 22; i++) { const x = rng.range(-1, 1) * g.half * 0.8, z = rng.range(-1, 1) * g.half * 0.8; if (g.rough(x, z, 4) < 0.6) box(g, rng.chance(0.5) ? 'rockery' : 'pillar_broken', x, z, rng.range(0.7, 1.8), rng.range(0.7, 1.8), rng.range(1.4, 3.4), {}); }
  assign(g, rooms, def, tier);
  yield; yield* g.setBiomes((x, z, h, sl) => sl > 0.7 ? 'rock' : edges.length && rooms.every(r => Math.abs(x - r.x) > r.hx || Math.abs(z - r.z) > r.hz) ? 'path' : vnoise(x / 8, z / 8, g.seed + 4) > 0.6 ? 'grass' : 'sand');
}

// ───────── 饕餮腹渊：胃室与肠道 ─────────
function* maw(g: Gen, def: RealmDef, tier: number): Steps {
  const rng = g.rng, rooms: Room[] = [{ x: 0, z: 0, hx: 20, hz: 20, y: 0, r: 21, kind: 'room', deg: 0, i: 0, slots: [] }], lim = g.half - 26, want = 19 + tier * 2;
  for (let t = 0; t < 4000 && rooms.length < want; t++) { const x = rng.range(-lim, lim), z = rng.range(-lim, lim), r = rng.range(9.5, 16); if (Math.hypot(x, z) > g.half - 14 || rooms.some(o => Math.hypot(o.x - x, o.z - z) < o.r + r + 8)) continue; rooms.push({ x, z, hx: r, hz: r, y: 0, r, kind: 'room', deg: 0, i: rooms.length, slots: [] }); }
  const edges = connect(g, rooms, (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 78, 0.075);
  for (const r of rooms) r.y = Math.round((vnoise(r.x / 60 + 7, r.z / 60 + 3, g.seed) * 9 - 3.5) * 2) / 2;
  const segs = edges.map(([a, b]) => { const A = rooms[a], B = rooms[b], bend = rng.range(-9, 9), L = Math.hypot(B.x - A.x, B.z - A.z); return { A, B, L, mx: (A.x + B.x) / 2 - (B.z - A.z) / L * bend, mz: (A.z + B.z) / 2 + (B.x - A.x) / L * bend, w: rng.range(3.4, 5.2) }; });
  // 16 米分块预筛附近的胃室与肠道（只有 14 米内的构件会影响结果）
  const TILE = 16, REACH = 14 + TILE * 0.71, halves = segs.flatMap(e => [0, 1].map(h => { const ax = h ? e.mx : e.A.x, az = h ? e.mz : e.A.z; return { e, h, ax, az, dx: (h ? e.B.x : e.mx) - ax, dz: (h ? e.B.z : e.mz) - az }; })), tiles = new Map<number, { rooms: Room[]; segs: typeof halves }>();
  const tile = (x: number, z: number) => {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE), key = (i + 512) * 1024 + j + 512; let t = tiles.get(key); if (t) return t; const cx = (i + 0.5) * TILE, cz = (j + 0.5) * TILE;
    t = { rooms: rooms.filter(r => Math.hypot(cx - r.x, cz - r.z) - r.r < REACH), segs: halves.filter(s => { const f = clamp(((cx - s.ax) * s.dx + (cz - s.az) * s.dz) / (s.dx * s.dx + s.dz * s.dz), 0, 1); return Math.hypot(cx - s.ax - s.dx * f, cz - s.az - s.dz * f) - s.e.w < REACH; }) }; tiles.set(key, t); return t;
  };
  /** 有符号距离(<0 在洞内)与地面高度 */
  const cave = (x: number, z: number): [number, number] => {
    let d = 99, s = 0, w = 0; const add = (k: number, y: number) => { if (k < d) d = k; const q = 1 / Math.max(0.4, k + 7) ** 4; s += y * q; w += q; };
    const q = tile(x, z); for (const r of q.rooms) { const k = Math.hypot(x - r.x, z - r.z) - r.r; if (k < 14) add(k, r.y); }
    for (const { e, h, ax, az, dx, dz } of q.segs) { const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), k = Math.hypot(x - ax - dx * t, z - az - dz * t) - e.w; if (k < 14) add(k, lerp(e.A.y, e.B.y, smooth(0.05, 0.95, (h + t) / 2))); }
    return [d + (fbm(x / 9, z / 9, g.seed + 2, 2) - 0.5) * 3.2, w ? s / w : 2];
  };
  const n = g.n, D = new Float32Array(n * n); yield* g.each((k, x, z) => { const [d, y] = cave(x, z); D[k] = d; g.h[k] = y + (d > 0 ? smooth(0, 3.4, d) * (8 + 3 * vnoise(x / 6, z / 6, g.seed)) : vnoise(x / 5, z / 5, g.seed + 1) * 0.25); });
  // 胃酸池：部分胃室中心偏侧
  const pools: { x: number; z: number; r: number }[] = []; for (const r of rooms.slice(1)) if (r.r > 12 && rng.chance(0.4)) { const a = rng.next() * TAU; pools.push({ x: r.x + Math.sin(a) * r.r * 0.5, z: r.z + Math.cos(a) * r.r * 0.5, r: rng.range(3, 4.6) }); }
  for (const p of pools) { const y = g.height(p.x, p.z) - 0.35; g.around(p.x, p.z, p.r + 1.5, (k, d) => { g.h[k] = lerp(y, g.h[k], smooth(p.r - 0.4, p.r + 1.5, d)); }); }
  // 肉壁碰撞：4m 栅格，贴着洞缘的实心格合并成长条
  const C = 4, m = Math.floor(def.size / C), wallAt = (i: number, j: number) => { const x = -g.half + (i + 0.5) * C, z = -g.half + (j + 0.5) * C; if (D[g.idx(x, z)] <= 1.6) return false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (D[g.idx(x + a * C, z + b * C)] <= 1.6) return true; return false; };
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { if (!wallAt(i, j)) continue; let e = i; while (e + 1 < m && e - i < 4 && wallAt(e + 1, j)) e++; const x = -g.half + (i + e + 1) / 2 * C, z = -g.half + (j + 0.5) * C, hx = (e - i + 1) * C / 2, y = Math.max(g.height(x, z), g.height(x - hx, z), g.height(x + hx, z)); g.solid('wall_flesh', x, z, hx, C / 2, -8, y + 2.5, { walk: false }); i = e; }
  for (const r of rooms) {
    const k = r.r > 14 ? 3 : 2, a0 = rng.next() * TAU; for (let i = 0; i < k + 1; i++) { const a = a0 + i / (k + 1) * TAU, x = r.x + Math.sin(a) * (r.r - 3), z = r.z + Math.cos(a) * (r.r - 3); if (D[g.idx(x, z)] < -1.6 && !pools.some(p => Math.hypot(p.x - x, p.z - z) < p.r + 1.5)) r.slots.push([x, z]); }
    for (let i = 0; i < (r.r > 13 ? 5 : 2); i++) { const a = rng.next() * TAU, d = r.r * rng.range(0.4, 0.72), x = r.x + Math.sin(a) * d, z = r.z + Math.cos(a) * d, q = rng.next(), s = rng.range(0.6, 1.4); if (r.slots.some(p => Math.hypot(p[0] - x, p[1] - z) < 2.6) || segs.some(e => (e.A === r || e.B === r) && Math.abs((x - r.x) * (e.mz - r.z) - (z - r.z) * (e.mx - r.x)) / Math.hypot(e.mx - r.x, e.mz - r.z) < 3)) continue; box(g, q < 0.4 ? 'polyp_big' : q < 0.7 ? 'tooth_big' : 'rib', x, z, q < 0.7 ? s : 0.35, q < 0.7 ? s : 0.35, q < 0.4 ? rng.range(1, 2) : rng.range(2.4, 5), { walk: q < 0.4 }); }
  }
  assign(g, rooms, def, tier);
  yield; yield* g.setBiomes((x, z, h, sl, k) => pools.some(p => Math.hypot(p.x - x, p.z - z) < p.r - 0.1) ? 'swamp' : D[k] > 0.8 || sl > 0.8 ? 'rock' : vnoise(x / 7, z / 7, g.seed + 4) > 0.62 ? 'path' : 'sand');
}
export function* buildRealm(def: RealmDef, seed: number, tier: number): Generator<void, Terrain> {
  const g = new Gen(def, seed, tier), make = ({ ruins, mirage, maw } as Record<string, (g: Gen, d: RealmDef, t: number) => Steps>)[def.terrain.style]; if (make) yield* make(g, def, tier);
  if (!g.pois.length) g.poi('spawn', 0, 0, 5); return g.finish();
}
