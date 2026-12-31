// 连打、驻留和后台恢复。node tools/soak.mjs [--n=12] [--only=laps|bank|road] [--rate=4] [--stride=15] [--out=../shots/soak.json]
// 软件显卡下按游戏秒快进，逻辑每秒 hz 步，抽画一帧的间隔是 stride 秒。--stride=0 每步都画。切场景另记，不拿转场时间除以游戏秒。
// --ledger 另记几何和贴图从哪里建的，抓堆栈有额外开销，别用这轮的耗时和正常轮比。--check 超线时返回非零。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { host, loadBots, cli } from './drive.mjs';
const a=cli(), file=a.out || '../shots/soak.json', want=k=>!a.only || a.only.split(',').includes(k), opts={hz:+a.hz||30,stride:+(a.stride??15),rate:+a.rate||1,short:!!a.short};
const init=['tools/gl-hook.js','src/core/gpuBytes.js','tools/soak-hook.js'].map(f=>readFileSync(f,'utf8').replace('export function','function')).join('\n')+(a.ledger?(await import('./geo-trace.mjs')).init:'');
const places=(a.places||'savings,central,reserve,casino,corner,jewel,museum,mint,mansion,central,reserve,casino').split(',');
const rows=[], moves=[], result={opts,rows,moves}; mkdirSync(dirname(file),{recursive:true});
const dump=()=>writeFileSync(file,JSON.stringify(result,null,2)), ms=x=>+x.toFixed(3);
const H=await host();
try {
  const g=await H.open({w:1180,h:820,scale:2,touch:true,params:'debug&mode=free&fresh&noloop&q='+(a.q||'auto')+(a.cold?'&norender':''),init});
  const p=g.page,c=await g.ctx.newCDPSession(p), send=(k,v)=>c.send(k,v);
  await send('Performance.enable'); await send('HeapProfiler.enable'); await send('Emulation.setCPUThrottlingRate',{rate:opts.rate});
  await loadBots(p,['bank','road','casino','mint','mansion','port']);
  result.device=await p.evaluate(async opt=>{
    const V=__vr,E=V.engine,A=V.audio,I=E.renderer.info;
    V.again=async()=>false; E.frozen=true; E.renderer.debug.checkShaderErrors=false; A.unlock(); await A.ctx.resume();
    V.state.d.seed=13; V.state.d.cash=2500000; V.state.d.stat.runs=V.state.d.stat.wins=2; V.state.d.story.ch=6; V.state.d.seen.escape=1; V.state.touch(); V.state.save();
    const {canBuy}=await import('/src/game/eco.js'), {Bot}=await import('/tools/bots/bank.js');
    const cost={}; window.__cost=()=>{const o={...cost};for(const k in cost)delete cost[k];return o;};
    for(const k of ['touch','save','stringify']){
      const obj=k==='stringify'?JSON:V.state, f=obj[k]; obj[k]=function(...args){
        if(k==='stringify'&&args[0]?.app!=='vault-rush-3')return f.apply(this,args);
        const t=performance.now(),r=f.apply(this,args),q=cost[k]||={n:0,ms:0,max:0};const d=performance.now()-t;
        q.n++;q.ms+=d;q.max=Math.max(q.max,d);if(k==='stringify')q.bytes=new TextEncoder().encode(r).length;return r;
      };
    }
    let body, drivers, bot, finished;
    const past=[]; window.__pastScenes=()=>past.filter(r=>r.ref.deref()).map(r=>r.name);
    const later=()=>new Promise(r=>setTimeout(r,0));
    window.__enterSoak=async({kind,place})=>{
      const S=V.cur; V.ui.closeAll(); V.input.bot=null; bot=body=drivers=null;
      if(kind==='escape'||kind==='ticket'||(kind==='road'&&V.name==='heist'))past.push({name:V.name+'-'+V.state.d.stat.runs,ref:new WeakRef(S.scene)});
      if(kind==='street'){S.close(true);S.cam.home();}
      if(kind==='heist'||kind==='bank')await V.debug.start({place,seed:5,gear:'fair',ch:6,first:false,tier:1,relic:null});
      if(kind==='road')await V.go('escape',{run:V.fakeRun(place,{seed:5,gear:'fair',ch:6,stars:1})});
      if(kind==='escape')await V.finishHeist(S.run);
      if(kind==='ticket'){await V.finishEscape(S.run); if(V.name!=='street')throw Error('没回街'); V.cur.runner.skipAll(); await later(); if(!V.cur.ticket)V.cur._ticket(V.cur.snap); if(!V.cur.ticket)throw Error('没出小票');}
      if(kind==='shop'){
        S._settled({page:'gear'}); S.runner.skipAll(); await later(); V.ui.closeAll();
        const d=V.state.d, key=Object.keys(d.gear).sort((x,y)=>d.gear[x]-d.gear[y]).map(id=>'gear:'+id).find(k=>canBuy(d,k).ok);
        if(!key||!S.buy(key).ok)throw Error('没买到装备'); return key;
      }
      const T=V.cur;
      if(kind==='heist'||kind==='escape'||kind==='road'){
        finished=false; const bank=T.run.place.kind==='bank'&&kind==='heist';
        if(bank)bot=new Bot(T,{skill:'good'}); else {
          body=new __bots.Body(T,{skill:'good',road:'good',leave:'auto',seed:5});
          const names=kind==='heist'?[place,...(['mint','port'].includes(place)?['bank']:['_home'])]:['road'];
          drivers=names.map(n=>({...__bots.drivers.get(n),name:n,mem:{}})).filter(d=>d.when(T)).sort((a,b)=>b.order-a.order);
        }
      }
    };
    window.__segment=async({kind,sec,part})=>{
      const S=V.cur,dt=1/opt.hz,cycle=kind==='heist'||kind==='escape',key=kind==='heist'?'finishHeist':'finishEscape',done=V[key];
      if(cycle)V[key]=()=>{finished=true;};
      let calls=0,tri=0,ren=0,n=0,r=0,u=0,y=performance.now(); const reset=I.autoReset;I.autoReset=false;
      const draw=()=>{I.reset();const t=performance.now(); E.render(S.scene,S.camera,dt); ren+=performance.now()-t;r++;calls+=I.render.calls;tri+=I.render.triangles;};
      try {
        // 让整段逻辑在浏览器的回调里跑，CDP 的 ScriptDuration 不计入 evaluate 的异步续体。
        await new Promise((resolve,reject)=>{
          function batch(){
            try {
              y=performance.now();
              while(n<sec*opt.hz && !(cycle && finished)){
                if(kind==='bank'){
                  if(S.run.busted||S.phase==='done'||S.phase==='leaving')throw Error('银行驻留中途结束');
                  S.time=400; S.player.inv=1; const t=part*30+n*dt;
                  V.input.bot={move:{x:Math.sin(t*Math.PI),y:Math.cos(t*Math.PI)},run:true};
                } else if(kind==='road'){
                  const v=S.van; v.hp=v.maxHp; S.police.bust=0; if(v.s>S.plan.total*.55)v.s=S.plan.total*.25;
                  V.input.bot=body.step(dt,drivers); if(S.over)throw Error('驻留中途结束 '+S.loseKind);
                } else if(cycle){
                  if(opt.short && S.run.cargo.length && kind==='heist'){if(bot)bot.o.leave=999;else {body.o.leave=999;if(body.bank)body.bank.o.leave=999;}}
                  V.input.bot=bot?bot.step(dt):body.step(dt,drivers);
                }
                const t=performance.now();V.step(dt);u+=performance.now()-t;n++;
                if(!opt.stride||(n-Math.round(Math.min(sec,opt.stride,5)*opt.hz))%Math.round(opt.stride*opt.hz)===0)draw();
                if(performance.now()-y>45){setTimeout(batch,0);return;}
              }
              if(!r)draw(); resolve();
            } catch(e){reject(e);}
          }
          setTimeout(batch,0);
        });
        await later();
        if(cycle&&!finished)throw Error(kind+' 没结束 '+S.phase);
        if(kind==='heist'&&(!S.run.cargo.length||S.run.busted))throw Error('没能装车离开 '+S.run.place.id);
        return {seconds:n*dt,n,frames:r,update:u/n,render:ren/r,calls:calls/r,tri:tri/r,level:E.level,cargo:S.run?.cargo?.length,escaped:S.run?.escaped,runs:V.state.d.stat.runs};
      }finally{I.autoReset=reset;V[key]=done;V.input.bot=null;}
    };
    return [innerWidth,innerHeight,devicePixelRatio,matchMedia('(pointer: coarse)').matches,A.ctx.state,E.quality,E.pw,E.ph];
  },opts);
  console.log(result.device); if(!result.device[3]||result.device[4]!=='running')throw Error('设备或音频没就绪');
  const read=async()=>Object.fromEntries((await send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  let gc=0;
  c.on('Tracing.dataCollected',e=>{for(const x of e.value)if((x.name==='MinorGC'||x.name==='MajorGC')&&(x.ph==='X'||x.ph==='B'))gc++;});
  async function segment(lap,place,kind,sec,part=0) {
    const arg={lap,place,kind,sec,part}, tag={lap,place,kind,part};
    if(!part){
      const t=Date.now(),buy=await p.evaluate(o=>__enterSoak(o),arg);
      moves.push({...tag,wall:Date.now()-t,buy,...await p.evaluate(()=>({cost:__cost(),tasks:__counts().tasks}))});dump();
    }
    await send('Tracing.start',{categories:'devtools.timeline',transferMode:'ReportEvents'});
    await send('HeapProfiler.startSampling',{samplingInterval:65536,includeObjectsCollectedByMajorGC:true,includeObjectsCollectedByMinorGC:true});
    gc=0;const b=await read(),v=await p.evaluate(o=>__segment(o),arg),d=await read();
    const end=new Promise(ok=>c.once('Tracing.tracingComplete',ok));await send('Tracing.end');await end;
    const {profile}=await send('HeapProfiler.stopSampling'); let bytes=0; (function visit(q){bytes+=q.selfSize;q.children.forEach(visit);})(profile.head);
    for(let j=0;j<2;j++)await send('HeapProfiler.collectGarbage');
    const m=await read(),data=await p.evaluate(()=>({...__counts(),ledger:globalThis.__ledger?.(),oldScenes:__pastScenes(),cost:__cost()}));
    const row={...tag,...v,...data,allocated:ms(bytes/1048576),gc,allocSec:ms(bytes/1048576/v.seconds),gcSec:ms(gc/v.seconds),heap:ms(m.JSHeapUsedSize/1048576),nodes:m.Nodes,listeners:m.JSEventListeners};
    for(const k of ['ScriptDuration','LayoutDuration','RecalcStyleDuration','TaskDuration'])row[k]=ms(1000*(d[k]-b[k])/v.seconds);
    rows.push(row);dump();console.log(lap,place,kind,part,ms(v.seconds),ms(row.update),ms(row.render),row.TaskDuration,row.heap,row.audioMB,row.vao);
    if(g.errors.length)throw Error(g.errors[0]);
  }
  if(want('laps'))for(let lap=1;lap<=+(a.n||12);lap++){
    const place=places[(lap-1)%places.length]; for(const [kind,sec] of [['street',2],['heist',260],['escape',180],['ticket',3],['shop',2]])await segment(lap,place,kind,sec);
  }
  for(const [kind,parts] of [['bank',10],['road',6]])if(want(kind))for(let i=0;i<parts;i++)await segment(0,'central',kind,30,i);
  if(!a.skipAway){
    if(a.only==='away')await p.evaluate(()=>__enterSoak({kind:'road',place:'central'}));
    await p.evaluate(()=>{window.__events=[];for(const k of ['visibilitychange','freeze','resume','pageshow','pagehide']) (k.startsWith('page')?window:document).addEventListener(k,()=>__events.push([k,document.hidden,__vr.paused,__vr.audio.ctx.state]));});
    await send('Page.enable');
    await send('Page.setWebLifecycleState',{state:'frozen'});await p.waitForTimeout(500);await send('Page.setWebLifecycleState',{state:'active'});await p.bringToFront();await p.waitForTimeout(250);
    result.away=await p.evaluate(async()=>{const V=__vr,paused=V.paused,audioBefore=V.audio.ctx.state;await V.pause(false);if(audioBefore!=='running')V.audio.unlock();const t=V.cur.t;V.step(1/30);return {events:__events,paused,hidden:document.hidden,audioBefore,audio:V.audio.ctx.state,scene:V.name,advanced:V.cur.t>t,calls:__frame(1).calls};});
    console.log('后台恢复',result.away);
    // 部分无头浏览器接受冻结指令却不发可见性事件。单列一个事件测试，不能拿它冒充系统真冻结。
    if(!result.away.events.length && result.away.scene!=='street'){
      result.visibility=await p.evaluate(async()=>{
        const V=__vr,S=V.cur,T=V.audio.ctx,t=S.t,wait=()=>new Promise(ok=>setTimeout(ok,500));
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        try {
          document.dispatchEvent(new Event('visibilitychange',{bubbles:true}));await wait();V.step(1/30);
          const paused=V.paused,stopped=S.t===t,silent=T.state;
          delete document.hidden;document.dispatchEvent(new Event('visibilitychange',{bubbles:true}));await wait();
          const ready=T.state,manual=V.paused;await V.pause(false);V.step(1/30);
          return {paused,stopped,silent,ready,manual,advanced:S.t>t,events:__events,calls:__frame(1).calls};
        }finally{delete document.hidden;}
      });
      console.log('模拟可见性',result.visibility);const v=result.visibility;
      if(!v.paused||!v.stopped||!v.manual||v.silent!=='suspended'||v.ready!=='running'||!v.advanced||!v.calls)process.exitCode=1;
    }
    if(g.errors.length)throw Error(g.errors[0]);
  }
  result.over={};
  for(const kind of new Set(rows.map(r=>r.kind))){
    const list=rows.filter(r=>r.kind===kind),stay=!list[0].lap;
    if(!stay&&list.length<12)continue;
    const mean=(l,k)=>l.reduce((s,r)=>s+r[k],0)/l.length,first=stay?list.slice(0,1):list.slice(1,4),last=list.slice(stay?-1:-3),bad={};
    for(const k of Object.keys(list[0]))if(typeof list[0][k]==='number'&&!['lap','part','runs','cargo','link','level','n','seconds','frames'].includes(k)){
      const x=mean(first,k),y=mean(last,k);if(y>x*(k==='heap'?1.1:1.03))bad[k]=[ms(x),ms(y)];
    }
    result.over[kind]=bad;console.log(kind,bad);
  }
  dump();if(a.check&&Object.values(result.over).some(o=>Object.keys(o).length))process.exitCode=1;
}finally{await H.close();}
