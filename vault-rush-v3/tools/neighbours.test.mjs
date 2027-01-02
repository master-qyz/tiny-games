// 游戏的材质文件一加载就要画贴图，node 里没有页面：给一套画什么都不报错的假画布
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};
await import('../src/art/cast3/special.js'); // 游戏里从抢劫入口进来时登记
import test from 'node:test';
import assert from 'node:assert/strict';

const publicKinds = ['auntie', 'office', 'kid', 'milk', 'uncle', 'mum', 'student'];
const street = ['guide', 'sales', 'smith', 'kid', 'milk', 'uncle', 'mum', 'student', 'wang', 'chen', 'bean', 'auntie', 'teller', 'qiang', 'sun', 'bard', 'mei', 'long', 'clerk', 'office'], bank = ['granny', 'teller', 'clerk', 'lady', 'tourist', 'reader', 'courier'];
const key = (id) => publicKinds.includes(id) ? 'n:' + id + ':0' : id;
await import('../src/art/cast3/folk.js');
await import('../src/art/cast3/bank.js'); // 游戏里由街景和抢劫各自登记，单测先叫齐
const { register, geoOf } = await import('../src/art/gpt/index.js');
for (const id of new Set([...street, ...bank, 'chairman', 'butler', 'foreman', 'qin', 'chef', 'straw', 'cap'])) register((await import('../src/art/gpt/folk_cast_' + id + '.js')).default);
const { Kit } = await import('../src/art/kit.js'), { dataOf, specOf } = await import('../src/street/people/looks.js'), { HOLDS } = await import('../src/street/people/props.js');
const { skinned, cast } = await import('../src/art/characterCast.js'), { neighbour } = await import('../src/art/neighbours.js'), { B } = await import('../src/art/characterKit.js');
const { skinParts, restOf } = await import('../src/art/castSkin.js'), { NB, PALM, follow, solve } = await import('../src/street/people/bones.js');
const { toyTier } = await import('../src/art/toyShader.js'), { buildCharacter } = await import('../src/art/characterParts.js'), { purse, newspaper, handbag } = await import('../src/art/characterCivs.js');

