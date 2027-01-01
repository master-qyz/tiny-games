// 今晚卡：不重样、不连三晚、相克的不碰头、比例、同种子同结果、退出不换牌、委托做得到：node --test tools/night.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { banks, placeOf } from '../src/data/places.js';
import { BOUNTIES, CLASH, EVENTS, MANIFESTS, NOT_AT, NOT_WITH, OK } from '../src/data/deals.js';
import { MAPS as BANK_MAPS } from '../src/data/maps/banks.js';
import { TIER_RULES } from '../src/data/chapters.js';
import { SOON } from '../src/data/ready.js';
import { DEAL, MATE } from '../src/data/tune.js';
import { fresh } from '../src/game/fresh.js';
import { build, makeRng, nightsOf } from '../src/game/deal.js';
import { fairGear, mult, par } from '../src/game/eco.js';
import { createRun } from '../src/game/run.js';
import { settle } from '../src/game/settle.js';
import * as N from '../src/game/night.js';

SOON.clear(); // 测规矩，当全部内容都做好了
const LISTS = Object.keys(MANIFESTS), EVS = Object.keys(EVENTS), JOBS = Object.keys(BOUNTIES), order = banks().map((p) => p.id), clone = (o) => JSON.parse(JSON.stringify(o));
const save = (ch = 6, seed = 5) => { const d = fresh(0); d.seed = seed; d.story.ch = ch; d.stat.runs = 30; d.gear = fairGear(ch); for (const p of order.slice(0, ch)) d.places[p] = { runs: 3, wins: 3, best: 1, jack: 0 }; return d; };
/** 全都教过、什么都能出的一晚（主线怎么排由 story.test 管，这里只看抽得对不对） */
const plan = (place, o = {}) => ({ place, tier: 1, treat: null, on: [], allow: { lists: nightsOf(place), events: EVS, jobs: JOBS }, ...o });
/** 抽一晚：老样子一新一老两张 */
const night = (d, places, o) => { const out = []; for (const [i, place] of places.entries()) out.push(N.fillCard(d, N.blank({ place, seed: N.seedOf(d, i) }), { taken: out[0], plan: plan(place, o?.[i]) })); return out; };

