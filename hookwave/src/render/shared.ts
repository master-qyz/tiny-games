// 渲染公共件：全局 uniform、图层、画质、材质补丁。所有自写 shader 都引用同一份 U，引擎每帧只更新一次。
import * as THREE from 'three';
import type { QualityLevel } from '../core/types';
import { hash } from '../core/rng';

/** 图层：0 不透明世界（含水下的鱼、气泡等半透明，先于水绘制）；1 水面；2 水面之后的特效与半透明；3 上采样之后按输出分辨率画的细线（鱼线、准星、雨丝，片元里自己比 uSceneDepth） */
export const LAYER = { WORLD: 0, WATER: 1, FX: 2, CRISP: 3 } as const;
/** three 的图层不传给子节点，设图层一律用它 */
export const setLayer = <T extends THREE.Object3D>(o: T, l: number): T => { o.traverse((c) => c.layers.set(l)); return o; };

export interface Quality {
  level: QualityLevel;
  pixelRatio: number;       // 上限
  shadow: number;           // 阴影图边长，0 关闭
  fft: number;              // FFT 边长
  cascades: 1 | 2 | 3;
  oceanGrid: number;        // 海面网格密度（径向分段）
  ssr: number;              // 水面屏幕空间反射步数，0 关闭
  clouds: 0 | 1 | 2;        // 0 二维云 1 低分辨率体积云 2 高
  bloom: boolean; godrays: boolean;
  flora: number;            // 植被密度倍率
  terrain: number;          // 地形网格密度倍率
  fx: number;               // 粒子倍率
  caustics: boolean;
  lights: 4 | 8 | 12 | 16;  // 局部灯盏数
}
export const QUALITY: Record<QualityLevel, Quality> = {
  low: { level: 'low', pixelRatio: 1, shadow: 0, fft: 64, cascades: 2, oceanGrid: 96, ssr: 0, clouds: 0, bloom: false, godrays: false, flora: 0.3, terrain: 0.5, fx: 0.4, caustics: false, lights: 4 },
  mid: { level: 'mid', pixelRatio: 1.25, shadow: 1024, fft: 128, cascades: 2, oceanGrid: 160, ssr: 18, clouds: 1, bloom: true, godrays: false, flora: 0.6, terrain: 0.75, fx: 0.7, caustics: true, lights: 8 },
  high: { level: 'high', pixelRatio: 1.5, shadow: 2048, fft: 256, cascades: 3, oceanGrid: 224, ssr: 28, clouds: 1, bloom: true, godrays: true, flora: 1, terrain: 1, fx: 1, caustics: true, lights: 12 },
  ultra: { level: 'ultra', pixelRatio: 2, shadow: 4096, fft: 256, cascades: 3, oceanGrid: 288, ssr: 40, clouds: 2, bloom: true, godrays: true, flora: 1.4, terrain: 1.25, fx: 1.4, caustics: true, lights: 16 },
};

/** 同时起作用的局部灯上限（按画质少取）；场景里可以登记任意多盏 */
export const MAX_LIGHTS = 16;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** 全局 uniform。写入者：天空 uSun* *Amb uNight uFlash uFog* uWind uWet uSnow uAsh；海洋 uAbsorb uScatter uClarity uUnder uCaustics*；其余归引擎。别人只读 */
export const U = {
  uTime: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) },
  uCam: { value: v3() },
  uNear: { value: 0.1 }, uFar: { value: 20000 },
  // 光
  uSunDir: { value: v3(0.4, 0.7, 0.3).normalize() }, // 主光方向（白天太阳、夜里月亮）
  uSunCol: { value: v3(3, 2.8, 2.4) },               // 主光辐照（线性，含强度）
  uSkyAmb: { value: v3(0.35, 0.5, 0.7) }, uGndAmb: { value: v3(0.2, 0.2, 0.18) },
  uNight: { value: 0 },                              // 0 白天 1 夜
  uFlash: { value: 0 },                              // 闪电瞬时亮度
  // 空气透视
  uFogCol: { value: v3(0.6, 0.72, 0.85) }, uFogSun: { value: v3(0.9, 0.75, 0.55) }, uFogDen: { value: 0.00015 }, uFogHeight: { value: 400 },
  /** 天边颜色的方位变化：uFogDir.xz 指向日落（出）方位，y 为朝日光瓣的锐度；uFogBack 是背日一侧。由天空写入，atmosCol() 使用 */
  uFogDir: { value: v3(0, 6, 0) }, uFogBack: { value: v3(0.6, 0.72, 0.85) },
  /** 全天景（含云、月、极光与银河，方位 × 仰角，带 mip），倒影可直接取：见 GLSL_SKYPANO */
  uSkyPano: { value: null as THREE.Texture | null },
  // 天气
  uWind: { value: new THREE.Vector2(1, 0) },         // 方向 × 强度（m/s）
  uWet: { value: 0 }, uSnow: { value: 0 }, uAsh: { value: 0 },
  // 水体
  uAbsorb: { value: v3(0.3, 0.06, 0.045) }, uScatter: { value: v3(0.01, 0.1, 0.14) }, uClarity: { value: 40 },
  uUnder: { value: 0 },                              // 相机在水下的程度 0..1
  uCaustics: { value: null as THREE.Texture | null }, uCausticsAmt: { value: 0.0 },
  // 音乐：x 底鼓 y 军鼓与拍手 z 高频与镲 w 旋律，0..1，衰减平滑；由主循环从 AudioApi.bands() 写入，静音时也按 bpm 给出温和的脉动。霓虹、鱼身发光纹、音箱、旗、荧光海都可以吃它
  uBeat: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** 帧序号与蓝噪声（128² RGBA8，平铺），做抖动采样用：texelFetch(uBlue, (ivec2(gl_FragCoord.xy) + ivec2(uFrame * 5, uFrame * 7)) & 127, 0) */
  uFrame: { value: 0 }, uBlue: { value: null as THREE.Texture | null },
  // 局部灯：xyz + 半径 / rgb（线性辐射强度）+ 吃哪个频段（0 不吃，1..4 = uBeat.xyzw）。引擎每帧从 engine.lights 里挑最要紧的若干盏写入
  uLightPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -1e4, 0, 1)) }, uLightCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uLightN: { value: 0 },
  // 云影：R = 透过率 0..1。uv = (p.xz - uCloudShMap.xy) / uCloudShMap.z；uCloudShMap.w 为强度，0 关闭。由天空写入
  uCloudSh: { value: null as THREE.Texture | null }, uCloudShMap: { value: new THREE.Vector4(0, 0, 4000, 0) },
  // 场景缓冲（水与特效阶段可读）
  uSceneCol: { value: null as THREE.Texture | null }, uSceneDepth: { value: null as THREE.Texture | null },
  uInvProj: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uInvView: { value: new THREE.Matrix4() }, uView: { value: new THREE.Matrix4() },
};
export type SharedUniforms = typeof U;

