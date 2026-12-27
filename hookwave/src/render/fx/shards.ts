// 网格碎片：冰棱、石棱、碎块、金鳞、竹叶、木片。同一套六棱环拓扑在顶点着色器里变形成各种形状，一次绘制。
// 不透明（写深度），所以能互相正确遮挡；消失靠缩小而不是淡出。
import * as THREE from 'three';
import { LAYER, type Quality } from '../shared';
import { GLSL_LIGHT, fxMaterial, rnd, type C3 } from './core';

export const SH = { crystal: 0, rock: 1, chunk: 2, scale: 3, leaf: 4, plank: 5, paper: 6 } as const;
export class H {
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0; t0 = 0; life = 1.5; g = 9.8; drag = 0.2;
  /** 朝向：+y 轴指向 (ax,ay,az)，再绕自身转 roll */ ax = 0; ay = 1; az = 0; roll = 0; /** 每秒翻滚 */ spin = 0;
  /** 长、粗 */ len = 0.5; wid = 0.12; kind = 0; c: C3 = [0.7, 0.85, 0.95]; glow = 0;
  /** 生长用时（从 0 长到 1，略过头再回） */ grow = 0; /** 消失用时占比 */ fade = 0.25;
  /** 静置多久后开始受力（先长出来、再炸开） */ hold = 0; flutter = 0; seaDie = true; /** 撞水溅花 */ splash = 0;
}
const BASE = new H(), F = 24;
const VERT = /* glsl */ `
precision highp float;
in vec4 a0; in vec4 a1; in vec4 a2; in vec4 a3; in vec4 a4; in vec4 a5;
out vec3 vWp; out vec4 vC; out vec4 vM; out vec4 vFog; out vec3 vL; out vec3 vO; out vec3 vG;
${GLSL_LIGHT}
float hs(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + a4.y * 7.13) * 43758.5453); }
void main() {
  // position.x 角度 0..1；position.y 环号 0..5（0 与 5 为两极）
  float th = position.x * 6.2831853, j = position.y, K = a4.x, R = 0.0, Y = 0.0; float id = floor(position.x * 6.0 + 0.5); id = mod(id, 6.0);
  if (K < 0.5) { R = j < 0.5 ? 0.0 : j < 1.5 ? 0.62 : j < 2.5 ? 1.0 : j < 3.5 ? 0.9 : j < 4.5 ? 0.72 : 0.0; Y = j < 0.5 ? 0.0 : j < 1.5 ? 0.0 : j < 2.5 ? 0.16 : j < 3.5 ? 0.62 : j < 4.5 ? 0.74 + 0.1 * hs(vec2(id, 1.0)) : 1.0; R *= 0.85 + 0.3 * hs(vec2(id, 9.0)); }
  else if (K < 1.5) { R = j < 0.5 ? 0.0 : j < 1.5 ? 1.0 : j < 2.5 ? 0.78 : j < 3.5 ? 0.5 : j < 4.5 ? 0.24 : 0.0; Y = j < 1.5 ? 0.0 : j < 2.5 ? 0.24 : j < 3.5 ? 0.55 : j < 4.5 ? 0.82 : 1.0; R *= 0.6 + 0.8 * hs(vec2(id, j)); Y += (j > 1.5 && j < 4.5) ? 0.14 * (hs(vec2(id, j + 9.0)) - 0.5) : 0.0; }
  else if (K < 2.5) { R = j < 0.5 || j > 4.5 ? 0.0 : j < 1.5 ? 0.7 : j < 3.5 ? 1.0 : 0.66; Y = j * 0.2; R *= 0.65 + 0.6 * hs(vec2(id, j)); Y += 0.12 * (hs(vec2(id, j + 5.0)) - 0.5); }
  else if (K < 3.5) { R = j < 0.5 || j > 4.5 ? 0.0 : 1.0; Y = j < 2.5 ? 0.46 : 0.54; R = j < 0.5 || j > 4.5 ? 0.0 : j < 1.5 || j > 3.5 ? 0.86 : 1.0; }
  else if (K < 4.5) { R = j < 0.5 || j > 4.5 ? 0.0 : j < 1.5 ? 0.6 : j < 2.5 ? 1.0 : j < 3.5 ? 0.82 : 0.4; Y = j * 0.2; }
  else { R = j < 0.5 || j > 4.5 ? 0.0 : 1.0; Y = j < 1.5 ? 0.0 : j < 2.5 ? 0.33 : j < 3.5 ? 0.66 : 1.0; Y += (j < 1.5 ? -0.06 : j > 3.5 ? 0.1 : 0.0) * hs(vec2(id, 3.0)); }
  if (K > 5.5) { R = j < 0.5 || j > 4.5 ? 0.0 : 1.0; Y = j < 2.5 ? 0.0 : 1.0; }
  vec3 p = vec3(cos(th) * R, Y, sin(th) * R);
  if (K > 2.5 && K < 3.5) { // 鱼鳞：根部收窄、外缘圆，薄片微拱
    p = vec3(p.x * a3.w * (p.z > 0.3 ? 1.12 : p.z < -0.3 ? 0.42 : 0.96), (Y - 0.5) * a3.w * 0.16 + a3.w * (0.42 * (1.0 - p.x * p.x) - 0.16 * p.z * p.z) - 0.2 * a3.w, p.z * a2.w); }
  else { if (K > 3.5 && K < 4.5) { p.z = p.z * 0.1 + 0.16 * abs(p.x) + 0.25 * (Y - 0.5) * (Y - 0.5); } else if (K > 5.5) { p.z *= 0.02; p.x += 0.3 * sin(Y * 3.0); p.z += 0.35 * sin(Y * 3.0 + a4.y); } else if (K > 4.5) p.z *= 0.32; p.xz *= a3.w; p.y *= a2.w; if (K > 1.5) p.y -= 0.5 * a2.w; }
  vO = vec3(position.x, Y, j); vec3 wp = a0.xyz + a1.xyz * p.x + a2.xyz * p.y + a3.xyz * p.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); vWp = wp; vC = a5; vM = a4; vG = fxComp(wp); vL = fxLight(wp, 0.0); vFog = fxFog(wp);
}`;
const FRAG = /* glsl */ `
precision highp float;
in vec3 vWp; in vec4 vC; in vec4 vM; in vec4 vFog; in vec3 vL; in vec3 vO; in vec3 vG; uniform vec3 uCam, uSunDir, uSunCol, uSkyAmb, uGndAmb; uniform float uGain;
void main() {
  vec3 n = normalize(cross(dFdx(vWp), dFdy(vWp))), v = normalize(vWp - uCam); if (dot(n, v) > 0.0) n = -n;
  float nl = dot(n, uSunDir), K = vM.x, fr = pow(1.0 - max(dot(n, -v), 0.0), 4.0); vec3 rf = reflect(v, n), h = normalize(uSunDir - v); vec3 env = mix(uGndAmb * 0.6, uSkyAmb * 1.3, smoothstep(-0.35, 0.5, rf.y)); vec3 amb = mix(uGndAmb, uSkyAmb, n.y * 0.5 + 0.5); vec3 c;
  if (K < 0.5 || (K < 2.5 && K > 1.5 && vC.b > vC.r * 1.15)) { // 冰：透光、棱面高光、根部深
    float back = pow(max(dot(v, uSunDir), 0.0), 3.0), th = 1.0 - 0.6 * smoothstep(0.0, 0.7, vO.y); c = vC.rgb * (amb * 0.5 + uSunCol * 0.32 * (0.1 + 0.75 * max(nl, 0.0) + 0.3 * max(-nl, 0.0) + back)) * mix(vec3(1.0), vec3(0.22, 0.58, 0.78), th * 0.85) + env * (0.05 + 0.7 * fr) + uSunCol * pow(max(dot(rf, uSunDir), 0.0), 90.0) * 1.4;
    float ex = abs(fract(vO.x * 6.0) - 0.5) * 2.0, ew = fwidth(vO.x * 6.0) * 1.6 + 0.03; c += (amb * 0.7 + uSunCol * 0.22) * smoothstep(1.0 - ew, 1.0, ex) * vec3(0.75, 0.95, 1.0); }
  else if (K < 2.5) c = vC.rgb * (amb + uSunCol * 0.318 * max(nl, 0.0)) + env * fr * 0.12;
  else if (K < 3.5) { float r = 0.5 + 0.5 * sin(length(vec2(vO.x - 0.5, vO.z)) * 9.0); c = vC.rgb * (env * 1.1 + uSunCol * (0.12 * max(nl, 0.0) + 1.3 * pow(max(dot(rf, uSunDir), 0.0), 24.0)) + 0.05) * (0.8 + 0.3 * r); }
  else if (K > 5.5) { c = vC.rgb * (amb * 0.8 + uSunCol * (0.24 * abs(nl) + 0.1) + 0.12) + uSunCol * pow(max(dot(rf, uSunDir), 0.0), 18.0) * 0.5; }
  else { float tr = max(-nl, 0.0) * 0.5; c = vC.rgb * (amb + uSunCol * 0.318 * (max(nl, 0.0) + (K < 4.5 ? tr : 0.0))) + uSunCol * pow(max(dot(n, h), 0.0), 30.0) * 0.08; }
#ifdef UNDER
  c *= vL / max(uSunCol * 0.27 + uSkyAmb * 0.7 + uGndAmb * 0.3, vec3(1e-3));
#endif
  c = (c + vC.rgb * vM.z * uGain * (0.35 + 0.65 * fr + 0.4 * vO.y)) * vG; gl_FragColor = vec4(c * vFog.w + vFog.rgb, 1.0);
}`;
interface Live extends H { t: number; under: boolean; rx: number; rz: number }
export class Shards {
  private list: Live[] = []; private pool: Live[] = []; meshes: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; buf: THREE.InstancedInterleavedBuffer }[] = [];
  onSplash: ((x: number, y: number, z: number, v: number) => void) | null = null; private last = 0;
  constructor(scene: THREE.Object3D, readonly cap: number, _q: Quality, private sea: (x: number, z: number) => number) {
    const pos: number[] = [], idx: number[] = []; for (let j = 0; j < 6; j++) for (let i = 0; i <= 6; i++) pos.push(i / 6, j, 0);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const a = j * 7 + i, b = a + 7; if (j > 0) idx.push(a, b, a + 1); if (j < 4) idx.push(a + 1, b, b + 1); }
    for (const under of [false, true]) {
      const geo = new THREE.InstancedBufferGeometry(); geo.setIndex(idx); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * F), F); buf.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < 6; i++) geo.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)); geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, fxMaterial(under, false, VERT, FRAG, {}, { transparent: under ? false : true, depthWrite: true, blending: THREE.NoBlending })); mesh.frustumCulled = false; mesh.renderOrder = 40; mesh.layers.set(under ? LAYER.WORLD : LAYER.FX); mesh.visible = false; scene.add(mesh); this.meshes.push({ mesh, geo, buf });
    }
  }
  get count() { return this.list.length; }
  add(h: H, now: number, under: boolean) { const o = this.list.length >= this.cap ? this.list.shift()! : (this.pool.pop() ?? (new H() as Live)); Object.assign(o, h); o.t = now + h.t0; o.under = under; o.rx = rnd() * 6.28; o.rz = rnd() * 6.28; if (o.spin === 0 && o.kind === SH.scale) o.spin = 6; this.list.push(o); }
  update(now: number) {
    const dt = Math.min(0.05, Math.max(0, now - this.last)); this.last = now; let n = 0; const cnt = [0, 0];
    for (const h of this.list) {
      const t = now - h.t; if (t > h.life) { this.pool.push(h); continue; }
      if (t >= h.hold && t > 0) { const f = Math.exp(-h.drag * dt); h.vx *= f; h.vz *= f; h.vy = h.vy * f - h.g * dt; h.x += h.vx * dt + (h.flutter ? Math.sin(now * 5 + h.rx) * h.flutter * dt : 0); h.y += h.vy * dt; h.z += h.vz * dt + (h.flutter ? Math.cos(now * 4.3 + h.rz) * h.flutter * dt : 0); h.roll += h.spin * dt; if (h.spin) { const s = h.spin * dt * 0.7, c = Math.cos(s), q = Math.sin(s), a = Math.sin(h.rx), b = Math.cos(h.rx), ax = h.ax * c + b * h.ay * q, ay = h.ay * c - (b * h.ax + a * h.az) * q, az = h.az * c + a * h.ay * q, l = Math.hypot(ax, ay, az) || 1; h.ax = ax / l; h.ay = ay / l; h.az = az / l; }
        if (h.seaDie && !h.under && h.vy < 0) { const s = this.sea(h.x, h.z); if (h.y < s - h.len * 0.3) { if (h.splash > 0) this.onSplash?.(h.x, s, h.z, h.splash); this.pool.push(h); continue; } } }
      this.list[n++] = h; if (t < 0) continue;
      let s = 1; if (h.grow > 0) { const x = Math.min(1, t / h.grow), y = x - 1; s = 1 + 2.4 * y * y * y + 1.4 * y * y; } const rest = (h.life - t) / (h.life * h.fade); let w = 1; if (rest < 1) { w = Math.max(0, rest); w = w * w * (3 - 2 * w); s *= h.kind === SH.crystal || h.kind === SH.rock ? 0.4 + 0.6 * w : w; }
      const k = h.under ? 1 : 0, M = this.meshes[k]!; if (cnt[k]! >= this.cap) continue; const a = M.buf.array as Float32Array; let o = cnt[k]!++ * F;
      // 轴系：Y 为碎片长轴
      const ux = h.ax, uy = h.ay, uz = h.az; let px = uy, py = -ux, pz = 0, l = Math.hypot(px, py); if (l < 0.05) { px = 1; py = 0; pz = 0; l = 1; } px /= l; py /= l; const qx = uy * pz - uz * py, qy = uz * px - ux * pz, qz = ux * py - uy * px, c = Math.cos(h.roll), d = Math.sin(h.roll);
      a[o++] = h.x; a[o++] = h.y; a[o++] = h.z; a[o++] = 0; a[o++] = px * c + qx * d; a[o++] = py * c + qy * d; a[o++] = pz * c + qz * d; a[o++] = 0; a[o++] = ux; a[o++] = uy; a[o++] = uz; a[o++] = h.len * s; a[o++] = qx * c - px * d; a[o++] = qy * c - py * d; a[o++] = qz * c - pz * d; a[o++] = h.wid * w * Math.min(1, s * 1.4);
      a[o++] = h.kind; a[o++] = h.rx; a[o++] = h.glow; a[o++] = 0; a[o++] = h.c[0]; a[o++] = h.c[1]; a[o++] = h.c[2]; a[o++] = 1;
    }
    this.list.length = n; this.meshes.forEach((M, k) => { const c = cnt[k]!; M.geo.instanceCount = c; M.mesh.visible = c > 0; if (c) { M.buf.clearUpdateRanges(); M.buf.addUpdateRange(0, c * F); M.buf.needsUpdate = true; } });
  }
  clear() { this.pool.push(...this.list); this.list.length = 0; }
  dispose() { for (const m of this.meshes) { m.mesh.removeFromParent(); m.geo.dispose(); (m.mesh.material as THREE.Material).dispose(); } }
}
export const resetH = (h: H) => { Object.assign(h, BASE); return h; };
