// ============================================================
// 金库快搬 — 全部数值与文案表。纯数据 + 纯函数，不依赖 three / DOM。
// ============================================================

/** 搬法。每种战利品对应一种搬法，熟练度按搬法分别累积。 */
export const METHODS = {
  bag:     { name: '扫钞',   verb: '按住 扫进背包', desc: '站到钞票架前按住动作键，连续扫货会越扫越快。' },
  stack:   { name: '叠金',   verb: '按住 叠到怀里', desc: '金条一根根叠在怀里。叠得越高晃得越厉害，急停急转会塌。' },
  toss:    { name: '抛袋',   verb: '扛起钱袋',     desc: '扛上肩走得慢，蓄力抛出去！直接抛进车厢有投篮奖励，还能砸晕保安。' },
  pick:    { name: '开锁',   verb: '撬保管箱',     desc: '指针转进亮区时按下动作键。里面有什么，打开才知道。' },
  glass:   { name: '破柜',   verb: '按住切 / 点按砸', desc: '玻璃柜两种开法：按住慢慢切（安静），快速点按直接砸（很吵，掉时间）。' },
  fragile: { name: '护送',   verb: '搬下名画',     desc: '双手抱着名画，奔跑和磕碰都会掉价。稳住，慢慢走。' },
  push:    { name: '推车',   verb: '推钞票垛',     desc: '用地牛推整垛现金，惯性很大，提前减速。需要【液压地牛】。' },
  winch:   { name: '绞盘',   verb: '挂钩拖走',     desc: '从车尾拉出钢索挂到巨像上，绞盘会沿你走过的路把它拖回来。卡住时去踹一脚。需要【车载绞盘】。' },
};
export const METHOD_ORDER = ['bag', 'stack', 'toss', 'pick', 'glass', 'fragile', 'push', 'winch'];

/** 战利品。value 为一级银行基准价，实际 = value * bank.mult * 各种加成；weight 占用车厢载重(kg)。 */
export const LOOT = {
  cash:     { name: '钞票捆',   method: 'bag',     value: 140,   weight: 1,   slots: 1, color: '#5fae6b' },
  gold:     { name: '金条',     method: 'stack',   value: 900,   weight: 10,  color: '#ffc23d' },
  coin:     { name: '硬币袋',   method: 'toss',    value: 1400,  weight: 12,  color: '#c98b4a' },
  // 保管箱开出来的东西，进背包
  bond:     { name: '无记名债券', method: 'pick',  value: 800,   weight: 1,   slots: 1, color: '#e9d8a6' },
  watch:    { name: '名表',     method: 'pick',    value: 1600,  weight: 1,   slots: 1, color: '#b8c4cc' },
  ledger:   { name: '黑账本',   method: 'pick',    value: 2600,  weight: 1,   slots: 1, color: '#3b3440' },
  diamond:  { name: '裸钻袋',   method: 'pick',    value: 5200,  weight: 1,   slots: 1, color: '#bfefff' },
  // 玻璃柜
  jewel:    { name: '珠宝',     method: 'glass',   value: 3200,  weight: 2,   slots: 2, color: '#ff5d73' },
  painting: { name: '名画',     method: 'fragile', value: 9000,  weight: 8,   color: '#b06a3b' },
  pallet:   { name: '钞票垛',   method: 'push',    value: 14000, weight: 90,  color: '#4f9a5c', needs: 'jack' },
  statue:   { name: '黄金巨像', method: 'winch',   value: 46000, weight: 260, color: '#ffb52e', needs: 'winch' },
  trophy:   { name: '镇馆之宝', method: 'fragile', value: 12000, weight: 6,   color: '#ff4b2b' },
};
/** 保管箱掉落权重 */
export const BOX_DROPS = [['bond', 42], ['watch', 30], ['ledger', 16], ['diamond', 12]];