test('底表：货单、突发、委托对得上，每家能出的货单地图都发得出来', () => {
  assert.equal(LISTS.length, 7); assert.equal(EVS.length, 6); assert.equal(JOBS.length, 5); for (const p of order) { assert.ok(OK[p].includes('plain')); for (const m of OK[p]) { assert.ok(MANIFESTS[m]); assert.ok(nightsOf(p).includes(m), `${p} 发不出 ${m}`); } }
  for (const k of EVS) { const e = EVENTS[k]; assert.ok(['heist', 'escape'].includes(e.at)); for (const f of ['name', 'may', 'warn', 'go']) assert.ok(e[f].length === 2 && e[f][0] && e[f][1], k + f); } for (const k of JOBS) { for (const f of ['name', 'rule', 'ask']) assert.equal(BOUNTIES[k][f].length, 2); assert.ok(DEAL.pay[k] > 0 && DEAL.floor[k] > 0); } for (const [j, m, e, p] of CLASH) { assert.ok(BOUNTIES[j]); assert.ok(m.every((x) => MANIFESTS[x]) && e.every((x) => EVENTS[x]) && p.every((x) => placeOf(x))); }
  assert.deepEqual(NOT_AT, { rain: ['museum'], market: ['jewel', 'reserve'], blackout: ['corner'], armored: ['corner'] }); const rules = Object.values(TIER_RULES).flat(); for (const k in NOT_WITH) for (const r of NOT_WITH[k]) assert.ok(rules.includes(r), r);
});
test('两万晚：两张不重样，没有连三晚，相克的一次都没碰头，比例和稿子差不到 2%', () => {
  const NN = 20000, r = makeRng(7), d = save(), cnt = {}, ev = {}, jb = {}; let hits = 0, all = 0, row = 0, was = '', none = 0;
  for (let i = 0; i < NN; i++) {
    const ch = 1 + (i % 5), [a, b] = night(d, [order[ch], order[ch - 1]]); assert.notEqual(a.manifest, b.manifest); assert.ok(!a.bounty || a.bounty !== b.bounty);
    for (const c of [a, b]) { all++; cnt[c.manifest] = (cnt[c.manifest] || 0) + 1; ev[c.hint] = (ev[c.hint] || 0) + 1; jb[c.bounty] = (jb[c.bounty] || 0) + 1; hits += c.hits; none += !c.bounty; assert.ok(OK[c.place].includes(c.manifest)); assert.ok(c.hint && !NOT_AT[c.hint]?.includes(c.place)); assert.ok(!N.clash(c.bounty, c.manifest, c.hint, c.place), JSON.stringify(c)); assert.ok(c.seed > 0 && c.seed < 2 ** 28); }
    const t = r() < .7 ? a : b; if (t.manifest === was) assert.ok(++row < 3, '连三晚 ' + was); else { row = 1; was = t.manifest; } N.finish(d, { ok: true, card: t });
  }
  const want = { plain: 23, gold: 18, box: 16, payday: 15, coin: 11, art: 10, big: 9 }; for (const k in want) assert.ok(Math.abs((cnt[k] / all) * 100 - want[k]) <= 2, `${k} ${((cnt[k] / all) * 100).toFixed(1)}%，稿子 ${want[k]}%`);
  assert.ok(Math.abs(hits / all - DEAL.chance) < .02, '真发生的占一半'); for (const k of EVS) assert.ok(ev[k] > all * .06, k); for (const k of JOBS) assert.ok(jb[k] > all * .03, `${k} ${jb[k]}`); assert.equal(none, 0, '每张都有委托');
});
test('每家、每种货单、每种突发，都至少还有三条委托可选；停电不和关灯、升降罩同一晚', () => {
  let ok = 0, all = 0; for (const p of order) for (const m of OK[p]) for (const e of EVS) { if (!N.eventOk(e, p)) continue; const left = JOBS.filter((b) => !N.clash(b, m, e, p)).length; ok += left; all += JOBS.length; assert.ok(left >= 3, `${p} ${m} ${e} 只剩 ${left}`); } assert.ok(ok / all > .8);
  assert.equal(N.eventOk('blackout', 'museum', ['dark']), false); assert.equal(N.eventOk('blackout', 'museum', ['domes']), false); assert.equal(N.eventOk('blackout', 'museum', []), true); const d = save(); for (let i = 0; i < 300; i++) { const [c] = night(d, ['museum'], [{ on: ['dark'] }]); assert.notEqual(c.hint, 'blackout'); assert.notEqual(c.hint, 'rain'); d.night.no++; }
});
test('做得到的底线：按新地图真发出来的货量，每家每种货单都有做得到的委托', () => {
  const got = {}; for (const p of order) for (const m of OK[p]) for (let s = 1; s <= 40; s++) for (const tier of [1, 3]) { const h = build(p, { plan: { on: [], locks: p === 'corner' ? 0 : 2 }, seed: s * 91, night: m, tier, slots: 20, map: BANK_MAPS[p] }), can = JOBS.filter((b) => !N.clash(b, m, null, p) && N.feasible({ place: p, tier, bounty: b }, h.items)); assert.ok(can.length >= 3, `${p} ${m} 只剩 ${can}`); for (const b of can) (got[b] ||= new Set()).add(p); }
  assert.deepEqual([...got.twelve].sort(), ['central', 'jewel', 'museum', 'reserve', 'savings']); assert.ok(got.twotrips.size >= 5); for (const b of ['forty', 'silent', 'encore']) assert.equal(got[b].size, 6);
  const c = { place: 'central', tier: 1, bounty: 'twelve' }, one = (value, n = 1) => ({ type: 'gold', n, value }); assert.equal(N.feasible(c, [one(1, 12)]), false); assert.equal(N.feasible(c, [one(1e7)]), true); assert.equal(N.feasible({ ...c, bounty: 'twotrips' }, [one(1e6, 1), { ...one(1e6), fake: true }]), true, '假画不算'); assert.equal(N.feasible({ ...c, bounty: 'twotrips' }, [{ ...one(1e6), fake: true }]), false); assert.equal(N.feasible({ ...c, bounty: null }, [one(1)]), true); assert.equal(N.feasible(c, []), true, '还没有地图的地方不拦');
});
test('头一回出的小新鲜一定在卡上：货单、真下雨、那条委托', () => {
  for (const m of LISTS.slice(1)) for (const p of order.filter((x) => OK[x].includes(m))) for (let i = 0; i < 8; i++) { const d = save(6, i + 1); d.night.hist = ['plain', 'plain']; assert.equal(night(d, [p], [{ treat: 'list.' + m }])[0].manifest, m); }
  for (const e of EVS) for (const p of order.filter((x) => N.eventOk(e, x))) for (let i = 0; i < 8; i++) { const c = night(save(6, i + 1), [p], [{ treat: 'ev.' + e }])[0]; assert.equal(c.hint, e); assert.equal(c.hits, true); }
  for (const b of JOBS) for (let i = 0; i < 20; i++) { const c = night(save(4, i + 1), ['central'], [{ treat: 'job.' + b }])[0]; assert.equal(c.bounty, b); assert.ok(!N.clash(b, c.manifest, c.hint, 'central')); }
});
test('主线没放出来的不出：只有平常货单、没有突发和委托的那几晚', () => { const d = save(2), o = { allow: { lists: ['plain'], events: [], jobs: [] } }, [a, b] = night(d, ['savings', 'corner'], [o, o]); for (const c of [a, b]) { assert.equal(c.manifest, 'plain'); assert.equal(c.hint, null); assert.equal(c.hits, false); assert.equal(c.bounty, null); assert.equal(c.pay, 0); } const [x, y] = night(d, ['corner', 'corner'], [{ allow: { lists: ['plain', 'payday'], events: ['rain'], jobs: ['forty'] } }, { allow: { lists: ['plain', 'payday'], events: ['rain'], jobs: ['forty'] } }]); assert.notEqual(x.manifest, y.manifest); assert.equal(x.bounty, 'forty'); assert.equal(y.bounty, null, '只有一条就只给一张'); });
test('奖金：尺子的几成、取整好看；门槛比奖金的来源低', () => { for (const p of order) for (const tier of [1, 2, 3]) for (const b of JOBS) { const c = { place: p, tier, bounty: b }, ch = placeOf(p).chapter, v = N.bountyPay(c), P = par(p, tier, ch); assert.ok(Math.abs(v / P - DEAL.pay[b]) < .03, `${p} ${b} ${v}`); assert.equal(v % 10 ** (String(v).length - 3), 0, String(v)); assert.ok(N.floorOf(c) * mult(p,tier,ch) < P * .5); } assert.equal(N.bountyPay({ place: 'corner', tier: 1, bounty: null }), 0); assert.ok(N.bountyPay({ place: 'corner', tier: 1, bounty: 'forty' }, 6) > N.bountyPay({ place: 'corner', tier: 1, bounty: 'forty' }, 1), '老银行跟着涨'); });

