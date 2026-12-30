// 铁锤只管按键、命中和离架。背包、散货、计价接真对象，画面和声卡不用开。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { Vector3 } from 'three';
import { Grid, MAPS, BANKS, world } from './map/audit.mjs';
import { KIT, BODY } from '../src/data/tune.js';
import { Take, bagOf } from '../src/heist/take.js';
import { owned } from '../src/game/kit.js';
import { fresh } from '../src/game/fresh.js';
import { createRun } from '../src/game/run.js';
globalThis.Node ||= class {}; globalThis.addEventListener ||= () => {}; globalThis.location ||= { search: '', hash: '', href: '' };
const hooks = registerHooks({ load: (url, ctx, next) => /\.css$/.test(url) ? { format: 'module', source: '', shortCircuit: true } : next(url, ctx) });
const { default: Hammer, inside } = await import('../src/heist/mods/kit/hammer.js'), { HammerWalls, panels, clear } = await import('../src/heist/mods/kit/hammerWalls.js');
const { default: Horn } = await import('../src/heist/mods/kit/horn.js'), { Carry } = await import('../src/heist/carry.js'), { Items } = await import('../src/heist/items.js'), { Player } = await import('../src/heist/player.js');
hooks.deregister();
const nop = () => {}, K = KIT.hammer, wall = { x0: -1, x1: 1, z0: 2, z1: 3, on: true, tag: 'wall' };

