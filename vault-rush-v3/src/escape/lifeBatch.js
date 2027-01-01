// 街坊用 people.js 的木偶身段。整个人、整辆车在进场时一次烘好，换步只换合批里的几何编号。
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, box, quad, sphere } from '../art/kit.js';
import { ToyMaterial } from '../art/materials.js';
import { model } from '../art/gpt/index.js';
import { LIFE as K } from '../data/tune.js';
import { lifeToys } from './lifeToys.js';

const W=0xfff8d5,B=0x1d2144,R=0xff2842,Y=0xffcd12,A=0x0deaca,H=0x492032,F=0xffb781;
const coat={clerk:0x137dff,lady:0xff237a,kid:Y,elder:0x342d69,granny:0xc61cec,rider:0xcaff14,courier:0xff7009,cop:0x1852dc,
  mint:0x00dabe,coral:0xff4322,lilac:0x8642ff,cream:0xffb313};
const types={mint:'clerk',cream:'clerk',coral:'lady',lilac:'kid'};
const steps=['walk0','walk1','walk2','walk3'],poses=[...steps,'idle','jump','ride','sit'];
const mat=new ToyMaterial();mat.name='lifeBatch';mat.userData.shared=true;
const bar=new T.Vector3(),up=new T.Vector3(0,1,0),rot=new T.Quaternion(),tr=new T.Matrix4(),cen=new T.Vector3(),stretch=new T.Vector3();
function draft(who,pose,far) {
  const k=new Kit(),kind=types[who]||who,c=coat[who],old=kind==='elder'||kind==='granny',granny=kind==='granny',lady=kind==='lady'||granny,kid=kind==='kid',cop=kind==='cop',helmet=cop||kind==='rider'||kind==='courier',hair=old?W:who==='coral'?0x8f3716:H;
  const sit=pose==='sit',cling=pose==='cling',ride=pose==='ride',bent=ride||sit||cling, jump=pose==='jump',raise=pose==='raise', stride=[.3,.04,-.3,-.04][steps.indexOf(pose)]||0;
  const hip=cling?.32:sit?.51:ride?.72:.69, head=hip+.82, z=ride?.18:cling?.29:0,skin=who==='mint'||who==='coral'?0xbd683c:F;
  const b=(col,x,y,z,w,h,l,rx=0,rz=0)=>k.add(box(w,h,l,0),col,'satin',{x,y,z,rx,rz});
  const dot=(col,x,y,z,w,h,ry=0)=>k.add(new T.CircleGeometry(.5,6),col,'satin',{x,y,z,ry,sx:w,sy:h});
  const limb=(col,x,y,z,X,Y,Z,r)=>{
    bar.set(X-x,Y-y,Z-z); const l=bar.length();
    tr.compose(cen.set((X+x)/2,(Y+y)/2,(Z+z)/2),rot.setFromUnitVectors(up,bar.normalize()),stretch.set(r,l,r));
    k.at(tr,()=>k.add(new T.CylinderGeometry(1,1,1,far?3:4,1,true),col,'satin'));
  };
  // 远处保留头发、衣色和两条岔开的腿。近处头身分开塑形，眼镜、领带、徽章都烘在同一件上。
  k.add(new T.CylinderGeometry(.29,lady?.385:.266,.63,far?4:7,1,true),c,'lit',{y:hip+.255,z:z*.45,sz:.78,rx:z*1.8});
  if(far) {
    k.add(new T.OctahedronGeometry(.395),skin,'satin',{y:head,z});
    b(helmet?c:hair,0,head+.16,z,.51,.22,.46);
    for(const j of [-1,1])limb(B,j*.13,hip,0,j*.155,.02,bent?.31:j*stride,.112);
    return k.geometry();
  }
  k.at({ry:sit&&kind==='elder'?Math.PI:0},()=>{
    k.add(sphere(.326,8,4),skin,'satin',{y:head,z,sy:1.02,ry:Math.PI/8});
    const cap=helmet?cop?W:c:hair;
    k.add(new T.CylinderGeometry(.29,.351,.195,8,1,true),cap,'satin',{y:head+.213,z:z-.041,ry:Math.PI/8});
    k.add(new T.CircleGeometry(.29,8,Math.PI/8),cap,'satin',{y:head+.31,z:z-.041,rx:-Math.PI/2});
    if(helmet||kid) b(cop?0x1189ff:kid?R:W,0,head+.16,z+.23,.63,.059,.32);
    if(lady) {
      k.add(new T.OctahedronGeometry(.173),hair,'satin',{y:head+.33,z:z-.17});
      k.add(new T.CylinderGeometry(.141,.146,.072,5,1,true),Y,'satin',{y:head+.26,z:z-.146});
    }
    if(helmet||old&&!granny)b(B,0,head+.012,z+.285,.59,.152,.085);
    for(const j of [-1,1]) {
      if(helmet||old&&!granny) dot(A,j*.134,head+.04,z+.33,.121,.035);
      else {
        dot(granny?R:W,j*.122,head+.006,z+.293,.172,.151,j*.38);
        dot(B,j*.118,head+.002,z+.304,.083,.108,j*.38);
      }
    }
    dot(R,0,head-.132,z+.284,.143,.078);
    if(old&&!granny)b(W,0,head-.089,z+.31,.32,.076,.071);
  });
  for(const j of [-1,1]) {
    const x=j*.149, toe=pose==='stamp'&&j<0?.32:.082;
    if(bent) {limb(B,x,hip,0,x,hip-.055,.37,.11);limb(B,x,hip-.055,.37,x,toe,.31,.093);}
    else limb(B,x,hip,0,x,toe,j*stride,.104);
    b(W,x,toe,(bent?.31:j*stride)+.052,.194,.136,.307);
    const cane=granny&&j>0, X=j*(jump?.52:.337),Y=cane?raise?1.85:.95:jump?head+.31:hip+(bent?.24:.02),Z=cane?.36:jump?.13:bent?.46:-j*stride;
    limb(c,j*.205,hip+.506,z*.73,X,Y,Z,.1);
    k.add(new T.OctahedronGeometry(.143),skin,'satin',{x:X,y:Y,z:Z});
    if(cane) {
      limb(0x592228,X,Y,Z,X,raise?3.12:.03,.46,.081);
      b(0xffcd12,X,raise?3.1:Y,.45,.47,.145,.156);
      if(raise)b(R,X,2.83,.45,.168,.21,.16);
    }
    if(!bent&&!jump&&!granny&&j>0&&!kid&&!helmet&&!old) b(lady?A:0x743920,X,Y-.202,Z,.186,.346,.436);
  }

  if(kid)b(0x1188ff,0,hip+.31,-.2,.44,.46,.219);
  if(!lady&&!kid&&!helmet&&!old)k.add(quad(.085,.39),Y,'satin',{y:hip+.308,z:.233});
  k.add(new T.CylinderGeometry(lady?.38:.286,lady?.38:.286,.079,6,1,true),old?Y:W,'satin',{y:hip+.087,z:z*.2,sz:.77});
  return k.geometry();
}
// 正式模型一种人只有一身衣服，同一伙人站一起会撞衫。备用的几位照原模型另染一份：按颜色认出外衣、头发、帽子，深浅按原来的比例留着。
const hsl=new T.Color(),tone={},want=new T.Color(),goal={};
const DYE={
  mint:  [[.5,.64,.4,1,0x17a37f],[0,.12,0,.28,0x8a5a2a]],     // 绿衬衫、栗色头发
  cream: [[.5,.64,.4,1,0xf0b840],[0,.12,0,.22,0xc9ccd6]],     // 黄衬衫、花白头发
  coral: [[0,.05,.6,.62,0x2f78cf],[0,.05,.3,.36,0xe0a83e]],   // 蓝大衣、金头发
  lilac: [[.44,.56,.4,.5,0x8a4fd0],[.09,.13,.8,.7,0x35b6e8]], // 紫上衣、蓝帽子
};
function dye(g,who) {
  const rules=DYE[who],c=g.attributes.color;if(!rules||!c)return g;
  for(let i=0;i<c.count;i++) {
    hsl.setRGB(c.getX(i),c.getY(i),c.getZ(i)).getHSL(tone,T.SRGBColorSpace);
    const r=rules.find(([a,b,s,l])=>tone.h>=a&&tone.h<=b&&tone.s>=s&&tone.l<=l);if(!r)continue;
    want.set(r[4]).getHSL(goal,T.SRGBColorSpace);
    hsl.setHSL(goal.h,goal.s,Math.min(.92,goal.l*tone.l/PLAIN[who][rules.indexOf(r)]),T.SRGBColorSpace);c.setXYZ(i,hsl.r,hsl.g,hsl.b);
  }
  return g;
}
const PLAIN={mint:[.5,.13],cream:[.5,.13],coral:[.51,.28],lilac:[.28,.6]}; // 原来那一块颜色有多亮，深浅拿它当尺子
// 车漆、上衣、头盔。只染车和骑姿，深浅沿用原有的明暗。
export const paints=[
  [0xd83321,0xff8310,0xffc11f],[0x1597be,0x16c5a8,0xf6fff2],[0xffc82a,0x8241e4,0xd3ff32],
  [0x5c36cf,0xff4d82,0x4bc9ff],[0x24bb6c,0x2195ff,0xff4126],[0xe83379,0xffc213,0x293051]
];
function paint(g,k,j) {
  const cop=k==='cop'||k==='pmoto',shirt=paints[j],c=g.attributes.color,h=g.attributes.position;
  for(let i=0;i<c.count;i++) {
    hsl.setRGB(c.getX(i),c.getY(i),c.getZ(i)).getHSL(tone,T.SRGBColorSpace);
    const {h:a,l,s}=tone;
    if(s<.27||l<.105)continue;
    let light,cap=false;
    if(cop) {
      if(a<.54||a>.7||!j)continue;
      light=.32;
    } else if(k==='moto') { if(a>.053&&a<.97||s<.54)continue;light=.49; }
    else if(k==='bike') { if(a<.41||a>.55)continue;light=.34; }
    else {
      if(k==='elder') { if(!(a>.43&&a<.6||a>.63&&a<.74))continue;light=.27; }
      else if(k==='rider') { if(a<.15||a>.28)continue;light=.5; }
      else { if(a>.07||s<.8)continue;light=.54; }
      cap=h.getY(i)>1.34;
    }
    want.set(cop?k==='cop'?0x23a0dc:0x2a79cf:shirt[k==='bike'||k==='moto'?0:cap?2:1]).getHSL(goal,T.SRGBColorSpace);
    hsl.setHSL(goal.h,goal.s,Math.min(.94,goal.l*l/light),T.SRGBColorSpace);c.setXYZ(i,hsl.r,hsl.g,hsl.b);
  }
  return g;
}
// 后箱、风挡和两侧挎包只拼一次。跟原车用同一个合批编号，不再占每帧的小件池。
function luggage(g,j) {
  if(!j)return g;
  const k=new Kit();
  if(j%3===1)k.add(box(.64,.42,.48,0),Y,'paint',{y:1,z:-.69});
  if(j%3===2)k.add(box(.66,.51,.07,0),0xb6dced,'paint',{y:1.25,z:.63,rx:-.28});
  if(j>=3)for(const d of [-1,1])k.add(box(.21,.4,.54,0),H,'leather',{x:d*.33,y:.7,z:-.52});
  return mergeGeometries([g,k.geometry()]);
}
let atlas;
function bake() {
  const geos=[],people={},toys={},add=g=>{
    g.boundingBox||g.computeBoundingBox();
    const id=geos.length;geos.push(g);
    return {id,tris:g.index.count/3,h:g.boundingBox.max.y};
  };
  for(const [key,g] of Object.entries(lifeToys()))toys[key]=add(g);
  const loaded={};
  for(const who of Object.keys(coat)) {
    const name=types[who]||who, names=name==='granny'?[...poses,'raise','stamp']:name==='cop'?[...poses,'cling']:poses;
    const all=people[who]=[];
    for(const far of [false,true]) {
      const id='p_'+name+(far?'_far':'');
      const own=DYE[who];if(loaded[id]&&!own) { all.push(loaded[id]);continue; }
      const nodes=model(id)?.nodes, table={};all.push(table);
      if(nodes&&!own)loaded[id]=table;
      for(const pose of names) {
        const o=nodes?.[pose];
        if(o) {
          o.updateWorldMatrix(true,false);
          table[pose]=add(dye(o.geometry.clone().applyMatrix4(o.matrixWorld),who)); table[pose].official=true;
        } else table[pose]=add(draft(who,pose,far));
      }
    }
  }
  for(const ride of ['moto','bike','pmoto'])for(let j=0;j<(ride==='pmoto'?2:paints.length);j++)for(const far of [0,1]) {
    const suffix=far?'Far':'',body=toys[ride+suffix];
    if(ride==='pmoto'&&!j)toys[ride+j+suffix]=body;
    else {
      const g=paint(geos[body.id].clone(),ride,j);
      toys[ride+j+suffix]=add(ride==='moto'&&!far?luggage(g,j):g);
    }
    for(const who of ride==='pmoto'?['cop']:ride==='bike'?['rider','courier']:['elder','courier']) {
      const table=people[who][far];
      table['ride'+j]??=ride==='pmoto'&&!j?table.ride:add(paint(geos[table.ride.id].clone(),who,j));
    }
  }
  return {geos,people,toys};
}
export class StreetBatch {
  constructor(g) {
    const {geos,people,toys}=atlas??=bake();
    this.people=people;this.toys=toys;
    let nv=0,ni=0;
    for(const geo of geos){nv+=geo.attributes.position.count;ni+=geo.index.count;}
    const mesh=this.mesh=new T.BatchedMesh(K.cast*2,nv,ni,mat);
    mesh.name='l_street';mesh.frustumCulled=mesh.sortObjects=false;mesh.receiveShadow=true;
    for(const geo of geos) mesh.addGeometry(geo);
    this.ids=new Int32Array(K.cast*2);
    for(let i=0;i<this.ids.length;i++)mesh.setVisibleAt(mesh.addInstance(0),false);
    this.n=this.last=0;g.scene.add(mesh);
  }
  begin(){this.last=this.n;this.n=0;}
  push(o,m) {
    const j=this.n++,mesh=this.mesh;
    if(j>=this.last)mesh.setVisibleAt(j,true);
    if(o.id!==this.ids[j]) {mesh.setGeometryIdAt(j,o.id);this.ids[j]=o.id;}
    mesh.setMatrixAt(j,m);
  }
  end(){for(let j=this.n;j<this.last;j++)this.mesh.setVisibleAt(j,false);}
}
export function poseOf(p) {
  if(p.roof&&p.ride!=='pmoto')return 'cling';
  if(p.away&&p.paint==null)return 'jump';
  if(p.kind==='granny'&&p.raise)return p.act.stamp&&!p.tap?'stamp':'raise';
  if(p.kind==='chair'||p.seated)return 'sit';
  if(p.ride==='bike'||p.ride==='moto'||p.ride==='pmoto')return 'ride';
  if(p.cheer||p.atY>K.jump||p.kind==='juggle')return 'jump';
  return p.speed&&p.kind!=='skate'?steps[Math.floor(p.t*K.stride+p.phase)%4]:'idle';
}
