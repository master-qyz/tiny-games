// 放在地上的道具不许抢动作键：先记下没道具时这一步该按到谁，再把道具摆到脚边，看还是不是它。
// 每个站位试三种人：空手空包、包里有几捆、手里抱着一袋。只要原来的目标还能用，落地道具就得让。
import { Hand } from '../bots/kit.js';
export async function polite(place,id,seed=5) {
  const V=__vr, I=V.input; V.ui.instant=true;
  await V.debug.start({ch:6,seed,place,gear:{backpack:6},kit:{items:[...new Set([id,'jack'])],lv:{wok:2}}});
  const S=V.cur, P=S.player, T=new Hand(), G=S.grid, X=S.interact; T.begin();
  const M=S.mods.list.find(m=>m.id==='kit/'+id), seen={}, bad=[], shy=[]; let n=0, face=0, live=0, doors=0;
  if(id==='tray') M._park();
  const jack=id==='jack' && (S.heavy.list.find(p=>p.type==='atm') || S.heavy.add({type:'atm',x:0,z:0,r:.82})), hook=id==='twin' && X.list.find(t=>t.kind==='hook');
  const t=jack?.t || hook || M.target || M.pick, mouth=S.van.trailer;
  if(jack) jack.c.on=false;
  if(hook) S.heavy.has=true;
  function reset(){
    if(t) t.gone=true;
    if(id==='wok' || id==='tramp') M.st='pack';
    if(id==='horn') { M.down=false; if(M.set) M.set.gone=true; }
    if(mouth) mouth.x=100;
    if(id==='tray') M.at.x=100;
  }
  function put(x,z){
    if(t) t.gone=false;
    if(jack) { jack.x=x; jack.z=z; }
    else if(mouth) { mouth.x=x; mouth.rear=z-1; }
    else if(id==='tray') M.at.set(x,0,z);
    else { t.x=x; t.z=z; if(id==='horn') { M.down=true; if(M.set) M.set.gone=false; } else if(!hook) { M.x=x; M.z=z; M.st='down'; if(id==='tramp') M.mark.place(M); } }
  }
  const ahead=q=>(q.x-P.pos.x)*Math.sin(P.yaw)+(q.z-P.pos.z)*Math.cos(P.yaw)>.7*Math.hypot(q.x-P.pos.x,q.z-P.pos.z);
  reset();
  const ask=(prev=null)=>{ X.cur=prev; if(t) t.rd=0; return X._best(P.pos,Math.sin(P.yaw),Math.cos(P.yaw)); };
  for (const q of X.list.slice()) {
    if (q===t || q.gone || q.kind==='letgo' || q.kind==='leave' || q.kind==='dog' || (seen[q.kind]||0)>=4 || q.kind!=='door' && (S.areas.under(q.x,q.z) || S.areas.at(q.x,q.z)?.locked)) continue;
    // 门心在锁区的边界，站到门外，别按“屋里还没翻开”把整扇门跳过。
    const d=q.kind==='door' && q.door;
    let at=d ? {x:d.x-d.nx,z:d.z-d.nz}:null;
    for (let i=0;i<16 && !at;i++) { const a=i*Math.PI/8, r=Math.min(q.r-.1,1.25), x=q.x+Math.sin(a)*r, z=q.z+Math.cos(a)*r; if (G.free(x,z,P.r) && !S.van.zone(x,z) && X.dist(q,{x,z})<=q.r && G.los(x,z,q.x,q.z,0,{h:1.25})) at={x,z}; }
    if (!at) continue;
    for (const load of ['空手','半包','抱袋']) {
      P.emptyBag(); P.held=null; reset();
      if (load==='半包') T.bag('cash',3); if (load==='抱袋') T.sack(1);
      T.at(at.x,at.z); P.yaw=Math.atan2(q.x-at.x,q.z-at.z); S.time=400;
      const was=ask(); if (!was || was.rd!==1) continue;
      // 路过时上一次选中的可能还是道具；地牛按推车实物的外沿算。拖斗和茶盘靠近自动接货。
      for (const turn of [0,Math.PI,Math.PI/2,-Math.PI/2]) for(const d of [1.1,jack?1.18:.08]) {
        put(P.pos.x+Math.sin(P.yaw+turn)*d,P.pos.z+Math.cos(P.yaw+turn)*d);
        for(const prev of t?[null,t]:[null]) {
          const now=ask(prev); n++; if(was.kind==='door') doors++;
          if(t && t.rd===1) { live++; if(turn && t.pri>0) bad.push(id+' 优先级过高'); }
          if(mouth && S.van.zone(P.pos.x,P.pos.z)==='trailer' || id==='tray' && M.at.distanceTo(P.pos)<1.2) live++;
          if(now!==was && (turn || was===q)) bad.push(`${q.kind} ${load} 被 ${now?.kind} ${now?.verb||''} 抢走`);
        }
        reset();
      }
      // 反过来：脸朝着床或锅、手里有货，就是来送的，身边有货架也得能送
      if((id==='wok' || id==='tramp') && load!=='空手') {
        const yaw=P.yaw; put(P.pos.x-Math.sin(yaw)*.95,P.pos.z-Math.cos(yaw)*.95); P.yaw=yaw+Math.PI; const now=ask();
        if(t.rd===1) { face++; if(now!==t && !(now?.rd===1 && ahead(now))) shy.push(`脸朝${id} ${load}，给了 ${now?.kind}`); } reset();
      }
      seen[q.kind]=(seen[q.kind]||0)+1/3;
    }
  }
  P.emptyBag(); P.held=null; T.undo(); I.bot=null;
  return {place,id,n,live,doors,kinds:Object.keys(seen),bad:[...new Set(bad)],face,shy:[...new Set(shy)]};
}
