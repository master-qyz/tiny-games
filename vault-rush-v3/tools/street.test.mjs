// 老街规则：40 处、几档、牌子、一次回街演什么、演一条划一条、挪摆设：node --test tools/street.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAZA, PLAZA_BUY, RELIC_IDS, SHOPS, SHOP_IDS, SITES } from '../src/data/street.js';
import { PHASES } from '../src/data/town.js';
import { SOON } from '../src/data/ready.js';
import { STREET } from '../src/data/tune/street.js';
import { fresh } from '../src/game/fresh.js';
import { buy, canBuy, price } from '../src/game/eco.js';
import { landed, shopLv, sites } from '../src/game/progress.js';
import { createRun } from '../src/game/run.js';
import { settle } from '../src/game/settle.js';
import { homecoming, move, offers, shown, tier, visit, wants } from '../src/game/street.js';

SOON.clear(); // 测规矩，当全部内容都做好了
const clone = (o) => JSON.parse(JSON.stringify(o)), save = (ch = 2, o = {}) => { const d = fresh(0); Object.assign(d, { seed: 5, cash: 1e7 }, o); d.story.ch = ch; d.stat.runs = d.stat.wins = 4; d.street.shops.noodle = 1; return d; };
const card = (o = {}) => ({ id: 'x', place: 'corner', kind: 'bank', tier: 1, manifest: 'plain', seed: 99, hint: null, hits: false, bounty: null, pay: 0, shadow: null, badge: null, script: null, ...o }), PLAN = { beat: null, treat: null, on: [], big: null, act: 0, mini: null, lamp: null, fixed: null };
/** 打一单回来，返回这一单。end：win | bust | quit | empty */
function job(d, end = 'win', o = {}) {
  const r = createRun(d, card(), { force: { relic: null, plan: PLAN } }); if (end !== 'empty') for (let i = 0; i < 4; i++) r.cargo.push({ type: 'cash', name: '钞票', value: 2500, n: 1, slots: .5 });
  r.how = { bust: 'busted', quit: 'quit' }[end] || 'door'; r.busted = end === 'bust'; r.quit = end === 'quit'; r.escaped = end === 'win' || end === 'empty'; r.used = 100; r.roadSecs = 80; return Object.assign(r, o);
}
const go = (d, end, o) => { const r = job(d, end, o); settle(d, r); return r; }, play = (d, h) => { for (const x of [...h.unveils, h.relic, h.kit && { k: 'set', id: h.kit }, h.box && { k: 'box' }, h.part, h.fake && { k: 'fake' }, ...h.notes].filter(Boolean)) assert.ok(shown(d, x), JSON.stringify(x)); };