test('新街坊近远两档都能眨眼、说话，投影走原来的区间', () => {
  for (const id of street) for (const q of [1, 0]) {
    const k = key(id), d = dataOf(k, q);
    assert.ok(neighbour(id) && specOf(k).lips && (id === 'student' ? !d.si.includes(B.eyes) : d.si.includes(B.eyes)) && d.si.includes(B.bagTop), k);
    assert.ok(d.si.every((i) => i < (d.uv ? NB : 20)) && d.pos.every(Number.isFinite) && d.nor.every(Number.isFinite), k);
    for (let i = 0; i < d.sw.length; i += 4) assert.ok(Math.abs(d.sw[i] + d.sw[i + 1] + d.sw[i + 2] + d.sw[i + 3] - 1) < .0001, k);
    if (specOf(k).frame) {
      assert.equal(d.uv.length * 3, d.pos.length * 2);
      const n = skinParts(specOf(k).kind, 'shade').reduce((sum, x) => sum + x.idx.length, 0), visible = new Set(d.idx);
      assert.ok(n > 0 && n < d.idx.length); assert.equal(d.shade.length, n); assert.ok(d.shade.every((i) => !visible.has(i) && i < d.pos.length / 3));
      assert.ok(d.idx.length <= (q ? 3300 : 1500) * 3, k);
    } else {
      assert.ok(d.shade.length && d.shade.length <= 260 * 3 && d.shade.every((i) => i >= d.pos.length / 3 && i < (d.pos.length + d.cast.pos.length) / 3), k);
      assert.ok(d.idx.length <= (q ? 2600 : 900) * 3, k);
    }
  }
  for (const id of publicKinds) {
    const prints = Array.from({ length: 50 }, (_, i) => dataOf('n:' + id + ':' + i).print.key);
    assert.equal(new Set(prints).size, 5); assert.notEqual(prints[0], prints[4]);
  }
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
    for (const k of [...street.map((id) => key(id) + '+3'), 'n:auntie:41:dance', 'n:auntie:31:straw']) for (const prop of ['', '#' + heaviest, '#fans']) assert.ok(count(k + prop) <= (specOf(k).frame ? q ? 3300 : 1500 : q ? 2600 : 900), k + prop);
  }
});
test('银行平民把脱手的包和报纸也算进去，换回旧版时不复用新模型', () => {
  const prev = toyTier.lod;
  try {
    for (const id of bank) for (const lod of [1, .74, .5]) {
      toyTier.lod = lod;
      const g = buildCharacter(id), k = new Kit(); if (id === 'granny') handbag(k); if (id === 'lady') purse(k); if (id === 'reader') newspaper(k);
      const n = (Math.min(g.drawRange.count, g.index.count) + k.idx.length) / 3;
      assert.ok(n > 400 && n <= (skinned(id) ? 3400 : lod === .5 ? 900 : 2600), id + ' ' + n); // 新人三档同一张网，连手里的包一起算
      if (lod !== .5) assert.ok(g.userData.shade[1] <= (skinned(id) ? 530 : 260) * 3);
      g.dispose();
    }
    cast.on = false; toyTier.lod = 1;
    for (const id of [...street, ...bank]) assert.equal(neighbour(id), false);
    const g = buildCharacter('teller'); assert.ok(g.drawRange.count > 2600 * 3); g.dispose();
  } finally { cast.on = true; toyTier.lod = prev; }
});
test('摊主、路人、舞狮和门岗连同手持物一起计数', () => {
  const keys = ['n:uncle:34:chef#skewers', 'n:uncle:37:straw#candied', 'n:uncle:38:apron#toy', 'n:uncle:35:cap#pigeonflag', 'n:student:46:lion', 'n:student:77#camera', 'n:milk:3#crate', 'n:milk:40#ladder', 'n:kid:7#balloon', 'n:mum:5'];
  for (const q of [1, 0]) {
    for (const k of keys) { const d = dataOf(k, q); assert.ok(d.uv && d.idx.length <= (q ? 3300 : 1500) * 3 && d.shade.length === skinParts(specOf(k).kind, 'shade').reduce((n, p) => n + p.idx.length, 0), k + ' ' + d.idx.length / 3); }
    for (const k of ['guard', 'guard2', 'guide#flag', 'sales#loupe', 'smith#scale']) {
      const d = dataOf(k, q); assert.ok(d.idx.length <= (d.uv ? q ? 3300 : 1500 : q ? 2600 : 900) * 3 && d.shade.length <= (d.uv ? 420 : 260) * 3 && d.si.includes(B.eyes) && d.si.includes(B.bagTop), k);
    }
    assert.notDeepEqual(dataOf('guard', q).col, dataOf('guard2', q).col);
    // 新版包跟胸骨，眉毛才用 bag。普通装背包，舞狮换成头饰。
    const extra = (k, b) => { const d = dataOf(k, q); return d.idx.some(i => d.si[4 * i] === b && d.col[3 * i] < 1); };
    assert.ok(extra(keys[4], B.head) && !extra(keys[4], B.chest) && extra('n:student:46', B.chest));
  }
});

