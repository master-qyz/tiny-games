// node tools/kit/fumble.mjs [horn|wok+tray|road] [--seed=5] [--log=../steps.jsonl]
// 不清场、不改钟、不传送。空手也带正常伙计；闪光弹是标配，空手对照全程不按。
// 每行日志是一帧，按键串写到出错为止（帧号、按下、松开）。出错率按出错的按下次数去重。
import '../sim/quick.mjs';
import {createWriteStream} from 'node:fs';
const start=performance.now(), args=process.argv.slice(2), arg=k=>args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1], only=args.find(a=>!a.startsWith('--') && a!=='all');
const log=arg('log') && createWriteStream(arg('log')), {launch}=await import('../sim/page.mjs');
const g=await launch({params:'scene=heist&debug&fresh&noloop&norender&nobatch&q=low',init:'Object.defineProperty(navigator,"webdriver",{value:true})'}), V=__vr, I=V.input;
const {Bot}=await __imp('/tools/bots/bank.js'), {ITEMS,TOOL_KEYS}=await __imp('/src/data/kit.js'), {makeRng}=await __imp('/src/core/util.js');
const {cargoPay}=await __imp('/src/game/settle.js');
const packs=['bare',...Object.keys(ITEMS),'flash','tray+wok+tramp','hammer+horn','cape+tramp','tray+vacuum','steth+horn','jack+wok+twin'];
const hz=8, dt=1/hz, round=x=>+x.toFixed(2), dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z), summary={}, codes={action:'KeyE',throw:'Space',tool:'KeyQ',tool2:'KeyR',tool3:'KeyC',flash:'KeyG'}, pad={action:0,throw:2,tool:3,tool2:5,tool3:8,flash:11};
const poll=I.pad.poll, keys=Object.keys(codes), mark=(id)=>summary[id]??={press:0,bad:0,why:{},said:{},income:[],bell:0,matched:0}, nop=()=>{};
function controls(device) {
  const was={}, D={on:true,x:0,y:0,lx:0,ly:0,lt:0,now:new Uint8Array(16),hit:()=>false};
  I.releaseAll(); I.use(device); I.pad.poll=device==='pad'?()=>D:poll; I.bot=null;
  return b=>{
    const p=[], changes=[];
    for(const [i,k] of keys.entries()) {
      const on=!!b[k]; if(!!was[k]===on) continue;
      if(on) p.push(k); changes.push((on?'+':'-')+k); was[k]=on;
      if(device==='kbm') document.body.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code:codes[k],bubbles:true}));
      if(device==='touch') I.tb[k].dispatchEvent(new PointerEvent(on?'pointerdown':'pointerup',{pointerType:'touch',pointerId:i+1}));
      if(device==='pad') D.now[pad[k]]=+on;
    }
    // 方向用司机的连续向量，六个键各走自己的设备入口。
    const m=b.move||{x:0,y:0}; if(device==='pad') { D.x=m.x; D.y=m.y; D.now[4]=+!!b.run; }
    else Object.assign(I.stick,{active:true,...m,run:!!b.run});
    return {p,changes};
  };
}
function record(S,pack,seed,device) {
  const send=controls(device), seq=[], last=new Map(), heard=[], toast=S.ui.toast, float=S.ui.floatAt, road=!!S.api.parcel, pop=S.pops?.say;
  const say=road?'floatVan':'floatP', speak=S[say], requests=[];
  S[say]=function(s,...args){ requests.push(s); return speak.call(this,s,...args); };
  S.ui.floatAt=(p,c,s,k)=>heard.push([s,k,p.x,p.z]); S.ui.toast=s=>heard.push([s,'toast']);
  if(road) S.pops.say=(s,k)=>heard.push([s,k]);
  let f=0, row, button, blamed=new Set(), by, prev;
  function issue(s,k=button) {
    if(!by || !k) return;
    const m=mark(by); if(!blamed.has(k)) { m.bad++; blamed.add(k); }
    row.errors??=[]; if(row.errors.includes(s)) return; row.errors.push(s);
    m.why[s]=(m.why[s]||0)+1; if(m.why[s]===1) { console.log('疑点',by,seed,device,s,seq.join(' '),JSON.stringify(row)); }
  }
  return {
    step(b,id,read,focus) {
      const {p,changes}=send(b), state=read(), n=changes.join('');
      if(n) seq.push(f+n);
      const label=Object.fromEntries(keys.map(k=>[k,I.tb[k]._t||''])), target=focus?.kind || focus || '', pos=road?S.van:S.player.pos;
      row={pack,seed,device,f:f++,t:round(S.t),at:[round(pos.x),round(road?pos.s:pos.z)],move:b.move,run:b.run,keys:keys.filter(k=>b[k]),press:p,target,verb:focus?.verb,sub:focus?.sub,label};
      if(p.length) { button=p[0]; by=id; blamed=new Set(); const m=mark(by); m.press+=p.length; if(S.alarm) m.bell+=p.length; }
      heard.length=requests.length=0; V.step(road?1/12:dt); row.state=read(); row.changed=row.state!==state; row.said=heard.map(a=>a[0]);
      const muted=requests.filter(s=>!row.said.includes(s)); if(muted.length) row.muted=muted;
      if(p.length) row.mood=p.map(k=>I.tb[k]._m);
      for(const [s,k,x,z] of heard) {
        if(!by || typeof s!=='string' || !road && x!=null && Math.hypot(x-S.player.pos.x,z-S.player.pos.z)>.05) continue;
        const m=mark(by); m.said[s]=(m.said[s]||0)+1;
        if(k==='info' && !/^[-+…一二]/.test(s) && (road || Math.hypot(x-S.player.pos.x,z-S.player.pos.z)<.05)) {
          if(S.t-last.get(s)<3-1e-6) issue('重复 '+s);
          last.set(s,S.t);
          if(!road && /喇叭/.test(s) && !/放下|按住/.test(s) && target!=='horn') issue('远处仍说喇叭');
          if(!road && p.includes('action') && p.length===1 && /走近了才收|到茶盘旁/.test(s)) issue('动作键答非所问');
          if(x!=null && prev && S.t-prev.t<.15 && Math.hypot(prev.x-x,prev.z-z)<.4 && s!==prev.s) issue('提示重叠');
          prev={s,t:S.t,x,z};
        }
      }
      for(const k of p) if(label[k] && !I.btn(k).pressed && (road || S.phase==='play')) issue('按键未送达 '+k,k);
      return row;
    },issue,write(){ if(log) log.write(JSON.stringify(row)+'\n'); },
    end(){ send({}); I.releaseAll(); I.pad.poll=poll; S[say]=speak; S.ui.floatAt=float; S.ui.toast=toast; if(road) S.pops.say=pop; }
  };
}
// 货架、地面、手上、背包、伙计、盘、锅和车厢按原捆数结账。压砖不减捆数。飞行中等落稳再验。
function stock(S,mods) {
  const goods=new Set(), add=q=>{const it=q?.it||q?.item||q;if(it?.id && it.type) goods.add(it);}, all=a=>a?.forEach(add);
  const h=S.player.held;
  all(S.player.bag); all(h?.bars); all(h?.air); all(h?.h); add(h?.top); add(h?.item);
  all(S.items.loose); all(S.run.cargo); all(S.crack.hovers); all(mods.tray?.list); all(mods.wok?.cook?.list);
  for(const w of S.crew.list) { all(w.bag); all(w.hold); }
  const totals={cash:0,gold:0,coin:0,jewel:0,painting:0,trophy:0,bond:0,watch:0,diamond:0,ledger:0,pallet:0,statue:0,atm:0,safe:0,piano:0};
  for(const u of S.level.nooks.list) for(const q of u.items) if(q.type in totals) totals[q.type]++;
  for(const q of S.level.boxes) if(!q.fake && !q.done && q.type in totals) totals[q.type]++;
  for(const q of S.level.cases) if(!q.done) totals.jewel++;
  for(const q of S.level.arts) if(!q.taken) totals.painting++;
  if(S.level.trophy && !S.level.trophy.taken) totals.trophy++;
  // 大件头一回上手才有货号；金像挂钩之后仍在场上，进锅和上车时按同一件算。
  for(const q of S.heavy.list) if(!q.loaded) { if(q.it) add(q.it); else if(q.type in totals) totals[q.type]++; }
  for(const q of S.level.statues) if(q.state!=='loaded') { if(q.it) add(q.it); else totals.statue++; }
  for(const a of S.level.shelves) if(a.type in totals) totals[a.type]+=a.n;
  for(const it of goods) if(it.type in totals) totals[it.type]+=it.n;
  return totals;
}
const floor=t=>t && (['tramp','wok','horn','hook','cartup'].includes(t.kind) || t.kind==='heavy' && ['safe','atm','piano'].includes(t.p?.type));
function check(S,M,r) {
  const X=S.interact, P=S.player, initial=stock(S,M), watch=new Map(), flies=new WeakMap();
  // 换下的货离开车厢，狗没收的货按实际扣价的原件记。撞垛飞出的散钞另计来源。
  S.bus.on('evicted',c=>{ if(c.type in initial) initial[c.type]-=c.n; });
  // 扑车时装不下也换不进的那件会被留在现场。只有这条收尾路径才扣，正常卸货失败仍应留在手里。
  const refused={}, load=S.van.load;
  for(const [o,k] of [[S.carry,'boardAll'],[S.crew,'board']]) {
    const board=o[k]; o[k]=function(...args) {
      S.van.load=function(it,opt){
        const c=load.call(this,it,opt);
        if(!c && it.type in initial) { initial[it.type]-=it.n; refused[it.type]=(refused[it.type]||0)+it.n; }
        return c;
      };
      try { return board.apply(this,args); } finally { S.van.load=load; }
    };
  }
  const scatter=S.carry.scatter, worth=S.take.worth, lay=S.take.lay;
  S.carry.scatter=function(g) {
    const gone=[], n=S.run.seized; S.take.worth=function(it){const v=worth.call(this,it); gone.push({it,v}); return v;};
    try { scatter.call(this,g); } finally { S.take.worth=worth; }
    const seized=S.run.seized-n;
    if(seized && Math.abs(gone.reduce((v,o)=>v+o.v,0)-seized)<1e-5) for(const {it} of gone) if(it.type in initial) initial[it.type]-=it.n;
  };
  S.take.lay=function(type,src,...a){const it=lay.call(this,type,src,...a); if(type==='cash' && S.heavy.list.some(p=>p.src===src)) initial.cash+=it.n; return it;};
  const held=(k,on,time)=>{ if(!on) watch.delete(k); else if(!watch.has(k)) watch.set(k,S.t); else if(S.t-watch.get(k)>time) r.issue(k); };
  return (row,b,was)=>{
    if(S.phase!=='play') {
      row.stock=stock(S,M); row.due={...initial}; row.refused=refused;
      for(const k in initial) if(initial[k]!==row.stock[k]) r.issue('收尾账不平 '+k);
      return;
    }
    const cur=X.cur, keys=row.press, h=P.held;
    if(keys.includes('action') && row.label.action && row.target && row.verb && row.mood?.[keys.indexOf('action')]==='hot' && !row.changed && !row.said.length && !row.muted && !S.audio.denied && !X.active && !X.spec && !P.busy && !P.grab && !S.crack.lock && cur?.rd===1 && !S.carry.toss.on) r.issue('动作没回应');
    // 水滴和票签沿用 HUD 算出的矩形。无头页没有实际排版时不猜字宽。
    const H=S.hud, tip=H.tipR, body=H.body, area=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
    held('提示挡住人',tip && !H.e.tip.hidden && area(tip,body)>200,.6);
    held('指针挡提示',tip && H.placed?.some(a=>a!==tip && area(tip,a)>200) && [H.e.goal,H.e.arrow,H.e.mark].some(e=>!e.hidden && !e._cv),.6);
    if(keys.includes('action') && was && floor(cur) && was!==cur && !h?.drive && !P.grab && !P.busy) r.issue('抢走 '+was.kind);
    const need=/盘里剩 (\d+) 格，这件要 (-?\d+) 格/.exec(row.said.join()+' '+row.sub);
    if(need && +need[1]>=+need[2]) r.issue('格数不符');
    if(keys.includes('action') && row.target==='door' && h?.kind==='tray' && /放下茶盘/.test(row.verb)) r.issue('端盘挡开门');
    if(keys.includes('action') && row.target==='horn' && row.label.action==='放喇叭' && M.horn.down) r.issue('捡回仍写放下');
    if(keys.includes('action') && X.active?.kind==='horn' && X.active===M.horn?.set && P.speed>1 && X.list.some(t=>t.sh?.n && X.dist(t,P.pos)<=t.r)) r.issue('放喇叭挡连扫');
    const idle=!P.grab && !P.busy && !S.crack.lock;
    for(const k of keys) if((TOOL_KEYS.includes(k) || k==='flash') && row.label[k] && !row.changed && !row.said.length && !row.muted && !I.tb[k].classList.contains('off') && I.tb[k]._m==='hot' && idle) r.issue('按了没反应 '+k,k);
    held('手没松开',P.busy?.stay && !S.crack.lock && !P.grab,6);
    held('慢镜头没停',V.timeScale<.99 && !S.crack.lock,6);
    held('钟没恢复',S.mult.t.clock?.pair && (S.alarm || S.t>S.api.kit.clockEnd),1);
    held('盘已放下还慢',M.tray && !M.tray.held && (S.mult.t.cam?.tray || S.mult.t.move?.tray || P.glide===M.tray.glide),1);
    held('镜头没归位',!Number.isFinite(S.camera.position.x+S.camera.position.z) || Math.abs(S.camera.rotation.z)>.2 && Math.abs(S.camera.rotation.z)<1,3);
    held('过道卡住',idle && !h?.drive && Math.hypot(b.move.x,b.move.y)>.55 && P.speed<.2,2);
    for(const f of S.items.fly) { if(!flies.has(f)) flies.set(f,S.t-f.t); if(S.t-flies.get(f)>f.dur+1) r.issue('飞货没落地'); }
    if(row.f%hz===0) {
      const a=stock(S,M); row.stock=a; row.due={...initial};
      for(const k in initial) held('账不平 '+k,!S.items.fly.length && !M.wok?.cook && !S.crack.hovers.length && a[k]!==initial[k],3);
      if(new Set(S.run.cargo.map(c=>c.item)).size<S.run.cargo.length) r.issue('重复装车');
      for(const key of TOOL_KEYS) {
        const m=M[S.run.kit[key]]; if(!m) continue;
        const label=m.label?.('tool');
        held('按钮一直灰 '+key,idle && label && !label.busy && I.tb[key]._m==='idle',1);
      }
    }
    for(const [id,m] of Object.entries(M)) {
      const down=m.st==='down' || id==='horn' && m.down || id==='tray' && !m.held && !m.idle;
      if(!down) continue;
      const q=id==='tray'?m.at:id==='horn'?m.pick:m, obj=id==='tray'?m.view.disk:m.o;
      if(obj && !obj.visible && !m.cook && !m.fall) held('摆了看不见 '+id,true,1); else watch.delete('摆了看不见 '+id);
      const key=TOOL_KEYS.find(k=>S.run.kit[k]===id);
      if(key && keys.includes(key) && dist(P.pos,q)>10 && row.said.some(s=>/走近|走到茶盘/.test(s)) && S.tut.goal?.ic!==id && S.hud.e.goalI.querySelector('svg')?.dataset?.icon!==id && S.hud.guide?.ic!==id) r.issue('找不到 '+id);
    }
  };
}
// 空手局留下同一批位置、朝向和可用目标。再在当前局去掉脚下道具重问，排除已经被伙计搬空的架子。
function base(X,P,ref) {
  const t=X.cur; if(P.held?.drive) return null;
  if(t?.rd===1 && !floor(t) && ref.has(tag(t,P.pos))) return t;
  if(!floor(t)) return null;
  const list=X.list; X.list=list.filter(q=>!floor(q)); X.cur=null;
  let a; try { a=X._best(P.pos,Math.sin(P.yaw),Math.cos(P.yaw)); } finally { X.list=list; X.cur=t; }
  return a?.rd===1 && ref.has(tag(a,P.pos)) ? a : null;
}
const tag=(t,p)=>[t.kind,round(t.x),round(t.z),round(p.x),round(p.z)].join('/');
async function bank(pack,seed,device,ref) {
  const items=['bare','flash'].includes(pack)?[]:pack.split('+'), place=seed%2?'savings':'museum';
  await V.debug.start({ch:6,place,seed,gear:{backpack:1},first:false,kit:{items,lv:Object.fromEntries(items.map(id=>[id,2]))}});
  const S=V.cur, P=S.player, X=S.interact, K=S.run.kit, bot=new Bot(S,{take:11,leave:3,over:8}), rnd=makeRng(seed), r=record(S,pack,seed,device);
  const M=Object.fromEntries(S.mods.list.filter(m=>m.id.startsWith('kit/')).map(m=>[m.id.slice(4),m])), audit=check(S,M,r), choices=TOOL_KEYS.filter(k=>K[k]);
  const play=S.audio.play, old=V.finishHeist; let used=0, alarm=0, next=1, n=0, hold=0, key, second=-1, sweep=false, door=false, box=false, ended=false;
  // 不画骨骼和粒子，标签逐帧更新，完整面板每半秒一次。
  for(const w of [P,...S.crew.list,...S.guards.list]) { if(w.ch) w.ch.animate=nop; if(w.fan) w.fan.update=nop; }
  S.fx.update=S.fx.emit=S.light.update=nop;
  const hud=S.hud, draw=hud.update.bind(hud); let gap=0;
  hud.update=d=>{ if((gap+=d)>=.5  || S.haz.flashes!==hud._flashes) { draw(gap); gap=0; } else hud._tip(d); };
  S.bus.on('tool',()=>used++); V.finishHeist=()=>ended=true; S.audio.play=function(k,...a){if(k==='deny') this.denied=true; return play.call(this,k,...a);};
  const read=()=>[S.phase,X.active?.kind,X.spec?.q?.ic,P.busy?.action,P.held?.kind,P.bag.length,S.run.cargo.length,S.haz.flashes,used,M.horn?.uses,M.horn?.down,S.run.drills,S.crack.lock?.pin,M.tray?.list.length,M.wok?.st,M.tramp?.st,M.cape?.st,M.hammer?.raising].join('/');
  // 先去最近的货架，再按熟手的寻路回车。扫到一半动道具，之后忘收、试着找回来。
  const near=a=>a.sort((a,b)=>dist(P.pos,a)-dist(P.pos,b))[0], rack=near(X.list.filter(t=>t.sh?.type==='cash' && !S.areas.under(t.x,t.z))), lock=near(X.list.filter(t=>t.kind==='door' && !t.gone)), safe=near(X.list.filter(t=>t.kind==='box' && !S.areas.under(t.x,t.z)));
  let retry=null;
  try {
    for(let f=0;f<180*hz && !ended && S.phase==='play';f++) {
      const b=bot.step(dt), t=X.cur, move=q=>bot.goto(b,q.x,q.z,{run:true,near:.5}), free=!P.grab && !P.busy && !S.crack.lock;
      b.flash=false;
      if(!S.alarm && free) {
        if(S.t<6 && rack?.sh.n && (!P.held || P.held.kind==='tray') && P.room('cash')) {
          if(t?.sh?.type==='cash') { b.action=true; b.move={x:0,y:0}; }
          else { move(rack); b.action=dist(P.pos,rack)<2.4; }
        } else if(!door && lock && !lock.gone && (P.held?.kind==='tray' || P.held?.kind==='sack' || P.bag.length) && S.t<12) {
          if(t?.kind==='door') { b.action=!I.btn('action').down; door=b.action; } else move(lock);
        } else if(!box && !P.room('cash') && safe && !safe.gone && S.t<22) {
          if(t?.kind==='box') { b.action=!I.btn('action').down; box=b.action; } else move(safe);
        } else if(retry && S.t<retry.end) {
          const q=retry.q; if(!retry.pressed && dist(P.pos,q)<1 && !I.btn(retry.key).down && S.grid.los(P.pos.x,P.pos.z,q.x,q.z,0)) {
            b[retry.key]=true; b.move={x:0,y:0}; retry.pressed=S.t;
          } else if(!retry.pressed) move(q);
        }
        if(P.held?.kind==='tray' && S.t>12 && !retry) b[choices.find(k=>K[k]==='tray')]=true;
        if(P.held?.drive && bot.stuck>.6) b.action=true;
      }
      if(!sweep && X.active?.sh && P.bag.length) { next=f; sweep=true; }
      if(S.alarm && !alarm) { alarm=f; next=f; }
      if(f>=next && f>1) {
        key=choices[n++%choices.length] || (pack==='flash'?'flash':'action');
        hold=K[key]==='hammer' && n%2 ? hz : key==='action' && !S.alarm && rnd()<.5 ? 8 : 1;
        second=hold===1?f+2:-1; next=f+Math.floor((S.alarm?1+rnd()*2:3+rnd()*4)*hz);
      }
      if(hold>0 || f===second) { b[key]=true; hold--; }
      if(pack==='flash' && !S.alarm && n>0) b.flash=false;
      if(S.alarm && f%7===0 && S.t-(alarm/hz)<5) b.action=true;
      if(S.alarm && pack==='flash' && S.haz.flashes && S.guards.near(P.pos.x,P.pos.z,4)) b.flash=f%3===0;
      if(pack==='bare' && t?.rd===1) ref.add(tag(t,P.pos));
      if(retry?.pressed && !b[retry.key] && S.t-retry.pressed>.25) retry=null;
      const was=pack!=='bare' && b.action && !I.btn('action').down ? base(X,P,ref):null;
      S.audio.denied=false; const row=r.step(b,pack,read,t);
      if(was) { row.bare=was.kind; mark(pack).matched++; }
      audit(row,b,was);
      if(retry?.pressed && row.press.includes(retry.key)) {
        row.follow=K[retry.key];
        if([...row.said,...row.muted||[]].some(s=>/走近了才收|走到茶盘/.test(s))) r.issue('已走近仍不让收');
      }
      if(!retry && row.said.some(s=>/走近了才收|走到茶盘/.test(s)) && S.t<60) {
        const key=row.press.find(k=>K[k]), m=M[K[key]]; if(m) retry={key,q:K[key]==='tray'?m.at:m,end:S.t+3};
      }
      r.write();
    }
    if(!alarm || !S.crew.list.length) console.log('覆盖不足',pack,seed);
    // 只算这单银行货款，失手也按结账时的保留比例算，不预支公路和任务奖金。
    const {gross,net:value}=cargoPay(S.state.d,S.run,S.phase==='leaving'); mark(pack).income.push(value);
    console.log('银行',pack,seed,device,round(S.t),S.phase,value,'总货值',gross,'警铃',!!alarm,'伙计',S.crew.list.length,'用时',round((performance.now()-start)/1000));
  } finally { r.end(); S.audio.play=play; V.finishHeist=old; }
}
try {
  V.ui.instant=true;
  if(only!=='road') for(const seed of arg('seed')?[+arg('seed')]:[5,22]) {
    const ref=new Set(), device=seed%2?'kbm':'touch';
    for(const [i,id] of packs.entries()) if(!only || id===only || id==='bare') await bank(id,seed,i%3===2?'pad':device,ref);
  }
  if(!only || only==='road') await road();
  for(const [id,m] of Object.entries(summary)) console.log('统计',id,JSON.stringify({...m,rate:round(100*m.bad/m.press),said:Object.entries(m.said).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([s,n])=>[s,round(n*100/m.press)])}));
  if(summary.bare) {
    const mean=m=>m.income.reduce((a,b)=>a+b,0)/m.income.length;
    for(const [id,m] of Object.entries(summary)) if(!id.includes('+') && mean(m)<mean(summary.bare)) console.log('少收',id,mean(m),mean(m)-mean(summary.bare));
  }
  console.log('总用时',round((performance.now()-start)/1000)); if(g.errors.length) throw Error(g.errors.slice(0,3).join('\n'));
} finally { await g.close(); log?.end(); }

