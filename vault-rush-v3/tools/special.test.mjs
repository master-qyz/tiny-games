// 特殊地点：卡怎么来、怎么用掉、今晚那里什么样、货跟着车大。跑法：node --test tools/special.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIALS, ORDER, SAY, HACK, CARGO, MAXN, NEST, mouthOf, stock } from '../src/data/special.js';
import { LOOK4, FLOOR4 } from '../src/data/specialLook.js';
import { MAPS as RAW } from '../src/data/maps/special.js';
import { MAPS } from '../src/data/maps/index.js';
import { SETS } from '../src/data/street.js';
import { SOON } from '../src/data/ready.js';
import { SPECIAL, DOLL, PRESS, TIGER, CRANE } from '../src/data/tune/special.js';
import { fresh } from '../src/game/fresh.js';
import { makeRng } from '../src/game/deal.js';
import { createRun } from '../src/game/run.js';
import { settle } from '../src/game/settle.js';
import { hackHint, nightKind, nightOf, onBankJob, onSet, onSpecialEnd, pickPlace, specialCard } from '../src/game/special.js';
import { one } from './sim/special.mjs';

const SOON0 = [...SOON]; SOON.clear();
const save = (seed = 7) => { const d = fresh(0); d.seed = seed; d.stat.runs = 9; return d; };
const own = (d, set) => { for (const id of SETS[set].items) d.relics.home[id] = 1; }, job = (d) => { onBankJob(d); d.stat.runs++; }, go = (d, id, ok = true, n = 9) => { onSpecialEnd(d, id, ok, n); d.stat.runs++; };
/** 凑齐一套：东西到家、开地点 */
const set = (d, k) => { own(d, k); onSet(d, k); };

