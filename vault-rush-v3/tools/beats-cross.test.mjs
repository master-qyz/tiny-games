import test from 'node:test';
import assert from 'node:assert/strict';
import { roadlab } from './bots/roadlab.mjs';
import { fileURLToPath } from 'node:url';
import { lane } from './cross-drive.mjs';
const lab = await roadlab(fileURLToPath(new URL('..', import.meta.url)));
const {crossOrder} = await import('../src/escape/cross.js');
const types = ['bus','icecream','fire','wedding','donut','glass','carts'];
const warning = {bus:'horn', icecream:'lockhit', fire:'siren', wedding:'clank', donut:'goldwobble', glass:'gasp', carts:'scrape'};
const opts = {bank:0,wins:2,up:{},seed:71,skill:'none'};
test('横街换路线、教学和非教学接着开也不重复',()=>{
  for(let n=0;n<70;n++) for(const quay of [true,false]) for(const rookie of [true,false]) {
    const list = crossOrder(n,rookie,quay); assert.equal(list.length,new Set(list).size);
    if(rookie) assert.ok(list.every(x=>x==='bus'||x==='wedding'));
    for(const dock of [true,false]) for(const start of [true,false]) assert.notEqual(list[0],crossOrder(n+1,start,dock)[0],String(n));
  }
});
for(const kind of types) for(const [way,name] of ['撞','躲','特技'].entries()) test(kind+' '+name,async()=>{
  let z, hp, stunts, lost, time, E, amt, heard;
  await lab.trip({...opts,wrap(V){
    E = V.cur; z = lane(E,kind,way); const step = V.step;
    E.audio.play = name => { if(z.told && !z.bus && name===warning[kind]) heard = E.t; };
    V.step = dt => { step(dt); if(z.bus && !time) time = E.t; if(E.van.s>z.s+12) E.game.res = true; };
    hp = E.van.hp; lost = E.run.lost; stunts = E.run.stunts; amt = E.run.stuntCash;
  }});
  console.log(kind,name,'离路口', (E.van.s-z.s).toFixed(1),'车况', (E.van.hp-hp).toFixed(1),'掉钱',Math.round(E.run.lost-lost),'奖金', E.run.stuntCash-amt,'最近',z.min,'奶油',z.splat);
  assert.ok(heard < time && E.say.log.some(a=>a[2]===z.title),'先听见，露头后能看见路牌');
  assert.ok(E.van.s>z.s+12 && E.t-time>3); assert.equal(!!z.hit,way===0); assert.equal(E.run.stunts-stunts,way===2 ? 1 : 0);
  if(way===2) { assert.ok(E.run.stuntCash>amt); if(kind==='donut') assert.ok(z.jump && z.inside && E.slowK<1); if(kind==='wedding') assert.ok(z.gap); }
  if(kind==='icecream' && way===2) assert.ok(z.splat);
  if(way===0 && kind==='glass') { assert.equal(E.van.hp,hp); assert.ok(z.shards && E.run.lost>lost); }
  else if(way===0) { assert.ok(E.van.hp<hp); if(kind==='carts') assert.ok(z.scattered && z.parts.length>=10); }
  else assert.equal(E.van.hp,hp);
});
