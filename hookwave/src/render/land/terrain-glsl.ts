// 陆地材质：地面与岩体共用一套着色函数。按坡度、高度、凹凸、朝向与大尺度噪声选料，法线与色差来自图集，颜色来自调色板。
// 取样次数：地面平地 2~4 次，岩壁 2~4 次，外加宏观 1、法线图 1、远影 1；低档去掉第二尺度。
import * as THREE from 'three';
import { patchMaterial, U, type PatchOpts } from '../shared';
import { TEX } from './terrain-tex';
import { GLSL_CAUSTIC_NET } from '../ocean/caustics.glsl';
import type { IslandKind, RegionDef, RGB } from '../../core/types';
import { BED_DY, BED_N, BED_Y0, bedAt, DIP } from '../../world/terrain-grid';

/** 调色板：岩亮、岩暗、层理/锈染、润草、旱草、滩、土、特（熔岩 / 晶光 / 冰蓝） */
interface Style { pal: [RGB, RGB, RGB, RGB, RGB, RGB, RGB, RGB]; /** 岩层图层、岩纹尺寸米、层理频率 1/m、层理强度 */ a: [number, number, number, number]; /** 植被量、滩顶高、露岩坡度起止 */ b: [number, number, number, number]; /** 岩面粗糙、岩上苔草、层理倾斜 x z */ c: [number, number, number, number] }
const STYLE: Record<IslandKind, Style> = {
  tropical: { pal: [[1, 0.7, 0.36], [0.46, 0.22, 0.11], [0.9, 0.42, 0.17], [0.055, 0.135, 0.02], [0.2, 0.24, 0.035], [0.86, 0.79, 0.67], [0.24, 0.155, 0.08], [0, 0, 0]], a: [TEX.rock, 8, 0, 0.6], b: [1, 3.0, 0.5, 0.72], c: [0.86, 0.26, 0.1, 0.05] },
  home: { pal: [[1, 0.69, 0.38], [0.47, 0.22, 0.13], [0.9, 0.39, 0.19], [0.065, 0.15, 0.022], [0.24, 0.26, 0.04], [0.82, 0.745, 0.62], [0.25, 0.165, 0.09], [0, 0, 0]], a: [TEX.rock, 7, 0, 0.5], b: [1, 2.5, 0.42, 0.66], c: [0.86, 0.35, 0.06, 0.1] },
  mesa: { pal: [[0.86, 0.6, 0.31], [0.4, 0.062, 0.03], [0.74, 0.2, 0.075], [0.05, 0.14, 0.018], [0.2, 0.25, 0.035], [0.64, 0.5, 0.34], [0.34, 0.15, 0.075], [0, 0, 0]], a: [TEX.rock, 11, 0, 1], b: [1, 2.6, 0.46, 0.7], c: [0.86, 0.22, 0.012, 0.02] },
  volcano: { pal: [[0.105, 0.088, 0.095], [0.02, 0.018, 0.022], [0.28, 0.07, 0.03], [0.05, 0.095, 0.02], [0.16, 0.13, 0.03], [0.05, 0.046, 0.054], [0.1, 0.055, 0.045], [1, 0.2, 0.028]], a: [TEX.lava, 9, 0, 0.35], b: [0.5, 2.4, 0.26, 0.5], c: [0.78, 0.22, 0.05, 0.02] },
  wreck: { pal: [[0.6, 0.42, 0.22], [0.2, 0.075, 0.035], [0.44, 0.17, 0.055], [0.12, 0.14, 0.025], [0.4, 0.28, 0.055], [0.58, 0.46, 0.28], [0.3, 0.17, 0.07], [0, 0, 0]], a: [TEX.rock, 6, 0, 0.8], b: [0.75, 2.2, 0.26, 0.48], c: [0.88, 0.25, 0.03, 0.02] },
  storm: { pal: [[0.48, 0.47, 0.64], [0.026, 0.024, 0.062], [0.115, 0.115, 0.215], [0.06, 0.2, 0.05], [0.5, 0.5, 0.03], [0.13, 0.14, 0.15], [0.07, 0.07, 0.065], [0, 0, 0]], a: [TEX.rock, 9, 0, 0.75], b: [0.85, 1.6, 0.24, 0.46], c: [0.55, 0.5, DIP[0], DIP[1]] },
  crystal: { pal: [[0.34, 0.26, 0.64], [0.06, 0.035, 0.17], [0.44, 0.1, 0.5], [0.012, 0.09, 0.1], [0.11, 0.04, 0.22], [0.34, 0.34, 0.55], [0.06, 0.055, 0.14], [0.06, 0.78, 1]], a: [TEX.rock, 12, 0, 0.55], b: [0.78, 1.9, 0.2, 0.42], c: [0.2, 0.25, 0.02, 0.02] },
  mirror: { pal: [[0.15, 0.2, 0.3], [0.024, 0.036, 0.08], [0.17, 0.09, 0.27], [0.012, 0.058, 0.07], [0.085, 0.045, 0.17], [0.3, 0.34, 0.44], [0.05, 0.06, 0.11], [0.08, 0.72, 1]], a: [TEX.rock, 12, 0, 0.5], b: [0.72, 1.9, 0.2, 0.42], c: [0.2, 0.25, 0.02, 0.02] },
  ice: { pal: [[0.5, 0.7, 0.82], [0.03, 0.27, 0.56], [0.24, 0.52, 0.7], [0.76, 0.84, 0.92], [0.7, 0.8, 0.9], [0.72, 0.8, 0.88], [0.42, 0.6, 0.74], [0.012, 0.2, 0.46]], a: [TEX.ice, 11, 0.16, 0.4], b: [1, 1.2, 0.4, 0.7], c: [0.4, 0, 0, 0] },
  sky: { pal: [[0.8, 0.64, 0.62], [0.24, 0.13, 0.36], [0.56, 0.27, 0.46], [0.035, 0.3, 0.15], [0.1, 0.44, 0.2], [0.6, 0.5, 0.42], [0.3, 0.18, 0.14], [0, 0, 0]], a: [TEX.rock, 9, 0, 0.75], b: [1, 0.4, 0.4, 0.62], c: [0.86, 0.35, 0.06, 0.04] },
};
/** 岩层色带：一行一种地貌，rgb 为开方后的反照率，a 为软硬。与 world/terrain-grid 的几何台阶同一张表 */
function strata(kinds: IslandKind[]): THREE.DataTexture {
  const d = new Uint8Array(BED_N * 2 * 4), mix = (a: RGB, b: RGB, k: number) => a.map((v, i) => v + (b[i]! - v) * k) as RGB;
  for (let j = 0; j < 2; j++) { const P = STYLE[kinds[j] ?? kinds[0] ?? 'tropical'].pal; for (let i = 0; i < BED_N; i++) { const y = BED_Y0 + (i + 0.5) * BED_DY, b = bedAt(y), f = (y - b.y) / b.t, c = b.c < 1 ? mix(P[0], P[2], b.c) : mix(P[2], P[1], b.c - 1), k = 1 - 0.22 * Math.max(0, 1 - f * 5) + 0.1 * Math.max(0, f * 4 - 3), o = (j * BED_N + i) * 4; for (let q = 0; q < 3; q++) d[o + q] = Math.min(255, Math.sqrt(c[q]! * k) * 255); d[o + 3] = b.h * 255; } }
  const t = new THREE.DataTexture(d, BED_N, 2, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** 海床类别权重：珊瑚、藻泥、熔岩、冰砾 */
const BED: Record<RegionDef['seabed']['kind'], [number, number, number, number]> = { coral: [1, 0, 0, 0], sand: [0.4, 0, 0, 0], mud: [0, 0.6, 0, 0], weed: [0, 1, 0, 0], lava: [0.12, 0, 1, 0], ice: [0, 0, 0, 1], void: [0, 0.2, 0, 0], cloud: [0, 0, 0, 0] };

export interface LandUniforms { [k: string]: { value: unknown }; uMat: { value: THREE.Texture | null }; uTile: { value: THREE.Texture | null }; uGlob: { value: THREE.Texture | null }; uSunH: { value: THREE.Texture | null }; uSunB: { value: THREE.Vector4 }; uLod: { value: THREE.Vector4 }; uTG: { value: THREE.Texture | null }; uGG: { value: THREE.Texture | null }; uStr: { value: THREE.DataTexture } }
/** 一个海域至多两种地貌：调色板 0 为本地，1 为归岛 */
export function landUniforms(region: RegionDef, kinds: IslandKind[], night: boolean): LandUniforms {
  const st = [STYLE[kinds[0] ?? 'tropical'], STYLE[kinds[1] ?? kinds[0] ?? 'tropical']], v = (a: RGB) => new THREE.Vector3(...a), w = (a: number[]) => new THREE.Vector4(a[0], a[1], a[2], a[3]);
  return { uMat: { value: null }, uTile: { value: null }, uGlob: { value: null }, uSunH: { value: null }, uSunB: { value: new THREE.Vector4(0, 0, 1, 0) }, uLod: { value: new THREE.Vector4() }, uTG: { value: null }, uGG: { value: null }, uStr: { value: strata(kinds) }, uRimH: { value: new THREE.Vector3(...(region.id === 'hush' ? [0.135, 0.105, 0.33] : region.id === 'voltage' ? [0.10, 0.12, 0.36] : [0, 0, 0])) },
    uPal: { value: st.flatMap((s) => s.pal.map(v)) }, uPar: { value: st.flatMap((s) => [w(s.a), w(s.b), w(s.c)]) }, uBedC: { value: v(region.seabed.color) }, uBedW: { value: w(BED[region.seabed.kind]) }, uKind: { value: new THREE.Vector4(kinds[0] === 'ice' ? 1 : 0, kinds[0] === 'crystal' ? 1 : 0, kinds[0] === 'volcano' ? 1 : 0, night ? 1 : 0) }, uSunH0: { value: 0 }, uSkyAmb: U.uSkyAmb, uSunCol: U.uSunCol, uNight: U.uNight, uAsh: U.uAsh };
}

const FN = /* glsl */ `${GLSL_CAUSTIC_NET}
uniform sampler2DArray uMat; uniform sampler2D uSunH, uStr; uniform vec4 uSunB, uPar[6], uBedW, uKind; uniform vec3 uPal[16], uRimH, uBedC, uSkyAmb, uSunCol; uniform float uNight, uAsh;
vec3 gX, gY;
vec4 tg(vec2 uv, float l, vec2 a, vec2 b) { return textureGrad(uMat, vec3(uv, l), a, b); }
const mat2 R2 = mat2(0.7986, -0.6018, 0.6018, 0.7986);
// 顶投影，双尺度并旋转，打散重复。返回 (斜率 xz, 明暗, 高度)
vec4 flatTap(vec3 p, float l, float s) {
  vec4 a = tg(p.xz * s, l, gX.xz * s, gY.xz * s); a.xy = a.xy * 2.0 - 1.0;
#if LAND_DETAIL > 0
  float k = s * 0.171; vec4 b = tg(R2 * p.xz * k, l, R2 * gX.xz * k, R2 * gY.xz * k); a.xy = a.xy * 0.8 + (b.xy * 2.0 - 1.0) * R2 * 0.8; a.zw = mix(a.zw, b.zw, 0.52);
#endif
  return a; }
// 侧投影（必要时加顶投影）。nn 为世界空间法线增量
vec2 wallTap(vec3 p, vec3 N, float l, float s, out vec3 nn) {
  vec3 w = abs(N); w = max(w * w * w - 0.03, 0.0); w /= w.x + w.y + w.z; nn = vec3(0.0); vec2 t = vec2(0.0);
#if LAND_DETAIL > 0
  float k = s * 0.187;
#endif
  if (w.x > 0.01) { vec4 a = tg(p.zy * s, l, gX.zy * s, gY.zy * s); a.xy = a.xy * 2.0 - 1.0;
#if LAND_DETAIL > 0
    vec4 b = tg(p.zy * k + 0.31, l, gX.zy * k, gY.zy * k); a.xy = a.xy * 0.75 + (b.xy * 2.0 - 1.0) * 1.1; a.zw = mix(a.zw, b.zw, 0.55);
#endif
    nn += vec3(0.0, a.y, a.x) * w.x; t += a.zw * w.x; }
  if (w.z > 0.01) { vec4 a = tg(p.xy * s + 0.57, l, gX.xy * s, gY.xy * s); a.xy = a.xy * 2.0 - 1.0;
#if LAND_DETAIL > 0
    vec4 b = tg(p.xy * k + 0.83, l, gX.xy * k, gY.xy * k); a.xy = a.xy * 0.75 + (b.xy * 2.0 - 1.0) * 1.1; a.zw = mix(a.zw, b.zw, 0.55);
#endif
    nn += vec3(a.x, a.y, 0.0) * w.z; t += a.zw * w.z; }
  if (w.y > 0.01) { vec4 a = tg(p.xz * s, l, gX.xz * s, gY.xz * s); nn += vec3(a.x * 2.0 - 1.0, 0.0, a.y * 2.0 - 1.0) * w.y; t += a.zw * w.y; }
  return t; }
// 浪蚀沙纹：尖脊圆沟。两组走向、波长略有出入的长脊按斑块接班，接缝处脊线自然分叉；幅度随片起落。返回脊高 0..1 与斜率
float ripple(vec2 p, float px, out vec2 nd) {
  float s0 = sin(p.x * 0.19 + 1.9 * sin(p.y * 0.083 + 0.7)), s1 = sin(p.y * 0.23 + 1.6 * sin(p.x * 0.097 + 2.1)); vec2 q = p + vec2(s1, s0) * 0.85 + vec2(sin(p.y * 1.31 + s0 * 2.0), sin(p.x * 1.17 + s1 * 2.0)) * 0.07;
  const vec2 da = vec2(0.94, 0.34), db = vec2(0.985, 0.17); float a = dot(q, da) * 12.0, b = dot(q, db) * 10.4 + 1.3, w = smoothstep(-0.12, 0.12, sin(p.x * 0.61 + 2.2 * s1) * sin(p.y * 0.47 + 1.7 * s0) + 0.12 * sin(p.x * 2.3 + p.y * 1.9)); // 半角：周期约 0.26 / 0.30 米
  vec2 S = sin(vec2(a, b)), C = cos(vec2(a, b)), R = sqrt(S * S + 0.03), h = 1.0 - R, dh = -S * C / R; float amp = (0.55 + 0.45 * s0 * s1) * (1.0 - smoothstep(0.035, 0.14, px));
  nd = -(da * dh.x * (1.0 - w) + db * dh.y * w) * 0.62 * amp; return mix(0.55, mix(h.x, h.y, w), amp); }
// 远影：每格存「高于此处才照得到太阳」的高度，岩壁与植被、山影投海都共用
float farSun(vec3 p, vec3 N) { vec2 uv = (p.xz + N.xz * 7.5 - uSunB.xy) * uSunB.z; float S = texture2D(uSunH, uv).r; return 1.0 - uSunB.w * smoothstep(1.2, 6.5, S - p.y); }
struct Srf { vec3 c; float r; vec3 n; vec3 e; float ao; /** 0..1 按「隔着深水看」省着画 */ float f; };
#if LAND_MONO == 0
// 九米以下的沙底，人在水面上隔着水看它只剩一片颜色：贴图各取平均数，只留大块的珊瑚坪与海草。系数对着全套的平均色调过
vec3 deepBed(float y, float slope, float m1, float m2, float m3, int b) {
  vec4 s = textureLod(uMat, vec3(0.5, 0.5, ${TEX.sand}.0), 20.0), t = textureLod(uMat, vec3(0.5, 0.5, ${TEX.coral}.0), 20.0);
  vec3 c = mix(uPal[b + 5] * vec3(1.02, 1.0, 0.95), uBedC, smoothstep(-3.0, -16.0, y) * 0.8) * (0.86 + 0.2 * s.z + 0.1 * (m3 - 0.5)) * mix(vec3(0.74, 0.74, 0.80), vec3(1.16, 1.13, 1.05), 0.5);
  float reef = smoothstep(0.60, 0.76, m3 * 0.55 + m2 * 0.45 + slope * 0.8 + t.w * 0.18 - 0.06) * uBedW.x, sg = smoothstep(0.6, 0.74, m1 * 0.6 + (1.0 - m3) * 0.5) * (1.0 - reef) * uBedW.x;
  vec3 rc = mix(vec3(0.5, 0.36, 0.2), vec3(0.52, 0.22, 0.3), smoothstep(0.45, 0.8, t.z)); rc = mix(rc, vec3(0.13, 0.3, 0.24), smoothstep(0.55, 0.85, m1 + t.z * 0.3 - 0.1)); rc = mix(rc, vec3(0.72, 0.5, 0.22), smoothstep(0.66, 0.9, t.z)); rc *= 0.45 + 1.25 * t.w;
  return mix(mix(c, vec3(0.055, 0.16, 0.045) * (0.5 + t.z), sg * 0.8), rc, reef) * 0.72; }
#endif
// aux: 遮蔽、植被/雪、特殊、类别
Srf surface(vec3 p, vec3 N, vec4 aux, int cls, int pi, float mask) {
  Srf o; o.e = vec3(0.0); o.ao = aux.x; int b = pi * 8, q = pi * 3; vec4 A = uPar[q], B = uPar[q + 1], C = uPar[q + 2];
  float y = p.y, slope = 1.0 - N.y; vec4 mc = tg(p.xz * 0.0041, 0.0, gX.xz * 0.0041, gY.xz * 0.0041); float m1 = clamp((mc.z - 0.5) * 1.9 + 0.5, 0.0, 1.0), m2 = mc.w; mc = tg(R2 * p.xz * 0.0173, 3.0, R2 * gX.xz * 0.0173, R2 * gY.xz * 0.0173); float m3 = clamp((mc.z - 0.42) * 1.8 + 0.5, 0.0, 1.0);
  float under = 1.0 - smoothstep(-0.9, 0.1, y);
  // 选料
  float isIce = cls == 1 ? 1.0 : 0.0; float rockW = smoothstep(B.z, B.w, slope + (m2 - 0.5) * 0.24 + (m3 - 0.5) * 0.1);
  if (cls != 0 || LAND_MONO == 1) rockW = max(rockW, 1.0 - aux.y * (1.0 - smoothstep(0.3, 0.62, slope)));
  float beach = (1.0 - smoothstep(B.y - 1.1, B.y + 1.0, y + (m3 - 0.5) * 2.6)) * (1.0 - rockW), wetL = 1.0 - smoothstep(0.08, 0.72, y + (m3 - 0.5) * 0.36 + (m1 - 0.5) * 0.34);
  o.f = 0.0;
#if LAND_MONO == 0
  vec3 dc = vec3(0.0); if (y < -7.0 && rockW <= 0.015 && uCam.y > 0.5 && uRimH.b <= 0.0 && uBedW.y + uBedW.z + uBedW.w <= 0.0) { o.f = smoothstep(-7.0, -9.0, y) * smoothstep(0.5, 1.5, uCam.y); dc = deepBed(y, slope, m1, m2, m3, b); if (o.f > 0.999) { o.f = 1.0; o.c = dc; o.r = 0.92; o.n = N; o.ao = aux.x * 0.965; return o; } } // 贴着水面、潜到水下照旧全套
#endif
  vec3 col = vec3(0.0), dn = vec3(0.0); float rough = 0.9, tone = 0.5, hh = 0.5;
  if (rockW < 0.985) { // 平缓处：滩、草、土
    vec3 gc = vec3(0.0); vec3 gn = vec3(0.0); float gr = 0.92; float veg = (1.0 - beach) * (1.0 - under); float dry = clamp(m1 * 0.75 + (m3 - 0.5) * 0.8 + slope * 0.35 - mask * 0.7 + 0.12, 0.0, 1.0);
    float bare = 1.0 - smoothstep(1.0 - B.x - 0.16, 1.0 - B.x + 0.2, m1 * 0.62 + m3 * 0.38 + mask * 0.25 * (1.0 - uKind.z)); if (B.x > 0.95) bare = smoothstep(0.86, 1.1, m3 * 0.7 + slope * 1.25 - mask * 0.3) * 0.7; bare *= veg;
    if (beach + under > 0.01) { vec4 t = flatTap(p, ${TEX.sand}.0, 0.24); float w = max(beach, under); vec3 sc = uPal[b + 5]; sc = mix(sc, uBedC * 0.8, (1.0 - smoothstep(-14.0, -2.0, y)) * 0.85); sc *= 0.72 + 0.56 * t.z; sc = mix(sc, sc * vec3(0.86, 0.82, 0.78), m3 * 0.5);
      float fl = mix(1.0, 0.35, wetL * (1.0 - under)); // 冲刷带的沙被海水抹平
      float wr = smoothstep(0.62, 0.8, m3 * 0.5 + t.w * 0.7) * exp(-pow((y - 1.35 - (m1 - 0.5) * 0.7) * 3.4, 2.0)); sc = mix(sc, vec3(0.045, 0.036, 0.022), wr * 0.7 * (1.0 - uKind.x)); // 潮线上的海草屑
      if (under > 0.02) { // 水下的沙：细颗粒 + 浪蚀沙纹。大尺度的贴图斜率要压掉，否则像搅过的大理石
        vec2 nd; float px = max(length(gX.xz), length(gY.xz)), wide = smoothstep(-0.5, -1.4, y), hr = ripple(p.xz, px, nd); vec4 gr2 = tg(p.zx * 0.83 + 0.31, ${TEX.sand}.0, gX.zx * 0.83, gY.zx * 0.83);
        vec3 us = mix(uPal[b + 5] * vec3(1.02, 1.0, 0.95), uBedC, smoothstep(-3.0, -16.0, y) * 0.8) * (0.86 + 0.2 * gr2.z + 0.1 * (m3 - 0.5)); us *= mix(vec3(0.74, 0.74, 0.80), vec3(1.16, 1.13, 1.05), mix(0.75, hr, wide)); us = mix(us, us * vec3(0.62, 0.55, 0.5), smoothstep(0.66, 0.82, gr2.w) * (1.0 - hr) * wide * 0.55); /* 沟里积着碎贝与暗屑 */
        sc = mix(sc, us, under); t.xy = mix(t.xy, (gr2.xy * 2.0 - 1.0) * 0.35 + t.xy * 0.12, under); gn += vec3(nd.x, 0.0, nd.y) * wide * under; } // 浪蚀沙纹
      gc += sc * w; gn += vec3(t.x, 0.0, t.y) * w * fl * mix(0.36, 0.6, under); tone = t.z; hh = t.w; }
    if (veg > 0.01) { float gl = uKind.x > 0.5 ? ${TEX.ice}.0 : ${TEX.grass}.0; vec4 t = flatTap(p, gl, uKind.x > 0.5 ? 0.06 : 0.16); vec3 g = mix(uPal[b + 3], uPal[b + 4], dry * dry * (1.2 - 0.2 * dry)); g *= mix((0.3 + 1.15 * t.z) * mix(0.42, 1.15, smoothstep(0.12, 0.62, t.w)), 0.9 + 0.2 * t.z, uKind.x); /* 冠隙压暗，远看成林 */ g = mix(g, g * vec3(1.18, 1.05, 0.7), smoothstep(0.55, 0.9, m3) * 0.6);
      vec3 gd = vec3(t.x, 0.0, t.y) * mix(1.35, 0.5, uKind.x);
      if (bare > 0.01) { vec4 s = flatTap(p, uKind.z > 0.5 ? ${TEX.lava}.0 : ${TEX.gravel}.0, 0.2); vec3 sd = mix(uPal[b + 6], uPal[b + 1], uKind.z * 0.55) * (0.45 + 1.1 * s.z); float k = smoothstep(0.35, 0.65, bare + (s.w - t.w) * 0.6); g = mix(g, sd, k); gd = mix(gd, vec3(s.x, 0.0, s.y) * 0.9, k); }
      gc += g * veg; gn += gd * veg; tone = mix(tone, t.z, veg); hh = mix(hh, t.w, veg); if (uKind.y > 0.5) gr = mix(0.92, 0.5, veg); }
    if (under > 0.02) { // 水下：珊瑚坪、海草、泥藻、枕状熔岩
      vec4 t = flatTap(p, ${TEX.coral}.0, 0.15); float reef = smoothstep(0.60, 0.76, m3 * 0.55 + m2 * 0.45 + slope * 0.8 + t.w * 0.18 - 0.06) * uBedW.x * (1.0 - smoothstep(-1.6, -0.7, y));
      vec3 rc = mix(vec3(0.5, 0.36, 0.2), vec3(0.52, 0.22, 0.3), smoothstep(0.45, 0.8, t.z)); rc = mix(rc, vec3(0.13, 0.3, 0.24), smoothstep(0.55, 0.85, m1 + t.z * 0.3 - 0.1)); rc = mix(rc, vec3(0.72, 0.5, 0.22), smoothstep(0.66, 0.9, t.z)); rc *= 0.45 + 1.25 * t.w;
      float sg = smoothstep(0.6, 0.74, m1 * 0.6 + (1.0 - m3) * 0.5) * (1.0 - reef) * (1.0 - smoothstep(-2.4, -1.2, y)) * uBedW.x; gc = mix(gc, vec3(0.055, 0.16, 0.045) * (0.5 + t.z), sg * 0.8 * under);
      gc = mix(gc, rc, reef * under); gn = mix(gn, vec3(t.x, 0.0, t.y) * 1.2, reef * under);
      float wd = smoothstep(0.35, 0.7, m3 * 0.6 + t.z * 0.5) * uBedW.y; gc = mix(gc, vec3(0.075, 0.07, 0.022) * (0.4 + 1.2 * t.w), wd * under * 0.8);
      if (uBedW.z > 0.0) { vec4 s = flatTap(p, ${TEX.lava}.0, 0.12); vec3 lc = mix(uPal[b + 1], uPal[b], s.z) * (0.5 + s.w); lc = mix(lc, vec3(0.24, 0.13, 0.03), smoothstep(0.62, 0.86, m3 + s.z * 0.25) * 0.6); float k = smoothstep(0.3, 0.6, m2 + slope) * under * uBedW.z; gc = mix(gc, lc, k); gn = mix(gn, vec3(s.x, 0.0, s.y), k); }
      if (uBedW.w > 0.0) gc = mix(gc, uBedC * (0.35 + 0.8 * t.z), under * 0.7); }
    col = gc; dn = gn; rough = gr; }
  if (rockW > 0.015) { // 岩
    vec3 rn; float ts = 1.0 / A.y; vec2 t = wallTap(p, N, isIce > 0.5 ? ${TEX.ice}.0 : cls == 3 ? ${TEX.gravel}.0 : A.x, ts, rn); float tn = clamp(t.x + (m3 - 0.5) * 0.3, 0.0, 1.0);
    vec3 rc = mix(uPal[b + 1], uPal[b], smoothstep(0.1, 0.92, tn)); float st = 0.5;
    if (A.z > 0.0) { float sy = (y + dot(p.xz, C.zw)) * A.z + m2 * 1.6 + t.y * 0.12; st = 0.5 + 0.3 * sin(sy * 6.283) + 0.22 * sin(sy * 16.9 + 1.3) + 0.2 * sin(sy * 2.7); rc = mix(rc, uPal[b + 2], A.w * smoothstep(0.45, 0.95, st) * (0.5 + 0.5 * m1)); rc *= 0.82 + 0.36 * st * A.w + (1.0 - A.w) * 0.12; rc *= mix(0.42, 1.18, smoothstep(0.16, 0.6, t.y)); }
    else { // 层理：查岩层表，层面只微微起伏，才对得上几何的檐口；小石头把一层缩成几十厘米
      float wy = y + dot(p.xz, C.zw) + (m3 - 0.5) * 1.5 + (t.y - 0.5) * 0.6; vec2 su = vec2((wy + 40.0) / 360.0, (float(pi) + 0.5) * 0.5), dx = vec2(gX.y / 360.0, 0.0), dy = vec2(gY.y / 360.0, 0.0); vec4 bd = textureGrad(uStr, su, dx, dy), fb = textureGrad(uStr, vec2(fract(wy * 0.0137), su.y), dx * 4.9, dy * 4.9);
      vec3 bc = bd.rgb * bd.rgb; st = bd.a; rc = mix(rc, bc * (0.66 + 0.62 * tn), A.w); rc *= mix(vec3(1.0), 0.7 + 0.6 * fb.rgb, 0.55); rc *= mix(vec3(0.62, 0.5, 0.56), vec3(1.1), smoothstep(0.12, 0.55, t.y)); } // 缝里的暗是有颜色的
    float rr = C.x;
    if (A.x == 1.0 && cls != 1) { vec2 su = abs(N.x) > abs(N.z) ? p.zy : p.xy, sx = abs(N.x) > abs(N.z) ? gX.zy : gX.xy, sz = abs(N.x) > abs(N.z) ? gY.zy : gY.xy; const vec2 sk = vec2(0.043, 0.0055); float sr = tg(su * sk, 1.0, sx * sk, sz * sk).z; rc *= mix(1.14, 0.46, smoothstep(0.54, 0.8, sr)); rc = mix(rc, uPal[b + 2], (1.0 - smoothstep(0.24, 0.42, sr)) * 0.5); } // 岩壁上的水痕与锈色
    float fall = 0.0; if (A.x == 0.0 && isIce < 0.5 && uWet > 0.2 && slope > 0.3 && y > 1.0) { vec2 su = abs(N.x) > abs(N.z) ? p.zy : p.xy, sx = abs(N.x) > abs(N.z) ? gX.zy : gX.xy, sz = abs(N.x) > abs(N.z) ? gY.zy : gY.xy; const vec2 sk = vec2(0.019, 0.0021); float sr = tg(su * sk + 0.37, 1.0, sx * sk, sz * sk).z, fl = tg(su * vec2(0.11, 0.013) + vec2(0.0, uTime * 0.05), 1.0, sx * 0.11, sz * 0.03).z; fall = smoothstep(0.60, 0.74, sr) * smoothstep(0.3, 0.55, slope) * smoothstep(0.2, 0.8, uWet) * (0.35 + 0.9 * fl); } // 大雨里崖壁挂下一道道水帘
    if (isIce > 0.5) { // 冰：崩解面偏白、裂隙与水线偏蓝
      float bl = clamp(aux.z * 1.45 - 0.12 + (0.5 - t.y) * 0.8 + (st - 0.5) * 0.34 + 0.42 * (1.0 - smoothstep(1.0, 26.0, y + m3 * 9.0)) + (m2 - 0.5) * 0.5, 0.0, 1.0); float vn = abs(fract(y * 0.034 + (m2 - 0.5) * 1.6 + dot(p.xz, vec2(0.006, 0.0045))) - 0.5), v1 = smoothstep(0.075, 0.0, vn) * smoothstep(0.30, 0.62, m3 + 0.15), dp = 1.0 - smoothstep(0.35, 0.95, aux.x);
      rc = mix(vec3(0.62, 0.82, 0.92), mix(uPal[b + 1], vec3(0.015, 0.36, 0.56), 0.55), clamp(bl + 0.5 * dp, 0.0, 1.0)); rc = mix(rc, vec3(0.008, 0.20, 0.46), v1 * 0.55); /* 融水重新冻上的蓝冰脉：没有它，背光的冰山和天是一个颜色 */ rr = mix(0.5, 0.18, bl); rn *= 1.25; vec3 vw = normalize(p - uCam); float bk = pow(max(dot(vw, uSunDir), 0.0), 2.0); o.e += vec3(0.04, 0.34, 0.5) * uSunCol * 0.14 * bk * (0.35 + 0.65 * t.y); /* 逆光透过冰体的青光 */ o.e += mix(uPal[b + 7], vec3(0.01, 0.34, 0.46), 0.5) * (0.4 + 1.0 * bl) * (1.0 - 0.6 * v1) * (0.45 + 0.55 * aux.x) * (uSkyAmb * 0.62 + uSunCol * (0.08 + 0.1 * max(dot(N, uSunDir), 0.0))) + vec3(0.01, 0.12, 0.26) * bl * uNight * 0.5; // 夜里冰自己发蓝光
      }
    else if (cls == 2) { vec3 V = normalize(uCam - p); float fr = pow(1.0 - abs(dot(N, V)), 2.0); vec3 rp = p - V * 1.6; vec4 inn = texture(uMat, vec3(rp.xz * 0.21 + rp.y * vec2(0.13, 0.17), 0.0)); vec3 gl = mix(uPal[b + 7], vec3(0.55, 0.2, 1.0), smoothstep(0.35, 0.65, m3)); rc = mix(uPal[b + 1], gl * 0.22, 0.5) ; rn *= 0.12; rr = 0.08; o.e += gl * (aux.z * aux.z * 0.55 + 0.10 * fr + 0.20 * smoothstep(0.55, 0.9, inn.z) + 0.03) * (0.35 + 0.65 * uNight); }
    else {
      if (cls == 3) { float jt = smoothstep(0.0, 0.07, abs(fract(y * 0.62 + m3) - 0.5)); rc = mix(uPal[b + 1], uPal[b], 0.25 + 0.6 * tn) * (0.5 + 0.5 * jt); rn *= 0.55; }
      if (cls == 5) { // 石灰岩：奶白的底，雨水拉下来的灰痕，悬挑底下一片橘；溶沟里是暖紫的影
        vec2 su = abs(N.x) > abs(N.z) ? p.zy : p.xy, sx = abs(N.x) > abs(N.z) ? gX.zy : gX.xy, sz = abs(N.x) > abs(N.z) ? gY.zy : gY.xy; const vec2 sk = vec2(0.061, 0.0085); float sr = tg(su * sk + 0.21, 1.0, sx * sk, sz * sk).z;
        rc = mix(vec3(0.33, 0.24, 0.2), vec3(0.72, 0.6, 0.44), smoothstep(0.15, 0.8, tn)); rc = mix(rc, vec3(0.62, 0.27, 0.11), clamp(aux.z * 0.75 + smoothstep(0.55, 0.85, m3) * 0.3, 0.0, 0.85)); rc = mix(rc, vec3(0.2, 0.19, 0.2), smoothstep(0.52, 0.74, sr) * 0.62 * smoothstep(3.0, 9.0, y) * (1.0 - aux.z)); rc *= mix(vec3(0.6, 0.5, 0.58), vec3(1.08), smoothstep(0.1, 0.5, t.y)); rn *= 1.15; }
      float top = N.y + rn.y * 0.55, ms = C.y * smoothstep(0.14, 0.42, top + (m3 - 0.5) * 0.62 + (0.5 - t.y) * 0.5 + (1.0 - aux.x) * 0.25) * smoothstep(2.0, 9.0, y + m3 * 5.0); // 岩隙与石台上的苔草
      vec3 mg = mix(uPal[b + 3], uPal[b + 4], clamp(m1 * 0.6 + tn * 0.5 - 0.15, 0.0, 1.0)) * (0.5 + 0.9 * t.x); rc = mix(rc, mg, ms * 0.92); rr = mix(rr, 0.95, ms); if (cls != 0) rc = mix(rc, mg, aux.y * (1.0 - smoothstep(cls == 5 ? 0.72 : 0.4, cls == 5 ? 1.0 : 0.75, slope)) * 0.85);
      float tide = exp(-pow((y - 0.5) * 1.15, 2.0)), barn = exp(-pow((y - 2.0 - m3) * 1.6, 2.0)); rc *= 1.0 - 0.5 * tide; rc = mix(rc, rc * vec3(0.8, 1.0, 0.66), tide * 0.5); rc += vec3(0.10, 0.095, 0.08) * barn * smoothstep(0.5, 0.75, t.x) * (1.0 - uKind.x); // 潮间带：藻黑一圈，藤壶一圈
      if (under > 0.0) { vec3 en = mix(vec3(0.2, 0.09, 0.12), vec3(0.1, 0.13, 0.05), smoothstep(0.3, 0.7, m3)); rc = mix(rc * 0.8, en * (0.4 + 1.2 * t.x), under * (0.35 + 0.45 * uBedW.x) * smoothstep(0.35, 0.7, t.x + m3 * 0.3)); } }
    rc = mix(rc, vec3(0.62, 0.67, 0.7), clamp(fall, 0.0, 0.85));
    float k = clamp((rockW - 0.5) * 1.6 + 0.5 + (t.y - hh) * 0.8 * (1.0 - abs(rockW * 2.0 - 1.0)), 0.0, 1.0); col = mix(col, rc, k); dn = mix(dn, rn, k); rough = mix(rough, rr, k); tone = mix(tone, t.x, k); hh = mix(hh, t.y, k); }
  if (uKind.z > 0.5 && LAND_MONO == 0 && mask > 0.01 && y > -0.5) { // 熔岩：冷壳裂开处露出火
    vec4 t = flatTap(p, ${TEX.lava}.0, 0.13); vec2 fl = p.xz * 0.05; float mv = tg(fl + vec2(uTime * 0.004, -uTime * 0.003), 5.0, gX.xz * 0.05, gY.xz * 0.05).z; float core = smoothstep(0.55, 0.98, mask), hot = clamp((0.56 - t.w) * 3.4 + core * 1.5 * mv - 0.15, 0.0, 1.0) * smoothstep(0.08, 0.45, mask);
    col = mix(col, uPal[b + 1] * (0.6 + t.w), smoothstep(0.05, 0.3, mask)); vec3 fire = mix(vec3(1.5, 0.09, 0.0), mix(vec3(6.5, 1.35, 0.03), vec3(14.0, 6.0, 0.8), smoothstep(0.6, 1.0, hot)), smoothstep(0.15, 0.7, hot)); o.e += fire * hot * (0.55 + 0.45 * mv) * (1.0 + 0.5 * uNight); o.e += vec3(0.5, 0.03, 0.002) * uNight * smoothstep(0.0, 0.5, mask) * 0.35; }
  if (uKind.y > 0.5 && LAND_MONO == 0 && y > 0.0) { o.e += mix(uPal[b + 7], vec3(1.0, 0.09, 0.7), smoothstep(0.4, 0.62, m1)) * mask * mask * (0.12 + 0.9 * smoothstep(0.42, 0.7, m3)) * (0.25 + 0.75 * uNight); o.e += mix(uPal[b + 7], vec3(0.5, 0.2, 1.0), m1) * smoothstep(0.7, 0.92, hh) * (1.0 - rockW) * (1.0 - smoothstep(0.16, 0.36, slope)) * smoothstep(0.5, 0.75, m3) * 0.2 * uNight; rough = mix(rough, 0.16, mask * 0.7); /* 夜光苔星星点点 */ }
  // 天气覆盖
  vec3 n = normalize(N + dn * (LAND_MONO == 1 ? 0.85 : 0.75)); float up = n.y;
  float sn = max(uSnow * smoothstep(0.45, 0.8, up + (hh - 0.5) * 0.35) * smoothstep(0.4, 1.8, y), uKind.x * step(0.5, isIce) * aux.y * smoothstep(0.55, 0.8, up)); if (uKind.x > 0.5) sn = max(sn, (1.0 - under) * smoothstep(0.62, 0.86, up + (hh - 0.5) * 0.3) * (1.0 - beach * wetL));
  if (sn > 0.0) { vec3 sc = vec3(0.80, 0.86, 0.93) * (0.9 + 0.18 * tone); col = mix(col, sc, sn); rough = mix(rough, 0.8, sn); o.e *= 1.0 - sn; n = normalize(mix(n, normalize(N + dn * 0.25), sn)); }
  float as = uAsh * smoothstep(0.62, 0.94, up + (tone - 0.5) * 0.3) * step(0.0, y); col = mix(col, vec3(0.085, 0.082, 0.082) * (0.7 + 0.6 * tone), as * 0.6); // 灰只积在平处和沟底，陡坡仍是黑岩
  float wt = uWet * step(0.0, y) * (1.0 - sn); col *= 1.0 - 0.38 * wt; rough = mix(rough, rough * 0.55, wt * (0.5 + 0.5 * up));
  // 岸线湿带：干湿交界收得窄，贴水处近乎镜面
  float wb = wetL * (1.0 - under) * (1.0 - sn * 0.7); col *= mix(1.0, 0.5, wb); rough = mix(rough, 0.17, wb * wb * 0.9); n = normalize(mix(n, N, wb * (1.0 - rockW) * 0.6)); col *= mix(1.0, 0.72, under);
  if (uRimH.b > 0.0 && y < -0.2) { // 没有日光的水下，岩面上长着一片片自己发光的苔网：静海青绿，风暴海电蓝
    // 陡壁按侧面投影：用平面坐标斜切会拉成一条条斑马纹
    vec3 aN = abs(N); vec2 u3 = aN.y > 0.62 ? p.xz : aN.x > aN.z ? p.zy : p.xy, dX3 = aN.y > 0.62 ? gX.xz : aN.x > aN.z ? gX.zy : gX.xy, dY3 = aN.y > 0.62 ? gY.xz : aN.x > aN.z ? gY.zy : gY.xy; vec4 lc = tg(u3 * 0.13, ${TEX.coral}.0, dX3 * 0.13, dY3 * 0.13), l2 = tg(u3 * 0.47 + 0.3, ${TEX.coral}.0, dX3 * 0.47, dY3 * 0.47);
    float pt = smoothstep(0.46, 0.80, m3 * 0.62 + m2 * 0.38 + (lc.z - 0.5) * 0.22), ve = 1.0 - smoothstep(0.0, 0.075, abs(lc.w - 0.48)), dt = smoothstep(0.70, 0.86, l2.z);
    vec3 g1 = uRimH.r < 0.12 ? mix(vec3(0.06, 0.24, 1.0), vec3(0.52, 0.10, 0.95), smoothstep(0.35, 0.65, m2)) : mix(vec3(0.02, 0.62, 0.50), vec3(0.42, 0.14, 0.85), smoothstep(0.42, 0.68, m2));
    o.e += g1 * (pt * (ve * ve * 0.34 + 0.03) + dt * 0.55 * smoothstep(0.25, 0.7, pt + ve * 0.35)) * (0.6 + 0.4 * sin(uTime * 0.5 + m1 * 14.0 + p.x * 0.3)) * smoothstep(-0.2, -1.5, y); }
  if (uRimH.b > 0.0 && uRimH.r < 0.12 && y > 1.0) { // 风暴海：雷劈进崖缝里，电光沿着缝慢慢地走（五六秒一趟，不闪）
    vec2 k2 = abs(N.x) > abs(N.z) ? p.zy : p.xy, ks = vec2(0.062, 0.031); vec2 dX = abs(N.x) > abs(N.z) ? gX.zy : gX.xy, dY = abs(N.x) > abs(N.z) ? gY.zy : gY.xy; vec4 vt = tg(k2 * ks, ${TEX.rock}.0, dX * ks, dY * ks); float cr = 1.0 - smoothstep(0.0, 0.055, abs(vt.w - 0.5)), run = 0.5 + 0.5 * sin(uTime * 1.1 - y * 0.11 + m1 * 19.0);
    o.e += mix(vec3(0.06, 0.32, 1.0), vec3(0.42, 0.12, 1.0), smoothstep(0.4, 0.6, m2)) * cr * smoothstep(0.42, 0.66, m3) * run * run * run * rockW * 0.55; }
  if (uRimH.b > 0.0 && y > 0.0) { float rm = 1.0 - max(dot(n, normalize(uCam - p)), 0.0); o.e += uRimH * rm * rm * rm * (0.25 + 0.75 * max(up, 0.0)); } // 静海冷紫、风暴海电蓝的轮廓光，与植被同一个数
  o.c = max(col, 0.0); o.r = clamp(rough, 0.05, 1.0); o.n = n; o.ao = aux.x * mix(1.0, 0.65 + 0.6 * hh, 0.7);
#if LAND_MONO == 0
  if (o.f > 0.0) { o.c = mix(o.c, dc, o.f); o.n = normalize(mix(o.n, N, o.f)); }
#endif
  return o; }
`;
const NORMAL = 'normal = normalize((viewMatrix * vec4(land.n, 0.0)).xyz);', EMIT = 'totalEmissiveRadiance += land.e;';
/** 顶点：细分距离渐变，细格取片、粗格取全域；粗细两级在交界处完全重合，故无裂缝 */
export const GROUND_VERT = /* glsl */ `
uniform highp sampler2DArray uTG; uniform highp sampler2D uGG; uniform vec4 uLod; attribute vec4 iA, iB; flat varying vec4 vTl; flat varying float vPi;
#ifdef LAND_COARSE
#define LSH 1
#else
#define LSH 0
#endif
float landH(ivec2 l) { return iA.w < 0.0 ? texelFetch(uGG, clamp(l >> 2, ivec2(0), ivec2(1023)), 0).r : texelFetch(uTG, ivec3((l - ivec2(iB.xy)) >> LSH, int(iA.w)), 0).r; }
vec3 landPos(vec2 g) { ivec2 a = ivec2(iA.xy), gi = ivec2(g); int s = int(iA.z); ivec2 f = a + gi * s, c = a + (gi / 2 * 2) * s;
  vec2 pf = vec2(f) * CELLM + ORGM, pc = vec2(c) * CELLM + ORGM; float d = length(vec3(pf - uLod.xy, uLod.z)), k = clamp((d / (uLod.w * iA.z) - 0.85) / 0.14, 0.0, 1.0);
  return vec3(mix(pf.x, pc.x, k), mix(landH(f), landH(c), k), mix(pf.y, pc.y, k)); }`;
const vertPars = (coarse: boolean, cell: number, org: number) => (coarse ? '#define LAND_COARSE\n' : '') + `#define CELLM ${cell.toFixed(4)}\n#define ORGM ${org.toFixed(4)}\n` + GROUND_VERT;

/** 把远影只乘到平行光上，别压暗灯火 */
function sunHook(m: THREE.Material): void {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= landSun;')).replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= land.ao; reflectedLight.indirectSpecular *= land.ao * land.ao;'); };
  m.customProgramCacheKey = () => key + '|sun';
}
/** 俯视镜头里九成的海床在九米以下，隔着水只剩一片颜色：在这儿就画完，整套物理光照、阴影、焦散都不走。明暗系数对着全套的结果调过 */
const leanBed = (cell: number, org: number, gn: number) => /* glsl */ `if (vWp.y < -9.0 && uCam.y > 1.5) {
      vec4 q_ = textureLod(uGlob, ((vWp.xz - ${org.toFixed(2)}) / ${(cell * 4).toFixed(4)} + 0.5) / ${gn.toFixed(1)}, 0.0); vec3 n_ = vec3(q_.x * 2.0 - 1.0, 0.0, q_.y * 2.0 - 1.0); n_.y = sqrt(max(0.02, 1.0 - dot(n_.xz, n_.xz))); int b_ = int(vPi + 0.5) * 8;
      float l_ = max(0.0, log2(distance(uCam, vWp) * 0.013)); vec4 a_ = textureLod(uMat, vec3(vWp.xz * 0.0041, 0.0), 0.0), c_ = textureLod(uMat, vec3(R2 * vWp.xz * 0.0173, 3.0), l_);
      vec3 k_ = deepBed(vWp.y, 1.0 - n_.y, clamp((a_.z - 0.5) * 1.9 + 0.5, 0.0, 1.0), a_.w, clamp((c_.z - 0.42) * 1.8 + 0.5, 0.0, 1.0), b_);
      gl_FragColor = vec4(k_ * (uSunCol * max(dot(n_, uSunDir), 0.0) * 0.31831 * cloudShade(vWp) + uSkyAmb * q_.z), 0.0); gl_FragColor.a = mix(1.0, 0.0, uMask); return; }
      `;
