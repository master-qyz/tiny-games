// 水面贴花：涟漪、冲击环、均衡器环、音波环、霜花、裂纹、唱片。4×4 的海面高度由 CPU 每帧采样，贴着浪走；也可指定法线作空中圆环。
import * as THREE from 'three';
import { LAYER, type Quality } from '../shared';
import { GLSL_LIGHT, GLSL_POP, GLSL_SOFT, fxMaterial, type C3 } from './core';

export class D {
  x = 0; y = 0; z = 0; t0 = 0; life = 1; /** 半径（米）与曲线：<1 先快后慢 */ r0 = 0.5; r1 = 2; ease = 0.5; /** 环宽（米） */ w0 = 0.2; w1 = 0.3;
  tex = -1; /** 0 平铺图案 1 环带取样 2 冲击环 3 水纹 4 重复平铺（泡沫、霜） 5 环形均衡器（rep 为根数，r 为外缘，w 为条长） 6 音波环（rep 为段数） */ map = 0; rep = 6;
  c: C3 = [1, 1, 1]; core: C3 = [1, 1, 1]; a = 1; glow = 0; occl = 1; ero = 0; fin = 0.04; fout = 0.5; rot = 0; spin = 0;
  /** 贴海面；否则用法线 n */ sea = true; n: C3 = [0, 1, 0]; /** 0 不随画质抽稀 */ seed = 0;
}
const BASE = new D(), F = 24;
const VERT = /* glsl */ `
precision highp float;
in vec4 a0; in vec4 a1; in vec4 a2; in vec4 a3; in vec4 a4; in vec4 a5; in mat4 aH;
out vec2 vP; out vec4 vA; out vec4 vC; out vec4 vK; out vec4 vM; out vec4 vFog; out vec3 vW; out float vZ; out float vF;
${GLSL_LIGHT}
void main() {
  vec2 q = position.xy; vec3 wp; float hs = a0.w;
  if (a5.w > 0.5) { vec2 g = (q * 0.5 + 0.5) * 3.0, i = min(floor(g), 2.0), f = g - i; f = f * f * (3.0 - 2.0 * f); int ix = int(i.x), iy = int(i.y); float h = mix(mix(aH[iy][ix], aH[iy][ix + 1], f.x), mix(aH[iy + 1][ix], aH[iy + 1][ix + 1], f.x), f.y); wp = vec3(a0.x + q.x * hs, h, a0.z + q.y * hs); vec3 d = uCam - wp; float l = length(d); wp += d / l * min(0.1 + hs * 0.07, l * 0.25); }
  else { vec3 n = normalize(a5.xyz), r = normalize(cross(abs(n.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), n)); wp = a0.xyz + (r * q.x + cross(n, r) * q.y) * hs; }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); vW = wp; vP = q; vA = a1; vC = vec4(a2.rgb * mix(fxLight(wp, 0.6), vec3(uGain), a3.w) * fxComp(wp), a2.a); vK = vec4(a3.rgb * uGain, a3.w); vM = a4; vFog = fxFog(wp); vZ = -(viewMatrix * vec4(wp, 1.0)).z; vF = a5.w > 0.5 || aH[0][0] < -900.0 ? 9.0 : (wp.y - aH[0][0]) / (hs * 0.35 + 0.05);
}`;
const FRAG = /* glsl */ `
precision highp float; precision mediump sampler2DArray;
in vec2 vP; in vec4 vA; in vec4 vC; in vec4 vK; in vec4 vM; in vec4 vFog; in vec3 vW; in float vZ; in float vF; uniform sampler2DArray uAtlas; uniform vec3 uSunDir, uSunCol, uSkyAmb; uniform vec4 uBeat; uniform float uNow;
${GLSL_SOFT}
${GLSL_POP}
float h1(float n) { return fract(sin(n * 91.7) * 4375.85); }
void main() {
  float r = length(vP), a, map = floor(vM.w), wn = vA.y; if (r > 1.0) discard; vec3 c = vC.rgb; float layer = vA.w; float cr = cos(vA.z), sr = sin(vA.z); vec2 p = vec2(vP.x * cr + vP.y * sr, vP.y * cr - vP.x * sr);
  vec4 s;
  if (map < 0.5) { s = texture(uAtlas, vec3(p * 0.5 / vA.x + 0.5, layer)); a = s.r; if (max(abs(p.x), abs(p.y)) > vA.x) a = 0.0; c = popL(layer) ? popCol(s, c) : mix(c * (0.55 + 0.55 * s.g), vK.rgb, s.a * vK.a); }
  else {
    float d = (r - vA.x) / wn, th = atan(p.y, p.x) / 6.28318530718; vec2 g = vec2(th * vM.z, 0.0);
    if (map < 1.5) { s = textureGrad(uAtlas, vec3(g.x, d * 0.5 + 0.5, layer), vec2(0.004), vec2(0.004)); a = s.r * (1.0 - smoothstep(0.7, 1.0, abs(d))); c *= 0.55 + 0.6 * s.g; }
    else if (map < 2.5) { s = textureLod(uAtlas, vec3(g.x, r * 0.35 + vA.z, 6.0), 1.0); float f = d > 0.0 ? 1.0 - smoothstep(0.0, 0.22, d) : exp(d * 2.6) * (1.0 - smoothstep(0.8, 1.0, -d * 0.5)); a = f * mix(1.0, 0.25 + 1.1 * s.r, smoothstep(0.02, 0.5, abs(d))); float pw = fwidth(r) / wn; float co = exp(-d * d / max(0.0167, pw * pw * 0.7)) * min(1.0, 0.13 / max(pw, 0.05) + 0.35); c = c * 0.8 + vK.rgb * co; a = max(a, co); s.b = s.b * 0.5 + 0.5 * s.a; }
    else if (map < 3.5) { // 水纹：迎光面加亮、背光面压暗，两侧连续过零
      s = textureLod(uAtlas, vec3(g.x * 0.5, vA.z, 5.0), 3.0); float e = exp(-d * d * 2.6), sl = cos(d * 4.2) * e * dot(normalize(vP + 1e-5), normalize(uSunDir.xz + 1e-4)); float br = vC.a * (0.45 + 0.9 * s.b); vec3 li = (uSunCol * 0.3 + uSkyAmb) * vFog.w; if (abs(sl) * br < 0.004) discard; gl_FragColor = sl > 0.0 ? vec4(li * sl * br, 0.0) : vec4(vec3(0.0), -sl * br * 0.6); return; }
    else if (map > 4.5) { // 5 环形均衡器：一根根条子从内圈往外长，跟着四个频段跳；6 音波环：一圈断续的粗线，边缘干脆
      float N = vM.z, q = fract(th - vA.z * 0.159155) * N, i = floor(q), f = abs(fract(q) - 0.5) * 2.0, px = fwidth(r), aw = clamp(px * N * 0.7, 0.02, 0.5); s = vec4(1.0, 1.0, 0.5, 0.0);
      if (map < 5.5) { float b = i - 4.0 * floor(i * 0.25), e = b < 0.5 ? uBeat.x : b < 1.5 ? uBeat.y : b < 2.5 ? uBeat.z : uBeat.w, lv = clamp(0.24 + 0.42 * abs(sin(uNow * (5.0 + 4.0 * h1(i)) + i * 2.3)) + 0.4 * e, 0.0, 1.0); float u = (r - (vA.x - wn)) / wn, sg = fract(u * 7.0); a = step(0.0, u) * (1.0 - smoothstep(lv - 0.02, lv + 0.02, u)) * (1.0 - smoothstep(0.62 - aw, 0.62 + aw, f)) * smoothstep(0.1, 0.24, sg); c = mix(c, vK.rgb, clamp(u / max(lv, 0.1), 0.0, 1.0)); }
      else { a = 1.0 - smoothstep(0.5 - px / wn, 0.5 + px / wn, abs(d)); a *= 1.0 - smoothstep(0.74 - aw, 0.74 + aw, f); float ew = clamp(px / wn, 0.02, 0.3); c = mix(c, vK.rgb, 1.0 - smoothstep(0.1 - ew * 0.5, 0.1 + ew, abs(d))); c = mix(c, vec3(0.05, 0.015, 0.17), smoothstep(0.36 - ew, 0.36 + ew, abs(d)) * (1.0 - smoothstep(0.1, 0.3, ew)) * 0.85); } }
    else { s = texture(uAtlas, vec3(vW.xz / vM.z + vA.z, layer)); float ed = 1.0 - smoothstep(vA.x - wn, vA.x, r + (s.b - 0.5) * wn * 1.4); vec4 s2 = texture(uAtlas, vec3(vW.zx / (vM.z * 4.7) + 0.37, layer)); a = s.r * ed * smoothstep(0.12, 0.55, s2.b + 0.25 * s.b); s.b = s.b * 0.6 + s2.b * 0.4; c *= 0.6 + 0.5 * s.g; }
  }
  a *= vC.a * smoothstep(0.0, 1.0, vF); if (vM.y > 0.0) a *= smoothstep(vM.y * 1.12 - 0.12, vM.y * 1.12, s.b); if (a < 0.004) discard; a *= fxSoft(vZ, 0.3 + vA.x * 0.2);
  gl_FragColor = vec4((c * vFog.w + vFog.rgb * vM.x) * a, a * vM.x);
}`;
export class Decals {
  list: D[] = []; meshes: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; buf: THREE.InstancedInterleavedBuffer }[] = [];
  constructor(scene: THREE.Object3D, readonly cap: number, q: Quality, private sea: (x: number, z: number) => number) {
    const n = q.level === 'low' ? 4 : 6, pl = new THREE.PlaneGeometry(2, 2, n, n);
    for (const under of [false, true]) {
      const geo = new THREE.InstancedBufferGeometry(); geo.index = pl.index; geo.setAttribute('position', pl.getAttribute('position'));
      const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * (F + 16)), F + 16); buf.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < 6; i++) geo.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)); geo.setAttribute('aH', new THREE.InterleavedBufferAttribute(buf, 16, F)); geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, fxMaterial(under, q.level !== 'low', VERT, FRAG)); mesh.frustumCulled = false; mesh.renderOrder = under ? 56 : 46; mesh.layers.set(under ? LAYER.WORLD : LAYER.FX); mesh.visible = false; scene.add(mesh); this.meshes.push({ mesh, geo, buf });
    }
  }
  /** 天海：云面起伏比环还高，按深度测会断断续续埋掉。改成只和入水前的场景深度比（fxSoft），船照样挡得住环，云挡不住。low 没有那张深度，照旧 */
  over(cloud: boolean) { const m = this.meshes[0]!.mesh.material as THREE.ShaderMaterial; m.depthTest = !(cloud && 'SOFT' in (m.defines ?? {})); }
  add(o: Partial<D>, now: number, under = false) { const d = Object.assign(new D(), BASE, o); /* 满了先丢最旧的水纹与碎沫：几处水花一起溅就是二三十个小圈，照先来先走会把绝技的大环全挤掉 */ if (this.list.length >= this.cap) { const i = this.list.findIndex((q) => q.map === 3 || q.map === 4); this.list.splice(Math.max(0, i), 1); } d.t0 += now; (d as D & { under: boolean }).under = under && !d.sea; this.list.push(d); return d; }
  update(now: number) {
    const cnt = [0, 0]; let m = 0;
    for (const d of this.list) {
      const t = now - d.t0, x = t / d.life; if (x > 1) continue; this.list[m++] = d; if (t < 0) continue; const k = (d as D & { under?: boolean }).under ? 1 : 0, M = this.meshes[k]!; let o = cnt[k]! * (F + 16); const a = M.buf.array as Float32Array;
      const e = Math.pow(x, d.ease), R = d.r0 + (d.r1 - d.r0) * e, w = d.w0 + (d.w1 - d.w0) * x, hs = d.map === 0 || d.map === 4 || d.map === 5 ? R : R + w * (d.map === 3 ? 1.6 : 0.8), so = (v: number) => { const q = Math.max(0, Math.min(1, v)); return q * q * (3 - 2 * q); }, fo = so((x - d.fout) / (1 - d.fout)), al = d.a * (d.fin > 0 ? so(x / d.fin) : 1) * (d.ero > 0 ? 1 : 1 - fo);
      a[o++] = d.x; a[o++] = d.y; a[o++] = d.z; a[o++] = hs; a[o++] = R / hs; a[o++] = w / hs; a[o++] = d.rot + d.spin * t; a[o++] = Math.max(0, d.tex);
      a[o++] = d.c[0]; a[o++] = d.c[1]; a[o++] = d.c[2]; a[o++] = al; a[o++] = d.core[0]; a[o++] = d.core[1]; a[o++] = d.core[2]; a[o++] = d.glow;
      a[o++] = d.occl; a[o++] = d.ero > 0 ? fo * d.ero : 0; a[o++] = d.rep; a[o++] = d.map + 0.1; a[o++] = d.n[0]; a[o++] = d.n[1]; a[o++] = d.n[2]; a[o++] = d.sea ? 1 : 0;
      if (d.sea) { const c = hs < 0.7 ? this.sea(d.x, d.z) : 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) a[o++] = hs < 0.7 ? c : this.sea(d.x + (i / 1.5 - 1) * hs, d.z + (j / 1.5 - 1) * hs); } else { a[o] = k || Math.abs(d.n[1]) > 0.9 ? -999 : this.sea(d.x, d.z); o += 16; }
      cnt[k]!++;
    }
    this.list.length = m; this.meshes.forEach((M, k) => { const c = cnt[k]!; M.geo.instanceCount = c; M.mesh.visible = c > 0; if (c) { M.buf.clearUpdateRanges(); M.buf.addUpdateRange(0, c * (F + 16)); M.buf.needsUpdate = true; } });
  }
  dispose() { for (const m of this.meshes) { m.mesh.removeFromParent(); m.geo.dispose(); (m.mesh.material as THREE.Material).dispose(); } }
}