test('整条街加起来正好 40 处：全买、全搬、全送', () => {
  const d = save(7, { cash: 1e12 }); assert.equal(SITES,40); for (const id of RELIC_IDS) d.relics.home[id] = 1; for (const id of SHOP_IDS) d.street.returned[id] = 2; let guard = 60; while (guard--) { const can = offers(d).filter((o) => o.state === 'can'); if (!can.length) break; for (const o of can) buy(d, o.key, 0); d.stat.runs++; landed(d, d.stat.runs); }
  assert.equal(offers(d).length, 0); for (const id of RELIC_IDS) d.relics.home[id] = 1; for (const id in PLAZA) if (PLAZA[id].gift) d.special.done[PLAZA[id].gift] = 1; landed(d); assert.equal(sites(d), SITES); assert.ok(SHOP_IDS.every((id) => shopLv(d, id) === 3));
});
test('同一单结算两次只算一次，队列也只推一次', () => { const d = save(); d.street.build = [{ k: 'shop', id: 'tea', to: 1, at: 0, on: 5 }]; const r = go(d, 'win'), was = JSON.stringify(d); settle(d, r); assert.equal(JSON.stringify(d), was); assert.equal(homecoming(d, d.street.snap).unveils.length, 1); });
test('被抓、空车、中途退出：下注的照样揭幕', () => { for (const end of ['bust', 'empty', 'quit']) { const d = save(); d.street.shops.tea = 1; assert.ok(buy(d,'shop:tea').ok); go(d, end); const h = homecoming(d, d.street.snap); assert.deepEqual(h.unveils.map((x) => [x.id, x.from, x.to]), [['tea', 1, 2]], end); assert.equal(shopLv(d, 'tea'), 2); } });
test('老物件只负责开门，二级和三级都要花钱', () => {
  const A = save(); A.street.shops.tea = 2; assert.equal(wants(A,'tea'),null); const before = A.cash; assert.ok(buy(A,'shop:tea').ok); assert.equal(before - A.cash,4500000); landed(A,5); assert.equal(shopLv(A,'tea'),3); assert.deepEqual(homecoming(A,null).unveils,[{ k:'shop',id:'tea',from:2,to:3 }]);
  const B = save(); B.street.shops.tea = 1; B.relics.home.parrot = 3; landed(B, 4); assert.equal(shopLv(B, 'tea'), 1); assert.ok(buy(B, 'shop:tea').ok); landed(B, 5); assert.deepEqual(homecoming(B, null).unveils, [{ k: 'shop', id: 'tea', from: 1, to: 2 }]);
});
test('牌子只摆找回来的铺子，钱不够、占满、正在盖和第三级都看得到', () => {
  const d = fresh(0); assert.deepEqual(offers(d),[]); d.story.ch = 2; d.relics.home.pot = 1; d.street.returned.noodle = 2; assert.ok(offers(d).some((o) => o.id === 'noodle')); assert.ok(!offers(d).some((o) => o.id === 'tea')); assert.ok(offers(d).every((o) => o.state === 'poor' && o.cost === price(d,o.key)));
  d.cash = 5e7; assert.ok(offers(d).every((o) => o.state === 'can')); assert.ok(buy(d,'shop:noodle').ok); assert.ok(buy(d,'shop:noodle').ok); buy(d,'plaza:lamp',2); const st = Object.fromEntries(offers(d).map((o) => [o.id,o.state])); assert.equal(st.noodle,'here'); assert.equal(st.lamp,'here'); assert.equal(st.chess,'queue');
  const L = save(7); for (const id of SHOP_IDS) L.street.shops[id] = 2; for (const id of PLAZA_BUY) L.street.plaza[id] = { at: 0, on: 1 }; assert.equal(offers(L).length,SHOP_IDS.length); assert.ok(offers(L).every((o) => o.to === 3)); for (const o of offers(save(4))) assert.notEqual(canBuy(save(4), o.key).why, 'chapter');
});
test('几档：按处数走，只升不降；第五档只看金猫回没回家', () => {
  for (const p of PHASES.slice(0, 4)) { const d = fresh(0), keys = [...SHOP_IDS.flatMap((id) => [id, id, id]), ...Object.keys(PLAZA)].slice(1); for (const k of keys) { if (sites(d) >= p.from) break; if (SHOPS[k]) d.street.shops[k] = Math.min(3, d.street.shops[k] + 1); else d.street.plaza[k] = { at: 0, on: 1 }; } assert.equal(sites(d), p.from); assert.equal(tier(d), p.id); }
  const d = save(); d.street.tier = 3; assert.equal(tier(d), 3); d.story.home = 90; assert.equal(tier(d), 5);
});
test('第一单回来：只留纸箱猫，不算换档；演完队列空', () => {
  const d = fresh(0); go(d, 'win'); const h = homecoming(d, d.street.snap); assert.equal(h.first, true); assert.equal(h.box, true); assert.deepEqual(h.unveils.map((x) => x.id), []); assert.equal(h.tierUp, null); assert.deepEqual(h.reacts, []); play(d, h); assert.deepEqual(d.street.show, []); assert.equal(homecoming(d, d.street.snap).first, false, '第二次进街不再当第一单');
});
test('升档：这一次揭幕把街推过线才演，先记账也不丢；演过再进不重演', () => {
  const d = save(); d.street.tier = 1; d.street.shops = { ...d.street.shops, garage: 1, noodle: 1, tea: 1 }; d.street.plaza.lamp = { at: 0, on: 1 }; assert.equal(sites(d), 4); assert.ok(buy(d,'shop:tea').ok); go(d, 'win'); assert.equal(sites(d), 5);
  assert.equal(homecoming(d, d.street.snap).tierUp, 2); assert.equal(visit(d), 2); assert.equal(d.street.visit, 1); assert.equal(homecoming(d, d.street.snap).tierUp, 2, '记了账、还没演：照样要演'); play(d, homecoming(d, d.street.snap)); assert.equal(homecoming(d, d.street.snap).tierUp, null); assert.equal(visit(d, false), 2); assert.equal(d.street.visit, 1);
});
test('街坊学上一单：一次一件，没演过的先演，连着两单不重样，都演过了就不演；被抓、退出、第一单都不学', () => {
  const d = save(), s = { ok: true, fell: 9, dive: true, swish: 6, downs: 0, loud: true }, back = () => { const h = homecoming(d, s); visit(d, true, h); return h.reacts; };
  assert.deepEqual([back(), back(), back(), back(), back()], [['fell'], ['dive'], ['swish'], [], []]); for (let i = 5; i < STREET.reactRest; i++) assert.deepEqual(back(), []); assert.deepEqual(back(), ['fell'], '歇够了才许再演');
  const e = save(); assert.deepEqual(homecoming(e, { ...s, busted: true }).reacts, []); assert.deepEqual(homecoming(e, { ...s, quit: true }).reacts, []); assert.deepEqual(homecoming(e, null).reacts, []);
});
test('划掉一条：同一个对象、一样的一份都认；同一家店连升两次分得清；没有的返回 false', () => {
  const d = save(); d.street.show = [{ k: 'shop', id: 'tea', from: 1, to: 2 }, { k: 'shop', id: 'tea', from: 2, to: 3 }, { k: 'box' }]; assert.ok(shown(d, { k: 'shop', id: 'tea', from: 2, to: 3 })); assert.deepEqual(d.street.show.map((x) => x.to), [2, undefined]); assert.ok(shown({ d }, d.street.show[0])); assert.ok(!shown(d, { k: 'part', id: 'coin' })); assert.ok(shown(d, { k: 'box' })); assert.equal(d.street.show.length, 0);
});
test('挪摆设：不花钱，号越界回到第一个，正在盖的也能挪，只有一处的挪不了', () => {
  const d = save(); d.street.plaza.chess = { at: 0, on: 1 }; const was = d.cash; assert.ok(move(d, 'chess', 2)); assert.equal(d.street.plaza.chess.at, 2); assert.ok(move(d, 'chess', 99)); assert.equal(d.street.plaza.chess.at, 0); buy(d, 'plaza:lamp', 0); const c = d.cash; assert.ok(move({ d }, 'lamp', 1)); assert.equal(d.street.build.at(-1).at, 1); assert.equal(d.cash, c); assert.ok(was > c);
  d.street.plaza.piano = { at: 0, on: 1 }; assert.ok(!move(d, 'piano', 0)); assert.ok(!move(d, 'tree', 0));
});
test('只看不改：offers、homecoming、tier 不动存档', () => { const d = save(); buy(d, 'shop:tea'); go(d, 'win'); const was = clone(d); offers(d); homecoming(d, d.street.snap); tier(d); assert.deepEqual(clone(d), was); });

test('开店、老物件和头版撞在一起，下单再看这期，期间存档也不漏登', () => {
  const d = save(); d.street.show = [{ k: 'shop', id: 'tea', from: 0, to: 1 }, { k: 'relic', id: 'pot' }];
  const a = homecoming(d, { no: 5, place: 'corner', ok: true, relic: 'pot' });
  assert.equal(a.news, null); assert.ok(a.issue); visit(d, true, a); play(d, a);
  const x = clone(d), b = homecoming(x, { no: 6, place: 'corner', ok: true }); assert.equal(b.news.no, 5);
  visit(x, true, b); assert.deepEqual(x.street.news.map((z) => z.no), [5, 6]); assert.equal(homecoming(x, { no: 7, place: 'corner', ok: true }).news.no, 7);
});
