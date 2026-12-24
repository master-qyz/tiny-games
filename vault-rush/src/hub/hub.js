import * as THREE from 'three';
import { setupLight } from '../core/engine.js';
export class HubScene {
  constructor(ctx) {
    this.ctx = ctx; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#1f6f6b');
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200); this.camera.position.set(0, 6, 9); this.camera.lookAt(0, 0.6, 0);
    setupLight(this.scene, ctx.engine);
    const M = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, ...o });
    ['#ffc23d|1', '#ffc23d', '#ef4a2a', '#5fae6b', '#f8edd2', '#1f6f6b', '#2a1d1a'].forEach((c, i) => { const [col, met] = c.split('|'); const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), M(col, met ? { metalness: 1, roughness: .28 } : {})); m.castShadow = m.receiveShadow = true; m.position.set(i * 1.4 - 4.2, .5, 0); this.scene.add(m); });
    const e = new THREE.Mesh(new THREE.SphereGeometry(.3), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff5a2a', emissiveIntensity: 3 })); e.position.set(0, 1.8, -1); this.scene.add(e);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), M('#e8d3a6')); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; this.scene.add(f);
  }
  enter() {} update() {} exit() {}
}
