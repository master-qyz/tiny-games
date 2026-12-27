/**
 * 全局着色约定（引擎创建前生效，作用于所有模块的内置材质）：
 * 1. 出图：自定义色调曲线 + 分离色调（暗部偏青、亮部偏暖）+ 微提饱和，写在 tonemapping 片段里，三档画质、所有材质一致，不加全屏 pass。
 * 2. Lambert 直射光为柔化色阶，明暗交界透一点暖色；阳光另乘一张「影图」（见 shade.ts）：低档唯一的投影来源，中高档补阴影贴图范围以外。
 * 3. 空气：雾量随距离缓升、随离地高度递减，山脚另有一层贴地岚气；雾色随仰角过渡到天色、朝太阳方向偏暖。雾在线性空间、色调映射之前混合，天空、水面、远景共用同一函数，天际线严丝合缝。
 */
import * as THREE from 'three';
const C = THREE.ShaderChunk as Record<string, string>;

// ───── 空气与影图：全部材质共享同一组 uniform 引用 ─────
export const LUX = {
  /** xyz=主光方向(世界) w=向阳散射强度 */ srSun: { value: new THREE.Vector4(0.4, 0.8, 0.3, 0) }, /** 向阳雾色 */ srFogS: { value: new THREE.Color() }, /** 仰角升高后的天色 */ srFogT: { value: new THREE.Color() },
  /** x=地面基准高 y=高度衰减 z=高处剩余雾量 w=贴地岚气 */ srFogP: { value: new THREE.Vector4(0, 0.02, 1, 0) },
  /** R=遮挡 G=遮挡×顶高 */ srShade: { value: null as THREE.Texture | null }, /** 中心 xz、1/边长、浓度(0=停用) */ srShadeP: { value: new THREE.Vector4(0, 0, 1, 0) }, /** 每米高差的水平偏移 xz、基准高、高度量程 */ srShadeL: { value: new THREE.Vector4(0, 0, 0, 64) }, /** 从中心起多远开始/完全启用 */ srShadeN: { value: new THREE.Vector2(-2, -1) },
};
/** ray=镜头指向该点的世界向量，y=该点高度，F=近雾色，R=雾距。返回 rgb=雾色 a=雾量 */
export const AIR_GLSL = `
uniform vec4 srSun, srFogP; uniform vec3 srFogS, srFogT;
vec3 srGlow( vec3 c, vec3 v, float k ){ float s = max( dot( v, srSun.xyz ), 0. ); s *= s; s *= s; k *= ( s * .45 + s * s * .55 ) * srSun.w; return c * ( 1. - k * .45 ) + srFogS * k * .62; }
vec3 srAirColor( vec3 v, vec3 F ){ return srGlow( mix( F, srFogT, smoothstep( 0., .34, v.y ) ), v, 1. ); }
vec4 srAir( vec3 ray, float y, vec3 F, vec2 R ){ float d = length( ray ), h = max( y - srFogP.x, 0. ), a = smoothstep( R.x, R.y, d ) * mix( srFogP.z, 1., exp( -h * srFogP.y ) ); a += srFogP.w * exp( -h * .085 ) * smoothstep( R.y * .12, R.y * .5, d ) * ( 1. - a ); return vec4( srAirColor( ray / d, F ), a ); }
`;
/** 色调曲线 x(x+b)/(x(cx+d)+e)：中间调不压灰，受光白面接近纸白，高光缓收 */
const T = { b: 0.2517, c: 0.9582, d: 0.1472, e: 0.3614 }, LUM = [0.27, 0.6, 0.13], SAT = 1.06, SH = [0.95, 1.005, 1.045], HI = [1.012, 1.0, 0.978];
const v3 = (a: number[]) => `vec3( ${a.map(x => x.toFixed(4)).join(', ')} )`;

if (!C.opaque_fragment.includes('SR_FOGGED')) {
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
	vec3 x = max( color * toneMappingExposure, 0. ); x = x * ( x + ${T.b} ) / ( x * ( ${T.c} * x + ${T.d} ) + ${T.e} );
	float l = dot( x, ${v3(LUM)} ); return saturate( mix( vec3( l ), x, ${SAT} ) * mix( ${v3(SH)}, ${v3(HI)}, min( l * 1.6, 1. ) ) ); }`);
  C.lights_lambert_pars_fragment = C.lights_lambert_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
    'float srNL = dot( geometryNormal, directLight.direction ); float dotNL = mix( saturate( srNL ), smoothstep( -0.14, 0.58, srNL ), 0.68 );')
    .replace('reflectedLight.directDiffuse +=', 'irradiance *= vec3( 1.0 ) + vec3( 0.16, 0.01, -0.09 ) * ( 1.0 - dotNL );\n\treflectedLight.directDiffuse +=');
  // 世界场景里的 Lambert 材质（有雾即世界；头像、图标无雾，不受影响）。雾色与雾量变化平缓，放在顶点算；影图坐标是位置的线性函数，插值无误差
  C.fog_pars_vertex += `
#if defined( USE_FOG ) && defined( LAMBERT )
  varying vec4 vSrFog; varying vec3 vSrQ; uniform vec3 fogColor; uniform float fogNear, fogFar; uniform vec4 srShadeP, srShadeL; ${AIR_GLSL}
#endif
`;
  C.fog_vertex += `
#if defined( USE_FOG ) && defined( LAMBERT )
  { vec3 srRay = mvPosition.xyz * mat3( viewMatrix ), srW = cameraPosition + srRay; vSrFog = srAir( srRay, srW.y, fogColor, vec2( fogNear, fogFar ) ); vSrQ = vec3( ( srW.xz - srShadeL.xy * ( srW.y - srShadeL.z ) - srShadeP.xy ) * srShadeP.z, srW.y - srShadeL.z ); }
