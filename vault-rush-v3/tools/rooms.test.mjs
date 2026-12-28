// 探图的规矩（不开浏览器）：盖板贴图排得下、图标都有、钥匙够得着、锁着的门从外面走得到、值班的站得起来、门板甩开不撞家具。
// 走一遍、踢一遍、乱踢几百次在浏览器里跑：node tools/bot-rooms.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (/\.css(\?|$)/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
stubDom();
const [{ pack, GLYPH, LABEL }, { ICON }, { ROOM, DOOR, NAP }, { MAPS, BANKS, Areas, Grid }, { planLevel }, { FURN }, { ICONS: OWN }, { ICONS: KIT, ALIAS: KA }, BASE, { Doors }, { build }, { waits }, { windowsOf, spanOf }] = await Promise.all(['../src/heist/rooms/paint.js', '../src/data/rooms.js', '../src/data/tune/rooms.js', './map/audit.mjs', '../src/heist/plan.js', '../src/heist/furn.js', '../src/ui/icons/rooms.js', '../src/ui/icons/kit.js', '../src/ui/icons/base.js', '../src/heist/rooms/doors.js', '../src/game/deal.js', '../src/heist/rooms/lids.js', '../src/heist/rooms/areas.js'].map((p) => import(p)));

/** 场景里头几个模块一加载就画贴图：垫一个什么都能调、什么都能读的假 DOM */
function stubDom() {
  const P = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4) : typeof k === 'string' && /width|height|length|size/i.test(k) ? 1 : P()), set: () => true, apply: () => P(), construct: () => P(), has: () => true });
  globalThis.Node ||= class {}; globalThis.location ||= { search: '?lang=zh', hash: '', href: 'http://localhost/' };
  for (const k of ['document', 'window', 'navigator', 'localStorage', 'matchMedia', 'Image', 'FontFace']) if (!(k in globalThis)) Object.defineProperty(globalThis, k, { value: P(), configurable: true, writable: true });
}
/** 一家的格子、房间；locks 锁哪几间 */
function bank(id, locks = [], cards = {}) { const m = MAPS[id], G = new Grid(m); planLevel(G, FURN); const hand = { locks, rooms: m.rooms.map((r) => ({ id: r.id, card: cards[r.id] || 'N', hints: [] })) }; return { m, G, A: new Areas(G, m, hand) }; }
const out = (d, k) => [d.x - d.nx * k, d.z - d.nz * k];

