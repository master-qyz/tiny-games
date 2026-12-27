// 水下与分水镜：假想潜水罩。相机附近的海面先画成一小张高度图，逐像素判断镜片上的点在水面之上还是之下，
// 水线因此随真实波浪起伏；水下一侧做体积雾、光束、水线弯月面与折射错位。
import * as THREE from 'three';
import { GLSL_ATMOS, U, setLayer, LAYER, type Quality } from '../shared';
import type { PostCtx } from '../engine';
import { Gpu, VS, pass, rt, type Uni } from './gpu';
import { SURF_UNIFORMS, surfGlsl } from './surface';
import { GLSL_MEDIUM } from './water.glsl';
import { GLOW, GLSL_GLOW } from './glow';
import type { Tune } from './tune';
import { Rng } from '../../core/rng';

/** 反解水平位移，求世界点 xz 处的水面高度 */
const INV = 'float surfH(vec2 x) { vec2 p = x, m, s; float A; vec3 d; for (int i = 0; i < 5; i++) { d = surfDisp(p, 0.0, m, A, s); p = x - d.xz; } return surfDisp(p, 0.0, m, A, s).y; }';
export class Under {
  private patch: THREE.WebGLRenderTarget; private mPatch: THREE.ShaderMaterial; private mPost: THREE.ShaderMaterial; readonly motes: THREE.Points; private pu = { uPB: { value: new THREE.Vector4() } }; readonly size = { value: 3 };
  private probeRt: THREE.WebGLRenderTarget | null = null; private mProbe: THREE.ShaderMaterial | null = null;
  constructor(private g: Gpu, casc: number, q: Quality) {
    this.patch = rt(96, 96); const S = SURF_UNIFORMS as unknown as Uni; this.casc = casc;
    this.mPatch = pass(`precision highp float; precision highp int; precision highp sampler2DArray; ${surfGlsl(casc)} ${INV} uniform vec4 uPB; out vec4 o; void main() { vec2 p = uPB.xy + (gl_FragCoord.xy / 96.0 - 0.5) * uPB.z; float h = surfH(p);
      if (uRipB.w > 0.0) h += textureLod(uRip, (p - uRipB.xy) * uRipB.z + 0.5, 0.0).x; o = vec4(h - uPB.w, 0.0, 0.0, 1.0); }`, { ...S, ...this.pu });
    const steps = q.level === 'low' ? 0 : q.level === 'mid' ? 12 : q.level === 'high' ? 16 : 22;
    this.mPost = pass(`precision highp float;
      #define texture2D texture
      ${GLSL_ATMOS} ${GLSL_MEDIUM} ${GLSL_GLOW}
      uniform sampler2D tSrc, uCaustics, uFoamT, uBlue; uniform float uFrame; uniform highp sampler2D tDepth, tPatch; uniform vec4 uPB; uniform mat4 uInvProj, uInvView, uProj; uniform vec2 uRes; uniform float uNear, uFar, uD, uTime, uCausticsAmt, uSplit, uGain; out vec4 o;
      float linZ(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
      float level(vec3 rd) { vec2 u = rd.xz * uD / uPB.z + 0.5; return rd.y * uD + (uCam.y - uPB.w) - textureLod(tPatch, u, 0.0).r; }
      uniform float uCloudy; uniform vec3 uMed, uZen, uNad; // uMed：水雾浓淡、亮度、光柱强弱；上下两头各乘一种颜色
      float fb(vec2 p) { return textureLod(uFoamT, p, 0.0).b; }
      // 云海底下：头顶是透光的云底，脚下还有三层云甲板，层与层之间的缝里亮着霞光
      vec3 cloudDeep(vec3 rd, float L) { vec3 w = vec3(0.3, 0.5, 0.2); float lg = dot(uSunCol, w) * 0.15 + dot(uSkyAmb, w) * 0.78, az = 0.5 + 0.5 * dot(normalize(rd.xz + 1e-4), normalize(uSunDir.xz + 1e-4)); az *= az;
        vec3 c = mix(vec3(0.012, 0.03, 0.22), vec3(0.17, 0.13, 0.66), smoothstep(-0.8, 0.05, rd.y)); c = mix(c, vec3(0.80, 0.46, 0.86), smoothstep(0.02, 0.8, rd.y) * 0.5); c += mix(vec3(0.55, 0.22, 0.62), vec3(1.5, 0.66, 0.34), az) * exp(-pow((rd.y + 0.05) / 0.12, 2.0)) * (0.35 + 0.75 * az);
        if (rd.y < -0.012) for (int i = 2; i >= 0; i--) { float t = (-62.0 - 74.0 * float(i) - uCam.y) / rd.y; if (t <= 0.0 || t > L) continue; /* 挡在前面的岛后头那层云不能算进雾里，否则云纹透到岩石上，像半透明的穿帮 */ vec2 p = uCam.xz + rd.xz * t + uTime * (0.6 + float(i)); float n = fb(p * 0.0017 + float(i) * 0.31) * 0.62 + fb(p * 0.0071 + 0.2) * 0.38, n2 = fb((p + normalize(uSunDir.xz) * 26.0) * 0.0017 + float(i) * 0.31) * 0.62 + fb((p + normalize(uSunDir.xz) * 9.0) * 0.0071 + 0.2) * 0.38, k = clamp(0.42 + (n - n2) * 7.0, 0.0, 1.0);
          c = mix(c, mix(vec3(0.10, 0.08, 0.44), mix(vec3(0.86, 0.42, 0.72), vec3(1.30, 0.74, 0.46), az), k * k), smoothstep(0.46, 0.60, n) * exp(-t / 620.0) * 0.88); }
        return c * lg; }
      void main() { vec2 uv = gl_FragCoord.xy / uRes; vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0); vec3 rc = normalize(v.xyz / v.w), rd = normalize(mat3(uInvView) * rc);
        float s = level(rd), px = max(length(vec2(dFdx(s), dFdy(s))), 1e-6), w = uRes.y / 540.0, e = s / px; // e：到水线的有符号像素距离，正为水上
        vec2 up = vec2(dFdx(s), dFdy(s)) / px; e += 2.0 * w * (texture(uFoamT, uv * vec2(1.3, 0.4) + uTime * 0.01).b - 0.5);
        if (e > 9.0 * w) { o = textureLod(tSrc, uv, 0.0); return; } // alpha 是时域累积的反应遮罩，要原样传下去
        float ln = uSplit; vec2 duv = uv; // 弯月面：贴着水线的像素被液柱折射
        duv -= up * ln * (12.0 * w * exp(-abs(e) / (5.0 * w))) / uRes * (e > 0.0 ? -0.8 : 1.6); duv = clamp(duv, 0.001, 0.999);
        vec4 s4 = textureLod(tSrc, duv, 0.0); vec3 src = s4.rgb; float under = 1.0 - smoothstep(-0.7, 0.7, e / w);
        float dz = textureLod(tDepth, duv, 0.0).r, dist = min(linZ(dz) / max(-rc.z, 0.05), 4000.0), L = max(0.0, dist - uD); if (dz > 0.99999) L = 4000.0;
        float cd = max(0.0, -(uCam.y + rd.y * uD)); vec3 wp = uCam + rd * dist; float od = clamp(-wp.y, 0.0, 200.0);
        float Lv = L * L / (L + 8.0); // 近处少隔一层水：几米内的鱼和珊瑚要留得住本色
        vec3 K = uCloudy > 0.0 ? vec3(0.0062, 0.0056, 0.0046) : (uAbsorb * vec3(0.2, 0.4, 0.4) + 1.15 / uClarity) * uMed.x, T = exp(-K * Lv), fog = uCloudy > 0.0 ? cloudDeep(rd, L) * 1.16 : mediumCol(rd, cd + min(L, uClarity * 0.5) * max(-rd.y, 0.0) * 0.45);
        if (uCloudy <= 0.0) fog *= mix(uNad, uZen, smoothstep(-0.75, 0.45, rd.y)) * uMed.y; // 往下看沉进蓝黑，往上看亮起来：深浅要分层，不能一整块匀色
        vec3 c = src * T * (uCloudy > 0.0 ? vec3(1.0) : exp(-uAbsorb * vec3(0.16, 0.3, 0.3) * od)) + fog * 0.86 * (1.0 - T);
        #if ${steps} > 0
        { vec3 sr = normalize(vec3(uSunDir.x, max(uSunDir.y, 0.3) * 1.5, uSunDir.z)); float mx = max(min(L, uClarity * 0.85), 1e-3), acc = 0.0, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uFrame * 0.618034); // 这种噪声在三乘三里就能平均掉，再按黄金比逐帧错开：抗锯齿一解就匀了，不留颗粒
          float vq = length(rd.xz - sr.xz / sr.y * rd.y), tx = float(textureSize(uCaustics, 0).x); // 一步在光斑图上跨几个纹素，就取多糊的一级：远处光柱自然变软，不靠抖动去补
          for (int i = 0; i < ${steps}; i++) { float t = mx * (float(i) + j) / ${steps}.0; t = t * (0.3 + 0.7 * t / mx); vec3 p = uCam + rd * (uD + t); if (p.y > 0.0) continue; vec2 q = p.xz - sr.xz / sr.y * p.y; // 沿折射后的阳光投影回水面取焦散，亮处就是光柱
            if (uCloudy > 0.0) { acc += pow(smoothstep(0.52, 0.30, textureLod(uFoamT, q * 0.0113 + uTime * 0.0007, 3.0).b * 0.6 + textureLod(uFoamT, q * 0.031, 4.0).b * 0.4), 1.5) * exp(-t * 0.012) * exp(p.y * 0.022) * 2.4; continue; }
            float ft = log2(max(vq * mx / ${steps}.0 * (0.3 + 1.4 * t / mx) * tx, 1e-3)), a = textureLod(uCaustics, q * 0.031 + uTime * 0.004, clamp(ft - 5.5, 1.5, 6.0)).r, a2 = textureLod(uCaustics, q * 0.0113 - uTime * 0.0023, clamp(ft - 7.0, 1.5, 6.0)).r; acc += 1.7 * smoothstep(0.20, 0.70, a * (0.35 + 1.5 * a2)) * exp(-t * K.g * 0.9) * exp(p.y * 0.05) * smoothstep(0.0, 1.2, t); }
          acc -= dFdx(acc) * (fract(gl_FragCoord.x * 0.5) - 0.5) * 2.0; acc -= dFdy(acc) * (fract(gl_FragCoord.y * 0.5) - 0.5) * 2.0; // 二乘二里先平均一次，剩下的颗粒交给抗锯齿
          if (uCloudy > 0.0) c += uSunCol * vec3(1.0, 0.76, 0.56) * acc / ${steps}.0 * (0.10 + 0.30 * pow(max(dot(rd, sr) * 0.5 + 0.5, 0.0), 4.0)) * min(1.0, mx * 0.03);
          else { float ph = 0.42 + 2.0 * pow(max(dot(rd, sr) * 0.5 + 0.5, 0.0), 5.0); c += (uScatter * 2.4 + 0.016) * vec3(0.85, 1.0, 1.0) * uSunCol * uCausticsAmt * acc / ${steps}.0 * ph * uMed.z * min(1.0, mx * 0.12); } }
        #else
        { vec3 sr = normalize(vec3(uSunDir.x, max(uSunDir.y, 0.3) * 1.5, uSunDir.z)); float mx = min(L, uClarity * 0.85); c += (uScatter * 2.4 + 0.016) * vec3(0.85, 1.0, 1.0) * uSunCol * max(uSunDir.y, 0.0) * (0.42 + 2.0 * pow(max(dot(rd, sr) * 0.5 + 0.5, 0.0), 5.0)) * 0.128 * uMed.z * min(1.0, mx * 0.12); } // low 不走光束，但要补上光束的平均亮度，水色才和高画质是同一片海
        #endif
        vec3 a = src; float above = 1.0 - under;
        c *= mix(uGain, 1.0, smoothstep(0.12, 0.7, dot(c, vec3(0.3, 0.5, 0.2)))); c = mix(c, a, above); // 只提暗部，自己会发光的鱼不跟着提
        c += waterGlow(uCam + rd * uD, rd, L, K) * under;
        if (ln > 0.0) { float q = e / w; vec3 lt = seaLight(); // 水线：下缘暗带、上缘亮线
          float dark = exp(-pow((q + 2.6) / 2.6, 2.0)), brite = exp(-pow((q - 1.7) / 1.15, 2.0)), b2 = exp(-pow((q + 7.5) / 1.8, 2.0)); c *= 1.0 - 0.62 * dark * ln; c += lt * (0.36 * brite + 0.10 * b2) * ln; }
        o = vec4(min(c, vec3(60.0)), mix(s4.a, min(s4.a, 0.12), under)); }`,
    { ...(U as unknown as Uni), ...this.pu, tSrc: { value: null }, tDepth: { value: null }, tPatch: { value: this.patch.texture }, uFoamT: { value: null }, uD: { value: 0.2 }, uSplit: { value: 0 }, uGain: { value: 1 }, uCloudy: { value: 0 }, uMed: { value: new THREE.Vector3(1, 1, 1.25) }, uZen: { value: new THREE.Vector3(1.14, 1.12, 1.04) }, uNad: { value: new THREE.Vector3(0.3, 0.46, 0.72) }, uGlowA: GLOW.a, uGlowC: GLOW.c });
    // 悬浮颗粒：随相机取模环绕的点云，放世界层先于水面画
    const n = Math.round(3000 * q.fx), pos = new Float32Array(n * 3), r = new Rng(5); for (let i = 0; i < n * 3; i++) pos[i] = r.next(); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.motes = setLayer(new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...(U as unknown as Uni), uPB: this.pu.uPB, tPatch: { value: this.patch.texture }, uD: this.mPost.uniforms.uD!, uMoteA: { value: new THREE.Vector3() }, uMoteB: { value: new THREE.Vector3() } },
      vertexShader: `uniform vec3 uCam, uMoteA, uMoteB; varying vec3 g; uniform float uTime, uD; uniform vec2 uRes; varying float a; void main() { vec3 h = position; float lum = step(0.0001, uMoteA.g + uMoteB.b) * step(0.45, h.z), k = 1.0 + 0.9 * lum; vec3 B = vec3(16.0, 9.0, 16.0) * k; /* 发光海里过半的颗粒是活的：铺得更开、更大，一明一灭 */ vec3 p = h * B + vec3(uTime * 0.12 + sin(uTime * 0.3 + h.y * 40.0) * 0.3, -uTime * 0.05, sin(uTime * 0.23 + h.x * 50.0) * 0.35); p = mod(p - uCam, B) - B * 0.5; float l = length(p); vec3 w = uCam + p; vec4 v = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * v;
        float s = (0.007 + 0.022 * h.x * h.x * h.x) * (1.0 + 2.2 * lum) * projectionMatrix[1][1] * uRes.y / max(-v.z, 0.1); gl_PointSize = clamp(s, 1.2, 26.0); g = mix(uMoteA, uMoteB, smoothstep(0.3, 0.7, fract(h.x * 7.0 + h.y * 3.0))) * lum * (0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * (0.5 + h.y) + h.x * 60.0), 2.0)); a = (1.0 - smoothstep(4.0 * k, 7.5 * k, l)) * smoothstep(uD, uD + 0.6, l) * (1.0 - smoothstep(-0.5, -0.05, w.y)) * min(1.0, s / 1.2) * (0.35 + 0.65 * h.z) * (s > 9.0 ? 9.0 / s * 0.8 : 1.0); }`,
      fragmentShader: `uniform vec3 uSunCol, uSkyAmb, uScatter; varying vec3 g; varying float a; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; gl_FragColor = vec4((uSunCol * 0.16 + uSkyAmb * 0.3) * (vec3(0.5) + uScatter * 2.0) * a * (1.0 - d) + g * a * (exp(-d * 5.0) * 1.6 + 0.35 * (1.0 - d) * (1.0 - d)), 1.0); }` })), LAYER.WORLD);
    this.motes.frustumCulled = false; this.motes.visible = false; this.motes.renderOrder = 50;
  }
  private casc: number; set cloudy(v: boolean) { this.mPost.uniforms.uCloudy!.value = v ? 1 : 0; }
  /** 水里会发光的浮游生物：两种颜色，零就是没有 */
  setMotes(a: readonly number[], b: readonly number[]) { const u = (this.motes.material as THREE.ShaderMaterial).uniforms; (u.uMoteA!.value as THREE.Vector3).fromArray(a); (u.uMoteB!.value as THREE.Vector3).fromArray(b); const g = this.motes.geometry, n = g.attributes.position!.count; g.setDrawRange(0, a[1]! > 0 ? n : Math.round(n * 0.3)); }
  /** 这片海的水下调色，见 tune.ts 的 under */
  tune(t: Tune) { const u = this.mPost.uniforms, m = t.under; (u.uMed!.value as THREE.Vector3).set(m.fog, m.lum, m.rays); (u.uZen!.value as THREE.Vector3).fromArray(m.zen); (u.uNad!.value as THREE.Vector3).fromArray(m.nad); }
  setFoamTex(t: THREE.Texture) { this.mPost.uniforms.uFoamT!.value = t; }
  /** 相机贴近水面时先算局部高度图 */
  prepare(cam: THREE.Vector3, D: number, ref: number) { this.pu.uPB.value.set(cam.x, cam.z, Math.max(0.6, D * 2.6), ref); this.mPost.uniforms.uD!.value = D;
    // 潜下去眼睛会适应：按水体散射光的强弱给增益，浑海、夜海也看得清鱼的轮廓，仍保留各海之间的明暗差
    const s = U.uScatter.value, l = U.uSunCol.value, a = U.uSkyAmb.value, up = Math.max(U.uSunDir.value.y, 0.05) * 0.318, L = (k: 'x' | 'y' | 'z') => (l[k] * up + a[k]) * 0.9, sum = (s.x + s.y + s.z) * 0.012;
    const M = 1.9 * (0.2126 * (s.x * 0.8 + sum * 0.25) * L('x') + 0.7152 * (s.y * 0.95 + sum * 0.8) * L('y') + 0.0722 * (s.z * 1.2 + sum) * L('z')); this.mPost.uniforms.uGain!.value = Math.min(6, Math.max(1, Math.pow((0.13 - 0.06 * U.uNight.value) / Math.max(M, 1e-4), 0.62)));
    this.g.run(this.mPatch, this.patch); }
  post(c: PostCtx, split: number) { const u = this.mPost.uniforms; u.tSrc!.value = c.src.texture; u.tDepth!.value = c.depth; u.uSplit!.value = split; c.quad.material = this.mPost; this.g.r.setRenderTarget(c.dst); c.quad.render(this.g.r); }
  /** 自测：把 GPU 求得的水面高度读回来 */
  probe(pts: [number, number][]): Float32Array {
    const n = pts.length; this.probeRt ??= rt(64, 1, { type: this.g.f32 ? THREE.FloatType : THREE.HalfFloatType, linear: false });
    this.mProbe ??= pass(`precision highp float; precision highp int; precision highp sampler2DArray; ${surfGlsl(this.casc)} ${INV} uniform vec2 uPt[64]; out vec4 o; void main() { o = vec4(surfH(uPt[int(gl_FragCoord.x)]), 0.0, 0.0, 1.0); }`, { ...(SURF_UNIFORMS as unknown as Uni), uPt: { value: Array.from({ length: 64 }, () => new THREE.Vector2()) } });
    const a = this.mProbe.uniforms.uPt!.value as THREE.Vector2[]; pts.forEach((p, i) => a[i]!.set(p[0], p[1])); this.g.run(this.mProbe, this.probeRt); const out = new Float32Array(n);
    if (this.g.f32) { const b = new Float32Array(64 * 4); this.g.r.readRenderTargetPixels(this.probeRt, 0, 0, 64, 1, b); for (let i = 0; i < n; i++) out[i] = b[i * 4]!; }
    else { const b = new Uint16Array(64 * 4); this.g.r.readRenderTargetPixels(this.probeRt, 0, 0, 64, 1, b); for (let i = 0; i < n; i++) out[i] = THREE.DataUtils.fromHalfFloat(b[i * 4]!); }
    this.g.r.setRenderTarget(null); return out;
  }
  dispose() { this.patch.dispose(); this.mPatch.dispose(); this.mPost.dispose(); this.motes.geometry.dispose(); (this.motes.material as THREE.Material).dispose(); this.probeRt?.dispose(); this.mProbe?.dispose(); }
}
export { VS };
