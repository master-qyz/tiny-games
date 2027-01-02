// 角色从 Blender 到游戏。只检查实际提交给显卡的几何、权重和动作。
import test from 'node:test';
import assert from 'node:assert/strict';
// 游戏的材质文件一加载就要画贴图，node 里没有页面：给一套画什么都不报错的假画布
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};
const { PerspectiveCamera, Mesh } = await import('three');
const { createCharacter, primeFaces } = await import('../src/art/characters.js'), { cast } = await import('../src/art/characterCast.js');
const { B, BONES, REST } = await import('../src/art/characterKit.js'), { toyTier } = await import('../src/art/toyShader.js');
const { dataOf, dressPlayer } = await import('../src/street/people/looks.js');
const { EXPRESSIONS, FACE } = await import('../src/data/tune/face.js');
const draw = g => Math.min(g.drawRange.count, g.index.count) / 3;
const run = (a, st) => { for (let i = 0; i < 24; i++) a.animate(1 / 60, st); a.root.updateMatrixWorld(true); };
const setup = (kind, lod = 1, seed = 1) => { toyTier.lod = lod; return createCharacter({ kind, seed }); };
const kit = v => Object.fromEntries('backpack gloves exo shoes jammer flash vest jack drill'.split(' ').map((k, i) => [k, v[i]]));
const levels = [[0,0,0,0,0,0,0,0,0], [1,1,0,1,0,0,0,0,0], [4,4,1,1,0,0,1,0,1], [8,4,4,4,1,1,1,1,1], [8,7,8,8,4,3,2,1,1], [12,10,12,8,10,5,4,1,1]].map(kit);
test('原骨架、站高和面宽', () => {
  assert.deepEqual(BONES.slice(0, 25).map(b => b[0]), 'hips chest head armL foreL handL armR foreR handR thighL shinL footL thighR shinR footR bag bagTop ear eyes tail rig dish gyro bit coat'.split(' '));
  assert.equal(B.browL, 25); assert.equal(BONES.length, 36); /* 骨骼贴图 12×12 正好放满 36 块，再加就要变大 */
  assert.equal(REST[B.head][1], 1.07); assert.ok(Math.abs(REST[B.shinR][1] - .3) < 1e-6);
  const g = setup('player').mesh.geometry, p = g.attributes.position;
  let w = 0, h = 0;
  for (const [a, b] of g.userData.parts.head) for (let i = a; i < b; i++) { w = Math.max(w, Math.abs(p.getX(i))); h = Math.max(h, p.getY(i)); }
  assert.ok(w * 2 <= .67 && Math.abs(h - 1.966) < .002, [w, h].join());
});
for (const [kind, caps] of [['player', [6100, 5900, 5700, 440]], ['guard', [5000, 2600, 1600, 220]]]) {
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
      look(2); const c = m.geometry; assert.notEqual(c, g); assert.equal(twin.geometry, c, '剪影跟着换'); assert.ok(draw(c) > n * (kind === 'player' ? 1.25 : 1.4) && draw(c) < 14000, `${n} → ${draw(c)}`);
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
  // 猫老板的眼皮是展开来盖住眼睛的：1 全闭，接近 0 全睁
  run(p, { bump: { r: { t: .05 }, dizzy: 1 } }); assert.ok(b[B.upper].scale.y > .9);
  run(p, { bump: { dizzy: .5 } }); assert.ok(b[B.upper].scale.y > .5 && b[B.upper].scale.y < 1 && b[B.jaw].rotation.x > .05);
  run(p, { bump: { holdK: .001 } }); assert.ok(b[B.upper].scale.y < .01 && b[B.jaw].rotation.x < .01);
  run(p, { grabbed: true, stun: true }); assert.ok(b[B.upper].scale.y < .01 && b[B.jaw].rotation.x > .15);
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
      const g = a.mesh.geometry; colors.add(a.mesh.material.uuid); assert.equal(a.mesh.material, g.userData.mat);
      for (const id of ['head', 'backpack', 'vest', 'shoes', 'gloves', 'tail']) assert.ok(g.userData.parts[id]?.length);
    }
    assert.equal(colors.size, 3); dressPlayer(gear);
    for (const q of [0, 1]) assert.ok(dataOf('player', q).si.every(x => x < 27));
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
  assert.ok(cast.on);
  for (const [kind, key] of [['muscle', 'bear'], ['smith', 'raccoon']]) {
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
    for (const q of [0, 1]) assert.ok(dataOf(key, q).si.every((x) => x < 24));
  }
});

