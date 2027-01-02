// 猫老板的体检单。只在点按钮或网址带 bench 时加载，不写盘、不发请求上报。
import { BUILD, verText } from '../core/version.js';
import { h } from '../core/util.js';
import { FrameLog, nextFrame } from '../core/performance.js';
import { State } from '../game/state.js';
import { fresh } from '../game/fresh.js';
import { BENCH as B } from '../data/tune/bench.js';
import { PACE } from '../data/tune/quality.js';
import { Flex } from '../core/flex.js';
import { courier, driver, trail } from './benchPlay.js';
import { watch, record, changed } from './benchFrames.js';
import { L } from '../i18n.js';

const modes = 'ABCDEFGHIJK', labels = [
  L('正常','Normal'), L('只绘制','Draw only'), L('只更新','Logic only'), L('关后期','No post'), L('关投影','No shadows'),
  L('半分辨率','Half res'), L('藏界面','No UI'), L('地面和墙','Floor + walls'), L('只清屏','Clear only'), L('放开上限','Uncapped'), L('旧画法','Old renderer'), L('加倍像素','Double px'), L('破门','Break-in'), L('银行真玩 20 秒','Bank 20s'), L('投影每帧重画','Full shadows'), L('抗锯齿关','No MSAA'), L('公路真玩 15 秒','Drive 15s'), L('老街 6 秒','Street 6s'),
]; // 旧项目编号只供离线复测
const live=k=>'NQR'.includes(k);
const mean = a => a.reduce((s,n)=>s+n,0) / (a.length || 1), round = Math.round;
export function summary(frames) {
  const gaps = frames.map(f=>f.ms).sort((a,b)=>a-b), n = gaps.length, out = { n, fps:n ? 1000/mean(gaps) : 0, slow:mean(gaps.slice(-Math.ceil(n*B.tail))), p95:gaps[Math.ceil(n*(1-B.tail))-1] || 0 };
  for (const k of ['update','submit','calls','tris','pixels']) out[k] = mean(frames.map(f=>f[k]));
  if(frames[0]?.s!=null){const scales=frames.map(f=>f.s);out.avgS=mean(scales);out.minS=Math.min(...scales);}
  if(frames[0]?.screens!=null)out.screens=mean(frames.map(f=>f.screens));
  return out;
}

// 先看同一幅画面解除上限有没有用，再看只改一项的对照。只清屏很快本身不能证明是显卡慢。
export function verdict(rows, { cap, hz, shadow }) {
  const [a,b,c,d,e,f,g,h,i,j] = rows, fps = a.fps, ratio = x => x.fps/fps, pct = x => round((ratio(x)-1)*100);
  if (rows.some(x=>x.n<B.minFrames || !x.fps)) return L('可用帧数太少，暂时看不准卡在哪里。','Too few frames to pinpoint the slowdown.');
  const low = n => Math.abs(n-PACE.low)<=PACE.lockGap, atCap = fps >= cap*B.near;
  if (atCap && ratio(j)>=B.gain) return L(`放开上限后从 ${round(fps)} 帧升到 ${round(j.fps)} 帧，原来受游戏限帧影响。`,`Lifting the game cap raised FPS from ${round(fps)} to ${round(j.fps)}.`);
  if (low(fps) && low(j.fps) && low(hz) && low(i.fps)) return L('连清屏也只有 30 帧，可能是浏览器或系统限帧。','Even clearing the screen stays at 30 fps. The browser or OS may limit it.');
  if (atCap && cap===PACE.low) return L('游戏限制在 30 帧，放开后也没快多少。','The game caps at 30 fps. Lifting it barely helped.');
  if (atCap) return L('正常画面已接近帧率上限，这次没看出明显瓶颈。','Normal play is near the frame cap. No clear bottleneck this time.');
  const gains = [
    [d,()=>L(`关掉后处理快了 ${pct(d)}%，画面后期最费时。`,`Skipping post-processing gained ${pct(d)}%. Check post effects first.`)],
    [f,()=>L(`宽高减半快了 ${pct(f)}%，处理像素最费时。`,`Halving width and height gained ${pct(f)}%. Pixel load is high.`)],
    [g,()=>L(`藏掉界面快了 ${pct(g)}%，网页图层拖慢了画面。`,`Hiding the interface gained ${pct(g)}%. Page layers slow things down.`)],
    [b,()=>L(`停掉更新快了 ${pct(b)}%，主线程忙在游戏逻辑上。`,`Pausing updates gained ${pct(b)}%. Game logic is keeping the main thread busy.`)],
  ];
  if (shadow) gains.push([e,()=>L(`关掉投影快了 ${pct(e)}%，画阴影最费时。`,`Turning off shadows gained ${pct(e)}%. Check shadow rendering first.`)]);
  const [best,say] = gains.sort(([x],[y])=>y.fps-x.fps)[0];
  if (ratio(best)>=B.gain) return say();
  if (a.update*fps>=B.busy*1000 && ratio(c)<B.gain) return L('只更新也跑不快，主线程大半时间在算游戏逻辑。','Logic alone is slow and takes most of the main thread time.');
  if (ratio(c)>=B.gain && a.submit*fps>=B.busy*1000) return L('主线程大半时间在提交绘制，先查 WebGL 调用和等待。','Draw submission takes most of the frame. Check WebGL calls and waits.');
  if (ratio(h)>=B.gain) return L(`只留地面和墙快了 ${pct(h)}%，先查人物和货物的绘制。`,`Floor and walls alone gained ${pct(h)}%. Check character and loot rendering.`);
  if (ratio(c)>=B.gain) return L('不画就快了，但还分不清是哪一步绘制慢。','Skipping rendering helps. No single drawing step stands out.');
  return L('各项差别不大，这次没找出单一原因。','The tests were close. No single cause stands out.');
}

