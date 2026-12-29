// 时间性抗锯齿兼上采样：每帧把投影矩阵错开不到一个像素，按深度 + 上一帧 VP 找回历史，用邻域方差把历史夹住。没有速度缓冲，会自己动的东西靠反应遮罩（场景 RT 的 alpha）放开。
// 末尾的锐化（RCAS）与 low 档的 FXAA 也在这里：都是「最后一道往屏幕上画」。
import * as THREE from 'three';
import type { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { VS_QUAD } from './final';

const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
export const PHASES = 8;
const HAL = Array.from({ length: PHASES }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5] as const);

/** 一格九邻：窄核、宽核、均值、极值一趟攒齐 */
const NINE = /* glsl */ `float kN = 2.29 * mix(1.0, (uOut.x / uIn.x) * (uOut.x / uIn.x), 0.6), wN = 0.0, wW = 0.0, peak = 0.0; vec3 sN = vec3(0.0), sW = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(9.0), hi = vec3(-9.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 q = b + vec2(x, y), d = q - p; vec3 c = enc(texture2D(tC, q * px).rgb); float dd = dot(d, d), a = exp(-kN * dd), w = exp(-1.1 * dd); sN += c * a; wN += a; sW += c * w; wW += w; peak = max(peak, a); m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c); }`;
/** 精简版：先看十字五格，顺带瞧它们的 alpha（反应遮罩）；周围全是水就到此为止，不看四个斜角、也不去取四角深度。水占九成多画面，每个像素从二十一次取样减到十二次。权重横竖拆开算，少十四次指数 */
const NEAR9 = /* glsl */ `float kN = 2.29 * mix(1.0, (uOut.x / uIn.x) * (uOut.x / uIn.x), 0.6), wN = 0.0, wW = 0.0, peak = 0.0, a0 = 1.0, a1 = 0.0, cnt = 5.0; vec3 sN = vec3(0.0), sW = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(9.0), hi = vec3(-9.0);
  vec3 ox = b.x - p.x + vec3(-1.0, 0.0, 1.0), oy = b.y - p.y + vec3(-1.0, 0.0, 1.0), nx = exp(-kN * ox * ox), ny = exp(-kN * oy * oy), wx = exp(-1.1 * ox * ox), wy = exp(-1.1 * oy * oy);
#define TAP(I, J) { vec4 q_ = texture2D(tC, (b + vec2(float(I - 1), float(J - 1))) * px); vec3 c = enc(q_.rgb); float a = nx[I] * ny[J], w = wx[I] * wy[J]; sN += c * a; wN += a; sW += c * w; wW += w; peak = max(peak, a); m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c); a0 = min(a0, q_.a); a1 = max(a1, q_.a); }
  TAP(1, 1) float a5 = a0; TAP(0, 1) TAP(2, 1) TAP(1, 0) TAP(1, 2) bool sea = a0 > 0.1 && a1 < 0.3;
  if (!sea) { TAP(0, 0) TAP(2, 0) TAP(0, 2) TAP(2, 2) cnt = 9.0; }`;
