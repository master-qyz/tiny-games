// 夜空：真实星表骨架 + 统计星场（点精灵）、烘焙一次的银河、月面。
import * as THREE from 'three';
import type { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { VS_QUAD } from '../post/final';
import { Rng } from '../../core/rng';
import { GLSL_PANO } from './model';
import { GLSL_CLOUDMAP } from './clouds';
import { U } from '../shared';

const D = Math.PI / 180;
// 赤经（时）、赤纬（度）、视星等、色温（千开）。北斗与北极星必须认得出来：北冥的航向全靠它
const BRIGHT: [number, number, number, number][] = [
  [11.06, 61.75, 1.8, 4.7], [11.03, 56.38, 2.3, 9.2], [11.9, 53.69, 2.4, 9.3], [12.26, 57.03, 3.3, 8.6], [12.9, 55.96, 1.8, 9.4], [13.4, 54.93, 2.2, 9], [13.79, 49.31, 1.9, 15], // 北斗
  [2.53, 89.26, 2, 6], [14.85, 74.16, 2.1, 4], [15.35, 71.83, 3, 8], // 北极、帝、太子
  [0.15, 59.15, 2.3, 7], [0.68, 56.54, 2.2, 4.6], [0.95, 60.72, 2.4, 25], [1.43, 60.24, 2.7, 8], [1.91, 63.67, 3.4, 15], // 仙后
  [18.62, 38.78, 0, 9.6], [19.85, 8.87, 0.8, 7.7], [20.69, 45.28, 1.25, 8.5], [20.37, 40.26, 2.2, 5.8], [19.51, 27.96, 3.1, 4.3], [20.77, 33.97, 2.5, 4.7], [19.75, 45.13, 2.9, 10], [18.98, 32.69, 3.2, 11], [18.83, 33.36, 3.5, 13], // 织女、河鼓、天津
  [5.92, 7.41, 0.5, 3.5], [5.24, -8.2, 0.1, 12], [5.42, 6.35, 1.6, 21], [5.53, -0.3, 2.2, 29], [5.6, -1.2, 1.7, 27], [5.68, -1.94, 1.8, 29], [5.8, -9.67, 2.1, 26], // 参宿
  [6.75, -16.72, -1.46, 9.9], [7.66, 5.22, 0.4, 6.5], [4.6, 16.51, 0.9, 3.9], [5.28, 46, 0.1, 5], [7.58, 31.89, 1.6, 10], [7.76, 28.03, 1.1, 4.7], [14.26, 19.18, -0.05, 4.3], [13.42, -11.16, 1, 25], [10.14, 11.97, 1.4, 12], [16.49, -26.43, 1, 3.6], [22.96, -29.62, 1.2, 8.6], [16.7, 31.6, 2.8, 5.8], [15.58, 26.71, 2.2, 9.7], [3.41, 49.86, 1.8, 6.4], [3.14, 40.96, 2.1, 13], [0.14, 29.09, 2.1, 13], [23.06, 15.21, 2.5, 10], [23.08, 28.08, 2.4, 3.7], [0.22, 15.18, 2.8, 21], [17.58, 12.56, 2.1, 8],
  [3.79, 24.1, 2.9, 12], [3.77, 24.37, 3.9, 12], [3.82, 24.05, 3.6, 12], [3.74, 24.11, 3.7, 13], [3.76, 24.47, 4.3, 13], [3.77, 23.95, 4.1, 13], // 昴
];
const kelvin = (k: number): [number, number, number] => { const r = k < 6.6 ? 1 : Math.min(1, 1.29 * (k * 10 - 60) ** -0.1332), g = k < 6.6 ? Math.max(0.2, 0.39 * Math.log(k * 10) - 0.632) : 1.13 * (k * 10 - 60) ** -0.0755, b = k >= 6.6 ? 1 : k < 2 ? 0 : Math.max(0.05, 0.543 * Math.log(k * 10 - 10) - 1.196); return [r ** 1.6, g ** 1.6, b ** 1.6]; };

/** 银河坐标系：x 指向银心，y 为北银极。J2000 旋转，把银河与星座对在一起 */
const eq = (ra: number, dec: number) => new THREE.Vector3(Math.cos(dec * D) * Math.cos(ra * D), Math.sin(dec * D), -Math.cos(dec * D) * Math.sin(ra * D));
const GC = eq(266.405, -28.936), GP = eq(192.859, 27.128);
export const GAL = new THREE.Matrix3().set(...GC.toArray(), ...GP.toArray(), ...new THREE.Vector3().crossVectors(GC, GP).toArray()); // 赤道系 → 银河系

const N = 9000;
export function starGeometry() {
  const g = new THREE.InstancedBufferGeometry(), dir = new Float32Array(N * 3), col = new Float32Array(N * 4), rng = new Rng(20240607), L: { d: THREE.Vector3; m: number; c: [number, number, number] }[] = [];
  for (const [ra, dec, m, k] of BRIGHT) L.push({ d: eq(ra * 15, dec), m, c: kelvin(k) });
  const v = new THREE.Vector3(), inv = GAL.clone().transpose();
  while (L.length < N) {
    // 每亮一等数量约少 2.6 倍；七成散布全天，三成按银道聚拢
    const m = 7 + Math.log10(1 - rng.next() * 0.9992) / 0.47; if (m < 2.4) continue;
    if (rng.chance(0.62)) { const y = rng.range(-1, 1), a = rng.range(0, 6.2832), q = Math.sqrt(1 - y * y); v.set(Math.cos(a) * q, y, Math.sin(a) * q); }
    else { const l = rng.gauss() * 1.5, b = rng.gauss() * (0.1 + 0.12 * rng.next()); v.set(Math.cos(l) * Math.cos(b), Math.sin(b), Math.sin(l) * Math.cos(b)).applyMatrix3(inv); }
    const t = rng.next(), k = t < 0.12 ? rng.range(3.2, 4.2) : t < 0.4 ? rng.range(4.2, 6) : t < 0.75 ? rng.range(6, 9) : rng.range(9, 22); L.push({ d: v.clone(), m, c: kelvin(k) });
  }
  L.sort((a, b) => a.m - b.m); L.forEach((s, i) => { s.d.toArray(dir, i * 3); col.set([...s.c, 10 ** (-0.4 * s.m)], i * 4); });
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 3)); g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 4)); g.instanceCount = N; return g;
}
/** 星点。顶点里查一次云的透射率，被云遮住的星不上屏 */
export function starMaterial(shared: Record<string, { value: unknown }>) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uTime: U.uTime, uRes: U.uRes, uFogDen: U.uFogDen, uFogHeight: U.uFogHeight }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, // 场景缓冲的 alpha 是反应遮罩，星点不许碰
    vertexShader: /* glsl */ `attribute vec3 aDir; attribute vec4 aCol; varying vec2 vP; varying vec3 vC; uniform mat3 uStarRot; uniform float uTime, uStars, uFogDen, uFogHeight, uPano; uniform vec2 uRes; uniform vec4 uMoon;
    ${GLSL_PANO} ${GLSL_CLOUDMAP}
    void main(){ vec3 d = uStarRot * aDir; vP = position.xy; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vec3(0.0); if (d.y < 0.0 || uStars <= 0.0) return;
      float air = 1.0 / (d.y + 0.05), id = float(gl_InstanceID), tw = 1.0 + 0.30 * min(air * 0.16, 1.0) * (sin(uTime * (3.0 + mod(id, 5.0)) + id * 1.7) + 0.6 * sin(uTime * 7.3 + id * 4.1));
      float b = aCol.a * uStars * tw * exp(-uFogDen * uFogHeight * 1.4 / max(d.y, 0.02) - 0.10 * air); b *= cloudMap(d).a; b *= 1.0 - 0.8 * smoothstep(0.93, 1.0, dot(d, uMoon.xyz)) * uMoon.w;
      if (b < 0.0004) return;
      float px = uRes.y / 1080.0; float s = clamp((0.72 + 1.75 * pow(b, 0.36)) * max(px, 0.5), 0.8, 4.2); vC = mix(vec3(0.85, 0.92, 1.0), aCol.rgb, 0.85) * min(pow(b, 0.43) * 3.7, 9.0);
      if (uPano > 0.0) { gl_Position = vec4(panoUv(d) * 2.0 - 1.0 + position.xy * vec2(1.0 / max(sqrt(1.0 - d.y * d.y), 0.05), 2.0) * uPano, 0.0, 1.0); vC *= 0.8; return; }
      vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0); if (c.w <= 0.0) return; c.xy += position.xy * s * 2.0 / uRes * c.w; c.z = c.w; gl_Position = c; }`,
    fragmentShader: `varying vec2 vP; varying vec3 vC; void main(){ float r = dot(vP, vP); if (r > 1.0) discard; float g = exp(-r * 3.2); gl_FragColor = vec4(vC * g, 1.0); }`,
  });
}

