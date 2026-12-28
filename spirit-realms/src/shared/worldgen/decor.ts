/** 构件拼装：桥、石拱、遗迹、营地、竞技场、祭坛周边 */
import { TAU, hyp } from '../math';
import { type Gen, VOID_Y } from './field';

/** 随机散布 n 组构件；where 为额外条件 */
export function scatter(g: Gen, n: number, r: number, put: (x: number, z: number) => unknown, where?: (x: number, z: number) => boolean) {
  const lim = g.half * 0.86; for (let t = 0, c = 0; t < n * 14 && c < n; t++) { const x = g.rng.range(-lim, lim), z = g.rng.range(-lim, lim); if (g.height(x, z) <= VOID_Y + 1 || !g.free(x, z, r, 3) || g.solids.some(s => !s.decor && Math.abs(s.x - x) < s.hx + r && Math.abs(s.z - z) < s.hz + r) || (where ? !where(x, z) : g.def.terrain.water !== null && g.height(x, z) < g.def.terrain.water + 0.6) || g.rough(x, z, r) > r * 1.6) continue; put(x, z); c++; }
}
/** 石拱：两腿一梁，轴向随机 */
export function arch(g: Gen, x: number, z: number, leg = 'arch_leg', w = 6, ax = g.rng.chance(0.5)) {
  const h = g.rng.range(3.8, 5.2), t = 0.55, dx = ax ? w / 2 : 0, dz = ax ? 0 : w / 2, y = Math.max(g.height(x - dx, z - dz), g.height(x + dx, z + dz)) + h;
  for (const s of [-1, 1]) { const lx = x + dx * s, lz = z + dz * s; g.solid(leg, lx, lz, t, t, g.height(lx, lz) - 0.6, leg === 'pillar_broken' && s > 0 ? y - 2 : y, { walk: false }); }
  if (leg !== 'pillar_broken') g.solid('arch_top', x, z, ax ? w / 2 + 1 : 0.7, ax ? 0.7 : w / 2 + 1, y, y + 0.9);
}
/** 从谷底中点 (x,z) 沿坐标轴架一座石桥，两端整平并登记寻路捷径 */
export function bridge(g: Gen, x: number, z: number, hw = 2): boolean {
  let best: { ax: boolean; a: number; b: number; y: number } | null = null; if (Math.max(Math.abs(x), Math.abs(z)) > g.half * 0.72) return false;
  for (const ax of [true, false]) {
    const at = (t: number) => ax ? g.height(x + t, z) : g.height(x, z + t); const bank = (s: number) => { let top = -1e9; for (let t = 4; t < 42; t++) { const h = at(s * t); if (h > g.height(x, z) + 6 && h - top < 0.35) return t + 1; top = h; } return 0; };
    const a = bank(-1), b = bank(1); if (!a || !b) continue; const ya = at(-a - 3), yb = at(b + 3); if (Math.abs(ya - yb) > 7 || (best && a + b >= best.a + best.b)) continue; best = { ax, a, b, y: (ya + yb) / 2 };
  }
  if (!best) return false; const { ax, a, b, y } = best, L = a + b + 3, c = (b - a) / 2, n = Math.ceil(L / 4), P = (t: number, o = 0): [number, number] => ax ? [x + t, z + o] : [x + o, z + t];
  for (let i = 0; i < n; i++) { const t = c - L / 2 + (i + 0.5) * L / n; const [px, pz] = P(t); g.solid('bridge', px, pz, ax ? L / n / 2 : hw, ax ? hw : L / n / 2, y - 0.7, y + 0.04); }
  for (const s of [-1, 1]) { const [px, pz] = P(c, s * (hw - 0.15)); g.solid('rail', px, pz, ax ? L / 2 : 0.15, ax ? 0.15 : L / 2, y, y + 0.9, { walk: false }); }
  for (const f of [-0.22, 0.22]) { const [px, pz] = P(c + f * L), gy = g.height(px, pz); if (y - gy > 4) g.solid('pillar', px, pz, 0.8, 0.8, gy - 1, y - 0.7, { walk: false }); }
  const [ax0, az0] = P(-a - 3), [bx0, bz0] = P(b + 3); for (const [px, pz] of [[ax0, az0], [bx0, bz0]]) g.pad(px, pz, 4, 7, y); g.links.push({ ax: ax0, az: az0, bx: bx0, bz: bz0, y }); return true;
}
const clear = (g: Gen, x: number, z: number, r: number) => { const k = g.idx(x, z); return g.rd[k] > r + 2 && g.td[k] > r + 1.2 && g.height(x, z) > VOID_Y + 1; };
/** 遗迹：残柱环 + 残垣 + 门拱 + 中央石台 */
export function ruin(g: Gen, x: number, z: number, r: number) {
  const n = g.rng.int(7, 10), a0 = g.rng.next(); for (let i = 0; i < n; i++) { const a = (i + a0) / n * TAU, px = x + Math.sin(a) * r * 0.82, pz = z + Math.cos(a) * r * 0.82; if (clear(g, px, pz, 0.8)) g.stand(g.rng.chance(0.4) ? 'pillar' : 'pillar_broken', px, pz, 0.55, 0.55, g.rng.range(1.6, 5), { walk: false }); }
  for (let i = 0; i < 4; i++) { const ax = i % 2 === 0, s = i < 2 ? -1 : 1, px = x + (ax ? g.rng.range(-3, 3) : s * r * 0.55), pz = z + (ax ? s * r * 0.55 : g.rng.range(-3, 3)), l = g.rng.range(1.4, 2.8); if (clear(g, px, pz, l)) g.stand('ruin_wall', px, pz, ax ? l : 0.35, ax ? 0.35 : l, g.rng.range(1, 2.8)); }
  for (let i = 0; i < 5; i++) { const px = x + g.rng.range(-r, r) * 0.8, pz = z + g.rng.range(-r, r) * 0.8; if (hyp(px - x, pz - z) > 3.4 && clear(g, px, pz, 0.7)) g.stand('ruin_block', px, pz, g.rng.range(0.4, 0.9), g.rng.range(0.4, 0.9), g.rng.range(0.4, 1)); }
}
/** 营地：帐篷、货车、灯柱、水井、围栏、旌旗 */
export function camp(g: Gen, x: number, z: number, r: number, raider = false) {
  const a0 = g.rng.next() * TAU, at = (a: number, d: number): [number, number] => [x + Math.sin(a0 + a) * d, z + Math.cos(a0 + a) * d], put = (m: string, a: number, d: number, hx: number, hz: number, h: number, walk = false) => { const [px, pz] = at(a, d); if (clear(g, px, pz, Math.max(hx, hz) * 0.8)) g.stand(m, px, pz, hx, hz, h, { walk }); };
  for (let i = 0; i < (raider ? 2 : 3); i++) put('tent', i * 1.25, r * 0.8, 1.7, 1.7, 2.6); put('cart', 4.2, r * 0.72, 1.4, 0.9, 1.4, true); put('banner', 5.1, r * 0.85, 0.12, 0.12, 4.5);
  for (let i = 0; i < 4; i++) put('lantern_post', 0.6 + i * TAU / 4, r * 0.92, 0.16, 0.16, 3.2); if (!raider) put('well', 3.4, r * 0.5, 0.9, 0.9, 1.1);
  for (let i = 0; i < 10; i++) { const [px, pz] = at(i / 10 * TAU + 0.3, r + 0.8); if (clear(g, px, pz, 1.4) && Math.abs(g.height(px, pz) - g.height(x, z)) < 0.8) { const ax = Math.abs(px - x) < Math.abs(pz - z); g.stand('fence', px, pz, ax ? 1.5 : 0.12, ax ? 0.12 : 1.5, 1, { walk: false }); } }
}
/** 竞技场：外圈巨柱 */
export function arena(g: Gen, x: number, z: number, r: number) { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, px = x + Math.sin(a) * (r + 1.4), pz = z + Math.cos(a) * (r + 1.4); if (clear(g, px, pz, 1)) g.stand('boss_pillar', px, pz, 0.95, 0.95, 6 + (i % 3) * 1.6, { walk: false }); } }
/** 四角立柱 + 低石台 */
export function shrine(g: Gen, x: number, z: number, r: number, model = 'pillar') { for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const px = x + a * r * 0.72, pz = z + b * r * 0.72; if (clear(g, px, pz, 0.6)) g.stand(model, px, pz, 0.45, 0.45, 4, { walk: false }); } }
/** 沿主路每隔一段设灯柱 */
export function roadLamps(g: Gen, every = 34, ok?: (x: number, z: number) => boolean) {
  for (const p of g.paths) { let acc = every / 2; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], l = hyp(b.x - a.x, b.z - a.z); if ((acc += l) < every || l < 1) continue; const s = g.rng.chance(0.5) ? 3.1 : -3.1, x = b.x + (b.z - a.z) / l * s, z = b.z - (b.x - a.x) / l * s; if ((ok && !ok(x, z)) || g.rd[g.idx(x, z)] < 2.4 || g.pois.some(q => hyp(q.x - x, q.z - z) < q.r + 1) || g.solids.some(q => Math.abs(q.x - x) < q.hx + 1 && Math.abs(q.z - z) < q.hz + 1)) continue; const w = g.def.terrain.water; if (g.height(x, z) <= VOID_Y + 1 || (w !== null && g.height(x, z) < w + 0.3)) continue; acc = 0; g.stand('lantern_post', x, z, 0.16, 0.16, 3.2, { walk: false }); } }
}