test('豪宅和厂里连上可动配件，睡着张嘴也在限额内', async () => {
  const { makeButler, makeChairman } = await import('../src/art/special/mansionFolk.js'), { makeForeman } = await import('../src/art/special/mint.js'), prev = toyTier.lod;
  try {
    for (const f of [makeButler, makeChairman, makeForeman]) for (const lod of [1, .74, .5]) {
      toyTier.lod = lod; const a = f(); a.gape = 1; a.animate(.02, { t: 1 }); let tris = 0, shadow = 0;
      a.root.traverseVisible((m) => {
        const g = m.geometry; if (!g) return;
        const n = Math.min(g.drawRange.count, g.index.count); tris += n; if (m.castShadow) shadow += g.userData.shade?.[1] ?? n;
      });
      const { mesh, kind } = a, g = mesh.geometry, body = skinParts(kind, 'game').reduce((n, p) => n + p.idx.length, 0), props = { chairman: 48 + 82 * 2, butler: 178, foreman: 162 };
      assert.ok(a.skin && mesh.isSkinnedMesh && mesh.material.userData.skin === kind); assert.equal(mesh.skeleton.bones.length, 36);
      assert.equal(tris, body + props[kind] * 3, kind); assert.ok(tris <= 2600 * 3);
      if (lod === .5) { assert.equal(g.userData.shade, undefined); assert.equal(g.index.count, body); }
      else { assert.equal(shadow, 420 * 3); assert.deepEqual(g.userData.shade, [body, shadow]); }
      a.mesh.geometry.dispose();
    }
  } finally { toyTier.lod = prev; }
});
test('路边人投影只切区间，保留实例剔除的人数和原索引', async () => {
  const { Pool } = await import('../src/escape/pool.js'), { pegPerson } = await import('../src/escape/setpieces.js'), { reacher, hatman, cook } = await import('../src/escape/people.js');
  for (const proto of [pegPerson(), pegPerson(1), pegPerson(2, true), reacher(), reacher(1), hatman(), cook()]) {
    const p = new Pool({ add() {} }, proto, 3, { cull: true, colors: true, cast: true }), m = p.meshes[0], g = m.geometry, n = g.drawRange.count, { index } = g, v = index.version;
    assert.equal(p.meshes.length, 1); assert.ok(n > 0 && n <= 900 * 3);
    p.cull.ns = 1; p.cull.nv = 2; m.onBeforeShadow();
    assert.equal(m.count, 1); assert.equal(g.drawRange.start, n); assert.ok(g.drawRange.count > 0 && g.drawRange.count <= 260 * 3);
    m.onAfterShadow(); assert.equal(m.count, 2); assert.deepEqual(g.drawRange, { start: 0, count: n });
    assert.equal(g.index, index); assert.equal(index.version, v); g.dispose(); m.dispose(); proto.geometry.dispose();
  }
});
test('画廊六身蜡像只画一次本体，投影结束后恢复区间', async () => {
  const { Movers } = await import('../src/street/movers.js'), { default: gallery } = await import('../src/street/shops/gallery.js'), movers = new Movers();
  for (let visit = 0; visit < 6; visit++) {
    const ch = { id: 'gallery', movers: gallery.movers(3, { visit }), group: { add() {} }, mats: {} };
    movers.add(ch); const m = movers.find(ch, 'wax'), g = m.geometry, { index } = g, v = index.version, n = g.drawRange.count;
    assert.ok(m.castShadow && n > 0 && n <= 2600 * 3); m.onBeforeShadow();
    assert.equal(g.drawRange.start, n); assert.ok(g.drawRange.count > 0 && g.drawRange.count <= 260 * 3);
    m.onAfterShadow(); assert.deepEqual(g.drawRange, { start: 0, count: n }); assert.equal(g.index, index); assert.equal(index.version, v);
  }
});
test('两档书包都不超过肩宽的一点一五倍，三位摊主和老秦各有自己的五官', () => {
  for (const lod of ['n', 'f']) {
    const width = (part) => { const { min, max } = geoOf('folk_cast_student', lod + part).boundingBox; return max.x - min.x; };
    assert.ok(width('bag') <= 1.15 * width('arms'));
    const faces = ['uncle', 'chef', 'straw', 'cap', 'qin'].map((id) => geoOf('folk_cast_' + id, lod + 'eyes').attributes.position.array);
    for (const [i, a] of faces.entries()) for (const b of faces.slice(i + 1)) assert.notDeepEqual(a, b);
  }
});
test('茶桌边称重的铁匠双脚踩地，站起来或切回旧版时保留原姿势', async () => {
  const { seatBoots } = await import('../src/art/neighbours.js'), { solve, NB } = await import('../src/street/people/bones.js'), { N, I, pose } = await import('../src/street/people/acts.js'), { SEAT_H } = await import('../src/data/cast.js');
  const key = 'smith#scale', spec = specOf(key), t = new Float32Array(N);
  for (const q of [1, 0]) for (const act of ['idle', 'weigh']) {
    const { pos, si } = dataOf(key, q), off = q ? 0 : NB * 16, out = new Float32Array(NB * 16 + off);
    pose(act, .5, t);
    solve(t, { ph: 0, t: 0, sp: 0, blink: 1 }, { x: 0, y: act === 'idle' ? 0 : SEAT_H.stool - spec.seat * spec.scale, z: 0, yaw: 0, s: 1 }, spec, out, off);
    const orig = out.slice();
    try { cast.on = false; seatBoots(out, off, t[I.sit], 0, spec.frame); assert.deepEqual(out, orig); } finally { cast.on = true; }
    seatBoots(out, off, t[I.sit], 0, spec.frame);
    if (act === 'idle') assert.deepEqual(out, orig);
    for (const foot of [B.footL, B.footR]) {
      let min = Infinity; const f = off + foot * 16;
      for (let i = 0; i < pos.length / 3; i++) if (si[i * 4] === foot) min = Math.min(min, out[f + 1] * pos[i * 3] + out[f + 5] * pos[i * 3 + 1] + out[f + 9] * pos[i * 3 + 2] + out[f + 13]);
      assert.ok(Math.abs(min) < .006, act + ' ' + min);
    }
  }
});

