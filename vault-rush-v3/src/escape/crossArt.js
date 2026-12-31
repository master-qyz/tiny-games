// 横街的玩具。车头朝 +Z。没有装模型的逻辑模拟器仍用积木。
import * as THREE from 'three';
import { Kit, box, cyl, sphere, torus, taper } from '../art/kit.js';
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
const F = K.art, rad = Math.PI/180;
// 只改实例池烘好的副本，保留木纹和橡胶等表面编号，给彩漆补一点光。
export function fillLight(pool, light) {
  for(const m of pool.meshes) {
    const {pbr} = m.geometry.attributes;
    if(pbr) for(let i=0;i<pbr.count;i++) if(pbr.getZ(i)===0) pbr.setZ(i,light);
  }
  return pool;
}
// 三辆车的车壳、红花、罐头合在一个池里。沿用轿车轮距和车窗尺寸，远近档只换花饰。
function wedding(deco,far) {
  const k = new Kit(), skin = '#fff1df', window = '#28405a';
  k.add(taper(1.78,.65,4.3,1.73,4.22,.095,0,0,.08),skin,'paint',{y:.595});
  k.add(taper(1.6,.54,2.6,1.32,1.44,.055,0,-.12,.07),window,'gloss',{y:1.14,z:-.17});
  block(k,1.41,.11,1.6,skin,0,1.395,-.29,.046);
  for(const d of [-1,1]) {
    block(k,.075,.52,.086,skin,.747*d,1.14,-.19);
    block(k,.34,.14,.06,d===1?W:R,.58,.65,d*2.12); block(k,.34,.14,.06,d===1?W:R,-.58,.65,d*2.12);
    block(k,1.78,.09,.16,M,0,.37,d*2.11);
    for(const z of [-1.32,1.34]) {
      k.add(cyl(.35,.35,.22,12,0),'#302b33','rubber',{x:d*.83,y:.35,z,rz:T});
      k.add(cyl(.216,.216,.05,10,0),W,'metal',{x:d*.942,y:.35,z,rz:T});
    }
  }
  const body = new THREE.Group();
  // 车尾小罐头和门上的丝带用简模，车头的红花留细节。
  const low = deco && !far && model('x_wedding_far');
  if(low) for(const name of ['cans','door']) { deco.nodes[name].removeFromParent(); deco.root.add(low.nodes[name]); }
  if(deco) deco.nodes.hood.scale.set(1,F.rose,F.rose);
  body.add(k.mesh(),deco?.root ?? ribbons()); return body;
}
export function crossArt(g) {
  const def = (name,proto,n=2,light=F.light) => fillLight(g.dyn.def('x_'+name,()=>proto,n,{cast:false}),light);
  const k = new Kit(); ball(k,.61,W,0,0,0); ball(k,.41,P,.25,.24,.18); ball(k,.31,W,-.39,.17,-.19);
  const art = {worker:def('worker',worker(),4),cream:def('cream',k.mesh())};
  for(const id of ['fire','icecream','donut','glass','wedding','carts']) {
    for(const far of [false,true]) {
      const tag = far ? '_far' : '', toy = model('x_'+id+tag), light = far ? F.far : F.light;
      if(far && !toy) break;
      if(id==='icecream') {
        const cone = toy?.nodes.cone;
        if(cone) {
          // 保留车顶原来的两根斜撑，在顶上接一块托板。
          const base = new Kit(); block(base,.78,.09,1.06,M,...F.pivot); toy.root.add(base.mesh());
          cone.removeFromParent(); cone.position.set(0,0,0);
          cone.quaternion.setFromUnitVectors(new THREE.Vector3(...F.axis).normalize(),new THREE.Vector3(0,1,0));
        }
        // 转正后沿竖直方向收短，让顶点仍在四米二附近。
        const mount = new THREE.Group(); mount.add(cone ?? scoop());
        if(cone) mount.scale.y = F.scale;
        const upright = new THREE.Group(); upright.add(mount);
        const pool = def('cone'+tag,upright,2,light);
        if(far) art.cone.far = pool; else art.cone = pool;
      }
      const proto = id==='wedding' ? wedding(toy,far) : toy?.root ?? (id==='glass' ? pane() : id==='donut' ? donut() : id==='carts' ? cart() : truck(id==='fire'));
      const pool = def(id+tag,proto,id==='wedding' ? K.cars : id==='carts' ? K.carts*2 : 2,light);
      if(far) art[id].far = pool; else art[id] = pool;
    }
  }
  return art;
}
export function detail(pool,ds) { return pool.far && (ds>F.near || ds < -F.behind) ? pool.far : pool; }
// 圈孔正对来车，转向糖霜面后滚动方向也要反过来。
export function rollRing(m,r,a) {
  m.multiply(_a.makeTranslation(0,r,0)).multiply(_b.makeRotationZ(a)).multiply(_a.makeRotationY(Math.PI)).multiply(_b.makeTranslation(0,-r,0));
}
export function drawCross(g,c,m) {
  const A = g.traffic.art, kind = c.toy, ds = c.s-g.van.s;
  if(kind==='donut' || kind==='glass') {
    m.multiply(_a.makeRotationY(c.cross*T));
    if(kind==='donut') rollRing(m,c.hl,c.roll);
    else m.multiply(_a.makeTranslation(0,F.glass,0));
  }
  detail(A[kind],ds).push(m);
  if(kind==='icecream') {
    const u = clamp((g.t-(c.zone?.toss ?? -Infinity))/F.shake,0,1);
    const a = F.angle*Math.sin(g.t*F.sway) - F.toss*Math.sin(u*Math.PI*2)*(1-u);
    detail(A.cone,ds).push(m.multiply(_a.makeTranslation(...F.pivot)).multiply(_b.makeRotationX(a*rad)));
  }
  if(!c.wreck && (!c.slot || kind==='wedding')) {
    const carts = kind==='carts', reach = carts ? K.pitch*(K.carts-1)/2 : 0;
    if(!carts || !c.zone.scattered) g.fx.glow('warm',c.s,c.x-c.cross*reach,F.glow,kind==='glass'||kind==='donut' ? c.cross*T : c.yaw,Math.max(1,c.hl+reach));
  }
}
export function drawZone(g,z) {
  const A = g.traffic.art, d = -z.side;
  if (z.cream) { const y = z.y, w = y ? 1 : 1.85; A.cream.push(g.track.matrix(_m,z.s,z.cx,y+.17,0,0,0,w,y ? 1 : .42,w)); }
  if (z.crew == null) return;
  const u = clamp(z.dive,0,1), jump = Math.sin(u*Math.PI), glass = z.kind === 'glass';
  for(let sd=-1;sd<=1;sd+=2) {
    if (!glass && sd === d) continue;
    const x = z.crew + sd * (glass ? 2.53 : .9), edge = sd*(g.track.half(z.s)+2), at = x+(edge-x)*u;
    g.dyn.put(A.worker,z.s,at, jump*1.55 + (u || z.frozen ? 0 : Math.abs(Math.sin(g.t*9))*.09), -sd*T, jump*1.22);
    g.fx.blob(z.s,at,jump,0,.66,.66);
  }
}
