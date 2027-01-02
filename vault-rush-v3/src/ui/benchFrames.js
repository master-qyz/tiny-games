// 只在体检里观察界面。拿控件本身当路标，不读布局，不逐帧枚举页面或模型。
import { L } from '../i18n.js';
import { BENCH as B } from '../data/tune/bench.js';
const blocks = [
  ['clock',L('钟','Clock')],['road',L('警车','Car')],['radio',L('对讲','Radio')],['tut card',L('教学','Guide')],
  ['tip pick',L('提示','Tip')],['sta',L('体力','Stamina')],['arrow goal mark ckg ckw',L('指路','Arrow')],
  ['stat right greed',L('货款','Loot')],['lock',L('锁','Lock')],['touch',L('按键','Keys')],
  ['fx',L('飘字','Pop')],['toasts bannerEl',L('通知','Notice')],['show',L('破门','Break-in')],['hud',L('面板','HUD')],
];
export const changed = mask => blocks.filter((_,i)=>mask & 1<<i).map(b=>b[1]).join('/') || '—';

export function watch(game,detail=false) {
  const {ui,cur:s} = game, info = game.engine.renderer.info, {memory,programs} = info;
  // 按实际目标面积计数。镜子和全屏四边形会另进 render，投影只进 clear，解析不另算一次绘制。
  const r=game.engine.renderer,{render,clear}=r;
  let pixels=0,begin=0,prepare=0,shadows=0,main=0,post=0,bytes=0,alloc=0,texels=0;
  const e=game.engine,undo=[];
  // 只在实玩分段计时。沿用 three 的场景和投影入口，不查驱动，不在每次绘制时读钟。
  if(detail && e.fastPath){
    const gl=r.getContext();
    for(const k of ['bufferData','bufferSubData','texSubImage2D']){
      const fn=gl[k],own=Object.hasOwn(gl,k);
      undo.push(()=>{if(own)gl[k]=fn;else delete gl[k];});
      gl[k]=function(){
        const a=arguments;
        if(k==='bufferData')alloc+=a[1]?.byteLength||+a[1]||0;
        else if(k==='bufferSubData')bytes+=a[4]?a[4]*a[2].BYTES_PER_ELEMENT:a[2].byteLength;
        else if(a.length>=9)texels+=a[4]*a[5];
        return fn.apply(gl,a);
      };
    }
    const old=e.shadowCost;
    e.shadowCost=(t,u,v)=>{prepare+=u-t;shadows+=v-u;};
    undo.push(()=>e.shadowCost=old);
  }
  if(render)r.render=function(scene,camera){
    const t=r.getRenderTarget();pixels+=t?(t.viewport?t.viewport.z*t.viewport.w:t.width*t.height):game.engine.pw*game.engine.ph;
    if(!detail || scene!==s.scene || camera!==s.camera)return render.call(r,scene,camera);
    begin=performance.now();const result=render.call(r,scene,camera);
    main=performance.now()-begin;return result;
  };
  if(clear)r.clear=function(...args){
    const t=r.getRenderTarget?.();if(t?.depthTexture?.compareFunction!=null)pixels+=t.width*t.height;
    return clear.apply(r,args);
  };
  const nodes = new Map(), refs = {...s.hud?.e,...ui,touch:game.input?.el,show:s.show?.root};
  blocks.forEach(([keys],i)=>{for (const k of keys.split(' ')) if (refs[k]) nodes.set(refs[k],1<<i);});
  let mask=0, pg=0, geo=0, tex=0;
  function read(list) {
    for (const row of list) {
      let el = row.target;
      while (el && !nodes.has(el)) el=el.parentNode;
      if (el) mask |= nodes.get(el);
    }
  }
  const observer = globalThis.MutationObserver && new MutationObserver(read);
  observer?.observe(ui.root,{attributes:true,characterData:true,childList:true,subtree:true});
  // 只数新增，避免同帧旧物释放抵消新物的开销。three 只在建、拆资源时写这三处。
  if (memory) info.memory = new Proxy(memory,{set(o,k,v){
    if (v>o[k]) { if (k==='geometries') geo+=v-o[k]; if (k==='textures') tex+=v-o[k]; }
    o[k]=v; return true;
  }});
  const push = programs && Object.getOwnPropertyDescriptor(programs,'push');
  if (programs) Object.defineProperty(programs,'push',{configurable:true,value(p){pg++;return Array.prototype.push.call(this,p);}});
  return {
    end(f) {
      if (observer) read(observer.takeRecords());
      if (f) Object.assign(f,{mask,pg,geo,tex});
      if(detail && f){
        post=Math.max(0,f.submit-main);main=Math.max(0,main-prepare-shadows);
        Object.assign(f,{prepare,shadows,main,post,bytes,alloc,texels});
      }
      begin=prepare=shadows=main=post=bytes=alloc=texels=0;
      if(f?.pixels)f.screens=pixels/(game.engine.pw*game.engine.ph);
      pixels=mask=pg=geo=tex=0;
    },
    close() {
      for(const restore of undo)restore();
      observer?.disconnect();if(render)r.render=render;if(clear)r.clear=clear;
      if (memory) info.memory=memory;
      if (push) Object.defineProperty(programs,'push',push); else if (programs) delete programs.push;
    },
  };
}

// 只在下一次实际出帧时结账。函数外的间隔也含等屏幕的时间，不能直接算成网页开销。
export function record(meter,log,key,samples,frame,t,at) {
  meter?.end(frame);
  frame.ms=t-frame.t;
  samples?.push(frame);
  if (frame.ms>B.slow) log.push({key,sec:(frame.t-at)/1000,...frame});
}
