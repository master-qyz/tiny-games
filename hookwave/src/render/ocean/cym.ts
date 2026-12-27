// 海面显影：把弦上的音高画成水面的声波花纹（cymatics）。
// 三种形态共用一套「等值线」画法：field() 返回一个标量，整数处就是一条线，线宽按米算、按像素足迹抗锯齿，远近都是干净的矢量线。
//   持续：线入水点周围 6 米的驻波图案，音级定几重对称，音高定疏密；每帧调用即续命，停调 0.15 秒后自己散去。
//   外推：PERFECT 时一圈花瓣形波前推出去。 绽放：BREAK 时 30 米内开成一朵花，八个 Style 八种花形。
// 花纹只动法线与自发光，不动顶点，CPU 高度契约不受影响。面积小、起落 ≥0.25 秒，光敏安全。
import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import type { CymOpt } from '../api';
import type { Uni } from './gpu';

const N = 5; // 0 持续 1..2 外推 3..4 绽放
/** 花形：[瓣数, 扭转, 轮廓(0 圆瓣 1 尖瓣 2 方齿 3 雪枝), 谷底] [指数, 回声层数, 圆点数, 网格] 颜色 */
interface Flower { a: [number, number, number, number]; b: [number, number, number, number]; col: [number, number, number]; tip: [number, number, number] }
export const FLOWERS: Record<string, Flower> = {
  heavy: { a: [6, 0, 2, 0.7], b: [1, 5, 6, 0], col: [1, 0.1, 0.12], tip: [1, 0.55, 0.2] },
  flow: { a: [7, 1.5, 0, 0.42], b: [0.7, 6, 0, 0], col: [0.03, 0.78, 0.66], tip: [0.35, 0.75, 1] },
  volt: { a: [8, 0, 1, 0.34], b: [1, 6, 0, 0.5], col: [0.62, 1, 0.06], tip: [1, 0.95, 0.35] },
  frost: { a: [6, 0, 3, 0.5], b: [1.3, 4, 0, 0], col: [0.2, 0.62, 1], tip: [0.85, 0.96, 1] },
  crew: { a: [10, 0, 0, 0.72], b: [0.5, 4, 10, 0], col: [1, 0.36, 0.06], tip: [1, 0.78, 0.2] },
  drift: { a: [3, 2.9, 0, 0.26], b: [0.55, 7, 0, 0], col: [0.06, 0.32, 1], tip: [0.1, 0.95, 0.9] },
  rig: { a: [8, 0, 2, 0.84], b: [1, 3, 8, 1], col: [1, 0.55, 0.05], tip: [1, 0.86, 0.3] },
  remix: { a: [5, 0.35, 0, 0.3], b: [0.9, 7, 5, 0], col: [0.5, 0.12, 1], tip: [1, 0.18, 0.62] },
};
/** 十二个音级各配一种驻波：平面波的对数（0 = 同心圆，2 方网，3 六瓣，4 八重，5 十重） */
const FOLD = [3, 0, 5, 2, 3, 4, 0, 3, 5, 2, 4, 0];

export const CYM_UNIFORMS = {
  uCymN: { value: 0 },
  uCymA: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, // x z 半径 强度
  uCymB: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, // 形态 重数/瓣数 波数/回声层 进度或相位
  uCymC: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, // 主色 扭转
  uCymD: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, // 瓣尖色 轮廓
  uCymE: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, // 谷底 指数 圆点数 网格
};

