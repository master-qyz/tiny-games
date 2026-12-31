// 体检单：规则只吃实测值。拿一份有钱、手上有卡的档走一轮，连备份、出门标记和版本号都不能动。
import test from 'node:test';
import assert from 'node:assert/strict';
import { borrow, measure, preview, summary, verdict } from '../src/ui/bench.js';
import { BENCH } from '../src/data/tune.js';
import { State } from '../src/game/state.js';
import { createRun } from '../src/game/run.js';
import { memory } from '../src/core/platform.js';
import { KEY, BAK } from '../src/game/save.js';
import { L } from '../src/i18n.js';

const diagnose = (edits={},info={})=>verdict(Array.from('ABCDEFGHIJ',k=>({fps:30,n:120,submit:3,update:2,...edits[k]})),{cap:60,hz:60,shadow:true,...info});
test('锁帧：放开游戏上限、网页也只有 30、游戏本来就满帧',()=>{
  assert.match(diagnose({J:{fps:60}},{cap:30}),/上限|game cap/);
  assert.match(diagnose({},{hz:30}),/系统|OS/);
  assert.match(diagnose({},{cap:30}),/放开后|barely/);
  assert.match(diagnose({A:{fps:60}}),/接近|near/);
  assert.match(diagnose({A:{n:0}}),/太少|Too few/);
});
test('逐项找提速最大的改动，原本没有投影时不能归咎于阴影',()=>{
  for (const [k,re] of Object.entries({B:/逻辑|logic/,D:/后处理|post/,E:/投影|shadows/,F:/像素|Pixel/,G:/图层|layers/,H:/人物|character/})) assert.match(diagnose({[k]:{fps:60},C:{fps:60}}),re);
  assert.match(diagnose({D:{fps:48},E:{fps:55}},{shadow:false}),/后处理|post/);
  assert.match(diagnose({A:{update:23}}),/主线程|main thread/);
  assert.match(diagnose({A:{submit:21},C:{fps:59}}),/WebGL/);
  assert.match(diagnose({I:{fps:59}}),/差别|close/);
  assert.match(diagnose({D:{fps:60}}),/100%/);
});
test('按真实帧间隔求帧率、最慢 5% 和逐帧均值，慢帧不截短',()=>{
  const rows = Array.from({length:40},(_,i)=>({ms:i===2?100:i===5?60:20,update:1,submit:3,calls:i,tris:500,pixels:1234}));
  assert.deepEqual(summary(rows),{n:40,fps:1000/23,slow:80,p95:20,update:1,submit:3,calls:19.5,tris:500,pixels:1234});
  assert.equal(summary([]).fps,0);
  assert.deepEqual([BENCH.round,BENCH.warm,BENCH.arrival,BENCH.stall],[5000,1000,10000,50]);
});
test('网址直达，读旧档、处理上次离开、关报告和自动存盘都只在内存里',()=>{
  const store=memory(), original=new State(store), temp=new State(null);
  original.d.cash=7654; original.depart(createRun(original.d)); original.save();
  const main=JSON.parse(store.getItem(KEY)); main.v--; const before=JSON.stringify(main);
  store.setItem(KEY,before); store.setItem(BAK,'旧备份');
  assert.ok(preview(temp,store)); assert.equal(temp.storage,null); assert.equal(temp.d.cash,382700);
  assert.ok(temp.d.out); temp.resumeOut(); temp.save(); temp.flushNow();
  assert.equal(store.getItem(KEY),before); assert.equal(store.getItem(BAK),'旧备份');
});
test('临时出发、切后台存档、取消异常重跑，始终不碰玩家进度和备用档',()=>{
  const store=memory(), state=new State(store); state.d.cash=7654; state.d.stat.runs=8; state.save(); state.save();
  const d=state.d, before=JSON.stringify(d), orig=store.getItem(KEY), bak=store.getItem(BAK);
  const game={name:'street',state,ctx:{state,debug:false},cur:{},log:{},scenes:{},paused:false,timeScale:1}, keep={...game};
  for (let restart=0;restart<2;restart++) {
    const back=borrow(game);
    try {
      assert.equal(game.ctx.state,game.state); assert.equal(game.state.storage,null); assert.notEqual(game.state.d,d);
      const o=BENCH.job, run=createRun(game.state.d,{place:o.place,kind:'bank',seed:o.seed,tier:o.tier},{kit:o.kit,force:{...o,kit:true}});
      assert.equal(run.kit.crew[0].id,'driver'); assert.equal(run.place.id,'central'); assert.equal(run.place.name,L('中央商业银行','Central Commercial Bank'));
      game.state.depart(run); game.ctx.state.d.cash=0; game.state.flushNow(); assert.ok(game.state.d.out);
      game.name='heist'; game.cur={run};
    } finally {back();}
    assert.deepEqual(game,keep); assert.equal(game.state.d,d); assert.equal(JSON.stringify(d),before); assert.equal(store.getItem(KEY),orig); assert.equal(store.getItem(BAK),bak);
  }
});

