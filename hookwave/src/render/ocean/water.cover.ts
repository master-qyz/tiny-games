// 盖在水面之上的东西：荧光、冰、金藻、热水带、声波花纹。都是 main() 里的片段，直接读写其中的局部变量（p0 sl N V H body col refl fm2 fh …）。

/** 荧光藻：越受搅动越亮。暗处深蓝、亮处青白，里面嵌着一粒粒的闪；底子跟着小节缓缓起伏，拍子只推被搅动的部分 */
export const COVER_GLOW = /* glsl */ `
  if (uGlow.b > 0.0) { float g1 = texture2D(uFoamT, p0 * 0.29 + sl * 0.06).g, g2 = texture2D(uFoamT, p0 * 0.067 - uWnd.zw * 0.02).b, g3 = texture2D(uFoamT, p0 * 0.93 + sl * 0.1).g, g4 = fh;
    float ex = fld.g * (0.14 + 1.15 * g4 * g4 + 0.22 * g1) * (0.85 + 0.4 * uBeat.x) + min(ripV, 1.3) * 0.55 * (0.12 + 0.95 * g4 * g4 + 0.25 * g1) + ((d1.a + d2.a) * 0.8 + d0.a) * A * smoothstep(0.4, 0.62, g2) + fs * 0.75 * (0.3 + g4) + ft * 0.8 + fld.b * 0.05 * g1;
    vec2 gc = floor(p0 * 7.0); float gr = h21(gc), spark = pow(g3, 5.0) * step(0.55, h21(gc + floor(uTime * 1.6 + gr * 7.0))) * (1.0 - smoothstep(18.0, 60.0, dist)); ex += smoothstep(0.44, 0.8, g2) * smoothstep(0.4, 0.7, gm.b) * (0.06 + 0.24 * g4 * g4) + spark * (0.3 * smoothstep(0.45, 0.65, g2) + fld.g * 1.2);
    float e2 = ex / (1.0 + 0.35 * ex); col = mix(col, col * 0.35, fm2 * uNight); col += (uGlow * vec3(0.35, 0.42, 1.0) * e2 * 0.55 + uGlow * e2 * e2 * 1.15 + vec3(0.6, 0.9, 1.0) * pow(e2, 5.0) * 0.35) * mix(0.06, 1.0, uNight); }
  if (uKind.w > 0.0) { // 静海的浮游生物：成片漂着，一粒一粒慢慢明灭（三到八秒一次）；碰到船边和尾流就亮起来
    float b1 = texture2D(uFoamT, p0 * 0.0067 + uWnd.zw * 0.004 + uTime * 0.0004).b, b2 = texture2D(uFoamT, p0 * 0.029 + sl * 0.1 - uTime * 0.0013).b, bl = smoothstep(0.44, 0.66, b1 * 0.62 + b2 * 0.42), stir = sat(fld.r * 0.8 + ripV * 1.2 + fld.g); vec3 pc = mix(vec3(0.0, 0.85, 0.60), vec3(0.04, 0.36, 1.0), smoothstep(0.36, 0.64, gn.b)); float pt = 0.0;
    for (int k = 0; k < 3; k++) { float s = k == 0 ? 0.62 : k == 1 ? 1.7 : 4.1; vec2 q = p0 * s + float(k) * 17.3 + sl * 0.3, i = floor(q), f = q - i; float r = h21(i), r2 = h21(i + 7.7), rd = max((k == 0 ? 0.045 : k == 1 ? 0.032 : 0.02) * (0.6 + r2), foot * 0.7), d = length(f - 0.2 - 0.6 * vec2(r, r2)) / s, tw = 0.5 + 0.5 * sin(uTime * (0.8 + 1.2 * r2) + r * 40.0); pt += step(0.42, h21(i + 3.1)) * (0.15 + 0.85 * tw * tw) * exp(-d * d / (rd * rd)) * min(1.0, (k == 0 ? 0.075 : k == 1 ? 0.05 : 0.03) / rd) * (0.3 + 1.6 * r * r); }
    col += pc * uKind.w * ((bl * bl * 0.045 + stir * 0.13) * (0.15 + 1.9 * smoothstep(0.35, 0.7, b2)) + pt * (0.03 + 1.5 * bl * bl + 1.8 * stir) * (1.0 - smoothstep(60.0, 260.0, dist))) * (1.0 + 0.25 * uBeat.w); }
  if (uKind.w > 0.0 && sh.y < 60.0) { // 静海的岸线：贴岸一道细亮的荧光，往外散成一层薄青，跟着小节慢慢明暗
    float q = max(sh.y, 0.0) + (gm.b - 0.5) * 7.0, g1 = texture2D(uFoamT, p0 * 0.21 + sl * 0.05).g, g2 = texture2D(uFoamT, p0 * 0.051 + uWnd.zw * 0.01).b, pul = 0.72 + 0.28 * sin(uTime * 0.7 - sh.y * 0.16 + g2 * 5.0);
    float e = exp(-max(q, 0.0) * 0.55) * (0.5 + 0.9 * g1) + exp(-max(q, 0.0) * 0.032) * (1.0 - smoothstep(30.0, 60.0, q)) * (0.15 + 0.45 * smoothstep(0.42, 0.78, g2) * g1); col += vec3(0.05, 0.62, 0.55) * e * pul * uKind.w; }
`;

