// 只给巡路量具用。取当前镜头实际筛出的网格，做小幅深度图。车自己一层，街景一层。
// 平涂图丢掉贴图、阴影、透明粒子和后期，疑点一定回到原画质再拍。
import * as T from 'three';
import {BYWAY as K} from '../src/data/tune.js';
import {overlap} from '../src/escape/hull.js';

export function eye(E) {
  const {scene,camera:c,engine:e,van:v,ways:w}=E, H=120,W=Math.round(H*e.w/e.h), N=W*H;
  const canvas=document.createElement('canvas'); canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(W,H),rgb=new Uint32Array(img.data.buffer);
  const street=new Float32Array(N),car=new Float32Array(N),ids=new Uint16Array(N),names=['sky'],map=new Map(),mine=new Set();
  v.root.traverse(m=>mine.add(m));
  const pv=new T.Matrix4(),mvp=new T.Matrix4(),tmp=new T.Matrix4(),world=new T.Matrix4(),cache=new WeakMap(),fr=new T.Frustum(),sphere=new T.Sphere();
  const paint=(r,g,b)=>0xff000000|Math.sqrt(r)*239|(Math.sqrt(g)*239<<8)|(Math.sqrt(b)*239<<16);
  let prev=new Map(),old=new Map();
  function draw(obj,m,id,range) {
    const geo=obj.geometry,mat=obj.material,own=id===1;
    if(!range&&!geo.boundingSphere)geo.computeBoundingSphere();
    if(!range&&!fr.intersectsSphere(sphere.copy(geo.boundingSphere).applyMatrix4(m)))return;
    let q=cache.get(geo);
    if(!q) {
      const p=geo.attributes.position,k=geo.attributes.color,colors=k&&new Uint32Array(p.count);
      if(k) for(let i=0;i<p.count;i++) colors[i]=paint(k.getX(i),k.getY(i),k.getZ(i));
      cache.set(geo,q={colors,X:new Float32Array(p.count),Y:new Float32Array(p.count),Z:new Float32Array(p.count)});
    }
    const {X,Y,Z,colors}=q, p=geo.attributes.position.array,M=mvp.multiplyMatrices(pv,m).elements;
    const D=own?car:street,C=mat.color,ink=C?paint(C.r,C.g,C.b):0xff978785;
    for(let i=range?.vertexStart??0,j=i*3,n=range?(i+range.vertexCount)*3:p.length;j<n;i++,j+=3) {
      const x=p[j],y=p[j+1],z=p[j+2],a=M[3]*x+M[7]*y+M[11]*z+M[15];
      Z[i]=1/a; X[i]=W*.5*(1+(M[0]*x+M[4]*y+M[8]*z+M[12])/a);
      Y[i]=H*.5*(1-(M[1]*x+M[5]*y+M[9]*z+M[13])/a);
    }
    const I=geo.index?.array,r=range??geo.drawRange,end=Math.min(r.start+r.count,I?I.length:X.length);
    for(let i=r.start;i<end;i+=3) {
      const a=I?I[i]:i,b=I?I[i+1]:i+1,d=I?I[i+2]:i+2;
      const za=Z[a],zb=Z[b],zd=Z[d];
      if(za<=0||zb<=0||zd<=0)continue;
      const x=X[a],y=Y[a],x1=X[b],y1=Y[b],x2=X[d],y2=Y[d];
      const dx=x1-x,dy=y1-y,ex=x2-x,ey=y2-y,den=dx*ey-dy*ex;
      if(den===0 || mat.side===0 && den>0 || mat.side===1 && den<0)continue;
      const l=Math.max(0,Math.ceil(Math.min(x,x1,x2))),right=Math.min(W-1,Math.max(x,x1,x2));
      if(l>right)continue;
      const t=Math.max(0,Math.ceil(Math.min(y,y1,y2))),bottom=Math.min(H-1,Math.max(y,y1,y2));
      if(t>bottom)continue;
      for(let j=t;j<=bottom;j++)for(let k=l;k<=right;k++) {
        const f=((k-x)*ey-(j-y)*ex)/den,g=((j-y)*dx-(k-x)*dy)/den;
        if(f<0||g<0||f+g>1)continue;
        const h=j*W+k,z=za+(zb-za)*f+(zd-za)*g;
        if(z<=D[h]||z>1/c.near)continue;
        D[h]=z;
        if(D[h]>=street[h]&&D[h]>=car[h]) { ids[h]=id;rgb[h]=colors?colors[a]:ink; }
      }
    }
  }
  names.push('van');
  function pixels() {
    c.aspect=e.w/e.h;c.updateProjectionMatrix();scene.updateMatrixWorld();c.updateMatrixWorld();
    scene.onBeforeRender(e.renderer,scene,c);
    fr.setFromProjectionMatrix(pv.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
    rgb.fill(0xffefd599);car.fill(0);street.fill(0);ids.fill(0);
    scene.traverseVisible(o=>{
      if(!o.isMesh||!o.layers.test(c.layers)||o===E.sky||!o.geometry.attributes.position||o.material.transparent||!o.material.colorWrite)return;
      const key=o.name||'#'+o.id;
      if(!map.has(key))map.set(key,names.push(key)-1);
      const id=mine.has(o)?1:map.get(key);
      if(o.isBatchedMesh) {
        for(let i=0;i<o.instanceCount;i++)if(o.getVisibleAt(i)) {
          o.getMatrixAt(i,tmp);draw(o,world.multiplyMatrices(o.matrixWorld,tmp),id,o.getGeometryRangeAt(o.getGeometryIdAt(i)));
        }
      } else if(!o.isInstancedMesh)draw(o,o.matrixWorld,id);
      else for(let i=0;i<o.count;i++) {o.getMatrixAt(i,tmp);draw(o,world.multiplyMatrices(o.matrixWorld,tmp),id);}
    });
    let total=0,hidden=0,close=0; const blocks={},colors=new Map(),area=new Map();
    for(let i=0;i<N;i++) {
      const key=names[ids[i]], col=rgb[i]&0xf0f0f0;
      if(car[i]) { total++;if(car[i]<street[i]){hidden++;blocks[key]=(blocks[key]||0)+1;} }
      if(street[i]>1)close++;
      colors.set(col,(colors.get(col)||0)+1); area.set(key,(area.get(key)||0)+1);
    }
    const pop=[];
    for(const [k,n] of area)if(n>.12*N&&!prev.has(k))pop.push('+'+k);
    for(const [k,n] of prev)if(n>.12*N&&!area.has(k))pop.push('-'+k);
    prev=area;
    ctx.putImageData(img,0,0);
    return {total,hidden,blocks,close:Math.round(100*close/N),flat:Math.round(100*Math.max(...colors.values())/N),pop,jpg:canvas.toDataURL('image/jpeg',.81).split(',')[1]};
  }
  function check() {
    const flags=new Set(),walls=[], cars=E.solid.A.filter(o=>!o.gone && o.type!==3 && Math.abs(o.s-v.s)<38);
    const wall=(s,x,r,k,sd,o)=>{
      if(!w.has(s))return;
      const b=w.bounds(s,sd||Math.sign(x)),depth=Math.max(b.lo+r-x,x+r-b.hi);
      if(depth>.06) {
        flags.add('wall:'+k);
        walls.push([k,o?.wreck?'wreck':o?.mode??'',...[s-v.s,x,r,depth].map(n=>+n.toFixed(2))]);
      }
    };
    for(const o of cars) {
      const h=o.hull;
      wall(h.s,h.x,h.ex,o.type,o.branch,o);
      if(!o.air&&!o.wreck&&!o.cross&&!o.slip) {
        const d=h.y0-E.ground(h.s,h.x); if(Math.abs(d)>.25)flags.add((d>0?'up:':'down:')+o.type);
      }
      for(const other of cars)if(o!==other && !o.wreck && !other.wreck && !o.slip&&!other.slip) {
        const b=other.hull;
        if(h.y0<b.y1&&h.y1>b.y0&&overlap(b,h)?.d>.32)flags.add('overlap:'+Math.min(o.type,other.type)+Math.max(o.type,other.type));
      }
    }
    const ppl=E.crowd.list.filter(p=>p.drawn&&Math.abs(p.atS-v.s)<32);
    for(const p of ppl) {
      wall(p.atS,p.atX,.2,p.kind);
      const level=p.atY-w.ground(p.atS,p.atX);
      if(level<-.15||level>.6&&!p.air&&!p.away&&!p.hook&&!p.roof&&!p.up&&!p.hop)flags.add('level:'+p.kind);
      if(cars.some(o=>o.hull.holds(p.atS,p.atX)&&p.atY<o.hull.y1-.05))flags.add('person:'+p.kind);
      if(ppl.some(q=>p!==q&&Math.hypot(p.atS-q.atS,p.atX-q.atX,p.atY-q.atY)<.35))flags.add('pair:'+p.kind);
    }
    const next=new Set([...ppl,...cars]);
    if(old.size) {
      for(const a of next)if(!old.has(a)&&(a.atS??a.s)-v.s> -2&&(a.atS??a.s)-v.s<11)flags.add('in:'+(a.kind||a.type));
      for(const [a,b] of old)if(!next.has(a)&&b.s-v.s> -2&&b.s-v.s<11)flags.add('out:'+b.name);
    }
    old=new Map([...next].map(a=>[a,{s:a.atS??a.s,name:a.kind||a.type}]));
    // 从镜头沿路面法线投回里程，按管内径、桥面、过街梁、墙和分隔带复核。
    let s=v.s;for(let j=0;j<3;j++){const a=E.track.at(s);s+=Math.sin(a.h)*(c.position.x-a.x)+Math.cos(a.h)*(c.position.z-a.z);}
    const a=E.track.at(s),x=-Math.cos(a.h)*(c.position.x-a.x)+Math.sin(a.h)*(c.position.z-a.z),y=c.position.y-a.y,l=w.own(s);
    if(l) {
      wall(s,x,c.near,'eye',w.chosen);
      if(l.kind==='site'&&Math.abs(s-l.a-K.apron-K.pipe)<K.pipeHalf+.25&&Math.hypot(x-l.x,y/(K.sight?.pipe??1)-1.8)>2.94)flags.add('pipe');
      if(l.kind==='mall'&&l.events.some(q=>Math.abs(q.s-s)<1&&y>4.55))flags.add('portal');
      if(l.kind==='river'&&l.events.some(q=>Math.abs(q.s-s)<2.7&&y>7.35))flags.add('bridge');
    }
    if(Math.abs(s-w.start)<.65&&y>5.7*(K.sight?.sign??1)-.15)flags.add('sign');
    const seen=el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})&&el.getBoundingClientRect().width>0;
    const rect=el=>el.getBoundingClientRect(), btn=[...document.querySelectorAll('button,.t-btn,.eh-mirror,.eh-split,.eh-warn,.eh-lock,.eh-combo,.ds-arc,.ds-row,.eh-fin')].filter(seen);
    for(const el of document.querySelectorAll('.eh-split b,.eh-flank,.eh-mirror.on,.eh-call b,.eh-warn b,.eh-note span,.eh-tip,.eh-key span,.eh-bust b,.eh-fin strong,.eh-combo b,.eh-loot b,.eh-stars,.eh-fl'))if(seen(el)) {
      const r=rect(el),id=el.closest('div').classList[0];
      if(r.left< -1||r.right>innerWidth+1||r.top< -1||r.bottom>innerHeight+1)flags.add('edge:'+id);
      for(const b of btn)if(!b.contains(el)&&!el.contains(b)) {
        const m=rect(b);if(r.left<m.right-2&&r.right>m.left+2&&r.top<m.bottom-2&&r.bottom>m.top+2)flags.add('ui:'+id+'+'+b.classList[0]);
      }
    }
    return {flags:[...flags],walls,eye:[s,x,y].map(n=>+n.toFixed(2)),...pixels()};
  }
  return check;
}
