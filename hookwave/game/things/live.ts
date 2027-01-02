// 真鱼（小鱼、大鲯鳅、金枪鱼、海鲈、星空鱼）和动次那条空船：都借现成的模型，不另做。
import * as THREE from 'three';
import type { Stage } from '../../src/game/stage';
import { LAYER } from '../../src/render/shared';
import { make } from '../fish-stock';
import type { Item } from './bits';

const MILD = { fry: 0.46, mahi: 1.5, tuna: 1.75, bass: 1.5, star: 2.1 } as const;
/** 一条真鱼，头朝 -z、背朝上，原点在身子当中；躺着摆就给 roll ±π/2。k 是扑腾几成，0 就定住不动（省下每帧那一趟）。星空鱼架在摊子的铁箅子上（on 是 stall）时不扑腾了，k 是烤熟几成。
 * 星空鱼有大特写，给两万面；别的都在三五米外，四千面就够 */
export function fish(kind: keyof typeof MILD): () => Item { return () => {
  const size = MILD[kind], star = kind === 'star', m = make(kind, { detail: star ? 2 : 1, cooked: star ? 0 : undefined }), v = m.v, o = new THREE.Group(); v.object.scale.setScalar(size / v.length); o.add(v.object); m.pec.x = m.pec.y = -0.25; m.pec.z = 1;
  m.skin.sea.value = -99; m.skin.w.value = 0.0022; m.skin.back.value = size * 0.12; m.skin.k.set(1, 0, 0.9, 0); m.mesh.castShadow = true; m.mesh.userData.cast = 'near';
  let still = 0; const tick = { dt: 1 / 30, t: 0 } as Parameters<typeof v.update>[0]; return { o, len: size, beam: size * 0.4, set(q, f) { const done = star && q.on === 'stall'; m.cook?.set(done ? q.k : 0, done ? q.k : 0, 0, 0); if (q.k > 0 && !done) { v.update(f, { speed: 1.5 * q.k, turn: Math.sin(f.t * 9) * 0.7 * q.k, jaw: 0.25 + 0.2 * Math.sin(f.t * 3) }); still = 0; } else for (; still < 50; still++) { tick.t += tick.dt; v.update(tick, { speed: 0, turn: 0.18, jaw: 0.3 }); } } };
}; }

/** 动次那条空船：照你脚下那条的样子克隆网格，几何、材质、贴图全是同一份，不多占显存。那边换了马达、换了画质，这边跟着换。沉在水底下时整条换成深色，就是水下那块黑影 */
export function skiff(st: Stage): Item {
  const o = new THREE.Group(), dark = new THREE.MeshBasicMaterial({ color: 0x04101f }); dark.fog = false; let src: THREE.Object3D | null = null, sunk = false; const hull: { m: THREE.Mesh; was: THREE.Material | THREE.Material[] }[] = [], glow: THREE.Object3D[] = [], it: Item = { o, len: 5, beam: 1.5 };
  const find = () => { for (const c of st.boat.object.children) for (const q of c.children) if (q.renderOrder === -100) return c; return null; };
  const copy = (g: THREE.Object3D) => { src = g; o.clear(); hull.length = glow.length = 0; it.lid = undefined; sunk = false; for (const q of g.children) { const m = (q as THREE.Mesh).clone(); m.visible = true; o.add(m); if (q.renderOrder === -100) it.lid = m; else if (q.layers.mask === 1 << LAYER.FX) glow.push(m); else { m.userData = { ...q.userData, cast: 'near' }; hull.push({ m, was: m.material }); } } };
  const at = new THREE.Vector3(); it.set = () => { const g = find(); if (g && g !== src) copy(g); at.setFromMatrixPosition(o.matrixWorld); const s = at.y < -0.7; if (s !== sunk) { sunk = s; for (const h of hull) h.m.material = s ? dark : h.was; for (const q of glow) q.visible = !s; } }; it.set(null!, null!); return it;
}
