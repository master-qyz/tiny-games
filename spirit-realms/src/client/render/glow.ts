/**
 * 外发光：灵甲、光刃这些“用光做的东西”外面那一圈宽而柔的光晕，三档画质都有，白天草地上也看得见。
 * 做法：主画面之前，把正在发光的人身上的灵体用只出光的材质(光料)画进一张小画布，一人占一格；画布自带多级缩小图，再合一遍成宽窄几层叠起来的柔光；
 * 主画面里用两层对着镜头的四边形贴回来：后层的深度取人物中轴的竖直面，身体挡住身前的部分，光只从轮廓外溢出来，脚下贴着地面走；前层只有很窄的一圈，叠在最前面，亮线才有晕。
 * 让一件东西发光：用 beamMat 起一份光料，beamMesh 照着原网格另挂一个只在小画布里露面的替身；它的主人(人物)有一盏 Lamp，每帧 set(亮度)，亮度为 0 就退出，没有灯亮着时整条流程不走。
 * 亮不亮、多亮由光料自己的 uE 决定，Lamp 的亮度只管要不要占一格、轮廓受光与地光。
 */
import * as THREE from 'three';
import { env } from './models/props/core';

/** 发光专用图层：主镜头看不见，只有小画布的镜头看得见 */
export const GLOW = 9;
/** 一格装下以人为中心多大一块：半边长(米) */
const SPAN = 1.95;
/** 格子：第一格大，其余四格边长减半，全图宽是大格的两倍。三档画质同一个大小(光本来就是糊的，加细看不出来)；边长须是 2 的幂，各级缩小图才对得齐、格与格不串色 */
export const SEATS = 5;
const CELL = 256;
/** 各格在画布上的位置(以大格边长计)：左下角与边长 */
const PLACE = [[0, 0, 1], [1, 0, 0.5], [1.5, 0, 0.5], [1, 0.5, 0.5], [1.5, 0.5, 0.5]];

/** 光料：同一像素上取最亮的一层，不越叠越白 */
export function beamMat<M extends THREE.Material>(m: M): M {
  Object.assign(m, { transparent: true, depthWrite: false, colorWrite: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false, fog: false, premultipliedAlpha: false }); return m;
}
/** 照着原网格挂一个替身：同一份几何与骨骼，只在小画布里露面 */
export function beamMesh(src: THREE.Mesh, mat: THREE.Material): THREE.Mesh {
  const s = src as THREE.SkinnedMesh, m = s.isSkinnedMesh ? new THREE.SkinnedMesh(src.geometry, mat) : new THREE.Mesh(src.geometry, mat); if (s.isSkinnedMesh) (m as THREE.SkinnedMesh).bind(s.skeleton, s.bindMatrix); m.layers.set(GLOW); m.frustumCulled = false; m.name = 'beam'; return m;
}
/** 任意颜色提成光的颜色：一个分量顶满，浑浊的提纯，太淡的也压出颜色来 */
export const beamColor = (hex: string | THREE.Color, sat = 0.92): THREE.Color => { const c = new THREE.Color(hex as string), m = Math.max(c.r, c.g, c.b, 1e-4), k = Math.min(4, Math.max(1, sat / Math.max(1e-3, 1 - Math.min(c.r, c.g, c.b) / m))), f = (v: number) => Math.max(0.02, 1 - (1 - v / m) * k); return c.setRGB(f(c.r), f(c.g), f(c.b), THREE.LinearSRGBColorSpace); };

