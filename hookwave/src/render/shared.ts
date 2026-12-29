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
  pixelRatio: number;       // 输出像素比上限
  upscale: number;          // 内部分辨率 ÷ 输出分辨率（一维）；taa 关掉时直接双线性放大
  taa: boolean;             // 时间性抗锯齿 + 上采样；关掉则用 FXAA
  shadow: number;           // 近级阴影图边长，0 关闭
  /** 远近各级（不含贴身那一级）：半径（米）与每几帧更新一次 */ shadowFar: readonly (readonly [r: number, every: number])[];
  pcss: boolean;            // 贴身那一级按遮挡距离算半影
  ao: boolean;              // 屏幕空间环境光遮蔽
  planar: 0 | 2 | 3;        // 平面反射的分辨率除数，0 不做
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
  /** 固定俯视镜头专用的精简版：深水下的海床走一条短路，远处看不清的贴图减半。正式游戏不开 */ lean?: boolean;
}
export const QUALITY: Record<QualityLevel, Quality> = {
  low: { level: 'low', pixelRatio: 1, upscale: 1, taa: false, shadow: 0, shadowFar: [], pcss: false, ao: false, planar: 0, fft: 64, cascades: 2, oceanGrid: 96, ssr: 0, clouds: 0, bloom: true, godrays: false, flora: 0.3, terrain: 0.5, fx: 0.4, caustics: false, lights: 4 },
  mid: { level: 'mid', pixelRatio: 1.5, upscale: 0.67, taa: true, shadow: 1024, shadowFar: [[56, 4], [240, 12]], pcss: false, ao: false, planar: 3, fft: 128, cascades: 2, oceanGrid: 160, ssr: 18, clouds: 1, bloom: true, godrays: false, flora: 0.6, terrain: 0.75, fx: 0.7, caustics: true, lights: 8 },
  high: { level: 'high', pixelRatio: 2, upscale: 0.75, taa: true, shadow: 2048, shadowFar: [[70, 2], [480, 8]], pcss: true, ao: true, planar: 2, fft: 256, cascades: 3, oceanGrid: 224, ssr: 28, clouds: 1, bloom: true, godrays: true, flora: 1, terrain: 1, fx: 1, caustics: true, lights: 12 },
  ultra: { level: 'ultra', pixelRatio: 2, upscale: 1, taa: true, shadow: 2048, shadowFar: [[70, 2], [480, 8], [1600, 16]], pcss: true, ao: true, planar: 2, fft: 256, cascades: 3, oceanGrid: 288, ssr: 40, clouds: 2, bloom: true, godrays: true, flora: 1.4, terrain: 1.25, fx: 1.4, caustics: true, lights: 16 },
};

/** 同时起作用的局部灯上限（按画质少取）；场景里可以登记任意多盏 */
export const MAX_LIGHTS = 16;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** 全局 uniform。写入者：天空 uSun* *Amb uNight uFlash uFog* uWind uWet uSnow uAsh；海洋 uAbsorb uScatter uClarity uUnder uCaustics*；其余归引擎。别人只读 */
export const U = {
  uTime: { value: 0 },
  /** 当前这一道的像素尺寸：画世界、水、特效时是内部分辨率，画 LAYER.CRISP 时是输出分辨率。片元里 gl_FragCoord.xy / uRes 永远是对的 */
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
  // 局部灯：xyz + 半径 / rgb（线性辐射强度，已乘好跟拍）+ 水面反光的远近淡出。引擎每帧从 engine.lights 里挑最要紧的若干盏写入
  uLightPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -1e4, 0, 1)) }, uLightCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uLightN: { value: 0 },
  // 云影：R = 透过率 0..1。uv = (p.xz - uCloudShMap.xy) / uCloudShMap.z；uCloudShMap.w 为强度，0 关闭。由天空写入
  uCloudSh: { value: null as THREE.Texture | null }, uCloudShMap: { value: new THREE.Vector4(0, 0, 4000, 0) },
  // 级联阴影（引擎写，GLSL_SUN 读）：uShN 贴身一级的原始深度，uShE 各级拼成的比较采样图；uShM 世界 → 各级 0..1；uShR 各级在拼图里的偏移与缩放；uShP = 纹素边长（米）、一个纹素在本级里占多少、深度全程（米）、外缘淡出起点；
  // uShK = 远级数、贴身级方式（0 无 1 比较采样 2 半影随距离）、远级抽头数、抖动种子；uShD 阴影方向
  uShN: { value: null as THREE.Texture | null }, uShE: { value: null as THREE.Texture | null }, uShM: { value: Array.from({ length: 4 }, () => new THREE.Matrix4()) }, uShR: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 1, 1)) }, uShP: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0.1, 0.001, 100, 0.88)) }, uShK: { value: new THREE.Vector4(0, 0, 0, 0) }, uShD: { value: v3(0, 1, 0) },
  /** 水面的屏幕空间倒影开不开：不重编着色器就能关掉，临时减负用 */ uSsrOn: { value: 1 },
  /** 正在画主画面时为 1：此时不透明材质的 alpha 写反应遮罩；画立绘、缩略图、反射时为 0，alpha 照常写 1 */
  uMask: { value: 0 },
  /** 平面反射（只在 neon 与 hush 开）：见 GLSL_PLANAR */
  uPlanar: { value: null as THREE.Texture | null }, uPlanarM: { value: new THREE.Matrix4() }, uPlanarK: { value: 0 },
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

