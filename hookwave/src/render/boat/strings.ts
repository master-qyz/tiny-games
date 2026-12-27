// 发光的弦。贴着相机的带子，三层：按张力变色的亮芯、随振动鼓开的虚影、一圈辉光。近处不窄于三像素。
// 水面以上走 LAYER.CRISP（上采样之后按输出分辨率画，细线不被时域累积啃碎），自己跟场景深度比前后；水面以下仍在世界层，由海面折射。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../core/math';
import { GLSL_ATMOS, GLSL_CRISP, LAYER, U } from '../shared';
import type { LineState } from '../api';
import { GLSL_SUB, SUB } from '../fx/sub';

const NA = 112, NB = 26, SUBD = 4; // SUBD：竿上每两个导环之间再分几段，弯竿上的弦才不见棱角
/** 五区色（UI §1）与每区的形状：x 波幅系数 y 频率 z 锯齿 w 辉光。uTen 为张力，uSweet 为正区上下界，构筑会挪它 */
const ZONES = /* glsl */ `
const vec3 Z0 = vec3(0.275, 0.367, 0.509), Z1 = vec3(0.90, 0.96, 1.0), Z2 = vec3(0.014, 0.745, 0.645), Z3 = vec3(1.0, 0.075, 0.112);
uniform vec2 uSweet;
vec4 zw(float t) { float a = smoothstep(0.12, 0.19, t), b = smoothstep(uSweet.x - 0.03, uSweet.x + 0.03, t), c = smoothstep(uSweet.y - 0.03, uSweet.y + 0.03, t); return vec4(1.0 - a, a * (1.0 - b), b * (1.0 - c), c); }`;
const VS = /* glsl */ `
attribute vec4 aT; attribute vec2 aU; uniform vec3 uCam; uniform vec2 uRes; uniform float uTime, uVib, uAmp, uRad, uTen, uSub, uHot; uniform vec4 uBeat;
varying vec3 vWp; varying vec4 vX; varying vec4 vK; ${ZONES}
void main(){
  vec3 t = normalize(aT.xyz), f = uCam - position; float D = length(f); f /= D; vec3 S = normalize(cross(t, f) + vec3(0.0, 1e-5, 0.0)); vec4 c = projectionMatrix * viewMatrix * vec4(position, 1.0);
  float px = 2.0 * max(c.w, 0.05) / (projectionMatrix[1][1] * uRes.y), u = max(aU.x, 0.0), onRod = smoothstep(0.0, -0.12, aU.x), hi = uRes.y / 540.0; vec4 z = zw(uTen);
  // 真琴弦的振动：前几阶驻波相加，越紧高阶越亮；红区换成密而尖的锯齿
  float s1 = sin(3.14159 * u), s2 = sin(6.28318 * u), s3 = sin(9.42478 * u), s5 = sin(15.708 * u), vb = uVib * uAmp * (uSub > 0.5 ? 0.25 : 1.0), T = uTime;
  float d = vb * (s1 * 0.66 * sin(T * 41.0) + s2 * 0.34 * sin(T * 67.0 + 1.0) + s3 * 0.2 * sin(T * 97.0 + 2.0) + s5 * 0.1 * uTen * sin(T * 131.0));
  float env = vb * (0.72 * s1 + 0.32 * abs(s2) + 0.18 * abs(s3));
  float L = aU.y, ripple = min(uAmp, 0.09) * s1 * (z.x * 0.55 * sin(L * 0.9 - T * 1.3) + z.y * 0.10 * sin(L * 2.2 - T * 3.4) + z.z * 0.05 * sin(L * 4.0 - T * 9.0));
  float saw = z.w * (0.012 + 0.0022 * D) * (0.35 + 0.65 * uVib) * s1 * (abs(fract(L * 3.1 / max(1.0, D * 0.16) - T * 7.0) * 2.0 - 1.0) * 2.0 - 1.0); d += ripple + saw * (uSub > 0.5 ? 0.3 : 1.0);
  float boost = 1.0 + 0.7 * z.z + 0.35 * z.w, near = 1.5 * hi * smoothstep(26.0, 5.0, D), minw = max(0.72 * hi, near) * (uSub > 0.5 ? 0.6 : 1.0) * boost * (1.0 - 0.62 * onRod); // 贴着竿走的一段收细，竿身才看得见。半宽：十米内至少三像素宽
  float core = max(uRad * boost, minw * px), halo = (4.0 + 5.0 * z.z + 7.0 * z.w + 8.0 * uHot) * hi * px * (1.0 - 0.6 * onRod) + core * 1.5, w = env + abs(d) + core + halo;
  vWp = position + S * aT.w * w; vX = vec4(aT.w * w, d, env, core) / px; vK = vec4(aU, clamp(uRad * boost / (0.6 * px * hi), 0.35, 1.0), halo / px); gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
}`;
const FS = (crisp: boolean) => /* glsl */ `
${GLSL_ATMOS}${crisp ? GLSL_CRISP : `uniform vec2 uRes;${GLSL_SUB} uniform highp sampler2D uSubD; uniform vec3 uAbsorb;`} uniform vec3 uSunCol, uSkyAmb, uCol, uGlowC; uniform float uTime, uTen, uVib, uNight, uHot; uniform vec4 uFx, uBeat;
varying vec3 vWp; varying vec4 vX; varying vec4 vK; ${ZONES}
float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
float ns(float x){ float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main(){
  float L = vK.y, x = vX.x - vX.y; vec4 z = zw(uTen); if (uFx.x > 0.0) x += (ns(L * 9.0 + uTime * 37.0) - 0.5) * 9.0 * uFx.x * (0.4 + ns(L * 2.0 - uTime * 11.0));
  float ax = abs(x), core = vX.w * (1.0 + uFx.y * (0.9 * step(0.45, h1(floor(L * 7.0))) + 0.5)), a = (1.0 - smoothstep(core - 0.6, core + 0.6, ax)) * vK.z;
  float e = vX.z, gh = e > 1.5 ? smoothstep(1.0, 4.0, e) * 0.2 * (1.0 - pow(min(abs(vX.x) / e, 1.0), 4.0)) * step(abs(vX.x), e) : 0.0;
  // 甜区把装备的本色混进来一点，其余四区照规范走，余光一眼认得出
  vec3 zc = Z0 * z.x + mix(Z1, uCol, 0.55) * z.y + mix(Z2, uCol, 0.12) * z.z + Z3 * z.w; float day = clamp(dot(uSunCol, vec3(0.3)), 0.0, 1.0);
  float over = max(uTen - 1.0, 0.0), run = pow(0.5 + 0.5 * sin(L * 1.6 - uTime * (4.0 + 9.0 * uTen)), 8.0) * (z.z + z.w), pw = (0.55 + 0.35 * day) * z.x + (0.95 + 0.75 * day) * z.y + (1.9 + 1.5 * day) * z.z + (2.2 + 1.6 * day) * z.w;
  zc = mix(zc, vec3(1.0), clamp(over * 5.0, 0.0, 1.0) * (0.55 + 0.45 * ns(uTime * 9.0 + L * 0.3))); // 将断：发白，明灭慢于每秒三次
  vec3 gl = zc * pw * (1.0 + 0.9 * run + 0.25 * uBeat.x) + uGlowC * (0.5 + 0.8 * z.z);
  gl += uFx.x * vec3(0.75, 0.8, 2.4) * (0.7 + 1.6 * step(0.8, ns(L * 3.0 - uTime * 19.0))) + uFx.y * vec3(0.25, 0.6, 0.9) * 0.8 + uFx.z * vec3(2.0, 0.55, 0.1) * (0.5 + 0.9 * ns(L * 4.0 - uTime * 5.0)) + uHot * vec3(2.0);
  float hot = exp(-pow(ax / max(core * 0.6, 0.35), 2.0)) * (z.z * 0.55 + z.w * 0.4 + uHot), h = exp(-max(ax - core, 0.0) / max(vK.w * 0.24, 0.5)) * smoothstep(vK.w + core, (vK.w + core) * 0.4, ax);
  vec3 col = gl * a + mix(zc, vec3(1.0), 0.6) * hot * a * (1.2 + day) + gl * h * (0.07 + 0.14 * z.z + 0.13 * z.w) * mix(1.0, 0.65, day) + gl * gh * 0.8; float al = clamp(a * 0.92 + gh * 0.4 + h * 0.12 * day * (z.y + z.z + z.w), 0.0, 1.0);
  ${crisp ? 'float v = crispVis(gl_FragCoord.z, 0.05); if (v < 0.01) discard; col = atmos(col, vWp) * v; al *= v;' : 'if (uSub > 0.5) { if (texture2D(uSubD, gl_FragCoord.xy / uRes).r < gl_FragCoord.z) discard; vec3 k; vec4 w = subFog(length(vWp - uCam), uSunCol, uSkyAmb, uAbsorb, k); col = col * 0.75 * k * w.w + w.rgb * al; }'}
  gl_FragColor = vec4(col, al); if (al + dot(col, vec3(1.0)) < 0.003) discard;
}`;
const RIP = /* glsl */ `varying vec2 vUv; uniform float uTime, uTen, uVib; uniform vec3 uSkyAmb, uSunCol, uCol; uniform vec4 uBeat; ${ZONES}
void main(){ float r = length(vUv), k = 0.3 + 0.7 * clamp(uTen + uVib, 0.0, 1.0); vec4 z = zw(uTen); float w = sin(r * 26.0 - uTime * (7.0 + 9.0 * uVib)) * exp(-r * 3.2) * (1.0 - smoothstep(0.7, 1.0, r)) * smoothstep(0.0, 0.08, r) * k;
  vec3 zc = Z0 * z.x + mix(Z1, uCol, 0.5) * z.y + Z2 * z.z + Z3 * z.w; float g = exp(-r * r * 26.0) * 1.5 + exp(-r * 5.0) * 0.42 * (1.0 - smoothstep(0.75, 1.0, r)); // 入水点的光晕：弦把颜色泡进水里
  float ring = smoothstep(0.055, 0.0, abs(r - 0.24 - 0.05 * uBeat.x)) * 0.5 * (z.z + z.w);
  vec3 c = (uSkyAmb * 0.9 + uSunCol * 0.16) * max(w, 0.0) * 1.1 + zc * (g + ring + max(w, 0.0) * 0.9) * (0.5 + 0.9 * z.y + 1.5 * z.z + 1.6 * z.w); gl_FragColor = vec4(c, clamp(max(-w, 0.0) * 0.45 + g * 0.12, 0.0, 1.0)); }`;