// 网址直达也能看到自己的老街。只借读口，连读旧版时的自动备份也不能改。
export function preview(state,storage) {
  state.storage = { getItem:k=>storage.getItem(k), healed:k=>storage.healed?.(k) };
  try { return state.load(); } finally { state.storage=null; }
}

// 暂借主循环的场景位置。老街不走 exit / enter（两处都会记进度），真档连出门标记也不写。
export function borrow(game) {
  const { ctx, state, log, scenes, cur, name, timeScale, paused } = game, temp = new State(null);
  temp.load(fresh(B.job.seed));
  Object.assign(game,{ ctx:{...ctx,state:temp,debug:true}, state:temp, log:new FrameLog(), scenes:{}, cur:null });
  return () => Object.assign(game,{ ctx, state, log, scenes, cur, name, timeScale, paused });
}

// 头十秒照常试档，之后每项都按同一级、同一上限跑，只有 J 不跳过屏幕回调。
function holdQuality(e) {
  const keys = 'kind scene env look bloom auto quality scale _touch coarse stood saved start ceiling fails blame test tried learned warning half capped locked cause _fps fps trend probeMs shadowAge trauma shakeT onlearn flex family checking fixedView lastCpu'.split(' ');
  const old = Object.fromEntries(keys.map(k=>[k,e[k]])), kick = {...e.kick}, hold = {...e.hold}, hole = e.post.hole.clone();
  e.checking=true;if(e.flex)e.flex=new Flex();
  e.onlearn = null; e._fps = {}; e.stood = {...e.stood}; e.saved = {...e.saved}; e.fails = {...e.fails};
  if (e.touchAuto) e.ceiling=Math.min(e.ceiling,PACE.start);
  return () => {
    Object.assign(e,old); Object.assign(e.kick,kick); Object.assign(e.hold,hold); e.post.hole.copy(hole);
    e.onEnv?.(e.env); e._uploaded=null;e._apply(); if(e.flexible)e.post.view(e.flex.s); e.calm = performance.now()+PACE.warm;
  };
}

// 路线在大厅两排柜台中间。每项从同一端出发，保安只巡逻，不追人或叫增援。
function stage(s) {
  const G = s.grid, [x,z,end] = B.walk, p = s.player, map = ([cx,cz])=>({x:G.X(cx),z:G.Z(cz)});
  const way = B.patrol.map(a=>a.map(map)), bot = s.input.bot = { move:{x:0,y:-1} };
  while (s.guards.list.length<way.length) s.guards.spawn('guard',0,0,{state:'patrol'});
  s.cam.compose = c => { c.t.set(G.X(B.shot[0]),0,G.Z(B.shot[1])); c.d = c.base(); };
  return {
    reset() {
      p.pos.set(G.X(x),0,G.Z(z)); p.vx = p.vz = 0; bot.move.y = -1;
      s.guards.list.forEach((g,i)=>Object.assign(g,way[i][0],{way:way[i],wi:1,blind:Infinity,think:0,wait:0,vx:0,vz:0,yaw:0}));
    },
    walk() { if (p.pos.z>G.Z(end)-B.turn) bot.move.y=1; else if (p.pos.z<G.Z(z)+B.turn) bot.move.y=-1; },
  };
}

// 合批前的墙还保留着名字。普通网格和批里的原件各切一次图层，不动顶点、索引和货架状态。
function bare(s) {
  const keep = new Set(), undo = [];
  s.level.floor.group.traverse(o=>keep.add(o));
  const hide = (o,layer) => { if (layer.mask && !keep.has(o) && o.name!=='walls') { undo.push([layer,layer.mask]); layer.mask=0; } };
  s.scene.traverse(o=>{ if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o!==s.batch?.mesh) hide(o,o.layers); });
  for (const rec of s.batch?.recs || []) hide(rec.o,rec);
  return () => { for (const [layer,mask] of undo) layer.mask=mask; };
}
function change(game,mode) {
  const e = game.engine, sm = e.renderer.shadowMap, on = sm.enabled, scale = e.scale;
  // 平时每帧画小图。O 用这一档原来的完整影图，P 只关多采样，不改后期和画布大小。
  if(mode==='O'){
    const full=e.fullShadow,auto=sm.autoUpdate;e.fullShadow=sm.autoUpdate=true;
    return ()=>{e.fullShadow=full;sm.autoUpdate=auto;};
  }
  if(mode==='P' && e.post?.rt?.samples){
    const rt=e.post.rt,n=rt.samples;rt.dispose();rt.samples=0;
    return ()=>{rt.dispose();rt.samples=n;};
  }
  if (mode==='H') return bare(game.cur);
  if (mode==='K') { e.swap(false); return () => e.swap(true); }
  // 关掉投影图的绘制，也让 three 切换到不采样阴影的着色器。
  if (mode==='E' && on) {
    const lights = []; sm.enabled=false;
    game.cur.scene.traverse(o=>{ if (o.isLight && o.castShadow) { lights.push(o); o.castShadow=false; } });
    return () => { sm.enabled=on; for (const l of lights) l.castShadow=true; };
  }
  if (mode==='F' || mode==='L') { e.scale *= mode==='L' ? B.double : B.half; e.resize(true); }
  if (mode==='G' || mode==='I') game.ui.root.hidden=true;
  return () => {
    game.ui.root.hidden=false; sm.enabled=on;
    if (e.scale!==scale && (mode==='F' || mode==='L')) { e.scale=scale; e.resize(true); }
  };
}

