// 安全屋的空壳：水泥地、刷漆砖墙、木护墙、窗、卷帘门、屋架、霓虹招牌、海报，以及光柱和灯光锥。
import * as THREE from 'three';
import { Kit, box, cyl, lathe, quad, sphere, torus, tube } from '../art/kit.js';
import { Reflection } from '../core/reflect.js';
import { bakeMaps, bakeSteps, tileNoise, mix, step, rgb, motes, bx } from './surfaces.js';
import { litMap } from './bake.js';
import { neonTex, viewTex, posterTex, posterUV } from './garagePrints.js';

/** 房间：x -9.5..9.5，z -7..7，正面（+Z）敞开，地面一直铺到镜头脚下 */
export const ROOM = { x: 9.5, z: 7, h: 5.8, front: 14 };
export const C = { cream: '#efdcb4', teal: '#1f6f6b', tealD: '#14504f', ink: '#2a1d1a', red: '#ef4a2a', orange: '#f58a2c', gold: '#ffc23d', wood: '#a9703f', woodD: '#6b4128', steel: '#8d9a98', iron: '#2c3a3a' };
const { x: X, z: Z, h: H, front: F } = ROOM, WAIN = 1.5, HALF = Math.PI / 2;
/** 夕阳从左墙大窗斜射进来 */
export const SUNBEAM = { dir: [0.8, -0.44, -0.36], c: '#ffae6c', k: 9, win: [{ x: -X, z0: 2.3, z1: 5.7, y0: 2.75, y1: 4.95, nz: 5, ny: 3 }] };
/** 卷帘门在右墙 */
export const DOOR = { z: 2.5, w: 4.3, h: 3.9 };

