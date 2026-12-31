// 抓主镜头的首尾绘制，包括 WEBGL_multi_draw。按帧缓冲对象认镜头，嵌套的后视镜不能把一趟切成两段算。
// node tools/pad-order.mjs [--dist=dist-before --base] [--levels=ultra] [--real]。默认保留驱动查询和编译，省去软件光栅化。
import {readFileSync,writeFileSync} from 'node:fs';
import {host,cli} from './drive.mjs';
import {setup} from './pad-scene.mjs';
const arg=cli(),H=await host({dist:arg.dev?false:arg.dist||'dist'}),rows=[];
const driver=readFileSync('tools/bots/bank.js','utf8').replace(/^import .*$/m,'const register=()=>{};').replace('export class Bot','globalThis.PadBot=class Bot');
function init(){
  let seed=17;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);window.glMode=()=>{};
  const gl=WebGL2RenderingContext.prototype,real=location.search.includes('real=1'),exts=new WeakSet();
  let log,fb,main,latest;
  const skip=/^(create|get|is|check|compile|attach|link|shader|bindAttribLocation)/,draw=/^(multiDraw|draw(Arrays|Elements|Range))/;
  function hook(obj,k,f){
    obj[k]=function(...args){
      if(k==='bindFramebuffer'&&args[0]!==gl.READ_FRAMEBUFFER)fb=args[1];
      if(log)log.push([k,fb===main?1:0,latest,...(k==='invalidateFramebuffer'?[args[0],args[1]]:[])]);
      if(real||skip.test(k)){
        const value=f.apply(this,args);
        if(k==='getExtension'&&value?.multiDrawElementsWEBGL&&!exts.has(value)){
          exts.add(value);for(const n of ['multiDrawElementsWEBGL','multiDrawArraysWEBGL'])hook(value,n,value[n]);
        }
        return value;
      }
    };
  }
  for(const k of Object.getOwnPropertyNames(gl)){
    const f=Object.getOwnPropertyDescriptor(gl,k).value;if(typeof f==='function'&&k!=='constructor')hook(gl,k,f);
  }
  window.trace=async n=>{
    const e=__vr.engine,r=e.renderer,rt=r.properties.get(e.post.rt),orig=r.renderBufferDirect,frames=[];
    main=rt.__webglMultisampledFramebuffer||rt.__webglFramebuffer;if(!main)throw Error('没有主目标');
    r.renderBufferDirect=function(c,s,g,m,o,b){latest=(o.name||o.parent?.name||o.type)+'/'+(m.name||m.type);return orig.call(this,c,s,g,m,o,b);};
    for(let i=0;i<n;i++){
      latest='';log=[];await framesForTest(1,'trace');const events=log;log=null;
      const hit=([k,f])=>f&&draw.test(k),a=events.findIndex(hit),b=events.findLastIndex(hit);
      if(a<0||b<=a||!e.fastPath)throw Error('主镜头出错 '+e.safety.reason);
      const bad=/^(buffer(Data|SubData)|copyBuffer|tex(Image|SubImage|Storage)|compressedTex|copyTex|bindFramebuffer|readPixels|check|get|is[A-Z]|clientWait|beginQuery|endQuery|finish|flush|generateMipmap)/;
      const breaks=events.slice(a,b+1).filter(([k])=>bad.test(k)),first=events.findIndex(([k])=>draw.test(k)),late=events.slice(first).filter(([k])=>/^(buffer(Data|SubData)|tex(Image|SubImage))/.test(k));
      frames.push({a,b,breaks,late,events});
    }
    r.renderBufferDirect=orig;
    return {frames,access:!!r.padAccess,size:e.pad.light?.shadow.map?.width,programs:r.info.programs.filter(q=>q.cacheKey.includes('/pad')).length,attrs:r.getContext().getContextAttributes(),err:r.getContext().getError()};
  };
}
try{
  for(const l of (arg.levels||'mid,high,ultra,7,8').split(',').map(k=>isNaN(+k)?k:+k)){
    const g=await H.open({params:'debug&fresh&noloop&norender&mode=free&q='+(l>=0?'auto':l)+'&real='+(arg.real?1:0),w:834,h:1194,touch:true,scale:2,init}),p=g.page;
    await p.evaluate('(()=>{'+driver+'\n})()');
    for(const id of (arg.list||'street,corner,central,alarm,road').split(',')){
      await p.evaluate(setup,{id,l,shot:!!arg.real});
      if(arg.real)await p.evaluate(()=>framesForTest(6,'warm'));
      const data=await p.evaluate(n=>trace(n),+(arg.frames||3)),bad=data.frames.flatMap(f=>f.breaks),late=data.frames.flatMap(f=>f.late);
      console.log(l,id,data.programs,data.access,data.size,'主趟',bad.length,'首绘后上传',late.length,JSON.stringify(bad.slice(0,5)),JSON.stringify(late.slice(0,4)),data.err,g.errors.slice(0,2));
      const {alpha,depth,stencil,antialias,preserveDrawingBuffer,premultipliedAlpha}=data.attrs;
      const opaque=!alpha && depth && !stencil && !antialias && !preserveDrawingBuffer && premultipliedAlpha;
      if(data.err||g.errors.length||!arg.base&&(!data.access||!opaque||bad.length||late.length))process.exitCode=1;
      rows.push({l,id,...data});writeFileSync('../shots/'+(arg.out||'order')+'.json',JSON.stringify(rows));
    }
    await g.close();
  }
}finally{await H.close();}