function frame(game,mode,ms,route) {
  const e = game.engine, r = e.renderer, i = r.info, dt = ms/1000, logic = mode!=='B' && mode!=='I';
  const t = performance.now();
  if (logic) { const step=Math.min(B.maxStep,Math.max(B.minStep,dt));if(route.update)route.update(step);else { route.walk();game.step(step); } }
  const u = performance.now(), draw = mode!=='C', reset = i.autoReset;
  i.autoReset=false; i.reset();
  try {
    if (mode==='I') { r.setRenderTarget(null); r.clear(); }
    else if (draw) e.render(game.cur.scene,game.cur.camera,Math.min(B.maxDraw,dt),mode==='D');
  } finally { i.autoReset=reset; }
  const pos=mode==='R'?game.cur.camera.position:game.cur.player?.pos || game.cur.van || game.cur.camera.position;
  return { ms, s:e.post?.s??1, x:pos.x, z:pos.z??pos.s, update:logic ? u-t : 0, submit:draw ? performance.now()-u : 0, calls:i.render.calls, tris:i.render.triangles, pixels:draw ? (e.pixels??e.pw*e.ph) : 0 };
}

// 体检查的是固定机位。按这一项真实的输出目标遍历整场材质，包括路上还没露面的东西。
// 先等链接，再走几帧，让投影、合批、后期也真的提交过。还原时同样处理。
async function prime(game,mode,signal) {
  const e=game.engine, r=e.renderer, {scene,camera}=game.cur;
  if (mode==='K') e.post.compile();
  r.setRenderTarget(mode==='D' ? null : e.post.rt);
  let job;
  try { job=e.fastPath ? e.pad.compile(scene,camera,false) : r.compileAsync(scene,camera); }
  finally { r.setRenderTarget(null); }
  await job;
  if (!signal.stop) { e.shadowAge=Infinity; e.render(scene,camera,0,mode==='D'); await raf(); }
}

function result(samples,mode,key=mode) {
  const row={mode,key,...summary(samples)};
  row.over=samples.filter(f=>f.ms>B.slow).length; row.stalls=samples.filter(f=>f.ms>B.stall).length;
  return row;
}
const raf = () => new Promise(ok=>requestAnimationFrame(ok));
// 单独量固定路线时也能传自定义顺序和时长，方便把 A 调到任意位置复测。
export async function measure(game,signal,at,plan=B) {
  const e=game.engine, rows=[], raw=[], log=[];
  e.flex?.reset(); // 固定机位对照画满，破门和实玩共用进场定的比例。
  let route;
  game.ctx.prepareBank = s => { route=stage(s); route.reset(); };
  await game.start(B.job);
  if (signal.stop) return;
  const s=game.cur, opened=performance.now(), entry={seconds:(opened-at)/1000,stalls:0,worst:0};
  if (s.phase!=='play') throw new Error('bank not ready');
  const meter=watch(game);
  try {
    let due=0, last=opened, pending;
    while (!signal.stop && last-opened<(plan.arrival??B.arrival)) {
      const t=await raf(); if (signal.stop) return;
      if (t<=last) continue;
      const next=nextFrame(t,due,e.limit); if (!next) continue;
      due=next; const ms=t-last; last=t;
      entry.worst=Math.max(entry.worst,ms); if (ms>B.stall) entry.stalls++;
      if (pending) record(meter,log,L('入','In'),null,pending,t,at); else meter.end();
      pending=frame(game,'A',ms,route); pending.t=t; if(!e.flexible)e._adapt(ms/1000,pending.update+pending.submit);
    }
    const info={arrival:plan.arrival??B.arrival,cap:e.limit,locked:e.locked,shadow:e.renderer.shadowMap.enabled,level:e.level,quality:e.tier,fast:!!e.fastPath,manual:e.auto===false,msaa:e.post?.rt?.samples};
    const order=plan.order || modes, list=e.fastPath ? order : order.replace('K','');
    let normal=0;
    for (const mode of list) {
      if (signal.stop) return;
      const key=mode==='A' ? mode+(++normal) : mode, switchProgram=plan.settle && ('DK'.includes(mode) || mode==='E' && info.shadow);
      signal.progress(rows.length+1,list.length+(plan===B.live ? 4 : plan.order ? 2 : 0));
      const restore=change(game,mode);
      try {
        meter.end();
        if (mode!=='B') route.reset();
        if (switchProgram) await prime(game,mode,signal);
        if (signal.stop) return;
        if (mode==='G' || mode==='I') signal.hide();
        const samples=[], start=performance.now(), remain=list.length-rows.length;
        // 机器慢时等比例缩短对照，多留一点给还原和第二次进场。真玩不截短。
        const deadline=plan.budget ? at+plan.budget-plan.reserve-(opened-at) : Infinity;
        const fixed=plan.contrast && 'OP'.includes(mode), extra=plan.contrast ? list.slice(rows.length).replace(/[^OP]/g,'').length : 0;
        const room=(deadline-start-extra*(plan.contrast+plan.warm||0))/Math.max(1,remain-extra);
        const duration=fixed ? plan.contrast : Math.max(1000*B.minFrames/info.cap,Math.min(plan.round,room)-plan.warm);
        const primed={}; meter.end(primed);
        let prev=0,from=0,quiet=0,warm=primed.pg,late=0,begin=log.length;
        last=start; due=0; pending=null; meter.end();
        while (!signal.stop) {
          const t=await raf(); if (signal.stop) return;
          if (t<=last) continue;
          if ((mode==='C' || mode==='I' || plan===B.live && mode==='A') && from && prev) raw.push(t-prev);
          prev=t;
          if (mode!=='J') { const next=nextFrame(t,due,info.cap); if (!next) continue; due=next; }
          const first=last===start, ms=t-last; last=t;
          if (pending) {
            meter.end(pending);
            if (pending.pg) {
              // 驱动晚到的变体单列，连同后续稳定帧留在预热里。真玩不作这种扣除。
              warm+=pending.pg;
              if (from) {
                late+=pending.pg; pending.late=true; record(null,log,key,null,pending,t,at);
                for (let i=begin;i<log.length;i++) log[i].late=true;
                begin=log.length;
              }
              quiet=0; from=0; samples.length=0;
            } else if (from) record(null,log,key,samples,pending,t,at);
            else quiet++;
          }
          // 反复晚到时也要收场，宁可给出样本不足，不能把重编的停顿算进这一项。
          if (from && t-from>=duration || plan.budget && late && t>=deadline) break;
          if (!from && !first && t-start>=plan.warm && quiet>=(plan.settle||0)) from=t;
          pending=frame(game,mode,ms,route); pending.t=t;
        }
        rows.push({...result(samples,mode,key),warm,late});
      } finally {
        signal.show(); restore();
        if (switchProgram && !signal.stop) await prime(game,'A',signal);
      }
    }
    raw.sort((a,b)=>a-b); const trim=Math.floor(raw.length*B.trim), gap=mean(raw.slice(trim,raw.length-trim)); info.hz=gap ? round(1000/gap) : 0;
    return {rows,entry,info,log};
  } finally { meter.close(); }
}

