// 断路追逐的规则测试（不开浏览器）：断路合不合规矩、四种追法各有多长、扑车和掉成色的分寸、保安怎么派、记账对不对。
// 真人手感由 tools/bot-chase.mjs 在浏览器里量，这里只管算得出来的部分。用的是成品里的储蓄银行（镇店货在二号库 = 圆门正下，在一号库 = 金库左后），另外拿现编的小图试竖墙和单扇窗。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (/\.css(\?|$)/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) }); // 样式文件在 node 里当空模块
stubDom();
const [{ Grid }, { planLevel }, { FURN }, { MAPS, fillMap }, { Ways, pathLen, offPath, chaserDelay }, { default: Chase }, { Squad }, { CHASE: TUNE }, { Mult }, { build, compose }, { puddlesOf }] = await Promise.all(['heist/grid.js', 'heist/plan.js', 'heist/furn.js', 'data/maps/index.js', 'heist/chase/route.js', 'heist/chase/index.js', 'heist/chase/squad.js', 'data/tune/chase.js', 'core/mult.js', 'game/deal.js', 'heist/puddles.js'].map((f) => import('../src/' + f)));

/** 场景里头几个模块一加载就画贴图：垫一个什么都能调、什么都能读的假 DOM */
function stubDom() {
  const P = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4) : typeof k === 'string' && /width|height|length|size/i.test(k) ? 1 : P()), set: () => true, apply: () => P(), construct: () => P() });
  globalThis.Node ||= class {}; globalThis.location ||= { search: '?lang=zh', hash: '', href: 'http://localhost/' }; // i18n.js 要看网址里的 ?lang=
  for (const k of ['document', 'window', 'navigator', 'localStorage', 'matchMedia', 'Image', 'FontFace']) if (!(k in globalThis)) Object.defineProperty(globalThis, k, { value: P(), configurable: true, writable: true });
}
/** 一家今晚的图，镇店货指定放在哪间；发不进去就报错 */
const night = (id, room) => { const hand = build(id, { seed: 5, plan: { jackAt: room } }); assert.equal(hand.trophyRoom, room, `${id} 镇店货放不进 ${room}`); return compose(MAPS[id], hand); };
const MAP = { right: night('savings', 'C'), left: night('savings', 'B') }, NAME = { front: '正门', round: '圆门' };
/** 摆好家具的银行，和玩家抱起镇店货时站的地方（展台四面里离车最近、站得下人的一面） */
function bank(spot, map = MAP[spot]) {
  const G = new Grid(map); planLevel(G, FURN); const W = new Ways(G, TUNE, map), t = map.loot.find((l) => l[0] === 'trophy'), X = G.X(t[1]), Z = G.Z(t[2]), n = G.nav(TUNE.carry), f = G.distField(W.dock.x, W.dock.z, TUNE.carry); let at = null, bd = 1e9;
  for (const [a, b] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) { const k = G.node(n, X + a, Z + b), x = G.nodeX(n, k), z = G.nodeZ(n, k), d = G.dist(f, x, z); if (Math.hypot(x - X, z - Z) < 1.75 && d < bd) { bd = d; at = { x, z }; } }
  return { G, W, at };
}
const RIGHT = bank('right'), LEFT = bank('left'), B = { right: RIGHT, left: LEFT };

for (const spot of ['right', 'left']) for (const cut of ['front', 'round']) test(`断路：镇店货在${spot === 'right' ? '圆门正下' : '金库左后'}，断${NAME[cut]}`, () => {
  const { W, at } = B[spot], c = W.choose([cut], at.x, at.z), T = TUNE;
  assert.equal(c.cut, cut, `该断${NAME[cut]}，实际断了 ${c.cut}：${W.judge(cut, at.x, at.z).why}`); assert.equal(c.guard, cut === 'round' && spot === 'left' ? 'front' : 'window', '守的是断了以后还开着的出口；守正门会让人绕过头的，改守侧窗'); assert.deepEqual(c.open, ['window']);
  assert.ok(W.gap(cut, at.x, at.z) >= T.far, '离人够远'); assert.ok(c.bite >= T.bite, `真挡住 ${c.bite.toFixed(1)} 米`); assert.ok(c.len - c.base >= T.longer, `多绕 ${(c.len - c.base).toFixed(1)} 米`); assert.ok(c.len <= c.base * T.ratio, `${(c.len / c.base).toFixed(2)} 倍`);
  const want = { 'right-front': 31, 'right-round': 32, 'left-front': 38, 'left-round': 45 }[`${spot}-${cut}`]; assert.ok(Math.abs(c.len - want) < 3.5, `新路 ${c.len.toFixed(1)} 米，体检时量的是 ${want} 米`);
});

/** 站在展台哪几面抱得起来：[x, z]，四面里站得下人的 */
const sides = ({ G }, map) => { const t = map.loot.find((l) => l[0] === 'trophy'), X = G.X(t[1]), Z = G.Z(t[2]); return [[0, -1.2], [0, 1.2], [1.2, 0], [-1.2, 0]].filter(([a, b]) => G.los(X + a, Z + b, X + a, Z + b + 0.001, 0.55)).map(([a, b]) => [X + a, Z + b]); };
test('五家有断路的，镇店货在哪间、从展台哪一面抱、上回断过哪里，都断得成，也都绕得回来；信用社不断', () => {
  for (const id of ['savings', 'jewel', 'central', 'museum', 'reserve']) for (const r of MAPS[id].rooms.filter((q) => q.jack)) {
    const map = night(id, r.id), b = bank('', map), ids = map.cuts.map((c) => c.id), at = sides(b, map); assert.ok(at.length >= 2, `${id} ${r.id} 展台边站不下人`);
    for (const [x, z] of at) for (let k = 0; k < ids.length; k++) { const c = b.W.choose([...ids.slice(k), ...ids.slice(0, k)], x, z), who = `${id} ${r.id} 站在 ${x.toFixed(1)},${z.toFixed(1)} 从 ${ids[k]} 试起`; assert.ok(c.cut, `${who}：不断`); assert.ok(c.guard, `${who}：没人守`); assert.ok(c.len <= (id === 'savings' ? 47 : 81), `${who}：${c.cut} 要跑 ${c.len.toFixed(0)} 米`); }
  }
  assert.deepEqual(MAPS.corner.cuts, []);
});

