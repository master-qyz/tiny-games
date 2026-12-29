// 真进场走到交回操作的那一帧。把停表、操作、车门、守卫、存档抽签和货账一起比。
import { launch } from './page.mjs';
import assert from 'node:assert/strict';
const g=await launch({params:'debug&fresh&q=low&noloop&norender&intro=short'});
try {
  for(const key of ['casino','mansion','mint','port','big','caught','packed']) {
    let base;
    for(const skip of ['','键','点','A']) {
      const got=await g.page.evaluate(async ({key,skip})=>{
        const V=__vr, intro=key!=='caught'&&key!=='packed';
        const {STD}=await import('/src/core/pad.js');
        const opt={place:intro&&key!=='big'?key:'corner',gear:'fair',ch:6,seed:5,first:false,...(key==='big'?{plan:{big:'coin'},ch:1}:{})};
        V.state._swap((await import('/src/game/fresh.js')).fresh(5)); await V.debug.start(opt); const S=V.cur,P=S.player,T=S.t;
        if(!intro) {
          S.show.finish(true); V.fast(.4);
          if(key==='caught') S.busted(S.guards.list[0]);
          else { for(let i=0;i<500&&S.van.ratio<.91;i++) S.van.load(S.take.make('cash',{kind:'cash',n:8})); S.leave(); }
        }
        if(!S.bit) throw new Error(key+'没演 '+JSON.stringify([S.run.plan.big,S.show.mode,S.phase,S.van.ratio]));
        const end=V.finishHeist, pad=S.input.pad, hit=pad.hit, id=S.bit.id, time=S.time, t=S.t;
        V.finishHeist=()=>{};
        V.step(1/30);
        if(skip==='键') window.dispatchEvent(new window.KeyboardEvent('keydown',{key:'k',code:'KeyK'}));
        if(skip==='点') window.dispatchEvent(new window.PointerEvent('pointerdown'));
        if(skip==='A') pad.hit=i=>i===STD.A;
        V.step(1/30); pad.hit=hit;
        if(!skip) for(let i=0;i<140&&S.bit;i++) V.step(1/30);
        V.finishHeist=end;
        if(S.bit||S.scene.children.some(o=>o.name.startsWith('bit:'))||S.time!==time||S.t!==t) throw new Error('没跳过或走表 '+key+skip+' '+[S.phase,t,S.t,time,S.time]);
        return {id,phase:S.phase,hero:P.pos.toArray(),yaw:P.yaw,van: S.van.door,clock:S.time,guards:S.guards.list.map(w=>[w.x,w.z,w.stun]),total:S.run.cargo.map(c=>c.type),busted:S.run.busted,seen:S.state.d.seen};
      },{key,skip});
      if(!base) base=got; else assert.deepEqual(got,base);
    }
    console.log(key,base.id,base.phase,'演完、按键、点按、A 一致');
  }
  assert.deepEqual(g.errors,[]);
} finally { await g.close(); }
