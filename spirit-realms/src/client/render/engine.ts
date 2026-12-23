import * as THREE from 'three';
import type { Ctx, Engine } from '../contract';
/** 占位实现 */
export function createEngine(_c: Ctx, canvas: HTMLCanvasElement): Engine {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900); scene.add(new THREE.HemisphereLight('#cfe8ff', '#4a5a3a', 2)); camera.position.set(0, 20, 30); camera.lookAt(0, 0, 0);
  const e: Engine = { renderer, scene, camera, time: { value: 0 }, render() { renderer.render(scene, camera); }, resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }, setQuality() { e.resize(); }, shake() {}, tint() {} }; e.resize(); return e;
}
