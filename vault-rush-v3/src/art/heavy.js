import { makeRng } from '../core/util.js';
// 大家伙：警用直升机与货运火车。壳体同样走 carkit 的连续曲面，窗框、铆钉、散热百叶压在弧面上。
import * as THREE from 'three';
import { box, taper, soft, cyl, ring, sphere, lathe, extrude, rrect, starPts, tube, torus, hexa, cachedGeo, cachedMesh } from './kit.js';
import { Sheet, Loaf, curve, panel, bead, mount, studs, soil, headlamp, round2, rect2, circle2, flip2, lodKey, trimmed } from './carkit.js';
import { texMat, textTex, fitText } from './materials.js';
import { LightKit, CH } from './carlights.js';
import { L } from '../i18n.js';

const PI = Math.PI, HPI = PI / 2, INK = '#241a1a', CREAM = '#fbecc9', CHR = '#eef2f2', GOLD = '#ffc23a', RED = '#e8401f', NAVY = '#24508f', STEEL = '#a9b7ba', NOE = { ao: 0 }, SIDE = { ry: -HPI }, sides = [1, -1];
const dual = (o, animate = () => {}, extra = {}) => { o.root = o; o.animate = animate; return Object.assign(o, extra); };
const sharedM = (m) => { m.userData.shared = true; return m; };
const _g = new THREE.Color(), _d = new THREE.Color('#0a1719');
const pane = (y0, y1, hi = '#3b6e6b') => (x, y) => _g.set(hi).lerp(_d, Math.min(1, Math.max(0, (y1 - y) / Math.max(0.05, (y1 - y0) * 0.6))));

