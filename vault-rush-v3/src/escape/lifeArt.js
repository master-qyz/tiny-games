// 街坊和小车走同一批，绳子、桌椅和手持物用两池小零件。
import * as THREE from 'three';
import { Kit, box } from '../art/kit.js';
import { LIFE as K } from '../data/tune.js';
import { clamp, lerp } from '../core/util.js';
import { StreetBatch, poseOf } from './lifeBatch.js';

const B=0x20253d, W=0xfff7de, R=0xff3846, A=0x20cbbc, M=0xb6dced, Y=0xffc12d, F=0xffb385, U=0x268cff, H=0x653329;
const sides=[-1,1], PI=Math.PI, unit=x=>clamp(x,0,1);
const m=new THREE.Matrix4(), a=new THREE.Matrix4(), save=new THREE.Matrix4(), q=new THREE.Quaternion(), e=new THREE.Euler(), xyz=new THREE.Vector3(), size=new THREE.Vector3(), color=new THREE.Color(), up=new THREE.Vector3(0,1,0), dir=new THREE.Vector3();
const part=(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>a.compose(xyz.set(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),size.set(sx,sy,sz));
const points = new Set(['bike','moto','club','delivery','gang','chair','patrol']);
const small=(geo)=>new Kit().add(geo,'#ffffff','paint').mesh();
export class LifeArt {
  constructor(g) {
    this.g=g; this.batch=new StreetBatch(g); this.root=new THREE.Matrix4();
    this.block=g.dyn.def('l_block',()=>small(box(1,1,1,0)),560,{cast:false,colors:true});
    this.round=g.dyn.def('l_round',()=>small(new THREE.CylinderGeometry(.5,.5,1,7)),160,{cast:false,colors:true});
  }
  begin() { this.draws=0; this.cost=0; this.batch.begin(); }
  /** 这人连车在近、远两档最多多少面。换步子面数会变，按最多的那步算，分配才不会跟着脚步来回变 */
  price(p) {
    const table=this.batch.people[p.face],toys=this.batch.toys,top=t=>t.top??=Math.max(...Object.values(t).map(o=>o.tris)),k=p.ride||p.kind,far=toys[k+'Far']?.tris||0;
    p.price=[top(table[1])+far+K.parts,top(table[0])+(toys[k]?.tris||far)+K.parts]; return p.price;
  }
  /** 谁画、画哪一档，进画面时就定下来：画出来的一直画到开过去，换成近的就不再换回去。超预算只拦刚从远处进来的，不许半路消失 */
  plan(list) {
    const v=this.g.van; let cost=0,acts=false;
    for(const p of list) {
      const d=p.atS-v.s; if(p.atS<0||d>K.far){p.grade=0;continue;}
      if(p.act)acts=true; if(p.grade){if(p.grade===2&&d>K.near+K.leave&&!p.act)p.grade=1;cost+=(p.price||this.price(p))[p.grade-1];}
    }
    const top=K.modelCost[+acts];
    for(const p of list) {
      if(p.atS<0||p.grade)continue; const d=p.atS-v.s; if(d>K.far)continue;
      const need=(p.price||this.price(p))[0]; if(p.act||d>K.enter&&cost+need<=top){p.grade=1;cost+=need;}
    }
    for(const p of list) {
      if(p.grade!==1)continue; const d=p.atS-v.s; if(!p.act&&(d>=K.near||d<-K.group.back))continue;
      const more=p.price[1]-p.price[0]; if(p.act||cost+more<=top){p.grade=2;cost+=more;}
    }
  }
  toy(k,x=0,y=0,z=0,rz=0,ry=0) {
    const geo=this.batch.toys[k];
    if(!geo) return false;
    this.cost+=geo.tris; this.draws=1;
    this.batch.push(geo,m.multiplyMatrices(this.root,part(x,y,z,1,1,1,0,ry,rz)));return true;
  }
  put(pool,c) {
    const i=pool.push(m.multiplyMatrices(this.root,a));
    if(i>=0) (c.isColor?c:color.setHex(c)).toArray(pool.cull.tint,i*3);
  }
  b(c,x,y,z,w,h,l,rx=0,rz=0,ry=0) { part(x,y,z,w,h,l,rx,ry,rz); this.put(this.block,c); }
  c(c,x,y,z,w,h,l,rz=0,rx=0) { part(x,y,z,w,h,l,rx,0,rz); this.put(this.round,c); }
  rod(c,x,y,z,X,Y,Z,w) {
    dir.set(X-x,Y-y,Z-z); const l=dir.length(); if(l<.001)return;
    a.compose(xyz.set((x+X)*.5,(y+Y)*.5,(z+Z)*.5),q.setFromUnitVectors(up,dir.multiplyScalar(1/l)),size.set(w,l,w)); this.put(this.block,c);
  }
  // 两端各自跟路面走，钩索、狗绳、拐杖都是一根有方向的短杆。
  link(c,x,y,z,s,X,Y,w) {
    save.copy(this.root).invert(); this.g.track.pos(s,X,Y,xyz).applyMatrix4(save); this.rod(c,x,y,z,xyz.x,xyz.y,xyz.z,w);
  }
  vehicle(k,x=0,y=0,z=0,rz=0) {
    if(this.close&&this.toy(k,x,y,z,rz))return;
    this.toy(k+'Far',x,y,z,rz);
  }
  draw(p) {
    const g=this.g,v=g.van,k=p.kind,t=p.t,s=p.atS,x=p.atX,y=p.atY,d=s-v.s,sd=p.side;
    p.drawn=p.lowRes=false;
    if(!p.act&&d< -K.group.back&&g.cam.back<.1)return;
    if(!p.grade)return;
    this.close=p.grade===2;
    const scale=(p.act?K.star:K.scale)*(p.act?1:Math.max(.05,unit((K.far-d)/K.grow))); // 远处的从小长到大，不是一下蹦出来
    p.high=scale*(k==='dog'?.61:k==='birds'?.51:k==='cat'?1.34:k==='bed'?1.45:k==='hotdog'?2.37:1);
    p.drawn=true;
    const slope=g.track.tilt(s,p.yaw,1); g.track.matrix(this.root,s,x,y+slope.y,p.yaw,p.pitch+slope.p,p.roll+slope.r,scale);
    if(this.close) g.fx.blob(s,x,y,p.yaw,k==='dog'?.69:scale,points.has(k)?2.5:1.1);
    if(this.close && (k==='phone'||k==='wait'&&!p.i)) {
      save.copy(this.root);
      const at=k==='phone'?p.start+p.dir*(K.phone+K.pole):p.start;
      g.track.matrix(this.root,at,p.side*(g.track.half(at)+p.lane),.18,k==='phone'?0:-sd*PI/2);
      const a=k==='phone'?0:.61;
      this.c(B,a,1.6,0,.133,3.2,.133);
      if(k==='wait') { this.b(U,a,2.4,0,.78,.89,.09); this.b(W,a,2.4,0,.52,.44,.1); }
      else this.b(Y,a,1.26,0,.15,.21,.15);
      this.root.copy(save);
    }
    if(k==='fans'&&p.box) {
      save.copy(this.root);g.track.matrix(this.root,s,x,K.welcome.step*.5);
      this.b(p.i%2?Y:R,0,0,0,K.welcome.between,K.welcome.step,1.21);
      this.root.copy(save);
    }
    if(k==='birds') {
      this.c(W,0,.23,0,.38,.24,.46); this.b(B,0,.41,.18,.18,.2,.18); this.b(Y,0,.4,.31,.1,.05,.12);
      for(const j of sides)this.b(M,.24*j,.25,0,.43,.065,.24,0,j*Math.sin(t*23)); return;
    }
    if(k==='dog') {
      if(!this.toy(this.close?'dog':'dogFar')) { this.b(H,0,.25,0,.28,.3,.63); this.b(W,0,.43,.23,.3,.31,.31); }
      const o=p.owner; this.link(p.i%2?R:B,0,.44,0,o.atS,o.atX,o.atY+scale*1.01,.027);
      this.b(Y,0,.45,-.3,.052,.22,.054,0,Math.sin(t*18)*.79); return;
    }
    if(k==='cat') {
      this.c(A,0,.14,0,1.24,.28,1.24); this.c(B,0,.23,0,1.25,.09,1.25);
      this.c(Y,0,.59,0,.51,.62,.56); this.b(Y,0,1,0,.6,.46,.48);
      for(const j of sides) { this.b(Y,.21*j,1.22,0,.17,.21,.17,0,.55*j); this.b(B,.14*j,1,.25,.087,.13,.05); }
      this.b(W,0,.9,.25,.29,.13,.06); this.rod(Y,0,.45,-.24,.39,.96,-.51,.12); return;
    }
    if(k==='bots'||k==='hotdog'||k==='bed') {
      this.vehicle(k==='bots'?'bot':k);
      if(k==='bots') { this.b(M,0,1,-.22,.043,.76,.043);this.b(R,.14,1.28,-.22,.32,.22,.062,0,Math.sin(t*9)*.2);p.high=scale*1.4; }
      if(k==='bed') { this.c(F,0,1.28,.56,.56,.49,.56); this.b(W,0,1.47,.56,.59,.13,.57); this.b(R,0,1.49,.255,.19,.07,.035); this.b(R,0,1.49,.255,.07,.18,.035);for(const j of sides)this.b(B,j*.107,1.32,.3,.052,.082,.058); p.high=scale*1.58; if(d<K.shout) for(const j of sides){ const high=1.48+j*.23*Math.sin(t*12); this.rod(A,j*.18,1,.28,j*.53,high,.24,.17);this.b(F,j*.53,high,.24,.17,.17,.17); } }
      if(k==='hotdog'&&d<K.shout) for(let j=-1;j<=1;j++)this.b(Y,j*.35,2.64+Math.sin(t*8+j)*.4,j*.6,.16,.22,.19,t*4);
      return;
    }
    if(p.away || p.roof) {
      if(p.away) {
        const u=unit((g.t-p.away)/K.land);
        if(u>.56) {
          this.b(p.land>1?R:Y,0,-.19,0,2,.36,1.62);
          if(p.land>1) { for(let i=-2;i<=2;i+=2)this.b(W,i*.41,-.17,0,.36,.38,1.66); this.b(B,.86,-1.42,0,.09,2.54,.092); }
        }
      }
      const u=unit((g.t-(p.bikeT||p.away))/K.land), dest=(p.bikeS??p.fromS)+p.carry*u;
      if(dest>v.s-K.mirror) {
        const high=g.zoneAt(dest)==='street', top=high?K.canopy:.52;
        save.copy(this.root);
        const x=lerp(p.bikeX??p.from,sd*(g.track.half(dest)+(high?1.9:-.72)),u), w=g.ways;
        g.track.matrix(this.root,dest,w?.has(dest)?w.walk(p,x,K.side,dest):x,top*u+Math.sin(u*PI)*4,PI*u*2,PI*u*2,0,scale);
        this.vehicle(p.ride);
        if(u>.56) this.b(high?A:Y,0,-.18,0,1.6,.34,2.29);
        this.root.copy(save);
      }
    } else if(points.has(k)||k==='skate') this.vehicle(p.ride);
    if(!p.away && !p.roof) {
      if(k==='delivery') this.vehicle('boxes',0,.9,-.64,Math.sin(p.wave*12)*.32);
      if(k==='patrol') {
        const flash=Math.sin(t*18)>0;
        for(const j of sides)this.b((j>0)===flash?R:U,j*.33,.97,-.55,.23,.21,.22);
        if(p.hook) { this.link(Y,0,1.15,.48,v.s,v.x+sd*v.hw,v.h+1.2,.075); this.b(Y,0,1.14,.45,.36,.2,.12); }
      }
      if(k==='chair' && p.hub) { const u=unit((g.t-p.hub)/.58); if(u<1) { this.link(M,.38,.4,0,lerp(s,v.s,u),lerp(x,v.x,u),lerp(y+.42,v.h+2.6,u),.04); g.track.matrix(m,lerp(s,v.s,u),lerp(x,v.x,u),lerp(y+.42,v.h+2.6,u),0,u*11,0,.43,.06,.43); color.setHex(M).toArray(this.round.cull.tint,this.round.n*3); this.round.push(m); } }
    }
    if(k==='skate' && p.act.gift && !p.act.paid) {
      const u=unit((g.t-p.act.gift)/K.board.toss);
      save.copy(this.root); g.track.matrix(this.root,lerp(s,v.s,u),lerp(x,v.x,u),lerp(y+1.3,v.h+2.5,u)+Math.sin(PI*u)*1.15,0,PI*2*u);
      this.c(U,0,0,0,.46,.88,.46); this.c(W,0,0,0,.48,.22,.48); this.c(Y,0,.47,0,.23,.17,.23); this.root.copy(save);
    }
    if(k==='pram') this.vehicle('pram',0,0,.99);
    if(k==='juggle') {
      this.c(B,0,.45,0,.91,.14,.91,PI/2); this.c(Y,0,.45,0,.61,.17,.61,PI/2);
      for(let j=0;j<3;j++) { const u=t*5+j*2.094; this.c(j?j===1?A:Y:R,Math.sin(u)*.65,2.11+Math.cos(u)*.63,.44,.27,.25,.27); }
    }
    this.person(p,d);
  }
  person(p,d) {
    const k=p.kind,g=this.g,v=g.van,pose=poseOf(p),s=p.act?K.star:K.scale, ride=pose==='ride', high=k==='selfie';
    const table=this.batch.people[p.face], foot=ride?.19:k==='skate'?.17:k==='juggle'?.42:0;
    const near=table[0][pose],o=this.close?near:table[1][pose];
    p.lowRes=o!==near;
    p.high=(foot+Math.min(o.h,k==='granny'?1.94:2.05))*s*Math.cos(p.roll);
    this.draws=1; this.cost+=o.tris;
    this.batch.push(o,m.multiplyMatrices(this.root,part(0,foot,0,1,1,1,0,p.look&&o.official?PI:0)));
    if(!this.close)return;
    if(k==='skate'&&!p.grip)this.rod(F,.32,.82,.11,.22,1.04,.34,.127);
    if(k==='dogs'&&p.act.runIn)for(const j of sides)this.b(A,j*.15,.036,j*.16,.236,.105,.58);
    if(k==='pram')for(const j of sides)this.rod(F,j*.31,.73,0,j*.27,.99,.37,.136);
    if(p.grip) for(const j of sides)this.link(F,j*.29,1.22,.1,v.s-v.hl-v.tail,v.x+p.side*K.board.grip+j*.24,v.h+1,.118);
    if(p.tap&&g.t-p.hitAt<.53)this.link(H,.31,1.78,.37,p.tap.s+p.tap.hl*.84,p.tap.x,1.07,.112);
    if(k==='phone'||high) {
      const z=high?1.13:.45,y=high?2.46:1.42;
      this.rod(F,.32,.78,0,.18,1.26,.39,.133);
      if(high)this.rod(B,0,1.3,.36,0,y,z,.047);
      this.b(B,0,y,z,.23,.37,.09); this.b(A,0,y,z+.047,.19,.29,.02);
    }
    if(d>K.group.furniture)return;
    if(k==='cafe'||k==='chess') {
      if(p.i<2){this.b(H,0,.41,0,.55,.16,.47);this.b(H,0,.2,0,.37,.4,.32);}
      if(k==='cafe') {this.c(W,-.34,.87,.25,.18,.26,.18);this.rod(F,-.34,.72,0,-.34,.79,.24,.14);}
      if(!p.i) {
        this.b(H,0,.69,.62,.78,.09,.62);this.b(B,0,.33,.62,.12,.66,.12);
        if(k==='chess')for(let j=0;j<4;j++)this.b(j%2?R:W,j*.17-.26,.78,.56+j%2*.17,.12,.1,.12);
      }
    }
    if(k==='hop') for(const j of sides)this.b(j>0?Y:A,j*.18,.014,0,.32,.015,.35);
    if(k==='queue'&&!p.i) {
      this.b(R,0,.52,.83,.87,.93,.59);this.b(Y,0,1,.83,.98,.083,.72);
      for(let j=-1;j<2;j++)this.c(W,.242*j,1.14,.83,.212,.23,.2);
    }
  }
}
