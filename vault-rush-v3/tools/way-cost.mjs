// 同种子同一批里程点。每次都重刷阴影和后视镜，测完整一帧，进场单列（不含预编译）。
import {host} from './drive.mjs';
process.env.VR_OFFLINE='1';
const H=await host();
try {
  for(const touch of process.argv[2]==='pad'?[true]:process.argv[2]==='desktop'?[false]:[false,true]) {
    const G=await H.open({params:'debug&fresh&noloop&norender&q='+(touch?'ultra':'high'),w:768,h:480,touch});
    for(const [place,n] of [['corner',2],['corner',2],['jewel',3],['museum',3],['central',3],['corner',1],['museum',3]]) {
      const row=await G.page.evaluate(async ([place,n])=>{
        const V=__vr,d=V.state.d,E=V.engine; d.seen.escape=1; d.stat.wins=d.stat.runs=n; V.ui.instant=true; V.ui.closeAll(); V.finishEscape=()=>{};
        const run=V.fakeRun(place,{seed:71,ch:6,gear:'fair'}); run.mods.escape=[];
        const start=performance.now(); await V.go('escape',{run}); const ms=performance.now()-start;
        const S=V.cur,v=S.van,I=E.renderer.info;
        const pts=[], render=()=>{I.autoReset=false; I.reset(); E.renderer.shadowMap.needsUpdate=true; S.mirror.at=-1e9; E.render(S.scene,S.camera,1/30); pts.push([Math.round(v.s),I.render.triangles,I.render.calls,I.programs.length]);};
        const s=S.plan.sections.find(x=>x.type==='rush').s0, L=Math.round(S.plan.total*.356/40)*40;
        const drive=v.update.bind(v);v.update=(dt,o)=>{const w=S.ways,goal=w?.active && v.s>w.sign && v.s<w.b ? (n%2?w.short:w.wide).x:0;o.x=Math.max(-1,Math.min(1,(goal-v.x)*.54-v.vx*.06)); v.hp=v.maxHp; drive(dt,o);};
        S.police.bust=0; for(const at of [S.big?.at-20 || 280,s-L-18,s-L*.75,s-L*.53,s-L*.32,s-L*.08]) {
          for(let j=0;j<2400 && !S.over && v.s<at;j++) { S.police.bust=0; V.step(1/30); }
          render();
        }
        return {place,n,ms,quality:E.quality,pad:E.fastPath,pts};
      },[place,n]);
      console.log(JSON.stringify(row));
    }
    console.log(G.errors); if(G.errors.length) process.exitCode=1; await G.close();
  }
} finally { await H.close(); }