const N3 = /* glsl */ `
float hs(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hs(i), hs(i + vec3(1,0,0)), f.x), mix(hs(i + vec3(0,1,0)), hs(i + vec3(1,1,0)), f.x), f.y), mix(mix(hs(i + vec3(0,0,1)), hs(i + vec3(1,0,1)), f.x), mix(hs(i + vec3(0,1,1)), hs(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p, int n){ float a = 0.5, s = 0.0; for (int i = 0; i < 8; i++) { if (i >= n) break; s += a * vn(p); p = p * 2.03 + 11.7; a *= 0.52; } return s; }
float rg(vec3 p, int n){ float a = 0.5, s = 0.0; for (int i = 0; i < 8; i++) { if (i >= n) break; s += a * (1.0 - abs(2.0 * vn(p) - 1.0)); p = p * 2.07 + 5.3; a *= 0.5; } return s; }`;
/** 银河带：u 银经、v 银纬 ±45°。暗尘带用带扭曲的脊状噪声遮挡，边缘被尘埃染红 */
const FS_GAL = `varying vec2 vUv; ${N3}
void main(){ float l = (vUv.x - 0.5) * 6.2831853, b = (vUv.y - 0.5) * 1.5707963; vec3 p = vec3(cos(l) * cos(b), sin(b), sin(l) * cos(b)); float bd = b / 0.01745329, ld = abs(l) / 0.01745329;
  float bulge = exp(-pow(ld / 26.0, 2.0)), w = 4.0 + 5.0 * bulge + 2.6 * fb(p * 3.0, 3); float warp = (fb(p * 4.0 + 7.0, 4) - 0.5) * 9.0; float x = (bd + warp * 0.5) / w;
  float disk = exp(-abs(x) * 1.15 - x * x * 0.35), core = exp(-pow(length(vec2(ld * 0.50, bd)) / 6.6, 1.3));
  float arms = 0.42 + 0.75 * exp(-pow(ld / 58.0, 2.0)) + 0.32 * exp(-pow((l / 0.01745329 - 80.0) / 20.0, 2.0)) + 0.2 * exp(-pow((l / 0.01745329 + 75.0) / 18.0, 2.0));
  float cl = fb(p * 9.0, 6), glow = disk * arms * (0.35 + 1.5 * cl * cl * 1.7) + core * 1.35;
  vec3 q = p * 6.0 + vec3(fb(p * 5.0, 5), fb(p * 5.0 + 3.1, 5), fb(p * 5.0 + 9.4, 5)) * 1.9; float lane = rg(q, 7), fine = rg(p * 21.0 + 2.0 * fb(p * 14.0, 4), 5);
  // 主暗带沿银道偏一侧劈开银心，再分出几条斜枝
  float mid = exp(-pow((bd + warp * 0.55 - 0.8 - 1.6 * sin(l * 2.3)) / (1.5 + 1.3 * bulge), 2.0)), wide = exp(-pow(bd / (5.5 + 4.5 * bulge), 2.0));
  float dust = clamp(mid * (0.55 + 1.5 * smoothstep(0.40, 0.75, lane)) + wide * smoothstep(0.50, 0.80, lane) * 1.5 + wide * 0.5 * smoothstep(0.55, 0.85, fine), 0.0, 3.2) * (0.35 + 0.65 * exp(-pow(ld / 95.0, 2.0)));
  vec3 base = mix(vec3(0.62, 0.74, 1.0), vec3(1.0, 0.80, 0.56), clamp(core * 1.1 + bulge * 0.42, 0.0, 1.0)), tr = exp(-dust * vec3(1.05, 1.45, 1.95));
  vec3 c = base * glow * tr; float neb = pow(clamp(fb(p * 17.0 + 4.0, 5) * 1.9 - 0.95, 0.0, 1.0), 2.0) * exp(-pow((bd + 1.0) / 4.0, 2.0)); c += vec3(1.0, 0.28, 0.42) * neb * 0.8 * arms;
  // 未分辨的星点颗粒：亮处才密，离近看是砂而不是雾
  vec3 g = floor(p * 720.0); float s = hs(g), s2 = hs(floor(p * 1300.0) + 9.0); c += (vec3(1.0, 0.95, 0.88) * pow(s, 60.0) * 0.6 + vec3(0.9, 0.95, 1.0) * pow(s2, 40.0) * 0.35) * glow * (0.35 + 0.65 * tr.g);
  c *= 1.0 - smoothstep(28.0, 45.0, abs(bd)); gl_FragColor = vec4(sqrt(clamp(c * 0.42, 0.0, 1.0)), 1.0); }`;