test('盖板贴图：六家的底纹都排得下、不打架，至少每米 34 个像素', () => {
  for (const id of BANKS) {
    const { A } = bank(id), rooms = A.rooms.filter((r) => r.lid), { ppm, at } = pack(rooms, ROOM.lid.n), all = [...at.values()]; assert.ok(ppm >= 34, `${id} 只有 ${ppm.toFixed(0)} 像素一米`);
    for (const [k, [x, y, w, h]] of at) assert.ok(x > 0 && y > 0 && x + w < ROOM.lid.n && y + h < ROOM.lid.n, `${id} 有一格出界 ${k.id || k}`); for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const [a, b, c, d] = all[i], [e, f, g, h] = all[j]; assert.ok(a + c <= e || e + g <= a || b + d <= f || f + h <= b, `${id} 有两格叠着`); }
    assert.equal(rooms.length, all.filter((q) => q[2] === LABEL.w && q[3] === LABEL.h).length, id + ' 每间一块图签');
  }
});
test('盖板上的符号都有图标，牌面会用到的图标都画进了贴图', () => { const I = { ...BASE.ICONS, ...KIT, ...OWN }, id = (k) => (I[k] ? k : { ...BASE.ALIAS, ...KA }[k]); for (const k in GLYPH) assert.ok(id(GLYPH[k][0]), `${k} 没有图标 ${GLYPH[k][0]}`); for (const k of Object.values(ICON)) assert.ok(GLYPH[k], '贴图里没有 ' + k); for (const k of ['guard', 'laser', 'empty', 'loupe', 'lock', 'arrow', 'clock', 'zzz', 'foot']) assert.ok(GLYPH[k], k); });
test('备用钥匙：挂在自己屋里，站在走得到的地方就够得着', () => {
  for (const id of BANKS) { const { m, G, A } = bank(id), f = G.distField(G.van.x, G.van.rear + 1.4, 0.42); for (const r of m.rooms) { const [cx, cz, yaw] = r.key, a = (yaw * Math.PI) / 2, x = G.X(cx) + Math.sin(a) * 0.3, z = G.Z(cz) + Math.cos(a) * 0.3; assert.equal(A.at(G.X(cx), G.Z(cz))?.id, r.id, `${id} ${r.id} 的钥匙不在屋里`); let ok = false; for (let i = -1; i <= 1; i += 0.1) for (let j = -1; j <= 1; j += 0.1) if (Math.hypot(i, j) < DOOR.keyR - 0.05 && Number.isFinite(G.dist(f, x + i, z + j)) && G.los(x + i, z + j, x + i, z + j + 0.01, 0.4)) ok = true; assert.ok(ok, `${id} ${r.id} 的钥匙够不着`); } }
});
/** 锁上 locks 以后，从车边走，哪些房间的门外走得到、哪些没锁的房间进得去 */
function shut(id, locks) {
  const { G, A } = bank(id, locks), done = new Set(); for (const r of A.rooms) if (r.locked) for (const d of r.doors) if (!done.has(`${d.x},${d.z}`)) { done.add(`${d.x},${d.z}`); const h = d.nx === 0; G.solidBox(h ? d.x0 : d.x - 0.3, h ? d.z - 0.3 : d.z0, h ? d.x1 : d.x + 0.3, h ? d.z + 0.3 : d.z1, { tag: 'lock', h: 1.25, on: true }); }
  for (const w of windowsOf(MAPS[id])) { const q = spanOf(G, w); G.solidBox(q.x0 - 0.1, q.z0 - 0.1, q.x1 + 0.1, q.z1 + 0.1, { tag: 'window', on: true }); } // 断路以前侧窗是关着的
  G.invalidate(); const f = G.distField(G.van.x, G.van.rear + 1.4, 0.42), ok = (p) => Number.isFinite(G.dist(f, ...p)); return { A, door: (r) => r.doors.some((d) => ok(out(d, 0.85))), inside: (r) => r.doors.some((d) => ok(out(d, -0.85))) };
}
test('锁门：随便锁哪两间，人在外头都走得到它的一扇门；没锁的都进得去，镇店货不会被隔在锁后头', () => {
  for (const id of BANKS) { const ids = MAPS[id].rooms.map((r) => r.id); for (const a of ids) for (const b of ids) if (a < b) { const q = shut(id, [a, b]); for (const r of q.A.rooms) if (r.locked) assert.ok(q.door(r) && !q.inside(r), `${id} 锁 ${a}${b} 时 ${r.id} 的门外走不到，或者没锁住`); else assert.ok(q.inside(r), `${id} 锁 ${a}${b} 时没锁的 ${r.id} 进不去`); } }
});
test('发牌：锁着的从不是镇店货那间；有空房就有钥匙，钥匙不锁在里面', () => { for (const id of BANKS) for (let s = 1; s <= 60; s++) { const h = build(id, { seed: s, plan: { locks: 2, badOk: 'EWM' } }); assert.ok(!h.locks.includes(h.trophyRoom)); for (const r of h.rooms) if (r.key) assert.ok(!h.locks.includes(r.id) || h.rooms.filter((q) => q.card !== 'J' && q.card !== 'E').length < 2, `${id} ${s}`); } });
test('门的账：两边共用的内门只算一扇；锁两间相邻的，开了一间中间那道还锁着', () => {
  const { A } = bank('savings', ['B', 'C']), D = new Doors({ areas: A }, {}), [b, c] = ['B', 'C'].map((id) => A.rooms.find((r) => r.id === id)), door = { rooms: [b, c] }, inner = b.doors.find((q) => q.kind === 'arch'); assert.equal(inner.state, 'locked'); assert.equal(c.doors.find((q) => q.id === inner.id).state, 'locked');
  assert.equal(D._which(door, b.x0 + 1, b.z0 + 1).id, 'C'); assert.equal(D._which(door, c.x0 + 1, c.z0 + 1).id, 'B'); assert.equal(D.locked(door), true); b.locked = false; assert.equal(D.locked(door), true); assert.equal(D._which(door, b.x0 + 1, b.z0 + 1).id, 'C'); c.locked = false; assert.equal(D.locked(door), false);
});
test('数字：钻得比等铃响划算，踢门顶得住三下，值班的比扑过来慢', () => { assert.ok(DOOR.drill <= 8 && DOOR.drill >= 4); assert.equal(Math.round(DOOR.kick.hold / DOOR.kick.every), 3); assert.ok(DOOR.kick.inside > 0.72 && ROOM.near > 0.72 && ROOM.nearRound > ROOM.near); assert.ok(NAP.stretch >= 1 && NAP.runSec < NAP.stretch); assert.ok(ROOM.pop.end <= 1.5); });
test('翻开的时候家具不顶穿盖板：最远的高柜子没翻到以前都压着，一处一处放开', () => {
  const top = ROOM.lid.top, w = waits({ from: { x: 0, z: 0 }, tall: [[2, 0, 2.1], [10, 0, 1.8], [5, 0, 1.3], [0, 7, 2.9]] }); assert.equal(w.length, 4); for (let i = 1; i < w.length; i++) { assert.ok(w[i][0] >= w[i - 1][0]); assert.ok(w[i][1] >= w[i - 1][1]); }
  assert.ok(Math.abs(w[0][1] - top / 2.9) < 1e-9); assert.ok(Math.abs(w[3][1] - top / 1.8) < 1e-9); assert.ok(w[3][0] > 10 / ROOM.lid.speed); assert.deepEqual(waits({ from: { x: 0, z: 0 }, tall: [] }), []);
});
