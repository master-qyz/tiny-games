// 小铲的规矩：不挡路、不抢矿，但叫得来、铲得动
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld, Human, run } from './helper.js'; import { BOT_ID } from '../public/shared/sim.js'; import { stepVehicle, newVehicle } from '../public/shared/vehicle.js'; import { F, TICK } from '../public/shared/constants.js';
const H = Math.hypot;
function setup(seed = 5) { const w = makeWorld({ seed }), h = new Human(w), b = w.addPlayer(BOT_ID, { name: '小铲', bot: true }); run(w, 2, () => h.step()); return { w, h, b }; }
const put = (w, b, x, z) => Object.assign(b, { x, z, y: w.t.height(x, z), vx: 0, vy: 0, vz: 0, ground: true });
const lane = (h, b, a) => ({ fw: (b.x - h.v.x) * Math.sin(a) + (b.z - h.v.z) * Math.cos(a), rt: Math.abs((b.z - h.v.z) * Math.sin(a) - (b.x - h.v.x) * Math.cos(a)) });
// 找一条平坦的直路
function road(w) { const t = w.t; let best = null, bs = 1e9; for (let i = 0; i < 400; i++) { const a = i * 1.3, r = 18 + (i % 16), x = t.hub.x + Math.cos(i) * r, z = t.hub.z + Math.sin(i) * r; let s = 0; for (let q = 0; q < 26; q += 2) { const X = x + Math.sin(a) * q, Z = z + Math.cos(a) * q; s += H(...t.grad(X, Z, 1.2)) + (H(X, Z) > 44 || t.waterDepth(X, Z) > 0 || w.hubDist(X, Z) < 15 ? 9 : 0); } if (s < bs) { bs = s; best = { x, z, a }; } } return best; }

