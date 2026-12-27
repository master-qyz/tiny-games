// 水面着色的零件：水下介质、环境倒影、屏幕空间反射、雨圈、白沫网纹、局部灯光条、太阳碎金。只有函数，不含流程。
import { GLSL_LIGHTS } from '../shared';

/** 水下介质的内散射：给水面背面、水下后期共用，两处颜色才接得上 */
export const GLSL_MEDIUM = /* glsl */ `
uniform vec3 uAbsorb, uScatter, uSunCol, uSkyAmb; uniform float uClarity, uNight, uFlash;
vec3 seaLight() { return (uSunCol * max(uSunDir.y, 0.05) * 0.318 + uSkyAmb) * 0.9 + uFlash * vec3(0.5, 0.6, 0.8); }
vec3 mediumK() { return uAbsorb * 0.44 + 1.35 / uClarity; }
/** 沿 dir 看进无底的水里的颜色；dep 为所在深度 */
vec3 mediumCol(vec3 dir, float dep) {
  float up = dir.y * 0.5 + 0.5; vec3 sr = normalize(vec3(uSunDir.x, max(uSunDir.y, 0.25) * 1.5, uSunDir.z)); float s = max(dot(dir, sr), 0.0);
  vec3 tint = uScatter * vec3(0.8, 0.95, 1.2) + 0.012 * vec3(0.25, 0.8, 1.0) * dot(uScatter, vec3(1.0));
  return tint * seaLight() * (mix(0.4, 2.1, up * up) + 0.9 * pow(s, 5.0)) * exp(-uAbsorb * dep * 0.45) * 2.0;
}`;

