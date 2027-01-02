// 撤离的底数。路段编排在 escape/routes.js，道具的路上本事在 kit.js 的 ROAD，连环劫正文缩到几成在 story.js 的 ROADLEN.chain。
// 改这里的数以后跑一遍 node tools/bot-wind.mjs：第 1 家一般人失手 10–20%，后几家 20–30%，熟手不超过 10%，一趟 55–75 秒。
export const ESCAPE = {
  hurt: [1.52, 2.13, 2.5, 3, 2.11, 2.5], star: .1, // 挨撞伤害倍率：按这家排第几；路上每多惹一颗星再加一成
  ease: .5,                                        // 从没成功撤离过的人（教学那一单）受伤、掉货打几折
  // 头一家按一共逃掉过几次再打折（下标 = 次数，最后一格以后照最后一格；别家不管）：road 民车和横穿车，cop 警车。刚学会躲车的第 2~4 单放软，车改好了再加回来
  fresh: { road: [1, .84, .88, .94, 1, 1.02, 1.12, 1.28], cop: [1, .66, .74, .84, .92, 1, 1.1, 1.22] },
  pity: [.1, 3, 5],                                // 头一家：每失手过一次再轻一成，最多算三次；每逃掉五次抵掉一次失手，慢慢就不照顾了
  relock: 5,                                       // 探照灯锁定一次以后歇几秒才能再锁，免得一句“被锁定”连喊三遍
  first: 5, firstK: .3, firstOut: 3,               // 开出去头几秒：自己车道上不放民车，这几秒里撞了什么只算几成；之后再用几秒慢慢放到十成
  throw: .04, near: .006,                          // 撒一把钱扔掉几成、擦车一次值几成
  nitroCell: .2, // 喷空以后要攒到几成（表上一格）才能再喷
  bustOff: .14, repair: .16, nitro: .55,           // 被围住时按一下松多少；修车包修几成；一瓶氮气加几瓶的量（满瓶是 1，改装以后更多）
  trim: .9,                                        // 正文段缩到几成（连环劫另算）
};

/**
 * 风声：这一家被搬过几次、车改得多猛、惹了几颗星，警察就来得多凶（escape/wind.js 的 windOf）。
 *   win 搬得越多涨得越慢，最多 win[0] 级，win[1] 次左右涨到六成多　van 车改满多几级　star 比这家平时多惹的星，一颗多几级
 *   heat 一级折多少热度　pay 一级多给几成钱　hurt 一级挨撞多疼几成　max 最高几级
 *   cool 连着失手 0、1、2、3 次以上，风声降几级：头一次只松一点，连输两次就松得多，得手一次照旧
 */
export const WIND = { max: 5, win: [3.2, 3.6], van: 1.5, star: .6, heat: 1.145, pay: .03, hurt: .05, cool: [0, .5, 1.6, 2.6] };

/** 路上的警车：该有几辆 = 路段系数 × (base + 热度 × heat)，最多 cap 辆；gap 隔几秒补一辆 [身边少于两辆, 平时]；kill 撞毁一辆以后歇几秒，brace 它撞过来时你正往它那边打方向：伤害只算这么多 */
/*  rookie 教学那一单 [base, 最多几辆, 教完以后的 base, 第几秒算教完]　show 那一单贴上来的警车有几成绕到车头前面去，看得见　near 落后多少米以内才算“跟着”，lost 落后多少米就不要了　back 新来的从身后几米冒出来　catch 在镜头后面时多快几米每秒　front 有几成从前头插进来　blind 有几成司机只盯着面包车、不看前头的路障 */
export const CHASER = { base: 3, heat: 2.6, cap: 6, gap: [.8, 1.9], kill: [1.2, .7], rookie: [1.9, 4, 4.4, 19], show: .5, floor: 1, near: 40, lost: 62, back: 27, catch: 14, front: .3, blind: .14, brace: .15,
  // 有快递的普通单。警车更常上前别车，刹车能卸力。车况和货损分开调，别把多出来的追兵算进运费。
  road: { base: [3.6,3.6,3.6,3.1,3.6,3.6], gap: [.65,1.83], front: [.4,.43,.35,.3,.35,.35], brake: .5, cargo: .48, hit: [1.75,1.85,1.18,.82,1.48,1.04],
    // 前两家风声起来后已经多派了车，追尾别再叠那么重。热度在 fade 区间内逐渐从 hit 过渡到 hot。
    fade: [.45,.6], hot: [1.35,1.4] },
};

