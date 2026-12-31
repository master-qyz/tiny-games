// 离线诊断。仿 pad-fill 给真实分支里的读操作计数，不透明保留最前层，透明按深度测试通过的层累加。
// 诊断帧不参与计时。RGB 分别装影图、体纹理和其余读数，A 存材质号或透明层数。
export function init(){
  let s=17;Math.random=()=>((s=s*16807%2147483647)/2147483647);
  const gl=WebGL2RenderingContext.prototype,source=gl.shaderSource,make=gl.createShader,fs=new WeakSet();
  gl.createShader=function(t){const o=make.call(this,t);if(t===this.FRAGMENT_SHADER)fs.add(o);return o;};
  gl.shaderSource=function(o,f){
    if(fs.has(o)&&f.includes('uniform PlayFrame')){
      const at=f.lastIndexOf('\n',f.indexOf('uniform PlayFrame'));
      let body=f.slice(at).replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,'').replace(/void\s+main\s*\(/,'void playCount(');
      for(const m of [...body.matchAll(/\b(?:texture(?:2D|Cube|Lod|Grad|2DGradEXT|2DLodEXT|Offset)?|texelFetch)\s*\(/g)].reverse()){
        let i=m.index+m[0].length,d=1;const k=body.slice(i).trimStart(),chan=k.startsWith('shadowMap')?'r':k.startsWith('tNoise')?'g':'b';
        while(d&&i<body.length){if(body[i]==='(')d++;if(body[i]===')')d--;i++;}
        body=body.slice(0,m.index)+'(reads.'+chan+'+=1.,'+body.slice(m.index,i)+')'+body.slice(i);
      }
      f=f.slice(0,at)+'\nvec3 reads=vec3(0.); uniform float tagId;\n'+body+'\nvoid main(){playCount();gl_FragColor=vec4(reads,tagId);}';
    }
    source.call(this,o,f);
  };
  window.coverage=()=>{
    const E=__vr.engine,R=E.renderer,S=__vr.cur,G=R.getContext(),rt=E.post.rt,orig=R.renderBufferDirect,prog=R.state.useProgram,clear=R.clear;
    const w=E.pw,h=E.ph,n=w*h,buf=new Float32Array(4*n),tags=new WeakMap(),zero=new Float32Array(4),table=[{name:'空'}];
    const blank=()=>[0,0,0,0],read=()=>{G.readPixels(0,0,w,h,G.RGBA,G.FLOAT,buf);};
    let tag=0,solid=false,old=blank(),over=0;
    function solids(){
      read();solid=true;
      for(let i=0;i<buf.length;i+=4){const q=table[buf[i+3]];if(!q?.v)continue;for(let j=0;j<3;j++)q.v[j]+=buf[i+j];q.v[3]++;}
      G.clearBufferfv(G.COLOR,0,zero);
    }
    const samples=rt.samples,fmt=rt.texture.format,typ=rt.texture.type;
    rt.dispose();rt.samples=0;rt.texture.format=1023;rt.texture.type=1016;rt.setSize(w,h);
    R.state.useProgram=function(p){
      const changed=prog(p);
      if(tag){if(!tags.has(p))tags.set(p,G.getUniformLocation(p,'tagId'));const a=tags.get(p);if(a)G.uniform1f(a,tag);}
      return changed;
    };
    R.renderBufferDirect=function(c,s,g,m,o,b){
      if(c!==S.camera||!m.colorWrite)return orig.call(this,c,s,g,m,o,b);
      const t=m.transparent||m.blending===2,add=m.blending===2||m.blendDst===201&&m.blending===5;
      const row={name:(o.name||o.parent?.name||o.type)+'/'+(m.name||m.type),mode:t?add?'add':'alpha':'opaque',v:blank()};
      tag=table.push(row)-1;
      const blend=m.blending,pre=m.premultipliedAlpha;
      if(t){if(!solid)solids();tag=1;m.blending=2;m.premultipliedAlpha=true;}
      orig.call(this,c,s,g,m,o,b);m.blending=blend;m.premultipliedAlpha=pre;tag=0;
      if(t){
        read();const v=blank();over=0;
        for(let i=0;i<buf.length;i+=4){for(let j=0;j<4;j++)v[j]+=buf[i+j];if(buf[i+3]>=2)over++;}
        row.v=v.map((x,i)=>x-old[i]);old=v;
      }
    };
    R.clear=function(...a){clear.apply(this,a);if(R.getRenderTarget()===rt)G.clearBufferfv(G.COLOR,0,zero);};
    E.render(S.scene,S.camera,0);
    R.renderBufferDirect=orig;R.state.useProgram=prog;R.clear=clear;
    rt.dispose();rt.samples=samples;rt.texture.format=fmt;rt.texture.type=typ;rt.setSize(E.pw,E.ph);
    const err=G.getError();if(!E.fastPath||err||!solid)throw Error('片元统计失败 '+E.safety.reason+' '+err);
    const sum=blank(),modes={};for(const q of table.slice(1)){q.v.forEach((x,i)=>sum[i]+=x/n);modes[q.mode]=(modes[q.mode]||0)+q.v[3]/n;}
    return {n,sum,modes,over:over/n,table:table.filter(q=>q.v?.[3]).sort((a,b)=>b.v[3]-a.v[3])};
  };
}

// 只在诊断页离线算一帧。按 three 实际提交的子区间投到同一镜头，不改任何缓冲。
export function geometry(){
  const E=__vr.engine,S=__vr.cur,C=S.camera,R=E.renderer,I=R.info,orig=R.renderBufferDirect;
  const w=E.pw,h=E.ph,wall=new Float32Array(w*h).fill(2),m=C.matrixWorld.clone(),pv=m.clone().multiplyMatrices(C.projectionMatrix,C.matrixWorldInverse);
  const temp=m.clone(),v=C.position.clone(),groups={},queue=[],order=[];
  const group=k=>groups[k]||=( {n:0,tri:0,inside:0,tiny:0,native:0,front:0,out:0,blocked:0,sh:0} );
  function project(g,o,start,count,world,k,batch){
    const q=group(k),isWall=k==='batch/walls',p=g.attributes.position,idx=g.index?.array;
    const mat=m.multiplyMatrices(pv,world),a=v.clone(),b=v.clone(),c=v.clone();
    const get=(x,i)=>{const id=idx?idx[i]:i;if(o.isSkinnedMesh)o.getVertexPosition(id,x);else x.fromBufferAttribute(p,id);x.applyMatrix4(mat);x.x=(x.x+1)*w/2;x.y=(x.y+1)*h/2;};
    let inFrame=false,pixels=false,open=false;q.n++;q.tri+=count/3;
    for(let i=start;i<start+count;i+=3){
      get(a,i);get(b,i+1);get(c,i+2);
      const l=Math.min(a.x,b.x,c.x),r=Math.max(a.x,b.x,c.x),u=Math.min(a.y,b.y,c.y),d=Math.max(a.y,b.y,c.y);
      if(l>w||r<0||u>h||d<0||Math.min(a.z,b.z,c.z)>1||Math.max(a.z,b.z,c.z)<-1)continue;
      inFrame=true;q.inside++;
      const bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y,area=bx*cy-by*cx;
      if(Math.abs(area)<4)q.tiny++;if(Math.abs(area)*(1668/h)**2<4)q.native++;
      if(area<=0)continue;q.front++;
      if(!batch||!isWall&&open)continue;
      for(let y=Math.max(0,Math.ceil(u-.5));y<Math.min(h,d+.5);y++)for(let x=Math.max(0,Math.ceil(l-.5));x<Math.min(w,r+.5);x++){
        const dx=x+.5-a.x,dy=y+.5-a.y,s=dx*cy-dy*cx,t=bx*dy-by*dx;
        if(s<0||t<0||s+t>area)continue;
        pixels=true;const z=a.z+(s*(b.z-a.z)+t*(c.z-a.z))/area;
        if(isWall)wall[y*w+x]=Math.min(wall[y*w+x],z);else if(z<=wall[y*w+x]+1e-6)open=true;
      }
    }
    if(!inFrame)q.out++;else if(!isWall&&batch&&pixels&&!open)q.blocked++;
  }
  R.renderBufferDirect=function(cam,s,g,mt,o,b){
    const before=I.render.triangles;orig.call(this,cam,s,g,mt,o,b);const n=I.render.triangles-before;
    if(!n)return;
    const shadow=mt.isMeshDepthMaterial;
    if(o.isBatchedMesh&&o.recs){
      const recs=new Map(o.recs.map(r=>[r.id,r]));
      for(let j=0;j<o._multiDrawCount;j++){
        const id=o._indirectTexture.image.data[j],r=recs.get(id),k='batch/'+(r.o.name||r.o.parent?.name||'obj');
        const count=o._multiDrawCounts[j],start=o._multiDrawStarts[j]/g.index.array.BYTES_PER_ELEMENT;
        if(shadow)group(k).sh+=count/3;
        else if(cam===C)queue.push([g,o,start,count,o.getMatrixAt(id,m.clone()),k,true]);
      }
    }else{
      const k=(o.name||o.parent?.name||o.type)+'/'+(mt.name||o.material?.name||'');
      if(shadow)group(k).sh+=n;
      else if(cam===C&&g.attributes.position){
        const copies=o.isInstancedMesh?o.count:g.isInstancedBufferGeometry?g.instanceCount:1;
        if(copies&&n*3/copies<=(g.index||g.attributes.position).count)for(let j=0;j<copies;j++){
          const world=o.matrixWorld.clone();if(o.isInstancedMesh){o.getMatrixAt(j,temp);world.multiply(temp);}
          queue.push([g,o,Math.max(g.drawRange.start,b?.start||0),n*3/copies,world,k,false]);
        }
      }
    }
    order.push([shadow?'影':cam===C?'主':'其他',o.name||o.type,n]);
  };
  I.reset();E.render(S.scene,C,0);R.renderBufferDirect=orig;
  for(const args of queue.sort((a,b)=>(b[5]==='batch/walls')-(a[5]==='batch/walls')))project(...args);
  const sum=flt=>Object.entries(groups).filter(([k])=>flt(k)).reduce((out,[k,q])=>{for(const key in q)out[key]=(out[key]||0)+q[key];return out;},{});
  return {all:sum(()=>true),batch:sum(k=>k.startsWith('batch/')),off:S.batch?.recs.filter(r=>r.on).length,groups,order};
}
