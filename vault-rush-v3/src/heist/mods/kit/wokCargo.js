// 锅里的清单。拿走的是原件，h 是借来的模型。十件以外连模型也不留，到车口时再一同入厢或落地。
import * as THREE from 'three';
import { KIT } from '../../../data/tune.js';
import { BAG } from '../../../data/gear.js';
import { bagOf, slotsOf } from '../../take.js';
import { LOOT } from '../../../data/loot.js';
import { clamp, lerp } from '../../../core/util.js';

const K = KIT.wok, _a = new THREE.Vector3(), _b = new THREE.Vector3();
// 按实收的背包小格计热，压过的砖只占一格。推车和画用车位折算。
export function cooldown(S,list) {
  const used = list?.reduce((n,q) => n+Math.ceil((bagOf(q.it) || slotsOf(q.it))*BAG),0) || 0;
  const full = K.coolFull[(S.run.kit.lv?.wok || 1)-1], cap = S.player.bagCap*BAG;
  return used>=cap ? full : lerp(K.cool,full,used/cap);
}
const push = new Set(['pallet','atm','safe','piano']);
export const edible = (it) => !!it && it.type !== 'trophy' && !LOOT[it.type]?.free && !it.m?.big && !it.from?.big && !!LOOT[it.type] && !push.has(it.type) && LOOT[it.type].carry !== 'push' && LOOT[it.type].carry !== 'winch';
export const bulky = (h) => h?.kind === 'push' && push.has(h.p.type) && !h.p.free && !h.p.onDock && !h.p.seat;
export function allowed(P, lv) {
  const h = P.held;
  if (h && !(h.kind === 'tray' || h.kind === 'sack' || h.kind === 'stack' && (!h.top || edible(h.top.item)) || h.kind === 'art' && edible(h.item) || lv >= 2 && bulky(h))) return false;
  return P.bag.every(edible);
}
const part = (it, h, x, y, z, heavy = null) => ({ it, h, x, y, z, heavy });
export function emptyPaws(S, w, handsOnly=false) {
  const list = [], P = w || S.player, h = P.held, p = w || P.pos, x = p.x, z = p.z;
  const lift = (q) => { S.items.tint(q.h, null); list.push(part(q.it, q.h, x, 1.4, z)); };
  if (w) {
    for (const q of w.hold) lift(q); w.hold.length = 0; w.ch.setBag(0); w.state = 'idle'; w.path = null; w.t = K.pour;
  } else {
    S.carry.toss.cancel();
    if (h?.kind === 'stack') {
      if (h.top) list.push(part(h.top.item,h.top.h,x,2,z));
      for (const q of h.air || []) { S.items.unfly(q.h); S.take.got(q.it); lift(q); }
      for (const q of h.bars) lift(q);
    } else if (h?.kind === 'sack') { for (const q of h.h) lift(q); }
    else if (bulky(h)) { const b = h.p; S.heavy.remove(b); list.push(part(b.it,{ type:b.type, mesh:b.mesh },b.x,.1,b.z,b)); }
    else if (h?.item) list.push(part(h.item,{ type:h.item.type, mesh:h.mesh },x,1,z));
    if (h?.kind!=='tray') P.held = null; P.act('throw', K.pour);
  }
  if (handsOnly) return list;
  const left = K.max-list.length;
  const bag = w ? w.bag : P.bag.length<=left ? P.emptyBag() : P.bag.splice(0,left);
  if (!w && P.bag.length) P._weigh();
  for (const it of bag) list.push(part(it,null,x,1,z));
  if (w) w.bag.length = 0;
  return list;
}

