// 天空：进场时（黑幕还盖着）把云、星、霞光一次烤进一张贴图（昂贵的计算只做一次），之后每帧只是贴图采样 + 一枚日月。
// 贴图是 8 位 RGBA：颜色开方后除以 2 存（可到 4 倍亮），加半级抖动，看不出色带，显存只有半精度浮点的一半。
import * as THREE from 'three';
import { onRebake } from '../core/rebake.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { cachedGeo } from './kit.js';
import { makeRng } from '../core/util.js';
import { timeOf } from './times.js';

// 贴图坐标：u 沿方位角（正前方更密），v 沿仰角（近地平线更密）
const MAP = /* glsl */`
  const float YMAX = 1.;
  vec2 skyUV(vec3 v){ float t = atan(v.x, v.z) / 3.14159265, s = abs(t), a = .5; float q = s; for (int i = 0; i < 3; i++) q -= (a * q + (1. - a) * q * q * q - s) / (a + 3. * (1. - a) * q * q); return vec2(.5 + .5 * sign(t) * q, sqrt(clamp(v.y, 0., 1.))); }
  vec3 skyDir(vec2 u){ float t = u.x * 2. - 1., az = (.5 * t + .5 * t * t * t) * 3.14159265, y = u.y * u.y, r = sqrt(max(0., 1. - y * y)); return vec3(sin(az) * r, y, cos(az) * r); }`;
/** 空气的颜色：背光侧与向光侧两种，按视线与太阳的夹角过渡。雾（escape/atmos.js）和天空的地平线用同一个式子，接缝处才不露馅 */
export const AIR = /* glsl */`
  vec3 airColor(vec3 v, vec3 away, vec4 sun, vec4 lit){ float m = clamp(dot(v, sun.xyz) * .5 + .5, 0., 1.); return mix(away, lit.rgb, pow(m, sun.w)); }`;

