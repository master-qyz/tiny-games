import test from 'node:test'; import assert from 'node:assert/strict';
import { Terrain, VCOUNT, VN, HALF, CELL, makeHub, raycast } from '../public/shared/terrain.js';
import { DISH_R } from '../public/shared/constants.js';

const settle = (t, n = 200) => { for (let i = 0; i < n; i++) if (!t.slump()) break; };

test('岛屿：四周是海，中间是陆地，土层自上而下', () => {
  for (const seed of [1, 5, 77, 2024]) {
    const t = new Terrain(seed);
    assert.ok(t.height(0, 40) > 2 && t.height(-40, 0) > 2, '岛内应高于海面'); assert.ok(t.height(74, 0) < -1 && t.height(0, -74) < -1, '岛外应是海');
    for (let i = 0; i < VCOUNT; i++) { assert.ok(Number.isFinite(t.h[i])); assert.ok(t.skin[i] < t.h0[i], '鲸鱼皮要在地表以下'); }
  }
});

test('挖：能挖深、挖不穿鲸鱼皮、凹盘挖不动', () => {
  const t = new Terrain(5), x = 25, z = 25, h = t.height(x, z);
  for (let i = 0; i < 400; i++) t.dig(x, z, 1.6, 0.3, [1, 1, 1, 1]); settle(t);
  assert.ok(t.height(x, z) < h - 2, `应该变深：${h} → ${t.height(x, z)}`);
  for (let i = 0; i < VCOUNT; i++) assert.ok(t.h[i] >= t.skin[i] - 1e-3, '不能穿过鲸鱼皮');
  const c = t.height(t.hub.x + 3, t.hub.z); for (let i = 0; i < 50; i++) t.dig(t.hub.x + 3, t.hub.z, 1.6, 0.3, [1, 1, 1, 1]);
  assert.equal(t.height(t.hub.x + 3, t.hub.z), c, `半径 ${DISH_R} 内不可挖`);
});

test('采样高度在顶点上严格等于顶点高度，且跨格连续', () => {
  const t = new Terrain(9); for (let k = 0; k < 300; k++) t.dig(20 + (k % 7), 15 - (k % 5), 1.4, 0.4, [1, 1, 1, 1]);
  for (let j = 40; j < 150; j += 7) for (let i = 40; i < 150; i += 5) assert.ok(Math.abs(t.height(i * CELL - HALF, j * CELL - HALF) - t.h[j * VN + i]) < 1e-3);
  for (let k = 0; k < 4000; k++) { const x = 14 + (k % 63) * 0.21, z = 9 + ((k * 7) % 59) * 0.2, a = t.height(x, z), b = t.height(x + 0.002, z + 0.002); assert.ok(Math.abs(a - b) < 0.05, `不连续 ${a} ${b}`); }
});

test('搬家：蛤总到哪都有凹盘和停车垫', () => {
  const t = new Terrain(5);
  for (let k = 1; k < 9; k++) { const hub = makeHub(t, k); t.setBase(k * 31, hub); t.reset(); assert.equal(t.hub.x, hub.x); assert.ok(hub.y > 1, '不能泡在海里'); assert.ok(t.height(hub.x + 13, hub.z + 1) > t.height(hub.x, hub.z) - 0.2, '凹盘中心最低'); for (let i = 0; i < VCOUNT; i++) assert.ok(Number.isFinite(t.h[i])); }
});

test('射线能打中地面', () => { const t = new Terrain(5), d = raycast(t, 20, 60, 20, 0, -1, 0, 100, 0.4); assert.ok(Math.abs(60 - d - t.height(20, 20)) < 0.2); assert.equal(raycast(t, 20, 60, 20, 0, 1, 0, 50, 0.4), -1); });
