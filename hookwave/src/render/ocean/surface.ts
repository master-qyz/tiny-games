// 海面形状的解析部分：涌浪、岸边衰减与拍岸浪、局部形变。每条公式 GLSL 与 JS 并排写，改一边必须改另一边。
import * as THREE from 'three';
import type { SurfaceFeature } from '../api';
import type { SeaLook } from '../../core/types';
import { TAU, clamp, smooth } from '../../core/math';
import { CpuWaves, G, PERIOD } from './spectrum';

export const MAX_FEAT = 8, KIND: Record<SurfaceFeature['kind'], number> = { bulge: 1, whirlpool: 2, trench: 3, ring: 4, calm: 5 };
/** 推岸浪的常数：浪头间距 13 米（近岸收到 9 米，三道白边正好同时可见）；周期 8 秒，量化到 PERIOD */
export const SHORE_T = PERIOD / 25; const SK = TAU / 13, SW = TAU / SHORE_T;

export const SURF_UNIFORMS = {
  uDisp: { value: null as THREE.Texture | null }, uDeriv: { value: null as THREE.Texture | null },
  uCasc: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, // cos/L sin/L N/L 权重
  uSwA: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, // 方向xz 波数 振幅
  uSwB: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, // 相位 水平振幅 波长 附加：[0] 近岸收浪 [1] 1/起衰水深 [2] 有效波高 [3] 滩坡爬高
  uFeatA: { value: Array.from({ length: MAX_FEAT }, () => new THREE.Vector4()) }, // x z r h
  uFeatB: { value: Array.from({ length: MAX_FEAT }, () => new THREE.Vector4()) }, // 种类 a b 附加
  uFeatN: { value: 0 },
  uShore: { value: null as THREE.Texture | null }, uShoreB: { value: new THREE.Vector4() }, uShoreK: { value: new THREE.Vector4() }, // 西北角xz 1/边长 开关 | 拍岸浪高 时间(取模) 海床深度 岸距可用
  uRip: { value: null as THREE.Texture | null }, uRipB: { value: new THREE.Vector4() }, // 中心xz 1/边长 强度
  uFld: { value: null as THREE.Texture | null }, uFldB: { value: new THREE.Vector4() },
};

