// 开发页用的黄昏 / 正午 / 夜的假天空与带屏幕反射的平面水，只为看船；配色跟着 ART §3 的 sunny 走，正式画面由天空与海洋模块负责。
import * as THREE from 'three';
import type { Engine } from '../src/render/engine';
import { GLSL_ATMOS, LAYER, U } from '../src/render/shared';

const SKY = `vec3 sky(vec3 r, vec3 s, vec3 A, vec3 B, vec3 C, vec3 SC, float disc){ float h = max(r.y, 0.0); vec3 c = mix(A, B, pow(smoothstep(0.0, 0.34, h), 0.7)); c = mix(c, C, smoothstep(0.12, 0.85, h)); float k = max(dot(r, s), 0.0);
  float n = sin(r.x * 9.0 + r.y * 31.0 + 1.3 * sin(r.z * 7.0)) * sin(r.z * 11.0 - r.y * 47.0) ; float cl = smoothstep(0.1, 0.9, n * 0.5 + 0.5 - abs(h - 0.16) * 3.0) * 0.55; c = mix(c, SC * 0.36 + B * 0.3, cl * 0.6); c += SC * (pow(k, 5.0) * 0.16 + pow(k, 60.0) * 0.35 + pow(k, 1800.0) * 14.0 * disc); return c; }`;
