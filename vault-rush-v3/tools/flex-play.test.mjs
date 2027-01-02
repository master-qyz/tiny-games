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

// 游戏只在幕内应用决定，下一次进同一场景才采第二窗。
const windowOf=(f,every,seconds=3)=>{
  const s=f.s;
  for(let i=1,t=0;t<seconds*60;i++){
    const beats=i%every===0?2:1;t+=beats;
    f.step(beats/60,3,60,false);assert.equal(f.s,s);
  }
};
function open(key,kind='heist'){
  const f=new Flex();f.enter(key,kind);return f;
}
test('甲：百分之一到三的零星漏拍不降，固定一成漏拍降了没用，回到原比例并跨局记住',async()=>{
  const f=open('flat');await f.start(()=>25,60);assert.equal(f.s,1);
  for(const n of [100,50,34])windowOf(f,n,12);
  assert.equal(f.pending,null);windowOf(f,10,6);assert.equal(f.pending,1);
  const b=open('flat');assert.equal(b.s,.95);windowOf(b,10);assert.equal(b.cause,'other');
  const c=open('flat');assert.equal(c.s,1);windowOf(c,10,60);assert.equal(c.pending,null);
  assert.equal(open('flat','escape').block,0);
});
test('乙：随像素减少，少漏三成以上才记住；未核完不能继续降',()=>{
  const a=open('fill');windowOf(a,8);const b=open('fill');assert.equal(b.s,.95);
  windowOf(b,30,2);assert.ok(b.check);windowOf(b,30,2);assert.equal(b.check,null);
  assert.equal(open('fill').s,.95);
  const c=open('small');windowOf(c,10);windowOf(open('small'),11);assert.equal(open('small').s,1);
});
test('丙：先无关，再发热；只有负载明显变坏才准重测',()=>{
  windowOf(open('heat'),10);windowOf(open('heat'),10);
  const c=open('heat');assert.equal(c.s,1);windowOf(c,8);assert.equal(c.pending,null);
  windowOf(c,4);assert.equal(c.pending,1);
  const d=open('heat');windowOf(d,50);assert.equal(d.block,0);assert.equal(open('heat').s,.95);
});
test('丁：同一键的旧七成五记录自动失效，体检不写盘，稳定后换成新记录',()=>{
  const old=prefs.flex={key:'upgrade',levels:{heist:{s:.75,clear:false}}};
  const f=new Flex();f.enter('upgrade','heist',false);windowOf(f,10);assert.equal(prefs.flex,old);
  const b=open('upgrade');assert.equal(b.s,1);windowOf(b,100,4);assert.equal(prefs.flex.levels.heist.s,1);
});

test('幕内试升后偶尔漏一拍不回退，发热重新排队；成对围栏先慢后快不误降',async()=>{
  const a=open('lift');await a.start(()=>cost(a,.82),60);windowOf(a,Infinity,17);
  const b=open('lift');await b.start(()=>10,60);assert.equal(b.s,.85);
  windowOf(b,80);assert.equal(b.pending,null);windowOf(b,5);assert.equal(b.pending,4);
  const c=open('stale'),times=[27,26,13,13,14,14];await c.start(()=>times.shift(),60);assert.equal(c.s,1);
});
test('没有幕布时再慢也只排队，降格后连续两窗一样慢就恢复且不再落底',()=>{
  const a=open('bad');windowOf(a,1,10);assert.equal(a.s,1);
  const b=open('bad');assert.equal(b.s,.8);windowOf(b,1,12);assert.equal(b.pending,0);
  const c=open('bad');assert.equal(c.s,1);windowOf(c,1,15);assert.equal(c.pending,null);
});
