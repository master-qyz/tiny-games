/** 浮岛：核心与旧图一致、外圈的岸线山势水口、新落点与道路、老存档搬家 */
import { describe, expect, it, vi } from 'vitest';
import { WORLDS, getNode, mustWorld } from '../src/shared/data';
import { createTerrain, type Terrain } from '../src/shared/terrain';
import { World } from '../src/sim/world';
import { reseat } from '../src/sim/reseat';
import { enc, fogBits } from '../src/client/ui/hud/fog';
import type { GameSave } from '../src/shared/types';
import SHOTS from './fixtures/core.json';
import { poiLine, shoot, type CoreShot } from './core-fixture';
import { boot } from './helpers';
import { reachable } from './walk';

vi.setConfig({ testTimeout: 120000 });
/** 旧图整个保留的三界；其余保留离中心 185 米以内 */
const WHOLE = ['tide', 'sky', 'primal'], KEEP = 185, SEEDS = [11, 90210], memo = new Map<string, Terrain>();
const at = (id: string, s: number) => { const k = id + s; let t = memo.get(k); if (!t) memo.set(k, t = createTerrain(mustWorld(id), s)); return t; };
const ring = (n: number, f: (sx: number, cz: number) => void) => { for (let i = 0; i < n; i++) f(Math.sin(i / n * Math.PI * 2), Math.cos(i / n * Math.PI * 2)); };
const land = (t: Terrain, x: number, z: number) => t.height(x, z) > t.void!;
/** 离虚空多少米（量到 m 为止） */
const edge = (t: Terrain, x: number, z: number, m: number) => { for (let q = 1; q <= m; q++) { let v = false; ring(24, (a, b) => { v ||= !land(t, x + a * q, z + b * q); }); if (v) return q; } return m + 1; };

/** 半径 r 的圈上高差 */
const relief = (t: Terrain, x: number, z: number, r: number) => { let lo = 1e9, hi = -1e9; ring(16, (a, b) => { const h = t.height(x + a * r, z + b * r); lo = Math.min(lo, h); hi = Math.max(hi, h); }); return hi - lo; };

describe('岛的核心与旧图一致', () => {
  it.each(SHOTS as CoreShot[])('$w $s：旧图逐项对得上扩岛之前的版本', shot => {
    const c = at(shot.w, shot.s).core!, now = shoot(mustWorld(shot.w), shot.s, c), H = (s: string) => { const b = Buffer.from(s, 'base64'); return Array.from({ length: b.length / 2 }, (_, i) => b.readInt16LE(i * 2)); }, a = H(shot.h), b = H(now.h);
    expect(a.length).toBe(420); expect(Math.max(...a.map((v, i) => Math.abs(v - b[i]))), '高度（半厘米）').toBeLessThanOrEqual(1); expect(now.b).toBe(shot.b); expect(now.p).toBe(shot.p); expect(now.n).toBe(shot.n); expect(Math.abs(now.q - shot.q)).toBeLessThanOrEqual(1);
  });
  for (const d of WORLDS) it(`${d.name}：新图的核心就是旧图`, () => {
    for (const s of [...SEEDS, 2024]) {
      const t = at(d.id, s), c = t.core!, whole = WHOLE.includes(d.id), H = c.half - 1, W = t.water ?? -1e9; let dh = 0, db = 0, n = 0;
      for (let x = -H; x <= H; x++) for (let z = -H; z <= H; z++) { const h = c.height(x, z); if (whole ? (c.void !== null ? h <= c.void : h < W - 0.6) : Math.hypot(x, z) > KEEP) continue; n++; dh = Math.max(dh, Math.abs(t.height(x, z) - h)); if (t.biome(x, z) !== c.biome(x, z)) db++; }   // 沧溟、太初的深水：往外岛修的堤要垫高海床
      expect(n).toBeGreaterThan(35000); expect(dh, `${s} 高度差`).toBeLessThan(0.01); expect(db, `${s} 群系`).toBe(0);
      expect(t.pois.slice(0, c.pois.length).map(poiLine)).toEqual(c.pois.map(poiLine)); expect(t.solids.length).toBeGreaterThan(c.solids.length);
      c.solids.forEach((o, i) => { const q = t.solids[i]; expect([q.model, q.x, q.z, q.hx, q.hz, q.seed]).toEqual([o.model, o.x, o.z, o.hx, o.hz, o.seed]); if (whole ? land(t, o.x, o.z) && (c.void === null || c.height(o.x, o.z) > c.void) && c.height(o.x, o.z) > W : Math.hypot(o.x, o.z) < KEEP - 8) expect(Math.abs(q.y0 - o.y0), `${s} ${o.model}@${o.x},${o.z}`).toBeLessThan(0.01); });
    }
  });
  it('过渡带里的旧落点：脚下平整、不挨着岛缘', () => {
    for (const d of WORLDS) for (const s of SEEDS) { const t = at(d.id, s); for (const p of t.pois.slice(0, t.core!.pois.length)) { const r = Math.min(p.r, 6) * 0.7; expect(relief(t, p.x, p.z, r), `${d.id} ${s} ${poiLine(p)}`).toBeLessThan(Math.max(1.6, relief(t.core!, p.x, p.z, r) + 0.3)); if (d.id !== 'sky') expect(edge(t, p.x, p.z, 10), `${d.id} ${s} ${poiLine(p)}`).toBeGreaterThan(10); } }
  });
});

