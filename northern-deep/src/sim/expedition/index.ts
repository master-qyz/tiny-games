// 天涯远航出口。接法见 api.ts 顶部。
export * from './api';
export { Run, ECON, firstSteps, layerName } from './run';
export { expeditionOf, startExpedition, restoreExpedition, settle, closeExpedition, tierOpen, rodsOpen, mySouls, schoolsAllowed, tokenGoods, buyToken, SOUL_GOODS, type TokenGood } from './meta';
export { TIERS, TIER_MAX, heatOf, tierToken, type TierRule } from './tiers';
export { EVENTS, EVENT_MAP, type EventDef, type Choice } from './events';
export { GEAR, activesIn, deckThemes, honeable, levelOf, maxOf, pool, pointsOf, rarityOf, viewCard } from './deck';
export { COLS, ROWS, makeMap } from './map';
export { TUNE } from './foes';
export { autoFight, autoRun, botStart, scoreCard } from './bot';
import type { StartOpt } from './api';
import { Run } from './run';
/** 不经存档直接开一趟，测试与脚本用；游戏里走 startExpedition(progress, …) */
export const createExpedition = (o: StartOpt) => Run.start(o);
