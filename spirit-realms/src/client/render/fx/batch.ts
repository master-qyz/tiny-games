/** 立即模式实例批次：每帧由各效果重新写入，无需管理实例生命周期。Shapes=实体造型 Shells=半透明体积 Slashes=刀光弧。 */
import * as THREE from 'three';
import { FRAG, FRAGF, LAYER, ORDER, OUT, OUTF, OUTS, VERT, VIEW, fxMat, PAL_N, type Col } from './gl';
import { G, opacity } from './clarity';
import { shapeGeo, type XShape } from './shapes';

/** 当前朝向基（右/上/前），由 aim* 设置后供后续 draw 使用 */
export const B = { rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, fx: 0, fy: 0, fz: 1 };
/** 朝 d 方向；roll 绕前轴，spin 绕自身上轴 */
export function aimDir(dx: number, dy: number, dz: number, roll = 0, spin = 0) {
  let l = Math.hypot(dx, dy, dz); if (l < 1e-6) { dz = 1; l = 1; dx = dy = 0; } const fx = dx / l, fy = dy / l, fz = dz / l; let rx = fz, rz = -fx, n = Math.hypot(rx, rz); if (n < 1e-3) { rx = 1; rz = 0; n = 1; } rx /= n; rz /= n; const ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx;
  const c = Math.cos(roll), s = Math.sin(roll); let ax = rx * c + ux * s, ay = uy * s, az = rz * c + uz * s; const bx = ux * c - rx * s, by = uy * c, bz = uz * c - rz * s; let gx = fx, gy = fy, gz = fz;
  if (spin) { const p = Math.cos(spin), q = Math.sin(spin), tx = gx * p + ax * q, ty = gy * p + ay * q, tz = gz * p + az * q; ax = ax * p - gx * q; ay = ay * p - gy * q; az = az * p - gz * q; gx = tx; gy = ty; gz = tz; }
  B.rx = ax; B.ry = ay; B.rz = az; B.ux = bx; B.uy = by; B.uz = bz; B.fx = gx; B.fy = gy; B.fz = gz;
}
/** 直立：yaw 朝向，lean 向前倾倒，side 侧倾 */
export function aimUp(yaw: number, lean = 0, side = 0) {
  const s = Math.sin(yaw), c = Math.cos(yaw), cl = Math.cos(lean), sl = Math.sin(lean); let rx = c, ry = 0, rz = -s, ux = s * sl, uy = cl, uz = c * sl; const fx = s * cl, fy = -sl, fz = c * cl;
  if (side) { const p = Math.cos(side), q = Math.sin(side), tx = rx * p + ux * q, ty = ry * p + uy * q, tz = rz * p + uz * q; ux = ux * p - rx * q; uy = uy * p - ry * q; uz = uz * p - rz * q; rx = tx; ry = ty; rz = tz; }
  B.rx = rx; B.ry = ry; B.rz = rz; B.ux = ux; B.uy = uy; B.uz = uz; B.fx = fx; B.fy = fy; B.fz = fz;
}
/** 竖轴对准 d（光柱、锥、喷流沿任意方向） */
export function aimAxis(dx: number, dy: number, dz: number, roll = 0) { aimDir(dx, dy, dz, roll); const ux = B.ux, uy = B.uy, uz = B.uz; B.ux = B.fx; B.uy = B.fy; B.uz = B.fz; B.fx = -ux; B.fy = -uy; B.fz = -uz; }
/** 盘状造型(钟/月/币/星)竖立朝向 yaw 方向，spin 为盘面自转 */
export function aimFace(yaw: number, spin = 0) { const x = Math.sin(yaw), z = Math.cos(yaw), c = Math.cos(spin), s = Math.sin(spin); B.ux = x; B.uy = 0; B.uz = z; B.fx = -z * s; B.fy = c; B.fz = x * s; B.rx = -z * c; B.ry = -s; B.rz = x * c; }
const F = 20;
class Batch {
  data: Float32Array; buf: THREE.InstancedInterleavedBuffer; geo: THREE.InstancedBufferGeometry; mesh: THREE.Mesh; n = 0; private cap: number;
  constructor(base: THREE.BufferGeometry, mat: THREE.Material, cap: number, order: number, private max = 512) {
    this.cap = cap; this.data = new Float32Array(cap * F); this.buf = new THREE.InstancedInterleavedBuffer(this.data, F, 1); this.geo = new THREE.InstancedBufferGeometry(); this.geo.index = base.index; for (const k in base.attributes) this.geo.setAttribute(k, base.attributes[k]); this.bind(); this.geo.instanceCount = 0; this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
  }
  private bind() { this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 5; i++) this.geo.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); }
  private grow() { this.cap = Math.min(this.max, this.cap * 2); const d = new Float32Array(this.cap * F); d.set(this.data); this.data = d; this.buf = new THREE.InstancedInterleavedBuffer(d, F, 1); this.bind(); }
  push(x: number, y: number, z: number, sx: number, sy: number, sz: number, a0: number, a1: number, a2: number, a3: number, b0: number, b1: number, b2: number, b3: number) {
    if (this.n >= this.cap) { if (this.cap >= this.max) return; this.grow(); } const o = this.n++ * F, d = this.data;
    d[o] = B.rx * sx; d[o + 1] = B.ux * sy; d[o + 2] = B.fx * sz; d[o + 3] = x; d[o + 4] = B.ry * sx; d[o + 5] = B.uy * sy; d[o + 6] = B.fy * sz; d[o + 7] = y; d[o + 8] = B.rz * sx; d[o + 9] = B.uz * sy; d[o + 10] = B.fz * sz; d[o + 11] = z; d[o + 12] = a0; d[o + 13] = a1; d[o + 14] = a2; d[o + 15] = a3; d[o + 16] = b0; d[o + 17] = b1; d[o + 18] = b2; d[o + 19] = b3;
  }
  flush() { const n = this.n; if (n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * F); this.buf.needsUpdate = true; } this.geo.instanceCount = n; this.mesh.visible = n > 0; this.n = 0; }
  dispose() { this.geo.dispose(); }
}
const INST = `attribute vec4 i0,i1,i2,i3,i4;vec3 wp(vec3 p){vec4 q=vec4(p,1.);return vec3(dot(i0,q),dot(i1,q),dot(i2,q));}vec3 wn(vec3 n){return normalize(vec3(dot(i0.xyz,n),dot(i1.xyz,n),dot(i2.xyz,n)));}`;

