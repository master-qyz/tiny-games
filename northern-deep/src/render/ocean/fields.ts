// 跟随相机的动态场：波纹（高度、速度、梯度）与白沫场（白沫、荧光、湍流余迹、冰）。
// 中心按像素取整移动，历史整像素平移，不糊不抖。扰动用实例化小方片叠加进去，一次绘制画完全部。
import * as THREE from 'three';
import { Gpu, pass, rt } from './gpu';
import { SURF_UNIFORMS as S } from './surface';

const MAX = 192;
class Splat {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly data = new Float32Array(MAX * 4); readonly col = new Float32Array(MAX * 4); n = 0; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute;
  constructor(frag: string) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(this.data, 4); this.b = new THREE.InstancedBufferAttribute(this.col, 4); this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.a); g.setAttribute('iB', this.b);
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uC: { value: new THREE.Vector4() } }, vertexShader: 'in vec4 iA, iB; uniform vec4 uC; out vec2 q; out vec4 k; void main(){ q = position.xy; k = iB; vec2 p = (iA.xy + q * iA.z - uC.xy) * uC.z * 2.0; gl_Position = vec4(p, 0.0, 1.0); }', fragmentShader: `in vec2 q; in vec4 k; out vec4 o; void main(){ ${frag} }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false;
  }
  add(x: number, z: number, r: number, a: number, b: number, c: number, d: number) { if (this.n >= MAX) return; const i = this.n++ * 4; this.data[i] = x; this.data[i + 1] = z; this.data[i + 2] = r; this.col[i] = a; this.col[i + 1] = b; this.col[i + 2] = c; this.col[i + 3] = d; }
  draw(r: THREE.WebGLRenderer, cam: THREE.Camera, c: THREE.Vector4) { if (!this.n) return; this.a.needsUpdate = this.b.needsUpdate = true; this.mesh.geometry.instanceCount = this.n; (this.mesh.material.uniforms.uC!.value as THREE.Vector4).copy(c); r.render(this.mesh, cam); this.n = 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
class Field {
  rts: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]; cur = 0; cx = 0; cz = 0; init = false; readonly shift = new THREE.Vector2();
  constructor(readonly n: number, readonly size: number) { this.rts = [rt(n, n), rt(n, n)]; }
  get tex() { return this.rts[this.cur]!.texture; }
  move(x: number, z: number) { const t = this.size / this.n, nx = Math.round(x / t) * t, nz = Math.round(z / t) * t; this.shift.set(Math.round((nx - this.cx) / t), Math.round((nz - this.cz) / t)); if (!this.init) { this.shift.set(1e5, 1e5); this.init = true; } this.cx = nx; this.cz = nz; }
}
export class Fields {
  rip: Field; fld: Field; private mRip: THREE.ShaderMaterial; private mFld: THREE.ShaderMaterial; private sR = new Splat('float d = dot(q, q); if (d >= 1.0) discard; float g = 1.0 - d; o = vec4(k.x * g * g * (1.0 - 3.0 * d), 0.0, 0.0, 0.0);');
  private sF = new Splat('float d = dot(q, q); if (d >= 1.0) discard; float g = 1.0 - d; o = vec4(k.xyz * g * sqrt(g), k.w * min(1.0, g * 3.0));'); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  /** CPU 记住冰面印章，让船在冰上不再随短浪晃 */
  readonly iceList: { x: number; z: number; r: number; a: number }[] = [];
  private tv = new THREE.Vector4(); private act = 0; private actF = 0; glow = 0;
  constructor(private g: Gpu, n: number) {
    this.rip = new Field(n, n * 0.34); this.fld = new Field(n * 2, n * 2 * 0.62);
    const head = (N: number) => `precision highp float; precision highp int; uniform highp sampler2D tP; uniform vec2 uS; uniform float uDt; out vec4 o; const int N = ${N};
      vec4 at(ivec2 q) { q += ivec2(uS); if (q.x < 0 || q.y < 0 || q.x >= N || q.y >= N) return vec4(0.0); return texelFetch(tP, q, 0); }`;
    // 波动方程：c≈2.6 m/s，边缘吸收；BA 顺手存梯度，着色时一次取样就有法线
    this.mRip = pass(`${head(n)} void main() { ivec2 q = ivec2(gl_FragCoord.xy); vec4 c = at(q); vec4 l = at(q + ivec2(-1, 0)), r = at(q + ivec2(1, 0)), b = at(q + ivec2(0, -1)), t = at(q + ivec2(0, 1));
      vec4 d1 = at(q + ivec2(-1, -1)), d2 = at(q + ivec2(1, 1)), d3 = at(q + ivec2(1, -1)), d4 = at(q + ivec2(-1, 1));
      float lap = (l.x + r.x + b.x + t.x) * 0.6667 + (d1.x + d2.x + d3.x + d4.x) * 0.16667 - c.x * 3.3333; const float dx = 0.34; float v = c.y + lap * (2.6 * 2.6 / (dx * dx)) * uDt; v *= exp(-uDt * 0.42);
      vec2 e = abs(gl_FragCoord.xy / float(N) - 0.5); float edge = 1.0 - smoothstep(0.42, 0.5, max(e.x, e.y)); float h = (c.x + v * uDt) * exp(-uDt * 0.1) * mix(0.9, 1.0, edge); h = clamp(h, -1.6, 1.6); if (abs(h) + abs(v) < 1e-5) h = v = 0.0;
      o = vec4(h, v * mix(0.9, 1.0, edge), (r.x - l.x) / (2.0 * dx), (t.x - b.x) / (2.0 * dx)); }`, { tP: { value: null }, uS: { value: this.rip.shift }, uDt: { value: 0 } });
    // 新沫散得快、薄沫留得久。R 白沫（快）G 荧光 B 余迹：白沫散后留下的平滑水道（很慢）A 冰
    this.mFld = pass(`${head(n * 2)} uniform vec4 uK; void main() { ivec2 q = ivec2(gl_FragCoord.xy); vec4 c = at(q), a = (at(q + ivec2(-1, 0)) + at(q + ivec2(1, 0)) + at(q + ivec2(0, -1)) + at(q + ivec2(0, 1))) * 0.25;
      vec3 m = mix(c.rgb, a.rgb, clamp(uDt * vec3(0.5, 0.8, 0.35), 0.0, 0.5)); m = min(m, vec3(1.05, 1.3, 1.0)); m.b = max(m.b, m.r * 0.9);
      m *= exp(-uDt * (uK.xyz + vec3(0.55, 1.1, 0.0) * m * m)); m = max(m - uDt * vec3(0.004, 0.01, 0.002), 0.0); float i = max(0.0, c.a * exp(-uDt * uK.w) - uDt * 0.002); o = vec4(m, i); }`, { tP: { value: null }, uS: { value: this.fld.shift }, uDt: { value: 0 }, uK: { value: new THREE.Vector4(0.075, 0.32, 0.03, 0.03) } });
  }
  disturb(x: number, z: number, r: number, s: number) { this.sR.add(x, z, Math.max(0.5, r * 1.5), -s, 0, 0, 0); if (this.glow) this.sF.add(x, z, Math.max(0.8, r * 1.35), 0, Math.min(0.9, Math.abs(s) * 1.4), 0, 0); this.act = 14; if (this.glow) this.actF = 60; }
  foam(x: number, z: number, r: number, a: number) { this.sF.add(x, z, Math.max(0.8, r), a, this.glow ? a * 0.8 : 0, a * 0.6, 0); this.actF = 90; }
  ice(x: number, z: number, r: number, a: number) {
    this.sF.add(x, z, r, 0, 0, 0, a); this.actF = 120; const hit = this.iceList.find((i) => Math.hypot(i.x - x, i.z - z) < Math.max(1, r * 0.35) && Math.abs(i.r - r) < r * 0.5);
    if (hit) { hit.a = Math.max(hit.a, a); hit.r = Math.max(hit.r, r); hit.x = x; hit.z = z; } else { if (this.iceList.length >= 24) this.iceList.sort((p, q) => q.a - p.a).pop(); this.iceList.push({ x, z, r, a }); }
  }
  iceAt = (x: number, z: number) => { let m = 0; for (const i of this.iceList) { const d = ((x - i.x) ** 2 + (z - i.z) ** 2) / (i.r * i.r); if (d < 1) m = Math.max(m, i.a * Math.min(1, (1 - d) * 3)); } return Math.min(1, m); };
  update(cx: number, cz: number, dt: number) {
    for (let i = this.iceList.length - 1; i >= 0; i--) { const it = this.iceList[i]!; it.a = Math.max(0, it.a * Math.exp(-dt * 0.03) - dt * 0.002); if (it.a < 0.02) this.iceList.splice(i, 1); }
    const run = (f: Field, m: THREE.ShaderMaterial, s: Splat, h: number) => { const p = f.rts[f.cur]!, d = f.rts[1 - f.cur]!; m.uniforms.tP!.value = p.texture; m.uniforms.uDt!.value = h; this.g.run(m, d); f.cur = 1 - f.cur; f.shift.set(0, 0); if (s.n) s.draw(this.g.r, this.cam, this.tv.set(f.cx, f.cz, 1 / f.size, 0)); };
    this.act -= dt; this.actF -= dt; // 无人扰动时整个场休眠，省两趟全屏
    if (this.act > 0) { this.rip.move(cx, cz); const n = dt > 0.022 ? 2 : 1; for (let i = 0; i < n; i++) run(this.rip, this.mRip, this.sR, Math.min(0.025, dt / n)); S.uRip.value = this.rip.tex; S.uRipB.value.set(this.rip.cx, this.rip.cz, 1 / this.rip.size, 1); } else S.uRipB.value.w = 0;
    if (this.actF > 0) { this.fld.move(cx, cz); run(this.fld, this.mFld, this.sF, dt); S.uFld.value = this.fld.tex; S.uFldB.value.set(this.fld.cx, this.fld.cz, 1 / this.fld.size, 1); } else S.uFldB.value.w = 0;
  }
  dispose() { for (const f of [this.rip, this.fld]) for (const r of f.rts) r.dispose(); this.sR.dispose(); this.sF.dispose(); this.mRip.dispose(); this.mFld.dispose(); }
}
