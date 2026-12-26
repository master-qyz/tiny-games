// 归岛十座建筑。每级都要让人觉得「盖得值」：fx 是玩法开关与数值（取已建最高级里写了该键的那一级），mods 直接并入构筑面板。
import type { MatId } from '../core/types';
import type { StatMods } from '../sim/fight/api';
export const HOME_IDS = ['yushi', 'qinfang', 'chuanwu', 'guanhai', 'yutang', 'shaichang', 'dengta', 'chatan', 'tingchao', 'dukou'] as const;
export type HomeId = (typeof HOME_IDS)[number];
/** fx 键一览。标「游」的由游戏层或别的模块读取，其余由成长模块自己兑现 */
export const HOME_FX = {
  sell: '卖鱼加价（0.05 = 5%）', hot: '行情热门族类的加价', auction: '品相 95 以上的鱼再加价',
  shopSlots: '货架今日特供格数', baitTier: '归岛鱼市常备的饵的最高级别', matShop: '材料柜台：1 木铁丝，2 本海精魄，3 外海精魄',
  temperCap: '淬炼上限', craftOff: '打造、淬炼、重斫折扣', forge: '重斫能提到的阶数上限（相对装备原阶）',
  modCap: '船改装等级上限', shipOff: '船与改装折扣', hold: '额外舱位',
  firstXp: '首见与精通升阶的经验加成', xp: '全部经验加成', seeHint: '【游】图鉴里显示未见鱼种的出没时地', souls3: '金鳞之外，30 尾升三阶改为 24 尾',
  pondCap: '鱼塘容量', pondLv: '役鱼等级上限', pondGrow: '役鱼成长速度倍率', roe: '鱼塘每小时出鳞',
  dryCoin: '晒场每小时铜钱（按等级折算的分钟数）', dryMat: '晒场每小时木铁丝', dryBait: '晒场每小时鲜饵', capHours: '离线积攒上限小时', offRate: '离线产出效率',
  nightSight: '【游】夜里鱼影与钓点的可见距离（米）', beacon: '【游】随时返港：1 回本海大港，2 回归岛，3 任意到过的港', secretHour: '【游】秘境时段前后各放宽小时数', omen: '【游】每日可问一次天，改天气',
  board: '委托板格数', boardFree: '每日免费换委托次数', boardPay: '委托报酬加成', tea: '茶单解锁数',
  respecSea: '出海时也能洗点换谱', famMul: '手法熟悉速度倍率', keepJin: '【游】连竿保留的劲（基准 0.5）', resume: '【游】从检查点再战的弦韧（基准 0.85）', replay: '【游】梦钓：重温已放归的海主与天物',
  exp: '开天涯远航', expReroll: '【游】远航每局可重掷灵机次数', expBoon: '【游】远航开局自带灵机数', expToken: '【游】天涯令加成', expSchools: '【游】远航可带流派数',
} as const;
export type HomeFx = keyof typeof HOME_FX;
export interface HomeLevel { lv: number; cost: { coin: number; mats?: Partial<Record<MatId, number>>; pearl?: number }; desc: string; fx?: Partial<Record<HomeFx, number>>; mods?: StatMods }
export interface HomeDef { id: HomeId; name: string; keeper: string; ch: string; blurb: string; levels: HomeLevel[] }
const L = (lv: number, coin: number, mats: Partial<Record<MatId, number>>, desc: string, fx?: HomeLevel['fx'], mods?: StatMods, pearl?: number): HomeLevel => ({ lv, cost: { coin, mats, pearl }, desc, fx, mods });

