// 任务里要捡的漂浮物。远处靠一圈涟漪和一点金光看见，近了才看清是什么。
import * as THREE from 'three';
import type { FindDef } from '../data/quests/types';
import type { Engine, FrameInfo } from './engine';
import type { FxSystem } from './fx/index';
import { MT, Mold, moldMat } from './fx/mold';
import { glint } from './fx/style';
import { createNpc, type Npc } from './land/parts/npc';
import { LAYER, setLayer } from './shared';

type C3 = [number, number, number];
export interface FindView { update(f: FrameInfo, x: number, sea: number, z: number): void; dispose(): void }
const H = Math.PI / 2, WOOD: C3 = [0.3, 0.19, 0.1], OLD: C3 = [0.2, 0.15, 0.1], PALE: C3 = [0.5, 0.4, 0.26], ROPE: C3 = [0.42, 0.33, 0.2], RED: C3 = [0.55, 0.07, 0.04];
/** 一条歪着、进了水的小船。k 为船长 */
function hull(m: Mold, k: number, c: C3) {
  const n = 9, w = (t: number) => k * 0.15 * Math.pow(Math.sin(Math.PI * (0.08 + 0.84 * t)), 0.6), y = (t: number) => 0.1 * k * Math.abs(t * 2 - 1) ** 2.2;
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, z0 = (a - 0.5) * k, z1 = (b - 0.5) * k; for (const s of [-1, 1]) for (let r = 0; r < 3; r++) { const q = 0.62 + r * 0.19, j = 0.8 + ((i * 7 + r * 3) % 5) * 0.09; m.rod([s * w(a) * q, y(a) - 0.09 * k + r * 0.045 * k, z0], [s * w(b) * q, y(b) - 0.09 * k + r * 0.045 * k, z1], 0.024 * k, { c: [c[0] * j, c[1] * j, c[2] * j] }, 5); } m.box(w((a + b) / 2) * 1.25, 0.02 * k, k / n, { p: [0, (y(a) + y(b)) / 2 - 0.1 * k, (z0 + z1) / 2], c: [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7] }); }
  for (const t of [0.28, 0.55, 0.78]) m.box(w(t) * 2, 0.018 * k, 0.05 * k, { p: [0, y(t) - 0.005 * k, (t - 0.5) * k], c: PALE });
  m.rod([0, 0, 0.06 * k], [0.1 * k, 0.34 * k, 0.02 * k], 0.014 * k, { c: OLD }, 6, 0.008 * k); m.lump(0.05 * k, 3, { p: [0.05 * k, -0.06 * k, -0.2 * k], s: [1.6, 0.4, 1.2], c: [0.06, 0.13, 0.06], m: MT.rope }, 1, 0.5); m.lump(0.04 * k, 9, { p: [-0.07 * k, -0.05 * k, 0.24 * k], s: [1, 0.4, 1.8], c: [0.08, 0.16, 0.07], m: MT.rope }, 1, 0.5);
}
const MODEL: Record<FindDef['look'], (m: Mold) => { y: number; tilt: number; r: number; s?: number }> = {
  bottle(m) { m.lathe([[0, -0.2], [0.09, -0.19], [0.1, 0], [0.075, 0.08], [0.032, 0.13], [0.03, 0.22], [0.038, 0.24]], { c: [0.12, 0.34, 0.22], m: MT.ice }); m.cyl(0.03, 0.034, 0.08, { p: [0, 0.27, 0], c: PALE }); m.cyl(0.055, 0.055, 0.2, { p: [0, -0.06, 0], c: [0.82, 0.72, 0.52], m: MT.paper }); return { y: 0.04, tilt: 1.05, r: 0.4, s: 2 }; },
  crate(m) { m.lathe([[0, -0.42], [0.3, -0.4], [0.42, -0.1], [0.4, 0.14], [0.25, 0.3], [0.24, 0.4], [0.3, 0.44], [0.2, 0.45], [0, 0.44]], { c: [0.22, 0.11, 0.06], m: MT.lacquer }, 18); m.torus(0.42, 0.025, { p: [0, -0.06, 0], r: [H, 0, 0], c: ROPE, m: MT.rope }, 20, 5); m.torus(0.27, 0.02, { p: [0, 0.31, 0], r: [H, 0, 0], c: ROPE, m: MT.rope }, 18, 5); m.box(0.24, 0.24, 0.008, { p: [0, 0.02, 0.41], r: [0, 0, 0.785], c: RED, m: MT.paper }); return { y: 0.05, tilt: 0.22, r: 0.7, s: 1.3 }; },
  wreck(m) { hull(m, 5.4, OLD); return { y: 0.12, tilt: 0.3, r: 2.6 }; },
  glow(m) { for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.13 * Math.sqrt(i); m.lump(0.13 + 0.05 * ((i * 3) % 4) / 3, i + 2, { p: [Math.cos(a) * r, 0.06 * (i % 3), Math.sin(a) * r], s: [0.7, 1.5 - r, 0.7], c: [0.35, 0.8, 0.85], m: MT.ice, e: 0.55 }, 1, 0.25); } return { y: 0.12, tilt: 0.1, r: 0.6, s: 1.5 }; },
  shell(m) { m.lathe([[0, -0.16], [0.13, -0.15], [0.15, -0.12], [0.33, 0.08], [0.35, 0.14], [0.32, 0.14], [0.14, -0.08], [0, -0.1]], { c: [0.72, 0.76, 0.78], m: MT.lacquer }, 22); m.torus(0.345, 0.012, { p: [0, 0.12, 0], r: [H, 0, 0], c: [0.08, 0.16, 0.42], m: MT.lacquer }, 22, 5); m.torus(0.25, 0.008, { p: [0, 0.0, 0], r: [H, 0, 0], c: [0.08, 0.16, 0.42], m: MT.lacquer }, 22, 4); return { y: 0.08, tilt: 0.16, r: 0.5, s: 1.5 }; },
  float(m) { for (let i = 0; i < 4; i++) m.box(0.3, 0.07, 1.5 - 0.22 * ((i * 5) % 3), { p: [(i - 1.5) * 0.31, 0, 0.06 * ((i * 7) % 3)], r: [0, 0.02 * (i - 1.5), 0.02 * (i % 2)], c: i % 2 ? WOOD : PALE }); for (const z of [-0.42, 0.42]) m.box(1.3, 0.05, 0.12, { p: [0, 0.06, z], c: OLD }); m.torus(0.13, 0.02, { p: [0.45, 0.1, 0.3], r: [H, 0, 0], c: ROPE, m: MT.rope }, 14, 5); return { y: 0.05, tilt: 0.12, r: 0.9, s: 1.2 }; },
  book(m) { m.box(0.5, 0.1, 0.66, { p: [0, 0.02, 0], c: [0.76, 0.68, 0.5], m: MT.paper }); for (const y of [-0.04, 0.08]) m.box(0.54, 0.018, 0.7, { p: [0, y, 0], c: [0.1, 0.17, 0.24], m: MT.paper }); m.box(0.12, 0.004, 0.36, { p: [0.12, 0.092, -0.08], c: [0.8, 0.74, 0.6], m: MT.paper }); for (let i = 0; i < 4; i++) m.rod([-0.27, -0.05, -0.24 + i * 0.16], [-0.21, 0.095, -0.24 + i * 0.16], 0.007, { c: RED, m: MT.rope }, 4); m.box(1, 0.08, 0.9, { p: [0, -0.1, 0], r: [0, 0.3, 0], c: OLD }); return { y: 0.12, tilt: 0.1, r: 0.6, s: 1.4 }; },
  bell(m) { m.lathe([[0.32, -0.32], [0.3, -0.26], [0.23, -0.05], [0.2, 0.16], [0.12, 0.27], [0, 0.3]], { c: [0.42, 0.28, 0.1], m: MT.bronze }, 20); m.torus(0.31, 0.025, { p: [0, -0.3, 0], r: [H, 0, 0], c: [0.5, 0.34, 0.12], m: MT.bronze }, 22, 6); m.torus(0.08, 0.022, { p: [0, 0.36, 0], c: [0.3, 0.22, 0.1], m: MT.bronze }, 14, 6); m.lump(0.5, 6, { p: [0, -0.42, 0], s: [1.3, 0.3, 1.1], c: [0.55, 0.72, 0.8], m: MT.ice }, 1, 0.3); return { y: 0.42, tilt: 0.14, r: 0.6, s: 1.2 }; },
  rope(m) { for (let i = 0; i < 4; i++) m.torus(0.3 - 0.03 * i, 0.045, { p: [0, i * 0.075, 0], r: [H, 0, 0], c: ROPE, m: MT.rope }, 22, 6); m.box(0.9, 0.08, 0.8, { p: [0, -0.08, 0], c: OLD }); return { y: 0.1, tilt: 0.1, r: 0.6, s: 1.3 }; },
  stone(m) { m.lump(0.55, 4, { s: [1, 0.8, 0.85], c: [0.2, 0.17, 0.16], m: MT.stone }, 2, 0.35); m.lump(0.28, 8, { p: [0.42, -0.08, 0.2], c: [0.17, 0.14, 0.13], m: MT.stone }, 1, 0.35); return { y: 0.12, tilt: 0.05, r: 0.8, s: 1.3 }; },
  feather(m) { m.rod([0, 0, -0.55], [0.05, 0.03, 0.55], 0.012, { c: [0.8, 0.78, 0.7], m: MT.paper }, 5, 0.005); for (let i = 0; i < 13; i++) { const t = i / 12, z = -0.35 + t * 0.85, w = 0.16 * Math.sin(Math.PI * (0.12 + 0.86 * t)); for (const s of [-1, 1]) m.box(w, 0.006, 0.075, { p: [0.025 * t + s * w * 0.5, 0.02 + 0.03 * t, z + 0.05], r: [0, s * 0.5, s * 0.15], c: t > 0.75 ? [0.1, 0.12, 0.16] : [0.86, 0.86, 0.84], m: MT.paper }); } return { y: 0.05, tilt: 0.12, r: 0.5, s: 1.8 }; },
  person(m) { for (let i = 0; i < 7; i++) m.rod([(i - 3) * 0.26, 0, -1.5 + 0.1 * (i % 3)], [(i - 3) * 0.26, 0.02, 1.4 - 0.12 * ((i * 2) % 3)], 0.11, { c: i % 2 ? [0.32, 0.31, 0.14] : [0.27, 0.27, 0.12] }, 7); for (const z of [-1, 0.1, 1]) m.rod([-0.95, 0.12, z], [0.95, 0.12, z], 0.04, { c: ROPE, m: MT.rope }, 5); return { y: 0.05, tilt: 0.04, r: 1.5 }; },
};
export function createFindView(engine: Engine, fx: FxSystem, look: FindDef['look']): FindView {
  const m = new Mold(), o = MODEL[look](m), geo = m.build(), mesh = new THREE.Mesh(geo, moldMat()), root = new THREE.Group(); mesh.castShadow = true; root.add(mesh); mesh.scale.setScalar(o.s ?? 1); setLayer(root, LAYER.WORLD); engine.scene.add(root);
  let npc: Npc | null = null; if (look === 'person') { npc = createNpc({ skin: '#b0825c', hat: 'caomao', hair: 'short', cloth: '#6a5f46', age: 'mid', extra: ['stubble', 'rod'] }, { shadow: true }); npc.object.position.y = 0.12; root.add(npc.object); }
  let t = Math.random() * 9, ring = 0;
  return {
    update(f, x, sea, z) {
      t += f.dt; const d = Math.hypot(x - f.camera.position.x, z - f.camera.position.z); root.visible = d < 420; root.position.set(x, sea + o.y + Math.sin(t * 1.1) * 0.05, z); mesh.rotation.set(o.tilt + Math.sin(t * 0.9) * 0.08, t * 0.12, Math.sin(t * 0.7) * 0.1); npc?.update(f, f.camera.position);
      if (root.visible && (ring -= f.dt) < 0) { ring = 2.2; fx.kit.decal({ x, y: sea, z, map: 3, r0: o.r * 0.6, r1: o.r * 3.4, w0: 0.06, w1: 0.14, life: 2.2, a: 0.4, rep: 1 }); glint(fx.kit, x, sea + 0.4 + o.r * 0.5, z, 0.7 + d * 0.012, [1.6, 1.35, 0.7], 0, 0.7); }
    },
    dispose() { root.removeFromParent(); geo.dispose(); npc?.dispose(); },
  };
}
