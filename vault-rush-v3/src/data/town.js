// 老街怎么摆：店和摆设站在哪、街分几档、路怎么走、镜头架在哪。id、名字、价钱、第几章在 data/street.js；台词和岗位在 data/folk.js、cast.js。
// 坐标是米：+X 往东（夜总会那头），+Z 往南（马路、镜头这一侧），y 往上。朝向 0 = 脸朝 +Z，正数往东转。
// 改任何一个坐标都要跑 node --test tools/lay.test.mjs：互不相碰、门口走得到，全靠它看着。
import { L } from '../i18n.js';

const H = Math.PI / 2;

/**
 * 八家店。at [x, z, 朝向] 店面正中，店面朝局部 +Z、房子往 −Z 伸 deep 米；w 店宽、h 楼顶高；who 店主是谁（data/folk.js 的 id）；door 店主出门站的点
 * step [x, z, 朝向] 老物件到家了、店还没修到二级时先放哪（世界坐标，盖着蓝布，杂货铺的礼花筒顺着墙放）；foot 三级时摆在店里哪（局部坐标 [x, y, z]，转成世界用 shopPoint）
 * sign 招牌上的短字；note 荒着的时候卷帘门上贴的字条（在红漆的 TORN 旁边）
 */
export const SHOP_AT = {
  garage:  { at: [-9, 6.35, H],  w: 8.2, h: 5.2, deep: 6.2, who: 'rabbit', door: [-7.6, 4.6],   step: [-8.35, 3.75, H], foot: [2.6, .9, -.5],    sign: L('快搬公司', 'QUICK MOVERS'), note: null }, // 开局就开着
  noodle:  { at: [-.64, -8, 0],  w: 4.8, h: 5.7, deep: 5.6, who: 'wang',   door: [-1.52, -7.2],  step: [1.35, -7.4, 0],  foot: [-1.3, .8, -.5],   sign: L('面馆', 'NOODLES'),          note: L('锅丢了。干吃面粉？', 'Pot missing. Raw flour?') },
  tea:     { at: [-5.9, -8, 0],  w: 5.6, h: 7.6, deep: 5.6, who: 'bard',   door: [-5.85, -7.2], step: [-5.15, -7.05, 0], foot: [2.5, 2.1, 1.3],    sign: L('茶馆', 'TEAHOUSE'),         note: L('鹦鹉丢了，街上真静。', 'Parrot gone. Too quiet.') },
  grocer:  { at: [-9, 0, H],     w: 4.4, h: 6.9, deep: 5.6, who: 'chen',   door: [-7.5, 1.15],  step: [-8.4, -1, 0],    foot: [0, 6.9, -1.2],    sign: L('百宝杂货', 'ODDS & ENDS'),  note: L('礼花筒丢了，手动鼓掌。', 'Cannon lost. Please clap.') },
  barber:  { at: [3.62, -8, 0],  w: 3.6, h: 7.7, deep: 5.6, who: 'qiang',  door: [3.3, -7.3],   step: [4.9, -7.4, 0],   foot: [.5, 0, -1.2],     sign: L('阿强理发', "AH QIANG'S"),   note: L('转椅丢了，请自己转。', 'Chair lost. Spin yourself.') },
  laundry: { at: [-9, -4.6, H],  w: 4.6, h: 5.8, deep: 5.6, who: 'sun',    door: [-7.9, -4.4],  step: [-8.35, -6.5, H], foot: [-1.2, 1.9, .05],  sign: L('洗衣店', "GRANNY SUN'S"),   note: L('金鱼缸丢了，鱼寄洗衣机。', 'Bowl lost. Fish in washer.') },
  gallery: { at: [7.88, -8, 0],  w: 4.8, h: 6.4, deep: 5.6, who: 'mei',    door: [7, -7.2],     step: [6.3, -7.1, 0],   foot: [-1.6, 0, .9],     sign: L('地下画廊', 'GALLERY'),      note: L('蜡像丢了，我先站着。', 'Wax figure lost. I pose.') },
  club:    { at: [13.54, -8, 0], w: 6.4, h: 8.2, deep: 5.6, who: 'long',   door: [12.1, -6.9],  step: [15.6, -7.2, 0],  foot: [1.7, 0, -.7],     sign: L('夜总会', 'THE CLUB'),       note: L('点唱机丢了，先哼着。', 'Jukebox lost. Please hum.') },
};
/** 荒着的卷帘门上刷的红漆大字 */
export const TORN = L('拆', 'TEAR DOWN');
/** 店里的局部坐标 → 世界坐标 */
export function shopPoint(id, x, z) { const [a, b, r] = SHOP_AT[id].at, c = Math.cos(r), s = Math.sin(r); return [a + x * c + z * s, b - x * s + z * c]; }

