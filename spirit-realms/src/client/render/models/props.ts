import * as THREE from 'three';
import type { CreateProp } from '../../contract';
export const createProp: CreateProp = () => { const root = new THREE.Group(); return { root, height: 1, dispose() {} }; };
