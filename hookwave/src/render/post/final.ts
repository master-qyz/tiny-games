// 末道合成：体积光与泛光叠加 → 曝光 → 调色 → 胶片曲线 → 分离色调 → 暗角 / 闪白 / 信箱边 → sRGB。
// 全部并成一遍，移动 GPU 上少几次全屏往返。曝光、曲线与锚点见 ART §4，数字改动先改那里。
import * as THREE from 'three';
import { U } from '../shared';
import { applyGrade, gradeUniforms, type Grade } from './grade';
export type { Grade } from './grade';

export const VS_QUAD = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** 基准曝光。正午 adapt=1；黄金时刻 1.15、风暴 1.25、夜 2.2~2.8、hush 1.6，由天空写 */
export const EXPOSURE = 1.1;

// Lottes 曲线：中灰锚定、趾部与肩部都连续可调，肩部比 ACES 近似柔，0.8 白卡仍留有余地
const A = 1.2, D = 0.975, MAX = 14, MID_IN = 0.2, MID_OUT = 0.18, P = Math.pow;
const den = (P(MAX, A * D) - P(MID_IN, A * D)) * MID_OUT;
const B = (-P(MID_IN, A) + P(MAX, A) * MID_OUT) / den, C = (P(MAX, A * D) * P(MID_IN, A) - P(MAX, A) * P(MID_IN, A * D) * MID_OUT) / den;
const g = (x: number) => { const s = x.toFixed(6); return s.includes('.') ? s : s + '.0'; };
export const GLSL_TONE = /* glsl */ `
// 两条路混合：逐通道压缩（胶片感，高光自然走白）与按峰值等比压缩（色相不变）。只用前者，日落的橙会被压成土黄、热带海会发灰；只用后者，高光像塑料
vec3 filmic(vec3 c) {
  c = max(c, 0.0); float pk = max(max(c.r, c.g), max(c.b, 1e-4)); vec3 q = c / pk, hue = q; q = mix(q, vec3(1.0), pk / (pk + 9.0)); // 越亮越往白走
  c = mix(c, vec3(dot(c, vec3(0.3, 0.45, 0.25))), 0.04);
  vec4 z = pow(vec4(c, pk), vec4(${g(A)})); z = z / (pow(z, vec4(${g(D)})) * ${g(B)} + ${g(C)});
  vec3 o = mix(z.rgb, z.a * q, 0.55);
  o = mix(o, z.a * mix(hue, vec3(1.0), 0.28), 0.6 * smoothstep(2.0, 12.0, pk)); // 但招牌、熔岩、发光纹再亮也得留住自己的颜色；天空与受光面（峰值 < 2）不受影响
  return clamp(o, 0.0, 1.0);
}
vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
/** 线性辐亮度 → 屏幕 sRGB，等同正午画面的整条链（曝光、白天反差与彩度、曲线）。鱼卡立绘、图鉴缩略图用它，和世界里看到的才是同一个颜色 */
vec3 toScreen(vec3 c) { c = max(c, 0.0) * ${g(EXPOSURE)}; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, 1.1), 0.0); return toSrgb(filmic(0.2 * pow(c * 5.0, vec3(1.12)))); }`;

/** flash 是全游戏闪白的唯一入口（直接赋值，随便写），由末道限流；其余字段每帧写当前值。chroma / radial 只许一闪而过 */
export interface FocusFx { vignette: number; desat: number; chroma: number; flash: number; letterbox: number; /** 径向模糊 0..1（冲刺、BREAK） */ radial: number; /** 径向模糊与色散的中心，屏幕 uv */ cx: number; cy: number }
export type FlashMode = 'full' | 'soft' | 'off';
export interface FinalPass {
  mat: THREE.ShaderMaterial; focus: FocusFx;
  /** 泛光与体积光贴图；为 null 时跳过 */
  bloom: THREE.Texture | null; bloomAmt: number; rays: THREE.Texture | null; raysCol: THREE.Vector3;
  exposure: number; /** 眼睛适应：天越黑抬得越多，由天空模块写 */ adapt: number;
  /** 写入调色；blend 0..1 为向目标混合的比例 */
  setGrade(g: Grade | undefined, blend?: number): void;
  /** 当前调色指定的泛光强度，null 为按昼夜默认 */ readonly gradeBloom: number | null;
  /** 设置项 Flashes。Soft 把闪白压到 0.25 并关掉色散与径向模糊；Off 全关 */ flashes: FlashMode;
  /** 不经过 focus.flash 的大面积明暗跳变（闪电照亮整片海天）先问它：返回 0..1 的允许幅度，0 表示这一次别闪。与 focus.flash 共用同一个 350ms 间隔 */
  askFlash(): number;
  sync(w: number, h: number, frame: number, dt?: number): void;
}
/** 两次闪光之间至少隔这么久（毫秒换成秒）；1 秒内最多 3 次，光敏安全的硬规矩 */
const GAP = 0.35;

