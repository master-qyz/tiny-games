import * as THREE from 'three';
import { DISSOLVE, NOISE, type MatU } from '../gear/mat';
import { E0, UNTONE } from './bust';
import { HUMAN_BONES } from './rig';

const vary = `
varying vec4 vCol;
varying vec3 vTone, vOb, vUp, vFw, vCenter, vStep;
varying vec2 vTx; varying float vInk, vHead;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
varying vec4 vShift[ NUM_DIR_LIGHT_SHADOWS ];
#endif`;
const bone = (name: string) => HUMAN_BONES.findIndex(b => b.name === name).toFixed(1);
// 在头、胸、胯三处取光，按同一比例混给整身。影坐标朝光源退开，避开自投影。
const shadow = THREE.ShaderChunk.shadowmap_vertex
  .replace(/shadowWorldPosition = worldPosition .*directionalLightShadows.*;/, 'shadowWorldPosition = vec4( center, 1. );')
  .replace('directionalShadowMatrix[ i ] * shadowWorldPosition;', `directionalShadowMatrix[ i ] * shadowWorldPosition;
    vShift[ i ] = directionalShadowMatrix[ i ] * vec4( halfBody, 0. );
    vDirectionalShadowCoord[ i ].z -= .62 * length( vec3( directionalShadowMatrix[ i ][ 0 ].z, directionalShadowMatrix[ i ][ 1 ].z, directionalShadowMatrix[ i ][ 2 ].z ) );`);
