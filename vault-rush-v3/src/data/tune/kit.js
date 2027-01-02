// 口袋、价钱加成、响声、伙计、手艺、路上本事、今晚卡、连环劫。人物表叫 CREW（data/kit.js），这里的数叫 MATE，免得重名
export const KIT = {
  ground:-4.5, spare:-14, point:5, again:3, apart:.16, // 落地物、空地放置的动作优先级；找回指针秒数、同句间隔、两句最短间隔
  big:2, small:2, buttons:3, lendAgain:3, // 两大两小，三个道具键，隔几晚再借
  sets:3, nameMax:[8,16],      // 存几套；名字最长 中文字/英文字母
  jack:{ pri:-2, speed:1.3, seat:.35, v:3.6, atm:.82, safe:.82, piano:1.05, narrow:1.7, front:60, hit:1.5, stun:3.2, boxK:1.25, atmK:.8 }, // 推任何大件的速度倍数；支车几秒；手推车多快；三样的半径；多窄过不去；正面多少度内（一边）、多快能把扑过来的撞开、躺几秒；连柜子一起卖，比里面那件多两成半；大堂那台提款机里的钱是货单上那种的几成
  trailer:{ slots:2, hurt:1.2, save:.35, inv:1.5, back:8, dmg:3, slow:.35 }, // 总车位倍数；挨撞倍数；挡完最后一下剩几成车况；之后几秒不再挨；脱钩砸身后几米内的警车、几点伤；慢动作几秒
  twin:{ lines:2, cutR:.8, cutT:1.2, see:5, again:4 },   // 几根缆；保安离缆多近、割多久会断（米、秒）；多远的缆绳会被盯上；割断以后几秒内不再去割
  vacuum:{ r:1.6, rate:14, brick:2, sec:1 }, // 吸的半径（米）、每秒几捆、几捆压一块砖、每处早到几秒
  pair:{ face:.7, aim:2, quick:30, grab:2, crew:1.8, span:40, launch:62, clock:.28, light:.5, beat:.65, pitch:1.18, y:1.25, bits:9, say:1.35, hint:5, feed:2.1, catch:3.4, stride:2, wait:.34, bedGap:.08, spread:.32, fly:7, toss:8, roll:1.4 }, // 接力后快手秒数、收货、伙计、首次接力慢钟秒数（普通、用锅或弹走保安）、走钟倍率（一般、轻货），接货半径、碎货每几件接一件、集货等候和连弹间隔
  wok:{ first:12, ahead:1, pick:1.5, r:.64, near:1.4, place:.35, pour:.4, heavyPause:.28, cool:2.35, coolFull:[3.5,5.4,7.45], right:.4, jump:.5, feast:.8, room:8, max:40, show:10,
    cost:1.5, quiet:[1.8,2.3,3.4], hear:14, chase:6, kick:.62, foot:1.08, topple:.38, toss:7, cone:.38, lip:1.47, spring:.62, rebound:.53, puff:.13,
    fly:.6, per:.03, gap:.07, landGap:.075, arc:8, rise:.25, trail:.15, reject:.46, scatter:2.2,
    // 入锅散成扇面，末件落下才压到底。大件多坐一拍
    scoop:.19, scatterX:.83, heap:.29, stackY:.096, scoopArc:1.55, lift:1.28, small:.84, heavyScale:.85, turn:2.4, fold:.075,
    stop:.06, shake:.32, full:14, jumpY:.78, extra:1.65, sway:.43, flutter:.19, crush:.13, springMin:.065, launch:.58,
    airScale:1.7, turns:1.82, heavySpin:.26, bow:3.4, streak:.21, shade:.32, floor:.047, shadowAlpha:.34,
    // 镜头只借用一次偏移，不改玩家的前瞻。屏幕边沿按相机视锥留空
    cam:.18, farCam:.075, fadeZ:3, push:.25, back:.4, roomX:.72, roomZ:.57, frameTop:.67, pan:.78,
    receipt:.85, echo:.43, echoX:106, echoY:126, echoBow:58, stamp:.19, pop:.22, bigPop:.42, dip:.98, release:.18, bounce:.3, settle:2.1,
    curl:.12, catMax:.6, dive:3, catCam:.68, glint:.055, tail:1.65, roll:.32, ears:.32, twitch:.66, curlScale:.76, leap:1.18, paw:33, spread:1.1, peek:.7,
    guardLook:8, glance:.74, shoutY:3, kickAt:.63, boot:.18, tipAngle:1.83, overshoot:.56, flipY:.65, flipX:.76, flipHop:.62, tossUp:1.36,
    bubble:1.05, steamSize:.43, steamUp:1.56, steamSpeed:.3, heat:.7, red:.14, hiss:12, bubbleVol:.55, ping:.82, chime:.048, rattle:.45,
  },
  tramp:{ r:.95, reach:16, place:.45, stun:2, pops:4, ahead:1.2, pick:1.5, hop:3, prize:4, back:4,
    best:6, heft:80, first:8, top:.36, jump:4.8, high:2.25, flight:.75, tail:.95, limit:1.55, stride:.25, lesson:8, hint:4, line:.12, ring:.09 }, // 半径；弹进车最远；铺开几秒；弹飞保安晕几秒；弹几次保安就漏气；铺在面前多远；多近能收回；进不了车的弹出去多远、镇店货弹多远、保安弹回多远
  tray:{
    // 容量按背包小格取整。站稳或慢走、快走、冲刺每秒各几件；救盘时暂停
    capacity:[.5,.7,1], rate:3.5, walk:2, run:1, steady:2.3, notice:3200, short:1.2, again:3, full:-1,
    // 满盘负重、塔高额外负重、巡逻和镜头多看多远、重心偏移、撒落的横向速度
    heft:16, high:10, seen:.20, sway:.08, scatter:3.6,
    reach:1.5, sight:1.25, dock:25, lift:1.45, grace:.5, hit:3.1, range:8, width:.69, stun:4, ride:1.2, push:1.05, wake:.56, glide:5, hold:.6,
    // 层高（米）、横向放大，塔从盘面量起。门高从地面量，过一次只刮一把
    layers:36, cam:.15, tall:5.4, base:.83, door:2.2, scrape:3, duck:1.05, pinch:.32, clear:.55, ground:.17, wheelY:.24,
    raw:{ cash:.12, gold:.13, coin:.56, painting:.94, bond:.06, watch:.06, ledger:.1, diamond:.25, jewel:.26 },
    size:{ cash:[.158,1.7], gold:[.18,1.55], coin:[.47,1.14], painting:[.63,.72], bond:[.14,1.65], ledger:[.18,1.65], watch:[.15,1.85], diamond:[.36,1.45], jewel:[.38,1.5], brick:[.26,1.2], junk:[.26,1.2] },
    // 转向时留下旧速度，起步轻，急停、掉头重。过线以后给半秒追到重心底下
    drag:3.1, start:.21, inertia:.079, gain:.044, max:.30, save:1.7, pushStick:.24, brace:.22, warn:.62, lean:.56, lag:12,
    hop:.23, arc:.68, tip:.33, bounce:.82, wait:1.05, shake:.28, stop:.075, pin:.32, pitch:.74, rise:.047, limit:2.25,
    // 花色货往外探，纸钞错开半捆。层高的换算只给画面用
    stagger:.17, scatterSeed:17.4, reachOut:.28, twist:.68, twistStep:2.4, spread:.11, ripple:.12, turn:.24, accent:1.24, fan:.48,
    jumpTime:.2, arch:.22, archY:.22, hopY:1.23, swell:.44, squash:.19, spring:.14, settle:.12,
    stepAt:15, every:5, feet:[1,1.24,1.5,1.96], toes:[0,.085,.043,.052], stride:[1,.72,.61,.42], face:['grin','scream','heave','splat'],
    effort:.14, tiltHead:.36, grab:23, strain:.79, slow:.75, flare:32, thump:.12, shock:.3, scatterY:.86, scatterX:.46, scatterT:.39,
    cheer:10, louder:1.65, word:.46, wordScale:.28, wordX:142, wordY:56,
    slide:.42, draw:.86, pull:1.3, pluck:.04, sag:.085, unloadStart:.13, unloadEnd:.036, speedUp:.84, ding:.84, unloadRise:1.3,
  },
  skates:{ speed:1.35, glide:6, sway:1.35, bump:5, brake:.55 }, // 速度；松手滑几米；晃；撞墙多快算一声响（米/秒）
  hammer:{ wind:.45, down:.12, numb:.5, sec:5, r:5, ahead:1.75, snap:1.25, stun:3, push:8, lift:4, stop:.08, shake:.96, scrape:.12, loss:1, // 举锤、落锤、手麻、扣钟；半径、落点、吸附柜心；眩晕、击退、腾空、顿帧、震动、擦火间隔、掉秒牌亮多久
    pick:.9, line:.46, gap:.5, row:9, front:.68, air:.47, arc:1.6, roll:.85, double:.32, charges:3, stick:1.6, fuseR:4, // 收货距离、第一件离脚多远、间距、每排最多几件、横排往前挪几米、飞多久、多高、滚速；双击间隔、爆竹上限、贴多远、波及半径
    wind3:1.2, range:14, width:1, assist:.42, recoil:2, kick:.23, // 礼花筒蓄力、射程、半宽、朝车尾校正的弧度、后坐距离和时间
    pose:{ toe:.14, heel:.56, lean:.65, stretch:.16, crouch:.09, reach:1.95, swing:2.05, side:.36, near:.1, turn:.65, back:.24, bury:.45, pull:.33, glint:.14, flash:.39, breath:.2, puff:.045, fuse:.24, burn:.055,
      hop:.52, jump:.34, wait:.06, travel:.17, rattle:.052, tremor:56, door:.13, step:.038, fold:.48, hang:1.5, sway:13, bent:.32, spin:.48, hatSide:.29, hat:7.6, stars:1.55, blast:.07 },
    loot:{ cap:24, stacks:10, beat:.036, size:1.78, land:1.27, high:2.84, low:2.22, spread:2.17, wide:3.8, out:1.26, fan:2.45, turns:1.45, bounce:.19, spring:.31, roll:.27, hop:.083, pitch:.78, rise:.084, loud:.66,
      collect:.29, pull:.055, faster:.91, pause:.52, tip:.68, reach:1.28, up:.12, limit:2.27, bass:.78, gain:.095, fade:.72, pitchMax:2.25, lift:8, offset:9, stagger:.035, drift:.28 },
    burst:{ scars:6, blocks:152, gems:18, crack:.12, radius:3.12, travel:.32, wave:.47, ground:.063, flashY:.65, beat:.08, light:5, scale:.8,
      smoke:24, dustLow:12, speed:14, start:.68, dust:{ size:.65, speed:1.1, up:.66, life:.52, alpha:1.5 }, sparks:34, sparksLow:14, spark:{ size:.18, speed:7, up:4.5 },
      flare:.31, rays:15, raysLow:8, ray:.74, long:.99, thick:.082, glow:5.1, stones:6, small:3, near:.59, far:1.22, pearl:.1, gem:.257, shine:1.45,
      stars:7, top:.4, thump:{ rate:1.22, vol:.65 }, glint:{ speed:1.8, up:1.75, size:.59, life:.36 }, glass:14, glassLow:6, pane:{ speed:6, up:4.9, size:.49, spread:1, life:.95, color:'#96f4ff' }, bills:9, billsLow:4, notes:{ speed:8.2, up:5.65, size:.74, life:1.65, spread:1 },
      debris:1.46, bricks:31, bricksLow:16, chunk:.57, crumble:.89, drop:.43, fly:.67, edge:.97, scatter:3.5, fall:.52, throw:3.8, height:1.77, brick:.31, crumb:.126, powder:{ speed:3.3, up:1.7, size:.5 }, split:{ vol:.6, rate:.76 },
      jet:28, ribbon:81, ribbonLow:42, muzzle:1.52, stride:.42, paper:6, paperLow:3, stream:{ size:.4, up:3, speed:5, spread:.85, life:1.48 }, burn:{ speed:2, up:1.6, size:.18, life:.28 },
      tail:14, linger:.77, twist:2.2, whirl:14, coil:.86, tape:.34, strip:1.25, satin:2.75, fume:.94, puff:.061, hat:1.82, soot:{ speed:.41, up:1.47, size:.57, life:.84, color:'#544d60' },
      boom:{ vol:.78 }, bang2:{ rate:1.45, vol:.9 }, bang3:{ rate:1.1, vol:1 }, fuse:{ rate:1.22, vol:.6 }, gulp:{ vol:.82, rate:.81 }, gleam:{ rate:1.5, vol:.7 } },
  },
  horn:{ place:.5, live:15, pick:1.2, uses:2, cd:1.1 }, // 空地按几秒、管多久、捡回距离、最多放几次、最短喊话间隔
  cape:{ r:8, wind:.35, lock:.6, cd:10, stun:3, side:1.2, dash:7.5, near:.95, rush:1.4, carry:1 }, // 多远的都引；举多久；定住多久；冷却；冲过头摔几秒；红布点离人多远；冲多快、离布多近算冲过、最多冲几秒；抱着货一晚能甩几次
  hoodie:{ sec:6, run:5.2, tripR:1, tripT:2.2 },   // 引几秒；跑多快；多近被绊一跤、多久才会再绊
  paws:{ swap:1.6, delay:4, n:1, step:.15 }, steth:{ listen:1, pins:1, icons:3, r:8, reach:1.9, hear:2.6, duck:.4 }, uniform:{ blown:10, near:1.2 }, // 换货几秒、垫子撑几秒、几只沙袋、脚步几成响 | 听几秒、少几个销、几样、多近的响声听不清、离门多远能听；停下来几秒内还记得听到哪；听的时候场里几成响
  roadster:{ slots:.55, top:1.12, hurt:.8 }, loupe:{ n:3, rooms:2, see:3 },      // 几处真品、至少分在几间、几米内有闪光声
  whistle:{ door:2.2, pile:3, area:4, focus:20, speed:1.2, cd:3, chase:10, hug:4 },
  flash:{ r:6, stun:4, cams:5, camExtra:2, fly:0.32, n:1 },
};
export const PRICE = {
  chain:{ step:.06, max:.30 }, // 连中的加价与封顶
  greed0:1.2, greedStep:.1, greedEvery:15, greedCap:1.6,        // 普通安保加价（钟走完以后）
  tickPre:.88, tick0:1.4, tickStep:.2, tickEvery:10, tickCap:2.6, // 赌徒怀表
  ghostStep:.06, ghostEvery:10, ghostCap:.60,                   // 没来过
  real:1.6, rest:.92, smash:.65, cheer:1.25,                    // 真品 / 其余 / 砸出来的 / 喝彩
  hoop:.25, bankShot:2, breath:.60, through:.40, perfect:.10,   // 投进车；打板把投篮奖翻几倍；一口气；让一让；完好无损
  close:1.05, roadster:1.08, few:1.10, fewMax:24, token:.125,   // 差一点；小跑车；少而精、几件以内；一枚金虎币算几件（别的都算一件，老物件不算）
  fake:.05,                                                     // 假画值几成；四种加价都不给它算
  takeCap:3.2, loadCap:.90, itemCap:4.0,                        // 三道封顶
};
export const NOISE = { big:5, loud:2,                           // 原始秒数到多少算巨响 / 大声
  lv:{ slip:1, drop:0, bump:2, glass:3, hammer:3, blast:3, vacuum:1, laser:3, spotted:2, ride:2, ram:1, fakebox:2, tile:2, dome:2, scale:3, wake:2, relic:0 }, // 0 = 按秒数算
  paws:['slip','drop','bump','glass','ride','ram','relic'],         // 软垫盖得住的
  horn:[] }; // 喇叭只改声源，没有任何响声能免扣秒