let noise = null;
/** 256² 噪声：G 通道是 R 错开 37,17 的副本，一次采样就能取到相邻两层，拼出三维噪声 */
function noiseTex() {
  if (noise) return noise; const n = 256, r = makeRng(97), D = new Uint8Array(n * n * 4), at = (x, y) => (((y % n) + n) % n) * n + (((x % n) + n) % n), V = new Uint8Array(n * n).map(() => r() * 256);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = at(x, y) * 4; D[o] = V[at(x, y)]; D[o + 1] = V[at(x - 37, y - 17)]; D[o + 2] = V[at(x + 91, y + 53)]; D[o + 3] = 255; }
  noise = new THREE.DataTexture(D, n, n); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.minFilter = noise.magFilter = THREE.LinearFilter; noise.needsUpdate = true; return noise;
}
const BAKE = /* glsl */`
  varying vec2 vUv; uniform sampler2D tN; uniform vec3 top, mid, bot, away, lit1, shade, discC, sunD; uniform vec4 sun, lit, cov; uniform float night, wet, discR, steps; uniform vec2 band;
  ${MAP}${AIR}
  float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); vec2 u = i.xy + vec2(37., 17.) * i.z + f.xy; vec2 g = texture2D(tN, (u + .5) / 256.).yx; return mix(g.x, g.y, f.z); }
  float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + vec3(3.1, 7.7, 1.3); a *= .5; } return s; }
  // 积云密度：底平顶鼓。h 0~1 为云层内的高度
  float hole; // 太阳四周云更薄，光才露得出来
  float dens(vec3 p, float h){ float b = fbm(vec3(p.x, p.y * 1.4, p.z) + vec3(0., .35 * fbm(p * .7 + 9.), 0.)); float big = n3(p * .42 + 4.); float c = mix(1.02, .28, cov.x) - (big - .5) * .95 + hole; return clamp((b * 1.25 - c * .62 - h * h * .22 - .03 / (h + .1)) * mix(13., 7., wet), 0., 1.); }
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    vec3 v = skyDir(vUv); float y = v.y;
    vec3 air = airColor(v, away, sun, lit);
    // 底色：地平线 → 中天 → 天顶；向光一侧更亮更暖
    float m = clamp(dot(v, sunD) * .5 + .5, 0., 1.), s = acos(clamp(dot(v, sunD), -1., 1.));
    vec3 c = mix(mix(bot, away, (1. - pow(m, 1.6)) * .55), mid, smoothstep(.03, .3, y)); c = mix(c, top, smoothstep(band.x, band.y, pow(y, .82)) * (1. - .45 * pow(m, 5.)));
    c += lit.rgb * (1. - wet) * (.42 * exp(-s * 3.) + .5 * exp(-s * 9.)) * mix(1., .35, night); 
    // 星空与银河：只在高处，越亮的越少
    if (night > .5) for (int k = 0; k < 2; k++) {
      float sc = k == 0 ? 46. : 90.; vec2 g = vec2(atan(v.x, v.z) * sc * .7 * sqrt(max(.08, 1. - y * y)), y * sc), gi = floor(g), gf = fract(g) - .5; float r = h2(gi + float(k) * 17.);
      float d = length(gf - .6 * (vec2(h2(gi + 3.), h2(gi + 9.)) - .5)); c += step(k == 0 ? .93 : .86, r) * smoothstep(k == 0 ? .11 : .13, .015, d) * smoothstep(.1, .5, y) * mix(vec3(1., .86, .66), vec3(.7, .9, 1.), h2(gi + 5.)) * (k == 0 ? 1.7 * r * r : .5);
    }
    float T = 1.;
    // 高空丝云：横向拉长的薄纱
    { vec2 q = v.xz / (y + .14); vec3 w = vec3(q.x * .9 + q.y * .25, q.y * .42 - q.x * .1, 3.); w += .8 * (fbm(w * .8) - .5); float f = fbm(vec3(w.x * 1.1, w.y * 4.2, 1.)); f = smoothstep(.5, .82, f) * smoothstep(.05, .22, y) * smoothstep(1., .5, y) * cov.y; vec3 cc = mix(lit1, lit.rgb * 1.25, pow(m, 5.)); c = mix(c, cc * (.8 + .5 * pow(m, 4.)), f * .7); T *= 1. - f * .5; }
    // 积云层：在一层薄板里步进，每步再朝太阳探两下算明暗
    if (y > .015 && cov.x > 0.) {
      float t0 = 1. / (y + .07), t1 = (1. + mix(.42, .7, wet)) / (y + .07); vec3 col = vec3(0.); float tr = 1., j = h2(gl_FragCoord.xy);
      hole = .34 * smoothstep(.55, .1, s) * (1. - wet); vec3 L = normalize(sunD + vec3(0., .18, 0.)); float dt = (t1 - t0) / steps;
      for (float i = 0.; i < steps; i++) { if (tr < .03) break;
        float t = t0 + (i + j) * dt, h = (i + j) / steps; vec3 p = vec3(v.x * t, h * .42, v.z * t) * 1.55 + vec3(3., 0., 11.); float d = dens(p, h); if (d < .01) continue;
        float o = dens(p + L * .11, h + .1) + dens(p + L * .3, h + .26) * 1.3, beam = exp(-o * 1.5), rim = pow(m, 7.) * (1. - d * .55);
        vec3 k = mix(shade * mix(.72, 1.08, h), lit1, clamp(beam * (.3 + .8 * h) + rim * .55, 0., 1.)); k += lit.rgb * rim * beam * 1.25 * (1. - wet);
        float a = 1. - exp(-d * dt * 7.); col += k * a * tr; tr *= 1. - a; }
      float vis = smoothstep(.03, .13, y); c = mix(c, c * tr + mix(air * (1. - tr), col, smoothstep(.02, .26, y)), vis); T *= mix(1., tr, vis);
    }
    c = mix(air, c, smoothstep(.0, mix(.12, .2, wet), y));
    gl_FragColor = vec4(sqrt(clamp(c, 0., 4.)) * .5 + (h2(gl_FragCoord.xy + 7.) - .5) / 255., T);
  }`;

