// 不开浏览器。过期货单不能用，提前铺的路要跟现场算的一样，试画出错也不能把空车画成满车。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { fresh } from '../src/game/fresh.js';
import { handRequest, createRun } from '../src/game/run.js';
import { Grid } from '../src/heist/grid.js';
import { MAPS } from '../src/data/maps/index.js';
import { warmView } from '../src/core/warm.js';
import { disposeTree } from '../src/core/engine.js';
import { report } from './smooth-log.mjs';

test('线程只发这一单的牌，换种子后不能串单', async () => {
  const d = fresh(13), request = handRequest(d,null), key = JSON.stringify(request);
  let result; globalThis.onmessage = null; globalThis.postMessage = (data, transfer = []) => { result = structuredClone(data, {transfer}); };
  try {
    await import('../src/heist/prep.worker.js');
    onmessage({data:structuredClone({request})});
    const ready = {key, hand:result.hand}, a = createRun(d,null), b = createRun(d,null,{},ready);
    assert.equal(ready.hand,b.hand); assert.deepEqual(a.hand,b.hand);
    const other = {...a.night,seed:a.seed+1}, c = createRun(d,other,{},ready);
    assert.notEqual(ready.hand,c.hand); assert.deepEqual(c.hand,createRun(d,other).hand);
    for (const id of ['corner','savings','central']) {
      const g = new Grid(MAPS[id]), {W,H,ox,oz,rows,van,solids,circles} = g; circles.push({on:true,x:0,z:0,r:2});
      onmessage({data:structuredClone({map:{W,H,ox,oz,rows,van,solids,circles}})});
      result.field.nav = result.nav;
      assert.deepEqual(result.field,g.distField(van.x,van.rear+1.4));
    }
  } finally { delete globalThis.onmessage; delete globalThis.postMessage; }
});

test('用真附件画一个像素，影子和空实例也画。失败后显隐、层、绘制范围、目标和裁剪完整恢复', async () => {
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),m=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),3);
  const lamp=new THREE.DirectionalLight(), rt=new THREE.WebGLRenderTarget(512,256,{samples:4});
  lamp.castShadow=true;lamp.shadow.map=new THREE.WebGLRenderTarget(64,64);
  m.layers.disableAll(); m.visible=m.material.visible=false; m.count=0; m.userData.cast=true; m.onBeforeShadow=()=>{m.count=0;};m.onAfterShadow=m.onBeforeShadow;
  scene.add(m,lamp);const range=m.geometry.drawRange,children=m.children, shadow=m.onBeforeShadow;
  let active=null;
  const renderer={shadowMap:{autoUpdate:false},getRenderTarget:()=>active,setRenderTarget:t=>active=t,render(s,cam){
    assert.equal(cam,camera);assert.equal(active,rt);assert.equal(rt.samples,4);assert.ok(s.children.includes(m));
    for(const t of [rt,lamp.shadow.map]){assert.equal(t.scissorTest,true);assert.deepEqual(t.scissor.toArray(),[0,0,1,1]);}
    assert.ok(m.layers.test(camera.layers)&&m.visible&&m.material.visible&&m.castShadow);m.onBeforeShadow();assert.equal(m.count,1);m.onAfterShadow();assert.equal(m.count,1);
    throw Error('模拟中断');
  }};
  await assert.rejects(warmView({engine:{renderer,mobile:true,post:{rt}},camera,scene},camera,rt,new Set([m])),/模拟中断/);
  assert.equal(active,null);assert.equal(renderer.shadowMap.autoUpdate,false);
  assert.equal(m.geometry.drawRange,range);assert.equal(m.count,0);assert.equal(m.onBeforeShadow,shadow);
  assert.equal(m.parent,scene);assert.equal(m.children,children);assert.equal(m.layers.mask,0);
  assert.ok(!rt.scissorTest&&!lamp.shadow.map.scissorTest&&!m.visible&&!m.material.visible&&!m.castShadow);
});

test('分次拆景只放掉本单的东西',async()=>{
  const root=new THREE.Scene(),g=new THREE.BoxGeometry(),m=new THREE.MeshBasicMaterial(),t=m.map=new THREE.Texture();
  const freed=[];for(const o of [g,m,t])o.addEventListener('dispose',()=>freed.push(o));
  root.add(new THREE.Mesh(g,m));g.userData.shared=true;await disposeTree(root,{mobile:true});
  assert.deepEqual(freed,[t,m]);
});

