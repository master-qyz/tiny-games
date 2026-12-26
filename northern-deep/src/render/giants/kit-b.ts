// 乙组画面小件：星点、光线、碎块、镜头侧倾。其余（捏形、皮、瀑布、水雾、运镜）用 ./kit。
import * as THREE from 'three';
import type { Engine } from '../engine';
import { hash2 } from '../../core/rng';
import { GLSL_ATMOS, LAYER, U, setLayer } from '../shared';
import { GLSL_SEAH, Puffs, SEAH_UNI } from './kit';

export const uni = (o: Record<string, { value: unknown }>) => ({ ...(U as unknown as Record<string, THREE.IUniform>), ...(o as Record<string, THREE.IUniform>) });
export const COMMON = `${GLSL_ATMOS} uniform float uTime, uNight, uFlash; uniform vec3 uSunCol, uSkyAmb, uGndAmb;`;
export const quads = (n: number, nx = 1, ny = 1) => { const p = new THREE.PlaneGeometry(1, 1, nx, ny), g = new THREE.InstancedBufferGeometry(); g.index = p.index; g.setAttribute('position', p.getAttribute('position')); g.setAttribute('uv', p.getAttribute('uv')); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return g; };
export const fxMesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; return setLayer(o, LAYER.FX); };
export const kill = (o: THREE.Mesh) => { o.removeFromParent(); o.geometry.dispose(); (o.material as THREE.Material).dispose(); };
/** 海面的鼓包（与 ocean/surface 同一公式），贴在水上的东西用它跟着起伏 */
export const GLSL_BULGE = 'uniform vec4 uBul; float bulge(vec2 p) { if (uBul.z <= 0.0) return 0.0; float q = length(p - uBul.xy) / uBul.z, g = max(0.0, 1.0 - q * q * q / 2.6); return uBul.w * (g * g - 0.07 * exp(-pow((q - 1.55) / 0.3, 2.0))); }';

export interface Spark { p: [number, number, number]; /** 视角大小（毫弧度） */ s: number; c: readonly [number, number, number]; /** 0 不眨 1 猛眨 */ tw?: number }
/** 星点：屏幕上大小几乎不随远近变，天然像星。sea=true 时贴着水面走；lift 把它们从背上放飞 */
export class Sparks {
  mesh: THREE.Mesh; u = { amt: { value: 1 }, lift: { value: 0 }, bul: { value: new THREE.Vector4() }, tone: { value: new THREE.Vector3(1, 1, 1) }, rise: { value: 600 } };
  constructor(L: Spark[], o: { sea?: boolean; order?: number } = {}) {
    const g = quads(L.length), a = new Float32Array(L.length * 4), b = new Float32Array(L.length * 4); L.forEach((q, i) => { a.set([...q.p, q.s], i * 4); b.set([...q.c, (q.tw ?? 0.5) + Math.floor(hash2(i, 3, 5) * 100)], i * 4); });
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4));
    this.mesh = fxMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: uni({ uAmt: this.u.amt, uLift: this.u.lift, uBul: this.u.bul, uTone: this.u.tone, uRise: this.u.rise, ...SEAH_UNI }),
      vertexShader: `attribute vec4 iA, iB; uniform float uTime, uLift, uAmt, uRise; uniform vec3 uCam; uniform vec2 uRes; varying vec2 vUv; varying vec3 vC, vWp; ${GLSL_SEAH} ${GLSL_BULGE}
      void main() { vec3 o = (modelMatrix * vec4(iA.xyz, 1.0)).xyz; float se = floor(iB.w) / 100.0, tw = fract(iB.w); ${o.sea ? 'o.y = seaH(o.xz) + bulge(o.xz) + 0.5;' : ''} float k = clamp(uLift * 1.6 - se * 0.6, 0.0, 1.0); o.y += k * k * uRise * (0.5 + se);
        float t = uTime * (1.3 + se * 3.0) + se * 60.0, bl = mix(1.0, 0.35 + 0.65 * pow(0.5 + 0.5 * sin(t) * sin(t * 0.37 + 2.0), 1.5), tw); vec3 v = o - uCam; float d = length(v); vC = iB.rgb * bl * uAmt; o -= v / d * min(3.0, d * 0.05);
        float s = max(iA.w * 0.0026, 1.9 / (uRes.y * projectionMatrix[1][1])) * d * (0.75 + 0.4 * bl); vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vWp = o + (rt * position.x + up * position.y) * s * 5.0; vUv = position.xy * 2.0; gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0) * step(1e-3, uAmt * iA.w); }`,
      fragmentShader: `${COMMON} uniform vec3 uTone; varying vec2 vUv; varying vec3 vC, vWp; void main() { float r = length(vUv); if (r > 1.0) discard; float g = exp(-r * r * 60.0) * 1.6 + 0.012 / (0.02 + r * r) * pow(1.0 - r, 2.0) * 0.35; gl_FragColor = vec4(vC * uTone * g * exp(-length(vWp - uCam) * uFogDen * 0.3), 1.0); }` }), o.order ?? 4);
  }
  dispose() { kill(this.mesh); }
}

