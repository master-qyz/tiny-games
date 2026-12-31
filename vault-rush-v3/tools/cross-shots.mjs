// 真追车机位，和单测一样按方向盘开到路口，保留后视镜和预警。第三张拍过线后的结果。
import { launch } from './drive.mjs';
import { lane } from './cross-drive.mjs';
process.env.VR_OFFLINE = '1';
const g = await launch({ params:'debug&fresh&q=high&noloop&lang=zh', w:1280,h:800 });
try {
  const page = g.page;
  for(const id of process.argv.length>2 ? process.argv.slice(2) : ['bus','icecream','fire','wedding','donut','glass','carts']) {
    await page.evaluate(async({id,fn})=>{
      const V = __vr, d = V.state.d; V.ui.instant = true; V.ui.closeAll(); d.seen.escape = 1; d.stat.runs = d.stat.wins = 2;
      const run = V.fakeRun('corner',{seed:71,gear:{},ch:1}); run.mods.escape = [];
      await V.go('escape',{run}); const E = V.cur;
      globalThis.z = (0,eval)('('+fn+')')(E,id,['glass','carts'].includes(id) ? 0 : 2);
      const cream = E.hud.cream.bind(E.hud);
      E.hud.cream = () => { cream(); for(const a of E.hud.splat.getAnimations()) { a.pause(); a.currentTime=400; } };
      globalThis.stats = [0,0];
      for(const [name,p] of E.dyn.map) if(name.startsWith('x_') || /^(farcar|lowcar|car|carShade)[067]$/.test(name)) for(const m of p.meshes) {
        const fn = m.onBeforeRender;
        m.onBeforeRender = function(...a) { fn.apply(this,a); stats[0]+=this.count*(this.geometry.index?.count || this.geometry.attributes.position.count)/3; stats[1]++; };
      }
      E.engine.renderer.info.autoReset = false;
    },{id,fn:String(lane)});
    for(const [i,left] of [94, id==='donut' ? 9 : id==='glass' ? 25 : id==='carts' ? 16 : 12,-13].entries()) {
      const r = await page.evaluate(left=>{
        const V=__vr,E=V.cur,v=E.van;
        for(let k=0;k<1200 && z.s-v.s>left && !E.over;k++) V.step(1/60);
        E.engine.renderer.info.reset(); stats.fill(0);
        return [E.engine.quality,z.s-v.s, v.x, z.bus?.x,z.hit,z.splat,z.inside,z.gap,z.min,E.say.log.at(-1)?.[2], E.run.stuntCash];
      },left);
      await g.shot('../shots/'+id+'-'+(i+1)+'.jpg');
      console.log(id,i+1,...r,await page.evaluate(()=>[...stats,__vr.engine.renderer.info.render.triangles,__vr.engine.renderer.info.render.calls]));
    }
  }
  console.log(g.errors); if(g.errors.length) process.exitCode=1;
} finally { await g.close(); }
