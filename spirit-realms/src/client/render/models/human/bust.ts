/**
 * 建模头：把 bust-load 解出的顶点摆到人体骨架上，一件蒙皮网格(眼、五官、皮肤、发、饰全在一起) + 一件描边外壳(同一套顶点缓冲)，共 2 次绘制、投影 1 次。
 * 着色是赛璐珞式两档：明/暗由法线与主光的夹角过阈值决定，暗部乘材质自带的乘色；环境只给出整头统一的亮度与色调，不逐面变化，所以脸上始终干净。
 * 1. 主光方向先按头的朝向收束：仰角压低、偏到侧后时逐渐收回正前，正脸不会落进碎影，侧光时只在远侧脸颊留一块。
 * 2. 定色：颜色按设定图写死，乘环境亮度后反解出图曲线(shading.ts)，标准晴天里显示出来就是设定图的颜色；黄昏、夜里、树荫下随环境变暗变色。
 * 3. 落在头上的影子、灯火都按头心取一处，整头一起明暗；头发、兵器不会往脸上投碎影，身前的灯也不会把下巴照得比额头亮一截。
 * 4. 半透明(隐身、分身)时先写一遍深度，只露最外一层，免得透过后脑勺看见五官。
 */
import * as THREE from 'three';
import { EXPOSURE } from '../../world/shading';
import type { MatU } from '../gear/mat';
import { wTorso, neckGeo } from './dress';
import type { Face } from './face';
import { PART, type BustAsset, type BustPick } from './bust-load';
import { HEAD_Y, HUMAN_BONES, type Skel } from './rig';
import { st } from './sdf';

