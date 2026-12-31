// 同一条路上的静物进场就算好位置。老街的房、树、灯沿用街区清单，其余按车距换远模。
import * as THREE from 'three';
import { BYWAY as K } from '../data/tune.js';
import { L } from '../i18n.js';
import { clamp, lerp, smooth } from '../core/util.js';
import { model } from '../art/gpt/index.js';
import { pieces } from './wayDetails.js';
import { CHUNK } from './routes.js';
import { gantry } from './setpieces.js';
const M=new THREE.Matrix4(), HALF=Math.PI/2, A=K.scenery, C=K.sight;
const sets={
  lane:'bin line sheet step cat steam', park:'bench picnic person rail duck carousel fountain',
  dirt:'gate chicken mud hay', river:'pier foam', site:'pipe crane load rope rail', mall:'glass portal stairs',
};
const ids={carousel:'round',chicken:'hen',load:'bundle',hay:'bale',cat:'cat',duck:'duck',stairs:'stairs',barn:'barn',mill:'mill',sun:'sun',cow:'cow',crane:'crane',mixer:'mixer'};
for(let i=0;i<6;i++) ids['shop'+i]='shop'+i;
const fallback={barn:'block',mill:'block',sun:'flowers',cow:'shrub',crane:'works',mixer:'shed'};
export class WayArt {
  constructor(W) {
    this.w=W; this.g=W.g; this.pools={}; this.props=[]; this.blocks=new Map(); this.steam=[];
    const g=this.g, p=this.pools;
    if(!W.easy) {
      const labels=[L(`↖ ${W.left.label}`,`↖ ${W.left.label}`),L(`${W.right.label} ↗`,`${W.right.label} ↗`)];
      p.sign=g.dyn.def('w_sign',()=>gantry(g.R.half*2+4,labels,W.left.fast?0:1),1,{cast:false});
      this.add(null,'sign',W.start,0,0,0,1,C.sign,1,Math.max(A.window,W.start-W.read));
      this.add(null,'tip',W.a+13,0); this.add(null,'tip',W.b-13,0,0,Math.PI);
    }
    for(const l of W.lanes) {
      const {kind,side,a,b,w,x,bridge}=l;
      for(const name of W.easy ? [] : sets[kind].split(' ')) this.pool(name);
      for(const d of side?[side]:[-1,1]) {
        this._edges(l,d);
        if(kind==='park') this._park(l,d);
        if(kind==='dirt') this._farm(l,d);
      }
      if(W.easy) continue;
      if(side) this._island(l);
      if(kind==='lane') this._alley(l);
      if(kind==='site' || kind==='park') for(let j=-1;j<=1;j++) for(const d of [-1,1]) this.add(l,'rail',bridge+j*6,x+d*(w-.14),0,d*HALF);
      if(kind==='site') this._site(l);
      if(kind==='mall') this._mall(l);
      if(kind==='river') this._river(l);
      if(kind==='park') this.add(l,'fountain',l.mid-28,x+(side || 1)*(w+2.94));
    }
    if(p.hay) Object.assign(p.hay.size,A.hay);
  }
  pool(n) {
    if(this.pools[n]) return this.pools[n];
    const id=ids[n], make=pieces[n] || pieces[fallback[n] || 'mall'];
    const create=far=>this.g.dyn.def('w_'+n+far,()=> (id && model('w_'+id+far)?.root) ?? make(),n==='sun'?96:48,{cast:false});
    const p=this.pools[n]=create('');
    if(id) p.far=create('_far');
    return p;
  }
  add(l,name,s,x,y=0,yaw=0,scale=1,sy=scale,sz=scale,view=A.window,roll=0,pitch=0) {
    const T=this.g.track, k=Math.atan(T.at(s).slope);
    const m=T.matrix(M,s,x,y,yaw,k*Math.cos(yaw)+pitch,k*Math.sin(yaw)+roll,scale,sy,sz);
    this.props.push({l,p:this.pool(name),s,m:Float32Array.from(m.elements),view});
  }
  _street(name,s,x,y,yaw,scale=1,h=scale,depth=scale) {
    const i=Math.floor(s/CHUNK);
    if(!this.blocks.has(i)) this.blocks.set(i,[]);
    this.g.props.put(this.blocks.get(i),name,s,x,y,yaw,scale,0,0,h,depth);
  }
  street(i,list) { const arr=this.blocks.get(i); if(arr) list.push(...arr); }
  _house(s,d,setback,h,i,y=0,width=13) {
    const bs=this.g.dresser.b, n=bs && i%Math.min(3,bs.length), z=bs?.[n];
    const offset=this.w.outer(s,d)+setback;
    if(z) this._street('b'+n,s,d*(offset+z.z*.48),y,-d*HALF,width/z.x,h/z.y,.96);
    else this.add(null,'block',s,d*(offset+4),y,Math.PI,width/8,h/11,1);
  }
  _edges(l,d) {
    const W=this.w,{kind,side,a,b}=l, start=side?W.start:a;
    for(const u of [start,...(side?[]:[b-K.apron])]) {
      for(let j=0;j<3;j++) {
        const s=u+8+j*12, outer=Math.max(W.outer(s-6,d),W.outer(s+6,d)), at=W.outer(s,d);
        this._house(s,d,outer-at+4.6,8+(j+(d>0?1:0))%3*3,j+.5+d*.5,-.1,11.72);
        this._street('tree'+(j%2?0:2),s-3,d*(outer+2.23),-.05,j,.94);
        if(j===1) this._street('lamp',s,d*(at+1.35),0,-d*HALF);
        this.add(null,'shrub',s+.78,d*(at+1.9),0,-d*HALF,1.47,1.24,1.2,A.fringe);
      }
    }
    const first=side?a+5:a+K.apron+5,last=b-(side?4:K.apron);
    for(let s=first,j=0;s<last;s+=A.house,j++) {
      const edge=W.outer(s,d),river=kind==='river';
      if(kind==='dirt') {
        if(!(j%2)) this.add(l,'mountains',s,d*(edge+39),-1.3,-d*HALF,1,1+(j%3)*.21,1,K.view);
      } else if(kind!=='mall' && kind!=='lane') this._house(s,d,river?5:kind==='site'?22:30,11+(j*5%13),j,river?3.48:-.35,21.97);
      if(kind==='mall' || kind==='lane') continue;
      if(kind!=='dirt' && kind!=='park') this._street('lamp',s,d*(edge+(river?1.18:1.54)),river?3.6:0,-d*HALF);
      this._street('tree'+(j%3?0:1),s+6,d*(edge+(river?2.9:kind==='site'?16:kind==='park'?24:28)),river?3.48:-.18,j,river?1:1.77);
    }
  }
  _island(l) {
    const {side,a,b,kind}=l;
    if(kind==='lane'||kind==='river'||kind==='site') return;
    // 隔墙在窄路那头是后巷，在公园这一面是沿街住宅的背面。
    const bs=this.g.dresser.b;
    for(let s=a+21,j=0;s<b-17;s+=A.row,j++) {
      const z=bs?.[j%2];
      if(z) this._street('b'+j%2,s,side*.67,-.1,side*HALF,15.84/z.x,(this.w.short.kind==='lane'?12:8)/z.y,1.69/z.z);
      this.add(l,'shrub',s,side*(K.island+.2),.1,side*HALF,4,1.8,.8);
    }
  }
  _alley(l) {
    const {side,a,b,x}=l;
    for(const d of [-1,1]) for(let s=a+(d===side?5:19),i=0;s<b-(d===side?4:18);s+=A.alley,i++) {
      const edge=x+d*l.w,j=(i+(d>0?1:0))%3;
      this.add(l,['lane','kitchen','poster'][j],s,edge-d*.032,0,-d*HALF,1,1,1,A.fringe);
      if(j===1) {
        this.add(l,'noodle',s+1.77*d-.142,edge-d*.579,3.87,Math.PI,1,1,1,A.small);
        this.add(l,'bin',s-3.29*d,edge-d*.14,0,-d*HALF,.92);
        this.steam.push({s:s-.19*d,x:edge-d*.48});
      }
      if(d===side && i%4===2 && Math.abs(s-l.mid)>9) this.add(l,'wash',s,x,C.wash);
    }
    for(const s of [a+4,b-4]) this.add(null,'block',s,side*(this.w.outer(s,side)+3.99),0,s<b-5?0:Math.PI);
    for(let s=a+15,j=0;s<b-12;s+=A.house,j++) this._house(s,side,.9,11+j%3*2.41,j,0,21.76);
  }
  _park(l,d) {
    const {a,b,side,mid,w,x}=l, edge=x+d*w, first=a+(side?7:K.apron+4);
    const round=d===(side || -1)?mid+46:Infinity,fountain=d===(side || 1)?mid-28:Infinity;
    for(let s=first,j=0;s<b-(side?9:K.apron);s+=A.row,j++) {
      const off=1.4*Math.sin(j*2.175);
      if(Math.abs(s-round)>10 && Math.abs(s-fountain)>8) {
        this._street('tree'+(j%5===3?2:j%2),s,edge+d*(3.84+off),-.024,j,1.06+.17*Math.cos(j));
        this.add(l,'shrub',s,edge+d*(3.69+off),0,-d*HALF,2.65,1.45,1.36);
        if(!(j%2)) this._street('lamp',s-4,edge+d*1.25,0,-d*HALF);
        if(j%2) this.add(l,'flowers',s+4,edge+d*1.13,0,-d*HALF,1.46);
        else this.add(l,'bench',s+5,edge+d*1.97,0,-d*HALF);
      }
      if(Math.abs(s-mid)>A.pond) this._street('tree'+(j%2),s+4,edge+d*(13+off),-.094,j,1.47);
    }
    this.add(l,'pond',mid,edge+d*14.8,0,-d*HALF);
    this.add(l,'kite',mid+17,edge+d*6.9,0,Math.PI-d*.41);
    this.add(l,'guest',mid+17,edge+d*6.9,0,-d*HALF);
    this.add(l,'picnic',mid+12,edge+d*5,0,.21);
  }
  _farm(l,d) {
    const {a,b,side}=l, first=a+(side?8:this.w.easy?12:K.apron+8),edge=this.w.outer(first,d), yaw=-d*HALF;
    let pole;
    for(let s=first,j=0;s<b-(side?9:this.w.easy?8:K.apron);s+=A.farm,j++) {
      const i=(j+(d<0?3:0))%6;
      for(const h of [-4.43,4.43]) {
        this.add(l,'dirt',s+h,d*(edge+.96),0,yaw,1.12);
        this.add(l,'grass',s+h-1,d*(edge+.41),0,yaw,1.13,.77,1,A.small);
      }
      if(i!==1 && i!==4) this.add(l,'crop',s,d*(edge+16),-.16,yaw);
      if(i===1 || i===4) this.add(l,i===1?'barn':'mill',s,d*(edge+15),-.13,yaw-d*.48);
      if(i===2 || i===4) this.add(l,'cow',s-2,d*(edge+4.68),0,yaw+d*.58);
      if(!i || i===3) {
        for(let h=-3;h<=3;h++) this.add(l,'sun',s+h*2.1,d*(edge+4+Math.sin(h)*.53),0,yaw-d*.55,.86,1+.19*Math.cos(h),1,A.fringe);
        this.add(l,'scare',s+5,d*(edge+6.52),0,yaw);
      } else this.add(l,'hay',s+5,d*(edge+3.41),0,yaw+.67,1.51);
      if((side || d>0) && !(j%2)) {
        const x=d*(edge+2.41),pt=this.g.track.pos(s+1,x,0,new THREE.Vector3());
        this.add(l,'pole',s+1,x);
        if(pole) {
          // 用两根杆子的实际世界坐标架线，弯道上不会断。
          const z=pt.clone().sub(pole),y=new THREE.Vector3(0,1,0),u=new THREE.Vector3().crossVectors(y,z).normalize();
          this.props.push({l,p:this.pool('wire'),s:s+1-A.farm,view:A.window-A.farm,m:Float32Array.from(M.makeBasis(u,y,z).setPosition(pole).elements)});
        }
        pole=pt;
      }
    }
  }
  _site(l) {
    const {a,b,x,side,w}=l;
    this.add(l,'pipe',a+K.apron+K.pipe,x,0,0,1,C.pipe,1);
    const sd=side||-1;
    this.add(l,'crane',b-K.apron,x+sd*(w+3.24),0,sd>0?Math.PI:0);
    for(const d of [-1,1]) {
      const edge=x+d*w, inner=side && side!==d;
      for(let s=a+(side?18:K.apron+6),j=0;s<b-(side?18:K.apron);s+=A.rack,j++) {
        this.add(l,'site',s,edge,0,-d*HALF,1,inner?1:.49,1);
        if(inner) {if(j%3===1) this.add(l,'mural',s,edge-d*.07,3,-d*HALF);continue;}
        const i=(j+(d<0?1:0))%5;
        if(i===1 || i===4) this.add(l,'works',s,edge+d*7,0,-d*HALF,1,1+(j%3)*.43,1);
        if(i===3 && Math.abs(s-b+K.apron)>20) this.add(l,'crane',s,edge+d*10.5,0,d>0?0:Math.PI,1.33);
        if(i===2) this.add(l,'shed',s,edge+d*8.5,0,-d*HALF);
        // 吊臂跨过车道，底座在围挡外。搅拌车绕开底座和路灯。
        if(!i) this.add(l,'mixer',s,edge+d*(Math.abs(s-b+K.apron)<6?9.12:4.51),0,Math.PI+d*.42);
        if(i===3) this.add(l,'ad',s,edge+d*5.4,0,-d*2.38);
      }
    }
  }
  _river(l) {
    const {a,b,x,side,w}=l;
    for(const d of [-1,1]) {
      const edge=x+d*w;
      for(let s=a+(d===side?21:29),j=0;s<b-16;s+=A.bank,j++) {
        this.add(l,j%2?'river':'mural',s,edge-d*.072,j%2?0:1.33,-d*HALF);
        if(d!==side && !(j%2)) this.add(l,'site',s,edge,3.65,-d*HALF);
        if(d===side && !(j%2)) this.add(l,'rail',s,edge,3.6,-d*HALF,2.1,1,1);
        const slope=Math.atan(K.slope);
        this.add(l,'grass',s+2,edge-d*.93,this.w.ground(s+2,edge-d*.93),0,.94,.69,.78,A.fringe,-d*slope);
        if(j%3===1) {
          const ox=edge-d*.76;
          this.add(l,j%2?'couch':'cart',s+4,ox,this.w.ground(s+4,ox),-d*HALF,1,1,1,A.fringe,0,-slope);
        }
      }
    }
  }
  _mall(l) {
    const {a,b,x,w,mid}=l, first=a+K.apron,last=b-K.taper;
    this.add(l,'stairs',l.ramp,x,0,Math.PI);
    for(const at of [first,last]) {
      for(const d of [-1,1]) this.add(null,'block',at+(at===first?4:-4),d*(w+6.26),0,at===first?0:Math.PI);
      this.add(l,'plaza',at-.89,0,6.57,Math.PI);
    }
    const n=Math.round((last-first)/A.shop), step=(last-first)/n;
    for(let j=0;j<n;j++) {
      const s=first+step*(j+.5), atrium=Math.abs(s-mid)<A.shop*1.5;
      this.add(l,'arch',s,x,0,0,1,1,step/A.shop);
      for(const d of [-1,1]) {
        const i=(j+(d>0?2:0))%6;
        this.add(l,'balcony',s,d*(w+1.14),0,-d*HALF,step/A.shop,1,1);
        if(!atrium) {
          this.add(l,'shop'+i,s,d*(w+.97),0,-d*HALF,step/A.shop,1,1);
          this.add(l,'label'+i,s,d*(w+.052),3.675,-d*HALF,1,1,1,A.small);
        } else if(Math.abs(s-mid)<step*.55 && d===1) this.add(l,'fountain',s,d*(w+1.02),0,0,.49,.79,.49);
        else this.add(l,'bench',s,d*(w+.6),0,-d*HALF);
        if(i%3===2 || atrium) this.add(l,'watch',s,d*(w+.53),4.526,-d*HALF);
      }
      if(j%A.banner===2 && Math.abs(s-mid)>10) {
        // 跳台后的横幅顺着二楼挂，给腾空的车顶让出整条中庭。
        const d=s>mid&&s<mid+C.landing ? (j%2?1:-1) : 0;
        this.add(l,'sale',s,d*C.wing,d?C.sideSale:C.sale,d?-d*HALF:Math.PI);
      }
    }
  }
  hidden(l,s) { const W=this.w; return l?.side && W.chosen && W.chosen!==l.side && s>W.a+K.taper && s<W.b-K.taper; }
  put(name,s,x,y=0,yaw=0,rx=0,rz=0,w=1,h=w,d=w) { const p=this.pools[name]; (p.far && Math.abs(s-this.g.van.s)>A.detail?p.far:p).push(this.g.track.matrix(M,s,x,y,yaw,rx,rz,w,h,d)); }
  draw() {
    const g=this.g,v=g.van,W=this.w,back=v.s-K.rear,front=v.s+K.view;
    if(front<W.start && (W.easy || v.s<W.read) || back>W.end) return;
    for(const a of this.props) if(a.s>=back && a.s<=v.s+a.view && !this.hidden(a.l,a.s)) (a.p.far && Math.abs(a.s-v.s)>A.detail?a.p.far:a.p).push(a.m);
    for(const a of this.steam) if(a.s>=back && a.s<v.s+A.small) {
      const t=(g.t*A.steam+a.s)%1;
      this.put('steam',a.s,a.x,2.65+t*1.42,0,0,0,1.1-t*.96);
    }
    if(W.easy) return;
    for(const l of W.lanes) {
      if(l.b<back || l.a>front) continue;
      if(l.kind==='river' && !this.hidden(l,l.mid)) {
        for(let s=l.a+K.taper+(g.t*A.flow)%A.stream;s<l.b-K.taper;s+=A.stream) if(s>=back && s<=front) this.put('foam',s,l.x,.045,0,Math.atan(g.track.at(s).slope));
      }
      if(l.kind==='park') {
        const s=l.mid+46;
        if(s>=back && s<=front && !this.hidden(l,s)) this.put('carousel',s,l.x+(l.side || -1)*(l.w+4.36),0,g.t*K.spin);
      }
      for(const e of l.events) if(e.s>=back && e.s<=front && !this.hidden(l,e.s)) this._show(e,l);
    }
    for(const p of g.police.list) if(p.sheet>g.t && !p.wreck) this.put('sheet',p.s+p.hl*.43,p.x,p.y+1.37,p.yaw,-.55,.1,.72,.34,1);
  }
  _show(e,l) {
    const g=this.g,v=g.van,{s,x,type}=e, k=Math.atan(g.track.at(s).slope), t=e.at==null ? 0:g.t-e.at;
    switch(type) {
      case 'pier': this.put(type,s,x,0,0,k,0,l.w*K.bank,1,1); break;
      case 'load': {
        const dx=this.w.swing(e), y=1.64+dx*dx*.05;
        this.put(type,s,x+dx,y,0,0,-dx*.06);
        this.put('rope',s,x,12.5,0,0,-Math.atan2(dx,12.5-y),1,Math.hypot(dx,12.5-y),1);
        g.fx.blob(s,x+dx,0,0,2.4,6); break;
      }
      case 'glass':
        this.put('portal',s,x); if(!e.done) this.put(type,s,x,0,0,0,0,l.w*2,1,1); break;
      case 'sheet':
        this.put('line',s,x); if(!e.done) this.put(type,s,x,3.27,0,Math.sin(g.t*3)*.12); break;
      case 'step': this.put(type,s,x,0,0,k); break;
      case 'hole': case 'mud': this.put('mud',s,x,.045,0,k,0,type==='mud'?1:.54); break;
      case 'bin':
        if(t<1) this.put(type,s+t*6,x,Math.max(0,t*(5-7*t)),0,t*7); break;
      case 'gate':
        for(const sd of [-1,1]) this.put(type,s,x+sd*l.w,0,(sd===1?0:Math.PI)+sd*HALF*smooth(clamp(t/K.open,0,1)),0,0,l.w/2,1,1);
        break;
      case 'picnic': this.put(type,s,x,0,0,k); this._jump(e,l,'person',2); break;
      case 'duck': case 'chicken': case 'cat': this._jump(e,l,type,type==='cat'?1:type==='duck'?K.ducks:K.chicken); break;
    }
  }
  // 谁先到都要躲，警车抢先也一样。猫往墙上跳，鸡鸭和野餐的人往草丛跳。
  _jump(e,l,type,n) {
    const {g}=this, s=e.s, v=g.van, sd=l.side || (e.x<0?-1:1);
    if(e.flee==null) for(const o of g.solid.A) {
      if(o.def || o.gone || o.s>s+o.hl || this.w.at(s,o.x)!==l) continue;
      if(s-o.s<o.hl+Math.max(0,o.VS)*K.flee+2) { e.flee=g.t; break; }
    }
    const t=e.flee==null?0:clamp((g.t-e.flee)/K.flee,0,1);
    if(t===1 && type==='cat') return;
    for(let i=0;i<n;i++) {
      const a=e.x+(i-(n-1)*.5)*K.crowd, end=l.x+sd*(l.w+(type==='cat'?0:1.7+i*.3)), x=lerp(a,end,smooth(t)), d=s+(i%2)*.42+i*t;
      const y=.08+Math.abs(Math.sin(g.t*6+i))*.14+Math.sin(t*Math.PI)*K.jump+(type==='cat'?t*4:0);
      this.put(type,d,x,y,sd*HALF,0,.13*t); if(t<1 && v.s<s) g.fx.blob(d,x,0,0,.78,.72);
    }
  }
}
