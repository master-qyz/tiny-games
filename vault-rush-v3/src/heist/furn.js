// 银行里的家具：每件的占地、高度与模型工厂。地图的 props 用这里的名字摆放，level.js 负责落位与碰撞。
// w 左右宽、d 进深、h 高（米），原点在底部中心，正面朝 +Z。h ≤ 1.1 的家具扔出去的钱袋能从上方飞过。
// 模型在 art/furniture.js（大堂）、furniture2.js（办公与后勤）、furniture3.js（展厅与安检）；特殊地点的占地写在 data/maps/special.js 的 NEW_FURN，模型在 art/special/<地点>.js 的 MAKE。make(o) 返回 Group，
// o = { pal, skin, seed, dark } 由 level.js 给，加上 props 第 5 项的选项：
//   v      指定花色（不写就按摆放顺序自动换）。sculpture：0 青铜守护猫 1 恐龙头骨 2 红气球猫 3 石环；plinth：0 瓷瓶 1 半身像 2 头盔 3 化石 4 陶罐
//          planter：0 灌木 1 宽叶 2 混栽；corner 台面：0 绿植 1 招财猫 2 台灯
//   bare   counter / glass 台面全空。不写也行：台面上的东西只摆在两头，正中 1 米永远空着，放得下抽屉盘 tillTray()
//   end    counter / glass 露在外面的断头收口：'l' 左端(−X) | 'r' 右端(+X) | 'lr'
//   arts   panel 上挂真名画的位置，level.js 用 hung() 算好给它
//   n      glass 的窗口号 1~6（写 n:0 是 1 号）；sign  rope 的左柱挂"请排队"（true / false）
// 首尾相接：counter glass planter screen cage 都是 2m 一段、两端收平，中心隔 1 格就严丝合缝。
// 柜台拐角：corner 放在两段垂直柜台的交点，柜台中心离它 1.35m（0.675 格）；cap 是半圆收头，平的一边朝 −X，中心离柜台中心 1.25m。
// 柜台类 +Z 是客人一侧，−Z 是柜员一侧（抽屉、文件格、屏幕），两侧都有细节；办公桌、大班台的椅子在 −Z 一侧。
import * as A from '../art/furniture.js';
import * as B from '../art/furniture2.js';
import * as C from '../art/furniture3.js';
import { MAKE } from '../art/special/index.js';
import { NEW_FURN } from '../data/maps/special.js';
import { emptyshelf, crate } from './draft.js';

const F = (w, d, h, make, o = {}) => ({ w, d, h, make, ...o });
export const FURN = {
  // 营业厅
  counter:   F(2, 0.7, 1.05, A.counter),            // 柜台段，可首尾相接
  glass:     F(2, 0.7, 1.9, A.glass),               // 带防弹玻璃的柜台段（挡人挡抛物，不挡视线观感）
  corner:    F(0.7, 0.7, 1.05, A.corner),           // 柜台转角块
  cap:       F(0.5, 0.7, 1.05, A.cap),              // 柜台半圆收头
  rope:      F(2, 0.24, 0.95, A.rope, { mod: 1 }),  // 排队围栏：这里只占地方，活的绳子和立柱由 ropes.js 摆，撞得倒
  stand:     F(0.8, 0.8, 1.05, A.stand),            // 填单台
  atm:       F(0.95, 0.7, 1.75, A.atm),             // 取款机
  sofa:      F(2, 0.85, 0.8, A.sofa),
  armchair:  F(0.9, 0.9, 0.8, A.armchair),
  tea:       F(1.1, 0.6, 0.45, A.tea),              // 茶几
  bench:     F(1.6, 0.5, 0.45, A.bench),
  planter:   F(2, 0.6, 0.95, A.planter),            // 长条绿植槽
  pillar:    F(0.9, 0.9, 2.2, A.pillar),            // 大厅立柱（截到不挡镜头的高度）
  kiosk:     F(1.8, 1, 1.05, A.kiosk),              // 大堂经理台，头顶有牌子
  security:  F(2.2, 0.9, 1.05, C.security),         // 安检台（传送带 + X 光机）
  scanner:   F(1.6, 0.3, 2, C.scanner, { gate: 1.1 }), // 安检门：中间净宽 1.1m 可以穿过，只有两根立柱是实心
  vending:   F(1, 0.8, 1.85, A.vending),
  clock:     F(0.62, 0.45, 2, C.clock),             // 落地钟
  // 办公区
  workdesk:  F(1.7, 0.8, 0.8, B.workdesk),          // 办公桌（带电脑、椅子朝 −Z）
  boss:      F(2.2, 1, 0.8, B.boss),                // 行长大班台
  meeting:   F(2.6, 1.2, 0.78, B.meeting),
  screen:    F(2, 0.14, 1.3, B.screen),             // 办公隔断
  cabinet:   F(0.9, 0.5, 1.3, B.cabinet),           // 文件柜
  bookcase:  F(1.8, 0.45, 1.9, B.bookcase),
  copier:    F(0.9, 0.7, 1.1, B.copier),
  cooler:    F(0.42, 0.42, 1.3, B.cooler),          // 饮水机
  lockers:   F(1.35, 0.5, 1.75, C.lockers),         // 员工更衣柜
  // 金库与后勤
  cage:      F(2, 0.12, 1.7, B.cage),               // 铁丝网隔断
  counting:  F(1.9, 0.9, 0.86, B.counting),         // 点钞台（点钞机、散钞）
  archive:   F(1.8, 0.5, 1.6, B.archive),           // 金属档案架
  trolley:   F(1.1, 0.62, 0.9, B.trolley),          // 空推车
  emptyshelf: F(1.8, 0.6, 1.9, emptyshelf),         // 空房靠墙的空架子
  crates:    F(1.1, 1.1, 1.3, B.crates),            // 木箱垛
  generator: F(1.8, 1, 1.4, B.generator),           // 配电柜 / 机柜
  // 博物馆 / 珠宝行
  plinth:    F(0.7, 0.7, 1.3, C.plinth),            // 展台上的花瓶 / 半身像
  sculpture: F(1.2, 1.2, 2.1, C.sculpture),         // 大件雕塑
  panel:     F(2.4, 0.26, 1.9, C.panel),            // 展墙
  armor:     F(0.8, 0.8, 1.9, C.armor),             // 盔甲武士
};
for (const [id, f] of Object.entries(NEW_FURN)) FURN[id] ??= { ...f, make: MAKE[id] || (f.mod ? null : crate(id, f)) }; // 特殊地点的：模型还没到的先放只木条箱
/** 别处的家具并进来：特殊地点、探图各有自己的一张表，进场建关之前叫一次。mod:1 = 这里只占地方，模型由插件自己建 */
export const addFurn = (table) => Object.assign(FURN, table);
/** 展墙上挂了哪几幅真名画：返回展墙自己坐标里的 [[横向位置, 正反面], …]，印的画给它们让位 */
export const hung = (p, loot) => loot.filter((l) => l.hang).map((l) => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), x = l.x - p.x, z = l.z - p.z; return [x * c - z * s, x * s + z * c]; }).filter(([u, v]) => Math.abs(v) < 0.4 && Math.abs(u) < 2).map(([u, v]) => [u, v > 0 ? 1 : -1]);
