/** 天气与环境粒子：全部在顶点着色器内环绕相机取模漂移，CPU 只更新位移与强度；落地遮挡查高度贴图 */
import * as THREE from 'three';
import type { WeatherId } from '../../../shared/types';
import { clamp, lerp } from '../../../shared/math';
import { NOISE_GLSL, type Uni, col, retire } from './shared';

type Q = 'low' | 'mid' | 'high';
/** 形状：0 雨丝 1 柔光点 2 雪花 3 花瓣/叶 4 光点(闪烁) 5 雾团 6 魂火 7 风线 8 斜照光柱(中高档) */
interface Lay { sh: number; n: number; box: [number, number]; v: [number, number]; /** 随风系数 */ w: number; s: [number, number]; c: [string, string]; a: number; wob?: number; add?: boolean; /** 1 仅夜 -1 仅昼 */ when?: number; low?: number; /** 仅中高档 */ hq?: number }
const L = (o: Lay) => o;
/** 白天斜穿林间的光柱：条数少、贴着阳光方向，低档不开 */
const SHAFT = (c: [string, string], a: number) => L({ sh: 8, n: 13, box: [46, 13], v: [0, 0], w: 0, s: [0.62, 14], c, a: a * 0.6, when: -1, add: true, hq: 1 });
const WX: Partial<Record<WeatherId, Lay[]>> = {
  rain: [L({ sh: 0, n: 3400, box: [24, 17], v: [0, -19], w: 1.3, s: [0.015, 1.05], c: ['#f4faff', '#cfe4f6'], a: 0.78 })],
  storm: [L({ sh: 0, n: 4800, box: [25, 17], v: [0, -25], w: 2.2, s: [0.016, 1.45], c: ['#f0f6ff', '#c2d6f2'], a: 0.8 }), L({ sh: 5, n: 26, box: [60, 12], v: [0, -0.5], w: 3.4, s: [9, 5], c: ['#aab8cc', '#8c9cb4'], a: 0.13 })],
  snow: [L({ sh: 2, n: 3600, box: [27, 17], v: [0, -1.5], w: 0.55, s: [0.05, 0.05], c: ['#ffffff', '#e0ecff'], a: 0.95, wob: 0.5 })],
  blizzard: [L({ sh: 2, n: 6000, box: [26, 15], v: [0, -3.4], w: 4, s: [0.05, 0.06], c: ['#ffffff', '#dce8fa'], a: 0.95, wob: 0.7 }), L({ sh: 5, n: 60, box: [52, 12], v: [0, -0.8], w: 5.4, s: [10, 4.5], c: ['#ffffff', '#e4eefa'], a: 0.42 })],
  sand: [L({ sh: 0, n: 3600, box: [26, 10], v: [0, -0.7], w: 6.5, s: [0.014, 0.6], c: ['#fff0c4', '#c87c38'], a: 0.75, wob: 0.6 }), L({ sh: 5, n: 60, box: [50, 10], v: [0, -0.1], w: 4.4, s: [9, 4], c: ['#ffd894', '#c88444'], a: 0.46 })],
  ash: [L({ sh: 2, n: 2600, box: [26, 17], v: [0, -0.95], w: 0.8, s: [0.055, 0.044], c: ['#6a605e', '#3a3434'], a: 0.9, wob: 0.8 }), L({ sh: 4, n: 240, box: [30, 16], v: [0, 0.4], w: 0.9, s: [0.028, 0.028], c: ['#ff8a3a', '#ffc05a'], a: 0.95, wob: 0.9, add: true })],
  fog: [L({ sh: 5, n: 70, box: [60, 9], v: [0, 0.05], w: 1.2, s: [12, 5], c: ['#ffffff', '#e8f0f4'], a: 0.4, low: 1 })],
  wind: [L({ sh: 7, n: 26, box: [44, 14], v: [0, 0], w: 5, s: [0.05, 9], c: ['#ffffff', '#eaf6ff'], a: 0.34 }), L({ sh: 3, n: 150, box: [36, 12], v: [0, -0.8], w: 2.6, s: [0.075, 0.13], c: ['#a8c860', '#e4c060'], a: 1, wob: 1 })],
  aurora: [L({ sh: 4, n: 420, box: [34, 18], v: [0, -0.4], w: 0.25, s: [0.03, 0.03], c: ['#7affc8', '#b48cff'], a: 0.9, wob: 0.7, add: true })],
  spiritrain: [L({ sh: 0, n: 1500, box: [28, 18], v: [0, -8.5], w: 0.7, s: [0.017, 0.66], c: ['#8affe6', '#d0b0ff'], a: 0.62, add: true }), L({ sh: 4, n: 260, box: [28, 10], v: [0, 0.65], w: 0.3, s: [0.04, 0.04], c: ['#a0fff0', '#f0c8ff'], a: 0.95, wob: 0.6, add: true })],
};
const AMB: Record<string, Lay[]> = {
  pollen: [SHAFT(['#fff2c4', '#ffffff'], 0.2), L({ sh: 1, n: 260, box: [32, 9], v: [0, 0.05], w: 0.5, s: [0.022, 0.022], c: ['#fff2b8', '#ffffff'], a: 0.75, wob: 0.8, when: -1 }), L({ sh: 4, n: 130, box: [34, 5], v: [0, 0.02], w: 0.08, s: [0.05, 0.05], c: ['#d8ff6a', '#fff08a'], a: 1, wob: 1.6, when: 1, add: true, low: 1 }), L({ sh: 3, n: 16, box: [34, 10], v: [0, -0.35], w: 0.8, s: [0.05, 0.085], c: ['#ffc8dc', '#c8dc7a'], a: 1, wob: 1.2 })],
  embers: [L({ sh: 4, n: 170, box: [32, 13], v: [0, 0.8], w: 0.6, s: [0.026, 0.026], c: ['#ff7a2a', '#ffd06a'], a: 1, wob: 1, add: true }), L({ sh: 1, n: 160, box: [32, 8], v: [0, 0.02], w: 1, s: [0.018, 0.018], c: ['#ffe2ac', '#f0b478'], a: 0.6, wob: 0.6, when: -1 })],
  snowflakes: [SHAFT(['#ffffff', '#d8ecff'], 0.13), L({ sh: 2, n: 420, box: [30, 15], v: [0, -0.7], w: 0.5, s: [0.026, 0.026], c: ['#ffffff', '#d8ecff'], a: 0.9, wob: 0.6 }), L({ sh: 4, n: 90, box: [26, 7], v: [0, -0.1], w: 0.2, s: [0.02, 0.02], c: ['#e8fbff', '#bfe8ff'], a: 0.9, wob: 0.4, add: true })],
  spray: [L({ sh: 1, n: 240, box: [32, 8], v: [0, 0.12], w: 1, s: [0.02, 0.02], c: ['#ffffff', '#d4fbff'], a: 0.7, wob: 0.6 }), L({ sh: 4, n: 90, box: [34, 5], v: [0, 0.1], w: 0.1, s: [0.045, 0.045], c: ['#6affe8', '#8ab4ff'], a: 1, wob: 1.2, when: 1, add: true, low: 1 })],
  clouds: [L({ sh: 5, n: 15, box: [80, 18], v: [0, 0], w: 0.9, s: [9, 3.6], c: ['#ffffff', '#ffe8f4'], a: 0.4 }), L({ sh: 3, n: 60, box: [34, 13], v: [0, -0.45], w: 0.8, s: [0.05, 0.09], c: ['#ffc4dc', '#fff0f6'], a: 1, wob: 1.2 }), L({ sh: 4, n: 90, box: [32, 10], v: [0, 0.1], w: 0.2, s: [0.03, 0.03], c: ['#fff4c0', '#cfe0ff'], a: 0.9, wob: 0.8, when: 1, add: true })],
  souls: [L({ sh: 6, n: 46, box: [40, 9], v: [0, 0.42], w: 0.22, s: [0.13, 0.34], c: ['#7affe0', '#b0a0ff'], a: 0.75, wob: 1.5, add: true }), L({ sh: 4, n: 170, box: [32, 9], v: [0, 0.18], w: 0.2, s: [0.024, 0.024], c: ['#8affea', '#d0b8ff'], a: 0.9, wob: 0.9, add: true })],
  sparks: [L({ sh: 4, n: 120, box: [32, 10], v: [0, 0.35], w: 0.4, s: [0.024, 0.024], c: ['#ffc45a', '#ff9a3a'], a: 1, wob: 0.7, add: true }), L({ sh: 5, n: 14, box: [52, 9], v: [0, 0.6], w: 0.8, s: [4.4, 3.2], c: ['#f4e6d0', '#d8c4a8'], a: 0.13 }), L({ sh: 1, n: 150, box: [30, 8], v: [0, 0.03], w: 0.5, s: [0.017, 0.017], c: ['#ffe4b0', '#d0b48c'], a: 0.6, wob: 0.6 })],
  motes: [SHAFT(['#ffe0b0', '#f0c8ff'], 0.16), L({ sh: 4, n: 260, box: [34, 13], v: [0, 0.35], w: 0.2, s: [0.034, 0.034], c: ['#ffd88a', '#d8a0ff'], a: 1, wob: 1, add: true }), L({ sh: 3, n: 26, box: [34, 11], v: [0, -0.3], w: 0.6, s: [0.05, 0.09], c: ['#ffd8b8', '#e0b0f4'], a: 1, wob: 1.2 })],
  dust: [SHAFT(['#ffeec4', '#d8e0d0'], 0.22), L({ sh: 1, n: 320, box: [26, 7], v: [0, -0.03], w: 0.3, s: [0.016, 0.016], c: ['#fff0cc', '#c8c0a8'], a: 0.65, wob: 0.7 }), L({ sh: 5, n: 16, box: [48, 4], v: [0, 0], w: 0.5, s: [8, 1.9], c: ['#c4c8bc', '#a4aaa4'], a: 0.13, low: 1 })],
  petals: [SHAFT(['#fff0f8', '#ffe0c8'], 0.18), L({ sh: 3, n: 170, box: [34, 13], v: [0, -0.55], w: 0.7, s: [0.05, 0.085], c: ['#ffb4d0', '#fff0f6'], a: 1, wob: 1.2 }), L({ sh: 4, n: 110, box: [32, 8], v: [0, 0.1], w: 0.1, s: [0.034, 0.034], c: ['#ffe2b4', '#ffc0e8'], a: 0.9, wob: 0.8, add: true }), L({ sh: 5, n: 14, box: [56, 5], v: [0, 0], w: 0.6, s: [9, 2.4], c: ['#fff0fa', '#e4d4f4'], a: 0.14, low: 1 })],
  spores: [L({ sh: 4, n: 240, box: [30, 10], v: [0, 0.22], w: 0.15, s: [0.036, 0.036], c: ['#e4f06a', '#ff9a7a'], a: 0.95, wob: 1, add: true }), L({ sh: 1, n: 160, box: [28, 9], v: [0, 0.1], w: 0.15, s: [0.026, 0.026], c: ['#ffb0a0', '#e8d090'], a: 0.6, wob: 0.8 })],
};
const VS = `
attribute vec4 sd; attribute vec2 sd2; uniform sampler2D uHeight; uniform float uTime, uSize, uWaterY, uK, uWob, uLow; uniform vec3 uBox, uOff, uAxis, uFocus, uCA, uCB; uniform vec2 uSz; uniform int uSh; uniform float uShel; varying vec2 vU; varying vec4 vC; varying float vR;
void main(){ vU = position.xy; vR = sd2.x; vec3 cam = cameraPosition; float sp = 1. + floor( sd.w * 4. ) * .25; vec3 p = sd.xyz * uBox + uOff * sp; float ph = sd2.x * 6.283;
  p += vec3( sin( uTime * .7 * sp + ph ), sin( uTime * .5 + ph * 1.7 ) * .4, cos( uTime * .6 * sp + ph * 1.3 ) ) * uWob;
  vec3 org = cam - vec3( 0., uLow > .5 ? 0. : uBox.y * -.12, 0. ); vec3 q = mod( p - org + uBox * .5, uBox ) - uBox * .5; p = org + q;
  float gh = max( textureLod( uHeight, ( p.xz + uSize * .5 + .5 ) / ( uSize + 1. ), 0. ).r, uWaterY ); if( uLow > .5 ){ p.y = gh + ( q.y / uBox.y + .5 ) * uBox.y * .5 + .1; }
  float al = uSh == 8 ? 1. : uSh == 5 ? smoothstep( -2.5, 1.5, p.y - gh ) : smoothstep( .0, .15, p.y - gh ); vec2 e = abs( q.xz ) / uBox.xz; al *= smoothstep( .5, .36, max( e.x, e.y ) );
  al *= step( sd2.y, uK ) ; if( uShel > .01 ) al *= 1. - uShel * smoothstep( 5., 3., distance( p.xz, uFocus.xz ) );
  vec4 mv = viewMatrix * vec4( p, 1. ); float dist = -mv.z; al *= uSh == 8 ? smoothstep( 5., 13., dist ) * ( .3 + .7 * pow( .5 + .5 * sin( uTime * .22 + ph * 3. ), 2. ) ) : uSh == 5 ? smoothstep( 3., 12., dist ) : smoothstep( .35, 1.4, dist ); vec2 s = uSz * ( .65 + .7 * sd2.x );
  if( uSh == 8 ){ mv = viewMatrix * vec4( p.x, gh, p.z, 1. ); vec3 ax = normalize( mat3( viewMatrix ) * uAxis ), rd = normalize( cross( ax, normalize( mv.xyz ) ) + 1e-5 ); float wy = position.y * .5 + .5; mv.xyz += rd * position.x * s.x * ( 1. + wy * .5 ) + ax * wy * s.y; }
  else if( uSh == 0 || uSh == 7 ){ vec3 ax = normalize( mat3( viewMatrix ) * uAxis ), sd3 = normalize( cross( ax, normalize( mv.xyz ) ) + 1e-5 ); float wy = position.y; float w = max( s.x, dist * .0011 ); mv.xyz += sd3 * position.x * w + ax * wy * s.y * .5; if( uSh == 7 ) mv.xyz += mat3( viewMatrix ) * vec3( 0., sin( wy * 2.6 + uTime * 1.6 + ph ) * .45, 0. ); al *= s.x / w; }
  else if( uSh == 3 ){ float a = uTime * ( 1.4 + sd2.x * 2. ) + ph, b = uTime * ( .9 + sd.w ) + ph * 2.; vec3 u = vec3( cos( a ), sin( a ) * sin( b ), sin( a ) * cos( b ) ), v = normalize( cross( u, vec3( sin( b ), cos( b ), .3 ) ) ); mv.xyz += mat3( viewMatrix ) * ( u * position.x * s.x + v * position.y * s.y ); }
  else if( uSh == 6 ){ vec2 o = position.xy * s; o.x += sin( uTime * 3. + ph + position.y * 2. ) * s.x * .5 * ( position.y * .5 + .5 ); mv.xy += o; }
  else { float a = uSh == 5 ? ( sd2.x - .5 ) * .5 : ph + uTime * ( sd.w - .5 ) * 2.; if( uSh != 5 ) s = max( s, vec2( dist * .0013 ) ); mat2 r = mat2( cos( a ), sin( a ), -sin( a ), cos( a ) ); mv.xy += r * ( position.xy * s ); }
  if( uSh == 4 || uSh == 6 ) al *= .35 + .65 * pow( .5 + .5 * sin( uTime * ( 1. + sd2.x * 2.4 ) + ph * 3. ), 1.6 );
  vC = vec4( mix( uCA, uCB, fract( sd2.x * 7.31 ) ), al ); gl_Position = al < .004 ? vec4( 2., 2., 2., 1. ) : projectionMatrix * mv; }`;