/**
 * 买来的 10 样摆在哪。每样几个位置（存档只记第几个），每个位置是一组圆 [x, z, 半径]：人和别的东西都不进来
 * 任何两样的任何两个位置都不相碰，所以永远不用提示“这里被占了”。line、lantern 挂在半空，不占地
 */
export const SPOTS = {
  lamp: [ // 每组前三个是路灯，后两个是花坛
    [[4.4, 9.5, .35], [9.2, 9.7, .35], [16.9, 9.8, .35], [6.8, 9.4, .7], [12, 9.6, .6]],      // 马路边
    [[-3.48, -6.45, .2], [2.1, -6.65, .2], [10.42, -7.05, .2], [7.9, -7.1, .5], [17, -7.1, .5]], // 店门口：灯头让开茶馆的门扇、理发店的雨棚、夜总会的招牌
    [[-.9, -1.9, .3], [6.1, -1.9, .3], [2.6, 3.85, .3], [-1.3, -.4, .5], [6.4, 2.4, .5]],     // 绕着金猫
  ],
  chess: [[[-4.6, -1.2, 1.1]], [[-5, 2.4, 1.1]], [[9.3, .3, 1.1]]],                           // 茶馆前、车库边、广场东
  grill: [[[11.6, -1.7, 1.45]], [[14.4, -2.9, 1.45]]],                                        // 广场北、夜总会前
  line: [{ from: 'laundry', to: 'tea', y: 4.6 }, { from: 'barber', to: 'gallery', y: 5.4 }],  // 绳子两头、多高；鸽子屋在 from 那家屋顶
  lantern: ['square', 'north', 'west'],                                                       // 广场上空（猫座拉到四角）、沿北排屋檐、西排屋檐到车库
  candy: [[[12.3, 1.6, 1.35]], [[16.9, 8, 1.2]]],                                             // 广场东、街口
  toycar: [[[8, -2.6, 1.35]], [[5.2, 7, 1.2]]],                                               // 画廊前、斑马线旁
  tree: [[[18, 1.75, 1.7]], [[17.9, -2, 1.7]]],                                               // 东边、东北
  teatable: [[[12.6, 4.8, 1.05], [15.3, 4.2, 1.05], [12.6, 7.6, 1.05]], [[15, .9, 1.05], [14.9, 3.3, 1.05], [14.9, 6.1, 1.05]]], // 三桌一起挪
  dance: [[[8.9, 4.1, 1.6]], [[-1.8, 3.5, 1.6]]],                                             // 广场东南、广场西；圆里连跳舞的五个人一起算
};

/**
 * 不能挪的东西。at [x, z, 朝向]，r 占地半径：摆设之间按它留空；walk 人走路时按多大绕开（没写 = r，0 = 可以踩上去）
 * shop [店, 几级]：那家店到几级才有；ch 第几章才有；later 上线以后才有。tiger 起往下是送的、搬回来的，id 和 data/street.js 的 PLAZA 一样
 */
