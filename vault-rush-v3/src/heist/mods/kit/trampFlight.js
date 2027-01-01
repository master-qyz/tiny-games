// 铺好才量一次车尾。绿线是射程内的一段，红线是还得往回搬的距离。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { lob, sink } from './shot.js';
import { drop } from './wokCargo.js';

const K = KIT.tramp, a = new THREE.Vector3();
export function marks(S) {
  const root = new THREE.Group(), make = (geo,color) => {
    const o = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.84,depthWrite:false}));
    o.rotation.x = -Math.PI/2; root.add(o); return o;
  };
  const line = new THREE.PlaneGeometry(K.line,1), green = '#31edba', good = make(line,green), bad = make(line,'#ff543a');
  bad.material.depthTest = false; // 超出射程的红段别埋进柜台里
  make(new THREE.RingGeometry(K.reach-K.ring,K.reach,64,1,-Math.PI,Math.PI),green);
  root.visible = false; S.scene.add(root); S.warm.push(root); S.rf?.hide.push(root);
  return { root, place(b) {
    const c = S.van.hoop(a,b.x,b.z), dx = b.x-c.x, dz = b.z-c.z, d = Math.hypot(dx,dz);
    const span = (o,start,end) => {
      o.visible = end>start; if (!o.visible) return;
      o.position.set(dx*(end+start)/(2*d),0,dz*(end+start)/(2*d)); o.rotation.z = Math.atan2(dx,dz); o.scale.y = end-start;
    };
    root.position.set(c.x,.06,c.z); span(good,0,Math.min(d,K.reach)); span(bad,K.reach,d);
    b.mouth = S.van.mouths.find(m=>m.x===c.x && m.rear===c.z); b.far = Math.ceil(d-K.reach);
    b.plan = lob(S,b.x,K.top,b.z,K.reach);
  }};
}
export function miss(b) {
  const n = b.far;
  return n>0 ? L(`离车太远，再近 ${n} 米`,`Too far. Move ${n} m closer`) : L('弹道被挡，挪到车尾正后方','Blocked. Set the mat behind the van.');
}
// 交货时就定好落点，收床、重新铺床都不影响半路上的原件。抛键仍走散货碰撞。
export function send(b,list) {
  const S = b.S, I = S.items, m = b.mouth, from = new THREE.Vector3(b.x,K.top,b.z), to = new THREE.Vector3(m.x,m.y,m.rear);
  const d = Math.hypot(from.x-m.x,from.z-m.rear), dur = b.plan.T, arc = b.plan.vy*dur-(to.y-K.top);
  const path = (v,p,u) => { v.lerpVectors(p,to,u); v.y += arc*u*(1-u); };
  for (const [i,q] of list.entries()) {
    const h = q.h ||= I.make(q.it.type,q.it);
    I.place(h,q.x,q.y,q.z,q.angle || 0);
    I.launch(h,a.set(q.x,q.y,q.z),from,{dur:KIT.tray.tip,arc:KIT.tray.arc,delay:i*KIT.pair.bedGap,done:()=>{
      b.n.on++; b._boing(1);
      I.launch(h,from,to,{dur,arc:0,path,done:()=>{
        const ball = {x:m.x,y:m.y,z:m.rear,by:q.it.by,from:d,tray:true,last:i===list.length-1,kit:'tramp'};
        if (sink(S,ball,[q],m,{bounce:true})) b.n.in++;
        else { drop(S,q,m.x,m.y,m.rear,i,true); S.refuse(); }
      }});
    }});
  }
}

// 推方向就顺着跳。松杆时优先落在车尾，够不着就朝前跳。低柜能跳，高墙和锁门仍挡住猫。
export function jump(b) {
  const S = b.S, P = S.player, p = P.pos, G = S.grid, m = b.mouth, v = S.input.move;
  const steer = v.x || v.y, yaw = steer ? Math.atan2(v.x,-v.y) : P.yaw;
  const clear = () => G.los(p.x,p.z,a.x,a.z,P.r,{h:K.limit}) && G.free(a.x,a.z,P.r) && !S.areas.under(a.x,a.z) && !S.areas.at(a.x,a.z)?.locked;
  a.set(m.x,0,m.rear+K.tail);
  if (steer || Math.hypot(p.x-a.x,p.z-a.z)>K.best || !clear()) {
    let d = K.jump;
    for (;d>P.r;d-=K.stride) { a.set(p.x+Math.sin(yaw)*d,0,p.z+Math.cos(yaw)*d); if (clear()) break; }
    if (d<=P.r) a.set(p.x,0,p.z);
  }
  const c = { t:0, from:p.clone(), to:a.clone(), air:true, lock:true, stay:true, action:'wave', face:'scream', cancel:()=>land(b) };
  b.hopT = 0; b.ride = P.busy = c; P.vx = P.vz = P.speed = 0; P.inv = Math.max(P.inv,K.flight); b._boing(1);
}
function land(b) {
  const P = b.S.player, c = b.ride; if (!c) return;
  P.pos.copy(c.to); b.S.grid.resolve(P.pos,P.r); b.ride = null; if (P.busy===c) P.busy = null;
}
export function fly(b,dt) {
  const P = b.S.player, c = b.ride, u = Math.min(1,(c.t+=dt)/K.flight);
  P.pos.lerpVectors(c.from,c.to,u); P.pos.y = K.high*4*u*(1-u); P.ch.root.visible = !P.hidden;
  if (u>=1 || P.busy!==c) { land(b); b.S.audio.play('land'); }
}
