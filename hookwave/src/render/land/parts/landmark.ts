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
/** 放大倍数：地标立在岛腹地，四周是十来米高的树。按离岸七十米、眼高四米能看见一半以上定的，用 .shots/ar/sea.ts 量过 */
const BIG: Record<string, number> = { arch: 2, bandshell: 2.5, bigtree: 1.7, shipwreck: 1.35, crater: 1.5, coil: 1.35, whalebone: 2.2, stiltvillage: 1.35, gondola: 1.2, icespire: 1.5, soundstones: 2.1, waterfall: 1.6, giantlamp: 1.3, bell: 1.6, pools: 1.7, ferriswheel: 1.9, dome: 2.3, cranes: 1.15, lighthouse: 1.4 };
/** 不放大时的占地半径。台地不够宽就少放大一点，免得基座挑出崖边 */
const FOOT: Record<string, number> = { bandshell: 13, soundstones: 14, dome: 15, ferriswheel: 13, coil: 11, bell: 9, lighthouse: 6, giantlamp: 9, pools: 16, icespire: 10, whalebone: 18, bigtree: 7 };
/** 摆放：放大倍数与抬升。抬升让大基座不被上坡埋掉，下坡一侧由基座自己砌下去 */
export function stand(id: string, r: number, H: (x: number, z: number) => number) { let k = Math.min(BIG[id] ?? 1, Math.max(1, r / 85)), up = 0; const f = FOOT[id] ?? 0, low = (q: number) => { let m = 0; for (let i = 0; i < 20; i++) m = Math.min(m, H(Math.sin(i * 0.314) * q, Math.cos(i * 0.314) * q)); return m; }; while (f && k > 1 && low(f * k) < -5 - f * k * 0.2) k = Math.max(1, k - 0.1); for (let i = 0; i < 16; i++) for (const q of [9, 14]) { const h = H(Math.sin(i * 0.3927) * q * k, Math.cos(i * 0.3927) * q * k); if (h > 0 && h < q * k * 0.55) up += h / 32; } return { k, up: id === 'crater' || id === 'waterfall' ? 0 : Math.min(7, up * 1.5) }; }
/** 归岛灯塔外廊的地面（世界高度）与放大倍数：终章有一战站在上面打，人与镜头都按它摆 */
export function lightGallery(at: { x: number; z: number }, r: number, lv: number, heightAt: (x: number, z: number) => number) { const y0 = Math.max(0.4, heightAt(at.x, at.z)), { k, up } = stand('lighthouse', r, (x, z) => heightAt(at.x + x, at.z + z) - y0); return { y: y0 + up + k * (B.towerH(lv) + 0.35), k }; }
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
    clear(); lv = l; const K = kit(STYLE[home ? 'home' : c.region.id], c.def.seed * 977 + 13, c.q.level === 'low'), ang = orient(K, dir), { k, up } = stand(id, c.def.r, H), Hs = (x: number, z: number) => (H(x * k, z * k) - up) / k, s: Site = { K, c, H: Hs, y0: (y0 + up) / k, shore: shore / k, rg: c.region.id, lv: l, puffs: [], beams: [] };
    const at: V3 = [org[0], y0 + up, org[2]]; K.ground = Hs; K.g.scale(k); K.k.scale(k); DRAW[id]!(s); reach = (s.reach ?? 40) * k;
    // 照度按距离平方掉：几何放大多少，灯也要跟多少
    for (const l of K.lights) { l.r *= k; l.k *= k * k; } for (const l of [...K.g.lamps, ...K.k.lamps]) { l.r *= k; l.i *= k * k; l.halo *= k; }
    const wp = (p: V3): V3 => K.g.world(p); built = build(c, lib, K, at, { ang, scale: k, cell: (s.cell ?? 0.9) * k, dist: s.dist && s.dist * k, smokes: s.puffs.map((p) => ({ ...p, p: wp(p.p), s: p.s * k, rise: p.rise && p.rise * k, spread: p.spread && p.spread * k })) }); root.add(built.group);
    for (const b of s.beams) { const f = beam({ ...b, p: wp(b.p), len: b.len * k, r0: b.r0 * k, r1: b.r1 * k }); f.object.position.add(built.group.position); root.add(f.object); fx.push(f); beams.push(f.object); }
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
