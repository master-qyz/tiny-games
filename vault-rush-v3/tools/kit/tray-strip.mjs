// 用同一段真输入校走位和拍连帧。--sim 只走逻辑，不打开浏览器。
import assert from 'node:assert/strict';
import {openScene} from '../drive.mjs';
import street from '../scenes/street.js';
const sim=process.argv.includes('--sim'), {launch}=await import(sim?'../sim/page.mjs':'../drive.mjs');
const g=await launch({w:960,h:600,params:'debug&fresh&noloop&norender&q=high'}), {page}=g;
try {
  await page.evaluate(async()=>{
    const {Hand}=await import('/tools/bots/kit.js'), V=__vr;
    V.ui.instant=true;
    await V.debug.start({place:'corner',seed:1,ch:1,first:false,gear:{backpack:0},kit:{items:['tray'],lv:{tray:3}}});
    const T=new Hand(), S=T.S, M=T.plug('kit/tray'), P=S.player, v=S.van.at, start=v.x-8.5, z=v.rear+5.25;
    T.begin(); T.at(v.x,v.rear+1.2); T.sec(.6); T.at(start,z,1);
    const lay=(type,x,side)=>{
      const it=S.take.lay(type,{kind:'sack',x,z});
      S.items.drop(it,x,0,z+side,0,0,0,{rest:true,hold:0});
    };
    for(let i=M.list.length;i<7;i++) lay(i===3?'gold':'cash',start+.55+(i%3)*.19,.55-.23*Math.floor(i/3));
    for(const d of [2,3.4]) lay('cash',start+d,.24);
    lay('gold',start+6.2,.24);
    globalThis.shotAt=i=>{
      const b=i<=20 ? {} : i<=31 ? {move:{x:1,y:0}} : i<=44 ? {move:{x:1,y:0},run:true} :
        i<=48 ? {move:{x:-1,y:0},run:true} : i<=51 ? {move:{x:1,y:0},run:true} : {move:{x:-P.vx*.1,y:0},throw:i>=55};
      if(i) T.step(b,3);
      const p=P.pos.clone(), k=Math.min(1,Math.max(0,(i-48)/11));
      S.cam.shot(p.clone().add({x:-2,y:4.8+k*3,z:7+k*3}),p.clone().add({x:-k*p.x/2,y:1.6,z:-2*k}),35); S.light.update(0);
      // 近景机位会让脚下的操作提示盖住盘沿，拍摄时把它靠左摆。
      S.hud.e.tip.style.transform='translate(24px,235px)';
      return {i,x:+P.pos.x.toFixed(2),v:+P.speed.toFixed(2),run:P.running,slots:M.counter.slots,got:M.n.picked,warn:!!M.warn,saved:M.saved,tip:M.n.tips,van:T.mine().length,fall:M.n.fell,mouth:!!M._mouth()};
    };
  });
  const photo=async name=>{
    await page.evaluate(async()=>{await document.fonts.ready; const e=__vr.engine; e.shadowAge=Infinity; e.renderer.info.autoReset=false; e.renderer.info.reset();});
    await g.shot('../shots/'+name+'.jpg');
    return page.evaluate(()=>{const r=__vr.engine.renderer.info; r.autoReset=true; return {tris:r.render.triangles,calls:r.render.calls};});
  };
  const rows=[];
  for(let i=0;i<72;i++) {
    const r=await page.evaluate(i=>shotAt(i),i);
    if(!sim && i>=+(process.env.FROM||0)) Object.assign(r,await photo('turn-'+String(i).padStart(2,'0')));
    rows.push(r); console.log(JSON.stringify(r));
  }
  const end=rows.at(-1);
  assert.ok(rows[20].got>=6 && rows.some(r=>r.v>3 && !r.run && r.got>rows[20].got));
  assert.ok(rows.some(r=>r.run && r.slots===16) && rows.some(r=>r.warn) && end.saved && !end.fall);
  assert.ok(end.tip && end.van===end.got && !end.slots);
  if(!sim) { await openScene(page,street.find(s=>s.id==='street.3')); console.log(JSON.stringify({street:await photo('street')})); }
  assert.deepEqual(g.errors,[]);
} finally { await g.close(); }
