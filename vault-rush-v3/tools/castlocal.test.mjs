// 旁人用的省事算法（local）和正常算法要算出同一副骨头，不然膝盖、手肘会撕开
import test from 'node:test';
import assert from 'node:assert/strict';
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location = { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};
test('隔帧摆姿势的旁人，骨头和正常算法一模一样', async () => {
  const { createCharacter } = await import('../src/art/characters.js'), { hasSkin } = await import('../src/art/castSkin.js'); for (const f of ['bank', 'folk', 'special']) await import(`../src/art/cast3/${f}.js`);
  for (const kind of ['clerk', 'reader', 'granny', 'chen', 'auntie', 'kid', 'butler']) {
    assert.ok(hasSkin(kind), kind); const c = createCharacter({ kind, local: true }); for (let i = 0; i < 40; i++) c.animate(1 / 30, { speed: i < 20 ? 3 : 0, scared: true }); c.root.updateMatrixWorld(true); const s = c.mesh.skeleton; s.update();
    s.bones.forEach((bone, i) => { const m = bone.matrix.clone(); for (let p = bone.parent; p.isBone; p = p.parent) m.premultiply(p.matrix); m.multiply(s.boneInverses[i]); const far = Math.max(...m.elements.map((x, k) => Math.abs(x - s.boneMatrices[i * 16 + k]))); assert.ok(far < 1e-4, `${kind} 第 ${i} 块骨头差了 ${far.toFixed(3)}`); });
  }
});
