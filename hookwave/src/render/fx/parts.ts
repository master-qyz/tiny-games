// 粒子：参数写进数据纹理，位置由着色器按闭式公式算；CPU 只管生灭、排序与落水时刻。
// 每层一次绘制，叠加、半透明、受光、自发光混在一起按深度排好。
import * as THREE from 'three';
import { LAYER, type Quality } from '../shared';
import { DataTex, GLSL_LIGHT, GLSL_POP, GLSL_SOFT, fxMaterial, rnd, type C3 } from './core';

export const ORI = { bill: 0, vel: 1, flat: 2, up: 3, plane: 4 } as const;
const T = 9;
/** 一颗粒子的全部参数。emit 时每颗重置，再套上预设 */
export class Q {
  x = 0; y = 0; z = 0; t0 = 0; vx = 0; vy = 0; vz = 0; life = 1;
  /** 重力加速度（向下为正）、阻力、湍流幅度（米）、湍流空间频率 */
  g = 0; drag = 0; turb = 0; tf = 0.6;
  s0 = 0.2; s1 = 0.2; /** 沿速度拉长（秒） */ stretch = 0; /** 宽高比 */ asp = 1;
  c0: C3 = [1, 1, 1]; c1: C3 | null = null; a = 1;
  /** 0 受光 1 自发光；occl 0 叠加 1 遮挡 */ glow = 0; occl = 1;
  tex = 0; ori = 0; rot = 0; spin = 0;
  /** 消散：0 纯淡出 1 按 B 通道侵蚀 */ ero = 0; fin = 0.05; fout = 0.6;
  /** 贴海面柔化的高度，-999 为不用 */ floor = -999;
  /** 绕 (x+cx, z+cz) 的竖轴角速度 */ swirl = 0; cx = 0; cz = 0; /** 尺寸曲线：1 线性，<1 先快后慢；负数为「弹出」：在 -ease 这么一段寿命里冲过头再回到 s1 */ ease = 0.5;
  /** 朝向法线（ori=plane），存进速度槽，故此时不移动 */
  /** 遇海面即灭：1 从上落下 -1 从下浮起 0 不管 */ sea = 0; /** 落水时溅小涟漪的概率 */ drip = 0;
}
const BASE = new Q();
const VERT = /* glsl */ `
precision highp float; precision highp int;
in float aId; uniform highp sampler2D uData; uniform float uNow; uniform vec2 uRes; uniform int uPer;
out vec2 vUv; out vec4 vC; out vec4 vM; out vec4 vFog; out vec3 vHi; out vec4 vX;
${GLSL_LIGHT}
void main() {
  int id = int(aId + 0.5); ivec2 b = ivec2((id % uPer) * ${T}, id / uPer);
  vec4 a0 = texelFetch(uData, b, 0), a1 = texelFetch(uData, b + ivec2(1, 0), 0), a2 = texelFetch(uData, b + ivec2(2, 0), 0), a3 = texelFetch(uData, b + ivec2(3, 0), 0), a4 = texelFetch(uData, b + ivec2(4, 0), 0), a5 = texelFetch(uData, b + ivec2(5, 0), 0), a6 = texelFetch(uData, b + ivec2(6, 0), 0), a7 = texelFetch(uData, b + ivec2(7, 0), 0), a8 = texelFetch(uData, b + ivec2(8, 0), 0);
  float t = uNow - a0.w, x = t / a1.w; vUv = uv; vX = vec4(0.0);
  if (t < 0.0 || x > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vM = vFog = vec4(0.0); vHi = vec3(0.0); return; }
  float ori = floor(a6.x / 64.0), layer = a6.x - ori * 64.0;
  float k = max(a2.y, 1e-3), e = exp(-k * t), f1 = (1.0 - e) / k; vec3 g = vec3(0.0, -a2.x, 0.0);
  vec3 v = a1.xyz * e + g * f1, p = a0.xyz; if (ori < 3.5) p += a1.xyz * f1 + g * (t - f1) / k;
  if (a8.x != 0.0) { vec2 c = a0.xz + a8.yz, d = p.xz - c; float an = a8.x * t, cs = cos(an), sn = sin(an); p.xz = c + vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs); v.xz = vec2(v.x * cs - v.z * sn, v.x * sn + v.z * cs) + vec2(-d.y, d.x) * a8.x; }
  if (a2.z != 0.0) { vec3 w = p * a2.w + vec3(0.0, -t * 0.9, t * 0.35) + a6.w * 0.9; p += a2.z * sqrt(x) * (vec3(sin(w.y * 2.1 + w.z), 0.6 * sin(w.z * 1.7 + w.x), sin(w.x * 1.9 + w.y)) + 0.5 * vec3(sin(w.z * 4.3 + 1.0), 0.6 * sin(w.x * 4.7), sin(w.y * 4.1 + 2.0))); }
  float bk = clamp(x / max(-a8.w, 1e-3), 0.0, 1.0) - 1.0, sx = a8.w < 0.0 ? 1.0 + 3.1 * bk * bk * bk + 2.1 * bk * bk : pow(x, a8.w), s = mix(a3.x, a3.y, sx), fin = floor(a7.z) * 0.001, fout = fract(a7.z);
  float al = a4.w * (fin > 0.0 ? smoothstep(0.0, fin, x) : 1.0);
  float er = a7.y > 0.0 ? smoothstep(fout, 1.0, x) * a7.y : 0.0; al *= a7.y > 0.0 ? 1.0 : 1.0 - smoothstep(fout, 1.0, x);
  float rot = a6.y + a6.z * t; vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), X, Y; vec2 q = position.xy; vec3 vd = p - uCam; float dist = length(vd); vd /= max(dist, 1e-3);
  if (ori < 0.5) { float c = cos(rot), n = sin(rot); X = (cr * c + cu * n) * s * a3.w; Y = (cu * c - cr * n) * s; }
  else if (ori < 1.5) { float sp = length(v); vec3 d = sp > 1e-3 ? v / sp : cu; X = cross(d, vd); float sl = length(X); X = X / max(sl, 0.05) * s * a3.w; Y = d * (s + sp * a3.z * 0.5) * mix(max(sl, 0.25), 1.0, 0.5); }
  else if (ori < 2.5) { float c = cos(rot), n = sin(rot); X = vec3(c, 0.0, n) * s * a3.w; Y = vec3(n, 0.0, -c) * s; }
  else if (ori < 3.5) { vec3 h = normalize(vec3(vd.z, 0.0, -vd.x)); X = -h * s * a3.w; Y = vec3(0.0, s, 0.0); p.y += 0.0; }
  else { vec3 n = normalize(a1.xyz), r = normalize(cross(abs(n.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), n)), u2 = cross(n, r); float c = cos(rot), m = sin(rot); X = (r * c + u2 * m) * s * a3.w; Y = (u2 * c - r * m) * s; }
  // 细小的水珠、火星在屏幕上不到一个像素时放大并压低透明度，避免闪烁
  float px = s * abs(a3.w) * projectionMatrix[1][1] * uRes.y * 0.5 / max(dist, 0.1); if (ori < 1.5 && px < 0.9) { float kx = 0.9 / max(px, 0.02); X *= kx; if (ori < 0.5) Y *= kx; al /= min(kx * (ori < 0.5 ? kx : 1.0), 12.0); }
  vec3 wp = p + X * q.x + Y * q.y; if (ori == 2.0) wp += -vd * min(0.12 + s * 0.12, dist * 0.2); // 平贴水面的向镜头略提，免得被小浪切开
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  float gl = a5.w; vec3 c = mix(a4.rgb, a5.rgb, x), L = fxLight(p, 1.0);
  // 初速方向就是水花团的外法线：向阳一侧亮、背阴一侧偏冷，团块才有体积
  if (gl < 0.99 && ori < 1.5) { float v0 = length(a1.xyz); if (v0 > 0.2) { float nl = dot(a1.xyz / v0, uSunDir) * 0.5 + 0.5; L *= mix(vec3(0.6, 0.66, 0.74), vec3(1.16, 1.13, 1.08), nl); } } vFog = fxFog(p);
  vC = vec4(c * mix(L, vec3(uGain), gl) * fxComp(p), al); vM = vec4(a7.x, er, gl, layer); vHi = uSunCol * (0.5 * (1.0 - gl)) * vFog.w * clamp(max(c.r, max(c.g, c.b)) * 1.4 - 0.25, 0.0, 1.0); // 墨、烟、血不该有水光
  float near_ = smoothstep(0.15, 0.4 + s * 0.8, dist); vC.a *= near_; vX = vec4(-(viewMatrix * vec4(wp, 1.0)).z, clamp(s * 0.9, 0.06, 6.0), a7.w > -900.0 ? wp.y - a7.w : 9.0, max(s * 0.45, 0.05));
}`;
const FRAG = /* glsl */ `
precision highp float; precision mediump sampler2DArray;
in vec2 vUv; in vec4 vC; in vec4 vM; in vec4 vFog; in vec3 vHi; in vec4 vX; uniform sampler2DArray uAtlas; uniform float uNow;
${GLSL_SOFT}
${GLSL_POP}
void main() {
  vec2 uv = vUv; if (vM.w == 15.0) { float b = 1.0 - uv.y; uv.x += 0.085 * sin(uv.y * 5.0 + uNow * 11.0 + vC.r * 9.0) * b * b; } // 鱼灵摆尾
  vec4 s = texture(uAtlas, vec3(uv, vM.w)); float a = s.r * vC.a;
  if (vM.y > 0.0) { float e = vM.y * 1.12; a *= smoothstep(e - 0.12, e, s.b); }
  if (a < 0.004) discard;
  a *= smoothstep(0.0, vX.w, vX.z); a *= fxSoft(vX.x, vX.y);
  // 自发光的核心往白里走，边缘保持本色；直接整体提亮会被色调映射洗成一片奶白
  vec3 c = vC.rgb * mix(0.5 + 0.62 * s.g, 0.5 + 0.85 * s.g, vM.z) + vHi * s.a; c += vM.z * s.g * s.g * s.g * max(vC.r, max(vC.g, vC.b)) * vec3(0.2, 0.26, 0.12); if (popL(vM.w)) c = popCol(s, vC.rgb);
  float oc = vM.x; if (vM.w == 11.0) { float h = s.g; c = vC.rgb * (0.35 + 0.8 * h) + vC.r * vec3(1.3, 0.85, 0.06) * h * h * h; oc *= 0.65 + 0.35 * h; } // 焰：梢头暗红半透，焰心转黄
  gl_FragColor = vec4((c * vFog.w + vFog.rgb * oc) * a, a * oc);
}`;

