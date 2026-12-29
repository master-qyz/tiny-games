/** GPU 粒子：环形缓冲，一个 draw call；运动在顶点着色器内解析求解（速度/重力/阻尼/旋涡/汇聚/拉伸）。 */
import * as THREE from 'three';
import { FRAG, LAYER, ORDER, OUT, U, VERT, VIEW, fxMat, type Col } from './gl';
import { G, opacity } from './clarity';
import { atlasTex, trimTex, type Spr } from './atlas';

export type Pick = 'm' | 's' | 'd' | 'w' | 'x';               // 主/亮/暗/白/主亮随机
/** 粒子配方。dir: ball 球面 dome 上半球 ring 水平外扩 up 上升 in 向心汇聚 swirl 绕轴旋转 fwd 沿给定方向 */
export interface Rec {
  s: Spr | Spr[]; n: number; life: [number, number]; size: [number, number]; grow?: number; col?: Pick; a?: number; add?: number; v?: [number, number]; dir?: 'ball' | 'dome' | 'ring' | 'up' | 'in' | 'swirl' | 'fwd';
  up?: [number, number]; g?: number; drag?: number; spin?: number; rot?: number; str?: number; r?: number; rim?: boolean; h?: number; om?: number; rad?: number; spread?: number; fin?: number;
}
/**
 * 裁边公告板：每个粒子不画整张方片，而是按该格图案的外形画一个八边形(顶点从 trimTex 取)，四周的空白不再占填充。
 * position.x=顶点序号。CORNER 算出相对格心的 (x 右, y 上) 与图集坐标
 */
