// 伙计挑活：各搬各的、车装不下就不去、占住的货别人不抢、被哨子叫来时搭把手。纯数据假场景，不开浏览器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { spare, pick, claim, free, rest } from '../src/heist/crewJobs.js';
import { MATE } from '../src/data/tune.js';

const mate = (id, o = {}) => ({ id, hold: [], bag: [], x: 0, z: 0, cap: { rabbit: 5, bear: 2, raccoon: 4 }[id], sacks: id === 'bear' ? 1 : 0, by: 'crew:' + id, focus: null, ...o });
const shelf = (type, x, n = 10) => ({ type, n, x, z: 0, yaw: 0, res: 0 });
const world = ({ shelves = [], boxes = [], loose = [], room = () => true, open = () => true, resolve = () => false } = {}) => ({
  field: () => null, open, late: null,
  S: { level: { shelves, boxes }, items: { loose }, interact: { active: null }, crack: {}, player: { pos: { x: 50, z: 50 } }, grid: { dist: (f, x, z) => Math.hypot(x, z), resolve }, van: { accepts: (it) => room(it.type) }, take: { sample: (type) => ({ type, n: 1 }) }, rng: () => 0.5 },
});
const drop = (type, x) => ({ type, item: { type }, x, z: 0, rest: true });

test('各搬各的：兔子只要钞票，棕熊要金条和钱袋，浣熊只开箱子', () => {
  const w = world({ shelves: [shelf('gold', 1), shelf('cash', 5)], boxes: [{ x: 3, z: 0, yaw: 0 }] });
  assert.equal(pick(w, mate('rabbit')).s.type, 'cash'); assert.equal(pick(w, mate('bear')).s.type, 'gold'); assert.equal(pick(w, mate('raccoon')).type, 'box');
  assert.equal(spare(mate('rabbit'), 'gold'), 0); assert.equal(spare(mate('rabbit'), 'painting'), 0); assert.equal(spare(mate('bear'), 'gold'), 2); assert.equal(spare(mate('bear'), 'coin'), 1);
});
test('扛着钱袋不再抱金条，抱着金条不再扛袋', () => {
  const h = (type) => [{ it: { type } }]; assert.equal(spare(mate('bear', { hold: h('coin') }), 'gold'), 0); assert.equal(spare(mate('bear', { hold: h('gold') }), 'coin'), 0); assert.equal(spare(mate('bear', { hold: h('gold') }), 'gold'), 1);
});
test('车装不下的不去拿，记成“满了”；没探开的房不去', () => {
  const m = mate('rabbit'), a = world({ shelves: [shelf('cash', 2)], room: () => false }); assert.equal(pick(a, m), null); assert.equal(m.full, true);
  const b = world({ shelves: [shelf('cash', 2)], open: () => false }); assert.equal(pick(b, m), null); assert.equal(m.full, false);
});
test('占住的几捆别人不算，放手以后还回来', () => {
  const s = shelf('cash', 2, 6), w = world({ shelves: [s] }), a = mate('rabbit'), b = mate('rabbit'); claim(w, a, pick(w, a)); assert.equal(s.res, 5); claim(w, b, pick(w, b)); assert.equal(b.want, 1); assert.equal(s.res, 6);
  assert.equal(pick(w, mate('rabbit')), null); free(a); assert.equal(s.res, 1); assert.equal(a.job, null); free(a); assert.equal(s.res, 1);
});
test('站位左右错开半步；旁边是柜台、错不开，就站在架子正中', () => {
  const s = shelf('cash', 8), side = world({ shelves: [s] }); side.S.rng = () => 1; const p = claim(side, mate('rabbit'), pick(side, mate('rabbit'))); assert.ok(Math.abs(p.x - 8.5) < 1e-9 && p.z > 0.3);
  const wall = world({ shelves: [shelf('cash', 8)], resolve: (q) => { if (q.x > 8.1) { q.x = 7.9; return true; } return false; } }); wall.S.rng = () => 1; const q = claim(wall, mate('rabbit'), pick(wall, mate('rabbit'))); assert.equal(q.x, 8);
});
test('地上的货：兔子捡钞票，棕熊什么都捡，浣熊平时不捡；脚边的留给玩家', () => {
  const w = world({ loose: [drop('coin', 2), drop('cash', 4), drop('watch', 6)] }); assert.equal(pick(w, mate('rabbit')).l.type, 'cash'); assert.equal(pick(w, mate('raccoon')), null); for (const t of ['coin', 'watch', 'gold']) assert.equal(pick(world({ loose: [drop(t, 2)] }), mate('bear')).l.type, t);
  w.S.player.pos = { x: 4, z: 0.5 }; assert.equal(pick(w, mate('rabbit')), null);
});
test('被哨子叫来搬一片：别人的活也搭把手，圈外的不去', () => {
  const F = { x: 0, z: 0 }, m = MATE.focus; assert.equal(spare(mate('rabbit', { focus: F }), 'gold'), m.gold); assert.equal(spare(mate('raccoon', { focus: F }), 'coin'), m.sack); assert.equal(spare(mate('bear', { focus: F }), 'cash'), m.cash);
  assert.equal(pick(world({ shelves: [shelf('gold', m.r + 2)] }), mate('rabbit', { focus: F })), null); assert.equal(pick(world({ shelves: [shelf('gold', m.r - 1)] }), mate('rabbit', { focus: F })).s.type, 'gold');
});
test('手里和背上的一起算（换货按整批）', () => { const a = { type: 'gold' }, b = { type: 'watch' }; assert.deepEqual(rest(mate('bear', { hold: [{ it: a }], bag: [b] })), [a, b]); });
