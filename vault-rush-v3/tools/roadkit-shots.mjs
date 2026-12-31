// 真车位，直路上摆好追车。沿用页面选装备面板，分别截取实际排版。
import { launch } from './drive.mjs';
import { enter } from './bot-escape.mjs';
import assert from 'node:assert/strict';
const args=process.argv.slice(2), lang=args.includes('en')?'en':'zh', ultra=args.includes('ultra');
const g=await launch({params:'debug&fresh&q='+(ultra?'ultra':'high')+'&noloop',w:1280,h:800,lang,pad:'xbox',touch:true}), p=g.page;
const cases={wok:[.16,.56,.78,1.17,1.6,2.1,6.63,6.86,7.05],tray:[.1,.34,.64,1.2,1.85,2.41,2.63],hammer:[.13,.31,.46,.64,.96,1.1],tramp:[.15,.36,.62,1.28,2.22,2.41,2.68,3.74,5.58]};
try {
  if(args.includes('ui')) for(const id of Object.keys(cases)){
    const info=await p.evaluate(async id=>{
      await (await import('/tools/pages/kit.js')).show('kit',{items:[id]});
      const el=document.querySelector('[data-item='+id+']'), list=el.closest('.scroll');
      list.scrollTop+=el.getBoundingClientRect().top-list.getBoundingClientRect().top-140;
      return [el.scrollWidth,el.clientWidth,el.scrollHeight,el.clientHeight,el.innerText];
    },id);
    console.log(lang,id,info); assert.ok(info[0]<=info[1]+1 && info[2]<=info[3]+1);
    await p.waitForTimeout(200); await p.locator('.kp').screenshot({path:'../shots/kit-'+id+'-'+lang+'.png'});
  }
  await p.evaluate(()=>globalThis.__kitPage?.close());
  for(const [id,times] of Object.entries(cases)){
    if(args.length&&!args.includes(id)) continue;
    await p.evaluate(enter,{place:'corner',seed:38,gear:'bare',kit:{items:[id],lv:{[id]:id==='tramp'?3:2}},night:ultra?'rain':null});
    const dev=id==='wok'||ultra?'touch':id==='tray'?'pad':'kbm';
    await p.evaluate(({id,dev})=>{
      const V=__vr,E=V.cur,v=E.van,A=E.api.roadkit; V.input.bot=null; V.input.use(dev); V.fast(3.2); v.x=v.vx=0; V.fast(.35); V.input.use(dev); v.v=25; E.police.cool=7;
      const cop=(s,x,mode='tail')=>E.police.add('car',{s:v.s+s,x,v:v.v,side:Math.sign(x)||1,t:0,mode});
      if(id==='wok') { cop(-5,-2.55).phase=0; cop(-8.4,2.4); cop(-11.7,-2); }
      if(id==='tray') { cop(-6,3.8); cop(-10,-2.8); cop(-14,3.8); }
      if(id==='hammer') { cop(.4,3.1,'flank'); cop(-2,-3.2,'flank'); cop(-6,0); E.obs.spawn({kind:'barricade',s:v.s+9,x:1}); }
      if(id==='tramp') { cop(-6,1); E.police.park(v.s+62,0,Math.PI/2); }
      V.step(1/60); V.step(1/60); globalThis.__rkStart=E.t; globalThis.__cost={n:0,tris:0};
      for(const [key,pool] of E.dyn.map) if(/^rk_|^wiper$/.test(key)) for(const m of [...pool.meshes,...(pool.cull.mirror||[])]) {
        const before=m.onBeforeRender; m.onBeforeRender=function(...a){ before.apply(this,a); if(this.count) { __cost.n++; __cost.tris+=this.count*(this.geometry.index||this.geometry.attributes.position).count/3; } };
      }
      if(A.kind!==id) throw Error(A.kind);
    },{id,dev});
    await p.waitForTimeout(850);
    if(args.includes('bag')) {
      await g.shot('../shots/'+id+'-tip.png');
      console.log('提示',await p.evaluate(()=>[__vr.cur.hud.toolPic,!!__vr.cur.api.roadkit.tip,document.querySelector('.eh-tip')?.textContent]));
    }
    if(dev==='pad') await g.tapPad('Y',1);
    else if(dev==='touch') { await p.locator('.t-tool').tap(); await g.step(2); }
    else { await p.keyboard.down('q'); await g.step(1); await p.keyboard.up('q'); await g.step(1); }
    assert.equal(await p.evaluate(()=>__vr.cur.api.roadkit.uses),1,dev);
    for(const [i,t] of times.entries()){
      const r=await p.evaluate(t=>{
        const V=__vr,E=V.cur,v=E.van,A=E.api.roadkit;
        for(let j=0;E.t<__rkStart+t && j<420;j++) V.step(1/60);
        globalThis.__cost={n:0,tris:0};
        return [V.engine.quality,V.engine.fastPath,E.wet,V.input.device,A.phase,A.hits,A.flips,A.stomps,A.catch,+v.h.toFixed(2),E.police.list.map(c=>[+(c.s-v.s).toFixed(2),+c.x.toFixed(2),c.mode])];
      },t);
      await g.shot('../shots/'+(ultra?'ultra-':'')+id+'-'+i+'.png'); console.log(id,i,t,JSON.stringify(r),await p.evaluate(()=>__cost));
    }
    if(!ultra) {
      const a=await p.evaluate(()=>{const A=__vr.cur.api.roadkit;return [A.phase,A.flips,A.pass,A.catch,A.stomps]});
      assert.equal(a[0],''); assert.ok(a[1] && (id==='wok'?a[2]:id==='tray'?a[3]:id==='tramp'?a[4]:true));
    }
    if(args.includes('bag')){
      const icon=()=>p.evaluate(()=>[__vr.cur.hud.toolPic,__vr.cur.hud.kO.classList.contains('off')]);
      await p.evaluate(()=>__vr.cur.api.parcel.take('banana')); await g.step(2); await p.waitForTimeout(250);
      assert.deepEqual(await icon(),['r_banana',false]); await g.shot('../shots/'+id+'-bag.png');
      await p.keyboard.down('q'); await g.step(1); await p.keyboard.up('q'); await g.step(1); await p.waitForTimeout(250);
      assert.deepEqual(await icon(),[id,true]); await g.shot('../shots/'+id+'-again.png');
    }
    assert.deepEqual(g.errors,[]);
  }
} finally { await g.close(); }
