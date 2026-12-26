// 大气散射模型（Hillaire 2020 的思路）：透射与多次散射表在 CPU 上算好，既上传给 GPU 画天，
// 又在 CPU 上直接求主光、环境光、天边颜色。两边同一份数据，远岛才能真正融进天边。
import * as THREE from 'three';
import { clamp, lerp } from '../../core/math';
import { GLSL_TONEK } from './palette';

export type V3 = [number, number, number];
const RG = 6360, RT = 6460, HR = 8, HM = 1.2, TW = 128, TH = 32, MW = 24, MH = 12;
const RAY: V3 = [5.802e-3, 13.558e-3, 33.1e-3], OZ: V3 = [1.0e-3, 2.8e-3, 0.13e-3], MIE_S = 3.996e-3, MIE_A = 0.444e-3, // 臭氧加半：黄昏天顶才是青而不是灰紫
  MW3: V3 = [0.80, 1.0, 1.30], // 气溶胶随波长的差异：日落由黄转橙，白天的霾偏蓝
  HH = Math.sqrt(RT * RT - RG * RG);
/** 天空方位 / 仰角 ↔ 贴图坐标。仰角按 a·v+(1-a)·v² 分布，把分辨率让给看得最多的天边 */
export const PANO_A = 0.35;
export const GLSL_PANO = /* glsl */ `
#define PANO_A ${PANO_A}
vec2 panoUv(vec3 d) { float e = clamp(asin(clamp(d.y, 0.0, 1.0)) * 0.63661977, 0.0, 1.0); return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, (sqrt(PANO_A * PANO_A + 4.0 * (1.0 - PANO_A) * e) - PANO_A) / (2.0 * (1.0 - PANO_A))); }
vec3 panoDir(vec2 uv) { float a = (uv.x - 0.5) * 6.2831853, e = (PANO_A * uv.y + (1.0 - PANO_A) * uv.y * uv.y) * 1.5707963, c = cos(e); return vec3(cos(a) * c, sin(e), sin(a) * c); }`;
/** 只含大气的天空表：方位以太阳为零点、两侧加密。x = 0.5 ± 映射 */
export const GLSL_SKYLUT = /* glsl */ `
uniform sampler2D uSkyLut; uniform vec2 uSunAz;
vec3 skyLut(vec3 d) { float e = clamp(asin(clamp(d.y, 0.0, 1.0)) * 0.63661977, 0.0, 1.0);
  float a = atan(d.x * uSunAz.y - d.z * uSunAz.x, dot(d.xz, uSunAz) + 1e-7) * 0.31830989;
  float x = (sqrt(0.09 + 2.8 * abs(a)) - 0.3) / 1.4; return texture2D(uSkyLut, vec2(0.5 + 0.5 * sign(a) * x, (sqrt(PANO_A * PANO_A + 4.0 * (1.0 - PANO_A) * e) - PANO_A) / (2.0 * (1.0 - PANO_A)))).rgb; }`;

/** 天空亮度软压：天边比天顶亮十倍是真的，但画面里只留三四倍，蓝才蓝得起来 */
const COMP = 0.50;
export const lum = (c: V3) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
/** sat 随日高：低日角时把橙与青再拉开一点 */
export const comp = (c: V3, sat: number): V3 => { const l = lum(c), k = 1 / (1 + COMP * Math.pow(Math.max(l, 1e-6), 0.6)); for (let i = 0; i < 3; i++) c[i] = Math.max(0, l + (c[i]! - l) * sat) * k; return c; };
export interface Light { dir: V3; col: V3 }

