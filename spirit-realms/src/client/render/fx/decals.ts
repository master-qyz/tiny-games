/**
 * 地面贴花：所有贴花合并为一个动态网格(1 draw call)，顶点投影到地形高度；参数经浮点纹理传入，图案在片元内程序化绘制。
 * 网格按外形裁好：圆的铺成圆盘，扇形预警只铺扇面，方格四角与扇外的空白不再占填充；看不见的(淡没了、被并掉的)在顶点阶段就丢弃。
 * 冲击环是数量最多、面积最大的一类，却只有一圈细边看得见，单独走 Rings，只画那一圈。
 */
import * as THREE from 'three';
import { FRAG, LAYER, ORDER, OUT, U, VERT, VIEW, fxMat, type Col } from './gl';
import { G, opacity, type Cx } from './clarity';
export const DT = {
  shock: 0, circle: 1, cone: 2, line: 3, fire: 4, ice: 5, water: 6, rune: 7, vortex: 8, ink: 9, stars: 10, clock: 11, crack: 12, carpet: 13, scan: 14, scorch: 15, magnet: 16, web: 17, sun: 18, grey: 19, sound: 20, sand: 21, glow: 22, volt: 23, lava: 24, mire: 25, gears: 26, tide: 27, spore: 28, wind: 29,
} as const;
export type DecalType = (typeof DT)[keyof typeof DT];
/** 一枚贴花；修改字段即生效，改位置/尺寸/朝向后置 dirty */
export interface Decal { type: number; x: number; y: number; z: number; hx: number; hz: number; rot: number; c: Col; a: number; k: number; seed: number; foe: number; p1: number; p2: number; dirty: boolean; idx: number; lift: number; cx: Cx; own: { free(d: Decal): void }; born: number; /** 预算给的显隐 0..1 与目标 */ vis: number; want: number; rank: number; /** 危险范围：任何时候都不减 */ hard: boolean }
/** 预警(圆/扇/线) */
export const isWarn = (t: number) => t >= 1 && t <= 3;
/** 新贴花的公共初值 */
const fresh = (type: number, x: number, y: number, z: number, hx: number, hz: number, rot: number, c: Col, idx: number, own: Decal['own']): Decal => ({ type, x, y, z, hx, hz, rot, c, a: 1, k: 0, seed: Math.random() * 40, foe: 0, p1: 0, p2: 0, dirty: true, idx, lift: 0, born: U.uTime.value, cx: G.cx, own, vis: 1, want: 1, rank: 0, hard: isWarn(type) });
/** 贴花占屏量(屏高²)的估计：越平视越扁，越近越大 */
export function decalArea(d: Decal) { const dx = d.x - VIEW.x, dy = VIEW.y - d.y, dz = d.z - VIEW.z, R = Math.max(d.hx, d.hz), D2 = Math.max(1, dx * dx + dy * dy + dz * dz), D = Math.sqrt(D2), A = d.type === 3 ? 4 * d.hx * d.hz : d.type === 2 ? d.p1 * R * R : Math.PI * d.hx * d.hz; return Math.min(1, A * VIEW.f * VIEW.f / D2 * Math.min(1, Math.max(0.08, dy / D))); }
export type HeightFn = (x: number, z: number, y: number) => number;
const TEX = 5;
/** 方格 (u,v) → 贴花面内坐标(-1..1)。与着色器里的 lay 必须一致 */
const lay = (u: number, v: number, d: Decal, N: number, o: [number, number]) => { if (d.type === 3) { o[0] = u; o[1] = v; } else if (d.type === 2) { const r = (v + 1) / 2 / Math.cos(d.p1 / N), a = u * d.p1; o[0] = Math.sin(a) * r; o[1] = Math.cos(a) * r; } else { o[0] = u * Math.sqrt(1 - v * v / 2) * 1.012; o[1] = v * Math.sqrt(1 - u * u / 2) * 1.012; } };
const UV: [number, number] = [0, 0];
export class Decals {
  readonly max: number; private N: number; private vpd: number; private ipd: number; private pos: THREE.BufferAttribute; private geo = new THREE.BufferGeometry(); private tex: THREE.DataTexture; private data: Float32Array; live: Decal[] = []; mesh: THREE.Mesh; private hi = 0;
  constructor(max: number, N: number, private ground: HeightFn) {
    this.max = max; this.N = N; const w = N + 1; this.vpd = w * w; this.ipd = N * N * 6; const P = new Float32Array(max * this.vpd * 3), uv = new Float32Array(max * this.vpd * 3), ix = new Uint32Array(max * this.ipd); let o = 0;
    for (let d = 0; d < max; d++) { for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const q = (d * this.vpd + j * w + i) * 3; uv[q] = i / N * 2 - 1; uv[q + 1] = j / N * 2 - 1; uv[q + 2] = d; } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = d * this.vpd + j * w + i, b = a + 1, c = a + w, e = c + 1; if ((i + j) & 1) { ix[o++] = a; ix[o++] = c; ix[o++] = b; ix[o++] = b; ix[o++] = c; ix[o++] = e; } else { ix[o++] = a; ix[o++] = c; ix[o++] = e; ix[o++] = a; ix[o++] = e; ix[o++] = b; } } }
    this.pos = new THREE.BufferAttribute(P, 3); this.pos.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('position', this.pos); this.geo.setAttribute('auv', new THREE.BufferAttribute(uv, 3)); this.geo.setIndex(new THREE.BufferAttribute(ix, 1)); this.geo.setDrawRange(0, 0);
    this.data = new Float32Array(TEX * max * 4); this.tex = new THREE.DataTexture(this.data, TEX, max, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    this.mesh = new THREE.Mesh(this.geo, fxMat(`${VERT}
attribute vec3 auv;uniform highp sampler2D uData;varying vec2 vP;flat varying vec4 vA,vB,vX;flat varying vec3 vC1,vC2,vC3;uniform vec3 uPal[96];uniform float uGrid;
vec2 lay(vec2 u,int t,float h){if(t==3)return u;if(t==2){float r=(u.y+1.)*.5/cos(h/uGrid),a=u.x*h;return vec2(sin(a),cos(a))*r;}return u*sqrt(1.-u.yx*u.yx*.5)*1.012;}
void main(){int d=int(auv.z+.5);vA=texelFetch(uData,ivec2(0,d),0);if(vA.z<.004){gl_Position=vec4(2.,2.,2.,1.);return;}vB=texelFetch(uData,ivec2(1,d),0);vX=texelFetch(uData,ivec2(2,d),0);int c=int(vB.x+.5)*3;vC1=uPal[c];vC2=uPal[c+1];vC3=uPal[c+2];vP=lay(auv.xy,int(vA.x+.5),vX.x);
 vec4 mv=viewMatrix*vec4(position,1.);float l=length(mv.xyz);haze(l,-mv.z);mv.xyz*=1.-min(.12,(.1+.012*l+vX.z)/l);gl_Position=projectionMatrix*mv;}`, `${FRAG}${GLSL}`, { side: THREE.DoubleSide }, { uData: { value: this.tex }, uGrid: { value: N } }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = ORDER(12); this.mesh.name = LAYER.foe ? 'fx-foe-decals' : 'fx-decals';
  }
  add(type: number, x: number, y: number, z: number, hx: number, hz: number, rot: number, c: Col): Decal {
    if (this.live.length >= this.max) this.evict(); const d = fresh(type, x, y, z, hx, hz, rot, c, this.live.length, this); this.live.push(d); return d;
  }
  /** 满员时让出最不显眼的一枚。预警(1~3)最后才动；刚登记的还没淡入，透明度是 0，不能当成不显眼 */
  private evict() {
    let b = this.live[0], m = 1e9; const t = U.uTime.value; for (const q of this.live) { const v = (isWarn(q.type) ? 100 : q.hard ? 50 : 0) + (q.cx.a * q.vis < 0.02 ? 0 : t - q.born < 0.2 ? 2 : q.a * q.cx.a); if (v < m) { m = v; b = q; } } this.free(b);
  }
  free(d: Decal): void { if ((d.own as unknown) !== this) return d.own.free(d); const i = d.idx; if (i < 0 || this.live[i] !== d) return; const e = this.live.pop()!; if (e !== d) { this.live[i] = e; e.idx = i; const n = this.vpd * 3, a = this.pos.array as Float32Array; a.copyWithin(i * n, this.live.length * n, (this.live.length + 1) * n); this.pos.addUpdateRange(i * n, n); this.pos.needsUpdate = true; } d.idx = -1; }
  private project(d: Decal) {
    const w = this.N + 1, a = this.pos.array as Float32Array, s = Math.sin(d.rot), c = Math.cos(d.rot), g = this.ground; let o = d.idx * this.vpd * 3; const o0 = o;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { lay(i / this.N * 2 - 1, j / this.N * 2 - 1, d, this.N, UV); const u = UV[0] * d.hx, v = UV[1] * d.hz, x = d.x + c * u + s * v, z = d.z - s * u + c * v; a[o++] = x; a[o++] = g(x, z, d.y) + 0.04 + d.lift; a[o++] = z; }
    // 预警的格子比地形粗时，格心处隆起的地面会把它戳穿：按凸出量把四角抬高。只对预警做，别的贴花犯不上多采一遍地形
    if (isWarn(d.type) && Math.max(d.hx, d.hz) * 2 / this.N > 0.6) for (let j = 0; j < this.N; j++) for (let i = 0; i < this.N; i++) {
      const k = o0 + (j * w + i) * 3, k1 = k + 3, k2 = k + w * 3, k3 = k2 + 3, e = g((a[k] + a[k3]) / 2, (a[k + 2] + a[k3 + 2]) / 2, d.y) + 0.05 + d.lift - Math.min(a[k + 1] + a[k3 + 1], a[k1 + 1] + a[k2 + 1]) / 2; if (e > 0.02 && e < 1.2) { a[k + 1] += e; a[k1 + 1] += e; a[k2 + 1] += e; a[k3 + 1] += e; }
    }
    this.pos.addUpdateRange(o0, this.vpd * 3); this.pos.needsUpdate = true; d.dirty = false;
  }
  flush() {
    const n = this.live.length, D = this.data; for (let i = 0; i < n; i++) { const d = this.live[i]; if (d.dirty) this.project(d); const o = i * TEX * 4; D[o] = d.type; D[o + 1] = d.k; D[o + 2] = d.a * (d.foe || isWarn(d.type) ? d.cx.a : opacity(d.cx)) * d.vis; D[o + 3] = d.seed; D[o + 4] = d.c.i; D[o + 5] = d.foe; D[o + 6] = d.hx; D[o + 7] = d.hz; D[o + 8] = d.p1; D[o + 9] = d.p2; D[o + 10] = d.lift + Math.min(0.2, Math.max(d.hx, d.hz) * 0.02); }
    if (this.pos.updateRanges.length > 60) { this.pos.clearUpdateRanges(); this.pos.addUpdateRange(0, this.pos.array.length); } if (n || this.hi) this.tex.needsUpdate = true; this.hi = n; this.geo.setDrawRange(0, n * this.ipd); this.mesh.visible = n > 0;
  }
  clear() { this.live.length = 0; this.geo.setDrawRange(0, 0); }
  dispose() { this.geo.dispose(); this.tex.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
/** vA=(type,k,alpha,seed) vB=(pal,foe,hx,hz) vX=(p1,p2,lift) */
const GLSL = `
varying vec2 vP;flat varying vec4 vA,vB,vX;flat varying vec3 vC1,vC2,vC3;
mat2 rt(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float ln(float d,float w){return 1.-smoothstep(w*.5,w,abs(d));}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,e=b-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.));}
float tri(vec2 p,float r){float k=1.7320508;p.x=abs(p.x);vec2 n=vec2(.8660254,.5);return max(dot(p,n),-p.y)-r;}
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
void main(){
 int ty=int(vA.x+.5);float k=vA.y,sd=vA.w,T=uTime,S=vB.z,foe=vB.y;vec2 p=vP,q=p*S;float r=length(p),an=atan(p.x,p.y);vec3 c=vC1;float a=0.,add=.6;float px=fwidth(r)+.0001,lw=max(.045/S,px*1.2);
 if(ty!=3&&r>1.)discard;
 if(ty==1||ty==2||ty==3){ // 预警：圆 / 扇 / 线
  float m=1.,d=r,ed;
  if(ty==1){ed=ln(r-.965,.05+lw);}
  else if(ty==2){float h=vX.x,da=(h-abs(an))*r;m=smoothstep(0.,.012,da);ed=max(ln(r-.97,.05+lw),1.-smoothstep(0.,.05+lw,da))*m;}
  else{d=p.y*.5+.5;vec2 e=vec2((1.-abs(p.x))*vB.z,(1.-abs(p.y))*vB.w);ed=1.-smoothstep(.05,.13,min(e.x,e.y));}
  float fill=step(d,k)*m,front=(1.-smoothstep(0.,.06,k-d))*fill;float hatch;
  if(ty==3){float v=(p.y*vB.w+abs(p.x)*vB.z*.8)*.9-T*2.4;hatch=smoothstep(.35,.5,abs(fract(v)-.5)*1.4);}else hatch=smoothstep(.55,.7,abs(fract((q.x+q.y)*.45-T*.35)-.5)*2.);
  float hot=smoothstep(.82,1.,k);float pu=.5+.5*sin(T*mix(7.,22.,k));
  a=m*(.13+hatch*.07)+fill*(.2+.12*hatch)+front*.5+ed*(.75+.25*pu)+hot*m*.22*pu;c=mix(vC1,vC2,sat(ed*.45+front*.6+hot*pu*.4));add=.25+.3*hot;
 }else if(ty==4||ty==24){ // 火海 / 熔岩
  vec4 n=nz(q*.16+vec2(sd,-T*.05)),n2=nz(q*.27+vec2(-T*.09,sd+T*.12));float ed=r+(n.r-.5)*.42;float m=1.-smoothstep(.8,.97,ed);
  if(ty==4){float f=sat(n2.r*1.5-.35+(1.-r)*.25);float h=smoothstep(.45,1.,f);c=mix(vC3*.55,vC1,smoothstep(.12,.4,f));c=mix(c,mix(vC1,vC2,.8),h);a=m*(.55+.4*h);add=smoothstep(.2,.6,f)*.75;float rim=smoothstep(.62,.85,ed)*m;c=mix(c,vC2,rim*.5);}
  else{vec4 v=nz(q*.11+sd+.02*vec2(sin(T*.6),cos(T*.5)));float cr=1.-smoothstep(.05,.42,v.a);float gl=.65+.35*sin(T*2.+n.r*9.);c=mix(vC3*(.5+n.g*.5),mix(vC1,vC2,cr*.7),smoothstep(.1,.7,cr)*gl);a=m*.92;add=cr*.45;float rim=smoothstep(.7,.9,ed)*m;c=mix(c,vC1,rim*.7);}
 }else if(ty==5){ // 冰霜
  vec4 n=nz(q*.1+sd);float ed=r+(n.b-.4)*.24;float m=1.-smoothstep(.86,.93,ed);float cr=1.-smoothstep(.0,.16,n.a);vec4 n2=nz(q*.31+sd);float fr=smoothstep(.45,.93,ed);float sp=step(.93,h1(floor(q*7.)))*(.5+.5*sin(T*3.+h1(floor(q*7.))*40.));
  c=mix(mix(vC1,vC3,.25+.35*n.r),vec3(1.),sat(cr*.55+fr*.75*n2.r+n2.g*.18));a=m*(.42+cr*.35+fr*.38);c+=sp*.7;a+=sp*m*.5;add=.12+sp*.6;
 }else if(ty==6||ty==27){ // 水洼 / 潮汐
  float w=0.;for(int i=0;i<3;i++){float f=fract(T*.42+float(i)/3.+sd);w+=ln(r-f*.96,.05)*(1.-f);}
  float ca=1.-smoothstep(.0,.3,nz(q*.13+vec2(T*.03,sd-T*.02)).a);float ca2=1.-smoothstep(0.,.3,nz(q*.17-vec2(T*.04,-sd)).a);float m=1.-smoothstep(.88,1.,r+(nz(q*.12+sd).r-.5)*.12);float fo=smoothstep(.8,.97,r)*m;
  if(ty==27){float R=.5+.45*sin(T*1.6);float fr=ln(r-R,.12);w+=fr*1.2*nz(vec2(an*1.3,r*2.-T*.4)).r*2.;}
  c=mix(mix(vC3,vC1,.65),vC2,sat(ca*ca2*1.6+w+fo*.6));a=m*(.42+.25*ca*ca2+w*.45+fo*.35);add=.18+w*.2;
 }else if(ty==7){ // 符阵
  vec2 u=rt(T*.35*(vX.y==0.?1.:vX.y))*p,v=rt(-T*.22)*p;float l=ln(r-.95,lw*1.6)+ln(r-.8,lw)*.8+ln(r-.875,.004)*0.;
  float tk=step(.82,r)*step(r,.93);float ua=atan(u.x,u.y);float gly=h1(vec2(floor(ua*5.0925),3.+floor(sd)));float cell=fract(ua*5.0925)-.5;float gd=ln(cell-(gly-.5)*.3,.12)+ln((r-.875)*9.-(gly-.5)*.5,.16)*step(abs(cell),.28);l+=tk*gd*.85;
  if(vX.x<.5){l+=ln(tri(v,.38),lw)*.9+ln(tri(vec2(v.x,-v.y),.38),lw)*.9;l+=ln(r-.37,lw)*.7;}
  else if(vX.x<1.5){vec2 w=abs(v);float sq=max(w.x,w.y);vec2 w2=abs(rt(.7854)*v);l+=ln(sq-.54,lw)*.85+ln(max(w2.x,w2.y)-.54,lw)*.85+ln(r-.32,lw)*.8;}
  else{float pet=abs(fract(atan(v.x,v.y)/TAU*6.)-.5)*2.;float fl=.38+.36*sqrt(1.-pet*pet);l+=ln(r-fl,lw*1.3)*.9+ln(r-.24,lw)*.9;}
  float core=exp(-r*r*7.)*.35;float sweep=.7+.3*sin(ua*2.-T*4.);a=(l*sweep*.95+core+.09*(1.-smoothstep(.9,.96,r)))*smoothstep(0.,.02,1.-r);c=mix(vC1,vC2,sat(l*.55));add=.72;
  if(k<1.)a*=1.-smoothstep(k-.06,k,r)*step(k,.999);
 }else if(ty==8){ // 旋涡
  float dir=vX.y==0.?1.:vX.y;float sp=an*2.+log(r+.04)*5.+T*dir*4.5;float n=nz(vec2(sp*.159*1.,log(r+.05)*.35+sd+T*.18)).g;float arm=.5+.5*sin(sp*2.);float m=1.-smoothstep(.75,1.,r);
  float hole=1.-smoothstep(.05,.34,r);c=mix(vC3,vC1,sat(arm*.7+n*.6));c=mix(c,vC2,sat(arm*n*1.5-.2));c=mix(c,vC3*.3,hole);a=m*(.34+arm*.4+n*.25)+hole*.6;add=.3*(1.-hole);
 }else if(ty==9||ty==28){ // 墨渍 / 孢云地衣
  vec4 n=nz(q*.12+sd+vec2(T*.008,0.));vec4 n2=nz(q*.3-T*.02);float ed=r+(n.r-.5)*.75+(n2.b-.4)*.12;float m=1.-smoothstep(.72,.78,ed);float rim=smoothstep(.62,.76,ed)*m;
  if(ty==9){c=mix(vC3*.45,vC3,n2.r);float sh=smoothstep(.62,.78,nz(q*.18+vec2(T*.05,T*.03)).r);c=mix(c,vC1,sh*.55+rim*.45);a=m*.86;add=0.;}
  else{float sp=smoothstep(.32,.05,n2.b);c=mix(vC3,vC1,n.r*.7+rim*.4);c=mix(c,vC2,sp*(.6+.4*sin(T*2.+n.g*20.)));a=m*(.5+sp*.4);add=sp*.5;}
 }else if(ty==10){ // 星图
  vec2 u=rt(T*.08)*p;float m=1.-smoothstep(.96,1.,r);vec2 g=u*S*1.5+20.,ig=floor(g);float st=0.;for(int i=0;i<4;i++){vec2 o=vec2(float(i&1),float(i>>1)),e=floor(g-.5)+o;vec2 h=vec2(h1(e+sd),h1(e+sd+7.));float d=length(g-e-h);st+=smoothstep(.16*h.x+.04,0.,d)*(.5+.5*sin(T*2.5+h.y*30.));}
  float l=ln(r-.97,lw*1.5)+ln(r-.66,lw*.8)*.6+ln(r-.33,lw*.8)*.5;float cl=0.;for(int i=0;i<6;i++){float f=float(i);vec2 A=vec2(sin(f*2.4+sd),cos(f*2.4+sd))*(.25+.6*h1(vec2(f,sd))),B=vec2(sin(f*2.4+2.4+sd),cos(f*2.4+2.4+sd))*(.25+.6*h1(vec2(f+1.,sd)));cl+=ln(seg(u,A,B),lw*.8)*.4;float d=length(u-A);cl+=smoothstep(.05,0.,d)*1.2;}
  float neb=nz(u*.35+sd).r;c=mix(vC3*.5,vC1*.7,neb*neb);float L=sat(st+l+cl);c=mix(c,mix(vC2,vec3(1.),st*.5),L);a=m*(.5+neb*.12)+L*.6*m;add=L*.6;
 }else if(ty==11||ty==19){ // 时计 / 时停
  float m=1.-smoothstep(.97,1.,r);float l=ln(r-.96,lw*1.8)+ln(r-.8,lw)*.7+ln(r-.2,lw);float t12=abs(fract(an/TAU*12.+.5)-.5)/12.*TAU*r,t60=abs(fract(an/TAU*60.+.5)-.5)/60.*TAU*r;float tk=step(.83,r)*step(r,.93)*(1.-smoothstep(.01,.02+lw,t12))+step(.89,r)*step(r,.93)*(1.-smoothstep(.003,.006+lw*.5,t60))*.6;
  float ha=vX.x;vec2 hd=vec2(sin(ha),cos(ha)),md=vec2(sin(ha*12.),cos(ha*12.));float hh=1.-smoothstep(.02,.035+lw*.5,seg(p,vec2(0.),hd*.45));float mm=1.-smoothstep(.012,.024+lw*.5,seg(p,-md*.1,md*.74));float L=sat(l+tk+hh+mm);
  if(ty==11){c=mix(vC1,vC2,L);a=(L*.9+.1+.12*exp(-r*r*4.))*m;add=.7;}else{float n=nz(q*.06).r;c=mix(mix(vC3,vC1,.45+n*.3),vC2,L);a=m*(.52+L*.4);add=0.;}
 }else if(ty==12){ // 地裂
  vec2 u=vec2(an/TAU*3.,r*.42);vec4 n=nz(q*.085+sd);float w=mix(.2,.03,r)*sat(k*3.+.3);float cr=1.-smoothstep(w*.4,w,n.a);float ray=pow(1.-abs(fract(an/TAU*7.+sd+(nz(vec2(r*.5,sd)).r-.5)*.9)-.5)*2.,9.*(r+.35));float m=1.-smoothstep(.35,1.,r+(n.r-.5)*.4);
  float L=sat(max(cr*.8,ray*1.1))*m;float hot=vX.x*(1.-k);c=mix(vC3*.32,mix(vC1,vC2,.4),L*hot);float du=m*.3*(1.-k);a=(L*.9+du)*(1.-smoothstep(.65,1.,k));c=mix(c,vC1*.7,(1.-L)*.7);add=L*hot*.7;
 }else if(ty==13){ // 花叶地毯
  float m=1.-smoothstep(.8,1.,r);vec2 g=q*1.35+sd;float L=0.;vec3 lc=vC1;for(int i=0;i<4;i++){vec2 o=vec2(float(i&1),float(i>>1)),e=floor(g-.5)+o;float h=h1(e),h2=h1(e+9.);vec2 d=rt(h*6.28+sin(T+h*9.)*.15)*(g-e-vec2(h,h2));float s=smoothstep(.06,0.,length(d*vec2(1.,2.1))-.27)*step(.3,h2);if(s>L){L=s;lc=mix(vC1,vC2,h*.9)*(.75+.5*step(0.,d.y));}}
  float gr=nz(q*.12+sd).r;c=mix(mix(vC3,vC1,.4+gr*.4),lc,L);a=m*(.26+.2*gr+L*.62);add=.08;float rim=ln(r-.95,lw*2.);a+=rim*.4;c=mix(c,vC2,rim);
 }else if(ty==14){ // 扫描
  float R=k,w=.22;float b=smoothstep(R-w,R,r)*step(r,R);float g=max(1.-smoothstep(.02,.05,abs(fract(q.x*.5)-.5)),1.-smoothstep(.02,.05,abs(fract(q.y*.5)-.5)));float e=ln(r-R,.012+lw);a=(b*.2+g*b*.3+e*.85)*mix(1.,.6,sat((S-6.)/10.))*pow(1.-k,.4);c=mix(vC1,vC2,sat(e+g*b));add=.75;
 }else if(ty==15){ // 焦痕
  vec4 n=nz(q*.15+sd);float m=1.-smoothstep(.3,.98,r+(n.r-.5)*.6);float em=smoothstep(.62,.8,n.g)*(1.-k)*vX.x;c=mix(vC3*.18,vC1,em);a=m*(.62*(1.-smoothstep(.5,1.,k))+em*.4);add=em*.8;
 }else if(ty==16){ // 磁力线
  float dir=vX.y==0.?1.:vX.y;float ray=ln((fract(an/TAU*20.)-.5)*r,.035+lw*.6);float d=fract(r*2.6+T*1.5*dir+h1(vec2(floor(an/TAU*20.),floor(sd))));float m=smoothstep(.06,.2,r)*(1.-smoothstep(.85,1.,r));float dash=smoothstep(.2,.9,d);float l=ln(r-.97,lw*1.5)+ln(r-.5,lw)*.5;a=m*ray*dash*.85+l*.7+exp(-r*r*14.)*.5;c=mix(vC1,vC2,dash*ray);add=.65;
 }else if(ty==17){ // 蛛网
  float sg=an/TAU*10.,f=abs(fract(sg)-.5)*2.;float l=ln((1.-f)*r*.31,lw*1.2);float rr=r*(1.+.13*(1.-f*f));for(int i=1;i<6;i++)l+=ln(rr-float(i)*.19,lw)*.8;a=sat(l)*.75*(1.-smoothstep(.93,1.,r))+.06;c=mix(vC1,vC2,.6);add=.3;
 }else if(ty==18){ // 日轮
  float ra=pow(abs(sin(an*6.+T*.25)),5.)*(.6+.4*sin(an*3.-T*.7));float m=pow(1.-r,1.1);float l=ln(r-.3,.05+lw)+ln(r-.95,lw*1.4)*.7;float pet=ln(r-(.42+.16*abs(cos(an*6.+T*.25))),.03+lw);a=ra*m*.75+exp(-r*r*9.)*.6+l*.7+pet*.6;c=mix(vC1,vC2,sat(exp(-r*r*5.)+l+pet));add=.78;
 }else if(ty==20){ // 声纹
  float w=0.;for(int i=0;i<4;i++){float f=fract(T*.55+float(i)*.25);float R=f*.97+.016*sin(an*9.+T*3.+float(i)*2.);w+=(ln(r-R,.018+lw)+ln(r-R+.03,.006+lw)*.6)*(1.-f)*smoothstep(0.,.1,f);}a=w*.95+.05;c=mix(vC1,vC2,sat(w));add=.7;
 }else if(ty==21){ // 流沙
  float sp=an+log(r+.06)*2.6*vX.x+T*1.3*vX.x;vec4 n=nz(q*.14+sd);float rg=.5+.5*sin(sp*6.+n.r*5.+r*S*1.6);float m=1.-smoothstep(.78,1.,r+(n.r-.5)*.3);float hole=(1.-smoothstep(.0,.4,r))*vX.x;c=mix(vC3,vC1,.45+rg*.55);c=mix(c,vC2,pow(rg,4.)*.5);c=mix(c,vC3*.35,hole*.85);a=m*(.72+rg*.16);add=0.;
 }else if(ty==22){ // 地面光
  a=pow(1.-r,2.)*.8;add=.95;c=mix(vC1,vC2,pow(1.-r,3.)*.5);
 }else if(ty==23){ // 雷场
  vec2 u=q*.1+sd;float t=floor(T*11.);vec4 n=nz(u+vec2(h1(vec2(t,1.)),h1(vec2(t,2.)))*.03);float cr=1.-smoothstep(.0,.13,n.a);float fl=step(.45,nz(u*.6+t*.137).r);float m=1.-smoothstep(.85,1.,r);float l=ln(r-.95,lw*1.8);a=m*(cr*fl*.95+.13)+l*.7;c=mix(vC1,vec3(1.),cr*fl*.7);add=.7;
 }else if(ty==25){ // 泥沼
  vec4 n=nz(q*.11+sd),n2=nz(q*.09+vec2(T*.015,-T*.01));float ed=r+(n.r-.5)*.4;float m=1.-smoothstep(.84,.94,ed);float bb=smoothstep(.2,.1,abs(n2.b-.2))*smoothstep(.55,.7,n2.r);c=mix(vC3*.6,vC1*.7,n2.r*.8+n.g*.2);c=mix(c,vC2,bb*.35);float rim=smoothstep(.72,.9,ed)*m;c=mix(c,vC3*.35,rim*.6);a=m*.84;add=0.;
 }else if(ty==26){ // 齿轮盘
  float l=0.;for(int i=0;i<4;i++){float f=float(i);vec2 o=i==0?vec2(0.):vec2(sin(f*2.094),cos(f*2.094))*.6;float R=i==0?.34:.24,N=i==0?14.:10.;vec2 u=rt((i==0?1.:-1.4)*T*.8+f)*(p-o);float rr=length(u),t=atan(u.x,u.y);float rad=R+.045*smoothstep(-.3,.3,sin(t*N));l+=ln(rr-rad,lw*1.4)+ln(rr-R*.55,lw)*.7+(1.-smoothstep(R*.12,R*.16,rr))*.8+ln(abs(fract(t/TAU*6.)-.5)*rr,lw*1.4)*step(rr,R*.55)*.7;}l+=ln(r-.96,lw*1.6);a=sat(l)*.85+.08;c=mix(vC1,vC2,sat(l)*.5);add=.62;
 }else if(ty==29){ // 风痕
  float sp=an+log(r+.08)*1.6+T*3.;float n=nz(vec2(sp/TAU*2.,r*.7+sd)).g;float st=smoothstep(.45,.95,n);float m=smoothstep(.1,.35,r)*(1.-smoothstep(.8,1.,r));a=m*(st*.55+.05)+ln(r-.95,lw*1.3)*.4*st;c=mix(vC1,vC2,st);add=.6;
 }
 // 敌方：红色描边
 if(ty>3)a*=mix(1.,.6,sat((S-4.5)/7.));
 if(foe>.5&&ty>3){float e=ln(r-.955,.05+lw*1.5)*.9;c=mix(c,vec3(1.,.1,.05),sat(e)*.9);a=max(a,e*.95);add=mix(add,.35,e);}
 a=sat(a)*vA.z;if(a<.004)discard;${OUT}}`;

/**
 * 冲击环：一圈向外扩张的细边。每枚只画当前半径附近的一条环带(起手很小时才连中心一起画)，填充量约为整块贴花的四分之一。
 * 地形高度在登记时沿 SP 个方向各取 4 点存进纹理，顶点着色器按当前半径插值，之后每帧不再碰地形。
 */
const SP = 16, SEG = 48, RF = 12;
export class Rings {
  live: Decal[] = []; mesh: THREE.Mesh; private d: Float32Array; private h: Float32Array; private tex: THREE.DataTexture; private buf: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry(); private slots: number[] = []; private up = false;
  constructor(readonly max: number, private ground: HeightFn) {
    const P = new Float32Array((SEG + 1) * 4 * 3), ix: number[] = []; let o = 0; for (let i = 0; i <= SEG; i++) for (let j = 0; j < 4; j++) { P[o++] = i / SEG; P[o++] = j / 3; P[o++] = 0; } for (let i = 0; i < SEG; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j; ix.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
    this.d = new Float32Array(max * RF); this.h = new Float32Array(max * SP * 4); for (let i = max; i--;) this.slots.push(i); this.tex = new THREE.DataTexture(this.h, SP, max, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    this.buf = new THREE.InstancedInterleavedBuffer(this.d, RF, 1); this.buf.setUsage(THREE.DynamicDrawUsage); const g = this.geo; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(ix); for (let i = 0; i < 3; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = 0;
    // a0=(x,中心高,z,半径) a1=(色,进度,不透明度,种子) a2=(敌,行号,抬高,像素宽)
    this.mesh = new THREE.Mesh(g, fxMat(`${VERT}
attribute vec4 a0,a1,a2;uniform highp sampler2D uH;uniform vec3 uPal[96];varying vec2 vP;flat varying vec4 vA;flat varying vec3 vR;flat varying vec3 vC1,vC2;
float hat(int s,float r){vec4 h=texelFetch(uH,ivec2(s%${SP},int(a2.y+.5)),0);float q=r*4.;return q<1.?mix(a0.y,h.x,q):q<2.?mix(h.x,h.y,q-1.):q<3.?mix(h.y,h.z,q-2.):mix(h.z,h.w,min(1.,q-3.));}
void main(){float k=a1.y,S=a0.w;if(a1.z<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
 float R=.12+.88*(1.-pow(1.-k,2.6)),w=mix(.34,.1,k)*mix(1.,.42,clamp((S-3.)/6.,0.,1.)),lw=max(.045/S,a2.w);vR=vec3(R,w,.045/S);vA=vec4(k,a1.z,a1.w,a2.x);int c=int(a1.x+.5)*3;vC1=uPal[c];vC2=uPal[c+1];
 float r0=k<.22?0.:max(0.,R-w-lw),r1=min(1.,R+.05+lw*1.5)*1.003,r=mix(r0,r1,position.y),an=position.x*6.2831853,s=position.x*${SP}.,f=fract(s);int i=int(s);vec2 d=vec2(sin(an),cos(an));vP=d*r;
 vec4 mv=viewMatrix*vec4(a0.x+d.x*r*S,mix(hat(i,r),hat(i+1,r),f),a0.z+d.y*r*S,1.);float l=length(mv.xyz);haze(l,-mv.z);mv.xyz*=1.-min(.12,(.1+.012*l+a2.z)/l);gl_Position=projectionMatrix*mv;}`, `${FRAG}
varying vec2 vP;flat varying vec4 vA;flat varying vec3 vR;flat varying vec3 vC1,vC2;
float ln(float d,float w){return 1.-smoothstep(w*.5,w,abs(d));}
void main(){float r=length(vP);if(r>1.)discard;float k=vA.x,R=vR.x,w=vR.y,lw=max(vR.z,fwidth(r)*1.2),n=nz(vec2(atan(vP.x,vP.y)*.6+vA.z,r*.8-uTime*.6)).g;float b=smoothstep(R-w,R-.01,r)*(1.-smoothstep(R,R+.035,r)),e=ln(r-R+.015,.03+lw),f=smoothstep(R,0.,r)*.16*(1.-k)*(1.-smoothstep(.12,.22,k));
 float a=(b*(.45+.7*n)+e*.9+f)*pow(1.-k,.75),add=.5;vec3 c=mix(vC1,vC2,sat(e*.8+b*n*.3));if(vA.w>.5){float g=ln(r-R,.05+lw*1.5)*(1.-k);c=mix(c,vec3(1.,.1,.05),sat(g)*.9);a=max(a,g*.95);add=mix(add,.35,g);}
 a=sat(a)*vA.y;if(a<.004)discard;${OUT}}`, {}, { uH: { value: this.tex } })); this.mesh.frustumCulled = false; this.mesh.renderOrder = ORDER(12); this.mesh.name = LAYER.foe ? 'fx-foe-rings' : 'fx-rings';
  }
  /** 满员时挤掉最旧的一枚 */
  add(x: number, y: number, z: number, R: number, c: Col): Decal {
    if (this.live.length >= this.max) this.free(this.live[0]); const row = this.slots.pop()!, d = fresh(0, x, y, z, R, R, 0, c, row, this), g = this.ground, H = this.h; let o = row * SP * 4; d.y = g(x, z, y) + 0.04;
    for (let i = 0; i < SP; i++) { const a = i / SP * Math.PI * 2, s = Math.sin(a), q = Math.cos(a); for (let j = 1; j < 5; j++) { const r = j / 4 * R; H[o++] = g(x + s * r, z + q * r, y) + 0.04; } } this.up = true; this.live.push(d); return d;
  }
  free(d: Decal): void { const i = this.live.indexOf(d); if (i < 0) return; this.live.splice(i, 1); this.slots.push(d.idx); d.idx = -1; }
  flush() {
    const n = this.live.length, D = this.d, px = 1.2 / Math.max(200, U.uRes.value.y); for (let i = 0; i < n; i++) { const d = this.live[i], o = i * RF; D[o] = d.x; D[o + 1] = d.y; D[o + 2] = d.z; D[o + 3] = d.hx; D[o + 4] = d.c.i; D[o + 5] = d.k; D[o + 6] = d.a * (d.foe || isWarn(d.type) ? d.cx.a : opacity(d.cx)) * d.vis; D[o + 7] = d.seed; D[o + 8] = d.foe; D[o + 9] = d.idx; D[o + 10] = d.lift + Math.min(0.2, d.hx * 0.02); D[o + 11] = px * Math.hypot(d.x - VIEW.x, d.y - VIEW.y, d.z - VIEW.z) / (VIEW.f * d.hx * 0.35); }
    if (n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * RF); this.buf.needsUpdate = true; } if (this.up) { this.tex.needsUpdate = true; this.up = false; } this.geo.instanceCount = n; this.mesh.visible = n > 0;
  }
  clear() { while (this.live.length) this.free(this.live[0]); this.geo.instanceCount = 0; }
  dispose() { this.geo.dispose(); this.tex.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
