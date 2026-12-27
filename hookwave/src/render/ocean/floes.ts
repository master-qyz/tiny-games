// 极光海的浮冰：近处是真有厚度的冰板（实例化，随浪起伏倾斜、绕着船让开），远处在水面着色器里按同一套哈希画成平片，接缝看不出来。
// 每格最多一块，冰心抖动不出格，所以着色器只查自己那一格。
import * as THREE from 'three';
import { GLSL_ATMOS, GLSL_LIGHTS, GLSL_SUN, LAYER, U, setLayer, type Quality } from '../shared';
import { SURF_UNIFORMS, surfGlsl } from './surface';
import type { Uni } from './gpu';

const CELLS = [37, 11, 4.1] as const, G = (x: number) => x.toFixed(1); // 三档：大冰盖、冰板、碎冰
/** 近处网格淡出、着色器平片淡入的交接距离 */
export const GLSL_FLOE = /* glsl */ `
uniform vec4 uFloe; // 开关 交接距离 小冰的范围 -
vec3 fh3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
/** 冰板边缘半径：几条直边拼出来的多边形，不是圆 */
float floeR(float a, float r, float s) { float k = 5.0 + floor(s * 3.0), t = a + s * 17.0, m = 6.2831853 / k; float q = mod(t, m) - m * 0.5, e = 0.09 * sin(3.0 * a + s * 40.0) + 0.04 * sin(5.0 * a - s * 23.0); return r * min(1.0, 0.95 * cos(m * 0.5) / cos(q) + 0.05 + e); }
/** 把方格揉歪：没有这一步，从高处看就是一块印花布 */
vec2 floeWarp(vec2 p) { return vec2(sin(p.y * 0.071 + 1.3 * sin(p.x * 0.031)) * 5.5 + sin(p.y * 0.023 + p.x * 0.017 + 2.0) * 9.0, sin(p.x * 0.063 + 1.1 * sin(p.y * 0.037) + 4.0) * 5.5 + sin(p.x * 0.027 - p.y * 0.015) * 9.0); }
vec2 floeUnwarp(vec2 q) { vec2 p = q; for (int i = 0; i < 4; i++) p = q - floeWarp(p); return p; }
/** 每格一块（揉歪后的坐标里）：返回 中心 xz、半径（0 = 没有）、种子。lvl 0 大冰盖 1 冰板 2 碎冰 */
vec4 floeAt(vec2 c, float cell, float lvl, sampler2D n) { vec3 h = fh3(c + lvl * 71.3), g = fh3(c + 31.7 + lvl * 13.1); vec2 m = (c + 0.5) * cell; float k = textureLod(n, m * 0.0021 + 0.23, 0.0).b * 0.7 + textureLod(n, m * 0.0093, 0.0).b * 0.3; float on = smoothstep(0.36, 0.51, k); // 成片成带，中间留出水道
  float r = cell * mix(lvl < 0.5 ? 0.28 : 0.17, 0.48, pow(h.z, 1.5)) * mix(0.5, 1.0, on) * step(g.x, on * (lvl < 0.5 ? 0.62 : lvl < 1.5 ? 0.96 : 0.75) + 0.05); return vec4(m + (h.xy - 0.5) * (cell - 2.0 * r) * 0.98, r, g.y); }
`;
/** 水面着色器里的远处平片 */
export const COVER_FLOE = /* glsl */ `
  if (uFloe.x > 0.0 && dist > uFloe.y * 0.7) { vec2 w = p0 + floeWarp(p0); float aw = max(0.06, foot * 1.2), m = 0.0, R, l, in0 = smoothstep(uFloe.y * 0.7, uFloe.y, dist); vec4 q = floeAt(floor(w / ${G(CELLS[0])}), ${G(CELLS[0])}, 0.0, uFoamT); vec2 d = w - q.xy; l = length(d); R = floeR(atan(d.y, d.x), q.z, q.w); if (q.z > 0.0) m = 1.0 - smoothstep(R - aw, R + aw * 0.3, l);
    if (q.z <= 0.0 || l > q.z) { vec4 q1 = floeAt(floor(w / ${G(CELLS[1])}), ${G(CELLS[1])}, 1.0, uFoamT); if (q1.z > 0.0 && (q.z <= 0.0 || distance(q1.xy, q.xy) > q.z + q1.z * 0.7)) { d = w - q1.xy; l = length(d); R = floeR(atan(d.y, d.x), q1.z, q1.w); m = 1.0 - smoothstep(R - aw, R + aw * 0.3, l); } }
    m *= in0 * smoothstep(2.0, 4.0, sh.x); float la = dot(uSkyAmb, vec3(0.3, 0.5, 0.2)); vec3 li = uSunCol * cs * max(uSunDir.y, 0.0) * 0.318 + mix(uSkyAmb, vec3(la), 0.5); vec3 ic = li * mix(vec3(0.2, 0.62, 0.86), vec3(0.8, 0.92, 0.98), smoothstep(R, R - 0.5 - foot, l)) * (0.92 + 0.2 * gm.r); col = mix(col, ic, m); }
`;

