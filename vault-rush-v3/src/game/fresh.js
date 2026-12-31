// 空档长什么样。读：所有人。写：只有 src/game/* 里的函数，写完由 State 发 state.bus 事件。
// 加字段：先写需求单，由值守改这里和 save.test 的样本；已经发布以后还要 SCHEMA+1，并在 save.js 的 MIGRATE 里写怎么升。
// 发布以后这里的默认值也不许改：存盘时会丢掉和默认一样的字段（save.js 的 slim），默认值一变，老玩家没动过的东西会悄悄跟着变。
export const SCHEMA = 4;            // 存档结构版本。改了结构就 +1，并在 save.js 的 MIGRATE 里写怎么升
export const fresh = (now = Date.now()) => ({
  app: 'vault-rush-3', v: SCHEMA, rev: 0,   // rev：每存一次 +1，用来认出“别的标签页存得更新”
  seed: Math.imul(now ^ (now / 2 ** 32 | 0), 0x9e3779b1) & 0x7fffffff,      // 整个存档的总种子：今晚卡、发牌、街上每天的小变化都由它派生
  born: now, last: now,
  cash: 0, earned: 0,                       // 现在的钱；一辈子到手的总数（只给统计和庙会看）

  gear: { backpack:0, gloves:0, exo:0, shoes:0, jammer:0, flash:0, vest:0, cargo:0, engine:0, armor:0, tires:0, nitro:0 },   // 装备和货车各几级（data/gear.js）
  xp: 0,                                    // 一辈子的经验。几级、还剩几点技能点都由它现算（game/level.js）
  tal: { power:0, combo:0, arm:0, apprais:0, calm:0, stall:0, luck:0, escape:0, drift:0, near:0, outlaw:0, insure:0 },       // 十二样技能各几级

  street: {
    loan: null, returned: {}, // 正借着的大家伙，哪一晚还给了哪家店
    shops: { garage:1, noodle:0, tea:0, grocer:0, barber:0, laundry:0, gallery:0, club:0 },        // 0 没开，1–3 级
    plaza: {},        // 摆出来的：{ lamp:{ at:0, on:12 } }  at 选了第几个位置，on 第几单回来揭的幕。特殊地点送的、搬回来的也记这里
    build: [],        // 付了钱、等下一单回来揭幕：[{ k:'shop'|'plaza', id:'tea', to:1, at:0, on:7 }]
    show: [],         // 揭幕和到货的演出队列，演一条删一条。演到一半关网页，下次接着演。每条的样子见 game/settle.js 头上
    snap: null,       // 上一单的样子，给小票、头版和街坊反应，字段见 game/settle.js
    owe: 0,           // 欠王婶的开张钱，下一单结算先扣
    idle: 0,          // 连着几单街上没有工地。到了 ECO.help 那几单又卡在修街上，街坊就自己动手
    bought: {},       // 上一单以后买了什么：{ 'gear:backpack': 2 }，值是买之前几级。下一单出门、进场时报一声“新背包”，结算时清掉
    visit: 0, tier: 1, news: [], once: [], fest: 0,   // 由 game/street.js、news.js 写：第几次回街；演到第几档；最近 8 期头版；登过的一次性标题；办过几次庙会
  },
  relics: { heard: {}, home: {} },          // 听到过几晚 { pot:2 }；第几单到家 { pot:9 }
  lamps:  {},                               // 灯会十盏：{ fly:71, casino:80 }

  places: {},         // { corner:{ runs, wins, best, jack } }  去过几次、得手几次、最多一次赚多少、镇店货拿到过几件。档位不存在这里，由 game/story.js 推
  story: {            // 主线，game/story.js 写
    ch: 1,            // 现在第几章 1–7；8 = 结局以后
    seen: {},         // 教过的规矩与小新鲜 { cover:1, 'ev.rain':14 }，值是第几单
    got: {},          // 六件金猫部件第几单到手 { coin:9 }；进下一章 = 拿到这章的那件
    ease: {},         // 大活失手过几次 { bell:1 }，最多放宽两次
    staff: [],        // 来投奔的员工 id，按先后：teller guard sales clerk guide smith
    finale: { act:0, minis:[], shots:[], fails:[0,0,0], friends:{} },   // 零号金库：到第几幕（1|2|3，4 = 三幕都过了正在回家）、做完哪几单小活、拍过的关口、各幕失手几次、谁来帮忙
    lampDim: {},      // 灯会：哪盏的目标降过几档 { fly:1 }，最多 2；亮了就删
    home: 0,          // 金猫回家是第几单，0 = 还没
    ended: false,     // 结局演完了
  },
  wars: [],           // 战书，最多 20 封，game/war.js 写
  recent: [],         // 最近 5 单里能写成战书的短码（`settle` 里 `canWrite(run)` 为真才推；七批以前一直是空的）。不存这个，关一次网页“写战书”就没东西可写
  special: { open: [], done: {}, n: 0, card: null, kept: null, last: null, seed: 0 },   // game/special.js 写：开了哪几处；去成几次；离下一张卡还差几单；手里那张（存地点 id，'casino'）；被新地点顶掉、去完要还回来的旧卡（也是地点 id）；上次去的；手里那张的种子

  kit:   { cur: 0, sets: [{ name:'', items:[], crew:[], seat:'rabbit' }, null, null] },            // 口袋与三套配法，game/kit.js 写
  skill: { n: { scoop:0, stack:0, hoop:0, box:0, push:0 }, has: [] },                              // 五招手艺，game/skills.js 写
  night: { no: 0, hist: [], cards: null, quits: 0 },                                               // 今晚两张卡、近几晚的货单，game/night.js 写；quits 这副牌中途退出过几次
  chain: null,                              // 连环劫进行中 { n:第几站, temp:[临时道具], used:[去过的地点], step }，game/chain.js 写
  hand:  { last: {}, cut: {} },             // 每家上一晚镇店货在哪间 { savings:'r2' }、上次断的是哪处 { savings:'front' }，settle 写
  out:   null,                              // 出门了还没回来：{ no, card, chain, at }，settle.js 的 depart 写。开机时还在，说明上一单中途关了

  stat: {
    runs:0, wins:0, busts:0, quits:0, secs:0,
    loot:{}, hoops:0, bestStack:0, boxes:0, art:0, jack:0,           // 各种货装了几件；投篮；最高金塔；开箱；完好的画；镇店货几件
    near:0, jumps:0, trains:0, leaps:0, close:0, bestHaul:0,
    pay: [],                                                         // 最近 40 单 [章, 地点号, 档, 到手, 秒, 手气]，调经济只看这个。手气 = 到手相当于几把尺子、再除以当时的装备有多强，失手记 0；老存档没有这一格
  },
  seen: {},           // 见过的教学与提示 { cover:1, 'kit:wok':1 }，值是第几单。'got:<道具>' 另有意思：没有 = 到手了还没跟他说过，1 = 弹过卡，2 = 道具页上看过（street/ui/found.js 写，旧存档第一次回街补）
  look: { hood:'red', gift:0 },             // 帽兜颜色 red|old|gold；玩过前两版送的纪念帽兜：0 没有 1 该送 2 送过了
});
