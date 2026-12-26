// 海面上的少量实例：沉舟海的漂浮藻团、大风里浪尖被削下来的飞沫。位置都在着色器里绕相机取模，不占 CPU。
import * as THREE from 'three';
import { GLSL_ATMOS, LAYER, U, setLayer, type Quality } from '../shared';
import { SURF_UNIFORMS, surfGlsl } from './surface';
import { Rng } from '../../core/rng';
import type { Uni } from './gpu';

function clumpGeo(): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], c: number[] = [], r = new Rng(31), v = (x: number, y: number, z: number, k: number, N: [number, number, number]) => { p.push(x, y, z); n.push(...N); c.push(k); };
  for (let f = 0; f < 7; f++) { // 一条弯曲的茎，两侧对生锯齿叶，叶腋挂气囊
    let a = (f / 7) * 6.283 + r.range(-0.3, 0.3), x = 0, z = 0, y = r.range(0.0, 0.1); const bend = r.range(-0.5, 0.5), L = r.range(0.75, 1.25);
    for (let s = 0; s < 6; s++) { const st = 0.17 * L, nx = x + Math.cos(a) * st, nz = z + Math.sin(a) * st, ny = 0.13 * Math.sin((s / 6) * 3.1) + y * 0.5 + r.range(-0.02, 0.03), px = -Math.sin(a), pz = Math.cos(a), k = s / 6;
      for (const e of [-1, 1]) { const l = (0.26 - 0.022 * s) * L, q = 0.05 * L, up = r.range(0.02, 0.13), N: [number, number, number] = [px * e * 0.25, 0.95, pz * e * 0.25]; v(x, y, z, k, N); const tx = x + px * e * l + Math.cos(a) * l * 0.55, tz = z + pz * e * l + Math.sin(a) * l * 0.55, mx = (x + tx) / 2, mz = (z + tz) / 2, hx = Math.cos(a) * q, hz = Math.sin(a) * q;
        v(mx + hx, y + up, mz + hz, k + 0.25, N); v(mx - hx, y + up * 0.8, mz - hz, k + 0.25, N); v(mx + hx, y + up, mz + hz, k + 0.25, N); v(tx, y + up * 0.7, tz, k + 0.6, N); v(mx - hx, y + up * 0.8, mz - hz, k + 0.25, N); }
      if (s % 2) { const b = 0.028, bx = x + px * 0.05, bz = z + pz * 0.05, by = y + 0.045, o = [[b, 0, 0], [0, 0, b], [-b, 0, 0], [0, 0, -b]] as const; for (let i = 0; i < 4; i++) { const A = o[i]!, B = o[(i + 1) % 4]!; for (const s2 of [1, -1]) { v(bx + A[0], by, bz + A[2], 2, [A[0] / b, 0.3, A[2] / b]); v(bx, by + b * s2, bz, 2, [0, s2, 0]); v(bx + B[0], by, bz + B[2], 2, [B[0] / b, 0.3, B[2] / b]); } } }
      x = nx; z = nz; y = ny; a += bend * 0.35 + r.range(-0.2, 0.2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(c, 1)); return g;
}
const inst = (g: THREE.BufferGeometry, n: number, seed: number) => { const o = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]!); if (g.index) o.setIndex(g.index); const d = new Float32Array(n * 4), r = new Rng(seed); for (let i = 0; i < d.length; i++) d[i] = r.next(); o.setAttribute('iS', new THREE.InstancedBufferAttribute(d, 4)); o.instanceCount = n; return o; };
const HEAD = (casc: number) => `precision highp float; precision highp int; precision highp sampler2DArray; uniform vec3 uCam; ${surfGlsl(casc)} uniform sampler2D uFoamT; uniform vec4 uWnd, uSea; uniform float uTime; attribute vec4 iS;`;

