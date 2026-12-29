// 角色从 Blender 到游戏。只检查实际提交给显卡的几何、权重和动作。
import test from 'node:test';
import assert from 'node:assert/strict';
// 游戏的材质文件一加载就要画贴图，node 里没有页面：给一套画什么都不报错的假画布
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};
const { PerspectiveCamera, Mesh } = await import('three');
const { createCharacter } = await import('../src/art/characters.js'), { cast } = await import('../src/art/characterCast.js');
const { B, BONES, REST } = await import('../src/art/characterKit.js'), { toyTier } = await import('../src/art/toyShader.js');
const { dataOf, dressPlayer } = await import('../src/street/people/looks.js');
const { EXPRESSIONS } = await import('../src/data/tune/face.js');
const draw = g => Math.min(g.drawRange.count, g.index.count) / 3;
const run = (a, st) => { for (let i = 0; i < 24; i++) a.animate(1 / 60, st); a.root.updateMatrixWorld(true); };
const setup = (kind, lod = 1, seed = 1) => { toyTier.lod = lod; return createCharacter({ kind, seed }); };
const kit = v => Object.fromEntries('backpack gloves exo shoes jammer flash vest jack drill'.split(' ').map((k, i) => [k, v[i]]));
const levels = [[0,0,0,0,0,0,0,0,0], [1,1,0,1,0,0,0,0,0], [4,4,1,1,0,0,1,0,1], [8,4,4,4,1,1,1,1,1], [8,7,8,8,4,3,2,1,1], [12,10,12,8,10,5,4,1,1]].map(kit);
test('原骨架、站高和面宽', () => {
  assert.deepEqual(BONES.slice(0, 25).map(b => b[0]), 'hips chest head armL foreL handL armR foreR handR thighL shinL footL thighR shinR footR bag bagTop ear eyes tail rig dish gyro bit coat'.split(' '));
  assert.equal(B.browL, 25); assert.equal(BONES.length, 32);
  assert.equal(REST[B.head][1], 1.07); assert.ok(Math.abs(REST[B.shinR][1] - .3) < 1e-6);
  const g = setup('player').mesh.geometry, p = g.attributes.position;
  let w = 0, h = 0;
  for (const [a, b] of g.userData.parts.head) for (let i = a; i < b; i++) { w = Math.max(w, Math.abs(p.getX(i))); h = Math.max(h, p.getY(i)); }
  assert.ok(w * 2 <= .67 && Math.abs(h - 1.95) < .001, [w, h].join());
});
for (const [kind, caps] of [['player', [5700, 3000, 1600, 300]], ['guard', [5000, 2600, 1600, 220]]]) {
  test(kind + ' 三档各一张网，投影只切绘制区间，所有权重和为一', () => {
    for (let [j, q] of [1, .74, .5].entries()) {
      const { mesh: m } = setup(kind, q), g = m.geometry, { skinWeight: w, skinIndex: idx } = g.attributes;
      assert.ok(m.isSkinnedMesh && !Array.isArray(m.material) && !g.groups.length);
      const count = draw(g); assert.ok(count > 0 && count <= caps[j], String(count));
      if (j < 2) {
        m.onBeforeShadow(null, null, null, null, g); assert.equal(g.drawRange.start, count * 3); assert.ok(draw(g) > 0 && draw(g) <= caps[3]);
        m.onAfterShadow(null, null, null, null, g); assert.equal(draw(g), count); assert.equal(g.drawRange.start, 0);
      }
      assert.ok(idx.array.every(x => x < BONES.length)); assert.ok(w.array.every(x => x >= 0 && x <= 1));
      for (let i = 0; i < w.count; i++) assert.ok(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 1e-6);
    }
  });
  test(kind + ' 镜头凑近换细头，拉远换回来；平时不拼，收场时两份一起放', () => {
    for (const q of [1, .74, .5]) {
      const a = setup(kind, q), m = a.mesh, g = m.geometry, n = draw(g), cam = new PerspectiveCamera(40, 1), look = (d) => { a.root.updateMatrixWorld(true); cam.position.set(0, 1.35, d); cam.updateMatrixWorld(true); m.onBeforeRender(null, null, cam); a.animate(1 / 60); };
      const twin = new Mesh(g); m.add(twin); look(12); assert.equal(m.geometry, g, '远处用省面的');
      look(2); const c = m.geometry; assert.notEqual(c, g); assert.equal(twin.geometry, c, '剪影跟着换'); assert.ok(draw(c) > n * 1.4 && draw(c) < 14000, `${n} → ${draw(c)}`);
      const w = c.attributes.skinWeight; for (let i = 0; i < w.count; i++) assert.ok(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 1e-6);
      look(3.9); assert.equal(m.geometry, c, '中间留一段，不来回跳'); look(12); assert.equal(m.geometry, g); look(2); assert.equal(m.geometry, c, '第二次凑近不重拼');
      let gone = 0; for (const o of [g, c]) o.addEventListener('dispose', () => gone++); m.geometry.dispose(); assert.equal(gone, 2);
    }
  });
  test(kind + ' 切换动作和表情时模型缓冲不变', () => {
    const a = setup(kind), g = a.mesh.geometry, b = a.mesh.skeleton.bones, attr = [g.index, ...Object.values(g.attributes)];
    const snap = attr.map(x => [x.array, x.version, x.array.slice()]);
    const faces = new Set();
    for (const face of Object.keys(EXPRESSIONS)) {
      run(a, { face, gaze: -.8, carry: 'two', speed: 2 });
      assert.ok(b.every(o => o.matrixWorld.elements.every(Number.isFinite)));
      faces.add(b.slice(25).map(o => o.matrix.elements.map(n => n.toFixed(3))).join());
    }
    assert.equal(faces.size, Object.keys(EXPRESSIONS).length); assert.equal(a.mesh.geometry, g);
    [g.index, ...Object.values(g.attributes)].forEach((v, i) => { assert.equal(v.array, snap[i][0]); assert.equal(v.version, snap[i][1]); assert.deepEqual(v.array, snap[i][2]); });
  });
}
test('撞墙后先挤脸再转圈，脱离后放松。保安醒来会瞪眼', () => {
  const p = setup('player'), b = p.mesh.skeleton.bones;
  run(p, { bump: { r: { t: .05 }, dizzy: 1 } }); assert.ok(b[B.upper].scale.y < .5);
  run(p, { bump: { dizzy: .5 } }); assert.ok(b[B.eyes].scale.z < 0);
  run(p, { bump: { holdK: .001 }, gaze: .8 }); assert.ok(b[B.eyes].scale.z > 0 && b[B.eyes].position.x > 0 && b[B.upper].scale.y > .95);
  run(p, { grabbed: true, stun: true }); assert.ok(b[B.upper].scale.y > 1);
  const g = setup('guard'), eye = g.mesh.skeleton.bones[B.upper];
  run(g, { duty: 'nap' }); assert.ok(eye.scale.y < .5); run(g, { duty: 'alert' }); assert.ok(eye.scale.y > 1);
  run(g, { duty: 'chase', elapsed: 5 }); assert.ok(eye.scale.y < 1); run(g, { stun: true }); assert.ok(g.mesh.skeleton.bones[B.eyes].scale.z < 0);
});
test('六套试装、换色、满包和街上二十骨', () => {
  const a = setup('player'), ranks = new Set();
  for (const gear of levels) {
    const colors = new Set();
    for (const hood of ['red', 'old', 'gold']) {
      a.setGear({ ...gear, hood }); a.setBag(1); run(a, { action: 'jump' });
      assert.equal(a.setGear({ ...gear, hood }), false); ranks.add(a.plan.rank);
      const g = a.mesh.geometry; colors.add(g.attributes.color.array.join());
      for (const id of ['head', 'backpack', 'vest', 'shoes', 'gloves', 'tail']) assert.ok(g.userData.parts[id]?.length);
    }
    assert.equal(colors.size, 3); dressPlayer(gear);
    for (const q of [0, 1]) assert.ok(dataOf('player', q).si.every(x => x < 20));
  }
  assert.equal(ranks.size, 5);
});
test('旧模型开关互不污染，同一种子复现同一肤色', () => {
  for (const kind of ['player', 'guard']) {
    const a = setup(kind).mesh.geometry;
    try { cast.on = false; assert.ok(draw(setup(kind).mesh.geometry) > draw(a)); } finally { cast.on = true; }
    assert.deepEqual(setup(kind).mesh.geometry.attributes.color.array, a.attributes.color.array);
  }
  assert.notDeepEqual(setup('guard', 1, 2).mesh.geometry.attributes.color.array, setup('guard', 1, 6).mesh.geometry.attributes.color.array);
});

