// 断路追逐的规则测试（不开浏览器）：断路合不合规矩、四种追法各有多长、加价从哪一刻起算、记账对不对。
// 真人手感由 tools/bot-chase.mjs 在浏览器里量，这里只管算得出来的部分。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (/\.css(\?|$)/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) }); // 样式文件在 node 里当空模块
stubDom();
const [{ Grid }, { planLevel }, { FURN }, { chaseMap, CUTS, WINDOW }, { Ways, pathLen, offPath, chaserDelay }, { Chase, TUNE, prepareRun }] = await Promise.all(['heist/grid.js', 'heist/plan.js', 'heist/furn.js', 'trial/map.js', 'trial/route.js', 'trial/chase.js'].map((f) => import('../src/' + f)));

/** 场景里头几个模块一加载就画贴图：垫一个什么都能调、什么都能读的假 DOM */
function stubDom() {
  const P = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4) : typeof k === 'string' && /width|height|length|size/i.test(k) ? 1 : P()), set: () => true, apply: () => P(), construct: () => P() });
  for (const k of ['document', 'window', 'navigator', 'localStorage', 'matchMedia', 'Image', 'FontFace']) if (!(k in globalThis)) Object.defineProperty(globalThis, k, { value: P(), configurable: true, writable: true });
}
/** 摆好家具的银行，和玩家抱起镇店货时站的地方（展台四面里离车最近、站得下人的一面） */
function bank(spot) {
  const map = chaseMap(spot), G = new Grid(map); planLevel(G, FURN); const W = new Ways(G, TUNE), t = map.loot.find((l) => l[0] === 'trophy'), X = G.X(t[1]), Z = G.Z(t[2]), n = G.nav(TUNE.carry), f = G.distField(W.dock.x, W.dock.z, TUNE.carry); let at = null, bd = 1e9;
  for (const [a, b] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) { const k = G.node(n, X + a, Z + b), x = G.nodeX(n, k), z = G.nodeZ(n, k), d = G.dist(f, x, z); if (Math.hypot(x - X, z - Z) < 1.75 && d < bd) { bd = d; at = { x, z }; } }
  return { G, W, at };
}
const RIGHT = bank('right'), LEFT = bank('left'), B = { right: RIGHT, left: LEFT };

for (const spot of ['right', 'left']) for (const cut of ['front', 'vault']) test(`断路：镇店货在${spot === 'right' ? '圆门右下' : '金库左后'}，断${CUTS[cut].name}`, () => {
  const { W, at } = B[spot], c = W.choose(cut, at.x, at.z), T = TUNE;
  assert.equal(c.cut, cut, `该断${CUTS[cut].name}，实际断了 ${c.cut}：${W.judge(cut, at.x, at.z).why}`); assert.equal(c.guarded, cut === 'front' ? 'window' : 'front', '守的是断了以后还开着的那个出口');
  assert.ok(W.gap(cut, at.x, at.z) >= T.far, '离人够远'); assert.ok(c.len - c.base >= T.longer, `多绕 ${(c.len - c.base).toFixed(1)} 米`); assert.ok(c.len <= c.base * T.ratio, `${(c.len / c.base).toFixed(2)} 倍`);
  const want = { 'right-front': 34, 'right-vault': 42, 'left-front': 36, 'left-vault': 37 }[`${spot}-${cut}`]; assert.ok(Math.abs(c.len - want) < 3.5, `新路 ${c.len.toFixed(1)} 米，说明里写的是 ${want} 米`);
});

