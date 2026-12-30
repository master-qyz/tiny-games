// 连环劫：什么时候能连、三选一的三条保证、临时道具、两张卡、最多四站、钱当场进钱包：node --test tools/chain.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { banks } from '../src/data/places.js';
import { ITEMS } from '../src/data/kit.js';
import { BIGJOBS } from '../src/data/bigjobs.js';
import { SOON } from '../src/data/ready.js';
import { CHAIN, KIT } from '../src/data/tune.js';
import { fresh } from '../src/game/fresh.js';
import { makeRng } from '../src/game/deal.js';
import { fairGear } from '../src/game/eco.js';
import { colors, fix, owned, put, signs } from '../src/game/kit.js';
import { createRun } from '../src/game/run.js';
import { settle } from '../src/game/settle.js';
import * as C from '../src/game/chain.js';
import { planNight } from '../src/game/story.js';

SOON.clear(); // 测规矩，当全部内容都做好了
const IDS = Object.keys(ITEMS), BIG = Object.keys(BIGJOBS), order = banks().map((p) => p.id), clone = (o) => JSON.parse(JSON.stringify(o));
/** 第五章起的存档：前四件都到手，前五家都打赢过，刚抢完 last */
const save = (seed = 5, last = 'central', shops = {}) => { const d = fresh(0); d.seed = seed; d.story.ch = 5; d.stat.runs = 40; d.gear = fairGear(5); for (const b of BIG.slice(0, 4)) d.story.got[b] = 9; for (const p of order.slice(0, 5)) d.places[p] = { runs: 3, wins: 2, best: 1, jack: 0 }; Object.assign(d.street.shops, { noodle: 2, tea: 2, grocer: 2, barber: 1, laundry: 1 }, shops); d.street.snap = { place: last, dent: .6 }; return d; };
const ran = (d, o = {}) => ({ plan: {}, ok: true, place: banks()[3], chainN: 0, warOf: null, ...o });

