// 名鱼规矩的画面：世界里的记号（marks）与多出来的身子（echoes）。规矩只写数据，这里照着画。
// 记号一共两次绘制：贴着海面的（圆环、色晕、墨团、风）与朝着镜头的（灯、桩、光柱、雷、线、字）。画在水面之后，自己跟场景深度比远近，所以水下的也透得出来，船和礁石又挡得住。
// 画法：干净的霓虹——实心亮线、斜纹色块，外头总压一圈深色边（深色的记号反过来，压一圈亮边），白天的亮海与夜里的黑海上都看得清。亮度跟着天光走，夜里不刺眼。
// 没有名鱼时主循环不会建它；建了没有记号也不出绘制。
import * as THREE from 'three';
import { clamp, damp, seaY, wrapPi } from '../core/math';
import type { Species } from '../core/types';
import type { FightState } from '../sim/fight/api';
import type { Echo, Mark } from '../sim/named/kit';
import type { CreateFish, FishView, FxApi, OceanApi, ViewDeps } from './api';
import type { FrameInfo } from './engine';
import { GLSL_LIGHT, fxMaterial } from './fx/core';
import { LAYER } from './shared';

export interface NamedView { update(f: FrameInfo, s: FightState): void; dispose(): void }
export interface NamedViewDeps { engine: ViewDeps['engine']; ocean: OceanApi; fx: FxApi; createFish: CreateFish; species(id: string): Species; /** 减弱动态。不给就看界面根元素上的 is-calm */ calm?(): boolean }

type C3 = readonly [number, number, number];
const HUE: Record<Mark['hue'], C3> = { gold: [1, 0.66, 0.03], red: [1, 0.11, 0.09], blue: [0.02, 0.62, 1], white: [0.95, 0.97, 1], ink: [0.022, 0.014, 0.075], green: [0.22, 0.95, 0.2], violet: [0.62, 0.22, 1] };
/** 贴海面的 0~4，朝镜头的 0~5 */
const FLAT: Partial<Record<Mark['kind'], number>> = { ring: 0, disc: 1, ink: 2, gust: 3 }, POOL = 4, SHADE = 5, TALL: Partial<Record<Mark['kind'], number>> = { lamp: 0, glyph: 1, post: 2, beam: 3, bolt: 4, line: 5 };
const CAP = 56, FD = 28, FB = 16;

const HEAD = /* glsl */ `
uniform highp sampler2D uSceneDepth; uniform vec2 uRes; uniform float uNear, uFar, uTime, uCalm, uNight; precision mediump sampler2DArray; uniform sampler2DArray uAtlas;
// 天光有多亮：记号是自己发亮的，跟着它走，正午压得住日光，夜里只比夜色亮一点
float dayK() { return clamp(0.2 + 0.86 * sqrt(max(0.0, dot(uSunCol * max(uSunDir.y, 0.06) * 0.3 + uSkyAmb * 0.75, vec3(0.3333)))), 0.26, 1.1); }
// 前头有没有挡着的（船、人、礁、鱼）。水不算挡
float seen(float z, float tol) { float d = texture2D(uSceneDepth, gl_FragCoord.xy / uRes).r; return smoothstep(-tol, -tol * 0.35, uNear * uFar / (uFar - d * (uFar - uNear)) - z); }
// rgb 是亮色、k 是它盖住底下多少；ink 是外圈压的淡墨
vec4 lay(vec3 col, float k, vec3 rim, float ink) { float o = ink * (1.0 - k); return vec4(col * k + rim * o, k + o); }`;

