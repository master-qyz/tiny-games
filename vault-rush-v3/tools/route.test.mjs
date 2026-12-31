// 断路的“路”：六家 × 每间镇店货房 × 一大把种子，断完都要走得回来、绕得不多不少；推着大件的、砸开的闸、炸开的墙、死路小图各来一遍（不开浏览器）。
// 路真用寻路网格量，图是成品里的图、牌是成品里的牌。规则怎么派人、怎么扑车在 chase.test.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (/\.css(\?|$)/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const dom = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4) : typeof k === 'string' && /width|height|length|size/i.test(k) ? 1 : dom()), set: () => true, apply: () => dom(), construct: () => dom() });
globalThis.Node ||= class {}; globalThis.location ||= { search: '?lang=zh', hash: '', href: 'http://localhost/' }; for (const k of ['document', 'window', 'navigator', 'localStorage', 'matchMedia', 'Image', 'FontFace']) if (!(k in globalThis)) Object.defineProperty(globalThis, k, { value: dom(), configurable: true, writable: true });
const [{ Grid }, { planLevel }, { FURN }, { MAPS }, { Ways, pathLen, sill }, { default: Chase }, { Paws }, { CHASE: T }, { build, compose }, { spanOf }] = await Promise.all(['heist/grid.js', 'heist/plan.js', 'heist/furn.js', 'data/maps/index.js', 'heist/chase/route.js', 'heist/chase/index.js', 'heist/chase/paws.js', 'data/tune/chase.js', 'game/deal.js', 'heist/rooms/areas.js'].map((f) => import('../src/' + f)));

const { listPlans } = await import('../src/game/layout.js');
const FIVE = ['savings', 'jewel', 'central', 'museum', 'reserve'], SEEDS = 24, WIDE = 0.82, hyp = Math.hypot;
/** 一家今晚的样子：发牌、摆家具、登记口；at 是抱起镇店货时站得下人的几个位置 */
function night(id, seed, o = {}) {
  const hand = build(id, { seed, ...o }), map = compose(MAPS[id], hand), G = new Grid(map), plan = planLevel(G, FURN), W = new Ways(G, T, map), t = map.loot.find((l) => l[0] === 'trophy'); let at = [];
  if (t) { const X = G.X(t[1]), Z = G.Z(t[2]); at = [[0, -1.2], [0, 1.2], [1.2, 0], [-1.2, 0]].map(([a, b]) => ({ x: X + a, z: Z + b })).filter((p) => G.los(p.x, p.z, p.x, p.z + 0.001, 0.55)); } return { hand, map, G, W, at, plan };
}
/** 真断下去再量一遍：卷闸落下、窗打开，从 p 走到车尾多远。量完恢复 */
function real(W, G, j, p, o) { W.set(j.cut, false); for (const w of j.open) W.set(w, true); G.invalidate(); const n = pathLen(W.path(p.x, p.z, { ...o, shut: j.shut })); W.set(j.cut, true); for (const w of j.open) W.set(w, false); G.invalidate(); return n; }

