// 建车时给轮胎让位。轮拱、底板、内衬、改装和贴花共享同一处开口。运行时只动轮心和簧上车身。
import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { VAN_FIT as F } from '../data/tune/van.js';

// X 外侧、Z 两端和顶部的五道切线围成轮井。先排除整片在外面的三角形，只有跨边的才插值。
export function wells(g, axes, x, y, r, crown = 0) {
  if (!g?.index?.count || g.userData.wells) return g;
  g.userData.wells = true;
  const cuts = [];
  for (const z of axes) for (const s of [1,-1]) {
    const planes = archPlanes(s,z,x,y,r,crown);
    cuts.push({ planes });
  }
  return carve(g,cuts);
}
export function archPlanes(s,z,x,y,r,crown) {
  const planes = [[s,0,0,x],[0,0,1,z-r],[0,0,-1,-z-r]];
  for (let j=-2;j<=2;j++) { const a = j*Math.PI/6, b = Math.cos(a), c = Math.sin(a); planes.push([0,-b,-c,-r-b*(y+crown)-c*z]); }
  return planes;
}
// 逐个凸体切分，带 inside 的切口把切下的面另存为可动件。
export function carve(g,cuts) {
  const p = g.attributes.position.array, attrs = Object.entries(g.attributes), P = [], newVerts = [], edge = [];
  let index = g.index.array, count = p.length / 3;
  const pos = (i, j) => i < p.length / 3 ? p[3*i+j] : P[3*i-p.length+j];
  function cross(a, b, t) {
    const i = count++; newVerts.push([a,b,t]);
    for (let k=0;k<3;k++) P.push(pos(a,k)+(pos(b,k)-pos(a,k))*t);
    return i;
  }
  for (const {planes,inside} of cuts) {
    const out = [];
    const dist = (i,q) => pos(i,0)*q[0]+pos(i,1)*q[1]+pos(i,2)*q[2]-q[3];
    for (let j=0;j<index.length;j+=3) {
      const a=index[j],b=index[j+1],c=index[j+2];
      let miss=false;
      for (const q of planes) if (dist(a,q)<=0 && dist(b,q)<=0 && dist(c,q)<=0) { miss=true; break; }
      if (miss) { out.push(a,b,c); continue; }
      const start = count; let inP = [a,b,c]; edge.length=0;
      for (const q of planes) {
        const keep=[], cut=[]; let u=inP.at(-1), d=dist(u,q);
        for (const v of inP) {
          const e=dist(v,q);
          if ((d>0)!==(e>0)) { const w=cross(u,v,d/(d-e)); keep.push(w); cut.push(w); }
          (e>0?cut:keep).push(v); u=v; d=e;
        }
        for(let k=2;k<keep.length;k++)edge.push(keep[0],keep[k-1],keep[k]);
        inP=cut; if(!cut.length)break;
      }
      if(inP.length) { out.push(...edge); if(inside) for(let k=2;k<inP.length;k++) inside.push(inP[0],inP[k-1],inP[k]); }
      else { count=start; P.length=3*count-p.length; newVerts.length=P.length/3; out.push(a,b,c); }
    }
    index=out;
  }
  if(newVerts.length) for(const [name,attr] of attrs) {
    const n=attr.itemSize, A=new attr.array.constructor(count*n); A.set(attr.array); let i=attr.array.length;
    for(const [a,b,t] of newVerts) for(let j=0;j<n;j++) A[i++]=A[n*a+j]+(A[n*b+j]-A[n*a+j])*t;
    g.setAttribute(name,new THREE.BufferAttribute(A,n,attr.normalized));
  }
  g.setIndex(index); return g;
}