const FLAT_V = /* glsl */ `
precision highp float; in vec4 a0; in vec4 a1; in vec4 a2; in mat4 aH; out vec2 vP; out vec2 vQ; flat out vec4 vA; flat out vec4 vC; out vec3 vW; out float vZ; out vec4 vFog;
${GLSL_LIGHT}
void main() {
  vec2 q = position.xy; vec2 g = (q * 0.5 + 0.5) * 3.0, i = min(floor(g), 2.0), f = g - i; f = f * f * (3.0 - 2.0 * f); int ix = int(i.x), iy = int(i.y);
  float h = mix(mix(aH[iy][ix], aH[iy][ix + 1], f.x), mix(aH[iy + 1][ix], aH[iy + 1][ix + 1], f.x), f.y);
  vec3 wp = vec3(a0.x + q.x * a0.w, a0.y + h * clamp(1.0 + a0.y * 0.1, 0.0, 1.0), a0.z + q.y * a0.w);
  // vQ：远处为上、右手为右，计时的缺口总从最远的那一点起；风用自己的朝向
  // 离了水面的圈与色晕立起来朝着镜头（围着字的那种）
  bool face = a1.x > 9.5; float kd = face ? a1.x - 10.0 : a1.x; bool turn = kd > 4.5 || (kd > 2.5 && kd < 3.5); if (face) wp = a0.xyz + (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * q.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * q.y) * a0.w;
  vec2 fw = normalize(a0.xz - uCam.xz + 1e-4); vP = turn ? vec2(q.x * a2.w - q.y * a1.w, -q.x * a1.w - q.y * a2.w) : q; vQ = face ? q : vec2(dot(q, vec2(-fw.y, fw.x)), dot(q, fw));
  vA = vec4(kd, a1.yz, a0.w); vC = vec4(a2.rgb, face ? 0.0 : max(0.0, -a0.y)); vW = wp; vec4 v = viewMatrix * vec4(wp, 1.0); vZ = -v.z; vFog = fxFog(wp); gl_Position = projectionMatrix * v;
}`;
const FLAT_F = /* glsl */ `
precision highp float; in vec2 vP; in vec2 vQ; flat in vec4 vA; flat in vec4 vC; in vec3 vW; in float vZ; in vec4 vFog; uniform vec3 uSunCol, uSkyAmb, uSunDir;
${HEAD}
void main() {
  float a = vA.z, un = min(vC.w, 3.0), t = uTime * (1.0 - uCalm * 0.85); vec2 wob = un * 0.012 * vec2(sin(vW.z * 2.1 + t * 1.7), sin(vW.x * 1.8 - t * 1.4)) / max(vA.w * 0.4, 0.3), p = vP + wob, q = vQ + wob; float r = length(p); if (r > 1.0) discard;
  bool dark = dot(vC.rgb, vec3(1.0)) < 0.12; vec3 rim = dark ? vec3(0.5, 0.52, 0.5) * dayK() : vec3(0.008, 0.013, 0.017), col = dark ? vC.rgb : vC.rgb * dayK(); vec4 o = vec4(0.0); int K = int(vA.x + 0.5); float px = fwidth(r);
  if (K == 0) { // 霓虹圆环：从最远处起，顺时针；v 是还剩多少
    float R = 0.82, an = fract(atan(q.x, q.y) / 6.2831853), v = vA.y, w = max(0.062, px * 1.7), d = (r - R) / w; float arc = v > 0.995 ? 1.0 : 1.0 - smoothstep(v - 0.012, v, an);
    vec4 s = vec4(1.0); float full = v > 0.995 ? 1.0 : 0.0; s.r = mix(s.r, 1.0, 0.42 + 0.3 * full);
    float ln = (1.0 - smoothstep(0.62, 1.0, abs(d))) * s.r * arc, thin = (1.0 - smoothstep(0.1, 0.3, abs(d))) * (v < 0.995 ? 0.2 : 0.34), head = v < 0.995 ? exp(-pow(length(q - R * vec2(sin(v * 6.2831853), cos(v * 6.2831853))) / (w * 1.9), 2.0)) : 0.0;
    float wash = (r < R ? 0.03 + 0.13 * smoothstep(0.35, 0.82, r) : 0.0), hot = max(ln, max(thin, head)); o = lay(col * (1.0 + 0.5 * head), clamp(hot, 0.0, 1.0), rim, 0.5 * exp(-d * d * 0.32)); o += vec4(col * wash, wash) * (1.0 - o.a); }
  else if (K == 1) { // 色块：斜纹底，边上一道亮线
    float e = r * 1.08, sp = (vW.x + vW.z) / max(vA.w * 0.16, 0.3) - t * 0.35, fp = max(fwidth(sp), 0.03), st = 1.0 - smoothstep(0.25 - fp, 0.25 + fp, abs(fract(sp) - 0.5)), m = 1.0 - smoothstep(0.92, 0.95, e), ed = exp(-pow((e - 0.9) * 24.0, 2.0)) * m; float k = m * (0.12 + 0.2 * mix(st, 0.5, smoothstep(0.3, 1.0, fp))) + ed * 0.9; o = lay(col, clamp(k, 0.0, 0.9), rim, 0.3 * exp(-pow((e - 0.95) * 13.0, 2.0))); }
  else if (K == 2) { // 墨团：自己慢慢洇
    float c = cos(t * 0.09 + vC.r), s0 = sin(t * 0.09 + vC.r); vec2 u = mat2(c, s0, -s0, c) * p; vec4 s = texture(uAtlas, vec3(u * 0.47 + 0.5, 7.0)); float n = texture(uAtlas, vec3(u * 0.3 + vec2(t * 0.013, 0.2), 1.0)).b, m = clamp(max(s.r, (1.0 - smoothstep(0.12, 0.62, r + 0.5 * (n - 0.5))) * 0.96), 0.0, 1.0) * (1.0 - smoothstep(0.8, 1.0, r)); vec3 ic = dark ? vC.rgb + uSkyAmb * 0.03 * n : vC.rgb * dayK() * (0.32 + 0.5 * n); o = vec4(ic * m, m); }
  else if (K == 3) { // 风：几缕飞白，头浓尾淡，往朝向走
    float x = p.x, y = p.y; for (int i = 0; i < 5; i++) { float fi = float(i), lx = (fi - 2.0) * 0.17 + 0.03 * sin(y * 5.0 + fi * 2.0), hd = -0.62 + 1.5 * fract(fi * 0.381 + t * 0.42), u = (y - hd) / 0.72, w = max(0.045, fwidth(x) * 1.5), d = (x - lx) / w; float tl = u < 0.0 && u > -1.0 ? pow(1.0 + u, 1.5) * (1.0 - smoothstep(-0.05, 0.0, u)) : 0.0, g = tl * (1.0 - smoothstep(0.55, 1.0, r)) * (0.55 + 0.45 * texture(uAtlas, vec3(-u * 0.9 + 0.05, clamp(d * 0.36 + 0.5, 0.0, 1.0), 9.0)).r); float k = g * (1.0 - smoothstep(0.35, 1.0, abs(d))); vec4 c = lay(col, k, rim, 0.42 * g * exp(-d * d * 0.35)); o = c + o * (1.0 - c.a); } }
  else if (K == 5) { // 水下的身子：水把鱼吃掉大半，补一笔俯看的鱼影才认得出
    float sw = 0.05 * sin(t * 5.0 + vW.x + p.y * 3.0) * (0.4 - p.y); vec3 u = vec3(vec2((p.x + sw) * vA.y, p.y) * 0.5 + 0.5, 15.0); float m = texture(uAtlas, u).r, hl = textureLod(uAtlas, u, 4.5).r; o = lay(col, m * 0.72, rim, hl * 0.55); }
  else { float g = pow(max(1.0 - r, 0.0), 2.0), n = texture(uAtlas, vec3(vW.xz * 0.35 + t * 0.02, 39.0)).b; o = vec4(col * g * (0.3 + 0.5 * n), g * 0.06); } // 灯影落在水上
  a *= mix(1.0, 0.62, smoothstep(0.3, 6.0, vC.w)) * seen(vZ, 0.35 + vA.w * 0.12 + 0.03 * vZ + un); o *= a; if (o.a + o.r + o.g + o.b < 0.004) discard; gl_FragColor = vec4(o.rgb * vFog.w + vFog.rgb * o.a, o.a);
}`;
const TALL_V = /* glsl */ `
precision highp float; in vec4 b0; in vec4 b1; in vec4 b2; in vec4 b3; out vec2 vP; flat out vec4 vA; flat out vec4 vC; flat out vec4 vS; out float vZ; out vec4 vFog; uniform float uTime, uCalm; uniform vec2 uGl;
${GLSL_LIGHT}
void main() {
  int K = int(b2.w + 0.5); vec2 q = position.xy; vec3 A = b0.xyz, B = b1.xyz, wp; float w = b0.w, per = 2.0 / projectionMatrix[1][1], len = 1.0; // per：离开一米远时整个画面有几米高
  if (K <= 1) { float d = length(A - uCam); w = max(w, d * per * (K == 0 ? 0.03 : 0.034)); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); wp = A + (r * q.x + u * q.y) * w; }
  else { vec3 ax = B - A; len = max(length(ax), 1e-3); ax /= len; float s = q.y * 0.5 + 0.5; vec3 c = mix(A, B, s), to = uCam - c; float d = length(to); w = max(w, d * per * (K == 5 ? 0.0052 : K == 2 ? 0.0085 : 0.012)); vec3 sd = cross(ax, to / d); float l = length(sd); sd = l > 1e-3 ? sd / l : vec3(1.0, 0.0, 0.0); wp = c + sd * q.x * w; if (K == 2 || K == 5) wp += ax * q.y * w * 0.5; }
  vP = q; vA = vec4(float(K), b3.x, b1.w, b3.y); vC = vec4(b2.rgb, b3.w); vS = vec4(b3.z, w, len, 0.0); vec4 v = viewMatrix * vec4(wp, 1.0); vZ = -v.z; vFog = fxFog(wp); gl_Position = projectionMatrix * v;
}`;
const TALL_F = /* glsl */ `
precision highp float; in vec2 vP; flat in vec4 vA; flat in vec4 vC; flat in vec4 vS; in float vZ; in vec4 vFog; uniform vec3 uSunCol, uSkyAmb, uSunDir; uniform sampler2D uGlyph;
${HEAD}
float hs(float n) { return fract(sin(n * 91.17) * 43758.5453); }
float jag(float y, float s) { float o = 0.0, a = 0.5, k = 5.0; for (int i = 0; i < 4; i++) { float q = y * k + s, c = floor(q), f = q - c; o += a * (mix(hs(c + s * 3.1), hs(c + 1.0 + s * 3.1), f) - 0.5); a *= 0.55; k *= 2.1; } return o; }
void main() {
  vec2 p = vP; float a = vA.z, v = vA.y, sd = vA.w, t = uTime * (1.0 - uCalm * 0.85), D = dayK(); int K = int(vA.x + 0.5); bool dark = dot(vC.rgb, vec3(1.0)) < 0.12; vec3 rim = dark ? vec3(0.5, 0.52, 0.5) * D : vec3(0.008, 0.013, 0.017), col = dark ? vC.rgb : vC.rgb * D; vec4 o = vec4(0.0);
  if (K == 0) { // 灯：一豆芯子，外头一圈色，再外一圈淡墨，最外是晕
    float r = length(p); if (r > 1.0) discard; float fl = 1.0 + 0.07 * sin(t * 5.0 + sd * 6.0) + 0.05 * sin(t * 8.3 + sd), c = 0.23 * fl, core = 1.0 - smoothstep(c * 0.55, c * 0.8, r), body = 1.0 - smoothstep(c * 0.92, c * 1.1, r); vec3 hot = mix(vec3(1.0), vC.rgb, 0.22) * D; o = lay(mix(col, hot, core), body, rim, 0.55 * exp(-pow(max(r - c, 0.0) / 0.1, 2.0))); float g = pow(1.0 - r, 2.4); o += vec4(col * g * (dark ? 0.0 : 0.55), g * 0.05) * (1.0 - body); }
  else if (K == 1) { vec2 u = (p * 0.5 + 0.5); vec4 s = texture2D(uGlyph, (vec2(mod(vS.x, 4.0), floor(vS.x / 4.0)) + vec2(u.x, 1.0 - u.y)) / 4.0);  o = lay(mix(col, D * vec3(1.0), dark ? 0.0 : 0.18), s.r, rim, s.g * 0.92); }
  else if (K == 2) { // 桩、闩：荧光漆的浮标杆，两头白帽
    float y = p.y * 0.5 + 0.5, x = p.x, m = 1.0 - smoothstep(0.62, 0.72, abs(x)), out_ = 1.0 - smoothstep(0.72, 1.0, abs(x)), ends = smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.95, 1.0, y)), cy = sqrt(max(0.0, 1.0 - x * x * 1.9)), cap = 1.0 - smoothstep(0.1, 0.13, min(y, 1.0 - y)); vec3 c = mix(col, vec3(1.0) * D, cap * 0.85) * (0.3 + 0.75 * cy) + D * 0.35 * exp(-pow((x + 0.22) * 7.0, 2.0)); c *= mix(1.0, 0.45, exp(-pow((min(y, 1.0 - y) - 0.13) * 55.0, 2.0))); o = lay(c, m * ends, rim, out_ * smoothstep(-0.02, 0.03, y) * (1.0 - smoothstep(0.97, 1.02, y)) * 0.8); }
  else if (K == 3) { // 光柱：底下实，往上化开
    float y = p.y * 0.5 + 0.5, n = texture(uAtlas, vec3(p.x * 0.22 + sd, y * 0.6 - t * 0.05, 6.0)).a, e = exp(-p.x * p.x * 3.4) - 0.033, k = max(0.0, e) * pow(1.0 - y, 0.8) * (0.5 + 0.7 * n) * smoothstep(0.0, 0.03, y), c = exp(-p.x * p.x * 30.0) * (1.0 - y) * 0.6; o = vec4(col * (k * 0.75 + c), k * 0.3 + c * 0.45); if (dark) o = vec4(col * k, k * 0.8); }
  else if (K == 4) { // 雷：从天上劈到点上，落点钉死
    float y = p.y * 0.5 + 0.5, s = uCalm > 0.5 ? sd * 17.0 : floor(uTime * 15.0) * 7.3 + sd * 17.0, en = smoothstep(0.0, 0.18, y), x = p.x - jag(y, s) * 1.3 * en, w = max(fwidth(p.x) * 1.3, 0.016); float b = exp(-abs(x) / w), gl = exp(-abs(x) * 7.0) * 0.4, y2 = 0.42 - y, br = y2 > 0.0 && y > 0.04 ? exp(-abs(p.x - jag(0.42, s) * 1.3 - jag(y, s + 31.0) * 1.1 * y2 * 3.0 - 0.9 * y2 * sign(hs(s) - 0.5)) / (w * 0.7)) * smoothstep(0.0, 0.3, y) : 0.0; float fd = 1.0 - smoothstep(0.75, 1.0, abs(p.x)); b = max(b, br * 0.6); vec3 hot = mix(vec3(1.0), vC.rgb, 0.3) * max(D, 0.7) * 1.8; o = vec4((hot * b + col * 1.4 * gl) * fd, b * 0.9 * fd + 0.1 * gl * fd); }
  else { // 线：一条实线，亮光顺着走
    float y = p.y * 0.5 + 0.5, x = p.x, m = 1.0 - smoothstep(0.34, 0.6, abs(x)), e = smoothstep(0.0, 0.02, y) * (1.0 - smoothstep(0.98, 1.0, y)), n = 1.0, run = pow(0.5 + 0.5 * cos((y * max(1.0, vS.z * 0.35) - t * 0.7) * 6.2831853), 6.0); float wide = smoothstep(0.35, 0.9, vS.y); o = lay(mix(col, D * vec3(1.0), dark ? 0.0 : run * 0.45), m * e * (0.62 + 0.38 * n) * mix(1.0, 0.3 + 0.35 * smoothstep(0.2, 0.34, abs(x)), wide), rim, (1.0 - smoothstep(0.55, 1.0, abs(x))) * e * 0.6); }
  a *= mix(1.0, 0.66, smoothstep(0.3, 6.0, vC.w)) * seen(vZ, 0.3 + 0.02 * vZ + min(vC.w, 3.0)); o *= a; if (o.a + o.r + o.g + o.b < 0.004) discard; gl_FragColor = vec4(o.rgb * vFog.w + vFog.rgb * o.a, o.a);
}`;

