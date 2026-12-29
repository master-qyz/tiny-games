// 四处特殊地点的地图：吞金乐宫 / 董事长的豪宅 / 吞金印钞厂 / 吞金港。
// rows / fill / loot / props / cams / lasers / patrol / people / alarm / emblem / sign / claims 的写法和第二版 heist/maps.js 文件头完全一样，
// 家具名里 tiger bed press cbox… 这些是这次新增的，尺寸在本文件底部 NEW_FURN，模型在 art/special/。
//
// 探图、断路用的字段照同目录 banks.js 的写法：
//   rooms    盖蓝图的房间 [{ id, name:[中,英], r:[左格,上格,右格,下格], at:[字写在哪], zone, doors:[{ id, at:[左格,上格], n, side, kind }], deep:true 最深处放镇店货 }]
//            特殊地点不发房间牌：没有 spots / rest，货就是 loot 里写的那些，落在哪间算哪间（货的中心点在 r 里）
//   rows 里的 'w'  平时是墙、断路后弹开的口，进 Grid 前换成地面字符
//   windows  银行的 window 只有一个口，这里都有两个，所以写成数组 [{ id, name, room, at:[左格,上格], n, dir:'h'|'v', cart:推车过得去 }]
//   cuts     能落卷闸的口 [{ id, name, at, n, dir, exit, open:[断了以后弹开哪几个 windows], guard:守门的站哪个口 }]
//   cracks   有裂缝的墙，定向炸药能炸开 [{ id, at, n, dir }]
//   people 里的 out:[cx,cz]  进场时跑到院子里看演出的客人（赌场）
//   nooks    单独摆的零碎点位的候选，写法同 banks.js（赌场没有）；家具自己带的不用写，HOST 里标了 ask 的要在那件家具上写 { nook: 1 }，不要它带就写 { nook: 0 }。每晚从候选里抽一部分
//   spots    镇店货能摆的位置 [[cx,cz],…]，每晚按种子挑一个；loot 里的 trophy 写的是第一个
// 每处自己的机器单独一段（tigers / doll / press / crane…），只有那一处的插件读它。
// 本文件只有纯数据，node 里能直接 import；核对脚本 tools/map/audit.mjs。
// 没写的字段（rooms 的 lid、cracks 的 n、windows 的 n / dir / name）由 maps/index.js 的 fillMap 补。

import { L } from '../../i18n.js';

