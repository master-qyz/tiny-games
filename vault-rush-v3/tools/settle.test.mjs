// 结算：每种结局、只算一次、摘要字段一个不少、开机处理没回来的那一单：node --test tools/settle.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { placeOf } from '../src/data/places.js';
import { SETS, SHOPS } from '../src/data/street.js';
import { BIGJOBS } from '../src/data/bigjobs.js';
import { SOON } from '../src/data/ready.js';
import { GEAR_IDS } from '../src/data/gear.js';
import { CHAIN, ECO, FINALE, LAMP, LOSS, TAL, XP } from '../src/data/tune.js';
import { fresh } from '../src/game/fresh.js';
import { canBuy, par } from '../src/game/eco.js';
import { points } from '../src/game/level.js';
import { sites } from '../src/game/progress.js';
import { stats } from '../src/game/stats.js';
import { createRun } from '../src/game/run.js';
import { closeOut, depart, grossOf, isEmpty, resumeOut, settle } from '../src/game/settle.js';

SOON.clear(); // 测规矩，当全部内容都做好了
const clone = (o) => JSON.parse(JSON.stringify(o)), NOPLAN = { beat: null, treat: null, on: [], big: null, act: 0, mini: null, lamp: null, fixed: null };
/** 打过几单、面馆开着的存档 */
const save = (ch = 2, o = {}) => { const d = fresh(0); Object.assign(d, { seed: 5, cash: 5000 }, o); d.story.ch = ch; d.stat.runs = d.stat.wins = 4; d.street.shops.noodle = 1; return d; };
const card = (place = 'corner', o = {}) => ({ id: 'x', place, kind: 'bank', tier: 1, manifest: 'plain', seed: 99, hint: null, hits: false, bounty: null, pay: 0, shadow: null, badge: null, script: null, ...o });
/** 造一单。value 平均分成 n 件；end：win 逃掉 | bust 银行里被抓 | road 路上没逃掉 | quit | leap 扑车逃掉 */
function job(d, { c = card(), plan = {}, value = 100000, n = 4, end = 'win', take, chain, relic = null, ...o } = {}) {
  const r = createRun(d, c, { take, chain, force: { relic, plan: { ...NOPLAN, ...plan } } }); for (let i = 0; i < n; i++) r.cargo.push({ type: i ? 'cash' : 'gold', name: i ? '钞票' : '金条', value: value / n, n: 1, slots: .5 });
  r.how = { bust: 'busted', quit: 'quit', leap: 'leap' }[end] || 'door'; r.busted = end === 'bust'; r.quit = end === 'quit'; r.escaped = end === 'win' || end === 'leap'; r.used = 100; r.roadSecs = 80.4; r.alarmAt = 60; return Object.assign(r, o);
}
const go = (d, o) => settle(d, job(d, o));