/** 1 头高 = S 米；下巴底落在 Y、鼻根平面落在 Z(模型空间) */
export const BUST_FIT = { S: 0.283, Y: 1.437, Z: 0.138 };
/** 护甲头部件(兜帽、角)放大倍数与中心(头骨局部高度) */
export const HOOD = { k: 1.18, y: 0.1 };
/** 描边总开关(低画质关)：由引擎换画质时设 */
export const bustInk = { on: true };
type W = [string, number][]; const bi = (n: string) => HUMAN_BONES.findIndex(b => b.name === n), mixW = (a: W, b: W, k: number): W => k <= 0 ? a : k >= 1 ? b : [...a.map(([n, v]): [string, number] => [n, v * (1 - k)]), ...b.map(([n, v]): [string, number] => [n, v * k])];
const HEAD: W = [['head', 1]], NECK: W = [['neck', 1]];
/** 蒙皮：参数为头高坐标。头骨刚性；脖子往下渐交给颈、胸；发梢与垂饰分给发骨 */
function weigh(part: number, x: number, y: number, z: number): W {
  const s = x > 0 ? 'L' : 'R';
  if (part === PART.long || (part === PART.acc && y < -0.05)) return y > -0.1 ? mixW(HEAD, [['ha1', 1]], st(0.14, -0.1, y)) : mixW([['ha1', 1]], [['ha2', 1]], st(-0.38, -0.78, y));   // 后背长束：两节发骨接力
  if (part === PART.acc) return z < -0.62 ? mixW(HEAD, [['rb' + s, 1]], 0.85 * st(0.92, 0.5, y)) : HEAD;   // 飘带
  if (part === PART.hair) return z < -0.6 ? mixW(HEAD, [['ha0', 1]], 0.45 * st(0.42, 0.02, y)) : mixW(HEAD, [['hl' + s, 1]], 0.5 * st(0.4, 0.02, y) * st(0.22, 0.34, Math.abs(x)));
  if (part === PART.skin && y < 0) return y > -0.16 ? mixW(HEAD, NECK, st(0, -0.16, y)) : mixW(NECK, wTorso(0, BUST_FIT.Y + y * BUST_FIT.S), st(-0.16, -0.26, y));
  return HEAD;
}
/** 现有衣领的内径：颈根收到这么细才套得进(配套的新衣做好后可去掉) */
const COLLAR = 0.051;
interface Geos { main: THREE.BufferGeometry; hull: THREE.BufferGeometry; tris: number; hullTris: number }
const geos = new Map<string, Geos>();
/** 拼出模型空间的几何：头 + 衣领里露出的一小片锁骨(取自旧颈，用同一套皮肤着色，接缝处没有色差)。按 头×体型 缓存，全场共用 */
function geoOf(A: BustAsset, fem: boolean): Geos {
  const key = A.h.id + fem, hit = geos.get(key); if (hit) return hit; const { S, Y, Z } = BUST_FIT, n0 = A.h.n, m0 = A.h.tris * 3, nk = neckGeo(fem), NP = nk.attributes.position, NN = nk.attributes.normal, NI = nk.index!, keep: number[] = [], TOP = 1.4, map = new Map<number, number>();
  for (let i = 0; i < NI.count; i += 3) { const t = [NI.getX(i), NI.getX(i + 1), NI.getX(i + 2)]; if (t.every(v => NP.getY(v) < TOP)) for (const v of t) { if (!map.has(v)) map.set(v, n0 + map.size); keep.push(map.get(v)!); } }
  const n = n0 + map.size, P = new Float32Array(n * 3), N = new Int16Array(n * 4), U = new Uint16Array(n * 2), C = new Uint16Array(n * 4), B = new Float32Array(n * 3), T = new Uint8Array(n * 4), O = new Int8Array(n * 4), SI = new Uint8Array(n * 4), SW = new Uint8Array(n * 4), idx = new Uint16Array(m0 + keep.length);
  N.set(A.nor); U.set(A.uv); C.set(A.col); O.set(A.out); for (let i = 0; i < n0 * 3; i++) B[i] = A.blink[i] * S; const skin = new THREE.Color(A.h.skin), wu = (i: number) => { U[i * 2] = 49152; U[i * 2 + 1] = Math.round(1152 / 1280 * 65535); };
  const put = (i: number, w: W) => { let s = 0, m = 0, k = 0; w = w.sort((a, b) => b[1] - a[1]).slice(0, 4); for (const q of w) s += q[1]; for (const [b, v] of w) { const q = Math.round(v / s * 255); SI[i * 4 + k] = bi(b); SW[i * 4 + k++] = q; m += q; } SW[i * 4] += 255 - m; };
  for (let i = 0; i < n0; i++) { const x = A.pos[i * 3], y = A.pos[i * 3 + 1], z = A.pos[i * 3 + 2]; P[i * 3] = x * S; P[i * 3 + 1] = Y + y * S; P[i * 3 + 2] = Z + z * S; if (A.part[i] === PART.skin && y < -0.05) { const dz = P[i * 3 + 2] + 0.024, l = Math.hypot(P[i * 3], dz), k = 1 + (Math.min(1, (COLLAR - 0.022 * st(-0.215, -0.275, y)) / l) - 1) * st(-0.06, -0.17, y); P[i * 3] *= k; P[i * 3 + 2] = -0.024 + dz * k; } T[i * 4] = A.part[i]; if (A.part[i] === PART.skin && y < 0) O[i * 4 + 3] *= st(-0.2, -0.15, y); /* 颈根埋进衣领，不描 */ put(i, weigh(A.part[i], x, y, z)); }
  for (const [v, i] of map) { const x0 = NP.getX(v), y = NP.getY(v), z0 = NP.getZ(v), fr = st(-0.045, -0.015, z0) /* 1=颈侧与前，0=颈后(缩进衣里) */, k = 1 + (Math.max(1, (COLLAR + 0.002) / Math.hypot(x0, z0 + 0.024)) - 1) * st(1.33, 1.36, y) * fr, up = 0.004 * (st(1.3, 1.34, y) * fr - 1 + fr), x = x0 * k + NN.getX(v) * up, z = -0.024 + (z0 + 0.024) * k + NN.getZ(v) * up; /* 旧颈细些：上沿撑到与新颈相接、前侧略鼓一点，不露出后面的衣料 */ P.set([x, y, z], i * 3); N.set([NN.getX(v) * 32767, NN.getY(v) * 32767, NN.getZ(v) * 32767], i * 4); wu(i); C.set([skin.r * 65535, skin.g * 65535, skin.b * 65535, 65535], i * 4); T[i * 4] = PART.skin; put(i, wTorso(x, y)); }
  const cut = A.h.soft * 3, root: number[] = [], rest: number[] = []; for (let i = cut; i < m0; i += 3) { const t = [A.idx[i], A.idx[i + 1], A.idx[i + 2]]; (t.every(v => A.part[v] === PART.skin && A.pos[v * 3 + 1] < -0.19) ? root : rest).push(...t); }
  idx.set(A.idx.subarray(0, cut)); idx.set(keep, cut); idx.set(root, cut + keep.length); const ink = cut + keep.length + root.length; idx.set(rest, ink);   // 不描边的都排在前段：眼、五官、锁骨、埋进衣领的颈根
  const g = new THREE.BufferGeometry(), a = (k: string, v: THREE.TypedArray, c: number, norm = false) => g.setAttribute(k, new THREE.BufferAttribute(v, c, norm)); a('position', P, 3); a('normal', N, 4, true); a('uv', U, 2, true); a('aCol', C, 4, true); a('aBlink', B, 3); a('aPart', T, 4); a('aOut', O, 4, true); a('skinIndex', SI, 4); a('skinWeight', SW, 4, true); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const hull = new THREE.BufferGeometry(); for (const k in g.attributes) hull.setAttribute(k, g.attributes[k]); hull.setIndex(g.index); hull.setDrawRange(ink, rest.length); g.boundingSphere = hull.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.7) /* 倒地、游泳时头也在里面 */;
  const o = { main: g, hull, tris: idx.length / 3, hullTris: rest.length / 3 }; geos.set(key, o); return o;
}