const board = (g: THREE.InstancedBufferGeometry) => { const p = new Float32Array(24); for (let i = 0; i < 8; i++) p[i * 3] = i; g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]); };
const CORNER = 'uniform highp sampler2D uTrim;vec2 corner(float id){return texelFetch(uTrim,ivec2(int(position.x+.5),int(id+.5)),0).xy;}vec2 cell(vec2 c,float id){return (vec2(mod(id,8.),floor(id/8.))+vec2(c.x+.5,.5-c.y))/8.;}';
/** 大块公告板的占屏软上限：屏高的 a 以内不动，超出部分压缩 */
const SOFT = (a: number, k: number) => `{float g=projectionMatrix[1][1]*.5/max(.5,-mv.z),h=sz*g;if(h>${a})sz=(${a}+(h-${a})/(1.+(h-${a})*${k.toFixed(1)}))/g;}`;
const F = 24, r01 = Math.random, rr = (a: [number, number]) => a[0] + r01() * (a[1] - a[0]);
export class Particles {
  readonly cap: number; private d: Float32Array; private buf: THREE.InstancedInterleavedBuffer; private head = 0; private lo = 0; private n = 0; private used = 0; private until = 0; private geo: THREE.InstancedBufferGeometry; mesh: THREE.Mesh; readonly atlas: THREE.CanvasTexture; private shared: boolean;
  /** 全局密度（画质 × 距离 × 友方衰减由调用方传入 k） */
  density = 1;
  /** 占屏预算(屏高²)：大块公告板叠加超过它就少发、发小；0=不限(敌方层) */
  budget = 0; private cov = new Float32Array(32); private covT = 0;
  constructor(cap: number, atlas: number | THREE.CanvasTexture) {
    this.cap = cap; this.d = new Float32Array(cap * F); this.buf = new THREE.InstancedInterleavedBuffer(this.d, F, 1); this.buf.setUsage(THREE.DynamicDrawUsage); const g = this.geo = new THREE.InstancedBufferGeometry();
    board(g); for (let i = 0; i < 6; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = 0;
    this.atlas = typeof atlas === 'number' ? atlasTex(atlas) : atlas; this.shared = typeof atlas !== 'number'; const foe = LAYER.foe;
    this.mesh = new THREE.Mesh(g, fxMat(`${VERT}
${CORNER}uniform float uFollow;attribute vec4 a0,a1,a2,a3,a4,a5;varying vec2 vUv;varying vec4 vC;varying float vAdd;
void main(){
 float t=uTime-a0.w,k=t/a1.w;if(k<0.||k>=1.||a1.w<=0.||abs(a4.w)<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec3 p,v;
 if(a5.y!=0.||a5.z!=0.){float an=a5.y*t,s=max(0.,1.+a5.z*t),c=cos(an),n=sin(an);vec2 o=vec2(c*a1.x+n*a1.z,c*a1.z-n*a1.x)*s;p=a0.xyz+vec3(o.x,a1.y*t-.5*a2.x*t*t,o.y);v=vec3(o.y*a5.y,a1.y-a2.x*t,-o.x*a5.y)+vec3(o.x,0.,o.y)*a5.z/max(s,.05);}
 else{float dg=a2.y,e=dg>.001?(1.-exp(-dg*t))/dg:t;p=a0.xyz+a1.xyz*e;p.y-=.5*a2.x*t*t;v=a1.xyz*exp(-dg*t);v.y-=a2.x*t;}
 float q=1.-(1.-k)*(1.-k),sz=mix(a3.x,a3.y,q);
 vec4 mv=viewMatrix*vec4(p,1.),cp=projectionMatrix*mv;float id=floor(a3.z+.5);vec2 c2=corner(id);vUv=cell(c2,id);haze(-mv.z,-mv.z);vFog.y*=veil(cp.xy/cp.w,-mv.z);
 ${SOFT(0.07, 7)}
 if(a3.w>0.){vec3 w=(viewMatrix*vec4(v,0.)).xyz;float l=length(w.xy);vec2 d=l>.001?w.xy/l:vec2(0.,1.);float st=1.+a3.w*l;mv.xy+=(vec2(d.y,-d.x)*c2.x+d*c2.y*st)*sz;}
 else{float r=a2.z+a2.w*t,c=cos(r),n=sin(r);mv.xy+=vec2(c*c2.x-n*c2.y,n*c2.x+c*c2.y)*sz;}
 float fi=a5.w,al=(a4.w<0.?-a4.w*uFollow:a4.w)*smoothstep(0.,max(fi,.001),k)*(1.-smoothstep(.55,1.,k))*smoothstep(.7,2.4,-mv.z);
 vC=vec4(a4.rgb,al);vAdd=a5.x;gl_Position=al*vFog.y<.004?vec4(2.,2.,2.,1.):projectionMatrix*mv;}`,
      `${FRAG}
uniform sampler2D uAtlas;varying vec2 vUv;varying vec4 vC;varying float vAdd;
void main(){vec4 t=texture2D(uAtlas,vUv);float a=t.a*vC.a;if(a<.004)discard;float l=t.r;vec3 c=l<.5?vC.rgb*l*2.:mix(vC.rgb,mix(vec3(1.),vec3(1.,.72,.26),sat((vC.r-vC.b*2.)*1.1)*.9),(l-.5)*2.*.88);float add=vAdd;${OUT}}`, {}, { uAtlas: { value: this.atlas }, uTrim: { value: trimTex() } }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = ORDER(34); this.mesh.name = foe ? 'fx-foe-particles' : 'fx-particles';
  }
  get alive() { return U.uTime.value < this.until ? this.used : 0; }
  /** 当前叠加的占屏量 */
  load() { this.turn(); return this.cov[this.covT % 32]; }
  private turn() { const b = Math.floor(U.uTime.value * 10); if (b === this.covT) return; if (b - this.covT >= 32 || b < this.covT) this.cov.fill(0); else for (let i = this.covT; i < b; i++) this.cov[i % 32] = 0; this.covT = b; }
  /** 剩余预算 1..0.1 */
  private room() { const c = this.load(), b = this.budget; return c < b * 0.4 ? 1 : Math.max(0.1, 1 - (c - b * 0.4) / b); }
  private book(v: number, life: number) { this.turn(); const n = Math.min(30, Math.ceil(life * 10)); for (let i = 0; i < n; i++) this.cov[(this.covT + i) % 32] += v; }
  /** 写入一枚粒子（底层） */
  put(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, spr: number, r: number, g: number, b: number, a: number, add: number, grav = 0, drag = 0, rot = 0, spin = 0, str = 0, om = 0, rad = 0, fin = 0.08, delay = 0) {
    a *= G.cx.a; const i = this.head * F, d = this.d, t = U.uTime.value; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = t + delay; d[i + 4] = vx; d[i + 5] = vy; d[i + 6] = vz; d[i + 7] = life; d[i + 8] = grav; d[i + 9] = drag; d[i + 10] = rot; d[i + 11] = spin; d[i + 12] = s0; d[i + 13] = s1; d[i + 14] = spr; d[i + 15] = str; d[i + 16] = r; d[i + 17] = g; d[i + 18] = b; d[i + 19] = G.cx.local && !G.cx.foe ? -a : a; // 符号存归属，已经发出的火星也能同步退亮
    d[i + 20] = add; d[i + 21] = om; d[i + 22] = rad; d[i + 23] = fin;
    if (!this.n) this.lo = this.head; this.n++; this.head = (this.head + 1) % this.cap; this.used = Math.max(this.used, this.head || this.cap); if (t + delay + life > this.until) this.until = t + delay + life;
  }
  /** 按配方喷发。k 尺度(半径/速度/大小)，q 数量系数，al 透明度系数；dx,dy,dz 为 fwd 方向 */
  fire(o: Rec, x: number, y: number, z: number, c: Col, k = 1, q = 1, al = 1, dx = 0, dy = 0, dz = 1, delay = 0) {
    const cx = G.cx, ks = Math.sqrt(k), sc = 0.35 + 0.65 * k; let n = o.n * q * this.density * cx.q, fit = 1;
    if (this.budget) { const S = (o.size[0] + o.size[1]) * 0.25 * ks * (1 + (o.grow ?? 1)) * VIEW.f / Math.max(2, Math.hypot(x - VIEW.x, y - VIEW.y, z - VIEW.z)); if (S > 0.03) { const f = this.room(); n *= f; fit = 0.72 + 0.28 * f; } this.book(n * Math.min(S, 0.2) ** 2 * (o.a ?? 1) * al * cx.a, (o.life[0] + o.life[1]) * 0.5); }
    n = Math.floor(n) + (r01() < n % 1 ? 1 : 0); const rim = cx.rim && (o.r ?? 0) > 0.8;
    for (let i = 0; i < n; i++) {
      const life = rr(o.life), size = rr(o.size) * ks * fit, v = o.v ? rr(o.v) * sc : 0, a = r01() * 6.28318, dir = o.dir ?? 'ball', sa = Math.sin(a), ca = Math.cos(a), R = o.r ? o.r * k * (o.rim || (rim && r01() < 0.75) ? 0.84 + r01() * 0.16 : Math.sqrt(r01())) : 0, up = o.up ? rr(o.up) * sc : 0; let px = x + sa * R, py = y + (o.h ? r01() * o.h * k : 0), pz = z + ca * R, vx = 0, vy = up, vz = 0, om = 0, rad = 0;
      if (dir === 'ball' || dir === 'dome') { const u = dir === 'dome' ? r01() : r01() * 2 - 1, s = Math.sqrt(1 - u * u); vx = sa * s * v; vz = ca * s * v; vy += u * v; }
      else if (dir === 'ring') { vx = sa * v; vz = ca * v; }
      else if (dir === 'up') vy += v;
      else if (dir === 'fwd') { const s = o.spread ?? 0.4; vx = dx * v + (r01() - 0.5) * s * v; vy += dy * v + (r01() - 0.5) * s * v; vz = dz * v + (r01() - 0.5) * s * v; }
      else if (dir === 'swirl' || dir === 'in') { px = x; pz = z; const q2 = R || k * 0.5; vx = sa * q2; vz = ca * q2; om = (o.om ?? (dir === 'in' ? 1.5 : 3)) * (0.8 + r01() * 0.4); rad = o.rad ?? (dir === 'in' ? -0.95 / life : 0); vy = up; }
      const p = o.col ?? 'm', h = p === 'x' ? (r01() < 0.5 ? c.m : c.s) : p === 's' ? c.s : p === 'd' ? c.d : c.m, w = p === 'w', br = 0.85 + r01() * 0.3, s = Array.isArray(o.s) ? o.s[(r01() * o.s.length) | 0] : o.s;
      this.put(px, py, pz, vx, vy, vz, life, size, size * (o.grow ?? 1), s, w ? 1 : h.r * br, w ? 1 : h.g * br, w ? 1 : h.b * br, (o.a ?? 1) * al, o.add ?? 0, (o.g ?? 0) * (o.g && o.g > 4 ? 0.6 + 0.4 * k : 1), o.drag ?? 0, o.rot !== undefined ? o.rot : a, o.spin ? (r01() - 0.5) * 2 * o.spin : 0, o.str ?? 0, om, rad, o.fin ?? 0.08, delay);
    }
  }
  flush() {
    const g = this.geo; if (this.n) { /* three 上传后自清区间；若多帧未渲染则合并为整段，避免丢失 */ if (this.n >= this.cap || this.buf.updateRanges.length > 6) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.cap * F); } else { const e = this.lo + this.n; this.buf.addUpdateRange(this.lo * F, (Math.min(e, this.cap) - this.lo) * F); if (e > this.cap) this.buf.addUpdateRange(0, (e - this.cap) * F); } this.buf.needsUpdate = true; this.n = 0; }
    g.instanceCount = U.uTime.value < this.until ? this.used : 0; this.mesh.visible = g.instanceCount > 0; if (!g.instanceCount) { this.head = this.used = 0; }
  }
  clear() { this.d.fill(0); this.cov.fill(0); this.until = 0; this.head = this.used = this.n = 0; this.geo.instanceCount = 0; }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); if (!this.shared) this.atlas.dispose(); }
}
/** 立即模式公告板精灵：每帧重写。用于弹体辉光、状态小图标、表情、标记。top=true 时不受深度遮挡 */
const SF = 12, SMAX = 700;
export class Sprites {
  private d = new Float32Array(SMAX * SF); private buf = new THREE.InstancedInterleavedBuffer(this.d, SF, 1); private geo = new THREE.InstancedBufferGeometry(); mesh: THREE.Mesh; private n = 0;
  constructor(atlas: THREE.Texture) {
    const g = this.geo; this.buf.setUsage(THREE.DynamicDrawUsage); board(g); for (let i = 0; i < 3; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, fxMat(`${VERT}${CORNER}attribute vec4 a0,a1,a2;varying vec2 vUv;varying vec4 vC;varying float vAdd;
void main(){vec4 mv=viewMatrix*vec4(a0.xyz,1.),cp=projectionMatrix*mv;haze(-mv.z,-mv.z);vFog.y*=veil(cp.xy/cp.w,-mv.z);float id=floor(a2.x+.5),c=cos(a2.z),n=sin(a2.z),sz=a0.w;${SOFT(0.16, 4)}vec2 q=corner(id);vUv=cell(q,id);q.x*=a2.w;mv.xy+=vec2(c*q.x-n*q.y,n*q.x+c*q.y)*sz;float l=length(mv.xyz);mv.xyz*=1.-min(.2,.3/l);vC=vec4(a1.rgb,a1.a*smoothstep(.5,1.8,-mv.z));vAdd=a2.y;gl_Position=vC.a*vFog.y<.004?vec4(2.,2.,2.,1.):projectionMatrix*mv;}`,
      `${FRAG}uniform sampler2D uAtlas;varying vec2 vUv;varying vec4 vC;varying float vAdd;void main(){vec4 t=texture2D(uAtlas,vUv);float a=t.a*vC.a;if(a<.004)discard;float l=t.r;vec3 c=l<.5?vC.rgb*l*2.:mix(vC.rgb,mix(sqrt(vC.rgb),mix(vec3(1.),vec3(1.,.72,.26),sat((vC.r-vC.b*2.)*1.1)*.9),.5),(l-.5)*2.);float add=vAdd;${OUT}}`, {}, { uAtlas: { value: atlas }, uTrim: { value: trimTex() } })); this.mesh.frustumCulled = false; this.mesh.renderOrder = ORDER(36); this.mesh.name = LAYER.foe ? 'fx-foe-sprites' : 'fx-sprites';
  }
  draw(s: Spr, x: number, y: number, z: number, size: number, c: THREE.Color, a = 1, add = 1, rot = 0, aspect = 1) { a *= opacity(G.cx); if (this.n >= SMAX || a <= 0.005) return; const o = this.n++ * SF, d = this.d; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size; d[o + 4] = c.r; d[o + 5] = c.g; d[o + 6] = c.b; d[o + 7] = a; d[o + 8] = s; d[o + 9] = add; d[o + 10] = rot; d[o + 11] = aspect; }
  flush() { if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * SF); this.buf.needsUpdate = true; } this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; this.n = 0; }
  clear() { this.n = 0; this.geo.instanceCount = 0; }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