// 假屏幕每秒回调 120 次，游戏上限是 30。直出第一次编译卡六秒，不能让它把 D 整行吞了。
test('十一项各跑足四秒，逐项撤销开关，J 跟屏幕走，K 换旧画法再换回来，后台中止也还原',async()=>{
  const raf=globalThis.requestAnimationFrame, now=performance.now;
  let t=0, cpu=0, mode=0, compiled=false, hide=false, interrupt=0;
  const mesh=name=>({name,isMesh:true,layers:{mask:1}}), floor=mesh('floor'), wall=mesh('walls'), loot=mesh('loot'), light={isLight:true,castShadow:true};
  const batch={mesh:mesh('batch'),recs:[{o:wall,mask:1},{o:loot,mask:1}]};
  const info={autoReset:true,render:{},reset(){this.render.calls=this.render.triangles=0;}};
  const renderer={info,shadowMap:{enabled:true},setRenderTarget(){},clear(){cpu++;assert.equal(mode,9);}};
  const ui={root:{hidden:false}}, visits=[], times=[], swaps=[], signal={progress(i){mode=i;visits.push(i);times.push(t);},hide(){hide=true;},show(){hide=false;}};
  const game={
    ctx:{},ui,cur:{phase:'play',guards:{list:[],spawn(){this.list.push({});}},player:{pos:{set(){}}},grid:{X:x=>x,Z:z=>z},input:{},cam:{},scene:{traverse(fn){[wall,floor,loot,light,batch.mesh].forEach(fn);}},level:{floor:{group:{traverse(fn){fn(floor);}}}},batch},
    start(job){assert.equal(job.place,'central');this.ctx.prepareBank(this.cur);},
    step(){assert.ok(mode!==2 && mode!==9);cpu++;},
    engine:{renderer,fastPath:true,swap(on){assert.equal(mode,11);swaps.push(on);},scale:1,pw:1000,ph:600,limit:30,_adapt(){assert.equal(mode,0);},resize(){this.pw=this.scale*1000;this.ph=this.scale*600;},
      render(_s,_c,_dt,direct) {
        assert.equal(direct,mode===4);assert.notEqual(mode,3);assert.notEqual(mode,9);
        assert.equal(renderer.shadowMap.enabled,mode!==5);assert.equal(light.castShadow,mode!==5);
        assert.equal(this.scale,mode===6?.5:1);assert.equal(ui.root.hidden,mode===7);
        assert.equal(loot.layers.mask,+(mode!==8));assert.equal(batch.recs[1].mask,+(mode!==8));
        assert.equal(wall.layers.mask,1);assert.equal(floor.layers.mask,1);assert.equal(batch.recs[0].mask,1);
        if (direct && !compiled) {t+=6000;compiled=true;}
        info.render.calls=direct?12:42;info.render.triangles=mode===8?10:200;cpu+=2;
      }},
  };
  try {
    performance.now=()=>t+cpu;
    globalThis.requestAnimationFrame=cb=>{ if (mode && mode===interrupt) signal.stop='restart'; cpu=0; t+=t===0?101:1000/120; cb(t); };
    const r=await measure(game,signal,0);
    assert.deepEqual(visits,[1,2,3,4,5,6,7,8,9,10,11]);assert.deepEqual(swaps,[false,true]);assert.equal(game.cur.guards.list.length,4);
    assert.equal(r.entry.stalls,1);assert.equal(r.entry.worst,101);assert.equal(r.info.hz,120);
    const [a,b,c,d,e,f,g,h,i,j]=r.rows;
    for(const x of r.rows){assert.ok(x.n>=120);assert.equal(Math.round(x.fps),x===j?120:30);}
    assert.ok(times[1]-times[0]>=5000);assert.ok(times[4]-times[3]>=10000);
    assert.equal(a.calls,42);assert.equal(a.submit,2);assert.equal(b.update,0);assert.equal(c.submit,0);assert.equal(c.calls,0);assert.equal(c.pixels,0);assert.equal(d.calls,12);
    assert.equal(e.update,1);assert.equal(f.pixels,a.pixels/4);assert.equal(g.tris,200);assert.equal(h.tris,10);assert.equal(i.calls,0);assert.equal(i.update,0);
    assert.equal(hide,false);assert.equal(ui.root.hidden,false);assert.equal(info.autoReset,true);
    mode=0;interrupt=6;assert.equal(await measure(game,signal,t),undefined);
    assert.equal(game.engine.scale,1);assert.equal(game.engine.pw,1000);assert.equal(renderer.shadowMap.enabled,true);
  } finally { performance.now=now; if (raf) globalThis.requestAnimationFrame=raf; else delete globalThis.requestAnimationFrame; }
});

