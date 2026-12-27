// 运行时材质：整条鱼一个程序。顶点着色器按脊柱节点弯身、摆鳍、张嘴；片元读烘好的图集 + 重复鳞片细节，再叠状态外观。
import * as THREE from 'three';
import { GLSL_TONE } from '../post/final';
import { U, patchMaterial } from '../shared';
import { NEON } from './neon.glsl';
import { fxTile, scaleTile, type TileKind } from './tiles';
export const NODES = 22;
const v4 = () => new THREE.Vector4(0, 0, 0, 0);
export interface FishUniforms {
  [k: string]: { value: unknown };
  /** 节点位置 xyz 与扭转 */ uSpA: { value: THREE.Vector4[] }; /** 节点偏航、俯仰、横缩放、竖缩放 */ uSpB: { value: THREE.Vector4[] };
  /** 鳍波相位、触须相位、步足相位、钟罩收缩 */ uPh: { value: THREE.Vector4 }; /** 左右胸鳍扑动、后收、幅度 */ uPec: { value: THREE.Vector4 };
  /** 张嘴角、鳃张、鼓胀、奇鳍收拢 */ uMo: { value: THREE.Vector4 }; /** 转轴 y z、摆幅倍率、触须倍率 */ uHi: { value: THREE.Vector4 };
  uT0: { value: THREE.Texture | null }; uT1: { value: THREE.Texture | null }; /** 鳐翼：振幅、纵向波数、相位、半翼展 */ uWi: { value: THREE.Vector4 }; uTile: { value: THREE.Texture | null }; uFxT: { value: THREE.Texture | null };
  uGlowA: { value: THREE.Vector4 }; uGlowB: { value: THREE.Vector4 }; /** 虹彩、透明、细节法线、湿滑 */ uLk: { value: THREE.Vector4 }; uEdge: { value: THREE.Vector4 };
  /** 冰、电、火、影 */ uFa: { value: THREE.Vector4 }; /** 辉光、金、灵、受击 */ uFb: { value: THREE.Vector4 }; uFade: { value: number }; /** 大鱼的近看细节：强度、贴图倍率 */ uBig: { value: THREE.Vector4 };
  /** 会动的发光花纹，见 neon.glsl.ts */ uNe: { value: THREE.Vector4 }; uNeC: { value: THREE.Vector4 }; uNeR: { value: THREE.Vector4 }; /** 珠光的两头 */ uIrA: { value: THREE.Vector3 }; uIrB: { value: THREE.Vector3 };
  /** 鱼群尾摆：振幅头、尾、波数。每条的相位 / 幅度 / 弯曲 / 明暗在 aI */ uSch: { value: THREE.Vector4 };
}
export const makeUniforms = (tile: TileKind): FishUniforms => ({
  uSpA: { value: Array.from({ length: NODES }, (_, i) => new THREE.Vector4(0, 0, i / (NODES - 1) - 0.5, 0)) }, uSpB: { value: Array.from({ length: NODES }, () => new THREE.Vector4(0, 0, 1, 1)) },
  uPh: { value: v4() }, uPec: { value: v4() }, uMo: { value: v4() }, uHi: { value: new THREE.Vector4(0, -0.4, 1, 1) }, uWi: { value: v4() }, uT0: { value: null }, uT1: { value: null }, uTile: { value: scaleTile(tile) }, uFxT: { value: fxTile() },
  uGlowA: { value: v4() }, uGlowB: { value: v4() }, uLk: { value: v4() }, uEdge: { value: v4() }, uFa: { value: v4() }, uFb: { value: v4() }, uFade: { value: 1 }, uBig: { value: v4() }, uSch: { value: v4() }, uNe: { value: v4() }, uNeC: { value: v4() }, uNeR: { value: new THREE.Vector4(0, 1, 0.8, 0.2) }, uIrA: { value: new THREE.Vector3(1, 1, 1) }, uIrB: { value: new THREE.Vector3(1, 1, 1) },
});
const VPARS = /* glsl */ `
attribute vec4 aA, aB, aD;
uniform vec4 uSpA[${NODES}], uSpB[${NODES}], uPh, uPec, uMo, uHi, uWi;
#ifdef USE_INSTANCING
attribute vec4 aI; uniform vec4 uSch; varying float vTint;
#endif
varying vec2 vFuv; varying vec4 vFd; varying vec3 vFade;
vec2 rot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
void spine(float s, out vec3 o, out mat3 R, out vec2 sc) {
  float x = clamp(s, 0.0, 1.0) * ${(NODES - 1).toFixed(1)}; int i = int(min(floor(x), ${(NODES - 2).toFixed(1)})); float f = x - float(i);
  vec4 a = mix(uSpA[i], uSpA[i + 1], f), b = mix(uSpB[i], uSpB[i + 1], f);
  float cy = cos(b.x), sy = sin(b.x), cp = cos(b.y), sp = sin(b.y), cr = cos(a.w), sr = sin(a.w);
  o = a.xyz; sc = b.zw;
  R = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp) * mat3(cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0);
}
// 返回形变后的点；n 为法线（细带为切线），w 为细带的带符号半宽
vec3 fishDeform(vec3 p, inout vec3 n, out float w) {
  float s = aA.x, ty = aA.y, fx = aA.z, ph = aA.w; w = 0.0;
  if (ty < 0.5) {
    if (aB.x != 0.0) { float a = -aB.x * uMo.x; p.yz = rot2(p.yz - uHi.xy, -a) + uHi.xy; n.yz = rot2(n.yz, -a); }
    p.xy *= 1.0 + uMo.z * fx; p += vec3(sign(p.x), 0.0, 0.0) * aB.w * uMo.y + n * aB.w * uMo.y * 0.4;
    if (uWi.x > 0.0) { float r = abs(p.x) / uWi.w, a = uWi.z - s * uWi.y - r * 0.7, k = uWi.x * pow(r, 1.7); p.y += k * (sin(a) + 0.18); n = normalize(n - vec3(sign(p.x) * k * 1.7 / max(abs(p.x), 0.02) * (sin(a) + 0.18), 0.0, -k * uWi.y * cos(a)) * sign(n.y + 1e-4) * abs(n.y)); }
  } else if (ty < 1.5) {
    vec3 d = p - aB.xyz; float fo = uMo.w * mix(1.0, 0.22, step(0.9, aA.x)); d.yz = rot2(d.yz, fo * 0.75 * sign(d.y)) * (1.0 - 0.25 * abs(fo)); p = aB.xyz + d * vec3(1.0, 1.0, 1.0);
    float k = aB.w * uHi.z * fx * fx, a = uPh.x + ph + s * 9.0; p += n * k * sin(a); n = normalize(n - vec3(0.0, 0.0, cos(a) * k * 14.0));
  } else if (ty < 2.5) {
    float sd = aB.x < 0.0 ? -1.0 : 1.0, fl = (sd > 0.0 ? uPec.x : uPec.y) + uPec.w * fx * sin(uPh.x * 1.3 - fx * 1.6); vec3 d = p - aB.xyz;
    d.xy = rot2(d.xy, fl * sd); n.xy = rot2(n.xy, fl * sd); d.xz = rot2(d.xz, uPec.z * sd); n.xz = rot2(n.xz, uPec.z * sd);
    p = aB.xyz + d + n * aB.w * uHi.z * fx * fx * sin(uPh.x + ph + fx * 2.0);
  } else if (ty < 3.5) {
    float a = uPh.y + ph - fx * 4.2; vec3 ax = aB.xyz; p += (ax * sin(a) + ax.yxz * 0.6 * cos(a * 0.83 + ph)) * pow(fx, 1.35) * uHi.w; p.z += aB.w * fx;
  } else if (ty < 4.5) {
    float a = uPh.y + ph - fx * 5.0; vec3 ax = aB.xyz; p += (ax * sin(a) + ax.yxz * 0.6 * cos(a * 0.83 + ph)) * pow(fx, 1.35) * uHi.w; w = aB.w;
  } else if (ty < 5.5) {
    float a = uPh.z + ph, sd = aB.x < 0.0 ? -1.0 : 1.0; vec3 d = p - aB.xyz; float lift = max(0.0, sin(a)) * 0.3 * fx * uHi.w; d.xz = rot2(d.xz, cos(a) * 0.32 * fx * uHi.w); d.xy = rot2(d.xy, lift * sd); n.xy = rot2(n.xy, lift * sd); p = aB.xyz + d;
  } else {
    float c = uPh.w * smoothstep(0.0, 1.0, fx + 0.25); p.xy *= 1.0 - c * aB.w; p.z += c * 0.1 * fx * aB.x; float a = uPh.y * 1.3 + ph; p.xy += normalize(p.xy + 1e-5) * sin(a) * aB.y * fx;
  }
  vec3 o; mat3 R; vec2 sc; spine(s, o, R, sc);
  vec3 q = vec3(p.xy * sc, p.z - (clamp(s, 0.0, 1.0) - 0.5));
#ifdef USE_INSTANCING
  float A = (uSch.x + uSch.y * s * s) * aI.y, a = uSch.z * s - aI.x, bend = aI.z * (0.5 - s), th = A * uSch.z * cos(a) + bend;
  q.xz = rot2(q.xz, -th); n.xz = rot2(n.xz, -th); q.x += A * sin(a) + aI.z * (s - 0.5) * (s - 0.5) * -0.5; vTint = aI.w;
#endif
  n = R * n; return o + R * q;
}`;
/** 在 transformed 上形变；细带在此展开成朝相机的四边形并钳制最小屏宽 */
const VERT = (depth: boolean) => /* glsl */ `
{ vec3 fn = normal; float fw; vec3 fp = fishDeform(position, fn, fw); vFuv = uv; vFd = aD; vFade = vec3(1.0, aA.x, aA.y < 0.5 && aD.x + aD.y > 1e-5 ? 1.0 : 0.0);
  if (aA.y > 3.5 && aA.y < 4.5) {
    mat3 M = mat3(modelMatrix); vec3 wp = (modelMatrix * vec4(fp, 1.0)).xyz;
  #ifdef USE_INSTANCING
    M = M * mat3(instanceMatrix); wp = (modelMatrix * instanceMatrix * vec4(fp, 1.0)).xyz;
  #endif
    vec3 toC = normalize((uCamV - wp) * M), sd = normalize(cross(toC, fn) + 1e-6);
    float sc = length(M[0]), px = abs(fw) * sc * projectionMatrix[1][1] * uResV.y * 0.5 / max(-(viewMatrix * vec4(wp, 1.0)).z, 0.05), k = max(1.0, 0.75 / max(px, 1e-3)); k = min(k, 40.0);
    fp += sd * fw * k; vFade.x = 1.0 / k; fn = normalize(toC * 0.75 + sd * sign(fw) * 0.65);
  }
  transformed = fp;
${depth ? '' : `#ifdef USE_INSTANCING
  fn = mat3(instanceMatrix) * fn;
