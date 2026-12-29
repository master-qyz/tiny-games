// 部件公用材质库：同一海域的所有岛共用一份，引用计数归零才释放。全部走 Standard 管线，与地形、船同一套光照。
import * as THREE from 'three';
import type { Engine } from '../../engine';
import { U, patchMaterial, type PatchOpts } from '../../shared';
import type { RegionDef } from '../../../core/types';
import { hash } from '../../../core/rng';
import { makeLeafAtlas, makeTiles } from './tex';

type Uni = Record<string, { value: unknown }>;
/** patchMaterial 之外再改几处 three 着色块；注入进缓存键 */
function extra<T extends THREE.Material>(m: T, rep: [string, string][]): T {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey() + '|' + hash(rep.flat().join('§'));
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r); for (const [a, b] of rep) { if (!s.fragmentShader.includes(a)) throw new Error('着色块不存在 ' + a); s.fragmentShader = s.fragmentShader.replace(a, b); } };
  m.customProgramCacheKey = () => key; return m;
}
const PARS_V = /* glsl */ `
attribute vec4 aC, aM, aL; uniform vec2 uRes; varying vec4 kC; varying vec3 kM; varying vec2 kUv; varying vec3 kN, kL;`;
const SOLID_V = /* glsl */ `
if (aC.a < 0.51) { float r_ = (1.0 - aC.a * 2.0) * 0.2, d_ = distance((modelMatrix * vec4(transformed, 1.0)).xyz, cameraPosition), m_ = 1.1 * d_ / (projectionMatrix[1][1] * uRes.y); transformed += normalize(objectNormal) * clamp(m_ - r_, 0.0, r_ * 3.0 + 0.01); } // 细杆至少占一个多像素
kC = vec4(aC.rgb, aM.w / 255.0); kM = vec3(aM.x, aM.y < 128.0 ? aM.y / 16.0 : -(aM.y - 128.0) / 8.0, aM.z / 255.0); kUv = uv; kN = normalize(mat3(modelMatrix) * objectNormal); kL = aL.rgb * aL.rgb * 4.0;`;
const SOLID_FP = /* glsl */ `
uniform highp sampler2DArray uTiles; uniform float uNight, uAsh, uTide, uSnowMin; uniform vec3 uMoss, uAlgae;
varying vec4 kC; varying vec3 kM; varying vec2 kUv; varying vec3 kN, kL; vec4 kT; float kAo; int kI;
const float RG[16] = float[16](0.9, 0.82, 0.84, 0.95, 0.62, 0.97, 0.93, 0.88, 0.86, 0.95, 0.7, 0.9, 0.86, 0.16, 0.42, 0.95);
const float BP[16] = float[16](0.006, 0.014, 0.02, 0.05, 0.09, 0.09, 0.02, 0.06, 0.05, 0.03, 0.03, 0.42, 0.5, 0.12, 0.012, 0.0);`;
const SOLID_F = /* glsl */ `
kI = int(kM.x + 0.5); kT = texture(uTiles, vec3(kUv, float(kI))); kAo = kC.a;
vec3 al_ = kC.rgb * (0.3 + kT.r * 1.4); float gm_ = kT.g;
if (kI == 6) al_ = mix(al_, vec3(0.13, 0.085, 0.06) * (0.4 + kT.r * 1.4), gm_ * 0.85);
if (kI == 14) { al_ = mix(al_, vec3(0.09, 0.2, 0.16) * (0.4 + kT.r), gm_ * 0.8); }
roughnessFactor = RG[kI];
float ms_ = kM.z > 0.004 ? smoothstep(0.42, 0.62, gm_ * 0.5 + kM.z * 0.75 + kN.y * 0.16 - 0.1) : 0.0;
al_ = mix(al_, uMoss * (0.35 + kT.r * 1.3), ms_);
float ty_ = vWp.y + (kT.a - 0.5) * 0.5 + (gm_ - 0.5) * 0.4, td_ = (1.0 - smoothstep(0.25, 0.75, ty_)) * uTide;
al_ = mix(al_, uAlgae * (0.4 + kT.r * 1.2), td_ * 0.82);
float bn_ = smoothstep(0.6, 0.72, kT.a) * (1.0 - smoothstep(0.05, 0.4, abs(ty_ + 0.1))) * uTide; al_ = mix(al_, vec3(0.3, 0.29, 0.25), bn_ * 0.7);
float wt_ = max((1.0 - smoothstep(0.5, 1.7, vWp.y + (kT.r - 0.5))) * uTide, uWet * (0.55 + 0.45 * kAo)); al_ *= mix(1.0, 0.56, wt_); roughnessFactor = mix(roughnessFactor, 0.3, wt_ * 0.75);
float sn_ = max(uSnow, uSnowMin) * smoothstep(0.38, 0.72, kN.y + (kT.a - 0.5) * 0.45) * smoothstep(0.35, 0.6, kAo) * (1.0 - td_); al_ = mix(al_, vec3(0.62, 0.68, 0.76), sn_); roughnessFactor = mix(roughnessFactor, 0.85, sn_);
al_ = mix(al_, vec3(0.085, 0.078, 0.074) * (0.7 + kT.r * 0.6), uAsh * 0.65 * smoothstep(0.3, 0.8, kN.y));
diffuseColor.rgb = al_ * mix(0.62, 1.0, kAo);`;
const BUMP = /* glsl */ `
{ float h_ = kT.a * BP[kI] * (1.0 - smoothstep(60.0, 420.0, vViewPosition.z)); vec2 dH = vec2(dFdx(h_), dFdy(h_)); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); normal = normalize(abs(dt) * normal - sign(dt) * (dH.x * r1 + dH.y * r2)); }`;
/** 自发光：纸窗与灯笼夜里才亮（0..8），值 ≥128 的常亮（熔岩、荧光）；烘焙灯光乘反照率 */
const GLOW = /* glsl */ `
{ float gn_ = kM.y >= 0.0 ? kM.y * (uNight + 0.05) : -kM.y * (0.55 + 0.45 * uNight); float nv_ = max(dot(normal, normalize(vViewPosition)), 0.0);
vec3 gc_ = kC.rgb * kT.b; if (kI == 13) { float in_ = texture(uTiles, vec3(kUv * 0.6 + normalize(vViewPosition).xy * 0.4, 13.0)).r; gc_ *= 0.14 + 1.15 * pow(1.0 - nv_, 2.0) + 0.6 * smoothstep(0.45, 0.85, in_); } else if (kI != 10) gc_ = mix(gc_ * 0.8, gc_ * 1.3 + vec3(0.22, 0.1, 0.02) * step(kC.b, kC.r), nv_ * nv_);
totalEmissiveRadiance += gc_ * gn_ * 2.2 + diffuseColor.rgb * kL * uNight; }`;
const AO_END: [string, string] = ['#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= kAo; reflectedLight.indirectSpecular *= kAo * kAo;'];

