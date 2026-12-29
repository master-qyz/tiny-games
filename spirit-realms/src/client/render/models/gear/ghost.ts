/**
 * 灵体画法：半透明、边缘一道亮线、随元素取色、金色铭文，不受光、不投影。
 * 两处在用：兵器上灵兽化的刃(blade，一遍画完)；还没有专属灵甲的灵兽，把现有甲/遁/器的模型整件换成这种画法(depth 先写深度、line 往外撑一圈只露轮廓、front 再上色，里层不透出来)。
 * 亮线只有整件的外轮廓那一道(line)，面上不按掠射角画线：旧模型面碎，那样画出来是一截截的断线。低画质不画 line，只靠外发光勾边。
 */
import * as THREE from 'three';
import type { Element } from '../../../../shared/types';
import { BEAM_GOLD, HDR_GLSL, beamColor, beamMat } from '../../glow';
import { DISSOLVE, NOISE, T, type MatU } from './mat';
import { mix, type Geo } from './mesh';
import { palette } from './motif';

/** beam 是光本身的颜色，画法只认它 */
export interface GhostPal { beam: string }
export interface GhostU extends MatU { uBeam: { value: THREE.Color }; /** 外发光多强，0 不发 */ uE: { value: number }; /** 垫底几成实：只给图标，小图贴在浅色卡片上才认得出形状 */ uPlate: { value: number }; /** 沿法线外扩(米)：凝成的一瞬与变身期间 */ uOut: { value: number }; /** 浓淡：1 平时，变身更亮 */ uGain: { value: number }; /** 刚凝成时白闪几成 */ uPop: { value: number }; /** 自下而上合到身上时，此刻合到多高(米)：紧挨着的一截是白热的；合完给个大数 */ uCut: { value: number }; /** 铭文一格多大(米)，0 不画 */ uGly: { value: number }; /** 光刃倍率、通用元素光、伸展支点 */ uOpen: { value: number }; uCoat: { value: number }; uBase: { value: number } }
/** 画质开关：手机低画质省掉外晕与被挡住的棱 */
export const soulFx = { rich: true };
/** 各元素的光色：白天草地、蓝天上都要一眼分得开，暗系是亮紫，不能真的暗 */
const BEAM: Record<Element, string> = { fire: '#ff3c0c', water: '#1a80ff', ice: '#4fdcff', thunder: '#8f86ff', wind: '#3df2b4', wood: '#6df03c', rock: '#ff8410', shadow: '#a01cff', light: '#ffcf62' };
/** 随元素取色，带一点灵兽自己的灵光 */
export const ghostPal = (sp: string, shiny = false): GhostPal => { const P = palette(sp, shiny); return { beam: mix(BEAM[P.sp.element], P.glow, shiny ? 0.5 : 0.12) }; };

/** 铭文：方折云雷纹与兽面纹，256 见方四格，少而大 */
let gly: THREE.CanvasTexture | null = null;
const glyphs = () => {
  if (gly) return gly; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'square'; g.lineJoin = 'miter';
  const path = (x: number, y: number, p: number[], mir = true) => { for (const s of mir ? [1, -1] : [1]) { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(x + 64 + s * p[i], y + 64 + p[i + 1]); g.stroke(); } };
  path(0, 0, [6, 44, 46, 44, 46, -4, 16, -4, 16, 24, 30, 24, 30, 12]); path(0, 0, [6, -40, 40, -40, 40, -20, 12, -20]);                   // 对卷云雷
  path(128, 0, [-44, 34, 44, 34, 44, -34, -28, -34, -28, 14, 26, 14, 26, -14, -8, -14], false);                                             // 单卷回纹
  path(0, 128, [0, 46, 0, 8, 14, -2, 46, -2, 46, 22, 22, 22]); path(0, 128, [10, -22, 26, -40, 52, -40, 52, -18, 34, -18]); path(0, 128, [16, 40, 30, 40]);  // 兽面：眉、目、鼻
  path(128, 128, [-46, -30, -6, -30, -6, 30, 34, 30, 34, -10, 14, -10], false); path(128, 128, [-46, 2, -26, 2, -26, 30], false);             // 折雷
  gly = new THREE.CanvasTexture(c); gly.wrapS = gly.wrapT = THREE.RepeatWrapping; gly.anisotropy = 2; return gly;
};
const TEX = { get value() { return glyphs(); } };

