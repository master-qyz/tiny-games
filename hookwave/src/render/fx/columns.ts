// 均衡器柱：从水里顶出来的一根根发光分格柱，围成圈或排成行，跟着四个频段跳。
// 不透明、写深度、格缝直接丢弃：正午也亮得干脆，互相遮挡正确，没有过绘；一层一次绘制。
import * as THREE from 'three';
import { LAYER } from '../shared';
import { GLSL_LIGHT, fxMaterial, type C3 } from './core';

export interface Col { x: number; y: number; z: number; t0?: number; life?: number; /** 宽、满格高 */ w: number; h: number; lo: C3; hi: C3; yaw?: number; /** 频段 0..3 */ band?: number; /** 跟随海面 */ sea?: boolean; /** 自己跳的快慢 */ rate?: number; under?: boolean }
const F = 16;
const VERT = /* glsl */ `
precision highp float; in vec4 a0; in vec4 a1; in vec4 a2; in vec4 a3; uniform float uNow; uniform vec4 uBeat;
out vec3 vP; out vec3 vN0; out vec3 vLo; out vec3 vHi2; out vec4 vFog; out vec2 vH; out vec3 vG;
${GLSL_LIGHT}
void main() {
  float t = uNow - a0.w, x = t / a1.z; if (t < 0.0 || x > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float sd = fract(a1.w), b = mod(floor(a1.w), 4.0), rate = floor(a1.w / 4.0) * 0.1, e = b < 0.5 ? uBeat.x : b < 1.5 ? uBeat.y : b < 2.5 ? uBeat.z : uBeat.w;
  float lv = clamp(0.36 + 0.5 * abs(sin(t * rate + sd * 40.0)) + 0.4 * e, 0.0, 1.15), g = clamp(t / min(0.22, a1.z * 0.3), 0.0, 1.0) - 1.0, up = 1.0 + 2.7 * g * g * g + 1.7 * g * g, dn = 1.0 - smoothstep(0.62, 1.0, x);
  float H = a1.y * lv * up * dn, w = a1.x * mix(0.35, 1.0, clamp(up, 0.0, 1.0)) * smoothstep(0.0, 0.2, dn), cs = cos(a2.w), sn = sin(a2.w); vec3 p = vec3(position.x * w, 0.0, position.z * w), n = normal; p.xz = vec2(p.x * cs + p.z * sn, p.z * cs - p.x * sn); n.xz = vec2(n.x * cs + n.z * sn, n.z * cs - n.x * sn);
  float base = a1.x * 1.4; p.y = position.y * (H + base) - base; vec3 wp = a0.xyz + p; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); vP = vec3(uv, p.y); vN0 = n; vLo = a2.rgb; vHi2 = a3.rgb; vFog = fxFog(wp); vH = vec2(max(H, 0.001), a1.y); vG = fxComp(wp) * uGain;
}`;
const FRAG = /* glsl */ `
precision highp float; in vec3 vP; in vec3 vN0; in vec3 vLo; in vec3 vHi2; in vec4 vFog; in vec2 vH; in vec3 vG; uniform vec3 uSunDir;
void main() {
  float y = vP.z, N = 9.0, q = y / vH.y * N, f = fract(q), aw = fwidth(q); bool cap = vN0.y > 0.5; if (!cap && aw < 0.45 && f < 0.2) discard;
  float u = clamp(y / vH.y, 0.0, 1.0), top = cap ? 1.0 : smoothstep(vH.x - vH.y / N * 1.05, vH.x - vH.y / N * 0.95, y); vec3 c = mix(vLo, vHi2, smoothstep(0.1, 0.85, u));
  float ex = cap ? 0.0 : smoothstep(0.34, 0.48, abs(vP.x - 0.5)) ; c *= 0.72 + 0.28 * clamp(dot(normalize(vN0), uSunDir) * 0.6 + 0.5, 0.0, 1.0); c = c * (1.0 - 0.3 * ex) + c * top * 0.7 + max(c.r, max(c.g, c.b)) * 0.18 * top;
  gl_FragColor = vec4(c * vG * vFog.w + vFog.rgb, 1.0);
}`;
interface Live extends Col { t: number; u: boolean }
export class Columns {
  private list: Live[] = []; meshes: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; buf: THREE.InstancedInterleavedBuffer }[] = [];
  constructor(scene: THREE.Object3D, readonly cap: number, private sea: (x: number, z: number) => number) {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    for (const under of [false, true]) {
      const geo = new THREE.InstancedBufferGeometry(); geo.index = box.index; for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, box.getAttribute(k)); const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * F), F); buf.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < 4; i++) geo.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)); geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, fxMaterial(under, false, VERT, FRAG, {}, { transparent: !under, depthWrite: true, blending: THREE.NoBlending, side: THREE.FrontSide })); mesh.frustumCulled = false; mesh.renderOrder = 41; mesh.layers.set(under ? LAYER.WORLD : LAYER.FX); mesh.visible = false; scene.add(mesh); this.meshes.push({ mesh, geo, buf });
    }
  }
  get count() { return this.list.length; }
  add(o: Col, now: number, under: boolean) { if (this.list.length >= this.cap) this.list.shift(); this.list.push({ ...o, t: now + (o.t0 ?? 0), u: under }); }
  update(now: number) {
    const cnt = [0, 0]; let m = 0;
    for (const c of this.list) {
      const t = now - c.t, life = c.life ?? 1; if (t > life) continue; this.list[m++] = c; if (t < 0) continue; const k = c.u ? 1 : 0, M = this.meshes[k]!, a = M.buf.array as Float32Array; let o = cnt[k]!++ * F;
      a[o++] = c.x; a[o++] = c.sea === false || c.u ? c.y : this.sea(c.x, c.z); a[o++] = c.z; a[o++] = c.t; a[o++] = c.w; a[o++] = c.h; a[o++] = life; a[o++] = (c.rate ?? 7) * 10 * 4 - (((c.rate ?? 7) * 40) % 4) + ((c.band ?? 0) % 4) + ((c.x * 0.37 + c.z * 0.73) % 1 + 1) % 1 * 0.98;
      a[o++] = c.lo[0]; a[o++] = c.lo[1]; a[o++] = c.lo[2]; a[o++] = c.yaw ?? 0; a[o++] = c.hi[0]; a[o++] = c.hi[1]; a[o++] = c.hi[2]; a[o++] = 0;
    }
    this.list.length = m; this.meshes.forEach((M, k) => { const c = cnt[k]!; M.geo.instanceCount = c; M.mesh.visible = c > 0; if (c) { M.buf.clearUpdateRanges(); M.buf.addUpdateRange(0, c * F); M.buf.needsUpdate = true; } });
  }
  clear() { this.list.length = 0; }
  dispose() { for (const m of this.meshes) { m.mesh.removeFromParent(); m.geo.dispose(); (m.mesh.material as THREE.Material).dispose(); } }
}
