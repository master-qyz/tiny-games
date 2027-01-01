// 放在地上的道具不许抢动作键：先记下没道具时这一步该按到谁，再把床、锅摆到脚边，看还是不是它。
// 每个站位试三种人：空手空包、包里有几捆、手里抱着一袋。只有手里有货、脚边的东西又已经按不动时，才轮到道具。
import { Hand } from '../bots/kit.js';
export async function polite(place,id,seed=5) {
  const V=__vr, I=V.input; V.ui.instant=true;
  await V.debug.start({ch:6,seed,place,gear:{backpack:6},kit:{items:[id,'jack'],lv:{wok:2}}});
  const S=V.cur, P=S.player, T=new Hand(), G=S.grid, X=S.interact; T.begin();
  const M=S.mods.list.find(m=>m.id==='kit/'+id), t=M.target, seen={}, bad=[]; let n=0;
  const ask=()=>{ X.cur=null; return X._best(P.pos,Math.sin(P.yaw),Math.cos(P.yaw)); };
  for (const q of X.list.slice()) {
    if (q===t || q.gone || q.kind==='letgo' || q.kind==='leave' || q.kind==='dog' || (seen[q.kind]||0)>=4 || S.areas.under(q.x,q.z) || S.areas.at(q.x,q.z)?.locked) continue;
    let at=null;
    for (let i=0;i<16 && !at;i++) { const a=i*Math.PI/8, r=Math.min(q.r-.1,1.25), x=q.x+Math.sin(a)*r, z=q.z+Math.cos(a)*r; if (G.free(x,z,P.r) && !S.van.zone(x,z) && X.dist(q,{x,z})<=q.r && G.los(x,z,q.x,q.z,0,{h:1.25})) at={x,z}; }
    if (!at) continue;
    for (const load of ['空手','半包','抱袋']) {
      P.emptyBag(); P.held=null; M.st='pack'; t.gone=true;
      if (load==='半包') T.bag('cash',3); if (load==='抱袋') T.sack(1);
      T.at(at.x,at.z); P.yaw=Math.atan2(q.x-at.x,q.z-at.z); S.time=400;
      const was=ask(); if (!was || was.rd!==1) continue;
      // 道具摆在人的另一侧和左右，离脚 1.1 米
      for (const turn of [Math.PI,Math.PI/2,-Math.PI/2]) {
        M.x=t.x=P.pos.x+Math.sin(P.yaw+turn)*1.1; M.z=t.z=P.pos.z+Math.cos(P.yaw+turn)*1.1; M.st='down'; t.gone=false; if (id==='tramp') M.mark.place(M);
        const now=ask(); n++; if (now!==was) bad.push(`${q.kind} ${load} 被 ${now?.kind} ${now?.verb||''} 抢走`); M.st='pack'; t.gone=true;
      }
      seen[q.kind]=(seen[q.kind]||0)+1/3;
    }
  }
  P.emptyBag(); P.held=null; T.undo(); I.bot=null;
  return {place,id,n,kinds:Object.keys(seen),bad:[...new Set(bad)]};
}
