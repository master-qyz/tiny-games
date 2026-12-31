// 单文件包。真画极致和故障帧，提示的五秒只换掉渲染耗时，走主循环和真实按钮。
import assert from 'node:assert/strict';
import {host} from './drive.mjs';
const H=await host({dist:'dist'});
try {
  for (const lang of ['zh','en']) {
    const g=await H.open({params:'debug&fresh&q=ultra&noloop&scene=heist&place=corner&seed=5',w:834,h:1194,scale:2,touch:true,lang}),p=g.page;
    const snap=async name=>{
      await p.evaluate(()=>{for(const a of document.getAnimations())if(a.effect?.getTiming().iterations!==Infinity)a.finish();});
      await p.screenshot({path:'../shots/'+name+'-'+lang+'.png',scale:'css'});
    };
    const initial=await p.evaluate(()=>{
      const v=__vr,e=v.engine,s=v.cur;
      v.fast(5);v.ui.closeAll();e.render(s.scene,s.camera,1/60);
      const step=window.slow=n=>{
        const draw=e.render,tick=v.tick;e.render=v.tick=()=>{};
        try {for(let i=0;i<n;i++)v.frame(v.last+1000/30);}finally{e.render=draw;v.tick=tick;}
      };
      e.resetPace();v.skipPace=false;step(149);
      return [e.quality,e.fastPath,e.safety.reason,e.cfg.map,e.post.rt.samples,v.paused,v.ui.stack.length];
    });
    console.log(lang,initial,g.errors);
    assert.deepEqual(initial,['ultra',true,undefined,2048,4,false,0]);
    const offer=await p.evaluate(()=>{
      slow(1); const v=__vr,t=v.cur.t;slow(15);
      return {text:document.querySelector('.modal')?.textContent,paused:v.paused&&t===v.cur.t};
    });
    console.log(offer);assert.ok(offer.paused);assert.match(offer.text,lang==='zh'?/画质太高，跑不动了。改成自动？/:/Switch to Auto/);
    await snap('offer');
    const choice=await p.evaluate(en=>{
      document.querySelectorAll('.modal-btns button')[en?0:1].click();
      const v=__vr,e=v.engine,a=e.auto;
      if (en) e.setQuality('high',true);
      slow(180);return [a,v.paused,v.ui.stack.length,e.quality];
    },lang==='en');
    assert.deepEqual(choice,[lang==='en',false,0,lang==='en'?'high':'ultra']);console.log('选择和第二轮',choice);
    await p.evaluate(async()=>{await __vr.pause(true);document.querySelectorAll('.modal-btns button')[1].click();});
    const sizes=await p.evaluate(()=>{
      const v=__vr,e=v.engine,b=document.querySelectorAll('.sets .wide .seg'),sizes=[];
      for(const i of [2,3,4,0]){
        b[i].click();slow(18);sizes.push([e.fastPath,e.cfg.map,e.post.rt.samples,document.querySelector('.set-now').textContent]);
      }
      e._level(7);sizes.push([e.fastPath,e.cfg.map,e.post.rt.samples,document.querySelector('.set-now').textContent]);
      return sizes;
    });
    console.log(sizes);assert.deepEqual(sizes.map(r=>r.slice(0,3)),[[true,512,0],[true,1024,4],[true,2048,4],[true,1024,0],[true,1024,0]]);
    assert.deepEqual(sizes.map(r=>r[3].split(' ')[0]),['1.6','2.8','4.0','2.2','2.2']);
    assert.ok(sizes.every(r=>r[3].includes('30')));
    await snap('settings');
    const test=await p.evaluate(()=>{
      const v=__vr,e=v.engine,s=v.cur,gl=e.renderer.getContext(),was=s.run;
      document.querySelectorAll('.sets .wide .seg')[4].click();v.ui.closeAll();v.pause(false);
      for(let i=0;i<4;i++){gl.enable(-1);e.render(s.scene,s.camera,1/60);} // 连着四帧报错才退
      const data=new Uint8Array(16*16*4);gl.readPixels(e.pw>>1,e.ph>>1,16,16,gl.RGBA,gl.UNSIGNED_BYTE,data);
      const res=[e.fastPath,e.safety.reason,e.quality,e.post.cfg.map,s.light.sun.shadow.map.width,e.cfg.reflect,!!s.scene.userData.reflect.rt,data.some((x,i)=>i%4!==3&&x>10&&x<245),gl.getError(),v.cur.run===was];
      e.setQuality('high');res.push(e.fastPath,e.cfg.map,e.quality);return res;
    });
    console.log('极致故障恢复',test,g.errors);assert.deepEqual(test,[false,'gl','ultra',2048,2048,0,false,true,0,true,false,1024,'high']);
    assert.deepEqual(g.errors,[]);await g.close();
  }
} finally {await H.close();}
