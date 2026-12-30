// 新到手的道具说过没有、换错了怎么换回来、四处特殊地点各有一张自己的海报。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from '../src/game/fresh.js';
import { fromCode, toCode, parse } from '../src/game/save.js';
import * as K from '../src/game/kit.js';
import { ready } from '../src/data/ready.js';
import { backfill, isNew, looked, told, untold } from '../src/street/ui/found.js';
import { swapped, undo } from '../src/ui/kit/swap.js';
import { SPECIALS } from '../src/data/special.js';
import { SPECIAL_ART } from '../src/ui/specialart.js';

const save = (ch, shops = {}, runs = 20) => { const d = fresh(0); d.seed = 7; d.story.ch = ch; d.stat.runs = runs; Object.assign(d.street.shops, { garage: 1, ...shops }); return d; };
const set = (d, items = [], crew = [], seat = 'rabbit') => { d.kit.sets[d.kit.cur] = { name: '', items, crew, seat }; return d.kit.sets[d.kit.cur]; };

test('旧存档第一次回街：以前就有的、装着的不算新，后来放出来的列一次', () => {
  const d = save(3, { noodle: 2, tea: 2, grocer: 2, barber: 2 }); set(d, ['wok', 'cape']); assert.ok(!Object.keys(d.seen).some((k) => k.startsWith('got:'))); backfill(d);
  const list = untold(d), own = K.owned(d); assert.ok(list.length > 0, '后放出来的要说'); for (const id of ['wok', 'tray', 'tramp', 'cape', 'rabbit']) assert.ok(!list.includes(id), id + ' 早就有了，或者正带着'); for (const id of list) { assert.ok(own.items.includes(id) || own.crew.includes(id)); assert.ok(ready('kit', id)); assert.ok(isNew(d, id)); }
  told(d, list); assert.deepEqual(untold(d), [], '说过一次就不再弹'); assert.ok(list.every((id) => isNew(d, id)), '弹过卡、道具页还没看的照样标新'); assert.equal(looked(d, list[0]), true); assert.equal(isNew(d, list[0]), false); assert.equal(looked(d, list[0]), false, '第二次不用再存');
  const back = fromCode(toCode(d)); assert.deepEqual(untold(back), []); assert.equal(isNew(back, list[0]), false); assert.equal(isNew(back, list.at(-1)), list.length > 1, '存档码来回一趟还记得');
});
test('没有这个记号的存档读得进来：默认值没动、版本没升，新拿到的那样才算没说过', () => {
  const d = save(2, { noodle: 1, tea: 1 }), code = parse(JSON.parse(JSON.stringify(d))); assert.deepEqual(fresh(0).seen, {}); backfill(code); const n = Object.keys(code.seen).length; backfill(code); assert.equal(Object.keys(code.seen).length, n, '只补一次'); const had = new Set(untold(code)); told(code, had);
  code.street.shops.barber = 1; code.story.ch = 3; const more = untold(code); assert.ok(more.length && more.every((id) => !had.has(id))); set(code, more.filter((id) => K.sizeOf(id) <= 2).slice(0, 1)); assert.ok(!untold(code).includes(code.kit.sets[0].items[0]), '带上了就不用说');
});
test('换下来的回到原来那格：放哪儿不变、不挤别人、换过两回一层一层退', () => {
  const d = save(4, { noodle: 2, tea: 2, grocer: 2, barber: 2, garage: 2, gallery: 1 }), go = (id) => { const k = d.kit.sets[0], r = K.canAdd(d, k, id); assert.ok(r.ok, id); swapped(d, k, id, r.drop); K.saveKit(d, K.put(k, id, d)); return r.drop; }, off = (id, no) => { const r = undo(d, d.kit.sets[0], id, no); K.saveKit(d, r.kit); return r.back; };
  set(d, ['trailer', 'skates', 'horn']); assert.deepEqual(go('roadster'), ['trailer']); assert.deepEqual(d.kit.sets[0].items, ['skates', 'horn', 'roadster']); assert.deepEqual(off('roadster'), ['trailer']); assert.deepEqual(d.kit.sets[0].items, ['trailer', 'skates', 'horn'], '原来排第一，回来还排第一');
  set(d, ['skates', 'trailer', 'horn']); go('roadster'); off('roadster'); assert.deepEqual(d.kit.sets[0].items, ['skates', 'trailer', 'horn'], '夹在中间的回中间'); assert.deepEqual(off('skates'), [], '没换过东西的，拿出来就是拿出来');
  set(d, ['trailer', 'skates']); go('roadster'); go('trailer'); assert.deepEqual(d.kit.sets[0].items, ['skates', 'trailer']); assert.deepEqual(off('trailer'), ['roadster']); assert.deepEqual(off('roadster'), ['trailer']); assert.deepEqual(d.kit.sets[0].items, ['trailer', 'skates']);
  set(d, ['trailer', 'skates']); go('roadster'); assert.deepEqual(off('roadster', ['trailer']), [], '今晚带不了的不放'); set(d, ['trailer', 'skates']); go('roadster'); K.saveKit(d, { ...d.kit.sets[0], items: ['skates', 'roadster', 'hammer', 'horn'] }); const n = K.cells(d); off('roadster'); assert.ok(K.used(d.kit.sets[0]) <= n);
  set(d, ['trailer', 'skates']); go('roadster'); d.kit.cur = 1; set(d, ['roadster']); assert.deepEqual(undo(d, d.kit.sets[1], 'roadster').back, [], '另一套里拿出来，不会把这一套的塞过去');
});
test('特殊地点的海报：每处一张自己的，画得完、不出格', () => {
  const calls = [], g = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : (...a) => { calls.push([k, a]); }), set: () => true });
  for (const id of Object.keys(SPECIALS)) { const a = SPECIAL_ART[id]; assert.ok(a, id + ' 没有自己的画'); assert.equal(a.sky.length, 7); assert.ok(a.sky.every((c) => /^#[0-9a-f]{6}$/.test(c))); calls.length = 0; a.draw(g, SPECIALS[id].pal); assert.ok(calls.length > 80, id); for (const [k, v] of calls) assert.ok(v.every((x) => typeof x !== 'number' || Number.isFinite(x)), id + ' ' + k); for (const [k, v] of calls) if (k === 'fillRect') assert.ok(v[1] >= -a.tall - 6 && v[0] >= -156 && v[0] + v[2] <= 160, `${id} 画出格了 ${v}`); }
  assert.equal(new Set(Object.values(SPECIAL_ART).map((a) => a.draw)).size, Object.keys(SPECIALS).length);
});