/** 月面：正对地球那一侧的正射投影。月海 + 撞击坑 + 辐射纹 */
const FS_MOON = `varying vec2 vUv; ${N3}
void crater(vec3 p, float f, float amt, inout float h, inout float a){ vec3 i = floor(p * f), x = p * f - i; for (int k = 0; k < 27; k++) { vec3 o = vec3(mod(float(k), 3.0), mod(floor(float(k) / 3.0), 3.0), floor(float(k) / 9.0)) - 1.0; vec3 c = o + vec3(hs(i + o), hs(i + o + 3.7), hs(i + o + 8.1)) - x; float r = 0.16 + 0.30 * pow(hs(i + o + 5.0), 3.0), d = length(c) / r; h += amt * r * (smoothstep(0.75, 1.0, d) - 1.0 + 0.55 * exp(-pow((d - 1.0) * 4.0, 2.0))) * step(d, 2.0); a += amt * 0.28 * exp(-d * d * 1.2) * step(0.8, hs(i + o + 1.3)); } }
void main(){ vec2 q = (vUv - 0.5) * 2.04; float r2 = min(dot(q, q), 0.999); vec3 n = vec3(q, sqrt(1.0 - r2)); float h = 0.0, a = 0.0; crater(n, 3.0, 0.5, h, a); crater(n, 7.0, 0.6, h, a); crater(n, 16.0, 0.6, h, a);
  float m = smoothstep(0.44, 0.60, fb(n * 1.7 + vec3(3.3, 1.2, 0.0), 5) + 0.10 * n.y - 0.10 * n.x); float al = mix(0.98, 0.52, m) + a * (1.0 - 0.5 * m) + (fb(n * 14.0, 4) - 0.5) * 0.2;
  vec3 t1 = n - vec3(0.12, -0.72, 0.68); float ang = atan(t1.y, t1.x); al += 0.20 * exp(-dot(t1, t1) * 2.2) * smoothstep(0.55, 0.9, vn(vec3(ang * 5.0, 1.0, 2.0))); gl_FragColor = vec4(vec3(al), h * 0.5 + 0.5); }`;

export function bakeNight(r: THREE.WebGLRenderer, quad: FullScreenQuad, low: boolean) {
  const mk = (w: number, h: number, fs: string, wrap: boolean) => {
    const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, wrapS: wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, colorSpace: THREE.NoColorSpace });
    rt.texture.anisotropy = 4; const m = new THREE.ShaderMaterial({ vertexShader: VS_QUAD, fragmentShader: fs, depthTest: false, depthWrite: false, blending: THREE.NoBlending }), old = r.getRenderTarget(); quad.material = m; r.setRenderTarget(rt); quad.render(r); r.setRenderTarget(old); m.dispose(); return rt;
  };
  const galaxy = mk(low ? 1024 : 2048, low ? 256 : 512, FS_GAL, true), moon = mk(256, 256, FS_MOON, false);
  return { galaxy, moon, dispose() { galaxy.dispose(); moon.dispose(); } };
}