const mats = new Map(); let live = null; // 同一时刻只留一张烤好的天空，显存不堆积
/** 穹顶材质；贴图在第一次渲染时烤好 */
function skyMat(T) {
  let m = mats.get(T.id); if (m) return m;
  const C = (c) => ({ value: new THREE.Color(c) }), D = new THREE.Vector3(...T.discDir);
  m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { t: { value: null }, sunD: { value: D }, sunR: { value: T.disc[1] }, sunC: { value: new THREE.Color(T.disc[0]).multiplyScalar(T.disc[4]) }, away: C(T.fog[0]), sun: { value: new THREE.Vector4(D.x, D.y, D.z, T.fog[2]) }, lit: { value: new THREE.Vector4(...new THREE.Color(T.fog[1]).toArray(), 1) }, night: { value: T.night ? 1 : 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D t; uniform vec3 sunD, sunC, away; uniform vec4 sun, lit; uniform float sunR, night; ${MAP}${AIR}
      void main(){ vec3 v = normalize(d); vec4 k = textureLod(t, skyUV(v), 0.); vec3 c = v.y < 0. ? airColor(v, away, sun, lit) : k.rgb * k.rgb * 4.;
        if (sunR > 0.) { float s = acos(clamp(dot(v, sunD), -1., 1.)), e = fwidth(s) * 1.2, a = 1. - smoothstep(sunR - e, sunR + e, s); vec3 o = sunC;
          if (night > .5) { vec3 x = normalize(cross(vec3(0., 1., 0.), sunD)), y = cross(sunD, x); vec2 q = vec2(dot(v, x), dot(v, y)) / sunR; float cr = smoothstep(.34, .2, length(q - vec2(.3, .28))) + smoothstep(.24, .12, length(q + vec2(.34, .1))) + smoothstep(.2, .08, length(q - vec2(-.1, -.5))) + smoothstep(.15, .06, length(q - vec2(-.35, .5))); o *= (1. - .22 * min(1., cr)) * (1. - .25 * dot(q, q)); }
          else o *= mix(.72, 1., smoothstep(1., .3, s / sunR)); // 临边昏暗
          c = mix(c, o, a * smoothstep(.12, .85, k.a) * smoothstep(-.005, .05, v.y)); }
        gl_FragColor = vec4(c, 1.); }`,
  });
  m.userData.shared = true; m.userData.T = T; mats.set(T.id, m); return m;
}
let quad = null;
function bake(r, m, w) {
  const T = m.userData.T, C = (c) => ({ value: new THREE.Color(c) }), rt = new THREE.WebGLRenderTarget(w, w / 4, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, generateMipmaps: false });
  const U = { tN: { value: noiseTex() }, top: C(T.top), mid: C(T.mid), bot: C(T.bottom), away: C(T.fog[0]), lit1: C(T.cloud[0]), shade: C(T.cloud[1]), discC: C(T.disc[0]), sunD: { value: new THREE.Vector3(...T.discDir) }, sun: m.uniforms.sun, lit: m.uniforms.lit, cov: { value: new THREE.Vector4(T.cloud[2], T.cloud[3], 0, 0) }, night: { value: T.night ? 1 : 0 }, wet: { value: T.wet ? 1 : 0 }, discR: { value: T.disc[1] }, band: { value: new THREE.Vector2(...(T.band || [0.12, 0.72])) }, steps: { value: w > 2000 ? 14 : 9 } };
  const q = (quad ||= new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: BAKE, uniforms: U }))); for (const n in U) q.material.uniforms[n].value = U[n].value; // 留着重复用，下次烤天空不必重编
  const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(rt); q.render(r); r.setRenderTarget(old); r.autoClear = ac;
  if (live) { live.rt.dispose(); live.m.uniforms.t.value = null; live.m.userData.w = 0; } live = { rt, m, w }; m.uniforms.t.value = rt.texture; m.userData.w = w;
}
onRebake('sky', (r) => { if (live) bake(r, live.m, live.m.userData.w || live.w); });
/** 天空穹顶。每帧 position.copy(camera.position) 跟随相机。tier 决定贴图精度 */
export function skyDome(time = 'dusk', key = '', tier = 2) {
  const m = new THREE.Mesh(cachedGeo('skydome', () => new THREE.SphereGeometry(380, 48, 24)), skyMat(timeOf(time, key))), w = tier > 1 ? 3072 : tier ? 1536 : 1024; m.userData.w = w;
  m.renderOrder = 92; m.frustumCulled = false; m.name = 'sky'; m.onBeforeRender = (r) => bakeSky(r, m); return m;
}
/** 提前烤好（转场黑幕里调用），免得进场第一帧卡一下；已经够精细就什么也不做 */
export function bakeSky(renderer, sky) { if ((sky.material.userData.w || 0) < sky.userData.w) bake(renderer, sky.material, sky.userData.w); }