test('小铲站在前面：真人开过来它就让到一边', () => {
  for (const side of [0, 0.8, -1.5]) { const { w, h, b } = setup(), R = road(w), s = Math.sin(R.a), c = Math.cos(R.a); h.tp(R.x, R.z); put(w, b, R.x + s * 11 - c * side, R.z + c * 11 + s * side); let min = 99, inl = 0, n = 0;
    run(w, 2.6, () => { h.inp.aim = R.a; h.inp.mx = s; h.inp.mz = c; h.th = 1; h.step(); min = Math.min(min, H(b.x - h.v.x, b.z - h.v.z)); const L = lane(h, b, R.a); n++; if (L.fw > 0 && L.fw < 10 && L.rt < 2.8) inl++; });
    assert.ok(min > 4, `最近只剩 ${min.toFixed(2)} 米`); assert.ok(inl / n < 0.3, `${(inl / n * 100).toFixed(0)}% 的时间还在车头前`); }
});
test('就算躲不开，小铲也顶不动真人；真人之间照旧互相顶', () => {
  const { w } = setup(), R = road(w), y = w.t.height(R.x, R.z), at = () => Object.assign(newVehicle(R.x, y, R.z), { ground: true }), inp = { mx: 0, mz: 0, aim: 0 }, o = { x: R.x + 1, y, z: R.z };
  const a = at(), b = at(), c = at(), d = at(); d.bot = true; stepVehicle(a, inp, TICK, w.t, []); stepVehicle(b, inp, TICK, w.t, [{ ...o, bot: true }]); stepVehicle(c, inp, TICK, w.t, [o]); stepVehicle(d, inp, TICK, w.t, [o]);
  assert.equal(b.x, a.x); assert.ok(c.x < a.x - 0.3); assert.ok(d.x < c.x, '小铲让得更快');
  const e = at(); e.y += 2.4; e.ground = false; e.vy = -1; for (let i = 0; i < 20; i++) stepVehicle(e, inp, TICK, w.t, [{ x: R.x, y, z: R.z, bot: true }]); assert.ok(e.y > y + 1.8, '还能站在小铲头上');
});
test('真人在挖的地方小铲不凑过去：不站正前方，也不挖同一个矿', () => {
  for (const seed of [3, 5, 11]) { const { w, h, b } = setup(seed), r = w.radar(w.players.get(1)); w.time = 100; let front = 0, near = 0, n = 0; h.tp(r[0] - 5, r[1]); 
    run(w, 40, () => { h.face(r[0], r[1]); h.stop(); h.f = F.DIG; h.b = [r[0], w.t.height(r[0], r[1]), r[1]]; h.step(); n++; const L = lane(h, b, h.inp.aim); if (L.fw > 0 && L.fw < 9 && L.rt < 2.6) front++; if ((b.f & F.DIG) && H(b.b.x - r[0], b.b.z - r[1]) < 6 && !(b.tg && b.tg[0] === 'i')) near++; });
    assert.ok(front / n < 0.03, `种子 ${seed}：正前方 ${(front / n * 100).toFixed(1)}%`); assert.ok(near / n < 0.02, `种子 ${seed}：抢矿 ${(near / n * 100).toFixed(1)}%`); }
});
test('按喇叭它照样过来，冲它伸斗也铲得起来', () => {
  const { w, h, b } = setup(), R = road(w); w.time = 100; h.tp(R.x, R.z); put(w, b, R.x + Math.sin(R.a) * 16, R.z + Math.cos(R.a) * 16); h.inp.aim = R.a; w.onMessage(1, { t: 'honk' }); let near = 99; run(w, 4, () => { h.step(); near = Math.min(near, H(b.x - h.v.x, b.z - h.v.z)); }); assert.ok(near < 7, `只来到 ${near.toFixed(1)} 米外`);
  const got = run(w, 3, () => { h.face(b.x, b.z); h.stop(); h.f = F.DIG; h.tg = ['p', b.id]; h.b = [b.x, b.y + 0.8, b.z]; h.step(); return !w.players.get(1).holds; }); assert.ok(got, '没铲起来');
});
test('让路不耽误正事，也不原地来回抽搐', () => {
  let flips = 0, got = 0, held = 0; const seeds = [2, 7, 13, 21];
  for (const seed of seeds) { const { w, h, b } = setup(seed); w.time = 100; let lx = 0, lz = 0;
  run(w, 60, () => { h.stop(); h.step(); if (H(b.inp.mx, b.inp.mz) > 0.5) { if (lx * b.inp.mx + lz * b.inp.mz < -0.5) flips++; lx = b.inp.mx; lz = b.inp.mz; } if (b.carry.length > held) got++; held = b.carry.length; }); }
  flips /= seeds.length; got /= seeds.length;
  assert.ok(flips < 14, `一分钟掉头 ${flips} 次`); assert.ok(got >= 2, `一分钟只弄到 ${got.toFixed(1)} 件货`);
});
// 反复：开去矿点 → 挖 → 开回来。返回挡在车道上的占比、挖土时站在正前方的占比、每分钟抽搐（0.7 秒内反向）次数
function shift(seed, tap, sec = 60) {
  const { w, h, b } = setup(seed); w.time = 100; let mv = 0, block = 0, dg = 0, front = 0, tw = 0, lx = 0, lz = 0, lt = -9, st = 'go', t = 0, r = w.radar(w.players.get(1)), k = 0;
  run(w, sec, () => { k++; t += TICK; h.f = 0; h.b = null;
    if (st === 'go' || st === 'back') { const X = st === 'go' ? r : [w.t.hub.x + Math.cos(seed) * 20, w.t.hub.z + Math.sin(seed) * 20]; if (h.face(X[0], X[1]) < 5 || t > 9) { h.stop(); t = 0; if (st === 'go') st = 'dig'; else { st = 'go'; r = w.radar(w.players.get(1)) || r; } } }
    else { h.face(r[0], r[1]); h.stop(); if (!tap || k % 6 < 3) h.f = F.DIG; h.b = [r[0], w.t.height(r[0], r[1]), r[1]]; if (t > 6) { t = 0; st = 'back'; } }
    h.step();
    const v = H(h.v.vx, h.v.vz), I = b.inp; if (b.carry.length && w.hubDist(b.x, b.z) < 14) return;
    if (v > 3) { const L = lane(h, b, Math.atan2(h.v.vx, h.v.vz)); mv++; if (L.fw > 0 && L.fw < 10 && L.rt < 2.6) block++; } else if (st === 'dig') { const L = lane(h, b, h.inp.aim); dg++; if (L.fw > 0 && L.fw < 9 && L.rt < 2.6) front++; }
    if (H(I.mx, I.mz) > 0.5) { if (lx * I.mx + lz * I.mz < -0.3) { if (w.time - lt < 0.7) tw++; lt = w.time; } lx = I.mx; lz = I.mz; } });
  return { block: block / mv, front: front / dg, tw: tw * 60 / sec };
}
const avg = (tap) => { const R = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => shift(s, tap)); return Object.fromEntries(['block', 'front', 'tw'].map((q) => [q, R.reduce((a, r) => a + r[q], 0) / R.length])); };
test('来回开、按住挖：小铲几乎不在车道上，也不在斗跟前', () => { const r = avg(false); assert.ok(r.block < 0.03, `挡车道 ${(r.block * 100).toFixed(1)}%`); assert.ok(r.front < 0.03, `正前方 ${(r.front * 100).toFixed(1)}%`); assert.ok(r.tw < 4, `每分钟抽搐 ${r.tw.toFixed(1)} 次`); });
test('连点着挖：小铲不跟着一走一停', () => { const r = avg(true); assert.ok(r.front < 0.04, `正前方 ${(r.front * 100).toFixed(1)}%`); assert.ok(r.tw < 4, `每分钟抽搐 ${r.tw.toFixed(1)} 次`); });
test('边开边按喇叭：它跟在旁边，不跑到车头前面；停下来再按，照样把人扔出去', () => {
  let inl = 0, n = 0, thrown = 0; const S = [1, 2, 3, 4, 5, 6];
  for (const seed of S) { const { w, h, b } = setup(seed), R = road(w), s = Math.sin(R.a), c = Math.cos(R.a); w.time = 100; h.tp(R.x, R.z); put(w, b, R.x + s * 9, R.z + c * 9); w.onMessage(1, { t: 'honk' });
    run(w, 2.6, () => { h.inp.aim = R.a; h.inp.mx = s; h.inp.mz = c; h.th = 1; h.step(); const L = lane(h, b, R.a); n++; if (L.fw > 0 && L.fw < 10 && L.rt < 2.6) inl++; });
    h.stop(); run(w, 2.5, () => h.step()); w.onMessage(1, { t: 'honk' }); if (run(w, 6, () => { h.step(); return !w.players.get(1).heldBy; })) thrown++; }
  assert.ok(inl / n < 0.25, `${(inl / n * 100).toFixed(0)}% 的时间在车头前`); assert.ok(thrown >= S.length - 1, `只扔出去 ${thrown}/${S.length} 次`);
});
test('真人在蛤总附近挖土时，小铲照样能绕过去把货送到，不来回打转', () => {
  for (const [seed, a, r, off, ba, br, type] of [[5, 7.197, 25, 90, 50, 20, 'potato'], [1, 0, 13, 180, 0, 11, 'toilet']]) {   // 侧对蛤总；背对蛤总、小铲在正前方
    const { w, h, b } = setup(seed); w.time = 100; w.items.clear(); w.contractCd = 1e9; const hub = w.t.hub, X = hub.x + Math.cos(a) * r, Z = hub.z + Math.sin(a) * r, aim = Math.atan2(hub.x - X, hub.z - Z) + off / 57.3; h.tp(X, Z); h.inp.aim = aim; h.f = F.DIG;
    put(w, b, X + Math.sin(aim + ba / 57.3) * br, Z + Math.cos(aim + ba / 57.3) * br); run(w, 0.2, () => { h.stop(); h.step(); }); w.scoop(b, w.addItem(w.makeItem(type, b.x, b.y + 1, b.z, 1))); assert.ok(b.carry.length); b.ai.blunder = 0;
    let flips = 0, lx = 0, lz = 0; const ok = run(w, 13, () => { h.stop(); h.b = [h.v.x + Math.sin(aim) * 5, w.t.height(h.v.x + Math.sin(aim) * 5, h.v.z + Math.cos(aim) * 5) - 0.1, h.v.z + Math.cos(aim) * 5]; h.step(); const I = b.inp; if (H(I.mx, I.mz) > 0.5) { if (lx * I.mx + lz * I.mz < -0.3) flips++; lx = I.mx; lz = I.mz; } return b.carry.length > 0; });
    assert.ok(ok, `${type} 没送到`); assert.ok(flips < 7, `掉头 ${flips} 次`); }
});
