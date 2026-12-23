import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld, Human, run } from './helper.js';
import { F, ITEMS } from '../public/shared/constants.js';
import { BOT_ID } from '../public/shared/sim.js';
import { encode, decode } from '../public/shared/protocol.js';
import { flingDir, flingSpeed, arcPoints } from '../public/shared/rules.js';

const sane = (w) => {
  for (const it of w.items.values()) { assert.ok(Number.isFinite(it.x + it.y + it.z), 'NaN ' + it.type); if (it.st === 'loose') assert.ok(it.y > w.t.height(it.x, it.z) - 1.5, `${it.type} 掉进地里`); }
  for (const p of w.players.values()) assert.ok(Number.isFinite(p.x + p.y + p.z), 'NaN player');
};

for (const seed of [3, 11]) test(`浸泡：小铲带着挂机玩家自己干活 150 秒（seed ${seed}）`, () => {
  const w = makeWorld({ seed }), h = new Human(w); w.addPlayer(BOT_ID, { name: '小铲', bot: true });
  run(w, 150, (s) => { h.step(); if ((s * 30) % 60 < 1) sane(w); });
  assert.ok(w.count('sale') >= 2, `应该有成交，实际 ${w.count('sale')}`); assert.ok(w.team.earned > 0); assert.ok(w.items.size < 80, '物品不能无限堆积');
});

test('开场滑道：挖通土埂后马桶自己滚进蛤总嘴里，修路的人分钱', () => {
  const w = makeWorld({ seed: 5 }), h = new Human(w), S = w.start, hub = w.t.hub, c = Math.cos(S.a), s = Math.sin(S.a);
  run(w, 1.5, () => h.step()); h.tp(hub.x + c * 40, hub.z + s * 40);
  run(w, 16, () => { h.f = F.DIG; h.inp.slow = 0.4; const d = h.face(hub.x + c * 12, hub.z + s * 12); if (d < 1.5) { h.stop(); h.f = 0; } h.b = [h.v.x - c * 3, w.t.height(h.v.x - c * 3, h.v.z - s * 3), h.v.z - s * 3]; h.step(); });
  h.tp(hub.x + c * 30 - s * 12, hub.z + s * 30 + c * 12); h.stop(); h.f = 0; run(w, 25, () => h.step());
  const sales = w.log.filter((e) => e.n === 'sale'); assert.ok(sales.some((e) => e.d.type === 'toilet'), '马桶应该滚进去'); assert.ok(sales.some((e) => e.d.eng.some((q) => q.id === 1 && q.amt > 0)), '应该给修路者分账');
});

test('抛物线预览和真实落点一致', () => {
  for (const [type, c, pitch, yaw] of [['duck', 1, -0.3, 2], ['melon', 1, -0.4, 3], ['toilet', 1, -0.3, 0], ['ufo', 0.25, -0.6, 2]]) {
    const w = makeWorld({ seed: 5 }); w.addPlayer(1, { name: 'a' }); const p = w.players.get(1); run(w, 1); Object.assign(p, { x: 25, z: 20, y: w.t.height(25, 20), yaw, aim: yaw }); const s = Math.sin(yaw), k = Math.cos(yaw); Object.assign(p.b, { x: 25 + s * 0.4, y: p.y + 5, z: 20 + k * 0.4 });
    const it = w.addItem(w.makeItem(type, p.x, p.y + 4, p.z, 1)); assert.ok(w.scoop(p, it)); const d = flingDir(yaw, pitch), v = flingSpeed(it.def.w, c, 0), arc = arcPoints(w.t, p.b.x, p.b.y + 0.5, p.b.z, d[0] * v, d[1] * v, d[2] * v, it.def.grav || 1), e = arc.at(-1);
    w.doFling(p, c, d); for (let n = 0; n < 900; n++) { w.step(); if (it.ground || it.st !== 'loose') break; }
    assert.ok(Math.hypot(e[0] - it.x, e[2] - it.z) < 1.6, `${type} 预测 ${e} 实际 ${it.x},${it.y},${it.z}`);
  }
});