test('得手：钱到账，统计、地点、小票都对', () => {
  const d = save(), r = job(d, { lost: 15000, nearMiss: 3, nearCash: 3000 }), s = settle(d, r); assert.equal(s.ok, true); assert.equal(s.gross, 100000); assert.equal(s.lost, 15000); assert.equal(s.net, 85000); assert.deepEqual(s.near, { n: 3, v: 3000 }); assert.equal(s.total, 88000); assert.equal(d.cash, 93000); assert.deepEqual(s.cash, { before: 5000, after: 93000 }); assert.equal(d.earned, 88000); assert.equal(s.secs, 180);
  assert.deepEqual(d.places.corner, { runs: 1, wins: 1, best: 88000, jack: 0 }); assert.deepEqual([d.stat.runs, d.stat.wins, d.stat.busts, d.stat.secs, d.stat.bestHaul], [5, 5, 0, 180, 88000]); assert.deepEqual(d.stat.loot, { gold: 1, cash: 3 }); assert.deepEqual(d.stat.pay.map((p) => p.slice(0, 5)), [[2, 0, 1, 88000, 180]]); assert.ok(d.stat.pay[0][5] > 0, '得手记手气'); assert.equal(s.stunt.v, 0); assert.deepEqual(s.lines.map((l) => [l.type, l.n, l.value]).sort(), [['cash', 3, 75000], ['gold', 1, 25000]]); assert.equal(s.best, false); assert.equal(go(d, { value: 900000 }).best, true); assert.equal(s.no, 5);
});
test('同一单结算两次只算一次，第二次原样给回', () => { const d = save(), r = job(d), a = settle(d, r), was = JSON.stringify(d); assert.equal(settle(d, r), a); assert.equal(JSON.stringify(d), was); assert.equal(r.sum, a); assert.equal(r.settled, true); });
test('失手：银行里、路上都留六成，照样换牌、街上照样揭幕', () => {
  for (const end of ['bust', 'road']) { const d = save(); d.street.build = [{ k: 'shop', id: 'tea', to: 1, at: 0, on: 5 }]; d.night.cards = [card()]; const no = d.night.no, s = go(d, { end, nearMiss: 2, nearCash: 2500 }); assert.equal(s.ok, false); assert.equal(s.kept, LOSS.keep); assert.equal(s.net, 60000); assert.equal(s.near.v, 0); assert.equal(d.cash, 65000); assert.equal(d.stat.busts, 1); assert.equal(d.places.corner.wins, 0); assert.equal(d.places.corner.best, 0); assert.equal(d.street.shops.tea, 1); assert.equal(s.show.length, 1); assert.equal(d.night.no, no + 1); assert.equal(s.snap.roadBust, end === 'road'); assert.equal(d.stat.bestHaul, 0); assert.deepEqual(d.stat.loot, {}); }
});
test('中途退出：第一次留六成，同一副牌再退对折、再对折；不换牌、不算单数，揭幕照样', () => {
  const d = save(); d.night.cards = [card()]; d.street.build = [{ k: 'shop', id: 'tea', to: 1, at: 0, on: 5 }]; const got = []; for (let i = 0; i < 3; i++) got.push(go(d, { end: 'quit' }).net); assert.deepEqual(got, [60000, 30000, 15000]); assert.equal(d.night.quits, 3); assert.equal(d.night.no, 0); assert.ok(d.night.cards); assert.deepEqual([d.stat.runs, d.stat.quits, d.stat.busts], [4, 3, 0]); assert.deepEqual(d.places, {}); assert.deepEqual(d.stat.pay, []); assert.equal(d.street.shops.tea, 1); assert.deepEqual(d.hand.last, {}); assert.equal(d.special.n, fresh().special.n);
  go(d); assert.equal(d.night.quits, 0); assert.equal(d.night.no, 1); assert.equal(go(d, { end: 'quit' }).net, 60000);
});
test('点灯那晚中途退出也一样：同一副牌再退对折，不能一直按六成刷', () => {
  const d = save(), quit = () => go(d, { end: 'quit', c: { ...card(), kind: 'lamp' }, plan: { lamp: 'fly' } }).net, a = quit(), b = quit(); assert.equal(d.night.quits, 2); assert.ok(Math.abs(b - a / 2) <= 1, `${a} → ${b}`);
});
test('空车：不给钱不罚钱，不算得手也不算失手，照样揭幕；同一副牌留着', () => { const d = save(); d.street.build = [{ k: 'plaza', id: 'lamp', to: 1, at: 1, on: 5 }]; const s = go(d, { n: 0, end: 'win' }); assert.equal(s.empty, true); assert.equal(s.ok, false); assert.equal(s.total, 0); assert.equal(d.cash, 5000); assert.deepEqual([d.stat.runs, d.stat.wins, d.stat.busts], [5, 4, 0]); assert.ok(d.street.plaza.lamp); assert.equal(d.night.no, 0); assert.equal(d.night.quits, 0); assert.deepEqual(d.places, {}); });
test('只有老物件、只有大活那件都不算空车', () => { const d = save(), r = job(d, { n: 0 }); assert.equal(isEmpty(r), true); r.relic = { id: 'pot', night: 1, state: 'held' }; assert.equal(isEmpty(r), true); r.relic.state = 'van'; assert.equal(isEmpty(r), false); r.relic = null; r.bigHome = true; assert.equal(isEmpty(r), false); r.bigHome = false; r.cargo.push({ type: 'relic', value: 0, free: true }); assert.equal(isEmpty(r), true); });
test('第一单只逛装备，面馆还没开张；钱不够买一两样的，街坊凑个红包', () => {
  const d = fresh(0); d.seed = 5; const a = settle(d, job(d, { value: 15000, end: 'bust', n: 2 })); assert.equal(d.street.shops.noodle, 0); assert.equal(d.cash, ECO.gift[1]); assert.equal(d.street.owe, 0); assert.deepEqual(a.show.map((x) => x.k), ['box']); assert.deepEqual(a.bill.map((x) => [x.id, x.v]), []); const g0 = a.extra.find((x) => x.id === 'gift'); assert.equal(g0.v, ECO.gift[1] - 9000); assert.equal(a.total, 9000 + g0.v, '到手里含红包，不含面馆'); assert.equal(a.cash.after, d.cash);
  const b = go(d, { value: 200000 }); assert.deepEqual(b.bill, []); assert.ok(!b.extra.some((x) => x.id === 'gift')); assert.ok(b.show.every((x) => x.k !== 'box'));
  const e = fresh(0); go(e, { value: 750000 }); assert.equal(e.cash, 750000); const m = fresh(0); go(m, { value: 10500 }); assert.equal(m.cash, ECO.gift[0]); assert.equal(GEAR_IDS.filter((id) => canBuy(m, 'gear:' + id).ok).length,2);
  const q = fresh(0); go(q, { end: 'quit' }); assert.equal(q.street.shops.noodle, 0, '退出不开张'); assert.equal(q.street.show.length, 0); assert.equal(q.xp, 0); const g = fresh(0); g.look.gift = 1; assert.ok(go(g).show.some((x) => x.k === 'gift')); assert.equal(g.look.gift, 2);
});
test('老存档里面馆还没开的：付不起就赊，以后每单先还，钱永远不为负', () => {
  const cost = SHOPS.noodle.price[0], d = fresh(0); d.stat.runs = 2; d.street.owe = cost; go(d, { value: 6500, end: 'bust', n: 2 }); assert.equal(d.cash, 0); assert.equal(d.street.owe, cost - 3900); const b = go(d, { value: 26000 }); assert.equal(b.owe, Math.min(26000,cost - 3900)); assert.equal(d.cash, 26000 - b.owe); go(d, { value: 60000 }); assert.equal(d.street.owe, 0); assert.equal(d.cash, 3900 + 86000 - cost);
});
test('经验：得手、失手都有，第一单得手一定升一级，升一级两点；退出没有', () => {
  const d = fresh(0), a = go(d, { value: 9000 }); assert.equal(a.xp.lv0, 1); assert.ok(a.xp.ups >= 1); assert.equal(a.xp.pts, a.xp.ups * XP.points); assert.equal(d.xp, a.xp.n); assert.equal(points(d), a.xp.pts); assert.deepEqual([a.xp.bar1.lv, a.snap.xp.lv1], [a.xp.lv1, a.xp.lv1]); const was = d.xp, b = go(d, { end: 'bust' }); assert.ok(b.xp.n > 0 && b.xp.n < a.xp.n); assert.equal(d.xp, was + b.xp.n); assert.equal(go(d, { end: 'quit' }).xp, null); assert.equal(d.xp, was + b.xp.n);
});
test('店铺不再加成，技能、摆设、通缉加成：一样一行，加起来就是多出来的钱；失手没有通缉加成，保住的更多', () => {
  const d = save(5); Object.assign(d.street.shops, { grocer: 2, gallery: 1, laundry: 3 }); d.street.plaza = { lamp: { at: 0, on: 1 }, chess: { at: 0, on: 1 } }; d.xp = 1e4; Object.assign(d.tal, { apprais: 2, outlaw: 1, insure: 1 }); const s = go(d, { stars: 3 }), v = Object.fromEntries(s.extra.map((x) => [x.id, x.v])); assert.equal(s.net, 100000);
  assert.deepEqual(v, { star: 100000 * 3 * (ECO.star + TAL.outlaw.star), apprais: 100000 * 2 * TAL.apprais.sell, plaza: 2000 }); assert.equal(s.total, 100000 + Object.values(v).reduce((a, b) => a + b)); assert.equal(+stats(d).sell.toFixed(4), +(2 * TAL.apprais.sell + .02).toFixed(4), '分开列的几行和属性表上的总数一致');
  const b = go(d, { stars: 3, end: 'bust' }); assert.equal(+b.kept.toFixed(3), +(LOSS.keep + TAL.insure.keep).toFixed(3)); assert.ok(!b.extra.some((x) => x.id === 'star')); const r = job(d); r.cargo = [{ type: 'jewel', name: '珠宝', value: 23000, n: 1, slots: 1 }, { type: 'cash', name: '钞票捆', value: 1000, n: 1, slots: .125 }]; assert.ok(!settle(d, r).extra.some((x) => x.id === 'gallery'));
});
test('只差修街又连着几单没动工：修不起的街坊帮，修得起的留给玩家自己按；说好下一单揭幕，就真的等下一单', () => {
  const [n3, n5] = ECO.help, mk = (o = {}) => { const d = fresh(0); d.stat.runs = 9; d.relics.home = { pot:4,parrot:8 }; d.street.returned.tea = 9; d.night.no = 10; d.street.shops.noodle = 1; for (const x of ['wok','tray','call']) d.story.seen['corner.'+x] = 1; for (const k of ['cover', 'alarm', 'relic', 'kick', 'corner.tier2', 'corner.tier3']) d.story.seen[k] = 1; return Object.assign(d, o); }, poor = (d) => { const s = go(d); d.cash = 0; return s; };
  const a = mk(), n = sites(a), R = Array.from({ length: n3 + 1 }, () => { a.cash = -1e6; const s = go(a); return s; }); assert.deepEqual(R.map((s) => !!s.folk), [...Array(n3-1).fill(false),true,false]); void poor; assert.equal(R[n3 - 1].folk.startsWith('shop:'), true); assert.ok(!R[n3 - 1].show.some((x) => x.k === 'shop'), '街坊动手那一单不揭幕'); assert.ok(R[n3].show.some((x) => x.k === 'shop'), '下一单回来才揭幕'); assert.equal(sites(a), n + 1);
  const b = mk({ cash: 1e6 }), Q = Array.from({ length: n5 }, () => go(b)); assert.deepEqual(Q.map((s) => !!s.folk), [...Array(n5-1).fill(false),true], '钱够的先让玩家自己修，一直不修才帮');
  const c = mk(); c.street.build.push({ k: 'plaza', id: 'lamp', to: 1, at: 0, on: 99 }); go(c); assert.equal(c.street.idle, 0);
});
test('擦车和车技分开记：两样加起来还是路上挣的那些；镇店货只有头一回算“首次到手”', () => {
  const d = save(), s = go(d, { nearMiss: 2, nearCash: 21360, stunts: 5, stuntCash: 18360 }); assert.deepEqual([s.near, s.stunt], [{ n: 2, v: 3000 }, { n: 5, v: 18360 }]); assert.equal(s.total, 100000 + 21360); assert.deepEqual([s.snap.nearCash, s.snap.stunts, s.snap.stuntCash], [3000, 5, 18360]); assert.deepEqual(go(d, { nearMiss: 2, nearCash: 4500, stunts: 1, stuntCash: 1500, end: 'bust' }).stunt, { n: 0, v: 0 });
  const t = () => { const r = job(d); r.cargo.push({ type: 'trophy', name: '金币', value: 3000, n: 1, slots: 4 }); return settle(d, r).snap; }; assert.deepEqual([t().firstJack, t().firstJack], [true, false]);
});
test('委托：接了、做到了、得手才给', () => { const c = card('corner', { bounty: 'silent', pay: 20000 }), t = (o) => { const s = go(save(), { c, ...o }); return [s.job.ok, s.job.v, s.total]; }; assert.deepEqual(t({ take: true, jobOk: true }), [true, 20000, 120000]); assert.deepEqual(t({ take: true, jobOk: false }), [false, 0, 100000]); assert.deepEqual(t({ take: false, jobOk: true }), [false, 0, 100000]); assert.deepEqual(t({ take: true, jobOk: true, end: 'bust' }), [false, 0, 60000]); });
test('整车加成进总价、跟着没收，不重复加', () => { const d = save(), w = { mul: 1.2, bonus: 5000, lines: [{ label: '满载', v: 5000 }, { label: '没用', v: 0 }] }, r = job(d, { whole: w }); assert.equal(grossOf(r), 125000); const s = settle(d, r); assert.equal(s.total, 125000); assert.deepEqual(s.extra, [{ label: '满载', v: 5000 }]); assert.equal(go(save(), { whole: w, end: 'bust' }).net, 75000); assert.equal(go(save(), { lost: 1e9 }).total, 0); });
test('老物件：三晚一定到家，凑齐一套推一条并开特殊地点', () => {
  const d = save(), n = (night, o = {}) => go(d, { relic: { id: 'pot', night }, ...o }); assert.ok(!n(1).show.some((x) => x.k === 'relic')); assert.equal(d.relics.heard.pot, 1); assert.equal(n(2, { end: 'bust' }).snap.heard, 'pot'); assert.equal(d.relics.heard.pot, 2); const s = n(3, { end: 'bust' }); assert.ok(s.show.some((x) => x.k === 'relic' && x.id === 'pot')); assert.equal(s.snap.relic, 'pot'); assert.equal(d.relics.home.pot, 7);
  d.relics.home.parrot = 1; const last = go(d, { relic: { id: 'cannon', night: 1, state: 'van' }, c: card('savings') }), r2 = job(d, { relic: { id: 'cannon', night: 1 }, c: card('savings') }); void last; r2.relic.state = 'van'; const s2 = settle(d, r2); assert.deepEqual(s2.show.filter((x) => x.k === 'set'), [{ k: 'set', id: 'band' }]); assert.deepEqual(s2.show.filter((x) => x.k === 'special'), [{ k: 'special', id: 'casino' }], '路牌上多了一张'); assert.ok(SETS.band.items.every((id) => d.relics.home[id])); assert.equal(go(d, { relic: { id: 'cannon', night: 3 } }).show.some((x) => x.k === 'relic'), false);
});
test('大活：得手记下部件、进下一章；失手放宽一次，退出不算', () => {
  const id = 'bell', w = BIGJOBS[id], c = card(w.place, { kind: 'big' }), mk = () => { const d = save(w.ch); d.street.shops.garage = 1; return d; }, o = { c, plan: { big: id } }, d = mk(), a = go(d, { ...o, end: 'road', bigHome: true }); assert.equal(a.snap.kind, 'big'); assert.equal(a.snap.part, null); assert.equal(d.story.ease[id], 1); assert.equal(d.story.ch, w.ch); go(d, { ...o, end: 'quit' }); assert.equal(d.story.ease[id], 1);
  const s = go(d, { ...o, bigHome: true }); assert.equal(s.snap.part, id); assert.equal(d.story.got[id], 6); assert.equal(d.story.ch, w.ch + 1); assert.ok(s.show.some((x) => x.k === 'part' && x.id === id)); assert.equal(go(mk(), { ...o, bigHome: false }).snap.part, null); assert.equal(go(mk(), { ...o, n: 0, bigHome: true }).ok, true, '车上只有那一件也算得手');
});
test('小活：街坊凑的钱，不动地点记录、不记进调经济的账', () => { const d = save(7); for (const [mini, x] of [['mini1', {}], ['mini2', { end: 'road', miniOk: true }], ['mini3', { end: 'road', miniOk: true }]]) { const before = d.cash, s = go(d, { c: card('zero', { kind: 'mini' }), plan: { mini }, n: 0, ...x }); assert.equal(s.ok, true, mini); assert.equal(s.empty, false); assert.equal(s.total, Math.round(FINALE.miniPay * par('reserve', 1, 7))); assert.equal(d.cash - before, s.total); assert.equal(s.snap.kind, 'mini'); } assert.deepEqual(d.places, {}); assert.deepEqual(d.stat.pay, []); assert.equal(go(d, { c: card('zero', { kind: 'mini' }), plan: { mini: 'mini2' }, n: 0, miniOk: false }).ok, false); });
test('零号金库三幕、战书不许走结算', () => { const d = save(7); for (const act of [1, 2, 3]) assert.throws(() => go(d, { c: card('zero', { kind: 'zero' }), plan: { act } })); const r = job(d); r.warOf = 'w1'; const was = JSON.stringify(d); assert.throws(() => settle(d, r)); assert.equal(JSON.stringify(d), was); d.out = { no: 1 }; closeOut(d); assert.equal(d.out, null); });
test('连环劫：每站当场结算，得手多一笔、往下数；失手就散；欠着的先还', () => {
  const d = save(6); d.chain = { n: 2, temp: [], used: [], step: 'cards' }; const s = go(d, { chain: true }), more = Math.round(CHAIN.bonus[1] * par('corner', 1, 6)); assert.equal(s.snap.kind, 'chain'); assert.equal(s.snap.stations, 2); assert.equal(s.total, 100000 + more); assert.equal(s.extra.at(-1).over, true); assert.equal(d.chain.n, 3); assert.equal(go(d, { chain: true, end: 'bust' }).net, 60000); assert.equal(d.chain, null);
});
test('灯会：没点亮的目标降一档，最多两档；三幕以外都清出门记号', () => { const d = save(8), o = { c: card('corner', { kind: 'lamp' }), plan: { lamp: 'zz' } }; d.out = { no: 1 }; for (let i = 0; i < 4; i++) { const s = go(d, { ...o, end: 'bust' }); assert.equal(s.snap.kind, 'lamp'); } assert.equal(d.story.lampDim.zz, LAMP.dims); assert.deepEqual(d.hand, { last: {}, cut: {} }); assert.equal(d.night.no, 0, '灯会不换今晚的牌'); assert.equal(d.out, null); go(d, { ...o, end: 'quit' }); assert.equal(d.story.lampDim.zz, LAMP.dims); });
test('牌的记忆：镇店货在哪间、断了哪处，打完才记', () => { const d = save(), r = job(d, { c: card('savings') }); r.hand = { ...r.hand, trophyRoom: 'r2' }; r.chase.cut = 'front'; settle(d, r); assert.deepEqual(d.hand, { last: { savings: 'r2' }, cut: { savings: 'front' } }); });

