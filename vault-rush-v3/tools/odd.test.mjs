// 怪操作：换货换到一半走开、背着货开走、蓄着力暂停、扑车时金条还在半空、开走后再暂停、同时开两页。
// 一个浏览器里挨个试（约半分钟；没有浏览器的机器设 NOBROWSER=1 跳过）。node --test tools/odd.test.mjs
import t from 'node:test'; import a from 'node:assert/strict';
import { openGame } from './bot-heist.mjs';

/** 装进页面的小工具 */
function kit() {
  const V = globalThis.__vr, K = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false };
  const nap = (ms) => new Promise((r) => { setTimeout(r, ms); }), tick = (n = 1, o = {}) => { V.input.bot = { ...K, ...o }; for (let i = 0; i < n; i++) V.step(1 / 30); };
  const begin = async (o) => { while (V.switching) await nap(10); await V.debug.start({ tier: 1, seed: 5, ...o }); tick(3); return V.cur; };
  const put = (x, z) => { const P = V.cur.player; P.pos.x = x; P.pos.z = z; P.vx = P.vz = 0; P.inv = 9; }, make = (type) => { const S = V.cur, p = S.player.pos; return S.take.make(type, { kind: 'test', how: 'hand', x: p.x, z: p.z }); };
  const fill = (type, k) => { let n = 0; while (n < k && V.cur.van.load(make(type))) n++; return n; };
  const stack = (n) => (V.cur.player.held = { kind: 'stack', bars: Array.from({ length: n }, () => ({ h: V.cur.items.make('gold'), it: make('gold'), j: 0, pop: 0 })), pend: 0, top: null, tx: 0, tz: 0, vx: 0, vz: 0, creak: 0, danger: 0, live: true });
  const golds = () => V.cur.run.cargo.filter((c) => c.type === 'gold').length; globalThis.__odd = { V, nap, tick, begin, put, make, fill, stack, golds };
}
/** 车满了、里头一台提款机：抱一摞金条靠到车尾，头一根落上去的那一帧起，车上就不许比原来少 */
async function swap() {
  const { begin, put, make, fill, stack, tick, golds } = __odd, out = [];
  for (const [place, n] of [['savings', 12], ['central', 14], ['reserve', 16]]) {
    const S = await begin({ place, gear: { cargo: 3 } }), V = S.van.at; put(V.x, V.rear + 7); S.van.load(make('atm')); fill('diamond', 400); const v0 = S.van.value; stack(n); put(V.x, V.rear + 1.5); let low = v0, first = 0, k = 0;
    while (S.player.held && k++ < 200) { tick(1); if (golds()) { if (!first) first = golds(); low = Math.min(low, S.van.value); } } out.push([place, first > 1, low >= v0, S.van.value > v0, S.van.full <= S.van.total + 1e-6]);
  }
  // 整垛钞票靠背包里的钻石一起算才换得进：装上那一刻背包跟着卸
  { const S = await begin({ place: 'central', gear: { cargo: 3, bag: 5 } }), V = S.van.at, P = S.player; put(V.x, V.rear + 7); fill('gold', 400); const v0 = S.van.value; out.push(S.carry.square(-1, 'van') === -1 && S.van.value === v0); }
  return out;
}
/** 空着手、背包里有货，从驾驶座开走：提示说清是背包、值多少钱，并且要多按一会儿 */
async function door() {
  const { begin, put, make, fill, tick } = __odd, S = await begin({ place: 'corner' }), d = S.grid.van.door, P = S.player, out = {}; fill('watch', 4); const n = async () => { let k = 0; while (S.phase === 'play' && k < 90) { put(d.x, d.z); tick(1, { action: true }); k++; } return k; }; put(d.x, d.z); tick(3);
  out.clean = S.hud.e.tip.textContent; for (let i = 0; i < 3; i++) P.stow(make('jewel')); put(d.x, d.z); tick(3); out.bag = S.hud.e.tip.textContent; out.worth = P.bagValue(); out.frames = await n(); return out;
}
/** 蓄着力、按着放下键时暂停：回来以后东西还在身上 */
async function pause() {
  const { V, begin, put, make, tick, stack, nap } = __odd, out = {}, S = await begin({ place: 'corner' }), P = S.player, v = S.van.at, hold = async () => { await V.pause(true); await nap(30); tick(2); V.ui.closeAll(); await V.pause(false); tick(6); };
  put(v.x, v.rear + 9); S.items.drop(make('coin'), P.pos.x, 0.6, P.pos.z + 0.5, 0, 0, 0); tick(30); tick(3, { action: true }); tick(30); out.sack = P.held?.kind; tick(12, { throw: true }); out.charge = P.charge > 0.2; const lie = () => S.items.loose.filter((l) => l.type === 'coin').length, n0 = lie(); await hold(); out.keep = [P.held?.kind, P.held?.h?.length, P.charge, lie() - n0]; /* 地上本来就有几袋，只比多没多 */
  P.held = null; stack(3); S.mods.list.push({ aim: () => null }); (S.mods.on.aim ||= []).push(S.mods.list.at(-1)); tick(3, { throw: true }); await hold(); out.stack = P.held?.bars?.length; return out;
}
/** 保安在身后，最后一根还在往怀里飞就扑车：那根也得上车 */
async function leap() {
  const { begin, put, make, tick, golds } = __odd, out = [];
  for (const n of [1, 2]) {
    const S = await begin({ place: 'corner' }), P = S.player, v = S.van.at; put(v.x, v.rear + 3.1); /* 刚好在卸货圈外、扑得到车 */ for (let i = 0; i < n; i++) S.items.drop(make('gold'), v.x + 0.1 * i, 0, v.rear + 3.8, 0, 0, 0, { rest: true, hold: 0 });
    let k = 0; while (!(P.held?.pend > 0 && P.held.pend + P.held.bars.length === n) && k++ < 90) { P.inv = 9; tick(1, { action: true }); } const air = P.held?.pend; S.carry.boardAll(); const got = golds(); tick(20); out.push([n, air > 0, got, golds(), S.items.loose.filter((l) => l.type === 'gold' && Math.hypot(l.x - v.x, l.z - v.rear) < 5).length, S.items.fly.length === 0]);
  }
  return out;
}
/** 车开动了、被抓的镜头里按暂停：打不开；能动的时候照样能停 */
async function late() {
  const { V, begin, fill, tick, nap } = __odd, out = [], fin = V.finishHeist; V.finishHeist = () => {};
  for (const how of ['play', 'leave', 'bust']) { const S = await begin({ place: 'corner' }); fill('watch', 10); if (how === 'leave') S.leave('door'); if (how === 'bust') S.busted(S.guards.spawn('guard', S.player.pos.x + 0.6, S.player.pos.z)); tick(3); await V.pause(true); await nap(30); out.push([how, V.paused]); V.ui.closeAll(); await V.pause(false); }
  V.finishHeist = fin; return out;
}
t('怪操作：五种都不吃亏', { skip: process.env.NOBROWSER ? '没有浏览器' : false, timeout: 240000 }, async () => {
  const g = await openGame({ params: 'debug&fresh&q=low&noloop&norender' }), R = {}; try { await g.page.evaluate(kit); for (const f of [swap, door, pause, leap, late]) R[f.name] = await g.page.evaluate(f); } finally { await g.close(); }
  a.deepEqual(R.swap, [['savings', true, true, true, true], ['central', true, true, true, true], ['reserve', true, true, true, true], true], '换货：[哪家, 头一帧就卸了好几根, 中途没亏过, 最后赚, 没超载]');
  a.match(R.door.clean, /已装/); a.match(R.door.bag, /背包里的带不走/); a.ok(R.door.bag.includes(R.door.worth.toLocaleString('en-US')) || /万/.test(R.door.bag), R.door.bag); a.ok(R.door.frames > 36, `要丢东西的得多按一会儿，只按了 ${R.door.frames} 帧`);
  a.equal(R.pause.sack, 'sack'); a.ok(R.pause.charge); a.deepEqual(R.pause.keep, ['sack', 1, 0, 0], '蓄着力暂停，钱袋还在肩上'); a.equal(R.pause.stack, 3, '按着放下键暂停，金条还在怀里');
  a.deepEqual(R.leap, [[1, true, 1, 1, 0, true], [2, true, 2, 2, 0, true]], '扑车：半空那根也上车'); a.deepEqual(R.late, [['play', true], ['leave', false], ['bust', false]]); a.deepEqual(g.errors, []);
});