test('同一张脸可轮流做街坊、蜡像、路人和理发店客人，切向随发卷转', async () => {
  const { stillHead, carriedGeo } = await import('../src/art/neighbours.js'), { FINISH } = await import('../src/data/tune/surfaces.js');
  const mat = (p, i) => Math.floor(.5 - p[i + 2]);
  for (const at of ['road', 'wax', 'road', 'barber', 'wax']) {
    const k = new Kit(); assert.ok(stillHead(k, at === 'barber' ? 'office' : 'uncle', at));
    const flow = new Set(); let face = 0;
    for (let i = 0; i < k.pos.length; i += 3) {
      const id = mat(k.pbr, i); if (id === FINISH.skin[0]) face++;
      if (id < FINISH.hair[0] || id > FINISH.hairZ[0]) continue;
      const p = k.pbr[i], dir = [0, 8, 16].map((b) => ((p >> b) & 255) - 128);
      flow.add(p); assert.ok(Math.abs(Math.hypot(...dir) - 127) < 1);
      assert.ok(Math.abs(dir.reduce((s, v, j) => s + v * k.nor[i + j], 0)) < 1);
    }
    assert.equal(flow.size > 3, at !== 'wax'); assert.equal(face > 0, at !== 'wax');
  }
  for (const name of ['butler', 'foreman', 'granny', 'lady']) {
    const p = carriedGeo(name).attributes.pbr;
    assert.ok(p.array.some((v, i) => i % 3 === 1 && v === 1), name + ' 的金属');
    if (name === 'granny' || name === 'lady') assert.ok(p.array.some((v, i) => !(i % 3) && mat(p.array, i) === FINISH.hide[0]));
  }
});