test('守门用未取整的任务时间，缺帧、漏画和跳过上车均不能通过',()=>{
  const marks={depart:2000,enter:4000}, summary={events:['破门','开搬','loaded','leave','落锤'],done:true,cargo:1};
  const frames=Array.from({length:1200},(_,i)=>({at:i*50,t:i/20,step:i,scene:'bank',ms:9,task:10,draws:[[0,1,'测试']],tri:1,fresh:[],events:[]}));
  const r={errors:[],long:[],device:[1180,820,2,true,'running'],marks,summary,frames,dt:.05,end:60000,stride:1,afterTrace:true};
  const check=()=>report(null,r,'central');
  frames[0].task=33;frames[200].task=50;assert.deepEqual(check(),[]);
  assert.ok(report(null,r,'central',{marks:{depart:1000,enter:3000}}).includes('从出发到开幕等待过长'));
  assert.ok(report(null,r,'central','').some(x=>x.startsWith('读不到对照')));
  for(const k of ['newTex','newBuf','createVertexArray','getUniformLocation']){
    frames[299][k]=1;assert.ok(check().includes('bank 前15秒有首次使用'));delete frames[299][k];
  }
  frames[300].bytes=65536;assert.deepEqual(check(),[]);frames[300].bytes++;assert.ok(check().includes('bank 上传超限'));delete frames[300].bytes;
  frames[301].program=1;assert.ok(check().includes('bank 首绘或编译'));delete frames[301].program;
  assert.ok(report(null,r,'central',{slow:{bank:1}}).includes('bank 超25毫秒的帧增加'));
  assert.ok(report(null,r,'central',{marks:{depart:1000,enter:4400}}).includes('从出发到开幕等待过长'));
  frames[0].task=33.001;assert.ok(check().includes('bank 长任务'));
  frames[0].task=33;frames[200].task=50.001;assert.ok(check().includes('bank 长任务'));
  delete frames[200].task;assert.ok(check().includes('bank 缺计时或绘制'));
  frames[200].task=50;frames[300].draws=[];assert.ok(check().includes('有游戏帧没有绘制'));
  frames[300].draws=frames[0].draws;delete marks.depart;assert.ok(check().includes('缺出发或破门演出'));
});

import { Engine } from '../src/core/engine.js';
import { PadFrame } from '../src/core/padFrame.js';
import { ENTRY } from '../src/data/tune/quality.js';


test('同程序同格式只实画一次，直出、后期、后视镜都借正式的相机、目标和画法',async()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),mirror=new THREE.PerspectiveCamera();
  mirror.layers.set(1);const rt=new THREE.WebGLRenderTarget(320,180),back=new THREE.WebGLRenderTarget(160,40);
  const a=new THREE.BoxGeometry(),b=new THREE.BoxGeometry(),m=new THREE.MeshBasicMaterial();
  for(const g of [a,b]){const o=new THREE.Mesh(g,m);o.layers.enable(1);scene.add(o);}
  let active=null,clip=false,draws=0,vaos=0,frames=0;
  const box=new THREE.Vector4(2,3,400,300),prog={},gl={drawElements(){draws++;},isContextLost:()=>false};
  const r={state:{useProgram(){}},shadowMap:{autoUpdate:true},getContext:()=>gl,getRenderTarget:()=>active,setRenderTarget:t=>active=t,
    getScissor:t=>t.copy(box),setScissor:(...args)=>args.length===1?box.copy(args[0]):box.set(...args),getScissorTest:()=>clip,setScissorTest:v=>clip=v,
    renderBufferDirect(){vaos++;r.state.useProgram(prog);gl.drawElements(4,3,5123,0);},
    render(s,c){
      if(e.fastPath)assert.equal(e.scene,s);
      assert.equal(active,c===camera?e.post.rt:back);assert.equal(r.shadowMap.autoUpdate,c===camera);
      if(!active){assert.ok(clip);assert.deepEqual(box.toArray(),[0,0,1,1]);}
      for(const o of s.children)r.renderBufferDirect(c,s,o.geometry,m,o,null);
    }};
  const e={renderer:r,mobile:true,fastPath:true,scene,post:{rt:null},safety:{error(){},drain(){},note(){}},_recover(){},pad:{gl,begin(l,edge,c){assert.equal(c,camera);frames++;}}},s={engine:e,scene,camera};
  const direct=r.renderBufferDirect,driver=gl.drawElements;
  await warmView(s);e.post.rt=rt;await warmView(s);await warmView(s,mirror,back);e.fastPath=false;await warmView(s);
  assert.deepEqual([vaos,draws,frames],[8,4,3]);assert.equal(r.renderBufferDirect,direct);assert.equal(driver,gl.drawElements);
  assert.equal(e.scene,scene);assert.equal(clip,false);assert.deepEqual(box.toArray(),[2,3,400,300]);assert.equal(active,null);
});