t('同时开两页：甲正打着，乙开机不替它收尾；甲关掉以后才收', { skip: process.env.NOBROWSER ? '没有浏览器' : false, timeout: 240000 }, async () => {
  const Q = 'debug&q=low&noloop&norender', g = await openGame({ params: Q }), see = (p) => p.evaluate(() => { const d = __vr.state.d; return [d.stat.quits, !!d.out]; });
  const boot = async () => { const p = await g.ctx.newPage(); p.setDefaultTimeout(60000); await p.goto(g.host.url + '?' + Q); await p.waitForFunction(() => globalThis.__vr?.cur && !__vr.switching && !document.getElementById('boot'), null, { timeout: 90000 }); return p; };
  try {
    const A = g.page; await A.evaluate(async () => { const V = __vr; await V.debug.start({ place: 'corner', seed: 5, tier: 1 }); while (V.switching) await new Promise((r) => { setTimeout(r, 10); }); });
    const B = await boot(); a.deepEqual(await see(B), [0, true], '乙开机：没记退出，“出门了”还在'); await B.close();
    await A.reload(); await A.waitForFunction(() => globalThis.__vr?.cur && !__vr.switching && !document.getElementById('boot'), null, { timeout: 90000 }); a.deepEqual(await see(A), [1, false], '甲自己刷新：照样算退出一次');
    await A.evaluate(async () => { const V = __vr; await V.debug.start({ place: 'corner', seed: 6, tier: 1 }); while (V.switching) await new Promise((r) => { setTimeout(r, 10); }); }); const C = await g.ctx.newPage(); await A.close(); await C.goto(g.host.url + '?' + Q); await C.waitForFunction(() => globalThis.__vr?.cur && !__vr.switching && !document.getElementById('boot'), null, { timeout: 90000 }); a.deepEqual(await see(C), [2, false], '甲关掉以后再开：算退出');
    a.deepEqual(await C.evaluate(async () => { const V = __vr; await V.debug.start({ place: 'corner', seed: 7, tier: 1 }); while (V.switching) await new Promise((r) => { setTimeout(r, 10); }); const q = async () => (await navigator.locks.query()).held.length, on = await q(), S = V.cur; for (let i = 0; i < 4 && V.cur === S; i++) { S.quit(); await new Promise((r) => { setTimeout(r, 200); }); } while (V.switching) await new Promise((r) => { setTimeout(r, 10); }); return [on, await q(), V.name]; }), [1, 0, 'street'], '回街就放锁');
  } finally { await g.close(); }
});
