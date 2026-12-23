// 评审里抓到过的 bug，一条一个
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld, Human, run } from './helper.js';
import { F, DISH_R, CONTRACT_T, CRAVE, COLORS } from '../public/shared/constants.js';
import { BOT_ID } from '../public/shared/sim.js';
import { newVehicle, stepVehicle } from '../public/shared/vehicle.js';
import { Terrain, makeHub } from '../public/shared/terrain.js';

test('鱼钩：不管怎么一点点刨，挖够了一定会松动', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const w = makeWorld({ seed }); new Human(w); w.team.ch = 4; w.enterHook(); const hk = w.t.hook;
    for (let n = 0; n < 4000 && !w.hook.on; n++) { const a = w.rnd() * 6.28, r = Math.sqrt(w.rnd()) * 6.2; w.t.dig(hk.x + Math.cos(a) * r, hk.z + Math.sin(a) * r, 1.2, 0.07, [1, 1, 1, 0]); if (n % 3 === 0) w.stepHook(1 / 30), w.tick++; }
    for (let n = 0; n < 40; n++) { w.tick++; w.stepHook(1 / 30); }
    assert.ok(w.hook.on, `seed ${seed} 卡在 ${w.hook.reveal}`);
  }
});

test('被埋后连按空格能出来，并且会通知客户端', () => {
  const w = makeWorld({ seed: 5 }), a = new Human(w, 1, 'A'), b = new Human(w, 2, 'B'); run(w, 1.5, () => { a.step(); b.step(); });
  w.bury_(w.players.get(2), w.players.get(1)); assert.ok(w.players.get(2).buriedT > 0);
  for (let i = 0; i < 6; i++) { w.onMessage(2, { t: 'mash' }); run(w, 0.1, () => { a.step(); b.step(); }); }
  assert.equal(w.players.get(2).buriedT > 0, false); run(w, 0.2); assert.equal(w.count('unbury'), 1);
});

test('抱着的人离开时，抱人的那边会收到放手消息', () => {
  const w = makeWorld({ seed: 5 }), a = new Human(w, 1, 'A'); w.addPlayer(BOT_ID, { name: '小铲', bot: true }); run(w, 1.5, () => a.step());
  const p = w.players.get(1), q = w.players.get(BOT_ID); Object.assign(q, { x: p.b.x, z: p.b.z, y: p.b.y - 1, immune: 0 }); assert.ok(w.grab(p, q));
  w.removePlayer(BOT_ID); run(w, 0.2); assert.equal(p.holds, 0); const n = w.log.map((e) => e.n); assert.ok(n.indexOf('ungrab') >= 0 && n.indexOf('ungrab') < n.indexOf('leave'));
});

test('挖滑道时不会把前面颠起来的货吸进斗里', () => {
  let n = 0, rolled = 0;
  for (let seed = 1; seed <= 10; seed++) {
    let got = 0; const w = makeWorld({ seed }), h = new Human(w), S = w.start, hub = w.t.hub, c = Math.cos(S.a), s = Math.sin(S.a); run(w, 1.5, () => h.step()); h.tp(hub.x + c * 35.5, hub.z + s * 35.5);
    run(w, 14, () => { h.f = F.DIG; const d = h.face(hub.x + c * 12, hub.z + s * 12); if (d < 2) { h.stop(); h.f = 0; } h.step(); if (w.players.get(1).carry.some((i) => i.type === 'toilet' || i.type === 'melon')) got = 1; }); n += got;
    if (w.log.some((e) => e.n === 'sale' && /toilet|melon/.test(e.d.type))) rolled++;
  }
  assert.ok(n <= 3, `${n}/10 局被吸进斗里`); assert.ok(rolled >= 5, `自己滚进去的 ${rolled}/10`);
});

