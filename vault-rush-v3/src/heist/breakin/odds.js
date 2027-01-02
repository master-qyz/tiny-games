// 小戏的道具。只有要转动的部分才拆件，合好后不再改顶点。每场结束跟舞台一起拆。
import * as THREE from 'three';
import { Kit, box, cyl, sphere, torus } from '../../art/kit.js';
import { toyMat } from '../../art/materials.js';

const H = Math.PI / 2, cream = '#fff3d2', gold = '#ffc94c', ink = '#202543', red = '#d3333c', jade = '#129789';
function prop(root, draw) {
  const k = new Kit(); draw(k); const o = new THREE.Mesh(k.geometry(), toyMat); o.receiveShadow = true; root.add(o); return o;
}
function block(k, w, h, d, c, x, y, z, rz = 0, ry = 0) { k.add(box(w,h,d,.008), c, 'satin', { x,y,z,rz,ry }); }
function disc(k, r, h, c, x, y, z, face = false) { k.add(cyl(r,r,h,24,.008), c, 'gloss', { x,y,z,rx:face ? H : 0 }); }
function chip(k) {
  disc(k,.63,.13,red,0,0,0); disc(k,.46,.146,cream,0,0,0); disc(k,.39,.155,red,0,0,0); block(k,.32,.17,.32,gold,0,0,0,0,H/2);
  for (let i=0;i<10;i++) { const a=i*Math.PI/5; block(k,.13,.145,.15,cream,.54*Math.sin(a),0,.54*Math.cos(a),0,a); }
}
function mat(k) {
  block(k,1.96,.042,1.18,'#682636',0,.023,0); block(k,1.89,.012,1.12,gold,0,.045,0); block(k,1.8,.015,1.04,'#ac2737',0,.056,0);
  for (const s of [-1,1]) { for (let j=-5;j<=5;j++) block(k,.16,.028,.046,cream,1.02*s,.02,j*.092); block(k,.21,.018,.21,gold,.68*s,.065,0,0,H/2); }
}
function belt(k) {
  block(k,4.8,.2,1.18,ink,0,.1,0);
  for (const s of [-1,1]) { block(k,4.86,.18,.09,gold,0,.13,.62*s); for (let i=-6;i<=6;i++) block(k,.14,.17,.02,ink,i*.37,.13,.68*s,.5); }
}
function money(k) {
  block(k,.57,.24,.32,jade,0,0,0); for (let j=-1;j<=1;j++) block(k,.56,.024,.327,cream,0,j*.065,0);
  block(k,.13,.258,.34,gold,0,0,0);
}
function crate(k) {
  block(k,2.24,2.24,.14,'#12547a',0,1.12,-1.3);
  for (const s of [-1,1]) { block(k,.13,2.28,1.44,'#1678a4',s*1.08,1.14,-.65); block(k,.15,2.28,.12,gold,s*1.08,1.14,.06); block(k,2.29,.12,1.48,'#126391',0,1.13+s*1.1,-.65); }
  for (let i=-3;i<=3;i++) block(k,.1,2.1,.04,'#27729c',i*.26,1.12,-1.2);
}
function wing(k,s) {
  block(k,1.04,2.2,.12,'#207fae',-.52*s,1.12,0);
  for (let i=1;i<5;i++) block(k,.08,2.1,.2,'#3498b9',-i*.2*s,1.12,0);
  block(k,.048,2.18,.24,cream,-.86*s,1.12,0); block(k,.25,.08,.05,gold,-.76*s,1,.14);
}
function plan(k) {
  block(k,1.55,1.09,.05,cream,0,0,0); block(k,1.47,1,.03,'#1d6595',0,0,.03);
  for (const s of [-1,1]) { block(k,.05,.46,.02,cream,.38*s,-.17,.06); block(k,.64,.065,.02,cream,.295*s,.24,.06,-s*.58); block(k,.09,.29,.03,gold,s*.08,.02,.08,s*.6); }
  block(k,.82,.05,.02,cream,0,-.4,.06); block(k,.075,.5,.04,gold,0,-.09,.07);
  disc(k,.12,.025,red,.54,.31,.07,true);
}
function clock(k,c) {
  disc(k,.36,.1,c,0,0,0,true); disc(k,.302,.03,cream,0,0,.058,true);
  for (let i=0;i<12;i++) { const a=i*Math.PI/6; block(k,.021,.05,.014,ink,.253*Math.sin(a),.253*Math.cos(a),.079,-a); }
  block(k,.22,.08,.12,c,0,.37,0); block(k,.42,.08,.2,c,0,-.34,0);
}
function hand(k) { block(k,.046,.22,.022,red,0,.095,0); block(k,.14,.05,.02,ink,-.06,0,.005); disc(k,.049,.04,ink,0,0,.015,true); }
export function props(D) {
  const R = D.root, p = (build,x=0,y=0,z=0) => { const m=prop(R,build); m.position.set(x,y,z); return m; };
  switch (D.id) {
    case 'round':
      D.door = p(k=>{
        disc(k,.078,2.23,gold,0,1.12,0);
        for (let i=0;i<3;i++) k.at({ry:i*Math.PI*2/3},()=>{
          for (const y of [.09,2.1]) block(k,1.56,.085,.06,gold,.78,y,0);
          block(k,.065,2.1,.07,gold,1.55,1.06,0); block(k,1.55,.1,.064,red,.78,.73,0); block(k,.11,.45,.09,cream,1.55,.89,0);
        });
      },-.48);
      p(k=>{ disc(k,1.62,.1,red,0,2.21,0); disc(k,1.66,.04,gold,0,2.15,0); for(let i=0;i<24;i++) k.add(sphere(.047,7,4),cream,'gloss',{x:1.62*Math.sin(i*Math.PI/12),z:1.62*Math.cos(i*Math.PI/12),y:2.2}); },-.48); break;
    case 'chip': D.chip=p(chip); for(let i=0;i<3;i++) p(chip,1.03,.09+.17*i,-.66); break;
    case 'wipe': case 'tip': D.mat=p(mat); break;
    case 'belt': case 'stamp':
      p(belt); D.track=p(k=>{for(let i=-5;i<=5;i++) for(const s of [-1,1]) block(k,.075,.015,.46,'#93ffaa',i*.44,.207,.19*s,0,s*.61);});
      if (D.id==='belt') D.money=p(money); else {
        D.stamp=p(k=>{ disc(k,.45,.13,ink,0,.09,0); disc(k,.41,.04,red,0,.018,0); disc(k,.13,.44,red,0,.33,0); disc(k,.28,.14,red,0,.61,0); disc(k,.29,.055,gold,0,.55,0); });
        D.seal=p(k=>{disc(k,.21,.02,cream,0,0,0,true); disc(k,.175,.03,red,0,0,.01,true); block(k,.06,.14,.01,cream,-.066,-.03,.031,.76); block(k,.061,.24,.01,cream,.036,.013,.031,-.63);});
      } break;
    case 'box': p(crate,0,0,-.24); D.left=p(k=>wing(k,-1),-1.05,0,-.08); D.right=p(k=>wing(k,1),1.05,0,-.08); break;
    case 'ring':
      D.ring=p(k=>{ k.add(torus(.67,.142,9,32),'#ff5634','gloss',{rx:H}); for(let i=0;i<4;i++) k.add(torus(.67,.15,8,6,.34),cream,'gloss',{rx:H,rz:i*H}); });
      D.hook=p(k=>{ // 四根绳兜住圈，收在头顶的横架上，再挂一只大钩：一看就是吊进来的
        const r=.52, top=2.14; for(const sx of [-1,1]) for(const sz of [-1,1]) { disc(k,.026,top,cream,sx*r,top/2,sz*r); disc(k,.055,.1,ink,sx*r,.14,sz*r); }
        for(const s of [-1,1]) { block(k,2*r+.12,.09,.09,gold,0,top,s*r); block(k,.09,.09,2*r+.12,gold,s*r,top,0); } block(k,2*r,.08,.1,ink,0,top,0);
        k.add(torus(.15,.05,8,18,4.7),gold,'metal',{y:top+.17,rz:1.53}); block(k,.34,.3,.2,gold,0,top+.5,0); block(k,.11,.28,.22,ink,0,top+.5,0,.41); disc(k,.045,4,ink,0,top+2.6,0);
      }); break;
    case 'map': D.plan=p(plan); break;
    case 'watch':
      p(k=>{block(k,2.48,.12,.4,'#813f2a',0,.38,.6); for(const s of [-1,1]) block(k,.1,.34,.24,ink,s,.17,.6);});
      D.faces=[]; D.hands=[];
      for(let i=0;i<3;i++) { const x=(i-1)*.787; D.faces.push(p(k=>clock(k,[jade,red,gold][i]),x,1,.6)); D.hands.push(p(hand,x,1,.702)); } break;
    case 'still': p(k=>{ disc(k,.67,.2,'#84553c',0,.1,0); disc(k,.71,.05,gold,0,.21,0); block(k,.42,.09,.025,gold,0,.095,.673); },-.57); break;
    case 'pop': D.money=p(money); break;
  }
}
