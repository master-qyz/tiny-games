/** 世界渲染共用：噪声贴图、全局 uniform、着色器片段、材质注入工具 */
import * as THREE from 'three';
import { Rng, clamp } from '../../../shared/math';
import { LUX } from './shading';

/** 可平铺的噪声贴图：R=大尺度云状 G=细碎云状 B=细胞距离(蓬松/斑点) A=细胞边缘(裂纹/焦散) */
let noiseTex: THREE.DataTexture | null = null; export let noiseData: Uint8Array = new Uint8Array(0); export const NOISE_N = 256;
export function noiseTexture(): THREE.DataTexture {
  if (noiseTex) return noiseTex; const N = NOISE_N, rng = new Rng(77), G = new Float32Array(8192); for (let i = 0; i < 4096; i++) { const a = rng.next() * Math.PI * 2; G[i * 2] = Math.cos(a); G[i * 2 + 1] = Math.sin(a); }
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), gi = (x: number, y: number, p: number, s: number) => ((((x % p) + p) % p) * 73 + (((y % p) + p) % p) * 1237 + s * 911) & 4095;
  const perlin = (x: number, y: number, p: number, s: number) => { const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, g = (i: number, j: number) => { const k = gi(xi + i, yi + j, p, s) * 2; return G[k] * (u - i) + G[k + 1] * (v - j); }; const a = g(0, 0), b = g(1, 0), c = g(0, 1), d = g(1, 1), fu = fade(u), fv = fade(v); return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv; };
  const fbm = (x: number, y: number, p: number, s: number, o: number) => { let a = 1, v = 0; for (let i = 0; i < o; i++) { v += perlin(x * p / N, y * p / N, p, s + i) * a; a *= 0.52; p *= 2; } return v; };
  const M = 11, pts = Array.from({ length: M * M }, () => [rng.next(), rng.next()]), f = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N)];
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    f[0][k] = fbm(x, y, 4, 0, 5); f[1][k] = fbm(x, y, 13, 9, 3); const u = x * M / N, v = y * M / N, ui = Math.floor(u), vi = Math.floor(v); let a = 9, b = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = pts[((vi + j + M) % M) * M + ((ui + i + M) % M)], d = Math.hypot(ui + i + q[0] - u, vi + j + q[1] - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; } f[2][k] = a; f[3][k] = b - a;
  }
  noiseData = new Uint8Array(N * N * 4);
  for (let c = 0; c < 4; c++) { const s = Float32Array.from(f[c]).sort(), lo = s[(N * N * 0.01) | 0], hi = s[(N * N * 0.99) | 0]; for (let k = 0; k < N * N; k++) noiseData[k * 4 + c] = clamp((f[c][k] - lo) / (hi - lo), 0, 1) * 255; }
  noiseTex = new THREE.DataTexture(noiseData, N, N, THREE.RGBAFormat); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true; return noiseTex;
}
/** CPU 侧双线性采样噪声贴图（与着色器一致，用于顶点色和植被分布），u,v 以贴图周期为单位 */
export function sampleNoise(u: number, v: number, c: number): number {
  const N = NOISE_N, x = (u - Math.floor(u)) * N, y = (v - Math.floor(v)) * N, i = x | 0, j = y | 0, a = x - i, b = y - j, i1 = (i + 1) & 255, j1 = (j + 1) & 255, D = noiseData, p = D[((j & 255) * N + (i & 255)) * 4 + c], q = D[((j & 255) * N + i1) * 4 + c], r = D[(j1 * N + (i & 255)) * 4 + c], s = D[(j1 * N + i1) * 4 + c];
  return ((p + (q - p) * a) * (1 - b) + (r + (s - r) * a) * b) / 255;
}