#endif
  vNormal = normalize(normalMatrix * fn);`}
}`;
const FPARS = /* glsl */ `
varying vec2 vFuv; varying vec4 vFd; varying vec3 vFade; uniform sampler2D uT0, uT1, uTile, uFxT; uniform vec3 uSunCol, uSkyAmb, uScatter, uAbsorb;
uniform vec4 uGlowA, uGlowB, uLk, uEdge, uFa, uFb, uBig; uniform float uFade, uUnder;
#ifdef USE_INSTANCING
varying float vTint;
#endif
vec3 fEmit = vec3(0.0); float fMetal = 0.0, fAlpha = 1.0, fThin = 0.0; vec4 fT1, fTl; vec2 fBn = vec2(0.0);
mat3 fTbn(vec3 e, vec3 N, vec2 u) { vec3 q0 = dFdx(e), q1 = dFdy(e); vec2 s0 = dFdx(u), s1 = dFdy(u); vec3 a = cross(q1, N), b = cross(N, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)); return mat3(T * (d > 0.0 ? inversesqrt(d) : 0.0), B * (d > 0.0 ? inversesqrt(d) : 0.0), N); }
float bigH(vec2 u) { vec3 a = texture2D(uFxT, u).rgb, b = texture2D(uFxT, u.yx * 2.9 + 0.37).rgb; return a.g * 0.5 - a.b * 0.34 - b.r * 0.2 + b.g * 0.26; }
uniform vec3 uIrA, uIrB;
vec3 hueRot(vec3 c, float a) { float k = cos(a); return max(c * k + cross(vec3(0.57735), c) * sin(a) + 0.57735 * dot(vec3(0.57735), c) * (1.0 - k), 0.0); }
${NEON}`;
const FRAG = /* glsl */ `
#ifdef FISH_STUDIO
#define DAY_0 0.55
#define DAY_K 0.0
#else
#define DAY_0 0.5
#define DAY_K 1.5
#endif
vec4 t0 = texture2D(uT0, vFuv); fT1 = texture2D(uT1, vFuv); fTl = texture2D(uTile, vFd.xy); vec3 alb = t0.rgb * t0.rgb;
bool isFin = abs(vFd.w - 1.0) < 0.5 || vFd.w > 2.5; roughnessFactor = fT1.b; fMetal = isFin ? 0.0 : fT1.a; fAlpha = isFin ? fT1.a : 1.0; fThin = isFin ? 1.0 : uLk.y;
alb *= mix(1.0, 0.72 + 0.5 * fTl.b, vFd.z); alb = mix(alb, uEdge.rgb, uEdge.a * vFd.z * smoothstep(0.42, 0.12, fTl.b)); // 鳞缘压暗与描边
fMetal *= mix(1.0, 0.8 + 0.3 * fTl.a, vFd.z); roughnessFactor = clamp(roughnessFactor + (fTl.a - 0.5) * 0.16 * vFd.z, 0.06, 1.0);
if (uBig.x > 0.0 && !isFin && abs(vFd.x) + abs(vFd.y) > 1e-4) { // 几十米长的身子，烘焙贴图一个像素就是一拃。凑近时靠这一层皱褶、皮纹与旧疤撑住尺度
  vec3 m = texture2D(uFxT, vFd.xy * uBig.y * 0.21 + 0.13).rgb; vec2 u = vFd.xy * uBig.y + (m.gr - 0.5) * vec2(0.9, 0.7); float h = bigH(u); fBn = -vec2(bigH(u + vec2(0.006, 0.0)) - h, bigH(u + vec2(0.0, 0.006)) - h) * uBig.x * 9.0;
  float sc = smoothstep(0.86, 0.97, m.b) * smoothstep(0.46, 0.6, m.g); alb *= 1.0 + uBig.x * ((h - 0.24) * 1.15 + (m.g - 0.5) * 0.3); alb = mix(alb, alb * 0.7 + 0.16, sc * uBig.x * 0.6); roughnessFactor = clamp(roughnessFactor + uBig.x * (0.16 - 0.4 * h), 0.08, 1.0); }
#ifdef USE_INSTANCING
alb *= 0.82 + 0.36 * vTint;
#endif
{ float day = DAY_0 + DAY_K * clamp(dot(uSunCol, vec3(0.12, 0.16, 0.05)) * smoothstep(-0.05, 0.4, uSunDir.y), 0.0, 1.0), beat = 0.8 + 0.35 * bandAt(fract(vFade.y * 0.95 + 0.02)), up = 1.0 + 1.4 * uFb.x;
  vec3 gA = uGlowA.rgb * (uGlowA.a * day * beat * up); fEmit = (abs(vFd.w - 2.0) < 0.5 ? uGlowB.rgb * (uGlowB.a * day) : gA) * t0.a;
  if (uNe.x > 0.5 && !isFin && vFade.z > 0.99) { float v_ = fract(vFd.y / uNe.w), y_ = 2.0 * min(v_, 1.0 - v_); vec3 q_ = uNe.x < 1.5 ? neonEq(vFade.y, y_, uFb.x) : neonWave(vFade.y, y_, uFb.x);
    alb = mix(alb, alb * 0.5 + uGlowA.rgb * 0.02, q_.z * 0.55 * uNe.z); alb = mix(alb, uNeC.rgb * 0.2 + alb * 0.1, q_.y * uNe.z * 0.75); alb = mix(alb, uNeC.rgb, q_.x * uNe.z); fMetal *= 1.0 - 0.8 * q_.x; fEmit += gA * (q_.x + 0.07 * q_.y); } }
if (uFa.x + uFa.y + uFa.z + uFb.x + uFb.y > 0.0) {
  vec4 fx = texture2D(uFxT, vFd.xy * 0.31 + vFade.y * 0.7), fz = texture2D(uFxT, vFd.xy * 0.17 + vec2(uTime * 0.07, -uTime * 0.11));
  if (uFb.y > 0.0) { // 金鳞：明暗折成金的色阶，逐鳞闪动，一道流光从头走到尾
    float l = clamp(dot(alb, vec3(0.3, 0.55, 0.15)) * 1.7 + 0.12, 0.0, 1.0); vec3 g = mix(vec3(0.34, 0.105, 0.012), vec3(1.0, 0.6, 0.13), smoothstep(0.0, 0.55, l)); g = mix(g, vec3(1.0, 0.75, 0.32), smoothstep(0.5, 1.0, l));
    float band = pow(0.5 + 0.5 * sin(vFade.y * 9.0 - uTime * 1.7 + fz.g * 3.0), 9.0), tw = pow(0.5 + 0.5 * sin(uTime * (1.4 + fTl.a * 2.2) + fTl.a * 40.0), 14.0) * vFd.z;
    alb = mix(alb, g, uFb.y); if (!isFin) { fMetal = mix(fMetal, 0.92, uFb.y); roughnessFactor = mix(roughnessFactor, 0.2 + 0.14 * fTl.a, uFb.y); } fEmit += uFb.y * vec3(1.0, 0.62, 0.16) * (0.13 + band * 0.55 * (0.35 + 0.65 * fTl.b) + tw * 1.1) * (isFin ? 0.5 : 1.0);
  }
  if (uFa.z > 0.0) { float e = smoothstep(0.62, 0.95, fz.g * 0.6 + fx.r * 0.55 + uFa.z * 0.25); alb = mix(alb, vec3(0.03, 0.02, 0.018), uFa.z * 0.65 * fx.g); fEmit += uFa.z * mix(vec3(2.6, 0.35, 0.03), vec3(4.5, 1.9, 0.35), e) * e * (0.75 + 0.25 * sin(uTime * 9.0 + vFade.y * 20.0)); }
  if (uFa.x > 0.0) { float m = smoothstep(1.02 - uFa.x * 1.05, 1.15 - uFa.x * 0.55, fx.g + 0.12 * fTl.b), c = smoothstep(0.8, 0.97, fx.r) * m; alb = mix(alb, mix(vec3(0.24, 0.46, 0.64), vec3(0.6, 0.78, 0.88), fx.g), m * 0.88); alb = mix(alb, vec3(0.93, 0.97, 1.0), c); fMetal *= 1.0 - 0.7 * m; roughnessFactor = mix(roughnessFactor, mix(0.22, 0.6, fx.g), m); fEmit += vec3(0.1, 0.24, 0.34) * (m * 0.18 + c * 0.35) * uFa.x; fAlpha = mix(fAlpha, 1.0, m * 0.6); }
  if (uFa.y > 0.0) { float t = floor(uTime * 14.0), q = texture2D(uFxT, vFd.xy * 0.23 + fract(vec2(t * 0.37, t * 0.61))).b, on = step(0.25, fract(t * 0.618)); fEmit += uFa.y * vec3(0.42, 0.62, 1.7) * ((smoothstep(0.91, 0.99, q) * 5.0 + smoothstep(0.45, 0.95, q) * 0.7) * on + 0.14); }
}
diffuseColor.rgb = alb; diffuseColor.a = fAlpha;`;
const FNORM = /* glsl */ `
{ metalnessFactor = clamp(fMetal, 0.0, 1.0); mat3 tb = fTbn(-vViewPosition, normal, vFuv);
  vec2 nn = (fT1.rg * 2.0 - 1.0) + (fTl.rg * 2.0 - 1.0) * vFd.z * uLk.z * 1.1 + fBn; normal = normalize(tb * vec3(nn, sqrt(max(0.05, 1.0 - dot(nn, nn)))));
  vec3 V = normalize(vViewPosition); float nv = clamp(dot(normal, V), 0.0, 1.0);
  if (uLk.x > 0.0) { float a = sin(nv * 4.6 + (fTl.a - 0.5) * 1.7 * vFd.z + vFade.y * 5.2) * 0.7, k = uLk.x * (isFin ? 0.5 : 1.0) * (1.0 - max(uFa.x, uFb.y) * 0.9); vec3 c = hueRot(diffuseColor.rgb, a); // 虹彩：掠射角偏得多，每片鳞各偏一点
    float hi_ = max(max(c.r, c.g), c.b), gy = 1.0 - (hi_ - min(min(c.r, c.g), c.b)) / max(hi_, 1e-3); c = mix(c, hi_ * mix(uIrA, uIrB, 0.5 + 0.7 * a), gy * gy * 0.85); c *= 1.0 + 0.35 * abs(a); diffuseColor.rgb = mix(diffuseColor.rgb, c, k); metalnessFactor = mix(metalnessFactor, max(metalnessFactor, 0.5), k * 0.55); }
  roughnessFactor = max(0.05, roughnessFactor * mix(1.0, 0.72, uLk.w)); }`;
