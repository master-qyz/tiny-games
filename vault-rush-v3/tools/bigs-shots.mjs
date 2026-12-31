// 排好一场戏，盯着第一排车翻起来的那一刻。警车和临时加的路况在这组照片里歇班。
import {launch} from './drive.mjs';
process.env.VR_OFFLINE='1';
const g = await launch({params:'debug&fresh&q=high&noloop&lang=zh',w:1280,h:800});
try {
  for(const [id,runs] of Object.entries({bus:2,fire:7,donut:12,carts:17,tidy:1,speed:3})) {
    const r = await g.page.evaluate(async n=>{
      const V=__vr, d=V.state.d; V.ui.instant=true; V.ui.closeAll(); d.seen.escape=1; d.stat.runs=d.stat.wins=n;
      const run=V.fakeRun('corner',{seed:71,gear:{},ch:1}); run.mods.escape=[]; await V.go('escape',{run});
      const E=V.cur,b=E.big; E.traffic._spawn=E.beats.update=E.police.update=()=>{};
      for(const c of E.traffic.list) if(!c.pile) c.gone=true; E.solid.sort();
      const v=E.van, drive=v.update.bind(v); v.update=(dt,o)=>{o.x=Math.max(-1,Math.min(1,((b.id==='speed' ? 0 : -b.sd*3)-v.x)*.6-v.vx*.08)); drive(dt,o); };
      for(let j=0;j<1200 && !E.over && (b.id==='pileup' ? b.t<1.04 : b.s0-v.s>25);j++) V.step(1/60);
      return [b.id,b.sweep,b.street,b.row,E.say.log.at(-1),E.traffic.list.filter(c=>c.pile && c.wreck).length];
    },runs);
    await g.shot('../shots/big-'+id+'.jpg'); console.log(id,...r);
  }
  console.log(g.errors); if(g.errors.length) process.exitCode=1;
} finally { await g.close(); }