for (const d of WORLDS) describe(`${d.name}的浮岛`, () => {
  it('四面悬空、轮廓不圆不方、岸边没有墙', () => {
    for (const s of SEEDS) {
      const t = at(d.id, s), H = t.half; expect(t.void).not.toBeNull(); for (let u = -H; u <= H; u += 2) for (const [x, z] of [[u, -H + 1], [u, H - 1], [-H + 1, u], [H - 1, u]]) expect(land(t, x, z)).toBe(false);
      // 岸线的约定：走向 (dx,dz) 时朝外为 (dz,-dx)，洞也一样；首项最大。只有天浮的桥头处两侧都是实地
      let good = 0, back = 0, all = 0; for (const q of t.shores!) for (let i = 0; i < q.pts.length; i += 3) { const j = (i + 3) % q.pts.length, dx = q.pts[j] - q.pts[i], dz = q.pts[j + 1] - q.pts[i + 1], l = Math.hypot(dx, dz), mx = q.pts[i] + dx / 2, mz = q.pts[i + 1] + dz / 2; expect(l).toBeLessThan(9); all++; const o = land(t, mx + dz / l * 3, mz - dx / l * 3), n = land(t, mx - dz / l * 3, mz + dx / l * 3); if (n && !o) good++; if (o && !n) back++; } expect(back, '朝里的岸线段').toBe(0); expect(good / all, '岸线朝向').toBeGreaterThan(d.id === 'sky' ? 0.9 : 0.99); expect(t.shores![0].r).toBe(Math.max(...t.shores!.map(q => q.r)));
      const sh = t.shores!; expect(sh.length).toBeGreaterThan(0); for (const q of sh) { expect(q.pts.length % 3).toBe(0); expect(q.pts.length).toBeGreaterThan(18); } if (d.id === 'sky') { expect(sh.filter(q => !q.hole).length).toBeGreaterThan(16); expect(t.isles!.length).toBeGreaterThan(25); continue; }
      const p = sh[0].pts, R: number[] = []; let rise = 0, n = 0; expect(sh[0].r).toBeGreaterThan(330); for (let i = 0; i < p.length; i += 3) { const x = p[i], z = p[i + 1], r = Math.hypot(x, z); R.push(r); const y = t.height(x * (r - 26) / r, z * (r - 26) / r); if (y > t.void!) { rise += p[i + 2] - y; n++; } }
      expect(Math.max(...R) / Math.min(...R)).toBeGreaterThan(1.12); expect(rise / n, '岸边比往里 26 米处高').toBeLessThan(3); const mean = R.reduce((a, b) => a + b) / R.length, rough = Math.sqrt(R.reduce((a, b) => a + (b - mean) ** 2, 0) / R.length) / mean; expect(rough).toBeGreaterThan(0.025);
      let far = 0; ring(8, (a, b) => { if (land(t, a * 0.93 * H * 1.35, b * 0.93 * H * 1.35)) far++; }); expect(far, '四角该是空的').toBe(0);
    }
  });
  it('大出一倍不止；新旧落点全都走得到；新点位数目得当、编号接在旧的后面', () => {
    for (const s of SEEDS) {
      const t = at(d.id, s), c = t.core!, sp = t.pois.find(p => p.kind === 'spawn')!, r = reachable(t, sp), r0 = reachable(c, c.pois.find(p => p.kind === 'spawn')!), add = t.pois.slice(c.pois.length), of = (k: string) => add.filter(p => p.kind === k); expect(r.cells / r0.cells, `${s} 可走面积`).toBeGreaterThan(1.95);
      expect(t.pois.filter(p => !r.near(p, Math.max(3, p.r))).map(p => `${s}:${poiLine(p)}`)).toEqual([]);
      const ways = of('way'); expect(ways.length).toBeGreaterThanOrEqual(4); expect(ways.length).toBeLessThanOrEqual(6); expect(ways.map(p => p.id)).toEqual(ways.map((_, i) => 'way' + i)); expect(ways.every(p => typeof p.data?.name === 'string')).toBe(true); expect(Math.hypot(ways[0].x - sp.x, ways[0].z - sp.z)).toBeLessThan(22); for (const p of ways) { expect(relief(t, p.x, p.z, 1.5), `${s} ${p.id}`).toBeLessThan(0.4); for (const o of t.solids) if (!o.decor) expect(Math.abs(o.x - p.x) < o.hx + 1.2 && Math.abs(o.z - p.z) < o.hz + 1.2 && o.y0 < p.y + 2, `${s} ${p.id} 压着 ${o.model}`).toBe(false); }
      const old = (k: string) => c.pois.filter(p => p.kind === k).length; for (const [k, a, b] of [['ruin', 3, 5], ['raider', 1, 3], ['chest', 8, 16], ['lock', 3, 5]] as const) { expect(of(k).length, k).toBeGreaterThanOrEqual(a); expect(of(k).length, k).toBeLessThanOrEqual(b); expect(of(k).length, k).toBeLessThanOrEqual(Math.max(old(k) * 1.4, 2)); } expect(of('lock').map(p => p.id).sort()).toEqual(d.outer!.filter(n => getNode(n.id)?.kind === 'lock').flatMap(n => Array<string>(n.n).fill(n.id)).sort());
      for (const p of add) { expect(edge(t, p.x, p.z, 7), `${s} ${poiLine(p)} 离岸`).toBeGreaterThan(d.id === 'sky' ? 4 : 7); if (t.water !== null && p.kind !== 'way') expect(p.y, `${s} ${poiLine(p)}`).toBeGreaterThan(t.water); }
    }
  });
  it('主路离岛缘六米以上、不悬空；山间看得见天；外圈有名胜', () => {
    for (const s of SEEDS) {
      const t = at(d.id, s), sp = t.pois.find(p => p.kind === 'spawn')!, near: string[] = []; if (!['sky', 'gear'].includes(d.id)) for (let x = -t.half + 2; x < t.half; x += 2) for (let z = -t.half + 2; z < t.half; z += 2) if (t.biome(x, z) === 'path' && land(t, x, z) && edge(t, x, z, 6) <= 6) near.push(`${x},${z}`); expect(near).toEqual([]);
      const dir = Array.from({ length: 180 }, (_, i) => { const a = i / 90 * Math.PI; let el = -1; for (let q = 6; q < t.half * 1.4; q += 3) { const x = sp.x + Math.sin(a) * q, z = sp.z + Math.cos(a) * q; if (land(t, x, z)) el = Math.max(el, (t.height(x, z) - sp.y - 2.2) / q); } return el < 0.123; }); expect(dir.filter(Boolean).length / 180, `${s} 仰角七度以内见天的方位`).toBeGreaterThan(0.5);
      const S = t.sites!; expect(S.length).toBeGreaterThanOrEqual(4); expect(new Set(S.map(q => q.name)).size).toBe(S.length); for (const q of S) expect(land(t, q.x, q.z), q.name).toBe(true);
      // 山坐在岛里：峰顶离岸 34 米以上，走得上去（峰顶落点已在可达性里查过）
      if (d.id !== 'tide' && d.id !== 'sky') for (const q of S.filter(q => q.kind === 'peak' || q.kind === 'crater')) expect(edge(t, q.x, q.z, 34), q.name).toBeGreaterThan(34);
    }
  });
  it('外圈没有孤针：不会从平地上冒出一脚宽、几米高的尖刺', () => {
    for (const s of SEEDS) { const t = at(d.id, s), bad: string[] = []; for (let x = -t.half + 2; x < t.half - 2; x++) for (let z = -t.half + 2; z < t.half - 2; z++) {
      const h = t.height(x, z); if (h <= t.void! || Math.hypot(x, z) < t.core!.half) continue; let m = -1e9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) m = Math.max(m, t.height(x + a, z + b)); if (m > t.void! && h - m > 1) bad.push(`${x},${z} 高出 ${(h - m).toFixed(1)}`); }
      expect(bad, `${s}`).toEqual([]); }
  });
  it('水不悬在虚空上方：岸边有水处都有瀑布口', () => {
    for (const s of SEEDS) {
      const t = at(d.id, s), F = t.falls!; for (const f of F) { expect(f.w).toBeGreaterThan(3); expect(f.w).toBeLessThan(40); if (!f.lava) expect(f.y).toBe(t.water); expect(land(t, f.x - Math.sin(f.dir) * 4, f.z - Math.cos(f.dir) * 4), `${s} 瀑布口里侧 ${f.x},${f.z}`).toBe(true); expect(land(t, f.x + Math.sin(f.dir) * 5, f.z + Math.cos(f.dir) * 5), `${s} 瀑布口外侧 ${f.x},${f.z}`).toBe(false); }
      if (t.water === null) { expect(F.every(f => f.lava)).toBe(true); if (d.id === 'ember') expect(F.length).toBeGreaterThan(0); continue; } expect(F.length).toBeGreaterThan(0); for (const q of t.shores!) if (!q.hole) for (let i = 0; i < q.pts.length; i += 3) if (q.pts[i + 2] < t.water - 0.8) expect(F.some(f => Math.hypot(f.x - q.pts[i], f.z - q.pts[i + 1]) < f.w / 2 + 5), `${s} ${q.pts[i]},${q.pts[i + 1]}`).toBe(true);
    }
  });
});

