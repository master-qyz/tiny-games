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
/** 一次闪避的体力 */
export const DODGE_COST = 20;
/** 变身（docs/MORPH.md 第 3 节），平衡只动这里：至少几只主位灵兽、秒数、冷却流速、灵力消耗、灵兽 ult.stats 给几成、普攻威力与范围 */
export const MORPH = { beasts: 2, sec: 20, flow: 2.2, cost: 0.7, share: 0.3, power: 1.25, reach: 1.2,
  extend: { basic: 0.35, skill: 1, kill: 2, boss: 5, window: 1, limit: 0.7, max: 60, warn: 3, merge: 1.2 },
};
/** 变身那套动作的时间轴（秒）：coil 蓄力、leap 腾起、open 半空展开、drop 下落、land 触地（开场一击放出，持续时间从这里算）、free 起能走动出招(触地后定住的那一下看得清了)、end 亮相完（无敌到此为止）。
 *  服务器、移动预测、动作、灵甲显现、特效、音效、镜头全从这里取；空中按下跳过蹲低，直接从 leap 接上 */
export const RISE = { coil: 0.13, leap: 0.28, open: 0.46, drop: 0.75, land: 0.85, free: 0.94, end: 1.25 };
/** 真气：普攻命中、幻技命中、连锁命中、受击、触发反应、幻技碰到资源、再加采尽一处、击杀、击杀界主各攒多少；rate=每秒最多攒多少（击杀不受此限），一口气打出的一大片最多记 burst 秒的量。打得勤的约一分半一满，科技与共鸣齐了约七十秒 */
export const QI = { basic: 0.5, skill: 0.5, nested: 0.1, hurt: 0.4, react: 0.8, touch: 0.2, work: 0.8, kill: 3, boss: 25, rate: 1.1, burst: 3 };
export const DEFAULT_PORT = 8787;
/** 图鉴：结契种类达到 n 时的一次性奖励（模拟层发放，图鉴界面展示） */
export const MILESTONES: { n: number; insight: number; jade: number }[] = [{ n: 5, insight: 8, jade: 80 }, { n: 10, insight: 12, jade: 200 }, { n: 18, insight: 20, jade: 500 }, { n: 26, insight: 30, jade: 1000 }, { n: 35, insight: 45, jade: 2000 }, { n: 44, insight: 60, jade: 4000 }, { n: 52, insight: 100, jade: 10000 }];
