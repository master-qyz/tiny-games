// 背在巨物身上的人造物：盒、管、环、旗，合成一块网格一次画完。每个件自带反照率与发光色，发光可以跟某个频段。
import * as THREE from 'three';
import { LAYER, patchMaterial, setLayer } from '../shared';
import type { V3 } from './kit';
const M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
export interface At { p: V3; r?: V3; s?: V3 | number }
export interface Paint { c: V3; /** 发光（线性 2~8） */ glow?: V3; /** 跟第几个频段：0 不跟，1..4 */ band?: number }
export class Props {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private glo: number[] = []; private idx: number[] = [];
  put(g: THREE.BufferGeometry, a: At, k: Paint): this {
    const s = a.s ?? 1, base = this.pos.length / 3, p = g.getAttribute('position'), n = g.getAttribute('normal'); M.compose(P.set(...a.p), Q.setFromEuler(E.set(...(a.r ?? [0, 0, 0]), 'YXZ')), typeof s === 'number' ? S.setScalar(s) : S.set(...s)); N3.getNormalMatrix(M);
    for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(p, i).applyMatrix4(M); this.pos.push(P.x, P.y, P.z); P.fromBufferAttribute(n, i).applyMatrix3(N3).normalize(); this.nor.push(P.x, P.y, P.z); this.col.push(...k.c); this.glo.push(...(k.glow ?? [0, 0, 0]), k.band ?? 0); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(base + i); g.dispose(); return this;
  }
  /** 倒了角的盒子：远看有一道亮边，不像积木 */
  box(p: V3, s: V3, k: Paint, r?: V3, bev = 0.06) {
    const [x, y, z] = [s[0] / 2, s[1] / 2, s[2] / 2], b = Math.min(x, y, z) * 2 * bev, sh = new THREE.Shape(); sh.moveTo(-x + b, -y + b); sh.lineTo(x - b, -y + b); sh.lineTo(x - b, y - b); sh.lineTo(-x + b, y - b); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 2 * (z - b), bevelEnabled: true, bevelSegments: 1, bevelSize: b, bevelThickness: b, steps: 1 }); g.translate(0, 0, -(z - b)); return this.put(g, { p, r }, k);
  }
  /** 两点之间的一根管 */
  rod(a: V3, b: V3, r0: number, k: Paint, r1 = r0, seg = 8) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), g = new THREE.CylinderGeometry(r1, r0, l, seg, 1); g.translate(0, l / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return this.put(g, { p: a }, k); }
  ball(p: V3, r: number, k: Paint, s: V3 = [1, 1, 1], seg = 14) { return this.put(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), { p, s }, k); }
  ring(p: V3, r: number, t: number, k: Paint, rot: V3 = [0, 0, 0], s: V3 = [1, 1, 1], seg = 40) { return this.put(new THREE.TorusGeometry(r, t, 8, seg), { p, r: rot, s }, k); }
  /** 一串灯或一串三角旗，中间自然垂下来 */
  string(a: V3, b: V3, sag: number, n: number, f: (p: V3, i: number, dir: number) => void) { for (let i = 0; i <= n; i++) { const t = i / n; f([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], i, Math.atan2(b[0] - a[0], b[2] - a[2])); } return this; }
  get empty() { return !this.pos.length; }
  mesh(o: { rough?: number; metal?: number; side?: THREE.Side } = {}): THREE.Mesh {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(this.glo, 4)); g.setIndex(this.idx); g.computeBoundingSphere();
    const m = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.42, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide }), { gloss: true, wet: true, react: 0.5, rim: 0.4,
      vertPars: 'attribute vec4 aG; varying vec4 vG;', vert: 'vG = aG;', fragPars: 'uniform vec4 uBeat; uniform float uNight; varying vec4 vG;',
      fragEmissive: '{ float b_ = vG.w < 0.5 ? 1.0 : 0.72 + 0.1 * sin(uTime * 1.7 + vWp.x * 0.2) + 0.35 * (vG.w < 1.5 ? uBeat.x : vG.w < 2.5 ? uBeat.y : vG.w < 3.5 ? uBeat.z : uBeat.w); totalEmissiveRadiance += vG.rgb * b_ * mix(2.4, 1.0, uNight); }' });
    const q = setLayer(new THREE.Mesh(g, m), LAYER.WORLD); q.castShadow = q.receiveShadow = true; q.userData.cast = 'near'; q.name = 'giant-props'; return q;
  }
}
export const dropMesh = (o: THREE.Mesh) => { o.removeFromParent(); o.geometry.dispose(); (o.material as THREE.Material).dispose(); };
