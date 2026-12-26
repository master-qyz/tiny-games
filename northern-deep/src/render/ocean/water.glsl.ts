// 水面材质的着色器。顶点做位移，片元做：多级联法线 → 折射与吸收 → 反射（天空 + 屏幕空间）→ 太阳高光 → 白沫 / 冰 / 藻 / 荧光。
import { GLSL_ATMOS, GLSL_SKYPANO } from '../shared';
import { GLSL_GRID } from './grid';
import { surfGlsl } from './surface';

export const waterVert = (casc: number) => /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray;
uniform vec3 uCam;
${surfGlsl(casc)}
${GLSL_GRID}
varying vec3 vP; varying vec4 vQ; varying vec4 vM; // vQ：未位移坐标 衰减 浪峰高度 | vM：大尺度坡度 顶点间距
float extraH(vec2 p) { return shoreWave(p, shoreAt(p)).x + featH(p); }
void main() {
  float sp; vec2 p = uCam.xz + gridPos(position.xy, sp), m, sh; float A; vec3 d = surfDisp(p, sp, m, A, sh);
  if (uFeatN > 0 || sh.y < 90.0) { float e = clamp(sp * 0.7, 0.3, 40.0); m += (vec2(extraH(p + vec2(e, 0.0)), extraH(p + vec2(0.0, e))) - vec2(extraH(p - vec2(e, 0.0)), extraH(p - vec2(0.0, e)))) / (2.0 * e); }
  if (uRipB.w > 0.0) { vec2 u = (p - uRipB.xy) * uRipB.z + 0.5; vec2 k = abs(u - 0.5); d.y += textureLod(uRip, u, 0.0).x * (1.0 - smoothstep(0.42, 0.5, max(k.x, k.y))) * (1.0 - smoothstep(0.8, 2.5, sp)); }
  vP = vec3(p.x + d.x, d.y, p.y + d.z); vQ = vec4(p, A, d.y); vM = vec4(m, sp, sh.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); gl_Position.z = min(gl_Position.z, gl_Position.w * 0.999999); // 地平线外的顶点压在远裁面上
}`;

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

export const waterFrag = (o: { casc: number; ssr: number; far: boolean; detail: boolean }) => /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray;
#define SSR ${o.ssr}
${surfGlsl(o.casc)}
${GLSL_ATMOS}
${GLSL_MEDIUM}
${GLSL_SKYPANO}
uniform float uPanoOn; uniform highp sampler2D uSceneDepth; uniform sampler2D uSceneCol, uFoamT; uniform samplerCube uEnv; uniform float uEnvLod;
uniform mat4 uProj, uInvProj, uView, uInvView; uniform vec2 uRes; uniform float uTime, uNear, uFar, uClip, uRain, uAniso, uTexel; uniform float uVar[16];
uniform vec4 uSea; // 白沫量 镜面 风速 高光（阴云下减弱）
uniform vec4 uWnd; // 风向xz 漂移量
uniform vec3 uGlow; uniform vec4 uKind; // 藻 蒸汽 夜星 -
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
      vec2 q = u0 + du * hi; vec2 f = smoothstep(vec2(0.0), vec2(0.01), q) * (1.0 - smoothstep(vec2(0.99, 0.95), vec2(1.0), q)); return vec4(textureLod(uSceneCol, q, 0.0).rgb, f.x * f.y * cf); }
    tp = t; }
  if (tm < 1.0 && b.y > 0.0 && u0.y + du.y * tm > 0.985) { vec2 q = vec2(u0.x + du.x * tm, 0.985); float s = textureLod(uSceneDepth, q, 0.0).r, sz = linZ(s); vec3 pv = vec3((q * 2.0 - 1.0) * sz / vec2(uProj[0][0], uProj[1][1]), -sz); if (s < 0.99999 && sz > 1.0 / mix(k0, k1, tm) && uCam.y + dot(uView[1].xyz, pv) > 3.0) return vec4(textureLod(uSceneCol, q, 0.0).rgb, 0.85 * smoothstep(0.0, 0.01, q.x) * (1.0 - smoothstep(0.99, 1.0, q.x))); } // 高崖冲出画面上沿：当它继续往上长，免得倒影里凭空露出一块天；俯视时上沿是海床，不算
  vec4 iv = uProj * vec4(d, 0.0); if (iv.w > 0.0) { vec2 q = iv.xy / iv.w * 0.5 + 0.5; vec2 f = smoothstep(vec2(0.0), vec2(0.12), q) * (1.0 - smoothstep(vec2(0.86), vec2(0.99), q)); if (f.x * f.y > 0.0 && textureLod(uSceneDepth, q, 0.0).r > 0.99999) return vec4(textureLod(uSceneCol, q, 0.0).rgb, -f.x * f.y); }
  return vec4(0.0);
}
#endif
float foamMask(vec2 p, float c, float w, out float h) { // 覆盖度 → 网纹阈值：白沫从实心溶解成丝网，再到斑点；风越大越顺风拉长
  float k = 1.0 + 1.5 * smoothstep(9.0, 24.0, uSea.z); vec2 q = vec2(dot(p, uWnd.xy) / k, dot(p, vec2(-uWnd.y, uWnd.x)));
  vec4 a = texture2D(uFoamT, q * 0.151), b = texture2D(uFoamT, vec2(q.x * 0.8 - q.y * 0.6, q.x * 0.6 + q.y * 0.8) * 0.0437 + 0.31); h = a.r * 0.56 + b.r * 0.42 + (a.g - 0.4) * 0.15; float t = 1.02 - c;
  return smoothstep(t - w, t + w, h) * smoothstep(0.02, 0.3, c) * mix(0.62 + 0.3 * a.g, 1.0, smoothstep(0.2, 0.75, c)); }
void main() {
  vec3 toC = uCam - vP; float dist = length(toC); vec3 V = toC / dist; vec2 p0 = vQ.xy; float A = vQ.z;
  vec2 px = dFdx(p0), py = dFdy(p0); float lx = length(px), ly = length(py), foot = max(max(lx, ly) / uAniso, min(lx, ly));
  // ── 法线 ──
  vec4 d0 = texture(uDeriv, vec3(cascUv(p0, uCasc[0]), 0.0)), d1 = texture(uDeriv, vec3(cascUv(p0, uCasc[1]), 1.0));
  ${o.casc > 2 ? 'vec4 d2 = texture(uDeriv, vec3(cascUv(p0, uCasc[2]), 2.0));' : 'vec4 d2 = vec4(0.0, 0.0, 1.0, 0.0);'}
  ${o.detail ? `mat2 mr = mat2(0.62, 0.785, -0.785, 0.62) * ${o.casc > 2 ? '4.3' : '6.7'}; vec4 dd = texture(uDeriv, vec3(cascUv(mr * p0 + uWnd.zw * 1.7, uCasc[${o.casc - 1}]), ${o.casc - 1}.0));` : 'vec4 dd = vec4(0.0);'}
  vec4 gn = texture2D(uFoamT, (p0 - uWnd.zw * 2.2) * 0.00137), gm = texture2D(uFoamT, (p0 - uWnd.zw * 3.1) * 0.0071 + 0.4);
  vec2 mic = vec2(0.0);
  if (dist < 15.0) { mat2 mq = mat2(-0.52, 0.854, -0.854, -0.52) * ${o.casc > 2 ? '14.0' : '27.0'}; vec2 q = mq * p0 - uWnd.zw * 3.0; mic = textureGrad(uDeriv, vec3(cascUv(q, uCasc[${o.casc - 1}]), ${o.casc - 1}.0), cascUv(mq * px, uCasc[${o.casc - 1}]), cascUv(mq * py, uCasc[${o.casc - 1}])).yx * (1.0 - smoothstep(4.0, 15.0, dist)); }
  if (dist < uClip) discard;
  bool under = !gl_FrontFacing;
  ${o.far ? `float fm = smoothstep(70.0, 380.0, dist); // 远处把同一级联换个角度与尺度再取一次，用大尺度噪声混合，打散周期
  if (fm > 0.0) { mat2 m2 = mat2(0.88, 0.475, -0.475, 0.88) * 0.73; vec2 q = m2 * p0 + 71.0, gx = m2 * px, gy = m2 * py; float w = fm * smoothstep(0.38, 0.62, gn.b * 0.6 + gm.b * 0.4), nr = 1.0 / sqrt(w * w + (1.0 - w) * (1.0 - w));
    vec4 e0 = textureGrad(uDeriv, vec3(cascUv(q, uCasc[0]), 0.0), cascUv(gx, uCasc[0]), cascUv(gy, uCasc[0])), e1 = textureGrad(uDeriv, vec3(cascUv(q, uCasc[1]), 1.0), cascUv(gx, uCasc[1]), cascUv(gy, uCasc[1]));
    mat2 mt = mat2(0.88, -0.475, 0.475, 0.88); d0.xy = mix(d0.xy, mt * e0.xy, w) * nr; d1.xy = mix(d1.xy, mt * e1.xy, w) * nr; d0.a = mix(d0.a, e0.a, w); d1.a = mix(d1.a, e1.a, w); }` : ''}
  float gust = mix(0.55, 1.4, smoothstep(0.3, 0.7, gn.b * 0.65 + gm.b * 0.35)); // 猫爪风：大片亮暗不一的水色，海面才不像瓷砖
  float calmK = 1.0 - uSea.y; gust = mix(1.0, gust, 0.85);
  vec2 sl = (d0.xy + (d1.xy + d2.xy) * gust) * A; float near = 1.0 - smoothstep(6.0, 45.0, dist);
  sl += (dd.xy * 0.62 + mic * 0.42) * gust * (1.0 - smoothstep(9.0, 60.0, dist)) * mix(0.35, 1.0, A) * (1.0 - 0.7 * uSea.y) + d1.xy * 0.25 * (1.0 - A);
  sl += vM.xy;
  vec4 fld = vec4(0.0); if (uFldB.w > 0.0) { vec2 u = (p0 - uFldB.xy) * uFldB.z + 0.5; vec2 k = abs(u - 0.5); fld = textureLod(uFld, u, 0.0) * (1.0 - smoothstep(0.44, 0.5, max(k.x, k.y))); }
  float ripV = 0.0; if (uRipB.w > 0.0) { vec2 u = (p0 - uRipB.xy) * uRipB.z + 0.5; vec2 k = abs(u - 0.5); vec4 r = textureLod(uRip, u, 0.0) * (1.0 - smoothstep(0.4, 0.5, max(k.x, k.y))); sl += r.zw * 1.15; ripV = abs(r.y) * 0.8 + abs(r.x) * 1.4; ripV *= ripV * 3.0; }
  sl *= 1.0 - 0.55 * sat(fld.b); // 船过之后水面被抹平，留下一条光滑的水道
  if (uRain > 0.0 && dist < 55.0) sl += rainGrad(vP.xz) * (1.0 - smoothstep(20.0, 55.0, dist)) * sat(uRain * 1.4);
  float ice = fld.a; sl *= 1.0 - 0.9 * ice;
  vec3 N = normalize(vec3(-sl.x, 1.0, -sl.y)); float var = varAt(max(foot * 1.6, uTexel)) * gust * gust * mix(0.4, 1.0, A) * mix(0.1, 1.0, ${o.detail ? 'smoothstep(8.0, 80.0, dist)' : '1.0'}) + uRain * 0.006 * smoothstep(8.0, 55.0, dist);
  float sig = sqrt(var), alpha = sqrt(2.0 * var + 0.0009);
  vec2 uv = gl_FragCoord.xy / uRes; vec3 fwd = -vec3(uView[0].z, uView[1].z, uView[2].z); float cosF = max(dot(-V, fwd), 0.05); float wz = dist * cosF;
  vec3 Lt = seaLight(); vec3 col;

  if (under) { // ── 从水下看水面：斯涅尔窗与全反射 ──
    vec3 I = -V, Nd = -N; float ci = max(dot(V, Nd), 0.0), s2 = 1.777 * (1.0 - ci * ci), dep = max(0.0, -uCam.y); vec3 Rr = reflect(I, Nd); Rr.y = -abs(Rr.y);
    vec3 tir = mediumCol(Rr, dep) * 0.95; { float t = max(vM.w, 0.5) / max(-Rr.y, 0.06); vec4 c = uProj * uView * vec4(vP + Rr * t, 1.0); vec2 q = c.xy / max(c.w, 1e-3) * 0.5 + 0.5; // 全反射里映着海床：一次取样的近似倒影
      vec2 f = smoothstep(vec2(0.0), vec2(0.1), q) * (1.0 - smoothstep(vec2(0.9), vec2(1.0), q)); if (c.w > 0.0) tir = mix(tir, textureLod(uSceneCol, clamp(q, 0.0, 1.0), 0.0).rgb * 0.9 + tir * 0.3, f.x * f.y * exp(-t * 0.16)); } float F = 1.0; vec3 tr = vec3(0.0);
    if (s2 < 1.0) { float ct = sqrt(1.0 - s2), rs = (1.333 * ci - ct) / (1.333 * ci + ct), rp = (ci - 1.333 * ct) / (ci + 1.333 * ct); F = 0.5 * (rs * rs + rp * rp); vec3 T = normalize(1.333 * I + (1.333 * ci - ct) * Nd); T.y = abs(T.y);
      tr = env(T, 0.12); vec2 q = uv + (mat3(uView) * vec3(sl.x, 0.0, sl.y)).xy * 0.06; float zq = textureLod(uSceneDepth, q, 0.0).r; if (zq < 0.99999 && linZ(zq) > wz) { vec3 c = textureLod(uSceneCol, q, 0.0).rgb; tr = mix(tr, c, 0.9); }
      float sd = max(dot(T, uSunDir), 0.0); tr += uSunCol * (pow(sd, 900.0) * 22.0 + pow(sd, 60.0) * 0.5); }
    F = mix(F, 1.0, smoothstep(0.93, 1.02, s2)); col = mix(tr, tir, F); col += uGlow * (fld.g * 0.8 + d1.a * 0.4) * uNight;
    float fo = sat(fld.r + (d0.a + d1.a) * uSea.x * A); col = mix(col, Lt * vec3(0.5, 0.62, 0.66) * 0.6, fo * 0.6); gl_FragColor = vec4(min(col, vec3(40.0)), 1.0); return;
  }
  float NV = max(dot(N, V), 0.02);
  // ── 折射 ──
  float z0 = linZ(textureLod(uSceneDepth, uv, 0.0).r); float th0 = max(0.0, z0 / cosF - dist); vec2 dv = (mat3(uView) * vec3(sl.x, 0.0, sl.y)).xy * vec2(uProj[0][0], uProj[1][1]);
  vec2 ruv = clamp(uv - dv * min(th0, 5.0) * 0.16 / max(dist, 1.0) * smoothstep(0.0, 0.5, th0), 0.001, 0.999); float zr = linZ(textureLod(uSceneDepth, ruv, 0.0).r); if (zr < wz + 0.02) { ruv = uv; zr = z0; }
  float th = max(0.0, zr / cosF - dist), vert = th * max(abs(V.y), 0.03), dep = min(vert, max(vM.w, vert * 0.6) + 4.0);
  vec3 bed = textureLod(uSceneCol, ruv, 0.0).rgb; bed *= mix(0.6, 1.0, smoothstep(0.0, 0.1, vert)); // 薄薄一层水下的湿沙
  float path = th * 0.88 + vert * 1.05; vec3 S = uScatter * Lt * mix(vec3(1.0, 1.05, 1.0), vec3(0.6, 0.72, 1.1), smoothstep(5.0, 32.0, min(vert, vM.w + 6.0))); vec3 T = exp(-uAbsorb * path);
  float turb = 1.0 + 0.25 * (gn.b - 0.5) + 0.12 * (gm.b - 0.5);
  vec3 body = bed * T + S * turb * (1.0 - exp(-(uAbsorb * 1.7 + 0.012) * path));
  // ── 浪尖透光 ──
  vec3 sssC = uScatter / max(max(uScatter.g, uScatter.b), 0.004); sssC = pow(sssC, vec3(0.75)) * vec3(0.55, 1.0, 0.86);
  float back = pow(max(dot(-V, uSunDir) * 0.5 + 0.5, 0.0), 3.0), cr = max(0.0, vQ.w) , steep = sat(length(sl) * 1.1);
  float thin = sat(cr * 0.16 + steep * 0.55 - 0.05) * smoothstep(0.0, 1.0, NV * 1.6);
  body += sssC * (uSunCol * 0.17 * back * (0.35 + 0.65 * (1.0 - max(dot(N, uSunDir), 0.0))) + uSkyAmb * 0.13) * thin;
  // ── 白沫 ──
  vec2 sh = shoreAt(p0); float fc = 0.0, fs = 0.0, wet = 0.0;
  fc = (d0.a * 1.05 + d1.a * 0.75 + d2.a * 0.35) * uSea.x * mix(0.55, 1.25, gm.b);
  if (uSea.z > 11.0) { vec2 w = uWnd.xy, q = vec2(dot(p0, w), dot(p0, vec2(-w.y, w.x))); float st = texture2D(uFoamT, q * vec2(0.0045, 0.05) + d0.xy * 0.03).b * 0.6 + texture2D(uFoamT, q * vec2(0.013, 0.13)).b * 0.4; float k = smoothstep(11.0, 26.0, uSea.z); fc += smoothstep(0.54, 0.76, st) * k * 0.62 * (0.35 + 0.8 * gm.b); } // 大风把白沫拉成顺风长条
  if (sh.x < 6.0 && uShoreB.w > 0.5) {
    float ph = shoreWave(p0, sh).y, n = shoreNoise(p0), age = fract((ph - 1.15) / 6.2831853), brk = (1.0 - smoothstep(0.7, 2.1 + 0.5 * n, sh.x)) * smoothstep(-0.5, 0.15, sh.x);
    float roll = exp(-age * 3.4) * smoothstep(0.0, 0.05, age) + smoothstep(0.93, 1.0, age); fs = brk * roll * (0.82 + 0.25 * n) * smoothstep(0.02, 0.2, uShoreK.x);
    float n1 = 0.5 + 0.5 * n; fs += ((1.0 - smoothstep(0.0, 0.07 + 0.09 * n1 + 0.05 * uShoreK.x, vert)) * 0.5 + (1.0 - smoothstep(0.2, 1.3 + 1.7 * n1, sh.x)) * 0.5 * (0.72 + 0.34 * sin(ph + 0.6))) * (1.0 - 0.55 * uSea.y); } // 贴岸是一带碎沫而不是一条白线：远看只剩一像素宽的硬线会断成虚线
  float on = texture2D(uFoamT, p0 * 0.11 + uWnd.zw * 0.03).b, os = 0.5 + 0.5 * sin(uTime * 0.9 + p0.x * 0.35 + p0.y * 0.3), obj = (1.0 - smoothstep(0.0, 0.12 + 0.75 * smoothstep(0.35, 0.72, on * 0.7 + os * 0.3), vert)) * smoothstep(0.5, 1.3, sh.x); fs += obj * (0.34 + 0.5 * on * (0.6 + 0.6 * os)) * mix(1.0, 0.25, uSea.y); // 礁石、船舷贴水处
  float ft = 0.0, throat = 0.0, boil = 0.0;
  for (int i = 0; i < ${8}; i++) { if (i >= uFeatN) break; vec4 a = uFeatA[i], b = uFeatB[i]; vec2 d = p0 - a.xy; float q = length(d) / a.z; if (q > 2.4) continue;
    if (b.x == 2.0) { float g = sat(1.0 - q), th3 = atan(d.y, d.x), lq = log(q + 0.05), wv = (gm.b - 0.5) * 2.4 + (gn.b - 0.5) * 2.0, arm = 0.5 + 0.5 * sin(3.0 * th3 + 7.0 * lq + b.w + 0.9 + wv), arm2 = 0.5 + 0.5 * sin(7.0 * th3 + 16.0 * lq + 2.33 * b.w + wv * 2.0); float a2 = th3 + b.w / 3.0 + 2.33 * lq; // 旋臂与拉丝沿同一条对数螺线
      float st = textureLod(uFoamT, vec2(a2 * 0.95493, lq * 0.22), max(0.0, log2(320.0 * foot / (a.z * (q + 0.05))))).r, st2 = textureLod(uFoamT, vec2(a2 * 1.90986 + 0.3, lq * 0.5), max(0.0, log2(640.0 * foot / (a.z * (q + 0.05))))).r;
      fc *= 1.0 - 0.9 * smoothstep(0.0, 0.3, g); ft += (arm * arm * arm * (0.5 + 0.75 * st) + arm2 * arm2 * 0.32 * st2 + 0.2 * st * st2 + exp(-pow((q - 0.2) / 0.05, 2.0)) * 0.35 * st2) * smoothstep(0.07, 0.24, q) * smoothstep(0.0, 0.3, g) * 1.05; throat = max(throat, 1.0 - smoothstep(0.02, 0.34, q)); }
    else if (b.x == 1.0) { float g = max(0.0, 1.0 - q * q * q / 2.6), th3 = atan(d.y, d.x), k = sat(a.w * 0.2); float run = textureLod(uFoamT, vec2(th3 * 1.90986, q * 0.24 - uTime * 0.035), max(0.0, log2(620.0 * foot / (a.z * (q + 0.15))))).r, run2 = textureLod(uFoamT, vec2(th3 * 0.95493 + 0.4, q * 0.16 - uTime * 0.02), max(0.0, log2(320.0 * foot / (a.z * (q + 0.15))))).b; // 水从隆起的背上成股泻下
      ft += (smoothstep(0.46, 0.8, run2) * (0.35 + 0.75 * run) * smoothstep(0.12, 0.8, q) + exp(-pow((q - 1.22) / 0.17, 2.0)) * (0.35 + 0.7 * run) * 0.85 + 0.12) * smoothstep(0.0, 0.25, g + 0.12) * k; boil = max(boil, g * k); }
    else if (b.x == 4.0) { float x = (length(d) - b.z) / b.y; ft += exp(-2.2 * (x - 0.1) * (x - 0.1)) * sat(abs(a.w) * 0.42) * (0.45 + 0.75 * gm.b) + exp(-0.5 * (x + 2.2) * (x + 2.2)) * sat(abs(a.w) * 0.2) * 0.55 * gm.b; }
    else if (b.x == 3.0) { float v = abs(d.x * -cos(b.y) + d.y * sin(b.y)) / a.z, u = abs(dot(d, vec2(-sin(b.y), -cos(b.y)))) / b.z, e = 1.0 - smoothstep(0.6, 1.0, u); ft += exp(-9.0 * (v - 1.05) * (v - 1.05)) * 0.75 * e * (0.5 + gm.b); throat = max(throat, (1.0 - smoothstep(0.1, 0.95, v)) * 0.75 * e); } }
  body *= 1.0 - 0.82 * throat;
  // 尾流：再厚也留着网眼，被大块噪声撕成一绺一绺，底下是打进水里的气泡，发亮发青
  float wk = 0.0; if (fld.r > 0.003) { float wn = texture2D(uFoamT, p0 * 0.083 + 0.17).b * 0.6 + gm.b * 0.4; wk = (1.0 - exp(-fld.r * 1.5)) * (0.34 + 0.52 * smoothstep(0.32, 0.66, wn) + 0.3 * smoothstep(1.0, 2.6, fld.r)) * (1.0 - 0.8 * uSea.y * uSea.y); }
  float cov = sat((fc * A + ft + fs + wk) * (1.0 - ice)), fw = 0.16 + 0.34 * sat(foot * 0.45), fh, fm2 = foamMask(p0 + (vP.xz - p0) * 0.3, cov, fw, fh);
  body += sssC * (uSunCol * 0.05 + uSkyAmb * 0.13) * sat(cov * 0.8 + (fld.r * 0.9 + fld.b * 0.55) * (1.0 - 0.85 * uSea.y * uSea.y) + boil * 0.4); // 沫下气泡让水发亮发青
  // ── 反射 ──
  float NVr = max(dot(N, V), 0.0); vec3 Nr = normalize(N + vec3(V.x, 0.0, V.z) * sig * 0.95 * (1.0 - NVr)); vec3 R = reflect(-V, Nr); R.y = abs(R.y) + 0.004; R = normalize(R);
  float F = 0.02 + 0.98 * pow(1.0 - NVr, 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5)); float rough = clamp(sqrt(alpha) * 0.72, 0.0, 0.8);
  vec3 refl = skyRefl(R, rough);
#if SSR > 0
  if (F > 0.03) { float kf = mix(0.85, 0.5, smoothstep(15.0, 90.0, dist)); vec3 Rs = reflect(-V, normalize(vec3(-sl.x * kf, 1.0, -sl.y * kf))); Rs.y = abs(Rs.y) + 0.002; Rs = normalize(Rs); // 倒影用收敛些的法线，远处才连成片
    vec4 s = ssr(vP + vec3(0.0, 0.03, 0.0), Rs, dist);
    if (s.a > 0.0) refl = mix(refl, s.rgb, s.a * (1.0 - smoothstep(0.55, 0.8, rough))); else refl = mix(refl, s.rgb, -s.a * (1.0 - smoothstep(0.05, 0.17, rough))); } // 屏幕上的云没有预滤波，只在近处平滑的水面上用
#endif
  refl *= 1.0 - 0.6 * throat;
  col = mix(body, refl, F);
  // ── 太阳 / 月亮高光 ──
  vec3 H = normalize(V + uSunDir); float NL = max(dot(N, uSunDir), 0.0), NH = max(dot(N, H), 0.0), a2 = alpha * alpha, dd2 = NH * NH * (a2 - 1.0) + 1.0; float D = a2 / (3.14159 * dd2 * dd2);
  float vis = 0.5 / (NL * sqrt(NV * NV * (1.0 - a2) + a2) + NV * sqrt(NL * NL * (1.0 - a2) + a2) + 1e-4), Fh = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  vec3 spec = uSunCol * uSea.w * min(D * vis * Fh * NL, 26.0) * (1.0 - fm2); col += spec;
  // ── 白沫着色 ──
  { vec3 Nf = normalize(N + vec3((fh - 0.5) * 0.5, 0.0, (gm.r - 0.5) * 0.4)); float nl = max(dot(Nf, uSunDir), 0.0) * 0.8 + 0.2 * max(uSunDir.y, 0.0); vec3 fcol = vec3(0.84, 0.88, 0.9) * (uSunCol * nl * 0.3183 + uSkyAmb * 0.92 + uFlash * 0.5) * mix(0.52, 1.1, sat(fh * 1.25)); col = mix(col, fcol, fm2 * 0.96); }
  // ── 荧光 ──  越受搅动越亮：暗处深蓝、亮处青白，里面嵌着一粒粒的闪
  if (uGlow.b > 0.0) { float g1 = texture2D(uFoamT, p0 * 0.29 + sl * 0.06).g, g2 = texture2D(uFoamT, p0 * 0.067 - uWnd.zw * 0.02).b, g3 = texture2D(uFoamT, p0 * 0.93 + sl * 0.1).g, g4 = fh;
    float ex = fld.g * (0.14 + 1.15 * g4 * g4 + 0.22 * g1) + min(ripV, 1.3) * 0.55 * (0.12 + 0.95 * g4 * g4 + 0.25 * g1) + ((d1.a + d2.a) * 0.8 + d0.a) * A * smoothstep(0.4, 0.62, g2) + fs * 0.75 * (0.3 + g4) + ft * 0.8 + fld.b * 0.05 * g1;
    float spark = pow(g3, 5.0) * step(0.55, h21(floor(p0 * 7.0) + floor(uTime * 1.6 + h21(floor(p0 * 7.0)) * 7.0))) * (1.0 - smoothstep(18.0, 60.0, dist)); ex += smoothstep(0.44, 0.8, g2) * smoothstep(0.4, 0.7, gm.b) * (0.03 + 0.16 * g4 * g4) + spark * (0.25 * smoothstep(0.45, 0.65, g2) + fld.g * 1.2);
    float e2 = ex / (1.0 + 0.35 * ex); col = mix(col, col * 0.35, fm2 * uNight); col += (uGlow * vec3(0.35, 0.42, 1.0) * e2 * 0.55 + uGlow * e2 * e2 * 1.15 + vec3(0.6, 0.9, 1.0) * pow(e2, 5.0) * 0.35) * mix(0.06, 1.0, uNight); }
  // ── 冰 ──  三层裂纹做视差，透出下面的水色；雪粉按噪声堆积，边缘有厚度亮边
  if (ice > 0.02) { float bk = texture2D(uFoamT, p0 * 0.053).b, im = ice + (bk - 0.5) * 0.7 + (texture2D(uFoamT, p0 * 0.21).b - 0.5) * 0.25, m = smoothstep(0.32, 0.38, im), rim = smoothstep(0.26, 0.33, im) * (1.0 - smoothstep(0.36, 0.5, im));
    if (im > 0.2) { vec2 pr = V.xz / max(V.y, 0.25), q = p0 * 0.061; float c0 = texture2D(uFoamT, q).a, c1 = texture2D(uFoamT, (p0 - pr * 0.22) * 0.061 * 1.7 + 0.2).a, c2 = texture2D(uFoamT, (p0 - pr * 0.6) * 0.061 * 0.8 + 0.6).a, cl = texture2D(uFoamT, (p0 - pr * 0.35) * 0.11).b;
      vec3 li = uSunCol * max(uSunDir.y, 0.0) * 0.318 + uSkyAmb, dc = mix(body, li * vec3(0.10, 0.33, 0.43), 0.55 + 0.3 * cl) + li * vec3(0.32, 0.62, 0.72) * (c1 * 0.32 + c2 * 0.16) + li * vec3(0.5, 0.75, 0.82) * smoothstep(0.55, 0.8, cl) * 0.3;
      float sn = smoothstep(0.5, 0.66, texture2D(uFoamT, p0 * 0.083 + 0.2).b * 0.62 + bk * 0.38) * (0.75 + 0.35 * fh); vec3 Ni = normalize(vec3(-sl.x + (fh - 0.5) * 0.12 * sn, 1.0, -sl.y + (gm.r - 0.5) * 0.1 * sn)); float nv = max(dot(Ni, V), 0.02), fi = 0.03 + 0.97 * pow(1.0 - nv, 5.0);
      vec3 ic = mix(dc, refl, fi * 0.85) + uSunCol * pow(max(dot(Ni, H), 0.0), 420.0) * 5.0 * (1.0 - sn); vec3 snow = vec3(0.8, 0.86, 0.93) * (uSunCol * max(dot(Ni, uSunDir), 0.0) * 0.318 + uSkyAmb * 0.95);
      ic = mix(ic, snow * 0.95, c0 * 0.75); ic = mix(ic, snow, sn * 0.92); col = mix(col, ic, m); col = mix(col, snow * vec3(0.8, 0.95, 1.0), rim * 0.8); } }
  // ── 马尾藻毯 ──
  if (uKind.x > 0.0) { vec2 wd = uWnd.xy, pw = p0 + (vP.xz - p0) * 0.5, q = vec2(dot(pw, wd), dot(pw, vec2(-wd.y, wd.x))); float n0 = texture2D(uFoamT, q * vec2(0.0038, 0.017) + 0.13).b, n1 = texture2D(uFoamT, q * vec2(0.014, 0.034)).b, cv = smoothstep(0.42, 0.72, n0 * 0.6 + n1 * 0.4) * (1.0 - 0.85 * sat(fld.b * 1.6));
    vec2 tq = pw * 0.43; vec4 t0 = texture2D(uFoamT, tq), t1 = texture2D(uFoamT, mat2(0.6, 0.8, -0.8, 0.6) * pw * 0.19 + 0.3); float hh = t0.r * 0.55 + t1.r * 0.45 + (n1 - 0.5) * 0.5, th2 = 1.02 - cv, m = smoothstep(th2 - 0.05 - 0.3 * sat(foot * 0.5), th2 + 0.08 + 0.3 * sat(foot * 0.5), hh) * smoothstep(0.0, 0.12, cv);
    vec2 dg = vec2(texture2D(uFoamT, tq + vec2(0.012, 0.0)).r - t0.r, texture2D(uFoamT, tq + vec2(0.0, 0.012)).r - t0.r) * (1.0 - smoothstep(12.0, 60.0, dist)); vec3 Nw = normalize(vec3(-sl.x * 0.6 - dg.x * 2.2, 1.0, -sl.y * 0.6 - dg.y * 2.2));
    float nl = max(dot(Nw, uSunDir), 0.0), tl = pow(max(dot(-V, uSunDir), 0.0), 3.0), bl = smoothstep(0.55, 0.9, texture2D(uFoamT, pw * 1.7).g) * (1.0 - smoothstep(10.0, 40.0, dist)); vec3 wc = mix(vec3(0.028, 0.018, 0.005), mix(vec3(0.15, 0.085, 0.016), vec3(0.36, 0.215, 0.04), t0.g * 0.6 + n1 * 0.5), smoothstep(0.12, 0.85, hh - th2 + 0.34)); wc = mix(wc, vec3(0.5, 0.35, 0.1), bl * 0.5) * mix(0.62, 1.25, smoothstep(0.35, 0.65, gm.b)) * mix(1.0, 0.72, sat(foot * 0.8));
    vec3 lit = wc * (uSunCol * (nl * 0.318 + tl * 0.22) + uSkyAmb * 1.05) + uSunCol * pow(max(dot(Nw, H), 0.0), 60.0) * 0.05; body = body * 0.6; col = mix(col, col * 0.55 + wc * Lt * 0.25, smoothstep(0.0, 0.4, cv) * (1.0 - m) * 0.55); col = mix(col, lit, m); }
  // ── 热泉海 ──  硫黄水色的暖斑、细泡，与贴着水面流动的蒸汽
  if (uKind.y > 0.0) { float v0 = smoothstep(0.52, 0.72, gm.b * 0.55 + gn.b * 0.45); col = mix(col, col + vec3(0.10, 0.12, 0.05) * Lt * (1.0 - fm2), v0 * 0.55 * (1.0 - F)); col = mix(col, vec3(0.7, 0.72, 0.7) * Lt, v0 * smoothstep(0.75, 0.95, texture2D(uFoamT, p0 * 0.9 + uTime * vec2(0.03, 0.05)).g) * 0.3 * (1.0 - smoothstep(6.0, 40.0, dist)));
    float s0 = texture2D(uFoamT, (p0 - uWnd.zw * 2.6) * 0.0093).b * 0.6 + texture2D(uFoamT, (p0 - uWnd.zw * 3.4 + vec2(0.0, uTime * 0.4)) * 0.031).b * 0.4; float st = smoothstep(0.4, 0.66, s0) * (0.16 + 0.88 * pow(1.0 - NVr, 3.0)) * smoothstep(3.0, 30.0, dist) * (0.35 + 0.65 * v0); vec3 sc = mix(uSkyAmb * 1.1 + uSunCol * 0.12, uFogSun, 0.25 * pow(max(dot(-V, uSunDir), 0.0), 4.0)); col = mix(col, sc, st * 0.8); }
  gl_FragColor = vec4(atmos(col, vP), 1.0);
}`;