/** 警车打配合（escape/squad.js）：first 开出去几秒以后才有，gap 两招之间歇几秒 [平静, 热度 1]，slow 教学那一单歇的时间乘多少，each 每一招最多打几秒，push 贴边挤的横推力，again 没摆成的隔几秒换一招，wait 摆位置最多等几秒，late 几秒以后差一个也动手，tell 亮了牌子几秒才压上来，rub 被压着蹭一下算平常撞一下的几成 */
export const SQUAD = { first: 6.5, gap: [2.5, 1.3], road: [2.15,1.18], slow: 1.4, again: .6, each: { relay: 6, pincer: 6.5, squeeze: 4.4, cage: 7 }, push: 15, wait: 6, late: 1.6, tell: .45, rub: .6 };

/**
 * 路上不冷场（escape/beats.js）：任何连着 6 秒里至少有一件要躲的事，教学那一单除外。
 *   plan 编排时两件事最多隔几秒 [平静, 热度 1]　live 开起来以后几秒没事就临时来一件　lead 临时来的至少提前几秒看得见　rookie 教学那一单 [隔几秒, 第几秒教完才开始]
 *   drill 教学那一单教完以后的小场面（squad.js 的 _drill）：[钉刺带摆在几秒车程以外, 给它留几秒车程的清净路]
 */
export const BEAT = { plan: [4.6, 3.5], live: 3.4, lead: 1.7, from: 5.5, rookie: [4.2, 9.5], drill: [3.3, 8] };

/** 撞东西有多疼（Van.bite）：[底, 车速占全速几成再乘多少, 最少, 最多]。全速撞上去按 1.1 算，刹到半速只按 0.6 多一点 */
export const BITE = [.2, .9, .4, 1.1];

/** 路上的提示（escape/say.js）：gap 一块至少亮几秒才换下一块，ribbon 红飘带至少亮几秒，secs 黄牌平常亮几秒，eta 没说几秒后碰面的按几秒算，late 只剩这么多秒就不说了，soon 下一件还有这么多秒以上就不抢着换 */
export const CUE = {
  gap: 2, ribbon: 2, secs: 2.1, eta: 2.3, late: .35, soon: 1.7,
  minute: 12, burst: 3, refill: 6, join: 3, note: 2, // 每分钟上限、最多连报几条、隔几秒补一个名额、同类合并秒数、小字过期秒数
  flow: { gap: 1, ribbon: 1.6, late: .5 },          // 警车和临时路况仍按原来的间隔进场
};
/** 两侧飘字（escape/floats.js）：life 一行亮几秒，join 几秒内的几笔掉钱合成一行，rows 一列最多几行 */
export const FLOAT = { life: 1.25, join: .6, rows: 4, bottom: .32 };
// 道具和碰撞尺寸分开。宽高取老模型原尺寸，地光直径按放大后的宽度算。时间用秒。
export const GOOD = {
  width: { nitro: .7091, repair: .95, box: 1.5 }, height: { nitro: 1.5, repair: .9479, box: 1.5 }, power: { box: 1.7 }, scale: 1.22, see: 140, cap: 8,
  lift: .36, bob: .09, wave: 2.6, turn: .83, sweep: 1.65, drift: 1.55, ground: 1.48, y: .055,
  pop: .43, radius: 1.67, tail: .9, life: .8, burst: { n: 6, y: 2.16, drag: .94, speed: 4, up: 3, size: .23, life: .5 }, volume: .62, rate: 1.2,
  slow: 12, tell: [1.1, 3, 1.7],
};