test('断路不改动现场：算完以后三个碰撞盒和寻路网还是原来的样子', () => {
  const { W, at, G } = RIGHT, d0 = pathLen(W.path(at.x, at.z)); W.choose(['front', 'round'], at.x, at.z); W.pick(['round', 'front'], at.x, at.z);
  assert.deepEqual([W.bars.front.on, W.bars.round.on, W.bars.window.on], [false, false, true]); assert.equal(pathLen(W.path(at.x, at.z)), d0); assert.equal(G.los(-4, -5.6, -4, -8.4, 0.1), false, '侧窗平时是关死的');
});
test('人站在断路线上：不砸他，换另一处', () => {
  const { W, G } = RIGHT, v = { x: 3, z: 6 }, c = W.choose(['round', 'front'], v.x, v.z); assert.ok(W.gap('round', v.x, v.z) < TUNE.far); assert.notEqual(c.cut, 'round');
  const f = W.choose(['front', 'round'], 4, G.front.z + 0.5); assert.notEqual(f.cut, 'front');
});
test('两处都不合适就不断：没有口要守，窗也不弹开', () => { const c = RIGHT.W.choose(['front', 'round'], 4, -9); assert.deepEqual([c.cut, c.guard, c.open], [null, null, []]); });
test('按牌的次序试，进场时最多挑出两处；今晚不断路就一处也没有', () => { const { W, at } = RIGHT; assert.deepEqual(W.pick(['round', 'front'], at.x, at.z), ['round', 'front']); assert.deepEqual(W.pick(['front', 'round'], at.x, at.z, 1), ['front']); assert.deepEqual(W.pick([], at.x, at.z), []); });
test('断圆门以后正门有人守：脚印绕开正门，走侧窗', () => {
  const { W, G, at } = RIGHT, B0 = W.bars, zf = G.front.z; W.set('round', false); W.set('window', true); G.invalidate();
  const free = W.path(at.x, at.z), p = W.path(at.x, at.z, { shut: 'front' }), w = W.exits.window; assert.ok(p, '走得到');
  const cross = (q) => { for (let i = 1; i < q.length; i++) if ((q[i - 1].z - zf) * (q[i].z - zf) <= 0 && q[i - 1].z !== q[i].z) return q[i - 1].x + ((zf - q[i - 1].z) / (q[i].z - q[i - 1].z)) * (q[i].x - q[i - 1].x); return null; };
  assert.ok(Math.abs(cross(p) - w.x) < 1, `从 x=${cross(p)?.toFixed(1)} 出去的`); assert.equal(B0.front.on, false, '只是当它堵着，并没有真关'); assert.ok(pathLen(free) <= pathLen(p) + 0.01);
  W.set('round', true); W.set('window', false); G.invalidate();
});
test('卷闸落下、侧窗打开以后，保安从安保门追得到院子', () => {
  for (const { W, G } of [RIGHT, LEFT]) for (const cut of ['front', 'round']) {
    W.set(cut, false); W.set('window', true); G.invalidate(); const f = G.distField(W.dock.x, W.dock.z, 0.42); assert.ok(G.dist(f, 13, 5) < 60, '保安走得到车尾'); assert.ok(G.dist(f, W.exits.window.in.x, W.exits.window.in.z) < 25);
    W.set(cut, true); W.set('window', false); G.invalidate();
  }
});
test('卷闸上砸开一个洞：洞对着人，走得过去，两边还堵着；窄的闸整道都开', () => {
  const { G, W, at } = bank('right'), b = W.bars.round, lo = b.x0, hi = b.x1; W.set('round', false); G.invalidate(); const m = W.reopen('round', 1.8, hi + 3, b.z0); G.invalidate(); assert.ok(m.x > (lo + hi) / 2 && m.x <= hi - 0.89, `洞心 ${m.x}`);
  assert.ok(pathLen(W.path(at.x, at.z)) < 40, '又能走原路了'); assert.equal(G.los(m.x, b.z0 - 1, m.x, b.z1 + 1, 0.4), true); assert.equal(G.los(lo + 0.2, b.z0 - 0.5, lo + 0.2, b.z1 + 0.5, 0.05), false);
  const H = bank('right'); H.W.set('round', false); H.W.reopen('round', 99, 0, 0); H.G.invalidate(); assert.equal(H.W.bars.round.x1 - H.W.bars.round.x0, 0, '洞比闸宽，就没有闸了');
});
test('竖墙上的口、一扇窗都没有的图、没写名字的窗，都认得', () => {
  const { G } = bank('right'), side = new Ways(G, TUNE, fillMap('x', { rooms: [], cuts: [{ id: 'side', name: ['边门', 'Side door'], at: [11, 6], n: 2, dir: 'v' }] })), e = side.exits.side; assert.equal(e.dir, 'v'); assert.deepEqual([Math.abs(e.nx), e.nz], [1, 0]); assert.ok(side.bars.side.z1 - side.bars.side.z0 > 3 && side.bars.side.x1 - side.bars.side.x0 < 1);
  assert.ok(side.exits.front.out, '没写断路的图也登记正门'); assert.deepEqual(side.exits.side.guards, ['front']); assert.deepEqual(side.wins, []); assert.equal(side.exits.front.name.length, 2);
  for (const id in RIGHT.W.exits) assert.ok(RIGHT.W.exits[id].name.every((s) => typeof s === 'string' && s), id);
});
test('正门、车尾六家都认得', () => { for (const id of ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve']) { const G = new Grid(MAPS[id]); planLevel(G, FURN); const W = new Ways(G, TUNE, MAPS[id]), t = MAPS[id].loot.find((l) => l[0] === 'trophy'); assert.ok(W.dock && W.outs.includes('front'), id); if (t && !MAPS[id].gate) assert.ok(W.outside(W.dock.x, W.dock.z), id); } });
test('离脚印多远', () => { const p = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }]; assert.equal(offPath(p, 5, 3), 3); assert.equal(offPath(p, 14, 5), 4); assert.equal(offPath(p, -3, -4), 5); });

// ---------------------------------------------------------------- 下面不搭场景，只拿规则对象算账
const mute = () => new Proxy({}, { get: () => () => {} }); // 画面那一头：叫什么都不响
function fake(o = {}) {
  const run = { seed: 5, cargo: [], grabs: 0, place: { id: 'savings' }, plan: {}, hand: { trophyRoom: null }, stats: { waveGap: 1 }, chase: { cut: null, spot: null, took: false, clock: false, bellAt: null, secs: null, takeSecs: null, loadSecs: null, home: false, q: null, shield: 0, flash: 0, grabs: 0, near: null, close: false, how: null, van: 0, treasure: 0 }, ...o.run }, said = [];
  const S = { run, time: 40, t: 0, alarm: false, phase: 'play', ui: { floatAt: (_p, _c, t) => said.push(t) }, floatP: (t) => said.push(t), van: { value: 0, reprice(c, v) { c.value = v; } }, game: { timeScale: 1 }, mult: new Mult(), hud: { flash() {}, radio: (t) => said.push(t) }, hitStop() {}, items: { loose: [] }, heavy: { list: [], letGo() { this.list.forEach((p) => { p.held = false; }); } }, player: { held: null } };
  const C = Object.assign(Object.create(Chase.prototype), { S, T: TUNE, rec: run.chase, stage: mute(), phase: 'quiet', opt: {}, order: [], since: 0, slowT: 0, wait: TUNE.hush, asked: false, leaped: false, item: null, home: false, hold: false, zoneT: 0, t: 0, step: 9, clockT: 0, shieldLeft: 1 }); return { S, C, run, said };
}
test('追人的保安：人还远就等，过了那一段或者慢过头就进门', () => {
  const { W, G, at } = RIGHT; W.set('round', false); W.set('window', true); G.invalidate(); const f = G.distField(G.X(13), G.Z(10), 0.42), way = W.path(at.x, at.z, { shut: 'front' }), o = { vp: 3.2, vg: 4.6, lag: 0.8, end: pathLen(way) * 0.6 };
  const w = chaserDelay(G, way, f, o); assert.ok(w > 2 && w < 7, `等 ${w.toFixed(1)} 秒`); assert.ok(chaserDelay(G, way, f, { ...o, vp: 2.4 }) > w, '人走得慢就多等'); assert.equal(chaserDelay(G, way, f, { ...o, end: -1 }), -Infinity, '已经走过去了，马上进');
  W.set('round', true); W.set('window', false); G.invalidate();
});
test('静半秒里钟正好走完：让抱货那一声盖过去；垫子拖住的、自己的铃，不拦', () => {
  const { C } = fake(); assert.equal(C.ring('clock'), false, '还没拿货，铃归钟管'); C.phase = 'hush'; assert.equal(C.ring('noise'), false); assert.equal(C.ring('clock'), true); assert.equal(C.wait, 0, '马上轮到抱货那一声'); C.asked = true; assert.equal(C.ring('clock'), false);
  const q = fake().C; q.phase = 'hush'; q.t = 0.1; assert.equal(q.delay(4), true); assert.equal(q.wait, TUNE.hush + 4); assert.equal(q.ring('clock'), false, '拖着的时候钟走完就响'); q.phase = 'run'; assert.equal(q.delay(4), false);
});
test('记账：扑上车', () => {
  const { S, C, run } = fake({ run: { hand: { trophyRoom: 'vault' } } }); S.alarm = true; C.phase = 'run'; C.item = { type: 'trophy' }; C.since = 9.96; const t = { type: 'trophy', trophy: true, item: C.item, value: 1500, quality: 0.8123 }; run.cargo = [t, { type: 'cash', value: 500 }]; S.van.value = 2000; C._loaded(t); assert.equal(C.home, true);
  C.since = 12.34; C.leaped = true; C.rec.near = 1.234; C.rec.took = true; C.t = 12.84; run.grabs = 1; C.leave(true);
  const { bellAt, took, clock, ...r } = run.chase; assert.deepEqual(r, { cut: null, spot: 'vault', secs: 12.3, takeSecs: 12.8, loadSecs: 10, home: true, q: 0.812, shield: 0, flash: 0, grabs: 1, near: 1.2, close: false, how: 'leap', van: 2000, treasure: 1500 }); assert.equal(C.phase, 'gone');
});
test('记账：没碰镇店货，没响铃就从驾驶门开走', () => { const { C, S, run } = fake(); S.van.value = 500; C.leave(true); assert.deepEqual([run.chase.secs, run.chase.how, run.chase.home, run.chase.near, run.chase.van, run.chase.took], [null, 'door', false, null, 500, false]); });
test('记账：失手；慢动作里收场也要把快慢还回去', () => { const { S, C, run } = fake(); S.alarm = true; C.slowT = 0.3; S.game.timeScale = TUNE.close.rate; C.leave(false); assert.equal(run.chase.how, 'busted'); assert.equal(S.game.timeScale, 1); });

// ---------------------------------------------------------------- 扑车、掉成色、挡一下（不搭场景）
/** 站在车尾前 1.2 米、手里抱着镇店货 */
function atTail(o = {}) {
  const f = fake(), { S, C } = f, item = { type: 'trophy', trophy: true, q: 1, m: {} }; Object.assign(S.player, { pos: { x: 4, y: 0, z: 1.2 }, held: { kind: 'art', item }, bag: [], grab: null, busy: null, inv: 0 });
  S.van.at = { x: 4, rear: 0 }; S.input = { btn: () => ({ pressed: false, down: false }) }; S.interact = { active: null }; S.guards = { list: o.guards || [], downs: [], down(g, secs) { this.downs.push([g, secs]); } }; S.grid = o.grid || { los: () => true };
  C.item = item; C.phase = 'run'; C.pre = 0; C.t = 9; C.squad = Object.assign(Object.create(Squad.prototype), { C, S, T: TUNE, nd: 99, down: 99 }); C.squad.nearest(); C.near = C.squad.nd; C._leapTarget(); return { ...f, item };
}
test('扑上车：身边 6 米内有保安，点一下就走；躺着的也算；一个都没有才要按住', () => {
  for (const [stun, dist, tap] of [[0, 4, true], [2, 4, true], [2, 7, false], [0, 7, false]]) { const { C } = atTail({ guards: [{ x: 4 + dist, z: 1.2, stun }] }); C._press(1 / 60); assert.equal(C.canLeap, true); assert.equal(C.tap, tap, `保安${stun ? '躺着' : '醒着'}，${dist} 米`); }
  const { C } = atTail(); C._press(1 / 60); assert.equal(C.tap, false);
});
test('扑上车：隔着墙的保安、躺着的、狗、另外叫来的，都不算差一点；算的话镇店货多值 5%', () => {
  for (const [los, g, close] of [[true, {}, true], [false, {}, false], [true, { stun: 2 }, false], [true, { kind: 'dog' }, false], [true, { extra: true }, false]]) {
    const { S, C, item } = atTail({ guards: [{ x: 4, z: 3, stun: 0, kind: 'guard', state: 'chase', ...g }], grid: { los: () => los } }); S.cancelBusy = () => {}; const box = { type: 'trophy', trophy: true, item, value: 1000, m: item.m }; S.carry = { boardAll: () => S.run.cargo.push(box) }; C.leap();
    assert.equal(C.phase, 'leap'); assert.equal(!!C.rec.close, close, JSON.stringify([los, g])); assert.equal(S.game.timeScale, close ? TUNE.close.rate : 1); assert.equal(Math.round(box.value), close ? 1050 : 1000);
  }
});
test('扑上车的提示：没抱镇店货、身上有货，不写“已装 $0”', () => {
  const { S, C } = atTail(); C.canLeap = true; const t = C.leapT; t.ready(t); assert.equal(t.sub, '抱着镇店货一起走'); S.player.held = null; S.player.bag = [{ type: 'cash' }]; t.ready(t); assert.equal(t.sub, '身上的货一起走');
  S.player.bag = []; t.ready(t); assert.equal(t.sub, '车厢还是空的'); S.run.cargo = [{ value: 5 }]; S.van.value = 5000; t.ready(t); assert.match(t.sub, /^已装 \$/);
});
test('扑车的键：地上有能捡的让着它，“手里占着”的灰提示让开；提前按的那一下也算', () => {
  const { C } = atTail({ guards: [{ x: 5, z: 1.2, stun: 0 }] }); C._press(1 / 60); const pick = { rd: 1 }, gray = { rd: 2, dim: true, busy: true }; assert.equal(C.prefer(pick), pick); assert.equal(C.prefer(gray), C.leapT); let n = 0; C.leap = () => n++; C.pre = 0.1; assert.equal(C.prefer(null), null); assert.equal(n, 1);
});
test('成色：抱起后要掉头，铃响两秒内急转不掉；卷闸刚砸下来撞上去不掉；过了就照掉', () => {
  const { C, item } = atTail(), h = (label) => C.hurt(0.1, label, C.item); C.ways = { gap: () => 0.3 }; C.cut = 'round'; C.slamT = 0.58;
  C.t = 0.2; assert.equal(h(), 0, '静半秒里'); C.t = 2.4; assert.equal(h(), 0); assert.equal(h('磕到了'), 0); C.t = 2.7; assert.equal(h(), undefined); assert.equal(h('磕到了'), undefined);
  C.t = 1; C.ways.gap = () => 3; assert.equal(h('磕到了'), undefined, '撞的是别处的墙'); assert.equal(C.hurt(0.1, '', { type: 'painting' }), undefined, '抱的不是镇店货'); assert.equal(item.q, 1);
});
test('货替你挡一下：一单一次，少值两成，保安躺三秒；狗咬的不挡，空着手的不挡；别的插件可以自己处理', () => {
  const { S, C, item } = atTail(), g = { x: 4, z: 2, kind: 'guard' }; assert.equal(C.caught({ kind: 'dog' }), false); assert.equal(C.caught(g), true); assert.ok(Math.abs(item.q - 0.8) < 1e-9); assert.deepEqual(S.guards.downs, [[g, TUNE.shield.stun]]); assert.ok(S.player.inv >= TUNE.shield.inv); assert.equal(C.rec.shield, 1); assert.equal(C.caught(g), false, '第二下就真被抓了');
  const b = atTail(); b.S.player.held = null; assert.equal(b.C.caught(g), false); const c = atTail(); let hit = null; c.C.opt = { onHit: (q) => { hit = q; return true; } }; assert.equal(c.C.caught(g), true); assert.equal(hit, g); assert.equal(c.item.q, 1, '不动成色'); assert.equal(c.C.shieldLeft, 1);
});
test('抱着画被扑也挡，和镇店货共用一单一次；推着的、另外叫来的狗不算', () => {
  const g = { x: 4, z: 2, kind: 'guard' }, { S, C, item } = atTail(), art = { type: 'painting', q: 1, m: {} }; S.player.held = { kind: 'art', item: art }; assert.equal(C.caught(g), true); assert.ok(Math.abs(art.q - 0.8) < 1e-9); assert.equal(item.q, 1); assert.equal(C.rec.shield, 1); S.player.held = { kind: 'art', item }; assert.equal(C.caught(g), false, '画用掉了，镇店货就没有了'); assert.equal(item.q, 1);
  const b = atTail(); b.S.player.held = { kind: 'push', p: { it: b.item }, item: b.item }; assert.equal(b.C.caught(g), false); assert.equal(b.C.shieldLeft, 1);
});
test('镇店货在手推车上被扑：侧面、慢着的时候货挡一下，和抱着共用一次；推着正面撞上去的不挡，留给地牛撞开', () => {
  const g = { x: 4, z: 2, kind: 'guard' }, cart = (o) => { const f = atTail(); f.S.player.held = { kind: 'cart', item: f.item, v: 3, yaw: 0, ...o }; return f; }; // 人在 (4, 1.2)，保安在他身后 +z 那头，车头朝 yaw
  const a = cart(); assert.equal(a.C.caught(g), false, '正面、够快'); assert.equal(a.C.shieldLeft, 1); assert.equal(a.item.q, 1);
  const b = cart({ yaw: Math.PI }); assert.equal(b.C.caught(g), true); assert.ok(Math.abs(b.item.q - 0.8) < 1e-9); b.S.player.held = { kind: 'art', item: b.item }; assert.equal(b.C.caught(g), false, '推着挡过了，抱回手里就没有了'); assert.ok(Math.abs(b.item.q - 0.8) < 1e-9);
  assert.equal(cart({ v: 0.5 }).C.caught(g), true, '正面可是没推动，撞不开');
});
test('推车压在卷闸线上：等它过去，最多等一秒；到点还没走就挤到一边，松手', () => roundCut(({ S, C, Q, W }) => {
  const b = W.bars.round, E = W.exits.round, p = { x: E.x, z: b.z1 - 0.1, r: 0.62, vx: 0, vz: -1, held: true, loaded: false }; S.heavy.list = [p]; S.people = { list: [] }; assert.equal(Q.jammed('round'), true); assert.equal(Q.jammed('front'), false); let slams = 0; C.step = 0; C.cutT = 0; C.plan = { cut: 'round', open: [] }; C._slam = () => { slams++; };
  for (let i = 0; i < 30; i++) C._beats(1 / 60); assert.equal(slams, 0, '半秒了还在等'); p.z = b.z1 + 2; C._beats(1 / 60); assert.equal(slams, 1); assert.ok(C.cutT < 0.2, '后面几拍从落闸那一刻重新数'); p.z = b.z1 - 0.1; C.step = 0; C.cutT = 0; for (let i = 0; i < 70; i++) C._beats(1 / 60); assert.equal(slams, 2, '一直不走，一秒后照砸');
  Q.clear('round'); assert.equal(p.held, false); assert.ok(Math.abs(p.z - (b.z0 + b.z1) / 2) >= 0.9, `挪到 ${p.z}`); assert.equal(p.vz, 0); p.held = false; p.z = b.z1 - 0.1; assert.equal(Q.jammed('round'), false, '停死的不等，直接挤开');
}));
test('断路要不要给停着的大件留路：推动过的留，没碰过的不留，装上车的不留', () => {
  const { S, C } = fake(), p = { x: 3, z: 9, r: 0.55, it: null, vx: 0, vz: 0 }; S.heavy.list = [p]; assert.deepEqual(C._parked(), []); p.it = { type: 'relic' }; assert.deepEqual(C._parked(), [{ x: 3, z: 9, r: 0.82 }]); p.loaded = true; assert.deepEqual(C._parked(), []);
});
test('每一处都会把停着的大件关在里头：普通货不管它，照样断；老物件、大活那件不行；普通货压在闸线上也不行', () => {
  const { W, at } = RIGHT, { S, C } = fake(), b = W.bars.front, put = (type, x, z) => { S.heavy.list = [{ x, z, r: 0.55, it: { type }, vx: 0, vz: 0 }]; }; C.ways = W; C.order = ['front']; C.wide = TUNE.carry; C.push = false; S.player.pos = { x: at.x, z: at.z }; assert.equal(C._choose().cut, 'front');
  for (const [type, cut] of [['safe', 'front'], ['art', 'front'], ['relic', null], ['part', null]]) { put(type, at.x, at.z); assert.equal(C._choose().cut, cut, type); } put('safe', (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); assert.equal(C._choose().cut, null, '压在闸线上');
});
test('推着大件到了弹开的侧窗：过不去，说一句，隔两秒半才说第二句', () => {
  const { W } = bank('right'), { S, C, said } = fake(), e = W.exits.window; C.ways = W; C.exits = W.exits; C.sillT = 0; S.audio = { play() {} }; const p = { x: e.x, z: e.z + 0.4, r: 0.62, vx: 0, vz: -2 }; S.heavy.list = [p]; S.player.held = { kind: 'push', p, v: 2 }; C._sills(0.016); assert.equal(said.length, 0, '窗还关着，墙自己挡'); W.set('window', true);
  C._sills(0.016); assert.ok(Math.abs(p.z - e.z) >= 0.9); assert.equal(p.vz, 0); assert.ok(S.player.held.v <= 0.4); assert.deepEqual(said, ['窗台太高，推不过去']); p.z = e.z + 0.4; C._sills(0.016); assert.equal(said.length, 1); p.z = e.z + 0.4; C._sills(3); assert.equal(said.length, 2);
});
test('对讲机喊什么：断不成的喊守正门，信用社只喊快追', () => { const { S, C, said } = fake(); S.run.hand.cutOrder = ['front', 'round']; C.exits = {}; C.cut = null; C._say(); assert.match(said.at(-1), /守住正门/); S.run.hand.cutOrder = []; C._say(); assert.match(said.at(-1), /快追/); });
test('地上的水和油：踩得着、会干、满了挤掉最老的；一晚只有一份，同一帧只推进一次', () => {
  const S = { t: 0, scene: { add() {} }, warm: [] }, W = puddlesOf(S), go = (sec) => { for (let k = 0; k < sec * 30; k++) { S.t += 1 / 30; W.update(1 / 30); } }; assert.equal(puddlesOf(S), W); assert.deepEqual(S.warm, [W.mesh]); assert.equal(W.at(0, 0), null);
  W.add(0, 0, 0.8, 'water', 4); W.add(3, 0, 1, 'oil'); go(1); assert.deepEqual([W.at(0.5, 0), W.at(3, 0.8), W.at(1.5, 0)], ['water', 'oil', null]); assert.equal(W.mesh.count, 2); const t = W.list[0].t; W.update(1); assert.equal(W.list[0].t, t, '同一帧再叫不算'); go(3.2); assert.deepEqual([W.at(0, 0), W.at(3, 0), W.mesh.count], [null, 'oil', 1]);
  for (let i = 0; i < 50; i++) W.add(i, 9, 0.5); go(0.1); assert.equal(W.list.length, 40); assert.equal(W.mesh.count, 40); assert.equal(W.at(3, 0), null, '最老的让位'); W.clear(); go(0.1); assert.equal(W.mesh.visible, false); const S2 = { t: 0, scene: { add() {} }, warm: [] }; assert.notEqual(puddlesOf(S2), W, '下一单重新来');
});
/** 断了圆门的现场，和一个派好人的 Squad */
function roundCut(fn, list = []) {
  const { W, G, at } = LEFT; W.set('round', false); W.set('window', true); G.invalidate();
  try {
    const { S, C, said } = fake(), door = { x: 16, z: 5, in: { x: 13, z: 5 }, s: 1 }; S.grid = G; S.player = { pos: { x: at.x, z: at.z }, st: { moveSpeed: 4 }, speedMult: () => 0.8, speed: 3.2, held: null, inv: 0, grab: null }; S.level = { entries: [door] }; S.guards = { wave: 1, waveT: 12, base: 4.8, queue: [], list, plan: { first: 2, every: 12, max: 5 }, _ways: () => [door], wake(g) { g.state = 'chase'; } };
    C.ways = W; C.exits = W.exits; C.cut = 'round'; C.guarded = 'front'; C.route = W.path(at.x, at.z, { shut: 'front' }); C.way = () => W.path(S.player.pos.x, S.player.pos.z, { shut: 'front' }); C.reroute = () => {}; const Q = new Squad(C); C.squad = Q; Q.assign('front'); fn({ S, C, Q, G, W, at, said });
  } finally { W.set('round', true); W.set('window', false); G.invalidate(); }
}
const man = (x, z, o) => ({ x, z, vx: 0, vz: 0, yaw: 0, state: 'chase', stun: 0, pin: 0, blind: 0, lure: null, leash: null, kind: 'guard', inCap: true, extra: false, speed: 1, cool: 0, t: 0, think: 0, ...o });
test('断路派两个：场上没人就从门里补，场上有的就近挑一个去守；拴着的、睡着的、狗不派', () => {
  roundCut(({ S }) => { assert.equal(S.guards.queue.length, 2); assert.equal(S.guards.queue.filter((q) => q.post === 'front').length, 1); assert.equal(S.guards.queue.filter((q) => q.first).length, 1); });
  roundCut(({ S }) => { const [far, near] = S.guards.list; assert.equal(near.post, 'front'); assert.equal(far.post, undefined); assert.equal(S.guards.queue.length, 0, '已经够两个了'); }, [man(12, 9), man(5, 3)]);
  roundCut(({ S }) => { assert.ok(S.guards.list.every((g) => !g.post)); assert.equal(S.guards.queue.length, 2); }, [man(5, 3, { kind: 'dog', inCap: false }), man(5, 3, { state: 'sleep' }), man(5, 3, { leash: { x: 5, z: 3, r: 2 } })]);
});
test('断圆门：追人的一响铃就进门，先去卷闸外头砸；人快绕出来了，他才离开去追', () => roundCut(({ S, C, Q, G, W }) => {
  const q = S.guards.queue.find((x) => x.first); assert.ok(q.t <= 0.5, `${q.t} 秒进门`); const k = q.knock; assert.ok(k.z < W.bars.round.z0 && k.z > W.bars.round.z0 - 1, '贴着闸外面'); assert.ok(isFinite(G.dist(G.distField(13, 5, 0.42), k.x, k.z)), '走得到');
  Q.tick(0.1); assert.ok(q.t <= 0.5, '他进门之前不改时间'); const g = man(k.x, k.z, { state: 'knock', q }); S.guards.queue = []; S.guards.list.push(g); Q.entered(g); assert.equal(g.knock, k);
  for (let i = 0; i < 8; i++) Q.tick(0.25); assert.ok(g.knock, '人还在金库里，他接着砸'); assert.equal(g.state, 'knock');
  const far = C.route.find((v) => v.z < 0); S.player.pos = { x: far.x, z: far.z }; Q.tick(0.3); assert.equal(g.knock, null, '人已经绕到大厅另一头了'); assert.equal(g.state, 'chase'); assert.equal(Q.late, null);
}));
test('断圆门：人一直躲着不出来，他砸到点也会绕过去；闸被砸开了，他马上就追', () => {
  const go = (S, Q) => { const q = S.guards.queue.find((x) => x.first), g = man(q.knock.x, q.knock.z, { state: 'knock', q }); S.guards.queue = []; S.guards.list.push(g); Q.entered(g); return g; };
  roundCut(({ S, Q }) => { const g = go(S, Q); S.player.speedMult = () => 0.05; let t = 0; while (g.knock && t < 20) { Q.tick(0.25); t += 0.25; } assert.ok(t <= TUNE.chaser.knock + 0.5, `${t} 秒`); });
  roundCut(({ S, Q }) => { const g = go(S, Q); Q.unbar(); assert.equal(g.knock, null); assert.equal(g.state, 'chase'); });
});
test('撞闸的保安：贴着门镜头看不见他，所以每轮都要退开一米以上；不能冲进闸里，也不能把自己关在里面', () => roundCut(({ S, Q, W }) => {
  const q = S.guards.queue.find((x) => x.first), k = q.knock, b = W.bars.round, bangs = []; assert.ok(k.back > 1, `能退 ${k.back} 米`); S.audio = { play: (n) => n === 'doorbang' && bangs.push(1) }; S.engine = { shake() {} }; S.fx = { emit() {} };
  const g = man(k.x, k.z - 0.2, { q }); Q.entered(g); let lo = 9, hi = -9;
  for (let i = 0; i < 60 * 6; i++) { assert.ok(Q.drive(g, 1 / 60, 9), '这几秒都归这里管'); assert.equal(g.state, 'knock'); if (i > 30) { lo = Math.min(lo, g.z); hi = Math.max(hi, g.z); } }
  assert.ok(hi <= b.z0 - 0.36, `最近到 ${hi.toFixed(2)}，闸在 ${b.z0}`); assert.ok(hi - lo > 1, `来回 ${(hi - lo).toFixed(2)} 米`); assert.ok(bangs.length >= 4 && bangs.length <= 6, `六秒响 ${bangs.length} 声`);
}));
test('撞闸的人：脚印从他背后几米内过的，他只顾砸门，人溜过去了才回头；撞到跟前当场发现', () => {
  const go = (S, C, Q) => { const q = S.guards.queue.find((x) => x.first), k = q.knock, g = man(k.x, k.z, { state: 'knock', q }); S.guards.queue = []; S.guards.list.push(g); Q.entered(g); S.grid = Object.assign(Object.create(S.grid), { los: () => true }); S.audio = { play() {} }; S.engine = { shake() {} }; S.fx = { emit() {} }; C.way = () => C.route; C.route = [{ x: k.x + 12, z: k.z - 2 }, { x: k.x, z: k.z - 2 }, { x: k.x - 14, z: k.z - 2 }]; S.player.pos = { x: k.x + 7, z: k.z - 2 }; return { g, k }; };
  roundCut(({ S, C, Q }) => { const { g } = go(S, C, Q); g.beat = 0; Q.tick(0.3); assert.equal(g.behind, true); assert.ok(Q.drive(g, 1 / 60, 7)); assert.equal(g.state, 'knock', '看得见也不回头'); assert.equal(Q.drive(g, 1 / 60, TUNE.knock.bump - 0.1), null, '撞上了'); assert.equal(g.state, 'alert'); assert.ok(0.55 - g.t >= TUNE.knock.turn - 1e-9, '先愣一下'); });
  roundCut(({ S, C, Q }) => { const { g } = go(S, C, Q); g.beat = 0; C.route = C.route.map((p) => ({ x: p.x, z: p.z - 9 })); Q.tick(0.3); assert.equal(g.behind, false); assert.equal(Q.drive(g, 1 / 60, 8), null); assert.equal(g.state, 'chase', '脚印离他远的，看见就追'); });
});
test('铃响以前的巡逻：追得慢、忘得快；人跑出大门就算了；铃一响恢复脚程。没有巡逻的几家、别的保安不受影响', () => {
  const near = (o) => man(5, 3, { way: [{ x: 5, z: 3 }], fan: { mesh: { visible: false } }, see: 0.4, ...o });
  roundCut(({ S, C, Q, said }) => {
    const K = TUNE.place.museum.prowl, heard = [], E = C.exits.front, g = near(), dog = near({ kind: 'dog' }), walk = near({ way: null }); Q.prowl = K; S.alarm = false; S.guards.list = [g, dog, walk]; S.mods = { call: (h, x, w) => heard.push([h, x, w]) };
    for (const q of S.guards.list) { q.left = 6; Q.hunt(q); } assert.deepEqual([g.speed, g.left, dog.speed, walk.speed], [K.speed, K.lost, 1, 1]); Q._stay(g); assert.equal(g.state, 'chase', '人还在屋里，接着追');
    S.player.pos = { x: E.van?.x ?? 4, z: E.in.z - Math.sign(E.nz || 1) * -3 }; for (let i = 0; i < 40 && !C.ways.outside(S.player.pos.x, S.player.pos.z); i++) S.player.pos.z += 0.5; assert.ok(C.ways.outside(S.player.pos.x, S.player.pos.z)); Q._stay(g); assert.equal(g.state, 'patrol'); assert.equal(g.fan.mesh.visible, true); assert.deepEqual(heard, [['guard', g, 'lost']]); assert.ok(said.some((s) => /外头/.test(s))); g.see = 0.5; Q._stay(g); assert.equal(g.see, 0, '站在门外不会被看见'); assert.equal(heard.length, 1);
    g.state = 'chase'; S.alarm = true; Q.rouse(); assert.equal(g.speed, 1); Q._stay(g); assert.equal(g.state, 'chase', '铃响了追到门外'); g.speed = 1; Q.hunt(g); assert.equal(g.speed, 1);
  });
  roundCut(({ S, Q }) => { const g = near(); S.alarm = false; assert.equal(Q.prowl, null); Q.hunt(g); assert.equal(g.speed, 1); }); for (const id of ['central', 'museum', 'reserve']) assert.ok(TUNE.place[id].prowl && TUNE.place[id].patrol, id); for (const id of ['corner', 'savings', 'jewel']) assert.equal(TUNE.place[id].prowl, undefined, id);
});
test('铃响时正在屋里巡逻的：原地找一阵，等人跑过去再从后面追；人撞到跟前先愣一下；没有巡逻的几家照旧马上追', () => {
  const go = (prowl) => { const f = {}; roundCut((c) => { const { S, C, Q, at } = c; S.guards.list = [man(C.exits.front.in.x, C.exits.front.in.z, { way: [{}], state: 'alert' }), man(at.x, at.z - 14, { way: [{}], state: 'alert', yaw: 1 })]; S.guards.queue = []; Q.prowl = prowl; Q.assign('front'); f.c = c; const g = S.guards.list[1]; f.hold = !!g.hold; if (!prowl) return; S.audio = { play() {} }; const k = C.route[Math.floor(C.route.length / 2)]; g.x = k.x; g.z = k.z; assert.equal(S.guards.list[0].post, 'front', '近的去守'); assert.equal(S.guards.queue.length, 0, '已经够两个');
    for (let i = 0; i < 40; i++) assert.ok(Q.drive(g, 1 / 20, 9), '还没轮到他'); assert.equal(g.state, 'alert'); assert.equal(g.moved, 0); assert.equal(c.said.filter((s) => /哪儿响/.test(s)).length, 1); const end = C.route.at(-1); S.player.pos = { x: end.x, z: end.z }; let n = 0; while (g.hold && n++ < 40) Q.drive(g, 1 / 20, 30); assert.equal(g.state, 'chase', '人过去了就追'); assert.ok(n < 8);
    Object.assign(g, { hold: { t: 0, think: 0.2, yaw: 0, safe: 5, f: null }, state: 'alert' }); S.grid = Object.assign(Object.create(S.grid), { los: () => true }); assert.equal(Q.drive(g, 1 / 20, 0.9), null); assert.equal(g.hold, null); assert.ok(0.55 - g.t >= TUNE.knock.turn - 1e-9); }); return f; };
  assert.equal(go(TUNE.place.reserve.prowl).hold, true); assert.equal(go(null).hold, false);
});
test('派谁守门：巡逻的就在人身边，就不派他，留着追人，守门的另外进场；没有巡逻的几家还是谁近谁去', () => {
  const go = (prowl, off) => { let r = null; roundCut(({ S, Q, at }) => { S.player.pos = { x: at.x, z: at.z }; const g = man(at.x, at.z - off, { way: [{}], state: 'alert' }); S.guards.list = [g]; S.guards.queue = []; Q.prowl = prowl; Q.assign('front'); r = { post: g.post ?? null, hold: !!g.hold, sent: S.guards.queue.filter((q) => q.post === 'front').length }; }); return r; }, K = TUNE.place.central.prowl, n = TUNE.post.apart;
  assert.deepEqual(go(K, n - 1), { post: null, hold: true, sent: 1 }); assert.deepEqual(go(K, n + 1), { post: 'front', hold: false, sent: 0 }); assert.deepEqual(go(null, n - 1), { post: 'front', hold: false, sent: 0 });
  roundCut(({ S, Q, at }) => { S.player.pos = { x: at.x, z: at.z }; S.guards.list = [man(at.x, at.z - 5, { way: [{}], state: 'alert' }), man(at.x, at.z - 9, { way: [{}], state: 'alert' })]; S.guards.queue = []; Q.prowl = K; const both = S.guards.list; assert.equal(Q.assign('front'), true, '两个都贴在人身边：另外派一个来守'); assert.deepEqual(S.guards.queue.map((q) => [q.post, !!q.first]), [['front', false]], '只补守门的，不再补追人的'); assert.ok(both.every((g) => !g.post && g.hold), '那两个照样追'); S.guards.queue = []; S.guards.plan.max = 2; assert.equal(Q.assign('front'), false, '场上满员补不进来：得说出来'); assert.equal(S.guards.queue.length, 0); S.guards.plan.max = 9; S.guards.list = []; assert.equal(Q.assign('front'), true); assert.equal(Q.assign(null), true, '没断成，本来就没有口要守'); });
});
test('守门的：人走近才扑；人从别处出去了就不守了；站太久没等到人也不守了；被引开就先跟过去', () => roundCut(({ S, Q, W, G }) => {
  const E = W.exits.front, g = man(E.in.x, E.in.z, { post: 'front', bore: 0, wave: 1 }); S.bus = { emit() {} }; S.guards.list = [g]; assert.ok(Q.drive(g, 1 / 60, 30)); assert.equal(g.state, 'post'); g.cool = 0; /* 刚回来守门要先缓一口气 */
  const spot = [0, 0.5, -0.5, 1, -1].map((k) => ({ x: E.in.x + Math.sin(k) * 3, z: E.in.z + Math.cos(k) * 3 })).find((p) => G.los(E.in.x, E.in.z, p.x, p.z, 0.05)); assert.ok(spot, '门厅里总有个看得见的地方'); S.player.pos = spot; assert.equal(Q.drive(g, 1 / 60, 3), null); assert.equal(g.state, 'windup');
  const rush = man(E.in.x + (spot.x - E.in.x) / 3, E.in.z + (spot.z - E.in.z) / 3, { post: 'front', bore: 0, wave: 1, way: [{}], state: 'post' }); assert.ok(Q.drive(rush, 1 / 60, 3), '巡逻的正赶去守门：三米外擦肩而过不扑'); assert.equal(rush.state, 'post'); assert.equal(Q.drive(rush, 1 / 60, TUNE.post.pass - 0.1), null); assert.equal(rush.state, 'windup');
  g.state = 'post'; g.lure = { x: 0, z: 0 }; assert.equal(Q.drive(g, 1 / 60, 9), null); assert.equal(g.state, 'chase'); assert.equal(g.post, 'front', '引走了还得回来'); g.lure = null;
  S.player.pos = { x: W.dock.x, z: W.dock.z }; assert.equal(Q.drive(g, 1 / 60, 9), null); assert.equal(g.post, null);
  const h = man(E.in.x, E.in.z, { post: 'front', bore: 0 }); S.guards.list = [h]; S.player.pos = { x: LEFT.at.x, z: LEFT.at.z }; let t = 0; while (h.post && t < 30) { Q.drive(h, 0.1, 20); t += 0.1; } assert.ok(Math.abs(t - TUNE.post.bored.inner) < 1, `站了 ${t.toFixed(1)} 秒`);
}));
test('卷闸砸到门洞里的人、伙计和保安：各自推回原来那一边', () => roundCut(({ S, Q, W }) => { const b = W.bars.round, E = W.exits.round; S.people = { list: [{ x: E.x, z: b.z0 + 0.1 }] }; S.items = { loose: [] }; S.guards.list = [man(E.x, b.z0 + 0.05), man(E.x, b.z1 - 0.05)]; S.crew = { list: [{ x: E.x, z: b.z1 - 0.1, vx: 0, vz: 1, in: false }, { x: E.x, z: b.z1 - 0.1, in: true }] }; Q.clear('round'); assert.ok(S.crew.list[0].z >= b.z1 + 0.36); assert.equal(S.crew.list[1].z, b.z1 - 0.1, '已经上车的不动'); assert.ok(S.guards.list[0].z <= b.z0 - 0.38 && S.guards.list[1].z >= b.z1 + 0.38, S.guards.list.map((g) => g.z).join()); assert.ok(S.people.list[0].z < b.z0 - 0.3); }));
test('落闸：路真堵上了、窗真开了，钩子和事件各叫一次；闸上能砸两下，第三下砸不动', () => {
  const { G, W, at } = bank('left'), { S, C, said } = fake(), log = [], bars = []; S.grid = G; S.player = { pos: { x: at.x, z: at.z }, held: null }; S.people = { list: [] }; S.guards = { list: [] }; S.refreshPaths = () => G.invalidate(); S.mods = { call: (h, e) => log.push([h, e.cut, e.window]) }; S.bus = { emit: (n, e) => log.push([n, e.cut]) }; S.interact = { add: (t) => (bars.push(t), t), remove: (t) => bars.splice(bars.indexOf(t), 1) };
  C.ways = W; C.exits = W.exits; C.wide = TUNE.carry; C.breaks = 2; C.route = []; C.slamT = 1e9; C.squad = { clear() {}, assign() {}, unbar() {} }; S.heavy = { list: [] }; C.order = ['round']; C.plan = C._choose(); C._slam();
  assert.deepEqual(log, [['cut', 'round', 'window'], ['cut', 'round']]); assert.equal(C.rec.cut, 'round'); assert.equal(C.guarded, 'front'); assert.deepEqual([W.exits.round.open, W.exits.window.open], [false, true]); assert.equal(G.los(C.exits.round.x, C.exits.round.z - 1, C.exits.round.x, C.exits.round.z + 1, 0.1), false); assert.ok(C.route.length > 2, '脚印有路可指');
  C._say(); assert.match(said.at(-1), /圆门封死了！去守住正门！/); assert.equal(bars[0].kind, 'bar'); assert.equal(bars[0].ready(), 0, '空着手没有砸闸的提示'); C.guarded = null; C._say(); assert.doesNotMatch(said.at(-1), /去守住/, '没人去守就别喊'); C.guarded = 'front'; assert.equal(C.breakBar('front'), false, '没落的闸不用砸'); assert.equal(C.breakBar(), true); assert.equal(bars.length, 0); assert.equal(C.exits.round.open, true); assert.equal(C.breakBar(), false, '已经有洞了');
});
test('钟先走完才抱：在场的保安一齐愣住，躺着的、正进门的、睡着的不管', () => roundCut(({ S, Q, said }) => { S.guards.list = [man(0, 0), man(0, 0, { state: 'windup' }), man(0, 0, { state: 'stun', stun: 2 }), man(0, 0, { state: 'enter' }), man(0, 0, { state: 'sleep' })]; said.length = 0; Q.startle(); assert.deepEqual(S.guards.list.map((g) => g.state), ['alert', 'alert', 'stun', 'enter', 'sleep']); assert.ok(Math.abs(0.55 - S.guards.list[0].t - TUNE.startle) < 1e-9, 'alert 站满 0.55 秒才追，见 guards.js'); assert.equal(said.length, 2); }));
test('守正门的：人从侧窗出去以后愣多久，跟着人的脚程走，但有上下限', () => roundCut(({ S, Q }) => { const k = TUNE.post.wake.inner, w = (z, speed) => { S.player.pos = { x: -4, z }; S.player.speed = speed; return Q._wake('front'); }; const fast = w(-8, 3.4), slow = w(-8, 2.4); assert.ok(slow > fast, `慢 ${slow.toFixed(2)}，快 ${fast.toFixed(2)}`); for (const v of [fast, slow, w(-8, 0.1), w(-10, 9)]) assert.ok(v >= k.min && v <= k.max); assert.equal(Q._wake('window'), 0); Q.wake = { ...k, max: 4, lead: 0 }; assert.ok(w(-8, 0.1) > k.max && w(-8, 0.1) <= 4 && w(-8, 3.4) > fast, '储备库这样的可以单独放宽'); }));
test('一家一个盖数：upto、wind、wake 写了就用这家的，没写的照旧', () => {
  const at = (id) => { const { S, C } = fake(); S.run.place = { id }; return new Squad(C); }, D = TUNE.post;
  for (const id of ['corner', 'savings', 'central', 'museum', 'reserve', 'casino']) { const P = TUNE.place[id] || {}, Q = at(id); assert.deepEqual([Q.upto, Q.wind, Q.wake, Q.prowl], [P.upto ?? TUNE.chaser.upto, P.wind ?? D.wind, { ...D.wake.inner, ...P.wake }, P.prowl || null], id); }
});
