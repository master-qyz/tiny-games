// 真跑六条路，按碰撞的双方记账。另在车头进路口那一帧，沿横街量一遍能不能过去。
import test from 'node:test';
import assert from 'node:assert/strict';
import { roadlab } from './bots/roadlab.mjs';
import { fileURLToPath } from 'node:url';
const lab = await roadlab(fileURLToPath(new URL('..', import.meta.url)));
function open(E, z) {
  const w = E.track.half(z.s), v = E.van;
  for (let x = -w + v.hw; x < w - v.hw; x += .05) {
    if (E.solid.A.every(a => {
      const h = a.hull;
      if (a === v || a.gone || a.soft || h.y0>=2.1 || Math.abs(h.s - z.s) > h.es + v.hl || Math.abs(h.x - x) >= h.ex + v.hw) return true;
      return a.zone === z && z.kind === 'donut' && Math.abs(x - a.x) < 1.85 - v.hw;
    })) return true;
  }
  return false;
}
test('六条路各二十趟，横穿路口留得下车，不和民车自己撞翻', async () => {
  let seen = 0, crashed = 0, blocked = 0, checked = 0, late = 0;
  for (let bank = 0; bank < 6; bank++) {
    const row = { n: 0, meet: 0, hit: 0, blocked: 0, late: 0, missed:0, big: {}, kinds: {} };
    for (let i = 1; i <= 20; i++) {
      const seenZ = new Map(), hits = new Set(), up = { engine: 1 + bank, tires: bank, armor: 2 + bank, cargo: 2 + bank, nitro: bank };
      const run = await lab.trip({ bank, wins: i, up, skill: 'normal', seed: i * 71, items: false, wrap(V) {
        const E = V.cur, T = E.traffic, S = E.solid, add = T._crosser.bind(T), pair = S._cars.bind(S); row.route = E.route.key;
        T._crosser = z => { add(z); if (!z.bus) return; const kind = z.kind || 'bus'; row.kinds[kind] = (row.kinds[kind] || 0) + 1; row.n++; seenZ.set(z, E.t); };
        S._cars = (a,b,v,h) => {
          const c = a.cross ? a : b, o = a.cross ? b : a, z = c.zone, clean = z && !o.cross && !o.hit && !c.hit && !o.daze && !o.pile && !z.hit && !z.scattered;
          pair(a,b,v,h); if (clean && (o.wreck || c.wreck)) hits.add(z);
        };
      }, each(E) {
        for (const [z,t] of seenZ) if (z.s - E.van.s < E.van.hl + 1.2) {
          seenZ.delete(z); if (E.over) continue; row.meet++;
          if (E.t - t < 3) row.late++;
          if (!E.say.log.some(a=>a[2]===z.title)) row.missed++;
          if (!open(E,z)) { row.blocked++; console.log('堵',bank,i,z.kind,E.van.v,E.solid.A.filter(c=>Math.abs(c.s-z.s)<7).map(c=>[c.type,c.mode,c.s-z.s,c.x,c.hull.ex])); }
        }
      } });
      assert.ok(run.done); row.hit += hits.size; row.big[run.scene] = (row.big[run.scene] || 0) + 1;
    }
    console.log(JSON.stringify(row)); assert.ok(row.hit <= row.n*.01); assert.equal(row.missed,0); seen += row.n; crashed += row.hit; blocked += row.blocked; checked += row.meet; late += row.late;
  }
  console.log({seen, crashed, checked, blocked, late}); assert.ok(checked > 0); assert.ok(crashed <= .01 * seen); assert.equal(blocked,0); assert.equal(late,0);
});
