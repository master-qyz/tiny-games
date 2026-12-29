const FAKE = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 64 : k === 'data' ? new Uint8ClampedArray(64 * 64 * 4) : FAKE()), set: () => true, apply: () => FAKE() });
globalThis.document ||= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => FAKE() }), createElementNS: () => ({ style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {}, documentElement: { style: {}, dataset: {} } }; globalThis.location ||= { search: '', hash: '', href: 'http://x/' };
const {createVan,createPolice,createTraffic,createTrain} = await import('../src/art/vehicles.js'), {toyTier}=await import('../src/art/toyShader.js');
function cost(v) { let t=0,n=0; v.root.traverseVisible(m=>{ if(m.isMesh && m.name!=='caster'){t+=(m.geometry.index||m.geometry.attributes.position).count/3;n++;} });return [t,n]; }
// node tools/vanfit.mjs；--quick 只看原厂和满改。轮胎连花纹、螺栓和轮毂尖一起转满一圈，取包住所有点的实心圆柱。
// 把每个车身三角形变到轮轴系，先用两端盖裁，再测投影各边到轴心的距离（也检查整片盖住轴心的情况）。
import * as T from 'three';
const {radius,archPlanes,F}=await import('../src/art/wheelFit.js');
const {createArmored}=await import('../src/art/armored.js'), {register}=await import('../src/art/gpt/index.js');
const full = !process.argv.includes('--quick'), max = {armor:10,cargo:14,tires:6,engine:10,nitro:8};
let checks=0, hit=0, worst=0, count=0;
function clip(p,h,s) {
  const out=[]; let a=p.at(-1);
  for(const b of p) {const x=(a.x-h)*s,y=(b.x-h)*s; if((x<0)!==(y<0))out.push(a.clone().lerp(b,x/(x-y)));if(y>=0)out.push(b);a=b;}return out;
}
function touch(p,r) {
  let pos=true,neg=true,a=p.at(-1);
  for(const b of p) {
    const y=b.y-a.y,z=b.z-a.z,d=y*y+z*z,f=d?Math.max(0,Math.min(1,-(a.y*y+a.z*z)/d)):0;
    if((a.y+f*y)**2+(a.z+f*z)**2<=r*r)return true;
    const c=a.y*b.z-b.y*a.z;pos&&=c>0;neg&&=c<0;a=b;
  } return !!p.length&&(pos||neg);
}
const tri=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
function test(m,M,l,h,r) {
  const g=m.geometry,p=g.attributes.position,I=g.index?.array,N=I?.length||p.count;
  const e=M.elements,a=tri[0],b=tri[1],c=tri[2],x=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i);x[i*3+1]=X*e[1]+Y*e[5]+Z*e[9]+e[13];}
  for(let j=0;j<N;j+=3){
    const i=I?I[j]:j,k=I?I[j+1]:j+1,t=I?I[j+2]:j+2;
    if(x[i*3+1]>r&&x[k*3+1]>r&&x[t*3+1]>r)continue;
    a.fromBufferAttribute(p,i).applyMatrix4(M);b.fromBufferAttribute(p,k).applyMatrix4(M);c.fromBufferAttribute(p,t).applyMatrix4(M);
    if(Math.min(a.x,b.x,c.x)>h||Math.max(a.x,b.x,c.x)<l||Math.min(a.z,b.z,c.z)>r||Math.max(a.z,b.z,c.z)<-r)continue;
    if(touch(clip(clip(tri,l,1),h,-1),r))return a.toArray().map(v=>v.toFixed(3)).join(',');
  }
}
// 同一套轮井切掉所有会伸进来的车身件，跟涂装、尾翼和哪种保险杠无关。
// 对每个胎的各圈支持点求半空间最小距离，轮毂尖不按整条胎那么粗算。车轮转满一圈也要全在切口里。
let clearance=Infinity, offender;
const {plan}=await import('../src/art/vanBody.js'), profiles=new Map();
function profile(q){return [q.Z0,q.ax.join(','),q.ts,q.wx,q.R,q.lift,q.L.tires].join('/');}
function envelope(q,id,w,p,M,low,high) {
  const e=M.elements;
  for(const [x,y,z,d] of archPlanes(Math.sign(w.position.x),w.position.z,F.inner,q.R-q.lift,q.R+F.margin,F.crown)){
    const X=x*e[0]+y*e[1]+z*e[2], Y=x*e[4]+y*e[5]+z*e[6], Z=x*e[8]+y*e[9]+z*e[10], R=Math.hypot(Y,Z);
    const base=x*e[12]+y*e[13]+z*e[14]-d+Y*((Y<0?high:low)-w.position.y);
    for(let j=0;j<p.count;j++){
      const v=base+X*p.getX(j)-R*Math.hypot(p.getY(j),p.getZ(j));
      if(v<clearance){clearance=v;offender=[id,w.position.toArray(),[x,y,z,d]];}
    }
  }
}
function variants(){
  let n=0;
  for(let cargo=0;cargo<=14;cargo++)for(let tires=0;tires<=6;tires++)for(let armor=0;armor<=10;armor++)for(let engine=0;engine<=10;engine++)for(let nitro=0;nitro<=8;nitro++){
    const q=plan({cargo,tires,armor,engine,nitro});if(!profiles.has(profile(q)))throw Error('漏测轮井 '+profile(q));n++;
  }
  console.log('每档改装表',n,'种，轮井与轮胎组合',profiles.size,'种，最小净空 mm',clearance*1000,offender);
  if(clearance<=0) process.exitCode=1;
}
// 实际绘制区间内的三角形不能堵住后门中线、左右侧窗。门扇从关到开都要留在尾框外侧。
let portals=0;
function apertures(v,id,list){
  const {body,doors,rear}=v, prev=doors.value;
  const regions=[[-.49,.87,rear-.36,.49,1.97,rear+.48],[.89,1.405,1.115,1.18,1.865,1.67],[-1.18,1.405,1.115,-.89,1.865,1.67]].map(q=>new T.Box3(new T.Vector3(...q),new T.Vector3(...q.slice(3))));
  v.window(true); doors.open(1); body.updateWorldMatrix(true,true);
  const inv=body.matrixWorld.clone().invert(), tri=new T.Triangle();
  for (const m of list) {
    const g=m.geometry, p=g.attributes.position, I=g.index, r=g.drawRange, M=inv.clone().multiply(m.matrixWorld);
    if(!I||!r.count)continue;
    const set=(q,i)=>q.fromBufferAttribute(p,I.getX(i)).applyMatrix4(M);
    for(let j=r.start;j<Math.min(r.start+r.count,I.count);j+=3){
      set(tri.a,j);set(tri.b,j+1);set(tri.c,j+2);
      for(const box of regions) if(box.intersectsTriangle(tri)){
        throw Error(id+' 门窗堵塞 '+list.indexOf(m)+' '+JSON.stringify(tri));
      }
    }
  }
  for(const h of body.children.filter(m=>m.isGroup&&m.position.z<rear)){
    for(let t=0;t<=21;t++){
      doors.open(t/20);h.updateWorldMatrix(true,true);
      for(const m of h.children){
        const p=m.geometry.attributes.position,M=inv.clone().multiply(m.matrixWorld);
        for(let i=0;i<p.count;i++)if(tri.a.fromBufferAttribute(p,i).applyMatrix4(M).z>rear)throw Error(id+' 门扇陷入尾框');
      }
    }
  }
  portals++;v.window(false);doors.open(prev);
}
function measure(v,id,axles=v.wheels,lim=v.limits) {
  count++; const paired=!v.wheels, B=v.body||v.root, wheels=axles.filter(m=>m.visible), list=[];
  B.traverseVisible(m=>{if(m.isMesh&&!wheels.includes(m)&&!m.isInstancedMesh&&m.name!=='caster'&&m.geometry.attributes.position) list.push(m);});
  if(v.window)apertures(v,id,list);
  const {pitch,roll,down,up,steer}=lim||(!v.body?{pitch:0,roll:0,down:0,up:0,steer:0}:paired?{pitch:.07,roll:.12,down:.056,up:.006,steer:0}:{pitch:.08,roll:.075,down:.12,up:.05,steer:.42});
  for(const [i,w] of wheels.entries()){
    const p=w.geometry.attributes.position; let r=0,l=Infinity,h=-Infinity,low=Infinity,high=-Infinity;
    for(let k=0;k<p.count;k++){
      const x=p.getX(k)*w.scale.x, R=Math.hypot(p.getY(k),p.getZ(k))*w.scale.y;
      if(paired&&(x<=0||R<.12))continue;
      l=Math.min(l,x);h=Math.max(h,x);r=Math.max(r,R);
    }
    if(!r)throw Error(id+' 没有轮胎');
    let ymin=Infinity;for(let j=0;j<180;j++){const a=j*Math.PI/90;w.rotation.x=a; const cy=radius(w);ymin=Math.min(ymin,cy);let y=Infinity;for(let k=0;k<p.count;k++)y=Math.min(y,cy+w.scale.y*(Math.cos(a)*p.getY(k)-Math.sin(a)*p.getZ(k)));low=Math.min(low,y);high=Math.max(high,y);}
    w.position.y=r; worst=Math.max(worst,Math.abs(low),Math.abs(high));
    if(!i&&(!full||id.includes('甲')))console.log(id,'轮径/内外沿/触地(mm)',...[r,l,h,low,high].map(x=>(x*1000).toFixed(1)));
    for(const side of paired?[1,-1]:[1]) for(const turn of steer&&i<2?[-steer,0,steer]:[0]) for(const y of new Set([-down,up]))for(const rx of new Set([-pitch,pitch]))for(const rz of new Set([-roll,roll])){
      B.position.y=(v.plan?.lift||0)+y;B.rotation.set(rx,0,rz);w.rotation.set(0,turn,0);v.root.updateMatrixWorld(true);
      const inv=new T.Matrix4().makeRotationY(-turn).multiply(new T.Matrix4().makeTranslation(-w.position.x,-w.position.y,-w.position.z)).multiply(v.root.matrixWorld.clone().invert());
      if(v.plan?.L){
        profiles.set(profile(v.plan),true);envelope(v.plan,id,w,p,B.matrixWorld.clone().invert().multiply(w.matrixWorld),ymin,r);
      }
      checks++;
      for(const m of list){
        const a=test(m,inv.clone().multiply(m.matrixWorld),side<0?-h:l,side<0?-l:h,r);
        if(a){if(hit<3||process.env.TRACE&&i===0&&rx<=0&&rz<=0&&y<0)console.log('交叠',id,i,turn,y,rx,rz,list.indexOf(m),a);hit++;break;}
      }
    }
  }
  B.rotation.set(0,0,0);B.position.y=v.plan?.lift||0;
}
function train() {
  let n = 0;
  for(const m of createTrain(12).children){
    const g = m.geometry, spans = g.userData.rail; if (!spans) continue;
    const shell = new T.BufferGeometry(); shell.attributes = g.attributes; const I=g.index.array, ids=[];
    for(let j=0;j<I.length;j+=3)if(!spans.some(([a,b])=>j>=a&&j<b))ids.push(I[j],I[j+1],I[j+2]);
    shell.setIndex(ids);
    for(const [a,b,x,y,z] of spans){
      const p = g.attributes.position; let r=0,l=Infinity,h=-Infinity,ground=Infinity;
      for(let j=a;j<b;j++){
        const i = I[j]; l=Math.min(l,p.getX(i));h=Math.max(h,p.getX(i));ground=Math.min(ground,p.getY(i));r=Math.max(r,Math.hypot(p.getY(i)-y,p.getZ(i)-z));
      }
      const overlap=test({geometry:shell},new T.Matrix4().makeTranslation(0,-y,-z),l,h,r);if(overlap){if(!hit)console.log('列车相交',overlap);hit++;}
      n++; worst=Math.max(worst,Math.abs(ground));
    }
  }
  if(n!==104)throw Error('列车缺轮 '+n); console.log('列车轮盘',n);
}
for(let lod=0;lod<3;lod++){
  toyTier.hi=lod===2;toyTier.lod=lod?.74:.55;
  profiles.clear(); const v=createVan(); console.log('画质',lod,'原厂',cost(v),'满改',cost(v.setLevel(0,max)));
  for(const levels of [{cargo:0},max]){v.setLevel(0,levels);measure(v,'货车'+lod+'-'+levels.cargo);}
  if(full) for(let cargo=0;cargo<=14;cargo++) for(let tires=0;tires<=6;tires++){
    const n=7*cargo+tires,levels={cargo,tires,armor:n%11,engine:(n*3+1)%11,nitro:n%9};
    v.setLevel(0,levels); v.doors.open(n%2); v.animate(0,{damage:1}); measure(v,'改装'+lod+JSON.stringify(levels));
  }
  for(const kind of ['car','suv','truck','sedan','taxi','wagon','pickup','van','bus']){
    const u=['car','suv','truck'].includes(kind)?createPolice({kind}):createTraffic(0,{kind});
    measure(u,kind+lod,u.root.children.filter(m=>m.isMesh&&m.position.y));
  }
  if(full)variants(); train();
  for (const kind of ['car','suv','truck']) { const u = createPolice({kind}); u.open(1); if(!u.body.children.at(-1).children[0].geometry.index.count)throw Error('车门为空'); if(full)for(const t of [.25,.5,.75,1]){u.open(t);measure(u,'警车开门'+kind+lod,u.root.children.filter(m=>m.isMesh&&m.position.y));} u.open(0); }
  console.log('累计',count,checks,hit,'轮底最大误差 mm',worst*1000);
}
for(const f of [false,true]){
  if(f){for(const id of ['armored','roadster'])register((await import('../src/art/gpt/'+id+'.js')).default);}
  const u=createArmored();u.roll(.1);measure(u,'装甲'+u.final,u.root.children.filter(m=>m.rotation.x)); measure(createVan({shell:'roadster'}),'跑车'+f);
}
console.log({count,checks,hit,portals,mm:worst*1000,clearance,offender});if(hit||worst>.01)process.exitCode=1;
