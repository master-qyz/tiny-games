import * as THREE from 'three';
import type { Ctx, EntityView } from '../contract';
export function createEntityView(_c: Ctx): EntityView { return { update() {}, model: () => undefined, clear() {}, aimRay: () => ({ point: new THREE.Vector3() }) }; }
