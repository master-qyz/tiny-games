// 只在离线复核时同步读驱动。逐次看实际 VAO、采样器、帧缓冲，含合批的每一段索引。
import {launch} from './drive.mjs';
import {BANKS} from './bot-heist.mjs';
import {mkdirSync} from 'node:fs';

function audit(){
  const P=WebGL2RenderingContext.prototype,programs=new WeakMap(),buffers=new WeakMap(),textures=new WeakMap(),extensions=new WeakSet();
  const out=window.audit={name:'street',draws:{},issues:{},missing:{},examples:[],borrow:0,samplers:0,depth:0,attributes:0,instanced:0};
  const wrap=(o,k,fn)=>{const raw=o[k];o[k]=function(...a){return fn(this,raw,a);};};
  const note=(kind,info)=>{
    const key=out.name+' '+kind;out.issues[key]=(out.issues[key]||0)+1;
    if(out.issues[key]<=2 && out.examples.length<50)out.examples.push({key,...info});
  };
  const error=(g,where,info)=>{for(let n=0;n<8;n++){const e=g.getError();if(!e)break;note(where+' 0x'+e.toString(16),info);}};
  for(const k of ['bufferData','bufferSubData'])wrap(P,k,(g,raw,a)=>{
    const [t]=a,r=raw.apply(g,a),idx=t===g.ELEMENT_ARRAY_BUFFER;
    if(!idx&&t!==g.ARRAY_BUFFER)return r;
    const b=g.getParameter(idx?g.ELEMENT_ARRAY_BUFFER_BINDING:g.ARRAY_BUFFER_BINDING),src=a[k==='bufferData'?1:2],n=g.getBufferParameter(t,g.BUFFER_SIZE);
    let m=buffers.get(b);if(k==='bufferData')buffers.set(b,m={n,data:idx?new Uint8Array(n):null});
    if(idx && src?.buffer){
      const bytes=src.BYTES_PER_ELEMENT,off=(a[3]||0)*bytes;
      m.data.set(new Uint8Array(src.buffer,src.byteOffset+off,a[4]?a[4]*bytes:src.byteLength-off),k==='bufferData'?0:a[1]);
    }
    error(g,k,{n});return r;
  });
  for(const k of ['texStorage2D','texImage2D','texSubImage2D','texStorage3D','texImage3D','texSubImage3D','blitFramebuffer','invalidateFramebuffer'])wrap(P,k,(g,raw,a)=>{
    const r=raw.apply(g,a),t=a[0],b=t===g.TEXTURE_2D?g.TEXTURE_BINDING_2D:t===g.TEXTURE_3D?g.TEXTURE_BINDING_3D:0;
    if(b&&!k.includes('Sub')){const tex=g.getParameter(b);if(tex)textures.set(tex,a[2]);}
    error(g,k,{args:a.slice(0,6).map(Number)});return r;
  });
  function reflect(g,p){
    const sam=[],ints=new Map(),signed=new Set([g.INT,g.INT_VEC2,g.INT_VEC3,g.INT_VEC4]),unsigned=new Set([g.UNSIGNED_INT,g.UNSIGNED_INT_VEC2,g.UNSIGNED_INT_VEC3,g.UNSIGNED_INT_VEC4]);
    for(let i=0;i<g.getProgramParameter(p,g.ACTIVE_ATTRIBUTES);i++){
      const a=g.getActiveAttrib(p,i);if(signed.has(a.type)||unsigned.has(a.type))ints.set(g.getAttribLocation(p,a.name),unsigned.has(a.type));
    }
    for(let i=0;i<g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i++){
      const u=g.getActiveUniform(p,i),type=Object.getOwnPropertyNames(P).find(k=>k.includes('SAMPLER_')&&P[k]===u.type);
      if(!type)continue;
      const what=type.includes('CUBE')?'CUBE_MAP':type.includes('ARRAY')?'2D_ARRAY':type.includes('3D')?'3D':'2D';
      for(let j=0;j<u.size;j++){
        const name=u.name.replace('[0]','['+j+']');
        sam.push({name,type,loc:g.getUniformLocation(p,name),bind:g['TEXTURE_BINDING_'+what],target:g['TEXTURE_'+what]});
      }
    }
    const data={sam,ints};programs.set(p,data);return data;
  }
  function draw(g,k,run,parts){
    const V=window.__vr,E=V?.engine,R=E?.renderer,p=g.getParameter(g.CURRENT_PROGRAM),fb=g.getParameter(g.DRAW_FRAMEBUFFER_BINDING);
    const desc={k,id:R?.info.programs.find(x=>x.program===p)?.id,mesh:E?.pad?.mesh?.name,rt:R?.getRenderTarget()?.texture.name,stage:E?.scene?.userData.warming?'warm':V?.switching?'entry':'play',units:[]};
    out.draws[out.name]=(out.draws[out.name]||0)+1;
    if(E?.pad?.borrowed)out.borrow++;
    error(g,'before',desc);
    if(!p||!g.isProgram(p)||!g.getProgramParameter(p,g.LINK_STATUS)||g.getProgramParameter(p,g.DELETE_STATUS)){note('program',desc);return run();}
    const {sam,ints}=programs.get(p)||reflect(g,p),attached=new Set(),unit=g.getParameter(g.ACTIVE_TEXTURE),used={};
    if(g.checkFramebufferStatus(g.DRAW_FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)note('incomplete',desc);
    if(fb)for(const a of [g.COLOR_ATTACHMENT0,g.DEPTH_ATTACHMENT,g.STENCIL_ATTACHMENT]){
      if(g.getFramebufferAttachmentParameter(g.DRAW_FRAMEBUFFER,a,g.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE)===g.TEXTURE)attached.add(g.getFramebufferAttachmentParameter(g.DRAW_FRAMEBUFFER,a,g.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME));
    }
    for(const {name,type,loc,bind,target} of sam){
      const i=g.getUniform(p,loc);g.activeTexture(g.TEXTURE0+i);
      const tex=g.getParameter(bind),s=g.getParameter(g.SAMPLER_BINDING);
      const compare=s?g.getSamplerParameter(s,g.TEXTURE_COMPARE_MODE):tex&&g.getTexParameter(target,g.TEXTURE_COMPARE_MODE),fmt=textures.get(tex);
      desc.units.push([name,type,i,fmt,compare]);out.samplers++;if(type.includes('SHADOW'))out.depth++;
      if(used[i]&&used[i]!==type)note('alias '+name,desc);used[i]=type;
      if(!tex){out.missing[name]=(out.missing[name]||0)+1;continue;}
      if(!!compare!==type.includes('SHADOW'))note('compare '+name,desc);
      if(type.includes('SHADOW')&&![g.DEPTH_COMPONENT16,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT32F,g.DEPTH24_STENCIL8,g.DEPTH32F_STENCIL8].includes(fmt))note('depth '+name,desc);
      if(attached.has(tex))note('feedback '+name,desc);
    }
    g.activeTexture(unit);
    let top=-1,instances=0;
    for(const [start,count,type,n] of parts){
      if(!count||!n)continue;
      instances=Math.max(instances,n);
      if(!type){top=Math.max(top,start+count-1);continue;}
      const a=buffers.get(g.getParameter(g.ELEMENT_ARRAY_BUFFER_BINDING))?.data,C=type===g.UNSIGNED_INT?Uint32Array:type===g.UNSIGNED_SHORT?Uint16Array:Uint8Array;
      if(!a||start%C.BYTES_PER_ELEMENT||start+count*C.BYTES_PER_ELEMENT>a.length){note('index',{...desc,start,count,type,n,size:a?.length});continue;}
      const ids=new C(a.buffer,start,count),restart=2**(8*C.BYTES_PER_ELEMENT)-1;
      for(let j=0;j<count;j++)if(ids[j]!==restart&&ids[j]>top)top=ids[j];
    }
    for(let i=0;i<g.getParameter(g.MAX_VERTEX_ATTRIBS);i++){
      const v=k=>g.getVertexAttrib(i,g['VERTEX_ATTRIB_ARRAY_'+k]);if(!v('ENABLED'))continue;
      const b=buffers.get(v('BUFFER_BINDING')),d=v('DIVISOR'),t=v('TYPE'),width=v('SIZE')*([g.BYTE,g.UNSIGNED_BYTE].includes(t)?1:[g.SHORT,g.UNSIGNED_SHORT,g.HALF_FLOAT].includes(t)?2:4);
      const last=d?Math.floor((instances-1)/d):top,need=g.getVertexAttribOffset(i,g.VERTEX_ATTRIB_ARRAY_POINTER)+last*(v('STRIDE')||width)+width;
      if(!b||last>=0&&need>b.n)note('attribute',{...desc,i,d,last,need,size:b?.n});
      out.attributes++;if(d)out.instanced++;
      if(!!v('INTEGER')!==ints.has(i) || ints.has(i) && ints.get(i)!==[g.UNSIGNED_BYTE,g.UNSIGNED_SHORT,g.UNSIGNED_INT].includes(t))note('integer',{...desc,i,t});
    }
    error(g,'inspector',desc);const result=run();error(g,'after',desc);return result;
  }
  for(const k of ['drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced'])wrap(P,k,(g,raw,a)=>draw(g,k,()=>raw.apply(g,a),[k.includes('Elements')?[a[3],a[1],a[2],a[4]??1]:[a[1],a[2],0,a[3]??1]]));
  wrap(P,'getExtension',(g,raw,a)=>{
    const ext=raw.apply(g,a);
    if(ext?.multiDrawElementsWEBGL&&!extensions.has(ext)){
      extensions.add(ext);
      for(const k of ['multiDrawElementsWEBGL','multiDrawArraysWEBGL'])wrap(ext,k,(o,f,b)=>draw(g,k,()=>f.apply(o,b),Array.from({length:b.at(-1)},(_,j)=>k.includes('Elements')?[b[4][j+b[5]],b[1][j+b[2]],b[3],1]:[b[1][j+b[2]],b[3][j+b[4]],0,1])));
    }
    return ext;
  });
}
process.env.VR_OFFLINE='1';mkdirSync('../shots',{recursive:true});
const g=await launch({init:audit,params:'debug&fresh&q=ultra&noloop&mode=free',w:400,h:572,touch:true});
try{
  // 不带参数跑全部，也能单独复核一家和随后的回街。
  const names=process.argv.slice(2),all=['street',...BANKS,'escape','return'];
  for(const name of names.length?names:all){
    if(!all.includes(name))throw Error('没有这个场景 '+name);
    const result=await g.page.evaluate(async name=>{
      const V=__vr,E=V.engine,I=E.renderer.info;window.audit.name=name;
      const {BENCH}=await import('/src/data/tune/bench.js');
      let route;E.checking=true;
      if(name==='escape')route=await (await import('/src/ui/benchPlay.js')).driver(V);
      else if(name==='return')await V.go('street',{mode:'free'});
      else if(name!=='street')await V.start({...BENCH.job,place:name});
      const S=V.cur,frames=[];
      for(let i=0;i<(name==="central"||name==="escape"?11:8);i++){
        if(i===8)E.freezeShadow={};if(i===10)E.freezeShadow=null;
        if(i===2)V.fast(1);route?.walk();V.step(1/60);I.autoReset=false;I.reset();
        E.render(S.scene,S.camera,1/60);I.autoReset=true;
        frames.push([I.render.calls,I.render.triangles,!!E.pad.borrowed]);
      }
      return {name,frames,programs:I.programs.length,fast:E.fastPath,notes:E.safety.notes,n:window.audit.draws[name],issues:window.audit.issues};
    },name);
    console.log(result);if(!result.fast || result.notes?.length)process.exitCode=1;
    if(['central','escape','return'].includes(name))await g.shot('../shots/audit-'+name+'.png');
  }
  const out=await g.page.evaluate(()=>window.audit);console.log(JSON.stringify(out),g.errors.slice(0,6));
  if(!names.length && (!out.borrow || !out.depth || !out.instanced) || Object.keys(out.missing).length||Object.keys(out.issues).length||g.errors.length)process.exitCode=1;
} finally {await g.close();}
