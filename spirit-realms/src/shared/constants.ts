export const TICK_RATE = 20;                 // 模拟频率 Hz
export const DT = 1 / TICK_RATE;
export const MAX_PLAYERS = 10;
export const VIEW_UNIT = 95;                 // 动态单位同步半径
export const VIEW_STATIC = 170;              // 静态实体同步半径
export const DAY_LEN = 1200;                 // 一昼夜秒数
export const GRID = 2;                       // 建造网格
export const WALL_H = 3;                     // 单层高度
export const REACH = 4.5;                    // 交互距离
export const PLAYER = { radius: 0.4, height: 1.7, walk: 5, sprint: 8.2, jump: 8.6, gravity: 22, glideFall: 1.6, glideSpeed: 9, step: 0.55, swim: 3.2, dodgeDist: 5, dodgeTime: 0.28 };
export const BAG_SIZE = 48;
export const HOT_SIZE = 8;
/** 离地块中心这么近就算站在它上面：浇水、收割连脚下这块一起 */
export const UNDERFOOT = 0.8;
export const REALM_BAG = 24;                 // 秘境灵囊格数
export const REALM_SAFE_BASE = 2;            // 基础保险格
export const MAX_LV = 60;
export const MAX_BEASTS = 200;
export const ULT_MAX = 100;
export const DEFAULT_PORT = 8787;
/** 图鉴：结契种类达到 n 时的一次性奖励（模拟层发放，图鉴界面展示） */
export const MILESTONES: { n: number; insight: number; jade: number }[] = [{ n: 5, insight: 8, jade: 80 }, { n: 10, insight: 12, jade: 200 }, { n: 18, insight: 20, jade: 500 }, { n: 26, insight: 30, jade: 1000 }, { n: 35, insight: 45, jade: 2000 }, { n: 44, insight: 60, jade: 4000 }, { n: 52, insight: 100, jade: 10000 }];