/** 已弹开的箱子只认现成的那件（亮相中的、已落地的）。不再开一遍门，也不碰伙计预留的份。 */
export function feast(S, x, z) {
  const list = [], A = S.areas, room = A.at(x,z), I = S.items, V = S.level;
  const near = (a) => !A.under(a.x,a.z) && (room ? A.at(a.x,a.z) === room : !A.at(a.x,a.z) && Math.hypot(a.x-x,a.z-z) <= K.room);
  const take = (it,h,p) => { S.take.lock(it); S.take.got(it); list.push(part(it,h,p.x,p.y || 0,p.z)); };
  for (let i = S.crack.hovers.length-1; i >= 0 && list.length < K.max; i--) {
    const o = S.crack.hovers[i]; if (o.it.by !== 'me' || !edible(o.it) || !near(o.p)) continue;
    S.crack.hovers.splice(i,1); take(o.it,o.h,o.p);
  }
  for (let i = I.loose.length-1; i >= 0 && list.length < K.max; i--) {
    const l = I.loose[i]; if (l.claim || l.gone || l.hop || !l.rest && l.thrown || !edible(l.it) || !near(l)) continue;
    I.remove(l,true); take(l.it,l.h,l);
  }
  for (const u of V.nooks?.list || []) if (u.open && near(u)) {
    while (u.items.length && list.length < K.max) { const q = u.items.shift(); take(S.take.make(q.type,u.src),q.h,u.grip || u); }
    if (!u.items.length) u.run = false;
  }
  for (const sh of V.shelves) if (near(sh)) while (sh.n > (sh.res || 0) && list.length < K.max) {
    const i = --sh.n; take(S.take.make(sh.type,sh.src),sh.h[i],sh.slots[i]);
  }
  return list;
}

/** 离锅先直上，最后对准车口再落。横着过墙的整段都在吊灯上面。 */
export function parabola(to, a, k) {
  const t = clamp((k-K.rise)/(1-2*K.rise),0,1), u = t*t*(3-2*t);
  return to.set(lerp(a.x,to.x,u),lerp(a.y,to.y,k) + 4*k*(1-k)*K.arc,lerp(a.z,to.z,u));
}
export const flight = (dur,i) => dur+i*(K.landGap-K.gap);
export const seconds = (x,z,m) => K.fly + Math.hypot(x-m.x,z-m.rear)*K.per;
// 只按比例抽画面上的代表，保留头尾。
export const sample = (i,len,n) => i >= n ? len : Math.round(i*(len-1)/Math.max(1,n-1));
const restInPot = () => {};
function scoop(I,f,k,x,y,z,s) {
  const u = Math.sin(k*Math.PI);
  I.place(f.h,x+Math.sin(f.yaw)*u*K.scatterX,y,z+Math.cos(f.yaw)*u*K.scatterX,f.yaw+u,f.spin*u,0,s);
}
export function gather(S,list,x,z) {
  const I = S.items, n = Math.min(K.show,list.length);
  for (let i=0; i<n; i++) {
    const j = sample(i,list.length,n), q = list[j], a = i*K.turn, d = q.heavy ? 0 : K.heap;
    for (let l=j+1; l<sample(i+1,list.length,n); l++) { const e = list[l]; if (e.h) I.kill(e.h); e.h = null; }
    const delay = (K.pour-K.scoop-K.fold)*i/Math.max(1,n-1), to = new THREE.Vector3(x+d*Math.cos(a),K.lip-K.spring+i*K.stackY,z+d*Math.sin(a));
    q.h ||= I.make(q.it.type,q.it);
    I.place(q.h,q.x,q.y,q.z,a);
    I.launch(q.h,_a.set(q.x,q.y,q.z),to,{ delay,dur:K.scoop,arc:K.scoopArc,spin:K.turn,yaw:a,s0:K.lift,s1:q.heavy ? K.heavyScale : K.small,draw:scoop,done:restInPot });
  }
}
// 中段向外挑。曲线和金线共用同一条弧，末端始终跟着车尾。
export function arc(to,a,k) {
  const dx = to.x-a.x, dz = to.z-a.z, u = K.bow*Math.sin(Math.PI*k)/Math.max(1,Math.hypot(dx,dz));
  parabola(to,a,k); to.x += dz*u; to.z -= dx*u; return to;
}
function fling(I,f,k,x,y,z) {
  const u = Math.min(1,k/K.trail,(1-k)/K.trail), scale = lerp(K.small,f.s0,u);
  I.place(f.h,x,y,z,f.yaw+k*Math.PI,f.spin*k*2*Math.PI,Math.sin(k*Math.PI)*f.spin,scale);
}
function spill(I,l) {
  const u = Math.min(1,l.t/K.topple), a = Math.sin(Math.PI*u);
  I.place(l.h,l.x,l.y+K.tossUp*a,l.z,l.yaw,l.pitch+a*K.turn,l.roll,1+a*K.flutter);
  if (u>=1) l.draw = null;
}
/** 原来的模型和价签一起落地。被弹回的重货仍能推，不能当一捆散钞来捡。 */
export function drop(S,q,x,y,z,i,back) {
  const a = i*2.4, h = q.h, d = K.scatter;
  S.take.returning.add(q.it);
  if (h) { h.above = false; S.items.unfly(h); }
  if (q.heavy) {
    const p = q.heavy, G = S.grid; _a.set(x,0,z+(back ? K.tail : 0)); G.resolve(_a,p.r || p.c.r);
    const land = () => {
      p.mesh.scale.setScalar(1);
      if (q.statue) {
        p.c.on = true; p.state = 'idle'; p.x = p.c.x = _a.x; p.z = p.c.z = _a.z;
        p.mesh.position.set(p.x,0,p.z); p.mesh.rotation.set(0,p.yaw,0); S.refreshPaths(); return;
      }
      S.heavy.add({ ...p,x:_a.x,z:_a.z,onGrab:null }); };
    if (back) {
      const target = _a.clone(); S.items.launch(h,_b.set(x,y,z),target,{ dur:K.reject,arc:1,spin:0,done:() => { _a.copy(target); land(); } });
    } else land();
    return;
  }
  const loose = S.items.drop(q.it,x,y,z,Math.cos(a)*d,d,back ? d + Math.abs(Math.sin(a))*d : Math.sin(a)*d,{ h,hold:K.reject });
  if (!back) loose.draw = spill;
}
export function spillWok(S,list,x,z) { for (let i=0; i<list.length; i++) drop(S,list[i],x,K.lip,z,i,false); }

