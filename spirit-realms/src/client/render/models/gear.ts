import * as THREE from 'three';
import type { CreateGear } from '../../contract';
export const createGear: CreateGear = () => ({ root: new THREE.Group(), update() {}, dispose() {} });
