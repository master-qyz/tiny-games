// 十分之二秒一张，同一组按键既验货又拍照。记录整帧（含阴影）和开局后的着色器编译。
import assert from 'node:assert/strict';
import {host,openPage,openScene} from '../drive.mjs';
import street from '../scenes/street.js';
import {PAIRS} from '../../src/data/pairs.js';
const want=process.argv.slice(2), use=k=>!want.length || want.includes(k), params='debug&fresh&noloop&norender&q=high';
const H=await host();
async function shot(g,name,data={}) {
  await g.page.evaluate(async()=>{await document.fonts.ready; const e=__vr.engine; e.shadowAge=Infinity; e.renderer.info.autoReset=false; e.renderer.info.reset();});
  await g.shot('../shots/'+name+'.jpg');
  const r=await g.page.evaluate(()=>{const r=__vr.engine.renderer.info; r.autoReset=true; return {tris:r.render.triangles,calls:r.render.calls,programs:r.programs.length,compile:globalThis.compiled};});
  console.log(JSON.stringify({name,...data,...r}));
}
try {
  if(use('menu')) for(const lang of ['zh','en']) for(const [w,h] of [[390,844],[834,1194],[1280,800]]) {
    const g=await H.open({w,h,lang,touch:w<1000,params});
    try {
      for(const items of [['tray'],['tray','wok']]) {
        await openPage(g.page,{arg:items,open:async items=>(await import('/tools/pages/kit.js')).show('kit',{items})});
        const data=await g.page.evaluate(()=>({word:document.querySelector('.load-info .kp-pair')?.textContent,over:[...document.querySelectorAll('.kp-pair')].filter(e=>e.scrollWidth>e.clientWidth+2).length}));
        await shot(g,'menu-'+lang+'-'+w+'-'+items.length,data);
      }
      assert.deepEqual(g.errors,[]);
    } finally { await g.close(); }
  }
  const keys=Object.keys(PAIRS).filter(use);
  if(keys.length || use('street')) {
    const g=await H.open(process.env.SMALL ? {w:640,h:400,params:params.replace('high','low')} : {w:800,h:500,params}),{page}=g;
    try {
      for(const id of keys) {
        await page.evaluate(async id=>{
          const {Hand}=await import('/tools/bots/kit.js'), {setup,options}=await import('/tools/bots/pairs.js'), V=__vr;
          V.ui.instant=true; await V.debug.start(options(id));
          // norender 跳过开场，用游戏自己的预热名单恢复这一步，免得把开场编译算到出锅头上。
          const h=V.cur;
          await V.engine.warm(h.scene,h.camera,h.views(),true); await h.prime(); V.engine.render(h.scene,h.camera,0);
          const T=new Hand(), S=T.S, f=setup(T,id), e=V.engine, gl=e.renderer.getContext();
          if(!globalThis.realCompile) { globalThis.realCompile=gl.compileShader.bind(gl); gl.compileShader=(...args)=>{globalThis.compiled++; return realCompile(...args);}; }
          globalThis.compiled=0; const known=new Set(e.renderer.info.programs);
          const p=S.player.pos.clone(), wide=id.startsWith('cape') || id.endsWith('Wok') || id==='trayBed';
          globalThis.snap=i=>{
            if(i<0) { T.undo(); V.input.bot=null; return; }
            const data=f.tick(i);
            if (globalThis.compiled) data.program=e.renderer.info.programs.filter(s=>!known.has(s)).map(s=>s.name);
            S.cam.shot(p.clone().add({x:-6.2,y:wide?5.8:4.1,z:wide?5.4:3.5}),p.clone().add({x:.45,y:wide?2:1,z:.6}),wide?39:35);
            S.light.update(0); S.hud.e.tip.style.transform='translate(24px,235px)';
            return data;
          };
        },id);
        for(let i=0;i<=(process.env.SMALL?7:10);i++) await shot(g,(process.env.SMALL?'':'high/')+id+'-'+String(i).padStart(2,'0'),await page.evaluate(i=>snap(i),i));
        await page.evaluate(()=>snap(-1));
        assert.deepEqual(g.errors,[]);
      }
      if(use('street')) { await openScene(page,street.find(s=>s.id==='street.3')); await shot(g,'street'); }
    } finally { await g.close(); }
  }
} finally { await H.close(); }
