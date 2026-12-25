// 任务与对白的数据形状。任务引擎在 sim/progress，内容在 data/quests/*
import type { MatId, RegionId, SpeciesId, Tech } from '../../core/types';
export type NpcId = string;
export interface NpcDef { id: NpcId; name: string; title: string; home: { region: RegionId; harbor: string }; /** 头像与立绘的参数化描述，由界面用 SVG 画 */ face: { skin?: string; hat?: string; hair?: string; hairColor?: string; cloth: string; age?: 'child' | 'young' | 'mid' | 'old'; extra?: string[]; cat?: boolean }; color: string; idle: string[] }
export type Goal =
  | { g: 'catch'; sp?: SpeciesId; clan?: string; region?: RegionId; tierMin?: number; n: number; sizeMin?: number; qualityMin?: number; mood?: string }
  | { g: 'chain'; n: number; times?: number; end?: SpeciesId } | { g: 'tech'; tech: Tech; n: number; perfect?: boolean }
  | { g: 'go'; region: RegionId; zone?: string; harbor?: string; r?: number } | { g: 'talk'; npc: NpcId } | { g: 'find'; id: string; n?: number }
  | { g: 'have'; item?: string; mat?: MatId; n: number; take?: boolean } | { g: 'coin'; n: number } | { g: 'level'; n: number }
  | { g: 'build'; id: string; lv: number } | { g: 'ship'; id: string } | { g: 'learn'; n: number } | { g: 'soul'; n: number } | { g: 'sell'; n: number }
  | { g: 'dex'; region?: RegionId; n: number } | { g: 'giant'; sp: SpeciesId } | { g: 'expedition'; tier: number } | { g: 'flag'; id: string; v?: number };
export interface Line { who?: NpcId | 'you'; text: string; mood?: 'calm' | 'happy' | 'sad' | 'angry' | 'sly' | 'awe'; choices?: { text: string; to?: number; flag?: string }[] }
export interface QuestDef {
  id: string; name: string; kind: 'main' | 'side'; chapter: number; giver?: NpcId; region: RegionId;
  need?: { done?: string[]; level?: number; flags?: string[] };
  /** 接取时、完成时对白；每步可有自己的提示与对白 */
  intro?: Line[]; outro?: Line[];
  steps: { text: string; goal: Goal; at?: { region: RegionId; zone?: string; harbor?: string }; lines?: Line[] }[];
  reward: { coin?: number; xp?: number; pearl?: number; items?: Record<string, number>; mats?: Partial<Record<MatId, number>>; flags?: string[]; unlock?: RegionId; ship?: string; soul?: SpeciesId };
  /** 主线自动接取 */
  auto?: boolean;
}
export interface Bottle { id: string; region: RegionId; title: string; text: string }
