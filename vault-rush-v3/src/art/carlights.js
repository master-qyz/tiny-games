// 车灯与接触阴影：一辆车所有的光晕、光锥、地面染色和车底阴影合成一个网格，一次绘制。
// 预乘混合（颜色 + 不透明度分开给）：影子只有不透明度，光只有颜色，同一个批次里先画影子再画光。
import * as THREE from 'three';

/** 通道：某一片跟着哪路灯亮。const 常亮 */
export const CH = { on: 0, head: 1, brake: 2, red: 3, blue: 4, boost: 5, beam: 6, siren: 7 };
const K = { shadow: 0, pool: 1, sweep: 2, halo: 3, beam: 4 };

const VERT = /* glsl */`
attribute vec3 aDir, aSize; attribute vec2 aK; uniform float uCh[8], uGround, uT, uLow; uniform mat4 uBody;
varying vec2 vQ; varying vec3 vC; varying float vK, vR; varying vec4 vS;
#ifdef USE_FOG
varying float vFog;
#endif
void main(){
  vec2 q = uv * 2. - 1.; float ch = uCh[int(aK.y + .5)], fade = 1.; vec4 mv; vec3 p = position; vK = aK.x; vQ = q; vS = vec4(aSize, 0.); vR = 1.;
  if (aK.x < 2.5) { // 贴地：影子、光斑、警灯扫光。车离地时跟着往下落
    float c = cos(aDir.y), s = sin(aDir.y); vec2 o = q * aSize.xy; p.xz += vec2(c * o.x + s * o.y, -s * o.x + c * o.y); p.y -= uGround; mv = modelViewMatrix * vec4(p, 1.);
    if (aK.x > .5 && aDir.x < .5) { float dy = cameraPosition.y - (modelMatrix * vec4(p, 1.)).y; if (dy > .6) mv.xyz *= 1. - min(.27 / dy, .4); } // 光斑沿视线往镜头提一截（画面位置不变）：路沿、坡面不会把它齐齐切掉一刀
    if (aK.x < .5) fade = 1. - clamp(uGround * .22, 0., .75);
  } else if (aK.x < 3.5) { // 光晕：永远朝着镜头，转到背面就灭
    mv = modelViewMatrix * uBody * vec4(p, 1.); vec3 e = -normalize(mv.xyz); if (dot(aDir, aDir) > .1) fade = smoothstep(-.05, .55, dot(normalize(mat3(modelViewMatrix) * mat3(uBody) * aDir), e));
    mv.xyz += e * aSize.z; mv.xy += q * aSize.x * (.55 + .45 * fade);
  } else { // 光锥：绕着轴向镜头转的梯形
    vec4 a = modelViewMatrix * uBody * vec4(p, 1.); vec3 e = aDir; if (aK.y > 6.5) { float w = uT * 7.; e = vec3(aDir.x * cos(w), aDir.y, aDir.x * sin(w)); } vec3 d = normalize(mat3(modelViewMatrix) * mat3(uBody) * e); float v = uv.y; vec3 c = a.xyz + d * v * aSize.y, side = normalize(cross(d, -c)); mv = vec4(c + side * q.x * mix(aSize.x, aSize.z, v), 1.);
    fade = (1. - uLow) * (1. - .75 * smoothstep(.75, .98, abs(dot(d, normalize(c))))); vR = v;
  }
  vC = color * ch * fade; if (aK.x < .5) vC = vec3(ch * fade * color.r);
  #ifdef USE_FOG
  vFog = length(mv.xyz);
  #endif
  gl_Position = projectionMatrix * mv; if (ch * fade < .002) gl_Position = vec4(2., 2., 2., 1.);
}`;
const FRAG = /* glsl */`
uniform float uT, uNight, uCh[8]; varying vec2 vQ; varying vec3 vC; varying float vK, vR; varying vec4 vS;
#ifdef USE_FOG
varying float vFog; uniform float fogDensity, fogNear, fogFar;
#endif
void main(){
  vec4 o = vec4(0.); float r = length(vQ);
  if (vK < .5) { vec2 h = vS.xy, d = abs(vQ) * h - (h - vS.z) + vS.z * .35; float s = length(max(d, 0.)) + min(max(d.x, d.y), 0.); float a = 1. - smoothstep(-vS.z * .9, vS.z * .62, s); o = vec4(vec3(.012, .006, .010) * a * vC.r, a * vC.r); }
  else if (vK < 1.5) { float w = 1. - smoothstep(.1, 1., r); o.rgb = vC * (.25 + .75 * uNight) * w * w * (.35 + .65 * exp(-r * r * 5.)); }
  else if (vK < 2.5) { // 警灯转起来：红蓝两束对着转，灯下留一团散光
    float a = atan(vQ.x, vQ.y), w = 1. - smoothstep(.12, 1., r); w *= w; float t = uT * 7.; vec2 L = vec2(cos(a - t), cos(a - t + 3.1416)); L = pow(max(L, 0.), vec2(9.)) * smoothstep(.04, .3, r);
    o.rgb = (vec3(1., .07, .03) * (L.x * 1.5 + uCh[3] * .55 * exp(-r * r * 3.)) + vec3(.04, .2, 1.) * (L.y * 1.7 + uCh[4] * .6 * exp(-r * r * 3.))) * w * vC.r * uNight * .55; o.rgb /= 1. + max(o.r, o.b); }
  else if (vK < 3.5) { float w = max(0., 1. - r); o.rgb = vC * (exp(-r * r * 26.) * 1.1 + .16 * w * w * w * (1. + .9 / (.12 + r * 3.)) + .22 * exp(-abs(vQ.y) * 34.) * w * w); }
  else { float x = vQ.x, a = exp(-x * x * 3.4) * (1. - x * x), l = 1. - vR; o.rgb = vC * a * l * l * smoothstep(0., .06, vR); }
  #ifdef USE_FOG
    #ifdef FOG_EXP2
    float fx = vFog * fogDensity; o *= exp(-fx * sqrt(fx));
    #else
    o *= 1. - smoothstep(fogNear, fogFar, vFog);
    #endif
  #endif
  gl_FragColor = o;
}`;