export class Atmos {
  mie = 1; tint: V3 = [1, 1, 1]; private T = new Float32Array(TW * TH * 3); private M = new Float32Array(MW * MH * 3);
  readonly tT = tex(TW, TH); readonly tM = tex(MW, MH); version = 0;
  /** 浊度换算成气溶胶倍率；tint 让火山灰、海霾带自己的颜色 */
  set(turb: number, tint: V3) {
    const m = 0.32 + (turb - 1) * 0.36 + (turb - 1) ** 2 * 0.02, l = Math.max(...tint, 1e-3), t = tint.map((v) => lerp(1, v / l, 0.45)) as V3;
    if (this.version && Math.abs(m - this.mie) < 0.02 && t.every((v, i) => Math.abs(v - this.tint[i]!) < 0.01)) return;
    this.mie = m; this.tint = t; this.build(); this.version++;
  }
  private ext(h: number, o: V3) { const r = Math.exp(-h / HR), m = Math.exp(-h / HM) * this.mie * (MIE_S + MIE_A), z = Math.max(0, 1 - Math.abs(h - 25) / 15); for (let i = 0; i < 3; i++) o[i] = RAY[i]! * r + m * MW3[i]! + OZ[i]! * z; }
  private build() {
    const e: V3 = [0, 0, 0];
    for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
      const x = i / (TW - 1), rho = (j / (TH - 1)) * HH, r = Math.sqrt(rho * rho + RG * RG), dn = RT - r, dx = rho + HH, d = dn + x * (dx - dn), mu = d < 1e-4 ? 1 : clamp((HH * HH - rho * rho - d * d) / (2 * r * d), -1, 1);
      const o: V3 = [0, 0, 0]; let p = 0;
      for (let k = 0; k < 32; k++) { const b = ((k + 1) / 32) ** 1.6 * d, t = (p + b) / 2, h = Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG; this.ext(Math.max(h, 0), e); for (let c = 0; c < 3; c++) o[c]! += e[c]! * (b - p); p = b; }
      for (let c = 0; c < 3; c++) this.T[(j * TW + i) * 3 + c] = Math.exp(-o[c]!);
    }
    // 多次散射：每个（日高, 海拔）对球面积分一次，按几何级数求和
    const T: V3 = [0, 0, 0], N = 32;
    for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
      const mus = (i / (MW - 1)) * 1.3 - 0.3, h0 = (j / (MH - 1)) ** 2 * 60 + 0.01, r0 = RG + h0, sx = Math.sqrt(Math.max(0, 1 - mus * mus)), L: V3 = [0, 0, 0], F: V3 = [0, 0, 0];
      for (let n = 0; n < N; n++) {
        const y = 1 - (2 * (n + 0.5)) / N, a = n * 2.39996, q = Math.sqrt(1 - y * y), dx = Math.cos(a) * q;
        const hit = y < 0 ? -r0 * y - Math.sqrt(Math.max(0, r0 * r0 * y * y - (r0 * r0 - RG * RG))) : NaN, ground = y < 0 && r0 * r0 * y * y > r0 * r0 - RG * RG, tm = ground ? hit : -r0 * y + Math.sqrt(r0 * r0 * y * y - r0 * r0 + RT * RT);
        const tr: V3 = [1, 1, 1]; let p = 0;
        for (let k = 0; k < 14; k++) {
          const b = ((k + 1) / 14) ** 1.7 * tm, t = (p + b) / 2, ds = b - p; p = b; const px = dx * t, py = r0 + y * t, pz2 = (q * q - dx * dx) * t * t, r = Math.sqrt(px * px + py * py + pz2), h = Math.max(0, r - RG), ms = (px * sx + py * mus) / r;
          this.ext(h, e); this.trans(h, ms, T); const R = Math.exp(-h / HR), Mi = Math.exp(-h / HM) * this.mie * MIE_S;
          for (let c = 0; c < 3; c++) { const s = RAY[c]! * R + Mi * MW3[c]! * this.tint[c]!, st = Math.exp(-e[c]! * ds), w = (tr[c]! * (1 - st)) / Math.max(e[c]!, 1e-7) * s; L[c]! += (w * T[c]!) / (4 * Math.PI); F[c]! += w; tr[c]! *= st; }
        }
        if (ground) { this.trans(0, mus, T); for (let c = 0; c < 3; c++) L[c]! += (tr[c]! * T[c]! * Math.max(0, mus) * 0.12) / Math.PI; }
      }
      for (let c = 0; c < 3; c++) this.M[(j * MW + i) * 3 + c] = L[c]! / N / (1 - Math.min(0.95, F[c]! / N));
    }
    upload(this.tT, this.T); upload(this.tM, this.M);
  }
  /** 海拔 h 千米处朝 mu 方向到大气外的透射率，含地影 */
  trans(h: number, mu: number, o: V3): V3 {
    const r = RG + Math.max(h, 0.001), rho = Math.sqrt(Math.max(0, r * r - RG * RG)), mh = -rho / r;
    if (mu < mh - 0.012) { o[0] = o[1] = o[2] = 0; return o; }
    const vis = clamp((mu - mh + 0.012) / 0.018), m = Math.max(mu, mh + 1e-4), d = -r * m + Math.sqrt(Math.max(0, r * r * (m * m - 1) + RT * RT)), dn = RT - r, dx = rho + HH;
    bil(this.T, TW, TH, clamp((d - dn) / (dx - dn)), clamp(rho / HH), o); const v = vis * vis * (3 - 2 * vis); o[0] *= v; o[1] *= v; o[2] *= v; return o;
  }
  private ms(h: number, mu: number, o: V3) { return bil(this.M, MW, MH, clamp((mu + 0.3) / 1.3), Math.sqrt(clamp(h / 60)), o); }
  /** 站在海面向 d 看去的天空辐亮度（无云），与 GPU 天空表同式 */
  sky(d: V3, lights: Light[], o: V3): V3 {
    const y = Math.max(d[1], 0.0), r0 = RG + 0.05, tm = -r0 * y + Math.sqrt(r0 * r0 * (y * y - 1) + RT * RT), tr: V3 = [1, 1, 1], e: V3 = [0, 0, 0], T: V3 = [0, 0, 0], M: V3 = [0, 0, 0], st: V3 = [0, 0, 0]; let p = 0; o[0] = o[1] = o[2] = 0;
    for (let k = 0; k < 16; k++) {
      const b = ((k + 1) / 16) ** 2 * tm, t = p + (b - p) * 0.4, ds = b - p; p = b; const X = d[0] * t, Y = r0 + y * t, Z = d[2] * t, r = Math.sqrt(X * X + Y * Y + Z * Z), h = Math.max(0, r - RG);
      this.ext(h, e); const R = Math.exp(-h / HR), Mi = Math.exp(-h / HM) * this.mie * MIE_S; for (let i = 0; i < 3; i++) st[i] = Math.exp(-e[i]! * ds);
      for (const l of lights) {
        const ms = (X * l.dir[0] + Y * l.dir[1] + Z * l.dir[2]) / r, c = d[0] * l.dir[0] + y * l.dir[1] + d[2] * l.dir[2]; this.trans(h, ms, T); this.ms(h, ms, M); const pr = 0.0596831 * (1 + c * c), pm = hg(c);
        for (let i = 0; i < 3; i++) { const sr = RAY[i]! * R, sm = Mi * MW3[i]! * this.tint[i]!; o[i]! += tr[i]! * ((sr * pr + sm * pm) * T[i]! + (sr + sm) * M[i]!) * l.col[i]! * ((1 - st[i]!) / Math.max(e[i]!, 1e-7)); }
      }
      for (let i = 0; i < 3; i++) tr[i]! *= st[i]!;
    }
    return o;
  }
  dispose() { this.tT.dispose(); this.tM.dispose(); }
}
const hg = (c: number) => { const g = 0.78, q = 1 + g * g - 2 * g * c; return (0.0596831 * ((1 - g * g) * (1 + c * c)) / (2 + g * g) / (q * Math.sqrt(q))) * 2; };
function bil(a: Float32Array, w: number, h: number, u: number, v: number, o: V3) {
  const x = u * (w - 1), y = v * (h - 1), i = Math.min(x | 0, w - 2), j = Math.min(y | 0, h - 2), f = x - i, g = y - j, k = (j * w + i) * 3, l = k + w * 3;
  for (let c = 0; c < 3; c++) o[c] = (a[k + c]! * (1 - f) + a[k + 3 + c]! * f) * (1 - g) + (a[l + c]! * (1 - f) + a[l + 3 + c]! * f) * g; return o;
}
function tex(w: number, h: number) { const t = new THREE.DataTexture(new Uint16Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; }
function upload(t: THREE.DataTexture, a: Float32Array) { const d = t.image.data as unknown as Uint16Array, F = THREE.DataUtils.toHalfFloat; for (let i = 0, n = d.length / 4; i < n; i++) { d[i * 4] = F(a[i * 3]!); d[i * 4 + 1] = F(a[i * 3 + 1]!); d[i * 4 + 2] = F(a[i * 3 + 2]!); d[i * 4 + 3] = 15360; } t.needsUpdate = true; }

/** 长夜海域天边那一线冷光，与着色器里的 coldGlow 同式；c 为与日向的方位余弦 */
export const coldGlow = (y: number, c: number) => Math.exp(-Math.max(y, 0) * 9) * (c * 0.5 + 0.5) ** 3;
/** 天空表着色器：两盏光（日、月）一遍算完 */
export const FS_SKYLUT = /* glsl */ `varying vec2 vUv; uniform sampler2D tT, tM; uniform vec3 uD0, uC0, uD1, uC1, uTint, uFloor0, uFloor1, uCold; uniform float uMie, uSat; uniform vec2 uSunAz; ${GLSL_TONEK}
#define PANO_A ${PANO_A}
const vec3 RAY = vec3(5.802e-3, 13.558e-3, 33.1e-3), OZ = vec3(${OZ.join(', ')}), MW3 = vec3(${MW3.map((v) => v.toFixed(2)).join(', ')}); const float RG = 6360.0, RT = 6460.0, HH = ${HH.toFixed(4)};
vec3 trans(float h, float mu) { float r = RG + max(h, 0.001), rho = sqrt(max(0.0, r * r - RG * RG)), mh = -rho / r; float v = smoothstep(0.0, 1.0, (mu - mh + 0.012) / 0.018), m = max(mu, mh + 1e-4);
  float d = -r * m + sqrt(max(0.0, r * r * (m * m - 1.0) + RT * RT)), dn = RT - r; return texture2D(tT, (vec2((d - dn) / (rho + HH - dn), rho / HH) * vec2(${TW - 1}.0, ${TH - 1}.0) + 0.5) / vec2(${TW}.0, ${TH}.0)).rgb * v; }
vec3 msc(float h, float mu) { return texture2D(tM, (vec2(clamp((mu + 0.3) / 1.3, 0.0, 1.0), sqrt(clamp(h / 60.0, 0.0, 1.0))) * vec2(${MW - 1}.0, ${MH - 1}.0) + 0.5) / vec2(${MW}.0, ${MH}.0)).rgb; }
float hg(float c) { const float g = 0.78; float q = 1.0 + g * g - 2.0 * g * c; return 0.1193662 * ((1.0 - g * g) * (1.0 + c * c)) / (2.0 + g * g) / (q * sqrt(q)); }
vec3 lit(vec3 P, float r, float h, vec3 d, vec3 L, vec3 C, vec3 sr, vec3 sm) { float mu = dot(P, L) / r, c = dot(d, L); return ((sr * 0.0596831 * (1.0 + c * c) + sm * hg(c)) * trans(h, mu) + (sr + sm) * msc(h, mu)) * C; }
float coldGlow(float y, float c) { float k = c * 0.5 + 0.5; return exp(-max(y, 0.0) * 9.0) * k * k * k; }
void main() {
  float x = vUv.x * 2.0 - 1.0, a = sign(x) * (0.3 * abs(x) + 0.7 * x * x) * 3.14159265, e = (PANO_A * vUv.y + (1.0 - PANO_A) * vUv.y * vUv.y) * 1.5707963;
  // a 以太阳方位为零：u = 日向，v = 日向的左法线，须与 GLSL_SKYLUT 的 atan 同号
  vec2 h2 = uSunAz * cos(a) + vec2(uSunAz.y, -uSunAz.x) * sin(a); vec3 d = vec3(h2.x * cos(e), sin(e), h2.y * cos(e));
  float r0 = RG + 0.05, tm = -r0 * d.y + sqrt(r0 * r0 * (d.y * d.y - 1.0) + RT * RT), p = 0.0; vec3 tr = vec3(1.0), L = vec3(0.0);
  for (int k = 0; k < STEPS; k++) {
    float b = float(k + 1) / float(STEPS); b = b * b * tm; float t = mix(p, b, 0.4), ds = b - p; p = b; vec3 P = vec3(0.0, r0, 0.0) + d * t; float r = length(P), h = max(0.0, r - RG);
    float R = exp(-h * 0.125), M = exp(-h / 1.2) * uMie, z = max(0.0, 1.0 - abs(h - 25.0) / 15.0); vec3 sr = RAY * R, sm = uTint * MW3 * M * ${MIE_S}, ex = sr + MW3 * M * ${(MIE_S + MIE_A).toFixed(6)} + OZ * z, st = exp(-ex * ds), S = vec3(0.0);
    if (uC0.x + uC0.y > 0.0) S += lit(P, r, h, d, uD0, uC0, sr, sm);
    if (uC1.z > 0.0) S += lit(P, r, h, d, uD1, uC1, sr, sm);
    L += tr * S * (1.0 - st) / max(ex, vec3(1e-7)); tr *= st;
  }
  L += mix(uFloor1, uFloor0, exp(-6.0 * clamp(d.y, 0.0, 1.0))) + uCold * coldGlow(d.y, cos(a)); float l = dot(L, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor = vec4(max(mix(vec3(l), L, uSat), 0.0) / (1.0 + ${COMP} * pow(max(l, 1e-6), 0.6)) * toneK(d.y, cos(a)), 1.0);
}`;
