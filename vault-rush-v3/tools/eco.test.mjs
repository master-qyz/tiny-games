// 钱：价格表、尺子、倍率、买东西的规矩：node --test tools/eco.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { GEAR, GEAR_IDS, LADDER, effAt } from '../src/data/gear.js';
import { TALENTS, TALENT_IDS } from '../src/data/talents.js';
import { SHOPS, SHOP_IDS, PLAZA, PLAZA_BUY, SITES } from '../src/data/street.js';
import { PLACES, banks, specials } from '../src/data/places.js';
import { LOOT } from '../src/data/loot.js';
import * as TUNE from '../src/data/tune.js';
import { SOON } from '../src/data/ready.js';
import { fresh } from '../src/game/fresh.js';
import { round, price, canBuy, buy, par, mult, openingPay, scale, fair, fairGear, newest, newly, next } from '../src/game/eco.js';
import { need } from '../src/game/level.js';
import { stats } from '../src/game/stats.js';
import { baseRow } from './sim/haul.mjs';
import { fmt } from '../src/core/util.js';

const { ECO } = TUNE, near = (a, b, e = .006) => assert.ok(Math.abs(a - b) <= e, `${a} 应该是 ${b}`);
SOON.clear(); // 这里测的是钱的规矩，当全部内容都做好了

