/** 海床专用的焦散网：单层取样才留得住一张连着的亮网（两层取小会把线条切成碎点），第二层只调亮暗。越深越糊、越淡。乘到直射光上，均值约 1 */
export const GLSL_CAUSTIC_NET = /* glsl */ `
uniform sampler2D uCaustics; uniform float uCausticsAmt;
float causticNet(vec3 wp) {
  if (uCausticsAmt <= 0.0 || wp.y > 0.3) return 1.0;
  float d = max(-wp.y, 0.0), b = clamp(d * 0.07 - 0.5, 0.0, 2.0); vec2 p = wp.xz - uSunDir.xz / max(uSunDir.y, 0.3) * wp.y, q = mat2(0.7986, -0.6018, 0.6018, 0.7986) * p;
  float a = texture2D(uCaustics, p * 0.082 + uTime * vec2(0.006, 0.004), b).r, e = texture2D(uCaustics, q * 0.047 - uTime * vec2(0.004, 0.006), b + 0.6).r;
  float n = min(0.36 + 1.75 * max(a - 0.14, 0.0) * (0.45 + 0.95 * e), 4.2);
  return 1.0 + (n - 1.0) * min(uCausticsAmt, 1.15) * exp(-d * 0.045) * (1.0 - smoothstep(-0.3, 0.2, wp.y));
}`;
