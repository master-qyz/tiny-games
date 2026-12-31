// 不开浏览器。真出发、真装车、真结算，只替掉声音和装车动画。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import './map/audit.mjs';
import { createRun } from '../src/game/run.js';
import { grossOf, settle } from '../src/game/settle.js';
import { fresh } from '../src/game/fresh.js';
import { makeRng } from '../src/game/deal.js';
import { planOver, dropTop, roofValue, weight } from '../src/game/slots.js';
import { edge, guess } from '../src/game/guess.js';
import { Take } from '../src/heist/take.js';
import { OVER, GUESS } from '../src/data/tune.js';
globalThis.addEventListener ||= () => {}; globalThis.Node ||= class {}; globalThis.location ||= { search: '?lang=zh', hash: '', href: 'http://localhost/' };
const hook = registerHooks({ load: (url, ctx, next) => /\.css$/.test(url) ? { format:'module',source:'export default ""',shortCircuit:true } : next(url,ctx) });
const { VanDock } = await import('../src/heist/van.js'), { Van } = await import('../src/escape/van.js'), { Police } = await import('../src/escape/police.js'), { EscapeScene } = await import('../src/escape/escape.js');
hook.deregister();
const nop = () => {}, card = { place:'savings', kind:'bank', tier:1, seed:37 };
function job(ch = 2, over, o = {}, items = []) {
  const d = fresh(0); d.story.ch = ch; d.stat.runs = d.stat.wins = 4; d.street.shops.noodle = 1;
  const r = createRun(d,{ ...card, ...o },{ kit:{ items, crew:[] }, force:{ gear:'fair',kit:true,over,relic:null } });
  return { r,d };
}
function dock(cap = 12, over = true) {
  const { r,d } = job(2,over), said = [], S = { state:{d}, run:r, audio:{play:nop}, ui:{toast:t=>said.push(t)}, t:2, mods:{call:nop}, bus:{emit:nop}, clearRatio:nop };
  S.take = new Take(S);
  const v = Object.assign(Object.create(VanDock.prototype),{ S,cap,used:0,value:0,base:0,maxPieces:Infinity,roof:r.over ? {used:0,cap} : null,stack:{take:nop,put:nop,spot:nop},tie:0,flying:new Set(),_show:nop,_evictFx:nop });
  const make = (t,o={}) => S.take.make(t,{kind:'rack',...o}), put = (t,o) => v.load(make(t,o));
  return { v,r,d,said,make,put };
}
test('出发：按当前章算，能强开能强关，特殊车、任务和战书不占用车顶', () => {
  assert.equal(job(1,undefined,{place:'corner'}).r.over,false); assert.equal(job(2,undefined,{place:'corner'}).r.over,true);
  assert.equal(job(1,true,{place:'corner'}).r.over,true); assert.equal(job(4,false).r.over,false);
  for (const id of ['roadster','trailer']) assert.equal(job(6,true,{},[id]).r.over,false);
  for (const o of [{kind:'special',place:'casino'},{kind:'war'},{kind:'big'},{kind:'lamp'},{kind:'zero',place:'zero',script:{plan:{act:1}}}]) assert.equal(job(6,undefined,o).r.over,false);
});
test('装满厢才喊一次，预览无副作用，满顶才换便宜货，关掉按老容量', () => {
  for (const on of [false,true]) {
    const { v,r,put,make,said } = dock(12,on);
    for (let i=0;i<11;i++) put('coin'); assert.equal(said.length,0); put('coin');
    assert.equal(r.vanFull,!on); assert.equal(said.length,+on); const it = make('cash');
    assert.equal(v.accepts(it),on); assert.equal(v.full,12); assert.equal(v.total,on?24:12);
    if (!on) { assert.equal(v.load(it),null); continue; }
    for (let i=0;i<96;i++) assert.equal(put('cash').evicted.length,0);
    assert.equal(r.vanFull,true); assert.equal(v.ratio,2); assert.equal(put('gold').evicted.length,4); assert.equal(v.used,12); assert.equal(v.roof.used,12); assert.equal(said.length,1);
  }
});
test('镇店货留在厢内，便宜货按原件挪动，老物件和成包的钞票不拆', () => {
  const { v,r,put,make } = dock(), cheap = put('safe',{v:11}).c, gold = put('pallet').c;
  const relic = put('relic').c, pair = put('cash',{n:2}).c, price = cheap.value;
  const it = make('trophy'); assert.ok(v.accepts(it)); assert.ok(!cheap.roof);
  const { c,evicted } = v.load(it); assert.equal(c.item,it); assert.equal(evicted.length,0);
  assert.ok(!c.roof && !gold.roof && !relic.roof && cheap.roof); assert.equal(cheap.value,price);
  assert.deepEqual(dropTop(r,3).out,[cheap,pair]); assert.equal(r.count.cash,0); assert.deepEqual(r.cargo,[gold,relic,c]);
});
test('金像和柜里的货优先入厢，只有挪出去的一批更便宜才换位，试装不挪', () => {
  const { v,r,make,put } = dock(), a = put('pallet').c, gold = Array.from({length:8}, () => put('gold').c);
  assert.ok(v.accepts(make('statue'))); assert.ok(r.cargo.every(q => !q.roof));
  const x = put('statue'); assert.ok(!x.c.roof && a.roof && gold.every(q => q.roof)); assert.equal(x.evicted.length,0); assert.equal(v.full,24);
  const b = dock(1), j = b.put('jewel').c; assert.ok(b.put('watch').c.roof); assert.ok(!j.roof);
  const c = dock(1), bar = c.put('gold').c; c.put('gold'); assert.ok(!c.put('diamond').c.roof); assert.ok(bar.roof);
});
test('大件卡在两处空隙时先重排，件数委托照旧', () => {
  const a = [{slots:8,value:50},{slots:2,value:3},{slots:6,value:99,roof:true},{slots:2,value:8,roof:true}];
  const p = planOver(a,12,10,8,{slots:6,value:1}); assert.deepEqual(p,{ pick:[],lose:0,roof:true,up:[],down:[a[3]] });
  const { v,put } = dock(); v.maxPieces=1; put('coin'); assert.equal(put('cash'),null); assert.equal(put('watch').evicted.length,1);
});
test('混装一万次，接受和实装一致，两层都不溢出，钱、件、格全能对上', () => {
  const rnd = makeRng(80), ts = ['gold','cash','coin','painting','atm','safe','pallet','watch','statue'];
  for (let i=0;i<100;i++) {
    const { v,r,make }=dock(12+i%15);
    for (let j=0;j<100;j++) {
      const it = make(j===75?'trophy':ts[Math.floor(rnd()*ts.length)]), yes = v.accepts(it), value = v.value, a = v.load(it); assert.equal(!!a,yes);
      if (!a) { assert.notEqual(j,75); continue; }
      assert.equal(v.value,value+a.net); assert.equal(grossOf(r),v.value);
      assert.ok(v.used<=v.cap && v.roof.used<=v.cap); assert.equal(r.cargo.reduce((s,c)=>s+(c.roof?c.slots:0),0),v.roof.used);
      assert.equal(v.full,r.cargo.reduce((s,c)=>s+c.slots,0)); assert.equal(new Set(r.cargo.map(c=>c.item)).size,r.cargo.length);
      for (const c of r.cargo) if (c.trophy) assert.ok(!c.roof);
    }
  }
});
test('按件扣整车倍率，剩下的车厢另按比例扣。小票、收藏、二次结算都认同一笔账', () => {
  const { r,d,put } = dock(); put('statue'); const a=put('coin').c,b=put('cash').c;
  r.whole={mul:1.1,bonus:100}; r.escaped=true; const gross=grossOf(r), top=roofValue(r), cabin=gross-top;
  const g=Object.assign(Object.create(EscapeScene.prototype),{run:r,gross,roofCash:top,bayGross:cabin,mods:{fold:(_,x)=>x},mult:{get:()=>1},van:{setRemain:nop},audio:{play:nop},bodies:{add:nop},fx:{emit:nop},hud:{lose:nop},_minus:nop});
  g.loseCargo(.1); assert.equal(r.lost,cabin*.1); const q=dropTop(r,1); assert.deepEqual(q.out,[b]); g.roofCash-=q.lost;
  assert.equal(g.bayLeft,cabin*.9); assert.equal(grossOf(r),gross); assert.equal(roofValue(r),Math.round(a.value*1.1));
  const s=settle(d,r); assert.equal(s.net,Math.round((gross-Math.round(cabin*.1+q.lost))*r.mult)); assert.deepEqual(s.snap.roof,{saved:1,dropped:1}); assert.equal(s.snap.pieces,2); assert.ok(!d.stat.loot.cash); assert.equal(settle(d,r),s);
});
test('车顶加重有上限，空顶恢复；车位指数跟着开关', () => {
  assert.equal(weight(2,false),1); assert.equal(weight(1,true),1); assert.equal(weight(1.5,true),1.04375); assert.equal(weight(3,true),1.35);
  const { r,d } = job(), base = r.stats, big = { ...base,vanSlots:2*base.vanSlots };
  for (const on of [true,false]) assert.ok(Math.abs(edge(big,r.place,2,on)/edge(base,r.place,2,on)-2**(on?OVER.exp:GUESS.exp.vanSlots))<1e-9);
  assert.ok(guess(d,card).mid>0);
});
test('重落地才掉，后车碾到才打滑，用撒钱那套糊窗反应', () => {
  let n=0, show=0; const g={van:{s:10,x:0,h:0,spill:heavy=>{ n+=heavy?3:1; }},mods:{call:nop},engine:{shake:nop},audio:{play:nop},fx:{emit:nop},storm:{_cops:()=>show++}};
  const land=EscapeScene.prototype.onLand.bind(g); land(1,.2); assert.equal(n,0); land(OVER.land*1.01,.2); assert.equal(n,1); land(OVER.land*2,.2); assert.equal(n,4);
  const p={s:4,x:0,hl:2,hw:1}, next={...p,x:4}, cops=Object.assign(Object.create(Police.prototype),{g,list:[p,next]}), b={s:4,x:0,y:4,lift:.2,t:1};
  cops.rollOver(b); assert.equal(show,0); b.y=.2; cops.rollOver(b); assert.equal(show,1); assert.ok(p.cash && p.slip>0 && !next.slip); assert.equal(b.life,b.t);
  assert.doesNotThrow(()=>Van.prototype.spill.call({g},true,1));
});
test('整车出战书只算厢内，掉货前后同分', async () => {
  const { scoreOf } = await import('../src/game/war.js'), { r,put } = dock();
  put('statue'); const pts = scoreOf(r).pts; put('gold'); put('watch');
  assert.equal(scoreOf(r).pts,pts); dropTop(r,1); assert.equal(scoreOf(r).pts,pts);
});
test('轻撞一件、重撞三件，飞出去的原件不再算车重，也不再算路损基数', () => {
  const { r,put } = dock(); put('statue'); r.stats.vanSlots=12;
  const pile = ['cash','watch','coin','gold'].map(t=>put(t).c);
  r.loadRatio=1+pile.reduce((v,c)=>v+c.slots,0)/12;
  const hits=[], g=Object.assign(Object.create(EscapeScene.prototype), { run:r,roofCash:roofValue(r),bodies:{add:t=>hits.push(t)},audio:{play:nop},hud:{lose:nop},engine:{shake:nop},_minus:nop });
  const roof={fill:1,root:{position:{}},vis:new Map(),rebuild:nop}, v=Object.assign(Object.create(Van.prototype),{g,roof,susV:0,pools:Object.fromEntries(pile.map(c=>[c.type,c.type]))});
  v.spill(false,1); assert.deepEqual(hits,['gold']); v.spill(true,-1); assert.deepEqual(hits,pile.reverse().map(c=>c.type)); assert.equal(g.roofCash,0); assert.ok(Math.abs(v.load-1)<1e-8);
});
test('一顶钞票、金条或钱袋只摆最上面一批，模型预算和车轮都能复原', async () => {
  const { Roof }=await import('../src/heist/stack.js'), { Group }=await import('three');
  const model={body:new Group(),wheels:[new Group()],plan:{top:2,Z0:-2}}, roof=new Roof(model,32);
  for (const type of ['cash','gold','coin']) {
    const n=type==='cash'?256:type==='gold'?64:32;
    roof.rebuild(Array.from({length:n},(_,tie)=>({type,tie,roof:true,slots:32/n})));
    let calls=0,tris=0; roof.root.traverseVisible(o=>{ if(o.isMesh && o.count!==0) { calls++; tris+=(o.count??1)*(o.geometry.index||o.geometry.attributes.position).count/3; } });
    assert.ok(calls<=12 && tris<=15000); assert.ok(roof.height>1 && roof.height<=OVER.pile.high+.001);
    assert.equal(roof.vis.size,OVER.pile.show); assert.equal([...roof.vis.keys()].at(-1).tie,n-1); assert.ok(model.wheels[0].scale.y<1);
  }
  roof.rebuild([]); assert.equal(model.wheels[0].scale.y,1); assert.equal(roof.root.visible,false);
});
test('第一章借货也开车顶，普通货只记给最后把它送上车的那一件', () => {
  for (const id of ['wok','tray','hammer']) {
    const d = fresh(0); d.stat.runs = 4; d.street.loan = id;
    const r = createRun(d,{ ...card,place:'corner' }); assert.equal(r.kit.loan,id); assert.equal(r.over,true); assert.equal(r.kit.lv[id],1);
  }
  const { r,v,make } = dock(2); r.usedKit = {}; const log = {};
  for (const id of ['wok','tray','hammer','tray']) {
    const it = make('cash',{ how:'hammer',slots:1 }); assert.ok(v.accepts(it)); assert.deepEqual(r.kitUse,log);
    const { c } = v.load(it,id === 'hammer' ? {} : { kit:id }); assert.equal(c.kit,id); assert.equal(r.usedKit[id],1);
    const u = (log[id] ||= { n:0,value:0 }); u.n++; u.value += c.value; assert.deepEqual(r.kitUse,log);
  }
  assert.equal(r.cargo.filter(c=>c.roof).length,2); assert.equal(v.load(make('cash',{slots:1}),{kit:'tray'}),null); assert.deepEqual(r.kitUse,log);
  const w = r.cargo[0]; v.reprice(w,812); assert.equal(r.kitUse.wok.value,812); v._evict([w]); delete log.wok; assert.deepEqual(r.kitUse,log);
});