export const FIXED = {
  cat:     { at: [2.6, .2, 0], r: 3, walk: 2.78 },        // 猫座：三级圆石阶，顶面高 1.62、半径 1.96
  van:     { at: [-4.7, 7.45, 1.08], r: 2.9 },            // 面包车停这儿
  noodle1: { at: [-2.4, -5.95, 0], r: .7, shop: ['noodle', 1] },   // 面馆六张桌。一级只有前排左右两张，门口正中空着；二级添齐
  noodle2: { at: [-.64, -5.95, 0], r: .7, shop: ['noodle', 2] },
  noodle3: { at: [1.12, -5.95, 0], r: .7, shop: ['noodle', 1] },
  noodle4: { at: [-2.4, -4.2, 0], r: .7, shop: ['noodle', 2] },
  noodle5: { at: [-.64, -4.2, 0], r: .7, shop: ['noodle', 2] },
  noodle6: { at: [1.12, -4.2, 0], r: .7, shop: ['noodle', 2] },
  tea1:    { at: [-7, -5.9, 0], r: .85, shop: ['tea', 1] },
  tea2:    { at: [-4.7, -5.9, 0], r: .85, shop: ['tea', 1] },
  stall:   { at: [-7.5, 0, H], r: .95, shop: ['grocer', 2] },      // 杂货铺摆到街上的货摊
  stool:   { at: [-7.9, -3.3, H], r: .5, shop: ['laundry', 1] },   // 阿婆的凳子
  wax:     { at: [6.3, -7.1, 0], r: .45, shop: ['gallery', 3] },
  carpet:  { at: [13.5, -6.4, 0], r: 1.4, walk: 0, shop: ['club', 1] },
  bench:   { at: [4.6, -6.1, 0], r: 1, box: [2, .7] },    // 陈伯和梅姨的长椅，box 是它真正的长和深
  board:   { at: [-7.6, 2.4, 1.25], r: .6 },              // 布告栏
  sign:    { at: [-.6, 9.3, .3], r: .6 },                 // 木头路牌
  arch1:   { at: [.5, 10.3, 0], r: .3 },                  // 街口牌坊的两根柱子，净宽 4.2 米，车过得去
  arch2:   { at: [5.3, 10.3, 0], r: .3 },
  pile:    { at: [1.9, 9.8, 0], r: .7, ch: 5 },           // 花车和龙船盖着蓝布的那一堆
  tiger:   { at: [18.35, 5.3, -.9], r: 1.6 },
  bed:     { at: [1.7, 6.4, .4], r: 2 },
  piano:   { at: [9.3, -5.7, .2], r: 1.05 },
  tumbler: { at: [5.9, 4.6, 0], r: .7 },
  dragon:  { at: [17.5, -5.3, -.5], r: .9 },              // 搁在木架上
  goose:   { at: [2.6, .2, 0], r: 0, ring: 2.55 },        // 不站定：沿猫座最下面一级绕圈，半径 ring
  press:   { at: [21.9, -1.2, 0], r: 1.8 },
  anchor:  { at: [21.8, 3.1, 0], r: 1.5 },
};
/** 占地的圆，统一成 [x, z, 半径, 走路时的半径]。买来的按第几个位置取，号越界当第一个；半空的返回空 */
export function discs(id, at = 0) {
  if (FIXED[id]) { const { at: [x, z], r, walk = r } = FIXED[id]; return r ? [[x, z, r, walk]] : []; }
  const p = SPOTS[id][at] ?? SPOTS[id][0]; return Array.isArray(p) ? p.map(([x, z, r]) => [x, z, r, r]) : [];
}
/** 街面的边：摆设不出这个框。西边是店面，南边是马路牙子；eastLater 是上线后那两样用的 */
export const BOUNDS = { west: -8.5, north: -8, south: 10.62, east: 19.96, eastLater: 24 };
/** 不占地、但要叫得出位置的两处：牌坊正中；大厦（字的中心离地 y） */
export const GATE = [2.9, 10.3, 0], TOWER = { at: [-39, -62, .6], y: .4 };

