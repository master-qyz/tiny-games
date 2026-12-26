// 一次性生成的平铺噪声（白沫网纹等）与每帧更新的焦散图。
import * as THREE from 'three';
import { Gpu, pass, rt } from './gpu';
import { TAU } from '../../core/math';
import { Rng } from '../../core/rng';

export const NOISE = /* glsl */ `precision highp float;
uvec2 hu(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
vec2 h2(ivec2 p, int s) { return vec2(hu(uvec2(p + ivec2(s * 131, s * 977)))) / 4294967295.0; }
ivec2 wrap(ivec2 p, int n) { return ivec2((p.x % n + n) % n, (p.y % n + n) % n); }
float vn(vec2 p, int n, int s) { vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); ivec2 q = ivec2(i);
  return mix(mix(h2(wrap(q, n), s).x, h2(wrap(q + ivec2(1, 0), n), s).x, f.x), mix(h2(wrap(q + ivec2(0, 1), n), s).x, h2(wrap(q + ivec2(1, 1), n), s).x, f.x), f.y); }
float fbm(vec2 uv, int n, int s, int oct) { float a = 0.0, w = 0.5, t = 0.0; for (int i = 0; i < oct; i++) { a += w * vn(uv * float(n), n, s + i); t += w; w *= 0.52; n *= 2; } return a / t; }
/** x 最近 y 次近 z 到边界的距离 */
vec3 wor(vec2 uv, int n, int s, float jit) { vec2 p = uv * float(n); ivec2 q = ivec2(floor(p)); vec2 f = fract(p); float a = 9.0, b = 9.0; vec2 m = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = 0.5 + (h2(wrap(q + ivec2(x, y), n), s) - 0.5) * jit, r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; m = r; } else if (d < b) b = d; }
  float e = 9.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = vec2(x, y), o = 0.5 + (h2(wrap(q + ivec2(x, y), n), s) - 0.5) * jit, r = g + o - f, dd = r - m; if (dot(dd, dd) > 1e-4) e = min(e, dot(0.5 * (m + r), normalize(dd))); }
  return vec3(sqrt(a), sqrt(b), e); }
`;
/** R 白沫网纹（高 = 先留下的丝） G 细泡 B 大块柔和噪声 A 裂纹 */
export function foamTexture(g: Gpu, n: number): THREE.WebGLRenderTarget {
  const r = rt(n, n, { type: THREE.UnsignedByteType, repeat: true, mips: true, aniso: 4 });
  const m = pass(`${NOISE} uniform float uN; out vec4 o; void main() { vec2 uv = gl_FragCoord.xy / uN; vec2 w = vec2(fbm(uv, 5, 3, 4), fbm(uv, 5, 9, 4)) - 0.5; vec2 u = uv + w * 0.16;
    vec3 a = wor(u, 7, 21, 0.95), b = wor(uv + w * 0.09 + 0.37, 15, 35, 0.95), c = wor(uv + w * 0.05, 34, 47, 1.0); float f = fbm(uv, 9, 61, 5);
    float la = 1.0 - smoothstep(0.0, 0.42, a.z), lb = 1.0 - smoothstep(0.0, 0.40, b.z), lc = 1.0 - smoothstep(0.0, 0.42, c.z);
    float lace = max(la * (0.72 + 0.35 * f), lb * (0.25 + 0.85 * smoothstep(0.35, 0.65, fbm(uv, 4, 71, 3)))) * 0.72 + lc * 0.2 + (f - 0.5) * 0.35; 
    float bub = 1.0 - smoothstep(0.12, 0.5, c.x); bub = max(bub * 0.8, 1.0 - smoothstep(0.1, 0.45, wor(uv + w * 0.02, 71, 83, 1.0).x)); 
    vec3 k = wor(uv + (vec2(fbm(uv, 12, 5, 4), fbm(uv, 12, 6, 4)) - 0.5) * 0.05, 5, 91, 0.9), k2 = wor(uv + (vec2(fbm(uv, 20, 15, 3), fbm(uv, 20, 16, 3)) - 0.5) * 0.04, 13, 97, 0.9);
    float crack = max(1.0 - smoothstep(0.0, 0.035, k.z), (1.0 - smoothstep(0.0, 0.045, k2.z)) * 0.55 * smoothstep(0.45, 0.6, fbm(uv, 6, 99, 3))); crack = max(crack, 0.35 * (1.0 - smoothstep(0.0, 0.25, k.z)));
    o = vec4(clamp(lace, 0.0, 1.0), bub, fbm(uv, 3, 11, 6), crack); }`, { uN: { value: n } });
  g.run(m, r); m.dispose(); return r;
}
/** 焦散：用一片平铺的正弦波面当透镜，反解折射光线并取面积比的倒数。均值约 0.24，与 GLSL_CAUSTICS 的标尺吻合 */
export class Caustics {
  readonly rt: THREE.WebGLRenderTarget; private m: THREE.ShaderMaterial; private t = 0;
  constructor(private g: Gpu, n: number) {
    this.rt = rt(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, repeat: true, mips: true, aniso: 4 }); const rng = new Rng(77), w: string[] = [];
    for (let i = 0; i < 13; i++) { const a = rng.range(0, TAU), k = 7 + i * 1.5, nx = Math.round(Math.cos(a) * k), nz = Math.round(Math.sin(a) * k), l = Math.hypot(nx, nz) || 1; if (!nx && !nz) continue; const om = Math.round(Math.sqrt(l) * 7) / 10; w.push(`W(${nx}.0, ${nz}.0, ${(0.0098 / Math.pow(l, 1.55)).toFixed(6)}, ${om.toFixed(2)}, ${rng.range(0, TAU).toFixed(3)})`); }
    this.m = pass(`precision highp float; uniform float uN, uT; out vec4 o; 
      void main() { vec2 x = gl_FragCoord.xy / uN, p = x, g; mat2 H; float I = 0.0;
        for (int it = 0; it < 4; it++) { g = vec2(0.0); H = mat2(0.0);
          #define W(a, b, A, om, ph) { vec2 k = vec2(a, b) * 6.2831853; float s = dot(k, p) + ph - om * uT; float c = cos(s) * A; g += k * c; float q = -sin(s) * A; H[0] += k.x * k * q; H[1] += k.y * k * q; }
          ${w.join(' ')}
          #undef W
          p = mix(p, x - g * 0.16, 0.8); }
        mat2 J = mat2(1.0) + H * 0.16; float d = abs(J[0][0] * J[1][1] - J[0][1] * J[1][0]); float c = 1.0 / max(d, 0.09); c = pow(min(c, 9.0), 1.25) * 0.36; o = vec4(vec3(c), 1.0); }`, { uN: { value: n }, uT: { value: 0 } });
  }
  update(t: number) { if (t === this.t) return; this.t = t; this.m.uniforms.uT!.value = (t * 0.85) % (TAU * 10); this.g.run(this.m, this.rt); }
  dispose() { this.rt.dispose(); this.m.dispose(); }
}