const lamps = new Set<Lamp>();
/** 一个发光的人。root 是人物根节点(脚底)，mid 给出身体中心那根骨头，body 是遮光的身体网格(在小画布里只写深度) */
export class Lamp {
  /** 亮度：0 熄灭 */ k = 0; /** 占着第几格，-1 没排上(远、出画、人多)：该改用便宜的几何外晕 */ seat = -1; /** 脚下那片地光几成(腾空、骑乘时为 0) */ pool = 1; /** 光晕比平常宽几成：变身展开那一瞬 */ wide = 0; /** 这一帧实际放宽几成(人在屏幕上小的，再宽一些) */ halo = 0; color = new THREE.Color();
  private shade: THREE.Mesh | null = null; private of: THREE.Mesh | null = null;
  constructor(readonly root: THREE.Object3D, readonly mid: () => THREE.Object3D, readonly body: () => { mesh: THREE.Mesh; /** 遮光用的几何：远景那档就够 */ geo: THREE.BufferGeometry } | null, /** 头、手、脚的骨头：后层的光要退到它们全都让开的地方，弯腰、张腿、扭身时也不会盖住半截身子 */ readonly limbs: () => THREE.Object3D[] = () => []) {}
  /** 从中轴往镜头反方向，身子最远伸出去多少米(H=朝镜头的水平方向) */
  reach(at: THREE.Vector3, H: THREE.Vector3) { let d = 0; for (const b of this.limbs()) { const e = b.matrixWorld.elements; d = Math.max(d, (at.x - e[12]) * H.x + (at.z - e[14]) * H.z); } return Math.min(1.1, d + 0.13); }
  set(k: number) { this.k = k > 0.01 ? k : 0; if (this.k) lamps.add(this); else if (lamps.delete(this)) this.seat = -1; }
  /** 身体的替身：换了衣装、骨架就跟着换 */
  veil() {
    const b = this.body(), m = b?.mesh ?? null; if (m !== this.of) { this.shade?.removeFromParent(); this.shade = null; this.of = m; if (m) { this.shade = beamMesh(m, SHADE); this.shade.renderOrder = -1; m.parent?.add(this.shade); } }
    if (b && this.shade) this.shade.geometry = b.geo;
  }
  dispose() { this.set(0); this.shade?.removeFromParent(); this.shade = this.of = null; }
}
/** 聚成一团的光：一个小球，只在小画布里露面。颜色与大小由外面每帧给 */
const BALL = new THREE.SphereGeometry(1, 12, 8);
export const coreLight = () => { const m = new THREE.Mesh(BALL, beamMat(new THREE.MeshBasicMaterial())); m.layers.set(GLOW); m.frustumCulled = false; m.position.set(0, 0.08, 0.17); m.name = 'core-light'; m.visible = false; return m; };
export const SHADE = new THREE.MeshBasicMaterial({ colorWrite: false, toneMapped: false, fog: false });

/** 一盏灯这一帧的取景：画面上的中心与半边长(-1..1)、中心的纵深；出画、贴脸、太远返回 null */
export interface View { x: number; y: number; w: number; h: number; z: number }
/** 多远以外不收：那时人只有四十来像素高，便宜的几何外晕就够 */
const FAR = 32, V = new THREE.Vector3();
export function frameOf(at: THREE.Vector3, cam: THREE.Camera, /** 光晕放宽时多装进来一些 */ wide = 0): View | null {
  const e = cam.projectionMatrix.elements, p = V.copy(at).applyMatrix4(cam.matrixWorldInverse), z = -p.z; if (z < 0.55 || z > FAR) return null;
  const S = SPAN * (1 + 0.32 * wide), d = Math.max(0.5, z - 0.35), v = { x: (e[0] * p.x - e[8] * z) / z, y: (e[5] * p.y - e[9] * z) / z, w: S / d * e[0], h: S / d * e[5], z }; return Math.abs(v.x) - v.w > 1 || Math.abs(v.y) - v.h > 1 ? null : v;
}
/** 排座：画面上越大、越亮的越靠前。坐着的略占便宜，免得两人来回换格子 */
export function seating<L extends { k: number; seat: number }>(list: { l: L; v: View }[]): { l: L; v: View }[] { const s = (x: { l: L; v: View }) => x.v.h * (0.4 + Math.min(1, x.l.k)) * (x.l.seat >= 0 ? 1.15 : 1); return list.sort((a, b) => s(b) - s(a)).slice(0, SEATS); }

