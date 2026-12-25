// 全部可调数值都在这里
export const TICK = 1 / 30;
export const SNAP_EVERY = 2;      // 每 2 tick 发一次快照（15 Hz）
export const MAX_PLAYERS = 8;

export const DISH_R = 9;          // 蛤总凹盘半径（不可挖）
export const MOUTH_R = 2.4;       // 直接入口半径
export const TONGUE_R = 5.2;      // 舌头够得着的距离
export const SPIT_R = 4.2;        // 开车进这个范围会被吐出来
export const REACH = 6.5;         // 铲斗最远距离
export const G_ITEM = 15;

// 重量级：满蓄力抛射初速、负重行驶速度系数、占用铲斗格数、被车顶动的最大速度
export const WEIGHT = {
  L: { v: 18, slow: 0.05, size: 1, kick: 5, name: '轻' },
  M: { v: 13.5, slow: 0.3, size: 2, kick: 3, name: '中' },
  H: { v: 8.5, slow: 0.85, size: 3, kick: 1.6, name: '重' },
  X: { v: 0, slow: 0, size: 99, kick: 0.5, name: '超重' },
};

// roll: 滚动阻力（越小滚得越远）  bounce: 弹性  r: 半径（米）
export const ITEMS = {
  potato:  { name: '土豆',     tier: 1, value: 18,  w: 'L', r: 0.45, bounce: 0.35, roll: 0.9, kg: 3,    desc: '普普通通，滚来滚去' },
  duck:    { name: '橡皮鸭',   tier: 1, value: 25,  w: 'L', r: 0.5,  bounce: 0.86, roll: 0.8, kg: 1,    floats: true, desc: '弹！嘎！弹！嘎！' },
  radish:  { name: '萝卜精',   tier: 1, value: 45,  w: 'L', r: 0.48, bounce: 0.3,  roll: 1.2, kg: 2,    critter: 'run', desc: '出土就尖叫着逃跑' },
  melon:   { name: '大西瓜',   tier: 1, value: 60,  w: 'M', r: 0.65, bounce: 0.25, roll: 0.5, kg: 9,    fragile: 13, desc: '圆，但是脆' },
  toilet:  { name: '马桶',     tier: 1, value: 110, w: 'H', r: 0.75, bounce: 0.2,  roll: 0.6, kg: 42,   desc: '扔不动，得让它自己滚' },
  slime:   { name: '史莱姆',   tier: 2, value: 90,  w: 'L', r: 0.6,  bounce: 0.75, roll: 1.0, kg: 4,    critter: 'hop', desc: '自己会蹦跶' },
  vase:    { name: '青花瓷',   tier: 2, value: 170, w: 'L', r: 0.55, bounce: 0.2,  roll: 0.7, kg: 3,    fragile: 8, desc: '轻拿轻放！轻！拿！' },
  bomb:    { name: '哑弹',     tier: 2, value: 120, w: 'M', r: 0.6,  bounce: 0.2,  roll: 0.6, kg: 50,   explosive: 11, desc: '真的哑了吗？' },
  tire:    { name: '巨型轮胎', tier: 2, value: 230, w: 'H', r: 0.85, bounce: 0.6,  roll: 0.22, kg: 80,  desc: '给它一个坡，它能滚到天边' },
  skull:   { name: '恐龙头骨', tier: 2, value: 260, w: 'H', r: 0.9,  bounce: 0.25, roll: 0.55, kg: 120, desc: '六千五百万年没刷牙' },
  diamond: { name: '大钻石',   tier: 3, value: 330, w: 'M', r: 0.6,  bounce: 0.35, roll: 0.7, kg: 8,    desc: '闪到眼睛' },
  ufo:     { name: '迷你UFO',  tier: 3, value: 420, w: 'L', r: 0.65, bounce: 0.5,  roll: 0.5, kg: 0.1,  grav: 0.28, floats: true, desc: '不太受重力管教' },
  gtoilet: { name: '金马桶',   tier: 3, value: 560, w: 'H', r: 0.75, bounce: 0.2,  roll: 0.55, kg: 300, desc: '上厕所的最高境界' },
  mammoth: { name: '冰冻猛犸', tier: 3, value: 720, w: 'H', r: 1.0,  bounce: 0.15, roll: 0.02, kg: 900, desc: '没有摩擦力的一坨冰' },
  mole:    { name: '晕地鼠',   tier: 2, value: 150, w: 'M', r: 0.6,  bounce: 0.3,  roll: 0.9, kg: 12,   critter: 'mole', desc: '偷东西的下场' },
  gold:    { name: '大金球',   tier: 9, value: 0,   w: 'X', r: 1.5,  bounce: 0.15, roll: 0.12, kg: 5000, desc: '铲不动，只能给它修路' },
};
export const VEIN_TABLE = {
  1: ['toilet', 'toilet', 'melon', 'melon', 'potato', 'duck', 'radish', 'potato'],
  2: ['tire', 'skull', 'skull', 'tire', 'bomb', 'vase', 'slime', 'melon'],
  3: ['gtoilet', 'mammoth', 'mammoth', 'diamond', 'diamond', 'ufo', 'skull', 'bomb'],
};
export const TIER_NAME = { 1: '土层矿', 2: '黏土矿', 3: '岩层矿' };
export const TIER_DEPTH = { 1: [0.7, 1.9], 2: [3.3, 4.6], 3: [6.2, 7.4] };
export const SHINY_P = 0.04;
export const SHINY_MULT = 3;

