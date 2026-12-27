// 归岛十座建筑。每级都要让人觉得「盖得值」：fx 是玩法开关与数值（取已建最高级里写了该键的那一级），mods 直接并入构筑面板。
import type { MatId } from '../core/types';
import type { StatMods } from '../sim/fight/api';
export const HOME_IDS = ['market', 'workshop', 'boatyard', 'museum', 'aquarium', 'smokehouse', 'beacon', 'juicebar', 'studio', 'tourpier'] as const;
export type HomeId = (typeof HOME_IDS)[number];
/** fx 键一览。标「游」的由游戏层或别的模块读取，其余由成长模块自己兑现 */
export const HOME_FX = {
  /* 卖鱼加价（0.05 = 5%） */ sell: 1, /* 行情热门族类的加价 */ hot: 1, /* 品相 95 以上（五星）的鱼再加价 */ auction: 1,
  /* 货架今日特供格数 */ shopSlots: 1, /* 归岛鱼市常备的饵的最高级别 */ baitTier: 1, /* 材料柜台：1 木铁丝，2 本海精魄，3 外海精魄 */ matShop: 1,
  /* 淬炼上限 */ temperCap: 1, /* 打造、淬炼、重斫折扣 */ craftOff: 1, /* 重斫能提到的阶数上限（相对装备原阶） */ forge: 1,
  /* 船改装等级上限 */ modCap: 1, /* 船与改装折扣 */ shipOff: 1, /* 额外舱位 */ hold: 1,
  /* 首见与精通升阶的经验加成 */ firstXp: 1, /* 全部经验加成 */ xp: 1, /* 【游】图鉴里显示未见鱼种的出没时地 */ seeHint: 1, /* 金鳞之外，30 尾升三阶改为 24 尾 */ souls3: 1,
  /* 鱼塘容量 */ pondCap: 1, /* 役鱼等级上限 */ pondLv: 1, /* 役鱼成长速度倍率 */ pondGrow: 1, /* 鱼塘每小时出鳞 */ roe: 1,
  /* 周边摊每小时铜钱（按等级折算的分钟数） */ dryCoin: 1, /* 每小时木铁丝 */ dryMat: 1, /* 每小时鲜饵 */ dryBait: 1, /* 离线积攒上限小时 */ capHours: 1, /* 离线产出效率 */ offRate: 1,
  /* 【游】夜里鱼影与钓点的可见距离（米） */ nightSight: 1, /* 【游】随时返港：1 回本海大港，2 回归岛，3 任意到过的港 */ beacon: 1, /* 【游】秘境时段前后各放宽小时数 */ secretHour: 1, /* 【游】每日可问一次天，改天气 */ omen: 1,
  /* 委托板格数 */ board: 1, /* 每日免费换委托次数 */ boardFree: 1, /* 委托报酬加成 */ boardPay: 1, /* 饮料单解锁数 */ tea: 1,
  /* 出海时也能洗点换谱 */ respecSea: 1, /* 手法熟悉速度倍率 */ famMul: 1, /* 【游】连竿保留的劲（基准 0.5） */ keepJin: 1, /* 【游】从检查点再战的弦韧（基准 0.85） */ resume: 1, /* 【游】重温已放归的海主与天物 */ replay: 1,
  /* 开天涯远航 */ exp: 1, /* 【游】远航每局可重掷灵机次数 */ expReroll: 1, /* 【游】远航开局自带灵机数 */ expBoon: 1, /* 【游】天涯令加成 */ expToken: 1, /* 【游】远航可带流派数 */ expSchools: 1,
} as const;
export type HomeFx = keyof typeof HOME_FX;
export interface HomeLevel { lv: number; cost: { coin: number; mats?: Partial<Record<MatId, number>>; pearl?: number }; desc: string; fx?: Partial<Record<HomeFx, number>>; mods?: StatMods }
export interface HomeDef { id: HomeId; name: string; keeper: string; /** 一到两个大写字母，没有图标时的替身 */ ch: string; blurb: string; levels: HomeLevel[] }
const L = (lv: number, coin: number, mats: Partial<Record<MatId, number>>, desc: string, fx?: HomeLevel['fx'], mods?: StatMods, pearl?: number): HomeLevel => ({ lv, cost: { coin, mats, pearl }, desc, fx, mods });

