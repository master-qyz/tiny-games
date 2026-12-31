// 先打单文件包。--check --places=corner 每家跑两轮空壳，一轮计时、一轮逐项记首次使用。
// 真画用 smooth-wait.mjs 分开量四次，--wait=前缀 读这四份。同机对照 --base=前缀，按键 --tapes=目录。
// 第一次在 tools/smooth-tape.mjs --out=../shots 录按键，再跑 tools/smooth-wait.mjs。换包后要重测真画。
// 平时复查单家用 tools/smooth.mjs --check --places=corner --tapes=../shots。缺记录、版本不同或慢帧变多都会报错。
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {report,merge} from './smooth-log.mjs';
import {prepare,depart} from './smooth-wait.mjs';
import {host,cli} from './drive.mjs';
const a=cli(),prefix=a.out||'../shots/smooth',dir=a.tapes||dirname(prefix),places=a.places||'corner,savings,central',files=[];
mkdirSync(dirname(prefix),{recursive:true});process.env.VR_OFFLINE='1';
if(!a.tapes)execFileSync(process.execPath,['tools/smooth-tape.mjs','--out='+dir,'--places='+places],{stdio:'inherit'});
const shell=readFileSync('tools/smooth-shell.js','utf8'),hook=readFileSync('tools/smooth-hook.js','utf8');
const level=Number(a.level||0),h=await host({dist:a.dist||true});
async function play({place,tape,detail}){
  const v=__vr,e=v.engine,R=e.renderer,info=R.info,H=window.__smooth,now=()=>performance.now(),marks={},seen=new Set(),frames=[];
  const {keys,dt,road}=tape;
  let done=false;const home=v.finishEscape.bind(v);
  v.finishHeist=v.finishEscape=()=>{done=true;};
  H?.track();
  const change=async(k,fn)=>{
    H?.begin(k,0,-1);const t=now(),r=await fn();marks[k]=now()-t;
    if(!e.fastPath||e.level!==testLevel)throw Error('画法或档位不符 '+e.level+' '+e.safety.reason);
    return r;
  };
  const args=await change('depart',()=>driveOut(tape,false));
  await change('enter',()=>v.startRun(...args));
  const S=v.cur,run=S.run,emit=k=>{if(!seen.has(k)){seen.add(k);if(H)H.f.events.push(k);}};
  for(const k of ['room:open','loaded','alarm','wave','leave'])S.bus.on(k,()=>emit(k));
  H?.timed(S.grid,'_buildNav','nav');H?.timed(S.grid,'distField','field');
  const idle={move:{x:0,y:0}},ch=new MessageChannel(),next=()=>new Promise(ok=>{ch.port1.onmessage=ok;ch.port2.postMessage(0);});
  const stop=async(scene,inputs,n)=>{
    const s=v.cur;done=false;info.autoReset=false;
    if(!detail)await throttle(4);
    for(let i=0;i<n&&!done;i++){
      // 一项任务只走一步。计时轮不在绘制入口拼字符串、查显卡或抓栈。
      await next();
      const t=+(i*dt).toFixed(3),f=detail?H.begin(scene,t,i):{scene,t,step:i};
      f.phase=s.phase;f.level=e.level;v.input.bot=inputs[i]||idle;
      if(!detail)performance.mark('smooth-frame-'+frames.length);
      const at=f.at=now();v.step(dt);const u=now();info.reset();e.render(s.scene,s.camera,dt);const end=now();
      f.update=u-at;f.render=end-u;f.ms=end-at;f.calls=info.render.calls;f.tri=info.render.triangles;
      if(scene==='bank'){
        if(s.show.done?.bang)emit('破门');if(s.player.bag.length)emit('扫钞');
        if(s.guards.list.some(g=>g.wave>0))emit('增援');
        for(const m of s.mods.list)if(m.id==='kit/wok'&&m.n.pots)emit('开锅');else if(m.id==='kit/hammer'&&m.n.swings)emit('落锤');
        if(s.phase==='play')emit('开搬');
      }
      if(detail){f.scissor=+R.getScissorTest();f.shadow=+R.shadowMap.enabled;f.worker=+!!v._prep;}
      if(!e.fastPath)throw Error('意外回退 '+e.safety.reason);
      frames.push(f);
    }
    await next();if(!detail)await throttle(1);v.input.bot=null;info.autoReset=true;
  };
  await stop('bank',keys,keys.length+10);
  const summary={how:run.how,alarm:run.alarmBy,cargo:run.cargo.length,busted:run.busted,events:[...seen],done};
  if(run.cargo.length&&!run.busted&&done&&(place==='corner'||keys.length*dt<60)){
    await change('highway',()=>v.go('escape',{run}));
    await stop('road',road,place==='corner'?Math.ceil(60/dt):Math.ceil(60/dt)-keys.length);
    if(place==='corner'){await change('home',()=>home(run));await stop('street',[],Math.ceil(60/dt));}
  }
  ch.port1.close();ch.port2.close();
  window.recorded={build:e.safety.build,dt,device:[innerWidth,innerHeight,devicePixelRatio,matchMedia('(pointer: coarse)').matches,v.audio.ctx.state],marks,summary,frames,pipes:H?.pipes,shaders:H?.shaders,end:now()};
}
async function replay(place,tape,detail){
  const g=await h.open({params:'debug&fresh&mode=free&intro=1&q=auto',w:1180,h:820,scale:2,touch:true,init:'window.testLevel='+level+';'+shell+(detail?'window.__detail=true;'+hook:'')});
  try{
    const p=g.page,c=await g.ctx.newCDPSession(p),send=(k,v)=>c.send(k,v);
    await p.evaluate(prepare,place);await p.evaluate('window.driveOut='+depart.toString());await p.waitForTimeout(1200);
    let thread;const tasks=[],stamps=[];
    if(!detail){
      await p.exposeFunction('throttle',rate=>send('Emulation.setCPUThrottlingRate',{rate}));
      c.on('Tracing.dataCollected',({value})=>{for(const {name,ts,dur,tdur,tid,pid,ph} of value){
        if(name.startsWith('smooth-frame-')){stamps[+name.slice(13)]=ts;thread=pid+'/'+tid;}
        if(ph==='X'&&(name==='RunTask'||name.endsWith('::RunTask')))tasks.push([pid+'/'+tid,ts,dur,tdur]);
      }});
      await send('Tracing.start',{categories:'-*,toplevel,blink.user_timing',transferMode:'ReportEvents'});
    }
    await p.evaluate(play,{place,tape,detail});
    if(!detail){
      const end=new Promise(ok=>c.once('Tracing.tracingComplete',ok));await send('Tracing.end');await end;
      await send('Emulation.setCPUThrottlingRate',{rate:1});
    }
    const r=JSON.parse(await p.evaluate(()=>JSON.stringify(recorded)));r.errors=g.errors;
    if(!detail){
      if(!thread||stamps.length!==r.frames.length)throw Error('缺时间线标记');
      // 每步独占一项任务。用同一条浏览器时间线上的帧号认领，避免 performance.now 的取整误差。
      const list=tasks.filter(q=>q[0]===thread).sort((a,b)=>a[1]-b[1]);let i=0;
      for(const [j,f] of r.frames.entries()){
        const mid=stamps[j];
        while(i<list.length&&list[i][1]+list[i][2]<=mid)i++;
        const a=list[i];if(a&&a[1]<=mid){f.task=a[2]/1000;if(a[3]!=null)f.cpu=a[3]/1000;i++;}
      }
    }
    return r;
  }finally{await g.close();}
}
try{
  for(const place of places.split(',')){
    const file=prefix+'-'+place,tape=JSON.parse(readFileSync(dir+'/'+place+'-keys.json')),start=Date.now();
    const r=await replay(place,tape,false);console.log('计时轮',place,r.summary,(Date.now()-start)/1000);
    const detail=await replay(place,tape,true);
    if(r.build!==detail.build||JSON.stringify(r.summary)!==JSON.stringify(detail.summary)||r.frames.length!==detail.frames.length)throw Error('两轮回放不一致');
    r.frames=r.frames.map((f,i)=>{
      const d=detail.frames[i];if(d.scene!==f.scene||d.step!==f.step||d.level!==f.level)throw Error('帧没有对齐');
      return {...d,...f};
    });
    r.errors.push(...detail.errors);r.pipes=detail.pipes;r.shaders=detail.shaders;r.stride=1;r.long=[];r.afterTrace=true;r.level=level;
    r.tape=tape;r.wait=a.wait||'../shots/final';r.elapsed=(Date.now()-start)/1000;
    writeFileSync(file+'.json',JSON.stringify(r));files.push(file);
    console.log('两轮合计秒',r.elapsed);
    if(report(file,r,place,a.base&&a.base+'-'+place+'.json').length&&a.check)process.exitCode=1;
  }
}finally{await h.close();}
merge(prefix,files);
