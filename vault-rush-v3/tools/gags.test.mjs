// 只试抽签和时长，不需要开页面。
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickGag } from '../src/game/gags.js';
import { GAG } from '../src/data/tune/gags.js';

test('各地方先演两段不同的，全看过之后约半数跳过，读档不换签',()=>{
  for(const key of ['casino','mansion','mint','port','caught','big']) {
    const d={}, a=pickGag(d,key,13), b=pickGag(d,key,11);
    assert.deepEqual(new Set([a,b]),new Set(GAG[key]));
    const copy=structuredClone(d); let skip=0, last=b;
    for(let i=0;i<1000;i++) {
      const id=pickGag(d,key,i+31); assert.equal(id,pickGag(copy,key,i+31));
      if(!id) { skip++; continue; } assert.notEqual(id,last); last=id;
    }
    assert.ok(skip>430&&skip<570);
  }
});
test('满车按货选，只有一种时也不会连着演；响声都在段内',()=>{
  const d={}; assert.equal(pickGag(d,'packed',9,0),'sit'); assert.equal(pickGag(d,'packed',9,0),null); assert.equal(pickGag(d,'packed',9,1),'pop');
  for(const id of ['moth','snip','smog','bag']) { assert.equal(pickGag(d,id,1),id); assert.equal(pickGag(d,id,2),null); }
  for(const [id,t] of Object.entries(GAG.secs)) {
    assert.ok(t>=1.5 && t<=4); let prev=0;
    for(const [time] of GAG.cues[id]||[]) { assert.ok(time>=prev && time<1); prev=time; }
  }
  assert.ok(GAG.van.shut>=.8 && GAG.van.land<GAG.secs.pop && GAG.van.tight<GAG.secs.sit);
});
test('复访不能比原短场更久，淡出黑边的时间已经能走路',async()=>{
  const {SHOW}=await import('../src/data/tune/heist.js');
  for(const k of ['casino','mansion','mint','port']) for(const id of GAG[k]) assert.ok(GAG.secs[id]<=SHOW[k].short.end);
});