/**
 * 空气透视：任何自写材质最后都应过一遍 atmos()。仅对水面以上的片元生效（水下的介质由水面 shader 与水下后期处理）。
 * 天空在地平线处用的是同一个 atmosCol()，所以远岛、海面与天边必然同色收口。
 */
export const GLSL_ATMOS = /* glsl */ `
uniform vec3 uCam, uSunDir, uFogCol, uFogSun, uFogBack, uFogDir; uniform float uFogDen, uFogHeight;
vec3 atmosCol(vec3 rd) {
  float c = dot(rd.xz, uFogDir.xz) / max(length(rd.xz), 1e-3);
  return c > 0.0 ? mix(uFogCol, uFogSun, pow(c, max(uFogDir.y, 1.0))) : mix(uFogCol, uFogBack, c * c);
}
vec3 atmos(vec3 col, vec3 wp) {
  vec3 d = wp - uCam; float l = length(d);
  float a = max(uCam.y, 0.0), k = 1.0 / uFogHeight, dy = max(wp.y, 0.0) - a; // 指数高度雾沿视线积分
  float ea = exp(-a * k), f = abs(dy) < 0.5 ? ea : (ea - exp(-(a + dy) * k)) / (dy * k);
  return mix(col, atmosCol(d / max(l, 1e-3)), 1.0 - exp(-l * uFogDen * clamp(f, 0.0, 1.0)));
}`;
/** 水面倒影取天色：skyPano(反射方向, lod)。lod 0 最清楚，粗糙水面用 2~4；d.y<0 自动按地平线取 */
export const GLSL_SKYPANO = /* glsl */ `
uniform sampler2D uSkyPano;
vec3 skyPano(vec3 d, float lod) { float e = clamp(asin(clamp(d.y, 0.0, 1.0)) * 0.63661977, 0.0, 1.0); return textureLod(uSkyPano, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, (sqrt(0.1225 + 2.6 * e) - 0.35) / 1.3), lod).rgb; }`;
/** 焦散：水面以下的受光表面用 caustics(wp, n) 乘到直射光上 */
export const GLSL_CAUSTICS = /* glsl */ `
uniform sampler2D uCaustics; uniform float uCausticsAmt;
float caustics(vec3 wp) {
  if (uCausticsAmt <= 0.0 || wp.y > 0.3) return 1.0;
  vec2 p = wp.xz + uSunDir.xz / max(uSunDir.y, 0.25) * wp.y;
  float c = min(texture2D(uCaustics, p * 0.045 + uTime * vec2(0.011, 0.007)).r, texture2D(uCaustics, p * 0.038 - uTime * vec2(0.009, 0.012)).r);
  return 1.0 + (c * 3.2 - 0.75) * uCausticsAmt * exp(wp.y * 0.045) * (1.0 - smoothstep(-0.4, 0.3, wp.y));
}`;

