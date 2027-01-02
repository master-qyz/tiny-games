// 鱼自己的水花与光：描边与提亮（鱼在哪儿都看得清）、弹道水帘、水珠、V 形浪、干净的爆点、海面起伏。
// 都是一次绘制画完一类，参数写进实例，位置由着色器按时间算，每帧不新建对象。
// 所有的水都过同一道「守卫」：离镜头近就淡掉，不进船舱，不盖住人和鱼。
import * as THREE from 'three';
import type { Stage } from '../src/game/stage';
import type { SurfaceFeature } from '../src/render/api';
import { TEX } from '../src/render/fx/atlas';
import { GLSL_LIGHT, fxMaterial, rnd, rr, type C3 } from '../src/render/fx/core';
import type { Kit } from '../src/render/fx/kit';
import { splashScale } from '../src/render/fx/water';
import { LAYER, U } from '../src/render/shared';

export { rnd, rr, type C3 };
type Sea = (x: number, z: number) => number;
/** 自己的时钟：世界时间，慢动作里水也跟着慢 */
const T = { value: 0 };
const vec = (o: number[], i: number, a: number, b: number, c: number, d: number) => { o[i] = a; o[i + 1] = b; o[i + 2] = c; o[i + 3] = d; };

// ───── 守卫：水不许挡人 ─────
/** 要护着的两条胶囊：[人头, 人脚, 鱼头, 鱼尾]，xyz 世界坐标，w 半径（米），半径为 0 就是没有 */
export const KEEP = Array.from({ length: 4 }, () => new THREE.Vector4());
const GUARD = { /** 世界 → 船身，带着侧倾与俯仰 */ uHullI: { value: new THREE.Matrix4() }, /** KEEP 投到镜头里：xy 除过深度的画面位置，z 深度，w 画面半径 */ uKeep: { value: KEEP.map(() => new THREE.Vector4(0, 0, -1, 0)) } }, GV = new THREE.Vector3();
/** 每帧告诉守卫船摆成什么姿势 */
export const guardHull = (m: THREE.Matrix4) => { GUARD.uHullI.value.copy(m).invert(); };
/** 镜头是在摆完鱼和船以后才定的，所以等到真要画的那一刻再投影 */
const aim = (_r: unknown, _s: unknown, c: THREE.Camera) => { for (let i = 0; i < 4; i++) { const k = KEEP[i]!, o = GUARD.uKeep.value[i]!, v = GV.set(k.x, k.y, k.z).applyMatrix4(c.matrixWorldInverse), z = -v.z; if (k.w <= 0 || z < 0.3) o.set(0, 0, -1, 0); else o.set(v.x / z, v.y / z, z, k.w / z); } };
/** rideGuard(世界坐标, 自由)：还剩几成。离镜头 5 米起变淡、2.5 米内没有；落在船舷里的不画（按船的完整姿态算，歪着也对）；人身前的水只留一成半，鱼身前的留三成。自由为 1 时只看远近：打在人和鱼自己身上的水珠用它 */
const GLSL_GUARD = /* glsl */ `
uniform mat4 uHullI; uniform vec4 uKeep[4];
float keep_(vec2 q, float z, vec4 a, vec4 b, float lo) { if (min(a.z, b.z) < 0.0) return 1.0; vec2 d = b.xy - a.xy; vec4 c = mix(a, b, clamp(dot(q - a.xy, d) / max(dot(d, d), 1e-5), 0.0, 1.0)); return 1.0 - (1.0 - lo) * (1.0 - smoothstep(c.w * 0.6, c.w * 2.2, length(q - c.xy))) * smoothstep(-0.1, 0.5, c.z - z); }
float rideGuard(vec3 p, float free_) {
  float k = smoothstep(2.5, 5.0, length(p - uCam)); if (k <= 0.0 || free_ > 0.5) return k;
  vec3 b = (uHullI * vec4(p, 1.0)).xyz; float u = clamp((b.z + 2.5) / 2.75, 0.0, 1.0), e = max(abs(b.x) - 0.08 - 0.74 * (1.0 - pow(1.0 - u, 2.2)), abs(b.z - 0.05) - 2.56); // 船舷的俯视轮廓，头尖尾宽
  if (b.y > 0.0 && b.y < 3.0) k *= max(smoothstep(0.0, 0.03 + 0.3 * smoothstep(0.5, 1.2, b.y), e), smoothstep(2.3, 3.0, b.y)); // 贴着船舷的边干脆，越往上越软，免得半空切出一道直边
  vec3 v = (viewMatrix * vec4(p, 1.0)).xyz; float z = -v.z; v.xy /= max(z, 0.1); return k * keep_(v.xy, z, uKeep[0], uKeep[1], 0.15) * keep_(v.xy, z, uKeep[2], uKeep[3], 0.3);
}`;
const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) console.warn('水花守卫接不上通用特效了，那边改过这一句：' + a); return s.replace(a, b); };
/** 通用特效（船首飞沫、水冠、水面贴花）也过守卫：不动 src，只在它的着色器外面接一段。换画质会重造一套，得再接一次 */
export function guardKit(k: Kit) {
  const wrap = (m: THREE.Mesh, vs: [string, string][], fs: [string, string][]) => { const q = m.material as THREE.ShaderMaterial; for (const [a, b] of vs) q.vertexShader = swap(q.vertexShader, a, b); for (const [a, b] of fs) q.fragmentShader = swap(q.fragmentShader, a, b); Object.assign(q.uniforms, GUARD); q.needsUpdate = true; m.onBeforeRender = aim; };
  // 碎水的图案缩小以后就是一格格白方块：换成现算的圆珠，三五颗一簇，有大有小。图层号插值过，差一丁点就不相等，得留余地，不然圆珠里全是破洞
  wrap(k.p.meshes[0]!.mesh, [['out vec3 vHi; out vec4 vX;', 'out vec3 vHi; out vec4 vX; out vec3 vGw; flat out float vGi;'], ['vec3 wp = p + X * q.x + Y * q.y;', 'vec3 wp = p + X * q.x + Y * q.y; vGw = wp; vGi = fract(aId * 0.618);']],
    [['void main() {', `in vec3 vGw; flat in float vGi; uniform vec3 uCam;${GLSL_GUARD}
vec4 rideDots(vec2 u) { vec2 q = u * 2.0 - 1.0; float m = 0.0, hi = 0.0, px = fwidth(q.x) * 1.2; for (int i = 0; i < 5; i++) { float f = float(i), a = f * 2.4 + vGi * 40.0, r = 0.34 * fract(vGi * 7.0 + f * 0.37) + 0.1; vec2 c = vec2(cos(a), sin(a)) * (0.16 + 0.12 * f); float d = length(q - c); m = max(m, 1.0 - smoothstep(r - px, r + px, d)); hi = max(hi, 1.0 - smoothstep(r * 0.2, r * 0.5, length(q - c - vec2(-0.3, 0.35) * r))); } return vec4(m, 0.62 + 0.38 * hi, 1.0, hi); }
void main() {`], ['vec4 s = texture(uAtlas, vec3(uv, vM.w));', 'vec4 s = abs(vM.w - 2.0) < 0.5 || abs(vM.w - 38.0) < 0.5 ? rideDots(uv) : texture(uAtlas, vec3(uv, vM.w));'], ['a *= fxSoft(vX.x, vX.y);', 'a *= fxSoft(vX.x, vX.y) * rideGuard(vGw, 0.0); if (a < 0.004) discard;']]);
  wrap(k.s.mesh, [['out float vV2; out vec3 vL;', 'out float vV2; out vec3 vL; out vec3 vGw;'], ['vL = fxLight(p, 1.4);', 'vL = fxLight(p, 1.4); vGw = p;']], [['void main() {', `in vec3 vGw; uniform vec3 uCam;${GLSL_GUARD}\nvoid main() {`], ['if (m * vC.a < 0.01) discard;', 'float g_ = rideGuard(vGw, 0.0); if (m * vC.a * g_ < 0.01) discard; m *= g_;']]);
  wrap(k.d.meshes[0]!.mesh, [], [['void main() {', `uniform vec3 uCam;${GLSL_GUARD}\nvoid main() {`], ['a *= fxSoft(vZ, 0.3 + vA.x * 0.2);', 'a *= fxSoft(vZ, 0.3 + vA.x * 0.2) * rideGuard(vW, 0.0);']]);
}

