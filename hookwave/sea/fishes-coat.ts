// 鱼的皮：每种脾气一套颜色与花纹，老远就分得出是哪一种。同一个模型，在着色器里按「沿身长、自背到腹」现画，换脾气时渐变过去。
// 发怒时在自己的颜色上烧起来，不是都变成同一个红。
import * as THREE from 'three';
import type { FishLook } from '../src/core/types';
import type { C3 } from '../ride/splash';
import type { Kind, Temper } from './api';

/** 烘进贴图里的底色：现画的时候拿它把明暗、嘴线、鳃缝那些细节除出来 */
type Four = [C3, C3, C3, C3];
const BASE: Record<'mahi' | 'mako', Four> = {
  mahi: [[0, 0.52, 0.3], [0.95, 0.86, 0.02], [1, 0.55, 0.02], [0.1, 0.03, 0.85]],
  mako: [[0.72, 0.03, 0.08], [1, 0.24, 0.05], [1, 0.95, 0.9], [1, 0.24, 0.05]], // 鲨鱼的鳍是硬的，跟身子一个底色
};
const cols = (b: Four) => ({ back: b[0], side: b[1], belly: b[2], fin: b[3] });
/** 活饵是一条荧光粉紫的沙丁 */
export const LOOK: Record<Kind, Partial<FishLook>> = {
  sardine: { col: { back: [0.42, 0.0, 0.95], side: [1, 0.03, 0.5], belly: [1, 0.86, 0.12], fin: [1, 0.92, 0.05] }, pat: { kind: 'spots', scale: 11, amt: 0.6, col: [1, 0.95, 0.2] }, glow: { col: [1, 0.2, 0.62], amt: 0.4, kind: 'all' }, shine: 0.2, irid: 0.2 },
  mahi: { col: cols(BASE.mahi), pat: { kind: 'spots', scale: 18, amt: 0, col: [0, 0.1, 0.62] }, irid: 0.25, shine: 0.4 },
  mako: { col: { ...cols(BASE.mako), accent: [0.05, 0.9, 1] }, pat: { kind: 'eq', scale: 12, amt: 0.7, col: [1, 0.72, 0.05] }, irid: 0.15, shine: 0.4 },
};