test('三级杂货给铁锤和小喇叭，不再发炸药；机器人能点等级', () => {
  const d = fresh(5); d.street.shops.grocer = 3; d.story.ch = 4;
  const list = owned(d).items; assert.ok(!list.includes('dyna') && list.includes('hammer') && list.includes('horn'));
  for (const lv of [undefined, 1, 2, 3]) {
    const k = createRun(d, { place: 'central', seed: 5 }, { force: { kit: true }, kit: { items: ['horn','hammer'], lv: { hammer: lv } } }).kit;
    assert.equal(k.lv.hammer, lv ?? 3); assert.equal(k.tool, 'hammer');
  }
});
test('点按只摆手，满 0.45 秒等松手，手麻期间不接活。背上有货不妨碍，怀里有货和开锁时不给举', () => {
  const P = { bag: [{}], act: nop }, b = {}, S = { api: {}, player: P, phase: 'play', t: 1, audio: { play: nop }, run: { kit: { tool: 'hammer' } }, input: { btn: (k) => { assert.equal(k, 'second'); return b; }, setRing: nop }, interact: { reset: nop }, floatP: nop };
  let hits = 0;
  const m = Object.assign(new Hammer(S), { art: { marks: {}, draw: nop, preview: nop }, teach: { update: nop }, _scan: nop, _aim: nop, _hit() { hits++; this.back = K.numb; } });
  for (const k of ['held', 'busy', 'grab']) { P[k] = {}; m.tool('second'); assert.equal(m.raising, false); P[k] = null; }
  for (const sec of [.44, .45]) { m.tool('second'); b.down = true; m.update(sec); assert.equal(hits, 0); b.down = false; m.update(.01); m.update(K.down); assert.equal(hits, +(sec === .45)); }
  assert.equal(m.press(), true); m.tool('second'); assert.equal(m.raising, false); m.update(.5); assert.equal(m.press(), false);
  S.run.kit.tool = 'other'; assert.equal(m.tool(), false);
});
test('五米算中，隔墙不算；同一堵墙挡住另一颗爆竹，重叠只收一个目标', () => {
  const G = { solids: [wall] }, f = { x: 0, z: 0, r: K.r };
  assert.equal(inside(G, f, 5, 0), true); assert.equal(inside(G, f, 5.01, 0), false);
  assert.equal(inside(G, f, 0, 4), false); assert.equal(inside(G, f, 0, 2.5, true), true); assert.equal(clear(G, 2, 0, 2, 4), true);
  const m = new Hammer({ grid: G }); Object.assign(m.f, f); m.count = 0; m.list = [{}, {}]; m.live.push(f, f); m._test('case', {}, 0, 4, 1); m._test('case', {}, 2, 0, 1); assert.equal(m.count, 1);
});
test('六张图每一条裂纹都能预切。礼花筒只加内墙，外墙和关着的钢门截断 14 米射线', () => {
  for (const id of BANKS) {
    const map = MAPS[id], grid = world(map).G, cracks = {};
    for (const c of map.cracks) cracks[c.id] = { ...c, wall: grid.walls.find((w) => w.dir === c.dir && w.j === c.at[+(w.dir === 'h')] && w.a <= c.at[+(w.dir === 'v')] && w.b >= c.at[+(w.dir === 'v')]) };
    const S = { grid, level: { map, cracks, arts: [] }, api: {} }; assert.equal(panels(S, false).length, map.cracks.length);
    for (const c of panels(S, true)) for (const d of [-1, 1]) assert.ok('.:;'.includes(map.rows[c.at[1] + (c.H ? d : 0)][c.at[0] + (c.H ? 0 : d)]));
  }
  const S = { grid: { solids: [] }, areas: { rooms: [] } }, m = new HammerWalls(S), f = { x: 0, z: 0, dx: 0, dz: 1, gun: true };
  m.trace(f); assert.equal(f.len, 14); assert.equal(inside(S.grid, f, 0, 14.1), false); assert.equal(inside(S.grid, f, 1.1, 4), false);
  S.grid.solids.push(wall); m.trace(f); assert.equal(f.len, 2);
  S.grid.solids = []; S.areas.rooms.push({ doors: [{ kind: 'round', state: 'locked', solid: wall }] }); m.trace(f); assert.equal(f.len, 2);
});
function floor() {
  const grid = new Grid({ rows: [',,,V,,,', ',,,@,,,', '###.###', '#.....#', '#.....#', '#.....#', '#.....#', '#.....#', '#######'] });
  const S = { grid, mult: { get: () => 1 }, run: { place: { kind: 'bank' }, kit: { has: {} }, mult: 1, bestStack: 0 }, rng: () => 0, bus: { emit: nop }, mods: { call: nop, fold: (_, x) => x }, audio: { play: nop } };
  S.player = Object.assign(Object.create(Player.prototype), { S, pos: new Vector3(grid.X(3), 0, grid.Z(5)), st: { ...BODY, bagCap: 4, stackMax: 1 }, bag: [], bagSlots: 0, ch: { setBag: nop } });
  S.take = new Take(S); S.carry = Object.assign(Object.create(Carry.prototype), { S });
  S.items = Object.assign(Object.create(Items.prototype), { S, loose: [], make: (type) => ({ type }), launch: nop, place: nop, _id: 0 });
  return S;
}
test('0.9 米吸原件，金条先装包再叠怀里，满了留地，原价不换货', () => {
  const S = floor(), P = S.player, p = P.pos;
  const drop = (type, d) => {
    const it = S.take.make(type, { kind: type, how: 'hammer' }); it.m.hammer = true;
    const l = S.items.drop(it, p.x + d, 0, p.z, 0, 0, 0, { hold: 0 }); l.hammer = true;
    const hand = S.take.make(type, { kind: type, how: 'hand' }); assert.equal(S.take.worth(it), S.take.worth(hand)); return it;
  };
  const one = drop('gold', .91); S.carry._pickup(); assert.equal(P.bag.length, 0);
  P.st.bagCap = bagOf(one); p.x += .02; S.carry._pickup(); assert.equal(P.bag[0], one); assert.ok(P.bagSlots > 0);
  const two = drop('gold', .2); S.carry._pickup(); assert.equal(P.held.bars[0].it, two);
  const three = drop('gold', .3), four = drop('jewel', .4); S.carry._pickup(); assert.deepEqual(S.items.loose.map((l) => l.item), [three, four]); assert.deepEqual(P.bag, [one]);
});
test('收货落点在同一条线上，空地上朝正前方排', () => {
  const S = floor(), m = new Hammer(S), p = S.player.pos, to = []; m.count = 3;
  S.items.launch = (_, from, t) => to.push(t); Object.assign(m.f, { px: p.x, pz: p.z, yaw: 0 }); m.source = m.f;
  for (let i = 0; i < 3; i++) m.pop(S.take.make('jewel', { kind: 'case' }), {}, p);
  assert.ok(to.every((a) => a.x === p.x && a.z > p.z)); assert.ok(to[0].z < to[1].z && to[1].z < to[2].z);
  S.grid.solidBox(p.x - .6, p.z + 1.15, p.x + .6, p.z + 2, { tag: 'prop', h: 2 });
  const r = m._row(m.f); assert.ok(r.z > p.z && Math.abs(r.dx) === 1 && r.n >= 3);
});
test('响声不打折。喇叭改声源，巡逻和援兵都去，十五秒后不再接管', () => {
  const gs = [{ state: 'patrol', stun: 0 }, { state: 'chase', stun: 0 }], S = { t: 1, guards: { list: gs, _led: (g, t) => g.lure = t }, audio: { play: nop }, ui: { floatAt: nop } };
  const m = new Hammer(S), h = Object.assign(new Horn(S), { down: true, end: 16, pick: { x: 2, z: 3 } }), n = { lv: 3, kind: 'hammer', sec: 4 };
  m.noise(n); h.noise(n); assert.deepEqual([n.x, n.z, n.sec], [2, 3, KIT.hammer.sec]); assert.ok(gs.every((g) => g.lure === h.call)); S.t = 16;
  const q = { x: 0, z: 0, lv: 1, sec: 1 }; h.noise(q); assert.equal(q.x, 0); assert.equal(q.sec, 1);
});
test('三级同屏模型预算，三颗爆竹、全部墙板和预告标记一起算', async () => {
  const { Group } = await import('three'), { HammerArt } = await import('../src/heist/mods/kit/hammerArt.js');
  for (const id of BANKS) {
    const map = MAPS[id], grid = world(map).G, level = { map, cracks: {}, arts: [], boxes: [], cases: [], shelves: [], pal: { wall: '#aaaabb', trim: '#aa8866', wall2: '#bbbbdd' } };
    const S = { grid, level, api: {}, rf: { hide: [] }, scene: new Group(), warm: [] }, m = new HammerWalls(S);
    // 用整面原墙当基线，连切出去省下的也不扣。画面只数真的入场的模型。
    m._recut = (put) => put(S.scene, m.cracks.map((c) => [c, c.w])); m.prepare(true);
    const a = new HammerArt(S, 3, m.cracks.length);
    // 把四个新池全填满再数。墙板按实际分到各材质的数量算。
    for (const o of [a.burst.scar, a.burst.wave, a.burst.blocks, a.burst.gems]) o.count = o.instanceMatrix.count;
    for (const gun of [true, false]) {
      let tris = 0, calls = 0;
      S.scene.traverse((o) => {
        if (!o.isMesh || (gun ? o === a.o || o === a.ring : o === a.gun || o === a.ray)) return;
        calls++; tris += (o.geometry.index || o.geometry.attributes.position).count / 3 * (o.isInstancedMesh ? o.count : 1);
      });
      assert.ok(tris <= 15000 && calls <= 12, [id, tris, calls].join(' '));
    }
  }
});