const CELL = 256;
/** 字：写进一张小图，红通道是字、绿通道是外圈。十六格，用旧的先让出来 */
class Glyphs {
  tex: THREE.CanvasTexture; private g: CanvasRenderingContext2D; private at = new Map<string, number>(); private use: number[] = Array(16).fill(-1); private n = 0;
  constructor() { const c = document.createElement('canvas'); c.width = c.height = CELL * 4; this.g = c.getContext('2d')!; this.g.fillStyle = '#000'; this.g.fillRect(0, 0, CELL * 4, CELL * 4); this.tex = new THREE.CanvasTexture(c); this.tex.flipY = false; this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false; this.tex.colorSpace = THREE.NoColorSpace; }
  /** 记号是整个词，译文长短不一：量着宽缩放，带空格的长词折成两行；字体跟界面标题走 */
  get(ch: string): number {
    this.n++; let i = this.at.get(ch); if (i !== undefined) { this.use[i] = this.n; return i; }
    i = this.use.indexOf(Math.min(...this.use)); for (const [k, v] of this.at) if (v === i) this.at.delete(k); this.at.set(ch, i); const g = this.g, S = CELL, x = (i % 4) * S, y = Math.floor(i / 4) * S, word = ch.toUpperCase(), gap = word.length > 6 ? word.indexOf(' ', Math.floor(word.length / 2) - 2) : -1, rows = gap > 0 ? [word.slice(0, gap), word.slice(gap + 1)] : [word], fam = getComputedStyle(document.documentElement).getPropertyValue('--f-head').trim() || 'system-ui, sans-serif', font = (px: number) => { g.font = `900 ${px.toFixed(1)}px ${fam}`; };
    g.save(); g.beginPath(); g.rect(x, y, S, S); g.clip(); g.fillStyle = '#000'; g.fillRect(x, y, S, S); font(100); const w = Math.max(...rows.map((r) => g.measureText(r).width)), px = Math.min(S * 0.7, (S * 0.8) / rows.length, ((S * 0.84) / Math.max(1, w)) * 100); font(px); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#0f0'; g.lineWidth = Math.max(8, px * 0.16); g.shadowColor = '#0f0';
    const at = (k: number) => y + S * 0.52 + (k - (rows.length - 1) / 2) * px * 0.94; g.shadowBlur = 12; rows.forEach((r, k) => g.strokeText(r, x + S / 2, at(k))); g.shadowBlur = 0; g.globalCompositeOperation = 'lighter'; g.fillStyle = '#f00'; rows.forEach((r, k) => g.fillText(r, x + S / 2, at(k))); g.restore(); this.tex.needsUpdate = true; this.use[i] = this.n; return i;
  }
}
interface Batch { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; buf: THREE.InstancedInterleavedBuffer; n: number }
/** 屏幕上的一枚记号：数据没了还留着，淡出去再收 */
interface Ghost { m: Mark; k: number; a: number; x: number; y: number; z: number; v: number; tx: number; ty: number; tz: number; seed: number; live: boolean }
interface Body { v: FishView; key: string; k: number; x: number; y: number; z: number; yaw: number; pit: number; roll: number; vel: number; live: boolean; e: Echo; len: number; same: boolean }

