import * as THREE from 'three';
import type { Ctx, WorldView } from '../../contract';
export function createWorldView(_c: Ctx): WorldView { return { load() {}, update() {}, setWeather() {}, dispose() {}, flash() {}, sunDir: new THREE.Vector3(0.4, 0.8, 0.3), daylight: 1 }; }