export const GLSL_SURF = /* glsl */ `
#define CASC ${'${CASC}'}
uniform highp sampler2DArray uDisp, uDeriv; uniform vec4 uCasc[3];
uniform vec4 uSwA[4], uSwB[4], uFeatA[${MAX_FEAT}], uFeatB[${MAX_FEAT}]; uniform int uFeatN;
uniform highp sampler2D uShore, uRip, uFld; uniform vec4 uShoreB, uShoreK, uRipB, uFldB;
vec2 cascUv(vec2 p, vec4 c) { return vec2(c.x * p.x + c.y * p.y, -c.y * p.x + c.x * p.y); }
/** 返回 深度（正为水）与到岸距离 */
vec2 shoreAt(vec2 p) {
  if (uShoreB.w < 0.5) return vec2(uShoreK.z, 1e4);
  vec2 uv = (p - uShoreB.xy) * uShoreB.z; vec2 e = abs(uv - 0.5); float o = smoothstep(0.47, 0.499, max(e.x, e.y));
  vec2 s = textureLod(uShore, clamp(uv, 0.0, 1.0), 0.0).rg; float d = -s.x;
  return mix(vec2(d, uShoreK.w > 0.5 ? s.y : d * 9.0), vec2(uShoreK.z, 1e4), o);
}
float shoreNoise(vec2 p) { return sin(p.x * 0.043 + 1.7 + sin(p.y * 0.021)) * sin(p.y * 0.037 + 0.6) + 0.45 * sin((p.x - p.y) * 0.083 + 2.1) + 0.16 * sin((p.x + p.y * 0.6) * 0.31 + 0.9); }
float shorePhase(vec2 p, float s, float n) { return s * ${SK.toFixed(6)} * (1.0 + 6.0 / (max(s, 0.0) + 14.0)) + uShoreK.y * ${SW.toFixed(6)} + n * 1.5; }
/** 拍岸浪：x 高度 y 相位。相位随到岸距离增大而减小，浪峰向岸推进；近岸前坡变陡 */
vec2 shoreWave(vec2 p, vec2 s) {
  if (s.y > 90.0 || uShoreK.x <= 0.0) return vec2(0.0);
  float n = shoreNoise(p), ph = shorePhase(p, s.y, n);
  float c = pow(0.5 + 0.5 * sin(ph + 0.55 * cos(ph)), 2.6);
  float e = (1.0 - smoothstep(1.4, 5.0, s.x)) * (1.0 - smoothstep(30.0, 90.0, s.y)) * smoothstep(-1.2, 0.9, s.x);
  return vec2(uShoreK.x * e * (c - 0.3) * (0.7 + 0.35 * n), ph);
}
float featAtt(vec2 p) {
  float a = 1.0;
  for (int i = 0; i < ${MAX_FEAT}; i++) { if (i >= uFeatN) break; float k = uFeatB[i].x; if (k != 5.0 && k != 2.0) continue;
    vec2 d = p - uFeatA[i].xy; float q = dot(d, d) / (uFeatA[i].z * uFeatA[i].z), g = max(0.0, 1.0 - q); a *= 1.0 - (k == 5.0 ? uFeatA[i].w : 0.75) * g * g; }
  return a;
}
float featH(vec2 p) {
  float y = 0.0;
  for (int i = 0; i < ${MAX_FEAT}; i++) { if (i >= uFeatN) break; vec4 A = uFeatA[i], B = uFeatB[i]; vec2 d = p - A.xy; float l = length(d), r = A.z, h = A.w;
    if (B.x == 1.0) { float q = l / r, g = max(0.0, 1.0 - q * q * q / 2.6), m = (q - 1.55) / 0.3; y += h * (g * g - 0.07 * exp(-m * m)); }
    else if (B.x == 2.0) { float q = l / r; if (q < 1.0) { float g = 1.0 - q * q; y -= h * g * g / (1.0 + 22.0 * q * q); y += h * 0.045 * sin(3.0 * atan(d.y, d.x) + 7.0 * log(q + 0.05) + B.w) * smoothstep(0.08, 0.3, q) * g; } }
    else if (B.x == 3.0) { vec2 ax = vec2(-sin(B.y), -cos(B.y)); float u = abs(dot(d, ax)) / B.z, v = abs(d.x * ax.y - d.y * ax.x) / r; float e = 1.0 - smoothstep(0.6, 1.0, u), g = max(0.0, 1.0 - v * v), m = max(0.0, 1.0 - abs(v - 1.25) / 0.75); y += e * h * (0.16 * m * m * (3.0 - 2.0 * m) - g * g); }
    else if (B.x == 4.0) { float x = (l - B.z) / B.y; y += h * (exp(-2.0 * x * x) - 0.35 * exp(-2.0 * (x + 1.4) * (x + 1.4))); }
  }
  return y;
}
float iceGpu(vec2 p) { vec2 u = (p - uFldB.xy) * uFldB.z + 0.5, k = abs(u - 0.5); return max(k.x, k.y) > 0.495 ? 0.0 : min(1.0, textureLod(uFld, u, 0.0).a); }
float ampAt(vec2 p, vec2 s) { return clamp(s.x * uSwB[1].w, 0.08, 1.0) * (1.0 - uSwB[0].w * (1.0 - smoothstep(14.0, 110.0, s.y))) * featAtt(p); } // 第二项：岸边避风，大浪的海里港口也停得住船
/** 涌浪：位移与坡度。sp 为网格间距，间距跟不上波长时淡出 */
void swell(vec2 p, float sp, out vec3 d, out vec2 sl) {
  d = vec3(0.0); vec2 a = vec2(0.0); float j = 1.0;
  for (int i = 0; i < 4; i++) { vec4 A = uSwA[i]; float f = A.w * (1.0 - smoothstep(0.22, 0.45, sp / uSwB[i].z)); float ph = A.z * dot(A.xy, p) - uSwB[i].x, s = sin(ph), c = cos(ph), q = uSwB[i].y / max(A.w, 1e-4) * f;
    d += vec3(-A.x * q * s, f * c, -A.y * q * s); a -= A.xy * (A.z * f * s); j -= A.z * q * c; }
  sl = a / max(j, 0.4);
}
/** 未位移坐标 p 处的总位移。sp=0 时与 CPU 完全同式（另含 CPU 不计的短波级联） */
vec3 surfDisp(vec2 p, float sp, out vec2 macro, out float A, out vec2 sh) {
  sh = shoreAt(p); A = ampAt(p, sh); if (uFldB.w > 0.0) A *= 1.0 - 0.88 * iceGpu(p); vec3 d; swell(p, sp, d, macro);
  for (int c = 0; c < CASC; c++) { vec4 k = uCasc[c]; d += textureLod(uDisp, vec3(cascUv(p, k), float(c)), max(0.0, log2(max(sp * k.z, 1e-3)))).xyz * k.w; }
  d *= A; macro *= A;
  d.y += shoreWave(p, sh).x + featH(p); return d;
}`;
export const surfGlsl = (casc: number) => GLSL_SURF.replace('${CASC}', String(casc));

