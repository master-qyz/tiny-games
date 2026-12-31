// 六家轮流搬，再跑十趟。默认模拟器。--web 用 Chromium，保留编译、链接、反射和查询，跳过光栅。
// --real 另走真画，量进场（从发起切场到读回第一帧），第一趟存图。浏览器命令要排队。
// node tools/programs.mjs --web --tag=before [--q=high|ultra] [--n=16] [--step=5] [--check] [--shared]
// --list --tag=before 把已记录的完整键和差异整理成逐趟表格。--ledger 另记几何和贴图的来源。
import { readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { cli, ROOT, host, loadBots } from './drive.mjs';
import { init as ledger } from './geo-trace.mjs';
import { BANKS } from './bot-heist.mjs';

const arg = cli(), real = !!arg.real, web = real || arg.web, n = +arg.n || (real ? 6 : 16), tag = arg.tag || 'test';
const shell = readFileSync(new URL('./smooth-shell.js',import.meta.url),'utf8').split('  let v;')[0] + '})();';
const file = q => '../' + tag + '-' + q;
const three = '/three/build/three.module.js';
// 只在量具里打点，每次实际链接拿到 three 刚刚为它算的参数（包括位掩码拆开前的名字）。
function probe(code) {
  const acquire = 'program = programCache.acquireProgram( parameters, programCacheKey );';
  if (!code.includes(acquire)) throw Error('需要核对 three 的链接位置');
  return code.replace(acquire,acquire+'\nglobalThis.__record(program,parameters,material,object);');
}
function hooks() {
  const source = new WeakMap(), seen = new WeakSet(), define = Object.defineProperty;
  const trace = () => [...new Error().stack.matchAll(/\/src\/([\w/.~-]+\.js)(?:\?[^:]+)?:(\d+)/g)].map(x => x[1]+':'+x[2]).slice(0,4).join(' ');
  Object.defineProperty = function(o,k,d) { if(k==='id' && o.isMaterial) source.set(o,trace()); return define(o,k,d); };
  globalThis.__links = [];
  const gl = globalThis.WebGL2RenderingContext?.prototype, link = gl?.linkProgram;
  if(link) {
    globalThis.__raw = 0;
    gl.linkProgram = function(p){ __raw++; return link.call(this,p); };
  }
  globalThis.__record = (p, params, m, o) => {
    if(seen.has(p))return; seen.add(p);
    const V = globalThis.__vr, s = V?.name || 'boot', entry = !V?.cur || V.switching, f = {};
    for(const [k,v] of Object.entries(params)) if(k==='defines'||v!==undefined && typeof v!=='object' && !['vertexShader','fragmentShader','shaderName','shaderType'].includes(k))f[k]=v;
    __links.push({ id:p.id, s, t:entry ? null : +(globalThis.__time||0).toFixed(3), ms:Math.round(performance.now()-(globalThis.__at||0)), mat:m.type+'#'+m.id+' '+(m.name||o.name||o.parent?.name||''), from:source.get(m)||source.get(Object.getPrototypeOf(m))||'', stack:trace(), key:p.cacheKey, f });
  };
}
// 仅量具跟踪有名字的共享资源。弱引用不改变寿命，看 three 首次上传时注册的清理函数。
function shared() {
  const set=Map.prototype.set, assets=new Map();
  Map.prototype.set=function(k,v){
    if(typeof k==='string' && v?.userData?.shared) {
      if(v.isBufferGeometry)set.call(assets,'几何 '+k,new WeakRef(v));
      if(v.isMaterial && v.map)set.call(assets,'贴图 '+k,new WeakRef(v.map));
    }
    return set.call(this,k,v);
  };
  globalThis.__shared=()=>[...assets].filter(([,p])=>p.deref()?._listeners?.dispose?.some(f=>/^on(Geometry|Texture)Dispose$/.test(f.name))).map(([name])=>name);
}
async function setup() {
  const V=__vr, d=V.state.d; V.ui.instant=true; V.ui.closeAll(); V.finishHeist=V.finishEscape=()=>{};
  d.stat.wins=18;d.stat.runs=22;d.seen.escape=d.seen.parcel=1;V.state.touch();
  const info=V.engine.renderer.info;info.autoReset=false;
  globalThis.__draw=t=>{ globalThis.__time=t;info.reset();V.engine.render(V.cur.scene,V.cur.camera,1/30);return [info.render.triangles,info.render.calls]; };
  V.fast(1,(_,t)=>{globalThis.__time=t;});__draw(1);
}
async function enter({scene,place,i,real}) {
  const V=__vr,E=V.engine,R=E.renderer,gl=R.getContext();
  const opt={ch:7,gear:'fair',seed:5+i*17,tier:1,kit:['wok','hammer','tray','tramp','hammer','wok'][i%6],first:false};
  V.ui.closeAll();globalThis.__time=0;
  const run=scene==='escape'?V.fakeRun(place,opt):null;
  const sync=()=>{if(real)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));};
  sync();globalThis.__at=performance.now();
  if(scene==='heist') await V.debug.start({place,...opt});
  else await V.go(scene,run?{run}:{mode:'free'});
  sync();const ms=Math.round(performance.now()-__at);
  if(V.name!==scene||E.safety.reason||E.coarse!==!!E.fastPath)throw Error(JSON.stringify([V.name,scene,E.safety.reason,E.safety.notes]));
  return ms;
}
function play({scene,real,step}) {
  const V=__vr,S=V.cur,peak=[0,0];let frames=0;
  const draw=t=>{const f=__draw(t);frames++;for(let i=0;i<2;i++)peak[i]=Math.max(peak[i],f[i]);};
  if(real&&scene==='street')S.close(true);
  if(real||scene==='street'){const sec=scene==='street'?1:scene==='heist'?5:3;V.fast(sec,(_,t)=>{globalThis.__time=t;});draw(sec);return {peak,frames};}
  const road=scene==='escape', uses=[], A=S.api?.parcel;
  if(A){const use=A.use;A.use=function(k){uses.push(k);return use.call(this,k);};}
  let tick=0, alarm=false, fork=0;
  const r=__bots.run({seed:S.run.seed,only:road?['road']:['bank','kit'],road:'good',skill:'good',hz:20,max:road?110:34,each:(c,t)=>{
    globalThis.__time=t;
    if(road){
      c.van.hp=c.van.maxHp;if(c.ways?.active&&c.ways.fork(c.van.s))fork++;
      if(tick===200)c.throwCash();
    }else{
      c.player.inv=1;if(!alarm&&t>18&&c.phase==='play'){c.time=.05;alarm=true;}
    }
    if(!(tick++%step))draw(t);
  }});
  if(r.errors.length)throw Error(r.errors.join('/'));
  globalThis.__body=null;
  return {peak,frames,sec:r.secs,...road?{fork,folk:S.crowd.serial,kit:S.api.roadkit?.kind,used:S.api.roadkit?.uses,boxes:A?.boxes.length,uses,ended:r.ended}:{cargo:r.cargo,alarm}};
}
function compare(v,all) {
  let best=Infinity;
  for(const b of all) {
    const diff={};
    for(const k of new Set([...Object.keys(v.f),...Object.keys(b.f)]))if(JSON.stringify(v.f[k])!==JSON.stringify(b.f[k]))diff[k]=[b.f[k],v.f[k]];
    const score=Object.keys(diff).length;
    if(score<best){v.near=b.id;v.diff=diff;best=score;}
  }
}
function table(q,all) {
  const out=file(q), header=['趟','地点','程序','阶段','场景秒','切场后毫秒','材质与物体','创建处','最近程序','差异（旧→新）','调用处'];
  const show=(v,id)=>{ const t=typeof v==='object'?JSON.stringify(v):String(v); return t.length>48?'见原键#'+id:t; };
  for(const late of [false,true]){
    const lines=[header];
    for(const v of all) {
      if((v.trip>6)!==late)continue;
      const delta=Object.entries(v.diff||{}).map(([k,[old,val]])=>k+' '+show(old,v.near)+'→'+show(val,v.id));
      lines.push([v.trip,v.s,v.id,v.t==null?'进场':'游玩',v.t??'',v.ms,v.mat.trim(),v.from,v.near??'',delta.join(' / ')||(v.near!=null?'完全同键':'首个程序'),v.stack]);
    }
    writeFileSync(out+(late?'-later':'-first')+'.tsv',lines.map(row=>row.map(v=>String(v).replace(/[\t\r\n]/g,' ')).join('\t')).join('\n')+'\n');
  }
}
async function measure(g,q) {
  const {page:p}=g,cdp=await g.ctx?.newCDPSession(p),out=file(q),all=[],rows=[];
  if(cdp){await cdp.send('Performance.enable');await cdp.send('HeapProfiler.enable');}
  if(real)await p.evaluate(()=>{const gl=__vr.engine.renderer.getContext(),link=gl.linkProgram;globalThis.__late=0;gl.linkProgram=function(...a){if(!__vr.switching)__late++;return link.apply(this,a);};});
  if(!real){await loadBots(p,['road','bank','kit']);writeFileSync(out+'.jsonl','');}
  await p.evaluate(setup);
  async function collect(i) {
    if(real)return;
    const {links,raw}=await p.evaluate(()=>({links:__links.splice(0),raw:globalThis.__raw}));
    if(web&&raw!==all.length+links.length)throw Error('链接漏记 '+[raw,all.length+links.length]);
    for(const v of links){v.trip=i;compare(v,all);all.push(v);appendFileSync(out+'.jsonl',JSON.stringify(v)+'\n');}
    return [links.length,links.filter(v=>v.t!=null).map(v=>v.id)];
  }
  console.log(q,'启动',await collect(0));
  for(let i=0;i<n;i++) {
    const place=BANKS[i%6],row={i:i+1,place};rows.push(row);
    for(const scene of ['heist','escape','street']){
      const ms=await p.evaluate(enter,{scene,place,i,real});
      const data=real&&i?{}:await p.evaluate(play,{scene,real,step:+arg.step||5});
      if(real&&!i)await g.shot('../shots/'+tag+'-'+q+'-'+scene+'.png');
      row[scene]={ms,...data};
    }
    if(cdp&&!real){
      await p.waitForTimeout(250);
      for(let k=0;k<3;k++){await cdp.send('HeapProfiler.collectGarbage');await p.waitForTimeout(60);}
      const m=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
      row.heap=+(m.JSHeapUsedSize/1048576).toFixed(2);row.listeners=m.JSEventListeners;row.nodes=m.Nodes;
    }
    Object.assign(row,await p.evaluate(()=>{const e=__vr.engine,r=e.renderer.info;return {prog:r.programs.length,...r.memory,fast:e.fastPath,late:globalThis.__late};}));
    row.links=await collect(i+1);
    if(arg.ledger)row.live=await p.evaluate(()=>__ledger());
    if(arg.shared)row.shared=await p.evaluate(()=>__shared());
    console.log(q,JSON.stringify({...row,live:undefined,shared:undefined}));writeFileSync(out+'.json',JSON.stringify(rows));
    if(g.errors.length)throw Error(g.errors.slice(0,3).join('\n'));
  }
  if(!real)table(q,all);
  if(arg.check && (all.some(v=>v.t!=null)||rows.at(-1).late||rows.slice(6).some(r=>r.prog!==rows[5].prog||r.links?.[0])))throw Error('进场后或第二圈仍有链接');
  if(arg.check && web && !real && rows.slice(6).some(r=>r.textures>rows[5].textures||r.geometries>rows[5].geometries))throw Error('回街后几何或纹理还在增长');
}
async function main(){
  let H,server,cache,sim;
  try {
    if(arg.list){
      for(const q of arg.q?[arg.q]:['high','ultra'])table(q,readFileSync(file(q)+'.jsonl','utf8').trim().split('\n').map(s=>JSON.parse(s)));
      return;
    }
    if(real)H=await host({dist:true});
    else if(web){
      const {createServer}=await import('vite');
      cache=mkdtempSync(ROOT+'/node_modules/.vite-programs-');
      server=await createServer({root:ROOT,cacheDir:cache,logLevel:'error',server:{host:'127.0.0.1',hmr:false,watch:null},plugins:[{name:'count-links',transform(code,id){if(id.split('?')[0].endsWith(three))return probe(code);}}]});
      await server.listen();H=await host({url:server.resolvedUrls.local[0]});
    }else{
      const cfg=(await import('../vite.config.js')).default,pad=cfg.plugins.find(p=>p.name==='pad-access');
      registerHooks({load(url,ctx,next){const r=next(url,ctx);if(url.endsWith(three))r.source=probe(pad.transform(String(r.source),url));return r;}});
      sim=(await import('./sim/page.mjs')).launch;
    }
    for(const q of arg.q?[arg.q]:web?['high','ultra']:['high']){
      const init=real?'':(web?shell:'')+';('+hooks+')();'+(arg.ledger?ledger:'')+(arg.shared?';('+shared+')();':'');
      const o={params:'debug&fresh&noloop&mode=free&q='+q,w:640,h:360,touch:q==='ultra',init};
      const g=web?await H.open(o):await sim(o);
      try{await measure(g,q);}finally{await g.close();}
    }
  }finally{await H?.close();await server?.close();if(cache)rmSync(cache,{recursive:true,force:true});}
}
await main();
