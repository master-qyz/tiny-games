// 水冠与水柱：一张从水面抛出的薄水膜。每一圈顶点是同一时刻离开水面的水，各走各的抛物线，
// 所以膜的形状、下坠与变薄都是真实弹道给出的；膜越薄洞越多，尖端先碎。大小只由初速度决定，巨物的水冠自然又高又慢。
import * as THREE from 'three';
import { LAYER, type Quality } from '../shared';
import { FXU, GLSL_LIGHT, GLSL_SOFT, fxMaterial, rnd, type C3 } from './core';

export interface Sheet { x: number; y: number; z: number; t0?: number; /** 起始半径 */ r: number; /** 向外、向上初速 */ vr: number; vy: number; /** 喷发持续 */ T: number; life?: number; drift?: [number, number]; col?: C3; /** 含气量 0 清透 1 全白 */ white?: number; a?: number; g?: number; /** 冠齿起伏 */ jag?: number; drag?: number; /** 开口：0 整圈，否则只张开这么大角度，朝 drift */ arc?: number; glow?: number; rep?: number }
const F = 24;
const VERT = /* glsl */ `
precision highp float;
in vec4 a0; in vec4 a1; in vec4 a2; in vec4 a3; in vec4 a4; in vec4 a5; uniform float uNow; uniform vec3 uGlowSea;
out vec4 vC; out vec4 vM; out vec2 vU; out vec4 vFog; out vec3 vN; out vec3 vV; out float vV2; out vec3 vL;
${GLSL_LIGHT}
float t, k; vec4 g_;
float lobe(float th) { float s = a2.x; return 0.5 + 0.26 * sin(th * 2.0 + s) + 0.2 * sin(th * 3.0 + s * 2.3) + 0.08 * sin(th * 5.0 + s * 3.7); }
vec3 P(float u, float v, out float age, out float full) {
  float arc = a5.x > 0.0 ? a5.x : 6.2831853, th = a5.x > 0.0 ? atan(a2.w, a2.z) + (u - 0.5) * arc : u * arc; vec2 d = vec2(cos(th), sin(th)); float n = lobe(th), edge = a5.x > 0.0 ? sin(3.14159 * u) : 1.0;
  float s = v * a1.w, tau = max(t - s, 0.0), fall = pow(max(1.0 - v, 0.0), 0.75), vy = a1.z * fall * mix(1.0 - a4.y, 1.0 + a4.y * 0.35, n) * mix(0.45, 1.0, edge), vr = a1.y * (0.3 + 0.7 * fall) * (0.75 + 0.5 * lobe(th * 1.0 + 2.1));
  float e = exp(-k * tau), f = (1.0 - e) / k; float y = vy * f - a4.x * (tau - f) / k, R = a1.x * (1.0 + 0.25 * v) + vr * f; full = 2.0 * vy / a4.x; age = tau / max(full, 0.05);
  R += a1.x * 0.16 * sin(th * 7.0 + s * 9.0 + a2.x) * min(tau * 3.0, 1.0) * fall; vec2 dr = a5.x > 0.0 ? vec2(0.0) : a2.zw; return vec3(a0.x + d.x * R + dr.x * f * (0.4 + 0.6 * fall), a0.y + max(y, -0.35 - a1.x * 0.2), a0.z + d.y * R + dr.y * f * (0.4 + 0.6 * fall));
}
void main() {
  t = uNow - a0.w; k = max(a4.w, 1e-3); vU = vec2(position.x, position.y);
  if (t < 0.0 || t > a2.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float ag, fu, x1, x2; vec3 p = P(position.x, position.y, ag, fu), pu = P(position.x + 0.008, position.y, x1, x2), pv = P(position.x, min(position.y + 0.04, 1.0) , x1, x2) - P(position.x, min(position.y + 0.04, 1.0) - 0.04, x1, x2);
  vN = normalize(cross(pu - p, pv + vec3(0.0, 1e-4, 0.0))); vV = normalize(p - uCam); vV2 = position.y;
  vL = fxLight(p, 1.4); vC = vec4(a3.rgb, a4.z * smoothstep(0.0, 0.03 + 0.02 * a1.w, t) * (1.0 - smoothstep(0.7, 1.0, t / a2.y))); vM = vec4(ag, a3.w, a5.y, a5.z); vFog = fxFog(p); vU.y = position.y * a1.w; vU.x += a2.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp float; precision mediump sampler2DArray;
in vec4 vC; in vec4 vM; in vec2 vU; in vec4 vFog; in vec3 vN; in vec3 vV; in float vV2; in vec3 vL; uniform sampler2DArray uAtlas; uniform vec3 uSunDir, uSunCol, uSkyAmb, uGndAmb, uScatter, uGlowSea;
void main() {
  float rep = vM.w, V = vV2; vec4 s = texture(uAtlas, vec3(vU.x * rep, vU.y * 0.55 + vU.x * 0.35, 6.0)), h = texture(uAtlas, vec3(vU.x * rep * 2.0 + 0.31, vU.y * 1.1 + 0.2, 6.0));
  float age = vM.x, thick = 0.6 * s.r + 0.22 * h.r + 0.34 * h.b - 0.08; // 膜厚：丝状起伏 + 气泡孔
  // 水膜先拉成竖丝，不到顶就按泡孔碎成一块块。泡孔的纹理坐标按水冠展开后的真实比例铺，竖向不拉长，才不会留下笔直的玻璃条
  vec2 iso = vec2(vU.x * rep, V * 0.62); vec4 bl = texture(uAtlas, vec3(iso * 0.8 + 0.13, 5.0)), ho = texture(uAtlas, vec3(iso * 1.3 + vec2(0.4, 0.7), 6.0)); float brk = smoothstep(0.08, 0.42, age + (1.0 - V) * 0.16); thick = mix(thick, 0.05 + 0.62 * ho.b * (0.35 + 0.65 * ho.a) + 0.3 * bl.b + 0.14 * s.r, brk);
  float tip = pow(max(1.0 - V, 0.0), 3.0); // 最先离水的边缘只剩水指
  float er = smoothstep(0.02, 0.7, age) * 0.84 + tip * 0.5 + 0.04; float m = smoothstep(er - 0.04, er + 0.08, thick); if (m * vC.a < 0.01) discard;
  float rimw = 1.0 - smoothstep(er + 0.02, er + 0.24, thick); // 将破处起白
  float w = clamp(vM.y + brk * 0.35 + rimw * 0.6 + smoothstep(0.6, 0.95, s.r) * 0.35 + age * 0.5 - 0.2, 0.0, 1.0);
  vec3 n = normalize(vN + 0.55 * vec3(s.g - 0.5, h.g - 0.5, s.a - 0.5)); if (dot(n, vV) > 0.0) n = -n;
  float fr = 0.03 + 0.97 * pow(1.0 - max(dot(n, -vV), 0.0), 5.0); vec3 rf = reflect(vV, n); vec3 sky = mix(uGndAmb * 0.7, uSkyAmb * 1.25, smoothstep(-0.2, 0.6, rf.y)); float sp = pow(max(dot(rf, uSunDir), 0.0), 60.0);
  vec3 film = (uScatter * 2.4 + 0.05) * vL * (0.7 + 0.8 * s.g) + sky * fr; vec3 wh = vC.rgb * vL * (0.62 + 0.45 * s.g) * (0.8 + 0.3 * dot(n, uSunDir));
  vec3 c = mix(film, wh, w) + uSunCol * sp * 0.9 + uGlowSea * (rimw * 0.8 + 0.12) + vC.rgb * vM.z * (0.3 + rimw); float a = m * vC.a * mix(0.5 + 0.5 * fr, 0.96, w);
  gl_FragColor = vec4((c * vFog.w + vFog.rgb) * a, a);
}`;
export class Sheets {
  private list: { end: number; d: Float32Array }[] = []; mesh: THREE.Mesh; private geo: THREE.InstancedBufferGeometry; private buf: THREE.InstancedInterleavedBuffer;
  constructor(scene: THREE.Object3D, readonly cap: number, q: Quality) {
    const nu = q.level === 'low' ? 26 : q.level === 'mid' ? 40 : 56, nv = q.level === 'low' ? 6 : q.level === 'mid' ? 9 : 12, pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(i / nu, j / nv, 0); if (i < nu && j < nv) { const a = j * (nu + 1) + i; idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } }
    this.geo = new THREE.InstancedBufferGeometry(); this.geo.setIndex(idx); this.geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * F), F); this.buf.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 6; i++) this.geo.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, fxMaterial(false, false, VERT, FRAG)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 48; this.mesh.layers.set(LAYER.FX); this.mesh.visible = false; scene.add(this.mesh); void FXU; void GLSL_SOFT;
  }
  add(o: Sheet, now: number) {
    if (this.list.length >= this.cap) this.list.shift(); const g = o.g ?? 9.8, life = o.life ?? (2.3 * o.vy) / g + o.T, c = o.col ?? [0.92, 0.95, 0.97], dr = o.drift ?? [0, 0], t0 = now + (o.t0 ?? 0);
    this.list.push({ end: t0 + life, d: new Float32Array([o.x, o.y, o.z, t0, o.r, o.vr, o.vy, o.T, rnd() * 6.28, life, dr[0], dr[1], c[0], c[1], c[2], o.white ?? 0.3, g, o.jag ?? 0.5, o.a ?? 1, o.drag ?? 0.15, o.arc ?? 0, o.glow ?? 0, o.rep ?? 3, 0]) });
  }
  update(now: number) { let n = 0; for (const e of this.list) { if (now > e.end) continue; (this.buf.array as Float32Array).set(e.d, n * F); this.list[n++] = e; } this.list.length = n; this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * F); this.buf.needsUpdate = true; } }
  clear() { this.list.length = 0; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