const FS = (lean: boolean) => /* glsl */ `varying vec2 vUv; uniform sampler2D tC, tM, tH; uniform highp sampler2D tD; uniform vec2 uIn, uOut, uJit; uniform highp mat4 uRe, uReH, uLoc; uniform vec4 uHero; uniform float uExp, uFresh;
// 在压过的 YCoCg 里做统计与混合：否则一颗太阳碎金就能把邻域撑到谁都夹不住，或闪个不停
vec3 enc(vec3 c) { if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.0); /* 坏像素到此为止，进了历史就洗不掉 */ c = max(c, 0.0) * uExp; c /= 1.0 + max(c.r, max(c.g, c.b)); return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 dec(vec3 y) { float t = y.x - y.z; vec3 c = clamp(vec3(t + y.y, y.x + y.z, t - y.y), 0.0, 0.9995); return c / ((1.0 - max(c.r, max(c.g, c.b))) * uExp); }
void main() {
  vec2 p = vUv * uIn + uJit, b = floor(p) + 0.5, px = 1.0 / uIn;
  ${lean ? NEAR9 : ''}
  // 取五点里最近的深度来找历史、也由它决定反应值：轮廓外缘跟着前景走，边才不会碎
  vec3 g = vec3(0.0, 0.0, texture2D(tD, b * px).r); ${lean ? 'if (!sea) ' : ''}for (int i = 0; i < 4; i++) { vec2 o = vec2((i & 1) == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0); float d = texture2D(tD, (b + o) * px).r; if (d < g.z) g = vec3(o, d); }
  float z = g.z, re = ${lean ? 'sea ? a5 : ' : ''}clamp(texture2D(tM, (b + g.xy) * px).a, 0.0, 1.0);
  // 主体（玩家的船连同船上的人）跟着镜头走，按静物找历史会全错：落在它包围球里、又不是水的像素改用它自己的上一帧位姿
  vec4 c4 = vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0), lp = uLoc * c4; bool own = uHero.w > 0.0 && distance(lp.xyz / lp.w, uHero.xyz) < uHero.w && (re < 0.2 || re > 0.42) && re < 0.8;
  if (own) re *= 0.4;
  // 同时攒两份：窄核锐利，但只有历史接得上时才能用（一个输出像素不是每帧都有样本落在近旁）；宽核软一点，历史断掉的地方靠它，否则会织出网格
  ${lean ? '' : NINE}
  sN /= wN; sW /= wW; m1 /= ${lean ? 'cnt' : '9.0'}; vec3 sd = sqrt(max(m2 / ${lean ? 'cnt' : '9.0'} - m1 * m1, 0.0));
  vec4 h4 = own ? uReH * c4 : uRe * c4; vec2 u = h4.xy / h4.w * 0.5 + 0.5; float n = 0.0, bad = 0.0; vec3 h = sW;
  // 视差：同一像素上近一半的东西会错开多少输出像素。镜头几乎不动时历史对谁都成立，这时放宽夹取，细杆与缆绳才不会随抖动时有时无；一走起来就收紧，不留残影
  vec4 nr = uRe * vec4(c4.xy, 1.0 - max((1.0 - c4.z) * 2.0, 0.008), 1.0); float calm = own ? 0.0 : 1.0 - smoothstep(0.15, 0.7, length((nr.xy / nr.w * 0.5 + 0.5 - u) * uOut));
  if (uFresh < 0.5 && h4.w > 0.0 && all(greaterThan(u, vec2(0.0))) && all(lessThan(u, vec2(1.0)))) {
    // 五抽头 Catmull-Rom：双线性取历史会一帧比一帧糊
    vec2 o = 1.0 / uOut, sp = u * uOut, t1 = floor(sp - 0.5) + 0.5, f = sp - t1, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2, t0 = (t1 - 1.0) * o, t3 = (t1 + 2.0) * o, tc = (t1 + w2 / w12) * o;
    vec4 c0 = texture2D(tH, vec2(tc.x, t0.y)), c1 = texture2D(tH, vec2(t0.x, tc.y)), c2 = texture2D(tH, tc), c3 = texture2D(tH, vec2(t3.x, tc.y)), c4 = texture2D(tH, vec2(tc.x, t3.y)); float g0 = w12.x * w0.y, g1 = w0.x * w12.y, g2 = w12.x * w12.y, g3 = w3.x * w12.y, g4 = w12.x * w3.y;
    h = enc((c0.rgb * g0 + c1.rgb * g1 + c2.rgb * g2 + c3.rgb * g3 + c4.rgb * g4) / (g0 + g1 + g2 + g3 + g4)); float ha = texelFetch(tH, ivec2(u * uOut), 0).a; n = abs(ha) * 16.0;
    // 夹取盒的中心：邻域均值在一个内部像素里是平的，水面这种时时都被夹的地方会照出方格，所以会动的东西改以平滑的宽核为中心
    vec3 e = max(sd * mix(1.25, 0.75, smoothstep(0.0, 0.3, re)), 1e-4), cl = mix(clamp(m1, lo, hi), sW, smoothstep(0.05, 0.25, re)), d = h - cl, a = abs(d / e); float q = max(a.x, max(a.y, a.z)); if (q > 1.0) { h = cl + d * mix(1.0 / q, 1.0, ha < 0.0 ? 0.0 : mix(0.3, 0.72, calm) * (1.0 - smoothstep(0.0, 0.1, re))); n *= mix(0.75, 0.93, calm); bad = smoothstep(1.0, 3.0, q) * (1.0 - 0.6 * calm); } /* 静物留三成不夹：比像素还细的桅索才不会时有时无，露出背景的残影也只多活两帧 */ // 夹得动说明历史不可信，让它快点换新
  }
  // n 是攒了几帧：刚露出来的地方先快后慢地收敛，不会一上来就只信一成
  float keep = min(mix(0.90, 0.35, re), n / (n + 1.0)), sure = smoothstep(0.78, 0.89, keep) * (1.0 - 0.7 * bad); vec3 s = mix(sW, sN, sure);
  vec3 c = dec(mix(h, s, (1.0 - keep) * mix(1.0, clamp(peak * 1.2, 0.25, 1.0), sure))); if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.0);
  gl_FragColor = vec4(c, (re > 0.05 ? -1.0 : 1.0) * min(n + 1.0, 16.0) / 16.0); // 负号记「这里刚才是会动的东西」：静物的历史可以漏一点过夹取（细杆子才不断），会动的漏了就是残影
}`;
/** AMD 的稳健对比自适应锐化：五点十字，靠邻域极值把锐化量夹在不出白边的范围内 */
const FS_RCAS = /* glsl */ `varying vec2 vUv; uniform highp sampler2D a; uniform float uK;
void main() { ivec2 p = ivec2(gl_FragCoord.xy), M = textureSize(a, 0) - 1; vec3 b = texelFetch(a, clamp(p + ivec2(0, 1), ivec2(0), M), 0).rgb, d = texelFetch(a, clamp(p - ivec2(1, 0), ivec2(0), M), 0).rgb, e = texelFetch(a, min(p, M), 0).rgb, f = texelFetch(a, clamp(p + ivec2(1, 0), ivec2(0), M), 0).rgb, h = texelFetch(a, clamp(p - ivec2(0, 1), ivec2(0), M), 0).rgb;
  vec3 mn = min(min(b, d), min(f, h)), mx = max(max(b, d), max(f, h)), l0 = min(mn, e) / max(4.0 * mx, 1e-3), l1 = (1.0 - max(mx, e)) / min(4.0 * mn - 4.0, -1e-3), q = max(-l0, l1); float k = max(-0.1875, min(max(q.r, max(q.g, q.b)), 0.0)) * uK;
  gl_FragColor = vec4((k * (b + d + f + h) + e) / (4.0 * k + 1.0), 1.0); }`;