/** 所有世界材质共享同一组 uniform 引用 */
export function makeUniforms() {
  return {
    uTime: { value: 0 }, uNoise: { value: noiseTexture() as THREE.Texture }, uHeight: { value: null as THREE.Texture | null }, uSize: { value: 512 }, uWaterY: { value: -999 },
    /** xy=风向 z=强度 w=阵风相位 */ uWind: { value: new THREE.Vector4(0.8, 0.6, 1, 0) }, uFocus: { value: new THREE.Vector3() },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uSunCol: { value: new THREE.Color() }, /** 朝上白面的受光(线性) */ uLit: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
    uFogC: { value: new THREE.Color() }, uSkyTop: { value: new THREE.Color() }, uSkyLow: { value: new THREE.Color() }, uFogR: { value: new THREE.Vector2(60, 260) },
    uNight: { value: 0 }, uDay: { value: 1 }, uDusk: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uCloud: { value: 0.35 }, uFlash: { value: 0 },
    /** 云海：云顶高(低于 -900 即没有)、流速、云隙光、星；受光、背光、云隙三色。取值见 sea.ts */ uSea: { value: new THREE.Vector4(-9999, 1, 0, 0) }, uSeaL: { value: new THREE.Color() }, uSeaD: { value: new THREE.Color() }, uSeaG: { value: new THREE.Color() }, /** 雾天沙暴把云海与远岛盖住几成；入夜压暗几成 */ uSeaF: { value: new THREE.Vector2() }, ...LUX,
  };
}
export type Uni = ReturnType<typeof makeUniforms>;

export const NOISE_GLSL = `
uniform sampler2D uNoise; uniform float uTime;
vec4 nz( vec2 p ){ return texture2D( uNoise, p ); }
float hash1( float n ){ return fract( sin( n ) * 43758.5453 ); }
float hash2( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
`;
/** 云影：缓慢掠过地面，给大场景动感与层次 */
export const CLOUD_GLSL = `
uniform float uCloud; uniform vec4 uWind;
float cloudShade( vec2 p ){ return 1. - uCloud * smoothstep( .44, .66, texture2D( uNoise, p * .0031 + uWind.xy * uTime * .0042 ).r ); }
`;
export interface Hook { vPars?: string; /** 在 begin_vertex 之后 */ vBegin?: string; vNormal?: string; vEnd?: string; fPars?: string; /** 替换 color_fragment */ fColor?: string; fNormal?: string; fEmit?: string; /** 雾之后、出图曲线之前 */ fEnd?: string }
/** 向内置材质注入着色器片段，自动绑定共享 uniform */
export function hook<T extends THREE.Material>(m: T, key: string, uni: Record<string, THREE.IUniform>, h: Hook): T {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (h.vPars ?? '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (h.vBegin ?? '')).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (h.vNormal ?? '')).replace('#include <fog_vertex>', '#include <fog_vertex>\n' + (h.vEnd ?? ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (h.fPars ?? '')).replace('#include <color_fragment>', h.fColor ?? '#include <color_fragment>').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (h.fNormal ?? '')).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (h.fEmit ?? '')).replace('#include <tonemapping_fragment>', (h.fEnd ?? '') + '\n#include <tonemapping_fragment>');
  };
  m.customProgramCacheKey = () => 'sr:' + key; return m;
}
/**
 * 世界材质的回收。three 按引用计数删除着色器程序：上一界的材质全部 dispose 后，下次进入要重新编译（真机上每个几十到几百毫秒，切世界就会卡住）。
 * 因此每种程序留下第一份材质不释放，其余照常释放；程序种类有限，切换多少次都不会增长。
 */
const kept = new Set<string>(); let tier = '';
export const retireTier = (q: string) => { tier = q; };
export function retire(m: THREE.Material | null | undefined) {
  if (!m) return; const s = m as THREE.ShaderMaterial, k = tier + (s.isShaderMaterial ? s.fragmentShader + s.vertexShader : m.customProgramCacheKey()) + JSON.stringify(m.defines ?? 0) + m.transparent + m.side; if (kept.has(k)) m.dispose(); else kept.add(k);
}
/** 顶点色编码：线性值开平方存 8bit，着色器内平方还原 */
export const enc = (v: number) => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255);
export const col = (s: string) => new THREE.Color(s);
export const mixc = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, t);