/** 银行。mult: 价值倍率；time: 安保到达倒计时(秒)；stars: 基础通缉星级；bounty: 悬赏奖金基数(×mult)，约为常见收入的一成；route: 撤离路线 */
export const BANKS = [
  {
    id: 0, key: 'corner', name: '街角信用社', sub: '新手也能搬空的小金库', unlock: 0, mult: 1, time: 80, stars: 1, bounty: 2000,
    loot: ['cash', 'coin', 'gold'], features: [],
    route: { key: 'suburb', name: '老城街区', length: 1500, finale: 'none', time: 'dusk' },
    trophy: { name: '第一枚金币', desc: '信用社开业时裱起来的那枚。', bonus: { value: 0.05 } },
    pal: { wall: '#2f8f86', wall2: '#f4e6c4', floor: '#e8d3a6', floor2: '#d9bf8a', trim: '#f0452c', light: '#ffe9c4', bg: '#1d4f4d' },
  },
  {
    id: 1, key: 'savings', name: '城市储蓄银行', sub: '保管箱开始值钱了', unlock: 30e3, mult: 4.5, time: 85, stars: 1, bounty: 4500,
    loot: ['cash', 'coin', 'gold', 'box'], features: ['camera'],
    route: { key: 'downtown', name: '市中心大道', length: 1800, finale: 'train', time: 'sunset' },
    trophy: { name: '行长的怀表', desc: '停在银行成立的那一刻。', bonus: { time: 5 } },
    pal: { wall: '#176b72', wall2: '#f7ecd0', floor: '#cfd8cf', floor2: '#b6c4bb', trim: '#ffc23d', light: '#fff1d0', bg: '#0f3f45' },
  },
  {
    id: 2, key: 'jewel', name: '珠宝交易行', sub: '玻璃、激光和名画', unlock: 300e3, mult: 24, time: 90, stars: 2, bounty: 6500,
    loot: ['cash', 'gold', 'box', 'jewel', 'painting'], features: ['camera', 'laser'],
    route: { key: 'market', name: '夜市窄巷', length: 1900, finale: 'train', time: 'night' },
    trophy: { name: '人鱼之泪', desc: '据说戴过它的人都破产了。', bonus: { value: 0.08 } },
    pal: { wall: '#8e2f45', wall2: '#f6dcc8', floor: '#e6c7b0', floor2: '#cfa58d', trim: '#ffcf6b', light: '#ffe0cf', bg: '#4a1626' },
  },
  {
    id: 3, key: 'central', name: '中央商业银行', sub: '整垛整垛的现金', unlock: 2.6e6, mult: 135, time: 95, stars: 2, bounty: 14000,
    loot: ['cash', 'coin', 'gold', 'box', 'pallet'], features: ['camera', 'patrol', 'gate'],
    route: { key: 'highway', name: '环城高速', length: 2300, finale: 'bridge', time: 'dawn' },
    trophy: { name: '零号钞版', desc: '印钞厂找了它三十年。', bonus: { value: 0.1 } },
    pal: { wall: '#d98a1f', wall2: '#f3ead6', floor: '#c9c6bb', floor2: '#b3afa2', trim: '#1f6f6b', light: '#fff4dc', bg: '#6b4310' },
  },
  {
    id: 4, key: 'museum', name: '皇家博物馆金库', sub: '巨像、名画与激光迷阵', unlock: 36e6, mult: 760, time: 100, stars: 3, bounty: 28000,
    loot: ['gold', 'box', 'jewel', 'painting', 'statue'], features: ['camera', 'laser', 'patrol'],
    route: { key: 'harbor', name: '港口码头', length: 2400, finale: 'bridge', time: 'rain' },
    trophy: { name: '猫神面具', desc: '眼睛会跟着你走。', bonus: { xp: 0.25 } },
    pal: { wall: '#3d6b4a', wall2: '#efe2c0', floor: '#d8c9a4', floor2: '#bda97f', trim: '#c9472f', light: '#fff0cc', bg: '#1f3b28' },
  },
  {
    id: 5, key: 'reserve', name: '联邦黄金储备库', sub: '传说中的最后一票', unlock: 380e6, mult: 3400, time: 110, stars: 4, bounty: 28000,
    loot: ['cash', 'gold', 'box', 'jewel', 'pallet', 'statue'], features: ['camera', 'laser', 'patrol', 'gate'],
    route: { key: 'canyon', name: '跨海大桥', length: 2800, finale: 'bridge', time: 'sunset' },
    trophy: { name: '世界第一金砖', desc: '重得离谱，闪得离谱。', bonus: { value: 0.25 } },
    pal: { wall: '#e9e2d2', wall2: '#c8372a', floor: '#d6d0c0', floor2: '#a8322a', trim: '#ffc23d', light: '#fff6e0', bg: '#5c1713' },
  },
];

