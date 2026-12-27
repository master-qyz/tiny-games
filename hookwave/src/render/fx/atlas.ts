// 粒子图集：启动时用 GPU 画进一张纹理数组。通道含义统一：R 形状遮罩，G 明暗或核心，B 消散次序（0 先没），A 高光或描边。
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { POP } from './atlas_pop';

export const TEX = {
  soft: 0, puff: 1, drops: 2, sheet: 3, bead: 4, foam: 5, streak: 6, splat: 7, pow: 8, swoosh: 9, vinyl: 10, flame: 11, spark: 12, note: 13, scale: 14, echo: 15,
  bubble: 16, frost: 17, sliver: 18, crack: 19, half: 20, spiral: 21, glint: 22, eqr: 23, notes2: 24, lines: 25,
  gThunder: 26, gIce: 27, gWater: 28, gFire: 29, gWind: 30, gBlood: 31, gInk: 32, gGold: 33, gSpirit: 34, gSound: 35, gIron: 36, gWood: 37, spray: 38, ripple: 39,
  star: 40, bang: 41, rays: 42, heart: 43, cross: 44, cone: 45,
} as const;
export const TEX_N = 46;

const FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform float uLayer;
float h1(uvec2 q){ q = q * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n) / 4294967295.0; }
float hc(vec2 c, float s){ return h1(uvec2(ivec2(c) + 4096 + int(s) * 131)); }
vec2 h2(vec2 c, float s){ return vec2(hc(c, s), hc(c, s + 7.0)); }
// 周期噪声：per 为整数周期，0 表示不循环
float vn(vec2 p, float per, float s){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.0-15.0)+10.0); vec2 j = i + 1.0; if (per > 0.0) { i = mod(i, per); j = mod(j, per); }
  return mix(mix(hc(i, s), hc(vec2(j.x, i.y), s), f.x), mix(hc(vec2(i.x, j.y), s), hc(j, s), f.x), f.y); }
