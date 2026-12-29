/** 灵装材质：柔和卡通 Lambert + 顶点自发光/摆动 + 轮廓光 + 溶解/染色/淡出；以及粒子(motes) */
import * as THREE from 'three';
import type { Blueprint, MoteKind, MoteSpec } from './mesh';
import { col } from './mesh';
import '../../world/shading';   // 先装好全局受光与雾的改写，下面再在其上改
import type { Skel } from '../human/rig';
import { beamMesh } from '../../glow';
import { fuse, ghostMat, ghostU, type GhostMat, type GhostPal, type GhostU } from './ghost';
import { SUIT_BONES } from '../human/old';
import { TAU } from '../../../../shared/math';

/** 全局动画时间（秒） */
export const T = { value: 0 };
export const tick = () => { T.value = (performance.now() / 1000) % 3600; };
const ViewH = { value: 540 };
export interface MatU { uGlow: { value: number }; uFlash: { value: THREE.Vector4 }; uTint: { value: THREE.Vector4 }; uDis: { value: number }; uEdge: { value: THREE.Color }; uFade: { value: number }; uFace: { value: THREE.Texture | null }; uFrame: { value: THREE.Vector2 }; uRim: { value: number }; uHide: { value: number }; /** 身上灵甲照过来的光：xyz 光色 w 强弱 */ uAura?: { value: THREE.Vector4 }; /** 胸背罩着灵甲几成：罩着时衣服上的徽记隐去 */ uClad?: { value: number } }
export type SpiritMat = THREE.MeshLambertMaterial & { u: MatU };
const RAMP = THREE.ShaderChunk.lights_lambert_pars_fragment.replace('vec3 irradiance = dotNL', 'dotNL = mix( dotNL, smoothstep( 0.02, 0.5, dotNL ) * 0.82 + 0.1 * dotNL, 0.75 );\n\tvec3 irradiance = dotNL');
/**
 * 人物专用受光（仅带脸贴图的变体，兵甲不受影响）：厚涂式柔和明暗——明暗交界放宽，肤色交界处透出暖红，布料暗部略偏冷；
 * 部位靠贴图坐标的 y 区分：≥-0.5 正脸，-1 布料，-3..-2 头发(x 横向 y 纵向)，-5 皮肤，-7 金属玉石
 */
const PAINT = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(/(float srNL = [^;]*;\s*)?float dotNL = [^;]*;/, `float nl = dot( geometryNormal, directLight.direction ), kd = vFuv.y, sk = step( -.5, kd ) + step( -6., kd ) * step( kd, -4. );
	float dotNL = mix( smoothstep( -.18, .62, nl ), saturate( nl ), .22 ), band = dotNL * ( 1. - dotNL ) * 4.;`).replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = ( vec3( dotNL ) + band * mix( vec3( .0, .005, .03 ), vec3( .06, .008, .0 ), sk ) ) * directLight.color;').replace('indirectDiffuse += irradiance *', `indirectDiffuse += mix( irradiance, dot( irradiance, vec3( .345 ) ) * vec3( 1.07, .985, .95 ), .75 * ( step( -.5, vFuv.y ) + step( -6., vFuv.y ) * step( vFuv.y, -4. ) ) ) * /* 肌肤的环境光偏暖：地面反光不把下颌染成土色 */`);
