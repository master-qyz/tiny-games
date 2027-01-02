// 触屏极致：旧实例池照常记位置。主镜头、镜子、影图各拿一份能看见的清单，合批只改实例矩阵和模型编号。
import * as T from 'three';
import { ROAD_VIEW as K } from '../data/tune/escape.js';
import { toyMat, ToyMaterial } from '../art/materials.js';
import { inspectPad } from '../core/padSafety.js';
import { matrixSlot } from '../core/padPass.js';
import { thinGeo } from './pool.js';

const m=new T.Matrix4(), box=new T.Box3(), tint=new T.Color(), view=new T.Frustum();
const shade=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false}); shade.userData.shared=true;

// 原来的车流和道具是实例，不走人物的发丝和透光分支。合批也沿用这套材质。
class PropMaterial extends ToyMaterial {
  onBeforeCompile(sh){
    const orig=sh.instancing;sh.instancing=true;
    try{super.onBeforeCompile(sh);}finally{sh.instancing=orig;}
  }
  customProgramCacheKey(){return super.customProgramCacheKey()+'-road';}
}
const propMat=new PropMaterial();propMat.userData.shared=true;

// 只把还在用的点收进合批。每个模型只在进场烘焙，运行时选编号。
function subset(g,ids,root){
  const h=new T.BufferGeometry(), map=new Uint32Array(g.attributes.position.count), from=[];
  for(let i=0;i<ids.length;i++){
    const j=ids[i]; if(!map[j])map[j]=from.push(j);
    ids[i]=map[j]-1;
  }
  for(const [k,a] of Object.entries(g.attributes)){
    const n=a.itemSize,b=new T.BufferAttribute(new a.array.constructor(n*from.length),n,a.normalized);
    for(let j=0;j<from.length;j++)b.copyAt(j,a,k==='position'&&root?root[from[j]]:from[j]);
    h.setAttribute(k,b);
  }
  h.setIndex(ids);return h;
}

// 沿街楼房的正面朝局部 +Z，窗框和屋檐多为直角。只在镜头越过整个包围盒时
// 才用左前或右前版本。斜面保留，横街、弯道外侧、投影仍能用完整版本。
const inv=new T.Matrix4(), eye=new T.Vector3();
function fronts(g){
  const p=g.attributes.position,I=g.index.array,left=[],right=[];
  for(let i=0;i<I.length;i+=3){
    const a=I[i],b=I[i+1],c=I[i+2];
    if(p.getZ(a)===p.getZ(b)&&p.getZ(b)===p.getZ(c)){
      const nz=(p.getX(b)-p.getX(a))*(p.getY(c)-p.getY(a))-(p.getY(b)-p.getY(a))*(p.getX(c)-p.getX(a));
      if(nz<0)continue;
    }
    let nx=0;
    if(p.getX(a)===p.getX(b)&&p.getX(b)===p.getX(c))
      nx=(p.getY(b)-p.getY(a))*(p.getZ(c)-p.getZ(a))-(p.getZ(b)-p.getZ(a))*(p.getY(c)-p.getY(a));
    if(nx<=0)left.push(a,b,c);
    if(nx>=0)right.push(a,b,c);
  }
  return [subset(g,left),subset(g,right)];
}

// 只在进场时收掉细倒角。只合并同一格里由边相连的点，保留每个面的法线、颜色和纹理接缝。
const reduced=new WeakMap();
function compact(g,step,base=-Infinity) {
  let map=reduced.get(g); if(!map)reduced.set(g,map=new Map());
  const tag=step+'/'+base;if(map.has(tag))return map.get(tag);
  const p=g.attributes.position,a=p.array,I=g.index.array.subarray(0,g.drawRange.count),N=p.count,root=new Uint32Array(N),cell=new Float64Array(N),same=new Map(),ids=[];
  const key=(x,y,z)=>(x*65536+y)*65536+z;
  for(let i=0;i<N;i++){
    const j=i*3,x=a[j],y=a[j+1],z=a[j+2],k=x+','+y+','+z;
    // 树冠的格子比树干还粗。树干和低枝各守原位，避免远景只剩一团飘着的叶子。
    cell[i]=y<base?NaN:key(Math.round(x/step),Math.round(y/step),Math.round(z/step));
    root[i]=same.get(k)??i;same.set(k,root[i]);
  }
  const find=i=>{while(root[i]!==i)i=root[i]=root[root[i]];return i;};
  const join=(i,j)=>{if(cell[i]===cell[j])root[find(i)]=find(j);};
  for(let i=0;i<I.length;i+=3){const x=I[i],y=I[i+1],z=I[i+2];join(x,y);join(y,z);join(z,x);}
  for(let i=0;i<N;i++)root[i]=find(i);
  for(let i=0;i<I.length;i+=3){
    const x=I[i],y=I[i+1],z=I[i+2];
    if(root[x]!==root[y]&&root[x]!==root[z]&&root[y]!==root[z])ids.push(x,y,z);
  }
  const h=subset(g,ids,root);
  map.set(tag,h);return h;
}

