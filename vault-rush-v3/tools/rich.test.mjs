// 第四批街景：假富豪拼装能演完、哪一秒跳都收得干净；理发洗衣画廊车库每一级搭得出来、面数在预算里；四样摆设、蜡像六身衣服。node --test tools/rich.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
const FAKE = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 64 : k === 'data' ? new Uint8ClampedArray(64 * 64 * 4) : FAKE()), set: () => true, apply: () => FAKE() }); // 建模要一点点假的网页环境
globalThis.document ||= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => FAKE() }), createElementNS: () => ({ style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {}, documentElement: { style: {}, dataset: {} } }; globalThis.location ||= { search: '', hash: '', href: 'http://x/' };
const from = (p) => import('../src/' + p), { Runner } = await from('street/show/runner.js'), { default: combine, AT } = await from('street/show/combine.js'), { default: rich } = await from('street/show/combine/rich.js'), { Folk } = await from('street/people/folk.js'), { fresh } = await from('game/fresh.js'), { SHOP_AT } = await from('data/town.js');
const { Grp } = await from('street/chunk.js'), { cachedGeo } = await from('art/kit.js'), { relicGeo } = await from('art/relics.js'), { makeRig } = await from('art/rigs.js'), { STREET } = await from('data/tune/street.js'), gpt = await from('art/gpt/index.js'), THREE = await import('three'), tick = () => new Promise((ok) => setImmediate(ok));

/** 一条能放拼装的假街：人是真的，店和镜头是假的。said 记谁说了什么、cues 记放了什么声 */
async function street() {
  const d = fresh(1); d.stat.runs = 30; d.story.ch = 3; Object.assign(d.street.shops, { noodle: 3, tea: 3, grocer: 3, barber: 3, laundry: 3, gallery: 3 }); d.street.tier = 3; d.relics.home = { chair: 1, fish: 2, wax: 3 };
  const scene = new THREE.Scene(), folk = new Folk({}); for (const _ of folk.cast(d)) void _; scene.add(folk.group); const said = [], cues = [], hid = { barber: new THREE.Group(), laundry: new THREE.Group(), gallery: new THREE.Group() };
  const env = { scene, folk, live: d, said, cues, hid, town: { chunks: new Map(Object.keys(hid).map((id) => [id, { id }])), movers: { find: (ch) => hid[ch.id] }, corner() {}, spot: (id) => ({ x: SHOP_AT[id].door[0], z: SHOP_AT[id].door[1] }) }, light: { setLit() {} }, cam: { shots: 0, to() { this.shots++; return Promise.resolve(); }, skip() {} }, talk: { line: () => Promise.resolve(), say: (who, zh, en) => { said.push([who, zh, en]); return Promise.resolve(); }, hush() {} }, fx: { emit() {} }, audio: { play: (n) => cues.push(n) } };
  const n0 = scene.children.length, R = new Runner(env); return { env, R, left: () => scene.children.length - n0, async run(secs, each = null) { for (let t = 0; t < secs; t += 1 / 30) { R.update(1 / 30); folk.update(1 / 30); each?.(); await tick(); } } };
}
const play = async (S, o = {}, cut = 1e9, each = null) => { const warn = [], say = console.warn; console.warn = (...a) => warn.push(a.map((x) => x?.stack || x).join(' ')); let done = false, t = 0; S.R.push(combine('rich', { art: rich, ...o })).then(() => { done = true; }); while (!done && t < 20) { t += 1 / 30; await S.run(1 / 30, each); if (t >= cut) S.R.skip(); } console.warn = say; return { done, t, warn }; };

test('假富豪：10 秒左右演完，三样东西都装到车上，陈伯问了一句又信了；收得干净，店里的原样露出来', async () => {
  const S = await street(), seen = new Set(); let sat = 0; const r = await play(S, {}, 1e9, () => { S.env.scene.traverse((m) => { if (m.visible && m.name) seen.add(m.name); }); const root = S.env.scene.getObjectByName('rig_rich'); if (root?.getObjectByName('wax')?.visible && root.getObjectByName('fish')) sat++; });
  assert.deepEqual(r.warn, []); assert.ok(r.done && Math.abs(r.t - STREET.combineSec) < 1.2, `${r.t} 秒`); assert.ok(sat > 30, '蜡像没捧着鱼缸坐够一秒'); for (const n of ['chair', 'fish', 'wax', 'wheel', 'waxstand', 'bubble']) assert.ok(seen.has(n), '没见着 ' + n); assert.deepEqual(S.env.said.map((x) => x[0]), ['chen', 'chen']); assert.equal(S.left(), 0); assert.ok(Object.values(S.env.hid).every((g) => g.visible)); assert.ok(!S.env.folk.people.some((q) => q.item), '还有人抱着东西');
});
test('假富豪：从开场到收尾随便哪一刻跳，都不报错、不留东西；4 秒短版也一样', async () => {
  for (const cut of [.1, .9, 1.5, 2.1, 2.6, 3.2, 3.7, 4.3, 4.9, 5.3, 6.2, 7.4, 8.5, 9.3, 9.9]) { const S = await street(), r = await play(S, {}, cut); assert.deepEqual(r.warn, [], `${cut} 秒跳`); assert.ok(r.done && r.t < cut + .2, `${cut} 秒跳，${r.t}`); assert.equal(S.left(), 0, `${cut} 秒跳剩了东西`); await S.run(1); assert.ok(!S.env.folk.people.some((q) => q.item)); }
  for (const cut of [1e9, 1, 2.4]) { const S = await street(), r = await play(S, { short: true }, cut); assert.deepEqual(r.warn, []); assert.ok(r.done && r.t < 4.6, `短版 ${r.t}`); assert.equal(S.left(), 0); }
});
test('makeRig(rich)：坐满时不超过 1.5 万面、13 次绘制；三样能一样一样放上去；停住会吐泡，推着走轮子会转', () => {
  const r = makeRig('rich'); let tri = 0, n = 0; r.root.traverse((m) => { if (m.isMesh) { n++; tri += m.geometry.index.count / 3; } }); assert.ok(tri < 15000 && n <= 13, `${tri} 面 ${n} 次`); r.seated({ wax: false, fish: false, blanket: false }); assert.ok(!r.parts.wax.visible && !r.parts.fish.visible); r.seated(); let pop = 0; r.onBubble = () => pop++; for (let t = 0; t < 6; t += 1 / 30) r.anim(t, true); assert.ok(pop >= 2 && pop <= 4, `吐了 ${pop} 个`);
  const w = r.nodes.wheels[0]; if (w) { const a = w.rotation.x; r.root.position.x += .3; r.anim(6.1, false); assert.ok(w.rotation.x > a); } r.dispose(); const b = makeRig('band'); assert.ok(b.parts.pot && b.nodes); b.dispose?.();
});
const ATLAS = { put: () => [0, 1, 1, 0], free() {} }, tris = (g) => (g.k.idx.length + g.s.idx.length) / 3;
/** 会动的那几件一共多少面，顺便让它们各动一下 */
const moving = (list, tag = '') => (list || []).reduce((n, d) => { const g = d.relic && !d.make ? relicGeo(d.relic) : cachedGeo('st_' + tag + d.key, (k) => { k.ao = .16; d.make(k); }), o = new THREE.Object3D(); for (const t of [0, 3.7, 41]) d.tick?.(o, t, 0); assert.ok([...o.position, o.rotation.x, o.rotation.y].every(Number.isFinite), d.key); return n + (g.index.count / 3) * (d.n || 1); }, 0);
test('理发、洗衣、画廊、车库：四级加工地都搭得出来，初稿和定稿都是；一级比一级多东西；单家不超过 1 万 2 千面', async () => {
  for (const max of [15000, 12000]) { if (max === 12000) for (const f of readdirSync(new URL('../src/art/gpt/', import.meta.url))) if (f !== 'index.js' && f.endsWith('.js')) { const d = (await from('art/gpt/' + f)).default; if (d?.id && !gpt.has(d.id)) gpt.register(d); } // 先用初稿走一遍，再把定稿都装上走一遍
  for (const id of ['barber', 'laundry', 'gallery', 'garage']) { const A = (await from(`street/shops/${id}.js`)).default, keys = []; for (const lv of [0, 1, 2, 3]) for (const wreck of [false, true]) for (const visit of [0, 4]) { const c = new Grp(ATLAS, { lv, wreck, seed: 5 }); A.build(c, lv, { wreck, step: false, visit }); const m = A.movers?.(lv, { visit }) || [], n = tris(c) + moving(m, max); assert.ok(n < max, `${id} ${lv} 级 ${n} 面`); assert.ok((A.glow?.(lv) || []).every((g) => Number.isFinite(g.x + g.y + g.z))); if (!wreck && !visit) keys.push(m.length); } assert.ok(keys[3] >= keys[1], `${id} 三级会动的东西反而少了`); } }
});
test('画廊：回街几次换一身衣服、换一批画，town.js 看 look() 知道要重搭；六身都做得出来而且不一样', async () => {
  const { default: G, waxGeo } = await from('street/shops/gallery.js'), looks = new Set(); for (let v = 0; v < 6; v++) looks.add(G.look(3, v)); assert.equal(looks.size, 6); assert.equal(G.look(0, 3), G.look(0, 9)); assert.equal(G.look(2, 0), G.look(2, 2)); assert.notEqual(G.look(2, 2), G.look(2, 3)); assert.deepEqual(G.movers(2), []); assert.equal(G.movers(3, { visit: 1 })[0].relic, 'wax');
  const sum = new Set(); for (let i = 0; i < 6; i++) { const g = cachedGeo('t_wax' + i, (k) => waxGeo(k, i)), c = g.attributes.color.array; assert.ok(c.every(Number.isFinite)); assert.ok(g.index.count / 3 < 6500, `第 ${i} 身 ${g.index.count / 3} 面`); let s = 0; for (const x of c) s = (s * 31 + Math.round(x * 255)) | 0; sum.add(s); } assert.equal(sum.size, 6);
});
test('灯笼串、糖葫芦车、玩具车、大树：每个位置都搭得出来；地上的不超过 3500 面，看它时镜头有地方去', async () => {
  for (const id of ['lantern', 'candy', 'toycar', 'tree']) { const A = (await from(`street/decor/${id}.js`)).default; assert.equal(A.id, id); for (const at of [0, 1, 2]) { const c = new Grp(ATLAS, { seed: 3 }); A.build(c, at, {}); const n = tris(c) + moving(A.movers?.(at)); assert.ok(n > 300 && n < (id === 'lantern' ? 4600 : 3500), `${id} ${n} 面`); assert.ok((A.glow?.(at) || []).length <= 9); } if (A.air) for (const at of [0, 1, 2]) assert.ok(A.spot(at).length >= 2 && A.spot(at).slice(0, 2).every(Number.isFinite)); }
});