/** 脸上不落发丝碎影：正脸只吃三成多自投影，发荫改由顶点色画 */
const FACE_SH = THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*);/, 'directLight.color *= mix( 1., ( $1 ), vFuv.y > -.5 ? .16 : 1. );');
/** 人物曲面小、日影贴图一格约四厘米：取影点沿法线多退一些，免得衣料与手上出现自阴影条纹 */
const SHADOW = THREE.ShaderChunk.shadowmap_vertex.replace('directionalLightShadows[ i ].shadowNormalBias', '( directionalLightShadows[ i ].shadowNormalBias * 2.4 )');
export const NOISE = `float h3( vec3 p ) { p = fract( p * .3183099 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float vn( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`;
export const DISSOLVE = `if ( uFade < .99 ) { if ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) > uFade ) discard; }
float dE = 0.; if ( uDis > 0. ) { float n = vn( vOb * 26. ) * .75 + vn( vOb * 61. ) * .25; if ( n < uDis ) discard; dE = 1. - smoothstep( uDis, uDis + .16, n ); }`;
/** glass=半透明；face=带表情贴图 */
export function spiritMat(o: { glass?: boolean; face?: THREE.Texture } = {}): SpiritMat {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: !!o.glass, depthWrite: !o.glass }) as SpiritMat;
  const u: MatU = { uGlow: { value: 1 }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uDis: { value: 0 }, uEdge: { value: new THREE.Color('#fff') }, uFade: { value: 1 }, uFace: { value: o.face ?? null }, uFrame: { value: new THREE.Vector2() }, uRim: { value: 1 }, uHide: { value: 0 } }; m.u = u;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uT: T });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aFx; varying float vGlow; varying vec3 vOb; uniform float uT;${o.face ? 'attribute vec2 aFuv; varying vec2 vFuv;' : ''}`)
      .replace('#include <shadowmap_vertex>', SHADOW)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vGlow = aFx.x; vOb = position;${o.face ? ' vFuv = aFuv;' : ''}
if ( aFx.y != 0. ) { float w = aFx.z * 6.28; float sp = aFx.y < 0. ? 11. : 2.6; float am = abs( aFx.y );
transformed += am * vec3( sin( uT * sp + w + position.y * 9. ), .45 * sin( uT * sp * 1.31 + w * 1.7 ), cos( uT * sp * .83 + w + position.y * 7. ) ); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vGlow; varying vec3 vOb; uniform float uT, uGlow, uDis, uFade, uRim; uniform vec4 uFlash, uTint; uniform vec3 uEdge;${o.face ? 'uniform sampler2D uFace; uniform vec2 uFrame; varying vec2 vFuv;' : ''}
${NOISE}`)
      .replace('#include <lights_lambert_pars_fragment>', o.face ? PAINT : RAMP).replace('#include <lights_fragment_begin>', o.face ? FACE_SH : '#include <lights_fragment_begin>')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
