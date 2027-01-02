// 印钞厂里不用开浏览器就能查的：机器越印越快、三步报信的次序、按停多吐的那一摞、卡纸以后只值三成、几种停法各到手几块、砖价跟着车厢涨、教学第二步卡了不打勾、道杆的指路箭头；传送带正着走、倒着走都不丢砖；工头几秒来；地图和初稿模型对得上。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (id, ctx, next) => (id.includes('?worker') ? { url: 'data:text/javascript,export default class {}', shortCircuit: true } : next(id, ctx)) }); // 声音的后台线程在 node 里用不上
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};
await import('../src/art/cast3/special.js'); // 游戏里从抢劫入口进来时登记

const { PRESS } = await import('../src/data/tune.js'), { SAY, SPECIALS } = await import('../src/data/special.js'), { MINT } = await import('../src/data/maps/special.js'), { brickOf } = await import('../src/game/special.js');
const { default: Mint, Press } = await import('../src/heist/mods/place/mint.js'), { Belt, Foreman, slotAt } = await import('../src/heist/mods/place/belt.js'), A = await import('../src/art/special/mint.js'), { cachedGeo } = await import('../src/art/kit.js'), { LOOT } = await import('../src/data/loot.js'), { SPECIAL } = await import('../src/data/tune.js'), { Teach } = await import('../src/heist/mods/place/kit.js');
const { pressProp } = await import('../src/art/special/deco.js'), tris = (g) => g.index.count / 3;
const plan = (jam) => [0, 1, 2].map(() => ({ shake: jam - 10, smoke: jam - 6, shrill: jam - 3, jam }));
/** 开一台机器，按 stop(t, press) 决定什么时候停；→ 出了什么事 */
function run(P, sec, stop = () => false, dt = 1 / 60) { const log = P.log ||= []; P.on = (e, v) => log.push([e, v, P.t]); for (let t = 0; t < sec; t += dt) { if (P.st === 'off' && !P.hold) P.press(); P.update(dt); if (P.running && stop(P.t, P)) { P.press(); if (P.once) P.hold = true; } } return log; }
const count = (log, k, v) => log.filter((e) => e[0] === k && (v === undefined || e[1] === v)).length;

