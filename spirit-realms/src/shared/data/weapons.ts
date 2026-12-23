import type { CastAnim, SkillOp, WeaponType, WorldFx } from '../types';
/** 兵器类型 -> 普攻连段。element 由灵兽决定；payload.world 决定普攻采集能力 */
export interface WeaponDef { type: WeaponType; name: string; desc: string; combo: { ops: SkillOp[]; dur: number; anim: CastAnim }[]; world: WorldFx }
export const WEAPONS: Record<WeaponType, WeaponDef> = {} as Record<WeaponType, WeaponDef>;
