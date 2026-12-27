// 开场那条大影子：贴着浪面游的一片暗，从上往下看是一条张着胸鳍的大鱼。
// 真鱼体从正上方看只有一条细缝，水又有颜色，头一回玩的人认不出那是「有东西来了」，所以单画一片。
import * as THREE from 'three';
import { clamp, damp, smooth, wrapPi } from '../core/math';
import { LAYER } from '../render/shared';

const N = 26, LEN = 5.2;
/** 半宽：吻尖 → 胸前最宽 → 尾柄 → 张开的尾鳍；胸鳍在三成处支出去 */
const half = (s: number) => 0.62 * Math.sin(Math.PI * Math.min(1, s / 0.92) ** 0.62) * (1 - smooth(0.3, 0.86, s) * 0.72) + 0.95 * Math.exp(-(((s - 0.34) / 0.045) ** 2)) + 0.85 * smooth(0.86, 1, s);
export class Loom {
  private geo = new THREE.BufferGeometry(); private pos = new Float32Array((N + 1) * 5 * 3); private mat = new THREE.MeshBasicMaterial({ color: 0x020c1c, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  private mesh = new THREE.Mesh(this.geo, this.mat); private x = 0; private z = 0; private yaw = 0; private k = 0; private t = 0; private live = false;
  constructor(private scene: THREE.Scene, private sea: (x: number, z: number) => number) {
    const col = new Float32Array((N + 1) * 5 * 4), idx: number[] = []; for (let i = 0; i <= N; i++) for (let j = 0; j < 5; j++) { col.fill(1, (i * 5 + j) * 4, (i * 5 + j) * 4 + 3); col[(i * 5 + j) * 4 + 3] = j === 0 || j === 4 || i === 0 ? 0 : 1; if (i < N && j < 4) { const a = i * 5 + j; idx.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); } }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('color', new THREE.BufferAttribute(col, 4)); this.geo.setIndex(idx); this.mesh.frustumCulled = false; this.mesh.renderOrder = 40; this.mesh.layers.set(LAYER.FX); this.mesh.visible = false; scene.add(this.mesh);
  }
  /** at 给它要去的地方；不给就沉下去 */
  update(at: { x: number; z: number } | null, dt: number) {
    if (at && !this.live) { this.live = true; this.x = at.x; this.z = at.z; } if (!at) this.live = false; this.k = damp(this.k, at ? 1 : 0, at ? 2.2 : 5, dt); this.mesh.visible = this.k > 0.01; if (!this.mesh.visible) return;
    if (at && dt > 0) { const dx = at.x - this.x, dz = at.z - this.z; if (dx * dx + dz * dz > 1e-5) this.yaw += wrapPi(Math.atan2(-dx, -dz) - this.yaw) * (1 - Math.exp(-6 * dt)); this.x = at.x; this.z = at.z; } this.t += dt; this.mat.opacity = 0.66 * clamp(this.k);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = -fz, rz = fx; for (let i = 0; i <= N; i++) { const s = i / N, w = half(s), sway = Math.sin(s * 5 - this.t * 5.5) * 0.34 * s * s, a = (0.45 - s) * LEN; for (let j = 0; j < 5; j++) { const u = sway + [-1.25, -0.72, 0, 0.72, 1.25][j]! * w, x = this.x + fx * a + rx * u, z = this.z + fz * a + rz * u, o = (i * 5 + j) * 3; this.pos[o] = x; this.pos[o + 1] = this.sea(x, z) + 0.05; this.pos[o + 2] = z; } }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}