test('越印越快：每六秒快一倍，16 秒 17 捆、24 秒 45 捆、整卷 93 捆', () => {
  const at = (sec) => { const P = new Press(plan(999)); P.once = true; run(P, sec + PRESS.spin + 0.2, (t) => t >= sec); return P.made * PRESS.brick + P.acc; }; assert.ok(Math.abs(at(16) - 17) < 0.2, at(16)); assert.ok(Math.abs(at(24) - 45) < 0.3, at(24)); assert.ok(Math.abs(at(29.98) - 93) < 0.5, at(29.98));
  const P = new Press(plan(999)); P.press(); for (let i = 0; i < 3; i++) P.update(1); const fine = new Press(plan(999)); fine.press(); for (let i = 0; i < 180; i++) fine.update(1 / 60); assert.ok(Math.abs(P.acc - fine.acc) < 0.06, '卡一整秒也不多印');
});
test('三步报信：先抖、再冒烟、再变尖，最后才卡；次序和间隔都在单子上', () => {
  const P = new Press(plan(24)), log = run(P, 40).map((e) => (e[0] === 'sign' ? e[1] : e[0])).filter((e) => e !== 'brick'); assert.deepEqual(log.slice(0, 4), ['shake', 'smoke', 'shrill', 'jam']); assert.equal(P.junk, true); assert.equal(P.jams, 1);
  let r = 7; const rng = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 300; i++) { const jam = PRESS.jam[0] + rng() * (PRESS.jam[1] - PRESS.jam[0]), q = Object.fromEntries(Object.entries(PRESS.lead).map(([k, [a, b]]) => [k, jam - a - rng() * (b - a)])); assert.ok(q.shake < q.smoke && q.smoke < q.shrill && q.shrill < jam && q.shake >= 4); }
});
test('卡过一次：后面全是花票，一秒最多一捆，不再报信也不再卡；提前按停的那卷一块花票也没有', () => {
  const P = new Press(plan(20)), log = run(P, 130), i = log.findIndex((e) => e[0] === 'jam'); assert.ok(log.slice(0, i).every((e) => e[0] !== 'brick' || e[1] === 'brick')); assert.ok(log.slice(i).every((e) => e[0] !== 'brick' || e[1] === 'junk')); assert.equal(P.jams, 1); assert.equal(count(log, 'sign'), 3); assert.equal(P.st, 'empty'); assert.ok(count(log, 'brick', 'junk') <= 9);
  const Q = new Press(plan(20)), l2 = run(Q, 90, (t) => t >= 19); assert.equal(Q.stops, 3); assert.equal(Q.jams, 0); assert.equal(count(l2, 'brick', 'junk'), 0); assert.equal(Q.st, 'empty'); assert.equal(LOOT.junk.value / LOOT.brick.value, PRESS.junk);
});
test('红钮：没转起来反悔不算一卷，换纸和卡住时按不动，用完三卷就没了', () => {
  const P = new Press(plan(20)); assert.equal(P.press(), 'start'); P.update(0.5); assert.equal(P.press(), 'cancel'); assert.equal(P.roll, 0); P.press(); for (let i = 0; i < 40; i++) P.update(0.1); assert.equal(P.press(), 'stop'); assert.equal(P.press(), null); assert.equal(P.st, 'change'); for (let i = 0; i < 41; i++) P.update(0.1); assert.equal(P.st, 'off'); P.press(); for (let i = 0; i < 218; i++) P.update(0.1); assert.equal(P.st, 'jam'); assert.equal(P.press(), null);
  const Q = new Press(plan(20)); Q.press(); Q.update(PRESS.spin); Q.update(1); assert.equal(Q.st, 'run'); assert.equal(Q.press(), 'cancel', '才印了一秒，手快又按了一下'); assert.deepEqual([Q.roll, Q.st, Q.stops], [0, 'off', 0]); Q.press(); Q.update(PRESS.spin); Q.update(PRESS.regret + 0.5); assert.equal(Q.press(), 'stop'); assert.equal(Q.roll, 1);
});
test('按停多吐一摞：报信越急吐得越多，一块一块吐；没报信就停、卡了、花票都没有；手快反悔也没有', () => {
  assert.ok(PRESS.drum.length === 4 && PRESS.drum[0] === 0 && PRESS.drum.every((n, i, a) => !i || n > a[i - 1]));
  for (const w of [0, 1, 2, 3]) { const P = new Press(plan(24)), log = (P.log = []); P.on = (e, v) => log.push([e, v]); P.press(); while (P.st !== 'run' || (w ? P.warn < w : P.t < 8)) P.update(1 / 60); assert.equal(P.drum, PRESS.drum[w]); const n0 = P.made; P.press(); assert.equal(log.at(-1)[1].n, PRESS.drum[w]); assert.equal(P.drum, 0); P.update(1 / 60); assert.ok(P.made - n0 <= 1, '不是一下子全出来'); for (let t = 0; t < PRESS.change + 0.5; t += 1 / 60) P.update(1 / 60); assert.equal(P.made - n0, PRESS.drum[w], `第 ${w} 步停`); assert.ok(log.filter((e) => e[0] === 'brick').every((e) => e[1] === 'brick')); assert.equal(P.due, 0); }
  assert.ok(PRESS.drum[3] * PRESS.gap < PRESS.change, '换完纸以前吐得完'); const Q = new Press(plan(20)); run(Q, 22.2); assert.equal(Q.jams, 1); assert.equal(Q.drum, 0); assert.equal(Q.due, 0); const n = Q.made; Q.update(1); Q.press(); assert.equal(Q.due, 0, '花票按停也不多吐'); assert.ok(Q.made - n <= 1);
  const L = new Press(plan(20)); for (let k = 0; k < 3; k++) { L.press(); while (L.warn < 3) L.update(1 / 60); L.press(); if (k < 2) while (L.st !== 'off') L.update(1 / 60); } assert.equal(L.st, 'empty'); const m = L.made; for (let i = 0; i < 360; i++) L.update(1 / 60); assert.equal(L.made - m, PRESS.drum[3] * PRESS.last, '三卷都停准了，最后一卷吐几倍；纸用完了照样吐完');
  const E = new Press(plan(20)); for (const w of [0, 3, 3]) { E.press(); while (E.st !== 'run' || (w ? E.warn < w : E.t < 3)) E.update(1 / 60); assert.equal(E.jackpot, false, '头一卷还没报信就停，不算停准，最后一卷不翻倍'); assert.equal(E.drum, PRESS.drum[w]); E.press(); while (E.st === 'change') E.update(1 / 60); }
});
test('一块砖值多少跟着车厢格数走：两头封住，中间一格比一格贵；再大的车一块砖也比同样格数的金条值钱', () => {
  const [lo, hi] = SPECIAL.stock; assert.equal(brickOf(lo), PRESS.price[0]); assert.equal(brickOf(hi), PRESS.price[1]); assert.equal(brickOf(12), PRESS.price[0]); assert.equal(brickOf(60), PRESS.price[1]); for (let s = lo; s < hi; s++) assert.ok(brickOf(s + 1) > brickOf(s)); assert.ok(PRESS.price[0] / LOOT.brick.slots > LOOT.gold.value / LOOT.gold.slots);
});
test('教学第二步：按停了才打勾；卡了不打勾，换一句话，挂几秒收走，直接等第三步', () => {
  const make = () => { const log = [], M = Object.create(Mint.prototype), P = (M.press = new Press(plan(20))); M.S = { hud: { tut: (s, d) => log.push(d ? '勾' : s ? s.title : '收') }, audio: { play: nop } }; M.belt = { dir: 1 }; M.flop = 0; M.was = 0; P.on = (e) => { if (e === 'jam') M._flop(); }; M.teach = new Teach(M.S, [{ title: '一', when: () => true, ok: () => P.running }, { title: '二', when: () => P.warn > 0 && ((M.was = P.stops), true), ok: () => P.stops > M.was }, { title: '三', when: () => M.belt.dir < 0, ok: () => M.belt.dir > 0 }]); const go = (sec, f) => { for (let t = 0; t < sec && !f?.(); t += 1 / 60) { P.update(1 / 60); M._teach(1 / 60); } }; go(0.1); P.press(); return { M, P, log, go }; };
  const a = make(); a.go(30, () => a.P.warn >= 2); a.P.press(); a.go(3); assert.deepEqual(a.log, ['一', '勾', '收', '二', '勾', '收']); assert.equal(a.M.teach.i, 2);
  const b = make(); b.go(40, () => b.P.jams); b.go(1); assert.deepEqual(b.log.slice(0, 4), ['一', '勾', '收', '二']); assert.equal(b.log.length, 5); assert.ok(!/[一二三勾收]$/.test(b.log[4]) || b.log[4].length > 3, b.log[4]); assert.equal(b.M.teach.i, 2); b.go(PRESS.flop); assert.equal(b.log.at(-1), '收'); assert.equal(b.log.filter((s) => s === '勾').length, 1, '卡了不打勾'); b.M.belt.dir = -1; b.go(0.1); assert.equal(b.log.at(-1), '三'); b.M.belt.dir = 1; b.go(2); assert.deepEqual(b.log.slice(-2), ['勾', '收']);
  const c = make(); c.go(40, () => c.P.jams); c.M.belt.dir = -1; c.go(0.1); assert.equal(c.log.at(-1), '三', '那句话还挂着，带子倒了，马上换第三步');
});
test('指路箭头：带子倒了、还有钱要回头，才指道杆，过几秒自己收；扳回来就没了；不顶掉教程自己的目标', () => {
  const M = Object.create(Mint.prototype), S = (M.S = { tut: { goal: null }, run: { chase: {} } }); M.way = { x: 1, z: 2, ic: 'gear' }; M.belt = { dir: 1, left: () => 3 }; M.point = PRESS.point; M.start(); const tick = (sec) => { for (let t = 0; t < sec; t += 0.1) M._point(0.1); };
  tick(1); assert.equal(S.tut.goal, null); M.belt.dir = -1; tick(0.2); assert.equal(S.tut.goal, M.way); const own = {}; S.tut.goal = own; assert.equal(S.tut.goal, own); S.tut.goal = null; { const N = Object.create(Mint.prototype); let far = { x: 9 }; const tut = {}; Object.defineProperty(tut, 'goal', { configurable: true, get: () => far, set: (v) => { far = v; } }); N.S = { tut, run: {} }; N.way = {}; N.lost = true; N.point = 1; N.start(); assert.equal(tut.goal.x, 9, '别人先占了指路的，还听别人的'); tut.goal = null; assert.equal(far, null); assert.equal(tut.goal, N.way); } tick(PRESS.point); assert.equal(S.tut.goal, null, '过时就收'); M.belt.dir = 1; tick(0.2); M.belt.dir = -1; tick(0.2); assert.equal(S.tut.goal, M.way, '又被扳了再指'); S.run.chase.took = true; assert.equal(S.tut.goal, null, '抱着镇店货逃命时不指'); S.run.chase.took = false; M.belt.left = () => 0; tick(0.2); assert.equal(S.tut.goal, null, '没钱了不指');
});
test('几种停法的到手：一抖就停 < 冒烟再停 < 变尖再停；从不停的差一大截', () => {
  let r = 11; const rng = () => (r = (r * 16807) % 2147483647) / 2147483647, N = 400, V = LOOT.brick.value, J = LOOT.junk.value, play = (f) => { let sum = 0; for (let n = 0; n < N; n++) { const q = [0, 1, 2].map(() => { const jam = PRESS.jam[0] + rng() * (PRESS.jam[1] - PRESS.jam[0]), o = { jam }; for (const k in PRESS.lead) { const [a, b] = PRESS.lead[k]; o[k] = jam - a - rng() * (b - a); } return o; }), P = new Press(q), log = run(P, 110, f, 0.05); sum += count(log, 'brick', 'brick') * V + count(log, 'brick', 'junk') * J; } return sum / N / V; };
  const never = play(() => false), early = play((t) => t >= 8), shake = play((t, P) => P.warn >= 1), smoke = play((t, P) => P.warn >= 2), shrill = play((t, P) => P.warn >= 3); console.log(`  平均几块：从不停 ${never.toFixed(1)}　8 秒停 ${early.toFixed(1)}　一抖停 ${shake.toFixed(1)}　冒烟停 ${smoke.toFixed(1)}　变尖停 ${shrill.toFixed(1)}`); assert.ok(shrill > smoke * 1.08 && smoke > shake * 1.15 && shake > never * 1.3 && shake > early * 2 && shrill > never * 3);
});