// 漏两拍算两次。用游戏实际的限帧，锁三十时正常的 33 毫秒不算漏。
export const missed=(ms,hz)=>Math.max(0,round(ms*hz/1000)-1);
async function compare(game,signal,at,out,mode,path){
  const e=game.engine,{audio,ui}=game,sm=e.renderer.shadowMap,k=B.replay,begin=performance.now();
  const end=Math.min(begin+k.limit-(out.extra||0),at+B.live.limit-B.street-(mode==='N'?B.road:0));
  const rates=(out.info.rates ||= {})[mode]=[];
  if(!path.length)return;
  const replay={update:dt=>path.update(dt,replay.ms)};
  for(const key of k.order){
    if(signal.stop || performance.now()+k.span>end)break;
    const auto=sm.autoUpdate,scale=e.flexible?e.flex.s:null,vol=audio.set,hidden=ui.root.hidden;
    const meter=watch(game);
    try{
      if(key==='G'){ui.root.hidden=true;signal.hide();}
      if(key==='S')audio.setVolumes?.({...vol,sfx:0,music:0});
      if(key==='E'){e.freezeShadow={};sm.autoUpdate=false;}
      if(key==='F' && scale!=null)e.flex.s=1;
      let start=0,last=0,due=0,n=0,lost=0;
      path.reset();
      while(!signal.stop){
        const t=await raf();if(signal.stop || t>=end)break;
        const next=nextFrame(t,due,e.limit);if(!next)continue;due=next;
        start ||= t;
        const gap=last?t-last:1000/e.limit;
        if(last && last-start>=k.settle){lost+=missed(gap,e.limit);n++;}
        meter.end();
        if(t-start>=k.span)break;
        replay.ms=t-start;frame(game,mode+key,gap,replay);last=t;
      }
      rates.push(n>=B.minFrames?100*lost/n:null);
    }finally{
      meter.close();
      if(key==='G'){ui.root.hidden=hidden;signal.show();}
      if(key==='S')audio.setVolumes?.(vol);
      if(key==='E'){e.freezeShadow=null;sm.autoUpdate=auto;sm.needsUpdate=true;}
      if(key==='F' && scale!=null)e.flex.s=scale;
    }
  }
  out.extra=(out.extra||0)+performance.now()-begin;
}

// 真玩三段都等下一次实际出帧再记账，首尾不扣掉，慢帧也不截短。
async function segment(game,signal,at,out,mode,route,duration) {
  const s=game.cur,e=game.engine,meter=watch(game,true),samples=[],intro=mode==='M';
  const path=mode==='N'||mode==='Q'?trail(game,mode==='Q'):null;
  let due=0,last=0,from=0,pending;
  try {
    while(!signal.stop){
      const t=await raf();if(signal.stop)return;
      const next=nextFrame(t,due,e.limit);if(!next)continue;due=next;
      if(pending){
        record(meter,out.log,mode,samples,pending,t,at);
        if(!intro && e.flexible)e._adapt(pending.ms/1000,pending.update+pending.submit);
      }else meter.end();
      if(intro ? s.phase!=='intro' : from && t-from>=duration)break;
      from ||= t;
      const offset=t-from-duration+B.replay.span;
      if(path && offset>=0)path.save(offset);
      pending=frame(game,mode,last ? t-last : 1000/e.limit,route);pending.t=last=t;
    }
    const row=result(samples,mode);out.rows.push(row);
    if(mode==='R' && samples.length)out.info.streetFirst=samples[0];
    if(!row.over && samples.length && !intro){const peak=samples.reduce((a,b)=>a.ms>b.ms?a:b);out.log.push({...peak,key:mode,peak:true,sec:(peak.t-at)/1000});}
  } finally {meter.close();}
  return path;
}
async function play(game,signal,at,out) {
  const {rows,info}=out,n=rows.length,e=game.engine;
  signal.progress(n+1,n+4);game.ctx.prepareBank=null;
  game.state.load(fresh(B.job.seed));e.fixedView=false;
  await game.start(B.job);
  if(signal.stop)return;
  const s=game.cur;
  await segment(game,signal,at,out,'M',{walk(){}});
  if(signal.stop)return;
  signal.progress(n+2,n+4);const bank=await segment(game,signal,at,out,'N',courier(s),B.play);
  if(signal.stop)return;
  Object.assign(info,{cargo:s.run.count.cash||0,sound:game.audio.ctx?.state==='running' && !!(game.audio.set.sfx || game.audio.set.music),playLevel:e.level,full:s.show.full});
  await compare(game,signal,at,out,'N',bank);if(signal.stop)return;
  signal.progress(n+3,n+4);
  game.state.load(fresh(B.drive.seed));
  const route=await driver(game);if(signal.stop)return;
  const road=await segment(game,signal,at,out,'Q',route,B.road);if(signal.stop)return;
  info.fork=!!game.cur.ways.chosen;
  await compare(game,signal,at,out,'Q',road);
}

