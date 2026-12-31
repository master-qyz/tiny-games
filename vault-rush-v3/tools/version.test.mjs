// 版号：查得出线上更新的，查不成不乱报，同一版只自动换一次
import test from 'node:test';
import assert from 'node:assert/strict';
import { newer, once } from '../src/core/version.js';
const net = (body, ok = true) => async () => ({ ok, text: async () => body });
test('线上更新才报版号，最新报 0，断网、404、乱码报 -1，桌面版和本地不查', async () => {
  assert.equal(await newer(net('47\n'), 46, true), 47); assert.equal(await newer(net('46'), 46, true), 0); assert.equal(await newer(net('45'), 46, true), 0);
  assert.equal(await newer(net('<html>'), 46, true), -1); assert.equal(await newer(net('47', false), 46, true), -1); assert.equal(await newer(async () => { throw Error('断网'); }, 46, true), -1);
  assert.equal(await newer(() => assert.fail('不该联网'), 46, false), 0);
});
test('同一版只自动换一次；不让存就不自动换', () => {
  const m = new Map(), memo = (k, v) => (v === undefined ? m.get(k) ?? null : void m.set(k, String(v)));
  assert.equal(once(47, memo), true); assert.equal(once(47, memo), false); assert.equal(once(48, memo), true); assert.equal(once(49, () => null), false);
});