export const HOME: HomeDef[] = [
  { id: 'market', name: "Biscuit's Market", keeper: 'biscuit', ch: 'BM', blurb: 'He weighs the fish, pays you, then lets it go off the end of the dock. Every time. He sighs, too.', levels: [
    L(2, 200, { wood: 6 }, 'Fish sell for 3% more. Timber, iron and braid in stock. He needed a second table. He naps on the first.', { sell: 0.03, shopSlots: 3, baitTier: 3, matShop: 1 }),
    L(10, 2200, { wood: 14, 'core:sunny': 4 }, "A price board: today's hot fish pay 35% more, and 4 specials a day. Biscuit writes it with his tail.", { sell: 0.05, hot: 0.35, shopSlots: 4, baitTier: 5 }),
    L(19, 9500, { wood: 24, iron: 10, 'core:ember': 5 }, "Sells this sea's Core, for building. Ask Biscuit where he gets it and he starts licking a paw.", { sell: 0.07, matShop: 2, baitTier: 6, shopSlots: 5 }),
    L(32, 38000, { wood: 40, silk: 18, 'core:voltage': 6 }, '5-star fish pay 25% more. He bought an auction hammer. Mostly he pushes it off the table.', { sell: 0.09, auction: 0.25, baitTier: 8, shopSlots: 6 }, undefined, 2),
    L(46, 130000, { wood: 60, silk: 40, 'core:aurora': 8 }, "Sells the Core of every sea you've been to, plus 7 specials a day. Biscuit got a bigger cushion.", { sell: 0.12, matShop: 3, baitTier: 10, shopSlots: 7, hot: 0.5 }, undefined, 4),
  ] },
  { id: 'workshop', name: "Juno's Workshop", keeper: 'juno', ch: 'JW', blurb: 'Every guitar on the wall is a tiny bit out of tune. Juno can hear each one from her bed.', levels: [
    L(3, 260, { wood: 8, iron: 4 }, 'Tune up your gear to +4. Juno fixed the drill. It drills in B flat now.', { temperCap: 4 }),
    L(12, 2600, { wood: 16, iron: 12, 'core:stacks': 4 }, 'Tune up to +6. Rebuild Rare gear up to 2 tiers higher, so your favorite rod can keep up with you.', { temperCap: 6, forge: 2 }),
    L(22, 11000, { wood: 26, iron: 24, 'core:ember': 6 }, 'Rebuild up to 4 tiers higher, and all work costs 10% less. Juno sold the chair. Nobody was sitting.', { temperCap: 7, forge: 4, craftOff: 0.1 }),
    L(34, 42000, { iron: 48, silk: 20, 'core:voltage': 7 }, 'Tune up to +9, rebuild up to 6 tiers higher. She tests at full volume. Halvard owns earplugs now.', { temperCap: 9, forge: 6, craftOff: 0.15 }, undefined, 2),
    L(48, 140000, { iron: 80, silk: 44, 'core:aurora': 9 }, 'Tune up to +10, rebuild all the way to Tier 10, 20% off. Juno said "not bad." People heard her.', { temperCap: 10, forge: 9, craftOff: 0.2 }, undefined, 4),
  ] },
  { id: 'boatyard', name: "Tunde's Boatyard", keeper: 'tunde', ch: 'TB', blurb: 'Tunde gives every plank a name. Before he saws one, he says sorry to it.', levels: [
    L(4, 320, { wood: 14, iron: 4 }, 'Upgrade all 4 parts of a ship to level 1. He named the ramp "Take Your Time."', { modCap: 1 }),
    L(11, 2800, { wood: 28, iron: 12, 'core:stacks': 4 }, 'Ship parts to level 2, and +2 hold on every boat. The new crane is called "Up You Go."', { modCap: 2, hold: 2 }),
    L(21, 12000, { wood: 44, iron: 26, 'core:ember': 6 }, 'Ship parts to level 3, and boats cost 10% less. The two rails are "Left" and "The Other Left."', { modCap: 3, hold: 4, shipOff: 0.1 }),
    L(33, 45000, { wood: 70, iron: 50, 'core:voltage': 7 }, 'Ship parts to level 4, and +8 hold on every boat. The yard has a roof now. It is called "Finally."', { modCap: 4, hold: 8 }, undefined, 2),
    L(47, 150000, { wood: 110, iron: 80, silk: 30, 'core:aurora': 9 }, 'Ship parts to level 5, +12 hold, 15% off. The whole island came to look. Tunde hid in a boat.', { modCap: 5, hold: 12, shipOff: 0.15 }, { tow: { mul: 1.1 } }, 4),
  ] },
  { id: 'museum', name: 'Fin Museum', keeper: 'quill', ch: 'FM', blurb: 'Dr. Quill is writing "Things That Are Not in the Sea." You keep bringing in things to cross out.', levels: [
    L(3, 240, { wood: 10 }, 'New fish give 25% more XP. The sign says PLEASE TOUCH. Pip made the sign. Dr. Quill was not asked.', { firstXp: 0.25 }),
    L(11, 2400, { wood: 18, silk: 6, 'core:stacks': 4 }, 'Your Fish-dex shows where and when to find fish you haven\'t met. Dr. Quill calls these pages "gossip."', { firstXp: 0.4, seeHint: 1 }),
    L(20, 10000, { wood: 28, silk: 14, 'core:ember': 5 }, "XXL fish show up 15% more, and all XP is up 4%. There's a record wall. There's a lot of wall left.", { firstXp: 0.6, xp: 0.04 }, { big: { mul: 1.15 } }),
    L(33, 40000, { wood: 44, silk: 28, 'core:neon': 6 }, 'Golden fish show up 25% more, and all XP is up 7%. The new window is for stars. He naps under it.', { firstXp: 0.8, xp: 0.07 }, { big: { mul: 1.15 }, gold: { mul: 1.25 } }, 3),
    L(47, 135000, { wood: 60, silk: 50, 'core:aurora': 8 }, "Max Mastery takes 24 fish, not 30, and all XP is up 10%. The book needs one last page. He won't say which.", { firstXp: 1, xp: 0.1, souls3: 24 }, { big: { mul: 1.3 }, gold: { mul: 1.4 } }, 5),
  ] },
  { id: 'aquarium', name: 'Aquarium', keeper: 'pip', ch: 'AQ', blurb: 'Pip calls the roll every morning. No fish has ever answered. She writes down "shy."', levels: [
    L(5, 300, { wood: 10, silk: 2 }, 'Keep 3 fish and raise your Bandmates to level 6. Pip named all of them Steve. It saves time.', { pondCap: 3, pondLv: 6, pondGrow: 1 }),
    L(12, 2500, { wood: 20, silk: 8, 'core:stacks': 4 }, 'Keep 5 fish, up to level 10. They drop a few scales every hour. Pip sorts them by mood.', { pondCap: 5, pondLv: 10, pondGrow: 1.3, roe: 1 }),
    L(22, 10500, { wood: 32, silk: 16, 'core:ember': 5 }, "Keep 8 fish, up to level 14. Bandmates hit 10% harder. They've been rehearsing behind the big rock.", { pondCap: 8, pondLv: 14, pondGrow: 1.6, roe: 2 }, { companion: { mul: 1.1 } }),
    L(34, 41000, { wood: 50, silk: 30, 'core:neon': 6 }, 'Keep 11 fish, up to level 17. More scales every hour. The crab who runs the bubbles got a raise.', { pondCap: 11, pondLv: 17, pondGrow: 2, roe: 3 }, { companion: { mul: 1.15 } }, 2),
    L(48, 138000, { wood: 70, silk: 55, 'core:aurora': 8 }, 'Keep 14 fish, up to level 20. Bandmates hit 25% harder. The water rises and falls by itself, like breath.', { pondCap: 14, pondLv: 20, pondGrow: 2.6, roe: 5 }, { companion: { mul: 1.25 } }, 4),
  ] },
  { id: 'smokehouse', name: 'Merch Stand', keeper: 'biscuit', ch: 'MS', blurb: 'Posters and T-shirts of your fish. Every fish gets a free shirt. No fish has found the sleeves.', levels: [
    L(4, 220, { wood: 12 }, "Earns clams and a little bait while you're out, for up to 6 hours. Some fans pay in shrimp.", { dryCoin: 2, dryBait: 1, capHours: 6, offRate: 0.5 }),
    L(13, 2300, { wood: 24, 'core:stacks': 3 }, 'Earns more, plus timber and iron, for up to 10 hours. The posters now show the right fish.', { dryCoin: 3, dryBait: 1.5, dryMat: 1, capHours: 10, offRate: 0.6 }),
    L(24, 9800, { wood: 38, silk: 10, 'core:rustwater': 5 }, 'Runs for 14 hours, at 70% speed with the game closed. New this week: mugs. They leak a little.', { dryCoin: 4, dryBait: 2, dryMat: 2, capHours: 14, offRate: 0.7 }),
    L(35, 39000, { wood: 60, silk: 22, 'core:neon': 6 }, 'Runs for 20 hours, at 85% speed with the game closed. Open all night. The moths buy nothing.', { dryCoin: 5, dryBait: 3, dryMat: 3, capHours: 20, offRate: 0.85 }),
    L(49, 128000, { wood: 90, silk: 40, 'core:aurora': 8 }, "Runs for 30 hours, at full speed with the game closed. You see your own shirt on islands you've never been to.", { dryCoin: 7, dryBait: 4, dryMat: 5, capHours: 30, offRate: 1 }, undefined, 3),
  ] },
  { id: 'beacon', name: 'Backbeat Light', keeper: 'halvard', ch: 'BL', blurb: "At noon Halvard measures the shadow, writes down a number and says nothing. He's good at the last part.", levels: [
    L(5, 280, { iron: 6, wood: 8 }, "See farther at night, and sail back to this sea's main harbor from anywhere. Just follow the light.", { nightSight: 260, beacon: 1 }),
    L(13, 2500, { iron: 16, 'core:stacks': 4 }, 'Go straight home to Backbeat from any sea. Halvard leaves the light on. Also the stove.', { nightSight: 380, beacon: 2 }),
    L(23, 10500, { iron: 30, silk: 10, 'core:rustwater': 5 }, "Jump to any harbor you've visited. Secret spots open half an hour early and close half an hour late.", { nightSight: 520, beacon: 3, secretHour: 0.5 }),
    L(35, 40000, { iron: 55, silk: 24, 'core:neon': 6 }, "Once a day, ask for new weather. Halvard has a word with the sky. It's one word.", { nightSight: 700, secretHour: 1, omen: 1 }, { bite: { mul: 1.08 } }, 3),
    L(49, 132000, { iron: 90, silk: 40, 'core:hush': 6 }, 'Fish bite 15% faster and secret spots stay open longer. When the beam goes by, something out there blinks.', { nightSight: 1000, secretHour: 1.5 }, { bite: { mul: 1.15 }, luck: { mul: 1.15 } }, 4),
  ] },
  { id: 'juicebar', name: 'Juice Bar', keeper: 'pip', ch: 'JB', blurb: "Pip runs it with Nana Jo's lemonade recipe. One line got wet. She fills that part in herself.", levels: [
    L(3, 180, { wood: 8 }, 'One more Gig on the board, and one drink a day before you sail. There are 2 drinks. Both are yellow.', { board: 4, boardFree: 1, tea: 2 }),
    L(10, 2100, { wood: 16, silk: 4, 'core:sunny': 4 }, "5 Gigs at a time, 4 drinks, and Gigs pay 8% more. There's a bench now. People argue on it.", { board: 5, boardFree: 1, tea: 4, boardPay: 0.08 }),
    L(20, 9000, { wood: 28, silk: 12, 'core:ember': 5 }, "6 Gigs, 5 drinks, 2 free refreshes a day. There's a radio. It gets one station. It's a good station.", { board: 6, boardFree: 2, tea: 5, boardPay: 0.12 }),
    L(32, 36000, { wood: 42, silk: 24, 'core:voltage': 6 }, '7 Gigs, 7 drinks, and Gigs pay 18% more. Boats from every sea stop here to complain about the ice.', { board: 7, boardFree: 3, tea: 7, boardPay: 0.18 }, undefined, 2),
    L(46, 125000, { wood: 60, silk: 44, 'core:aurora': 7 }, '8 Gigs, all 8 drinks, and Gigs pay 25% more. Rook paid for his once. The island talked about it for days.', { board: 8, boardFree: 4, tea: 8, boardPay: 0.25 }, undefined, 3),
  ] },
  { id: 'studio', name: 'Recording Studio', keeper: 'juno', ch: 'RS', blurb: "A mattress on the wall, one good microphone and a sign that says SHHH. The sea can't read.", levels: [
    L(6, 300, { wood: 6, iron: 6, silk: 2 }, 'Move your Style Points anytime, even at sea. The walls are egg boxes. Everybody had omelets for a week.', { respecSea: 1 }),
    L(14, 2600, { iron: 12, silk: 8, 'core:stacks': 4 }, 'Learn fish moves 50% faster, and get 3% wider timing windows. Juno plays your mistakes back. Slowly.', { famMul: 1.5 }, { window: { mul: 1.03 } }),
    L(24, 11000, { iron: 22, silk: 18, 'core:rustwater': 5 }, "Keep 70% of your Hype between links. Retry a Headliner with 90% Line. That's why we do a take two.", { keepJin: 0.7, resume: 0.9 }, { window: { mul: 1.03 }, jinGain: { mul: 1.05 } }),
    L(36, 42000, { iron: 40, silk: 34, 'core:neon': 6 }, "Replay any Headliner or Titan you've let go. Close your eyes and press play. They still know the song.", { famMul: 2, replay: 1 }, { window: { mul: 1.05 }, jinGain: { mul: 1.08 } }, 3),
    L(50, 140000, { iron: 60, silk: 60, 'core:hush': 7 }, 'Keep all your Hype between links, retry with a full Line. The mic picks up a heartbeat under the floor.', { keepJin: 1, resume: 1, famMul: 3 }, { window: { mul: 1.08 }, jinGain: { mul: 1.12 } }, 5),
  ] },
  { id: 'tourpier', name: 'Tour Pier', keeper: 'quill', ch: 'TP', blurb: 'One old sign: ANYWHERE. LEAVES WHENEVER. NO REFUNDS.', levels: [
    L(12, 1500, { wood: 20, 'core:stacks': 3 }, 'Opens Freestyle, the endless run. No two trips are the same. Dr. Quill packed 4 books and 1 sock.', { exp: 1 }),
    L(18, 6000, { wood: 28, iron: 14, 'core:ember': 5 }, '1 free reroll in every Freestyle run, for when all three Loops look at you funny.', { expReroll: 1 }),
    L(28, 18000, { wood: 44, silk: 20, 'core:rustwater': 6 }, 'Start each run with a Loop already on, plus 2 rerolls. Somebody went ahead and left it out for you.', { expReroll: 2, expBoon: 1 }),
    L(38, 50000, { wood: 66, silk: 36, 'core:neon': 6 }, "Earn 25% more Stamps. The ferry got a new engine. It has one speed and it's very proud of it.", { expReroll: 2, expToken: 0.25 }, undefined, 3),
    L(50, 145000, { wood: 95, silk: 60, 'core:hush': 7 }, 'Bring 2 Styles, get 3 rerolls, earn 50% more Stamps. The back of the sign says COME BACK SOON.', { expReroll: 3, expToken: 0.5, expSchools: 2 }, undefined, 5),
  ] },
];
export const HOME_MAP: Map<string, HomeDef> = new Map(HOME.map((h) => [h.id, h]));
/** 没盖房子时的底数 */
export const HOME_BASE: Partial<Record<HomeFx, number>> = { hot: 0.25, shopSlots: 2, baitTier: 2, temperCap: 2, board: 3, tea: 0, famMul: 1, keepJin: 0.5, resume: 0.85, nightSight: 160, expSchools: 1, pondCap: 1, pondLv: 3, pondGrow: 0.6, souls3: 30 };
/** 果汁吧的饮料（代码里沿用旧名 tea）：每天一杯，管到当天夜里 */
export interface TeaDef { id: string; name: string; coin: number; desc: string; mods: StatMods }
export const TEAS: TeaDef[] = [
  { id: 'cu', name: 'House Lemonade', coin: 1, desc: 'Timing windows 4% wider. Sour enough to open both eyes.', mods: { window: { mul: 1.04 } } },
  { id: 'jiang', name: 'Ginger Zinger', coin: 1, desc: 'Max Line +8. Warms you up all the way down to your socks.', mods: { lineHp: { add: 8 } } },
  { id: 'he', name: 'Cucumber Splash', coin: 1.5, desc: 'Fish bite 15% faster. Smells like a pond, in a good way.', mods: { bite: { mul: 1.15 } } },
  { id: 'cha', name: 'Pineapple Kick', coin: 1.5, desc: "Hype gain +10%. One sip and you're reorganizing the whole boat.", mods: { jinGain: { mul: 1.1 } } },
  { id: 'yan', name: 'Whole Coconut', coin: 2, desc: "Line strength +6%. You have to open it yourself. That's the workout.", mods: { strength: { mul: 1.06 } } },
  { id: 'lei', name: 'Thunder Slush', coin: 2.5, desc: 'Guard damage +10%. So cold you can hear it.', mods: { posture: { mul: 1.1 } } },
  { id: 'yue', name: 'Golden Mango', coin: 3, desc: 'Golden fish show up 50% more. Nobody knows why. They must love mango.', mods: { gold: { mul: 1.5 } } },
  { id: 'wu', name: 'The Green One', coin: 4, desc: "Everything gets a little better. Pip won't say what's in it. Pip may not know.", mods: { power: { mul: 1.05 }, window: { mul: 1.03 }, quality: { mul: 1.1 }, xp: { mul: 1.05 } } },
];
