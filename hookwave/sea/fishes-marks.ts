// 贴在水面上的记号：天上那条鱼的影子、落点圈、V 形浪、沙丁群的暗影、鱼嘴引到饵前的一串泡。一次绘制画完。
// 顶点直接用海面自己的公式贴着浪走，不在 CPU 上查海面高度。
import * as THREE from 'three';
import type { Engine } from '../src/render/engine';
import { GLSL_LIGHT, fxMaterial } from '../src/render/fx/core';
import { SURF_UNIFORMS, surfGlsl } from '../src/render/ocean/surface';
import { LAYER } from '../src/render/shared';
import { clock } from '../ride/splash';

/** shadow 鱼影（a 离水几成高）；land 落点（a 还剩几成时间 1..0，b 接得住的半径，c 鱼身半长）；shoal 鱼群（a 慌，b 抱团）；vee V 形浪（a 弯，b 劲头）；bubbles 一串泡（a 兴头，b 多远）；call 一圈圈漾开，招呼人来收 */
export const M = { shadow: 0, land: 1, shoal: 2, vee: 3, bubbles: 4, call: 5 } as const;
const CAP = 72, F = 12, SEG = 10;
const VERT = (casc: number) => /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray;
in vec4 a0, a1, a2; out vec2 vQ; out vec3 vW; out vec3 vL; out vec4 vFog; flat out vec4 vA; flat out vec4 vB;
${GLSL_LIGHT}
${surfGlsl(casc)}
void main() {
  vec2 q = position.xy, f = vec2(-sin(a1.x), -cos(a1.x)), r = vec2(cos(a1.x), -sin(a1.x)), l = q * a0.zw; if (a1.y > 2.5 && a1.y < 3.5) { float b = (1.0 - q.y) * a0.w; l.x += a2.x * b * b; } // V 形浪顺着它来的路弯
  vec2 p = a0.xy + r * l.x + f * l.y, m, sh; float A; vec3 d = surfDisp(p, 0.4, m, A, sh); d = surfDisp(p - d.xz, 0.4, m, A, sh); vec3 w = vec3(p.x, d.y, p.y); vW = w; vec3 to = uCam - w; float D = length(to); w += to / D * min(a1.w, D * 0.2);
  vQ = q; vL = fxLight(vW, 0.6); vFog = fxFog(vW); vA = a1; vB = vec4(a2.xyz, a0.z); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`, FRAG = /* glsl */ `
precision highp float; precision mediump sampler2DArray;
in vec2 vQ; in vec3 vW; in vec3 vL; in vec4 vFog; flat in vec4 vA; flat in vec4 vB; uniform sampler2DArray uAtlas; uniform float uT;
float h1(float n) { return fract(sin(mod(n, 97.0) * 91.7 + 1.3) * 4375.85); }
void main() {
  float k = vA.y, al = vA.z, a = 0.0; vec3 c = vec3(1.0); vec2 q = vQ; float occ = 1.0;
  if (k < 0.5) { // 鱼影：身子、尾叉、两片胸鳍；离水越高边越虚、越淡
    float s = 0.05 + 0.2 * vB.x, y = q.y, t = clamp((y + 0.72) / 1.62, 0.0, 1.0), w = 0.27 * pow(max(sin(3.1416 * pow(t, 0.78)), 0.0), 0.75) + 0.03, body = 1.0 - smoothstep(w - s * 0.5, w + s, abs(q.x)); body *= smoothstep(-0.8, -0.7, y) * (1.0 - smoothstep(0.88, 0.96, y));
    float e = abs(q.x), tail = 1.0 - smoothstep(-s * 0.4, s, max(max(-0.95 - y + e * 0.1, y + 0.62 + e * 0.5), e - 0.42)), fin = 1.0 - smoothstep(-s * 0.3, s * 0.8, max(max(y - 0.36 + e * 0.75, 0.12 - y - e * 0.5), e - 0.6)); a = max(body, max(tail * 0.95, fin * 0.8)) * mix(0.62, 0.4, vB.x); c = vec3(0.0, 0.035, 0.12); }
  else if (k < 1.5) { // 落点：里圈是接得住的范围，外圈越收越紧，合上的那一刻就是它落下来
    float R = length(q) * vB.w, th = atan(q.y, q.x) / 6.2831853, px = fwidth(R) * 1.1, n = 1.0 - vB.x, Rn = vB.y, Ro = mix(Rn, vB.w - 0.3, vB.x), wi = 0.09 + 0.05 * n, wo = 0.07 + 0.11 * n * n, dash = abs(fract((th + uT * 0.05) * 14.0) - 0.5) * 2.0;
    float in_ = (1.0 - smoothstep(wi - px, wi + px, abs(R - Rn))) * mix(1.0 - smoothstep(0.6, 0.72, dash), 1.0, smoothstep(0.55, 0.75, n)), out_ = 1.0 - smoothstep(wo - px, wo + px, abs(R - Ro)), fill = (1.0 - smoothstep(Rn - 0.2, Rn, R)) * (0.08 + 0.26 * n * n);
    c = mix(vec3(1.0), vec3(1.0, 0.86, 0.32), smoothstep(0.45, 0.8, n)) * (1.0 + 0.35 * n); a = max(max(in_ * (0.6 + 0.4 * n), out_ * (0.35 + 0.65 * n)), fill); }
  else if (k < 2.5) { // 鱼群：一团软软的暗影，里头碎银子似的亮点淌来淌去；越慌越亮越碎
    vec4 n = texture(uAtlas, vec3(vW.xz * 0.05 + uT * 0.012, 5.0)); float R = length(q) + (n.b - 0.5) * 0.45, m = 1.0 - smoothstep(0.15, 0.95, R); vec2 g = vW.xz * 1.15 + vec2(sin(uT * 0.7 + vW.z * 0.4), cos(uT * 0.6 + vW.x * 0.4)) * 0.8, i = floor(g), f = fract(g) - 0.5; float h = h1(i.x * 7.0 + i.y * 31.0), t = pow(max(sin(uT * (2.2 + 3.5 * vB.x) + h * 40.0), 0.0), 6.0) * step(0.62 - 0.3 * vB.x, h), a_ = h * 6.28; f = vec2(f.x * cos(a_) - f.y * sin(a_), f.x * sin(a_) + f.y * cos(a_));
    float tw = (1.0 - smoothstep(0.6, 1.0, length(f / vec2(0.36, 0.1)))) * t * m; c = mix(vec3(0.0, 0.06, 0.19), vec3(0.8, 1.0, 1.0), tw); a = max(m * mix(0.4, 0.58, vB.y), tw * 0.9); }
  else if (k < 3.5) { // V 形浪：两道白边，中间一道道横纹
    float s = (1.0 - q.y) * 0.5, e = abs(q.x), arm = 0.07 + 0.8 * pow(s, 0.85), w = 0.035 + 0.07 * s, d = (e - arm) / w; vec4 f = texture(uAtlas, vec3(vW.xz * 0.34, 5.0)); float cr = d > 0.0 ? exp(-d * d * 1.6) : exp(d * 0.75), in_ = smoothstep(arm, arm * 0.4, e), rip = 0.5 + 0.5 * sin((s * 9.0 - e * e * 5.0 - uT * 0.9) * 6.2831853);
    a = smoothstep(0.42, 0.85, cr * (0.55 + 0.75 * f.r) + 0.2 * f.b) + in_ * rip * 0.13 * (1.0 - s) + exp(-e * 14.0) * f.r * (1.0 - s) * 0.5; a *= smoothstep(0.0, 0.06, s) * pow(1.0 - s, 0.8) * vB.y; c = mix(vec3(0.6, 0.92, 0.97), vec3(1.0), clamp(cr, 0.0, 1.0)); }
  else if (k < 4.5) { // 一串泡：从鱼嘴往饵那边冒，离得越近剩得越短，兴头越高泡越大越急
    float D = vB.y, m = (q.y * 0.5 + 0.5) * D, x = q.x * vB.w, L = 0.74, u = m / L - uT * (1.6 + 2.6 * vB.x), px = fwidth(m) * 0.9;
    for (int j = -1; j <= 1; j++) { float i = floor(u) + float(j), h = h1(i), o = (i + 0.5 + (h1(i + 31.0) - 0.5) * 0.5 - u) * L, R = mix(0.11, 0.2, vB.x) * (0.55 + 0.75 * h), cx = (h1(i + 57.0) - 0.5) * 0.5; float d = length(vec2(x - cx, o)); float rim = 1.0 - smoothstep(px, px * 2.0 + 0.02, abs(d - R * 0.86)), in_ = 1.0 - smoothstep(R * 0.8, R, d), hi = 1.0 - smoothstep(R * 0.14, R * 0.3, length(vec2(x - cx + R * 0.35, o - R * 0.35))); a = max(a, max(rim, max(in_ * 0.3, hi))); }
    a *= smoothstep(0.0, 0.3, m) * smoothstep(0.0, 0.3, D - m); c = mix(vec3(0.85, 1.0, 1.0), vec3(1.0, 0.9, 0.5), smoothstep(0.55, 1.0, vB.x)) * 1.1; }
  else { float R = length(q), px = fwidth(R) * 1.2; for (int j = 0; j < 2; j++) { float x = fract(uT * 0.6 + float(j) * 0.5 + vB.z), d = abs(R - mix(0.35, 0.97, x)); a = max(a, (1.0 - smoothstep(0.03 * (1.0 - x) + 0.004, 0.03 * (1.0 - x) + 0.004 + px, d)) * smoothstep(0.0, 0.15, x) * (1.0 - x)); } c = vec3(1.0, 0.88, 0.45) * 1.15; }
  a *= al; if (a < 0.006) discard; vec3 l = k < 0.5 || (k > 1.5 && k < 2.5) ? vL * 0.8 : vL; gl_FragColor = vec4((c * l * vFog.w + vFog.rgb) * a, a * occ);
}`;
export class Marks {
  private a = new Float32Array(CAP * F); private n = 0; private buf: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry(); private mesh: THREE.Mesh;
  constructor(e: Engine) {
    const p = new THREE.PlaneGeometry(2, 2, SEG, SEG), g = this.geo; g.index = p.index; g.setAttribute('position', p.getAttribute('position')); this.buf = new THREE.InstancedInterleavedBuffer(this.a, F); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 3; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = 0;
    const mat = (c: number) => fxMaterial(false, false, VERT(c), FRAG, { ...SURF_UNIFORMS, uT: T } as Record<string, THREE.IUniform>), casc = () => Math.max(2, e.q.cascades);
    this.mesh = new THREE.Mesh(g, mat(casc())); this.mesh.frustumCulled = false; this.mesh.renderOrder = 43; this.mesh.layers.set(LAYER.FX); e.scene.add(this.mesh); let was = casc(); e.onQuality(() => { if (casc() === was) return; was = casc(); (this.mesh.material as THREE.Material).dispose(); this.mesh.material = mat(was); });
  }
  /** 这一帧要它在，每帧都得叫。sx sy 半宽半长（米），rot 朝向，up 往镜头方向提几米免得被浪尖切掉 */
  add(kind: number, x: number, z: number, sx: number, sy: number, rot: number, al: number, a = 0, b = 0, c = 0, up = 0.35) {
    if (this.n >= CAP || al < 0.01) return; const o = this.n++ * F, A = this.a; A[o] = x; A[o + 1] = z; A[o + 2] = sx; A[o + 3] = sy; A[o + 4] = rot; A[o + 5] = kind; A[o + 6] = al; A[o + 7] = up; A[o + 8] = a; A[o + 9] = b; A[o + 10] = c; A[o + 11] = 0;
  }
  flush() { T.value = clock.now % 1000; this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * F); this.buf.needsUpdate = true; } this.n = 0; }
}
const T = { value: 0 };