export interface Taa {
  /** 这一帧的抖动（内部像素），已推进到下一相位 */ jitter(frame: number): readonly [number, number];
  /** 解出输出分辨率的一帧；vp 为未抖动的投影 × 视图，hero 为跟着镜头走的主体。返回的目标下一帧还要当历史用，别往上画 */
  resolve(quad: FullScreenQuad, color: THREE.Texture, mask: THREE.Texture, depth: THREE.Texture, vp: THREE.Matrix4, expo: number, hero: THREE.Mesh | null): THREE.WebGLRenderTarget;
  /** 最后一道：q 为 true 用锐化，false 用 FXAA（兼双线性放大） */ present(quad: FullScreenQuad, ldr: THREE.WebGLRenderTarget, sharp: boolean): void;
  resize(iw: number, ih: number, ow: number, oh: number): void; cut(): void; free(): void; dispose(): void; readonly fresh: boolean; sharp: number;
}
export function createTaa(r: THREE.WebGLRenderer, lean = false): Taa {
  const u = { tC: { value: null as THREE.Texture | null }, tM: { value: null as THREE.Texture | null }, tH: { value: null as THREE.Texture | null }, tD: { value: null as THREE.Texture | null }, uIn: { value: new THREE.Vector2(1, 1) }, uOut: { value: new THREE.Vector2(1, 1) }, uJit: { value: new THREE.Vector2() }, uRe: { value: new THREE.Matrix4() }, uReH: { value: new THREE.Matrix4() }, uLoc: { value: new THREE.Matrix4() }, uHero: { value: new THREE.Vector4() }, uExp: { value: 1 }, uFresh: { value: 1 } };
  const base = { vertexShader: VS_QUAD, depthTest: false, depthWrite: false, blending: THREE.NoBlending } as const, mat = new THREE.ShaderMaterial({ ...base, uniforms: u, fragmentShader: FS(lean) });
  const ur = { a: { value: null as THREE.Texture | null }, uK: { value: 1 } }, rcas = new THREE.ShaderMaterial({ ...base, uniforms: ur, fragmentShader: FS_RCAS });
  const fxaa = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), vertexShader: FXAAShader.vertexShader, fragmentShader: FXAAShader.fragmentShader.replace('_SubpixelBlending = 1.0', '_SubpixelBlending = 0.45'), depthTest: false, depthWrite: false });
  let h: THREE.WebGLRenderTarget[] = [], i = 0, fresh = true; const prev = new THREE.Matrix4(), inv = new THREE.Matrix4(), was = new THREE.Matrix4(); let who: THREE.Mesh | null = null;
  const mk = () => new THREE.WebGLRenderTarget(u.uOut.value.x, u.uOut.value.y, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.LinearSRGBColorSpace });
  const free = () => { for (const t of h) t.dispose(); h = []; fresh = true; u.tC.value = u.tM.value = u.tH.value = u.tD.value = null; };
  const t: Taa = {
    sharp: 0.25, get fresh() { return fresh; }, jitter(f) { const j = HAL[f % PHASES]!; u.uJit.value.set(j[0], j[1]); return j; },
    resolve(quad, color, mask, depth, vp, expo, hero) {
      if (!h.length) h = [mk(), mk()]; const to = h[i]!, from = h[1 - i]!; i = 1 - i; inv.copy(vp).invert(); u.uRe.value.multiplyMatrices(prev, inv); u.uHero.value.w = 0;
      if (hero) { const m = hero.matrixWorld, g = hero.geometry.boundingSphere; if (hero === who && g) { u.uLoc.value.copy(m).invert().multiply(inv); u.uReH.value.multiplyMatrices(prev, was).multiply(u.uLoc.value); u.uHero.value.set(g.center.x, g.center.y, g.center.z, g.radius * 1.3); } was.copy(m); } who = hero; prev.copy(vp);
      u.tC.value = color; u.tM.value = mask; u.tD.value = depth; u.tH.value = from.texture; u.uExp.value = expo; u.uFresh.value = fresh ? 1 : 0; fresh = false; r.setRenderTarget(to); quad.material = mat; quad.render(r); return to;
    },
    present(quad, ldr, sharp) { r.setRenderTarget(null); if (sharp) { ur.a.value = ldr.texture; ur.uK.value = 2 ** -t.sharp; quad.material = rcas; } else { fxaa.uniforms.tDiffuse!.value = ldr.texture; fxaa.uniforms.resolution!.value.set(1 / ldr.width, 1 / ldr.height); quad.material = fxaa; } quad.render(r); },
    resize(iw, ih, ow, oh) { u.uIn.value.set(iw, ih); if (u.uOut.value.x !== ow || u.uOut.value.y !== oh) { free(); u.uOut.value.set(ow, oh); } }, cut() { fresh = true; }, free, dispose() { free(); mat.dispose(); rcas.dispose(); fxaa.dispose(); },
  };
  return t;
}