// 快递箱。位置按巡航秒数分段，再在附近找一条能进能出的线。第一单给香蕉留一个名额。
export const PARCEL = {
  double:.32, // 连点不覆盖刚用掉的同种效果
  boxes: [3, 5], hold: 2, full: .2, first: [6.35, 7.8], latest: 8.7, last: 1.65, spacing: 3.5, step: 4, jitter: .14, side: [.43, .66], edge: 1.55, offset: 2.45,
  goods: 30, approach: 22, exit: 16, clear: 1.48, ahead: 5, behind: 42, lost: .15, boost: 5, touch: .76, high: 1.8, see: 145, lesson: .95, tip: 3.5, label: 1.12,
  art: { near: 26, fill: .54, peck: .96, flap: 1.9, kick: .52, lift: .18, neck: .16, lean: .07, tip: 2, jar: [1.87,1.42,.16,1.76,.44,23,.2], puffDelay: .18, nozzle: 1.65, fog: .29, grain: .21 },
  peel: { n: 3, life: 12, open: .26, span: .59, back: 4.5, radius: .57, slide: 1.6, turns: 3, brake: 9, chain: 1, damage: 2 },
  pepper: { life: 4, sneeze: 4, back: 12, width: 4.4, period: .65, jerk: 13, hit: 4, jolt: .24, speed: .79, puff: .065, bounce: .32, wall: 1, bump: 1 },
  goose: { n: 8, life: 6, row: 2.6, spread: .84, fan: .52, far: 14, march: .38, run: 24, warn: .25, decel: 96, back: 4, peck: .44, reach: 12, dodge: .56, hop: 3.6, flap: .09, honk: .82 },
  spring: { up: 18, kick: .55, grip: 3.6, radius: 9, squash: 5.8, hop: .86, bounce: .5, grace: .55, shove: 7, slow: .55, settle: .64, stretch: 2.7 },
  magnet: { life: 8, fraction: .4, tell: 50, radius: 22, cop: 17, speed: .82, drag: 25, fly: .64, beat: .21, coins: 5, delay: .13, trail: 9, parts: 6, glint: .18, suck: .35, rise: .35 },
  pop: { scraps: 6, foam: 24, spray: 9, life: .85, speed: 7, lift: 7 }, mirror: 2.2, zoom: 1.6, pullback: 4.5, aim: 3.7, gap: .78,
};
// 横街。按满氮气的车速预留出场时间，先听见，再在路边露头。speed 横向限速，aim 车到路口时前一节的中心（朝前为正）。
export const CROSS = {
  // 模型坐标。甜筒本身已斜了五十多度，扶直后再绕底座晃。警灯只有一盏。
  art: { near: 30, behind: 3, light: .81, far: 1.02, glow: 3, rose: 1.24, glass: .21, pivot: [-.22,2.61,-.42], axis: [.56,1,-1.18], scale: .5,
    sway: 8, angle: 8, toss: 32, shake: .58, lamp: [2.29,2.89], flash: 23, cones: 9 },
  chance: [.62,.7,.58,.4,.4,.4], boost: 1.42, call: 3.7, show: 3.28, hold: 5.6, apart: 105, clear: 32, line: 21, back: 20, brake: 13, run: 21, margin: .65, look: 1.1, creep: .48, acc: 28,
  speed: { bus: 11, icecream: 8, fire: 19, wedding: 6, donut: 4.5, glass: 2.7, carts: 4.8 },
  aim: { bus: 3.1, icecream: 2.8, fire: 3.6, wedding: 1, donut: 0, glass: .45, carts: .2 },
  // 横街方向半长、顺路方向半宽、高。婚车与大巴沿用车流尺寸。
  size: { icecream: [2.6, 1.05, 4.2], fire: [4.3, 1.2, 3.3], donut: [3.6, .85, 7.2], glass: [2.3, .06, 2.4], carts: [.5, .31, 1.05] },
  gap: 5.4, cars: 3, carts: 10, pitch: 1.04, dive: .92, freeze: 1.38, scatter: 8, roll: .7, cartHit: 1.4, nudge: .98, stun: .78,
  drop: 1.3, slide: 1.65, gravity: 22, drag: 2.5, splash: 1000, cream: 1.08, glass: .004, flat: 1.6, skid: 1.25,
  stalled: 7, approach: .55, escapeAcc: 9, ricochet: .7, push: .28, // 堵在路口时的低速线、预计抵达速度下限、抢行加速度、购物车反弹、糖霜弹开的时长
  cans: .34, squeak: .63, siren: 1, bell: .21, pause: .48, // 预警音的间隔
  carry: .22, approachClear: 52, yieldGap: 1.8, yieldBrake: 1.8, fireLine: 8, fireBrake: 40, wake: 19, draft: .65, gust: 7, radius: 1.85, hop: .46, lift: 11.45, bounce: 10, sugar: 6, rebound: .82,
  // 婚车被顶飞时：前冲、横移、腾空、面包车余速、车况和货损
  fling: [.7,.6,4,7,.7,10,.024],
  close: .92, prize: 1.1, wedding: 2.1, donut: 3.5, slow: [.36,.45],
};
// 大场面。撞击点、掀车节拍、扫进来的速度；收锥桶的排数和间距、测速线、特技奖。
export const ROADSHOW = {
  city: [1,9], // 快递单的全城出动：多几辆追兵、追几秒。前方照旧两次拦截。
  tell: 4, ribbon: 3.6, rush: 2.22, strike: .72, beat: .19, roll: 19, kick: 8, shake: .82, slow: [.48,.3],
  rows: 5, space: .65, cones: 3, sway: .36, spacing: .85, scale: 1.45, speed: .78, prize: 2.2, intro: 9.5,
  lane: 1.25, punch: -5, fly: [7,13,.5,4,6,9], // 测速车离边线多远、撞飞时推镜、抛车纵向/横向/向上速度范围
};

