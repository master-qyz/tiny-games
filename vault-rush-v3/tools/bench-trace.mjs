// 空壳显卡保留程序编译、反射和查询。只测主线程和网页，不能拿这里的帧率判断真机像素余量。
// --live --quality=ultra --rate=1 跑体检实玩，记录两段网页开销
// --order=ABCDEFGHIJK 复跑旧版对照，--silent 不解锁音频，--play=120 真玩，--sheet 拍体检单，--levels 检查升降档。一次一页。
import {launch,cli} from './drive.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
const a=cli(),dir='../shots/',tag=a.out||'trace',path=dir+tag;
mkdirSync(dir,{recursive:true});process.env.VR_OFFLINE='1';
function shell(){
  const gl=WebGL2RenderingContext.prototype,empty=()=>{},ext=new WeakSet();
  let bytes=0,tex=0,index=0,links=0;
  for(const k of Object.getOwnPropertyNames(gl)){
    const f=Object.getOwnPropertyDescriptor(gl,k).value;if(typeof f!=='function'||k==='constructor')continue;
    if(k==='getExtension')gl[k]=function(name){
      const e=f.call(this,name);if(e?.multiDrawElementsWEBGL&&!ext.has(e)){ext.add(e);e.multiDrawElementsWEBGL=e.multiDrawArraysWEBGL=empty;}return e;
    };
    else if(k==='linkProgram')gl[k]=function(p){links++;f.call(this,p);};
    else if(k==='readPixels')gl[k]=(...args)=>args.at(-1)?.fill?.(120);
    else if(/^buffer(Sub)?Data$/.test(k))gl[k]=function(target,data,src,offset,length){
      const ar=k==='bufferData'?data:src;if(!ar?.byteLength)return;
      const size=k==='bufferSubData'&&length?length*ar.BYTES_PER_ELEMENT:ar.byteLength;
      bytes+=size;if(target===this.ELEMENT_ARRAY_BUFFER)index+=size;
    };
    else if(/^tex(Sub)?Image/.test(k))gl[k]=function(...args){
      const data=args.find(x=>x?.byteLength||x?.width);
      if(k==='texSubImage2D' && args.length>=9 && data?.BYTES_PER_ELEMENT && args[6]===this.RGBA)tex+=args[4]*args[5]*4*data.BYTES_PER_ELEMENT;
      else tex+=data?.byteLength||data?.width*data?.height*4||0;
    };
    else if(!/^(create|get|is|check|compile|attach|shader|bindAttribLocation)/.test(k))gl[k]=empty;
  }
  window.gpuSample=()=>{const r={bytes,tex,index,links};bytes=tex=index=links=0;return r;};
  Object.defineProperty(navigator,'clipboard',{value:{writeText(t){window.copied=t;}}});
}
const g=await launch({params:(a.quality?'fresh&q='+a.quality+'&':'fresh&pad=1&q=auto&')+(a.sheet?'bench':'debug&mode=free&noloop'+(a.play||a.live?'&intro=1':'')),init:shell,touch:true,scale:2,w:834,h:1194,lang:a.lang||'zh'});
const p=g.page,c=await g.ctx.newCDPSession(p),send=(k,v)=>c.send(k,v),events=[],names=/^(?:Paint|Decode Image|ImageDecodeTask|DecodeImage|Layout|UpdateLayoutTree|PrePaint|CompositeLayers|Layerize|Commit|TimerFire|FireIdleCallback|MinorGC|MajorGC|TimeStamp|FunctionCall|EventDispatch|RasterTask|FireAnimationFrame|RunMicrotasks)$/;
c.on('Tracing.dataCollected',({value})=>{for(const e of value)if(names.test(e.name)&& (e.dur||e.args?.data?.message==='vr'))events.push([e.ts,e.tid,e.name,e.dur,e.args?.data?.functionName||e.args?.data?.type||e.args?.data?.timerId]);});
function install(){
  const V=__vr,E=V.engine,R=E.renderer,I=R.info,A=V.audio;
  let f,mode='entry',dom={};
  const data=window.framesLog=[];
  new MutationObserver(list=>{for(const {target:o} of list){const k=o.id||o.className?.baseVal||o.className||o.parentElement?.className||o.tagName;dom[k]=(dom[k]||0)+1;}}).observe(document.body,{subtree:true,attributes:true,childList:true,characterData:true});
  window.setMode=k=>mode=k;
  window.startFrame=(stamp)=>{
    if(f){f.dom=dom;f.gap=stamp-f.stamp;Object.assign(f,gpuSample());f.out=f.gap-f.cpu;}
    dom={};console.timeStamp('vr');
    const S=V.cur;
    f={stamp,mode,t:performance.now(),cpu:0,phase:S.phase,time:S.t,clock:S.time,guards:S.guards?.list.length,alarm:S.alarm,cargo:S.run?.cargo?.length,rooms:S.run?.rooms?.opened,drilled:S.run?.rooms?.drilled,level:E.level,fast:E.fastPath,pump:0,sound:0};
    if(/^[NQ]./.test(mode))Object.assign(f,{hidden:V.ui.root.hidden,mute:!A.set.sfx&&!A.set.music,frozen:!!E.freezeShadow,scale:E.flex?.s,x:S.player?.pos.x??S.van.x,z:S.player?.pos.z??S.van.s,over:S.over});
    f.borrowed=E.pad?.borrowed;data.push(f);
  };
  const finish=()=>{f.cpu=performance.now()-f.t;f.calls=I.render.calls;f.tris=I.render.triangles;f.prog=I.programs.length;f.geo=I.memory.geometries;f.textures=I.memory.textures;};
  for(const k of ['_pump','update','play']){
    const fn=A[k];A[k]=function(...args){const t=performance.now();try{return fn.apply(this,args);}finally{if(f)f[k==='_pump'?'pump':'sound']+=performance.now()-t;}};
  }
  for(const [obj,key] of [[V,'step'],[E,'render'],[R,'clear']]){
    const fn=obj[key];obj[key]=function(...args){
      if(!f)return fn.apply(this,args);
      const t=performance.now(),v=fn.apply(this,args);f[key]=performance.now()-t;finish();return v;
    };
  }
  window.runBot=async(seconds)=>{
    const {Bot}=await import('/tools/bots/bank.js');await V.start({place:'central',seed:5,gear:'fair',ch:4,tier:1,first:false});
    const S=V.cur,bot=new Bot(S,{over:90,leave:0,take:0});E.frozen=true;
    let first=0,prev=0;mode='play';
    await new Promise(ok=>requestAnimationFrame(function tick(t){
      first ||= t;startFrame(t);if(S.phase==='play'&&S.t-S._t0>=seconds||t-first>seconds*2100||V.cur!==S||S.phase==='done')return ok();
      const dt=prev?Math.min(.05,(t-prev)/1000):1/60;prev=t;
      if(S.phase==='play')V.input.bot=bot.step(dt);
      V.step(dt);I.autoReset=false;I.reset();E.render(S.scene,S.camera,dt);I.autoReset=true;requestAnimationFrame(tick);
    }));
  };
  E.frozen=true;
}
function join(rows){
  events.sort((a,b)=>a[0]-b[0]);const marks=events.filter(e=>e[2]==='TimeStamp'),thread=marks[0]?.[1];
  console.log('帧/标记',rows.length,marks.length);
  let i=-1;
  for(const [t,tid,k,d,name] of events){
    if(k==='TimeStamp'){i++;continue;}
    const r=rows[i];if(!r||tid!==thread&&k!=='RasterTask')continue;
    const key=k==='EventDispatch'?name:k;
    if(k==='FunctionCall')continue;
    r[key]=(r[key]||0)+d/1000;
  }
  writeFileSync(path+'.json',JSON.stringify(rows));writeFileSync(path+'-events.json',JSON.stringify(events));
}
try{
  if(a.levels){
    const data=await p.evaluate(async()=>{
      const V=__vr,E=V.engine,I=E.renderer.info,out=[];
      for(const name of ['street','heist']){
        if(name==='heist')await V.start({place:'central',seed:5,gear:'fair',ch:4,tier:1,first:false});
        const S=V.cur;I.autoReset=false;
        for(const l of [5,6,7,5]){
          gpuSample();E._level(l);V.step(1/60);I.reset();E.shadowAge=Infinity;E.render(S.scene,S.camera,1/60);
          const b=E.post.mips[0][0];
          out.push({name:V.name,level:E.level,fast:E.fastPath,pixels:E.pw*E.ph,shadow:E.shadowMapSize,bloom:[b.width,b.height].join('x'),tris:I.render.triangles,draws:I.render.calls,links:gpuSample().links});
        }
        I.autoReset=true;
      }
      return out;
    });
    console.table(data);writeFileSync(path+'.json',JSON.stringify(data));
  }else if(!a.sheet){
    const order=a.order||'ABCDEFGHIJK';console.log('开始',order,a.play);
    await p.route('**/src/ui/bench.js*',async route=>{
      const res=await route.fetch(),s=await res.text();
      const body=s.replace('function frame(game,mode,ms,route) {','function frame(game,mode,ms,route) {'+(a.live?'setMode(mode);':'')+'startFrame(performance.now());');
      await route.fulfill({response:res,body});
    });
    await p.evaluate(install);
    if(!a.silent)await p.evaluate(()=>__vr.audio.unlock());
    if(a.css)await p.addStyleTag({content:a.css});
    await send('Emulation.setCPUThrottlingRate',{rate:+a.rate||4});
    await send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,v8,disabled-by-default-devtools.timeline.frame',transferMode:'ReportEvents'});
    if(a.live){
      await p.evaluate(()=>{__vr.engine.frozen=false;__vr.checkup();});
      await p.waitForFunction(()=>document.querySelector('.bench-result')||!__vr.bench,null,{timeout:210000});
      if(!await p.locator('.bench-result').count())throw Error('没有体检单');
      await p.waitForTimeout(550);await p.screenshot({path:path+'-sheet.png',scale:'css'});
      await p.locator('.bench-result .btn').first().click();
      writeFileSync(path+'.txt',await p.evaluate(()=>copied));
    }else if(a.play)await p.evaluate(n=>runBot(n),+a.play);
    else {
      const rows=await p.evaluate(async order=>{
        const V=__vr, {measure,borrow}=await import('/src/ui/bench.js'),{BENCH}=await import('/src/data/tune/bench.js');
        V.bench=true;borrow(V);
        const r=await measure(V,{progress:i=>setMode(order[i-1]),hide(){},show(){}},performance.now(),{...BENCH,order});
        return r.rows;
      },order);
      writeFileSync(path+'-rows.json',JSON.stringify(rows));console.table(rows.map(({mode,n,fps,slow,update,submit,calls,tris})=>[mode,n,...[fps,slow,update,submit,calls,tris].map(x=>+x.toFixed(2))]));
    }
  }else await p.evaluate(()=>__vr.audio.unlock());
  if(a.sheet)await p.waitForFunction(()=>document.querySelector('.bench-result')||!__vr.bench,null,{timeout:180000});
  if(!a.sheet&&!a.levels){
    const done=new Promise(ok=>c.once('Tracing.tracingComplete',ok));await send('Tracing.end');await done;
    await send('Emulation.setCPUThrottlingRate',{rate:1});join(await p.evaluate(()=>framesLog));
  }
  if(a.sheet){
    if(!await p.locator('.bench-result').count())throw Error('没有体检单');console.log(await p.locator('.bench-result').innerText());await p.locator('.bench-result .btn').first().click();
    writeFileSync(path+'.txt',await p.evaluate(()=>copied));
    for(const [width,height] of [[834,1194],[1194,834],[390,664],[750,342],[320,568]]){
      await p.setViewportSize({width,height});await p.waitForTimeout(550);
      console.log(width,await p.locator('.bench-result').evaluate(el=>[el.offsetHeight,el.scrollHeight,el.clientWidth,el.scrollWidth,el.querySelector('.bench-sheet').scrollHeight]));
      await p.screenshot({path:path+'-'+width+'.png',scale:'css'});
    }
  }
}finally{console.log(g.errors.slice(0,5));await g.close();}
