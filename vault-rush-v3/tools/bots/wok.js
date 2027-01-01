// 局部剧本可以摆位、给货。整晚对照在 tools/wok.mjs，那里只按键。
import { space } from '../../src/heist/mods/kit/wok.js';
const kit = (wok) => ({ items:['wok'],lv:{ wok } });
const spot = (S,d=1) => {
  const G = S.grid, v = S.van.at;
  if (d > 1) {
    for (let z=v.rear+4; z<G.Z(G.H-1); z+=.4) for (let x=G.X(1); x<G.X(G.W-1); x+=.5) for (let k=0; k<16; k++) {
      const a = k*Math.PI/8, dx = Math.sin(a), dz = Math.cos(a), tx = x+dx*d, tz = z+dz*d;
      if (G.free(x,z,.5) && G.free(tx-dx,tz-dz,.5) && G.free(tx,tz,.7) && !S.areas.under(x,z) && G.los(x,z,tx,tz,.35) && space(S,tx,tz)) return { x,z,dx,dz,a };
    }
  }
  for (let z=v.rear+4; z<G.Z(G.H-1)-d; z+=.4) for (let x=v.x-3; x<=v.x+3; x+=.4)
    if (G.free(x,z,.5) && G.free(x,z+d,.5) && G.los(x,z,x,z+d,.25) && space(S,x,z+d)) return { x,z };
  throw Error('门口没找到位置');
};
export const wokScripts = {
  'wok-load': { opt:{ place:'corner',kit:kit(1) },go(T,S) {
    T.begin(); const W = T.plug('kit/wok'), p = spot(S); T.at(p.x,p.z); T.bag('cash',12); T.sack(); T.tap('tool'); T.sec(.4);
    const time = S.time; T.tap('action'); T.sec(.5); const first = T.mine().length, loss = time-S.time; T.bag('cash',1); const bag = [...S.player.bag]; T.tap('action'); const kept = bag.every(it=>S.player.bag.includes(it));
    T.sec(3); T.tap('action'); T.sec(.7); T.tap('tool'); return { first,kept,loss,n:W.n,st:W.st,ok:[['一锅全装',first===13],['冷却留货',kept && bag.length===1],['锅响',T.sfx.potgong===2 && loss>1.9],['凉好再打',W.n.pots===2 && T.mine().length>=14 && !S.player.bag.length],['收锅',W.st==='pack']] };
  } },
  'wok-shot': { opt:{ place:'savings',kit:kit(1) },go(T,S) {
    T.begin(); const W = T.plug('kit/wok'), p = spot(S,7); T.at(p.x+p.dx*6,p.z+p.dz*6,p.a); T.tap('tool'); T.sec(.4); T.at(p.x,p.z,p.a); T.sack(); T.sec(.5); T.tap('throw'); T.sec(2.6);
    return { d:Math.hypot(W.x-p.x,W.z-p.z),st:W.st,n:W.n,ok:[['七米抛袋',W.n.tossed===1 && T.mine().length===1],['没记投篮',!S.run.hoops],['整锅只报一次',S.run.kitUse.wok?.n===1 && S.run.kitUse.wok.value===T.mine()[0].value]] };
  } },
  'wok-kick': { opt:{ place:'central',kit:kit(1) },go(T,S) {
    T.begin(); const W = T.plug('kit/wok'), p = spot(S); T.at(p.x,p.z); T.tap('tool'); T.sec(.45); T.sack(); const sack = S.player.held.h[0].it; T.guard(W.x,W.z+.5); T.tap('action'); T.sec(1.5);
    const tip = W.st; T.calm(); T.tap('action'); T.sec(2.5); S.ring('clock'); T.sec(.65,{ action:true }); T.sec(1.9);
    return { tip, n:W.n,st:W.st,ok:[['保安踢翻',tip==='tip'],['起飞的不撒',T.mine().filter(c=>c.item===sack).length===1],['一按扶正',W.n.fixes===1],['响铃后弹猫',W.n.cats===1 && S.van.inZone(S.player.pos.x,S.player.pos.z) && !S.player.busy && T.sfx.wokmeow]] };
  } },
  'wok-feast': { opt:{ place:'savings',kit:kit(3) },go(T,S) {
    T.begin(); const W = T.plug('kit/wok'), p = spot(S); T.at(p.x,p.z); T.tap('tool'); T.sec(.4); T.sec(1,{ tool:true }); T.sec(3.8); const first = T.mine().length;
    T.sec(1,{ tool:true }); T.step(); return { first,n:W.n,ok:[['一屋清货',first>0 && first<=40 && first===W.n.items],['不重记',new Set(T.mine().map(c=>c.item)).size===first],['只准一晚一次',W.n.feast===1 && W.st==='pack']] };
  } },
  'wok-heavy': { opt:{ place:'central',kit:kit(2) },go(T,S) {
    T.begin(); const W = T.plug('kit/wok'), p = spot(S); T.at(p.x,p.z); T.tap('tool'); T.sec(.4);
    const m = S.heavy.list.find(q=>q.type==='pallet'), types = S.heavy.list.map(q=>q.type); T.at(m.x,m.z-1.3); T.tap('action');
    if (S.player.held?.p===m) { m.x=W.x; m.z=W.z; T.at(W.x,W.z-1.22); T.tap('action'); }
    T.sec(2.5); return { types,n:W.n,ok:[['整垛进车',W.n.heavy===1 && T.mine()[0]?.item===m.it && !S.heavy.list.includes(m)]] };
  } },
  'wok-safe': { opt:{ place:'central',kit:kit(2) },go(T,S) {
    T.begin(); const W = T.plug('kit/wok'), p = spot(S); T.at(p.x,p.z); T.tap('tool'); T.sec(.4);
    for (const r of S.areas.rooms) S.api.rooms?.open(r.id); T.sec(1.5);
    const safe = W.jack.safes[0], b = safe.boxes[0]; T.at(b.x+Math.sin(b.yaw)*.6,b.z+Math.cos(b.yaw)*.6,b.yaw+Math.PI); T.step({},3);
    const cur = S.interact.cur?.kind; T.tap('throw'); T.sec(.3); const held = S.player.held?.p===safe;
    if (held) { safe.x=W.x; safe.z=W.z; T.at(W.x,W.z-1.22); T.tap('action'); }
    T.sec(.4); const wait = !T.mine().length; T.sec(2.5); const c = T.mine().find(c=>c.type==='safe');
    return { cur,held,n:W.n,ok:[['能撬也能推',cur==='box' && held],['坐到底停一拍',wait],['整柜四格',c?.slots===4 && c.item===safe.it && b.claim==='jack']] };
  } },
  'wok-atm': { opt:{ place:'central',kit:kit(2) },go(T,S) {
    T.begin(); const W = T.plug('kit/wok'), p = spot(S); T.at(p.x,p.z); T.tap('tool'); T.sec(.4);
    const m = S.heavy.list.find(q=>q.type==='atm'); T.at(m.x,m.z+1.35,Math.PI); T.tap('action'); const held = S.player.held?.p===m;
    if (held) { m.x=W.x; m.z=W.z; T.at(W.x,W.z-1.22); T.tap('action'); }
    T.sec(2.5); const c = T.mine().find(c=>c.type==='atm');
    return { held,n:W.n,ok:[['能推机器',held],['提款机占六格',c?.slots===6 && c.item===m.it && !S.heavy.list.includes(m)]] };
  } },
  'wok-closed': { opt:{ place:'casino',kit:kit(3) },go(T,S) {
    T.begin(); T.tap('tool'); return {ok:[['特殊地点明确提示',T.plug('kit/wok').closed && T.sfx.deny && T.said.length>0]]};
  } },
};
