// 带状特效：闪电、光束、弦波、风丝、藤蔓、锁链、拖尾。每条至多 17 个控制点，曲线求值、生长与抖动都在顶点着色器里。
import * as THREE from 'three';
import { LAYER, type Quality } from '../shared';
import { DataTex, GLSL_LIGHT, GLSL_POP, GLSL_SOFT, fxMaterial, rnd, type C3 } from './core';

export const RP = 17, RT = 7 + RP;
export class R {
  /** 控制点 xyzw，w 为该点宽度倍率 */ pts: number[] = []; t0 = 0; life = 0.5;
  /** 折线（闪电、棱） */ sharp = false; w = 0.1; /** 0 等宽 1 两头尖 2 头粗尾细 3 毛笔 */ prof = 1;
  /** -1 光丝（核心 + 辉光），-2 受光圆索，否则取图集层 */ tex = -1; rep = 1; scroll = 0;
  c: C3 = [1, 1, 1]; /** 核心色 */ core: C3 = [0, 0, 0]; a = 1; glow = 1; occl = 0;
  /** 生长用时；tail>0 时尾巴过这么久开始追上来 */ grow = 0; tail = 0;
  /** 横向位移：1 驻波 2 折线抖动 3 摆动 4 行波 5 螺旋 */ mode = 0; amp = 0; waves = 3; speed = 10;
  fin = 0.02; fout = 0.6; ero = 0; /** 0 朝相机 1 平铺水面 2 竖立 */ ori = 0; phase = 0;
}
const BASE = new R();
const VERT = /* glsl */ `
precision highp float; precision highp int;
in float aId; uniform highp sampler2D uData; uniform float uNow; uniform int uPer; uniform vec2 uRes;
out vec4 vC; out vec3 vK; out vec4 vM; out vec4 vFog; out vec4 vU; out vec3 vHi;
${GLSL_LIGHT}
ivec2 B; float N; bool sharp; float U0; vec4 M; float Tm; float Sd;
vec4 pt(int i) { return texelFetch(uData, B + ivec2(7 + clamp(i, 0, int(N) - 1), 0), 0); }
float h(float n) { return fract(sin(n * 127.1 + Sd * 311.7) * 43758.5453); }
vec4 curve(float u) {
  float f = clamp(u, 0.0, 1.0) * (N - 1.0); int i = int(min(floor(f), N - 2.0)); float t = f - float(i); vec4 b = pt(i), c = pt(i + 1), r;
  if (sharp) r = mix(b, c, t); else { vec4 a = i == 0 ? 2.0 * b - c : pt(i - 1), d = i + 2 >= int(N) ? 2.0 * c - b : pt(i + 2); r = 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t); }
  return r;
}
void main() {
  int id = int(aId + 0.5); B = ivec2((id % uPer) * ${RT}, id / uPer);
  vec4 a0 = texelFetch(uData, B, 0), a1 = texelFetch(uData, B + ivec2(1, 0), 0), a2 = texelFetch(uData, B + ivec2(2, 0), 0), a3 = texelFetch(uData, B + ivec2(3, 0), 0), a4 = texelFetch(uData, B + ivec2(4, 0), 0), a5 = texelFetch(uData, B + ivec2(5, 0), 0), a6 = texelFetch(uData, B + ivec2(6, 0), 0);
  float t = uNow - a0.x, x = t / a0.y; N = a0.z; sharp = a0.w > 0.5; Tm = t; Sd = a6.w; M = a5;
  if (t < 0.0 || x > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float hd = a4.x > 0.0 ? 1.0 - pow(1.0 - clamp(t / a4.x, 0.0, 1.0), 1.6) : 1.0, tl = a4.y > 0.0 ? clamp((t - a4.y) / max(a4.x, 0.05), 0.0, 1.0) : 0.0; tl = tl * tl * (3.0 - 2.0 * tl);
  float s = position.x, u = mix(tl, hd, s), side = position.y;
  vec4 P = curve(u), Pa = curve(u - 0.012), Pb = curve(u + 0.012); vec3 p = P.xyz, tg = Pb.xyz - Pa.xyz; tg /= max(length(tg), 1e-5); vec3 vd = p - uCam; float dist = max(length(vd), 0.05); vd /= dist;
  float ori = a6.z; vec3 nrm = ori < 0.5 ? cross(tg, vd) : ori < 1.5 ? vec3(-tg.z, 0.0, tg.x) : vec3(0.0, 1.0, 0.0); nrm /= max(length(nrm), 1e-4);
  float env = sin(3.14159 * clamp(u, 0.0, 1.0)), off = 0.0, md = M.x;
  if (md > 0.5) {
    if (md < 1.5) off = M.y * sin(3.14159 * M.z * u) * cos(t * M.w) * exp(-x * 2.0);
    else if (md < 2.5) { float q = floor(t * M.w), k = u * M.z, i = floor(k); off = M.y * mix(h(i + q * 17.0) - 0.5, h(i + 1.0 + q * 17.0) - 0.5, fract(k)) * 2.0 * min(env * 3.0, 1.0); }
    else if (md < 3.5) off = M.y * u * sin(u * M.z + t * M.w + Sd);
    else if (md < 4.5) off = M.y * env * sin(u * M.z * 6.2832 - t * M.w + Sd);
    if (md < 4.5) p += nrm * off; else { vec3 e1 = normalize(cross(tg, abs(tg.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), e2 = cross(tg, e1); float a = u * M.z * 6.2832 - t * M.w+ a6.y; p += (e1 * cos(a) + e2 * sin(a)) * M.y * min(env * 2.0, 1.0); }
  }
  float pf = a1.y, w = a1.x * max(P.w, 0.0); if (pf > 2.5) w *= smoothstep(0.0, 0.12, s) * (0.75 + 0.25 * sin(s * 5.0)); else if (pf > 1.5) w *= pow(s, 0.8) * (1.0 - smoothstep(0.92, 1.0, s) * 0.7); else if (pf > 0.5) w *= pow(max(sin(3.14159 * s), 0.0), 0.6);
  float px = w * projectionMatrix[1][1] * uRes.y * 0.5 / dist, al = a2.w, mn = a1.z < 0.0 ? 2.2 : 0.75; if (px < mn && w > 0.0) { al *= max(px / mn, 0.12); w *= mn / max(px, 0.02); }
  float fin = floor(a3.w) * 0.001, fout = fract(a3.w), er = a4.z > 0.0 ? smoothstep(fout, 1.0, x) * a4.z : 0.0; al *= smoothstep(-0.001, max(fin, 1e-3), x) * (a4.z > 0.0 ? 1.0 : 1.0 - smoothstep(fout, 1.0, x));
  vec3 wp = p + nrm * side * w; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  float gl = a6.x; vFog = fxFog(p); vec3 cp = fxComp(p); vC = vec4(a2.rgb * mix(fxLight(p, 1.0), vec3(uGain), gl) * cp, al); vK = a3.rgb * cp * (a1.z < -1.5 ? 1.0 : uGain); vM = vec4(mod(a1.w, 1000.0) * 0.001, er, gl, a1.z); vHi = uSunCol * 0.6 * (1.0 - gl) * vFog.w * clamp(max(a2.r, max(a2.g, a2.b)) * 1.4 - 0.25, 0.0, 1.0);
  vU = vec4(a1.z >= 0.0 && a4.w > 0.0 ? u * a4.w - t * floor(a1.w * 0.001) * 0.01 : s, side, -(viewMatrix * vec4(wp, 1.0)).z, max(w, 0.05));
}`;
const FRAG = /* glsl */ `
precision highp float; precision mediump sampler2DArray;
in vec4 vC; in vec3 vK; in vec4 vM; in vec4 vFog; in vec4 vU; in vec3 vHi; uniform sampler2DArray uAtlas;
${GLSL_SOFT}
${GLSL_POP}
void main() {
  float a; vec3 c;
  if (vM.w > -1.5 && vM.w < -0.5) { float v = abs(vU.y), co = exp(-v * v * 42.0), hl = max(exp(-v * v * 5.5) - 0.006, 0.0); a = vC.a; c = vC.rgb * hl * 0.55 + vK * co; float oc = vM.x * max(hl, co); if (vM.y > 0.0) a *= smoothstep(vM.y * 1.1 - 0.1, vM.y * 1.1, fract(sin(floor(vU.x * 60.0) * 91.7) * 437.5)); a *= fxSoft(vU.z, vU.w); if (a < 0.003) discard; gl_FragColor = vec4((c * vFog.w + vFog.rgb * oc) * a, a * oc); return; }
  if (vM.w < -1.5) { float v = vU.y, q = sqrt(max(1.0 - v * v, 0.0)); a = vC.a * (1.0 - smoothstep(0.82, 1.0, abs(v))); if (a < 0.004) discard; c = vC.rgb * (0.35 + 0.8 * q + 0.25 * v) + vHi * vK * exp(-pow((v + 0.4) * 5.0, 2.0)); a *= fxSoft(vU.z, vU.w); gl_FragColor = vec4((c * vFog.w + vFog.rgb * vM.x) * a, a * vM.x); return; }
  vec4 s = texture(uAtlas, vM.w < 5.5 || vM.w > 6.5 ? vec3(vU.x, vU.y * 0.5 + 0.5, vM.w) : vec3(vU.y * 0.25 + 0.5, vU.x, vM.w)); float ed = vM.w > 5.5 && vM.w < 6.5 ? 1.0 - smoothstep(0.55, 1.0, abs(vU.y) + 0.5 * (0.5 - s.r)) : 1.0;
  a = s.r * vC.a * ed; if (vM.y > 0.0) a *= smoothstep(vM.y * 1.12 - 0.12, vM.y * 1.12, s.b); if (a < 0.004) discard; a *= fxSoft(vU.z, vU.w);
  c = vC.rgb * mix(0.5 + 0.62 * s.g, 0.75 + 0.8 * s.g, vM.z) + vK * s.a * exp(-vU.y * vU.y * 3.0) + vHi * s.a; if (popL(vM.w)) c = popCol(s, vC.rgb);
  gl_FragColor = vec4((c * vFog.w + vFog.rgb * vM.x) * a, a * vM.x);
}`;
export class Ribbons {
  private d: DataTex; private free: number[] = []; private list: { i: number; under: boolean; end: number; keep: boolean }[] = [];
  meshes: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; ids: THREE.InstancedBufferAttribute }[] = [];
  get count() { return this.list.length; }
  constructor(scene: THREE.Object3D, readonly cap: number, q: Quality) {
    this.d = new DataTex(RT, cap); for (let i = cap - 1; i >= 0; i--) this.free.push(i);
    const seg = q.level === 'low' ? 16 : q.level === 'mid' ? 32 : 48, pos = new Float32Array((seg + 1) * 6), idx: number[] = []; // 段数是控制点段数的倍数，折线拐角才不会被抹平
    for (let i = 0; i <= seg; i++) { pos.set([i / seg, -1, 0, i / seg, 1, 0], i * 6); if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    for (const under of [false, true]) {
      const geo = new THREE.InstancedBufferGeometry(); geo.setIndex(idx); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const ids = new THREE.InstancedBufferAttribute(new Uint16Array(cap), 1); ids.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aId', ids); geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, fxMaterial(under, q.level !== 'low', VERT, FRAG, { uData: { value: this.d.tex }, uPer: { value: this.d.perRow } }));
      mesh.frustumCulled = false; mesh.renderOrder = under ? 59 : 49; mesh.layers.set(under ? LAYER.WORLD : LAYER.FX); mesh.visible = false; scene.add(mesh); this.meshes.push({ mesh, geo, ids });
    }
  }
  setSoft(on: boolean) { const m = this.meshes[0]!.mesh.material as THREE.ShaderMaterial; if (on) m.defines.SOFT = 1; else delete m.defines.SOFT; m.needsUpdate = true; }
  /** keep：句柄自己管理寿命（拖尾、连线），返回槽位供改写 */
  add(r: R, now: number, under: boolean, keep = false): number {
    const i = this.free.pop(); if (i === undefined) return -1;
    this.write(i, r, now); this.list.push({ i, under, end: now + r.t0 + r.life, keep }); return i;
  }
  write(i: number, r: R, now: number) {
    const o = this.d.off(i), a = this.d.data, n = Math.min(RP, r.pts.length / 4);
    a[o] = now + r.t0; a[o + 1] = r.life; a[o + 2] = n; a[o + 3] = r.sharp ? 1 : 0;
    a[o + 4] = r.w; a[o + 5] = r.prof; a[o + 6] = r.tex; a[o + 7] = Math.min(999, Math.round(r.occl * 999)) + 1000 * Math.round(r.scroll * 100);
    a[o + 8] = r.c[0]; a[o + 9] = r.c[1]; a[o + 10] = r.c[2]; a[o + 11] = r.a; a[o + 12] = r.core[0]; a[o + 13] = r.core[1]; a[o + 14] = r.core[2]; a[o + 15] = Math.floor(r.fin * 1000) + Math.min(r.fout, 0.99);
    a[o + 16] = r.grow; a[o + 17] = r.tail; a[o + 18] = r.ero; a[o + 19] = r.tex >= 0 ? r.rep : 0; a[o + 20] = r.mode; a[o + 21] = r.amp; a[o + 22] = r.waves; a[o + 23] = r.speed;
    a[o + 24] = r.glow; a[o + 25] = r.phase; a[o + 26] = r.ori; a[o + 27] = rnd() * 7; this.points(i, r.pts);
  }
  points(i: number, pts: number[]) { const o = this.d.off(i) + 28, n = Math.min(RP * 4, pts.length); for (let k = 0; k < n; k++) this.d.data[o + k] = pts[k]!; this.d.data[o - 26] = n / 4; this.d.touch(i); }
  set(i: number, alpha: number, width?: number) { const o = this.d.off(i); this.d.data[o + 11] = alpha; if (width !== undefined) this.d.data[o + 4] = width; this.d.touch(i); }
  drop(i: number) { const k = this.list.findIndex((e) => e.i === i); if (k >= 0) { this.list.splice(k, 1); this.free.push(i); } }
  update(now: number) {
    let n = 0; const c = [0, 0];
    for (const e of this.list) { if (!e.keep && now > e.end) { this.free.push(e.i); continue; } this.list[n++] = e; const k = e.under ? 1 : 0; this.meshes[k]!.ids.array[c[k]!++] = e.i; }
    this.list.length = n; this.meshes.forEach((m, k) => { const v = c[k]!; m.geo.instanceCount = v; m.mesh.visible = v > 0; if (v) { m.ids.clearUpdateRanges(); m.ids.addUpdateRange(0, v); m.ids.needsUpdate = true; } }); this.d.flush();
  }
  clear() { for (const e of this.list) if (!e.keep) this.free.push(e.i); this.list = this.list.filter((e) => e.keep); }
  dispose() { for (const m of this.meshes) { m.mesh.removeFromParent(); m.geo.dispose(); (m.mesh.material as THREE.Material).dispose(); } this.d.tex.dispose(); }
}
export const resetR = (r: R) => { Object.assign(r, BASE); r.pts = []; return r; };