// 每批只用一种材质。投影只要位置，车身替身、墙、树和灯杆可以一起画。
class Row {
  constructor(mat,layer,order,colors) {
    this.mat=mat;this.layer=layer;this.order=order;this.colors=colors;this.count=0;this.ids=new Map();this.front=[];this.n=0;
  }
  model(g){
    if(!this.ids.has(g))this.ids.set(g,this.ids.size);
    return this.ids.get(g);
  }
  wall(g){
    const id=this.model(g);
    if(!this.front[id])this.front[id]=fronts(g).map(q=>this.model(q));
  }
  build(scene){
    let nv=0,ni=0;
    for(const g of this.ids.keys()){nv+=g.attributes.position.count;ni+=g.index.count;}
    const b=this.mesh=new T.BatchedMesh(this.count,nv,ni,this.mat);
    b.frustumCulled=b.perObjectFrustumCulled=b.sortObjects=false;
    b.renderOrder=this.order;b.layers.set(this.layer);b.name=this.mat===shade?'roadShadow':this.mat===toyMat||this.mat===propMat?'roadProps':'roadFront';
    b.castShadow=this.mat===shade;b.receiveShadow=!b.castShadow;
    for(const geo of this.ids.keys()){
      const g=new T.BufferGeometry();
      if(b.castShadow)g.setAttribute('position',geo.attributes.position);
      else for(const k of ['position','normal','color','pbr','uv'])if(geo.attributes[k]&&(k!=='uv'||this.mat.map))g.setAttribute(k,geo.attributes[k]);
      const r=geo.drawRange;
      g.setIndex(r.count===Infinity?geo.index:new T.BufferAttribute(geo.index.array.subarray(r.start,r.start+r.count),1));b.addGeometry(g);
    }
    for(let i=0;i<this.count;i++)b.setVisibleAt(b.addInstance(0),false);
    if(this.colors)b.setColorAt(0,tint);
    this.ids.clear();scene.add(b);
  }
  push(id,c,i){
    const b=this.mesh,j=this.n++;
    if(!b.getVisibleAt(j))b.setVisibleAt(j,true);
    if(b.getGeometryIdAt(j)!==id)b.setGeometryIdAt(j,id);
    // 静止的街景不动就不重传矩阵纹理。动态车流用另一批。
    const a=b._matricesTexture.image.data,t=m.elements;
    for(let k=0;k<16;k++)if(a[j*16+k]!==Math.fround(t[k])){matrixSlot(b,j,m);break;}
    if(this.colors){
      const col=b._colorsTexture.image.data,src=c.tint;
      if(col[4*j]!==src[3*i] || col[4*j+1]!==src[3*i+1] || col[4*j+2]!==src[3*i+2])b.setColorAt(j,tint.fromArray(src,i*3));
    }
  }
  end(){
    for(let i=this.n;i<this.old;i++)this.mesh.setVisibleAt(i,false);
    this.mesh.visible=this.n>0;this.old=this.n;this.n=0;
  }
}

function models(p,o,name,mirror,dyn) {
  const g=o.geometry,far=p.far?.shown[0].geometry,house=/^~?b\d+$/.test(name),cargo=/^cont\d/.test(name),tree=name.startsWith('tree');
  let near=g,mid=far||g,low=mid,cut=K.street,last=Infinity;
  if(house) {
    low=thinGeo(mid,K.facade);cut=K.house;last=K.skyline;
  }else if(cargo){
    mid=low=thinGeo(g,K.facade);cut=K.street;
  }else if(tree){
    mid=low=compact(g,K.leaf,K.crown);cut=K.tree;
  }else if(/^(farcar|lowcar)/.test(name)){
    mid=low=compact(g,K.farTrim);cut=K.car;
  }else if(/^car\d/.test(name)){
    near=compact(g,K.trim);mid=low=dyn.get('far'+name)?.shown[0].geometry||near;cut=K.car;
  }else if(name.startsWith('grab')){
    mid=low=compact(g,K.rider);cut=K.rearProp;
  }else if(!far && g.index.count>K.dense*3 && g.drawRange.count===Infinity){
    mid=low=compact(g,K.prop);
  }
  if(mirror)near=mid=low;
  return {near,mid,low,cut,last};
}

