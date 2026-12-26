// 体积云。不在屏幕空间里做，而是把整个天穹的云画进一张方位×仰角的贴图，分成小块每帧画一点，画完一整张再与上一张交叉淡化。
// 与屏幕空间重投影相比：镜头怎么转都不会拖影；每像素能走更多步；水面倒影与环境贴图可直接复用；弱机也只是把一圈分得更慢。
import * as THREE from 'three';
import type { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { VS_QUAD } from '../post/final';
import { GLSL_PANO, GLSL_SKYLUT } from './model';
import type { Quality } from '../shared';

const NOISE = /* glsl */ `
uvec3 h3(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(vec3 p, float per){ uvec3 u = h3(uvec3(ivec3(mod(p, per)) + 64)); return vec3(u & 0xffffu) / 65535.0; }
float worley(vec3 p, float per){ p *= per; vec3 i = floor(p), f = p - i; float d = 9.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), r = o + rnd(i + o, per) - f; d = min(d, dot(r, r)); } return 1.0 - clamp(sqrt(d), 0.0, 1.0); }
float grad(vec3 i, vec3 f, vec3 o, float per){ vec3 g = rnd(i + o, per) * 2.0 - 1.0; return dot(normalize(g + 1e-4), f - o); }
float perlin(vec3 p, float per){ p *= per; vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(grad(i, f, vec3(0,0,0), per), grad(i, f, vec3(1,0,0), per), u.x), mix(grad(i, f, vec3(0,1,0), per), grad(i, f, vec3(1,1,0), per), u.x), u.y),
             mix(mix(grad(i, f, vec3(0,0,1), per), grad(i, f, vec3(1,0,1), per), u.x), mix(grad(i, f, vec3(0,1,1), per), grad(i, f, vec3(1,1,1), per), u.x), u.y), u.z); }
float pfbm(vec3 p, float per, int n){ float a = 0.5, s = 0.0; for (int i = 0; i < 7; i++) { if (i >= n) break; s += a * perlin(p, per); a *= 0.5; per *= 2.0; } return s; }
float remap(float x, float a, float b, float c, float d){ return c + (clamp(x, min(a, b), max(a, b)) - a) / (b - a) * (d - c); }`;
/** R 柏林-沃利主体，G 沃利细节 */
const FS_N3 = `varying vec2 vUv; uniform float z; ${NOISE}
void main(){ vec3 p = vec3(vUv, z); float w = worley(p, 4.0) * 0.625 + worley(p, 8.0) * 0.25 + worley(p, 16.0) * 0.125, pf = clamp(pfbm(p, 4.0, 5) * 1.1 + 0.5, 0.0, 1.0);
  float d = worley(p, 5.0) * 0.58 + worley(p, 10.0) * 0.28 + worley(p, 20.0) * 0.14; gl_FragColor = vec4(clamp(remap(pf, 0.0, 1.0, w, 1.0), 0.0, 1.0), d, w, 1.0); }`;
/** R 云团分布，G 大尺度疏密，B 卷云丝缕，A 通用分形 */
const FS_N2 = `varying vec2 vUv; ${NOISE}
void main(){ vec3 p = vec3(vUv, 0.37); float a = pfbm(p, 6.0, 4) + 0.5, w = worley(p, 7.0) * 0.6 + worley(p, 14.0) * 0.4;
  float big = pfbm(p + vec3(0.0, 0.0, 0.31), 2.0, 3) * 1.3 + 0.5; vec3 q = vec3(vUv.x + 0.035 * pfbm(p, 3.0, 4), vUv.y + 0.05 * pfbm(p + 0.21, 2.0, 4), 0.7);
  float s = 0.0, am = 0.5, f = 1.0; for (int i = 0; i < 5; i++) { vec3 r = vec3(q.x * 1.0, q.y, 0.13 * float(i)); float pr = 3.0 * f; s += am * (1.0 - abs(2.0 * perlin(vec3(r.x, r.y * 4.0 - floor(r.y * 4.0), r.z), pr))); am *= 0.5; f *= 2.0; }
  gl_FragColor = vec4(clamp(remap(a, 0.18, 0.86, 0.0, 1.0) * 0.6 + w * 0.42, 0.0, 1.0), clamp(big, 0.0, 1.0), clamp(s * 1.25 - 0.32, 0.0, 1.0), clamp(pfbm(p + 0.5, 5.0, 6) * 1.2 + 0.5, 0.0, 1.0)); }`;

/** 云的形体参数，由 index 依天气插值 */
export interface CloudShape { cover: number; storm: number; base: number; thick: number; density: number; cirrus: number; /** 高层云幕 */ over: number }
export const GLSL_CLOUDMAP = /* glsl */ `
uniform sampler2D uCloudA, uCloudB, tW; uniform vec4 uCloudOff; uniform vec3 uCloudK; // 偏移 A.xz B.xz；淡化系数、云底高、开关
vec4 cloudMap(vec3 d) { // 预乘颜色 + 透射率
  if (d.y <= 0.0 || uCloudK.z <= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
  float s = uCloudK.y / max(d.y, 0.03); vec3 a = normalize(d * s + vec3(uCloudOff.x, 0.0, uCloudOff.y)), b = normalize(d * s + vec3(uCloudOff.z, 0.0, uCloudOff.w));
  // 用高频噪声把取样点推开一个多像素：贴图放大后的软边变成絮状碎边，不必真加分辨率
  vec2 ua = panoUv(a), ub = panoUv(b); ua += (textureLod(tW, ua * vec2(11.0, 3.0), 0.0).ba - 0.5) * vec2(0.0022, 0.0070); ub += (textureLod(tW, ub * vec2(11.0, 3.0), 0.0).ba - 0.5) * vec2(0.0022, 0.0070);
  return mix(textureLod(uCloudA, ua, 0.0), textureLod(uCloudB, ub, 0.0), uCloudK.x); }`;

const FS_CLOUD = /* glsl */ `varying vec2 vUv; precision highp sampler3D;
uniform sampler3D tN; uniform sampler2D tW; uniform vec3 uL, uLC, uCC, uAT, uAB, uTintC; uniform vec4 uShape, uShape2; uniform vec2 uOff; uniform vec4 uHaze; uniform float uSeed;
${GLSL_PANO} ${GLSL_SKYLUT}
const float R = 900000.0; // 缩小的地球半径：云层在二十多公里外就落到海平面，天边才有层层叠叠
#define COVER uShape.x
#define STORM uShape.y
#define BASE uShape.z
#define THICK uShape.w
float remap(float x, float a, float b, float c, float d){ return c + (x - a) / (b - a) * (d - c); }
float shell(vec3 d, float h) { float b = R * d.y; return -b + sqrt(b * b + 2.0 * R * h + h * h); }
// x 密度 y 层内高度
float weather(vec2 p, out float tall) { vec4 w = textureLod(tW, p / 17000.0, 0.0), v = textureLod(tW, p.yx / 43000.0 + 0.31, 0.0);
  float c = (w.r * 0.72 + v.g * 0.40 - 0.544) * 2.6 + 0.5; c = clamp((c - (1.0 - COVER)) / mix(0.30, 0.80, COVER), 0.0, 1.0); c = mix(c, max(c, 0.72 + 0.28 * w.r), STORM); tall = mix(0.35 + 0.65 * c * (0.55 + 0.45 * w.a), 0.9, STORM); return c; }
float stormRoll(vec2 p) { vec3 q = vec3(p / 4300.0, 0.4 + uSeed * 0.02); return STORM * ((textureLod(tN, q, 0.0).r - 0.70) * 1.5 + (textureLod(tN, q * vec3(2.7, 2.7, 1.0) + 0.37, 0.0).g - 0.45) * 0.45) * 620.0; }
float dens(vec3 p, float alt, float lod, bool fine) {
  float tall, c = weather(p.xz, tall); if (c <= 0.0) return -1.0;
  // 风暴云底不平：翻卷的云瘤往下坠
  float roll = STORM > 0.0 ? stormRoll(p.xz) : 0.0;
  float h = (alt - BASE + roll) / (THICK * tall); if (h <= 0.0 || h >= 1.0) return -1.0;
  float prof = smoothstep(0.0, mix(0.10, 0.2, STORM), h) * (1.0 - smoothstep(0.25, 1.0, h) * 0.85) * smoothstep(1.0, 0.82, h) ;
  vec3 q = p / vec3(4700.0, 3500.0, 4700.0); vec2 n = textureLod(tN, q + vec3(0.0, uSeed * 0.004, 0.0), lod).rg; float b = (n.r - 0.50) * 2.65;
  float th = 1.0 - c * prof; if (!fine) return b - th + 0.16; // 探路时把云胀大一圈，薄边才不会时中时漏、碎成点
  float d = clamp(remap(b, th, 1.0, 0.0, 1.0), 0.0, 1.0); if (d <= 0.0) return 0.0;
  { vec2 m = textureLod(tN, p / 1700.0 + vec3(0.0, -uSeed * 0.02, 0.0), lod).gb; float e = (m.x * 0.62 + m.y * 0.38 - 0.18) * 1.6; e = mix(1.0 - e, e, clamp(h * 5.0, 0.0, 1.0)); e = 1.0 - e; d = clamp(remap(d, e * mix(0.62, 0.40, STORM) * (1.0 - d * 0.6), 1.0, 0.0, 1.0), 0.0, 1.0); d = min(d * 1.7, 1.0); }
  return d * uShape2.x * (0.5 + 0.8 * h);
}
float hg(float c, float g){ float q = 1.0 + g * g - 2.0 * g * c; return 0.0795775 * (1.0 - g * g) / (q * sqrt(q)); }
void main() {
  vec3 d = panoDir(vUv); float roll = STORM * 340.0, t0 = shell(d, max(120.0, BASE - roll)), t1 = shell(d, BASE + THICK), span = t1 - t0;
  vec3 col = vec3(0.0); float T = 1.0, dist = 0.0, wd = 0.0, cs = dot(d, uL), jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + floor(uSeed * 100.0) * 5.588, vec2(0.06711056, 0.00583715))));
  vec3 bg = skyLut(d);
  if (t0 < 60000.0 && COVER > 0.02) {
    t1 = min(t1, t0 + mix(16000.0, 5200.0, smoothstep(0.02, 0.35, d.y))); float fs = max(30.0, t0 * 0.0062) * STEPK, big = fs * 4.0, t = t0 + fs * jit, lod = clamp(log2(t0 / 9000.0) + LODB, 0.0, 4.0); bool inside = false; int gap = 0;
    // 三级衰减的相函数近似多次散射：越厚越靠后几级撑亮度，云心不会发黑
    float p0 = mix(hg(cs, 0.75), hg(cs, -0.18), 0.42) + 0.6 * hg(cs, 0.93) * 0.35, p1 = mix(hg(cs, 0.42), hg(cs, -0.1), 0.45), p2 = 0.0795775;
    for (int i = 0; i < STEPS; i++) { // 空处大步探路，碰到云退回一步再细走：步数都花在云上
      if (t > t1) break; vec3 p = d * t; float alt = length(vec3(p.x, p.y + R, p.z)) - R; vec3 w = p + vec3(uOff.x, 0.0, uOff.y); float ds = fs * (1.0 + (1.0 - T) * 1.2);
      float s = dens(vec3(w.x, alt, w.z), alt, lod, inside);
      if (!inside) { if (s > 0.0) { inside = true; gap = 0; t = max(t0 + fs * jit, t - big + fs); } else t += big; continue; }
      if (s <= 0.001) { if (++gap > 5) inside = false; } else gap = 0;
      if (s > 0.001) {
        float od = 0.0, ls = 42.0, lt = 0.0; for (int j = 0; j < LSTEPS; j++) { vec3 lp = vec3(w.x, alt, w.z) + uL * (lt + ls * 0.5); od += max(dens(lp, lp.y, lod + 0.5 + float(j) * 0.5, true), 0.0) * ls; lt += ls; ls *= 2.1; }
        float ex = s * 0.050, h = clamp((alt - BASE) / THICK, 0.0, 1.0); od *= 0.050;
        float pw = 1.0 - 0.72 * exp(-od * 1.6 - s * 1.2); // 粉糖效应：迎光面边缘略暗，层次才出得来
        vec3 L = uLC * (exp(-od) * p0 * mix(pw, 1.0, clamp(cs * 0.5 + 0.5, 0.0, 1.0)) + exp(-od * 0.32) * p1 * 0.62 + exp(-od * 0.09) * p2 * 0.42) * 4.2;
        vec3 A = mix(uAB, uAT, pow(h, 0.6)) * (0.35 + 0.65 * exp(-s * 1.4 * (1.0 - h))); if (STORM > 0.0) A *= mix(1.0, mix(0.42, 1.9, smoothstep(-260.0, 240.0, alt - BASE)), STORM); L += A;
        float st = exp(-ex * ds), a = T * (1.0 - st); col += L * uTintC * a; dist += t * a; wd += a; T *= st; if (T < 0.012) { T = 0.0; break; }
      }
      t += ds;
    }
    float far = smoothstep(26000.0, 60000.0, t0); col *= 1.0 - far; T = mix(T, 1.0, far);
    if (wd > 0.0) { dist /= wd; float f = 1.0 - exp(-max(dist - 1500.0, 0.0) * uHaze.x); vec3 hz = mix(bg, uHaze.yzw, 0.25); col = mix(col, hz * (1.0 - T), f); }
  }
  if (uShape2.z > 0.0 && T > 0.0) { float a = uShape2.z * (1.0 - smoothstep(26000.0, 60000.0, t0) * 0.5); vec3 g = mix(uAB, uAT, 0.45) * (0.75 + 0.5 * textureLod(tW, d.xz / (d.y + 0.25) * 0.35, 2.0).a) * uTintC; col += g * T * a; T *= 1.0 - a; } // 阴天云上还有一层高层云，云缝里不许露蓝
  if (uShape2.y > 0.01 && T > 0.02) { // 卷云：高空薄冰晶，被风拉成丝
    float tc = shell(d, 8200.0), f = exp(-tc / 50000.0); vec2 p = d.xz * tc + uOff * 0.7, q = vec2(p.x * 0.82 + p.y * 0.57, p.y * 0.82 - p.x * 0.57);
    vec4 n = textureLod(tW, q / vec2(64000.0, 38000.0), clamp(log2(tc / 24000.0), 0.0, 5.0)), m = textureLod(tW, q / vec2(140000.0, 90000.0) + 0.4, 0.0);
    vec4 k = textureLod(tW, q / vec2(17000.0, 13000.0) + n.rg * 0.12, clamp(log2(tc / 9000.0), 0.0, 6.0)); float c = clamp((n.b - 0.42) * 1.9 + (n.a - 0.5) * 1.2, 0.0, 1.0) * (0.45 + 0.9 * k.a) * smoothstep(0.66 - uShape2.y * 0.30, 0.86 - uShape2.y * 0.20, m.g * 0.62 + m.a * 0.42) * f; c = 1.0 - exp(-c * 1.25 * uShape2.y);
    vec3 cc = uCC * (hg(cs, 0.7) * 1.5 + 0.10) * 1.5 + uAT * 0.75; col += cc * c * T; T *= 1.0 - c * 0.8;
  }
  gl_FragColor = vec4(col, T);
}`;

export interface CloudLight { dir: THREE.Vector3; low: THREE.Vector3; high: THREE.Vector3; ambTop: THREE.Vector3; ambBot: THREE.Vector3; tint: THREE.Vector3; hazeCol: THREE.Vector3; haze: number }
/** 宽 高 主步数 光步数 分几块画完 步长倍率 */
const TIER = { low: [1024, 256, 64, 3, 80, 1.7], mid: [2048, 512, 128, 4, 96, 1.1], high: [3072, 768, 150, 5, 80, 0.85], ultra: [4096, 1024, 190, 6, 72, 0.65] } as const;

export function createClouds(r: THREE.WebGLRenderer, quad: FullScreenQuad, lut: { uSkyLut: { value: unknown }; uSunAz: { value: unknown } }) {
  let n3: THREE.WebGL3DRenderTarget | null = null, n2: THREE.WebGLRenderTarget | null = null, raw: THREE.WebGLRenderTarget | null = null, rts: THREE.WebGLRenderTarget[] = [], tier: readonly number[] = TIER.mid, tile = 0, seq = 0, ver = '';
  const offs = [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()], wind = new THREE.Vector2();
  const u = { tN: { value: null as THREE.Texture | null }, tW: { value: null as THREE.Texture | null }, uL: { value: new THREE.Vector3(0, 1, 0) }, uLC: { value: new THREE.Vector3() }, uCC: { value: new THREE.Vector3() }, uAT: { value: new THREE.Vector3() }, uAB: { value: new THREE.Vector3() }, uTintC: { value: new THREE.Vector3(1, 1, 1) }, uShape: { value: new THREE.Vector4() }, uShape2: { value: new THREE.Vector4() }, uOff: { value: new THREE.Vector2() }, uHaze: { value: new THREE.Vector4() }, uSeed: { value: 0 }, ...lut };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS_QUAD, fragmentShader: FS_CLOUD, depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { STEPS: 48, LSTEPS: 4, LODB: '0.0', STEPK: '1.0' } });
  const out = { uCloudA: { value: null as THREE.Texture | null }, uCloudB: { value: null as THREE.Texture | null }, uCloudOff: { value: new THREE.Vector4() }, uCloudK: { value: new THREE.Vector3(1, 1200, 0) } };
  function noise(size: number) {
    n3?.dispose(); n2?.dispose();
    n3 = new THREE.WebGL3DRenderTarget(size, size, size, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.NoColorSpace });
    n3.texture.wrapS = n3.texture.wrapT = n3.texture.wrapR = THREE.RepeatWrapping;
    const m3 = new THREE.ShaderMaterial({ uniforms: { z: { value: 0 } }, vertexShader: VS_QUAD, fragmentShader: FS_N3, depthTest: false, depthWrite: false }), old = r.getRenderTarget();
    quad.material = m3; for (let i = 0; i < size; i++) { m3.uniforms.z!.value = (i + 0.5) / size; if (i === size - 1) n3.texture.generateMipmaps = true; r.setRenderTarget(n3, i); quad.render(r); }
    n2 = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, colorSpace: THREE.NoColorSpace });
    const m2 = new THREE.ShaderMaterial({ vertexShader: VS_QUAD, fragmentShader: FS_N2, depthTest: false, depthWrite: false }); quad.material = m2; r.setRenderTarget(n2); quad.render(r); r.setRenderTarget(old); m3.dispose(); m2.dispose();
    u.tN.value = n3.texture; u.tW.value = n2.texture;
  }
  function draw(rt: THREE.WebGLRenderTarget, i: number, n: number) {
    const w = rt.width, x0 = Math.floor((i * w) / n), x1 = Math.floor(((i + 1) * w) / n); rt.scissorTest = true; rt.scissor.set(x0, 0, x1 - x0, rt.height);
    const old = r.getRenderTarget(); r.setRenderTarget(rt); quad.material = mat; quad.render(r); r.setRenderTarget(old);
  }
  // 抖动噪声按 3×3 邻域设计，画完整张后过一遍帐篷滤波即可抹平
  const uFil = { a: { value: null as THREE.Texture | null }, uPx: { value: new THREE.Vector2() } }, filter = new THREE.ShaderMaterial({ uniforms: uFil, vertexShader: VS_QUAD, depthTest: false, depthWrite: false, blending: THREE.NoBlending, fragmentShader: 'varying vec2 vUv; uniform sampler2D a; uniform vec2 uPx; void main(){ vec2 p = uPx * 0.5; gl_FragColor = (texture2D(a, vUv + p) + texture2D(a, vUv - p) + texture2D(a, vUv + vec2(p.x, -p.y)) + texture2D(a, vUv + vec2(-p.x, p.y))) * 0.25; }' });
  const resolve = (to: THREE.WebGLRenderTarget) => { const old = r.getRenderTarget(); uFil.a.value = raw!.texture; uFil.uPx.value.set(1 / raw!.width, 1 / raw!.height); r.setRenderTarget(to); quad.material = filter; quad.render(r); r.setRenderTarget(old); };
  const bind = () => { out.uCloudA.value = rts[0]!.texture; out.uCloudB.value = rts[1]!.texture; };
  return {
    out, wind,
    setQuality(q: Quality) {
      const t = TIER[q.level], ns = q.level === 'low' ? 64 : 96; if (ver === q.level) return; ver = q.level; tier = t;
      if (n3?.width !== ns) noise(ns);
      for (const x of rts) x.dispose(); raw?.dispose();
      [raw, ...rts] = [0, 1, 2, 3].map(() => { const x = new THREE.WebGLRenderTarget(t[0], t[1], { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.LinearSRGBColorSpace }); return x; }) as [THREE.WebGLRenderTarget, ...THREE.WebGLRenderTarget[]];
      mat.defines.STEPS = t[2]; mat.defines.LSTEPS = t[3]; mat.defines.STEPK = t[5].toFixed(2); mat.defines.LODB = q.level === 'low' ? '0.6' : '0.0'; mat.needsUpdate = true; tile = 0; seq = 0;
    },
    /** now=true 立刻画满（换海域、读档、时间跳变） */
    update(s: CloudShape, l: CloudLight, dt: number, now: boolean) {
      wind.x += this.speed.x * dt; wind.y += this.speed.y * dt;
      const start = () => { u.uL.value.copy(l.dir); u.uLC.value.copy(l.low); u.uCC.value.copy(l.high); u.uAT.value.copy(l.ambTop); u.uAB.value.copy(l.ambBot); u.uTintC.value.copy(l.tint); u.uShape.value.set(s.cover, s.storm, s.base, s.thick); u.uShape2.value.set(s.density, s.cirrus, s.over, 0); u.uHaze.value.set(l.haze, l.hazeCol.x, l.hazeCol.y, l.hazeCol.z); u.uOff.value.copy(wind); offs[2]!.copy(wind); u.uSeed.value = (seq * tier[4]!) / 60; };
      if (now || seq === 0) { start(); for (let i = 0; i < 12; i++) draw(raw!, i, 12); seq++; resolve(rts[0]!); resolve(rts[1]!); offs[0]!.copy(wind); offs[1]!.copy(wind); tile = 0; bind(); }
      else {
        if (tile === 0) start(); // 整张贴图用同一时刻的光照，否则分块处有接缝
        draw(raw!, tile, tier[4]!); if (++tile >= tier[4]!) { tile = 0; seq++; resolve(rts[2]!); rts.push(rts.shift()!); offs.push(offs.shift()!); bind(); }
      }
      out.uCloudK.value.set(tile / tier[4]!, s.base * 1.15, 1); out.uCloudOff.value.set(wind.x - offs[0]!.x, wind.y - offs[0]!.y, wind.x - offs[1]!.x, wind.y - offs[1]!.y);
    },
    speed: new THREE.Vector2(),
    get noise() { return { n2: n2!, n3: n3! }; }, get noise3() { return n3!.texture; }, get noise2() { return n2!.texture; },
    dispose() { n3?.dispose(); n2?.dispose(); for (const x of rts) x.dispose(); raw?.dispose(); mat.dispose(); filter.dispose(); },
  };
}
export type Clouds = ReturnType<typeof createClouds>;
