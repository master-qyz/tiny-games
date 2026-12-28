// 特殊地点的四块数：总的、铁皮老虎、套娃保险柜、印钞机、吊车。单价（倍率）在 eco.js 的 base
export const SPECIAL = {
  every: 3,                    // 每打几单银行给一张特殊地点的卡【案】；最多攒一张【案】
  fat: 1.5, thin: 0.5,         // 肥房、瘦房的件数倍数
  stock: [20, 48],             // 车位从几格到几格，货架从地图件数涨到放满
  talkGap: 6,                  // 两句对讲机至少隔几秒
};
export const TIGER = {
  near: 5.5, far: 7,           // 走近几米停灯、离开几米再跑灯
  feedR: 1.6,                  // 离嘴几米能喂
  bite: 0.5, wait: 0.35, max: 3, // 每口几秒；停手多久开嚼；一顿最多几口【案】
  chew: 3, hold: 3,            // 嚼几秒、鼓腮等几秒【案】
  walk: 2.6,                   // 走开几米算“走开”
  win: 2, big: 6, dim: 2,      // 吐几倍、再嚼或金灯几倍、每顿灭几盏【案】
  mouth: { cash: 8, gold: 2, coin: 1 }, perMouth: 8, // 一口是多少货；一口对应几枚金虎币【案】
  sec: 1, secGold: 5,          // 每次中早到几秒、金灯几秒【案】
  extra: 5,                    // 响铃后最多多来几个保安
  cone: 14, throwR: 7, mouthH: 1.15, mouthR: 0.75, // 抛喂的角度（度）、距离、嘴高、判定半径（米）
  coinCap: 320, coinPick: 1.3, // 地上最多画几枚、几米自动捡
  odds: { gen: 1, nor: 2, tight: 1 }, // 三种夜晚的抽签比重
  lock: 0.25, join: 1.2,       // 鼓起腮头几秒按了不算（免得连点误按）；扔着喂，几秒内再来一口算同一顿
  burp: 1, spit: 1.1, spinAt: 0.55, // 打嗝几秒、吐几秒；开嚼后几秒起灯开始跑
  throwFar: 9, fan: 1.05, reach: [0.5, 2.3], // 戴大手套最远几米；吐币张多大的扇形（弧度，一边）、落多远（米）
  pick: 26, pile: 8, pileCap: 40, // 每秒捡几枚；币太多时几枚并一摞、最多画几摞
};
/** 灯跑一轮，每一格在第几秒（从第一格算 0）：越来越慢，一共 18 格。画面和 tg_spin 的声音共用这一张 */
export const SPIN = (() => { const a = []; let t = 0, d = 0.05; while (t + d <= 2.62) { t += d; a.push(+(t - 0.05).toFixed(3)); d = Math.min(0.42, d * 1.105); } return a; })();
export const DOLL = {
  pay: [1, 2, 3, 5, 9], locks: [1, 2, 3, 4, 5], mouth: 1120, up: 0.5, // 每层几口、几道锁、一口的基价【案】；48 格车时单价多几成
  out: 1.6, in: 1.2, grace: 0.12,  // 呼几秒、吸几秒【案】；两头各宽限几秒
  turn: 0.9, open: 0.6, slip: 1,   // 拧一道几秒、开门几秒、错了几秒不能碰
  err: 3, push: 0.4, pushHold: 0.6, // 错几次醒、整个推走值几成【案】；抛键按住几秒才推
  bedR: 6,                         // 离床几米内的巨响算错一次
  run: 1.35,                       // 冲刺时天亮快几倍
  tick: 0.2, loud: 1,              // 吸气前几秒手柄轻震一下；两次巨响至少隔几秒才再算一次错
  bird: 30, jiggle: 10,            // 剩几秒窗外鸟叫、剩几秒闹钟在床头柜上抖
  pushV: 0.62, jack: 1.3,          // 推着柜子走是空手的几倍（同抱镇店货）；带万能地牛再快多少
  butler: { ask: 1.2, stay: 4 },   // 管家看见你以后先客气几秒才喊；第一次来他在餐厅，几米内跟你点头
  boss: { speed: 0.92, wake: 1.4, slip: 0.8, throwGap: 5, throwR: 6, slow: 0.6, slowT: 1, bare: 1.1, roll: 1.2, stretch: 2, fly: 8.5 }, // 董事长：速度是保安的几倍、坐起几秒、找拖鞋几秒、隔几秒甩一只、几米内甩、打中慢到几成、慢几秒、光脚快几倍、翻身几秒、天亮先伸几秒懒腰、拖鞋飞多快
};
export const PRESS = {
  rolls: 3, roll: 30, change: 4, spin: 1.5, // 几卷纸、一卷几秒、换纸几秒、启动几秒
  base: 0.5, every: 6, cap: 8,              // 起步每秒几捆、几秒快一倍【案】、封顶
  jam: [16, 30], junk: 0.3, limp: 1,        // 第几到几秒卡、卡后值几成【案】、卡后每秒几捆
  lead: { shake: [8, 12], smoke: [5, 8], shrill: [1, 5] }, // 三步预告各提前几秒
  brick: 8, slot: 0.5, bag: 4,              // 一块砖几捆、占几个车位、占几格背包
  belt: { v: 2.6, back: 1.6, me: 1.1 },     // 带速、倒转速度、人在带上多快多慢（米/秒）
  foreman: { at: 6, pull: 1.2, again: 8, down: 6 }, // 工头响铃后几秒来、扳几秒、多久再扳、放倒几秒
  lever: 0.5, show: 24,                     // 你扳道杆按几秒、门口最多画几块
};
export const CRANE = {
  knock: 1.5, knockR: 1.4, steth: 0.8,      // 敲几秒【案】、离箱几米、带听诊器几秒
  lifts: 3, sec: 6,                         // 吊几次【案】、每次早到几秒
  time: { swing: 2.5, hook: 0.8, carry: 4.2, land: 1.5 }, warn: 2, // 各段几秒；落地前几秒闪圈
  thunder: [14, 22], flash: 0.6,            // 几到几秒一次雷、闪光提前几秒
  clues: { first: 3, later: 2 },            // 第一次、以后各几条线索
  slide: 1.2, fall: 0.3, fallT: 1.2, brake: 0.7, // 松手滑几米、保安滑倒的机会和几秒、推车刹车倍率
};
