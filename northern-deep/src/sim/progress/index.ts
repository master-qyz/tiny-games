// 成长模块入口：createProgress / newSave / 存档读写 / 报酬标尺。
import { compileLoadout, defaultPreset, registry } from '../build';
import { useBuild } from './deps';
useBuild({ registry, compileLoadout, defaultPreset });
export * from './api';
export { newSave, repair, createSaveStore, PRESETS } from './save';
export type { FullSave, LoadReport, SaveStore } from './save';
export { packText, unpackText } from './codec';
export { baseValue, baseXp, chainMul, chapterLv, fishValue, fishXp, holdCost, MAX_LV, perHour, powOfLv, questReward, stars, xpNeed } from './economy';
export { contractNeed } from './board';
export { VOICES } from './boardText';
export { TAKE_MAX as CONTRACT_MAX } from './board';
export { createProgress } from './progress';
export type { ProgressOpt } from './progress';
export { useBuild } from './deps';