export function createNamedView(d: NamedViewDeps): NamedView {
  const { engine, ocean } = d, sea = (x: number, z: number) => ocean.heightAt(x, z), marks = new Map<string, Ghost>(), bodies = new Map<string, Body>(), calmU = { value: 0 }; let flat: Batch | null = null, tall: Batch | null = null, glyphs: Glyphs | null = null, warm = 2, calmT = 0, dead = false, rr = 0, seq = 0;
  const uni = () => ({ uCalm: calmU, uGlyph: { value: glyphs!.tex } });
  const batch = (geo0: THREE.PlaneGeometry, stride: number, parts: [string, number, number][], vs: string, fs: string, order: number): Batch => {
    const geo = new THREE.InstancedBufferGeometry(); geo.index = geo0.index; geo.setAttribute('position', geo0.getAttribute('position')); const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(CAP * stride), stride); buf.setUsage(THREE.DynamicDrawUsage); for (const [n, s, o] of parts) geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, s, o)); geo.instanceCount = 0;
    const mesh = new THREE.Mesh(geo, fxMaterial(false, false, vs, fs, uni(), { depthTest: false })); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.layers.set(LAYER.FX); mesh.visible = false; mesh.name = 'named'; engine.scene.add(mesh); return { mesh, geo, buf, n: 0 };
  };
  // 开打时就建好，借咬钩前那几帧把着色器编完，免得第一枚记号出来时顿一下
  const build = () => { glyphs = new Glyphs(); flat = batch(new THREE.PlaneGeometry(2, 2, 6, 6), FD, [['a0', 4, 0], ['a1', 4, 4], ['a2', 4, 8], ['aH', 16, 12]], FLAT_V, FLAT_F, 43); tall = batch(new THREE.PlaneGeometry(2, 2, 1, 1), FB, [['b0', 4, 0], ['b1', 4, 4], ['b2', 4, 8], ['b3', 4, 12]], TALL_V, TALL_F, 44); };
  const putFlat = (kind: number, x: number, y: number, z: number, hs: number, v: number, a: number, yaw: number, c: C3) => {
    if (!flat || flat.n >= CAP) return; const b = flat.buf.array as Float32Array; let o = flat.n++ * FD; b[o++] = x; b[o++] = y; b[o++] = z; b[o++] = hs; b[o++] = kind; b[o++] = v; b[o++] = a; b[o++] = Math.sin(yaw); b[o++] = c[0]; b[o++] = c[1]; b[o++] = c[2]; b[o++] = Math.cos(yaw);
    const one = hs < 0.6 || y < -6 ? sea(x, z) : 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) b[o++] = hs < 0.6 || y < -6 ? one : sea(x + (i / 1.5 - 1) * hs, z + (j / 1.5 - 1) * hs);
  };
  const putTall = (kind: number, ax: number, ay: number, az: number, w: number, bx: number, by: number, bz: number, a: number, c: C3, v: number, seed: number, gl: number, deep: number) => { if (!tall || tall.n >= CAP) return; const b = tall.buf.array as Float32Array, o = tall.n++ * FB; b[o] = ax; b[o + 1] = ay; b[o + 2] = az; b[o + 3] = w; b[o + 4] = bx; b[o + 5] = by; b[o + 6] = bz; b[o + 7] = a; b[o + 8] = c[0]; b[o + 9] = c[1]; b[o + 10] = c[2]; b[o + 11] = kind; b[o + 12] = v; b[o + 13] = seed; b[o + 14] = gl; b[o + 15] = deep; };
  const TINT: Record<NonNullable<Echo['tint']> | 'none', C3> = { none: [0.015, 0.035, 0.05], ink: HUE.ink, glow: [0.25, 0.72, 0.95], gold: HUE.gold, white: HUE.white };
  /** 水下的身子再补一笔影，画在它正上方的水面上（贴着水看过去，折射本来就把它抬到这么浅）：越浅越淡，那时鱼自己看得见了。小鱼隔着十几米只剩一两个像素，补的影留个底，再胖一点 */
  const inkFish = (x: number, y: number, z: number, yaw: number, len: number, a: number, c: C3) => { if (y > -0.12) return; const cam = engine.camera.position, own = len * 0.62, w = Math.max(own, Math.hypot(x - cam.x, z - cam.z) * 0.034); putFlat(SHADE, x, Math.max(y, -3) * 0.06, z, w, clamp(own / w, 0.5, 1), a * clamp(-y * 2.6) * 0.9, yaw, c); };
  const shadeOf = (b: Body, a: number) => { if (!b.same) inkFish(b.x, b.y, b.z, b.yaw, b.len, a * b.k, TINT[b.e.tint ?? 'none']); };
  const flush = (b: Batch | null, stride: number) => { if (!b) return; b.geo.instanceCount = b.n; b.mesh.visible = b.n > 0; if (b.n) { b.buf.clearUpdateRanges(); b.buf.addUpdateRange(0, b.n * stride); b.buf.needsUpdate = true; } b.n = 0; };

  function draw(g: Ghost) {
    const m = g.m, c = HUE[m.hue], a = g.a * g.k * g.k * (3 - 2 * g.k), bye = g.live || calmU.value ? 0 : 1 - g.k, wy = seaY(g.y, sea(g.x, g.z)), f = FLAT[m.kind], deep = Math.max(0, -g.y); if (a < 0.004 || !(m.r > 0)) return;
    if (f !== undefined) { const hs = m.kind === 'ring' ? (m.r / 0.82) * (1 + 0.22 * bye) : m.kind === 'ink' ? m.r * 1.25 * (0.72 + 0.28 * g.k) : m.r * 1.08; if (g.y > 0.8 && m.kind !== 'gust') putFlat(f + 10, g.x, wy, g.z, hs, g.v, a, 0, c); else putFlat(f, g.x, g.y + (m.kind === 'gust' ? 0.25 : 0.03), g.z, hs, g.v, a, m.yaw ?? 0, c); return; }
    const K = TALL[m.kind]!;
    if (m.kind === 'lamp') { const bob = calmU.value ? 0 : 0.06 * Math.sin(engine.time * 1.3 + g.seed * 7); if (g.y > -0.6 && g.y < 3) putFlat(POOL, g.x, 0.02, g.z, m.r * 4.5, 1, a, 0, c); putTall(K, g.x, wy + (g.y > -0.3 ? m.r * 0.45 + bob : 0), g.z, m.r * 2.2, 0, 0, 0, a, c, g.v, g.seed, 0, deep); }
    else if (m.kind === 'glyph') putTall(K, g.x, wy, g.z, m.r, 0, 0, 0, a, c, g.v, g.seed, glyphs!.get(m.ch ?? '?'), deep);
    else if (m.kind === 'post') { // 短的、带朝向的是闩：横着，总让人看得见长的那一面；其余是立着的桩
      if (m.yaw !== undefined && m.r < 1) { const cm = engine.camera.matrixWorld.elements, l = Math.hypot(cm[0]!, cm[2]!) || 1, rx = (cm[0]! / l) * m.r, rz = (cm[2]! / l) * m.r; putTall(K, g.x - rx, wy, g.z - rz, m.r * 0.17, g.x + rx, wy, g.z + rz, a, c, g.v, g.seed, 0, deep); } else putTall(K, g.x, wy, g.z, Math.max(0.07, m.r * 0.05), g.x, wy + m.r * g.v, g.z, a, c, g.v, g.seed, 0, deep); }
    else if (m.kind === 'beam') { if (g.y > -2) putFlat(POOL, g.x, 0.02, g.z, m.r * 2.6, 1, a * 0.9, 0, c); putTall(K, g.x, wy, g.z, m.r * 1.25, g.x, wy + (9 + m.r * 5) * Math.max(0.03, g.v), g.z, a, c, g.v, g.seed, 0, deep); }
    else if (m.kind === 'bolt') { // 给了 to 就是从自己劈到那一头，没给就从天上劈到自己
      const [ex, ey, ez] = m.to ? [g.tx, seaY(g.ty, sea(g.tx, g.tz)), g.tz] : [g.x, wy, g.z], L = m.to ? Math.max(2, Math.hypot(g.x - ex, wy - ey, g.z - ez)) : 46; putFlat(POOL, ex, 0.02, ez, 2.5 + L * 0.09, 1, a, 0, c); putTall(K, ex, ey, ez, 0.8 + L * 0.11, m.to ? g.x : ex + (g.seed - 0.5) * 9, m.to ? wy : ey + L, m.to ? g.z : ez, a, c, g.v, g.seed, 0, 0); }
    else putTall(K, g.x, wy, g.z, m.r < 0.4 ? Math.max(0.03, m.r) * 1.5 : Math.min(m.r, 2) * 1.6, g.tx, seaY(g.ty, sea(g.tx, g.tz)), g.tz, a, c, g.v, g.seed, 0, Math.max(0, -Math.max(g.y, g.ty)));
  }
  /** 位置每 1/60 秒才变一次，高刷屏上要抹平；跳得太远的不抹 */
  const glide = (o: number, n: number, dt: number) => (Math.abs(n - o) > 2.5 ? n : damp(o, n, 26, dt));

  // ───── 多出来的身子 ─────
  const cap = () => (engine.q.level === 'low' ? 11 : 14);
  /** 染色直接换底色：影是墨、白是雪、金走鱼自己的金鳞 */
  const paint = (sp: Species, t: Echo['tint']): Pick<Species, 'id' | 'look' | 'tier' | 'clan'> => { if (t !== 'ink' && t !== 'white') return sp; const w = t === 'white', c = (v: number): [number, number, number] => (w ? [v * 0.96, v * 0.98, v] : [v * 0.02, v * 0.026, v * 0.032]); return { id: sp.id, tier: sp.tier, clan: sp.clan, look: { ...sp.look, col: { back: c(w ? 0.72 : 1), side: c(w ? 0.86 : 1.4), belly: c(w ? 0.93 : 2), fin: c(w ? 0.78 : 1) } } }; };
  function bodyOf(e: Echo, main: string, many: number): Body | null {
    const sp = d.species(e.sp ?? main); if (!sp) return null; const detail = many <= 2 && e.len > 3 && engine.q.level !== 'low' ? 2 : many <= 5 && e.len > 0.8 ? 1 : 0, v = d.createFish(paint(sp, e.tint), e.len, { detail, gold: e.tint === 'gold', seed: ++seq * 13 }); engine.scene.add(v.object);
    return { v, key: sp.id + '|' + (e.tint ?? ''), k: 0, x: e.x, y: e.y, z: e.z, yaw: e.yaw, pit: 0, roll: e.roll ?? 0, vel: 0, live: true, e, len: e.len, same: false };
  }
  function swim(b: Body, f: FrameInfo, dt: number, shade: number, over: boolean, Q: FightState['fish']) {
    const e = b.e, same = b.same = Math.hypot(e.x - Q.x, e.z - Q.z) < 0.3 + e.len * 0.04 && Math.abs(e.y - Q.y) < 0.3; // 套在鱼身上的（壳、霜）跟鱼走同一个插值，不自己抹平，不然两层会错开
    b.k = b.live && !over ? Math.min(1, b.k + dt * 2.2) : Math.max(0, b.k - dt * (over ? 0.35 : 1.5)); const y0 = b.yaw, ox = b.x, oy = b.y, oz = b.z;
    if (same && b.live && !over) { b.x = Q.x; b.y = Q.y; b.z = Q.z; b.yaw = Q.yaw; b.roll = Q.roll; }
    else if (b.live && !over) { b.x = glide(b.x, e.x, dt); b.y = glide(b.y, e.y, dt); b.z = glide(b.z, e.z, dt); b.yaw += wrapPi(e.yaw - b.yaw) * (1 - Math.exp(-9 * dt)); b.roll = damp(b.roll, e.roll ?? 0, 9, dt); }
    else { const v = 1.2 + b.len * 0.35; b.x -= Math.sin(b.yaw) * v * dt; b.z -= Math.cos(b.yaw) * v * dt; b.y -= (0.7 + b.len * 0.12) * dt; } // 没人要了就自己游走，往深里去
    const vx = dt > 0 ? (b.x - ox) / dt : 0, vy = dt > 0 ? (b.y - oy) / dt : 0, vz = dt > 0 ? (b.z - oz) / dt : 0, vh = Math.min(24, Math.hypot(vx, vz)); b.vel = damp(b.vel, vh, 6, dt); b.pit = damp(b.pit, clamp(Math.atan2(clamp(vy, -9, 9), Math.max(1 + b.len * 0.3, b.vel)), -0.8, 0.8), 5, dt);
    const o = b.v.object; o.position.set(b.x, seaY(b.y, sea(b.x, b.z)) - (1 - b.k) * (0.4 + b.len * 0.12), b.z); o.rotation.set(b.pit, b.yaw, b.roll, 'YXZ'); // 来的时候从深处浮上来，走的时候沉下去：鱼身没有透明度可调
    b.v.setFx('shadow', Math.max(1 - b.k, shade, e.tint === 'ink' ? 0.55 : 0)); b.v.setFx('ghost', e.tint === 'ink' ? 0 : clamp(1 - e.a) * 0.9); if (e.tint === 'glow') b.v.setFx('glow', 0.85 * e.a); if (e.tint === 'gold') b.v.setFx('gold', 1);
    b.v.update(f, { speed: e.speed !== undefined ? Math.max(e.speed, b.vel * 0.6) : b.vel, turn: dt > 0 ? clamp((wrapPi(b.yaw - y0) / dt) * 0.42, -1, 1) : 0, anim: over ? undefined : e.anim });
  }

  // 有名有姓的鱼走到哪儿都拖着一串自己颜色的光珠，身上还带一团光：一眼就知道不是普通那条
  const path: { x: number; y: number; z: number }[] = [], tc: [number, number, number] = [1, 1, 1], lamp = engine.lights.add({ x: 0, y: -99, z: 0, r: 8, col: [1, 1, 1], k: 0, beat: 1, prio: 1 }); let hue = '';
  function trail(s: FightState, a: number) {
    const Q = s.fish, L = Q.inst.len, look = Q.sp.look; if (hue !== Q.sp.id) { hue = Q.sp.id; path.length = 0; const c = look.glow?.col ?? look.col.accent ?? [1, 0.7, 0.2], m = Math.max(c[0]!, c[1]!, c[2]!, 1e-3); for (let i = 0; i < 3; i++) tc[i] = Math.max(0.06, c[i]! / m); lamp.r = clamp(3 + L * 2.5, 5, 40); lamp.col = [tc[0] * (4 + L * 3), tc[1] * (4 + L * 3), tc[2] * (4 + L * 3)]; }
    const gap = clamp(L * 0.3, 0.25, 5), h = path[0]; if (!h || Math.hypot(Q.x - h.x, Q.y - h.y, Q.z - h.z) > gap) { path.unshift({ x: Q.x, y: Q.y, z: Q.z }); if (path.length > 9) path.pop(); }
    lamp.x = Q.x; lamp.z = Q.z; lamp.y = seaY(Q.y, sea(Q.x, Q.z)) + Math.max(0.6, L * 0.3); lamp.k = a * (Q.y > -3 ? 1 : 0.4); if (calmU.value) return;
    for (let i = 1; i < path.length; i++) { const p = path[i]!, k = 1 - i / 9; putTall(0, p.x + Math.sin(engine.time * 1.7 + i * 2.1) * gap * 0.12, seaY(p.y, sea(p.x, p.z)) + Math.sin(engine.time * 1.3 + i * 1.7) * gap * 0.14, p.z, clamp(0.04 + L * 0.055, 0.08, 0.9) * k, 0, 0, 0, a * k * 0.85, tc, 1, i * 0.37, 0, Math.max(0, -p.y)); }
  }

  return {
    update(f, s) {
      if (dead) return; const dt = clamp(f.dt, 0, 0.1), N = s.named; if (!glyphs) build(); if ((calmT -= dt) <= 0) { calmT = 0.5; calmU.value = (d.calm ? d.calm() : !!document.querySelector('.hw.is-calm')) ? 1 : 0; }
      const over = s.phase === 'done', quiet = over || s.phase === 'landing'; for (const g of marks.values()) g.live = false; for (const b of bodies.values()) b.live = false;
      if (N && !quiet) for (const m of N.marks) {
        const id = m.k + '|' + m.kind; let g = marks.get(id); if (!g) { if (marks.size >= CAP) continue; g = { m, k: m.kind === 'bolt' ? 0.8 : 0, a: m.a, x: m.x, y: m.y, z: m.z, v: m.v ?? 1, tx: m.to?.x ?? m.x, ty: m.to?.y ?? m.y, tz: m.to?.z ?? m.z, seed: (++seq * 0.381966) % 1, live: true }; marks.set(id, g); }
        g.live = true; g.m = m; g.a = damp(g.a, clamp(m.a), 14, dt); g.x = glide(g.x, m.x, dt); g.y = glide(g.y, m.y, dt); g.z = glide(g.z, m.z, dt); g.v = Math.abs((m.v ?? 1) - g.v) > 0.3 ? (m.v ?? 1) : damp(g.v, m.v ?? 1, 26, dt); if (m.to) { g.tx = glide(g.tx, m.to.x, dt); g.ty = glide(g.ty, m.to.y, dt); g.tz = glide(g.tz, m.to.z, dt); }
      }
      for (const [id, g] of marks) { g.k = clamp(g.k + dt * (g.live ? 5.5 : g.m.kind === 'bolt' ? -7 : -3.6)); if (g.k <= 0 && !g.live) marks.delete(id); else draw(g); }
      const E = N?.echoes ?? [], shade = s.fish.hooked || s.phase !== 'bite' ? 0 : 0.9; let made = 0; for (let i = 0; i < E.length && i < cap(); i++) {
        const e = E[i]!, id = e.k; let b = bodies.get(id); const key = (e.sp ?? s.fish.sp.id) + '|' + (e.tint ?? ''); if (b && b.key !== key) { b.v.dispose(); bodies.delete(id); b = undefined; }
        if (!b) { if (made >= 3) continue; made++; const nb = bodyOf(e, s.fish.sp.id, Math.min(E.length, cap())); if (!nb) continue; bodies.set(id, (b = nb)); } b.live = true; b.e = e; // 一帧最多添三条，一大群分几帧到齐
      }
      for (const [id, b] of bodies) { swim(b, f, dt, shade, over, s.fish); shadeOf(b, over ? 0 : 0.35 + 0.65 * b.e.a); if (b.k <= 0 && (!b.live || over)) { b.v.dispose(); bodies.delete(id); } }
      // 正主混在一群小影子里时也补同样的一笔，不然没有影的那条就是它
      const Q = s.fish; if (N && !quiet && Q.hooked && E.some((e) => !e.tint && e.y < 0) && Q.inst.len < 1.2) inkFish(Q.x, Q.y, Q.z, Q.yaw, Q.inst.len, 1, TINT.none);
      if (N && !quiet && Q.hooked) trail(s, 1); else lamp.k = 0;
      if (warm > 0) { warm--; putFlat(0, 0, -900, 0, 1e-4, 1, 0, 0, HUE.ink); putTall(0, 0, -900, 0, 1e-4, 0, 0, 0, 0, HUE.ink, 1, 0, 0, 0); } flush(flat, FD); flush(tall, FB);
      // 贴着水面走的留一道细痕，一帧轮一条
      if (bodies.size && !calmU.value) { const L = [...bodies.values()], b = L[rr++ % L.length]!; if (b.vel > 0.9 && b.y > -0.5 - b.len * 0.45 && b.y < 0.1) ocean.disturb(b.x, b.z, 0.2 + b.len * 0.14, 0.05 + 0.08 * Math.min(2, b.len * 0.4)); }
    },
    dispose() { if (dead) return; dead = true; engine.lights.remove(lamp); for (const b of [flat, tall]) if (b) { b.mesh.removeFromParent(); b.geo.dispose(); (b.mesh.material as THREE.Material).dispose(); } glyphs?.tex.dispose(); for (const b of bodies.values()) b.v.dispose(); bodies.clear(); marks.clear(); flat = tall = null; },
  };
}
