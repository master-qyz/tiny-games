// 断路追逐的规则测试（不开浏览器）：断路合不合规矩、四种追法各有多长、加价从哪一刻起算、记账对不对。
// 真人手感由 tools/bot-chase.mjs 在浏览器里量，这里只管算得出来的部分。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (/\.css(\?|$)/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) }); // 样式文件在 node 里当空模块
stubDom();
const [{ Grid }, { planLevel }, { FURN }, { chaseMap, CUTS, WINDOW }, { Ways, pathLen, offPath, chaserDelay }, { Chase, TUNE, prepareRun }, { Squad }] = await Promise.all(['heist/grid.js', 'heist/plan.js', 'heist/furn.js', 'trial/map.js', 'trial/route.js', 'trial/chase.js', 'trial/squad.js'].map((f) => import('../src/' + f)));

/** 场景里头几个模块一加载就画贴图：垫一个什么都能调、什么都能读的假 DOM */
function stubDom() {
  const P = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4) : typeof k === 'string' && /width|height|length|size/i.test(k) ? 1 : P()), set: () => true, apply: () => P(), construct: () => P() });
  globalThis.location ||= { search: '', hash: '', href: 'http://localhost/' }; // i18n.js 要看网址里的 ?lang=
  for (const k of ['document', 'window', 'navigator', 'localStorage', 'matchMedia', 'Image', 'FontFace']) if (!(k in globalThis)) Object.defineProperty(globalThis, k, { value: P(), configurable: true, writable: true });
}
/** 摆好家具的银行，和玩家抱起镇店货时站的地方（展台四面里离车最近、站得下人的一面） */
function bank(spot) {
  const map = chaseMap(spot), G = new Grid(map); planLevel(G, FURN); const W = new Ways(G, TUNE), t = map.loot.find((l) => l[0] === 'trophy'), X = G.X(t[1]), Z = G.Z(t[2]), n = G.nav(TUNE.carry), f = G.distField(W.dock.x, W.dock.z, TUNE.carry); let at = null, bd = 1e9;
  for (const [a, b] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) { const k = G.node(n, X + a, Z + b), x = G.nodeX(n, k), z = G.nodeZ(n, k), d = G.dist(f, x, z); if (Math.hypot(x - X, z - Z) < 1.75 && d < bd) { bd = d; at = { x, z }; } }
  return { G, W, at };
}
const RIGHT = bank('right'), LEFT = bank('left'), B = { right: RIGHT, left: LEFT };

for (const spot of ['right', 'left']) for (const cut of ['front', 'vault']) test(`断路：镇店货在${spot === 'right' ? '圆门正下' : '金库左后'}，断${CUTS[cut].name}`, () => {
  const { W, at } = B[spot], c = W.choose(cut, at.x, at.z), T = TUNE;
  assert.equal(c.cut, cut, `该断${CUTS[cut].name}，实际断了 ${c.cut}：${W.judge(cut, at.x, at.z).why}`); assert.equal(c.guarded, cut === 'front' ? 'window' : 'front', '守的是断了以后还开着的那个出口');
  assert.ok(W.gap(cut, at.x, at.z) >= T.far, '离人够远'); assert.ok(c.len - c.base >= T.longer, `多绕 ${(c.len - c.base).toFixed(1)} 米`); assert.ok(c.len <= c.base * T.ratio, `${(c.len / c.base).toFixed(2)} 倍`);
  const want = { 'right-front': 34, 'right-vault': 42, 'left-front': 36, 'left-vault': 37 }[`${spot}-${cut}`]; assert.ok(Math.abs(c.len - want) < 3.5, `新路 ${c.len.toFixed(1)} 米，说明里写的是 ${want} 米`);
});