export const GLSL_CYM = /* glsl */ `
uniform int uCymN; uniform vec4 uCymA[${N}], uCymB[${N}], uCymC[${N}], uCymD[${N}], uCymE[${N}];
float cymPetal(float a, float n, float kind, float fl, float ex) { float g = 1.0 - abs(fract(a * n * 0.15915494 + 0.5) - 0.5) * 2.0;
  return fl + (1.0 - fl) * (kind < 0.5 ? pow(sin(g * 1.5708), ex) : kind < 1.5 ? pow(g, ex) : kind < 2.5 ? smoothstep(0.36, 0.44, g) : max(pow(g, 3.0), 0.86 * smoothstep(0.16, 0.0, abs(g - 0.5)) + 0.0)); }
/** 等值线场：整数处是线。q 相对圆心（米） */
float cymField(vec2 q, vec4 A, vec4 B, vec4 C, vec4 D, vec4 E) {
  float l = length(q);
  if (B.x < 0.5) { float s = 0.0, k = B.z; int n = int(B.y + 0.5); if (n < 1) return l * k * 0.31831 - B.w; // 同心圆：每半个波长一条线，缓缓外流
    for (int j = 0; j < 6; j++) { if (j >= n) break; float a = 3.14159265 * float(j) / float(n) + 0.3; s += cos(k * dot(q, vec2(cos(a), sin(a)))); }
    return s * (n == 2 ? 1.0 : 0.75) + 0.5 + 0.22 * sin(B.w * 6.2831853); }
  float a = atan(q.y, q.x + 1e-5), r = l / A.z; float t = a + C.w * r;
  if (B.x < 1.5) { float S = cymPetal(t, B.y, D.w, mix(E.x, 1.0, 0.55), E.y); return (r / (S * max(B.w, 0.02)) - 1.0) * 5.0 * max(B.w, 0.3); }
  float S = cymPetal(t + B.w * 0.25, B.y, D.w, E.x, E.y), S2 = cymPetal(t + 3.14159265 / B.y, B.y, D.w, E.x, E.y) * 0.56; // 两层花瓣错半瓣，像万花筒
  float g1 = r / S, g2 = r / S2; return g2 < 1.0 ? g2 * (B.z - 1.0) - 0.5 : g1 * B.z; }
/** 声波花纹：返回自发光（a 为线的浓度），g 是要加到坡度上的微浪 */
vec4 cymatics(vec2 p, float foot, float beat, out vec2 g) {
  g = vec2(0.0); vec4 o = vec4(0.0);
  for (int i = 0; i < ${N}; i++) { if (i >= uCymN) break; vec4 A = uCymA[i]; if (A.w <= 0.002) continue; vec2 q = p - A.xy; float l = length(q), R = A.z; if (l > R * 1.04) continue;
    vec4 B = uCymB[i], C = uCymC[i], D = uCymD[i], E = uCymE[i]; float e = max(foot, 0.02), r = l / R;
    float f = cymField(q, A, B, C, D, E); vec2 d = vec2(cymField(q + vec2(e, 0.0), A, B, C, D, E) - f, cymField(q + vec2(0.0, e), A, B, C, D, E) - f) / e; float gl = max(length(d), 1e-3);
    float dist = abs(f - floor(f + 0.5)) / gl, wd = B.x < 0.5 ? 0.028 : B.x < 1.5 ? 0.06 : 0.1, aa = max(foot * 0.75, 0.012);
    float line = (1.0 - smoothstep(max(0.0, wd - aa), wd + aa, dist)) * min(1.0, wd * 2.4 / max(foot, 1e-3)), glow = exp(-dist / (wd * 5.0)) * 0.3, fill = 0.0, w; vec3 c = mix(C.rgb, D.rgb, smoothstep(0.35, 1.0, r));
    if (B.x < 0.5) { w = (1.0 - smoothstep(0.5, 1.0, r)) * smoothstep(0.0, 0.06, r); w *= 0.72 + 0.4 * sin(l * 2.2 - B.w * 6.2831853); } // 一层亮度波顺着图案往外走
    else if (B.x < 1.5) { float u = f; w = smoothstep(-3.4, 0.0, u) * (1.0 - smoothstep(0.05, 0.6, u)); glow *= 1.6; }
    else { float S = cymPetal(atan(q.y, q.x + 1e-5) + C.w * r + B.w * 0.25, B.y, D.w, E.x, E.y), open = B.w, c1 = r / S; w = (1.0 - smoothstep(1.005, 1.03, c1 + (1.0 - open))) * smoothstep(0.02, 0.07, r); w *= 0.62 + 0.38 * cos((r - open * 1.6) * 9.0); // 从花心往外依次点亮
      fill = 0.17 * smoothstep(0.45, 1.0, c1) + 0.06;
      if (E.z > 0.5) { float s = 6.2831853 / E.z, a = atan(q.y, q.x + 1e-5) + s * 0.5, m = a - s * floor(a / s) - s * 0.5; vec2 k = l * vec2(cos(m), sin(m)) - vec2(R * 0.74, 0.0); float dk = abs(length(k) - R * 0.055); line = max(line * smoothstep(R * 0.06, R * 0.075, length(k)), 1.0 - smoothstep(max(0.0, wd - aa), wd + aa, dk)); }
      if (E.w > 0.01) { vec2 u = q * 0.42, m = abs(fract(u) - 0.5); float mesh = 1.0 - smoothstep(0.02, 0.02 + foot * 0.42 + 0.01, 0.5 - max(m.x, m.y)); line = max(line, mesh * 0.55 * E.w * (1.0 - smoothstep(0.5, 0.56, r))); } }
    w *= A.w * (0.85 + 0.3 * beat); g -= sin(f * 6.2831853) * d * w * (B.x < 0.5 ? 0.024 : 0.045) / max(1.0, gl * 0.35) * (1.0 - smoothstep(0.15, 0.8, foot * gl)); o += vec4(c * (line + glow) + C.rgb * fill, line) * w; }
  o.a = min(o.a, 1.0); return o; }`;

