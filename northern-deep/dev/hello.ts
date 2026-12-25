// 最小示例：每个渲染模块照此建自己的 dev/<模块>.html + .ts
import { bench, stubSky } from './harness';
import { patchMaterial } from '../src/render/shared';
const b = bench(), { THREE, engine } = b;
stubSky(engine);
const m = patchMaterial(new THREE.MeshStandardMaterial({ color: 0xc8a878, roughness: 0.8 }), { wet: true, caustics: true });
const o = new THREE.Mesh(new THREE.TorusKnotGeometry(4, 1.4, 160, 24), m); o.position.y = 5; o.castShadow = o.receiveShadow = true; engine.scene.add(o);
const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), patchMaterial(new THREE.MeshStandardMaterial({ color: 0x8fa8a0 }))); g.receiveShadow = true; engine.scene.add(g);
b.onFrame((f) => { o.rotation.y = f.t; });
b.ready();
