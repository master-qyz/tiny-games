// 角色贴图要在第一幕之前就解好，不然会闪一下全黑
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
// 游戏的材质文件一加载就要画贴图，node 里没有页面：给一套画什么都不报错的假画布
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};
test('开机等角色贴图解完才搭第一幕', () => {
  const s = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'); const at = s.indexOf('await skins;'), go = s.indexOf("this.go('street', { mode: 'title' })");
  assert.ok(at > 0 && go > at);
});
test('猫兔各两档，解坏一张有白底不挡开机，迟到的图能补上，再叫不重来', async () => {
  const made = []; const Old = globalThis.Image;
  globalThis.Image = class { constructor() { made.push(this); this.n = made.length; } set src(v) { this._s = v; } get src() { return this._s; } decode() { if (this.n === 2) return Promise.reject(new Error('坏图')); this.width = 8; return Promise.resolve(); } };
  try {
    const m = await import('../src/art/castSkin.js?prime'); await m.primeSkins(); assert.equal(made.length, 4); assert.ok(made.every((i) => /^data:image/.test(i.src)));
    assert.equal(m.skinOn.ready, false, '坏的那张还没好'); assert.equal(m.skinMat('player', 'game').map.image.width, 1); made[1].width = 8; made[1].onload(); assert.equal(m.skinOn.ready, true); await m.primeSkins(); assert.equal(made.length, 4, '再叫一遍不重新解');
  } finally { globalThis.Image = Old; }
});

test('没登记的走旧造型，开发时指出漏了谁。同一份数据重复登记不改缓存，不同的不能盖掉原来的', async (t) => {
  const m = await import('../src/art/castSkin.js?late'), { default: guard } = await import('../src/art/cast3/guard.js'), { REST } = await import('../src/art/characterKit.js');
  const log = t.mock.method(console, 'error', nop);
  assert.equal(m.hasSkin('guard'), false); assert.equal(m.restOf('guard'), REST); assert.deepEqual(m.skinParts('guard', 'game'), []);
  assert.equal(m.skinMat('guard', 'game').map, null); await m.primeSkins(['guard']); assert.equal(log.mock.callCount(), 1); assert.match(log.mock.calls[0].arguments[0], /guard.*bank.js/);
  assert.deepEqual(m.enlist({ guard }), ['guard']); const mat = m.skinMat('guard', 'game');
  assert.deepEqual(m.enlist({ guard }), []); assert.equal(m.skinMat('guard', 'near'), mat);
  const { default: other } = await import('../src/art/cast3/lady.js'); m.enlist({ guard: other }); assert.equal(m.restOf('guard'), guard.rest);
});

