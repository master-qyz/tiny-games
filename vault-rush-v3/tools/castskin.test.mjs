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
    for (const kind of [...bankKinds, ...streetKinds]) {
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
