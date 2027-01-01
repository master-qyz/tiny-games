// 只比清单和计时，不需要渲染。飞行、落地、踢锅另在 bot-kit 里走。
import test from 'node:test';
import assert from 'node:assert/strict';
import { KIT } from '../../src/data/tune.js';
import { BAG } from '../../src/data/gear.js';
import { PAIRS } from '../../src/data/pairs.js';
import { Mult } from '../../src/core/mult.js';
import { cooldown } from '../../src/heist/mods/kit/wokCargo.js';
import { link, pace, receiver } from '../../src/heist/mods/kit/pairs.js';
const q = (type='cash') => ({it:{type,m:{}}}), pile=n=>Array.from({length:n},()=>q());
test('装锅只数这一批实际占的格，满包封顶，压过的两捆仍是一格',()=>{
  const S={run:{kit:{lv:{}}},player:{bagCap:4}}, n=4*BAG;
  for (const lv of [1,2,3]) {
    S.run.kit.lv.wok=lv;
    const one=cooldown(S,pile(1)), half=cooldown(S,pile(n/2)), all=cooldown(S,pile(n)), brick=q();
    brick.it.m.vac=true; brick.it.n=2;
    assert.ok(2<=one && one<=3 && one<half && half<all);
    assert.equal(cooldown(S,[brick]),one);
    assert.equal(all,KIT.wok.coolFull[lv-1]); assert.equal(cooldown(S,pile(n+9)),all);
    assert.ok(cooldown(S,[q('gold')])>one);
  }
});
test('只交给接得下且更近的那件，两边都装不下就不交',()=>{
  const obj=x=>({at:{x,z:0},accept:()=>true}), wok=obj(0), tray=obj(2), S={api:{kit:{wok,tray}}};
  const get=x=>receiver(S,{x,z:0},q().it,'vac');
  assert.equal(get(.6),wok); assert.equal(get(1.4),tray);
  tray.accept=()=>false; assert.equal(get(1.4),wok);
  wok.accept=()=>false; assert.equal(get(0),null);
});
test('每对音画齐全，头回提示一次，接力续时不叠倍数，也不动货价和跑速',()=>{
  const heard=[], seen=[], say=[], S={api:{kit:{}},state:{d:{seen:{}}},run:{no:3,kit:{has:Object.fromEntries(Object.values(PAIRS).flatMap(q=>[[q.a,true],[q.b,true]]))}},t:0,mult:new Mult(),audio:{play:k=>heard.push(k)},fx:{emit:k=>seen.push(k)},floatP:t=>say.push(t)};
  const keys=Object.keys(PAIRS), go=key=>link(S,key,{x:1,z:1});
  keys.splice(keys.indexOf('crewTray'),1); keys.unshift('crewTray');
  go('crewTray'); assert.equal(pace(S),1);
  for(const id of keys) { go(id); S.t+=KIT.pair.beat+1; go(id); }
  assert.equal(new Set(heard).size,keys.length); assert.equal(seen.length,keys.length*2);
  assert.equal(say.length,keys.length); assert.equal(new Set(say).size,keys.length);
  assert.equal(pace(S),KIT.pair.grab); assert.equal(S.mult.get('crew'),KIT.pair.crew);
  assert.equal(S.mult.get('move'),1); assert.equal(S.mult.get('price'),1);
  const end=S.api.kit.clockEnd;
  assert.equal(S.mult.get('clock'),KIT.pair.clock); assert.equal(end,KIT.pair.beat+1+KIT.pair.launch);
  S.t=end; go('trayWok'); assert.equal(pace(S),KIT.pair.grab); assert.equal(S.mult.get('clock'),1);
  delete S.api.kit.clockEnd; S.t+=KIT.pair.beat+1; go('trayBed'); assert.equal(S.mult.get('clock'),KIT.pair.light); assert.equal(S.api.kit.clockEnd,S.t+KIT.pair.span);
  S.alarm=true; pace(S); assert.equal(S.mult.get('clock'),1);
  S.t+=KIT.pair.quick; assert.equal(pace(S),1); assert.equal(S.mult.get('crew'),1);
});