/** 发光的线段：星图连线、光柱、绷直的老弦。端点是世界坐标，每帧可改 */
export class Lines {
  mesh: THREE.Mesh; amt = { value: 1 }; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute;
  /** px 为屏幕上的半宽（毫弧度），min 为最小半宽（米） */
  constructor(readonly n: number, o: { px?: number; min?: number; order?: number; depth?: boolean } = {}) {
    const g = quads(n, 1, 10), mk = (k: number) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); q.setUsage(THREE.DynamicDrawUsage); return q; }; this.a = mk(4); this.b = mk(4); this.c = mk(4); g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.setAttribute('iC', this.c);
    this.mesh = fxMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: o.depth !== false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: uni({ uAmt: this.amt, uPx: { value: (o.px ?? 1.6) * 0.001 }, uMn: { value: o.min ?? 0.12 } }),
      vertexShader: `attribute vec4 iA, iB, iC; uniform vec3 uCam; uniform vec2 uRes; uniform float uPx, uMn; varying vec2 vUv; varying vec4 vC; varying vec3 vWp; void main() { float t = uv.y * iA.w; vec3 p = mix(iA.xyz, iB.xyz, t), d = normalize(iB.xyz - iA.xyz + 1e-5), v = p - uCam; float l = length(v); vec3 s = normalize(cross(d, v)); p += s * position.x * 2.0 * max(uMn, max(uPx, 1.1 / (uRes.y * projectionMatrix[1][1])) * l) * 3.0 - v / l * min(2.0, l * 0.03); vWp = p; vUv = vec2(position.x * 2.0, uv.y); vC = vec4(iC.rgb, iB.w); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0) * step(1e-3, iC.w * iA.w); }`,
      fragmentShader: `${COMMON} uniform float uAmt; varying vec2 vUv; varying vec4 vC; varying vec3 vWp; void main() { float r = abs(vUv.x), g = exp(-r * r * 22.0) + 0.16 * exp(-r * 3.5) * (1.0 - r); g *= mix(1.0, smoothstep(0.0, 0.05, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y)) * (0.75 + 0.25 * sin(vUv.y * 20.0 - uTime * 3.0)), step(vC.a, 0.5)) * mix(1.0, pow(1.0 - vUv.y, 1.6), step(0.5, vC.a)); gl_FragColor = vec4(vC.rgb * g * uAmt * exp(-length(vWp - uCam) * uFogDen * 0.4), 1.0); }` }), o.order ?? 4);
  }
  /** k 画出来的比例；fade=1 时朝 b 端淡出（光柱） */
  set(i: number, a: THREE.Vector3, b: THREE.Vector3, k: number, r: number, g: number, bl: number, fade = 0) { this.a.setXYZW(i, a.x, a.y, a.z, k); this.b.setXYZW(i, b.x, b.y, b.z, fade); this.c.setXYZW(i, r, g, bl, r + g + bl > 1e-3 ? 1 : 0); this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; }
  off(i: number) { this.a.setW(i, 0); this.a.needsUpdate = true; }
  dispose() { kill(this.mesh); }
}

