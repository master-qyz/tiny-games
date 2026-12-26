// 构筑契约。sim/build 实现 compileLoadout 与内容注册表；progress / ui / expedition 使用。
import type { BaitTag, GearSlot, SchoolId, SpeciesId, Tech, Tier } from '../../core/types';
import type { ActiveSkill, CompanionInst, Loadout, Passive, SongDef, StatMods } from '../fight/api';

export interface GearDef {
  id: string; name: string; slot: GearSlot; tier: Tier; rarity: 1 | 2 | 3 | 4 | 5;
  mods: StatMods; trait?: Passive; desc: string;
  /** 获取方式：商店价 或 配方（材料 id → 数量） */
  price?: number; craft?: Record<string, number>; from?: string; // from：剧情/海主等来源说明
  look?: string; // 船模块据此换竿/轮/弦外观
  /** 器性随有效阶成长：等级 = ceil(有效阶 / 10 × trait.max)。外婆的老弦用 */
  grow?: boolean;
}
export interface BaitDef { id: string; name: string; tags: BaitTag[]; tier: Tier; price?: number; craft?: Record<string, number>; desc: string; mods?: StatMods; reusable?: boolean; /** 吸引倍率按级别 */ size?: [min: Tier, max: Tier] }
/**
 * 谱树节点。每派 36 点：主动 5×3、被动 9×2、心法 1、绝技 2。各行所需本派已投点数 0 / 3 / 6（心法）/ 9（绝技）/ 14。
 * 主动技前两级涨效果，第三级二选一变招：nodes[id] 记 3 为甲、4 为乙，都只花 1 点；变招必须改变用法。
 * 每派第一个被动是它的「替代解」：在 Hooks.move 里给 m.alts 加解法。
 */
export interface SkillNode { id: string; school: SchoolId; kind: 'active' | 'passive' | 'heart' | 'ult'; row: number; col: number; need: number; max: number }
export const SLOT_LV = { actives: [1, 1, 4, 10], hearts: [8, 45], ult: 12, bond: 20, souls: [1, 5, 12, 22, 34, 46], companions: [6, 18, 40] } as const;
export interface SchoolDef { id: SchoolId; name: string; motto: string; desc: string; color: string; ink: string; nodes: SkillNode[]; /** 入门：本派投 1 点即得，不占技能格；≥8、≥16 点各升一级。本派的流派资源由它产生 */ core?: Passive; /** 最怕什么（界面与图鉴提示用） */ fear?: string; /** 得势 / 失势的手法：拆中 like 类招 9 秒内更凶，它出 hate 类招 9 秒内施展不开 */ like?: Tech[]; hate?: Tech[]; /** 两三条走得通的极限路线：名字与关键件 */ routes?: { name: string; text: string; core: string[] }[] }
/** 一套方案（存档里存 5 套） */
export interface Preset {
  name: string;
  gear: Record<GearSlot, string>; bait?: string;
  actives: (string | null)[]; ult: string | null; hearts: (string | null)[];
  souls: (SpeciesId | null)[]; companions: (string | null)[]; // 役鱼 uid
  /** 双修共鸣，只能装 1 个；两派各 ≥8 点可用，各 ≥16 点升二阶 */
  bond: string | null;
  nodes: Record<string, number>; // 已学节点等级（每套方案各自分配谱点）
}
export interface BuildInput {
  preset: Preset; level: number;
  plus: Record<string, number>;               // 装备淬炼等级
  /** 重斫：稀有以上装备的阶可提到更高；有效阶 = max(def.tier, forge[id]) */
  forge?: Record<string, Tier>;
  /** 远航：把装备阶与等级归一 */
  norm?: { gear: number; level: number; /** 归一时仍保留器性（缺省不保留） */ trait?: boolean }; uncapped?: boolean;
  soulRank: (sp: SpeciesId) => 0 | 1 | 2 | 3; // 鱼魄阶
  companions: CompanionInst[];                // 已按 preset 选出的役鱼
  extra?: { def: Passive; lv: number }[];     // 船、归岛、远航灵机
}
export type CompileLoadout = (b: BuildInput) => Loadout;
/** 装备阶 g = 0.5·竿 + 0.2·轮 + 0.2·弦 + 0.1·钩（有效阶）+ 0.05 × 四件平均淬炼等级 */
export interface BuildRegistry { bonds: Map<string, Passive>; songs: Map<string, SongDef>; actives: Map<string, ActiveSkill>; passives: Map<string, Passive>; souls: Map<SpeciesId, Passive>; gear: Map<string, GearDef>; baits: Map<string, BaitDef>; schools: Map<SchoolId, SchoolDef> }
