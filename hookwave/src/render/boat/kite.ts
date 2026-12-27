// 风筝帆：一面彩虹翼伞飞在船头前上方，四根弦牵着。选配件，改装表里 sail ≥ 1 且风能用上时放出来。
import * as THREE from 'three';
import { GM, K, Mesher, paint, rect, type V3 } from './geo';
import { C, GL, PL } from './kit';
import type { RGB } from '../../core/types';

const SPAN = 1, CELLS = 14;
/** 单位翼伞：翼展 1，开口朝下拱起；放大与姿态由矩阵给 */
function kiteMesh(cols: RGB[]) {
  const m = new Mesher('kite'), arc = (u: number): [number, number, number] => { const a = (u - 0.5) * 2.1; return [Math.sin(a) * 0.58 * SPAN, Math.cos(a) * 0.42 - 0.42, a]; }, ch = (u: number) => 0.24 * Math.pow(Math.max(0.05, 1 - Math.pow(Math.abs(u * 2 - 1), 2.6)), 0.6);
  for (const s of [1, 0]) for (let c = 0; c < CELLS; c++) { m.use(paint(K.CLOTH, cols[Math.floor(Math.abs(c - (CELLS - 1) / 2) * 0.999) % cols.length], 0.55, 0, 1)); m.grid(4, 7, (p, v) => { const u = (c + p) / CELLS, [x, y, a] = arc(u), k = ch(u), puff = Math.sin(p * Math.PI) * 0.012, h = (s ? 0.05 * Math.pow(Math.sin(Math.min(1, v * 1.08 + 0.02) * Math.PI), 0.6) + puff : -puff * 0.4) * (k / 0.24); return [x + Math.sin(a) * h, y + Math.cos(a) * h, (v - 0.35) * k]; }, { flip: !s }); }
  m.use(PL(C.foam, 0.4)); m.tube(Array.from({ length: 25 }, (_, i): V3 => { const u = i / 24, [x, y] = arc(u); return [x, y + 0.004, -0.35 * ch(u) - 0.004]; }), (t) => 0.011 * (1 - 0.6 * Math.abs(t * 2 - 1)), 7); m.use(GL(C.aqua, 0.5, GM.LEAD)); m.tube(Array.from({ length: 25 }, (_, i): V3 => { const u = i / 24, [x, y] = arc(u); return [x, y, 0.65 * ch(u)]; }), 0.0035, 4);
  m.use(PL(C.foam, 0.5)); for (const s of [-1, 1]) for (const [u, v] of [[0.03, 0.05], [0.16, -0.2], [0.3, 0.1]] as const) { const q = s < 0 ? u : 1 - u, [x, y] = arc(q); m.sweep([[x, y, v * ch(q)], [s * 0.05, -0.62, 0.02]], rect(0.0045, 0.0045), {}); } m.use(PL(C.coral, 0.4, 1)); m.tube([[-0.06, -0.62, 0.02], [0.06, -0.62, 0.02]], 0.007, 6); return m;
}
export class KiteView {
  mesh: THREE.Mesh; lines: THREE.Mesh; k = 0; private at = new THREE.Vector3(); private q = new THREE.Quaternion(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3(); private m = new THREE.Matrix4();
  constructor(mat: THREE.Material, parent: THREE.Object3D, private len: number, cols: RGB[] = [C.sun, C.coral, C.pink, C.grape, C.sky, C.aqua, C.volt]) {
    this.mesh = new THREE.Mesh(kiteMesh(cols).build(), mat); const g = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0), l = new Mesher('kl'); l.use(PL(C.foam, 0.4)); l.tube([[0, 0, 0], [0, 1, 0]], 1, 5, { caps: false }); g.dispose(); this.lines = new THREE.Mesh(l.build(), mat);
    for (const o of [this.mesh, this.lines]) { o.castShadow = o === this.mesh; o.frustumCulled = false; o.matrixAutoUpdate = false; o.updateMatrixWorld = () => {}; parent.add(o); }
  }
  /** tow 为船上牵引点（世界坐标），yaw 船向，amt 风能用上的程度，cam 相机位置 */
  update(t: number, dt: number, tow: THREE.Vector3, yaw: number, amt: number, cam: THREE.Vector3) {
    this.k += (amt - this.k) * (1 - Math.exp(-1.6 * dt)); const on = this.k > 0.03; this.mesh.visible = this.lines.visible = on; if (!on) return; const L = this.len, R = (9 + L * 0.9) * (0.3 + 0.7 * this.k), sway = Math.sin(t * 0.55) * 0.34, el = 0.72 + 0.1 * Math.sin(t * 1.1), S = (5.2 + L * 0.4) * (0.35 + 0.65 * this.k);
    const y = yaw + sway; this.at.set(-Math.sin(y) * Math.cos(el), Math.sin(el), -Math.cos(y) * Math.cos(el)).multiplyScalar(R).add(tow); this.a.copy(this.at).sub(tow).normalize(); this.b.set(Math.cos(y), 0, -Math.sin(y)).addScaledVector(this.a, -this.a.dot(this.b.set(Math.cos(y), 0, -Math.sin(y)))).normalize(); this.b.applyAxisAngle(this.a, -Math.cos(t * 0.55) * 0.3); this.c.crossVectors(this.b, this.a); this.m.makeBasis(this.b, this.a, this.c); this.q.setFromRotationMatrix(this.m);
    this.mesh.matrix.compose(this.at, this.q, this.c.set(S, S * (1 + 0.03 * Math.sin(t * 5)), S)); this.mesh.matrixWorld.copy(this.mesh.matrix); this.a.set(0, -0.62, 0.02).applyMatrix4(this.mesh.matrix).sub(tow); const d = this.a.length(); this.q.setFromUnitVectors(this.b.set(0, 1, 0), this.a.divideScalar(d)); const w = Math.max(0.012, cam.distanceTo(tow) * 0.0011); this.lines.matrix.compose(tow, this.q, this.c.set(w, d, w)); // 远处按距离加粗，细线才不断成虚线
    this.lines.matrixWorld.copy(this.lines.matrix);
  }
  dispose() { for (const o of [this.mesh, this.lines]) { o.geometry.dispose(); o.removeFromParent(); } }
}