/** 自写材质用到 GLSL_LIGHTS / GLSL_SUN / GLSL_PLANAR 时，uniforms 里要么 ...U，要么把对应的这一组展开进去；漏了会因为采样器类型冲突整个画不出来 */
export const LIGHT_UNIFORMS = { uLightPos: U.uLightPos, uLightCol: U.uLightCol, uLightN: U.uLightN };
export const SUN_UNIFORMS = { uCloudSh: U.uCloudSh, uCloudShMap: U.uCloudShMap, uShN: U.uShN, uShE: U.uShE, uShM: U.uShM, uShR: U.uShR, uShP: U.uShP, uShK: U.uShK, uShD: U.uShD };
export const PLANAR_UNIFORMS = { uPlanar: U.uPlanar, uPlanarM: U.uPlanarM, uPlanarK: U.uPlanarK };

/** 局部灯：自写材质引用。localLight 返回漫反射辐照（乘反照率即可）；localSpec 返回前 n 盏的高光；waterLightSpec 是水面拉光条专用，已乘菲涅耳 */
export const GLSL_LIGHTS = /* glsl */ `
#define MAX_LIGHTS ${MAX_LIGHTS}
uniform vec4 uLightPos[MAX_LIGHTS], uLightCol[MAX_LIGHTS]; uniform int uLightN;
vec3 lightAt(int i, vec3 wp, out vec3 l) { vec4 p = uLightPos[i]; l = p.xyz - wp; float d2 = dot(l, l), q = d2 / (p.w * p.w), k = max(1.0 - q * q, 0.0); l *= inversesqrt(max(d2, 1e-4)); return uLightCol[i].rgb * (k * k / (d2 + 1.0)); }
vec3 localLight(vec3 wp, vec3 n) { vec3 s = vec3(0.0), l; for (int i = 0; i < uLightN; i++) { vec3 e = lightAt(i, wp, l); s += e * max(dot(n, l) * 0.85 + 0.15, 0.0); } return s; }
vec3 localSpec(vec3 wp, vec3 n, vec3 v, float rough, int m) { vec3 s = vec3(0.0), l; float a = max(rough * rough, 0.004), a2 = a * a; for (int i = 0; i < min(m, uLightN); i++) { vec3 e = lightAt(i, wp, l), h = normalize(l + v); float nh = max(dot(n, h), 0.0), d = nh * nh * (a2 - 1.0) + 1.0; s += e * max(dot(n, l), 0.0) * min(a2 / (3.14159 * d * d) * 0.25, 24.0); } return s; }
vec3 localSpec(vec3 wp, vec3 n, vec3 v, float rough) { return localSpec(wp, n, v, rough, MAX_LIGHTS); }
/** foot = 这个像素在水面上盖住多宽（米）；fres = 菲涅耳。不受灯的半径限制，只按 1/d² 衰减，单灯有上限，近处不炸 */
vec3 waterLightSpec(vec3 wp, vec3 n, vec3 v, float fres, float foot) {
  float r = clamp(0.05 + 0.25 * foot, 0.05, 0.22), a = r * r, a2 = a * a; vec3 s = vec3(0.0);
  for (int i = 0; i < uLightN; i++) { vec4 c = uLightCol[i]; if (c.w <= 0.0) continue; vec3 l = uLightPos[i].xyz - wp; float d2 = dot(l, l); l *= inversesqrt(max(d2, 1e-4)); float nh = max(dot(n, normalize(l + v)), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
    vec3 e = c.rgb * (c.w / (d2 + 1.0) * max(dot(n, l), 0.0) * a2 / (3.14159 * d * d) * 0.25); s += e * (12.0 / max(12.0, max(e.r, max(e.g, e.b)))); }
  return s * fres; }`;

