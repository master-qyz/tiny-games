// 身体和车的底：没有任何升级时的样子。game/stats.js 拿它打底，再盖上底子（data/gear.js 的 eff），最后交给口袋（game/kit.js 的 applyKit）。
// 银行、撤离、插件读 S.run.stats.xxx，只认这里列出来的名字；run.test 会查有没有人写了表上没有的
export const BODY = {
  // —— 搬
  bagCap: 2, grabRate: 5.5, stackRate: 2.4, comboRate: 1,        // 背包几格；每秒扫几捆；每秒叠几根；连扫提速倍数
  stackMax: 8, sackMax: 1, sway: .8, holdRate: 1, fragile: .8,   // 金塔最多几根；一次扛几袋；塔晃；按住类动作倍数；磕碰掉成色倍数
  throwRange: 7, loadSlow: 1,                                    // 扔多远（米）；负重减速倍数
  // —— 跑
  moveSpeed: 4.3, sprint: 1.55, stamina: 100, staminaDrain: 17, regen: 22, canRun: true, // 走多快；冲刺倍数；体力；每秒耗多少、回多少；能不能跑
  // —— 开锁、切割、钻
  lockZone: 1, lockPins: 3, cutTime: 3.6, drillTime: 6,          // 亮区倍数；撬几道；切玻璃几秒；钻机几秒
  // —— 安保
  timeBonus: 0, noise: 1, guardSpeed: 1, waveGap: 1, hearts: 3, stun: 1, camOff: 0, // 多安静几秒；响声扣钟倍数；保安速度倍数；增援间隔倍数；能挣脱几次；被抓硬直倍数；摄像头失灵的时间占比
  // —— 大件
  hasJack: true, jackSpeed: 1, hasWinch: false, winchSpeed: 1, noBig: false, bigOK: true, // 地牛；推多快；绞盘（第 5 章起直接送）；拖多快；大件一律装不下（小跑车）；大件能不能搬（总开关）
  // —— 车
  vanSlots: 12, topSpeed: 1, loadPenalty: .24, handling: 1, armorHP: 100, spikeProof: false, // 几格；极速倍数；满载慢几成；操控；车况；不怕钉刺带
  nitroCap: 1, nitroGain: 1, nearBonus: 1, hitMult: 1,           // 几罐；回充倍数；擦车奖倍数；挨撞倍数
};

