// 用真路线和碰撞盒，声音、画面交给 roadlab 的空壳。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { roadlab } from './bots/roadlab.mjs';
import { CELLS } from './bot-wind.mjs';
const lab = await roadlab(fileURLToPath(new URL('..', import.meta.url)));
const { choose, parcels } = await import('../src/escape/parcelPlan.js'), { makeRng } = await import('../src/core/util.js'), { PARCEL:K } = await import('../src/data/tune.js');
const opts = { ...CELLS['1-2'], seed:38, skill:'normal' }, dt = 1 / 60;
async function scene(o = {}) {
  let E; await lab.trip({ ...opts, ...o, wrap(V) { E = V.cur; E.game.res = E.run; } });
  E.game.res = null; return E;
}

test('只认身后正在追的警车，有得挑就不重样，教学留香蕉', () => {
  const r = makeRng(31), p = { s:1, slip:0 }, E = { van:{ s:0 }, vRef:25, gross:100, run:{ lost:0 }, plan:{ items:[] }, obs:{ list:[] }, police:{ list:[p] } };
  const used = new Set(), draw = () => choose(E, used, r);
  for (const mode of ['tail','parked','wreck','halt']) { p.mode = mode; for (let i=0; i<60; i++) assert.match(draw(), /^(magnet|spring)$/); p.s = -8; }
  p.mode = 'tail'; for (let i=0; i<5; i++) used.add(draw()); assert.equal(used.size, 5);
  for (let i=0; i<100; i++) assert.notEqual(choose(E, used, r, true), 'banana');
  const prob = k => Array.from({ length: 1500 }, draw).filter(v=>v===k).length;
  const m = prob('magnet'), b = prob('spring'); E.run.lost = 30; assert.ok(prob('magnet') > m * 2);
  E.run.lost = 0; E.plan.items.push({ kind:'spikes', s:50 }); assert.ok(prob('spring') > b * 2);
  E.plan.items.length = 0; E.obs.list.push({ kind:'barricade', s:15 }); assert.ok(prob('spring') > b * 2);
});

test('六条路，首箱赶得上，绕开补给、钉刺和正中线', async () => {
  for (const o of Object.values(CELLS)) {
    const E = await scene(o);
    for (let i=0; i<25; i++) {
      const q = parcels(E, makeRng(i*7919+11), false);
      assert.ok(q.length >= 3 && q.length <= 5); assert.ok(q[0].s / E.vRef <= K.latest);
      for (const b of q) {
        assert.ok(Math.abs(b.x) > E.van.hw+K.touch && Math.abs(b.x) < E.track.half(b.s)-E.van.hw);
        for (const o of E.plan.items) if (['nitro','repair','spikes','copcar'].includes(o.kind)) assert.ok(Math.abs(b.s-o.s) >= (o.kind==='nitro'||o.kind==='repair' ? K.goods : K.exit));
      }
    }
    E.exit();
  }
});

test('教学三条都播完才空投，拐弯也拿到香蕉，用过就收起提示', async () => {
  const E = await scene(CELLS['1-1']), A = E.api.parcel, b = A.boxes.find(b=>b.lesson);
  assert.ok(E.teach && b); A._boxes(dt); assert.equal(b.s,Infinity);
  for (let i=0; i<3; i++) { E.t += 10; E._tipTick(dt); A._boxes(dt); assert.equal(b.s,Infinity); }
  E.t += 10; E._tipTick(dt); A._boxes(dt); assert.ok(Number.isFinite(b.s));
  E.van.s = b.s; E.van.x = 4; A._boxes(dt); assert.deepEqual(A.bag,['banana']); assert.ok(E.tipNow);
  assert.equal(A.tool(),true); assert.ok(E.state.d.seen.parcel); assert.equal(E.tipNow,null);
  A.take('spring'); assert.equal(E.tipNow,null); E.exit();
});

test('两格先拿先用，第三件补氮气，空手让出道具键，换场收干净', async () => {
  const E = await scene(), A = E.api.parcel, v = E.van; v.nitro = 0;
  A.take('magnet'); A.take('goose'); A.take('pepper');
  assert.deepEqual(A.bag,['magnet','goose']); assert.equal(v.nitro,K.full); assert.equal(A.buttons().tool[1],'r_magnet'); assert.match(A.buttons().tool[0], /×2$/);
  E.mods.first('tool'); assert.equal(A.magnet,8); assert.equal(A.buttons().tool[1],'r_goose');
  E.mods.first('tool'); assert.equal(A.flock,6); assert.equal(A.buttons(),undefined); assert.equal(A.tool(),false);
  A.take('banana'); A.tool(); A.take('spring'); const api = E.api; E.exit();
  assert.equal(api.parcel,undefined); assert.equal(A.E,null); assert.equal(A.art,null); assert.equal(A.flock+A.magnet,0);
  for (const list of [A.bag,A.boxes,A.peels,A.flat,A.metal,A.geese]) assert.equal(list.length,0);
  const next = await scene(); assert.equal(next.api.parcel.bag.length,0); next.exit();
});

test('香蕉三道，民车打转，警车互撞只结一次，十二秒清掉', async () => {
  const E = await scene(), A = E.api.parcel, v = E.van; A.use('banana'); A._peels(.3);
  const [l,m,r] = A.peels, s = m.s0-K.peel.back; assert.ok(l.x1 < m.x1 && r.x1 > m.x1);
  const car = E.traffic.add({ t:E.traffic.types[0], s, x:l.x1, v:15 }).fit();
  const cop = E.police.add('car',{s,x:m.x1,v:23}).fit(); A._peels(dt); E.t += .2; A._peels(.2);
  assert.ok(car.daze && Math.abs(car.yaw)>1 && cop.peel); assert.ok(A.police(cop,dt)); assert.ok(Math.abs(cop.yaw)>6);
  const q = E.police.add('suv',{s,x:0}); A.clash(cop,q,10); A.clash(cop,q,10); assert.equal(q.hp,1); assert.ok(q.peel);
  A._peels(12); assert.ok(A.peels.every(p=>p.life<=0)); assert.equal(v.air,false); E.exit();
});

