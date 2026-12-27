// 烘焙着色器：在图集空间里给每个部件算颜色、起伏、粗糙、金属（鳍为不透明度）、发光。只在鱼第一次出现时跑一遍，所以可以写得奢侈。
export const BAKE_VS = /* glsl */ `
in vec2 aK; in vec4 aM; out vec3 vP; out vec2 vK; flat out float vMat; out vec3 vM;
void main() { vP = position; vK = aK; vMat = aM.x; vM = aM.yzw; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
export const BAKE_FS = /* glsl */ `
precision highp float; precision highp int;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
in vec3 vP; in vec2 vK; flat in float vMat; in vec3 vM;
uniform vec3 uBack, uSide, uBelly, uFin, uAccent, uEyeC, uPatC; uniform vec4 uPat, uSk, uFl, uFm, uGe, uGe2; // uGe2.x：花纹在运行时画，这里留空
// uPat: 种类 尺度 量 有无强调色；uSk: 金属 发光种类 巨大程度 鳃盖 s；uFl: 熔岩 霜 苔 眼斑；uFm: 甲 体型码 有无鳞 种子；uGe: 眼 s 眼角 眼径 嘴角 s
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u, w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h1(ivec3 p) { return float(pcg(uint(p.x) + pcg(uint(p.y) + pcg(uint(p.z))))) / 4294967295.0; }
float h2(ivec2 p, int k) { return h1(ivec3(p, k)); }
float vn(vec3 p) { ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h1(i), h1(i + ivec3(1,0,0)), f.x), mix(h1(i + ivec3(0,1,0)), h1(i + ivec3(1,1,0)), f.x), f.y), mix(mix(h1(i + ivec3(0,0,1)), h1(i + ivec3(1,0,1)), f.x), mix(h1(i + ivec3(0,1,1)), h1(i + ivec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s / 0.97; }
vec4 vor(vec2 p, int k) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float a = 9.0, b = 9.0, id = 0.0, an = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 c = i + ivec2(x, y); vec2 o = vec2(x, y) + 0.14 + 0.72 * vec2(h2(c, k), h2(c, k + 1)) - f; float d = length(o); if (d < a) { b = a; a = d; id = h2(c, k + 2); an = atan(o.y, o.x); } else b = min(b, d); } return vec4(a, b, id, an); }
float ss(float a, float b, float x) { return a < b ? smoothstep(a, b, x) : 1.0 - smoothstep(b, a, x); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
struct Sur { vec3 c; float h, r, m, e; };
vec4 V2(float a, float b) { return vec4(a, b, 0.0, 0.0); }
float arcD(vec2 p, vec2 c, float r, float a0, float a1) { vec2 d = p - c; float a = atan(d.y, d.x), m = (a0 + a1) * 0.5, h = (a1 - a0) * 0.5, q = abs(atan(sin(a - m), cos(a - m))); return q < h ? abs(length(d) - r) : min(length(d - r * vec2(cos(a0), sin(a0))), length(d - r * vec2(cos(a1), sin(a1)))); }
/** 喷漆：每格一个胖笔画（弧勾、闪电、圈点、皇冠、箭头），黑描边、白高光、喷点、往下淌的漆 */
vec4 spray(vec2 K, float k, int sd, float n, float t) {
  vec2 g = K * k * 0.72; ivec2 b = ivec2(floor(g)); vec4 o = vec4(0.0); float top = -1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 c = b + ivec2(x, y); float pri = h2(c, sd + 1); vec2 p = (g - vec2(c) - 0.5 - 0.22 * (vec2(h2(c, sd + 2), h2(c, sd + 3)) - 0.5)) * 1.55; float an = (h2(c, sd + 4) - 0.5) * 0.9; vec2 w = mat2(cos(an), sin(an), -sin(an), cos(an)) * p; int ty = int(h2(c, sd + 5) * 4.99); float d;
    if (ty == 0) d = min(arcD(w, vec2(0.0, -0.22), 0.24, -3.0, 0.9), arcD(w, vec2(0.0, 0.24), 0.24, -2.2, 1.6));
    else if (ty == 1) d = min(min(seg(w, vec2(-0.42, -0.35), vec2(-0.05, 0.12)), seg(w, vec2(-0.05, 0.12), vec2(0.06, -0.14))), seg(w, vec2(0.06, -0.14), vec2(0.42, 0.36)));
    else if (ty == 2) d = min(abs(length(w) - 0.34), length(w) - 0.02);
    else if (ty == 3) { d = seg(w, vec2(-0.4, 0.22), vec2(0.4, 0.22)); d = min(d, min(seg(w, vec2(-0.4, 0.22), vec2(-0.4, -0.3)), seg(w, vec2(0.4, 0.22), vec2(0.4, -0.3)))); d = min(d, min(min(seg(w, vec2(-0.4, -0.3), vec2(-0.18, 0.0)), seg(w, vec2(-0.18, 0.0), vec2(0.0, -0.36))), min(seg(w, vec2(0.0, -0.36), vec2(0.18, 0.0)), seg(w, vec2(0.18, 0.0), vec2(0.4, -0.3))))); }
    else d = min(seg(w, vec2(-0.42, 0.0), vec2(0.4, 0.0)), min(seg(w, vec2(0.4, 0.0), vec2(0.12, -0.28)), seg(w, vec2(0.4, 0.0), vec2(0.12, 0.28))));
    for (int q = 0; q < 2; q++) { float dx = (h2(c, sd + 7 + q) - 0.5) * 0.7, L = 0.3 + 0.35 * h2(c, sd + 11 + q); d = min(d, abs(p.x - dx) + 0.05 + step(p.y, 0.0) * 9.0 + max(p.y - L, 0.0)); }
    float wd = 0.115; if (d < wd + 0.16 && pri > top) { float m = ss(wd + 0.012, wd - 0.012, d), ol = ss(wd + 0.075, wd + 0.05, d) * (1.0 - m); float cc = h2(c, sd + 6); if (m + ol > 0.02) { top = pri; o = vec4(cc < 0.45 ? m : 0.0, ol, cc >= 0.45 && cc < 0.8 ? m : 0.0, cc >= 0.8 ? m : 0.0); } }
  }
  vec4 v = vor(g * 9.0, sd + 31); float dots = ss(0.22, 0.14, v.x) * step(0.8, v.z) * ss(0.5, 0.7, vn(vec3(g * 2.0, 3.0))); if (o.x + o.y + o.z + o.w < 0.1) o.z = dots; return o * ss(1.02, 0.86, t);
}
// 纹样遮罩 x、描边 y、第二色 z、第三色 w。K=(s, 自背脊的有向弧长)，各向同性
vec4 pattern(vec3 P, vec2 K, float t, float n) {
  float k = uPat.y, s = K.x; vec2 q = K * k; int kd = int(uPat.x + 0.5), sd = int(uFm.w); vec3 S = vec3(uFm.w * 1.7);
  if (kd == 1) return V2(ss(0.46, 0.34, t + (n - 0.5) * 0.16), 0.0);
  if (kd == 2) { float w = fbm(vec3(K * k * 0.55, 1.0) + S), x = s * k + (w - 0.5) * 1.5 + 0.55 * abs(t - 0.45), f = abs(fract(x) - 0.5) * 2.0, wd = 0.42 + 0.55 * ss(0.3, 0.85, t) + (h2(ivec2(floor(x), 0), sd) - 0.5) * 0.25; return V2(ss(wd, wd + 0.16, f), 0.0); }
  if (kd == 3) { float x = t * k + (n - 0.5) * 0.5, f = abs(fract(x) - 0.5) * 2.0; return V2(ss(0.48, 0.62, f) * ss(0.02, 0.1, s) * ss(0.95, 0.8, t), 0.0); }
  if (kd == 4) { vec4 v = vor(q * 1.15 + (n - 0.5) * 0.3, sd); float r = 0.17 + 0.17 * v.z; return V2(ss(r + 0.07, r - 0.03, v.x) * ss(0.12, 0.3, v.z) * ss(0.86, 0.62, t), 0.0); }
  if (kd == 5) { vec4 v = vor(q * 0.95 + (n - 0.5) * 0.35, sd); float r = 0.36 + 0.06 * sin(v.w * 3.0 + v.z * 9.0), g = ss(0.13, 0.05, abs(v.x - r)) * ss(0.2, 0.34, vn(vec3(q * 2.2, 3.0))); return V2(g * ss(0.95, 0.72, t), ss(r, r - 0.1, v.x) * 0.5); }
  if (kd == 6 && k > 25.0) { vec2 g = vec2(s * 30.0, K.y * 40.0); float run = h2(ivec2(int(floor(g.x * 0.4)), int(floor(g.y))), sd); g.x *= run < 0.4 ? 0.4 : 1.0; return V2(step(0.52, h2(ivec2(floor(g)), sd + 4)), 0.0); } // 电视雪花
  if (kd == 6) { vec3 p = vec3(q * 0.62, 0.0) + S; float w = fbm(p + 3.3), a = fbm(p + w * 1.4), b = fbm(p * 2.7 + 9.0); return V2(clamp(ss(0.47, 0.6, a) * 0.85 + ss(0.55, 0.66, b) * 0.35, 0.0, 1.0) * ss(1.05, 0.7, t), ss(0.4, 0.33, a) * 0.6); }
  if (kd == 7) { vec4 v = vor(q * 1.1 + (n - 0.5) * 0.4, sd); return V2(ss(0.17, 0.05, v.y - v.x) * ss(1.0, 0.75, t), 0.0); }
  if (kd == 8) { float x = (s - 0.03) / 0.84 * k + 0.32 * (t - 0.45) * (t - 0.45) * 4.0 + (n - 0.5) * 0.16, f = abs(fract(x) - 0.5) * 2.0, w = k > 6.0 ? 0.5 : 0.62; return V2(ss(w - 0.02, w + 0.04, f), ss(0.0, 1.0, 1.0 - abs(f - w + 0.06) / 0.12)); }
  if (kd == 9) { float a = fbm(vec3(P.x * 1.4, P.yz) * k * 0.75 + S), b = fbm(P * k * 2.6 + S); return V2(ss(0.5, 0.525, a + (b - 0.5) * 0.12 - ss(0.5, 0.9, t) * 0.16), 0.0); }
  if (kd == 10) return V2(ss(0.12, 0.92, s + (n - 0.5) * 0.12), 0.0);
  if (kd == 12) { vec2 w = q * 0.8 + 0.5 * (vec2(fbm(vec3(q, 1.0)), fbm(vec3(q, 5.0))) - 0.5); vec4 v = vor(w, sd), u = vor(w * 2.7 + 3.0, sd + 5); float hd = ss(0.42, 0.2, s); return V2(max(ss(0.1, 0.015, v.y - v.x) * (1.0 - 0.45 * hd), ss(0.07, 0.015, u.y - u.x) * 0.4 * step(0.55, u.z) * (1.0 - hd)), 0.0); }
  if (kd == 13) { vec4 v = vor(q * 1.6, sd), u = vor(q * 0.55, sd + 7); float st = ss(0.12, 0.02, v.x) * v.z, r = u.x * 9.0, g = u.z > 0.45 ? exp(-r * r * 1.3) + 0.7 * exp(-abs(r * cos(u.w)) * 7.0 - r * 0.9) + 0.7 * exp(-abs(r * sin(u.w)) * 7.0 - r * 0.9) : 0.0; return V2(clamp(st + g, 0.0, 1.0), 0.0); }
  if (kd == 14) { vec2 g = vec2(s, K.y) * k; vec4 v = vor(g, sd); return V2(ss(0.3, 0.24, abs(v.x - 0.3)) * step(0.3, v.z), 0.0); }
  if (kd == 15) { // 均衡器条的烘焙版，给壳类用；会跳的那一版在 neon.glsl.ts
    float x = s * k, i = floor(x), h = clamp((0.86 - t) / 0.7, 0.0, 1.0), lv = 0.25 + 0.7 * h2(ivec2(int(i), 3), sd), v = h * 9.0; return V2(ss(0.38, 0.3, abs(fract(x) - 0.5)) * ss(0.38, 0.28, abs(fract(v) - 0.5)) * step(floor(v) / 9.0, lv), 0.0); }
  if (kd == 16) { float a = 0.13, f = t - 0.42 - a * sin(s * k * 6.283) * (0.6 + 0.4 * sin(s * 7.0)); return V2(ss(0.05, 0.03, abs(f)) + 0.7 * ss(0.022, 0.01, abs(f - 0.09)), 0.0); }
  if (kd == 17) return spray(vec2(s, abs(K.y)), k, sd, n, t); // 两侧对称，漆才都往下淌
  if (kd == 18) { // 几何色块：斜三角网，一部分两两并成平行四边形，缝是亮的
    vec2 g = mat2(0.906, 0.423, -0.423, 0.906) * vec2(s * 0.82, K.y) * k * 1.25, q = vec2(g.x + g.y * 0.577, g.y * 1.1547); ivec2 i = ivec2(floor(q)); vec2 f = fract(q); bool mg = h2(i, sd + 9) > 0.62, hi = f.x + f.y > 1.0;
    float e = min(min(f.x, f.y), min(1.0 - f.x, 1.0 - f.y)); if (!mg) e = min(e, abs(f.x + f.y - 1.0) * 0.75); float id = h2(i, sd + (hi && !mg ? 21 : 20)), fade = ss(1.02, 0.86, t), wd = 0.03 * clamp(k / 7.0, 0.45, 1.3), px = 0.02 + 0.4 * wd; e = ss(0.0, px, e - wd); // 色块越大缝越细，不然整条鱼像套了网兜
    return vec4(step(id, 0.36) * e, (1.0 - e) * 0.9, step(0.36, id) * step(id, 0.56) * e, step(0.56, id) * step(id, 0.7) * e) * fade; }
  return vec4(0.0);
}
/** 三色上漆。没有强调色时第二色用鳍色 */
vec3 paint(vec3 c, vec4 m, float a) { int kd = int(uPat.x + 0.5); vec3 z = uPat.w > 0.5 ? uAccent : uFin; c = mix(c, uPatC, m.x * a); c = mix(c, z, m.z * a); c = mix(c, mix(uFin, uBack, 0.35), m.w * a); return kd == 17 ? mix(c, vec3(0.012, 0.012, 0.03), m.y * a) : kd == 18 ? mix(c, c * 0.4 + uBack * 0.1, m.y * a) : c; }
Sur skin(vec3 P, vec2 K, vec3 M) {
  Sur o; float s = K.x, t = M.x, n = fbm(P * 7.0 + uFm.w), n2 = fbm(P * 31.0 + uFm.w), n3 = vn(P * 160.0); int pl = int(uFm.y + 0.5);
  float R = 0.06, wob = (n - 0.5) * 0.16 + (n2 - 0.5) * 0.07; vec3 c;
  if (pl == 4) c = K.y > 0.0 ? mix(uBack, uSide, ss(0.3, 0.7, n)) : uBelly * (0.92 + 0.1 * n);
  else if (pl == 3) c = t < 0.5 ? mix(uBack, uSide, ss(0.2, 0.75, abs(P.x) * 1.6 + wob)) : mix(uSide, uBelly, ss(0.5, 0.53, t));
  else { c = mix(uBack, uSide, ss(0.2, 0.44, t + wob)); c = mix(c, uBelly, ss(0.58, 0.82, t + wob * 0.8)); }
  c *= 0.92 + 0.12 * n + 0.08 * n2; float pt = pl == 4 ? (K.y > 0.0 ? 0.3 : 1.0) : pl == 3 ? (t < 0.5 ? 0.3 : 1.0) : t, head = ss(uSk.w, uSk.w * 0.8, s);
  bool live = uGe2.x > 0.5; vec4 pm = live ? vec4(0.0) : pattern(P, K, pt, n); float pv = max(pm.x, max(pm.z, pm.w)) * uPat.z * (pt >= 1.0 ? 0.0 : 1.0); bool hard = uPat.x > 7.5 && uPat.x < 9.5 || uPat.x > 16.5;
  if (uPat.x > 16.5) c = pt >= 1.0 ? c : paint(c, pm, uPat.z); else c = mix(c, uPatC * (0.86 + 0.24 * n2), pv); if (uPat.x > 16.5) {} else if (uPat.x > 7.5 && uPat.x < 8.5) c = mix(c, uAccent, pm.y * uPat.w); else c = mix(c, c * 0.72, pm.y * uPat.z);
  o.h = 0.0009 * (n2 - 0.5) + 0.00035 * (n3 - 0.5); o.r = mix(0.4, 0.24, uSk.x) + 0.1 * (n2 - 0.5); o.m = uSk.x * mix(ss(0.02, 0.42, t), 1.0, 0.25) * (1.0 - pv * (hard ? 0.2 : 0.55)) * mix(1.0, 0.8, head); o.e = 0.0;
  float gm = ss(0.2, 0.32, t) * ss(0.93, 0.84, t), x = M.y;
  if (uFm.z > 0.5) { // 硬骨鱼：鳃盖、前鳃盖、颊纹、侧线
    o.h += 0.0042 * gm * (x < 0.0 ? ss(-0.03, 0.0, x) : ss(0.004, 0.0, x)); float ao = gm * ss(0.013, 0.0, x) * ss(-0.003, 0.002, x); c = mix(c, c * vec3(0.22, 0.14, 0.13), ao * 0.9); c = mix(c, uAccent, uPat.w * 0.45 * gm * ss(-0.02, -0.004, x) * ss(0.0, -0.003, x));
    float x2 = x + uSk.w * 0.3 + 0.02 * sin(t * 9.0); o.h -= 0.0016 * gm * exp(-x2 * x2 * 26000.0); c *= 1.0 - 0.28 * gm * exp(-x2 * x2 * 12000.0);
    float rad = atan(t - uGe.y - 0.02, (s - uGe.x) * 2.2); o.h += 0.0005 * head * sin(rad * 23.0 + n * 14.0 + n2 * 5.0) * ss(0.3, 0.7, n2) * ss(uGe.z * 1.6, uGe.z * 3.0, length(vec2(s - uGe.x, (t - uGe.y) * 0.35)));
    float lt = 0.42 + 0.05 * ss(0.25, 0.75, s) - 0.05 * exp(-pow((s - 0.38) / 0.16, 2.0)), l = abs(t - lt), dash = 0.6 + 0.4 * sin(s * 420.0), lm = ss(uSk.w, uSk.w + 0.03, s) * exp(-l * l * 52000.0 * (0.03 + 0.2)); c *= 1.0 - 0.38 * lm * dash; o.h += 0.0012 * lm * dash;
  }
  if (pl == 1) for (int i = 0; i < 5; i++) { float y = (t - 0.55) / 0.14, d = s - (uSk.w - 0.052 + float(i) * 0.0135 + 0.006 * y * y), k = ss(1.0, 0.85, abs(y)); c *= 1.0 - 0.82 * k * ss(0.0032, 0.0008, abs(d)); o.h -= 0.004 * k * ss(0.004, 0.0, abs(d)); }
  if (pl == 3 && t > 0.6) for (int i = 0; i < 5; i++) { float d = s - (0.17 + float(i) * 0.018), k = ss(0.022, 0.016, abs(abs(P.x) - 0.075 + float(i) * 0.006)); c *= 1.0 - 0.7 * k * ss(0.004, 0.001, abs(d)); o.h -= 0.004 * k * ss(0.005, 0.0, abs(d)); }
  if (pl == 2) { float pk = ss(0.6, 0.7, t) * ss(0.44, 0.36, s) * ss(0.03, 0.08, s), w = sin(t * 150.0 + n * 1.4); o.h += 0.0022 * pk * w; c *= 1.0 - 0.45 * pk * ss(-0.35, -0.95, w); o.r += 0.06; }
  // 嘴线、唇、鼻孔、眼周
  float jm = ss(uGe.w * 1.22, uGe.w * 0.9, s), lp = abs(M.z); c = mix(c, mix(c * 0.8, uAccent, 0.3 * uPat.w), jm * ss(0.011, 0.005, lp)); c *= 1.0 - 0.72 * jm * ss(0.0028, 0.0006, lp); o.h += 0.0016 * jm * ss(0.011, 0.006, lp) - 0.0035 * jm * ss(0.004, 0.0, lp);
  vec2 nz = vec2((s - uGe.x * 0.56) , (t - uGe.y + 0.02) * 0.16); float nd = length(nz) / max(uGe.z * 0.17, 0.0012); if (uGe.x > 0.02) { c *= 1.0 - 0.7 * ss(1.0, 0.5, nd); o.h += 0.0012 * (ss(1.7, 1.2, nd) - 1.8 * ss(1.1, 0.4, nd)); }
  float ey = length(vec2(s - uGe.x, (t - uGe.y) * 0.32)) / uGe.z; c *= 1.0 - 0.35 * ss(1.9, 1.1, ey);
  if (uFl.w > 0.5) for (int i = 0; i < 2; i++) { vec2 d = i == 0 ? vec2(s - 0.68, (t - 0.34) * 0.36) : vec2(s - 0.5, (t - 0.3) * 0.36); float r = length(d) / (i == 0 ? 0.042 : 0.03); c = mix(c, mix(uAccent, vec3(0.9, 0.86, 0.7), 0.35), ss(1.0, 0.9, r)); c = mix(c, vec3(0.012, 0.014, 0.03), ss(0.76, 0.68, r)); c = mix(c, uAccent * 1.1 + 0.05, ss(0.34, 0.26, r) * ss(0.0, 0.1, r)); if (uSk.y > 5.5) o.e += ss(1.0, 0.9, r) * ss(0.7, 0.78, r); }
  if (uFm.x > 0.5) { // 骨甲：五列纵棱，横向叠板
    float f = t * 5.0 + 0.5, a = abs(fract(f) - 0.5) * 2.0, cx = s * 26.0 + floor(f) * 0.5, b = fract(cx), g = max(ss(0.09, 0.0, b), ss(0.93, 1.0, a) * 0.8), k = ss(uSk.w * 0.25, uSk.w * 0.5, s); vec3 bc = mix(uAccent, vec3(0.33, 0.3, 0.25), 0.45) * (0.65 + 0.4 * n2 + 0.2 * (1.0 - a)); c = mix(c, bc, 0.72 * k); c *= 1.0 - 0.7 * g * k; o.h += k * (0.004 * (1.0 - a) * (1.0 - 0.6 * b) - 0.005 * g); o.r = mix(o.r, 0.42, k); o.m = mix(o.m, 0.25 + 0.5 * uSk.x, k); }
  if (uFl.x > 0.5) { vec2 q = K * 9.0 + 0.7 * (vec2(fbm(P * 11.0), fbm(P * 11.0 + 5.0)) - 0.5) * 2.0; vec4 v = vor(q, 3), u = vor(q * 2.6, 11); float cr = max(ss(0.13, 0.02, v.y - v.x), 0.5 * ss(0.12, 0.02, u.y - u.x) * step(0.4, u.z)), hot = ss(0.3, 0.62, fbm(P * 4.0 + 2.0)); c = mix(c, vec3(0.022, 0.018, 0.017) * (0.7 + n2), 0.82); c = mix(c, vec3(0.9, 0.2, 0.02), cr * hot); o.e = max(o.e, cr * (0.18 + 0.9 * hot)); o.h += 0.004 * (ss(0.0, 0.22, v.y - v.x) - 1.0) + 0.0016 * n2; o.r = mix(0.78, 0.5, cr); o.m *= 0.2; }
  if (uFl.y > 0.5) { float f = ss(0.52, 0.16, t + (n - 0.5) * 0.35), g = ss(0.35, 0.7, n2); c = mix(c, vec3(0.66, 0.8, 0.9), f * (0.55 + 0.4 * g)); o.h += 0.0018 * f * n2; o.r = mix(o.r, 0.55 - 0.3 * g, f); o.m *= 1.0 - 0.7 * f; }
  if (uSk.z > 0.0) { // 巨物的皮：旧伤、藤壶印、水渍
    float b = uSk.z; for (int i = 0; i < 9; i++) { vec2 a = vec2(0.16 + 0.68 * h2(ivec2(i, 1), 5), (h2(ivec2(i, 2), 5) - 0.5) * 0.4), dr = vec2(cos(float(i) * 2.4), sin(float(i) * 2.4) * 0.7) * (0.03 + 0.09 * h2(ivec2(i, 3), 5)); float d = seg(K + vec2(0.0, (n - 0.5) * 0.03), a - dr, a + dr); float w = 0.0012 + 0.0016 * h2(ivec2(i, 4), 5); c = mix(c, uBelly * 0.55 + vec3(0.12, 0.1, 0.09), b * 0.7 * ss(w * 1.6, w * 0.4, d)); o.h -= 0.0012 * b * ss(w * 2.0, 0.0, d); }
    float cl = ss(0.52, 0.72, fbm(P * 9.0 + 4.0)); vec4 v = vor(K * 120.0, 21); float br = cl * b * step(0.42, v.z) * ss(0.42, 0.3, v.x); c = mix(c, vec3(0.42, 0.39, 0.33) * (0.6 + 0.8 * ss(0.05, 0.3, v.x)), br * 0.85); o.h += 0.0011 * br * ss(0.42, 0.2, v.x) * ss(0.02, 0.12, v.x); o.r = mix(o.r, 0.8, br);
    c *= 1.0 - 0.3 * b * ss(0.45, 0.75, fbm(P * vec3(14.0, 5.0, 14.0) + 1.0)); o.r += b * 0.12 * (n - 0.3); o.m *= 1.0 - 0.5 * b * ss(0.4, 0.7, n); }
  if (uFl.z > 0.5) { float up = ss(0.62, 0.1, t + (n - 0.5) * 0.5), m = up * ss(0.34, 0.56, fbm(P * 13.0 + 2.0)); vec3 mc = mix(vec3(0.028, 0.055, 0.014), vec3(0.1, 0.15, 0.03), n2 * n3 * 2.0); c = mix(c, mc, m * 0.92); o.h += m * 0.0022 * (0.4 + n3 + n2); o.r = mix(o.r, 0.92, m); o.m *= 1.0 - m; o.e *= 1.0 - m; }
  int gk = int(uSk.y + 0.5);
  if (gk == 1) { // 发光点：本来就有斑点的鱼让斑心亮；另在体侧下缘排一列圆灯，疏密大小随鱼而变，不再是一口拉链牙
    int kd = int(uPat.x + 0.5); float e = kd == 4 || kd == 13 ? pm.x * 0.75 : 0.0, r0 = fract(uFm.w * 7.31), n_ = 9.0 + floor(r0 * 8.0), x3 = s * n_, i_ = floor(x3); vec2 q = vec2((fract(x3) - 0.5) / n_, (t - 0.6 - 0.12 * r0 - 0.05 * sin(s * 6.0 + r0 * 9.0)) * 0.24);
    float d_, rr = 0.0075 + 0.0075 * h2(ivec2(int(i_), 5), int(uFm.w * 91.0)) * ss(0.95, 0.4, s); d_ = length(q); e = max(e, ss(rr, rr * 0.55, d_) * ss(0.1, 0.16, s) * ss(0.9, 0.82, s)); o.e = max(o.e, e); c = mix(c, vec3(0.03), ss(rr * 1.7, rr * 1.3, d_) * ss(rr * 0.9, rr * 1.1, d_) * 0.6); }
  if (gk == 2) { float l = abs(t - 0.45 - 0.04 * sin(s * 5.0)); float e = exp(-l * l * 2600.0) + 0.1 * exp(-l * l * 160.0); o.e = max(o.e, e * ss(0.06, 0.16, s)); }
  if (gk == 3) o.e = max(o.e, ss(0.56, 0.9, t) * (0.55 + 0.6 * n) * ss(0.04, 0.2, s) * ss(0.95, 0.75, s));
  if (gk == 5) o.e = max(o.e, 0.22 + 0.78 * ss(0.3, 0.75, n) * (0.6 + 0.6 * n2));
  if (gk == 6 && !live) o.e = max(o.e, uPat.x < 0.5 ? ss(0.5, 0.62, n) : uPat.x > 5.5 && uPat.x < 6.5 && uPat.y > 25.0 ? (1.0 - pm.x) * 0.35 : uPat.x > 17.5 ? (pm.y * ss(0.9, 0.7, pt) * 0.6 + 0.1 * pm.x) * min(1.0, 9.0 / uPat.y) : uPat.x > 16.5 ? pm.x + 0.45 * pm.z : pm.x * (uPat.x < 3.5 || uPat.x > 7.5 && uPat.x < 10.5 ? 0.3 : 1.0)); // 条纹、色带占去半个身子，亮度只给三成，黑夜里才不会糊成一团白
  o.c = c; return o;
}
Sur fin(vec3 P, vec2 K, vec3 M) {
  Sur o; float u = K.x, v = K.y, st = M.y, seed = M.z, n = fbm(P * 22.0 + 3.0), x = u * M.x; o.e = 0.0;
  float br = st < 0.5 || st > 2.5 ? 1.0 : 0.0; x += br * 0.0; float f0 = abs(fract(x) - 0.5) * 2.0, f1 = abs(fract(x * 2.0 + 0.5) - 0.5) * 2.0, f2 = abs(fract(x * 4.0) - 0.5) * 2.0;
  float r0 = ss(0.62, 0.95, f0), r1 = ss(0.6, 0.95, f1), r2 = ss(0.55, 0.95, f2), ray = st > 0.5 && st < 1.5 ? ss(0.74, 0.96, f0) : mix(r0, r1, ss(0.32, 0.5, v)); if (br > 0.5) ray = mix(ray, r2, ss(0.66, 0.82, v)); float sg = 0.5 + 0.5 * sin(v * (st > 0.5 && st < 1.5 ? 0.0 : 130.0));
  // 鳍根接着身上的颜色与纹样，缘不齐地过渡到鳍色
  vec3 root = mix(mix(uBack, uSide, ss(0.2, 0.44, seed)), uBelly, ss(0.58, 0.82, seed)); int kr = int(uPat.x + 0.5); if (kr == 9 || kr == 8 || kr == 10 || kr == 2) root = mix(root, uPatC, pattern(P, vec2(P.z + 0.5, P.y), seed, fbm(P * 7.0 + uFm.w)).x * uPat.z);
  float rk = ss(0.03, 0.24, v + (n - 0.5) * 0.16 - 0.05 * f1); vec3 c = mix(root * (0.72 + 0.28 * ss(0.0, 0.1, v)), uFin, rk); c *= 0.78 + 0.44 * n; c = mix(c, c * 0.5 + uBelly * 0.1, ray * 0.5); c *= 1.0 - 0.18 * ray * sg * br;
  float mg = ss(0.8, 0.92, v + (n - 0.5) * 0.06); c = mix(c, uPat.w > 0.5 ? uAccent : c * 0.55, mg * (uPat.w > 0.5 ? 0.9 : 0.5));
  int kd = int(uPat.x + 0.5); float pm = 0.0; if (kd == 4 || kd == 5 || kd == 6 || kd == 13) { vec4 w = vor(vec2(P.z, P.y + P.x) * uPat.y * 1.3, 9); pm = ss(0.34, 0.24, w.x) * step(0.35, w.z); } else if (kd == 2 || kd == 8 || kd == 3) { pm = ss(0.52, 0.68, abs(fract(v * 3.2 + n * 0.3) - 0.5) * 2.0) * 0.8; if (kd == 8) pm = 0.0; } else if (kd == 14 || kd == 12) pm = pattern(P, vec2(P.z + 0.5, P.y + P.x), 0.3, n).x; else if (kd >= 17 && st < 2.5) { vec4 q = pattern(P, vec2(P.z + 0.5, P.y + P.x * 0.6), 0.3, n); c = paint(c, q, uPat.z * 0.7 * ss(0.05, 0.3, v)); pm = kd == 18 ? q.y : q.x; }
  if (kd < 17) c = mix(c, uPatC, pm * uPat.z * 0.75);
  float a = mix(1.0, st > 2.5 ? 0.36 : 0.5, ss(0.06, 0.6, v)); a = mix(a, st > 2.5 ? 0.7 : 0.92, ray); float fr = 0.965 - 0.1 * vn(vec3(x * 2.0, seed, 1.0)) - 0.05 * vn(vec3(x * 9.0, seed, 4.0)); a *= ss(fr + 0.012, fr - 0.015, v); // 梢部参差
  if (st > 0.5 && st < 1.5) a *= 1.0 - 0.9 * ss(0.9, 0.98, v) * (1.0 - ray);
  if (st > 3.5) { // 羽翼：三层叠羽
    float ly = v * 3.0, li = floor(ly), fu = u * (9.0 + 3.0 * li) + li * 0.5, ff = abs(fract(fu) - 0.5) * 2.0, tp = fract(ly); c = mix(uFin, uBack, 0.35 * li / 2.0) * (0.75 + 0.35 * n); c *= 0.62 + 0.45 * ss(1.0, 0.5, ff) + 0.12 * sin(u * 260.0); c = mix(c, uPat.w > 0.5 ? uAccent : uBelly, 0.65 * ss(0.62, 0.95, tp - ff * ff * 0.35)); c *= 1.0 - 0.45 * ss(0.12, 0.0, tp); a = li > 1.5 ? ss(0.0, 0.08, 1.0 - 0.42 * ff * ff - tp + 0.02) : 1.0; ray = ss(0.12, 0.0, ff); }
  o.c = c; o.h = 0.0011 * ray + 0.0004 * n; o.r = 0.36 + 0.2 * n; o.m = a; int gk = int(uSk.y + 0.5); if (gk == 5) o.e = 0.35 * ray + 0.3 * mg; if (gk == 6) o.e = kd >= 15 ? max(pm * 0.6, mg * (0.35 + 0.65 * ray) * 0.8) : pm; if (gk == 2) o.e = mg * 0.8; if (gk == 1) o.e = mg * ray * 0.6; if (uFl.x > 0.5) { o.e = max(o.e, ss(0.35, 1.0, v) * (0.35 + 0.65 * ray) * ss(0.35, 0.65, n)); o.c = mix(o.c, vec3(0.03), 0.6); } if (uFl.y > 0.5) o.c = mix(o.c, vec3(0.7, 0.84, 0.94), 0.45 * ray + 0.4 * mg);
  return o;
}
Sur eye(vec2 K, vec3 M) {
  Sur o; float r = length(K), a = atan(K.y, K.x); int kd = int(M.y + 0.5); o.h = 0.0; o.r = 0.045; o.m = 0.0; o.e = 0.0;
  float fb = vn(vec3(a * 9.0, r * 4.0, 2.0)) * 0.6 + vn(vec3(a * 26.0, r * 6.0, 7.0)) * 0.4, pr = 0.46, d = r; if (kd == 1) d = length(K * vec2(0.72, 1.7)); if (kd == 2) d = length(max(abs(K) - vec2(0.1, 0.44), 0.0)) + 0.24; if (kd == 0) d = length(K * vec2(1.0, 0.92) + vec2(0.0, 0.03 * M.x));
  vec3 hot = uEyeC / max(max(uEyeC.r, max(uEyeC.g, uEyeC.b)), 0.05), ey = mix(uEyeC, hot * 0.9, 0.6), ir = ey * (0.6 + 0.65 * fb) * mix(1.2, 0.62, ss(pr, 0.84, r)); ir = mix(ir, ey * 1.35 + 0.12, 0.7 * ss(pr + 0.1, pr + 0.03, d)); ir *= 1.0 - 0.32 * ss(0.1, 0.75, K.x); // 上缘被眼眶压暗
  vec3 c = mix(vec3(0.004, 0.006, 0.012) + ey * 0.05 * ss(0.05, -0.35, K.x), ir, ss(pr - 0.02, pr + 0.025, d)); c = mix(c, uBack * 0.12, ss(0.78, 0.9, r)); if (kd == 3) c = mix(vec3(0.006), uEyeC * 0.25, ss(0.4, 1.0, r));
  float gl = max(ss(0.17, 0.13, length(K - vec2(0.3, -0.2 * M.x))), 0.75 * ss(0.085, 0.055, length(K - vec2(-0.24, 0.24 * M.x)))); // 大小两点高光：什么光线下眼睛都是活的
  o.m = 0.35 * ss(pr, pr + 0.05, d) * ss(0.86, 0.78, r); o.r = mix(0.045, 0.4, ss(0.88, 1.0, r)); if (int(uSk.y + 0.5) == 4) { o.e = ss(pr - 0.02, pr + 0.06, d) * ss(0.92, 0.75, r); } if (kd == 4) o.e = 1.0; o.c = mix(c, vec3(1.0), gl); o.m *= 1.0 - gl; o.e *= 1.0 - gl; o.r = mix(o.r, 0.35, gl); return o;
}
Sur other(int mt, vec3 P, vec2 K, vec3 M) {
  Sur o; float n = fbm(P * 40.0), n2 = vn(P * 190.0), n0 = fbm(P * 9.0 + uFm.w); o.h = 0.0; o.r = 0.5; o.m = 0.0; o.e = 0.0; o.c = vec3(0.5); int k = int(M.x + 0.5);
  if (mt == 3) { o.c = mix(vec3(0.42, 0.15, 0.13), vec3(0.012, 0.004, 0.005), ss(0.12, 0.8, K.x)) * (0.7 + 0.5 * n); o.h = 0.0014 * sin(K.x * 46.0) * ss(0.7, 0.3, K.x); o.r = 0.25; }
  else if (mt == 4) { float x = K.x; if (k == 1) { o.c = mix(vec3(0.5, 0.42, 0.28), vec3(0.86, 0.83, 0.74), ss(0.0, 0.5, x)); o.r = 0.22; } else if (k == 3) { o.c = vec3(0.03, 0.028, 0.03) + 0.05 * n; o.r = 0.25; } else { vec3 a = k == 2 ? vec3(0.55, 0.5, 0.4) : mix(uAccent, vec3(0.3, 0.24, 0.17), 0.55); o.c = mix(a * 0.45, mix(a, vec3(0.85, 0.8, 0.68), 0.5), ss(0.05, 0.95, x)) * (0.7 + 0.5 * n); float g = sin(x * 60.0 + n * 3.0); o.h = 0.0012 * g; o.c *= 0.9 + 0.12 * g; o.r = 0.34; } if (uSk.y > 4.5 && uSk.y < 5.5 && k != 1) o.e = 0.5 * x; }
  else if (mt == 5) {
    if (k == 0) { float t = M.y; vec4 pm = pattern(P, K, 0.3, n0); o.c = mix(mix(uBack, uSide, ss(0.35, 0.7, n0 + t * 0.3)), uBelly, ss(0.55, 0.75, t)); o.c = uPat.x > 16.5 ? paint(o.c, pm, uPat.z * ss(0.8, 0.6, t)) : mix(o.c, uPatC, pm.x * uPat.z * ss(0.7, 0.5, t)); vec4 v = vor(K * 60.0, 5); float g = ss(0.4, 0.1, v.x) * step(0.35, v.z) * ss(0.7, 0.4, t); o.h = 0.0034 * g + 0.002 * n; o.c *= 0.72 + 0.4 * n + 0.25 * g; o.c = mix(o.c, uAccent, 0.35 * uPat.w * ss(0.55, 0.9, M.z)); o.r = 0.36 + 0.2 * n; o.m = uSk.x * 0.5; if (int(uSk.y + 0.5) == 6) o.e = pm.x; if (int(uSk.y + 0.5) == 5) o.e = 0.3 + 0.6 * n0; }
    else if (k == 1) { // 龟甲盾片：M.y 距盾缝、M.z 盾内半径
      float a1 = 9.0, a2 = 9.0, a_ = 0.0; for (int i = 0; i < 37; i++) { vec2 q; if (i < 5) q = vec2(0.0, -0.8 + 0.4 * float(i)); else if (i < 13) { int j = i - 5; q = vec2(j < 4 ? 0.56 : -0.56, -0.6 + 0.4 * float(j % 4)); } else { float w = (float(i - 13) + 0.5) / 24.0 * 6.28318; q = vec2(sin(w), -cos(w)) * 1.04; } float e = length((K - q) * vec2(1.0, 1.12)); if (e < a1) { a2 = a1; a1 = e; a_ = float(i); } else a2 = min(a2, e); }
      float d = a2 - a1; vec2 tm = vec2(d, a1 * 2.6); o.c = mix(uBack, uSide, ss(0.2, 0.75, n0 + 0.35 * (1.0 - tm.y))); if (M.y < 0.0) o.c = uBelly * (0.75 + 0.3 * n0); vec4 pm = pattern(P, K, 0.3, n0); if (uPat.x > 17.5 && M.y >= 0.0) { float id = h2(ivec2(int(a_), 7), 5 + int(uFm.w * 31.0)); pm = vec4(step(id, 0.34), 0.0, step(0.34, id) * step(id, 0.62), step(0.62, id) * step(id, 0.8)); } o.c = uPat.x > 16.5 ? paint(o.c, pm, uPat.z) : mix(o.c, uPatC, pm.x * uPat.z); o.c *= 0.66 + 0.06 * sin(tm.y * 34.0) + 0.4 * n; if (M.y > 0.0 && uPat.x < 16.5) o.c = mix(o.c, uAccent, uPat.w * 0.6 * ss(0.62, 0.85, vn(vec3(atan(K.y, K.x) * 0.0 + tm.y * 2.0, n0 * 6.0, a1 * 30.0))) * ss(0.0, 0.2, d)); float g = ss(0.09, 0.0, d); o.c = mix(o.c, mix(uBelly, uBack, 0.7) * 0.55, g); o.h = -0.006 * g + 0.0011 * sin(tm.y * 36.0) + 0.002 * n; o.r = 0.32 + 0.2 * n; o.m = uSk.x * 0.5; if (int(uSk.y + 0.5) == 6) o.e = uPat.x > 17.5 ? g * 0.9 : max(pm.x, g * 0.8); if (int(uSk.y + 0.5) == 5) o.e = g; }
    else { // 鹦鹉螺：火焰纹自脐向外
      float x = K.x, y = K.y, w = fbm(vec3(x * 5.0, y * 3.0, 1.0)), f = abs(fract(x * uPat.y * 1.25 + (w - 0.5) * 1.1 + 0.25 * y * y) - 0.5) * 2.0, m = ss(0.42 + 0.35 * y, 0.62 + 0.35 * y, f) * ss(M.y, M.y - 0.12, x); o.c = mix(mix(uSide, uBelly, ss(0.2, 0.9, y)), uPatC, m * max(uPat.z, 0.2) * step(0.5, uPat.x)); if (uPat.x > 14.5) { m = 0.0; vec4 q = pattern(P, vec2(x, y * 0.35), 0.16 + 0.74 * (1.0 - y), n0); o.c = mix(uSide, uBelly, ss(0.2, 0.9, y) * 0.6); o.c = uPat.x > 16.5 ? paint(o.c, q, uPat.z) : mix(o.c * (1.0 - 0.45 * uPat.z * ss(0.9, 0.7, y)), uPatC, q.x * uPat.z); m = uPat.x > 17.5 ? q.y : q.x; } o.c *= 0.86 + 0.2 * n0; float gr = sin(x * 220.0); o.h = 0.0006 * gr + 0.001 * n0; o.c *= 0.96 + 0.05 * gr; o.r = 0.2 + 0.12 * n; o.m = uSk.x * 0.55; if (int(uSk.y + 0.5) == 6) o.e = m; if (int(uSk.y + 0.5) == 5) o.e = 0.3 + 0.5 * n0; } }
  else if (mt == 6) { vec3 p = k == 0 ? vec3(0.62, 0.16, 0.2) : k == 1 ? vec3(0.75, 0.36, 0.1) : k == 2 ? vec3(0.62, 0.52, 0.34) : k == 3 ? vec3(0.3, 0.14, 0.42) : vec3(0.16, 0.36, 0.3); vec4 v = vor(vec2(K.x * M.y, K.y * M.z), 3); o.c = mix(p * 0.55, mix(p, vec3(0.9, 0.85, 0.75), 0.45), ss(0.35, 1.0, K.x)) * (0.65 + 0.6 * n); float d = ss(0.35, 0.1, v.x); o.c = mix(o.c, vec3(0.85, 0.78, 0.62), d * 0.45); o.h = 0.0022 * d + 0.0015 * n; o.r = 0.8; }
  else if (mt == 7) { o.c = mix(vec3(0.02, 0.045, 0.01), vec3(0.11, 0.17, 0.035), n * 0.7 + 0.5 * K.x) * (0.6 + 0.6 * n2); o.h = 0.003 * n2; o.r = 0.9; }
  else if (mt == 8) { vec3 a = k == 1 ? mix(uAccent, vec3(0.7, 0.88, 0.95), 0.92) : mix(uAccent, vec3(0.35, 0.8, 0.85), 0.35); float ed = ss(0.16, 0.0, abs(fract(K.y * 6.0 + 0.5) - 0.5)); o.c = mix(a * 0.35, a, ss(0.0, 0.8, K.x)) * (0.75 + 0.5 * n); o.c = mix(o.c, vec3(0.92, 0.97, 1.0), ed * 0.5); o.e = k == 1 ? 0.0 : 0.03 + 0.2 * K.x * K.x + 0.16 * ed; o.r = 0.12 + 0.2 * n; o.h = 0.0008 * n; o.m = 0.1; }
  else if (mt == 9) { float y = K.y * M.y, pk = floor(y), f = fract(y), id = h2(ivec2(int(pk), int(floor(K.x * 2.3 + pk * 0.37))), 3), gr = fbm(vec3(K.x * 7.0, y * 9.0, pk)), g = ss(0.08, 0.0, min(f, 1.0 - f)); o.c = mix(vec3(0.17, 0.1, 0.06), vec3(0.42, 0.28, 0.17), gr * 0.8 + id * 0.35) * (0.7 + 0.4 * id); float pj = mod(pk, 5.0); o.c = mix(o.c, pj < 1.0 ? vec3(0.8, 0.72, 0.55) : pj < 3.0 ? vec3(0.03, 0.34, 0.4) : vec3(0.8, 0.15, 0.09), ss(0.36, 0.5, gr * 0.55 + n * 0.45) * 0.85); o.c = mix(o.c, vec3(0.06, 0.13, 0.03), ss(0.56, 0.74, n0) * 0.7); /* 沉船也是条花船：漆皮剥了一半，底下露木头 */ o.c *= 1.0 - 0.75 * g; o.h = -0.004 * g + 0.0016 * gr; vec4 v = vor(vec2(K.x, K.y) * 34.0, 8); float b = ss(0.55, 0.7, n0 + 0.1 * v.z) * ss(0.4, 0.25, v.x); o.c = mix(o.c, vec3(0.45, 0.42, 0.36), b * 0.8); o.h += 0.002 * b; o.r = 0.8; }
  else if (mt == 10) { o.c = vec3(0.8, 0.85, 0.75); if (k > 1) { float b = abs(K.x - 0.5) * 2.0; o.c = k == 3 ? vec3(0.95) : b < 0.16 ? vec3(0.97) : b < 0.58 ? (K.x < 0.5 ? vec3(1.0, 0.16, 0.1) : vec3(0.02, 0.55, 0.85)) : b < 0.76 ? vec3(0.97) : vec3(1.0, 0.72, 0.04); o.r = 0.22; return o; } o.e = k == 1 ? (0.35 + 0.65 * ss(0.75, 0.2, abs(fract(K.y * 8.0) - 0.5) * 2.0)) * ss(1.0, 0.85, abs(K.x - 0.5) * 2.0) : 0.75 + 0.35 * n; if (k == 1) o.c = mix(vec3(0.05, 0.03, 0.02), vec3(0.9, 0.4, 0.15), o.e); o.r = 0.25; }
  else if (mt == 11) { // 腕足：外侧带体色，内侧浅，两列吸盘
    float ins = ss(0.3, 0.62, cos((K.y - M.y) * 6.28318)), x = K.x, sz = M.z; vec4 pm = pattern(P, vec2(K.x * 0.6, K.y * 0.12), 0.3, n0); o.c = mix(mix(uBack, uSide, ss(0.3, 0.7, n0)), uPatC, (uPat.x > 14.5 && uPat.x < 16.5 ? 0.0 : pm.x) * uPat.z * 0.8); o.c = mix(o.c, uBelly, ins) * (0.75 + 0.45 * n); float yy = (fract(K.y - M.y + 0.5) - 0.5) * 6.28318, cc = 1e3; for (int i = 0; i < 2; i++) { float xx = x * sz + float(i) * 0.5; cc = min(cc, length(vec2(fract(xx) - 0.5, (yy - (float(i) - 0.5) * 0.7) * 0.95))); } float rg = ss(0.44, 0.36, cc) * ins; o.c = mix(o.c, uBelly * 1.08 + 0.03, rg * 0.7); o.c *= 1.0 - 0.6 * ss(0.22, 0.1, cc) * ins; o.h = 0.003 * rg - 0.005 * ss(0.24, 0.05, cc) * ins + 0.0012 * n; o.r = 0.32; if (int(uSk.y + 0.5) == 6) o.e = pm.x; if (int(uSk.y + 0.5) == 5) o.e = 0.25 + 0.5 * x; if (int(uSk.y + 0.5) == 1) o.e = rg * 0.8; if (int(uSk.y + 0.5) == 2) o.e = ss(0.9, 1.0, cos((K.y - M.y + 0.5) * 6.28318)); }
  else if (mt == 12) { vec3 a = k == 1 ? mix(uFin, uAccent, 0.5) : k == 2 ? vec3(0.62, 0.6, 0.55) : mix(uBack, uAccent, 0.4); o.c = mix(a * 0.5, mix(a, uBelly, 0.25) * 1.15, K.x) * (0.75 + 0.5 * n); o.r = 0.4; if (int(uSk.y + 0.5) == 5) o.e = 0.3 + 0.6 * K.x; }
  else if (mt == 13) { o.c = vec3(0.95, 0.62, 0.22) * (0.7 + 0.4 * n); o.m = 0.95; o.r = 0.24 + 0.2 * n; o.h = 0.0012 * n2; if (k == 1) { o.e = 1.0; o.c = vec3(1.0, 0.9, 0.6); o.m = 0.0; } }
  else if (mt == 14) { float hol = fbm(vec3(K * 7.0, 2.0)), w = 0.5 + 0.5 * sin(K.x * 300.0) * sin(K.y * 300.0); o.c = vec3(0.34, 0.31, 0.25) * (0.5 + 0.7 * n0) * (0.9 + 0.12 * w); o.c = mix(o.c, vec3(0.05, 0.08, 0.03), ss(0.5, 0.7, n0) * 0.6); o.m = ss(0.64, 0.6, hol + 0.35 * ss(0.75, 1.0, K.y)); o.h = 0.0006 * w; o.r = 0.9; }
  else { // 水母伞：辐管、缘膜、内脏
    float a = K.y, v = K.x, rays = M.x, f = abs(fract(a * rays) - 0.5) * 2.0, r = rays < 0.5 ? 0.0 : ss(0.86, 0.98, f), mg = ss(0.86, 0.97, v); vec4 pm = pattern(P, vec2(v * 0.5, a), 0.3, n0); o.c = mix(uBack, uSide, ss(0.1, 0.8, v)) * (0.8 + 0.4 * n0); o.c = uPat.x > 16.5 ? paint(o.c, pm, uPat.z) : mix(o.c, uPatC, pm.x * uPat.z); o.c = mix(o.c, uAccent, mg * 0.7 + r * 0.35); o.m = clamp(0.3 + 0.3 * r + 0.45 * mg + 0.25 * n0 + 0.4 * pm.x * uPat.z, 0.0, 1.0) * M.y; o.h = 0.002 * r; o.r = 0.12; int gk = int(uSk.y + 0.5); o.e = gk == 0 ? 0.0 : gk == 6 ? pm.x : gk == 5 ? 0.3 + 0.5 * n0 + 0.4 * r : gk == 2 ? r : gk == 1 ? mg * ss(0.5, 0.9, sin(a * 6.28318 * rays * 2.0)) : 0.3 * r + mg; if (uPat.x > 17.5 && uPat.y > 14.0) { // 镜球：一圈圈小方镜，每片朝向不同、颜色不同，缝是暗的
      vec2 g = vec2(v * 15.0, 0.0); float row = floor(g.x), nc = max(6.0, floor(44.0 * sin((row + 0.5) / 15.0 * 2.45))); g.y = a * nc; vec2 q = abs(fract(g) - 0.5); float id = h2(ivec2(int(row), int(floor(g.y))), 9), i2 = h2(ivec2(int(row), int(floor(g.y))), 21), tl = ss(0.47, 0.43, max(q.x, q.y));
      vec3 mc = id < 0.4 ? vec3(0.93, 0.95, 1.0) : id < 0.58 ? uSide : id < 0.74 ? uFin : id < 0.9 ? uAccent : uBack; o.c = mix(vec3(0.02, 0.02, 0.05), mc * (0.55 + 0.6 * i2), tl); o.m = 0.96 * M.y; o.r = 0.08; o.h = 0.006 * (i2 - 0.5) * tl * (fract(g.x) + fract(g.y)); o.e = tl * step(0.86, i2); } }
  return o;
}
void main() {
  int mt = int(vMat + 0.5); Sur S; float hh[3]; vec3 dx = dFdx(vP), dy = dFdy(vP), mx = dFdx(vM), my = dFdy(vM); vec2 kx = dFdx(vK), ky = dFdy(vK);
  for (int i = 0; i < 3; i++) {
    vec3 P = vP + (i == 1 ? dx : i == 2 ? dy : vec3(0.0)), M = vM + (i == 1 ? mx : i == 2 ? my : vec3(0.0)); vec2 K = vK + (i == 1 ? kx : i == 2 ? ky : vec2(0.0));
    Sur o; if (mt == 0) o = skin(P, K, M); else if (mt == 1) o = fin(P, K, M); else if (mt == 2) o = eye(K, M); else o = other(mt, P, K, M); hh[i] = o.h; if (i == 0) S = o;
  }
  vec2 g = -vec2((hh[1] - hh[0]) / max(length(dx), 1e-6), (hh[2] - hh[0]) / max(length(dy), 1e-6)) * 1.5; g /= sqrt(1.0 + dot(g, g));
  o0 = vec4(sqrt(clamp(S.c, 0.0, 1.0)), clamp(S.e, 0.0, 1.0)); o1 = vec4(clamp(g * 0.5 + 0.5, 0.008, 1.0), clamp(S.r, 0.03, 1.0), clamp(S.m, 0.0, 1.0));
}`;
/** 第二遍：把岛边缘向外扩几个像素，免得多级纹理渗进背景 */
export const PAD_FS = /* glsl */ `
precision highp float; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; uniform sampler2D a, b; uniform vec3 uBase;
void main() { ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(a, 0) - 1; vec4 B = texelFetch(b, p, 0); if (B.r > 0.0) { o0 = texelFetch(a, p, 0); o1 = B; return; }
  for (int r = 1; r < 9; r++) for (int i = 0; i < 8; i++) { ivec2 q = p + r * ivec2(i == 0 || i == 4 || i == 5 ? 1 : i == 1 || i == 6 || i == 7 ? -1 : 0, i == 2 || i == 4 || i == 6 ? 1 : i == 3 || i == 5 || i == 7 ? -1 : 0); q = clamp(q, ivec2(0), m); vec4 C = texelFetch(b, q, 0); if (C.r > 0.0) { o0 = texelFetch(a, q, 0); o1 = C; return; } }
  o0 = vec4(sqrt(uBase), 0.0); o1 = vec4(0.5, 0.5, 0.5, 0.0); }`;