test('带贴图的猫和兔子：一次绘制、装备指到白块、举手时肩膀不拧细、不断开', async () => {
  const { restOf } = await import('../src/art/castSkin.js'), { Vector3 } = await import('three'), { SKIN } = await import('../src/data/tune/skin.js');
  for (const kind of ['player', 'runner']) for (const lod of [1, .74, .5]) {
    const a = setup(kind, lod), m = a.mesh, g = m.geometry, uv = g.attributes.uv; assert.ok(uv && m.material.map && !g.groups.length && g.index.array.every((i) => i < uv.count), kind);
    a.closeUp(); assert.notEqual(m.geometry, g); assert.ok(m.geometry.attributes.uv); assert.equal(m.material, m.geometry.userData.mat); assert.ok(draw(m.geometry) < 14000);
    // 举手到顶：肩头一圈绕着转轴还有原来七成粗（没拧细），相邻两点没被扯开三倍（没断、没破）
    const g2 = m.geometry, P = g2.attributes.position, I = g2.attributes.skinIndex, W = g2.attributes.skinWeight, part = new Set(); assert.equal(restOf(kind).length, 36);
    const has = (i, k) => [0, 1, 2, 3].reduce((s, j) => s + (I.getComponent(i, j) === k ? W.getComponent(i, j) : 0), 0); for (let i = 0; i < P.count; i++) if (has(i, B.shL1) + has(i, B.shL2) > .05) part.add(i); assert.ok(part.size > 25, kind + lod + part.size);
    const at = (i) => m.applyBoneTransform(i, new Vector3().fromBufferAttribute(P, i)), pose = (x) => { for (let i = 0; i < 60; i++) a.animate(1 / 30, { pose: { L: [x, .2, .2, 0], R: [x, .2, .2, 0] } }); a.root.updateMatrixWorld(true); m.skeleton.update(); };
    const edges = [], ix = g2.index.array; for (let t = 0; t < g2.drawRange.count && t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const p = ix[t + e], q = ix[t + (e + 1) % 3]; if (part.has(p) && part.has(q)) edges.push([p, q]); }
    const size = () => { const L = edges.map(([p, q]) => at(p).distanceTo(at(q))), o = new Vector3().setFromMatrixPosition(m.skeleton.bones[B.shL1].matrixWorld).applyMatrix4(m.matrixWorld.clone().invert()); let r = 0; for (const i of part) { const v = at(i).sub(o); r += Math.hypot(v.y, v.z); } return [L, r / part.size]; };
    pose(0); const [L0, r0] = size(); for (const x of [1.57, 2.3, 2.9]) { pose(x); const [L1, r1] = size(); assert.ok(r1 > r0 * .7, `${kind} ${lod} 抬 ${x} 肩膀 ${r0.toFixed(3)} → ${r1.toFixed(3)}`); const torn = L1.filter((l, i) => l > .03 && l > L0[i] * 3.4).length; assert.ok(torn < edges.length * .03, `${kind} ${lod} 抬 ${x} 扯开 ${torn}/${edges.length}`); }
  }
});

