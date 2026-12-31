// 在真实的 WebGL2 上破坏新程序或把新画面清黑。黑幕过后接着让同一局走，检查输出和本机记录。
import assert from 'node:assert/strict';
import {host} from './drive.mjs';
const h=await host({dist:'dist'});
try {
  const g=await h.open({params:'debug&fresh&q=auto&norender&noloop&scene=heist&place=corner',w:680,h:480,touch:true});
  for(const kind of ['normal','compile','black','gl','late','blip','throw1','throw4']){
    if(kind!=='normal') {await g.page.reload();await g.page.waitForFunction(()=>globalThis.__vr?.cur&&!__vr.switching&&!document.getElementById('boot'));}
    const result=await g.page.evaluate(async kind=>{
      const v=__vr,e=v.engine,s=v.cur,r=e.renderer,gl=r.getContext(),run=s.run;
      const cached=e.safety.off;if(cached)throw Error('没开始就关了');
      e.frozen=true;e._level(kind==='normal'?3:0);v.fast(2);
      const send=gl.shaderSource;let injected=0;
      r.debug.checkShaderErrors=false;
      const breakShader=()=>gl.shaderSource=function(sh,src){
        if(!injected&&src.includes('uniform PlayFrame')){injected++;src+='\n#error pad_probe_failure\n';}
        send.call(this,sh,src);
      };
      if(kind==='compile')breakShader();
      if(kind==='black'){
        const render=e.post.render;
        e.post.render=function(...args){render.apply(this,args);if(e.fastPath){gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);injected++;}};
      }
      await e.warm(s.scene,s.camera,[],true);gl.shaderSource=send;
      const real=e.post.render;let left=kind==='throw1'?1:kind==='throw4'?4:0;
      if(kind==='blip'){gl.enable(-1);injected++;} // 零星一次显卡报错：记下来，照样走新的
      if(kind==='gl')e.post.render=function(...a){real.apply(this,a);if(e.fastPath){gl.enable(-1);injected++;}}; // 每帧都报：连着四帧才退
      if(left)e.post.render=function(...a){if(e.fastPath&&left){left--;injected++;throw Error('故意抛错');}real.apply(this,a);};
      if(kind==='late'){
        e.safety.frames=0;breakShader();
        s.scene.traverse(o=>{if(o.material?.isMeshStandardMaterial){o.material.defines.PAD_LATE=1;o.material.needsUpdate=true;}});
      }
      const t=s.t;for(let i=0;i<(kind==='gl'||kind==='throw4'?5:kind==='throw1'?2:1);i++)e.render(s.scene,s.camera,1/60);if(kind==='gl')e.post.render=real;
      const first=new Uint8Array(32*32*4);gl.readPixels((e.pw-32)>>1,(e.ph-32)>>1,32,32,gl.RGBA,gl.UNSIGNED_BYTE,first);
      const immediate=first.some((x,i)=>i%4!==3&&x>5&&x<250);v.fast(.5);e.render(s.scene,s.camera,1/60);
      const a=new Uint8Array(64*64*4);gl.readPixels((e.pw-64)>>1,(e.ph-64)>>1,64,64,gl.RGBA,gl.UNSIGNED_BYTE,a);
      gl.shaderSource=send;const why=e.safety.reason,fast=e.fastPath,light=a.reduce((t,x,i)=>t+(i%4===3?0:x),0)/64/64/3;
      const reboot=param=>new e.safety.constructor(param).off,stored=reboot(''),forced=[reboot('?pad=0'),reboot('?pad=1')];
      e._level(3);e._level(0);
      return {kind,notes:e.safety.notes||[],immediate,why,fast,stored,forced,injected,light,continued:s.run===run&&s===v.cur&&s.t>t&&s.phase==='play',after:e.fastPath,err:gl.getError()};
    },kind);
    console.log(result,g.errors.slice(-2));assert.ok(result.immediate&&result.continued&&result.light>5&&result.light<250);
    assert.equal(result.err,0);const stay=['normal','blip','throw1'].includes(kind);assert.equal(result.fast,stay,kind);if(['blip','throw1','throw4','gl'].includes(kind))assert.ok(result.notes.length,kind+' 要留底');assert.equal(result.after,result.fast);
    assert.equal(result.why,({compile:'link',black:'black',gl:'gl',late:'link',throw4:'draw'})[kind]);assert.equal(result.stored,!result.fast&&kind!=='throw4');
    assert.deepEqual(result.forced,[true,false]);if(!result.fast&&kind!=='throw4'){
      assert.ok(result.injected);await g.page.reload();await g.page.waitForFunction(()=>globalThis.__vr?.cur&&!__vr.switching&&!document.getElementById('boot'));
      assert.ok(await g.page.evaluate(()=>{const e=__vr.engine;e.safety.local.setPref('padOff','');return e.safety.off&&!e.fastPath;}));
    }
  }
  await g.close();
} finally {await h.close();}