// ───────── 材质 ─────────
interface BU { uAtlas: { value: THREE.Texture }; uMat: { value: THREE.Vector4[] }; uInk: { value: THREE.Color[] }; uSkinK: { value: THREE.Color }; uBrowK: { value: THREE.Color }; uHc: { value: THREE.Vector4 }; uBlink: { value: number }; uBw: { value: THREE.Vector3 }; uRamp: { value: THREE.Color[] }; uRs: { value: THREE.Vector4 }; uRe: { value: THREE.Vector2 }; uPx: { value: number }; /** 1=戴着护甲的兜帽，头发压进帽里 */ uHood: { value: number }; /** 肤色(线性)，远处口鼻往它淡去 */ uSkin: { value: THREE.Color } }
/** 出图曲线的反函数(与 shading.ts 的 CustomToneMapping 对应)：想显示成什么颜色，就反推该输出的线性值 */
export const UNTONE = `vec3 bustOut( vec3 d ) { d = min( d, vec3( .99 ) ); vec3 w = vec3( .27, .6, .13 ); d /= mix( vec3( .95, 1.005, 1.045 ), vec3( 1.012, 1., .978 ), min( dot( d, w ) * 1.6, 1. ) ); d = clamp( mix( vec3( dot( d, w ) ), d, 1. / 1.06 ), 0., .99 );
vec3 a = 1. - d * .9582, b = .2517 - d * .1472; return ( sqrt( b * b + 4. * a * d * .3614 ) - b ) / ( 2. * a ) / ${EXPOSURE.toFixed(3)}; }`;
const VARY = 'varying vec4 vCol, vTint; varying vec2 vTx; varying vec3 vFw, vUp, vHc; varying float vPt;';
/** 照度基准(青木原晴天上午，日光+天光，线性 rgb)：此时整头恰好显示设定图本色；黄昏、夜里按偏离它的程度变暗变色 */
export const E0 = 'vec3( 3.7, 3.35, 2.65 )';
function bustMat(u: MatU, b: BU, hull: boolean): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ side: hull ? THREE.BackSide : THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uFlash: u.uFlash, uTint: u.uTint, uFade: u.uFade }, b);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aCol, aOut; attribute vec3 aBlink; attribute float aPart; uniform vec4 uMat[ 6 ], uHc; uniform vec3 uInk[ 6 ], uSkinK, uBrowK, uBw, uSkin; uniform float uBlink, uPx, uHood; ${VARY}`)
      .replace('#include <beginnormal_vertex>', hull ? 'vec3 objectNormal = - aOut.xyz;' /* 背面材质会再翻一次 */ : '#include <beginnormal_vertex>')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
int pi = int( aPart + .5 ); bool brow = pi == 6; int pm = brow ? 1 : pi == 7 ? 2 : pi; vPt = float( pi ); vTx = uv; vTint = uMat[ pm ]; vCol = aCol; transformed += aBlink * uBlink;
if ( uHood > .5 && pi > 2 && pi < 6 ) { vec3 c = vec3( 0., 1.575, -.002 ), q = ( transformed - c ) / vec3( .15, .176, .154 ); float up = max( q.y, 0. ), l = length( vec3( q.x, up, q.z ) ), open = smoothstep( .5, .8, q.z / max( length( q.xz ), .01 ) ) * ( 1. - smoothstep( .7, 1., q.y ) );
float R = 1.015 + open * mix( .15, .06, smoothstep( .1, .45, q.y ) ), m = R * .93, x = max( l - m, 0. ) / ( R - m ), k = mix( 1., l > m ? ( m + ( R - m ) * x / ( 1. + x ) ) / l : 1. /* 越往外压得越紧，里外次序不变 */, ( 1. - open * ( 1. - smoothstep( .1, .5, q.y ) ) ) * smoothstep( 1.44, 1.5, transformed.y ) ); transformed.xz = c.xz + ( transformed.xz - c.xz ) * k; if ( up > 0. ) transformed.y = c.y + ( transformed.y - c.y ) * k;${hull ? ' if ( k < .995 ) transformed = c + ( transformed - c ) * .96;' : ''} }   /* 收拢处发片叠在一起，描边缩进去不画 */ // 兜帽里的头发按椭球收拢，脸前的刘海只略收
if ( pi == 1 || pi == 2 || pi == 7 ) vCol.rgb *= uSkinK; if ( brow ) { vCol.rgb *= uBrowK; float sx = abs( position.x ); transformed.y += uBw.x + uBw.y * ( .045 - sx ); transformed.x -= sign( position.x ) * uBw.z; }
mat4 bh = getBoneMatrix( uHc.w ); vec3 hC = ( bh * vec4( uHc.xyz, 1. ) ).xyz; vHc = ( viewMatrix * vec4( hC, 1. ) ).xyz; float hr = projectionMatrix[ 1 ][ 1 ] * uPx * .5 / max( .05, projectionMatrix[ 2 ][ 3 ] == 0. ? 1. : - vHc.z );   /* 头那里每米占多少像素 */
${hull ? 'vCol.rgb = uInk[ pm ] * ( pm == 2 ? uSkinK : vec3( 1. ) );' : `if ( pi == 1 && position.y < ${(BUST_FIT.Y + 0.335 * BUST_FIT.S).toFixed(3)} ) vCol.rgb = mix( uSkin, vCol.rgb, .3 + .7 * smoothstep( 14., 46., hr * ${BUST_FIT.S} ) );   /* 口鼻的线细，远了不足一像素会碎成黑点：淡向肤色 */
if ( pi == 5 ) transformed += aOut.xyz * min( .35 / hr, .0045 );   /* 飘带、发卡远处不细过一像素 */`}`)
      .replace('#include <project_vertex>', `mat3 hv = mat3( viewMatrix ) * mat3( bh ); vFw = normalize( hv[ 2 ] ); vUp = normalize( hv[ 1 ] );
#include <project_vertex>
${hull ? `{ float k = length( modelViewMatrix[ 1 ].xyz ), w = aOut.w * .01 * ${BUST_FIT.S} * k, r = projectionMatrix[ 1 ][ 1 ] * uPx * .5 / max( .05, projectionMatrix[ 2 ][ 3 ] == 0. ? 1. : - mvPosition.z ), px = w * r;
float t = max( px, min( .95, px * 2. ) ) * smoothstep( .16, .34, px ); mvPosition.xyz += normalize( transformedNormal ) * ( t / r - ( aOut.w < .02 ? .0004 : 0. ) ); mvPosition.xyz *= 1. + .0003 / max( .3, - mvPosition.z ) + .0001; gl_Position = projectionMatrix * mvPosition; if ( px < .16 && aOut.w > .02 ) gl_Position = vec4( 0., 0., 2., 1. ); }`   /* 近处按模型宽度，中距离保住约一像素，再远收掉 */
          : 'if ( pi < 2 || brow ) { vec4 q = mvPosition; q.xyz *= .9992; gl_Position.z = ( projectionMatrix * q ).z / ( projectionMatrix * q ).w * gl_Position.w; }'   /* 五官贴着皮肤：深度往前让一点，远处不闪 */}`)
      // 低画质与远处用影图：同样按头心取
      .replace('#include <fog_vertex>', `#include <fog_vertex>
#if defined( USE_FOG ) && defined( LAMBERT )
vSrQ = vec3( ( hC.xz - srShadeL.xy * ( hC.y - srShadeL.z ) - srShadeP.xy ) * srShadeP.z, hC.y - srShadeL.z );
#endif`)
      // 影子只在头心附近取，并朝光源退开半米：自己的头发、帽子、兵器不落碎影，树荫屋影照样整头罩下来
      .replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );', 'shadowWorldPosition = vec4( hC + ( worldPosition.xyz - hC ) * .3, 1. );').replace('vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;', 'vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition; vDirectionalShadowCoord[ i ].z -= .55 * length( vec3( directionalShadowMatrix[ i ][ 0 ].z, directionalShadowMatrix[ i ][ 1 ].z, directionalShadowMatrix[ i ][ 2 ].z ) );'));
    const L0 = THREE.ShaderChunk.lights_fragment_begin, cut = L0.indexOf('getDirectionalLightInfo('), RE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
    const lights = (L0.slice(0, cut) + L0.slice(cut).replace(RE, 'bustKey( directLight, geometryNormal, geometryViewDir );')).replace('getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )', 'getHemisphereLightIrradiance( hemisphereLights[ i ], hemisphereLights[ i ].direction * .36 )').replace('getPointLightInfo( pointLight, geometryPosition, directLight )', 'getPointLightInfo( pointLight, vHc, directLight )');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