export function groundMaterial(u: LandUniforms, detail: 0 | 1, coarse: boolean, cell: number, org: number, tn: number, gn: number, lean = false): { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const o: PatchOpts = { uniforms: u, vertPars: vertPars(coarse, cell, org), vert: `transformed = landPos(position.xz); vTl = vec4(iB.xy * CELLM + ORGM, iB.zw); vPi = iB.w;`,
    fragPars: `#define LAND_MONO 0\n#define LAND_DETAIL ${detail}\nflat varying vec4 vTl; flat varying float vPi; uniform sampler2DArray uTile; uniform sampler2D uGlob;\n${FN}`,
    frag: `${lean ? leanBed(cell, org, gn) : ''}gX = dFdx(vWp); gY = dFdy(vWp); vec4 mp; vec2 tuv = (vWp.xz - vTl.xy) / ${cell.toFixed(4)};
      vec2 te = min(tuv, 512.0 - tuv); float tk = vTl.z < 0.0 ? 0.0 : smoothstep(0.0, 28.0, min(te.x, te.y)); vec4 mq = vec4(0.0); // 细片到边上渐渐换成全域图：两边坡度精细不一，硬切会在海床上切出一条直线
      if (tk > 0.0) mq = textureGrad(uTile, vec3((tuv + 0.5) / 513.0, vTl.z), gX.xz / ${(cell * 513).toFixed(3)}, gY.xz / ${(cell * 513).toFixed(3)}); mp = mq; if (tk < 1.0) mp = mix(textureGrad(uGlob, ((vWp.xz - ${org.toFixed(2)}) / ${(cell * 4).toFixed(4)} + 0.5) / ${gn.toFixed(1)}, gX.xz / ${(cell * 4 * gn).toFixed(2)}, gY.xz / ${(cell * 4 * gn).toFixed(2)}), mq, tk);
      vec3 mN = vec3(mp.x * 2.0 - 1.0, 0.0, mp.y * 2.0 - 1.0); mN.y = sqrt(max(0.02, 1.0 - dot(mN.xz, mN.xz)));
      Srf land = surface(vWp, normalize(mN), vec4(mp.z, 0.0, 0.0, 0.0), 0, int(vPi + 0.5), mp.w); diffuseColor.rgb = land.c; roughnessFactor = land.r; float landSun = farSun(vWp, mN); if (land.f < 1.0) landSun *= mix(causticNet(vWp), 1.0, land.f);`,
    fragNormal: NORMAL, fragEmissive: EMIT };
  void tn; const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 1 }), o); sunHook(mat);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${o.vertPars}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = landPos(position.xz); vTl = iB; vPi = 0.0;'); };
  depth.customProgramCacheKey = () => 'nd|landdepth' + (coarse ? 1 : 0);
  return { mat, depth };
}
export function monoMaterial(u: LandUniforms, detail: 0 | 1): THREE.MeshStandardMaterial {
  const m = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), { uniforms: u,
    vertPars: 'attribute vec4 aux; varying vec4 vAux; varying vec3 vMN;', vert: 'vAux = aux; vMN = mat3(batchingMatrix) * normal;',
    fragPars: `#define LAND_MONO 1\n#define LAND_DETAIL ${detail}\nvarying vec4 vAux; varying vec3 vMN;\n${FN}`,
    frag: `gX = dFdx(vWp); gY = dFdy(vWp); int cw = int(vAux.w * 255.0 / 16.0 + 0.5); vec3 mN = normalize(vMN); Srf land = surface(vWp, mN, vAux, cw / 2, cw % 2, 0.0); diffuseColor.rgb = land.c; roughnessFactor = land.r; float landSun = farSun(vWp, mN) * causticNet(vWp);`,
    fragNormal: NORMAL, fragEmissive: EMIT });
  sunHook(m); return m;
}
