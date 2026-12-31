// 计时轮只保留创建、编译、反射和查询。画面与亮度对照另用真显卡接口量，空壳没有可信的像素和量帧结果。
(() => {
  const gl=WebGL2RenderingContext.prototype, noop=()=>{}, installed=new WeakSet(),ext=gl.getExtension;
  for(const k of Object.getOwnPropertyNames(gl)){
    const f=Object.getOwnPropertyDescriptor(gl,k).value;
    if(typeof f==='function'&&!/^(constructor|create|get|is|check|compile|attach|link|shader|bindAttribLocation)/.test(k))gl[k]=noop;
  }
  gl.getExtension=function(k){
    const x=ext.call(this,k);
    if(x&&k==='WEBGL_multi_draw'&&!installed.has(x)){
      installed.add(x);x.multiDrawElementsWEBGL=x.multiDrawArraysWEBGL=noop;
    }
    return x;
  };
  gl.readPixels=(x,y,w,h,fmt,type,data)=>data.fill(128);
  let v;
  Object.defineProperty(window,'__vr',{configurable:true,get:()=>v,set:x=>{
    v=x;x.frame=noop;x.ui.instant=false;const e=x.engine;e.renderer.debug.checkShaderErrors=false;
    e.probe=async(s,c)=>{e.render(s,c,0);const tier=e.tier;if(e.level!==window.testLevel)e._level(window.testLevel);return e.tier!==tier;};
  }});
})();