const FEMIT = /* glsl */ `
{ vec3 V = normalize(vViewPosition), L = (viewMatrix * vec4(uSunDir, 0.0)).xyz; float rim = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 3.0);
  // 薄膜与半透明的肉：背光透过来
  { float th = max(fThin, 0.1), b = isFin ? abs(dot(normal, L)) : max(dot(-normal, L), 0.0); totalEmissiveRadiance += diffuseColor.rgb * (uSunCol * hwSun_ * th * (0.12 + 0.42 * pow(max(dot(-V, L), 0.0), 3.0)) * b + uSkyAmb * th * 0.12); }
  float uw = 1.0 - smoothstep(-0.5, 0.05, vWp.y);
  if (uw > 0.0) { vec3 wl = uScatter / max(max(uScatter.r, max(uScatter.g, uScatter.b)), 1e-3); totalEmissiveRadiance += uw * (wl * 0.75 + 0.25 + diffuseColor.rgb * 0.8) * (dot(uSunCol, vec3(0.33)) * max(uSunDir.y, 0.12) * 0.3 + dot(uSkyAmb, vec3(0.33)) * 0.8 + 0.01) * pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 2.2) * exp(vWp.y * 0.05) * (isFin ? 0.25 : 0.75); } // 水下的亮边：六米内先读出轮廓，再看花纹
  totalEmissiveRadiance += fEmit * (isFin ? 1.0 : 0.38 + 0.85 * clamp(dot(normal, V), 0.0, 1.0)); // 正对的地方亮、边上暗：发光也要有体积，不能是一张剪纸
  if (uFb.x > 0.0) totalEmissiveRadiance += uFb.x * mix(uGlowA.rgb, vec3(0.6, 0.85, 1.0), uGlowA.a > 0.0 ? 0.0 : 1.0) * (rim * 2.6 + 0.22);
  totalEmissiveRadiance += uFb.w * (diffuseColor.rgb * 0.5 + (diffuseColor.rgb + vec3(0.7, 0.5, 0.4)) * rim * 1.3); }`;
