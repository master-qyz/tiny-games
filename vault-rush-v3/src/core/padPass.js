// three r188 在 shadowMap.render 之前已经筛完主镜头、更新了实例缓冲和骨骼。趁还没开始画，把两台相机的数据都送好。
import {Group,Vector3,ShaderLib} from 'three';
import { ENTRY, PAD_RENDER as P } from '../data/tune/quality.js';

const pos = new Vector3(), target = new Vector3();
function cameraData(p,cam,state) {
  const a=p.data;
  if(cam!==p.main && cam===p.mirror?.cam){
    const {width:w,height:h}=p.mirror.rt;
    a[84]=1/w;a[85]=1/h;a[86]=w/h;a[235]=1;
  }
  cam.matrixWorldInverse.toArray(a);cam.projectionMatrix.toArray(a,16);pos.setFromMatrixPosition(cam.matrixWorld).toArray(a,32);
  const air=ShaderLib.standard.uniforms.uAirLow;if(air)a.set(air.value,40);
  // 聚光灯的投影矩阵由 setupLights 更新，平行光原本在画投影时才更新。
  if(p.light?.isDirectionalLight)p.light.shadow.updateMatrices(p.light);
  state.setupLights();state.setupLightsView(cam);
  const l=state.state.lights.state;p.lightData(l);
  for(const t of l.spotLightMap)upload(p.e.renderer,t);
}

function upload(r,t,slot) {
  if(!t || !t.version || t.isRenderTargetTexture || r.properties.get(t).__version===t.version)return;
  if(slot)r.padAccess.textures.setTexture2D(t,slot);else r.initTexture(t);
}
// 老街回场时合批外壳还在，店面画布、索引和贴图可能已释放。用正式的上传入口，分帧放在第一次全景之前。
export async function streetAssets(e,scene,cam){
  const r=e.renderer,access=r.padAccess,list=[],seen=new Set();
  if(!access)return;
  scene.traverseVisible(o=>{
    if(o.geometry?.attributes?.position && o.material && (o.layers.test(cam.layers)||o.castShadow))list.push(o);
  });
  const next=()=>new Promise(requestAnimationFrame);
  for(let i=0;i<list.length;){
    await next();if(r.getContext().isContextLost())return;
    const end=performance.now()+ENTRY.slice,stop=Math.min(i+ENTRY.street,list.length);
    do{
      const o=list[i++],g=access.objects.update(o);
      if(g.index && access.attributes.get(g.index)?.version!==g.index.version){
        access.bindingStates.reset();access.attributes.update(g.index,e.pad.gl.ELEMENT_ARRAY_BUFFER);
      }
      for(const m of [].concat(o.material)){
        if(seen.has(m))continue;seen.add(m);
        upload(r,m.map);
        if(m.uniforms)for(const k in m.uniforms){const t=m.uniforms[k].value;if(t?.isTexture && t.isCanvasTexture)upload(r,t);}
      }
      if(o.isBatchedMesh){upload(r,o._matricesTexture);upload(r,o._colorsTexture);}
    }while(i<stop && performance.now()<end);
  }
  await next();
}
// r188 的合批矩阵每个占四个 RGBA 像素。只传连续改动的那一段，首传、换纹理和跨多行仍走整张。
export function matrixSlot(o,i,m){
  const t=o._matricesTexture;
  if(o.slotStart==null){o.slotStart=o.slotEnd=i;o.slotVersion=t.version;}
  else {o.slotStart=Math.min(o.slotStart,i);o.slotEnd=Math.max(o.slotEnd,i);}
  o.setMatrixAt(i,m);
}
export function matrixRange(o,version){
  const t=o._matricesTexture;
  if(o.slotStart==null)return;
  const a=o.slotStart*16,b=(o.slotEnd+1)*16,w=t.image.width*4;
  o.slotStart=null;
  if(o.slotVersion!==version || t.updateRanges.length || Math.ceil(b/w)-Math.floor(a/w)>P.matrixRows)return;
  for(let x=a;x<b;){const end=Math.min(b,(Math.floor(x/w)+1)*w);t.addUpdateRange(x,end-x);x=end;}
}
function buffers(p,r,o,g,cam){
  const idx=g.index,{attributes,bindingStates}=r.padAccess;
  if(idx && attributes.get(idx)?.version!==idx.version){
    bindingStates.reset();attributes.update(idx,p.gl.ELEMENT_ARRAY_BUFFER);
  }
  if(o.isSkinnedMesh){
    const s=o.skeleton;if(!s.boneTexture)s.computeBoneTexture();upload(r,s.boneTexture,p.units-10);
  }else if(o.isBatchedMesh){
    if(o.prepareViews)o.prepareViews(r,cam,p.borrowed?null:p.light);
    else o.onBeforeRender(r,p.e.scene,cam,g,o.material);
    if(o.slotStart!=null)matrixRange(o,r.properties.get(o._matricesTexture).__version);
    upload(r,o._matricesTexture,p.units-11);upload(r,o._indirectTexture,p.units-12);upload(r,o._colorsTexture);
  }
}
function prepare(p,list,cam){
  const r=p.e.renderer;
  for(let i=0;i<list.length;i++){
    const {object:o,geometry:g,material:m}=list[i];
    buffers(p,r,o,g,cam);
    upload(r,m.map);
    if(m.isShaderMaterial)for(const k in m.uniforms){const t=m.uniforms[k].value;if(t?.isTexture)upload(r,t);}
  }
}