export function roadBatch(g) {
  const {scene,props,dyn,light}=g, rows=[], main=[], rear=[];
  // 胎印是平面，正反面不重叠，画一次就够。
  g.fx.sk.material.forceSinglePass=true;
  function group(mat,layer,order,colors,cap){
    let r=rows.find(a=>a.mat===mat && a.layer===layer && a.order===order && a.colors===colors && a.count+cap<=K.batch);
    if(!r)rows.push(r=new Row(mat,layer,order,colors));
    r.count+=cap;return r;
  }
  for(const pools of [props.pools,dyn.map])for(const [name,p] of pools){
    const c=p.cull,o=p.shown[0],geo=o?.geometry,mat=o?.material;
    if(!c||p.shown.length!==1||!geo?.index||mat.transparent||!geo.attributes.pbr||!geo.attributes.color||mat.side!==T.FrontSide||!mat.colorWrite)continue;
    const house=/^~?b\d+$/.test(name),cargo=/^cont\d/.test(name),grab=name.startsWith('grab');
    if(mat!==toyMat&&!house&&!cargo&&!grab&&!name.startsWith('d_')&&!name.startsWith('w_')&&!name.startsWith('l_'))continue;
    const bounds=geo.boundingBox||new T.Box3().setFromBufferAttribute(geo.attributes.position);
    for(const layer of [0,1])if(o.layers.isEnabled(layer)){
      const {near,mid,low,cut,last}=models(p,o,name,layer,dyn);
      const row=group(mat===toyMat?propMat:mat,layer,house?2:pools===dyn.map?-1:0,!!c.tint,p.cap);
      const e={p,bounds,row,cut,last,near:row.model(near),mid:row.model(mid),low:row.model(low)};
      if(!layer&&house)for(const h of [near,mid,low])row.wall(h);
      if(!layer&&c.casts){
        const sh=group(shade,0,0,false,p.cap);
        let h=mid;
        if(house||cargo)h=thinGeo(low,K.wall);
        else if(geo.drawRange.count!==Infinity){
          const r=geo.drawRange;h=geo.clone();h.setDrawRange(r.count,h.index.count-r.count);
        }else if(!p.far&&!name.startsWith('tree'))h=compact(geo,K.shadow);
        e.sh=sh;e.id=sh.model(h);
      }
      (layer?rear:main).push(e);
    }
    // 原网格留给场景统一释放，实例矩阵不必再筛第二遍。
    for(const im of p.meshes){im.layers.disable(0);im.layers.disable(1);im.visible=false;}
  }
  // 车轮、门和车厢保持各自的悬挂矩阵。损伤、玻璃、贴花仍按原顺序单画。
  const rigs=[[],[]];
  function addPart(o,layer,step,other=null,train=false){
    const geo=o.geometry;
    if(!geo?.index?.count || !geo.attributes.pbr || o.isInstancedMesh || o.isSkinnedMesh || o.material!==toyMat || !o.layers.isEnabled(layer))return;
    const row=group(toyMat,layer,train?1:-1,false,1),near=row.model(compact(geo,step));
    const low=other|| (train?compact(geo,K.rail):null);
    const part={o,geo,row,near,far:low?row.model(low):near,train};
    if(train&&o.castShadow){
      part.sh=group(shade,0,0,false,1);part.id=part.sh.model(low);
    }
    rigs[layer].push(part);
    o.layers.disable(layer);
  }
  g.van.root.traverseVisible(o=>{if(o.isMesh&&o.geometry.drawRange.count===Infinity)addPart(o,0,K.van);});
  g.fin.tr?.traverse(o=>{if(o.isMesh)addPart(o,0,K.prop,null,true);});
  // 冲老街牌坊时开门要拆车身。车轴和镜里的省面版始终能合批，车轴显隐仍由追兵原来的开关管。
  for(const list of Object.values(g.police.pool))for(const car of list)if(car.low){
    if(g.run.plan.act!==3)addPart(car.body.children[0],0,K.copTrim,car.low.geometry);
    addPart(car.low,1,K.rider);
    for(const o of car.root.children)if(o.name.startsWith('pol_axle'))addPart(o,0,K.axle);
  }
  for(const row of rows)row.build(scene);
  const before=scene.onBeforeRender;
  scene.onBeforeRender=(r,s,cam)=>{
    before(r,s,cam);
    const mirror=cam===g.mirror.cam;
    if(!mirror&&cam!==g.camera)return;
    const sun=!mirror&&r.shadowMap.enabled&&light.light.castShadow?light.light.shadow:null;
    if(sun)sun.updateMatrices(light.light);
    view.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    for(const a of rigs[+mirror]){
      const o=a.o;
      let parent=o;while(parent?.visible&&parent!==scene)parent=parent.parent;
      if(parent!==scene)continue;
      m.copy(o.matrixWorld);
      const geo=o.geometry; if(!geo.boundingBox)geo.computeBoundingBox();
      box.copy(geo.boundingBox).applyMatrix4(m);
      if(sun&&a.sh&&sun.getFrustum().intersectsBox(box))a.sh.push(a.id);
      if(!view.intersectsBox(box))continue;
      a.row.push(geo!==a.geo || a.train&&box.distanceToPoint(cam.position)>K.train?a.far:a.near);
    }
    for(const e of mirror?rear:main){
      const {p,bounds,row,sh}=e,c=p.cull;
      for(let i=0;i<p.n;i++){
        m.fromArray(c.all,i*16);box.copy(bounds).applyMatrix4(m);
        if(box.min.equals(box.max))continue;
        if(sun&&sh&&sun.getFrustum().intersectsBox(box))sh.push(e.id,c,i);
        if(!view.intersectsBox(box))continue;
        const dist=box.distanceToPoint(cam.position);
        let id=dist>e.last?e.low:dist>e.cut?e.mid:e.near;
        const sides=row.front[id];
        if(sides){
          eye.copy(cam.position).applyMatrix4(inv.copy(m).invert());
          if(eye.z>bounds.max.z)id=eye.x<bounds.min.x?sides[0]:eye.x>bounds.max.x?sides[1]:id;
        }
        row.push(id,c,i);
      }
    }
    for(const row of rows)if(row.layer===+mirror)row.end();
  };
}

