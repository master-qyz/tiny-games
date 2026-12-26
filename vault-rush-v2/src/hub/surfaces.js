// 程序地表 / 墙面贴图：从一个"高度 + 颜色 + 粗糙度"函数一次烤出 颜色 / 法线 / 粗糙度 三张可平铺贴图。
import * as THREE from 'three';
import { makeRng, clamp } from '../core/util.js';
import { makeEnv } from '../core/envs.js';

/** 可平铺的值噪声：u,v ∈ [0,1)，n 为一周里的格子数。返回 0~1 */
export function tileNoise(seed) {
  const r = makeRng(seed), T = new Float32Array(4096); for (let i = 0; i < 4096; i++) T[i] = r();
  const at = (x, y, n) => T[((((x % n) + n) % n) * 57 + (((y % n) + n) % n) * 131 + n * 17) & 4095];
  const one = (u, v, n, m = n) => {
    const x = u * n, y = v * m, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % n, j1 = (j + 1) % m;
    const A = at(i % n, j % m, n), B = at(i1, j % m, n), C = at(i % n, j1, n), D = at(i1, j1, n);
    return A + (B - A) * s + (C - A + (A - B - C + D) * s) * t;
  };
  /** 分形叠加 */
  one.fbm = (u, v, n, oct = 4) => { let s = 0, a = 0.5, w = 0; for (let i = 0; i < oct; i++) { s += one(u, v, n) * a; w += a; a *= 0.5; n *= 2; } return s / w; };
  /** 低频噪声先按 size×size 算好一张小表，再双线性取值：大图逐像素用它，比每个像素重算快好几倍 */
  one.grid = (n, oct, size, du = 0, dv = 0) => {
    const T2 = new Float32Array((size + 1) * (size + 1)); for (let j = 0, i = 0; j <= size; j++) for (let k = 0; k <= size; k++, i++) T2[i] = one.fbm((k % size) / size + du, (j % size) / size + dv, n, oct);
    return (u, v) => { u -= Math.floor(u); v -= Math.floor(v); const x = u * size, y = v * size, i = x | 0, j = y | 0, a = x - i, b = y - j, q = j * (size + 1) + i, A = T2[q], B = T2[q + 1], C = T2[q + size + 1], D = T2[q + size + 2]; return A + (B - A) * a + (C - A + (A - B - C + D) * a) * b; };
  };
  return one;
}
/** 剔掉从来不会正对镜头的三角形（箱子背面、楼房朝外的侧面）：画面一点不变，只省顶点。eyes：镜头活动范围的凸包顶点 [[x,y,z]…]；ahead：镜头永远朝 -Z 看，身后的东西不算；返回新的索引数组 */
export function facing(g, eyes, ahead = false) {
  const P = g.attributes.position.array, I = g.index.array, out = [];
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const e of eyes) if (nx * (e[0] - ax) + ny * (e[1] - ay) + nz * (ahead && e[2] < az ? 0 : e[2] - az) > 0) { out.push(I[i], I[i + 1], I[i + 2]); break; }
  }
  return out;
}
const tex = (data, w, h, srgb) => {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
};
/** 分步函数（function*）：平时一口气跑完；标题画面空闲时也可以每帧只走几步，不让人觉得卡 */
export const run = (it) => { let r; do r = it.next(); while (!r.done); return r.value; };
/**
 * 逐像素烤贴图。fn(u, v, o, x, y) 填写 o.r/g/b（0~255 显示色）、o.h（高度，约 0~1）、o.k（粗糙度 0~1）；v 自下而上
 * paint(g, w, h)：先在画布上画好的底稿（画线、标语），以 o.r/g/b/a 的形式交给 fn 再加工
 */
