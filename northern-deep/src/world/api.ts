// 世界层契约（纯逻辑，禁 three / DOM）
import type { BaitTag, EnvState, FishZone, RegionDef, RegionId, WeatherId, ZoneKind } from '../core/types';
import type { Rng } from '../core/rng';
import type { ChainLink, FishInstance, Stats } from '../sim/fight/api';
import type { ShipDef } from '../data/ids';
/** 高度场：地形、植被、港口、海洋、模拟、小地图共用的唯一来源。world/terrain.ts: buildField(region, flags) */
export interface HeightField {
  region: RegionId; n: number; x0: number; z0: number; size: number;
  h: Float32Array; /** 到岸线有符号距离，海为正 */ sdf: Float32Array;
  heightAt(x: number, z: number): number;
  /** 正的水深，陆上为 0 */ depthAt(x: number, z: number): number;
}
/** 一天 = 24 分钟真实时间 */
export interface EnvSim { readonly s: EnvState; /** 累计游戏日 */ day: number; tick(dt: number): void; force(p: Partial<EnvState> | null): void; setTime(h: number): void; setWeather(w: WeatherId, sec?: number): void }
export interface SailInput { throttle: number; steer: number; anchor?: boolean }
export interface SailState { x: number; z: number; yaw: number; speed: number; throttle: number; steer: number; sail: number; drift: number; aground: number }
export interface SailSim { readonly s: SailState; tick(dt: number, i: SailInput, w: { depthAt(x: number, z: number): number; collide(x: number, z: number, r: number): { x: number; z: number } | null; env: EnvState; radius: number }): void; place(x: number, z: number, yaw: number): void; setShip(d: ShipDef, mods?: Record<string, number>): void }
/** 船随浪起伏：取首尾左右四点，阻尼到 st。搏鱼与航行共用 */
export interface RideState { y: number; pitch: number; roll: number; vy: number; vp: number; vr: number }
export type RideWaves = (h: (x: number, z: number) => number, x: number, z: number, yaw: number, len: number, beam: number, dt: number, st: RideState) => void;
export interface BiteQuery { region: RegionDef; x: number; z: number; zone: FishZone | null; kind: ZoneKind; floor: number; /** 下钩深度 */ depth: number; bait: { id: string; tags: BaitTag[] } | null; env: EnvState; stats: Stats; flags: Record<string, number>; rng: Rng; /** 渔汛、委托等临时加权 */ boost?: Record<string, number>; seen?: (sp: string) => number }
/** ecology.ts */
export interface Ecology {
  /** 该处该时会咬钩的鱼与相对权重（界面「水情」与机器人都用） */
  table(q: BiteQuery): { sp: string; w: number }[];
  roll(q: BiteQuery): { fish: FishInstance; wait: number } | null;
  predators(chain: ChainLink[], q: BiteQuery, gear: number): FishInstance[];
}
/** 海上活物与奇遇（life.ts） */
export type LifeKind = 'birds' | 'school' | 'shadow' | 'jumper' | 'dolphins' | 'whale' | 'bottle' | 'crate' | 'mirage' | 'ghostship' | 'meteor' | 'waterspout' | 'redtide' | 'turtle' | 'glowbloom';
export interface LifeEnt { id: number; kind: LifeKind; x: number; z: number; r: number; t: number; dur: number; sp?: string; n?: number; heading?: number; speed?: number; data?: Record<string, number> }
export interface LifeSim { readonly ents: LifeEnt[]; tick(dt: number, boat: { x: number; z: number; speed: number }, env: EnvState): void; take(id: number): LifeEnt | null; /** 该处的鱼汛加成 */ boostAt(x: number, z: number): Record<string, number> }
