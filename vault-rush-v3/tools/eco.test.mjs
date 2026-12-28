// 钱：价格表、尺子、倍率、买东西的规矩：node --test tools/eco.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { GEAR, GEAR_IDS } from '../src/data/gear.js';
import { SHOPS, SHOP_IDS, PLAZA, PLAZA_BUY, SITES } from '../src/data/street.js';
import { PLACES, banks, specials } from '../src/data/places.js';
import { LOOT } from '../src/data/loot.js';
import * as TUNE from '../src/data/tune.js';
import { SOON } from '../src/data/ready.js';
import { fresh } from '../src/game/fresh.js';
import { round, price, canBuy, buy, par, mult, scale, fair, fairGear, newest } from '../src/game/eco.js';
import { baseRow } from './sim/haul.mjs';
import { fmt } from '../src/core/util.js';

const { ECO } = TUNE, near = (a, b, e = .006) => assert.ok(Math.abs(a - b) <= e, `${a} 应该是 ${b}`);
SOON.clear(); // 这里测的是钱的规矩，当全部内容都做好了

test('价格表 = 尺子 × 几单，取整到像标价', () => {
  const K = (ch, k) => round(ECO.ruler[ch - 1] * k * ECO.priceK);
  for (const id of GEAR_IDS) GEAR[id].ch.forEach((ch, i) => assert.equal(GEAR[id].price[i], K(ch, ch === 1 ? ECO.first[id] : ECO.cost.gear), `${id} ${i + 1} 级`));
  for (const id of SHOP_IDS) { const s = SHOPS[id]; if (s.open) assert.equal(s.price[0], K(s.open, id === 'noodle' ? ECO.cost.noodle : ECO.cost.open), id); assert.equal(s.price[1], K(s.two, ECO.cost.two), id + ' 二级'); }
  for (const id of PLAZA_BUY) assert.equal(PLAZA[id].price, K(PLAZA[id].ch, ECO.cost.plaza), id);
  assert.deepEqual([18000 * .2, 25200, 40320, 96600, 151200, 0, -5].map(round), [3500, 25000, 40000, 95000, 150000, 0, 0]);
});
test('37 级底子、62 次购买、总价 4,525,500、街上 40 处', () => {
  const sum = (a) => a.reduce((x, y) => x + y, 0), g = GEAR_IDS.flatMap((id) => GEAR[id].price), s = SHOP_IDS.flatMap((id) => SHOPS[id].price).filter(Boolean), p = PLAZA_BUY.map((id) => PLAZA[id].price);
  assert.equal(g.length, 37); assert.deepEqual([g.length, s.length, p.length], [37, 15, 10]); assert.deepEqual([sum(g), sum(s), sum(p)], [2079000, 1421500, 1025000]); assert.equal(sum([...g, ...s, ...p]), 4525500); assert.equal(SITES, 40);
  for (const id of GEAR_IDS) { const G = GEAR[id]; assert.equal(G.ch.length, G.max); assert.equal(G.look.length, G.max); for (const k in G.eff) assert.equal(G.eff[k].length, G.max + 1, `${id}.${k}`); }
});
test('倍率表：六家照新图的收获重算，老银行跟着涨、永远值新银行的八成', () => {
  // 照新图重算过（tools/sim/haul.mjs --write）。信用社第 1 章从 1.03 到 0.97、珠宝第 4 章从 1.02 到 0.88，别的和设计稿差不到一成四
  const T = { corner: [.97, .88, 1.18, 1.61, 2.31, 3.44], savings: [0, .68, .79, .88, 1.3, 1.64], jewel: [0, 0, .89, .88, 1.24, 1.75], central: [0, 0, 0, 1, 1.2, 1.19], museum: [0, 0, 0, 0, .76, .83], reserve: [0, 0, 0, 0, 0, .9] };
  for (const id in T) T[id].forEach((v, i) => v && near(mult(id, 1, i + 1), v));
  near(par('museum', 1, 5) / par('corner', 1, 5), 1.25); assert.equal(par('corner', 1, 1), 18000); assert.equal(par('corner', 1, 8), Math.round(180000 * .8)); assert.equal(par('zero', 1, 7), 0); assert.equal(mult('zero', 1, 7), 0);
  for (const p of banks()) for (let ch = p.chapter; ch <= 8; ch++) { const m = mult(p, 1, ch); assert.ok(m > .3 && m < 4, `${p.id} 第 ${ch} 章倍率 ${m}`); near(mult(p, 3, ch) / m, scale(3), .01); assert.ok(par(p, 2, ch) > par(p, 1, ch)); }
  for (const p of specials()) for (let ch = 1; ch <= 8; ch++) { assert.ok(mult(p, 1, ch) > 0, p.id); near(par(p, 1, ch) / ECO.ruler[Math.min(ch, 6) - 1], .9, .001); }
  for (const p of PLACES) if (p.kind !== 'finale') { assert.equal(ECO.base[p.id]?.length, 6, p.id); assert.ok(ECO.base[p.id].every((v) => v > 0)); }
});
test('基准收获和搬运模型现算的差不过 15%（红了就跑 node tools/sim/haul.mjs --write）', async () => {
  for (const p of banks()) { const now = await baseRow(p.id, 12); now.forEach((v, i) => assert.ok(Math.abs(v / ECO.base[p.id][i] - 1) <= .15, `${p.id} 第 ${i + 1} 章：表 ${ECO.base[p.id][i]}，现算 ${v}`)); }
});
test('标准底子：以前几章全买、这一章买一半', () => {
  const n = (g) => Object.values(g).reduce((a, b) => a + b, 0); assert.equal(n(fairGear(1, 0)), 0); assert.equal(n(fairGear(1)), 4); assert.equal(n(fairGear(7)), 37); assert.deepEqual(fair('corner'), fairGear(1)); assert.deepEqual(fair('reserve'), fairGear(6));
  for (let ch = 1; ch < 7; ch++) assert.ok(n(fairGear(ch)) < n(fairGear(ch + 1))); assert.deepEqual(Object.keys(fairGear(3)), GEAR_IDS);
});
test('能不能买：每一种不行都说得出原因', () => {
  const d = fresh(), why = (k) => canBuy(d, k).why; assert.equal(why('gear:cargo'), 'cash'); assert.equal(canBuy(d, 'gear:cargo').cost, 8000); d.cash = 1e7;
  assert.equal(why('gear:cargo'), null); assert.equal(why('gear:nitro'), 'chapter'); assert.equal(why('shop:barber'), 'chapter'); assert.equal(why('shop:nope'), 'max'); assert.equal(why('gear:constructor'), 'max'); assert.equal(why(undefined), 'max'); assert.equal(why('plaza:tiger'), 'max'); assert.equal(why('plaza:piano'), 'max'); assert.equal(why('fest'), 'chapter');
  assert.equal(buy(d, 'shop:tea').ok, true); assert.equal(why('shop:tea'), 'here'); buy(d, 'plaza:lamp', 2); assert.equal(why('plaza:chess'), 'queue'); assert.equal(why('gear:shoes'), null); assert.deepEqual(d.street.build.map((b) => [b.k, b.id, b.to, b.at, b.on]), [['shop', 'tea', 1, 0, 1], ['plaza', 'lamp', 1, 2, 1]]);
  SOON.add('shop:grocer'); d.street.build = []; assert.equal(why('shop:grocer'), 'soon'); SOON.clear(); d.street.shops.tea = 2; assert.equal(price(d, 'shop:tea'), 0); assert.equal(why('shop:tea'), 'max');
  d.story.ch = 8; d.story.ended = true; assert.equal(why('fest'), null); assert.equal(price(d, 'fest'), 180000); buy(d, 'fest'); buy(d, 'fest'); assert.equal(d.street.fest, 2);
});
test('付钱：底子当场生效，买不了的一分不动；State 和存档都收', () => {
  const d = fresh(); d.cash = 8000; assert.ok(buy({ d }, 'gear:cargo').ok); assert.equal(d.gear.cargo, 1); assert.equal(d.cash, 0); const before = JSON.stringify(d); assert.equal(buy(d, 'gear:cargo').ok, false); assert.equal(buy(d, 'shop:club').ok, false); assert.equal(JSON.stringify(d), before);
  d.cash = 1e9; d.story.ch = 7; for (const id of GEAR_IDS) while (buy(d, 'gear:' + id).ok); assert.equal(Object.values(d.gear).reduce((a, b) => a + b), 37); assert.equal(price(d, 'gear:cargo'), 0); assert.equal(canBuy(d, 'gear:cargo').why, 'max');
});
test('最新的银行跟着章走，没做好的跳过', () => {
  const d = fresh(); for (let ch = 1; ch <= 8; ch++) { d.story.ch = ch; assert.equal(newest(d), banks()[Math.min(ch, 6) - 1].id); } SOON.add('place:reserve'); assert.equal(newest(d), 'museum'); SOON.clear();
});
test('数字块不重名：每个文件的导出都到得了 tune.js', async () => {
  const seen = {}; for (const f of readdirSync(new URL('../src/data/tune/', import.meta.url))) { const m = await import('../src/data/tune/' + f); for (const k of Object.keys(m)) { assert.ok(!seen[k], `${k} 在 ${seen[k]} 和 ${f} 里各有一份`); seen[k] = f; assert.equal(TUNE[k], m[k], `${k} 没有从 tune.js 转出来`); } }
  assert.ok(Object.keys(seen).length > 20);
});
test('售价文字：按货的底价乘出来是人看得懂的数', () => { for (const id in LOOT) for (const m of [.6, 1, 3.1]) { const t = fmt(LOOT[id].value * m); assert.ok(t && !/NaN|undefined|Infinity/.test(t), `${id} ${t}`); } });

// —— 整局推演：真抽卡、真开单、真结算、真花钱，只有“银行里发生了什么”是填的（tools/pace.mjs → { ended, jobs 到结局几单, dry 最久连着几单没买 }）
test('整局推演 200 局：四种买法都到结局，中位 55–70 单，最久 9 单没买东西', async () => {
  const { pace } = await import(new URL('./pace.mjs', import.meta.url)), mid = (R, k) => R.map((r) => r[k]).sort((a, b) => a - b)[R.length >> 1], all = [];
  for (const style of ['even', 'van', 'street', 'cheap']) { const R = Array.from({ length: 50 }, (_, i) => pace(i + 1, { style })); all.push(...R); assert.ok(R.every((r) => r.ended), style); }
  assert.ok(mid(all, 'jobs') >= 55 && mid(all, 'jobs') <= 70, `中位 ${mid(all, 'jobs')} 单`); assert.ok(mid(all, 'dry') <= 9, `最久 ${mid(all, 'dry')} 单没买`);
});
