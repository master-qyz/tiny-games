// 主线的数：第一单、大活、零号金库、回家、灯会、战书、撤离段长、二三档规矩
export const STORY = {
  easeMax: 2, easeQuiet: 10, easeGuard: 1,   // 大活失手后：最多放宽几次、每次安静时间多几秒、第一波少几个保安
  bigPay: 0.8,                               // 大活那晚普通货的收入约是平时几成（少一件镇店货，不用另外乘；给 pace.mjs 用）
  oldTier3: 0.5,                             // 老银行那晚是三档的机会
  oldRelic: 0.75,                            // 老银行那张卡：有几成机会专挑还有老物件没搬完的那家
  first: { quiet: 110, guards: 1 },          // 第一单：安静几秒、铃响后来几个
  variety: { first: 5, lesson: 4, relic: 3, job: 2, list: 1 }, // 换地方时先去没去成的特殊地点，再看新规矩、老物件、委托或特殊地点、不同货单
  repeat: 2,                                 // 连跑几单同一家，就把别的去处往前排
  pickFrom: 2,                               // 打完几单以后，只有一家银行也给两张货不一样的卡挑
  roadRetry: 1,                              // 大活装上车后撤离失手，当场重开几次
};
export const BIG = {
  open: 1.2, jaw: 0.9, gate: 12, grace: 6,   // 开猫头门按几秒、张嘴几秒、安静搬时离车多远必响（米）、它自己跑出去响的铃隔几秒来保安
  coin:    { r:.5, gate:4.5, top:4.3, acc:4, turn:330, skid:3, drag:.7, tip:{v:.4,t:3,wall:3.8}, up:.5, shove:2.2, flat:3, roll:6, slip:1, jolt:{r:2.8,sec:2} }, // gate 离车尾几米才响铃（没写的按上面那个）；skid 急拐时每秒慢多少；slip 刚滚出来几秒内扶不住；jolt 倒下时震坐下多大一圈、几秒
  bell:    { r:.45, v:3.4, need:{sack:1,cash:20}, leak:{walk:.02,rush:.05,bump:.2}, warn:.5, loud:.2, dog:2, helm:3 },
  eye:     { n:9, dark:12, knife:.5, take:.4, wrong:{t:10,max:3}, v:4.2, cone:6, blind:4, glare:2.5 },
  plaque:  { screws:4, screw:1.2, hear:5, v:3.6, still:.5, spot:2.5, read:2.2, block:{n:3,arc:120,stun:3} },
  whisker: { half:.8, v:3.8, turn:260, fit:18, sweep:{t:.35,r:1.3,stun:2.5,cd:3}, tings:3, bow:4 },
  paw:     { r:.78, v:2.3, every:6, tell:.7, reach:2.5, down:2.5, grab:6, slap:4, cling:.25, haul:1.5 },
};
export const FINALE = {
  miniPay: 0.4,                              // 小活收入是平时几成
  act1: { quiet:150, guards:2, wave:12, max:4 }, // 第一幕：安静几秒、第一波几个、之后几秒一波、最多几个
  show: 1.8, jaw: 1.2,                       // 猫头大门：六样真货亮完按几秒、张嘴几秒
  plate: { r:1, far:9.5, near:5, paddle:2, puff:.35, bridge:.9, wet:.42 },   // 踏板：砖落多近算压上、戴手套扔多远、空手扔多远、划一下快几倍、快几秒、桥搭几秒、保安在泡沫里剩几成速度
  keys: { stack:1.2, put:.25, one:.5 },      // 六把锁：全摞上托盘按几秒、一把一把插隔几秒、单把插几秒
  haul: { tie:.8, walk:3, near:2.6, hugs:3, tired:2, reach:3, tell:.7, down:2.5, pant:3.6 }, // 拖猫：套绳子几秒、绳子没绷直时人走多快、离坡脚几米能绞、每几个保安里一个专抓人、推开几回不干了、猫招手管几米、提前几秒抬手、摔几秒、推开一回喘几秒
  nap: { paws:3.9, chase:6, back:4 }, // 值班室：穿猫爪鞋最快几米每秒、醒了追几秒、多久又睡着
  act2: { every:16, max:4, v:2.0, friend:.15, jack:.3, cling:.25, wave:8, haul:3 }, // 第二幕：几秒来一个、最多几个、一人拖多快、每位街坊加多少、扒车每个慢几成、猫几秒招一下、绞上车几秒
  slow: { pool:.36, nap:{go:1.6,stop:1.2,v:1.9,slips:3}, knock:5, block:.44, chair:11, twin:1.2, lap:18 }, // 笨办法：趟水米/秒、呼噜走停、敲一只猫几秒、空手推配重、搬椅子、双开关间隔、巡逻一圈
  friend: 4,                                 // 店主帮忙从头到尾几秒
  act3: { top:.82, turn:.85, hurt:.5, heat:.9, heatDown:.12, heatMin:.5, paw:{every:3.2,early:.8,tell:.7,ds:2.4,dx:1.4}, bell:{range:40,hold:3.4,cd:6}, rocket:{max:3,r:30,slip:3},
    harsh:1.28, ease:.2, hp:150, slap:.18, stay:.12, back:.2, auto:10, wait:5.5, at:[-1.2, 2.5], fly:[5, 13, 19] }, // 警车撞得多重、每失手一次轻多少、车况按多少算、爪子落下/停住/收回几秒、几秒没叫过就自己来一辆、叫了最多等几秒、落点在拖板中心哪边、飞走的初速
  mini1: { top:.9, turn:.9, hurt:.6, heat:.5, harsh:1.25, hp:130 }, // 借拖车：最快几成、打方向几成、拖板蹭一下算几成伤、警车几成、撞得多重、车况按多少算
  mini2: { quiet:160, guards:1, every:14, max:3, speed:.92, still:.25, cam:1.1, snap:.6, near:9, hello:3.2 }, // 踩点：安静几秒、响铃后几个保安/几秒一个/最多几个/多快、站住几秒算在擦地、摄像头盯几秒露馅、按几秒拍一张、多近提醒、多近搭话
};
export const HOME = { v:1.8, back:1.2, crawl:1, idle:4, hoist:6, hush:2, fair:28, skipAfter:6 }; // 回家：往前开多快、倒车多快、没人动时多快、几秒没动就自己走、绞几秒、安静几秒、庙会几秒、几秒后能跳
export const LAMP = {
  dims: 2, issue: 3,                        // 一盏灯最多降几档；正灯每亮几盏出一期号外
  intro: 2,                                // 开头这几盏第一次没亮，换一家再回来试放宽的条件
  order: ['casino', 'crew', 'high', 'heavy', 'fly', 'loud', 'mansion', 'fine', 'hush', 'risk', 'mint', 'port'], // 先练一件事，再做同时限件数、限时间的。最后两盏另算
};
export const WAR = { ver: 3, keep: 20, close: .01, tal: [0, 1, 1, 2, 2, 3] }; // 短码版本、最多留几封、差多少算平手看用时、接战书那晚第 1–6 章每样技能给几级（照 tools/sim/grow.mjs 普通人的等级摊平）
export const ROADLEN = { trim: .82, chain: .65 };    // 撤离正文段缩到几成；连环劫里几成
export const TIER = {                        // 二、三档的规矩（2.8 节）
  clerk: { range:4.5, half:.42, v:1.6, pause:2 },              // 押钞员看多远、扇形多宽、走多快、到头背过身几秒
  shutter: { at:35, warn:5 },                                  // 安静时间过了几秒落、提前几秒闪灯
  dummy: { part:.2, min:2, sec:5 },                            // 几成是假的、至少几只、响几秒
  dog: { run:4, ear:8, v:6.2, slow:.5, shake:3, fetch:4 },     // 几米内跑动会醒、几米内听得见 2 级响声、跑多快、咬住你慢几成、甩几下、捡东西几秒
  fakeart: { part:.34, min:1, k:.05 },                         // 几成是假的、至少几幅、值几成
  tiles: { sec:5, cd:1.5 },                                    // 响几秒、同一片隔几秒再算
  duo: { gap:1.5, patrol:2.1 },                                            // 第二个离前一个几米、第四章双岗巡逻每秒几米
  belt: { v:1.1, flip:15, back:20 },                           // 带子多快、反转几秒、掉进回收口几秒后吐回来
  dark: { dim:.35, range:9, half:.3, glow:3 },                 // 暗到几成、手电多远多窄、你身边几米看得见
  domes: { up:3.2, down:2.4, warn:.6, sec:5, pinch:.6 },       // 升几秒、落几秒、提前闪、夹到响几秒、夹住几秒
  turns: { open:5, lap:.8 },                                   // 每道开几秒、两道同时开几秒
  scale: { limit:100, step:40, n:4, sec:6 },                   // 多重会响（heft）、一块配重抵多少、几块、响几秒
};

// 兔子带班。秒数按游戏时间，路线间距按银行里的米。
export const COACH = {
  height:2, shot:2.35, zoom:.68, pan:5, ready:.45, read:2.6, stamp:.75, warn:2.3, show:6, big:12, extra:23, late:19,
  tall:3, scoop:10, front:.85, aim:3.9, line:.8, near:1.05, spin:.7, sparks:8, shake:.25, rest:2.2, safe:2.4, slide:3, bounce:1.6, dodge:4.5, flash:5.5,
  trail:{ max:46, gap:.92, width:.92, turn:1.3, drift:1.25, tick:.35, r:.43, height:.14 },
  road:{ start:1, read:3.5, slow:.52 }, later:2, pause:1.6
};
