// 特效公共件：uniform、着色器片段、材质工厂、随机与向量小工具。
import * as THREE from 'three';
import { GLSL_ATMOS, U } from '../shared';
import { GLSL_SUB, SUB } from './sub';

export type V3 = THREE.Vector3;
export type C3 = [number, number, number];
/** uNow 为特效自己的时钟（引擎时间减去纪元），长时间游玩后着色器里仍有毫秒精度 */
export const FXU = { uNow: { value: 0 }, uAtlas: { value: null as THREE.Texture | null }, uBed: { value: 20 }, uGlowSea: { value: new THREE.Vector3() }, /** 自发光补偿 = 1/曝光适应：夜里曝光抬高两倍多，贴纸与光带不跟着压就全是白 */ uGain: { value: 1 } };

export const GLSL_LIGHT = /* glsl */ `
uniform vec3 uSunCol, uSkyAmb, uGndAmb, uAbsorb; uniform float uFlash, uUnder, uBed, uGain;
${GLSL_ATMOS}
#ifdef UNDER
${GLSL_SUB}
#endif
// 白水、雾气的受光：环境 + 漫射 + 迎光时透亮。返回反照率为 1 时的出射亮度
vec3 fxLight(vec3 wp, float fwd) {
  float k = max(dot(normalize(wp - uCam), uSunDir), 0.0); k *= k; k *= k;
  vec3 l = uSunCol * (0.27 + fwd * 0.55 * k) + uSkyAmb * 0.7 + uGndAmb * 0.3 + vec3(0.5, 0.6, 0.8) * uFlash * 0.6;
#ifdef UNDER
  l *= exp(-uAbsorb * max(-wp.y, 0.0) * 0.6);
#endif
  return l;
}
// 水面着色按背后海床的深度吸收；水下特效没有深度，这里预先补回一部分，否则深水里的技能全看不见
vec3 fxComp(vec3 wp) {
#ifdef UNDER
  if (uSub > 0.5) { vec3 k; subFog(length(wp - uCam), uSunCol, uSkyAmb, uAbsorb, k); return k; }
  return mix(exp(uAbsorb * clamp((uBed + wp.y) * 0.8, 0.0, 14.0)), vec3(1.0), uUnder);
#else
  return vec3(1.0);
#endif
}
// xyz 雾色 × 雾量，w 透过率
vec4 fxFog(vec3 wp) {
#ifdef UNDER
  vec3 k; return uSub > 0.5 ? subFog(length(wp - uCam), uSunCol, uSkyAmb, uAbsorb, k) : vec4(0.0, 0.0, 0.0, 1.0);
#else
  vec3 a = atmos(vec3(0.0), wp); return vec4(a, clamp(atmos(vec3(1.0), wp).g - a.g, 0.0, 1.0));
#endif
}`;
export const GLSL_SOFT = /* glsl */ `
#ifdef SOFT
uniform highp sampler2D uSceneDepth; uniform vec2 uRes; uniform float uNear, uFar;
float fxSoft(float viewZ, float range) { float d = texture2D(uSceneDepth, gl_FragCoord.xy / uRes).r; float z = uNear * uFar / (uFar - d * (uFar - uNear)); return clamp((z - viewZ) / range, 0.0, 1.0); }
#elif defined(UNDER)
uniform highp sampler2D uSubD; uniform float uSub, uNear, uFar; uniform vec2 uRes;
float fxSoft(float viewZ, float range) { if (uSub < 0.5) return 1.0; float d = texture2D(uSubD, gl_FragCoord.xy / uRes).r; float z = uNear * uFar / (uFar - d * (uFar - uNear)); return clamp((z - viewZ) / range + 0.5, 0.0, 1.0); }
#else
float fxSoft(float viewZ, float range) { return 1.0; }
#endif`;
/** 图形层（贴纸、黑胶、网点……，层号见 atlas_pop）：G 为墨线到本色，A 为提白。墨线带本色的影子，不用死黑 */
export const GLSL_POP = /* glsl */ `
bool popL(float l) { return (l > 6.5 && l < 10.5) || (l > 12.5 && l < 13.5) || (l > 14.5 && l < 15.5) || (l > 19.5 && l < 21.5) || (l > 22.5 && l < 37.5) || l > 39.5; }
vec3 popCol(vec4 s, vec3 c) { float m = max(c.r, max(c.g, c.b)); return mix(mix(c * 0.07 + vec3(0.03, 0.014, 0.085) * m, c, s.g), vec3(m * 1.02), s.a); }`;
/** 预乘混合：rgb 已乘遮罩，a 为遮挡量；a=0 即叠加发光，a=1 即普通半透明，同一次绘制里可以混着来 */
export const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;
export function fxMaterial(under: boolean, soft: boolean, vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}, extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  const defines: Record<string, number> = {}; if (under) defines.UNDER = 1; else if (soft) defines.SOFT = 1; // 水下层绘制时场景深度正绑在帧缓冲上，读它会形成反馈环
  return new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, defines, uniforms: { ...U, ...FXU, ...SUB, ...uniforms }, vertexShader, fragmentShader, ...extra });
}
/** 行宽为整数个记录的浮点数据纹理，只上传改动过的行段 */
export class DataTex {
  tex: THREE.DataTexture; data: Float32Array; readonly perRow: number; private lo: Int32Array; private hi: Int32Array; private rows: number;
  constructor(readonly texels: number, readonly cap: number) {
    this.perRow = Math.max(1, Math.floor(1020 / texels)); const w = this.perRow * texels; this.rows = Math.ceil(cap / this.perRow);
    this.data = new Float32Array(w * this.rows * 4); this.tex = new THREE.DataTexture(this.data, w, this.rows, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true;
    this.lo = new Int32Array(this.rows).fill(1e9); this.hi = new Int32Array(this.rows).fill(-1);
  }
  off(i: number) { return i * this.texels * 4; }
  touch(i: number) { const r = Math.floor(i / this.perRow), c = i % this.perRow; if (c < this.lo[r]!) this.lo[r] = c; if (c > this.hi[r]!) this.hi[r] = c; }
  flush() {
    let any = false; const s = this.texels * 4;
    for (let r = 0; r < this.rows; r++) { if (this.hi[r]! < 0) continue; any = true; this.tex.addUpdateRange((r * this.perRow + this.lo[r]!) * s, (this.hi[r]! - this.lo[r]! + 1) * s); this.lo[r] = 1e9; this.hi[r] = -1; }
    if (any) this.tex.needsUpdate = true;
  }
}
/** 表现层随机：种子固定，便于截图复现 */
let S = 0x2f6e2b1;
export const seedFx = (s: number) => { S = s >>> 0 || 1; };
export const rnd = () => { S = (S + 0x6d2b79f5) >>> 0; let t = S; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const rr = (a: number, b: number) => a + (b - a) * rnd();
export const rs = () => rnd() * 2 - 1;
export const hex = (c: THREE.ColorRepresentation): C3 => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
export const mul = (c: C3, k: number): C3 => [c[0] * k, c[1] * k, c[2] * k];
export const mixc = (a: C3, b: C3, t: number): C3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