// ---------- 整副 ----------
test('同一颗种子同一副牌；抽过就不再抽；中途退出不换，打完才换', () => {
  for (const ch of [1, 2, 4, 6, 8]) { const a = save(ch, 77), b = save(ch, 77); assert.deepEqual(N.draw(a), N.draw(b)); assert.deepEqual(clone(N.ensure(a)), clone(N.draw(b))); assert.equal(N.ensure(a), a.night.cards); }
  const d = save(2, 9), was = clone(N.ensure(d)), run = (o) => Object.assign(createRun(d, d.night.cards[0], { force: { relic: null } }), { cargo: [{ type: 'gold', name: 'x', value: 5000, n: 1, slots: .5 }], how: 'door', used: 60 }, o); settle(d, run({ quit: true })); assert.deepEqual(clone(N.ensure(d)), was); assert.equal(d.night.no, 0); settle(d, run({ quit: true })); assert.deepEqual(clone(N.ensure(d)), was);
  settle(d, run({ escaped: true })); assert.equal(d.night.no, 1); assert.equal(d.night.cards, null); assert.equal(d.night.hist[0], was[0].manifest); assert.notDeepEqual(clone(N.ensure(d)), was); const no = d.night.no; settle(d, run({ busted: true, how: 'busted' })); assert.equal(d.night.no, no + 1, '被抓也换');
});
test('整副卡：编号不重、地点和种类对、标签对；第一单是固定那张', () => {
  const f = fresh(0); f.seed = 3; const [one, ...rest] = N.draw(f); assert.equal(one.id, 'first'); assert.equal(rest.length, 0); for (let i = 0; i < 400; i++) { const d = save(1 + (i % 8), i + 1); d.night.no = i; if (i % 3 === 0) { d.special.open = ['casino']; d.special.card = 'casino'; d.special.seed = 1234; } const cs = N.draw(d); assert.ok(cs.length >= 1 && cs.length <= 4); assert.equal(new Set(cs.map((c) => c.id)).size, cs.length, cs.map((c) => c.id).join()); for (const c of cs) { assert.ok(placeOf(c.place)); assert.ok(['bank', 'special', 'big', 'mini', 'zero', 'lamp'].includes(c.kind), c.kind); assert.ok([1, 2, 3].includes(c.tier)); assert.equal(c.badge, c.kind === 'big' || c.kind === 'special' ? c.kind : null); if (c.kind !== 'bank') { assert.equal(c.manifest, 'plain'); assert.equal(c.hint, null); assert.equal(c.bounty, null); } if (c.kind === 'special') assert.equal(c.seed, 1234); assert.doesNotThrow(() => JSON.stringify(c)); assert.ok(createRun(d, c, { take: true })); } }
});
test('近几晚只记普通银行夜；黑客翻几张跟着店级', () => {
  const d = save(); N.finish(d, { ok: true, card: { kind: 'special', manifest: 'plain' } }); assert.deepEqual(d.night.hist, []); for (const m of ['gold', 'box', 'art', 'coin']) N.finish(d, { ok: false, card: { kind: 'bank', manifest: m } }); assert.deepEqual(d.night.hist, ['coin', 'art', 'box']); assert.equal(d.night.no, 5); N.finish(d); assert.equal(d.night.no, 6);
  const k = (crew, seat = 'rabbit') => ({ items: [], crew, seat }); assert.equal(N.flips(k([]), d), 0); assert.equal(N.flips(k(['hacker']), d), 0); assert.equal(N.flips(k([],'hacker'), d), MATE.hacker.flips[0]); d.street.shops.gallery = 3; assert.equal(N.flips(k([], 'hacker'), d), MATE.hacker.flips[2]);
});

