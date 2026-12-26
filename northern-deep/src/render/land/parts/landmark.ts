// 地标总装：每种地标一个画法（landmark-*.ts），这里管坐标、烘焙、材质、流水、光束与细节档。
// 局部坐标：原点在地标台地中心地面，+z 朝岛外最近的海。
import * as THREE from 'three';
import type { EnvState } from '../../../core/types';
import type { FrameInfo } from '../../engine';
import { landmarkSpot, type IslandCtx, type Part } from '../api';
import { mul3, type C3, type V3 } from './geo';
import { kit, type Kit } from './kit';
import { STYLES } from './styles';
import { assemble, orient, type Built } from './assemble';
import { beam, smoke, type Fx } from './fx';
import { getLib } from './mat';
import { Plant } from './plants';
import { arch, bell, giantlamp, icespire, obelisk, shipwreck, stonecircle, whalebone, crater } from './landmark-stone';
import { bigtree, lighthouse, pagoda, shrine, stiltvillage, terrace, waterfall } from './landmark-made';

/** 画地标时的上下文 */
export interface Site {
  K: Kit; c: IslandCtx; /** 局部坐标地面高（相对台地） */ H(x: number, z: number): number; /** 台地海拔 */ y0: number; /** 沿 +z 到海的距离 */ shore: number; kind: string; lv: number;
  smokes: Parameters<typeof smoke>[1]; beams: Parameters<typeof beam>[0][]; /** 树冠等叶片 */ plant: Plant; /** 细部几何从此索引开始，远了不画 */ fine?: number; tick?: ((root: THREE.Group) => (t: number, env: EnvState) => void); cell?: number; dist?: number; bakeMin?: number; reach?: number;
}
type Draw = (s: Site) => void;
const DRAW: Record<string, Draw> = { arch, bell, giantlamp, icespire, obelisk, shipwreck, stonecircle, whalebone, crater, bigtree, lighthouse, pagoda, shrine, stiltvillage, terrace, waterfall };

export type LandmarkPart = Part & { /** 归岛灯塔随 home_dengta 等级变化 */ setFlags(flags: Record<string, number>): void };
export function buildLandmark(c: IslandCtx, flags: Record<string, number> = {}): LandmarkPart | null {
  const id = c.def.landmark; if (!id || !DRAW[id]) return null;
  const lib = getLib(c.engine, c.region), sp = landmarkSpot(c.def), y0 = Math.max(0.4, c.heightAt(sp.x, sp.z)), home = c.def.kind === 'home', center = Math.hypot(sp.x - c.def.x, sp.z - c.def.z) < 1; let dir: [number, number] = center ? [Math.cos(c.def.seed), Math.sin(c.def.seed)] : [(sp.x - c.def.x), (sp.z - c.def.z)];
  // 朝最近的海：在 ±70° 里挑到水最短的方位
  { const a0 = Math.atan2(dir[1], dir[0]); let best = 1e9, ba = a0; for (let i = -6; i <= 6; i++) { const a = a0 + i * 0.2; let r = 14; while (r < c.def.r * 1.8 && c.heightAt(sp.x + Math.cos(a) * r, sp.z + Math.sin(a) * r) > 0) r += 4; const s = r + Math.abs(i) * 3; if (s < best) { best = s; ba = a; } } dir = [Math.cos(ba), Math.sin(ba)]; }
  const org: V3 = [sp.x, y0, sp.z], H = (x: number, z: number) => c.heightAt(sp.x + dir[1] * x + dir[0] * z, sp.z - dir[0] * x + dir[1] * z) - y0; let shore = 10; while (shore < 420 && H(0, shore) + y0 > 0) shore += 2;
  const root = new THREE.Group(); let built: Built | null = null, fx: Fx[] = [], tree: THREE.InstancedMesh | null = null, tick: ((t: number, e: EnvState) => void) | null = null, lv = -1, beams: THREE.Object3D[] = [], reach = 60; const kindColliders: { x: number; z: number; r: number }[] = [];
  const clear = () => { built?.dispose(); for (const f of fx) { f.object.removeFromParent(); f.dispose(); } fx = []; beams = []; if (tree) { tree.geometry.dispose(); tree.dispose(); tree.removeFromParent(); tree = null; } };
  const make = (l: number) => {
    clear(); lv = l; const S = STYLES[home ? 'home' : c.region.id], K = kit(S, c.def.seed * 977 + 13); orient(K, dir); const site: Site = { K, c, H, y0, shore, kind: c.def.kind, lv: l, smokes: [], beams: [], plant: new Plant(c.def.seed + 3) }; site.plant.t.copy(K.g.t);
    DRAW[id]!(site); reach = site.reach ?? 60; const wp = (p: V3): V3 => K.g.world(p);
    built = assemble(c, lib, K, org, { cell: site.cell ?? 0.7, dist: site.dist, min: site.bakeMin, smokes: (site.smokes ?? []).map((s) => ({ ...s, p: wp(s.p) })) }); root.add(built.group);
    for (const b of site.beams) { const f = beam({ ...b, p: wp(b.p) }); f.object.position.add(built.group.position); root.add(f.object); fx.push(f); beams.push(f.object); }
    if (site.plant.n) { const g = site.plant.build({ norm: true }); tree = new THREE.InstancedMesh(g, lib.leafBig, 1); tree.setMatrixAt(0, new THREE.Matrix4()); tree.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3); tree.position.set(...org); tree.castShadow = c.q.shadow > 0; tree.receiveShadow = c.q.shadow > 0; tree.customDepthMaterial = lib.leafDepth; root.add(tree); }
    tick = site.tick ? site.tick(built.group) : null;
  };
  const lvOf = (f: Record<string, number>) => (home ? Math.max(0, Math.min(5, f.home_dengta ?? 0)) : 0); make(lvOf(flags));
  return {
    object: root, colliders: kindColliders,
    update(env, f: FrameInfo) { tick?.(f.t, env); for (const b of beams) b.visible = env.slot === 'night' || env.slot === 'dusk' || env.slot === 'dawn' || env.fog > 0.3; },
    lod(d) { const o = built!, far = d - c.def.r - reach; for (const m of o.group.children) { const s = m as THREE.Mesh; if (s === o.solid) { s.castShadow = c.q.shadow > 0 && far < 250; continue; } if ((s.geometry as THREE.BufferGeometry | undefined)?.attributes?.aSeg) s.visible = far < 260; } },
    setFlags(fl) { const l = lvOf(fl); if (home && l !== lv) make(l); },
    dispose() { clear(); root.removeFromParent(); lib.release(); },
  };
}
export const bone: C3 = [0.46, 0.43, 0.36];
export const dim = mul3;