export class Cymatics {
  private rt: number[] = Array(N).fill(-1) as number[]; private life: number[] = Array(N).fill(1) as number[]; private seen = 9; private k = 0; private want = 0; private gate = 1; private fold = 0; private next = 0; private wave = 4; private wave1 = 4; private phase = 0; private ring = 0; private big = 0; private X = 0; private Z = 0; private R = 6;
  private u = CYM_UNIFORMS; private col = new THREE.Vector3(0.05, 0.85, 0.75); private col1 = new THREE.Vector3(0.05, 0.85, 0.75);
  add(x: number, z: number, o: CymOpt) {
    const F = FLOWERS[o.style ?? 'flow'] ?? FLOWERS.flow!, note = o.note ?? 60, c = o.col ?? F.col;
    if (o.ring) { const i = 1 + (this.ring++ & 1); this.start(i, 1, x, z, o.r ?? 13, clamp(o.ring, 0, 1.5), 0.9, F, c); }
    if (o.bloom) { const i = 3 + (this.big++ & 1); this.start(i, 2, x, z, o.r ?? 30, clamp(o.bloom, 0, 1.5), 2.6, F, c); }
    if (o.ring || o.bloom) return;
    if (this.seen > 0.3 || this.k < 0.02) { this.X = x; this.Z = z; } this.seen = 0; this.want = clamp(o.k ?? 1, 0, 1.5); this.X = x; this.Z = z; this.R = o.r ?? 6; this.col1.set(c[0], c[1], c[2]); if (this.k < 0.02) this.col.copy(this.col1);
    this.next = FOLD[((Math.round(note) % 12) + 12) % 12]!; this.wave1 = 6.2831853 / clamp(2 * Math.pow(2, -(note - 45) / 22), 0.62, 2.4);
    const E = this.u.uCymD.value[0]!; E.set(F.tip[0], F.tip[1], F.tip[2], 0);
  }
  private start(i: number, kind: number, x: number, z: number, r: number, k: number, life: number, F: Flower, c: readonly [number, number, number]) {
    const u = this.u; this.rt[i] = 0; this.life[i] = life; u.uCymA.value[i]!.set(x, z, r, k); u.uCymB.value[i]!.set(kind, F.a[0], F.b[1], 0); u.uCymC.value[i]!.set(c[0], c[1], c[2], F.a[1]); u.uCymD.value[i]!.set(F.tip[0], F.tip[1], F.tip[2], F.a[2]); u.uCymE.value[i]!.set(F.a[3], F.b[0], F.b[2], F.b[3]); this.amp[i] = k;
  }
  private amp: number[] = Array(N).fill(0) as number[];
  update(dt: number) {
    const u = this.u; this.seen += dt; const on = this.seen < 0.15 ? this.want : 0; this.k = damp(this.k, on, on > this.k ? 7 : 3.2, dt);
    if (this.next !== this.fold) { this.gate -= dt * 9; if (this.gate <= 0) { this.gate = 0; this.fold = this.next; this.wave = this.wave1; } } else this.gate = Math.min(1, this.gate + dt * 7); // 换音级时线先收成一点再在新图案上张开
    this.wave = damp(this.wave, this.wave1, 10, dt); this.phase = (this.phase + dt * 0.55) % 100; const c = this.col; c.x = damp(c.x, this.col1.x, 8, dt); c.y = damp(c.y, this.col1.y, 8, dt); c.z = damp(c.z, this.col1.z, 8, dt);
    u.uCymA.value[0]!.set(this.X, this.Z, this.R * (0.55 + 0.45 * Math.min(1, this.k)), this.k < 0.004 ? 0 : this.k * this.gate); u.uCymB.value[0]!.set(0, this.fold, this.wave, this.phase); u.uCymC.value[0]!.set(c.x, c.y, c.z, 0);
    let n = this.k >= 0.004 ? 1 : 0;
    for (let i = 1; i < N; i++) { let t = this.rt[i]!; if (t < 0) { u.uCymA.value[i]!.w = 0; continue; } t += dt / this.life[i]!; if (t >= 1) { this.rt[i] = -1; u.uCymA.value[i]!.w = 0; continue; } this.rt[i] = t;
      const e = i < 3 ? 1 - (1 - t) ** 2.4 : 1 - (1 - Math.min(1, t * 2.8)) ** 3, f = i < 3 ? Math.min(1, t * 12) * (1 - t) ** 1.2 : Math.min(1, t * 9) * (1 - Math.max(0, t - 0.4) / 0.6) ** 1.6; // 绽放 0.9 秒开足、停一拍、再退
      u.uCymA.value[i]!.w = this.amp[i]! * f; u.uCymB.value[i]!.w = e; n = i + 1; }
    u.uCymN.value = n;
  }
  get active() { return this.u.uCymN.value > 0; }
  reset() { this.rt.fill(-1); this.k = 0; this.seen = 9; this.u.uCymN.value = 0; }
}
export const cymUni = CYM_UNIFORMS as unknown as Uni;