export const MATE = {
  rabbit:{ cap:[5,7,9], step:.13, speed:3.9 }, bear:{ gold:[2,3,3], sack:[1,1,2], step:.40, speed:3.3 },
  raccoon:{ cap:[4,4,5], sec:[9,7.5,6.2], speed:3.7 }, hacker:{ flips:[2,2,3] },
  driver:{ hurt:[.8,.8,.75], near:[1.1,1.1,1.15] }, lvSpeed:.05,
  scareR:1.7, scareT:3.5, calm:9, stuck:1.2, wait:1.5, united:1.2,
  small:5, late:8, fall:.8, crouch:2, dash:[12,1,2],           // 棕熊一趟捡几件零碎；留给玩家的真品排后多少米；被掀翻趴几秒；抱完腿蹲几秒；抱腿冲过去：几米以内、几秒、更远几秒
  focus:{ gold:3, cash:6, sack:1, speed:1.4, r:4 } };           // 哨子叫来搬一片时：别人搬几根金条、棕熊抱几捆钞票、浣熊扛几袋、快多少、多大一片
/** 七块招牌（一条心在 MATE）：空心球的货占几成车位；一口气至少几件、几件放彩纸；趁乱快多少、几秒；喝彩几秒；少而精卷画几秒（占背包几格是 LOOT.painting.roll）；让一让多快就能撞翻保安、躺几秒 */
export const SIGN = { net:{ slots:.6 }, breath:{ need:8, party:20 }, chaos:{ k:1.3, sec:8 }, ole:{ sec:10 }, few:{ roll:.6 }, through:{ v:1, stun:4.5 } };
export const SKILL = { slide:{ need:400, n:10, r:2.6, v:4, t:.45, up:.5 }, brick:{ need:120, v:14, stun:3 },
  bank:{ need:40 }, spree:{ need:40, run:2 }, ride:{ need:12, v:3.2, keep:.4, push:4.6, drag:.35, steer:25, stun:4, lose:.05, sec:3 } };
