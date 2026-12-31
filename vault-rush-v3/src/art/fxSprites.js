// 软边粒子面片：烟、尘、火、火花、水花、星光都画在同一个实例化网格里，一次绘制。
// 每片永远朝着镜头；体积感来自程序噪声 + 假球面法线，受场景主光和天光照明；贴地、贴镜头处自动淡出。
import * as THREE from 'three';

/** 面片种类 */
export const SP = { puff: 0, fire: 1, streak: 2, star: 3, water: 4, rain: 5, ring: 6, glow: 7 };
const share = (x) => { x.userData.shared = true; return x; };

let _tex = null;
/** 128² 可平铺噪声：RG = 梯度（当法线用），B = 三层叠加的云状数值，A = 尖锐的火舌状数值 */
export function cloudTex() {
  if (_tex) return _tex; const N = 128, val = (f, seed) => { const g = new Float32Array(f * f); let s = seed; for (let i = 0; i < g.length; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; g[i] = s / 0x7fffffff; } return (x, y) => { const u = (x / N) * f, v = (y / N) * f, a = u | 0, b = v | 0, p = u - a, q = v - b, sx = p * p * (3 - 2 * p), sy = q * q * (3 - 2 * q), at = (i, j) => g[(j % f) * f + (i % f)]; return (at(a, b) * (1 - sx) + at(a + 1, b) * sx) * (1 - sy) + (at(a, b + 1) * (1 - sx) + at(a + 1, b + 1) * sx) * sy; }; };
  const L = [[val(5, 11), 0.5], [val(10, 23), 0.27], [val(21, 37), 0.15], [val(42, 53), 0.08]], H = new Float32Array(N * N), R = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let h = 0, r = 0; for (const [f, k] of L) { const v = f(x, y); h += v * k; r += (1 - Math.abs(v * 2 - 1)) * k; } H[y * N + x] = h; R[y * N + x] = r; }
  const o = new Uint8Array(N * N * 4), at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)], c = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; o[i] = c(0.5 + (at(x - 2, y) - at(x + 2, y)) * 2.2); o[i + 1] = c(0.5 + (at(x, y - 2) - at(x, y + 2)) * 2.2); o[i + 2] = c((H[y * N + x] - 0.5) * 1.9 + 0.5); o[i + 3] = c((R[y * N + x] - 0.5) * 1.6 + 0.5); }
  _tex = new THREE.DataTexture(o, N, N); _tex.wrapS = _tex.wrapT = THREE.RepeatWrapping; _tex.magFilter = THREE.LinearFilter; _tex.minFilter = THREE.LinearMipmapLinearFilter; _tex.generateMipmaps = true; _tex.needsUpdate = true; return share(_tex);
}