export const CASINO = { // 吞金乐宫：前半是老虎大厅，左右各一间盖着的房夹着门厅；账房在最里面，两个门
  rows: [
    ',,,,,,,,,,,,,,,,,',
    ',,,,,,,,,,,,,,,,,',
    ',,,,,,,,V,,,,,,,,',
    ',,,,,,,,@,,,,,,,,',
    '##w####...####w##',
    '#;;;;#.....#::::#',
    '#;;;;#.....#::::#',
    '###;##.....##:###',
    '#...............#',
    '#...............#',
    '#...............E',
    '#...............#',
    '#...............#',
    '#...............#',
    '%%:%%%%OO%%##;###',
    '%::::::::::%;;;;#',
    '%::::::::::%;;;;#',
    '%::::::::::%;;;;#',
    '%%%%%%%%%%%%#####',
  ],
  fill: { cash: 40, gold: 12, till: 8, cart: 12, coins: 3 }, swap: 'tower',
  // 八只虎：2×4，全部面朝镜头（和效果图一致）。a 是看起来歪多少（弧度）。前四只是左边一群，后四只是右边一群
  tigers: [
    { at: [3.7, 9], a: 0.3 }, { at: [5.95, 8.55], a: 0.3 }, { at: [3.8, 10.95], a: 0.3 }, { at: [6, 10.35], a: 0.5 },
    { at: [12.3, 9], a: -0.3 }, { at: [10.05, 8.55], a: -0.3 }, { at: [12.2, 10.95], a: -0.35 }, { at: [10, 10.35], a: -0.5 },
  ],
  loot: [
    ['cart', 6.35, 6.0, 1], ['till', 2, 12.75, 0], ['till', 3, 12.75, 0], ['cash', 15.6, 12.7, 3, { n: 24 }], ['coins', 13.9, 13.5], ['sack', 9.6, 12.4], ['cart', 14.8, 8.1, 0],
    ['cash', 3.95, 4.5, 0, { n: 24 }], ['cash', 0.5, 6.05, 1, { n: 24 }], ['till', 4.0, 6.0, 0], ['coins', 1.6, 6.45],
    ['cash', 12.45, 4.5, 0, { n: 16 }], ['coins', 15.3, 5.2], ['coins', 15.3, 6.4], ['sack', 11.95, 6.4],
    ['gold', 0.5, 16.2, 1, { n: 6 }], ['cash', 3.5, 14.5, 0], ['box', 9.8, 14.5, 0], ['cash', 3.3, 16.6, 0, { free: 1 }], ['cash', 5.7, 16.9, 0, { free: 1 }], ['gold', 10.5, 16.3, 3, { n: 6 }], ['trophy', 8.7, 17.0], ['cash', 0.5, 17.2, 1, { n: 24 }],
    ['safe', 15.5, 16.6, 3], ['case', 12.35, 16.6], ['art', 14.7, 14.5, 0],
  ],
  props: [
    ['tiger', 3.7, 9, 0, { a: 0.3 }], ['tiger', 5.95, 8.55, 0, { a: 0.3 }], ['tiger', 3.8, 10.95, 0, { a: 0.3 }], ['tiger', 6, 10.35, 0, { a: 0.5 }],
    ['tiger', 12.3, 9, 0, { a: -0.3 }], ['tiger', 10.05, 8.55, 0, { a: -0.3 }], ['tiger', 12.2, 10.95, 0, { a: -0.35 }], ['tiger', 10, 10.35, 0, { a: -0.5 }],
    ['stagetruck', 3.2, 1.4, 0], // 草台班子的演出车，停在院子左边演到散场
    ['pillar', 5.95, 7.1], ['pillar', 10.05, 7.1], ['rope', 7.05, 5.9, 1], ['rope', 8.95, 5.9, 1], ['plant', 5.9, 5.0], ['plant', 10.1, 5.0], ['plant', 0.7, 8.0], ['plant', 15.45, 9.0], ['plant', 15.4, 13.6], ['plant', 0.65, 13.55],
    ['rsofa', 8.0, 12.45], ['counter', 2, 12.75, 2], ['counter', 3, 12.75, 2],
    ['bar', 4.0, 6.0, 0], ['bottles', 0.5, 5.05, 1, { k: 0.8 }],
    ['rack', 15.6, 5.8, 3, { k: 0.4 }], ['mirror', 11.55, 5.6, 1],
    ['counting', 6.9, 15.9, 0], ['cage', 4.55, 16.6, 1], ['trolley', 9.7, 17.4, 0], ['crates', 0.6, 15.05],
    ['boss', 13.8, 17.0, 0], ['plant', 12.3, 17.5],
  ],
  cams: [[15, 13, 'W', 46, 8], [1, 8, 'E', 40, 9]], lasers: [],
  patrol: [[[1.4, 8.2], [6.9, 8.0], [9.1, 8.0], [14.3, 8.9], [14.8, 10.3], [11.2, 9.8], [8, 11.2], [4.8, 9.8], [1.2, 10.4]]],
  rooms: [
    { id: 'lounge', name: ['酒廊', 'Lounge'], r: [1, 5, 4, 6], at: [2.5, 5.65], zone: 'near', doors: [{ id: 'hall', at: [3, 7], n: 1, side: 'S', kind: 'arch' }] },
    { id: 'stage', name: ['后台', 'Backstage'], r: [12, 5, 15, 6], at: [13.5, 5.65], zone: 'near', doors: [{ id: 'hall', at: [13, 7], n: 1, side: 'S', kind: 'arch' }] },
    { id: 'count', name: ['账房', 'Counting Room'], r: [1, 15, 10, 17], at: [5.5, 16.65], zone: 'deep', doors: [{ id: 'back', at: [2, 14], n: 1, side: 'N', kind: 'door' }, { id: 'round', at: [7, 14], n: 2, side: 'N', kind: 'round' }], deep: true },
    { id: 'boss', name: ['经理室', "Manager's Den"], r: [12, 15, 15, 17], at: [13.5, 16.65], zone: 'deep', doors: [{ id: 'hall', at: [13, 14], n: 1, side: 'N', kind: 'door' }] },
  ],
  windows: [{ id: 'lounge', room: 'lounge', name: ['酒廊的窗', 'Lounge window'], at: [2, 4], n: 1, dir: 'h' }, { id: 'stage', room: 'stage', name: ['后台的门', 'Stage door'], at: [14, 4], n: 1, dir: 'h' }],
  cuts: [
    { id: 'front', exit: true, name: ['正门', 'Front door'], at: [7, 4], n: 3, dir: 'h', open: ['lounge', 'stage'], guard: 'stage' },
    { id: 'vault', name: ['账房圆门', 'Vault door'], at: [7, 14], n: 2, dir: 'h', open: ['lounge'], guard: 'front' },
  ],
  cracks: [{ id: 'count-boss', at: [11, 15], n: 1, dir: 'v' }],
  spots: [[8.7, 17.0], [7.7, 17.2]],
  people: [
    { role: 'teller', at: [2.5, 13.35], face: 'N', hide: [1.3, 13.4] }, { role: 'clerk', at: [9.6, 6.2], face: 'W', hide: [6.2, 6.6] },
    // 客人按先后取，中档画质请 5–6 个、低档 4 个：要跑到院子里看演出的（out）排前面，少请几个也还有人跑
    { role: 'guest', at: [7.2, 9.2], face: 'W', hide: [6.6, 13.4], out: [4.9, 3.1] }, { role: 'guest', at: [11.2, 9.4], face: 'W', hide: [10, 13.4], out: [1.2, 3.0] }, { role: 'guest', at: [8.9, 11.4], face: 'E', hide: [9.7, 11.6], out: [5.6, 2.8] },
    { role: 'guest', at: [2.4, 9.6], face: 'E', hide: [0.9, 9.2] }, { role: 'guest', at: [13.6, 9.9], face: 'N', hide: [15.2, 11.2] },
  ], alarm: [2.5, 12.75, 0],
  sign: L('吞金乐宫', 'THE GULP'), emblem: [8, 9.6, 1.95],
  claims: { routes: { 账房: [6.5, 15.4, 2], 经理室: [13, 15.4, 1], 酒廊: [3, 6.5, 1], 后台: [13, 6.4, 1] }, empty: 4.5, pairs: ['cash'] },
};