// 环境光按朝向折一折：腹下暗；水下只有头顶是亮的（斯涅尔窗），四周映的是水色，银鳞侧翻时才会一闪
const AMB = /* glsl */ `
{ vec3 W = (vec4(normal, 0.0) * viewMatrix).xyz, Rv = (vec4(reflect(-normalize(vViewPosition), normal), 0.0) * viewMatrix).xyz; float uw = 1.0 - smoothstep(-0.5, 0.1, vWp.y), g = smoothstep(-0.95, 0.7, W.y), r = Rv.y;
  vec3 wc = uScatter / max(max(uScatter.r, max(uScatter.g, uScatter.b)), 1e-3); reflectedLight.indirectDiffuse *= mix(vec3(0.42, 0.45, 0.5), vec3(1.08), g) * mix(vec3(1.0), mix(wc * 0.62 + 0.2, vec3(0.95, 1.05, 1.1), g), uw);
  vec3 lo = mix(vec3(0.5), wc * 0.66 + 0.06, uw); reflectedLight.indirectSpecular *= mix(lo, vec3(1.0 + 0.9 * uw), smoothstep(mix(-0.35, 0.25, uw), mix(0.3, 0.8, uw), r)); if (isFin) reflectedLight.indirectSpecular *= 1.0 - 0.7 * uw;
  // 出水后背脊正对着亮天：镜面若照实加一层白，深蓝深紫的鱼背会灰掉。正对处压低并染上鱼自己的颜色，边上与太阳高光照旧，湿感不减
  float ew_ = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 1.6), air_ = 1.0 - uw; vec3 hu_ = diffuseColor.rgb / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.02); reflectedLight.indirectSpecular *= mix(vec3(1.0), mix(0.35 + 0.65 * hu_, vec3(1.0), ew_) * (0.7 + 0.3 * ew_), air_);
#ifdef USE_CLEARCOAT
  { vec3 Rc = (vec4(reflect(-normalize(vViewPosition), clearcoatNormal), 0.0) * viewMatrix).xyz; clearcoatSpecularIndirect *= mix(lo, vec3(1.0 + 0.9 * uw), smoothstep(mix(-0.35, 0.25, uw), mix(0.3, 0.8, uw), Rc.y)); clearcoatSpecularIndirect *= mix(1.0, 0.35 + 0.65 * ew_, air_); }
#endif
}`;
// 影与灵改的是最终颜色，插在写出之前
const FINAL = /* glsl */ `
{ vec3 V = normalize(vViewPosition); float nv = clamp(dot(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), V), 0.0, 1.0), rim = 1.0 - nv; float al = diffuseColor.a * vFade.x;
  if (vFd.w > 2.5) al = clamp(al * (0.45 + 1.3 * pow(rim, 1.6)), 0.0, 1.0); else if (uLk.y > 0.0 && !isFin) al *= mix(1.0, 0.34 + 0.66 * pow(rim, 1.4), uLk.y);
  if (uFa.w > 0.0) { outgoingLight = mix(outgoingLight, uScatter * 0.16 * (0.6 + 0.4 * nv) + uFa.w * fEmit * 0.25, uFa.w); al = mix(al, max(al, 0.88), uFa.w); }
  if (uFb.z > 0.0) { vec3 gc = uGlowA.a > 0.0 ? uGlowA.rgb : vec3(0.35, 0.8, 1.0); float r2 = pow(rim, 1.8); outgoingLight = mix(outgoingLight, gc * (r2 * 3.2 + 0.24 + 0.4 * fT1.b * r2) + fEmit * 0.5 + outgoingLight * 0.12, uFb.z); al = mix(al, al * clamp(0.2 + r2 * 1.3, 0.0, 1.0), uFb.z); }
  { float l_ = dot(outgoingLight, vec3(0.25, 0.6, 0.15)); outgoingLight = max(mix(vec3(l_), outgoingLight, 1.2), 0.0); } // 提一点艳度：鱼是画面的主角
  al *= uFade; if (al < 0.015) discard;
  if (uUnder > 0.5) { // 相机在水里时，鱼身后还没有海水只有天空；薄鳍若照常半透明就会透出一片灰白。这里先与水色混好再按不透明写
    vec3 D = normalize(vWp - uCam); float up = D.y * 0.5 + 0.5; vec3 md = (uScatter * vec3(0.8, 0.95, 1.2) + 0.012 * vec3(0.25, 0.8, 1.0) * dot(uScatter, vec3(1.0))) * (uSunCol * max(uSunDir.y, 0.05) * 0.29 + uSkyAmb * 0.9) * mix(0.8, 4.2, up * up) * exp(uAbsorb * min(vWp.y, 0.0) * 0.45);
    if (al < 0.06) discard; outgoingLight = mix(md, outgoingLight, isFin ? 1.0 - (1.0 - al) * (1.0 - al) : al); al = 1.0; }
  diffuseColor.a = al; }
#include <opaque_fragment>`;
/** coat：主鱼披一层清漆（湿）；鱼群用便宜的 Standard。studio：立绘的小渲染器，没有反应遮罩，alpha 要真的透明 */
export function skinMaterial(u: FishUniforms, o: { coat?: boolean; studio?: boolean } = {}): THREE.MeshStandardMaterial {
  const base = { side: THREE.DoubleSide, transparent: true, depthWrite: true, roughness: 0.4, metalness: 0 } as const, raw = o.coat ? new THREE.MeshPhysicalMaterial({ ...base, clearcoat: 0.6, clearcoatRoughness: 0.09 }) : new THREE.MeshStandardMaterial(base);
  const m = patchMaterial(raw, { caustics: true, gloss: true, wrap: 0.25, rim: 0.6, react: 0.5, vertPars: 'uniform vec3 uCamV; uniform vec2 uResV;' + VPARS, vert: VERT(false), fragPars: FPARS, frag: FRAG, fragNormal: FNORM, fragEmissive: FEMIT, uniforms: { ...u, uCamV: U.uCam, uResV: U.uRes } });
  if (!o.studio) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ConstantAlphaFactor; m.blendDstAlpha = THREE.ZeroFactor; m.blendAlpha = 1; } // 场景缓冲的 alpha 是时间抗锯齿的反应值，不是透明度：混合时单独写成 0.5，见 beforeDraw
  if (o.studio) m.defines = { ...m.defines, FISH_STUDIO: '' };
  m.forceSinglePass = true; const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    m.userData.live = true; prev.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', FINAL).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= isFin ? 0.3 : 1.0 - 0.6 * uFa.x;\n#endif').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + AMB);
    if (o.studio) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_TONE).replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = toScreen(gl_FragColor.rgb);').replace('#include <colorspace_fragment>', '');
  };
  m.customProgramCacheKey = () => key + '|fish' + (o.studio ? '|studio' : ''); return m;
}
/** 画之前叫一次：有时间抗锯齿的那一道写反应值 0.5，其余（倒影、环境）照常写 1 */
export const beforeDraw = (m: THREE.Material): void => { m.blendAlpha = U.uMask.value > 0 ? 0.5 : 1; };
const rest = new Map<string, THREE.Material>();
/** 鱼退场时最近一份材质留着不销毁：three 在最后一个使用者离开时会删掉着色器程序，下一条上钩又得现编，真机上会顿一下 */
export function retire(m: THREE.Material | undefined, kind: string): void { if (!m) return; if (kind !== 'depth' && !m.userData.live) { m.dispose(); return; } rest.get(kind)?.dispose(); rest.set(kind, m); }
export function depthMaterial(u: FishUniforms): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u, { uCamV: U.uCam, uResV: U.uRes }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uCamV; uniform vec2 uResV;' + VPARS).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT(true)); };
  m.customProgramCacheKey = () => 'nd-fish-depth'; return m;
}