export const bakeMaps = (...a) => run(bakeSteps(...a));
export function* bakeSteps(w, h, fn, { bump = 1, paint = null, rough = true, color = true } = {}) {
  const N = w * h, C = new Uint8Array(N * 4), H = new Float32Array(N), R = rough ? new Uint8Array(N * 4) : null, M = new Uint8Array(N * 4), o = { r: 0, g: 0, b: 0, a: 0, h: 0.5, k: 0.8 };
  let P = null; if (paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); paint(g, w, h); P = g.getImageData(0, 0, w, h).data; }
  for (let y = 0, i = 0; y < h; y++, y % 24 || (yield)) for (let x = 0; x < w; x++, i++) {
    if (P) { const q = ((h - 1 - y) * w + x) * 4; o.r = P[q]; o.g = P[q + 1]; o.b = P[q + 2]; o.a = P[q + 3] / 255; }
    o.h = 0.5; o.k = 0.8; fn((x + 0.5) / w, (y + 0.5) / h, o, x, y); const q = i * 4;
    C[q] = clamp(o.r, 0, 255); C[q + 1] = clamp(o.g, 0, 255); C[q + 2] = clamp(o.b, 0, 255); C[q + 3] = 255; H[i] = o.h;
    if (R) { R[q] = 255; R[q + 1] = clamp(o.k * 255, 0, 255); R[q + 2] = 0; R[q + 3] = 255; }
  }
  if (bump) for (let y = 0, i = 0; y < h; y++, y % 64 || (yield)) for (let x = 0; x < w; x++, i++) {
    const l = H[y * w + ((x + w - 1) % w)], r = H[y * w + ((x + 1) % w)], d = H[((y + h - 1) % h) * w + x], u = H[((y + 1) % h) * w + x], nx = (l - r) * 6 * bump, ny = (d - u) * 6 * bump, s = 1 / Math.hypot(nx, ny, 1), q = i * 4;
    M[q] = (nx * s * 0.5 + 0.5) * 255; M[q + 1] = (ny * s * 0.5 + 0.5) * 255; M[q + 2] = (s * 0.5 + 0.5) * 255; M[q + 3] = 255;
  }
  return { map: color ? tex(C, w, h, true) : null, normalMap: bump ? tex(M, w, h) : null, roughnessMap: R && tex(R, w, h) };
}
export const mix = (a, b, t) => a + (b - a) * t;
export const step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** '#rrggbb' → [r,g,b] 0~255 */
export const rgb = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

/** 柔光圆点贴图（光晕、尘埃共用） */
let _dot = null;
export function dotTex() {
  if (_dot) return _dot; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.5)'); r.addColorStop(0.6, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  _dot = new THREE.CanvasTexture(c); _dot.userData.shared = true; return _dot;
}
/** 加色光晕贴片（始终朝向镜头） */
export function glow(color, size, k = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, toneMapped: false })); s.scale.setScalar(size); return s; }

/**
 * 浮尘：在一个盒子里缓慢漂动、忽明忽暗的光点，全部在顶点着色器里动，不占 CPU。
 * drift 每秒整体位移；near 时离镜头近的点会变成大而淡的虚化光斑
 */
export function motes(n, box, { color = '#ffd9a0', size = 0.03, k = 1, drift = [0.05, 0.03, 0.02], seed = 3 } = {}) {
  const r = makeRng(seed), p = new Float32Array(n * 3), a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p[i * 3] = r(); p[i * 3 + 1] = r(); p[i * 3 + 2] = r(); a[i * 2] = r() * 6.283; a[i * 2 + 1] = 0.4 + r() * r() * 1.2; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, lo: { value: new THREE.Vector3(...box[0]) }, sz: { value: new THREE.Vector3(...box[1]).sub(new THREE.Vector3(...box[0])) }, dr: { value: new THREE.Vector3(...drift) }, c: { value: new THREE.Color(color).multiplyScalar(k) }, s: { value: size }, px: { value: 720 } },
    vertexShader: `attribute vec2 a; uniform vec3 lo, sz, dr; uniform float t, s, px; varying float f; varying float b;
      void main(){ vec3 u = fract(position + dr * t / sz * (.6 + a.y * .5)); vec3 q = lo + u * sz + vec3(sin(t * .5 + a.x), sin(t * .37 + a.x * 2.), cos(t * .43 + a.x)) * .12; vec4 v = modelViewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * v;
        float z = max(-v.z, .1), near = smoothstep(4.5, 1., z); float r = s * a.y * (1. + near * 5.); gl_PointSize = clamp(r * px / z, 1.2, 46.); b = near; vec3 e = smoothstep(vec3(0.), vec3(.12), u) * smoothstep(vec3(1.), vec3(.88), u); f = (.55 + .45 * sin(t * (.7 + a.y) + a.x * 3.)) * e.x * e.y * e.z / (1. + near * 7.); }`,
    fragmentShader: `uniform vec3 c; varying float f, b; void main(){ float d = length(gl_PointCoord - .5) * 2.; float k = mix(exp(-d * d * 5.) - .007, smoothstep(1., .82, d) * (.55 + .45 * d * d), b); if (k <= 0.) discard; gl_FragColor = vec4(c * k * f, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; o.userData.tick = (t, h) => { m.uniforms.t.value = t; if (h) m.uniforms.px.value = h * 1.6; }; return o;
}
/** 不带倒角的薄盒子（12 三角，倒角盒要 44）：板条、抽屉面、钞票捆这类看不出倒角的零件用它 */
export const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** 场景常驻、环境反射有缓存上限：每次进场重新领一次（被别的场景挤掉了会重烤），并交给共享的金属材质 */
export function reuseEnv(engine, scene, def) { scene.environment = engine.env = makeEnv(engine.renderer, def.key, def); engine.onEnv?.(engine.env); }
