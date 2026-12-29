// 地面砖样：水磨石、大理石、拼木、花砖、防滑钢板、地毯、沥青、人行道砖。
// 用着色器一次烘出两张可无缝平铺的贴图：A = 颜色(显示空间) + 粗糙度，N = 法线 xz（放大 2 倍存，保住细微倾斜）+ 高度。只在进场时烘，按配方缓存。
import * as THREE from 'three';
import { onRebake } from '../core/rebake.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const HEAD = /* glsl */`
precision highp float;
in vec2 vUv; layout(location = 0) out vec4 oA;
#ifdef NRM
layout(location = 1) out vec4 oN;
#endif
uniform float M; uniform vec3 c0, c1, c2, c3, c4;
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p, float per){ vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec2 a = mod(i, per), b = mod(i + 1., per);
  return mix(mix(h1(a), h1(vec2(b.x, a.y)), f.x), mix(h1(vec2(a.x, b.y)), h1(b), f.x), f.y); }
float fbm(vec2 p, float per){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p, per); p = p * 2. + 17.; per *= 2.; a *= .5; } return s; }
float edge(vec2 f, vec2 sz){ vec2 e = min(f, sz - f); return min(e.x, e.y); }
/** 大理石：扭曲的脉络。q 为石板自己的坐标 */
vec3 marble(vec2 q, vec3 b, vec3 v, float s, float amt){
  vec2 w = vec2(fbm(q * s * .8 + 3.1, 999.), fbm(q * s * .8 + 39.7, 999.)); float cl = fbm(q * s * 1.3 + w * 2.4, 999.);
  float a = 1. - abs(2. * fbm(q * s * .75 + w * 2.8 + 5., 999.) - 1.), e = 1. - abs(2. * fbm(q * s * 2.1 + w * 2. + 11., 999.) - 1.);
  float k = pow(a, 16.) * .85 + pow(e, 26.) * .4; return mix(b * (.8 + .4 * cl), v, clamp(k * amt, 0., 1.)); }