test('凑齐一套，下一单就能去；没凑齐什么卡都没有', () => { const d = save(); for (let i = 0; i < 9; i++) job(d); assert.equal(d.special.card, null); assert.equal(specialCard(d), null); set(d, 'band'); assert.deepEqual(d.special.open, ['casino']); assert.equal(d.special.card, 'casino'); assert.equal(specialCard(d).id, 'casino'); assert.ok(d.special.seed > 0 && d.special.seed < 2 ** 28); });
test('每三单银行给一张，最多攒一张，不过期', () => {
  const d = save(); set(d, 'band'); go(d, 'casino'); assert.equal(d.special.card, null); for (let i = 0; i < SPECIAL.every - 1; i++) { job(d); assert.equal(d.special.card, null, `第 ${i + 1} 单就给了`); } job(d); assert.equal(d.special.card, 'casino');
  const seed = d.special.seed; for (let i = 0; i < 20; i++) job(d); assert.equal(d.special.card, 'casino'); assert.equal(d.special.seed, seed, '攒着的卡不变'); go(d, 'casino'); assert.equal(d.special.card, null); assert.equal(d.special.n, 0); assert.notEqual(d.special.seed, seed); job(d); job(d); assert.equal(d.special.card, null); job(d); assert.equal(d.special.card, 'casino');
});
test('第一张卡失手、空手回来都不收走；去成过以后，成败都用掉', () => {
  const d = save(); set(d, 'band'); go(d, 'casino', false); assert.equal(d.special.card, 'casino'); go(d, 'casino', true, 0); assert.equal(d.special.card, 'casino'); assert.equal(d.special.done.casino, undefined); go(d, 'casino'); assert.equal(d.special.done.casino, 1); assert.equal(d.special.card, null);
  for (let i = 0; i < 3; i++) job(d); go(d, 'casino', false); assert.equal(d.special.card, null); assert.equal(d.special.done.casino, 1);
});
test('中途退出不收走：整条结算走一遍', () => {
  const d = save(); set(d, 'band'); go(d, 'casino'); for (let i = 0; i < 3; i++) job(d); const c = { id: 'special:casino', place: 'casino', kind: 'special', tier: 1, seed: d.special.seed }, s0 = JSON.stringify(d.special), run = createRun(d, c); run.quit = true; run.how = 'quit'; settle(d, run); assert.equal(JSON.stringify(d.special), s0);
  const r2 = createRun(d, c); assert.deepEqual(r2.sp, run.sp, '重进还是同一晚'); r2.cargo.push({ type: 'cash', n: 20, value: 9000 }); r2.escaped = true; r2.how = 'door'; settle(d, r2); assert.equal(d.special.card, null); assert.equal(d.special.done.casino, 2);
});
test('新地点顶掉手里的卡，去完马上还回来', () => { const d = save(); set(d, 'band'); go(d, 'casino'); for (let i = 0; i < 3; i++) job(d); set(d, 'rich'); assert.equal(d.special.card, 'mansion'); assert.equal(d.special.kept, 'casino'); go(d, 'mansion', false); assert.equal(d.special.card, 'mansion'); assert.equal(d.special.kept, 'casino'); go(d, 'mansion'); assert.equal(d.special.card, 'casino'); assert.equal(d.special.kept, null); });
test('开了两处以后不连着去同一处；点灯那晚去的不收手里的卡', () => {
  const d = save(); set(d, 'band'); go(d, 'casino'); set(d, 'rich'); go(d, 'mansion'); let last = 'mansion', seen = new Set(); for (let k = 0; k < 40; k++) { for (let i = 0; i < 3; i++) job(d); const id = d.special.card; assert.ok(id); assert.notEqual(id, last); seen.add(id); last = id; go(d, id); } assert.equal(seen.size, 2);
  for (let i = 0; i < 3; i++) job(d); const id = d.special.card; d.out = { no: 1, card: { kind: 'lamp', place: id } }; go(d, id); assert.equal(d.special.card, id); d.out = null; assert.equal(pickPlace(fresh(0), makeRng(1)), null);
});
test('没上线、没做好的地点不开；做好以后老存档自己补开', () => {
  const d = save(); for (const k of ['mint', 'port']) SPECIALS[k].live = false; set(d, 'float'); set(d, 'boat'); assert.deepEqual(d.special.open, []); for (let i = 0; i < 5; i++) job(d); assert.deepEqual(d.special.open, []); assert.equal(d.special.card, null);
  SPECIALS.mint.live = true; job(d); assert.deepEqual(d.special.open, ['mint']); assert.equal(d.special.card, 'mint'); SPECIALS.mint.live = false; assert.equal(specialCard(d), null); for (const k of ['mint', 'port']) SPECIALS[k].live = true;
  const e = save(); SOON.add('place:casino'); set(e, 'band'); assert.equal(e.special.card, null); SOON.delete('place:casino'); job(e); assert.equal(e.special.card, 'casino');
});
test('赌场哪种夜：第一次平常夜，以后不连着同一种，抽签比重 1:2:1', () => {
  const d = save(); set(d, 'band'); let last = null; const n = { gen: 0, nor: 0, tight: 0 }; for (let k = 0; k < 400; k++) { const sp = nightOf('casino', d, d.special.seed); if (!k) { assert.equal(sp.first, true); assert.equal(sp.night, 'nor'); } assert.notEqual(sp.night, last, `第 ${k + 1} 次`); last = sp.night; n[last]++; go(d, 'casino'); for (let i = 0; i < 3; i++) job(d); }
  assert.ok(n.nor > n.gen && n.nor > n.tight && n.gen > 70 && n.tight > 70, JSON.stringify(n)); const m = { gen: 0, nor: 0, tight: 0 }; for (let s = 1; s < 9000; s++) m[nightKind(s * 4 + 1)]++; assert.equal(m.gen, 0); assert.ok(Math.abs(m.nor / m.tight - TIGER.odds.nor / TIGER.odds.tight) < .2); // 上次大方夜：剩下两种按比重
});
test('今晚那里什么样：同种子同结果、能变成 JSON、不改存档；四处各有各的', () => {
  for (const id of ORDER) for (const n of [0, 1]) for (let s = 1; s < 120; s++) {
    const d = save(); if (n) d.special.done[id] = 1; const before = JSON.stringify(d), a = nightOf(id, d, s * 97), b = nightOf(id, d, s * 97); assert.deepEqual(a, b); assert.deepEqual(JSON.parse(JSON.stringify(a)), a); assert.equal(JSON.stringify(d), before); assert.equal(a.first, !n); assert.equal(a.place, id);
    if (id === 'mansion') assert.equal(a.butler, !!n); if (id === 'mint') { assert.equal(a.rolls.length, PRESS.rolls); for (const r of a.rolls) { assert.ok(r.jam >= PRESS.jam[0] && r.jam <= PRESS.jam[1]); assert.ok(r.shake < r.smoke && r.smoke <= r.shrill && r.shrill < r.jam && r.shake > 0, JSON.stringify(r)); } }
    if (id === 'port') { assert.equal(a.clues.length, n ? CRANE.clues.later : CRANE.clues.first); assert.equal(a.at.length, 6); assert.ok(a.at.every((x) => CARGO[x])); assert.ok(!a.clues.some((c) => JSON.stringify(c) === JSON.stringify(a.more))); if (!n) assert.equal(a.clues[0].x, 'gold'); }
    const force = nightOf(id, d, s, { night: 'gen', butler: true, first: true }); assert.equal(force.night, 'gen'); assert.equal(force.butler, true); assert.equal(force.first, true);
  }
});
test('肥房瘦房各一间，不是最深那间；镇店货只摆在图上标的位置', () => {
  const had = Object.fromEntries(ORDER.map((id) => [id, MAPS[id]])); Object.assign(MAPS, RAW); try {
    for (const id of ORDER) { const deep = RAW[id].rooms.filter((r) => r.deep).map((r) => r.id), ids = RAW[id].rooms.map((r) => r.id), at = new Set(); assert.ok(deep.length, id); for (let s = 1; s < 200; s++) { const d = save(); d.special.done[id] = 1; const a = nightOf(id, d, s * 31); assert.equal(a.fat.length, 1); assert.equal(a.thin.length, 1); assert.notEqual(a.fat[0], a.thin[0]); for (const r of [...a.fat, ...a.thin]) assert.ok(ids.includes(r) && !deep.includes(r), `${id} ${r}`); if (RAW[id].spots?.length) { assert.ok(RAW[id].spots.some((p) => p.join() === a.spot.join())); at.add(a.spot.join()); } } if (RAW[id].spots?.length > 1) assert.equal(at.size, RAW[id].spots.length); }
    for (const id of ORDER) for (let s = 1; s < 40; s++) { const h = hackHint({ place: id, seed: s * 4 + (s & 3) }); assert.ok(h && !/[{}]|undefined/.test(h), `${id} ${h}`); }
  } finally { for (const id of ORDER) if (had[id]) MAPS[id] = had[id]; else delete MAPS[id]; }
});
test('黑客那句和真去了一样', () => { for (let s = 5; s < 400; s++) { const d = save(); d.special.done = { casino: 1, mint: 1 }; const c = nightOf('casino', d, s); assert.equal(hackHint({ place: 'casino', seed: s }), HACK[c.night][0]); const m = nightOf('mint', d, s); assert.equal(hackHint({ place: 'mint', seed: s }), HACK[m.rolls[0].jam < 24 ? 'early' : 'late'][0]); } });
test('货跟着车大：20 格照地图，48 格放满，只多不少，不超过架子', () => {
  for (const k of [...Object.keys(MAXN), 'safe', 'box', 'art', 'trophy']) for (let n = 1; n <= 60; n++) { assert.equal(stock(k, n, 12), n); assert.equal(stock(k, n, 20), n); assert.equal(stock(k, n, 48), MAXN[k] ? Math.max(n, MAXN[k]) : n); let was = n; for (let c = 20; c <= 60; c += 2) { const v = stock(k, n, c); assert.ok(v >= was && v <= Math.max(n, MAXN[k] || n), `${k} ${n} ${c}`); was = v; } }
  assert.equal(mouthOf(20), DOLL.mouth); assert.equal(mouthOf(48), DOLL.mouth * (1 + DOLL.up)); assert.equal(mouthOf(12), DOLL.mouth); assert.equal(NEST.length, DOLL.pay.length);
});
test('套娃九格：和方案那张表差不到 0.2 口', () => { // 失手一成、两成、三成 × 直接推走、开三层再推、五层全开
  const WANT = { .1: [8, 11.3, 17.1], .2: [8, 9.7, 10.8], .3: [8, 7.4, 6.2] }, rnd = makeRng(11), N = 160000; for (const s in WANT) for (const [i, stop] of [0, 3, 5].entries()) { let v = 0; for (let k = 0; k < N; k++) v += one(+s, stop, true, rnd).g; assert.ok(Math.abs(v / N - WANT[s][i]) < .2, `失手 ${s} 开 ${stop} 层：${(v / N).toFixed(2)}，方案 ${WANT[s][i]}`); }
});
test('台词中英都有；四处各有灯光、调色、地砖', () => { const walk = (o, at) => { if (Array.isArray(o) && typeof o[0] === 'string') { assert.equal(o.length, 2, at); assert.ok(o.every(Boolean), at); const n = (s) => (s.match(/\{\w+\}/g) || []).sort().join(); assert.equal(n(o[0]), n(o[1]), at); } else for (const k in o) walk(o[k], `${at}.${k}`); }; walk(SAY, 'SAY'); walk(HACK, 'HACK'); for (const id of ORDER) { assert.ok(SAY[id]?.teach.length === 3, id); assert.ok(LOOK4[id] && FLOOR4[id], id); } });
test('收尾：把“还没做完”那张表还回去', () => { for (const k of SOON0) SOON.add(k); assert.equal(SOON.size, SOON0.length); });
