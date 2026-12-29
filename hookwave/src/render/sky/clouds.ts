// 体积云。不在屏幕空间里做，而是把整个天穹的云画进一张方位×仰角的贴图，分成小块每帧画一点，画完一整张再与上一张交叉淡化。
// 与屏幕空间重投影相比：镜头怎么转都不会拖影；每像素能走更多步；水面倒影与环境贴图可直接复用；弱机也只是把一圈分得更慢。
import * as THREE from 'three';
import type { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { VS_QUAD } from '../post/final';
import { GLSL_PANO, GLSL_SKYLUT } from './model';
import type { Quality } from '../shared';
import { Rng } from '../../core/rng';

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
/** R 积云丘：每一团云一个圆丘，丘高即云顶高，丘边即云边；G 大尺度疏密，B 卷云丝缕，A 通用分形 */
const FS_N2 = `varying vec2 vUv; ${NOISE}
float mound(vec2 p, float per, float seed, float r0, float r1){ p *= per; vec2 i = floor(p), f = p - i; float s = 0.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 o = vec2(x, y); vec3 r = rnd(vec3(i + o, seed), per); vec2 c = o + 0.12 + 0.76 * r.xy - f; float R = mix(r0, r1, r.z * r.z), e = 1.0 - dot(c, c) / (R * R); if (e > 0.0) { e = sqrt(e) * mix(0.30, 1.0, r.z); float k = max(0.22 - abs(s - e), 0.0) / 0.22; s = max(s, e) + k * k * 0.055; } } return s; }
void main(){ vec3 p = vec3(vUv, 0.37); vec2 wq = vUv + 0.014 * vec2(perlin(p, 11.0), perlin(p + 0.43, 11.0)) + 0.006 * vec2(perlin(p + 0.2, 27.0), perlin(p + 0.7, 27.0));
  float a = mound(wq, 9.0, 2.0, 0.20, 0.72), b = mound(wq, 21.0, 5.0, 0.25, 0.80), c = mound(wq, 40.0, 7.0, 0.3, 0.8); a = max(a + b * 0.30 * smoothstep(0.0, 0.25, a), b * 0.62) + c * 0.10 * smoothstep(0.0, 0.2, a + b);
  float big = pfbm(p + vec3(0.0, 0.0, 0.31), 2.0, 3) * 1.3 + 0.5; vec3 q = vec3(vUv.x + 0.035 * pfbm(p, 3.0, 4), vUv.y + 0.05 * pfbm(p + 0.21, 2.0, 4), 0.7);
  float s = 0.0, am = 0.5, f = 1.0; for (int i = 0; i < 5; i++) { vec3 r = vec3(q.x * 1.0, q.y, 0.13 * float(i)); float pr = 3.0 * f; s += am * (1.0 - abs(2.0 * perlin(vec3(r.x, r.y * 4.0 - floor(r.y * 4.0), r.z), pr))); am *= 0.5; f *= 2.0; }
  gl_FragColor = vec4(clamp(a * 0.72, 0.0, 1.0), clamp(big, 0.0, 1.0), clamp(s * 1.25 - 0.32, 0.0, 1.0), clamp(pfbm(p + 0.5, 5.0, 6) * 1.2 + 0.5, 0.0, 1.0)); }`;

/** 云的形体参数，由 index 依天气插值 */
export interface CloudShape { cover: number; storm: number; base: number; thick: number; density: number; cirrus: number; /** 高层云幕 */ over: number; /** 天边塔云的个头 0..1.4 与砧 0..1 */ tower: number; anvil: number }
export const GLSL_CLOUDMAP = /* glsl */ `
uniform sampler2D uCloudA, uCloudB, tW; uniform vec4 uCloudOff; uniform vec3 uCloudK; // 偏移 A.xz B.xz；淡化系数、云底高、开关
vec4 cloudMap(vec3 d) { // 预乘颜色 + 透射率
  if (d.y <= 0.0 || uCloudK.z <= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
  float s = uCloudK.y / max(d.y, 0.03); vec3 a = normalize(d * s + vec3(uCloudOff.x, 0.0, uCloudOff.y)), b = normalize(d * s + vec3(uCloudOff.z, 0.0, uCloudOff.w));
  // 用高频噪声把取样点推开一个多像素：贴图放大后的软边变成絮状碎边，不必真加分辨率
  vec2 ua = panoUv(a), ub = panoUv(b); ua += (textureLod(tW, ua * vec2(11.0, 3.0), 0.0).ba - 0.5) * vec2(0.0022, 0.0070); ub += (textureLod(tW, ub * vec2(11.0, 3.0), 0.0).ba - 0.5) * vec2(0.0022, 0.0070);
  return mix(textureLod(uCloudA, ua, 0.0), textureLod(uCloudB, ub, 0.0), uCloudK.x); }`;

/** 云的密度场。积云是「平底 + 丘形云顶 + 三维鼓包」：先有离云面多远（米），再用沃利噪声把云面推成菜花，底面几乎不推，所以底是平的 */
const GLSL_DENS = /* glsl */ `precision highp sampler3D;
uniform sampler3D tN; uniform sampler2D tW; uniform vec4 uShape, uShape2; uniform float uSeed;
#define COVER uShape.x
#define STORM uShape.y
#define BASE uShape.z
#define THICK uShape.w
#define OVER uShape2.z
float field(vec2 p) { vec4 w = textureLod(tW, p / 25000.0, 0.0); float g = textureLod(tW, p.yx / 61000.0 + 0.31, 0.0).g, c = w.r * (0.60 + 0.80 * g); c = clamp((c - 1.0 + COVER) / max(COVER, 0.05), 0.0, 1.0); return mix(c, 0.45 + 0.35 * w.a + 0.2 * w.r, max(STORM, OVER)); }
float stormRoll(vec2 p) { vec3 q = vec3(p / 4300.0, 0.4 + uSeed * 0.02); return max(STORM, OVER * 0.45) * ((textureLod(tN, q, 0.0).r - 0.70) * 1.5 + (textureLod(tN, q * vec3(2.7, 2.7, 1.0) + 0.37, 0.0).g - 0.45) * 0.45) * 620.0; }
float dens(vec3 p, float alt, float lod, bool fine) { // fine=false 只探路，返回放胖一圈的正负号
  float c = field(p.xz); if (c <= 0.0) return -1.0;
  float a = alt - BASE; if (STORM + OVER > 0.0) a += stormRoll(p.xz); // 风暴云底不平：翻卷的云瘤往下坠
  float H = THICK * pow(c, 0.62); if (a < -60.0 || a > H + 330.0) return -1.0;
  float up = smoothstep(0.0, 300.0, a), rag = 1.0 - smoothstep(0.03, 0.34, c), amp = mix(110.0 + 150.0 * rag, min(700.0, H * 0.55 + 140.0), up), sd = min(a * 1.5, (H - a) * 0.8);
  vec4 n = textureLod(tN, p / vec3(3000.0, 2500.0, 3000.0) + vec3(0.0, uSeed * 0.003, 0.0), lod); sd += (n.b * 0.75 + n.r * 0.25 - 0.55) * 1.55 * amp; if (!fine) return sd + 130.0;
  if (sd < -140.0) return 0.0; float m = textureLod(tN, p / 940.0 + vec3(0.0, -uSeed * 0.012, 0.0), lod).g; sd += (m - 0.47) * mix(130.0, 430.0, up);
  return smoothstep(0.0, mix(70.0 + 170.0 * rag * (1.0 - up), 190.0, max(STORM, OVER * 0.7)), sd) * uShape2.x * (0.45 + 0.75 * clamp(a / max(H, 200.0), 0.0, 1.0)); }`;

const FS_CLOUD = /* glsl */ `varying vec2 vUv; uniform vec3 uL, uLC, uCC, uAT, uAB, uTintC; uniform vec2 uOff; uniform vec4 uHaze, uTw[5], uMisc; // uMisc 低日角 砧 塔云总高 月夜
${GLSL_DENS} ${GLSL_PANO} ${GLSL_SKYLUT}
const float R = 900000.0; // 缩小的地球半径：云层在二十多公里外就落到海平面，天边才有层层叠叠
float shell(vec3 d, float h) { float b = R * d.y; return -b + sqrt(b * b + 2.0 * R * h + h * h); }
/** 天边的塔云：主柱旁挨着几座矮塔，云面同样推成菜花；顶上够高时摊开成砧 */
float tower(vec3 p, float alt, vec4 T, float id, float lod, bool fine) { // T 圆心 xz 半径 高
  vec2 q = (p.xz - T.xy) / T.z; float h = (alt - BASE * 0.9) / T.w; if (h < -0.02 || h > 1.25) return -1.0; float s = -1.0; vec2 ax = vec2(cos(id * 2.4 + 0.7), sin(id * 2.4 + 0.7)), pr = vec2(-ax.y, ax.x);
  for (int i = 0; i < 5; i++) { float k = float(i); vec2 o = i == 0 ? vec2(0.0) : (i == 1 ? ax * 0.62 + pr * 0.1 : i == 2 ? -ax * 0.70 : i == 3 ? pr * 0.55 + ax * 0.2 : ax * 1.15 - pr * 0.2); float r = i == 0 ? 0.52 : i == 1 ? 0.50 : i == 2 ? 0.46 : i == 3 ? 0.44 : 0.36, H = i == 0 ? 1.0 : i == 1 ? 0.66 : i == 2 ? 0.47 : i == 3 ? 0.56 : 0.30;
    vec2 v = (q - o) / r; float y = max(h, 0.0) / H, e = 1.0 - sqrt(dot(v, v) * (1.0 + 0.5 * y) + y * y * y * y); e *= r; float g = max(0.10 - abs(s - e), 0.0) / 0.10; s = max(s, e) + g * g * 0.025; }
  if (uMisc.y > 0.0) { float y = (h - 0.93) / 0.075, l = length(q - ax * 0.35 * uMisc.y); s = max(s, (1.0 - sqrt(l * l / (2.2 * uMisc.y + 0.05) + y * y)) * 0.32 * uMisc.y); }
  float sd = s * T.z; sd = min(sd, (alt - BASE * 0.9) * 1.3); float up = smoothstep(0.0, 0.10, h) * (1.0 - 0.75 * uMisc.y * smoothstep(0.82, 0.92, h));
  vec4 n = textureLod(tN, p / 6200.0 + id * 0.31, lod); sd += (n.b * 0.8 + n.r * 0.2 - 0.52) * 0.95 * T.z * (0.25 + 0.75 * up); if (!fine) return sd + 260.0;
  float m = textureLod(tN, p / 2050.0 + vec3(0.1, -uSeed * 0.006, id * 0.17), lod).g; sd += (m - 0.47) * 640.0 * (0.3 + 0.7 * up); return smoothstep(0.0, 190.0, sd) * 0.85; }
float hg(float c, float g){ float q = 1.0 + g * g - 2.0 * g * c; return 0.0795775 * (1.0 - g * g) / (q * sqrt(q)); }
vec3 ph; float csA;
/** 一点云的出射光：三级衰减的相函数近似多次散射（越厚越靠后几级撑亮度，云心不会发黑）+ 天光 + 日落时从下方燃上来的底光 */
vec3 shade(float od, float s, float h, float edge) {
  float pw = 1.0 - 0.75 * exp(-od * 1.5 - s * 1.1); // 粉糖效应：迎光面边缘略暗，鼓包的层次才出得来
  // 云底的薄边最先被透亮，又紧挨着压暗的云腹，会勾出一道硬亮线：贴底处把直射那一级收住
  vec3 L = uLC * (exp(-od) * ph.x * mix(0.2, 1.0, smoothstep(0.02, 0.40, h)) * mix(pw, 1.0, clamp(csA * 0.5 + 0.5, 0.0, 1.0)) * 1.12 + exp(-od * 0.34) * ph.y * 0.56 + exp(-od * 0.09) * ph.z * 0.17) * 4.7;
  L += uLC * uMisc.x * exp(-od * 0.12) * (1.0 - smoothstep(0.0, 0.45, h)) * (0.10 + 0.25 * (csA * 0.5 + 0.5)); // 云底燃烧
  L *= mix(0.62, 1.0, smoothstep(0.0, 0.42, h)); // 云底压暗，平底才看得出来
  return L + mix(uAB, uAT, pow(clamp(h, 0.0, 1.0), 0.55)) * (0.34 + 0.66 * exp(-s * 1.8 * (1.0 - h))) * edge; }
void main() {
  vec3 d = panoDir(vUv); float roll = max(STORM, OVER * 0.45) * 340.0, t0 = shell(d, max(120.0, BASE - 60.0 - roll)), t1 = shell(d, BASE + THICK + 330.0);
  vec3 col = vec3(0.0); float T = 1.0, dist = 0.0, wd = 0.0, cs = dot(d, uL), jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + floor(uSeed * 100.0) * 5.588, vec2(0.06711056, 0.00583715))));
  vec3 bg = skyLut(d), off = vec3(uOff.x, 0.0, uOff.y); csA = cs; ph = vec3(mix(hg(cs, 0.80), hg(cs, -0.20), 0.36) + 0.24 * hg(cs, 0.94), mix(hg(cs, 0.42), hg(cs, -0.1), 0.45), 0.0795775);
  if (t0 < 60000.0 && COVER > 0.02) {
    t1 = min(t1, t0 + mix(15000.0, 5200.0, smoothstep(0.02, 0.35, d.y))); float fs = max(34.0, t0 * 0.0068) * STEPK, big = fs * 3.6, t = t0 + fs * jit, lod = clamp(log2(t0 / 9000.0) + LODB, 0.0, 4.0); bool inside = false; int gap = 0;
    for (int i = 0; i < STEPS; i++) { // 空处大步探路，碰到云退回一步再细走：步数都花在云上
      if (t > t1) break; vec3 p = d * t; float alt = length(vec3(p.x, p.y + R, p.z)) - R; vec3 w = vec3(p.x, alt, p.z) + off; float ds = fs * (1.0 + (1.0 - T) * 1.2), s = dens(w, alt, lod, inside);
      if (!inside) { if (s > 0.0) { inside = true; gap = 0; t = max(t0 + fs * jit, t - big + fs); } else t += big; continue; }
      if (s <= 0.001) { if (++gap > 5) inside = false; } else { gap = 0;
        float od = 0.0, ls = 46.0, lt = 0.0; for (int j = 0; j < LSTEPS; j++) { vec3 lp = w + uL * (lt + ls * 0.5); od += max(dens(lp, lp.y, lod + 0.4 + float(j) * 0.4, true), 0.0) * ls; lt += ls; ls *= 2.0; }
        float h = clamp((alt - BASE) / THICK, 0.0, 1.0), st = exp(-s * 0.055 * ds), a = T * (1.0 - st); vec3 L = shade(od * 0.055, s, h, 1.0); if (STORM > 0.0) L *= mix(1.0, mix(0.42, 1.9, smoothstep(-260.0, 240.0, alt - BASE)), STORM * 0.85);
        if (OVER > 0.0) { float q = textureLod(tW, w.xz / 9500.0, lod).a * 0.62 + textureLod(tW, w.zx / 3600.0 + 0.2, lod).a * 0.38; L *= mix(1.0, mix(2.2, 0.42, smoothstep(0.36, 0.64, q)), OVER); L += uLC * OVER * 0.16 * (1.0 - smoothstep(0.30, 0.52, q)) * (0.35 + pow(max(cs, 0.0), 6.0)); } // 阴天的云底有厚有薄：薄处透光，厚处压暗
        col += L * uTintC * a; dist += t * a; wd += a; T *= st; if (T < 0.012) { T = 0.0; break; } }
      t += ds;
    }
    float far = smoothstep(24000.0, 52000.0, t0); col *= 1.0 - far; T = mix(T, 1.0, far);
    if (wd > 0.0) { dist /= wd; float f = 1.0 - exp(-max(dist - 4000.0, 0.0) * uHaze.x); vec3 hz = mix(bg, uHaze.yzw, 0.25); col = mix(col, hz * (1.0 - T), f); }
  }
  if (uMisc.z > 0.0 && T > 0.02 && d.y < 0.5) { vec2 dh = normalize(d.xz); // 塔云各占一个圆柱，只在柱内细走
    for (int k = 0; k < 5; k++) { vec4 W = uTw[k]; if (W.w < 300.0 || T < 0.02) continue; float rr = W.z * 1.95, tc = dot(W.xy - uOff, dh); if (tc < 0.0) continue; vec2 e = W.xy - uOff - dh * tc; float q = rr * rr - dot(e, e); if (q < 0.0) continue; q = sqrt(q); float ch = max(length(d.xz), 1e-3), a0 = (tc - q) / ch, a1 = (tc + q) / ch, fs = (a1 - a0) / float(TSTEPS), t = a0 + fs * jit; vec3 cc = vec3(0.0); float TT = 1.0; bool inside = false;
      for (int i = 0; i < TSTEPS + 16; i++) { if (t > a1) break; vec3 p = d * t; float alt = length(vec3(p.x, p.y + R, p.z)) - R; vec3 w = vec3(p.x, alt, p.z) + off; float s = tower(w, alt, W, float(k), 0.4, inside); if (!inside) { if (s > 0.0) { inside = true; t -= fs * 0.6; } else t += fs; continue; } float ds = fs * 0.45;
        if (s > 0.001) { float od = 0.0, ls = 150.0, lt = 0.0; for (int j = 0; j < LSTEPS; j++) { vec3 lp = w + uL * (lt + ls * 0.5); od += max(tower(lp, lp.y, W, float(k), 0.8 + float(j) * 0.4, true), 0.0) * ls; lt += ls; ls *= 2.0; }
          float st = exp(-s * 0.018 * ds), a = TT * (1.0 - st); cc += shade(od * 0.018, s, clamp((alt - BASE) / W.w, 0.0, 1.0), 1.0) * uTintC * a; TT *= st; if (TT < 0.015) { TT = 0.0; break; } } t += ds; }
      float f = 1.0 - exp(-tc * uHaze.x * 0.75); vec3 hz = mix(bg, uHaze.yzw, 0.25); cc = mix(cc, hz * (1.0 - TT), f); col += T * cc; T *= TT; } }
  if (OVER > 0.0 && T > 0.0) { float a = OVER * (1.0 - smoothstep(16000.0, 46000.0, t0)); vec3 g = mix(uAB, uAT, 0.45) * (0.75 + 0.5 * textureLod(tW, d.xz / (d.y + 0.25) * 0.35, 2.0).a) * uTintC; col += g * T * a; T *= 1.0 - a; } // 阴天云上还有一层高层云，云缝里不许露蓝；贴近天边处断开，留一条亮缝
  if (uShape2.y > 0.01 && T > 0.02) { // 卷云：高空薄冰晶，被风拉成丝
    float tc = shell(d, 8200.0), f = exp(-tc / 50000.0); vec2 p = d.xz * tc + uOff * 0.7, q = vec2(p.x * 0.82 + p.y * 0.57, p.y * 0.82 - p.x * 0.57);
    vec4 n = textureLod(tW, q / vec2(64000.0, 38000.0), clamp(log2(tc / 24000.0) + 1.0, 0.0, 5.0)), m = textureLod(tW, q / vec2(140000.0, 90000.0) + 0.4, 0.0);
    vec4 k = textureLod(tW, q / vec2(17000.0, 13000.0) + n.rg * 0.12, clamp(log2(tc / 9000.0) + 1.0, 0.0, 6.0)); float c = clamp((n.b - 0.42) * 1.9 + (n.a - 0.5) * 1.2, 0.0, 1.0) * (0.45 + 0.9 * k.a) * smoothstep(0.66 - uShape2.y * 0.30, 0.86 - uShape2.y * 0.20, m.g * 0.62 + m.a * 0.42) * f; c = 1.0 - exp(-c * 1.25 * uShape2.y);
    vec3 cc = uCC * (hg(cs, 0.7) * 1.5 + 0.10) * 1.5 + uAT * 0.75; col += cc * c * T; T *= 1.0 - c * 0.8;
  }
  gl_FragColor = vec4(col, T);
}`;
/** 云影：从地面逆着阳光穿过积云层的透过率。画在「云空间」里，随风平移只改原点，镜头走远了才重画 */
const FS_SHADOW = /* glsl */ `varying vec2 vUv; uniform vec3 uMap, uL; ${GLSL_DENS}
void main(){ vec2 g = uMap.xy + vUv * uMap.z, k = uL.xz / max(uL.y, 0.16); float od = 0.0, st = (THICK + 200.0) / 7.0; for (int i = 0; i < 7; i++) { float alt = BASE + (float(i) + 0.4) * st; od += max(dens(vec3(g.x + k.x * alt, alt, g.y + k.y * alt), alt, 0.6, true), 0.0) * st; }
  float e = max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)); gl_FragColor = vec4(mix(exp(-od * 0.022), 0.92, smoothstep(0.42, 0.497, e)), 0.0, 0.0, 1.0); }`;

export interface CloudLight { dir: THREE.Vector3; low: THREE.Vector3; high: THREE.Vector3; ambTop: THREE.Vector3; ambBot: THREE.Vector3; tint: THREE.Vector3; hazeCol: THREE.Vector3; haze: number; /** 日落时云底燃烧 */ burn: number }
/** 宽 高 主步数 光步数 分几块画完 步长倍率 塔云步数 云影边长 */
const TIER = { low: [1024, 256, 56, 3, 96, 1.7, 26, 128], mid: [2048, 512, 104, 4, 200, 1.15, 40, 256], high: [4096, 1024, 132, 5, 120, 0.9, 56, 512], ultra: [4096, 1024, 180, 6, 96, 0.65, 72, 512] } as const;
/** 云影图覆盖的边长（米） */
const SH = 7200;

export function createClouds(r: THREE.WebGLRenderer, quad: FullScreenQuad, lut: { uSkyLut: { value: unknown }; uSunAz: { value: unknown } }) {
  let n3: THREE.WebGL3DRenderTarget | null = null, n2: THREE.WebGLRenderTarget | null = null, raw: THREE.WebGLRenderTarget | null = null, rts: THREE.WebGLRenderTarget[] = [], tier: readonly number[] = TIER.mid, tile = 0, seq = 0, ver = '';
  const offs = [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()], wind = new THREE.Vector2();
  const u = { tN: { value: null as THREE.Texture | null }, tW: { value: null as THREE.Texture | null }, uL: { value: new THREE.Vector3(0, 1, 0) }, uLC: { value: new THREE.Vector3() }, uCC: { value: new THREE.Vector3() }, uAT: { value: new THREE.Vector3() }, uAB: { value: new THREE.Vector3() }, uTintC: { value: new THREE.Vector3(1, 1, 1) }, uShape: { value: new THREE.Vector4() }, uShape2: { value: new THREE.Vector4() }, uOff: { value: new THREE.Vector2() }, uHaze: { value: new THREE.Vector4() }, uSeed: { value: 0 }, uMisc: { value: new THREE.Vector4() }, uTw: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) }, ...lut };
  // 塔云：五座，围着镜头各占一方，随风漂；漂得太近或太远就慢慢散掉，在上风头再长一座
  const tw = Array.from({ length: 5 }, (_, i) => ({ x: 0, z: 0, r: 1, h: 1, k: 1, at: -1, i })), rng = new Rng(41), place = (t: (typeof tw)[number], az: number, d: number) => { t.x = wind.x + Math.sin(az) * d; t.z = wind.y - Math.cos(az) * d; t.r = rng.range(1900, 2900); t.h = t.r * rng.range(1.6, 2.3); };
  const ring = () => { for (const t of tw) { place(t, 0.42 + t.i * 1.2566 + rng.range(-0.22, 0.22), rng.range(13800, 18500)); t.k = 1; } }; ring();
  const us = { uMap: { value: new THREE.Vector3() }, uL: { value: new THREE.Vector3() }, tN: u.tN, tW: u.tW, uShape: { value: new THREE.Vector4() }, uShape2: { value: new THREE.Vector4() }, uSeed: { value: 0 } }, smat = new THREE.ShaderMaterial({ uniforms: us, vertexShader: VS_QUAD, fragmentShader: FS_SHADOW, depthTest: false, depthWrite: false, blending: THREE.NoBlending }); let shRt: THREE.WebGLRenderTarget | null = null, shAt = -99, shSig = '';
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS_QUAD, fragmentShader: FS_CLOUD, depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { STEPS: 48, LSTEPS: 4, TSTEPS: 40, LODB: '0.0', STEPK: '1.0' } });
  const out = { uCloudA: { value: null as THREE.Texture | null }, uCloudB: { value: null as THREE.Texture | null }, uCloudOff: { value: new THREE.Vector4() }, uCloudK: { value: new THREE.Vector3(1, 1200, 0) } };
  function noise(size: number) {
    n3?.dispose(); n2?.dispose();
    n3 = new THREE.WebGL3DRenderTarget(size, size, size, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.NoColorSpace });
    n3.texture.wrapS = n3.texture.wrapT = n3.texture.wrapR = THREE.RepeatWrapping;
    const m3 = new THREE.ShaderMaterial({ uniforms: { z: { value: 0 } }, vertexShader: VS_QUAD, fragmentShader: FS_N3, depthTest: false, depthWrite: false }), old = r.getRenderTarget();
    quad.material = m3; for (let i = 0; i < size; i++) { m3.uniforms.z!.value = (i + 0.5) / size; if (i === size - 1) n3.texture.generateMipmaps = true; r.setRenderTarget(n3, i); quad.render(r); }
    n2 = new THREE.WebGLRenderTarget(size < 96 ? 512 : 1024, size < 96 ? 512 : 1024, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, colorSpace: THREE.NoColorSpace });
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
      const lv = q.lean ? 'low' : q.level /* 精简版的天只露一条 */, t = TIER[lv], ns = lv === 'low' ? 64 : 96; if (ver === lv) return; ver = lv; tier = t;
      if (n3?.width !== ns) noise(ns);
      for (const x of rts) x.dispose(); raw?.dispose();
      [raw, ...rts] = [0, 1, 2, 3].map(() => { const x = new THREE.WebGLRenderTarget(t[0], t[1], { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.LinearSRGBColorSpace }); return x; }) as [THREE.WebGLRenderTarget, ...THREE.WebGLRenderTarget[]];
      mat.defines.STEPS = t[2]; mat.defines.LSTEPS = t[3]; mat.defines.TSTEPS = t[6]; mat.defines.STEPK = t[5].toFixed(2); mat.defines.LODB = lv === 'low' ? '0.6' : '0.0'; mat.needsUpdate = true; tile = 0; seq = 0; shRt?.dispose(); shRt = new THREE.WebGLRenderTarget(t[7], t[7], { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.NoColorSpace }); shSig = '';
    },
    /** now=true 立刻画满（换海域、读档、时间跳变） */
    update(s: CloudShape, l: CloudLight, dt: number, now: boolean) {
      wind.x += this.speed.x * dt; wind.y += this.speed.y * dt;
      for (const t of tw) { const d = Math.hypot(t.x - wind.x, t.z - wind.y), out_ = d > 22500 || d < 10500; t.k = Math.min(1, Math.max(0, t.k + (out_ ? -dt : dt) / 45)); if (out_ && t.k <= 0) { const up = Math.atan2(this.speed.x, -this.speed.y); place(t, up + rng.range(-0.9, 0.9), rng.range(18500, 21000)); } }
      const start = () => { u.uL.value.copy(l.dir); u.uLC.value.copy(l.low); u.uCC.value.copy(l.high); u.uAT.value.copy(l.ambTop); u.uAB.value.copy(l.ambBot); u.uTintC.value.copy(l.tint); u.uShape.value.set(s.cover, s.storm, s.base, s.thick); u.uShape2.value.set(s.density, s.cirrus, s.over, 0); u.uMisc.value.set(l.burn, s.anvil, s.tower > 0.05 ? 1 : 0, 0); tw.forEach((t, i) => { u.uTw.value[i]!.set(t.x, t.z, t.r * (0.55 + 0.45 * t.k), t.h * s.tower * t.k); }); u.uHaze.value.set(l.haze, l.hazeCol.x, l.hazeCol.y, l.hazeCol.z); u.uOff.value.copy(wind); offs[2]!.copy(wind); u.uSeed.value = (seq * tier[4]!) / 60; };
      if (now || seq === 0) { start(); for (let i = 0; i < 12; i++) draw(raw!, i, 12); seq++; resolve(rts[0]!); resolve(rts[1]!); offs[0]!.copy(wind); offs[1]!.copy(wind); tile = 0; bind(); }
      else {
        if (tile === 0) start(); // 整张贴图用同一时刻的光照，否则分块处有接缝
        draw(raw!, tile, tier[4]!); if (++tile >= tier[4]!) { tile = 0; seq++; resolve(rts[2]!); rts.push(rts.shift()!); offs.push(offs.shift()!); bind(); }
      }
      out.uCloudK.value.set(tile / tier[4]!, s.base * 1.15, 1); out.uCloudOff.value.set(wind.x - offs[0]!.x, wind.y - offs[0]!.y, wind.x - offs[1]!.x, wind.y - offs[1]!.y);
    },
    /** 换海域：挪到另一块云下面，塔云重新摆 */
    seat(n: number) { const g = new Rng(900 + n); wind.set(g.range(0, 6e4), g.range(0, 6e4)); ring(); },
    /** 云影：x z 镜头位置，dir 朝太阳，amt 强度（阴天、夜里调低）。返回给 U.uCloudShMap 的四个数 */
    shadow(x: number, z: number, dir: THREE.Vector3, s: CloudShape, amt: number, t: number, o: THREE.Vector4): THREE.Texture | null {
      if (!shRt || amt < 0.01) { o.w = 0; return shRt?.texture ?? null; } const px = SH / shRt.width, cx = x + wind.x, cz = z + wind.y, m = us.uMap.value, sig = [s.cover, s.storm, s.over].map((v) => v.toFixed(1)).join() + dir.x.toFixed(1) + dir.z.toFixed(1);
      // 换了天气或太阳走远了也重画，但至少隔两秒；影子的形状本身几乎不变，看到的移动全来自原点平移
      if (Math.hypot(cx - m.x - SH / 2, cz - m.y - SH / 2) > SH * 0.16 || (sig !== shSig && (t - shAt > 2 || !shSig))) { shSig = sig; shAt = t; m.set(Math.round((cx - SH / 2) / px) * px, Math.round((cz - SH / 2) / px) * px, SH); us.uL.value.copy(dir); us.uShape.value.set(s.cover, s.storm, s.base, s.thick); us.uShape2.value.set(s.density, 0, s.over, 0); us.uSeed.value = u.uSeed.value; const old = r.getRenderTarget(); r.setRenderTarget(shRt); quad.material = smat; quad.render(r); r.setRenderTarget(old); }
      o.set(m.x - wind.x, m.y - wind.y, SH, amt); return shRt.texture;
    },
    speed: new THREE.Vector2(),
    get noise() { return { n2: n2!, n3: n3! }; }, get noise3() { return n3!.texture; }, get noise2() { return n2!.texture; },
    dispose() { n3?.dispose(); n2?.dispose(); for (const x of rts) x.dispose(); raw?.dispose(); mat.dispose(); filter.dispose(); smat.dispose(); shRt?.dispose(); },
  };
}
export type Clouds = ReturnType<typeof createClouds>;