test('按着跳也能从深坑里爬出来', () => {
  for (const mode of ['w', 'tap', 'hold']) {
    const t = new Terrain(7), v = newVehicle(); const x = 24, z = 18;
    for (let i = 0; i < 400; i++) { const a = i * 0.7, r = (i % 10) * 0.28; t.dig(x + Math.cos(a) * r, z + Math.sin(a) * r, 1.6, 0.12, [2, 2, 2, 0]); t.slump(3000); }
    const depth = t.height(x, z, t.h0) - t.height(x, z); assert.ok(depth > 5, `坑只有 ${depth}`);
    Object.assign(v, { x, z, y: t.height(x, z), ground: true }); let k = 0;
    for (; k < 30 * 20; k++) { stepVehicle(v, { mx: 1, mz: 0, aim: 1.57, jump: mode === 'hold' || (mode === 'tap' && k % 12 === 0), slow: 0 }, 1 / 30, t, []); if (v.x - x > 9) break; }
    assert.ok(v.x - x > 9, `${mode}：20 秒没爬出来`);
  }
});

test('第二个班次蛤总在低处，四周大多能修出下坡路', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const t = new Terrain(seed); t.hub = makeHub(t, 0); const hub = makeHub(t, 1); assert.ok(hub.lift < 0, 'seed ' + seed);
    t.quake(seed * 77 + 1, hub, 0.3, null); let ok = 0, n = 0;
    for (let a = 0; a < 6.28; a += 0.2) for (const r of [24, 30, 36]) { const x = hub.x + Math.cos(a) * r, z = hub.z + Math.sin(a) * r; if (Math.hypot(x, z) > 50) continue; n++; if (t.height(x, z) - hub.y > (r - DISH_R) * 0.07) ok++; }
    assert.ok(ok / n > 0.4, `seed ${seed} 只有 ${ok}/${n}`);
  }
});

test('做不完的合同会过期；蛤总会点菜，点中了双倍', () => {
  const w = makeWorld({ seed: 5 }), h = new Human(w); run(w, 10, () => h.step()); const c = w.contract; assert.ok(c); w.shiftT = 0; c.t = CONTRACT_T - 0.5; run(w, 1); assert.notEqual(w.contract, c);
  w.craveCd = 0; w.phase = 'dig'; run(w, 0.3); assert.ok(w.crave, '应该点菜'); assert.equal(w.count('crave'), 1);
  const type = w.crave.type, val = (want) => { const it = w.addItem(w.makeItem(type, 0, 5, 0, 1)); it.sh = 0; it.lastBy = 1; if (!want) w.crave = null; w.chainT = -99; const e0 = w.team.earned; w.sell(it, false); return w.team.earned - e0; };
  const hi = val(true); assert.equal(w.crave, null); const lo = val(false); assert.ok(Math.abs(hi - lo * CRAVE.mult) <= 2, `${hi} / ${lo}`);
});

test('连锁：几秒内接连进嘴倍率递增，弹窗里的算术对得上', () => {
  const w = makeWorld({ seed: 5 }); new Human(w); w.addPlayer(BOT_ID, { name: '小铲', bot: true }); run(w, 1);
  for (const by of [1, 1, 1, BOT_ID, 0]) { const it = w.addItem(w.makeItem('melon', 0, 5, 0, 1)); it.sh = 0; it.lastBy = by; w.sell(it, false); }
  run(w, 0.2); const S = w.log.filter((e) => e.n === 'sale').map((e) => e.d); assert.equal(S.length, 5); assert.ok(S[0].mult < S[1].mult && S[1].mult < S[2].mult);
  for (const s of S) assert.ok(Math.abs(s.base * s.mult * (s.fever ? 2 : 1) - s.total) <= 2, JSON.stringify(s));
});

test('宝贝雨大多落在岛上', () => {
  for (const k of [0, 1, 2]) {
    let sea = 0, all = 0;
    for (const seed of [2, 5, 9]) { const w = makeWorld({ seed }); new Human(w); for (let i = 0; i < k; i++) w.doQuake(); w.sneeze(); const ids = [...w.items.values()].filter((i) => i.rain).map((i) => i.id), wet = new Set(); all += ids.length; run(w, 20, () => { for (const id of ids) { const i = w.items.get(id); if (i && Math.hypot(i.x, i.z) > 63) wet.add(id); } }); sea += wet.size; }
    assert.ok(sea / all < 0.3, `第 ${k + 1} 班 ${sea}/${all} 掉海里`);
  }
});