${DISSOLVE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${o.face ? `vec4 fc = texture2D( uFace, clamp( vFuv, 0., 1. ) * vec2( .25, .5 ) + uFrame ); diffuseColor.rgb = mix( diffuseColor.rgb, fc.rgb, fc.a * step( -.5, vFuv.y ) );
if ( vFuv.x > .5 && vFuv.y < -.55 && vFuv.y > -1.45 ) { vec2 pc = vec2( vFuv.x, 1. - ( vFuv.y + 1.4 ) * 1.25 ); float fw = fwidth( pc.x ), row = pc.y * 2.; vec2 c1 = vec2( fract( pc.x ) - .5, pc.y * .95 + .02 ), c2 = vec2( fract( pc.x + .5 ) - .5, pc.y * .95 + .47 );
float d = c1.y < .5 && length( c1 ) < .5 ? length( c1 ) : length( c2 - vec2( 0., .02 ) ), rg = abs( fract( d * 6. ) - .5 ) * 2., ln = smoothstep( .52, .82, rg ) * step( d, .52 ) * ( 1. - smoothstep( .05, .16, fw ) ); diffuseColor.rgb = mix( diffuseColor.rgb, mix( diffuseColor.rgb, vec3( .86, .66, .3 ), .62 ), ln ); }
float isH = step( -3.2, vFuv.y ) * step( vFuv.y, -1.5 ), isM = step( vFuv.y, -6. ); if ( isH > .5 ) { float sp = vFuv.x * 23. + sin( vFuv.y * 7. ) * 1.5; diffuseColor.rgb *= 1. - ( .13 * smoothstep( .1, 1., sin( sp ) ) + .08 * smoothstep( .2, 1., sin( sp * 2.3 + 1.7 ) ) ) * ( 1. - smoothstep( .8, 2.2, fwidth( sp ) ) ); }` : ''}
diffuseColor.rgb = mix( diffuseColor.rgb, dot( diffuseColor.rgb, vec3( .3, .59, .11 ) ) * 1.5 * uTint.rgb, uTint.a );
totalEmissiveRadiance += diffuseColor.rgb * vGlow * uGlow;`)
      .replace('#include <opaque_fragment>', `float rm = pow( 1. - abs( dot( normalize( vViewPosition ), normal ) ), 3. ) * uRim;
outgoingLight += ( diffuseColor.rgb * .8 + .2 ) * rm * min( 1., .1 + dot( outgoingLight, vec3( .5 ) ) )${o.face ? ' * ( vFuv.y > -.5 ? .22 : .7 )' : ''};
${o.face ? `{ vec3 vV = normalize( vViewPosition ), uV = normalize( ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz ), hV = normalize( vV + normalize( uV * 1.05 + vV * .45 ) ); float lu = dot( outgoingLight, vec3( .35 ) ) + .06;
if ( isH > .5 ) { float az = atan( vOb.x, vOb.z + .007 ), zz = .0045 * abs( fract( az * 6.4 + .2 ) * 2. - 1. ) + .004 * sin( az * 2. ) + .0022 * sin( vFuv.x * 13. ), q = ( vOb.y - 1.651 + zz ) / .0125, up = smoothstep( -.25, .45, dot( normal, uV ) );
outgoingLight += ( diffuseColor.rgb * 2.2 + vec3( .1, .11, .13 ) ) * ( .85 * exp( -q * q * q * q ) + .3 * exp( -q * q * .18 ) ) * up * min( 1., lu * 2.4 ); }
if ( isM > .5 ) { float q = max( 0., dot( normal, hV ) ); outgoingLight += ( diffuseColor.rgb * .9 + .25 ) * pow( q, 26. ) * min( 1.2, lu * 2.4 ); } }` : ''}
${o.glass ? 'diffuseColor.a = min( 1., diffuseColor.a + rm * .55 );' : ''}
outgoingLight = mix( outgoingLight, uFlash.rgb, uFlash.a ) + uEdge * dE * 2.2;
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'spirit' + (o.glass ? 'g' : '') + (o.face ? 'f' : ''); return m;
}

