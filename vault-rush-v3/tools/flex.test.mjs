import test from 'node:test';
import assert from 'node:assert/strict';
import {Flex} from '../src/core/flex.js';
import {Post} from '../src/core/post.js';
import {Engine} from '../src/core/engine.js';
import {PadSafety} from '../src/core/padSafety.js';
import {PAD_MANUAL,TOUCH} from '../src/data/tune/quality.js';
import {summary} from '../src/ui/bench.js';

const run=(f,n,dt=1/60,cpu=4,hz=60)=>{for(let i=0;i<n;i++)f.step(dt,cpu,hz);};
const miss=(f,n=1)=>run(f,n,1/30);

test('半秒内第三次漏拍就降，前两次过期后不能拼凑，连漏连降',()=>{
  const f=new Flex();
  miss(f,2);run(f,30);miss(f);assert.equal(f.s,1);
  run(f,10);miss(f);run(f,10);miss(f);assert.equal(f.s,.95);
  for(const s of [.9,.85,.8]){miss(f,3);assert.equal(f.s,s);}
  assert.equal(f.bottomSlow,false);miss(f);assert.ok(f.bottomSlow);
  run(f,179);assert.equal(f.s,.8);run(f,1);assert.equal(f.s,.85);
});

test('稳三秒才升，试升一秒内再卡立即撤回，该级等待翻倍到三十秒封顶',()=>{
  const f=new Flex();miss(f,6);
  for(const wait of [3,6,12,24,30,30]){
    run(f,60*wait-1);assert.equal(f.s,.9);run(f,1);assert.equal(f.s,.95);
    run(f,58);miss(f);assert.equal(f.s,.9);assert.equal(f.wait[0],3);
  }
  f.reset();miss(f,3);run(f,241);miss(f);assert.equal(f.s,1);
  assert.equal(f.wait[1],3);
});

test('锁 30 只认超过 45 毫秒的帧，忙帧、长停顿不算',()=>{
  const f=new Flex();
  run(f,150,1/30,3,30);run(f,12,.045,4,30);
  run(f,24,.035,9);run(f,4,.081);assert.equal(f.s,1);
  run(f,3,.05,3,30);assert.equal(f.s,.95);
  run(f,1,.2);run(f,90,1/30,4,30);assert.equal(f.s,1);
  run(f,61);miss(f,2);run(f,1,2);miss(f);assert.equal(f.s,1);
});

test('降了仍隔帧漏或每帧都漏，恢复原尺寸，三十秒不再试',()=>{
  for(const good of [0,1,2]){
    const f=new Flex();
    for(let i=0;i<50 && !f.cause;i++){run(f,good);miss(f);}
    assert.equal(f.cause,'other');assert.equal(f.s,1);
    miss(f,899);assert.equal(f.s,1);miss(f);assert.equal(f.cause,'');
    miss(f,3);assert.equal(f.s,.95);
  }
});

test('降了有改善就留下，画质不改变，换场景、暂停后清计数，后台不采样',()=>{
  const f=new Flex();miss(f,12);for(let i=0;i<12;i++){run(f,5);miss(f);}
  assert.equal(f.s,.8);assert.equal(f.cause,'');
  const e=Object.assign(Object.create(Engine.prototype),{auto:false,fastPath:true,cfg:PAD_MANUAL.ultra,quality:'ultra',scale:1,flex:f,_fps:{},stood:{}});
  const old=globalThis.document;
  try{
    e.rest('heist');globalThis.document={hidden:true};
    for(let i=0;i<6;i++)e._adapt(1/30,3);assert.equal(f.s,1);
    document.hidden=false;for(let i=0;i<6;i++)e._adapt(1/30,3);
    assert.deepEqual([e.quality,e.scale,f.s],['ultra',1,.9]);
    e.resetPace();assert.equal(f.s,1);
    for(let i=0;i<180;i++)assert.ok(!e.watchFrames(1/30,true,f.bottomSlow));
    assert.equal(e.asked,undefined);assert.equal(e.fps,30);
  } finally {if(old)globalThis.document=old;else delete globalThis.document;}
});

test('半像素夹边用取整后的视口，主图、深度和各级辉光的存储不动',()=>{
  const p=new Post({getContext:()=>({getExtension:()=>null})});
  for(const cfg of [...Object.values(PAD_MANUAL),TOUCH.mid]){
    p.setup(cfg,true,true);p.size(2388,1604);
    if(!cfg.flex){assert.equal(p.pOut.material.defines.FLEX,undefined);continue;}
    const region=p.region,rt=p.rt,depth=rt.depthTexture,targets=[rt,...p.mips.flat()];
    for(const t of targets)t.setSize=()=>assert.fail('换比例不能重建目标');
    const dims=targets.map(t=>[t.width,t.height]);
    for(const s of [.95,.9,.8,1]){
      p.view(s);const w=Math.round(2388*s),h=Math.round(1604*s);
      assert.deepEqual(rt.viewport.toArray(),[0,0,w,h]);assert.ok(rt.scissor.equals(rt.viewport));assert.equal(rt.scissorTest,s<1);
      assert.equal(p.pOut.material.defines.SHARP,1);
      for(const pass of [p.pOut,p.pPre,...(cfg.ao?[p.pUp]:[])]){
        assert.equal(pass.material.uniforms.region.value,region);
        const shader=pass.material.fragmentShader;
        assert.match(shader,/clamp\(uv \* region.xy, region.zw, region.xy - region.zw\)/);
        if(cfg.ao)assert.doesNotMatch(shader,/texture2D\(tDepth, (?!sceneUV)/);
        if(pass!==p.pUp)assert.doesNotMatch(shader,/texture2D\(t, (?!sceneUV)/);
      }
      for(const [n,size,k,b] of [[w,2388,region.x,region.z],[h,1604,region.y,region.w]]){
        const pixel=u=>size*Math.min(k-b,Math.max(b,k*u));
        for(const [u,x] of [[-1,.5],[0,.5],[.5,n/2],[1,n-.5],[2,n-.5]])assert.ok(Math.abs(pixel(u)-x)<1e-8);
      }
      assert.equal(rt,p.rt);assert.equal(depth,p.rt.depthTexture);assert.deepEqual(targets.map(t=>[t.width,t.height]),dims);
    }
  }
  p.free();
});

test('同帧三段分开记，一帧只算一次，第六帧后不查显卡',()=>{
  const safety=new PadSafety();safety.arm();
  let error=0,n=0;const gl={NO_ERROR:0,getError(){n++;const v=error;error=0;return v;}};
  for(let i=0;i<10;i++){
    for(const phase of ['shadow','main','post']){
      if(!i)error=0x502;
      if(phase==='post')assert.equal(safety.error(gl,phase),undefined);else safety.stage(gl,phase);
    }
  }
  assert.equal(n,21);assert.deepEqual(safety.notes,['gl · shadow · 0x502','gl · main · 0x502','gl · post · 0x502']);
});

test('体检按实画帧统计清晰度，不用最后一帧代替',()=>{
  const r=summary([1,.8,.9].map(s=>({s,ms:30,pixels:100*s*s,update:2,submit:3,calls:1,tris:3})));
  assert.equal(r.minS,.8);assert.equal(r.avgS,.9);assert.equal(Math.round(r.pixels),82);
});
