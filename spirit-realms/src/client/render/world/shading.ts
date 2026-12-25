/**
 * 全局着色约定（引擎创建前生效，作用于所有模块的内置材质）：
 * 1. Lambert 直射光改为柔化色阶（暗部过渡更圆润，接近手绘上色）。
 * 2. 雾最浓处仍保留一成物体色，让极远山体留有剪影层次；材质可定义 SR_FOGK 宏追加雾量系数；雾在线性空间、色调映射之前混合，天空同样走色调映射，因此雾色与天际线严格一致，且后期/直出两条管线结果相同。
 */
import * as THREE from 'three';
const C = THREE.ShaderChunk as Record<string, string>;
if (!C.opaque_fragment.includes('SR_FOGGED')) {
  C.lights_lambert_pars_fragment = C.lights_lambert_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
    'float srNL = dot( geometryNormal, directLight.direction ); float dotNL = mix( saturate( srNL ), smoothstep( -0.12, 0.62, srNL ) * 0.92, 0.55 );');
  C.opaque_fragment += `
#ifdef USE_FOG
  #define SR_FOGGED
  float srFog = smoothstep( fogNear, fogFar, vFogDepth ) * mix( 1.0, 0.9, smoothstep( 70.0, 200.0, fogFar ) );
  #ifdef SR_FOGK
    srFog *= SR_FOGK;
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, srFog );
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
  float s = d / max( D, .1 ), hole = smoothstep( 1.1, 2.7, length( p.xy - uSee.xy * s ) / max( s, .02 ) ), k = min( mix( 1., hole, smoothstep( D - .7, D - 1.6, d ) ), smoothstep( .5, mix( 1.8, 4.2, leaf * smoothstep( -1.6, -.4, p.y ) ), length( p ) ) );
  if( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) > mix( keep, 1., k ) ) discard; }
`;
/** 雾色 uniform 始终保持线性（three 默认会在直出时转 sRGB，与上面的约定冲突） */
export function makeFog(near = 60, far = 260): THREE.Fog {
  const f = new THREE.Fog('#cfe9e4', near, far); f.color.getRGB = function (t: { r: number; g: number; b: number }) { t.r = this.r; t.g = this.g; t.b = this.b; return t as never; }; return f;
}
export const EXPOSURE = 1.06;
/** ACES(three 版) 正向，用于求"显示为目标色"所需的线性输入 */
const aces = (r: number, g: number, b: number): [number, number, number] => {
  const k = EXPOSURE / 0.6; r *= k; g *= k; b *= k; const f = (v: number) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const x = f(0.59719 * r + 0.35458 * g + 0.04823 * b), y = f(0.076 * r + 0.90834 * g + 0.01566 * b), z = f(0.0284 * r + 0.13383 * g + 0.83777 * b);
  return [1.60475 * x - 0.53108 * y - 0.07367 * z, -0.10208 * x + 1.10813 * y - 0.00605 * z, -0.00327 * x - 0.07276 * y + 1.07602 * z];
};
/** 反解色调映射：返回经 ACES 后恰好显示为 c 的线性颜色（天空、雾、水等"直接定色"的元素使用） */
export function unTone(c: THREE.Color, out = new THREE.Color()): THREE.Color {
  const t = [Math.min(c.r, 0.93), Math.min(c.g, 0.93), Math.min(c.b, 0.93)], v = [...t];
  for (let i = 0; i < 24; i++) { const m = aces(v[0], v[1], v[2]); for (let j = 0; j < 3; j++) v[j] = Math.max(0, v[j] * (0.35 + 0.65 * Math.min(4, (t[j] + 0.002) / Math.max(0.002, m[j] + 0.002)))); }
  return out.setRGB(v[0], v[1], v[2], THREE.LinearSRGBColorSpace);
}