interface Coat { back: C3; side: C3; belly: C3; fin: C3; /** 花纹色、发亮的花纹与鳍梢 */ ink: C3; lamp: C3; /** 烧起来的颜色、描边 */ hot: C3; edge: C3; /** 双条、虎斑、光点、宽带 */ pat: [number, number, number, number]; /** 细碎点子、频谱条、鳍多大、身子多粗、翻白时泛多少金 */ misc: [number, number, number, number, number]; /** 背到侧、侧到腹在哪儿过渡 */ cut: [number, number, number, number] }
const COAT: Record<Temper, Coat> = {
  // 愣头青：红橙，一身跳动的金条
  plain: { back: BASE.mako[0], side: BASE.mako[1], belly: BASE.mako[2], fin: BASE.mako[3], ink: [1, 0.72, 0.05], lamp: [1, 0.62, 0.05], hot: [1, 0.12, 0.03], edge: [1, 1, 1], pat: [0, 0, 0, 0], misc: [0, 0.7, 1, 1, 1], cut: [0.2, 0.44, 0.58, 0.82] },
  // 回马枪：品红，两道电光青从头通到尾，身子细、鳍高
  double: { back: [0.72, 0, 0.42], side: [1, 0.0, 0.4], belly: [1, 0.62, 0.9], fin: [0.4, 0, 0.72], ink: [0.15, 0, 0.27], lamp: [0.02, 0.95, 1], hot: [1, 0.02, 0.6], edge: [0.6, 1.1, 1.25], pat: [1, 0, 0, 0], misc: [0, 0, 1.3, 0.92, 0.25], cut: [0.1, 0.24, 0.62, 0.84] },
  // 滑头：明黄黑虎斑，黑鳍黄梢
  feint: { back: [1, 0.6, 0], side: [1, 0.86, 0.01], belly: [1, 1, 0.82], fin: [0.05, 0.02, 0.05], ink: [0.018, 0.006, 0.03], lamp: [1, 0.78, 0], hot: [1, 0.5, 0.0], edge: [1.2, 1.05, 0.35], pat: [0, 1, 0, 0], misc: [0, 0, 1.1, 1, 0.3], cut: [0.16, 0.36, 0.66, 0.88] },
  // 潜水艇：深靛，满身青绿的灯，又粗又短鳍
  dive: { back: [0.02, 0.012, 0.13], side: [0.075, 0.03, 0.42], belly: [0.16, 0.6, 0.62], fin: [0.05, 0.015, 0.32], ink: [0.02, 0.01, 0.12], lamp: [0.06, 1, 0.52], hot: [0.04, 1, 0.5], edge: [0.2, 1.7, 1.05], pat: [0, 0, 1, 0], misc: [0, 0, 0.86, 1.12, 0.12], cut: [0.2, 0.5, 0.7, 0.9] },
  // 跳高：金黄，蓝鳍，背上一线翠
  high: { back: [0, 0.5, 0.24], side: [1, 0.82, 0.01], belly: [1, 0.5, 0.01], fin: [0.08, 0.05, 0.95], ink: [0.0, 0.42, 0.62], lamp: [0.2, 0.8, 1], hot: [1, 0.72, 0.05], edge: [1.3, 0.98, 0.12], pat: [0, 0, 0, 0], misc: [1, 0, 1.12, 1, 1], cut: [0.04, 0.17, 0.6, 0.86] },
  // 打水漂：荧光青柠配紫宽带，鳍低
  skip: { back: [0.34, 0, 0.72], side: [0.36, 1, 0.01], belly: [0.95, 1, 0.3], fin: [0.75, 0.0, 0.85], ink: [0.26, 0, 0.66], lamp: [1, 0.3, 0.95], hot: [0.55, 1, 0.05], edge: [0.85, 1.35, 0.25], pat: [0, 0, 0, 1], misc: [0, 0, 0.82, 0.94, 0.4], cut: [0.05, 0.16, 0.66, 0.9] },
};
/** 各种脾气的代表色：尾迹、水花里的光、贴水记号都用它 */
export const HUE: Record<Temper, C3> = { plain: [1, 0.2, 0.05], double: [1, 0.05, 0.6], feint: [1, 0.78, 0.02], dive: [0.08, 1, 0.55], high: [1, 0.8, 0.08], skip: [0.5, 1, 0.08] };
export const TINT: Temper[] = ['plain', 'double', 'feint', 'dive', 'high', 'skip'];
const flat = (c: Coat) => new Float32Array([...c.back, ...c.side, ...c.belly, ...c.fin, ...c.ink, ...c.lamp, ...c.hot, ...c.edge, ...c.pat, ...c.misc, ...c.cut]), FLAT = Object.fromEntries(TINT.map((t) => [t, flat(COAT[t])])) as Record<Temper, Float32Array>, N = 37;

