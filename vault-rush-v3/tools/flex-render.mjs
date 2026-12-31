// 先用 --before 对 dist-before 拍原图。再对 dist 拍同一帧，逐像素查原图、最外圈和拍照。
// --cycle 在小画布上真画 120 帧，逐帧查资源，不用软件显卡的耗时推断真机速度。
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {setup} from './pad-scene.mjs';
import {cli,host} from './drive.mjs';
process.env.VR_OFFLINE='1';
const a=cli(),dir='../shots/',driver=readFileSync('tools/bots/bank.js','utf8').replace(/^import .*$/m,'const register=()=>{};').replace('export class Bot','globalThis.PadBot=class Bot');
const save=(key,data)=>writeFileSync(dir+key+'.png',Buffer.from(data.split(',')[1],'base64'));
mkdirSync(dir,{recursive:true});
// 原图对照锁极致。小画布循环可指定 --quality=mid 或 high。
const quality=a.cycle&&a.quality||'ultra';
const H=await host({dist:a.before?'dist-before':'dist'});
try{
  for(const id of (a.list||(a.cycle?'central':'central,road,street')).split(',')){
    const g=await H.open({params:'debug&fresh&q='+quality+'&noloop&norender&mode=free',w:a.cycle?360:1194,h:a.cycle?242:802,scale:a.cycle?1:2,touch:true,init:()=>{
      let seed=17;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);window.glMode=()=>{};
    }});
    const p=g.page;
    await p.addStyleTag({content:'.wipe,#boot{display:none!important} *{transition:none!important}'});
    await p.evaluate('(()=>{'+driver+'\n})()');
    await p.evaluate(setup,{id,l:quality,shot:true,pc:false,raw:true});
    await p.evaluate(id=>{
      const e=__vr.engine;
      if(id==='central'){e.warning='alarm';e.post.t=.55;}
      if(id==='road'){e.hold.speed=.5;e.hold.chroma=.32;}
      window.drawAt=s=>{
        const v=__vr,e=v.engine,i=e.renderer.info;
        if(e.flex)e.flex.s=s;
        i.autoReset=false;i.reset();e.render(v.cur.scene,v.cur.camera,0);
        if(!e.fastPath)throw Error('画法回退 '+e.safety.reason);
        return {view:e.post.rt.viewport.toArray(),hole:e.post.hole.toArray(),tri:i.render.triangles,calls:i.render.calls,sharp:e.post.pOut.material.uniforms.sharp.value,notes:e.safety.notes};
      };
    },id);
    if(a.cycle){console.log(await p.evaluate(cycle));console.log(await p.evaluate(edge));}
    else {
      for(const s of a.before?[1]:[1,.95,.9,.8]){
        const {stats,png}=await p.evaluate(s=>({stats:drawAt(s),png:__vr.engine.canvas.toDataURL()}),s);
        console.log(id,s,JSON.stringify(stats));assert.deepEqual(stats.view,[0,0,Math.round(2388*s),Math.round(1604*s)]);
        save((a.before?'before':String(s))+'-'+id,png);
        if(id==='road')assert.ok(stats.hole[2]>stats.hole[0]);
        assert.equal(stats.notes,undefined);
        if(!a.before&&s===1)assert.ok(readFileSync(dir+'before-'+id+'.png').equals(readFileSync(dir+'1-'+id+'.png')));
      }
      if(!a.before&&id==='central'){
        const shots=await p.evaluate(()=>{
          const v=__vr,e=v.engine,photo=s=>{e.flex.s=s;return e.shot(v.cur.scene,v.cur.camera,800,600).toDataURL();};
          return [photo(1),photo(.8),drawAt(e.flex.s)];
        });
        save('photo',shots[0]);assert.ok(shots[0]===shots[1]);console.log('照片相同，拍后',shots[2]);
      }
    }
    assert.deepEqual(g.errors,[]);await g.close();
  }
}finally{await H.close();}

function cycle(){
  const e=__vr.engine,r=e.renderer,i=r.info,p=e.post,gl=r.getContext(),sizes=()=>[i.memory.geometries,i.memory.textures,i.programs.length].join('/');
  for(let j=0;j<6;j++)drawAt(1);
  const initial=sizes(),count={},watch=(o,k)=>{const f=o[k];count[k]=0;o[k]=function(...args){count[k]++;return f.apply(this,args);};};
  for(const o of [r,p.rt,...p.mips.flat()])watch(o,'setSize');
  watch(p,'size');for(const k of ['createBuffer','createTexture','createFramebuffer','createRenderbuffer','createProgram','compileShader','getError'])watch(gl,k);
  const check=new Uint8Array(4);
  for(let j=0;j<120;j++){
    const s=[.8,.95,.9,1][j%4],{view:v}=drawAt(s);
    if(sizes()!==initial||v[2]!==Math.round(s*e.pw)||v[3]!==Math.round(s*e.ph))throw Error('第 '+j+' 帧资源或视口变动异常 '+sizes());
    if(j%10===9)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,check);
  }
  if(Object.values(count).some(Boolean))throw Error(JSON.stringify(count));
  return {initial,final:sizes(),count,frames:120};
}

// 在解析后用两种相反的颜色和深度改写有效区外的全部像素。只要有一个通道读到边外，这两张就可能不同。
function edge(){
  const e=__vr.engine,r=e.renderer,p=e.post,gl=r.getContext(),go=p._go;
  e.hold.chroma=.8;e.hold.speed=.6;
  let flip=false;
  p._go=function(pass,to){
    if(pass===this.pPre){
      const d=gl.DRAW_FRAMEBUFFER,old=r.state.getBoundFramebuffer(d),fb=r.properties.get(p.rt).__webglFramebuffer;
      r.state.bindFramebuffer(d,fb);r.state.buffers.depth.setMask(true);
      const clear=()=>{
        gl.clearBufferfv(gl.COLOR,0,flip?[20,0,20,1]:[0,20,0,1]);
        gl.clearBufferfv(gl.DEPTH,0,flip?[1]:[0]);
      };
      gl.scissor(p.vw,0,p.w-p.vw,p.h);clear();gl.scissor(0,p.vh,p.vw,p.h-p.vh);clear();
      gl.scissor(0,0,p.vw,p.vh);r.state.bindFramebuffer(d,old);
    }
    return go.call(this,pass,to);
  };
  for(const s of [.8,.9,.95]){
    flip=false;drawAt(s);const ref=e.canvas.toDataURL();
    flip=true;drawAt(s);if(ref!==e.canvas.toDataURL())throw Error('区外颜色或深度影响了画面 '+s);
  }
  if(gl.getError())throw Error('区外改色报错');
  return '三种比例的区外改色、换深度都没有影响画面';
}
