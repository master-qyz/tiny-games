// 小车的积木初稿。都在进场时烘好，车轮沿 X 轴，车头朝 +Z。
import * as THREE from 'three';
import { Kit, box, cyl, sphere, torus } from '../art/kit.js';
import { model } from '../art/gpt/index.js';
import { flatten } from './pool.js';

const Y='#ffbd21',R='#f33a40',W='#fff6dc',B='#20263e',A='#21baba',M='#a4cede',T=Math.PI/2;
const ids=['bike','moto','pmoto','chair','dog','hotdog','boxes','pram','bed','bot','board','kick'];
export function lifeToys(g=null) {
  const out={};
  for(const id of ids) for(const far of [false,true]) {
    const name='l_'+id+(far?'_far':'');
    const source=model(name),toy=source?.root ?? draft(id,far);
    // 骑警沿用同一辆车，近处换上原有远轮，远处用积木轮。红蓝灯已经跟车单独闪。
    if(id==='pmoto'&&source) {
      const wheels=far?null:model(name+'_far')?.nodes;
      if(far)source.nodes.lamp.visible=false;
      for(const key of ['wheelF','wheelR']) {
        const w=source.nodes[key];
        if(far) w.geometry=new Kit().add(new THREE.CylinderGeometry(.306,.306,.18,5),B,'rubber',{rz:T}).geometry();
        else if(wheels)w.geometry=wheels[key].geometry;
      }
    }
    out[id+(far?'Far':'')]=g ? g.dyn.def(name,()=>toy,8,{cast:false}) : flatten(toy)[0].geometry;
  }
  return out;
}
function draft(id,far) {
  const k=new Kit(), n=far?5:9;
  const b=(x,y,z,w,h,l,c,rx=0,rz=0,bevel=0)=>k.add(box(w,h,l,bevel),c,'paint',{x,y,z,rx,rz});
  const c=(x,y,z,r,h,col,rz=T)=>k.add(new THREE.CylinderGeometry(r,r,h,n),col,'satin',{x,y,z,rz});
  const wheel=(x,z,r,h=.12)=>{ c(x,r,z,r,h,B); if(!far)c(x,r,z,r*.57,h+.02,M); };
  if(far) {
    // 远处每件只留辨认用的轮廓。滑板本来就只有两只轴。
    if(id==='bike'||id==='moto'||id==='pmoto') {
      wheel(0,.57,.34); wheel(0,-.57,.34);
      b(0,.71,0,id==='bike'?.13:.49,.32,1.13,id==='pmoto'?W:id==='bike'?A:R);
      b(0,.8,.43,.09,.73,.092,M,-.32); b(0,1.08,.31,.64,.08,.08,B);
      if(id==='pmoto') b(0,1.14,.48,.61,.43,.07,M);
    } else if(id==='chair') {
      b(0,.43,0,.69,.43,1,A); b(0,.87,-.44,.62,.84,.19,B);
      for(const d of [-1,1]) { wheel(.32*d,-.22,.35); wheel(.26*d,.41,.14); }
      b(.31,1.06,-.46,.041,1.12,.04,W); b(.31,1.54,-.52,.11,.22,.3,R);
    } else if(id==='dog') {
      b(0,.24,0,.29,.33,.58,'#ce7835'); b(0,.45,.23,.33,.31,.3,W);
      for(const d of [-1,1]) b(.16*d,.48,.19,.08,.21,.15,B);
      b(0,.43,-.27,.075,.28,.072,W,-.6);
    } else if(id==='boxes') {
      b(0,.95,0,.49,1.9,.5,Y); for(let i=0;i<3;i++)b(0,.4+i*.54,0,.51,.24,.51,R);
    } else if(id==='pram') {
      b(0,.5,0,.54,.49,.76,'#ff688d'); b(0,.83,.23,.56,.37,.4,Y,.4); b(0,.81,-.37,.48,.05,.55,M,1);
      for(const d of [-1,1])wheel(0,d*.25,.15,.49);
    } else if(id==='bot') {
      b(0,.41,0,.53,.6,.63,W); b(0,.5,.32,.5,.17,.05,B); b(0,.8,0,.12,.28,.067,R); wheel(0,0,.16,.56);
    } else if(id==='bed'||id==='hotdog') {
      b(0,.59,0,.95,.6,1.86,id==='bed'?W:Y);
      if(id==='bed') { b(0,.98,-.21,.89,.27,1.32,A); b(0,.92,-.94,.96,.35,.05,W); }
      else { b(0,1.26,0,.11,1,.11,B); b(0,1.79,0,1,.21,1.76,W); b(0,2.05,0,.56,.34,1.8,R); }
      for(const d of [-1,1])wheel(0,.64*d,.21,.86);
    } else {
      b(0,.13,0,.24,.08,.84,A); for(const d of [-1,1]) b(0,.07,d*.31,.19,.13,.12,B);
      if(id==='kick') { b(0,.64,.38,.074,1,.07,M); b(0,1.11,.38,.49,.061,.07,B); }
    }
    return k.mesh();
  }
  if(id==='bike'||id==='moto'||id==='pmoto') {
    const bike=id==='bike', police=id==='pmoto', paint=police?W:bike?A:R,l=bike?.55:.68;
    for(const z of [-l,l]) {
      if(bike&&!far) k.add(torus(.297,.043,4,10),B,'rubber',{z,y:.34,ry:T}); else wheel(0,z,.34,bike?.067:.21);
      b(0,.53,z*.7,.08,.078,.8,M,z<0?.69:-.69);
    }
    b(0,.7,-.04,bike?.089:.52,bike?.08:.4,1.04,paint,-.19,0,bike||far?0:.09);
    b(0,.86,-.26,bike?.24:.42,.1,bike?.28:.66,B);
    b(0,.83,.42,.083,.6,.09,M,-.32); b(0,1.08,.35,.72,.073,.08,B);
    if(!far) {
      if(bike) { b(0,.64,-.16,.072,.52,.08,A,-.4); b(0,.57,.21,.073,.62,.07,A,.76); }
      else { c(0,.56,0,.21,.56,M); b(0,.86,.58,.31,.24,.18,Y,0,0,.056); b(0,.75,-.68,.29,.13,.07,R); }
    }
    if(police) {
      b(0,1.17,.48,.63,.51,.076,M,-.25);
      for(const d of [-1,1]) { b(.33*d,.68,-.54,.25,.41,.54,W); b(.33*d,.65,-.54,.26,.15,.55,B); }
    }
  } else if(id==='chair') {
    b(0,.44,0,.62,.33,.96,A); b(0,.92,-.38,.59,.73,.17,B,-.12);
    for(const d of [-1,1]) {
      wheel(d*.34,-.22,.355); wheel(d*.27,.43,.14);
      b(d*.32,.79,0,.13,.1,.55,B);
      if(!far) { c(d*.29,.41,-.51,.09,.32,M,0); b(d*.33,.97,.29,.04,.42,.04,M); b(d*.33,1.18,.32,.17,.11,.05,Y); }
    }
    b(.28,1.13,-.49,.033,1.12,.033,M); b(.28,1.62,-.61,.04,.21,.36,R);
  } else if(id==='dog') {
    const fur='#cf793d';
    b(0,.275,-.04,.29,.28,.54,fur,0,0,far?0:.06); b(0,.454,.185,.32,.31,.29,fur,0,0,far?0:.05);
    b(0,.37,.34,.17,.12,.14,W); b(0,.41,.4,.096,.07,.055,B); b(0,.34,.074,.31,.08,.12,R);
    for(const d of [-1,1]) {
      b(d*.153,.5,.16,.095,.24,.15,B,.37);
      b(d*.078,.48,.33,.04,.05,.03,B);
      for(const z of [-.18,.135]) b(.093*d,.095,z,.08,.19,.072,W,d*.42);
    }
    b(0,.399,-.325,.072,.26,.072,W,-.58);
  } else if(id==='kick'||id==='board') {
    const kick=id==='kick'; b(0,kick?.17:.12,0,.24,.08,kick?.93:.79,kick?A:'#ff5683');
    for(const d of [-1,1]) wheel(0,d*(kick?.45:.29),kick?.11:.067,kick?.08:.23);
    if(kick) { b(0,.61,.36,.063,1.06,.076,M,-.17); b(0,1.14,.27,.54,.058,.075,B); }
  } else if(id==='boxes') {
    for(let i=0;i<7;i++) { b(0,.13+i*.27,0,.49,.26,.5,i%2?Y:R,0,.03*Math.sin(i)); if(!far)b(0,.24+i*.27,0,.51,.052,.52,W); }
    b(0,.95,0,.052,1.9,.53,B);
  } else if(id==='bot') {
    b(0,.42,0,.57,.54,.68,W,0,0,far?0:.07); b(0,.52,.3,.49,.21,.11,B);
    for(const d of [-1,1]) { wheel(.25*d,0,.16); b(d*.11,.52,.36,.07,.088,.031,A); }
    b(0,.76,-.21,.04,.43,.04,M); b(.11,.91,-.21,.25,.14,.04,R);
  } else if(id==='pram') {
    b(0,.52,0,.54,.42,.78,'#ff688d',0,0,far?0:.08);
    b(0,.846,.182,.56,.38,.45,Y,.35,0,far?0:.08);
    b(0,.76,-.44,.48,.065,.63,M,.97); b(0,1,-.62,.61,.07,.07,B);
    for(const d of [-1,1]) for(const z of [-.29,.29]) wheel(.24*d,z,.16,.072);
  } else if(id==='bed') {
    b(0,.6,0,.96,.22,2.1,M); b(0,.81,0,.92,.2,2,W);
    b(0,1,.66,.72,.18,.49,W); b(0,1,-.25,.87,.26,1.27,A);
    for(const d of [-1,1]) { b(0,.85,d,.95,.42,.08,W); b(0,.85,1.05*d,.32,.1,.04,R); b(0,.85,1.05*d,.1,.32,.04,R); }
    for(const d of [-1,1]) for(const z of [-.82,.82]) { wheel(d*.4,z,.14); b(d*.4,.35,z,.061,.45,.061,B); }
  } else if(id==='hotdog') {
    b(0,.76,0,.92,.92,1.54,Y); b(0,1.24,0,1,.11,1.65,M);
    for(const d of [-1,1]) { wheel(d*.48,-.22,.36); b(d*.43,1.5,0,.06,.87,.061,B); }
    b(0,1.84,0,1.07,.16,1.81,R);
    for(let i=-3;i<=3;i++) b(0,1.79,.25*i,1.1,.19,.25,i%2?R:W);
    for(const d of [-1,1]) k.add(sphere(.212,n,5),'#ee9236','satin',{x:d*.17,y:2.06,sz:3.68});
    k.add(sphere(.17,n,5),R,'gloss',{y:2.19,sz:5.54});
    for(let i=-3;i<=3;i++) b(0,2.34,i*.19,.25,.05,.065,Y,i%2?.7:-.7);
  }
  return k.mesh();
}