export const HOME: HomeDef[] = [
  { id: 'yushi', name: '鱼市', keeper: 'pangju', ch: '市', blurb: '胖橘的铺子。招牌上写着「童叟无欺」，「欺」字被猫爪挠掉了一半。', levels: [
    L(2, 200, { wood: 6 }, '摆出第二张案板：卖鱼多得 3%，每日多一样特供。', { sell: 0.03, shopSlots: 3, baitTier: 3, matShop: 1 }),
    L(10, 2200, { wood: 14, 'core:qingluo': 4 }, '挂上行情牌：当日热门的鱼多卖三成五，特供四样。', { sell: 0.05, hot: 0.35, shopSlots: 4, baitTier: 5 }),
    L(19, 9500, { wood: 24, iron: 10, 'core:chijiao': 5 }, '开材料柜：本海精魄可以拿钱换。胖橘说这叫「来料加工」。', { sell: 0.07, matShop: 2, baitTier: 6, shopSlots: 5 }),
    L(32, 38000, { wood: 40, silk: 18, 'core:leize': 6 }, '设拍卖槌：品相 95 以上的鱼多卖两成半。', { sell: 0.09, auction: 0.25, baitTier: 8, shopSlots: 6 }, undefined, 2),
    L(46, 130000, { wood: 60, silk: 40, 'core:shuangmen': 8 }, '货通八海：任何一片海的精魄都能订到，每日特供七样。胖橘换了一个更大的垫子。', { sell: 0.12, matShop: 3, baitTier: 10, shopSlots: 7, hot: 0.5 }, undefined, 4),
  ] },
  { id: 'qinfang', name: '斫琴坊', keeper: 'axian', ch: '斫', blurb: '阿弦的作坊。墙上挂满没上弦的琴，风一过就叹气。', levels: [
    L(3, 260, { wood: 8, iron: 4 }, '支起淬火炉：装备可淬炼到 +4。', { temperCap: 4 }),
    L(12, 2600, { wood: 16, iron: 12, 'core:qianyu': 4 }, '请来磨石：淬炼到 +6，稀有以上的装备可重斫，比原阶高两阶。', { temperCap: 6, forge: 2 }),
    L(22, 11000, { wood: 26, iron: 24, 'core:chijiao': 6 }, '开出风箱：重斫可高四阶，坊内一切花费九折。', { temperCap: 7, forge: 4, craftOff: 0.1 }),
    L(34, 42000, { iron: 48, silk: 20, 'core:leize': 7 }, '埋下地火：淬炼到 +9，重斫可高六阶。', { temperCap: 9, forge: 6, craftOff: 0.15 }, undefined, 2),
    L(48, 140000, { iron: 80, silk: 44, 'core:shuangmen': 9 }, '挂上那张没刻名字的琴：淬炼到 +10，重斫再无上限，八折。', { temperCap: 10, forge: 9, craftOff: 0.2 }, undefined, 4),
  ] },
  { id: 'chuanwu', name: '船坞', keeper: 'ludajiao', ch: '坞', blurb: '鲁大脚的地盘。他给每块木板都起了名字，拆的时候要道歉。', levels: [
    L(4, 320, { wood: 14, iron: 4 }, '搭好滑道：船的四类改装都能做到一级。', { modCap: 1 }),
    L(11, 2800, { wood: 28, iron: 12, 'core:qianyu': 4 }, '立起吊架：改装到二级，每艘船多两格舱。', { modCap: 2, hold: 2 }),
    L(21, 12000, { wood: 44, iron: 26, 'core:chijiao': 6 }, '铺上铁轨：改装到三级，买船与改装九折。', { modCap: 3, hold: 4, shipOff: 0.1 }),
    L(33, 45000, { wood: 70, iron: 50, 'core:leize': 7 }, '加了雨棚：改装到四级，再多四格舱。鲁大脚终于不用一边淋雨一边骂天。', { modCap: 4, hold: 8 }, undefined, 2),
    L(47, 150000, { wood: 110, iron: 80, silk: 30, 'core:shuangmen': 9 }, '下水那天全岛都来了：改装到五级，八五折。', { modCap: 5, hold: 12, shipOff: 0.15 }, { tow: { mul: 1.1 } }, 4),
  ] },
  { id: 'guanhai', name: '观海阁', keeper: 'zhuang', ch: '观', blurb: '庄先生在此著书。书名《海里没有的东西》，已写到第九卷。', levels: [
    L(3, 240, { wood: 10 }, '摆上鱼骨架：首次见到的鱼，经验多两成五。', { firstXp: 0.25 }),
    L(11, 2400, { wood: 18, silk: 6, 'core:qianyu': 4 }, '挂起海图：图鉴会注明没见过的鱼在何时何地出没。', { firstXp: 0.4, seeHint: 1 }),
    L(20, 10000, { wood: 28, silk: 14, 'core:chijiao': 5 }, '立一面纪录墙：巨物率多一成五，全部经验多 4%。', { firstXp: 0.6, xp: 0.04 }, { big: { mul: 1.15 } }),
    L(33, 40000, { wood: 44, silk: 28, 'core:liuli': 6 }, '添了一扇看得见星星的窗：金鳞率多两成五，经验多 7%。', { firstXp: 0.8, xp: 0.07 }, { big: { mul: 1.15 }, gold: { mul: 1.25 } }, 3),
    L(47, 135000, { wood: 60, silk: 50, 'core:shuangmen': 8 }, '书写完了，只缺最后一页：精通到顶只需 24 尾，经验多 10%。', { firstXp: 1, xp: 0.1, souls3: 24 }, { big: { mul: 1.3 }, gold: { mul: 1.4 } }, 5),
  ] },
  { id: 'yutang', name: '鱼塘', keeper: 'xiaoluo', ch: '塘', blurb: '小螺每天给每条鱼点名，从来没人答到。', levels: [
    L(5, 300, { wood: 10, silk: 2 }, '挖好一方浅塘：养三条鱼，役鱼能长到六级。', { pondCap: 3, pondLv: 6, pondGrow: 1 }),
    L(12, 2500, { wood: 20, silk: 8, 'core:qianyu': 4 }, '引来活水：养五条，长到十级，池底每小时积几片鳞。', { pondCap: 5, pondLv: 10, pondGrow: 1.3, roe: 1 }),
    L(22, 10500, { wood: 32, silk: 16, 'core:chijiao': 5 }, '搭了廊桥：养八条，长到十四级。随行的鱼出手重一成。', { pondCap: 8, pondLv: 14, pondGrow: 1.6, roe: 2 }, { companion: { mul: 1.1 } }),
    L(34, 41000, { wood: 50, silk: 30, 'core:liuli': 6 }, '种下睡莲：养十一条，长到十七级，鳞出得更勤。', { pondCap: 11, pondLv: 17, pondGrow: 2, roe: 3 }, { companion: { mul: 1.15 } }, 2),
    L(48, 138000, { wood: 70, silk: 55, 'core:shuangmen': 8 }, '池水开始自己涨落，像在呼吸：养十四条，长到二十级，随行加成两成五。', { pondCap: 14, pondLv: 20, pondGrow: 2.6, roe: 5 }, { companion: { mul: 1.25 } }, 4),
  ] },
  { id: 'shaichang', name: '晒场', keeper: 'pangju', ch: '晒', blurb: '竹竿、麻绳、好太阳，以及一只看守鱼干的猫。它监守自盗。', levels: [
    L(4, 220, { wood: 12 }, '支起竹竿：不在的时候，鱼干也在替你挣钱。最多攒 6 小时。', { dryCoin: 2, dryBait: 1, capHours: 6, offRate: 0.5 }),
    L(13, 2300, { wood: 24, 'core:qianyu': 3 }, '多占一片沙：晒得更多，附带木料铁料，攒 10 小时。', { dryCoin: 3, dryBait: 1.5, dryMat: 1, capHours: 10, offRate: 0.6 }),
    L(24, 9800, { wood: 38, silk: 10, 'core:chenzhou': 5 }, '学会看云：攒 14 小时，离线也有七成产出。', { dryCoin: 4, dryBait: 2, dryMat: 2, capHours: 14, offRate: 0.7 }),
    L(35, 39000, { wood: 60, silk: 22, 'core:liuli': 6 }, '夜里点篝火接着烘：攒 20 小时，离线八成五。', { dryCoin: 5, dryBait: 3, dryMat: 3, capHours: 20, offRate: 0.85 }),
    L(49, 128000, { wood: 90, silk: 40, 'core:shuangmen': 8 }, '晒场大到能在上面放风筝：离线不打折，攒 30 小时。猫胖了一圈。', { dryCoin: 7, dryBait: 4, dryMat: 5, capHours: 30, offRate: 1 }, undefined, 3),
  ] },
  { id: 'dengta', name: '灯塔', keeper: 'shendeng', ch: '灯', blurb: '沈灯守着它。他每天量一次日影，量完就叹气，叹完就擦灯。', levels: [
    L(5, 280, { iron: 6, wood: 8 }, '擦亮透镜：夜航看得更远，随时能循着灯光返回本海大港。', { nightSight: 260, beacon: 1 }),
    L(13, 2500, { iron: 16, 'core:qianyu': 4 }, '换了灯芯：无论在哪片海，都能直接回归岛。', { nightSight: 380, beacon: 2 }),
    L(23, 10500, { iron: 30, silk: 10, 'core:chenzhou': 5 }, '灯语簿：到过的港口随意往来，秘境时段前后各宽半小时。', { nightSight: 520, beacon: 3, secretHour: 0.5 }),
    L(35, 40000, { iron: 55, silk: 24, 'core:liuli': 6 }, '观天仪：每天可以问一次天，请它换个天气。', { nightSight: 700, secretHour: 1, omen: 1 }, { bite: { mul: 1.08 } }, 3),
    L(49, 132000, { iron: 90, silk: 40, 'core:beiming': 6 }, '灯光扫过的地方，海里有东西跟着眨眼：秘境时段宽一个半小时，鱼来得更快。', { nightSight: 1000, secretHour: 1.5 }, { bite: { mul: 1.15 }, luck: { mul: 1.15 } }, 4),
  ] },
  { id: 'chatan', name: '茶摊', keeper: 'hanjiang', ch: '茶', blurb: '三张桌子，一把破伞。消息比茶浓。寒江常坐最里面那张，从不付钱。', levels: [
    L(3, 180, { wood: 8 }, '烧上第一壶水：委托板多一格，出海前可喝一盏茶。', { board: 4, boardFree: 1, tea: 2 }),
    L(10, 2100, { wood: 16, silk: 4, 'core:qingluo': 4 }, '添了条长凳：委托五格，茶单四样，报酬多 8%。', { board: 5, boardFree: 1, tea: 4, boardPay: 0.08 }),
    L(20, 9000, { wood: 28, silk: 12, 'core:chijiao': 5 }, '说书先生来了：委托六格，每日可免费换两回。', { board: 6, boardFree: 2, tea: 5, boardPay: 0.12 }),
    L(32, 36000, { wood: 42, silk: 24, 'core:leize': 6 }, '各海的船都在此歇脚：委托七格，报酬多 18%。', { board: 7, boardFree: 3, tea: 7, boardPay: 0.18 }, undefined, 2),
    L(46, 125000, { wood: 60, silk: 44, 'core:shuangmen': 7 }, '寒江付了一次茶钱，全岛议论了三天：委托八格，报酬多两成半，茶单全开。', { board: 8, boardFree: 4, tea: 8, boardPay: 0.25 }, undefined, 3),
  ] },
  { id: 'tingchao', name: '听潮台', keeper: 'axian', ch: '听', blurb: '崖边一块平石。坐久了，能分清哪一声是浪，哪一声不是。', levels: [
    L(6, 300, { wood: 6, iron: 6, silk: 2 }, '铺一张席：出海时也能洗点换谱。', { respecSea: 1 }),
    L(14, 2600, { iron: 12, silk: 8, 'core:qianyu': 4 }, '听惯了浪：手法熟得快一半，开口就知道该怎么动。', { famMul: 1.5 }, { window: { mul: 1.03 } }),
    L(24, 11000, { iron: 22, silk: 18, 'core:chenzhou': 5 }, '听出了潮：连竿保留七成的劲；败给海主后再战，弦韧九成。', { keepJin: 0.7, resume: 0.9 }, { window: { mul: 1.03 }, jinGain: { mul: 1.05 } }),
    L(36, 42000, { iron: 40, silk: 34, 'core:liuli': 6 }, '梦里也能听：闭眼可以重温放归过的海主与天物。', { famMul: 2, replay: 1 }, { window: { mul: 1.05 }, jinGain: { mul: 1.08 } }, 3),
    L(50, 140000, { iron: 60, silk: 60, 'core:beiming': 7 }, '听见脚底下的心跳：判定更宽，劲来得更快，再战时弦韧全满。', { keepJin: 1, resume: 1, famMul: 3 }, { window: { mul: 1.08 }, jinGain: { mul: 1.12 } }, 5),
  ] },
  { id: 'dukou', name: '渡口', keeper: 'zhuang', ch: '渡', blurb: '一块旧木牌：往天涯，不定期，不退票。', levels: [
    L(12, 1500, { wood: 20, 'core:qianyu': 3 }, '立起木牌：天涯远航开张。', { exp: 1 }),
    L(18, 6000, { wood: 28, iron: 14, 'core:chijiao': 5 }, '备好行囊：每局远航可重掷灵机一次。', { expReroll: 1 }),
    L(28, 18000, { wood: 44, silk: 20, 'core:chenzhou': 6 }, '有人替你探路：出发时自带一个灵机。', { expReroll: 2, expBoon: 1 }),
    L(38, 50000, { wood: 66, silk: 36, 'core:liuli': 6 }, '渡船换了新帆：天涯令多得两成五。', { expReroll: 2, expToken: 0.25 }, undefined, 3),
    L(50, 145000, { wood: 95, silk: 60, 'core:beiming': 7 }, '木牌翻了个面，背面写着「来」：可带两派入场，天涯令多得五成。', { expReroll: 3, expToken: 0.5, expSchools: 2 }, undefined, 5),
  ] },
];
export const HOME_MAP: Map<string, HomeDef> = new Map(HOME.map((h) => [h.id, h]));
/** 没盖房子时的底数 */
export const HOME_BASE: Partial<Record<HomeFx, number>> = { hot: 0.25, shopSlots: 2, baitTier: 2, temperCap: 2, board: 3, tea: 0, famMul: 1, keepJin: 0.5, resume: 0.85, nightSight: 160, expSchools: 1, pondCap: 1, pondLv: 3, pondGrow: 0.6, souls3: 30 };
/** 茶：每天一盏，管到当天夜里 */
export interface TeaDef { id: string; name: string; coin: number; desc: string; mods: StatMods }
export const TEAS: TeaDef[] = [
  { id: 'cu', name: '粗茶', coin: 1, desc: '苦，但醒神。判定窗口宽 4%。', mods: { window: { mul: 1.04 } } },
  { id: 'jiang', name: '姜枣茶', coin: 1, desc: '暖到指尖。弦韧上限 +8。', mods: { lineHp: { add: 8 } } },
  { id: 'he', name: '荷叶茶', coin: 1.5, desc: '有水面的味道。鱼来得快 15%。', mods: { bite: { mul: 1.15 } } },
  { id: 'cha', name: '炒青', coin: 1.5, desc: '一口下去只想干活。劲多得 10%。', mods: { jinGain: { mul: 1.1 } } },
  { id: 'yan', name: '岩茶', coin: 2, desc: '石头的脾气。弦强多 6%。', mods: { strength: { mul: 1.06 } } },
  { id: 'lei', name: '雷后新芽', coin: 2.5, desc: '打过雷才肯冒头。架势伤多 10%。', mods: { posture: { mul: 1.1 } } },
  { id: 'yue', name: '月下白', coin: 3, desc: '据说金色的东西都爱闻。金鳞率加五成。', mods: { gold: { mul: 1.5 } } },
  { id: 'wu', name: '无名茶', coin: 4, desc: '摊主也说不上来。什么都好了一点点。', mods: { power: { mul: 1.05 }, window: { mul: 1.03 }, quality: { mul: 1.1 }, xp: { mul: 1.05 } } },
];
