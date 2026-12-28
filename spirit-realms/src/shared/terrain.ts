/**
 * 地形与布局（确定性：同 def+seed 在 sim 与 client 结果完全一致）。
 * 由「世界生成」模块负责实现；此处先给出接口和占位实现。
 */
import type { RealmDef, WorldDef } from './types';
export type Biome = 'grass' | 'forest' | 'sand' | 'rock' | 'snow' | 'path' | 'water' | 'void' | 'lava' | 'swamp' | 'metal' | 'crystal';
/** 固定碰撞体/遗迹构件（轴对齐盒，rot 只允许四分之一圈） */
export interface Solid { x: number; z: number; y0: number; y1: number; hx: number; hz: number; model: string; walk?: boolean; seed?: number; decor?: boolean }
export type PoiKind = 'spawn' | 'gate' | 'boss' | 'altar' | 'npc' | 'chest' | 'lock' | 'extract' | 'container' | 'camp' | 'raider' | 'ruin' | 'rift' | 'guardian' | 'way';
export interface Poi { kind: PoiKind; x: number; y: number; z: number; r: number; id?: string; data?: Record<string, unknown> }
/** 一块浮岛的岸线：pts 为 [x,z,y]×n 的闭合折线（间距约 4 米，y=岸边地面；走向 (dx,dz) 时朝外的法线为 (dz,-dx)），x/z/r/y=形心、等积半径、岸线平均高度；hole=岛内的虚空洞 */
export interface Shore { x: number; z: number; r: number; y: number; pts: Float32Array; hole?: boolean }
/** 岸边落下的水（或熔岩）：dir=朝外方向，w=宽，y=水面高度 */
export interface Fall { x: number; z: number; dir: number; w: number; y: number; lava?: boolean }
/** 有名有姓的地貌 */
export interface Site { id: string; name: string; x: number; z: number; r: number; y: number; kind: string }
export interface Terrain {
  size: number; half: number; water: number | null; void: number | null;
  height(x: number, z: number): number;          // 地表高度；虚空处返回 <= void
  slope(x: number, z: number): number;           // 0 平 ~ 1 陡
  biome(x: number, z: number): Biome;
  solids: Solid[];
  pois: Poi[];
  /** 浮岛（绘制岛底/碎石用） */
  isles?: { x: number; z: number; r: number; y: number }[];
  /** 岸线，按面积从大到小：首项即主岛 */
  shores?: Shore[];
  falls?: Fall[];
  /** 外圈地貌名胜（地图标注、撒资源、传送石取名用） */
  sites?: Site[];
  /** 旧图：核心区在扩成浮岛之前的完整地形（仅主世界）。老存档的资源点槽位按它撒布，新图里已改样的地方再行剔除 */
  core?: Terrain;
  /** 秘境房间（小地图用） */
  rooms?: { x: number; z: number; hx: number; hz: number; y: number; kind: string }[];
  lavaY?: number;                                // 熔岩面高度（仅有熔岩的地形）
}
/** tier 仅秘境使用（影响布局规模） */
export type CreateTerrain = (def: WorldDef | RealmDef, seed: number, tier?: number) => Terrain;
export { createTerrain, stepTerrain } from './worldgen';
