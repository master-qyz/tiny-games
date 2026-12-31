// 岔口、墙面、河床和桥板沿原来的四米采样点拼。用路肩材质，车灯、雨夜和触屏共用原来的光照。
// 进场烘一遍，街区进出只挪绘制范围。横向从左到右，竖面从下往上朝左。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/util.js';
import { D,TILE } from './surface.js';
import { BYWAY as K } from '../data/tune.js';
import { CHUNK } from './routes.js';
const ROAD = {
  lane:['#9b8076',D.paving,'#bb6b49'], dirt:['#d79454',D.gravel,'#af6534'], park:[undefined,D.grass,'#95825b'],
  mall:['#ffe1b1',D.tile,'#ffe4b6'], river:['#b9bfb6',D.concrete,'#728e91'], site:['#c48c62',D.gravel,'#2677ba'],
};
const fade=(v)=>smooth(clamp(v/K.taper,0,1));
const STEP=4;
export function waySurface(W,mat,base) {
  const inks={}, T=W.g.track, pos=[], nor=[], col=[], rd=[], dt=[], idx=[], offsets=[], tint=new THREE.Color(), asphalt=new THREE.Color(base), c=new THREE.Color();
  for(let s=W.start;s<W.end;s+=STEP) {
    if(!(s%CHUNK)) offsets.push(idx.length);
    const b=s+STEP, left=T.at(s,{}), right=T.at(b,{}), inside=s>=W.a && s<W.b;
    for(const o of [left,right]) { o.cs=-Math.cos(o.h); o.sn=Math.sin(o.h); }
    const strip=(x0,x1,z0,z1,key,layer,y0=0,y1=y0,h0=y0,h1=y1,k0=1,k1=1,zone=1,blend=false)=>{
      const i=pos.length/3, dx=x1-x0+z1-z0, dy=y1-y0+h1-h0, len=Math.hypot(dx,dy)||1, m=TILE[layer];
      const vertex=(a,x,y,k,o)=>{
        const {cs,sn}=o;
        pos.push(o.x+cs*x,o.y+y,o.z+sn*x); nor.push(-dy*cs/len,dx/len,-dy*sn/len);
        c.copy(tint);
        if(blend) {
          const f=Math.min(a-W.start,W.end-a);
          c.lerp(asphalt,1-fade(f));
          if(!W.easy && a>=W.b-K.taper && a<=W.b+K.taper) c.lerp(asphalt,1-fade(Math.abs(a-W.b)));
        }
        col.push(c.r*k,c.g*k,c.b*k); rd.push(x,a,zone,o.w);
        dt.push(a/m,(Math.abs(dx)>Math.abs(dy)?x:y)/m,layer);
      };
      tint.copy(inks[key] ||= new THREE.Color(key)); vertex(s,x0,y0,k0,left); vertex(s,x1,y1,k1,left); vertex(b,z0,h0,k0,right); vertex(b,z1,h1,k1,right);
      idx.push(i,i+1,i+2,i+1,i+3,i+2);
    };
    const wall=(xa,xb,d,y,h,color,layer,light=1,k=.68)=>{
      if(d>0) strip(xa,xa,xb,xb,color,layer,y,h,y,h,k,1,light);
      else strip(xa,xa,xb,xb,color,layer,h,y,h,y,1,k,light);
    };
    for(const sd of [-1,1]) {
      const l=W.easy || s>=W.b ? W.main : sd===W.fast ? W.short : W.wide, kind=l.kind, [ground=W.g.pal.ground,layer,side]=ROAD[kind];
      const x=W.outer(s,sd)*sd, z=W.outer(b,sd)*sd, ia=inside ? sd*W.island(s) : 0, ib=inside ? sd*W.island(b) : 0;
      const lo=sd>0?ia:x, hi=sd>0?x:ia, low=sd>0?ib:z, high=sd>0?z:ib;
      const zone=kind==='mall'?2:kind==='lane'?3:1, walk=(a,f)=>a>=l.a+K.apron && a<l.b-K.apron && f;
      const wood=walk(s,(kind==='park' || kind==='site') && Math.abs(s-l.bridge)<12);
      const pit=kind==='site' && s>=l.ramp+4 && s<l.ramp+K.gorge+4;
      const slab=(a,d,aa,dd,color=ground,ly=layer,k=1,k1=k,y=0)=>strip(a,d,aa,dd,color,ly,y,y,y,y,k,k1,zone,true);
      if(kind==='river' && inside) {
        const edge=l.w*K.bank, X=l.x, h=K.stream, a=X-edge, d=X+edge;
        const lift=(at,q)=>Math.max(0,Math.abs(q-X)-edge)*K.slope*smooth(clamp(Math.min(at-l.a,l.b-at)/K.apron,0,1));
        strip(lo,a,low,a,side,D.concrete,lift(s,lo),0,lift(b,low),0,1,.78);
        slab(a,X-h,a,X-h); slab(X-h,X+h,X-h,X+h,'#47b1c7',D.none);
        for(const d of [-1,1]) {
          const wave=t=>d*(h-.23+.098*Math.sin(t*.43)),u=wave(s)+X,v=wave(b)+X;
          slab(u-.15,u+.15,v-.15,v+.15,'#9bdfde',D.none,.82,1,.016);
        }
        slab(X+h,d,X+h,d); strip(d,hi,d,high,side,D.concrete,0,lift(s,hi),0,lift(b,high),.78,1);
      } else if(pit) {
        const q=clamp(l.x-2,lo,hi), r=clamp(l.x+2,lo,hi);
        slab(lo,q,low,q); slab(q,r,q,r,'#442d28',D.gravel,1,1,-1.2); slab(r,hi,r,high);
        if(q===l.x-2) wall(q,q,-1,-1.2,0,side,D.gravel); if(r===l.x+2) wall(r,r,1,-1.2,0,side,D.gravel);
        if(s===l.ramp+4 || b===l.ramp+K.gorge+4) {
          const first=s===l.ramp+4;
          strip(q,r,q,r,side,D.gravel,first?0:-1.2,first?0:-1.2,first?-1.2:0,first?-1.2:0);
          const n=pos.length-12;
          for(let j=0;j<6;j+=3) { const a=n+j+(first?0:6), d=n+j+(first?6:0); pos[d]=pos[a]; pos[d+2]=pos[a+2]; pos[d+1]=pos[a+1]-1.2; }
        }
      } else if(wood) {
        for(let i=0;i<STEP;i++) {
          const f=(i+.04)/STEP, t=(i+.96)/STEP;
          // 木缝画在木板上，底下仍是连续的路。
          if(!i) slab(lo,hi,low,high,'#c47b3e',D.wood);
          const start=pos.length/3;
          strip(lo,hi,low,high,i&1?'#f4bf70':'#e3a459',D.wood,.035);
          for(let j=0;j<6;j++) { const a=start*3+j, d=pos[a+6]-pos[a]; pos[a+6]=pos[a]+d*t; pos[a]+=d*f; }
        }
      } else {
        const width=hi-lo, a=kind==='mall'?.131:.11, r=kind==='dirt'||kind==='park', color=kind==='mall'?'#c97849':ground;
        const A=lo+width*a,B=hi-width*a,C=lerp(low,high,a),E=lerp(high,low,a);
        slab(lo,A,low,C,color,layer,sd>0 && !inside?1:.66,1);
        slab(A,B,C,E,ground,layer,r?.93:1);
        slab(B,hi,E,high,color,layer,1,sd<0 && !inside?1:.56);
        if(r && (inside || s>=l.a+K.apron) && s<l.b-K.taper) {
          for(const sign of inside?[-1,1]:[sd]) {
            const rut=t=>l.x+sign*1.07+.17*Math.cos(t*.113),u=rut(s),v=rut(b);
            if(u>lo && u<hi) {
              const w=t=>kind==='dirt'?.22+.055*Math.sin(t*.51):.18;
              slab(u-w(s),u+w(s),v-w(b),v+w(b),kind==='dirt'?'#a06a3b':'#9fb851',layer,.72,1,.018);
            }
          }
        }
        if(kind==='mall' && s>=l.a+K.apron && s<l.b-K.apron) {
          for(const f of [.12,.193,.815,.875]) {
            const u=lerp(lo,hi,f),v=lerp(low,high,f);
            slab(u-.061,u+.061,v-.061,v+.061,f<.15||f>.86?'#fff5cf':'#284458',D.none,1,1,.018);
          }
          // 菱形拼花的尖角落在相邻采样点中间，坡上也不悬空
          for(const f of [.29,.71]) {
            const u=lerp(lo,hi,f),v=lerp(low,high,f);
            for(const r of [.37,.246]) {
              const n=pos.length;
              slab(u-r,u+r,v-r,v+r,r>.3?'#b77c45':'#1c6274',D.none,1,1,r>.3?.022:.03);
              for(let i=0;i<3;i++) {
                const a=pos[n+i],d=pos[n+i+3],q=pos[n+i+6],e=pos[n+i+9];
                pos[n+i]=(a+d+q+e)*.25-(q+e-a-d)*r/8;
                pos[n+i+3]=(d+e)*.5; pos[n+i+6]=(a+q)*.5;
                pos[n+i+9]=(a+d+q+e)*.25+(q+e-a-d)*r/8;
              }
            }
          }
        }
      }
      const outside=kind==='mall'||kind==='lane', top=kind==='mall'?10:kind==='lane'?11:kind==='river'?3.6:kind==='site'?1.21:kind==='park'?.16:.28;
      const shoulder=(u,v,a,d,c,m,y=0)=>sd>0?strip(x+u,x+v,z+a,z+d,c,m,y):strip(x-v,x-u,z-d,z-a,c,m,y);
      const grass=W.g.pal.ground;
      if(kind==='park') {
        const path=t=>6+2.41*Math.sin(t*.105),u=path(s),v=path(b);
        shoulder(0,u,0,v,grass,D.grass); shoulder(u,u+2.24,v,v+2.24,'#d5b689',D.gravel); shoulder(u+2.24,46,v+2.24,46,grass,D.grass);
      } else if(kind==='river' && inside) {
        shoulder(0,5,0,5,'#cabb98',D.paving,3.59); shoulder(5,46,5,46,grass,D.grass,3.59);
        // 两岸高出原街道，桥台在岔口和汇合处都要封口，否则能从仓库底下看见海。
        if(s===W.a || b===W.b) {
          const start=s===W.a,t=start?x:z,n=pos.length;
          strip(t+Math.min(0,sd*46),t+Math.max(0,sd*46),t+Math.min(0,sd*46),t+Math.max(0,sd*46),'#748b91',D.concrete,start?0:3.6,start?0:3.6,start?3.6:0,start?3.6:0);
          for(let j=0;j<6;j+=3) {
            const a=n+j+(start?0:6),d=n+j+(start?6:0),h=(start?left:right).h;
            pos[d]=pos[a];pos[d+1]=pos[a+1]+3.6;pos[d+2]=pos[a+2];
            nor[a]=nor[d]=Math.sin(h)*(start?-1:1);nor[a+1]=nor[d+1]=0;nor[a+2]=nor[d+2]=Math.cos(h)*(start?-1:1);
          }
        }
      } else {
        const street=outside || !inside && (s<l.a+K.apron || s>=l.b-K.apron);
        shoulder(0,4.8,0,4.8,street?'#ceaf92':kind==='dirt'?'#989746':'#b48b5f',street?D.paving:kind==='dirt'?D.grass:D.gravel);
        shoulder(4.8,46,4.8,46,kind==='dirt'?'#9e994e':grass,D.grass);
      }
      const facade=(u,v,dir,h)=>{
        const paint=kind==='lane' && ((s>>4)&1)?'#de9063':side;
        wall(u,v,dir,0,h,paint,kind==='lane'?D.brick:kind==='site'?D.metal:D.concrete,zone);
        const band=kind==='river'?2.1:.24;
        if(h>=band+.2) wall(u-dir*.025,v-dir*.025,dir,band,band+.2,s%8?'#ffe476':'#faf0cb',D.none,zone);
        if(outside && h>4) {
          wall(u-dir*.045,v-dir*.045,dir,3.65,4.12,kind==='mall'?'#ef364a':'#553a3c',D.metal,zone);
          if(kind==='mall') wall(u-dir*.05,v-dir*.05,dir,4.13,4.32,'#ffcc62',D.none,zone);
        }
      };
      if((s>=l.a || W.easy) && s<l.b && (kind!=='mall' || s>=l.a+K.apron && s<l.b-K.taper)) {
        const set=kind==='mall'?sd*2.32:0;
        facade(x+set,z+set,sd,top);
      }
      if(inside) {
        const h=Math.min(s-W.a,W.b-b)<12 ? .58:W.short.kind==='lane'?11:6.4;
        facade(ia,ib,-sd,h);
        if(sd>0) {
          strip(-ia,ia,-ib,ib,'#915b43',D.tile,h,h,h,h);
          if(s===W.a+12 || b===W.b-12) {
            const front=s===W.a+12, width=front?ia:ib;
            const n=pos.length;
            strip(-width,width,-width,width,'#9f4b37',D.brick,front?.58:h,front?.58:h,front?h:.58,front?h:.58);
            for(let j=0;j<6;j+=3) {
              const a=n+j+(front?0:6), d=n+j+(front?6:0);
              pos[d]=pos[a]; pos[d+2]=pos[a+2]; pos[d+1]=pos[a+1]+h-.58;
              const t=front?left:right; nor[a]=nor[d]=Math.sin(t.h)*(front?-1:1); nor[a+1]=nor[d+1]=0; nor[a+2]=nor[d+2]=Math.cos(t.h)*(front?-1:1);
            }
          }
        }
      }
      if(kind==='mall' && s>=l.a+K.apron && s<l.b-K.taper) {
        strip(sd>0?hi+2.32:-3.22,sd>0?3.22:lo-2.32,sd>0?high+2.32:-3.22,sd>0?3.22:low-2.32,'#ffedb8',D.concrete,10,10,10,10,1,1,zone);
      }
    }
  }
  offsets.push(idx.length);
  const geo=new THREE.BufferGeometry();
  for(const [key,data,n] of [['position',pos,3],['normal',nor,3],['color',col,3],['rd',rd,4],['dt',dt,3]]) geo.setAttribute(key,new THREE.Float32BufferAttribute(data,n));
  geo.setIndex(idx); geo.computeBoundingSphere();
  const mesh=new THREE.Mesh(geo,mat); mesh.receiveShadow=true; mesh.renderOrder=4;
  mesh.userData.window=(a,b)=>{
    const i=W.start/CHUNK, last=offsets.length-1, from=offsets[clamp(a-i,0,last)], to=offsets[clamp(b+1-i,0,last)];
    mesh.visible=to>from; geo.setDrawRange(from,to-from);
  };
  return mesh;
}