/** 金光在光料里的颜色 */
export const BEAM_GOLD = 'vec3( .92, .4, .03 )';
/** 正画进线性的浮点画布(高画质后期)：同样的不透明度在线性空间里叠出来更亮更灰，各处照它折一下，三档才一致 */
export const HDR_GLSL = 'bool linOut(){ return linearToOutputTexel( vec4( .25, .25, .25, 1. ) ).r < .3; }\n';
const BS = /* glsl */`
/** 三次样条取样：缩小图放大看不见格子。lod 第几级，o 这一格的左下角与边长，z 图的大小 */
vec4 bs( sampler2D t, vec2 uv, vec4 o, vec2 z, float lod ){
  vec2 px = exp2( lod ) / z, q = uv / px - .5, f = fract( q ), c = floor( q ) + .5, f2 = f * f, f3 = f2 * f, w0 = ( 1. - 3. * f + 3. * f2 - f3 ) / 6., w1 = ( 4. - 6. * f2 + 3. * f3 ) / 6., w3 = f3 / 6., w2 = 1. - w0 - w1 - w3, a = w0 + w1, b = w2 + w3;
  vec2 lo = o.xy + px * .5, hi = o.xy + o.zw - px * .5, A = clamp( ( c + w1 / a - 1. ) * px, lo, hi ), B = clamp( ( c + w3 / b + 1. ) * px, lo, hi );
  return ( textureLod( t, A, lod ) * a.x + textureLod( t, vec2( B.x, A.y ), lod ) * b.x ) * a.y + ( textureLod( t, vec2( A.x, B.y ), lod ) * a.x + textureLod( t, B, lod ) * b.x ) * b.y;
}`;
const ATTR = 'attribute vec2 aQ; attribute vec4 aT, aN, aC, aP, aK;';
/** 合光：由细到粗四级叠成一条拖得很长的衰减。开方存，暗处不断层；a 存最窄的那一级，给前层用 */
const MIX_V = `${ATTR} varying vec2 vU; varying vec4 vT; varying vec2 vL; void main(){ vec2 q = vec2( aQ.x, aQ.y / 4. ); vT = aT; vL = vec2( log2( aT.w ), aK.w ); vU = aT.xy + q * aT.zw; gl_Position = vec4( vU * 2. - 1., 0., 1. ); }`;
const MIX_F = `varying vec2 vU; varying vec4 vT; /* 这一格的缩小图差几级、光晕放宽几成 */ varying vec2 vL; uniform sampler2D uTex; uniform vec2 uSize; ${BS}
/** 第几级：xyz 本色的光，w 金光有多强 */
vec4 g( float l ){ vec4 s = bs( uTex, vU, vT, uSize, max( 0., l + vL.x ) ); return vec4( max( vec3( 0. ), s.rgb - s.a * ${BEAM_GOLD} ), s.a ); }
void main(){ vec2 e = min( vU - vT.xy, vT.xy + vT.zw - vU ) / vT.zw; float b = smoothstep( .004, .07 + .13 * vL.y, min( e.x, e.y ) );   // 四边收到零：伸出格子的刃尖不留一道齐边
  // 本色拖得长，金光收得窄；金光浓的地方本色让开，两种光不叠成黄绿
  vec4 n = g( 1. ), p = g( 2. ), q = g( 3. ), r = g( 4. ); vec3 c = n.rgb * .16 + p.rgb * .36 + q.rgb * .8 + r.rgb * ( 1.3 + .4 * vL.y ); if( vL.y > .01 ) c += g( 5. ).rgb * 1.5 * vL.y;
  float d = n.w * .22 + p.w * .5 + q.w * .62 + r.w * .16; c *= 1. - .92 * smoothstep( .04, .3, d ); c += d * ${BEAM_GOLD}; vec3 m = n.rgb + n.w * ${BEAM_GOLD}; gl_FragColor = sqrt( clamp( vec4( c * .5, max( m.r, max( m.g, m.b ) ) ) * b, 0., 1. ) ); }`;