test('装备起步价和后续曲线、店和广场的价签都对得上', () => {
  for (const id of GEAR_IDS) { const g = GEAR[id], G = TUNE.GROW[id]; g.price.forEach((v, i) => { assert.equal(v, ECO.entry[id]?.[i] ?? round(G.base * G.up ** i * ECO.priceK), `${id} ${i + 1} 级`); if (i) assert.ok(v > g.price[i - 1], `${id} 越往后越贵`); }); }
  for (const id of SHOP_IDS) assert.deepEqual(SHOPS[id].price,ECO.shops[id],id);
  for (const id of PLAZA_BUY) assert.equal(PLAZA[id].price,ECO.plaza[id],id);
  assert.deepEqual([18000 * .2, 25200, 40320, 96600, 151200, 0, -5].map(v => round(v * 5)), [3500, 25000, 40000, 95000, 150000, 0, 0].map(v => v * 5));
});
test('装备和货车 109 级（第二版那几样的级数），总价和原来差不多，街上 40 处', () => {
  const sum = (a) => a.reduce((x, y) => x + y, 0), g = GEAR_IDS.flatMap((id) => GEAR[id].price), s = SHOP_IDS.flatMap((id) => SHOPS[id].price).filter(Boolean), p = PLAZA_BUY.map((id) => PLAZA[id].price);
  assert.deepEqual(Object.fromEntries(GEAR_IDS.map((id) => [id, GEAR[id].max])), { backpack: 12, gloves: 10, exo: 12, shoes: 8, jammer: 10, flash: 5, vest: 4, cargo: 14, engine: 10, armor: 10, tires: 6, nitro: 8 }); assert.deepEqual([g.length, s.length, p.length], [109, 15, 10]);
  assert.ok(Math.abs(sum(g) / 10395000 - 1) < .03, `装备总价 ${sum(g)}`); assert.deepEqual([sum(s), sum(p)], [8355000, 2460000]); assert.equal(SITES, 40); assert.equal(LADDER.length, 109); for (let i = 1; i < LADDER.length; i++) assert.ok(LADDER[i].price >= LADDER[i - 1].price && LADDER[i].ch >= LADDER[i - 1].ch);
  for (const id of GEAR_IDS) { const G = GEAR[id]; assert.equal(G.at.length, G.look.length, id); assert.equal(G.at[0], 1, id + ' 第一级一定换样'); assert.ok(G.at.at(-1) <= G.max); for (const k in G.eff) assert.equal(G.eff[k].length, G.max + 1, `${id}.${k}`); }
});
test('原来 37 级的属性点一个不差（车厢第 4、7 级后来各多给了两三格）：外形换样那几级就是它们', () => {
  const OLD = { backpack: { bagCap: [3, 4, 6, 8] }, gloves: { grabRate: [6.6, 7.9, 9.4, 11], stackRate: [2.9, 3.5, 4.1, 4.8], lockZone: [1.12, 1.25, 1.4, 1.55] }, exo: { stackMax: [10, 12, 14, 16], loadSlow: [.88, .76, .65, .55] }, shoes: { moveSpeed: [4.65, 5, 5.4], staminaDrain: [15, 13.2, 11.6] }, cargo: { vanSlots: [16, 23, 30, 38, 48] }, engine: { topSpeed: [1.04, 1.12, 1.2, 1.32, 1.4], loadPenalty: [.223, .193, .167, .134, .116] }, armor: { armorHP: [122, 166, 210, 276, 320] }, nitro: { nitroCap: [1.2, 1.6, 2, 2.6] } };
  for (const id in OLD) for (const k in OLD[id]) assert.deepEqual(GEAR[id].at.map((lv) => +effAt(id, lv)[k].toFixed(3)), OLD[id][k], `${id}.${k}`);
});
test('倍率表：六家照新图的收获重算，老银行跟着涨、永远值新银行的八成', () => {
  // 同一副牌，普通配法含车顶。基价、物价都不变，核到游戏实际用的百分点。
  const T = { corner:[.30,.27,.33,.42,.66,.92], savings:[0,.22,.21,.25,.39,.54], jewel:[0,0,.25,.25,.39,.53], central:[0,0,0,.28,.33,.43], museum:[0,0,0,0,.24,.27], reserve:[0,0,0,0,0,.32] };
  for (const id in T) T[id].forEach((v,i) => v && assert.equal(mult(id,1,i+1),v,id));
  near(par('museum', 1, 5) / par('corner', 1, 5), 1.25); assert.equal(par('corner', 1, 1), Math.round(90000 / ECO.grow[0])); assert.equal(par('corner', 1, 8), Math.round(900000 * .8 / ECO.grow[5])); assert.equal(par('zero', 1, 7), 0); assert.equal(mult('zero', 1, 7), 0);
  for (const p of banks()) for (let ch = p.chapter; ch <= 8; ch++) { const m = mult(p, 1, ch); assert.ok(m >= .21 && m <= 1, `${p.id} 第 ${ch} 章倍率 ${m}`); near(par(p, 3, ch) / par(p, 1, ch), scale(3), .01); assert.equal(mult(p, 3, ch), Math.min(100, Math.round(par(p, 3, ch) * 100 / ECO.kit[Math.min(ch,6)-1] / ECO.base[p.id][Math.min(ch,6)-1])) / 100); assert.ok(par(p, 2, ch) > par(p, 1, ch)); }
  for (const p of specials()) for (let ch = 1; ch <= 8; ch++) { assert.ok(mult(p, 1, ch) > 0, p.id); near(par(p, 1, ch) * ECO.grow[Math.min(ch, 6) - 1] / ECO.ruler[Math.min(ch, 6) - 1], .9, .001); }
  for (const p of PLACES) if (p.kind !== 'finale') { assert.equal(ECO.base[p.id]?.length, 6, p.id); assert.ok(ECO.base[p.id].every((v) => v > 0)); }
});
test('前四单没拿到锅，空手按开局表算；拿到锅以后同章带和不带共用货价', async () => {
  const { createRun } = await import('../src/game/run.js'), d = fresh(5), p = banks()[0], card = { kind:'bank',place:p.id,tier:1,seed:5 };
  for (const [n,v] of [24500,25500,26500,27500].entries()) {
    d.stat.runs = n; const r = createRun(d,card); assert.equal(r.par,v); near(r.mult,Math.round(100*v/ECO.base.corner[0])/100,.00051); assert.equal(openingPay(d,banks()[1]),0);
  }
  d.relics.home.pot = 4; d.street.shops.noodle = 1;
  for (const items of [[],['wok']]) { const r = createRun(d,card,{ kit:{ items } }); assert.equal(r.mult,mult(p,1,1)); assert.equal(r.par,par(p)); }
  delete d.relics.home.pot; d.stat.runs = 4; assert.equal(openingPay(d,p),0);
});
test('预计收益罩住八组同牌实打的中位数，第二章两种搭配都算', async () => {
  // tools/kit/pay.mjs 的 5、22 … 124，普通司机，失手也算。空手也按当章规矩开车顶。
  const { guess } = await import('../src/game/guess.js'), pair = [17618.0,28270.0,40734.0,47236.5,64728.5,91407.0], bare = [12208.0,22385.0,28888.5,31569.5,46116.5,60296.5];
  for (const [i,p] of banks().entries()) {
    const d = fresh(5), ch = i + 1; d.story.ch = ch; d.gear = fairGear(ch); d.stat.runs = d.stat.wins = 1; d.relics.home.pot = 1;
    const card = { kind:'bank',place:p.id,tier:1 }, check = (items,n) => {
      const { lo,mid,hi } = guess(d,card,{ items,seat:'rabbit',crew:[] });
      assert.ok(lo <= n * 5 && n * 5 <= hi, p.id+' '+items+' '+lo+'～'+hi+' 没罩住 '+n); return mid;
    };
    assert.ok(check(['wok',i ? 'hammer' : 'tray'],pair[i]) > check([],bare[i]));
    if (ch === 2) check(['wok','tray'],25571.5);
  }
});
test('基准收获和搬运模型现算的差不过 15%（红了就跑 node tools/sim/haul.mjs --write）', async () => {
  for (const p of banks()) { const now = await baseRow(p.id, 12); now.forEach((v, i) => assert.ok(Math.abs(v / ECO.base[p.id][i] - 1) <= .15, `${p.id} 第 ${i + 1} 章：表 ${ECO.base[p.id][i]}，现算 ${v}`)); }
});
test('标准装备：以前几章该买的全买、这一章从便宜到贵买一半', () => {
  const n = (g) => Object.values(g).reduce((a, b) => a + b, 0); assert.equal(n(fairGear(1, 0)), 0); assert.equal(n(fairGear(7)), 109); assert.deepEqual(fair('corner'), fairGear(1)); assert.deepEqual(fair('reserve'), fairGear(6)); assert.equal(n(fairGear(1)), Math.round(LADDER.filter((x) => x.ch === 1).length / 2));
  for (let ch = 1; ch < 7; ch++) { const a = fairGear(ch), b = fairGear(ch + 1); assert.ok(n(a) < n(b)); for (const id of GEAR_IDS) assert.ok(a[id] <= b[id], id); } assert.deepEqual(Object.keys(fairGear(3)), GEAR_IDS);
});
test('能不能买：每一种不行都说得出原因；装备不按章锁', () => {
  const d = fresh(), why = (k) => canBuy(d, k).why, C = GEAR.cargo.price[0]; assert.equal(why('gear:cargo'), 'cash'); assert.equal(canBuy(d, 'gear:cargo').cost, C); d.cash = 5e7;
  assert.equal(why('gear:cargo'), null); assert.equal(why('gear:nitro'), null); assert.equal(why('shop:barber'), 'chapter'); assert.equal(why('shop:nope'), 'max'); assert.equal(why('gear:constructor'), 'max'); assert.equal(why('tal:constructor'), 'max'); assert.equal(why(undefined), 'max'); assert.equal(why('plaza:tiger'), 'max'); assert.equal(why('plaza:piano'), 'max'); assert.equal(why('fest'), 'chapter');
  assert.equal(why('shop:tea'),'missing'); d.relics.home.parrot = 1; assert.equal(why('shop:tea'),'loan'); d.street.returned.tea = 2;
  assert.equal(buy(d,'shop:tea').ok,true); assert.equal(d.street.shops.tea,1); assert.equal(why('plaza:lamp'),'chapter'); d.story.ch = 2;
  assert.equal(buy(d, 'shop:tea').ok, true); assert.equal(why('shop:tea'), 'here'); buy(d, 'plaza:lamp', 2); assert.equal(why('plaza:chess'), 'queue'); assert.equal(why('gear:shoes'), null); assert.deepEqual(d.street.build.map((b) => [b.k, b.id, b.to, b.at, b.on]), [['shop', 'tea', 2, 0, 1], ['plaza', 'lamp', 1, 2, 1]]);
  SOON.add('shop:grocer'); d.street.build = []; assert.equal(why('shop:grocer'), 'soon'); SOON.clear(); d.street.shops.tea = 2; assert.equal(price(d,'shop:tea'),3 * ECO.ruler[1]); assert.equal(buy(d,'shop:tea').ok,true); assert.equal(d.street.build[0].to,3); d.street.build = []; d.street.shops.tea = 3; assert.equal(price(d, 'shop:tea'), 0); assert.equal(why('shop:tea'), 'max');
  d.story.ch = 8; d.story.ended = true; assert.equal(why('fest'), null); assert.equal(price(d, 'fest'), 900000); buy(d, 'fest'); buy(d, 'fest'); assert.equal(d.street.fest, 2);
});
test('付钱：装备当场生效，买不了的一分不动；State 和存档都收', () => {
  const d = fresh(), C = GEAR.cargo.price[0]; d.cash = C; const r = buy({ d }, 'gear:cargo'); assert.ok(r.ok); assert.equal(r.lv, 1); assert.equal(d.gear.cargo, 1); assert.equal(d.cash, 0); const before = JSON.stringify(d); assert.equal(buy(d, 'gear:cargo').ok, false); assert.equal(buy(d, 'shop:club').ok, false); assert.equal(buy(d, 'tal:calm').ok, false); assert.equal(JSON.stringify(d), before);
  d.cash = 1e9; for (const id of GEAR_IDS) while (buy(d, 'gear:' + id).ok); assert.equal(Object.values(d.gear).reduce((a, b) => a + b), 109); assert.equal(price(d, 'gear:cargo'), 0); assert.equal(canBuy(d, 'gear:cargo').why, 'max');
});
test('技能：花点数不花钱，点数用完就说没点了，一样最多五级', () => {
  const d = fresh(); d.cash = 1000; assert.equal(canBuy(d, 'tal:power').why, 'point'); d.xp = need(1); assert.ok(buy(d, 'tal:power').ok); assert.equal(buy(d, 'tal:power').lv, 2); assert.equal(canBuy(d, 'tal:power').why, 'point'); assert.equal(d.cash, 1000); d.xp = 1e6; while (buy(d, 'tal:power').ok); assert.equal(d.tal.power, TALENTS.power.max); assert.equal(canBuy(d, 'tal:power').why, 'max');
});
test('下一级 next：每样每级都有一句现在、一句以后，两句不一样，字里没有 NaN；满级两句一样', () => {
  const d = fresh(); d.xp = 1e6; const bad = [], KEYS = [...GEAR_IDS.map((x) => 'gear:' + x), ...TALENT_IDS.map((x) => 'tal:' + x), ...SHOP_IDS.map((x) => 'shop:' + x), ...PLAZA_BUY.map((x) => 'plaza:' + x)];
  for (const key of KEYS) { const [kind, id] = key.split(':'), max = next(d, key).max; for (let lv = kind === 'shop' && id === 'garage' ? 1 : 0; lv <= max; lv++) {
    if (kind === 'gear') d.gear[id] = lv; else if (kind === 'tal') d.tal[id] = lv; else if (kind === 'shop') d.street.shops[id] = lv; else if (lv) d.street.plaza[id] = { at: 0, on: 1 }; else delete d.street.plaza[id];
    const n = next(d, key), all = [...n.say, n.gain, n.name, n.roll(0), n.roll(.37), n.roll(1)].join('|'); if (/NaN|undefined|null|Infinity|\d\.\d{3}/.test(all)) bad.push(`${key} ${lv}：${all}`); if (n.lv !== lv || n.full !== (lv === max)) bad.push(`${key} ${lv} 级数不对`); if ((n.say[0] === n.say[1]) !== n.full) bad.push(`${key} ${lv}：${n.say.join(' → ')}`); if (!n.full && !n.gain) bad.push(`${key} ${lv} 没说多了什么`);
    if (kind === 'gear' && n.newLookIn !== null && GEAR[id].look[GEAR[id].at.indexOf(lv + n.newLookIn)] !== n.newLook) bad.push(`${key} ${lv} 新样`);
  } }
  assert.deepEqual(bad, []); assert.equal(next(d, 'gear:nope'), null);
});
test('装备和技能每一级都改属性，修店只改道具，不再给常驻加成', () => {
  const d = fresh(); for (const id of GEAR_IDS) for (let lv = 0; lv < GEAR[id].max; lv++) { d.gear[id] = lv; const a = stats(d); d.gear[id] = lv + 1; const b = stats(d); assert.ok(Object.keys(a).some((k) => a[k] !== b[k]), `${id} ${lv + 1} 级什么都没变`); } d.gear = fresh().gear;
  for (const id of TALENT_IDS) for (let lv = 0; lv < 5; lv++) { d.tal[id] = lv; const a = stats(d); d.tal[id] = lv + 1; const b = stats(d); assert.ok(Object.keys(a).some((k) => a[k] !== b[k]), `${id} ${lv + 1} 级什么都没变`); } d.tal = fresh().tal;
  for (const id of SHOP_IDS) for (let lv = 0; lv < 3; lv++) { if (id === 'garage' && !lv) continue; d.street.shops[id] = lv; const a = stats(d); d.street.shops[id] = lv + 1; const b = stats(d); assert.deepEqual(b,a,id + ' 不该永久改属性'); assert.equal(next(d,'shop:' + id).lv,lv + 1); }
});
test('新买的：记到下一单结算为止，报的是现在这一级', () => { const d = fresh(); d.cash = 5e5; buy(d, 'gear:backpack'); buy(d, 'gear:backpack'); buy(d, 'shop:tea'); const [x, ...more] = newly(d); assert.deepEqual(more, []); assert.deepEqual([x.key, x.from, x.to], ['gear:backpack', 0, 2]); assert.equal(x.text, next(d, 'gear:backpack').say[0]); });
test('最新的银行跟着章走，没做好的跳过', () => {
  const d = fresh(); for (let ch = 1; ch <= 8; ch++) { d.story.ch = ch; assert.equal(newest(d), banks()[Math.min(ch, 6) - 1].id); } SOON.add('place:reserve'); assert.equal(newest(d), 'museum'); SOON.clear();
});
test('数字块不重名：每个文件的导出都到得了 tune.js', async () => {
  const seen = {}; for (const f of readdirSync(new URL('../src/data/tune/', import.meta.url))) { const m = await import('../src/data/tune/' + f); for (const k of Object.keys(m)) { assert.ok(!seen[k], `${k} 在 ${seen[k]} 和 ${f} 里各有一份`); seen[k] = f; assert.equal(TUNE[k], m[k], `${k} 没有从 tune.js 转出来`); } }
  assert.ok(Object.keys(seen).length > 20);
});
test('售价文字：按货的底价乘出来是人看得懂的数', () => { for (const id in LOOT) for (const m of [.6, 1, 3.1]) { const t = fmt(LOOT[id].value * m); assert.ok(t && !/NaN|undefined|Infinity/.test(t), `${id} ${t}`); } });