// ---------------------------------------------------------------- 传送带
function world() {
  const S = { t: 0, alarm: false, run: { kit: { items: [] } }, rng: () => 0.5, scene: { add: nop }, light: { dimK: 1 }, phase: 'play', camera: {}, warm: [], crew: { list: [] }, player: { pos: { x: 99, y: 0, z: 99 }, r: 0.4, held: null }, level: { map: MINT, entries: [{ x: 21, z: 1, s: -1, want: 0 }, { x: -21, z: 1, s: 1, want: 0 }], _src: () => ({}) }, engine: { shake: nop, tier: 2 }, audio: { play: nop, loop: nop }, ui: { floatAt: nop }, fx: { emit: nop }, mods: { call: nop }, bus: { log: [], emit(e, v) { this.log.push([e, v]); } }, refreshPaths: nop };
  S.grid = { X: (c) => (c + 0.5 - 10.5) * 2, Z: (c) => (c + 0.5 - 9) * 2, solidBox: nop, resolve: () => false, ver: 1, distField: () => ({}), steer: (f, x, z, r, o, to) => { o.x = to.x; o.z = to.z; } }; S.mult = { get: () => 1 };
  S.items = { pools: { brick: { alloc: () => 0, parts: [] }, junk: { alloc: () => 0, parts: [] } }, loose: [], place: nop, drop(it, x, y, z, a, b, c, o) { const l = { it, type: it.type, h: o.h, x, y, z, yaw: 0, rest: true, hold: 0, r: 0.25 }; this.loose.push(l); return l; } }; S.take = { lay: (type) => ({ type }) };
  S.guards = { spawn: (kind, x, z, o) => ({ kind, x, z, vx: 0, vz: 0, yaw: 0, state: o.state, ch: o.ch, stun: 0 }) }; return S;
}
const step = (B, S, sec, f) => { for (let t = 0; t < sec; t += 1 / 60) { S.t += 1 / 60; f?.(t); B.update(1 / 60, true); } };
test('传送带：正着走七秒多送到门口码好；倒过来全回到机器跟前，一块不少；再正过来又都送出去', () => {
  const S = world(), B = new Belt(S, { x: 1 + A.PRESS_AT.out[0], y: 0.6, z: S.grid.Z(15.3) }); B.build(); S.items.pools.brick.alloc = () => 0; assert.ok(B.slide > 3 && B.slide < 6.5, `滑道 ${B.slide.toFixed(1)} 米`); assert.ok(Math.abs(B.len - 18.4) < 0.01);
  const l = B.add('brick'); let t = 0; while (l.belt === 'ride' && t < 30) { step(B, S, 1 / 60); t += 1 / 60; } assert.equal(l.belt, 'door'); assert.ok(t > 6.5 && t < 11, `路上 ${t.toFixed(1)} 秒`); for (let i = 0; i < 9; i++) { B.add('brick'); step(B, S, 1); } step(B, S, 10); assert.equal(B.pile(), 10); const d = Math.max(...S.items.loose.map((q) => Math.hypot(q.x - B.piles.door.x, q.z - B.piles.door.z))); assert.ok(d < 1.2, '码在一起');
  B.flip('foreman', -1); step(B, S, 25); assert.equal(B.pile(), 0); assert.equal(B.piles.back.list.length, 10); assert.equal(S.items.loose.length, 10); assert.ok(S.items.loose.every((q) => q.z > B.z0 - 4)); B.add('junk'); step(B, S, 4); assert.equal(B.piles.back.list.length, 11, '倒着转的时候新印的也堆在跟前');
  B.flip('me', 1); step(B, S, 25); assert.equal(B.pile(), 11); S.items.loose.splice(0, 3).forEach((q) => { q.gone = true; }); step(B, S, 1); assert.equal(B.pile(), 8, '拿走三块，剩下的补位'); assert.deepEqual(S.bus.log.map((e) => e[1].by), ['foreman', 'me']); assert.notDeepEqual(slotAt(0), slotAt(12));
});
test('人踩上去：顺着每秒多走 1.1 米，倒过来就反过来；别处落在带子上的货也跟着走，到头放在砖堆边上', () => {
  const S = world(), B = new Belt(S, { x: 3, y: 0.6, z: S.grid.Z(15.3) }); B.build(); const P = S.player.pos; P.x = B.x; P.z = 0; step(B, S, 1); assert.ok(Math.abs(P.z + PRESS.belt.me) < 0.05, P.z); B.flip('foreman', -1); step(B, S, 1); P.z = 0; step(B, S, 1); assert.ok(Math.abs(P.z - PRESS.belt.me) < 0.05, P.z); B.flip('me', 1); step(B, S, 1);
  S.items.loose.push({ type: 'cash', it: { type: 'cash' }, x: B.x + 0.2, y: 0, z: 2, yaw: 0, rest: true, hold: 0, r: 0.14, h: {} }); step(B, S, 9); const l = S.items.loose[0]; assert.equal(l.belt, 'done'); assert.ok(Math.abs(l.x - B.x) > 1 && l.z < B.z1 + 0.6);
});
test('工头：响铃六秒从东门进来，走到道杆扳 1.2 秒；你扳回来八秒后再去；放倒歇六秒', () => {
  const S = world(), B = new Belt(S, { x: 3, y: 0.6, z: S.grid.Z(15.3) }); B.build(); const M = new Foreman(S, B); M.build(); const go = (sec, until) => { let t = 0; for (; t < sec; t += 1 / 60) { S.t += 1 / 60; M.update(1 / 60, true); if (M.g && !(M.g.stun > 0)) M.drive(M.g, 1 / 60); B.update(1 / 60, true); if (until?.()) break; } return t; };
  go(3); assert.equal(M.g, null, '没响铃不来'); S.alarm = true; const come = go(20, () => M.g); assert.ok(Math.abs(come - PRESS.foreman.at) < 0.1); assert.ok(M.g.x > 15, '东门'); assert.equal(M.g.state, 'sleep'); const back = go(30, () => B.dir < 0); assert.ok(B.dir < 0 && back > 4 && back < 12, `又走又扳 ${back.toFixed(1)} 秒`);
  go(2); B.flip('me', 1); M.again(); const again = go(30, () => B.dir < 0); assert.ok(again > PRESS.foreman.again + 1 && again < PRESS.foreman.again + 6, `再来 ${again.toFixed(1)} 秒`); B.flip('me', 1); M.again(); M.guard(M.g, 'down'); assert.equal(M.st, 'down'); go(5.5); assert.ok(B.dir > 0); go(20, () => B.dir < 0); assert.ok(B.dir < 0); M.g.state = 'chase'; M.guard(M.g, 'up'); assert.equal(M.g.state, 'sleep');
});