export const ghostU = (p: GhostPal, glyph = 0): GhostU => ({ uGlow: { value: 1 }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uDis: { value: 0 }, uEdge: { value: beamColor(p.beam) }, uFade: { value: 1 }, uFace: { value: null }, uFrame: { value: new THREE.Vector2() }, uRim: { value: 1 }, uHide: { value: 0 }, uBeam: { value: beamColor(p.beam) }, uE: { value: 0 }, uPlate: { value: 0 }, uOut: { value: 0 }, uGain: { value: 1 }, uPop: { value: 0 }, uCut: { value: 99 }, uGly: { value: glyph }, uOpen: { value: 0 }, uCoat: { value: 0 }, uBase: { value: 0.1 } });
export type GhostMat = THREE.MeshBasicMaterial & { u: GhostU };
export type GhostPass = 'depth' | 'line' | 'front' | 'blade';
/** beam=光料：同一副外形，只往发光小画布里出光 */
export function ghostMat(u: GhostU, pass: GhostPass, beam = false): GhostMat {
  const m = new THREE.MeshBasicMaterial({ transparent: true, side: pass === 'line' ? THREE.BackSide : THREE.DoubleSide, forceSinglePass: true, depthWrite: pass === 'depth', colorWrite: pass !== 'depth', vertexColors: true }) as GhostMat; m.u = u; m.premultipliedAlpha = true; if (beam) beamMat(m);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uT: T, uGt: TEX });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aFx${pass === 'line' ? ', aSm' : ''}; varying float vGlow; varying vec3 vOb, vN, vV, vNo; uniform float uT, uOut, uDis, uOpen, uBase; varying float vLayer;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vLayer = aFx.z; vGlow = aFx.x; vOb = position; vNo = normal;