const half = (h: number) => { const e = (h >> 10) & 31, f = h & 1023, s = h & 0x8000 ? -1 : 1; return e === 0 ? s * f * 5.9604644775390625e-8 : e === 31 ? s * 65504 : s * Math.pow(2, e - 15) * (1 + f / 1024); };
/** 半精度一共就六万多个数，先全算好，用时查表。岸边高度图会就地改写，所以不另存一份解好的 */
let HALF: Float32Array | null = null; const halves = () => { if (!HALF) { HALF = new Float32Array(65536); for (let i = 0; i < 65536; i++) HALF[i] = half(i); } return HALF; };
/** CPU 侧海面。与上面的 GLSL 逐条对应 */
export class CpuSurface {
  waves = new CpuWaves(); features: SurfaceFeature[] = []; private u = SURF_UNIFORMS; private fd = { x: 0, y: 0, z: 0 }; private sh = { d: 0, s: 0 };
  private tex: { data: ArrayLike<number>; w: number; h: number; ch: number; /** 半精度的查表 */ lut: Float32Array | null } | null = null; private hf: ((x: number, z: number) => number) | null = null;
  /** 冰封处浪幅被压平，由 index 提供 */
  iceAt: (x: number, z: number) => number = () => 0;
  setShore(tex: THREE.Texture | null, b: { x: number; z: number; size: number } | null, hf?: (x: number, z: number) => number) {
    this.tex = null; this.hf = hf ?? null; const u = this.u;
    if (!tex || !b) { u.uShoreB.value.set(0, 0, 0, 0); u.uShore.value = null; return; }
    u.uShore.value = tex; u.uShoreB.value.set(b.x, b.z, 1 / b.size, 1); u.uShoreK.value.w = tex.format === THREE.RedFormat ? 0 : 1;
    const im = tex.image as { data?: ArrayLike<number>; width: number; height: number } | undefined;
    if (im?.data && (tex.type === THREE.HalfFloatType || tex.type === THREE.FloatType)) this.tex = { data: im.data, w: im.width, h: im.height, ch: Math.round(im.data.length / (im.width * im.height)), lut: tex.type === THREE.HalfFloatType ? halves() : null };
  }
  private shore(x: number, z: number) {
    const u = this.u, b = u.uShoreB.value, k = u.uShoreK.value, o = this.sh; o.d = k.z; o.s = 1e4; if (b.w < 0.5) return o;
    const U = (x - b.x) * b.z, V = (z - b.y) * b.z, f = smooth(0.47, 0.499, Math.max(Math.abs(U - 0.5), Math.abs(V - 0.5))); if (f >= 1) return o;
    let h: number, s = 0; const t = this.tex;
    if (t) { // 一帧要问上千次：不建闭包，直接按下标取四角
      const D = t.data, L = t.lut, n = t.ch, px = clamp(clamp(U) * t.w - 0.5, 0, t.w - 1.001), py = clamp(clamp(V) * t.h - 0.5, 0, t.h - 1.001), i = Math.floor(px), j = Math.floor(py), a = px - i, c = py - j, A = 1 - a, C = 1 - c, o0 = (j * t.w + i) * n, o1 = o0 + t.w * n;
      if (L) { h = (L[D[o0]!]! * A + L[D[o0 + n]!]! * a) * C + (L[D[o1]!]! * A + L[D[o1 + n]!]! * a) * c; if (n > 1) s = (L[D[o0 + 1]!]! * A + L[D[o0 + n + 1]!]! * a) * C + (L[D[o1 + 1]!]! * A + L[D[o1 + n + 1]!]! * a) * c; }
      else { h = (D[o0]! * A + D[o0 + n]! * a) * C + (D[o1]! * A + D[o1 + n]! * a) * c; if (n > 1) s = (D[o0 + 1]! * A + D[o0 + n + 1]! * a) * C + (D[o1 + 1]! * A + D[o1 + n + 1]! * a) * c; }
    } else if (this.hf) h = this.hf(x, z); else return o;
    const d = -h; if (k.w < 0.5 || !t || t.ch < 2) s = d * 9; o.d += (d - o.d) * (1 - f); o.s += (s - o.s) * (1 - f); return o;
  }
  depthAt(x: number, z: number) { return this.shore(x, z).d; }
  /** 位移写入 out（xz 水平，y 高度） */
  disp(x: number, z: number, out: { x: number; y: number; z: number }) {
    const u = this.u, sh = this.shore(x, z), f = this.fd; this.waves.sample(x, z, f); let X = f.x, Y = f.y, Z = f.z;
    for (let i = 0; i < 4; i++) { const A = u.uSwA.value[i]!, B = u.uSwB.value[i]!, ph = A.z * (A.x * x + A.y * z) - B.x, s = Math.sin(ph); X -= A.x * B.y * s; Y += A.w * Math.cos(ph); Z -= A.y * B.y * s; }
    let a = clamp(sh.d * u.uSwB.value[1]!.w, 0.08, 1) * (1 - u.uSwB.value[0]!.w * (1 - smooth(14, 110, sh.s))) * (1 - 0.88 * this.iceAt(x, z)), y = 0;
    for (let i = 0, n = this.features.length ? u.uFeatN.value : 0; i < n; i++) { // 只认已经报给显卡的那几项：这一帧才添的，格子里还是上一次的旧浪
      const A = u.uFeatA.value[i]!, B = u.uFeatB.value[i]!, dx = x - A.x, dz = z - A.y, l = Math.hypot(dx, dz), r = A.z, h = A.w;
      if (B.x === 5 || B.x === 2) { const g = Math.max(0, 1 - (l * l) / (r * r)); a *= 1 - (B.x === 5 ? h : 0.75) * g * g; }
      if (B.x === 1) { const q = l / r, g = Math.max(0, 1 - (q * q * q) / 2.6), m = (q - 1.55) / 0.3; y += h * (g * g - 0.07 * Math.exp(-m * m)); }
      else if (B.x === 2) { const q = l / r; if (q < 1) { const g = 1 - q * q; y -= (h * g * g) / (1 + 22 * q * q); y += h * 0.045 * Math.sin(3 * Math.atan2(dz, dx) + 7 * Math.log(q + 0.05) + B.w) * smooth(0.08, 0.3, q) * g; } }
      else if (B.x === 3) { const ax = -Math.sin(B.y), az = -Math.cos(B.y), U = Math.abs(dx * ax + dz * az) / B.z, v = Math.abs(dx * az - dz * ax) / r, e = 1 - smooth(0.6, 1, U), g = Math.max(0, 1 - v * v), m = Math.max(0, 1 - Math.abs(v - 1.25) / 0.75); y += e * h * (0.16 * m * m * (3 - 2 * m) - g * g); }
      else if (B.x === 4) { const q = (l - B.z) / B.y; y += h * (Math.exp(-2 * q * q) - 0.35 * Math.exp(-2 * (q + 1.4) * (q + 1.4))); }
    }
    const K = u.uShoreK.value;
    if (sh.s <= 90 && K.x > 0) {
      const n = Math.sin(x * 0.043 + 1.7 + Math.sin(z * 0.021)) * Math.sin(z * 0.037 + 0.6) + 0.45 * Math.sin((x - z) * 0.083 + 2.1) + 0.16 * Math.sin((x + z * 0.6) * 0.31 + 0.9), ph = sh.s * SK * (1 + 6 / (Math.max(sh.s, 0) + 14)) + K.y * SW + n * 1.5;
      const c = Math.pow(0.5 + 0.5 * Math.sin(ph + 0.55 * Math.cos(ph)), 2.6), e = (1 - smooth(1.4, 5, sh.d)) * (1 - smooth(30, 90, sh.s)) * smooth(-1.2, 0.9, sh.d); y += K.x * e * (c - 0.3) * (0.7 + 0.35 * n);
    }
    out.x = X * a; out.y = Y * a + y; out.z = Z * a; return out;
  }
  /** 反解水平偏移转几圈。小浪的海两圈就够，一圈就是一次整套计算 */ turns = 3;
  private o = { x: 0, y: 0, z: 0 };
  heightAt(x: number, z: number): number { const o = this.o; let px = x, pz = z; for (let i = 0; i < this.turns; i++) { this.disp(px, pz, o); px = x - o.x; pz = z - o.z; } this.disp(px, pz, o); this.ix = px - x; this.iz = pz - z; return o.y; }
  /** 上一次 heightAt 反解出的水平偏移：未位移坐标减去所求坐标 */ ix = 0; iz = 0;