// 浏览器没有公开面板的物理刷新率。只更新和只清屏时，连跳过的回调也数进去，去掉两头的极端值。
const tierName = i => [L('低画质','Low'),L('中画质','Mid'),L('高画质','High'),L('极致画质','Ultra')][i];
function machine(e,info) {
  const ua = navigator.userAgent, ipad = /iPad/.test(ua) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints>1;
  const ios = ipad || /iPhone|iPod/.test(ua), os = ua.match(/CPU (?:iPhone )?OS ([\d_]+)/)?.[1]?.replaceAll('_','.');
  const engine = (!ios && ua.match(/(?:Chrome|Chromium)\/([\d.]+)/)?.[1]) || '', wk = ua.match(/AppleWebKit\/([\d.]+)/)?.[1], ff = ua.match(/Firefox\/([\d.]+)/)?.[1];
  const browser = [ipad ? 'iPad' : ios ? 'iPhone' : navigator.platform, os, ua.match(/CriOS\/[\d.]+/)?.[0], engine ? 'Blink/'+engine : wk ? 'WebKit/'+wk : ff ? 'Gecko/'+ff : ua.slice(0,30)].filter(Boolean).join(' ');
  let gpu = '';
  try { const gl = e.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL || gl.RENDERER); } catch { /* 隐私设置可能不让读 */ }
  const lock = info.cap===PACE.low ? L('游戏锁 30','Game cap 30') : info.locked ? L('疑似系统锁 30','Possible OS cap 30') : L(`游戏未锁 30 · 上限 ${info.cap}`,`No 30 cap · Max ${info.cap}`);
  const path = info.fast && !e.safety.reason ? L('触屏加速','Touch acceleration') : L('标准渲染','Standard rendering')+(e.safety.reason ? ' · '+e.safety.reason : '');
  return [`${screen.width}×${screen.height} @${devicePixelRatio}× · ≈${info.hz || '—'} Hz`,browser,gpu || L('显卡未知','GPU unknown'),e.auto ? L(`自动·${info.level} 级`,`Auto · L${info.level}`) : L(`手选·${tierName(info.quality)}`,`Picked · ${tierName(info.quality)}`),path,lock,verText,BUILD];
}