test('二版：三次正常、加倍像素和搬钱都平稳才建议升档，掉帧、没装车、换画质都不算',async()=>{
  const {diagnosis}=await import('../src/ui/bench.js');
  const rows=Array.from(BENCH.check.order+'MN',mode=>({mode,n:150,fps:60,slow:17,over:0,stalls:0,pixels:mode==='L'?1988000:1000000}));
  assert.equal(rows.filter(r=>r.mode==='A').length,3);
  const d=(edits={},info={})=>diagnosis(rows.map(r=>({...r,...edits[r.mode]})),{cargo:23,cap:60,hz:60,...info},[]);
  assert.equal(d().sharp,true);
  for (const patch of [{L:{fps:56}},{L:{pixels:1000000}},{N:{pixels:600000}},{N:{over:8}},{A:{slow:28}},{A:{stalls:1}}]) assert.equal(d(patch).sharp,false);
  assert.equal(d({},{cap:30}).sharp,false);assert.equal(d({},{cargo:0}).sharp,false);
  rows[0].fps=45;assert.equal(d().sharp,false);assert.match(d().why,/波动|vary/);
});
test('慢帧在下一帧落账，同帧拆旧造新照记，离场还原 three 的计数器',async()=>{
  const {watch,record}=await import('../src/ui/benchFrames.js');
  const memory={textures:3,geometries:4},programs=[],info={memory,programs},log=[],samples=[];
  const meter=watch({engine:{renderer:{info}},cur:{},ui:{}});
  try {
    info.memory.textures--;info.memory.textures++;info.memory.geometries++;programs.push({});programs.pop();
    record(meter,log,'M',samples,{t:1000,update:2,submit:4},1051,500);
    record(meter,log,'N',samples,{t:1051},1076,500);
    assert.equal(samples.length,2);assert.equal(log.length,1);
    assert.deepEqual(log[0],{t:1000,key:'M',sec:.5,ms:51,update:2,submit:4,pg:1,geo:1,tex:1,mask:0});
    assert.equal(samples[1].tex,0);
  } finally {meter.close();}
  assert.equal(info.memory,memory);assert.equal(memory.geometries,5);assert.ok(!Object.hasOwn(programs,'push'));
});

test('二版在目标缓冲和还原后各预热一次，晚到的程序只记补热，像素翻倍后恢复',async()=>{
  const raf=globalThis.requestAnimationFrame, now=performance.now, targets=[], rt={};
  let t=0, target, draws=0;
  const info={autoReset:true,programs:[],render:{calls:1,triangles:3},reset(){}};
  const renderer={info,shadowMap:{enabled:true},setRenderTarget(v){target=v;}};
  const e={renderer,fastPath:true,scale:1,pw:1000,ph:600,limit:60,post:{rt},_adapt(){},
    pad:{async compile(){targets.push(target);info.programs.push({});t+=300;}},
    render(_s,_c,_dt,direct){if(direct && ++draws===42){info.programs.push({});t+=180;}},
    resize(){this.pw=this.scale*1000;this.ph=this.scale*600;}};
  const game={ctx:{},ui:{root:{}},engine:e,cur:{scene:{},phase:'play',guards:{list:[],spawn(){this.list.push({});}},player:{pos:{set(){}}},grid:{X:x=>x,Z:z=>z},input:{},cam:{}},
    start(){this.ctx.prepareBank(this.cur);},step(){}};
  try {
    performance.now=()=>t;globalThis.requestAnimationFrame=cb=>cb(t+=1000/60);
    const r=await measure(game,{progress(){},show(){}},0,{...BENCH.check,order:'DLA'});
    assert.deepEqual(targets,[null,rt]);assert.equal(target,null);
    const [d,l,a]=r.rows;assert.equal(d.late,1);assert.equal(d.warm,2);assert.equal(d.over,0);
    assert.equal(r.log.filter(f=>f.late&&f.pg).length,1);assert.equal(Math.round(d.fps),60);
    assert.equal(a.pixels,600000);assert.equal(l.pixels,1192860);assert.equal(e.scale,1);
    assert.ok(!Object.hasOwn(info.programs,'push'));
  } finally {performance.now=now;if(raf)globalThis.requestAnimationFrame=raf;else delete globalThis.requestAnimationFrame;}
});
