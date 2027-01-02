// 只记本机这版的故障，不跟存档走。网址可以越过上次的记录，但这次一旦失败就不再试。
import { PAD_RENDER } from '../data/tune/quality.js';
import { prefs, setPref } from './prefs.js';
const version = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : PAD_RENDER.version;
export class PadSafety {
  constructor(query = globalThis.location?.search, build = version, local = { prefs, setPref }) {
    this.build = build; this.force = new URLSearchParams(query).get('pad'); this.off = this.force === '0';
    this.local = local; this.bad = 0; if (this.force !== '1' && local.prefs.padOff === build) this.off = true;
  }
  stop(reason) {
    if (this.off) return;
    this.off = true; this.reason = reason;
    if (reason !== 'draw') this.local.setPref('padOff', this.build); // 画到一半抛错多半是一时的，下次开机照样先走新的
  }
  /** 留个底，体检报告里原样写出来。真机上才有的毛病，这是唯一的线索 */
  note(what, err, where = '') {
    const n = (this.notes ||= []); this.count = (this.count || 0) + 1; if (n.length >= PAD_RENDER.notes) return;
    n.push([what, where, String(err?.message ?? err).slice(0, 160), String(err?.stack || '').split('\n').filter((x) => /:\d+:\d+/.test(x)).slice(0, 5).map((x) => x.trim().replace(/https?:\/\/\S*\//, '')).join(' < ')].filter(Boolean).join(' · '));
  }
  /** 抛了一次错：丢一帧接着画。短时间里连着抛才算真坏 */
  trip(err, where, now = performance.now()) {
    this.note('throw', err, where); const t = (this.trips = (this.trips || []).filter((x) => now - x < PAD_RENDER.tripIn)); t.push(now);
    return t.length >= PAD_RENDER.trips;
  }
  // 预编译的程序有的要等火焰、警灯第一次出现才会用到，不能只看第一帧有没有报错。
  check(r) {
    const gl = r.getContext();
    for (const p of r.info.programs) if (p.cacheKey.includes('/pad') && !gl.getProgramParameter(p.program, gl.LINK_STATUS)) return 'link';
  }
  arm() { this.frames=PAD_RENDER.frames;this.bad=0;this.failed=false; }
  // 一帧可有三段报错，回退门槛仍按帧算。过了开场不再向驱动同步查询。
  stage(gl,where) {
    if(this.frames>0 && this.drain(gl,where))this.failed=true;
  }
  error(gl,where='first frames') {
    if(!(this.frames>0))return;
    this.stage(gl,where);this.frames--;
    const bad=this.failed;this.failed=false;
    if(bad && ++this.bad>=PAD_RENDER.badFrames)return 'gl';
  }
  /** 把显卡攒着的错误取干净，记下来。返回有没有 */
  drain(gl, where) {
    let e = gl.getError(); if (e === gl.NO_ERROR) return false; const list = []; for (let i = 0; i < 8 && e !== gl.NO_ERROR; i++) { list.push('0x' + e.toString(16)); e = gl.getError(); }
    this.note('gl', list.join(' '), where); return true;
  }
}
export function sample(gl) {
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, n = Math.min(w, h, PAD_RENDER.patch), a = new Uint8Array(n*n*4);
  return PAD_RENDER.points.map(([x,y]) => {
    gl.readPixels(Math.max(0,Math.min(w-n,Math.floor(x*w-n/2))), Math.max(0,Math.min(h-n,Math.floor(y*h-n/2))), n, n, gl.RGBA, gl.UNSIGNED_BYTE, a);
    let s = 0; for (let i = 0; i < a.length; i += 4) s += .2126*a[i] + .7152*a[i+1] + .0722*a[i+2];
    return s / (n*n);
  });
}
export function compareLight(a, b) {
  if (a.every(x => x <= PAD_RENDER.black)) return 'black';
  if (a.every(x => x >= 255 - PAD_RENDER.black)) return 'white';
  if (!(a.reduce((s,x,i) => s + Math.abs(x-b[i]), 0) <= PAD_RENDER.delta * a.length)) return 'light';
}

// 只包住体检幕内的同步试画。逐次取错会等驱动，计时、围栏测量和正常游戏绝不走这里。
export function inspectPad(e,phase,draw) {
  if(!e.checking || !e.fastPath)return draw();
  const r=e.renderer,gl=e.pad.gl,s=e.safety,undo=[];
  let material,mesh,where=phase;
  const wrap=(o,k,fn)=>{
    if(!o[k])return;
    const old=o[k],own=Object.hasOwn(o,k);undo.push(()=>{if(own)o[k]=old;else delete o[k];});o[k]=fn(old);
  };
  function check(op){
    const err=gl.getError();if(!err)return;
    const p=gl.getParameter(gl.CURRENT_PROGRAM),prog=r.info.programs.find(x=>x.program===p);
    const id=material?(material.name||material.type)+'#'+material.id:'—';
    s.note('gl',['0x'+err.toString(16),e.kind,op,id,'P'+(prog?.id??'—'),mesh?.name||mesh?.type].filter(Boolean).join(' · '),where);
    if(phase!=='warm')s.failed=true;
  }
  try {
    check('entry');
    wrap(r,'renderBufferDirect',fn=>function(cam,scene,g,m,o,group){
      const prev=where;
      where=phase==='warm'?'warm':m.isMeshDepthMaterial?'shadow':r.getRenderTarget()===e.post.rt?'main':'post';
      material=m;mesh=o;
      try {fn.call(r,cam,scene,g,m,o,group);check(o.isBatchedMesh?'multiDraw':'bind');}
      finally {material=mesh=null;where=prev;}
    });
    for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','bufferData','bufferSubData','texImage2D','texSubImage2D','texStorage2D','blitFramebuffer','invalidateFramebuffer','clear']){
      wrap(gl,k,fn=>function(...args){check('before '+k);const v=fn.apply(gl,args);check(k);return v;});
    }
    return draw();
  }finally{for(let i=undo.length-1;i>=0;i--)undo[i]();}
}