// ---------------------------------------------------------------- 地面与墙
function* floorMaps(spots, q) {
  const N = tileNoise(21), BIG = N.grid(3, 3, 96), MID = N.grid(12, 3, 256), CR = N.grid(7, 4, 384, 0.2), CM = N.grid(4, 2, 64, 0, 0.4), a = [84, 81, 76], b = [134, 126, 114], D = Z + F;
  yield; const M = yield* bakeSteps(Math.round(768 * q), Math.round(850 * q), (u, v, o) => { // 整张地面一张图：分缝、油渍、走道磨亮、轮胎印
    const x = -X + u * X * 2, z = F - v * D, big = BIG(u, v), mid = MID(u, v), fine = N(u, v, 256);
    const sx = (x + X) / 3.8, sz = (z + Z) / 3.5, ix = Math.floor(sx), iz = Math.floor(sz), jx = Math.abs(sx - Math.round(sx)) * 3.8, jz = Math.abs(sz - Math.round(sz)) * 3.5, j = 1 - step(0.012, 0.035, Math.min(jx, jz)), slab = (((ix * 7 + iz * 13) % 5) / 5 - 0.4) * 0.16;
    let t = big * 0.75 + mid * 0.4 - 0.1 + slab, k = mix(0.6, 0.3, step(0.35, 0.7, big * 0.6 + mid * 0.4)) + (fine - 0.5) * 0.08, oil = 0;
    for (const [ox, oz, r, s] of spots) { const d = Math.hypot(x - ox, z - oz) / r + (mid - 0.5) * 0.9; oil = Math.max(oil, (1 - step(0.45, 1, d)) * s); }
    const cr = Math.abs(CR(u, v) - 0.5), crack = (1 - step(0.002, 0.008, cr)) * step(0.55, 0.65, CM(u, v));
    // 出车的两道轮胎印：从车位朝镜头左前方弯出去
    const tz = (z - 1.7) / 12, cx = 2.4 - (z - 1.7) * 0.71 + tz * tz * 5, tire = z > 3 && z < 13 ? Math.max(1 - step(0.09, 0.19, Math.abs(x - cx - 1.05)), 1 - step(0.09, 0.19, Math.abs(x - cx + 1.05))) * (0.3 + mid * 0.5) * (1 - step(9, 13, z)) : 0;
    for (let i = 0; i < 3; i++) { let c = mix(a[i], b[i], t) + (fine - 0.5) * 16; c *= 1 - j * 0.55 - crack * 0.4 - oil * 0.62 - tire * 0.4; if (i === 0) o.r = c; else if (i === 1) o.g = c; else o.b = c; }
    o.k = mix(k, 0.16, oil * 0.85) + j * 0.3; o.h = 0.5;
  }, { bump: 0 });
  const n = tileNoise(5), T = bakeMaps(256, 256, (u, v, o) => { o.h = n.fbm(u, v, 16, 4) + (n(u, v, 128) - 0.5) * 0.25; }, { bump: 0.35, rough: false, color: false }); T.normalMap.repeat.set(9, 10);
  return { map: M.map, roughnessMap: M.roughnessMap, normalMap: T.normalMap };
}
/** 刷过奶油漆的旧砖墙，2.4×2.4 米一块；漆皮剥落处露出红砖 */
function* brickMaps() {
  const N = tileNoise(33), TONE = N.grid(6, 4, 256), PEEL = N.grid(4, 5, 320, 0.3, 0.6), paint = rgb('#e2cb9c'), raw = rgb('#9a5236'), joint = rgb('#bda67c');
  yield; const M = yield* bakeSteps(512, 512, (u, v, o) => {
    const row = Math.floor(v * 24), q = u * 8 + (row % 2) * 0.5, c = Math.floor(q) % 8, fx = Math.abs(q - Math.floor(q) - 0.5) * 2, fy = Math.abs(v * 24 - row - 0.5) * 2, e = Math.max(step(0.9, 0.985, fx), step(0.74, 0.96, fy));
    const id = (((c * 37 + row * 91) % 17) / 17 - 0.5), n = TONE(u, v), f = N(u, v, 170), peel = step(0.605, 0.63, PEEL(u, v) + id * 0.05) * (1 - e * 0.6);
    for (let i = 0; i < 3; i++) { let p = mix(paint[i], joint[i], e * 0.75) * (0.93 + id * 0.1 + (n - 0.5) * 0.16 + (f - 0.5) * 0.06); p = mix(p, raw[i] * (0.85 + id * 0.5 + f * 0.25), peel); if (i === 0) o.r = p; else if (i === 1) o.g = p; else o.b = p; }
    o.h = 0.5 - e * 0.42 + (f - 0.5) * 0.1 + id * 0.08 - peel * 0.07; o.k = mix(0.62, 0.95, Math.max(e, peel)) + (f - 0.5) * 0.1;
  }, { bump: 0.75 });
  return M;
}

