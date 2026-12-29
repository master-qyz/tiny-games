// 零碎点位：几处、多散、够不够得着、挡不挡路、同一个种子同一批、第一单清静、模型两副样子、价钱：node --test tools/nooks.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from './sim/haul.mjs';

const { MAPS, Grid, build, compose, planLevel, FURN, dealt } = await engine(), { NOOKS, HOST, ALIAS, kindOf } = await import('../src/data/nooks.js'), { NOOK } = await import('../src/data/tune/rooms.js'), { LOOT } = await import('../src/data/loot.js');
const BANKS = Object.keys(NOOK.deal), N = 24, night = (id, seed, o = {}) => { const hand = build(id, { seed, ...o }), G = new Grid(compose(MAPS[id], hand)), P = planLevel(G, FURN); return { hand, G, P, pts: [...P.loot.filter((l) => l.kind !== 'relic').map((l) => ({ k: l.kind, x: l.x, z: l.z })), ...P.nooks.map((l) => ({ k: '零碎 ' + l.kind, x: l.x, z: l.z, u: l }))] }; };
const ALL = Object.fromEntries(BANKS.map((id) => [id, Array.from({ length: N }, (_, i) => night(id, i * 7919 + 1, { tier: 1 + (i % 3) }))])), each = (f) => { for (const id of BANKS) ALL[id].forEach((w, i) => f(id, w, i)); };