/**
 * 太阳可见度。sunVis(世界坐标, 几何法线) = 级联阴影 × 云影，自写受光材质把直射光乘上它。
 * sunShadow 只要阴影；nearShadow 只要船、人、鱼的贴身影（水面用它乘 0.45 压散射项）；cloudShade 只要云影。
 * 级间与外缘用抖动交接，一个像素只采一级，由 TAA 抹平。画质切换不重编：抽头数与方式都走 uniform。
 */
export const GLSL_SUN = /* glsl */ `
uniform sampler2D uCloudSh; uniform vec4 uCloudShMap; uniform highp sampler2D uShN; uniform highp sampler2DShadow uShE; uniform highp mat4 uShM[4]; uniform vec4 uShR[4], uShP[4], uShK; uniform vec3 uShD;
float cloudShade(vec3 wp) { if (uCloudShMap.w <= 0.0) return 1.0; vec2 u = (wp.xz - uCloudShMap.xy) / uCloudShMap.z; return mix(1.0, texture(uCloudSh, u).r, uCloudShMap.w); }
float shNoise() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy + uShK.w, vec2(0.06711056, 0.00583715)))); }
const mat2 SH_G = mat2(-0.73736888, 0.67549029, -0.67549029, -0.73736888); // 黄金角
float shPcf(int k, vec3 p, float rot, int n) {
  vec4 r = uShR[k]; float tx = uShP[k].y * 1.6; vec2 d = vec2(cos(rot), sin(rot)); float s = 0.0, z = clamp(p.z, 0.0, 1.0);
  for (int i = 0; i < n; i++) { float q = sqrt((float(i) + 0.5) / float(n)); s += texture(uShE, vec3(clamp(p.xy + d * q * tx, vec2(0.004), vec2(0.996)) * r.zw + r.xy, z)); d = SH_G * d; }
  return s / float(n); }
float nearShadow(vec3 wp, vec3 n) {
  if (uShK.y < 0.5) return 1.0; float t = uShP[0].x, nl = dot(n, uShD); if (nl < 0.0) { n = -n; nl = -nl; } // 叶子背面也要透光，挪位置总得朝着太阳挪
  vec3 p = (uShM[0] * vec4(wp + n * t * (1.0 + 2.0 * (1.0 - nl)), 1.0)).xyz; if (any(greaterThan(abs(p.xy - 0.5), vec2(0.494)))) return 1.0;
  float rot = shNoise() * 6.2831853; if (uShK.y < 1.5) return shPcf(0, p, rot, 5);
  // 半影：先在 8 纹素内找遮挡者的平均深度，再按它离得多远决定糊多宽
  float z = clamp(p.z, 0.0, 1.0), px = uShP[0].y, zb = 0.0, c = 0.0; vec2 d0 = vec2(cos(rot), sin(rot)), d = d0;
  for (int i = 0; i < 8; i++) { float q = texture(uShN, p.xy + d * sqrt((float(i) + 0.5) / 8.0) * px * 8.0).r; if (q < z) { zb += q; c += 1.0; } d = SH_G * d; }
  if (c < 0.5) return 1.0; float w = clamp((p.z - zb / c) * uShP[0].z * 0.03 / t, 1.5, 8.0) * px, s = 0.0; d = d0;
  for (int i = 0; i < 12; i++) { s += step(z, texture(uShN, p.xy + d * sqrt((float(i) + 0.5) / 12.0) * w).r); d = SH_G * d; }
  return s / 12.0; }
float farShadow(vec3 wp, vec3 n) {
  int m = int(uShK.x); if (m < 1) return 1.0; float r = shNoise(), nl = dot(n, uShD); if (nl < 0.0) { n = -n; nl = -nl; }
  for (int k = 1; k <= m; k++) { vec3 p = (uShM[k] * vec4(wp + n * uShP[k].x * (0.8 + 1.8 * (1.0 - nl)), 1.0)).xyz; vec2 e = abs(p.xy - 0.5) * 2.0; float f = max(e.x, e.y); if (f >= 0.99 || smoothstep(uShP[k].w, 0.99, f) > r) continue; return shPcf(k, p, r * 6.2831853 * 7.0, int(uShK.z)); }
  return 1.0; }
float sunShadow(vec3 wp, vec3 n) { float a = nearShadow(wp, n); return a <= 0.0 ? 0.0 : a * farShadow(wp, n); }
float sunVis(vec3 wp, vec3 n) { return sunShadow(wp, n) * cloudShade(wp); }`;

