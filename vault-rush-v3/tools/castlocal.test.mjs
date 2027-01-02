// 旁人用的省事算法（local）和正常算法要算出同一副骨头，不然膝盖、手肘会撕开
import test from 'node:test';
import assert from 'node:assert/strict';
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location = { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};
test('隔帧摆姿势的旁人，骨头和正常算法一模一样', async () => {
  const { createCharacter } = await import('../src/art/characters.js'), { hasSkin } = await import('../src/art/castSkin.js'); for (const f of ['bank', 'folk', 'special']) await import(`../src/art/cast3/${f}.js`);
  for (const kind of ['clerk', 'reader', 'granny', 'chen', 'auntie', 'kid', 'butler', 'chairman', 'foreman']) {
    assert.ok(hasSkin(kind), kind); const c = createCharacter({ kind, local: true }); for (let i = 0; i < 40; i++) c.animate(1 / 30, { speed: i < 20 ? 3 : 0, scared: true }); c.root.updateMatrixWorld(true); const s = c.mesh.skeleton; s.update();
    s.bones.forEach((bone, i) => { const m = bone.matrix.clone(); for (let p = bone.parent; p.isBone; p = p.parent) m.premultiply(p.matrix); m.multiply(s.boneInverses[i]); const far = Math.max(...m.elements.map((x, k) => Math.abs(x - s.boneMatrices[i * 16 + k]))); assert.ok(far < 1e-4, `${kind} 第 ${i} 块骨头差了 ${far.toFixed(3)}`); });
  }
});
test('砸坐下时钱袋在手边，护肘和脸不能扎进袋里。第二顶帽子也要飞，站起来还回原处', async () => {
  await import('../src/art/cast3/bank.js');
  const { createCharacter } = await import('../src/art/characters.js'), { B } = await import('../src/art/characterKit.js'), { Juice } = await import('../src/heist/toss/juice.js'), { lootMesh } = await import('../src/art/loot.js');
  const { Scene, Vector3 } = await import('three'), { scan } = await import('./clip/meter.js'), { TOSS } = await import('../src/data/tune/toss.js');
  const j = Object.create(Juice.prototype); j.laps = []; j.S = { audio: { play: nop }, items: { place(m, x, y, z, yaw, rx, rz, s) { m.position.set(x, y, z); m.rotation.set(rx, yaw, rz, 'YXZ'); m.scale.setScalar(s); } } };
  for (const kind of ['guard', 'swat']) for (const local of [false, true]) {
    const ch = createCharacter({ kind, local }), scene = new Scene(), g = { ch, kind, x: 0, y: 0, z: 0, yaw: 0, stun: 2 }, h = lootMesh('coin'), q = { g, cap: kind === 'guard', t: 0, spin: 0, said: 3, k: 0, vx: 1, vy: 6, vz: 1, l: { h }, from: new Vector3(0, 1, .4) };
    const bones = ch.mesh.skeleton.bones, ear = bones[B.ear].position.clone(); h.name = 'coin'; scene.add(ch.root, h); j.laps.push(q);
    if (q.cap) { j._loosen(g, q); const a = ch.mesh.geometry.attributes.skinIndex; assert.ok(a.array.some((n, i) => !(i % 4) && n === B.ear), '大檐帽没有跟着耳骨飞走'); }
    for (let i = 0; i < 45; i++) {
      ch.animate(1 / 30, { duty: 'stun', stun: true }); j._sit(q, 1 / 30);
      if (i < 10 || i % 3) continue;
      const hits = scan(scene).filter((a) => a.what && (a.what === 'coin' ? !/^(hand|fore)/.test(a.part) : /^(eyes|upper|lower)/.test(a.part)));
      assert.deepEqual(hits, [], kind); assert.equal(q.l.z, TOSS.lap, '不能动落袋判定');
      const center = h.localToWorld(new Vector3(0, .25, 0)); for (const n of [B.handL, B.handR]) assert.ok(bones[n].localToWorld(new Vector3(0, -.08, 0)).distanceTo(center) < .39, kind);
    }
    if (q.cap) assert.equal(q.hair.parent, bones[B.head]); j._end(q); assert.ok(!q.hair?.parent); assert.ok(ear.equals(bones[B.ear].position)); ch.mesh.geometry.dispose();
  }
});
