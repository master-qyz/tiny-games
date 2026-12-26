// 升级的“变样”节点：每件装备 / 改装在哪几级换一副样子、换成什么。
// 建模（art/vanMods.js、art/characterGear.js）、购买演出（hub/vanShow.js、hub/gearShow.js）和商店文案（hub/rows.js）都读这一张表。
// 节点之间的每一级也有小变化（更长、更厚、多一颗、更亮），节点是一眼能看出来的大变化。

/** id → [[到第几级, 这一级装上了什么], ...]，等级从小到大 */
export const STAGES = {
  // —— 货车
  cargo:    [[1, '车顶货架'], [4, '侧挂货箱'], [7, '高顶货厢'], [10, '双后桥六轮'], [14, '重装运钞卡车']],
  engine:   [[1, '镀铬排气'], [3, '机盖进气口'], [5, '侧排双烟囱'], [8, '外露增压机头'], [10, '喷火双涡轮']],
  armor:    [[1, '防撞杠'], [3, '侧装甲板'], [5, '防弹窗栅'], [8, '推土铲车头'], [10, '全身重甲']],
  tires:    [[1, '加宽轮胎'], [3, '越野大脚胎'], [6, '装甲轮毂']],
  nitro:    [[1, '车侧氮气罐'], [3, '双喷口'], [5, '火箭尾翼'], [8, '四联推进器']],
  oil:      [[1, '尾挂油桶'], [3, '双管喷油嘴'], [5, '旋转喷油塔']],
  // —— 角色
  backpack: [[1, '帆布双肩包'], [4, '登山大包'], [8, '钢架行囊'], [12, '移动金库包']],
  gloves:   [[1, '防滑工装手套'], [4, '加厚护指'], [7, '机械拳套'], [10, '动力金拳']],
  exo:      [[1, '护臂支架'], [4, '肩臂外骨骼'], [8, '全身外骨骼'], [12, '黄金动力骨架']],
  harness:  [[1, '胸前背带'], [4, '腰封背架'], [8, '陀螺稳定臂']],
  shoes:    [[1, '静音跑鞋'], [4, '气垫高帮靴'], [8, '喷射跑靴']],
  foam:     [[1, '背挂画筒'], [4, '双联防震筒']],
  pick:     [[1, '腰间工具卷'], [4, '头戴放大镜'], [8, '解码护目镜']],
  cutter:   [[1, '腕上玻璃刀'], [4, '激光切割腕炮']],
  jack:     [[1, '折叠地牛'], [4, '液压地牛']],
  winch:    [[1, '腰挂钢索盘'], [4, '重型绞盘']],
  drill:    [[1, '腿挂热熔钻'], [4, '肩扛钻机']],
  jammer:   [[1, '耳机天线'], [4, '背负天线'], [8, '旋转雷达']],
  flash:    [[1, '胸挂闪光弹'], [3, '弹链背带'], [5, '满挂弹带']],
  vest:     [[1, '防风夹克'], [2, '皮质风衣'], [3, '铆钉战衣'], [4, '金蝉外套']],
};
export const VAN_IDS = ['cargo', 'engine', 'armor', 'tires', 'nitro', 'oil'];
export const GEAR_IDS = ['backpack', 'gloves', 'exo', 'harness', 'shoes', 'foam', 'pick', 'cutter', 'jack', 'winch', 'drill', 'jammer', 'flash', 'vest'];

/** 第几个外形节点：0 = 还没有，1 起依次对应 STAGES[id] */
export const stageOf = (id, lv) => { const s = STAGES[id]; let n = 0; if (s) while (n < s.length && lv >= s[n][0]) n++; return n; };
/** 下一个外形节点 { lv, name }，没有了返回 null */
export const nextStage = (id, lv) => { const s = STAGES[id]?.[stageOf(id, lv)]; return s ? { lv: s[0], name: s[1] } : null; };
/** 升到 lv 这一级是不是正好换样；是则返回新样子的名字，否则空串 */
export const stageUp = (id, lv) => STAGES[id]?.find((s) => s[0] === lv)?.[1] || '';
const pick = (ids) => (state) => Object.fromEntries(ids.map((id) => [id, state.lvl('up', id)]));
/** 从存档取整车 / 全身的等级表，直接喂给 createVan().setLevel(0, …) 与 createCharacter({ gear }) */
export const vanLevels = pick(VAN_IDS), gearLevels = pick(GEAR_IDS);

// —— 整体称号：由所有外形节点的总数决定，整车涂装 / 全身配色也跟着换
export const VAN_RANKS = [[0, '送奶车'], [4, '街头快手'], [10, '改装猛兽'], [17, '装甲战车'], [25, '黑金传说']];
export const GEAR_RANKS = [[0, '临时工'], [5, '熟练搬运工'], [13, '专业大盗'], [24, '重装行家'], [38, '黄金传奇']];
const rankOf = (ids, table) => (levels) => {
  const n = ids.reduce((a, id) => a + stageOf(id, levels[id] || 0), 0); let i = 0; while (i + 1 < table.length && n >= table[i + 1][0]) i++;
  const next = table[i + 1]; return { rank: i, name: table[i][1], points: n, next: next ? { need: next[0] - n, name: next[1] } : null, k: next ? (n - table[i][0]) / (next[0] - table[i][0]) : 1 };
};
/** { rank 0~4, name, points, next:{need,name}|null, k 到下一档的进度 0~1 } */
export const vanRank = rankOf(VAN_IDS, VAN_RANKS), gearRank = rankOf(GEAR_IDS, GEAR_RANKS);