export interface Mood { sun: THREE.Vector3; col: number[]; amb: number[]; gnd: number[]; A: number[]; B: number[]; C: number[]; fog: number[]; fsun: number[]; den: number; night: number; scatter: number[]; stars?: number }
const n = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
export const MOODS: Record<string, Mood> = {
  dusk: { sun: n(-0.72, 0.17, -0.5), col: [2.7, 1.42, 0.66], amb: [0.27, 0.28, 0.4], gnd: [0.16, 0.13, 0.13], A: [1.15, 0.36, 0.2], B: [0.78, 0.3, 0.52], C: [0.16, 0.14, 0.52], fog: [0.85, 0.42, 0.42], fsun: [1.3, 0.6, 0.35], den: 0.00035, night: 0.12, scatter: [0.02, 0.07, 0.17] },
  noon: { sun: n(0.45, 0.75, 0.35), col: [3, 2.85, 2.5], amb: [0.34, 0.47, 0.66], gnd: [0.3, 0.33, 0.35], A: [0.62, 0.88, 1], B: [0.2, 0.55, 1], C: [0.02, 0.24, 0.85], fog: [0.62, 0.86, 0.98], fsun: [1, 0.95, 0.85], den: 0.0002, night: 0, scatter: [0.01, 0.2, 0.26] },
  night: { sun: n(0.5, 0.5, -0.6), col: [0.1, 0.13, 0.19], amb: [0.018, 0.028, 0.055], gnd: [0.01, 0.014, 0.022], A: [0.045, 0.045, 0.17], B: [0.02, 0.025, 0.11], C: [0.008, 0.01, 0.05], fog: [0.03, 0.035, 0.12], fsun: [0.05, 0.07, 0.1], den: 0.0008, night: 1, scatter: [0.002, 0.012, 0.035] },
};
export function boatSea(engine: Engine, mood: Mood) {
  const S = { s: { value: mood.sun }, A: { value: new THREE.Vector3(...mood.A) }, B: { value: new THREE.Vector3(...mood.B) }, C: { value: new THREE.Vector3(...mood.C) }, SC: { value: new THREE.Vector3(...mood.col) }, disc: { value: 1 } };
  const decl = 'uniform vec3 s, A, B, C, SC; uniform float disc;', dome = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: S, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 d; ${decl} ${SKY} void main(){ gl_FragColor = vec4(sky(normalize(d), s, A, B, C, SC, disc), 1.0); }` })); dome.frustumCulled = false; engine.scene.add(dome); engine.addPre(-10, () => { dome.position.copy(engine.camera.position); });
  const s2 = new THREE.Scene(), d2 = new THREE.Mesh(dome.geometry, dome.material); s2.add(d2); S.disc.value = 0; const pm = new THREE.PMREMGenerator(engine.renderer); engine.scene.environment = pm.fromScene(s2, 0, 1, 20000).texture; pm.dispose(); S.disc.value = 1;
  U.uSunDir.value.copy(mood.sun); U.uSunCol.value.set(...(mood.col as [number, number, number])); U.uSkyAmb.value.set(...(mood.amb as [number, number, number])); U.uGndAmb.value.set(...(mood.gnd as [number, number, number])); U.uFogCol.value.set(...(mood.fog as [number, number, number])); U.uFogSun.value.set(...(mood.fsun as [number, number, number])); U.uFogDen.value = mood.den; U.uNight.value = mood.night;
  const w = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...(U as unknown as Record<string, THREE.IUniform>), ...S, sct: { value: new THREE.Vector3(...mood.scatter) } }, vertexShader: 'varying vec3 vWp; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vWp; ${decl} ${GLSL_ATMOS} ${SKY} uniform float uTime, uNear, uFar; uniform vec2 uRes; uniform sampler2D uSceneCol, uSceneDepth; uniform mat4 uProj, uInvProj, uView; uniform vec3 uAbsorb, sct;
    vec2 wv(vec2 p, vec2 d, float k, float a, float w){ float q = dot(p, d) * k + uTime * w; return d * cos(q + 0.7 * sin(q * 0.5)) * a; }
    float lin(vec2 uv){ float z = texture2D(uSceneDepth, uv).r * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    void main(){ vec3 V = normalize(vWp - uCam); float dist = length(vWp - uCam); vec2 g = vec2(0.0), p = vWp.xz; float fa = 1.0 / (1.0 + dist * 0.03);
      g += wv(p, vec2(0.86, 0.5), 0.55, 0.05, 1.3) + wv(p, vec2(-0.4, 0.91), 0.9, 0.045, 1.9) + wv(p, vec2(0.2, -0.98), 2.1, 0.05, 2.6) * fa + wv(p, vec2(-0.93, -0.36), 3.7, 0.05, 3.4) * fa + wv(p, vec2(0.66, -0.75), 7.3, 0.045, 5.0) * fa + wv(p, vec2(0.3, 0.95), 12.1, 0.035, 6.6) * fa * fa;
      vec3 N = normalize(vec3(-g.x, 1.0, -g.y)); float nv = max(dot(N, -V), 0.02), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0); vec3 R = reflect(V, N); R.y = abs(R.y);
      vec2 uv = gl_FragCoord.xy / uRes; vec3 rc = sky(R, s, A, B, C, SC, 0.18); float hit = 0.0; vec3 P = vWp; float st = max(0.25, dist * 0.03);
      for (int i = 0; i < 30; i++) { P += R * st; st *= 1.12; vec4 c = uProj * uView * vec4(P, 1.0); vec2 q = c.xy / c.w * 0.5 + 0.5; if (q.x < 0.0 || q.x > 1.0 || q.y > 1.0 || q.y < 0.0) break; float d = lin(q); if (c.w > d && c.w - d < st * 2.2 + 0.4) { hit = 1.0; rc = mix(rc, texture2D(uSceneCol, q).rgb, smoothstep(0.0, 0.1, min(q.x, min(1.0 - q.x, 1.0 - q.y)))); break; } }
      float zw = 1.0 / gl_FragCoord.w; vec2 ruv = uv + N.xz * 0.06; float zd = lin(ruv); if (zd < zw) { ruv = uv; zd = lin(uv); } float th = max(zd - zw, 0.0) * dist / zw; vec3 tr = exp(-uAbsorb * th * 1.6), sc = sct * (SC * (0.25 + 0.5 * max(s.y, 0.0)) + 0.6 * C); vec3 rf = texture2D(uSceneCol, ruv).rgb * tr + sc * (1.0 - tr);
      gl_FragColor = vec4(atmos(mix(rf, rc, F), vWp), 1.0); }` })); w.layers.set(LAYER.WATER); w.frustumCulled = false; engine.scene.add(w);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x04080a })); bed.position.y = -30; engine.scene.add(bed); return { water: w, dome };
}