float fbm(vec2 p, float per, float s){ float a = 0.5, r = 0.0; for (int i = 0; i < 5; i++) { r += a * vn(p, per, s + float(i)); p *= 2.0; per *= 2.0; a *= 0.5; } return r / 0.97; }
// x 最近距离，y 次近减最近，z 格子随机
vec3 wor(vec2 p, float per, float s){ vec2 i = floor(p); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = i + vec2(x, y), w = per > 0.0 ? mod(g, per) : g; float d = length(g + 0.15 + 0.7 * h2(w, s) - p); if (d < a) { b = a; a = d; id = hc(w, s + 3.0); } else if (d < b) b = d; } return vec3(a, b - a, id); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float S(float a, float b, float x){ return smoothstep(a, b, x); }
// 散点水珠：尺度 k，密度 dn
vec3 beads(vec2 p, float k, float dn, float s){ vec2 q = p * k, i = floor(q); vec3 o = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = i + vec2(x, y); if (hc(g, s) > dn) continue; float r = mix(0.10, 0.36, pow(hc(g, s + 1.0), 2.2)); vec2 c = g + 0.3 + 0.4 * h2(g, s + 2.0); vec2 e = q - c; float d = length(e * vec2(1.0, mix(0.7, 1.0, hc(g, s + 5.0)))); float m = 1.0 - S(r * 0.75, r, d); if (m > o.x) { float hi = 1.0 - S(0.0, r * 0.42, length(e - vec2(-0.3, 0.34) * r)); o = vec3(m, max(hi, S(0.55, 1.0, d / r) * 0.35), hc(g, s + 4.0)); } } return o; }
${POP}
void main(){
  vec2 u = vUv, p = u * 2.0 - 1.0; float r = length(p), th = atan(p.y, p.x); int L = int(uLayer + 0.5); vec4 o = vec4(0.0);
  float rim = 1.0 - S(0.82, 0.99, max(abs(p.x), abs(p.y))); // 防止贴边
  if (L == 0) { float e = 1.0 - S(0.7, 1.0, r); o = vec4(pow(max(1.0 - r*r, 0.0), 3.0) * exp(-r*r*2.0) * 0.999 * (e + 0.0001), exp(-r*r*26.0), 0.3 + 0.7 * fbm(u * 5.0, 0.0, 1.0), exp(-pow((r - 0.62) * 7.0, 2.0)) * e); }
  else if (L == 1) { // 水雾团：多个小团叠成，亮面朝上
    vec2 q = p + 0.4 * (vec2(fbm(u * 3.0, 0.0, 2.0), fbm(u * 3.0 + 9.0, 0.0, 3.0)) - 0.5); float d = exp(-dot(q, q) * 4.5) * 0.7, l = 0.0;
    for (int i = 0; i < 11; i++) { float a = float(i) * 2.4, rd = 0.13 * sqrt(float(i)); vec2 c = vec2(cos(a), sin(a)) * rd; float rr = 0.24 + 0.2 * hc(vec2(i, 8.0), 12.0), k = max(0.0, 1.0 - length(q - c) / rr); k = k * k * (3.0 - 2.0 * k); d = 1.0 - (1.0 - d) * (1.0 - k * 0.6); l = max(l, k * (0.5 + 0.7 * (q.y - c.y) / rr)); }
    float n = fbm(u * 6.0, 0.0, 14.0), n2 = fbm(u * 13.0, 0.0, 15.0); d *= 0.4 + 0.75 * n + 0.35 * n2; o = vec4(clamp(d, 0.0, 1.0) * (1.0 - S(0.55, 0.96, r)), clamp(0.4 + l * 0.6 + (n2 - 0.5) * 0.7, 0.0, 1.0), clamp(0.08 + d * 0.45 + n * 0.55, 0.0, 1.0), S(0.55, 0.8, n)); }
  else if (L == 2) { vec3 a = beads(p + 0.13, 3.4, 0.16, 21.0), b = beads(p, 7.0, 0.32, 25.0), c = beads(p, 13.0, 0.42, 29.0), d = beads(p, 24.0, 0.4, 33.0); vec3 m = a.x > 0.05 ? a : b.x > 0.05 ? b : c.x > 0.05 ? c : d; float f = 1.0 - S(0.35, 0.98, r + 0.5 * (fbm(u * 3.0, 0.0, 31.0) - 0.5)); f *= S(0.3, 0.5, fbm(u * 5.0, 0.0, 34.0)); o = vec4(m.x * S(0.02, 0.35, f + 0.2 * m.z), 0.45 + m.y * 0.55, m.z, m.y); }
  else if (L == 3) { // 撕开的水舌：不画一根根水丝（像刷子毛，也像水晶），而是一片竖向起伏的水膜，阈值越往上越高，自己裂成宽窄不一的舌头，舌尖上方全是碎珠
    float wx = p.x * (1.0 - 0.3 * u.y) + 0.34 * (fbm(vec2(u.x * 2.6, u.y * 2.8), 0.0, 40.0) - 0.5) * (0.3 + u.y), n = fbm(vec2(u.x * 6.0, u.y * 3.0), 0.0, 44.0), n2 = fbm(u * 13.0, 0.0, 47.0);
    float rd = 1.0 - abs(2.0 * fbm(vec2(wx * 2.7 + 7.0, u.y * 1.2), 0.0, 41.0) - 1.0), fi = 1.0 - abs(2.0 * fbm(vec2(wx * 4.6 + 3.0, u.y * 2.4), 0.0, 42.0) - 1.0), f = rd * 0.58 + fi * 0.3 + n2 * 0.2;
    float ed = S(0.3, 1.0, abs(p.x) * (0.95 + 0.2 * u.y) + 0.35 * (n - 0.5)), th = mix(0.62, 1.04, S(0.0, 0.95, u.y)) + ed * 0.42; float m = S(th - 0.03, th + 0.07, f), film = S(th - 0.16, th + 0.05, f) * 0.45;
    vec3 b = beads(p, 11.0, 0.34, 45.0), b2 = beads(p, 21.0, 0.45, 48.0); float up = S(0.28, 0.6, u.y + 0.5 * (n - 0.5)), dz = max(b.x, b2.x * 0.9) * up * (1.0 - S(0.3, 0.85, abs(p.x) + 0.5 * (n2 - 0.5))) * (1.0 - S(0.8, 0.97, u.y)) * S(0.55, 0.8, f);
    float al = max(max(m, film), dz * 0.9) * S(0.0, 0.2, u.y); o = vec4(al * rim, clamp(0.2 + 0.75 * S(0.7, 1.0, fi) * m + 0.35 * n2, 0.0, 1.0), clamp(1.05 - u.y * 0.7 + 0.9 * (n2 - 0.5), 0.0, 1.0), max(m * S(0.93, 1.0, fi) * 0.8, b.y * dz)); }
  else if (L == 4) { float d = 1.0 - S(0.78, 0.86, r); float hi = 1.0 - S(0.05, 0.22, length(p - vec2(-0.28, 0.36))); o = vec4(d, 0.25 + 0.5 * S(0.25, 0.8, r) * (1.0 - S(-0.8, 0.4, p.y)) + hi, 1.0, max(hi, S(0.6, 0.82, r) * d * 0.5)); }
  else if (L == 5) { // 泡沫：大小泡壁，疏密成片，可平铺
    vec2 w = u + 0.05 * vec2(fbm(u * 4.0, 4.0, 51.0) - 0.5, fbm(u * 4.0, 4.0, 55.0) - 0.5); vec3 a = wor(w * 6.0, 6.0, 52.0), b = wor(w * 14.0, 14.0, 53.0), c = wor(w * 30.0, 30.0, 56.0); float n = fbm(u * 3.0, 3.0, 54.0), n2 = fbm(u * 9.0, 9.0, 57.0); float k = S(0.3, 0.7, n * 0.7 + n2 * 0.3); float l = (1.0 - S(0.0, 0.05 + 0.24 * k * n2, a.y)) * (0.35 + 0.65 * k); l = max(l, (1.0 - S(0.0, 0.08 + 0.34 * k, b.y)) * S(0.12, 0.6, k) * 0.85); l = max(l, (1.0 - S(0.0, 0.1 + 0.5 * k, c.y)) * S(0.3, 0.8, k) * 0.8); l = max(l, S(0.62, 0.9, k * 0.8 + n2 * 0.35)); o = vec4(l, 0.6 + 0.4 * n2, clamp(0.15 + 0.85 * k * (0.6 + 0.6 * n2), 0.0, 1.0), S(0.6, 0.72, n)); }
  else if (L == 6) { // 竖向水丝，可平铺；R 粗 G 细 B 孔洞 A 大块
    vec2 w = vec2(u.x + 0.035 * (fbm(u * vec2(4.0, 2.0) , 4.0, 63.0) - 0.5), u.y); float a = 0.0, k = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { float per = 8.0 * exp2(float(i)); vec2 q = vec2(w.x * per, w.y * 2.0 * exp2(float(i) * 0.5)); a += k * (1.0 - abs(2.0 * vn(vec2(q.x, w.y * float(2 << (i / 2))), per, 64.0 + float(i)) - 1.0)); s += k; k *= 0.55; } a /= s; vec3 h = wor(u * vec2(12.0, 6.0) + 0.3 * fbm(u * 8.0, 8.0, 71.0), 0.0, 72.0); h = wor(u * 8.0, 8.0, 73.0); o = vec4(S(0.25, 0.95, a), vn(vec2(w.x * 64.0, w.y * 4.0), 64.0, 74.0) , S(0.0, 0.75, h.x), fbm(u * 4.0, 4.0, 75.0)); }
  else if (L == 11) { // 焰舌：三股焰流拧着往上，股与股之间透空，梢头断开成火絮
    float y = u.y, v = 0.0, hot = 0.0; vec2 wr = vec2(fbm(vec2(u.x * 2.2, y * 2.0), 0.0, 121.0), fbm(vec2(u.x * 2.2 + 7.0, y * 2.0), 0.0, 123.0)) - 0.5; float x = p.x + 1.1 * wr.x * y;
    for (int i = 0; i < 4; i++) { float fi = float(i), q = hc(vec2(fi, 1.0), 124.0), H = i == 0 ? 1.0 : 0.5 + 0.38 * q, yy = y / H, c = (i == 0 ? 0.0 : (fi - 2.0) * 0.3 + 0.12 * (q - 0.5)) * (1.0 - 0.35 * y) + (0.1 + 0.2 * yy) * sin(yy * 4.6 + q * 6.0) * yy, w = (i == 0 ? 0.36 : 0.24) * pow(max(1.0 - yy, 0.0), 0.7) * (0.35 + 0.65 * S(0.0, 0.3, yy)); float k = max(1.0 - abs(x - c) / max(w, 0.012), 0.0) * step(yy, 1.0); v = v + k - v * k * 0.6; hot = max(hot, k * (1.0 - 0.6 * yy)); }
    float n = fbm(vec2(x * 5.0, y * 2.4), 0.0, 122.0), n2 = fbm(vec2(x * 12.0, y * 5.0), 0.0, 126.0); v -= (n - 0.35) * (0.25 + 1.1 * y) + (n2 - 0.5) * 0.5; float m = S(0.0, 0.42, v) * S(0.0, 0.16, y) * (1.0 - S(0.86, 0.99, y)); o = vec4(m * rim, clamp(S(0.2, 1.05, hot * 0.9 + 0.35 * v - 0.45 * y + 0.15), 0.0, 1.0), clamp(0.1 + v * 0.5 + 0.4 * (1.0 - y) + 0.3 * (n - 0.5), 0.0, 1.0), 0.0); }
  else if (L == 12) { float d = abs(p.x) / mix(0.06, 0.3, pow(u.y, 3.0)); float m = exp(-d * d * 2.2) * S(0.0, 0.7, u.y) * (1.0 - S(0.86, 0.98, u.y)); o = vec4(m, exp(-dot((p - vec2(0.0, 0.62)) * vec2(9.0, 5.0), (p - vec2(0.0, 0.62)) * vec2(9.0, 5.0))), 1.0, m * m); }
  else if (L == 14) { // 鱼鳞：扇形，生长纹
    vec2 q = p + vec2(0.0, 0.62); float d = length(q * vec2(1.12, 1.0)), a = atan(q.x, q.y); float R = 1.28 + 0.035 * cos(a * 11.0); float m = (1.0 - S(R - 0.05, R, d)) * (1.0 - S(0.74, 0.8, abs(a) + 0.16 * S(0.7, 1.28, d))) * S(0.1, 0.16, d); float g = 0.5 + 0.5 * sin(d * 40.0), ray = S(0.7, 0.98, abs(sin(a * 9.0))); float ed = S(R - 0.2, R - 0.03, d); o = vec4(m, clamp(0.3 + 0.25 * g * S(0.4, 1.0, d) + 0.5 * ed - 0.2 * ray * S(0.2, 0.6, d) * (1.0 - ed), 0.0, 1.0), 1.0, max(ed, g * 0.3) * m); }
  else if (L == 16) { float d = 1.0 - S(0.86, 0.9, r); vec2 hq = rot(0.7) * (p - vec2(-0.4, 0.46)); float hi = 1.0 - S(0.3, 1.0, length(hq / vec2(0.16, 0.05))), h3 = 1.0 - S(0.03, 0.08, length(p - vec2(0.44, -0.5))); o = vec4(d * (0.07 + 0.93 * pow(S(0.1, 0.9, r), 5.0)) * (0.6 + 0.8 * fbm(u * 4.0 + 0.4 * vec2(fbm(u * 3.0, 0.0, 163.0)), 0.0, 161.0)) + hi * 0.7 + h3 * 0.4, 0.4 + 0.6 * hi, 1.0, max(hi, h3 * 0.6)); }
  else if (L == 17) { // 六出霜花
    float a = mod(th + 0.5236, 1.0472) - 0.5236; vec2 q = vec2(cos(a), abs(sin(a))) * r; float w = 0.028 * (1.2 - r), l = 1.0 - S(w * 0.6, w, q.y); l *= 1.0 - S(0.88, 0.92, r); for (int i = 1; i < 7; i++) { float x = 0.13 * float(i), ln = 0.34 * (1.0 - x * 0.8) * (0.55 + 0.45 * hc(vec2(i, 1.0), 171.0)); vec2 A = vec2(x, 0.0), B = A + ln * vec2(0.5, 0.866); l = max(l, 1.0 - S(0.008, 0.024, seg(q, A, B))); } float hx = max(q.x * 0.866 + q.y * 0.5, q.x); l = max(l, (1.0 - S(0.1, 0.13, hx)) * 0.7); float gl = exp(-q.y * 9.0) * (1.0 - S(0.5, 0.95, r)); o = vec4(max(l, gl * 0.16), l, clamp(1.05 - r + 0.3 * (fbm(u * 9.0, 0.0, 172.0) - 0.5), 0.0, 1.0), l); }
  else if (L == 18) { float y = u.y, w = 0.2 * min(y * 5.0, 1.0) * (1.0 - pow(y, 3.0)); float x = p.x + 0.05 * (y - 0.5); float m = 1.0 - S(w * 0.92, w, abs(x)); float f = step(x, 0.05 * sin(y * 7.0)); o = vec4(m, 0.3 + 0.55 * f + 0.15 * step(0.6, fract(y * 2.3 + x * 3.0)), 1.0, (1.0 - S(0.0, 0.03, abs(x - 0.05 * sin(y * 7.0)))) * m); }
  else if (L == 19) { // 放射裂纹
    float n = fbm(p * 3.0 + 7.0, 0.0, 191.0); float a = th + 0.9 * (n - 0.5) * r, k = 0.0; for (int i = 0; i < 3; i++) { float N = i == 0 ? 7.0 : i == 1 ? 13.0 : 23.0, c = a / 6.2831853 * N + 0.37 * float(i), id = mod(floor(c), N), f = abs(fract(c) - 0.5 + 0.55 * (hc(vec2(id, i), 192.0) - 0.5)) / N * 6.28 * r; float s0 = i == 0 ? 0.0 : i == 1 ? 0.3 : 0.52, e = 0.65 + 0.35 * hc(vec2(id, i), 193.0); k = max(k, (1.0 - S(0.004, 0.024 * (1.1 - r), f)) * S(s0, s0 + 0.05, r) * (1.0 - S(e - 0.1, e, r))); } vec3 w = wor(p * 3.4 + 3.0, 0.0, 194.0); k = max(k, (1.0 - S(0.0, 0.06, w.y)) * 0.75 * (1.0 - S(0.35, 0.85, r))); o = vec4(k * rim, k, clamp(1.0 - r + 0.25 * (n - 0.5), 0.0, 1.0), k); }
  else if (L == 22) { vec2 q = abs(p); float c = exp(-q.y * 42.0 * (0.35 + q.x)) * exp(-q.x * 3.4) + exp(-q.x * 42.0 * (0.35 + q.y)) * exp(-q.y * 3.4), e = 1.0 - S(0.75, 1.0, r); o = vec4(clamp(c * 0.8 + exp(-r * r * 34.0), 0.0, 1.0) * e, exp(-r * r * 90.0), 1.0, c * e); }
  else if (L == 38) { // 细密水沫：喷枪似的颗粒，疏密不匀
    float n = fbm(u * 4.0, 0.0, 381.0), n2 = fbm(u * 10.0, 0.0, 382.0), f = 1.0 - S(0.15, 0.95, r + 0.7 * (n - 0.5)); float d = f * S(0.25, 0.7, n2 * 0.6 + n * 0.5); vec3 a = beads(p, 20.0, 0.75, 383.0), b = beads(p + 0.31, 34.0, 0.85, 386.0), c = beads(p, 11.0, 0.2, 389.0); float gr = max(max(a.x * step(a.z, d * 1.5), b.x * step(b.z, d * 1.7)), c.x * step(c.z, d)); o = vec4(clamp(gr * 0.85 + d * d * 0.55, 0.0, 1.0), 0.55 + 0.45 * n2, clamp(0.2 + 0.5 * f + 0.6 * (n2 - 0.4), 0.0, 1.0), max(a.y, c.y) * gr * 0.6); }
  else if (L == 39) { float n = fbm(u * 5.0, 0.0, 391.0); float a = exp(-pow((r - 0.78) * 13.0, 2.0)) + 0.4 * exp(-pow((r - 0.42) * 12.0, 2.0)); o = vec4(a * S(0.25, 0.6, n + 0.15 * p.y), 0.8, 0.2 + 0.8 * n, 0.0); }
  else if (isPop(L)) o = pop(L, u, p, r, th);
  gl_FragColor = clamp(o, 0.0, 1.0);
}`;

/** 失去上下文后可再次调用 paint() 重画 */
export function createAtlas(renderer: THREE.WebGLRenderer, size: number) {
  const rt = new THREE.WebGLArrayRenderTarget(size, size, TEX_N, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace });
  const x = rt.texture; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const paint = () => {
    const m = new THREE.ShaderMaterial({ uniforms: { uLayer: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const q = new FullScreenQuad(m), old = renderer.getRenderTarget();
    for (let i = 0; i < TEX_N; i++) { m.uniforms.uLayer!.value = i; renderer.setRenderTarget(rt, i); q.render(renderer); }
    renderer.setRenderTarget(old); m.dispose(); q.dispose();
  };
  paint();
  return { texture: x as THREE.Texture, paint, dispose: () => rt.dispose() };
}