test('断路不改动现场：算完以后三个碰撞盒还是原来的样子', () => {
  const { W, at, G } = RIGHT, d0 = pathLen(W.path(at.x, at.z)); W.choose('front', at.x, at.z); W.choose('vault', at.x, at.z);
  assert.deepEqual([W.bars.front.on, W.bars.vault.on, W.bars.window.on], [false, false, true]); assert.equal(pathLen(W.path(at.x, at.z)), d0); assert.equal(G.los(-4, -5.6, -4, -8.4, 0.1), false, '侧窗平时是关死的');
});
test('人站在断路线上：不砸他，换另一处', () => {
  const { W, G } = RIGHT, v = { x: 3, z: 6 }, c = W.choose('vault', v.x, v.z); assert.ok(W.gap('vault', v.x, v.z) < TUNE.far); assert.notEqual(c.cut, 'vault');
  const f = W.choose('front', 4, G.front.z + 0.5); assert.notEqual(f.cut, 'front');
});
test('两处都不合适就不断，但侧窗照开', () => { const { W } = RIGHT, c = W.choose('front', 4, -9); assert.equal(c.cut, null); assert.equal(c.guarded, 'front'); });
test('断圆门以后正门有人守：脚印绕开正门，走侧窗', () => {
  const { W, G, at } = RIGHT, B0 = W.bars, zf = G.front.z; B0.vault.on = true; B0.window.on = false; G.invalidate();
  const free = W.path(at.x, at.z), p = W.path(at.x, at.z, 'front'), w = W.exits.window; assert.ok(p, '走得到');
  const cross = (q) => { for (let i = 1; i < q.length; i++) if ((q[i - 1].z - zf) * (q[i].z - zf) <= 0 && q[i - 1].z !== q[i].z) return q[i - 1].x + ((zf - q[i - 1].z) / (q[i].z - q[i - 1].z)) * (q[i].x - q[i - 1].x); return null; };
  assert.ok(Math.abs(cross(p) - w.x) < 1, `从 x=${cross(p)?.toFixed(1)} 出去的`); assert.equal(B0.front.on, false, '只是当它堵着，并没有真关'); assert.ok(pathLen(free) <= pathLen(p) + 0.01);
  B0.vault.on = false; B0.window.on = true; G.invalidate();
});
test('卷闸落下、侧窗打开以后，保安从安保门追得到院子', () => {
  for (const { W, G } of [RIGHT, LEFT]) for (const cut of ['front', 'vault']) {
    const b = W.bars; b[cut].on = true; b.window.on = false; G.invalidate(); const f = G.distField(W.dock.x, W.dock.z, 0.42); assert.ok(G.dist(f, 13, 5) < 60, '保安走得到车尾'); assert.ok(G.dist(f, W.exits.window.in.x, W.exits.window.in.z) < 25);
    b[cut].on = false; b.window.on = true; G.invalidate();
  }
});
test('离脚印多远', () => { const p = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }]; assert.equal(offPath(p, 5, 3), 3); assert.equal(offPath(p, 14, 5), 4); assert.equal(offPath(p, -3, -4), 5); });

