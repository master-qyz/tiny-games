// 每套轮一遍：抱货、满包、推镇店货、响铃后有追兵。拿得到按键的逐个按，再按动作键。
import assert from 'node:assert/strict';
import {launch} from '../sim/page.mjs';
const g=await launch({params:'debug&fresh&noloop&norender&nobatch&q=low'}), V=__vr;
const {Hand}=await __imp('/tools/bots/kit.js'), {ITEMS,TOOL_KEYS}=await __imp('/src/data/kit.js');
const packs=['tray,wok,tramp','cape,hammer,horn','whistle,paws,twin','trailer,steth','roadster,hoodie','ticker','skates','uniform','loupe','vacuum'];
const covered=new Set();
try {
  V.ui.instant=true;
  for(const pack of packs) for(const pose of ['sack','bag','cart','chase']) {
    const items=[...pack.split(','),'jack']; await V.debug.start({place:'savings',ch:6,kit:{items},seed:7});
    const T=new Hand(), S=T.S, P=S.player, k=S.run.kit, v=S.van.at, log=[];
    try {
      T.begin({solo:!k.has.whistle}); T.at(v.x,v.rear+5.4);
      assert.deepEqual(k.items,items); for(const id of items) covered.add(id);
      S.bus.on('tool',id=>log.push(id));
      if(P.held?.kind==='tray') T.tap('tool');
      if(pose==='cart') {
        const {it,h}=T.make('trophy'); S.carry.hug(it,h.mesh); T.sec(.4); T.tap('action'); T.sec(.6);
        assert.equal(P.held?.kind,'cart');
      } else if(pose==='sack') T.sack();
      else if(pose==='bag') { while(P.room('cash')) T.bag('cash',1); assert.ok(!P.room('cash')); }
      else { S.ring('trophy',{force:true,soft:true}); T.guard(P.pos.x,P.pos.z+4); T.step(); assert.ok(S.alarm); }
      const report=[];
      for(const key of [...TOOL_KEYS.filter(n=>k[n] || !k.tool && n==='tool').reverse(),'flash','action']) {
        const i=log.length, j=T.said.length, h=P.held, t=S.interact.cur, deny=T.sfx.deny||0;
        T.step({[key]:true},2); const acting=S.interact.active?.kind; T.step();
        const a=T.said.slice(j).join('/') || log[i] || (key==='action' && (acting || t?.kind || S.interact.cur?.kind || S.interact.active?.kind || h!==P.held || (T.sfx.deny||0)>deny));
        if(pack.includes('horn') && pose==='bag' && key==='action') assert.match(T.said.at(-1),/按住动作键放喇叭/);
        assert.ok(a,pack+' '+pose+' '+key); report.push([key,a]);
      }
      console.log(JSON.stringify([pack,pose,report]));
    } finally { T.undo(); V.input.bot=null; }
  }
  assert.deepEqual(covered,new Set(Object.keys(ITEMS))); assert.deepEqual(g.errors,[]);
} finally {await g.close();}