/** 海面的起伏是一下一下往上叠的：船原地急转、大鱼绕着一处转圈时全叠在一起，水会堆成一座比船舷还高的白尖山，切着船边一道直线。同一处半秒多里已经压得够重，小的就轻一点压；大鱼砸水那种一记重的照旧 */
function calmSea(o: Stage['ocean']) {
  const N = 32, m = Array.from({ length: N }, () => ({ x: 0, z: 0, r: 1, s: 0, t: -9 })), raw = o.disturb.bind(o); let n = 0;
  o.disturb = (x, z, r, s) => {
    let sum = 0; for (const q of m) { const a = T.value - q.t; if (a >= 0 && a < 0.7) sum += q.s * (1 - a / 0.7) * Math.max(0, 1 - Math.hypot(x - q.x, z - q.z) / (r + q.r + 0.6)); }
    if (Math.abs(s) < 1) s *= Math.min(1, Math.max(0, 0.9 - sum) / Math.max(0.05, Math.abs(s))); if (Math.abs(s) < 0.02) return; const q = m[n]!; n = (n + 1) % N; q.x = x; q.z = z; q.r = r; q.s = Math.abs(s); q.t = T.value; raw(x, z, r, s);
  };
}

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
in vec4 a0, a1, a2, a3, a4, a5, a6, a7; uniform float uT; uniform vec2 uRes; out vec4 vU; out vec3 vL; out vec4 vFog; out vec4 vK; out vec3 vWp; out float vH;
${GLSL_LIGHT}
vec3 at(vec4 O, vec3 S, vec3 V, vec3 W, float v, float g) { float t = max(uT - O.w, 0.0), f = (1.0 - exp(-0.7 * t)) / 0.7; return O.xyz + S * v + (V + W * v * (0.55 + 0.45 * v)) * f - vec3(0.0, g * (t - f) / 0.7, 0.0); }
void main() {
  float x = position.x, v = position.y, life = a4.w, tA = uT - a0.w, tB = uT - a1.w, t = mix(tA, tB, x); if (tA > life + 0.2 || tB > life || tB < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vU = vFog = vK = vec4(0.0); vL = vWp = vec3(0.0); vH = 0.0; return; }
  vec3 p = mix(at(a0, a2.xyz, a4.xyz, a6.xyz, v, a6.w), at(a1, a3.xyz, a5.xyz, a7.xyz, v, a6.w), x); float s = a7.w + x; p += vec3(sin(s * 1.7 + v * 5.0), 0.7 * sin(s * 2.3 + v * 4.0), cos(s * 1.9 + v * 6.0)) * 0.05 * min(t * 4.0, 1.0) * length(mix(a6.xyz, a7.xyz, x)) * 0.16;
  vU = vec4(s, v, clamp(t / life, 0.0, 1.0), mix(a2.w, a3.w, x)); vK = vec4(mod(a5.w, 2.0), t, floor(a5.w * 0.5), 2.0 * length(uCam - p) / (projectionMatrix[1][1] * uRes.y)); vL = fxLight(p, 1.2); vFog = fxFog(p); vWp = p; vH = p.y - mix(a0.y, a1.y, x); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`, VEIL_F = /* glsl */ `
precision highp float; precision mediump sampler2DArray;
in vec4 vU; in vec3 vL; in vec4 vFog; in vec4 vK; in vec3 vWp; in float vH; uniform sampler2DArray uAtlas; uniform vec3 uCam;
${GLSL_GUARD}
vec4 h4(vec2 p) { vec4 q = fract(p.xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
/** 这一列的水膜有多高 0.4..1.1：高一处矮一处，没有一条连着的顶 */
float crown(float s) { return 0.74 + 0.14 * sin(s * 0.63) + 0.12 * sin(s * 1.71 + 2.0) + 0.1 * sin(s * 4.13 + 5.0); }
/** 一层飞沫：每格最多一颗，跟着水走；不管水帘怎么拉长，到了屏上都是正圆。n 一格多大，r 最大那几颗的半径（米），z 老了几成 */
vec2 fleck(vec2 n, float r, float z, float salt) {
  vec2 q = vU.xy * n, dx = dFdx(q), dy = dFdy(q), i = floor(q); vec4 h = h4(i + salt); vec2 c = 0.32 + 0.36 * h.xy, w = (i + c) / n; float y = w.y / crown(w.x), den = smoothstep(0.1 - 0.5 * z, 0.62 - 0.6 * z, y) * (1.0 - smoothstep(0.55, 1.75, y)) * (1.0 - smoothstep(0.72, 0.98, w.y)) * (1.0 - smoothstep(0.35, 1.0, z));
  if (h.w > 0.92 * den) return vec2(0.0); float det = dx.x * dy.y - dx.y * dy.x; if (abs(det) < 1e-7) return vec2(0.0); vec2 e = fract(q) - c, px = vec2(e.x * dy.y - e.y * dy.x, e.y * dx.x - e.x * dx.y) / det; // 格子里的位置换成屏上的几个像素
  float R = min(r * (0.35 + 0.65 * h.z * h.z) * (1.0 - 0.45 * z) / vK.w, 0.3 / max(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y)))), R1 = max(R, 0.85); return vec2((1.0 - smoothstep(R1 - 0.75, R1 + 0.65, length(px))) * min(1.0, R * R / (R1 * R1)) * (0.65 + 0.35 * h.x), px.y / R1);
}
void main() {
  if (vK.z > 1.5) { // 泼起来的碎水：根上一堆厚白沫，往上一缕一缕变薄变透，再往上只剩一颗颗飞沫，看不出哪儿是边；老了整片散成水珠落下去
    float S = vU.x * 0.13, y = vU.y / crown(vU.x), z = vU.z, k = smoothstep(0.0, 0.5, vU.w); vec4 a = texture(uAtlas, vec3(S * 1.3, vU.y * 0.34 - vK.y * 0.16, 6.0)), b = texture(uAtlas, vec3(vU.x * 0.19 + vU.y * 0.13, vU.y * 0.75 - vK.y * 0.2, 5.0)), c = texture(uAtlas, vec3(vU.x * 0.47 - vU.y * 0.2, vU.y * 1.7 - vK.y * 0.35 + 0.3, 5.0));
    float g = mix(0.2, 0.0, smoothstep(0.0, 0.5, z)) * a.r + 0.45 * b.r + mix(0.45, 0.6, z) * c.b, sea = mix(1.0, smoothstep(0.0, 0.3 + 0.9 * b.r, vH), smoothstep(0.1, 0.32, z)) /* 离了船以后，贴水那一头也是毛的：落进海里不许齐刷刷一道底边 */, er = 0.5 * y + 0.55 * z * z + 0.12 * z + (1.0 - k) * 0.5, m = smoothstep(er - 0.18, er + 0.26, g) * (1.0 - smoothstep(0.42, 1.2, y)) * (1.0 - smoothstep(0.6, 0.92, vU.y)) * (1.0 - smoothstep(0.42, 0.9, z)), low = (1.0 - smoothstep(0.1, 0.8, y)) * (1.0 - smoothstep(0.25, 0.85, z)), body = m * mix(0.55, 0.97, low) * sea;
    vec2 f1 = fleck(vec2(0.9, 5.0), 0.15, z, 0.0), f2 = fleck(vec2(1.9, 11.0), 0.09, z, 31.0), f3 = fleck(vec2(3.7, 23.0), 0.055, z, 67.0); vec2 f = f1.x > f2.x ? f1 : f2; f = f.x > f3.x ? f : f3; float dot_ = max(f1.x, max(f2.x, f3.x)) * k, al = body + dot_ * (1.0 - body); if (al > 0.01) al *= rideGuard(vWp, 0.0) * smoothstep(0.0, 0.05, z + vU.y * 0.2 + 0.01); if (al < 0.01) discard;
    vec3 wh = vec3(0.96, 0.985, 1.0) * vL * (0.86 + 0.3 * a.g), sh = vec3(0.42, 0.80, 0.90) * vL * 0.86; float w = clamp(vK.x * 0.35 + 0.55 * low + smoothstep(er - 0.05, er + 0.45, g) * 0.8, 0.0, 1.0); vec3 col = mix(sh, wh, w); col = mix(col, mix(wh, sh, 0.35 * (1.0 - smoothstep(-0.9, 0.1, f.y))), dot_);
    gl_FragColor = vec4((col * vFog.w + vFog.rgb) * al, al); return; }
  float s = vU.x * 0.13, v = vU.y, x = vU.z; vec4 a, b; float d, e; // 掀起来的水帘，水纹从根往梢；拖在身后的水带，水纹顺着飞过的路，两边都毛
  if (vK.z > 0.5) { a = texture(uAtlas, vec3(v * 0.8 + 0.2, vU.x * 0.045, 6.0)); b = texture(uAtlas, vec3(v * 0.7 + 0.31, vU.x * 0.11, 5.0)); d = texture(uAtlas, vec3(fract(vec2(v * 2.0, vU.x * 0.3)), 2.0)).r; float q = abs(v * 2.0 - 1.0); e = 0.14 + 0.8 * q * q; }
  else { a = texture(uAtlas, vec3(s, v * 0.42 - vK.y * 0.22, 6.0)); b = texture(uAtlas, vec3(s * 1.7 + 0.31, v * 0.9 - vK.y * 0.35, 5.0)); d = texture(uAtlas, vec3(fract(vec2(s * 2.3, v * 1.6 - vK.y * 0.5)), 2.0)).r; e = 0.5 * v * v * (0.45 + 1.1 * (1.0 - texture(uAtlas, vec3(s * 0.55, 0.3 + vK.y * 0.1, 5.0)).r)) + min(x * 4.0, 1.0) * (1.0 - smoothstep(0.0, 0.06 + 0.6 * texture(uAtlas, vec3(s * 2.9 + 0.2, 0.6 + vK.y * 0.08, 5.0)).r, v)); } // 水甩出去以后根部先断开、发毛，不留一道裁出来似的直边
 
  float th = 0.5 * a.r + 0.34 * b.b + 0.22 * a.b, er = 0.08 + 0.72 * x + e + (1.0 - vU.w) * 0.6, m = smoothstep(er - 0.05, er + 0.09, th + 0.16); // 越老越薄，先从梢头破成一绺一绺
  float bead = d * smoothstep(0.25, 0.6, v + x * 0.5) * (1.0 - smoothstep(0.55, 1.0, x)) * step(0.05, vU.w), al = max(m, bead * 0.9) * smoothstep(0.0, 0.06, x + v * 0.2) * (1.0 - smoothstep(0.75, 1.0, x)) * smoothstep(0.0, 0.2, vU.w); if (al > 0.01) al *= rideGuard(vWp, 0.0); if (al < 0.01) discard;
  float w = clamp(vK.x + 0.8 * (1.0 - smoothstep(er + 0.02, er + 0.2, th + 0.16)) + smoothstep(0.62, 0.9, a.r) * 0.45 + bead + 0.3 * x, 0.0, 1.0); vec3 film = vec3(0.16, 0.66, 0.78) * vL * (0.55 + 0.7 * a.g), wh = vec3(0.95, 0.98, 1.0) * vL * (0.78 + 0.42 * a.g);
  float o = al * mix(0.3, 0.92, w); vec3 col = mix(film, wh, w) + vL * smoothstep(0.86, 1.0, a.g * 0.7 + b.r * 0.4) * 0.35; gl_FragColor = vec4((col * vFog.w + vFog.rgb) * o, o);
}`;
/** 一行水：O 出发点（梢头 = O + S），V 整行的初速，W 梢头比根部多出的初速 */
export interface Row { ox: number; oy: number; oz: number; sx: number; sy: number; sz: number; vx: number; vy: number; vz: number; wx: number; wy: number; wz: number; /** 0..1 厚薄 */ k: number }
export const row = (): Row => ({ ox: 0, oy: 0, oz: 0, sx: 0, sy: 0, sz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, k: 1 });
/** 一扇一扇的水。add 里带 mist 的是「泼起来的碎水」：没有硬边，越高越薄，顶上散成一颗颗飞沫（海面那一页的船用它）；不带的照旧 */
export class Veil {
  private buf: THREE.InstancedInterleavedBuffer; private a: Float32Array; private n = 0; private end = -1; private ch = new Map<string, { r: Row; t: number; s: number; /** 正在长的那一段占着哪一格，-1 为还没开头 */ at: number; /** 最新那一段占着哪一格，收过尾就是 -1 */ end: number; /** 上回来加行是什么时候 */ seen: number }>(); private mesh: THREE.Mesh; /** 不另说的都按「泼起来的碎水」画（海面那一页整页都开着） */ mist = false;
  constructor(scene: THREE.Object3D, private cap = 224) {
    const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], idx: number[] = [], NV = 7; for (let j = 0; j <= NV; j++) pos.push(0, j / NV, 0, 1, j / NV, 0); for (let j = 0; j < NV; j++) { const i = j * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.a = new Float32Array(cap * VF).fill(-1e3); this.buf = new THREE.InstancedInterleavedBuffer(this.a, VF); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 8; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = cap;
    this.mesh = new THREE.Mesh(g, fxMaterial(false, false, VEIL_V, VEIL_F, { uT: T, ...GUARD })); this.mesh.onBeforeRender = aim; this.mesh.frustumCulled = false; this.mesh.renderOrder = 47; this.mesh.layers.set(LAYER.FX); this.mesh.visible = false; scene.add(this.mesh);
  }
  /** 在这条水道上再加一行；隔太久或刚 cut 过就另起一段。
   *  step 为几秒（世界时间）才真的多一行：没到点时只是把最新那一段的头拉到眼前，所以帧率再高、动作再慢，行数都一样，水帘也不会离开船舷 */
  add(id: string, r: Row, life: number, o: { g?: number; white?: number; gap?: number; /** 水带：水纹顺着飞过的路 */ along?: boolean; /** 泼起来的碎水：上沿散成飞沫 */ mist?: boolean; step?: number } = {}) {
    let c = this.ch.get(id); if (!c) this.ch.set(id, (c = { r: row(), t: -9, s: rnd() * 40, at: -1, end: -1, seen: -9 })); const now = T.value, p = c.r, cold = now - c.t >= (o.gap ?? 0.16); c.seen = now;
    if (!cold && now > c.t && (p.k > 0 || r.k > 0)) {
      if (c.at < 0) { c.at = c.end = this.n; this.n = (this.n + 1) % this.cap; }
      const i = c.at * VF, a = this.a as unknown as number[]; vec(a, i, p.ox, p.oy, p.oz, c.t); vec(a, i + 4, r.ox, r.oy, r.oz, now); vec(a, i + 8, p.sx, p.sy, p.sz, p.k); vec(a, i + 12, r.sx, r.sy, r.sz, r.k); vec(a, i + 16, p.vx, p.vy, p.vz, life); vec(a, i + 20, r.vx, r.vy, r.vz, (o.white ?? 0.5) + (o.along ? 2 : o.mist ?? this.mist ? 4 : 0)); vec(a, i + 24, p.wx, p.wy, p.wz, o.g ?? 9.8); vec(a, i + 28, r.wx, r.wy, r.wz, c.s);
      this.buf.addUpdateRange(i, VF); this.buf.needsUpdate = true; this.end = Math.max(this.end, now + life + 0.2);
    }
    if (!cold && o.step && now - c.t < o.step) return;
    Object.assign(p, r); if (cold) p.k = 0; c.t = now; c.at = -1; c.s = (c.s + 1) % 512; // 开头从薄到厚，不是一刀裁出来的直边
  }
  cut(id: string) { const c = this.ch.get(id); if (c) { c.t = -9; c.at = -1; } }
  /** 有一阵没人加行了：把最后那一段的梢收薄，尾巴才是散开的 */
  update() { const now = T.value; this.mesh.visible = now < this.end; for (const c of this.ch.values()) if (c.end >= 0 && now - c.seen > 0.07) { const i = c.end * VF; this.a[i + 15] = 0; this.buf.addUpdateRange(i, VF); this.buf.needsUpdate = true; c.r.k = 0; c.end = -1; } }
}

// ───── 爆点：正对镜头或平躺的一张张图形，线条都现算，放多大都是利落的边 ─────
/** 0 圆环 1 放射光条 2 四角星芒 4 软光 5 海面冲击环 6 鱼形大影 7 一记锯齿爆闪 8 一圈往外放射的柔光丝，中间空 9 音波：宽宽软软往外推的一道，没有线 */
export const P = { ring: 0, rays: 1, spark: 2, soft: 4, shock: 5, shade: 6, bang: 7, silk: 8, sonic: 9 } as const;
export interface Pop { x: number; y: number; z: number; kind: number; r0: number; r1: number; life?: number; t0?: number; a?: C3; b?: C3; al?: number; rot?: number; spin?: number; vx?: number; vy?: number; vz?: number; g?: number; /** 平躺在水面上，朝 rot */ flat?: boolean; /** 线宽或星条疏密 */ w?: number; /** 往镜头方向提几米（画面上大小不变），负的垫到后面；TOP 为不让水面切掉 */ up?: number; /** 就打在人身上的：不避开人 */ free?: boolean; /** 花纹的种子 0..0.99：hold 每帧重写，不给就每帧一个样 */ seed?: number }
export const TOP = 99; const PF = 24, HELD = 14, POP_V = /* glsl */ `
precision highp float;
in vec4 a0, a1, a2, a3, a4, a5; uniform float uT, uGain; out vec2 vP; out vec3 vWp; flat out vec4 vA; flat out vec4 vB; flat out vec4 vM; // 整片一个数的都不插值：拿插值过的数去摇随机，每个像素摇出来的都不一样，图形就碎成乱码
uniform vec3 uCam, uSunCol, uSkyAmb;
void main() {
  float t = uT - a0.w, x = t / a1.w; if (t < 0.0 || x < 0.0 || x > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float kind = floor(a2.z), flatK = fract(a2.z) > 0.25 ? 1.0 : 0.0, e = 1.0 - pow(1.0 - x, 2.6), r = mix(a2.x, a2.y, e); vec3 c = a0.xyz + a1.xyz * t - vec3(0.0, a5.y * t * t * 0.5, 0.0); float rot = a4.w + a5.x * t, cs = cos(rot), sn = sin(rot); vec2 q = position.xy;
  vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); if (flatK > 0.5) { X = vec3(1.0, 0.0, 0.0); Y = vec3(0.0, 0.0, -1.0); }
  vec2 k = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs); vec3 p = c + (X * k.x + Y * k.y) * r; vWp = p; p = mix(p, uCam, clamp(a5.w / max(length(uCam - c), 0.1), -0.5, 0.5));
  vP = q; float K = kind == 5.0 || kind == 6.0 ? 0.0 : 1.0; vec3 L = mix(uSunCol * 0.32 + uSkyAmb * 0.8, vec3(uGain) * 1.15, K); vA = vec4(a3.rgb * L, a3.a); vB = vec4(a4.rgb * L, a5.z); vM = vec4(x, kind, a2.w, t); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`, POP_F = /* glsl */ `
precision highp float; precision mediump sampler2DArray;
in vec2 vP; in vec3 vWp; flat in vec4 vA; flat in vec4 vB; flat in vec4 vM; uniform sampler2DArray uAtlas; uniform vec3 uCam;
${GLSL_GUARD}
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
float fb(vec2 p) { return n2(p) * 0.55 + n2(p * 2.1 + 3.7) * 0.3 + n2(p * 4.3 + 9.1) * 0.15; }
float h(float n) { vec3 p = fract(vec3(n, n + 7.0, floor(fract(vM.z) * 97.0)) * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
void main() {
  float x = vM.x, k = vM.y, r = length(vP), th = atan(vP.y, vP.x), w = vB.w, px = fwidth(r) * 1.2, a = 0.0, m = 0.0, occ = 0.35; float out_ = 1.0 - smoothstep(0.55, 1.0, x);
  if (k < 0.5) { float W = w * (1.0 - x) * (1.0 - x) + 0.004, d = abs(r - 0.95 + W); a = 1.0 - smoothstep(W - px, W, d); m = 1.0 - smoothstep(W * 0.45, W * 0.45 + px, abs(r - 0.95 + W * 1.45)); occ = 1.0; } // 环只变细，不变淡
  else if (k < 1.5) { float N = floor(w), q = (th / 6.2831853 + 0.5) * N, i = floor(q), l = 0.45 + 0.55 * h(i), hd = min(1.0, 0.3 + 1.1 * sqrt(x)) * l, tl = max(0.16, hd - 0.42 * l * (1.0 - x)), u = clamp((r - tl) / max(hd - tl, 0.01), 0.0, 1.0), W = 0.05 * (0.6 + 0.8 * h(i + 5.0)) * (1.0 - 0.75 * x) * sin(3.14159 * pow(u, 0.6)), d = abs(fract(q) - 0.5) * 6.2831853 / N * r; a = (1.0 - smoothstep(W - px, W, d)) * step(tl, r) * step(r, hd); m = step(0.45, h(i + 3.0)); occ = 1.0; }
  else if (k < 2.5) { vec2 q = abs(vP); float d = pow(q.x, 0.52) + pow(q.y, 0.52), tw = sin(3.14159 * min(x * 1.02, 1.0)); a = 1.0 - smoothstep(tw * 0.9, tw * 0.96 + 0.02, d); m = 1.0 - smoothstep(0.2, 0.62, d); a += exp(-r * r * 16.0) * 0.4 * tw; occ = 0.6; }
  else if (k < 4.5) { a = pow(max(1.0 - r * r, 0.0), 2.5) * out_; occ = 0.0; }
  else if (k < 5.5) { float W = w * (1.0 - 0.6 * x), d = (r - 0.8) / W, f = texture(uAtlas, vec3(vP * 1.7 + vM.z, 5.0)).b, st = texture(uAtlas, vec3(th * 1.9099, r * 0.8 - x * 0.3, 6.0)).r; a = (d > 0.0 ? 1.0 - smoothstep(0.0, 0.3, d) : exp(d * 2.4)); a = smoothstep(0.3 + 0.45 * x, 0.5 + 0.5 * x, a * (0.45 + 0.5 * f + 0.4 * st)) * (1.0 - smoothstep(0.93, 1.0, r)); m = 1.0; occ = 1.0; }
  else if (k < 6.5) { vec2 q = vP; float body = 1.0 - smoothstep(0.75, 1.0, length(vec2(q.x / (0.26 * (1.0 - 0.45 * smoothstep(-0.2, -0.8, q.y))), q.y / 0.9))), fin = (1.0 - smoothstep(0.7, 1.0, length((vec2(abs(q.x), q.y - 0.18 + abs(q.x) * 0.45) / vec2(0.62, 0.13))))), tail = 1.0 - smoothstep(0.6, 1.0, length(vec2(q.x, q.y + 0.86 + abs(q.x) * 0.3) / vec2(0.34, 0.1))); a = max(body, max(fin, tail)); occ = 1.0; }
  else if (k > 8.5) { // 音波：宽宽软软的一道往外推，没有线。w：1 一道，2 像一层气浪（边上亮、往里化开），3 前后两道
    vec2 u = vP / max(r, 1e-3); float sd = floor(fract(vM.z) * 97.0), n = fb(u * 1.3 + sd * 9.0), o = pow(1.0 - x, 1.25) * smoothstep(0.0, 0.14, x);
    if (w > 1.5 && w < 2.5) { float e = 1.0 - pow(1.0 - x, 1.8), R = mix(0.36, 0.88, e) * (0.95 + 0.1 * n); a = (1.0 - smoothstep(R - 0.045, R + 0.05, r)) * pow(clamp(r / R, 0.0, 1.0), mix(3.0, 5.5, e)) * (0.75 + 0.5 * n) * o * 1.15; }
    else { bool two = w > 2.5; float e = 1.0 - pow(1.0 - x, two ? 1.6 : 1.8), W = two ? mix(0.06, 0.1, e) : mix(0.1, 0.2, e), R = mix(0.34, two ? 0.8 : 0.76, e) * (0.94 + 0.12 * n), d = (r - R) / W; a = exp(-d * d); if (two) { R -= mix(0.16, 0.3, e); d = (r - R) / W; if (R > 0.12) a += exp(-d * d) * 0.6; } a *= (0.7 + 0.6 * n) * o; }
    m = 1.0; occ = 0.06; }
  else if (k > 7.5) { // 光丝：中间空着，一圈柔柔的光顺着半径往外放，丝头是化开的，不是尖刺；w 是丝的疏密
    vec2 u = vP / max(r, 1e-3); float sd = floor(fract(vM.z) * 97.0), e = 1.0 - pow(1.0 - x, 2.4), s = fb(u * w * 0.35 + sd * 1.7), t = fb(u * w + sd * 0.6 + 0.2 * r), hd = mix(0.32, 0.86, e) * (0.78 + 0.34 * s), tl = mix(0.24, 0.69, smoothstep(0.0, 1.0, x));
    a = smoothstep(tl - 0.16, tl + 0.14, r) * (1.0 - smoothstep(hd * 0.45, hd, r)) * pow(clamp(s * 0.55 + t * 0.6, 0.0, 1.0), 1.5) * (1.0 - x) * (1.0 - 0.35 * x) * smoothstep(0.0, 0.08, x) * 2.5; m = smoothstep(0.25, 0.95, a); occ = 0.42; }
  else { float N = floor(w), q = (th / 6.2831853 + 0.5) * N, i = floor(q), f = abs(fract(q) - 0.5) * 2.0, R = mix(0.42, 0.6 + 0.38 * h(i), 1.0 - f), S = 1.0 - smoothstep(0.35, 1.0, x); a = 1.0 - smoothstep(R * S - px, R * S + px, r); m = 1.0 - smoothstep(R * S * 0.62 - px, R * S * 0.62 + px, r); occ = 1.0; }
  a = clamp(a, 0.0, 1.0) * vA.a; if (a < 0.004) discard; a *= rideGuard(vWp, step(1.0, vM.z)); if (a < 0.004) discard; gl_FragColor = vec4(mix(vB.rgb, vA.rgb, clamp(m, 0.0, 1.0)) * a, a * occ);
}`;
export class Pops {
  private buf: THREE.InstancedInterleavedBuffer; private a: Float32Array; private n = 0; private held = 0; private was = 0; private end = -1; private mesh: THREE.Mesh;
  constructor(scene: THREE.Object3D, private cap = 120) {
    const g = new THREE.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.a = new Float32Array(cap * PF).fill(-1e3); this.buf = new THREE.InstancedInterleavedBuffer(this.a, PF); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 6; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = cap;
    this.mesh = new THREE.Mesh(g, fxMaterial(false, false, POP_V, POP_F, { uT: T, ...GUARD })); this.mesh.onBeforeRender = aim; this.mesh.frustumCulled = false; this.mesh.renderOrder = 55; this.mesh.layers.set(LAYER.FX); this.mesh.visible = false; scene.add(this.mesh);
  }
  private write(i: number, p: Pop, t0: number, life: number) { const o = i * PF, a = this.a as unknown as number[], A = p.a ?? WHITE, B = p.b ?? A; vec(a, o, p.x, p.y, p.z, t0); vec(a, o + 4, p.vx ?? 0, p.vy ?? 0, p.vz ?? 0, life); vec(a, o + 8, p.r0, p.r1, p.kind + (p.flat ? 0.5 : 0), (p.seed ?? rnd() * 0.99) + (p.free ? 1 : 0)); vec(a, o + 12, A[0], A[1], A[2], p.al ?? 1); vec(a, o + 16, B[0], B[1], B[2], p.rot ?? 0); vec(a, o + 20, p.spin ?? 0, p.g ?? 0, p.w ?? 0.06, p.up ?? 0.3); this.buf.addUpdateRange(o, PF); this.buf.needsUpdate = true; }
  /** 放一个，自己到点消失 */
  add(p: Pop) { const life = p.life ?? 0.5, t0 = T.value + (p.t0 ?? 0); this.write(HELD + this.n, p, t0, life); this.n = (this.n + 1) % (this.cap - HELD); this.end = Math.max(this.end, t0 + life); }
  /** 这一帧要它在：每帧都得叫。at 为它的寿命走到哪儿 0..1 */
  hold(p: Pop, at = 0.3) { if (this.held >= HELD) return; this.write(this.held++, p, T.value - at * 100, 100); }
  update() { for (let i = this.held; i < this.was; i++) { this.a[i * PF + 3] = -1e3; this.a[i * PF + 7] = 0.01; this.buf.addUpdateRange(i * PF, PF); this.buf.needsUpdate = true; } this.mesh.visible = this.held > 0 || T.value < this.end; this.was = this.held; this.held = 0; }
}
export const WHITE: C3 = [1, 1, 1], GOLD: C3 = [1, 0.68, 0.1], CREAM: C3 = [1, 0.93, 0.7], AQUA: C3 = [0.1, 0.92, 1], HOT: C3 = [1, 0.16, 0.22], PINK: C3 = [1, 0.2, 0.55], INK: C3 = [0.05, 0.03, 0.16];

// ───── V 形浪：鱼犁过的水往两边推开 ─────
const WN = 34, WAKE_V = /* glsl */ `
precision highp float; in vec3 aD; out vec4 vD; out vec3 vL; out vec4 vFog; out vec3 vW;
${GLSL_LIGHT}
void main() { vec3 d = uCam - position; float l = length(d); vec3 p = position + d / l * min(0.12, l * 0.05); vD = vec4(aD, 0.0); vL = fxLight(p, 0.7); vFog = fxFog(p); vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, WAKE_F = /* glsl */ `
precision highp float; precision mediump sampler2DArray; in vec4 vD; in vec3 vL; in vec4 vFog; in vec3 vW; uniform sampler2DArray uAtlas; uniform vec3 uCam;
${GLSL_GUARD}
void main() { float v = vD.y, k = vD.z; vec4 f = texture(uAtlas, vec3(vW.xz * 0.36, 5.0)), g = texture(uAtlas, vec3(vD.x * 0.45, v * 0.35, 6.0)); float crest = exp(-pow((v - 0.76) / 0.12, 2.0)), skirt = smoothstep(0.0, 0.75, v) * (1.0 - smoothstep(0.76, 0.86, v)) * 0.8, m = (crest * 0.75 + skirt) * (0.25 + 0.95 * f.r + 0.4 * g.r) + 0.25 * f.b * skirt, a = smoothstep(1.0 - k * 0.8, 1.25 - k * 0.6, m) * smoothstep(0.0, 0.3, k); if (a < 0.01) discard; a *= rideGuard(vW, 0.0) * mix(0.62, 1.0, clamp(crest * 1.2 + k - 0.4, 0.0, 1.0)); vec3 c = mix(vec3(0.42, 0.86, 0.94), vec3(0.96, 0.99, 1.0), clamp(crest * 0.7 + f.r * 0.75, 0.0, 1.0)) * vL; gl_FragColor = vec4((c * vFog.w + vFog.rgb) * a * 0.96, a * 0.96); }`;
export class Vee {
  private h = Array.from({ length: WN }, () => ({ x: 0, z: 0, nx: 0, nz: 0, t: -99, k: 0, w: 0, d: 0, /** 两侧脚下的海面高度 */ y: [0, 0] as [number, number], fresh: false })); private odd = 0; private n = 0; private run = 0; private lx = 1e9; private lz = 0; private pos: THREE.BufferAttribute; private dat: THREE.BufferAttribute; private mesh: THREE.Mesh; private live = 0; private was = false; private seq = 0; private hx = 0; private hz = 1;
  constructor(scene: THREE.Object3D, private sea: Sea) {
    const g = new THREE.BufferGeometry(), idx: number[] = []; this.pos = new THREE.BufferAttribute(new Float32Array(WN * 6 * 3), 3); this.dat = new THREE.BufferAttribute(new Float32Array(WN * 6 * 3), 3); this.pos.setUsage(THREE.DynamicDrawUsage); this.dat.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('aD', this.dat);
    for (let i = 0; i < WN - 1; i++) for (const s of [0, 3]) for (let j = 0; j < 2; j++) { const a = i * 6 + s + j, b = a + 6; idx.push(a, a + 1, b, a + 1, b + 1, b); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, fxMaterial(false, false, WAKE_V, WAKE_F, GUARD)); this.mesh.onBeforeRender = aim; this.mesh.frustumCulled = false; this.mesh.renderOrder = 44; this.mesh.layers.set(LAYER.FX); scene.add(this.mesh);
  }
  private put(x: number, z: number, dx: number, dz: number, k: number, half: number) { this.n = (this.n + 1) % WN; const p = this.h[this.n]!; p.x = x; p.z = z; p.nx = -dz; p.nz = dx; p.t = T.value; p.k = k; p.w = half; p.d = ++this.seq; p.fresh = true; this.live = T.value + 1.6; }
  /** 鱼在水面上的一帧：前胸的位置、去向、劲头 0..1.5、半身宽。on=false 时收尾，旧的自己散 */
  step(on: boolean, x: number, z: number, dx: number, dz: number, k: number, half: number) {
    const now = T.value, d = Math.hypot(x - this.lx, z - this.lz); this.lx = x; this.lz = z; on &&= k > 0.02 && d < 6; const e0 = this.was ? Math.min(1, d * 0.45) : 1; this.hx += (dx - this.hx) * e0; this.hz += (dz - this.hz) * e0; const l0 = Math.hypot(this.hx, this.hz) || 1; dx = this.hx / l0; dz = this.hz / l0; k *= l0; if (on !== this.was) { this.was = on; this.run = 0; this.put(x, z, dx, dz, 0, half); } else if (on && (this.run += d) > 0.42) { this.run = 0; this.put(x, z, dx, dz, k, half); }
    this.mesh.visible = now < this.live; if (!this.mesh.visible) return; const P0 = this.pos.array as Float32Array, D0 = this.dat.array as Float32Array; this.odd ^= 1; // 海面高度很贵：老的节点隔一帧才重查一次，左右岔开
    for (let i = 0; i < WN; i++) { // i=0 最新
      const p = this.h[(this.n - i + WN) % WN]!, age = now - p.t, u = Math.min(1, age / 1.5), life = p.k * (1 - u) * Math.min(1, 0.5 + age * 5), off = p.w + 2.6 * p.k * (1 - Math.exp(-age * 1.5)), W = p.w * 1.2 + 0.3 + 1.1 * Math.min(1, age * 1.1) * (0.4 + 0.6 * p.k);
      for (let s = 0; s < 2; s++) { const e = s ? 1 : -1, cx = p.x + p.nx * e * off, cz = p.z + p.nz * e * off, y = age >= 1.7 ? -50 : p.fresh || i < 2 || ((p.d + s) & 1) === this.odd ? (p.y[s] = this.sea(cx, cz) + 0.03) : p.y[s]!, o = (i * 6 + s * 3) * 3; for (let j = 0; j < 3; j++) { const q = (j - 1.52) * W, a = o + j * 3; P0[a] = cx + p.nx * e * q; P0[a + 1] = y + (j === 1 ? 0.05 + 0.1 * life : 0); P0[a + 2] = cz + p.nz * e * q; D0[a] = p.d; D0[a + 1] = j / 2; D0[a + 2] = life; } }
      p.fresh = false;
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
  /** 一道长浪：每帧报一次。yaw 是它推进的方向，浪脊横在前头，half 为半长 */
  wall(id: string, x: number, z: number, yaw: number, r: number, h: number, half: number) {
    let s = this.list.find((q) => q.id === id); if (!s) { if (this.list.length >= 7) return; const f: SurfaceFeature = { kind: 'trench', x, z, r, h: 0 }; s = { f, t: 0, life: 1, h, r, v: 0, id }; this.list.push(s); this.out.push(f); } s.t = 0; s.f.x = x; s.f.z = z; s.f.r = r; s.f.a = yaw + Math.PI / 2; s.f.b = half; s.f.h = -h; s.v = -1;
  }
  update(dt: number) { for (let i = this.list.length - 1; i >= 0; i--) { const s = this.list[i]!; s.t += dt; if (s.id) { if (s.v >= 0) s.f.h *= Math.exp(-3.5 * dt); s.v = 0; if (Math.abs(s.f.h) > 0.02) continue; } else { const u = s.t / s.life; s.f.b = 1.05 + s.v * s.t; s.f.h = s.h * Math.min(1, s.t * 7) * (1 - u) * (1 - u * 0.5); s.f.a = (s.f.a ?? 1) + dt * 0.35; if (u < 1) continue; } this.list.splice(i, 1); const j = this.out.indexOf(s.f); if (j >= 0) this.out.splice(j, 1); } }
}
export const clock = { get now() { return T.value; }, add(dt: number) { T.value += dt; } };

// ───── 水珠：圆的、有大有小，飞得快就拉成一头圆一头尖的水丝 ─────
export interface Drop { x: number; y: number; z: number; vx: number; vy: number; vz: number; /** 半径（米） */ r: number; life?: number; t0?: number; g?: number; /** 沿速度拖多长（秒） */ long?: number; /** 0 白 1 青 */ tint?: number; /** 从人和鱼身上甩下来的：不避开人与船 */ free?: boolean }
const DF = 16, DROP_V = /* glsl */ `
precision highp float;
in vec4 a0, a1, a2, a3; uniform float uT; uniform vec2 uRes; uniform vec3 uCam, uSunCol, uSkyAmb; out vec2 vP; flat out vec4 vC; flat out vec3 vS;
${GLSL_GUARD}
void main() {
  float t = uT - a0.w, x = t / a1.w; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vP = vec2(0.0); vC = vec4(0.0); vS = vec3(1.0); if (t < 0.0 || x > 1.0) return;
  float k = 0.4, e = exp(-k * t), f = (1.0 - e) / k; vec3 c = a0.xyz + a1.xyz * f - vec3(0.0, a2.y * (t - f) / k, 0.0), v = a1.xyz * e - vec3(0.0, a2.y * f, 0.0), d = c - uCam; float D = length(d), sp = length(v), g = rideGuard(c, a3.y); if (g < 0.02) return; d /= D;
  vec3 Y = sp > 0.05 ? v / sp : vec3(0.0, 1.0, 0.0), X = cross(Y, d); float s = length(X); X = s > 0.03 ? X / s : normalize(cross(vec3(0.0, 1.0, 0.0), d)); Y = cross(d, X); if (dot(Y, v) < 0.0) Y = -Y;
  float r = a2.x * smoothstep(0.0, 0.05, t) * (1.0 - 0.6 * x * x), px = r * projectionMatrix[1][1] * uRes.y * 0.5 / D, up = max(1.0, 1.7 / max(px, 0.05)); r *= up; // 不到两个像素的会缩成一格方块：放到看得出圆，再按面积压淡
  float tail = max(1.0, min(sp * a2.z * s / r, 4.0) + 1.0); vP = vec2(position.x, position.y > 0.0 ? 1.0 : -tail); vS = vec3(tail, a2.w, 1.0 / max(px * up, 1.0)); vC = vec4(uSunCol * 0.3 + uSkyAmb * 0.85, g / (up * up) * (1.0 - smoothstep(0.86, 1.0, x)));
  gl_Position = projectionMatrix * viewMatrix * vec4(c + (X * position.x + Y * vP.y) * r, 1.0);
}`, DROP_F = /* glsl */ `
precision highp float; in vec2 vP; flat in vec4 vC; flat in vec3 vS;
void main() {
  float y = min(vP.y, 0.0) / vS.x, w = 1.0 + y * (0.55 + 0.45 * smoothstep(1.0, 2.5, vS.x)); vec2 q = vec2(vP.x / max(w, 0.05), max(vP.y, 0.0) + y * y * 0.98); float d = length(q), a = (1.0 - smoothstep(1.0 - vS.z * 1.6, 1.0, d)) * vC.a; if (a < 0.01) discard;
  float sh = smoothstep(-0.2, 1.0, vP.x * 0.6 - max(vP.y, -1.0) * 0.55 + 0.25 * d), hi = 1.0 - smoothstep(0.12, 0.3, length(vP - vec2(-0.32, 0.3))); vec3 c = mix(vec3(0.98, 1.0, 1.0), vec3(0.2, 0.78, 0.92), clamp(sh * 0.75 + vS.y * 0.6, 0.0, 1.0)); // 白身子，背光那边透着海的青
  gl_FragColor = vec4((c + hi * 0.5) * vC.rgb * a, a);
}`;
export class Drops {
  private buf: THREE.InstancedInterleavedBuffer; private a: Float32Array; private n = 0; private lo = -1; private cnt = 0; private end = -1; private mesh: THREE.Mesh;
  constructor(scene: THREE.Object3D, private cap = 420) {
    const g = new THREE.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.a = new Float32Array(cap * DF).fill(-1e3); this.buf = new THREE.InstancedInterleavedBuffer(this.a, DF); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 4; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = cap;
    this.mesh = new THREE.Mesh(g, fxMaterial(false, false, DROP_V, DROP_F, { uT: T, ...GUARD })); this.mesh.onBeforeRender = aim; this.mesh.frustumCulled = false; this.mesh.renderOrder = 52; this.mesh.layers.set(LAYER.FX); this.mesh.visible = false; scene.add(this.mesh);
  }
  add(p: Drop) { const i = this.n * DF, a = this.a as unknown as number[], life = p.life ?? 1, t0 = T.value + (p.t0 ?? 0); vec(a, i, p.x, p.y, p.z, t0); vec(a, i + 4, p.vx, p.vy, p.vz, life); vec(a, i + 8, p.r, p.g ?? 9.8, p.long ?? 0.03, p.tint ?? 0); vec(a, i + 12, rnd(), p.free ? 1 : 0, 0, 0); if (this.lo < 0) this.lo = this.n; this.cnt++; this.n = (this.n + 1) % this.cap; this.end = Math.max(this.end, t0 + life); }
  /** 这一帧新添的并成一段上传 */
  update() { if (this.cnt) { if (this.cnt >= this.cap || this.lo + this.cnt > this.cap) this.buf.addUpdateRange(0, this.cap * DF); else this.buf.addUpdateRange(this.lo * DF, this.cnt * DF); this.buf.needsUpdate = true; this.lo = -1; this.cnt = 0; } this.mesh.visible = T.value < this.end; }
}

// ───── 水花：样片里的水都从这里出，替掉通用的那套 ─────
export class Spray {
  readonly drops: Drops; private d: Drop = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.05 }; private kit: Kit | null = null;
  constructor(private st: Stage) { this.drops = new Drops(st.engine.scene); calmSea(st.ocean); this.tie(); st.engine.onQuality(() => this.tie()); }
  /** 通用特效重造过就再接一次守卫 */
  tie() { const k = this.st.fx.kit; if (k !== this.kit) { this.kit = k; guardKit(k); } }
  /** 画质低时少画几颗，但每颗大一点：宁可疏，不要糊 */
  private get q() { return this.st.fx.kit.mulN < 0.6 ? 0.62 : this.st.fx.kit.mulN < 0.9 ? 0.85 : 1; }
  /** 一蓬水珠从 (x,z) 的水面往外抛。out up 为横竖初速的上限，r 为最大那几颗的半径；arc 只往 dir 那边半圈里抛 */
  toss(x: number, z: number, n: number, o: { R?: number; out: number; up: number; r: number; vx?: number; vz?: number; y?: number; dir?: number; arc?: number; long?: number; t0?: number; free?: boolean }) {
    const d = this.d, m = Math.max(2, Math.round(n * this.q)), y = o.y ?? this.st.seaAt(x, z), a0 = rnd() * 6.283; for (let i = 0; i < m; i++) { const a = o.arc ? o.dir! + (rnd() - 0.5) * o.arc : a0 + ((i + rnd() * 0.8) / m) * 6.283, c = Math.cos(a), s = Math.sin(a), big = rnd(), v = 0.35 + 0.65 * rnd(); d.x = x + c * (o.R ?? 0.2); d.z = z + s * (o.R ?? 0.2); d.y = y + 0.02; d.vx = (o.vx ?? 0) + c * o.out * v; d.vz = (o.vz ?? 0) + s * o.out * v; d.vy = o.up * (0.4 + 0.6 * rnd()); d.r = o.r * (0.22 + 0.78 * big * big * big); d.g = 9.8; d.life = o.free ? 1.2 : (2 * d.vy) / d.g + 0.12; d.t0 = (o.t0 ?? 0) + rnd() * 0.06; d.long = (o.long ?? 0.035) * (0.5 + rnd()); d.tint = rnd() < 0.3 ? 0.7 : 0; d.free = !!o.free; this.drops.add(d); }
  }
  /** 一记水花：v 约等于落水物的体长。水冠矮而开，跟着 vx vz 走，不留在原地等船撞上来。tall 几倍高 */
  hit(x: number, z: number, v: number, o: { vx?: number; vz?: number; tall?: number; quiet?: boolean; n?: number } = {}) {
    const st = this.st, k = st.fx.kit, { H, vy, tf, R } = splashScale(v), y = st.seaAt(x, z), vx = o.vx ?? 0, vz = o.vz ?? 0, up = vy * (o.tall ?? 1), lg = Math.log2(1 + v);
    k.sheet({ x, y, z, r: R, vr: vy * 0.5, vy: up * 0.92, T: tf * 0.2, life: Math.min(1.15, tf * 0.95 + 0.15), drift: [vx, vz], white: 0.3, jag: 0.65, drag: 0.1, rep: v > 4 ? 5 : 3 }); if (v > 1.6) k.sheet({ x, y, z, t0: tf * 0.05, r: R * 0.7, vr: vy * 0.24, vy: up * 1.05, T: tf * 0.22, life: Math.min(1.1, tf * 0.9), drift: [vx, vz], white: 0.45, jag: 0.8, drag: 0.12, rep: 3 });
    this.toss(x, z, o.n ?? 7 + 9 * lg, { R, out: vy * 0.75, up: up * 1.2, r: 0.03 + 0.045 * Math.sqrt(v), vx, vz, y });
    if (!o.quiet) { const fl = 1.4 + 1.2 * Math.pow(v, 0.45); k.decal({ x, y, z, tex: TEX.foam, map: 4, rep: Math.min(3.2, 0.7 + H * 0.8), r0: R * 0.8, r1: R * 2.6 + H * 0.8, w0: R * 0.5, w1: R * 2, life: fl, a: 0.8, ero: 0.95, fin: 0.06, fout: 0.1, c: [0.9, 0.94, 0.96], rot: rnd() }); k.decal({ x, y, z, map: 3, r0: R, r1: R * 2 + H * 3, ease: 0.7, w0: R * 0.35 + 0.02, w1: R * 0.6 + 0.05, life: tf * 1.3 + 0.5, a: 0.22, rot: rnd(), rep: 2, fin: 0.05, fout: 0.05 }); st.ocean.disturb(x, z, R * 1.6, Math.min(3, H * 0.6)); st.ocean.foam(x, z, R * 1.8 + H * 0.3, Math.min(1, 0.35 + v * 0.1)); }
  }
  /** 从身上甩下来的水：L 为身长，速度跟着身子走一多半。free 为真时落在人和船上也照画 */
  drip(x: number, y: number, z: number, L: number, vx: number, vy: number, vz: number, n: number, free = false) {
    const d = this.d, s = Math.sqrt(L), m = this.q < 0.8 && n > 3 ? Math.ceil(n * 0.7) : n; for (let i = 0; i < m; i++) { const a = rnd() * 6.283, big = rnd(); d.x = x + (rnd() - 0.5) * L * 0.6; d.y = y - L * 0.06 * rnd(); d.z = z + (rnd() - 0.5) * L * 0.6; d.vx = vx * 0.55 + Math.cos(a) * 0.7 * s; d.vz = vz * 0.55 + Math.sin(a) * 0.7 * s; d.vy = vy * 0.5 + rr(-0.5, 0.9) * s; d.r = (0.018 + 0.05 * big * big * big) * Math.min(2.2, s); d.g = 9.8; d.life = rr(0.45, 0.85); d.t0 = 0; d.long = rr(0.025, 0.06); d.tint = rnd() < 0.3 ? 0.7 : 0; d.free = free; this.drops.add(d); }
  }
  update() { this.drops.update(); }
}
