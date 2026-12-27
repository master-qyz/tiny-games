// 自己的船也会挡镜头：棚顶、驾驶楼、音箱塔。换船时把船身的高度压成一张俯视格子图，之后每帧只查表。
// 细东西（桅杆、灯串、天线、旗）不算挡：一格格地看，周围没有同样高的邻居就抹掉。
import * as THREE from 'three';
import { clamp } from '../core/math';

const CELL = 0.25, NONE = -99;
export class Deck {
  private w = 0; private h = 0; private x0 = 0; private z0 = 0; private top = new Float32Array(0); private key = '';
  /** 船换了（或换了改件）才重算。object 是船的根，里面的人、竿、弦、饵不算 */
  fit(object: THREE.Object3D, key: string, len: number, beam: number) {
    if (key === this.key) return; object.updateWorldMatrix(true, true); this.key = key; this.w = Math.ceil((beam + 2) / CELL); this.h = Math.ceil((len + 2) / CELL); this.x0 = -(this.w * CELL) / 2; this.z0 = -(this.h * CELL) / 2; const raw = new Float32Array(this.w * this.h).fill(NONE), inv = object.matrixWorld.clone().invert(), M = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const put = (x: number, y: number, z: number) => { const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); if (i < 0 || j < 0 || i >= this.w || j >= this.h) return; const k = j * this.w + i; if (y > raw[k]!) raw[k] = y; };
    object.traverse((o) => {
      const m = o as THREE.Mesh, p = m.geometry?.getAttribute?.('position'); if (!m.isMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || !p || p.count < 200) return; m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); if (m.geometry.boundingBox!.getSize(a).z < len * 0.4) return; // 只认船身那几块大的
      M.multiplyMatrices(inv, m.matrixWorld); const ix = m.geometry.index, n = ix ? ix.count : p.count, at = (v: THREE.Vector3, i: number) => v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(M);
      for (let i = 0; i + 2 < n; i += 3) { at(a, i); at(b, i + 1); at(c, i + 2); const s = Math.min(24, Math.ceil(Math.max(Math.hypot(a.x - b.x, a.z - b.z), Math.hypot(b.x - c.x, b.z - c.z), Math.hypot(c.x - a.x, c.z - a.z)) / (CELL * 0.8))); for (let u = 0; u <= s; u++) for (let v = 0; v <= s - u; v++) { const p1 = s ? u / s : 0, p2 = s ? v / s : 0, p0 = 1 - p1 - p2; put(a.x * p0 + b.x * p1 + c.x * p2, a.y * p0 + b.y * p1 + c.y * p2, a.z * p0 + b.z * p1 + c.z * p2); } }
    });
    this.top = raw.map((y, k) => { if (y === NONE) return y; const i = k % this.w, j = (k - i) / this.w, near: number[] = []; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const x = i + di, z = j + dj; if (x >= 0 && z >= 0 && x < this.w && z < this.h) near.push(raw[z * this.w + x]!); } near.sort((p, q) => q - p); return Math.min(y, near[4] ?? NONE); });
  }
  at(x: number, z: number) { const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); return i < 0 || j < 0 || i >= this.w || j >= this.h ? NONE : this.top[j * this.w + i]!; }
  /** 相机要抬高多少才能越过船顶看见 head；都在船的本地坐标里 */
  lift(cam: THREE.Vector3, head: THREE.Vector3): number {
    const dx = cam.x - head.x, dz = cam.z - head.z, D = Math.hypot(dx, dz), n = Math.ceil(D / (CELL * 0.8)); let need = cam.y; if (D < 0.5) return 0;
    for (let i = 1; i <= n; i++) { const d = (i / n) * D; if (d < 0.7) continue; const y = this.at(head.x + (dx * d) / D, head.z + (dz * d) / D); if (y === NONE) continue; const lim = y + 0.35; if (lim > head.y + ((cam.y - head.y) * d) / D) need = Math.max(need, head.y + ((lim - head.y) * D) / d); }
    return clamp(need - cam.y, 0, 7);
  }
  private readonly q = new THREE.Vector3();
  /** 绕着人转多少（弧度）最划算。只会往上抬的话，贴着头顶的遮阳伞会把镜头逼成俯视，海平线就没了。hold 是眼下转着的角度，差不多好就不换边 */
  swing(cam: THREE.Vector3, head: THREE.Vector3, hold: number): number {
    if (this.lift(cam, head) < 0.5 && !hold) return 0; let best = 0, low = Infinity;
    for (let i = -7; i <= 7; i++) { const a = i * 0.16, c = Math.cos(a), s = Math.sin(a), x = cam.x - head.x, z = cam.z - head.z; this.q.set(head.x + x * c + z * s, cam.y, head.z - x * s + z * c); const v = this.lift(this.q, head) + Math.abs(a) * 1.7 - (Math.abs(a - hold) < 0.09 ? 0.35 : 0); if (v < low - 1e-6) { low = v; best = a; } }
    return best;
  }
}
