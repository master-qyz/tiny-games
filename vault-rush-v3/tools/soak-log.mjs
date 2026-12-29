// 截图验版用：给真的记录器喂假时钟，测满 12 单时各语言横竖屏能不能放下。图上明标模拟，不拿这批数做性能结论。
import { host } from './drive.mjs';
const H=await host({dist:true});
try {
  for(const lang of ['zh','en']){
    const g=await H.open({w:1180,h:820,scale:2,touch:true,lang,params:'debug&fresh&mode=free&noloop&norender'}), p=g.page;
    await p.evaluate(async(lang)=>{
      const v=__vr,E=v.engine,log=v.log;
      v.ui.instant=true; E.renderer.debug.checkShaderErrors=false; v.cur.close(true);v.cur.cam.home();v.fast(1);E.render(v.cur.scene,v.cur.camera,.016);
      // 把长局、掉帧、恢复、降档都放到同一张截图里。
      for(let i=0;i<12;i++)for(const [j,name] of ['heist','escape','street'].entries()){
        log.enter(name);const e={level:5,limit:60,renderer:{info:{render:{calls:[91,134,82][j]+i%3,triangles:[229040,132506,120342][j]}}},memory:{tex:(98+2*j)*1048576,vertex:32*1048576,index:2*1048576,rb:7*1048576}};
        for(let k=0;k<3000;k++){
          e.level=5-(i>3||i===3&&k>2400?1:0)-(i>8||i===8&&k>2300?1:0);
          const ms=1000/60+Math.max(0,Math.sin(i*2+j+k/780)-.66)*5+((i===3||i===8)&&k>1400&&k<2400?8:0);
          log.frame((k===621?ms*2:ms)/1000,5+2*j+Math.sin(i),e,{nodes:70+i%3+j*4});
        }
      }
      v.cur.settings(); document.querySelector('.perf-open').click();
      const box=document.querySelector('.perf-log');box.querySelector('h2').append(lang==='en'?'  ·  Simulated data':'  ·  模拟数据');
      for (const b of box.querySelectorAll('.perf-tabs button')) b.click();
      box.querySelectorAll('.perf-tabs button')[1].click();
      const toggle=box.querySelector('.perf-nav > button');toggle.click(); if(v.badge.hidden)throw Error('没打开帧数');toggle.click();
      await document.fonts.ready;
    },lang);
    for (const [width,height] of [[1180,820],[820,1180]]) {
      await p.setViewportSize({width,height});await p.waitForTimeout(800);
      const state=await p.evaluate(()=>{
        const box=document.querySelector('.perf-log'),b=box.querySelector('.modal-body'),tbl=b.querySelector('table'),rect=b.querySelector('.perf-foot').getBoundingClientRect();
        return {head:box.querySelector('h2').innerText,rows:tbl.rows.length-1,overflow:[b.scrollWidth-b.clientWidth,b.scrollHeight-b.clientHeight],bottom:rect.bottom,screen:innerHeight};
      });
      console.log(width,state);if(state.overflow.some(n=>n>1)||state.rows!==12||state.bottom>height)process.exitCode=1;
      await p.screenshot({path:'../shots/log-'+lang+'-'+width+'.jpg',quality:90});
    }
    if(g.errors.length)throw Error(g.errors[0]); await g.close();
  }
} finally {await H.close();}
