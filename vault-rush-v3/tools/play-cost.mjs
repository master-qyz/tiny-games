// 手选极致，跟体检搬同一摞钱。--ui 只测网页，--walk 逐帧等软件显卡，其余固定四个角度。
import {writeFileSync,readFileSync} from 'node:fs';
import {launch,cli} from './drive.mjs';
import {fresh} from '../src/game/fresh.js';
import {BENCH} from '../src/data/tune/bench.js';
import {courier} from '../src/ui/benchPlay.js';
const a=cli(),path='../shots/'+a.out,n=+(a.n||1200),ui=a.ui;
const shell=readFileSync('tools/bench-trace.mjs','utf8').split('function shell(){')[1].split('const g=await launch')[0];
const g=await launch({dist:a.dist||'dist',w:ui?834:+(a.w||400),h:ui?1194:+(a.h||270),touch:true,scale:+(a.scale||2),params:'debug&fresh&q=ultra&mode=free&norender&noloop&intro=1',
  init:'{let s=17;Math.random=()=>((s=s*16807%2147483647)/2147483647);'+(ui?shell.slice(0,shell.lastIndexOf('}')):'')+'}'}),p=g.page;
async function begin({job,state,ui,cold}){
  const V=__vr,E=V.engine,I=E.renderer.info;E.frozen=true;I.autoReset=false;V.ui.instant=true;V.ui.closeAll();V.input.use('touch');V.state.load(state);V.bench=true;
  await V.start(job);const S=V.cur;
  if(!ui && !cold)await S.prime();
  while(S.phase==='intro')V.step(1/60);
  const C=courier(S),gl=E.renderer.getContext(),px=new Uint8Array(4);
  const step=window.advance=()=>{C.walk();V.step(1/60);};
  const draw=window.draw=()=>{I.reset();const t=performance.now();E.render(S.scene,S.camera,1/60);if(!ui)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return +(performance.now()-t).toFixed(2);};
  E.trauma=0;Object.assign(E.kick,E.hold);draw();draw();draw();
  await document.fonts.ready;
  console.log(S.phase,S.show.full);
}
async function trace(){
  const c=await g.ctx.newCDPSession(p),ev=[],examples={},layers=[];
  let frame=-1;
  await c.send('Runtime.enable');await c.send('Runtime.addBinding',{name:'indexFrame'});
  c.on('Runtime.bindingCalled',e=>{if(e.name==='indexFrame')frame=+e.payload;});
  const clips=[],ids={};
  c.on('LayerTree.layerPainted',({layerId,clip})=>clips.push({frame,layerId,...clip}));
  c.on('LayerTree.layerTreeDidChange',({layers:l})=>{
    if(!l)return;
    layers.push([frame,l.filter(q=>q.drawsContent).length]);
    for(const q of l)ids[q.layerId]=[q.width,q.height];
  });
  await c.send('LayerTree.enable');
  c.on('Tracing.dataCollected',({value})=>{for(const e of value){
    if(/(Raster|TileTask|Playback|Paint$|PicturePile|Invalidation|LayerTreeHostImpl::Calculate)/.test(e.name)&&!examples[e.name])examples[e.name]=e;
    if(e.name==='LayoutInvalidationTracking')ev.push({name:e.name,ts:e.ts,node:e.args.data.nodeName,reason:e.args.data.reason});
    if(['Layout','Paint','RasterTask','RasterBufferImpl::Playback','RasterSource::PlaybackToCanvas','TimeStamp','Layerize','PaintInvalidationTracking'].includes(e.name))ev.push(e);
  }});
  await c.send('Tracing.start',{categories:'blink.user_timing,devtools.timeline,cc,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.invalidationTracking',transferMode:'ReportEvents'});
  const rows=await p.evaluate(async n=>{
    const V=__vr,S=V.cur,rows=[],ob=new MutationObserver(()=>{});ob.observe(document.body,{subtree:true,attributes:true,characterData:true,childList:true});
    for(let i=0;i<=n;i++){
      await new Promise(requestAnimationFrame);indexFrame(String(i));console.timeStamp('vr');if(i===n)break;
      advance();draw();const dom={};
      for(const {target:t} of ob.takeRecords()){const k=t.id||t.className?.baseVal||t.className||t.parentElement?.className||t.tagName;dom[k]=(dom[k]||0)+1;}
      const E=V.engine,I=E.renderer.info.render;
      rows.push({i,dom,bag:S.player.bag.length,cash:S.run.count.cash||0,pose:S.scene.userData.pose,borrowed:!!E.pad.borrowed,tri:I.triangles,calls:I.calls});
    }
    ob.disconnect();return rows;
  },n);
  const done=new Promise(ok=>c.once('Tracing.tracingComplete',ok));await c.send('Tracing.end');await done;
  writeFileSync(path+'-events.json',JSON.stringify({ev,layers,examples,clips,ids}));writeFileSync(path+'.json',JSON.stringify(rows));console.log(rows.at(-1),layers.length,Object.keys(examples));
}
function walk({from,n,alarm,pair,windows}){
  const V=__vr,E=V.engine,S=V.cur,I=E.renderer.info,r=E.renderer,G=r.getContext(),out=[],obs=new MutationObserver(()=>{});obs.observe(V.ui.root,{attributes:true,characterData:true,childList:true,subtree:true});
  E.flex.s=.8;let f={},last='',ranges=new Map();
  for(const k of ['bufferData','bufferSubData','texImage2D','texSubImage2D','texImage3D','texSubImage3D']){
    const fn=G[k];G[k]=function(...args){
      const d=args.find(x=>x?.byteLength||x?.width),tex=k.startsWith('tex');
      f[tex?'textures':'buffers']++;f[tex?'tex':'buf']+=(!tex&&args[4]?args[4]*d?.BYTES_PER_ELEMENT:d?.byteLength||d?.width*d?.height*4)||0;
      return fn.apply(this,args);
    };
  }
  const clear=r.clear;r.clear=function(...args){if(r.getRenderTarget()?.depthTexture?.compareFunction!=null)f.shadow++;return clear.apply(this,args);};
  const rend=r.renderBufferDirect;r.renderBufferDirect=function(c,s,g,...args){const b=g.drawRange,k=b.start+'/'+b.count;if(ranges.has(g)&&ranges.get(g)!==k)f.range++;ranges.set(g,k);return rend.call(this,c,s,g,...args);};
  for(let i=0;i<from+n;i++){
    // 走动中也能交叉复核：两拍旧、两拍新，保证每边都有一次骨骼更新。
    if(pair){E.fixedView=i%4<2;E.family=E.fixedView?'plain':'heist';}
    f={i,old:!!E.fixedView,tex:0,buf:0,textures:0,buffers:0,range:0,shadow:0};
    if(i===alarm){S.time=.01;S.ring('clock');}if(i>=alarm)S.player.inv=1;
    advance();if(i<from-3 || windows && !windows.some(([a,b])=>i>=a-4 && i<b))continue;
    f.ms=draw();const m=E.pad.data,crop=[m[35],m[239],m[243]].join('/');
    const dom=new Set();for(const {target:o} of obs.takeRecords())dom.add(o.id||o.className?.baseVal||o.className||o.parentElement?.className||o.tagName);
    Object.assign(f,{x:S.player.pos.x,z:S.player.pos.z,changed:crop!==last,crop,mirror:!!S.scene.rear?.quad?.visible,alarm:S.alarm,red:E.post.edge.y,guards:S.guards.list.length,particles:S.fx.n,bag:S.player.bag.length,cash:S.run.count.cash||0,floats:V.ui.fx.childElementCount,dom:[...dom],tri:I.render.triangles,calls:I.render.calls});
    f.pose=S.scene.userData.pose;f.borrowed=!!E.pad.borrowed;f.light=S.light.red.intensity;
    last=crop;if(i>=from && (!windows || windows.some(([a,b])=>i>=a && i<b)))out.push(f);
  }
  if(!E.fastPath||G.getError())throw Error('绘制出错');
  if(pair && n>=60 && (!out.some(f=>f.borrowed && f.pose) || out.some(f=>f.borrowed && (f.shadow || f.old))))throw Error('重帧没借到投影或借图时仍重画');
  return out;
}
function still({k,n,pair}){
  const V=__vr,E=V.engine,S=V.cur,I=E.renderer.info,G=E.renderer.getContext();
  if(k==='left'){for(let j=0;j<750;j++)advance();if(E.h>=480){S.camera.position.z-=2.08;S.cam.t.z-=2.08;}}
  if(k==='alarm'){V.input.bot=null;S.time=.01;S.ring('clock');V.fast(.3);}
  if(k==='guards'){const p=S.player.pos,g=S.guards;S.player.inv=1;while(g.list.length<8){const a=g.list.length*Math.PI/4;g.spawn('guard',p.x+Math.cos(a)*5,p.z+Math.sin(a)*5);}for(const x of g.list)x.state='chase';V.fast(.5);}
  if(k==='vault'){S.api.rooms.open('D','test');V.fast(1);const t=S.cam.t.clone().set(S.grid.X(11),.7,S.grid.Z(14)),p=t.clone();p.y+=10;p.z+=8;S.cam.shot(p,t,36);}
  S.light.update(0);E.trauma=0;Object.assign(E.kick,E.hold);E.flex.s=1;const once=()=>{E.post.t=0;return draw();};once();once();once();
  let times=[],old=[],peak=[],fresh=[],reuse=[];
  if(pair){
    // 每轮都含投影与复用两拍，交替先后，消掉同机其它作业的影响。只切本次改动的两个入口。
    for(let j=0;j<n;j++)for(const off of j%2?[false,true]:[true,false]){
      E.fixedView=off;E.family=off?'plain':'heist';S.light.update(0);
      let sum=0;
      for(let i=0;i<2;i++){
        const ms=once();sum+=ms;
        if(!off)(E.pad.borrowed?reuse:fresh).push(ms);
        peak.push([I.render.triangles,I.render.calls]);
      }
      (off?old:times).push(sum/2);
    }
    E.fixedView=false;E.family='heist';S.light.update(0);once();if(!E.pad.borrowed)once();
  }else times=Array.from({length:n},once);
  const med=a=>a.sort((x,y)=>x-y)[a.length>>1];
  const summary={old:med(old),after:med(times),fresh:med(fresh),reuse:med(reuse),red:S.light.red.intensity};
  if(!E.fastPath||G.getError())throw Error('绘制出错 '+E.safety.reason);
  return {k,summary,times,old,peak,borrowed:E.pad.borrowed,ms:times[n>>1],tri:I.render.triangles,calls:I.render.calls,cam:S.camera.position.toArray(),size:[E.pw,E.ph],raw:E.canvas.toDataURL()};
}
// 与同步读回并列记录 Chromium 自己的 GPU 进程 CPU 时间，排除本机等待调度的空档。
// 只适合 SwiftShader。进程所有线程时间相加，不能当成真机帧间隔。
async function gpuCost(count){
  const c=await g.ctx.browser().newBrowserCDPSession();
  const cpu=async()=>{
    const {processInfo}=await c.send('SystemInfo.getProcessInfo'),gpu=processInfo.find(t=>t.type.toLowerCase()==='gpu');
    if(!gpu)throw Error('没有独立的软件显卡进程');
    return gpu.cpuTime*1000;
  };
  const rows=[];
  try{
    for(let j=0;j<count;j++)for(const old of j%2?[false,true]:[true,false]){
      const before=await cpu(),wall=await p.evaluate(old=>{
        const V=__vr,E=V.engine;E.fixedView=old;E.family=old?'plain':'heist';V.cur.light.update(0);
        let sum=0;
        for(let i=0;i<2;i++){E.post.t=0;sum+=draw();}
        if(!E.fastPath)throw Error('意外回退');
        return sum/2;
      },old);
      rows.push({old,wall,cpu:(await cpu()-before)/2});
    }
    await p.evaluate(()=>{const V=__vr,E=V.engine;E.fixedView=false;E.family='heist';V.cur.light.update(0);});
    return rows;
  }finally{await c.detach();}
}
try{
  await p.evaluate('window.courier='+courier+';window.BENCH='+JSON.stringify(BENCH));
  if(a.street)console.log('老街',await p.evaluate(()=>{
    const v=__vr,e=v.engine,s=v.cur,I=e.renderer.info;I.autoReset=false;
    const out=[];
    for(let i=0;i<6;i++){v.step(1/60);I.reset();e.render(s.scene,s.camera,1/60);out.push([I.render.triangles,I.render.calls]);}
    return out;
  }));
  await p.evaluate(begin,{job:BENCH.job,state:fresh(BENCH.job.seed),ui,cold:a.cold});
  if(a.hud){
    let j=0;
    for(const i of [85,143,475,758,1160]){
      console.log(await p.evaluate(n=>{
        const v=__vr,s=v.cur;
        for(let i=0;i<n;i++)advance();
        const e=s.hud.e;
        for(const a of document.getAnimations())if(a.effect?.getTiming().iterations!==Infinity)a.finish();
        draw();
        return [s.player.bag.length,e.total._value,e.total.getBoundingClientRect().width,s.hud.o.n._value,s.hud.o.v._value,e.ldN._value,e.tip.hidden];
      },i-j));j=i;
      await p.screenshot({path:path+'-'+i+'.png',scale:'css'});
    }
  }else if(ui)await trace();
  else if(a.walk){const rows=await p.evaluate(walk,{from:+a.from||0,n,alarm:+a.alarm||Infinity,pair:a.pair,windows:a.windows && JSON.parse(a.windows)});writeFileSync(path+'.json',JSON.stringify(rows));console.log(rows.at(-1));}
  else {const rows=[];for(const k of ['left','alarm','guards','vault']){
    const {raw,...r}=await p.evaluate(still,{k,n:a.cpu?1:+a.n||9,pair:a.pair});
    if(a.cpu)r.cost=await gpuCost(+a.n||9);
    writeFileSync(path+'-'+k+'.png',Buffer.from(raw.split(',')[1],'base64'));rows.push(r);console.log(r);writeFileSync(path+'.json',JSON.stringify(rows));
  }}
}finally{console.log(g.errors.slice(0,3));await g.close();}
