// 假显卡按像素数花时间。超过一拍就等下次刷新，黑幕试画可直接等围栏。
import test from 'node:test';
import assert from 'node:assert/strict';
import {Flex,flexKey} from '../src/core/flex.js';
import {prefs} from '../src/core/prefs.js';
const cost=(f,limit)=>1000/60*(f.s/limit)**2;
function play(f,limit,n){
  let lost=0,first=0;
  for(let i=0;i<n;i++){
    const beats=Math.ceil(cost(f,limit)*60/1000-1e-8);
    if(beats>1)lost++;
    f.step(beats/60,4,60);if(!first && f.s<=limit)first=(i+lost+1)/60;
  }
  return {lost,first,s:f.s};
}
test('需要 82% 的银行，黑幕、再次进门和连续一分钟，试升失败在幕内撤回',async()=>{
  const f=new Flex();f.enter('pad','heist');
  await f.start(()=>cost(f,.82),60);
  assert.equal(f.s,.8);assert.equal(play(f,.82,3600).lost,0);
  const b=new Flex();b.enter('pad','heist');assert.equal(b.s,.8);
  const seen=[];await b.start(()=>{seen.push(b.s);return cost(b,.82);},60);assert.deepEqual(seen,[.85,.85]);
  const next=play(b,.82,3600);assert.equal(next.lost,0);assert.equal(b.s,.8);
  console.log('第二次进场和一分钟',next);
  b.resume();assert.equal(b.s,.8);
  b.enter('pad','special');assert.equal(b.s,1);b.enter('pad','street');assert.equal(b.s,1);
  b.enter('pad','escape');assert.equal(b.s,1);b.enter('new','heist');assert.equal(b.s,1);
});
test('突然加重半秒内落到八成，连续三秒仍漏才用七成五，忙帧与散漏不降',()=>{
  const f=new Flex();f.enter('hot','heist');play(f,1,300);
  const r=play(f,.82,30);console.log('突然变贵',r);assert.ok(r.first>0&&r.first<=.5);assert.equal(r.s,.8);
  for(let i=0;i<5;i++){f.step(1/30,4,60);play(f,.82,90);}
  assert.equal(f.s,.8);
  play(f,.78,90);assert.equal(f.s,.8);play(f,.78,8);assert.equal(f.s,.75);
  f.enter('other','street');for(let i=0;i<180;i++){f.step(1/30,11,60);f.step(.2,2,60);f.step(1/30,3,30);}
  assert.equal(f.s,1);
});
test('版本、像素、档位、限帧分开，体检不写偏好；有余量才在幕内试升，试错只漏一次',async()=>{
  const e={quality:'ultra',pw:1668,ph:2388,limit:60,safety:{build:'a'}};
  for(const patch of [{quality:'high'},{pw:834},{limit:30},{safety:{build:'b'}}])assert.notEqual(flexKey(e),flexKey({...e,...patch}));
  const f=new Flex();f.enter('cold','heist');play(f,.82,1200);
  const old=prefs.flex;f.enter('cold','heist',false);await f.start(()=>10,60);assert.equal(f.s,.85);
  assert.equal(play(f,.82,3600).lost,1);assert.equal(prefs.flex,old);
});
test('八成每两秒零星漏一次也能记住，不用回满幅重学',()=>{
  const f=new Flex();f.enter('sporadic','heist');
  for(let i=0;i<8;i++){f.step(1/30,4,60);play(f,.82,118);}
  assert.equal(f.s,.8);
  f.enter('sporadic','heist');assert.equal(f.s,.8);assert.equal(f.ready,false);
});
