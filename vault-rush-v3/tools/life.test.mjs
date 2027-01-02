// 街坊的动作、让车、接手追兵和报酬，不靠抽中某个种子。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roadlab} from './bots/roadlab.mjs';
import {streetPlan} from '../src/escape/lifePlan.js';
import {LIFE as K} from '../src/data/tune.js';
import {Body,VAN,COP,CAR} from '../src/escape/hull.js';
import Life from '../src/escape/life.js';
await roadlab(new URL('..',import.meta.url).pathname);
const {Crowd}=await import('../src/escape/crowd.js'),{lifeToys}=await import('../src/escape/lifeToys.js'),{cost}=await import('./bots/road.js');
const noop=()=>{},dt=1/30;
function make() {
  const v=Object.assign(new Body(VAN),{x:0,s:250,hl:2.7,hw:1.2,tail:0,h:0,top:34,v:34,nitro:.1,nitroMax:1}).fit();
  const g={t:3,van:v,vRef:34,heat:.8,run:{plan:{},seed:73},state:{d:{stat:{runs:7}}},route:{key:'market'},mods:{provide(k,v){g.api[k]=v;}},track:{half:s=>s>800?5:7},zoneAt:s=>s>800?'alley':'street',solid:{A:[v],free:()=>true},storm:{shows:[],wrecks:[]},fin:{trig:1640},big:{s0:712,s1:1010,id:'pileup'},plan:{cross:new Set([6]),body:1710,total:2040,items:[{s:400,kind:'crosser'}],at:()=>({}),police:()=>1,blocked:()=>false},api:{parcel:{boxes:[{s:551},{s:1210}]}},audio:{play:noop},engine:{shake:noop},fx:{emit:noop},floatVan:noop,police:{list:[],squad:{}},traffic:{list:[],zones:[]},obs:{list:[]},heli:{},stunt(){g.prizes=(g.prizes||0)+1;}};
  g.crowd=new Crowd(g); g.crowd.art={begin:noop,plan:noop,draw:noop}; g.crowd.fill=noop;
  const L=new Life(g);
  const play=(kind,side=1)=>{const a={kind,s:302,side,board:true,happy:true}; L.acts=[a]; L.startAct(a); return a;};
  function tick(n=1) { while(n--){ g.t+=dt;v.s+=v.v*dt;v.fit(); L.update(dt); g.crowd.update(dt); } }
  return {g,L,play,tick,v};
}
test('进场名单按趟轮换，避开路口、快递和大场面；教学没有演出',()=>{
  const {g}=make(); let last;
  for(let n=1;n<=60;n++){
    g.state.d.stat.runs=n;g.run.seed=n*307; const list=streetPlan(g);
    assert.deepEqual(streetPlan(g),list); assert.ok(list.length>=3 && list.length<=5);
    assert.equal(new Set(list.map(a=>a.kind)).size,list.length);
    for(const a of list) { assert.ok(a.s<712||a.s>1010);assert.ok(Math.abs(a.s-400)>=K.cross*g.vRef);for(const b of g.api.parcel.boxes)assert.ok(Math.abs(a.s-b.s)>=K.box*g.vRef); }
    assert.notDeepEqual(last,list.map(a=>a.kind));last=list.map(a=>a.kind);
  }
  g.rookie=true;assert.deepEqual(streetPlan(g),[]);
});
test('同一进度换种子，后排每一出都能抽到，不能总是开头几位',()=>{
  const {g}=make(),seen=new Set();
  for(let i=0;i<160;i++){g.run.seed=i+3;for(const a of streetPlan(g))seen.add(a.kind);}
  for(const k of ['granny','delivery','dogs','chair','club','skate','gang','bots','bed','hotdog','birds','juggle','cat','patrol'])assert.ok(seen.has(k),k);
});
test('市街两侧都有人走，也有车；教学没有机车和花样',()=>{
  const {g}=make(); g.rookie=true; g.plan.cross.clear();
  Crowd.prototype.fill.call(g.crowd);
  const ps=g.crowd.list.filter(p=>p.s>=0);
  assert.ok(ps.some(p=>p.kind==='bike'));
  for(const sd of [-1,1]) assert.ok(ps.some(p=>p.kind==='walk'&&p.side===sd));
  assert.ok(ps.every(p=>p.kind==='walk'||p.kind==='bike'));
});
test('高速没人遛弯，热度不足不来骑警',()=>{
  const {g}=make();g.route.key='highway';g.zoneAt=()=>'rail';g.heat=K.patrol.heat-.01;
  assert.ok(streetPlan(g).every(a=>['gang','chair','bed','bots','hotdog'].includes(a.kind)));
  Crowd.prototype.fill.call(g.crowd);assert.ok(g.crowd.list.every(p=>p.s<0||p.kind==='moto'));
});
test('近远两档都在约定面数内',()=>{
  const limits={bike:700,moto:1300,pmoto:1500,kick:350,board:160,chair:1200,pram:500,boxes:400,dog:500,bot:500,bed:700,hotdog:1100};
  const pieces=lifeToys({dyn:{def:(id,f)=>{let n=0;f().traverse(m=>{if(m.isMesh)n+=(m.geometry.index||m.geometry.attributes.position).count/3;});return n;}}});
  for(const [id,max] of Object.entries(limits)){assert.ok(pieces[id]>0&&pieces[id]<=max,id);assert.ok(pieces[id+'Far']>0&&pieces[id+'Far']*3<=pieces[id],id+' 远景 '+pieces[id+'Far']+'/'+pieces[id]);}
});
test('婆婆一起手，玩家、民车和警车都停下；正对着也会弹开，司机先选外道',()=>{
  const {g,play,v,tick}=make(),a=play('granny'),c=Object.assign(new Body(CAR),{v:14}),b=Object.assign(new Body(COP),{v:28});
  g.solid.A.push(c,b);g.police.list.push(b);tick(26);
  assert.equal(c.v+b.v+v.v,0);assert.ok(a.raised);v.v=34;assert.ok(cost(g,0,1.45)>cost(g,3,1.45));
  tick(24);assert.ok(a.stamp && v.air); b.s=a.s-b.hl; tick(6); assert.ok(a.tapped);
});
test('骑行队一串倾斜，餐盒不翻，贴边奖励只算一回',()=>{
  const {g,play,v,tick}=make(),a=play('club'); tick(42);
  assert.equal(a.team.length,4);assert.ok(a.team[0].wave>a.team[3].wave);
  const b=play('delivery');b.s=v.s+34;b.team[0].s=v.s+20; v.x=2.3;tick(32);assert.ok(b.team[0].wave);assert.equal(g.prizes,1);
});
test('先让轮椅反超，再并排领奖；磁铁顺走轮毂盖',()=>{
  const {g,play,v,tick}=make(),a=play('chair');tick(45);assert.ok(a.turn);v.x=1.4;v.s=a.team[0].s;g.api.parcel.magnet=1;tick(24);
  assert.ok(a.win && a.team[0].hub);assert.equal(g.prizes,1);
});
test('六条狗跟同一个主人跑，鹅一来就加快脚步；摩托党收钱帮着挡车',()=>{
  const {g,play,L,tick}=make(),a=play('dogs');g.api.parcel.flock=1;tick();
  assert.equal(g.crowd.list.filter(p=>p.owner===a.team[0]).length,6);assert.equal(a.team[0].speed,K.rush);
  const b=play('gang');b.happy=false;L.threw();b.team[0].s=g.van.s;tick();assert.ok(L.shield>0);
});
test('滑板搭车松手付一瓶，香蕉打滑后能站稳',()=>{
  const {g,play,tick,v}=make(),a=play('skate'); tick(51);assert.ok(a.team[0].grip);g.api.parcel.next=3;tick(5);assert.notEqual(a.team[0].roll,0); tick(72);assert.ok(a.paid);assert.ok(v.nitro>.1);assert.equal(a.team[0].roll,0);
});
test('两个追兵名额才能换一对骑警，钩子减速、贴车喊话，急转后让到路边',()=>{
  const {L,v,tick}=make(),a={kind:'patrol',s:300,side:1};L.acts=[a];L.wait=a;L.dispatch(3,2);assert.ok(!a.on);L.dispatch(3,1);assert.equal(a.team.length,2);tick(65);assert.ok(a.team.some(p=>p.hook));assert.ok(v.v<34);
  const p=a.team[0];p.x=v.x-1.4;p.s=v.s;tick();assert.ok(p.roof);v.vx=7;for(let i=0;i<35;i++){tick();assert.ok(p.atY<=.5);}assert.ok(p.away && !p.roof);
});
test('夹道的后门、拖斗和滑出来的警车也躲开，拥堵时从两侧让',()=>{
  const {g,v,tick}=make(),c=Object.assign(new Body(COP),{s:v.s,x:6,v:32,hl:2.4,hw:1.1,yaw:1.25}).fit();
  g.solid.A.push(c); v.tail=5;
  const p=g.crowd.add('walk',v.s-v.hl-1,-1),b=g.crowd.add('walk',v.s,1);
  for(const q of [p,b]) { q.dir=1;q.step=0;q.lane=-7; }
  v.v=0; tick();assert.ok(p.atY<=.5&&p.atX<=-v.hw-p.radius);assert.ok(b.atX<=-v.hw-b.radius&&b.atY<=.5);
  c.show={on:true,ox:-6,y:1}; g.storm.at_=()=>v.s;g.storm._ext=()=>({W:2.65,L:2.65});tick();
  for(let i=0;i<30;i++){
    assert.ok(b.atY<=.5&&p.atY<=.5);
    assert.ok(Math.abs(b.atX)>2.65+b.radius||Math.abs(b.atS-v.s)>2.65+b.extent);
    tick();
  }
});
test('平时行人和狗队同时出场，名额留得下；踩到弹簧会跳，扣锅会挥拳',()=>{
  const {g,play,tick}=make();
  while(g.crowd.add('wait',260,1)) {}
  for(const p of g.crowd.list) {p.lane=1.5;p.step=1;p.dir=1;}
  const a=play('dogs');assert.equal(g.crowd.list.filter(p=>p.kind==='dog').length,6);
  const p=a.team[0];p.s=g.van.s+10;g.api.parcel.flying=true;tick(2);assert.ok(p.atY>.18);
  g.api.parcel.flying=false;g.api.roadkit={kind:'wok', phase:'throw'};tick();assert.ok(p.cheer);
});
test('正式模型两档的衣服和车漆真的染过，骑警换轮后也守摩托面数',async()=>{
  const {register}=await import('../src/art/gpt/index.js'),{StreetBatch,paints}=await import('../src/escape/lifeBatch.js'),T=await import('three');
  for(const k of ['l_moto','l_pmoto','l_bike','p_rider','p_courier','p_elder','p_cop'])for(const f of ['', '_far'])register((await import('../src/art/gpt/'+k+f+'.js')).default);
  const b=new StreetBatch({scene:new T.Scene()}),mesh=b.mesh,c=mesh.geometry.attributes.color;
  const colors=o=>{
    const {vertexStart:i,vertexCount:n}=mesh.getGeometryRangeAt(o.id);let r=0,g=0,h=0;
    for(let j=i;j<i+n;j++){r+=c.getX(j);g+=c.getY(j);h+=c.getZ(j);}
    return [r,g,h].map(x=>x.toFixed(2)).join('/');
  };
  assert.ok(paints.length>=4);
  for(const far of [0,1])for(const who of ['rider','courier','elder','cop']) {
    const ride=who==='rider'?'bike':who==='cop'?'pmoto':'moto',paint=new Set(),coat=new Set(),n=who==='cop'?2:paints.length;
    for(let j=0;j<n;j++){
      const toy=b.toys[ride+j+(far?'Far':'')];
      assert.ok(toy.tris<=(far?420:1300),ride+' '+toy.tris);
      paint.add(colors(toy));coat.add(colors(b.people[who][far]['ride'+j]));
    }
    assert.equal(coat.size,n,who+' 衣服 '+far);assert.equal(paint.size,n,ride+' 车漆 '+far);
  }
  mesh.dispose();
});
test('远近和步态共一批，换步不重写顶点或索引，口型和衣服在近景保留',async()=>{
  const T=await import('three'),{StreetBatch,poseOf}=await import('../src/escape/lifeBatch.js');
  const scene=new T.Scene(),b=new StreetBatch({scene}),M=b.mesh,m=new T.Matrix4();
  assert.equal(scene.children.length,1);assert.ok(M.isBatchedMesh);
  const G=M.geometry,P=G.attributes.position,I=G.index,ver=[P.version,I.version];
  for(const id of ['granny','elder','clerk','lady','kid','rider','courier','cop']){
    const [near,far]=b.people[id];
    for(const pose of ['idle','walk0','walk1','walk2','walk3','sit','ride','jump']) {
      assert.ok(near[pose].tris>far[pose].tris&&far[pose].tris>0);
      b.begin();b.push(near[pose],m);b.push(far[pose],m);b.end();
      assert.equal(M.getGeometryIdAt(1),far[pose].id);
    }
  }
  assert.equal(poseOf({kind:'granny',act:{stamp:true},raise:true}),'stamp');
  assert.equal(poseOf({roof:1}),'cling');
  b.begin();b.end();assert.equal(M.getVisibleAt(0),false);
  assert.deepEqual([P.version,I.version],ver);assert.equal(G.attributes.position,P);assert.equal(G.index,I);
  M.dispose();
});
test('街坊成群，夜市比老城密，教学和高速另有规矩',()=>{
  const count=key=>{
    const {g,v}=make();g.route.key=key;g.plan.cross.clear();Crowd.prototype.fill.call(g.crowd);
    const ps=g.crowd.list.filter(p=>p.s>=v.s&&p.s<v.s+70);
    for(const side of [-1,1])assert.ok(ps.filter(p=>p.side===side).length>=6);
    assert.ok(ps.filter(p=>p.s<v.s+35).length>=(key==='market'?9:6));
    return ps.length;
  };
  assert.ok(count('market')>count('suburb'));assert.ok(count('downtown')>=14);
});
test('提前入画的骑行队、摩托党、轮椅会在车前跟跑，不排成一团',()=>{
  for(const kind of ['club','gang','chair']) {
    const {g,L,tick,v}=make(),a={kind,s:v.s+g.vRef*K.parade.lead,side:1};L.acts=[a];L.startAct(a);tick(100);
    assert.ok(a.team.every(p=>p.s>v.s&&p.s-v.s<25));
    if(kind==='gang'){const [head,l,r]=a.team;assert.ok(head.s>l.s&&head.s>r.s&&l.x*r.x<0);}
    if(kind==='club'){tick(45);assert.ok(a.team.every(p=>p.wave>0));}
    if(kind==='chair')assert.ok(a.turn);
  }
});
test('超载货堆和两扇后门一起留在街坊身侧',()=>{
  const {g,v,tick}=make(),p=g.crowd.add('walk',v.s,1);
  v.roof={height:1.75}; v.v=0; p.dir=1; p.step=0; p.lane=-7; tick();
  assert.ok(p.atY<=.5&&p.atX>v.hw+p.radius);
  const q=g.crowd.add('walk',v.s-v.hl-.96,-1);q.dir=1;q.step=0;q.lane=-7;tick();
  assert.ok(q.atY<=.5&&q.atX< -v.hw-q.radius);
});
test('提前一秒多侧让，方向取近侧，车身经过街坊时车速和车位照旧',()=>{
  for(const sd of [-1,1]) {
    const {v,g,tick}=make(),p=g.crowd.add('walk',v.s+55,sd);
    p.lane=-6.65;p.dir=1;p.step=0; let started=0,old;
    for(let i=0;i<58;i++) {
      tick();
      if(old!=null)assert.ok(Math.abs(p.atX-old)<=K.yield.rush*dt+1e-7);
      if(!started&&p.atX*sd>.4)started=(p.s-v.s)/v.v;
      assert.ok(p.atY<=.5&&p.atX*sd>0);
      if(Math.abs(v.s-p.atS)<v.hl+p.radius)assert.ok(p.atX*sd>=v.hw+p.radius);
      old=p.atX;
    }
    assert.ok(started>=1&&started<=1.5);assert.equal(v.x,0);assert.equal(v.v,34);
  }
});
test('两边全堵先停，横穿车离开才接着走；不能闪到另一头',()=>{
  const {g,v,tick}=make();v.v=0;
  const p=g.crowd.add('bike',v.s+10,1),c=Object.assign(new Body(CAR),{s:v.s+19,x:0,yaw:Math.PI/2,hw:1.25,hl:12}).fit();
  g.solid.A.push(c);let s=p.s;
  for(let i=0;i<45;i++) {
    tick();assert.ok(p.atY<=.5&&p.atS+p.extent<c.s-c.hull.es);assert.ok(Math.abs(p.atS-s)<=K.cycle*dt+.01);s=p.atS;
  }
  assert.ok(p.rest>K.yield.brake);c.gone=true;tick(30);assert.ok(p.atS>s+K.cycle);
});
test('两轮车先排数量和花色，演出每人不同，摩托党前后不加散骑',()=>{
  const {g,play,L,v}=make(),C=g.crowd;
  for(const kind of ['gang','club','patrol']) {
    const a=play(kind);assert.equal(a.team.length,new Set(a.team.map(p=>p.paint)).size);
    for(const p of a.team)p.s=-99;
  }
  L.acts=[{s:555,kind:'gang'}];assert.equal(C.wheels(450,true),false);assert.equal(C.wheels(565,true),false);
  L.acts=[];g.fin.sd=5000;g.plan.cross.clear();g.zoneAt=()=>'street';
  const seen={bike:new Set(),moto:new Set()};let first;
  for(let i=0;i<260;i++) {
    v.s+=16;
    for(const p of C.list)if(p.s<v.s-20)p.s=-99;
    Crowd.prototype.fill.call(C);
    for(const k of Object.keys(seen)) {
      const group=C.list.filter(p=>p.s>0&&p.kind===k);assert.ok(group.length<=2);
      assert.equal(new Set(group.map(p=>p.paint)).size,group.length);for(const p of group)seen[k].add(p.paint);
    }
    for(const p of C.list.filter(p=>p.s>0&&!p.i&&!['bike','moto'].includes(p.kind)&&(!first||p.start>first.s)).sort((a,b)=>a.start-b.start)){
      const key=p.kind+'/'+p.face;assert.notEqual(first?.key,key);first={s:p.start,key};
    }
  }
  for(const set of Object.values(seen))assert.ok(set.size>=4);
});
test('散骑让车耽搁了，等真从镜头里开过去再请摩托党',()=>{
  const {g,L,v}=make(),a={s:v.s+32,kind:'gang',side:-1},C=g.crowd;
  L.acts=[a];const m=C.add('moto',v.s-12,1);
  m.atS=v.s+5;L.update(dt);assert.ok(!a.on);assert.equal(C.wheels(v.s+K.far,true),false);
  m.atS=v.s-K.mirror;L.update(dt);assert.ok(a.on);assert.equal(a.team.length,K.gang);
  v.s+=K.far*2;for(const p of a.team)p.atS=v.s+6;
  assert.equal(C.wheels(v.s+K.far,true),false);
});
test('散骑到断桥前靠边刹住，不骑到河面上去',()=>{
  for(const kind of ['moto','bike']) {
    const {g}=make(); g.fin.h1=900; g.fin.h2=1020; g.zoneAt=()=>'street'; g.fin.sd=5000; const p=g.crowd.add(kind,820,1); let moved=0;
    for(let i=0;i<900;i++) { const s=p.s; g.crowd.daily(p,p.s-g.van.s,5,1/30); moved=p.s-s; assert.ok(p.s<g.fin.h1,`${kind} 骑到 ${p.s.toFixed(1)}`); }
    assert.ok(p.s>870&&moved<.01,`${kind} 没停稳`);
  }
});
test('横穿车从两边进来时先停在车头以外，不能穿进车里再出来',()=>{
  for(const sd of [-1,1]) {
    const {g,v,tick}=make();v.v=0;
    const p=g.crowd.add('walk',v.s+18,sd),c=Object.assign(new Body(CAR),{s:p.s,x:sd*20,cross:1,vx:-sd*12,yaw:-sd*Math.PI/2,hw:1,hl:2.6}).fit();
    p.lane=.5;p.step=0;p.dir=sd;g.solid.A.push(c);
    let last;
    for(let i=0;i<65;i++) {
      c.x+=dt*c.vx;c.fit();tick();
      if(last)assert.ok(Math.hypot(p.atX-last.x,p.atS-last.s)<=dt*K.yield.rush+.001);
      assert.ok(Math.abs(p.atS-c.s)>=c.hull.es+p.radius||Math.abs(p.atX-c.x)>=c.hull.ex+p.radius);
      assert.ok(p.atY<=.5);last={x:p.atX,s:p.atS};
    }
  }
});
test('街坊画出来就一直画到开过去：预算再紧、脚步再变，也不许半路消失或来回换模型',async()=>{
  const {LifeArt}=await import('../src/escape/lifeArt.js'),{LIFE:K}=await import('../src/data/tune.js');
  // 每步面数不同的假模型，一百来人挤在一起，肯定超预算
  const walk=n=>Object.fromEntries([0,1,2,3].map(i=>['walk'+i,{tris:n+i*40}])),art=Object.create(LifeArt.prototype),van={s:0};
  art.g={van};art.batch={people:{a:[walk(800),walk(230)]},toys:{moto:{tris:1300},motoFar:{tris:420}}};
  const list=Array.from({length:150},(_,i)=>({kind:i%5?'walk':'moto',face:'a',atS:20+i*1.1,grade:0,act:i===60?{}:null})),was=new Map();let shown=0,hidden=0;
  for(van.s=0;van.s<190;van.s+=.6) {
    art.plan(list);let sum=0;
    for(const p of list) {
      const d=p.atS-van.s,w=was.get(p)||0;if(p.grade)sum+=p.price[p.grade-1];
      if(w&&d<=K.far) assert.ok(p.grade>=w,'半路变了 '+d.toFixed(1));
      if(!w&&p.grade&&van.s&&!p.act) assert.ok(d>K.enter,'半路蹦出来 '+d.toFixed(1));
      if(p.grade)shown++;else if(d<K.far)hidden++;
      was.set(p,p.grade);
    }
    assert.ok(sum<=K.modelCost[1]+art.price(list[0])[1]);
  }
  assert.ok(hidden>0&&shown>0);
});
