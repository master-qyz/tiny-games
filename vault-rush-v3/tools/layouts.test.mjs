// 新图、重进与战书。各图逐副验货和追逐另跑 tools/map/plans.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { banks } from '../src/data/places.js';
import { MAPS } from '../src/data/maps/index.js';
import { flipMap } from '../src/data/maps/flip.js';
import { listPlans, sheet } from '../src/game/layout.js';
import { fresh } from '../src/game/fresh.js';
import { createRun, previewHand } from '../src/game/run.js';
import { blank, seedOf } from '../src/game/night.js';
import { build, compose } from '../src/game/deal.js';
import { writeWar, readWar, warRun } from '../src/game/war.js';
import { BENCH } from '../src/data/tune.js';

for (const { id } of banks()) {
  const all = listPlans(id), base = MAPS[id];
  test(id + ' 翻两次一格不差，每张图有独立墙线，门和闸对得上，货单没缩水', () => {
    assert.equal(all.length, id === 'corner' ? 10 : 8);
    const walls = new Set();
    for (const key of all) {
      const m = sheet(key), seed = 42;
      assert.deepEqual(flipMap(flipMap(m)), m, key); assert.deepEqual(m.rows.map((s) => s.length), Array(m.rows.length).fill(m.rows[0].length));
      if (!key.endsWith('m')) { assert.deepEqual(flipMap(m), sheet(key + 'm')); assert.deepEqual(flipMap(sheet(key, seed)), sheet(key + 'm', seed)); walls.add(m.rows.join()); }
      assert.deepEqual(m.cuts.map((c) => c.id), base.cuts.map((c) => c.id));
      assert.deepEqual(m.rooms.map((r) => [r.id,r.zone,r.w,r.jack]), base.rooms.map((r) => [r.id,r.zone,r.w,r.jack]));
      for (const r of m.rooms) {
        const [x,z,u,v] = r.r;
        for (let i = x; i <= u; i++) for (let j = z; j <= v; j++) assert.ok('.:;'.includes(m.rows[j][i]), key + r.id);
        for (const d of r.doors) assert.ok({ N:d.at[1] === z-1, S:d.at[1] === v+1, E:d.at[0] === u+1, W:d.at[0] === x-1 }[d.side], key + r.id);
      }
      for (const d of [...m.rooms.flatMap((r) => r.doors), ...m.cuts, ...m.windows]) for (let i = 0; i < d.n; i++) {
        const v = d.dir === 'v' || 'EW'.includes(d.side), c = m.rows[d.at[1]+(v ? i : 0)][d.at[0]+(v ? 0 : i)];
        assert.ok('.:;Ow'.includes(c), key + d.id); if (d.kind === 'round') assert.equal(c, 'O');
      }
      const q = build(id, { layout: key, seed }), o = build(id, { seed });
      assert.deepEqual(q.items.map((p) => [p.type,p.n,p.value]), o.items.map((p) => [p.type,p.n,p.value]), key);
      assert.equal(q.total, o.total); assert.deepEqual(compose(base, q).rows, m.rows);
      if (!key.endsWith('m')) for (const seed of [5, 22, 39, 56, 73, 90]) {
        const a = build(id, { layout: key, seed }), b = build(id, { layout: key + 'm', seed });
        for (const list of ['nooks', 'items']) {
          assert.equal(a[list].length, b[list].length, key);
          a[list].forEach((t, i) => {
            const v = b[list][i]; assert.ok(Math.abs(t.cx + v.cx - m.rows[0].length + 1) < .0011 && t.cz === v.cz, key + list + i);
            assert.equal(t.kind ?? t.type, v.kind ?? v.type); assert.deepEqual(t.items, v.items);
          });
        }
      }
    }
    assert.equal(walls.size, all.length / 2);
  });
  test(id + ' 每轮见全，换轮不连号；预看、重进、连环劫和战书都能还原', () => {
    const d = fresh(1729), seq = [], size = all.length / 2; d.story.ch = 6;
    for (let i = 0; i < 12; i++) {
      d.places[id] = { runs: i }; d.night.no = i; d.stat.runs = i + 1;
      const c = blank({ place: id, seed: seedOf(d) }), opt = { force: { tier: 1, relic: null } }, h = previewHand(d, c, opt), run = createRun(d, c, opt);
      const k = h.layout; seq.push(k.split(':')[1]); assert.deepEqual(h, run.hand);
      assert.deepEqual(h, createRun(structuredClone(d), structuredClone(c), opt).hand);
      assert.equal(k, createRun(d, c, { ...opt, chain:true }).hand.layout);
      const code = writeWar(run); assert.ok(code); const war = readWar(code).war, other = fresh(999), { card, opt: o } = warRun(war, other);
      assert.deepEqual(createRun(other, card, o).hand, h);
    }
    console.log(id, seq.join(' ')); for (let i = 0; i < seq.length; i++) {
      if (i) assert.notEqual(seq[i][0], seq[i-1][0]); if (i % size === 0) assert.equal(new Set(seq.slice(i, i+size).map((s) => s[0])).size, Math.min(size, seq.length-i));
    }
  });
}
test('第一单、体检不受调试图号影响，同图不同种子连大厅也会动', () => {
  const d = fresh(0); d.places.corner = { runs: 3 };
  const first = createRun(d, null, { force: { map:'corner:3m' } });
  assert.equal(first.plan.fixed, 'first'); assert.equal(first.hand.layout, undefined);
  assert.equal(createRun(d, blank(BENCH.job), { force: { ...BENCH.job, map:'central:2m' } }).hand.layout, undefined);
  for (const { id } of banks()) for (const key of listPlans(id)) {
    const a = sheet(key, 1), b = sheet(key, 2);
    for (const k of ['loot','props','people','nooks']) assert.notDeepEqual(a[k], b[k], key + k);
  }
});

test('从第一单起连做十二次，中途退回街上再出发只算一次', async () => {
  const { settle } = await import('../src/game/settle.js'), { firstCard } = await import('../src/game/story.js'), d = fresh(1729), seq = [];
  for (let i = 0; i < 12; i++) {
    const card = i ? blank({ place: 'corner', seed: seedOf(d) }) : firstCard(d), a = createRun(d, card);
    a.quit = true; a.how = 'quit'; settle(d, a);
    assert.equal(d.places.corner?.runs || 0, i);
    const b = createRun(d, card); assert.deepEqual(b.hand, a.hand);
    seq.push((b.hand.layout || 'corner:0').split(':')[1]);
    b.how = 'door'; b.escaped = true; b.cargo.push({ type: 'cash', n: 1, value: 500 }); settle(d, b);
    assert.equal(d.places.corner.runs, i + 1);
  }
  assert.equal(seq[0], '0'); console.log('实结', seq.join(' '));
  for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i][0], seq[i - 1][0]);
  for (const i of [0, 5]) assert.equal(new Set(seq.slice(i, i + 5).map((x) => x[0])).size, 5);
});
