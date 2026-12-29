// 长浪与内湾的水。海面着色器不动源码，只在它外面接几段（换画质会重造一套，得再接一次）：
//   一，长浪的形状换成规则里那个式子（swell.ts），画面抬多高、船就托多高，一分不差；
//   二，浪脊卷白、背面透亮、脚下压暗，老远就看见一道道往前推；三，内湾偏翠绿、起伏小，礁上浪一到就碎成一片白，礁柱的影子落到水上。
import * as THREE from 'three';
import type { Stage } from '../src/game/stage';
import type { SurfaceFeature } from '../src/render/api';
import { smooth } from '../src/core/math';
import { TEX } from '../src/render/fx/atlas';
import { GLSL_LIGHT, fxMaterial } from '../src/render/fx/core';
import { SURF_UNIFORMS } from '../src/render/ocean/surface';
import { LAYER } from '../src/render/shared';
import { Rng } from '../src/core/rng';
import type { SeaState } from './api';
import type { Fx } from './fx';
import { BAY, REEFS, SURF, at, uv } from './map';
import { G } from './spec';

/** 半长超过它的长沟才当作长浪：别的地方用的小浪墙照旧 */
const LONG = 20, WET = { uSetReef: { value: REEFS.map((r) => new THREE.Vector4(r.x0, r.z0, r.x1, r.z1)) }, uSetBay: { value: new THREE.Vector3(at(BAY.u, BAY.v).x, at(BAY.u, BAY.v).z, BAY.r + 5) } };
const H_OLD = 'else if (B.x == 3.0) { vec2 ax', H_NEW = `else if (B.x == 3.0 && h < 0.0 && B.z > ${LONG}.0) { vec2 ax = vec2(-sin(B.y), -cos(B.y)); float v = (d.x * ax.y - d.y * ax.x) / r; y -= h * exp(-v * v) * (1.0 - smoothstep(0.72, 1.0, abs(dot(d, ax)) / B.z)); }\n    ${H_OLD}`;
const PARS = /* glsl */ `
uniform vec4 uSetReef[${REEFS.length}]; uniform vec3 uSetBay;
float setReef(vec2 p) { float m = 1e3; for (int i = 0; i < ${REEFS.length}; i++) { vec4 q = uSetReef[i]; vec2 a = p - q.xy, b = q.zw - q.xy; m = min(m, length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0))); } return m; }
void main() {`;
const F_OLD = 'else if (b.x == 3.0) { float v', F_NEW = /* glsl */ `else if (b.x == 3.0 && a.w < 0.0 && b.z > ${LONG}.0) {
      vec2 f_ = vec2(cos(b.y), -sin(b.y)); float s = dot(d, f_) / a.z, u = dot(d, vec2(-sin(b.y), -cos(b.y))); if (abs(u) < b.z && s > -5.0 && s < 2.5) { // s 向前，u 沿浪脊
        float e = 1.0 - smoothstep(0.72, 1.0, abs(u) / b.z), H = sat(-a.w * 0.6), g = exp(-s * s) * e, rd = setReef(p0), br = 1.0 - smoothstep(4.0, 21.0, rd), fw = dot(p0, f_);
        float n1 = texture2D(uFoamT, vec2(u * 0.017 + 0.3, fw * 0.004)).b, n2 = texture2D(uFoamT, vec2(u * 0.06, s * 0.16 - uTime * 0.1)).r, n3 = texture2D(uFoamT, vec2(u * 0.085, fw * 0.017)).b, sg = smoothstep(0.4, 0.58, n1 + 0.35 * br);
        float lip = smoothstep(-0.42, -0.06, s) * (1.0 - smoothstep(0.06 + 0.25 * n2, 0.24 + 0.55 * n2 + 0.7 * br, s)), back_ = s < 0.0 ? exp(s * (1.25 - 0.6 * br)) * smoothstep(0.4, 0.68, n3) : 0.0;
        ft += H * e * (lip * (0.3 + 0.55 * sg + 0.25 * br) * (0.5 + 0.85 * n2) + back_ * (0.2 + 0.36 * sg + 0.45 * br)); // 浪唇一道白，断断续续；身后拖着一绺绺的沫
        ft += H * (1.0 - smoothstep(2.2, 6.0, rd)) * exp(-0.45 * (s + 0.3) * (s + 0.3)) * (0.55 + 0.7 * n3); // 撞上浅礁：整片碎白
        body *= 1.0 - 0.34 * H * e * (exp(-2.2 * (s + 1.45) * (s + 1.45)) + 0.7 * exp(-3.0 * (s - 1.3) * (s - 1.3))); body += uSss * Lw * H * smoothstep(0.28, 0.98, g) * (0.34 + 0.3 * n2); // 浪薄的地方透着光，浪脚压暗
      } }
    ${F_OLD}`;