// 花式：一个活着的宝贝头顶会飘着 ×N
export const STYLE = {
  roll:   { name: '滚地', per: 0.1, cap: 3 },      // 在滑道上每滚一米
  throw:  { name: '远投', per: 0.1, from: 8, cap: 1.5 },
  ramp:   { name: '飞坡', add: 1, max: 3 },
  relay:  { name: '空中接力', add: 1, max: 3 },
  bonk:   { name: '砸头', add: 0.5, max: 3 },
  clean:  { name: '空心', add: 0.5 },
  sneeze: { name: '鲸喷', add: 0.5 },
  cap: 10,
};
export const FEVER_MULT = 2;

export const UPGRADES = {
  bucket: { name: '大铲斗', icon: 'bucket', cost: [50, 700, 4000], desc: ['挖得更宽，装得更多', '再大一号', '一铲一个游泳池'] },
  drill:  { name: '钻头',   icon: 'drill',  cost: [200, 2200, 7000], desc: ['能挖黏土层', '能挖岩石层', '石头像豆腐'] },
  arm:    { name: '液压臂', icon: 'arm',    cost: [100, 800, 4500], desc: ['抛得更远', '更远', '投石机'] },
  engine: { name: '发动机', icon: 'engine', cost: [100, 800, 4500], desc: ['跑得更快', '更快', '超速罚单'] },
  spring: { name: '弹簧臂', icon: 'spring', cost: [150, 900, 3500], desc: ['跳得更高', '更高', '原地起飞'] },
};
export const UPGRADE_IDS = Object.keys(UPGRADES);
export const STATS = {
  digR:   [1.45, 1.75, 2.1, 2.6],       // 铲斗半径
  slots:  [3, 4, 5, 7],                 // 铲斗格数
  soil:   [10, 14, 20, 30],             // 装土方量
  drill:  [[1, 0.22, 0.03, 0], [1.2, 0.85, 0.12, 0], [1.5, 1.15, 0.65, 0], [2, 1.7, 1.4, 0]],
  arm:    [1, 1.14, 1.27, 1.45],
  speed:  [8.5, 10, 11.8, 14],
  jump:   [9.5, 11.5, 13.5, 16],
};
export const DYNAMITE = { cost: 40, max: 3, fuse: 2.0, r: 4.6, depth: 4.4 };
export const GACHA_COST = 60; // 用个人小费