/** 固定岗位站哪。谁、什么时候上岗在 data/cast.js；店主站 SHOP_AT.door，坐着的坐 FIXED 那张桌，跟着摆设走的按 SPOTS 现算 */
export const POSTS = {
  hero: [[-3.1, 4.75]],                                   // 你：车门边
  bean: [[3.99, 2.02]],                                   // 小豆：石阶上（算在猫座里面）；坐在边沿上，靴子垂在台阶外头
  guide: [[.2, 1.95]],                                    // 小苏平时站的地方
  sales: [[8.75, -7.15]], clerk: [[-7.5, -1.2]],           // 阿琳在画廊门口；老白在杂货铺摊子的另一头（站摊子这头会挡住布告栏右边那张纸）
  gatekeeper: [[10.6, 10.1]],                             // 老秦当了门卫以后
  raccoon: [[-8.5, 1.5]], hacker: [[9.3, -7.3]], driver: [[-1.95, 6]],
  queue: [[2.65, -6.6], [2.65, -5.8], [2.65, -5], [2.65, -4.2]],   // 面馆排队，头一个离门最近
  tiger: [[16.3, 6], [17.1, 3.7]],                        // 等着骑老虎的两个小孩
};

/** 五档。from 街修到几处；第 5 档只看结局有没有过，不看处数。folk 街上几个人（不算伙计和动物）、low 低画质几个、high 庙会演出那会儿几个 */
export const PHASES = [
  { id: 1, from: 1,  name: L('荒街', 'Ghost Street'),         folk: 3,  low: 3 },
  { id: 2, from: 5,  name: L('有人气', 'Signs of Life'),      folk: 12, low: 10 },
  { id: 3, from: 14, name: L('开张了', 'Open for Business'),  folk: 20, low: 14 },
  { id: 4, from: 24, name: L('热闹', 'Bustling'),             folk: 28, low: 18 },
  { id: 5, from: 99, name: L('庙会', 'Street Festival'),      folk: 30, low: 20, high: 45 },
];

/** 走路节点 [x, z] 和连线（逗号分段，横线相连）。离任何东西、任何位置都至少 0.18 米 */
export const NODES = {
  w1: [-6.1, -4.3], w2: [-6.1, -1.2], w3: [-6.3, 1.1], w4: [-6.55, 2.4], w5: [-6.6, 4.2],
  n1: [-4, -3.2], n2: [-.6, -3.1], n3: [2.6, -3], n4: [5.3, -3.7], n5: [6, -4.3], n6: [8.6, -4.3], n7: [10.4, -4.2], n8: [12.2, -4.5], n9: [16.2, -4.75],
  c0: [-2.6, -2.2], c1: [-2.9, 1], c2: [-.4, 1.2], c3: [.2, 3.4], c4: [-.8, 6.1],
  m0: [4.9, -2.4], m1: [6.6, -.2], m2: [7.4, .6], m3: [7, 3.3], m4: [7.1, 5.9], m5: [7.2, 8.4], m6: [10.9, 6], m7: [10.8, 8.7], m8: [10.7, 3.2], s1: [.2, 8.8], s2: [3.6, 8.6],
};
export const EDGES = 'w1-w2-w3-w4-w5,w1-n1-n2-n3-n4-n5-n6-n7-n8-n9,n1-c0-c1-w3,c1-c2-c3-c4-s1-s2-m5-m7-m6,n4-m0-m1-m2-m3-m4-m5,m4-m6-m8-m2,n2-c0';
/** 人从哪儿进街、出街：东头、南边斑马线、西南角 */
export const EXITS = { east: 'n9', south: 's2', west: 'w5' };
/** 从路网到店门口的最后一段：[节点, 拐点…]，最后走到 door。有桌子、有排队的人，不能都从最近的节点直着走 */
export const LEGS = {
  garage: ['w5'], noodle: ['n2', [-1.52, -3.4], [-1.52, -6.9]], tea: ['w1'], grocer: ['w3'], barber: ['n3', [3.2, -3.9]], laundry: ['w1'], gallery: ['n5'], club: ['n8'],
};