/** 撤离难度：hurt 为各家路线的受伤倍率；比基础多一颗星 +star，每级安保 +sec；repair 为路上修理包回复的耐久比例 */
export const ESCAPE = { hurt: [0.82, 1.4, 1.85, 2.2, 2.5, 3.5], star: 0.1, sec: 0.05, repair: 0.16 };

/** 安保等级：同一家银行反复成功后可继续挑战更高等级，收益与难度同步上升 */
export const SEC = {
  valuePer: 1.32,          // 每级价值倍率
  timePer: -2,             // 每级倒计时变化（最低 55 秒）
  minTime: 55,
  starEvery: 3,            // 每 3 级 +1 星
};

/** 每次出发前随机的"情报"（行动修正） */
export const INTEL = [
  { id: 'none',     name: '风平浪静',     desc: '没有特别情况。', w: 3 },
  { id: 'payday',   name: '发薪日前夜',   desc: '钞票捆价值 +60%', typeMult: { cash: 1.6, pallet: 1.3 }, w: 2 },
  { id: 'goldrush', name: '金价大涨',     desc: '金条与金像价值 +50%', typeMult: { gold: 1.5, statue: 1.5 }, w: 2 },
  { id: 'shift',    name: '保安换岗',     desc: '安保到达时间 +15 秒', time: 15, w: 2 },
  { id: 'blackout', name: '片区停电',     desc: '摄像头与激光失效，但金库里一片漆黑', dark: true, noCams: true, w: 2 },
  { id: 'drill',    name: '警方演习',     desc: '通缉 +1 星，全部收益 +35%', stars: 1, value: 1.35, w: 2 },
  { id: 'rush',     name: '押运车提前到', desc: '倒计时 -15 秒，全部收益 +50%', time: -15, value: 1.5, w: 1 },
  { id: 'collector', name: '收藏家悬赏',  desc: '珠宝、名画、保管箱价值 +50%', typeMult: { jewel: 1.5, painting: 1.5, bond: 1.5, watch: 1.5, ledger: 1.5, diamond: 1.5 }, minBank: 1, w: 2 },
];

/**
 * 悬赏委托（每次行动附带一个可选目标）。n 为各家银行的目标数，0 = 该银行不出。
 * 「车厢装满」的 n 由 State.jobN 按 kg（这家银行一趟合理能搬走的重量）和当前车厢载重折算成百分比
 */
export const JOBS = [
  { id: 'gold',    text: (n) => `运回 ${n} 根金条`,          n: [5, 8, 8, 12, 14, 18], test: (r, n) => (r.count.gold || 0) >= n },
  { id: 'cash',    text: (n) => `运回 ${n} 捆钞票`,          n: [30, 40, 40, 60, 0, 80], test: (r, n) => (r.count.cash || 0) >= n },
  { id: 'ghost',   text: () => '警报拉响前上车撤离',          n: [1, 1, 1, 1, 1, 1], test: (r) => r.overstay <= 0 },
  { id: 'clean',   text: () => '全程不被保安抓到',            n: [1, 1, 1, 1, 1, 1], test: (r) => r.grabs === 0 },
  { id: 'greedy',  text: (n) => `警报后再撑 ${n} 秒`,         n: [12, 15, 15, 20, 20, 25], test: (r, n) => r.overstay >= n },
  { id: 'near',    text: (n) => `撤离时完成 ${n} 次擦车`,     n: [5, 6, 7, 8, 9, 10], test: (r, n) => (r.nearMiss || 0) >= n },
  { id: 'armor',   text: (n) => `车况保持 ${n}% 以上抵达`,    n: [60, 60, 60, 60, 60, 60], test: (r, n) => r.armorLeft * 100 >= n },
  { id: 'full',    text: (n) => `车厢装满 ${n}% 以上`,        kg: [110, 170, 150, 500, 400, 1200], test: (r, n) => r.loadRatio * 100 >= n },
  { id: 'box',     text: (n) => `撬开 ${n} 个保管箱`,         n: [0, 3, 4, 5, 6, 6], test: (r, n) => (r.boxes || 0) >= n },
];