/** 冰封（霜天派、霜门）：三层裂纹做视差，透出下面的水色；雪粉按噪声堆积，边缘有厚度亮边 */
export const COVER_ICE = /* glsl */ `
  if (ice > 0.02) { float bk = texture2D(uFoamT, p0 * 0.053).b, im = ice + (bk - 0.5) * 0.7 + (texture2D(uFoamT, p0 * 0.21).b - 0.5) * 0.25, m = smoothstep(0.32, 0.38, im), rim = smoothstep(0.26, 0.33, im) * (1.0 - smoothstep(0.36, 0.5, im));
    if (im > 0.2) { vec2 pr = V.xz / max(V.y, 0.25), q = p0 * 0.061; float c0 = texture2D(uFoamT, q).a, c1 = texture2D(uFoamT, (p0 - pr * 0.22) * 0.061 * 1.7 + 0.2).a, c2 = texture2D(uFoamT, (p0 - pr * 0.6) * 0.061 * 0.8 + 0.6).a, cl = texture2D(uFoamT, (p0 - pr * 0.35) * 0.11).b;
      vec3 li = uSunCol * max(uSunDir.y, 0.0) * 0.318 + uSkyAmb, dc = mix(body, li * vec3(0.05, 0.36, 0.62), 0.55 + 0.3 * cl) + li * vec3(0.26, 0.66, 0.86) * (c1 * 0.34 + c2 * 0.18) + li * vec3(0.4, 0.78, 0.95) * smoothstep(0.55, 0.8, cl) * 0.3;
      float sn = smoothstep(0.5, 0.66, texture2D(uFoamT, p0 * 0.083 + 0.2).b * 0.62 + bk * 0.38) * (0.75 + 0.35 * fh); vec3 Ni = normalize(vec3(-sl.x + (fh - 0.5) * 0.12 * sn, 1.0, -sl.y + (gm.r - 0.5) * 0.1 * sn)); float nv = max(dot(Ni, V), 0.02), fi = 0.03 + 0.97 * pow(1.0 - nv, 5.0);
      vec3 ic = mix(dc, refl, fi * 0.85) + uSunCol * pow(max(dot(Ni, H), 0.0), 420.0) * 5.0 * (1.0 - sn); vec3 snow = vec3(0.78, 0.88, 0.97) * (uSunCol * max(dot(Ni, uSunDir), 0.0) * 0.318 + uSkyAmb * 0.95);
      ic = mix(ic, snow * 0.95, c0 * 0.75); ic = mix(ic, snow, sn * 0.92); col = mix(col, ic, m); col = mix(col, snow * vec3(0.7, 0.95, 1.0), rim * 0.8); } }
`;