// warmView 会跳过合批，常规预编译也没区分合批有没有颜色表。把每种合批在两个
// 正式目标试画一遍，让 three 自己选程序、传整份静态缓冲，没到场的火车也算在内。
export function warmRoad(g) {
  const e=g.engine,r=e.renderer,old=e.scene,rt=r.getRenderTarget(),s=new T.Scene(),undo=[];
  if(!r.padAccess)return;
  s.matrixWorldAutoUpdate=false;s.userData.warming=true;
  s.environment=old.environment;s.environmentIntensity=old.environmentIntensity;s.fog=old.fog;
  function clip(t){
    if(!t)return;
    const rect=t.scissor.clone(),test=t.scissorTest;
    undo.push(()=>{t.scissor.copy(rect);t.scissorTest=test;});
    t.scissor.set(0,0,1,1);t.scissorTest=true;
  }
  try {
    clip(e.post.rt);clip(g.mirror.rt);clip(g.light.light.shadow.map);
    old.traverseVisible(o=>{if(o.isLight)s.children.push(o);});
    old.traverse(o=>{
      if(!o.isBatchedMesh)return;
      const on=o.visible,first=o.getVisibleAt(0),cull=o.perObjectFrustumCulled;
      undo.push(()=>{o.visible=on;o.perObjectFrustumCulled=cull;o.setVisibleAt(0,first);});
      o.visible=true;o.perObjectFrustumCulled=false;o.setVisibleAt(0,true);s.children.push(o);
    });
    e.scene=s;
    for(const [cam,t] of [[g.camera,e.post.rt],[g.mirror.cam,g.mirror.rt]]){
      e.pad.begin(e.look,e.post.edge,g.camera);
      r.setRenderTarget(t);inspectPad(e,'warm',()=>r.render(s,cam));
    }
  }finally{
    for(const restore of undo)restore();
    s.children.length=0;e.scene=old;r.setRenderTarget(rt);
    g.light.light.shadow.needsUpdate=true;e.shadowAge=Infinity;
  }
}
