// 地标总装：每种地标一个画法（landmark-*.ts），这里管坐标、朝向、烘焙、光束与细节档。
// 局部坐标：原点在地标台地中心地面，+z 朝岛外最近的海。
import * as THREE from 'three';
import type { EnvState } from '../../../core/types';
import type { FrameInfo } from '../../engine';
import { landmarkSpot, type IslandCtx, type Part } from '../api';
import { getArch, lampsOn } from './arch';
import { beam, type Fx } from './fx';
import type { V3 } from './geo';
import { build, orient, type Built } from './kit-build';
import { kit } from './kit-house';
import { STYLE } from './kit-style';
import * as B from './landmark-big';
import type { Draw, Site } from './landmark-site';
import * as W from './landmark-wild';

export const DRAW: Record<string, Draw> = { arch: W.arch, bigtree: W.bigtree, crater: W.crater, whalebone: W.whalebone, soundstones: W.soundstones, waterfall: W.waterfall, pools: W.pools, icespire: W.icespire, lighthouse: B.lighthouse, bandshell: B.bandshell, shipwreck: B.shipwreck, coil: B.coilTower, stiltvillage: B.stiltvillage, gondola: B.gondola, giantlamp: B.giantlamp, bell: B.bell, ferriswheel: B.ferriswheel, dome: B.dome, cranes: B.cranes };
export type LandmarkPart = Part & { /** 归岛灯塔随 home_beacon 等级变化 */ setFlags(flags: Record<string, number>): void };
export function buildLandmark(c: IslandCtx, flags: Record<string, number> = {}): LandmarkPart | null {
  const id = c.def.landmark; if (!id || !DRAW[id]) return null;
  const lib = getArch(c.engine, c.region.id), sp = landmarkSpot(c.def), y0 = Math.max(0.4, c.heightAt(sp.x, sp.z)), home = c.def.kind === 'home', center = Math.hypot(sp.x - c.def.x, sp.z - c.def.z) < 1; let dir: [number, number] = center ? [Math.cos(c.def.seed), Math.sin(c.def.seed)] : [sp.x - c.def.x, sp.z - c.def.z];
  // 朝最近的海：在 ±70° 里挑到水最短的方位
  { const a0 = Math.atan2(dir[1], dir[0]); let best = 1e9, ba = a0; for (let i = -6; i <= 6; i++) { const a = a0 + i * 0.2; let r = 14; while (r < c.def.r * 1.8 && c.heightAt(sp.x + Math.cos(a) * r, sp.z + Math.sin(a) * r) > 0) r += 4; const q = r + Math.abs(i) * 3; if (q < best) { best = q; ba = a; } } dir = [Math.cos(ba), Math.sin(ba)]; }
  const org: V3 = [sp.x, y0, sp.z], H = (x: number, z: number) => c.heightAt(sp.x + dir[1] * x + dir[0] * z, sp.z - dir[0] * x + dir[1] * z) - y0; let shore = 10; while (shore < 420 && H(0, shore) + y0 > 0) shore += 2;
  const root = new THREE.Group(); let built!: Built, fx: Fx[] = [], lv = -1, beams: THREE.Object3D[] = [], reach = 40;
  const clear = () => { built?.dispose(); for (const f of fx) { f.object.removeFromParent(); f.dispose(); } fx = []; beams = []; };
  const make = (l: number) => {
    clear(); lv = l; const K = kit(STYLE[home ? 'home' : c.region.id], c.def.seed * 977 + 13, c.q.level === 'low'), ang = orient(K, dir), s: Site = { K, c, H, y0, shore, rg: c.region.id, lv: l, puffs: [], beams: [] };
    DRAW[id]!(s); reach = s.reach ?? 40; const wp = (p: V3): V3 => K.g.world(p); built = build(c, lib, K, org, { ang, cell: s.cell ?? 0.9, dist: s.dist, smokes: s.puffs.map((p) => ({ ...p, p: wp(p.p) })) }); root.add(built.group);
    for (const b of s.beams) { const f = beam({ ...b, p: wp(b.p) }); f.object.position.add(built.group.position); root.add(f.object); fx.push(f); beams.push(f.object); }
  };
  const lvOf = (f: Record<string, number>) => (home ? Math.max(0, Math.min(5, f.home_beacon ?? 0)) : 0); make(lvOf(flags));
  return {
    object: root, colliders: [],
    update(env: EnvState, f: FrameInfo) { lampsOn(env); if (!root.visible) return; built.update(f.t); const on = env.slot === 'night' || env.slot === 'dusk' || env.slot === 'dawn' || env.fog > 0.3; for (const b of beams) b.visible = on; },
    lod(d) { const far = d - c.def.r - reach; if (built.solid) built.solid.castShadow = c.q.shadow > 0 && far < 260; for (const o of built.fine) o.visible = far < 900 || (o as THREE.Mesh).renderOrder === 5; },
    setFlags(fl) { const l = lvOf(fl); if (home && l !== lv) make(l); },
    dispose() { clear(); root.removeFromParent(); lib.release(); },
  };
}