#if defined( USE_ENVMAP ) || defined( USE_SKINNING )
vN = transformedNormal;
#else
vN = normalMatrix * normal;
#endif
transformed += normal * uOut; ${pass === 'blade' ? 'if ( vLayer == 1. ) transformed += ( position - vec3( 0., uBase, 0. ) ) * vec3( 1.55, .83, 1.55 ) * ( uOpen - 1. + .24 * smoothstep( 1.18, 1.36, uOpen ) );' : ''} if ( uDis > 0. ) transformed += normal * uDis * uDis * ( .03 + .09 * fract( sin( dot( position, vec3( 91.7, 47.3, 63.1 ) ) ) * 437.5 ) );
if ( aFx.y != 0. ) { float w = aFx.z * 6.28, sp = aFx.y < 0. ? 11. : 2.6, am = abs( aFx.y ); transformed += am * vec3( sin( uT * sp + w + position.y * 9. ), .45 * sin( uT * sp * 1.31 + w * 1.7 ), cos( uT * sp * .83 + w + position.y * 7. ) ); }`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vV = -mvPosition.xyz;${pass === 'line' ? `
vec3 smN = aSm;
#ifdef USE_SKINNING
smN = ( skinMatrix * vec4( smN, 0. ) ).xyz;
#endif
smN = normalMatrix * smN; mvPosition.xy += smN.xy / max( length( smN.xy ), 1e-4 ) * clamp( -mvPosition.z * .0016, .0025, .011 ); gl_Position = projectionMatrix * mvPosition;` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vGlow; varying vec3 vOb, vN, vV, vNo; uniform float uT, uGlow, uDis, uFade, uGain, uGly; uniform vec4 uFlash, uTint; uniform vec3 uEdge, uBeam; uniform float uE, uPlate, uPop, uCut, uOpen, uCoat; varying float vLayer; uniform sampler2D uGt;
${HDR_GLSL}${NOISE}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + DISSOLVE).replace('#include <opaque_fragment>', pass === 'depth' ? '#include <opaque_fragment>' : `
vec3 V = normalize( vV ), N = normalize( vN ); if ( dot( N, V ) < 0. ) N = -N; float fc = clamp( dot( N, V ), 0., 1. ), gl = clamp( vGlow, 0., 1. ), lu = sqrt( max( 0., dot( vColor.rgb, vec3( .3, .59, .11 ) ) ) );
float fl = fract( vOb.y * .8 + dot( vOb.xz, vec2( .25 ) ) - uT * .3 ), sw = smoothstep( 0., .06, fl ) * ( 1. - smoothstep( .06, .4, fl ) );
float pop = max( uPop, exp( -max( 0., uCut - vOb.y ) * 7. ) ); const vec3 gB = vec3( 1.15, .60, .06 ); vec3 W = mix( uBeam, vec3( 1. ), .72 ) * 1.55;
${pass === 'blade' ? `
// 光弦只跟弓弦骨骼，光翼则从握把向两端伸展
float layer = vLayer > 1.5 ? .84 : 1. - .15 * uCoat;
float flow = smoothstep( 1.18, 1.36, uOpen ) * sw;
float px = max( .001, fwidth( vGlow ) ), ln = smoothstep( 1. - clamp( px * 1.35, .065, .28 ), 1., gl ) * min( 1., .58 / px );
float nr = pow( gl, 3.6 ), au = clamp( vColor.r * 4. - vColor.b * 6., 0., 1. ), halo = pow( clamp( 2. + vGlow, 0., 1. ), 3. );
pop = max( pop, flow * .8 );
` : `float rim = pow( 1. - fc, 2.2 ), ln = ${pass === 'line' ? '1.' : beam ? 'smoothstep( .6, .84, 1. - fc )' : '0.'}, nr = clamp( rim * .9 + gl * .4, 0., 1. ), au = 0.;
if ( uGly > 0. ) { vec3 q = abs( vNo ); vec2 p = ( q.y > .8 ? vOb.xz : q.z > q.x ? vOb.xy : vOb.zy ) / uGly; au = max( au, texture2D( uGt, p ).a * ( 1. - ln ) * smoothstep( .3, .6, fc ) * smoothstep( .46, .52, vn( vOb * 5.5 + 3. ) ) * ( uGly > .2 ? smoothstep( 1., 1.08, vOb.y ) * ( 1. - smoothstep( 1.4, 1.48, vOb.y ) ) : 1. ) ); /* 整件甲只在胸背刻铭文，裤腿、后脑勺上不印得一截一截 */ }`}
${beam ? `float a = min( 1.1, .1 + .34 * nr + .6 * ln + .8 * au + .4 * pop ) * ( 1. + pop ) * uE * uFade * diffuseColor.a * ( 1. - uDis ) * ( 1. - .55 * uFlash.a )${pass === 'blade' ? ' * layer * step( 0., vGlow )' : ''}; vec3 c = mix( mix( uBeam, ${BEAM_GOLD}, au ), vec3( .8 ), pop * .12 ) * a; a *= au; c = mix( c, dot( c, vec3( .3, .59, .11 ) ) * 1.4 * uTint.rgb, uTint.a ); outgoingLight = c; diffuseColor.a = a;` : pass === 'blade' ? `
float edge = max( ln, .54 * nr ), o = .94;
float a = .044 + .025 * sw + .36 * nr + .41 * ln + flow * ( .05 + .26 * nr );
vec3 c = mix( uBeam, W, .58 * ln ); c = mix( c, mix( gB, vec3( 1.35, 1.04, .52 ), .48 ), au );
// 金尖和回纹分开处理，金尖只亮边，不涂实整片
float ink = au * ( 1. - smoothstep( .03, .12, vColor.b ) );
a = max( a, .66 * ink ); if ( vGlow < 0. ) { a = halo * (.57 + .48 * (uOpen - 1.)); o = .57; }
float seal = texture2D( uGt, ( vOb.zy + vOb.xy * vec2( .7, 0. ) ) * 3. ).a;
a += .15 * seal * nr * uOpen; a *= layer * min( uGain, 1.32 ); a = min( .88, a + edge * .14 * pop * layer );
c = mix( c, W, min( .65, pop * edge + dE + .4 * flow ) ); c = mix( c, dot( c, vec3( .3, .59, .11 ) ) * 1.4 * uTint.rgb, uTint.a );
outgoingLight = mix( c, uFlash.rgb, uFlash.a ); diffuseColor.a *= a;
` : `// 光膜：中间薄薄一层淡光，越近轮廓与棱边越浓；再裹一道饱和的本色，芯子白热
float a = .06 + .1 * lu * lu + .06 * sw + .04 * max( N.y, 0. ), bw = clamp( nr * .62, 0., 1. ), o = mix( .5, .85, min( 1., bw * 1.5 ) ); vec3 c = mix( uBeam, vec3( 1. ), .14 ); c = mix( c, uBeam * 1.12, bw / ( bw + a * .6 ) ); a += bw * ( 1. - a );
c = mix( c, W, ln ); a = max( a, ln * ${pass === 'line' ? '.78' : '.95'} ); c = mix( c, mix( gB, vec3( 1.3, .98, .42 ), au * .5 ), au ); a = max( a, au * .95 ); o = mix( o, 1., max( ln, au ) );
c *= .82 + .22 * uGlow; a = min( 1., a * uGain ); { float w = pop * pop; c = mix( c, mix( uBeam, vec3( 1. ), .8 ) * 1.25, min( 1., pop * 1.1 ) ); a = max( a, w * mix( .2, .8, nr ) ); o = mix( o, .95, w ); } if ( linOut() ) a = mix( pow( max( a, 0. ), 1.5 ), a, smoothstep( .5, .85, o ) ); c = mix( c, W, dE ); a = max( a, dE * .95 ) * diffuseColor.a;
c = mix( c, dot( c, vec3( .3, .59, .11 ) ) * 1.4 * uTint.rgb, uTint.a ); c = mix( c, uFlash.rgb * 1.2, uFlash.a ); if ( uPlate > 0. ) { c = mix( mix( uBeam, vec3( 1. ), .1 ) * ( .1 + .32 * lu ), c, a ); a = mix( a, 1., uPlate ); o = 1.; } outgoingLight = c; diffuseColor.a = a;`}
#include <opaque_fragment>`).replace('#include <premultiplied_alpha_fragment>', beam || pass === 'depth' ? '' : '#include <premultiplied_alpha_fragment>\ngl_FragColor.a *= o;');
  };
  m.customProgramCacheKey = () => 'ghost-' + pass + (beam ? '-beam' : ''); return m;
}
/** 把一件的实体、琉璃、灵体三份几何拼成一份 */
export function fuse(l: (Geo | null | undefined)[]): Geo | null {
  const gs = l.filter((g): g is Geo => !!g); if (!gs.length) return null; const o = new THREE.BufferGeometry(), idx: number[] = []; let base = 0;
  for (const k of ['position', 'normal', 'color', 'aFx', 'skinIndex', 'skinWeight']) { if (!gs[0].attributes[k]) continue; const A = gs.map(g => g.attributes[k] as THREE.BufferAttribute), n = A.reduce((s, a) => s + a.array.length, 0), B = new (k === 'skinIndex' ? Uint16Array : Float32Array)(n); let at = 0; for (const a of A) { B.set(a.array as Float32Array, at); at += a.array.length; } o.setAttribute(k, new THREE.BufferAttribute(B, A[0].itemSize)); }
  for (const g of gs) { const I = g.index!; for (let i = 0; i < I.count; i++) idx.push(base + I.getX(i)); base += g.attributes.position.count; } o.setIndex(idx); o.computeBoundingSphere();
  // 同一处的顶点取平均法线：往外撑轮廓时棱角不裂开
  const P = o.attributes.position.array, M = o.attributes.normal.array, sm = new Float32Array(P.length), at = new Map<string, number[]>(); for (let i = 0; i < P.length; i += 3) { const k = `${Math.round(P[i] * 4e3)},${Math.round(P[i + 1] * 4e3)},${Math.round(P[i + 2] * 4e3)}`; let a = at.get(k); if (!a) at.set(k, a = [0, 0, 0]); for (let j = 0; j < 3; j++) a[j] += M[i + j]; }
  for (let i = 0; i < P.length; i += 3) { const a = at.get(`${Math.round(P[i] * 4e3)},${Math.round(P[i + 1] * 4e3)},${Math.round(P[i + 2] * 4e3)}`)!, l = Math.hypot(...a) || 1; for (let j = 0; j < 3; j++) sm[i + j] = a[j] / l; } o.setAttribute('aSm', new THREE.BufferAttribute(sm, 3)); return o;
}
