// GPU 海浪：多级联横向拼在一张图集里一起做 Stockham FFT（基 8 / 16，每方向只要两趟），
// 最后逐级联写入数组纹理（位移、坡度 + 雅可比 + 积累白沫）并生成 mip。
import * as THREE from 'three';
import { TAU } from '../../core/math';
import { Gpu, pass, rt, rtArray, type Uni } from './gpu';
import { CASC_L, CASC_ROT, DW, GLSL_SPEC, PERIOD, cascadeBands, gaussAt, type SpecParams } from './spectrum';

const HEAD = 'precision highp float; precision highp int; precision highp sampler2D;\n';
const RADIX: Record<number, [number, number]> = { 64: [8, 8], 128: [8, 16], 256: [16, 16] };
export class GpuWaves {
  readonly L: number[]; readonly out: [THREE.WebGLArrayRenderTarget, THREE.WebGLArrayRenderTarget];
  private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private h0: THREE.WebGLRenderTarget; private noise: THREE.DataTexture;
  private mH0: THREE.ShaderMaterial; private mSpec: THREE.ShaderMaterial; private mFft: THREE.ShaderMaterial[]; private mRes: THREE.ShaderMaterial; private cur = 0; private dirty = true;
  readonly bands: [number, number][];
  constructor(private g: Gpu, readonly n: number, readonly count: number, aniso: number) {
    const N = n, C = count, type = g.f32 ? THREE.FloatType : THREE.HalfFloatType; this.L = CASC_L.slice(0, C); this.bands = cascadeBands(N, C);
    this.a = rt(N * C, N, { type, count: 2, linear: false }); this.b = rt(N * C, N, { type, count: 2, linear: false }); this.h0 = rt(N * C, N, { type, linear: false });
    const o = { count: 2, repeat: true, mips: true, aniso } as const; this.out = [rtArray(N, N, C, o), rtArray(N, N, C, o)];
    const d = new Float32Array(N * C * N * 4);
    for (let c = 0; c < C; c++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const nx = i < N / 2 ? i : i - N, nz = j < N / 2 ? j : j - N, p = gaussAt(nx, nz, c), m = gaussAt(-nx, -nz, c), q = (j * N * C + c * N + i) * 4; d[q] = p[0]; d[q + 1] = p[1]; d[q + 2] = m[0]; d[q + 3] = -m[1]; }
    this.noise = new THREE.DataTexture(d, N * C, N, THREE.RGBAFormat, THREE.FloatType); this.noise.needsUpdate = true;
    const cc = { uL: { value: new THREE.Vector3(...CASC_L) }, uRot: { value: new THREE.Vector3(...CASC_ROT) } }, idx = `const int N = ${N}; uniform vec3 uL, uRot;
      ivec2 tile(out int c) { ivec2 q = ivec2(gl_FragCoord.xy); c = q.x / N; q.x -= c * N; return q; }
      vec2 kvec(ivec2 q, int c, out vec2 nn) { ivec2 m = ivec2(q.x < N / 2 ? q.x : q.x - N, q.y < N / 2 ? q.y : q.y - N); nn = vec2(m); vec2 k = nn * 6.28318530718 / uL[c]; float a = uRot[c]; return vec2(cos(a) * k.x - sin(a) * k.y, sin(a) * k.x + cos(a) * k.y); }`;
    this.mH0 = pass(`${HEAD}${GLSL_SPEC}${idx} uniform sampler2D tN; uniform vec2 uBand[3]; out vec4 o;
      void main() { int c; ivec2 q = tile(c); vec2 nn; vec2 k = kvec(q, c, nn); float l = length(k);
        if (l < max(uBand[c].x, 1e-4) || l >= uBand[c].y || q.x == N / 2 || q.y == N / 2) { o = vec4(0.0); return; }
        float dk = 6.28318530718 / uL[c]; vec2 a = 0.5 * dk * sqrt(vec2(specDensity(k), specDensity(-k))); o = texelFetch(tN, ivec2(gl_FragCoord.xy), 0) * a.xxyy; }`,
    { ...cc, tN: { value: this.noise }, uBand: { value: [0, 1, 2].map((i) => new THREE.Vector2(...(this.bands[i] ?? [1e6, 1e6]))) }, uSpA: { value: new THREE.Vector4() }, uSpB: { value: new THREE.Vector4() } });
    this.mSpec = pass(`${HEAD}${idx} uniform sampler2D tH; uniform float uT, uDepth; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      vec2 mul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
      void main() { int c; ivec2 q = tile(c); vec2 nn; vec2 k = kvec(q, c, nn); float l = max(length(k), 1e-5); vec4 h0 = texelFetch(tH, ivec2(gl_FragCoord.xy), 0);
        float w = max(1.0, floor(sqrt(9.81 * l * tanh(min(20.0, l * uDepth))) / ${DW.toFixed(9)} + 0.5)), ph = 6.28318530718 * fract(w * uT); vec2 e = vec2(cos(ph), -sin(ph));
        vec2 h = mul(h0.xy, e) + mul(h0.zw, vec2(e.x, -e.y)); vec2 u = k / l;
        o0 = vec4(mul(vec2(-u.y, u.x), h), mul(vec2(1.0, -k.x * u.y), h)); o1 = vec4(mul(vec2(-k.y, k.x), h), mul(vec2(-k.x * u.x, -k.y * u.y), h)); }`,
    { ...cc, tH: { value: this.h0.texture }, uT: { value: 0 }, uDepth: { value: 100 } });
    let p = 1; this.mFft = [];
    for (const R of RADIX[N]!) { for (const dir of [0, 1]) this.mFft.push(pass(`${HEAD} uniform sampler2D t0, t1; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      vec4 mul2(vec4 a, vec2 w) { return vec4(a.x * w.x - a.y * w.y, a.x * w.y + a.y * w.x, a.z * w.x - a.w * w.y, a.z * w.y + a.w * w.x); }
      void main() { ivec2 q = ivec2(gl_FragCoord.xy); ${dir ? 'int o = q.y, base = 0;' : `int base = (q.x / ${N}) * ${N}, o = q.x - base;`}
        int pr = ${p * R}, i = (o / pr) * ${p} + (o % ${p}); float a = 6.28318530718 * float(o % pr) / float(pr); vec2 w1 = vec2(cos(a), sin(a)), w = vec2(1.0, 0.0); o0 = o1 = vec4(0.0);
        for (int r = 0; r < ${R}; r++) { int s = base + i + r * ${N / R}; ivec2 f = ${dir ? 'ivec2(q.x, s)' : 'ivec2(s, q.y)'}; o0 += mul2(texelFetch(t0, f, 0), w); o1 += mul2(texelFetch(t1, f, 0), w); w = vec2(w.x * w1.x - w.y * w1.y, w.x * w1.y + w.y * w1.x); } }`, { t0: { value: null }, t1: { value: null } })); p *= R; }
    this.mFft = [this.mFft[0]!, this.mFft[2]!, this.mFft[1]!, this.mFft[3]!]; // 先两趟横，再两趟竖
    this.mRes = pass(`${HEAD}precision highp sampler2DArray; uniform sampler2D t0, t1; uniform sampler2DArray tP; uniform int uC; uniform float uChop, uDt; uniform vec4 uFoam[3]; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      void main() { ivec2 q = ivec2(gl_FragCoord.xy), f = ivec2(q.x + uC * ${N}, q.y); vec4 a = texelFetch(t0, f, 0), b = texelFetch(t1, f, 0);
        float jx = 1.0 + uChop * b.z, jz = 1.0 + uChop * b.w, J = jx * jz - uChop * uChop * a.w * a.w; vec4 k = uFoam[uC];
        float prev = texelFetch(tP, ivec3(q, uC), 0).a, src = clamp((k.x - J) * k.y, 0.0, 1.0); // 白沫：折叠处生成，随后指数消散
        float foam = max(prev * exp(-uDt * k.z * mix(0.22, 1.7, smoothstep(0.22, 0.6, prev))), src); // 新沫一两秒就塌，剩下的薄沫还要飘近十秒
        foam = max(foam - uDt * k.w, 0.0);
        o0 = vec4(a.x * uChop, a.z, a.y * uChop, J); o1 = vec4(b.xy / max(vec2(jx, jz), vec2(0.45)), J, foam); }`,
    { t0: { value: null }, t1: { value: null }, tP: { value: null }, uC: { value: 0 }, uChop: { value: 1 }, uDt: { value: 0 }, uFoam: { value: [0, 1, 2].map(() => new THREE.Vector4()) } });
  }
  setParams(p: SpecParams) { const u = this.mH0.uniforms; (u.uSpA!.value as THREE.Vector4).set(p.alpha, p.wp, p.dirX, p.dirZ); (u.uSpB!.value as THREE.Vector4).set(p.depth, p.short, p.gain, 0); this.mSpec.uniforms.uDepth!.value = p.depth; this.dirty = true; }
  /** 每级联白沫参数：生成阈值、增益、指数消散、线性消散 */
  setFoam(i: number, th: number, gain: number, k: number, lin: number) { (this.mRes.uniforms.uFoam!.value as THREE.Vector4[])[i]!.set(th, gain, k, lin); }
  get disp() { return this.out[this.cur]!.textures[0]!; } get deriv() { return this.out[this.cur]!.textures[1]!; }
  update(t: number, dt: number, chop: number) {
    const g = this.g, set = (m: THREE.ShaderMaterial, s: THREE.WebGLRenderTarget) => { m.uniforms.t0!.value = s.textures[0]; m.uniforms.t1!.value = s.textures[1]; };
    if (this.dirty) { g.run(this.mH0, this.h0); this.dirty = false; }
    this.mSpec.uniforms.uT!.value = (t % PERIOD) / PERIOD; g.run(this.mSpec, this.a);
    let s = this.a, d = this.b; for (const m of this.mFft) { set(m, s); g.run(m, d); [s, d] = [d, s]; }
    const prev = this.out[this.cur]!, next = this.out[1 - this.cur]!, u = this.mRes.uniforms as Uni; set(this.mRes, s); u.tP!.value = prev.textures[1]; u.uChop!.value = chop; u.uDt!.value = dt;
    for (let c = 0; c < this.count; c++) { u.uC!.value = c; this.mRes.uniformsNeedUpdate = true; for (const x of next.textures) x.mipmapsAutoUpdate = c === this.count - 1; g.run(this.mRes, next, c); }
    this.cur = 1 - this.cur;
  }
  cascVec(i: number, o: THREE.Vector4) { const l = this.L[i]; if (!l) return o.set(0, 0, 0, 0); const a = CASC_ROT[i]!; return o.set(Math.cos(a) / l, Math.sin(a) / l, this.n / l, 1); }
  dispose() { for (const r of [this.a, this.b, this.h0, ...this.out]) r.dispose(); this.noise.dispose(); for (const m of [this.mH0, this.mSpec, this.mRes, ...this.mFft]) m.dispose(); }
}
export { TAU };
