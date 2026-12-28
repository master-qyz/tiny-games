// 鱼自己的水花与光：描边与提亮（鱼在哪儿都看得清）、弹道水帘、V 形浪、干净的爆点、海面起伏。
// 都是一次绘制画完一类，参数写进实例，位置由着色器按时间算，每帧不新建对象。
import * as THREE from 'three';
import type { SurfaceFeature } from '../src/render/api';
import { GLSL_LIGHT, fxMaterial, rnd, rr, type C3 } from '../src/render/fx/core';
import { LAYER, U } from '../src/render/shared';

export { rnd, rr, type C3 };
type Sea = (x: number, z: number) => number;
/** 自己的时钟：世界时间，慢动作里水也跟着慢 */
const T = { value: 0 };
const vec = (o: number[], i: number, a: number, b: number, c: number, d: number) => { o[i] = a; o[i + 1] = b; o[i + 2] = c; o[i + 3] = d; };

// ───── 鱼身：提亮、描边 ─────
/** 每条鱼一份。glow 提亮与亮边，flash 闪光，clear 水下补偿（1 看得清，0 就是黑影），sea 头顶海面多高 */
export interface Skin { edge: THREE.Vector3; hot: THREE.Vector3; k: THREE.Vector4; sea: { value: number }; w: { value: number }; back: { value: number }; line: THREE.Mesh | null; show(v: boolean): void }
const WET = /* glsl */ `
vec3 rideWet(vec3 c, vec3 wp, float sea, float k) { float d = max(sea - wp.y, 0.0); if (d <= 0.0 || k <= 0.0) return c; vec3 v = normalize(wp - uCam); float p = d * (1.05 + inversesqrt(1.0 - (1.0 - v.y * v.y) * 0.5627)) + smoothstep(0.03, 0.8, d); return c * exp(uAbsorb * min(p, 13.0) * k); }`;
const EDGE_V = (pars: string) => /* glsl */ `
uniform vec3 uCamV; uniform vec2 uResV; uniform float uW, uBack; varying vec3 vP;
${pars}
void main() {
  vec3 n = normal; float w; vec3 p = fishDeform(position, n, w); vec3 o; mat3 R; vec2 sc; spine(aA.x, o, R, sc);
  vec3 dir = aA.y < 0.5 ? n : p - o + n * 0.01; dir /= max(length(dir), 1e-5); // 鳍是薄片，沿法线推不出边，改成从脊柱往外推
  vec4 vp = modelViewMatrix * vec4(p, 1.0), c0 = projectionMatrix * vp, c1 = projectionMatrix * modelViewMatrix * vec4(p + dir * 0.01, 1.0);
  vec2 as = vec2(uResV.x / uResV.y, 1.0), d = (c1.xy / c1.w - c0.xy / c0.w) * as; d /= max(length(d), 1e-6); vP = (modelMatrix * vec4(p, 1.0)).xyz;
  vp.xyz *= 1.0 + uBack / max(-vp.z, 0.5); gl_Position = projectionMatrix * vp; gl_Position.xy += d / as * uW * gl_Position.w; // 沿视线往后退一点：投影不变，只垫在鱼身后面
  if (aA.y > 3.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const EDGE_F = /* glsl */ `
