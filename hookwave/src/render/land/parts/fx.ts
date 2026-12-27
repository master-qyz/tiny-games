// 部件自带的轻特效：炊烟与水雾、灯晕、花瓣与萤光、灯塔光束、缆绳。全部无灯光、顶点着色器里算动画，放 FX 层。
import * as THREE from 'three';
import type { IslandDef } from '../../../core/types';
import { Rng } from '../../../core/rng';
import { GLSL_ATMOS, LAYER, U } from '../../shared';
import type { Lib } from './mat';
import type { C3, Geo, Lamp, V3 } from './geo';

const uni = (keys: (keyof typeof U)[]) => Object.fromEntries(keys.map((k) => [k, U[k]])) as Record<string, { value: unknown }>;
const BASE = uni(['uTime', 'uRes', 'uCam', 'uSunDir', 'uSunCol', 'uSkyAmb', 'uGndAmb', 'uFogCol', 'uFogSun', 'uFogDen', 'uFogHeight', 'uNight', 'uWind', 'uFlash']);
const fxMat = (o: THREE.ShaderMaterialParameters) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...o, uniforms: { ...BASE, ...(o.uniforms ?? {}) } });
const quads = (n: number, at: Record<string, [Float32Array, number]>, c: V3, r: number) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const k in at) g.setAttribute(k, new THREE.InstancedBufferAttribute(at[k]![0], at[k]![1])); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...c), r); return g; };
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0) => { const o = new THREE.Mesh(g, m); o.layers.set(LAYER.FX); o.renderOrder = order; return o; };
export interface Fx { object: THREE.Object3D; dispose(): void }
const fogK = 'float fogK(vec3 wp) { float l = distance(uCam, wp); return exp(-l * uFogDen * exp(-max(min(wp.y, uCam.y), 0.0) / uFogHeight)); }';

