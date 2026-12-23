import * as THREE from 'three';
import type { CreateHuman } from '../../contract';
export const createHuman: CreateHuman = () => { const root = new THREE.Group(), m = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1), new THREE.MeshLambertMaterial({ color: '#e8d9b8' })); m.position.y = 0.85; root.add(m); const a = () => { const o = new THREE.Object3D(); root.add(o); return o; }; return { root, height: 1.75, radius: 0.4, update() {}, dispose() {}, setGear() {}, setHold() {}, morphIn() {}, anchors: { handR: a(), handL: a(), back: a(), head: a(), chest: a(), relic: a() } }; };
