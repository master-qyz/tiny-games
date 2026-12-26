// 搏鱼模块的唯一入口。
import type { FightSetup, FightSimApi } from './api';
import { Sim } from './sim';
export const createFight = (setup: FightSetup): FightSimApi => new Sim(setup);
export { bot, BOT_LEVELS, type BotCfg, type BotOpt } from './bot';
export { makeFish, oneRod, oddsOf, type FishOpt } from './fish';
export { copyView, lerpView, makeView } from './view';
export { noteOf } from './kit';
export { SKILL_BOOK } from './skills';
export { plainLoadout, plainEnv, plainSetup } from './plain';
