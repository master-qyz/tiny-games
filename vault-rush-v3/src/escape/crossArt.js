// 横街用的玩具。车头朝 +Z，玻璃和甜甜圈单独转到横街方向。正式模型还没装上的时候用这些积木。
import * as THREE from 'three';
import { Kit, box, cyl, sphere, torus } from '../art/kit.js';
import { model } from '../art/gpt/index.js';
import { CROSS as K } from '../data/tune.js';
import { clamp } from '../core/util.js';

const W = '#fff3d4', B = '#253654', R = '#f43937', Y = '#ffbc23', P = '#ff6096', A = '#7de4f2', M = '#b6d6dc', T = Math.PI / 2;
const block = (k,w,h,d,c,x,y,z,b=0) => k.add(box(w,h,d,b),c,'paint',{x,y,z});
const ball = (k,r,c,x,y,z) => k.add(sphere(r,8,5),c,'gloss',{x,y,z});
function truck(fire) {
  const k = new Kit(), l = fire ? 4.3 : 2.6, w = fire ? 1.16 : 1, c = fire ? R : '#66ebcb';
  block(k,2*w,1.05,2*l,c,0,1,0,.1); block(k,2*w,1.18,2,'#245672',0,1.89,l-1,.12);
  block(k,2*w,.24,2.15,fire ? R : W,0,2.49,l-1,.07); block(k,2*w,1.53,2*l-2,c,0,1.81,-1,.08);
  block(k,2*w,.16,2*l-2,W,0,2.6,-1); block(k,2*w,.21,.08,M,0,.56,l);
  for (const d of [-1,1]) {
    for (const z of fire ? [l-1.2,-l+1,-l+2.1] : [l-1,-l+1]) {
      k.add(cyl(.48,.48,.27,12,0),B,'rubber',{x:d*w,y:.48,z,rz:T}); k.add(cyl(.24,.24,.3,8,0),W,'metal',{x:d*w,y:.48,z,rz:T});
    }
    block(k,.14,1.17,.13,c,d*(w-.08),1.92,l-.1); block(k,.42,.24,.08,W,d*w*.7,1,l); block(k,.06,.15,2*l,W,w*d,1.19,0);
    if (fire) {
      for(let j=0;j<3;j++) block(k,.05,1.04,1.85,M,d*w,1.92,-l+1.15+2*j);
      k.add(torus(.45,.09,5,14),Y,'rubber',{x:d*(w+.08),y:1.9,z:-l+1.1,ry:T});
      block(k,.14,.23,8.6,W,d*.48,2.95,.55); block(k,.39,.4,.48,'#ff3523',d*.83,2.75,l-.86,.06);
    } else {
      block(k,.06,.86,2.62,B,w*d,1.97,-1); block(k,.5,.12,2.88,W,w*d,1.51,-1);
      for(let j=0;j<9;j++) block(k,.62,.24,.31,j%2 ? W : P,d*w,2.45,-2.24+.31*j,.03);
      for(let j=0;j<5;j++) ball(k,.17,[Y,A,P,W,R][j],d*w,1.67,-2+.5*j);
    }
  }
  if(fire) for(let j=0;j<14;j++) block(k,.94,.12,.12,M,0,2.95,j*.6-3.4);
  return k.mesh();
}
function scoop() {
  const k = new Kit(); k.add(cyl(.13,.66,1.15,12,0),'#e19438','satin',{y:.56}); ball(k,.7,P,0,1.28,0); ball(k,.44,W,.1,1.74,0); ball(k,.2,R,.2,2.19,0); return k.mesh();
}
function donut() {
  const k = new Kit(); k.add(torus(2.725,.875,10,36),'#e89341','satin',{y:3.6});
  for (const d of [-1,1]) {
    k.add(torus(2.725,.81,8,36),P,'gloss',{y:3.6,z:d*.15});
    for(let j=0;j<36;j++) { const a = j*2.4, r = 2.72 + .46*Math.sin(j*7); k.add(box(.37,.12,.11,0),[W,Y,A,B][j%4],'gloss',{x:r*Math.sin(a),y:3.6+r*Math.cos(a),z:d*(.97-(r-2.72)**2*.63),rz:j*1.2}); }
  }
  return k.mesh();
}
function cart() {
  const k = new Kit();
  for(const d of [-1,1]) {
    for(const z of [-.35,.34]) k.add(cyl(.106,.106,.09,6,0),B,'rubber',{x:d*.25,y:.106,z,rz:T});
    block(k,.04,.055,.9,M,d*.25,.23,0); block(k,.045,.8,.055,M,d*.27,.62,-.41); block(k,.06,.18,.91,R,d*.28,.89,0);
    for(let j=0;j<5;j++) block(k,.035,.36,.032,M,d*.28,.64,.4-.19*j);
  }
  block(k,.58,.05,.91,M,0,.47,0); block(k,.56,.16,.05,R,0,.89,.43); block(k,.66,.081,.08,Y,0,1.05,-.46); return k.mesh();
}
function pane() {
  const k = new Kit(); block(k,4.5,2.32,.05,A,0,1.2,0);
  for(const d of [-1,1]) {
    block(k,.1,2.4,.12,'#cb8334',d*2.25,1.2,0); block(k,4.6,.1,.12,Y,0,1.2+1.15*d,0);
    for(const x of [-.17,.12]) k.add(box(.13,2.55,.076,0),W,'gloss',{x:d*.9+x,y:1.2,rz:-.52});
    k.add(cyl(.19,.19,.17,9,0),B,'rubber',{x:d*1.9,y:1.32,rx:T});
  }
  return k.mesh();
}
function ribbons() {
  const k = new Kit(); for(let i=0;i<8;i++) ball(k,.24,R,.33*Math.cos(i*.785),1.14+.27*Math.sin(i*.785),1.62);
  ball(k,.24,Y,0,1.16,1.7);
  for(const d of [-1,1]) {
    for(const a of [-1,1]) k.add(box(.08,.18,1.9,0),R,'cloth',{x:d*.96,y:.86,z:a*.72,rx:a*.26});
    for(let i=0;i<3;i++) k.add(cyl(.1,.1,.29,7,0),i===1 ? R : M,'metal',{x:d*(.28+i*.16),y:.23,z:-2.45-i*.26,rx:1.1});
    block(k,.045,.06,1.1,W,d*.42,.37,-2.45);
  }
  return k.mesh();
}
function worker() {
  const k = new Kit(); block(k,.58,.78,.38,Y,0,1.03,0,.1); block(k,.6,.11,.41,W,0,.94,0); ball(k,.28,'#f5b784',0,1.56,0);
  k.add(cyl(.35,.26,.2,10,0),R,'paint',{y:1.8}); block(k,.65,.07,.65,R,0,1.72,.05);
  for(const d of [-1,1]) { block(k,.2,.76,.24,B,d*.15,.4,d*.12); ball(k,.044,B,d*.11,1.57,.255); block(k,.15,.17,.58,W,d*.29,1.19,.22); }
  return k.mesh();
}
const _m = new THREE.Matrix4(), _a = new THREE.Matrix4(), _b = new THREE.Matrix4();
export function crossArt(g) {
  const def = (name, proto, n = 2) => g.dyn.def('x_' + name, () => proto, n, {cast:false});
  const ice = model('x_icecream'), cone = ice?.nodes.cone, pivot = cone?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3(0,2.35,-.86);
  cone?.removeFromParent();
  const k = new Kit(); ball(k,.61,W,0,0,0); ball(k,.41,P,.25,.24,.18); ball(k,.31,W,-.39,.17,-.19);
  return {
    fire:def('fire',model('x_fire')?.root ?? truck(true)), icecream:def('icecream',ice?.root ?? truck(false)), cone:def('cone',cone ?? scoop()), pivot,
    donut:def('donut',model('x_donut')?.root ?? donut()), glass:def('glass',model('x_glass')?.root ?? pane()), wedding:def('wedding',model('x_wedding')?.root ?? ribbons(),K.cars),
    carts:def('carts',model('x_carts')?.root ?? cart(),K.carts*2), worker:def('worker',worker(),4), cream:def('cream',k.mesh()),
  };
}
// 车身沿用车流的矩阵；圈绕中心滚，玻璃长边正对司机。只动实例矩阵。
export function drawCross(g, c, m) {
  const A = g.traffic.art, kind = c.toy;
  if (kind === 'donut' || kind === 'glass') {
    m.multiply(_a.makeRotationY(c.cross*T));
    if (kind === 'donut') m.multiply(_a.makeTranslation(0,c.hl,0)).multiply(_b.makeRotationZ(c.roll)).multiply(_a.makeTranslation(0,-c.hl,0));
  }
  A[kind].push(m);
  if (kind === 'icecream') { const p = A.pivot; A.cone.push(m.multiply(_a.makeTranslation(p.x,p.y,p.z)).multiply(_b.makeRotationX(Math.sin(g.t*8)*.21))); }
  if (kind === 'fire' && Math.sin(g.t*23)>0) g.fx.glow('warm',c.s,c.x+c.cross*3,4,c.yaw,1);
}
export function drawZone(g,z) {
  const A = g.traffic.art, d = -z.side;
  if (z.cream) { const y = z.y, w = y ? 1 : 1.85; A.cream.push(g.track.matrix(_m,z.s,z.cx,y+.17,0,0,0,w,y ? 1 : .42,w)); }
  if (z.crew == null) return;
  const u = clamp(z.dive,0,1), jump = Math.sin(u*Math.PI), glass = z.kind === 'glass';
  for(let sd=-1;sd<=1;sd+=2) {
    if (!glass && sd === d) continue;
    const x = z.crew + sd * (glass ? 2.53 : .9), edge = sd*(g.track.half(z.s)+2);
    g.dyn.put(A.worker,z.s,x+(edge-x)*u, jump*1.55 + (u || z.frozen ? 0 : Math.abs(Math.sin(g.t*9))*.09), -sd*T, jump*1.22);
  }
}
