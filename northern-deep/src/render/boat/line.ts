// 弦。带状网格朝向相机，核心线不足 0.75 像素时钳宽降透明；振动画成琴弦那样的「包络虚影 + 瞬时弦形」；
// 张力越高越亮、越向朱红走。水面以上画在特效层，以下画在世界层（会被水面折射）。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../core/math';
import { GLSL_ATMOS, LAYER, U } from '../shared';
import type { LineState } from '../api';
import { GLSL_SUB, SUB } from '../fx/sub';

const NA = 60, NB = 26;
const VS = /* glsl */ `
attribute vec4 aT; attribute vec2 aU; uniform vec3 uCam, uSunDir; uniform vec2 uRes; uniform float uTime, uVib, uAmp, uRad, uTen, uSub; uniform vec4 uFx;
varying vec3 vWp; varying vec4 vX; varying vec4 vK; varying float vS;
void main(){
  vec3 t = normalize(aT.xyz), f = normalize(uCam - position), S = normalize(cross(t, f)); vec4 c = projectionMatrix * viewMatrix * vec4(position, 1.0);
  float px = 2.0 * max(c.w, 0.05) / (projectionMatrix[1][1] * uRes.y), u = aU.x, res = uRes.y / (uSub > 0.5 ? 1100.0 : 540.0);
  float s1 = sin(3.14159 * u), s2 = sin(6.28318 * u), s3 = sin(9.42478 * u), s5 = sin(15.708 * u);
  float vb = uVib * uAmp * (uSub > 0.5 ? 0.25 : 1.0); /* 水里阻尼大，抖不开 */ float env = vb * (0.72 * s1 + 0.3 * abs(s2) + 0.16 * abs(s3)); // 驻波包络，越紧高次谐波越亮
  float d = vb * (s1 * 0.66 * sin(uTime * 41.0) + s2 * 0.3 * sin(uTime * 67.0 + 1.0) + s3 * 0.16 * sin(uTime * 97.0 + 2.0) + s5 * 0.06 * uTen * sin(uTime * 131.0));
  float core = max(uRad, 0.75 * px), halo = (3.0 + 9.0 * uTen * uTen) * res * px, w = env + core + halo;
  vWp = position + S * aT.w * w; vX = vec4(aT.w * w, d, env, core) / px; vK = vec4(aU, min(1.0, uRad / (0.75 * px)), halo / px);
  vec3 h = normalize(uSunDir + f); float th = dot(t, h); vS = pow(max(0.0, 1.0 - th * th), 60.0); gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
}`;
const FS = /* glsl */ `
${GLSL_ATMOS}${GLSL_SUB} uniform highp sampler2D uSubD; uniform vec2 uRes; uniform vec3 uAbsorb; uniform vec3 uSunCol, uSkyAmb, uCol, uGlowC; uniform float uTime, uTen, uVib, uWater; uniform vec4 uFx;
varying vec3 vWp; varying vec4 vX; varying vec4 vK; varying float vS;
float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
float ns(float x){ float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main(){
  float L = vK.y, over = max(uTen - 1.0, 0.0), x = vX.x - vX.y; if (uFx.x > 0.0) x += (ns(L * 9.0 + uTime * 37.0) - 0.5) * 9.0 * uFx.x * (0.4 + ns(L * 2.0 - uTime * 11.0));
  float ax = abs(x), core = vX.w * (1.0 + uFx.y * (0.9 * step(0.45, h1(floor(L * 7.0))) + 0.5)), a = (1.0 - smoothstep(core - 0.5, core + 0.6, ax)) * mix(vK.z, 1.0, 0.65);
  float e = vX.z, gh = e > 1.0 ? smoothstep(0.6, 3.0, e) * 0.15 * (1.0 - pow(min(abs(vX.x) / e, 1.0), 4.0)) * step(abs(vX.x), e) : 0.0;
  vec3 lit = uCol * (uSunCol * (0.2 + vS * 1.5) + uSkyAmb * 0.95);
  float g1 = smoothstep(0.32, 0.85, uTen), g2 = smoothstep(0.78, 1.02, uTen); vec3 gc = mix(vec3(1.0, 0.66, 0.3), vec3(1.25, 0.2, 0.06), g2); float fl = 1.0 + over * 5.0 * (ns(uTime * 23.0) - 0.3); gc = mix(gc, vec3(1.7, 0.62, 0.42), clamp(over * 3.5, 0.0, 1.0) * ns(uTime * 31.0 + L));
  float run = pow(0.5 + 0.5 * sin(L * 2.4 - uTime * (6.0 + 9.0 * uTen)), 6.0); // 沿弦奔走的亮点，指向鱼
  vec3 gl = gc * (g1 * (0.32 + 0.9 * uTen * uTen) * (0.75 + 0.6 * run) * fl) + uGlowC * (0.35 + 0.5 * uTen);
  gl += uFx.x * vec3(0.75, 0.8, 2.4) * (0.7 + 2.0 * step(0.8, ns(L * 3.0 - uTime * 19.0))) + uFx.y * vec3(0.25, 0.6, 0.9) * 0.6 + uFx.z * vec3(2.0, 0.55, 0.1) * (0.5 + 0.9 * ns(L * 4.0 - uTime * 5.0));
  float h = exp(-ax / max(vK.w * 0.3, 0.4)); float bk = floor(L * 3.0 - uTime * 0.25), bd = abs(fract(L * 3.0 - uTime * 0.25) - 0.5) / 3.0; float dew = step(0.72, h1(bk)) * (1.0 - smoothstep(0.0, 0.012, bd)) * (1.0 - smoothstep(core, core + 1.6, ax)) * (1.0 - g1) * uWater;
  vec3 col = lit * a + gl * (a * 1.15 + h * 0.34) + (gl * 0.8 + lit * 0.5) * gh + uSunCol * dew * 0.5; float al = clamp(a * (1.0 - 0.6 * g1) + gh * 0.35, 0.0, 1.0);
  if (uSub > 0.5) { if (texture2D(uSubD, gl_FragCoord.xy / uRes).r < gl_FragCoord.z) discard; vec3 k; vec4 w = subFog(length(vWp - uCam), uSunCol, uSkyAmb, uAbsorb, k); col = col * 0.75 * k * w.w + w.rgb * al; }
  gl_FragColor = vec4(uWater > 0.5 ? atmos(col, vWp) * 1.0 : col, al); if (al + dot(col, vec3(1.0)) < 0.002) discard;
}`;