// 随身大家伙。冷却从出手算，茶盘漏接另算。动过家伙才招来增援，教学那一单照旧。
export const ROADKIT = {
  cd: 13.5, police: 1, gap: 1, calm: 5, tip: 3.6, pan: 6, roof: [2.53,1.34], cat: 1.46, shake: .24, sparks: 10,
  spark: { drag:.62, speed:6, up:4, life:.5, size:.24 }, steam: { drag:.24, speed:3, up:2, size:1.2, color:'#fff5ca', life:.74 },
  wok: { bow:5, fly:.56, leap:.4, back:.65, high:2.9, size:2.93, life:5, max:3, speed:.76, sway:5.9, skid:10, brake:4, steam:4.8, slip:1.1, clip:1.15, wiper:26, fold:.19, lid:1.12, tilt:.3, view:1 },
  tray: { size:2.45, speed:23, turn:15, out:1.65, back:.92, roll:2.6, over:3, range:13, grab:2.16, tip:1.6, lip:.52, up:10, flip:6.7, view:.92, mark:.14, spin:.28, edge:.6, launch:1.28, yaw:.12 },
  hammer: { gap:1, rise:.17, sweep:.61, down:.26, size:4.15, pitch:.38, radius:4, arc:.81, speed:29, up:10, roll:8, hit:.52, chip:1, flight:1.15, splash:5.4, skid:1.45, view:.34, trail:.034, glints:3, shards:16, ribbons:18 },
  tramp: { police:1.12, toss:.29, high:3.6, roll:.16, size:2.38, edge:.95, up:22.6, kick:.56, hop:15.5, tip:1.3, lip:.53, pad:.82, dive:24, grip:3.1, view:.38, fold:.39, wait:2 },
};

