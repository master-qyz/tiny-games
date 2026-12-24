/**
 * 地形与布局（确定性：同 def+seed 在 sim 与 client 结果完全一致）。
 * 由「世界生成」模块负责实现；此处先给出接口和占位实现。
 */
import type { RealmDef, WorldDef } from './types';
export type Biome = 'grass' | 'forest' | 'sand' | 'rock' | 'snow' | 'path' | 'water' | 'void' | 'lava' | 'swamp' | 'metal' | 'crystal';
/** 固定碰撞体/遗迹构件（轴对齐盒，rot 只允许四分之一圈） */
export interface Solid { x: number; z: number; y0: number; y1: number; hx: number; hz: number; model: string; walk?: boolean; seed?: number; decor?: boolean }
export type PoiKind = 'spawn' | 'gate' | 'boss' | 'altar' | 'npc' | 'chest' | 'lock' | 'extract' | 'container' | 'camp' | 'raider' | 'ruin' | 'rift' | 'guardian';
export interface Poi { kind: PoiKind; x: number; y: number; z: number; r: number; id?: string; data?: Record<string, unknown> }
export interface Terrain {
  size: number; half: number; water: number | null; void: number | null;
  height(x: number, z: number): number;          // 地表高度；虚空处返回 <= void
  slope(x: number, z: number): number;           // 0 平 ~ 1 陡
  biome(x: number, z: number): Biome;
  solids: Solid[];
  pois: Poi[];
  /** 浮岛（绘制岛底/碎石用） */
  isles?: { x: number; z: number; r: number; y: number }[];
  /** 秘境房间（小地图用） */
  rooms?: { x: number; z: number; hx: number; hz: number; y: number; kind: string }[];
  lavaY?: number;                                // 熔岩面高度（仅有熔岩的地形）
}
/** tier 仅秘境使用（影响布局规模） */
export type CreateTerrain = (def: WorldDef | RealmDef, seed: number, tier?: number) => Terrain;
export { createTerrain, stepTerrain } from './worldgen';