test('猫的肩带从胸前翻过肩头连到背后，没有一段陷进衣服', async () => {
  const { Vector3, Ray } = await import('three'), q = [0, 1, 2].map(() => new Vector3()), ray = new Ray(new Vector3(), new Vector3(1, 0, 0)), hit = new Vector3();
  for (const near of [false, true]) { // 肩带翻上肩头和翻下肩头的两条边上，都要高出衣服八毫米以上（正中间压着立领，不好量）
    const a = setup('player'); if (near) a.closeUp(); const g = a.mesh.geometry, P = g.attributes.position, ix = g.index.array, of = (id) => { const R = g.userData.parts[id], o = []; for (let t = 0; t < g.drawRange.count && t < ix.length; t += 3) if (R.some(([s, e]) => ix[t] >= s && ix[t] < e)) o.push([0, 1, 2].map((k) => new Vector3().fromBufferAttribute(P, ix[t + k]))); return o; }, strap = of('straps'), vest = of('vest');
    const down = (list, x, z) => { let y = 0; ray.origin.set(x, 1.5, z); ray.direction.set(0, -1, 0); for (const [A, B2, C] of list) if (ray.intersectTriangle(A, B2, C, false, hit) && hit.y < 1.1) y = Math.max(y, hit.y); return y; };
    let gap = 0; for (const sx of [-1, 1]) for (const z of [-.06, .04]) { let best = -1; for (let x = .1; x < .2; x += .01) { const s = down(strap, x * sx, z); const c = down(vest, x * sx, z); if (s && c) best = Math.max(best, s - c); } if (best < .008) gap++; }
    assert.equal(gap, 0, `${near ? '近景' : '平时'} 肩头有 ${gap} 处看不见肩带`);
  }
});
test('六套装备在三档画质下，每个点都挂在骨头上，护肩有自己的骨头', () => {
  for (const lod of [1, .74, .5]) for (const gear of levels) {
    const a = setup('player', lod); a.setGear(gear); const g = a.mesh.geometry, W = g.attributes.skinWeight; for (let i = 0; i < W.count; i++) { const s = W.getX(i) + W.getY(i) + W.getZ(i) + W.getW(i); assert.ok(Math.abs(s - 1) < 1e-5, `${lod} 第 ${i} 点权重 ${s}`); }
    if (gear.exo > 3) { const run = g.userData.parts.exo.filter(([p]) => [B.padL, B.padR].includes(g.attributes.skinIndex.getX(p))); assert.ok(run.length >= 2, '护肩不见了'); }
  }
});

test('抬手时大臂不从护肩里穿出来，举手时手不插进雷达盘', async () => {
  const { Vector3, Ray } = await import('three'), ray = new Ray(), hit = new Vector3(), v = new Vector3(), arms = [[0, .2, .15], [1.57, .1, .1], [1.57, .9, .1], [2.2, .7, .3], [2.9, .5, .2], [2.9, .25, .25]];
  const a = setup('player'); a.setGear(levels[5]); const m = a.mesh, g = m.geometry, P = g.attributes.position, I = g.attributes.skinIndex, ix = g.index.array, n = draw(g) * 3, b = m.skeleton.bones;
  for (const [x, z, e] of arms) {
    for (let i = 0; i < 60; i++) a.animate(1 / 30, { pose: { L: [x, z, e, 0], R: [x, z, e, 0] } }); a.root.updateMatrixWorld(true); m.skeleton.update(); const at = (i) => m.applyBoneTransform(i, new Vector3().fromBufferAttribute(P, i)).applyMatrix4(m.matrixWorld);
    for (const [pad, arm] of [[B.padL, B.armL], [B.padR, B.armR]]) { // 从肩到肘的中线碰不到护肩
      const s = b[arm].getWorldPosition(new Vector3()), to = b[arm + 1].getWorldPosition(new Vector3()), len = s.distanceTo(to); ray.set(s, to.clone().sub(s).normalize()); let bad = 0;
      for (let t = 0; t < n; t += 3) if (I.getX(ix[t]) === pad && ray.intersectTriangle(at(ix[t]), at(ix[t + 1]), at(ix[t + 2]), false, hit) && hit.distanceTo(s) < len) bad++; assert.equal(bad, 0, `抬 ${x} 外展 ${z}：大臂穿过护肩`);
    }
    let near = 9; const palm = b[B.handL].localToWorld(new Vector3(0, -.06, .01)); for (let i = 0; i < P.count; i++) if (I.getX(i) === B.dish) near = Math.min(near, at(i).distanceTo(palm)); assert.ok(near > .1, `抬 ${x}：手心离雷达盘 ${near.toFixed(3)}`);
  }
});