export class Particles {
  private d: DataTex; private free: number[] = []; private alive: Int32Array; private nAlive = 0; private under: Uint8Array;
  private keys: Uint16Array; private ord: Uint16Array; private bin = new Uint32Array(1026); meshes: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; ids: THREE.InstancedBufferAttribute }[] = [];
  /** 落水回调：小涟漪、小水花 */ onDrip: ((x: number, y: number, z: number, s: number, t: number) => void) | null = null;
  /** 只计活着的 */ get count() { return this.nAlive; }
  constructor(scene: THREE.Object3D, readonly cap: number, q: Quality, private sea: (x: number, z: number) => number) {
    this.d = new DataTex(T, cap); this.alive = new Int32Array(cap); this.under = new Uint8Array(cap); this.keys = new Uint16Array(cap); this.ord = new Uint16Array(cap);
    for (let i = cap - 1; i >= 0; i--) this.free.push(i);
    const quad = new THREE.PlaneGeometry(2, 2);
    for (const under of [false, true]) {
      const geo = new THREE.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.getAttribute('position')); geo.setAttribute('uv', quad.getAttribute('uv'));
      const ids = new THREE.InstancedBufferAttribute(new Uint16Array(cap), 1); ids.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aId', ids); geo.instanceCount = 0;
      const m = fxMaterial(under, q.level !== 'low', VERT, FRAG, { uData: { value: this.d.tex }, uPer: { value: this.d.perRow } }), mesh = new THREE.Mesh(geo, m);
      mesh.frustumCulled = false; mesh.renderOrder = under ? 60 : 50; mesh.layers.set(under ? LAYER.WORLD : LAYER.FX); mesh.visible = false; scene.add(mesh); this.meshes.push({ mesh, geo, ids });
    }
  }
  setSoft(on: boolean) { const m = this.meshes[0]!.mesh.material as THREE.ShaderMaterial; if (on) m.defines.SOFT = 1; else delete m.defines.SOFT; m.needsUpdate = true; }
  private py(q: Q, t: number) { const k = Math.max(q.drag, 1e-3), f = (1 - Math.exp(-k * t)) / k; return q.y + q.vy * f - (q.g * (t - f)) / k; }
  add(q: Q, now: number, under: boolean) {
    if (q.sea) { // 预先解出碰到海面的时刻；落点处的海面高度取两次就够近
      const k = Math.max(q.drag, 1e-3), xz = (t: number) => { const f = (1 - Math.exp(-k * t)) / k; return this.sea(q.x + q.vx * f, q.z + q.vz * f); };
      let h = xz(0) , hit = -1; const sg = q.sea;
      for (let pass = 0; pass < 2; pass++) { let a = 0, b = -1; for (let i = 1; i <= 10; i++) { const t = (q.life * i) / 10; if ((this.py(q, t) - h) * sg < 0 && (i > 1 || (this.py(q, t * 0.5) - h) * sg < 0)) { b = t; break; } a = t; } if (b < 0) { hit = -1; break; } for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if ((this.py(q, m) - h) * sg < 0) b = m; else a = m; } hit = b; h = xz(hit); }
      if (hit >= 0) { q.life = Math.max(hit, 0.03); q.fout = Math.max(q.fout, 0.92); if (q.drip > 0 && rnd() < q.drip && this.onDrip) { const f = (1 - Math.exp(-k * hit)) / k; this.onDrip(q.x + q.vx * f, h, q.z + q.vz * f, q.s0, now + q.t0 + hit); } }
    }
    if (!under && q.floor < -900 && q.ori < 2 && q.s1 > 0.25) q.floor = this.sea(q.x, q.z) - 0.04; // 大片子插进海面会露出一条死直的切线，贴水处一律柔化
    const i = this.free.pop(); if (i === undefined) return -1;
    this.write(i, q, now); this.under[i] = under ? 1 : 0; this.alive[this.nAlive++] = i; return i;
  }
  private write(i: number, q: Q, now: number) {
    const o = this.d.off(i), a = this.d.data, c1 = q.c1 ?? q.c0;
    a[o] = q.x; a[o + 1] = q.y; a[o + 2] = q.z; a[o + 3] = now + q.t0; a[o + 4] = q.vx; a[o + 5] = q.vy; a[o + 6] = q.vz; a[o + 7] = q.life;
    a[o + 8] = q.g; a[o + 9] = q.drag; a[o + 10] = q.turb; a[o + 11] = q.tf; a[o + 12] = q.s0; a[o + 13] = q.s1; a[o + 14] = q.stretch; a[o + 15] = q.asp;
    a[o + 16] = q.c0[0]; a[o + 17] = q.c0[1]; a[o + 18] = q.c0[2]; a[o + 19] = q.a; a[o + 20] = c1[0]; a[o + 21] = c1[1]; a[o + 22] = c1[2]; a[o + 23] = q.glow;
    a[o + 24] = q.tex + q.ori * 64; a[o + 25] = q.rot; a[o + 26] = q.spin; a[o + 27] = rnd() * 7;
    a[o + 28] = q.occl; a[o + 29] = q.ero; a[o + 30] = Math.floor(q.fin * 1000) + Math.min(q.fout, 0.99); a[o + 31] = q.floor; a[o + 32] = q.swirl; a[o + 33] = q.cx; a[o + 34] = q.cz; a[o + 35] = q.ease;
    this.d.touch(i);
  }
  update(now: number, cam: THREE.PerspectiveCamera) {
    const a = this.d.data, e = cam.matrixWorld.elements, fx = -e[8]!, fy = -e[9]!, fz = -e[10]!, cx = e[12]!, cy = e[13]!, cz = e[14]!; let n = 0, m0 = 0; const ord = this.ord, K = this.keys, bin = this.bin; bin.fill(0);
    for (let j = 0; j < this.nAlive; j++) {
      const i = this.alive[j]!, o = this.d.off(i), t = now - a[o + 3]!, life = a[o + 7]!;
      if (t > life) { this.free.push(i); continue; }
      this.alive[n++] = i; if (t < 0) { K[i] = 65535; continue; }
      let x = a[o]!, y = a[o + 1]!, z = a[o + 2]!; if (a[o + 24]! < 256) { const k = Math.max(a[o + 9]!, 1e-3), f = (1 - Math.exp(-k * t)) / k; x += a[o + 4]! * f; y += a[o + 5]! * f - (a[o + 8]! * (t - f)) / k; z += a[o + 6]! * f; }
      const dp = (x - cx) * fx + (y - cy) * fy + (z - cz) * fz; if (dp < -8) { K[i] = 65535; continue; } const b = 1023 - Math.min(1023, Math.max(0, Math.floor(Math.log(Math.max(dp, 0.5) * 2) * 114))); K[i] = b; bin[b + 1]!++; m0++;
    }
    this.nAlive = n; for (let b = 0; b < 1024; b++) bin[b + 1]! += bin[b]!; // 按对数深度计数排序：稳定，不分配内存，同桶内保持出生次序，不会闪跳
    for (let j = 0; j < n; j++) { const i = this.alive[j]!, k = K[i]!; if (k < 65535) ord[bin[k]!++] = i; }
    let c0 = 0, c1 = 0; const A = this.meshes[0]!, B = this.meshes[1]!;
    for (let j = 0; j < m0; j++) { const i = ord[j]!; if (this.under[i]) B.ids.array[c1++] = i; else A.ids.array[c0++] = i; }
    for (const [m, c] of [[A, c0], [B, c1]] as const) { m.geo.instanceCount = c; m.mesh.visible = c > 0; if (c) { m.ids.clearUpdateRanges(); m.ids.addUpdateRange(0, c); m.ids.needsUpdate = true; } }
    this.d.flush();
  }
  clear() { for (let j = 0; j < this.nAlive; j++) this.free.push(this.alive[j]!); this.nAlive = 0; }
  dispose() { for (const m of this.meshes) { m.mesh.removeFromParent(); m.geo.dispose(); (m.mesh.material as THREE.Material).dispose(); } this.d.tex.dispose(); }
}
export const resetQ = (q: Q) => { Object.assign(q, BASE); return q; };