const VERT = /* glsl */`
attribute vec4 iA, iB, iC, iD; // 位置 + 尺寸 | 速度 + 种类 | 颜色 + 不透明度 | 寿命 0~1、随机数、地面高度、转角
uniform vec3 uSunW; varying vec2 vQ, vN; varying vec4 vC; varying vec3 vD, vL; varying vec2 vH;
#ifdef USE_FOG
varying float vFog;
#endif
void main(){
  vec2 q = position.xy * 2.; float k = iB.w, sz = iA.w; vec4 mv = modelViewMatrix * vec4(iA.xyz, 1.); vec3 o; vQ = q; vC = iC; vD = vec3(iD.x, iD.y, k); vN = q; vH = vec2(1.); float d0 = max(.01, -mv.z);
  if (k > 5.5 && k < 6.5) { mv = modelViewMatrix * vec4(iA.xyz + vec3(q.x, 0., q.y) * sz, 1.); o = vec3(0.); }
  else {
    if ((k > 1.5 && k < 2.5) || (k > 3.5 && k < 6.5)) { // 沿飞行方向拉长；离得远时保证至少一个像素宽，按比例变暗
      vec3 v = mat3(modelViewMatrix) * iB.xyz; vec2 d = v.xy - mv.xy * (v.z / min(mv.z, -.01)); float l = length(d); vec2 t = l > 1e-3 ? d / l : vec2(0., 1.); float len = k > 4.5 ? .5 : k > 3.5 ? sz * (1. + min(2.2, l * .13)) : sz * (.55 + min(4., l * .2)), w = k > 4.5 ? .008 : k > 3.5 ? sz : sz * .13, px = d0 * .0021 / projectionMatrix[1][1] * 1.4;
      vC.a *= min(1., w / px + .15); w = max(w, px); o = vec3(t * (q.y * len) + vec2(-t.y, t.x) * (q.x * w), 0.);
    } else { float c = cos(iD.w), s = sin(iD.w); vN = vec2(c * q.x - s * q.y, s * q.x + c * q.y); o = vec3(vN * sz, 0.); }
    vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; if (k < 1.5) vH = vec2((iA.y - iD.z + dot(o, up)) / max(sz, .05), smoothstep(sz * .4 + .1, sz * .9 + 1.7, d0)); // 离地高度逐像素淡出；糊到镜头前的烟自动让开
  }
  if (k > 6.5) mv.xyz *= 1. - min(.12, sz * .4 / d0); // 灯晕往镜头挪一点，别被灯罩切掉
  mv.xyz += o; vL = normalize(mat3(viewMatrix) * uSunW);
  #ifdef USE_FOG
  vFog = length(mv.xyz);
  #endif
  gl_Position = projectionMatrix * mv; if (vC.a * vH.y < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;
const FRAG = /* glsl */`
uniform sampler2D tN; uniform vec3 uSunC, uSky, uGnd; varying vec2 vQ, vN; varying vec4 vC; varying vec3 vD, vL; varying vec2 vH;
#ifdef USE_FOG
varying float vFog; uniform float fogDensity, fogNear, fogFar; uniform vec3 fogColor;
#endif
vec3 heat(float t){ vec3 c = mix(vec3(.34, .025, .004), vec3(1.35, .24, .015), smoothstep(.05, .4, t)); c = mix(c, vec3(1.9, .82, .08), smoothstep(.35, .7, t)); return mix(c, vec3(2.7, 1.95, .62), smoothstep(.72, 1.1, t)); }
void main(){
  float vF = vH.y * smoothstep(.0, .42, vH.x), k = vD.z, u = vD.x, s = vD.y, r = length(vQ); vec4 o = vec4(0.);
  if (k < .5) { // 烟尘：噪声咬出来的边，中间厚、边缘薄，越老越散
    if (r > 1.) discard; vec4 n = texture2D(tN, vQ * .24 + vec2(s * 3.7, s * 7.3 - u * .16)); float d = 1. - r - (n.b - .42) * (.75 + u * .45); d = smoothstep(.02, .62 - u * .1, d) * smoothstep(1., .66, r) * (1. - smoothstep(.45, 1., u) * smoothstep(.25, .95, n.a));
    vec2 g = (n.rg - .5) * 1.5; vec3 N = normalize(vec3(vN * .95 + g, sqrt(max(.04, 1. - r * r)) * .8)); float w = clamp(dot(N, vL) * .6 + .4, 0., 1.), up = N.y * .5 + .5, thin = 1. - d;
    vec3 L = uSunC * (w * w + .32 * thin * pow(max(0., -vL.z), 2.)) + mix(uGnd, uSky, up); float a = d * vC.a * vF; o = vec4(vC.rgb * L * a, a);
  } else if (k < 1.5) { // 火：白心、橙黄、暗红，烧完变黑烟
    if (r > 1.) discard; vec2 p = vQ; vec4 n = texture2D(tN, p * vec2(.27, .2) + vec2(s * 5.1, s * 3.3 - u * .55)), m = texture2D(tN, p * .5 + vec2(s * 1.7, -u * .9)); float b = 1. - r + (n.b - .5) * .95 + (m.a - .5) * .4, burn = 1. - smoothstep(.3, .82, u);
    float t = b * (1.25 - u * .55) - u * .42, a = smoothstep(.12, .5, b) * smoothstep(1., .78, r) * vC.a * vF, h = smoothstep(.04, .3, t) * burn; vec3 sm = vec3(.05, .04, .038) * (uSunC * (.35 + .4 * vN.y) + uSky + .15);
    float as = a * mix(.82, .72, 1. - h) * (1. - smoothstep(.55, 1., u)); o = vec4(heat(t * 1.05) * vC.rgb * h * a + sm * as * (1. - h * .8), as);
  } else if (k < 2.5) { float x = 1. - vQ.x * vQ.x, y = vQ.y * .5 + .5, a = x * x * y * y * smoothstep(1., .86, vQ.y) * vC.a, hd = smoothstep(.55, .95, y); o.rgb = mix(vC.rgb * vec3(1., .72, .5), vC.rgb * 1.6 + .5, hd) * a; }
  else if (k < 3.5) { float a = atan(vQ.x, vQ.y), p = abs(mod(a + 3.14159, 1.25664) - .62832) / .62832, e = mix(.34, .8, pow(p, 1.7)), b = smoothstep(e, e - .09, r), gl = max(0., 1. - r); o = vec4(vC.rgb * (b * (.75 + .6 * smoothstep(.5, 0., r)) + .22 * gl * gl) * vC.a, b * .9 * vC.a); }
  else if (k < 4.5) { // 水珠：边上一圈折射亮线，受光面一点高光
    if (r > 1.) discard; float z = sqrt(1. - r * r), f = pow(1. - z, 2.2); vec3 N = vec3(vQ, z); float sp = pow(max(0., dot(N, normalize(vL + vec3(0., 0., 1.)))), 40.); float a = (.16 + .7 * f) * vC.a * smoothstep(1., .82, r); o = vec4(vC.rgb * (uSky * 1.3 + uSunC * .35) * a + uSunC * sp * 1.6 * vC.a, a * .8); }
  else if (k < 5.5) { float a = (1. - vQ.x * vQ.x) * smoothstep(-1., .6, vQ.y) * smoothstep(1., .8, vQ.y) * vC.a; o = vec4(vC.rgb * (uSky + uSunC * .3) * a, a * .25); }
  else if (k > 6.5) { float w = max(0., 1. - r); o.rgb = vC.rgb * vC.a * (exp(-r * r * 26.) * 1.1 + .16 * w * w * w * (1. + .9 / (.12 + r * 3.))); }
  else { float w = abs(r - .3 - u * .62), a = smoothstep(.13, 0., w) * (1. - u) * vC.a; o = vec4(vC.rgb * (uSky + uSunC * .3) * a, a * .4); }
  #ifdef USE_FOG
    #ifdef FOG_EXP2
    float fx = vFog * fogDensity, ff = 1. - exp(-fx * sqrt(fx));
    #else
    float ff = smoothstep(fogNear, fogFar, vFog);
    #endif
    o.rgb = mix(o.rgb, fogColor * o.a, ff); if (o.a < .01) o.rgb *= 1. - ff;
  #endif
  gl_FragColor = o;
}`;
const _rigs = new WeakMap(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
let _mat = null;
function material() {
  if (_mat) return _mat;
  _mat = share(new THREE.ShaderMaterial({
    uniforms: { tN: { value: cloudTex() }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSky: { value: new THREE.Color(0.4, 0.4, 0.4) }, uGnd: { value: new THREE.Color(0.2, 0.2, 0.2) }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, fogNear: { value: 1 }, fogFar: { value: 1e4 } },
    name: 'fxSprites', vertexShader: VERT, fragmentShader: FRAG, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })); return _mat;
}
/** 渲染前从场景里取主光和天光。每个场景只找一次灯 */
function relight(renderer, scene) {
  let L = _rigs.get(scene);
  if (!L) { L = { sun: null, hemi: null }; scene.traverse((o) => { if (o.isDirectionalLight && (!L.sun || o.intensity > L.sun.intensity)) L.sun = o; else if (o.isHemisphereLight) L.hemi ||= o; }); _rigs.set(scene, L); }
  const u = _mat.uniforms, e = (scene.environmentIntensity ?? 0.3) * 0.32 + 0.05, h = L.hemi ? L.hemi.intensity / Math.PI : 0.3;
  if (L.sun) { L.sun.getWorldPosition(_v).sub(L.sun.target.getWorldPosition(_w)); u.uSunW.value.copy(_v.normalize()); u.uSunC.value.copy(L.sun.color).multiplyScalar(L.sun.intensity / Math.PI); }
  if (L.hemi) { u.uSky.value.copy(L.hemi.color).multiplyScalar(h); u.uGnd.value.copy(L.hemi.groundColor).multiplyScalar(h); }
  u.uSky.value.r += e; u.uSky.value.g += e; u.uSky.value.b += e; u.uGnd.value.r += e * 0.6; u.uGnd.value.g += e * 0.55; u.uGnd.value.b += e * 0.5; _mat.uniformsNeedUpdate = true;
}
const quad = () => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.setAttribute('position', q.attributes.position); g.setIndex(q.index); return g; };

/** 一批软边面片。每帧 begin() → 若干 push / puff → end() */
export class Sprites {
  constructor(max) {
    this.max = max; this.n = 0; const g = quad(); this.buf = [];
    for (const k of ['iA', 'iB', 'iC', 'iD']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.buf.push(a); }
    [this.A, this.B, this.C, this.D] = this.buf.map((a) => a.array); g.instanceCount = 0;
    const m = (this.mesh = new THREE.Mesh(g, material())); m.frustumCulled = false; m.renderOrder = 10; m.visible = false; m.name = 'sprites'; m.onBeforeRender = relight;
  }
  begin() { this.n = 0; }
  /** kind 见 SP；vx.. 为速度（拉伸方向）；u 寿命进度；floor 地面高度 */
  push(kind, x, y, z, size, r, g, b, a, u, seed, vx = 0, vy = 0, vz = 0, floor = -1e6, rot = 0) {
    if (this.n >= this.max) return; const i = this.n++ * 4, { A, B, C, D } = this;
    A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = size; B[i] = vx; B[i + 1] = vy; B[i + 2] = vz; B[i + 3] = kind; C[i] = r; C[i + 1] = g; C[i + 2] = b; C[i + 3] = a; D[i] = u; D[i + 1] = seed; D[i + 2] = floor; D[i + 3] = rot;
  }
  puff(x, y, z, size, r, g, b, a, u, seed) { this.push(0, x, y, z, size, r, g, b, a, u, seed, 0, 0, 0, 0, seed * 6 + u * (seed > 4 ? 0.7 : -0.7)); }
  end() { const m = this.mesh; m.geometry.instanceCount = this.n; if ((m.visible = this.n > 0)) for (const a of this.buf) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
  dispose() { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); }
}
