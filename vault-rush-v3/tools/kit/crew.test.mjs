// 浣熊只开箱子（道具表写的“没箱子就白带”）：场上只剩钞票架时他没活干；被哨子叫来搬一片时才搭把手。
//   node --test tools/kit/crew.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pick } from '../../src/heist/crewJobs.js';

const world = (boxes) => ({
  field: () => null, open: () => true, late: null,
  S: { level: { shelves: [{ type: 'cash', n: 20, x: 1, z: 0, yaw: 0, res: 0 }], boxes }, items: { loose: [] }, interact: { active: null }, crack: {}, player: { pos: { x: 50, z: 50 } }, grid: { dist: (f, x, z) => Math.hypot(x, z) }, van: { accepts: () => true }, take: { sample: (type) => ({ type, n: 1 }) }, rng: () => 0.5 },
});
const raccoon = (focus = null) => ({ id: 'raccoon', hold: [], bag: [], x: 0, z: 0, cap: 4, sacks: 0, by: 'crew:raccoon', focus });
test('浣熊平时不搬钞票，再近也不搬；有箱子就去开箱子', () => { assert.equal(pick(world([]), raccoon()), null); assert.equal(pick(world([{ x: 9, z: 0, yaw: 0 }]), raccoon()).type, 'box'); });
test('被哨子叫来就什么都搬', () => assert.equal(pick(world([]), raccoon({ x: 0, z: 0 })).s.type, 'cash'));
test('能整只推走的小保险柜（带了地牛）留到最后：有别的箱子先开别的，只剩它才去撬', () => { const safe = { x: 1, z: 0, yaw: 0, safe: true, big: true }, far = { x: 20, z: 0, yaw: 0 }; assert.equal(pick(world([safe, far]), raccoon()).box, far); assert.equal(pick(world([safe]), raccoon()).box, safe); });