test('底表：每一级都装着认得的货，进背包的真进得了，字两种语言都有', () => {
  const all = [...Object.entries(NOOKS), ...Object.keys(ALIAS).flatMap((p) => Object.keys(ALIAS[p]).map((k) => [`${p}/${k}`, kindOf(k, p)]))];
  for (const [k, K] of all) { for (let lv = K.lv[0]; lv <= K.lv[1]; lv++) { assert.ok(K.give[lv], `${k} 缺 ${lv} 级`); for (const t of K.give[lv].split(' ')) for (const q of t.split('+')) { const type = q.match(/^[a-z]+/)[0]; assert.ok(LOOT[type], `${k}: ${q}`); assert.equal(!LOOT[type].bag, !!K.hand, `${k}: ${q}`); } } assert.ok(['tap', 'hold'].includes(K.act)); if (K.loud) assert.ok(NOOK.loud[k] > 0, k); }
  for (const h in HOST) { assert.ok(FURN[h] || h === 'plant', h); for (const k of HOST[h].k) assert.ok(NOOKS[k] && !(NOOKS[k].free && !['brief', 'crab', 'bag'].includes(k)), `${h}: ${k}`); }
  const src = readFileSync(new URL('../src/data/nooks.js', import.meta.url), 'utf8'); for (const m of src.matchAll(/L\('([^']*)', '([^']*)'\)/g)) { assert.match(m[1], /[\u4e00-\u9fff]/); assert.match(m[2], /^[\x20-\x7e]+$/); }
});
test('每晚几处：一家比一家多，信用社翻了一倍，至少十种花样', () => {
  const least = { corner: 23, savings: 32, jewel: 35, central: 39, museum: 36, reserve: 46, mansion: 26, mint: 28, port: 26 };
  each((id, w) => { const n = w.P.nooks.length, [a, b] = NOOK.deal[id].n; assert.ok(n >= a - 1 && n <= b, `${id} 只有 ${n} 处零碎`); assert.ok(w.pts.length >= least[id], `${id} 只有 ${w.pts.length} 处`); assert.ok(new Set(w.P.nooks.map((u) => u.kind)).size >= Math.min(8, n * .6), id); });
});
test('铺得开：任意两处至少 1.6 米，同一种隔得更远；地图四角都有', () => {
  each((id, { G, pts }, i) => {
    for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) { const d = Math.hypot(pts[a].x - pts[b].x, pts[a].z - pts[b].z), same = pts[a].u && pts[a].u.kind === pts[b].u?.kind; assert.ok(d >= (same ? NOOK.same * 2 - 1.3 : 1.6), `${id} #${i} ${pts[a].k} 和 ${pts[b].k} 只隔 ${d.toFixed(2)}m（${pts[a].x.toFixed(1)},${pts[a].z.toFixed(1)}）`); }
    const x = (G.X(0) + G.X(G.W - 1)) / 2, W = G.solids.filter((s) => s.tag === 'wall'), z = (Math.min(...W.map((s) => s.z0)) + Math.max(...W.map((s) => s.z1))) / 2; for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) assert.ok(pts.filter((p) => (p.x - x) * sx > 0 && (p.z - z) * sz > 0).length >= 2, `${id} #${i} 有一角是空的`);
  });
});
test('每一处都够得着：照游戏里的规矩（1.2 米内、靠墙的只从正面），站得住又走得到', () => {
  each((id, { G, P }, i) => {
    for (const s of G.solids) if (s.tag === 'gate') s.on = false; const f = G.distField(G.van.x, G.van.rear + 1.4, .42);
    for (const u of P.nooks) { const more = u.reach - NOOK.reach.free, s = Math.sin(u.yaw), c = Math.cos(u.yaw); let ok = 0; for (let x = -2.2; x <= 2.2; x += .2) for (let z = -2.2; z <= 2.2; z += .2) { if (Math.hypot(x, z) - more > NOOK.r || (u.back && x * s + z * c < -.15)) continue; const n = G.node(f.nav, u.x + x, u.z + z); if (n >= 0 && f[n] < 1e8 && Math.hypot(G.nodeX(f.nav, n) - u.x - x, G.nodeZ(f.nav, n) - u.z - z) < .2) ok++; } assert.ok(ok >= 5, `${id} #${i} ${u.kind}（${u.on || '单放'}）在 ${u.x.toFixed(1)},${u.z.toFixed(1)}：只有 ${ok} 个站点`); }
  });
});
test('不挡道：挡路的几种不压门洞、机关、人站的地方；单放的离巡逻线、警铃按钮都有空', () => {
  const seg = (x, z, a, b) => { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (l || 1))); return Math.hypot(x - a[0] - t * (b[0] - a[0]), z - a[1] - t * (b[1] - a[1])); };
  each((id, { hand }, i) => { const M = MAPS[id]; for (const n of hand.nooks) if (n.on == null) {
    const at = `${id} #${i} ${n.kind} ${n.cx},${n.cz}`, foot = !!NOOKS[n.kind].foot; if (M.alarm) assert.ok(Math.hypot(n.cx - M.alarm[0], n.cz - M.alarm[1]) >= NOOK.alarm, at + ' 贴着警铃'); // 印钞厂没有警铃
    for (const l of M.patrol || []) for (let k = 0; k < l.length; k++) assert.ok(seg(n.cx, n.cz, l[k], l[(k + 1) % l.length]) > (foot ? .42 : .12), at + ' 在巡逻线上');
    for (const r of M.rooms) for (const d of r.doors) { const ns = d.side === 'N' || d.side === 'S', x = d.at[0] + (ns ? (d.n - 1) / 2 : 0), z = d.at[1] + (ns ? 0 : (d.n - 1) / 2); assert.ok(Math.hypot(n.cx - x, n.cz - z) > .55 + (foot ? .3 : 0), at + ' 堵着门'); }
    if (foot) for (const p of M.people) for (const q of [p.at, p.hide]) if (q) assert.ok(Math.hypot(q[0] - n.cx, q[1] - n.cz) > .35, at + ' 压着人站的地方');
  } });
});
test('撒在地上的钱：进门那一刻脚边没有，得自己跑过去；大厅里每晚都看得见一条', async () => {
  const { nookModel } = await import('../src/art/nooks.js'), S = nookModel('spill', {}).slots; let n = 0, all = 0;
  each((id, { G, P }, i) => { if (!MAPS[id].nooks.some((q) => q[0] === 'spill')) return; all++; let hall = 0; for (const u of P.nooks) if (u.kind === 'spill') { hall += !u.room; const s = Math.sin(u.yaw), c = Math.cos(u.yaw); for (const q of S) { const x = u.x + q.x * c + q.z * s, z = u.z - q.x * s + q.z * c, d = Math.hypot(x - G.front.x, z - Math.max(G.front.z, Math.min(G.front.z + 2.6, z))); assert.ok(d > 1.25, `${id} #${i} 进门就踩着钱：${d.toFixed(2)}m`); assert.ok(!G.solids.some((b) => b.on !== false && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1), `${id} #${i} 有一捆压在家具里`); } } if (hall) n++; }); assert.ok(n >= all * .9, `${n}/${all} 晚大厅里有`);
});
test('不挡三处特殊地点自己的玩法：套娃柜一圈、床两边、传送带、红钮、道杆、落箱区、操作台、舱单牌、六只箱子跟前', () => {
  const box = (n, x0, z0, x1, z1) => Math.hypot(Math.max(x0 - n.cx, 0, n.cx - x1), Math.max(z0 - n.cz, 0, n.cz - z1)) * 2, far = (n, p, m, at, what) => assert.ok(Math.hypot(n.cx - p[0], n.cz - p[1]) * 2 >= m, `${at} 离${what}只有 ${(Math.hypot(n.cx - p[0], n.cz - p[1]) * 2).toFixed(2)} 米`), low = new Set(['spill', 'coin']);
  each((id, { hand }, i) => { const M = MAPS[id]; for (const n of hand.nooks) { const at = `${id} #${i} ${n.kind} ${n.cx},${n.cz}`;
    if (M.doll) far(n, M.doll.at, 2.2, at, '套娃柜'); if (M.bed && n.on == null) assert.ok(box(n, M.bed[0] - .65, M.bed[1] - .75, M.bed[0] + .65, M.bed[1] + .75) >= .9, at + ' 挤在床边，主人下不来');
    if (M.belt) { const [a, b] = M.belt.path; if (!low.has(n.kind)) assert.ok(box(n, a[0], b[1], a[0], a[1]) >= M.belt.w / 2 + .55, at + ' 挡着传送带'); far(n, M.belt.end, 1.9, at, '出钱口'); far(n, M.belt.lever, low.has(n.kind) ? 1.6 : 2, at, '道杆'); far(n, M.press.stop, 1.8, at, '红钮'); for (const r of M.rolls) far(n, r, 1.1, at, '纸卷'); }
    if (M.crane) { const [x, z] = M.crane.drop; assert.ok(box(n, x - 1.6, z - .6, x + 1, z + .6) >= .5, at + ' 在落箱区里'); far(n, M.crane.cab, 1.7, at, '操作台'); far(n, M.board, 1.5, at, '舱单牌'); for (const b of M.boxes) if (n.on == null) assert.ok(box(n, b.at[0] - 1.225, b.at[1] - .575, b.at[0] + 1.225, b.at[1] + .575) >= .3, `${at} 压在 ${b.no} 号箱子底下`); }
  } });
});
test('同一个种子同一批，换个种子就换一批；不动别的牌', () => {
  for (const id of BANKS) { const a = build(id, { seed: 5 }), b = build(id, { seed: 5 }), c = build(id, { seed: 6 }); assert.deepEqual(a.nooks, b.nooks); assert.notDeepEqual(a.nooks, c.nooks); assert.ok(a.items.every((i) => !NOOKS[i.type])); assert.ok(a.total > 0); }
  assert.deepEqual(build('casino', { seed: 3 }).nooks, []); // 赌场 26 处够了，没有零碎
});
test('第一单：每次都是同一批，没有一拿就响的、没有要按住的、没有抢教学箭头的散金条', () => {
  const a = build('corner', { seed: 1, plan: { fixed: 'first' } }), b = build('corner', { seed: 99, plan: { fixed: 'first' } }); assert.deepEqual(a.nooks, b.nooks); assert.ok(a.nooks.length >= 10, `只有 ${a.nooks.length}`); for (const n of a.nooks) assert.ok(!NOOKS[n.kind].loud && !NOOKS[n.kind].hand && NOOKS[n.kind].act === 'tap', n.kind);
});
test('近的便宜远的贵：三级以上的，平均比一级的离车远', () => {
  const way = (id, n) => { const M = MAPS[id], z = M.rows.findIndex((s) => s.includes('V')); return Math.hypot(n.cx - M.rows[z].indexOf('V'), n.cz - z); }, avg = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  for (const id of BANKS) { const L = ALL[id].flatMap((w) => w.hand.nooks), lo = Math.min(...L.map((n) => n.lv)), hi = Math.max(...L.map((n) => n.lv)), mid = (lo + hi) / 2, near = L.filter((n) => n.lv < mid).map((n) => way(id, n)), far = L.filter((n) => n.lv > mid).map((n) => way(id, n)); assert.ok(avg(far) > avg(near) + 1, `${id} ${avg(near).toFixed(1)} / ${avg(far).toFixed(1)}`); }
});
test('模型：每种都有，两副样子不一样，露着的货有地方摆，一件不过 500 面', async () => {
  const { nookModel } = await import('../src/art/nooks.js'), { toyTier } = await import('../src/art/toyShader.js'), was = { ...toyTier };
  try { for (const [hi, lod] of [[true, 1], [false, .75], [false, .5]]) { toyTier.hi = hi; toyTier.lod = lod; for (const k in NOOKS) {
    const m = nookModel(k, { skin: 1 }), snap = () => { const o = []; m.o.updateMatrixWorld(true); m.o.traverse((q) => { if (q.isMesh) o.push(q.visible, ...q.matrixWorld.elements.map((e) => +e.toFixed(3))); }); return o.join(); }, tri = () => { let t = 0; m.o.traverseVisible((q) => { if (q.isMesh) t += q.geometry.index.count / 3; }); return t; }; assert.ok(m.slots.length, k); if (NOOKS[k].lie) continue;
    m.pose(0, 0); const a = snap(), ta = tri(); m.pose(1, 0); const b = snap(), tb = tri(); if (!['heap', 'vend'].includes(k)) assert.notEqual(a, b, k + ' 拿空了看不出来'); assert.ok(Math.max(ta, tb) <= (['jbox', 'wage', 'sheet', 'ring', 'crab'].includes(k) ? 300 : 500), `${k} ${ta}/${tb} 面`);
  } } } finally { Object.assign(toyTier, was); }
});
test('豪宅、厂里和码头的零碎落在真台面上，挂墙的背后有墙', async () => {
  const { register } = await import('../src/art/gpt/index.js'), { DEEP } = await import('../src/data/nooks.js'), { nookModel } = await import('../src/art/nooks.js'), { Box3, Raycaster, Vector3 } = await import('three');
  for (const id of ['mansion_wall', 'mansion_dining', 'mansion_cellar', 'mint_paper', 'port_yard']) register((await import('../src/art/gpt/' + id + '.js')).default);
  const make = {}; for (const id of ['casino', 'mansion', 'mint', 'port']) Object.assign(make, (await import('../src/art/special/' + id + '.js')).MAKE);
  for (const id of ['stand', 'fireplace', 'dining', 'mirror', 'barrel', 'drum', 'inkvat']) {
    const { x, y, z, k } = HOST[id], o = (make[id] || FURN[id].make)({ nook: 1, skin: 4 }); o.updateMatrixWorld(true);
    const top = (a, b) => new Raycaster(new Vector3(x + a, 4, z + b), new Vector3(0, -1, 0)).intersectObject(o)[0]?.point.y;
    const m = nookModel(k[0], { host: id }), base = new Box3(); m.o.updateMatrixWorld(true); m.o.traverseVisible((p) => { if (p.isMesh) base.union(new Box3().setFromObject(p, true)); }); // 算闭合时的底面，别把藏着的碎片算进来
    const bottom = y + base.min.y + (id === 'inkvat' ? .018 : 0); // 涟漪的圆管一半浸在油墨里
    const feet = { barrel: [[-.28, .06], [.28, .06]], mirror: [[0, -.14], [0, .14]], fireplace: [[-.06, -.054], [.054, .054]] };
    for (const [a, b] of feet[id] || [[0, 0]]) assert.ok(Math.abs(top(a, b) - bottom) < .01, `${id} 台面 ${top(a, b)}，货底 ${bottom}`);
    // 酒杯、餐具要能塞进托盘下面，烛台也不能从猪身上穿过去
    if (id === 'barrel') for (const [a, b] of [[.05, -.2], [.2, -.2], [-.15, -.1]]) assert.ok(top(a, b) < y - .04);
    if (id === 'dining') assert.ok(top(-.065, -.195) < y - .024);
    if (id === 'mirror') assert.ok(top(.01, .01) < y - .02);
    if (id === 'fireplace') assert.ok(top(base.min.x, 0) <= y + .001);
  }
  for (const id of ['mansion', 'mint', 'port']) for (const { G, P } of ALL[id]) for (const u of P.nooks) if (!u.on && DEEP[u.kind]) {
    const x = u.x - Math.sin(u.yaw) * DEEP[u.kind], z = u.z - Math.cos(u.yaw) * DEEP[u.kind];
    assert.ok(G.solids.some((b) => b.tag === 'wall' && x >= b.x0 - .02 && x <= b.x1 + .02 && z >= b.z0 - .02 && z <= b.z1 + .02), `${id} 的 ${u.kind} 没贴墙`);
  }
});
test('盒里的贵货单独用中档，散货照旧，两池都能收回再用', async () => {
  const { Items } = await import('../src/heist/items.js'), { Group } = await import('three'), { toyTier } = await import('../src/art/toyShader.js'), was = { ...toyTier };
  try {
    toyTier.hi = true; const I = new Items({ scene: new Group(), run: { skin: 4 } });
    for (const type of ['watch', 'ledger', 'diamond', 'bond', 'jewel']) {
      const a = I.make(type), b = I.make(type, { lite: true }), faces = (h) => h.pool.parts.reduce((n, p) => n + p.im.geometry.index.count / 3, 0);
      assert.notEqual(a.pool, b.pool); assert.ok(a.pool.parts.some((p) => p.cull.casts)); assert.ok(b.pool.parts.every((p) => !p.im.castShadow && !p.cull.casts)); // 换镜头重筛实例也不应重新开投影
      assert.ok(faces(b) <= faces(a), type); assert.equal(toyTier.hi, true);
      for (const h of [a, b]) { I.kill(h); const next = I.make(type, { lite: h === b }); assert.equal(next.pool, h.pool); assert.equal(next.i, h.i); }
    }
  } finally { Object.assign(toyTier, was); }
});

