// 鲲与鹏是同一副身体：同一张网格带两套顶点（鱼形、鸟形），uMorph 从 0 走到 1，鳍伸开就成了翅膀。
import * as THREE from 'three';
import { clamp, smooth } from '../../core/math';
import type { LandApi } from '../api';
import { Mold, fbm, flesh, hide, noise3, rng, v3, type Dab, type Hide, type V3 } from './kit';
import { lowSea, type SeaLevel } from './kit-b';
import { blade, fluke, pectoral, section, skinAt, whaleBody, type Blade, type WhaleShape } from './whale';

export const LV: WhaleShape = { L: 4200, W: 560, T: 380, B: 520, hump: 0.04, bump: 8, seed: 5 };
const L = LV.L;
/** 岛长在背上哪儿：局部坐标的脊背高度 */
export const BACK_Y = section(LV, 0.5)[1];
/** 鱼形的眼睛、鸟形的眼睛（局部坐标，右舷；左舷取负 x） */
export const EYE_FISH: V3 = [430, 60, -1430], EYE_BIRD: V3 = [142, 92, -1905];

/** 鸟形的身体：喙、颈、胸、尾 */
function birdAt(u: number, a: number, o: THREE.Vector3) {
  const K = [[0, 3], [0.03, 40], [0.055, 78], [0.085, 150], [0.115, 172], [0.16, 150], [0.22, 178], [0.33, 292], [0.45, 330], [0.6, 268], [0.78, 128], [0.93, 48], [1, 14]] as const; let i = 0; while (i < K.length - 2 && u > K[i + 1]![0]) i++; const [u0, r0] = K[i]!, [u1, r1] = K[i + 1]!, t = clamp((u - u0) / (u1 - u0)), r = r0 + (r1 - r0) * t * t * (3 - 2 * t);
  const hook = -64 * Math.pow(clamp(1 - u / 0.075), 1.6), arch = 86 * Math.exp(-Math.pow((u - 0.12) / 0.07, 2)), c = Math.cos(a), n = Math.sin(a), beak = clamp(1 - u / 0.07); return o.set(c * r * (1 - 0.42 * beak), n * r * (n < 0 ? 1.06 : 0.92) + hook + arch, (u - 0.5) * L * (u < 0.5 ? 1.0 : 0.98));
}
/** 翅膀：根在肩上，前缘先探前再后掠，梢上翘 */
const wingAt = (side: number): Blade => ({ th: 62, nu: 0, nv: 0, at: (s, c, o) => { const x = 170 + 2650 * s, lead = -560 - 420 * Math.sin(Math.min(1, s * 1.5) * Math.PI * 0.62) + 1150 * Math.pow(s, 2.1), ch = (940 - 300 * s) * Math.pow(1 - s * 0.985, 0.42) + 40, y = 120 + 210 * Math.sin(s * 2.1) + 260 * Math.pow(s, 3) - 90 * c * c; o.set(side * x, y, lead + ch * c); } });
/** 尾羽：从尾根扇开 */
const fanAt = (side: number): Blade => ({ th: 26, nu: 0, nv: 0, at: (s, c, o) => { const a = side * (0.04 + 0.62 * s), r = 180 + (880 - 240 * s * s) * c; o.set(Math.sin(a) * r, 10 - 40 * s, L * 0.36 + Math.cos(a) * r); } });

