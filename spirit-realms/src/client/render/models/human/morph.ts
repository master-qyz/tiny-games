/**
 * 幻化演出(约 0.72s)：灵兽残影跃到身前 → 缩成光流绕身盘旋 → 汇入部位，装备自光粒中凝出。
 * reverse=true 为卸下：装备散作光粒，回旋聚成灵兽身形后隐去。坐标均为人物根节点空间。
 */
import * as THREE from 'three';
import type { ActiveSlot, Element } from '../../../../shared/types';
import { getSpecies } from '../../../../shared/data';
import { ELEMENT_INFO } from '../../../../shared/data/elements';
import { acquire, release } from '../beast/build';
import { moteAtlas } from '../gear/mat';

const N = 84, DUR = 0.74, GVS = `varying vec3 vN, vV; varying float vY; uniform float uS; void main() { vec4 mv = modelViewMatrix * vec4( position + normal * uS, 1. ); vN = normalize( normalMatrix * normal ); vV = normalize( -mv.xyz ); vY = position.y; gl_Position = projectionMatrix * mv; }`;
const GFS = `uniform vec3 uC, uD; uniform float uA, uT, uO; varying vec3 vN, vV; varying float vY; void main() { float f = pow( 1. - abs( dot( normalize( vN ), normalize( vV ) ) ), 1.5 ), b = .5 + .5 * sin( vY * 34. - uT * 16. ); float a = ( .2 + max( 0., uO - .45 ) * .9 + f * .95 + b * .12 ) * uA; gl_FragColor = vec4( mix( uC, uD, clamp( f * 1.2, 0., 1. ) ) * ( 1. + f * .7 ), 1. );
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor = vec4( gl_FragColor.rgb * a, a * uO ); }`;
// aR=(延迟, 半径系数, 高度系数, 相位)；末尾 18 颗为凝出时的迸光，最后 1 颗为中心辉环
const PVS = `attribute vec4 aR; attribute float aK; uniform float uP, uH, uRad; uniform vec3 uA0, uB0, uE; varying vec3 vK; varying float vA, vS;
void main() { vec3 p; float s = 1.; vA = 0.;
if ( aK < .5 ) { float t = clamp( ( uP - aR.x * .34 - .1 ) / .56, 0., 1. ), e = t * t * ( 3. - 2. * t ); vec3 c = mix( uA0 + ( aR.yzw - .5 ) * uRad, uB0 + ( aR.zwy - .5 ) * uE, e ); float a = aR.w * 6.283 + t * 8.5, r = ( .34 + .26 * aR.y ) * sin( 3.1416 * pow( t, .8 ) ); vec3 o = vec3( sin( a ) * r, ( aR.z - .5 ) * .5 * sin( 3.1416 * t ), cos( a ) * r ); vec3 m = vec3( 0., c.y, 0. ); p = mix( c, m + o * 1.25, sin( 3.1416 * t ) * .78 ); vA = smoothstep( 0., .12, t ) * ( 1. - smoothstep( .9, 1., t ) ); s = .05 + .05 * aR.y; }
else if ( aK < 1.5 ) { float t = clamp( ( uP - .6 ) / .4, 0., 1. ), a = aR.w * 6.283, b = ( aR.z - .5 ) * 2.6; vec3 d = vec3( cos( a ) * cos( b ), sin( b ), sin( a ) * cos( b ) ); p = uB0 + d * ( uE * .35 + ( .12 + .42 * aR.y ) * ( 1. - ( 1. - t ) * ( 1. - t ) ) ); p.y -= t * t * .12; vA = step( .001, t ) * ( 1. - t ); s = .085 * ( 1. - t * .5 ); }
else { float t = clamp( ( uP - .52 ) / .42, 0., 1. ); p = uB0; vA = sin( 3.1416 * pow( t, .6 ) ) * .85; s = .35 + 1.0 * t; }
vK = aR.yzw; vS = aK; vec4 mv = modelViewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * mv; gl_PointSize = s * projectionMatrix[1][1] * uH * .5 / max( .2, -mv.z ); }`;
const PFS = `uniform sampler2D uX; uniform vec3 uC, uD; varying vec3 vK; varying float vA, vS; void main() { if ( vA < .01 ) discard; float cell = vS < .5 ? 0. : vS < 1.5 ? 4. : 0.; vec2 q = ( vec2( mod( cell, 4. ), floor( cell / 4. ) ) + gl_PointCoord ) * .25; float a = texture2D( uX, q ).a * vA; vec2 r = gl_PointCoord - .5; if ( vS > 1.5 ) a = a * .55 + vA * .5 * smoothstep( .05, 0., abs( length( r ) - .4 ) ); gl_FragColor = vec4( mix( uC, uD, vS > .5 ? .7 : vK.x ) * 1.3, 1. );
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor = vec4( gl_FragColor.rgb * a, a * .15 ); }`;
let pg: THREE.BufferGeometry | null = null;
const pgeo = () => { if (pg) return pg; pg = new THREE.BufferGeometry(); const a = new Float32Array(N * 4), k = new Float32Array(N), r = (i: number) => { const x = Math.sin(i * 91.7 + 3.1) * 43758.5; return x - Math.floor(x); }; for (let i = 0; i < N; i++) { a.set([r(i), r(i + 100), r(i + 200), r(i + 300)], i * 4); k[i] = i === N - 1 ? 2 : i >= N - 21 ? 1 : 0; } pg.setAttribute('aR', new THREE.BufferAttribute(a, 4)); pg.setAttribute('aK', new THREE.BufferAttribute(k, 1)); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); return pg; };
const EXT: Record<ActiveSlot, [number, number, number]> = { weapon: [0.12, 0.3, 0.5], armor: [0.42, 0.8, 0.3], wing: [1.0, 0.6, 0.2], relic: [0.22, 0.22, 0.22] };