test('前两趟都跑储蓄行，下一步那行字劝换地方，卡的次序不动、默认还停在储蓄行。只剩一家时看看委托', async () => {
  const { goal } = await import('../src/game/goal.js'), d = fresh(0);
  d.story.ch = 2; d.stat.runs = 12; d.gear.cargo = 1; d.street.shops.tea = d.street.shops.grocer = d.street.shops.noodle = 1; d.street.shops.garage = 2; d.street.shops.barber = 1; d.street.plaza.lamp = d.street.plaza.chess = { on: 5, at: 0 };
  d.places.savings = { runs: 3, wins: 2 }; d.story.seen['savings.bank'] = 8; d.stat.pay = [[2, 1], [2, 1]];
  const a = N.blank({ place: 'savings', seed: 3 }), b = N.blank({ place: 'corner', seed: 8 }), c = N.blank({ place: 'casino', kind: 'special', seed: 91 });
  d.night.cards = [a, b, c]; assert.equal(N.detour(d), c); assert.equal(goal(d).go.key, c.place); assert.deepEqual(d.night.cards, [a, b, c]);
  d.street.snap = { place: 'savings' }; assert.equal(N.usual(d), 0); d.night.at = 'corner'; assert.equal(N.usual(d), 1); d.night.at = 'casino'; assert.equal(N.usual(d), 2); d.night.at = 'museum'; assert.equal(N.usual(d), 0); delete d.night.at;
  d.special.done.casino = 1; assert.equal(N.detour(d), b); assert.equal(goal(d).go.key, b.place);
  d.night.cards = [a, { ...a, bounty: 'forty' }]; assert.equal(N.detour(d).bounty, 'forty'); assert.match(goal(d).text, /委托/);
  d.stat.pay[0][1] = 0; assert.equal(N.detour(d), null);
});

test('信用社第一章不出坏牌，第二章真有新房间才叫人去探', async () => {
  const { goal } = await import('../src/game/goal.js'), d = fresh(0); d.seed = 1; d.stat.runs = 7; d.gear.cargo = 1;
  Object.assign(d.street.shops, { garage: 1, noodle: 1, tea: 1 }); d.street.build = [{ k: 'shop', id: 'grocer', to: 1 }]; d.places.corner = { runs: 7, wins: 3 }; d.stat.pay = [[1, 0], [1, 0]];
  d.story.seen = { cover: 1, 'new.jack': 1, alarm: 2, 'new.wok': 5, relic: 3, kick: 4, 'corner.tier2': 5, 'new.tray': 5, 'new.bear': 5, 'corner.tier3': 6, 'list.payday': 7 };
  d.night.cards = [N.blank({ place: 'corner', seed: 15190521 })]; assert.equal(N.detour(d),null);
  d.story.ch = 2; d.story.got.coin = 10; d.relics.home = { pot:4,parrot:8 }; d.street.plaza = { lamp:1, chess:1, grill:1 };
  assert.equal(N.detour(d), d.night.cards[0]); assert.match(goal(d).text, /探探新房间/); assert.equal(goal(d).id, 'detour');
  d.story.seen['bad.W'] = 8; assert.equal(N.detour(d), null);
});

test('上回去的银行今晚一定有活，排在别的卡后面，别的卡种子不变；没开的、交货夜不加', async () => {
  const { offer } = await import('../src/game/story.js');
  for (const ch of [3, 5, 6, 8]) for (let seed = 1; seed <= 12; seed++) {
    const d = fresh(0); d.seed = seed; d.story.ch = ch; d.stat.runs = 40; d.street.shops.noodle = d.street.shops.tea = 1; for (const id of ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve'].slice(0, Math.min(ch, 6))) d.places[id] = { runs: 5, wins: 5 };
    const base = offer(d); for (const at of ['corner', 'savings', 'jewel']) { d.night.at = at; const more = offer(d); if (base.length === 1 && more.length === 1) continue; assert.ok(more.some((o) => o.place === at), ch + ' ' + at); assert.deepEqual(more.slice(0, base.length), base); assert.ok(more.length <= base.length + 1); }
    d.night.at = 'reserve'; if (ch < 6) assert.deepEqual(offer(d), base);
  }
});