test('一罐胡椒只呛一次，喷嚏会把车拧向墙', async () => {
  const E = await scene(), A = E.api.parcel, v = E.van, p = E.police.add('car',{s:v.s-8,x:v.x,phase:Math.PI/2,v:20});
  A.use('pepper'); A._cloud(dt); assert.equal(p.sneeze,4);
  p.x = E.track.half(p.s)-p.hw; A.police(p,dt); assert.ok(p.vx && p.achoo && p.hp<2);
  p.x = v.x; p.sneeze = 0; A._cloud(dt); assert.equal(p.sneeze,0);
  A._cloud(4); assert.equal(A.pepper,0); A.use('pepper'); A._cloud(dt); assert.equal(p.sneeze,4); E.exit();
});

test('八只鹅会躲车，头鹅追啄、警车倒车，六秒放行', async () => {
  const E = await scene(), A = E.api.parcel, v = E.van;
  A.use('goose'); assert.equal(A.geese.length,8);
  const p = E.police.add('car',{s:A.gooseS-3,x:0,v:20}).fit();
  let hop = false, back = false;
  for (let i=0; i<370; i++) { E.t+=dt; E.dyn.begin(); A.police(p,dt); A._birds(dt); hop ||= A.geese.some(b=>b.hop>0); back ||= p.v<0; }
  assert.ok(hop && back); assert.equal(A.flock,0); assert.equal(A.police(p,dt),false); assert.equal(v.hp,v.maxHp); E.exit();
});

test('弹簧当帧离地，能挪车，落地压桶、震警车，终局已跳桥不能再弹', async () => {
  const E = await scene(), A = E.api.parcel, v = E.van; E.t = 4; v.v = 24; v.x = 0;
  A.take('spring'); E.input.btn('tool').pressed = true; E.update(dt,dt); E.input.btn('tool').pressed=false;
  assert.ok(v.air && v.h>0 && v.vy>0); E.input.move.x = .8;
  for(let i=0;i<28;i++) E.update(dt,dt); assert.ok(v.x>.4 && v.h>3);
  E.input.move.x = 0; while(v.air && v.h>1 && v.airT<2) E.update(dt,dt);
  const o=E.obs.spawn({kind:'barrel',s:v.s+2,x:v.x+3.8}), p=E.police.add('car',{s:v.s,x:v.x-4,v:v.v});
  for(let i=0;i<10 && v.air;i++) E.update(dt,dt);
  assert.ok(!v.air && v.airT>1.2 && v.airT<1.9); assert.ok(o.dead && p.hopAt);
  E.fin.jumped=true; A.take('spring'); A.tool(); assert.equal(A.bag.length,1); E.exit();
});

test('磁铁吸补给、快递和零件，过程中继续掉货也只收四成，连按不重复记账', async () => {
  const E = await scene(), A = E.api.parcel, v = E.van; v.x=0; v.nitro=0; v.hp*=.5;
  const p=E.police.add('car',{s:v.s-9,x:v.x,v:40}); const hp=v.hp;
  for (const kind of ['nitro','repair']) E.obs.spawn({kind,s:v.s+10,x:v.x+5});
  A.boxes[0].s=v.s+16; E.run.lost=100; A.use('magnet');
  const tick = n => { for(let i=0;i<n;i++) { E.t+=dt; E.dyn.begin(); A.update(dt); } };
  tick(100); assert.ok(v.nitro>0 && v.hp>hp && A.bag.length && A.metal[0].stuck && p.v<40);
  E.run.lost+=50; A.use('magnet'); tick(481); assert.equal(A.magnet,0); assert.ok(Math.abs(E.run.lost-90)<1e-6);
  A.use('magnet'); tick(481); assert.ok(Math.abs(E.run.lost-90)<1e-6); E.exit();
});

test('同种子整趟复现，机器人确实会捡、会用', async () => {
  async function run() {
    const log = [], r = await lab.trip({...opts,wrap({cur:E}) {
      const A = E.api.parcel, use = A.use.bind(A); log.push(structuredClone(A.boxes)); A.use = k=>{ log.push([E.t,k]); return use(k); };
    }});
    assert.ok(r.done && log.length>1); globalThis.__vr.cur.exit(); return {log,r};
  }
  assert.deepEqual(await run(),await run());
});

test('连按不覆盖刚撒的胡椒粉、大鹅、磁铁，换件照用',async()=>{
  for(const k of ['pepper','goose','magnet']) {
    const E=await scene(), P=E.api.parcel; P.take(k); P.take(k); P.tool(); E.t+=.18; P.tool();
    assert.deepEqual(P.bag,[k],k); E.t+=1; P.take('banana'); P.tool(); P.tool(); assert.equal(P.bag.length,0); E.exit();
  }
});
test('落地再弹和路上冷却提示三秒内只说一次',async()=>{
  const E=await scene(), P=E.api.parcel, said=[]; E.pops.say=s=>said.push(s); P.take('spring'); E.van.air=true;
  P.tool(); E.t+=.2; P.tool(); E.t+=3; P.tool(); assert.deepEqual(said,['落地再弹','落地再弹']); E.exit();
});
