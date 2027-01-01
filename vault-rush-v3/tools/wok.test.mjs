// 货要用原件，账用真车。只略过模型和声音。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Grid } from './map/audit.mjs';
import { Take } from '../src/heist/take.js';
import { KIT } from '../src/data/tune.js';
import { ITEMS } from '../src/data/kit.js';
import { createRun } from '../src/game/run.js';
import { fresh } from '../src/game/fresh.js';
import { owned } from '../src/game/kit.js';
import { allowed, edible, emptyPaws, feast, gather, serve, parabola, seconds } from '../src/heist/mods/kit/wokCargo.js';
globalThis.addEventListener ||= () => {}; globalThis.Node ||= class {}; globalThis.location ||= { search:'?lang=zh', hash:'', href:'http://localhost/' };
const { default:Wok, space } = await import('../src/heist/mods/kit/wok.js'), { Items } = await import('../src/heist/items.js'), { VanDock } = await import('../src/heist/van.js');
const nop = () => {}, K = KIT.wok;
function hall(cap=20) {
  const grid = new Grid({ rows:[',,,V,,,',',,,@,,,','###.###','#.....#','#.....#','#.....#','#.....#','#.....#','#######'] }), events = [], placed = [];
  const run = createRun(fresh(0),{place:'corner',kind:'bank',seed:1},{kit:{items:['wok']},force:{kit:true,gear:'fair'}});
  const S = { grid,run,t:1,events,placed,phase:'play',rng:()=>.5,areas:{at:()=>null,under:()=>false,gate:()=>false,rooms:[]},level:{shelves:[]},crack:{hovers:[]},mods:{call:nop},audio:{play:nop},bus:{emit:e=>events.push(e)},engine:{shake:nop},puff:nop,clearRatio:()=>0,carry:{toss:{cancel:nop,juice:{late:nop}}} };
  S.take = new Take(S); S.player = { bag:[],held:null,act:nop,pos:new THREE.Vector3(grid.X(3),0,grid.Z(5)),emptyBag(){return this.bag.splice(0);} };
  S.items = Object.assign(Object.create(Items.prototype),{S,loose:[],fly:[],_id:1,make:type=>({type,mesh:new THREE.Group()})});
  S.van = Object.assign(Object.create(VanDock.prototype),{S,cap,mouth:{x:0,rear:0,y:1.4,stack:{spot:nop,put:c=>placed.push(c)}},base:0,used:0,value:0,maxPieces:Infinity,lastMe:-99,away:true,_evictFx:nop});
  S.van.mouths = [S.van.mouth]; return S;
}
test('一级送锅，二级仍有蹦床，退役物不进店。剧本可单独指定等级',()=>{
  const d = fresh(0), c = {place:'corner',kind:'bank',seed:1}, kit = {items:['wok'],lv:{wok:3}};
  assert.ok(!owned(d).items.includes('wok')); assert.ok(!ITEMS.mitts && !ITEMS.score);
  for (const lv of [1,2,3]) {
    d.street.shops.noodle = lv; const ids = owned(d).items;
    assert.ok(ids.includes('wok') && !ids.includes('mitts') && !ids.includes('score')); assert.equal(ids.includes('tramp'),lv>=2);
    assert.equal(createRun(d,c,{kit}).kit.lv.wok,lv);
  }
  assert.equal(createRun(d,c,{kit:{...kit,lv:{wok:2}},force:{kit:true}}).kit.lv.wok,2);
});
test('空地能架，车口、门线和隔墙不能架',()=>{
  const S = hall(), p = S.player.pos, {x,z} = p; S.van.mouth.x = x; S.van.mouth.rear = z-8;
  assert.ok(space(S,x,z+1)); assert.ok(!space(S,x,S.grid.front.z));
  S.van.mouth.rear = z; assert.ok(!space(S,x,z+1)); S.van.mouth.rear -= 8;
  S.grid.solidBox(x-2,z+.7,x+2,z+1.3,{tag:'wall'}); assert.ok(!space(S,x,z+1) && !space(S,x,z+2.5));
});
test('镇店货、老物件、金猫、剧情大件，举在塔顶也不给下锅',()=>{
  const S = hall(), P = S.player;
  for (const type of ['trophy','relic','part','statue','piano']) {
    const item = S.take.lay(type,{}); assert.ok(!edible(item)); P.held = {kind:'stack',top:{item}}; assert.ok(!allowed(P,3));
    P.held = {kind:'art',item}; assert.ok(!allowed(P,3));
  }
  for (const type of ['atm','pallet','safe']) {
    P.held = {kind:'push',p:{type}}; assert.ok(!allowed(P,1) && allowed(P,2)); P.held.p.seat = true; assert.ok(!allowed(P,3));
  }
});
test('拿在手上、正往手上飞、背包里的同锅走。出锅即入账，车口移动也能落到新位置',()=>{
  const S = hall(), I = S.items, P = S.player, gold = () => ({it:S.take.make('gold',{}),h:I.make('gold')});
  const a = gold(), b = gold(), cash = S.take.make('cash',{}); P.bag.push(cash); P.held = {kind:'stack',bars:[a],air:[b]};
  I.launch(b.h,P.pos,P.pos,{done:()=>assert.fail('已经转往锅里')});
  const batch = emptyPaws(S); assert.equal(I.fly.length,0); assert.ok(!P.held && !P.bag.length); gather(S,batch,8,2);
  I.update(K.pour); let hits = 0; serve(S,batch,'me',8,2,()=>hits++);
  assert.equal(S.run.cargo.length,3); assert.equal(S.placed.length,0); assert.equal(S.run.hoops,0);
  S.van.mouth.x = 6; I.update(2); assert.equal(a.h.mesh.position.x,6); assert.equal(hits,1); assert.equal(S.placed.length,3);
  for (const it of [a.it,b.it,cash]) assert.equal(S.run.cargo.filter(c=>c.item===it).length,1);
});
test('横过房间的整段高过 6.2 米天花板，车尾落猫，车厢口落货',()=>{
  const a = new THREE.Vector3(-12,K.lip,10), v = new THREE.Vector3(); assert.equal(seconds(3,4,{x:0,rear:0}),.75);
  for (const y of [0,1.4]) for (let i=0;i<=100;i++) {
    parabola(v.set(0,y,-6),a,i/100);
    if (!i) assert.deepEqual(v,a); else if (i===100) assert.ok(v.distanceTo(new THREE.Vector3(0,y,-6))<1e-6);
    else if (v.x>-12 && v.x<0) assert.ok(v.y>6.2);
  }
});
test('小宴只取八米内，包间不串门。未揭、被占、没开的都不碰，最多四十件画十件',()=>{
  const S = hall(), I = S.items, make = x=>I.drop(S.take.lay('cash',{}),x,0,0), room = {};
  const a = make(8), b = make(8.1), c = make(2), d = make(1), e = make(3); c.claim = 'crew'; S.areas.at = x=>x===1 ? room : null; S.areas.under = x=>x===3;
  const one = feast(S,0,0); assert.equal(one.length,1); assert.equal(one[0].it,a.it); assert.deepEqual(I.loose,[b,c,d,e]);
  S.areas.at = x=>x===1 || x===18 ? room : null;
  const box = {x:1,z:0,items:[{type:'watch',h:I.make('watch')}],src:{}};
  const opened = {x:18,z:0,items:[{type:'ledger',h:I.make('ledger')}],src:{},open:true}; S.level.nooks = {list:[box,opened]};
  const sh = {x:18,z:0,type:'gold',n:39,res:1,h:Array.from({length:39},()=>I.make('gold')),slots:Array(39).fill({x:18,y:.8,z:0}),src:{}};
  S.level.shelves.push(sh); const list = feast(S,1,0); assert.equal(list.length,40); assert.equal(sh.n,1); assert.equal(opened.items.length,0); assert.equal(box.items.length,1);
  gather(S,list,1,0); assert.equal(I.fly.length,10); I.update(K.pour); serve(S,list,'me',1,0,nop);
  assert.equal(I.fly.length,10); assert.equal(new Set(S.run.cargo.map(c=>c.item)).size,40); assert.equal(S.placed.length,0);
});
test('满车能换就换。同锅里被挤掉的和完全装不下的，仍是原件原价',()=>{
  const S = hall(.5), I = S.items, list = ['gold','diamond','cash'].map(type=>({it:S.take.make(type,{}),x:4,y:1,z:2})), [low,high,last] = list;
  gather(S,list,4,2); I.update(.4); serve(S,list,'me',4,2,nop);
  assert.equal(S.run.cargo.length,1); assert.equal(S.run.cargo[0].item,high.it); assert.equal(S.van.used,.5);
  for (const f of I.fly.splice(0)) f.done(f.h);
  assert.equal(I.loose.length,2); S.out = true; S.run.overT = 60;
  for (const q of [low,last]) { const l = I.loose.find(l=>l.it===q.it); assert.ok(l && l.vz>0); assert.equal(S.take.lock(l.it).k,1); }
});
test('抬脚可以打断。踢翻没出锅的货不入账，原件能再捡',()=>{
  const S = hall(), W = new Wok(S), g = {x:0,z:.5,lure:{who:W}}, it = S.take.make('coin',{});
  S.guards = {list:[g]}; S.ui = {floatAt:nop}; W.st = 'down'; W.drive(g,.6); W.guard(g,'down'); assert.equal(W.drive(g,.4),null); assert.equal(W.st,'down');
  g.lure = {who:W}; W.drive(g,.6); W._cook([{it,h:null,x:1,y:1,z:0}]); W.drive(g,.21);
  assert.equal(W.st,'tip'); assert.equal(S.items.fly.length,0); assert.equal(S.run.cargo.length,0); assert.equal(S.items.loose[0].it,it);
});
test('伙计回程路过，手里和包里的货一锅走，记在伙计名下',()=>{
  const S = hall(), W = new Wok(S), a = S.take.make('cash',{},'crew:rabbit'), b = S.take.make('gold',{},'crew:rabbit');
  const w = {x:0,z:0,state:'home',by:a.by,ch:{setBag:nop},bag:[a],hold:[{it:b,h:S.items.make('gold')}]}; S.crew = {list:[w]};
  W.st = 'down'; W._crew(); assert.ok(!w.bag.length && !w.hold.length); assert.equal(w.state,'idle');
  serve(S,W.cook.list,W.cook.by,0,0,nop); assert.equal(S.run.crewN.rabbit,2); assert.equal(S.run.cargo[0].item,b); assert.equal(S.run.cargo[1].item,a);
});
test('锅热时倒数向上取整。亮起的护宝提示挡住整包货，放下老物件才能装',()=>{
  const S = hall(), W = new Wok(S), t = {}; S.interact = {}; W.st = 'down'; W.cool = 2.05; S.player.bag.push(S.take.make('cash',{}));
  assert.equal(W._ready(t),2); assert.match(t.touch,/3/); W.cool = .1; assert.equal(W._ready(t),2); assert.match(t.touch,/1/); W.cool = 0;
  S.player.held = {kind:'relic',item:S.take.make('relic',{})}; assert.equal(W._ready(t),2); assert.ok(t.sub && S.player.bag.length===1); S.player.held = null;
  assert.equal(W._ready(t),1); W._down(t); assert.equal(W.cook.list.length,1); assert.ok(!S.player.bag.length);
});
test('十四根只画十根，抽样保留头尾。红标按落地批次累计，末件和真车对齐',()=>{
  for (const cap of [3,20]) {
    const S = hall(cap), I = S.items, list = Array.from({length:14},()=>({it:S.take.make('gold',{}),x:1,y:1,z:2}));
    gather(S,list,1,2); assert.equal(I.fly.length,10); assert.ok(list[0].h && list.at(-1).h);
    assert.equal(new Set(I.fly.map(f=>f.t)).size,10); I.update(K.pour);
    const log = []; let total = 0, hits = 0;
    serve(S,list,'me',1,2,()=>hits++,(i,count,net,last)=>{log.push([i,count,last]);total+=net;});
    assert.equal(log.length,0); assert.equal(I.fly.length,10);
    for (let i=0;i<10;i++) assert.ok(Math.abs(I.fly[i].t+i*.07)<1e-6);
    for (let j=0;j<180;j++) I.update(1/60);
    assert.equal(hits,1); assert.equal(log.length,10); assert.ok(log.at(-1)[2]); assert.equal(log.filter(r=>r[2]).length,1);
    assert.equal(total,S.van.value); assert.equal(log.reduce((n,r)=>n+r[1],0),S.run.cargo.length);
    assert.equal(S.placed.length,S.run.cargo.length); assert.equal(I.loose.length+S.placed.length,14);
  }
});
test('弹猫从离地到松手不超过六成秒，出锅推镜头最多一成八',()=>{
  assert.ok(K.catMax<=.6 && K.curl<K.catMax); assert.ok(K.cam<=.18);
});
test('飞过深库，六成秒能起步。后半程跟着脚下走，翻滚完站回原来的高度和大小',()=>{
  for (const hz of [30,60,120]) {
    const S = hall(), W = new Wok(S), P = S.player, root = new THREE.Group(), dt = 1/hz;
    P.ch = { root,mesh:{skeleton:{bones:Array.from({length:40},()=>new THREE.Bone())}} }; P.inv = P.speed = P.yaw = 0; P.r = .35;
    S.interact = {}; S.fx = {emit:nop}; S.guards = {list:[]}; S.input = {btn:()=>({pressed:false})};
    W.x = P.pos.x; W.z = P.pos.z; W.st = 'down'; W._fire = nop; W._range = ()=>0; S.van.mouth.rear = -24;
    W._jump(); assert.ok(P.busy.lock);
    for (let i=0;i<hz*.6;i++) W._ride(dt);
    assert.equal(P.busy,null); assert.ok(root.position.y>6.2); P.speed = 3; P.pos.x += .5; const target = P.pos.clone();
    for (let i=0;i<hz*2;i++) W._ride(dt);
    assert.equal(P.airPose,null); assert.equal(P.pos,root.position); assert.ok(P.pos.distanceTo(target)<1e-6);
    assert.equal(root.scale.x,1); assert.equal(root.rotation.x,0);
  }
});
test('横竖屏推镜头时脚底留在画面内，能同框的车尾也在。金线只切范围，不重传顶点',async()=>{
  const { WokView } = await import('../src/heist/mods/kit/wokView.js'), { CamRig } = await import('../src/heist/cam.js');
  const S = hall(); S.scene = new THREE.Scene(); S.warm = []; S.player.pos.set(0,0,0);
  const A = new WokView(S), C = new CamRig(S), v = S.van.mouth, g = A.trail.geometry;
  A.q = {t:.3,end:1}; const idx = g.index, pos = g.attributes.position;
  for (const asp of [.55,1,1.6,2.1]) for (const z of [-6,-12,-24]) for (const x of [-16,0,4,24]) {
    C.cam.aspect = asp; C.cam.updateProjectionMatrix(); C.t.set(0,0,.6); C.d = 21; v.x=x; v.rear=z;
    A.compose(C,52*Math.PI/180); C._put(C.t.x,.6,C.t.z,C.d); C.cam.updateMatrixWorld();
    const foot = new THREE.Vector3().project(C.cam), mouth = new THREE.Vector3(x,v.y,z).project(C.cam);
    assert.ok(Math.abs(foot.x)<1 && Math.abs(foot.y)<1 && C.d<=21*1.18);
    if (Math.abs(x)<=4 && z>=-12) assert.ok(Math.abs(mouth.x)<1 && Math.abs(mouth.y)<1);
    A.trail.userData.draw(0,0,x,z,.85,.4); assert.ok(g.drawRange.start>0 && g.drawRange.count<idx.count);
    assert.equal(g.index,idx); assert.equal(g.attributes.position,pos); assert.equal(idx.version+pos.version,0);
  }
});
test('倒锅的推镜头只在头一回，往后货照飞、镜头不动；以前用过锅的老存档也不再推',async()=>{
  const { WokView } = await import('../src/heist/mods/kit/wokView.js'),fire=(seen,no)=>{
    const S={cam:{compose:null},state:{d:{seen}},run:{no},van:{mouth:{x:0,z:-9,rear:-8,y:1}},hud:{e:{arrow:{classList:{add(){}}}}}},compose=()=>{};
    WokView.prototype.start.call({S,compose,echoes:[]},0,0,[],true);return S.cam.compose===compose;
  },seen={};
  assert.equal(fire(seen,3),true);assert.equal(fire(seen,3),false);assert.equal(fire(seen,4),false);
  assert.equal(fire({'kit.wok':2},5),false);assert.equal(fire({'kit.wok':5},5),true);
});