/**
 * 装备 / 车辆改装。cost = base * growth^level。
 * tab: gear(装备) | van(车辆)；group 用于界面分组；bank: 需要先解锁第几家银行才上架
 * use: [按键动作, 触屏按钮名]，界面按输入方式补上「按 Q 使用」或「点「闪光」使用」
 */
export const UPGRADES = [
  // —— 搬运装备
  { id: 'backpack', tab: 'gear', group: '搬运', name: '大容量背包', max: 12, base: 900,  growth: 3.2, bank: 0, eff: (l) => `背包 ${10 + l * 6} 格`, desc: '一趟扫走更多钞票和细软。' },
  { id: 'gloves',   tab: 'gear', group: '搬运', name: '防滑手套',   max: 10, base: 700,  growth: 4.2,  bank: 0, eff: (l) => `拿取速度 +${l * 15}%`, desc: '扫钞、叠金条都更快。' },
  { id: 'exo',      tab: 'gear', group: '搬运', name: '外骨骼护臂', max: 12, base: 1400, growth: 3.3, bank: 0, eff: (l) => `金条最多叠 ${3 + l} 根`, desc: '怀里能叠更高，负重减速更小。' },
  { id: 'harness',  tab: 'gear', group: '搬运', name: '稳定背架',   max: 8,  base: 2400, growth: 4.6,  bank: 0, eff: (l) => `金条晃动 -${Math.round((1 - 0.88 ** l) * 100)}%`, desc: '叠高的金条不再那么容易塌。' },
  { id: 'shoes',    tab: 'gear', group: '搬运', name: '静音跑鞋',   max: 8,  base: 1600, growth: 5.7,  bank: 0, eff: (l) => `移动速度 +${l * 5}%`, desc: '跑得更快，体力消耗更低。' },
  { id: 'foam',     tab: 'gear', group: '搬运', name: '防震画筒',   max: 6,  base: 60e3, growth: 4.4,  bank: 2, eff: (l) => `易碎损耗 -${Math.round((1 - 0.82 ** l) * 100)}%`, desc: '抱着名画也敢快走几步。' },
  // —— 工具
  { id: 'pick',     tab: 'gear', group: '工具', name: '精密开锁器', max: 8,  base: 9e3,  growth: 4.2,  bank: 1, eff: (l) => `开锁亮区 +${l * 12}%${l >= 4 ? '，少撬 1 道' : ''}`, desc: '撬保管箱更容易。' },
  { id: 'cutter',   tab: 'gear', group: '工具', name: '金刚石玻璃刀', max: 6, base: 70e3, growth: 4.3, bank: 2, eff: (l) => `切割 ${(3.6 * 0.84 ** l).toFixed(1)} 秒`, desc: '切开展柜，悄无声息。' },
  { id: 'jack',     tab: 'gear', group: '工具', name: '液压地牛',   max: 5,  base: 700e3, growth: 4.5, bank: 3, eff: (l) => (l ? `可推钞票垛，推速 +${(l - 1) * 18}%` : '解锁搬运钞票垛'), desc: '整垛现金一次推走。' },
  { id: 'winch',    tab: 'gear', group: '工具', name: '车载绞盘',   max: 5,  base: 6e6,  growth: 3.8,  bank: 4, eff: (l) => (l ? `可拖黄金巨像，速度 +${(l - 1) * 25}%` : '解锁拖走黄金巨像'), desc: '几百公斤的金像也能拖回家。' },
  { id: 'drill',    tab: 'gear', group: '工具', name: '热熔钻机',   max: 6,  base: 400e3, growth: 3.5, bank: 3, eff: (l) => `熔开闸门 ${(9 * 0.8 ** l).toFixed(1)} 秒`, desc: '架上就走，自动熔开深库闸门。' },
  // —— 对抗安保
  { id: 'jammer',   tab: 'gear', group: '对抗安保', name: '信号干扰器', max: 10, base: 2000, growth: 4.1, bank: 0, eff: (l) => `安保到达 +${l * 4} 秒`, desc: '拖住安保公司的调度电话。' },
  { id: 'flash',    tab: 'gear', group: '对抗安保', name: '闪光弹',   max: 5,  base: 5000, growth: 8.8,  bank: 0, eff: (l) => `每次携带 ${l} 枚`, desc: '震晕身边的保安。', use: ['tool', '闪光'] },
  { id: 'vest',     tab: 'gear', group: '对抗安保', name: '金蝉外套', max: 4,  base: 8000, growth: 14.0,    bank: 0, eff: (l) => `可挣脱 ${2 + l} 次`, desc: '被抓住时脱掉外套就跑。' },
  // —— 车辆
  { id: 'cargo',    tab: 'van', group: '改装', name: '加长车厢',   max: 14, base: 1500, growth: 2.8,  bank: 0, eff: (l) => `载重 ${Math.round(140 * 1.28 ** l)} kg`, desc: '装得多，才搬得多。' },
  { id: 'engine',   tab: 'van', group: '改装', name: '涡轮引擎',   max: 10, base: 1800, growth: 4.0, bank: 0, eff: (l) => `极速 +${l * 4}%，载重影响更小`, desc: '重车也能甩开警车。' },
  { id: 'armor',    tab: 'van', group: '改装', name: '防弹钢板',   max: 10, base: 1500, growth: 4.1, bank: 0, eff: (l) => `车体耐久 ${100 + l * 22}`, desc: '挨撞掉的货更少。' },
  { id: 'tires',    tab: 'van', group: '改装', name: '防爆胎',     max: 6,  base: 3500, growth: 6.8,  bank: 0, eff: (l) => `操控 +${l * 7}%${l >= 3 ? '，免疫钉刺带' : ''}`, desc: '转向更跟手。' },
  { id: 'nitro',    tab: 'van', group: '改装', name: '氮气加速',   max: 8,  base: 4200, growth: 4.7,  bank: 0, eff: (l) => `氮气罐 ${100 + l * 20}%`, desc: '喷射加速，擦车会回充。', use: ['throw', '氮气'] },
  { id: 'oil',      tab: 'van', group: '改装', name: '漏油装置',   max: 5,  base: 15e3, growth: 6.0,  bank: 1, eff: (l) => `每次携带 ${l} 桶`, desc: '让身后的警车打滑。', use: ['tool', '漏油'] },
];

