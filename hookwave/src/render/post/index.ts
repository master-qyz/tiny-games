// 引擎级后期：贴水薄雾、太阳光束、景深、泛光。只生成贴图的几道（光束、泛光）不写全屏目标，由末道合成一次叠上。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../../core/math';
import type { Engine, PostCtx } from '../engine';
import { GLSL_ATMOS, U } from '../shared';
import { VS_QUAD, type Grade } from './final';

export interface PostExtra {
  /** 景深：on 0..1，dist 对焦距离（米），range 清晰范围（米），0 时完全不跑 */
  dof: { on: number; dist: number; range: number };
  /** 贴水薄雾浓度的额外倍率（剧情用） */
  mist: { k: number };
}
type M = THREE.ShaderMaterial;
const mk = (fs: string, uniforms: Record<string, { value: unknown }>, defines: Record<string, string | number> = {}, blend = false): M => new THREE.ShaderMaterial({ uniforms, vertexShader: VS_QUAD, fragmentShader: fs, defines, depthTest: false, depthWrite: false, blending: blend ? THREE.AdditiveBlending : THREE.NoBlending, transparent: blend });
/** small：不需要 alpha、又会被抹开的贴图用 11-11-10 浮点，带宽减半 */
const RT = (w: number, h: number, small = false) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: small ? THREE.UnsignedInt101111Type : THREE.HalfFloatType, format: small ? THREE.RGBFormat : THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.LinearSRGBColorSpace });
/** 各级泛光的权重，从细到粗，和为 1；最粗一级不超过 0.25，免得整屏蒙白 */
const BLOOM = [[0.45, 0.33, 0.22], [0.34, 0.25, 0.18, 0.13, 0.1], [0.3, 0.23, 0.17, 0.13, 0.1, 0.07]], BLOOM_K = 4;
const LUM = 'const vec3 LW = vec3(0.2126, 0.7152, 0.0722);';