// 低画质轮胎近似多边形，齿块也会改变滚动半径。每款只量一次，把一圈的支承高度存表。
const tables = new WeakMap(), N = 512;
export function radius(w, angle = 0, cross = 0) {
  const g=w.geometry; let a=tables.get(g);
  if (!a) {
    a=new Float32Array(N*3); const p=g.attributes.position, rim=[]; let r=0;
    for(let j=0;j<p.count;j++)r=Math.max(r,Math.hypot(p.getY(j),p.getZ(j)));
    for(let j=0;j<p.count;j++)if(Math.hypot(p.getY(j),p.getZ(j))>r*.91)rim.push(p.getY(j),p.getZ(j),p.getX(j)/8);
    for(let i=0;i<N;i++){ const h=i*Math.PI*2/N, c=-Math.cos(h),s=Math.sin(h); let mid=0,left=0,right=0;
      for(let j=0;j<rim.length;j+=3){ const d=c*rim[j]+s*rim[j+1],x=rim[j+2]; mid=Math.max(mid,d);left=Math.max(left,d+x);right=Math.max(right,d-x); }
      a[i]=mid;a[i+N]=left;a[i+2*N]=right; }
    tables.set(g,a);
  }
  // 左、右各采样 1/8 横坡，斜着上坡时按胎肩所在的那一侧插值。
  const i=Math.round((w.rotation.x-angle)*N/(Math.PI*2))&(N-1);
  return (a[i]+(a[i+(cross<0?N:2*N)]-a[i])*Math.abs(cross)*8)*w.scale.y;
}
export function suspend(body, limits, y, pitch, roll, lift=0) {
  body.position.y=lift+clamp(y,-limits.down,limits.up);
  body.rotation.x=clamp(pitch,-limits.pitch,limits.pitch); body.rotation.z=clamp(roll,-limits.roll,limits.roll);
}
export const vanWells = (g,Q,front) => wells(g,[front,...Q.ax],F.inner,Q.R-Q.lift,Q.R+F.margin,F.crown);
export const roadWells = (g,T) => wells(g,T.axle,T.W/2-(T.r>=.42?.37:.32),T.r,T.r+.029,.042);
export { F };

// 转动轮胎后调用。路面高度相对轮心正下方的整车基准面，最高的那根轴托住底板。
export function plantBank(v, edge) {
  let high = -Infinity;
  for (const w of v.wheels) if (w.visible) {
    const r = v.root, z = r.position.z + Math.cos(r.rotation.y) * w.position.z - Math.sin(r.rotation.y) * w.position.x;
    const h = z < edge ? F.bankRoad : 0; w.position.y += h; high = Math.max(high,h);
  }
  v.body.position.y += high;
}
const foot = new THREE.Vector3(), normal = new THREE.Vector3(), inv = new THREE.Quaternion();
function contact(w,y,slope,b,c) {
  normal.set(-slope*b,1,-slope*c).applyQuaternion(inv);
  const h = (y - foot.y) / Math.max(.5,normal.y);
  if(Math.abs(normal.x)+Math.abs(normal.z) < 1e-5)return h;
  const a=w.rotation.y,C=Math.cos(a),S=Math.sin(a),dz=(normal.x*S+normal.z*C)/normal.y,k=Math.hypot(1,dz);
  return h+k*radius(w,Math.atan(dz),(normal.x*C-normal.z*S)/(normal.y*k))-w.position.y;
}
// 坡道上先让整台车沿坡面，再把各轮接地点投回弯道。坡脚、桥面接缝处前后轮会落在不同高度。
export function plantRoad(v, g, s) {
  const r = v.root, T = g.track; inv.copy(r.quaternion).invert(); let high = -Infinity;
  for (const w of v.wheels) if (w.visible) {
    foot.set(w.position.x,0,w.position.z + w.parent.position.z).applyQuaternion(r.quaternion).add(r.position);
    let u = s, h = 0;
    for (let j=0;j<3;j++) {
      const o = T.at(u), c = Math.cos(o.h), b = Math.sin(o.h), dx = foot.x - o.x, dz = foot.z - o.z;
      if (j < 2) { u += dx*b + dz*c; continue; }
      const x=dz*b-dx*c, y=g.ground(u,x), slope=Math.tan(g.groundPitch?.(u,x) || 0), reach=w.position.y;
      h=contact(w,o.y+y,o.slope+slope,b,c);
      // 前轴已经离开桥面，后轴还在桥上。悬空轮沿原来的坡面走，不能垂到桥底。
      if(h < -v.limits.up){h=0;break;}
      // 坡脚处轮胎同时压住两个面，分别量胎肩到两边的距离。
      if(slope && y>=0 && y<reach*Math.abs(slope) && !g.ground(u-Math.sign(slope)*reach,x))h=Math.max(h,contact(w,o.y,o.slope,b,c));
      if(!slope && !y)for(let sign=-1;sign<=1;sign+=2){
        const d=sign*reach,h1=g.ground(u+d,x);if(h1<=0)continue;
        const a=Math.tan(g.groundPitch?.(u+d,x)||0);
        if(a*d>=h1)h=Math.max(h,contact(w,o.y+h1-a*d,o.slope+a,b,c));
      }
    }
    w.position.y += h; high = Math.max(high,h);
  }
  v.body.position.y += high;
}
