// 探图、门锁、老物件、我补的规矩细节。追逐的在 tune/chase.js，规矩的主要数字在 tune/story.js 的 TIER
export const ROOM = {
  near: 1.2, nearRound: 1.9,                                   // 离门多近翻开；圆门更远
  lid: { top: 1.17, tile: 1.02, thick: .05, speed: 13, flip: .42, n: 1024, back: '#f0cf8a' },  // 盖板离地、一片多大、多厚、翻的速度、一片翻几秒、贴图边长、背面颜色
  pop: { grp: .1, item: .16, each: .4, end: 1.5, rise: 8, perFrame: 120 }, // 家具、货从第几秒开始长；一件长几秒；全部归位；rise 家具一秒最多长高几倍；一帧最多动几件
  steps: { n: 24, every: .75, life: 2.5 },                     // 盖板上的保安脚印
  hint: { r: 6, relicR: 10, far: .35, fade: .3, tick: .5, snore: 3, wave: 1.6 }, // 提示几米内出现；far 是第二晚起老物件那扇门上的声波老远就淡淡亮着；滴答、呼噜、波纹几秒一次
};
export const DOOR = {
  open: .3, round: .4, flap: .6,                               // 开门、圆门、保安经过后荡回去
  drills: 1, drill: 6, key: .4, keyR: .9, burst: .12,          // 几只钻头、钻几秒、钥匙开门、捡钥匙多近、铃响后隔几秒弹一扇
  kick: { hold: 3, just: .8, inside: 1.6, guard: 12, detour: 8, shut: .12, every: 1 }, // 顶几秒；刚穿过门几秒内、离门多近能踢；保安沿路多近；绕路多不到几米就绕；几秒撞一下
};
export const NAP = { run: 3, runSec: .5, ear: 8, bell: .8, stretch: 1.2, safe: 1.25, sec: 2 };  // 几米内跑多久会醒；几米内听得见 2 级响声；铃响后几秒醒；伸懒腰；他那只柜子多值几成；喊一声扣几秒
export const RULE = {                                          // F 的 TIER 以外、我补的
  clerk: { chase: 6, puff: 1.5, sec: 2, sacks: 2 },            // 追几秒、喘几秒、被看见扣几秒、放倒掉几袋
  shutter: { fall: .5 },
  dummy: { halfWall: .5, hum: 1.2 },
  dog: { runSec: .4, yawn: 1, give: 8, hold: 4, sit: 5, fetchR: 10 },
  fakeart: { tilt: 4 },                                        // 度
  duo: { help: 2, faster: 1 },
  belt: { warn: 3 },
  turns: { clear: .3 },
  scale: { again: 4, dialR: 4, take: .5 },
  gap: 1.5,                                                    // 同一条规矩多久内不连罚
};
/** 零碎点位（data/nooks.js）。长度单位：deal 那几行是格（1 格 = 2 米），其余是米、秒 */
export const NOOK = {
  deal: {                                                      // 每家：每晚几处 n [最少, 最多]；离车多远升一级 step（最远那处 = 1，写 0 = 从那一级起步）。越往后的银行货架越值钱，零碎也跟着贵，不然不值得弯那一下腰
    corner:  { n: [14, 16], step: [.36, .6, .84] }, savings: { n: [16, 18], step: [.16, .5] }, jewel:   { n: [16, 18], step: [0, 0, .42] },
    central: { n: [18, 20], step: [.15, .4, .66] }, museum:  { n: [18, 20], step: [0, 0, 0, .65] },   reserve: { n: [20, 22], step: [0, .24, .56] },
    mansion: { n: [13, 16], step: [.5, .68, .84, .95] }, mint:    { n: [13, 16], step: [.5, .68, .84, .95] }, port:    { n: [13, 16], step: [.5, .7, .86, .95] }, // 三处特殊地点（赌场 26 处够了，没有零碎）
  },
  gap: .95, wall: .3, same: 2.6, most: 3, room: 3, alarm: .8, cat: 1.7, // 离今晚的货和别的零碎至少几格；两件都是家具带的再加几格（家具会自己贴墙，挪开一点）；同一种至少隔几格；一晚同一种最多几处；一间房最多几处；离警铃按钮；离猫头门
  luck: [.22, .16],                                            // 每处掷一次：降一级、升一级的机会
  r: 1.2, reach: { free: .62, host: .72 }, y: { free: 1.25, host: 1.75 }, // 几米内够得着；体检和机器人站多远去拿；提示泡多高
  sec: { tap: .3, hold: 1.1, brief: 1.2, frame: 1.2, donate: 1.3, fish: 1.5 }, // 点一下的先花多久打开；按住的几秒
  each: .07, dear: .16, stay: 2.6,                             // 钞票一捆隔几秒飞进背包；值钱的一件；走出几米就算不拿了
  loud: { pig: 3, vend: 4, jbox: 3, crab: 3 },                                   // 一拿就响的扣几秒
  glint: { size: .62, up: .62, beat: 1.35, slow: 2.4, far: 17 }, // 闪光多大、多高、零碎几秒一闪、架子展柜几秒一闪、几米内才闪
};
export const TRUCK = { w: 2.3, l: 5.2, back: 1.8, max: 60 };
export const RELIC = {
  hold: .6, dockSec: .5, fly: .6, soundR: 14, sayCd: 1.2, night2: 1.5, night3R: 4,
  pot:     { how: 'arms', r: .5,  k: .95, every: .55, sec: .8, stun: 2, shields: 1 },
  parrot:  { how: 'arms', r: .5,  k: 1,   see: 8, sec: 2, cd: 6, hush: 5, hushCd: 2, lie: 7, lieR: 10, lieSec: 2 },
  cannon:  { how: 'push', r: .62, bump: 2, bumps: 3, fuse: 3, sec: 5, range: 8, half: 25, stun: 4, kick: 1.5 },
  chair:   { how: 'push', r: .62, big: 1, sway: 22, swayRun: 32, period: 2.2, stun: 2.5, cd: 5 },
  fish:    { how: 'arms', r: .5,  k: .9,  walk: 3.2, run: 1.6, pr: .7, life: 12, slip: 1.6, again: 6, glide: 2, loose: .5 },
  wax:     { how: 'arms', r: .5,  k: .85, tall: 1.5, hug: 3, lureR: 8, stare: 3 },
  jukebox: { how: 'push', r: .82, big: 1, gap: [18, 24], hiss: 1.5, song: 6, sec: 2, ear: 9, dance: 2, danceR: 5, danceMax: 2 },
  engine:  { how: 'push', r: .82, big: 1, v: 3.3, every: 1.2, pr: .55, life: 20, grip: .45, slip: 1.6, trail: 5 },
  piano:   { how: 'push', r: .82, big: 1, v: 4, bump: 1.6, sec: 2, ram: 3.5 },
  tumbler: { how: 'push', r: .62, period: 1.4, back: .8, daze: .3, rock: 4, rockR: 1.1, stun: 2 },
  dragon:  { how: 'shoulder', r: .62, big: 1, k: .88, tail: 2, turn: 140, sec: 3, stun: 2.2, cd: 1 },
  goose:   { how: 'arms', r: .5,  k: 1,   me: 6, slow: .4, sec: .5, them: 1.5, themR: 1.6, stun: 1.2 },
};

// 每晚开门前摆放的误差（格）。只沿柜边、墙边挪，留足推车的空当。
export const SHIFT = { till: .12, goods: .09, decor: .08, guest: .09, loose: .13 };