/** 贴回主画面。行：0 底边 1 鞋尖外十几厘米 2 鞋尖前 3 与地面相接处 4 顶边。接地线以上是立在人身后的竖直面；以下贴着地面，出了鞋尖就抬到草尖上面，草丛挡不出一道齐边 */
const QUAD_V = `${ATTR} uniform vec3 uH; uniform float uShift; varying vec2 vU; varying vec4 vT, vP, vC; varying vec3 vR, vK; varying vec3 vQ;
float gy( vec3 p, float lo ){ vec4 g = projectionMatrix * viewMatrix * vec4( p, 1. ); return g.w > .05 ? g.y / g.w : lo; }
void main(){
  mat4 P = projectionMatrix; /* 前层提到人前面，后层退到四肢后面 */ vec3 C = aC.xyz + uH * ( uShift > 0. ? uShift * min( 1., aP.w * .16 ) : -aP.z ), E = cameraPosition; float foot = aC.w + .03, lo = aN.y - aN.w, hi = aN.y + aN.w, r = aQ.y;
  float y = r > 3.5 ? hi : r < .5 ? lo : clamp( gy( vec3( C.x, foot, C.z ) + uH * ( r > 2.5 ? 0. : ( uShift > 0. ? .27 : .27 + aP.z ) + ( r > 1.5 ? 0. : .16 ) ), lo ), lo, hi ); if( r < 2.5 ) y = min( y, clamp( gy( vec3( C.x, foot, C.z ), lo ), lo, hi ) );
  vec2 n = vec2( aN.x + ( aQ.x * 2. - 1. ) * aN.z, y ); vec3 d = vec3( ( n.x + P[2][0] ) / P[0][0], ( n.y + P[2][1] ) / P[1][1], -1. ) * mat3( viewMatrix );
  float zc = -( viewMatrix * vec4( aC.xyz, 1. ) ).z, t = dot( C - E, uH ) / min( -1e-3, dot( d, uH ) );
  if( r < 2.5 ){ float h = foot + ( r > 1.5 ? 0. : .62 ); t = d.y < -1e-3 && E.y > h + .1 ? min( t, ( h - E.y ) / d.y ) : t - .5; }
  t = max( .14, clamp( t, zc - 1.9, zc + 1.6 ) ); gl_Position = vec4( n, ( P[3][2] - P[2][2] * t ) / t, 1. );
  vU = aT.xy + ( ( n - aN.xy ) / aN.zw * .5 + .5 ) * aT.zw; vT = aT; vP = aP; vR = d; vC = aC; vK = aK.rgb; vQ = vec3( n, r < 2.5 ? 1. : mix( 1., clamp( ( E.y + d.y * t - foot ) / .5, 0., 4. ), smoothstep( .3, .55, aP.z ) ) ); }`;