test('铲人、扔人、挣脱', () => {
  const w = makeWorld({ seed: 5 }), a = new Human(w, 1, 'A'), b = new Human(w, 2, 'B'); run(w, 1.5, () => { a.step(); b.step(); });
  a.tp(26, 20); b.tp(26, 24.2); a.inp.aim = 0; a.tg = ['p', 2]; a.f = F.DIG; a.b = [26, w.t.height(26, 24.2) + 0.8, 24.2]; run(w, 1.2, () => { a.step(); b.step(); });
  const P = w.players.get(1), Q = w.players.get(2); assert.equal(P.holds, 2); assert.equal(Q.heldBy, 1);
  a.f = 0; w.onMessage(1, { t: 'fling', c: 1, d: flingDir(1, -0.2) }); const x0 = Q.x, z0 = Q.z; assert.equal(Q.heldBy, 0); run(w, 2.5, () => { a.step(); b.step(); });
  assert.ok(Math.hypot(b.v.x - x0, b.v.z - z0) > 8, `应该飞出去 8 米以上：${Math.hypot(b.v.x - x0, b.v.z - z0)}`);
  Q.immune = 0; const y = w.players.get(2); a.tp(b.v.x, b.v.z - 4); a.tg = ['p', 2]; a.f = F.DIG; a.b = [y.x, y.y + 0.8, y.z]; run(w, 1.2, () => { a.step(); b.step(); }); assert.equal(P.holds, 2, '再抓一次');
  for (let i = 0; i < 3; i++) { w.onMessage(2, { t: 'honk' }); run(w, 0.4, () => { a.step(); b.step(); }); } assert.equal(Q.heldBy, 0, '三声喇叭应挣脱');
});

test('商店：离得远不能买，钱不够不能买，买了扣钱涨价', () => {
  const w = makeWorld({ seed: 5 }), h = new Human(w), T = w.team, s = w.t.hub.shop; run(w, 1.5, () => h.step()); T.money = 1000; T.ch = 3; h.tp(40, 10); h.step(); w.onMessage(1, { t: 'buy', id: 'bucket' }); assert.equal(T.up.bucket, 0);
  h.tp(s.x, s.z); h.step(); const c = w.price('bucket'); w.onMessage(1, { t: 'buy', id: 'bucket' }); assert.equal(T.up.bucket, 1); assert.equal(T.money, 1000 - c); assert.ok(w.price('bucket') > c);
  T.money = 0; w.onMessage(1, { t: 'buy', id: 'drill' }); assert.equal(T.up.drill, 0); w.onMessage(1, { t: 'buy', id: '__proto__' }); w.onMessage(1, { t: 'buy', id: 'constructor' }); assert.equal(T.money, 0);
});

test('乱七八糟的客户端消息不会弄坏世界', () => {
  const w = makeWorld({ seed: 5 }), h = new Human(w); run(w, 1, () => h.step());
  const junk = [null, 1, 'x', [], {}, { t: 'p' }, { t: 'p', e: h.e, v: [NaN, 1e99, 'x'], b: [NaN, NaN, NaN], a: 'q', g: [{}, {}] }, { t: 'p', e: h.e, v: [1e9, 1e9, 1e9, 1e9, 1e9, 1e9, 1e9] }, { t: 'fling', c: 99, d: [NaN, 0, 0] }, { t: 'fling', c: 1, d: [0, 0, 0] }, { t: 'dyn', d: ['a', null, 1] }, { t: 'buy' }, { t: 'hat', id: 'nope' }, { t: 'chat', s: 'x'.repeat(5000) }, { t: 'chat', s: { a: 1 } }, { t: 'quick', i: 99 }, { t: '__proto__' }, { t: 'ping', n: 1, p: 'x' }];
  for (const j of junk) { w.onMessage(1, j); w.onMessage(999, j); w.step(); } run(w, 3, () => h.step()); sane(w); for (const e of w.log) if (e.n === 'chat') assert.ok(e.d.s.length <= 60);
});

test('协议：地形二进制往返一致，全量地形可重建', () => {
  const w = makeWorld({ seed: 5 }), h = new Human(w); w.addPlayer(BOT_ID, { name: '小铲', bot: true }); run(w, 20, () => h.step());
  const m = w.fullTerrain(), d = decode(encode(m)); assert.equal(d.reset, m.reset); assert.equal(d.c.length, m.c.length); for (let i = 0; i < m.c.length; i++) { assert.equal(d.c[i], m.c[i]); assert.equal(d.h[i], m.h[i]); assert.equal(d.pk[i], m.pk[i]); }
  for (let i = 0; i < m.c.length; i++) assert.ok(Math.abs(m.h[i] / 100 - w.t.h[m.c[i]]) < 0.011);
  const o = { t: 's', k: 3, P: [], I: [] }; assert.deepEqual(decode(encode(o)), o); assert.ok(Object.keys(ITEMS).length >= 16);
});
