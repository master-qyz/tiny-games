// 标题海报的外景：落日天空、三层城市剪影（带窗灯与空气透视）、两侧倒退的街区、湿沥青路面。
import * as THREE from 'three';
import { Kit, box, cyl, lathe, quad, sphere, torus } from '../art/kit.js';
import { makeRng } from '../core/util.js';
import { tileNoise, bakeMaps, mix, step, bx, facing } from './surfaces.js';

/** 太阳方向（从镜头看出去的正前方略高处），天空、光束、路面反光都以它为准 */
export const SUN = new THREE.Vector3(0.05, 0.098, -1).normalize();
export const HAZE = '#d9582f';
const C = (c, k = 1) => ({ value: new THREE.Color(c).multiplyScalar(k) });
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** 天空：酒红 → 朱红 → 金的渐变，巨大的落日被几道云切开，外圈有极淡的放射光芒（海报味） */
export function posterSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { t: { value: 0 }, sd: { value: SUN }, top: C('#3d1420'), mid: C('#9c2424'), low: C('#d9502a'), hor: C('#ff9a48'), sun: C('#ffd884', 1.28), edge: C('#ff7a24', 1.35), cl: C('#7a2230') },
    vertexShader: 'varying vec3 p; void main(){ p = position; vec4 q = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position = q.xyww; }',
    fragmentShader: `varying vec3 p; uniform float t; uniform vec3 sd, top, mid, low, hor, sun, edge, cl;
      float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5); }
      float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
      float fb(vec2 q){ return n(q) * .5 + n(q * 2.1 + 7.) * .3 + n(q * 4.3 + 3.) * .2; }
      void main(){ vec3 v = normalize(p); float y = max(v.y, 0.), s = acos(clamp(dot(v, sd), -1., 1.));
        vec3 o = mix(hor, low, smoothstep(0., .13, y)); o = mix(o, mid, smoothstep(.09, .34, y)); o = mix(o, top, smoothstep(.3, .78, y));
        vec3 rx = normalize(cross(vec3(0., 1., 0.), sd)), ry = cross(sd, rx); vec2 q = vec2(dot(v, rx), dot(v, ry)); float a = atan(q.y, q.x);
        o *= 1. + .3 * smoothstep(-.12, .12, sin(a * 11. + t * .12)) * smoothstep(.19, .27, s) * exp(-s * 1.3); // 放射光芒
        o += vec3(1., .36, .08) * exp(-s * 6.) * .55;
        // 云：横向拉长；靠近太阳的边缘被照亮
        vec2 c = vec2(atan(v.x, -v.z) * 2.2 + t * .004, y * 15.); float f = fb(c) * .62 + fb(c * vec2(2.3, 1.7) + 11.) * .38, k = smoothstep(.5, .72, f) * smoothstep(.02, .1, y) * (1. - smoothstep(.42, .8, y));
        o = mix(o, mix(cl, vec3(1.35, .62, .26), exp(-s * 3.2)) * (.75 + .5 * smoothstep(.72, .5, f)), k * .55);
        // 落日：上亮下橙，下半截被越来越宽的云带切开
        float R = .175, d = smoothstep(R + .0022, R - .0022, s), yy = q.y / R; vec3 su = mix(edge, sun, smoothstep(-.9, .45, yy));
        float b = (.34 - yy) * 4.1, w = .1 + .085 * floor(max(b, 0.)), g = step(0., b) * smoothstep(w + .03, w, abs(fract(b) - .5) * 2. * .5 + (n(vec2(q.x * 26., floor(b) * 7.)) - .5) * .07);
        o = mix(o, su, d * (1. - g * .8)); gl_FragColor = vec4(o, 1.);${OUT}}`,
  });
  const g = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), m); g.frustumCulled = false; g.renderOrder = -30; return g;
}

