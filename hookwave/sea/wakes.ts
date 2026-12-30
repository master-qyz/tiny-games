// 鱼身后那道 V 形浪：鱼游过哪儿就钉在哪儿的水面上，往两边散开、慢慢淡掉。鱼后来往哪拐，已经留下的一点都不跟着动。
// 每条鱼一条带子，一次绘制画完；贴着浪走、往外散、淡掉都在显卡上算，CPU 只在游出一截时添一个点。
import * as THREE from 'three';
import type { Engine } from '../src/render/engine';
import { GLSL_LIGHT, fxMaterial } from '../src/render/fx/core';
import { SURF_UNIFORMS, surfGlsl } from '../src/render/ocean/surface';
import { LAYER } from '../src/render/shared';
import { clock } from '../ride/splash';

/** 同时几条鱼、每条留几个点、一个点几列、每个顶点几个数、留在水上几秒 */
const SLOTS = 12, N = 28, COL = 3, F = 11, LIFE = 1.9;
const VERT = (casc: number, tints: number) => /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray;
in vec4 aP, aQ; in vec3 aR; uniform float uNow; uniform vec3 uTint[${tints}]; out vec4 vD; out vec3 vW; out vec3 vL; out vec4 vFog; out vec3 vT;
${GLSL_LIGHT}
${surfGlsl(casc)}
void main() {
  float age = uNow - aQ.y, off = aQ.w + aR.x * (1.0 - exp(-0.9 * age)) / 0.9; vec2 p = aP.xy + aP.zw * aQ.x * off, m, sh; float A; vec3 d = surfDisp(p, 0.4, m, A, sh); d = surfDisp(p - d.xz, 0.4, m, A, sh);
  vec3 w = vec3(p.x, d.y, p.y); vW = w; vec3 to = uCam - w; float D = length(to); w += to / D * min(0.35, D * 0.2); vD = vec4(aQ.x, clamp(age / ${LIFE.toFixed(2)}, 0.0, 1.0), aQ.z, aR.y); vL = fxLight(vW, 0.6); vFog = fxFog(vW); vT = uTint[int(aR.z + 0.5)]; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`, FRAG = /* glsl */ `
precision highp float; precision mediump sampler2DArray; in vec4 vD; in vec3 vW; in vec3 vL; in vec4 vFog; in vec3 vT; uniform sampler2DArray uAtlas;
void main() {
  float e = abs(vD.x), s = vD.y, arm = 0.74, w = mix(0.2, 0.13, s), d = (e - arm) / w; vec4 f = texture(uAtlas, vec3(vW.xz * 0.34, 5.0)); // 两道白边，中间一道道横纹；碎沫跟着海面走，不跟着鱼走
  float cr = d > 0.0 ? exp(-d * d * 1.6) : exp(d * 0.9), in_ = 1.0 - smoothstep(arm * 0.4, arm, e), rip = 0.5 + 0.5 * sin((vD.w * 0.42 - e * e * 0.9) * 6.2831853), edge = 1.0 - smoothstep(0.9, 1.0, e), fade = smoothstep(0.0, 0.05, s) * pow(1.0 - s, 1.15) * vD.z;
  float a = (smoothstep(0.42, 0.85, cr * (0.55 + 0.75 * f.r) + 0.2 * f.b) + in_ * rip * 0.13 + exp(-e * 12.0) * f.r * (1.0 - s) * 0.45) * fade * edge, tn = step(0.02, 3.0 - vT.r - vT.g - vT.b); vec3 c = mix(mix(vec3(0.6, 0.92, 0.97), vT * 1.25, 0.85 * tn), vec3(1.0), clamp(cr - 0.25 * tn, 0.0, 1.0)); a = max(a, tn * in_ * 0.5 * fade * (1.0 - s));
  if (a < 0.006) discard; a = min(a, 1.0); gl_FragColor = vec4((c * vL * vFog.w + vFog.rgb) * a, a);
}`;
interface Slot { id: number; on: boolean; n: number; x: number; z: number; run: number; seen: number; dx: number; dz: number }
export class Wakes {
  private a = new Float32Array(SLOTS * N * COL * F); private buf: THREE.InterleavedBuffer; private mesh: THREE.Mesh; private s: Slot[] = Array.from({ length: SLOTS }, () => ({ id: -1, on: false, n: 0, x: 0, z: 0, run: 0, seen: -9, dx: 0, dz: 1 })); private until = -1; private frame = 0;
  constructor(e: Engine, tint: THREE.Vector3[]) {
    const g = new THREE.BufferGeometry(), idx: number[] = []; this.a.fill(0); for (let i = 0; i < this.a.length; i += F) this.a[i + 5] = -99; this.buf = new THREE.InterleavedBuffer(this.a, F); this.buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('aQ', new THREE.InterleavedBufferAttribute(this.buf, 4, 4)); g.setAttribute('aR', new THREE.InterleavedBufferAttribute(this.buf, 3, 8));
    // 每条带子首尾相接成一圈：添新点时从最旧的那格写起。最新与最旧之间那一格靠淡没的头尾遮住
    for (let k = 0; k < SLOTS; k++) for (let i = 0; i < N; i++) { const o = (k * N + i) * COL, q = (k * N + ((i + 1) % N)) * COL; for (let j = 0; j < COL - 1; j++) idx.push(o + j, o + j + 1, q + j, o + j + 1, q + j + 1, q + j); } g.setIndex(idx);
    const mat = (c: number) => fxMaterial(false, false, VERT(c, tint.length), FRAG, { ...SURF_UNIFORMS, uNow: NOW, uTint: { value: tint } } as Record<string, THREE.IUniform>), casc = () => Math.max(2, e.q.cascades); this.mesh = new THREE.Mesh(g, mat(casc())); this.mesh.frustumCulled = false; this.mesh.renderOrder = 43; this.mesh.layers.set(LAYER.FX); e.scene.add(this.mesh); let was = casc(); e.onQuality(() => { if (casc() === was) return; was = casc(); (this.mesh.material as THREE.Material).dispose(); this.mesh.material = mat(was); });
  }
  /** 写第 i 个点：三列顶点，左右两边由显卡按年纪往外推 */
  private write(k: number, i: number, x: number, z: number, nx: number, nz: number, t: number, str: number, half: number, out: number, run: number, tint: number) {
    const A = this.a; for (let j = 0; j < COL; j++) { const o = ((k * N + (i % N)) * COL + j) * F; A[o] = x; A[o + 1] = z; A[o + 2] = nx; A[o + 3] = nz; A[o + 4] = (j / (COL - 1)) * 2 - 1; A[o + 5] = t; A[o + 6] = str; A[o + 7] = half; A[o + 8] = out; A[o + 9] = run; A[o + 10] = tint; }
    this.buf.addUpdateRange((k * N + (i % N)) * COL * F, COL * F); this.buf.needsUpdate = true;
  }
  /** 这条鱼这一帧在水面上犁着：身子在哪、往哪去、多快、劲头 0..1、半身宽。每帧都得叫，不叫就收尾，旧的自己散 */
  step(id: number, x: number, z: number, vx: number, vz: number, k: number, half: number, tint = 0, /** 往两边散多快；不给就按游多快算 */ wide = -1) {
    let i = this.s.findIndex((q) => q.id === id); if (i < 0) { i = 0; for (let j = 1; j < SLOTS; j++) if (this.s[j]!.seen < this.s[i]!.seen) i = j; this.s[i]!.id = id; this.s[i]!.on = false; } const s = this.s[i]!, now = clock.now, sp = Math.hypot(vx, vz) || 1, d = Math.hypot(x - s.x, z - s.z); if (s.on && d > 6) s.on = false; // 换了地方：重新起头，不拉一道横线过去
    const e = s.on ? 1 - Math.exp(-d * 0.8) : 1; s.dx += (vx / sp - s.dx) * e; s.dz += (vz / sp - s.dz) * e; const l = Math.hypot(s.dx, s.dz) || 1, nx = -s.dz / l, nz = s.dx / l, out = wide >= 0 ? wide : 0.5 + 0.21 * sp; s.seen = this.frame; this.until = now + LIFE;
    if (!s.on) { s.on = true; s.n += 3; /* 隔开上回收尾的那两格：不从旧地方拉一条直线过来 */ this.write(i, s.n, x, z, nx, nz, now, 0, half, out, s.run, tint); s.n++; s.x = x; s.z = z; } else if (d > Math.max(0.6, sp * 0.075)) { this.write(i, s.n, x, z, nx, nz, now, k, half, out, s.run + d, tint); s.run = (s.run + d) % 1000; s.n++; s.x = x; s.z = z; }
    this.write(i, s.n, x, z, nx, nz, now, k, half, out, s.run + Math.hypot(x - s.x, z - s.z), tint); this.write(i, s.n + 1, x, z, nx, nz, now, 0, 0, 0, s.run, tint); this.write(i, s.n + 2, x, z, nx, nz, -99, 0, 0, 0, s.run, tint); // 最前头那一点时刻跟着鱼；它前面两格收成一个点，不跟最旧的那头连上
  }
  /** 清干净 */
  reset() { for (let i = 0; i < this.a.length; i += F) this.a[i + 5] = -99; this.buf.clearUpdateRanges(); this.buf.needsUpdate = true; for (const s of this.s) { s.id = -1; s.on = false; s.seen = -9; } }
  flush() { NOW.value = clock.now; for (const s of this.s) if (s.on && s.seen !== this.frame) s.on = false; this.frame++; this.mesh.visible = clock.now < this.until; }
}
const NOW = { value: 0 };
