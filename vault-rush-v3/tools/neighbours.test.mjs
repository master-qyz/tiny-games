// 游戏的材质文件一加载就要画贴图，node 里没有页面：给一套画什么都不报错的假画布
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};
import test from 'node:test';
import assert from 'node:assert/strict';

const publicKinds = ['auntie', 'office', 'kid', 'milk', 'uncle', 'mum', 'student'];
const street = ['guide', 'sales', 'smith', 'kid', 'milk', 'uncle', 'mum', 'student', 'wang', 'chen', 'bean', 'auntie', 'teller', 'qiang', 'sun', 'bard', 'mei', 'long', 'clerk', 'office'], bank = ['granny', 'teller', 'clerk', 'lady', 'tourist', 'reader', 'courier'];
const key = (id) => publicKinds.includes(id) ? 'n:' + id + ':0' : id;
const { register, geoOf } = await import('../src/art/gpt/index.js');
for (const id of new Set([...street, ...bank, 'chairman', 'butler', 'foreman', 'qin', 'chef', 'straw', 'cap'])) register((await import('../src/art/gpt/folk_cast_' + id + '.js')).default);
const { Kit } = await import('../src/art/kit.js'), { dataOf, specOf } = await import('../src/street/people/looks.js'), { HOLDS } = await import('../src/street/people/props.js');
const { cast } = await import('../src/art/characterCast.js'), { neighbour } = await import('../src/art/neighbours.js'), { B } = await import('../src/art/characterKit.js');
const { toyTier } = await import('../src/art/toyShader.js'), { buildCharacter } = await import('../src/art/characterParts.js'), { purse, newspaper, handbag } = await import('../src/art/characterCivs.js');

test('新街坊近远两档都能眨眼、说话，投影走原来的区间', () => {
  for (const id of street) for (const q of [1, 0]) {
    const k = key(id), d = dataOf(k, q);
    assert.ok(neighbour(id) && specOf(k).lips && d.si.includes(B.eyes) && d.si.includes(B.bagTop), k);
    assert.ok(d.si.every((i) => i < 20) && d.pos.every(Number.isFinite) && d.nor.every(Number.isFinite), k);
    for (let i = 0; i < d.sw.length; i += 4) assert.ok(Math.abs(d.sw[i] + d.sw[i + 1] + d.sw[i + 2] + d.sw[i + 3] - 1) < .0001, k);
    assert.ok(d.shade.length && d.shade.length <= 260 * 3 && d.shade.every((i) => i >= d.pos.length / 3 && i < (d.pos.length + d.cast.pos.length) / 3), k);
    assert.ok(d.idx.length <= (q ? 2600 : 900) * 3, k);
  }
  for (const id of publicKinds) assert.notDeepEqual(dataOf(key(id)).col, dataOf('n:' + id + ':4').col);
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
      const g = buildCharacter(id), k = new Kit(); if (id === 'granny') handbag(k); if (id === 'lady') purse(k); if (id === 'reader') newspaper(k);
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
test('摊主、路人、舞狮和门岗连同手持物一起计数', () => {
  const keys = ['n:uncle:34:chef#skewers', 'n:uncle:37:straw#candied', 'n:uncle:38:apron#toy', 'n:uncle:35:cap#pigeonflag', 'n:student:46:lion', 'n:student:77#camera', 'n:milk:3#crate', 'n:milk:40#ladder', 'n:kid:7#balloon', 'n:mum:5'];
  for (const q of [1, 0]) {
    for (const k of keys) { const d = dataOf(k, q); assert.ok(d.idx.length <= (q ? 2000 : 700) * 3 && d.shade.length <= 260 * 3, k + ' ' + d.idx.length / 3); }
    for (const k of ['guard', 'guard2', 'guide#flag', 'sales#loupe', 'smith#scale']) {
      const d = dataOf(k, q); assert.ok(d.idx.length <= (q ? 2600 : 900) * 3 && d.shade.length <= 260 * 3 && d.si.includes(B.eyes) && d.si.includes(B.bagTop), k);
    }
    assert.notDeepEqual(dataOf('guard', q).col, dataOf('guard2', q).col);
    assert.ok(!dataOf(keys[4], q).si.includes(B.bag) && dataOf('n:student:46', q).si.includes(B.bag));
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
      assert.ok(tris > 400 * 3 && tris <= (lod === .5 ? 900 : 2600) * 3 && shadow <= 260 * 3, f.name + ' ' + tris / 3 + ' ' + shadow / 3);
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
    solve(t, { ph: 0, t: 0, sp: 0, blink: 1 }, { x: 0, y: act === 'idle' ? 0 : SEAT_H.stool - .445 * spec.scale, z: 0, yaw: 0, s: 1 }, spec, out, off);
    const orig = out.slice();
    try { cast.on = false; seatBoots(out, off, t[I.sit], 0); assert.deepEqual(out, orig); } finally { cast.on = true; }
    seatBoots(out, off, t[I.sit], 0);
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
