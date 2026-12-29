// 灯会：每盏灯刚好够算亮，刚好差一点不算；目标一档一档往下降。跑法：node --test tools/lamps.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAMPS, LAMP_IDS, LAMP_TEN, lampGoal, lampOk, lampText } from '../src/data/lamps.js';
import { OK } from '../src/data/deals.js';
import { COLS } from '../src/data/kit.js';
import { isPlace, placeOf } from '../src/data/places.js';

/** 每盏灯第一档：刚好够的一份，和各差一点的几份 */
const CASES = {
  fly:     { ok: { hoops: 10 }, bad: [{ hoops: 9 }, {}] },
  high:    { ok: { stack: 18 }, bad: [{ stack: 17 }] },
  loud:    { ok: { pre3: 5, jack: 1 }, bad: [{ pre3: 4, jack: 1 }, { pre3: 9, jack: 0 }] },
  risk:    { ok: { dodges: 3, leave: 40 }, bad: [{ dodges: 2, leave: 30 }, { dodges: 5, leave: 40.1 }, { dodges: 5 }] },
  hush:    { ok: { seen: 0, big3: 0, jack: 1, swap: 1 }, bad: [{ seen: 1, big3: 0, jack: 1, swap: 1 }, { seen: 0, big3: 1, jack: 1, swap: 1 }, { seen: 0, big3: 0, jack: 1 }, { seen: 0, big3: 0, swap: 1 }, { big3: 0, jack: 1, swap: 1 }] },
  fine:    { ok: { rich: .3, pcs: 12 }, bad: [{ rich: .299, pcs: 12 }, { rich: 2, pcs: 13 }] },
  heavy:   { ok: { bigs: 3, side: 0 }, bad: [{ bigs: 2, side: 0 }, { bigs: 3, side: 1 }] },
  crew:    { ok: { crewPcs: 20 }, bad: [{ crewPcs: 19 }] },
  casino:  { ok: { fed: 8, tokens: 1 }, bad: [{ fed: 7, tokens: 40 }, { fed: 8, tokens: 0 }] },
  mansion: { ok: { butler: 0, nest5: 1, asleep: 1 }, bad: [{ butler: 1, nest5: 1, asleep: 1 }, { butler: 0, nest5: 0, asleep: 1 }, { butler: 0, nest5: 1, asleep: 0 }, { nest5: 1, asleep: 1 }] },
  mint:    { ok: { stops: 3 }, bad: [{ stops: 2 }] },
  port:    { ok: { crates: 2 }, bad: [{ crates: 1 }] },
};
test('十二盏都有考题；算进十盏的正好十盏，八派一派一盏', () => { assert.deepEqual(Object.keys(CASES).sort(), LAMP_IDS.slice().sort()); assert.equal(LAMP_TEN.length, 10); assert.deepEqual(LAMP_TEN.map((id) => LAMPS[id].school).filter(Boolean).sort(), COLS.slice().sort()); });
for (const id of LAMP_IDS) test(`${LAMPS[id].name}：刚好够就亮，差一点不亮`, () => { assert.equal(lampOk(id, CASES[id].ok, 0), true); for (const t of CASES[id].bad) assert.equal(lampOk(id, t, 0), false, JSON.stringify(t)); assert.equal(lampOk(id, null, 0), false); assert.equal(lampOk(id, {}, 0), false); });
test('没做到降一档：每档刚好够和差一点都对，最多降两档', () => {
  for (const id of LAMP_IDS) for (let dim = 0; dim <= 3; dim++) { const l = LAMPS[id], n = lampGoal(id, dim), eps = l.pct ? .01 : 1; assert.equal(n, l.goal[Math.min(dim, 2)]); assert.equal(lampOk(id, { ...CASES[id].ok, [l.key]: n }, dim), true, `${id} 降 ${dim}`); assert.equal(lampOk(id, { ...CASES[id].ok, [l.key]: l.most ? n + 1 : n - eps }, dim), false, `${id} 降 ${dim} 差一点`); if (dim && dim < 3) assert.ok(l.most ? n > l.goal[dim - 1] : n <= l.goal[dim - 1]); }
  assert.equal(lampOk('heavy', { bigs: 2, side: 1 }, 1), false); assert.equal(lampOk('heavy', { bigs: 2, side: 2 }, 2), true, '最后一档走侧窗也算');
});
test('那一晚去的地方、货单都对得上；不认识的灯不算亮', () => { for (const id of LAMP_IDS) { const l = LAMPS[id]; assert.ok(isPlace(l.place)); assert.equal(l.id, id); if (placeOf(l.place).kind === 'bank') assert.ok(OK[l.place].includes(l.manifest), id); else assert.equal(l.tier, 1); assert.ok(l.why.every(Boolean) && l.want.every(Boolean)); } assert.equal(lampOk('zz', { fed: 99 }, 0), false); assert.equal(lampText('zz'), ''); });
test('目标写成的那句话：数字填好了，每档不一样', () => { for (const id of LAMP_IDS) { const t = [0, 1, 2].map((d) => lampText(id, d)); for (const s of t) assert.ok(s && !/[{}]|undefined|NaN/.test(s), s); assert.notEqual(t[0], t[1], id); } });
test('结局以后顶上那句：先数那十盏，点齐了才说后加的两盏', async () => {
  const { fresh } = await import('../src/game/fresh.js'), { goal } = await import('../src/game/goal.js'), { GEAR } = await import('../src/data/gear.js'), d = fresh(3); for (const id in GEAR) d.gear[id] = GEAR[id].max; d.cash = 0; d.street.shops.tea = 1; d.stat.runs = 80; d.stat.wins = 70; d.story.ch = 8; d.story.ended = 1; d.special.seen = { casino: 1, mansion: 1, mint: 1, port: 1 }; d.special.done = { casino: 2, mansion: 1, mint: 1, port: 1 };
  let g = goal(d); assert.equal(g.id, 'lamps'); assert.deepEqual([g.have, g.need], [0, 10]); assert.match(g.text, /10|十/); d.lamps.fly = 71; g = goal(d); assert.deepEqual([g.have, g.need], [1, 10]);
  for (const id of LAMP_TEN) d.lamps[id] = 80; d.seen['lamp:all'] = 1; g = goal(d); if (g.id === 'lamps') assert.ok(g.need <= 2);
});
