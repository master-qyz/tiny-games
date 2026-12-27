/** 物件附带的光点/火焰/烟/光柱：全部公告板共用一个实例化网格（每个父节点 1 次绘制），粒子运动在顶点着色器里按相位循环，无 CPU 开销。 */
import * as THREE from 'three';
import { env, rgb, type V3 } from './core';

/** glow 光晕 star 闪星(上升) smoke 烟 flame 火焰 ember 火星 ring 地面扩散环 beam 竖直光柱 orbit 环绕光点 fall 飘落 disc 地面光斑 halo 地面静止光环 hint 可采提示：走近才现的一闪 */
export const KIND = { glow: 0, star: 1, smoke: 2, flame: 3, ember: 4, ring: 5, beam: 6, orbit: 7, fall: 8, disc: 9, halo: 10, hint: 11 } as const;
export type Kind = keyof typeof KIND;
export interface EmitOpt { p?: V3; size?: number; c: string; a?: number; n?: number; speed?: number; spread?: number; rise?: number; night?: number }
export class Emitter { on = true; vis = true; dirty = true; at = -1; constructor(public kind: Kind, public o: Required<EmitOpt>) {} set(on: boolean) { if (on !== this.on) { this.on = on; this.dirty = true; } } }
export const emitter = (kind: Kind, o: EmitOpt) => new Emitter(kind, { p: [0, 0, 0], size: 0.5, a: 1, n: 1, speed: 0.5, spread: 0.3, rise: 1, night: 0, ...o });

const VS = `
attribute vec4 iA,iB,iC;attribute vec2 iD;uniform float uT,uNight,uWind;varying vec2 vU;varying vec4 vC;varying float vK,vL;
#include <fog_pars_vertex>
void main(){vU=position.xy*2.;vK=iD.x;float k=iD.x,ph=iA.w,life=fract(uT*iB.y+ph);vL=life;vC=iC;vC.a*=mix(1.,smoothstep(.12,.7,uNight),iD.y);
vec3 c=iA.xyz;float sz=iB.x,sp=iB.z,rise=iB.w,a=ph*6.2832*7.;vec2 q=position.xy;float up=0.;
if(k<.5){sz*=.94+.06*sin(uT*2.3+a);}
else if(k<1.5){c+=vec3(sin(a*3.1)*sp,life*rise,cos(a*2.3)*sp)+vec3(sin(uT*1.1+a),0.,cos(uT*.9+a))*.08;vC.a*=sin(life*3.1416);sz*=.55+.45*sin(uT*5.+a);}
else if(k<2.5){c+=vec3(sin(a)*sp*(.4+life)+life*life*rise*.28*uWind,life*rise,cos(a)*sp*(.4+life));sz*=.45+life*1.25;vC.a*=smoothstep(0.,.15,life)*(1.-life);}
else if(k<3.5){c+=vec3(sin(a*2.)*sp,sz*.42,cos(a*3.)*sp);float f=.86+.14*sin(uT*11.+a*5.);q*=vec2(.78,1.18*f);q.x+=(q.y+.5)*.14*sin(uT*6.+a);up=1.;}
else if(k<4.5){c+=vec3(sin(a+uT*1.7)*sp*(.3+life),life*rise,cos(a*1.7+uT*1.3)*sp*(.3+life));vC.a*=1.-life;}
else if(k<5.5){sz*=.15+life;vC.a*=(1.-life)*smoothstep(0.,.1,life);}
else if(k<6.5){up=1.;}
else if(k<7.5){float w=uT*iB.y*6.2832+ph*6.2832;c+=vec3(cos(w)*sp,sin(w*2.+a)*rise*.12,sin(w)*sp);sz*=.8+.2*sin(uT*4.+a);}
else if(k<8.5){c+=vec3(sin(a)*sp+sin(uT*1.2+a)*.18,-life*rise,cos(a*1.7)*sp+cos(uT+a)*.12);vC.a*=smoothstep(0.,.12,life)*smoothstep(1.,.8,life);}
else if(k>10.5){float j=floor(uT*iB.y+ph);a=(ph+j*.37)*43.;c+=vec3(sin(a)*sp,(.5+.5*sin(a*3.7))*rise,cos(a)*sp);float e=smoothstep(0.,.12,life)*smoothstep(.42,.16,life);sz*=.35+.65*e;vC.a*=e;}
vec3 wc=(modelMatrix*vec4(c,1.)).xyz,right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),upv=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
float far=distance(wc,cameraPosition);if(k>10.5)vC.a*=smoothstep(19.,12.,far);
if((k>8.5&&k<10.5)||(k>4.5&&k<5.5))wc+=vec3(q.x,0.,q.y)*sz;
else if(k>5.5&&k<6.5){right=normalize(vec3(right.x,0.,right.z));wc+=right*q.x*sz+vec3(0.,(q.y+.5)*rise,0.);}
else{if(up>.5){upv=vec3(0.,1.,0.);right=normalize(vec3(right.x,0.,right.z));}wc+=(right*q.x+upv*q.y)*sz;}
if(far>150.||vC.a<.004||sz<=0.)wc=vec3(0.,-1e5,0.);
vec4 mvPosition=viewMatrix*vec4(wc,1.);if((k<4.5&&k!=2.)||k>10.5)mvPosition.z+=min(.45,sz*.9);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`;
const FS = `
uniform float uT;varying vec2 vU;varying vec4 vC;varying float vK,vL;
#include <fog_pars_fragment>
void main(){float r=length(vU),a=0.,add=1.;vec3 c=vC.rgb;
if(vK<.5||(vK>6.5&&vK<7.5)||(vK>3.5&&vK<4.5)){float g=max(0.,1.-r);a=g*g*.75+smoothstep(.34,.0,r)*.55;c=mix(c,vec3(1.),smoothstep(.35,0.,r)*.6);}
else if(vK<1.5||vK>10.5){vec2 p=abs(vU);float s=max(0.,1.-(p.x*p.y*26.+r));a=s*s+smoothstep(.3,0.,r);c=mix(c,vec3(1.),smoothstep(.4,0.,r)*.8);}
else if(vK<2.5){float n=sin(vU.x*4.+vL*5.)*sin(vU.y*5.-vL*3.)*.16;a=smoothstep(1.,.25,r+n);add=0.;c*=.82+.25*vU.y;}
else if(vK<3.5){vec2 p=vU;p.y=p.y*.5+.5;float w=.62*sqrt(max(0.,1.-p.y))*smoothstep(-.02,.24,p.y)*(1.+.1*sin(p.y*9.-uT*9.));float d=abs(p.x+sin(p.y*6.-uT*8.)*.09*p.y)/max(w,.001);a=smoothstep(1.,.62,d);c=mix(c,vec3(1.,.93,.62),smoothstep(.75,.1,d)*(1.-p.y*.8));add=.45;}
else if(vK<5.5){add=.55;a=smoothstep(.055,.0,abs(r-.9))*.7+smoothstep(.2,.0,abs(r-.8))*step(r,.9)*.22;}
else if(vK<6.5){add=.35;float y=vU.y*.5+.5,x=abs(vU.x);a=(pow(max(0.,1.-x),2.2)*.75+smoothstep(.16,.0,x)*.6)*pow(1.-y,1.5)*smoothstep(0.,.03,y);}
else if(vK<8.5){a=smoothstep(1.,.5,length(vU*vec2(1.,1.7)+vec2(0.,.25*vU.x*vU.x)));add=.15;}
else if(vK<9.5){add=.55;a=pow(max(0.,1.-r),1.6)*.6;}
else{add=.3;a=smoothstep(.07,.0,abs(r-.9))+smoothstep(.03,.0,abs(r-.74))*.6+smoothstep(.9,.5,r)*0.+max(0.,1.-abs(r-.82)*5.)*.18;float an=atan(vU.y,vU.x)+uT*.35;a*=.55+.45*step(.0,sin(an*9.))*step(r,.8)+.45*step(.8,r);}
a*=vC.a;if(a<.003)discard;
#ifdef USE_FOG
float ff=smoothstep(fogNear,fogFar,vFogDepth);c=mix(c,fogColor*(1.-add),ff);a*=1.-ff*add;
#endif
gl_FragColor=vec4(c*(1.+add*.35),1.);
#include <colorspace_fragment>
gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-add));
}`;
export const spriteMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: env.t, uNight: env.night, uWind: env.wind } });