/** 平面反射（neon 与 hush）：返回 rgb 与覆盖率 a，a=0 处照常用 skyPano。wp 取水面点，n 为水面法线，扰动按 ART 固定 0.04 */
export const GLSL_PLANAR = /* glsl */ `
uniform sampler2D uPlanar; uniform highp mat4 uPlanarM; uniform float uPlanarK;
vec4 planar(vec3 wp, vec3 n) { if (uPlanarK <= 0.0) return vec4(0.0); vec4 c = uPlanarM * vec4(wp.x, 0.0, wp.z, 1.0); vec2 u = c.xy / c.w + n.xz * 0.04; vec4 t = texture(uPlanar, u); vec2 e = smoothstep(vec2(0.0), vec2(0.03), u) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - u); return t * (e.x * e.y * uPlanarK); }`;

/** LAYER.CRISP 的片元自己比深度：返回 0..1 的可见度（四点平均，边缘不起锯齿）。z 传 gl_FragCoord.z；soft 为米，越大越柔 */
export const GLSL_CRISP = /* glsl */ `
uniform highp sampler2D uSceneDepth; uniform vec2 uRes; uniform float uNear, uFar;
float crispZ(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
float crispVis(float z, float soft) { vec2 u = gl_FragCoord.xy / uRes, o = 0.75 / uRes; float a = crispZ(z), s = 0.0; for (int i = 0; i < 4; i++) s += clamp((crispZ(texture(uSceneDepth, u + o * vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0)).r) - a) / max(soft, 1e-3) + 1.0, 0.0, 1.0); return s * 0.25; }`;

export interface PatchOpts {
  caustics?: boolean; /** 近水面湿润变暗带 */ wet?: boolean;
  /** 前 4 盏局部灯加高光：船漆、鱼、湿地 */ gloss?: boolean;
  /** 不吃局部灯（远处的树冠替身之类，省时间） */ dull?: boolean;
  /** 包裹漫反射 0..1（人与鱼 0.25） */ wrap?: number; /** 天光轮廓光强度（人与鱼 0.6） */ rim?: number;
  /** 反应遮罩：静物 0，主鱼、人、旗、叶 0.5。会自己动的东西不写就会拖影；写了 vert 或有骨骼的缺省就是 0.5 */ react?: number;
  /** 自定义顶点 / 片元注入 */ vertPars?: string; vert?: string; fragPars?: string; frag?: string; fragNormal?: string; fragEmissive?: string; uniforms?: Record<string, { value: unknown }>;
}
/** 注入的声明里若又写了一遍引擎已经声明的 uniform，就地删掉：重复声明在 WebGL2 里是编译错误 */
const BASE = /^(uTime|uWet|uSnow|uCam|uSunDir|uSkyAmb|uMask|uFog\w+|uLightPos|uLightCol|uLightN|uCloudSh|uCloudShMap|uSh[NEMRPKD])\b/;
const strip = (src: string) => src.replace(/uniform\s+((?:highp|mediump|lowp)\s+)?(\w+)\s+([^;]+);/g, (all, p: string | undefined, t: string, l: string) => { const a = l.split(',').map((x) => x.trim()), k = a.filter((x) => !BASE.test(x)); return k.length === a.length ? all : k.length ? `uniform ${p ?? ''}${t} ${k.join(', ')};` : ''; });
/**
 * 给 MeshStandardMaterial / MeshPhysicalMaterial 加上空气透视、阴影、局部灯、焦散、湿线与反应遮罩。返回同一材质。
 * 注入代码里可直接用、不可重复声明：片元 vWp uTime uWet uSnow uCam uSunDir uSkyAmb uFog*、hwN_（世界几何法线）、hwSun_（太阳可见度，光照前可再乘），开 caustics 时还有 caustics()；顶点 uTime uWind。
 * frag 插在粗糙度之后、光照之前，可改 diffuseColor roughnessFactor metalnessFactor；法线请用 fragNormal；自发光用 fragEmissive（改 totalEmissiveRadiance）。
 */
