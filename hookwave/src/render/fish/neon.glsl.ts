// 会动的发光花纹：均衡器条与示波器波形。它们每帧跟着 uBeat 跳，所以不进烘焙图集，在鱼皮片元里按（沿身长 s，自背到腹 y）现算；远近都不糊。
export const NEON = /* glsl */ `
uniform vec4 uBeat, uNe, uNeC, uNeR; // uNe: 种类 1 条 2 波、份数、颜料量、鳞纹行数/8 | uNeC: 颜料色、相位 | uNeR: s 起止、y 低端、y 高端
float bandAt(float x) { x = clamp(x, 0.0, 1.0) * 3.0; return x < 1.0 ? mix(uBeat.x, uBeat.y, x) : x < 2.0 ? mix(uBeat.y, uBeat.z, x - 1.0) : mix(uBeat.z, uBeat.w, x - 2.0); }
float hs1(float n) { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
float bump01(float x, float w, float a) { return 1.0 - smoothstep(w - a, w + a, x); }
/** 返回：x 亮着的部分，y 没亮的底格，z 屏底压暗 */
vec3 neonEq(float s, float y, float lift) {
  float n = uNe.y, u = (s - uNeR.x) / (uNeR.y - uNeR.x), x = u * n, i = floor(x), h = (uNeR.z - y) / (uNeR.z - uNeR.w), m = 8.0, v = h * m, j = floor(v);
  float ax = clamp(fwidth(x) * 0.7, 0.01, 0.5), ay = clamp(fwidth(v) * 0.7, 0.01, 0.5), in_ = step(0.0, x) * step(x, n) * step(0.0, h) * step(h, 1.0);
  float bar = mix(bump01(abs(fract(x) - 0.5), 0.35, ax), 0.7, smoothstep(0.35, 0.9, fwidth(x))), mv = fwidth(v), whole = smoothstep(0.1, 0.17, mv), sg = mix(bump01(abs(fract(v) - 0.5), 0.36, ay), mix(1.0, 0.72, smoothstep(0.35, 0.9, mv)), whole); // 一格不到七个像素就不分格了，整根画：再分就是一片马赛克
  float r = hs1(i + uNeC.w), env = 0.62 + 0.38 * sin(3.14159 * clamp((i + 0.5) / n, 0.0, 1.0)); // 中段高、两头低，轮廓才像一段频谱而不是栅栏
  float L = clamp((0.2 + 0.62 * bandAt((i + 0.5) / n) * (0.6 + 0.8 * r) + 0.15 * sin(uTime * (1.2 + r) + i * 1.9 + uNeC.w)) * env + lift * 0.5, 0.13, 1.0);
  float on = mix(smoothstep(-0.4, 0.4, L * m - j - 0.5), smoothstep(-mv, mv, L * m - v), whole), a = bar * sg * in_; return vec3(a * on, a * (1.0 - on), in_);
}
vec3 neonWave(float s, float y, float lift) {
  float u = (s - uNeR.x) / (uNeR.y - uNeR.x), c = (uNeR.z + uNeR.w) * 0.5, H = abs(uNeR.z - uNeR.w) * 0.5, e = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.86, u), ph = u * uNe.y * 6.28318, lit = 0.0, dim = 0.0, aa = fwidth(y) * 0.8;
  float amp = H * e * clamp(0.3 + 0.42 * bandAt(u) + lift * 0.3, 0.0, 0.95);
  for (int k = 0; k < 3; k++) { float q = float(k), p = ph + q * 0.7 - uTime * (1.9 - q * 0.35) - uNeC.w, a = amp * (1.0 - 0.27 * q), m_ = 0.68 + 0.32 * sin(p * 0.37 + 1.0), f = sin(p) * m_, g = a * m_ * uNe.y * 6.28318 * cos(p) / (uNeR.y - uNeR.x); // 一条正弦、幅度慢慢起伏：叠高次谐波会变成闪电
    float d = abs(y - c - a * f) / sqrt(1.0 + g * g * uBig.z), w = (k == 0 ? 0.042 : 0.015), t = bump01(d, w, max(aa, w * 0.35)) * min(1.0, w / max(aa, 1e-4)); if (k == 0) lit = t; else dim = max(dim, t * (0.75 - 0.2 * q)); }
  float in_ = step(0.0, u) * step(u, 1.0); return vec3(lit * in_, dim * (1.0 - lit) * in_, e * smoothstep(H * 1.25, H * 0.5, abs(y - c)));
}`;