  /** 潟湖收浪，见 tune.ts */ lagoon = 0;
  private dirs = [0, 0, 0, 0];
  /** 涌浪方向在进入海域时定死：绕原点转动方向会让远处的波峰横着扫过去 */
  setSwell(look: SeaLook, dir: number) { [0, 0.42, -0.58, 1.05].forEach((o, i) => { this.dirs[i] = dir + o; }); const k = [1, 0.69, 0.47, 1.31]; k.forEach((m, i) => { const a = this.dirs[i]!, L = look.swell[1] * m * (1 - 0.36 * smooth(2.6, 5, look.swell[0])), K = TAU / L; // 大浪收短波长：同样的浪高，坡陡了才像墙
      this.u.uSwA.value[i]!.set(-Math.sin(a), -Math.cos(a), K, 0); this.u.uSwB.value[i]!.z = L; }); }
  updateSwell(look: SeaLook, t: number, scale: number) {
    const w = [1, 0.62, 0.42, 0.6], sum = Math.sqrt(w.reduce((s, x) => s + x * x, 0)), sg = (look.swell[0] * scale) / 4 * Math.SQRT2; let ka = 0; const Hs = Math.max(0.3, look.swell[0] * scale), v = this.u.uSwB.value; v[0]!.w = Math.max(this.lagoon, 0.62 * smooth(1.2, 4.5, Hs)); v[1]!.w = 1 / Math.max(4, 2.2 * Hs); v[2]!.w = Hs; // 浪高超过水深的一半就该碎了，不能把海底露出来
    for (let i = 0; i < 4; i++) ka += this.u.uSwA.value[i]!.z * w[i]! / sum * sg;
    const q = Math.min(1.15, 0.8 / Math.max(ka, 1e-4)) * Math.min(1.15, 0.45 + look.choppy * 0.6);
    for (let i = 0; i < 4; i++) { const A = this.u.uSwA.value[i]!, B = this.u.uSwB.value[i]!; A.w = (w[i]! / sum) * sg; B.x = (Math.sqrt(G * A.z) * t) % TAU; B.y = A.w * q; }
  }
  updateFeatures(list: SurfaceFeature[], t: number) {
    this.features = list; const n = Math.min(MAX_FEAT, list.length); this.u.uFeatN.value = n;
    for (let i = 0; i < n; i++) { const f = list[i]!, A = this.u.uFeatA.value[i]!, B = this.u.uFeatB.value[i]!; A.set(f.x, f.z, Math.max(0.5, f.r), f.h);
      const R = f.b == null ? f.r : f.b <= 1 ? f.r * f.b : f.b;
      if (f.kind === 'ring') B.set(4, f.a ?? Math.max(2.5, 0.16 * f.r), R, 0); else if (f.kind === 'trench') B.set(3, f.a ?? 0, f.b ?? f.r * 4, 0); else B.set(KIND[f.kind], f.a ?? 0, f.b ?? 0, (t * (1.6 + 14 / Math.sqrt(Math.max(4, f.r)))) % TAU); }
  }
}
