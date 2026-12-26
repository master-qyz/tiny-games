// 陆地内部分工契约：terrain（地形、材质、海床）与 parts（植被、港口、地标、礁石）之间
import type * as THREE from 'three';
import type { EnvState, IslandDef, RegionDef } from '../../core/types';
import type { Rng } from '../../core/rng';
import type { Engine, FrameInfo } from '../engine';
import type { Quality } from '../shared';
import type { HarborView } from '../api';
import type { Own } from '../../world/terrain';
export interface IslandCtx {
  engine: Engine; q: Quality; region: RegionDef; def: IslandDef; rng: Rng;
  /** 世界坐标高度与坡度（0 平 .. 1 竖直） */
  heightAt(x: number, z: number): number; slopeAt(x: number, z: number): number; normalAt(x: number, z: number, out: THREE.Vector3): THREE.Vector3;
  /** 该岛的原始数据：岩体网格（顶缘、悬挑）与浮冰。植被往柱顶栽树、沿壁挂花都从这里取 */ own?: Own;
  /** 地形贴图集（terrain-tex 的 TEX 层次），给瀑布一类要噪声的部件借用 */ mats?: THREE.Texture;
}
export interface Part { object: THREE.Object3D; update?(env: EnvState, f: FrameInfo): void; /** 离相机远时降级，d 为到岛心距离 */ lod?(d: number): void; /** 归岛建设等级 home_* 变化 */ setFlags?(flags: Record<string, number>): void; colliders?: { x: number; z: number; r: number }[]; dispose(): void }
/** 港口台地：地形保证以该点为心、半径 pad 内平整，高度 2.2 m；从台地向外 berthOut 米处水深 ≥4 m */
export interface HarborPad { x: number; z: number; pad: number; y: number; /** 朝海方向 */ dir: [number, number]; berthOut: number }
export function harborPad(d: IslandDef): HarborPad | null {
  if (!d.harbor) return null;
  const s = d.harbor.scale ?? 1, dir: [number, number] = [Math.cos(d.harbor.angle), Math.sin(d.harbor.angle)], pad = 16 + s * 10, k = d.r * 0.8;
  return { x: d.x + dir[0] * k, z: d.z + dir[1] * k, pad, y: 2.2, dir, berthOut: pad + 16 };
}
/** 地标台地：半径 14 m 内平整；高度由地形决定。位置固定在此，双方一致 */
export function landmarkSpot(d: IslandDef): { x: number; z: number } { const a = d.seed * 2.399, k = d.r * (d.landmark === 'lighthouse' ? 0.62 : d.landmark === 'crater' || d.landmark === 'icespire' ? 0 : 0.35); return { x: d.x + Math.cos(a) * k, z: d.z + Math.sin(a) * k }; }
// parts/index.ts 需导出：
export type BuildFlora = (c: IslandCtx) => Part;
export type BuildHarbor = (c: IslandCtx, pad: HarborPad, flags?: Record<string, number>) => Part & { view: HarborView };
export type BuildLandmark = (c: IslandCtx, flags?: Record<string, number>) => Part | null;
export type BuildRocks = (c: IslandCtx) => Part;
