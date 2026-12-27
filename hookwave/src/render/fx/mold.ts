// 小模型的模具：基本体上色后并成一块几何，全场物件共用一份材质；木纹、铜锈、釉光由顶点里的材质号在片元里现算。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchMaterial } from '../shared';
import type { C3 } from './core';

/** 材质号：木 铜 铁 塑料壳 绳布 冰 石 灯面 镀铬 橡胶 */
export const MT = { wood: 0, bronze: 1, iron: 2, lacquer: 3, rope: 4, ice: 5, stone: 6, paper: 7, chrome: 8, rubber: 9 } as const;
export type T3 = [number, number, number];
export interface PartOpt { p?: T3; r?: T3; s?: T3 | number; c?: C3; m?: number; /** 自发光倍率；负数表示跟着底鼓亮 */ e?: number }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), A = new THREE.Vector3(), B = new THREE.Vector3();
export class Mold {
  parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, o: PartOpt = {}) {
    let q = g; if (!q.index) { const n = q.getAttribute('position').count; q.setIndex(Array.from({ length: n }, (_, i) => i)); } q = q.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
    const s = o.s ?? 1; M.compose(A.set(...(o.p ?? [0, 0, 0])), Q.setFromEuler(E.set(...(o.r ?? [0, 0, 0]))), typeof s === 'number' ? B.setScalar(s) : B.set(...s)); q.applyMatrix4(M);
    const n = q.getAttribute('position').count, c = o.c ?? [0.5, 0.4, 0.3], col = new Float32Array(n * 3), mt = new Float32Array(n * 2); for (let i = 0; i < n; i++) { col.set(c, i * 3); mt[i * 2] = o.m ?? 0; mt[i * 2 + 1] = o.e ?? 0; }
    q.setAttribute('color', new THREE.BufferAttribute(col, 3)); q.setAttribute('aMt', new THREE.BufferAttribute(mt, 2)); this.parts.push(q); return this;
  }
  /** 旋成体：[半径, 高]… */
  lathe(pts: [number, number][], o: PartOpt = {}, seg = 14) { return this.add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), o); }
  cyl(r0: number, r1: number, h: number, o: PartOpt = {}, seg = 8) { return this.add(new THREE.CylinderGeometry(r1, r0, h, seg, 1), o); }
  box(x: number, y: number, z: number, o: PartOpt = {}) { return this.add(new THREE.BoxGeometry(x, y, z), o); }
  torus(R: number, r: number, o: PartOpt = {}, a = 18, b = 5, arc = Math.PI * 2) { return this.add(new THREE.TorusGeometry(R, r, b, a, arc), o); }
  ball(r: number, o: PartOpt = {}, a = 10, b = 7) { return this.add(new THREE.SphereGeometry(r, a, b), o); }
  /** 两点之间的杆 */
  rod(a: T3, b: T3, r: number, o: PartOpt = {}, seg = 5, r1 = r) { const d = A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), g = new THREE.CylinderGeometry(r1, r, l, seg, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return this.add(g, o); }
  /** 不规则块：二十面体按噪声推拉 */
  lump(r: number, seed: number, o: PartOpt = {}, d = 1, amt = 0.35) { const g = new THREE.IcosahedronGeometry(r, d), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.sin(x * 7.1 / r + seed) * Math.sin(y * 5.3 / r + seed * 2.1) * Math.sin(z * 6.7 / r + seed * 3.7), k = 1 + amt * h; p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return this.add(g, o); }
  /** 并入另一个模具的零件，整体再摆一次 */
  join(o: Mold, t: PartOpt) { M.compose(A.set(...(t.p ?? [0, 0, 0])), Q.setFromEuler(E.set(...(t.r ?? [0, 0, 0]))), B.setScalar(typeof t.s === 'number' ? t.s : 1)); for (const g of o.parts) this.parts.push(g.applyMatrix4(M)); return this; }
  build() { const g = mergeGeometries(this.parts)!; g.computeBoundingSphere(); return g; }
}
let mat: THREE.MeshStandardMaterial | null = null;
/** 场上所有小物件共用的唯一材质 */
export function moldMat(): THREE.MeshStandardMaterial {
  if (mat) return mat;
  mat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }), {
    caustics: true, vertPars: 'attribute vec2 aMt; varying vec2 vMt; varying vec3 vOb;', vert: 'vMt = aMt; vOb = position;',
    fragPars: `varying vec2 vMt; varying vec3 vOb; uniform float uNight; uniform vec4 uBeat; float mMet = 0.0;
float h3(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
float n3(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
    frag: `float mk = floor(vMt.x + 0.5), nA = n3(vOb * 9.0), nB = n3(vOb * 31.0);
if (mk < 0.5) { float gr = n3(vOb * vec3(46.0, 5.0, 46.0)); diffuseColor.rgb *= 0.62 + 0.5 * gr + 0.22 * nA; roughnessFactor = 0.62 + 0.25 * gr; }
else if (mk < 1.5) { float pat = smoothstep(0.5, 0.74, nA * 0.7 + nB * 0.3); diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + 0.5 * nB), vec3(0.09, 0.27, 0.21), pat * 0.75); mMet = 0.85 * (1.0 - pat); roughnessFactor = mix(0.32, 0.85, pat); }
else if (mk < 2.5) { float ru = smoothstep(0.52, 0.8, nA * 0.6 + nB * 0.4); diffuseColor.rgb = mix(diffuseColor.rgb * (0.75 + 0.4 * nB), vec3(0.16, 0.065, 0.03), ru * 0.8); mMet = 0.8 * (1.0 - ru); roughnessFactor = mix(0.45, 0.92, ru); }
else if (mk < 3.5) { diffuseColor.rgb *= 0.94 + 0.1 * nA; roughnessFactor = 0.24 + 0.14 * nB; }
else if (mk < 4.5) { float tw = 0.5 + 0.5 * sin((vOb.x + vOb.y + vOb.z) * 160.0); diffuseColor.rgb *= 0.6 + 0.35 * tw + 0.25 * nA; roughnessFactor = 0.95; }
else if (mk < 5.5) { diffuseColor.rgb *= 0.75 + 0.45 * nA; roughnessFactor = 0.12 + 0.35 * smoothstep(0.45, 0.7, nB); }
else if (mk < 6.5) { diffuseColor.rgb *= 0.55 + 0.6 * nA + 0.25 * (nB - 0.5); roughnessFactor = 0.92; }
else if (mk < 7.5) roughnessFactor = 0.35;
else if (mk < 8.5) { mMet = 0.9; roughnessFactor = 0.2 + 0.1 * nB; }
else { diffuseColor.rgb *= 0.85 + 0.3 * nB; roughnessFactor = 0.6; }`,
    fragNormal: 'metalnessFactor = mMet;', // 这一处注入点在金属度声明之后
    fragEmissive: `float fl = vMt.y < 0.0 ? -vMt.y * (0.5 + 0.5 * uBeat.x) : vMt.y; totalEmissiveRadiance += vColor.rgb * fl * mix(1.0, 0.55, uNight); if (floor(vMt.x + 0.5) == 5.0) { float rm = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0); totalEmissiveRadiance += vec3(0.05, 0.2, 0.28) * (0.35 + rm); }`,
  });
  return mat;
}