/** 炊烟 / 水雾。src：位置、尺度、颜色；rise 上升米数，spread 横向散开 */
export function smoke(lib: Lib, src: { p: V3; s: number; c?: C3; rise?: number; spread?: number; a?: number; rate?: number }[], per = 9): Fx | null {
  if (!src.length) return null; per = Math.max(4, Math.round(per * Math.min(1, lib.q.fx + 0.25))); const n = src.length * per, a = new Float32Array(n * 4), b = new Float32Array(n * 4), d = new Float32Array(n * 4), R = new Rng(5); let i = 0; const c: V3 = src[0]!.p; let rr = 0;
  for (const s of src) { rr = Math.max(rr, Math.hypot(s.p[0] - c[0], s.p[1] - c[1], s.p[2] - c[2]) + 60 * s.s); for (let k = 0; k < per; k++, i++) { a.set([s.p[0], s.p[1], s.p[2], s.s], i * 4); b.set([(k + R.next() * 0.5) / per, R.next(), s.rise ?? 9, s.spread ?? 0], i * 4); d.set([...(s.c ?? [0.42, 0.43, 0.46]), s.a ?? 0.5], i * 4); d[i * 4 + 3]! *= 1; b[i * 4 + 1] = Math.floor(R.next() * 99) + (s.rate ?? 0.07); } }
  const m = fxMat({ uniforms: { uTiles: { value: lib.tiles } }, vertexShader: /* glsl */ `attribute vec4 iA, iB, iC; uniform vec3 uCam; uniform float uTime; uniform vec2 uWind; varying vec2 q; varying vec3 vW; varying vec4 vC; varying float vL, vS;
    void main(){ float rt = fract(iB.y), sd = floor(iB.y); float l = fract(uTime * rt + iB.x); vL = l; vS = sd; float w = min(length(uWind), 18.0); vec2 wd = uWind / max(length(uWind), 0.1);
    vec3 o = iA.xyz + vec3(0.0, iB.z * iA.w * (1.0 - pow(1.0 - l, 1.6)), 0.0); o.xz += wd * w * l * l * 1.3 * iA.w + vec2(sin(sd + l * 5.0), cos(sd * 1.7 + l * 4.0)) * 0.5 * l * iA.w + vec2(sin(sd * 3.1), cos(sd * 2.3)) * iB.w * (0.35 + l * 0.65);
    float s = iA.w * (0.35 + 2.3 * l + iB.w * 0.35); float a = sd + l * 1.2; vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy; q = p; vec4 mv = viewMatrix * modelMatrix * vec4(o, 1.0); mv.xy += p * s; vW = (modelMatrix * vec4(o, 1.0)).xyz; vC = iC; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform highp sampler2DArray uTiles; uniform float uTime, uNight; uniform vec3 uSunCol, uSkyAmb; varying vec2 q; varying vec3 vW; varying vec4 vC; varying float vL, vS; ${GLSL_ATMOS}
    void main(){ float r = length(q); if (r > 1.0) discard; float n = texture(uTiles, vec3(q * 0.22 + vS * 0.37 + vec2(0.0, vL * 0.1), 0.0)).g; float a = (1.0 - smoothstep(0.1, 1.0, r + (0.5 - n) * 1.3)) * smoothstep(0.0, 0.08, vL) * pow(1.0 - vL, 1.4) * vC.a; float lt = 0.55 + 0.45 * clamp(q.y * 0.7 + dot(uSunDir.xz, q.xx) * 0.3 + 0.3, 0.0, 1.0);
    gl_FragColor = vec4(atmos(vC.rgb * (uSunCol * 0.26 * lt + uSkyAmb * 0.9), vW), a); }` });
  const o = mesh(quads(n, { iA: [a, 4], iB: [b, 4], iC: [d, 4] }, c, rr), m, 3); return { object: o, dispose() { o.geometry.dispose(); m.dispose(); } };
}
export interface Puff { p: V3; s: number; c?: C3; /** 上升米数 */ rise?: number; /** 横向散开 */ spread?: number; a?: number; rate?: number }
/** 烟囱烟、蒸汽、瀑布水雾：只借一张二维噪声，不必建整套地貌贴图 */
export function puffs(noise: THREE.Texture, fxq: number, src: Puff[], per = 9): Fx | null {
  if (!src.length) return null; per = Math.max(4, Math.round(per * Math.min(1, fxq + 0.25))); const n = src.length * per, a = new Float32Array(n * 4), b = new Float32Array(n * 4), d = new Float32Array(n * 4), R = new Rng(5); let i = 0, rr = 0; const c: V3 = src[0]!.p;
  for (const s of src) { rr = Math.max(rr, Math.hypot(s.p[0] - c[0], s.p[1] - c[1], s.p[2] - c[2]) + 60 * s.s); for (let k = 0; k < per; k++, i++) { a.set([s.p[0], s.p[1], s.p[2], s.s], i * 4); b.set([(k + R.next() * 0.5) / per, Math.floor(R.next() * 50) + (s.rate ?? 0.11) * R.range(0.85, 1.15), s.rise ?? 9, s.spread ?? 0], i * 4); d.set([...(s.c ?? ([0.5, 0.5, 0.54] as C3)), s.a ?? 0.42], i * 4); } }
  const m = fxMat({ uniforms: { uNs: { value: noise } }, vertexShader: /* glsl */ `attribute vec4 iA, iB, iC; uniform vec3 uCam; uniform float uTime; uniform vec2 uWind; varying vec2 q; varying vec3 vW; varying vec4 vC; varying float vL, vS;
    void main(){ float rt = fract(iB.y), sd = floor(iB.y); float l = fract(uTime * rt + iB.x); vL = l; vS = sd; float w = min(length(uWind), 18.0); vec2 wd = uWind / max(length(uWind), 0.1);
    vec3 o = iA.xyz + vec3(0.0, iB.z * iA.w * (1.0 - pow(1.0 - l, 1.6)), 0.0); o.xz += wd * w * l * l * 1.3 * iA.w + vec2(sin(sd + l * 5.0), cos(sd * 1.7 + l * 4.0)) * 0.5 * l * iA.w + vec2(sin(sd * 3.1), cos(sd * 2.3)) * iB.w * (0.35 + l * 0.65);
    float s = iA.w * (0.35 + 2.3 * l + iB.w * 0.35); float a = sd + l * 1.2; vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy; q = p; vec4 mv = viewMatrix * modelMatrix * vec4(o, 1.0); mv.xy += p * s; vW = (modelMatrix * vec4(o, 1.0)).xyz; vC = iC; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform sampler2D uNs; uniform float uTime, uNight; uniform vec3 uSunCol, uSkyAmb; varying vec2 q; varying vec3 vW; varying vec4 vC; varying float vL, vS; ${GLSL_ATMOS}
    void main(){ float r = length(q); if (r > 1.0) discard; float n = texture2D(uNs, q * 0.24 + vS * 0.37 + vec2(0.0, vL * 0.1)).r; float a = (1.0 - smoothstep(0.1, 1.0, r + (0.5 - n) * 1.3)) * smoothstep(0.0, 0.08, vL) * pow(1.0 - vL, 1.4) * vC.a; float lt = 0.55 + 0.45 * clamp(q.y * 0.7 + dot(uSunDir.xz, q.xx) * 0.3 + 0.3, 0.0, 1.0);
    gl_FragColor = vec4(atmos(vC.rgb * (uSunCol * 0.26 * lt + uSkyAmb * 0.9), vW), a); }` });
  const o = mesh(quads(n, { iA: [a, 4], iB: [b, 4], iC: [d, 4] }, c, rr), m, 3); return { object: o, dispose() { o.geometry.dispose(); m.dispose(); } };
}
/** 灯晕：夜里每盏灯一团光，远看就是一串灯火。屏幕上不小于 1.5 像素 */
export function halos(ls: Lamp[]): Fx | null {
  const l = ls.filter((x) => x.halo > 0), n = l.length; if (!n) return null; const a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = l[0]!.p; let r = 5; l.forEach((x, i) => { a.set([...x.p, x.halo], i * 4); b.set([...x.c, i * 1.7], i * 4); r = Math.max(r, Math.hypot(x.p[0] - c[0], x.p[1] - c[1], x.p[2] - c[2]) + 5); });
  const m = fxMat({ blending: THREE.AdditiveBlending, vertexShader: /* glsl */ `attribute vec4 iA, iB; uniform vec2 uRes; uniform float uTime, uNight; uniform vec3 uCam; varying vec2 q; varying vec3 vC; uniform float uFogDen, uFogHeight; ${fogK}
    void main(){ q = position.xy; vec4 w = modelMatrix * vec4(iA.xyz, 1.0); vec4 mv = viewMatrix * w; mv.xyz += normalize(-mv.xyz) * 0.35; float px = -mv.z / (projectionMatrix[1][1] * uRes.y * 0.5), s = iA.w * 1.5, k = max(s, px * 2.5); mv.xy += q * k; float fk = 0.88 + 0.12 * sin(uTime * 7.0 + iB.w * 5.0) * sin(uTime * 3.1 + iB.w); vC = iB.rgb * uNight * fk * fogK(w.xyz) * pow(s / k, 1.2); gl_Position = uNight < 0.01 ? vec4(2.0) : projectionMatrix * mv; }`,
    fragmentShader: 'varying vec2 q; varying vec3 vC; void main(){ float d = dot(q, q); if (d > 1.0) discard; float g = pow(1.0 - d, 3.0) * 0.16 + exp(-d * 60.0) * 1.1; gl_FragColor = vec4(vC * g, 1.0); }' });
  const o = mesh(quads(n, { iA: [a, 4], iB: [b, 4] }, c, r), m, 5); return { object: o, dispose() { o.geometry.dispose(); m.dispose(); } };
}
/** 花瓣或流萤，绕岛飘动。每片的轨迹是时间的解析函数 */
export function drift(def: IslandDef, H: (x: number, z: number) => number, o: { n: number; kind: 'petal' | 'firefly'; color: C3; seed: number }): Fx {
  const R = new Rng(o.seed + 91), a: number[] = [], b: number[] = []; let n = 0; for (let t = 0; t < o.n * 5 && n < o.n; t++) { const g = R.range(0, 6.283), q = Math.sqrt(R.next()) * def.r * 1.05, x = Math.cos(g) * q, z = Math.sin(g) * q, h = H(x, z); if (h < 0.5) continue; a.push(x, h + (o.kind === 'petal' ? R.range(2, 13) : R.range(0.4, 4.2)), z, R.next() * 99); b.push(R.range(0.7, 1.4), R.range(0.6, 1.4), R.next(), 0); n++; }
  const pet = o.kind === 'petal';
  const m = fxMat({ blending: pet ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Vector3(...o.color) } }, vertexShader: /* glsl */ `attribute vec4 iA, iB; uniform float uTime, uNight; uniform vec2 uWind, uRes; varying vec2 q; varying float vA, vB; varying vec3 vW;
    void main(){ q = position.xy; float t = uTime + iA.w * 7.0; vec2 wd = uWind / max(length(uWind), 0.1); float w = min(length(uWind), 12.0); vec3 p = iA.xyz;
    ${pet ? `float l = fract(t * 0.05 * iB.y); p.y += 4.0 - l * 13.0; p.xz += wd * (l - 0.5) * (9.0 + w * 3.0) + vec2(sin(t * 0.9 + iA.w), cos(t * 0.7 + iA.w * 2.0)) * 0.9; vA = smoothstep(0.0, 0.1, l) * (1.0 - smoothstep(0.9, 1.0, l)); float a = t * 2.1, c = t * 1.3 + iA.w; vec3 x = vec3(cos(a), sin(a) * 0.7, sin(a)), y = normalize(cross(x, vec3(sin(c), 0.4, cos(c)))); vec4 wp = modelMatrix * vec4(p, 1.0); vB = 0.6 + 0.4 * abs(y.y); vW = wp.xyz; float s = 0.085 * iB.x; vec4 mv = viewMatrix * wp; float px = -mv.z / (projectionMatrix[1][1] * uRes.y * 0.5); float k = max(s, px * 0.9); vA *= s / k; gl_Position = projectionMatrix * viewMatrix * vec4(wp.xyz + (normalize(x) * q.x + y * q.y * 0.7) * k, 1.0);`
      : `p += vec3(sin(t * 0.31 * iB.x + iA.w), sin(t * 0.43 * iB.y + iA.w * 2.0) * 0.4, cos(t * 0.27 * iB.y + iA.w * 3.0)) * 2.4; vA = pow(0.5 + 0.5 * sin(t * (0.8 + iB.z)), 2.0) * uNight; vB = iB.z; vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz; vec4 mv = viewMatrix * wp; float px = -mv.z / (projectionMatrix[1][1] * uRes.y * 0.5), s = 0.16 * iB.x, k = max(s, px * 1.6); vA *= s / k; mv.xy += q * k; gl_Position = projectionMatrix * mv;`} }`,
    fragmentShader: /* glsl */ `uniform vec3 uC, uSunCol, uSkyAmb; varying vec2 q; varying float vA, vB; varying vec3 vW; ${GLSL_ATMOS}
    void main(){ float d = dot(q, q); if (d > 1.0) discard; ${pet ? 'gl_FragColor = vec4(atmos(uC * vB * (uSunCol * 0.3 + uSkyAmb), vW), vA);' : 'vec3 c = mix(uC, vec3(0.45, 0.7, 1.0), step(0.66, vB)); gl_FragColor = vec4(c * (pow(1.0 - d, 2.0) * 0.35 + exp(-d * 16.0) * 1.6) * vA, 1.0);'} }` });
  const g = mesh(quads(n, { iA: [new Float32Array(a), 4], iB: [new Float32Array(b), 4] }, [0, def.h * 0.4, 0], def.r * 1.3), m, 4); return { object: g, dispose() { g.geometry.dispose(); m.dispose(); } };
}
/** 灯塔光束：两道对开的锥形体积光，边缘按视线柔化。kind=lamp 时不旋转，为垂下的光锥 */
export function beam(o: { p: V3; len: number; r0: number; r1: number; color: C3; speed?: number; down?: boolean; amt?: number }): Fx {
  const n = 28, S = 10, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []; const arms = o.down ? 1 : 2;
  for (let a = 0; a < arms; a++) { const i0 = pos.length / 3, sg = a ? -1 : 1; for (let j = 0; j <= S; j++) { const v = (j / S) ** 1.6, r = o.r0 + (o.r1 - o.r0) * v; for (let i = 0; i <= n; i++) { const t = (i / n) * 6.28318, c = Math.cos(t), s = Math.sin(t); if (o.down) { pos.push(c * r, -v * o.len, s * r); nor.push(c, 0, s); } else { pos.push(sg * v * o.len, c * r, s * r); nor.push(0, c, s); } uv.push(i / n, v); } } for (let j = 0; j < S; j++) for (let i = 0; i < n; i++) { const q = i0 + j * (n + 1) + i; idx.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), o.len);
  const m = fxMat({ blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Vector3(...o.color).multiplyScalar(o.amt ?? 1) }, uSp: { value: o.speed ?? 0 } }, vertexShader: 'uniform float uTime, uSp; varying vec3 vN, vW; varying vec2 vU; void main(){ float a = uTime * uSp, c = cos(a), s = sin(a); mat3 r = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); vec4 w = modelMatrix * vec4(r * position, 1.0); vN = r * normal; vW = w.xyz; vU = uv; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uC, uCam; uniform float uTime, uNight, uFogDen, uFogHeight; varying vec3 vN, vW; varying vec2 vU; ${fogK} void main(){ vec3 d = vW - uCam; float l = length(d), e = abs(dot(normalize(vN), d / l)); float a = pow(e, 1.8) * pow(1.0 - vU.y, 1.7) * smoothstep(0.0, 0.02, vU.y) * (1.0 - exp(-l * 0.08)); a *= 0.85 + 0.15 * sin(vW.x * 0.11 + uTime * 0.4) * sin(vW.z * 0.09); gl_FragColor = vec4(uC * a * uNight * fogK(vW), 1.0); }` });
  const b = mesh(g, m, 6); b.position.set(...o.p); return { object: b, dispose() { g.dispose(); m.dispose(); } };
}
/** 缆绳、桅索：朝相机的细带，半宽不小于 0.75 像素，不足部分折成透明度 */
export function lines(seg: Geo['ropes'], org: V3): Fx | null {
  const n = seg.length; if (!n) return null; const p = new Float32Array(n * 12), q = new Float32Array(n * 12), s = new Float32Array(n * 8), c = new Float32Array(n * 12), idx = new Uint32Array(n * 6); let r = 1;
  seg.forEach((e, i) => { for (let k = 0; k < 4; k++) { const a = k < 2 ? e.a : e.b, b = k < 2 ? e.b : e.a; for (let j = 0; j < 3; j++) { p[i * 12 + k * 3 + j] = a[j]! - org[j]!; q[i * 12 + k * 3 + j] = b[j]! - org[j]!; c[i * 12 + k * 3 + j] = e.c[j]!; } s[i * 8 + k * 2] = (k % 2 ? 1 : -1) * (k < 2 ? 1 : -1); s[i * 8 + k * 2 + 1] = e.w; } r = Math.max(r, Math.hypot(e.a[0] - org[0], e.a[1] - org[1], e.a[2] - org[2]) + 2); idx.set([0, 1, 3, 0, 3, 2].map((v) => v + i * 4), i * 6); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(q, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2)); g.setAttribute('aK', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r);
  const m = fxMat({ side: THREE.DoubleSide, vertexShader: 'attribute vec3 aQ, aK; attribute vec2 aS; uniform vec2 uRes; varying vec3 vW, vK; varying float vA; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vec4 a = projectionMatrix * viewMatrix * w, b = projectionMatrix * viewMatrix * modelMatrix * vec4(aQ, 1.0); vec2 d = (b.xy / max(b.w, 0.05) - a.xy / max(a.w, 0.05)) * uRes; d = normalize(d + 1e-5); float hp = aS.y * 0.5 * projectionMatrix[1][1] * uRes.y * 0.5 / max(a.w, 0.05), h = max(hp, 0.75); vA = hp / h; a.xy += vec2(-d.y, d.x) * aS.x * h * 2.0 / uRes * a.w; vW = w.xyz; vK = aK; gl_Position = a; }',
    fragmentShader: `uniform vec3 uSunCol, uSkyAmb; varying vec3 vW, vK; varying float vA; ${GLSL_ATMOS} void main(){ gl_FragColor = vec4(atmos(vK * (uSunCol * 0.2 + uSkyAmb * 0.8), vW), min(vA, 1.0)); }` });
  const o = mesh(g, m, 1); return { object: o, dispose() { g.dispose(); m.dispose(); } };
}