/** 跑腿小弟一趟背几捆 */
export const runnerCap = (l) => 3 + l;
/** 团队：每人 count 等级制，等级提高速度与单次搬运量 */
export const CREW = [
  { id: 'runner', name: '跑腿小弟', max: 10, base: 6e3,   growth: 3.8, bank: 0, eff: (l) => (l ? `${1 + (l >= 4) + (l >= 8)} 人，每趟 ${runnerCap(l)} 捆` : '自动搬运钞票捆'), desc: '不怕累，就是话多。' },
  { id: 'muscle', name: '大力士',   max: 10, base: 45e3,  growth: 3.3, bank: 1, eff: (l) => (l ? `${1 + (l >= 6)} 人，每趟 ${1 + Math.floor(l / 2)} 根金条或钱袋` : '自动搬运金条和硬币袋'), desc: '以前在健身房当教练。' },
  { id: 'smith',  name: '开锁匠',   max: 8,  base: 180e3, growth: 3.6, bank: 1, eff: (l) => (l ? `${(9 * 0.86 ** l).toFixed(1)} 秒撬开一个保管箱` : '自动撬保管箱'), desc: '耳朵贴上去就知道密码。' },
  { id: 'hacker', name: '黑客',     max: 8,  base: 90e3,  growth: 3.4, bank: 1, eff: (l) => (l ? `安保 +${l * 2} 秒，摄像头失灵 ${Math.min(90, l * 11)}%` : '干扰摄像头，拖延安保'), desc: '只喝冰美式。' },
  { id: 'driver', name: '车神',     max: 8,  base: 400e3, growth: 3.2, bank: 2, eff: (l) => (l ? `撤离受损 -${l * 6}%，氮气回充 +${l * 10}%` : '撤离时在副驾指路'), desc: '驾照吊销过七次。' },
];