const lamps = THREE.ShaderChunk.lights_fragment_begin
  .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `{
    IncidentLight hi, lo; getPointLightInfo( pointLight, vCenter + vStep, hi ); getPointLightInfo( pointLight, vCenter - vStep, lo );
    getPointLightInfo( pointLight, vCenter, directLight ); directLight.color = ( hi.color + lo.color + directLight.color ) / 3.; }`)
  .replace('getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )', 'getHemisphereLightIrradiance( hemisphereLights[ i ], hemisphereLights[ i ].direction * .36 )')
  .replace(/getShadow\( directionalShadowMap[^;]*?vDirectionalShadowCoord\[ i \] \)/, s => '( ' + ['', ' + vShift[ i ]', ' - vShift[ i ]'].map(d => s.replace('vDirectionalShadowCoord[ i ]', 'vDirectionalShadowCoord[ i ]' + d)).join(' + ') + ' ) / 3.')
  .replace(/(getDirectionalLightInfo\([\s\S]*?)RE_Direct\( directLight,[^;]+;/, '$1keyLight( directLight, geometryNormal );');
const cel = `
varying vec3 vViewPosition;
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
vec3 env = vec3( 0. ); float lit = -1.;
void fillLight( IncidentLight d, vec3 p, vec3 n, vec3 v, vec3 c, LambertMaterial m, inout ReflectedLight r ) { env += d.color * .5; }
void ambientLight( vec3 e, vec3 p, vec3 n, vec3 v, vec3 c, LambertMaterial m, inout ReflectedLight r ) { env += e; }
#define RE_Direct fillLight
#define RE_IndirectDiffuse ambientLight
void keyLight( IncidentLight d, vec3 n ) {
  if ( lit >= 0. ) { env += d.color * .22; return; }
  vec3 L = d.direction, V = normalize( -vCenter ), up = normalize( vUp ), fw = normalize( vFw ), rt = cross( up, fw );
  float y = dot( L, up ), x = dot( L, rt ), z = dot( L, fw );
  float nl = dot( n, normalize( normalize( L - up * max( 0., y - .6 ) ) + V * .55 ) );
  if ( vHead > .5 ) {
    float a = 1.22 * x / max( length( vec2( x, z ) ), .001 ), e = clamp( y, .2, .52 ), c = sqrt( 1. - e * e );
    nl = mix( nl, dot( n, rt * sin( a ) * c + up * e + fw * cos( a ) * c ), smoothstep( -.5, 0., dot( n, fw ) ) );
  }
  float w = max( .006, fwidth( nl ) * .7 ), t = mix( -.06, -.15, vHead );
  lit = smoothstep( t - w, t + w, nl ) * step( .5, vCol.a );
  env += d.color * mix( .5, 1., smoothstep( -.75, .3, dot( L, V ) ) );
}`;
export function avatarMat(u: MatU, atlas: THREE.Texture, hull: boolean) {
  const m = new THREE.MeshLambertMaterial({ side: hull ? THREE.BackSide : THREE.FrontSide, shadowSide: THREE.DoubleSide });
  m.customProgramCacheKey = () => hull ? 'avatar-ink' : 'avatar';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uAura: { value: new THREE.Vector4(1, 1, 1, 0) }, uClad: { value: 0 } }, u, { uAtlas: { value: atlas } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
${vary}
attribute vec3 aCol, aTone, aFx;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vTone = aTone * 4.; vInk = aFx.y; vOb = position; vTx = uv; vCol = vec4( aCol, aFx.x / 255. ); vHead = aFx.z;
mat4 head = getBoneMatrix( ${bone('head')} );
vec3 top = ( head * vec4( 0., 1.578, -.015, 1. ) ).xyz, base = ( getBoneMatrix( ${bone('hips')} ) * vec4( 0., .915, 0., 1. ) ).xyz;
vec3 center = ( top + base ) * .5, halfBody = ( top - base ) * .5;
vFw = mat3( viewMatrix ) * head[ 2 ].xyz; vUp = mat3( viewMatrix ) * head[ 1 ].xyz;
vCenter = ( viewMatrix * vec4( center, 1. ) ).xyz; vStep = mat3( viewMatrix ) * halfBody;
${hull ? 'transformed += normal * ( aFx.y / 32768. );' : ''}`)
      .replace('#include <shadowmap_vertex>', shadow)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
#ifdef USE_FOG
vSrQ = vec3( ( center.xz - srShadeL.xy * ( center.y - srShadeL.z ) - srShadeP.xy ) * srShadeP.z, center.y - srShadeL.z );
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
${vary}
uniform vec4 uFlash, uTint, uAura; uniform float uDis, uFade, uClad; uniform vec3 uEdge; uniform sampler2D uFace, uAtlas; uniform vec2 uFrame;
${NOISE}
${UNTONE}`)
      .replace('#include <lights_lambert_pars_fragment>', cel)
      .replace('#include <lights_fragment_begin>', lamps)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + DISSOLVE)
      .replace('#include <color_fragment>', hull ? 'if ( vInk < .5 ) discard; vec3 alb = vCol.rgb * vec3( .13, .09, .15 ) + vec3( .009, .005, .011 );' : `
vec3 alb = vCol.rgb;
if ( vHead > .5 ) {
  vec4 f = texture2D( uFace, uFrame + vec2( .25, .5 ) * clamp( vec2( vTx.x, 1. - vTx.y ), .005, .995 ) );
  alb = mix( alb, f.rgb, f.a * step( .001, vTx.x + vTx.y ) );
} else if ( vTx.x + vTx.y > .0 ) { vec4 d = texture2D( uAtlas, vTx ); alb = mix( alb, d.rgb, d.a * ( 1. - uClad * smoothstep( 1.03, 1.09, vOb.y ) * smoothstep( .19, .15, abs( vOb.x ) ) ) ); /* 胸背甲罩着的那块，衣服上的徽记先隐去，铭文才干净 */ }`)
      .replace('#include <opaque_fragment>', `
// 甲片下的衣襟、肩带与白衣反差太大，隔着半透明的胸甲像多出几道裂缝
if ( uClad > .001 && vHead < .5 ) { float r = smoothstep( 1.06, 1.14, vOb.y ) * ( 1. - smoothstep( 1.31, 1.38, vOb.y ) ) * ( 1. - smoothstep( .10, .145, abs( vOb.x ) ) ); alb = mix( alb, mix( vec3( .38 ), uAura.rgb, .18 ), .52 * r * uClad ); }
alb = mix( alb, dot( alb, vec3( .3, .59, .11 ) ) * 1.5 * uTint.rgb, uTint.a );
vec3 E = env / ${E0}, tint = max( vTone, vec3( .0001 ) );
float eL = dot( E, vec3( .3, .59, .11 ) ), eB = eL < 1. ? pow( eL, .85 ) : 1. + .06 * ( 1. - exp( 1. - eL ) );
vec3 eC = min( mix( vec3( 1. ), E / max( eL, 1e-4 ), .45 ), vec3( 1.4 ) );
alb *= pow( tint / dot( tint, vec3( .3, .59, .11 ) ), vec3( .45 * clamp( 1. - eL, 0., 1. ) ) );
outgoingLight = alb * mix( tint, vec3( 1. ), ${hull ? '1.' : 'max( lit, 0. )'} ) * eC * eB;${hull ? '' : `
if ( abs( vCol.a - .784 ) < .02 ) outgoingLight = alb * 1.3;`}
#if defined( USE_FOG ) || defined( SR_TONED )
outgoingLight = bustOut( outgoingLight );
#endif
// 身上的灵甲照过来的光：轮廓一圈同色的边光，往里很快收住，脸和衣服的本色不动；描边本身也被照亮
if ( uAura.w > .003 ) { ${hull ? 'outgoingLight = mix( outgoingLight, mix( uAura.rgb, vec3( 1. ), .25 ) * 1.25, min( 1., uAura.w * .9 ) * ( 1. - smoothstep( 1.44, 1.5, vOb.y ) ) ); /* 头发上的描边不照亮，免得发丝间一粒粒白点 */' : `float aR = 1. - max( dot( normal, normalize( vViewPosition ) ), 0. ); outgoingLight = mix( outgoingLight, mix( uAura.rgb, vec3( 1. ), .28 ) * 1.05, min( 1., uAura.w ) * smoothstep( .5, .8, aR ) * mix( .72, .36, vHead ) );`} }
outgoingLight = mix( outgoingLight, uFlash.rgb, uFlash.a ) + uEdge * dE * 2.2;
#include <opaque_fragment>`);
    if ((s as unknown as { toneMapping: number }).toneMapping === THREE.CustomToneMapping) s.fragmentShader = '#define SR_TONED\n' + s.fragmentShader;
  };
  return m;
}
