/** 世界空间飘字：动态字形图集 + 实例四边形，全部文字一个 draw call。字形画在小画布上再拷进图集，只上传新字那一格(整张 4MB 的图集重传一次，手机上就是一次顿挫)。 */
import * as THREE from 'three';
import { U, fxMat } from './gl';
import { drawSprite, type Spr } from './atlas';
const CAP = 640, F = 16, CELL = 64, N = 16;
export interface TextOpt { damage?: boolean; burst?: boolean; size?: number; color?: THREE.Color | string; life?: number; rise?: number; pop?: number; dx?: number; a?: number; icon?: Spr; hold?: boolean; /** 避让：与在屏文字、主角身位错开 */ clear?: boolean }
interface Rect { x: number; y: number; w: number; h: number; t: number; life: number; rise: number }
const tmp = new THREE.Color(), V = new THREE.Vector3(), ZERO = [0, 0] as const;
export class Texts {
  private cv = document.createElement('canvas'); private c2: CanvasRenderingContext2D; private px = new Uint8Array(CELL * N * CELL * N * 4); private tex: THREE.DataTexture; private lo = 0; private n = 0; private map = new Map<string, { i: number; w: number; at: number }>(); private next = 0; private keys: string[] = [];
  private d = new Float32Array(CAP * F); private buf = new THREE.InstancedInterleavedBuffer(this.d, F, 1); private geo = new THREE.InstancedBufferGeometry(); mesh: THREE.Mesh; private head = 0; private used = 0; private until = 0; private rects: Rect[] = []; cam: THREE.PerspectiveCamera | null = null; /** 主角屏幕矩形(NDC 中心与半宽高)，由 Clarity 每帧写入 */ me = { x: 9, y: 9, w: 0, h: 0 };
  constructor() {
    // 首屏预热时字体可能还没到。换字体时只让数字重新入图集。
    void document.fonts?.load('900 48px Barlow').then(() => {
      for (const ch of '0123456789+-.!%') this.map.delete(ch);
    }).catch(() => {});
    this.cv.width = this.cv.height = CELL; this.c2 = this.cv.getContext('2d', { willReadFrequently: true })!; this.tex = new THREE.DataTexture(this.px, CELL * N, CELL * N, THREE.RGBAFormat); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
    const g = this.geo; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 4; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = 0;
    // a0=锚点xyz,出生 a1=字内偏移x,半行宽?,字号,寿命 a2=rgb,alpha a3=格号,上升,弹出,横漂
    this.mesh = new THREE.Mesh(g, fxMat(`uniform float uTime,uAspect,uFollow;attribute vec4 a0,a1,a2,a3;varying vec2 vU;varying vec4 vC;varying float vBurst;
void main(){float t=uTime-a0.w,k=t/a1.w;if(k<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec4 mv=viewMatrix*vec4(a0.xyz,1.);float z=-mv.z;if(z<.3){gl_Position=vec4(2.,2.,2.,1.);return;}vec4 cp=projectionMatrix*mv;float at=clamp(13./z,.42,1.05);
 float pk=sat1(t/.13),pop=mix(a3.z,1.,1.-(1.-pk)*(1.-pk))*(1.+.12*(a3.z-1.)*sin(pk*3.14));float dim=a1.z<0.?1.-uFollow:0.;float s=abs(a1.z)*at*pop*(1.-.48*dim);
 cp.y+=min(.38,max(0.,.59-cp.y/cp.w))*dim*cp.w;cp.x+=sign(a3.w)*.21*dim*cp.w;
 float e=1.-exp(-3.2*t);vBurst=step(a3.x,-.5);
 vec2 o=vec2(a1.x+.5,0.)+(position.xy-.5)*mix(vec2(1.),vec2(2.22,1.68),vBurst);
 o=mat2(.996,.087,-.087,.996)*o*s;o.y+=a1.y+a3.y*e*at;o.x+=a3.w*e*at;o.x/=uAspect;cp.xy+=o*cp.w;cp.z=-cp.w*.999;gl_Position=cp;
 float id=floor(abs(a3.x+.5));vU=(vec2(mod(id,${N}.),floor(id/${N}.))+vec2(position.x,1.-position.y))/${N}.;float d2=1.-smoothstep(60.,85.,z);vC=vec4(a2.rgb,a2.a*(1.-smoothstep(.62,1.,k))*d2);}`.replace('void main', 'float sat1(float x){return clamp(x,0.,1.);}\nvoid main'),
      `uniform sampler2D uTex;varying vec2 vU;varying vec4 vC;varying float vBurst;void main(){vec4 t=texture2D(uTex,vU);float a=t.a*vC.a;if(a<.01)discard;vec3 c=mix(vec3(.0086,.0075,.0437),vC.rgb,smoothstep(.18,.8,t.r));
 if(vBurst>.5)c=mix(vec3(1.,.102,.074),vec3(1.),t.r);gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
gl_FragColor=vec4(gl_FragColor.rgb*a,a);}`, { depthTest: false }, { uTex: { value: this.tex } })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 90; this.mesh.name = 'fx-text';
  }
  private glyph(ch: string, icon?: Spr) {
    const key = icon !== undefined ? '\0' + icon : ch; let g = this.map.get(key); if (g) { g.at = U.uTime.value; return g; } const i = this.next % (N * N), old = this.keys[i]; if (old !== undefined && this.map.get(old)?.i === i) this.map.delete(old); this.next++; this.keys[i] = key; const c = this.c2, x = 0, y = 0; c.clearRect(0, 0, CELL, CELL); let w = 1;
    if (icon !== undefined) drawSprite(c, icon, x, y, CELL);
    else if (ch === '\x01') {
      // 爆击贴纸也占一格。黑色部分由着色器填珊瑚红，边缘保留白色。
      c.save(); c.beginPath(); c.lineJoin = 'round';
      for (let j = 0; j < 30; j++) {
        const a = Math.PI * j / 15, r = j % 2 ? 21 + j % 4 : 29 + j % 3;
        c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
      }
      c.closePath(); c.lineWidth = 2.6; c.strokeStyle = '#fff'; c.stroke(); c.fillStyle = '#000'; c.fill(); c.restore(); w = 0;
    } else {
      c.save(); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
      const digit = /[0-9+.!%-]/.test(ch);
      c.font = `900 ${digit ? 53 : 44}px Barlow,"PingFang SC","Microsoft YaHei","Noto Sans SC","WenQuanYi Zen Hei",system-ui,sans-serif`;
      const m = c.measureText(ch), baseline = (CELL + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      w = Math.min(1, (m.width + (digit ? 1 : 5)) / CELL);
      c.strokeStyle = '#000'; c.lineWidth = digit ? 8 : 7; c.strokeText(ch, CELL / 2, baseline);
      c.fillStyle = '#fff'; c.fillText(ch, CELL / 2, baseline); c.restore();
    }
    g = { i, w, at: U.uTime.value }; this.map.set(key, g); const D = c.getImageData(0, 0, CELL, CELL).data, W = CELL * N, o0 = (Math.floor(i / N) * W + (i % N)) * CELL * 4; for (let r = 0; r < CELL; r++) { const o = o0 + r * W * 4; this.px.set(D.subarray(r * CELL * 4, (r + 1) * CELL * 4), o); this.tex.addUpdateRange(o, CELL * 4); } this.tex.needsUpdate = true; return g;
  }
  /** 飘字。size=行高占屏幕半高的比例；返回写入的首字下标与数量，可供 rewrite */
  show(text: string, x: number, y: number, z: number, o: TextOpt = {}) {
    const t = U.uTime.value, size = o.size ?? 0.07, life = o.life ?? 1, col = typeof o.color === 'string' ? tmp.set(o.color) : o.color ?? tmp.set('#ffffff'), cs = [...text]; let W = 0; const gs = cs.map(c => { const g = this.glyph(c); W += g.w; return g; }); let ic: ReturnType<Texts['glyph']> | undefined; if (o.icon !== undefined) { ic = this.glyph('', o.icon); W += 1; }
    const [ox, oy] = o.clear ? this.place(x, y, z, W, size, o.rise ?? 0.12, life) : ZERO; let cx = -W / 2 + ox; const put = (g: { i: number; w: number }) => { const k = this.head * F, d = this.d; d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = t; d[k + 4] = cx - (1 - g.w) / 2; d[k + 5] = oy + (o.burst ? size * .54 : 0); d[k + 6] = o.damage ? -size : size; d[k + 7] = life; d[k + 8] = col.r; d[k + 9] = col.g; d[k + 10] = col.b; d[k + 11] = o.a ?? 1; d[k + 12] = g.i; d[k + 13] = o.rise ?? 0.12; d[k + 14] = o.pop ?? 1.6; d[k + 15] = o.dx ?? 0; cx += g.w; if (!this.n) this.lo = this.head; this.n++; this.head = (this.head + 1) % CAP; this.used = Math.max(this.used, this.head || CAP); };
    if (o.burst) {
      const g = this.glyph('\x01'), start = cx;
      cx = ox; put({ i: -g.i - 1, w: 0 }); cx = start;
    }
    if (ic) put(ic); for (const g of gs) put(g); this.until = Math.max(this.until, t + life);
  }
  /** 找一处不与在屏文字重叠的位置：先往上叠行，再左右错开；返回 [横移(字宽单位), 纵移(NDC)] */
  private place(x: number, y: number, z: number, W: number, size: number, rise: number, life: number): readonly [number, number] {
    if (!this.cam) return ZERO; V.set(x, y, z).applyMatrix4(this.cam.matrixWorldInverse); const D = -V.z; if (D < 0.3) return ZERO; V.applyMatrix4(this.cam.projectionMatrix); const at = Math.min(1.05, Math.max(0.42, 13 / D)), s = size * at, hw = W * s / 2 / U.uAspect.value, hh = s * 0.46, t = U.uTime.value, l = this.rects; let n = 0; for (const r of l) if (t >= r.t && t - r.t < r.life * 0.8) l[n++] = r; l.length = n;
    const ry = (r: Rect) => r.y + r.rise * (1 - Math.exp(-3.2 * (t - r.t))), hit = (px: number, py: number) => { const m = this.me; if (Math.abs(px - m.x) < hw + m.w && Math.abs(py - m.y) < hh + m.h) return true; for (const r of l) if (Math.abs(px - r.x) < hw + r.w && Math.abs(py - ry(r)) < hh + r.h) return true; return false; };
    let bx = V.x, by = V.y, ok = false; for (let i = 0; i < 15 && !ok; i++) { const row = Math.floor(i / 3), col = i % 3, px = V.x + (col === 0 ? 0 : (col === 1 ? 1 : -1) * (hw * 2 + 0.012)), py = V.y + row * hh * 2.05; if (!hit(px, py)) { bx = px; by = py; ok = true; } } by = Math.min(0.86, by); l.push({ x: bx, y: by, w: hw, h: hh, t, life, rise: rise * at }); return [(bx - V.x) * U.uAspect.value / s, by - V.y];
  }
  /** 备好常用字(数字、反应与状态名)：揭幕前画完一次传上去 */
  preload(l: string) { for (const c of new Set(l)) if (this.map.size < N * N - 24) this.glyph(c); }
  flush() {
    if (this.n) { if (this.n >= CAP || this.buf.updateRanges.length > 6) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, CAP * F); } else { const e = this.lo + this.n; this.buf.addUpdateRange(this.lo * F, (Math.min(e, CAP) - this.lo) * F); if (e > CAP) this.buf.addUpdateRange(0, (e - CAP) * F); } this.buf.needsUpdate = true; this.n = 0; }
    const on = U.uTime.value < this.until; this.geo.instanceCount = on ? this.used : 0; if (!on) this.head = this.used = 0;
  }
  clear() { this.rects.length = 0; this.until = 0; this.head = this.used = 0; this.geo.instanceCount = 0; }
  dispose() { this.geo.dispose(); this.tex.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