/** 天赋（消耗技能点） */
export const TALENTS = [
  { id: 'power',   branch: '搬运', name: '一身蛮力',   max: 5, eff: (l) => `负重减速 -${l * 10}%，背包 +${l * 2} 格` },
  { id: 'combo',   branch: '搬运', name: '手速惊人',   max: 5, eff: (l) => `连扫提速 +${l * 12}%` },
  { id: 'arm',     branch: '搬运', name: '投篮高手',   max: 5, eff: (l) => `抛投距离 +${l * 10}%，投篮奖励 +${l * 10}%${l >= 3 ? '，可扛 2 袋' : ''}` },
  { id: 'apprais', branch: '搬运', name: '火眼金睛',   max: 5, eff: (l) => `所有战利品售价 +${l * 6}%` },
  { id: 'calm',    branch: '潜行', name: '心如止水',   max: 5, eff: (l) => `噪音掉时 -${l * 12}%` },
  { id: 'stall',   branch: '潜行', name: '调虎离山',   max: 5, eff: (l) => `保安速度 -${l * 4}%，增援间隔 +${l * 10}%` },
  { id: 'luck',    branch: '潜行', name: '神偷手感',   max: 5, eff: (l) => `保管箱出好货概率 +${l * 15}%` },
  { id: 'escape',  branch: '潜行', name: '脱身术',     max: 5, eff: (l) => `体力 +${l * 15}%，被抓硬直 -${l * 12}%` },
  { id: 'drift',   branch: '亡命', name: '漂移本能',   max: 5, eff: (l) => `车辆操控 +${l * 6}%` },
  { id: 'near',    branch: '亡命', name: '贴脸超车',   max: 5, eff: (l) => `擦车奖金与氮气 +${l * 20}%` },
  { id: 'outlaw',  branch: '亡命', name: '亡命之徒',   max: 5, eff: (l) => `每颗通缉星收益 +${8 + l * 2}%` },
  { id: 'insure',  branch: '亡命', name: '狡兔三窟',   max: 5, eff: (l) => `行动失败时保住 ${20 + l * 8}% 赃款` },
];
export const BRANCHES = [
  { key: '搬运', desc: '拿得多、拿得快、卖得贵' },
  { key: '潜行', desc: '少惊动人，抓到了也能跑' },
  { key: '亡命', desc: '越危险，赚得越多' },
];

/** 门面生意：被动收入（离线按 offlineRate 计，上限 offlineCap 秒） */
export const BIZ = [
  { id: 'laundry', name: '自助洗衣店', base: 4e3,   inc: 4,     growth: 1.17, bank: 0, desc: '名副其实的洗钱。' },
  { id: 'noodle',  name: '深夜面馆',   base: 45e3,  inc: 40,    growth: 1.17, bank: 1, desc: '老板从不问客人名字。' },
  { id: 'carwash', name: '洗车行',     base: 480e3, inc: 400,   growth: 1.17, bank: 2, desc: '洗掉弹孔另收费。' },
  { id: 'club',    name: '夜总会',     base: 4.5e6, inc: 3600,  growth: 1.17, bank: 3, desc: '账本比舞池还热闹。' },
  { id: 'gallery', name: '地下画廊',   base: 40e6,  inc: 31e3,  growth: 1.17, bank: 4, desc: '每幅都是"高仿"。' },
  { id: 'island',  name: '离岸小岛',   base: 380e6, inc: 280e3, growth: 1.17, bank: 5, desc: '岛上有自己的银行。' },
];
export const IDLE = { offlineRate: 0.4, offlineCap: 4 * 3600 };

/** 传奇（转生）特权，花费传奇点 */
export const PERKS = [
  { id: 'legend',  name: '江湖传说', max: 50, cost: (l) => 1 + Math.floor(l / 5), eff: (l) => `全部收益 +${l * 25}%`, desc: '名字本身就能抬价。' },
  { id: 'seed',    name: '埋下的箱子', max: 5, cost: (l) => 1 + l, eff: (l) => (l ? `开局资金 ${fmtSeed(l)}` : '转生后带着启动资金'), desc: '后院第三棵树下。' },
  { id: 'keep',    name: '老伙计',   max: 3, cost: (l) => 2 + l * 2, eff: (l) => (l ? `保留 ${[0, 30, 60, 100][l]}% 团队等级` : '转生时保留部分团队等级'), desc: '他们只认你。' },
  { id: 'veteran', name: '肌肉记忆', max: 5, cost: (l) => 1 + l, eff: (l) => `经验 +${l * 30}%`, desc: '手比脑子快。' },
  { id: 'clock',   name: '内部线人', max: 5, cost: (l) => 2 + l, eff: (l) => `安保到达 +${l * 4} 秒`, desc: '调度室有自己人。' },
  { id: 'tycoon',  name: '白手套',   max: 10, cost: (l) => 1 + l, eff: (l) => `生意收入 +${l * 50}%`, desc: '一切都合法合规。' },
];
export const seedCash = (l) => [0, 2e4, 2e5, 2e6, 2e7, 2e8][l] || 0;
function fmtSeed(l) { return ['', '$2万', '$20万', '$200万', '$2,000万', '$2亿'][l]; }
export const PRESTIGE = { unlockBank: 5, div: 2e8, pow: 0.42 };
export const prestigeGain = (earned) => Math.floor((Math.max(0, earned) / PRESTIGE.div) ** PRESTIGE.pow);