const crew = ['swat', 'rabbit', 'bear', 'raccoon', 'hacker', 'driver', 'wang', 'teller', 'clerk', 'player'];
test('新模型和原装束都在，老秦、铁匠不能认成银行的保安、浣熊', () => {
  assert.equal(NB, 27);
  for (const id of ['guard', 'guard2']) assert.equal(specOf(id).frame, null);
  assert.equal(specOf('smith').kind, 'blacksmith'); assert.equal(specOf('raccoon').kind, 'smith');
  assert.equal(specOf('n:student:46:lion').kind, 'student');
  for (const id of ['wang', 'wang+3', 'teller', 'clerk']) {
    const s = specOf(id), old = geoOf('folk_cast_' + s.kind, 'nhead').boundingBox.max.y, top = Math.max(...skinParts(s.kind, 'game', (k) => k === 'head').flatMap(p => [...p.pos.filter((_, i) => i % 3 === 1)]));
    assert.ok(Math.abs(s.scale * top - ({ wang: .98, teller: .97, clerk: .99 })[s.kind] * old) < .001, id);
  }
  for (const id of new Set([...crew, ...street.map(key)])) {
    const s = specOf(id), d = dataOf(id), n = dataOf(id, 1);
    assert.ok(s.frame && skinned(s.kind)); assert.equal(d.uv.length * 3, d.pos.length * 2);
    assert.ok(d.idx.length <= 1500 * 3 && d.idx.length > 700 * 3, id); assert.equal(d.shade.length, n.shade.length);
    if (!['player', 'rabbit'].includes(id)) {
      assert.ok(n.idx.length <= 3300 * 3);
      assert.deepEqual(PALM.L(s), restOf(s.kind)[B.handL]); assert.deepEqual(PALM.R(s), restOf(s.kind)[B.handR]);
    } else assert.ok(d.idx.some((i) => d.col[3 * i] < 1), '不能减掉挎包 ' + id);
    for (const g of [d, n]) {
      // 只看真正画出来的三角形。眼皮很薄，简化时可能整片消失，光看骨架或投影替身抓不住。
      if (!['swat', 'driver', 'hacker', 'n:student:0'].includes(id)) for (const sign of [-1, 1]) assert.ok(g.idx.some((i) => g.si[i * 4] === B.eyes && g.pos[i * 3] * sign > 0), id);
      if (id !== 'swat') assert.ok(g.idx.some((i) => g.si[i * 4] === B.bagTop), id);
      assert.ok(g.si.every((b) => b < NB)); assert.ok(g.sw.every((w) => w >= 0 && w <= 1));
      for (let i = 0; i < g.sw.length; i += 4) assert.ok(Math.abs(g.sw[i] + g.sw[i + 1] + g.sw[i + 2] + g.sw[i + 3] - 1) < 1e-6);
    }
  }
});
test('每种身材左右手分别握住目标，鼓掌能合拢，眨眼和说话只动骨头', async () => {
  const { Vector3 } = await import('three'), { grip } = await import('../src/street/people/grip.js'), { pose, N } = await import('../src/street/people/acts.js');
  const out = new Float32Array(NB * 16), t = new Float32Array(N), g = { ph: 0, t: 0, sp: 0, blink: 1, talk: 0 }, at = { x: 1, y: .3, z: -1, yaw: .69, s: .9 };
  for (const k of new Set([...crew, ...street.map(key)])) {
    const s = specOf(k), f = s.frame, d = dataOf(k, 1), hand = (left) => follow(out, 0, left ? B.handL : B.handR, ...(left ? PALM.L : PALM.R)(s), new Vector3());
    const targets = [1, -1].map((i) => new Vector3(i * (f.arm + .05), f.abs[10] - .06, .25).multiplyScalar(s.scale * at.s).applyAxisAngle(new Vector3(0, 1, 0), at.yaw).add(at));
    pose('hold', 0, t); grip(...targets)(t, at, s); solve(t, g, at, s, out, 0);
    targets.forEach((p, i) => assert.ok(p.distanceTo(hand(!i)) < .001, k));
    pose('clap', Math.PI / 10, t, f); solve(t, g, at, s, out, 0);
    assert.ok(hand(true).distanceTo(hand(false)) < 2.1 * f.hand * s.scale * at.s, k);
    const eyes = B.eyes * 16, jaw = B.bagTop * 16, snap = out.slice();
    solve(t, { ...g, talk: 1, blink: -1 }, at, s, out, 0);
    for (const b of [eyes, jaw]) assert.notDeepEqual(out.slice(b, b + 16), snap.slice(b, b + 16));
    for (const act of ['idle', 'walk', 'sit', 'sitswing', 'clap', 'hang', 'wave', 'cheer', 'salute', 'fandance']) for (const t0 of [0, .3, 1.3]) {
      pose(act, t0, t, f); solve(t, { ...g, t: t0, sp: act === 'walk' ? 2 : 0 }, at, s, out, 0); assert.ok(out.every(Number.isFinite), k + act);
    }
    assert.equal(dataOf(k, 1), d);
  }
});
test('混排一张图，近远切换和投影不动索引和顶点。换装、换种子才需要换图', async () => {
  const { Crowd } = await import('../src/street/people/doll.js'), { dressPlayer } = await import('../src/street/people/looks.js');
  const c = new Crowd(), list = [...crew, 'wang+3', 'wang#rag', 'n:tourist:0', 'n:tourist:1', 'n:tourist:0#rag', 'guard'], build = () => { for (const _ of c.build(list)) void _; };
  dressPlayer({}); build(); const g = c.far.geometry, a = c.atlas, tex = a.mat.map, names = list.map((k) => dataOf(k).print?.key);
  assert.equal(c.near.length, 8); assert.equal(c.far.material, a.mat); assert.equal(a.cells.size, new Set(names.slice(0, -1)).size);
  assert.equal(g.groups.length, 0); assert.equal(names[6], names[11]); assert.notEqual(names[6], names[10]); assert.equal(names[12], names[14]); assert.notEqual(names[12], names[13]);
  assert.equal(g.attributes.position.count, g.attributes.uv.count); assert.ok(tex.image.width <= 2048 && tex.image.height <= 2048 && tex.generateMipmaps === false);
  const v = g.attributes.uv.count - 1; assert.equal(g.attributes.uv.getX(v) * tex.image.width, 128); assert.equal(g.attributes.uv.getY(v) * tex.image.height, 128);
  const people = list.map(() => ({ slot: -1 })), attrs = [g.index, ...Object.values(g.attributes), tex], versions = attrs.map((x) => x.version), idx = g.index.array, data = idx.slice(), n = g.drawRange.count;
  for (let i = 0; i < 8; i++) {
    c.take(i, i, list[i]); c.hide(i); people[i].slot = i; c.pack(people);
    c.far.onBeforeShadow(null, null, null, null, g); assert.equal(g.drawRange.start, n); assert.ok(g.drawRange.count > 0 && g.drawRange.count < n);
    c.far.onAfterShadow(null, null, null, null, g); assert.deepEqual(g.drawRange, { start: 0, count: n }); build();
  }
  assert.equal(c.far.geometry, g); assert.equal(c.atlas, a); assert.equal(g.index.array, idx); assert.deepEqual(idx, data); assert.deepEqual(attrs.map((x) => x.version), versions);
  const live = c.nearAt(0)[0]; live[13] = 1; c.take(0, -1); assert.equal(c.farAt(0)[0][13], 1);
  list.reverse(); build(); assert.equal(c.atlas, a); dressPlayer({ hood: 'gold' }); build(); assert.notEqual(c.atlas, a); c.dispose();
});
test('勺柄、筷子和开锁钩贴着拳心，抹布、杯子和账本随各自的手走', async () => {
  const { Triangle, Vector3 } = await import('three'), v = new Vector3(), t = new Triangle();
  for (const [key, left, right] of [['wang#chopsticks', .016, .008], ['wang+3#ladle', .016], ['wang#bowl', null, .008], ['raccoon#picks', .014, .007], ['driver#rag', null, true], ['wang#rag', null, true], ['hacker#icecup', null, true], ['clerk#greens', true, true],
    ['bard+3#erhu', .019, .01], ['smith#scale', .012, true], ['guide#flag', null, .009], ['sales#loupe', null, .013], ['sun#broom', null, .018], ['long#drum', .02, .02], ['mei#brush', true, true], ['n:uncle:1#basket', true], ['n:office:4#phone', true], ['n:kid:0#balloon', null, .005]]) {
    for (const q of [0, 1]) {
      const d = dataOf(key, q), spec = specOf(key), n = Math.max(...d.shade) + 1;
      assert.ok(d.idx.length <= (q ? 3300 : 1500) * 3, key);
      for (const [b, palm, contact] of [[B.handL, PALM.L(spec), left], [B.handR, PALM.R(spec), right]]) {
        if (!contact) continue;
        const p = new Vector3(...palm); let min = Infinity;
        for (let i = 0; i < d.idx.length; i += 3) {
          const a = d.idx[i]; if (a < n || d.si[4 * a] !== b) continue;
          const [i0, i1, i2] = d.idx.subarray(i, i + 3);
          for (const j of [i0, i1, i2]) { assert.equal(d.si[4 * j], b); assert.equal(d.sw[4 * j], 1); }
          t.a.fromArray(d.pos, 3 * i0); t.b.fromArray(d.pos, 3 * i1); t.c.fromArray(d.pos, 3 * i2);
          min = Math.min(min, t.closestPointToPoint(p, v).distanceTo(p));
        }
        assert.ok(min <= (contact === true ? spec.frame.hand + 1e-6 : contact), [key, q, b, min].join());
      }
    }
  }
});
test('近景和单人共用同一身，离街或换装也得等最后一位放手', async () => {
  const { Solo } = await import('../src/street/people/doll.js'), { dropNear, geoOf } = await import('../src/street/people/looks.js');
  dropNear();
  const a = new Solo('wang'), b = new Solo('wang#rag'), c = new Solo('wang+3'), mat = a.mesh.material;
  let tex = 0, body = 0;
  mat.map.addEventListener('dispose', () => tex++); a.mesh.geometry.addEventListener('dispose', () => body++);
  assert.equal(b.mesh.material, mat); assert.notEqual(c.mesh.material, mat); assert.notEqual(mat, dataOf('wang').mat);
  dropNear(); assert.equal(geoOf('wang', 1, true), null); assert.equal(body, 0); assert.equal(tex, 0);
  a.dispose(); assert.equal(body, 1); assert.equal(tex, 0); c.dispose(); assert.equal(tex, 0); b.dispose(); assert.equal(tex, 1);
});