const PARS = /* glsl */ `
uniform vec3 uPa[6], uP0[4], uHotB; uniform vec4 uPw, uPx, uPy, uPz; // uPw 四种花纹；uPx 细点、翻亮肚皮、烧、泛金；uPy 背侧腹分界；uPz 鳍大小、使劲时花纹亮、没劲时暗
float ph1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 dots_(vec2 u, float lo) { u.x += 0.5 * mod(floor(u.y), 2.0); vec2 i = floor(u), f = fract(u) - 0.5; float h = ph1(i), r = (0.2 + 0.24 * h) * step(lo, h), a = fwidth(u.x) * 0.8; return vec2(r > 0.0 ? 1.0 - smoothstep(r - a, r + a, length(f)) : 0.0, h); }`;
const PAINT = /* glsl */ `
{ const vec3 W_ = vec3(0.3, 0.55, 0.15);
  if (vFade.z < -0.01) { float d_ = dot(alb, W_) / max(dot(uP0[3], W_), 0.02), v_ = -vFade.z - 0.05, t_ = smoothstep(0.5, 0.78, v_); alb = mix(uPa[3], uPa[5], t_) * clamp(0.4 + 0.6 * d_, 0.0, 1.3); fEmit += uPa[5] * t_ * (uPw.z * 0.7 * (1.0 - 0.8 * uPz.z) + 0.55 * uPz.y); } // 鳍：根上一个色，梢上一个色
  else if (vFade.z > 0.5) {
    float s_ = vFade.y, q_ = fract(vFd.y / uNe.w), y_ = 2.0 * min(q_, 1.0 - q_), a_ = clamp(fwidth(y_), 0.004, 0.2), e_ = 0.0, in_ = smoothstep(0.07, 0.16, s_) * (1.0 - smoothstep(0.93, 0.99, s_));
    vec3 g_ = mix(mix(uP0[0], uP0[1], smoothstep(0.2, 0.44, y_)), uP0[2], smoothstep(0.58, 0.82, y_)), c_ = mix(mix(uPa[0], uPa[1], smoothstep(uPy.x, uPy.y, y_)), uPa[2], smoothstep(uPy.z, uPy.w, y_)); float d_ = clamp(dot(alb, W_) / max(dot(g_, W_), 0.03), 0.0, 1.25);
    if (uPw.x > 0.01) { float w_ = 0.055, l_ = min(abs(y_ - 0.24), abs(y_ - 0.5)), m_ = 1.0 - smoothstep(w_ - a_, w_ + a_, l_), k_ = 1.0 - smoothstep(0.17 - a_, 0.19 + a_, abs(y_ - 0.37)); c_ = mix(c_, uPa[4], k_ * uPw.x * in_ * 0.92); c_ = mix(c_, uPa[5], m_ * uPw.x * in_); e_ += m_ * uPw.x * in_ * (0.55 + 0.9 * pow(0.5 + 0.5 * sin(s_ * 11.0 - uTime * 7.0), 3.0)); }
    if (uPw.y > 0.01) { float x_ = s_ * 8.6 + 0.3 * sin(y_ * 7.0 + 1.0) - y_ * 0.5, i_ = floor(x_), t_ = abs(fract(x_) - 0.5) * 2.0, l_ = mod(i_, 2.0) < 0.5 ? 0.92 : 0.6, w_ = 0.66 * (1.0 - pow(clamp(y_ / l_, 0.0, 1.0), 1.6)), b_ = fwidth(s_) * 14.0; c_ = mix(c_, uPa[4], (1.0 - smoothstep(w_ - b_, w_ + b_, t_)) * step(y_, l_) * uPw.y * smoothstep(0.1, 0.17, s_)); }
    if (uPw.z > 0.01) { vec2 o_ = dots_(vec2(s_ * 15.0, y_ * 4.6), 0.3); float b_ = 0.65 + 0.35 * sin(uTime * (1.5 + 2.0 * o_.y) + o_.y * 40.0), l_ = 1.0 - smoothstep(0.02, 0.03 + a_, abs(y_ - 0.62)), m_ = max(o_.x * step(y_, 0.62), l_ * 0.8) * in_ * uPw.z; c_ = mix(c_, uPa[5], m_); e_ += m_ * b_ * 1.25; }
    if (uPw.w > 0.01) { float x_ = s_ * 4.4 + y_ * 0.75, b_ = fwidth(s_) * 6.0, t_ = abs(fract(x_) - 0.5); c_ = mix(c_, uPa[4], (1.0 - smoothstep(0.2 - b_, 0.2 + b_, t_)) * (1.0 - smoothstep(0.62, 0.72, y_)) * uPw.w * smoothstep(0.14, 0.2, s_)); }
    if (uPx.x > 0.01) c_ = mix(c_, uPa[4], dots_(vec2(s_ * 24.0, y_ * 7.0), 0.55).x * (1.0 - smoothstep(0.4, 0.5, y_)) * uPx.x * 0.8 * in_);
    float be_ = smoothstep(uPy.z - 0.08, uPy.w - 0.1, y_) * uPx.y; c_ = mix(c_, vec3(1.0, 0.97, 0.86), be_ * 0.75); e_ *= 1.0 - 0.85 * uPz.z + 0.8 * uPz.y; if (uPz.y > 0.01) { float r_ = pow(0.5 + 0.5 * sin(s_ * 15.0 - uTime * 26.0), 3.0), b_ = 1.0 - smoothstep(0.05, 0.17, abs(y_ - 0.38 - 0.06 * sin(s_ * 9.0))); e_ += uPz.y * in_ * (b_ * (0.35 + 0.95 * r_) + 0.2 * r_ * step(y_, 0.62)); } fEmit += vec3(1.0, 0.9, 0.62) * be_ * 0.55 + uPa[5] * e_; alb = c_ * mix(d_, 1.0, be_ * 0.5); } }
`;
const BURN = /* glsl */ `if (uPx.z + uPx.w + uPz.z > 0.0) { float l_ = dot(outgoingLight, vec3(0.3, 0.5, 0.2)), r_ = 1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), f_ = pow(0.5 + 0.5 * sin(vFade.y * 13.0 - uTime * 19.0 + 2.0 * sin(vFade.y * 5.0 + uTime * 6.0)), 2.0);
  outgoingLight = mix(outgoingLight, (outgoingLight * 0.24 + l_ * vec3(0.42, 0.52, 0.66)), uPz.z * 0.85); outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.02, 0.8, 0.2), uPx.w); outgoingLight = mix(outgoingLight, uHotB * (0.02 + 1.35 * l_), uPx.z * 0.38) * (1.0 + 0.3 * uPx.z) + uHotB * uPx.z * (f_ * (0.06 + 0.75 * l_) + 0.75 * r_ * r_ * (0.4 + 0.6 * f_)); } // 花纹还在，亮的地方更亮，一道道火从头窜到尾，轮廓上烧得最凶
 outgoingLight = rideWet(`;