/** 实体造型：调色板着色 + 半兰伯特 + 菲涅尔描边（敌方红边） */
export class Shapes {
  private map = new Map<XShape, Batch>(); private order = ORDER(14); private pre = LAYER.foe ? 'fx-foe-' : 'fx-'; private mat = fxMat(`${VERT}${INST}
attribute vec4 aC;attribute float aW;varying vec3 vN,vC;flat varying vec4 vI;flat varying vec3 vS;flat varying vec3 vJ;varying vec3 vV;uniform vec3 uPal[${PAL_N * 3}];
void main(){vec3 p=position;p.y+=sin(uTime*15.+i3.w*7.)*aW*.55;vec3 w=wp(p);vec4 mv=viewMatrix*vec4(w,1.);vN=wn(normal);vV=cameraPosition-w;haze(-mv.z,-mv.z);int c=int(i3.x+.5)*3;float m=aC.w;vC=m<.5?uPal[c]:m<1.5?uPal[c+1]:m<2.5?uPal[c+2]:m<3.5?mix(uPal[c+1],vec3(1.),.75):aC.rgb;vI=i3;vI.z=m>2.5&&m<3.5?1.:m>4.5?.95:i3.z;vJ=i4.xyz;vS=uPal[c+1];gl_Position=projectionMatrix*mv;}`,
  `${FRAGF}varying vec3 vN,vC,vV;flat varying vec4 vI;flat varying vec3 vS;flat varying vec3 vJ;
void main(){vec3 n=normalize(vN),v=normalize(vV);if(dot(n,v)<0.)n=-n;float l=.6+.55*max(0.,dot(n,uSun))+.16*n.y;vec3 lit=vC*l*mix(.55,1.,uDay);float gl=vI.z;vec3 c=mix(lit,vC*(.86+.2*l),gl);float fr=pow(1.-abs(dot(n,v)),2.6);c=mix(c,vS,sat(fr*(.35+.45*gl)));c=mix(c,vec3(1.,.12,.06),vJ.x*sat(fr*1.5));c=mix(c,vec3(1.),vJ.z);float a=vI.y,add=vJ.y;if(add>0.)a*=mix(1.,.35+fr*1.2,add);a=sat(a);if(a<.01)discard;${OUTF}}`, { depthWrite: true });
  /** 先建一批空的：材质进了场景，揭幕前的预编译才编得到它 */
  constructor(private root: THREE.Object3D) { this.get('orb'); }
  private get(s: XShape) { let b = this.map.get(s); if (!b) { b = new Batch(shapeGeo(s), this.mat, 16, this.order, 400); b.mesh.name = this.pre + s; this.map.set(s, b); this.root.add(b.mesh); } return b; }
  /** 用当前基绘制。glow 自发光 ghost>0 为半透明灵体(加色) foe 敌方红边 white 泛白 */
  draw(s: XShape, x: number, y: number, z: number, k: number, c: Col, a = 1, glow = 0.4, foe = 0, ghost = 0, white = 0, seed = 0, sy = k, sz = k) { a *= opacity(G.cx); if (a <= 0.01 || k <= 0) return; this.get(s).push(x, y, z, k, sy, sz, c.i, a, glow, seed, foe, ghost, white, 0); }
  flush() { for (const b of this.map.values()) b.flush(); }
  clear() { for (const b of this.map.values()) { b.n = 0; b.flush(); } }
  dispose() { for (const b of this.map.values()) { b.dispose(); this.root.remove(b.mesh); } this.map.clear(); this.mat.dispose(); }
}
/** 体积壳样式 */
export const SH = { bubble: 0, pillar: 1, funnel: 2, shock: 3, hex: 4, portal: 5, void: 6, curtain: 7, slit: 8, fire: 9, grey: 10, flamewall: 11, mirror: 12, water: 13, aurora: 14, cone: 15 } as const;
type SG = 'sph' | 'dome' | 'cyl' | 'quad'; type SB = SG | 'wide';
/**
 * 半透明体积。封闭的球、罩、细高的柱只画一面：原来正反两面各画一遍，屏幕上同一块地方叠两层；现在顶点里算出视线穿出去的那一侧还在不在壳上(two)，
 * 在就按两层的结果一次画完。又宽又矮的环墙前后两面在屏幕上本来就不重叠，仍画双面('wide')。
 * 镜头进到壳里时把实例左右镜像，绕序反转，画出来的就是内壁。
 */