test('一街五套不撞色，图集满了保留先来的格子，近景借同一张纹理', async () => {
  const { Folk } = await import('../src/street/people/folk.js'), { Crowd } = await import('../src/street/people/doll.js'), { atlasOf } = await import('../src/art/castAtlas.js');
  const F = new Folk(), suits = new Map(), list = [];
  for (const kind of publicKinds) {
    const picks = Array.from({ length: 5 }, (_, i) => F.keyOf({ look: 'n:' + kind + ':' + (5 * i), x: i, z: 0 }, {}, suits));
    assert.equal(new Set(picks.map((k) => dataOf(k).print.key)).size, 5); list.push(...picks);
  }
  F.dispose();
  const C = new Crowd({ near: 1 }); for (const _ of C.build(list)) void _;
  C.take(0, 0, list[0]); const a = C.atlas;
  assert.equal(a.cells.size, 35); assert.equal(a.mat.map.source, C.near[0].m.material.map.source); assert.ok(C.tris <= 1500 * list.length);
  C.dispose();
  const d = dataOf(list[0]), many = Array.from({ length: 70 }, (_, i) => ({ ...d, print: { ...d.print, key: '格' + i } })), it = atlasOf(many);
  let q; do q = it.next(); while (!q.done);
  const atlas = q.value, uv = d.uv.slice(); assert.equal(atlas.cells.size, 63); assert.ok(atlas.cells.has('格0') && !atlas.cells.has('格63'));
  atlas.write(uv, d.col.slice(), 0, many.at(-1)); assert.ok(uv.every(Number.isFinite)); atlas.dispose();
});