// ---------------------------------------------------------------- 地图、模型、话
test('地图：带子从机器背后直通正门，道杆够得着，三卷纸都在印刷间', () => {
  const [[ax, az], [bx, bz]] = MINT.belt.path; assert.equal(ax, bx); assert.equal((az - bz) * 2 > 18, true); assert.ok(Math.abs(MINT.press.at[1] - az) * 2 < 2.2); const r = MINT.rooms.find((q) => q.id === 'press').r; for (const [x, z] of [...MINT.rolls, MINT.press.stop]) assert.ok(x >= r[0] && x <= r[2] + 1 && z >= r[1] && z <= r[3] + 1); assert.equal(MINT.rolls.length, PRESS.rolls);
  assert.equal(SPECIALS.mint.show, 'mint'); assert.equal(SAY.mint.teach.length, 3); for (const k of ['shake', 'smoke', 'jam', 'back', 'out', 'left']) assert.equal(SAY.mint[k].length, 2, k);
});
test('模型：面数在单子上，工头能动，广场那台四次绘制以内', () => {
  const D = A.drafts(); assert.ok(tris(D.body) + tris(D.head) + tris(D.needle) + tris(D.roller) * 3 <= 5000, '印钞机'); for (const id of ['stopbtn', 'lever', 'inkvat', 'drying']) assert.ok(tris(D[id]) <= 1500, `${id} ${tris(D[id])}`); assert.ok(tris(A.brickGeo()) <= 400 && tris(A.junkGeo()) <= 700, `砖 ${tris(A.brickGeo())} 花票 ${tris(A.junkGeo())}`); for (const id in A.MAKE) assert.ok(A.MAKE[id](), id);
  const c = A.makeForeman(); assert.ok(tris(c.mesh.geometry) < 9000); c.animate(1 / 60, { speed: 1, action: 'none' }); const p = pressProp(); let n = 0, m = 0; p.root.traverse((o) => { if (o.isMesh) { n += tris(o.geometry); m++; } }); assert.ok(n <= 6000 && m <= 4, `广场印钞机 ${n} 面 ${m} 次`); for (let i = 0; i < 8; i++) p.print(i);
});

