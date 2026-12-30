// 老街进度：几处、脚手架、揭幕、三级店、凑套：node --test tools/progress.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOPS, SHOP_IDS, PLAZA, PLAZA_BUY, RELICS, RELIC_IDS, SETS, SITES, PART_IDS, PARTS } from '../src/data/street.js';
import { SPECIALS } from '../src/data/special.js';
import { banks, placeOf } from '../src/data/places.js';
import { SOON, ready } from '../src/data/ready.js';
import { STREET } from '../src/data/tune.js';
import { fresh } from '../src/game/fresh.js';
import { buy, canBuy } from '../src/game/eco.js';
import { cat, landed, queue, sets, shopLv, sites } from '../src/game/progress.js';
import { MAPS } from '../src/data/maps/index.js';
import { closeNight, tonight } from '../src/game/relics.js';

const SOON0 = [...SOON]; SOON.clear(); // 测规矩，当全部内容都做好了
const rich = (ch = 7) => { const d = fresh(0); d.cash = 1e9; d.story.ch = ch; return d; };
/** 打完一单回街 */
const returned = (d,...ids) => { for(const id of ids) { d.relics.home[SHOPS[id].relic] = 1; d.street.returned[id] = 1; } };
const back = (d) => { d.stat.runs++; return landed(d, d.stat.runs); };

