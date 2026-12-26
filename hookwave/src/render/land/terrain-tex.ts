// 平铺材质图集：启动时在 GPU 上烘焙一次。每层 RG = 法线斜率，B = 明暗斑驳，A = 高度（凹处小）。
// 颜色不进图集，由材质里的调色板决定；一次采样同时拿到法线、色差与高度，省移动端的纹理读取。
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** 图层编号，材质着色器按此取用 */
export const TEX = { rock: 0, lime: 1, sand: 2, grass: 3, gravel: 4, lava: 5, ice: 6, coral: 7 } as const;
const LAYERS = 8;
const FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform float uL, uPx;
vec2 h2(vec2 p) { vec3 a = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
float h1(vec2 p) { vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
// 周期梯度噪声：per 为整数周期，保证四方连续
float gn(vec2 p, vec2 per) { vec2 i = floor(p), f = p - i, u = f*f*f*(f*(f*6.0-15.0)+10.0);
  vec2 a = h2(mod(i, per) + 7.0) * 2.0 - 1.0, b = h2(mod(i + vec2(1,0), per) + 7.0) * 2.0 - 1.0, c = h2(mod(i + vec2(0,1), per) + 7.0) * 2.0 - 1.0, d = h2(mod(i + 1.0, per) + 7.0) * 2.0 - 1.0;
  return mix(mix(dot(a, f), dot(b, f - vec2(1,0)), u.x), mix(dot(c, f - vec2(0,1)), dot(d, f - 1.0), u.x), u.y) * 1.3; }
float fb(vec2 p, vec2 per, int o) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { if (i >= o) break; s += a * gn(p, per); p = p * 2.0 + vec2(3.0, 5.0); per *= 2.0; a *= 0.5; } return s; }
// 沃罗诺伊：x 最近距离，y 到边界的距离，z 单元随机数
vec3 vo(vec2 p, vec2 per, float j) { vec2 n = floor(p), f = p - n; float d = 9.0, e = 9.0, id = 0.0; vec2 mr = vec2(0.0), mg = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = h2(mod(n + g, per) + 31.0); vec2 r = g + mix(vec2(0.5), o, j) - f; float q = dot(r, r); if (q < d) { d = q; mr = r; mg = g; id = o.x * 0.7 + o.y * 0.3; } }
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = mg + vec2(x, y), o = h2(mod(n + g, per) + 31.0); vec2 r = g + mix(vec2(0.5), o, j) - f; vec2 k = r - mr; if (dot(k, k) > 1e-4) e = min(e, dot(0.5 * (mr + r), normalize(k))); }
  return vec3(sqrt(d), e, id); }