export const MANSION = { // 董事长的豪宅：月下花园 → 门厅 → 长走廊 → 主卧。没有钟，看天色
  rows: [
    ',,,,,,,,,,,,,,,,,,,',
    ',,,,,,,,,,,,,,,,,,,',
    ',,,,,,,,V,,,,,,,,,,',
    ',,,,,,,,@,,,,,,,,,,',
    ',,#####...#####w###',
    ',,w;;;#...#;;;;;;;#',
    ',,w;;;#...#;;;;;;;#',
    ',,#;;;;...;;;;;;;;#',
    ',,#;;;#...#;;;;;;;#',
    ',,##;##...###;#####',
    ',,#...............E',
    ',,#...............#',
    ',,##;####;;###%%:%%',
    ',,#;;;;#;;;;;;%:::%',
    ',,#;;;;#;;;;;;%:::%',
    ',,#;;;;;;;;;;;%:::%',
    ',,#;;;;#;;;;;;%:::%',
    ',,############%%%%%',
  ],
  fill: { cash: 16, gold: 5, till: 8, cart: 8, coins: 2 }, swap: 'art',
  bed: [10.6, 16.02, 0], doll: { at: [10.6, 14.6], r: 0.7 }, snore: [10.6, 16.5], // 床头朝镜头，脸看得见；套娃柜在床脚。loot 里没有 trophy，最后那垛 pallet 就是替套娃柜占着位置的，豪宅插件开场把它换掉
  loot: [
    ['safe', 5.35, 5.1, 3], ['cash', 5.5, 8.2, 3, { n: 12 }],
    ['art', 12.4, 4.5, 0], ['cart', 14.4, 8.2, 0], ['case', 17.2, 8.0],
    ['case', 5.5, 13.6], ['coins', 6.3, 16.3], ['cash', 2.5, 15.6, 1, { n: 12 }],
    ['gold', 17.4, 13.6, 3, { n: 5 }], ['gold', 17.4, 15.8, 3, { n: 5 }], ['box', 14.6, 15.0, 1], ['coins', 15.2, 13.2],
    ['art', 11.9, 12.5, 0], ['sack', 8.6, 11.4], ['pallet', 10.6, 14.6],
  ],
  props: [
    ['bookcase', 3.7, 4.5, 0], ['workdesk', 4.0, 6.7, 0], ['armchair', 3.1, 8.1, 1],
    ['pillar', 6.8, 5.2], ['pillar', 9.2, 5.2], ['sculpture', 8, 7.3], ['plant', 6.7, 9.0], ['plant', 9.3, 9.0],
    ['dining', 14.2, 6.3, 0], ['fireplace', 17.0, 4.5, 0], ['armor', 11.2, 8.0], ['armor', 11.3, 4.7],
    ['clock', 5.4, 9.55, 0], ['bench', 11.2, 9.5, 0], ['planter', 14.8, 11.4, 0, { nook: 0 }], ['armor', 2.7, 11.4], ['stand', 6.2, 11.3],
    ['wardrobe', 4.2, 16.5, 2, { free: 1, nook: 0 }], ['mirror', 2.6, 14.4, 1],
    ['bed', 10.6, 16.02, 0], ['stand', 9.35, 16.4, 0, { nook: 1 }], ['stand', 11.85, 16.4], ['wardrobe', 13.3, 15.6, 3], ['sofa', 7.9, 13.7, 1],
    ['winerack', 17.4, 14.7, 3], ['barrel', 15.0, 16.4], ['barrel', 16.0, 16.45],
  ],
  // 主卧里那几处最值钱也最悬：床头柜上的首饰盒会唱歌，他就在旁边躺着。套娃柜四周 1.6 米空着，拧锁要绕着它站
  nooks: [
    ['donate', 6.6, 8.15, 1], ['spill', 8.0, 8.75, 0], ['spill', 5.0, 10.8, 0], ['spill', 13.0, 10.85, 0], ['mouse', 3.0, 9.4, 0], ['frame', 15.2, 9.4, 0], ['mouse', 16.7, 9.4, 0], ['bin', 7.3, 11.55, 0], ['bag', 5.2, 11.6, 0], ['bin', 13.0, 11.6, 0], ['bag', 17.0, 11.65, 0], ['coin', 11.0, 11.6, 0],
    ['frame', 2.3, 7.3, 1], ['mouse', 4.65, 4.4, 0], ['bin', 3.2, 6.8, 0], ['bag', 2.65, 8.5, 0],
    ['fish', 17.5, 6.3, 3], ['mouse', 13.4, 4.4, 0], ['bag', 11.95, 8.45, 0], ['bag', 15.85, 8.45, 0], ['bin', 16.0, 5.25, 0], ['bar', 12.2, 8.6, 0],
    ['mouse', 2.9, 12.4, 0], ['frame', 5.6, 12.4, 0], ['lost', 2.4, 13.2, 1], ['bag', 5.2, 16.2, 0], ['bin', 3.6, 14.8, 0],
    ['frame', 13.1, 12.4, 0], ['mouse', 7.9, 12.4, 0], ['bag', 12.8, 13.9, 0], ['bin', 8.0, 16.4, 0], ['brief', 12.4, 14.95, 0],
    ['mouse', 17.0, 12.5, 0], ['bag', 16.0, 14.7, 0],
  ],
  cams: [[7, 11, 'N', 44, 8]], lasers: [],
  patrol: [[[3.3, 10.4], [8, 10.4], [12.6, 10.4], [16.9, 10.5], [16.9, 11.2], [9.6, 11.3], [4, 11.2]]],
  rooms: [
    { id: 'study', name: ['书房', 'Study'], r: [3, 5, 5, 8], at: [4, 7.65], zone: 'near', doors: [{ id: 'hall', at: [6, 7], n: 1, side: 'E', kind: 'arch' }, { id: 'corr', at: [4, 9], n: 1, side: 'S', kind: 'door' }] },
    { id: 'dining', name: ['餐厅', 'Dining Room'], r: [11, 5, 17, 8], at: [14, 7.65], zone: 'near', doors: [{ id: 'hall', at: [10, 7], n: 1, side: 'W', kind: 'arch' }, { id: 'corr', at: [13, 9], n: 1, side: 'S', kind: 'door' }] },
    { id: 'closet', name: ['衣帽间', 'Dressing Room'], r: [3, 13, 6, 16], at: [4.5, 15.65], zone: 'deep', doors: [{ id: 'corr', at: [4, 12], n: 1, side: 'N', kind: 'door' }, { id: 'bed', at: [7, 15], n: 1, side: 'E', kind: 'arch' }] },
    { id: 'cellar', name: ['酒窖', 'Wine Cellar'], r: [15, 13, 17, 16], at: [16, 15.65], zone: 'deep', doors: [{ id: 'corr', at: [16, 12], n: 1, side: 'N', kind: 'door' }] },
    { id: 'bed', name: ['主卧', 'Master Bedroom'], r: [8, 13, 13, 16], at: [10.5, 15.65], zone: 'deep', doors: [{ id: 'main', at: [9, 12], n: 2, side: 'N', kind: 'grille' }, { id: 'closet', at: [7, 15], n: 1, side: 'W', kind: 'arch' }], deep: true },
  ],
  windows: [{ id: 'garden', room: 'study', name: ['书房落地窗', 'Garden doors'], at: [2, 5], n: 2, dir: 'v', cart: true }, { id: 'kitchen', room: 'dining', name: ['餐厅后门', 'Kitchen door'], at: [15, 4], n: 1, dir: 'h', cart: true }],
  cuts: [
    { id: 'front', exit: true, name: ['大门', 'Front door'], at: [7, 4], n: 3, dir: 'h', open: ['garden', 'kitchen'], guard: 'kitchen' },
    { id: 'bed', name: ['卧室双开门', 'Bedroom doors'], at: [9, 12], n: 2, dir: 'h', open: ['garden'], guard: 'garden' },
  ],
  cracks: [{ id: 'bed-cellar', at: [14, 14], n: 1, dir: 'v' }],
  spots: [[10.6, 14.6]],
  people: [], alarm: [6.2, 11.3, 0],
  sign: L('吞金府', 'GULP MANOR'), emblem: [8, 6.0, 1.3],
  claims: { routes: { 主卧: [9.5, 14.4, 2], 酒窖: [16, 14, 1], 书房: [4.4, 7.6, 2], 衣帽间: [4.6, 14.2, 2] }, empty: 3.2, jackpot: 0.35 },
};