async function copy(text,btn) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok=true; } catch {
    const area = h('textarea.bench-copy',{value:text,readOnly:true}); btn.parentElement.append(area);
    try { area.focus({preventScroll:true}); area.select(); area.setSelectionRange(0,text.length); ok=document.execCommand('copy'); } catch { /* 用截图也能带走 */ }
    area.remove(); btn.focus({preventScroll:true});
  }
  btn.textContent=ok ? L('已复制','Copied') : L('请截图','Take a screenshot');
}
const fixed = n => n.toFixed(1);
// 先报三段实玩的漏拍和最低比例。固定镜头只用来解释原因，不能抵消实玩的慢帧。
function liveVerdict(rows,info,log,a,change) {
  const tests=rows.filter(r=>live(r.mode)),cap=info.cap;
  const losses=tests.reduce((n,r)=>n+r.over,0),min=Math.min(...tests.map(r=>r.minS??1));
  const below=min<B.sharp,blur=round(min*100);
  const why=losses ? below ? L(`实玩有 ${losses} 帧超过 ${B.slow} 毫秒，清晰度最低 ${blur}%。`,`${losses} play frame${losses===1?'':'s'} exceeded ${B.slow} ms. Resolution dipped to ${blur}%.`)
    : L(`实玩有 ${losses} 帧超过 ${B.slow} 毫秒。`,`${losses} play frame${losses===1?'':'s'} exceeded ${B.slow} ms.`)
    : L(`实玩没有超过 ${B.slow} 毫秒的帧，清晰度最低 ${blur}%。`,`No play frames over ${B.slow} ms. Minimum resolution was ${blur}%.`);
  const slow=log.filter(f=>live(f.key) && !f.peak),gain=k=>rows.find(r=>r.mode===k)?.fps>=a.fps*B.gain;
  let detail;
  if(!info.cargo || !info.fork || tests.some(r=>r.n<B.minFrames))detail=L('路线没跑全，请再测一次。','Incomplete route. Run the check again.');
  else if(cap===PACE.low)detail=L('游戏锁在 30 帧，一拍就超过了门槛。','The 30 fps cap puts each frame above the threshold.');
  else if(slow.some(f=>f.pg))detail=L('慢帧遇到新程序，先查首次绘制。','New programs appeared in slow frames. Check first draws.');
  else if(change)detail=L('三次走位波动大，对照结果不稳。','The three walks varied. Comparisons are uncertain.');
  else if(gain('G'))detail=L('藏掉界面后明显加快。','Hiding the interface helped.');
  else if(gain('F'))detail=L('宽高减半后明显加快。','Halving width and height helped.');
  else if(gain('B'))detail=L('停掉逻辑后明显加快。','Pausing game updates helped.');
  else if(losses && slow.filter(f=>f.update+f.submit<f.ms*B.busy).length>=losses*B.busy)detail=L('慢帧多在函数外，含等屏幕。','Most slow frames spent time outside the game, including display waits.');
  else if(losses || below)detail=L('这档吃力，可以试试自动画质。','This setting is demanding. Try Auto.');
  else detail=L('三段实玩都跑完了。','All three play tests finished.');
  return {why,detail,sharp:false};
}
// 三次 A 取中位，首尾差得大就不把先后顺序误判成某个开关的收益。
export function diagnosis(rows,info,log) {
  const get=k=>rows.find(r=>r.mode===k), base=rows.filter(r=>r.mode==='A'), a=base.slice().sort((x,y)=>x.fps-y.fps)[1];
  const play=get('N'), big=get('L'), g=get('G'), stable=r=>r?.n>=B.minFrames && r.fps>=PACE.cap*B.stable && r.slow<=B.slow && r.over<=r.n*B.slack && !r.stalls;
  const sharp=info.sound!==false && info.full!==false && info.cap>=PACE.cap && base.every(stable) && stable(play) && stable(big) && !get('M').stalls && big.pixels>=a.pixels*B.double**2*B.stable && play.pixels>=a.pixels*B.stable && info.cargo>0;
  const change=base.some(r=>Math.abs(r.fps-a.fps)>a.fps*B.drift || r.slow>a.slow*B.gain && r.slow>B.slow);
  if(get('Q') || get('R'))return liveVerdict(rows,info,log,a,change);
  const data=log.filter(f=>f.key==='N'), linked=data.some(f=>f.pg), outside=data.filter(f=>f.update+f.submit<f.ms*B.busy);
  let why;
  if (!info.cargo) why=L('这趟没装上钞票，实玩需复测。','No cash delivered. Repeat the play test.');
  else if (info.cap===PACE.low && !change) why=verdict(Array.from('ABCDEFGHIJ',k=>k==='A'?a:get(k)),info);
  else if (change) why=L('三次正常画面波动大，不能单看开关。','Normal runs vary. Switch comparisons are uncertain.');
  else if (linked) why=L('真玩慢帧遇到新程序，先查首次绘制。','New programs appeared in slow play frames. Check first draws.');
  else if (g.slow*B.gain<a.slow && a.slow>B.slow && g.fps>=a.fps) why=L('藏界面后慢帧缩短，先查网页绘制。','Hiding UI shortened slow frames. Check page painting.');
  else if (!stable(play) && info.cap===PACE.cap && outside.length && outside.length>=data.length*B.busy) why=L('真玩慢帧多在函数外，含等屏幕。','Most slow play frames spent time outside the game, including display waits.');
  else if (stable(a) && !stable(play)) why=L('走位平稳，真搬钱时有掉帧。','The walk is steady. Moving cash drops frames.');
  else if (stable(a) && get('M').stalls) why=L('正常画面平稳，破门有停顿。','Normal play is steady. The break-in stalls.');
  else why=verdict(Array.from('ABCDEFGHIJ',k=>k==='A'?a:get(k)),info);
  if (info.manual) return {sharp:false,why,detail:stable(a) && stable(play) ? L('你选的这档跑得动。','Your chosen quality runs well.') : L('这档吃力，建议画质改成自动。','This quality is heavy. Try Auto.')};
  return {sharp,why,detail:sharp ? L('还有余量，可再清晰一档。','Headroom for one sharper step.') : L('暂不建议再清晰一档。','Keep current resolution for now.')};
}

