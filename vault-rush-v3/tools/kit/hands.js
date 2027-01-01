// 连拍和单测走同一串输入，除摆货、挪人和清场外只按键。
import { Hand } from '../bots/kit.js';
import { toolKey } from '../../src/data/kit.js';
import { KIT } from '../../src/data/tune.js';

export const poses=['sack','stack','bag','tray','painting','atm','safe','piano','pallet','cart','jump','far'];
export async function prepare(id,opts={}) {
  const V=__vr, items=id==='tray'||id==='three'?['tray','wok','tramp','jack']:['tramp','jack'];
  V.ui.instant=true; await V.debug.start({ch:6,seed:7,place:'savings',kit:{items},...opts});
  const S=V.cur, P=S.player, B=S.mods.list.find(m=>m.id==='kit/tramp'), A=S.mods.list.find(m=>m.id==='kit/tray'), T=new Hand();
  T.begin(); const v=S.van.at, key=toolKey(S.run.kit,'tramp');
  const go=(x,z,yaw=0)=>T.at(x,z,yaw);
  go(v.x,v.rear+5.4);
  if (id==='far') {
    for(let d=KIT.tramp.reach+3;d<30;d+=.5) if(S.grid.free(v.x,v.rear+d,1)) {go(v.x,v.rear+d-KIT.tramp.ahead);break;}
  }
  if (id==='guide') { T.sec(.4); return {T,S,P,B,key}; }
  if (id==='sack' || id==='far') T.sack();
  if (id==='stack') T.tower(6);
  if (id==='bag') { while(P.room('cash')) T.bag('cash',1); }
  if (id==='painting') { const {it,h}=T.make('painting'); S.carry.hug(it,h.mesh); }
  if (id==='three'||id==='tray') for(let i=0;i<6;i++) { const q=T.make(i%2?'gold':'cash'); A._add(q.it,q.h,P.pos); }
  if (id==='cart') {
    const q=T.make('trophy'); S.carry.hug(q.it,q.h.mesh); T.sec(.35);
    T.tap('action'); T.sec(.6);
  }
  if (['atm','safe','piano','pallet'].includes(id)) {
    const p=S.heavy.add({type:id,x:P.pos.x,z:P.pos.z+1.25}); S.heavy.grab(p);
  }
  T.tap(key); T.sec(.7);
  const h=P.held, stock=h?.p?[h.p.it]:h?.item?[h.item]:(h?.bars || h?.h)?.map(q=>q.it) || [...P.bag];
  return {T,S,P,B,A,key,stock};
}