test('街上正好 40 处，开局 1 处，只增不减，买完送完搬完是 40', () => {
  const d = rich(); assert.equal(SITES, 40); assert.equal(sites(d), 1); let n = 1; const step = () => { back(d); assert.ok(sites(d) >= n); n = sites(d); };
  returned(d,...SHOP_IDS); const keys = [...SHOP_IDS.flatMap((id) => (id === 'garage' ? ['shop:garage'] : ['shop:' + id, 'shop:' + id])), ...PLAZA_BUY.map((id) => 'plaza:' + id)]; let guard = 200; while (keys.length && guard--) { for (const k of keys.slice()) if (buy(d, k).ok) keys.splice(keys.indexOf(k), 1); step(); }
  assert.equal(keys.length, 0); assert.equal(n, 1 + 1 + 14 + 10); for (const id of SHOP_IDS) { assert.ok(buy(d,'shop:'+id).ok); step(); } assert.equal(n,34); for (const id of RELIC_IDS) { d.relics.home[id] = 1; step(); } assert.equal(n, 26 + 8 + 4); for (const id in SPECIALS) { d.special.done[id] = 1; step(); } assert.equal(n, SITES); for (const id of SHOP_IDS) assert.equal(shopLv(d, id), 3); assert.equal(Object.keys(d.street.plaza).length, Object.keys(PLAZA).length);
});
test('脚手架：一晚最多两处，结局后放宽，底子不占', () => {
  const d = rich(); d.street.shops.tea = d.street.shops.grocer = 1; assert.deepEqual([queue(d).max, queue(d).free], [STREET.siteMax, STREET.siteMax]); assert.ok(buy(d, 'shop:tea').ok); assert.ok(buy(d, 'plaza:lamp', 1).ok); assert.equal(queue(d).free, 0); assert.equal(canBuy(d, 'shop:grocer').why, 'queue'); assert.ok(buy(d, 'gear:cargo').ok); back(d); assert.equal(queue(d).free, STREET.siteMax); assert.deepEqual(d.street.plaza.lamp, { at: 1, on: 1 }); d.story.ended = true; assert.equal(queue(d).max, STREET.siteMaxAfter); assert.ok(STREET.siteMaxAfter > STREET.siteMax);
});
test('三级店：先找回老物件、试过借货，修店立刻开张，二、三级各付一次钱隔晚揭幕', () => {
  const d = rich(), key = 'shop:tea'; assert.equal(canBuy(d,key).why,'missing'); d.relics.home.parrot = 1; assert.equal(canBuy(d,key).why,'loan'); returned(d,'tea');
  assert.ok(buy(d,key).ok); assert.equal(shopLv(d,'tea'),1); assert.deepEqual(back(d),[]);
  for (const from of [1,2]) { const cash = d.cash, price = canBuy(d,key).cost; assert.ok(price > 0 && buy(d,key).ok); assert.equal(cash-d.cash,price); assert.equal(shopLv(d,'tea'),from); assert.deepEqual(back(d),[{ k:'shop',id:'tea',from,to:from+1 }]); assert.deepEqual(back(d),[]); }
  assert.equal(shopLv(d,'tea'),3); assert.equal(canBuy(d,key).why,'max');
});
test('揭幕叫两次只推一次；没到点的工地不动', () => {
  const d = rich(); d.street.shops.tea = 1; buy(d, 'shop:tea'); buy(d, 'plaza:chess'); d.special.done.casino = 1; d.relics.home.piano = 1; assert.equal(landed(d, 0).length, 2); assert.equal(d.street.build.length, 2); d.stat.runs = 1; const first = landed(d, 1); assert.deepEqual(first.map((x) => x.k + ':' + x.id).sort(), ['plaza:chess', 'shop:tea']); assert.deepEqual(landed(d, 1), []); assert.equal(d.street.show.length, 4);
});
test('没做好的摆设先不摆，做好以后下一单自动补上', () => { const d = rich(); d.special.done.casino = 1; SOON.add('plaza:tiger'); assert.deepEqual(back(d), []); SOON.clear(); assert.deepEqual(back(d), [{ k: 'plaza', id: 'tiger', at: 0 }]); });
test('四套十二件一件不多一件不少，凑齐才算', () => {
  const all = Object.values(SETS).flatMap((s) => s.items); assert.deepEqual([...all].sort(), [...RELIC_IDS].sort()); const d = rich(); assert.deepEqual(sets(d), []); for (const id of SETS.band.items) d.relics.home[id] = 1; assert.deepEqual(sets(d), ['band']);
  for (const [id, s] of Object.entries(SETS)) { assert.ok(SPECIALS[s.opens]); for (const r of s.items) assert.equal(RELICS[r].set, id); } for (const id of SHOP_IDS) assert.equal(RELICS[SHOPS[id].relic].home, id); for (const r of RELIC_IDS) { assert.ok(banks().some((p) => p.id === RELICS[r].from)); assert.ok(RELICS[r].home === 'plaza' ? PLAZA[r].relic === r : SHOPS[RELICS[r].home].relic === r); }
});
test('金猫：纸箱猫从第一单到回家前，部件一章一件', () => { const d = rich(); assert.deepEqual(cat(d), { parts: [], box: false, home: 0 }); d.stat.runs = 1; d.story.got.coin = 1; assert.deepEqual(cat(d), { parts: ['coin'], box: true, home: 0 }); d.story.home = 63; assert.equal(cat(d).box, false); assert.deepEqual(PART_IDS.map((id) => PARTS[id].from), banks().map((p) => p.id)); });
test('老物件：一家两件按次序出，三晚保底', () => {
  const on = { on: ['relic'] }, d = rich(), run = (relic, o = {}) => ({ no: 5, place: placeOf('corner'), relic: { state: 'hint', ...relic }, quit: false, alarmAt: 30, rooms: { opened: 0 }, ...o });
  assert.deepEqual(tonight(d, 'corner', on), { id: 'pot', night: 1 }); assert.deepEqual(tonight(d, placeOf('corner'), on), { id: 'pot', night: 1 }); for (const [pl, o] of [[{ on: [] }], [{ ...on, big: 'coin' }], [{ ...on, mini: 'mini1' }], [{ ...on, act: 1 }], [{ ...on, lamp: 'fly' }], [on, { chain: true }]]) assert.equal(tonight(d, 'corner', pl, o), null); assert.equal(tonight(d, 'casino', on), null);
  for (const night of [1, 2]) { assert.equal(closeNight(d, run(tonight(d, 'corner', on)), { ok: true }), 'heard'); assert.equal(d.relics.heard.pot, night); } const third = tonight(d, 'corner', on); assert.equal(third.night, 3); assert.equal(closeNight(d, run(third), { ok: false }), 'home'); assert.equal(d.relics.home.pot, 5); assert.equal(d.relics.heard.pot, undefined); assert.deepEqual(tonight(d, 'corner', on), { id: 'parrot', night: 1 });
  assert.equal(closeNight(d, run({ id: 'parrot', night: 1, state: 'van' }), { ok: true }), 'home'); assert.equal(tonight(d, 'corner', on), null); const e = rich(), r1 = { id: 'pot', night: 1 };
  assert.equal(closeNight(e, run({ ...r1, state: 'van' }), { ok: false }), 'heard', '装上车又在路上丢了，也算一晚'); assert.equal(closeNight(e, run(r1, { alarmAt: null }), { ok: true }), null, '铃没响、也没翻三间：没听见'); if (MAPS.corner.rooms.length) assert.equal(closeNight(e, run(r1, { alarmAt: null, rooms: { opened: 3 } }), { ok: true }), 'heard', '翻开三间就听见了');
  assert.equal(closeNight(e, run(r1), { ok: false, empty: true }), null); assert.equal(closeNight(e, run(r1, { quit: true }), { ok: false }), null); assert.equal(closeNight(e, run({ ...r1, night: 3 }, { quit: true }), { ok: false }), null); SOON.add('relic:pot'); assert.equal(tonight(rich(), 'corner', on).id, 'parrot'); SOON.clear();
});
test('没做好的名单里每一条都认得，开局三样不在里面', () => { assert.equal(new Set(SOON0).size, SOON0.length); for (const k of SOON0) assert.match(k, /^(beat|treat|place|big|relic|shop|plaza|kit):[\w.]+$/); for (const k of ['place:corner', 'kit:rabbit']) assert.ok(!SOON0.includes(k)); for (const k of SOON0) { const [t, id] = k.split(':'), T = { relic: RELICS, shop: SHOPS, plaza: PLAZA }[t]; if (T) assert.ok(T[id], k); } assert.ok(ready('shop', 'tea')); });
