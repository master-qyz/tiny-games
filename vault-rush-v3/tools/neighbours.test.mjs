// 游戏的材质文件一加载就要画贴图，node 里没有页面：给一套画什么都不报错的假画布
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};
import test from 'node:test';
import assert from 'node:assert/strict';

const street = ['wang', 'chen', 'bean', 'auntie', 'teller', 'qiang', 'sun', 'bard', 'mei', 'long', 'clerk', 'office'], bank = ['teller', 'clerk', 'lady', 'tourist', 'reader', 'courier'];
const key = (id) => ['auntie', 'office'].includes(id) ? 'n:' + id + ':0' : id;
const { register, geoOf } = await import('../src/art/gpt/index.js');
for (const id of new Set([...street, ...bank])) register((await import('../src/art/gpt/folk_cast_' + id + '.js')).default);
const { Kit } = await import('../src/art/kit.js'), { dataOf, specOf } = await import('../src/street/people/looks.js'), { HOLDS } = await import('../src/street/people/props.js');
const { cast } = await import('../src/art/characterCast.js'), { neighbour } = await import('../src/art/neighbours.js'), { B } = await import('../src/art/characterKit.js');
const { toyTier } = await import('../src/art/toyShader.js'), { buildCharacter } = await import('../src/art/characterParts.js'), { purse, newspaper } = await import('../src/art/characterCivs.js');

test('新街坊近远两档都能眨眼、说话，投影走原来的区间', () => {
  for (const id of street) for (const q of [1, 0]) {
    const k = key(id), d = dataOf(k, q);
    assert.ok(neighbour(id) && specOf(k).lips && d.si.includes(B.eyes) && d.si.includes(B.bagTop), k);
    assert.ok(d.si.every((i) => i < 20) && d.pos.every(Number.isFinite) && d.nor.every(Number.isFinite), k);
    for (let i = 0; i < d.sw.length; i += 4) assert.ok(Math.abs(d.sw[i] + d.sw[i + 1] + d.sw[i + 2] + d.sw[i + 3] - 1) < .0001, k);
    assert.ok(d.shade.length && d.shade.length <= 260 * 3 && d.shade.every((i) => i >= d.pos.length / 3 && i < (d.pos.length + d.cast.pos.length) / 3), k);
    assert.ok(d.idx.length <= (q ? 2600 : 900) * 3, k);
  }
  for (const id of ['auntie', 'office']) assert.notDeepEqual(dataOf(key(id)).col, dataOf('n:' + id + ':4').col);
});
test('手脚按横坐标分左右，同一个三角形不能被两边的骨头拉扯', () => {
  for (const id of new Set([...street, ...bank])) for (const lod of ['n', 'f']) for (const part of ['arms', 'hands', 'legs', 'shoes']) {
    const g = geoOf('folk_cast_' + id, lod + part), pos = g.attributes.position, idx = g.index.array;
    const left = (i) => pos.getX(idx[i]) > 0;
    for (let i = 0; i < idx.length; i += 3) assert.ok(left(i) === left(i + 1) && left(i) === left(i + 2), id + ' ' + lod + part + ' ' + i / 3);
  }
});
test('换手里东西只替换道具，三级装束和跳舞的花也算面数', () => {
  for (const q of [1, 0]) {
    // 同一档道具在不同人手里只换矩阵，取所有道具里面数最多的，给每个人都装一次。
    const count = (k) => dataOf(k, q).idx.length / 3;
    const heaviest = HOLDS.reduce((a, b) => count('clerk#' + a) > count('clerk#' + b) ? a : b);
    for (const k of [...street.map((id) => key(id) + '+3'), 'n:auntie:41:dance', 'n:auntie:31:straw']) for (const prop of ['', '#' + heaviest, '#fans']) assert.ok(count(k + prop) <= (q ? 2600 : 900), k + prop);
  }
});
test('银行平民把脱手的包和报纸也算进去，换回旧版时不复用新模型', () => {
  const prev = toyTier.lod;
  try {
    for (const id of bank) for (const lod of [1, .74, .5]) {
      toyTier.lod = lod;
      const g = buildCharacter(id), k = new Kit(); if (id === 'lady') purse(k); if (id === 'reader') newspaper(k);
      const n = (Math.min(g.drawRange.count, g.index.count) + k.idx.length) / 3;
      assert.ok(n > 400 && n <= (lod === .5 ? 900 : 2600), id + ' ' + n);
      if (lod !== .5) assert.ok(g.userData.shade[1] <= 260 * 3);
      g.dispose();
    }
    cast.on = false; toyTier.lod = 1;
    for (const id of [...street, ...bank]) assert.equal(neighbour(id), false);
    const g = buildCharacter('teller'); assert.ok(g.drawRange.count > 2600 * 3); g.dispose();
  } finally { cast.on = true; toyTier.lod = prev; }
});