const FS = `
varying vec2 vU; varying vec4 vC; varying float vR; uniform int uSh; uniform float uA, uGlow; uniform vec3 uLit, uFogC; ${NOISE_GLSL}
void main(){ float r = length( vU ), a; vec3 c = vC.rgb * mix( uLit * .95 + .04, vec3( 1. ), uGlow );
  if( uSh == 0 ) a = ( 1. - abs( vU.x ) ) * smoothstep( -1., .7, vU.y ) * smoothstep( 1., .85, vU.y );
  else if( uSh == 2 ){ float n = atan( vU.y, vU.x ); a = smoothstep( 1., .45, r * ( 1. + .16 * cos( n * 6. ) ) ); }
  else if( uSh == 3 ){ float w = ( 1. - vU.y * vU.y ) * ( .8 - .25 * vU.y ); a = step( abs( vU.x ), w ); if( a < .5 ) discard; c *= .82 + .3 * vU.y * .5 + .18 * step( .08, abs( vU.x ) ); }
  else if( uSh == 4 ) { a = exp( -r * r * 3.2 ) * smoothstep( 1., .6, r ); c += vC.rgb * exp( -r * r * 14. ) * 1.4; }
  else if( uSh == 5 ){ vec4 n = nz( vU * vec2( .16, .09 ) + vR * 7. + uTime * .006 ); a = smoothstep( 1., .15, r ) * smoothstep( .22, .78, n.r * .7 + n.g * .3 ); c = mix( c, uFogC, .35 ); }
  else if( uSh == 6 ){ vec2 q = vU; q.x /= max( .12, .85 - max( q.y, 0. ) * .8 ); q.y = q.y > 0. ? q.y * .95 : q.y * 1.7 ; float d = length( q ); a = exp( -d * d * 3.4 ) * smoothstep( 1., .7, d ); c += vC.rgb * exp( -d * d * 11. ) * 1.1; }
  else if( uSh == 8 ){ float x = 1. - vU.x * vU.x; a = x * x * ( .6 + .4 * nz( vec2( vU.x * .09 + vR * 5., uTime * .01 ) ).g ) * smoothstep( -1., -.55, vU.y ) * smoothstep( 1., -.1, vU.y ); }
  else if( uSh == 7 ) a = ( 1. - vU.x * vU.x ) * smoothstep( -1., -.2, vU.y ) * smoothstep( 1., .3, vU.y );
  else a = smoothstep( 1., .1, r );
  a *= vC.a * uA; if( a < .003 ) discard;
  gl_FragColor = vec4( c, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const DEN = { low: 0.32, mid: 0.8, high: 1.25 };
interface Sys { l: Lay; k: number; m: THREE.Mesh; off: THREE.Vector3; u: { uK: { value: number }; uOff: { value: THREE.Vector3 }; uAxis: { value: THREE.Vector3 } }; box: THREE.Vector3; wx: WeatherId | null }
export class Weather {
  group = new THREE.Group(); private sys: Sys[] = []; private splash: THREE.Mesh | null = null; private sk = { value: 0 }; private shel = { value: 0 }; private sc = { value: new THREE.Color('#fff') }; /** 头顶有遮蔽时淡出近处雨雪 */ sheltered = false;
  constructor(private uni: Uni, private amb: string, private q: Q) { for (const l of AMB[amb] ?? []) if (!l.hq || q !== 'low') this.add(l, null); this.splashes(); }
  private add(l: Lay, wx: WeatherId | null) {
    const n = Math.max(6, Math.round(l.n * DEN[this.q])), g = new THREE.InstancedBufferGeometry(), S = new Float32Array(n * 4), R = new Float32Array(n * 2); for (let i = 0; i < n * 4; i++) S[i] = Math.random(); for (let i = 0; i < n; i++) { R[i * 2] = Math.random(); R[i * 2 + 1] = (i + 0.5) / n; }
    const seg = l.sh === 7 ? 10 : 1, P: number[] = [], I: number[] = []; for (let i = 0; i <= seg; i++) { const y = i / seg * 2 - 1; P.push(-1, y, 0, 1, y, 0); if (i) { const k = i * 2; I.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.setAttribute('sd', new THREE.InstancedBufferAttribute(S, 4)); g.setAttribute('sd2', new THREE.InstancedBufferAttribute(R, 2)); g.instanceCount = n; const U = this.uni, v = <T>(value: T) => ({ value }), box = new THREE.Vector3(l.box[0], l.box[1], l.box[0]), own = { uK: v(0), uOff: v(new THREE.Vector3()), uAxis: v(new THREE.Vector3(0, -1, 0)) };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: l.sh === 3, side: THREE.DoubleSide, forceSinglePass: true, blending: l.add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { ...own, uTime: U.uTime, uNoise: U.uNoise, uHeight: U.uHeight, uSize: U.uSize, uWaterY: U.uWaterY, uFocus: U.uFocus, uLit: U.uLit, uFogC: U.uFogC, uShel: wx ? this.shel : v(0), uBox: v(box), uSz: v(new THREE.Vector2(l.s[0], l.s[1])), uSh: v(l.sh), uA: v(l.a), uWob: v(l.wob ?? 0), uLow: v(l.low ?? 0), uGlow: v(l.add ? 1 : 0), uCA: v(col(l.c[0])), uCB: v(col(l.c[1])) } }));
    m.frustumCulled = false; m.renderOrder = l.sh === 5 ? 1 : 4; m.visible = false; this.group.add(m); this.sys.push({ l, k: 0, m, off: own.uOff.value, u: own, box, wx });
  }
  /** 雨点落地的涟漪与水花 */
  private splashes() {
    if (this.q === 'low') return; const n = this.q === 'high' ? 420 : 220, g = new THREE.InstancedBufferGeometry(), S = new Float32Array(n * 4); for (let i = 0; i < S.length; i++) S[i] = Math.random(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.setAttribute('sd', new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = n; const U = this.uni;
    this.splash = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uHeight: U.uHeight, uSize: U.uSize, uWaterY: U.uWaterY, uFocus: U.uFocus, uLit: U.uLit, uK: this.sk, uShel: this.shel, uC: this.sc },
      vertexShader: 'attribute vec4 sd; uniform sampler2D uHeight; uniform float uTime, uSize, uWaterY, uShel, uK; uniform vec3 uFocus; varying vec2 vU; varying float vT; float H( vec2 p ){ return max( textureLod( uHeight, ( p + uSize * .5 + .5 ) / ( uSize + 1. ), 0. ).r, uWaterY ); } void main(){ vU = position.xz; float t = uTime * ( 1.7 + sd.w ) + sd.z * 9., c = floor( t ); vT = fract( t ); vec2 r = fract( sd.xy + vec2( c * .7548, c * .5698 ) ), o = ( r - .5 ) * 24.; vec2 b = floor( uFocus.xz ) + o; float h = H( b ), a = H( b + vec2( .5, 0. ) ) - h, d = H( b + vec2( 0., .5 ) ) - h; float s = ( .05 + .17 * vT ) * step( sd.w, uK ) * ( 1. - uShel * step( length( o ), 4. ) ); vec3 p = vec3( b.x, h + .035, b.y ); p.xz += position.xz * s; p.y += ( a * position.x + d * position.z ) * 2. * s; if( h < -39. ) p.y = -999.; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. ); }',
      fragmentShader: 'varying vec2 vU; varying float vT; uniform vec3 uLit, uC; void main(){ float r = length( vU ); float a = smoothstep( .3, .0, abs( r - .72 ) ) * ( 1. - vT ) * .5 + smoothstep( .5, .0, r ) * smoothstep( .3, .0, vT ) * .7; if( a < .01 ) discard; gl_FragColor = vec4( uC * uLit * 1.05, a );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.splash.frustumCulled = false; this.splash.renderOrder = 2; this.splash.visible = false; this.group.add(this.splash);
  }
  update(dt: number, w: WeatherId, instant = false) {
    if (WX[w] && !this.sys.some(s => s.wx === w)) for (const l of WX[w]!) this.add(l, w); const U = this.uni, W = U.uWind.value, night = U.uNight.value, k = instant ? 1 : 1 - Math.exp(-dt * 0.9), quiet = w === 'clear' || w === 'wind' || w === 'aurora' ? 1 : w === 'fog' || w === 'spiritrain' ? 0.6 : 0.2;
    for (let i = this.sys.length - 1; i >= 0; i--) {
      const s = this.sys[i], l = s.l, to = (s.wx ? (s.wx === w ? 1 : 0) : quiet) * (l.when === 1 ? night : l.when === -1 ? 1 - night : 1); s.k = lerp(s.k, to, k); if (Math.abs(s.k - to) < 0.004) s.k = to; if (s.wx && s.wx !== w && s.k < 0.012) { this.group.remove(s.m); s.m.geometry.dispose(); retire(s.m.material as THREE.Material); this.sys.splice(i, 1); continue; }
      s.m.visible = s.k > 0.01; s.u.uK.value = s.k; const g = l.w * (l.sh === 7 || s.wx ? 1 : 0.5 + W.z * 0.5) * (l.sh === 0 || l.sh === 2 ? 1 : 1) * (s.wx === 'rain' || s.wx === 'storm' ? 1.5 : 1), vx = W.x * g * 1.4, vz = W.y * g * 1.4, vy = l.v[1]; s.u.uAxis.value.set(vx, vy, vz); if (l.sh === 8) { const D = U.uSunDir.value; s.u.uAxis.value.set(D.x, Math.max(0.35, D.y), D.z); } else if (s.u.uAxis.value.lengthSq() < 1e-4) s.u.uAxis.value.set(1, 0, 0); s.u.uAxis.value.normalize();
      s.off.x = (s.off.x + vx * dt) % (s.box.x * 4); s.off.y = (s.off.y + vy * dt) % (s.box.y * 4); s.off.z = (s.off.z + vz * dt) % (s.box.z * 4);
    }
    const r = w === 'rain' ? 0.6 : w === 'storm' ? 1 : w === 'spiritrain' ? 0.45 : 0; this.sk.value = lerp(this.sk.value, r, k); if (this.splash) this.splash.visible = this.sk.value > 0.02; this.sc.value.set(w === 'spiritrain' ? '#9affe8' : '#ffffff'); this.shel.value = clamp(this.shel.value + (this.sheltered ? 1 : -1) * dt * 2.5, 0, 1);
  }
  dispose() { this.group.removeFromParent(); this.group.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); retire(m.material as THREE.Material | undefined); }); this.sys = []; }
}