/** 一条鱼身上的皮。cur 是此刻的颜色，慢慢变到脾气该有的那套 */
export class Hide {
  readonly cur = new Float32Array(N); readonly edge = new THREE.Vector3(1, 1, 1); readonly hot = new THREE.Vector3(1, 0.12, 0.03); private pa = Array.from({ length: 6 }, () => new THREE.Vector3()); private pw = new THREE.Vector4(); private px = new THREE.Vector4(); private py = new THREE.Vector4(); private pz = new THREE.Vector4(1, 0, 0, 0); private set = false; private lum = 0; private lamp = 0; private dull = 0;
  /** ne 为频谱条那组参数（第三格是浓淡），glow 为它发的光（第四格是亮度） */
  constructor(m: THREE.Material, line: THREE.Mesh | null, kind: 'mahi' | 'mako', private ne: THREE.Vector4 | null, private glow: THREE.Vector4 | null) {
    this.lum = kind === 'mako' ? (glow?.w ?? 0) : 0;
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey(), u = { uPa: { value: this.pa }, uP0: { value: BASE[kind].map((c) => new THREE.Vector3(...c)) }, uHotB: { value: this.hot }, uPw: { value: this.pw }, uPx: { value: this.px }, uPy: { value: this.py }, uPz: { value: this.pz } }, FIN = 'p = aB.xyz + d * vec3(1.0, 1.0, 1.0);', big = (v: string) => swap(v, FIN, 'p = aB.xyz + d * uPz.x;'), tell = 'aD.x + aD.y > 1e-5 ? 1.0 : 0.0'; /* 告诉片元这一点是不是鳍、在鳍上多靠外 */ m.customProgramCacheKey = () => key + '|hide';
    m.onBeforeCompile = (s, r) => { prev.call(m, s, r); Object.assign(s.uniforms, u); s.vertexShader = 'uniform vec4 uPz;\n' + big(swap(s.vertexShader, tell, 'aD.x + aD.y > 1e-5 ? 1.0 : aA.y > 0.5 && aA.y < 2.5 ? -0.05 - aA.z : 0.0')); s.fragmentShader = swap(swap(swap(s.fragmentShader, 'void main() {', PARS + '\nvoid main() {'), 'if (uBig.x > 0.0 && !isFin', PAINT + 'if (uBig.x > 0.0 && !isFin'), 'outgoingLight = rideWet(', BURN); };
    if (line) { const q = line.material as THREE.ShaderMaterial; q.uniforms.uPz = u.uPz; q.vertexShader = 'uniform vec4 uPz;\n' + big(q.vertexShader); }
  }
  /** 这会儿是哪种脾气；看不见的时候直接换，看得见就两秒里渐变过去 */
  step(t: Temper, dt: number, now: boolean) {
    const a = this.cur, b = FLAT[t], e = this.set && !now ? 1 - Math.exp(-1.4 * dt) : 1; for (let i = 0; i < N; i++) a[i]! += (b[i]! - a[i]!) * e; this.set = true; for (let i = 0; i < 6; i++) this.pa[i]!.fromArray(a, i * 3); this.hot.fromArray(a, 18); this.edge.fromArray(a, 21); this.pw.fromArray(a, 24); this.px.x = a[28]!; const lit = 1 + 0.6 * this.lamp - 0.85 * this.dull; if (this.ne) this.ne.z = a[29]! * lit; if (this.glow) this.glow.w = ((this.lum * a[29]!) / 0.7) * lit; this.pz.x = a[30]!; this.py.fromArray(a, 33);
  }
  /** 身子多粗 */ get fat() { return this.cur[31] || 1; }
  /** 肚皮亮几成、烧几成、泛金几成；使着劲时花纹亮几成、没劲时暗几成 */
  mood(belly: number, burn: number, gild: number, lamp = 0, dull = 0) { this.pz.y = this.lamp = lamp; this.pz.z = this.dull = dull; this.px.y = belly; this.px.z = burn; this.px.w = gild * (this.cur[32] ?? 1); }
}
const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) console.warn('鱼皮接不上了，那边改过这一句：' + a); return s.replace(a, () => b); };
