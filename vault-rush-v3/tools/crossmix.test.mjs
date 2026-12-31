// 横街与随车本事叠加：撒钱、追车、过圈、碰撞与奖钱各走原来的入口。
import test from 'node:test';
import assert from 'node:assert/strict';
import { roadlab } from './bots/roadlab.mjs';
import { fileURLToPath } from 'node:url';
import { lane } from './cross-drive.mjs';
const lab = await roadlab(fileURLToPath(new URL('..', import.meta.url)));
for(const kind of ['icecream','glass','carts','fire','wedding','bus','donut']) test('撒钱后过横街 '+kind,async()=>{
  let z, cop, thrown, slipped, hit, E;
  const escape = ['road/net','road/few','road/chaos','road/through'];
  await lab.trip({bank:0,wins:2,up:{},seed:71,skill:'none',set:{mods:{escape}},wrap(V){
    E = V.cur; z = lane(E,kind,kind==='glass'||kind==='carts' ? 0 : 2);
    assert.equal(E.mods.list.length,escape.length+1); // 多一个快递箱
  },each(g){
    const v = g.van, left = z.s-v.s;
    if(!thrown && left<90) { g.throwCash(); thrown = true; }
    const chase = kind==='bus' || kind==='wedding';
    if(!cop && (kind==='fire' ? left<12 : chase ? left<0 : left< -5)) {
      const cart = kind==='carts' && z.parts.find(c=>Math.abs(c.x)<g.R.half);
      cop = g.police.add('suv',{s:cart ? cart.s : z.s-(kind==='fire' ? 17 : chase ? 9 : 0),x:cart ? cart.x : z.cx ?? z.bus.x,v:chase ? 33 : 0,blind:true});
      if(chase) g.police.update = dt=>{ if(!cop.wreck) g.police._move(cop,dt); };
    }
    if(cop) { slipped ||= cop.slip>0; hit ||= cop.wreck || cop.hit>0; }
    if(left< -18) g.game.res = true;
  }});
  assert.equal(E.count.throws,1); assert.ok(z.bus); assert.ok(E.run.lost>0);
  if(['icecream','glass','fire'].includes(kind)) assert.ok(slipped);
  if(kind==='carts') assert.ok(z.scattered && cop.cart===z && slipped);
  if(kind==='bus'||kind==='wedding') assert.ok(hit);
  if(kind==='donut') assert.ok(z.inside && z.paid);
});