// ───── 叶片光照：半包裹漫射 + 透光 + 一点蜡质高光。比标准高光便宜，还更像叶子 ─────
const LEAF_RE = /* glsl */ `#include <lights_physical_pars_fragment>
#undef RE_Direct
void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float nl = dot(geometryNormal, directLight.direction), w = clamp(nl * 0.8 + 0.2, 0.0, 1.0), th = clamp(0.35 - nl * 0.65, 0.0, 1.0);
  vec3 ir = directLight.color * kSh; float fw = 0.4 + 0.6 * pow(clamp(dot(-geometryViewDir, directLight.direction) * 0.5 + 0.5, 0.0, 1.0), 3.0);
  reflectedLight.directDiffuse += ir * RECIPROCAL_PI * material.diffuseContribution * (w + kTr * th * fw * vec3(1.9, 1.7, 0.5));
  float s = pow(clamp(dot(geometryNormal, normalize(directLight.direction + geometryViewDir)), 0.0, 1.0), 18.0); reflectedLight.directSpecular += ir * (s * 0.035 * kWax * clamp(nl * 3.0, 0.0, 1.0));
}
#define RE_Direct RE_Direct_Leaf`;
const LEAF_MAPS = /* glsl */ `
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
irradiance += getIBLIrradiance( geometryNormal );
#endif`;
/** 顶点：先整体弯，再叶梢颤；全在世界方向上算再转回实例局部。原点到相机的距离决定淡入淡出 */
const LEAF_VP = /* glsl */ `
attribute vec4 aC, aM; uniform vec4 uFade; uniform vec3 uCam; uniform float uSway; varying vec4 kC; varying vec4 kM; varying vec2 kUv; varying vec2 kF; varying float kD;
#ifdef USE_INSTANCING_COLOR
#define kTint instanceColor
#else
#define kTint vec3(1.0)
#endif`;
const LEAF_WIND = /* glsl */ `
{
  mat4 im_ = instanceMatrix; vec3 o_ = (modelMatrix * vec4(im_[3].xyz, 1.0)).xyz; float d_ = distance(uCam, o_);
  kF = vec2(clamp((d_ - uFade.x) / (uFade.y - uFade.x), 0.0, 1.0), 1.0 - clamp((d_ - uFade.z) / (uFade.w - uFade.z), 0.0, 1.0)); kD = d_;
  float sp_ = length(uWind), ph_ = dot(o_.xz, vec2(0.071, 0.113)); vec3 wd_ = vec3(uWind.x, 0.0, uWind.y) / max(sp_, 0.1);
  vec3 lp_ = mat3(im_) * transformed; float sw_ = aM.x * aM.x, g_ = min(sp_, 24.0);
  float gust_ = sin(uTime * 0.9 - dot(o_.xz, wd_.xz) * 0.06) * 0.5 + sin(uTime * 2.1 + ph_ * 3.0) * 0.25;
  vec3 dp_ = wd_ * sw_ * g_ * uSway * (0.55 + 0.6 * gust_) + vec3(-wd_.z, 0.0, wd_.x) * sw_ * g_ * uSway * 0.25 * sin(uTime * 1.7 + ph_ * 5.0);
  dp_.y -= dot(dp_.xz, dp_.xz) * 0.09;
  float fl_ = aM.y * min(0.25 + g_ * 0.07, 1.3) * 0.16; dp_ += vec3(sin(uTime * 5.3 + lp_.x * 2.1 + ph_ * 9.0), sin(uTime * 6.7 + lp_.z * 2.7 + lp_.x + ph_ * 7.0) * 1.2, sin(uTime * 4.7 + lp_.y * 2.3 + ph_ * 4.0)) * fl_;
  transformed += (dp_ * mat3(im_)) / max(dot(im_[0].xyz, im_[0].xyz), 1e-4);
  if (kF.y <= 0.0 || kF.x <= 0.0) transformed *= 0.0;
}`;
const IGN = /* glsl */ `float ign_(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
const LEAF_FP = /* glsl */ `
uniform sampler2D uLeaf; uniform float uNight, uAsh, uSnowMin, uLeafPx; varying vec4 kC; varying vec4 kM; varying vec2 kUv; varying vec2 kF; varying float kD; float kSh, kTr, kWax; vec2 kNt; ${IGN}
vec4 leafTex(vec2 uv) { vec4 t = texture2D(uLeaf, uv); vec2 px = fwidth(uv) * uLeafPx; float m = max(0.0, 0.5 * log2(max(dot(px, px), 1e-6))); t.rgb /= max(t.a, 0.02); t.a *= 1.0 + m * 0.24; return t; }`;
const LEAF_F = /* glsl */ `
{ float dn_ = ign_(gl_FragCoord.xy); if (dn_ > kF.y * 2.0 || dn_ <= 1.0 - kF.x * 2.0) discard; }
vec4 lt_ = leafTex(kUv); if (lt_.a < 0.42) discard;
float ao_ = kM.z; diffuseColor.rgb = kC.rgb * (0.28 + lt_.r * 1.35) * mix(vec3(1.0), vec3(1.16, 1.08, 0.7), max(lt_.r - 0.62, 0.0) * 1.6);
kNt = lt_.gb * 2.0 - 1.0; kSh = mix(0.32, 1.0, ao_); kTr = 0.55 * ao_; kWax = kC.a; roughnessFactor = 0.8;
diffuseColor.rgb *= mix(1.0, 0.7, uWet);`;
const LEAF_N = /* glsl */ `
{ vec3 wn_ = normalize(vNormal); normal = normalize(wn_ + vec3(kNt, 0.0) * 0.55 * (1.0 - smoothstep(40.0, 220.0, kD) * 0.7)); vec3 up_ = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
float sn_ = max(uSnow, uSnowMin) * smoothstep(0.15, 0.6, up_.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.76), sn_ * 0.85); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.083, 0.078), uAsh * 0.6 * smoothstep(0.1, 0.7, up_.y)); }`;
const LEAF_E = /* glsl */ `totalEmissiveRadiance += kC.rgb * (0.4 + lt_.r) * kM.w * kM.w * 2.7 * (0.25 + 0.75 * uNight);`;
const LEAF_AO: [string, string] = ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(0.3, 1.0, ao_);'];

const IMP_VP = /* glsl */ `
attribute vec4 iP, iD; uniform vec4 uFade; uniform vec3 uCam; varying vec2 kUv; varying vec2 kF; varying vec3 kR, kB; varying vec3 kTi; varying float kD;`;
const IMP_V = /* glsl */ `
{ vec3 o_ = iP.xyz + modelMatrix[3].xyz; vec3 to_ = uCam - o_; float d_ = length(to_); kD = d_; float md_ = step(31.5, iD.x); vec2 fr_ = mix(uFade.xy, uFade.zw, md_); kF = vec2(clamp((d_ - fr_.x) / (fr_.y - fr_.x), 0.0, 1.0), 1.0);
  vec3 b_ = normalize(vec3(to_.x, 0.0, to_.z) + 1e-4), r_ = vec3(b_.z, 0.0, -b_.x); kB = b_; kR = r_; float sl_ = floor(iD.x - 32.0 * md_ + 0.5), mir_ = iD.y < 0.0 ? -1.0 : 1.0; kTi = vec3(abs(iD.y), iD.z, iD.w); kR *= mir_;
  kUv = (vec2(mod(sl_, 8.0), floor(sl_ / 8.0)) + clamp(uv, 0.006, 0.994)) / vec2(8.0, 4.0); float s_ = iP.w; float g_ = min(length(uWind), 24.0);
  transformed = iP.xyz + r_ * (position.x * mir_ * s_) + vec3(0.0, position.y * s_, 0.0) + vec3(uWind.x, 0.0, uWind.y) * 0.006 * position.y * position.y * s_ * (1.0 + sin(uTime * 0.9 - dot(o_.xz, uWind) / max(g_, 0.1) * 0.06));
  if (kF.x <= 0.0) transformed = iP.xyz; }`;
const IMP_FP = /* glsl */ `
uniform sampler2D uImpA, uImpN; uniform float uNight, uAsh, uSnowMin; varying vec2 kUv; varying vec2 kF; varying vec3 kR, kB; varying vec3 kTi; varying float kD; float kSh, kTr, kWax, ao_, kGl; vec3 kNw; ${IGN}`;
const IMP_F = /* glsl */ `
if (ign_(gl_FragCoord.xy) <= 1.0 - kF.x * 2.0) discard; // 前半程新的先长齐，后半程旧的才退：两套轮廓不全同，同时抖会透出天光
vec4 ia_ = texture2D(uImpA, kUv); vec2 px_ = fwidth(kUv) * vec2(2048.0, 1024.0); float cov_ = ia_.a * (1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(px_, px_), 1e-6)))); if (cov_ < 0.42) discard;
vec4 in_ = texture2D(uImpN, kUv); float ina_ = 1.0 / max(ia_.a, 0.02); vec3 ab_ = ia_.rgb * ina_; ab_ *= ab_; vec3 nn_ = vec3(in_.rg * ina_ * 2.0 - 1.0, 0.0); nn_.z = sqrt(max(0.05, 1.0 - dot(nn_.xy, nn_.xy))); kGl = in_.b * ina_; ao_ = clamp(in_.a * ina_, 0.0, 1.0);
diffuseColor.rgb = ab_ * kTi * mix(1.0, 0.7, uWet); kNw = normalize(kR * nn_.x + vec3(0.0, nn_.y, 0.0) + kB * nn_.z); roughnessFactor = 0.8; kSh = mix(0.32, 1.0, ao_); kTr = 0.5 * ao_; kWax = 0.4;
float sn_ = max(uSnow, uSnowMin) * smoothstep(0.15, 0.6, kNw.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.76), sn_ * 0.85); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.083, 0.078), uAsh * 0.6 * smoothstep(0.1, 0.7, kNw.y));`;

export interface Lib {
  q: Engine['q']; region: RegionDef; tiles: THREE.Texture; leaf: THREE.Texture;
  solid: THREE.MeshStandardMaterial; cut: THREE.MeshStandardMaterial; liquid: THREE.MeshStandardMaterial;
  /** 植物近、中、地被三套淡入淡出，同一程序 */
  leafMat: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial, THREE.MeshStandardMaterial]; /** 独木成林专用：不淡出 */ leafBig: THREE.MeshStandardMaterial; leafDepth: THREE.MeshDepthMaterial; /** 渔网投影要镂空 */ cutDepth: THREE.MeshDepthMaterial;
  imp: THREE.MeshStandardMaterial; impRT: THREE.WebGLRenderTarget; slots: Map<string, number>; fade: { a: number; b: number; g: number };
  store: Map<string, unknown>; release(): void;
}
/** 植物捕获成远景替身用的材质（两张目标：反照率、法线 xy + 自发光 + 遮蔽，均预乘） */
export const captureMat = (leaf: THREE.Texture) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uLeaf: { value: leaf } }, vertexShader: 'in vec4 aC, aM; out vec4 kC, kM; out vec2 kUv; out vec3 kN; void main(){ kC = aC; kM = aM; kUv = uv; kN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'precision highp float; uniform sampler2D uLeaf; in vec4 kC, kM; in vec2 kUv; in vec3 kN; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; void main(){ vec4 t = texture(uLeaf, kUv); t.rgb /= max(t.a, 0.02); if (t.a < 0.4) discard; vec3 c = kC.rgb * (0.28 + t.r * 1.35) * mix(vec3(1.0), vec3(1.16, 1.08, 0.7), max(t.r - 0.62, 0.0) * 1.6) ; vec3 n = normalize(kN + vec3(t.gb * 2.0 - 1.0, 0.0) * 0.4); o0 = vec4(sqrt(min(c, 1.0)), 1.0); o1 = vec4(n.xy * 0.5 + 0.5, kM.w, kM.z); }' });

const LIQ_F = /* glsl */ `
kAo = kC.a; kE = vec3(0.0); kH = 0.0;
if (kM.x < 0.5) { diffuseColor.rgb = kC.rgb; roughnessFactor = 0.06; kE = kC.rgb * max(-kM.y, 0.0); }
else if (kM.x < 1.5) {
  float s1_ = texture(uTiles, vec3(kUv.y * 0.09 - uTime * 0.62, kUv.x * 0.13, 1.0)).r, s2_ = texture(uTiles, vec3(kUv.y * 0.21 - uTime * 1.05, kUv.x * 0.31 + 0.4, 1.0)).r, br_ = texture(uTiles, vec3(kUv.x * 0.06, kUv.y * 0.02 - uTime * 0.11, 0.0)).g;
  float f_ = s1_ * 0.62 + s2_ * 0.5 + (br_ - 0.5) * 0.5, ed_ = kM.z; if (f_ + ed_ * 0.9 < 0.78) discard;
  float w_ = smoothstep(0.38, 0.74, f_ + ed_ * 0.12); diffuseColor.rgb = mix(kC.rgb, vec3(0.62, 0.68, 0.7), w_); roughnessFactor = mix(0.12, 0.6, w_); kE = vec3(0.05, 0.065, 0.075) * w_ * (1.0 - uNight) + kC.rgb * max(-kM.y, 0.0) * 0.6; kH = f_ * 0.7;
} else {
  vec2 q_ = kUv * 0.09; float sl_ = kM.z; vec2 dr_ = vec2(0.0, -1.0) * (0.008 + sl_ * 0.05); float p_ = fract(uTime * 0.1), k_ = abs(p_ - 0.5) * 2.0; vec2 wb_ = (texture(uTiles, vec3(q_ * 0.6 + uTime * 0.004, 0.0)).ga - 0.5) * 0.22;
  vec4 a1_ = texture(uTiles, vec3(q_ + wb_ + dr_ * p_ * 10.0, 12.0)), a2_ = texture(uTiles, vec3(q_ + wb_ + 0.37 + dr_ * fract(p_ + 0.5) * 10.0, 12.0)); float h_ = mix(a1_.a, a2_.a, k_), r_ = mix(a1_.r, a2_.r, k_);
  float hot_ = 1.0 - smoothstep(0.26, 0.58, h_ - sl_ * 0.16); hot_ = max(hot_, (1.0 - smoothstep(0.0, 0.5, h_)) * 1.0); diffuseColor.rgb = vec3(0.03, 0.026, 0.025) * (0.6 + r_); roughnessFactor = 0.75; kH = h_ * 1.4;
  kE = mix(vec3(0.5, 0.03, 0.004), vec3(3.4, 0.85, 0.12), hot_ * hot_) * hot_ * (1.1 + 0.25 * sin(uTime * 0.8 + kUv.x * 0.2)) + vec3(0.1, 0.012, 0.002);
}`;
const LOOK: Record<string, { moss: [number, number, number]; algae: [number, number, number]; tide: number; snow: number }> = {
  sunny: { moss: [0.045, 0.07, 0.018], algae: [0.045, 0.05, 0.018], tide: 1, snow: 0 }, stacks: { moss: [0.032, 0.062, 0.02], algae: [0.03, 0.042, 0.018], tide: 1, snow: 0 },
  ember: { moss: [0.11, 0.035, 0.014], algae: [0.03, 0.028, 0.02], tide: 0.8, snow: 0 }, rustwater: { moss: [0.075, 0.07, 0.022], algae: [0.055, 0.045, 0.016], tide: 1, snow: 0 },
  voltage: { moss: [0.028, 0.045, 0.024], algae: [0.022, 0.03, 0.022], tide: 1, snow: 0 }, neon: { moss: [0.02, 0.05, 0.055], algae: [0.015, 0.035, 0.04], tide: 1, snow: 0 },
  aurora: { moss: [0.05, 0.055, 0.035], algae: [0.03, 0.04, 0.045], tide: 0.35, snow: 0.75 }, hush: { moss: [0.04, 0.06, 0.02], algae: [0.035, 0.04, 0.02], tide: 1, snow: 0 }, skysea: { moss: [0.06, 0.09, 0.03], algae: [0.1, 0.1, 0.1], tide: 0, snow: 0 },
};
/** 静海没有日月可借，岛和树靠一圈冷银的边勾出形来；朝上的面多给一点，像天光从背后漏下来 */
export const RIM: Partial<Record<string, [number, number, number]>> = { hush: [0.135, 0.105, 0.33], voltage: [0.10, 0.12, 0.36] };
const RIM_E = ' { float rm_ = 1.0 - abs(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += uRimH * rm_ * rm_ * rm_ * (0.25 + 0.75 * max(dot(normal, viewMatrix[1].xyz), 0.0)); }';
const libs = new WeakMap<Engine, Map<string, { lib: Lib; n: number }>>();
export function getLib(engine: Engine, region: RegionDef): Lib {
  let m = libs.get(engine); if (!m) libs.set(engine, (m = new Map()));
  const hit = m.get(region.id); if (hit) { hit.n++; return hit.lib; }
  const q = engine.q, hi = q.level === 'high' || q.level === 'ultra', rt = makeTiles(engine.renderer, hi ? 512 : q.level === 'mid' ? 384 : 256), leafPx = hi ? 2048 : 1024, leaf = makeLeafAtlas(leafPx, Math.min(4, engine.renderer.capabilities.getMaxAnisotropy())), k = LOOK[region.id]!;
  const uni: Uni = { uTiles: { value: rt.texture }, uTide: { value: k.tide }, uSnowMin: { value: k.snow }, uMoss: { value: new THREE.Vector3(...k.moss) }, uAlgae: { value: new THREE.Vector3(...k.algae) }, uLeaf: { value: leaf }, uLeafPx: { value: leafPx }, uRimH: { value: new THREE.Vector3(...(RIM[region.id] ?? [0, 0, 0])) } };
  const std = (o: THREE.MeshStandardMaterialParameters, p: PatchOpts, rep: [string, string][], u: Uni = {}) => extra(patchMaterial(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...o }), { ...p, uniforms: { ...uni, ...u } }), rep);
  const solid = std({}, { caustics: q.caustics, vertPars: PARS_V, vert: SOLID_V, fragPars: SOLID_FP, frag: SOLID_F, fragNormal: q.level === 'low' ? '' : BUMP, fragEmissive: GLOW }, [AO_END]);
  // 布、网、旗：双面，随风。aM.z 是飘动量而非青苔；shadowSide 不变
  const cut = std({ side: THREE.DoubleSide }, {
    vertPars: PARS_V, vert: SOLID_V + /* glsl */ `
{ float w_ = kM.z * kM.z, sp_ = min(length(uWind), 22.0); vec3 d_ = vec3(uWind.x, 0.0, uWind.y) / max(sp_, 0.1), p_ = position; float a_ = uTime * (2.2 + sp_ * 0.28) - dot(p_, d_) * 2.4 + p_.y * 1.4;
transformed += (objectNormal * (sin(a_) + 0.4 * sin(a_ * 2.3 + 1.0)) * 0.2 + d_ * (0.5 + 0.3 * sin(uTime * 0.8 + p_.x * 0.3))) * w_ * clamp(sp_ * 0.13, 0.12, 1.5); kM.z = 0.0; }`,
    fragPars: SOLID_FP + '\nfloat kSh, kTr, kWax;', frag: `{ float ia_ = texture(uTiles, vec3(kUv, 15.0)).a; if (kM.x > 14.5 && ia_ < 0.42) discard; }` + SOLID_F + 'kSh = 1.0; kTr = 0.7; kWax = 0.0;', fragNormal: BUMP, fragEmissive: GLOW,
  }, [AO_END, ['#include <lights_physical_pars_fragment>', LEAF_RE]]);
  // 水、瀑布、熔岩共用一份：aM.x 0 池水 1 落水 2 熔岩；uv 以米计，u 横 v 顺流
  const liquid = std({ side: THREE.DoubleSide }, { vertPars: PARS_V, vert: SOLID_V, fragPars: 'uniform highp sampler2DArray uTiles; uniform float uNight; varying vec4 kC; varying vec3 kM; varying vec2 kUv; varying vec3 kN, kL; float kAo; vec3 kE; float kH;', frag: LIQ_F, fragNormal: 'if (kM.x < 0.5) { vec2 r1_ = texture(uTiles, vec3(kUv * 0.11 + uTime * vec2(0.012, 0.02), 0.0)).ga, r2_ = texture(uTiles, vec3(kUv.yx * 0.17 - uTime * vec2(0.017, 0.011), 9.0)).ga; normal = normalize(normal + vec3(r1_ + r2_ - 1.0, 0.0) * 0.09); } else { vec2 dH = vec2(dFdx(kH), dFdy(kH)); normal = normalize(normal + vec3(-dH, 0.0) * 1.2); }', fragEmissive: 'totalEmissiveRadiance += kE + diffuseColor.rgb * kL * uNight;' }, [AO_END]);
  const far = { low: 45, mid: 72, high: 130, ultra: 190 }[q.level], fade = { a: far, b: far * 2, g: { low: 60, mid: 110, high: 170, ultra: 240 }[q.level] };
  const leafM = (x: number, y: number, z: number, w: number) => std({ side: THREE.DoubleSide }, { vertPars: LEAF_VP, vert: 'kC = vec4(aC.rgb * kTint, aC.a); kM = aM; kUv = uv;' + LEAF_WIND, fragPars: LEAF_FP + '\nuniform vec3 uRimH;', frag: LEAF_F, fragNormal: LEAF_N, fragEmissive: LEAF_E + RIM_E }, [['#include <lights_physical_pars_fragment>', LEAF_RE], ['#include <lights_fragment_maps>', LEAF_MAPS], LEAF_AO], { uFade: { value: new THREE.Vector4(x, y, z, w) }, uSway: { value: 0.085 } });
  const f1 = fade.a, f2 = fade.b, g = fade.g;
  const leafMat: Lib['leafMat'] = [leafM(-2, -1, f1 * 0.96, f1), leafM(f1 * 0.96, f1, f2 * 0.975, f2), leafM(-2, -1, g * 0.72, g)], leafBig = leafM(-2, -1, 1e5, 2e5);
  const leafDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  leafDepth.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uTime: U.uTime, uWind: U.uWind, uCam: U.uCam, uLeaf: { value: leaf }, uFade: { value: new THREE.Vector4(-2, -1, 1e5, 2e5) }, uSway: { value: 0.085 } }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec2 uWind;\n${LEAF_VP}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nkUv = uv;${LEAF_WIND}`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLeaf; varying vec2 kUv;').replace('#include <map_fragment>', 'if (texture2D(uLeaf, kUv).a < 0.4) discard;'); };
  leafDepth.customProgramCacheKey = () => 'nd-leafdepth';
  const cutDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  cutDepth.onBeforeCompile = (s) => { s.uniforms.uTiles = { value: rt.texture }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; varying vec2 kUv; varying float kI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nkUv = uv; kI = aM.x;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uTiles; varying vec2 kUv; varying float kI;').replace('#include <map_fragment>', 'if (kI > 14.5 && texture(uTiles, vec3(kUv, 15.0)).a < 0.42) discard;'); };
  cutDepth.customProgramCacheKey = () => 'nd-cutdepth';
  const IW = q.lean ? 1024 : 2048, impRT = new THREE.WebGLRenderTarget(IW, IW / 2, { count: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, colorSpace: THREE.NoColorSpace });
  const imp = std({}, { vertPars: IMP_VP, vert: IMP_V, fragPars: IMP_FP + '\nuniform vec3 uRimH;', frag: IMP_F, fragNormal: 'normal = normalize((viewMatrix * vec4(kNw, 0.0)).xyz);', fragEmissive: 'totalEmissiveRadiance += diffuseColor.rgb * kGl * kGl * 1.9 * (0.25 + 0.75 * uNight);' + RIM_E }, [['#include <lights_physical_pars_fragment>', LEAF_RE], ['#include <lights_fragment_maps>', LEAF_MAPS], LEAF_AO], { uFade: { value: new THREE.Vector4(f2 * 0.975, f2, f1 * 0.96, f1) }, uImpA: { value: impRT.textures[0] }, uImpN: { value: impRT.textures[1] } });
  const lib: Lib = {
    q, region, tiles: rt.texture, leaf, solid, cut, liquid, leafMat, leafBig, leafDepth, cutDepth, imp, impRT, slots: new Map(), fade, store: new Map(),
    release() { const e = m!.get(region.id); if (!e || --e.n > 0) return; m!.delete(region.id); for (const x of [solid, cut, liquid, ...leafMat, leafBig, leafDepth, cutDepth, imp, leaf, rt, impRT]) x.dispose(); for (const v of lib.store.values()) (v as { dispose?: () => void })?.dispose?.(); },
  };
  m.set(region.id, { lib, n: 1 }); return lib;
}
