// 构筑模块出口。compileLoadout 纯函数；registry 是全部内容的唯一查询处。
export * from './api';
export { registry, NODES } from './registry';
export { compileLoadout, gearScore, effTier, traitLv, GEAR_W } from './compile';
export { defaultPreset, validatePreset, learnReason, nodeCost, usedPoints, schoolPoints, slotsAt, bondRank, below } from './preset';
export type { Validated } from './preset';
export { samplePreset, sampleBuild, soulsFor, spendPlan, PLANS, gearAt, levelFor, lordsAt } from './samples';
export { explain, statText, modText, modsLine, STAT_INFO } from './stats';
export type { StatInfo, StatLine } from './stats';
export { bondId, BOND_NEED } from '../../data/bonds';
export { songsFor } from '../../data/songs';