uniform vec3 uEdgeC, uSunCol, uSkyAmb, uAbsorb, uCam; uniform float uMask, uSeaY; uniform vec4 uK; varying vec3 vP;
${WET}
void main() { vec3 l = uSunCol * 0.3 + uSkyAmb * 0.75; gl_FragColor = vec4(rideWet(uEdgeC * l, vP, uSeaY, uK.z), mix(1.0, 0.5, uMask)); }`;
const BODY_P = /* glsl */ `
uniform vec4 uK; uniform vec3 uEdgeC, uHotC; uniform float uSeaY;
${WET}`;
const BODY = /* glsl */ `
{ float f_ = 1.0 - clamp(dot(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), normalize(vViewPosition)), 0.0, 1.0), e_ = smoothstep(0.5, 0.92, f_) * (isFin ? 0.35 : 1.0); vec3 l_ = uSunCol * 0.2 + uSkyAmb * 0.6;
  outgoingLight = max(outgoingLight, diffuseColor.rgb * l_ * uK.x); outgoingLight = max(mix(vec3(dot(outgoingLight, vec3(0.3, 0.6, 0.1))), outgoingLight, 1.4), 0.0) * 0.86; outgoingLight += uEdgeC * l_ * e_ * 0.3 * uK.x; // 背光面也有颜色，轮廓里再压一道亮边
  if (uK.y > 0.0) { float b_ = fract(vFade.y * 0.7 - uTime * 1.9), s_ = smoothstep(0.0, 0.12, b_) * (1.0 - smoothstep(0.12, 0.3, b_)); outgoingLight = outgoingLight * (1.0 + 0.7 * uK.y) + uHotC * l_ * uK.y * (e_ * 2.4 + s_ * 0.8 + 0.12); } // 闪光：一道光从头扫到尾，花纹还在
  outgoingLight = rideWet(outgoingLight, vWp, uSeaY, uK.z); }
#include <opaque_fragment>`;
/** 给做好的鱼换一层主角的皮：不动 src，只在它的材质外面再包一层 */
export function dress(fish: THREE.Object3D, line = true): Skin {
  let mesh!: THREE.Mesh; fish.traverse((o) => { if ((o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; }); const m = mesh.material as THREE.MeshStandardMaterial, prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  const edge = new THREE.Vector3(1, 1, 1), hot = new THREE.Vector3(1.5, 1.15, 0.45), k = new THREE.Vector4(1, 0, 0.9, 0), sea = { value: 0 }, w = { value: 0.01 }, back = { value: 0.2 }, u = { uK: { value: k }, uEdgeC: { value: edge }, uHotC: { value: hot }, uSeaY: sea };
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r); Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('void main() {', BODY_P + '\nvoid main() {').replace('#include <opaque_fragment>', BODY); }; m.customProgramCacheKey = () => key + '|ride';
  // 弯身的着色器借深度材质的用：它把脊柱的 uniform 与形变函数都写在一个地方
  let shell: THREE.Mesh | null = null; const dm = mesh.customDepthMaterial;
  if (line && dm) {
    const fake = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: '#include <common>@@', fragmentShader: '' }; dm.onBeforeCompile(fake as unknown as THREE.WebGLProgramParametersWithUniforms, null!); const pars = fake.vertexShader.slice(fake.vertexShader.indexOf('uResV;') + 6).split('@@')[0]!;
    shell = new THREE.Mesh(mesh.geometry, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, ...fake.uniforms, ...u, uW: w, uBack: back }, vertexShader: EDGE_V(pars), fragmentShader: EDGE_F })); shell.layers.mask = mesh.layers.mask; shell.renderOrder = -1; mesh.parent!.add(shell);
  }
  return { edge, hot, k, sea, w, back, line: shell, show(v) { if (shell) shell.visible = v; } };
}