const QUAD_F = (front: boolean) => `varying vec2 vU; varying vec4 vT, vP, vC; varying vec3 vR, vK, vQ; uniform sampler2D uTex; uniform vec2 uSize; uniform float uN, uSoft; ${BS} ${HDR_GLSL}
void main(){ /* 整块四边形里有光的只占一部分：先取一下，没光的地方就走，省下后面的细取样 */ vec4 s0 = textureLod( uTex, vU, 0. ); ${front ? 'if( s0.a < .3 ) discard;' : 'vec2 p = vR.y < -.02 ? cameraPosition.xz + vR.xz * ( vC.w - cameraPosition.y ) / vR.y - vC.xz : vec2( 9. ); if( max( s0.r, max( s0.g, s0.b ) ) < .05 && ( vP.y < .01 || dot( p, p ) > 2.6 ) ) discard;'}
  vec4 s = bs( uTex, vU, vT, uSize, 0. ); s *= s; vec3 g = s.rgb; float I = max( g.r, max( g.g, g.b ) ); vec3 h = g / max( I, 1e-4 ); h = pow( h, vec3( 1.25 ) );
  ${front ? `float a = s.a * s.a * .3; vec3 c = mix( h, vec3( 1. ), .1 ) * 1.05; float cov = mix( .92, .4, uN ); /* 盖住多过加亮：白衣上才不会冲成一片白 */` : `float a = mix( .68, .8, uN ) * ( 1. - exp( -max( 0., I - .003 ) * 11. ) ); vec3 c = h; /* 封顶在七成：光再浓也看得见后面的山和云，颜色始终是饱和的本色，不往白里走 */ /* 紧贴边缘的一圈近乎白，往外才是本色 */
  // 脚边的地光：视线与地面的交点离脚多远
  float fl = 0.; if( vP.y > .01 && vR.y < -.02 ){ float k = mix( .4, 1., smoothstep( .2, .9, vK.g ) ); fl = exp( -dot( p, p ) * .9 ); float q = exp( -dot( p, p ) * mix( 3., 1.7, k ) ) * vP.y * min( 1.2, vP.x ) * k; q *= mix( .34, .46, uN ); a *= mix( 1., k, fl * .7 ); c = mix( c, vK, q / max( a + q, 1e-4 ) ); a = 1. - ( 1. - a ) * ( 1. - q ); }
  a *= min( 1., vQ.z ); /* 蹲低、跃起时光面退得远，贴地那一截会被草丛切出毛边：往下渐渐收掉 */ float cov = mix( .92, .5, uN ); cov *= 1. - .65 * fl; /* 落在草上的只加亮、少盖住；与绿草相冲的紫、粉、橙再收小收淡：叠出来才不发灰 */`}
  a *= 1. - smoothstep( ${FAR - 8}., ${FAR}., vP.w ); if( uSoft > 0. ) { vec2 e = 1. - abs( vQ.xy ); a *= smoothstep( 0., uSoft, min( e.x, e.y ) ); } if( a < .004 ) discard; if( linOut() ) { a = 1. - pow( 1. - min( a, 1. ), ${front ? '1.35' : 'mix( 1.8, 1.3, uN )'} ); cov = mix( cov, 1., .8 ); c *= vec3( .9, 1.08, 1. ); c.g = mix( c.g, pow( c.g, .6 ), step( c.b * 2., c.r ) ); }
  gl_FragColor = vec4( c, 1. );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4( gl_FragColor.rgb * a, a * cov ); }`;

const quadGeo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(30), 3)); g.setAttribute('aQ', new THREE.BufferAttribute(new Float32Array([0, 1, 2, 3, 4].flatMap(r => [0, r, 1, r])), 2)); g.setIndex([0, 1, 2, 3].flatMap(r => { const a = r * 2; return [a, a + 1, a + 3, a, a + 3, a + 2]; })); for (const k of ['aT', 'aN', 'aC', 'aP', 'aK']) { g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(SEATS * 4), 4).setUsage(THREE.DynamicDrawUsage)); } g.instanceCount = 0; return g; };
const C0 = new THREE.Color(), K = new THREE.Matrix4(), SZ = new THREE.Vector2();
/** 人在屏幕上矮于两百来像素(手机)时光晕再放宽几成，不跟着人一起缩成一条细边。h=取景那一格有多少像素高 */
const small = (h: number) => 0.45 * Math.min(1, Math.max(0, (225 - h * 1.72 / (SPAN * 2)) / 125));