export const MINT = { // 吞金印钞厂：一条传送带从最里面的印钞机一直铺到正门口
  rows: [
    ',,,,,,,,,,,,,,,,,,,,,',
    ',,,,,,,,,,,,,,,,,,,,,',
    ',,,,,,,,,,V,,,,,,,,,,',
    ',,,,,,,,,,@,,,,,,,,,,',
    '##w######...######w##',
    '#;;;;;#.......#:::::#',
    '#;;;;;#.......#:::::#',
    '#;;;;;;.......::::::#',
    '#;;;;;#.......#:::::#',
    '##;####.......####:##',
    'E...................E',
    '#...................#',
    '%:%%%%%%OOOO%%%%%%:%%',
    '%:::%:::::::::::%:::%',
    '%:::%:::::::::::%:::%',
    '%:::::::::::::::::::%',
    '%:::%:::::::::::%:::%',
    '%%%%%%%%%%%%%%%%%%%%%',
  ],
  fill: { cash: 16, gold: 5, till: 8, cart: 8, coins: 2 }, swap: 'tower',
  press: { at: [10.5, 15.3, 0], stop: [8.7, 14.4], out: [10.5, 14.4] }, // 机身、大红停机钮、出钞口
  belt: { w: 1.5, h: 0.12, path: [[10.5, 14.4], [10.5, 5.2]], end: [10.5, 5.0], lever: [12.6, 8.8], back: [10.5, 14.2] }, // 能踩上去走；end 堆钱的地方离车尾 3 米内；lever 扳道杆；倒转时钱回到 back
  rolls: [[7.2, 13.4], [13.8, 13.4], [13.8, 16.2]], // 三卷纸：开一次机用一卷
  loot: [
    ['safe', 0.8, 4.5, 0], ['cash', 4.4, 4.5, 0], ['cart', 4.6, 8.2, 0], ['case', 1.4, 8.1],
    ['box', 16.6, 4.5, 0], ['gold', 19.4, 6.2, 3, { n: 5 }], ['coins', 15.6, 8.3],
    ['sack', 7.8, 8.4], ['cart', 13.2, 5.6, 1], ['coins', 5.4, 10.6],
    ['pallet', 1.4, 15.5], ['cash', 3.4, 13.6, 3], ['gold', 4.5, 13.6, 1, { n: 5 }], ['cash', 14.8, 12.5, 0],
    ['trophy', 18.6, 15.6], ['cash', 16.5, 13.7, 1, { n: 12 }], ['coins', 19.2, 13.5],
  ],
  props: [
    ['workdesk', 2.0, 6.5, 0], ['copier', 0.6, 5.9, 1], ['cabinet', 5.4, 5.4, 3], ['armchair', 3.5, 6.1, 1],
    ['lockers', 15.4, 5.0, 1], ['drying', 17.4, 6.9, 0], ['trolley', 19.0, 8.2, 1],
    ['pillar', 12.7, 7.0], ['floatcar', 8.3, 6.6, 1], ['plant', 7.7, 9.0],
    ['archive', 4.85, 11.5, 2, { free: 1 }], ['archive', 14.8, 11.5, 2, { free: 1 }], ['crates', 7.3, 11.3], ['lever', 12.6, 8.8],
    ['press', 10.5, 15.3, 0], ['stopbtn', 8.7, 14.4], ['roll', 7.2, 13.4], ['roll', 13.8, 13.4], ['roll', 13.8, 16.2], ['inkvat', 7.0, 15.7], ['drying', 12.75, 15.0, 1, { free: 1 }], ['crates', 15.3, 16.3], ['inkvat', 15.1, 14.4],
    ['generator', 3.1, 16.4, 2, { free: 1 }], ['crates', 0.6, 13.2],
  ],
  // 传送带、红钮、道杆、三卷纸跟前都空着；工头从东门跑来扳道杆的那条路上只有地上的钱
  nooks: [
    ['spill', 9.45, 8.6, 1], ['spill', 12.7, 9.9, 0], ['wage', 6.4, 8.1, 1], ['mouse', 7.1, 4.4, 0], ['mouse', 12.4, 4.4, 0], ['bag', 11.8, 7.6, 0],
    ['wage', 3.6, 9.4, 0], ['bin', 3.4, 10.0, 0], ['lost', 4.7, 9.4, 0], ['bag', 6.3, 11.55, 0], ['bin', 2.5, 11.5, 0], ['wage', 15.9, 9.4, 0], ['mouse', 19.1, 9.4, 0], ['bag', 19.3, 11.45, 0], ['bar', 17.15, 11.6, 0],
    ['wage', 3.2, 4.4, 0], ['frame', 0.4, 7.0, 1], ['bin', 3.2, 7.7, 0],
    ['sheet', 17.2, 7.95, 0], ['sheet', 16.1, 6.6, 0], ['wage', 14.75, 4.4, 0], ['mouse', 19.3, 4.4, 0], ['bag', 19.4, 7.3, 0], ['bin', 14.55, 8.45, 0],
    ['sheet', 12.35, 13.2, 0], ['sheet', 5.0, 16.25, 0], ['bag', 8.3, 16.3, 0], ['brief', 12.05, 16.4, 0], ['mouse', 12.7, 12.5, 0], ['frame', 5.2, 12.5, 0],
    ['sheet', 1.95, 13.9, 0], ['mouse', 2.05, 12.5, 0], ['bag', 0.75, 16.45, 0], ['bin', 2.6, 14.7, 0],
    ['frame', 19.05, 12.5, 0], ['frame', 17.1, 12.5, 0], ['brief', 17.6, 14.6, 0], ['bag', 17.0, 16.35, 0], ['mouse', 19.6, 14.75, 3],
  ],
  cams: [[13, 9, 'W', 46, 8], [1, 11, 'E', 44, 9]], lasers: [],
  patrol: [[[1.6, 10.7], [9.0, 10.2], [18.2, 10.7]]],
  rooms: [
    { id: 'office', name: ['厂长室', "Foreman's Office"], r: [1, 5, 5, 8], at: [3, 7.65], zone: 'near', doors: [{ id: 'hall', at: [6, 7], n: 1, side: 'E', kind: 'door' }, { id: 'corr', at: [2, 9], n: 1, side: 'S', kind: 'door' }] },
    { id: 'drying', name: ['晾钞房', 'Drying Room'], r: [15, 5, 19, 8], at: [17, 7.65], zone: 'near', doors: [{ id: 'hall', at: [14, 7], n: 1, side: 'W', kind: 'door' }, { id: 'corr', at: [18, 9], n: 1, side: 'S', kind: 'door' }] },
    { id: 'press', name: ['印刷间', 'Press Hall'], r: [5, 13, 15, 16], at: [10, 15.65], zone: 'deep', doors: [{ id: 'round', at: [8, 12], n: 4, side: 'N', kind: 'round' }, { id: 'paper', at: [4, 15], n: 1, side: 'W', kind: 'arch' }, { id: 'plates', at: [16, 15], n: 1, side: 'E', kind: 'arch' }] },
    { id: 'paper', name: ['纸库', 'Paper Store'], r: [1, 13, 3, 16], at: [2, 15.65], zone: 'deep', doors: [{ id: 'corr', at: [1, 12], n: 1, side: 'N', kind: 'door' }, { id: 'press', at: [4, 15], n: 1, side: 'E', kind: 'arch' }] },
    { id: 'plates', name: ['钞版室', 'Plate Room'], r: [17, 13, 19, 16], at: [18, 15.65], zone: 'deep', doors: [{ id: 'corr', at: [18, 12], n: 1, side: 'N', kind: 'grille' }, { id: 'press', at: [16, 15], n: 1, side: 'W', kind: 'arch' }], deep: true },
  ],
  windows: [{ id: 'office', room: 'office', name: ['厂长室的窗', 'Office window'], at: [2, 4], n: 1, dir: 'h' }, { id: 'drying', room: 'drying', name: ['晾钞房卸货口', 'Loading hatch'], at: [18, 4], n: 1, dir: 'h' }],
  cuts: [
    { id: 'front', exit: true, name: ['正门', 'Front door'], at: [9, 4], n: 3, dir: 'h', open: ['office', 'drying'], guard: 'drying' },
    { id: 'plates', name: ['钞版室铁门', 'Plate room door'], at: [18, 12], n: 1, dir: 'h', open: ['office'], guard: 'front' },
  ],
  cracks: [{ id: 'paper-hall', at: [3, 12], n: 1, dir: 'h' }],
  spots: [[18.6, 15.6], [19.0, 16.0]],
  people: [
    { role: 'clerk', at: [12.4, 6.6], face: 'W', hide: [13.1, 8.4] }, { role: 'teller', at: [2.0, 7.2], face: 'N', hide: [0.9, 7.2] },
    { role: 'clerk', at: [6.4, 14.9], face: 'E', hide: [5.4, 15.9] }, { role: 'clerk', at: [15.0, 6.6], face: 'E', hide: [16.2, 6.0] },
  ], // 不写 alarm：没人按报警钮，花车自己开进来。原来那个点正压在传送带的道杆上
  sign: L('吞金印钞厂', 'GULP MINT'), emblem: [10.5, 7.5, 0.01],
  claims: { routes: { 印刷间: [9.0, 13.4, 2], 钞版室: [18, 14.2, 2], 纸库: [1.6, 14.0, 2] }, empty: 5, pairs: ['cash'], jackpot: 0.35 },
};