// ——— 撞上东西的反应（heist/bump.js、ropes.js）。只管看得见、听得着的那一套，一样都不许让人走得更慢 ———
export const BUMP = {
  fast: .8, load: 3.4, jolt: [.9, .42], cart: 1.9, gap: .16, // 空手跑着、正着的速度到走路的几成才算撞，走着碰上什么都不发生；抱着货每秒几米算撞，更慢的只晃：几米起、金塔多晃几成；推车速度掉多少算撞；离开几秒再碰算新的一次
  graze: .55,                           // 正着的分量不到总速度的几成 = 蹭着边走，只扬点灰、歪一下
  tired: [1, .75, .55, .4], rest: 1.4,  // 同一样东西连着撞，第几次打几折；歇几秒回一档
  soft: ['cash', 'gold', 'box', 'cart', 'case'], // 本来就是冲着它们跑过去拿东西的：跑着撞也只按走着撞算（空着手），不把人弹开；货车更轻
  hold: .2, word: .9, fresh: .85,                   // 顶着不动几秒换成撑墙的样子；两个大字之间至少隔几秒；走着撞的小字要分量到几成才冒（连着蹭同一样就不再冒）
  // 三档：走着撞、跑着撞、抱着扛着撞。flat 压扁几成；back 往后弹几米；lean 后仰几弧度；hop 蹦多高；t 反应几秒；eye 闭眼几秒；shake 镜头；stop 压扁了贴在上面几秒才弹开（只是样子，钟和脚步都不停）；obj 东西晃的倍数；ring 冲击环几米；star 几颗星；dust 几团灰；size 大字多大
  lv: [
    { flat: .29, back: .19, lean: .27, hop: .04, t: .42, eye: .24, shake: .08, stop: .04, obj: 1, ring: 1.3, star: 3, dust: 6, size: .62 }, // 走着撞是玩家最常碰上的一档，得一眼看出来；字小一号，同一样东西只有头一下冒
    { flat: .42, back: .36, lean: .5, hop: .13, t: .58, eye: .32, shake: .17, stop: .07, obj: 1.3, ring: 1.7, star: 5, dust: 7, size: 1 },
    { flat: .3, back: .22, lean: .34, hop: .05, t: .72, eye: .4, shake: .22, stop: .06, obj: 1.5, ring: 1.9, star: 3, dust: 9, size: 1 },
  ],
  ease: { reach: .72, gap: .003, side: .8, min: .31, back: .5 }, // 顶住离拐角不到几米就帮着让过去；试路时容许擦边几米；让的时候用走路速度的几成；最窄能侧身到半径几米；侧完身每秒宽回来几米
  thin: { d: .32, near: 1.15, glow: .3 },             // 多薄算细东西；离几米开始微微亮；亮多少
  glow: { hit: .75, hold: .8, fade: 3.2 },           // 撞的一下、顶着的时候亮多少；每秒褪多少
  rope: { bust: 2.6, press: .34, drag: .7, fall: 12, chain: .75 }, // 围栏：正着冲到每秒几米直接撞倒；慢慢顶几秒也会倒；绳子缠腿几秒；倒得多快；离几米内的立柱跟着倒
  bits: 10,                                           // 掉出来的罐子、笔最多同时几个
};
/** 材质 → [声音, 晃得多快, 几秒内停（越大越快停）, 火花/碎屑, 大字] */
export const BUMPMAT = {
  wood: { f: 21, d: 5.2 }, iron: { f: 34, d: 4.6 }, glass: { f: 40, d: 6 }, cloth: { f: 13, d: 4 }, stone: { f: 30, d: 9 }, plant: { f: 14, d: 2.6 },
};
/** 撞到什么 → [材质, 顶上晃几米, 掉什么]。没列的按 tag 走（wall gate lock van heavy……），再没有就当木头 */
export const BUMPED = {
  counter: ['wood', .07, 'pens'], glass: ['glass', .06, 'glint'], corner: ['wood', .08], cap: ['wood', .08], stand: ['wood', .15, 'paper'], atm: ['iron', .08, 'paper'], sofa: ['cloth', .09, 'puff'], armchair: ['cloth', .13, 'puff'], nap: ['cloth', .13, 'puff'], tea: ['wood', .1, 'paper'], bench: ['wood', .1],
  planter: ['plant', .1, 'leaf'], pillar: ['stone', 0], kiosk: ['wood', .08, 'pens'], security: ['iron', .07, 'spark'], scanner: ['iron', .1, 'spark'], vending: ['iron', .12, 'can'], clock: ['wood', .16, 'glint'],
  workdesk: ['wood', .1, 'pens'], boss: ['wood', .08, 'paper'], meeting: ['wood', .08, 'paper'], screen: ['cloth', .22], cabinet: ['iron', .11, 'paper'], bookcase: ['wood', .11, 'paper'], copier: ['iron', .09, 'paper'], cooler: ['iron', .2, 'water'], lockers: ['iron', .12],
  cage: ['iron', .17, 'spark'], counting: ['iron', .08, 'paper'], archive: ['iron', .11, 'paper'], trolley: ['iron', .14], emptyshelf: ['iron', .14], crates: ['wood', .12], crate: ['wood', .13], generator: ['iron', .08, 'spark'],
  plinth: ['stone', .1], sculpture: ['stone', .07], panel: ['wood', .08], armor: ['iron', .2, 'spark'], rsofa: ['cloth', .08, 'puff'], bar: ['wood', .07, 'pens'], bottles: ['glass', .1, 'glint'], table: ['wood', .12], rack: ['cloth', .15], mirror: ['glass', .12, 'glint'], spot: ['iron', .2], wardrobe: ['wood', .09],
  dining: ['wood', .07, 'pens'], fireplace: ['stone', 0], winerack: ['glass', .08, 'glint'], barrel: ['wood', .12, 'water'], stopbtn: ['iron', .1], roll: ['cloth', .06, 'paper'], inkvat: ['iron', .08], drying: ['cloth', .15, 'paper'], lever: ['iron', .12], cab: ['iron', .06], board: ['wood', .18], drum: ['iron', .14], bollard: ['iron', .03], netpile: ['cloth', .13],
  tiger: ['iron', .08, 'glint'], cbox: ['iron', .02], press: ['iron', .03, 'paper'], bed: ['cloth', .06, 'puff'], glass0: ['glass', .05, 'glint'], glass1: ['glass', .05, 'glint'], glass2: ['glass', .05, 'glint'], catdoor: ['iron', .05, 'spark'], armored: ['iron', .03, 'spark'], bricks: ['stone', .03],
  stagetruck: ['iron', .04, 'spark'], floatcar: ['wood', .06, 'glint'],
  plant: ['plant', .24, 'leaf'], lamp: ['iron', .3], barrier: ['iron', .17], rope: ['cloth', 0], cash: ['iron', .1, 'paper'], gold: ['iron', .06, 'glint'], box: ['iron', .05], safe: ['iron', .06], cart: ['iron', .13, 'paper'], case: ['glass', .08, 'glint'], trophy: ['stone', .05], tower: ['stone', .05], art: ['wood', .18], leaf: ['iron', 0], waitsign: ['wood', .2], nook: ['wood', .1],
  '#wall': ['stone', 0], '#van': ['iron', .05], '#gate': ['iron', .06, 'spark'], '#shutter': ['iron', .08, 'spark'], '#lock': ['iron', .04, 'spark'], '#door': ['iron', .04], '#heavy': ['iron', .05], '#statue': ['iron', .03, 'spark'], '#low': ['iron', .12], '#doll': ['cloth', .1, 'puff'], '#prop': ['wood', .09],
};
/** 圆的东西不留看不见的方角：四角圆掉几米（heist/grid.js 的 c）。只会比原来好走 */
export const BUMPCUT = { stand: .3, planter: .16, pillar: .1, security: .14, meeting: .42, rsofa: 1.25, table: .5, dining: .55, barrel: .38, stopbtn: .32, roll: .14, inkvat: .5, drum: .33, bollard: .24, netpile: .5, lamp: .16, plant: .25, wardrobe: .1, crates: .12, armchair: .06, nap: .06, sofa: .06, sculpture: .2, armor: .15, plinth: .1, tower: .12, trophy: .12, cooler: .06, crate: .06, barrier: .12, rope: .1, cage: .05, screen: .06, panel: .08, trolley: .08, cart: .08, nook: .16 };
/** 画出来比碰撞盒小的那一面收进来几米：[左, 右, 后, 前]，按家具自己的朝向 */
export const BUMPTRIM = { crates: [0, 0, 0, .1], board: [0, 0, 0, .1] };

// 撞掉的货：按满速冲刺的正面分量判定，抱着重物时用负重后的速度。背包同时限制件数和占格，few 件起至少掉一件。
export const SPILL = {
  front: .78, hard: .76, first: .93, heavy: .86, shove: 1.08, gap: 4, easyGap: 8, share: .15, few: 3, max: 4,
  pile: .76, bin: 1.08, step: .38, reach: 1.23, near: 1.04, far: 1.74, fan: .64, spread: .46, turns: 16, margin: .32, door: 1.42,
  fly: .56, stagger: .035, hop: .2, lift: 1.34, arc: 1.36, bounce: .13, roll: .34, coins: 4, big: .8, wiggle: .36, wave: 26, tilt: .4, catch: .64, word: .77,
};
