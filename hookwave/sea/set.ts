// 摆在海里的东西：礁石、礁柱、浅礁、搁浅的小船和船上的人、求救的红烟、推过来的长浪。只读规则的状态。（占位：正在做）
import * as THREE from 'three';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import type { SeaEvent, SeaState } from './api';
import type { Fx } from './fx';
export class SeaSet {
  private g = new THREE.Group(); private skiff: THREE.Mesh; private made = false;
  constructor(private st: Stage, private fx: Fx) { st.engine.scene.add(this.g); this.skiff = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1, 5), new THREE.MeshStandardMaterial({ color: 0xff8844 })); this.g.add(this.skiff); }
  reset() {}
  place(s: SeaState, f: FrameInfo) { void f; for (const q of s.swells) this.fx.swells.wall('浪' + q.id, q.x, q.z, q.yaw, q.w, q.h, q.half); if (!this.made) { this.made = true; const m = new THREE.MeshStandardMaterial({ color: 0x8a7a68 }); for (const r of s.rocks) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r.r * 0.8, r.r, r.h + 6, 9), m); o.position.set(r.x, r.h / 2 - 3, r.z); this.g.add(o); } } const k = s.skiff; this.skiff.position.set(k.x, this.st.seaAt(k.x, k.z) + 0.4, k.z); this.skiff.rotation.y = k.yaw; }
  event(e: SeaEvent, s: SeaState) { void e; void s; }
}