// 复制出去的慢帧别太长：真玩和其他项各留最慢的一批，再按先后排
const pick = log => [...Array.from('NQR',k=>log.filter(f=>f.key===k)),log.filter(f=>!live(f.key))].flatMap((l,i)=>l.sort((a,b)=>b.ms-a.ms).slice(0,B.copy[+(i===3)])).sort((a,b)=>a.sec-b.sec);
function report({ui,engine}, {rows,entry,info,log}) {
  const title=L('流畅度体检 3','Performance check 3'), d=diagnosis(rows,info,log), device=machine(engine,info);
  const sec=fixed(entry.seconds), worst=round(entry.worst), n=entry.stalls, span=info.arrival/1000;
  const timing=[L(`进银行 ${sec} 秒`,`Entry ${sec}s`),L(`前 ${span} 秒 >${B.stall}ms 共 ${n} 帧 · 最长 ${worst}ms`,`First ${span}s · ${n} over ${B.stall}ms · Max ${worst}ms`),
    L(`装车 ${info.cargo} 捆`,`${info.cargo} bundles loaded`),info.sound?L('声音开','Audio on'):L('声音未开启','Audio off'),L(`共 ${round(info.seconds)} 秒`,`${round(info.seconds)}s total`)];
  const first=info.streetFirst;
  if(first)timing.push(L(`老街首帧 ${fixed(first.ms)}ms · 新程序/几何/贴图 ${first.pg}/${first.geo}/${first.tex}`,`Street first frame ${fixed(first.ms)}ms · new programs/meshes/textures ${first.pg}/${first.geo}/${first.tex}`));
  const screens=mean(rows.filter(r=>r.mode==='A').map(r=>r.screens)).toFixed(2);
  timing.push(L(`这一档每帧约画 ${screens} 遍屏幕`,`About ${screens} screens per frame at this setting`));
  timing.push(info.fork ? L('已驶入岔路','Fork taken') : L('未驶入岔路','Fork missed'));
  if(!info.msaa)timing.push(L('这一档已关抗锯齿','MSAA already off'));
  if (!info.full) timing.push(L('简短破门','Short intro'));
  const heads=[L('项目','Test'),L('帧率','FPS'),L('慢5%','Tail'),L('更新耗时','Logic'),L('提交','Submit'),L('绘制','Draw'),L('千面','k tris'),L('百万像素','MP'),`>${B.slow}`,`>${B.stall}`];
  const note=L('慢 5% 看平均间隔 · 毫秒 · 末两列为超时帧数','Tail = mean of slowest 5% · ms · Last two columns count frames');
  const names=labels.slice(); if (!info.shadow) names[4]=L('已无投影','Shadows off');
  const data=rows.map(r=>[names[(modes+'LMNOPQR').indexOf(r.mode)],fixed(r.fps),fixed(r.slow),fixed(r.update),fixed(r.submit),round(r.calls),fixed(r.tris/1000),(r.pixels/1e6).toFixed(2),r.over,r.stalls]);
  const detail=rows.map(r=>live(r.mode) && r.n ? L(`清晰度平均 ${round(r.avgS*100)}% · 最低 ${round(r.minS*100)}%`,`Resolution avg ${round(r.avgS*100)}% · min ${round(r.minS*100)}%`) : '');
  const table=h('table',h('thead',h('tr',heads.map(v=>h('th',v)))),h('tbody',data.map(([name,...vals],i)=>h('tr',{className:rows[i].mode},h('th',h('b',rows[i].key),name,detail[i] && h('small',detail[i])),vals.map(v=>h('td',String(v)))))));
  const compareHead=L('同路每百帧漏拍 · 正常 / 藏界面 / 静音 / 冻投影 / 100% 清晰度','Misses per 100 frames · Normal / No UI / Muted / Frozen shadows / 100% resolution');
  const rates=['N','Q'].map(k=>k+'  '+Array.from(B.replay.order,(_,i)=>info.rates?.[k]?.[i]==null?'—':fixed(info.rates[k][i])).join(' / '));
  const slowHead=L('各段最慢帧 · 秒 / 间隔 / 函数内 / 新程序·几何·贴图 / 界面','Worst frames · s / gap / in game / new programs·meshes·textures / UI');
  const line=f=>[f.late ? f.key+L('补热',' warm') : f.key,f.sec.toFixed(2)+'s',fixed(f.ms),fixed(f.update+f.submit),[f.pg,f.geo,f.tex].join('·'),changed(f.mask)];
  const top=Array.from('NQR',k=>log.filter(f=>f.key===k).sort((a,b)=>b.ms-a.ms)[0]).filter(Boolean);
  const slow=h('div.bench-slow',h('b',top.length?slowHead:L(`没有超过 ${B.slow} 毫秒的帧`,`No frames over ${B.slow} ms`)),top.map(f=>h('div',line(f).map(v=>h('span',v)))));
  // 显示最慢的几帧。复制时保留完整时间顺序，别让对照项把真玩的慢帧挤掉。
  const phases={shadow:L('投影后','After shadows'),main:L('主画面后','After scene'),post:L('后期后','After post')};
  const notes=engine.safety.notes?.map(n=>n.replace(/^gl · (shadow|main|post) · /,(_,key)=>'gl · '+phases[key]+' · '));
  const raw=[title,d.why,d.detail,timing.join(' · '),note,heads.concat(L('采样帧数','Frames'),'P95 ms',L('三角形','Triangles'),L('像素','Pixels'),L('预热程序','Warm programs'),L('补热程序','Late programs')).join('\t'),
    ...data.map((row,i)=>{const r=rows[i];return [r.key+' '+row[0]+(detail[i]?' '+detail[i]:''),...row.slice(1),r.n,fixed(r.p95),round(r.tris),round(r.pixels),r.warm??'—',r.late??'—'].join('\t');}),
    compareHead,...rates,
    ...(notes?.length ? [L(`画面出错 ${engine.safety.count} 次`,`Render errors ${engine.safety.count}`),...notes] : []),
    device.join(' · '),L(`实玩画质 ${info.playLevel} 级`,`Play quality L${info.playLevel}`),slowHead+' · '+L(`更新 / 提交 / 函数外（含等待） / 清晰度 s / 主角 x / z · 共 ${log.length} 帧，每段实玩列最慢 ${B.copy[0]} 帧，其余列最慢 ${B.copy[1]} 帧`,`Logic / submit / outside (incl. waits) / scale s / player x / z · ${log.length} in all. Slowest ${B.copy[0]} per play test and ${B.copy[1]} of the rest`),
    L('末列为实玩提交明细 · 投影前 / 投影 / 场景其余 / 后期等（毫秒） / 缓冲新建、更新（字节） / 纹理更新像素','Play submit breakdown at end · prep / shadows / rest of scene / post etc. (ms) / buffer allocated, updated (bytes) / texture pixels updated'),
    ...pick(log).map(f=>line(f).concat(fixed(f.update),fixed(f.submit),fixed(Math.max(0,f.ms-f.update-f.submit)),f.s.toFixed(2),fixed(f.x),fixed(f.z),...(f.main==null?[]:[fixed(f.prepare),fixed(f.shadows),fixed(f.main),fixed(f.post),f.alloc,f.bytes,f.texels])).join('\t'))].join('\n');
  const body=h('div.bench-sheet',h('strong',d.why,' ',h('em',d.detail)),h('div.bench-time',timing.map(line=>h('span',line))),table,h('div.bench-note',note,h('div',compareHead),rates.map(t=>h('div',t))),slow,h('div.bench-info',device.map(v=>h('span',v))));
  return new Promise(resolve=>{
    ui.modal({ title,cls:'bench-result',body,buttons:[{text:L('复制文字','Copy text'),act:()=>{copy(raw,body.closest('.modal').querySelector('.btn'));return false;}},{text:L('回老街','Back to Old Street'),kind:'ghost'}],onclose:resolve });
  });
}

