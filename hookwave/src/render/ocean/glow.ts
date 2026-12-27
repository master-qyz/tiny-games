// 水里的体积光源：发光的大件把自己登记在这里，水下后期按解析式把光晕与光柱积进水体（没有抖动，低画质也有）。
import * as THREE from 'three';

export const GLOWS = 4;
/** a：位置与半径（半径 0 = 空位）；c：颜色与种类（w 0 = 球形光晕，1 = 竖直光柱，位置只看 xz） */
export const GLOW = { a: { value: Array.from({ length: GLOWS }, () => new THREE.Vector4()) }, c: { value: Array.from({ length: GLOWS }, () => new THREE.Vector4()) } };
export function setGlow(i: number, x: number, y: number, z: number, r: number, col: readonly number[], k = 1, pillar = false) { const c = GLOW.c.value[i]!; GLOW.a.value[i]!.set(x, y, z, k > 0 ? r : 0); c.set(col[0]! * k, col[1]! * k, col[2]! * k, pillar ? 1 : 0); }
export const clearGlow = () => { for (const a of GLOW.a.value) a.w = 0; };
/** 这片海的水下调色（tune.ts 的 under）：雾浓淡、亮度、光柱强弱；上下两头的颜色。水下后期与要把背后水色垫进去的半透东西共用一份 */
export const MED = { uMed: { value: new THREE.Vector3(1, 1, 1.25) }, uZen: { value: new THREE.Vector3(1.14, 1.12, 1.04) }, uNad: { value: new THREE.Vector3(0.3, 0.46, 0.72) } };
export const GLSL_TINT = 'uniform vec3 uMed, uZen, uNad; vec3 waterTint(vec3 rd) { return mix(uNad, uZen, smoothstep(-0.6, 0.42, rd.y)) * uMed.y; }';
export const GLSL_GLOW = /* glsl */ `
uniform vec4 uGlowA[${GLOWS}], uGlowC[${GLOWS}];
/** 从 o 沿 rd 走 L 米，一路收进来的光；K 为每米衰减 */
vec3 waterGlow(vec3 o, vec3 rd, float L, vec3 K) { vec3 s = vec3(0.0); for (int i = 0; i < ${GLOWS}; i++) { vec4 a = uGlowA[i], c = uGlowC[i]; if (a.w <= 0.0) continue; vec3 q = o - a.xyz;
    if (c.w < 0.5) { float b = dot(q, rd), h = sqrt(max(dot(q, q) - b * b, 0.0) + a.w * a.w * 0.06); s += c.rgb * (atan((L + b) / h) - atan(b / h)) / h * a.w * 0.12 * exp(-K * clamp(-b, 0.0, 60.0)); }
    else { float l = max(length(rd.xz), 1e-3), t = clamp(-dot(q.xz, rd.xz) / (l * l), 0.0, L); vec3 p = q + rd * t; float y = o.y + rd.y * t, d = length(p.xz) / a.w; s += c.rgb * exp(-d * d * 1.6) * min(1.0 / l, 2.5) * smoothstep(0.0, 3.0, t) * smoothstep(0.0, 5.0, -y) * exp(y * 0.022) * exp(-K * t); } }
  return s; }`;