/** 成就：每个 +1% 全局收益 */
export const ACHIEVEMENTS = [
  { id: 'first',   name: '第一桶金',   desc: '完成第一次行动', test: (d) => d.stat.success >= 1 },
  { id: 'ten',     name: '职业选手',   desc: '成功撤离 10 次', test: (d) => d.stat.success >= 10 },
  { id: 'thirty',  name: '头号通缉犯', desc: '成功撤离 30 次', test: (d) => d.stat.success >= 30 },
  { id: 'cash500', name: '点钞机',     desc: '累计搬走 500 捆钞票', test: (d) => (d.stat.loot.cash || 0) >= 500 },
  { id: 'gold100', name: '点金手',     desc: '累计搬走 100 根金条', test: (d) => (d.stat.loot.gold || 0) >= 100 },
  { id: 'tower',   name: '金塔',       desc: '一次抱起 10 根金条', test: (d) => d.stat.bestStack >= 10 },
  { id: 'hoop',    name: '三分球',     desc: '累计把 15 个钱袋抛进车厢', test: (d) => d.stat.hoops >= 15 },
  { id: 'box25',   name: '开箱达人',   desc: '累计撬开 25 个保管箱', test: (d) => d.stat.boxes >= 25 },
  { id: 'art5',    name: '艺术鉴赏家', desc: '完好无损地运走 5 幅名画', test: (d) => d.stat.perfectArt >= 5 },
  { id: 'clear',   name: '寸草不留',   desc: '单次搬空 95% 的金库', test: (d) => d.stat.bestClear >= 0.95 },
  { id: 'greed',   name: '贪得无厌',   desc: '警报响起后坚持 45 秒再撤离成功', test: (d) => d.stat.bestOver >= 45 },
  { id: 'near50',  name: '毫厘之间',   desc: '累计擦车 50 次', test: (d) => d.stat.nearMiss >= 50 },
  { id: 'jump',    name: '飞跃断桥',   desc: '飞车冲过升起的大桥', test: (d) => d.stat.jumps >= 1 },
  { id: 'train',   name: '与火车赛跑', desc: '抢在火车前冲过道口', test: (d) => d.stat.trains >= 1 },
  { id: 'five',    name: '五星好市民', desc: '在五星通缉下成功撤离', test: (d) => d.stat.bestStars >= 5 },
  { id: 'trophy',  name: '私人博物馆', desc: '集齐全部镇馆之宝', test: (d) => d.trophies.length >= 6 },
  { id: 'bank6',   name: '最后一票',   desc: '攻破联邦黄金储备库', test: (d) => (d.banks[5]?.wins || 0) >= 1 },
  { id: 'reborn',  name: '金盆洗手',   desc: '完成第一次转生', test: (d) => d.prestiges >= 1 },
];

/** 熟练度：第 l 级所需累计次数；每级该搬法价值 +3% */
export const MASTERY = {
  need: { bag: 30, stack: 7, toss: 5, pick: 3, glass: 3, fragile: 2, push: 2, winch: 1 }, // 1 级所需件数
  max: 25,
  valuePer: 0.03,
};
export const masteryNeed = (m, l) => Math.round(MASTERY.need[m] * (l * (l + 1)) / 2 * (1 + l * 0.08));
export const xpNeed = (lv) => Math.round(90 + 55 * (lv - 1) + 6 * (lv - 1) ** 2);