/** 开车回家的折线：沿马路往西开，到牌坊前倒车进来，停在猫座跟前 */
export const HOME_PATH = [[31, 12.7], [2.9, 12.7], [2.9, 6.8]];
/** 挡着这条路的：[id, 第几个位置, 第几个圆]，后两项没写 = 全部。回家那段先挪开，演完放回 */
export const IN_WAY = [['bed'], ['pile'], ['toycar', 1], ['lamp', 2, 2]];

/**
 * 镜头。yaw 从正南往东偏多少、pitch 往下看多少（弧度），fov 度；把 look 周围 w×h 米装进屏幕空白处（面板挡住的不算）。tall 竖屏换这一组宽高
 * photo 是老照片和结局新照片共用的机位，不随屏幕变
 */
export const SHOTS = {
  over:    { yaw: .56,  pitch: .33, fov: 30, look: [4.2, 2.1, .8],     w: 36,  h: 17, tall: { w: 13, h: 15 } },
  noodle:  { yaw: -.25, pitch: .20, fov: 30, look: [-.64, 2.6, -6.6],  w: 7.8, h: 7.7 },
  tea:     { yaw: .42,  pitch: .18, fov: 30, look: [-5.6, 3.2, -6.6],  w: 8.6, h: 8.8 },
  barber:  { yaw: .30,  pitch: .18, fov: 30, look: [3.62, 3.4, -6.8],  w: 6.6, h: 8.8 },
  gallery: { yaw: .28,  pitch: .22, fov: 30, look: [7.88, 2.6, -6.6],  w: 7.8, h: 7.6 },
  club:    { yaw: .10,  pitch: .18, fov: 30, look: [13.3, 3.8, -6.6],  w: 9.4, h: 9.6 },
  garage:  { yaw: 1.20, pitch: .18, fov: 30, look: [-7.8, 2.2, 6.2],   w: 11,  h: 6.6 },
  grocer:  { yaw: 1.20, pitch: .20, fov: 30, look: [-7.6, 3, .2],      w: 7.4, h: 8.2 },
  laundry: { yaw: 1.42, pitch: .20, fov: 30, look: [-7.7, 2.6, -4.4],  w: 7.6, h: 7.4 },
  plinth:  { yaw: .42,  pitch: .16, fov: 30, look: [2.6, 2.6, .2],     w: 8,   h: 7.5 },
  tower:   { yaw: .56,  pitch: .12, fov: 14, look: [-39, .4, -62],     w: 24,  h: 9 },
  van:     { yaw: .95,  pitch: .22, fov: 30, look: [-4.2, 1.6, 7.2],   w: 9,   h: 5.4 },
  board:   { yaw: 1.25, pitch: .12, fov: 30, look: [-7.6, 1.7, 2.4],   w: 3.4, h: 3 },
  sign:    { yaw: -.12, pitch: .12, fov: 30, look: [-.6, 1.9, 9.3],    w: 3.6, h: 3.4 },
  bench:   { yaw: .20,  pitch: .14, fov: 28, look: [4.6, 1.2, -6.1],   w: 5,   h: 3.4 },
  tonight: { yaw: .56,  pitch: .40, fov: 30, look: [4.2, 2.1, .8],     w: 44,  h: 22 },   // 今晚页：再拉远一点，压暗 35%
  photo:   { pos: [2.9, 3, 14.5], at: [2.6, 2.5, .2], fov: 36 },
};
/** 总览时手指能拖到哪、能放大几倍 */
export const PAN = { x: [-7, 13], z: [-2.5, 3.5], zoom: [1, 1.7] };
