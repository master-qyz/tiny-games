// 头版：够不够多、什么单都选得出、几期内不重样、大事只登一次、每条都有机会登、字填得满：node --test tools/news.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ADS, HEAD, HEADLINES, SHOTS } from '../src/data/headlines.js';
import { BIGJOBS } from '../src/data/bigjobs.js';
import { EVENTS } from '../src/data/deals.js';
import { MINI_IDS } from '../src/data/finale.js';
import { CREW, SCHOOLS } from '../src/data/kit.js';
import { PLACES } from '../src/data/places.js';
import { RELIC_IDS, SETS } from '../src/data/street.js';
import { STREET } from '../src/data/tune/street.js';
import { SOON } from '../src/data/ready.js';
import { makeRng } from '../src/core/util.js';
import { fresh } from '../src/game/fresh.js';
import { createRun } from '../src/game/run.js';
import { settle } from '../src/game/settle.js';
import { homecoming } from '../src/game/street.js';
import { facts, pickHeadline, publish, words } from '../src/game/news.js';

SOON.clear();
const save = (o = {}) => { const d = fresh(0); Object.assign(d, { seed: 5 }, o); d.stat.runs = 4; return d; }, clone = (o) => JSON.parse(JSON.stringify(o));
/** 平常的一单：什么特别的都没发生。o 盖上去 */
const snap = (o = {}) => ({ no: 5, place: 'savings', ch: 2, tier: 1, kind: 'bank', seed: 99, ok: true, busted: false, quit: false, empty: false, secs: 190, overT: 0, roadBust: false, lines: [], bonus: [], job: null, lost: 0, net: 30000, gross: 30000, kept: 1, total: 30000, stars: 2, best: false, rich: 1, bill: 0, full: [], grabs: 30, pieces: 22, left: 9, vanFull: false, trips: 4, boxes: 2, perfectArt: 0, carryMax: 6, fell: 0, swish: 0, sink: 0, dodges: 0, downs: 0, dive: false, smashed: 0, loud: 0, quietMax: 40, heavy: 0, crewItems: 6, crewTop: 'bear', jack: { got: false, swapped: 0, decoy: false }, rolled: 0, afterBell: 0, near: 3, nearCash: 0, wrecks: 0, dent: 1, event: null, signs: [], kitName: '面条二队', seat: 'rabbit', stations: 0, relic: null, part: null, fake: false, ...o });
const FAIL = { bust: { ok: false, busted: true, pieces: 5 }, road: { ok: false, roadBust: true, pieces: 8 }, quit: { ok: false, quit: true, pieces: 2 }, empty: { ok: false, empty: true, pieces: 0, crewTop: null, gross: 0 } };
/** 随机一单：各种结局、各种数都往边上甩 */
function dice(r, i) {
  const ids = PLACES.map((p) => p.id), n = (k) => (r.chance(.6) ? 0 : r.int(0, k)), end = r.chance(.7) ? {} : r.pick(Object.values(FAIL)), some = (a, k) => r.shuffle(Object.keys(a)).slice(0, r.int(0, k));
  return snap({ no: i + 1, seed: r.int(1, 1e6), place: r.pick(ids), secs: r.int(60, 400), stars: r.int(0, 5), rich: r() * 3, best: r.chance(.2), gross: r.int(1000, 900000), pieces: r.int(1, 40), left: n(30), vanFull: r.chance(.2), trips: r.int(1, 9), boxes: n(12), perfectArt: n(5), carryMax: n(24), fell: n(18), swish: n(12), dodges: n(6), downs: n(7), dive: r.chance(.2), smashed: n(8), loud: r.int(0, 3), heavy: n(6), crewItems: n(30), crewTop: r.chance(.5) ? r.pick(Object.keys(CREW)) : null, jack: { got: r.chance(.3), swapped: 0, decoy: r.chance(.2) }, rolled: n(3), afterBell: n(14), near: n(20), wrecks: n(6), dent: r(), event: r.chance(.3) ? r.pick(Object.keys(EVENTS)) : null, signs: some(SCHOOLS, 2), stations: r.chance(.1) ? r.int(2, 5) : 0, job: r.chance(.2) ? { id: 'forty', ok: true, v: 1000, text: 'x' } : null, ...end });
}
const run = (d, s) => publish(d, pickHeadline(d, s));