describe('老存档搬上浮岛', () => {
  const save = () => boot(1, 3).game.save as GameSave, home = (x: number, z: number, y: number) => [[0, 0, 0], [2, 0, 0], [0, 3, 0], [2, 0, 2]].map(([a, b, c], i) => ({ d: 'floor_wood', p: [x + a, y + b, z + c, 0], o: 'p0', h: 100, data: { uid: `u${x}_${i}` } }));
  it('核心里的家园一厘米不动；旧山坡上的随地面整片落下来，不散架、不入土；只做一次', () => {
    const s = save(), w = new World(boot(1, 3).game, 'verdant', mustWorld('verdant'), 7), t = w.terrain, c = t.core!; let hill: [number, number] = [0, 0], drop = 0; for (let a = 0; a < 6.28; a += 0.05) for (let r = 215; r < 235; r += 5) { const x = Math.round(Math.sin(a) * r), z = Math.round(Math.cos(a) * r); if (Math.max(Math.abs(x), Math.abs(z)) < 245 && c.height(x, z) - t.height(x, z) > drop && t.height(x, z) > 1) { drop = c.height(x, z) - t.height(x, z); hill = [x, z]; } } expect(drop).toBeGreaterThan(6);
    const [hx, hz] = hill, Y = c.height(hx, hz), a = home(20, 24, 3), b = home(hx, hz, Y); s.worldState = { 'verdant:build': [...a, ...b], 'verdant:farm': [[30.5, 3, 30.5, 'p0', 0, 0, 0, 1], [hx + 9.5, c.height(hx + 9.5, hz), hz, 'p0', 0, 0, 0, 1]] }; Object.assign(s.players.p0, { world: 'verdant', x: hx + 1, z: hz, y: Y + 1, bed: [hx, Y + 0.5, hz], bedWorld: 'verdant' });
    const was = structuredClone({ a, b }); reseat(w, s); expect(a).toEqual(was.a); const dy = b[0].p[1] - was.b[0].p[1]; expect(dy).toBeLessThan(-3); b.forEach((q, i) => { expect(q.p[1] - was.b[i].p[1]).toBeCloseTo(dy, 6); expect(q.p[1]).toBeGreaterThan(t.height(q.p[0], q.p[2]) - (c.height(q.p[0], q.p[2]) - was.b[i].p[1]) - 0.01); });
    const f = s.worldState['verdant:farm'] as number[][]; expect(f[0][1]).toBe(3); expect(f[1][1]).toBeCloseTo(t.height(hx + 9.5, hz), 3); expect(s.players.p0.y - Y - 1).toBeCloseTo(dy, 6); expect(s.players.p0.bed![1] - Y - 0.5).toBeCloseTo(dy, 6);
    const once = structuredClone(s); reseat(w, s); expect(s).toEqual(once);
  });
  it('扩岛之前探过的地图不重新蒙上迷雾，位置也不走样', () => {
    for (const id of ['verdant', 'tide', 'sky', 'primal']) {
      const t = at(id, 11), c = t.core!, m = Math.ceil(c.size / 16), old = new Uint8Array(m * m), spot: [number, number][] = [[-c.half + 9, -c.half + 9], [3, 5], [100, -37], [c.half - 21, 60]]; for (const [x, z] of spot) old[Math.floor((z + c.half) / 16) * m + Math.floor((x + c.half) / 16)] = 1;
      const now = fogBits(enc(old), t), n = Math.ceil(t.size / 16); expect(now.length).toBe(n * n); expect(now.reduce((a, v) => a + v, 0)).toBe(spot.length);
      now.forEach((v, i) => { if (v) { const x = (i % n + 0.5) * 16 - t.half, z = (Math.floor(i / n) + 0.5) * 16 - t.half; expect(spot.some(q => Math.abs(q[0] - x) <= 16 && Math.abs(q[1] - z) <= 16), `${id} ${x},${z}`).toBe(true); } }); expect(fogBits(enc(now), t)).toEqual(now); expect(fogBits(undefined, t).some(Boolean)).toBe(false);
    }
  });
});
