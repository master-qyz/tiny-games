// 只记本机这版的故障，不跟存档走。网址可以越过上次的记录，但这次一旦失败就不再试。
import { PAD_RENDER } from '../data/tune/quality.js';
import { prefs, setPref } from './prefs.js';
const version = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : PAD_RENDER.version;
export class PadSafety {
  constructor(query = globalThis.location?.search, build = version, local = { prefs, setPref }) {
    this.build = build; this.force = new URLSearchParams(query).get('pad'); this.off = this.force === '0';
    this.local = local; if (this.force !== '1' && local.prefs.padOff === build) this.off = true;
  }
  stop(reason) {
    if (this.off) return;
    this.off = true; this.reason = reason;
    this.local.setPref('padOff', this.build);
  }
  // 预编译的程序有的要等火焰、警灯第一次出现才会用到，不能只看第一帧有没有报错。
  check(r) {
    const gl = r.getContext();
    for (const p of r.info.programs) if (p.cacheKey.includes('/pad') && !gl.getProgramParameter(p.program, gl.LINK_STATUS)) return 'link';
  }
  error(gl) {
    if (this.frames > 0) { this.frames--; if (gl.getError() !== gl.NO_ERROR) return 'gl'; }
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