// ───────── 粒子 ─────────
let atlas: THREE.CanvasTexture | null = null;
const CELL = 64, SP: Record<MoteKind, number> = { glow: 0, flame: 1, leaves: 2, snow: 3, sparks: 4, bubbles: 5, souls: 6, dust: 7, petals: 8, stars: 9, shadow: 10, gears: 11, water: 12, notes: 13, runes: 14 };
export function moteAtlas() {
  if (atlas) return atlas; const c = document.createElement('canvas'); c.width = c.height = CELL * 4; const g = c.getContext('2d')!;
  const cell = (i: number, f: () => void) => { g.save(); g.translate((i % 4) * CELL + CELL / 2, Math.floor(i / 4) * CELL + CELL / 2); g.beginPath(); g.rect(-31, -31, 62, 62); g.clip(); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; f(); g.restore(); };
  const rad = (r: number, ...st: [number, number][]) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); for (const [k, a] of st) q.addColorStop(k, `rgba(255,255,255,${a})`); g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.fillStyle = '#fff'; };
  const star = (n: number, R: number, r: number) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU - Math.PI / 2, k = i % 2 ? r : R; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); } g.closePath(); g.fill(); };
  cell(0, () => rad(30, [0, 1], [0.25, 0.55], [1, 0]));
  cell(1, () => { rad(30, [0, 0.35], [1, 0]); g.beginPath(); g.moveTo(0, -27); g.bezierCurveTo(16, -6, 17, 20, 0, 24); g.bezierCurveTo(-17, 20, -13, 0, -5, -8); g.bezierCurveTo(-3, -14, -4, -20, 0, -27); g.fill(); });
  cell(2, () => { g.beginPath(); g.moveTo(0, -25); g.quadraticCurveTo(19, 0, 0, 25); g.quadraticCurveTo(-19, 0, 0, -25); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -20); g.lineTo(0, 25); g.stroke(); });
  cell(3, () => { rad(28, [0, 0.35], [1, 0]); g.lineWidth = 3; for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -21); g.moveTo(-6, -17); g.lineTo(0, -11); g.lineTo(6, -17); g.stroke(); } });
  cell(4, () => { rad(28, [0, 0.8], [0.2, 0.3], [1, 0]); star(4, 29, 4); });
  cell(5, () => { g.lineWidth = 3; g.globalAlpha = 0.9; g.beginPath(); g.arc(0, 0, 24, 0, TAU); g.stroke(); g.globalAlpha = 0.18; g.fill(); g.globalAlpha = 1; g.beginPath(); g.ellipse(-9, -11, 6, 4, -0.7, 0, TAU); g.fill(); });
  cell(6, () => { rad(30, [0, 0.4], [1, 0]); g.beginPath(); g.arc(0, 6, 12, 0, Math.PI); g.bezierCurveTo(-13, -8, 4, -10, -3, -27); g.bezierCurveTo(14, -14, 13, -2, 12, 6); g.fill(); g.globalCompositeOperation = 'destination-out'; for (const x of [-4.5, 4.5]) { g.beginPath(); g.ellipse(x, 6, 2, 3.2, 0, 0, TAU); g.fill(); } });
  cell(7, () => rad(28, [0, 0.8], [0.5, 0.45], [1, 0]));
  cell(8, () => { g.beginPath(); g.moveTo(0, 24); g.bezierCurveTo(-24, 6, -16, -24, 0, -14); g.bezierCurveTo(16, -24, 24, 6, 0, 24); g.fill(); });
  cell(9, () => { rad(30, [0, 0.45], [1, 0]); star(5, 23, 10); });
  cell(10, () => { rad(30, [0, 0.95], [0.6, 0.5], [1, 0]); });
  cell(11, () => { for (let i = 0; i < 8; i++) { g.rotate(TAU / 8); g.fillRect(-5, -27, 10, 12); } g.beginPath(); g.arc(0, 0, 19, 0, TAU); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill(); });
  cell(12, () => { g.beginPath(); g.moveTo(0, -25); g.bezierCurveTo(6, -8, 17, 2, 15, 11); g.arc(0, 10, 15, 0.1, Math.PI); g.bezierCurveTo(-17, 2, -6, -8, 0, -25); g.fill(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.45; g.beginPath(); g.ellipse(-5, 12, 3, 6, 0.4, 0, TAU); g.fill(); });
  cell(13, () => { g.lineWidth = 5; g.beginPath(); g.ellipse(-8, 16, 9, 7, -0.4, 0, TAU); g.fill(); g.beginPath(); g.moveTo(0, 14); g.lineTo(0, -22); g.quadraticCurveTo(4, -8, 14, -6); g.stroke(); });
  cell(14, () => { rad(30, [0, 0.3], [1, 0]); g.lineWidth = 4; g.strokeRect(-14, -18, 28, 36); g.beginPath(); g.moveTo(-14, 0); g.lineTo(14, 0); g.moveTo(0, -18); g.lineTo(0, 18); g.moveTo(-7, 9); g.lineTo(7, 9); g.stroke(); });
  atlas = new THREE.CanvasTexture(c); atlas.flipY = false; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; return atlas;
}
/** [尺寸, 寿命, 上升, 摆幅, 环绕角速, 自旋, 加色, 默认色] */
const MK: Record<MoteKind, [number, number, number, number, number, number, number, string?]> = {
  flame: [0.1, 0.75, 0.42, 0.04, 0, 0, 1], leaves: [0.075, 2.6, -0.2, 0.22, 0, 3, 0], snow: [0.05, 3, -0.16, 0.14, 0, 1.4, 1, '#eafaff'], sparks: [0.11, 0.42, 0.1, 0.12, 0, 5, 1], bubbles: [0.07, 2.4, 0.22, 0.08, 0, 0, 0, '#dff6ff'],
  souls: [0.12, 2.2, 0.2, 0.09, 0.9, 0, 1], dust: [0.12, 1.9, 0.07, 0.12, 0, 0.6, 0], petals: [0.06, 2.8, -0.18, 0.24, 0, 2.4, 0], stars: [0.07, 2.6, 0.05, 0.04, 0.7, 1, 1, '#fff2b0'], shadow: [0.13, 1.5, 0.2, 0.08, 0, 0.8, 0], gears: [0.08, 4, 0, 0.02, 1.1, 2, 0], water: [0.05, 1.1, -0.5, 0.05, 0, 0, 0, '#bfeaff'],
  glow: [0.1, 1.8, 0.16, 0.08, 0, 0, 1], notes: [0.1, 1.7, 0.35, 0.12, 0, 0.4, 1], runes: [0.1, 5, 0.03, 0.02, 0.6, 0, 1],
};
const VS = `attribute vec4 aR, aP, aQ; attribute vec3 aC, aO, aE; uniform float uT, uH, uK; varying vec4 vC; varying float vS, vA;
void main() { float ph = fract( uT / aP.y * ( .75 + .5 * aR.x ) + aR.y ); vec3 o = ( aR.xyz * 2. - 1. ) * aE; float a = aR.w * 6.2832 + uT * aQ.x;
if ( aQ.x != 0. ) o = vec3( cos( a ) * aE.x, ( aR.y * 2. - 1. ) * aE.y + sin( uT * 1.7 + aR.x * 6.28 ) * .03, sin( a ) * aE.z );
vec4 w = modelMatrix * vec4( aO + o, 1. ); w.y += aP.z * ph * aP.y; float k = ph * 6.2832; w.xz += aP.w * vec2( sin( k + aR.z * 6.28 ), cos( k * .8 + aR.x * 6.28 ) ) * ( .3 + ph );
vec4 mv = viewMatrix * w; gl_Position = projectionMatrix * mv; float al = smoothstep( 0., .16, ph ) * ( 1. - smoothstep( .55, 1., ph ) ); if ( aQ.x != 0. ) al = .72 + .28 * sin( uT * 3. + aR.z * 20. ); float sc = length( modelMatrix[1].xyz );
gl_PointSize = aP.x * sc * ( .7 + .6 * aR.z ) * ( aQ.z > .5 ? 1. - .4 * ph : 1. ) * projectionMatrix[1][1] * uH * .5 / max( .2, -mv.z ) * smoothstep( 0., .4, uK ); vC = vec4( aC, al * uK * ( aQ.z > .5 ? .9 : .85 ) ); vS = aQ.w; vA = aQ.y * ( uT + aR.x * 9. ) * ( aR.y > .5 ? 1. : -1. ); if ( aQ.z > .5 ) vS += 100.; }`;
const FS = `uniform sampler2D uA; varying vec4 vC; varying float vS, vA; void main() { float ad = step( 99., vS ); float s = vS - ad * 100.; vec2 p = gl_PointCoord - .5; float c = cos( vA ), n = sin( vA ); p = vec2( p.x * c - p.y * n, p.x * n + p.y * c ); if ( max( abs( p.x ), abs( p.y ) ) > .49 ) discard;
float a = texture2D( uA, ( vec2( mod( s, 4. ), floor( s / 4. + .01 ) ) + p + .5 ) * .25 ).a * vC.a; if ( a < .01 ) discard; vec3 q = vC.rgb * ( 1. + ad * .25 ); gl_FragColor = vec4( q, 1. );
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor = vec4( gl_FragColor.rgb * a, a * ( 1. - ad * .45 ) ); }`;
export type Motes = THREE.Points & { uK: { value: number }; free(): void };
export function motes(specs: MoteSpec[], glow = '#fff', main = '#fff'): Motes | null {
  let n = 0; for (const s of specs) n += s.n; if (!n) return null; moteAtlas();
  const A = { aR: new Float32Array(n * 4), aP: new Float32Array(n * 4), aQ: new Float32Array(n * 4), aC: new Float32Array(n * 3), aO: new Float32Array(n * 3), aE: new Float32Array(n * 3), position: new Float32Array(n * 3) }; let i = 0;
  for (const s of specs) { const k = MK[s.kind], a = col(s.c ?? k[7] ?? glow), b = col(s.c2 ?? s.c ?? (k[6] ? glow : main)); for (let j = 0; j < s.n; j++, i++) { const r = (q: number) => { const x = Math.sin((i + 1) * 127.1 + q * 311.7 + s.n * 7) * 43758.5453; return x - Math.floor(x); }; A.aR.set([r(1), r(2), r(3), s.swirl || k[4] ? (j + r(4) * 0.3) / s.n : r(4)], i * 4); A.aP.set([(s.size ?? 1) * k[0], k[1] / (s.speed ?? 1), s.rise ?? k[2], k[3]], i * 4); A.aQ.set([s.swirl ?? k[4], k[5], k[6], SP[s.kind]], i * 4); const c = new THREE.Color().lerpColors(a, b, r(5));  A.aC.set([c.r, c.g, c.b], i * 3); A.aO.set(s.at, i * 3); A.aE.set(s.ext, i * 3); A.position.set(s.at, i * 3); } }
  const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, new THREE.BufferAttribute(A[k as 'aR'], k === 'aR' || k === 'aP' || k === 'aQ' ? 4 : 3)); const uK = { value: 1 };
  const m = new THREE.ShaderMaterial({ uniforms: { uT: T, uH: ViewH, uA: { value: moteAtlas() }, uK }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const p = new THREE.Points(g, m) as unknown as Motes; p.frustumCulled = false; p.uK = uK; p.renderOrder = 3; p.onBeforeRender = (r: THREE.WebGLRenderer) => { const t = r.getRenderTarget(); ViewH.value = t ? t.height : r.domElement.height; }; p.free = () => { g.dispose(); m.dispose(); }; return p;
}

// ───────── 实例 ─────────
const I4 = new THREE.Matrix4();
/** 蓝图实例：根节点 + 骨骼 + 网格 + 粒子。几何体由蓝图缓存共享，材质独立 */
export class Inst {
  root = new THREE.Group(); bones: THREE.Bone[] = []; map = new Map<string, THREE.Bone>(); mats: (SpiritMat | GhostMat)[] = []; /** 灵体那部分的参数(刃或整件) */ soul: GhostU | null = null; pts: Motes | null = null; rest: { p: THREE.Vector3; q: THREE.Quaternion }[] = []; meshes: THREE.Mesh[] = []; human?: Skel; private sk: THREE.Skeleton | null = null; private beam: THREE.Mesh | null = null; private line: THREE.Mesh | null = null; private lined = true;
  constructor(public bp: Blueprint, o: { glow?: string; main?: string; skel?: Skel; face?: THREE.Texture; radius?: number; noMotes?: boolean; /** 整件画成灵体 */ ghost?: GhostPal; /** 刃的配色(蓝图里有灵体部分时) */ soul?: GhostPal; /** 铭文一格多大 */ glyph?: number; /** 穿在人身上：灵体部分另备一份光料 */ worn?: boolean } = {}) {
    this.human = o.skel; const n0 = o.skel?.bones.length ?? 0, suit = !!o.skel && bp.bones[0] === SUIT_BONES[0], all: THREE.Bone[] = o.skel ? [...o.skel.bones] : [];
    if (bp.bones.length > Math.max(1, n0)) {   // 自有骨骼；穿在人身上时，附加骨骼(眼睛/齿轮/挂饰)挂到人体骨架下
      bp.bones.forEach((b, i) => { if (i < n0) return; const n = new THREE.Bone(); n.name = b.name;
        // 挂件的局部变换要包含与护甲完全相同的体型、头围修正。
        const L = b.parent < 0 ? b.m : bp.bones[b.parent].m.clone().invert().multiply(b.m);
        if (suit && b.parent >= 0 && b.parent < n0) {
          L.premultiply(o.skel!.fit[b.parent]);
          if (o.skel!.big && bp.bones[b.parent].name === 'head') L.premultiply(o.skel!.big);
        }
        L.decompose(n.position, n.quaternion, n.scale); this.bones.push(n); all.push(n); this.map.set(b.name, n); this.rest.push({ p: n.position.clone(), q: n.quaternion.clone() }); if (b.parent < 0) this.root.add(n); else all[b.parent].add(n); });
      this.sk = new THREE.Skeleton(all, bp.bones.map((b, i) => suit && i < n0 ? o.skel!.suit.boneInverses[i].clone() : b.m.clone().invert()));
    }
    const S = this.sk ?? (suit ? o.skel!.suit : o.skel?.skeleton);
    const mesh = (g: THREE.BufferGeometry, m: SpiritMat | GhostMat, solid: boolean, order: number) => { let me: THREE.Mesh; if (S) { const s = new THREE.SkinnedMesh(g, m); s.bind(S, I4); const b = g.boundingSphere!; s.boundingSphere = new THREE.Sphere(b.center.clone(), o.radius ?? b.radius * 1.6 + 0.3); me = s; } else me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = solid; if (order) me.renderOrder = order; this.meshes.push(me); this.mats.push(m); this.root.add(me); };
    let lit: 'front' | 'blade' | '' = ''; if (o.ghost) { const g = bp.ghost ??= fuse([bp.solid, bp.glass, bp.soul]) ?? undefined; if (g) { const u = this.soul = ghostU(o.ghost, o.glyph ?? 0); mesh(g, ghostMat(u, 'depth'), false, 2); mesh(g, ghostMat(u, 'line'), false, 2.005); this.line = this.meshes[1]; mesh(g, ghostMat(u, 'front'), false, 2.01); lit = 'front'; } }
    else { for (const k of ['solid', 'glass'] as const) { const g = bp[k]; if (g) mesh(g, spiritMat({ glass: k === 'glass', face: k === 'solid' ? o.face : undefined }), k === 'solid', k === 'glass' ? 2 : 0); } if (bp.soul) mesh(bp.soul, ghostMat(this.soul = ghostU(o.soul ?? { beam: '#8cf' }), 'blade'), false, 2); if (bp.soul) lit = 'blade'; }
    if (o.worn && lit) { const m = ghostMat(this.soul!, lit, true); this.beam = beamMesh(this.meshes[this.meshes.length - 1], m); this.beam.visible = false; this.mats.push(m); this.root.add(this.beam); }
    if (!o.noMotes && bp.motes.length) { this.pts = motes(bp.motes, o.glow, o.main); if (this.pts) this.root.add(this.pts); }
  }
  /** 会画出来的网格，连光料一起 */
  lights() { return this.beam ? [...this.meshes, this.beam] : this.meshes; }
  /** 整件灵体外面那道轮廓线画不画：低画质、远处省掉 */
  outline(on: boolean) { this.lined = on; if (this.line) this.line.visible = on && this.meshes[0].visible; }
  /** 灵体部分往外发多强的光：0 不发 */
  shine(e: number) { if (this.beam) { this.soul!.uE.value = e; this.beam.visible = e > 0; } }
  b(name: string) { return this.map.get(name); }
  each(f: (u: MatU) => void) { for (const m of this.mats) f(m.u); }
  dissolve(k: number, edge?: THREE.Color) { for (const m of this.mats) { m.u.uDis.value = k; if (edge) m.u.uEdge.value.copy(edge); } for (const m of this.meshes) m.visible = k < 0.99 && (m !== this.line || this.lined); if (this.beam) this.beam.visible = k < 0.99 && this.soul!.uE.value > 0; if (this.pts) this.pts.uK.value = 1 - Math.min(1, k * 1.4); }
  dispose() { this.root.removeFromParent(); if (this.human) for (const b of this.bones) b.removeFromParent(); for (const m of this.mats) m.dispose(); this.sk?.dispose(); this.pts?.free(); }
}