export class Extras {
  readonly weed: THREE.Mesh; readonly spray: THREE.Mesh;
  constructor(casc: number, q: Quality, own: Uni) {
    const uni: Uni = { ...(U as unknown as Uni), ...(SURF_UNIFORMS as unknown as Uni), ...own };
    this.weed = setLayer(new THREE.Mesh(inst(clumpGeo(), Math.round(100 * q.flora), 3), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: uni,
      vertexShader: `${HEAD(casc)} attribute float aK; varying vec3 vP, vN; varying vec2 vK;
        void main() { const float B = 46.0; vec2 h = iS.xy * B, p = uCam.xz + mod(h - uCam.xz, B) - B * 0.5; vec2 wd = uWnd.xy, k = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x))); float n0 = textureLod(uFoamT, k * vec2(0.0038, 0.017) + 0.13, 0.0).b, n1 = textureLod(uFoamT, k * vec2(0.014, 0.034), 0.0).b, cv = smoothstep(0.42, 0.72, n0 * 0.6 + n1 * 0.4);
          float far = length(p - uCam.xz), s = (0.7 + 1.3 * iS.w * iS.w) * smoothstep(0.3, 0.55, cv + (iS.z - 0.5) * 0.3) * (1.0 - smoothstep(B * 0.36, B * 0.49, far)); float a = iS.z * 40.0; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a)); vec3 q = position * s; q.xz = R * q.xz; vec2 m, sh; float A; vec2 p1 = p + q.xz; vec3 d = surfDisp(p1, 0.0, m, A, sh);
          q.y *= 1.0 + 0.2 * sin(uTime * 1.1 + iS.x * 30.0); vP = vec3(p1.x + d.x, d.y + q.y - 0.015, p1.y + d.z); vN = normal; vN.xz = R * vN.xz; vN = normalize(vN + vec3(-m.x, 0.0, -m.y)); vK = vec2(aK, iS.w); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); if (s < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `precision highp float; ${GLSL_ATMOS} uniform vec3 uSunCol, uSkyAmb; uniform float uClip; varying vec3 vP, vN; varying vec2 vK; void main() { vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; if (distance(uCam, vP) < uClip) discard; float b = step(1.5, vK.x); vec3 c = mix(vec3(0.10, 0.052, 0.01), vec3(0.42, 0.25, 0.045), clamp(vK.x, 0.0, 1.0)) * (0.7 + 0.6 * vK.y); c = mix(c, vec3(0.6, 0.42, 0.12), b);
        float nl = dot(N, uSunDir), tl = pow(max(dot(-V, uSunDir), 0.0), 3.0); vec3 col = c * (uSunCol * (max(nl, 0.0) * 0.318 + max(-nl, 0.0) * 0.14 + tl * 0.18) + uSkyAmb * (0.75 + 0.35 * N.y)) + uSunCol * pow(max(dot(N, normalize(V + uSunDir)), 0.0), 40.0) * (0.03 + 0.12 * b); gl_FragColor = vec4(atmos(col, vP), 1.0); }` })), LAYER.WATER);
    const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    this.spray = setLayer(new THREE.Mesh(inst(quad, Math.round(420 * q.fx), 9), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: uni,
      vertexShader: `${HEAD(casc)} uniform mat4 uInvView; varying vec2 vU; varying vec4 vC; varying vec3 vP; // 只从正在破碎的浪峰上起飞：读第一级联的雅可比与白沫
        void main() { const float B = 190.0; float life = 1.5 + iS.w * 1.6, c = uTime / life + iS.z * 7.0, k = floor(c), t = c - k; vec2 h = fract(iS.xy + k * vec2(0.618, 0.755)) * B, p = uCam.xz + mod(h - uCam.xz, B) - B * 0.5; vec2 m, sh; float A; vec3 d = surfDisp(p, 0.0, m, A, sh); vec4 j = textureLod(uDeriv, vec3(cascUv(p, uCasc[0]), 0.0), 0.0);
          float w = smoothstep(11.0, 25.0, uSea.z), g = smoothstep(0.35, 0.8, j.a) * (1.0 - smoothstep(0.35, 0.75, j.b)) * w * A; float far = length(p - uCam.xz); g *= smoothstep(4.0, 14.0, far) * (1.0 - smoothstep(B * 0.36, B * 0.49, far));
          vec3 v = vec3(uWnd.x, 0.0, uWnd.y) * uSea.z * 0.62, o = vec3(p.x + d.x, d.y + 0.3, p.y + d.z) + v * t * life + vec3(0.0, (2.6 + 2.0 * iS.w) * t * life * (1.0 - t * 0.85), 0.0); float s = mix(0.7, 3.6 + 2.5 * iS.w, sqrt(t)); vec3 rt = normalize(uInvView[0].xyz), up = normalize(uInvView[1].xyz), sv = normalize(v - dot(v, uInvView[2].xyz) * uInvView[2].xyz + rt * 0.01); vec3 su = normalize(cross(uInvView[2].xyz, sv));
          vP = o + (sv * position.x * 1.7 + su * position.y * 0.8) * s; vU = position.xy; vC = vec4(iS.xy, g * (1.0 - t) * min(1.0, t * 7.0) * 0.5, t); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); if (g < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `precision highp float; ${GLSL_ATMOS} uniform sampler2D uFoamT; uniform vec3 uSunCol, uSkyAmb; uniform float uFlash; varying vec2 vU; varying vec4 vC; varying vec3 vP; void main() { float d = dot(vU, vU); if (d > 1.0) discard; float n = texture2D(uFoamT, vU * vec2(0.10, 0.16) + vC.xy).b, f = texture2D(uFoamT, vU * vec2(0.3, 0.5) + vC.yx).g; float a = (1.0 - d) * smoothstep(0.28 + 0.3 * vC.w, 0.75, n + 0.16 * f + (1.0 - d) * 0.18) * vC.z; vec3 V = normalize(uCam - vP); float b = pow(max(dot(-V, uSunDir) * 0.5 + 0.5, 0.0), 4.0);
        gl_FragColor = vec4(atmos(vec3(0.85, 0.9, 0.94) * (uSunCol * (0.16 + 0.35 * b) + uSkyAmb * 1.05 + uFlash * 0.4), vP), a); }` })), LAYER.FX);
    for (const o of [this.weed, this.spray]) { o.frustumCulled = false; o.visible = false; o.matrixAutoUpdate = false; } this.spray.renderOrder = -5;
  }
  dispose() { for (const o of [this.weed, this.spray]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }
}