// ---------------------------------------------------------------- 直升机
/** 机身：绕 z 轴的一圈圈椭圆，u = 从顶上往左（−x）转的角度，v = z */
const HX = curve([[-4.0, 0.07], [-3, 0.12], [-1.9, 0.24], [-1.15, 0.52], [-0.4, 0.8], [0.3, 0.84], [0.9, 0.74], [1.25, 0.5], [1.44, 0.2], [1.5, 0.02]]), HT = curve([[-4.0, 0.08], [-3, 0.13], [-1.9, 0.25], [-1.15, 0.5], [-0.4, 0.72], [0.3, 0.76], [0.9, 0.62], [1.25, 0.4], [1.44, 0.16], [1.5, 0.02]]), HB = curve([[-4.0, 0.08], [-3, 0.13], [-1.9, 0.26], [-1.2, 0.56], [-0.4, 0.74], [0.4, 0.74], [0.95, 0.6], [1.25, 0.42], [1.44, 0.18], [1.5, 0.02]]), HY = curve([[-4.0, 1.92], [-2.2, 1.78], [-0.8, 1.42], [0.6, 1.3], [1.5, 1.12]]);
const hull = new Sheet((u, z, o) => { const c = Math.cos(u), s = Math.sin(u); o.set(-HX(z) * Math.sign(s) * Math.abs(s) ** 0.86, HY(z) + (c > 0 ? HT(z) : HB(z)) * Math.sign(c) * Math.abs(c) ** 0.9, z); });
const buildHeli = (k) => {
  const i0 = k.pos.length / 3, P = (o, c, x = {}, surf = 'paint') => k.add(panel(hull, o, { step: [0.22, 0.14], far: 0.6, tol: 0.97, edge: 0, ...x }), c, surf, NOE), a0 = -PI, a1 = PI, wl = 1.98; // wl：玻璃与下巴的分界角
  const G = pane(0.95, 1.95, '#6ea6a0');
  for (const s of sides) {
    const f = s > 0 ? (p) => p : flip2, door = f(round2([[0.62, 0.62], [1.62, 0.66], [1.62, -0.12], [0.62, -0.12]], 0.1, 3)), rear = f(round2([[0.78, -0.26], [1.5, -0.26], [1.36, -0.78], [0.86, -0.78]], 0.09, 3));
    P(f([[0, -3.95], [PI, -3.95], [PI, 0.74], [0, 0.74]]), NAVY, { holes: [door, rear] }); // 机身后段与尾梁
    P(f([[0, 0.74], [wl, 0.74], [wl, 1.47], [0, 1.47]]), G, {}, 'glassy'); P(f([[wl, 0.74], [PI, 0.74], [PI, 1.47], [wl, 1.47]]), NAVY); // 玻璃机头 + 下巴
    for (const [o, w] of [[door, 0.026], [rear, 0.02]]) { P(o, G, { lift: -0.012 }, 'glassy'); k.add(bead(hull, o, { w, h: 0.02, closed: true, n: 3, step: 0.22 }), CREAM, 'gloss', NOE); }
    k.add(bead(hull, f([[0, 0.74], [wl, 0.74], [wl, 1.44]]), { w: 0.03, h: 0.024, n: 3, step: 0.16 }), CREAM, 'gloss', NOE); k.add(bead(hull, f([[0.86, 0.76], [0.86, 1.4]]), { w: 0.014, h: 0.018, n: 3, step: 0.12 }), CREAM, 'gloss', NOE);
    for (const z of [0.7, -0.17]) k.add(bead(hull, f([[0.4, z], [2.5, z]]), { w: 0.008, h: 0.003, n: 2, step: 0.2 }), '#120b0d', 'matte', NOE); P(f([[1.72, 0.7], [2.16, 0.7], [2.0, -1.5], [1.72, -1.5]]), CREAM, { lift: 0.016, step: 0.12, far: 0.3 }); P(f([[1.62, -1.5], [2.0, -1.5], [1.86, -3.7], [1.7, -3.7]]), CREAM, { lift: 0.01, step: 0.12, far: 0.4 });
    k.add(bead(hull, f([[2.24, 0.7], [2.08, -1.5], [1.94, -3.7]]), { w: 0.035, h: 0.01, n: 3, step: 0.3 }), GOLD, 'paint', NOE); for (const z of [-1.6, -2.4, -3.2]) k.add(bead(hull, f([[0, z], [PI, z]]), { w: 0.02, h: 0.012, n: 2, step: 0.4 }), '#1c3f73', 'satin', NOE); studs(k, hull, f([[0.5, -1.72], [0.5, -3.5]]), 0.16, 0.012, '#7f9cc4');
    // 起落架
    k.add(tube([[0.82 * s, 0.05, -1.3], [0.84 * s, 0.045, 0], [0.84 * s, 0.05, 1.3], [0.83 * s, 0.12, 1.52], [0.82 * s, 0.28, 1.66]], 0.048, 14, 8), STEEL, 'brushed', NOE); k.add(box(0.13, 0.03, 1.5, 0.01), INK, 'rubber', { x: 0.86 * s, y: 0.1, z: 0.05, ao: 0 }); for (const z of [-0.6, 0.7]) { k.add(tube([[0.84 * s, 0.06, z], [0.68 * s, 0.42, z * 0.92], [0.42 * s, 0.68, z * 0.85]], 0.034, 6, 7), STEEL, 'brushed', NOE); k.add(cyl(0.06, 0.06, 0.1, 8, 0.01), INK, 'satin', { x: 0.84 * s, y: 0.055, z, rx: HPI, ao: 0 }); }
    // 发动机舱：进气口、排气
    k.add(lathe([[0.1, -0.02], [0.16, 0], [0.17, 0.05], [0.14, 0.1], [0.12, 0.02]], 14, 0, { smooth: true }), CHR, 'chrome', { x: 0.3 * s, y: 2.2, z: 0.44, rx: HPI, ao: 0 }); k.add(cyl(0.12, 0.12, 0.01, 12, 0), '#0a0708', 'matte', { x: 0.3 * s, y: 2.2, z: 0.47, rx: HPI, ao: 0 }); k.add(tube([[0.3 * s, 2.2, -0.75], [0.36 * s, 2.24, -1.02], [0.5 * s, 2.28, -1.18]], 0.085, 6, 10), '#6d625e', 'brushed', NOE); k.add(cyl(0.06, 0.06, 0.02, 10, 0), '#080607', 'matte', { x: 0.515 * s, y: 2.285, z: -1.2, ry: s * 0.75, rx: HPI, ao: 0 });
    k.add(taper(0.62, 0.05, 0.34, 0.56, 0.26, 0.015), CREAM, 'gloss', { x: 0.42 * s, y: 1.95, z: -3.05, ao: 0 }); k.add(box(0.04, 0.34, 0.36, 0.015), RED, 'gloss', { x: 0.75 * s, y: 1.98, z: -3.05, ao: 0 });
    k.at(mount(hull, s * 1.86, 0.24, 0.012), (q) => { q.add(cyl(0.25, 0.25, 0.014, 24, 0.003), NAVY, 'gloss', { rx: HPI, ao: 0 }); q.add(ring(0.235, 0.215, 0.022, 24, 0), GOLD, 'gold', { rx: HPI, ao: 0 }); q.add(extrude(starPts(0.17, 0.075), 0.03, 0.006), GOLD, 'gold', { z: 0.005, ao: 0 }); });
  } void a0; void a1;
  k.add(bead(hull, [[0, 0.76], [0, 1.44]], { w: 0.022, h: 0.022, n: 3, step: 0.1 }), CREAM, 'gloss', NOE); k.add(soft(0.66, 0.4, 1.35, 0.15, 2), CREAM, 'gloss', { y: 2.17, z: -0.2 }); for (let i = 0; i < 5; i++) k.add(box(0.5, 0.012, 0.03, 0), INK, 'satin', { y: 2.374, z: -0.72 + i * 0.07, ao: 0 });
  k.add(lathe([[0.2, 0], [0.17, 0.06], [0.09, 0.12], [0.07, 0.4], [0, 0.4]], 14, 0.004, { smooth: true }), STEEL, 'brushed', { y: 2.34, z: -0.1 });
  k.add(extrude([[-4.02, 1.62], [-3.38, 1.86], [-3.6, 2.2], [-3.82, 2.72], [-4.12, 2.7], [-4.0, 2.2], [-4.2, 1.5], [-4.02, 1.44]], 0.1, 0.03), RED, 'paint', SIDE); k.add(extrude([[-3.84, 2.42], [-3.92, 2.6], [-4.06, 2.6], [-4.02, 2.42]], 0.106, 0.004), CREAM, 'gloss', SIDE);
  k.add(tube([[0.0, 1.55, -3.95], [0, 1.28, -4.1], [0, 1.24, -4.22]], 0.02, 5, 6), STEEL, 'metal', NOE); k.add(lathe([[0, 0.16], [0.05, 0.13], [0.066, 0.06], [0.06, 0]], 10, 0, { smooth: true }), '#ff1c06', [0.4, 0, 0.6], { y: 2.7, z: -3.98, ao: 0 });
  k.add(cyl(0.05, 0.05, 0.16, 8, 0), STEEL, 'metal', { y: 0.6, z: 0.95 }); k.add(lathe([[0, 0.14], [0.13, 0.12], [0.19, 0.02], [0.2, -0.12], [0.17, -0.12]], 16, 0.004, { smooth: true }), INK, 'satin', { y: 0.49, z: 0.95 }); k.add(torus(0.185, 0.016, 6, 18), CHR, 'chrome', { y: 0.37, z: 0.95, rx: HPI, ao: 0 }); k.add(cyl(0.17, 0.17, 0.02, 16, 0), '#fff6d8', 'hot', { y: 0.385, z: 0.95 });
  soil(k, i0, { dark: (x, y, z, nx, ny) => (ny < 0 ? -ny * 0.3 : 0) + (z < -1 && z > -1.7 && Math.abs(x) > 0.2 && y > 1.8 ? 0.35 : 0) });
};
export function createHeli() {
  const g = new THREE.Group(); g.add(cachedMesh('heli' + lodKey(), (k) => trimmed(() => { buildHeli(k); })));
  const rotor = new THREE.Group(); rotor.position.set(0, 2.76, -0.1); g.add(rotor);
  rotor.add(cachedMesh('heli_rotor', (k) => { k.add(lathe([[0, 0.12], [0.07, 0.11], [0.12, 0.05], [0.14, -0.04], [0, -0.06]], 12, 0.004, { smooth: true }), CHR, 'chrome'); for (let i = 0; i < 4; i++) k.at({ ry: (i * PI) / 2 }, () => { k.add(box(0.5, 0.05, 0.09, 0.012), STEEL, 'brushed', { x: 0.3, ao: 0 }); k.add(hexa([[0.5, -0.02, -0.1], [2.95, 0.02, -0.1], [0.5, -0.006, -0.1], [2.95, 0.034, -0.1], [0.5, -0.034, 0.1], [2.95, -0.004, 0.1], [0.5, -0.012, 0.1], [2.95, 0.02, 0.1]], 0.004), INK, 'satin', NOE); k.add(box(0.34, 0.03, 0.206, 0.004), GOLD, 'gloss', { x: 2.72, y: 0.016, ao: 0 }); k.add(box(0.1, 0.031, 0.206, 0.004), RED, 'gloss', { x: 2.46, y: 0.012, ao: 0 }); }); }));
  const disc = new THREE.Mesh(cachedGeo('heli_disc', () => new THREE.CircleGeometry(3.0, 40).rotateX(-HPI)), blurMat()); disc.position.copy(rotor.position); disc.renderOrder = 4; g.add(disc);
  const tail = new THREE.Group(); tail.position.set(0.14, 2.12, -3.86); g.add(tail); tail.add(cachedMesh('heli_tail', (k) => { for (let i = 0; i < 2; i++) { k.add(box(0.025, 1.14, 0.11, 0.008), CREAM, 'gloss', { rx: (i * PI) / 2 }); for (const s of sides) k.add(box(0.027, 0.14, 0.112, 0.006), RED, 'gloss', { rx: (i * PI) / 2, y: i ? 0 : s * 0.5, z: i ? s * 0.5 : 0, ao: 0 }); } k.add(cyl(0.07, 0.05, 0.1, 10, 0.012), CHR, 'chrome', { rz: HPI }); }));
  const spot = new THREE.Object3D(); spot.position.set(0, 0.36, 0.95); g.add(spot);
  const cone = new THREE.Mesh(cachedGeo('heli_cone', () => { const c = new THREE.CylinderGeometry(0.16, 2.6, 12, 32, 1, true); c.translate(0, -6, 0); return c; }), coneMat()); cone.renderOrder = 5; spot.add(cone);
  const L = new LightKit(); L.halo(0, 0.36, 0.95, 1.6, '#ffe9b8', 1.2, 'head', [0, -1, 0.3], 0.3).halo(0, 2.82, -3.98, 0.9, '#ff2410', 1.6, 'red', null, 0.2).halo(0.9, 0.98, 0.1, 0.8, '#2a62ff', 1.6, 'blue', [1, 0, 0], 0.3).halo(-0.9, 0.98, 0.1, 0.8, '#ff2410', 1.6, 'boost', [-1, 0, 0], 0.3); const li = L.build(); g.add(li);
  Object.assign(g.userData, { spot, rotor, tail }); let t = makeRng(g.id)() * 5;
  return dual(g, (dt) => { t += dt; rotor.rotation.y += dt * 24; tail.rotation.x += dt * 38; const c = li.userData.ch, p = (a) => Math.max(0, Math.sin(a)) ** 6; c[CH.red] = p(t * 5.2); c[CH.blue] = p(t * 7); c[CH.boost] = p(t * 7 + PI); });
}
let _blur, _cone;
/** 旋翼虚影：四道扇形淡淡扫过，边缘一圈金色叶尖 */
const blurMat = () => (_blur ||= sharedM(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 q; void main(){ float r = length(q), a = .07 + .13 * smoothstep(.15, .9, r); vec3 c = mix(vec3(.05, .035, .035), vec3(.75, .42, .06), smoothstep(.86, .9, r) * .8); a *= smoothstep(1., .97, r) * (.8 + .2 * sin(r * 60.)); gl_FragColor = vec4(c, a); }' })));
const coneMat = () => (_cone ||= sharedM(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float t, f; void main(){ t = -position.y / 12.; vec4 m = modelViewMatrix * vec4(position, 1.); f = abs(dot(normalize(normalMatrix * normal), normalize(m.xyz))); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying float t, f; void main(){ gl_FragColor = vec4(vec3(1., .9, .64) * pow(max(f, 0.), 1.5) * (.34 * pow(clamp(1. - t, 0., 1.), 1.7) + .015 * clamp(1. - t, 0., 1.)), 1.); }' })));

// ---------------------------------------------------------------- 火车
const wheelset = (k, zz) => { // 两轴转向架：侧架、弹簧、闸瓦
  for (const s of sides) {
    k.add(extrude([[-1.15, 0.5], [-0.85, 0.74], [0.85, 0.74], [1.15, 0.5], [0.86, 0.36], [0.34, 0.42], [-0.34, 0.42], [-0.86, 0.36]], 0.14, 0.02), '#332a2c', 'satin', { ...SIDE, x: 1.02 * s, z: zz, ao: 0.2 });
    for (const o of [-0.62, 0.62]) { const first = k.idx.length; k.add(lathe(lodKey() > 1 ? [[0.1, 0.07], [0.3, 0.05], [0.36, 0.09], [0.44, 0.09], [0.46, -0.05], [0.5, -0.07], [0.5, -0.1], [0, -0.1]] : [[0.1, 0.07], [0.3, 0.05], [0.44, 0.09], [0.5, -0.07], [0.5, -0.1]], 14, 0), '#6d6568', 'metal', { x: 0.82 * s, y: .396, z: zz + o, rz: -s * HPI, sx: .8, sz: .8, ao: 0.2 }); (k.rail ||= []).push([first,k.idx.length,.82*s,.396,zz+o]); k.add(cyl(0.1, 0.08, 0.1, 10, 0.02), GOLD, 'gloss', { x: 1.12 * s, y: .396, z: zz + o, rz: -s * HPI, ao: 0 }); }
    for (const o of [-0.13, 0.13]) k.add(lathe(lodKey() > 1 ? [[0.07, -0.02], [0.1, 0.0], [0.07, 0.04], [0.1, 0.08], [0.07, 0.12], [0.1, 0.16], [0.07, 0.2]] : [[0.09, 0], [0.09, 0.2]], 8, 0, { smooth: true }), STEEL, 'metal', { x: 1.12 * s, y: 0.46, z: zz + o, ao: 0 });
  }
  k.add(box(1.36, 0.3, 1.9, 0.04), '#1c1517', 'matte', { y: 0.68, z: zz });
};
const coupler = (k, z) => { for (const s of sides) { k.add(cyl(0.07, 0.07, 0.26, 10, 0.01), STEEL, 'metal', { x: 0.62 * s, y: 0.98, z: z * 4.38, rx: HPI, ao: 0 }); k.add(cyl(0.19, 0.19, 0.05, 14, 0.015), INK, 'satin', { x: 0.62 * s, y: 0.98, z: z * 4.5, rx: HPI, ao: 0 }); } k.add(box(0.26, 0.24, 0.3, 0.05), '#4a4245', 'metal', { y: 0.86, z: z * 4.42 }); };
const ladder = (k, x, z, y0, y1, ax = 'z') => { for (const o of [-0.17, 0.17]) k.add(cyl(0.016, 0.016, y1 - y0, 6, 0), CREAM, 'gloss', { x: x + (ax === 'x' ? o : 0), y: (y0 + y1) / 2, z: z + (ax === 'z' ? o : 0), ao: 0 }); for (let y = y0 + 0.12; y < y1; y += 0.28) k.add(cyl(0.012, 0.012, 0.34, 5, 0), CREAM, 'gloss', { x, y, z, ...(ax === 'z' ? { rx: HPI } : { rz: HPI }), ao: 0 }); };
/** 流线型内燃机车：朱红车身、奶油腰带、斗牛犬鼻子 */
const buildLoco = (k) => {
  wheelset(k, 2.75); wheelset(k, -2.85); k.add(box(2.5, 0.26, 8.7, 0.05), INK, 'satin', { y: 0.97 }); const i0 = k.pos.length / 3, y0 = 1.02;
  const S = new Loaf({ W: 1.42, zf: 4.62, zb: -4.42, df: 1.1, db: 0.14, pf: 2.7, qf: 2.1, pb: 9, qb: 2.4, hw: curve([[y0, 0.97], [1.3, 1], [2.8, 1], [3.3, 0.97]]), sf: curve([[y0, 0.12], [1.35, 0], [1.9, 0.1], [2.42, 0.42], [2.56, 0.92], [3.3, 1.42]]), lf: 2.5, y1: 3.28, ry: 0.42, rk: 0.4, crown: 0.06, pull: 0.12 }), U = (z) => S.uz(z), P = (o, c, x = {}, surf = 'paint') => k.add(panel(S, o, { step: 0.2, far: 0.9, tol: 0.97, ...x }), c, surf, NOE), GL = pane(2.6, 3.2);
  for (const s of sides) {
    const f = s > 0 ? (p) => p : flip2, cab = f(round2([[U(2.42), 2.62], [U(1.62), 2.62], [U(1.62), 3.2], [U(2.2), 3.2]], 0.08, 3)), ws = f(round2([[0.05, 2.64], [0.94, 2.64], [0.88, 3.18], [0.05, 3.18]], 0.09, 3)), ports = [0.1, -1.5, -3.1].map((z) => circle2(s * U(z), 2.72, 0.24, 18));
    const rawE = (u, v) => Math.abs(u) < 1e-3 || Math.abs(Math.abs(u) - S.U) < 1e-3 || v > S.V - 1e-3 || Math.abs(v - 1.62) < 1e-3 || Math.abs(v - 2.12) < 1e-3;
    P(f([[0, y0], [S.U, y0], [S.U, 1.62], [0, 1.62]]), '#c4391f', { raw: rawE }); P(f([[0, 1.62], [S.U, 1.62], [S.U, 2.12], [0, 2.12]]), CREAM, { raw: rawE }); P(f([[0, 2.12], [S.U, 2.12], [S.U, S.V], [0, S.V]]), '#d2432a', { raw: rawE, holes: [cab, ws, ...ports] });
    for (const o of [cab, ws]) { P(o, GL, { lift: -0.02, edge: 0 }, 'glassy'); k.add(bead(S, o, { w: 0.032, h: 0.026, closed: true, n: 3 }), CHR, 'chrome', NOE); } for (const o of ports) { P(o, pane(2.45, 2.95), { lift: -0.02, edge: 0 }, 'glassy'); k.add(bead(S, o, { w: 0.034, h: 0.03, closed: true, n: 3 }), CHR, 'chrome', NOE); }
    for (const v of [1.62, 2.12]) k.add(bead(S, f([[0, v], [S.U, v]]), { w: 0.024, h: 0.02, n: 3 }), GOLD, 'gold', NOE);
    for (const z of [-0.7, -2.3]) for (let j = 0; j < 6; j++) k.add(bead(S, f([[U(z + 0.42), 2.46 + j * 0.1], [U(z - 0.42), 2.46 + j * 0.1]]), { w: 0.03, h: 0.032, n: 2 }), '#a93220', 'gloss', NOE); // 百叶
    for (const v of [1.12, 3.32]) studs(k, S, f([[U(3.2), v], [U(-4.3), v]]), 0.32, 0.022, '#f0b89a'); k.add(bead(S, f([[U(1.42), 1.1], [U(1.42), 3.3], [U(0.72), 3.3], [U(0.72), 1.1]]), { w: 0.01, h: 0.003, n: 2 }), '#140b0b', 'matte', NOE); for (const z of [1.5, 0.64]) k.add(cyl(0.02, 0.02, 1.2, 6, 0), CHR, 'chrome', { x: 1.5 * s, y: 1.75, z, ao: 0 });
    k.at(mount(S, s * 0.92, 1.86, 0.03), (q) => headlamp(q, 0.2)); k.at(mount(S, s * 0.92, 1.36), (q) => q.add(cyl(0.07, 0.07, 0.05, 10, 0.01), '#ff9a1a', 'warm', { rx: HPI, z: 0.02, ao: 0 }));
    k.add(bead(S, [[s * 0.3, 2.66], [s * 0.66, 2.98]], { w: 0.012, h: 0.02, lift: 0.01, n: 2 }), INK, 'rubber', NOE); k.add(taper(0.2, 0.36, 3.0, 0.16, 2.8, 0.05), '#332a2c', 'satin', { x: 1.0 * s, y: 0.62, z: -0.05 });
  }
  // 鼻尖金星与翅膀
  k.at(mount(S, 0, 1.88, 0.02), (q) => { q.add(cyl(0.3, 0.3, 0.05, 28, 0.012), RED, 'gloss', { rx: HPI, ao: 0 }); q.add(ring(0.31, 0.275, 0.07, 28, 0.01), GOLD, 'gold', { rx: HPI, ao: 0 }); q.add(extrude(starPts(0.22, 0.1), 0.06, 0.012), GOLD, 'gold', { z: 0.03, ao: 0 }); }); for (const s of sides) for (let i = 0; i < 3; i++) k.add(bead(S, [[s * 0.36, 1.99 - i * 0.11], [s * (0.68 - i * 0.05), 1.99 - i * 0.11]], { w: 0.03, h: 0.04, n: 3 }), GOLD, 'gold', NOE);
  k.at(mount(S, 0, 2.46, 0.05), (q) => { q.add(lathe([[0.27, 0], [0.28, 0.08], [0.24, 0.13], [0.22, 0.09]], 20, 0.004, { smooth: true }), CHR, 'chrome', { rx: HPI, ao: 0 }); q.add(sphere(0.22, 14, 8), '#fff2c8', 'hot', { sz: 0.35, z: 0.05, ao: 0 }); });
  k.add(hexa([[-1.3, 0.24, 4.3], [1.3, 0.24, 4.3], [-1.32, 1.02, 4.15], [1.32, 1.02, 4.15], [-0.75, 0.24, 4.98], [0.75, 0.24, 4.98], [-0.95, 1.0, 4.62], [0.95, 1.0, 4.62]], 0.05), GOLD, 'gloss'); for (let i = -2; i < 3; i++) k.add(hexa([[-0.1, 0, 0], [0.1, 0, 0], [-0.1, 0.76, -0.37], [0.1, 0.76, -0.37], [-0.1, 0, 0.03], [0.1, 0, 0.03], [-0.1, 0.76, -0.34], [0.1, 0.76, -0.34]].map(([x, y, z]) => [x + i * 0.34 + (y - 0.35) * 0.12, y + 0.24, z + 4.98]), 0.004), INK, 'satin', NOE);
  for (const zz of [-3.3, -1.9, -0.5]) { k.add(lathe([[0, 0.1], [0.5, 0.1], [0.56, 0.0], [0.56, -0.12]], 22, 0.012), '#a93220', 'gloss', { y: 3.76, z: zz }); k.add(cyl(0.44, 0.44, 0.03, 18, 0), '#0d0809', 'matte', { y: 3.86, z: zz, ao: 0 }); for (let i = 0; i < 4; i++) k.add(box(0.86, 0.02, 0.03, 0), STEEL, 'metal', { y: 3.885, z: zz, ry: (i * PI) / 4, ao: 0 }); } for (const s of sides) k.add(lathe([[0.03, 0], [0.04, 0.2], [0.09, 0.42], [0.13, 0.46]], 12, 0, { smooth: true }), GOLD, 'gold', { x: 0.14 * s, y: 3.84, z: 1.4 + 0.1 * s, rx: HPI, ao: 0 }); k.add(box(0.44, 0.12, 0.12, 0.02), INK, 'satin', { y: 3.77, z: 1.5 });
  coupler(k, -1); soil(k, i0, { dark: (x, y) => (y < 1.4 ? (1.4 - y) * 0.7 : 0) + (y > 3.6 ? 0.15 : 0) });
};
const CAR = [['#1f7a72', '#155a55'], ['#e0962c', '#a8651a'], ['#4d7f96', '#33596b'], ['#b84a32', '#7f3222']];
const buildCar = (type, ci) => (k) => {
  const [c, d] = CAR[ci]; wheelset(k, 2.7); wheelset(k, -2.7); k.add(box(2.6, 0.26, 8.5, 0.05), '#2c2224', 'satin', { y: 0.95 }); k.add(box(0.3, 0.2, 9.0, 0.03), INK, 'satin', { y: 0.86 }); coupler(k, 1); coupler(k, -1); const i0 = k.pos.length / 3;
  if (type === 0) { // 棚车：瓦楞侧板、推拉门、车顶走道
    k.add(box(2.7, 2.55, 8.3, 0.06), c, 'gloss', { y: 2.36 }); k.add(extrude([[-1.44, 0], [1.44, 0], [1.3, 0.1], [0, 0.24], [-1.3, 0.1]], 8.44, 0.02), CREAM, 'satin', { y: 3.62 }); k.add(box(0.56, 0.05, 8.2, 0.01), '#8f5f35', 'wood', { y: 3.9 });
    for (const s of sides) { for (let j = 0; j < 13; j++) { const z = -3.95 + j * 0.658; if (Math.abs(z) > 1.12) k.add(taper(0.07, 2.4, 0.2, 0.07, 0.2, 0.02), d, 'gloss', { x: 1.37 * s, y: 2.34, z, ao: 0.1 }); } k.add(box(0.08, 2.2, 2.0, 0.02), CREAM, 'gloss', { x: 1.37 * s, y: 2.28 }); for (const [y, h] of [[1.24, 0.1], [2.28, 0.08], [3.32, 0.1]]) k.add(box(0.1, h, 2.0, 0.02), RED, 'gloss', { x: 1.385 * s, y, ao: 0 }); k.add(box(0.06, 0.4, 0.06, 0.015), STEEL, 'metal', { x: 1.45 * s, y: 2.0, z: 0.82, ao: 0 }); for (const y of [1.12, 3.46]) k.add(box(0.12, 0.09, 4.3, 0.02), INK, 'satin', { x: 1.4 * s, y, z: s * 0.9, ao: 0 }); k.at({ x: 1.42 * s, y: 2.55, ry: s * HPI }, (q) => q.add(extrude(starPts(0.34, 0.15), 0.05, 0.01), GOLD, 'gold', NOE)); ladder(k, 1.45 * s, -3.62 * s, 1.1, 3.6); }
  } else if (type === 1) { // 罐车：封头、箍带、人孔、走台栏杆
    k.add(lathe([[0, -4.12], [0.5, -4.08], [1.0, -3.9], [1.25, -3.62], [1.32, -3.3], [1.32, 3.3], [1.25, 3.62], [1.0, 3.9], [0.5, 4.08], [0, 4.12]], 30, 0, { smooth: true }), c, 'paint', { y: 2.38, rx: HPI }); for (const zz of [-2.7, -0.92, 0.92, 2.7]) k.add(torus(1.325, 0.045, 6, 34), CREAM, 'gloss', { y: 2.38, z: zz, sz: 1.8, ao: 0 }); k.add(lathe([[1.335, -0.42], [1.34, 0.42]], 34, 0, { smooth: true }), CREAM, 'gloss', { y: 2.38, rx: HPI, ao: 0 });
    k.add(lathe([[0, 0.5], [0.3, 0.46], [0.44, 0.34], [0.47, 0], [0.58, -0.1]], 18, 0.006, { smooth: true }), d, 'gloss', { y: 3.68 }); k.add(torus(0.16, 0.02, 5, 14), RED, 'gloss', { y: 4.24, rx: HPI, ao: 0 }); k.add(cyl(0.03, 0.03, 0.14, 6, 0), STEEL, 'metal', { y: 4.18, ao: 0 }); for (const zz of [-2.7, 2.7]) k.add(hexa([[-1.1, 1.05, zz - 0.25], [1.1, 1.05, zz - 0.25], [-1.25, 1.95, zz - 0.2], [1.25, 1.95, zz - 0.2], [-1.1, 1.05, zz + 0.25], [1.1, 1.05, zz + 0.25], [-1.25, 1.95, zz + 0.2], [1.25, 1.95, zz + 0.2]], 0.03), INK, 'satin');
    for (const s of sides) { k.add(tube([[1.0 * s, 3.62, -3.4], [1.0 * s, 3.66, 0], [1.0 * s, 3.62, 3.4]], 0.022, 8, 6), CHR, 'metal', NOE); for (const z of [-3.3, -1.1, 1.1, 3.3]) k.add(cyl(0.016, 0.016, 0.46, 5, 0), CHR, 'metal', { x: 1.0 * s, y: 3.42, z, ao: 0 }); ladder(k, 1.38 * s, 0, 1.1, 3.4); k.at({ x: 1.36 * s, y: 2.42, z: 1.8, ry: s * HPI }, (q) => q.add(extrude(rrect(0.5, 0.5, 0.03, 2), 0.02, 0.004), GOLD, 'gloss', { rz: PI / 4, ao: 0 })); }
  } else { // 矿斗：斜肋 + 一车金矿石
    for (const s of sides) { k.add(hexa([[1.2 * s, 1.08, -4.1], [1.28 * s, 1.08, -4.1], [1.3 * s, 2.58, -4.1], [1.4 * s, 2.58, -4.1], [1.2 * s, 1.08, 4.1], [1.28 * s, 1.08, 4.1], [1.3 * s, 2.58, 4.1], [1.4 * s, 2.58, 4.1]].sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]), 0.02), c, 'gloss'); for (let j = 0; j < 9; j++) k.add(taper(0.1, 1.5, 0.2, 0.1, 0.2, 0.02), d, 'gloss', { x: 1.37 * s, y: 1.82, z: -3.9 + j * 0.975, rz: -s * 0.07, ao: 0.1 }); k.add(box(0.16, 0.12, 8.4, 0.03), CREAM, 'gloss', { x: 1.37 * s, y: 2.6, ao: 0 }); k.add(box(2.7, 1.5, 0.1, 0.03), c, 'gloss', { y: 1.82, z: 4.12 * s }); k.add(box(2.8, 0.12, 0.16, 0.03), CREAM, 'gloss', { y: 2.6, z: 4.14 * s, ao: 0 }); ladder(k, 1.46 * s, 3.4 * s, 1.0, 2.5); }
    for (let j = 0; j < 26; j++) k.add(new THREE.IcosahedronGeometry(0.34 + ((j * 7) % 5) * 0.075, 0), ['#d9a63c', '#b8862e', '#8a6a4a', '#f0c050'][j % 4], j % 4 === 3 ? 'gold' : 'satin', { x: Math.sin(j * 2.4) * 0.82, y: 2.32 + Math.cos(j * 1.7) * 0.12 + (1 - Math.abs(Math.sin(j * 2.4))) * 0.3, z: -3.75 + j * 0.3, ry: j * 1.3, rx: j * 2.1 }); k.add(box(2.5, 0.2, 8.0, 0.02), '#6a4c30', 'matte', { y: 2.2 });
  }
  soil(k, i0, { dark: (x, y) => (y < 1.5 ? (1.5 - y) * 0.7 : 0) });
};
/** 火车沿 Z 排列、整体居中，车头在 +Z 端；length 为总长（车头 9.4m + 每节 9m） */
// 仍然整节合批，记住每个轮盘占哪段，方便离线按实际网格查净空。
function railGeo(k) { const g = k.geometry(); g.userData.rail = k.rail; return g; }
export function createTrain(cars = 5) {
  const g = new THREE.Group(), len = 9.4 + cars * 9; let z = len / 2 - 4.7; const loco = cachedMesh('train_loco' + lodKey(), (k) => trimmed(() => { buildLoco(k); return railGeo(k); })); loco.position.z = z; g.add(loco);
  const m = texMat('train_name', () => textTex(512, 80, (c, w, h) => fitText(c, L('金库铁路 · 特快', 'VAULT LINE EXPRESS'), w / 2, h / 2 + 3, w * 0.94, 62, { color: '#8e2412', stroke: '#8e2412', sw: 2, spacing: 8 })), { rough: 0.4, transparent: true, polygonOffset: true });
  const name = new THREE.Mesh(cachedGeo('train_nameq', () => { const p = [], n = [], t = [], idx = []; for (const s of sides) { const b = p.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { p.push(1.432 * s, 1.68 + v * 0.38, -1.75 - s * (u - 0.5) * 2.5); n.push(s, 0, 0); t.push(u, v); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); q.setIndex(idx); return q; }), m); loco.add(name);
  const K = new LightKit(), hz = 4.4; K.halo(0, 2.55, hz, 2.6, '#ffe6b0', 1.5, 'head', [0, 0, 1], 0.4).beam(0, 2.5, hz, [0, -0.05, 1], 22, 0.24, 3.6, '#ffe0a8', 0.3); for (const s of sides) K.halo(0.86 * s, 1.86, 4.6, 1.1, '#ffe0a0', 0.7, 'head', [0.2 * s, 0, 1], 0.25); const li = K.build(); loco.add(li); z -= 4.7;
  for (let i = 0; i < cars; i++) { const m2 = cachedMesh(`train_${i % 3}_${i % 4}_${lodKey()}`, (k) => trimmed(() => { buildCar(i % 3, i % 4)(k); return railGeo(k); })); m2.position.z = z - 4.5; z -= 9; g.add(m2); }
  return dual(g, () => {}, { length: len });
}