test('标题不带银行专用的人。直接进银行先登记街上共用的，之后进街不重登', async (t) => {
  const m = await import('../src/art/castSkin.js'), log = t.mock.method(console, 'error', nop);
  assert.ok(m.hasSkin('player') && m.hasSkin('runner')); assert.equal(m.hasSkin('swat'), false); assert.equal(m.hasSkin('guard'), false);
  const { bankKinds } = await import('../src/art/cast3/bank.js');
  for (const key of ['guard', 'swat', 'teller', 'clerk', 'muscle', 'smith', 'driver', 'hacker', 'wang', 'granny', 'reader', 'courier', 'lady', 'tourist']) assert.equal(m.hasSkin(key), true, key);
  const { streetKinds } = await import('../src/art/cast3/street.js');
  assert.deepEqual(bankKinds.slice().sort(), ['courier', 'granny', 'guard', 'lady', 'reader', 'tourist']); for (const k of ['muscle', 'smith', 'hacker', 'driver', 'wang', 'swat', 'teller', 'clerk']) assert.ok(streetKinds.includes(k), k);
  assert.ok(!streetKinds.some((k) => bankKinds.includes(k))); assert.equal(log.mock.callCount(), 2);
  const read = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
  assert.match(read('heist/heist.js'), /from '\.\.\/art\/cast3\/bank.js'/);
  for (const p of ['main.js', 'street/scene.js', 'art/castSkin.js', 'art/cast3/street.js']) assert.doesNotMatch(read(p), /cast3\/bank\.js['"];|from '\.\/(?:cast3\/)?(?:bank|guard|granny|reader|courier|lady|tourist)\.js'/);
});

test('新登记的角色在游戏里只画一张网，投影只切区间，表情和投影不重传几何', async () => {
  const { bankKinds } = await import('../src/art/cast3/bank.js'), { streetKinds } = await import('../src/art/cast3/street.js');
  const { createCharacter } = await import('../src/art/characters.js'), { toyTier } = await import('../src/art/toyShader.js'), { skinMat } = await import('../src/art/castSkin.js');
  const lod = toyTier.lod; toyTier.lod = 1;
  try {
    const { specialKinds } = await import('../src/art/cast3/special.js');
    for (const kind of [...bankKinds, ...streetKinds, ...specialKinds]) {
      const ch = createCharacter({ kind, seed: 1 }), m = ch.mesh, g = m.geometry, n = g.drawRange.count, w = g.attributes.skinWeight;
      assert.ok(m.isSkinnedMesh && !Array.isArray(m.material) && !g.groups.length && n > 0 && n <= 3300 * 3, kind + ' ' + n / 3);
      assert.equal(m.material, skinMat(kind, 'near'), kind); assert.equal(m.material.userData.skin, kind);
      assert.ok(w.array.every(x => x >= 0 && x <= 1), kind);
      for (let i = 0; i < w.count; i++) assert.ok(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 1e-6, kind);
      const snap = [g.index, ...Object.values(g.attributes)].map(a => [a, a.array, a.version]);
      ch.animate(1 / 60, { face: 'scared', speed: 2 }); m.onBeforeShadow(null, null, null, null, g);
      assert.equal(g.drawRange.start, n, kind); assert.ok(g.drawRange.count > 0 && g.drawRange.count + n === g.index.count, kind);
      m.onAfterShadow(null, null, null, null, g); assert.deepEqual(g.drawRange, { start: 0, count: n });
      for (const [a, array, version] of snap) { assert.equal(a.array, array, kind); assert.equal(a.version, version, kind); }
      g.dispose();
    }
  } finally { toyTier.lod = lod; }
});

test('名单外不解图，近中景共用一张，一帧一张。离场只放银行的，下一次原材质能再传', async (t) => {
  const m = await import('../src/art/castSkin.js?frames'), { default: guard } = await import('../src/art/cast3/guard.js'), { default: swat } = await import('../src/art/cast3/swat.js');
  const before = globalThis.Image, calls = []; let n = 0;
  t.after(() => { globalThis.Image = before; delete globalThis.WebGL2RenderingContext; delete globalThis.requestAnimationFrame; });
  globalThis.WebGL2RenderingContext = class {}; globalThis.requestAnimationFrame = (f) => { n++; queueMicrotask(f); };
  globalThis.Image = class { decode() { this.width = 512; calls.push([n, this.src]); return Promise.resolve(); } };
  m.enlist({ guard, swat }); const g = m.skinMat('guard', 'near'), w = m.skinMat('swat', 'game'), map = g.map; let freed = 0;
  map.addEventListener('dispose', () => freed++); assert.equal(m.skinMat('guard', 'game'), g);
  await m.primeSkins(['swat', 'swat']); assert.deepEqual(calls, [[1, swat.map]]); assert.equal(map.image, null);
  await Promise.all([m.primeSkins(['guard', 'swat']), m.primeSkins(['guard', 'player'])]); assert.equal(calls.length, 4);
  assert.deepEqual(calls.map(([f]) => f), [1, 2, 3, 4]); assert.equal(calls[1][1], guard.map);
  const first = map.image, kept = w.map.image, version = map.version; m.releaseSkins(['guard']); m.releaseSkins(['guard']);
  assert.equal(freed, 1); assert.equal(map.image, null); assert.equal(w.map.image, kept); assert.equal(m.restOf('guard'), guard.rest);
  await m.primeSkins(['guard']); assert.equal(calls.length, 5); assert.equal(m.skinMat('guard', 'game').map, map); assert.ok(map.version > version);
  assert.notEqual(map.image, first); assert.equal(map.image.src, guard.map); assert.equal(w.map.image, kept);
  m.releaseSkins(['guard']); const pending = m.primeSkins(['guard']); m.releaseSkins(['guard']); await pending;
  assert.equal(map.image, null); assert.equal(calls.length, 5, '排队时退场就不用再解了');
});

test('oldMates 只留猫兔，后到的银行和街坊都不登记', async (t) => {
  const search = location.search; t.after(() => { location.search = search; }); location.search = '?oldMates';
  const m = await import('../src/art/castSkin.js?old'), { default: guard } = await import('../src/art/cast3/guard.js'), log = t.mock.method(console, 'error', nop);
  assert.deepEqual(m.enlist({ guard }), []); assert.ok(!m.hasSkin('guard') && m.hasSkin('player') && m.hasSkin('runner')); assert.equal(log.mock.callCount(), 0);
});

test('换色看的分色图：要换色的每一段都标了颜色，贴图碎块之间留了空', async () => {
  const { inflateSync } = await import('three/examples/jsm/libs/fflate.module.js'), { skinParts } = await import('../src/art/castSkin.js');
  for (const [q, n] of [['near', 1024], ['game', 512]]) {
    const d = (await import(`../src/art/cast3/cat${q === 'near' ? 'Near' : 'Game'}.js`)).default, map = inflateSync(new Uint8Array(Buffer.from(d.cls, 'base64'))); assert.equal(map.length, 65536);
    let bare = 0, all = 0; for (const p of skinParts('player', q, (id) => ['head', 'vest', 'tail'].includes(id))) if ([1, 2, 3, 7].includes(p.region)) for (let i = 0; i < p.uv.length; i += 2) { if (p.uv[i + 1] < .06) continue; all++; if (!map[(p.uv[i + 1] * 256 | 0) * 256 + (p.uv[i] * 256 | 0)]) bare++; } assert.ok(all > 900 && bare < all * .01, `${q} ${bare}/${all}`);
    // 每块摊开的皮往外两格以内不许碰到别的块：挨着就会渗色
    const own = new Int32Array(n * n).fill(-1); let hit = 0, id = 0; const root = []; const find = (x) => { while (root[x] !== x) x = root[x] = root[root[x]]; return x; };
    const P = skinParts('player', q); let base = 0; for (const p of P) { for (let i = 0; i < p.uv.length / 2; i++) root.push(base + i); for (let t = 0; t < p.idx.length; t += 3) for (const j of [1, 2]) root[find(base + p.idx[t + j])] = find(base + p.idx[t]); base += p.uv.length / 2; }
    base = 0; const spot = new Map(); for (const p of P) { for (let i = 0; i < p.uv.length / 2; i++) { const k = p.uv[i * 2].toFixed(4) + p.uv[i * 2 + 1].toFixed(4); if (spot.has(k)) root[find(base + i)] = find(spot.get(k)); else spot.set(k, base + i); } base += p.uv.length / 2; } // 同一块皮分给两个部位的算一块
    base = 0; for (const p of P) { for (let i = 0; i < p.uv.length / 2; i++) { const x = p.uv[i * 2] * n | 0, y = p.uv[i * 2 + 1] * n | 0, r = find(base + i); if (y < n * .062) continue; id++; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const c = own[(y + a) * n + x + b]; if (c >= 0 && c !== r) hit++; } own[y * n + x] = r; } base += p.uv.length / 2; }
    assert.ok(hit < id * .004, `${q} 有 ${hit} 处挨着别的块`);
  }
});

test('低面那批的胳膊：握手电、盾牌的拳头绕自己转，披肩跟着上臂走', async () => {
  await import('../src/art/cast3/bank.js'); const m = await import('../src/art/castSkin.js');
  // 每个点占某几块骨头多少
  const points = (kind) => m.skinParts(kind, 'game').flatMap((p) => Array.from({ length: p.n }, (_, i) => ({ id: p.id, p: [...p.pos.subarray(i * 3, i * 3 + 3)], w: (...b) => { let s = 0; for (let k = 0; k < 4; k++) if (b.includes(p.si[i * 4 + k])) s += p.sw[i * 4 + k]; return s; } })));
  for (const [kind, hand] of [['guard', 8], ['swat', 5]]) { // 手腕会掰回来让手电、盾牌朝前：转轴不在拳心，手就折进袖口
    const o = m.restOf(kind)[hand], own = points(kind).filter((v) => v.w(hand) > .5), far = Math.max(...own.map((v) => Math.hypot(...v.p.map((x, k) => x - o[k])))); assert.ok(own.length > 30 && far < .13, `${kind} 的拳头离转轴 ${far.toFixed(3)} 米`);
    const mid = own.reduce((s, v) => s + v.p[1], 0) / own.length - o[1]; assert.ok(Math.abs(mid) < .03, `${kind} 的转轴偏了 ${mid.toFixed(3)} 米`);
  }
  // 贵婆：胳膊藏在披肩里，披肩外沿跟着上臂；裙子一点也不许跟
  const all = points('granny'), arm = [3, 4, 5, 6, 7, 8, 32, 33, 34, 35], [sx, sy] = m.restOf('granny')[3], edge = all.filter((v) => !v.w(4, 5, 7, 8) && Math.abs(v.p[0]) > .38 && v.p[1] > .74 && v.p[1] < .95 && v.p[2] > 0);
  assert.ok(edge.length > 8 && edge.every((v) => v.w(...arm) > .6), '披肩外沿没跟着胳膊'); assert.ok(sx < .36 && Math.max(...edge.map((v) => Math.abs(v.p[0]))) > sx + .07, '肩膀露在披肩外面'); assert.ok(all.every((v) => v.p[1] > .55 || v.w(5, 8) > .5 || !v.w(...arm)), `裙子被胳膊扯动了 ${sy}`);
});

test('低面那批蹲下、张嘴：膝盖折得和别人一样多，弯到底不瘪，嘴角不露黑线', async () => {
  const m = await import('../src/art/castSkin.js'); for (const f of ['bank', 'folk', 'special']) await import(`../src/art/cast3/${f}.js`);
  const { readdirSync } = await import('node:fs'), { B, BONES } = await import('../src/art/characterKit.js'), { solve, follow, NB } = await import('../src/street/people/bones.js'), { I } = await import('../src/street/people/acts.js'), THREE = await import('three');
  const kinds = readdirSync(new URL('../src/art/cast3/', import.meta.url)).map((f) => f.slice(0, -3)).filter((k) => !/^(cat|rabbit)|^(street|bank|folk|special)$/.test(k)); assert.equal(kinds.length, 34); const T = new Float64Array(64), out = new Float32Array(NB * 16); T[I.crouch] = .26; T[2] = T[6] = 2; const v = new THREE.Vector3(), w = new THREE.Vector3();
  for (const kind of kinds) {
    assert.ok(m.hasSkin(kind), kind); const R = m.restOf(kind), F = m.frameOf(kind); solve(T, { ph: 0, sp: 0, t: 0, blink: 1 }, { x: 0, y: 0, z: 0, yaw: 0, s: 1 }, { scale: 1, bulk: 1, frame: F }, out, 0);
    const up = (b) => out.slice(b * 16 + 4, b * 16 + 7), [a, b] = [up(B.thighL), up(B.shinL)], fold = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]); assert.ok(fold < 2.25, `${kind} 蹲下膝盖折了 ${fold.toFixed(2)} 弧度`);
    if (F.pads) m.PAD.forEach(([, low, top], n) => { const j = R[low]; for (const b of [low, top]) assert.ok(follow(out, 0, 20 + n, ...j, v).distanceTo(follow(out, 0, b, ...j, w)) < 1e-4, `老街：${kind} 第 ${n} 块垫骨脱开了`); });
    // 零面积的小三角：最长那条边的两头，贴图坐标要和旁边那片一样
    for (const p of m.skinParts(kind, 'game')) {
      const at = (v) => [0, 1, 2].map((k) => p.pos[v * 3 + k]), key = (v) => at(v).map((x) => x.toFixed(5)).join(), uv = (v) => `${p.uv[v * 2].toFixed(4)},${p.uv[v * 2 + 1].toFixed(4)}`, seen = new Map(), flat = [];
      for (let t = 0; t < p.idx.length; t += 3) { const q = [0, 1, 2].map((k) => p.idx[t + k]), e = [0, 1, 2].map((k) => new THREE.Vector3(...at(q[(k + 1) % 3])).sub(new THREE.Vector3(...at(q[k])))), len = e.map((x) => x.length()), L = Math.max(...len); if (e[0].clone().cross(e[1]).length() < L * L * .002) { if (L > .02 && q.some((v) => p.uv[v * 2 + 1] > .0445)) flat.push([q, len.indexOf(L)]); } else for (const v of q) (seen.get(key(v)) || seen.set(key(v), new Set()).get(key(v))).add(uv(v)); }
      for (const [q, j] of flat) for (const v of [q[j], q[(j + 1) % 3]]) if (seen.has(key(v))) assert.ok(seen.get(key(v)).has(uv(v)), `${kind} 有一片压扁的三角乱取颜色 ${key(v)}`);
    }
    if (kind === 'granny') continue; assert.ok(m.padded(kind), `${kind} 膝盖里没垫骨`);
    const bones = m.jointsOf(kind).map((p) => { const b = new THREE.Bone(); b.position.set(...p); return b; }); BONES.forEach(([, p], i) => { if (p >= 0) bones[p].add(bones[i]); }); m.rootArms(bones, kind, [[B.armL, B.shL1, B.shL2], [B.armR, B.shR1, B.shR2]]);
    bones[0].updateMatrixWorld(true); const inv = bones.map((b) => b.matrixWorld.clone().invert()); bones[B.shinL].rotation.x = 2.1; bones[B.foreL].rotation.x = -2.1; bones[0].updateMatrixWorld(true); const mat = bones.map((b, i) => b.matrixWorld.clone().multiply(inv[i]));
    for (const [low, name] of [[B.shinL, '膝盖'], [B.foreL, '手肘']]) { // 关节那一圈的点，弯了以后离关节还有原来八成远；两块骨头各拉一半的话只剩一半
      const o = new THREE.Vector3(...R[low]), now = new THREE.Vector3().setFromMatrixPosition(bones[low].matrixWorld), rate = [];
      for (const p of m.skinParts(kind, 'game')) for (let i = 0; i < p.n; i++) { const v = new THREE.Vector3(...p.pos.subarray(i * 3, i * 3 + 3)), r = Math.hypot(v.y - o.y, v.z - o.z); let mine = 0; for (let k = 0; k < 4; k++) if ([low, low - 1, B.shL1, B.shL2].includes(p.si[i * 4 + k])) mine += p.sw[i * 4 + k]; if (Math.abs(v.y - o.y) > .03 || r < .03 || mine < .98) continue; const w = new THREE.Vector3(); for (let k = 0; k < 4; k++) if (p.sw[i * 4 + k]) w.addScaledVector(v.clone().applyMatrix4(mat[p.si[i * 4 + k]]), p.sw[i * 4 + k]); rate.push(Math.hypot(w.y - now.y, w.z - now.z) / r); }
      if (rate.length > 5) { rate.sort((a, b) => a - b); assert.ok(rate[rate.length >> 2] > .78, `${kind} 的${name}弯到底瘪成 ${rate[rate.length >> 2].toFixed(2)}`); }
    }
  }
});

test('染过色的图：人再多，同一套颜色也只染一次。换得多了只放掉最早的，正穿着的不动', async () => {
  const { skinMat } = await import('../src/art/castSkin.js'), { bankKinds } = await import('../src/art/cast3/bank.js'), { streetKinds } = await import('../src/art/cast3/street.js');
  for (const k of [...bankKinds, ...streetKinds]) skinMat(k, 'game');
  const dye = (n) => ({ coat: '#' + String(100000 + n * 1111) }), gone = [], first = skinMat('player', 'game', dye(0)); first.map.addEventListener('dispose', () => gone.push(0));
  for (let i = 0; i < 4; i++) { assert.equal(skinMat('player', 'game', dye(0)), first, '同一套又染了一遍'); skinMat('player', 'near', dye(1)); } assert.deepEqual(gone, []);
  for (let i = 2; i < 11; i++) { skinMat('player', 'game', dye(i)); if (i < 6) assert.equal(skinMat('player', 'game', dye(0)), first); } assert.deepEqual(gone, [], '最近穿过的先被挤掉了'); skinMat('player', 'game', dye(11)); assert.deepEqual(gone, [0]);
});
