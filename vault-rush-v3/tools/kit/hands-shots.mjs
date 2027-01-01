// 同一页转屏，截完读整帧开销。量每个圆钮的外沿，也点验圆心是否被别的控件挡住。
import assert from 'node:assert/strict';
import {host,openPage,openScene} from '../drive.mjs';
import street from '../scenes/street.js';

const H=await host(), params='debug&fresh&noloop&norender&q='+(process.env.SMALL?'low':'high'), want=process.argv.slice(2), use=k=>!want.length || want.includes(k);
async function shot(g,name,check=false) {
  const data=await g.page.evaluate(async check=>{
    await document.fonts.ready;
    for(const a of document.getAnimations()) if(a.effect?.getTiming().iterations!==Infinity) try { a.finish(); } catch {}
    const e=__vr.engine; e.shadowAge=Infinity; e.renderer.info.autoReset=false; e.renderer.info.reset();
    if(!check) return {};
    const buttons=Object.values(__vr.input.tb).filter(b=>!b.classList.contains('off') && b.getBoundingClientRect().width), seen=[];
    let gap=Infinity;
    for(const b of buttons) {
      const r=b.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
      if(!b.contains(document.elementFromPoint(x,y)) || r.left<0 || r.right>innerWidth || r.bottom>innerHeight || r.top<0) return {bad:b.className};
      for(const o of seen) gap=Math.min(gap,Math.hypot(x-o.x,y-o.y)-r.width/2-o.w/2);
      seen.push({x,y,w:r.width,t:b._t});
    }
    return {labels:seen.map(b=>b.t),gap};
  },check);
  await g.shot('../shots/'+name+'.jpg');
  const counts=await g.page.evaluate(()=>{const r=__vr.engine.renderer.info; r.autoReset=true; return [r.render.triangles,r.render.calls];});
  console.log(JSON.stringify({name,counts,...data}));
  if(check && (!data.labels || data.labels.length!==6 || data.gap<0)) process.exitCode=1;
  assert.deepEqual(g.errors,[]);
}
try {
  for(const lang of process.env.LANGS?.split(',') || ['zh','en']) {
    const g=await H.open({w:390,h:844,lang,touch:true,params}), {page}=g;
    const size=async(w,h)=>{await page.setViewportSize({width:w,height:h}); await page.waitForTimeout(250); await g.step(5);};
    const start=async id=>page.evaluate(async id=>{
      const V=__vr; if(globalThis.demo) {demo.T.undo(); V.input.bot=null;}
      if(id==='guide') delete V.state.d.seen['kit.tramp'];
      V.input.use('touch');
      globalThis.demo=await (await import('/tools/kit/hands.js')).prepare(id);
      demo.T.sec(.3);
    },id);
    try {
      if(use('menu')) for(const [w,h] of [[390,844],[844,390],[1194,834]]) {
        await size(w,h);
        await openPage(page,{arg:['tray','wok','tramp','skates'],open:async items=>(await import('/tools/pages/kit.js')).show('kit',{items})});
        await shot(g,'kit-'+lang+'-'+w);
        await page.evaluate(w=>{ const {save,it}=__kitPage; if(w===844){save.street.loan='hammer';it.refresh();} it.el.querySelector('[data-item=cape]').click(); },w);
        await shot(g,'swap-'+lang+'-'+w);
        await page.evaluate(()=>__kitPage.close());
      }
      if(use('guide')) { await size(844,390); await start('guide'); await shot(g,'guide-'+lang); }
      if(use('touch')) {
        await start('three');
        for(const [w,h] of [[390,844],[844,390],[834,1194],[1194,834]]) {
          await size(w,h); await shot(g,'touch-'+lang+'-'+w,true);
        }
      }
      if(use('keys')) {
        await size(1194,834); await start('three');
        for(const dev of ['kbm','pad']) { await page.evaluate(dev=>{__vr.input.use(dev); demo.T.sec(.3);},dev); await shot(g,dev+'-'+lang); }
        await page.evaluate(()=>__vr.input.use('touch'));
      }
      const poses=await page.evaluate(async()=>(await import('/tools/kit/hands.js')).poses);
      for(const id of poses.filter(id=>use('bed')||use(id))) {
        await size(800,500); await start(id); await shot(g,id+'-'+lang+'-0');
        await page.evaluate(()=>{demo.T.tap('action');demo.T.sec(.26);}); await shot(g,id+'-'+lang+'-1');
        if(['sack','stack','tray','atm','jump','bag','painting'].includes(id)) {
          await page.evaluate(()=>demo.T.sec(.45)); await shot(g,id+'-'+lang+'-2');
        }
        if(['tray','bag','stack'].includes(id)) {
          await page.evaluate(()=>demo.T.sec(7)); await shot(g,id+'-'+lang+'-3');
        }
      }
      if(use('road')) {
        await size(844,390);
        await page.evaluate(async()=>{ const V=__vr; globalThis.demo?.T.undo(); V.input.bot=null; V.state.d.seen.escape=1; await V.go('escape',{run:V.fakeRun('central',{ch:6,gear:'fair',seed:5,kit:'tray,wok,tramp,skates'})}); });
        await g.step(240); await shot(g,'road-'+lang);
      }
      if(lang==='zh' && use('street')) { await size(1194,834); await openScene(page,street.find(s=>s.id==='street.3')); await shot(g,'street'); }
    } finally { await g.close(); }
  }
} finally { await H.close(); }