// ---------------------------------------------------------------- 下面不搭场景，只拿规则对象算账
const ui = () => ({ said: [], toast(t) { this.said.push(t); }, banner(t) { this.said.push(t); }, floatAt() {} });
function fake(o = {}) {
  const run = { seed: 5, cargo: [], overstay: 0, grabs: 0, bank: { trophy: { name: '行长的怀表' } }, stats: { hearts: 0, flash: 0, moveSpeed: 4 }, ...o.run }; prepareRun(run, false);
  const S = { run, time: run.time, alarm: false, phase: 'play', ui: ui(), haz: { flashes: 1 }, van: { value: 0, weight: 0, cap: 240 }, game: { timeScale: 1 }, player: { held: null } };
  const C = Object.assign(Object.create(Chase.prototype), { S, T: TUNE, rec: run.chase, phase: 'quiet', out: false, since: 0, slowT: 0, leaped: false, item: null, zoneT: 0 }); S.chase = C; return { S, C, run };
}
test('追人的保安：人还远就等，过了那一段或者慢过头就进门', () => {
  const { W, G, at } = RIGHT, b = W.bars; b.vault.on = true; b.window.on = false; G.invalidate(); const f = G.distField(G.X(13), G.Z(10), 0.42), way = W.path(at.x, at.z, 'front'), o = { vp: 3.2, vg: 4.6, lag: 0.8, end: pathLen(way) * 0.6 };
  const w = chaserDelay(G, way, f, o); assert.ok(w > 2 && w < 7, `等 ${w.toFixed(1)} 秒`); assert.ok(chaserDelay(G, way, f, { ...o, vp: 2.4 }) > w, '人走得慢就多等'); assert.equal(chaserDelay(G, way, f, { ...o, end: -1 }), -Infinity, '已经走过去了，马上进');
  b.vault.on = false; b.window.on = true; G.invalidate();
});
test('固定条件：100 秒、挣脱 3 次、1 颗闪光弹、失手保 60%，不动别人那份属性表', () => {
  const st = { hearts: 0, flash: 5, insure: 0.3, moveSpeed: 4 }, { run } = fake({ run: { stats: st } }); assert.deepEqual([run.time, run.stats.hearts, run.stats.flash, run.stats.insure], [100, 3, 1, 0.6]); assert.equal(st.hearts, 0); assert.equal(run.chase.took, false);
});
test('没给安排就按种子挑，四种都挑得到；给了就照办', () => {
  const seen = new Set(); for (let s = 1; s < 200; s++) { const { run } = fake({ run: { seed: s } }); seen.add(run.plan.cut + run.plan.spot); } assert.equal(seen.size, 4);
  assert.deepEqual(fake({ run: { plan: { cut: 'vault', spot: 'left' } } }).run.plan, { cut: 'vault', spot: 'left' });
});
test('加价：提前响铃的，等原来的钟走完才开始', () => {
  const { S, C } = fake(); S.time = 40; assert.equal(C.clock(1), false, '还没抱货，钟归正式版管'); C.phase = 'run'; S.alarm = true; assert.equal(C.greed(), 1);
  for (let i = 0; i < 39; i++) assert.equal(C.clock(1), true); assert.equal(C.greed(), 1, '还差一秒'); assert.equal(S.run.overstay, 0);
  C.clock(1.01); assert.equal(C.greed(), 1.2); assert.equal(S.ui.said.length, 1); for (let i = 0; i < 14; i++) C.clock(1); assert.ok(Math.abs(C.greed() - 1.3) < 1e-9); for (let i = 0; i < 200; i++) C.clock(1); assert.equal(C.greed(), 1.6, '封顶 60%'); assert.equal(S.ui.said.length, 1, '只提醒一次');
});
test('加价：静半秒里钟走完，也要等铃响', () => { const { S, C } = fake(); S.time = 0.2; C.phase = 'hush'; C.clock(0.3); assert.equal(S.time, 0); assert.equal(C.greed(), 1); assert.equal(S.run.overstay, 0); });
test('车满了：镇店货从最便宜的踢起，踢够就停', () => {
  const { S, C } = fake(); S.van.weight = 238; S.van.cap = 240; S.run.cargo = [{ type: 'gold', value: 900, weight: 12 }, { type: 'coin', value: 100, weight: 10 }, { type: 'cash', value: 30, weight: 1 }, { type: 'cash', value: 5, weight: 1 }];
  const r = C.room(10); assert.deepEqual(r.pick.map((c) => c.value), [5, 100]); assert.equal(r.lose, 105); assert.deepEqual(C.room(2), { pick: [], lose: 0 });
});
test('记账：扑上车', () => {
  const { S, C, run } = fake(); S.alarm = true; C.phase = 'run'; C.since = 9.96; const t = { type: 'trophy', trophy: true, value: 1500, weight: 9, quality: 0.8123 }; run.cargo = [t, { type: 'cash', value: 500, weight: 1 }]; C.loaded(t); C.since = 12.34; C.leaped = true; C.rec.near = 1.234; C.rec.took = true; C.t = 12.84; S.haz.flashes = 0; run.grabs = 1; C.settle(true);
  const { bellAt, took, clock, spot, ...r } = run.chase; assert.deepEqual(r, { cut: null, secs: 12.3, takeSecs: 12.8, loadSecs: 10, home: true, q: 0.812, shield: 0, flash: 1, grabs: 1, near: 1.2, close: false, how: 'leap', van: 2000, treasure: 1500 }); assert.equal(C.phase, 'gone');
});
test('记账：没碰镇店货，没响铃就从驾驶门开走', () => { const { C, run } = fake(); run.cargo = [{ type: 'cash', value: 500, weight: 1 }]; C.settle(true); assert.deepEqual([run.chase.secs, run.chase.how, run.chase.home, run.chase.near, run.chase.van, run.chase.took], [null, 'door', false, null, 500, false]); });
test('记账：失手；慢动作里收场也要把快慢还回去', () => { const { S, C, run } = fake(); S.alarm = true; C.slowT = 0.3; S.game.timeScale = TUNE.close.rate; C.settle(false); assert.equal(run.chase.how, 'busted'); assert.equal(S.game.timeScale, 1); });