test('第四次大活以后、得手的普通银行单才问“不回家”', () => {
  const d = save(); assert.equal(C.canStart(d, ran(d)), true); assert.equal(C.canStart(d, ran(d, { ok: false })), false); for (const p of [{ big: 'eye' }, { mini: 'mini1' }, { lamp: 'fly' }, { act: 1 }]) assert.equal(C.canStart(d, ran(d, { plan: p })), false); assert.equal(C.canStart(d, ran(d, { place: { kind: 'special' } })), false); assert.equal(C.canStart(d, ran(d, { warOf: 'x' })), false); delete d.story.got.plaque; assert.equal(C.canStart(d, ran(d)), false);
  const e = save(); for (const p of order) if (p !== 'central') delete e.places[p]; assert.equal(C.canStart(e, ran(e)), false, '没有别的银行可去'); const f = save(); C.start(f); assert.equal(C.canStart(f, ran(f, { chainN: 2 })), true); f.chain = null; assert.equal(C.canStart(f, ran(f, { chainN: 4 })), false, '四站打完');
});
test('开始：n 是接下来要打的第几站；再叫一次不重来', () => { const d = save(), c = C.start(d); assert.deepEqual(clone(c), { n: 2, temp: [], used: ['central'], step: 'pick' }); c.temp.push('horn'); assert.equal(C.start(d), c); assert.deepEqual(C.tempKit(d), ['horn']); assert.notEqual(C.tempKit(d), c.temp); assert.deepEqual(C.tempKit(fresh(0)), []); });
test('三选一的保证：不重样不互斥、三种颜色、有没拥有过的、凑得上招牌——五千回', () => {
  const r = makeRng(3); let fits = 0; for (let g = 0; g < 5000; g++) {
    const d = save(g + 1, 'central', g % 5 ? {} : Object.fromEntries('garage noodle tea grocer barber laundry gallery club'.split(' ').map((k) => [k, 2]))); if (g % 5 === 0 && g % 2) d.special.done = { casino: 1, mansion: 1 }; let k = d.kit.sets[0]; const own = owned(d); for (let i = 0; i < 6; i++) k = put(k, r.pick([...own.items, ...own.crew]), d); d.kit.sets[0] = k; C.start(d); const n = g % 3; for (let i = 0; i < n; i++) C.pick(d, r.pick(C.offers(d, r)));
    const base = fix(d, k), bag = { ...base, items: [...base.items, ...C.tempKit(d)] }, c = colors(bag), t = C.offers(d, r), pool = IDS.filter((id) => !ITEMS[id].retired && !bag.items.includes(id) && !bag.items.some((x) => ITEMS[x].ban?.includes(id))); assert.equal(t.length, CHAIN.cards); assert.equal(new Set(t.map((id) => ITEMS[id].col || id)).size, 3, t.join()); for (const id of t) assert.ok(pool.includes(id), id);
    if (pool.some((id) => !own.items.includes(id))) assert.ok(t.some((id) => !own.items.includes(id)), '至少一张没拥有过'); const lights = (id) => { const has = c[ITEMS[id].col] || 0; return has > 0 && has < KIT.signAt && has + ITEMS[id].size >= KIT.signAt; }, clubs = pool.filter(lights); if (clubs.length) { const unown = pool.filter((id) => !own.items.includes(id)); if (new Set([...clubs, ...unown].map((id) => ITEMS[id].col)).size > 1 || clubs.some((id) => unown.includes(id))) { assert.ok(t.some(lights), `凑得上招牌 ${JSON.stringify(c)} ${t}`); fits++; } } else if (pool.some((id) => c[ITEMS[id].col])) assert.ok(t.some((id) => c[ITEMS[id].col]), '至少一张同色');
  } assert.ok(fits > 500); const d = save(); C.start(d); assert.deepEqual(C.offers(d), C.offers(d), '不给随机数也稳定，重开还是这三张');
});
test('抽到的不占格、算颜色、第二件要按的占道具键；开打排在最后', () => { const d = save(); d.kit.sets[0] = { name: '', items: ['cape', 'horn'], crew: [], seat: 'rabbit' }; C.start(d); C.pick(d, 'hammer'); C.pick(d, 'dyna'); C.pick(d, 'dyna'); assert.deepEqual(d.chain.temp, ['hammer', 'dyna']); assert.equal(d.chain.step, 'cards'); const r = createRun(d, C.cards(d)[0], { chain: true }); assert.deepEqual(r.kit.items, ['cape', 'horn', 'hammer', 'dyna']); assert.deepEqual(r.kit.temp, ['hammer', 'dyna']); assert.ok(r.kit.signs.includes('loud')); assert.equal(r.kit.tool, 'dyna'); assert.equal(r.chainN, 2); assert.equal(+r.armor0.toFixed(2), .88); assert.deepEqual(signs(d.kit.sets[0]), []); C.pick(d, null); assert.equal(d.chain.temp.length, 2); });
test('两张卡：打赢过的银行，不含刚抢的那家，先出没去过的；没有老物件；抬头写第几家；重开一样', () => {
  for (let s = 1; s <= 300; s++) { const d = save(s, order[s % 5]); C.start(d); C.pick(d, 'horn'); const a = C.cards(d); assert.equal(a.length, 2); assert.notEqual(a[0].place, a[1].place); for (const c of a) { assert.equal(c.kind, 'bank'); assert.ok(d.places[c.place].wins); assert.notEqual(c.place, order[s % 5]); assert.equal(c.shadow, null); assert.match(c.head[0], /第 2 家/); assert.match(c.head[1], /STOP 2/); assert.equal(createRun(d, c, { chain: true }).relic, null); } assert.deepEqual(C.cards(d), a); }
  const d = save(1, 'savings'); d.chain = { n: 3, temp: [], used: ['central', 'savings', 'corner'], step: 'cards' }; assert.deepEqual(C.cards(d).map((c) => c.place).sort(), ['jewel', 'museum']); for (const p of ['jewel', 'museum', 'corner']) delete d.places[p]; assert.deepEqual(C.cards(d).map((c) => c.place), ['central'], '只剩去过的也能再去');
});
test('一路打满四站：每站当场进钱包、多给一笔；打完或失手都散，进了钱包的不回退', () => {
  const go = (d, o = {}) => { const card = C.cards(d)[0], r = Object.assign(createRun(d, card, { chain: true }), { cargo: [{ type: 'gold', name: 'x', value: 10000, n: 1, slots: .5 }], how: 'door', escaped: true, used: 60 }, o); return settle(d, r); }, d = save(), cash = [d.cash]; C.start(d);
  for (let n = 2; n <= CHAIN.max; n++) { assert.equal(d.chain.n, n); assert.equal(d.chain.step, 'pick'); C.pick(d, C.offers(d)[0]); const s = go(d); cash.push(d.cash); assert.ok(d.cash - cash.at(-2) >= 10000 + 1, '连环奖'); assert.equal(s.ok, true); assert.equal(d.street.snap.place, s.place?.id || d.street.snap.place); } assert.equal(d.chain, null, '四站到头'); assert.ok(cash.every((v, i) => !i || v > cash[i - 1]));
  const e = save(8); C.start(e); C.pick(e, 'horn'); go(e); const had = e.cash; assert.deepEqual(C.tempKit(e), ['horn']); C.pick(e, 'mitts'); go(e, { escaped: false, busted: true, how: 'busted' }); assert.equal(e.chain, null); assert.deepEqual(C.tempKit(e), []); assert.ok(e.cash >= had, '前面的钱还在'); const f = save(9); C.start(f); C.pick(f, 'horn'); const c0 = f.cash; C.done(f, false); assert.equal(f.chain, null); assert.equal(f.cash, c0, '回家不扣钱'); assert.deepEqual(fix(f, f.kit.sets[0]).items, []);
});
test('没做好的道具不出，坏存档不出事', () => { for (const id of ['whistle', 'loupe', 'roadster']) SOON.add('kit:' + id); const d = save(); C.start(d); for (let i = 0; i < 300; i++) for (const id of C.offers(d, makeRng(i + 1))) assert.ok(!SOON.has('kit:' + id)); for (const id of IDS) SOON.add('kit:' + id); assert.deepEqual(C.offers(d), []); SOON.clear(); d.street.snap = null; C.pick(d, 'nope'); assert.deepEqual(d.chain.temp, []); C.pick(fresh(0), 'horn'); C.done(fresh(0), true); assert.equal(fresh(0).chain, null); });
test('轮到拖假金猫的那一晚不进卡：有大件的一晚接不了下一站', () => {
  const d = save(5, 'reserve'); d.places.museum = { runs: 9, wins: 8, best: 1, jack: 1 }; Object.assign(d.story.seen, { relic: 1, 'museum.bank': 1, 'museum.free1': 1, 'museum.tier2': 1, 'museum.tier3': 1 }); delete d.story.seen.fakecat; C.start(d);
  assert.equal(planNight(d, 'museum', 1).big, 'fakecat', '先摆成真的轮到了'); assert.ok(C.cards(d).length && C.cards(d).every((c) => c.place !== 'museum')); 
  for (const p of order.slice(0, 6)) if (p !== 'museum') d.places[p] = { runs: 0, wins: 0, best: 0, jack: 0 }; d.chain = null; assert.ok(!C.canStart(d, ran(d)), '只剩那一家能去就不问，免得问了没卡'); d.story.seen.fakecat = 1; assert.ok(!planNight(d, 'museum', 1).big); assert.ok(C.canStart(d, ran(d))); });
test('空车开走、中途退出的那一站没进 stat.pay：最后一格另给，前面几家的不挪位', () => { const d = save(); d.stat.pay = [[1, 1, 1, 111], [2, 1, 1, 222], [3, 1, 1, 333]]; assert.deepEqual(C.tills(d, 3), [111, 222, 333]); assert.deepEqual(C.tills(d, 3, 0), [222, 333, 0]); assert.deepEqual(C.tills(d, 1, 0), [0]); });