export interface LevU { morph: { value: number }; flap: { value: THREE.Vector2 }; gold: { value: number }; star: { value: number }; seaY: { value: number }; fold: { value: number } }
export class Leviathan {
  group = new THREE.Group(); body: THREE.Mesh; shadow: THREE.Mesh; hide: Hide; u: LevU = { morph: { value: 0 }, flap: { value: new THREE.Vector2(0, 0) }, gold: { value: 0 }, star: { value: 1 }, seaY: { value: 0 }, fold: { value: 0 } }; private smat: THREE.ShaderMaterial;
  constructor(low: boolean, haze = 0.00004, sea?: SeaLevel) {
    const A = new Mold(), B = new Mold(), ab: number[] = [], nu = low ? 100 : 170, nv = low ? 64 : 108, back: V3 = [0.011, 0.017, 0.024], belly: V3 = [0.07, 0.095, 0.13];
    const dab = (p: THREE.Vector3, u: number, a: number): Dab => { const k = smooth(0.1, -0.5, Math.sin(a)), n = fbm(p.x * 0.004, p.y * 0.004, p.z * 0.004, 4, 61), v = 0.6 + 0.9 * n; return { c: [(back[0] + (belly[0] - back[0]) * k) * v, (back[1] + (belly[1] - back[1]) * k) * v, (back[2] + (belly[2] - back[2]) * k) * v], plate: 0.35 + 0.5 * n, moss: smooth(0.5, 0.72, noise3(p.x * 0.006 + 9, 0, p.z * 0.006, 71)) * (1 - k) * smooth(0.2, 0.35, u) * smooth(0.8, 0.65, u), glow: smooth(0.62, 0.86, noise3(p.x * 0.012, p.y * 0.012, p.z * 0.012, 81)) * (1 - 0.7 * k), wet: 0.8 }; };
    whaleBody(A, LV, nu, nv, dab); const tag = (m: Mold, s0: (i: number, j: number) => [number, number, number], a: number, b: number) => { for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) ab.push(...s0(i / a, j / b)); void m; }; tag(A, () => [0, 0, 0], nu, nv);
    B.grid(nu, nv, (t, v, o) => { birdAt(Math.pow(t, 1.12), -Math.PI + v * Math.PI * 2, o); }, () => ({ c: [0, 0, 0] }), { wrap: true });
    const fd: () => Dab = () => ({ c: [0.02, 0.03, 0.042], plate: 0.3, wet: 0.8, glow: 0.12 }), W = low ? 40 : 64, V = low ? 32 : 48;
    for (const s of [1, -1]) {
      blade(A, { ...pectoral(L, s, [470, -150, -760], 1050, 330, 0.42, W, V) }, fd, s < 0); blade(B, { ...wingAt(s), nu: W, nv: V }, fd, s < 0); tag(A, (i, j) => [i, j < 0.5 ? j * 2 : 2 - j * 2, 1], W, V);
      blade(A, fluke(L, s, L * 0.5, W / 2, V / 2), fd, s < 0); blade(B, { ...fanAt(s), nu: W / 2, nv: V / 2 }, fd, s < 0); tag(A, (i, j) => [i, j < 0.5 ? j * 2 : 2 - j * 2, 2], W / 2, V / 2);
    }
    const g = A.build(), g2 = B.build(); g.setAttribute('aP2', g2.getAttribute('position')); g.setAttribute('aN2', g2.getAttribute('normal')); g.setAttribute('aB', new THREE.Float32BufferAttribute(ab, 3)); g.boundingSphere = new THREE.Sphere(v3(), L);
    const U = this.u, MORPH = 'float mo_ = uMorph; transformed = mix(position, aP2, mo_); vec3 n2_ = normalize(mix(objectNormal, aN2, mo_)); if (aB.z > 0.5 && aB.z < 1.5) { float s_ = aB.x, k_ = pow(s_, 1.4) * mix(0.35, 1.0, mo_), sd_ = sign(position.x), an_ = uFlap.x * sin(uFlap.y - s_ * 1.1) * k_ * 0.55; float x_ = transformed.x, y_ = transformed.y; transformed.y += abs(x_) * sin(an_); transformed.x = x_ * (1.0 - 0.3 * abs(sin(an_))); transformed.x = mix(transformed.x, sd_ * (120.0 + abs(transformed.x) * 0.32), uFold * mo_); transformed.z += uFold * mo_ * s_ * 1300.0; }';
    this.hide = hide({ size: [380, 74, 13], bump: [0.9, 0.7, 0.55], lava: [0.24, 0.5, 1.0], rough: 0.46, moss: [0.012, 0.022, 0.016], haze, side: THREE.DoubleSide,
      uniforms: { uMorph: U.morph, uFlap: U.flap, uGold: U.gold, uStr: U.star, uSeaY: U.seaY, uFold: U.fold, ...sea?.uni }, vertPars: 'attribute vec3 aP2, aN2, aB; varying vec3 vB; uniform float uMorph, uFold; uniform vec2 uFlap;', vert: `${MORPH} vOp = transformed; vOn = n2_; vB = aB; vNormal = normalize(normalMatrix * n2_); objectNormal = n2_;`,
      fragPars: 'varying vec3 vB; uniform float uMorph, uGold, uStr, uSeaY;',
      frag: `{ float g_ = uGold; vec3 up_c = vec3(0.055, 0.075, 0.125), lo_c = vec3(0.62, 0.53, 0.42); float dn_ = smoothstep(0.25, -0.35, normalize(vOn).y); vec3 bird_ = mix(up_c, lo_c, dn_); float fe_ = 1.0;
        if (vB.z > 0.5) { float s_ = vB.x, c_ = vB.y, q_ = vB.z < 1.5 ? s_ * 46.0 + c_ * 3.0 : s_ * 13.0, pr_ = smoothstep(0.4, 0.5, c_), f_ = abs(fract(q_) - 0.5) * 2.0, row_ = c_ * 9.0, r2_ = abs(fract(s_ * 90.0 + floor(row_) * 0.5) - 0.5) * 2.0; float sc_ = smoothstep(0.0, 0.35, fract(row_) + 0.18 * r2_ - 0.1); fe_ = mix(0.45 + 0.55 * sc_, (0.3 + 0.7 * smoothstep(0.02, 0.3, f_)) * (0.8 + 0.2 * sin(f_ * 60.0 + c_ * 40.0)), pr_); bird_ = mix(bird_, mix(vec3(0.02, 0.03, 0.055), vec3(0.42, 0.34, 0.26), dn_), pr_ * smoothstep(0.55, 1.0, s_ + c_ * 0.35)); }
        else { float rw_ = vOp.z * 0.021, al_ = atan(vOp.x, vOp.y) * 14.0; fe_ = 0.55 + 0.45 * smoothstep(0.0, 0.4, fract(rw_ + 0.16 * abs(fract(al_ + floor(rw_) * 0.5) - 0.5) * 2.0)); if (vOp.z < -1880.0) { fe_ = 1.0; bird_ = mix(vec3(0.75, 0.5, 0.2), vec3(0.16, 0.12, 0.09), smoothstep(-2010.0, -2080.0, vOp.z)); } }
        diffuseColor.rgb = mix(diffuseColor.rgb, bird_ * mix(0.6, 1.0, fe_) * (0.75 + 0.5 * gH), g_); roughnessFactor = mix(roughnessFactor, 0.62, g_); gN *= 1.0 - 0.6 * g_; }`,
      emissive: '{ vec3 c_ = floor(vOp / 17.0); float h_ = fract(sin(dot(c_, vec3(127.1, 311.7, 74.7))) * 43758.5453); vec3 o_ = fract(vOp / 17.0) - 0.5; float px_ = length(vWp - uCam) * 0.0012, sp_ = step(0.93, h_) * exp(-dot(o_, o_) * 289.0 / max(1.2, px_ * px_ * 1.5)) * min(1.0, 2.6 / max(px_, 0.6)); totalEmissiveRadiance += vec3(0.5, 0.68, 1.0) * sp_ * uStr * (0.55 + 0.45 * sin(uTime * (0.6 + h_ * 2.0) + h_ * 90.0)) * 1.6; totalEmissiveRadiance += vec3(1.0, 0.72, 0.36) * uGold * (0.02 + 0.05 * pow(1.0 - abs(dot(normalize(vOn), normalize(uCam - vWp))), 3.0)) * uStr; }' });
    const m = this.hide.mat; lowSea(m, 'lev|'); // 海面会退下去，水线跟着走
    this.body = new THREE.Mesh(g, m); this.body.frustumCulled = false; this.group.add(this.body);
    this.smat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide, uniforms: { uMorph: U.morph, uFlap: U.flap, uFold: U.fold, uY: { value: 2 }, uA: { value: 0 }, uDir: { value: v3(0, 1, 0) }, uC: { value: v3(0.1, 0.12, 0.24) } }, vertexShader: `attribute vec3 aP2, aN2, aB; uniform float uMorph, uFold, uY; uniform vec2 uFlap; uniform vec3 uDir; varying vec3 vW; void main() { vec3 transformed = position, objectNormal = normal; ${MORPH} vec4 w = modelMatrix * vec4(transformed, 1.0); w.xyz -= uDir * (w.y - uY) / max(uDir.y, 0.2); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: 'uniform float uA; uniform vec3 uC; varying vec3 vW; void main() { gl_FragColor = vec4(uC, uA); }' });
    this.shadow = new THREE.Mesh(g, this.smat); this.shadow.frustumCulled = false; this.shadow.visible = false;
  }
  /** 影子投在高度 y 的云面上；a 为浓淡 */
  cast(y: number, a: number, dir: THREE.Vector3) { this.shadow.visible = a > 0.01; const u = this.smat.uniforms; u.uY!.value = y; u.uA!.value = a; (u.uDir!.value as THREE.Vector3).copy(dir); }
  dispose() { this.group.removeFromParent(); this.shadow.removeFromParent(); this.body.geometry.dispose(); this.hide.mat.dispose(); this.smat.dispose(); }
}
/** 背上一圈往下淌的水 */
export function sheets(n: number, seed = 'sheet') { const r = rng(seed), p = v3(), out: { p: V3; w: number; out: [number, number]; k: number }[] = []; for (let i = 0; i < n; i++) { const u = 0.1 + 0.8 * (i / (n - 1)), s = i % 2 ? 1 : -1, a = s > 0 ? 0.22 + 0.5 * r.next() : Math.PI - 0.22 - 0.5 * r.next(); skinAt(LV, u, a, p, 4); out.push({ p: [p.x, p.y, p.z], w: 70 + 110 * r.next(), out: [s, 0], k: 0.4 + 0.6 * r.next() }); } return out; }

/** 归岛的替身：真岛留在原处，要带它一起飞的时候换成这块小的。坐标以岛心为原点 */
export function toyIsle(land: LandApi, x0: number, z0: number, R = 250) {
  const m = new Mold(), h = (x: number, z: number) => land.heightAt(x0 + x, z0 + z), G = 92, r = rng('toy'); m.grid(G, G, (u, v, o) => { const x = (v * 2 - 1) * R, z = (u * 2 - 1) * R, d = Math.hypot(x, z) / R; o.set(x, Math.max(h(x, z), -26) - 22 * smooth(0.85, 1.05, d), z); }, (p) => { const e = 4, sl = Math.hypot(h(p.x + e, p.z) - h(p.x - e, p.z), h(p.x, p.z + e) - h(p.x, p.z - e)) / (2 * e), g = smooth(0.75, 0.35, sl) * smooth(2, 6, p.y), n = noise3(p.x * 0.06, 0, p.z * 0.06, 5), s = smooth(4, 1.5, p.y) * smooth(-3, 0, p.y); return { c: [0.075 + 0.02 * g + 0.2 * s, 0.075 + 0.055 * g * (0.6 + 0.8 * n) + 0.17 * s, 0.07 - 0.02 * g + 0.11 * s], plate: 0.5 * (1 - g), moss: 0 }; });
  const dab = (c: V3, glow = 0): (() => Dab) => () => ({ c, plate: 0.2, glow }); for (let i = 0; i < 320; i++) { const a = r.next() * 6.283, q = 200 * Math.sqrt(r.next()), x = Math.cos(a) * q, z = Math.sin(a) * q, y = h(x, z); if (y < 4 || y > 52) continue; const t = 5 + 6 * r.next(), g = 0.7 + 0.6 * r.next(); m.grid(2, 5, (u, v, o) => { const b = v * 6.283, w = (u < 0.4 ? 0.7 : u < 0.9 ? 1 : 0.04) * t * 0.42; o.set(x + Math.cos(b) * w, y + 0.6 + u * t, z + Math.sin(b) * w); }, dab([0.025 * g, 0.05 * g, 0.022 * g]), { wrap: true }); }
  const A = 11 * 2.399, lx = Math.cos(A) * 230 * 0.62, lz = Math.sin(A) * 230 * 0.62, ly = h(lx, lz), lamps: V3[] = [[lx, ly + 24, lz]]; m.tube([[lx, ly - 2, lz], [lx, ly + 12, lz], [lx, ly + 22, lz]], (t) => 4.4 - 1.8 * t, 14, dab([0.5, 0.48, 0.44])); m.tube([[lx, ly + 21.5, lz], [lx, ly + 27, lz]], (t) => (t < 0.7 ? 2.1 : 2.8 * (1 - t) * 3), 10, dab([0.2, 0.07, 0.04]));
  for (let i = 0; i < 26; i++) { const a = -1.57 + r.gauss() * 0.45, q = 150 + 34 * r.gauss() * 0.5, x = Math.cos(a) * q, z = Math.sin(a) * q, y = Math.max(h(x, z), 2); if (y > 26) continue; const w = 5 + 3 * r.next(), hh = 4 + 2 * r.next(); m.grid(3, 4, (u, v, o) => { const b = v * 6.283 + 0.785, k = (u < 0.3 ? 0.72 : u < 0.62 ? 0.95 : u < 0.7 ? 1.05 : 0.1) * w; o.set(x + Math.cos(b) * k, y + u * hh * 1.7, z + Math.sin(b) * k); }, dab([0.09, 0.075, 0.065]), { wrap: true }); if (i % 2) lamps.push([x, y + hh * 0.6, z + (r.next() - 0.5) * 6]); }
  const mat = hide({ size: [46, 11, 2.2], bump: [0.6, 0.7, 0.5], haze: 0.00004 }); return { mesh: flesh(m, mat), mat, lamps };
}
