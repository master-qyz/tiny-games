// 屏幕空间环境光遮蔽（high / ultra）：半分辨率 GTAO，2 切片 × 4 步，半径 1.2 米；用有色遮蔽，暗处是蓝紫不是黑。
// 顺带把「这一点晒不晒得到太阳」存进第二通道，合成时受光面减半：遮蔽只该压天光。
import * as THREE from 'three';
import type { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GLSL_SUN, SUN_UNIFORMS, U } from '../shared';
import { VS_QUAD } from './final';

const FS = /* glsl */ `varying vec2 vUv; uniform highp sampler2D d; uniform highp mat4 uInvProj, uInvView, uProj; uniform vec2 uPx; ${GLSL_SUN}
vec3 at(vec2 u) { vec4 v = uInvProj * vec4(u * 2.0 - 1.0, texture(d, u).r * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
float fastAcos(float x) { float a = abs(x), r = (-0.156583 * a + 1.5707963) * sqrt(1.0 - a); return x >= 0.0 ? r : 3.1415927 - r; }
void main() {
  if (texture(d, vUv).r >= 0.99999) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
  vec3 P = at(vUv), l = P - at(vUv - vec2(uPx.x, 0.0)), r = at(vUv + vec2(uPx.x, 0.0)) - P, b = P - at(vUv - vec2(0.0, uPx.y)), t = at(vUv + vec2(0.0, uPx.y)) - P;
  vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t)), V = normalize(-P); float z = -P.z, far = 1.0 - smoothstep(120.0, 220.0, z);
  vec3 wn = (uInvView * vec4(N, 0.0)).xyz, wp = (uInvView * vec4(P, 1.0)).xyz; float nl = dot(wn, uShD), lit = nl <= 0.02 ? 0.0 : smoothstep(0.02, 0.35, nl) * sunVis(wp, wn);
  const float R = 1.2; float ry = min(R * uProj[1][1] * 0.5 / z, 0.22), vis = 0.0, n0 = shNoise(), n1 = fract(n0 * 7.0 + 0.37); vec2 asp = vec2(uPx.x / uPx.y, 1.0); P *= 0.999; // 往镜头挪一点，免得平面自己挡自己
  if (ry < uPx.y * 1.5 || far <= 0.0) { gl_FragColor = vec4(1.0, lit, 0.0, 1.0); return; }
  for (int s = 0; s < 2; s++) {
    float a = (float(s) + n0) * 1.5707963; vec2 o = vec2(cos(a), sin(a)); vec3 D = vec3(o, 0.0), T = D - dot(D, V) * V, A = normalize(cross(T, V)), Q = N - A * dot(N, A); float ql = max(length(Q), 1e-4), cn = clamp(dot(Q, V) / ql, 0.0, 1.0), n = sign(dot(T, Q)) * fastAcos(cn);
    float c0 = cos(n + 1.5707963), c1 = cos(n - 1.5707963), h0 = c0, h1 = c1;
    for (int i = 0; i < 4; i++) { float k = (float(i) + n1) * 0.25; k = k * k * ry + uPx.y * 1.3; vec2 q = o * asp * k; vec3 S0 = at(vUv + q) - P, S1 = at(vUv - q) - P; float l0 = length(S0), l1 = length(S1); h0 = max(h0, mix(c0, dot(S0, V) / l0, clamp((R - l0) / (R * 0.6), 0.0, 1.0))); h1 = max(h1, mix(c1, dot(S1, V) / l1, clamp((R - l1) / (R * 0.6), 0.0, 1.0))); }
    float a0 = -fastAcos(clamp(h1, -1.0, 1.0)), a1 = fastAcos(clamp(h0, -1.0, 1.0)), sn = sin(n); vis += ql * ((cn + 2.0 * a0 * sn - cos(2.0 * a0 - n)) + (cn + 2.0 * a1 * sn - cos(2.0 * a1 - n))) * 0.25;
  }
  gl_FragColor = vec4(mix(1.0, clamp(vis * 0.5, 0.0, 1.0), far), lit, 0.0, 1.0); }`;
/** 合成：按深度加权取 3×3，再给颜色乘上有色遮蔽。alpha（反应遮罩）原样带过去 */
const FS_MIX = /* glsl */ `varying vec2 vUv; uniform sampler2D a, b; uniform highp sampler2D d; uniform vec2 uPx; uniform float uNear, uFar, uK, uNight;
float lz(vec2 u) { return uNear * uFar / (uFar - texture2D(d, u).r * (uFar - uNear)); }
void main() { vec4 c = texture2D(a, vUv); float z = lz(vUv), w = 0.0; vec2 s = vec2(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 u = vUv + vec2(x, y) * uPx; float k = exp(-abs(lz(u) - z) / (0.02 * z + 0.05)); s += texture2D(b, u).rg * k; w += k; } s /= max(w, 1e-3);
  vec3 m = mix(vec3(0.50, 0.58, 0.80), vec3(1.0), s.x) * mix(0.55, 1.0, s.x); c.rgb *= mix(vec3(1.0), m, uK * (1.0 - 0.5 * s.y * (1.0 - uNight))); gl_FragColor = c; }`;

export interface Ao { /** from 为不透明画面（含深度），to 为已拷好的那张；写完后 to 是带遮蔽的 */ run(quad: FullScreenQuad, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget): void; k: number; free(): void; dispose(): void }
export function createAo(r: THREE.WebGLRenderer): Ao {
  const base = { vertexShader: VS_QUAD, depthTest: false, depthWrite: false, blending: THREE.NoBlending } as const, d = { value: null as THREE.Texture | null }, px = { value: new THREE.Vector2() };
  const mat = new THREE.ShaderMaterial({ ...base, fragmentShader: FS, uniforms: { d, uPx: px, uInvProj: U.uInvProj, uInvView: U.uInvView, uProj: U.uProj, ...SUN_UNIFORMS } }), mix = new THREE.ShaderMaterial({ ...base, fragmentShader: FS_MIX, uniforms: { a: { value: null }, b: { value: null }, d, uPx: px, uNear: U.uNear, uFar: U.uFar, uK: { value: 0.7 }, uNight: U.uNight } });
  let rt: THREE.WebGLRenderTarget | null = null; const free = () => { rt?.dispose(); rt = null; d.value = null; };
  const x: Ao = {
    k: 0.7, free, dispose() { free(); mat.dispose(); mix.dispose(); },
    run(quad, from, to) {
      const w = from.width >> 1, h = from.height >> 1; if (!rt || rt.width !== w || rt.height !== h) { free(); rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); }
      d.value = from.depthTexture; px.value.set(1 / w, 1 / h); quad.material = mat; r.setRenderTarget(rt); quad.render(r);
      mix.uniforms.a!.value = from.texture; mix.uniforms.b!.value = rt.texture; mix.uniforms.uK!.value = x.k; quad.material = mix; r.setRenderTarget(to); quad.render(r);
    },
  };
  return x;
}