test('卖出过东西才算老存档，否则重进还有新手开场', () => {
  assert.ok(makeWorld({ seed: 5, save: { v: 1, money: 0, earned: 0, ch: 1 } }).start); assert.ok(!makeWorld({ seed: 5, save: { v: 1, money: 10, earned: 90, ch: 1 } }).start);
});

test('自己选的颜色进游戏后还在；小铲避开这个颜色；乱填的颜色不收', () => {
  for (const c of COLORS) { const w = makeWorld({ seed: 5 }), p = w.addPlayer(1, { name: '甲', color: c, hat: 'cone' }), b = w.addPlayer(BOT_ID, { bot: true, color: 0x3ccf6d }); assert.equal(p.color, c); assert.notEqual(b.color, c); assert.ok(COLORS.includes(b.color)); }
  const w = makeWorld({ seed: 5 }); for (const c of [0x123456, 'red', -1, null, NaN]) assert.ok(COLORS.includes(w.addPlayer(w.players.size + 1, { color: c }).color));
});

test('过百万的存档读回来钱还在', () => {
  const w = makeWorld({ seed: 5, save: { ch: 5, earned: 5.2e6, money: 2.5e6, best: 1.3e6, skin: true } }); assert.deepEqual([w.team.earned, w.team.money, w.team.best, w.fresh], [5.2e6, 2.5e6, 1.3e6, false]);
  const bad = makeWorld({ seed: 5, save: { money: 'x', earned: NaN, best: -3 } }); assert.deepEqual([bad.team.earned, bad.team.money, bad.team.best], [0, 0, 0]);
});

test('抓起和扔出挤在同一个快照里，编号也对得上', () => {
  const w = makeWorld({ seed: 5 }), a = new Human(w, 1, 'A'), b = new Human(w, 2, 'B'); run(w, 1.5, () => { a.step(); b.step(); });
  const p = w.players.get(1), q = w.players.get(2); q.x = p.b.x; q.z = p.b.z; q.y = p.b.y - 1; q.immune = 0; let ev = null; const emit = w.emit.bind(w); w.emit = (n, d) => { if (n === 'grab') ev = d; emit(n, d); };
  const e0 = q.epoch; assert.ok(w.grab(p, q)); assert.equal(ev.e, e0 + 1); w.doFling(p, 1, [0, 0.6, 0.8]); assert.equal(Math.max(b.e, ev.e), q.epoch, '先到的冲量和后到的事件合起来就是服务器的编号');
});

test('地鼠王：轻拍挡不住重击；小铲不在半空截弹药', () => {
  const w = makeWorld({ seed: 5 }), h = new Human(w), b = w.addPlayer(BOT_ID, { bot: true }); w.team.ch = 2; w.team.up.drill = 1; w.team.earned = 8499; w.earn(5); run(w, 1.2, () => h.step()); assert.equal(w.phase, 'boss');
  const m = w.king, hp = m.hp; m.cd = 0; w.hurtMole(m, 0.35, b); w.hurtMole(m, 4, w.players.get(1)); assert.ok(Math.abs(hp - m.hp - 4.35) < 1e-6); w.hurtMole(m, 1, w.players.get(1)); assert.ok(Math.abs(hp - m.hp - 4.35) < 1e-6, '更轻的还在冷却');
  assert.equal(w.scoop(b, w.addItem(w.makeItem('skull', b.x, b.y + 2, b.z, 1))), false);
});

test('没有大金球就不出大金球合同；球没了合同作废', () => {
  for (let seed = 1; seed <= 6; seed++) { const w = makeWorld({ seed }); w.team.ch = 3; for (let i = 0; i < 40; i++) { w.contract = null; w.nextContract(); assert.notEqual(w.contract?.id, 'goldstick'); } }
  const w = makeWorld({ seed: 1 }); w.contract = { id: 'goldstick', t: 0 }; assert.equal(w.teamMsg().ct, CONTRACT_T); w.doQuake(); assert.notEqual(w.contract?.id, 'goldstick');
});
