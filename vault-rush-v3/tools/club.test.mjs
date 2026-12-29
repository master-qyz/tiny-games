// 夜总会、露天茶桌、扇子舞音响：都搭得出来、面数不超、会动的动得起来；该来的人来了、站的地方对：node --test tools/club.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { SEAT_H, SEATS, cast } from '../src/data/cast.js';
import { SHOP_AT, SPOTS, shopPoint } from '../src/data/town.js';
import { fresh } from '../src/game/fresh.js';

const FAKE = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 64 : k === 'data' ? new Uint8ClampedArray(64 * 64 * 4) : FAKE()), set: () => true, apply: () => FAKE() });
globalThis.document ||= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => FAKE() }), createElementNS: () => ({ style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {}, documentElement: { style: {}, dataset: {} } }; globalThis.location ||= { search: '', hash: '', href: 'http://x/' };
const from = (p) => import('../src/' + p), THREE = await import('three'), { Grp } = await from('street/chunk.js'), { cachedGeo } = await from('art/kit.js'), { relicGeo } = await from('art/relics.js'), gpt = await from('art/gpt/index.js');
// 牌面也真画一遍（画在假画布上），少引一个画字的函数这里就红
const ATLAS = { put: (k, w, h, draw) => { draw(FAKE(), w, h); return [0, 1, 1, 0]; }, free() {} }, tris = (g) => (g.k.idx.length + g.s.idx.length) / 3;
/** 会动的那几件一共多少面，顺便每一份都动一下 */
const moving = (list, tag) => (list || []).reduce((sum, d) => { const g = d.relic && !d.make ? relicGeo(d.relic) : cachedGeo('st_' + tag + d.key, (k) => { k.ao = .16; d.make(k); }), n = d.n || 1; for (let i = 0; i < n; i++) for (const t of [0, .1, 3.7, 41]) { const o = new THREE.Object3D(); d.tick?.(o, t, i); assert.ok([...o.position, o.rotation.x, o.rotation.y, o.scale.x].every(Number.isFinite), d.key); } return sum + (g.index.count / 3) * n; }, 0);
/** 一个第 ch 章的存档：开着哪几级的店、摆着什么、来了谁 */
const town = (o = {}) => { const d = fresh(1); d.story.ch = o.ch || 5; d.story.staff = o.staff || []; Object.assign(d.street.shops, o.shops); for (const k of o.plaza || []) d.street.plaza[k] = { at: o.at || 0, on: 1 }; d.street.tier = o.tier || 4; d.street.build = o.build || []; d.stat.runs = o.runs || 40; d.street.visit = o.visit ?? 40; return d; };

for (const how of ['初稿', '定稿']) test(`夜总会四级加工地、茶桌、音响（${how}）：搭得出来，面数在限内，一级比一级多`, async () => {
  if (how === '定稿') for (const f of readdirSync(new URL('../src/art/gpt/', import.meta.url))) if (f !== 'index.js' && f.endsWith('.js')) { const d = (await from('art/gpt/' + f)).default; if (d?.id && !gpt.has(d.id)) gpt.register(d); }
  const A = (await from('street/shops/club.js')).default, sum = []; for (const lv of [0, 1, 2, 3]) for (const wreck of [false, true]) { const c = new Grp(ATLAS, { lv, wreck, seed: 5 }); A.build(c, lv, { wreck }); const M = A.movers(lv), n = tris(c) + moving(M.filter((m) => !m.relic), how); moving(M.filter((m) => m.relic), how); assert.ok(n < 11500, `夜总会 ${lv} 级 ${n} 面`); /* 点唱机是老物件，面数算它自己的 */ assert.ok(A.glow(lv).every((g) => Number.isFinite(g.x + g.y + g.z))); if (!wreck) sum.push(n); }
  assert.ok(sum[1] < sum[2] && sum[2] < sum[3], sum.join()); assert.ok(A.movers(3).some((m) => m.key === 'star') && A.movers(3).some((m) => m.relic === 'jukebox') && !A.movers(2).length);
  for (const [id, max] of [['teatable', how === '定稿' ? 6000 : 3500], ['dance', 2600]]) { const D = (await from(`street/decor/${id}.js`)).default; assert.equal(D.id, id); for (const at of [0, 1]) { const c = new Grp(ATLAS, { seed: 3 }); D.build(c, at, {}); const n = tris(c) + moving(D.movers(at), how + at); assert.ok(n > 300 && n < max, `${id} ${n} 面`); assert.ok(D.glow(at).every((g) => Number.isFinite(g.x + g.y + g.z))); } }
});
test('夜总会三级：阿龙打鼓，红毯上有人跳舞；二级没有；头一回修的时候阿龙坐在竹架子上晃腿', () => {
  const at = (lv, o) => cast(town({ shops: { noodle: 3, tea: 2, club: lv }, ...o })), who = (l, k) => l.filter((e) => e.id.startsWith(k));
  let seen = 0; for (let v = 0; v < 24; v++) { const l = at(3, { visit: v }), c = who(l, 'clubber'); assert.ok(c.some((e) => e.act === 'fandance'), `第 ${v} 晚没人跳`); if (c.length > 1) seen++; for (const e of c) assert.ok(Math.hypot(e.x - SHOP_AT.club.at[0], e.z + 5.8) < 2.6, `${e.id} ${e.x},${e.z}`); } assert.ok(seen > 6, `二十四晚只有 ${seen} 晚有人跟着起哄`);
  assert.equal(who(at(2), 'clubber').length, 0); assert.equal(at(3).find((e) => e.id === 'long').act, 'drum');
  const up = at(0, { ch: 4, build: [{ k: 'shop', id: 'club', to: 1, on: 40, at: 0 }] }).find((e) => e.id === 'long'), [x] = shopPoint('club', -.44, 0); assert.equal(up.act, 'sitswing'); assert.ok(Math.abs(up.y + up.seat - SEAT_H.scaffold) < 1e-6 && Math.abs(up.x - x) < .01);
});
test('老白、小苏、老葛来上班：老白在杂货铺门口记账；小苏每次回街换一件站，带两个游客；老葛有茶馆就坐着称茶叶', () => {
  const staff = ['clerk', 'guide', 'smith'], d = (o) => cast(town({ staff, shops: { noodle: 3, tea: 1, grocer: 3, barber: 3, gallery: 3 }, ...o })), all = d({}); for (const id of staff) assert.ok(all.some((e) => e.id === id), id);
  const bai = all.find((e) => e.id === 'clerk'), ge = all.find((e) => e.id === 'smith'); assert.equal(bai.act, 'count'); /* 门脸前面、离布告栏 1.5 米以上：站近了会挡住右边那张纸 */ assert.ok(bai.x > -8.4 && bai.x < -6.4 && Math.abs(bai.z) < 2.2, `${bai.x} ${bai.z}`); assert.ok(Math.hypot(bai.x + 7.6, bai.z - 2.4) > 1.5, '老白挡住布告栏'); assert.equal(ge.act, 'weigh'); assert.ok(ge.seat && Math.hypot(ge.x + 4.7, ge.z + 5.9) < 1);
  const spots = new Set(); let tours = 0; for (let v = 0; v < 12; v++) { const l = d({ visit: v }), g = l.find((e) => e.id === 'guide'); spots.add(g.x.toFixed(1) + ',' + g.z.toFixed(1)); if (l.filter((e) => e.id.startsWith('tour')).length === 2) tours++; } assert.ok(spots.size >= 4, [...spots].join(' ')); assert.ok(tours > 3, `十二晚只有 ${tours} 晚有游客`);
});
test('茶桌的人坐在椅子上；扇子舞的人都在圆里，没人站进音箱', () => {
  let tea = 0, fan = 0; for (const at of [0, 1]) for (let v = 0; v < 16; v++) { const l = cast(town({ shops: { noodle: 2, tea: 1 }, plaza: ['teatable', 'dance'], at, visit: v }));
    for (const e of l.filter((q) => q.who === 'gossip')) { tea++; assert.ok(SPOTS.teatable[at].some(([x, z]) => Math.abs(Math.hypot(e.x - x, e.z - z) - SEATS.teatable.r) < 1e-6) && e.seat === SEAT_H.stool); }
    const [x, z, r] = SPOTS.dance[at][0]; for (const e of l.filter((q) => q.id.startsWith('dance'))) { fan++; assert.equal(e.act, 'fandance'); assert.ok(Math.hypot(e.x - x, e.z - z) < r); assert.ok(e.z - z > -.8 || Math.abs(e.x - x) > .6, `${e.id} 站进音箱`); } }
  assert.ok(tea > 10 && fan > 10, `${tea} ${fan}`);
});