export class Morph {
  root = new THREE.Group(); t: number; done = false; /** 汇到时已经让那一位显现过了 */ shown = false; private dur = DUR; private g: THREE.Mesh | null = null; private T: ReturnType<typeof acquire> | null = null; private gm: THREE.ShaderMaterial | null = null; private pm: THREE.ShaderMaterial; private k = 1; private start = new THREE.Vector3(); private H = 1;
  constructor(public slot: ActiveSlot, public sp: string, readonly reverse: boolean, delay = 0, ghost = true, /** 头一回化形：放慢、放大，让人看清是谁变成了什么 */ private grand = false) {
    this.t = -delay; if (grand) this.dur = 2.1; const E = ELEMENT_INFO[(getSpecies(sp)?.element ?? 'light') as Element], c = new THREE.Color(E.color), d = new THREE.Color(E.soft).lerp(new THREE.Color('#ffffff'), 0.35), bl = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
    if (ghost && getSpecies(sp)) { const T = (this.T = acquire(sp, 0)); this.gm = new THREE.ShaderMaterial({ ...bl, uniforms: { uC: { value: c }, uD: { value: d }, uA: { value: 0 }, uT: { value: 0 }, uS: { value: 0 }, /* 遮住底色的程度：特写时压实些，大白天也看得清轮廓 */ uO: { value: grand ? 0.92 : 0.45 } }, vertexShader: GVS, fragmentShader: GFS }); this.g = new THREE.Mesh(T.geo, this.gm); this.g.renderOrder = 4; this.H = T.height; this.k = (grand ? 1.25 : 1) * Math.min(1.15, Math.max(0.62, T.height)) / T.height; this.root.add(this.g); }
    const sd = slot === 'weapon' ? -1 : slot === 'relic' ? 1 : slot === 'armor' ? -0.5 : 0.7; this.start.set(sd * 0.78, 0.12, slot === 'wing' ? -0.45 : 0.55);
    this.pm = new THREE.ShaderMaterial({ ...bl, uniforms: { uC: { value: c }, uD: { value: d }, uX: { value: moteAtlas() }, uP: { value: 0 }, uH: { value: 720 }, uRad: { value: 0.75 }, uA0: { value: new THREE.Vector3() }, uB0: { value: new THREE.Vector3() }, uE: { value: new THREE.Vector3(...EXT[slot]) } }, vertexShader: PVS, fragmentShader: PFS });
    const p = new THREE.Points(pgeo(), this.pm); p.frustumCulled = false; p.renderOrder = 5; p.onBeforeRender = (r: THREE.WebGLRenderer) => { const t = r.getRenderTarget(); this.pm.uniforms.uH.value = t ? t.height : r.domElement.height; }; this.root.add(p); this.root.visible = false;
  }
  /** 装备溶解量 0..1(1=未显) */
  get dis() { const p = this.p; return this.reverse ? Math.min(1, Math.max(0, p / 0.42)) : 1 - Math.min(1, Math.max(0, (p - 0.52) / 0.42)); }
  get p() { return Math.min(1, Math.max(0, this.t / this.dur)); }
  /** at：部位在人物根空间的位置 */
  update(dt: number, at: THREE.Vector3) {
    this.t += dt; if (this.t < 0) return; this.root.visible = true; if (this.t >= this.dur) { this.done = true; this.root.visible = false; return; } const p = this.p, q = this.reverse ? 1 - p : p, u = this.pm.uniforms, hd = this.grand ? 0.36 : 0.18; u.uP.value = this.grand ? Math.max(0, (q - 0.2) / 0.8) : q; u.uB0.value.copy(at); u.uA0.value.set(this.start.x, this.start.y + Math.min(1.1, this.H * this.k) * 0.5, this.start.z);
    if (this.g) { const a = Math.min(1, q / 0.16), s = q < hd ? 0.75 + 0.25 * a : Math.max(0, 1 - (q - hd) / 0.3), e = 1 - s * s * (3 - 2 * s), f = q < hd ? 0 : e; this.g.visible = s > 0.01; this.g.scale.setScalar(this.k * Math.max(0.001, s)); this.g.position.lerpVectors(this.start, at, f * 0.75); this.g.position.y += Math.sin(Math.min(1, q / 0.4) * Math.PI) * 0.18; this.g.rotation.y = -this.start.x * 0.55 + f * 4.5; const m = this.gm!.uniforms; m.uA.value = a * (0.9 - 0.3 * f); m.uT.value = this.t; m.uS.value = f * 0.02 * this.H; }
  }
  dispose() { this.root.removeFromParent(); if (this.T) release(this.T); this.T = null; this.gm?.dispose(); this.pm.dispose(); }
}