// ---------------------------------------------------------------- 静态构件（合并成一个网格，逐顶点烤光）
function shell(k) {
  // 护墙板：竖拼木条刷青绿漆，压条三色
  const wall = (w, o, skip = []) => k.at(o, (q) => {
    const n = Math.round(w / 0.42); for (let i = 0; i < n; i++) { const x = -w / 2 + (w * (i + 0.5)) / n; if (skip.some(([a, b]) => x > a && x < b)) continue; const c = i % 3 ? C.teal : '#1c6561'; q.add(box(w / n - 0.012, WAIN, 0.06, 0.012), c, 'satin', { x, y: WAIN / 2, z: 0.02, ao: 0.6 }); }
    const seg = (y, h, d, c, s, b = 0.01, z = d / 2) => { let a = -w / 2; const cut = [...skip].sort((p, r) => p[0] - r[0]); for (const [p, r] of [...cut, [w / 2, w / 2]]) { const L = p - a; if (L > 0.05) { const m = Math.max(1, Math.round(L / 1.1)); for (let i = 0; i < m; i++) q.add(box(L / m, h, d, b), c, s, { x: a + (L * (i + 0.5)) / m, y, z }); } a = r; } };
    seg(0.12, 0.24, 0.1, C.woodD, 'wood', 0.02); seg(1.53, 0.09, 0.13, C.woodD, 'polished', 0.02); [C.red, C.orange, C.gold].forEach((c, i) => seg(1.64 + i * 0.12, 0.115, 0.022, c, 'satin', 0.004)); seg(H - 0.12, 0.24, 0.22, C.woodD, 'wood', 0.03);
  });
  wall(X * 2, { z: -Z }); wall(Z * 2, { x: -X, ry: HALF }); wall(Z * 2, { x: X, ry: -HALF }, [[DOOR.z - DOOR.w / 2 - 0.2, DOOR.z + DOOR.w / 2 + 0.2]]);
  // 砖垛与工字钢柱，给长墙一个节奏
  for (const [x, z, ry] of [[-5.12, -Z, 0], [-9.44, 0.55, HALF], [9.44, -0.35, -HALF], [9.44, 5.4, -HALF]]) k.at({ x, z, ry }, (q) => { for (let i = 0; i < 7; i++) q.add(bx(0.2, H / 7, 0.05), C.iron, 'satin', { y: (H / 7) * (i + 0.5), z: 0.22 }); q.add(bx(0.05, H, 0.24), C.iron, 'satin', { y: H / 2, z: 0.1 }); q.add(bx(0.36, 0.06, 0.34), C.iron, 'satin', { y: 0.03, z: 0.12 }); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) q.add(sphere(0.018, 4, 3), C.steel, 'metal', { x: s * 0.07, y: 0.35 + i * 0.62, z: 0.25, ao: 0 }); });
  k.at({ x: 3.85, y: 3.62, z: -Z }, (q) => { q.add(box(3.55, 2.3, 0.08, 0.03), '#241816', 'satin', { z: 0.07 }); for (const s of [-1, 1]) { q.add(box(3.62, 0.06, 0.12, 0.015), C.iron, 'metal', { y: s * 1.15, z: 0.08 }); q.add(box(0.06, 2.3, 0.12, 0.015), C.iron, 'metal', { x: s * 1.78, z: 0.08 }); } }); // 霓虹招牌的黑底板
  // 屋架：钢桁架 + 木檩条 + 风管 + 水管
  for (const z of [-4.4, 0.2, 4.8]) { k.add(box(X * 2, 0.2, 0.18, 0.02), C.iron, 'satin', { y: H + 0.42, z }); k.add(box(X * 2, 0.16, 0.16, 0.02), C.iron, 'satin', { y: H - 0.32, z }); for (let i = 0; i < 16; i++) k.add(bx(0.07, 0.86, 0.06), C.iron, 'satin', { x: -X + 0.6 + i * 1.19, y: H + 0.05, z, rz: i % 2 ? 0.62 : -0.62 }); }
  for (let i = 0; i < 9; i++) k.add(box(0.16, 0.2, 20, 0.02), C.woodD, 'wood', { x: -8.8 + i * 2.2, y: H + 0.62, z: 3 }); k.add(bx(X * 2 + 0.4, 0.06, 21), '#2b1d18', 'wood', { y: H + 0.76, z: 3 });
  const duct = (z, x0, x1, y, r) => { k.add(cyl(r, r, x1 - x0, 20, 0.01), '#9aa39e', 'brushed', { x: (x0 + x1) / 2, y, z, rz: HALF }); for (let x = x0; x <= x1; x += 1.3) { k.add(torus(r + 0.015, 0.03, 5, 18), '#7f8a86', 'brushed', { x, y, z, ry: HALF }); k.add(cyl(0.012, 0.012, H - y + 0.4, 5), C.iron, 'satin', { x, y: y + (H - y + 0.4) / 2, z }); } }; duct(-6.1, -9.3, 9.3, 5.36, 0.26);
  for (const [y, z, c] of [[5.02, -6.86, '#8f4a30'], [4.86, -6.86, '#b8863c']]) { k.add(cyl(0.045, 0.045, 7.2, 8), c, 'brushed', { x: 5.8, y, z, rz: HALF }); } k.add(tube([[2.6, 5.02, -6.86], [2.44, 4.98, -6.86], [2.4, 4.8, -6.86], [2.4, 1.8, -6.86]], 0.045, 14, 8), '#8f4a30', 'brushed'); k.add(torus(0.13, 0.025, 6, 16), C.red, 'paint', { x: 2.4, y: 3.0, z: -6.72 });
  // 工业窗框
  const frame = (w, h, o, nx, ny) => k.at(o, (q) => { const f = C.iron; for (const s of [-1, 1]) { q.add(box(0.12, h + 0.24, 0.16, 0.02), f, 'satin', { x: s * (w / 2 + 0.05), z: 0.06 }); q.add(box(w + 0.3, 0.12, 0.16, 0.02), f, 'satin', { y: s * (h / 2 + 0.05), z: 0.06 }); } q.add(box(w + 0.5, 0.1, 0.34, 0.03), C.woodD, 'wood', { y: -h / 2 - 0.13, z: 0.14 }); for (let i = 1; i < nx; i++) q.add(bx(0.05, h, 0.07), f, 'satin', { x: -w / 2 + (w * i) / nx, z: 0.05 }); for (let i = 1; i < ny; i++) q.add(bx(w, 0.05, 0.07), f, 'satin', { y: -h / 2 + (h * i) / ny, z: 0.05 }); });
  frame(3.4, 2.2, { x: -X, y: 3.85, z: 4, ry: HALF }, 5, 3); frame(2.6, 1.15, { x: -7.2, y: 4.42, z: -Z }, 4, 2); frame(3.0, 1.3, { x: X, y: 4.2, z: -2.9, ry: -HALF }, 4, 2);
  // 卷帘门：波纹钢板、导轨、铁链、警示条，底下留一道缝
  k.at({ x: X, z: DOOR.z, ry: -HALF }, (q) => {
    for (let i = 0; i < 15; i++) q.add(box(DOOR.w, 0.27, 0.07, 0.03), i % 5 === 4 ? '#2b5a57' : '#35706b', 'paint', { y: 0.31 + i * 0.255, z: 0.02 }); q.add(box(DOOR.w, 0.13, 0.12, 0.02), C.iron, 'satin', { y: 0.2, z: 0.04 });
    for (let i = 0; i < 12; i++) q.add(bx(0.19, 0.12, 0.012), i % 2 ? C.gold : C.ink, 'satin', { x: -DOOR.w / 2 + 0.2 + i * 0.355, y: 0.2, z: 0.105, ao: 0 }); q.both((r, s) => { r.add(box(0.2, DOOR.h + 0.2, 0.2, 0.02), C.iron, 'satin', { x: s * (DOOR.w / 2 + 0.08), y: DOOR.h / 2, z: 0.06 }); }); q.add(box(DOOR.w + 0.6, 0.62, 0.6, 0.06), C.iron, 'satin', { y: DOOR.h + 0.25, z: 0.26 });
    q.both((r, s) => r.add(box(0.05, 0.3, 0.09, 0.02), C.gold, 'brass', { x: s * 0.32, y: 0.72, z: 0.09 })); for (let i = 0; i < 22; i++) q.add(torus(0.035, 0.01, 3, 6), C.steel, 'metal', { x: DOOR.w / 2 + 0.34, y: 1.1 + i * 0.13, z: 0.22, ry: i % 2 ? HALF : 0 });
  });
  // 墙上零碎：电箱、灭火器、管线、挂钟
  k.at({ x: X, z: 5.95, ry: -HALF }, (q) => { q.add(box(0.7, 0.95, 0.2, 0.03), '#6f7f7c', 'paint', { y: 2.2, z: 0.1 }); q.add(bx(0.16, 0.22, 0.05), C.red, 'gloss', { y: 2.3, z: 0.22 }); q.add(cyl(0.03, 0.03, 3, 6), '#6f7f7c', 'satin', { y: 4.1, z: 0.06 }); });
  k.at({ x: 5.02, z: -Z }, (q) => { q.add(cyl(0.11, 0.11, 0.5, 14, 0.04), C.red, 'paint', { y: 1.05, z: 0.2 }); q.add(cyl(0.04, 0.05, 0.1, 8), C.ink, 'satin', { y: 1.35, z: 0.2 }); q.add(tube([[0, 1.36, 0.22], [0.14, 1.3, 0.26], [0.13, 1.0, 0.26]], 0.018, 8, 6), C.ink, 'rubber'); });
}
/** 灯罩：外壳 out 上色漆，内壁 inn 刷白。内外分成两件，免得颜色在薄边上硬跳 */
export function shade(k, out, inn, c, o, seg = 28) { k.add(lathe([inn[0], ...[...out].reverse()], seg, 0.004), c, 'paint', o); k.add(lathe([...inn].reverse(), seg, 0.004), '#ffe9c4', 'satin', { ...o, ao: 0 }); }
/** 吊灯：红搪瓷灯罩，灯泡单独发亮 */
export function pendant(k, x, y, z, { r = 0.5, c = C.red, top = H + 0.4 } = {}) {
  k.add(cyl(0.018, 0.018, top - y - 0.25, 6), C.ink, 'rubber', { x, y: (top + y + 0.25) / 2, z }); k.add(cyl(0.07, 0.09, 0.14, 12), C.gold, 'brass', { x, y: y + 0.27, z });
  shade(k, [[0.08, 0.26], [r * 0.34, 0.17], [r, -0.13], [r + 0.012, -0.165]], [[r - 0.022, -0.165], [r * 0.3, 0.12], [0.05, 0.19]], c, { x, y, z }); k.add(sphere(0.11, 12, 9), '#ffd58a', [0.5, 0, 1.5], { x, y: y - 0.06, z });
}

