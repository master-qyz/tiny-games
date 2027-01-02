// 真插件、真车身盒。只把车摆在指定位置，不依赖随机车流和司机恰好撞在一起。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { roadlab } from './bots/roadlab.mjs';
import { CELLS } from './bot-wind.mjs';
const lab=await roadlab(fileURLToPath(new URL('..',import.meta.url)));
const {ROADKIT:K,PARCEL}=await import('../src/data/tune.js'), {roadTool}=await import('../src/data/kit.js');
const opts={...CELLS['1-4'],seed:38,skill:'normal'}, step=1/60;
async function scene(items,lv=1,set) {
  let E; await lab.trip({...opts,extra:{kit:{items:items.split(','),lv:{[items.split(',')[0]]:lv}}},set,wrap(V){ E=V.cur; E.game.res=E.run; }});
  E.game.res=null; E.van.s=E.van.x=E.van.vx=E.van.yaw=0; E.van.v=25; E.van.fit(); return E;
}
const press=E=>E.mods.first('tool'), label=E=>E.mods.first('buttons')?.tool?.[1];
const cop=(E,s,x=0)=>E.police.add('car',{s:E.van.s+s,x,v:E.van.v,side:Math.sign(x)||1});
function tick(E,n=1) { while(n-->0) { E.dyn.begin(); E.api.roadkit.update(step); E.dyn.end(); } }
test('银行第一键优先，两件换序也换招。红布让给蹦床，没带时只有快递', async()=>{
  assert.equal(roadTool({tool:'cape',tool2:'tramp'}),'tramp');
  for(const pair of ['hammer,tray','tray,hammer','wok,tramp','tramp,wok','cape,whistle']){
    const E=await scene(pair); assert.equal(label(E),pair.startsWith('cape')?undefined:pair.split(',')[0]);
    assert.equal(!!E.api.roadkit,!pair.startsWith('cape')); E.exit();
  }
});
test('两格快递优先，冷却在后台转，首次教过、真正出手才写进度',async()=>{
  const E=await scene('hammer'), A=E.api.roadkit, P=E.api.parcel, rings=[];
  E.input.setRing=(...a)=>rings.push(a); E.noSpawn=false; tick(E); assert.equal(E.tipNow,A.tip); assert.ok(A.tip);
  P.take('banana'); P.take('pepper'); assert.equal(label(E),'r_banana'); press(E); assert.equal(label(E),'r_pepper'); press(E);
  assert.equal(A.uses,0); assert.equal(A.gap,1); assert.equal(label(E),'hammer'); assert.ok(!E.state.d.seen[A.seen]); press(E); press(E);
  assert.equal(A.uses,1); assert.equal(A.gap,K.hammer.gap); assert.ok(E.state.d.seen[A.seen]); assert.notEqual(E.tipNow,A.tip);
  P.take('magnet'); tick(E,30); assert.equal(rings.at(-1)[1],null); press(E); tick(E); assert.ok(A.cd<K.cd && rings.at(-1)[1]>0);
  A.tip=null; tick(E,60*K.cd); assert.equal(A.cd,0); assert.equal(rings.at(-1)[1],null); assert.equal(A.tip,null);
  press(E); assert.equal(A.uses,2); const api=E.api; E.exit(); assert.equal(api.roadkit,undefined);
});
test('铜锅找最近的警车，真碰撞才传，只传两次；没有追兵不空耗',async()=>{
  const E=await scene('wok'), A=E.api.roadkit; press(E); assert.equal(A.cd,0);
  const q=cop(E,-11),p=cop(E,-5),r=cop(E,-16),f=cop(E,-24);
  press(E); assert.equal(A.target,p); tick(E,34); assert.equal(A.phase,'blind'); assert.ok(E.mods.first('police',p,step)); assert.ok(p.freeRoll);
  for(const [a,b] of [[p,q],[q,r],[r,f]]) {
    b.s=a.s-4.25; b.x=a.x; a.fit(); b.fit(); E.solid.resolve(step);
    assert.ok(a.wreck); assert.equal(a.freeRoll,false); tick(E,26);
  }
  assert.equal(A.hits,3); assert.equal(A.pass,2); assert.equal(A.flips,3); assert.ok(!f.wreck); tick(E,45); assert.equal(A.phase,''); E.exit();
});
test('锅盖五秒后弹回，二级冒汽，三级回程捎车，终局收队不抢方向',async()=>{
  const E=await scene('wok',3), A=E.api.roadkit, p=cop(E,-10), q=cop(E,-11,3);
  press(E); tick(E,34); assert.ok(q.slip>0); tick(E,299); assert.equal(A.target,p); tick(E,2); assert.equal(A.phase,'back'); assert.ok(!p.freeRoll);
  const r=cop(E,-4); tick(E,42); assert.ok(r.wreck); assert.ok(!p.wreck && !A.touched.has(p)); assert.equal(A.phase,''); tick(E,600);
  press(E); tick(E,34); E.fin.leash=()=>1; assert.equal(A.police(p,step),false); assert.equal(A.phase,'back'); E.exit();
});
test('茶盘碰两边护墙，从下面铲翻两辆；接住有钱，漏接多等一段',async()=>{
  for(const miss of [false,true]){
    const E=await scene('tray',3),A=E.api.roadkit,v=E.van; const a=cop(E,-4,3),b=cop(E,-10,-4);
    press(E); let low=0,high=0;
    while(A.phase==='out') { tick(E); low=Math.min(low,A.x); high=Math.max(high,A.x); }
    assert.ok(low<-3 && high>3); assert.ok(a.wreck && b.wreck && a.w.z!==0); const n=E.run.stuntCash;
    if(miss) v.x=K.tray.grab+.1; tick(E,57);
    assert.equal(A.catch,miss?0:1); assert.equal(E.run.stuntCash>n,!miss); assert.equal(A.total,K.cd+(miss?K.tray.roll:0));
    assert.equal(A.phase,miss?'roll':''); tick(E,170); assert.equal(A.phase,''); E.exit();
  }
});
test('茶盘二级扫路障，三级回程端补给',async()=>{
  const E=await scene('tray',3), A=E.api.roadkit;
  E.obs.spawn({kind:'barrel',s:-4,x:3}); const o=E.obs.list.at(-1); press(E); tick(E,100); assert.ok(o.dead);
  E.van.hp=1; E.obs.spawn({kind:'repair',s:-4,x:0}); tick(E,56); assert.ok(E.van.hp>1); E.exit();
});
test('抡一圈扫两边、车头、车尾，打飞民车、路障和横街招牌，远处够不着',async()=>{
  const E=await scene('hammer',3), A=E.api.roadkit;
  const list=[cop(E,-5),cop(E,5),cop(E,0,-3),cop(E,0,3),E.traffic.add({t:E.traffic.types[0],s:0,x:3.4,wait:1})], far=cop(E,10);
  for(const kind of ['donut','glass']) { const z={kind,s:4,side:1}; E.traffic._crosser(z); z.bus.x=0; z.bus.fit(); list.push(z.bus); }
  for (const kind of ['barricade','spikes','cont','repair','ramp']) E.obs.spawn({s:3,x:0,kind});
  const obs=E.obs.list.slice(-5); press(E); tick(E,64); assert.equal(A.phase,''); assert.ok(list.every(c=>c.wreck && c.vy>0),JSON.stringify(list.map(c=>[c.toy||c.kind,c.wreck,c.s,c.x,c.hull.es])));
  assert.equal(far.wreck,false); assert.deepEqual(obs.map(o=>o.dead),[true,true,true,false,false]); assert.equal(list.at(-1).zone.flee,true);
  for(const b of E.bodies.list) assert.ok(Number.isFinite(b.y+b.vs+b.vx)); E.exit();
});
test('锤子打出去的路障真飞到下一辆才算，三级礼花打滑，二级能再抡残骸',async()=>{
  const E=await scene('hammer',3), A=E.api.roadkit; E.obs.spawn({kind:'crate',s:3,x:0});
  const p=cop(E,12),q=cop(E,12,3),w=cop(E,0,-3); E.police.kill(w,1,null); w.still=true;
  press(E); tick(E,13); assert.ok(!p.wreck);
  for(let i=0;i<9;i++) E.bodies.update(step);
  assert.ok(p.wreck && q.slip>0); tick(E,36); assert.equal(w.still,false); E.exit();
});
test('蹦床实际越过弹簧的高度和距离，车顶接跳发奖金，二级弹追兵、三级能下踩',async()=>{
  const E=await scene('tramp',3), A=E.api.roadkit, v=E.van; press(E);
  for(let i=0;i<34;i++) E.update(step,step);
  assert.ok(A.flying && v.air && v.lift>PARCEL.spring.up); assert.ok(A.dive); assert.equal(E.mult.get('police'),K.tramp.police);
  const p=cop(E,A.s-v.s); tick(E); assert.ok(p.wreck);
  let max=0; const s=v.s; while(v.vy>0 || v.h>3) { E.update(step,step); max=Math.max(v.h,max); }
  assert.ok(max>PARCEL.spring.up**2/48 && v.s-s>v.v*2*PARCEL.spring.up/24);
  press(E); assert.equal(v.vy,-K.tramp.dive);
  for(let i=0;i<2;i++) {
    const q=cop(E,0,v.x), pay=E.run.stuntCash; v.h=q.K.h; v.vy=-1; v.fit(); tick(E);
    assert.ok(q.wreck && v.vy>0 && E.run.stuntCash>pay);
  }
  assert.equal(A.stomps,2); E.fin.jumped=true; tick(E); assert.ok(!A.flying && !A.dive); E.exit();
});
test('同一路段同车速，蹦床实际落点比快递弹簧远，最高点也更高',async()=>{
  async function jump(tramp) {
    const E=await scene('tramp',2), v=E.van;
    if(!tramp) E.api.parcel.take('spring');
    press(E); let air=false, start, top=0;
    for(let i=0;i<240;i++) {
      E.update(step,step);
      if(v.air) { if(!air) start=v.s; air=true; top=Math.max(top,v.h); }
      else if(air) break;
    }
    assert.ok(air && !v.air); const distance=v.s-start; E.exit(); return {top,distance};
  }
  const a=await jump(false), b=await jump(true);
  assert.ok(b.top>a.top && b.distance>a.distance); console.log({spring:a,tramp:b});
});
test('雨天、拖斗、八派和快递共用，练习单不依赖快递，五趟重跑同种子相同',async()=>{
  const schools=['net','breath','chaos','ole','ghost','few','through','united'];
  for(const [i,id] of schools.entries()) {
    const kit=['wok','tray','hammer','tramp'][i%4], E=await scene(kit,3,{mods:{escape:['night/rain','road/trailer','road/'+id]},chainN:i%2});
    assert.ok(E.van.tail && E.wet); if(i%2) assert.ok(!E.api.parcel); else { E.api.parcel.take('pepper'); press(E); }
    cop(E,-4,2); press(E); for(let j=0;j<240;j++) E.update(step,step);
    assert.ok(E.api.roadkit.uses && Number.isFinite(E.van.s+E.van.hp+E.van.h)); E.exit();
  }
  let before;
  for(let i=0;i<5;i++){
    const r=await lab.trip({...opts,extra:{kit:'hammer'}}); assert.ok(r.done); const A=__vr.cur.api.roadkit, out=[r.T,r.hurt,r.kills,r.ok,A.uses,A.flips]; if(i) assert.deepEqual(out,before); before=out; __vr.cur.exit();
  }
});
test('铜锅从车尾抛出，经过镜头时从侧面绕，追兵变道也不突然换边',async()=>{
  const E=await scene('wok'),A=E.api.roadkit,p=cop(E,-20,1),put=E.dyn.put.bind(E.dyn);
  let x;
  E.dyn.put=(pool,s,dx,...args)=>{ if(pool===A.art.prop)x=dx; return put(pool,s,dx,...args); };
  press(E); tick(E,16); assert.ok(x>3);
  p.x=-1; p.fit(); tick(E); assert.ok(x>3 && x<E.track.half(-11));
  tick(E,17); assert.equal(A.phase,'blind'); assert.ok(Math.abs(x-p.x)<.01); E.exit();
});

test('三键分别出手，快递只借第一键，换序不把第二第三键往前挪',async()=>{
  for (const ids of ['wok,tray,tramp','tramp,hammer,wok','cape,tramp,tray']) {
    const E=await scene(ids), A=E.api.roadkit, keys=['tool','tool2','tool3']; cop(E,-12);
    ids.split(',').forEach((id,i)=>assert.equal(A.buttons()[keys[i]]?.[1],id==='cape'?undefined:id));
    E.api.parcel.take('banana');
    for (const n of keys.slice(1)) assert.ok(E.mods.first('tool',n));
    assert.equal(E.api.parcel.bag.length,1); press(E); press(E);
    assert.ok(A.all.every(g=>g.uses===1 && g.cd>0)); tick(E,20);
    assert.ok(A.all.every(g=>g.cd<K.cd)); E.exit();
  }
});

test('冷却中捡快递，换标签那一帧也要去掉灰圈',async()=>{
  const E=await scene('hammer'), A=E.api.roadkit, P=E.api.parcel;
  press(E); const cd=A.ring; assert.ok(cd>=0); P.take('banana'); assert.equal(A.ring,-1);
  press(E); assert.equal(A.ring,cd); E.exit();
});
