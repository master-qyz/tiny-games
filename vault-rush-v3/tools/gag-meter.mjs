// 记整帧，连倒影和阴影一起算。
import { launch } from './drive.mjs';
const g = await launch({ params:'debug&fresh&q=high&noloop', w:800, h:500, keep:true });
try {
 for (const place of ['street','corner','reserve']) {
   console.log(place,await g.page.evaluate(async place=>{
    const V=__vr;
    if (place==='street') await V.go('street',{mode:'free'}); else await V.debug.start({place,ch:6,gear:'fair',seed:5});
    V.fast(1); const R=V.engine.renderer, S=V.cur; R.info.autoReset=false; R.info.reset(); V.engine.render(S.scene,S.camera,.016);
    const {triangles,calls}=R.info.render; R.info.autoReset=true;
    return [triangles,calls,S.grid?.front,S.grid?.van];
   },place));
 }
 // 不切图，临时舞台装拆五十次。先把两位演员的材质、阴影和骨骼预热，再比同一镜头。
 const cdp=await g.page.context().newCDPSession(g.page);
 for(const n of [10,50,50]) {
   const stats=await g.page.evaluate(async n=>{
     const V=__vr,S=V.cur,R=V.engine.renderer, {Bit}=await import('/src/heist/breakin/gags.js');
     for(let i=0;i<n;i++) {
       const q=S.bit=new Bit(S,'still'); q.frame(.95,.016);
       V.engine.render(S.scene,S.camera,.016); q.dispose();
     }
     S.cam.home(); S.light.update(.016); R.info.autoReset=false; R.info.reset(); V.engine.render(S.scene,S.camera,.016);
     const {triangles,calls}=R.info.render; R.info.autoReset=true;
     return {triangles,calls,...R.info.memory,left:S.scene.children.filter(o=>o.name.startsWith('bit:')).length};
   },n);
   await cdp.send('HeapProfiler.collectGarbage'); const {usedSize}=await cdp.send('Runtime.getHeapUsage'); const counts=await cdp.send('Memory.getDOMCounters');
   console.log(n,stats,'回收后堆字节',usedSize,counts);
 }
 console.log(g.errors);
} finally { await g.close(); }
