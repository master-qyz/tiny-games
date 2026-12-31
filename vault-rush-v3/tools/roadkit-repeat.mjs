// 同一页连续跑完五趟，每趟在同一地点摆车、触发、渲染；记录重复进场多出来的程序。
import { launch, loadBots } from './drive.mjs';
import { enter } from './bot-escape.mjs';
import assert from 'node:assert/strict';
const kit=process.argv[2]||'', quality=process.argv[3]||'high', g=await launch({params:'debug&fresh&q='+quality+'&noloop',w:640,h:400,touch:true}), p=g.page;
try {
  await loadBots(p,['road']); let first;
  for(let i=0;i<5;i++){
    await p.evaluate(enter,{place:'corner',gear:'bare',kit,seed:38,...(quality==='ultra'?{night:'rain',over:true,ch:6,load:1.4}:{})});
    const r=await p.evaluate(()=>{
      const V=__vr,E=V.cur,e=V.engine,I=e.renderer.info,v=E.van, draw=()=>e.render(E.scene,E.camera,1/60);
      V.fast(3.5); E.police.add('car',{s:v.s-1,x:v.x+3,v:v.v,side:1}); draw();
      const warm=I.programs.length, roof=!!v.roof;
      V.input.bot={move:{x:0,y:0},tool:true}; V.step(1/30); V.input.bot=null; V.fast(.29); draw();
      const after=I.programs.length, res=__bots.run({skill:'normal',road:'normal',seed:77,max:150,only:['road'],each:()=>!!V._res});
      draw();
      return {warm,after,programs:I.programs.length,geo:I.memory.geometries,tex:I.memory.textures,used:E.api.roadkit?.uses||0,roof,wet:E.wet,quality:e.quality,done:res.ended,errors:res.errors,path:e.fastPath};
    });
    console.log(i+1,JSON.stringify(r)); assert.ok(r.done); assert.deepEqual(r.errors,[]); assert.deepEqual(g.errors,[]);
    assert.ok(!kit || r.used); assert.equal(r.warm,r.after); assert.ok(r.path && r.quality===quality); if(quality==='ultra') assert.ok(r.wet && r.roof);
    if(i) assert.deepEqual([r.programs,r.geo,r.tex],first); else first=[r.programs,r.geo,r.tex];
  }
} finally { await g.close(); }
