import test from 'node:test';
import assert from 'node:assert/strict';
import { BENCH as B } from '../src/data/tune/bench.js';
import { diagnosis } from '../src/ui/bench.js';

test('正式体检独立于旧回放，给三段实玩留出时间',()=>{
  const plan=B.live;
  assert.doesNotMatch(plan.order,/[CIJKL]/);
  assert.equal([...plan.order].filter(k=>k==='A').length,3);
  assert.deepEqual([B.play,B.road,B.street],[20000,15000,6000]);
  assert.ok(plan.budget<=100000 && plan.reserve>=B.play+B.road+B.street);
});
test('走位满帧也不能盖住任一实玩段的一帧超时或短暂降清晰度',()=>{
  const rows=Array.from(B.live.order+'MNQR',mode=>({mode,n:180,fps:60,avgS:1,minS:1,slow:17,over:0,stalls:0}));
  for(const k of 'NQR'){
    const run=patch=>diagnosis(rows.map(r=>r.mode===k?{...r,...patch}:r),{cap:60,cargo:1,fork:true},[]).why;
    assert.match(run({minS:.9}),/90%/);
    assert.match(run({over:1}),/1 帧超过|1 play frame/);
    const both=run({minS:.8,over:16});assert.match(both,/80%/);assert.match(both,/16/);
    assert.doesNotMatch(both,/接近|near the frame cap/i);
  }
});

test('两段对照在加时内，按限帧逐次算漏拍',async()=>{
  const {missed}=await import('../src/ui/bench.js'),k=B.replay;
  assert.equal(k.order,'AGSEF');assert.ok(k.span-k.settle>=2000);
  assert.ok(k.span*k.order.length*2<k.limit && k.limit<=25000);assert.ok(B.live.limit<=200000);
  for(const hz of [30,60])assert.deepEqual([.8,1,1.49,1.51,2,3,4].map(n=>missed(1000*n/hz,hz)),[0,0,0,1,1,2,3]);
});
test('对照重走相同主角和镜头路径，按时间插值，不靠帧号',async()=>{
  const {trail}=await import('../src/ui/benchPlay.js'),{PerspectiveCamera}=await import('three');
  for(const road of [true,false]){
    const camera=new PerspectiveCamera(),m={x:0,z:0,s:0},input={bot:{move:{}}},g={input,cur:{input,camera,van:m,player:{pos:m}},step(){}};
    const path=trail(g,road);path.save(0);m.x=camera.position.x=10;path.save(100);
    for(let i=0;i<3;i++){
      path.reset();path.update(.01,20);assert.equal(camera.position.x,2);assert.equal(m.x,2);
      path.update(.02,100);assert.equal(camera.position.x,10);assert.equal(m.x,10);
    }
  }
});
