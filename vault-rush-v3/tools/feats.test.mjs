// 成就：每一条什么时候达成、只记一次、记下来的不会没掉：node --test tools/feats.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { FEATS, FEAT_IDS, earn, earned, feats } from '../src/game/feats.js';
import { fresh } from '../src/game/fresh.js';
import { parse } from '../src/game/save.js';
import { createRun } from '../src/game/run.js';
import { settle } from '../src/game/settle.js';
import { cameHome } from '../src/game/story.js';
import { COLS } from '../src/data/kit.js';
import { BOUNTIES } from '../src/data/deals.js';
import { PARTS, PLAZA, RELIC_IDS, SETS, SHOP_IDS } from '../src/data/street.js';
import { LAMPS, LAMP_IDS } from '../src/data/lamps.js';
import { HAN } from './zh-scan.mjs';

/** 随便打了一单：得手、逃掉 */
const played = (d, o = {}) => { const run = createRun(d, null); run.escaped = true; run.cargo.push({ type: 'cash', value: 500, n: 1, slots: .125 }); return Object.assign(run, o); };
const night = (bounty, y = true) => ({ id: 'x', place: 'corner', kind: 'bank', tier: 1, manifest: 'plain', seed: 3, bounty, take: true, pay: 10, ok: y });

test('二十条，id 不重，中英都有，名字短、说明一句话', () => {
  assert.equal(FEATS.length, 20); assert.equal(new Set(FEAT_IDS).size, 20);
  for (const x of FEATS) { assert.match(x.id, /^[a-z]+$/); assert.ok(HAN.test(x.name) && HAN.test(x.say), x.id); assert.ok(x.name.length <= 10 && x.say.length <= 24, x.id); }
});
test('空档一条都没有；老存档、改坏的存档不抛错', () => { assert.deepEqual(feats(fresh(1)), []); assert.deepEqual(feats(parse({ app: 'vault-rush-3', v: 1, stat: { runs: 3, wins: 2 } })), ['first']); });
test('第一单打完只记得手，锅到家才记开张；再叫一次没有新的；存、读都还在', () => {
  const d = fresh(7), run = played(d); settle(d, run); const a = earn(d, run); assert.deepEqual(a, ['first']); assert.deepEqual(earn(d, run), []); assert.deepEqual(earned(d), a);
  const e = parse(JSON.parse(JSON.stringify(d))); assert.deepEqual(earned(e), a); assert.equal(e.seen['feat:first'], 1); e.relics.home.pot = 4; assert.deepEqual(earn(e,run),['noodles']); assert.deepEqual(earn(e,run),[]);
});
test('第一单失手：没有“第一次得手”，面馆还没开', () => { const d = fresh(7), run = played(d, { escaped: false, busted: true }); settle(d, run); assert.deepEqual(earn(d, run), []); });
test('只看这一单的那几条：刚好够就算，差一点不算；下一单看不出来了也还记着', () => {
  const on = {
    dive: [{ how: 'leap' }, { how: 'door' }], tower: [{ bestStack: 15 }, { bestStack: 14 }], swish: [{ hoops: 10 }, { hoops: 9 }], jam: [{ wrecks: 6 }, { wrecks: 5 }],
    chew: [{ tiger: { six: 1 } }, { tiger: { six: 0 } }], dolls: [{ mansion: { ok: true, asleep: true, layer: 5 } }, { mansion: { ok: true, asleep: false, layer: 5 } }], kick: [{ rooms: { kicked: 1 } }, { rooms: { kicked: 0 } }],
    never: [{ night: night('silent'), jobOk: true }, { night: night('silent'), jobOk: false }], twotrips: [{ night: night('twotrips'), jobOk: true }, { night: { ...night('twotrips'), take: false }, jobOk: true }],
  };
  for (const id in on) for (const [i, o] of on[id].entries()) {
    const d = fresh(5), run = played(d); if (o.rooms) Object.assign(run.rooms, o.rooms); else Object.assign(run, o); settle(d, run); const got = earn(d, run); assert.equal(got.includes(id), !i, `${id} ${i ? '不该算' : '该算'}`);
    if (!i) { const next = played(d); settle(d, next); assert.ok(!earn(d, next).includes(id)); assert.ok(feats(d, next).includes(id), id + ' 记住了'); }
  }
  assert.ok(BOUNTIES.silent && BOUNTIES.twotrips);
});
test('金塔塌过一次就不算；被抓、没逃掉的不算带走金虎币', () => {
  const d = fresh(5), run = played(d, { bestStack: 20, stackFell: 1 }); settle(d, run); assert.ok(!earn(d, run).includes('tower'));
  for (const ok of [true, false]) { const e = fresh(5), r = createRun(e, { place: 'casino', kind: 'special', tier: 1, seed: 4 }); r.escaped = ok; r.busted = !ok; r.cargo.push({ type: 'token', value: 100, n: 1, slots: .125 }); settle(e, r); assert.equal(earn(e, r).includes('casino'), ok); }
});
test('八派：带过八派的大家伙才算；中途退出的不算', () => {
  const d = fresh(5); COLS.forEach((c, i) => { const q = played(d); q.kit = { ...q.kit, road: [c] }; q.quit = true; settle(d, q); assert.ok(!earn(d, q).includes('signs')); const r = played(d); r.kit = { ...r.kit, road: [c] }; settle(d, r); assert.equal(earn(d, r).includes('signs'), i === COLS.length - 1, c); });
});
test('收集、修街、灯会、结局', () => {
  const d = fresh(5), has = (id, y) => assert.equal(feats(d).includes(id), y, id);
  for (const id of SETS.band.items) { has('troupe', false); d.relics.home[id] = 2; } has('troupe', true); has('twelve', false); for (const id of RELIC_IDS) d.relics.home[id] = 2; has('twelve', true);
  d.story.got.coin = 5; has('coin', true); has('gulp', false); for (const id in PARTS) d.story.got[id] = 5; has('gulp', true);
  has('street', false); for (const id of SHOP_IDS) d.street.shops[id] = 3; for (const id in PLAZA) if (!PLAZA[id].later) d.street.plaza[id] = { at: 0, on: 1 }; has('street', true);
  const ten = LAMP_IDS.filter((id) => !LAMPS[id].extra); assert.equal(ten.length, 10); for (const id of ten) { has('lanterns', false); d.lamps[id] = 60; } has('lanterns', true);
  has('home', false); cameHome(d); assert.ok(earn(d).includes('home'));
});
test('结局、灯会这几条在平台上先藏着，别把故事说破', () => assert.deepEqual(FEATS.filter((x) => x.hide).map((x) => x.id), ['gulp', 'home', 'lanterns']));
test('给平台后台的那张清单：条数、次序和游戏里一样，中英都有，名字不超过平台的长度', async () => {
  const { feats: list } = await import('../desktop/steam/feats.mjs'), L = list(); assert.deepEqual(L.map((x) => x.id), FEAT_IDS); for (const x of L) { assert.match(x.id, /^[a-z]+$/); assert.ok(x.zh.every((s) => /[\u4e00-\u9fff]/.test(s)) && x.en.every((s) => s && !/[\u4e00-\u9fff]/.test(s)), x.id); assert.ok(x.en[0].length <= 40 && x.en[1].length <= 110, x.id); }
});
