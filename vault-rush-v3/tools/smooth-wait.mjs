// 真画单独量。计时从老街的出发处理函数开始。走完整的上车动画，银行和公路用同一盘按键快进到下次换场。
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {cli,host} from './drive.mjs';
function clock(){
  let v,part,at,out;
  const now=()=>performance.now(), tick=k=>{const t=now();if(out)out[part]=(out[part]||0)+t-at;at=t;part=k;};
  const wrap=(obj,k,label)=>{
    const fn=obj[k];if(!fn)return;
    obj[k]=function(...args){
      const old=part;tick(label);
      try{const p=fn.apply(this,args);if(p?.finally)return p.finally(()=>tick(old));tick(old);return p;}
      catch(e){tick(old);throw e;}
    };
  };
  const prop=(o,k,act)=>{let x=o[k];Object.defineProperty(o,k,{configurable:true,get:()=>x,set:y=>{x=y;if(y)act(y);}});};
  prop(window,'__vr',g=>{
    v=g;v.frame=()=>{};v.ui.instant=false;const e=v.engine;e.renderer.debug.checkShaderErrors=false;
    wrap(e,'warm','compile');wrap(e,'_verify','verify');wrap(e,'probe','probe');
    const seen=new WeakSet();
    prop(v,'cur',s=>{
      if(seen.has(s))return;seen.add(s);wrap(s,'enter','build');wrap(s,'prime','prime');
      prop(s,'batch',b=>wrap(b,'build','batch'));
    });
  });
  // 只记分批主动让出的间隔。编译轮询和量帧围栏仍计在各自的阶段。
  const wait=(resolve,t)=>()=>{if(out&&part!=='probe'){const d=now()-t;out.wait=(out.wait||0)+d;out[part]=(out[part]||0)-d;out.pauses=(out.pauses||0)+1;}resolve();};
  const timer=setTimeout;
  window.setTimeout=(f,ms,...a)=>timer(ms===0&&typeof f==='function'&&!f.name&&String(f).includes('[native code]')?wait(f,now()):f,ms,...a);
  if(window.scheduler){const post=scheduler.postTask.bind(scheduler);scheduler.postTask=(f,...a)=>post(!f.name&&String(f).includes('[native code]')?wait(f,now()):f,...a);}
  window.segment=async fn=>{
    const start=now();at=start;part='other';out={};await fn();tick('');const r=out;out=null;
    return {...r,total:at-start,level:v.engine.level,fast:v.engine.fastPath,reason:v.engine.safety.reason};
  };
}
export async function prepare(place){
  const v=__vr;v.input.use('touch');v.audio.unlock();await v.audio.ctx.resume();v.state.d.seed=13;v.again=async()=>false;
  v.ui.closeAll();v.cur.close(true);v.cur.cam.home();v.prefetch('heist',place);
}
export async function depart({opt,dt},real=true){
  const v=__vr, street=v.cur, start=v.startRun,at=performance.now();let args;
  v.startRun=(...a)=>{args=a;};
  try{
    const p=street.depart(...(opt?v._force(opt):[null]));
    while(!args){
      if(real)await new Promise(requestAnimationFrame);else await Promise.resolve();
      v.step(dt);v.engine.render(street.scene,street.camera,dt);
      if(performance.now()-at>120000)throw Error('上车超时');
    }
    await p;
  }finally{v.startRun=start;}
  return args;
}
export async function measure(h,a,place,tape,rate,photo){
  const g=await h.open({params:'debug&fresh&mode=free&intro=1&q=auto',w:1180,h:820,scale:2,touch:true,init:clock});
  const p=g.page,c=await g.ctx.newCDPSession(p);
  try{
    await c.send('Emulation.setCPUThrottlingRate',{rate});await p.evaluate(prepare,place);await p.waitForTimeout(1200);
    await p.evaluate('window.driveOut='+depart.toString());
    const r=await p.evaluate(async({tape,place,photo,rate})=>{
      const v=__vr,e=v.engine,home=v.finishEscape.bind(v),result={},pics={};let args,done;
      v.finishHeist=v.finishEscape=()=>{done=true;};
      const change=async(k,fn)=>{result[k]=await segment(fn);console.log('换场',k,JSON.stringify(result[k]));};
      await change('depart',async()=>{args=await driveOut(tape);});
      await change('enter',()=>v.startRun(...args));
      const run=v.cur.run,step=async(list,isBank)=>{
        done=false;
        for(let i=0;i<list.length&&!done;i++){
          v.input.bot=list[i];v.step(tape.dt);
          const key=photo&&(isBank?({55:'close',66:'door',190:'hall'})[i]:i===25?'road':'');
          if(key){e.render(v.cur.scene,v.cur.camera,tape.dt);pics[key]=e.canvas.toDataURL();}
          if(i%80===79)await new Promise(ok=>setTimeout(ok,0));
        }
        v.input.bot=null;
      };
      if(place==='corner'||place==='savings'){
        await step(tape.keys,true);
        if(!done||!run.cargo.length||run.busted)throw Error('没能上路');
        result.cargo=run.cargo.length;
        await change('highway',()=>v.go('escape',{run}));
        if(place==='corner'){await step(tape.road.slice(0,Math.ceil(60/tape.dt)),false);await change('home',()=>home(run));}
      }
      return {place,rate,result,pics,build:e.safety.build};
    },{tape,place,photo,rate});
    for(const [k,v] of Object.entries(r.pics))writeFileSync(a.out+'-'+k+'.png',Buffer.from(v.split(',')[1],'base64'));
    delete r.pics;r.errors=g.errors;return r;
  }finally{await g.close();}
}
import {isMain} from './drive.mjs';
if(isMain(import.meta.url)){
  const a=cli();process.env.VR_OFFLINE='1';a.out||='../shots/final';mkdirSync('../shots',{recursive:true});
  const h=await host({dist:a.dist||true});
  try{
    for(const [i,rate] of (a.rates||'1,1,1,4').split(',').map(Number).entries())for(const place of (a.places||'corner,savings,central').split(',')){
      const tape=JSON.parse(readFileSync((a.tapes||'../shots')+'/'+place+'-keys.json')),r=await measure(h,a,place,tape,rate,a.shot&&place==='corner'&&!i);
      console.log(JSON.stringify(r));writeFileSync(a.out+'-'+place+'-'+(i+(+a.offset||0))+'.json',JSON.stringify(r,null,2));if(r.errors.length)process.exitCode=1;
    }
  }finally{await h.close();}
}