export function patchMaterial<T extends THREE.Material>(m: T, o: PatchOpts = {}): T {
  if (!(m as unknown as { isMeshStandardMaterial?: boolean }).isMeshStandardMaterial) throw new Error('patchMaterial 只支持 Standard / Physical 材质');
  const f = (x: number) => x.toFixed(3), react = o.react ?? (o.vert ? 0.5 : -1);
  const key = 'hw|' + hash([o.caustics ? 1 : 0, o.wet ? 1 : 0, o.gloss ? 1 : 0, o.dull ? 1 : 0, o.wrap ?? 0, o.rim ?? 0, react, o.vertPars, o.vert, o.fragPars, o.frag, o.fragNormal, o.fragEmissive].join('§')); // 注入代码进缓存键，避免不同模块串色
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms ?? {}); const rc = react >= 0 ? react : (s as unknown as { skinning?: boolean }).skinning ? 0.5 : 0;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;\nuniform float uTime; uniform vec2 uWind;\n${o.vertPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vert ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 w_ = vec4(transformed, 1.0);\n#ifdef USE_BATCHING\n w_ = batchingMatrix * w_;\n#endif\n#ifdef USE_INSTANCING\n w_ = instanceMatrix * w_;\n#endif\n vWp = (modelMatrix * w_).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;\nuniform float uTime, uWet, uSnow, uMask; uniform vec3 uSkyAmb;\n${GLSL_ATMOS}\n${GLSL_SUN}\n${o.dull ? '' : GLSL_LIGHTS}\n${o.caustics ? GLSL_CAUSTICS : ''}\nfloat hwSun_ = 1.0; vec3 hwN_ = vec3(0.0, 1.0, 0.0);\n${strip(o.fragPars ?? '')}`)
      // 太阳那盏灯的取值函数换成带可见度的版本：别的模块会整段替换 lights_fragment_begin，动它的文本会互相打架
      .replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n#if NUM_DIR_LIGHTS > 0\nvoid hwDir_(const in DirectionalLight d, out IncidentLight l) { getDirectionalLightInfo(d, l); l.color *= hwSun_; }\n#define getDirectionalLightInfo hwDir_\n#endif')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.wet ? 'float wet_ = 1.0 - smoothstep(0.15, 1.6, vWp.y); diffuseColor.rgb *= mix(1.0, 0.55, wet_); roughnessFactor = mix(roughnessFactor, 0.35, wet_ * 0.8);' : ''}\n${o.frag ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.fragNormal ?? ''}\nhwN_ = inverseTransformDirection(nonPerturbedNormal, viewMatrix); hwSun_ *= receiveShadow ? sunVis(vWp, hwN_) : cloudShade(vWp);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.fragEmissive ?? ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ vec3 wn_ = inverseTransformDirection(normal, viewMatrix), wv_ = normalize(uCam - vWp);\n${o.wrap ? `#if NUM_DIR_LIGHTS > 0\n{ float c_ = dot(wn_, uSunDir), w_ = ${f(o.wrap)}; reflectedLight.directDiffuse += directionalLights[0].color * hwSun_ * RECIPROCAL_PI * material.diffuseContribution * max(max(c_ + w_, 0.0) / ((1.0 + w_) * (1.0 + w_)) - max(c_, 0.0), 0.0); }\n#endif` : ''}
${o.caustics ? 'reflectedLight.directDiffuse *= caustics(vWp);' : ''}
${o.dull ? '' : 'if (uLightN > 0) { reflectedLight.directDiffuse += localLight(vWp, wn_) * material.diffuseContribution;'}${o.gloss && !o.dull ? ` float fr_ = pow(1.0 - max(dot(wn_, wv_), 0.0), 5.0); reflectedLight.directSpecular += localSpec(vWp, wn_, wv_, material.roughness, 4) * mix(material.specularColorBlended, vec3(1.0), fr_);` : ''}${o.dull ? '' : ' }'}
${o.rim ? `{ float r_ = 1.0 - max(dot(wn_, wv_), 0.0); reflectedLight.indirectSpecular += uSkyAmb * (r_ * r_ * r_ * ${f(o.rim)}); }` : ''} }`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\nif (vWp.y > 0.0) gl_FragColor.rgb = atmos(gl_FragColor.rgb, vWp);`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n#ifdef OPAQUE\ngl_FragColor.a = mix(1.0, ${f(rc)}, uMask);\n#endif`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