/** 整锅起飞就装车，按同一趟的余货换货。车开走、锅被收走或踢翻，都不影响这笔账。 */
export function rear(V) { return V.speed ? V.root.position.z - V.van.rear : V.mouth.rear; }
export function serve(S,list,by,x,z,hit,land) {
  const V = S.van, I = S.items, m = V.mouth, n = Math.min(K.show,list.length), dur = seconds(x,z,m), rest = list.map(q => q.it);
  let net = 0, refused = 0;
  for (const q of list) {
    rest.shift(); const r = V.load(q.it,{ by:q.it.by || by,rest,selfFly:true,kit:'wok' });
    if (r) { net += r.net; q.net = r.net; q.c = r.c; } else refused++;
  }
  // 一锅里，后来的好货也能挤掉先装的便宜货。它还在天上，照拒收处理。
  for (const q of list) if (q.c && !S.run.cargo.includes(q.c)) { V.flying?.delete(q.c); q.c = null; refused++; }
  for (const q of list) if (q.statue && q.c) q.heavy.state = 'loaded';
  const mouth = (o) => { const v = V.mouth; o.set(v.x,v.y,rear(V)); };
  for (let i=0; i<n; i++) {
    // 出锅间隔只管画面。按原来的顺序和时点摆车、退货，以免改变后续的换货和随机数。
    const q = list[sample(i,list.length,n)], model = q.h; I.unfly(model); model.above = true; q.h = null;
    I.launch(model,_a.set(x,K.lip,z),mouth,{ dur:flight(dur,i),delay:i*K.gap,path:arc,draw:fling,spin:q.heavy ? K.heavySpin : K.turns,s0:q.heavy ? K.heavyScale : K.airScale,yaw:i*K.turn,
      done: (h,o) => {
        const v = V.mouth; let count = 0, gain = 0;
        if (q===list[i]) q.h = h; else I.kill(h);
        for (let j=i; j<list.length; j+=n) {
          const e = list[j]; gain += e.net || 0;
          if (!e.c) drop(S,e,v.x,v.y,rear(V),j,true);
          else { if (e.h) I.kill(e.h); V.flying?.delete(e.c); if (S.run.cargo.includes(e.c)) { if (e.c.roof) V.tieRoof(e.c); else { const stack = e.c.box ? V.trailer.stack : v.stack; stack.put(e.c,stack.spot(e.it.type,true)); } count += e.c.n; } else gain -= e.c.value; }
        }
        land?.(i,count,gain,i===n-1); if (!i) hit(net,refused); if (i === n-1) S.audio.play('total');
      } });
  }
  return dur + (n-1)*K.landGap;
}