// ---------------------------------------------------------------- 光锥与光柱
const VOL_V = `attribute vec4 tone; varying vec4 vT; varying vec3 vN, vP; varying float vY; void main(){ vT = tone; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vY = uv.y; gl_Position = projectionMatrix * viewMatrix * w; }`;
const VOL_F = `varying vec4 vT; varying vec3 vN, vP; varying float vY; uniform float t, k; float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h(i), h(i + vec3(1., 0., 0.)), f.x), mix(h(i + vec3(0., 1., 0.)), h(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(h(i + vec3(0., 0., 1.)), h(i + vec3(1., 0., 1.)), f.x), mix(h(i + vec3(0., 1., 1.)), h(i + vec3(1.)), f.x), f.y), f.z); }
  void main(){ vec3 v = cameraPosition - vP; float d = length(v), e = abs(dot(v / d, normalize(vN))); float a = pow(e, 2.2) * pow(max(vY, 0.), 1.6) * smoothstep(1.2, 3.5, d) * vT.a * k * (.62 + .76 * n(vP * 1.3 + vec3(t * .08, -t * .05, t * .06))); gl_FragColor = vec4(vT.rgb * a, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`;
/** 灯光锥：全部灯一次绘制。list: [{p, to, r 底半径, len, c, k}] */
export function lightCones(list) {
  const g = new THREE.CylinderGeometry(0.2, 1, 1, 40, 1, true); g.translate(0, -0.5, 0); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 1 } }, vertexShader: VOL_V, fragmentShader: VOL_F });
  const o = new THREE.InstancedMesh(g, m, list.length), tone = new Float32Array(list.length * 4), M = new THREE.Matrix4(), q = new THREE.Quaternion(), d = new THREE.Vector3(), dn = new THREE.Vector3(0, -1, 0), c = new THREE.Color();
  list.forEach((l, i) => { d.set(l.to[0] - l.p[0], l.to[1] - l.p[1], l.to[2] - l.p[2]).normalize(); q.setFromUnitVectors(dn, d); M.compose(new THREE.Vector3(...l.p), q, new THREE.Vector3(l.r, l.len, l.r)); o.setMatrixAt(i, M); c.set(l.c); tone.set([c.r, c.g, c.b, l.k], i * 4); });
  g.setAttribute('tone', new THREE.InstancedBufferAttribute(tone, 4)); o.frustumCulled = false; o.renderOrder = 5; return o;
}
/** 窗口斜射的光柱：沿阳光方向的一叠薄片，合起来就是一格一格的光 */
function sunShaft() {
  const w = SUNBEAM.win[0], D = new THREE.Vector3(...SUNBEAM.dir).normalize(), P = [], U = [], I = [], n = 10, L = 10.6;
  for (let i = 0; i < n; i++) for (const [a, b] of [[0, 1]]) { const z = w.z0 + ((w.z1 - w.z0) * (i + 0.5)) / n, y0 = w.y0 + (w.y1 - w.y0) * a, y1 = w.y0 + (w.y1 - w.y0) * b, s = P.length / 3; for (const [y, k] of [[y0, 0], [y1, 0], [y1, 1], [y0, 1]]) { P.push(w.x + D.x * L * k, y + D.y * L * k, z + D.z * L * k); U.push(k, y === y1 ? 1 : 0); } I.push(s, s + 1, s + 2, s, s + 2, s + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Color('#ff9c50') }, k: { value: 0.085 } },
    vertexShader: 'varying vec2 u; varying vec3 p; void main(){ u = uv; p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 u; varying vec3 p; uniform float t, k; uniform vec3 c; void main(){ float r = abs(fract(u.y * 3.) - .5) * 2.; float a = smoothstep(1., .7, r) * smoothstep(0., .03, u.x) * pow(max(1. - u.x, 0.), 1.1) * smoothstep(-.1, .5, p.y); a *= .8 + .2 * sin(p.x * 2.1 + t * .3) * sin(p.y * 3.3 - t * .23); gl_FragColor = vec4(c * k * a, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4; return o;
}

