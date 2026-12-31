// 真车宽、真转向。两种方向各贴一次外墙再撞隔墙，追兵要走得出另一边。
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {roadlab} from './bots/roadlab.mjs';
import {CELLS} from './bot-wind.mjs';
const lab=await roadlab(fileURLToPath(new URL('..',import.meta.url)));
const {BYWAY:K}=await import('../src/data/tune.js');
async function road(cell,opts={}) {
  let E;
  await lab.trip({...CELLS[cell],skill:'normal',seed:71,...opts,wrap({cur:g}) { E=g; g.game.res=g.run; }});
  E.game.res=null; return E;
}
test('教学只铺一段土路，连环劫和借拖车沿用旧路',async()=>{
  const g=await road('1-1'), w=g.ways;
  assert.equal(w.end-w.start,K.easy); assert.equal(w.lanes.length,1); assert.equal(w.main.kind,'dirt'); assert.ok(!w.fork(w.start+40));
  g.exit();
  const h=await road('1-4',{set:{chainN:2}}); assert.ok(!h.ways.active); h.exit();
  const j=await road('1-4',{set:{plan:{mini:'mini1'}}}); assert.ok(!j.ways.active); j.exit();
});
test('六家都能选，两侧互相隔开，合流回到原宽，过街口与大场面保留净空',async()=>{
  const kinds=new Set();
  for(const c of ['1-4','2-1','3-2','4-2','5-2','6-2']) {
    const g=await road(c),w=g.ways;
    assert.ok(w.active && !w.easy,c); assert.ok(w.sign<w.start && w.a<w.b && w.b<w.end);
    assert.ok(w.end-w.start>=g.plan.total*.32); assert.equal(w.left.side,-1); assert.equal(w.right.side,1);
    assert.ok(w.short.w<w.wide.w); assert.ok(g.plan.items.find(o=>o.kind==='nitro' && o.x===w.short.x));
    assert.ok(!g.big || g.big.s1<=w.start || g.big.s0>=w.end);
    assert.equal(w.outer(w.end,1),g.R.half); assert.equal(w.outer(w.start,-1),g.R.half);
    for(const l of w.lanes) {
      kinds.add(l.kind); assert.equal(w.at(l.mid,l.x),l);
      for(let s=l.a;s<l.b;s++) {
        const q=w.bounds(s,l.side); assert.ok(q.hi-q.lo>=2*g.van.hw);
        if(l.side) assert.ok(w.clip(s,0,g.van.hw,l.side)*l.side>=g.van.hw);
        assert.ok(w.eye(s,l.x)<=g.track.half(s)+.1);
      }
    }
    assert.ok(g.plan.items.every(o=>o.kind!=='crosser'||!w.has(o.s)));
    const mesh=g.road.byway, geo=mesh.geometry, ix=geo.index, attrs=Object.values(geo.attributes), versions=attrs.map(a=>a.version);
    for(const attr of attrs) assert.ok(attr.array.every(Number.isFinite));
    assert.ok(ix.array.every(i=>i<geo.attributes.position.count));
    const old=ix.version; let cursor=0;
    for(let i=w.start/40;i<w.end/40;i++) {
      mesh.userData.window(i,i); assert.equal(geo.drawRange.start,cursor);
      assert.ok(geo.drawRange.count>0); cursor+=geo.drawRange.count;
    }
    assert.equal(cursor,ix.count); assert.equal(geo.index,ix); assert.equal(old,ix.version);
    for(const [i,a] of Object.values(geo.attributes).entries()) { assert.equal(attrs[i],a); assert.equal(versions[i],a.version); }
    g.exit();
  }
  assert.equal(kinds.size,6);
});
for(const wins of [1,2]) for(const near of [true,false]) test('擦过两堵墙还能开出岔口 '+wins+' '+(near?'近':'宽'),async()=>{
  const E=await road('1-2',{wins}), w=E.ways,v=E.van,l=near?w.short:w.wide, sd=l.side;
  Object.assign(v,{s:w.a-14,x:sd*3,vx:0,v:v.top0,yaw:0}); E.t=12; E.noWalls=false;
  let inner=0,outer=0;
  for(let i=0;v.s<w.b+10 && i<1500;i++) {
    const dt=1/60; E.t+=dt; v.hp=v.maxHp;
    v.update(dt,{x:v.s<l.mid ? sd:-sd,y:.6,nitro:false}); E.solid.resolve(dt);
    if(!w.fork(v.s)) continue;
    const h=v.hull, q=w.bounds(v.s,sd);
    assert.equal(w.chosen,sd); assert.ok(v.v>2 && Number.isFinite(v.h));
    assert.ok(h.x-h.ex>=q.lo-.01 && h.x+h.ex<=q.hi+.01);
    if(h.x-h.ex<q.lo+.2) sd>0?inner++:outer++;
    if(h.x+h.ex>q.hi-.2) sd<0?inner++:outer++;
  }
  assert.ok(inner && outer && v.s>w.b); E.exit();
});
test('镜头过商场大门要低头，从门头横梁底下钻过去，来回不跳',async()=>{
  let doors=0;
  for(const c of ['2-1','3-2']) {
    const g=await road(c),w=g.ways;
    for(const l of w.lanes.filter(l=>l.kind==='mall')) {
      w.chosen=l.side; const y=s=>w.height(s,5.6);
      for(const e of l.events.filter(e=>e.type==='glass')) {
        doors++; for(let s=e.s-1;s<=e.s+1;s+=.25) assert.ok(y(s)<=K.door[0]+1e-9,c+' '+(s-e.s)); // 横梁厚一米四，底沿 4.71
      }
      for(let s=l.a;s<l.b-.25;s+=.25) assert.ok(Math.abs(y(s+.25)-y(s))<.12);
    }
    g.exit();
  }
  assert.ok(doors>=2);
});
test('警车分路到合流，路牌先亮，浅水减速，河床外沿能开上去',async()=>{
  const g=await road('5-2'), w=g.ways,l=w.wide,v=g.van;
  assert.equal(l.kind,'river'); assert.ok(w.speed(l,{x:l.x})<w.speed(l,{x:l.x+2})); assert.ok(w.ground(l.mid,l.x+6)>0);
  v.s=w.a; v.x=l.x; w.chosen=l.side; g.noSpawn=false; w.update(.03);
  const p=g.police.list.find(p=>p.branch===-l.side); assert.ok(p && g.police.list.some(q=>q.branch===l.side));
  w.route(p); assert.ok(p.away && !w.warned);
  v.s=w.b-25; w.update(.03); assert.ok(w.warned);
  p.s=w.b; w.route(p); assert.ok(!p.away); assert.equal(p.mode,'flank');
  g.exit();
});
