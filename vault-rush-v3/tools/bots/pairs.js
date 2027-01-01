// 同一组摆位、按键用来拍照和做回归。每六帧一个检查点，镜头在外面摆。
import { PAIRS } from '../../src/data/pairs.js';
import { KIT } from '../../src/data/tune.js';
import { space } from '../../src/heist/mods/kit/wok.js';
export function options(id) {
  const {a,b}=PAIRS[id], items=[a,b].filter(k=>k!=='crew');
  return {place:id==='twinWok'?'museum':id.startsWith('jack')?'central':id.startsWith('smash')?'jewel':'savings',gear:{backpack:6},kit:{items,lv:{wok:2,tray:3,hammer:2}},seed:7,ch:6};
}
export function setup(T,id) {
  const S=T.S, P=S.player, I=S.items, v=S.van.at, crew=/^(crew|call)/.test(id), call=id.startsWith('call');
  const plug=k=>T.plug('kit/'+k), W=plug('wok'), A=plug('tray'), B=plug('tramp'), H=plug('hammer'), V=plug('vacuum');
  const key=k=>S.run.kit.tool2===k?'tool2':'tool', cargo=S.run.cargo, ok=[], stock=[], check=(name,v)=>ok.push([name,!!v]);
  T.begin({solo:!crew}); const w=S.crew.list[0];
  if(w) { w.t=50; w.state='idle'; }
  let x=v.x, z=v.rear+5.4;
  T.at(x,z); if(W && !space(S,x,z+1)) {
    for(let d=4;d<10;d+=.5) { T.at(x,v.rear+d); if(space(S,x,v.rear+d+1)) {z=P.pos.z;break;} }
  }
  if(H) {
    const c=S.level.cases[2]; x=c.x; z=c.z-2.4; T.at(x,z);
    if(W) {
      for(let i=0;i<16;i++) {
        const a=i*Math.PI/8;
        if(space(S,x+Math.sin(a),z+Math.cos(a)) && Math.hypot(x+Math.sin(a)-c.x,z+Math.cos(a)-c.z)<3.2) { T.at(x,z,a); break; }
      }
    }
  }
  if(id==='trayWok' || id==='trayBed') {
    const n=W?14:6;
    for(let i=0;i<n;i++) { const {it,h}=T.make(i%4===2?'gold':'cash'); A._add(it,h,P.pos); stock.push(it); }
    if(W) T.bag('cash',29); T.sec(.32);
  }
  if(A && (crew || H)) T.tap(key('tray'));
  if(W || B) { T.tap(key(W?'wok':'tramp')); T.sec(.6); }
  if(H) { T.at(x,z); T.sec(.52,{[key('hammer')]:true}); }
  if(id==='trayWok') check('整盘指引',W.lesson?.told || S.state.d.seen['pair.trayWok']);
  if(id.startsWith('cape')) { const t=W||B;
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8,u=t.x+5*Math.sin(a),v=t.z+5*Math.cos(a);
      if(S.grid.los(u,v,t.x,t.z,.54) && S.grid.los(u,v,x,z,.1)) { const g=T.guard(u,v); g.cool=3; break; }
    } }
  if(id==='jackBed') { const p=S.heavy.list.find(o=>o.type==='atm'); p.x=p.c.x=B.x; p.z=p.c.z=B.z; S.heavy.grab(p); stock.push(p.it); }
  if(V || call) {
    const sh=S.level.shelves.find(s=>s.type==='cash' && s.n>=8);
    sh.x=x+1; sh.z=z; sh.n=8;
    for(let i=0;i<8;i++) { const a=sh.slots[i]; a.set(sh.x,.35+i*.13,z); I.place(sh.h[i],a.x,a.y,a.z,0); }
    if(V) V.src=[{sh,x:sh.x,z,cx:1,sx:0,half:.7}];
    if(call) { T.tap(key('whistle')); check('吹哨叫伙计',w.focus); }
  }
  if(crew) {
    for(let i=0;i<4;i++) { const it=S.take.make('cash',{kind:'rack'},w.by); stock.push(it); w.bag.push(it); }
    Object.assign(w,{x:x+2.35,z:z+.8,path:[{x,z:z+.65}],pi:0,state:'home',t:0});
  }
  if(id==='jackWok') {
    const p=S.heavy.list.find(o=>o.type==='atm'); p.x=p.c.x=W.x; p.z=p.c.z=W.z; S.heavy.grab(p); stock.push(p.it);
  }
  if(id==='twinWok') {
    const s=S.level.statues[0]; s.x=s.c.x=W.x; s.z=s.c.z=W.z+1; P.held={kind:'hook',path:[]}; S.heavy.attach(s); stock.push(s.it);
  }
  if(id==='skateTray') {
    T.at(x-2,z,Math.PI/2); T.sec(.28,{move:{x:1,y:0}});
    for(let i=0;i<6;i++) I.drop(S.take.lay('cash',{kind:'rack'}),P.pos.x+.8+i*.32,0,P.pos.z,0,0,0,{hold:0,rest:true});
  }
  const tick=i=>{
    const b={};
    if(i===1) { if(id==='trayWok' || id==='jackBed') b.action=true; if(id==='vacBed' && P.bag.length) b.action=true; if(id==='trayBed') b.throw=true; if(id.startsWith('cape')) b[key('cape')]=true; }
    if(id==='vacBed' && i>1 && P.bag.length && !S.input.btn('action').down) b.action=true;
    if(i) T.step(b,6);
    return {i,n:cargo.length,tray:A?.list.length,st:W?.st || B?.st,link:!!S.api.kit.next?.[id],cool:W?.cool};
  };
  const finish=()=>{
    T.sec(1.5);
    const a=cargo.map(c=>c.item), all=a.concat(P.bag,A?.list.map(q=>q.it)||[],I.loose.map(l=>l.it));
    check('有配合',S.api.kit.next?.[id]); check('有声音',T.sfx[PAIRS[id].sound]);
    check('一件只算一次',new Set(a).size===a.length && stock.every(it=>all.filter(o=>o===it).length===1));
    if (id==='trayWok') { check('四十件封顶',W.n.items===40 && A.list.length===3 && A.held && !P.bag.length); check('剩余格数',A.counter.slots===A.list.reduce((n,q)=>n+q.slots,0)); check('按满锅冷却',W.coolFor===KIT.wok.coolFull[1]); }
    if(id==='jackBed') check('整台提款机弹进车',a.includes(stock[0]) && B.n.in===1);
    if (id==='trayBed') check('六件全进车',B.n.in===6 && stock.every(q=>a.includes(q)) && A.held);
    if (H) check('接到砸出来的原件',all.some(it=>it.m.hammer && (a.includes(it) || A?.list.some(q=>q.it===it))));
    if (V) check('压砖有去处',all.some(it=>it.m.vac && (a.includes(it) || A?.list.some(q=>q.it===it))));
    if (crew) check('伙计的账',stock.every(it=>W?cargo.some(c=>c.item===it && c.by===w.by):A.list.some(q=>q.it===it && it.by===w.by)));
    if (id.startsWith('cape')) check('保安飞起',S.run.downs>0);
    if (id==='twinWok' || id==='jackWok') check('重货整件进车',a.includes(stock[0]) && W.n.heavy===1);
    return {ok,cargo:a.length,links:Object.keys(S.api.kit.next||{}),pots:W?.n.pots};
  };
  return {tick,finish};
}
export const pairScripts=Object.fromEntries(Object.keys(PAIRS).map(id=>['pair-'+id,{opt:options(id),go(T) {
  const r=setup(T,id); for(let i=1;i<=10;i++) r.tick(i); return r.finish();
}}]));
// 不顺利的几趟也得守恒。分别看车尾拒收、床离车太远、抱着钱袋端盘。
pairScripts['pair-reject']={opt:options('twinWok'),go(T,S) {
  setup(T,'twinWok'); const s=S.level.statues[0], it=s.it;
  S.van.cap=0; T.sec(4);
  const target=S.interact.list.find(t=>t.s===s);
  const ok=[['拒收不入账',!S.run.cargo.some(c=>c.item===it)],['金像有碰撞且能再挂',s.state==='idle' && s.c.on && !target.gone && s.mesh.visible && s.it===it]];
  S.van.cap=400; S.player.held={kind:'hook',path:[]}; S.heavy.attach(s);
  ok.push(['重新挂的还是那个',s.it===it && S.heavy.drag.some(d=>d.s===s)]);
  return {ok};
}};
pairScripts['pair-far']={opt:options('trayBed'),go(T,S) {
  T.begin(); const t=T.plug('kit/tray'), B=T.plug('kit/tramp'), v=S.van.at;
  for(let d=KIT.tramp.reach+3;d<30;d+=.5) if(S.grid.free(v.x,v.rear+d,1)) { T.at(v.x,v.rear+d); break; }
  const a=[]; for(let i=0;i<3;i++) { const {it,h}=T.make('cash'); a.push(it); t._add(it,h,S.player.pos); }
  T.tap('tool2'); T.sec(.6); T.tap('throw'); T.sec(2);
  return {ok:[['够不着不进车',B.n.on>=3 && !B.n.in && !T.mine().length],['落地没复制',a.every(it=>S.items.loose.filter(l=>l.it===it).length===1)]]};
}};
pairScripts['pair-hands']={opt:options('trayWok'),go(T,S) {
  T.begin(); const t=T.plug('kit/tray'); T.tap('tool'); T.sack(); const it=S.player.held.h[0].it;
  T.bag('cash',2); T.tap('tool');
  return {ok:[['提盘捎上手里那袋',t.held && t.list.length===1 && t.list[0].it===it],['不动背包',S.player.bag.length===2]]};
}};