float rid(float n) { return 1.0 - abs(n); }
// 返回 (高度 0..1, 明暗 0..1)
vec2 S(vec2 u) {
  if (uL < 0.5) { // 围岩：斜裂的块面，块块高低不一
    vec2 w = u + 0.05 * vec2(fb(u * 4.0, vec2(4), 3), fb(u * 4.0 + 9.0, vec2(4), 3)); vec3 a = vo(w * vec2(4, 6), vec2(4, 6), 0.95), b = vo(w * vec2(11, 15) + 0.4, vec2(11, 15), 0.95);
    float cr = smoothstep(0.0, 0.07, a.y), cs = smoothstep(0.0, 0.11, b.y), n = fb(u * 8.0, vec2(8), 5), g = fb(u * 40.0, vec2(40), 3);
    float h = 0.42 * a.z + 0.16 * b.z + 0.22 * cr + 0.08 * cs + 0.34 * n + 0.10 * g; return vec2(h * 0.95 + 0.04, 0.5 + 0.55 * n + 0.22 * (a.z - 0.5) + 0.12 * (b.z - 0.5) + 0.2 * g - 0.3 * (1.0 - cr) - 0.12 * (1.0 - cs)); }
  if (uL < 1.5) { // 石灰岩：雨水溶出的竖沟、蜂窝孔
    float wv = fb(u * vec2(3, 2), vec2(3, 2), 3) * 0.12, a = rid(gn(vec2((u.x + wv) * 14.0, u.y * 2.0), vec2(14, 2)) * 1.7), b = rid(gn(vec2((u.x + wv) * 34.0, u.y * 4.0) + 3.0, vec2(34, 4)) * 1.7), n = fb(u * 6.0, vec2(6), 5); vec3 p = vo(u * vec2(16, 13) + n, vec2(16, 13), 1.0);
    float pit = (1.0 - smoothstep(0.06, 0.34, p.x)) * step(0.62, p.z), h = 0.34 * a + 0.16 * b + 0.42 * (n + 0.5) - 0.34 * pit; float st = gn(vec2(u.x * 22.0 + wv * 40.0, u.y * 1.0), vec2(22, 1)); return vec2(h, 0.55 + 0.45 * n + 0.34 * st - 0.35 * pit - 0.18 * (1.0 - a)); }
  if (uL < 2.5) { // 沙：风水成的细波纹，波峰分叉
    float w = fb(u * 3.0, vec2(3), 4), q = (u.x * 9.0 + u.y * 3.0 + w * 3.4), r = pow(0.5 + 0.5 * sin(q * 6.2831853), 1.35), am = 0.35 + 0.65 * smoothstep(-0.25, 0.3, gn(u * 4.0 + 2.0, vec2(4))), g = h1(floor(u * 512.0)); return vec2(0.2 + 0.5 * r * am + 0.05 * w + 0.045 * g, 0.5 + 0.35 * w + 0.10 * (r - 0.5) * am + 0.18 * (g - 0.5)); }
  if (uL < 3.5) { // 草与树冠：近看草簇，拉远当树冠
    vec2 w = u + 0.03 * vec2(gn(u * 9.0, vec2(9)), gn(u * 9.0 + 4.0, vec2(9))); vec3 a = vo(w * 7.0, vec2(7), 1.0), b = vo(w * 17.0 + 0.3, vec2(17), 1.0), c = vo(w * 41.0, vec2(41), 1.0); float n = fb(u * 5.0, vec2(5), 5), bl = gn(u * vec2(90, 60), vec2(90, 60));
    float h = 0.42 * (1.0 - a.x * a.x) * (0.6 + 0.6 * a.z) + 0.26 * (1.0 - b.x) * (0.5 + 0.7 * b.z) + 0.14 * (1.0 - c.x) + 0.18 * n + 0.05 * bl; return vec2(h, 0.36 + 0.30 * h + 0.34 * (a.z - 0.5) + 0.22 * (b.z - 0.5) + 0.35 * n + 0.10 * bl); }
  if (uL < 4.5) { // 砾：大小混杂的圆石嵌在土里
    vec3 a = vo(u * 9.0, vec2(9), 1.0), b = vo(u * 24.0 + 0.7, vec2(24), 1.0); float n = fb(u * 6.0, vec2(6), 5), k = step(0.45, a.z), pa = k * sqrt(max(0.0, 1.0 - pow(a.x / 0.46, 2.0))), pb = sqrt(max(0.0, 1.0 - pow(b.x / 0.5, 2.0))) * step(0.3, b.z);
    float h = max(0.62 * pa, 0.34 * pb) + 0.3 * (n + 0.4); return vec2(h, 0.46 + 0.4 * n + (pa > 0.05 ? 0.34 * (a.z - 0.55) : 0.26 * (b.z - 0.5)) + 0.12 * pb); }
  if (uL < 5.5) { // 熔岩：绳状褶皱与冷缩裂隙
    vec2 w = u + 0.10 * vec2(fb(u * 3.0, vec2(3), 4), fb(u * 3.0 + 6.0, vec2(3), 4)); vec3 a = vo(w * 5.0, vec2(5), 1.0); float n = fb(u * 7.0, vec2(7), 5), rp = 0.5 + 0.5 * sin((w.y * 16.0 + 5.0 * gn(u * 4.0, vec2(4)) + a.z * 6.0) * 6.2831853), cr = smoothstep(0.0, 0.055, a.y);
    float cl = rid(gn(u * 26.0, vec2(26)) * 1.6); float h = 0.30 * a.z + 0.34 * cr + 0.14 * rp * cr + 0.12 * cl + 0.2 * n; return vec2(h, 0.45 + 0.5 * n + 0.25 * (a.z - 0.5) + 0.14 * (rp - 0.5)); }
  if (uL < 6.5) { // 冰雪：风蚀雪脊，偶有裂纹
    float w = fb(u * 3.0, vec2(3), 4), q = gn(vec2(u.x * 5.0 + w * 2.0, u.y * 13.0 + w * 3.0), vec2(5, 13)), s = smoothstep(-0.4, 0.55, q) - 0.4 * smoothstep(0.3, 0.7, q); vec3 a = vo(u * 4.0 + w * 0.5, vec2(4), 1.0); float g = h1(floor(u * 512.0)); return vec2(0.28 + 0.34 * s + 0.3 * w + 0.03 * g, 0.5 + 0.4 * w + 0.12 * (s - 0.5) - 0.3 * (1.0 - smoothstep(0.0, 0.025, a.y)) + 0.05 * g); }
  // 珊瑚礁面：脑纹、鹿角丛、碎屑
  vec2 w = u + 0.04 * vec2(gn(u * 6.0, vec2(6)), gn(u * 6.0 + 4.0, vec2(6))); vec3 a = vo(w * 6.0, vec2(6), 1.0), b = vo(w * 26.0, vec2(26), 1.0); float n = fb(u * 5.0, vec2(5), 5), br = smoothstep(0.0, 0.42, abs(gn(w * 24.0 + 1.5 * n, vec2(24)))); // 脑纹走噪声的零线：迷宫一样弯绕，不能是同心圆
 
  float dome = sqrt(max(0.0, 1.0 - pow(a.x / 0.72, 2.0))), k = step(0.5, a.z); float h = 0.55 * dome * (0.5 + 0.5 * a.z) + mix(0.14 * (1.0 - b.x), 0.10 * br, k) + 0.24 * (n + 0.3); return vec2(h, a.z * 0.7 + 0.15 + 0.3 * n + 0.1 * (mix(1.0 - b.x, br, k) - 0.5));
}
void main() {
  vec2 c = S(vUv); float e = uPx, r = S(fract(vUv + vec2(e, 0.0))).x, u = S(fract(vUv + vec2(0.0, e))).x, l = S(fract(vUv - vec2(e, 0.0))).x, d = S(fract(vUv - vec2(0.0, e))).x;
  vec2 g = vec2(l - r, d - u) / (2.0 * e) * 0.055; g /= sqrt(1.0 + dot(g, g) * 0.6); gl_FragColor = vec4(clamp(g * 0.5 + 0.5, 0.0, 1.0), clamp(c.y, 0.0, 1.0), clamp(c.x, 0.0, 1.0));
}`;
let cache: { r: THREE.WebGLRenderer; n: number; rt: THREE.WebGLArrayRenderTarget; ref: number } | null = null;
export function acquireMats(r: THREE.WebGLRenderer, n: number): THREE.Texture {
  if (cache && cache.r === r && cache.n === n) { cache.ref++; return cache.rt.texture; }
  const rt = new THREE.WebGLArrayRenderTarget(n, n, LAYERS, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(4, r.capabilities.getMaxAnisotropy()), colorSpace: THREE.NoColorSpace });
  const m = new THREE.ShaderMaterial({ uniforms: { uL: { value: 0 }, uPx: { value: 1 / n } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG, depthTest: false, depthWrite: false }), q = new FullScreenQuad(m), old = r.getRenderTarget();
  for (let i = 0; i < LAYERS; i++) { m.uniforms.uL!.value = i; rt.texture.mipmapsAutoUpdate = i === LAYERS - 1; r.setRenderTarget(rt, i); q.render(r); }
  r.setRenderTarget(old); m.dispose(); q.dispose(); cache = { r, n, rt, ref: 1 }; return rt.texture;
}
export function releaseMats() { if (cache && --cache.ref <= 0) { cache.rt.dispose(); cache = null; } }
