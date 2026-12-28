// 会长大、缩小的一堆东西（钞票捆、金条）：车库角上那堆存款、结算时老街上那堆刚搬回来的货都用它。一堆只有一次绘制。
import * as THREE from 'three';
import { clamp, makeRng } from '../core/util.js';

/** 堆叠位置：锥形堆，按“从中心往外、从下往上”排序，随数量自然长大 */
export function heap(nx, nz, layers, sx, sy, sz, jitter, seed) {
  const r = makeRng(seed), out = [];
  for (let l = 0; l < layers; l++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = (i - (nx - 1) / 2) * sx, z = (j - (nz - 1) / 2) * sz, d = Math.hypot(x / (nx * sx * 0.5), z / (nz * sz * 0.5));
    if (d > 1.18 - l * (1.02 / layers)) continue;
    out.push({ x: x + r.range(-jitter, jitter), y: l * sy, z: z + r.range(-jitter, jitter), ry: r.range(-1, 1) * jitter * 3 + (r.chance(0.08) ? 0.5 : 0), key: d + l * (1.25 / layers) + r() * 0.12 });
  }
  return out.sort((a, b) => a.key - b.key);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** 会长大 / 缩小的实例化物堆 */
export class Pile {
  constructor(geo, mat, slots, at, yaw = 0) { this.slots = slots; this.n = slots.length; this.mesh = new THREE.InstancedMesh(geo, mat, this.n); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.position.set(...at); this.mesh.rotation.y = yaw; this.cur = 0; this.to = 0; this.done = -1; this.mesh.count = 0; }
  update(dt) {
    if (this.cur === this.to && this.done === this.to) return;
    const d = this.to - this.cur, v = Math.max(30, Math.abs(d) * 2.6) * dt, old = this.cur;
    this.cur = Math.abs(d) <= v ? this.to : this.cur + Math.sign(d) * v; this.done = this.cur === this.to ? this.to : -1;
    const W = 9, a = Math.max(0, Math.floor(Math.min(old, this.cur)) - W - 1), b = Math.min(this.n, Math.ceil(Math.max(old, this.cur)) + W);
    for (let i = a; i < b; i++) this.put(i, clamp((this.cur - i + (this.cur === this.to ? W : 0)) / W, 0, 1));
    this.mesh.count = Math.min(this.n, Math.ceil(this.cur)); this.mesh.instanceMatrix.needsUpdate = true;
  }
  put(i, t) { const s = this.slots[i], k = i < this.cur ? t : 0; _m.compose(_p.set(s.x, s.y + (1 - k) * 0.9, s.z), _q.setFromAxisAngle(UP, s.ry), _s.setScalar(Math.max(0.001, k))); this.mesh.setMatrixAt(i, _m); }
}