test('定稿：连同托盘和会动的零件不超过 500 面，开合不换几何，能一起合批', async () => {
  // Node 没有 Vite 的自动登记。上面的初稿照查，这里再把实际装进游戏的每一件放回它的家具上。
  const { readdirSync } = await import('node:fs'), dir = new URL('../src/art/gpt/', import.meta.url), { register } = await import('../src/art/gpt/index.js'), { nookModel } = await import('../src/art/nooks.js');
  const { ToyBatch } = await import('../src/heist/batch.js'), { Scene, Group, PerspectiveCamera } = await import('three'), scene = new Scene(), root = new Group(), batch = new ToyBatch({ scene }), list = [], meshes = new Map(); scene.add(root);
  for (const f of readdirSync(dir).filter((f) => /^nk_.*\.js$/.test(f))) {
    const kind = f.slice(3, -3); register((await import(new URL(f, dir))).default); assert.ok(NOOKS[kind], f);
    const hosts = Object.keys(HOST).filter((h) => HOST[h].k.includes(kind)); if (NOOKS[kind].free) hosts.push(null); assert.ok(hosts.length, kind);
    for (const host of hosts) for (const variant of [0, 1, 2]) {
      const m = nookModel(kind, { host, skin: 4, variant, dark: variant === 2 }); assert.ok(m.hand && m.hand.toArray().every(Number.isFinite), kind); assert.ok(m.slots.length && m.slots.every((q) => q.s > 0 && Object.values(q).every(Number.isFinite)), kind);
      root.add(m.o); list.push(m); m.o.traverse((q) => { if (q.isMesh) meshes.set(q, q.geometry); });
    }
  }
  const { NOOK_FIT } = await import('../src/data/tune/models.js');
  assert.deepEqual(new Set(list.map((m) => m.parts[0].name)), new Set(Object.keys(NOOK_FIT).map((kind) => 'nk_' + kind)));
  for (const [kind, part, k] of [['mouse', 'mouse', 1], ['fish', 'fish', 0], ['frame', 'portrait', 0], ['jbox', 'cat', 1], ['crab', 'left', 1], ['crab', 'right', 1]]) {
    const m = nookModel(kind), q = m.o.getObjectByName(part);
    const pose = (k, t) => { m.pose(k, t); m.o.updateMatrixWorld(true); assert.ok(q.visible); return q.matrix.clone(); };
    assert.ok(!pose(k, 0).equals(pose(kind === 'frame' ? 1 : k, .5)), kind + ' 的零件没动');
  }
  batch.build(root); assert.equal(batch.n, meshes.size); const camera = new PerspectiveCamera();
  for (const k of [0, .35, 1, 1.08, 0]) {
    for (const m of list) m.pose(k, .7); root.updateMatrixWorld(true); batch.sync(camera);
    for (const m of list) {
      let n = 0; m.o.traverseVisible((q) => { if (!q.isMesh) return; assert.equal(q.geometry, meshes.get(q)); assert.ok(q.matrixWorld.elements.every(Number.isFinite)); n += q.geometry.index.count / 3; });
      assert.ok(n > 0 && n <= 500, `${m.o.name} 开到 ${k} 有 ${n} 面`);
    }
    assert.equal(batch.recs.length, meshes.size);
  }
  batch.dispose();
});
