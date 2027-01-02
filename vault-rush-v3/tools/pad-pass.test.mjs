// 触屏目标、清除时机和体检对照，不用浏览器。
import test from 'node:test';
import assert from 'node:assert/strict';
import {Post} from '../src/core/post.js';
import {installPass} from '../src/core/padPass.js';
import {measure} from '../src/ui/bench.js';
import {BENCH} from '../src/data/tune/bench.js';
import {PAD_MANUAL, PAD_RENDER} from '../src/data/tune/quality.js';

test('极致 834×1194 两倍，遮蔽随首层辉光进出，算上投影和镜子不超预算',()=>{
  const cfg=PAD_MANUAL.ultra,post=new Post({getContext:()=>({getExtension:()=>null})});
  post.setup(cfg,true,true);post.size(1668,2388);
  assert.equal(post.rt.samples,4);assert.ok(post.rt.depthTexture);
  assert.equal(post.pAo,undefined);assert.equal(post.pBlur,undefined);
  assert.equal(post.pPre.material.uniforms.tDepth.value,post.rt.depthTexture);
  assert.equal(post.pUp.material.uniforms.tDepth.value,post.rt.depthTexture);
  assert.equal(post.pOut.material.defines.PACKED_AO,1);
  const area=t=>t.width*t.height;
  const pixels=2*area(post.rt)+post.mips.reduce((n,[a,b],i,m)=>n+area(a)+(i<m.length-1?area(b):0),0);
  assert.ok(pixels+PAD_RENDER.tileMap**2<=8500000);
  assert.ok(pixels+PAD_RENDER.roadMap**2+522*115<=8500000);
  post.free();
});

test('只丢本帧的多采样缓冲，在解绑之前丢颜色和深度，标准画法不动',()=>{
  const events=[],fb={},rt={samples:4};
  const gl={READ_FRAMEBUFFER:1,DRAW_FRAMEBUFFER:2,FRAMEBUFFER:3,COLOR_ATTACHMENT0:4,DEPTH_ATTACHMENT:5,invalidateFramebuffer:(...a)=>events.push(a)};
  const renderer={getRenderTarget:()=>rt,properties:{get:()=>({__webglMultisampledFramebuffer:fb})},padAccess:{},shadowMap:{},state:{bindFramebuffer:(...a)=>events.push(a)}};
  const e={renderer,fastPath:true,post:{rt}};
  installPass({gl,e});
  const bind=renderer.state.bindFramebuffer;
  bind(1,fb);bind(2,rt);bind(1,null);
  assert.deepEqual(events,[[1,fb],[2,rt],[1,[4,5]],[1,null]]);
  events.length=0;e.fastPath=false;bind(1,fb);bind(1,null);
  assert.deepEqual(events,[[1,fb],[1,null]]);
});

test('体检按目标面积折算屏数，两项各量四秒，之后恢复抗锯齿、影图和渲染器',async()=>{
  const raf=globalThis.requestAnimationFrame,now=performance.now;
  let t=0,target,mode;
  const info={autoReset:true,programs:[],render:{calls:1,triangles:3},reset(){}},rt={samples:4,width:100,height:100,dispose(){}};
  const draw=()=>{},renderer={info,shadowMap:{enabled:true,autoUpdate:false},getRenderTarget:()=>target,render:draw,clear:draw};
  const e={renderer,fastPath:true,pw:100,ph:100,limit:60,post:{rt},_adapt(){},
    render(){
      assert.equal(rt.samples,mode==='P'?0:4);assert.equal(!!e.fullShadow,mode==='O');
      target=rt;renderer.render();target={width:50,height:50,depthTexture:{compareFunction:515}};renderer.clear();
      target=null;renderer.render();
    }};
  const game={ctx:{},ui:{root:{}},engine:e,cur:{phase:'play',guards:{list:[],spawn(){this.list.push({});}},player:{pos:{set(){}}},grid:{X:x=>x,Z:z=>z},input:{},cam:{}},
    start(){this.ctx.prepareBank(this.cur);},step(){}};
  try {
    assert.match(BENCH.check.order,/OP/);
    performance.now=()=>t;globalThis.requestAnimationFrame=cb=>cb(t+=1000/60);
    const order='OPA',r=await measure(game,{progress(i){mode=order[i-1];},show(){}},0,{...BENCH.check,order});
    for(const row of r.rows.slice(0,2)){assert.ok(row.n>=240&&row.n<=241);assert.equal(row.screens,2.25);}
    assert.equal(rt.samples,4);assert.equal(renderer.shadowMap.autoUpdate,false);assert.equal(renderer.render,draw);assert.equal(renderer.clear,draw);
  }finally{performance.now=now;if(raf)globalThis.requestAnimationFrame=raf;else delete globalThis.requestAnimationFrame;}
});

test('合批矩阵初传完整，后续跨行分段；失去上下文、改动分散时不截断',async()=>{
  const {matrixRange,matrixSlot}=await import('../src/core/padPass.js');
  const {BatchedMesh,BoxGeometry,Matrix4,MeshBasicMaterial}=await import('three');
  const b=new BatchedMesh(64,24,36,new MeshBasicMaterial()),g=b.addGeometry(new BoxGeometry()),m=new Matrix4();
  for(let i=0;i<64;i++)b.addInstance(g);
  const t=b._matricesTexture,w=t.image.width/4;
  matrixSlot(b,1,m);matrixRange(b,undefined);assert.equal(t.updateRanges.length,0);
  let v=t.version;matrixSlot(b,w,m);matrixSlot(b,w-1,m);matrixRange(b,v);
  assert.deepEqual(t.updateRanges,[{start:(w-1)*16,count:16},{start:w*16,count:16}]);
  t.clearUpdateRanges();v=t.version;matrixSlot(b,1,m);matrixSlot(b,63,m);matrixRange(b,v);assert.equal(t.updateRanges.length,0);
});