/** 局部灯：自写材质引用。localLight 返回漫反射辐照（乘反照率即可），localSpec 返回高光（水面、金属、湿地拉出光条用） */
export const GLSL_LIGHTS = /* glsl */ `
#define MAX_LIGHTS ${MAX_LIGHTS}
uniform vec4 uLightPos[MAX_LIGHTS], uLightCol[MAX_LIGHTS], uBeat; uniform int uLightN;
vec3 lightAt(int i, vec3 wp, out vec3 l) { vec4 p = uLightPos[i], c = uLightCol[i]; l = p.xyz - wp; float d2 = dot(l, l), k = clamp(1.0 - d2 * d2 / (p.w * p.w * p.w * p.w), 0.0, 1.0); l *= inversesqrt(max(d2, 1e-4)); float b = c.w < 0.5 ? 1.0 : 0.55 + 0.75 * (c.w < 1.5 ? uBeat.x : c.w < 2.5 ? uBeat.y : c.w < 3.5 ? uBeat.z : uBeat.w); return c.rgb * (k * k / (d2 + 1.0) * b); }
vec3 localLight(vec3 wp, vec3 n) { vec3 s = vec3(0.0), l; for (int i = 0; i < MAX_LIGHTS; i++) { if (i >= uLightN) break; vec3 e = lightAt(i, wp, l); s += e * max(dot(n, l), 0.0); } return s; }
vec3 localSpec(vec3 wp, vec3 n, vec3 v, float rough) { vec3 s = vec3(0.0), l; float a = max(rough * rough, 0.002), a2 = a * a; for (int i = 0; i < MAX_LIGHTS; i++) { if (i >= uLightN) break; vec3 e = lightAt(i, wp, l), h = normalize(l + v); float nh = max(dot(n, h), 0.0), d = nh * nh * (a2 - 1.0) + 1.0; s += e * max(dot(n, l), 0.0) * a2 / (3.14159 * d * d) * 0.25; } return s; }`;
/** 太阳可见度：级联阴影 × 云影。自写受光材质把直射光乘上 sunVis(世界坐标, 法线)；只要云影用 cloudShade(世界坐标) */
export const GLSL_SUN = /* glsl */ `
uniform sampler2D uCloudSh; uniform vec4 uCloudShMap;
float cloudShade(vec3 wp) { if (uCloudShMap.w <= 0.0) return 1.0; vec2 u = (wp.xz - uCloudShMap.xy) / uCloudShMap.z; return mix(1.0, texture2D(uCloudSh, u).r, uCloudShMap.w); }
float sunVis(vec3 wp, vec3 n) { return cloudShade(wp); }`;

export interface PatchOpts { caustics?: boolean; /** 近水面湿润变暗带 */ wet?: boolean; /** 自定义顶点 / 片元注入 */ vertPars?: string; vert?: string; fragPars?: string; frag?: string; fragNormal?: string; fragEmissive?: string; uniforms?: Record<string, { value: unknown }> }
/**
 * 给 MeshStandardMaterial / MeshPhysicalMaterial 加上空气透视、焦散、湿线。返回同一材质。
 * 注入代码里可直接用、不可重复声明：片元 vWp uTime uWet uSnow uCam uSunDir uFog*（开 caustics 时还有 caustics()）；顶点 uTime uWind。
 * frag 插在粗糙度之后、光照之前，可改 diffuseColor roughnessFactor metalnessFactor；法线请用 fragNormal；自发光用 fragEmissive（改 totalEmissiveRadiance）。
 */
export function patchMaterial<T extends THREE.Material>(m: T, o: PatchOpts = {}): T {
  if (!(m as unknown as { isMeshStandardMaterial?: boolean }).isMeshStandardMaterial) throw new Error('patchMaterial 只支持 Standard / Physical 材质');
  const key = 'nd|' + hash([o.caustics ? 1 : 0, o.wet ? 1 : 0, o.vertPars, o.vert, o.fragPars, o.frag, o.fragNormal, o.fragEmissive].join('§')); // 注入代码进缓存键，避免不同模块串色
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms ?? {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;\nuniform float uTime; uniform vec2 uWind;\n${o.vertPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vert ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 w_ = vec4(transformed, 1.0);\n#ifdef USE_BATCHING\n w_ = batchingMatrix * w_;\n#endif\n#ifdef USE_INSTANCING\n w_ = instanceMatrix * w_;\n#endif\n vWp = (modelMatrix * w_).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;\nuniform float uTime, uWet, uSnow;\n${GLSL_ATMOS}\n${o.caustics ? GLSL_CAUSTICS : ''}\n${o.fragPars ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.wet ? 'float wet_ = 1.0 - smoothstep(0.15, 1.6, vWp.y); diffuseColor.rgb *= mix(1.0, 0.55, wet_); roughnessFactor = mix(roughnessFactor, 0.35, wet_ * 0.8);' : ''}\n${o.frag ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.fragNormal ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.fragEmissive ?? ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${o.caustics ? 'reflectedLight.directDiffuse *= caustics(vWp);' : ''}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\nif (vWp.y > 0.0) gl_FragColor.rgb = atmos(gl_FragColor.rgb, vWp);`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