export const ROAD = {
  net:{ cloud:5, slip:6 }, breath:{ lat:17, hold:.5, cd:6, lose:.004, dmg:2, back:[4,25] }, chaos:{ back:20, dx:3, dmg:1, every:.5 },
  ole:{ near:2, gap:1.8 }, ghost:{ delay:8 }, few:{ hw:.12, hl:.2, cans:1 }, through:{ dmg:2, self:.5, mass:3.4, slow:.12, gap:2.5 },
  united:{ every:6, per:.8, min:3, slip:2.5, range:[6,24] },          // 一个伙计几秒扔一样、每多一个快几秒、最快几秒；打滑几秒；砸身后几米到几米的
  rain:{ grip:.86, slipP:.25 }, market:{ share:.14 }, roadwork:{ share:.14, lose:.03, dmg:6 } };
export const DEAL = {
  chance:.5, again:.4, recent:.7, maxRow:2, tries:8, warn:3,      // 突发真发生的机会；同上一单、近两单的减权；最多连几单同货单；委托撞上相克的重抽几次；预告几秒
  pay:{ twotrips:.5, twelve:.6, forty:.5, silent:.3, encore:.4 }, // 奖金 = 几成正常收入
  floor:{ twotrips:.30, twelve:.35, forty:.25, silent:.40, encore:.05 }, // 至少装回几成正常收入才付
  safe:1.3,                                                      // 出“十二件”之前先量：全场最贵那几件要有门槛的几倍
  trips:2, tripR:6, tripGap:4, pieces:12, rush:40,               // 几趟；离车几米算走开；连扔几秒内算同一趟；几件；几秒
  blackout:{ at:[.35,.60], sec:10, dim:.15, see:1.5 },           // 在安静时间的几成处；几秒；亮度；巡逻看几米
  sprinkler:{ at:.55, sec:20, glide:3, vmax:1.25, brake:.4, sway:1.25, slip:.35, fall:1.6, fog:.5 },
  armored:{ at:.40, cash:.18, max:60, r:5, chase:8, noise:3 },   // 现金占正常收入几成、最多几捆；押运员看几米、追几秒
};
export const CHAIN = { max:4, open:'big4', repair:.7, bonus:[0,.1,.2,.3], cards:3 };   // 不回家连环劫：最多几站；第几次大活以后开（BIGJOBS 的次序）；两站之间修几成；第几站多给几成；三选一