export const PORT = { // 吞金港：雨夜露天码头。北边是港区大街，中间堆着六只集装箱，南边靠着一条要开走的船
  rows: [
    ',,,,,,,,,,,,,,,,,,,,,',
    ',,,,,,,,,,,,,,,,,,,,,',
    ',,,,,,,,,,V,,,,,,,,,,',
    ',,,,,,,,,,@,,,,,,,,,,',
    '##w######...######w##',
    '#...................#',
    '#...................#',
    '#...................#',
    'E...................#',
    '#...................#',
    '#...................#',
    '#...................#',
    '#...................#',
    '%%%:%%%%%%:%%%%%%:%%%',
    '%:::%;;;;;;;;;;;%:::%',
    '%:::%;;;;;;;;;;;%:::%',
    '%::::;;;;;;;;;;;::::%',
    '%%%%%%%%%%%%%%%%%%%%%',
  ],
  fill: { cash: 16, gold: 5, till: 8, cart: 8, coins: 2 }, swap: 'tower',
  // 六只箱子，号码从 1 起，左上 → 右下。row：靠街 0 / 靠海 1；col：左 0 中 1 右 2。推理线索只用号码、row、col
  boxes: [
    { no: 1, at: [3.6, 7.0], col: 0, row: 0 }, { no: 2, at: [10.0, 7.6], col: 1, row: 0 }, { no: 3, at: [16.4, 7.0], col: 2, row: 0 },
    { no: 4, at: [3.6, 10.6], col: 0, row: 1 }, { no: 5, at: [10.0, 10.6], col: 1, row: 1 }, { no: 6, at: [16.4, 10.6], col: 2, row: 1 },
  ],
  crane: { cab: [13.2, 5.6], drop: [6.6, 5.6], rail: { x0: 1.0, x1: 19.0, z0: 6.0, z1: 11.6 }, meter: [13.2, 5.6] }, // 操作台在门内右手，落箱区在门内左手，离车尾 5 米
  board: [8.2, 5.1], // 舱单大牌子
  loot: [
    ['sack', 13.0, 8.9], ['cart', 7.0, 8.9, 0], ['cash', 0.5, 6.9, 1, { n: 12 }], ['cash', 19.5, 12.0, 3, { n: 12 }],
    ['coins', 13.6, 12.1],
    ['gold', 0.5, 15.0, 1], ['box', 1.5, 13.5, 0], ['cash', 3.45, 14.7, 3, { n: 12 }],
    ['safe', 15.4, 14.6, 3], ['case', 7.0, 15.9], ['art', 12.4, 13.5, 0], ['trophy', 10.4, 16.0],
    ['gold', 19.5, 15.6, 3], ['coins', 17.4, 16.3], ['cash', 18.9, 13.5, 0, { n: 12 }],
  ],
  props: [
    ['cbox', 3.6, 7.0, 0], ['cbox', 10.0, 7.6, 0], ['cbox', 16.4, 7.0, 0], ['cbox', 3.6, 10.6, 0], ['cbox', 10.0, 10.6, 0], ['cbox', 16.4, 10.6, 0],
    ['cab', 13.2, 5.55, 0], ['board', 8.2, 5.0, 0], ['drum', 0.7, 5.1], ['drum', 1.15, 5.0], ['drum', 19.4, 5.1], ['bollard', 5.5, 12.35], ['bollard', 14.6, 12.45], ['netpile', 1.2, 12.0], ['crate', 17.6, 12.3], ['crate', 19.4, 10.2], ['barrier', 13.0, 7.2, 1],
    ['workdesk', 8.2, 14.6, 0], ['armchair', 13.6, 16.1, 3], ['lockers', 5.5, 14.6, 1], ['barrel', 1.0, 16.35], ['crates', 19.3, 14.5], ['netpile', 17.3, 14.5],
  ],
  // 落箱区、操作台、舱单牌跟前都空着；敲箱子站的那几处也让开，箱子四角的缝里才塞东西
  nooks: [
    ['ring', 0.4, 10.0, 1], ['crab', 4.3, 8.8, 0], ['bag', 8.4, 6.7, 0], ['spill', 7.3, 6.95, 0], ['ring', 15.7, 4.4, 0], ['lost', 14.6, 4.4, 0], ['crab', 18.7, 5.5, 0], ['ring', 19.6, 7.7, 3], ['bag', 14.3, 6.35, 0], ['spill', 14.4, 9.05, 0], ['crab', 16.0, 8.85, 0],
    ['ring', 0.4, 11.1, 1], ['bag', 5.3, 11.45, 0], ['bin', 7.3, 12.5, 0], ['coin', 8.45, 12.3, 0], ['spill', 7.3, 11.75, 0], ['crab', 12.1, 12.1, 0], ['bag', 18.45, 12.5, 0], ['bar', 15.4, 12.5, 0], ['ring', 19.6, 11.0, 3], ['spill', 12.2, 11.6, 0],
    ['crab', 2.05, 14.95, 0], ['bag', 2.4, 16.35, 0], ['bin', 3.05, 16.25, 0],
    ['fish', 7.0, 13.45, 0], ['frame', 11.1, 13.5, 0], ['ring', 13.9, 13.5, 0], ['brief', 12.4, 15.05, 0], ['bag', 5.2, 16.35, 0], ['mouse', 5.35, 13.5, 0],
    ['bag', 18.4, 15.1, 0], ['bin', 18.5, 16.4, 0],
  ],
  cams: [], lasers: [],
  patrol: [[[1.4, 8.8], [6.4, 9.9], [13.2, 9.9], [18.9, 8.7], [13.1, 8.0], [6.6, 7.6]]],
  rooms: [
    { id: 'hold1', name: ['前货舱', 'Fore Hold'], r: [1, 14, 3, 16], at: [2, 15.65], zone: 'deep', doors: [{ id: 'plank', at: [3, 13], n: 1, side: 'N', kind: 'door' }, { id: 'cabin', at: [4, 16], n: 1, side: 'E', kind: 'arch' }] },
    { id: 'cabin', name: ['船长室', "Captain's Cabin"], r: [5, 14, 15, 16], at: [10, 15.65], zone: 'deep', doors: [{ id: 'plank', at: [10, 13], n: 1, side: 'N', kind: 'door' }, { id: 'hold1', at: [4, 16], n: 1, side: 'W', kind: 'arch' }, { id: 'hold2', at: [16, 16], n: 1, side: 'E', kind: 'arch' }], deep: true },
    { id: 'hold2', name: ['后货舱', 'Aft Hold'], r: [17, 14, 19, 16], at: [18, 15.65], zone: 'deep', doors: [{ id: 'plank', at: [17, 13], n: 1, side: 'N', kind: 'door' }, { id: 'cabin', at: [16, 16], n: 1, side: 'W', kind: 'arch' }] },
  ],
  windows: [{ id: 'gateW', name: ['西边小闸口', 'West gate'], at: [2, 4], n: 1, dir: 'h' }, { id: 'gateE', name: ['东边小闸口', 'East gate'], at: [18, 4], n: 1, dir: 'h' }],
  cuts: [
    { id: 'front', exit: true, name: ['港口大闸', 'Harbor gate'], at: [9, 4], n: 3, dir: 'h', open: ['gateW', 'gateE'], guard: 'gateE' },
    { id: 'plank', name: ['中间的跳板', 'Middle gangplank'], at: [10, 13], n: 1, dir: 'h', open: ['gateW'], guard: 'gateW' },
  ],
  cracks: [],
  spots: [[10.4, 16.0], [9.0, 16.1]],
  people: [], alarm: [13.2, 5.55, 0],
  sign: L('吞金港', 'GULP HARBOR'), emblem: [10, 5.6, 0.01],
  claims: { routes: { 船长室: [10, 14.4, 3], 前货舱: [2.2, 14.6, 2], 后货舱: [18, 15, 2] }, empty: 4, jackpot: 0.35 },
};

