// 灯墙和下一步读同一盏灯，头版只数第一次点亮的正灯。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from '../src/game/fresh.js';
import { goal } from '../src/game/goal.js';
import { LAMPS, LAMP_TEN, lampText } from '../src/data/lamps.js';
import { LAMP } from '../src/data/tune.js';
import { placeOf } from '../src/data/places.js';
import { shownLamps, lampCard } from '../src/street/lampbook.js';
import { pickHeadline, words } from '../src/game/news.js';
import { advice } from '../src/game/kit.js';
import { lampRun } from '../src/game/story.js';
import { createRun } from '../src/game/run.js';
import { settle } from '../src/game/settle.js';

function home() {
  const d = fresh(3); d.stat.runs = 80; Object.assign(d.story, { ch: 8, ended: true, home: 80 });
  for (const id in d.street.shops) d.street.shops[id] = 3;
  for (const id of ['casino', 'mansion', 'mint', 'port']) d.special.done[id] = 1;
  return d;
}
test('下一步写出地点、任务，灯墙第一盏跟着走，失败后先试另一家', () => {
  const d = home(), check = () => {
    const { go, text } = goal(d), id = go.key; assert.equal(go.page, 'lamps'); assert.equal(shownLamps(d).find((k) => !d.lamps[k]), id);
    assert.ok(text.includes(placeOf(LAMPS[id].place).name)); assert.ok(text.includes(lampText(id, d.story.lampDim[id]))); return id;
  };
  const first = check(); assert.equal(lampCard(d, first).state, 'go'); d.story.lampDim[first] = 1; d.street.snap = { place: LAMPS[first].place };
  const other = check(); assert.notEqual(LAMPS[other].place, LAMPS[first].place);
  d.lamps[other] = 80; d.street.snap = { place: LAMPS[other].place }; assert.equal(check(), first);
  d.story.lampDim[first] = LAMP.dims; assert.notEqual(check(), first);
  for (const id of LAMP_TEN) if (id !== first) d.lamps[id] = 79;
  assert.equal(check(), first); assert.equal(goal(d).have, 9); d.lamps[first] = 80; assert.ok(LAMPS[check()].extra); assert.equal(goal(d).have, 0);
});
test('每亮三盏登头版，额外灯不抢号外，重跑也不改最初的单号', () => {
  const d = home(); d.street.once.push('lamp');
  for (const id of [...LAMP_TEN, 'mint', 'port']) {
    const no = ++d.stat.runs; d.lamps[id] = no; d.street.show = [{ k: 'lamp', id }];
    const ed = pickHeadline(d, { no, lamp: id, place: LAMPS[id].place, ok: true, kind: 'lamp' }), n = LAMP_TEN.indexOf(id) + 1;
    if (n && !(n % LAMP.issue)) { assert.equal(ed.id, 'lamp'); assert.equal(ed.v.n, n); assert.ok(words(ed).title.includes(String(n))); }
    else assert.ok(ed.id !== 'lamp' || !ed.v.n);
  }
  const r = createRun(d, lampRun(d, 'fly'), {}), old = d.lamps.fly; r.cargo.push({ type: 'cash', value: 2000, n: 1, slots: .5 }); r.escaped = true; r.tally = { hoops: 10 }; r.how = 'door'; d.street.show = [];
  settle(d, r); assert.equal(d.lamps.fly, old); assert.ok(!d.street.show.some((x) => x.k === 'lamp'));
});
test('储备库只提醒跑车少了车位，玩家的口袋保持不变', () => {
  const d = home(), k = d.kit.sets[d.kit.cur]; k.items = ['roadster', 'strap']; const before = structuredClone(k);
  const [hint] = advice(d, k, { kind: 'bank', place: 'reserve', manifest: 'gold' }); assert.match(hint[0], /车位/); assert.match(hint[1], /Roadster/); assert.deepEqual(k, before);
});
test('储备库续站结束，钱够才提醒广场揭幕，没买也照常开大活', () => {
  const d = home(); Object.assign(d.story, { ch: 6, ended: false }); d.gear.gloves = 1; d.places.reserve = { runs: 5, wins: 5 }; d.street.plaza.lamp = 1;
  for (const k of ['bank', 'tier2', 'tier3', 'free1', 'free2']) d.story.seen['reserve.' + k] = 1;
  d.street.snap = { kind: 'chain', place: 'reserve' }; d.cash = 0; assert.equal(goal(d).id, 'case');
  d.cash = 300000; assert.match(goal(d).go.key, /^plaza:/); d.story.seen['reserve.free3'] = 1;
  assert.equal(goal(d).id, 'big'); assert.equal(goal(d).go.key, 'reserve');
});