`;
const TAIL = /* glsl */`
void main(){ vec2 p = vUv * M; vec3 c, d; float h, r, hx, hz, q; const float e = .006;
  surf(p, c, h, r); oA = vec4(clamp(c, 0., 1.), clamp(r, .04, 1.));
  #ifdef NRM
  surf(p + vec2(e, 0.), d, hx, q); surf(p + vec2(0., e), d, hz, q); vec3 n = normalize(vec3(h - hx, e, h - hz));
  oN = vec4(clamp(n.x * 2., -1., 1.) * .5 + .5, clamp(n.z * 2., -1., 1.) * .5 + .5, clamp(.5 + h * 40., 0., 1.), 1.);
  #endif
}`;

// 每种铺法：m = 贴图覆盖多少米；surf(p 米) → 颜色 c、高度 h(米)、粗糙度 r
const KIND = {
  // 1m 水磨石，铜条分格，碎石粒大小两层
  terrazzo: [4, /* glsl */`
    vec3 chip(vec2 p, float s, float den, vec3 b, float seed, out float hit){ vec2 g = p * s, gi = floor(g); hit = 0.; vec3 o = b;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = gi + vec2(x, y), w = mod(c, M * s) + seed; float k = h1(w + 3.3); if (k > den) continue;
        vec2 d = c + .2 + .6 * h2(w) - g; float a = h1(w + 9.1) * 6.28, ca = cos(a), sa = sin(a); d = vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y); d.y *= 1.2 + h1(w + 5.) * .9;
        float R = .16 + .24 * h1(w + 1.7), t = abs(d.x) * .7 + abs(d.y) * .7, l = max(length(d), t * 1.05); if (l < R) { float q = h1(w + 7.7); o = q < .26 ? mix(b, c2, .8) : q < .46 ? mix(b, c3, .85) : q < .8 ? mix(b, vec3(1.), .6) : mix(b, vec3(.72, .47, .27), .5); hit = 1.; } }
      return o; }
    void surf(vec2 p, out vec3 c, out float h, out float r){ vec2 id = floor(p), f = p - id; id = mod(id, M); float j = edge(f, vec2(1.)), ck = mod(id.x + id.y, 2.), a, b;
      vec3 base = mix(c0, c1, ck) * (.95 + .09 * h1(id + 2.)) * (.94 + .12 * vn(p * 3., M * 3.)); c = mix(base, chip(p, 22., .4, base, 3., a), .5); c = mix(c, chip(p, 9., .24, c, 40., b), .72);
      vec2 t = h2(id + 5.) - .5; h = dot(f - .5, t) * .012 + smoothstep(.0, .012, j) * .0012; r = .26 + .07 * h1(id) + .06 * vn(p * 9., M * 9.) - .05 * max(a, b);
      float s = 1. - smoothstep(.009, .013, j); c = mix(c, c4, s); r = mix(r, .34, s); }`],
  // 2m 大理石板错缝
  slab: [4, /* glsl */`
    void surf(vec2 p, out vec3 c, out float h, out float r){ float row = floor(p.y); vec2 sz = vec2(2., 1.), q = vec2(p.x + mod(row, 2.), p.y), id = floor(q / sz), f = q - id * sz; id = mod(id, vec2(M / 2., M)); float j = edge(f, sz), k = h1(id + 4.);
      c = marble(f + h2(id) * 60., mix(c0, c1, step(.62, k)) * (.95 + .08 * k), c2, .8, .72); c = mix(c, c * .9, pow(vn(f * 2.2 + k * 30., 999.), 3.));
      vec2 t = h2(id + 7.) - .5; h = dot(f / sz - .5, t) * .014 + smoothstep(0., .012, j) * .0012; r = .17 + .06 * k + .05 * vn(p * 6., M * 6.); float s = 1. - smoothstep(.007, .012, j); c = mix(c, c4, s); r = mix(r, .6, s); }`],
  // 1m 玫瑰大理石，四角嵌菱形深石
  cabochon: [4, /* glsl */`
    void surf(vec2 p, out vec3 c, out float h, out float r){ vec2 id = floor(p), f = p - id; id = mod(id, M); float k = h1(id + 4.), ck = mod(id.x + id.y, 2.); vec2 e = min(f, 1. - f); float d = e.x + e.y - .19, j = min(e.x, e.y);
      c = marble(f + h2(id) * 60., mix(c0, c1, ck) * (.95 + .09 * k), c2, 1.15, .8); r = .15 + .06 * k + .05 * vn(p * 7., M * 7.); vec2 t = h2(id + 7.) - .5; h = dot(f - .5, t) * .013;
      float s = 1. - smoothstep(.005, .009, j); if (d < 0.) { vec2 ci = mod(floor(p + .5), M); c = marble(p + ci * 7., c3, c3 * 2.2 + .1, 1.6, .5); r = .12; h = dot(fract(p + .5) - .5, h2(ci) - .5) * .03; s = 0.; }
      h += smoothstep(0., .01, max(j, -d)) * .001; s = max(s, 1. - smoothstep(.006, .011, abs(d))); c = mix(c, c4, s); r = mix(r, .35, s); }`],
  // 0.8m 八角砖 + 方点
  octagon: [4, /* glsl */`
    void surf(vec2 p, out vec3 c, out float h, out float r){ const float S = .8; vec2 q = p / S, id = floor(q), f = q - id; id = mod(id, M / S); float k = h1(id + 4.); vec2 e = min(f, 1. - f); float d = (e.x + e.y - .27) * S * .707, j = min(e.x, e.y) * S;
      c = marble(f + h2(id) * 60., mix(c0, c1, step(.55, k)) * (.93 + .12 * k), c2, 1.1, .55); r = .2 + .1 * k + .06 * vn(p * 6., M * 6.); vec2 t = h2(id + 7.) - .5; h = dot(f - .5, t) * .012; float s = 1. - smoothstep(.007, .012, j);
      if (d < 0.) { vec2 ci = mod(floor(q + .5), M / S); c = c3 * (.86 + .24 * h1(ci)); r = .16; h = dot(fract(q + .5) - .5, h2(ci) - .5) * .03; s = 0.; }
      h += smoothstep(0., .014, d < 0. ? -d : min(j, d)) * .0014; s = max(s, 1. - smoothstep(.006, .012, abs(d))); c = mix(c, c4, s); r = mix(r, .75, s); }`],
  // 人字拼木：木条 0.2×1.0m
  parquet: [4, /* glsl */`
    void surf(vec2 p, out vec3 c, out float h, out float r){ const float W = .2, L = 5.; vec2 g = p / W, i = floor(g), f = g - i; float d = mod(i.x - i.y, 2. * L); bool hz = d < L; vec2 id, q;
      if (hz) { id = vec2(i.x - d, i.y); q = vec2(d + f.x, f.y); } else { float t = 2. * L - 1. - d; id = vec2(i.x + 71., i.y - t); q = vec2(t + f.y, f.x); }
      id = mod(id, M / W) + (hz ? 0. : 53.); float k = h1(id + 1.), k2 = h1(id + 8.); vec2 u = q * W, e = min(q, vec2(L, 1.) - q) * W; float j = min(e.x, e.y);
      float gr = fbm(vec2(u.x * 2.2, u.y * 26.) + h2(id) * 90., 999.), ring = sin((u.y * 60. + fbm(vec2(u.x * 1.6, u.y * 9.) + k * 80., 999.) * 22.)) * .5 + .5;
      c = mix(c0, c1, k) * (.84 + .3 * k2) * (.76 + .34 * gr) * (.9 + .1 * ring); c = mix(c, c2, .22 * smoothstep(.62, .9, gr)); r = .3 + .16 * gr + .06 * k;
      h = (k - .5) * .0012 + dot(q / vec2(L, 1.) - .5, h2(id + 3.) - .5) * .004 + smoothstep(0., .009, j) * .0016 + gr * .0005; float s = 1. - smoothstep(.003, .008, j); c = mix(c, c4, s * .85); r = mix(r, .8, s); }`],
  // 1m 双色大理石棋盘
  checker: [4, /* glsl */`
    void surf(vec2 p, out vec3 c, out float h, out float r){ vec2 id = floor(p), f = p - id; id = mod(id, M); float k = h1(id + 4.), ck = mod(id.x + id.y, 2.), j = edge(f, vec2(1.)); vec2 o = h2(id) * 60.;
      c = ck > .5 ? marble(f + o, c1 * (.86 + .24 * k), c3, 1.25, .75) : marble(f + o, c0 * (.94 + .09 * k), c2, 1., .7); r = .13 + .06 * k + .05 * vn(p * 7., M * 7.); vec2 t = h2(id + 7.) - .5; h = dot(f - .5, t) * .013 + smoothstep(0., .01, j) * .001;
      float s = 1. - smoothstep(.004, .008, j); c = mix(c, c4, s); r = mix(r, .4, s); }`],
  // 金库地面：2m 钢板 + 柳叶防滑纹 + 磨亮的走痕。板缝不画成黑线（横贯整间金库，远看像画面上多出来的几道黑杠）：接缝上压一条磨光钢压条，铆钉钉在压条上，边缘靠倒角的明暗分出来
  plate: [4, /* glsl */`
    void surf(vec2 p, out vec3 c, out float h, out float r){ vec2 id = floor(p / 2.), f = p - id * 2.; id = mod(id, M / 2.); float k = h1(id + 4.), j = edge(f, vec2(2.)); const float G = .125; vec2 g = f / G, i = floor(g), q = g - i - .5; float s = mod(i.x + i.y, 2.) * 2. - 1.;
      vec2 d = vec2(q.x + s * q.y, q.y - s * q.x) * .7071; float l = length(d * vec2(1.7, 5.)), tr = (1. - smoothstep(.62, .92, l)) * smoothstep(.135, .15, j);
      float br = vn(p * vec2(3., 60.), 240.), w = fbm(p * 1.1 + 4., M * 1.1 * 1.), wear = smoothstep(.42, .7, fbm(p * 1.5 + k * 9., 6.)); c = mix(c0, c1, k * .6 + .25 * w) * (.9 + .16 * br); c = mix(c, c2, tr * (.35 + .4 * wear)); r = mix(.46, .3, wear) + .1 * br - .1 * tr;
      vec2 bp = min(f, 2. - f); float on = 1. - smoothstep(.106, .118, j), rim = on * smoothstep(.09, .106, j), b2 = bp.x < bp.y ? vn(p * vec2(60., 3.), 240.) : br; c *= 1. - .2 * smoothstep(.2, .118, j);
      c = mix(c, mix(c0, c1, .3 + .2 * w) * (.94 + .16 * b2), on); c = mix(c, c2, .3 * rim); r = mix(r, .36 + .12 * b2, on); h = tr * .006 + on * .005;
      float rd = 9.; if (j < .14) { vec2 o = vec2(bp.x < .14 ? bp.x - .058 : mod(f.x, .5) - .25, bp.y < .14 ? bp.y - .058 : mod(f.y, .5) - .25); rd = length(o); }
      float rr = 1. - smoothstep(.022, .028, rd); c = mix(c, c3, rr); r = mix(r, .25, rr); h += rr * .004 * (1. - rd * rd * 900.); }`],
  // 地毯：1m 团花
  carpet: [2, /* glsl */`
    void surf(vec2 p, out vec3 c, out float h, out float r){ vec2 f = fract(p) - .5, a = abs(f); float d = a.x + a.y, l = length(f), an = atan(f.y, f.x), pet = l - .17 - .055 * cos(an * 8.), g = smoothstep(.012, -.004, abs(d - .43) - .012), m = 0.;
      m = max(g, smoothstep(.006, -.006, pet)); m = mix(m, 0., smoothstep(.006, -.006, l - .1)); m = max(m, smoothstep(.006, -.006, l - .05)); vec2 k = .5 - a; float o = length(k) - .1 - .03 * cos(atan(k.y, k.x) * 4.); m = max(m, smoothstep(.006, -.006, abs(o) - .01));
      m = max(m, .55 * smoothstep(.006, -.006, length(vec2(abs(a.x - .25), abs(a.y - .25))) - .022)); vec2 w = p * 64.; float wv = sin(w.x * 6.2832) * .5 + .5, wy = sin(w.y * 6.2832) * .5 + .5, n = h1(mod(floor(w), M * 64.));
      c = mix(c0, c1, m) * (.86 + .1 * n + .1 * wv * wy); r = 1.; h = (wv * wy * .0016 + n * .0008) + m * .002; }`],
  // 沥青：石子 + 修补 + 细裂缝
  asphalt: [6, /* glsl */`
    void surf(vec2 p, out vec3 c, out float h, out float r){ float S = 30.; vec2 g = p * S, gi = floor(g); float bd = 9., bk = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 q = gi + vec2(x, y), w = mod(q, M * S); vec2 d = q + h2(w) - g; float l = dot(d, d); if (l < bd) { bd = l; bk = h1(w + 6.); } }
      float st = 1. - smoothstep(.05, .3, bd), big = fbm(p * .5, M * .5), mid = fbm(p * 2.5, M * 2.5); c = mix(c0, c1, big * .8 + mid * .3) * (.94 + .1 * mid); c = mix(c, bk > .86 ? c2 : bk > .45 ? c * 1.09 : c * .9, st * .55);
      vec2 wp = p * .5 + .35 * vec2(vn(p * 2., M * 2.), vn(p * 2. + 5., M * 2.)) + .06 * vec2(vn(p * 8., M * 8.), vn(p * 8. + 5., M * 8.)); float cr = abs(vn(wp, M * .5) - .5), ck = (1. - smoothstep(.0, .005, cr)) * smoothstep(.46, .7, vn(p + 3., M)); c = mix(c, c * .78, ck); r = .9 - .1 * st * bk; h = st * .0016 * (.4 + bk) - ck * .005 + mid * .0015; }`],
  // 人行道方砖 0.5m
  paver: [4, /* glsl */`
    void surf(vec2 p, out vec3 c, out float h, out float r){ const float S = .5; vec2 q = p / S, id = floor(q), f = (q - id) * S; id = mod(id, M / S); float k = h1(id + 4.), j = edge(f, vec2(S)); c = mix(c0, c1, k) * (.9 + .16 * fbm(p * 5., M * 5.)); r = .82; h = (k - .5) * .004 + smoothstep(0., .02, j) * .006; float s = 1. - smoothstep(.008, .018, j); c = mix(c, c4, s); }`],
};

const cache = new Map(), KEEP = 7;
/**
 * @param kind 铺法  @param colors 最多 5 个颜色 [主色, 次色, 脉络/碎粒, 点缀, 缝]
 * @param nrm 要不要法线（中低档不采，就不烘）
 * @returns { a, n, m }  a、n 为贴图（共享，不随场景释放），m 为覆盖米数
 */
export function tileSet(renderer, kind, colors, size = 1024, nrm = true) {
  const key = kind + colors.join() + size + nrm, old = cache.get(key); if (old) { cache.delete(key); cache.set(key, old); return old; }
  const [m, src] = KIND[kind], U = { M: { value: m } }; for (let i = 0; i < 5; i++) U['c' + i] = { value: srgb(colors[i] || '#888888') };
  const rt = new THREE.WebGLRenderTarget(size, size, { count: nrm ? 2 : 1, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: size > 512 ? 8 : 2 });
  const paint = (R) => {
    const q = new FullScreenQuad(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: HEAD + src + TAIL, defines: nrm ? { NRM: '' } : {}, depthTest: false, depthWrite: false }));
    R.setRenderTarget(rt); q.render(R); R.setRenderTarget(null); q.material.dispose(); q.dispose();
  };
  paint(renderer);
  const s = { a: rt.textures[0], n: rt.textures[1] || null, m, rt, paint, kind, colors, size }; for (const t of rt.textures) t.userData = { shared: true };
  cache.set(key, s); if (cache.size > KEEP) { const [k0, r0] = cache.entries().next().value; cache.delete(k0); r0.rt.dispose(); }
  return s;
}
onRebake('tiles', (R) => { for (const s of cache.values()) s.paint(R); });
const _c = new THREE.Color();
/** 颜色按显示空间的数值传给着色器（贴花也在显示空间里混合） */
const srgb = (c) => { _c.set(c).convertLinearToSRGB(); return new THREE.Vector3(_c.r, _c.g, _c.b); };
