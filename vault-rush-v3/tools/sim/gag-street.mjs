// 走回街队列，不等真实秒数。账、店面和临时道具都要落在同一处。
import { launch } from './page.mjs';
import assert from 'node:assert/strict';
const g=await launch({params:'debug&fresh&q=low&noloop&norender'});
try {
  for(const id of ['moth','snip']) {
    let base;
    for(const skip of ['','键','点','A']) {
      const got=await g.page.evaluate(async ({id,skip})=>{
        const V=__vr,{fresh}=await import('/src/game/fresh.js'),d=fresh(5), {STD}=await import('/src/core/pad.js');
        d.stat.runs=9; d.stat.wins=8; d.story.ch=7; d.cash=450000000; d.street.shops.noodle=1; d.street.tier=1; d.street.shops.tea=1;
        V.state._swap(d); await V.go('street',{mode:'free'});
        const S=V.cur; S.close(true); S._mode('home'); S._lock(); S._size(true);
        if(id==='moth') S.runner.play((await import('/src/street/show/reacts.js')).default({reacts:['empty']}));
        else { S.live.street.shops.tea=0; S.runner.play((await import('/src/street/show/unveil.js')).default({k:'shop',id:'tea',from:0,to:1})); }
        let started=false;
        const pad=S.input.pad, hit=pad.hit;
        for(let j=0;j<210&&S.runner.busy;j++) {
          V.step(1/30); await Promise.resolve(); if(!(j%9)) await new Promise(ok=>setTimeout(ok,1));
          const X=S.runner.now?.x; if(!X?.bit || X.t<(id==='moth'?1.1:2)) continue;
          if(started&&skip) throw Error('没跳过 '+id+skip);
          started=true;
          if(skip==='键') window.dispatchEvent(new window.KeyboardEvent('keydown',{key:'l',code:'KeyL'}));
          if(skip==='点') window.dispatchEvent(new window.PointerEvent('pointerdown'));
          if(skip==='A') pad.hit=i=>i===STD.A;
        }
        pad.hit=hit;
        if(!started||S.runner.busy) throw Error('没演完 '+id+skip+' '+JSON.stringify(d.seen));
        return [S.live.street.shops.tea,S.state.d.cash,S.mode,S.state.d.seen,S.scene.children.length];
      },{id,skip});
      if(!base) base=got; else assert.deepEqual(base,got);
    }
    console.log(id,'演完、按键、点按、A 一致');
  }
  assert.deepEqual(g.errors,[]);
} finally { await g.close(); }