${VARY} uniform vec4 uFlash, uTint, uRs; uniform float uFade; uniform sampler2D uAtlas; uniform vec3 uRamp[ 4 ]; uniform vec2 uRe; vec3 bAmb = vec3( 0. ), bSun = vec3( 0. ), bPt = vec3( 0. ); float bLit = -1.;
${UNTONE}`)
      .replace('#include <lights_lambert_pars_fragment>', `varying vec3 vViewPosition; struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Lambert( const in IncidentLight d, const in vec3 gP, const in vec3 n, const in vec3 gV, const in vec3 gC, const in LambertMaterial material, inout ReflectedLight reflectedLight ) { bPt += d.color; }
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 gP, const in vec3 n, const in vec3 gV, const in vec3 gC, const in LambertMaterial material, inout ReflectedLight reflectedLight ) { bAmb += irradiance; }
/** 第一盏平行光是主光，定明暗；其余(界面里的补光)只添亮度 */
void bustKey( const in IncidentLight d, const in vec3 n, const in vec3 V ) {
  if ( bLit >= 0. ) { bPt += d.color * .22 * smoothstep( -.2, .5, dot( n, d.direction ) ); return; }
  vec3 up = normalize( vUp ), fw = normalize( vFw ), rt = cross( up, fw ), L = d.direction, h = vec3( dot( L, rt ), dot( L, up ), dot( L, fw ) ); float sn = h.x / max( length( h.xz ), 1e-3 );
  vec3 q = normalize( normalize( L - up * max( 0., h.y - .6 ) ) + V * .55 ); float nl = dot( n, q );   // 发、饰、后颈：偏向镜头一点，任何角度都留得住亮面
  if ( vPt < 2.5 || vPt > 5.5 ) { float a = 1.22 * sn, e = clamp( h.y, .2, .52 ), c = sqrt( 1. - e * e ); nl = mix( nl, dot( n, rt * sin( a ) * c + up * e + fw * cos( a ) * c ), smoothstep( -.5, 0., dot( n, fw ) ) ); }   // 脸
  float w = max( fwidth( nl ) * .7, .006 ), k = fwidth( vCol.a ) * .7 + .004; bLit = smoothstep( vTint.w - w, vTint.w + w, nl ) * smoothstep( .5 - k, .5 + k, vCol.a ); bSun += d.color * mix( .5, 1., smoothstep( -.75, .3, dot( L, V ) ) );   // 逆着光看：整头一起压暗，发与脸不脱节
}
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if ( uFade < .99 ) { if ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) > uFade ) discard; }`)
      .replace('#include <color_fragment>', hull ? 'vec3 alb = vCol.rgb;' : `vec3 alb = texture2D( uAtlas, vTx ).rgb;
