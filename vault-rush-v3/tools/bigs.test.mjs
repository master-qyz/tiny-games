// 真开到大场面，验飘带、扫进来的节拍、另一边留空和两种新奖金。
import test from 'node:test';
import assert from 'node:assert/strict';
import { roadlab } from './bots/roadlab.mjs';
import { fileURLToPath } from 'node:url';
const lab = await roadlab(fileURLToPath(new URL('..', import.meta.url)));
const { bigAt } = await import('../src/escape/bigs.js');
const edges = ['street','quay','rail','cliff'];
test('换银行、换路线，连着三趟仍是三出戏',()=>{
  const ids = new Set();
  for(let i=0;i<60;i++) for(const edge of edges) {
    const id = bigAt(i,edge); ids.add(id);
    for(const next of edges) for(const j of [1,2]) assert.notEqual(id,bigAt(i+j,next));
  }
  assert.equal(ids.size,7); assert.equal(bigAt(0,'street'),'leap');
});
const opts = {bank:0,up:{},seed:71,skill:'none'};
const labels = new Set();
for(const [i,id] of ['bus','fire','donut','carts'].entries()) test('清场 '+id,async()=>{
  let big, n = 0, title;
  const r = await lab.trip({...opts,wins:2+i*5,wrap(V){
    const E = V.cur; big = E.big; E.traffic._spawn = E.beats.update = E.police.update = ()=>{};
    const ribbon = E.say.ribbon.bind(E.say);
    E.say.ribbon = (...a)=>{title = a[0]; ribbon(...a);};
  },each(E){
    if(big.row) {
      for(const c of E.traffic.list) if(c.pile) {
        n += +c.wreck;
        assert.ok(c.hull.x*big.sd-c.hull.ex+E.track.half(c.s)>E.van.hw*2,'空着的那边不能被残骸封死');
      }
      if(big.row===3) E.game.res = true;
    }
  }});
  assert.equal(r.scene,'pileup'); assert.equal(big.sweep,id); assert.ok(n>0 && title && !labels.has(title)); labels.add(title);
});
for(const id of ['tidy','speed']) test('能拿到奖金 '+id,async()=>{
  let won = false;
  await lab.trip({...opts,wins:id==='tidy' ? 1 : 3,wrap(V){
    const E = V.cur, v = E.van, big = E.big, update = v.update.bind(v), stunt = E.stunt.bind(E);
    assert.equal(big.id,id); E.traffic._spawn = E.beats.update = E.police.update = ()=>{};
    E.stunt = (text,...args)=>{ if(/清洁费|模范司机/.test(text)) won = true; stunt(text,...args); };
    v.update = (dt,b)=>{
      const x = big.sd*E.R.half*.36; b.x = Math.max(-1,Math.min(1,(x-v.x)*.7-v.vx*.08)); b.y = big.s0-v.s<16 ? -1 : .5; update(dt,b);
    };
  },each(E){ if(E.van.s>E.big.s1+14) E.game.res = true; }});
  assert.equal(won,true);
});