test('断圆门：不管从展台哪一面抱起，新路都不超过 47 米（再长，走得慢的人 18 秒回不来）', () => {
  for (const spot of ['right', 'left']) { const { W, G } = B[spot], t = chaseMap(spot).loot.find((l) => l[0] === 'trophy'), X = G.X(t[1]), Z = G.Z(t[2]); let n = 0;
    for (const [a, b] of [[0, -1.2], [0, 1.2], [1.2, 0], [-1.2, 0]]) { if (!G.los(X + a, Z + b, X + a, Z + b + 0.001, 0.55)) continue; const c = W.choose('vault', X + a, Z + b); n++; assert.equal(c.cut, 'vault', `${spot} ${a},${b}`); assert.ok(c.len <= 47, `${spot} 站在 ${a},${b}：${c.len.toFixed(1)} 米`); } assert.ok(n >= 2); }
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

// ---------------------------------------------------------------- 扑车、掉成色、保安（不搭场景）
/** 站在车尾前 dz 米、手里抱着镇店货 */
function atTail(o = {}) {
  const { S, C } = fake(), item = { type: 'trophy', trophy: true, q: 1 }; Object.assign(S.player, { pos: { x: 4, y: 0, z: 1.2 }, held: { kind: 'art', item }, bag: [], grab: null, busy: null });
  S.van.at = { x: 4, rear: 0 }; S.input = { btn: () => ({ pressed: false, down: false }) }; S.interact = { active: null }; S.guards = { list: o.guards || [] }; S.grid = o.grid || { los: () => true };
  C.item = item; C.phase = 'run'; C.pre = 0; C.t = 9; C.squad = Object.assign(Object.create(Squad.prototype), { C, S, T: TUNE, nd: 99, down: 99 }); C.squad.nearest(); C.near = C.squad.nd; C._target(); return { S, C, item };
}
test('扑上车：身边 6 米内有保安，点一下就走；躺着的也算；一个都没有才要按住', () => {
  for (const [stun, dist, tap] of [[0, 4, true], [2, 4, true], [2, 7, false], [0, 7, false]]) { const { C } = atTail({ guards: [{ x: 4 + dist, z: 1.2, stun }] }); C._press(1 / 60); assert.equal(C.canLeap, true); assert.equal(C.tap, tap, `保安${stun ? '躺着' : '醒着'}，${dist} 米`); }
  const { C } = atTail(); C._press(1 / 60); assert.equal(C.tap, false);
});
test('扑上车：隔着墙、隔着卷闸的保安，不算差一点；躺着的也不算', () => {
  for (const [los, stun, close] of [[true, 0, true], [false, 0, false], [true, 2, false]]) {
    const { S, C } = atTail({ guards: [{ x: 4, z: 3, stun, state: 'chase' }], grid: { los: () => los } }); S.cancelBusy = () => {}; S.run.cargo = []; C._board = () => {}; C.stage = { leap() {} }; C.leap(); assert.equal(C.phase, 'leap'); assert.equal(!!C.rec.close, close, `看得见 ${los}，躺着 ${!!stun}`); assert.equal(S.game.timeScale, close ? TUNE.close.rate : 1);
  }
});
test('扑上车的提示：没抱镇店货、身上有货，不写“已装 $0”', () => {
  const { S, C } = atTail(); C.canLeap = true; const t = C.leapT; t.ready(t); assert.equal(t.sub, '抱着镇店货一起走'); S.player.held = null; S.player.bag = [{ type: 'cash' }]; t.ready(t); assert.equal(t.sub, '身上的货一起走');
  S.player.bag = []; t.ready(t); assert.equal(t.sub, '车厢还是空的'); S.run.cargo = [{ value: 5 }]; S.van.value = 5000; t.ready(t); assert.match(t.sub, /^已装 \$/);
});
test('成色：抱起后要掉头，铃响两秒内急转不掉；卷闸刚砸下来撞上去不掉；过了就照掉', () => {
  const { C } = atTail(); C.ways = { gap: () => 0.3 }; C.cut = 'vault'; C.slamT = 0.58;
  C.t = 0.2; assert.equal(C.spare(), true, '静半秒里'); C.t = 2.4; assert.equal(C.spare(), true); assert.equal(C.spare('磕到了'), true); C.t = 2.7; assert.equal(C.spare(), false); assert.equal(C.spare('磕到了'), false);
  C.t = 1; C.ways.gap = () => 3; assert.equal(C.spare('磕到了'), false, '撞的是别处的墙'); C.item = null; assert.equal(C.spare(), false, '抱的不是镇店货');
});
/** 断了圆门的现场，和一个派好人的 Squad */
function vaultCut(fn) {
  const { W, G, at } = RIGHT; W.bars.vault.on = true; W.bars.window.on = false; G.invalidate();
  try {
    const { S, C } = fake(), said = []; S.grid = G; S.player = { pos: { x: at.x, z: at.z }, st: { moveSpeed: 4 }, speedMult: () => 0.8, speed: 3.2 }; S.level = { entries: [{ x: 16, z: 5, in: { x: 13, z: 5 }, s: 1 }] }; S.ui.floatAt = (_p, _c, t) => said.push(t); S.guards = { wave: 1, waveT: 12, base: 4.8, queue: [], list: [] };
    C.ways = W; C.bars = W.bars; C.cut = 'vault'; C.guarded = 'front'; C.route = W.path(at.x, at.z, 'front'); C._way = () => W.path(S.player.pos.x, S.player.pos.z, 'front'); const Q = new Squad(C); C.squad = Q; Q.assign('front'); fn({ S, C, Q, G, W, at, said });
  } finally { W.bars.vault.on = false; W.bars.window.on = true; G.invalidate(); }
}
test('断圆门：追人的一响铃就进门，先去卷闸外头砸；人快绕出来了，他才离开去追', () => vaultCut(({ S, C, Q, G, W }) => {
  const q = S.guards.queue.find((x) => x.first); assert.ok(q.t <= 0.5, `${q.t} 秒进门`); const k = q.knock; assert.ok(k.z < W.bars.vault.z0 && k.z > W.bars.vault.z0 - 1, '贴着闸外面'); assert.ok(isFinite(G.dist(G.distField(13, 5, 0.42), k.x, k.z)), '走得到');
  Q.tick(0.1); assert.ok(q.t <= 0.5, '他进门之前不改时间'); const g = { x: k.x, z: k.z, state: 'knock', stun: 0 }; S.guards.queue = []; S.guards.list.push(g); Q.entered(g, q); assert.equal(g.knock, k);
  for (let i = 0; i < 8; i++) Q.tick(0.25); assert.ok(g.knock, '人还在金库里，他接着砸'); assert.equal(g.state, 'knock');
  const p = C.route, far = p.find((v) => v.z < 5); S.player.pos = { x: far.x, z: far.z }; Q.tick(0.3); assert.equal(g.knock, null, '人已经绕到走廊里了'); assert.equal(g.state, 'chase'); assert.equal(Q.late, null);
}));
test('断圆门：人一直躲着不出来，他砸到点也会绕过去', () => vaultCut(({ S, Q }) => { const q = S.guards.queue.find((x) => x.first), g = { x: q.knock.x, z: q.knock.z, state: 'knock', stun: 0 }; S.guards.queue = []; S.guards.list.push(g); Q.entered(g, q); S.player.speedMult = () => 0.05; let t = 0; while (g.knock && t < 20) { Q.tick(0.25); t += 0.25; } assert.ok(t <= TUNE.chaser.knock + 0.5, `${t} 秒`); }));
test('撞闸的保安：贴着门镜头看不见他，所以每轮都要退开一米以上；不能冲进闸里，也不能把自己关在里面', () => vaultCut(({ S, C, Q, W }) => {
  const q = S.guards.queue.find((x) => x.first), k = q.knock, b = W.bars.vault, bangs = []; assert.ok(k.back > 1, `能退 ${k.back} 米`); S.audio = { play: (n) => n === 'doorbang' && bangs.push(1) }; S.engine = { shake() {} }; S.fx = { emit() {} };
  const g = { x: k.x, z: k.z - 0.2, vx: 0, vz: 0, yaw: 0, state: 'chase', stun: 0, speed: 1, cool: 0, t: 0 }; Q.entered(g, q); let lo = 9, hi = -9;
  for (let i = 0; i < 60 * 6; i++) { assert.ok(Q.drive(g, 1 / 60, 9), '这几秒都归这里管'); assert.equal(g.state, 'knock'); if (i > 30) { lo = Math.min(lo, g.z); hi = Math.max(hi, g.z); } }
  assert.ok(hi <= b.z0 - 0.36, `最近到 ${hi.toFixed(2)}，闸在 ${b.z0}`); assert.ok(hi - lo > 1, `来回 ${(hi - lo).toFixed(2)} 米`); assert.ok(bangs.length >= 4 && bangs.length <= 6, `六秒响 ${bangs.length} 声`);
  g.state = 'stun'; assert.equal(Q.drive(g, 1 / 60, 9), null, '被闪晕了就走平常那一套');
}));
test('起手和收势时滑进卷闸的保安，会被推回原来那一边', () => vaultCut(({ Q, W }) => { const b = W.bars.vault; for (const [z, side] of [[b.z0 + 0.05, -1], [b.z1 - 0.05, 1]]) { const g = { x: 3, z, state: 'recover' }; Q.drive(g, 1 / 60, 5); assert.ok(side < 0 ? g.z <= b.z0 - 0.3 : g.z >= b.z1 + 0.3, `z ${z} → ${g.z}`); } }));
test('钟先走完才抱：在场的保安一齐愣住，躺着的、正进门的不管', () => vaultCut(({ S, Q, said }) => { S.guards.list = [{ state: 'chase', stun: 0 }, { state: 'windup', stun: 0 }, { state: 'stun', stun: 2 }, { state: 'enter', stun: 0 }]; said.length = 0; Q.startle(); assert.deepEqual(S.guards.list.map((g) => g.state), ['alert', 'alert', 'stun', 'enter']); assert.ok(Math.abs(0.55 - S.guards.list[0].t - TUNE.startle) < 1e-9, 'alert 站满 0.55 秒才追，见 guards.js'); assert.equal(said.length, 2); }));
test('守正门的：人从侧窗出去以后愣多久，跟着人的脚程走，但有上下限', () => vaultCut(({ S, Q }) => { const k = TUNE.post.wake.front, w = (z, speed) => { S.player.pos = { x: -4, z }; S.player.speed = speed; return Q._wake('front'); }; const fast = w(-8, 3.4), slow = w(-8, 2.4); assert.ok(slow > fast, `慢 ${slow.toFixed(2)}，快 ${fast.toFixed(2)}`); for (const v of [fast, slow, w(-8, 0.1), w(-10, 9)]) assert.ok(v >= k.min && v <= k.max); assert.equal(Q._wake('window'), 0); }));