// ---------- 摘要 ----------
test('摘要 snap：总图 1.5 点名的字段一个不少，个个有出处', () => {
  const d = save(5), c = card('savings', { tier: 2, hint: 'rain', hits: true, seed: 31 }), r = job(d, { c, lost: 10000, nearMiss: 2, nearCash: 1500, end: 'leap', plan: { tier: 2 } });
  r.cargo.push({ type: 'trophy', name: '怀表', value: 50000, n: 1, slots: 4 }, { type: 'relic', value: 0, free: true }); r.kit.signs = ['fly']; Object.assign(r, { overT: 12.5, left: 7, vanFull: true, bestStack: 9, stackFell: 3, swish: 2, hoops: 4, dodges: 5, downs: 6, smashed: 8, loud: 3, quietMax: 44, heavyN: 2, crewN: { bear: 3, rabbit: 5 }, swapped: 4, decoy: 1, rolled: 1, afterBell: 9, wrecks: 2, armorLeft: .4, trips: 6, boxes: 11, perfectArt: 1, stars: 3 });
  const s = settle(d, r), p = s.snap; assert.equal(d.street.snap, p);
  const want = { no: 5, place: 'savings', ch: 5, tier: 2, kind: 'bank', lamp: null, seed: 31, ok: true, busted: false, quit: false, empty: false, secs: 180, overT: 12.5, roadBust: false, lines: s.lines, bonus: s.extra, job: s.job, lost: 10000, retained: 140000, notes: r.notes, net: 140000, gross: 150000, rich: +(150000 / r.par).toFixed(3), over:r.over, spilled:[], kitUse:{}, loan:null, road:r.kit.road, tool2:null, tool3:null, lv:r.kit.lv, returned:null, bill: [], xp: s.xp, used: [], folk: null, full: { bag: false, stack: true, van: true }, grabs: 0, prev: null, pieces: 5, left: 7, vanFull: true, carryMax: 9, fell: 3, swish: 2, sink: 4, dodges: 5, downs: 6, dive: true, smashed: 8, loud: 3, quietMax: 44, heavy: 2, crewItems: 8, crewTop: 'rabbit', jack: { got: true, swapped: 4, decoy: true }, rolled: 1, afterBell: 9, near: 2, wrecks: 2, dent: .4, event: 'rain', signs: ['fly'], kitName: r.kit.name, seat: r.kit.crew.find((x) => x.seat).id, stations: 0, relic: null, heard: null, part: null, fake: false,
    kept: 1, total: 141500 + 140000 * 3 * ECO.star, stars: 3, best: false, cash: s.cash, trips: 6, boxes: 11, perfectArt: 1, nearCash: 1500, stunts: 0, stuntCash: 0, firstJack: true, head: placeOf('savings').head ?? null };
  assert.deepEqual(Object.keys(p).sort(), Object.keys(want).sort()); for (const k in want) assert.deepEqual(p[k], want[k], k); assert.deepEqual(clone(p), clone(p), '存得进 JSON'); for (const k in p) assert.notEqual(p[k], undefined, k); assert.deepEqual([d.stat.jack, d.stat.art, d.stat.hoops, d.stat.bestStack, d.stat.boxes, d.stat.leaps], [1, 1, 4, 9, 11, 1]); assert.equal(d.places.savings.jack, 1);
  const n = go(save(), { c: card('corner', { hint: 'rain', hits: false }) }).snap; assert.equal(n.event, null); assert.equal(n.crewTop, null); for (const k of ['no', 'place', 'name', 'lines', 'snap', 'show', 'total', 'extra', 'gross', 'net', 'near', 'job', 'stars', 'secs', 'cash', 'best', 'kept', 'owe', 'tier', 'ch', 'ok', 'busted', 'quit', 'empty', 'lost']) assert.ok(k in s || k in s.place, 'sum.' + k);
});