export class Floes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; 
  /** own.uFloe：开关 交接距离 小冰范围，水面材质与这里共用 */ private k: THREE.Vector4;
  constructor(casc: number, q: Quality, own: Uni) {
    const SEG = q.level === 'high' || q.level === 'ultra' ? 12 : 10, n0 = q.level === 'low' ? 5 : 7, n1 = q.level === 'low' ? 11 : q.level === 'mid' ? 15 : 25, n2 = q.level === 'low' ? 0 : q.level === 'mid' ? 9 : 19; this.k = own.uFloe!.value as THREE.Vector4; this.k.set(this.k.x, (n1 / 2 - 1) * CELLS[1], (n2 / 2 - 1) * CELLS[2], 0);
    // 顶点：x 半径比例 y 高（1 顶面 0 水线下底，负数是沉在水里的冰肚，-1 最深） z 角度；顶面两圈、侧壁两圈、冰肚三圈收到一个尖。没有肚子的话从水下看只剩一圈边，像线框
    const p: number[] = [], ix: number[] = [], ring = (r: number, y: number) => { const b = p.length / 3; for (let i = 0; i <= SEG; i++) p.push(r, y, (i / SEG) * Math.PI * 2); return b; }; p.push(0, 1, 0);
    const a = ring(0.62, 1), b = ring(0.955, 0.93), c = ring(1, 0.7), d = ring(0.97, 0.3), e = ring(0.9, 0), h1 = ring(0.74, -0.36), h2 = ring(0.42, -0.78), tip = p.length / 3; p.push(0, -1, 0); for (let i = 0; i < SEG; i++) ix.push(0, a + i + 1, a + i, tip, h2 + i, h2 + i + 1); for (const [s, t] of [[a, b], [b, c], [c, d], [d, e], [e, h1], [h1, h2]] as const) for (let i = 0; i < SEG; i++) ix.push(s + i, s + i + 1, t + i, s + i + 1, t + i + 1, t + i);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const I: number[] = [];
    for (const [n, lv] of [[n0, 0], [n1, 1], [n2, 2]] as const) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) I.push(i - (n - 1) / 2, j - (n - 1) / 2, lv);
    g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(I), 3)); g.instanceCount = I.length / 3;
    const uni: Uni = { ...(U as unknown as Uni), ...(SURF_UNIFORMS as unknown as Uni), ...own };
    this.mesh = setLayer(new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: uni,
      vertexShader: `precision highp float; precision highp int; precision highp sampler2DArray; uniform vec3 uCam; ${surfGlsl(casc)} uniform sampler2D uFoamT; uniform vec4 uHull; uniform float uTime; ${GLSL_FLOE} attribute vec3 iC; varying vec3 vP; varying vec4 vK; varying vec3 vN; // vK 半径比例 高 种子 冰的大小
        void main() { float cell = iC.z < 0.5 ? ${G(CELLS[0])} : iC.z < 1.5 ? ${G(CELLS[1])} : ${G(CELLS[2])}; vec2 c = floor((uCam.xz + floeWarp(uCam.xz)) / cell) + iC.xy; vec4 f = floeAt(c, cell, iC.z, uFoamT); vec2 ctr = floeUnwarp(f.xy); float R0 = iC.z < 1.5 ? uFloe.y : uFloe.z, far = length(ctr - uCam.xz); float r = f.z * (1.0 - smoothstep(R0 * 0.9, R0, far - (iC.z < 0.5 ? f.z : 0.0)));
          if (iC.z > 0.5) { vec4 b = floeAt(floor(f.xy / ${G(CELLS[0])}), ${G(CELLS[0])}, 0.0, uFoamT); if (length(f.xy - b.xy) < b.z + r * 0.7) r = 0.0; } // 小的只填大的之间的空
          if (iC.z > 1.5) { vec4 b = floeAt(floor(f.xy / ${G(CELLS[1])}), ${G(CELLS[1])}, 1.0, uFoamT); if (length(f.xy - b.xy) < b.z + r * 0.8) r = 0.0; }
          if (uHull.w > 0.5) { vec2 d = ctr - uHull.xy; float l = length(d), k = max(0.0, uHull.z + r * 1.05 - l); ctr += d / max(l, 0.01) * k; }
          vec2 m, sh; float A; vec3 s = surfDisp(ctr, max(r * 0.8, 1.0), m, A, sh); r *= smoothstep(2.0, 4.0, sh.x);
          float ang = position.z, R = floeR(ang, r, f.w), th = mix(0.16, 0.62, f.w) * min(1.0, 0.35 + r * 0.22); vec2 q = vec2(cos(ang), sin(ang)) * R * position.x; vec2 tl = vec2(sin(uTime * 0.7 + f.w * 40.0), cos(uTime * 0.6 + f.w * 23.0)) * 0.012 - m * 0.7;
          float kd = position.y < 0.0 ? min(r * 0.36, 5.5) * (0.65 + 0.7 * f.w) * -position.y * (1.0 + 0.5 * sin(ang * 3.0 + f.w * 31.0) * step(0.2, position.x) + 0.28 * sin(ang * 7.0 - f.w * 17.0) * step(0.5, position.x)) : 0.0; float y = max(position.y, 0.0) * th * 1.55 - th * 1.02 - kd + (position.y > 0.95 ? 0.05 * sin(q.x * 1.3 + f.w * 9.0) * sin(q.y * 1.1) : 0.0); vP = vec3(ctr.x + s.x + q.x, s.y + y - dot(q, tl) * -1.0, ctr.y + s.z + q.y);
          vec2 o = vec2(cos(ang), sin(ang)); vN = position.y > 0.95 ? vec3(tl.x, 1.0, tl.y) : position.y > 0.9 ? vec3(o * 0.45, 0.9).xzy : position.y > 0.6 ? vec3(o, 0.35).xzy : position.y > -0.05 ? vec3(o, -0.4).xzy : vec3(o * (0.35 + 0.5 * position.x + 0.3 * sin(ang * 5.0 + f.w * 20.0)), -0.7).xzy; vK = vec4(position.x, position.y, f.w, r); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); if (r < 0.12) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `precision highp float; ${GLSL_ATMOS} ${GLSL_SUN} ${GLSL_LIGHTS} uniform vec3 uSunCol, uSkyAmb; uniform sampler2D uFoamT; uniform float uMask, uNight; varying vec3 vP, vN; varying vec4 vK;
        void main() { vec3 V = normalize(uCam - vP), N = normalize(vN); vec4 t = texture2D(uFoamT, vP.xz * 0.19 + vK.z * 7.0), t2 = texture2D(uFoamT, vP.xz * 0.045 + vK.z * 3.0); float top = smoothstep(0.86, 0.97, vK.y); N = normalize(N + vec3(t.r - 0.5, 0.0, t.b - 0.5) * 0.28 * top); float sv = sunVis(vP, normalize(vN)), nl = max(dot(N, uSunDir), 0.0), tr = pow(max(dot(-V, uSunDir), 0.0), 3.0);
          vec3 amb = mix(uSkyAmb, vec3(dot(uSkyAmb, vec3(0.3, 0.5, 0.2))), 0.5); float snow = top * smoothstep(0.3, 0.55, t2.b * 0.7 + t.b * 0.3 + 0.1), rim = 1.0 - smoothstep(0.03, 0.16, 1.0 - vK.x); vec3 blue = mix(vec3(0.05, 0.36, 0.66), vec3(0.3, 0.76, 0.95), smoothstep(0.2, 0.9, vK.y)), alb = mix(blue, mix(vec3(0.34, 0.68, 0.86), vec3(0.86, 0.94, 0.99), snow), top); alb = mix(alb, vec3(0.5, 0.86, 0.98), rim * 0.55 * top); // 边缘薄，透蓝
          vec3 E = uSunCol * sv * (nl * 0.318 + (1.0 - top) * (0.07 + 0.2 * tr)) + amb * (0.62 + 0.38 * N.y) + localLight(vP, N); vec3 col = alb * E + uSunCol * sv * pow(max(dot(N, normalize(V + uSunDir)), 0.0), 90.0) * 0.35 * (1.0 - snow * 0.7);
          col += vec3(0.02, 0.32, 0.6) * uNight * (0.16 * (1.0 - top) + 0.05 * rim); // 夜里冰自己发一点蓝光
          if (vK.y < 0.0) { // 冰肚：光从冰里漏下来，薄的边透青绿、厚的心发蓝，冰棱上有一道道亮纹
            float th = clamp(-vK.y, 0.0, 1.0), sb = texture2D(uFoamT, vP.xz * 0.055 + vK.z * 5.0).b, sg = texture2D(uFoamT, vP.xz * 0.21 + vK.z).b, fr = 1.0 - abs(dot(normalize(vN), V)); vec3 Lt = uSunCol * max(uSunDir.y, 0.1) * 0.318 + uSkyAmb;
            col = Lt * mix(vec3(0.42, 1.25, 1.20), vec3(0.06, 0.26, 0.66), smoothstep(0.0, 0.75, th + (sb - 0.5) * 0.7)) * (0.55 + 0.75 * smoothstep(0.35, 0.7, sg)) + Lt * vec3(0.45, 0.95, 1.0) * fr * fr * 0.5; }
          col *= vP.y < 0.02 && vK.y < 0.5 && vK.y >= 0.0 ? 0.8 : 1.0; gl_FragColor = vec4(vP.y > 0.0 ? atmos(col, vP) : col, mix(1.0, 0.3, uMask)); }` })), LAYER.WORLD) as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
  }
  set on(v: boolean) { this.mesh.visible = v; this.k.x = v ? 1 : 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
