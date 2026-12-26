// 末道合成：体积光与泛光叠加 → 曝光 → 调色 → 胶片曲线 → 暗角 / 闪白 / 信箱边 → sRGB。
// 全部并成一遍，移动 GPU 上少几次全屏往返。
import * as THREE from 'three';
import type { SkyLook } from '../../core/types';
import { U } from '../shared';

export const VS_QUAD = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Lottes 曲线：中灰锚定、趾部与肩部都连续可调，肩部比 ACES 近似柔，0.8 白卡仍留有余地
const A = 1.2, D = 0.975, MAX = 14, MID_IN = 0.2, MID_OUT = 0.18, P = Math.pow;
const den = (P(MAX, A * D) - P(MID_IN, A * D)) * MID_OUT;
const B = (-P(MID_IN, A) + P(MAX, A) * MID_OUT) / den, C = (P(MAX, A * D) * P(MID_IN, A) - P(MAX, A) * P(MID_IN, A * D) * MID_OUT) / den;
const g = (x: number) => { const s = x.toFixed(6); return s.includes('.') ? s : s + '.0'; };
export const GLSL_TONE = /* glsl */ `
// 两条路混合：逐通道压缩（胶片感，高光自然走白）与按峰值等比压缩（色相不变）。只用前者，日落的橙会被压成土黄、热带海会发灰；只用后者，高光像塑料
vec3 filmic(vec3 c) {
  c = max(c, 0.0); float pk = max(max(c.r, c.g), max(c.b, 1e-4)); vec3 q = c / pk; q = mix(q, vec3(1.0), pk / (pk + 9.0)); // 越亮越往白走
  c = mix(c, vec3(dot(c, vec3(0.3, 0.45, 0.25))), 0.04);
  vec4 z = pow(vec4(c, pk), vec4(${g(A)})); z = z / (pow(z, vec4(${g(D)})) * ${g(B)} + ${g(C)});
  return clamp(mix(z.rgb, z.a * q, 0.55), 0.0, 1.0);
}`;

export interface FocusFx { vignette: number; desat: number; chroma: number; flash: number; letterbox: number }
export interface FinalPass {
  mat: THREE.ShaderMaterial; focus: FocusFx;
  /** 泛光与体积光贴图；为 null 时跳过 */
  bloom: THREE.Texture | null; bloomAmt: number; rays: THREE.Texture | null; raysCol: THREE.Vector3;
  exposure: number; /** 眼睛适应：天越黑抬得越多，由天空模块写 */ adapt: number;
  /** 立即写入调色；blend 0..1 为向目标混合的比例 */
  setGrade(g: SkyLook['grade'], blend?: number): void;
  sync(w: number, h: number, frame: number): void;
}

export function createFinal(): FinalPass {
  const u = {
    a: { value: null as THREE.Texture | null }, tBloom: { value: null as THREE.Texture | null }, tRays: { value: null as THREE.Texture | null },
    uAmt: { value: new THREE.Vector2() }, uRays: { value: new THREE.Vector3() }, uExp: { value: 1 }, uPx: { value: new THREE.Vector2(1, 1) }, uSeed: { value: 0 },
    uGain: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3() }, uSC: { value: new THREE.Vector2(1, 1) }, uDay: { value: new THREE.Vector2(1, 1) },
    uFocus: { value: new THREE.Vector4() }, uBox: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: VS_QUAD, depthTest: false, depthWrite: false,
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D a, tBloom, tRays; uniform vec2 uAmt, uPx, uSC, uDay; uniform vec3 uRays, uGain, uLift; uniform vec4 uFocus; uniform float uExp, uBox, uSeed;
    ${GLSL_TONE}
    void main(){
      vec2 q = vUv - 0.5; float r2 = dot(q, q); vec3 c;
      if (uFocus.z > 0.0) { vec2 o = q * r2 * uFocus.z * 0.05; c = vec3(texture2D(a, vUv + o).r, texture2D(a, vUv).g, texture2D(a, vUv - o).b); }
      else c = texture2D(a, vUv).rgb;
      if (uAmt.y > 0.0) c += texture2D(tRays, vUv).r * uRays;
      if (uAmt.x > 0.0) c += texture2D(tBloom, vUv).rgb * uAmt.x;
      c = max(c, 0.0) * uGain * uExp + uLift;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(mix(vec3(l), c, uSC.x * uDay.x * (1.0 - uFocus.y)), 0.0);
      c = 0.2 * pow(c * 5.0, vec3(uSC.y * uDay.y)); // 以 18% 灰为轴，灰卡读数不受反差影响
      vec2 v = q * vec2(1.0, 0.86); float vg = smoothstep(0.12, 0.62, dot(v, v) * 1.7);
      c *= 1.0 - vg * (0.16 + 0.84 * uFocus.x);
      c = filmic(c); c = mix(c, vec3(1.0), clamp(uFocus.w, 0.0, 1.0));
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      c *= step(uBox, min(vUv.y, 1.0 - vUv.y));
      // 三角分布抖动：夜空渐变在 8 位下会有明显色带
      vec2 p = gl_FragCoord.xy + uSeed; float n = fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))), m = fract(52.9829189 * fract(dot(p + 17.3, vec2(0.00583715, 0.06711056))));
      gl_FragColor = vec4(c + (n - m) / 255.0, 1.0);
    }`,
  });
  const tgt = { gain: new THREE.Vector3(1, 1, 1), lift: new THREE.Vector3(), sat: 1, con: 1 };
  const f: FinalPass = {
    mat, focus: { vignette: 0, desat: 0, chroma: 0, flash: 0, letterbox: 0 }, bloom: null, bloomAmt: 0, rays: null, raysCol: new THREE.Vector3(), exposure: 0.88, adapt: 1,
    setGrade(gr, k = 1) {
      const t = gr?.temp ?? 0, m = gr?.tint ?? 0; // temp>0 偏暖，tint>0 偏品红
      tgt.gain.set(1 + t * 1.1 + m * 0.4, 1 - m * 0.8, 1 - t * 1.4 + m * 0.4); tgt.gain.multiplyScalar(1 / (tgt.gain.x * 0.2126 + tgt.gain.y * 0.7152 + tgt.gain.z * 0.0722));
      const L = gr?.lift ?? [0, 0, 0]; tgt.lift.set(L[0], L[1], L[2]);
      u.uGain.value.lerp(tgt.gain, k); u.uLift.value.lerp(tgt.lift, k); u.uSC.value.lerp(new THREE.Vector2(gr?.sat ?? 1, gr?.contrast ?? 1), k);
    },
    sync(w, h, frame) {
      const o = f.focus; u.uFocus.value.set(o.vignette, o.desat, o.chroma, o.flash); u.uBox.value = o.letterbox; u.uExp.value = f.exposure * f.adapt; { const d = 1 - U.uNight.value; u.uDay.value.set(1 + 0.1 * d, 1 + 0.12 * d); } /* 白天多给一成反差与彩度；夜里本来就贴着趾部，再压就糊成黑 */
      u.uPx.value.set(1 / w, 1 / h); u.uSeed.value = (frame % 8) * 5.588;
      u.tBloom.value = f.bloom; u.uAmt.value.x = f.bloom ? f.bloomAmt : 0; u.tRays.value = f.rays; u.uAmt.value.y = f.rays ? 1 : 0; u.uRays.value.copy(f.raysCol);
    },
  };
  return f;
}