/** 搭贴片清单，build() 得到网格。所有坐标都在车的局部空间，y = 0 是地面 */
export class LightKit {
  constructor() { this.p = []; this.d = []; this.s = []; this.k = []; this.c = []; this.uv = []; this.i = []; }
  _q(kind, ch, x, y, z, dir, size, color, k = 1) {
    const b = this.p.length / 3, c = color === null ? { r: k, g: k, b: k } : _c.set(color).multiplyScalar(k);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { this.p.push(x, y, z); this.d.push(...dir); this.s.push(...size); this.k.push(kind, CH[ch]); this.c.push(c.r, c.g, c.b); this.uv.push(u, v); }
    kind < 2.5 ? this.i.push(b, b + 2, b + 1, b, b + 3, b + 2) : this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); return this;
  }
  /** 车底接触阴影：w × l 的圆角矩形，soft 为虚边宽 */
  shadow(w, l, { x = 0, z = 0, a = 0.6, soft = 0.5, yaw = 0 } = {}) { return this._q(K.shadow, 'on', x, 0.014, z, [0, yaw, 0], [w / 2 + soft * 0.7, l / 2 + soft * 0.7, soft], null, a); }
  /** 地面光斑，半径 rx × rz。车底灯贴在地上，不往镜头提，否则低机位能看见光斑穿过轮胎。 */
  pool(x, z, rx, rz, color, k, ch, yaw = 0, flat = false) { return this._q(K.pool, ch, x, flat ? 0.014 : 0.03, z, [+flat, yaw, 0], [rx, rz, 0], color, k); }
  /** 警灯在地上转的红蓝扫光 */
  sweep(z, r, k = 1) { return this._q(K.sweep, 'siren', 0, 0.034, z, [0, 0, 0], [r, r, 0], null, k); }
  /** 灯上的光晕。dir 灯朝向（全向灯给 null），near 朝镜头挪多少，免得被灯罩切掉 */
  halo(x, y, z, r, color, k, ch, dir = null, near = 0.12) { return this._q(K.halo, ch, x, y, z, dir || [0, 0, 0], [r, 0, near], color, k); }
  /** 光锥：从 (x,y,z) 沿 dir 照出 len 米，宽 w0 → w1（半宽） */
  beam(x, y, z, dir, len, w0, w1, color, k, ch = 'beam') { return this._q(K.beam, ch, x, y, z, dir, [w0, len, w1], color, k); }
  /** @returns 网格，userData.u 为各路灯的强度。body：灯跟着哪个悬挂节点晃 */
  build(body = null, mat = null) {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('aDir', F(this.d, 3)); g.setAttribute('aSize', F(this.s, 3)); g.setAttribute('aK', F(this.k, 2)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('uv', F(this.uv, 2)); g.setIndex(this.i);
    const ch = mat ? mat.uniforms.uCh.value.fill(0) : new Float32Array(8); ch[0] = 1;
    if (mat) { const u = mat.uniforms; u.uT.value = u.uGround.value = 0; u.uBody.value = body ? body.matrix : new THREE.Matrix4(); }
    const m = mat || new THREE.ShaderMaterial({
      uniforms: { uCh: { value: ch }, uT: { value: 0 }, uLow: { value: 0 }, uNight: { value: 0.4 }, uGround: { value: 0 }, uBody: { value: body ? body.matrix : new THREE.Matrix4() }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, fogNear: { value: 1 }, fogFar: { value: 1e4 } },
      vertexShader: VERT, fragmentShader: FRAG, vertexColors: true, fog: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; o.name = 'carlights'; o.userData.u = m.uniforms; o.userData.ch = ch;
    // 天色由场景说了算：scene.userData.night 0~1，决定大灯多亮、要不要光锥；userData.head / beam 可以单独压低或指定；scene.userData.blobs 为真表示场景另有接触阴影，这里就不画了
    o.onBeforeRender = (r, scene) => { const n = scene.userData.night ?? 0.25, d = o.userData; m.uniforms.uLow.value = r.shadowMap.enabled ? 0 : 1; ch[CH.head] = (d.head ?? 1) * (0.4 + 0.6 * n); if (scene.userData.blobs) ch[CH.on] = 0; ch[CH.beam] = d.beam ?? (n > 0.3 ? n : 0) * (d.head ?? 1); m.uniforms.uNight.value = 0.24 + 0.76 * n; m.uniformsNeedUpdate = true; };
    return o;
  }
}
const _c = new THREE.Color();

// ---------------------------------------------------------------- 氮气喷焰
const FV = /* glsl */`
attribute vec3 aL; uniform float uK, uT; varying vec3 vN, vE; varying vec3 vL; varying float vA;
#ifdef USE_FOG
varying float vFog;
#endif
void main(){ vL = aL; float t = aL.x, w = sin(uT * 47. + t * 9. + aL.z * 5.) * .5 + sin(uT * 83. + t * 17.) * .5; vec3 p = position; p.z *= (.35 + .65 * uK) * (1. + .1 * sin(uT * 61. + aL.z * 3.)); p.xy += (vec2(sin(uT * 39. + t * 6.), cos(uT * 51. + t * 7.)) * .05 + w * .02) * t * t; vec4 m = modelViewMatrix * vec4(p, 1.); vN = normalize(normalMatrix * normal); vE = -normalize(m.xyz); vA = p.z; 
#ifdef USE_FOG
 vFog = length(m.xyz);
#endif
 gl_Position = projectionMatrix * m; }`;
const FF = /* glsl */`
uniform float uK, uT; varying vec3 vN, vE; varying vec3 vL; varying float vA;
void main(){
  float f = abs(dot(normalize(vN + 1e-5), vE)), t = clamp(vL.x, 0., 1.); vec3 c; float a;
  if (vL.y < .5) { a = pow(f, 1.6) * pow(1. - t, 1.5) * .85; c = mix(vec3(.05, .32, 1.5), vec3(.12, .10, .9), t); a *= .75 + .25 * sin(vA * 26. + uT * 90.); }       // 外焰：深蓝
  else if (vL.y < 1.5) { a = pow(f, 1.3) * pow(1. - t, 1.1); c = mix(vec3(.35, 1.5, 2.1), vec3(.05, .5, 1.7), smoothstep(.1, .8, t)) * 1.35; }                               // 中焰：青蓝
  else { float d = .5 + .5 * cos(t * 25. - .4); a = pow(f, .9) * (1. - t * t) * mix(1., .32 + d * d * 1.25, smoothstep(.05, .22, t)); c = mix(vec3(4.4, 4.8, 5.), vec3(1.5, 3.2, 4.8), t); } // 内芯：白热，带一节节马赫环
  gl_FragColor = vec4(c * a * smoothstep(0., .25, uK), 0.);
}`;
/** 每个喷口三层车削面。jets: [[x, y, z, 粗细]…]，朝 −Z 喷 */
export function nitroFlame(jets, mat = null) {
  const P = [], N = [], L = [], I = [], SEG = 14, prof = [ // [沿程, 半径]
    [[0, 0.09], [0.05, 0.135], [0.16, 0.185], [0.34, 0.18], [0.58, 0.12], [0.82, 0.05], [1, 0.004]], [[0, 0.075], [0.06, 0.105], [0.2, 0.12], [0.45, 0.09], [0.75, 0.036], [1, 0.003]], [[0, 0.05], [0.08, 0.066], [0.2, 0.052], [0.32, 0.06], [0.45, 0.04], [0.6, 0.044], [0.75, 0.024], [1, 0.002]]], len = [2.1, 1.65, 1.15];
  jets.forEach(([x, y, z, s = 1], ji) => prof.forEach((R, l) => {
    const b = P.length / 3, n = R.length;
    for (let i = 0; i < n; i++) { const a = R[Math.max(0, i - 1)], c = R[Math.min(n - 1, i + 1)], dz = (c[0] - a[0]) * len[l], dr = c[1] - a[1], q = Math.hypot(dz, dr) || 1; for (let j = 0; j <= SEG; j++) { const w = (j / SEG) * Math.PI * 2, cx = Math.cos(w), cy = Math.sin(w); P.push(x + cx * R[i][1] * s, y + cy * R[i][1] * s, z - R[i][0] * len[l]); N.push((cx * dz) / q, (cy * dz) / q, dr / q); L.push(R[i][0], l, ji + l * 2.1); } }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < SEG; j++) { const a = b + i * (SEG + 1) + j, c = a + SEG + 1; I.push(a, a + 1, c, a + 1, c + 1, c); }
  }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(L, 3)); g.setIndex(I);
  if (mat) mat.uniforms.uK.value = mat.uniforms.uT.value = 0;
  const m = mat || new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uT: { value: 0 } }, vertexShader: FV, fragmentShader: FF, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), o = new THREE.Mesh(g, m);
  o.frustumCulled = false; o.renderOrder = 6; o.visible = false; o.name = 'nitro'; o.userData.u = m.uniforms; return o;
}