// ───── 水帘：一行行水从物体上离开，各走各的抛物线，相邻两行之间拉成一张膜 ─────
const VF = 32, VEIL_V = /* glsl */ `
precision highp float;
in vec4 a0, a1, a2, a3, a4, a5, a6, a7; uniform float uT; out vec4 vU; out vec3 vL; out vec4 vFog; out vec3 vK;
${GLSL_LIGHT}
vec3 at(vec4 O, vec3 S, vec3 V, vec3 W, float v, float g) { float t = max(uT - O.w, 0.0), f = (1.0 - exp(-0.7 * t)) / 0.7; return O.xyz + S * v + (V + W * v * (0.55 + 0.45 * v)) * f - vec3(0.0, g * (t - f) / 0.7, 0.0); }
void main() {
  float x = position.x, v = position.y, life = a4.w, tA = uT - a0.w, tB = uT - a1.w, t = mix(tA, tB, x); if (tA > life + 0.2 || tB > life || tB < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vU = vFog = vec4(0.0); vL = vK = vec3(0.0); return; }
  vec3 p = mix(at(a0, a2.xyz, a4.xyz, a6.xyz, v, a6.w), at(a1, a3.xyz, a5.xyz, a7.xyz, v, a6.w), x); float s = a7.w + x; p += vec3(sin(s * 1.7 + v * 5.0), 0.7 * sin(s * 2.3 + v * 4.0), cos(s * 1.9 + v * 6.0)) * 0.05 * min(t * 4.0, 1.0) * length(mix(a6.xyz, a7.xyz, x)) * 0.16;
  vU = vec4(s, v, clamp(t / life, 0.0, 1.0), mix(a2.w, a3.w, x)); vK = vec3(mod(a5.w, 2.0), t, step(2.0, a5.w)); vL = fxLight(p, 1.2); vFog = fxFog(p); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`, VEIL_F = /* glsl */ `
precision highp float; precision mediump sampler2DArray;
in vec4 vU; in vec3 vL; in vec4 vFog; in vec3 vK; uniform sampler2DArray uAtlas;
void main() {
  float s = vU.x * 0.13, v = vU.y, x = vU.z; vec4 a, b; float d, e; // 掀起来的水帘，水纹从根往梢；拖在身后的水带，水纹顺着飞过的路，两边都毛
  if (vK.z > 0.5) { a = texture(uAtlas, vec3(v * 0.8 + 0.2, vU.x * 0.045, 6.0)); b = texture(uAtlas, vec3(v * 0.7 + 0.31, vU.x * 0.11, 5.0)); d = texture(uAtlas, vec3(fract(vec2(v * 2.0, vU.x * 0.3)), 2.0)).r; float q = abs(v * 2.0 - 1.0); e = 0.14 + 0.8 * q * q; }
  else { a = texture(uAtlas, vec3(s, v * 0.42 - vK.y * 0.22, 6.0)); b = texture(uAtlas, vec3(s * 1.7 + 0.31, v * 0.9 - vK.y * 0.35, 5.0)); d = texture(uAtlas, vec3(fract(vec2(s * 2.3, v * 1.6 - vK.y * 0.5)), 2.0)).r; e = 0.5 * v * v * (0.45 + 1.1 * (1.0 - texture(uAtlas, vec3(s * 0.55, 0.3 + vK.y * 0.1, 5.0)).r)); }
  float th = 0.5 * a.r + 0.34 * b.b + 0.22 * a.b, er = 0.08 + 0.72 * x + e + (1.0 - vU.w) * 0.6, m = smoothstep(er - 0.05, er + 0.09, th + 0.16); // 越老越薄，先从梢头破成一绺一绺
  float bead = d * smoothstep(0.25, 0.6, v + x * 0.5) * (1.0 - smoothstep(0.55, 1.0, x)) * step(0.05, vU.w), al = max(m, bead * 0.9) * smoothstep(0.0, 0.06, x + v * 0.2) * (1.0 - smoothstep(0.75, 1.0, x)); if (al < 0.01) discard;
  float w = clamp(vK.x + 0.8 * (1.0 - smoothstep(er + 0.02, er + 0.2, th + 0.16)) + smoothstep(0.62, 0.9, a.r) * 0.45 + bead + 0.3 * x, 0.0, 1.0); vec3 film = vec3(0.16, 0.66, 0.78) * vL * (0.55 + 0.7 * a.g), wh = vec3(0.95, 0.98, 1.0) * vL * (0.78 + 0.42 * a.g);
  float o = al * mix(0.3, 0.92, w); vec3 col = mix(film, wh, w) + vL * smoothstep(0.86, 1.0, a.g * 0.7 + b.r * 0.4) * 0.35; gl_FragColor = vec4((col * vFog.w + vFog.rgb) * o, o);
}`;
/** 一行水：O 出发点（梢头 = O + S），V 整行的初速，W 梢头比根部多出的初速 */
export interface Row { ox: number; oy: number; oz: number; sx: number; sy: number; sz: number; vx: number; vy: number; vz: number; wx: number; wy: number; wz: number; /** 0..1 厚薄 */ k: number }
export const row = (): Row => ({ ox: 0, oy: 0, oz: 0, sx: 0, sy: 0, sz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, k: 1 });
export class Veil {
  private buf: THREE.InstancedInterleavedBuffer; private a: Float32Array; private n = 0; private end = -1; private ch = new Map<string, { r: Row; t: number; s: number }>(); private mesh: THREE.Mesh;
  constructor(scene: THREE.Object3D, private cap = 224) {
    const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], idx: number[] = [], NV = 7; for (let j = 0; j <= NV; j++) pos.push(0, j / NV, 0, 1, j / NV, 0); for (let j = 0; j < NV; j++) { const i = j * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.a = new Float32Array(cap * VF).fill(-1e3); this.buf = new THREE.InstancedInterleavedBuffer(this.a, VF); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 8; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = cap;
    this.mesh = new THREE.Mesh(g, fxMaterial(false, false, VEIL_V, VEIL_F, { uT: T })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 47; this.mesh.layers.set(LAYER.FX); this.mesh.visible = false; scene.add(this.mesh);
  }
  /** 在这条水道上再加一行；隔太久或刚 cut 过就另起一段 */
  add(id: string, r: Row, life: number, o: { g?: number; white?: number; gap?: number; /** 水带：水纹顺着飞过的路 */ along?: boolean } = {}) {
    let c = this.ch.get(id); if (!c) this.ch.set(id, (c = { r: row(), t: -9, s: rnd() * 40 })); const now = T.value, p = c.r;
    if (now - c.t < (o.gap ?? 0.16) && now > c.t && (p.k > 0 || r.k > 0)) {
      const i = this.n * VF, a = this.a as unknown as number[]; vec(a, i, p.ox, p.oy, p.oz, c.t); vec(a, i + 4, r.ox, r.oy, r.oz, now); vec(a, i + 8, p.sx, p.sy, p.sz, p.k); vec(a, i + 12, r.sx, r.sy, r.sz, r.k); vec(a, i + 16, p.vx, p.vy, p.vz, life); vec(a, i + 20, r.vx, r.vy, r.vz, (o.white ?? 0.5) + (o.along ? 2 : 0)); vec(a, i + 24, p.wx, p.wy, p.wz, o.g ?? 9.8); vec(a, i + 28, r.wx, r.wy, r.wz, c.s);
      this.buf.addUpdateRange(i, VF); this.buf.needsUpdate = true; this.n = (this.n + 1) % this.cap; this.end = Math.max(this.end, now + life + 0.2);
    }
    Object.assign(p, r); c.t = now; c.s = (c.s + 1) % 512;
  }
  cut(id: string) { const c = this.ch.get(id); if (c) c.t = -9; }
  update() { this.mesh.visible = T.value < this.end; }
}

// ───── 爆点：正对镜头或平躺的一张张图形，线条都现算，放多大都是利落的边 ─────
/** 0 圆环 1 放射光条 2 四角星芒 4 软光 5 海面冲击环 6 鱼形大影 7 一记锯齿爆闪 */
export const P = { ring: 0, rays: 1, spark: 2, soft: 4, shock: 5, shade: 6, bang: 7 } as const;
export interface Pop { x: number; y: number; z: number; kind: number; r0: number; r1: number; life?: number; t0?: number; a?: C3; b?: C3; al?: number; rot?: number; spin?: number; vx?: number; vy?: number; vz?: number; g?: number; /** 平躺在水面上，朝 rot */ flat?: boolean; /** 线宽或星条疏密 */ w?: number; /** 往镜头方向提几米（画面上大小不变），负的垫到后面；TOP 为不让水面切掉 */ up?: number }
export const TOP = 99; const PF = 24, HELD = 14, POP_V = /* glsl */ `
precision highp float;
in vec4 a0, a1, a2, a3, a4, a5; uniform float uT, uGain; out vec2 vP; out vec4 vA; out vec4 vB; out vec4 vM;
uniform vec3 uCam, uSunCol, uSkyAmb;
void main() {
  float t = uT - a0.w, x = t / a1.w; if (t < 0.0 || x < 0.0 || x > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float kind = floor(a2.z), flatK = fract(a2.z) > 0.25 ? 1.0 : 0.0, e = 1.0 - pow(1.0 - x, 2.6), r = mix(a2.x, a2.y, e); vec3 c = a0.xyz + a1.xyz * t - vec3(0.0, a5.y * t * t * 0.5, 0.0); float rot = a4.w + a5.x * t, cs = cos(rot), sn = sin(rot); vec2 q = position.xy;
  vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); if (flatK > 0.5) { X = vec3(1.0, 0.0, 0.0); Y = vec3(0.0, 0.0, -1.0); }
  vec2 k = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs); vec3 p = c + (X * k.x + Y * k.y) * r; p = mix(p, uCam, clamp(a5.w / max(length(uCam - c), 0.1), -0.5, 0.5));
  vP = q; float K = kind == 5.0 || kind == 6.0 ? 0.0 : 1.0; vec3 L = mix(uSunCol * 0.32 + uSkyAmb * 0.8, vec3(uGain) * 1.15, K); vA = vec4(a3.rgb * L, a3.a); vB = vec4(a4.rgb * L, a5.z); vM = vec4(x, kind, a2.w, t); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`, POP_F = /* glsl */ `
precision highp float; precision mediump sampler2DArray;
in vec2 vP; in vec4 vA; in vec4 vB; in vec4 vM; uniform sampler2DArray uAtlas;
float h(float n) { return fract(sin(n * 91.7 + vM.z * 3.1) * 4375.85); }
void main() {
  float x = vM.x, k = vM.y, r = length(vP), th = atan(vP.y, vP.x), w = vB.w, px = fwidth(r) * 1.2, a = 0.0, m = 0.0, occ = 0.35; float out_ = 1.0 - smoothstep(0.55, 1.0, x);
  if (k < 0.5) { float W = w * (1.0 - x) * (1.0 - x) + 0.004, d = abs(r - 0.95 + W); a = 1.0 - smoothstep(W - px, W, d); m = 1.0 - smoothstep(W * 0.45, W * 0.45 + px, abs(r - 0.95 + W * 1.45)); occ = 1.0; } // 环只变细，不变淡
  else if (k < 1.5) { float N = floor(w), q = (th / 6.2831853 + 0.5) * N, i = floor(q), l = 0.45 + 0.55 * h(i), hd = min(1.0, 0.3 + 1.1 * sqrt(x)) * l, tl = max(0.16, hd - 0.42 * l * (1.0 - x)), u = clamp((r - tl) / max(hd - tl, 0.01), 0.0, 1.0), W = 0.05 * (0.6 + 0.8 * h(i + 5.0)) * (1.0 - 0.75 * x) * sin(3.14159 * pow(u, 0.6)), d = abs(fract(q) - 0.5) * 6.2831853 / N * r; a = (1.0 - smoothstep(W - px, W, d)) * step(tl, r) * step(r, hd); m = step(0.45, h(i + 3.0)); occ = 1.0; }
  else if (k < 2.5) { vec2 q = abs(vP); float d = pow(q.x, 0.52) + pow(q.y, 0.52), tw = sin(3.14159 * min(x * 1.02, 1.0)); a = 1.0 - smoothstep(tw * 0.9, tw * 0.96 + 0.02, d); m = 1.0 - smoothstep(0.2, 0.62, d); a += exp(-r * r * 16.0) * 0.4 * tw; occ = 0.6; }
  else if (k < 4.5) { a = pow(max(1.0 - r * r, 0.0), 2.5) * out_; occ = 0.0; }
  else if (k < 5.5) { float W = w * (1.0 - 0.6 * x), d = (r - 0.8) / W, f = texture(uAtlas, vec3(vP * 1.7 + vM.z, 5.0)).b, st = texture(uAtlas, vec3(th * 1.9099, r * 0.8 - x * 0.3, 6.0)).r; a = (d > 0.0 ? 1.0 - smoothstep(0.0, 0.3, d) : exp(d * 2.4)); a = smoothstep(0.3 + 0.45 * x, 0.5 + 0.5 * x, a * (0.45 + 0.5 * f + 0.4 * st)) * (1.0 - smoothstep(0.93, 1.0, r)); m = 1.0; occ = 1.0; }
  else if (k < 6.5) { vec2 q = vP; float body = 1.0 - smoothstep(0.75, 1.0, length(vec2(q.x / (0.26 * (1.0 - 0.45 * smoothstep(-0.2, -0.8, q.y))), q.y / 0.9))), fin = (1.0 - smoothstep(0.7, 1.0, length((vec2(abs(q.x), q.y - 0.18 + abs(q.x) * 0.45) / vec2(0.62, 0.13))))), tail = 1.0 - smoothstep(0.6, 1.0, length(vec2(q.x, q.y + 0.86 + abs(q.x) * 0.3) / vec2(0.34, 0.1))); a = max(body, max(fin, tail)); occ = 1.0; }
  else { float N = floor(w), q = (th / 6.2831853 + 0.5) * N, i = floor(q), f = abs(fract(q) - 0.5) * 2.0, R = mix(0.42, 0.6 + 0.38 * h(i), 1.0 - f), S = 1.0 - smoothstep(0.35, 1.0, x); a = 1.0 - smoothstep(R * S - px, R * S + px, r); m = 1.0 - smoothstep(R * S * 0.62 - px, R * S * 0.62 + px, r); occ = 1.0; }
  a = clamp(a, 0.0, 1.0) * vA.a; if (a < 0.004) discard; gl_FragColor = vec4(mix(vB.rgb, vA.rgb, clamp(m, 0.0, 1.0)) * a, a * occ);
}`;
export class Pops {
  private buf: THREE.InstancedInterleavedBuffer; private a: Float32Array; private n = 0; private held = 0; private was = 0; private end = -1; private mesh: THREE.Mesh;
  constructor(scene: THREE.Object3D, private cap = 120) {
    const g = new THREE.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.a = new Float32Array(cap * PF).fill(-1e3); this.buf = new THREE.InstancedInterleavedBuffer(this.a, PF); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 6; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = cap;
    this.mesh = new THREE.Mesh(g, fxMaterial(false, false, POP_V, POP_F, { uT: T })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 55; this.mesh.layers.set(LAYER.FX); this.mesh.visible = false; scene.add(this.mesh);
  }
  private write(i: number, p: Pop, t0: number, life: number) { const o = i * PF, a = this.a as unknown as number[], A = p.a ?? WHITE, B = p.b ?? A; vec(a, o, p.x, p.y, p.z, t0); vec(a, o + 4, p.vx ?? 0, p.vy ?? 0, p.vz ?? 0, life); vec(a, o + 8, p.r0, p.r1, p.kind + (p.flat ? 0.5 : 0), rnd()); vec(a, o + 12, A[0], A[1], A[2], p.al ?? 1); vec(a, o + 16, B[0], B[1], B[2], p.rot ?? 0); vec(a, o + 20, p.spin ?? 0, p.g ?? 0, p.w ?? 0.06, p.up ?? 0.3); this.buf.addUpdateRange(o, PF); this.buf.needsUpdate = true; }
  /** 放一个，自己到点消失 */
  add(p: Pop) { const life = p.life ?? 0.5, t0 = T.value + (p.t0 ?? 0); this.write(HELD + this.n, p, t0, life); this.n = (this.n + 1) % (this.cap - HELD); this.end = Math.max(this.end, t0 + life); }
  /** 这一帧要它在：每帧都得叫。at 为它的寿命走到哪儿 0..1 */
  hold(p: Pop, at = 0.3) { if (this.held >= HELD) return; this.write(this.held++, p, T.value - at * 100, 100); }
  update() { for (let i = this.held; i < this.was; i++) { this.a[i * PF + 3] = -1e3; this.a[i * PF + 7] = 0.01; this.buf.addUpdateRange(i * PF, PF); this.buf.needsUpdate = true; } this.mesh.visible = this.held > 0 || T.value < this.end; this.was = this.held; this.held = 0; }
}
export const WHITE: C3 = [1, 1, 1], GOLD: C3 = [1, 0.68, 0.1], CREAM: C3 = [1, 0.93, 0.7], AQUA: C3 = [0.1, 0.92, 1], HOT: C3 = [1, 0.16, 0.22], PINK: C3 = [1, 0.2, 0.55], INK: C3 = [0.05, 0.03, 0.16];

// ───── V 形浪：鱼犁过的水往两边推开 ─────
const WN = 34, WAKE_V = /* glsl */ `
precision highp float; in vec3 aD; out vec4 vD; out vec3 vL; out vec4 vFog; out vec2 vW;
${GLSL_LIGHT}
void main() { vec3 d = uCam - position; float l = length(d); vec3 p = position + d / l * min(0.12, l * 0.05); vD = vec4(aD, 0.0); vL = fxLight(p, 0.7); vFog = fxFog(p); vW = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, WAKE_F = /* glsl */ `
precision highp float; precision mediump sampler2DArray; in vec4 vD; in vec3 vL; in vec4 vFog; in vec2 vW; uniform sampler2DArray uAtlas;
void main() { float v = vD.y, k = vD.z; vec4 f = texture(uAtlas, vec3(vW * 0.36, 5.0)), g = texture(uAtlas, vec3(vD.x * 0.45, v * 0.35, 6.0)); float crest = exp(-pow((v - 0.76) / 0.12, 2.0)), skirt = smoothstep(0.0, 0.75, v) * (1.0 - smoothstep(0.76, 0.86, v)) * 0.8, m = (crest * 0.75 + skirt) * (0.25 + 0.95 * f.r + 0.4 * g.r) + 0.25 * f.b * skirt, a = smoothstep(1.0 - k * 0.8, 1.25 - k * 0.6, m) * smoothstep(0.0, 0.3, k); if (a < 0.01) discard; a *= mix(0.62, 1.0, clamp(crest * 1.2 + k - 0.4, 0.0, 1.0)); vec3 c = mix(vec3(0.42, 0.86, 0.94), vec3(0.96, 0.99, 1.0), clamp(crest * 0.7 + f.r * 0.75, 0.0, 1.0)) * vL; gl_FragColor = vec4((c * vFog.w + vFog.rgb) * a * 0.96, a * 0.96); }`;
export class Vee {
  private h = Array.from({ length: WN }, () => ({ x: 0, z: 0, nx: 0, nz: 0, t: -99, k: 0, w: 0, d: 0 })); private n = 0; private run = 0; private lx = 1e9; private lz = 0; private pos: THREE.BufferAttribute; private dat: THREE.BufferAttribute; private mesh: THREE.Mesh; private live = 0; private was = false; private seq = 0; private hx = 0; private hz = 1;
  constructor(scene: THREE.Object3D, private sea: Sea) {
    const g = new THREE.BufferGeometry(), idx: number[] = []; this.pos = new THREE.BufferAttribute(new Float32Array(WN * 6 * 3), 3); this.dat = new THREE.BufferAttribute(new Float32Array(WN * 6 * 3), 3); this.pos.setUsage(THREE.DynamicDrawUsage); this.dat.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('aD', this.dat);
    for (let i = 0; i < WN - 1; i++) for (const s of [0, 3]) for (let j = 0; j < 2; j++) { const a = i * 6 + s + j, b = a + 6; idx.push(a, a + 1, b, a + 1, b + 1, b); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, fxMaterial(false, false, WAKE_V, WAKE_F)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 44; this.mesh.layers.set(LAYER.FX); scene.add(this.mesh);
  }
  private put(x: number, z: number, dx: number, dz: number, k: number, half: number) { this.n = (this.n + 1) % WN; const p = this.h[this.n]!; p.x = x; p.z = z; p.nx = -dz; p.nz = dx; p.t = T.value; p.k = k; p.w = half; p.d = ++this.seq; this.live = T.value + 1.6; }
  /** 鱼在水面上的一帧：前胸的位置、去向、劲头 0..1.5、半身宽。on=false 时收尾，旧的自己散 */
  step(on: boolean, x: number, z: number, dx: number, dz: number, k: number, half: number) {
    const now = T.value, d = Math.hypot(x - this.lx, z - this.lz); this.lx = x; this.lz = z; on &&= k > 0.02 && d < 6; const e0 = this.was ? Math.min(1, d * 0.45) : 1; this.hx += (dx - this.hx) * e0; this.hz += (dz - this.hz) * e0; const l0 = Math.hypot(this.hx, this.hz) || 1; dx = this.hx / l0; dz = this.hz / l0; k *= l0; if (on !== this.was) { this.was = on; this.run = 0; this.put(x, z, dx, dz, 0, half); } else if (on && (this.run += d) > 0.42) { this.run = 0; this.put(x, z, dx, dz, k, half); }
    this.mesh.visible = now < this.live; if (!this.mesh.visible) return; const P0 = this.pos.array as Float32Array, D0 = this.dat.array as Float32Array;
    for (let i = 0; i < WN; i++) { // i=0 最新
      const p = this.h[(this.n - i + WN) % WN]!, age = now - p.t, u = Math.min(1, age / 1.5), life = p.k * (1 - u) * Math.min(1, 0.5 + age * 5), off = p.w + 2.6 * p.k * (1 - Math.exp(-age * 1.5)), W = p.w * 1.2 + 0.3 + 1.1 * Math.min(1, age * 1.1) * (0.4 + 0.6 * p.k);
      for (let s = 0; s < 2; s++) { const e = s ? 1 : -1, cx = p.x + p.nx * e * off, cz = p.z + p.nz * e * off, y = age < 1.7 ? this.sea(cx, cz) + 0.03 : -50, o = (i * 6 + s * 3) * 3; for (let j = 0; j < 3; j++) { const q = (j - 1.52) * W, a = o + j * 3; P0[a] = cx + p.nx * e * q; P0[a + 1] = y + (j === 1 ? 0.05 + 0.1 * life : 0); P0[a + 2] = cz + p.nz * e * q; D0[a] = p.d; D0[a + 1] = j / 2; D0[a + 2] = life; } }
    }
    this.pos.needsUpdate = this.dat.needsUpdate = true;
  }
}

// ───── 海面起伏：鼓包、漩涡、环浪 ─────
interface Swell { f: SurfaceFeature; t: number; life: number; h: number; r: number; v: number; id: string }
export class Swells {
  private list: Swell[] = [];
  constructor(private out: SurfaceFeature[]) {}
  /** 一圈往外推的浪：h 高，v 每秒推多远 */
  ring(x: number, z: number, h: number, v: number, life: number, half = 1.4) { if (this.list.length >= 7) return; const f: SurfaceFeature = { kind: 'ring', x, z, r: 1, h: 0, a: half, b: 1.05 }; this.list.push({ f, t: 0, life, h, r: 1.1, v, id: '' }); this.out.push(f); }
  /** 每帧报一次的鼓包或漩涡；不报了就自己平下去 */
  hold(id: string, kind: 'bulge' | 'whirlpool', x: number, z: number, r: number, h: number, dt: number, k = 5) {
    let s = this.list.find((q) => q.id === id); if (!s) { if (this.list.length >= 7) return; const f: SurfaceFeature = { kind, x, z, r, h: 0 }; s = { f, t: 0, life: 1, h, r, v: 0, id }; this.list.push(s); this.out.push(f); } s.t = 0; const e = 1 - Math.exp(-k * dt); s.f.h += (h - s.f.h) * e; s.f.r += (r - s.f.r) * e; s.f.x = x; s.f.z = z; s.v = -1;
  }
  update(dt: number) { for (let i = this.list.length - 1; i >= 0; i--) { const s = this.list[i]!; s.t += dt; if (s.id) { if (s.v >= 0) s.f.h *= Math.exp(-3.5 * dt); s.v = 0; if (Math.abs(s.f.h) > 0.02) continue; } else { const u = s.t / s.life; s.f.b = 1.05 + s.v * s.t; s.f.h = s.h * Math.min(1, s.t * 7) * (1 - u) * (1 - u * 0.5); s.f.a = (s.f.a ?? 1) + dt * 0.35; if (u < 1) continue; } this.list.splice(i, 1); const j = this.out.indexOf(s.f); if (j >= 0) this.out.splice(j, 1); } }
}
export const clock = { get now() { return T.value; }, add(dt: number) { T.value += dt; } };