/** 远处三层天际线：一次绘制。越远越淡、越靠近地面越被暖雾吞没；朝太阳的一侧有亮边，窗灯零星亮着 */
export function skyline() {
  const rng = makeRng(41), P = [], U = [], A = [], E = [], I = [];
  const face = (x0, y0, x1, y1, z, l, id, side = 0, win = 1) => { const b = P.length / 3; P.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z); for (const [u, v] of [[0, y0], [x1 - x0, y0], [x1 - x0, y1], [0, y1]]) { U.push(u, v); A.push(l, id, x1 - x0, y1); E.push(side, win); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  // [距离, 层次 0远~1近, 栋数, 最低, 最高, 平均宽]
  for (const [z, l, n, h0, h1, w] of [[-150, 0, 46, 18, 50, 9], [-118, 0.42, 46, 9, 30, 7.4], [-92, 0.85, 40, 4, 15, 6.6]]) for (let i = 0; i < n; i++) {
    const x = (i - n / 2 + 0.5) * w * 0.92 + rng.range(-0.6, 0.6), near = Math.min(1, Math.abs(x + z * 0.035) / (-z * 0.42)), ww = w * rng.range(0.55, 1), h = rng.range(h0, h1) * (0.26 + near * 0.86), id = rng() * 97, k = rng(), sd = x > 0 ? -1 : 1, dd = ww * 0.26, zz = z + rng.range(-1, 1);
    face(x - ww / 2, -2, x + ww / 2, h, zz, l, id); face(sd > 0 ? x + ww / 2 : x - ww / 2 - dd, -2, sd > 0 ? x + ww / 2 + dd : x - ww / 2, h * 0.985, zz - 0.2, l, id + 5, 1); // 正面 + 朝太阳的侧面
    if (k < 0.34) { face(x - ww * 0.3, h, x + ww * 0.3, h + h * 0.12, zz, l, id + 1); if (k < 0.2) { face(x - ww * 0.16, h * 1.12, x + ww * 0.16, h * 1.22, zz, l, id + 2, 0, 0); face(x - 0.16, h * 1.22, x + 0.16, h * 1.22 + ww * 0.8, zz, l, id, 0, 0); } }
    else if (k < 0.5) { for (const s of [-0.2, 0.2]) face(x + ww * (0.12 + s * 0.5) - 0.08, h, x + ww * (0.12 + s * 0.5) + 0.08, h + 0.9, zz, l, id, 0, 0); face(x - ww * 0.04, h + 0.8, x + ww * 0.28, h + 2.6, zz, l, id, 0, 0); face(x + ww * 0.03, h + 2.6, x + ww * 0.21, h + 3.1, zz, l, id, 0, 0); } // 水塔
    else if (k < 0.62) face(x - 0.12, h, x + 0.12, h + ww * 0.7, zz, l, id, 0, 0);
    else if (k < 0.78) face(x - ww * 0.36, h, x - ww * 0.05, h + 1.2, zz, l, id, 0, 0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('a', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('e', new THREE.Float32BufferAttribute(E, 2)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { near: C('#2a1622'), midc: C('#6a2028'), far: C('#b8402a'), haze: C('#f58a40'), lit: C('#ffd488', 1.9) },
    vertexShader: 'attribute vec4 a; attribute vec2 e; varying vec2 u; varying vec4 b; varying vec2 f; void main(){ u = uv; b = a; f = e; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 u; varying vec4 b; varying vec2 f; uniform vec3 near, midc, far, haze, lit; float h(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233)) + b.y) * 43758.5453); }
      void main(){ vec3 c = b.x < .42 ? mix(far, midc, b.x / .42) : mix(midc, near, (b.x - .42) / .43); c *= .88 + .24 * h(vec2(3., 1.)); c = mix(c, haze * 1.05, f.x * (.34 + .2 * (1. - b.x)));
        c = mix(c, haze, exp(-max(u.y, 0.) * mix(.05, .16, b.x)) * (.92 - b.x * .3));
        vec2 cs = vec2(1.25, 1.7) * (1. + (1. - b.x) * .5), q = u / cs, i = floor(q), r = fract(q); float w = step(.24, r.x) * step(r.x, .74) * step(.26, r.y) * step(r.y, .72) * step(cs.x * .5, u.x) * step(u.x, b.z - cs.x * .5) * step(u.y, b.w - 1.) * f.y * (1. - f.x);
        float on = step(.72, h(i)); c = mix(c, mix(c * .8, lit * (.5 + .8 * h(i + 9.)), on), w * mix(.55, .9, b.x)); gl_FragColor = vec4(c, 1.);${OUT}}`,
  });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = -10; return o;
}

export const BLOCK = 46;
/** 街区里镜头会到的位置：总在街心、朝 -Z 看，所以楼背面、朝外的侧面、屋顶都不用画 */
const EYES = [-1.6, 1.6].flatMap((x) => [0.4, 3.2].flatMap((y) => [-BLOCK, 0, 400].map((z) => [x, y, z])));
/**
 * 一段街区（两侧楼房 + 人行道 + 路灯），长 BLOCK 米，首尾相接循环后退。整段一次绘制
 * lod：0 近处全细节 / 1 三十米开外（省去窗棂、牛腿、橱窗里的剪影） / 2 路面倒影专用（只有体块和亮着的东西）
 */
export function streetBlock(lod = 0) {
  const near = lod === 0, ref = lod === 2, k = new Kit({ ao: 0.2 }), r = makeRng(12), LIT = [0.6, 0, 0.85], NEON = [0.6, 0, 1.15], INK = '#241820', CREAM = '#e8cfa4', W = 10.2;
  const wall = ['#6d3036', '#34504f', '#8a4030', '#4a2f42', '#7c4b34', '#2f4648', '#5c2630', '#9a5a3c'], sign = ['#ffb13c', '#ff6a3a', '#ffe0a0', '#ff8a4a'];
  const house = (q, w, h, idx) => { // 正面朝 +Z，宽 w；地面层是店面
    const c = wall[idx % wall.length], n = Math.max(2, Math.round(w / 2.3)), fl = Math.floor((h - 3.9) / 2.5), lit = sign[idx % 4];
    q.add(box(w - 0.1, h, 6, 0.05), c, 'matte', { y: h / 2, z: -3 }); q.add(box(w + 0.15, 0.5, 6.4, 0.08), idx % 2 ? CREAM : c, 'satin', { y: h - 0.1, z: -2.95 }); q.add(box(w + 0.05, 0.28, 0.5, 0.06), CREAM, 'satin', { y: 3.72, z: 0.1 });
    if (near) for (let i = 0; i < Math.round(w / 0.7); i++) q.add(bx(0.24, 0.3, 0.26), idx % 2 ? CREAM : c, 'satin', { x: -w / 2 + 0.45 + i * 0.7, y: h - 0.52, z: 0.12 }); // 檐口小牛腿
    for (let f = 0; f < fl; f++) for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / n, y = 5.05 + f * 2.5, on = r.chance(0.34), ac = !on && r.chance(0.22); if (ref && !on) continue;
      if (!ref) q.add(near ? bx(1.24, 1.72, 0.14) : quad(1.24, 1.72), CREAM, 'satin', { x, y, z: near ? 0.02 : 0.09 }); q.add(quad(0.98, 1.46), on ? (_x, yy) => (yy > y ? '#ffc446' : '#e28a2e') : '#1c2430', on ? LIT : 'paint', { x, y, z: 0.1, ao: 0 }); if (!near) continue;
      q.add(bx(0.06, 1.46, 0.05), INK, 'satin', { x, y, z: 0.12 }); q.add(bx(0.98, 0.06, 0.05), INK, 'satin', { x, y, z: 0.12 }); q.add(bx(1.4, 0.13, 0.32), CREAM, 'satin', { x, y: y - 0.92, z: 0.12 });
      if (ac) q.add(box(0.66, 0.44, 0.5, 0.05), '#8b8f88', 'satin', { x, y: y - 0.5, z: 0.32 });
    }
    // 店面：通亮的橱窗、条纹雨棚、招牌
    q.add(box(w - 0.6, 2.5, 0.2, 0.04), INK, 'satin', { y: 1.62, z: 0.06 }); for (let i = 0; i < n; i++) { const x = -w / 2 + 0.45 + ((w - 0.9) * (i + 0.5)) / n, d = i === (idx % n); q.add(quad((w - 0.9) / n - 0.22, 2.1), d ? '#5a2a26' : (_x, yy) => (yy > 1.9 ? '#ffc24c' : '#b4682a'), d ? 'satin' : LIT, { x, y: 1.5, z: 0.17, ao: 0 }); if (!d && near) { const ww = (w - 0.9) / n - 0.3; for (let j = 0; j < 4; j++) { const hh = r.range(0.35, 1.15); q.add(bx(ww * r.range(0.1, 0.2), hh, 0.02), '#4a1f1a', 'matte', { x: x - ww * 0.38 + (ww * 0.76 * j) / 3, y: 0.46 + hh / 2, z: 0.185, ao: 0 }); } q.add(bx(ww, 0.05, 0.02), '#4a1f1a', 'matte', { x, y: 1.78, z: 0.185, ao: 0 }); q.add(lathe([[0.03, 0.1], [0.2, -0.05], [0.03, 0.05]], 10, 0.01), '#3a1a18', 'matte', { x, y: 2.3, z: 0.2, ao: 0 }); } }
    if (!ref) for (let i = 0; i < Math.round(w / 0.62); i++) q.add(bx(0.58, 0.07, 1.5), i % 2 ? '#f3dcae' : c === '#34504f' || idx % 3 === 1 ? '#c8402a' : '#1f6f6b', 'matte', { x: -w / 2 + 0.42 + i * 0.62, y: 3.0, z: 0.78, rx: 0.42 });
    if (idx % 3 !== 2) { q.add(box(0.16, 2.6, 1.05, 0.05), INK, 'satin', { x: w * 0.36, y: 6, z: 0.8 }); for (let i = 0; i < 4; i++) q.both((p, s) => p.add(bx(0.03, 0.42, 0.66), lit, NEON, { x: w * 0.36 + s * 0.09, y: 5.1 + i * 0.6, z: 0.82, ao: 0 })); }
    if (idx % 4 === 0 && !ref) { for (const s of [-1, 1]) for (const z of [-1.6, -3.2]) q.add(cyl(0.07, 0.07, 1.5, 6), INK, 'satin', { x: w * 0.16 + s * 0.8, y: h + 0.75, z }); q.add(cyl(1.2, 1.2, 2.1, 16), '#6a3a2c', 'matte', { x: w * 0.16, y: h + 2.5, z: -2.4 }); q.add(cyl(1.32, 0.05, 0.8, 16, 0.02), INK, 'satin', { x: w * 0.16, y: h + 3.95, z: -2.4 }); }
    if (idx % 4 === 2) { q.add(box(w * 0.66, 2.3, 0.18, 0.04), '#c2402a', 'satin', { y: h + 2.2, z: -0.5 }); q.add(bx(w * 0.6, 1.9, 0.05), '#d98a3a', LIT, { y: h + 2.2, z: -0.38 }); for (const s of [-1, 1]) q.add(cyl(0.06, 0.06, 1.4, 6), INK, 'satin', { x: s * w * 0.26, y: h + 0.6, z: -0.6 }); }
  };
  for (const s of [-1, 1]) {
    k.add(box(3.6, 0.2, BLOCK, 0.04), '#6a4a4a', 'matte', { x: s * (W - 1.72), y: 0.08, z: -BLOCK / 2, ao: 0 }); k.add(box(0.26, 0.24, BLOCK, 0.05), '#b98d6c', 'matte', { x: s * 6.8, y: 0.1, z: -BLOCK / 2, ao: 0 });
    const ws = s < 0 ? [10, 13, 9, 14] : [12, 9, 14, 11], hs = s < 0 ? [9.4, 11.4, 6.6, 9.6] : [6.6, 9.2, 6.4, 11]; let z = 0;
    ws.forEach((w, i) => { k.at({ x: s * W, z: -z - w / 2, ry: (-s * Math.PI) / 2 }, (q) => house(q, w, hs[i], i + (s < 0 ? 0 : 5))); z += w; });
    for (let i = 0; i < 3; i++) { // 弯脖路灯
      const lz = -6 - i * (BLOCK / 3), x = s * 7.6; if (near) k.add(cyl(0.2, 0.13, 0.5, 10), INK, 'satin', { x, y: 0.4, z: lz }); k.add(cyl(0.075, 0.06, 5, 8), INK, 'satin', { x, y: 2.9, z: lz }); k.add(torus(0.62, 0.05, near ? 6 : 4, near ? 12 : 7, Math.PI), INK, 'satin', { x: x - s * 0.62, y: 5.35, z: lz });
      k.add(lathe([[0.06, 0.2], [0.36, -0.04], [0.33, -0.05], [0.06, 0.12]], near ? 14 : 8, 0.01), INK, 'satin', { x: x - s * 1.24, y: 5.3, z: lz }); k.add(sphere(0.2, near ? 10 : 6, near ? 8 : 5), '#ffc060', NEON, { x: x - s * 1.24, y: 5.22, z: lz });
    }
    if (near) { k.add(cyl(0.16, 0.16, 0.7, 10), '#c8402a', 'gloss', { x: s * 7.5, y: 0.5, z: -13 }); k.add(sphere(0.17, 10, 8), '#c8402a', 'gloss', { x: s * 7.5, y: 0.88, z: -13 }); // 消防栓
    k.add(box(0.7, 1.05, 0.6, 0.12), '#1f6f6b', 'paint', { x: s * 7.7, y: 0.72, z: -26 }); for (let i = 0; i < 3; i++) k.add(cyl(0.3, 0.34, 0.8, 12), i % 2 ? '#3a2c34' : '#4b3a3c', 'satin', { x: s * (8.4 + (i % 2) * 0.5), y: 0.58, z: -36 - i * 0.75 }); }
  }
  // 横过街道的彩旗与电线
  for (const [z, sag, bulbs] of [[-9, 1.2, 1], [-31, 1, 1]]) for (let i = 0; i <= 22; i++) { const u = i / 22, x = -W + u * W * 2, y = 7.4 - Math.sin(u * Math.PI) * sag; if (i < 22 && !ref) { const y2 = 7.4 - Math.sin(((i + 1) / 22) * Math.PI) * sag, dx = (W * 2) / 22; k.add(cyl(0.018, 0.018, Math.hypot(dx, y2 - y), 4, 0), INK, 'matte', { x: x + dx / 2, y: (y + y2) / 2, z, rz: Math.atan2(y2 - y, dx) - Math.PI / 2 }); } if (bulbs && i > 0 && i < 22) k.add(near ? sphere(0.085, 6, 5) : bx(0.12, 0.12, 0.12), i % 3 ? '#ffb850' : '#ff7a3a', NEON, { x, y: y - 0.14, z }); }
  const m = k.mesh({ cast: false, receive: false }), G = m.geometry; G.setIndex(facing(G, ref ? EYES.map(([x, y, z]) => [x, -y, z]) : EYES, true)); m.frustumCulled = false; return m;
}

/** 湿沥青：补丁、裂缝、水洼。一块 7×7 米，可平铺 */
export function wetRoad() {
  const N = tileNoise(8), BIG = N.grid(3, 3, 96), WET = N.grid(5, 4, 256, 0.31, 0.17), CR = N.grid(5, 4, 384, 0.6), CM = N.grid(3, 2, 64, 0.1, 0.7), M = bakeMaps(512, 512, (u, v, o) => {
    const g = N(u, v, 256), g2 = N(u, v, 96), big = BIG(u, v), wet = WET(u, v), pud = step(0.575, 0.6, wet), damp = step(0.47, 0.585, wet), cr = Math.abs(CR(u, v) - 0.5), crack = (1 - step(0.002, 0.007, cr)) * step(0.5, 0.62, CM(u, v)), patch = u > 0.14 && u < 0.44 && v > 0.55 && v < 0.86 ? 1 : 0;
    let l = mix(38, 62, big) + (g - 0.5) * 34 + (g2 - 0.5) * 16; l = mix(l, 34 + g * 10, patch * 0.7); l *= 1 - crack * 0.55; l *= 1 - Math.max(pud, damp * 0.6) * 0.55;
    o.r = l * 1.12; o.g = l * 0.84; o.b = l * 0.96; o.h = mix(0.5 + (g - 0.5) * 0.35 + (g2 - 0.5) * 0.25 - crack * 0.5 + patch * 0.06, 0.45, pud); o.k = mix(mix(mix(0.86, 0.6, big) + g * 0.12, 0.4, damp), 0.05, pud);
  }, { bump: 0.16 });
  return M;
}