// 抄近道。每行是近道、绕行道、合流后的路。按总趟数换方向、换路，调换顺序也不动路况那串随机数。
export const BYWAY = {
  routes: {
    suburb: [['lane','park','dirt'],['lane','dirt','park']],
    downtown: [['site','park','mall'],['lane','park','mall']],
    market: [['lane','park','mall'],['lane','dirt','mall']],
    highway: [['site','river','dirt'],['site','park','dirt']],
    harbor: [['site','river','dirt'],['dirt','river','site']],
    canyon: [['site','river','dirt'],['dirt','river','site']],
  },
  share: .356, split: .56, apron: 40, taper: 24, island: 1.4, sign: 3.4, alert: 2.2, merge: 35, clear: 24, easy: 120,
  // 提示比开始打方向早一拍。过街物要给长车、车顶货堆和回头的镜头都留空。
  read: 1, sight: { sign:1.44, highway:6.8, gate:1.6, lantern:3.64, wash:3.65, pipe:1.46, sale:8.48, sideSale:7.42, wing:4.36, landing:76,
    city:7.1, alley:6.76, bore:5.6, span:6.38, bend:16, rim:1.16, tail:2.6, verge:.36 },
  // 单边半宽、抓地、平路速度、轮胎声、音高、车尾碎屑颜色
  lanes: {
    lane: [2.16,1.2,1.04,'step',1.24,'#f7dbac'], dirt: [4.2,.59,.98,'scrape',.64,'#eabb78'],
    park: [5.8,.81,1,'clothpull',.72,'#a6db51'], site: [3.65,.97,1.02,'clank',.65,'#e8c78b'],
    mall: [5.2,1.1,1,'teaclink',.86,'#ffe0ac'], river: [7.4,.91,1.03,'hollowcat',.64,'#b8f6ff'],
  },
  // 普通单改道后少了几排原有路障，车速和被挤的次数也不同。教学、特殊单和终局仍用原表。
  impact: [1.055,1.26,1.46,.93,1.08,1.03],
  // 近道和宽道各自的碰撞倍率。市场小巷里有两只垃圾桶，追兵又排成一串。
  hits: { usual:[1.1,.73], market:[.91,.94] },
  shortcut: 1.09, detour: .749, canal: .836, wide: 5.6, narrow: 3.55, approach: 12, pad: .1, scrape: .22, turn: .004, skid: .24,
  dust: .055, note: .42, sound: .16, sheet: .6, blind: 1.65, drift: 2.9, stun: .67, step: 5, bump: 2.4,
  bank: .58, slope: .41, stream: 1.38, wet: .91, splash: .065, mud: .91, gate: .965, gorge: 16, pit: .67, hit: 6, prize: 1.55,
  stagger: 8, tail: 7, queue: 4.55, binHit: 10, plow: .61, pop: 12, roll: 5, cut: 4, cops: [.86,1.06,1.05,.57,.86,.86],
  // 岔路布景的远近档、分组间距和水光速度。草卷还用原来木箱的碰撞盒。
  scenery: { detail: 34, small: 53, row: 16, house: 22, farm: 18, alley: 9, shop: 7.2, bank: 16, rack: 12, stream: 10, flow: 2.4, steam: .66,
    hay: { x: 1.649999976158142, y: 1.3600000496953726, z: 1.159999966621399 }, pond: 21, banner: 5, window: 94, fringe: 66 },
  view: 116, rear: 50, ceiling: 7.27, door: [4.2, 2, 12], focus: .48, flee: .72, jump: 1.72,
  display: 1.07, pipe: 14, pipeHalf: 4.65, bore: 2.4, pier: .68, pierHalf: 1, siren: 1.25, swing: 1.72, spin: .76, open: .2, crowd: .91, chicken: 5, ducks: 5, mudN: 24, shards: 35,
  // 各种小景在本段里占的位置，起点和终点另留过渡带。
  pos: { cat: .14, bin: .15, chicken: .12, mud: .22, hole: .12, hay: [.18,.57], picnic: .1, bench: .19, exit: .26 },
  trail: { smoke:3, spray:5, drag:.4, size:.85, chip:.16, speed:3, wet:6, lift:1.8, splash:5, life:.85, dry:.42 },
};

// 追车镜头，距离用米，楼房小面用平方米。主画面、镜子、影子分别选模型。
export const ROAD_VIEW = {
  homeCars: { suv: 6, truck: 4 }, roadAniso: 4, detailAniso: 1, batch: 768, haze: .0008,
  house: 43, skyline: 108, facade: .52, wall: 1.25, tree: 48, leaf: .46, crown: 2.4,
  car: 15, trim: .031, farTrim: .092, back: .88, cop: 10, copTrim: .026, axle: .04, van: .014,
  street: 34, prop: .084, shadow: .19, rider: .064, rearProp: 26, train: 58, rail: .19, dense: 100,
};