export const MAPS = { casino: CASINO, mansion: MANSION, mint: MINT, port: PORT };

/**
 * 新家具的占地（米）：w 左右宽、d 进深、h 高，和 heist/furn.js 的 FURN 同一个形状，那边 { ...BASE, ...NEW_FURN } 就并进去，模型工厂也在那边接。
 * back:1 背后有墙就自动贴上去（plan.js 的 BACKED）；mod:1 底座只放碰撞盒，模型由那一处的插件自己建（会动）
 */
export const NEW_FURN = {
  tiger: { w: 1.6, d: 1.6, h: 1.9, mod: 1 }, rsofa: { w: 2.6, d: 2.6, h: 0.85 }, bar: { w: 2, d: 0.7, h: 1.05 }, // 赌场
  bottles: { w: 1.8, d: 0.45, h: 1.8, back: 1 }, table: { w: 1.1, d: 1.1, h: 0.75 }, rack: { w: 1.6, d: 0.6, h: 1.6, back: 1 },
  mirror: { w: 1.4, d: 0.55, h: 1.4, back: 1 }, spot: { w: 0.6, d: 0.6, h: 1.3 },
  bed: { w: 2.6, d: 3, h: 1, mod: 1 }, wardrobe: { w: 2, d: 0.6, h: 1.9, back: 1 }, dining: { w: 3.4, d: 1.4, h: 0.8 }, // 豪宅
  fireplace: { w: 2, d: 0.55, h: 1.4, back: 1 }, winerack: { w: 1.8, d: 0.5, h: 1.6, back: 1 }, barrel: { w: 0.9, d: 0.9, h: 1.05 },
  press: { w: 4.2, d: 2, h: 1.8, mod: 1 }, stopbtn: { w: 0.7, d: 0.7, h: 1.1 }, roll: { w: 1.1, d: 1.1, h: 1.1 }, // 印钞厂
  inkvat: { w: 1.1, d: 1.1, h: 1.2 }, drying: { w: 2, d: 0.6, h: 1.5 }, lever: { w: 0.5, d: 0.5, h: 1.1 },
  stagetruck: { w: 4.4, d: 2.2, h: 3 }, floatcar: { w: 5.2, d: 2.4, h: 3.2 }, // 演出车、花车
  cbox: { w: 4.9, d: 2.3, h: 2.3, mod: 1 }, cab: { w: 1.2, d: 1, h: 1.3 }, board: { w: 2.4, d: 0.3, h: 1.8 }, // 港口
  drum: { w: 0.7, d: 0.7, h: 1 }, bollard: { w: 0.5, d: 0.5, h: 0.55 }, netpile: { w: 1.2, d: 1.2, h: 0.6 },
};