async function testBank(game,signal,at) {
  const { ui,engine:e,input,audio,cur } = game, song = audio._wantMusic, layers = audio._wantLayers, bot = input.bot;
  const street = [...ui.screen.childNodes], hud = [...ui.hud.childNodes], restore = borrow(game), quality = holdQuality(e);
  try {
    game.ctx.debug=false;
    e.fixedView=true;const out=await measure(game,signal,at,B.live);
    if (!out || signal.stop) return;
    await play(game,signal,at,out);
    return out;
  } finally {
    // 借回场景也要落幕。还原画质会重建后期，重新分批传资源，完整提交后再揭幕。
    const back=async()=>{
      try { await game.cur?.exit?.(); } finally {
        restore(); game.root.dataset.scene=game.name; input.setLayout(null); input.bot=bot;
        ui.hud.replaceChildren(...hud); ui.screen.replaceChildren(...street); ui.fx.replaceChildren(); ui.toasts.replaceChildren(); ui.bannerEl.hidden=true;
        audio.stopLoops(); if (Array.isArray(song)) audio.music(...song); if (Array.isArray(layers) && layers[0]===song?.[0]) audio.layers(...layers); cur._hum(); game._busy();
        quality();
      }
      if(signal.stop)return;
      const {scene,camera}=cur,flex=e.flex;
      try {
        if(e.flexible){e.flex=new Flex();e.flex.enter(flex.key,'street',false);}
        await e.warm(scene,camera,[],true);
        if(signal.stop)return;
        await raf();e.render(scene,camera,0);await raf();
      }finally{e.flex=flex;}
    };
    if(signal.stop)await back();else await ui.wipe(back);
  }
}

export async function checkup(game,at) {
  game.audio.unlock();
  await import('./bench.css');
  const {ui,engine:e,badge} = game, was = badge.hidden, msg = h('b',{'aria-live':'polite'});
  const signal = {
    progress(n,all) { msg.textContent = game.audio.ctx?.state==='suspended' ? L('轻触开启声音','Tap to enable sound') : L(`体检中 ${n}/${all}，别碰屏幕`,`Testing ${n}/${all} · Please don't touch`); },
    hide() { panel.classList.add('bare'); }, show() { panel.classList.remove('bare'); },
  };
  const cancel = () => { signal.stop='cancel'; msg.textContent=L('正在回老街…','Returning to town…'); };
  const panel = h('div.bench-running.no-game',h('div',msg,h('button.btn.ghost',{type:'button',onclick:cancel},L('取消','Cancel'))));
  const key = ev => { if (ev.code==='Escape') cancel(); ev.preventDefault(); ev.stopImmediatePropagation(); };
  // 网址直达时 WebKit 可能还在等第一次触摸。允许解锁声音，不把这一下当跳过演出。
  const tap = ev => { game.audio.unlock(); ev.stopImmediatePropagation(); };
  const reset = () => { signal.stop ||= 'restart'; }, visibility = () => { if (document.hidden) reset(); };
  const resize = () => { if (e.w!==signal.w || e.h!==signal.h) reset(); };
  let result,timer;
  ui.closeAll(); game.root.append(panel); badge.hidden=true;
  addEventListener('pointerdown',tap,true); addEventListener('keydown',key,true); addEventListener('pagehide',reset); document.addEventListener('freeze',reset); document.addEventListener('visibilitychange',visibility);
  e.onResize.add(resize); e.canvas.addEventListener('webglcontextlost',reset);
  try {
    do {
      while ((document.hidden || game.warming) && signal.stop!=='cancel') await raf();
      if (signal.stop==='cancel') break;
      msg.textContent=signal.stop ? L('重新体检中，别碰屏幕','Restarting · Please don’t touch') : L('体检中，正在进银行，别碰屏幕','Entering the bank · Please don’t touch');
      if (signal.stop) at=performance.now();
      Object.assign(signal,{stop:null,w:e.w,h:e.h});
      // 极慢设备若连进场都超时，走同一条收场路径，不能拿残缺的样本当完整体检。
      clearTimeout(timer);timer=setTimeout(()=>{signal.stop ||= 'timeout';},Math.max(0,at+B.live.limit-performance.now()));
      result=await testBank(game,signal,at);
      if(result && !signal.stop){
        const n=result.rows.length+1;signal.progress(n,n);
        // 借回原来的街和镜头，只推进街景、路人和特效，不推进任务或操作存档。
        const s=game.cur,flex=e.flex;
        if(e.flexible){e.flex=new Flex();e.flex.enter(flex.key,'street',false);e.flex.move(flex.level);}
        try {
          await segment(game,signal,at,result,'R',{update(dt){
            if(s.indoor)s.indoor.update(dt);
            else {s.town.update(dt,s.lens);s.light.update(dt);s.folk.update(dt,s.lens);s.fx.update(dt);}
          }},B.street);
        } finally {e.flex=flex;}
        result.info.seconds=(performance.now()-at)/1000;
      }
    } while (signal.stop==='restart');
  } finally {
    clearTimeout(timer);panel.remove(); e.onResize.delete(resize); e.canvas.removeEventListener('webglcontextlost',reset);
    removeEventListener('pointerdown',tap,true); removeEventListener('keydown',key,true); removeEventListener('pagehide',reset); document.removeEventListener('freeze',reset); document.removeEventListener('visibilitychange',visibility);
    badge.hidden=was; ui.root.hidden=false;
  }
  if(signal.stop==='timeout')ui.toast(L('这次体检超时了，没跑完三段。','Check timed out before all three runs finished.'),'bad');
  if (result && !signal.stop) {
    e.render(game.cur.scene,game.cur.camera,0);
    const {info,rows,log}=result;
    e.headroom(info.fast && info.level>=5 && info.playLevel===info.level && diagnosis(rows,info,log).sharp);
    await report(game,result);
  }
}