for (let i = -1; i < listPlans('savings').length; i++) test(`图 ${listPlans('savings')[i]?.split(':')[1] ?? '原版'} 五家 × 每间镇店货房 × ${SEEDS} 个种子：断得成，断完有路，多绕至少 ${T.longer} 米、不超过 ${T.ratio} 倍`, () => {
  let n = 0, miss = [], worst = [99, 0]; const seen = {};
  for (const id of FIVE) for (const r of MAPS[id].rooms.filter((q) => q.jack)) for (let k = 0; k < SEEDS; k++) {
    const { W, G, at, hand } = night(id, 11 + k * 37, { layout: listPlans(id)[i], plan: { jackAt: r.id, cuts: true } }), p = at[k % at.length], who = `${listPlans(id)[i]} ${r.id} 种子 ${11 + k * 37}`; assert.equal(hand.trophyRoom, r.id, who); assert.ok(at.length >= 2, `${who}：展台边站不下人`); n++;
    const j = W.choose(W.pick(hand.cutOrder, p.x, p.z), p.x, p.z); if (!j.cut) { miss.push(who); continue; } (seen[`${id}-${r.id}`] ||= new Set()).add(j.cut);
    const len = real(W, G, j, p), more = len - j.base; assert.ok(len < 1e6, `${who} 断 ${j.cut}：走不出去`); assert.ok(Math.abs(len - j.len) < 0.6, `${who}：算的 ${j.len.toFixed(1)}，真断了 ${len.toFixed(1)}`); assert.ok(more >= T.longer - 0.6, `${who} 只多绕 ${more.toFixed(1)}`); assert.ok(len <= j.base * T.ratio + 0.6, `${who} 绕了 ${(len / j.base).toFixed(2)} 倍`); worst = [Math.min(worst[0], more), Math.max(worst[1], len / j.base)];
  }
  assert.ok(miss.length / n <= 0.05, `${miss.length}/${n} 次断不成：${miss.slice(0, 6)}`); assert.equal(Object.keys(seen).length, FIVE.reduce((a, id) => a + MAPS[id].rooms.filter((q) => q.jack).length, 0), '每间都断成过'); console.log(`# ${n} 副牌，断不成 ${miss.length}；最少多绕 ${worst[0].toFixed(1)} 米，最多 ${worst[1].toFixed(2)} 倍`);
});
test('信用社：没有断点，也不会硬断；从金库回车尾有路', () => { for (const layout of [null, ...listPlans('corner')]) for (let k = 0; k < 12; k++) { const { W, hand, at } = night('corner', 5 + k * 17, { layout, plan: { jackAt: 'B', cuts: true } }); assert.deepEqual(hand.cutOrder, []); assert.equal(W.choose([], 0, 0).cut, null); for (const p of at) assert.ok(pathLen(W.path(p.x, p.z)) < 40); } });
test('轮着来：上回断过的排到后面，只要还有别处断得成就换一处', () => {
  for (const id of FIVE) { let last = null, same = 0, n = 0; for (let k = 0; k < 8; k++) { const { W, at, hand } = night(id, 100 + k * 13, { plan: { cuts: true }, lastCut: last }); if (!at.length) continue; const p = at[0], list = W.pick(hand.cutOrder, p.x, p.z, 9), j = W.choose(list, p.x, p.z); if (last && j.cut === last && list.filter((c) => W.judge(c, p.x, p.z).ok).length > 1) same++; last = j.cut || last; n++; } assert.ok(n > 4, id); assert.equal(same, 0, `${id} 明明有别处可断，还是断了同一处`); }
});
test('推着大件：断路时不许把它堵在里面；侧窗推不过去，不能算路', () => {
  for (const id of FIVE) for (const r of MAPS[id].rooms.filter((q) => q.jack)) {
    const { W, G, at, hand } = night(id, 5, { plan: { jackAt: r.id, cuts: true } }), p = at[0], f = G.distField(W.dock.x, W.dock.z, WIDE), park = { x: 0, z: 0, r: WIDE }; let d0 = 1e9; for (let x = G.front.x0 - 3; x < G.front.x1 + 3; x += 0.5) for (let z = G.front.z + 2.5; z < G.front.z + 7; z += 0.5) { const d = G.dist(f, x, z), k = hyp(x - G.front.x, z - G.front.z - 4); if (d < 60 && k < d0 && G.los(x, z, x, z + 0.001, WIDE)) { d0 = k; park.x = x; park.z = z; } } if (d0 > 1e6) continue; // 停在大厅里
    const j = W.choose(hand.cutOrder, p.x, p.z, { also: [park] }), all = Object.keys(W.bars); if (j.cut) { assert.notEqual(j.cut, 'front', `${id} ${r.id}：正门断了，大厅里的大件只剩窗，出不去`); assert.ok(W._path([j.cut, ...W.wins], park.x, park.z, WIDE), `${id} ${r.id}`); }
    assert.equal(all.filter((b) => W.bars[b].on).length, W.wins.length, '算完恢复原状');
    const push = W.choose(hand.cutOrder, p.x, p.z, { r: WIDE, push: true }); if (push.cut) { W.set(push.cut, false); for (const w of push.open) W.set(w, true); G.invalidate(); assert.ok(W.path(p.x, p.z, { r: WIDE, push: true }), `${id} ${r.id}：断了 ${push.cut}，推着走不出去`); W.set(push.cut, true); for (const w of push.open) W.set(w, false); G.invalidate(); }
  }
  const { W, G, at } = night('savings', 5, { plan: { jackAt: 'B' } }), p = at[0]; W.set('front', false); for (const w of W.wins) W.set(w, true); G.invalidate(); assert.ok(W.path(p.x, p.z), '抱着走：从窗出去'); assert.equal(W.path(p.x, p.z, { r: WIDE, push: true }), null, '推着走：窗算关着');
});
test('窗台：推着的东西按回自己这一侧，没到窗跟前的不碰', () => {
  const { W } = night('savings', 5), e = W.exits[W.wins[0]], q = { x: e.x - e.nx * 0.5, z: e.z - e.nz * 0.5, r: 0.62 }; assert.equal(sill(e, q), true); assert.ok(Math.abs((q.x - e.x) * e.nx + (q.z - e.z) * e.nz + 0.92) < 1e-9, '停在窗里侧'); assert.equal(sill(e, { ...q }), false, '停稳了不再推'); const o = { x: e.x + e.nx * 0.5, z: e.z + e.nz * 0.5, r: 0.62 }; sill(e, o); assert.ok((o.x - e.x) * e.nx + (o.z - e.z) * e.nz > 0, '在外头的留在外头');
  assert.equal(sill(e, { x: e.x + e.tx * 5 - e.nx * 0.5, z: e.z + e.tz * 5 - e.nz * 0.5, r: 0.62 }), false);
});
test('砸开的闸：路变短；炸开的墙：不会变长，隔着墙的两边通了', () => {
  for (const id of ['savings', 'jewel']) { const { W, G, at, hand } = night(id, 5, { plan: { cuts: true } }), p = at[0], j = W.choose(hand.cutOrder, p.x, p.z); W.set(j.cut, false); for (const w of j.open) W.set(w, true); G.invalidate(); const a = pathLen(W.path(p.x, p.z, { shut: j.shut })); W.reopen(j.cut, 1.8, p.x, p.z); W.exits[j.cut].open = true; G.invalidate(); const b = pathLen(W.path(p.x, p.z)); assert.ok(b < a - 3, `${id} 砸开以后 ${b.toFixed(1)}，原来 ${a.toFixed(1)}`); }
  let n = 0; for (const id of Object.keys(MAPS)) for (const c of MAPS[id].cracks || []) {
    const { G } = night(id, 5), q = spanOf(G, c), w = G.walls.find((o) => o.dir === c.dir && q.x >= o.x0 - 0.01 && q.x <= o.x1 + 0.01 && q.z >= o.z0 - 0.01 && q.z <= o.z1 + 0.01); if (!w) continue; const v = c.dir === 'v', A = { x: q.x - (v ? 1.3 : 0), z: q.z - (v ? 0 : 1.3) }, B = { x: q.x + (v ? 1.3 : 0), z: q.z + (v ? 0 : 1.3) }, len = () => pathLen(G.path(A.x, A.z, B.x, B.z, 0.42)), a = len(); w.solid.on = false; const k0 = v ? 'z0' : 'x0', k1 = v ? 'z1' : 'x1', box = (s, e) => { if (e - s > 0.05) G.solidBox(v ? w.x0 : s, v ? s : w.z0, v ? w.x1 : e, v ? e : w.z1, { tag: 'wall', h: w.h }); }; box(w[k0], q[k0]); box(q[k1], w[k1]); G.invalidate(); const b = len(); n++; assert.ok(b < 6 && b < a, `${id} 裂缝炸开以后两边还隔着 ${b.toFixed(1)} 米（原来 ${a.toFixed(1)}）`);
  } console.log(`# 炸开过 ${n} 道裂缝`);
});
test('死路小图：断了就出不来的，一处也不断；同一张图添一扇窗就断得成', () => {
  const rows = [',,,,,,,,,,,,,', ',,,V,,,,,,,,,', ',,,@,,,,,,,,,', '##..##.######', '#...........#', '#...........#', '#...........#', '#...........#', '#############'], map = { id: 'dead', rows, cuts: [{ id: 'front', name: ['正门', 'Front door'], at: [2, 3], n: 2, dir: 'h', exit: true }], windows: [] }, at = { x: 0, z: 0 };
  const G = new Grid({ ...map, rows: rows.map((r, i) => (i === 3 ? r.replace(/\.(?=######$)/, '#') : r)) }), W = new Ways(G, T, map); at.x = G.X(3); at.z = G.Z(7); assert.ok(W.path(at.x, at.z), '平时走得出去'); const j = W.choose(['front'], at.x, at.z); assert.deepEqual([j.cut, j.guard, j.open], [null, null, []]); assert.equal(W.judge('front', at.x, at.z).why, 'sealed');
  const open = { ...map, windows: [{ id: 'window', at: [6, 3], n: 1, dir: 'h' }] }, H = new Grid(open), Q = new Ways(H, T, open), k = Q.choose(['front'], at.x, at.z); assert.deepEqual([k.cut, k.guard, k.open], ['front', 'window', ['window']], Q.judge('front', at.x, at.z).why);
});
test('S.api.route：问路不改现场；推车模式和快照', () => {
  const { W, G, at, hand } = night('savings', 5, { plan: { jackAt: 'B', cuts: true } }), p = at[0], got = {}, laid = []; const S = { player: { pos: { x: p.x, z: p.z } }, grid: G, heavy: { list: [] }, guards: { list: [{ x: 1, z: 2, kind: 'guard', state: 'chase', stun: 0, pin: 0 }, { state: 'gone' }] } };
  const C = Object.assign(Object.create(Chase.prototype), { S, T, ways: W, exits: W.exits, route: [], phase: 'run', step: 9, since: 1, near: 5, cut: null, guarded: null, plan: null, opt: {}, base: T.carry, wide: T.carry, push: false, againT: 0, stage: { lay: (r) => laid.push(r) } }); C._provide({ provide: (k, v) => { got[k] = v; } }); const R = got.route;
  assert.deepEqual(Object.keys(R).sort(), ['exits', 'judge', 'path', 'reroute', 'swat', 'wide']); const n0 = pathLen(R.path(p.x, p.z)); assert.ok(R.judge('front', p.x, p.z).ok); assert.equal(R.judge('没有这处', 0, 0), null); assert.equal(pathLen(R.path(p.x, p.z)), n0); assert.equal(W.bars.front.on, false);
  W.set('front', false); for (const w of W.wins) W.set(w, true); G.invalidate(); C.cut = 'front'; C.route = C.way(); assert.ok(C.route.length > 2); R.wide(true); assert.equal(C.wide, WIDE); assert.equal(laid.length, 1); assert.ok(C.route.length > 2, '推着走不出去：照样指到窗前，抱起来翻'); R.wide(false); assert.equal(C.wide, T.carry); R.wide(false); assert.equal(laid.length, 2, '没变就不重铺');
  const s = R.swat; assert.deepEqual([s.cut, s.guards.length, s.open.includes('front'), s.open.length], ['front', 1, false, W.wins.length]); s.route.length = 0; assert.ok(C.route.length > 2, '快照随便改'); void hand;
});
test('脚印：再长的新路也铺得下，只铺眼前 60 米，走一截接一截', () => {
  const w = Object.create(Paws.prototype), N = 220, M = 84; Object.assign(w, { z: null, vx: 0, cut: false, pos: new Float32Array(M * 12), ak: new Float32Array(M * 4), geo: { setDrawRange() {} }, aPos: {}, aK: {}, root: {}, u: Object.fromEntries(['len', 'head', 'me', 't', 'k'].map((k) => [k, { value: 0 }])), px: new Float32Array(N), pz: new Float32Array(N), qx: new Float32Array(N), qz: new Float32Array(N), m: 0, len: 0, n: 0, on: false, off: 0 });
  const { W, at, G } = night('museum', 5, { plan: { jackAt: 'B', cuts: true } }), p = at[0], W2 = Object.assign(Object.create(Ways.prototype), W, { T: { ...T, most: 99 } }), j = W2.judge('north', p.x, p.z); void G; assert.ok(j.len > 60, `博物馆这条有 ${j.len.toFixed(0)} 米`); w.lay(j.path); assert.ok(w.cut); assert.ok(w.n <= M && w.len > 55 && w.len <= 60.5, `${w.n} 枚 ${w.len.toFixed(1)} 米`); assert.ok(hyp(w.px[0] - j.path[0].x, w.pz[0] - j.path[0].z) < 0.01, '从脚下起');
  w.lay(j.path.slice(-3)); assert.equal(w.cut, false);
});
test(`新路最长 ${T.most} 米：博物馆断北门、秘宝室断大厅守正门要跑七十多米，都不再断；那两间照样有别处断得成`, () => {
  const lens = {}; for (const id of FIVE) for (const r of MAPS[id].rooms.filter((q) => q.jack)) for (let k = 0; k < 12; k++) { const { W, at, hand } = night(id, 29 + k * 37, { plan: { jackAt: r.id, cuts: true } }), p = at[k % at.length], j = W.choose(W.pick(hand.cutOrder, p.x, p.z), p.x, p.z); if (!j.cut) continue; const q = `${id}-${r.id}-${j.cut}`; lens[q] = Math.max(lens[q] || 0, j.len); }
  for (const q in lens) assert.ok(lens[q] <= T.most, `${q} ${lens[q].toFixed(0)} 米`); assert.equal(lens['museum-B-north'], undefined); assert.ok(lens['museum-B-front'] < 55 && lens['museum-D-front'] < 70);
  const { W, at } = night('museum', 5, { plan: { jackAt: 'B', cuts: true } }); for (const p of at) assert.equal(W.judge('north', p.x, p.z).ok, false);
});
test('起点陷在家具里：就近挑身边的结点，不会挑到柜子背面或隔壁屋（货贴着柜子放，伙计就是这么原地跑的）；站在空地上的不受影响', () => {
  for (const id of ['corner', ...FIVE]) { const { G } = night(id, 3), n = G.nav(0.42), box = G.solids.filter((s) => s.on && s.tag !== 'wall'), wall = G.solids.filter((s) => s.on && s.tag === 'wall'); let far = 0; assert.ok(box.length > 20, id);
    for (const s of box) for (const [u, v] of [[0.5, 0.5], [0.12, 0.5], [0.88, 0.5], [0.5, 0.12], [0.5, 0.88]]) { const x = s.x0 + (s.x1 - s.x0) * u, z = s.z0 + (s.z1 - s.z0) * v, k = G.node(n, x, z), X = G.nodeX(n, k), Z = G.nodeZ(n, k); assert.ok(k >= 0 && n.free[k], id); far = Math.max(far, hyp(X - x, Z - z)); for (const w of wall) assert.ok(!(x < w.x0 && X > w.x1 && Z > w.z0 && Z < w.z1 && z > w.z0 && z < w.z1), `${id} 挑到墙那边去了`); }
    assert.ok(far < 1.9, `${id} 最远挑到 ${far.toFixed(2)} 米外`); }
});