export class Shells {
  private map: Record<SB, Batch>; private mats: THREE.ShaderMaterial[]; private bases: THREE.BufferGeometry[];
  constructor(root: THREE.Object3D) {
    const mk = (side: THREE.Side) => fxMat(`${VERT}${INST}
varying float vTwo;varying vec2 vU;varying vec3 vN,vV;flat varying vec4 vI,vJ;flat varying vec3 vC1,vC2,vC3;uniform vec3 uPal[${PAL_N * 3}];
void main(){vec3 p=position;vU=uv;int st=int(i3.z+.5),ci=int(i3.x+.5)*3;vC1=uPal[ci];vC2=uPal[ci+1];vC3=uPal[ci+2];float T=uTime;
 if(st==2){float y=p.y,r=mix(i4.z,1.,pow(y,1.25));float w=sin(T*3.+y*5.+i4.x)*.12*y;p.xz=p.xz*r+vec2(w,cos(T*2.6+y*4.+i4.x)*.12*y);}
 else if(st==15){p.xz*=p.y;}
 vec3 w=wp(p);vec4 mv=viewMatrix*vec4(w,1.);vN=wn(normal);vV=cameraPosition-w;haze(-mv.z,-mv.z);vI=i3;vJ=i4;gl_Position=projectionMatrix*mv;
 vTwo=0.;if(i4.w>.5){vec3 X=vec3(i0.x,i1.x,i2.x),Y=vec3(i0.y,i1.y,i2.y),Z=vec3(i0.z,i1.z,i2.z),o=cameraPosition-vec3(i0.w,i1.w,i2.w),l=p-vec3(dot(o,X)/dot(X,X),dot(o,Y)/dot(Y,Y),dot(o,Z)/dot(Z,Z));
  if(i4.w<1.5)vTwo=1.;else if(i4.w<2.5)vTwo=smoothstep(-.03,.06,p.y-2.*dot(p,l)/dot(l,l)*l.y);else{float e=p.y-2.*dot(p.xz,l.xz)/max(dot(l.xz,l.xz),1e-4)*l.y;vTwo=smoothstep(-.04,.02,e)*(1.-smoothstep(.98,1.04,e));}}}`, `${FRAGF}
varying float vTwo;varying vec2 vU;varying vec3 vN,vV;flat varying vec4 vI,vJ;flat varying vec3 vC1,vC2,vC3;
#define C1 vC1
#define C2 vC2
#define C3 vC3
void main(){vec3 n=normalize(vN),v=normalize(vV);float nv=abs(dot(n,v)),fr=1.-nv;int st=int(vI.z+.5);vec3 c=C1;float k=vI.w,sd=vJ.x,foe=vJ.y,p1=vJ.z,T=uTime,a=0.,add=.7;vec2 u=vU;
 if(st==0){float f=pow(fr,2.4);vec3 h=normalize(uSun+v);float sp=pow(max(0.,dot(n,h)),48.);float ir=nz(u*vec2(1.,.7)+T*.05+sd).r;c=mix(C1,C2,f+sp);c+=.18*cos(vec3(0.,2.1,4.2)+ir*9.+f*4.)*f;a=.07+f*.8+sp+smoothstep(.75,.9,ir)*.12;add=.55;}
 else if(st==1){float s=nz(vec2(u.x*2.+sd,u.y*.35-T*.9)).g;float y=u.y;a=pow(1.-y,1.5)*(.25+.95*s)*(.25+.75*nv);a+=smoothstep(.1,0.,y)*.5;c=mix(C1,C2,s*.7+.3*(1.-y));add=.88;}
 else if(st==2){float y=u.y;float s=nz(vec2(u.x*1.+y*1.1-T*1.35,y*.55-T*.1+sd)).g,s2=nz(vec2(u.x*2.-T*2.1+y*2.,y*1.2+sd)).r;float b=smoothstep(.25,.85,s*.75+s2*.45);a=(.12+.85*b)*smoothstep(0.,.06,y)*(1.-smoothstep(.72,1.,y))*(.45+.55*nv);c=mix(mix(C3,C1,.35+b*.65),C2,smoothstep(.6,1.,b));add=.28;}
 else if(st==3){float f=pow(fr,3.);float s=nz(u*vec2(3.,1.5)+sd-T*.15).g;a=(f*1.1+s*.12*f+.03)*pow(1.-k,1.2);c=mix(C1,C2,f);add=.85;}
 else if(st==4){float f=pow(fr,2.2);vec2 h=vec2(u.x*22.,u.y*11.);h.x+=mod(floor(h.y),2.)*.5;vec2 g=abs(fract(h)-.5);float ed=smoothstep(.36,.48,max(g.x,g.y));float pu=.5+.5*sin(T*2.-u.y*9.+sd);a=f*.75+ed*(.1+.22*pu)*(.35+fr)+.035;c=mix(C1,C2,ed*.6+f*.4);add=.65;}
 else if(st==5){vec2 p=u*2.-1.;float r=length(p);if(r>1.)discard;float an=atan(p.y,p.x);float sp=nz(vec2(an/6.2832*2.+r*1.3-T*.35,r*.8-T*.25+sd)).g;float ed=smoothstep(.62,.95,r)*(1.-smoothstep(.95,1.,r+(sp-.5)*.12));c=mix(C3*.4,C1,sat(sp*r*1.7));c=mix(c,C2,ed);a=(.82*(1.-smoothstep(.86,1.,r+(sp-.5)*.1))+ed*.6);add=ed*.7;}
 else if(st==6){float f=pow(fr,1.6);float s=nz(u*vec2(2.,1.)+T*.12+sd).g;c=mix(C3*.25,mix(C1,C2,f),smoothstep(.35,1.,f+s*.25));a=.9;add=f*.45;}
 else if(st==7||st==14){float y=u.y;float s=nz(vec2(u.x*(st==14?1.:3.)+T*.06+sd,y*.3-T*.25)).g;a=pow(1.-y,2.)*(.2+.8*s)*(.5+.5*fr);c=mix(C1,C2,s);if(st==14){c=mix(c,C3*2.+.2,y*.6);a*=1.5;}a+=smoothstep(.06,0.,y)*.35;add=.85;}
 else if(st==8){vec2 p=u*2.-1.;float w=(1.-p.y*p.y)*(1.+.25*(nz(vec2(p.y*.6+T*.4,sd)).r-.5));float d=abs(p.x)/max(w,.02);if(d>1.)discard;float s=nz(vec2(p.x*.7,p.y*.5-T*.6+sd)).g;float ed=smoothstep(.45,1.,d);c=mix(C3*.25,mix(C1,C2,ed),smoothstep(.25,.8,ed+s*.4));a=(1.-smoothstep(.9,1.,d))*(.9);add=ed*.6;}
 else if(st==9){vec4 q=nz(u*vec2(2.,1.)+vec2(sd,-T*.35-k*.4));float s=q.r*.6+q.g*.5;float e=s-k*1.25+.2;if(e<0.)discard;float h=sat(e*2.2)*(1.-k*.55);c=mix(C3*.6,C1,smoothstep(.05,.4,h));c=mix(c,C2,smoothstep(.35,.75,h));c=mix(c,vec3(1.),smoothstep(.75,1.1,h+nv*.2));a=sat(e*5.)*(.35+.65*nv)*(1.-k*k);add=smoothstep(.1,.5,h)*.7;}
 else if(st==10){float f=pow(fr,2.);float s=nz(u*vec2(4.,2.)+sd).r;float l=smoothstep(.47,.5,abs(fract(u.x*12.)-.5))+smoothstep(.47,.5,abs(fract(u.y*8.)-.5));c=mix(C1,C2,f+l*.4);a=.16+f*.5+l*.1+s*.04;add=0.;}
 else if(st==11){float y=u.y;float s=nz(vec2(u.x*3.+sd,y*.7-T*1.1)).r,s2=nz(vec2(u.x*5.-sd,y*1.1-T*1.6)).r;float f=s*.7+s2*.55-y*1.05+.05;if(f<0.02)discard;c=mix(C3,C1,smoothstep(0.,.25,f));c=mix(c,C2,smoothstep(.2,.5,f));a=smoothstep(.0,.16,f)*.85;add=smoothstep(.1,.4,f)*.6;}
 else if(st==12){float f=pow(fr,2.);float b=smoothstep(.42,.5,abs(fract(u.x*7.+u.y*2.)-.5))+smoothstep(.44,.5,abs(fract(u.y*6.-u.x*3.)-.5));float gl=smoothstep(.85,1.,sin(u.x*9.+u.y*7.-T*3.));c=mix(C1,vec3(1.),gl*.7+b*.3);a=f*.6+b*.16+gl*.45+.06;add=.6;}
 else if(st==13){float s=nz(u*vec2(3.,1.5)-vec2(T*.1,T*.3)).r;float f=pow(fr,1.6);float fo=smoothstep(.62,.72,s);c=mix(mix(C3,C1,.7),C2,f*.7+fo*.6);a=(.4+f*.45+fo*.3)*(1.-k);add=.2;}
 else if(st==15){float y=u.y;float s=nz(vec2(u.x*3.+sd,y*.8-T*1.4)).g;a=(1.-y)*(.2+.9*s)*smoothstep(0.,.08,y);c=mix(C1,C2,s);add=.8;}
 if(foe>.5){float e=pow(fr,3.);c=mix(c,vec3(1.,.12,.06),e*.75);a=max(a,e*.5*vI.y);}
 a=sat(a)*vI.y;if(a<.004)discard;float two=vTwo;${OUTS}}`, { side }); const mat = mk(THREE.FrontSide), both = mk(THREE.DoubleSide); this.mats = [mat, both];
    const s = new THREE.SphereGeometry(1, 28, 16), d = new THREE.SphereGeometry(1, 28, 9, 0, Math.PI * 2, 0, Math.PI / 2), c = new THREE.CylinderGeometry(1, 1, 1, 32, 8, true).translate(0, 0.5, 0), q = new THREE.PlaneGeometry(2, 2); this.bases = [s, d, c, q];
    this.map = { sph: new Batch(s, mat, 16, ORDER(26), 200), dome: new Batch(d, mat, 8, ORDER(26), 100), cyl: new Batch(c, mat, 16, ORDER(26), 200), wide: new Batch(c, both, 8, ORDER(26), 100), quad: new Batch(q, both, 8, ORDER(27), 100) }; for (const k in this.map) { const b = this.map[k as SB]; b.mesh.name = (LAYER.foe ? 'fx-foe-shell-' : 'fx-shell-') + k; root.add(b.mesh); }
  }
  /** 本帧铺了多少屏(屏高²)，超出预算的效果由 Kit 逐渐收掉 */
  draw(g: SG, style: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, c: Col, a: number, k = 0, seed = 0, foe = 0, p1 = 0) {
    a *= opacity(G.cx); if (a <= 0.01) return; const e = G.ef, dx = x - VIEW.x, dy = y - VIEW.y, dz = z - VIEW.z, R = Math.max(sx, sz), H = Math.abs(sy), D2 = dx * dx + dy * dy + dz * dz;
    if (e) { const f = VIEW.f * VIEW.f / Math.max(1, D2); e.sa += Math.min(1.4, (g === 'cyl' ? 2 * R * H : g === 'quad' ? 4 * R * H : 3 * R * Math.max(R * 0.5, H)) * f); if (e.sv <= 0.01) return; a *= e.sv; }
    let b: SB = g, two = 0; if (g !== 'quad') { const l = B, cx = -(dx * l.rx + dy * l.ry + dz * l.rz) / sx, cy = -(dx * l.ux + dy * l.uy + dz * l.uz) / sy, cz = -(dx * l.fx + dy * l.fy + dz * l.fz) / sz, rl = style === SH.funnel ? p1 + (1 - p1) * Math.max(0, cy) ** 1.25 : style === SH.cone ? Math.max(0, cy) : 1, q = cx * cx + cz * cz, near = rl + 0.25 / R; if (sy < 0) sx = -sx; if (g === 'cyl' && H < R * 1.3) b = 'wide'; else if (g === 'cyl' ? q < near * near && cy > -0.1 && cy < 1.1 : q + cy * cy < near * near && (g === 'sph' || cy > -0.1)) sx = -sx; else two = g === 'sph' ? 1 : g === 'dome' ? 2 : 3; }
    this.map[b].push(x, y, z, sx, sy, sz, c.i, a, style, k, seed, foe, p1, two);
  }
  flush() { for (const k in this.map) this.map[k as SB].flush(); }
  clear() { for (const k in this.map) { this.map[k as SB].n = 0; this.map[k as SB].flush(); } }
  dispose() { for (const k in this.map) { const b = this.map[k as SB]; b.mesh.removeFromParent(); b.dispose(); } for (const b of this.bases) b.dispose(); for (const m of this.mats) m.dispose(); }
}
/** 刀光：单位弧带，顶点着色器按角度/内外径展开，进度 k 控制挥扫与消散。style 与元素序一致 */
export class Slashes {
  private b: Batch; private mat: THREE.ShaderMaterial; private base: THREE.BufferGeometry;
  constructor(root: THREE.Object3D) {
    const g = new THREE.PlaneGeometry(1, 1, 40, 3).translate(0.5, 0.5, 0); this.base = g;
    this.mat = fxMat(`${VERT}${INST}
varying vec2 vU;flat varying vec4 vI,vJ;flat varying float vR;flat varying vec3 vC1,vC2,vC3;uniform vec3 uPal[${PAL_N * 3}];
void main(){int ci=int(i3.x+.5)*3;vC1=uPal[ci];vC2=uPal[ci+1];vC3=uPal[ci+2];float u=position.x,v=position.y,an=(u-.5)*i3.z,R=mix(i4.z,1.,v);vec3 p=vec3(sin(an)*R,(v-.5)*.05,cos(an)*R);vU=vec2(u,v);vI=i3;vJ=i4;vR=length(i0.xyz);vec3 w=wp(p);vec4 mv=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mv;haze(-mv.z,-mv.z);vFog.y*=veil(gl_Position.xy/gl_Position.w,-mv.z);}`, `${FRAG}
varying vec2 vU;flat varying vec4 vI,vJ;flat varying float vR;flat varying vec3 vC1,vC2,vC3;
#define C1 vC1
#define C2 vC2
#define C3 vC3
void main(){float k=vI.w,u=vU.x,v=vU.y,foe=vJ.y,sd=vJ.w,T=uTime;int st=int(vJ.x+.5);
 float hd=1.-pow(1.-sat(k/.42),3.),tl=pow(sat((k-.16)/.84),1.5)*1.25;float L=vI.z*vR;
 vec4 n=nz(vec2(u*L*.09-k*.25+sd,v*.55+sd)),n2=nz(vec2(u*L*.2+sd,v*.9-k*.5));
 float full=step(6.,vI.z);float uh=sat(u/max(hd,.01));float tp=mix(pow(sat(sin(3.1416*(pow(uh,1.5)*.95+.01))),.62),1.,full*.75);float vi=1.-tp;float jag=st==3?(n2.g-.4)*.35:st==0?(n2.r-.5)*.3:st==2?(floor(n.b*6.)/6.-.4)*.22:0.;float d=(v+jag*(1.-v)-vi)/max(1.-vi,.02);if(d<0.||u>hd)discard;
 float al=smoothstep(tl-.18,tl+.22,u);float body=pow(sat(d),1.7);float core=smoothstep(.8,.93,d)*(1.-smoothstep(.985,1.,d)*.6);float s=mix(n.g,n2.r,.35);
 vec3 c;float a,add=.7;
 if(st==0){float e=body*.9+s*.55-.38-k*.35;c=mix(C3,C1,smoothstep(0.,.3,e));c=mix(c,C2,smoothstep(.2,.6,e));a=smoothstep(0.,.18,e)*.95;add=smoothstep(.05,.4,e)*.75;}
 else if(st==1){float w=smoothstep(.45,.62,s);c=mix(mix(C3,C1,.65+.35*body),C2,w*.7);a=body*(.8+.2*w)+core*.3;add=.2;}
 else if(st==2){float f=floor(n.b*5.)/5.;c=mix(C1,C2,f+.1);a=body*(.62+f*.4);add=.3;}
 else if(st==3){float z=smoothstep(.12,0.,abs(n.a-.12)*.8);float fl=.65+.35*step(.4,fract(T*17.+u*3.));c=mix(C1,C2,z);a=(body*.45+z*body*1.1)*fl;add=.85;}
 else if(st==4){float w=smoothstep(.5,.85,n.g);c=mix(C1,C2,w);a=body*(.38+w*.7);add=.6;}
 else if(st==5){float w=smoothstep(.4,.7,s);c=mix(C1,C2,w*.6);a=body*(.5+w*.4);add=.35;}
 else if(st==6){float w=smoothstep(.35,.75,n2.r);c=mix(mix(C3,C1,.6),C2,w*.65);a=body*(.55+.45*w);add=.12;}
 else if(st==7){float w=smoothstep(.3,.8,s);c=mix(C3*.6,C1,w*.75+pow(d,6.));a=body*(.8+.2*w);add=.1+.4*pow(sat(d),5.);}
 else{float w=smoothstep(.5,.9,n.g);c=mix(C1,C2,w+body*.3);a=body*(.45+w*.6);add=.75;}
 c=mix(c,st==7?C2:vec3(1.),core*.92);a=a+core*.85;add=mix(add,.55,core);if(foe>.5){float e=smoothstep(.72,.98,d);c=mix(c,vec3(1.,.14,.08),e*.8);a+=e*.2;}
 a*=al*smoothstep(0.,.05,u)*(1.-smoothstep(.7,1.,k));a=sat(a)*vI.y;if(a<.004)discard;${OUT}}`);
    this.b = new Batch(g, this.mat, 16, ORDER(28), 160); this.b.mesh.name = LAYER.foe ? 'fx-foe-slash' : 'fx-slash'; root.add(this.b.mesh);
  }
  /** 用当前基绘制：弧心在原点、弧面为(右,前)平面。R 半径 inner 内径比 ang 弧角 k 进度；dir=-1 反向挥 */
  draw(x: number, y: number, z: number, R: number, inner: number, ang: number, c: Col, style: number, a: number, k: number, seed: number, foe = 0, dir = 1) { this.b.push(x, y, z, R * dir, R, R, c.i, a * opacity(G.cx), ang, k, style, foe, inner, seed); }
  flush() { this.b.flush(); } clear() { this.b.n = 0; this.b.flush(); }
  dispose() { this.b.mesh.removeFromParent(); this.b.dispose(); this.base.dispose(); this.mat.dispose(); }
}
