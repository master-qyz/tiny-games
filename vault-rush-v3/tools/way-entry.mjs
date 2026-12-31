// 在同一个浏览器里，用改动前工程目录和本工程各开一页。相邻两次交换先后，减小机器负载波动的影响。
import {createServer} from 'vite';
import {resolve} from 'node:path';
import {host} from './drive.mjs';
process.env.VR_OFFLINE='1';
const root=resolve(process.argv[2]), H=await host(), prime=process.argv.includes('prime');
let A;
try {
  A=await createServer({root,logLevel:'error',cacheDir:resolve(root,'node_modules/.vite-ways-entry'),server:{host:'127.0.0.1',hmr:false,watch:null}});
  await A.listen();
  for(const touch of process.argv[3]==='pad'?[true]:process.argv[3]==='desktop'?[false]:[false,true]) {
    const tabs=[];
    for(const url of ['http://127.0.0.1:'+A.httpServer.address().port,H.url]) tabs.push(await H.open({url,params:'debug&fresh&noloop&'+(prime?'scene=escape&place=corner':'norender')+'&q='+(touch?'ultra':'high'),w:768,h:480,touch}));
    const order=[['corner',2],['corner',1],['jewel',3],['museum',3],['central',3],['savings',3],['reserve',2]];
    for(let i=0;i<order.length*2;i++) {
      const pair=order[i>>1], times=[];
      for(const k of i%2?[1,0]:[0,1]) {
        times[k]=await tabs[k].page.evaluate(async ([place,n])=>{
          const V=__vr,d=V.state.d; d.seen.escape=1; d.stat.wins=d.stat.runs=n; V.ui.instant=true; V.ui.closeAll(); V.finishEscape=()=>{};
          const run=V.fakeRun(place,{seed:71,ch:6,gear:'fair'}); run.mods.escape=[];
          const start=performance.now(); await V.go('escape',{run}); return performance.now()-start;
        },pair);
      }
      console.log(JSON.stringify({touch,i,pair,times,prime}));
    }
    // 最后一条路按同一批里程点真画，单独统计预热后还有几次程序链接。
    if(prime) for(const g of tabs) console.log('绘制',touch,await g.page.evaluate(()=>{
      const V=__vr,S=V.cur,E=V.engine,v=S.van,gl=E.renderer.getContext(),link=gl.linkProgram,draw=()=>E.render(S.scene,S.camera,1/30);
      let count=0; const record=[],w=S.ways;
      gl.linkProgram=function(...args){count++;return link.apply(gl,args);};
      try {
        const step=v.update.bind(v);
        v.update=(dt,o)=>{v.hp=v.maxHp; const x=w && v.s>w.sign && v.s<w.b?w.wide.x:0;o.x=Math.max(-1,Math.min(1,(x-v.x)*.55-v.vx*.06)); step(dt,o);};
        for(let i=0;i<2500 && !S.over;i++) {
          if(i%60===0){draw(); record.push([Math.round(v.s),count]);}
          S.police.bust=0; V.step(1/30);
        }
      } finally {gl.linkProgram=link;}
      return {count,record,quality:E.quality,fast:E.fastPath,fork:w?.active};
    }));
    for(const g of tabs) { if(g.errors.length) throw Error(g.errors.join()); await g.close(); }
  }
} finally {await A?.close();await H.close();}
