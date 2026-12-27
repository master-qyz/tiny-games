// 港口总装：按海域画图纸、烘焙、挂灯、换算世界坐标；归岛随 home_* 等级重建。
import * as THREE from 'three';
import type { EnvState } from '../../../core/types';
import type { FrameInfo } from '../../engine';
import type { HarborView } from '../../api';
import type { HarborPad, IslandCtx, Part } from '../api';
import { getArch, LAMP, lampsOn } from './arch';
import type { V3 } from './geo';
import { kit } from './kit-house';
import { build, orient, type Built } from './kit-build';
import { STYLE } from './kit-style';
import { PIER_X, town, type Plan } from './harbor-town';
import { homeTown } from './home-town';
import { folkOf } from './harbor-folk';
import { crowd, type Crowd } from './npc-crowd';

export type HarborPart = Part & { view: HarborView; /** 归岛建设等级变化后重建（仅归岛有反应） */ setFlags(flags: Record<string, number>): void };
export function buildHarbor(c: IslandCtx, pad: HarborPad, flags: Record<string, number> = {}): HarborPart {
  const home = c.def.kind === 'home';
  const lib = getArch(c.engine, c.region.id), s2 = (c.def.harbor?.scale ?? 1) > 1, org: V3 = [pad.x, pad.y, pad.z], root = new THREE.Group(), id = c.def.id, low = c.q.level === 'low'; let built!: Built, plan!: Plan, key = '', folk: Crowd | null = null;
  const level = (f: Record<string, number>) => JSON.stringify(Object.entries(f).filter(([k]) => k.startsWith('home_')).sort());
  const make = (f: Record<string, number>) => {
    built?.dispose(); folk?.dispose(); const K = kit(STYLE[home ? 'home' : c.region.id], c.def.seed * 131 + 7, low), ang = orient(K, pad.dir); plan = home ? homeTown(K, f) : town(K, c, pad.pad); built = build(c, lib, K, org, { ang, cell: s2 ? 0.62 : 0.52 }); root.add(built.group);
    const fs = folkOf(K, plan, pad.pad, c.def.seed, Math.round((home ? 14 : s2 ? 12 : 7) * (low ? 0.4 : 1)), low ? 1 : home ? 3 : s2 ? 2 : 1, ang); folk = crowd(fs, c.def.seed, c.region.id === 'aurora' || c.region.id === 'hush', c.q.shadow > 0); if (folk) { folk.object.position.set(...org); folk.object.rotation.y = ang; root.add(folk.object); }
  };
  make(flags); key = level(flags);
  // 局部 → 世界
  const [dx, dz] = pad.dir, W = (x: number, y: number, z: number): [number, number, number] => [pad.x + dz * x + dx * z, pad.y + y, pad.z - dx * x + dz * z], yawOf = (fx: number, fz: number) => { const a = dz * fx + dx * fz, b = -dx * fx + dz * fz; return Math.atan2(-a, -b); };
  let bz = plan.berth[2]; for (let i = 0; i < 12; i++) { const p = W(plan.berth[0], 0, bz); if (c.heightAt(p[0], p[2]) < -2.6) break; bz += 1.5; }
  const b = W(plan.berth[0], 0, bz), view: HarborView = { id, name: c.def.harbor?.name ?? c.def.name, berth: { x: b[0], z: b[2], yaw: yawOf(0, 1) }, cam: { pos: W(...plan.cam), look: W(...plan.look) }, spots: plan.spots.map(([x, z, fx, fz, y]) => { const p = W(x, (y ?? 0) + 0.06, z); return { x: p[0], y: p[1], z: p[2], yaw: yawOf(fx, fz) }; }) };
  const cols = [0, 5, 9].map((k) => { const p = W(PIER_X, 0, pad.pad + 10 + k); return { x: p[0], z: p[2], r: 1.7 }; }); for (const [x, z, r] of plan.cols ?? []) { const p = W(x, 0, z); cols.push({ x: p[0], z: p[2], r }); }
  return {
    object: root, view, colliders: cols,
    update(env: EnvState, f: FrameInfo) { lampsOn(env); if (!root.visible) return; built.update(f.t);
      // 外面给的是到岛心的距离，大岛的港口离岛心能有两三百米：细件与人按到码头的距离算
      const q = f.camera.position, d = Math.hypot(q.x - org[0], q.y - org[1], q.z - org[2]); if (folk) { folk.object.visible = d < (low ? 120 : 210); /* 夜里月影看不出来，省一遍 */ folk.object.castShadow = c.q.shadow > 0 && d < 140 && LAMP.value < 0.9; } for (const o of built.fine) o.visible = d < 1100 || (o as THREE.Mesh).renderOrder === 5; if (built.solid) built.solid.castShadow = c.q.shadow > 0 && d < 380; },
    lod(d) { root.visible = d < 2600; },
    setFlags(f) { const k = level(f); if (home && k !== key) { key = k; make(f); } },
    dispose() { root.removeFromParent(); built.dispose(); folk?.dispose(); lib.release(); },
  };
}