/** 每台渲染器一个。draw 在画主场景之前调用；两层四边形常驻在场景里，没人发光时不可见 */
export class Glow {
  readonly group = new THREE.Group(); /** 上一帧占了几格 */ used = 0; /** 整条流程关掉(只留几何外晕) */ off = false;
  private a: THREE.WebGLRenderTarget | null = null; private b: THREE.WebGLRenderTarget | null = null; private geo = quadGeo();
  private u = { uTex: { value: null as THREE.Texture | null }, uSize: { value: new THREE.Vector2() }, uN: env.night, uH: { value: new THREE.Vector3() }, uSoft: { value: 0 } }; private src = { value: null as THREE.Texture | null };
  private cam = new THREE.PerspectiveCamera(); private own = new THREE.Scene(); private mix: THREE.Mesh; private at = new THREE.Vector3();
  /** soft=光到画面边上多宽就收住(-1..1 的画面里占多少)：小窗口里的立绘用，免得在窗边齐刷刷切断 */
  constructor(soft = 0) {
    this.u.uSoft.value = soft; const quad = (front: boolean) => { const m = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ vertexShader: QUAD_V, fragmentShader: QUAD_F(front), uniforms: { ...this.u, uShift: { value: front ? 1.15 : -0.15 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, forceSinglePass: true })); m.renderOrder = front ? 2.9 : 1.9; m.frustumCulled = false; m.name = front ? 'glow-front' : 'glow-back'; m.matrixAutoUpdate = false; this.group.add(m); return m; };
    quad(false); quad(true); this.group.visible = false; this.group.name = 'glow'; this.mix = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ vertexShader: MIX_V, fragmentShader: MIX_F, uniforms: { uTex: this.src, uSize: this.u.uSize }, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending })); this.mix.frustumCulled = false; this.mix.layers.set(GLOW); this.own.add(this.mix); this.own.matrixWorldAutoUpdate = false; this.cam.matrixWorldAutoUpdate = false; this.cam.layers.set(GLOW);
  }
  /** 备好两张画布；显卡两种格式都不认就整条关掉，留几何外晕 */
  private open(r: THREE.WebGLRenderer) {
    if (this.a) return true; const w = CELL * 2, h = CELL, o = { format: THREE.RGBAFormat, magFilter: THREE.LinearFilter } as const, gl = r.getContext?.();
    /* 光晕的尾巴很淡，八位的缩小图会断成一格一格；显卡支持就用半精度 */ for (const type of ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some(x => r.extensions?.has(x)) ? [THREE.HalfFloatType, THREE.UnsignedByteType] : [THREE.UnsignedByteType]) {
      const a = new THREE.WebGLRenderTarget(w, h, { ...o, type, minFilter: THREE.LinearMipmapNearestFilter, generateMipmaps: true, samples: 4, resolveDepthBuffer: false }); r.setRenderTarget(a); if (!gl || gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) { this.a = a; break; } a.dispose();
    }
    if (!this.a) { this.off = true; return false; } this.b = new THREE.WebGLRenderTarget(w, h, { ...o, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }); this.src.value = this.a.texture; this.u.uTex.value = this.b.texture; this.u.uSize.value.set(w, h); return true;
  }
  private free() { this.a?.dispose(); this.b?.dispose(); this.a = this.b = null; }
  /** 灯在不在这个场景里、有没有被藏起来 */
  private static here(o: THREE.Object3D, scene: THREE.Object3D) { let x: THREE.Object3D | null = o; for (; x; x = x.parent) { if (!x.visible) return false; if (x === scene) return true; } return false; }
  /** warm=彩排：不管远近、在不在画面里都走一遍，把着色器与画布备好 */
  draw(r: THREE.WebGLRenderer, scene: THREE.Object3D, cam: THREE.PerspectiveCamera, warm = false) {
    const L: { l: Lamp; v: View }[] = [], tall = r.getSize?.(SZ).y ?? 720; if (cam.parent === null) cam.updateMatrixWorld();
    // 后层的竖直面朝着镜头：取镜头前方与上方的水平分量，俯看、平看都稳
    const e = cam.matrixWorld.elements, q = Math.sign(e[9]) || 1, hx = e[8] - e[4] * q, hz = e[10] - e[6] * q, n = Math.hypot(hx, hz) || 1, H = this.u.uH.value.set(hx / n, 0, hz / n);
    if (!this.off) for (const l of lamps) { if (!Glow.here(l.root, scene)) continue; l.root.updateMatrixWorld(); let v = warm ? { x: 0, y: 0, w: 1, h: 1, z: 5 } : frameOf(this.spot(l), cam, l.wide); if (v) { l.halo = l.wide + small(v.h * tall / (1 + 0.32 * l.wide)); if (l.halo > l.wide + 0.01) v = frameOf(this.spot(l), cam, l.halo) ?? v; L.push({ l, v }); } else l.seat = -1; }
    if (!L.length) { this.used = 0; this.group.visible = false; return; }
    const S = seating(L), old = r.getRenderTarget(); for (const x of L) x.l.seat = -1; if (!this.open(r)) { r.setRenderTarget(old); this.used = 0; this.group.visible = false; return; } const A = this.a!, B = this.b!, g = this.geo, [aT, aN, aC, aP, aK] = ['aT', 'aN', 'aC', 'aP', 'aK'].map(k => g.attributes[k] as THREE.InstancedBufferAttribute), c = CELL, c0 = r.getClearColor(C0), a0 = r.getClearAlpha(), ac = r.autoClear; this.cam.matrixWorld.copy(cam.matrixWorld); this.cam.matrixWorldInverse.copy(cam.matrixWorldInverse);
    r.autoClear = false; r.setClearColor(0, 0); A.viewport.set(0, 0, c * 2, c); A.scissorTest = false; r.setRenderTarget(A); r.clear();
    S.forEach(({ l, v }, i) => {
      const [x, y, s] = PLACE[i], p = this.spot(l); l.seat = i; l.veil(); aT.setXYZW(i, x / 2, y, s / 2, s); aN.setXYZW(i, v.x, v.y, v.w, v.h); aC.setXYZW(i, p.x, p.y, p.z, l.root.matrixWorld.elements[13]); aK.setXYZW(i, l.color.r, l.color.g, l.color.b, l.halo); aP.setXYZW(i, l.k, l.pool, l.reach(p, H), v.z);
      // 主镜头的取景裁出这一块：与主画面逐点对齐，人在屏幕边上、镜头贴近都不走样
      this.cam.projectionMatrix.copy(K.set(1 / v.w, 0, 0, -v.x / v.w, 0, 1 / v.h, 0, -v.y / v.h, 0, 0, 1, 0, 0, 0, 0, 1)).multiply(cam.projectionMatrix); this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
      A.viewport.set(x * c, y * c, s * c, s * c); A.scissor.copy(A.viewport); A.scissorTest = true; r.setRenderTarget(A); A.texture.mipmapsAutoUpdate = i === S.length - 1; const au = l.root.matrixWorldAutoUpdate; l.root.matrixWorldAutoUpdate = false; r.render(l.root as THREE.Scene, this.cam); l.root.matrixWorldAutoUpdate = au;
    });
    for (const a of [aT, aN, aC, aP, aK]) a.needsUpdate = true; g.instanceCount = this.used = S.length; r.setRenderTarget(B); r.render(this.own, this.cam); r.setRenderTarget(old); r.autoClear = ac; r.setClearColor(c0, a0);
    this.group.visible = true;
  }
  /** 取景中心：胯骨往上一点，扇轮和脚下都装得下 */
  private spot(l: Lamp) { const e = l.mid().matrixWorld.elements; return this.at.set(e[12], e[13] + 0.24, e[14]); }
  dispose() { this.free(); this.group.removeFromParent(); this.geo.dispose(); for (const m of [...this.group.children, this.mix]) ((m as THREE.Mesh).material as THREE.Material).dispose(); }
}