#endif
`;
  C.fog_pars_fragment += `
#if defined( USE_FOG ) && defined( LAMBERT )
  varying vec4 vSrFog; varying vec3 vSrQ; uniform sampler2D srShade; uniform vec4 srShadeP, srShadeL; uniform vec2 srShadeN;
  #ifdef SR_GROUND
    #define SR_RAMP .06, .5 // 地面与草没有自遮挡之虞，影子一直贴到物件脚下
  #else
    #define SR_RAMP .15, 1.9
  #endif
  float srSunShade(){ vec2 t = texture2D( srShade, vSrQ.xy + .5 ).rg; if( t.r < .004 ) return 1.; float k = srShadeP.w * t.r * smoothstep( SR_RAMP, t.g / t.r * srShadeL.w - vSrQ.z );
    #ifdef USE_SHADOWMAP
      k *= smoothstep( srShadeN.x, srShadeN.y, length( vSrQ.xy ) );
    #endif
    return 1. - k; }
#endif
`;
  C.lights_fragment_begin = C.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#if defined( USE_FOG ) && defined( LAMBERT )\n\t\tdirectLight.color *= srSunShade();\n#endif');
  C.opaque_fragment += `
#ifdef USE_FOG
  #define SR_FOGGED
  #ifdef LAMBERT
    gl_FragColor.rgb = mix( gl_FragColor.rgb, vSrFog.rgb, vSrFog.a );
  #else
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, vFogDepth ) );
  #endif
#endif
`;
  // 自定义 ShaderMaterial 仍可照常 include fog_fragment
  C.fog_fragment = `
#if defined( USE_FOG ) && ! defined( SR_FOGGED )
  vec3 srFog = fogColor;
  #ifdef TONE_MAPPING
    srFog = toneMapping( srFog );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, linearToOutputTexel( vec4( srFog, 1.0 ) ).rgb, smoothstep( fogNear, fogFar, vFogDepth ) );
#endif
`;
  // 内置材质的 uniform 由 three 从 ShaderLib 逐份克隆；克隆后换成共享引用，每帧只改一处
  const U = THREE.UniformsUtils as { clone(u: Record<string, THREE.IUniform>): Record<string, THREE.IUniform> }, clone = U.clone;
  U.clone = u => { const o = clone(u); if (u.fogColor && u.directionalLights) Object.assign(o, LUX); return o; };
}
/**
 * 镜头透视孔：物体挡在镜头与主角之间、或贴到镜头跟前时，用抖动镂空露出主角（树冠、灌木、头顶屋檐等不参与镜头碰撞的东西）。
 * uSee=主角胸口的视空间坐标，w=1 启用。片元着色器里需有 vViewPosition；leaf=1 为枝叶，镜头钻进树冠时让得更开。
 */
/** 是否启用由世界模块决定，只在主画面绘制期间生效（头像、图标共用这些材质，不受影响） */
export const see = { on: false };
export const SEE = { uSee: { value: new THREE.Vector4(0, 0, -1, 0) } };
export const SEE_GLSL = `
uniform vec4 uSee;
void srSee( vec3 p, float keep, float leaf ){ float d = -p.z, D = -uSee.z; if( uSee.w < .5 || d > D - .7 ) return;
  float s = d / max( D, .1 ), lf = leaf * smoothstep( -3., -1.7, p.y ), hole = smoothstep( 1.1 + lf * .5, 2.7 + lf, length( p.xy - uSee.xy * s ) / max( s, .02 ) ); // 枝叶让出的窟窿更大；贴着镜头的叶子整片隐去，不留一屏网点
  float k = min( mix( keep, 1., mix( 1., hole, smoothstep( D - .7, D - 1.6, d ) ) ), smoothstep( .5 + lf * 1.4, 1.8 + lf * 3., length( p ) ) );
  if( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) > k ) discard; }
`;
/** 雾色 uniform 始终保持线性（three 默认会在直出时转 sRGB，与上面的约定冲突） */
export function makeFog(near = 60, far = 260): THREE.Fog {
  const f = new THREE.Fog('#cfe9e4', near, far); f.color.getRGB = function (t: { r: number; g: number; b: number }) { t.r = this.r; t.g = this.g; t.b = this.b; return t as never; }; return f;
}
export const EXPOSURE = 1.06;
const mixn = (a: number, b: number, t: number) => a + (b - a) * t;
/** 与着色器一致的出图函数（线性 → 显示线性） */
export const grade = (r: number, g: number, b: number): [number, number, number] => {
  const f = (v: number) => { v = Math.max(0, v * EXPOSURE); return v * (v + T.b) / (v * (T.c * v + T.d) + T.e); }, x = [f(r), f(g), f(b)], l = x[0] * LUM[0] + x[1] * LUM[1] + x[2] * LUM[2], k = Math.min(1, l * 1.6);
  return x.map((v, i) => Math.min(1, Math.max(0, mixn(l, v, SAT) * mixn(SH[i], HI[i], k)))) as [number, number, number];
};
/** 反解出图：返回经色调映射后恰好显示为 c 的线性颜色（天空、雾、水等"直接定色"的元素使用） */
export function unTone(c: THREE.Color, out = new THREE.Color()): THREE.Color {
  const t = [Math.min(c.r, 0.96), Math.min(c.g, 0.96), Math.min(c.b, 0.96)], v = [...t];
  for (let i = 0; i < 24; i++) { const m = grade(v[0], v[1], v[2]); for (let j = 0; j < 3; j++) v[j] = Math.max(0, v[j] * (0.35 + 0.65 * Math.min(4, (t[j] + 0.002) / Math.max(0.002, m[j] + 0.002)))); }
  return out.setRGB(v[0], v[1], v[2], THREE.LinearSRGBColorSpace);
}