test('伙计的四档头和投影各换一次，老街二十骨，表情只动骨骼', async () => {
  const old = cast.crew; cast.crew = true;
  try {
    for (const [kind, key] of [['runner', 'rabbit'], ['muscle', 'bear'], ['smith', 'raccoon']]) {
      const read = async (id) => (await import('../src/art/gpt/' + key + id + '.js')).default;
      const body = (d) => d.tris - d.parts.find((p) => p.n === 'head').tris;
      const shadow = body(await read('CastShadow')) + (await read('HeadShadow')).tris;
      assert.ok(shadow <= 280, kind + ' 投影 ' + shadow);
      for (const [i, lod] of [.5, .74, 1].entries()) {
        const a = setup(kind, lod), m = a.mesh, g = m.geometry, base = body(await read('Cast' + i));
        assert.equal(draw(g), base + (await read('Head' + i)).tris);
        if (i) { m.onBeforeShadow(null, null, null, null, g); assert.equal(draw(g), shadow); m.onAfterShadow(null, null, null, null, g); }
        const cam = new PerspectiveCamera(40, 1), look = (z) => { a.root.updateMatrixWorld(true); cam.position.z = z; cam.updateMatrixWorld(); m.onBeforeRender(null, null, cam); a.animate(1 / 60); };
        look(2); const near = m.geometry; assert.equal(draw(near), base + (await read(i ? 'Head3' : 'Head1')).tris);
        look(12); assert.equal(m.geometry, g); look(2); assert.equal(m.geometry, near);
        const attr = [near.index, ...Object.values(near.attributes)], snap = attr.map((v) => [v.array, v.version, v.array.slice()]);
        for (const face of Object.keys(EXPRESSIONS)) { run(a, { face }); assert.ok(m.skeleton.bones.every((o) => o.matrixWorld.elements.every(Number.isFinite))); }
        run(a, { face: 'idle' }); assert.ok(m.skeleton.bones[B.eyes].scale.z > 0); run(a, { stun: true }); assert.ok(m.skeleton.bones[B.eyes].scale.z < 0);
        [near.index, ...Object.values(near.attributes)].forEach((v, j) => { assert.equal(v.array, snap[j][0]); assert.equal(v.version, snap[j][1]); assert.deepEqual(v.array, snap[j][2]); });
      }
      for (const q of [0, 1]) assert.ok(dataOf(key, q).si.every((x) => x < 20));
    }
  } finally { cast.crew = old; }
});
