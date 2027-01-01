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
