// 铁皮老虎：灯数就是机会，没有暗扣。跑法：node --test tools/tiger.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { NIGHTS, NIGHT_NAME, NIGHT_COLOR } from '../src/data/special.js';
import { TIGER } from '../src/data/tune/special.js';
import { setup, chew, spit, coinOf, chance } from '../src/game/tigerOdds.js';

const sum = (a) => a.reduce((x, y) => x + y, 0), KINDS = Object.keys(NIGHTS), look = (t) => t.map(({ i, lamps, gold, n }) => ({ i, lamps, gold, n }));
/** 一直喂到睡着，每顿之前记下亮几盏 */
const feed = (t, again) => { const log = []; while (!t.asleep) { const n = t.n, r = chew(t); log.push({ n, r, again: false }); if (again && r.hit && !r.gold && !t.asleep) { const m = t.n; log.push({ n: m, r: chew(t, true), again: true }); } } return log; };

test('三种夜晚八只老虎的灯数', () => {
  for (const k of KINDS) for (let s = 1; s < 300; s++) { const t = setup(k, s); assert.equal(t.length, 8); assert.deepEqual(t.map((x) => x.n).sort(), NIGHTS[k].slice().sort()); for (const x of t) { assert.equal(sum(x.lamps), x.n); assert.equal(x.lamps[x.gold], 1); assert.equal(x.lamps.length, 10); assert.equal(chance(x), x.n / 10); } }
  assert.ok(sum(NIGHTS.gen) > sum(NIGHTS.nor) && sum(NIGHTS.nor) > sum(NIGHTS.tight)); for (const k of KINDS) assert.ok(NIGHT_NAME[k].every(Boolean) && NIGHT_COLOR[k]);
});
test('十万顿：命中率等于灯数，差不到半个百分点；停在金灯总是一成', () => {
  const by = {}; let n = 0, gold = 0; for (let s = 1; n < 420000; s++) for (const t of setup(KINDS[s % 3], s * 7919)) for (const { n: on, r, again } of feed(t, s % 2)) { const b = (by[`${on}${again ? '再嚼' : ''}`] ||= { n: 0, hit: 0, on }); b.n++; b.hit += r.hit; n++; gold += r.gold; }
  for (const [k, b] of Object.entries(by)) { if (b.n < 40000) { assert.ok(Math.abs(b.hit / b.n - b.on / 10) < .012, `${k} 盏 ${b.hit / b.n}`); continue; } assert.ok(Math.abs(b.hit / b.n - b.on / 10) < .005, `${k} 盏 ${(b.hit / b.n * 100).toFixed(2)}%`); }
  assert.ok(Math.abs(gold / n - .1) < .003, `金灯 ${gold / n}`); assert.ok(['8', '6', '4', '2'].every((k) => by[k].n >= 40000), JSON.stringify(by));
});
test('八盏那一档单独喂满十万顿', () => { let n = 0, hit = 0; for (let s = 1; n < 100000; s++) for (const t of setup('gen', s)) if (t.n === 8) { n++; hit += chew(t).hit; } assert.ok(Math.abs(hit / n - .8) < .005, `${(hit / n * 100).toFixed(2)}%`); });
test('每顿熄两盏，金灯最后灭；一只最多 4 / 3 / 2 顿；睡着以后什么都不发生', () => {
  for (let s = 1; s < 1500; s++) for (const t of setup(KINDS[s % 3], s)) {
    const on = t.n; let meals = 0; while (!t.asleep) { const g = t.gold, r = chew(t); meals++; assert.equal(r.out.length, TIGER.dim); if (r.out.includes(g)) assert.ok(t.asleep, '金灯灭了还没睡'); assert.equal(new Set(r.out).size, 2); assert.equal(sum(t.lamps), t.n); }
    assert.equal(meals, on / TIGER.dim); assert.equal(t.fed, meals); assert.deepEqual(chew(t), { stop: 0, hit: false, gold: false, mult: 0, out: [] }); assert.equal(t.fed, meals);
  }
});
test('倍数：普通灯两倍，再嚼中了六倍，金灯六倍，没中零倍；再嚼按剩下的灯，不算新的一顿', () => {
  const seen = new Set(); for (let s = 1; s < 4000; s++) { const t = setup('nor', s)[s % 8]; const r = chew(t); assert.equal(r.mult, !r.hit ? 0 : r.gold ? TIGER.big : TIGER.win); seen.add(r.mult); if (r.mult === 2) { const n = t.n, fed = t.fed, q = chew(t, true); assert.equal(q.mult, q.hit ? TIGER.big : 0); assert.equal(t.n, n - 2); assert.equal(t.fed, fed); seen.add('再' + q.mult); } }
  assert.deepEqual([...seen].map(String).sort(), ['0', '2', '6', '再0', '再6'].sort());
});
test('第一次来：一号位八盏；第一顿一定中普通灯，而且只这一次', () => {
  let miss = 0; for (let s = 1; s < 1200; s++) {
    const t = setup('nor', s, true); assert.equal(t[1].n, 8); const a = s % 8, r = chew(t[a]); assert.equal(r.mult, TIGER.win, '第一顿'); assert.equal(r.gold, false);
    miss += !chew(t[(a + 1) % 8]).hit; const again = setup('nor', s, true); assert.equal(chew(again[(a + 3) % 8]).hit, true, '先喂哪只都一样');
  } assert.ok(miss > 200, `第二顿起是真随机，没中 ${miss} 次`); let lost = 0; for (let s = 1; s < 400; s++) lost += !chew(setup('nor', s, false)[1]).hit; assert.ok(lost > 40, '以后再来没有这份照顾');
});
test('同种子同结果；先喂哪只不影响别的', () => {
  for (let s = 1; s < 200; s++) { const a = setup('gen', s), b = setup('gen', s); assert.deepEqual(look(a), look(b)); const ra = a.map((t) => feed(t).map((x) => x.r)), rb = b.slice().reverse().map((t) => feed(t).map((x) => x.r)).reverse(); assert.deepEqual(ra, rb); }
  assert.notDeepEqual(look(setup('gen', 1)), look(setup('gen', 2)));
});
test('吐出来的币加起来，一分不多一分不少', () => {
  for (const bites of [1, 2, 3]) for (const mult of [TIGER.win, TIGER.big]) for (let v = 1; v < 9000; v += 37) { const s = spit(bites, v, mult); assert.equal(s.n, 8 * bites * mult / 2); let t = 0; for (let i = 0; i < s.n; i++) t += coinOf(s, i); assert.equal(t, v * mult); assert.equal(s.total, t); }
  assert.deepEqual(spit(0, 0, 2), { n: 0, total: 0, each: 0, odd: 0 });
});