test('工头左手拎扳手，右手跟着杆头从远到近', async () => {
  const { B } = await import('../src/art/characterKit.js'), { Vector3 } = await import('three'), { SKIN } = await import('../src/data/tune/skin.js');
  for (const local of [false, true]) {
    const c = A.makeForeman(local); c.pose = A.FORE.pull; const hand = new Vector3(...SKIN.who.foreman.palm);
    for (let i = 0; i < 72; i++) {
      c.tug = i / 72; c.animate(1 / 60, { duty: 'sleep' }); c.root.updateMatrixWorld(true);
      assert.ok(c.tool.getWorldPosition(new Vector3()).distanceTo(c.bones[B.handL].localToWorld(hand.clone())) < 1e-5);
      // 扳道杆的球心在杆轴上方 .724 米、后方 .116 米，半径 .12 米。头一截是从身侧抬手。
      const a = -.5 + c.tug * .35, knob = new Vector3(-.1 + .724 * Math.sin(a) - .116 * Math.cos(a), A.ARM_Y + .724 * Math.cos(a) + .116 * Math.sin(a), .853);
      if (i >= 18) assert.ok(c.bones[B.handR].localToWorld(hand.clone()).distanceTo(knob) < .12, i);
    }
    c.mesh.geometry.dispose();
  }
});
