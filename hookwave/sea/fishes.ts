// 鱼、饵、沙丁群。（占位：正在做）
import * as THREE from 'three';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import type { SeaEvent, SeaState } from './api';
import type { Fx } from './fx';
import type { HullView } from './hull';
export class FishesView {
  /** 绳子尾巴该连到哪儿（世界坐标）：鱼嘴、饵的嘴、小船上那只手 */ readonly tail = new THREE.Vector3();
  private box = new Map<number, THREE.Mesh>(); private bait: THREE.Mesh; private sar: THREE.InstancedMesh;
  constructor(private st: Stage, private fx: Fx) { this.bait = this.mesh(0xffee33, 1.2); this.sar = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.3, 0.9), new THREE.MeshStandardMaterial({ color: 0xccddff }), 200); this.sar.frustumCulled = false; st.engine.scene.add(this.sar); }
  private mesh(c: number, L: number) { const m = new THREE.Mesh(new THREE.BoxGeometry(L * 0.2, L * 0.25, L), new THREE.MeshStandardMaterial({ color: c })); this.st.engine.scene.add(m); return m; }
  warm() {} reset() {}
  place(s: SeaState, f: FrameInfo, hull: HullView) {
    void f; void hull; const y = (x: number, z: number, h: number) => this.fx.y(x, z, h), r = s.rope, q = s.hooked; if (q) this.tail.set(q.x, y(q.x, q.z, q.y), q.z); else if (r.tail === 'skiff') this.tail.set(s.skiff.x, y(s.skiff.x, s.skiff.z, 1.2), s.skiff.z); else this.tail.set(s.bait.x, y(s.bait.x, s.bait.z, s.bait.y), s.bait.z);
    this.bait.visible = r.tail === 'bait'; this.bait.position.copy(this.tail); this.bait.rotation.y = s.bait.yaw;
    for (const x of s.fish) { let m = this.box.get(x.id); if (!m) this.box.set(x.id, (m = this.mesh(x.kind === 'mako' ? 0xff4433 : 0x33dd66, x.draw))); m.visible = x.show > 0.1; m.position.set(x.x, y(x.x, x.z, x.y), x.z); m.rotation.set(x.pitch, x.yaw, x.roll, 'YXZ'); }
    let n = 0; const M = new THREE.Matrix4(); for (const c of s.schools) for (let i = 0; i < c.n; i++) if (c.on[i]) { M.makeRotationY(Math.atan2(-c.vx[i]!, -c.vz[i]!)); M.setPosition(c.x[i]!, y(c.x[i]!, c.z[i]!, c.y[i]!), c.z[i]!); this.sar.setMatrixAt(n++, M); } this.sar.count = n; this.sar.instanceMatrix.needsUpdate = true;
  }
  event(e: SeaEvent, s: SeaState) { void e; void s; }
}
