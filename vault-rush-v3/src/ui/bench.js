// 猫老板的体检单。只在点按钮或网址带 bench 时加载，不写盘、不发请求上报。
import pkg from '../../package.json' with { type:'json' };
import { h } from '../core/util.js';
import { FrameLog, nextFrame } from '../core/performance.js';
import { State } from '../game/state.js';
import { fresh } from '../game/fresh.js';
import { BENCH as B } from '../data/tune/bench.js';
import { PACE } from '../data/tune/quality.js';
import { L } from '../i18n.js';

const modes = 'ABCDEFGHIJK', labels = [
  L('正常','Normal'), L('只绘制','Draw only'), L('只更新','Logic only'), L('关后期','No post'), L('关投影','No shadows'),
  L('半分辨率','Half res'), L('藏界面','No UI'), L('地面和墙','Floor + walls'), L('只清屏','Clear only'), L('放开上限','Uncapped'), L('旧画法','Old renderer'),
]; // K 只在走新画法时才有
const mean = a => a.reduce((s,n)=>s+n,0) / (a.length || 1), round = Math.round;
export function summary(frames) {
  const gaps = frames.map(f=>f.ms).sort((a,b)=>a-b), n = gaps.length, out = { n, fps:n ? 1000/mean(gaps) : 0, slow:mean(gaps.slice(-Math.ceil(n*B.tail))), p95:gaps[Math.ceil(n*(1-B.tail))-1] || 0 };
  for (const k of ['update','submit','calls','tris','pixels']) out[k] = mean(frames.map(f=>f[k]));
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
  const keys = 'kind scene env look bloom auto quality scale _touch coarse stood saved start ceiling half capped locked cause _fps fps trend probeMs shadowAge trauma shakeT onlearn'.split(' ');
  const old = Object.fromEntries(keys.map(k=>[k,e[k]])), kick = {...e.kick}, hold = {...e.hold}, hole = e.post.hole.clone();
  e.onlearn = null; e._fps = {}; e.stood = {...e.stood}; e.saved = {...e.saved};
  if (!e.auto) e.setQuality('auto');
  return () => {
    Object.assign(e,old); Object.assign(e.kick,kick); Object.assign(e.hold,hold); e.post.hole.copy(hole);
    e.onEnv?.(e.env); e._apply(); e.calm = performance.now()+PACE.warm;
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
  if (mode==='H') return bare(game.cur);
  if (mode==='K') { e.swap(false); return () => e.swap(true); }
  // 关掉投影图的绘制，也让 three 切换到不采样阴影的着色器。
  if (mode==='E' && on) {
    const lights = []; sm.enabled=false;
    game.cur.scene.traverse(o=>{ if (o.isLight && o.castShadow) { lights.push(o); o.castShadow=false; } });
    return () => { sm.enabled=on; for (const l of lights) l.castShadow=true; };
  }
  if (mode==='F') { e.scale *= B.half; e.resize(true); }
  if (mode==='G' || mode==='I') game.ui.root.hidden=true;
  return () => {
    game.ui.root.hidden=false; sm.enabled=on;
    if (e.scale!==scale && mode==='F') { e.scale=scale; e.resize(true); }
  };
}

function frame(game,mode,ms,route) {
  const e = game.engine, r = e.renderer, i = r.info, dt = ms/1000, logic = mode!=='B' && mode!=='I';
  const t = performance.now();
  if (logic) { route.walk(); game.step(Math.min(B.maxStep,Math.max(B.minStep,dt))); }
  const u = performance.now(), draw = mode!=='C', reset = i.autoReset;
  i.autoReset=false; i.reset();
  try {
    if (mode==='I') { r.setRenderTarget(null); r.clear(); }
    else if (draw) e.render(game.cur.scene,game.cur.camera,Math.min(B.maxDraw,dt),mode==='D');
  } finally { i.autoReset=reset; }
  return { ms, update:logic ? u-t : 0, submit:draw ? performance.now()-u : 0, calls:i.render.calls, tris:i.render.triangles, pixels:draw ? e.pw*e.ph : 0 };
}

const raf = () => new Promise(ok=>requestAnimationFrame(ok));
export async function measure(game,signal,at) {
  const e = game.engine, rows = [], raw = [];
  let route;
  game.ctx.prepareBank = s => { route=stage(s); route.reset(); };
  await game.start(B.job);
  if (signal.stop) return;
  const s = game.cur, opened = performance.now(), entry = { seconds:(opened-at)/1000, stalls:0, worst:0 };
  if (s.phase!=='play') throw new Error('bank not ready');
  let due = 0, last = opened;
  while (!signal.stop && last-opened<B.arrival) {
    const t = await raf(); if (signal.stop) return;
    if (t<=last) continue;
    const next = nextFrame(t,due,e.limit); if (!next) continue;
    due=next; const ms = t-last; last=t;
    if (ms>B.stall) { entry.stalls++; entry.worst=Math.max(entry.worst,ms); }
    const f = frame(game,'A',ms,route); e._adapt(ms/1000,f.update+f.submit);
  }
  const info = { cap:e.limit, locked:e.locked, shadow:e.renderer.shadowMap.enabled, level:e.level, quality:e.tier, fast:!!e.fastPath };
  const list = e.fastPath ? modes : modes.slice(0,-1);
  for (const mode of list) {
    if (signal.stop) return;
    signal.progress(rows.length+1,list.length);
    const restore = change(game,mode);
    try {
      const samples = []; due=0;
      // B 停在上一轮最后一帧；其余各项重新走同一段。G 预热时先提示，正式计数时连提示也藏掉。
      if (mode!=='B') route.reset();
      const start = performance.now(); let prev = 0, from = 0, pending; last=start;
      while (!signal.stop) {
        const t = await raf(); if (signal.stop) return;
        if (t<=last) continue;
        if ((mode==='C' || mode==='I') && prev && prev-start>=B.warm) raw.push(t-prev);
        prev=t;
        if (mode!=='J') { const next = nextFrame(t,due,info.cap); if (!next) continue; due=next; }
        // 间隔属于上一次送出的帧。个别机器第一次编译直出着色器会吃掉整秒，等它过去再量足四秒。
        const first = last===start, ms = t-last; last=t;
        if (pending) { pending.ms=ms; samples.push(pending); }
        if (from && t-from>=B.round-B.warm) break;
        if (!from && !first && t-start>=B.warm) { from=t; if (mode==='G') signal.hide(); }
        const f = frame(game,mode,ms,route); if (from) pending=f;
      }
      rows.push(summary(samples));
    } finally { signal.show(); restore(); }
  }
  raw.sort((a,b)=>a-b); const trim = Math.floor(raw.length*B.trim), gap = mean(raw.slice(trim,raw.length-trim)); info.hz=gap ? round(1000/gap) : 0;
  return { rows, entry, info };
}

// 浏览器没有公开面板的物理刷新率。只更新和只清屏时，连跳过的回调也数进去，去掉两头的极端值。
function machine(e,info) {
  const ua = navigator.userAgent, ipad = /iPad/.test(ua) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints>1;
  const ios = ipad || /iPhone|iPod/.test(ua), os = ua.match(/CPU (?:iPhone )?OS ([\d_]+)/)?.[1]?.replaceAll('_','.');
  const engine = (!ios && ua.match(/(?:Chrome|Chromium)\/([\d.]+)/)?.[1]) || '', wk = ua.match(/AppleWebKit\/([\d.]+)/)?.[1], ff = ua.match(/Firefox\/([\d.]+)/)?.[1];
  const browser = [ipad ? 'iPad' : ios ? 'iPhone' : navigator.platform, os, ua.match(/CriOS\/[\d.]+/)?.[0], engine ? 'Blink/'+engine : wk ? 'WebKit/'+wk : ff ? 'Gecko/'+ff : ua.slice(0,30)].filter(Boolean).join(' ');
  let gpu = '';
  try { const gl = e.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL || gl.RENDERER); } catch { /* 隐私设置可能不让读 */ }
  const build = typeof __BUILD_ID__==='string' ? __BUILD_ID__ : L('本地版','Local');
  const q = [L('低画质','Low'),L('中画质','Mid'),L('高画质','High'),L('极致画质','Ultra')][info.quality];
  const lock = info.cap===PACE.low ? L('游戏锁 30','Game cap 30') : info.locked ? L('疑似系统锁 30','Possible OS cap 30') : L(`游戏未锁 30 · 上限 ${info.cap}`,`No 30 cap · Max ${info.cap}`);
  const path = info.fast && !e.safety.reason ? L('触屏加速','Touch acceleration') : L('标准渲染','Standard rendering')+(e.safety.reason ? ' · '+e.safety.reason : '');
  return [`${screen.width}×${screen.height} @${devicePixelRatio}× · ≈${info.hz || '—'} Hz`,browser,gpu || L('显卡未知','GPU unknown'),L(`自动·${q} ${info.level} 级`,`Auto · ${q} L${info.level}`),path,lock,`v${pkg.version} · ${build}`];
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
function report({ui,engine}, {rows,entry,info}) {
  const title = L('流畅度体检','Performance check'), conclusion = verdict(rows,info), device = machine(engine,info);
  const sec = fixed(entry.seconds), worst = round(entry.worst), n = entry.stalls, span = B.arrival/1000;
  const timing = [L(`进银行 ${sec} 秒`,`Entry ${sec}s`), L(`前 ${span} 秒停顿 ${n} 次（>${B.stall}ms）`,`First ${span}s · ${n} stalls over ${B.stall}ms`), L(`最长 ${worst}ms`,`Longest ${worst}ms`)];
  if (rows[10]) timing.push(L(`新画法 ${round(rows[0].fps)} 帧，旧画法 ${round(rows[10].fps)} 帧`,`New renderer ${round(rows[0].fps)} fps, old ${round(rows[10].fps)}`));
  const heads = [L('项目','Test'), L('帧率','FPS'), L('慢 5%','Slow 5%'), L('更新耗时','Logic'), L('提交','Submit'), L('绘制','Draw'), L('千面','k tris'), L('百万像素','MP')];
  const note = L('慢 5% 取平均帧间隔 · 间隔、更新和提交用毫秒','Slow 5% averages the longest gaps · Gaps, logic and submission in ms');
  const names = labels.slice(); if (!info.shadow) names[4]=L('已无投影','Shadows off');
  const data = rows.map((r,i)=>[modes[i]+' '+names[i],fixed(r.fps),fixed(r.slow),fixed(r.update),fixed(r.submit),round(r.calls),fixed(r.tris/1000),(r.pixels/1e6).toFixed(2)]);
  const raw = [title,conclusion,timing.join(' · '),note,heads.concat(L('采样帧数','Frames'),'P95 ms',L('三角形','Triangles'),L('像素','Pixels')).join('\t'),
    ...data.map((row,i)=>row.concat(rows[i].n,fixed(rows[i].p95),round(rows[i].tris),round(rows[i].pixels)).join('\t')),device.join(' · ')].join('\n');
  const table = h('table',h('thead',h('tr',heads.map(v=>h('th',v)))),h('tbody',data.map((row,i)=>h('tr',h('th',h('b',modes[i]),names[i]),row.slice(1).map(v=>h('td',String(v)))))));
  const body = h('div.bench-sheet',h('strong',conclusion),h('div.bench-time',timing.map(line=>h('span',line))),table,h('div.bench-note',note),h('div.bench-info',device.map(v=>h('span',v))));
  return new Promise(resolve=>{
    ui.modal({ title,cls:'bench-result',body,buttons:[{text:L('复制文字','Copy text'),act:()=>{copy(raw,body.closest('.modal').querySelector('.btn'));return false;}},{text:L('回老街','Back to Old Street'),kind:'ghost'}],onclose:resolve });
  });
}

async function testBank(game,signal,at) {
  const { ui,engine:e,input,audio,cur } = game, song = audio._wantMusic, layers = audio._wantLayers, bot = input.bot;
  const street = [...ui.screen.childNodes], hud = [...ui.hud.childNodes], restore = borrow(game), quality = holdQuality(e);
  try {
    return await measure(game,signal,at);
  } finally {
    try { game.cur?.exit?.(); } finally {
      restore(); game.root.dataset.scene=game.name; input.setLayout(null); input.bot=bot;
      ui.hud.replaceChildren(...hud); ui.screen.replaceChildren(...street); ui.fx.replaceChildren(); ui.toasts.replaceChildren(); ui.bannerEl.hidden=true;
      audio.stopLoops(); if (Array.isArray(song)) audio.music(...song); if (Array.isArray(layers) && layers[0]===song?.[0]) audio.layers(...layers); cur._hum(); game._busy();
      quality();
    }
  }
}

export async function checkup(game,at) {
  await import('./bench.css');
  const {ui,engine:e,badge} = game, was = badge.hidden, msg = h('b',{'aria-live':'polite'});
  const signal = {
    progress(n,all) { msg.textContent = L(`体检中 ${n}/${all}，别碰屏幕`,`Testing ${n}/${all} · Please don't touch`); },
    hide() { panel.classList.add('bare'); }, show() { panel.classList.remove('bare'); },
  };
  const cancel = () => { signal.stop='cancel'; msg.textContent=L('正在回老街…','Returning to town…'); };
  const panel = h('div.bench-running.no-game',h('div',msg,h('button.btn.ghost',{type:'button',onclick:cancel},L('取消','Cancel'))));
  const key = ev => { if (ev.code==='Escape') cancel(); ev.preventDefault(); ev.stopImmediatePropagation(); };
  const reset = () => { signal.stop ||= 'restart'; }, visibility = () => { if (document.hidden) reset(); };
  const resize = () => { if (e.w!==signal.w || e.h!==signal.h) reset(); };
  let result;
  ui.closeAll(); game.root.append(panel); badge.hidden=true;
  addEventListener('keydown',key,true); addEventListener('pagehide',reset); document.addEventListener('freeze',reset); document.addEventListener('visibilitychange',visibility);
  e.onResize.add(resize); e.canvas.addEventListener('webglcontextlost',reset);
  try {
    do {
      while ((document.hidden || game.warming) && signal.stop!=='cancel') await raf();
      if (signal.stop==='cancel') break;
      msg.textContent=signal.stop ? L('重新体检中，别碰屏幕','Restarting · Please don’t touch') : L('体检中，正在进银行，别碰屏幕','Entering the bank · Please don’t touch');
      if (signal.stop) at=performance.now();
      Object.assign(signal,{stop:null,w:e.w,h:e.h});
      result=await testBank(game,signal,at);
    } while (signal.stop==='restart');
  } finally {
    panel.remove(); e.onResize.delete(resize); e.canvas.removeEventListener('webglcontextlost',reset);
    removeEventListener('keydown',key,true); removeEventListener('pagehide',reset); document.removeEventListener('freeze',reset); document.removeEventListener('visibilitychange',visibility);
    badge.hidden=was; ui.root.hidden=false;
  }
  if (result && !signal.stop) {
    e.render(game.cur.scene,game.cur.camera,0);
    await report(game,result);
  }
}