const B_OLD = 'float bs = dist < 120.0 ? nearShadow', B_NEW = `{ float by_ = 1.0 - smoothstep(uSetBay.z * 0.8, uSetBay.z * 1.1, distance(p0, uSetBay.xy)); body *= mix(vec3(1.0), vec3(0.74, 1.24, 0.9), by_); if (dist < 100.0 && uShK.x > 0.5) body *= 0.62 + 0.38 * farShadow(vP, vec3(0.0, 1.0, 0.0)); } // 礁柱的影子也落到水上\n  ${B_OLD}`;
const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) { console.warn('海面着色器改过了，这一段接不上：' + a); return s; } return s.replace(a, b); };

const V = /* glsl */ `
precision highp float; in vec4 iS; in float iK; uniform float uT; uniform vec4 uSw[3]; uniform vec4 uSwB; uniform vec4 uSetReef[${REEFS.length}]; out vec2 vU; out vec4 vC; out vec3 vL; out vec4 vFog;
${GLSL_LIGHT}
void main() {
  vec4 q = uSw[int(iK + 0.5)]; float L = 0.85 + 0.7 * iS.x, c = uT / L + iS.y * 7.0, k = floor(c), t = c - k, age = t * L, u = (fract(iS.z + k * 0.618) * 2.0 - 1.0), r = fract(iS.w * 5.0 + k * 0.377); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vU = vec2(0.0); vC = vFog = vec4(0.0); vL = vec3(0.0); if (q.w < 0.25) return;
  vec2 f = vec2(-sin(q.z), -cos(q.z)), sd = vec2(f.y, -f.x), p = q.xy + sd * u * uSwB.x * 0.86 - f * uSwB.y * age; float m = 1e3; for (int i = 0; i < ${REEFS.length}; i++) { vec4 w = uSetReef[i]; vec2 a = p - w.xy, b = w.zw - w.xy; m = min(m, length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0))); }
  float br = 1.0 - smoothstep(5.0, 18.0, m), on = step(r, 0.34 + 0.66 * br), h = q.w; if (on < 0.5) return; p += f * (2.2 + 2.0 * iS.x) * age + sd * (iS.x - 0.5) * age;
  vec3 o = vec3(p.x, h * (0.96 - 0.2 * t) + (1.5 + 1.9 * iS.w + 2.2 * br) * age - 2.4 * age * age, p.y); float s = mix(0.5, 1.5 + 0.7 * iS.w + 0.6 * br, sqrt(t)) * smoothstep(0.25, 1.3, h);
  vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); float a = iS.y * 40.0 + k, cs = cos(a), sn = sin(a); vec2 z = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs); vec3 w = o + (X * z.x * 1.35 + Y * z.y * 0.8) * s;
  vU = position.xy * 0.5 + 0.5; vC = vec4(t, smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.55, 1.0, t)) * smoothstep(0.25, 1.0, h), 0.0, 0.0); vL = fxLight(w, 1.6); vFog = fxFog(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`, F = /* glsl */ `
precision highp float; precision mediump sampler2DArray; in vec2 vU; in vec4 vC; in vec3 vL; in vec4 vFog; uniform sampler2DArray uAtlas;
void main() { vec4 s = texture(uAtlas, vec3(vU, ${TEX.spray}.0)), p = texture(uAtlas, vec3(vU, ${TEX.puff}.0)); float a = max(s.r * smoothstep(vC.x - 0.25, vC.x + 0.15, s.b + 0.2), p.r * 0.3) * vC.y; if (a < 0.01) discard; a *= 0.72; vec3 c = mix(vec3(0.72, 0.93, 0.96), vec3(1.0), s.r) * vL; gl_FragColor = vec4((c * vFog.w + vFog.rgb) * a, a); }`;