export interface LineOpts { sea: (x: number, z: number) => number; /** 弦在竿上的穿行点（世界坐标），最后一个是竿尖 */ path: THREE.Vector3[]; np: number; float: boolean; loose: number }
export class LineView {
  above: THREE.Mesh; below: THREE.Mesh; ripple: THREE.Mesh; /** 入水点（世界坐标）与是否入水 */ entry = new THREE.Vector3(); inWater = false; length = 0;
  private u: Record<string, THREE.IUniform>; private pts = Array.from({ length: NA + NB + 4 }, () => new THREE.Vector3()); private vibS = 0; private tenS = 0; private look = { c: [0.8, 0.8, 0.8], r: 0.0026, glow: [0, 0, 0] };
  constructor(parent: THREE.Object3D) {
    this.u = { ...(U as unknown as Record<string, THREE.IUniform>), ...SUB, uVib: { value: 0 }, uAmp: { value: 0.1 }, uRad: { value: 0.0026 }, uTen: { value: 0 }, uCol: { value: new THREE.Vector3(0.8, 0.8, 0.8) }, uGlowC: { value: new THREE.Vector3() }, uFx: { value: new THREE.Vector4() } };
    const mk = (n: number, water: number, layer: number) => {
      const g = new THREE.BufferGeometry(), ix: number[] = []; for (const [k, s] of [['position', 3], ['aT', 4], ['aU', 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 2 * s), s).setUsage(THREE.DynamicDrawUsage)); for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
      const m = new THREE.ShaderMaterial({ uniforms: { ...this.u, uWater: { value: water } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); // 预乘：线身遮挡、辉光加色
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.layers.set(layer); o.renderOrder = 5; o.updateMatrixWorld = () => {}; parent.add(o); return o;
    };
    this.above = mk(NA, 1, LAYER.FX); this.below = mk(NB, 0, LAYER.WORLD);
    const rg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.ripple = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -40, uniforms: this.u, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xz * 2.0; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform float uTime, uTen, uVib; uniform vec3 uSkyAmb, uSunCol; void main(){ float r = length(vUv), k = 0.3 + 0.7 * clamp(uTen + uVib, 0.0, 1.0); float w = sin(r * 30.0 - uTime * (7.0 + 9.0 * uVib)) * exp(-r * 3.4) * (1.0 - smoothstep(0.7, 1.0, r)) * smoothstep(0.0, 0.08, r) * k; vec3 c = (uSkyAmb * 0.9 + uSunCol * 0.16) * max(w, 0.0) * 1.1; gl_FragColor = vec4(c, max(-w, 0.0) * 0.4); }' }));
    this.ripple.frustumCulled = false; this.ripple.layers.set(LAYER.FX); this.ripple.matrixAutoUpdate = false; this.ripple.updateMatrixWorld = () => { this.ripple.matrixWorld.copy(this.ripple.matrix); }; parent.add(this.ripple);
  }
  setLook(l: { c: number[]; r: number; glow?: number[] }) { this.look = { c: l.c, r: l.r, glow: l.glow ?? [0, 0, 0] }; }
  private write(o: THREE.Mesh, i0: number, n: number, cap: number, u0: (i: number) => number, l0: number) {
    const g = o.geometry, P = (g.getAttribute('position') as THREE.BufferAttribute).array as Float32Array, T = (g.getAttribute('aT') as THREE.BufferAttribute).array as Float32Array, W = (g.getAttribute('aU') as THREE.BufferAttribute).array as Float32Array; let l = l0;
    for (let i = 0; i < n; i++) { const p = this.pts[i0 + i]!, a = this.pts[i0 + Math.max(0, i - 1)]!, b = this.pts[i0 + Math.min(n - 1, i + 1)]!; if (i) l += p.distanceTo(a); let x = b.x - a.x, y = b.y - a.y, z = b.z - a.z; if (x * x + y * y + z * z < 1e-10) { x = 0; y = -1; z = 0; } for (const s of [0, 1]) { const k = (i * 2 + s) * 3, q = (i * 2 + s) * 4, w = (i * 2 + s) * 2; P[k] = p.x; P[k + 1] = p.y; P[k + 2] = p.z; T[q] = x; T[q + 1] = y; T[q + 2] = z; T[q + 3] = s * 2 - 1; W[w] = u0(i); W[w + 1] = l; } }
    g.setDrawRange(0, Math.max(0, Math.min(n, cap) - 1) * 6); for (const k of ['position', 'aT', 'aU']) g.getAttribute(k).needsUpdate = true; return l;
  }
  update(t: number, dt: number, l: LineState, o: LineOpts) {
    this.above.visible = this.below.visible = l.on; this.ripple.visible = false; this.inWater = false; if (!l.on) { this.tenS = this.vibS = 0; return; }
    this.tenS += (l.tension - this.tenS) * (1 - Math.exp(-14 * dt)); this.vibS += (l.vib - this.vibS) * (1 - Math.exp(-18 * dt)); const u = this.u, ten = Math.max(0, this.tenS), tip = o.path[o.np - 1]!, end = l.end, sea = o.sea(end.x, end.z), P = this.pts; let n = 0;
    for (let i = 0; i < o.np - 1; i++) P[n++]!.copy(o.path[i]!); const nTip = n, slack = Math.pow(1 - smooth(0, 0.34, ten), 1.6), len = tip.distanceTo(end), wet = end.y < sea - 0.02; this.length = len;
    // 入水点：有浮漂时在正上方，否则取直线与水面的交点（沿线插值一次海面高度）
    const E = this.entry; if (!wet) E.copy(end); else if (o.float) E.set(end.x, sea + 0.02, end.z); else { let k = clamp((tip.y - sea) / Math.max(0.05, tip.y - end.y)); E.lerpVectors(tip, end, k); const h = o.sea(E.x, E.z); k = clamp((tip.y - h) / Math.max(0.05, tip.y - end.y)); E.lerpVectors(tip, end, k); E.y = o.sea(E.x, E.z); }
    const nA = NA - nTip, dA = tip.distanceTo(E), sag = slack * Math.min(dA * 0.3, 2.6) + dA * 0.004, floor = !wet || o.float ? -1e9 : 0; for (let i = 0; i < nA; i++) { const f = i / (nA - 1), k = f * f * 0.35 + f * 0.65, p = P[n++]!.lerpVectors(tip, E, k); p.y -= sag * 4 * k * (1 - k); if (o.loose > 0) { const w = o.loose * Math.sin(Math.PI * k); p.x += Math.sin(k * 11 + t * 5) * 0.16 * w; p.y += Math.sin(k * 8 - t * 6) * 0.28 * w + 0.5 * w; p.z += Math.cos(k * 9 + t * 4) * 0.16 * w; } if (floor === 0 && slack > 0.01 && k < 0.999) { const h = o.sea(p.x, p.z) + 0.012; if (p.y < h) p.y = h; } }
    const uE = wet ? dA / Math.max(0.1, dA + E.distanceTo(end)) : 1; const lA = this.write(this.above, 0, NA, NA, (i) => (i < nTip ? 0 : ((i - nTip) / (nA - 1)) * uE), 0);
    this.below.visible = wet; if (wet) { const b0 = NA; for (let i = 0; i < NB; i++) { const f = i / (NB - 1), p = P[b0 + i]!.lerpVectors(E, end, f); const c = slack * Math.min(1.2, E.distanceTo(end) * 0.1) * 4 * f * (1 - f); if (o.float) { p.x += Math.sin(f * 3 + t * 0.7) * 0.05 * f * slack; } else p.y -= c; } P[b0 + NB - 1]!.copy(end); this.write(this.below, b0, NB, NB, (i) => uE + (1 - uE) * (i / (NB - 1)), lA); }
    if (wet) { this.inWater = true; this.ripple.visible = true; const s = lerp(0.9, 2.2, clamp(ten * 0.6 + this.vibS * 0.7)); this.ripple.matrix.makeScale(s, 1, s).setPosition(E.x, E.y + 0.03, E.z); this.ripple.matrixWorld.copy(this.ripple.matrix); }
    const L = this.look; u.uTen!.value = ten; u.uVib!.value = this.vibS * (0.35 + 0.65 * smooth(0.08, 0.5, ten)); u.uAmp!.value = Math.min(0.14, 0.02 + len * 0.0035); u.uRad!.value = L.r; (u.uFx!.value as THREE.Vector4).set(l.charge ?? 0, l.ice ?? 0, l.heat ?? 0, 0); const c = u.uCol!.value as THREE.Vector3; if (l.color !== undefined) { const q = new THREE.Color(l.color); c.set(q.r, q.g, q.b); } else c.set(L.c[0]!, L.c[1]!, L.c[2]!); (u.uGlowC!.value as THREE.Vector3).set(L.glow[0]!, L.glow[1]!, L.glow[2]!).multiplyScalar(0.55);
  }
  dispose() { for (const o of [this.above, this.below, this.ripple]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }
}
