// 远近常驻的海上活物的模型：帆船、热气球、风筝冲浪手、夜里灯船、海豚与鲸、飞鱼、灯阵无人机。前进方向一律 +z，单位米。
// 顶点带三样东西：颜色槽（0 自带色 1 主色 2 副色）、灯的强度、随风抖动的权重；主副色按实例给，一份几何就能站出一队撞色。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchMaterial } from '../shared';
import type { C3 } from './core';

export type V3 = [number, number, number];
export interface Po { c?: C3; /** 颜色槽 */ s?: 0 | 1 | 2; /** 夜里亮多少；负数昼夜都亮 */ e?: number; /** 抖动权重 */ f?: (x: number, y: number, z: number) => number; p?: V3; r?: V3; k?: V3 | number }
const T = Math.PI * 2, H = Math.PI / 2, WHITE: C3 = [0.92, 0.92, 0.9], DARK: C3 = [0.05, 0.055, 0.1], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), A = new THREE.Vector3(), B = new THREE.Vector3();
export class Kitbash {
  g: THREE.BufferGeometry[] = [];
  add(g0: THREE.BufferGeometry, o: Po = {}) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const n = g.getAttribute('position').count, P = g.getAttribute('position'), col = new Float32Array(n * 3), x = new Float32Array(n * 3), s = o.k ?? 1; for (let i = 0; i < n; i++) { col.set(o.c ?? WHITE, i * 3); x[i * 3] = o.s ?? 0; x[i * 3 + 1] = o.e ?? 0; x[i * 3 + 2] = o.f ? o.f(P.getX(i), P.getY(i), P.getZ(i)) : 0; }
    g.applyMatrix4(M.compose(A.set(...(o.p ?? [0, 0, 0])), Q.setFromEuler(E.set(...(o.r ?? [0, 0, 0]))), typeof s === 'number' ? B.setScalar(s) : B.set(...s)));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aX', new THREE.BufferAttribute(x, 3)); this.g.push(g); return this;
  }
  rod(a: V3, b: V3, r: number, o: Po = {}, seg = 5, r1 = r) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), g = new THREE.CylinderGeometry(r1, r, d.length(), seg, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return this.add(g, o); }
  box(x: number, y: number, z: number, o: Po) { return this.add(new THREE.BoxGeometry(x, y, z), o); }
  ball(r: number, o: Po, a = 10, b = 7) { return this.add(new THREE.SphereGeometry(r, a, b), o); }
  /** 参数曲面：u 横 v 纵 */
  patch(nu: number, nv: number, f: (u: number, v: number) => V3, o: Po = {}) { const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i) + 0.5, p.getY(i) + 0.5)); g.computeVertexNormals(); return this.add(g, o); }
  done() { const g = mergeGeometries(this.g)!; g.computeBoundingSphere(); return g; }
}
/** 船壳：沿 z 放样的半椭圆截面，上沿一道副色腰线 */
export const hull = (k: Kitbash, L: number, W: number, D: number, sheer: number, o: Po, stripe: Po) => {
  const wAt = (v: number) => W * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.32 + v * 0.68))), 0.7) * (v > 0.985 ? 0.12 : 1), top = (v: number) => D * 0.55 + sheer * (v - 0.35) ** 2 * 2;
  k.patch(12, 14, (u, v) => { const a = (u - 0.5) * Math.PI, w = wAt(v) * 0.5; return [Math.sin(a) * w, top(v) - Math.cos(a) ** 0.6 * (D + (top(v) - D * 0.55)) * (1 - 0.6 * v ** 4), (v - 0.5) * L]; }, o);
  for (const s of [-1, 1]) k.patch(1, 14, (u, v) => { const w = wAt(v) * 0.5 + 0.03; return [s * w, top(v) - 0.05 - u * D * 0.2, (v - 0.5) * L]; }, stripe);
  k.patch(4, 14, (u, v) => [(u - 0.5) * wAt(v) * 0.98, top(v) - 0.12, (v - 0.5) * L], { c: [0.75, 0.62, 0.45] }); k.patch(4, 1, (u, v) => { const w = wAt(0), a = (u - 0.5) * Math.PI; return [Math.sin(a) * w * 0.5 * (1 - v), top(0) - Math.cos(a) * D * (1 - v), -L / 2]; }, o);
};
export const GEO = {
  /** 帆船：主帆带撞色横条，前面鼓着大球帆 */
  sail() { const k = new Kitbash(); hull(k, 9.5, 2.7, 1.1, 1.1, { s: 1 }, { c: WHITE }); k.box(1.4, 0.55, 2.6, { c: WHITE, p: [0, 0.95, 0.3] }); k.box(1.44, 0.2, 2.2, { c: DARK, p: [0, 1, 0.3], e: 0.1 }); k.rod([0, 0.6, 0.9], [0, 13.4, 0.7], 0.08, { c: WHITE }, 6, 0.045); k.rod([0, 1.9, 0.8], [0.6, 1.85, -3.9], 0.06, { c: WHITE });
    const main = (v0: number, v1: number, o: Po) => k.patch(6, 5, (u, vv) => { const v = v0 + (v1 - v0) * vv, w = (1 - v) ** 0.8 * 4.5; return [0.55 * Math.sin(u * 3) * (1 - v * 0.6) + u * 0.5 * (1 - v), 2 + v * 11, 0.72 - u * w]; }, { ...o, e: 0.16, f: (_x, _y, z) => Math.max(0, 0.5 - z) * 0.012 }); main(0, 0.24, { c: WHITE }); main(0.24, 0.36, { s: 2 }); main(0.36, 0.5, { c: WHITE }); main(0.5, 0.62, { s: 1 }); main(0.62, 1, { c: WHITE });
    const spin = (u0: number, u1: number, o: Po) => k.patch(3, 9, (uu, v) => { const u = u0 + (u1 - u0) * uu, w = Math.sin(Math.min(1, v * 0.92 + 0.06) * Math.PI) ** 0.55 * 3; return [(u - 0.5) * 2 * w + 0.5, 1.5 + v * 11.3, 1.4 + Math.cos((u - 0.5) * 2.6) * Math.sin(v * 2.7 + 0.2) * 3.1]; }, { ...o, e: 0.16, f: () => 0.035 }); for (let i = 0; i < 6; i++) spin(i / 6, (i + 1) / 6, i % 2 ? { c: WHITE } : { s: i % 4 ? 1 : 2 });
    k.ball(0.14, { c: [1, 0.85, 0.5], e: 5, p: [0, 13.5, 0.7] }, 8, 6); k.ball(0.32, { s: 2, p: [0.35, 1.4, -3] }); k.rod([0.35, 0.5, -3], [0.35, 1.1, -3], 0.2, { c: DARK }, 7); return k.done(); },
  /** 热气球：十二瓣，腰上一圈白折线，夜里从里头透亮 */
  balloon() { const k = new Kitbash(), P: [number, number][] = [[0.9, 0], [1.6, 1.4], [3.6, 4.2], [5.6, 7.2], [6.7, 10], [6.95, 12], [6.4, 14.5], [4.9, 16.8], [2.6, 18.2], [0, 18.7]]; for (let i = 0; i < 12; i++) { const cut = 3, a0 = (i / 12) * T, seg = (pts: [number, number][], o: Po) => k.add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 3, a0, T / 12), { ...o, e: 0.42, p: [0, 3, 0] }); seg(P.slice(0, cut + 1), i % 2 ? { s: 1 } : { c: WHITE }); seg(P.slice(cut, 6), i % 2 ? { c: WHITE } : { s: 2 }); seg(P.slice(5), i % 2 ? { s: 1 } : { c: WHITE }); }
    k.box(1.5, 1.1, 1.5, { c: [0.75, 0.45, 0.2], p: [0, 0, 0] }); k.box(1.62, 0.16, 1.62, { s: 2, p: [0, 0.56, 0] }); for (const x of [-0.68, 0.68]) for (const z of [-0.68, 0.68]) k.rod([x, 0.5, z], [x * 1.2, 3.1, z * 1.2], 0.04, { c: DARK }, 4); k.ball(0.3, { c: [1, 0.55, 0.15], e: -3, p: [0, 2, 0] }, 8, 6); k.ball(0.28, { c: [0.9, 0.6, 0.45], p: [0.3, 1, 0] }, 8, 6); return k.done(); },
  /** 风筝冲浪手：C 形风筝、两根线、后仰的人和板 */
  kite() { const k = new Kitbash(), top: V3 = [3.4, 15, 9]; for (let i = 0; i < 7; i++) k.patch(3, 3, (u, v) => { const a = ((i + u) / 7 - 0.5) * 2.7, ch = 1.9 * Math.cos(a * 0.42) ** 0.5; return [top[0] + Math.sin(a) * 4.6, top[1] + Math.cos(a) * 3 - 3, top[2] + (v - 0.5) * ch + Math.sin(v * 3.1) * 0.1]; }, { ...(i % 3 === 0 ? { s: 2 as const } : i % 3 === 1 ? { s: 1 as const } : { c: WHITE }), e: 0.3, f: () => 0.05 }); for (const s of [-1, 1]) k.rod([0.3 + s * 0.1, 1.75, 0.8], [top[0] + s * 4.45, top[1] - 2.3, top[2]], 0.022, { c: WHITE }, 3);
    k.box(0.5, 0.07, 1.75, { s: 2, p: [0, 0.12, 0], r: [-0.12, 0.7, -0.2] }); for (const z of [-0.32, 0.32]) k.rod([z * 0.5, 0.2, z], [-0.45, 0.85, z * 0.35], 0.09, { c: DARK }, 6); k.rod([-0.42, 0.85, 0], [-0.62, 1.5, 0.08], 0.17, { s: 1 }, 8, 0.2); k.ball(0.16, { c: [0.8, 0.52, 0.36], p: [-0.7, 1.78, 0.1] }); k.ball(0.165, { s: 2, p: [-0.73, 1.83, 0.08], k: [1, 0.75, 1] }); for (const s of [-1, 1]) k.rod([-0.6, 1.45, 0.05 + s * 0.18], [0.25, 1.72, 0.7 + s * 0.12], 0.06, { c: [0.8, 0.52, 0.36] }, 5); return k.done(); },
  /** 夜里灯船：双体趸船、撞色顶棚、串灯与一墙音箱 */
  party() { const k = new Kitbash(); for (const s of [-1, 1]) { const g = new THREE.CapsuleGeometry(0.75, 11, 5, 10); k.add(g, { s: 1, p: [s * 2, 0.1, 0], r: [H, 0, 0] }); k.box(0.12, 0.16, 12, { c: s > 0 ? [0.1, 0.9, 1] : [1, 0.15, 0.55], e: 3.2, p: [s * 2.62, 0.78, 0] }); } k.box(5.2, 0.24, 12, { c: WHITE, p: [0, 0.85, 0] }); k.box(4.2, 0.22, 7, { s: 2, p: [0, 3.7, -0.8] }); k.box(4.3, 0.1, 7.1, { c: [1, 0.55, 0.15], e: 2.6, p: [0, 3.56, -0.8] }); for (const x of [-1.9, 1.9]) for (const z of [-4, 0, 2.4]) k.rod([x, 0.9, z], [x, 3.6, z], 0.07, { c: WHITE }, 5);
    for (let i = 0; i < 3; i++) { k.box(1.15, 1.5, 0.9, { c: DARK, p: [-1.3 + i * 1.3, 1.75, -4.3] }); k.add(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 14), { c: [[1, 0.2, 0.6], [1, 0.7, 0.1], [0.1, 0.9, 1]][i] as C3, e: 2.4, p: [-1.3 + i * 1.3, 1.8, -3.82], r: [H, 0, 0] }); } k.rod([0, 0.9, 4.9], [0, 7.2, 4.6], 0.07, { c: WHITE }, 5); k.rod([0, 3.7, -4], [0, 6.4, -4.2], 0.06, { c: WHITE }, 5); for (let i = 0; i < 15; i++) { const u = (i + 0.5) / 15, y = 7 + (6.3 - 7) * u - 4 * u * (1 - u) * 1.4, z = 4.6 - 8.8 * u; k.ball(0.17, { c: ([[1, 0.25, 0.55], [1, 0.75, 0.2], [0.15, 0.9, 1], [0.6, 0.35, 1]] as C3[])[i % 4], e: 4, p: [0, y, z] }, 6, 5); }
    for (let i = 0; i < 6; i++) { const x = -1.5 + (i % 3) * 1.4, z = 2.2 - Math.floor(i / 3) * 2.2; k.rod([x, 0.95, z], [x, 1.7, z], 0.2, { s: (i % 2 ? 1 : 2) as 1 | 2 }, 7); k.ball(0.19, { c: [0.75, 0.5, 0.35], p: [x, 1.98, z] }, 7, 5); } return k.done(); },
  /** 海豚与鲸共用：放样的身、背鳍、胸鳍、横尾；按实例的 bend 弯成弧 */
  dolphin() { const k = new Kitbash(), R = (v: number) => { const x = 1 - v; return x < 0.13 ? 0.028 + 0.05 * (x / 0.13) ** 0.7 : 0.078 + 0.115 * Math.sin(Math.min(1, (x - 0.13) / 0.75) * Math.PI) ** 0.8 * (1 - x * 0.35) - 0.05 * Math.max(0, x - 0.7); }; k.patch(14, 20, (u, v) => { const a = u * T, r = Math.max(0.004, R(v)) * (v > 0.995 ? 0.1 : 1) * 1.25; return [Math.sin(a) * r * 0.92, -Math.cos(a) * r, (v - 0.5) * 2.4]; }, { s: 1 }); k.patch(8, 16, (u, v0) => { const v = 0.1 + v0 * 0.85, a = (u - 0.5) * 2.1, r = Math.max(0.004, R(v)) * 1.265; return [Math.sin(a) * r * 0.92, -Math.cos(a) * r, (v - 0.5) * 2.4]; }, { s: 2 });
    const fin = (pts: V3[], o: Po) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...pts[0]!, ...pts[1]!, ...pts[2]!, ...pts[0]!, ...pts[2]!, ...pts[3]!], 3)); g.computeVertexNormals(); k.add(g, o); }; fin([[0, 0.17, 0.18], [0, 0.2, -0.22], [0, 0.46, -0.32], [0, 0.44, -0.24]], { s: 1 }); for (const s of [-1, 1]) { fin([[s * 0.15, -0.06, 0.52], [s * 0.15, -0.08, 0.26], [s * 0.46, -0.24, 0.08], [s * 0.42, -0.2, 0.2]], { s: 1 }); fin([[0, 0.0, -1.02], [0, 0, -1.2], [s * 0.42, 0.0, -1.42], [s * 0.36, 0, -1.22]], { s: 1 }); k.ball(0.016, { c: [0.01, 0.01, 0.015], p: [s * 0.135, 0.02, 0.86] }, 6, 5); } return k.done(); },
  /** 飞鱼：小梭子，两片大翅抖得发虚 */
  flyer() { const k = new Kitbash(); k.patch(8, 8, (u, v) => { const a = u * T, r = 0.05 * Math.sin(Math.min(1, 0.06 + v * 0.94) * Math.PI) ** 0.7; return [Math.sin(a) * r, -Math.cos(a) * r * 1.2, (v - 0.5) * 0.62]; }, { s: 1 }); for (const s of [-1, 1]) { k.patch(4, 2, (u, v) => [s * (0.03 + u * 0.4), 0.03 + u * 0.07, 0.14 - u * 0.12 - v * 0.17 * (1 - u * 0.55)], { s: 2, e: 0.5, f: (x) => Math.abs(x) * 0.12 }); k.patch(2, 1, (u, v) => [s * (0.02 + u * 0.13), 0.01, -0.14 - v * 0.08 - u * 0.05], { s: 2, e: 0.5 }); } k.patch(1, 2, (u, v) => [0, (v - 0.55) * 0.24, -0.27 - Math.abs(v - 0.5) * 0.22 - u * 0.06], { s: 1 }); return k.done(); },
  /** 灯阵里的一架：只剩一颗灯 */
  drone() { const k = new Kitbash(); k.add(new THREE.OctahedronGeometry(1, 1), { s: 1, e: -3.4 }); return k.done(); },
};
export type GeoKind = keyof typeof GEO;
let mat: THREE.MeshStandardMaterial | null = null;
/** 所有常驻活物共用的一份材质。iP：x 相位 y 弯曲 z 灯 w 抖动 */
export function ambientMat(): THREE.MeshStandardMaterial {
  return (mat ??= patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, side: THREE.DoubleSide }), {
    react: 0.5, wrap: 0.3, rim: 0.4,
    vertPars: 'attribute vec3 aX, iA, iB; attribute vec4 iP; varying float vLit;',
    vert: `vColor.rgb = aX.x < 0.5 ? color.rgb : aX.x < 1.5 ? iA : iB; vLit = aX.y * iP.z;
transformed.x += sin(uTime * 9.0 + transformed.y * 1.4 + transformed.z * 2.3 + iP.x * 7.0) * aX.z * iP.w; transformed.y += sin(uTime * 41.0 + iP.x * 9.0) * aX.z * iP.w * 0.35;
transformed.y -= iP.y * transformed.z * transformed.z;`,
    fragPars: 'varying float vLit; uniform float uNight; uniform vec4 uBeat;', fragEmissive: 'totalEmissiveRadiance += vColor.rgb * (vLit < 0.0 ? -vLit : vLit * smoothstep(0.15, 0.7, uNight) * (0.75 + 0.25 * uBeat.x));',
  }));
}
/** 单件大物：同一份材质要逐实例属性，用一格的实例网格凑 */
export function single(g: THREE.BufferGeometry, a: C3, b: C3): THREE.InstancedMesh {
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 3)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 3)); g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 1, 1]), 4));
  const m = new THREE.InstancedMesh(g, ambientMat(), 1); m.setMatrixAt(0, new THREE.Matrix4()); m.frustumCulled = false; return m;
}
