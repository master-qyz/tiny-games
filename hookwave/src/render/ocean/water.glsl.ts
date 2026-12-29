// 水面材质：顶点做位移；片元 多级联法线 → 折射与吸收 → 浪尖透光 → 白沫 → 反射（天空 + 屏幕空间）→ 碎金与局部灯 → 覆盖物。
// 零件在 water.parts.ts，覆盖物（荧光、冰、金藻、热水、声波花纹）在 water.cover.ts。输出 alpha 是给时域累积的反应遮罩，不是透明度。
import { GLSL_ATMOS, GLSL_PLANAR, GLSL_SKYPANO, GLSL_SUN } from '../shared';
import { GLSL_GRID } from './grid';
import { surfGlsl } from './surface';
import { GLSL_CYM } from './cym';
import { COVER_FLOE, GLSL_FLOE } from './floes';
import { GLSL_MEDIUM, GLSL_WATER_PARTS } from './water.parts';
import { COVER_CYM, COVER_GLOW, COVER_HOT, COVER_ICE, COVER_WEED, GLSL_WEED } from './water.cover';
export { GLSL_MEDIUM };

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

/** lean：镜头固定在十几米高往下看时的精简版。水下、冰、藻、热水、声波花纹、局部灯这些分支整段不要，贴图能不取就不取 */
export const waterFrag = (o: { casc: number; ssr: number; far: boolean; detail: boolean; lean?: boolean }) => /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray;
#define SSR ${o.ssr}
${surfGlsl(o.casc)}
${GLSL_ATMOS}
${GLSL_SUN}
${GLSL_MEDIUM}
${GLSL_SKYPANO}
${GLSL_PLANAR}
uniform float uMask${o.lean ? ', uSsrOn' : ''}; uniform vec4 uBeat; uniform vec3 uShal, uDeep, uSss; uniform vec4 uRamp; uniform float uFine; // 水色：浅、深、透光 | 过渡起止水深 倒影强度 潟湖
${GLSL_WATER_PARTS}
${o.lean ? '' : GLSL_CYM + '\n' + GLSL_WEED + '\n' + GLSL_FLOE}
void main() { vec3 Lloc = vec3(0.0);
  vec3 toC = uCam - vP; float dist = length(toC); vec3 V = toC / dist; vec2 p0 = vQ.xy; float A = vQ.z;
  vec2 px = dFdx(p0), py = dFdy(p0); float lx = length(px), ly = length(py), foot = max(max(lx, ly) / uAniso, min(lx, ly));
  // ── 法线 ──
  vec4 d0 = texture(uDeriv, vec3(cascUv(p0, uCasc[0]), 0.0)), d1 = texture(uDeriv, vec3(cascUv(p0, uCasc[1]), 1.0));
  ${o.casc > 2 ? 'vec4 d2 = texture(uDeriv, vec3(cascUv(p0, uCasc[2]), 2.0));' : 'vec4 d2 = vec4(0.0, 0.0, 1.0, 0.0);'}
  ${o.detail ? `mat2 mr = mat2(0.62, 0.785, -0.785, 0.62) * ${o.casc > 2 ? '4.3' : '6.7'}; vec4 dd = texture(uDeriv, vec3(cascUv(mr * p0 + uWnd.zw * 1.7, uCasc[${o.casc - 1}]), ${o.casc - 1}.0));` : 'vec4 dd = vec4(0.0);'}
  vec4 gn = texture2D(uFoamT, (p0 - uWnd.zw * 2.2) * 0.00111), gm = texture2D(uFoamT, (p0 - uWnd.zw * 3.1) * 0.0071 + 0.4); float patchK = (gn.b - 0.5) * 1.2 + (texture2D(uFoamT, (p0 - uWnd.zw * 2.6) * 0.0049 + 0.77).b - 0.5) * 1.1; // 900 与 200 米两层风斑
  vec2 mic = vec2(0.0);
  ${o.lean ? '' : `if (dist < 15.0) { mat2 mq = mat2(-0.52, 0.854, -0.854, -0.52) * ${o.casc > 2 ? '14.0' : '27.0'}; vec2 q = mq * p0 - uWnd.zw * 3.0; mic = textureGrad(uDeriv, vec3(cascUv(q, uCasc[${o.casc - 1}]), ${o.casc - 1}.0), cascUv(mq * px, uCasc[${o.casc - 1}]), cascUv(mq * py, uCasc[${o.casc - 1}])).yx * (1.0 - smoothstep(4.0, 15.0, dist)); }`}
${o.lean ? '' : '  if (dist < uClip) discard;'}
  ${o.lean ? 'const bool under = false;' : 'bool under = !gl_FrontFacing;'}
  ${o.far ? `float fm = smoothstep(70.0, 380.0, dist); // 远处把同一级联换个角度与尺度再取一次，用大尺度噪声混合，打散周期
  if (fm > 0.0) { mat2 m2 = mat2(0.88, 0.475, -0.475, 0.88) * 0.73; vec2 q = m2 * p0 + 71.0, gx = m2 * px, gy = m2 * py; float w = fm * smoothstep(0.38, 0.62, gn.b * 0.6 + gm.b * 0.4), nr = 1.0 / sqrt(w * w + (1.0 - w) * (1.0 - w));
    vec4 e0 = textureGrad(uDeriv, vec3(cascUv(q, uCasc[0]), 0.0), cascUv(gx, uCasc[0]), cascUv(gy, uCasc[0])), e1 = textureGrad(uDeriv, vec3(cascUv(q, uCasc[1]), 1.0), cascUv(gx, uCasc[1]), cascUv(gy, uCasc[1]));
    mat2 mt = mat2(0.88, -0.475, 0.475, 0.88); d0.xy = mix(d0.xy, mt * e0.xy, w) * nr; d1.xy = mix(d1.xy, mt * e1.xy, w) * nr; d0.a = mix(d0.a, e0.a, w); d1.a = mix(d1.a, e1.a, w); }` : ''}
  float gust = mix(0.55, 1.4, smoothstep(0.3, 0.7, gn.b * 0.65 + gm.b * 0.35)); // 猫爪风：大片亮暗不一的水色，海面才不像瓷砖
  float calmK = 1.0 - uSea.y; gust = mix(1.0, gust, 0.85);
  d2.xy *= mix(0.55, 1.0, uFine); vec2 sl = (d0.xy + (d1.xy + d2.xy) * gust) * A; float near = 1.0 - smoothstep(6.0, 45.0, dist);
  sl += (dd.xy * 0.95 + mic * 0.7) * uFine * gust * (1.0 - smoothstep(12.0, 90.0, dist)) * mix(0.35, 1.0, A) * (1.0 - 0.7 * uSea.y) + d1.xy * 0.25 * (1.0 - A);
  sl += vM.xy; vec2 slr = (d0.xy + d1.xy * gust * mix(1.0, 0.6, smoothstep(10.0, 60.0, dist))) * A + vM.xy; // 倒影只用大波的法线：细浪一参与，树影就碎成椒盐
  vec4 fld = vec4(0.0); if (uFldB.w > 0.0) { vec2 u = (p0 - uFldB.xy) * uFldB.z + 0.5; vec2 k = abs(u - 0.5); fld = textureLod(uFld, u, 0.0) * (1.0 - smoothstep(0.44, 0.5, max(k.x, k.y))); }
  float ripV = 0.0; if (uRipB.w > 0.0) { vec2 u = (p0 - uRipB.xy) * uRipB.z + 0.5; vec2 k = abs(u - 0.5); vec4 r = textureLod(uRip, u, 0.0) * (1.0 - smoothstep(0.4, 0.5, max(k.x, k.y))); sl += r.zw * 1.15; ripV = abs(r.y) * 0.8 + abs(r.x) * 1.4; ripV *= ripV * 3.0; }
  sl *= 1.0 - 0.55 * sat(fld.b); // 船过之后水面被抹平，留下一条光滑的水道
  ${o.lean ? '' : 'if (uRain > 0.0 && dist < 55.0) sl += rainGrad(vP.xz) * (1.0 - smoothstep(20.0, 55.0, dist)) * sat(uRain * 1.4);'}
  float ice = fld.a; sl *= 1.0 - 0.9 * ice;
  vec4 cy = vec4(0.0); ${o.lean ? '' : 'if (uCymN > 0) { vec2 cg; cy = cymatics(vP.xz, foot, uBeat.w, cg); sl += cg; }'}
  vec3 N = normalize(vec3(-sl.x, 1.0, -sl.y)); float var = varAt(max(foot * 1.6, uTexel)) * gust * gust * mix(0.4, 1.0, A) * mix(0.1, 1.0, ${o.detail ? 'smoothstep(8.0, 80.0, dist)' : '1.0'}) + uRain * 0.006 * smoothstep(8.0, 55.0, dist);
  var = max(var * (1.0 + 0.5 * patchK), 0.0); float sig = sqrt(var), alpha = sqrt(2.0 * var + 0.0009);
  vec2 uv = gl_FragCoord.xy / uRes; vec3 fwd = -vec3(uView[0].z, uView[1].z, uView[2].z); float cosF = max(dot(-V, fwd), 0.05); float wz = dist * cosF;
  vec3 Lt = seaLight(), Lw = mix(Lt, vec3(dot(Lt, vec3(0.3, 0.5, 0.2))), 0.35); vec3 col; float cs = cloudShade(vP); // 水色跟着受光走，但不全染成光的颜色

  if (under) { // ── 从水下看水面：斯涅尔窗与全反射 ──
    vec3 I = -V, Nd = -N; float ci = max(dot(V, Nd), 0.0), s2 = 1.777 * (1.0 - ci * ci), dep = max(0.0, -uCam.y); vec3 Rr = reflect(I, Nd); Rr.y = -abs(Rr.y);
    float shl = 1.0 - smoothstep(4.0, 26.0, vM.w); vec3 tir = mix(mediumCol(Rr, dep) * 0.95, mediumCol(normalize(vec3(Rr.x, max(Rr.y, -0.12) + 0.2, Rr.z)), dep * 0.6) * 1.35 + uShal * Lt * 0.22, shl); /* 浅水里被全反射回来的是亮沙底映出的青，不是深海的蓝 */ { float t = max(vM.w, 0.5) / max(-Rr.y, 0.06); vec4 c = uProj * uView * vec4(vP + Rr * t, 1.0); vec2 q = c.xy / max(c.w, 1e-3) * 0.5 + 0.5; // 全反射里映着海床：一次取样的近似倒影
      vec2 f = smoothstep(vec2(0.0), vec2(0.1), q) * (1.0 - smoothstep(vec2(0.9), vec2(1.0), q)); if (c.w > 0.0) tir = mix(tir, scn(clamp(q, 0.0, 1.0)) * 0.9 + tir * 0.3, f.x * f.y * exp(-t * 0.16)); } float F = 1.0; vec3 tr = vec3(0.0);
    if (s2 < 1.0) { float ct = sqrt(1.0 - s2), rs = (1.333 * ci - ct) / (1.333 * ci + ct), rp = (ci - 1.333 * ct) / (ci + 1.333 * ct); F = 0.5 * (rs * rs + rp * rp); vec3 T = normalize(1.333 * I + (1.333 * ci - ct) * Nd); T.y = abs(T.y);
      tr = env(T, 0.12); vec2 q = uv + (mat3(uView) * vec3(sl.x, 0.0, sl.y)).xy * 0.06; float zq = textureLod(uSceneDepth, q, 0.0).r; if (zq < 0.99999 && linZ(zq) > wz) { vec3 c = scn(q); tr = mix(tr, c, 0.9); }
      float sd = max(dot(T, uSunDir), 0.0); tr += uSunCol * (pow(sd, 900.0) * 22.0 + pow(sd, 60.0) * 0.5); }
    F = mix(F, 1.0, smoothstep(0.93, 1.02, s2)); col = mix(tr, tir, F); col += uGlow * (fld.g * 0.8 + d1.a * 0.4) * uNight;
    float fo = sat(fld.r + (d0.a + d1.a) * uSea.x * A); col = mix(col, Lt * vec3(0.5, 0.62, 0.66) * 0.6, fo * 0.6); col += cy.rgb * 1.2; gl_FragColor = vec4(min(col, vec3(40.0)), mix(1.0, 0.35, uMask)); return;
  }
  float NV = max(dot(N, V), 0.02);
  // ── 折射 ──
  float z0 = linZ(textureLod(uSceneDepth, uv, 0.0).r); float th0 = max(0.0, z0 / cosF - dist); vec2 dv = (mat3(uView) * vec3(sl.x, 0.0, sl.y)).xy * vec2(uProj[0][0], uProj[1][1]);
  vec2 ruv = clamp(uv - dv * min(th0, 5.0) * 0.16 / max(dist, 1.0) * smoothstep(0.0, 0.5, th0), 0.001, 0.999); float zr = linZ(textureLod(uSceneDepth, ruv, 0.0).r); if (zr < wz + 0.02) { ruv = uv; zr = z0; }
  float th = max(0.0, zr / cosF - dist), vert = max(th * max(abs(V.y), 0.03), 0.045 * smoothstep(0.03, 0.3, vM.w)), // 海床网格与深度图差几厘米，贴着水面时会露出三角形的折线：深度图说有水就当有水
    dep = min(vert, max(vM.w, vert * 0.6) + 4.0);
  vec3 bed = scn(ruv); bed *= mix(0.6, 1.0, smoothstep(0.0, 0.1, vert)); // 薄薄一层水下的湿沙
  float path = vert * (1.05 + inversesqrt(1.0 - (1.0 - V.y * V.y) * 0.5627)) + mix(3.0, 1.0, uRamp.w) * smoothstep(0.03, 0.8, vert), rampD = max(vM.w, min(vert, 2.0)); // 光进水后折得很陡，斜着看也只多穿一半水：远处的浅滩照样见底
  vec3 T = exp(-uAbsorb * path);
  // 水体自己的颜色：浅处 uShal、深处 uDeep（按 pal 反解），透过率决定露多少底
  vec3 S = mix(uShal, uDeep, smoothstep(uRamp.x, uRamp.y, rampD)) * Lw * (1.0 + 0.16 * patchK + 0.12 * (gm.b - 0.5)) * mix(0.72, 1.0, cs);
  vec3 body = bed * T + S * (1.0 - exp(-(uAbsorb * 1.0 + 0.016) * path));
  body *= 1.0 + mix(0.42, 0.95, smoothstep(9.0, 22.0, uSea.z)) * dot(sl, normalize(V.xz + 1e-4)) * (1.0 - smoothstep(60.0, 400.0, dist)); // 朝向镜头的坡面看进水里更深，背面更浅：水色随波起伏，不是一块平板
  // ── 浪尖透光 ──
  float back = pow(max(dot(-V, uSunDir), 0.0), 4.0) * smoothstep(0.09, 0.2, uSunDir.y) + uFlash * 0.8, hs = sat(vQ.w / max(uSwB[2].w * 0.55, 0.2)), steep = sat(length(sl) * 1.1), nv1 = 1.0 - NV;
  body += uSss * ((uSunCol * cs + uFlash * 2.0) * back * hs * nv1 * nv1 * 0.55 + Lw * (0.05 * hs + 0.12 * steep * hs));
  if (uSea.z > 12.0) { float tk = smoothstep(12.0, 22.0, uSea.z), cr = smoothstep(0.25, 0.95, vQ.w / max(uSwB[2].w * 0.5, 0.4) + 0.35 * steep), fv = pow(1.0 - abs(V.y), 3.0); body += uSss * Lw * tk * (cr * cr * (0.30 + 0.75 * nv1) * (0.55 + 0.9 * steep) + 0.10 * steep) * (0.35 + 0.65 * fv); } // 大浪的浪头薄，整片天光从背面透过来：没有太阳也得是亮青的
  float bs = dist < 120.0 ? nearShadow(vP, vec3(0.0, 1.0, 0.0)) : 1.0; body *= 0.55 + 0.45 * bs; // 船影只压散射项
  // ── 白沫 ──
  vec2 sh = shoreAt(p0); float fc = 0.0, fs = 0.0, wet = 0.0;
  fc = (d0.a * 1.05 + d1.a * 0.75 + d2.a * 0.35) * uSea.x * mix(0.55, 1.25, gm.b);
  if (uSwB[2].w > 1.6) { vec2 qw = vec2(dot(p0, uWnd.xy), dot(p0, vec2(-uWnd.y, uWnd.x))); float cn = texture2D(uFoamT, qw * vec2(0.034, 0.0095) + d0.xy * 0.06).b, cm = texture2D(uFoamT, qw * vec2(0.09, 0.041) + 0.3).b, h0 = vQ.w / uSwB[2].w, bw = smoothstep(1.6, 4.0, uSwB[2].w); fc += bw * (smoothstep(0.3, 0.6, h0 + (cn - 0.5) * 0.7) * (0.35 + 0.75 * cm) + smoothstep(0.47, 0.72, cn * 0.6 + cm * 0.4) * smoothstep(-0.25, 0.35, h0) * 0.42); } // 巨浪的浪头是解析波，雅可比场里没有它，按浪高补一顶白冠
  if (uSea.z > 8.0) { vec2 w = uWnd.xy, q = vec2(dot(p0, w), dot(p0, vec2(-w.y, w.x))); q.y += (gn.b - 0.5) * 46.0 + (gm.b - 0.5) * 15.0; float st = texture2D(uFoamT, q * vec2(0.0031, 0.021) + d0.xy * 0.03).b * 0.55 + texture2D(uFoamT, q.yx * vec2(0.057, 0.0083) + 0.37).b * 0.45; // 先让条纹跟着大片风斑弯一弯、断一断，从高处看才不是一把梳子
    float k = smoothstep(8.0, 17.0, uSea.z); fc += smoothstep(0.47, 0.68, st) * k * 1.35 * smoothstep(0.3, 0.68, gn.b * 0.55 + gm.b * 0.45); } // 大风把白沫拉成顺风长条
  if (sh.x < 6.0 && uShoreB.w > 0.5) {
    float ph = shoreWave(p0, sh).y, n = shoreNoise(p0), age = fract((ph - 1.15) / 6.2831853), brk = (1.0 - smoothstep(0.7, 2.1 + 0.5 * n, sh.x)) * smoothstep(-0.5, 0.15, sh.x) * (1.0 - step(0.01, uRamp.w) * smoothstep(9.0, 24.0, sh.y)); // 潟湖的礁坪又宽又浅，离岸远了就不许起浪线
    float wid = floor((ph - 1.15) / 6.2831853), seg = texture2D(uFoamT, p0 * 0.0131 + wid * vec2(0.37, 0.61)).b, gap = smoothstep(0.34, 0.56, seg + 0.25 * (1.0 - smoothstep(0.2, 1.2, sh.x))); // 每一道浪各有各的断口，才不像等高线
    float roll = mix(0.7, exp(-age * mix(16.0, 9.0, seg)) + exp(-age * 2.6) * mix(0.24, 0.42, smoothstep(40.0, 260.0, dist)), smoothstep(0.0, 0.025, age)) + smoothstep(0.96, 1.0, age) * 0.7; /* 浪头前后要接得上：断一截就会勾出一圈细线 */ fs = brk * roll * gap * (0.9 + 0.2 * n) * smoothstep(0.02, 0.2, uShoreK.x);
    float n1 = 0.5 + 0.5 * n, ln = texture2D(uFoamT, p0 * 0.047 + 0.6).b, vl = vert + (ln - 0.5) * 0.09, lip = (1.0 - smoothstep(0.02, 0.055 + 0.05 * n1, vl)) * smoothstep(0.0, 0.012, vert) * (1.0 - smoothstep(0.5, 1.5, sh.x)); // 水舌前缘一道细边；身后是稀疏的丝网。远看才补成一圈白，近看不许糊成一床棉被
    fs *= 1.0 + 0.5 * smoothstep(9.0, 17.0, uSea.z); fs += lip * (0.45 + 0.6 * ln) * smoothstep(-0.6, 0.0, sh.x + 0.4) * (1.0 - 0.6 * uSea.y) + (1.0 - smoothstep(0.1, 0.9 + 1.5 * n1, sh.x)) * (mix(0.03, 0.42, smoothstep(40.0, 260.0, dist)) + 0.24 * smoothstep(0.5, 0.7, ln)) * (0.72 + 0.34 * sin(ph + 0.6)) * (1.0 - 0.55 * uSea.y); }
  float on = ${o.lean ? 'vert > 0.9 ? 0.5 : ' : ''}texture2D(uFoamT, p0 * 0.11 + uWnd.zw * 0.03).b, os = 0.5 + 0.5 * sin(uTime * 0.9 + p0.x * 0.35 + p0.y * 0.3), obj = (1.0 - smoothstep(0.0, 0.12 + 0.75 * smoothstep(0.35, 0.72, on * 0.7 + os * 0.3), vert)) * smoothstep(0.5, 1.3, sh.x); fs += obj * (0.34 + 0.5 * on * (0.6 + 0.6 * os)) * mix(1.0, 0.25, uSea.y); // 礁石、船舷贴水处
  float ft = 0.0, throat = 0.0, boil = 0.0;
  for (int i = 0; i < ${8}; i++) { if (i >= uFeatN) break; vec4 a = uFeatA[i], b = uFeatB[i]; vec2 d = p0 - a.xy; float q = length(d) / a.z; if (q > 2.4 && b.x != 3.0) continue; // 长沟、长浪是一长条，不能按离中点多远来裁
    if (b.x == 2.0) { float g = sat(1.0 - q), th3 = atan(d.y, d.x), lq = log(q + 0.05), wv = (gm.b - 0.5) * 2.4 + (gn.b - 0.5) * 2.0, arm = 0.5 + 0.5 * sin(3.0 * th3 + 7.0 * lq + b.w + 0.9 + wv), arm2 = 0.5 + 0.5 * sin(7.0 * th3 + 16.0 * lq + 2.33 * b.w + wv * 2.0); float a2 = th3 + b.w / 3.0 + 2.33 * lq; // 旋臂与拉丝沿同一条对数螺线
      float st = textureLod(uFoamT, vec2(a2 * 0.95493, lq * 0.22), max(0.0, log2(320.0 * foot / (a.z * (q + 0.05))))).r, st2 = textureLod(uFoamT, vec2(a2 * 1.90986 + 0.3, lq * 0.5), max(0.0, log2(640.0 * foot / (a.z * (q + 0.05))))).r;
      fc *= 1.0 - 0.9 * smoothstep(0.0, 0.3, g); ft += (arm * arm * arm * (0.5 + 0.75 * st) + arm2 * arm2 * 0.32 * st2 + 0.2 * st * st2 + exp(-pow((q - 0.2) / 0.05, 2.0)) * 0.35 * st2) * smoothstep(0.07, 0.24, q) * smoothstep(0.0, 0.3, g) * 1.05; throat = max(throat, 1.0 - smoothstep(0.02, 0.34, q)); }
    else if (b.x == 1.0) { float g = max(0.0, 1.0 - q * q * q / 2.6), th3 = atan(d.y, d.x), k = sat(a.w * 0.2); float run = textureLod(uFoamT, vec2(th3 * 1.90986, q * 0.24 - uTime * 0.035), max(0.0, log2(620.0 * foot / (a.z * (q + 0.15))))).r, run2 = textureLod(uFoamT, vec2(th3 * 0.95493 + 0.4, q * 0.16 - uTime * 0.02), max(0.0, log2(320.0 * foot / (a.z * (q + 0.15))))).b; // 水从隆起的背上成股泻下
      ft += (smoothstep(0.46, 0.8, run2) * (0.35 + 0.75 * run) * smoothstep(0.12, 0.8, q) + exp(-pow((q - 1.22) / 0.17, 2.0)) * (0.35 + 0.7 * run) * 0.85 + 0.12) * smoothstep(0.0, 0.25, g + 0.12) * k; boil = max(boil, g * k); }
    else if (b.x == 4.0) { float x = (length(d) - b.z) / b.y; ft += exp(-2.2 * (x - 0.1) * (x - 0.1)) * sat(abs(a.w) * 0.42) * (0.45 + 0.75 * gm.b) + exp(-0.5 * (x + 2.2) * (x + 2.2)) * sat(abs(a.w) * 0.2) * 0.55 * gm.b; }
    else if (b.x == 3.0) { float v = abs(d.x * -cos(b.y) + d.y * sin(b.y)) / a.z, u = abs(dot(d, vec2(-sin(b.y), -cos(b.y)))) / b.z, e = 1.0 - smoothstep(0.6, 1.0, u); ft += exp(-9.0 * (v - 1.05) * (v - 1.05)) * 0.75 * e * (0.5 + gm.b) * sat(abs(a.w) * 1.2); throat = max(throat, (1.0 - smoothstep(0.1, 0.95, v)) * 0.75 * e * step(0.0, a.w)); } }
  body *= 1.0 - 0.82 * throat;
  // 尾流：再厚也留着网眼，被大块噪声撕成一绺一绺，底下是打进水里的气泡，发亮发青
  float wk = 0.0; if (fld.r > 0.003) { float wn = texture2D(uFoamT, p0 * 0.083 + 0.17).b * 0.6 + gm.b * 0.4; wk = (1.0 - exp(-fld.r * 1.5)) * (0.34 + 0.52 * smoothstep(0.32, 0.66, wn) + 0.3 * smoothstep(1.0, 2.6, fld.r)) * (1.0 - 0.8 * uSea.y * uSea.y); }
  float cov = sat((fc * A + ft + fs + wk) * (1.0 - ice)), fw = 0.16 + 0.34 * sat(foot * 0.45), fh${o.lean ? ' = 0.5' : ''}, fm2 = ${o.lean ? 'cov < 0.02 ? 0.0 : ' : ''}foamMask(p0 + (vP.xz - p0) * 0.3, cov, fw, fh);
  body += uSss * Lw * 0.2 * sat(cov * 0.8 + (fld.r * 0.9 + fld.b * 0.55) * (1.0 - 0.85 * uSea.y * uSea.y) + boil * 0.4); // 沫下气泡让水发亮发青
  // ── 反射 ──
  float NVr = max(dot(N, V), 0.0); float sg2 = max(sig, 0.105 * (1.0 - uSea.y) * smoothstep(12.0, 120.0, dist)); vec3 Nr = normalize(N + vec3(V.x, 0.0, V.z) * sg2 * 0.95 * (1.0 - NVr)); vec3 R = reflect(-V, Nr); R.y = abs(R.y) + 0.004; R = normalize(R);
  float F = 0.02 + 0.98 * pow(1.0 - NVr, 5.0 * exp(-2.69 * sg2)) / (1.0 + 22.7 * pow(sg2, 1.5)); // 再平的海远处也有浪坡朝着人：照进来的是高处更蓝的天，不是天边那条白。少了这一下，风小的上午整片海发白
  float rough = clamp(max(sqrt(alpha) * 0.72, 0.21 * calmK), 0.0, 0.8); // 有风的海面倒影总要糊一点：云的硬边照进来就成了一块块补丁
  vec3 refl = skyRefl(R, rough); F *= uRamp.z * (1.0 - uRamp.w * 0.62 * (1.0 - smoothstep(2.0, 13.0, vM.w))); // 潟湖的浅水压住反光，见底才是卖点
  ${o.lean ? '' : 'if (uPlanarK > 0.0) { vec2 ps = slr + (sl - slr) * 0.35; vec4 pl = planar(vP, normalize(vec3(-ps.x * 2.6, 1.0, -ps.y * 2.6))); refl = mix(refl, pl.rgb * (1.0 + clamp(dot(ps, V.xz) * 5.0, -0.45, 0.8)), pl.a); }'} // 坡度放大两倍多，招牌的倒影才会碎成一截一截的光带 // 平面反射只在黑夜的海里开，开了就不再走屏幕空间那一套
#if SSR > 0
  if (F > ${o.lean ? '0.045 && uSsrOn > 0.5' : '0.03 && uPlanarK <= 0.0'}) { float kf = mix(0.85, 0.5, smoothstep(15.0, 90.0, dist)); vec2 sq = mix(slr, sl, 0.35 * near) * kf; vec3 Rs = reflect(-V, normalize(vec3(-sq.x, 1.0, -sq.y))); Rs.y = abs(Rs.y) + 0.002; Rs = normalize(Rs); // 倒影用收敛些的法线，远处才连成片
    vec4 s = ssr(vP + vec3(0.0, 0.03, 0.0), Rs, dist);
    if (s.a > 0.0) refl = mix(refl, s.rgb, s.a * (1.0 - smoothstep(0.55, 0.8, rough)) * mix(1.0, 0.78, calmK)); else refl = mix(refl, s.rgb, -s.a * (1.0 - smoothstep(0.03, 0.1, rough)) * smoothstep(0.2, 0.6, uSea.y)); } // 屏幕上的云没有预滤波，只在近处平滑的水面上用
#endif
  refl *= 1.0 - 0.6 * throat;
  col = mix(body, refl, F);
  // ── 太阳 / 月亮：平滑的光路打底，上面撒一层碎金 ──
  vec3 H = normalize(V + uSunDir); float NL = max(dot(N, uSunDir), 0.0), NH = max(dot(N, H), 0.0), a2 = alpha * alpha, dd2 = NH * NH * (a2 - 1.0) + 1.0; float D = a2 / (3.14159 * dd2 * dd2);
  float vis = 0.5 / (NL * sqrt(NV * NV * (1.0 - a2) + a2) + NV * sqrt(NL * NL * (1.0 - a2) + a2) + 1e-4), Fh = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  float sp = min(D * vis * Fh * NL, 14.0); vec3 sunK = uSunCol * uSea.w * cs * (1.0 - fm2) * (1.0 - ice);
  col += sunK * sp * 0.72;
  ${o.far ? `{ vec2 hsl = -H.xz / max(H.y, 0.05) - sl; float v2 = var + 0.003 + 0.005 * calmK, pr = exp(-dot(hsl, hsl) / (2.2 * v2)); if (pr > 0.01) col += sunK * min(glints(p0, sqrt(lx * ly), hsl, v2) * (1.0 + 26.0 * Fh) * smoothstep(4.0, 26.0, dist) * smoothstep(0.0, 0.1, NL), 24.0 / max(uSunCol.r, 0.4)) * (1.0 - smoothstep(900.0, 2600.0, dist)); }` : ''}
  // ── 局部灯 ──
  if (uLightN > ${o.lean ? 99 : 0}) { vec3 dif; vec3 ls = waterLights(vP, N, V, clamp(0.05 + 0.25 * foot + sig * 0.6, 0.05, 0.22), dif); col += ls * (1.0 - fm2 * 0.8) + dif * (uShal + 0.015) * 0.35 * (1.0 - F); Lloc = dif; }
  // ── 白沫着色 ──
  { vec3 Nf = normalize(N + vec3((fh - 0.5) * 0.5, 0.0, (gm.r - 0.5) * 0.4)); float nl = max(dot(Nf, uSunDir), 0.0) * 0.8 + 0.2 * max(uSunDir.y, 0.0); vec3 fa = mix(uSkyAmb, vec3(dot(uSkyAmb, vec3(0.3, 0.5, 0.2))), 0.6 * (1.0 - uNight)), fcol = vec3(0.9, 0.95, 0.96) * (mix(uSunCol, vec3(dot(uSunCol, vec3(0.3, 0.5, 0.2))), 0.35) * nl * 0.3183 * mix(0.45, 1.0, cs) + fa * 1.05 + uFlash * 0.5 + Lloc) * mix(0.52, 1.1, sat(fh * 1.25)); col = mix(col, fcol, fm2 * 0.96); }  float thin1 = smoothstep(0.0, 0.05, vert); ${o.lean ? 'if (thin1 < 1.0) ' : ''}col = mix(scn(uv) * mix(0.62, 1.0, 1.0 - smoothstep(0.0, 0.03, vert)), col, max(thin1, fm2 * smoothstep(0.0, 0.012, vert))); // 水最薄的地方先淡掉：网格与缓坡相交的折线就看不见了
${o.lean ? '' : COVER_GLOW + COVER_FLOE + COVER_ICE + COVER_WEED + COVER_HOT + COVER_CYM}
  gl_FragColor = vec4(atmos(col, vP), mix(1.0, mix(0.27, 0.12, smoothstep(14.0, 60.0, dist)), uMask));
}`;
