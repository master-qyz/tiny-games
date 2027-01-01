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
test('近道换边时预告要先于转向，街坊躲车和飞出去的车都留在自己的墙内',async()=>{
  for(const wins of [2,3]) {
    const g=await road('1-4',{wins}),w=g.ways;
    assert.equal(w.short.side,wins===2?-1:1);
    assert.ok(w.read<w.sign && w.a-w.read>=4*g.vRef);
    const sign=w.art.props.find(a=>a.p===w.art.pools.sign);
    assert.ok(sign.view>=w.start-w.read && sign.m[5]*5.7>7.8);
    for(let s=w.start-K.taper;s<w.start+K.taper;s+=.25) {
      const y=w.height(s,10);
      if(Math.abs(s-w.start)<2) assert.ok(y<sign.m[5]*5.7-.5);
      assert.ok(Math.abs(y-w.height(s+.25,10))<.12);
    }
    for(const l of [w.short,w.wide]) {
      const p={s:l.a-5,side:l.side},r=.8;
      w.walk(p,l.x,r); assert.equal(p.branch,l.side);
      for(let s=l.a;s<l.b;s+=2) for(const x of [-18,0,18]) {
        const at=w.walk(p,x,r,s),q=w.bounds(s,l.side);
        assert.ok(at>=q.lo+r && at<=q.hi-r && Math.sign(at)===l.side);
      }
    }
    g.exit();
  }
});
test('高车撒钱、跳台和回头看，镜头留在工地管内、桥下、晾衣绳和吊牌下面',async()=>{
  const seen=new Set();
  for(const c of ['1-4','2-1','4-2','5-2','6-2']) {
    const g=await road(c),w=g.ways;
    for(const l of w.lanes) {
      w.chosen=l.side; seen.add(l.kind);
      if(l.kind==='site') {
        const mid=l.a+K.apron+K.pipe,pipe=w.art.props.find(a=>a.l===l && a.p===w.art.pools.pipe);
        for(let s=mid-K.taper;s<mid+K.taper;s+=.25) {
          const y=w.height(s,9);
          assert.ok(Math.abs(w.height(s+.25,9)-y)<.12);
          if(Math.abs(s-mid)<=K.pipeHalf) for(const x of [-20,0,20]) assert.ok(Math.hypot(w.eye(s,x)-l.x,y/pipe.m[5]-1.8)<2.9);
        }
      }
      if(l.kind==='lane') assert.ok(w.height(l.mid,9)<3.66+K.sight.wash);
      for(const e of l.events) if(e.type==='pier') assert.ok(w.height(e.s,9)<6.7 && Math.abs(w.eye(e.s,l.x+20)-l.x)<l.w*K.bank-K.pier);
      if(l.kind==='mall') for(const a of w.art.props) if(a.l===l && a.p===w.art.pools.sale) {
        const at=g.track.at(a.s),c=Math.cos(at.h),n=Math.sin(at.h);
        if(a.s>l.mid && a.s-l.mid<60) {
          assert.ok(Math.abs(a.m[0]*c-a.m[2]*n)<.01);
          assert.ok(Math.abs((a.m[12]-at.x)*c-(a.m[14]-at.z)*n)>4);
        } else assert.ok(w.height(a.s,9)<a.m[13]-at.y-.8);
      }
    }
    g.exit();
  }
  for(const k of ['mall','river','lane','site']) assert.ok(seen.has(k),k);
});
test('高速的单牌和双牌给竖屏超载车撒钱时的高机位留空',async()=>{
  const g=await road('4-2');
  for(const name of ['gantry0','gantry1']) {
    const sign=g.props.defs.get(name).factory(), panels=sign.children.filter(m=>m.geometry?.type==='PlaneGeometry');
    assert.equal(panels.length,name==='gantry0'?2:1);
    for(const m of panels)assert.ok(m.position.y-m.geometry.parameters.height/2>11.5);
  }
  g.exit();
});
test('氮气喷空以后攒满一格才能再喷，按着不放不会一抽一抽；没喷空的照常',async()=>{
  const {ESCAPE}=await import('../src/data/tune.js'),g=await road('1-4'),v=g.van,cell=v.nitroMax*ESCAPE.nitroCell,go=n=>{v.update(1/60,{x:0,y:0,nitro:n});return v.boosting;};
  let asked=0;g.onDry=()=>asked++;v.v=20;v.boostMin=0;v.nitro=cell*.6;v.dry=false;
  assert.equal(go(true),true); // 剩一点、没喷空过，可以接着喷
  let n=0;while(go(true)&&n++<200);assert.ok(v.dry&&v.nitro<=.021);
  for(let i=0;i<60;i++)assert.equal(go(true),false);assert.equal(asked,0); // 一直按着不算新按
  go(false);go(true);assert.equal(asked,1);
  v.nitro=cell*.97;assert.equal(go(true),false);v.nitro=cell;assert.equal(go(true),true);g.exit();
});