test('触屏编译按批换材质，灯光一直取原场景。故障后只预编译一次标准画法',async()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),mirror=new THREE.PerspectiveCamera(),light=new THREE.DirectionalLight();
  scene.add(light);const g=new THREE.BoxGeometry(),rt=new THREE.WebGLRenderTarget(256,32);
  const originals=new Map(),batches=[],checks=[];
  for(let i=0;i<=ENTRY.compile;i++){const o=new THREE.Mesh(g,new THREE.MeshBasicMaterial());o.layers.enable(1);scene.add(o);originals.set(o,o.material);}
  const e=Object.create(Engine.prototype),r={getContext:()=>({isContextLost:()=>false}),setRenderTarget:t=>r.rt=t,
    compileAsync(sub,c,target){
      assert.equal(target,scene);assert.ok(target.children.includes(light));assert.equal(r.rt,c===camera?null:rt);
      let n=0;sub.traverse(o=>{n++;if(e.fastPath)assert.equal(o.material.test,c===mirror?'镜':'主');else assert.equal(o.material,originals.get(o));});
      batches.push(n);return Promise.resolve();
    }};
  Object.assign(e,{renderer:r,auto:true,coarse:true,fastPath:true,post:{warm:true,rt:null},shadows(){},_fps:{},
    pad:{e,compile:PadFrame.prototype.compile,material:(m,o,mirror)=>({test:mirror?'镜':'主'})},
    safety:{check(){checks.push(1);return 'link';}},_fallback(){e.fastPath=false;}});
  await e.warm(scene,camera,[[mirror,rt]],true);
  assert.deepEqual(batches,[ENTRY.compile,1,ENTRY.compile,1,ENTRY.compile,1,ENTRY.compile,1]);assert.equal(checks.length,1);
  for(const [o,m] of originals)assert.equal(o.material,m);
});

test('按实际人数分配骨骼行，没动不重传',async()=>{
  const ctx=()=>new Proxy(()=>{},{get:(o,k)=>k==='data'?new Uint8ClampedArray(4):ctx(),apply:ctx});
  globalThis.document={getElementById:()=>null,querySelector:()=>null,createElement:()=>({getContext:ctx})};
  const {Crowd}=await import('../src/street/people/doll.js').finally(()=>delete globalThis.document);
  const d=new Crowd({max:60,near:1}),r=d.rig,t=r.boneTexture;r.trim=true;r.fit(3);
  const h=t.image.height;assert.ok(h>0&&h<t.image.width);const before=t.version;
  r.update();r.fit(3);r.update();assert.equal(t.version,before);
  d.farAt(1);r.update();r.update();assert.equal(t.version,before+1);r.fit(60);assert.ok(t.image.height>h);
  d.dispose();
});

test('回街只先建空货堆。打小票沿用两个实例池，收票释放，空车不留池',async()=>{
  const {prepareHaul,mountHaul}=await import('../src/street/ui/haul.js');
  const scene=new THREE.Scene(),snap={total:5000,lines:[{type:'gold'}]},S={scene,town:{},engine:{tier:0},state:{d:{}}};
  assert.equal(prepareHaul(S,{...snap,empty:true}),undefined);
  S.haul=prepareHaul(S,snap);
  const a=scene.children.slice();assert.equal(a.length,2);assert.ok(a.every(m=>!m.count));
  const h=mountHaul(S,snap);assert.equal(S.haul,null);h.set(1);h.update(10);
  assert.equal(scene.children.length,2);assert.ok(a.every((m,i)=>m.count>0&&scene.children[i]===m));
  h.dispose();assert.equal(scene.children.length,0);
});

test('货位只传变化的一段，视野外来回换货也不会漏传清空的格子',async()=>{
  const {InstPool}=await import('../src/heist/pool.js'),p=new InstPool(new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial()),300,new THREE.Group()),a=p.parts[0].im.instanceMatrix;
  for(let i=0;i<8;i++)p.alloc();
  p.set(5,new THREE.Matrix4());assert.deepEqual(a.updateRanges,[{start:80,count:16}]);
  p.release(2);p.set(7,new THREE.Matrix4());p.release(4);
  assert.deepEqual(a.updateRanges,[{start:32,count:96}]);assert.equal(a.array[32],0);
  a.clearUpdateRanges();p.set(3,new THREE.Matrix4());assert.deepEqual(a.updateRanges,[{start:48,count:16}]);
});