// ---------- 关网页 ----------
const away = (d, c, o = {}) => { const r = job(d, { c, n: 0, ...o }); depart(d, r, 1); return r; };
test('出门写 out：第几单、哪张卡、接没接委托、是不是连环劫', () => { const d = save(), c = card('savings', { bounty: 'silent', pay: 9 }); away(d, c, { take: true }); assert.deepEqual(clone(d.out), { no: 5, card: { ...c, head: null, take: true }, chain: false, at: 1 }); });
test('关网页：银行、特殊地点、大活当成两手空空退出，不罚钱、同一副牌', () => {
  for (const [kind, place] of [['bank', 'corner'], ['special', 'casino'], ['big', 'savings']]) { const d = save(3); d.night.cards = [card(place, { kind })]; d.special.card = 'casino'; away(d, d.night.cards[0]); const r = resumeOut(d); assert.equal(r.kind, kind); assert.equal(r.sum.quit, true); assert.equal(r.sum.total, 0); assert.equal(d.cash, 5000); assert.equal(d.out, null); assert.ok(d.night.cards); assert.equal(d.night.quits, 1); assert.equal(d.special.card, 'casino'); assert.equal(d.stat.runs, 4); assert.equal(d.stat.quits, 1); assert.equal(resumeOut(d), null); }
});
test('关网页：小活、零号金库、灯会、战书只清记号，别的一个字不动', () => { for (const kind of ['mini', 'zero', 'lamp', 'war']) { const d = save(8), was = JSON.stringify(d); d.out = { no: 5, card: card(kind === 'lamp' || kind === 'war' ? 'corner' : 'zero', { kind, script: { act: 1 } }), chain: false, at: 1 }; const r = resumeOut(d); assert.equal(r.kind, kind); assert.equal(r.sum, null); assert.equal(JSON.stringify(d), was); } });
test('关网页：连环劫路上关了那一站算没成、到此为止；两站之间关了留给不回家那一页', () => {
  const d = save(6); d.chain = { n: 3, temp: ['horn'], used: ['corner'], step: 'cards' }; const cash = d.cash; away(d, card('savings'), { chain: true }); assert.equal(d.out.chain, true); const r = resumeOut(d); assert.equal(r.sum.quit, true); assert.equal(d.chain, null); assert.equal(d.cash, cash); assert.equal(d.night.quits, 0); const e = save(6); e.chain = { n: 3, temp: [], used: [], step: 'pick' }; assert.equal(resumeOut(e), null); assert.equal(e.chain.n, 3);
});
test('关网页：坏的 out 不罚也不抛错', () => { for (const c of [{}, { place: 'moon' }, { place: 'reserve', kind: 'bank' }, { place: 'corner', kind: 'wat' }, { place: 'corner', kind: 'bank' }]) { const d = save(2); d.out = { no: 5, card: c, at: 1 }; const r = resumeOut(d); assert.ok(r); assert.equal(d.out, null); assert.equal(d.cash, 5000); assert.equal(d.stat.busts, 0); if (c.place === 'reserve') assert.equal(r.sum, null); } });

