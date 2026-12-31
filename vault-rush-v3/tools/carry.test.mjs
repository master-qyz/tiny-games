// 撞掉的是原来那件。用真背包、落地、拾取和锁价，只省去画图、声音和输入。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Grid } from './map/audit.mjs';
import { BODY, SPILL } from '../src/data/tune.js';
import { Take, bagOf } from '../src/heist/take.js';
import { impact, landing, spill } from '../src/heist/spill.js';
globalThis.addEventListener ||= () => {}; globalThis.Node ||= class {}; globalThis.location ||= { search: '?lang=zh', hash: '', href: 'http://localhost/' };
const hooks = registerHooks({ load: (url, ctx, next) => (/\.css(\?|$)/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { Carry } = await import('../src/heist/carry.js'), { Items } = await import('../src/heist/items.js'), { Player } = await import('../src/heist/player.js');
const { Kick } = await import('../src/heist/rooms/kick.js');
hooks.deregister();
const nop = () => {};
function room(n = 32) {
  const grid = new Grid({ rows: [',,,V,,,', ',,,@,,,', '###.###', '#.....#', '#.....#', '#.....#', '#.....#', '#.....#', '#######'] }), events = [], sounds = [];
  const S = { grid, events, sounds, api: {}, t: 1, phase: 'play', alarm: true, mult: { get: () => 1 }, run: { place: { kind: 'bank' }, kit: { has: {} }, mult: 1, afterBell: 0 }, bus: { emit: (e) => events.push(e) }, mods: { call: nop, fold: (_, x) => x }, audio: { play: (s) => sounds.push(s) }, floatP: nop, fx: { emit: nop } };
  const P = S.player = Object.assign(Object.create(Player.prototype), { S, pos: new THREE.Vector3(grid.X(3), 0, grid.Z(5)), bump: {}, running: true, act: nop, st: { ...BODY, bagCap: 4 }, bag: [], bagSlots: 0, ch: { setBag: nop }, speedMult: () => 1, yaw: 0 });
  S.take = new Take(S); S.carry = Object.assign(Object.create(Carry.prototype), { S, toss: { cancel: nop, juice: { late: nop } } });
  S.items = Object.assign(Object.create(Items.prototype), { S, loose: [], fly: [], make: (type) => ({ type }), launch: nop, place: nop, _id: 0 });
  for (let i = 0; i < n; i++) { const it = S.take.make('cash', { kind: 'cash', n: i % 2 + 1 }); it.m.tag = i; P.stow(it); S.take.got(it); }
  return S;
}
function collect(S) {
  const P = S.player, I = S.items; for (let i = 0; i < 65; i++) I.update(1 / 60);
  for (const l of [...I.loose]) { assert.ok(l.rest && l.y === 0 && !l.hold); P.pos.set(l.x, 0, l.z); S.carry._pickup(); }
  assert.equal(I.loose.length, 0);
}
test('走路、慢跑、擦边不掉，首单要求更正更快', () => {
  const P = room().player, v = P.st.moveSpeed * P.st.sprint;
  P.running = false; assert.equal(impact(P, v, v), 0); P.running = true;
  assert.equal(impact(P, v / 2, v / 2), 0); assert.equal(impact(P, v * .7, v), 0);
  assert.ok(impact(P, v * .85, v) > 0); assert.equal(impact(P, v * .85, v, true), 0); assert.equal(impact(P, v, v, true), 1);
});
test('撞掉的每一件都能扫回来，锁价、记号、报警后拿取和事件都不重算', () => {
  const S = room(), P = S.player, C = S.carry, before = P.bag.slice(), value = P.bagValue();
  assert.equal(spill(C, 0, -1, 1), 4); assert.equal(P.bag.length, 28); assert.equal(spill(C, 1, 0, 1), 0);
  S.items.update(.2); assert.ok(S.items.loose.every((l) => l.pitch > Math.PI && l.y > SPILL.lift)); C._pickup(); assert.equal(P.bag.length, 28);
  S.run.overT = 10; S.out = true; collect(S); assert.equal(P.bagValue(), value); assert.equal(S.run.afterBell, 32); assert.equal(S.events.filter((e) => e === 'took').length, 32);
  for (const b of before) assert.equal(P.bag.find((it) => it.m.tag === b.m.tag), b);
  assert.equal(S.sounds.filter((s) => s === 'paperflip').length, 4); S.t += SPILL.gap; assert.equal(spill(C, 0, 1, 1), 4);
});
test('件数、占格都不超过一成半（包里有三件起至少掉一件），手套和第一单能护住货', () => {
  for (const n of [0, 1, 2, 3, 6, 7, 12, 16, 25, 32]) {
    const S = room(n), cap = S.player.bagSlots, k = spill(S.carry, 0, 1, 1);
    assert.equal(k, Math.min(4, Math.max(n < SPILL.few ? 0 : 1, Math.floor(n * .15)))); assert.ok(S.items.loose.reduce((s, l) => s + bagOf(l.item), 0) <= Math.max(1, cap * .15));
  }
  for (const gear of ['gloves', 'bare', 'first']) {
    const S = room(); if (gear === 'gloves') S.player.st.grabRate *= 1.5; else if (gear === 'first') S.api.coach = {};
    const n = spill(S.carry, 1, 0, 1); if (gear === 'bare') assert.equal(n, 4); else assert.ok(n > 0 && n < 4); if (gear === 'first') { assert.equal(n, 1); assert.ok(S.carry.nextSpill > S.t + SPILL.gap); }
  }
});
test('柜台、门线和外院不落货，没有落脚地就留在包里', () => {
  const S = room(), G = S.grid, p = S.player.pos, { x, z } = p;
  const door = G.solidBox(x - 1, z - 2, x + 1, z - .65, { tag: 'door' }); door.on = false;
  G.solidBox(x + .6, z - .5, x + 2, z + 2, { tag: 'prop', id: 'counter' });
  for (let i = 0; i < 32; i++) {
    const q = landing(G, p, i, 1.7, false); assert.ok(q && G.free(q.x, q.z, SPILL.step) && G.los(x, z, q.x, q.z, SPILL.margin));
    assert.ok(Math.hypot(q.x - x, q.z - z) <= 2 && !(Math.abs(q.x - x) < 1 && q.z < z - .65));
    const e = landing(G, { x, z: G.front.z + .4 }, i, 1.7, false); assert.ok(!e || !G.isYard(e.x, e.z) && e.z > G.front.z);
  }
  G.solidBox(x - 3, z - 3, x + 3, z + 3, { tag: 'wall' }); assert.equal(spill(S.carry, 1, 0, 1), 0); assert.equal(S.player.bag.length, 32);
});
test('保安撞掉金条、金币袋、画，原物带着原价回手，轻碰画只晃', () => {
  for (const [type, sound] of [['gold', 'goldfall'], ['coin', 'land'], ['painting', 'drop']]) {
    const S = room(0), C = S.carry, P = S.player, it = S.take.make(type, { kind: type }), q = { it, h: { type } }; S.take.got(it);
    if (type === 'gold') P.held = { kind: 'stack', bars: [q], pend: 0 };
    else if (type === 'coin') P.held = { kind: 'sack', h: [q] };
    else { P.held = { kind: 'art', item: it, mesh: new THREE.Group() }; C.bump(2, 0); assert.ok(P.held.wig > 0); assert.equal(spill(C, 0, 1, .8), 0); }
    C.scatter({ kind: 'guard', x: P.pos.x - 1, z: P.pos.z }); assert.equal(P.held, null); assert.equal(S.items.loose[0].it, it); collect(S);
    assert.equal(P.held.item || P.held.bars?.[0].it || P.held.h[0].it, it); assert.ok(S.sounds.includes(sound)); assert.equal(it.q, 1); assert.equal(S.run.afterBell, 1);
  }
});
test('只有在倒下的门板下面才算被拍中，门口不落货', () => {
  for (const [dx, dz, n] of [[0, 1, 4], [0, -1, 0], [2, 1, 0], [0, 2, 0]]) {
    const S = room(), { x, z } = S.player.pos, kick = new Kick(S, {}), solid = S.grid.solidBox(x - 1, z - .1, x + 1, z + .1, { tag: 'door' });
    S.engine = { shake: nop }; S.guards = { list: [] }; S.refreshPaths = nop; S.player.pos.set(x + dx, 0, z + dz);
    kick.burst({ drop: nop, x, z, solid, h: true, out: -1, w: 2, nx: 0, nz: 1, ds: [], rooms: [{}] });
    assert.equal(S.items.loose.length, n); collect(S); assert.equal(S.player.bag.length, 32);
  }
});
test('飞行时原落点被占，落地再挑空处。踩到弹起的金币袋不会提前捡走', () => {
  const S = room(0), p = S.player, it = S.take.make('coin', {}); p.held = { kind: 'sack', h: [{ it, h: {} }] }; S.take.got(it);
  assert.equal(spill(S.carry, 0, 1, 1), 1); const l = S.items.loose[0], { x, z } = l.spill;
  S.items.update(l.spill.fly); S.carry._pickup(); assert.equal(p.held, null); S.grid.solidBox(x - .3, z - .3, x + .3, z + .3, { tag: 'prop' });
  S.items.update(SPILL.roll / 2); assert.ok(l.pitch > 0 && !l.rest); collect(S);
  assert.ok(S.grid.free(l.x, l.z, SPILL.step)); assert.equal(p.held.h[0].it, it);
});

test('四家特殊地点都能撞掉、捡回原货。虎币、套娃、钞砖保留自报价，零号道具不散', async () => {
  const { MAPS, world } = await import('./map/audit.mjs');
  for(const [id,type] of Object.entries({casino:'token',mansion:'nest3',mint:'brick',port:'cash'})) {
    const S=room(0), P=S.player, G=S.grid=world(MAPS[id]).G, list=[];
    S.run.place={id,kind:'special'}; P.pos.set(G.front.x,0,G.front.z+1.3);
    for(let j=0;j<8;j++) {
      const it=S.take.make(type,{kind:type,v:1701+j}); it.m.serial=j; list.push(it); P.stow(it); S.take.got(it);
    }
    const before=P.bagValue(); assert.ok(spill(S.carry,1,0,1)>0,id);
    S.out=true; S.run.overT=12; collect(S); assert.equal(P.bagValue(),before);
    for(const it of list) assert.equal(P.bag.find(q=>q.m.serial===it.m.serial),it);
    assert.equal(S.run.afterBell,8);
  }
  const S=room(); S.run.place={id:'zero',kind:'finale'}; assert.equal(spill(S.carry,0,1,1),0);
});
test('避开在动的绞盘绳、还没落下的箱子、传送带两端和水沟，找不到落点就不取货', () => {
  const S=room(), P=S.player, G=S.grid, {x,z}=P.pos; S.run.place={id:'port',kind:'special'};
  const box=G.solidBox(x-3,z-2,x+3,z-.22,{tag:'cbox',on:false}); box.on=false;
  S.heavy={drag:[{s:{x:x-3,z:z+.8},path:[{x:x+3,z:z+.8}]}]};
  for(let j=0;j<16;j++) {
    const end=landing(G,P.pos,j,1.62,false,[],S);
    assert.ok(end && end.z>=z-.22+SPILL.step && Math.abs(z+.8-end.z)>=SPILL.step);
  }
  G.map.belt={w:4,path:[[3,7],[3,3]],end:[3,3],back:[3,7]};
  assert.equal(spill(S.carry,0,-1,1),0); assert.equal(P.bag.length,32);
  delete G.map.belt; G.at=()=> 'w'; assert.equal(spill(S.carry,0,1,1),0); assert.equal(P.bag.length,32);
});
test('在四家特殊地点迎面撞保安，走银行的散货和拾回，不会当场没收', () => {
  for(const id of ['port','casino','mansion','mint']) {
    const S=room(), P=S.player, before=P.bagValue();
    S.run.place={id,kind:'special'}; P.vx=P.st.moveSpeed*P.st.sprint; P.vz=0;
    S.carry.scatter({kind:'guard',x:P.pos.x+.5,z:P.pos.z});
    assert.equal(S.items.loose.length,4); assert.ok(S.items.loose.every(l=>l.spill));
    collect(S); assert.equal(P.bagValue(),before); assert.equal(S.run.afterBell,32);
  }
});
test('捡回特殊地点的单件散货，原地够得着，翻转方向不推进这局的随机序列',()=>{
  for(const id of ['casino','mansion','mint','port']) {
    const S=room(8), P=S.player, x=P.pos.x, z=P.pos.z;
    S.run.place={kind:'special',id}; S.rng=()=>assert.fail('捡回散货不该消耗局内随机数');
    S.items.launch=Items.prototype.launch;
    assert.equal(spill(S.carry,1,0,1),1);
    for(let i=0;i<65;i++) S.items.update(1/60);
    S.carry._pickup(); assert.equal(P.bag.length,8); assert.equal(S.items.loose.length,0);
    assert.equal(P.pos.x,x); assert.equal(P.pos.z,z); assert.equal(Math.abs(S.items.fly[0].spin),1);
  }
});