export function createFinal(): FinalPass {
  const gu = gradeUniforms(), u = {
    ...gu, a: { value: null as THREE.Texture | null }, tBloom: { value: null as THREE.Texture | null }, tRays: { value: null as THREE.Texture | null },
    uAmt: { value: new THREE.Vector2() }, uRays: { value: new THREE.Vector3() }, uExp: { value: 1 }, uSeed: { value: 0 }, uDay: { value: new THREE.Vector2(1, 1) }, uFocus: { value: new THREE.Vector4() }, uBox: { value: 0 }, uRad: { value: new THREE.Vector4(0.5, 0.5, 0, 1) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: VS_QUAD, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D a, tBloom, tRays; uniform vec2 uAmt, uSC, uDay; uniform vec3 uRays, uGain, uLift, uGamma, uSh; uniform vec4 uFocus, uHi, uRad; uniform float uExp, uBox, uSeed;
    ${GLSL_TONE}
    void main(){
      vec2 q = vUv - 0.5; float r2 = dot(q, q); vec3 c;
      if (uFocus.z + uRad.z > 0.001) { // 冲刺与 BREAK：沿径向拖 7 下，红蓝各错开一点；中心三成保持清楚
        vec2 o = (vUv - uRad.xy) * vec2(uRad.w, 1.0); float k = smoothstep(0.12, 0.75, length(o)); vec2 d = (vUv - uRad.xy) * k; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed, vec2(0.06711056, 0.00583715)))); c = vec3(0.0); vec3 w = vec3(0.0);
        for (int i = 0; i < 7; i++) { float t = (float(i) + j) / 7.0 - 0.5; vec3 m = vec3(max(0.0, 1.0 + 2.0 * t), 1.0 - abs(t) * 0.8, max(0.0, 1.0 - 2.0 * t)); m = mix(vec3(1.0), m, step(0.001, uFocus.z)); c += texture2D(a, vUv - d * t * (uRad.z * 0.13 + uFocus.z * 0.035)).rgb * m; w += m; } c /= w;
      } else c = texture2D(a, vUv).rgb;
      if (uAmt.y > 0.0) c += texture2D(tRays, vUv).r * uRays;
      if (uAmt.x > 0.0) c += texture2D(tBloom, vUv).rgb * uAmt.x;
      c = max(c, 0.0) * uGain * uExp + uLift;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(mix(vec3(l), c, uSC.x * uDay.x * (1.0 - uFocus.y)), 0.0);
      c = 0.2 * pow(c * 5.0, vec3(uSC.y * uDay.y)); // 以 18% 灰为轴，灰卡读数不受反差影响
      vec2 v = q * vec2(1.0, 0.86); float vg = smoothstep(0.12, 0.62, dot(v, v) * 1.7);
      c *= 1.0 - vg * (0.05 + 0.95 * uFocus.x);
      c = pow(filmic(c), uGamma); l = sqrt(dot(c, vec3(0.2126, 0.7152, 0.0722))); c *= mix(uSh, uHi.rgb, smoothstep(uHi.a - 0.34, uHi.a + 0.34, l));
      c = min(mix(c, vec3(1.0), clamp(uFocus.w, 0.0, 1.0)), 1.0);
      c = toSrgb(c) * step(uBox, min(vUv.y, 1.0 - vUv.y));
      // 三角分布抖动：夜空渐变在 8 位下会有明显色带
      vec2 p = gl_FragCoord.xy + uSeed; float n = fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))), m = fract(52.9829189 * fract(dot(p + 17.3, vec2(0.00583715, 0.06711056))));
      gl_FragColor = vec4(c + (n - m) / 255.0, 1.0);
    }`,
  });
  let shown = 0, prev = 0, since = 9, ok = false, gb: number | null = null;
  const f: FinalPass = {
    mat, focus: { vignette: 0, desat: 0, chroma: 0, flash: 0, letterbox: 0, radial: 0, cx: 0.5, cy: 0.5 }, bloom: null, bloomAmt: 0, rays: null, raysCol: new THREE.Vector3(), exposure: EXPOSURE, adapt: 1, flashes: 'full',
    get gradeBloom() { return gb; }, setGrade(gr, k = 1) { gb = applyGrade(gu, gr, k); },
    askFlash() { if (f.flashes === 'off' || since < GAP) return 0; since = 0; ok = false; return f.flashes === 'soft' ? 0.25 : 1; },
    sync(w, h, frame, dt = 1 / 60) {
      const o = f.focus, fx = f.flashes === 'full' ? 1 : 0; since += dt;
      // 写的人每跳高一次算一次闪：离上次不足 350ms 的整个丢掉，画面沿着已有的余辉往下走；同一次闪允许 90ms 内爬到顶
      const want = Math.max(0, Math.min(1, o.flash)); if (want > prev + 0.03) { if (since >= GAP) { since = 0; ok = true; } else if (since > 0.09) ok = false; } prev = want; shown = ok ? want : Math.min(want, shown * Math.exp(-6 * dt));
      u.uFocus.value.set(o.vignette, o.desat, o.chroma * fx, shown * (f.flashes === 'full' ? 1 : f.flashes === 'soft' ? 0.25 : 0)); u.uRad.value.set(o.cx, o.cy, o.radial * fx, w / h); u.uBox.value = o.letterbox;
      u.uExp.value = f.exposure * f.adapt; const d = 1 - U.uNight.value; u.uDay.value.set(1 + 0.1 * d, 1 + 0.12 * d); /* 白天多给一成反差与彩度；夜里本来就贴着趾部，再压就糊成黑 */
      u.uSeed.value = (frame % 8) * 5.588;
      u.tBloom.value = f.bloom; u.uAmt.value.x = f.bloom ? f.bloomAmt : 0; u.tRays.value = f.rays; u.uAmt.value.y = f.rays ? 1 : 0; u.uRays.value.copy(f.raysCol);
    },
  };
  return f;
}
