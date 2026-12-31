// 先用 vite build --minify false --outDir dist-before 打单文件包，保留采样里的函数名。
// VR_OFFLINE=1 node tools/pad-frame.mjs --dist=dist-before --out=base [--shot]。图和数字分轮跑。
// 同一个场景固定种子与步长。先走真实 GL（只拦绘制）再在驱动入口换空函数。CPU 计时和采样、逐项计数不混用。
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {setup} from './pad-scene.mjs';
import {host,cli} from './drive.mjs';
const arg=cli(),dir='../shots',tag=arg.out||'final',dist=arg.dist||'dist',list=(arg.list||'street,corner,central,alarm,road').split(',');
mkdirSync(dir,{recursive:true});process.env.VR_OFFLINE='1';
const source=readFileSync(dist+'/index.html','utf8').split('\n'),sections=[];let section='';
for(const l of source){if(l.startsWith('// src/')||l.startsWith('// node_modules/'))section=l.slice(3);sections.push(section);}
const driver=readFileSync('tools/bots/bank.js','utf8').replace(/^import .*$/m,'const register=()=>{};').replace('export class Bot','globalThis.PadBot=class Bot');
function init(){
  let seed=17; Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
  const gl=WebGL2RenderingContext.prototype, names=new WeakMap(),fns={},base={},empty=()=>{},draw=/^draw(Arrays|Elements|Range)/;
  const inc=(o,k)=>o[k]=(o[k]||0)+1;
  let mode='count',meter,view=[0,0],target=null,prev,part,latest;
  function countDraw(){
    if(prev!==target){part=view.join('x');prev=target;meter.px+=view[0]*view[1];meter.passes.push(part);}
    inc(meter.draws,latest||part);
  }
  const extensions=new WeakSet();
  function extend(ext){
    if(!ext||!ext.multiDrawElementsWEBGL||extensions.has(ext))return;
    extensions.add(ext);
    for(const key of ['multiDrawElementsWEBGL','multiDrawArraysWEBGL']){
      const f=ext[key];ext[key]=function(){if(mode==='real')return f.apply(ext,arguments);if(meter){inc(meter.gl,key);countDraw();}};
    }
  }
  for(const k of Object.getOwnPropertyNames(gl)){
    const f=Object.getOwnPropertyDescriptor(gl,k).value;if(typeof f!=='function'||k==='constructor')continue;
    base[k]=f;
    fns[k]=function(){
      if(mode==='real')return f.apply(this,arguments);
      if(mode==='count'){
        if(k==='viewport')view=[arguments[2],arguments[3]];
        if(k==='bindFramebuffer'&&arguments[0]!==this.READ_FRAMEBUFFER)target=arguments[1];
      }
      if(meter){
        inc(meter.gl,k);
        if(k.startsWith('uniform'))inc(meter.uniform,names.get(arguments[0])||'?');
        if(k==='blitFramebuffer')meter.resolve.push([arguments[2],arguments[3],arguments[8]]);
        if(draw.test(k))countDraw();
      }
      if(!/^(create|get|is|check|compile|attach|link|shader|bindAttribLocation)/.test(k))return;
      const v=f.apply(this,arguments);if(k==='getExtension')extend(v);if(k==='getUniformLocation'&&v)names.set(v,arguments[1]);return v;
    };
  }
  // 保留着色器反射、对象创建和查询，让新出现的材质照常取得完整 uniform 表。
  window.glMode=m=>{mode=m;for(const k in fns)gl[k]=m==='real'?base[k]:m==='count'||/^(create|get|is|check|compile|attach|link|shader|bindAttribLocation)/.test(k)?fns[k]:empty;};
  glMode(location.search.includes('photo=1')?'real':'count');
  window.beginCount=()=>{
    const r=__vr.engine.renderer,d=r.renderBufferDirect;
    r.renderBufferDirect=function(c,s,g,m,o,b){latest=(o.name||o.parent?.name||o.type)+'/'+(m.name||m.type)+'/'+m.id;return d.call(this,c,s,g,m,o,b);};
    const obs=new MutationObserver(()=>{});obs.observe(document.body,{subtree:true,attributes:true,attributeFilter:['style']});
    const reads={},undo=[],stacks={};
    for(const [proto,key] of [[Element.prototype,'getBoundingClientRect'],...['offsetWidth','offsetHeight','offsetTop','offsetLeft'].map(k=>[HTMLElement.prototype,k]),...['clientHeight','clientWidth','scrollHeight','scrollWidth'].map(k=>[Element.prototype,k])]){
      const desc=Object.getOwnPropertyDescriptor(proto,key),a=desc.get?'get':'value';
      Object.defineProperty(proto,key,{...desc,[a]:function(){const k=key+' '+this.className;inc(reads,k);stacks[k] ||= new Error().stack;return desc[a].call(this);}});
      undo.push(()=>Object.defineProperty(proto,key,desc));
    }
    const style={},start=()=>{prev=false;meter={gl:{},uniform:{},draws:{},px:0,passes:[],resolve:[]};},stop=()=>{
      const q=meter;meter=null;const rows=obs.takeRecords();for(const {target:e} of rows)inc(style,String(e.className?.baseVal||e.className||e.tagName));q.styles=rows.length;q.elements=new Set(rows.map(x=>x.target)).size;return q;
    };
    return {start,stop,done(){obs.disconnect();r.renderBufferDirect=d;undo.forEach(f=>f());return {style,reads,stacks};}};
  };
  window.layers=()=>{
    const a=[];
    for(const el of document.body.querySelectorAll('*')){
      if(el.tagName==='CANVAS'||!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
      const r=el.getBoundingClientRect();if(r.width<innerWidth*.95||r.height<innerHeight*.95)continue;
      for(const pseudo of ['', '::before','::after']){
        const s=getComputedStyle(el,pseudo);if(pseudo&&(s.content==='none'||s.display==='none'||parseFloat(s.width)<innerWidth*.95||parseFloat(s.height)<innerHeight*.95))continue;
        const fx=['backgroundImage','mixBlendMode','filter','backdropFilter','willChange'].map(k=>[k,s[k]]).filter(([,v])=>v&&!['none','normal','auto'].includes(v));
        if(fx.length)a.push([el.className||el.id,pseudo,s.opacity,...fx.map(([k,v])=>k+' '+v.slice(0,140))]);
      }
    }return a;
  };
}
function rank(profile){
  const nodes=new Map(profile.nodes.map(q=>[q.id,q])),cat={},by={};
  for(const q of profile.nodes)for(const i of q.children||[])nodes.get(i).up=q;
  for(const id of profile.samples){
    const node=nodes.get(id),f=node.callFrame;let group='',phase='';
    for(let q=node;q;q=q.up){
      const {functionName:k,lineNumber:line}=q.callFrame,s=sections[line]||'';
      if(k==='updateGame'||k==='renderGame'){phase=k==='updateGame'?'update':'render';break;}
      if(!group){
        if(/(hud|floats|touch|flipClock|keys|tutorial|goalbar)\.js/i.test(s))group='dom';
        else if(/^(animate|computeBoneTexture|applyBoneTransform)$/.test(k)||/(characters|bones)\.js/.test(s)||k==='update'&&/boneMatrices/.test(source.slice(line,line+9).join('')))group='bones';
        else if(/^(upload|setValue.*|setProgram|refresh.*Uniforms|setTexture.*|[A-Za-z]+Uniform)$/.test(k))group='uniform';
        else if(/^(projectObject|sort|painterSortStable|reversePainterSortStable|updateMatrixWorld|updateWorldMatrix|intersectsObject|select|sync|cull|renderObjectShadow)$/.test(k))group='tree';
      }
    }
    if(!phase)continue;
    const label=(f.functionName||'匿名')+'@'+(f.lineNumber+1);
    by[label]=(by[label]||0)+1;const key=group||phase;cat[key]=(cat[key]||0)+1;
  }
  return {cat,top:Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,20)};
}
const H=await host({dist}),rows=[];
try{
  // 手动档用档名，电脑加 pc- 前缀。--portrait 量 834×1194 @2，--cost 只变一项，--raw 存整幅画布。
  for(const key of (arg.levels||'0,3,5').split(',')){
    const l=isNaN(+key)?key:+key,pc=key.startsWith('pc-')||l<0,q=l<0?'high':isNaN(l)?key.replace('pc-',''):'auto';
    const g=await H.open({params:'debug&fresh&q='+q+(arg.pad==null?'':'&pad='+arg.pad)+'&noloop&norender&mode=free&photo='+Number(!!arg.shot),w:arg.portrait?834:1180,h:arg.portrait?1194:820,scale:2,touch:!pc,init});
    const p=g.page,c=await g.ctx.newCDPSession(p),send=(k,v)=>c.send(k,v);
    if(arg.shot)await p.addStyleTag({content:'.wipe,#boot{display:none!important} *{transition:none!important}'});
    await p.evaluate('(()=>{'+driver+'\n})()');
    await send('Performance.enable');await send('Profiler.enable');await send('Profiler.setSamplingInterval',{interval:250});
    for(const id of list){
      if(!arg.shot)await p.evaluate(()=>glMode('count'));
      const r=await p.evaluate(setup,{id,l,shot:!!arg.shot,pc,raw:!!arg.raw,still:!!arg.still});
      if(arg.cost){
        const results=await p.evaluate(()=>{
          const E=__vr.engine,S=__vr.cur,P=E.post,I=E.renderer.info,base=E.cfg,rows=[];
          if(E.auto){E.scale=2;E.resize(true);}
          const measure=(name,change={},depth=true)=>{
            const cfg=E.cfg={...base,...change};P.setup(cfg,true,E.fastPath);P.size(E.pw,E.ph);P.rt.resolveDepthBuffer=depth;
            const draw=()=>{I.reset();E.render(S.scene,S.camera,0);};
            draw();draw();const w=beginCount();w.start();draw();const f=w.stop();w.done();
            rows.push({name,fast:E.fastPath,rgba:P.rt.texture.isRenderTargetTexture&&P.rt.texture.format===1023,msaa:cfg.msaa,rt:E.memory.rt,rb:E.memory.rb,gl:Object.values(f.gl).reduce((a,b)=>a+b,0),draws:I.render.calls,tri:I.render.triangles,px:f.px,passes:f.passes,resolve:f.resolve});
          };
          if(E.auto){measure('单采样');measure('四倍含深度',{msaa:4});measure('四倍只解颜色',{msaa:4},false);}
          else{measure('全开');for(const k of ['ao','dof','reflect','bloom','rays'])measure('关'+k,{[k]:0});}
          return rows;
        });rows.push({id,l,results});console.log(id,l,results);writeFileSync(dir+'/'+tag+'.json',JSON.stringify(rows));continue;
      }
      if(arg.raw){writeFileSync(dir+'/'+tag+'-'+id+'-'+key+'.png',Buffer.from(r.raw.split(',')[1],'base64'));delete r.raw;console.log(r,g.errors);continue;}
      if(arg.shot){
        if(r.raw){writeFileSync(dir+'/'+tag+'-pc.png',Buffer.from(r.raw.split(',')[1],'base64'));delete r.raw;}
        await p.evaluate(()=>{for(const a of document.getAnimations())if(a.effect?.getTiming().iterations!==Infinity)a.finish();});
        await p.screenshot({path:dir+'/'+tag+'-'+id+'-'+l+'.png',timeout:120000,scale:'css'}); console.log(r,g.errors);continue;
      }
      if(arg.diagnose){
        console.log(id,l,await p.evaluate(async()=>{
          const S=__vr.cur,R=__vr.engine.renderer,d=R.renderBufferDirect,out={},roots=[];
          for(const c of S.scene.children){let total=0,on=0,bones=0;c.traverse(o=>{total++;if(o.isBone)bones++;});c.traverseVisible(()=>on++);
            roots.push([Object.keys(S).find(k=>S[k]?.root===c||S[k]?.group===c)||c.name||c.type,total,on,bones]);}
          R.renderBufferDirect=function(cam,s,g,m,o,b){
            const f=m.customProgramCacheKey;m.customProgramCacheKey=function(){const key=f.call(this),k=[key.slice(0,25),m.id,o.type,!!o.instanceColor].join('/');out[k]=(out[k]||0)+1;return key;};
            try{return d.call(this,cam,s,g,m,o,b);}finally{m.customProgramCacheKey=f;}
          };
          await framesForTest(12,'warm');R.renderBufferDirect=d;
          return {out,roots:roots.sort((a,b)=>b[1]-a[1]).slice(0,8),nodes:roots.reduce((a,q)=>[a[0]+q[1],a[1]+q[2],a[2]+q[3]],[0,0,0])};
        }));continue;
      }
      r.layers=await p.evaluate(()=>layers());
      const layout=async()=>(await send('Performance.getMetrics')).metrics.find(x=>x.name==='LayoutCount').value;
      const before=await layout();
      Object.assign(r,await p.evaluate(()=>framesForTest(48,'count')));r.layouts=(await layout())-before;
      if(arg.pixels){rows.push(r);writeFileSync(dir+'/'+tag+'.json',JSON.stringify(rows));continue;}
      await p.evaluate(()=>glMode('noop'));await send('Emulation.setCPUThrottlingRate',{rate:4});
      await p.evaluate(()=>framesForTest(36,'warm'));
      r.times=(await p.evaluate(()=>framesForTest(120,'time'))).times;
      await send('Profiler.start');await p.evaluate(()=>framesForTest(72,'profile'));const {profile}=await send('Profiler.stop');Object.assign(r,rank(profile));
      await send('Emulation.setCPUThrottlingRate',{rate:1});await p.evaluate(()=>{glMode('count');__vr.engine.renderer.resetState();});
      const times=r.times.map(a=>a[2]).sort((a,b)=>a-b);
      console.log(id,l,r.size,r.guards,r.roof,r.tier,times[59].toFixed(2),times[113].toFixed(2),r.count[0].gl,r.reads,r.style,r.layers,r.cat,r.top.slice(0,5),g.errors.slice(0,2));
      rows.push(r);writeFileSync(dir+'/'+tag+'.json',JSON.stringify(rows));
    }
    if(g.errors.length){console.log(g.errors.slice(0,5));process.exitCode=1;}await g.close();
  }
}finally{await H.close();}