test('标题至少六十条，编号不重，中英两半都写了，照片都认得', () => {
  assert.ok(HEADLINES.length >= 60, String(HEADLINES.length)); assert.equal(new Set(HEADLINES.map((e) => e.id)).size, HEADLINES.length); assert.equal(new Set(HEADLINES.map((e) => e.t[0])).size, HEADLINES.length);
  for (const e of HEADLINES) { assert.ok(SHOTS.includes(e.shot), `${e.id} 的照片 ${e.shot}`); for (const p of [e.t, e.sub]) { assert.equal(p.length, 2, e.id); const holes = (s) => [...new Set(s.match(/\{\w\}/g) || [])].sort().join(); if (p === e.t && holes(p[0]) !== holes(p[1])) assert.ok(['x1'].includes(e.id), `${e.id} 两种语言的空不一样`); } assert.ok(e.t[0].length <= 20 && e.t[1].length <= 58, `${e.id} 标题太长`); assert.ok(e.sub[0].length <= 24 && e.sub[1].length <= 66, `${e.id} 那一句太长`); if (/\{n\}/.test(e.t[0] + e.sub[0])) assert.ok(e.n, `${e.id} 用了 {n} 没说填哪一项`); }
  for (const s of SHOTS) assert.ok(HEADLINES.some((e) => e.shot === s), `没有标题用照片 ${s}`); assert.equal(ADS.length, 12);
});
test('随机两百单都选得出，空都填满了，看不见花括号', () => {
  const r = makeRng(7), d = save(); d.street.tier = 3; for (let i = 0; i < 200; i++) { const s = dice(r, i); d.stat.runs = i + 1; (d.places[s.place] ||= { runs: 0, wins: 0, best: 0, jack: 0 }).wins += +s.ok; const ed = run(d, s); assert.ok(ed, JSON.stringify(s)); const w = words(clone(ed)); for (const k of ['title', 'sub', 'cap', 'ad', 'no']) { assert.ok(w[k], `${ed.id}.${k}`); assert.ok(!/[{}]|undefined|NaN|null/.test(w[k]), `${ed.id}：${w[k]}`); } if (/\{n\}/.test(HEAD[ed.id].t[0])) assert.ok(ed.v.n > 0, ed.id); }
});
test('连着打两百单，八期以内不重样；一模一样的单、连着失手、连着空车也不重', () => {
  const same = (name, make, times = 40) => { const d = save(), seen = []; for (let i = 0; i < times; i++) { const s = make(i); (d.places[s.place] ||= { runs: 0, wins: 0, best: 0, jack: 0 }).wins += +s.ok; const { id } = run(d, s); assert.ok(!seen.slice(-STREET.newsKeep).includes(id), `${name} 第 ${i} 单又登了 ${id}`); seen.push(id); } assert.ok(d.street.news.length <= STREET.newsKeep); };
  const r = makeRng(11); same('随机', (i) => dice(r, i), 200); same('平常', (i) => snap({ no: i + 5, seed: i * 31 })); same('同一个种子', (i) => snap({ no: i + 5 })); for (const k in FAIL) same(k, (i) => snap({ no: i + 5, ...FAIL[k] })); for (const c in SCHOOLS) same(c, (i) => snap({ no: i + 5, signs: [c] }));
});
test('大事必登、只登一次；一晚两件大事，小的那件登在边栏，也算登过', () => {
  const d = save(); assert.equal(run(d, snap({ part: 'bell' })).id, 'big2'); assert.ok(d.street.once.includes('big2')); assert.notEqual(run(d, snap({ part: 'bell', no: 6 })).id, 'big2');
  const e = save(); e.street.show.push({ k: 'set', id: 'band' }); const ed = run(e, snap({ relic: 'cannon' })); assert.deepEqual([ed.id, ed.also], ['kit1', 'r.cannon']); assert.deepEqual(e.street.once, ['kit1', 'r.cannon']); assert.ok(words(ed).also);
  const c = save(); c.places.casino = { runs: 1, wins: 1, best: 0, jack: 0 }; assert.equal(run(c, snap({ place: 'casino', kind: 'special' })).id, 'casino1'); c.places.casino.wins = 2; assert.match(run(c, snap({ place: 'casino', kind: 'special', no: 6 })).id, /^casino2?$/);
});
test('每一条都有登得上去的时候', () => {
  const got = new Set(), many = (o, edit) => { for (let i = 0; i < 90; i++) { const d = save(); edit?.(d); got.add(pickHeadline(d, snap({ ...o, no: i + 5, seed: i * 77 })).id); } }, news = (ids) => (d) => { d.street.news = ids.map((id) => ({ id })); };
  got.add(pickHeadline(save(), snap({ no: 1 })).id); for (const p in BIGJOBS) many({ part: p }); for (const id of RELIC_IDS) many({ relic: id }); for (const id in SETS) many({}, (d) => d.street.show.push({ k: 'set', id })); for (const m of MINI_IDS) many({ kind: 'mini', place: 'zero', pieces: 0 }, (d) => d.story.finale.minis.push(m)); many({}, (d) => { d.story.home = 9; }); many({ fake: true });
  for (const id of ['casino', 'mansion']) for (const wins of [1, 2]) many({ place: id }, (d) => { d.places[id] = { runs: 2, wins, best: 0, jack: 0 }; }); for (const k in FAIL) many(FAIL[k]); many({ ...FAIL.bust, place: 'casino' }); many({ stations: 3 }); many({}, (d) => d.street.show.push({ k: 'lamp', id: 'fly' }));
  for (const c in SCHOOLS) many({ signs: [c], swish: 6, carryMax: 14, smashed: 4, downs: 4, pieces: 10, heavy: 4, crewItems: 20 }); many({}, (d) => d.street.show.push({ k: 'shop', id: 'tea', from: 0, to: 1 })); many({}, (d) => d.street.show.push({ k: 'shop', id: 'tea', from: 1, to: 2 })); many({}, (d) => d.street.show.push({ k: 'plaza', id: 'chess', at: 0 }));
  for (const o of [{ jack: { decoy: true } }, { rolled: 1 }, { perfectArt: 3 }, { boxes: 6 }, { fell: 9 }, { dive: true }, { dodges: 3 }, { near: 12 }, { wrecks: 3 }, { afterBell: 9 }, { vanFull: true }, { secs: 88 }, { trips: 7 }, { carryMax: 11 }, { left: 0 }, { stars: 4 }, { dent: .2 }, { best: true }, { job: { ok: true } }, { rich: 2.2 }, { rich: 1.5 }]) many(o); for (const e in EVENTS) many({ event: e }); many({}, (d) => { d.places.savings = { runs: 4, wins: 4, best: 0, jack: 0 }; });
  many({}); many({}, news(['seat', 'praise'])); many({ ...FAIL.quit }, news(['q1', 'q2', 'q3', 'q4'])); assert.deepEqual(HEADLINES.map((e) => e.id).filter((id) => !got.has(id)), []);
});
test('头版用你起的配法名；没起名也有名字；名字太长就换短一点的标题', () => {
  const d = save(), w = (o) => words(pickHeadline(d, snap(o))); assert.match(w({ signs: ['fly'], swish: 7, seed: 3 }).title, /面条二队|城市储蓄银行/); for (let i = 0; i < 30; i++) { const e = pickHeadline(d, snap({ signs: ['high'], carryMax: 13, seed: i, kitName: '这个名字起得实在是太长了一点' })); assert.ok(words(e).title.length < 34); } assert.ok(words({ id: 's.fly', v: { p: 'corner', n: 5 } }).title.includes('快搬公司的人'));
});
test('只看不记：挑的时候不动存档；同一张印几次只记一次；旧报纸只留八期', () => {
  const d = save(), was = clone(d), ed = pickHeadline(d, snap({ part: 'coin' })); assert.deepEqual(clone(d), was); publish(d, ed); publish({ d }, ed); assert.equal(d.street.news.length, 1); assert.equal(d.street.news[0].shot, undefined); for (let i = 0; i < 12; i++) run(d, snap({ no: i + 9, seed: i })); assert.equal(d.street.news.length, STREET.newsKeep); assert.equal(pickHeadline(d, null), null);
});
test('同一单挑两次是同一条：读档重来不会换报纸', () => { const d = save(), a = pickHeadline(d, snap()), b = pickHeadline(clone(d), clone(snap())); assert.deepEqual(a, b); });
test('真结算出来的摘要接得上：得手、失手、空车、退出，回街那一包里都带着头版', () => {
  for (const end of ['win', 'bust', 'road', 'quit', 'empty']) {
    const d = save(); d.street.shops.noodle = 1; const r = createRun(d, { id: 'x', place: 'corner', kind: 'bank', tier: 1, manifest: 'plain', seed: 99, hint: null, hits: false, bounty: null, pay: 0, shadow: null, badge: null, script: null }, { force: { relic: null, plan: { beat: null, treat: null, on: [], big: null, act: 0, mini: null, lamp: null, fixed: null } } });
    if (end !== 'empty') r.cargo.push({ type: 'gold', name: '金条', value: 9000, n: 1, slots: .5 }); Object.assign(r, { how: { bust: 'busted', quit: 'quit' }[end] || 'door', busted: end === 'bust', quit: end === 'quit', escaped: end === 'win' || end === 'empty', used: 100, roadSecs: 80, alarmAt: 60 }); const s = settle(d, r), h = homecoming(d, s.snap); assert.ok(h.news && words(h.news), end); assert.ok(facts(d, s.snap).ok === (end === 'win'), end); assert.ok({ win: /./, bust: /^b/, road: /^b/, quit: /^q/, empty: /^(b6|x)/ }[end].test(h.news.id), `${end} 登了 ${h.news.id}`);
  }
});
test('图注说的是带回来几件：没跑掉的那单不写“带走”', () => { const cap = (o) => words(pickHeadline(save(), snap({ pieces: 9, left: 4, ...o }))).cap; assert.match(cap({}), /带走 9 件，丢下 4 件/); for (const k in FAIL) assert.doesNotMatch(cap(FAIL[k]), /带走|\{/, k); });
test('坏存档：认不出的旧报纸跳过，料不全也印得出来', () => { assert.equal(words({ id: '没有这条' }), null); assert.equal(words(null), null); const w = words({ id: 's.crew2' }); assert.ok(w.title && !/undefined|NaN/.test(Object.values(w).join())); });
test('分寸：不出现抢劫、偷、贼这类字（鹦鹉那句除外），不骂人，不数日子', () => { const src = readFileSync(new URL('../src/data/headlines.js', import.meta.url), 'utf8').split('\n').filter((l) => !/^\/\/|r\.parrot/.test(l)).join('\n'); assert.ok(!/抢劫|偷|贼|笨|蠢|死|血|打折|限时/.test(src)); });
test('没做成的委托不登“说到做到”；失手可也带回了钱的，图注不写两手空空', () => {
  const E = HEAD.job, f = (job) => facts(save(), snap({ job })); assert.ok(E.on(f({ ok: true }))); assert.ok(!E.on(f({ ok: false }))); assert.ok(!E.on(f(null)));
  const cap = (o) => words(pickHeadline(save(), snap(o))).cap, none = cap({ ...FAIL.empty, total: 0 }); assert.notEqual(cap({ ...FAIL.road, total: 1200 }), none);
  for (const o of [{ fake: true }, { part: 'paw' }]) assert.notEqual(cap({ ...o, pieces: 0, total: 0, gross: 0, net: 0 }), none, '车顶绑着大件回来，也不算两手空空'); });
test('突发没真发生就不登：铃早响了、没赶上的那趟，摘要里的 event 是空的', () => { for (const [on, want] of [[undefined, true], [true, true], [false, false]]) { const d = save(), r = createRun(d, { id: 't', place: 'savings', seed: 9, night: null }); r.night = { ...r.night, hits: 1, hint: 'armored' }; if (on !== undefined) r.evOn = on; r.ok = true; const s = settle(d, r); assert.equal(!!(s.snap || d.street.snap).event, want, String(on)); } });