/** 一个父节点内的全部公告板 */
export class SpriteField {
  mesh: THREE.Mesh; private g!: THREE.InstancedBufferGeometry; private A!: THREE.InstancedBufferAttribute; private B!: THREE.InstancedBufferAttribute; private C!: THREE.InstancedBufferAttribute; private D!: THREE.InstancedBufferAttribute;
  private list: Emitter[] = []; private cap = 0; rebuild = true;
  constructor() { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), spriteMat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; }
  add(e: Emitter) { this.list.push(e); this.rebuild = true; }
  remove(es: Emitter[]) { if (!es.length) return; const s = new Set(es); this.list = this.list.filter(e => !s.has(e)); this.rebuild = true; }
  private grow(n: number) {
    this.g?.dispose(); this.cap = Math.max(64, Math.ceil(n * 1.4)); const g = this.g = new THREE.InstancedBufferGeometry(), at = (k: string, s: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * s), s).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute(k, a); return a; };
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.A = at('iA', 4); this.B = at('iB', 4); this.C = at('iC', 4); this.D = at('iD', 2); this.mesh.geometry = g;
  }
  /** 写回变化的发射器；pos(e) 给出世界（父节点）坐标 */
  flush(pos: (e: Emitter, out: THREE.Vector3) => void) {
    if (this.rebuild) { let n = 0; for (const e of this.list) n += e.o.n; if (n > this.cap) this.grow(n); n = 0; for (const e of this.list) { e.at = n; n += e.o.n; e.dirty = true; } if (this.g) this.g.instanceCount = n; this.mesh.visible = n > 0; this.rebuild = false; }
    let any = false;
    for (const e of this.list) if (e.dirty) {
      e.dirty = false; any = true; const o = e.o, c = rgb(o.c), sz = e.on && e.vis ? o.size : 0; pos(e, tv);
      for (let i = 0; i < o.n; i++) { const k = e.at + i, ph = o.n > 1 ? (i + ((e.at * 0.37) % 1) * 0.5) / o.n : (e.at * 0.379) % 1; this.A.setXYZW(k, tv.x, tv.y, tv.z, ph); this.B.setXYZW(k, sz, o.speed, o.spread, o.rise); this.C.setXYZW(k, c[0], c[1], c[2], o.a); this.D.setXY(k, KIND[e.kind], o.night); }
    }
    if (any) for (const a of [this.A, this.B, this.C, this.D]) a.needsUpdate = true;
  }
  dispose() { this.g?.dispose(); this.mesh.removeFromParent(); }
}
const tv = new THREE.Vector3();
