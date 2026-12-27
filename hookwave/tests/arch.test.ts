import { describe, expect, it } from 'vitest';
import { REGIONS } from '../src/data/regions';
import { folkOf } from '../src/render/land/parts/harbor-folk';
import { town } from '../src/render/land/parts/harbor-town';
import { homeTown } from '../src/render/land/parts/home-town';
import { orient } from '../src/render/land/parts/kit-build';
import { kit, type Kit } from '../src/render/land/parts/kit-house';
import { boat, kayak } from '../src/render/land/parts/kit-props';
import { STYLE } from '../src/render/land/parts/kit-style';
import { DRAW } from '../src/render/land/parts/landmark';
import { crag } from '../src/render/land/parts/landmark-site';

const mk = (s: keyof typeof STYLE = 'sunny') => kit(STYLE[s], 77);
/** 朝外的三角面积占比：以 mid(x,y,z) 给出的轴心为里 */
const outward = (K: Kit, mid: (y: number, z: number) => [number, number, number]) => {
  const p = K.g.pos, q = K.g.idx; let out = 0, all = 0;
  for (let t = 0; t < q.length; t += 3) {
    const [a, b, c] = [q[t]! * 3, q[t + 1]! * 3, q[t + 2]! * 3], u = [0, 1, 2].map((i) => p[b + i]! - p[a + i]!), v = [0, 1, 2].map((i) => p[c + i]! - p[a + i]!);
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], m = [0, 1, 2].map((i) => (p[a + i]! + p[b + i]! + p[c + i]!) / 3), o = mid(m[1]!, m[2]!);
    const s = Math.hypot(...n); all += s; if (n[0]! * (m[0]! - o[0]) + n[1]! * (m[1]! - o[1]) + n[2]! * (m[2]! - o[2]) > 0) out += s;
  }
  return out / all;
};
// 面朝里的东西照样画得出来：看见的是内壁，还整块落在自己的影子里，光看图很难发现
describe('建筑与地标', () => {
  it('岩柱与皮划艇面朝外', () => {
    const K = mk(); crag(K, [[0, 0, 0], [0, 8, 0], [0, 16, 0]], [5, 4, 4], { rough: 0.05 }); expect(outward(K, (y) => [0, Math.min(y, 14), 0])).toBeGreaterThan(0.97);
    const B = mk(); kayak(B, 0, 0, 0, 0, [1, 0, 0]); expect(outward(B, (_y, z) => [0, 0.2 + (z / 3.4) ** 2 * 0.5, z])).toBeGreaterThan(0.9);
  });
  it('小艇外壳朝外', () => {
    const K = mk(), n0 = K.g.n; boat(K, 0, 0, 0, 0, 6, [1, 0, 0]); const nor = K.g.nor, pos = K.g.pos; let ok = 0, n = 0;
    for (let i = n0; i < n0 + 13 * 13; i++) { const x = pos[i * 3]!; if (Math.abs(x) < 0.4) continue; n++; if (nor[i * 3]! * x > 0) ok++; } expect(n).toBeGreaterThan(40); expect(ok / n).toBeGreaterThan(0.95);
  });
  it('路人站位不随港口朝向变，也都站在岸上', () => {
    for (const r of ['ember', 'neon', 'aurora', 'stacks', 'rustwater', 'voltage', 'skysea', 'sunny'] as const) {
      const at = (a: number) => { const K = mk(r), an = orient(K, [Math.sin(a), Math.cos(a)]), c = { region: { id: r }, q: { level: 'mid' }, def: { seed: 3 } } as unknown as Parameters<typeof town>[1]; return folkOf(K, town(K, c, 36), 36, 5, 10, 2, an); };
      const a = at(0), b = at(1.1); expect(a.length).toBeGreaterThan(8);
      for (const f of a) { expect(Math.abs(f.p[0]), r).toBeLessThan(27); expect(f.p[2], r).toBeLessThan(62); }
      // 特色玩法里的人是写死的站位，必须一模一样；其余散客的格子会差一格，只比前几位
      for (let i = 0; i < 3; i++) for (const k of [0, 1, 2] as const) expect(a[i]!.p[k]).toBeCloseTo(b[i]!.p[k], 3);
    }
  });
  it('每座岛的地标与归岛各等级都画得出，没有坏顶点', () => {
    const bad = (K: Kit) => [K.g, K.k, ...K.mov.map((m) => m.K.g)].some((g) => g.pos.some((v) => !Number.isFinite(v)) || g.nor.some((v) => !Number.isFinite(v)));
    for (const rg of Object.values(REGIONS)) for (const d of rg.islands) { if (!d.landmark || !DRAW[d.landmark]) continue; const K = mk(d.kind === 'home' ? 'home' : rg.id); DRAW[d.landmark]!({ K, c: { def: d, q: { level: 'mid' }, region: rg } as never, H: () => 0, y0: 5, shore: 60, rg: rg.id, lv: 3, puffs: [], beams: [] }); expect(K.g.idx.length, d.id).toBeGreaterThan(300); expect(bad(K), d.id).toBe(false); }
    for (let l = 0; l <= 5; l++) { const K = mk('home'); homeTown(K, Object.fromEntries(['market', 'workshop', 'boatyard', 'museum', 'aquarium', 'smokehouse', 'beacon', 'juicebar', 'studio', 'tourpier'].map((n) => ['home_' + n, l]))); expect(bad(K), `lv${l}`).toBe(false); }
  });
});