test('兔子仰头，脖子和领子之间没有缝', async () => {
  const { Vector3, Ray } = await import('three'), a = setup('runner'); for (const near of [0, 1]) { if (near) a.closeUp(); for (let i = 0; i < 60; i++) a.animate(1 / 30, { pose: { L: [0, .2, .1, 0], R: [0, .2, .1, 0], headX: -.5 } });
    a.root.updateMatrixWorld(true); const m = a.mesh, g = m.geometry, P = g.attributes.position, ix = g.index.array, n = draw(g) * 3, h = m.skeleton.bones[B.head].getWorldPosition(new Vector3()), hit = new Vector3(); m.skeleton.update();
    const at = (i) => m.applyBoneTransform(i, new Vector3().fromBufferAttribute(P, i)).applyMatrix4(m.matrixWorld), T = []; for (let t = 0; t < n; t += 3) { const q = [at(ix[t]), at(ix[t + 1]), at(ix[t + 2])]; if (q.some((p) => Math.abs(p.y - h.y) < .1 && Math.hypot(p.x, p.z - h.z) < .16)) T.push(q); }
    // 从正前方平着看过来，脖子那一段每一行都得有东西挡着
    const ray = new Ray(); let open = 0; for (let y = -.05; y < .06; y += .008) for (let x = -.035; x < .04; x += .01) { ray.set(new Vector3(h.x + x, h.y + y, 2), new Vector3(0, 0, -1)); if (!T.some(([p, q, r]) => ray.intersectTriangle(p, q, r, true, hit) && hit.z > h.z - .02)) open++; } assert.equal(open, 0, `${near ? '近景' : '平时'} 脖子有 ${open} 处看穿了`); }
});