/** 镜头侧倾：主循环摆好相机之后、渲染之前再拧一把 */
export function camRoll(engine: Engine): { v: number; dispose(): void } { const o = { v: 0, dispose: engine.addPre(-900, () => { if (Math.abs(o.v) > 1e-4) { engine.camera.rotateZ(o.v); engine.camera.updateMatrixWorld(); } }) }; return o; }
/** 监听 giant.d 与 parts 的变化不够用时，自己数事件：视图只拿得到状态，用「值变了」当事件 */
export class Edge { private m = new Map<string, number>(); /** 值比上次大就返回 true；首次只记不报 */ up(k: string, v: number) { const o = this.m.get(k); this.m.set(k, v); return o !== undefined && v > o; } }

/** 会退的海：kit 里贴水的东西只认四个大浪，这里把「浪」换成一个常数，瀑布、水雾、水线就都落到新的海面上 */
export class SeaLevel { y = 0; uni = { uSwA: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uSwB: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 100, 0)) }, uSeaY: { value: 0 } }; /** 夜里的水幕要自己带一点光 */ amb = { value: new THREE.Vector3() }; set(y: number) { this.y = y; this.uni.uSeaY.value = y; this.uni.uSwA.value[0]!.w = y; } bind(m: THREE.Mesh) { Object.assign((m.material as THREE.ShaderMaterial).uniforms, { uSwA: this.uni.uSwA, uSwB: this.uni.uSwB, uSkyAmb: this.amb }); return m; } /** k 天光放大几倍，再垫一层底色 */ light(k: number, r: number, g: number, b: number) { this.amb.value.copy(U.uSkyAmb.value as unknown as THREE.Vector3).multiplyScalar(k); this.amb.value.x += r; this.amb.value.y += g; this.amb.value.z += b; } }
/** hide 材质的雾只在海平面以上算；海退了，分界也得跟着退（材质里要有 uSeaY） */
export function lowSea(m: THREE.Material, tag: string, y0 = 60) { const base = m.onBeforeCompile, k0 = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('if (vWp.y > -1.0)', 'if (vWp.y > uSeaY - 1.0)').replace('exp(-max(vWp.y, 0.0) / 38.0)', `exp(-max(vWp.y - uSeaY, 0.0) / ${y0.toFixed(1)})`); }; m.customProgramCacheKey = () => tag + k0; }
/** 挂身的水按身体自己的坐标往下淌：kit 用世界坐标算横向，离原点一远，法线稍一转就成了等高线 */
export function pourBy(m: THREE.Material, tag: string, expr: string, ky = 1) { const base = m.onBeforeCompile, k0 = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('float sx_ = dot(vWp.xz, t_)', `float sx_ = ${expr}`).replace('vWp.y * 0.0045 +', `vWp.y * ${(0.0045 * ky).toFixed(5)} +`).replace('vWp.y * 0.011 +', `vWp.y * ${(0.011 * ky).toFixed(5)} +`); }; m.customProgramCacheKey = () => tag + k0; }
/** 噪声高的地方 kit 的雾团在方片边上还没淡完，会露出一个方框；这里收一圈，贴脸的也淡掉 */
export class Mist extends Puffs {
  constructor(...a: ConstructorParameters<typeof Puffs>) { super(...a); const m = this.mesh.material as THREE.ShaderMaterial; m.fragmentShader = m.fragmentShader.replace('* uSoft * min(1.0, uAmt * 1.5);', '* uSoft * min(1.0, uAmt * 1.5) * pow(max(0.0, 1.0 - r * r), 1.3) * smoothstep(vH * 0.35, vH * 1.5, 1.0 / gl_FragCoord.w);'); }
}