export const HATS = {
  none:   { name: '不戴' },
  helmet: { name: '安全帽' },
  straw:  { name: '草帽' },
  chef:   { name: '厨师帽' },
  crown:  { name: '皇冠' },
  plunger:{ name: '皮搋子' },
  duck:   { name: '小鸭子' },
  cone:   { name: '路锥' },
  panda:  { name: '熊猫头' },
  wizard: { name: '巫师帽' },
  propeller: { name: '竹蜻蜓' },
  hotpot: { name: '火锅' },
};
export const COLORS = [0xffb800, 0xff5a4e, 0x2fa8ff, 0x3ccf6d, 0xff7ad1, 0x9a6bff, 0xff8a1f, 0x19c9c0];

export const CHAPTERS = [
  null,
  { title: '第一章 · 新手上路', gate: 1000,  goal: '全队累计赚到 ¥{gate}' },
  { title: '第二章 · 地鼠大盗', gate: 8500, goal: '全队累计赚到 ¥{gate}，把地鼠王引出来' },
  { title: '第三章 · 这岛不对劲', gate: 32000, goal: '全队累计赚到 ¥{gate}，查清脚下是什么' },
  { title: '第四章 · 拔钩子', gate: 0, goal: '挖开鱼钩周围的土，一起把它拔出来' },
  { title: '终章 · 飞起来了', gate: 0, goal: '无尽模式：刷新最贵一单' },
];
export const crewScale = (n) => 1 + 0.55 * (Math.max(1, n) - 1);

// 班次节奏（秒）
export const SHIFT = { first: 210, next: 345, inhale: 20, fever: 22, goldAt: 0.42 };
export const CARRY_MAX = 4, CARRY_IMMUNE = 4;

export const CONTRACTS = {
  roll20:  { text: '让一件宝贝滚满 20 米进蛤总嘴里', ch: 1 },
  ramp:    { text: '修个坡道，让宝贝飞起来再进嘴', ch: 1 },
  relay:   { text: '完成一次空中接力（抛给队友接住）', ch: 1 },
  feed:    { text: '把一台挖掘机扔进蛤总嘴里', ch: 1 },
  deep5:   { text: '挖一个 5 米深的坑', ch: 1 },
  hill4:   { text: '堆一座 4 米高的土山', ch: 1 },
  bonk:    { text: '用宝贝砸中一台挖掘机的头', ch: 1 },
  radish:  { text: '活捉一只萝卜精卖掉', ch: 1 },
  bury:    { text: '用一斗土把别的挖掘机埋了', ch: 1 },
  toilet:  { text: '让马桶在空中飞满 1.5 秒', ch: 1 },
  x5:      { text: '打出一单 ×5 倍率', ch: 1 },
  vase:    { text: '卖出一只完好的青花瓷', ch: 2 },
  mole:    { text: '打晕一只偷东西的地鼠', ch: 2 },
  well:    { text: '往许愿井里扔件宝贝赌一把', ch: 2 },
  goldstick:{ text: '让大金球粘着 3 件宝贝进洞', ch: 2 },
  skin:    { text: '挖到底，挠一挠那块粉色的东西', ch: 3 },
};
export const CONTRACT_PAY = [0, 80, 500, 1200, 1200, 2000];
export const CONTRACT_T = 150;                             // 接了不做，过期换下一单
export const UPHILL_NO = new Set(['roll20', 'goldstick']); // 蛤总在山顶时做不了的
export const CHAIN = { gap: 4, add: 0.25, max: 1.5 };      // 连锁：4 秒内接连进嘴
export const CRAVE = { every: 75, t: 60, mult: 2 };        // 蛤总点菜

export const QUICK = ['快来帮忙！', '扔给我！', '让开让开！', '哈哈哈哈哈', '这边有宝贝！', '一起抬！', '谢谢！', '太厉害了！'];

// 位标志
export const F = { DIG: 1, CHARGE: 2, GROUND: 4, FLOAT: 8, TRENCH: 16, HELD: 32, BURIED: 64, FLAT: 128, ROPE: 256, AWAY: 512, CLAW: 1024, GRAB: 2048 };