if ( uRe.x > .5 && vPt > 2.5 && vPt < 3.5 ) { float l = dot( sqrt( alb ), vec3( .3, .59, .11 ) ), k = uRe.y * smoothstep( .02, .4, alb.r - alb.b ); vec4 q = clamp( ( l - uRs ) / max( vec4( uRs.yzw - uRs.xyz, 1. ), 1e-3 ), 0., 1. ); alb = mix( mix( mix( mix( uRamp[ 0 ], uRamp[ 1 ], q.x ), uRamp[ 2 ], q.y ), uRamp[ 3 ], q.z ), alb, k ); }   // 换发色：按明度落到 线/暗/底/高光 四档
alb *= vCol.rgb;`)
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <opaque_fragment>', `alb = mix( alb, dot( alb, vec3( .3, .59, .11 ) ) * 1.5 * uTint.rgb, uTint.a );
vec3 E = ( bAmb + bSun + bPt * .5 ) / ${E0}, wt = vTint.rgb / max( dot( vTint.rgb, vec3( .3, .59, .11 ) ), .01 ); float eL = dot( E, vec3( .3, .59, .11 ) ), eB = eL < 1. ? pow( eL, .85 ) : 1. + .06 * ( 1. - exp( 1. - eL ) ); vec3 eC = min( mix( vec3( 1. ), E / max( eL, 1e-4 ), .45 ), vec3( 1.4 ) );
alb *= pow( max( wt, vec3( .05 ) ), vec3( .45 * clamp( 1. - eL, 0., 1. ) ) );   // 越暗越往暗部的色相靠：夜里、逆光的皮肤带血色，不发灰
outgoingLight = alb * mix( vTint.rgb, vec3( 1. ), ${hull ? '1.' : 'max( bLit, 0. )'} ) * eC * eB;
${/* 有雾=世界场景(高画质时色调映射在后期做)，或直出时就用同一条曲线 */''}#if defined( USE_FOG ) || defined( SR_TONED )
outgoingLight = bustOut( outgoingLight );
#endif
outgoingLight = mix( outgoingLight, uFlash.rgb, uFlash.a );
#include <opaque_fragment>`);
    if ((s as unknown as { toneMapping: number }).toneMapping === THREE.CustomToneMapping) s.fragmentShader = '#define SR_TONED\n' + s.fragmentShader;
  };
  m.customProgramCacheKey = () => hull ? 'bust-ink' : 'bust'; return m;
}
const L3 = (c: THREE.Color) => 0.3 * Math.sqrt(c.r) + 0.59 * Math.sqrt(c.g) + 0.11 * Math.sqrt(c.b), hsl0 = { h: 0, s: 0, l: 0 };
/** 由一个底色推出 线/暗/底/高光 四档 */
export function hairRamp(hex: string): THREE.Color[] {
  const b = new THREE.Color(hex); b.getHSL(hsl0, THREE.SRGBColorSpace); const { h, s, l } = hsl0, warm = h < 0.17 || h > 0.9, k = (dh: number, ds: number, v: number) => new THREE.Color().setHSL((h + dh + 1) % 1, Math.min(1, Math.max(0, s * ds)), Math.min(0.97, Math.max(0.02, v)), THREE.SRGBColorSpace);
  return [k(warm ? -0.05 : 0.03, 0.95, l * (l > 0.5 ? 0.42 : 0.4)), k(warm && h < 0.2 ? -0.03 : 0.02, 0.92, l * 0.78), b, k(warm ? 0.02 : -0.02, 1, l + (1 - l) * 0.52)];
}
/** 表情 -> [闭眼程度, 眉抬高(头高), 眉内端下压(+)/上扬(-), 眉心靠拢]。只有 blink 一个形变，嘴暂不动 */
const FACES: Record<Face, [number, number, number, number]> = { open: [0, 0, 0, 0], closed: [1, -0.004, 0, 0], effort: [0.16, -0.012, -0.26, 0.008], hurt: [1, -0.006, 0.26, 0.012], happy: [0.3, 0.012, 0.05, 0], wow: [-0.08, 0.024, 0.08, 0], half: [0.42, -0.004, 0, 0], chant: [0.42, -0.006, -0.1, 0.004] };