export const GLSL_WATER_PARTS = /* glsl */ `
uniform float uPanoOn; uniform highp sampler2D uSceneDepth; uniform sampler2D uSceneCol, uFoamT; uniform samplerCube uEnv; uniform float uEnvLod;
vec3 scn(vec2 q) { vec3 c = textureLod(uSceneCol, q, 0.0).rgb; return c.r + c.g + c.b < 1e5 ? c : vec3(0.0); } // 不透明层偶有溢出的坏像素（桅杆边缘），折射或倒影取到它会被泛光扩成一团白
uniform mat4 uProj, uInvProj, uView, uInvView; uniform vec2 uRes; uniform float uTime, uNear, uFar, uClip, uRain, uAniso, uTexel; uniform float uVar[16];
uniform vec4 uSea; // 白沫量 镜面 风速 高光（阴云下减弱）
uniform vec4 uWnd; // 风向xz 漂移量
uniform vec3 uGlow; uniform vec4 uKind; // 藻 蒸汽 夜星 静海岸光
varying vec3 vP; varying vec4 vQ; varying vec4 vM;
float sat(float x) { return clamp(x, 0.0, 1.0); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 h23(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float linZ(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
float varAt(float w) { float x = clamp(log2(w) + 5.0, 0.0, 14.99); int i = int(x); return mix(uVar[i], uVar[i + 1], fract(x)); }
/** 光滑处取全天景（星、月、云都清楚），粗糙处取预滤波立方体 */
vec3 env(vec3 d, float r) { float l = log2(1.0 + 200.0 * r * r), k = uPanoOn * (1.0 - smoothstep(2.6, 4.2, l)); vec3 c = vec3(0.0); if (k < 1.0) c = textureLod(uEnv, d, uEnvLod * r * (2.0 - r)).rgb; if (k > 0.0) c = mix(c, skyPano(d, l), k); return min(c, vec3(12.0)); }
/** 夜空倒影补星：环境贴图分辨率装不下星点 */
vec3 stars(vec3 d) { vec3 a = abs(d); vec2 u = a.y > max(a.x, a.z) ? d.xz / a.y : a.x > a.z ? d.yz / a.x + 5.0 : d.xy / a.z + 11.0; u *= 70.0; vec2 c = floor(u); vec3 h = h23(c); vec2 q = fract(u) - 0.5 - (h.xy - 0.5) * 0.7; float m = step(0.8, h.z); return mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.86, 0.7), h.x) * m * (h.z - 0.79) * 9.0 * exp(-dot(q, q) * 130.0) * smoothstep(0.02, 0.2, d.y); }
vec3 skyRefl(vec3 R, float rough) { vec3 c = env(R, rough); if (uKind.z > 0.0) c += stars(R) * uKind.z * (1.0 - smoothstep(0.05, 0.3, rough)); return c; }
vec2 rainGrad(vec2 p) { vec2 g = vec2(0.0);
  for (int i = 0; i < 2; i++) { float s = 1.5 + float(i) * 1.3; vec2 q = p * s + float(i) * 7.31, c = floor(q); vec3 h = h23(c + 0.5); float t = uTime * (1.1 + h.y * 0.5) + h.z; vec3 k = h23(c + floor(t) * 3.7); if (k.z > uRain * 1.2) continue; t = fract(t);
    vec2 d = fract(q) - 0.5 - (k.xy - 0.5) * 0.45; float l = max(length(d), 1e-3), w = (l - t * 0.34) * 34.0; g += d / l * sin(w) * exp(-w * w * 0.16) * (1.0 - t) * smoothstep(0.5, 0.38, l) * 0.55; }
  return g; }
#if SSR > 0
/** 屏幕空间反射。返回 rgb + 置信度；a<0 表示屏幕内看到的是天空 */
vec4 ssr(vec3 wp, vec3 R, float dist) { // 步进不加抖动：没有时域累积来抹平，抖动只会变成满海的椒盐点；漏掉的细节交给四次折半细化
  vec3 o = (uView * vec4(wp, 1.0)).xyz, d = mat3(uView) * R; if (d.z > 0.85) return vec4(0.0);
  float len = 1800.0; // 步子按屏幕距离走，射线放长不会变稀；短了近处水面就照不见远峰
  if (o.z + d.z * len > -uNear) len = (-uNear - o.z) / d.z * 0.98; vec3 e = o + d * len;
  vec4 a = uProj * vec4(o, 1.0), b = uProj * vec4(e, 1.0); float k0 = 1.0 / a.w, k1 = 1.0 / b.w; vec2 u0 = a.xy * k0 * 0.5 + 0.5, u1 = b.xy * k1 * 0.5 + 0.5, du = u1 - u0;
  vec2 lim = mix((vec2(0.0) - u0) / du, (vec2(1.0) - u0) / du, step(0.0, du)); float tm = min(1.0, min(lim.x, lim.y)); if (tm <= 0.0) return vec4(0.0);
  float tp = 0.0;
  for (int i = 0; i < SSR; i++) { float t = (float(i) + 1.0) / float(SSR); t = tm * t * mix(t, 1.0, 0.45); vec2 u = u0 + du * t; float z = 1.0 / mix(k0, k1, t), s = linZ(textureLod(uSceneDepth, u, 0.0).r), zp = 1.0 / mix(k0, k1, tp);
    if (z > s) { float th = 1.5 + s * 0.22, bh = zp - s; if (bh > th * 2.0) { tp = t; continue; } float cf = 1.0 - smoothstep(th, th * 2.0, bh); // 末步一跨几百米：以上一步的深度判断是撞上了，还是早就从它背后绕过去了
      float lo = tp, hi = t; for (int j = 0; j < 4; j++) { float m = (lo + hi) * 0.5; vec2 q = u0 + du * m; if (1.0 / mix(k0, k1, m) > linZ(textureLod(uSceneDepth, q, 0.0).r)) hi = m; else lo = m; }
      vec2 q = u0 + du * hi; vec2 f = smoothstep(vec2(0.0), vec2(0.07, 0.01), q) * (1.0 - smoothstep(vec2(0.93, 0.95), vec2(1.0), q)); float hz = 1.0 / mix(k0, k1, hi) + o.z; vec2 w = 1.7 / vec2(textureSize(uSceneCol, 0));
      vec3 c = scn(q) * 0.4 + (scn(clamp(q + vec2(w.x, w.y * 0.6), 0.001, 0.999)) + scn(clamp(q + vec2(-w.x, w.y * 0.3), 0.001, 0.999)) + scn(clamp(q - vec2(0.0, w.y), 0.001, 0.999))) * 0.2; // 树梢与天的交界一个像素一个样，不匀一下就是满海的椒盐边
      return vec4(c, f.x * f.y * cf * mix(1.0, max(smoothstep(3.0, 12.0, dist), 1.0 - smoothstep(10.0, 40.0, hz)), smoothstep(2.5, 5.0, uSea.z))); } // 脚边的水只照得见近处的船舷；有风时远山在这里碎成一块块斑，不如让给天色
    tp = t; }
  if (tm < 1.0 && uCam.y < 40.0 && b.y > 0.0 && u0.y + du.y * tm > 0.985) { vec2 q = vec2(u0.x + du.x * tm, 0.985); float s = textureLod(uSceneDepth, q, 0.0).r, sz = linZ(s); vec3 pv = vec3((q * 2.0 - 1.0) * sz / vec2(uProj[0][0], uProj[1][1]), -sz); if (s < 0.99999 && sz > 1.0 / mix(k0, k1, tm) && uCam.y + dot(uView[1].xyz, pv) > 3.0) return vec4(scn(q), 0.85 * smoothstep(0.0, 0.01, q.x) * (1.0 - smoothstep(0.99, 1.0, q.x))); } // 高崖冲出画面上沿：当它继续往上长，免得倒影里凭空露出一块天；俯视时上沿是海床，不算
  vec4 iv = uProj * vec4(d, 0.0); if (iv.w > 0.0) { vec2 q = iv.xy / iv.w * 0.5 + 0.5; vec2 f = smoothstep(vec2(0.0), vec2(0.12), q) * (1.0 - smoothstep(vec2(0.86), vec2(0.99), q)); if (f.x * f.y > 0.0 && textureLod(uSceneDepth, q, 0.0).r > 0.99999) return vec4(scn(q), -f.x * f.y); }
  return vec4(0.0);
}
#endif
float foamMask(vec2 p, float c, float w, out float h) { // 覆盖度 → 网纹阈值：白沫从实心溶解成丝网，再到斑点；风越大越顺风拉长
  float k = 1.0 + 1.5 * smoothstep(9.0, 24.0, uSea.z); vec2 q = vec2(dot(p, uWnd.xy) / k, dot(p, vec2(-uWnd.y, uWnd.x)));
  vec4 a = texture2D(uFoamT, q * 0.151), b = texture2D(uFoamT, vec2(q.x * 0.8 - q.y * 0.6, q.x * 0.6 + q.y * 0.8) * 0.0437 + 0.31); h = a.r * 0.56 + b.r * 0.42 + (a.g - 0.4) * 0.15; float t = 1.02 - c;
  return smoothstep(t - w, t + w, h) * smoothstep(0.02, 0.3, c) * mix(0.62 + 0.3 * a.g, 1.0, smoothstep(0.2, 0.75, c)); }
${GLSL_LIGHTS}
/** 局部灯：一趟循环同时出高光与照进水里的漫反射（跟拍与远处淡出已由引擎乘进颜色和 w）。高光不要半径窗口，远灯也得在水面拉出光条；菲涅耳按半角算，光条越贴近地平线越亮 */
vec3 waterLights(vec3 wp, vec3 N, vec3 V, float a, out vec3 dif) {
  vec3 s = vec3(0.0); dif = vec3(0.0); float a2 = a * a, nv = max(dot(N, V), 0.03);
  for (int i = 0; i < uLightN; i++) { vec4 p = uLightPos[i], c = uLightCol[i]; vec3 l = p.xyz - wp; float d2 = dot(l, l), k = max(1.0 - d2 * d2 / (p.w * p.w * p.w * p.w), 0.0); l *= inversesqrt(max(d2, 1e-4)); vec3 e = c.rgb / (d2 + 1.0); dif += e * k * k * max(l.y, 0.0);
    float nl = max(dot(N, l), 0.0); if (nl * c.w <= 0.0) continue; vec3 h = normalize(l + V); float nh = max(dot(N, h), 0.0), q = nh * nh * (a2 - 1.0) + 1.0, F = 0.02 + 0.98 * pow(1.0 - max(dot(V, h), 0.0), 5.0), vis = 0.5 / (nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2) + 1e-3);
    vec3 r = e * (c.w * a2 / (3.14159 * q * q) * vis * F * nl); float m = max(r.r, max(r.g, r.b)); s += r * min(1.0, 12.0 / max(m, 1e-3)); }
  return s; }
/** 太阳碎金：像素分辨不出的小波面当成一颗颗小镜子，各有各的坡度、各自闪。hs 为正好把太阳反给眼睛的坡度与当前坡度之差；格子随像素足迹成倍放大，任何距离都是一两个像素的亮点 */
float glints(vec2 p, float foot, vec2 hs, float var) {
  float l = log2(max(foot * 2.0, 0.03)), l0 = floor(l), o = 0.0, sd = sqrt(var) * 1.3;
  for (int i = 0; i < 2; i++) { float s = exp2(l0 + float(i)), w = i == 0 ? 1.0 - (l - l0) : l - l0; vec2 u = p / s + float(i) * 17.3, c = floor(u); vec3 h = h23(c), g = h23(c + 91.7); vec2 q = fract(u) - 0.5 - (h.xy - 0.5) * 0.5;
    float t = uTime * (1.3 + 2.4 * h.z) + g.z * 6.2832, r = sqrt(-2.0 * log(max(1.0 - g.x, 1e-3))); vec2 f = sd * r * vec2(cos(g.y * 6.2832 + t * 0.7), sin(g.y * 6.2832 + t)); vec2 e = hs - f; o += w * exp(-dot(e, e) / (0.0011 + 0.012 * var)) * exp(-dot(q, q) * 26.0) * (0.25 + 1.5 * g.z * g.z); }
  return o; }
`;