// 银行的主灯同时投灯光图和阴影。用地面和墙顶截取镜头看到的那一段，只裁阴影，灯光图仍用原来的坐标。
// 按影图像素对齐，走动时阴影不沿墙爬。低机位看得很远，取门前和人物这一段。
function focus(a,cam,light){
  const s=light.shadow,c=s.camera,n=s.mapSize.x;
  let x0=1,x1=0,y0=1,y1=0;
  const eye=target.setFromMatrixPosition(cam.matrixWorld),v=pos;
  for(let i=0;i<8;i++){
    v.set(i&1?1:-1,i&2?1:-1,0).unproject(cam).sub(eye).normalize();
    const d=((i&4?P.wall:0)-eye.y)/v.y;
    v.multiplyScalar(d>0?Math.min(d,P.reach):P.reach).add(eye).applyMatrix4(s.matrix);
    x0=Math.min(x0,v.x);y0=Math.min(y0,v.y);x1=Math.max(x1,v.x);y1=Math.max(y1,v.y);
  }
  const span=Math.min(1,Math.ceil((Math.max(x1-x0,y1-y0)+P.margin)*P.steps)/P.steps),full=n/span;
  const left=Math.round(((x0+x1)*full-n)*.5),bottom=Math.round(((y0+y1)*full-n)*.5);
  a[35]=1/span;a[239]=-left/n;a[243]=-bottom/n;
  // 不能用 setViewOffset，它会把聚光灯长宽比也改掉。
  c.view ||= {};Object.assign(c.view,{enabled:true,fullWidth:full,fullHeight:full,offsetX:left,offsetY:full-bottom-n,width:n,height:n});
  c.updateProjectionMatrix();s.updateMatrices(light);
}
export function installPass(p){
  const {e,gl}=p,r=e.renderer,sm=r.shadowMap;if(!sm || !r.padAccess)return;
  const root=p.root=new Group(),access=r.padAccess;
  // 留下深度时必须连裁切的缩放和偏移一起留。灯光图照常逐帧更新。
  let saved=null,scale,x,y,pose;
  const render=sm.render,bind=r.state.bindFramebuffer,depth=[gl.DEPTH_ATTACHMENT],color=[gl.COLOR_ATTACHMENT0],both=[...color,...depth];
  // 解析后、three 解绑读端之前就丢弃多采样缓冲。只有真正的离屏多采样目标才走这里。
  const bound=(t,fb)=>!r.state.getBoundFramebuffer || r.state.getBoundFramebuffer(t)===fb; // three 的绑定缓存，不查驱动
  r.state.bindFramebuffer=function(t,fb){
    if(t===gl.READ_FRAMEBUFFER || t===gl.FRAMEBUFFER){
      if(p.resolve && t===gl.READ_FRAMEBUFFER && !fb && bound(t,p.resolve))gl.invalidateFramebuffer(t,both);
      p.resolve=e.fastPath && t===gl.READ_FRAMEBUFFER && fb && e.post.rt?.samples && r.getRenderTarget()===e.post.rt && fb===r.properties.get(e.post.rt).__webglMultisampledFramebuffer ? fb : null;
    }
    if(t===gl.DRAW_FRAMEBUFFER || t===gl.FRAMEBUFFER){
      if(p.shadow && p.shadow!==fb && bound(gl.DRAW_FRAMEBUFFER,p.shadow))gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER,color);
      p.shadow=p.casting && fb && fb===r.properties.get(p.casting).__webglFramebuffer ? fb : null;
    }
    return bind(t,fb);
  };
  const shadows=(lights,cam)=>{
    if(!sm.enabled||!lights.length)return;
    p.casting=p.light?.shadow.map;
    const auto=sm.autoUpdate;sm.autoUpdate=true;access.flat=root;
    try{render.call(sm,lights,root,cam);}
    finally{sm.autoUpdate=auto;access.flat=p.casting=p.shadow=null;root.children.length=0;}
  };
  sm.render=function(lights,s,cam){
    if(!e.fastPath || s!==e.scene || cam!==p.main && cam!==p.mirror?.cam)return render.call(sm,lights,s,cam);
    const timing=e.shadowCost,at=timing?performance.now():0;
    const main=cam===p.main, list=r.renderLists.get(s,main?0:1),a=p.data;
    if(main){
      access.casters=null;
      if(lights.length)p.original ||= lights[0].shadow.mapSize.x;
      p.light=sm.enabled?lights[0]:null;e.post.shadow=p.light?.shadow.map;p.mirror=s.rear;e.post.rear=p.mirror?.quad?.visible?p.mirror.rt:null;
      if(p.light){
        const q=p.light.shadow;
        q.needsUpdate=true;
        const size=e.fullShadow?p.original:Math.min(e.shadowMapSize,Math.round((e.cfg.tile||P.tileMap)*(e.kind==='escape'?P.roadMap:1)/16)*16);
        if(q.mapSize.x!==size)q.mapSize.setScalar(size);
      }
    }
    cameraData(p,cam,r.padAccess.renderStates.get(s,main?0:1));a[35]=1;a[239]=a[243]=0;
    const freeze=e.freezeShadow;
    let keep=false;
    const crop=main && p.light?.isSpotLight && p.light.map && !p.light.distance && !e.fullShadow;
    try{
      if(crop)focus(a,cam,p.light);
      if(main){
        const q=p.light?.shadow,heavy=s.userData.pose;
        const bank=!freeze && p.reuse && crop && lights.length===1 && heavy!=null && !s.userData.warming && !e.safety.frames && q.map?.width===q.mapSize.x;
        // 骨骼更新帧优先借用；如果连续两帧同样忙，也只借一次。下一帧必须重画。
        p.borrowed=bank && saved===q.map && (heavy || heavy===pose) && scale===a[35] && Math.max(Math.abs(x-a[239]),Math.abs(y-a[243]))<=P.reuse.margin;
        saved=null;
        // 体检的冻结段首帧重画，以后保留这一张深度和当时的光源变换。镜子和主画面共用。
        if(freeze && q?.map){
          e.post.shadow=null;
          p.borrowed=freeze.map===q.map;
          if(!p.borrowed){
            freeze.map=q.map;freeze.scale=a[35];freeze.x=a[239];freeze.y=a[243];freeze.matrix=a.slice(168,232);
          }else{
            a[35]=freeze.scale;a[239]=freeze.x;a[243]=freeze.y;root.children.length=0;
          }
        }else if(p.borrowed){
          a[35]=scale;a[239]=x;a[243]=y;root.children.length=0;
        }else if(bank){
          scale=a[35];x=a[239];y=a[243];pose=heavy;
          e.post.shadow=null;keep=true;
        }
      }
      if(freeze?.matrix)a.set(freeze.matrix,168);
      if(main && p.light && !p.borrowed){
        // 屏外投进来的物体没有走过主镜头的 objects.update。按 three 的帧号去重，先把它们的几何和骨骼送好。
        for(const o of root.children){
          if(!o.frustumCulled || o.isBatchedMesh || o.intersectsFrustum(access.frustum) || !o.intersectsFrustum(p.light.shadow.getFrustum()))continue;
          buffers(p,r,o,access.objects.update(o),cam);
        }
      }
      prepare(p,list.opaque,cam);prepare(p,list.transparent,cam);
      const b=p.write();
      if(main && p.mirror?.quad?.visible){
        // 镜子也先走完 projectObject，完成两边实例缓冲上传，再投一次影，画完镜子才清主目标。
        p.pending=lights;if(timing){const t=performance.now();timing(at,t,t);}p.mirror._render(r,s,true);p.pending=null;
        gl.bindBufferBase(gl.UNIFORM_BUFFER,0,b);
      }else{
        const ready=timing?performance.now():0;
        if(!p.borrowed){
          shadows(main?lights:p.pending,p.main);
          if(keep)saved=p.light.shadow.map;
        }
        if(timing)timing(at,ready,performance.now());
        if(e.safety.frames>0 && !s.userData.warming)e.safety.stage(gl,'shadow');
      }
      p.last=cam;p.lit=true;
    }finally{
      if(crop)p.light.shadow.camera.clearViewOffset();
    }
  };
}