export class Surf {
  private sw = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()]; private sb = new THREE.Vector4(1, G.swell.v, 0, 0); private uT = { value: 0 }; private mist: THREE.Mesh; private hit: { x: number; z: number; v: number }[] = []; private last = new Map<number, number>();
  constructor(private st: Stage, private fx: Fx) {
    const o = st.ocean, bay = at(BAY.u, BAY.v), calm: SurfaceFeature = { kind: 'calm', x: bay.x, z: bay.z, r: BAY.r + 8, h: 0.8 }; o.features.unshift(calm); this.wet(); st.engine.onQuality(() => this.wet());
    // 海面高度：把海面模块自己那种长沟的形状换成规则的式子（显卡那边在 wet 里换）
    const raw = o.heightAt.bind(o), U = SURF_UNIFORMS; o.heightAt = (x, z) => {
      let h = raw(x, z); for (let i = 0; i < U.uFeatN.value; i++) { const A = U.uFeatA.value[i]!, B = U.uFeatB.value[i]!; if (B.x !== 3 || A.w >= 0 || B.z <= LONG) continue; const dx = x - A.x, dz = z - A.y, ax = -Math.sin(B.y), az = -Math.cos(B.y), v = Math.abs(dx * az - dz * ax) / A.z; if (v >= 2) continue; const e = 1 - smooth(0.6, 1, Math.abs(dx * ax + dz * az) / B.z), g = Math.max(0, 1 - v * v), m = Math.max(0, 1 - Math.abs(v - 1.25) / 0.75); h -= e * A.w * (0.16 * m * m * (3 - 2 * m) - g * g); }
      for (const f of o.features) { if (f.kind !== 'trench' || f.h >= 0 || (f.b ?? 0) <= LONG) continue; const dx = x - f.x, dz = z - f.z, a = f.a ?? 0, ax = -Math.sin(a), az = -Math.cos(a), v = (dx * az - dz * ax) / f.r; if (v > 2.6 || v < -2.6) continue; h -= f.h * Math.exp(-v * v) * (1 - smooth(0.72, 1, Math.abs(dx * ax + dz * az) / f.b!)); }
      return h; };
    const g = new THREE.InstancedBufferGeometry(), N = 132, R = new Rng(5), S = new Float32Array(N * 4), K = new Float32Array(N); for (let i = 0; i < N; i++) { K[i] = i % 3; for (let k = 0; k < 4; k++) S[i * 4 + k] = R.next(); } g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(S, 4)); g.setAttribute('iK', new THREE.InstancedBufferAttribute(K, 1)); g.instanceCount = N;
    this.mist = new THREE.Mesh(g, fxMaterial(false, false, V, F, { uT: this.uT, uSw: { value: this.sw }, uSwB: { value: this.sb }, uSetReef: WET.uSetReef })); this.mist.frustumCulled = false; this.mist.renderOrder = 40; this.mist.layers.set(LAYER.FX); st.engine.scene.add(this.mist);
    for (const r of REEFS) for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9, x = r.x0 + (r.x1 - r.x0) * t, z = r.z0 + (r.z1 - r.z0) * t; this.hit.push({ x, z, v: uv(x, z).v }); }
  }
  /** 给海面的着色器接上几段。认得出来的才接 */
  private wet() {
    for (const c of this.st.engine.scene.children) { const m = (c as THREE.Mesh).material as THREE.ShaderMaterial | undefined; if (!m?.isShaderMaterial || !m.uniforms?.uShal || !m.fragmentShader.includes(F_OLD) || m.uniforms.uSetReef) continue; m.vertexShader = swap(m.vertexShader, H_OLD, H_NEW); m.fragmentShader = swap(swap(swap(swap(m.fragmentShader, H_OLD, H_NEW), 'void main() {', PARS), F_OLD, F_NEW), B_OLD, B_NEW); Object.assign(m.uniforms, WET); m.needsUpdate = true; }
  }
  place(s: SeaState, dt: number) {
    const o = this.st.ocean, b = s.boat; this.uT.value += dt; let half = 1; for (let i = 0; i < 3; i++) this.sw[i]!.w = 0;
    for (const q of s.swells) {
      this.fx.swells.wall('浪' + q.id, q.x, q.z, q.yaw, q.w, q.h, q.half); half = q.half; this.sw[q.id % 3]!.set(q.x, q.z, q.yaw, q.h);
      const v = uv(q.x, q.z).v, v0 = this.last.get(q.id) ?? v; this.last.set(q.id, v); if (v < SURF.v1 - 6) continue; // 一段段碎在礁上：留下白沫，近了还溅水
      for (const p of this.hit) { const k = p.v - 2.4; if (!(v0 < k && v >= k)) continue; const e = q.h / G.swell.h; o.foam(p.x, p.z, 3.4, 0.85 * e); o.disturb(p.x, p.z, 1.6, 0.5 * e); if (Math.hypot(p.x - b.x, p.z - b.z) < 46) this.fx.spray.toss(p.x, p.z, 7, { R: 1.4, out: 1.8, up: 4.6 * e + 0.8, r: 0.11, vx: -Math.sin(q.yaw) * 2.4, vz: -Math.cos(q.yaw) * 2.4 }); }
    }
    if (this.last.size > 8) for (const k of this.last.keys()) if (!s.swells.some((q) => q.id === k)) this.last.delete(k); this.sb.x = half; this.mist.visible = s.swells.length > 0;
  }
}