test('孩子坐在凳面上，脚底在地面上方，随身物件不计入座高', async () => {
  const { pose, N } = await import('../src/street/people/acts.js'), { SEAT_H } = await import('../src/data/cast.js');
  const { Vector3 } = await import('three'), v = new Vector3();
  for (const key of ['bean#cardboard', 'n:kid:2#balloon']) {
    const s = specOf(key), t = new Float32Array(N), m = new Float32Array(NB * 16); pose('sit', 0, t, s.frame);
    solve(t, { t: 0, ph: 0, sp: 0, blink: 1 }, { x: 0, y: SEAT_H.stool - s.seat * s.scale, z: 0, s: 1, yaw: 0 }, s, m, 0);
    let low = Infinity, seat = Infinity;
    for (const d of skinParts(s.kind, 'game', (k) => k === 'shoes' || k === 'vest' || k === 'pants')) for (let i = 0; i < d.n; i++) {
      let y = 0, z = 0;
      for (let j = 4 * i; j < 4 * i + 4; j++) {
        const p = follow(m, 0, d.si[j], ...d.pos.subarray(3 * i, 3 * i + 3), v);
        y += d.sw[j] * p.y; z += d.sw[j] * p.z;
      }
      if (d.id === 'shoes') low = Math.min(low, y); else if (z <= 0) seat = Math.min(seat, y);
    }
    assert.ok(low > 0 && low < SEAT_H.stool); assert.ok(Math.abs(seat - SEAT_H.stool) < .001, key);
  }
});