test('报馆买断：六件真货每件一笔，没交件、翻车、退出、假猫都拿不到，货和手气另算', () => {
  for (const [big, { ch, place }] of Object.entries(BIGJOBS)) {
    const fee = Math.round(ECO.ruler[ch - 1] * ECO.photo); assert.ok(ECO.photo >= .7 && ECO.photo <= .9);
    const d = save(ch), opts = { c: card(place, { kind: 'big' }), plan: { big }, bigHome: true }, r = job(d, opts), s = settle(d, r);
    assert.equal(s.gross, 100000); assert.equal(s.total, Math.round(s.gross) + fee); assert.equal(d.cash, 5000 + s.total); assert.equal(d.earned, s.total);
    assert.deepEqual(s.snap.bonus.filter((x) => x.id === 'photo').map((x) => [x.v, x.over]), [[fee, true]]);
    assert.equal(settle(d, r), s); assert.equal(d.earned, s.total);
    const none = save(ch); assert.equal(go(none, { ...opts, bigHome: false }).total, Math.round(100000)); assert.equal(none.stat.pay.at(-1)[5], d.stat.pay.at(-1)[5]);
    assert.equal(go(save(ch), { ...opts, n: 0 }).total, fee);
    for (const end of ['bust', 'road', 'quit']) assert.ok(!go(save(ch), { ...opts, end }).extra.some((x) => x.id === 'photo'));
  }
  assert.equal(go(save(5), { plan: { big: 'fakecat' }, bigHome: true }).total, 100000);
});
test('精派招牌只加一次，路上掉货后按带回来的货加价',()=>{
  const d=save(),r=job(d,{lost:15000,whole:{mul:1,bonus:0,lines:[{over:true,id:'fine',v:10000}]}}),before=d.cash;
  const s=settle(d,r).snap;assert.equal(s.gross,100000);assert.equal(s.net,85000);assert.deepEqual(s.bonus.map(x=>[x.id,x.over,x.v]),[['fine',true,8500]]);assert.equal(d.cash-before,93500);
});