// 快递经原来的 take 入队，刻意在冷却、空中、前一件还生效时捡。两键同时带着跑。
async function road(){
  for(const [i,items] of [['hammer','tramp'],['wok','tray']].entries()) {
    const seed=+(arg('seed')||38)+i, device=i?'kbm':'touch';
    await V.go('escape',{run:V.fakeRun('savings',{seed,ch:4,kit:{items,lv:{tramp:3}}})});
    const E=V.cur, P=E.api.parcel, A=E.api.roadkit, r=record(E,'road'+i,seed,device), old=V.finishEscape;
    V.finishEscape=nop;
    let lastUse=-9, prior; const read=()=>[P.bag.join(),P.next,P.shake,P.charge,P.flying,A.all.map(a=>[a.uses,a.dive,a.phase].join('/')).join()].join('|');
    try {
      for(let f=0;f<27*12 && !E.over;f++) {
        const b={move:{x:Math.sin(f/12)*.22,y:0}}, k=['banana','pepper','goose','spring','magnet'][Math.floor((f-36)/36)], q=(f-36)%36;
        if(k && !q) { P.take(k); P.take(k); }
        b.tool=!!(k && [1,3,5,8,16,25,27].includes(q) || f%24===7 || f%24===9 || f%24===11);
        b.tool2=!b.tool && (f%30===1 || f%30===3 || f%30===5);
        const a=A.all[+b.tool2], parcel=b.tool && P.bag[0], before=P.bag.length, active=parcel && ({pepper:P.pepper,magnet:P.magnet,goose:P.flock})[parcel];
        const row=r.step(b,parcel || 'road.'+a.kind,read,parcel || a.kind);
        if(row.press.length) {
          if(active && prior===parcel && E.t-lastUse<.3 && P.bag.length<before) r.issue('连按吃掉第二件');
          if(parcel && before>P.bag.length) { prior=parcel; lastUse=E.t; }
          if(!row.changed && !row.said.length && !row.muted && I.tb[a.key]._m!=='idle' && !parcel && !a.cd && !a.phase) r.issue('按了没反应');
          if(P.bag.length && I.tb.tool._m==='idle') r.issue('快递沿用灰键');
          if(P.bag.length && P.tip && E.tipNow===P.tip && !P.tip.textContent.includes(P.buttons().tool[0].split('\n')[0])) r.issue('提示与队头不符');
          if(E.t>1 && A.all.some(g=>g.tip && E.tipNow===g.tip && g.covered)) r.issue('快递抢了提示位');
          if(E.run.lost<0 || P.returned>E.gross) r.issue('磁铁错账');
        }
        if(a.phase && a.t>10 || a.flying && !E.van.air || P.flying && !E.van.air) r.issue('落地没复原');
        if(!a.phase && !a.cd && a.pan>.1 && a.t>12) r.issue('镜头没复原');
        r.write();
      }
      console.log('公路',seed,round(E.t),A.all.map(q=>[q.kind,q.uses]),[...P.used]);
    } finally { r.end(); V.finishEscape=old; }
  }
}
