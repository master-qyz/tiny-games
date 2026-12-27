/**
 * 风暴云腹：紫与电蓝的光在云层里一团团地亮，天边裂一道缝，斜斜漏下天光。
 * 光敏安全：这里没有闪。每团光一次起落 ≥3 秒、只占一小块云，彼此错开，整屏亮度几乎不动；真正的闪电仍走 bolts → final.askFlash 那一个入口。
 */
export const GLSL_STORM = /* glsl */ `
uniform vec4 uStorm, uGap; // uStorm：强度、云腹染紫；uGap：天缝方向 xz、强度、暖度
float sh1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
/** cl 是云的预乘颜色与透射率 */
void stormGlow(vec3 d, inout vec4 cl) {
  if (uStorm.x + uStorm.y <= 0.0 || d.y < -0.01) return; float body = 1.0 - cl.a; vec2 p = d.xz / (max(d.y, 0.0) + 0.22);
  float n = textureLod(tW, p * 0.11 + 0.17, 0.0).a, m = textureLod(tW, p * 0.29 + vec2(uTime * 0.0013, 0.4), 0.0).a, l = dot(cl.rgb, vec3(0.25, 0.6, 0.15));
  cl.rgb = mix(cl.rgb, l * mix(vec3(0.82, 0.86, 1.65), vec3(1.42, 0.78, 1.95), smoothstep(0.38, 0.66, n)), uStorm.y * (0.45 + 0.4 * smoothstep(0.02, 0.4, d.y)));
  for (int k = 0; k < 2; k++) { float s = k == 0 ? 0.62 : 1.05; vec2 q = p * s + float(k) * 7.31, i = floor(q), f = fract(q); 
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = i + vec2(x, y); float r = sh1(c + 3.7), r2 = sh1(c + 19.1), w = 0.5 + 0.5 * sin(uTime * (0.55 + 0.5 * r2) + r * 6.2832); w *= w; w *= w; vec2 e = vec2(x, y) + 0.2 + 0.6 * vec2(r2, r) - f + (vec2(n, m) - 0.5) * 0.9; float g = dot(e, e);
      vec3 h = mix(vec3(0.40, 0.07, 1.0), vec3(0.06, 0.42, 1.0), smoothstep(0.35, 0.65, sh1(c + 41.3))); cl.rgb += h * (exp(-g * 9.0) * 1.0 + exp(-g * 2.6) * 0.22) * w * (0.35 + 1.9 * smoothstep(0.32, 0.68, m)) * body * uStorm.x * (k == 0 ? 0.62 : 0.34); } }
}
/** 天边的亮缝与漏下的几道光：朝太阳一道，侧后方再裂一道窄的，转到哪边都望得见出路 */
vec3 stormGap(vec3 d) {
  if (uGap.z <= 0.0 || d.y < -0.03 || d.y > 0.5) return vec3(0.0); float l = max(length(d.xz), 1e-3), a = min(acos(clamp(dot(d.xz / l, uGap.xy), -1.0, 1.0)), 0.32 + acos(clamp(dot(d.xz / l, vec2(-uGap.y, uGap.x) * 0.866 - uGap.xy * 0.5), -1.0, 1.0))), n = textureLod(tW, vec2(a * 0.42, d.y * 1.3 + 0.2), 0.0).a, y = d.y + (n - 0.5) * 0.045;
  float slit = exp(-pow(a / 0.72, 2.0)) * smoothstep(-0.02, 0.012, y) * (1.0 - smoothstep(0.035, 0.085, y)), halo = exp(-pow(a / 0.85, 2.0)) * exp(-max(d.y, 0.0) * 6.5) * 0.30, sx = dot(d.xz / l, vec2(-uGap.y, uGap.x));
  float ray = textureLod(tW, vec2((sx + (d.y - 0.1) * 0.9) * 1.9, 0.37), 0.0).a; ray = smoothstep(0.5, 0.72, ray) * exp(-pow(a / 0.5, 2.0)) * smoothstep(0.0, 0.05, d.y) * (1.0 - smoothstep(0.08, 0.34, d.y));
  return (mix(vec3(0.62, 0.92, 1.0), vec3(1.0, 0.86, 0.56), uGap.w * smoothstep(0.09, 0.0, y)) * (slit * 1.15 + ray * 0.22) + vec3(0.30, 0.52, 0.74) * halo) * uGap.z;
}`;