/** 金藻：浮在水面的片状覆盖层，顺风成条带，边缘清楚，覆盖 15%~25%。它是盖在上面的东西，不和水色渐变 */
export const GLSL_WEED = /* glsl */ `
float weedCover(vec2 k, sampler2D t) { vec4 w = textureLod(t, k * vec2(0.00083, 0.0011) + 0.21, 0.0); vec2 q = k + (vec2(w.b, textureLod(t, k.yx * 0.00127 + 0.6, 0.0).b) - 0.5) * vec2(120.0, 95.0); // 先弯再拉长，三层尺度互不成倍：从山顶看下去才是随风漂的带子，不是贴图的格子
  float a = textureLod(t, mat2(0.97, 0.24, -0.24, 0.97) * q * vec2(0.0019, 0.0091) + 0.13, 0.0).b, b = textureLod(t, q * vec2(0.0067, 0.0253), 0.0).b, c = textureLod(t, k * 0.00061 + 0.7, 0.0).b; return smoothstep(0.526, 0.612, 0.5 + (a - 0.5) * 0.62 + (b - 0.5) * 0.34 + (c - 0.5) * 0.4); }
`;
export const COVER_WEED = /* glsl */ `
  if (uKind.x > 0.0) { vec2 wd = uWnd.xy, pw = p0 + (vP.xz - p0) * 0.5, q = vec2(dot(pw, wd), dot(pw, vec2(-wd.y, wd.x))); float n1 = texture2D(uFoamT, q * vec2(0.014, 0.034)).b, cv = weedCover(q, uFoamT) * (1.0 - 0.9 * sat(fld.b * 1.6)) * smoothstep(0.5, 2.0, sh.x);
    vec2 tq = pw * 0.43; const mat2 wr = mat2(0.6, 0.8, -0.8, 0.6); vec4 t0 = texture2D(uFoamT, tq), t1 = texture2D(uFoamT, wr * pw * 0.19 + 0.3); float hh = t0.r * 0.2 + t1.r * 0.42 + texture2D(uFoamT, wr * pw * 0.061 + 0.71).b * 0.3 + (n1 - 0.5) * 0.4 + (texture2D(uFoamT, q * vec2(0.021, 0.16)).b - 0.5) * mix(0.35, 0.2, smoothstep(60.0, 260.0, dist)), th2 = 0.98 - cv * 0.66, aw = 0.03 + 0.3 * sat(foot * 0.5), m = smoothstep(th2 - aw, th2 + aw, hh) * smoothstep(0.0, 0.1, cv); // 大块实心的毯子，边上才碎
    vec2 sdr = normalize(uSunDir.xz + 1e-4) * 0.42; float hs = texture2D(uFoamT, tq + sdr * 0.43).r * 0.2 + texture2D(uFoamT, wr * (pw + sdr) * 0.19 + 0.3).r * 0.42, rel = clamp((t0.r * 0.2 + t1.r * 0.42 - hs) * 5.0, -0.7, 1.0) * (1.0 - smoothstep(30.0, 110.0, dist)); // 朝太阳那侧亮、背侧暗：毯子有了厚度
    vec2 dg = vec2(texture2D(uFoamT, tq + vec2(0.012, 0.0)).r - t0.r, texture2D(uFoamT, tq + vec2(0.0, 0.012)).r - t0.r) * (1.0 - smoothstep(12.0, 60.0, dist)); vec3 Nw = normalize(vec3(-sl.x * 0.6 - dg.x * 2.2, 1.0, -sl.y * 0.6 - dg.y * 2.2));
    float nl = max(dot(Nw, uSunDir), 0.0) * 0.55 + 0.38 + 0.42 * rel, tl = pow(max(dot(-V, uSunDir), 0.0), 3.0), bl = smoothstep(0.55, 0.9, texture2D(uFoamT, pw * 1.7).g) * (1.0 - smoothstep(10.0, 40.0, dist)), edge = smoothstep(0.0, 0.16, hh - th2);
    vec3 wc = mix(vec3(0.2, 0.085, 0.008), mix(vec3(0.4, 0.24, 0.018), vec3(0.68, 0.43, 0.035), t0.g * 0.6 + n1 * 0.5), edge) * mix(0.75, 1.2, smoothstep(0.35, 0.65, gm.b)) * mix(0.5, 1.12, smoothstep(0.28, 0.62, t0.r * 0.6 + t1.r * 0.4)); wc = mix(wc, vec3(0.2, 0.27, 0.045), smoothstep(0.12, 0.42, hh - th2) * smoothstep(0.42, 0.62, texture2D(uFoamT, pw * 0.037 + 0.9).b) * 0.85); /* 厚处透出橄榄绿 */ wc = mix(wc, vec3(0.85, 0.62, 0.16), bl * 0.5);
    vec3 lit = wc * (uSunCol * (nl * 0.318 * 1.2 + tl * 0.2) + uSkyAmb * 1.05) + uSunCol * pow(max(dot(Nw, H), 0.0), 60.0) * 0.06; col = mix(col, col * 0.5, smoothstep(0.05, 0.5, cv) * (1.0 - m) * smoothstep(th2 - 0.2, th2, hh) * 0.7); col = mix(col, lit, m); fm2 = max(fm2, m); }
`;

/** 热水带：只在岸边 30 米内，乳青色，冒着细泡；贴水的蒸汽薄薄一层，不许把海染橙 */
export const COVER_HOT = /* glsl */ `
  if (uKind.y > 0.0 && sh.y < 60.0) { float v0 = smoothstep(0.46, 0.62, gm.b * 0.6 + texture2D(uFoamT, p0 * 0.021 + uWnd.zw * 0.004).b * 0.4) * (1.0 - smoothstep(14.0, 34.0, sh.y + (gn.b - 0.5) * 30.0)) * (1.0 - F); col = mix(col, vec3(0.16, 0.72, 0.6) * Lt * 0.95, v0 * 0.6 * (1.0 - fm2));
    col = mix(col, vec3(0.6, 0.78, 0.74) * Lt, v0 * smoothstep(0.75, 0.95, texture2D(uFoamT, p0 * 0.9 + uTime * vec2(0.03, 0.05)).g) * 0.35 * (1.0 - smoothstep(6.0, 40.0, dist))); }
`;

/** 声波花纹上色：夜里直接发光；白天先把线两侧的水压暗一点，亮线才立得住 */
export const COVER_CYM = /* glsl */ `
  if (uCymN > 0) { col *= 1.0 - cy.a * 0.45 * (1.0 - uNight) ; col += cy.rgb * mix(2.1, 1.25, uNight) * (0.55 + 0.45 * NV) * (1.0 - 0.6 * fm2); }
`;