const glasses = ['hacker', 'driver', 'swat'];
test('镜片跟头换档，低档实色，老街和车窗不丢眼睛，倒影和投影只切范围', async () => {
  const { bust } = await import('../src/art/kitCrew.js');
  for (const kind of glasses) {
    const read = async (id) => (await import('../src/art/gpt/' + kind + id + '.js')).default;
    const body = (d) => d.tris - d.parts.find((p) => p.n === 'head').tris, shadow = body(await read('CastShadow')) + (await read('HeadShadow')).tris;
    assert.ok(shadow <= 280);
    for (const [i, lod] of [.55, .74, 1].entries()) {
      const a = setup(kind, lod), m = a.mesh, far = m.geometry, low = a.lens?.geometry, b = m.skeleton.bones, base = body(await read('Cast' + i)), p = FACE[kind];
      assert.equal(!!a.lens, !!i); assert.equal(bust(kind).children.some(o => o.material.transparent), !!i);
      if (i) { assert.equal(a.lens.parent, b[p.screen ? B.head : B.ear]); assert.equal(a.lens.material.opacity, p.opacity); assert.ok(!a.lens.castShadow); }
      for (const close of [false, true]) {
        if (close) a.closeUp();
        const g = m.geometry, d = await read('Head' + (close ? i ? 3 : 1 : i)), lens = d.parts.find(x => x.n === 'lens').tris;
        assert.equal(draw(g), base + d.tris - (i || p.screen ? lens : 0));
        if (i) {
          assert.equal(draw(a.lens.geometry), lens);
          m.onBeforeShadow(null, null, null, null, g); assert.equal(draw(g), shadow); m.onAfterShadow(null, null, null, null, g);
          if (i === 2 || close) {
            const cam = new PerspectiveCamera(), n = draw(g); cam.userData.cullKey = 'reflect';
            m.onBeforeRender(null, null, cam, g); assert.ok(draw(g) > base && draw(g) < n);
            m.onAfterRender(null, null, cam, g); assert.equal(draw(g), n); assert.equal(g.drawRange.start, 0);
          }
        }
        const buffers = [g, a.lens?.geometry].filter(Boolean).flatMap(v => [v.index, ...Object.values(v.attributes)]), snapshot = buffers.map(v => [v.array, v.version, v.array.slice()]);
        for (const face of Object.keys(p.poses)) { run(a, { face }); assert.ok(b.every(o => o.matrixWorld.elements.every(Number.isFinite))); }
        buffers.forEach((v, j) => { assert.equal(v.array, snapshot[j][0]); assert.equal(v.version, snapshot[j][1]); assert.deepEqual(v.array, snapshot[j][2]); });
      }
      const cam = new PerspectiveCamera(40, 1); cam.position.z = 15; cam.updateMatrixWorld(); m.onBeforeRender(null, null, cam, m.geometry); a.animate(1 / 60);
      assert.equal(m.geometry, far); assert.equal(a.lens?.geometry, low);
    }
    for (const q of [0, 1]) assert.ok(dataOf(kind, q).si.every(x => x < 27));
  }
});
test('特警八种执勤表情，黑客露眼，车神推镜', () => {
  const face = (st) => { const a = setup('swat'); run(a, st); return [B.ear, B.eyes, B.jaw, B.upper, B.lower, B.lipL, B.lipR, B.browL, B.browR].flatMap(i => a.mesh.skeleton.bones[i].matrix.elements); };
  const seen = new Set();
  for (const [duty, elapsed, name] of [['idle', 0, 'idle'], ['patrol', 1, 'scan'], ['windup', 0, 'wide'], ['alert', 0, 'scream'], ['stun', .1, 'splat'], ['stun', 1, 'dizzy'], ['enter', 0, 'grin'], ['lunge', 0, 'roar']]) {
    const v = face({ duty, elapsed, stun: duty === 'stun' }); assert.deepEqual(v, face({ face: name })); seen.add(v.join());
  }
  assert.equal(seen.size, 8);
  for (const [kind, action] of [['hacker', 'listen'], ['driver', 'wave']]) {
    const a = setup(kind), anchor = a.lens.parent.position, [y, z] = FACE[kind].slide;
    run(a, { action }); assert.ok(Math.abs(anchor.y - BONES[B.ear][3] - y) < .001 && Math.abs(anchor.z - z) < .001);
  }
});
test('黑幕每种角色只预热一份，旧版整套回退', async () => {
  const roles = ['runner', 'muscle', 'smith', ...glasses], group = new Mesh(), warmed = [];
  for (const kind of [...roles, ...roles]) {
    const a = setup(kind), p = a.mesh.userData.prime, start = p[1];
    p[1] = () => { warmed.push(kind); return start(); }; group.add(a.root);
  }
  await primeFaces(group, async () => {}); assert.deepEqual(warmed, roles);
  try {
    cast.on = false;
    for (const kind of [...roles, 'guard', 'player']) { const a = setup(kind); assert.ok(!a.lens && !a.mesh.userData.prime && !a.mesh.geometry.userData.cap); }
  } finally { cast.on = true; }
});
test('副驾驶认得伙计名，浣熊坐下时礼帽不顶车顶', async () => {
  const { createVan } = await import('../src/art/van.js'), { RoofSheet, vanSurf } = await import('../src/art/vanBody.js'), { Vector3 } = await import('three');
  const { SUIT_HEIGHT } = await import('../src/data/tune/suit.js'), { KINDS } = await import('../src/art/characterKit.js');
  toyTier.lod = 1;
  const van = createVan(), roof = new RoofSheet(vanSurf(-2.5)), v = new Vector3(), at = new Vector3();
  for (const [id, kind] of [['rabbit', 'runner'], ['bear', 'muscle'], ['raccoon', 'smith'], ...glasses.map(k => [k, k])]) {
    van.seat(id); const riders = []; van.body.traverse(o => { if (o.isSkinnedMesh) riders.push(o); });
    assert.deepEqual(riders.map(o => o.userData.prime?.[0]), [kind]);
    if (kind !== 'smith') continue;
    const m = riders[0], g = m.geometry, points = new Set(g.index.array.subarray(0, g.drawRange.count));
    for (let t = 0; t <= 60; t++) {
      if (t) van.animate(1 / 60);
      if (t % 12) continue;
      van.root.updateMatrixWorld(true); const local = van.body.matrixWorld.clone().invert().multiply(m.matrixWorld);
      assert.ok(m.parent.scale.y * SUIT_HEIGHT[kind] / KINDS[kind].scale >= .76);
      for (const i of points) {
        m.applyBoneTransform(i, v.fromBufferAttribute(g.attributes.position, i)).applyMatrix4(local);
        if (v.y > 1.7) assert.ok(v.y < roof.at(v.x, v.z, at).y);
      }
    }
  }
  van.seat(null);
});
test('探窗和扔东西时，手、耳朵和帽顶都能过侧窗上沿', async () => {
  const { default: United } = await import('../src/escape/mods/road/united.js'), { default: Driver } = await import('../src/escape/mods/road/driver.js');
  const { Group, Vector3 } = await import('three'), { vanSurf } = await import('../src/art/vanBody.js'), frame = vanSurf(-2.5), v = new Vector3();
  // 侧窗上沿前低后高，取靠前的 1.93 米。只看穿过门板那一小段，伸出车外的可以更高。
  const x = frame.at(frame.uz(1.4), 1.93, new Vector3()).x; toyTier.lod = 1;
  for (const id of ['rabbit', 'bear', 'raccoon', ...glasses]) {
    const E = { t: 0, run: { kit: { crew: [{ id }] } }, van: { model: { body: new Group() } }, dyn: { def: nop } };
    const driver = id === 'driver', mod = driver ? new Driver(E) : new United(E); mod.build();
    const seat = driver ? mod : mod.seats[0], m = seat.m, p = m.geometry.attributes.position;
    assert.equal(m.children.length, +glasses.includes(id));
    for (const swing of [0, .25, .5]) for (const t of [0, 1, 2]) {
      E.t = t;
      if (driver) { mod.up = swing; mod._sit(0); } else { seat.sw = swing; seat.up = 1; mod._sit(seat, 0); }
      m.updateWorldMatrix(true, false);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        if (Math.abs(Math.abs(v.x) - Math.abs(x)) < .02) assert.ok(v.y < 1.93, id + ' ' + v.y);
      }
    }
  }
});