// 超载。格数按车厢算，堆得越高越沉（车顶占比的 curve 次方），满顶时的减速和转向惩罚最多是满厢的 slow 倍。
export const OVER = {
  inside: ['statue','jewel','watch','ledger','diamond','bond'], // 金像和柜里的货先放车厢，往上挪的那一批得比它便宜
  chapter: 2, slots: 1, slow: 1.35, curve: 3, keep: .85, tip: 3200,
  // tools/sim/over.mjs：同样的牌只改车位，车位指数；各行第 2–6 章 fair 装备收入比（没列的约等于一）。
  exp: .10, gain: { savings:[1.067,1.064,1.012,1.002,1], jewel:[1.004,1,1,1,1], central:[1.425,1.327,1.117,1.065,1.017], museum:[1.164,1.128,1.011,1.002,1], reserve:[1.368,1.266,1.119,1.091,1.027] },
  light: 1, heavy: 3, turn: 32, land: 10, hard: 1.32, reset: .6, hit: 3, // 轻重各掉几件；急转的横加速度、落地速度、重摔倍数、回正后再判、撞击门槛
  tire: .115, sink: .062, kick: 1.5, shake: .12, lean: .25, bump: .09, spring: 9, cam: 1.55, outAim: .29, outZoom: .095, dock: -2.4, near: 3, far: 6,
  fly: { speed: .81, lift: 2.5, spread: 3.2, spin: 7, life: 2.5, bounce: .58, touch: .38, radius: .32, cap: 12 },
  pile: { high: 2.05, min: .48, width: 1.98, depth: 2.7, gap: .035, cord: .043, scale: 1.8, show: 32, stretch: 1.7, row: .36, twist: 23, yaw: .16, pitch: .24, roll: .08 },
};
