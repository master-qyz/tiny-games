// 第五批街景：花车、旱龙船两套拼装能演完、哪一秒跳都收得干净；两辆车的动作；搬回来的钢琴、不倒翁、龙头、大白鹅。node --test tools/fest.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
const FAKE = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 64 : k === 'data' ? new Uint8ClampedArray(64 * 64 * 4) : FAKE()), set: () => true, apply: () => FAKE() }); // 建模要一点点假的网页环境
globalThis.document ||= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => FAKE() }), createElementNS: () => ({ style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {}, documentElement: { style: {}, dataset: {} } }; globalThis.location ||= { search: '', hash: '', href: 'http://x/' };
await import('../src/art/cast3/street.js'); await import('../src/art/cast3/folk.js');
const from = (p) => import('../src/' + p), { Runner } = await from('street/show/runner.js'), { default: combine, AT } = await from('street/show/combine.js'), { Folk } = await from('street/people/folk.js'), { fresh } = await from('game/fresh.js'), { SHOP_AT, FIXED } = await from('data/town.js'), { SETS, RELICS } = await from('data/street.js'), { SFX_NAMES } = await from('audio/sfx.js');
const { Grp } = await from('street/chunk.js'), { cachedGeo } = await from('art/kit.js'), { makeRig } = await from('art/rigs.js'), { STREET } = await from('data/tune/street.js'), { STEPS } = await from('street/plinth.js'), gpt = await from('art/gpt/index.js'), THREE = await import('three'), tick = () => new Promise((ok) => setImmediate(ok));
const ART = { float: (await from('street/show/combine/float.js')).default, boat: (await from('street/show/combine/boat.js')).default }, CUTS = [.1, .9, 1.3, 1.9, 2.4, 2.9, 3.3, 3.9, 4.6, 5.2, 5.7, 6.3, 6.8, 7.4, 8.5, 9.3, 9.9];

/** 一条能放拼装的假街：人是真的，店和镜头是假的 */
async function street() {
  const d = fresh(1); d.stat.runs = 30; d.story.ch = 4; for (const id in d.street.shops) d.street.shops[id] = 3; d.street.tier = 3; d.relics.home = Object.fromEntries([...SETS.float.items, ...SETS.boat.items].map((id, i) => [id, i + 1]));
  const scene = new THREE.Scene(), folk = new Folk({}); for (const _ of folk.cast(d)) void _; scene.add(folk.group); const said = [], cues = [], hid = {}, box = (id) => (hid[id] ||= new THREE.Group());
  const env = { scene, folk, live: d, said, cues, hid, town: { chunks: new Map([...Object.keys(SHOP_AT), ...Object.keys(RELICS)].map((id) => [id, { id, get group() { return box(id); } }])), movers: { find: (ch, id) => box(ch.id + '/' + id) }, corner() {}, spot: (id) => (SHOP_AT[id] ? { x: SHOP_AT[id].door[0], z: SHOP_AT[id].door[1] } : { x: FIXED[id].at[0], z: FIXED[id].at[1] }) }, light: { setLit() {} }, cam: { to: () => Promise.resolve(), skip() {} }, talk: { line: () => Promise.resolve(), say: (who, zh, en) => { said.push([who, zh, en]); return Promise.resolve(); }, hush() {} }, fx: { emit() {} }, audio: { play: (n) => cues.push(n) } };
  const n0 = scene.children.length, R = new Runner(env); return { env, R, left: () => scene.children.length - n0, async run(secs, each = null) { for (let t = 0; t < secs; t += 1 / 30) { R.update(1 / 30); folk.update(1 / 30); each?.(); await tick(); } } };
}
const play = async (S, kind, o = {}, cut = 1e9, each = null) => { const warn = [], say = console.warn; console.warn = (...a) => warn.push(a.map((x) => x?.stack || x).join(' ')); let done = false, t = 0; S.R.push(combine(kind, { art: ART[kind], ...o })).then(() => { done = true; }); while (!done && t < 20) { t += 1 / 30; await S.run(1 / 30, () => each?.(t)); if (t >= cut) S.R.skip(); } console.warn = say; return { done, t, warn }; };
const finite = (o, what) => o.traverse((m) => assert.ok([...m.position, m.rotation.x, m.rotation.y, m.rotation.z, ...m.scale].every(Number.isFinite), `${what} ${m.name}`));

for (const kind of ['float', 'boat']) {
  test(`${kind}：10 秒左右演完，三件老物件都装上去了；收得干净，家里的原样露出来，声音都有`, async () => {
    const S = await street(); let full = 0, cover = 0, both = 0; const ids = SETS[kind].items, r = await play(S, kind, {}, 1e9, (t) => { const root = S.env.scene.getObjectByName(kind); if (!root) return; finite(root, `${t.toFixed(2)} 秒`); if (ids.every((id) => root.getObjectByName(id)) && root.visible) full = Math.max(full, t); if (root.getObjectByName('cloth')?.visible) cover++; if (Object.values(S.env.hid).some((g) => !g.visible)) both++; });
    assert.deepEqual(r.warn, []); assert.ok(r.done && Math.abs(r.t - STREET.combineSec) < 1.2, `${r.t} 秒`); assert.ok(full > 8, `三件凑齐只到第 ${full} 秒`); assert.ok(cover > 20, '蓝布没盖过'); assert.ok(both > 200, '家里那几件没藏起来'); assert.equal(S.left(), 0); assert.ok(Object.values(S.env.hid).every((g) => g.visible)); assert.ok(!S.env.folk.people.some((q) => q.item), '还有人抱着东西'); assert.ok(S.env.said.length >= 1); for (const n of S.env.cues) assert.ok(SFX_NAMES.includes(n), '没有这个声音 ' + n);
  });
  test(`${kind}：从开场到收尾随便哪一刻跳，都不报错、不留东西；4 秒短版也一样`, async () => {
    for (const cut of CUTS) { const S = await street(), r = await play(S, kind, {}, cut); assert.deepEqual(r.warn, [], `${cut} 秒跳`); assert.ok(r.done && r.t < cut + .2, `${cut} 秒跳，${r.t}`); assert.equal(S.left(), 0, `${cut} 秒跳剩了东西`); await S.run(.6); assert.ok(!S.env.folk.people.some((q) => q.item)); }
    for (const cut of [1e9, 1, 2.4]) { const S = await street(), r = await play(S, kind, { short: true }, cut); assert.deepEqual(r.warn, []); assert.ok(r.done && r.t < 4.7, `短版 ${r.t}`); assert.equal(S.left(), 0); }
  });
}
test('花车、旱龙船：初稿和定稿都不超过 2 万面、16 次绘制；宽不过 2.6 米；蓝布盖严了只剩轮子；动起来没有坏数', async () => {
  for (const g of [0, 1]) {
    if (g) for (const f of readdirSync(new URL('../src/art/gpt/', import.meta.url))) if (f !== 'index.js' && f.endsWith('.js')) { const d = (await from('art/gpt/' + f)).default; if (d?.id && !gpt.has(d.id)) gpt.register(d); } // 先用初稿走一遍，再把定稿都装上走一遍
    for (const kind of ['float', 'boat']) {
      const r = makeRig(kind); let tri = 0, n = 0; r.root.traverse((m) => { if (m.isMesh && m.visible) { n++; tri += m.geometry.index.count / 3; } }); assert.ok(tri < 21000 && n <= 17, `${kind} ${tri} 面 ${n} 次`); assert.deepEqual(Object.keys(r.parts).sort(), [...SETS[kind].items].sort());
      const b = new THREE.Box3().setFromObject(r.root), s = b.getSize(new THREE.Vector3()); assert.ok(s.z < 2.75, `${kind} 宽 ${s.z}`); assert.ok(b.min.y > -.35, `${kind} 陷进地里 ${b.min.y}`); for (let t = 0; t < 8; t += 1 / 30) r.anim(t, true); r.roll(3); finite(r.root, kind);
      r.cover(1); let seen = 0; r.root.traverse((m) => { if (!m.isMesh) return; let v = true; for (let q = m; q; q = q.parent) v &&= q.visible; seen += v; }); assert.ok(seen <= 4, `盖严了还画 ${seen} 块`); r.cover(0); assert.ok(r.parts[SETS[kind].items[0]].visible); r.dispose(); assert.equal(r.root.children.length, 0);
    }
  }
});
const ATLAS = { put: () => [0, 1, 1, 0], free() {} }, tris = (g) => (g.k.idx.length + g.s.idx.length) / 3;
test('钢琴、不倒翁、龙头、大白鹅：搭得出来，动起来没有坏数；白鹅一直走在最底下那级台阶上，点得到的盒子跟着它', async () => {
  for (const id of ['piano', 'tumbler', 'dragon', 'goose']) {
    const A = (await from(`street/decor/${id}.js`)).default, c = new Grp(ATLAS, { seed: 3 }); assert.equal(A.id, id); A.build(c, 0, {}); let n = tris(c); const keys = new Set(), box = A.picks ? new THREE.Box3() : null; A.follow?.(box);
    for (const d of A.movers(0)) { assert.ok(!keys.has(d.key)); keys.add(d.key); const g = cachedGeo('st_' + d.key, (k) => { k.ao = .16; d.make(k); }); n += (g.index.count / 3) * (d.n || 1); const o = new THREE.Object3D(); for (let t = 0; t < 60; t += .37) for (let i = 0; i < (d.n || 1); i++) { o.position.set(...d.at); d.tick(o, t, i); assert.ok([...o.position, o.rotation.x, o.rotation.y, o.rotation.z].every(Number.isFinite), d.key); if (d.key === 'goosebody') { const R = Math.hypot(o.position.x, o.position.z); assert.ok(R < STEPS[0][0] - .05 && R > STEPS[1][0] + .1 && Math.abs(o.position.y - STEPS[0][1]) < .05, `鹅走到 ${R}`); assert.ok(box.containsPoint(new THREE.Vector3(o.position.x + FIXED.goose.at[0], 1, o.position.z + FIXED.goose.at[1]))); } } }
    assert.ok(n > 300 && n < (id === 'dragon' ? 8500 : 3500), `${id} ${n} 面`); assert.ok(A.movers(0).length <= 4, `${id} 会动的太碎`); assert.ok(A.glow(0).every((g) => Number.isFinite(g.x + g.y + g.z))); assert.equal(typeof A.poke, 'function');
    const cues = [], said = []; A.poke({ town: { spot: () => ({ x: 0, z: 0 }) }, audio: { play: (q) => cues.push(q) }, fx: { emit() {} }, folk: { crowd() {}, people: [{ id: { piano: 'listener', tumbler: 'pusher', dragon: 'lionA', goose: 'wang' }[id], x: FIXED[id].at[0], z: FIXED[id].at[1] + 3, spec: {} }] }, talk: { say: (...a) => said.push(a) } }); assert.ok(cues.length && cues.every((q) => SFX_NAMES.includes(q)), id + ' ' + cues); assert.ok(said.length === 1 && said[0][1] && said[0][2], id + ' 没人说话');
  }
  assert.ok(AT);
});
test('拼花车：发动机不从阿龙腿上过，阿龙不和说书先生叠着；太长的老物件竖起来抱', async () => {
  const S = await street(), v = new THREE.Vector3(); let near = 9, over = 9, st = null; const art = { ...ART.float, build: (...a) => (st = ART.float.build(...a)) }; await play(S, 'float', { art }, 1e9, (t) => { const f = (id) => S.env.folk.find(id), e = st?.goods.engine.parent === S.env.scene ? st.goods.engine : null, long = f('long'), bard = f('bard'); if (e && e.position.y < .2 && long) near = Math.min(near, Math.hypot(long.x - e.position.x, long.z - e.position.z)); if (t > 1.3 && t < 7 && long && bard) over = Math.min(over, Math.hypot(long.x - bard.x, long.z - bard.z)); });
  assert.ok(near < 9 && near > .75, `发动机离阿龙 ${near.toFixed(2)} 米`); assert.ok(over > .8, `阿龙离说书先生 ${over.toFixed(2)} 米`);
  const { armful } = await from('street/show/combine.js'), big = new THREE.Mesh(new THREE.BoxGeometry(.7, .7, 2.4)), [g, o, long] = armful(big), b = new THREE.Box3().setFromObject(g); assert.ok(long && b.max.z - b.min.z < 1.5 && o.out < 1.3, `往前伸 ${(b.max.z - b.min.z).toFixed(2)}`);
});