test('触屏的保安和顾客只走位时不重传骨骼，摆姿势和道具碰到骨头都能传，最终位置与原来相同', async () => {
  const { Matrix4 } = await import('three');
  for (const kind of ['guard','reader']) {
    const a = createCharacter({ kind, seed: 7 }), b = createCharacter({ kind, seed: 7, local: true });
    const bones = c => c.mesh.skeleton, tex = () => bones(b).boneTexture.version;
    const sample = c => {
      c.root.updateMatrixWorld(true); const s = bones(c); s.update(); if (!s.boneTexture) s.computeBoneTexture();
      const base = new Matrix4().multiplyMatrices(c.mesh.matrixWorld, c.mesh.bindMatrixInverse);
      return s.bones.flatMap((_,i) => new Matrix4().fromArray(s.boneMatrices,i*16).premultiply(base).elements);
    };
    const check = () => { const x = sample(a), y = sample(b); assert.ok(x.every((e,i) => Math.abs(e-y[i]) < 1e-5)); };
    check(); const v = tex();
    for (const c of [a,b]) { c.root.position.set(-3,2,4); c.root.rotation.y = 1.2; }
    check(); assert.equal(tex(),v);
    for (const c of [a,b]) c.animate(1/30,{speed:3,duty:'chase'});
    check(); assert.equal(tex(),v+1);
    for (const c of [a,b]) bones(c).bones[B.ear].position.y += .4;
    check(); assert.equal(tex(),v+2);
  }
});

test('触屏旁人的头、手和临时挂件跟原骨架走，单取耳尖也能拿到当前位置', async () => {
  const { Object3D, Vector3 } = await import('three'), p = [false,true].map(local => createCharacter({kind:'guard',seed:5,local}));
  const ears = p.map(c => c.mesh.skeleton.bones[B.ear]), clips = ears.map(() => new Object3D());
  for (const attach of [false,true,false]) {
    p.forEach((c,i) => {
      if (attach) ears[i].add(clips[i]); else clips[i].removeFromParent();
      c.root.position.x += 1; c.root.rotation.y += .35; c.animate(1/30,{speed:4,duty:'chase'}); c.root.updateMatrixWorld(true);
    });
    for (const key of Object.keys(p[0].anchors)) assert.ok(p[0].anchors[key].matrixWorld.equals(p[1].anchors[key].matrixWorld));
    if (attach) assert.ok(clips[0].matrixWorld.equals(clips[1].matrixWorld));
    assert.ok(ears[0].getWorldPosition(new Vector3()).equals(ears[1].getWorldPosition(new Vector3())));
  }
});
test('伸手够东西：旧身子、猫、兔子胳膊长短不同，手心都落在那一点上', async () => {
  const { reach } = await import('../src/art/reach.js'), { Vector3 } = await import('three');
  for (const kind of ['player', 'runner', 'guard']) { const a = setup(kind), b = a.mesh.skeleton.bones; run(a, {}); for (const [s, x] of [['L', 1], ['R', -1]]) { const S = b[B['arm' + s]].getWorldPosition(new Vector3()), to = S.clone().add(new Vector3(x * .05, -.06, .25)); assert.equal(reach(a, s, to.x, to.y, to.z), 0); a.root.updateMatrixWorld(true); const d = b[B['hand' + s]].localToWorld(new Vector3(0, -.055, 0)).distanceTo(to); assert.ok(d < .012, `${kind} ${s} 差 ${(d * 100).toFixed(1)} 厘米`); } }
});
