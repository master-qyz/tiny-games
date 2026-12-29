// 风声（src/escape/wind.js）：搬得越多越高、只看这一家、封顶、给的钱跟着级数走、为什么都说得清；还有撤离的底数前后对得上。
//   node tools/wind.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from '../src/game/fresh.js';
import { GEAR, ON_VAN } from '../src/data/gear.js';
import { ESCAPE, WIND, CHASER, BEAT, SQUAD } from '../src/data/tune.js';
import { slump, windOf, WIND_NAME, CALM } from '../src/escape/wind.js';

const save = (wins, van = 0, place = 'corner') => { const d = fresh(); d.places[place] = { ...(d.places[place] || {}), wins, runs: wins }; for (const id of ON_VAN) d.gear[id] = Math.round(GEAR[id].max * van); return d; };

test('没搬过、车没改：一级都没有，也没有话说', () => { const w = windOf(save(0), 'corner'); assert.equal(w.lv, 0); assert.equal(w.pay, 0); assert.equal(w.k, 0); assert.deepEqual(w.why, []); });
test('搬过一次就有动静，越搬越高，最多五级', () => {
  let last = 0; for (let n = 1; n < 40; n++) { const w = windOf(save(n, .5), 'corner'); assert.ok(w.lv >= 1 && w.lv <= WIND.max, `${n} 次 ${w.lv} 级`); assert.ok(w.k >= last, `${n} 次的热度反而低了`); last = w.k; }
  assert.equal(windOf(save(60, 1), 'corner', { stars: 5, stars0: 1 }).lv, WIND.max);
});
test('只看去的这一家：别家搬得再勤也不算', () => { const d = save(20); assert.equal(windOf(d, 'savings').lv, 0); assert.ok(windOf(d, 'corner').lv >= 3); });
test('车改得越猛、星惹得越多越高', () => { assert.ok(windOf(save(2, 1), 'corner').k > windOf(save(2), 'corner').k); assert.ok(windOf(save(2), 'corner', { stars: 4, stars0: 1 }).lv > windOf(save(2), 'corner', { stars: 1, stars0: 1 }).lv); });
test('多给的钱跟着级数走，有级数就说得出为什么', () => { for (const n of [1, 4, 12]) for (const v of [0, .6, 1]) { const w = windOf(save(n, v), 'corner'); assert.ok(Math.abs(w.pay - w.lv * WIND.pay) < 1e-9); assert.ok(w.why.length && w.why.every((x) => x.id && x.text)); assert.ok(w.name && w.tip && w.max === WIND.max); } });
test('每一级都有名字，没风声的单子是空的', () => { assert.equal(WIND_NAME.length, WIND.max + 1); assert.equal(CALM.lv + CALM.pay + CALM.k, 0); });
test('连着失手风声往下掉：头一次松一点，连输两次以后掉得更快，得手一次照旧', () => {
  const lost = (n, tail = []) => { const d = save(8, .6); d.stat.pay = [[1, 0, 1, 9000, 90, .8], ...Array.from({ length: n }, () => [1, 0, 1, 5000, 60, 0]), ...tail]; return d; }, K = [0, 1, 2, 3, 6].map((n) => windOf(lost(n), 'corner')), drop = (i) => K[i].k - K[i + 1].k;
  assert.deepEqual([0, 1, 2, 3, 6].map((n) => slump(lost(n))), [0, 1, 2, 3, 6]); assert.ok(drop(0) > 0, '失手一次就松一点'); assert.ok(drop(1) > drop(0) * 1.5, `第二次要松得更多：${drop(0).toFixed(2)} → ${drop(1).toFixed(2)}`); assert.ok(K[2].lv < K[0].lv, '连输两次至少降一级'); assert.ok(K[4].k >= 0 && K[4].k <= K[3].k);
  assert.ok(!K[1].why.some((x) => x.id === 'cool')); assert.equal(K[2].why[0].id, 'cool'); assert.ok(K.every((w) => w.why.length <= 2)); assert.equal(windOf(lost(3, [[1, 0, 1, 9000, 90, .7]]), 'corner').k, K[0].k, '得手一次就回到原样');
  const old = save(3); old.stat.pay = [[1, 0, 1, 9000, 90], [1, 0, 1, 100, 90]]; assert.equal(slump(old), 0, '老存档没有手气那一格，不当失手'); assert.equal(windOf({ ...lost(3), places: {} }, 'corner').lv, windOf({ ...lost(3), places: {} }, 'savings').lv);
});
test('地点没登记过也不出错', () => { const d = fresh(); assert.equal(windOf(d, 'nowhere').lv, 0); });
test('底数顺着来：六家都有伤害倍率，热度越高事情越密、警车歇得越短', () => {
  assert.equal(ESCAPE.hurt.length, 6); assert.ok(ESCAPE.hurt.every((x) => x > 1)); assert.ok(BEAT.plan[1] < BEAT.plan[0] && BEAT.plan[0] < 6 && BEAT.live < 6); assert.ok(SQUAD.gap[1] < SQUAD.gap[0]); assert.ok(CHASER.near < CHASER.lost && CHASER.back < CHASER.near); assert.ok(CHASER.floor >= 1 && CHASER.cap >= 4);
});