/**
 * 搭房间（分步函数）。slim：剔掉背对镜头的面；baker：烘焙器；lit：家具材质（吃 lit 属性），lit.poster(贴图) 造一张同样吃烘焙光的贴图材质；cones：灯锥列表
 * 返回 { group, floor, tick(t), flick(k) 霓虹亮度, gap 卷帘门缝的发光条, noReflect:[不进倒影的东西] }
 */
export function* buildRoom(engine, baker, lit, cones, spots, slim) {
  const g = new THREE.Group(), std = (o) => litMap(new THREE.MeshStandardMaterial(o)), D = Z + F;
  // 地面
  const fm = std({ ...(yield* floorMaps(spots, engine.tier >= 2 ? 1 : 0.7)), roughness: 1, normalScale: new THREE.Vector2(0.12, 0.12), ...(yield* baker.plane([-X, 0, F], [X * 2, 0, 0], [0, 0, -D], [0, 1, 0], 13, (s, t) => Math.min(s * X * 2, (1 - s) * X * 2, (1 - t) * D))) });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(X * 2, D), fm); floor.rotation.x = -HALF; floor.position.z = (F - Z) / 2; floor.receiveShadow = true; g.add(floor);
  const rf = new Reflection(engine, { y: 0, far: 40 }); rf.apply(fm, { strength: 0.1, edge: 0.75, blur: 2.6, gloss: 0.72, warp: 0.03, tint: '#fff2dc' }); rf.hide.push(floor);
  // 砖墙：三面共用贴图，各自一张光照
  const B = yield* brickMaps(); for (const t of Object.values(B)) t.repeat.set(1, 1);
  const wall = function* (w, pos, ry, o, u, n) { const pg = new THREE.PlaneGeometry(w, H - WAIN), uv = pg.attributes.uv, uv1 = uv.clone(); for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 2.4, (uv.getY(i) * (H - WAIN)) / 2.4); pg.setAttribute('uv1', uv1); const L = yield* baker.plane([o[0], WAIN, o[2]], u, [0, H - WAIN, 0], n, 12, (s, t) => Math.min(s * w, (1 - s) * w, (1 - t) * (H - WAIN) + 0.1)); L.lightMap.channel = L.aoMap.channel = 1; const m = new THREE.Mesh(pg, std({ ...B, roughness: 1, normalScale: new THREE.Vector2(0.8, 0.8), ...L })); m.position.set(pos[0], WAIN + (H - WAIN) / 2, pos[1]); m.rotation.y = ry; m.receiveShadow = true; g.add(m); };
  yield* wall(X * 2, [0, -Z], 0, [-X, 0, -Z], [X * 2, 0, 0], [0, 0, 1]); yield* wall(Z * 2, [-X, 0], HALF, [-X, 0, Z], [0, 0, -Z * 2], [1, 0, 0]); yield* wall(Z * 2, [X, 0], -HALF, [X, 0, -Z], [0, 0, Z * 2], [-1, 0, 0]);
  const k = new Kit({ ao: 0.05 }); shell(k); yield; const body = new THREE.Mesh(slim(yield* baker.geoSteps(k.geometry())), lit); body.receiveShadow = true; body.frustumCulled = false; g.add(body);
  // 窗外景色（自己发光）
  yield; const v = viewTex(), vm = new THREE.MeshBasicMaterial({ map: v, color: new THREE.Color(1.5, 1.5, 1.5), fog: false }), dim = new THREE.MeshBasicMaterial({ map: v, color: new THREE.Color(0.62, 0.62, 0.62), fog: false });
  const pane = (w, h, o, mat, u0, u1) => { const pg = new THREE.PlaneGeometry(w, h), uv = pg.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0)); const m = new THREE.Mesh(pg, mat); m.position.set(o.x, o.y, o.z); m.rotation.y = o.ry || 0; g.add(m); };
  pane(3.4, 2.2, { x: -X + 0.03, y: 3.85, z: 4, ry: HALF }, vm, 0.02, 0.48); pane(2.6, 1.15, { x: -7.2, y: 4.42, z: -Z + 0.03 }, dim, 0.52, 0.98); pane(3, 1.3, { x: X - 0.03, y: 4.2, z: -2.9, ry: -HALF }, dim, 0.54, 0.98);
  // 门缝透进来的光
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w, 0.17), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffa04a').multiplyScalar(3), fog: false })); gap.position.set(X - 0.02, 0.085, DOOR.z); gap.rotation.y = -HALF; g.add(gap);
  // 霓虹招牌
  yield; const nt = neonTex(); yield; nt.anisotropy = 8; const neon = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 2.06), new THREE.MeshBasicMaterial({ map: nt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(1.6, 1.6, 1.6), fog: false })); neon.position.set(3.85, 3.62, -Z + 0.16); neon.renderOrder = 3; g.add(neon);
  // 海报：一张图集一次绘制
  const spotsP = [[0, [-9.46, 3.55, 1.35], HALF, 1.0, 0.02], [5, [-9.45, 2.72, 1.75], HALF, 0.72, -0.05], [6, [2.9, 1.0, -6.9], 0, 0, 0], [1, [-4.0, 1.0, -6.9], 0, 0, 0], [3, [9.45, 2.85, -0.95], -HALF, 0.85, 0.03], [4, [-9.45, 2.75, -5.35], HALF, 0.72, 0.03], [2, [-9.45, 3.95, -5.5], HALF, 0.78, -0.04], [7, [9.45, 3.0, -5.6], -HALF, 0.8, -0.03], [1, [-5.12, 2.75, -6.66], 0, 0.34, 0.06]].filter((s) => s[3]);
  const pg = new Kit({ ao: 0 }), uvs = []; for (const [i, p, ry, w, rz] of spotsP) { pg.at({ x: p[0], y: p[1], z: p[2], ry }, (q) => q.add(quad(w, w * 1.39), '#ffffff', 'matte', { rz, ao: 0 })); const [u0, v0, u1, v1] = posterUV(i); uvs.push(u0, v1, u1, v1, u0, v0, u1, v0); }
  const geo = baker.geo(pg.geometry()); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); yield; const pt = posterTex(); yield; pt.anisotropy = 8; const posters = new THREE.Mesh(geo, lit.poster(pt)); posters.receiveShadow = true; g.add(posters);
  // 光柱、灯锥、浮尘
  const cone = lightCones(cones), shaft = sunShaft(), dust = motes(120, [[-9.2, 0.2, -3], [2, 5, 5.6]], { color: '#ffbe78', size: 0.016, k: 0.9 }); g.add(cone, shaft, dust);
  rf.hide.push(shaft, dust);
  return { group: g, floor, rf, neon, gap, cone, shaft, tick(t, h) { cone.material.uniforms.t.value = t; shaft.material.uniforms.t.value = t; dust.userData.tick(t, h); } };
}
