// 摆拍同一盘货。半盘和满盘都等它一件件接，倒地后对一遍原物数。
// 从工程目录运行，图在旁边的 shots。整帧含重画投影，老街也量一次。
import { host,openScene } from '../drive.mjs';
import street from '../scenes/street.js';
import assert from 'node:assert/strict';
const H = await host();
try {
  for (const lang of ['zh','en']) for (const touch of [false,true]) {
    const label = lang+'-'+(touch ? 'touch' : 'desk');
    if (process.argv[2] && !process.argv[2].split(',').includes(label)) continue;
    const g = await H.open({lang,touch,w:touch ? 834 : 1280,h:touch ? 1194 : 800,params:'debug&fresh&noloop&norender&q=high'}), {page}=g;
    const photo = async (name) => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        const e=__vr.engine; e.shadowAge=Infinity; e.renderer.info.autoReset=false; e.renderer.info.reset();
      });
      await g.shot('../shots/'+name+'.png');
      console.log(name,...await page.evaluate(() => { const r=__vr.engine.renderer.info; r.autoReset=true; return [r.render.triangles,r.render.calls]; }));
    };
    try {
      const cap = await page.evaluate(async touch => {
        const { Hand }=await import('/tools/bots/kit.js'), { KIT }=await import('/src/data/tune.js'), V=__vr;
        V.ui.instant=true; V.input.use(touch ? 'touch' : 'kbm');
        await V.debug.start({place:'corner',gear:{backpack:3},ch:1,seed:1,first:false,kit:{items:['tray'],lv:{tray:3}}});
        const T=new Hand(), S=T.S, M=T.plug('kit/tray'), v=S.van.at;
        T.begin(); T.at(v.x,v.rear+1.2); T.sec(.6); T.at(v.x,v.rear+5.6,.98); T.sec(.5);
        const p=S.player.pos.clone(), goods=[];
        globalThis.state = k => {
          // 软件渲染有时比提示本身还慢，等快门按过再收这张票。
          const timer=window.setTimeout;
          if(k==='hint') window.setTimeout=(fn,ms,...args)=>ms===KIT.tray.notice ? (globalThis.release=fn,0) : timer(fn,ms,...args);
          try {
            if(k==='half'||k==='hint'){
              const aim=k==='half'?15:30;
              for(const type of ['gold',...Array(11).fill('cash')]){
                const it=S.take.lay(type,{kind:'sack',x:p.x,z:p.z}); goods.push(it);
                S.items.drop(it,p.x+.08*(goods.length%3),0,p.z,0,0,0,{rest:true,hold:0});
              }
              T.sec(14,{},()=>M.counter.slots===aim); T.sec(.6);
            }
            if(k==='full') globalThis.release?.();
            if(k==='fall'){ M.hand.scatter({x:p.x+3,z:p.z+1}); T.sec(.61); }
          } finally { window.setTimeout=timer; }
          V.input.bot=null; V.input.use(touch?'touch':'kbm');
          S.cam.shot(p.clone().add({x:-3,y:5.75,z:11.4}),p.clone().add({x:touch?.7:1.2,y:2.55,z:.6}),35); S.light.update(0);
          return [M.counter.slots,T.loose().filter(l=>goods.includes(l.it)).length,S.ui.toasts.textContent];
        };
        return M.counter.cap;
      },touch);
      assert.equal(cap,30);
      for(const [k,slots,left] of [['empty',0,0],['half',15,0],['hint',30,0],['full',30,0],['fall',0,24]]) {
        const [n,l,note]=await page.evaluate(k=>state(k),k);
        assert.deepEqual([n,l],[slots,left]); if(k==='hint') assert.match(note,/盘满了.*升背包|Tray full.*Backpack/);
        await page.waitForTimeout(k==='empty'?2600:450); await photo(label+'-'+k);
      }
      if(label==='zh-desk'){ await openScene(page,street.find(s=>s.id==='street.3')); await photo('street'); }
      assert.deepEqual(g.errors,[]);
    } finally { await g.close(); }
  }
} finally { await H.close(); }
