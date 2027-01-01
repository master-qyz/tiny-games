// 拿货、锁价、落地和换货用正式逻辑，只替掉画图、声音、浮字。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import './map/audit.mjs';
import { Take } from '../src/heist/take.js';
import { GEAR, BAG } from '../src/data/gear.js';
import { KIT } from '../src/data/tune.js';
import { balance, steady, frame, under } from '../src/heist/mods/kit/trayMotion.js';
globalThis.addEventListener ||= () => {}; globalThis.Node ||= class {}; globalThis.location ||= { search: '?lang=zh', hash: '', href: 'http://localhost/' };
const hooks = registerHooks({ load: (url, ctx, next) => (/\.css(\?|$)/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { default: Tray } = await import('../src/heist/mods/kit/tray.js'), { Carry } = await import('../src/heist/carry.js'), { Items } = await import('../src/heist/items.js'), { VanDock } = await import('../src/heist/van.js');
const { Player } = await import('../src/heist/player.js');
hooks.deregister();
const K = KIT.tray, nop = () => {};
// 旧的长塔压力用例需要超大背包，实战容量逐级另测。
function table(lv = 1, cap = 100, bagCap = 64) {
  const p = new THREE.Vector3(), log = [], tones = [], S = { phase: 'play', t: 1, grid: { los: () => true }, run: { stats: {}, kit: { has: {}, lv: { tray: lv } }, plan: {}, place: { kind: 'bank' }, mult: 1, cargo: [], count: {}, stackFell: 0 },
    ui: { toast: (msg) => log.push(msg) }, player: { bagCap, speed:0, room:Player.prototype.room, bagSlots:0, pos: p, vx: 0, vz: 0, yaw: 0, act: nop, bag: [], back: nop }, input: { btn: () => ({ down: false }) }, interact: { reset: nop, dist: (t) => Math.hypot(t.x - p.x, t.z - p.z) },
    mods: { call: nop }, rng: () => .5, log, tones, clearRatio: nop, refuse: nop, mult: { clear: nop }, hud: { pop: nop }, engine: { shake: nop }, hitStop: nop, fx: { emit: nop }, guards: { list: [] }, floatP: nop,
    bus: { emit: (e) => log.push(e) }, audio: { play: (e, o) => { if (e === 'teaclink') tones.push(o.rate); } } };
  S.player.S = S; S.take = new Take(S); S.items = Object.assign(Object.create(Items.prototype), { S, loose: [], _id: 0, make: (type) => ({ type }), place: nop, kill: nop });
  S.van = Object.assign(Object.create(VanDock.prototype), { S, mouths: [{ x: 0, rear: -6 }], cap, used: 0, maxPieces: Infinity, value: 0, base: 0, _show: nop, _evictFx: nop });
  S.carry = Object.assign(Object.create(Carry.prototype), { S, _r: [], toss: { cancel: nop }, hush: nop, cashFloat: 0, unT: 0 });
  const t = new Tray(S); t.sources = []; t.view = { disk: {} }; t._lift();
  t.stock = (type, x = 0) => S.items.drop(S.take.lay(type, { kind: 'sack' }), x, 0, 0, 0, 0, 0, { hold: 0, rest: true });
  t.fill = (n, type = 'gold') => { for (let i = 0; i < n; i++) t.stock(type); for (let i=0;i<n;i++) t._scoop(1/K.rate); }; return t;
}

for (const hz of [30, 60, 120]) test(hz + ' 帧，直线冲刺、缓转、急停、急转、追着塔救', () => {
  function run(kind, height = 5) {
    const m = { x: 1, y: 0 }, p = { vx: 0, vz: 0, S: { input: { move: m } } }, t = { height, saved: 0 }; steady(t, p);
    let warn = 0, fell = 0;
    for (let i = 0; i < hz * 3; i++) {
      const s = i / hz - 1;
      if (s >= 0) {
        if (kind === '停') m.x = 0;
        if (kind === '回头') m.x = -1;
        if (kind === '急转') { m.x = 0; m.y = 1; }
        if (kind === '缓转') { m.x = Math.cos(.8 * s); m.y = Math.sin(.8 * s); }
        if (kind === '救') m.x = warn && i - warn >= hz * .24 ? 1 : -1;
      }
      const k = 1 - Math.exp(-(m.x || m.y ? 11 : 13) / hz);
      p.vx += (m.x * 7.5 - p.vx) * k; p.vz += (-m.y * 7.5 - p.vz) * k;
      if (balance(t, p, 1 / hz)) { fell = i; break; } if (t.warn && !warn) warn = i;
    }
    return { warn, fell, saved: t.saved };
  }
  for (const kind of ['直走', '缓转']) assert.equal(run(kind).warn, 0);
  for (const kind of ['停', '回头', '急转']) { const { warn, fell } = run(kind); assert.ok(warn >= hz && Math.abs((fell - warn) / hz - .5) <= .04, kind); }
  assert.equal(run('急转', .18).warn, 0); const r = run('救'); assert.equal(r.saved, 1); assert.equal(r.fell, 0);
});
test('房间没翻开、有锁、隔着墙、玻璃没开、伙伴预订、超过半径都跳过，剧情件不上盘', () => {
  const t = table(), S = t.S;
  for (const k of ['trophy', 'relic', 'part', 'atm', 'statue', 'pallet', 'safe', 'piano']) t.stock(k);
  assert.equal(K.reach,1.5); // 不短于货架和展柜的动作距离，按得到的都得接得到
  t.stock('cash', K.reach + .001); t.stock('gold').claim = true; t.stock('coin').hold = .1;
  t.sources.push({ c: {}, x: 0, z: 0 }, { x: 0, z: 0, shut: true, c: {}, liftOpen: assert.fail }, { sh: { type: 'gold', n: 1, res: 1 }, x: 0, z: 0 });
  assert.equal(t._one(false), false);
  const l = t.stock('watch', K.reach); S.areas = { under: () => ({}), at: () => ({ locked: true }) };
  assert.equal(t._one(false), false); S.areas.under = () => null; assert.equal(t._one(false), false);
  S.areas = null; S.grid.los = () => false; assert.equal(t._one(false), false); S.grid.los = () => true;
  assert.equal(t._one(true), false); assert.ok(t._one(false)); assert.equal(t.list[0].it, l.it);
});
test('超过 36 层仍按原件记账，首尾可见、升调，卸货从底往上每秒 25 件', () => {
  const t = table(), S = t.S; t.fill(70, 'cash'); const a = t.list.slice();
  assert.equal(t.visible.length, 36); assert.equal(t.visible[0], a[0]); assert.equal(t.visible.at(-1), a[69]); assert.equal(S.tones.length, 70); assert.ok(S.tones.every((v, i) => !i || v > S.tones[i - 1]));
  S.player.pos.z = -5; t.tick = 1 / K.dock; for (let i = 0; i < 60; i++) t.dock(1 / 60);
  assert.equal(S.run.cargo.length, 25); assert.equal(t.list.length, 45); assert.deepEqual(S.run.cargo.map((c) => c.item), a.slice(0, 25).map((q) => q.it));
  S.carry.boardAll(); assert.equal(S.run.cargo.length, 70); assert.equal(S.van.full, 70 / 8);
});
test('一级过线刮顶三件，只触发一次，二级弯腰、放下轮子停、再端起恢复', () => {
  for (const lv of [1, 2]) {
    const t = table(lv); t.doors = [{ x: 0, z: 0, nx: 0, n: 1 }]; t.fill(2); frame(t, 0, -1); assert.equal(frame(t, 0, .1), 0);
    t.fill(21); frame(t, 0, 1); const n = frame(t, 0, -.1); assert.equal(n, lv === 1 ? 3 : 0); assert.equal(frame(t, 0, .1), 0);
    if (n) { const top = t.list.at(-1); t._scrape(n); assert.equal(t.S.items.loose[0].it, top.it); assert.equal(t.list.length, 20); }
    else { assert.ok(t.duck > .8); assert.equal(t.S.player.glide.m, 5); t.tool(); assert.equal(t.S.player.glide, null); t.tool(); assert.equal(t.S.player.glide.m, 5); }
  }
});
test('撞墙砸倒，线长最多八米，落地捡回不重记拿取或价格', () => {
  const t = table(), S = t.S; t.fill(50); const orig = new Set(t.list.map((q) => q.it)), price = t.counter.value;
  t._impact('wall', 1, 1, 0); assert.equal(t.hard, 0); t._impact('wall', 5, 1, 0); assert.ok(balance(t, S.player, .02));
  t._tip(t.tx, t.tz); assert.equal(t.fall.len, 8); assert.ok(under(t.fall, { x: 6, z: .5 })); assert.ok(!under(t.fall, { x: 9, z: 0 })); t._land();
  assert.equal(S.items.loose.length, 50); S.out = true; S.run.overT = 20;
  for (const l of S.items.loose.slice()) { l.rest = true; l.hold = 0; S.player.pos.x = l.x; t._scoop(1); }
  assert.equal(t.counter.value, price); assert.equal(t.list.length, 50); assert.ok(t.list.every((q) => orig.delete(q.it))); assert.equal(S.log.filter((e) => e === 'took').length, 50);
});
test('满车照原价换走便宜货，拒收的原件留在盘里', () => {
  const t = table(1, .5), S = t.S; S.van.load(S.take.make('gold', {})); t.fill(1, 'diamond'); t.fill(1, 'cash');
  t.tick = 0; S.player.pos.z = -5; t.dock(.1); assert.equal(S.run.cargo.length, 1); assert.equal(S.run.cargo[0].type, 'diamond'); assert.equal(S.van.full, .5); assert.equal(t.list[0].it.type, 'cash');
});
test('三级先看八米，车在背后也能送，飞行中扑车不重算，拒收货掉在车尾', () => {
  const t = table(3, .5), S = t.S; t.fill(1, 'diamond'); t.fill(1, 'gold'); S.van.mouths[0].rear = -8.01;
  const hold = () => { for (let i = 0; i < 37; i++) t._key(1 / 60, { pressed: !i, down: true }); };
  hold(); assert.ok(!t.used); S.van.mouths[0].rear = -8; hold(); assert.ok(t.used && t.fall); assert.equal(S.run.cargo.length, 1);
  S.carry.boardAll(); assert.equal(S.run.cargo.length, 1); assert.equal(S.items.loose.length, 1); assert.equal(S.items.loose[0].z, -8 + K.reach); assert.equal(S.log.filter((e) => e === 'loaded').length, 1);
});
test('特殊地点、大活和终局不占手', () => {
  for (const opt of [{ big: true }, { mini: true }, { act: 2 }, {}]) { const t = table(), S = t.S; S.run.plan = opt; if (!Object.keys(opt).length) S.run.place.kind = 'special';
    S.player.held = null; let toast; S.ui = { toast: (s) => { toast = s; } }; const m = new Tray(S); m.build(); m.start(); assert.ok(toast); assert.equal(m.tool(), false); assert.equal(S.player.held, null); }
});
test('保安扑到朝外散，同一件货只落一次，人在倒塔期间还能移动', () => {
  const t = table(), S = t.S; t.fill(13); const ids = new Set(t.list.map((q) => q.it));
  t.hand.scatter({ x: 1, z: 0 }); assert.ok(t.fall && t.fall.dx === 1); assert.equal(t.n.fell, 1); assert.equal(S.run.stackFell, 13);
  S.player.pos.set(6, 0, 6); t.hand.scatter({ x: 0, z: 1 }); t._land(); assert.equal(t.n.fell, 1);
  assert.equal(S.items.loose.length, 13); assert.ok(S.items.loose.every((l) => !l.z && l.x > 0 && l.x <= 13 * K.size.gold[0] && ids.delete(l.it)));
});
test('只有一位保安能搭车，离车尾自己下，空盘也不把人记进货单', () => {
  const t = table(), S = t.S, a = { kind: 'guard', x: 1.2, z: 0, y: 0, stun: 3 }, b = { ...a, x: .6 }, far = { ...a, x: 1.21 };
  S.guards = { list: [far, a, b], pin(g, d, by) { g.pin = d; g.by = by; return true; }, stunG(g, d) { g.stun = d; g.pin = 0; g.by = null; } };
  t._guards(false); t._guards(false); assert.equal(t.rider, a); assert.equal(t.n.rides, 1); assert.equal(t.counter.value, 0); assert.equal(t.list.length, 0);
  t._guards(true); assert.ok(!a.pin && a.stun > 0 && !t.rider); assert.equal(S.run.cargo.length, 0); assert.equal(S.van.full, 0);
});
test('普通抛按塔高，墙挡住就留在这边，三级短按不耗喊声', () => {
  const t = table(3), S = t.S; t.fill(15); S.grid.los = (x, z, x1, z1) => z1 < 1.5;
  t._key(.1, { pressed: true, down: true }); assert.ok(!t.fall); t._key(.01, { released: true });
  assert.ok(!t.used); assert.ok(t.fall.len > 0 && t.fall.len < 1.5); t._land(); assert.ok(S.items.loose.every((l) => l.z < 1.5));
  const u = table(); u.fill(15); u._key(.01, { pressed: true, down: true }); assert.equal(u.fall.len, u.height);
});
test('长塔抽样不漏中间的画，未显示的钞票仍在原来的位置上',()=>{
  const t = table(); t.fill(20,'cash'); t.fill(1,'painting'); t.fill(60,'cash');
  assert.equal(t.visible.length,K.layers); assert.ok(t.visible.includes(t.list[20]));
  assert.equal(t.list[20].it.type,'painting'); assert.equal(t.list[21].it.type,'cash');
  assert.ok(Math.abs(t.height-80*K.size.cash[0]-K.size.painting[0])<1e-6);
});
test('要倒时慢到四分之三，放下立刻还原，不抹掉追逐的慢动作',()=>{
  const t = table(), game = t.S.game = {timeScale:1};
  t._slow(true); assert.equal(game.timeScale,.75); t._park(); assert.equal(game.timeScale,1);
  t._lift(); t._slow(true); game.timeScale=.35; t._slow(false); assert.equal(game.timeScale,.35);
  t._slow(true); assert.equal(game.timeScale,.35);
});

test('背包 0、3、6、10 级各配三档盘子，满格停收，卸一格只补一格',()=>{
  for (const [bag,expected] of [[0,[8,11,16]],[3,[15,21,30]],[6,[20,28,40]],[10,[28,39,56]]]) for (const lv of [1,2,3]) {
    const t = table(lv,100,GEAR.backpack.eff.bagCap[bag]), n = expected[lv-1], S = t.S;
    t.fill(n+4,'cash'); assert.equal(t.counter.cap,n); assert.equal(t.counter.slots,n); assert.equal(t.list.length,n);
    assert.equal(S.items.loose.length,4); assert.ok(t.packed); assert.equal(t._one(false),false);
    const notes = () => S.log.filter(m => /盘满了.*先送一趟.*升背包.*更能装/.test(m));
    assert.equal(notes().length,1); assert.ok(t._unload('van',0)); assert.equal(t.counter.slots,n-1);
    assert.ok(!t.packed); t._scoop(1); assert.equal(t.list.length,n); assert.equal(S.items.loose.length,3); assert.equal(notes().length,2);
  }
});
test('金条四格、钱袋八格，空位不够不动原物，旁边能放下的照拿',()=>{
  const t = table(1,100,2), S = t.S; t.fill(1);
  const l = t.stock('coin'); t.stock('cash',.4); t._scoop(1/K.rate);
  assert.equal(t.counter.slots,5); assert.equal(t.list.at(-1).it.type,'cash');
  assert.ok(!t._one(false)); assert.equal(S.items.loose[0],l); assert.equal(l.it.k,0);
  const sh = {type:'gold',n:1,src:{},slots:[new THREE.Vector3()],h:[{}]};
  t.sources.push({x:0,z:0,sh}); t._scoop(1/K.rate); assert.equal(sh.n,1);
  t._scrape(1); t._scoop(1/K.rate); assert.equal(sh.n,0); assert.ok(t.packed);
  t._tip(1,0); t._land(); assert.equal(t.counter.slots,0); assert.equal(t.hand.heft,0);
  assert.equal(S.items.loose.length,4); assert.ok(S.items.loose.filter(q=>q.type==='gold').every(q=>q.hold>=1));
});
test('柜门、罩子、保险柜、墙上的画、没落地的货都不动，打开抽屉后才接',()=>{
  const t = table(1,100,2), pos = new THREE.Vector3(), q = {type:'watch',q:pos,h:{}};
  const nook = {kind:'drawer',items:[q],src:{},open:false}, sh = {type:'gold',locked:true,n:1};
  t.sources.push(...[{nook},{sh},{c:{locked:true},liftOpen:assert.fail,shut:false},{c:{},shut:true,liftOpen:assert.fail},{b:{safe:true}},{art:{taken:false}}].map(v=>({x:0,z:0,...v})));
  t.stock('cash').rest=false; t._scoop(1); assert.equal(t.list.length,0);
  assert.equal(nook.items.length,1); assert.equal(sh.n,1);
  nook.open=true; t._scoop(.01); assert.equal(t.list.length,1); assert.equal(nook.items.length,0);
  const it = t.S.take.make('bond',{}); assert.equal(t.hand.receive(it,{},pos),false);
  t._scoop(1); assert.ok(t.hand.receive(it,{},pos)); assert.equal(t.counter.slots,BAG);
  t._scoop(1); assert.equal(t.hand.receive(it,{},pos),false);
});
test('每秒只看脚步：站稳和慢走三件半、快走两件、冲刺一件，救盘时停收',()=>{
  for (const hz of [20,30,60,120]) for (const loaded of [false,true]) {
    const take=(speed,running=false,tilt=0,warn=0,prime=false)=>{
      const t=table(); if(loaded) t.S.player.bag.push(t.S.take.make('cash',{}));
      Object.assign(t.S.player,{speed,running}); t.tx=tilt; t.warn=warn; if(prime) t._scoop(3);
      for(let i=0;i<20;i++) t.stock('cash');
      const beats=[];
      for(let i=0;i<hz*4;i++) { const prev=t.list.length; t._scoop(1/hz); assert.ok(t.list.length-prev<=1); if(t.list.length>prev) beats.push(i+1); }
      return beats;
    };
    const still=take(0); assert.equal(still.length,14);
    assert.deepEqual(still,take(1)); assert.deepEqual(still,take(0,false,K.warn)); assert.equal(take(0,false,1,.2).length,0);
    assert.equal(take(4).length,8); assert.equal(take(5.4).length,8); assert.equal(take(7,true).length,4); assert.equal(take(2,true).length,4);
    assert.equal(take(0,false,0,0,true).length,15);
    for(let i=0;i<still.length;i++) assert.equal(still[i],Math.ceil((i+1)*hz/3.5));
  }
});
test('盘越高越重，巡逻和摄像头看得更远；放下和倒空都还原',()=>{
  const t=table(1,100,2); assert.equal(t.vision(8),8);
  t.fill(4,'cash'); const w=t.hand.heft, r=t.vision(8);
  t.fill(4,'cash'); assert.ok(t.hand.heft>w && w>0 && t.vision(8)>r && r>8); assert.equal(t.vision(0),0);
  t.tool(); assert.equal(t.vision(8),undefined); t.tool(); assert.ok(t.vision(8)>r);
  t._tip(1,0); t._land(); assert.equal(t.vision(8),8); assert.equal(t.hand.heft,0);
});
test('按住扫钞先装包，站稳后茶盘接着帮忙，不抢伙计预留的最后一捆',()=>{
  const t=table(1,100,2), S=t.S, sh={type:'cash',n:3,res:1,src:{},slots:[],h:[]};
  for(let i=0;i<3;i++) { sh.slots.push(new THREE.Vector3()); sh.h.push({}); }
  t.sources=[{x:0,z:0,sh}]; S.input.btn=()=>({down:true}); t._scoop(1/K.rate); assert.equal(sh.n,3);
  S.player.bag.push(S.take.make('cash',{})); S.interact.active=t.sources[0]; S.player.speed=4; t._scoop(.2); assert.equal(sh.n,3);
  S.player.speed=0; t._scoop(.01); assert.equal(sh.n,2); t._scoop(.01); assert.equal(sh.n,2);
  t._scoop(.2); t._scoop(.2); assert.equal(sh.n,1); assert.equal(t.counter.slots,2);
});
test('包满了按住不放也能接散货，架前先提示摞盘，两边满了才提示送车',()=>{
  const t=table(1,100,2), S=t.S, sh={type:'cash',n:1,res:0,src:{},slots:[new THREE.Vector3()],h:[{}]};
  S.input.btn=()=>({down:true}); S.player.bagSlots=S.player.bagCap;
  const a={sh,rd:2,sub:'',x:0,z:0}; t.sources=[a]; t.prompt(a); assert.match(a.sub,/站稳/);
  t.stock('cash'); t._scoop(1/K.rate); t._scoop(1/K.rate);
  assert.equal(sh.n,0); assert.equal(t.counter.slots,2); t.fill(6,'cash'); a.sub='送回车上'; t.prompt(a); assert.equal(a.sub,'送回车上');
});
test('架上另标占格和锁房里的散货不能越过上限，倒了还能一件件捡回来',()=>{
  const t=table(1,100,2), S=t.S;
  t.sources=[{x:0,z:0,sh:{type:'cash',n:1,src:{slots:2}}}];
  const l=t.stock('cash'); S.areas={under:()=>false,at:()=>({locked:true})}; t._scoop(1/K.rate); assert.equal(t.list.length,0);
  S.areas=null; t._scoop(1/K.rate); assert.equal(t.list[0].it,l.it); t._scoop(1/K.rate); assert.equal(t.sources[0].sh.n,1);
  t._spill({x:1,z:0}); t._land(); assert.equal(t.n.fell,1); assert.equal(t.counter.slots,0);
  const q=S.items.loose[0]; assert.equal(q.it,l.it); assert.ok(q.hold>=1); assert.ok(q.vz!==0);
  q.rest=true; t._scoop(1/K.rate); assert.ok(!t.list.length); q.hold=0; t._scoop(1/K.rate); assert.equal(t.list[0].it,q.it);
});
test('同一背包从空盘到满盘，照玩家负重算走速，试同一脚急转', (ctx)=>{
  const t=table(3,100,GEAR.backpack.eff.bagCap[3]), P=t.S.player;
  Object.assign(P,{bagHeft:0,st:{loadSlow:1},heft:Player.prototype.heft});
  const read=()=>{
    const speed=Player.prototype.speedMult.call(P), sight=t.vision(1);
    P.vx=4; P.vz=0; steady(t,P); P.vx=0; P.vz=4; balance(t,P,1/60);
    const warn=!!t.warn; steady(t,P); return {speed,sight,warn};
  };
  const a=read(); t.fill(15,'cash'); const b=read(); t.fill(15,'cash'); const c=read();
  assert.ok(a.speed>b.speed && b.speed>c.speed); assert.ok(a.sight<b.sight && b.sight<c.sight);
  assert.ok(!a.warn && c.warn); assert.equal(t.vision(1,{kind:'dog'}),undefined);
  ctx.diagnostic(JSON.stringify([a,b,c]));
});