test('裂纹只留最近六锤，五米尘浪低档也在，爆竹从第一响到第三响相隔两拍', async () => {
  const { HammerBurst } = await import('../src/heist/mods/kit/hammerBurst.js');
  for (const tier of [0, 2]) {
    const sounds = [], S = { engine: { tier }, t: 0, fx: { emit: nop }, audio: { play: (name, o) => sounds.push(o.delay || 0) }, light: { burst: nop } };
    const b = new HammerBurst(S, (o) => o), live = [1, 2, 3].map((x) => ({ x, z: 0, o: { visible: true } })), f = { yaw: 0, dx: 0, dz: 1, x: 0, z: 0 };
    for (let i = 0; i < 8; i++) {
      f.x = i; b.strike({ f, live: i === 0 ? live : [] });
      for (let j = 0; j < 100; j++) {
        b.begin(.01); b.finish(); S.t += .01;
        if (!i && [3, 10, 20].includes(j)) assert.equal(live.filter((q) => q.o.visible).length, j === 3 ? 2 : j === 10 ? 1 : 0);
        if (j === 33) { assert.ok(b.wave.visible); assert.ok(Math.abs(b.wave.instanceMatrix.array[0] * .94 - K.r) < .001); }
      }
    }
    assert.deepEqual(sounds, [0, .08, .16]); assert.equal(b.scar.count, 6);
    assert.deepEqual(b.stamps.map((p) => p.x).sort(), [2,3,4,5,6,7]);
  }
});

