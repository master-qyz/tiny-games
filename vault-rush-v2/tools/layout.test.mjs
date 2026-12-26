// 地图体检进 npm test：六家银行每家一条，规则见 layout.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { audit } from './layout.mjs';

const all = await audit();
for (const r of all) test(`布局体检：${r.sign}`, () => {
  assert.deepEqual(r.bad, [], r.bad.join('\n'));
  assert.ok(r.near.d < 12, `最近的货离车 ${r.near.d.toFixed(0)}m，太远`);
  for (const k of ['people']) assert.ok(r.G.map[k].length >= 4 && r.G.map[k].length <= 7, '大厅里要有 4～7 个人');
});