/** 挂在 Skel 上的一颗头。root 加到人物模型空间(与身体网格同级) */
export class Bust {
  root = new THREE.Group(); u: MatU; /** 实际肤色(sRGB 十六进制)，身体露肤处跟它走 */ skin: string; main: THREE.SkinnedMesh; hull: THREE.SkinnedMesh; /** 只写深度的一遍，半透明时才画 */ pre: THREE.SkinnedMesh; tris: number; hullTris: number; private b: BU; private to = FACES.open; private far = false; private raw = false;
  constructor(public asset: BustAsset, pick: BustPick, sk: Skel, fem: boolean) {
    const h = asset.h, g = geoOf(asset, fem), v = (x: string) => new THREE.Color(x), base = v(h.skin), ratio = (to: string, from: THREE.Color) => { const c = v(to); return c.setRGB(c.r / from.r, c.g / from.g, c.b / from.b); }, own = h.ramp.map(v), R = pick.hair ? hairRamp(pick.hair) : own, hy = 0.5 * BUST_FIT.S + BUST_FIT.Y + (sk.dims.HEAD_Y - HEAD_Y);
    this.skin = pick.skin ?? '#' + base.getHexString();
    this.u = { uGlow: { value: 1 }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uDis: { value: 0 }, uEdge: { value: new THREE.Color('#fff') }, uFade: { value: 1 }, uFace: { value: null }, uFrame: { value: new THREE.Vector2() }, uRim: { value: 0 }, uHide: { value: 0 } };
    const ink = h.ink.map(c => new THREE.Color(...c as [number, number, number])), mats = h.mat.map(m => new THREE.Vector4(...m as [number, number, number, number])); if (pick.hair) { ink[PART.hair].copy(R[0]); const t = mats[PART.hair]; t.set(...[0, 1, 2].map(i => R[1].toArray()[i] / Math.max(0.01, R[2].toArray()[i])).map(x => Math.min(1, x * 1.05)) as [number, number, number], t.w); }
    this.b = { uAtlas: { value: asset.tex }, uMat: { value: mats }, uInk: { value: ink }, uSkinK: { value: pick.skin ? ratio(pick.skin, base) : v('#fff') }, uBrowK: { value: new THREE.Color(1, 1, 1) }, uHc: { value: new THREE.Vector4(0, hy, BUST_FIT.Z - 0.44 * BUST_FIT.S, bi('head')) }, uBlink: { value: 0 }, uBw: { value: new THREE.Vector3() }, uRamp: { value: R }, uRs: { value: new THREE.Vector4(...own.map(L3) as [number, number, number, number]) }, uRe: { value: new THREE.Vector2(pick.hair ? 1 : 0, h.accent) }, uPx: { value: 720 }, uHood: { value: 0 }, uSkin: { value: v(this.skin) } };
    if (pick.hair) this.b.uBrowK.value.setRGB(...R[1].toArray().map((x, i) => Math.min(3, x / Math.max(0.02, own[1].toArray()[i]))) as [number, number, number]);
    const mk = (geo: THREE.BufferGeometry, hull: boolean) => { const m = new THREE.SkinnedMesh(geo, bustMat(this.u, this.b, hull)); m.bind(sk.skeleton, new THREE.Matrix4()); m.boundingSphere = geo.boundingSphere!.clone(); m.castShadow = m.userData.cs = !hull; m.receiveShadow = true; this.root.add(m); return m; };
    this.pre = mk(g.main, false); this.pre.castShadow = this.pre.userData.cs = false; (this.pre.material as THREE.Material).colorWrite = false; this.main = mk(g.main, false); this.hull = mk(g.hull, true);
    const veil = () => (this.main.material as THREE.Material).transparent; Object.defineProperty(this.pre, 'visible', { get: veil, set() { /* 只看材质 */ } }); for (const m of [this.pre, this.main, this.hull]) Object.defineProperty(m, 'renderOrder', { get: () => veil() ? 0.5 : 0, set() { /* 同上 */ } });   // 外面随时会换成半透明材质：当帧就先铺深度；排在衣服之后，衣领里的脖子不透出来
    if (!sk.big) { sk.big = new THREE.Matrix4().makeScale(HOOD.k, HOOD.k, HOOD.k).setPosition(0, HOOD.y * (1 - HOOD.k), 0); sk.suit.boneInverses[sk.defs.findIndex(b => b.name === 'head')].premultiply(sk.big); } this.tris = g.tris; this.hullTris = g.hullTris; this.hull.visible = bustInk.on; const sz = new THREE.Vector2(); this.main.onBeforeRender = this.hull.onBeforeRender = r => { const t = r.getRenderTarget(); this.b.uPx.value = t ? t.height : r.getDrawingBufferSize(sz).y; };
  }
  each(f: (u: MatU) => void) { f(this.u); }
  /** 护甲带兜帽 */
  hood(on: boolean) { this.b.uHood.value = on ? 1 : 0; }
  /** 远处省掉描边 */
  thin(on: boolean) { this.far = on; }
  face(f: Face) { this.to = FACES[f]; }
  /** 陈列用：直接定住闭眼程度 */
  hold(blink: number | null) { this.raw = blink !== null; if (blink !== null) this.b.uBlink.value = blink; }
  update(dt: number) {
    this.hull.visible = bustInk.on && !this.far; if (this.raw) return; const t = this.to, k = 1 - Math.exp(-dt * 26), s = BUST_FIT.S, w = this.b.uBw.value; this.b.uBlink.value += (t[0] - this.b.uBlink.value) * k; w.x += (t[1] * s - w.x) * k; w.y += (t[2] - w.y) * k; w.z += (t[3] * s - w.z) * k;
  }
  dispose() { this.root.removeFromParent(); for (const m of [this.pre, this.main, this.hull]) (m.material as THREE.Material).dispose(); }
}