test('金条重叠先画一堆，领头的被取走下一根补位。台面上再多也只画二十四件', async () => {
  const { HammerLoot } = await import('../src/heist/mods/kit/hammerLoot.js');
  const S = floor(), goods = new HammerLoot(S, {}), src = { row: { n: 9, x: 0, z: 0, i: 40 }, yaw: 0 }, a = new Vector3(0, 1, 0), list = [];
  S.items.place = (h, x, y, z, yaw, pitch, roll, size) => { h.y = y; h.size = size; };
  S.fx = { emit: nop }; S.t = 1;
  for (let i = 0; i < 40; i++) {
    const it = S.take.make('gold', { kind: 'gold', how: 'hammer' }), h = { type: it.type }, q = goods.add(it, h, a, new Vector3(i >> 1, 0, 2), src, i, 0); list.push(q);
  }
  goods.update(.23); assert.equal(goods.heads.length, 20); assert.ok(list[0].h.y >= 2 && list[0].h.y <= 3); assert.ok(list[0].h.size > 1.6); assert.equal(list[1].h.size, 0);
  list[0].h.dead = true; goods.update(.03); assert.ok(list[1].h.size > 0);
  for (let i = 0; i < list.length; i++) list[i].to.x = i;
  goods.update(.12); assert.equal(goods.heads.length, 24); assert.equal(goods.active.length, 39); assert.equal(S.take.no, 40);
  for (const q of goods.active) { q.l = q.to; q.t = 2; }
  const fresh = goods.add(S.take.make('gold', { kind: 'gold' }), {}, a, new Vector3(100, 0, 0), src, 0, 0);
  goods.update(.25); assert.ok(goods.heads.includes(fresh)); assert.equal(goods.heads.length, 24);
});

test('收货不改背包原件，连续跳进包越飞越快，累计的是锁过的价', async () => {
  const { HammerLoot } = await import('../src/heist/mods/kit/hammerLoot.js');
  const S = floor(), g = new HammerLoot(S, {}), src = { row: { n: 2, x: 0, z: 0, i: 2 } }, p = S.player.pos; S.t = 2;
  const a = ['gold', 'bond'].map((type) => {
    const it = S.take.make(type, { kind: 'box', how: 'hammer' }); it.m.hammer = true;
    const q = g.add(it, {}, p, p, src, 0, 0); q.t = 1; S.player.stow(it); g.collect(q, { t: 0 }); g.credit(q); return q;
  });
  assert.ok(a[1].time < a[0].time && a[1].rate > a[0].rate && a[1].wait > a[0].wait);
  assert.deepEqual(S.player.bag, a.map((q) => q.it)); assert.equal(g.gain, S.player.bagValue());
});

test('窄过道五根金条分开飞，落在两处就画两堆', async () => {
  const { HammerLoot } = await import('../src/heist/mods/kit/hammerLoot.js');
  const S = floor(), goods = new HammerLoot(S, {}), src = { row: { n: 2, i: 5, x: 1, z: 1 } }, from = new Vector3(0, 1, 0);
  S.fx = { emit: nop }; S.items.place = (h, x, y, z) => { assert.ok(Number.isFinite(x + y + z)); h.y = y; };
  for (let i = 0; i < 5; i++) goods.add(S.take.make('gold', { kind: 'gold' }), {}, from, new Vector3(i % 2, 0, 0), src, i, 0);
  goods.update(.25); assert.equal(goods.heads.length, 5); assert.ok(goods.heads.every((q) => q.h.y > 1));
  goods.update(1); assert.equal(goods.heads.length, 2); assert.equal(goods.active.length, 5);
});

test('三颗引线不被命中时的顿帧拖慢', async () => {
  const { HammerBurst } = await import('../src/heist/mods/kit/hammerBurst.js');
  const S = { engine: { tier: 0 }, t: 0, fx: { emit: nop }, audio: { play: nop }, light: { burst: nop } };
  const b = new HammerBurst(S, (o) => o), live = [1, 2, 3].map((x) => ({ x, z: 1, o: { visible: true } }));
  b.strike({ f: { x: 0, z: 0, yaw: 0 }, live });
  for (let i = 0; i < 17; i++) {
    const dt = i < 8 ? .0005 : .01; b.begin(dt, .01); S.t += dt;
    assert.equal(b.wave.count, 2 + Math.floor(i / 8));
  }
});
