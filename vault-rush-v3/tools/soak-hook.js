// 工具自己只拿弱引用。活节点按回收后仍可达的 JS 包装对象数，和游戏内的在播节点数分开看。
(() => {
  const all = {}, weak = (k, o) => { (all[k] ||= []).push(new WeakRef(o)); return o; }, timers = new Set(), intervals = new Set();
  for (const k of ['MutationObserver','ResizeObserver','IntersectionObserver','PerformanceObserver','AudioBuffer']) {
    const C = window[k]; if (C) window[k] = new Proxy(C, { construct(c,a) { return weak(k, new c(...a)); } });
  }
  for (const n of Object.getOwnPropertyNames(BaseAudioContext.prototype).filter(n=>n.startsWith('create'))) {
    const f = BaseAudioContext.prototype[n]; BaseAudioContext.prototype[n] = function (...a) { const o=f.apply(this,a); return o instanceof AudioNode ? weak('audio',o) : o instanceof AudioBuffer ? weak('AudioBuffer',o) : o; };
  }
  const st = window.setTimeout, si = window.setInterval, ct = window.clearTimeout;
  window.setTimeout = (fn, t, ...a) => { const id = st(()=>{timers.delete(id);fn(...a);},t); timers.add(id);return id; };
  window.setInterval = (...a) => { const id=si(...a);intervals.add(id);return id; };
  window.clearTimeout = window.clearInterval = id => { timers.delete(id);intervals.delete(id);ct(id); };
  const tasks = [], po = new PerformanceObserver(l => { for(const e of l.getEntries()) if(e.duration>100) tasks.push([Math.round(e.startTime), Math.round(e.duration)]); });
  po.observe({type:'longtask'});
  let memory;
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...a) { const gl=get.apply(this,a); if(!memory && this.id==='gl' && gl instanceof WebGL2RenderingContext) memory=gpuBytes(gl); return gl; };
  window.__counts = () => {
    let bytes=0; const refs={};
    for(const n of ['MutationObserver','ResizeObserver','IntersectionObserver','PerformanceObserver','audio','AudioBuffer']) {
      all[n]=(all[n]||[]).filter(ref=>{const o=ref.deref(); if(n==='AudioBuffer' && o)bytes+=o.length*o.numberOfChannels*4; return !!o;}); refs[n]=all[n].length;
    }
    const mb=b=>+(b/1048576).toFixed(3), m=memory, cv=__vr.engine.canvas; // 主画布在 HTML 里，单列一张 RGBA8，不与 createElement 的画布重数
    return {...__memo(),...refs, audioMB:mb(bytes),timers:timers.size,intervals:intervals.size, animations:document.getAnimations().filter(x=>x.playState==='running').length,dom:document.getElementsByTagName('*').length, cvMB:__cvMB(), screenMB:mb(cv.width*cv.height*4), vao:m.vaos, vertexMB:mb(m.vertex), indexMB:mb(m.index),targetMB:mb(m.rt+m.rb), tasks:tasks.splice(0), playing:__vr.audio.nodes, audioState:__vr.audio.ctx?.state};
  };
})();