// —— 整局推演：真抽卡、真开单、真结算、真花钱，只有“银行里发生了什么”是填的（tools/pace.mjs → { ended, jobs 到结局几单, dry 最久连着几单没买 }）
test('整局推演 200 局：四种买法都到结局；照着“下一步”修街的 55–70 单，只顾买装备的慢一些，但不会卡在第一章', async () => {
  const { sim } = await import(new URL('./pace.mjs', import.meta.url)), mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  for (const style of ['even', 'street', 'van', 'cheap']) {
    const R = Array.from({ length: 50 }, (_, i) => sim('普通', i + 1, { style })), jobs = mid(R.map((r) => r.end?.job ?? 999)), one = mid(R.map((r) => r.log.filter((x) => x.ch === 1).length)), dry = mid(R.map((r) => r.dry)); assert.ok(R.every((r) => r.end), style);
    const slow = style === 'van' || style === 'cheap'; assert.ok(jobs >= 55 && jobs <= (slow ? 85 : 70), `${style} 中位 ${jobs} 单`); assert.ok(one <= (slow ? 14 : 12), `${style} 第一章 ${one} 单`); if (!slow) assert.ok(dry <= 9, `${style} 最久 ${dry} 单没买`); // 只买装备的到后面全买满了，没东西可买，不查
  }
});
test('成长推演：普通人每次回来买得起两样以上，前六章没有连着三单什么都买不起，没有哪一单买掉一整章', async () => { const { play, check, dry } = await import(new URL('./sim/grow.mjs', import.meta.url)); const runs = Array.from({ length: 50 }, (_, i) => play('普通', i + 1)); assert.deepEqual(check(runs), []);
  // 和 grow --all 40 的普通玩家用同一批种子，支出只算结局前实际掏的钱。
  const sample = runs.slice(0,40), mid = a => a.sort((x,y) => x-y)[a.length >> 1], cost = sample.flat().reduce((s,x) => s+x.spent,0) / sample.length;
  assert.ok(Math.abs(cost / 17388125 - 1) <= .015, `普通玩家平均支出 ${cost}`);
  assert.ok(Math.abs(mid(sample.map(r => r.length)) / 65 - 1) <= .03);
  const gaps = sample.map(dry).sort((x,y) => x-y); assert.ok(gaps[20] <= 1 && gaps[36] <= 2);
  assert.ok([1,2].includes(mid(sample.map(r => r[0].n))));
  // 同一批空档打到结局，旧版普通人每局平均到手 3,874,332.18，报馆买照以后 3,977,147.36。货款和奖金都进账。上一版 3,776,217.34；本版头四单按空手定，前期升级变少，后续装备和技能的进度也跟着变。
  const mean = runs.flat().reduce((a, x) => a + x.total, 0) / runs.length;
  assert.ok(mean <= 3874332.18 * 5 * 1.03, `平均到手 ${mean}，涨幅不能超过 3%`); assert.equal(mean, 17561919.16); });