export interface LineOpts { sea: (x: number, z: number) => number; /** 弦在竿上的穿行点（世界坐标），最后一个是竿尖 */ path: THREE.Vector3[]; np: number; float: boolean; loose: number }
export class StringView {
  above: THREE.Mesh; below: THREE.Mesh; ripple: THREE.Mesh; /** 入水点（世界坐标）与是否入水 */ entry = new THREE.Vector3(); inWater = false; length = 0;
  private u: Record<string, THREE.IUniform>; private pts = Array.from({ length: NA + NB + 4 }, () => new THREE.Vector3()); private vibS = 0; private tenS = 0; private hot = 0; private was = false; private look = { c: [0.8, 0.8, 0.8], r: 0.0042, glow: [0, 0, 0] }; private col = new THREE.Color();
  constructor(parent: THREE.Object3D) {
    this.u = { ...(U as unknown as Record<string, THREE.IUniform>), ...SUB, uVib: { value: 0 }, uAmp: { value: 0.1 }, uRad: { value: 0.0042 }, uTen: { value: 0 }, uHot: { value: 0 }, uSweet: { value: new THREE.Vector2(0.4, 0.8) }, uCol: { value: new THREE.Vector3(0.8, 0.8, 0.8) }, uGlowC: { value: new THREE.Vector3() }, uFx: { value: new THREE.Vector4() } };
    const mk = (n: number, crisp: boolean, layer: number) => {
      const g = new THREE.BufferGeometry(), ix: number[] = []; for (const [k, s] of [['position', 3], ['aT', 4], ['aU', 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 2 * s), s).setUsage(THREE.DynamicDrawUsage)); for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
      const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS(crisp), transparent: true, depthWrite: false, depthTest: !crisp, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); // 预乘：线身遮挡、辉光加色
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.layers.set(layer); o.renderOrder = 5; o.updateMatrixWorld = () => {}; parent.add(o); return o;
    };
    this.above = mk(NA, true, LAYER.CRISP); this.below = mk(NB, false, LAYER.WORLD);
    this.ripple = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -40, uniforms: this.u, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xz * 2.0; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }', fragmentShader: RIP }));
    this.ripple.frustumCulled = false; this.ripple.layers.set(LAYER.FX); this.ripple.matrixAutoUpdate = false; this.ripple.updateMatrixWorld = () => { this.ripple.matrixWorld.copy(this.ripple.matrix); }; parent.add(this.ripple);
  }
  /** 正区上下界（搏鱼时取 sim 的 sweetLo / sweetHi） */
  get sweet() { return this.u.uSweet.value as THREE.Vector2; }
  setLook(l: { c: number[]; r: number; glow?: number[] }) { this.look = { c: l.c, r: l.r, glow: l.glow ?? [0, 0, 0] }; }
  private write(o: THREE.Mesh, i0: number, n: number, u0: (i: number) => number, l0: number) {
    const g = o.geometry, at = (k: string) => (g.getAttribute(k) as THREE.BufferAttribute).array as Float32Array, P = at('position'), T = at('aT'), W = at('aU'); let l = l0;
    for (let i = 0; i < n; i++) { const p = this.pts[i0 + i], a = this.pts[i0 + Math.max(0, i - 1)], b = this.pts[i0 + Math.min(n - 1, i + 1)]; if (i) l += p.distanceTo(a); let x = b.x - a.x, y = b.y - a.y, z = b.z - a.z; if (x * x + y * y + z * z < 1e-10) { x = 0; y = -1; z = 0; } for (let s = 0; s < 2; s++) { const j = i * 2 + s, k = j * 3, q = j * 4, w = j * 2; P[k] = p.x; P[k + 1] = p.y; P[k + 2] = p.z; T[q] = x; T[q + 1] = y; T[q + 2] = z; T[q + 3] = s ? 1 : -1; W[w] = u0(i); W[w + 1] = l; } }
    for (const k of ['position', 'aT', 'aU']) g.getAttribute(k).needsUpdate = true; return l;
  }
  update(t: number, dt: number, l: LineState, o: LineOpts) {
    this.above.visible = this.below.visible = l.on; this.ripple.visible = false; this.inWater = false; if (!l.on) { this.tenS = this.vibS = this.hot = 0; this.was = false; return; }
    if (!this.was) { this.was = true; this.tenS = l.tension; } this.tenS += (l.tension - this.tenS) * (1 - Math.exp(-14 * dt)); this.vibS += (l.vib - this.vibS) * (1 - Math.exp(-18 * dt)); this.hot = Math.max(this.hot * Math.exp(-7 * dt), clamp((l.vib - 0.85) * 2)); const u = this.u, ten = Math.max(0, this.tenS), tip = o.path[o.np - 1], end = l.end, sea = o.sea(end.x, end.z), P = this.pts; let n = 0;
    const G = o.path, g1 = o.np - 1; for (let i = 0; i < g1; i++) { const a = G[Math.max(0, i - 1)], b = G[i], c = G[i + 1], d = G[Math.min(g1, i + 2)]; for (let j = 0; j < SUBD; j++) { const f = j / SUBD, f2 = f * f, f3 = f2 * f, wa = -0.5 * f3 + f2 - 0.5 * f, wb = 1.5 * f3 - 2.5 * f2 + 1, wc = -1.5 * f3 + 2 * f2 + 0.5 * f, wd = 0.5 * f3 - 0.5 * f2; P[n++].set(a.x * wa + b.x * wb + c.x * wc + d.x * wd, a.y * wa + b.y * wb + c.y * wc + d.y * wd, a.z * wa + b.z * wb + c.z * wc + d.z * wd); } } const nTip = n, slack = Math.pow(1 - smooth(0, 0.34, ten), 1.6), len = tip.distanceTo(end), wet = end.y < sea - 0.02; this.length = len;
    // 入水点：有浮漂时在正上方，否则取直线与水面的交点（沿线插值一次海面高度）
    const E = this.entry; if (!wet) E.copy(end); else if (o.float) E.set(end.x, sea + 0.02, end.z); else { let k = clamp((tip.y - sea) / Math.max(0.05, tip.y - end.y)); E.lerpVectors(tip, end, k); const h = o.sea(E.x, E.z); k = clamp((tip.y - h) / Math.max(0.05, tip.y - end.y)); E.lerpVectors(tip, end, k); E.y = o.sea(E.x, E.z); }
    const nA = NA - nTip, dA = tip.distanceTo(E), sag = slack * Math.min(dA * 0.3, 2.6) + dA * 0.004, floor = !wet || o.float ? -1e9 : 0;
    for (let i = 0; i < nA; i++) { const f = i / (nA - 1), k = f * f * 0.35 + f * 0.65, p = P[n++].lerpVectors(tip, E, k); p.y -= sag * 4 * k * (1 - k); if (o.loose > 0) { const w = o.loose * Math.sin(Math.PI * k); p.x += Math.sin(k * 11 + t * 5) * 0.16 * w; p.y += Math.sin(k * 8 - t * 4) * 0.22 * w; } if (floor === 0 && i < nA - 1) p.y = Math.max(p.y, E.y + 0.02); }
    const uE = wet ? dA / Math.max(0.1, dA + E.distanceTo(end)) : 1, lA = this.write(this.above, 0, NA, (i) => (i < nTip ? (i - nTip) / nTip : ((i - nTip) / (nA - 1)) * uE), 0);
    this.below.visible = wet; if (wet) { const b0 = NA; for (let i = 0; i < NB; i++) { const f = i / (NB - 1), p = P[b0 + i].lerpVectors(E, end, f), c = slack * Math.min(1.2, E.distanceTo(end) * 0.1) * 4 * f * (1 - f); if (o.float) p.x += Math.sin(f * 3 + t * 0.7) * 0.05 * f * slack; else p.y -= c; } P[b0 + NB - 1].copy(end); this.write(this.below, b0, NB, (i) => uE + (1 - uE) * (i / (NB - 1)), lA); }
    if (wet) { this.inWater = true; this.ripple.visible = true; const s = lerp(1.2, 2.8, clamp(ten * 0.6 + this.vibS * 0.7)); this.ripple.matrix.makeScale(s, 1, s).setPosition(E.x, E.y + 0.03, E.z); this.ripple.matrixWorld.copy(this.ripple.matrix); }
    const L = this.look; u.uTen.value = ten; u.uHot.value = this.hot; u.uVib.value = this.vibS * (0.35 + 0.65 * smooth(0.08, 0.5, ten)); u.uAmp.value = Math.min(0.2, 0.03 + len * 0.0045); u.uRad.value = L.r; (u.uFx.value as THREE.Vector4).set(l.charge ?? 0, l.ice ?? 0, l.heat ?? 0, 0); (u.uGlowC.value as THREE.Vector3).set(L.glow[0], L.glow[1], L.glow[2]);
    const c = u.uCol.value as THREE.Vector3; if (l.color !== undefined) { const q = this.col.set(l.color); c.set(q.r, q.g, q.b); } else c.set(L.c[0], L.c[1], L.c[2]);
  }
  dispose() { for (const o of [this.above, this.below, this.ripple]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); o.removeFromParent(); } }
}
