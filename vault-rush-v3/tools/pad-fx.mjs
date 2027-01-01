// 真场景，锁住同一帧，左边用原材质和标准后期，右边用触屏程序。小图直接从 WebGL 画布取。
import {readFileSync,writeFileSync} from 'node:fs';
import {host,cli} from './drive.mjs';
import {setup} from './pad-scene.mjs';
const arg=cli(),level=Number(arg.level||0),driver=readFileSync('tools/bots/bank.js','utf8').replace(/^import .*$/m,'const register=()=>{};').replace('export class Bot','globalThis.PadBot=class Bot');
const h=await host();
try{
  const g=await h.open({params:'debug&fresh&noloop&norender&mode=free&q=auto&pad=1',w:1180,h:820,touch:true,scale:2,init:()=>{
    let seed=17;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);window.glMode=()=>{};
  }}),p=g.page;
  await p.evaluate('(()=>{'+driver+'\n})()');
  await p.evaluate(async level=>{
    const {QUALITY}=await import('/src/data/tune/quality.js'),{Hand}=await import('/tools/bots/kit.js'),{Festival}=await import('/src/street/show/festival.js');
    const v=__vr,e=v.engine,r=e.renderer,gl=r.getContext();
    v.input.use('touch');e.frozen=true;e.stood={};e.start=level;e._level(level);e.saved={street:level,heist:level,escape:level};
    const types=new Set();for(const k in gl)if(/^(?:(?:UNSIGNED_)?INT_)?SAMPLER_(?:2D|3D|CUBE)/.test(k))types.add(gl[k]);
    if(!types.has(gl.SAMPLER_2D))throw Error('没有采样器类型');
    const layouts=new Set(),precision=new Set(),examined=new WeakSet();
    window.measure=()=>{
      let samplers=0,blocks=new Set(),programs=0;
      for(const q of r.info.programs)if(q.cacheKey.includes('/pad')){
        programs++;const p=q.program,idx=gl.getUniformBlockIndex(p,'PlayFrame');
        if(idx!==gl.INVALID_INDEX)blocks.add(gl.getActiveUniformBlockParameter(p,idx,gl.UNIFORM_BLOCK_DATA_SIZE));
        if(!examined.has(p)){
          for(const stage of gl.getAttachedShaders(p))precision.add(gl.getShaderSource(stage).match(/precision\s+(\w+)\s+float/)[1]);
          if(idx!==gl.INVALID_INDEX){
            const keys=['pfView','pfNudB[0]','pfMatrix[0]','pfSunMatrix','pfFog','pfBase'],ids=gl.getUniformIndices(p,keys);
            if(!ids.includes(gl.INVALID_INDEX))layouts.add(gl.getActiveUniforms(p,ids,gl.UNIFORM_OFFSET).join('/'));
          }
          examined.add(p);
        }
        let count=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){
          const u=gl.getActiveUniform(p,i);
          if(types.has(u.type))count+=u.size;
        }
        samplers=Math.max(samplers,count);
      }
      const result={programs,samplers,blocks:[...blocks],layouts:[...layouts],precision:[...precision],err:gl.getError()};
      if(result.err||samplers>16||result.blocks.some(b=>b!==976)||result.layouts.some(s=>s!=='0/176/672/864/944/960'))throw Error(JSON.stringify(result));
      return result;
    };
    window.photo=(name,box)=>{
      if(e.level!==level)throw Error('档位不对 '+e.level);
      const s=v.cur,c=s.camera,P=e.post,O=new P.constructor(r),w=P.w,h=P.h;
      const cv=document.createElement('canvas'),ctx=cv.getContext('2d'),[x,y,a,b]=box||[0,0,1,1],W=Math.round(w*a),H=Math.round(h*b);
      cv.width=2*W;cv.height=H;
      const take=i=>ctx.drawImage(e.canvas,Math.round(w*x),Math.round(h*y),W,H,i*W,0,W,H);
      e.trauma=0;e.render(s.scene,c,0);if(!e.fastPath)throw Error('意外回退 '+e.safety.reason);take(1);
      try{
        e.fastPath=false;e.pad.release();r.setOpaqueSort(null);O.setup({...QUALITY[e.quality],msaa:0},true);O.size(w,h);O.t=P.t;
        O.edge.copy(P.edge);O.hole.copy(P.hole);Object.assign(O.kick,P.kick);
        O.render(s.scene,c,e.look,e.bloom,0,e.scale);take(0);
      }finally{e.fastPath=true;r.setOpaqueSort(e.pad.order);O.free();}
      const data=ctx.getImageData(0,0,2*W,H).data;let sum=0;
      for(let j=0;j<H;j++)for(let i=0;i<W*4;i++)if(i%4!==3){const k=j*W*8+i;sum+=Math.abs(data[k]-data[k+W*4]);}
      return [name,cv.toDataURL().split(',')[1],sum/(3*W*H)];
    };
    window.fx=async id=>{
      const s=v.cur,p=s.player?.pos,c=s.camera,o=[];
      const snap=(n,b)=>o.push(photo(n,b)),aim=(x,y,z,d=12)=>{c.position.set(x+d*.22,y+d*.84,z+d*.75);c.lookAt(x,y,z);c.updateMatrixWorld();};
      if(id==='street'){
        snap('sign',[.53,.14,.36,.19]);snap('lamp',[.33,.1,.3,.36]);
        const f=new Festival(s);s.scene.add(f.fx.object);f.burst({x:3,y:16,z:-9,hue:0});for(let i=0;i<20;i++)f.fx.update(1/60);
        c.clearViewOffset();c.position.set(3,13,8);c.lookAt(3,16,-9);c.fov=46;c.updateProjectionMatrix();snap('fireworks',[.22,.14,.56,.72]);f.fx.dispose();
      }else if(id==='central'){
        snap('door',[.07,.38,.41,.43]);
      }else if(id==='jewel'){
        const l=s.haz.lasers[0];l.grp.visible=l.beams.visible=true;aim(l.grp.position.x,.75,l.grp.position.z,10);snap('laser',[.16,.18,.68,.64]);
        const cam=s.haz.cams[0];cam.fan.mesh.visible=true;cam.fan.update(s.grid,p.x,p.z,0);
        aim(p.x,.5,p.z+3,11);snap('cone',[.18,.13,.64,.74]);
        aim(p.x,1,p.z,9);s.fx.emit('star',{x:p.x,y:1.8,z:p.z},18,{size:.42,speed:3});s.fx.update(.18);snap('stars',[.25,.11,.5,.63]);
        s.fx.emit('spark',{x:p.x,y:1.4,z:p.z},38,{speed:7});s.fx.emit('smoke',{x:p.x,y:1,z:p.z},12,{size:.85});s.fx.update(.13);snap('particles',[.21,.1,.58,.76]);
        s.player.bump._ring(p.x,.08,p.z,3.8);s.player.bump._rings(.14);snap('wave',[.18,.28,.64,.68]);
      }else if(id==='alarm'){
        snap('alarm');const f=s.grid.front;aim(f.x,.2,f.z+2,14);s.light.cops[0].visible=true;s.light.cops[0].material.opacity=.92;s.light.cops[1].visible=false;snap('siren',[.16,.14,.68,.74]);
      }else if(id==='road'){
        const a=s.van;s.heli.start();s.heli.y=14;s.heli.x=3;s.heli.s=a.s+21;s.heli.sx=a.x+2;s.heli.update(.033);snap('spot',[.2,.14,.62,.81]);
        s.heli.disc.visible=s.heli.cone.visible=false;a.model.animate(.2,{speed:a.v,boost:true});snap('nitro',[.26,.52,.48,.48]);
      }else{
        await v.debug.start({place:id==='hammer'?'savings':'corner',gear:'fair',tier:1,ch:6,seed:7,kit:id==='flash'?undefined:id,first:false});
        const T=new Hand(),S=T.S,A=S.van.at;T.begin();T.at(A.x,A.rear+(id==='tray'?6:5),id==='tray'?-Math.PI/2:0);T.sec(.7);Object.assign(e.kick,e.hold);
        if(id==='wok'){
          T.bag('cash',12);T.sack();T.tap('tool');T.sec(.4);T.tap('action');
          const M=T.plug('kit/wok');T.sec(.5,{},()=>M.view.trail.visible);T.sec(.14);if(!M.view.trail.visible)throw Error('没有金弧');
        }else if(id==='hammer'){
          const b=S.level.boxes[0];T.at(b.x+Math.sin(b.yaw),b.z+Math.cos(b.yaw),b.yaw+Math.PI);T.sec(.6,{tool:true});T.step();T.sec(.28);
        }else if(id==='tray'){
          const p=S.player.pos;for(let j=0;j<26;j++){const it=S.take.lay('gold',{kind:'sack',x:p.x,z:p.z});S.items.drop(it,p.x,0,p.z,0,0,0,{rest:true,hold:0});}
          T.sec(2.4);T.guard(p.x-2.4,p.z);T.tap('throw');T.sec(.56);
          if(!T.loose().some(l=>l.draw))throw Error('没有金条飞散');
          S.camera.position.set(p.x-1,5,p.z+7);S.camera.lookAt(p.x-2,1,p.z);S.camera.updateMatrixWorld();
        }else{T.tap('flash');T.sec(.35);if(!e.kick.flash)throw Error('没闪光');e.kick.flash*=Math.exp(-.11*5.5);}
        snap(id,[.2,.13,.6,.78]);T.undo();v.input.bot=null;
      }
      return o;
    };
  },level);
  for(const id of (arg.list||'street,central,jewel,alarm,road,wok,tray,hammer,flash').split(',')){
    try {
      if(['street','central','alarm','road','jewel'].includes(id))await p.evaluate(setup,{id,l:level,shot:true});
      for(const [name,buf,delta] of await p.evaluate(id=>fx(id),id)){
        writeFileSync('../shots/fx-'+level+'-'+name+'.png',Buffer.from(buf,'base64'));console.log(name,delta.toFixed(2));
      }
      console.log(id,await p.evaluate(()=>measure()));
    }catch(err){console.log(id,String(err).slice(0,550));process.exitCode=1;}
  }
  console.log(g.errors.slice(0,4));if(g.errors.length)process.exitCode=1;
  await g.close();
}finally{await h.close();}
