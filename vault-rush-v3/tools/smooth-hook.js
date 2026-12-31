// 比 three 先装。只记 API 传进来的状态，不能用 getParameter 反查，反查自己就会堵住主线程。
(() => {
  const P=WebGL2RenderingContext.prototype, now=()=>performance.now(), frames=[], pipes=[], shaders=[], seen=new Map();
  let f={}, v, fb, rb, unit=0, pr=0, prog=0, tag='', dirty=true, pipe=0, current;
  const H=window.__smooth={frames,pipes,shaders,begin(scene,t,step){f={scene,t,step,at:now(),draws:[],events:[],fresh:[],tri:0};frames.push(f);return f;},get f(){return f;}};
  const add=(k,n=1)=>{f[k]=(f[k]||0)+n;}, peak=(k,n)=>{f[k]=Math.max(f[k]||0,n);};
  const hook=(p,k,fn)=>{const o=p[k];p[k]=function(...a){fn(a);return o.apply(this,a);};};
  const timed=(p,k,label=k)=>{const o=p[k];p[k]=function(...a){const t=now();try{return o.apply(this,a);}finally{add(label);add(label+'Ms',now()-t);}};};
  H.timed=timed;
  const d=Object.defineProperty;
  Object.defineProperty=function(o,k,a){
    if(k==='id'){if(o.isBufferGeometry){add('geo');if(f.step>=0&&f.geo===1)f.source=new Error().stack.replaceAll(location.href,'').slice(0,600);}else if(o.isMaterial)add('mat');else if(o.isTexture)add('tex');}
    return d(o,k,a);
  };
  d(Object.prototype,'isRenderTarget',{configurable:true,set(x){d(this,'isRenderTarget',{writable:true,enumerable:true,configurable:true,value:x});if(x)add('rt');}});
  for(const k of ['fillText','strokeText'])timed(CanvasRenderingContext2D.prototype,k,'text');
  // 线程里合成的声响只记返回哪一帧、多少字节，不能把排队时间计作主线程的合成时间。
  if(window.__detail&&window.Worker){
    const tracked=new WeakSet(), send=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(...a){
      if(!tracked.has(this)){
        tracked.add(this);this.addEventListener('message',({data})=>{
          if(!Array.isArray(data)||data.length!==4)return;
          const out=data[3];add('workerAudio');add('workerAudioB',Array.isArray(out)?out.reduce((n,x)=>n+(x.data?.byteLength||0),0):out?.byteLength||0);
        });
      }
      return send.apply(this,a);
    };
  }
  // 只在查资源的一轮找同步读布局的位置。读了不一定会排版，耗时和对象一起记。
  for(const [p,k] of [[Element.prototype,'getBoundingClientRect'],...['offsetWidth','offsetHeight','offsetTop','offsetLeft'].map(k=>[HTMLElement.prototype,k]),...['scrollHeight','scrollWidth','clientWidth','clientHeight'].map(k=>[Element.prototype,k])]){
    const desc=Object.getOwnPropertyDescriptor(p,k),name=desc.get?'get':'value',fn=desc[name];
    desc[name]=function(){const t=now(),v=fn.call(this),ms=now()-t;add('reads');add('readMs',ms);if(ms>(f.readMax||0)){f.readMax=ms;f.readNode=k+' '+this.className;}return v;};d(p,k,desc);
  }
  timed(BaseAudioContext.prototype,'createBuffer','pcm');
  for(const k of ['compileShader','linkProgram','getUniformLocation','createVertexArray'])timed(P,k);
  hook(P,'createVertexArray',()=>{if(f.step>=0)(f.vao||=[]).push(tag);});
  const query=P.getProgramParameter;
  P.getProgramParameter=function(p,k){if(k!==this.LINK_STATUS)return query.call(this,p,k);const t=now(),r=query.call(this,p,k);add('status');add('statusMs',now()-t);return r;};
  const uploaded=new WeakSet(),used=new Set(),buffers={};
  const first=(o,k,b)=>{if(!o||uploaded.has(o))return;uploaded.add(o);add(k);add(k+'B',b);if(f.step>=0)(f.first||=[]).push([k,b,tag]);};
  hook(P,'bindBuffer',([t,b])=>{buffers[t]=b;});
  const meta=new WeakMap(), bindings=[], programs=new WeakMap(), code=new WeakMap(), src=new Map();
  const get=x=>{if(!meta.has(x))meta.set(x,{});return meta.get(x);};
  hook(P,'shaderSource',([s,str])=>{if(!src.has(str))src.set(str,src.size+1);code.set(s,[src.get(str),str.match(/#define SHADER_NAME (\S+)/)?.[1]]);});
  hook(P,'attachShader',([p,s])=>{if(!programs.has(p)){programs.set(p,++pr);shaders[pr]=[];}shaders[programs.get(p)].push(code.get(s));});
  hook(P,'useProgram',([p])=>{prog=programs.get(p);dirty=true;});
  hook(P,'activeTexture',([i])=>{unit=i-33984;});
  const tex=t=>bindings[unit]?.[t>=34069&&t<=34074?34067:t];
  hook(P,'bindTexture',([t,x])=>{(bindings[unit]||={})[t]=x;});
  hook(P,'texStorage2D',([t,,fmt])=>{get(tex(t)).fmt=fmt;dirty=true;});
  hook(P,'bindRenderbuffer',([,r])=>{rb=r;});
  hook(P,'renderbufferStorage',([,fmt])=>{Object.assign(get(rb),{fmt,n:1});dirty=true;});
  hook(P,'renderbufferStorageMultisample',([,n,fmt])=>{Object.assign(get(rb),{fmt,n});dirty=true;});
  hook(P,'bindFramebuffer',([t,b])=>{if(t!==36008){fb=b;dirty=true;}});
  for(const k of ['framebufferTexture2D','framebufferRenderbuffer'])hook(P,k,([t,i,,x])=>{if(t!==36008&&fb){if(x)get(fb)[i]=get(x);else delete get(fb)[i];dirty=true;}});
  for(const k of ['texImage2D','texSubImage2D'])hook(P,k,a=>{
    const sub=k==='texSubImage2D', short=a.length<9, i=short?sub?4:3:6, data=a[i+2],fmt=a[i],type=a[i+1];
    if(!sub){get(tex(a[0])).fmt=a[2];dirty=true;} if(data==null)return;
    const w=short?data.width:a[sub?4:3],h=short?data.height:a[sub?5:4], channels=({6403:1,6406:1,6407:3,6408:4,33319:2,36244:1,36249:4})[fmt]||4;
    const b=w*h*channels*({5126:4,5125:4,5124:4,5131:2,5123:2,5122:2}[type]||1);
    first(tex(a[0]),'newTex',b);add('bytes',b);add(k);add(k+'B',b);peak('texMax',b);if(b>65536)(f.big||=[]).push([k,w,h,b,tag]);
  });
  for(const k of ['bufferData','bufferSubData'])hook(P,k,a=>{
    const x=a[k==='bufferData'?1:2], b=typeof x==='number'?x:(a[4]||x.length-a[3])*x.BYTES_PER_ELEMENT||x.byteLength;
    if(typeof x!=='number'){add('bytes',b);if(a[0]!==35345)first(buffers[a[0]],'newBuf',b);}add(k);add(k+'B',b);peak('bufMax',b);if(b>32768&&f.step>=0)(f.big||=[]).push([k,b,tag]);
  });
  const base={}, state={blend:0,depth:0,cull:0,bf:'1,0,1,0',eq:'32774,32774',test:513,write:true,front:2305,side:1029};let vao=base;
  hook(P,'bindVertexArray',([x])=>{vao=x?get(x):base;dirty=true;});
  for(const k of ['vertexAttribPointer','vertexAttribIPointer','vertexAttribDivisor','enableVertexAttribArray','disableVertexAttribArray'])hook(P,k,([i,...a])=>{
    const slot=vao[i]||={};if(k.includes('Pointer'))slot.a=k+a;else if(k.endsWith('Divisor'))slot.d=a[0];else slot.on=k.startsWith('enable');dirty=true;
  });
  for(const k of ['enable','disable'])hook(P,k,([i])=>{const n=({3042:'blend',2929:'depth',2884:'cull'})[i];if(n){state[n]=+(k==='enable');dirty=true;}});
  for(const [k,id] of Object.entries({depthFunc:'test',depthMask:'write',frontFace:'front',cullFace:'side',blendFunc:'bf',blendFuncSeparate:'bf',blendEquation:'eq',blendEquationSeparate:'eq'}))hook(P,k,a=>{
    state[id]=String(k==='blendEquation'||k==='blendFunc'?[...a,...a]:a);dirty=true;
  });
  function draw(mode,n) {
    if(!n)return;
    if(!used.has(prog)){used.add(prog);add('program');}
    if(dirty||current!==mode){
      current=mode;dirty=false;
      const s=state,layout=Object.keys(vao).filter(i=>vao[i].on).map(i=>i+'='+vao[i].a+'/'+(vao[i].d||0)).join(' ');
      const dest=fb?Object.entries(get(fb)).map(([i,a])=>i+'='+a.fmt+'x'+(a.n||1)).join(','):'screen RGBA8x1';
      const key=[prog,dest,s.blend?s.bf+' '+s.eq:'off',s.depth?s.test+' '+s.write:'off',s.cull?s.side+' '+s.front:'off',mode,layout].join('|');
      pipe=seen.get(key);if(pipe===undefined){seen.set(key,pipe=pipes.length);pipes.push({key,tag,first:frames.length-1});f.fresh?.push(pipe);}
    }
    if(f.draws){const tri=mode===4?Math.floor(n/3):0; f.draws.push([pipe,tri,tag]);f.tri+=tri;}
  }
  for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])hook(P,k,a=>draw(a[0],a[k.includes('Elements')?1:2]*(k.endsWith('Instanced')?a.at(-1):1)));
  const ext=P.getExtension, installed=new WeakSet();P.getExtension=function(k){
    const x=ext.call(this,k);
    if(x&&k==='WEBGL_multi_draw'&&!installed.has(x)){
      installed.add(x);for(const name of ['multiDrawElementsWEBGL','multiDrawArraysWEBGL'])hook(x,name,a=>{const i=name.includes('Elements')?1:3;let n=0;for(let j=0;j<a.at(-1);j++)n+=a[i][a[i+1]+j];draw(a[0],n);});
    }return x;
  };
  H.track=()=>{
    const v=__vr,E=v.engine,R=E.renderer, direct=R.renderBufferDirect;
    R.renderBufferDirect=function(cam,scene,g,m,o,...a){
      const l=o.userData.prime?.[0]||o.name||o.parent?.name||o.type;
      tag=l+'/'+(m.name||m.type)+'#'+g.id;try{return direct.call(this,cam,scene,g,m,o,...a);}finally{tag='';}
    };
    timed(v.audio,'_warmOne','synth');
    const render=E.render; E.render=function(...a){const t=now();try{return render.apply(this,a);}finally{add('render',now()-t);}};
  };
})();