export function createPost(e: Engine) {
  const r = e.renderer, F = e.final, dof = { on: 0, dist: 8, range: 4 }, mist = { k: 1 }; let W = 0, H = 0, bw = 0, bh = 0, bl: THREE.WebGLRenderTarget[] = [], ray: THREE.WebGLRenderTarget[] = [], half: THREE.WebGLRenderTarget[] = [], mistRt: THREE.WebGLRenderTarget | null = null, lvl = '';
  const pass = (c: PostCtx, m: M, to: THREE.WebGLRenderTarget) => { r.setRenderTarget(to); c.quad.material = m; c.quad.render(r); };
  // ── 泛光：13 点降采样 + 帐篷升采样，首级按亮度加权防止闪点
  const uD = { a: { value: null as THREE.Texture | null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uExp: { value: 1 } };
  const down = mk(`varying vec2 vUv; uniform sampler2D a; uniform vec2 uPx; uniform float uFirst, uExp; ${LUM}
    vec3 s(float x, float y){ return texture2D(a, vUv + uPx * vec2(x, y)).rgb; } float w(vec3 c){ return 1.0 / (1.0 + dot(c, LW)); }
    void main(){ vec3 m = s(0.0, 0.0), A = (s(-1.0, 1.0) + s(1.0, 1.0) + s(-1.0, -1.0) + s(1.0, -1.0)) * 0.25;
      vec3 tl = s(-2.0, 2.0), t = s(0.0, 2.0), tr = s(2.0, 2.0), l = s(-2.0, 0.0), R = s(2.0, 0.0), bl = s(-2.0, -2.0), b = s(0.0, -2.0), br = s(2.0, -2.0);
      vec3 g0 = (tl + t + l + m) * 0.25, g1 = (t + tr + m + R) * 0.25, g2 = (l + m + bl + b) * 0.25, g3 = (m + R + b + br) * 0.25; vec3 c;
      if (uFirst > 0.0) { float wa = w(A) * 0.5, w0 = w(g0) * 0.125, w1 = w(g1) * 0.125, w2 = w(g2) * 0.125, w3 = w(g3) * 0.125; c = (A * wa + g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3) / (wa + w0 + w1 + w2 + w3);
        if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.0); float l0 = dot(c, LW) * uExp, k = clamp(l0 - 0.6, 0.0, 1.0); /* 阈值 1.1、软膝 0.5，按曝光后的亮度算 */ c = min(c * max(k * k * 0.5, l0 - 1.1) / max(l0, 1e-4), vec3(60.0)); }
      else c = A * 0.5 + (g0 + g1 + g2 + g3) * 0.125;
      gl_FragColor = vec4(c, 1.0); }`, uD);
  const uU = { a: { value: null as THREE.Texture | null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } };
  const up = mk(`varying vec2 vUv; uniform sampler2D a; uniform vec2 uPx; uniform float uK; vec3 s(float x, float y){ return texture2D(a, vUv + uPx * vec2(x, y)).rgb; }
    void main(){ vec3 c = s(0.0, 0.0) * 4.0 + (s(-1.0, 0.0) + s(1.0, 0.0) + s(0.0, 1.0) + s(0.0, -1.0)) * 2.0 + s(-1.0, -1.0) + s(1.0, -1.0) + s(-1.0, 1.0) + s(1.0, 1.0); gl_FragColor = vec4(c / 16.0 * uK, 1.0); }`, uU, {}, true);
  up.blending = THREE.CustomBlending; up.blendSrc = THREE.OneFactor; up.blendDst = THREE.OneFactor;
  // ── 光束：天空像素做遮罩，向太阳径向模糊两遍（6×6 = 等效 36 步）
  const uM = { a: { value: null as THREE.Texture | null }, d: { value: null as THREE.Texture | null }, uSun: { value: new THREE.Vector3() }, uAsp: { value: 1 } };
  const mask = mk(`varying vec2 vUv; uniform sampler2D a, d; uniform vec3 uSun; uniform float uAsp; ${LUM}
    void main(){ float z = texture2D(d, vUv).r; vec2 q = (vUv - uSun.xy) * vec2(uAsp, 1.0); float l = dot(texture2D(a, vUv).rgb, LW); float s = step(0.9999999, z) * min(l, 6.0) * exp(-dot(q, q) * 4.5); gl_FragColor = vec4(smoothstep(0.35, 2.6, s) * 1.4, 0.0, 0.0, 1.0); }`, uM);
  const uR = { a: { value: null as THREE.Texture | null }, uSun: uM.uSun, uLen: { value: 1 } };
  const radial = mk(`varying vec2 vUv; uniform sampler2D a; uniform vec3 uSun; uniform float uLen; void main(){ vec2 s = (uSun.xy - vUv) * uLen / 6.0; float v = 0.0, w = 0.0, k = 1.0; for (int i = 0; i < 6; i++) { v += texture2D(a, vUv + s * float(i)).r * k; w += k; k *= 0.90; } gl_FragColor = vec4(v / w, 0.0, 0.0, 1.0); }`, uR);
  // ── 贴水薄雾：低层指数雾 × 流动的三维噪声，半分辨率行进
  const uF = { d: { value: null as THREE.Texture | null }, tN: { value: null as THREE.Texture | null }, uInvProj: U.uInvProj, uInvView: U.uInvView, uAmt: { value: 0 }, uDrift: { value: new THREE.Vector3() }, uH: { value: 9 }, uTime: U.uTime, uCam: U.uCam, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uSkyAmb: U.uSkyAmb, uFogCol: U.uFogCol, uFogSun: U.uFogSun, uFogBack: U.uFogBack, uFogDir: U.uFogDir, uFogDen: U.uFogDen, uFogHeight: U.uFogHeight };
  const fog = mk(`varying vec2 vUv; precision highp sampler3D; uniform sampler2D d; uniform sampler3D tN; uniform mat4 uInvProj, uInvView; uniform vec3 uDrift, uSunCol, uSkyAmb; uniform float uAmt, uH, uTime; ${GLSL_ATMOS}
    void main(){ float z = texture2D(d, vUv).r; vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); v.xyz /= v.w; float L = length(v.xyz); vec3 rd = (uInvView * vec4(v.xyz / L, 0.0)).xyz; if (z > 0.999999) L = 3000.0;
      float top = uH * 4.0, t0 = 0.0, t1 = min(L, 1500.0); // 只走雾层所在的那一段
      if (uCam.y > top) { if (rd.y >= -1e-4) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; } t0 = (top - uCam.y) / rd.y; } else if (rd.y > 1e-4) t1 = min(t1, (top - uCam.y) / rd.y); if (rd.y < -1e-4) t1 = min(t1, -uCam.y / rd.y);
      if (t1 <= t0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), T = 1.0, p = 0.0, acc = 0.0; float span = t1 - t0;
      for (int i = 0; i < STEPS; i++) { float b = float(i + 1) / float(STEPS); b = b * b * span; float t = t0 + mix(p, b, j), ds = b - p; p = b; vec3 q = uCam + rd * t; float h = max(q.y, 0.0) / uH;
        float n = textureLod(tN, (q + uDrift) * vec3(0.0065, 0.016, 0.0065), 0.0).r * 0.65 + textureLod(tN, (q + uDrift * 1.7) * vec3(0.019, 0.045, 0.019) + 0.3, 0.0).g * 0.35;
        float a = smoothstep(0.42 + 0.10 * h, 0.80 + 0.06 * h, n) * exp(-h * 1.05) * uAmt * 0.020 * smoothstep(2.0, 22.0, t) * (1.0 - smoothstep(260.0, 700.0, t)) /* 远处步子太大采不匀，会织出白线网；那边交给整体雾 */; float st = exp(-a * ds); acc += T * (1.0 - st); T *= st; }
      float c = max(dot(rd, uSunDir), 0.0); vec3 col = atmosCol(rd) * 0.86 + uSkyAmb * 0.22 + uSunCol * (0.018 + 0.12 * pow(c, 10.0)); gl_FragColor = vec4(col * acc, T); }`, uF, { STEPS: 10 });
  const uC = { a: { value: null as THREE.Texture | null }, b: { value: null as THREE.Texture | null }, uPx: { value: new THREE.Vector2() } };
  const comp = mk(`varying vec2 vUv; uniform sampler2D a, b; uniform vec2 uPx; void main(){ vec4 f = (texture2D(b, vUv + uPx * vec2(-0.75, -0.25)) + texture2D(b, vUv + uPx * vec2(0.25, -0.75)) + texture2D(b, vUv + uPx * vec2(0.75, 0.25)) + texture2D(b, vUv + uPx * vec2(-0.25, 0.75))) * 0.25; gl_FragColor = vec4(texture2D(a, vUv).rgb * f.a + f.rgb, 1.0); }`, uC);
  // ── 景深：半分辨率收集，弥散圈存 alpha
  const uK = { a: { value: null as THREE.Texture | null }, d: { value: null as THREE.Texture | null }, uInvProj: U.uInvProj, uDof: { value: new THREE.Vector4() } }, COC = 'float coc(float z){ vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); float t = -v.z / v.w, f = abs(t - uDof.x) - uDof.y; return clamp(f / (uDof.y + t * 0.35), 0.0, 1.0) * uDof.z; }';
  const pre = mk(`varying vec2 vUv; uniform sampler2D a, d; uniform mat4 uInvProj; uniform vec4 uDof; ${COC} void main(){ gl_FragColor = vec4(min(texture2D(a, vUv).rgb, vec3(24.0)), coc(texture2D(d, vUv).r)); }`, uK);
  const uG = { a: { value: null as THREE.Texture | null }, uPx: { value: new THREE.Vector2() } };
  const gather = mk(`varying vec2 vUv; uniform sampler2D a; uniform vec2 uPx; void main(){ vec4 c = texture2D(a, vUv); vec3 s = c.rgb; float w = 1.0, m = c.a; for (int i = 1; i < 26; i++) { float r = sqrt(float(i) / 26.0), t = float(i) * 2.39996; vec4 q = texture2D(a, vUv + vec2(cos(t), sin(t)) * r * uPx * 11.0); float k = smoothstep(r - 0.12, r + 0.12, q.a); s += q.rgb * k * (1.0 + dot(q.rgb, vec3(0.1))); w += k * (1.0 + dot(q.rgb, vec3(0.1))); m = max(m, q.a * k); } gl_FragColor = vec4(s / w, m); }`, uG);
  const uX = { a: { value: null as THREE.Texture | null }, b: { value: null as THREE.Texture | null }, d: uK.d, uInvProj: U.uInvProj, uDof: uK.uDof };
  const mixD = mk(`varying vec2 vUv; uniform sampler2D a, b, d; uniform mat4 uInvProj; uniform vec4 uDof; ${COC} void main(){ vec4 g = texture2D(b, vUv); float c = coc(texture2D(d, vUv).r); gl_FragColor = vec4(mix(texture2D(a, vUv).rgb, g.rgb, smoothstep(0.02, 0.25, max(c, g.a * 0.6))), 1.0); }`, uX);

  const freeB = () => { for (const x of bl) x.dispose(); bl = []; }, free = () => { freeB(); for (const x of [...ray, ...half]) x.dispose(); mistRt?.dispose(); ray = []; half = []; mistRt = null; };
  /** 尺寸或画质变了才重建，用到哪道才建哪道 */
  const fit = (c: PostCtx) => { if (c.src.width !== W || c.src.height !== H || e.q.level !== lvl) { free(); W = c.src.width; H = c.src.height; lvl = e.q.level; fog.defines.STEPS = lvl === 'mid' ? 8 : lvl === 'high' ? 12 : 16; fog.needsUpdate = true; } };
  const p4 = new THREE.Vector4(); let rayK = 0, amt = -1; const drift = uF.uDrift.value;
  const offs = [
    e.addPost(20, (c) => { fit(c); mistRt ??= RT(W / 2, H / 2); uF.d.value = c.depth; pass(c, fog, mistRt); uC.a.value = c.src.texture; uC.b.value = mistRt.texture; uC.uPx.value.set(1 / mistRt.width, 1 / mistRt.height); pass(c, comp, c.dst); }, () => uF.uAmt.value > 0.01 && e.q.level !== 'low' && U.uUnder.value < 0.9),
    e.addPost(20.5, (c) => {
      fit(c); const s = U.uSunDir.value; p4.set(s.x, s.y, s.z, 0).applyMatrix4(U.uView.value).applyMatrix4(U.uProj.value); const on = p4.w > 0, x = p4.x / p4.w * 0.5 + 0.5, y = p4.y / p4.w * 0.5 + 0.5, off = Math.max(0, Math.abs(x - 0.5) - 0.5, Math.abs(y - 0.5) - 0.5);
      const l = U.uSunCol.value, lum = l.x * 0.2126 + l.y * 0.7152 + l.z * 0.0722, want = on ? smooth(0.05, 0.5, lum) * (1 - smooth(0.0, 0.45, off)) * (1 - U.uUnder.value) : 0; rayK = want; F.rays = null; if (rayK < 0.01) return false;
      if (!ray.length) ray = [RT(W / 4, H / 4), RT(W / 4, H / 4)]; uM.uSun.value.set(x, y, 0); uM.uAsp.value = W / H; uM.a.value = c.src.texture; uM.d.value = c.depth; pass(c, mask, ray[0]!);
      uR.a.value = ray[0]!.texture; uR.uLen.value = 0.75; pass(c, radial, ray[1]!); uR.a.value = ray[1]!.texture; uR.uLen.value = 0.125; pass(c, radial, ray[0]!);
      F.rays = ray[0]!.texture; const haze = clamp(0.35 + U.uFogDen.value * 900 + (1 - smooth(0.05, 0.5, s.y)) * 0.6, 0, 1.3); F.raysCol.set(l.x, l.y, l.z).multiplyScalar(0.075 * rayK * haze); return false;
    }, () => e.q.godrays),
    e.addPost(25, (c) => { fit(c); if (!half.length) half = [RT(W / 2, H / 2), RT(W / 2, H / 2)]; uK.uDof.value.set(dof.dist, dof.range, clamp(dof.on), 0); uK.a.value = c.src.texture; uK.d.value = c.depth; pass(c, pre, half[0]!); uG.a.value = half[0]!.texture; uG.uPx.value.set(1 / half[0]!.width, 1 / half[0]!.height).multiplyScalar(H / 1080); pass(c, gather, half[1]!); uX.a.value = c.src.texture; uX.b.value = half[1]!.texture; pass(c, mixD, c.dst); }, () => dof.on > 0.01),
    e.addPost(90, (c) => {
      // 泛光在上采样之后，按输出分辨率取：细线与准星也要发光，亮点经过 TAA 才不闪
      const lo = e.q.level === 'low' || !!e.q.lean, k = lo ? 4 : 2, wt = BLOOM[lo ? 0 : e.q.level === 'mid' ? 1 : 2]!; if (c.src.width !== bw || c.src.height !== bh || bl.length !== wt.length) { freeB(); bw = c.src.width; bh = c.src.height; } if (!bl.length) for (let i = 0, w = bw / k, h = bh / k; i < wt.length; i++, w /= 2, h /= 2) bl.push(RT(w, h, r.extensions.has('EXT_color_buffer_float')));
      uD.uExp.value = F.exposure * F.adapt; let s: THREE.WebGLRenderTarget = c.src; bl.forEach((t, i) => { uD.a.value = s.texture; uD.uPx.value.set(1 / s.width, 1 / s.height).multiplyScalar(i ? 1 : k / 2); uD.uFirst.value = i ? 0 : 1; pass(c, down, t); s = t; });
      // 升采样链：每一级乘上「比它细一级的权重之比」再叠回去，等价于各级按 wt 加权求和
      const ac = r.autoClear; r.autoClear = false; for (let i = bl.length - 1; i > 0; i--) { uU.a.value = bl[i]!.texture; uU.uPx.value.set(1 / bl[i]!.width, 1 / bl[i]!.height); uU.uK.value = wt[i]! / wt[i - 1]!; pass(c, up, bl[i - 1]!); } r.autoClear = ac;
      F.bloom = bl[0]!.texture; const want = F.gradeBloom ?? lerp(0.05, 0.12, U.uNight.value); amt = amt < 0 ? want : damp(amt, want, 2, c.frame.dt); F.bloomAmt = amt * BLOOM_K * wt[0]!; return false;
    }, () => e.q.bloom),
  ];
  const offQ = e.onQuality((q) => { if (!q.bloom) F.bloom = null; if (!q.godrays) F.rays = null; });
  // 调色带缓动：setGrade(g, blend<1) 之后每帧继续靠拢
  let g: Grade | undefined, rate = 0, jump = true;
  const offA = e.addPre(35, (f) => {
    if (rate > 0) F.setGrade(g, 1 - Math.exp(-rate * f.dt));
    const w = U.uWind.value; drift.x -= (w.x * 0.35 + 0.5) * f.dt; drift.z -= w.y * 0.35 * f.dt; drift.y -= 0.12 * f.dt;
    const den = U.uFogDen.value, want = smooth(0.0004, 0.0024, den) * (1 - smooth(200, 600, U.uFogHeight.value) * 0.55) * (1 - U.uWet.value * 0.5) * mist.k; uF.uAmt.value = jump ? want : damp(uF.uAmt.value, want, 2, f.dt); jump = false;
  });
  return {
    api: { dof, mist, setGrade(gr: Grade | undefined, blend = 1) { g = gr; F.setGrade(gr, blend); rate = blend >= 1 ? 0 : 1.2; } },
    setNoise(t: THREE.Texture) { uF.tN.value = t; }, snap() { jump = true; },
    dispose() { for (const o of offs) o(); offA(); offQ(); free(); F.bloom = F.rays = null; for (const m of [down, up, mask, radial, fog, comp, pre, gather, mixD]) m.dispose(); },
  };
}
