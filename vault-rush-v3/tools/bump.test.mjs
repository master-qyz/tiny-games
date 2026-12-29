// 撞上东西：碰撞盒要说清撞的是谁、碰在哪；圆的东西没有看不见的方角；拐角帮着让过去；每样家具都登记了怎么响、怎么晃；围栏倒了就不挡路
import test from 'node:test';
import assert from 'node:assert/strict';
import { FURN, MAPS, BANKS, Grid, world } from './map/audit.mjs';
import { NOOKS } from '../src/data/nooks.js';
import { BUMP, BUMPMAT, BUMPED, BUMPCUT, BUMPTRIM } from '../src/data/tune.js';
import { DECO, SPOT } from '../src/heist/plan.js';

const room = () => { const G = new Grid({ rows: [',,V,,', ',,@,,', '##.##', '#...#', '#...#', '#...#', '#...#', '#####'] }), x = G.X(2), z = G.Z(5); return { G, x, z, s: G.solidBox(x - 0.5, z - 0.5, x + 0.5, z + 0.5, { tag: 'prop', id: 'table', h: 0.8 }) }; };

test('撞的是谁、碰在哪一面哪一点；没撞着就清干净', () => {
  const { G, x, z, s } = room(), p = { x: x + 0.1, z: z - 0.8 }; assert.ok(G.resolve(p, 0.4) > 0); assert.equal(G.hitObj, s); assert.equal(G.hitTag, 'prop'); assert.deepEqual([G.nx, G.nz], [0, -1]);
  assert.ok(Math.abs(G.hitX - x - 0.1) < 1e-9 && Math.abs(G.hitZ - (z - 0.5)) < 1e-9); assert.ok(Math.abs(p.z - (z - 0.9)) < 1e-9);
  assert.equal(G.resolve({ x, z: z - 2 }, 0.4), 0); assert.equal(G.hitObj, null); assert.equal(G.hitTag, null);
});
test('圆角：斜着擦过圆桌的角不再碰上看不见的方角，正面照旧挡住', () => {
  const { G, x, z, s } = room(), d = 0.5 + 0.4 * Math.SQRT1_2 - 0.06, at = () => ({ x: x + d, z: z + d }); assert.ok(G.resolve(at(), 0.4) > 0); s.c = 0.45; assert.equal(G.resolve(at(), 0.4), 0); const p = { x, z: z - 0.8 }; assert.ok(G.resolve(p, 0.4) > 0); assert.ok(Math.abs(p.z - (z - 0.9)) < 1e-9);
  assert.ok(G.free(x + d, z + d, 0.4)); assert.ok(!G.free(x, z - 0.8, 0.4)); // 只看不动
});
test('让路：顶住离拐角不远，说得出往哪边让；离得远、那头堵着、人往另一头按着，都不动', () => {
  const { G, x, z, s } = room(), o = {}, go = (px, dx, dz) => { const p = { x: x + px, z: z - 0.9 }; return G.round(p, 0.4, dx, dz, 0, -1, s, BUMP.ease.reach, o); };
  const r = go(0.6, 0, 1); assert.ok(r && r.x === 1 && r.z === 0 && r.d > 0.25 && r.d < 0.4); assert.equal(go(-0.7, 0, 1).x, -1); assert.equal(go(0.05, 0, 1), null); assert.equal(go(0.6, -0.8, 0.6), null);
  G.solidBox(x + 0.5, z - 0.5, x + 1.3, z + 0.5, { tag: 'prop', h: 1 }); assert.equal(go(0.6, 0, 1), null);
});
test('每样挡路的东西都写了什么材质、晃多少', () => {
  const miss = [...Object.keys(FURN), ...Object.keys(DECO), ...Object.keys(SPOT).filter((k) => SPOT[k][2])].filter((id) => !BUMPED[id]); // 特殊地点自己搭的大件（门、台子）没列，按“普通家具”走
  assert.deepEqual(miss.filter((id) => !FURN[id]?.mod), []); for (const [id, [m, a]] of Object.entries(BUMPED)) { assert.ok(BUMPMAT[m], id + ' 的材质 ' + m); assert.ok(a >= 0 && a <= 0.35, id + ' 晃得太大'); }
  for (const id in { ...BUMPCUT, ...BUMPTRIM }) { const f = FURN[id] || DECO[id] && { w: DECO[id][0], d: DECO[id][1] } || SPOT[id] && { w: SPOT[id][0], d: SPOT[id][1] } || id === 'nook' && Object.values(NOOKS).filter((k) => k.foot).map((k) => ({ w: k.foot[0], d: k.foot[1] })).sort((p, q) => Math.min(p.w, p.d) - Math.min(q.w, q.d))[0] /* 零碎点位：按最小的那种算 */; assert.ok(f, id + ' 没这样东西'); if (BUMPCUT[id]) assert.ok(BUMPCUT[id] <= Math.min(f.w, f.d) / 2 + 0.01, id + ' 圆过头了'); }
});
test('三档一档比一档重，连着撞越来越轻', () => {
  const [a, b, c] = BUMP.lv; assert.ok(b.flat > a.flat * 1.4 && b.back > a.back * 1.8 && b.lean > a.lean * 1.8 && c.obj > b.obj && b.obj > a.obj); assert.ok(BUMP.tired.every((v, i, l) => !i || v < l[i - 1]) && BUMP.tired.at(-1) > 0.2);
});
test('围栏倒了以后，原来绕着走的地方能直着走过去', () => {
  let n = 0; for (const id of BANKS) {
    const W = world(MAPS[id]), G = W.G || W.grid || W; for (const s of G.solids.filter((q) => q.id === 'rope')) {
      const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2, H = s.x1 - s.x0 > s.z1 - s.z0, a = H ? [x, z - 0.75, x, z + 0.75] : [x - 0.75, z, x + 0.75, z]; assert.ok(!G.los(...a, 0.2), id + ' 的围栏没挡住人'); s.on = false; if (G.los(...a, 0.2)) n++; s.on = true; // 有的贴着柜台、门框，正中那条线本来就走不通
    }
  } assert.ok(n >= 5, '只查到 ' + n + ' 副围栏');
});
