// 大活、档位规矩自己要的点位（格坐标，写法同 data/maps/banks.js）。地图里已经有的（猫头门 cat、运钞车 truck、裂缝 cracks、侧窗 window）不在这里。
export { DRILL } from './maps/zero.js'; // 小活三的场子是一整张图，和零号金库放一起

/** 大活自己多要的点（格坐标）。猫头门的位置不在这里：以 data/maps/banks.js 每家的 cat:{at,face} 为准，六家都核对过（tools/map/catdoors.mjs） */
export const BIG_SPOTS = {
  jewel: { knife: [8.6, 10.5, 'S'] }, // 左眼那晚的电闸，挂在走廊北墙上，离猫头门约 13 米
};
/** 二、三档的十二条规矩摆在哪（格坐标；rects / solid 用格线 [左, 上, 右, 下]，格 n 的左边线是 n、右边线是 n+1）。核对脚本 tools/map/tiers.mjs */
export const TIERS = {
  corner: {
    clerk: { ways: [[[2.4, 5.6], [7.6, 5.6]]] },                                      // 押钞员：在柜台外面来回走
    shutter: { solid: [[2.6, 6.95, 8.4, 7.1]] },                                      // 柜台卷帘：只封柜台朝外那一面
  },
  savings: {
    dummy: { part: 0.2, min: 2 },                                                     // 假保管箱：几成是假的、至少几只
    dog: { at: [[3.2, 10]], r: 0.5 },                                                 // 狗窝：走廊西头
  },
  jewel: {
    fakeart: { part: 0.34, min: 1 },                                                  // 假画：几成是假的
    tiles: { avoid: true, rects: [[0.8, 12, 2.5, 12.95], [6.6, 11, 8, 12.2], [10.2, 11, 11.8, 12.1], [12.9, 11.9, 14.4, 12.9], [3, 5.2, 5.4, 6.1]] },
  },
  central: {
    duo: { gap: 1.5 },                                                                // 第二个跟在后面几米，脸朝后
    belt: { rects: [[1.6, 11.25, 7.4, 11.95], [11.6, 11.25, 17.4, 11.95]], lever: [9, 10.9], over: true },
  },
  museum: {
    dark: { ways: [[[10, 6], [13.2, 8], [18.2, 6], [13.2, 8]]] },                     // 关灯：大厅多一个打手电的
    domes: { up: 3.2, down: 2.4 },                                                    // 升降罩：罩在玻璃柜和镇店货上
  },
  reserve: {
    turns: { turn: [[{ at: [6, 9], n: 3 }, { at: [14, 9], n: 3 }], [{ at: [14, 9], n: 3 }, { at: [6, 9], n: 3 }]] },
    scale: { rects: [[6, 10, 9, 10.8], [14, 10, 17, 10.8]], over: true, at: [[9.8, 10.4], [13.2, 10.4]], r: 0.4 }, // 地秤盖满两个口；at = 配重架
  },
};
